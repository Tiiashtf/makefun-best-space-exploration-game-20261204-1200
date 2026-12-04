// KESTREL: an autopilot that plays the real game — same thrust, survey and scan
// rules a player uses. The screenshot scenes steer with it, and the self-play
// test proves the mission is finishable end to end.

import { SHIP, SURVEY } from './config.js';

/** Steer the ship by matching a desired velocity toward a target point. */
function steerToward(ship, target, arriveRadius) {
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { x: 0, y: 0 };
  const cruise = Math.min(SHIP.maxSpeed * 0.85, 60 + dist * 0.55);
  const desiredX = (dx / dist) * cruise;
  const desiredY = (dy / dist) * cruise;
  // Proportional control: thrust closes the gap between current and desired
  // velocity, so the ship brakes itself into the target instead of overshooting.
  let ax = (desiredX - ship.vx) * 0.02;
  let ay = (desiredY - ship.vy) * 0.02;
  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  return { x: ax, y: ay, dist };
}

function nearestFuel(state) {
  const ship = state.ship;
  let best = { body: state.station, kind: 'dock', dist: Math.hypot(state.station.x - ship.x, state.station.y - ship.y) };
  // Any gas giant works: the pilot surveys it first if it has not been, then scoops.
  for (const system of state.systems) {
    for (const planet of system.planets) {
      if (!planet.fuel) continue;
      const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
      if (dist < best.dist) best = { body: planet, kind: 'scoop', dist };
    }
  }
  return best;
}

/** Push away from any rock close enough to hit: belts are crossed, not rammed. */
function avoidRocks(state, thrust) {
  const ship = state.ship;
  let ax = thrust.x;
  let ay = thrust.y;
  for (const rock of state.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const danger = rock.radius + SHIP.radius + 110;
    if (dist < danger && dist > 0.01) {
      const weight = ((danger - dist) / danger) * 1.6;
      ax += (dx / dist) * weight;
      ay += (dy / dist) * weight;
    }
  }
  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  return { x: ax, y: ay };
}

export function createAutopilot() {
  let scanTimer = 2;
  let currentGoal = 'survey';
  // Hysteresis: once a refuel or repair run starts, it finishes (fuel >= 95,
  // hull >= 95) instead of leaving at the trigger level and coming straight back.
  let refueling = false;
  let repairing = false;

  /** One decision per fixed step. Returns thrust, interact, scan and a label. */
  function decide(state, dt) {
    scanTimer -= dt;
    const ship = state.ship;
    const surveyable = [];
    for (const system of state.systems) {
      for (const planet of system.planets) {
        if (planet.type !== 'station' && !planet.surveyed) surveyable.push(planet);
      }
    }
    if (ship.fuel < 32) refueling = true;
    if (ship.fuel >= 95) refueling = false;
    if (ship.hull < 45) repairing = true;
    if (ship.hull >= 95) repairing = false;
    const needFuel = refueling;
    const needRepair = repairing;
    const scan = scanTimer <= 0;
    if (scan) scanTimer = 5;

    // Fuel first: a dry ship is a lost ship. Repairs send it home instead.
    if (needFuel || needRepair) {
      const fuel = needRepair
        ? { body: state.station, kind: 'dock', dist: Math.hypot(state.station.x - ship.x, state.station.y - ship.y) }
        : nearestFuel(state);
      const range = fuel.kind === 'dock' ? SURVEY.dockRange : SURVEY.range;
      const dist = Math.hypot(fuel.body.x - ship.x, fuel.body.y - ship.y) - fuel.body.radius;
      currentGoal = fuel.kind === 'dock' ? 'refuel at Meridian Station' : `scoop fuel at ${fuel.body.name}`;
      if (dist < range * 0.8) {
        return { thrust: { x: 0, y: 0 }, interact: true, scan, goal: currentGoal };
      }
      const steer = steerToward(ship, fuel.body, 0);
      const thrust = avoidRocks(state, { x: steer.x, y: steer.y });
      return { thrust, interact: false, scan, goal: currentGoal };
    }

    // Then the nearest unsurveyed planet.
    if (surveyable.length > 0) {
      let target = surveyable[0];
      let bestDist = Infinity;
      for (const planet of surveyable) {
        const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
        if (dist < bestDist) {
          bestDist = dist;
          target = planet;
        }
      }
      currentGoal = `survey ${target.name}`;
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y) - target.radius;
      if (dist < SURVEY.range * 0.85) {
        // Hold station: kill velocity while the survey runs.
        const hold = { x: -ship.vx * 0.02, y: -ship.vy * 0.02 };
        const mag = Math.hypot(hold.x, hold.y);
        const base = mag > 1 ? { x: hold.x / mag, y: hold.y / mag } : hold;
        return { thrust: avoidRocks(state, base), interact: true, scan, goal: currentGoal };
      }
      const steer = steerToward(ship, target, 0);
      return { thrust: avoidRocks(state, { x: steer.x, y: steer.y }), interact: false, scan, goal: currentGoal };
    }

    // Finally the derelict: the mission ends when it is surveyed.
    if (!state.derelict.surveyed) {
      const target = state.derelict;
      currentGoal = 'board the SS Meridian Dawn';
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y) - target.radius;
      if (dist < SURVEY.range * 0.85) {
        const hold = { x: -ship.vx * 0.02, y: -ship.vy * 0.02 };
        const mag = Math.hypot(hold.x, hold.y);
        const base = mag > 1 ? { x: hold.x / mag, y: hold.y / mag } : hold;
        return { thrust: avoidRocks(state, base), interact: true, scan, goal: currentGoal };
      }
      const steer = steerToward(ship, target, 0);
      return { thrust: avoidRocks(state, { x: steer.x, y: steer.y }), interact: false, scan, goal: currentGoal };
    }

    return { thrust: { x: 0, y: 0 }, interact: false, scan, goal: 'mission complete' };
  }

  return {
    decide,
    get goal() {
      return currentGoal;
    },
  };
}
