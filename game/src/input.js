// Keyboard and mouse: held keys for driving, edge-triggered actions for menus, and click
// positions the screens turn into buttons.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BACK = 4;

export function createInput(canvas) {
  const keys = new Set();
  const actions = { bits: 0 };
  const clicks = [];
  let mouse = { x: 0, y: 0 };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro',
    KeyP: 'pause', Escape: 'back', Enter: 'confirm',
  };

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (!name) return;
    if (name === 'drift' || name === 'up' || name === 'down' || name === 'left' || name === 'right') {
      event.preventDefault();
    }
    if (!keys.has(name)) {
      if (name === 'confirm') actions.bits |= ACTION_CONFIRM;
      if (name === 'pause') actions.bits |= ACTION_PAUSE;
      if (name === 'back') actions.bits |= ACTION_BACK;
    }
    keys.add(name);
  }

  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) keys.delete(name);
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouse = { x, y };
    clicks.push({ x, y });
    actions.bits |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Held driving keys, read every frame. */
    drive() {
      return {
        up: keys.has('up'), down: keys.has('down'),
        left: keys.has('left'), right: keys.has('right'),
        drift: keys.has('drift'), nitro: keys.has('nitro'),
      };
    },
    /** Edge-triggered actions since the last read; reading clears them. */
    takeActions() {
      const bits = actions.bits;
      actions.bits = 0;
      return bits;
    },
    /** Click positions since the last read; reading clears them. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    mouse() {
      return mouse;
    },
  };
}
