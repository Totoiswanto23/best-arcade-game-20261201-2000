// Keyboard and mouse, read fresh every frame. The game owns these keys:
//   WASD / arrows — fly (eight directions)      Space — fire (hold to keep firing)
//   mouse — steer toward the cursor, hold click to fire
//   Enter — confirm / start                     R — restart (on game over, or mid-game)
//   P — pause                                   M — mute
// Clicking also confirms on the title and game-over screens.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

/** Track the keys and the pointer for one canvas. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseMoved = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  function onKeyDown(event) {
    const key = keyName(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'P') actions |= ACTION_PAUSE;
    if (key === 'r' || key === 'R') actions |= ACTION_RESTART;
    if (key === 'm' || key === 'M') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouseMoved = true;
  }

  function onPointerDown(event) {
    onPointerMove(event);
    mouseDown = true;
    actions |= ACTION_CONFIRM;
  }

  function onPointerUp() {
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  // Losing the window (alt-tab) must not leave a key stuck down when the player returns.
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });

  function held(...names) {
    return names.some((name) => keys.has(name));
  }

  return {
    /** Take the one-shot actions pressed since the last call, and clear them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The thrust direction from the keys: -1, 0 or 1 on each axis. */
    keyDirection() {
      const x = (held('d', 'ArrowRight') ? 1 : 0) - (held('a', 'ArrowLeft') ? 1 : 0);
      const y = (held('s', 'ArrowDown') ? 1 : 0) - (held('w', 'ArrowUp') ? 1 : 0);
      return { x, y };
    },
    /** Is the trigger held, on keyboard or mouse? */
    firing() {
      return keys.has(' ') || mouseDown;
    },
    /** The pointer's position in game coordinates, and whether it has moved yet. */
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown, moved: mouseMoved };
    },
  };
}
