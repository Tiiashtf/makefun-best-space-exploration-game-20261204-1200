// KESTREL: keyboard and mouse in one place. Keys steer the ship; a mouse click
// sets a navigation target the ship flies to on its own; E surveys, docks and
// scoops; Space scans; M opens the star chart; P pauses; B mutes.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MAP = 8;
export const ACTION_MUTE = 16;

/** Read input from the canvas. Returns thrust, actions and the nav target. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  /** World-space nav target, or null. Set by click, cleared by a key press. */
  let navTarget = null;
  /** World-space click position, converted by the callback the game supplies. */
  let toWorld = (x, y) => ({ x, y });
  /** Whether E is held right now (survey / dock / scoop). */
  let interactHeld = false;

  const KEY_ACTIONS = {
    Enter: ACTION_CONFIRM,
    ' ': ACTION_CONFIRM,
    p: ACTION_PAUSE,
    P: ACTION_PAUSE,
    Escape: ACTION_PAUSE,
    m: ACTION_MAP,
    M: ACTION_MAP,
    b: ACTION_MUTE,
    B: ACTION_MUTE,
  };

  function onKeyDown(event) {
    if (event.repeat) {
      keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.add(key);
    if (key === ' ') actions |= ACTION_SCAN;
    const action = KEY_ACTIONS[event.key];
    if (action !== undefined) actions |= action;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      navTarget = null;
    }
    if (key === 'e') interactHeld = true;
  }

  function onKeyUp(event) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
    if (key === 'e') interactHeld = false;
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    // A click on the ship's own screen area does nothing; anywhere else sets a course.
    navTarget = toWorld(x, y);
    actions |= ACTION_CONFIRM;
  }

  function onBlur() {
    keys.clear();
    interactHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('blur', onBlur);

  return {
    /** -1..1 thrust on each axis from WASD / arrows. */
    thrust() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      return { x, y };
    },
    /** Actions queued since the last take, as a bitmask. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    get navTarget() {
      return navTarget;
    },
    clearNav() {
      navTarget = null;
    },
    get interactHeld() {
      return interactHeld;
    },
    /** The game supplies the screen-to-world converter once the camera exists. */
    setWorldConverter(fn) {
      toWorld = fn;
    },
  };
}
