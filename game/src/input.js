// Keyboard and pointer input. One-shot presses (load, fuse, quench, pause) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost and never
// counted twice. Arrow keys move the ore-bin cursor; a click acts where it lands.

export const ACTION_LOAD = 1;
export const ACTION_FUSE = 2;
export const ACTION_QUENCH = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LOAD = new Set(['Enter']);
const FUSE = new Set(['Space']);
const QUENCH = new Set(['KeyQ']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, onPointer) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  /** The last cursor step the held keys asked for, so holding a key repeats the move. */
  let heldStep = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LOAD.has(event.code)) {
      if (!event.repeat) actions |= ACTION_LOAD | ACTION_CONFIRM;
    } else if (FUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_FUSE | ACTION_CONFIRM;
    } else if (QUENCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_QUENCH;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    onPointer((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  });

  return {
    /** -1/0/1 for the cursor's horizontal step this frame, from the held keys. */
    cursorStep() {
      const step = (right ? 1 : 0) - (left ? 1 : 0) + ((down ? 6 : 0) - (up ? 6 : 0));
      if (step !== heldStep) {
        heldStep = step;
        return step;
      }
      return 0;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
