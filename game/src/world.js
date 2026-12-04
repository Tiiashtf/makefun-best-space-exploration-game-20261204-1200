// KESTREL: the world and its rules. One star map, six systems, eighteen planets
// to survey, one lost colony ship to find. The ship flies with real inertia;
// fuel makes every route a decision; the log remembers everything found.

import { ARTIFACTS, BELTS, DERELICT, MISSION, SHIP, SURVEY, SYSTEMS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_SURVEYED = 2;
export const EVENT_ARTIFACT = 4;
export const EVENT_SYSTEM = 8;
export const EVENT_DERELICT = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_SCAN = 128;

/** How many planets there are to survey across the whole Reach. */
export function countSurveyable() {
  let total = 0;
  for (const system of SYSTEMS) {
    for (const planet of system.planets) {
      if (planet.type !== 'station') total += 1;
    }
  }
  return total;
}

export function createWorld(random) {
  let state;

  function buildPlanets(system) {
    return system.planets.map((planet, index) => {
      const angle = random.range(0, Math.PI * 2);
      const period = 260 + planet.orbit * 0.35 + index * 40;
      return {
        ...planet,
        systemId: system.id,
        systemName: system.name,
        starX: system.x,
        starY: system.y,
        angle,
        angularSpeed: (Math.PI * 2) / period,
        x: system.x + Math.cos(angle) * planet.orbit,
        y: system.y + Math.sin(angle) * planet.orbit,
        surveyed: false,
        detected: false,
        artifact: ARTIFACTS[planet.name] ?? null,
        artifactTaken: false,
        // Surface detail: seeded speckles and bands, drawn by the renderer.
        speckles: Array.from({ length: 14 }, () => ({
          a: random.range(0, Math.PI * 2),
          d: random.range(0.15, 0.85),
          r: random.range(0.08, 0.22),
        })),
        bands: Array.from({ length: 4 }, () => ({
          y: random.range(-0.7, 0.7),
          h: random.range(0.08, 0.2),
        })),
      };
    });
  }

  function buildAsteroids() {
    const rocks = [];
    for (const belt of BELTS) {
      for (let i = 0; i < belt.count; i += 1) {
        const angle = random.range(0, Math.PI * 2);
        const dist = random.range(0, belt.spread);
        const speed = random.range(4, 14);
        const heading = random.range(0, Math.PI * 2);
        rocks.push({
          x: belt.x + Math.cos(angle) * dist,
          y: belt.y + Math.sin(angle) * dist * 0.7,
          vx: Math.cos(heading) * speed,
          vy: Math.sin(heading) * speed,
          radius: random.range(9, 26),
          rot: random.range(0, Math.PI * 2),
          spin: random.range(-0.4, 0.4),
          verts: Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return { a, d: random.range(0.7, 1.05) };
          }),
        });
      }
    }
    return rocks;
  }

  function log(text, kind = 'info') {
    state.log.unshift({ time: state.time, text, kind });
    if (state.log.length > 40) state.log.length = 40;
  }

  function reset() {
    const home = SYSTEMS[0];
    const station = {
      name: 'Meridian Station',
      type: 'station',
      x: home.x + 210,
      y: home.y - 150,
      radius: 30,
      systemId: home.id,
      systemName: home.name,
    };
    state = {
      time: 0,
      ship: {
        x: station.x + 90,
        y: station.y + 60,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        hull: SHIP.hull,
        fuel: SHIP.fuel,
      },
      systems: SYSTEMS.map((system) => ({
        ...system,
        star: { ...system.star },
        planets: buildPlanets(system),
      })),
      station,
      derelict: {
        name: DERELICT.name,
        x: DERELICT.x + DERELICT.dx,
        y: DERELICT.y + DERELICT.dy,
        radius: DERELICT.radius,
        surveyed: false,
        detected: false,
      },
      asteroids: buildAsteroids(),
      data: 0,
      artifacts: [],
      planetsSurveyed: 0,
      systemsCharted: 0,
      scanCooldown: 0,
      survey: null,
      pulses: [],
      log: [],
      hitGrace: 0,
      strandedTimer: 0,
      docked: false,
      scooping: false,
      over: null,
      won: false,
    };
    log('RSV Kestrel launched from Meridian Station.', 'info');
    log('Mission: survey all 18 planets, find the SS Meridian Dawn.', 'info');
    log('E surveys a planet. Space scans. M opens the star chart.', 'info');
  }

  reset();

  /** The nearest body the ship can survey, dock at or scoop from, if any. */
  function nearestInteractable() {
    const ship = state.ship;
    // Continuity first: a survey in progress keeps its target even when the
    // station or another body is a touch nearer, so the survey cannot be
    // reset by a flip-flopping nearest body.
    if (state.survey) {
      const body = state.survey.body;
      const dist = Math.hypot(body.x - ship.x, body.y - ship.y) - body.radius;
      if (dist < SURVEY.range) return { body, kind: state.survey.kind, dist };
      state.survey = null;
    }
    let best = null;
    let bestDist = Infinity;
    const consider = (body, kind, range) => {
      const dx = body.x - ship.x;
      const dy = body.y - ship.y;
      const dist = Math.hypot(dx, dy) - body.radius;
      if (dist < range && dist < bestDist) {
        bestDist = dist;
        best = { body, kind, dist };
      }
    };
    for (const system of state.systems) {
      for (const planet of system.planets) {
        if (planet.type === 'station') continue;
        if (!planet.surveyed) consider(planet, 'survey', SURVEY.range);
        else if (planet.fuel) consider(planet, 'scoop', SURVEY.range);
      }
    }
    if (!state.derelict.surveyed) consider(state.derelict, 'derelict', SURVEY.range);
    consider(state.station, 'dock', SURVEY.dockRange);
    return best;
  }

  function finishSurvey(target) {
    const ship = state.ship;
    if (target.kind === 'survey') {
      const planet = target.body;
      planet.surveyed = true;
      planet.detected = true;
      state.planetsSurveyed += 1;
      state.data += planet.data;
      log(`Surveyed ${planet.name} — ${planet.type} world, +${planet.data} data.`, 'survey');
      if (planet.artifact && !planet.artifactTaken) {
        planet.artifactTaken = true;
        state.artifacts.push(planet.artifact.name);
        state.data += planet.artifact.data;
        log(`Artifact recovered: ${planet.artifact.name} (+${planet.artifact.data} data).`, 'artifact');
      }
      const system = state.systems.find((s) => s.id === planet.systemId);
      const done = system.planets.filter((p) => p.type !== 'station').every((p) => p.surveyed);
      if (done) {
        state.systemsCharted += 1;
        state.data += MISSION.systemBonus;
        log(`${system.name} system fully charted (+${MISSION.systemBonus} data).`, 'system');
      }
      return EVENT_SURVEYED | (planet.artifactTaken ? EVENT_ARTIFACT : 0) | (done ? EVENT_SYSTEM : 0);
    }
    state.derelict.surveyed = true;
    state.derelict.detected = true;
    state.data += MISSION.derelictBonus;
    log(`Found the ${DERELICT.name} — adrift, crew logs intact (+${MISSION.derelictBonus} data).`, 'derelict');
    if (state.planetsSurveyed >= countSurveyable()) {
      state.won = true;
      log('Mission complete: the Meridian Reach is fully charted.', 'win');
      return EVENT_DERELICT | EVENT_WIN;
    }
    log('One task remains: survey every planet to complete the chart.', 'info');
    return EVENT_DERELICT;
  }

  function fireScan() {
    state.pulses.push({ x: state.ship.x, y: state.ship.y, r: 40, alpha: 0.9 });
    state.scanCooldown = SURVEY.scanCooldown;
    let found = 0;
    const consider = (body) => {
      if (body.detected) return;
      const dist = Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
      if (dist <= SURVEY.scanRadius) {
        body.detected = true;
        found += 1;
      }
    };
    for (const system of state.systems) {
      for (const planet of system.planets) {
        if (planet.type !== 'station') consider(planet);
      }
    }
    consider(state.derelict);
    if (found > 0) log(`Scan: ${found} new contact${found === 1 ? '' : 's'} on the chart.`, 'scan');
    return EVENT_SCAN;
  }

  /**
   * Advance the world one fixed step.
   * `thrust` is -1..1 on each axis, `interact` is E held, `nav` is a world-space
   * target or null, `scan` requests a scan pulse. Returns an event bitmask.
   */
  function step(dt, thrust, interact, nav, scan) {
    if (state.over || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    const ship = state.ship;
    state.time += dt;
    state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    state.hitGrace = Math.max(0, state.hitGrace - dt);

    // Planets drift along their orbits; asteroids tumble on.
    for (const system of state.systems) {
      for (const planet of system.planets) {
        planet.angle += planet.angularSpeed * dt;
        planet.x = planet.starX + Math.cos(planet.angle) * planet.orbit;
        planet.y = planet.starY + Math.sin(planet.angle) * planet.orbit;
      }
    }
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.spin * dt;
    }

    // Steering: keys win over the nav target; the nav target flies itself.
    let tx = thrust.x;
    let ty = thrust.y;
    if (tx === 0 && ty === 0 && nav) {
      const dx = nav.x - ship.x;
      const dy = nav.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 24) {
        const slow = Math.min(1, dist / 260);
        tx = (dx / dist) * slow;
        ty = (dy / dist) * slow;
      }
    }
    const mag = Math.min(1, Math.hypot(tx, ty));
    if (mag > 0 && ship.fuel > 0) {
      const nx = tx / (Math.hypot(tx, ty) || 1);
      const ny = ty / (Math.hypot(tx, ty) || 1);
      ship.vx += nx * SHIP.accel * mag * dt;
      ship.vy += ny * SHIP.accel * mag * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.burn * mag * dt);
      const targetAngle = Math.atan2(ny, nx);
      let diff = targetAngle - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += diff * Math.min(1, dt * 10);
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (speed > 12) {
      const targetAngle = Math.atan2(ship.vy, ship.vx);
      let diff = targetAngle - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += diff * Math.min(1, dt * 4);
    }

    // Scan pulses expand and fade.
    for (const pulse of state.pulses) {
      pulse.r += 620 * dt;
      pulse.alpha -= dt * 0.55;
    }
    state.pulses = state.pulses.filter((p) => p.alpha > 0 && p.r < SURVEY.scanRadius + 60);
    if (scan && state.scanCooldown <= 0) events |= fireScan();

    // Interact: survey, dock, scoop — one at a time, nearest first.
    const target = nearestInteractable();
    state.docked = false;
    state.scooping = false;
    if (interact && target) {
      if (target.kind === 'survey' || target.kind === 'derelict') {
        if (!state.survey || state.survey.body !== target.body) {
          state.survey = { body: target.body, kind: target.kind, progress: 0 };
        }
        state.survey.progress += dt / SURVEY.seconds;
        if (state.survey.progress >= 1) {
          events |= finishSurvey(target);
          state.survey = null;
        }
      } else if (target.kind === 'dock') {
        state.docked = true;
        ship.fuel = Math.min(SHIP.fuel, ship.fuel + SURVEY.dockFuelRate * dt);
        ship.hull = Math.min(SHIP.hull, ship.hull + SURVEY.dockRepairRate * dt);
      } else if (target.kind === 'scoop') {
        state.scooping = true;
        ship.fuel = Math.min(SHIP.fuel, ship.fuel + SURVEY.scoopRate * dt);
      }
    } else {
      state.survey = null;
    }

    // Asteroid hits: bounce off, lose hull, brief grace so one rock hits once.
    if (state.hitGrace <= 0) {
      for (const rock of state.asteroids) {
        const dx = ship.x - rock.x;
        const dy = ship.y - rock.y;
        const dist = Math.hypot(dx, dy);
        const min = rock.radius + SHIP.radius;
        if (dist < min && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const dot = ship.vx * nx + ship.vy * ny;
          if (dot < 0) {
            ship.vx -= 2 * dot * nx;
            ship.vy -= 2 * dot * ny;
          }
          ship.vx += nx * 60;
          ship.vy += ny * 60;
          ship.x = rock.x + nx * min;
          ship.y = rock.y + ny * min;
          ship.hull = Math.max(0, ship.hull - SHIP.asteroidDamage);
          state.hitGrace = SHIP.hitGrace;
          log(`Asteroid strike — hull ${Math.round(ship.hull)}.`, 'hit');
          events |= EVENT_HIT;
          break;
        }
      }
    }

    // Endings: destroyed, stranded, or the mission complete.
    if (ship.hull <= 0) {
      state.over = 'destroyed';
      log('Hull breach — the Kestrel is lost.', 'hit');
      return events | EVENT_OVER;
    }
    const nearHelp = target && (target.kind === 'dock' || target.kind === 'scoop');
    if (ship.fuel <= 0 && speed < 8 && !nearHelp) {
      state.strandedTimer += dt;
      if (state.strandedTimer > 2) {
        state.over = 'stranded';
        log('Fuel exhausted, adrift between the stars.', 'hit');
        return events | EVENT_OVER;
      }
    } else {
      state.strandedTimer = 0;
    }
    if (state.won) return events | EVENT_WIN;
    return events;
  }

  return {
    get state() {
      return state;
    },
    reset,
    step,
    nearestInteractable,
    countSurveyable,
  };
}
