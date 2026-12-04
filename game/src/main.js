// KESTREL: boot and the one loop. Input is read every frame, the world advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, mission complete and mission lost.
//
// ?seed=N fixes the Reach. ?shot=cover|scan|chart|end|title (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_DERELICT, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_SURVEYED, EVENT_SYSTEM, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const audio = createAudio();
const input = createInput(canvas);

// Clicks land in screen pixels; the world is centred on the ship.
input.setWorldConverter((x, y) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = VIEW.width / rect.width;
  const scaleY = VIEW.height / rect.height;
  const ship = world.state.ship;
  return {
    x: ship.x + (x * scaleX - VIEW.width / 2),
    y: ship.y + (y * scaleY - VIEW.height / 2),
  };
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Test hook: the playtest script reads state and drives the game through this. */
window.__kestrel = {
  world,
  get screen() {
    return ui.screen;
  },
};

const ui = {
  screen: SCREEN_TITLE,
  chartOpen: false,
  best: readBest(),
  muted: false,
  thrustMag: 0,
};

function runShot(name) {
  const scene = stageShot(name, world);
  ui.screen = scene.screen;
  ui.chartOpen = scene.chartOpen;
  ui.best = scene.best;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { ...ui, interact: world.nearestInteractable(), navTarget: null, camera: null }, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  let wasDocked = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    ui.chartOpen = false;
    ui.screen = SCREEN_PLAY;
    announce('Playing. Survey the Reach — and mind your fuel.');
  }

  function endGame(won) {
    ui.screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.data > ui.best) {
      ui.best = world.state.data;
      saveBest(ui.best);
    }
    if (won) {
      audio.win();
      announce(`Mission complete. ${world.state.data} data gathered.`);
    } else {
      audio.lose();
      announce('Mission lost.');
    }
  }

  function handleEvents(events) {
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Asteroid strike. Hull ${Math.round(world.state.ship.hull)}.`);
    }
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_SURVEYED) audio.surveyDone();
    if (events & (EVENT_ARTIFACT | EVENT_DERELICT)) audio.artifact();
    if (events & EVENT_SYSTEM) announce(`System charted. ${world.state.data} data.`);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      ui.muted = audio.toggleMute();
    }
    if (actions & ACTION_MAP && (ui.screen === SCREEN_PLAY || ui.screen === SCREEN_PAUSED)) {
      ui.chartOpen = !ui.chartOpen;
    }
    if (actions & ACTION_CONFIRM && (ui.screen === SCREEN_TITLE || ui.screen === SCREEN_OVER || ui.screen === SCREEN_WIN)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && ui.screen === SCREEN_PLAY) {
      ui.screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && ui.screen === SCREEN_PAUSED) {
      ui.screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN && ui.screen === SCREEN_PLAY) {
      // Scan is applied in step() via the flag below.
      ui.scanQueued = true;
    }
  }

  function step() {
    if (ui.screen === SCREEN_TITLE) {
      // Attract mode: the Reach turns, the ship waits at the station.
      world.step(STEP, { x: 0, y: 0 }, false, null, false);
      return;
    }
    const thrust = input.thrust();
    const mag = Math.min(1, Math.hypot(thrust.x, thrust.y));
    ui.thrustMag = ui.screen === SCREEN_PLAY ? mag : 0;
    audio.setThrust(ui.thrustMag);
    const scan = ui.scanQueued === true;
    ui.scanQueued = false;
    const events = world.step(STEP, thrust, input.interactHeld, input.navTarget, scan);
    if (world.state.docked && !wasDocked) audio.dock();
    wasDocked = world.state.docked;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (ui.screen === SCREEN_TITLE || ui.screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (ui.screen === SCREEN_TITLE || ui.screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, { ...ui, interact: world.nearestInteractable(), navTarget: input.navTarget, camera: null }, STEP);
  }

  // Leaving the tab pauses a running game rather than letting it drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ui.screen === SCREEN_PLAY) {
      ui.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kestrel. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
