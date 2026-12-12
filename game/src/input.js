// Input: keyboard (arrows/WASD, held keys keep walking), mouse (click a cell
// and the keeper pathfinds there; buttons are hit-tested by main.js), and
// touch (swipe to step, tap a cell to walk, on-screen pad on narrow screens).

const KEY_TO_DIR = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function createInput(canvas, handlers) {
  const held = [];
  let touchStart = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat && !(event.code in KEY_TO_DIR)) return;
    if (event.code in KEY_TO_DIR) {
      event.preventDefault();
      const dir = KEY_TO_DIR[event.code];
      if (!held.includes(dir)) held.push(dir);
      handlers.onDirection(dir);
    } else if (event.code === 'Space' || event.code === 'KeyH') {
      event.preventDefault();
      handlers.onHint();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      handlers.onPause();
    } else if (event.code === 'KeyR') {
      handlers.onRestart();
    } else if (event.code === 'KeyM') {
      handlers.onMute();
    } else if (event.code === 'Enter') {
      handlers.onConfirm();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code in KEY_TO_DIR) {
      const dir = KEY_TO_DIR[event.code];
      const at = held.indexOf(dir);
      if (at >= 0) held.splice(at, 1);
    }
  });

  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('pointerdown', (event) => {
    const point = toView(event);
    touchStart = { ...point, time: performance.now() };
    handlers.onPointerDown(point);
  });

  canvas.addEventListener('pointerup', (event) => {
    const point = toView(event);
    if (touchStart) {
      const dx = point.x - touchStart.x;
      const dy = point.y - touchStart.y;
      if (Math.hypot(dx, dy) > 36) {
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        handlers.onDirection(dir);
        touchStart = null;
        return;
      }
    }
    touchStart = null;
    handlers.onPointerUp(point);
  });

  return {
    // The most recently pressed still-held direction, so holding a key
    // walks corridor after corridor and corners turn when you lean on them.
    heldDirection() {
      return held.length > 0 ? held[held.length - 1] : null;
    },
  };
}

export function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.width
    && point.y >= rect.y && point.y <= rect.y + rect.height;
}
