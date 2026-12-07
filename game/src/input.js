// Volcano Derby — keyboard and mouse input, read once per frame by the game.
// Keys: WASD / arrows to move, J or Space to pass, K or L to shoot, Shift to sprint.
// Mouse: click the pitch to pass toward that spot; click buttons to start or restart.

export function makeInput() {
  return {
    keys: new Set(),
    // Edge-triggered actions, consumed by the game loop once each.
    passPressed: false,
    shootPressed: false,
    // Last pitch position clicked (logical pitch coords), or null.
    clickPoint: null,
    // Canvas-space click, for menu buttons.
    clickCanvas: null,
    anyKeyPressed: false,
  };
}

export const KEY_ACTIONS = {
  pass: ['KeyJ', 'Space'],
  shoot: ['KeyK', 'KeyL'],
  sprint: ['ShiftLeft', 'ShiftRight'],
};

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function attachInput(input, canvas, toPitch) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) {
      input.anyKeyPressed = true;
      if (KEY_ACTIONS.pass.includes(e.code)) input.passPressed = true;
      if (KEY_ACTIONS.shoot.includes(e.code)) input.shootPressed = true;
    }
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    input.clickCanvas = { x: cx, y: cy };
    const pitch = toPitch(cx, cy);
    if (pitch) input.clickPoint = pitch;
  });
}

export function moveDirection(input) {
  let x = 0;
  let y = 0;
  for (const [code, [dx, dy]] of Object.entries(MOVE_KEYS)) {
    if (input.keys.has(code)) {
      x += dx;
      y += dy;
    }
  }
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function isSprinting(input) {
  return KEY_ACTIONS.sprint.some((c) => input.keys.has(c));
}

export function consumeActions(input) {
  const actions = {
    pass: input.passPressed,
    shoot: input.shootPressed,
    clickPoint: input.clickPoint,
    clickCanvas: input.clickCanvas,
  };
  input.passPressed = false;
  input.shootPressed = false;
  input.clickPoint = null;
  input.clickCanvas = null;
  return actions;
}
