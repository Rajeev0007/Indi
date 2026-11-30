// On-screen controls for phones and tablets: a joystick to move (push far to run)
// and an action button (talk / interact). Dragging elsewhere on the screen turns the camera.
export function isTouchDevice() {
  return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}

export class TouchControls {
  constructor({ onAction }) {
    this.x = 0; // -1 (left) .. 1 (right)
    this.y = 0; // -1 (back) .. 1 (forward)
    this.enabled = isTouchDevice();
    const root = document.getElementById('touch-controls');
    if (!this.enabled) { root.hidden = true; return; }
    root.hidden = false;
    document.body.classList.add('touch');

    const base = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    let pointer = null;
    const radius = () => base.clientWidth / 2;
    const move = (e) => {
      const rect = base.getBoundingClientRect();
      let dx = e.clientX - (rect.left + rect.width / 2);
      let dy = e.clientY - (rect.top + rect.height / 2);
      const r = radius();
      const len = Math.hypot(dx, dy);
      if (len > r) { dx = (dx / len) * r; dy = (dy / len) * r; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.x = dx / r;
      this.y = -dy / r;
    };
    const end = () => {
      pointer = null;
      this.x = 0;
      this.y = 0;
      knob.style.transform = '';
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pointer = e.pointerId;
      base.setPointerCapture(e.pointerId);
      move(e);
    });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === pointer) move(e); });
    base.addEventListener('pointerup', (e) => { if (e.pointerId === pointer) end(); });
    base.addEventListener('pointercancel', end);

    document.getElementById('touch-action').addEventListener('click', (e) => {
      e.stopPropagation();
      onAction();
    });
  }

  // Pushed almost to the edge = run.
  get running() {
    return Math.hypot(this.x, this.y) > 0.9;
  }

  setActionLabel(text) {
    if (!this.enabled) return;
    const btn = document.getElementById('touch-action');
    btn.hidden = !text;
    if (text) btn.textContent = text;
  }
}
