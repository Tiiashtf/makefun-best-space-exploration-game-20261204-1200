// KESTREL: the screenshot scenes behind ?shot=cover|scan|chart|end. Each one
// plays the real rules forward from a fresh world, steered by the autopilot, so
// every frame is what a real game looks like and the same seed gives the same
// frame. The cover is mid-voyage with a full log; scan catches a pulse going
// out; chart opens the star map; end plays the whole mission to completion.

import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { createAutopilot } from './autopilot.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** Run the autopilot for up to `seconds`, stopping early on win or loss. */
function runAutopilot(world, seconds) {
  const pilot = createAutopilot();
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const decision = pilot.decide(world.state, STEP);
    const events = world.step(STEP, decision.thrust, decision.interact, null, decision.scan);
    if (events & (EVENT_WIN | EVENT_OVER)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return what to draw over it: the screen,
 * whether the star chart is open, and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'scan') {
    runAutopilot(world, 20);
    // One scan pulse, then half a second so the ring has opened up.
    world.step(STEP, { x: 0, y: 0 }, false, null, true);
    for (let index = 0; index < 30; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, false, null, false);
    }
    return { screen: SCREEN_PLAY, chartOpen: false, best: 0 };
  }
  if (name === 'chart') {
    runAutopilot(world, 30);
    return { screen: SCREEN_PLAY, chartOpen: true, best: 0 };
  }
  if (name === 'end') {
    const events = runAutopilot(world, 12 * 60);
    if (events & EVENT_WIN) return { screen: SCREEN_WIN, chartOpen: false, best: world.state.data };
    // The pilot did not finish in time: show the voyage, not a loss.
    return { screen: SCREEN_PLAY, chartOpen: false, best: 0 };
  }
  if (name === 'title') {
    runAutopilot(world, 6);
    return { screen: SCREEN_TITLE, chartOpen: false, best: 0 };
  }
  // Default: the cover — a busy mid-voyage frame with a full log and HUD.
  runAutopilot(world, 45);
  return { screen: SCREEN_PLAY, chartOpen: false, best: 0 };
}
