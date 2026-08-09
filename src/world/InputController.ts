export interface FloatingJoystickState {
  visible: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

interface PointerSession {
  id: number;
  role: 'move' | 'look' | 'mouse';
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: number;
}

export interface InputControllerOptions {
  onSelect: (clientX: number, clientY: number) => void;
  onJoystick: (state: FloatingJoystickState) => void;
  onInteract: () => void;
  isManipulating: () => boolean;
}

export class InputController {
  private keys = new Set<string>();
  private pointers = new Map<number, PointerSession>();
  private mobileMove = { x: 0, y: 0 };
  private lookDelta = { x: 0, y: 0 };
  private enabled = true;

  constructor(private canvas: HTMLCanvasElement, private options: InputControllerOptions) {
    canvas.style.touchAction = 'none';
    canvas.tabIndex = 0;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.cancelPointers();
  }

  getMovement(): { x: number; y: number; sprint: boolean } {
    if (!this.enabled) return { x: 0, y: 0, sprint: false };
    const keyboardX = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const keyboardY = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const x = Math.abs(this.mobileMove.x) > Math.abs(keyboardX) ? this.mobileMove.x : keyboardX;
    const y = Math.abs(this.mobileMove.y) > Math.abs(keyboardY) ? this.mobileMove.y : keyboardY;
    const length = Math.hypot(x, y);
    return {
      x: length > 1 ? x / length : x,
      y: length > 1 ? y / length : y,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  consumeLookDelta(): { x: number; y: number } {
    const result = { ...this.lookDelta };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    return result;
  }

  cancelPointers(): void {
    this.pointers.clear();
    this.mobileMove.x = 0;
    this.mobileMove.y = 0;
    this.options.onJoystick({ visible: false, originX: 0, originY: 0, knobX: 0, knobY: 0 });
  }

  dispose(): void {
    this.cancelPointers();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled || this.options.isManipulating()) return;
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(event.pointerId);
    const rect = this.canvas.getBoundingClientRect();
    const isTouchLike = event.pointerType === 'touch' || event.pointerType === 'pen';
    const role: PointerSession['role'] = isTouchLike
      ? event.clientX - rect.left < rect.width * 0.46 ? 'move' : 'look'
      : 'mouse';
    const session: PointerSession = {
      id: event.pointerId,
      role,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: 0,
    };
    this.pointers.set(event.pointerId, session);
    if (role === 'move') {
      this.options.onJoystick({
        visible: true,
        originX: event.clientX,
        originY: event.clientY,
        knobX: event.clientX,
        knobY: event.clientY,
      });
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    const session = this.pointers.get(event.pointerId);
    if (!session || !this.enabled || this.options.isManipulating()) return;
    const dx = event.clientX - session.lastX;
    const dy = event.clientY - session.lastY;
    session.lastX = event.clientX;
    session.lastY = event.clientY;
    session.moved += Math.hypot(dx, dy);

    if (session.role === 'move') {
      const maxRadius = 54;
      const rawX = event.clientX - session.startX;
      const rawY = event.clientY - session.startY;
      const distance = Math.hypot(rawX, rawY);
      const scale = distance > maxRadius ? maxRadius / distance : 1;
      const clampedX = rawX * scale;
      const clampedY = rawY * scale;
      this.mobileMove.x = clampedX / maxRadius;
      this.mobileMove.y = -clampedY / maxRadius;
      this.options.onJoystick({
        visible: true,
        originX: session.startX,
        originY: session.startY,
        knobX: session.startX + clampedX,
        knobY: session.startY + clampedY,
      });
    } else if (session.role === 'look' || (session.role === 'mouse' && (event.buttons & 1 || event.buttons & 2))) {
      this.lookDelta.x += dx;
      this.lookDelta.y += dy;
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    const session = this.pointers.get(event.pointerId);
    if (!session) return;
    this.pointers.delete(event.pointerId);
    if (session.role === 'move') {
      this.mobileMove.x = 0;
      this.mobileMove.y = 0;
      this.options.onJoystick({ visible: false, originX: 0, originY: 0, knobX: 0, knobY: 0 });
    } else if (session.moved < 7 && !this.options.isManipulating()) {
      this.options.onSelect(event.clientX, event.clientY);
    }
    if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return;
    this.keys.add(event.code);
    if (event.code === 'KeyE') this.options.onInteract();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.cancelPointers();
  };

  private onContextMenu = (event: MouseEvent): void => event.preventDefault();
}
