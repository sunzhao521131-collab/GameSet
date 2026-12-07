import { LANE_X } from './Rules';

/** 目标离车道中心这么近，就算已经在这条车道上 */
const LANE_EPSILON = 0.05;
/** 按下后横向移动超过这么多 CSS 像素才算拖动，挡住手指落下时的抖动 */
const DRAG_THRESHOLD = 10;
/** 按住超过这么久（秒）开始持续转向 */
const HOLD_DELAY = 0.16;
/** 持续转向从起步到全速的时间（秒）；松得慢一点的轻点不会被当成按住 */
const HOLD_RAMP = 0.3;
/** 持续转向开始后不到这么久就松手（整次按下不到 0.41 秒），仍然算轻点：目标回到车道中心 */
const SNAP_WINDOW = 0.25;
/** 拖过画面短边的这个比例，刚好走完四条车道 */
const DRAG_SPAN = 0.42;

const LANE_SPAN = LANE_X[LANE_X.length - 1] - LANE_X[0];

type Mode = 'idle' | 'press' | 'drag' | 'hold';

/** 从 target 往 dir 方向走的下一条车道中心；已经在最外侧车道就停在那条车道 */
function nextLane(target: number, dir: number): number {
  let found = LANE_X[dir > 0 ? LANE_X.length - 1 : 0];
  for (const x of LANE_X) {
    if (dir > 0 ? x <= target + LANE_EPSILON : x >= target - LANE_EPSILON) continue;
    found = x;
    if (dir > 0) break;
  }
  return found;
}

function ease(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function findTouch(list: TouchList, id: number | null): Touch | null {
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i];
  }
  return null;
}

/**
 * 指针转向：把轻点、按住、拖动翻译成横向目标位置，鼠标和触摸通用。
 *
 * - 轻点：落在画面左半边就往左换一条车道，右半边往右；
 * - 按住：超过一小段时间没抬起，持续朝那一侧转向；
 * - 拖动：横向移动超过阈值后，车按移动量跟手。
 *
 * 方向在按下那一刻就记下来，所以点得再快、帧率再低，轻点也不会落在两帧之间被吞掉。
 * 不依赖点在画面上的具体位置，点在天空上也一样有效。
 */
export class PointerSteer {
  /** 按下时传按着的一侧（-1 / 1），抬起时传 0；用来点亮屏幕两侧的箭头 */
  onActivity: ((side: number) => void) | null = null;

  /** 见到过触摸，混合设备（触屏笔记本）也按触屏界面处理 */
  touchSeen = false;

