/** 指针（鼠标或触摸）相对画布的状态 */
export interface PointerState {
  /** 横坐标，以画布中心为原点、画布半宽为单位：-1 是最左，1 是最右 */
  x: number;
  /** 纵坐标，以画布中心为原点、画布半高为单位：-1 是最上，1 是最下 */
  y: number;
  /** 相对画布左上角的像素坐标 */
  px: number;
  py: number;
  /** 指针此刻是否按在画布上 */
  down: boolean;
  /** 从上一帧到现在拖动了多少像素 */
  dx: number;
  dy: number;
}

/** 这些键默认会滚动页面，游戏里要拦下来 */
const SCROLL_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** 焦点是否落在按钮、链接或输入框上。这时按键应该留给那个控件自己处理。 */
export function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a, input, textarea, select') !== null;
}

/**
 * 统一的键盘和指针输入，每个游戏实例一份，由 mountGame 创建。
 *
 * 常用：input.down('ArrowLeft')、input.pressed('Space')、input.axisX()、input.pointer
 * 键名用的是 KeyboardEvent.code，例如 'KeyA'、'ArrowLeft'、'Space'。
 */
export class Input {
  readonly pointer: PointerState = { x: 0, y: 0, px: 0, py: 0, down: false, dx: 0, dy: 0 };

  /** 忘掉所有按键和指针状态：暂停、恢复或重开时由外壳调用，窗口失焦时自动调用 */
  readonly reset = (): void => {
    this.keys.clear();
    this.justPressed.clear();
    this.pointer.down = false;
    this.pointer.dx = 0;
    this.pointer.dy = 0;
    this.pointerId = null;
  };

  private readonly canvas: HTMLCanvasElement;
  private readonly keys = new Set<string>();
  private readonly justPressed = new Set<string>();
  private pointerId: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.reset);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
  }

  /** 某个键此刻是否按着 */
  down(code: string): boolean {
    return this.keys.has(code);
  }

  /** 某个键是否在这一帧里刚按下 */
  pressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  /** 左右方向：-1、0 或 1（方向键或 A / D） */
  axisX(): number {
    const left = this.down('ArrowLeft') || this.down('KeyA') ? 1 : 0;
    const right = this.down('ArrowRight') || this.down('KeyD') ? 1 : 0;
    return right - left;
  }

  /** 上下方向：-1、0 或 1（方向键或 W / S） */
  axisY(): number {
    const up = this.down('ArrowUp') || this.down('KeyW') ? 1 : 0;
    const down = this.down('ArrowDown') || this.down('KeyS') ? 1 : 0;
    return down - up;
  }

  /** 每帧末尾调用一次：清掉"这一帧刚按下"的记录和拖动增量 */
  endFrame(): void {
    this.justPressed.clear();
    this.pointer.dx = 0;
    this.pointer.dy = 0;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.reset);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (isInteractive(event.target)) return;
    if (SCROLL_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) this.justPressed.add(event.code);
    this.keys.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    // 只跟踪第一个按下的指针；捕获之后拖出画布也依然能收到移动事件
    if (this.pointerId === null) {
      this.pointerId = event.pointerId;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // 个别环境下不支持指针捕获，忽略即可
      }
    }
    this.pointer.down = true;
    this.pointer.dx = 0;
    this.pointer.dy = 0;
    this.moveTo(event);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.moveTo(event);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.pointer.down = false;
  };

  /** 把指针相对画布的坐标换算成归一化坐标和像素坐标 */
  private moveTo(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const pointer = this.pointer;
    pointer.dx += px - pointer.px;
    pointer.dy += py - pointer.py;
    pointer.px = px;
    pointer.py = py;
    pointer.x = rect.width > 0 ? (px / rect.width) * 2 - 1 : 0;
    pointer.y = rect.height > 0 ? (py / rect.height) * 2 - 1 : 0;
  }
}
