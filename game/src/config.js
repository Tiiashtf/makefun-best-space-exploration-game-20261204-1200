// KESTREL — Survey of the Meridian Reach: fixed tuning and the star map's shape.
// One file, one job: every number the rest of the game shares lives here, so a
// balance change is a one-line edit and no other file has to agree with it.

/** Fixed simulation step, seconds. The loop and the shot staging both step in these. */
export const STEP = 1 / 60;
/** Best-survey record key in localStorage. */
export const BEST_KEY = 'kestrel-best-data-v1';
/** Ship lives are not a thing here: the hull is. Hull 0 ends the run destroyed. */
export const SHIP = {
  /** Thrust acceleration, world units per second squared. */
  accel: 260,
  /** Soft top speed; drag holds the ship near it. */
  maxSpeed: 330,
  /** Velocity kept each second while coasting (exponential drag). */
  drag: 0.14,
  /** Hull points at launch. */
  hull: 100,
  /** Fuel units at launch. */
  fuel: 100,
  /** Fuel burned per second at full thrust. */
  burn: 2.1,
  /** Hull lost on an asteroid hit, before the brief invulnerability window. */
  asteroidDamage: 9,
  /** Seconds after a hit during which no further hit lands. */
  hitGrace: 0.9,
  /** Ship's collision radius, world units. */
  radius: 14,
};
/** Survey rules: how close, how long, what a scan costs and reaches. */
export const SURVEY = {
  /** Hold-to-survey range beyond a planet's edge. */
  range: 130,
  /** Seconds of holding E beside a planet to finish its survey. */
  seconds: 2.4,
  /** Scan pulse reach, world units. */
  scanRadius: 900,
  /** Seconds between automatic scans the autopilot may trigger; a player scans free. */
  scanCooldown: 1.2,
  /** Fuel a gas-giant scoop restores per second while held. */
  scoopRate: 14,
  /** Fuel the station restores per second while docked, and hull repaired per second. */
  dockFuelRate: 26,
  dockRepairRate: 8,
  /** Docking range beyond the station's edge. */
  dockRange: 150,
};
/** Mission clock: a run is scored on data, artifacts and time, never on a hard limit. */
export const MISSION = {
  /** Data points for charting a whole system (all its planets surveyed). */
  systemBonus: 150,
  /** Data points for finding the derelict colony ship. */
  derelictBonus: 400,
};
/** The Meridian Reach: six systems on a loose ring, home at the centre-left. */
export const SYSTEMS = [
  {
    id: 'meridian',
    name: 'Meridian',
    x: -1900, y: -700,
    star: { name: 'Meridian Prime', radius: 64, color: '#ffd27a', glow: '#ff9a3c' },
    home: true,
    planets: [
      { name: 'Haven', type: 'terran', orbit: 330, radius: 42, data: 120, color: '#4fae6b', detail: '#2c6e44' },
      { name: 'Kestrel Yard', type: 'station', orbit: 0, radius: 0, data: 0, color: '#9fb4c7', detail: '#5d7488' },
      { name: 'Rustfall', type: 'desert', orbit: 560, radius: 34, data: 90, color: '#d08a4e', detail: '#8a5a2e' },
      { name: 'Pale', type: 'ice', orbit: 780, radius: 30, data: 100, color: '#bcd9e8', detail: '#6f93a8' },
    ],
  },
  {
    id: 'thalassa',
    name: 'Thalassa',
    x: 300, y: -1500,
    star: { name: 'Thalassa', radius: 56, color: '#7ec8ff', glow: '#3c7dff' },
    planets: [
      { name: 'Thalassa', type: 'ocean', orbit: 320, radius: 46, data: 140, color: '#3f8fd2', detail: '#1f5c8f' },
      { name: 'Brine', type: 'ocean', orbit: 520, radius: 30, data: 100, color: '#59a8c9', detail: '#2e6b84' },
      { name: 'Skerry', type: 'rock', orbit: 700, radius: 24, data: 80, color: '#9a8f80', detail: '#6b6156' },
    ],
  },
  {
    id: 'ember',
    name: 'Ember',
    x: 2100, y: -600,
    star: { name: 'Ember', radius: 60, color: '#ff8a5c', glow: '#e83c1e' },
    planets: [
      { name: 'Cinder', type: 'volcanic', orbit: 300, radius: 38, data: 130, color: '#c65a3a', detail: '#7e2f1c' },
      { name: 'Ashen', type: 'rock', orbit: 480, radius: 28, data: 90, color: '#8d7f74', detail: '#5c534b' },
      { name: 'Pyre', type: 'gas', orbit: 700, radius: 58, data: 110, color: '#e0a458', detail: '#a8763a', fuel: true },
    ],
  },
  {
    id: 'verdant',
    name: 'Verdant',
    x: 1900, y: 1300,
    star: { name: 'Verdant', radius: 54, color: '#a8e07a', glow: '#5da83c' },
    planets: [
      { name: 'Loam', type: 'terran', orbit: 310, radius: 44, data: 130, color: '#5fae5f', detail: '#357a3a' },
      { name: 'Moss', type: 'jungle', orbit: 500, radius: 36, data: 120, color: '#7cc46a', detail: '#4a8a44' },
      { name: 'Thorn', type: 'rock', orbit: 690, radius: 26, data: 85, color: '#a89a7a', detail: '#77694f' },
    ],
  },
  {
    id: 'glacier',
    name: 'Glacier',
    x: -300, y: 1600,
    star: { name: 'Glacier', radius: 58, color: '#cfe8ff', glow: '#8fb8e8' },
    planets: [
      { name: 'Frost', type: 'ice', orbit: 330, radius: 40, data: 120, color: '#cfe0ea', detail: '#7e9cb0' },
      { name: 'Rime', type: 'ice', orbit: 540, radius: 30, data: 100, color: '#b8d4e2', detail: '#6f93a8' },
      { name: 'Boreas', type: 'gas', orbit: 760, radius: 60, data: 110, color: '#a8c8d8', detail: '#6f93a8', fuel: true },
    ],
  },
  {
    id: 'veil',
    name: 'The Veil',
    x: -2100, y: 900,
    star: { name: 'Veil', radius: 50, color: '#c9a0ff', glow: '#7a4fd0' },
    planets: [
      { name: 'Hush', type: 'rock', orbit: 320, radius: 32, data: 130, color: '#8a7aa8', detail: '#5c4f78' },
      { name: 'Lumen', type: 'crystal', orbit: 520, radius: 36, data: 160, color: '#d8b8ff', detail: '#9370c8' },
      { name: 'Shroud', type: 'gas', orbit: 720, radius: 54, data: 110, color: '#b08ad8', detail: '#7a55a8', fuel: true },
    ],
  },
];
/** The lost colony ship, adrift in the Veil system: surveying it ends the mission. */
export const DERELICT = {
  name: 'SS Meridian Dawn',
  systemId: 'veil',
  x: -2100, y: 900,
  /** Offset from the Veil star so it sits off the beaten path. */
  dx: -560, dy: 420,
  radius: 26,
};
/** Artifacts hidden on three named planets; each is worth data and a log line of its own. */
export const ARTIFACTS = {
  Lumen: { name: 'Precursor Beacon', data: 200 },
  Cinder: { name: 'Obsidian Monolith', data: 180 },
  Thalassa: { name: 'Sunken Archive', data: 200 },
};
/** Asteroid belts strung between the systems: drifting hazards, never near a station. */
export const BELTS = [
  { x: -900, y: -1150, count: 26, spread: 520 },
  { x: 1200, y: -1100, count: 24, spread: 480 },
  { x: 2300, y: 400, count: 26, spread: 520 },
  { x: 800, y: 1550, count: 24, spread: 480 },
  { x: -1300, y: 300, count: 26, spread: 520 },
];
/** View and canvas: the game letterboxes to 16:9 inside the window. */
export const VIEW = { width: 1280, height: 720 };