  private readonly canvas: HTMLCanvasElement;
  private mode: Mode = 'idle';
  private pointerId: number | null = null;
  private isMouse = false;
  /** 按着的一侧：-1 左半边，1 右半边 */
  private side = 0;
  private startX = 0;
  private x = 0;
  private downAt = 0;
  /** 画布左边缘的位置；拖动灵敏度按画布短边算 */
  private canvasLeft = 0;
  private scale = 0;
  /** 按下那一刻的目标位置 */
  private origin = 0;
  /** 拖动起点对应的目标位置 */
  private dragBase = 0;
  /** 按下时记下、还没处理的换道方向 */
  private tap = 0;
  /** 这次轻点要去的车道中心；松手时还没走出多远，就回到这里 */
  private lane: number | null = null;
  /** 最近一次给出的目标位置 */
  private last = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    if (typeof window.PointerEvent === 'function') {
      canvas.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerUp);
      window.addEventListener('pointerout', this.onPointerOut);
    } else {
      // 老 Safari / 老 WebView 没有 Pointer Event，退回 Touch Event
      canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
      window.addEventListener('touchmove', this.onTouchMove, { passive: false });
      window.addEventListener('touchend', this.onTouchEnd);
      window.addEventListener('touchcancel', this.onTouchEnd);
    }
    window.addEventListener('blur', this.reset);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointerout', this.onPointerOut);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('touchmove', this.onTouchMove);
    window.removeEventListener('touchend', this.onTouchEnd);
    window.removeEventListener('touchcancel', this.onTouchEnd);
    window.removeEventListener('blur', this.reset);
  }

  /** 暂停、重开、进出车库时调用：丢掉按着的指针和没处理的轻点 */
  readonly reset = (): void => {
    this.release();
    this.tap = 0;
    this.lane = null;
  };

  /**
   * 每帧调用，返回这一帧的横向目标位置（已经限制在 ±limit 内）；没有指针输入时返回 null，由调用方交给键盘。
   * @param steer 转向速度（米/秒）
   * @param limit 目标最远到哪，一般是最外侧车道中心
   */
  apply(dt: number, target: number, steer: number, limit: number): number | null {
    if (this.mode === 'idle' && this.tap === 0 && this.lane === null) {
      this.last = target;
      return null;
    }
    let next = target;
    const held = this.held();
    if (this.mode === 'press' && held >= HOLD_DELAY) this.mode = 'hold';
    if (this.mode === 'hold') next += this.side * steer * ease((held - HOLD_DELAY) / HOLD_RAMP) * dt;
    if (this.mode === 'drag') {
      next = this.dragBase + (this.x - this.startX) * this.scale;
    } else if (this.tap !== 0) {
      // 上一回松手时还没来得及回到车道中心，就接着从那条车道再换
      next = this.lane = nextLane(this.lane ?? next, this.tap);
    } else if (this.mode === 'idle' && this.lane !== null) {
      // 按住刚起步就松手：还是按轻点算
      next = this.lane;
      this.lane = null;
    }
    this.tap = 0;
    // 在这里就限住：按住顶到头后目标不会继续往外累加，紧接着拖动不需要先回拖一大段
    next = Math.min(limit, Math.max(-limit, next));
    this.last = next;
    return next;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.isMouse = event.pointerType === 'mouse';
    if (!this.isMouse) this.touchSeen = true;
    this.begin(event.pointerId, event.clientX);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.move(event.pointerId, event.clientX, this.isMouse && (event.buttons & 1) === 0);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.end(event.pointerId);
  };

  /** 指针离开浏览器窗口：没按着的话，这次按下就到此为止（鼠标可能在窗口外松开了） */
  private readonly onPointerOut = (event: PointerEvent): void => {
    if (event.relatedTarget === null && (event.buttons & 1) === 0) this.end(event.pointerId);
  };

  private readonly onTouchStart = (event: TouchEvent): void => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    // 画布上只有转向，不用浏览器再合成点击、长按菜单或滚动
    event.preventDefault();
    this.isMouse = false;
    this.touchSeen = true;
    this.begin(touch.identifier, touch.clientX);
  };

  private readonly onTouchMove = (event: TouchEvent): void => {
    // 车库卡片等处的滚动不归这里管，只拦下从画布开始的那根手指
    const touch = findTouch(event.touches, this.pointerId);
    if (!touch || !this.move(touch.identifier, touch.clientX, false)) return;
    event.preventDefault();
  };

  private readonly onTouchEnd = (event: TouchEvent): void => {
    const touch = event.changedTouches[0];
    if (touch) this.end(touch.identifier);
  };

  private begin(id: number, clientX: number): void {
    // 几根手指同时按着时以最后按下的为准，之前那根的移动和抬起都不再算数
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    this.pointerId = id;
    this.mode = 'press';
    this.side = x < rect.width / 2 ? -1 : 1;
    this.startX = x;
    this.x = x;
    this.downAt = performance.now();
    this.canvasLeft = rect.left;
    this.scale = LANE_SPAN / (Math.max(1, Math.min(rect.width, rect.height)) * DRAG_SPAN);
    this.origin = this.lane ?? this.last;
    // 换道方向先记下，下一帧再应用；这时即使马上抬起也已经算数
    this.tap = this.side;
    this.onActivity?.(this.side);
  }

  /** 返回这次移动是否属于当前跟踪的指针 */
  private move(id: number, clientX: number, released: boolean): boolean {
    if (id !== this.pointerId) return false;
    if (released) {
      this.end(id);
      return false;
    }
    const x = clientX - this.canvasLeft;
    this.x = x;
    if (this.mode !== 'drag' && Math.abs(x - this.startX) >= DRAG_THRESHOLD) {
      this.mode = 'drag';
      this.lane = null;
      // 还没开始按住转向：从按下时的位置拖起，轻点那一下不算数；
      // 已经在按住转向：接着当前的目标拖，只吞掉阈值以内的那一点移动，不会出现死区
      const swallowed = Math.sign(x - this.startX) * DRAG_THRESHOLD * this.scale;
      this.dragBase = this.held() >= HOLD_DELAY ? this.last - swallowed : this.origin;
    }
    return true;
  }

  private end(id: number): void {
    if (id !== this.pointerId) return;
    this.release();
  }

  private release(): void {
    const wasActive = this.mode !== 'idle';
    // 按住转向已经走了一阵才松手：这是真的在按住转向，不往回吸
    if (this.mode === 'hold' && this.held() - HOLD_DELAY >= SNAP_WINDOW) this.lane = null;
    this.pointerId = null;
    this.mode = 'idle';
    this.side = 0;
    if (wasActive) this.onActivity?.(0);
  }

  /** 按下到现在过了多少秒 */
  private held(): number {
    return (performance.now() - this.downAt) / 1000;
  }
}
