// KESTREL: everything the player sees, painted on one canvas. The camera follows
// the ship through a parallax starfield; planets are shaded from their own star;
// the HUD is the fiction: fuel, hull, data, artifacts, the ship's log, the chart.

import { VIEW } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INK = '#dfe9f5';
const DIM = '#8fa5bd';
const ACCENT = '#7fd4ff';
const AMBER = '#ffc46b';
const GREEN = '#7de38b';
const RED = '#ff6b6b';
const PANEL = 'rgba(8, 14, 26, 0.78)';
const PANEL_LINE = 'rgba(127, 212, 255, 0.28)';

/** World bounds for the minimap and the star chart. */
const BOUNDS = { x0: -2900, x1: 2900, y0: -2300, y1: 2300 };

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const rng = createRandom(seed ^ 0x9e3779b9);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // Three parallax star layers, each a tile that wraps across the screen.
  const layers = [0.12, 0.28, 0.5].map((factor, layerIndex) => ({
    factor,
    stars: Array.from({ length: 90 - layerIndex * 20 }, () => ({
      x: rng.range(0, VIEW.width),
      y: rng.range(0, VIEW.height),
      r: rng.range(0.5, 1.4 + layerIndex * 0.4),
      a: rng.range(0.25, 0.9),
      tw: rng.range(0, Math.PI * 2),
    })),
  }));
  // Nebula blobs: soft coloured glows fixed in world space, drawn under everything.
  const nebulae = Array.from({ length: 9 }, () => ({
    x: rng.range(BOUNDS.x0, BOUNDS.x1),
    y: rng.range(BOUNDS.y0, BOUNDS.y1),
    r: rng.range(500, 1100),
    color: rng.pick(['rgba(94, 63, 160, 0.16)', 'rgba(38, 110, 140, 0.15)', 'rgba(160, 82, 60, 0.13)', 'rgba(60, 120, 90, 0.12)']),
  }));

  const particles = [];
  let time = 0;

  function panel(x, y, w, h) {
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = PANEL_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, color, align = 'left', weight = 600, font = '"Segoe UI", system-ui, sans-serif') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function bar(x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.12)') {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(4, w * Math.max(0, Math.min(1, frac))), h, 3);
    ctx.fill();
  }

  function drawBackground(camera) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, '#04060d');
    gradient.addColorStop(0.6, '#070b18');
    gradient.addColorStop(1, '#0a0d1c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Nebulae drift with the camera at a low parallax so the sky has depth.
    for (const nebula of nebulae) {
      const sx = nebula.x - camera.x * 0.35 + VIEW.width / 2;
      const sy = nebula.y - camera.y * 0.35 + VIEW.height / 2;
      if (sx < -nebula.r || sx > VIEW.width + nebula.r || sy < -nebula.r || sy > VIEW.height + nebula.r) continue;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.r);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - nebula.r, sy - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const layer of layers) {
      for (const star of layer.stars) {
        const sx = (((star.x - camera.x * layer.factor) % VIEW.width) + VIEW.width) % VIEW.width;
        const sy = (((star.y - camera.y * layer.factor) % VIEW.height) + VIEW.height) % VIEW.height;
        const twinkle = 0.75 + 0.25 * Math.sin(time * 1.7 + star.tw);
        ctx.globalAlpha = star.a * twinkle;
        ctx.fillStyle = '#cfe0ff';
        ctx.beginPath();
        ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(system, camera) {
    const sx = system.x - camera.x + VIEW.width / 2;
    const sy = system.y - camera.y + VIEW.height / 2;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, system.star.radius * 3.2);
    glow.addColorStop(0, system.star.glow);
    glow.addColorStop(0.35, system.star.color + '55');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, system.star.radius * 3.2, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(sx - 8, sy - 8, 2, sx, sy, system.star.radius);
    body.addColorStop(0, '#fff8e0');
    body.addColorStop(0.55, system.star.color);
    body.addColorStop(1, system.star.glow);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, system.star.radius, 0, Math.PI * 2);
    ctx.fill();
    text(system.star.name.toUpperCase(), sx, sy + system.star.radius + 16, 11, DIM, 'center', 600);
  }

  function drawPlanet(planet, camera, ship) {
    const sx = planet.x - camera.x + VIEW.width / 2;
    const sy = planet.y - camera.y + VIEW.height / 2;
    if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) return;
    // Orbit ring, faint, centred on the star.
    ctx.strokeStyle = 'rgba(160, 190, 230, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(planet.starX - camera.x + VIEW.width / 2, planet.starY - camera.y + VIEW.height / 2, planet.orbit, 0, Math.PI * 2);
    ctx.stroke();
    // Light falls from the star: shade the disc along that direction.
    const lx = planet.starX - planet.x;
    const ly = planet.starY - planet.y;
    const ll = Math.hypot(lx, ly) || 1;
    const gx = sx + (lx / ll) * planet.radius * 0.5;
    const gy = sy + (ly / ll) * planet.radius * 0.5;
    const shade = ctx.createRadialGradient(gx, gy, planet.radius * 0.1, sx, sy, planet.radius * 1.05);
    shade.addColorStop(0, planet.color);
    shade.addColorStop(0.7, planet.color);
    shade.addColorStop(1, '#0a0e18');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface detail, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = planet.detail;
    ctx.globalAlpha = 0.55;
    for (const speckle of planet.speckles) {
      const px = sx + Math.cos(speckle.a) * speckle.d * planet.radius;
      const py = sy + Math.sin(speckle.a) * speckle.d * planet.radius;
      ctx.beginPath();
      ctx.arc(px, py, speckle.r * planet.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.type === 'gas') {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#ffffff';
      for (const band of planet.bands) {
        ctx.fillRect(sx - planet.radius, sy + band.y * planet.radius, planet.radius * 2, band.h * planet.radius);
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = planet.detail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, planet.radius * 1.45, planet.radius * 0.32, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (planet.type === 'ice' || planet.type === 'ocean') {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(sx - planet.radius * 0.2, sy - planet.radius * 0.55, planet.radius * 0.7, planet.radius * 0.22, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Atmosphere rim.
    ctx.strokeStyle = planet.color + '88';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius + 1, 0, Math.PI * 2);
    ctx.stroke();
    // Status ring: surveyed green, detected amber, unknown dim.
    const ring = planet.surveyed ? GREEN : planet.detected ? AMBER : 'rgba(143,165,189,0.5)';
    ctx.strokeStyle = ring;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(planet.surveyed ? [] : [4, 4]);
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const nearShip = Math.hypot(planet.x - ship.x, planet.y - ship.y) < 620;
    if (nearShip || planet.detected || planet.surveyed) {
      const label = planet.surveyed ? `${planet.name} — charted` : planet.detected ? planet.name : `${planet.name} — uncharted`;
      text(label, sx, sy + planet.radius + 22, 11, planet.surveyed ? GREEN : INK, 'center', 600);
      if (planet.fuel && planet.surveyed) text('Fuel scoop', sx, sy + planet.radius + 36, 10, AMBER, 'center', 600);
    }
  }

  function drawStation(station, camera) {
    const sx = station.x - camera.x + VIEW.width / 2;
    const sy = station.y - camera.y + VIEW.height / 2;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = '#9fb4c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-station.radius, 0);
    ctx.lineTo(station.radius, 0);
    ctx.moveTo(0, -station.radius);
    ctx.lineTo(0, station.radius);
    ctx.stroke();
    ctx.rotate(-time * 0.25);
    ctx.fillStyle = '#d7e5f2';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text('MERIDIAN STATION', sx, sy + station.radius + 18, 11, INK, 'center', 700);
    text('Dock: hold E to refuel + repair', sx, sy + station.radius + 32, 10, DIM, 'center', 500);
  }

  function drawDerelict(derelict, camera) {
    const sx = derelict.x - camera.x + VIEW.width / 2;
    const sy = derelict.y - camera.y + VIEW.height / 2;
    if (sx < -100 || sx > VIEW.width + 100 || sy < -100 || sy > VIEW.height + 100) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#5d6b7d';
    ctx.beginPath();
    ctx.roundRect(-derelict.radius, -8, derelict.radius * 2, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#3a4554';
    ctx.beginPath();
    ctx.roundRect(-derelict.radius * 0.4, -13, derelict.radius * 0.7, 10, 4);
    ctx.fill();
    ctx.fillStyle = Math.sin(time * 3) > 0 ? '#ff5c5c' : '#7a2a2a';
    ctx.beginPath();
    ctx.arc(derelict.radius * 0.7, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const label = derelict.detected ? 'SS MERIDIAN DAWN — the lost colony ship' : 'UNKNOWN CONTACT — drifting hull';
    text(label, sx, sy + derelict.radius + 20, 11, derelict.detected ? AMBER : RED, 'center', 700);
  }

  function drawAsteroid(rock, camera) {
    const sx = rock.x - camera.x + VIEW.width / 2;
    const sy = rock.y - camera.y + VIEW.height / 2;
    if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#6b6258';
    ctx.beginPath();
    rock.verts.forEach((v, i) => {
      const px = Math.cos(v.a) * v.d * rock.radius;
      const py = Math.sin(v.a) * v.d * rock.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8d8272';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawShip(ship, camera, thrustMag, dt) {
    const sx = ship.x - camera.x + VIEW.width / 2;
    const sy = ship.y - camera.y + VIEW.height / 2;
    // Engine trail: a few fading sparks behind the nozzle (kept in world space).
    if (thrustMag > 0.1) {
      for (let i = 0; i < 2; i += 1) {
        particles.push({
          x: ship.x - Math.cos(ship.angle) * 16 + (Math.random() - 0.5) * 6,
          y: ship.y - Math.sin(ship.angle) * 16 + (Math.random() - 0.5) * 6,
          vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 30,
          vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 30,
          life: 0.5,
          max: 0.5,
        });
      }
    }
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.8;
      ctx.fillStyle = '#ffb46b';
      ctx.beginPath();
      ctx.arc(p.x - camera.x + VIEW.width / 2, p.y - camera.y + VIEW.height / 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    // Engine flame, flickering with thrust.
    if (thrustMag > 0.05) {
      const flicker = 1 + Math.sin(time * 40) * 0.25;
      const len = 20 * thrustMag * flicker;
      const flame = ctx.createLinearGradient(-12, 0, -12 - len, 0);
      flame.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.7)');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - len, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a sleek survey dart, pale against the dark.
    ctx.fillStyle = '#e8f1fa';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-14, -3);
    ctx.lineTo(-14, 3);
    ctx.lineTo(-6, 4);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7fa8c9';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#2c5f7a';
    ctx.beginPath();
    ctx.arc(8, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(-14, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Ship marker ring so the eye never loses it.
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawPulses(pulses, camera) {
    for (const pulse of pulses) {
      const sx = pulse.x - camera.x + VIEW.width / 2;
      const sy = pulse.y - camera.y + VIEW.height / 2;
      ctx.globalAlpha = Math.max(0, pulse.alpha);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, pulse.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(sx, sy, pulse.r * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const w = 216;
    const h = 172;
    const x = VIEW.width - w - 14;
    const y = VIEW.height - h - 14;
    panel(x, y, w, h);
    text('REACH MAP', x + 10, y + 13, 10, DIM, 'left', 700);
    const sx = (wx) => x + 8 + ((wx - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0)) * (w - 16);
    const sy = (wy) => y + 24 + ((wy - BOUNDS.y0) / (BOUNDS.y1 - BOUNDS.y0)) * (h - 32);
    for (const system of state.systems) {
      ctx.fillStyle = system.star.color;
      ctx.beginPath();
      ctx.arc(sx(system.x), sy(system.y), 3, 0, Math.PI * 2);
      ctx.fill();
      for (const planet of system.planets) {
        if (planet.type === 'station') continue;
        ctx.fillStyle = planet.surveyed ? GREEN : planet.detected ? AMBER : 'rgba(143,165,189,0.7)';
        ctx.beginPath();
        ctx.arc(sx(planet.x), sy(planet.y), planet.surveyed ? 2.6 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.derelict.detected) {
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(sx(state.derelict.x), sy(state.derelict.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx(state.ship.x), sy(state.ship.y), 5.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawHud(state, view) {
    // Top bar: identity, resources, clock.
    panel(10, 10, VIEW.width - 20, 44);
    text('RSV KESTREL', 24, 32, 15, INK, 'left', 800);
    text('MERIDIAN REACH SURVEY', 24, 46, 9, DIM, 'left', 600);
    const ship = state.ship;
    const fuelColor = ship.fuel < 25 ? RED : ship.fuel < 50 ? AMBER : ACCENT;
    text('FUEL', 300, 24, 10, DIM, 'left', 700);
    bar(300, 32, 130, 10, ship.fuel / 100, fuelColor);
    text(`${Math.round(ship.fuel)}`, 436, 37, 11, INK, 'left', 700);
    text('HULL', 470, 24, 10, DIM, 'left', 700);
    bar(470, 32, 130, 10, ship.hull / 100, ship.hull < 30 ? RED : GREEN);
    text(`${Math.round(ship.hull)}`, 606, 37, 11, INK, 'left', 700);
    text('DATA', 660, 24, 10, DIM, 'left', 700);
    text(String(state.data), 660, 40, 15, INK, 'left', 800);
    text('ARTIFACTS', 760, 24, 10, DIM, 'left', 700);
    text(`${state.artifacts.length} / 3`, 760, 40, 15, state.artifacts.length > 0 ? AMBER : INK, 'left', 800);
    text('SYSTEMS', 880, 24, 10, DIM, 'left', 700);
    text(`${state.systemsCharted} / 6`, 880, 40, 15, INK, 'left', 800);
    text('PLANETS', 980, 24, 10, DIM, 'left', 700);
    text(`${state.planetsSurveyed} / 18`, 980, 40, 15, INK, 'left', 800);
    text(formatTime(state.time), VIEW.width - 24, 32, 15, INK, 'right', 700);
    text(view.muted ? 'SOUND OFF [B]' : 'SOUND ON [B]', VIEW.width - 24, 46, 9, DIM, 'right', 600);

    // Objectives, top left.
    panel(10, 64, 232, 92);
    text('MISSION — CHART THE REACH', 22, 80, 10, ACCENT, 'left', 700);
    text(`${state.planetsSurveyed >= 18 ? '✓' : '○'}  Survey all 18 planets  (${state.planetsSurveyed}/18)`, 22, 100, 11, INK, 'left', 500);
    text(`${state.systemsCharted >= 6 ? '✓' : '○'}  Chart all 6 systems  (${state.systemsCharted}/6)`, 22, 118, 11, INK, 'left', 500);
    text(`${state.derelict.surveyed ? '✓' : '○'}  Find the SS Meridian Dawn`, 22, 136, 11, state.derelict.surveyed ? GREEN : INK, 'left', 500);

    // Ship's log, right side.
    panel(VIEW.width - 302, 64, 292, 196);
    text("SHIP'S LOG", VIEW.width - 290, 80, 10, ACCENT, 'left', 700);
    const entries = state.log.slice(0, 7);
    entries.forEach((entry, i) => {
      const color = entry.kind === 'hit' ? RED : entry.kind === 'artifact' || entry.kind === 'derelict' ? AMBER : entry.kind === 'survey' || entry.kind === 'system' ? GREEN : DIM;
      text(formatTime(entry.time), VIEW.width - 290, 100 + i * 21, 10, DIM, 'left', 600, '"SF Mono", Consolas, monospace');
      const clipped = entry.text.length > 52 ? entry.text.slice(0, 51) + '…' : entry.text;
      text(clipped, VIEW.width - 248, 100 + i * 21, 10, color, 'left', 500);
    });
    if (entries.length === 0) text('No entries yet.', VIEW.width - 290, 100, 10, DIM, 'left', 500);

    // Context prompt, bottom centre.
    const interact = view.interact;
    let prompt = 'WASD / arrows thrust · Click to set a course · Space scans · M star chart';
    if (interact) {
      if (interact.kind === 'survey') {
        const pct = state.survey ? Math.round(state.survey.progress * 100) : 0;
        prompt = `Hold E — surveying ${interact.body.name} (${pct}%)`;
      } else if (interact.kind === 'derelict') {
        const pct = state.survey ? Math.round(state.survey.progress * 100) : 0;
        prompt = `Hold E — boarding the ${interact.body.name} (${pct}%)`;
      } else if (interact.kind === 'dock') prompt = 'Hold E — docked at Meridian Station: refuelling + repairing';
      else if (interact.kind === 'scoop') prompt = `Hold E — scooping fuel from ${interact.body.name}`;
    } else if (ship.fuel < 25) {
      prompt = 'FUEL LOW — return to Meridian Station or scoop a gas giant (Pyre, Boreas, Shroud)';
    }
    const promptWidth = ctx.measureText(prompt).width + 28;
    panel((VIEW.width - promptWidth) / 2, VIEW.height - 34, promptWidth, 24);
    text(prompt, VIEW.width / 2, VIEW.height - 22, 11, interact ? AMBER : INK, 'center', 600);

    // Survey progress ring around the target — only while it is the live target,
    // so a survey paused by docking does not paint a ring over the wrong body.
    if (state.survey && interact && interact.body === state.survey.body) {
      const target = state.survey.body;
      const camera = view.camera;
      const sx = target.x - camera.x + VIEW.width / 2;
      const sy = target.y - camera.y + VIEW.height / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, target.radius + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(sx, sy, target.radius + 16, -Math.PI / 2, -Math.PI / 2 + state.survey.progress * Math.PI * 2);
      ctx.stroke();
    }
    // Nav target marker.
    if (view.navTarget) {
      const camera = view.camera;
      const sx = view.navTarget.x - camera.x + VIEW.width / 2;
      const sy = view.navTarget.y - camera.y + VIEW.height / 2;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy);
      ctx.lineTo(sx + 8, sy);
      ctx.moveTo(sx, sy - 8);
      ctx.lineTo(sx, sy + 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawMinimap(state);
  }

  function drawChart(state) {
    ctx.fillStyle = 'rgba(3, 5, 10, 0.88)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('STAR CHART — THE MERIDIAN REACH', VIEW.width / 2, 48, 20, INK, 'center', 800);
    text('Press M to close · Amber: detected · Green: charted · Red: the lost ship', VIEW.width / 2, 74, 12, DIM, 'center', 500);
    const mapW = 880;
    const mapH = 520;
    const ox = (VIEW.width - mapW) / 2;
    const oy = 100;
    const mx = (wx) => ox + ((wx - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0)) * mapW;
    const my = (wy) => oy + ((wy - BOUNDS.y0) / (BOUNDS.y1 - BOUNDS.y0)) * mapH;
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx(-1900), my(-700));
    ctx.lineTo(mx(300), my(-1500));
    ctx.lineTo(mx(2100), my(-600));
    ctx.lineTo(mx(1900), my(1300));
    ctx.lineTo(mx(-300), my(1600));
    ctx.lineTo(mx(-2100), my(900));
    ctx.closePath();
    ctx.stroke();
    for (const system of state.systems) {
      const cx = mx(system.x);
      const cy = my(system.y);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
      glow.addColorStop(0, system.star.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = system.star.color;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      text(system.name.toUpperCase(), cx, cy - 18, 12, INK, 'center', 700);
      const surveyed = system.planets.filter((p) => p.type !== 'station' && p.surveyed).length;
      const total = system.planets.filter((p) => p.type !== 'station').length;
      text(`${surveyed}/${total} planets`, cx, cy + 20, 10, surveyed === total ? GREEN : DIM, 'center', 600);
      for (const planet of system.planets) {
        if (planet.type === 'station') continue;
        ctx.fillStyle = planet.surveyed ? GREEN : planet.detected ? AMBER : 'rgba(143,165,189,0.6)';
        ctx.beginPath();
        ctx.arc(mx(planet.x), my(planet.y), 4, 0, Math.PI * 2);
        ctx.fill();
        if (planet.detected || planet.surveyed) {
          text(planet.name, mx(planet.x), my(planet.y) - 9, 10, DIM, 'center', 500);
        }
      }
    }
    // Station + derelict markers.
    ctx.fillStyle = '#d7e5f2';
    ctx.beginPath();
    ctx.arc(mx(state.station.x), my(state.station.y), 4, 0, Math.PI * 2);
    ctx.fill();
    text('Meridian Station', mx(state.station.x), my(state.station.y) - 10, 10, INK, 'center', 600);
    if (state.derelict.detected) {
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(mx(state.derelict.x), my(state.derelict.y), 5, 0, Math.PI * 2);
      ctx.fill();
      text('SS Meridian Dawn', mx(state.derelict.x), my(state.derelict.y) - 10, 10, RED, 'center', 700);
    } else {
      text('?  Something drifts in the Veil…', mx(state.derelict.x), my(state.derelict.y), 11, DIM, 'center', 500);
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx(state.ship.x), my(state.ship.y), 4, 0, Math.PI * 2);
    ctx.fill();
    text('KESTREL', mx(state.ship.x), my(state.ship.y) + 14, 10, '#ffffff', 'center', 700);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3, 5, 10, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('K E S T R E L', VIEW.width / 2, 150, 64, INK, 'center', 800, 'Georgia, serif');
    text('SURVEY OF THE MERIDIAN REACH', VIEW.width / 2, 196, 16, ACCENT, 'center', 700);
    text('Six star systems. Eighteen worlds. One lost colony ship.', VIEW.width / 2, 240, 14, DIM, 'center', 500);
    text('Fly the survey vessel RSV Kestrel. Scan the dark, survey every planet,', VIEW.width / 2, 280, 13, INK, 'center', 500);
    text('mind your fuel — and find the SS Meridian Dawn before the Reach keeps its secret.', VIEW.width / 2, 302, 13, INK, 'center', 500);
    panel(VIEW.width / 2 - 260, 340, 520, 148);
    text('HOW TO FLY', VIEW.width / 2, 362, 12, ACCENT, 'center', 700);
    text('WASD / arrows — thrust      Click — set a course', VIEW.width / 2, 388, 12, INK, 'center', 500);
    text('E (hold) — survey · dock · scoop fuel', VIEW.width / 2, 410, 12, INK, 'center', 500);
    text('Space — scan pulse      M — star chart      P — pause      B — sound', VIEW.width / 2, 432, 12, INK, 'center', 500);
    text('Fuel burns when you thrust. Refuel at Meridian Station or scoop a gas giant.', VIEW.width / 2, 462, 12, AMBER, 'center', 500);
    const pulse = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.globalAlpha = pulse;
    text('PRESS ENTER OR CLICK TO LAUNCH', VIEW.width / 2, 540, 16, INK, 'center', 800);
    ctx.globalAlpha = 1;
    if (best > 0) text(`Best survey so far: ${best} data`, VIEW.width / 2, 576, 12, DIM, 'center', 500);
  }

  function drawEnd(state, won, best) {
    ctx.fillStyle = 'rgba(3, 5, 10, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (won) {
      text('MISSION COMPLETE', VIEW.width / 2, 170, 48, GREEN, 'center', 800, 'Georgia, serif');
      text('The Meridian Reach is fully charted — and the Dawn is coming home.', VIEW.width / 2, 216, 14, INK, 'center', 500);
    } else {
      text(state.over === 'destroyed' ? 'SHIP LOST' : 'ADRIFT', VIEW.width / 2, 170, 48, RED, 'center', 800, 'Georgia, serif');
      text(state.over === 'destroyed' ? 'The Kestrel broke apart on the rocks of the Reach.' : 'Fuel spent, the Kestrel drifts silent between the stars.', VIEW.width / 2, 216, 14, INK, 'center', 500);
    }
    panel(VIEW.width / 2 - 230, 260, 460, 170);
    text('MISSION REPORT', VIEW.width / 2, 284, 12, ACCENT, 'center', 700);
    text(`Data gathered:  ${state.data}`, VIEW.width / 2, 314, 14, INK, 'center', 600);
    text(`Planets surveyed:  ${state.planetsSurveyed} / 18`, VIEW.width / 2, 340, 14, INK, 'center', 600);
    text(`Systems charted:  ${state.systemsCharted} / 6`, VIEW.width / 2, 366, 14, INK, 'center', 600);
    text(`Artifacts:  ${state.artifacts.length} / 3`, VIEW.width / 2, 392, 14, INK, 'center', 600);
    text(`Mission time:  ${formatTime(state.time)}`, VIEW.width / 2, 418, 14, INK, 'center', 600);
    if (best > 0) text(`Best survey: ${best} data`, VIEW.width / 2, 470, 12, DIM, 'center', 500);
    const pulse = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.globalAlpha = pulse;
    text('PRESS ENTER OR CLICK TO FLY AGAIN', VIEW.width / 2, 520, 15, INK, 'center', 800);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 5, 10, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10, 40, INK, 'center', 800, 'Georgia, serif');
    text('P or Esc to resume · M for the star chart', VIEW.width / 2, VIEW.height / 2 + 32, 13, DIM, 'center', 500);
  }

  /** Paint one frame. `view` carries the screen, the best score and UI state. */
  function draw(state, view, dt) {
    time += dt;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    const ship = state.ship;
    const camera = { x: ship.x, y: ship.y };
    view.camera = camera;
    drawBackground(camera);
    // Every world drawing below converts world coordinates to screen coordinates
    // itself (sx = x - camera.x + width/2): no canvas transform is in play.
    for (const system of state.systems) drawStar(system, camera);
    for (const system of state.systems) {
      for (const planet of system.planets) {
        if (planet.type !== 'station') drawPlanet(planet, camera, ship);
      }
    }
    drawStation(state.station, camera);
    drawDerelict(state.derelict, camera);
    for (const rock of state.asteroids) drawAsteroid(rock, camera);
    drawPulses(state.pulses, camera);
    drawShip(ship, camera, view.thrustMag, dt);
    if (view.screen === SCREEN_TITLE) {
      drawTitle(state, view.best);
      return;
    }
    drawHud(state, view);
    if (view.chartOpen) drawChart(state);
    if (view.screen === SCREEN_PAUSED) drawPaused();
    else if (view.screen === SCREEN_WIN) drawEnd(state, true, view.best);
    else if (view.screen === SCREEN_OVER) drawEnd(state, false, view.best);
  }

  return { draw };
}
