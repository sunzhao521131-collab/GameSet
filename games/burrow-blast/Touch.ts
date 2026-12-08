/** 一根虚拟摇杆的状态。x/y 是 -1..1 的归一化输出，px/py 是画布内的像素位置。 */
export interface StickState {
  active: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  originX: number;
  originY: number;
}

const RADIUS = 64;
const DEAD = 6;

function blank(): StickState {
  return { active: false, x: 0, y: 0, px: 0, py: 0, originX: 0, originY: 0 };
}

/**
 * 双拇指摇杆：左半屏按下出移动杆，右半屏按下出射击杆。
 * 只处理触摸/触控笔；鼠标交给键盘 + 指针瞄准那一套。
 */
export class TouchControls {
  readonly left: StickState = blank();
  readonly right: StickState = blank();
  /** 这一局里出现过触摸就置为 true，HUD 用它决定显示哪些提示 */
  usesTouch = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly listeners: Array<[keyof HTMLElementEventMap, EventListener]> = [];
  private readonly ids = new Map<number, 'left' | 'right'>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bind('pointerdown', this.onDown as EventListener);
    this.bind('pointermove', this.onMove as EventListener);
    this.bind('pointerup', this.onUp as EventListener);
    this.bind('pointercancel', this.onUp as EventListener);
  }

  reset(): void {
    this.ids.clear();
    Object.assign(this.left, blank());
    Object.assign(this.right, blank());
  }

  dispose(): void {
    for (const [type, handler] of this.listeners) this.canvas.removeEventListener(type, handler);
    this.listeners.length = 0;
    this.reset();
  }

  private bind(type: keyof HTMLElementEventMap, handler: EventListener): void {
    this.canvas.addEventListener(type, handler, { passive: false });
    this.listeners.push([type, handler]);
  }

  private local(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') return;
    event.preventDefault();
    this.usesTouch = true;
    const { x, y } = this.local(event);
    const side: 'left' | 'right' = x < this.canvas.clientWidth * 0.5 ? 'left' : 'right';
    const stick = side === 'left' ? this.left : this.right;
    if (stick.active) return;
    this.ids.set(event.pointerId, side);
    stick.active = true;
    stick.originX = x;
    stick.originY = y;
    stick.px = x;
    stick.py = y;
    stick.x = 0;
    stick.y = 0;
  };

  private readonly onMove = (event: PointerEvent): void => {
    const side = this.ids.get(event.pointerId);
    if (!side) return;
    event.preventDefault();
    const stick = side === 'left' ? this.left : this.right;
    const { x, y } = this.local(event);
    let dx = x - stick.originX;
    let dy = y - stick.originY;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    stick.px = stick.originX + dx;
    stick.py = stick.originY + dy;
    const norm = Math.min(1, len / RADIUS);
    if (len < DEAD) {
      stick.x = 0;
      stick.y = 0;
    } else {
      stick.x = (dx / len) * norm;
      stick.y = (dy / len) * norm;
    }
  };

  private readonly onUp = (event: PointerEvent): void => {
    const side = this.ids.get(event.pointerId);
    if (!side) return;
    this.ids.delete(event.pointerId);
    Object.assign(side === 'left' ? this.left : this.right, blank());
  };
}
