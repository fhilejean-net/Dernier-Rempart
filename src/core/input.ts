export interface JoystickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  id: number;
  strength: number;
}

export class InputManager {
  keys = new Set<string>();
  joy: JoystickState = { active: false, ox: 0, oy: 0, dx: 0, dy: 0, id: -1, strength: 0 };
  onGesture: () => void = () => {};
  onSkill: (index: number) => void = () => {};
  onLaunch: () => void = () => {};
  onDodge: () => void = () => {};
  onPause: () => void = () => {};
  onAnyKey: (key: string) => void = () => {};
  /** A short, still tap (not a joystick drag), in client coordinates. */
  onTap: (clientX: number, clientY: number) => void = () => {};
  private canvas: HTMLCanvasElement;
  private detachers: (() => void)[] = [];
  private joyPointer = -1;
  private tapStart = { x: 0, y: 0, time: 0, moved: false };
  private lastTap = { x: 0, y: 0, time: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindKeyboard();
    this.bindPointer();
  }

  private bindKeyboard(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const k = e.key.toLowerCase();
      if (
        code === 'Space' ||
        code.startsWith('Arrow') ||
        code === 'Tab' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'KeyZ' ||
        code === 'KeyQ'
      ) {
        if (!(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
        }
      }
      this.keys.add(code);
      this.keys.add(k);
      this.onGesture();
      if (code === 'Space' || code === 'Enter') {
        this.onLaunch();
      }
      if (code === 'Escape' || k === 'escape') {
        this.onPause();
      }
      // Shift is the desktop dodge. The HUD button and a double-tap cover
      // touch, so no keyboard is ever required.
      if ((code === 'ShiftLeft' || code === 'ShiftRight') && !e.repeat) {
        this.onDodge();
      }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].includes(code)) {
        const idx = Number(code.replace(/\D/g, '')) - 1;
        this.onSkill(idx);
      }
      this.onAnyKey(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      this.keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => this.keys.clear();
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.detachers.push(() => window.removeEventListener('keydown', onKeyDown));
    this.detachers.push(() => window.removeEventListener('keyup', onKeyUp));
    this.detachers.push(() => window.removeEventListener('blur', onBlur));
  }

  private bindPointer(): void {
    const down = (e: PointerEvent) => {
      if (e.button !== undefined && e.button > 0) return;
      if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
      this.onGesture();
      if (this.joyPointer !== -1) return;
      this.joyPointer = e.pointerId;
      this.joy.active = true;
      this.joy.ox = e.clientX;
      this.joy.oy = e.clientY;
      this.joy.dx = 0;
      this.joy.dy = 0;
      this.joy.id = e.pointerId;
      this.joy.strength = 0;
      this.tapStart = { x: e.clientX, y: e.clientY, time: performance.now(), moved: false };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointer) return;
      const max = 62;
      let dx = e.clientX - this.joy.ox;
      let dy = e.clientY - this.joy.oy;
      const dist = Math.hypot(dx, dy);
      if (Math.hypot(e.clientX - this.tapStart.x, e.clientY - this.tapStart.y) > 12) this.tapStart.moved = true;
      if (!Number.isFinite(dist)) {
        dx = 0;
        dy = 0;
      } else if (dist > max) {
        dx = (dx / dist) * max;
        dy = (dy / dist) * max;
      }
      this.joy.dx = dx;
      this.joy.dy = dy;
      this.joy.strength = Math.min(1, dist / max);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointer) return;
      const wasTap = !this.tapStart.moved && performance.now() - this.tapStart.time < 400;
      this.joyPointer = -1;
      this.joy.active = false;
      this.joy.dx = 0;
      this.joy.dy = 0;
      this.joy.strength = 0;
      if (wasTap && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
        const now = performance.now();
        const close = Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 44;
        if (now - this.lastTap.time < 300 && close) {
          this.lastTap.time = 0;
          this.onDodge();
        } else {
          this.lastTap = { x: e.clientX, y: e.clientY, time: now };
          this.onTap(e.clientX, e.clientY);
        }
      }
    };
    this.canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.detachers.push(() => this.canvas.removeEventListener('pointerdown', down));
    this.detachers.push(() => window.removeEventListener('pointermove', move));
    this.detachers.push(() => window.removeEventListener('pointerup', up));
    this.detachers.push(() => window.removeEventListener('pointercancel', up));
  }

  axis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('KeyZ') || this.keys.has('ArrowUp') || this.keys.has('w') || this.keys.has('z')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('s')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('KeyQ') || this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('q')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.keys.has('d')) x += 1;
    if (this.joy.active) {
      const max = 62;
      if (Number.isFinite(this.joy.dx) && Number.isFinite(this.joy.dy)) {
        x += this.joy.dx / max;
        y += this.joy.dy / max;
      }
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
  }

  get isMoving(): boolean {
    const a = this.axis();
    return Math.abs(a.x) > 0.05 || Math.abs(a.y) > 0.05;
  }

  destroy(): void {
    this.detachers.forEach((d) => d());
    this.detachers = [];
  }
}
