/**
 * 盘面绘制：全部画在一张 2D canvas 上，再交给 three.js 当纹理贴到全屏平面上。
 * 只在盘面变化（点掉一支、悬停、动画、横幅）时重绘，静止时零开销。
 */
import { DIR_VECTORS, type Board, type Piece } from './board';

/** 箭头调色板：高饱和宝石色，深底上分得开 */
const PALETTE = ['#7c8cff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#c084fc', '#f97316', '#38bdf8'];
const BLOCKED_COLOR = '#5b6478';
const BLOCKED_HALO = 'rgba(248, 113, 113, 0.45)';
const BOARD_FILL = '#161f3a';
const BOARD_EDGE = 'rgba(255, 255, 255, 0.07)';
const PAGE_TOP = '#0b1020';
const PAGE_BOTTOM = '#0a0f1e';
/** 深色描边，用来把相邻箭头分开 */
const OUTLINE = 'rgba(7, 11, 24, 0.85)';
/** 杆宽占一格的比例：细杆才显得头大、方向清楚 */
const SHAFT_RATIO = 0.15;
/** 箭头三角：尖端伸出 0.52 格，底边落在 0.06 格处，底边宽 0.6 格 */
const HEAD_TIP = 0.52;
const HEAD_BACK = 0.06;
const HEAD_HALF = 0.3;
/** 悬停高亮时三角形外扩的量（格） */
const HEAD_GROW = 0.045;
/**
 * 蛇行滑出：每往尾部走一个身位，就比它前面那节少走这么多比例的位移。
 * 0 就是整支刚性平移（看着像整块搬走），0.4 左右头先出去、尾巴被拖着甩出来。
 */
const TAIL_STAGGER = 0.44;
/**
 * 滑出轨道在拐角处倒圆角的半径（格）。0 就是直角折线——身体沿轨道取样时，
 * 相邻两点如果跨在拐角两侧，画出来就是一条斜穿拐角的直线，看着像被「切了个角」。
 * 倒成圆弧之后蛇身过弯是连续的弧线；半径取 0.32 格，比杆宽略大、又不至于吃掉整段身位。
 */
const CORNER_RADIUS = 0.32;
/** 每个拐角用几段折线近似圆弧（6 段时弦高误差 < 0.01 格，看不出来） */
const CORNER_STEPS = 6;
/** 蛇身沿轨道每隔多少格取一个绘制点；比一格细得多，拐弯处才是弧线而不是折线 */
const BODY_SAMPLE = 0.2;
/**
 * 位移曲线的指数。1 是匀速，越大末段越冲。
 * 1.2 的峰值速度只有平均速度的 1.2 倍（1.45 是 1.45 倍）：
 * 末段单帧位移小一截，箭头才不会一格一格「跳」出去。
 */
const TRAVEL_POWER = 1.2;
/**
 * 拖影按「空间」采样而不是按进度采样：
 * 每层往回退多少格由当前速度决定，层数再按总长度摊开，
 * 保证任何速度下相邻两层都不超过 TRAIL_GAP 格——不会在快段散成几个分身，也不会在慢段糊成一坨。
 */
const TRAIL_GAP = 0.2;
const TRAIL_SPAN = 0.28;
const TRAIL_MIN = 4;
const TRAIL_MAX = 10;
const FONT_STACK = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export interface Layout {
  /** 一格多少 CSS 像素 */
  readonly cell: number;
  /** 棋盘左上角在 canvas 里的位置（CSS 像素） */
  readonly x: number;
  readonly y: number;
}

export interface SlideView {
  readonly piece: Piece;
  /** 0 → 1，滑出的进度 */
  readonly progress: number;
  /** 滑出多少格 */
  readonly steps: number;
}

/** 飘起来的加分数字 */
export interface Popup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  /** 0 → 1 的生命进度 */
  readonly life: number;
}

export interface RenderState {
  readonly board: Board;
  readonly layout: Layout;
  readonly width: number;
  readonly height: number;
  readonly hoverId: number | null;
  /** 0 → 1，悬停到「走不动」的箭头上时的抖动强度（代替原来的红圈） */
  readonly hoverShake: number;
  readonly slides: readonly SlideView[];
  /** 0 → 1，点错时的抖动强度 */
  readonly shake: number;
  readonly banner: { readonly title: string; readonly sub: string; readonly alpha: number } | null;
  readonly popups: readonly Popup[];
  readonly time: number;
}

/** 按可视区域算棋盘布局：格子取整，棋盘居中偏上，给手指留出下方空间 */
export function computeLayout(
  width: number,
  height: number,
  cols: number,
  rows: number,
): Layout {
  const landscape = width > height;
  const topInset = height < 520 ? 76 : 116;
  const bottomInset = landscape ? 16 : 42;
  const sideInset = 14;
  const usableWidth = Math.max(80, width - sideInset * 2);
  const usableHeight = Math.max(80, height - topInset - bottomInset);
  // 盘面四周还有 0.42 格的内边距，算格子大小时一起扣掉，否则窄屏会被裁掉
  const padding = 0.84;
  const cell = Math.max(12, Math.floor(Math.min(usableWidth / (cols + padding), usableHeight / (rows + padding))));
  const boardWidth = cell * cols;
  const boardHeight = cell * rows;
  const x = Math.round((width - boardWidth) / 2);
  // 竖屏时略微上移，下方留白给拇指
  const y = Math.round(topInset + (usableHeight - boardHeight) * (landscape ? 0.5 : 0.42));
  return { cell, x, y };
}

export class BoardRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly c2d: CanvasRenderingContext2D;
  /** 画布实际像素比，用于把 CSS 坐标换算成像素坐标 */
  private scale = 1;
  /** 背景（渐变 + 柔光）与尺寸无关地缓存一份，每帧只 drawImage，不再重建渐变 */
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  /** 静止箭头层：滑出动画期间复用，避免每帧把整盘箭头重画一遍 */
  private still: HTMLCanvasElement | null = null;
  private stillKey = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('浏览器不支持 2D canvas');
    this.c2d = context;
  }

  /**
   * 调整画布分辨率。上限按像素总数压一下，低端机上传纹理不吃力。
   */
  resize(width: number, height: number, devicePixelRatio: number): void {
    const budget = 2_400_000;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(budget / Math.max(1, width * height)));
    this.scale = Math.max(1, scale);
    this.canvas.width = Math.max(1, Math.round(width * this.scale));
    this.canvas.height = Math.max(1, Math.round(height * this.scale));
  }

  draw(state: RenderState): void {
    const { c2d } = this;
    const { width, height } = state;
    c2d.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c2d.clearRect(0, 0, width, height);

    this.drawStage(state);
    const shaking = state.shake > 0.001;
    // 有箭头在滑出时，静止的那些箭头这一帧并不会动，却要陪着重画一遍（整盘二十多支 = 上百次路径绘制）：
    // 缓存成一层图，滑出期间每帧只贴一次图，再画蛇形的那一支
    const still = this.stillPieces(state);
    if (shaking) {
      const amount = state.shake * state.shake * 5;
      c2d.save();
      c2d.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }

    if (still) {
      c2d.drawImage(still, 0, 0, width, height);
    } else {
      for (const piece of state.board.pieces) {
        const hovered = piece.id === state.hoverId;
        const wobble = hovered ? this.hoverWobble(state, piece) : { x: 0, y: 0 };
        this.drawPiece(state, piece, wobble.x, wobble.y, 1, hovered);
      }
    }
    for (const slide of state.slides) this.drawSlide(state, slide);
    if (shaking) c2d.restore();

    for (const popup of state.popups) this.drawPopup(state, popup);
    if (state.banner) this.drawBanner(state, state.banner);
  }

  /**
   * 静止箭头层：只在「确实有箭头在滑出」时启用，而且悬停高亮（会抖动、会外扩）期间不用缓存。
   * 用内容签名判断要不要重画：棋盘、每支箭头的 id / 长度 / 朝向 / 是否变灰 / 颜色，任一变了就重建。
   */
  private stillPieces(state: RenderState): HTMLCanvasElement | null {
    if (state.slides.length === 0) return null;
    if (state.hoverId !== null || state.hoverShake > 0.001) return null;
    const { board, layout } = state;
    let key = `${layout.cell},${layout.x},${layout.y},${board.cols},${board.pieces.length}`;
    for (const piece of board.pieces) {
      key += `|${piece.id},${piece.cells.length},${piece.dir},${piece.blocked ? 1 : 0},${piece.color}`;
    }
    if (this.still && this.stillKey === key) return this.still;

    const layer = this.still ?? document.createElement('canvas');
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return null;
    layerCtx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    layerCtx.clearRect(0, 0, state.width, state.height);
    for (const piece of board.pieces) this.drawPiece(state, piece, 0, 0, 1, false, layerCtx);
    this.still = layer;
    this.stillKey = key;
    return layer;
  }

  private drawPopup(state: RenderState, popup: Popup): void {
    const { c2d } = this;
    const size = Math.max(12, state.layout.cell * 0.42);
    c2d.save();
    c2d.globalAlpha = Math.max(0, 1 - popup.life);
    c2d.textAlign = 'center';
    c2d.textBaseline = 'middle';
    c2d.font = `700 ${size}px ${FONT_STACK}`;
    c2d.fillStyle = '#e8ecf8';
    c2d.fillText(popup.text, popup.x, popup.y - popup.life * state.layout.cell * 1.1);
    c2d.restore();
  }

  /**
   * 背景 + 盘面（渐变、柔光、圆角底、点阵）都是静态的：合并成一层离屏 canvas 缓存，
   * 每帧只 drawImage 一次。点阵一屏一百多个小圆，滑出时每帧重画很不划算。
   */
  private drawStage(state: RenderState): void {
    const { c2d } = this;
    const { width, height, layout, board } = state;
    const key = `${width}x${height}@${this.scale}|${layout.cell},${layout.x},${layout.y},${board.cols},${board.rows}`;
    if (!this.backdrop || this.backdropKey !== key) {
      const layer = this.backdrop ?? document.createElement('canvas');
      layer.width = this.canvas.width;
      layer.height = this.canvas.height;
      const layerCtx = layer.getContext('2d');
      if (!layerCtx) return;
      layerCtx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      layerCtx.clearRect(0, 0, width, height);
      this.paintBackground(layerCtx, width, height);
      this.drawBoardSurface(state, layerCtx);
      this.backdrop = layer;
      this.backdropKey = key;
    }
    c2d.drawImage(this.backdrop, 0, 0, width, height);
  }

  private paintBackground(c2d: CanvasRenderingContext2D, width: number, height: number): void {
    const gradient = c2d.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, PAGE_TOP);
    gradient.addColorStop(1, PAGE_BOTTOM);
    c2d.fillStyle = gradient;
    c2d.fillRect(0, 0, width, height);
    // 中间一点柔光，避免大片死黑
    const glow = c2d.createRadialGradient(width / 2, height * 0.45, 0, width / 2, height * 0.45, Math.max(width, height) * 0.7);
    glow.addColorStop(0, 'rgba(124, 140, 255, 0.10)');
    glow.addColorStop(1, 'rgba(124, 140, 255, 0)');
    c2d.fillStyle = glow;
    c2d.fillRect(0, 0, width, height);
  }

  private drawBoardSurface(state: RenderState, ctx: CanvasRenderingContext2D = this.c2d): void {
    const c2d = ctx;
    const { layout, board } = state;
    const pad = layout.cell * 0.42;
    const x = layout.x - pad;
    const y = layout.y - pad;
    const w = board.cols * layout.cell + pad * 2;
    const h = board.rows * layout.cell + pad * 2;

    c2d.save();
    c2d.beginPath();
    roundRect(c2d, x, y, w, h, Math.min(22, layout.cell * 0.7));
    c2d.fillStyle = BOARD_FILL;
    c2d.fill();
    c2d.strokeStyle = BOARD_EDGE;
    c2d.lineWidth = 1;
    c2d.stroke();

    // 点阵：给格子一点参考，又不抢箭头
    c2d.fillStyle = 'rgba(255, 255, 255, 0.05)';
    const dot = Math.max(1, layout.cell * 0.05);
    for (let row = 0; row < board.rows; row++) {
      for (let col = 0; col < board.cols; col++) {
        const cx = layout.x + (col + 0.5) * layout.cell;
        const cy = layout.y + (row + 0.5) * layout.cell;
        c2d.beginPath();
        c2d.arc(cx, cy, dot, 0, Math.PI * 2);
        c2d.fill();
      }
    }
    c2d.restore();
  }

  /**
   * 悬停到「走不动」的箭头时的抖动：抖一下就停（`hoverShake` 由 1 衰减到 0），
   * 垂直于箭头方向地摇，读起来是「这支卡住了、顶不动」，不用再在盘面上画红圈。
   */
  private hoverWobble(state: RenderState, piece: Piece): { x: number; y: number } {
    if (state.hoverShake <= 0.001) return { x: 0, y: 0 };
    const [dx, dy] = DIR_VECTORS[piece.dir];
    const amount = Math.sin((1 - state.hoverShake) * Math.PI * 4) * state.layout.cell * 0.16 * state.hoverShake;
    return { x: -dy * amount, y: dx * amount };
  }

  /** 每节身体所在的格子中心（CSS 像素），顺序和 `piece.cells` 一致，头部在最后 */
  private piecePoints(state: RenderState, piece: Piece): { x: number; y: number }[] {
    const { layout, board } = state;
    return piece.cells.map((cellIndex) => ({
      x: layout.x + ((cellIndex % board.cols) + 0.5) * layout.cell,
      y: layout.y + (Math.floor(cellIndex / board.cols) + 0.5) * layout.cell,
    }));
  }

  private drawPiece(
    state: RenderState,
    piece: Piece,
    offsetX: number,
    offsetY: number,
    alpha: number,
    hovered: boolean,
    ctx: CanvasRenderingContext2D = this.c2d,
  ): void {
    const points = this.piecePoints(state, piece);
    for (const point of points) {
      point.x += offsetX;
      point.y += offsetY;
    }
    this.paintPiece(state, piece, points, alpha, hovered, false, ctx);
  }

  /** 按已经算好位置的点把一支箭头画出来；点是逐节给的，所以每节可以各走各的 */
  private paintPiece(
    state: RenderState,
    piece: Piece,
    points: { x: number; y: number }[],
    alpha: number,
    hovered: boolean,
    trail = false,
    ctx: CanvasRenderingContext2D = this.c2d,
  ): void {
    const c2d = ctx;
    const cell = state.layout.cell;
    const color = piece.blocked ? BLOCKED_COLOR : PALETTE[piece.color % PALETTE.length];
    const shaft = cell * SHAFT_RATIO;
    const head = points[points.length - 1];

    c2d.save();
    c2d.globalAlpha = alpha;
    c2d.lineJoin = 'round';
    c2d.lineCap = 'round';

    // 拖影只画「一根略粗的杆 + 一个头」：它本来就半透明，
    // 柔光和深色描边看不出来，却要多一倍以上的路径绘制——滑出时每帧十几次，正是掉帧的来源
    if (trail) {
      c2d.strokeStyle = color;
      c2d.lineWidth = shaft * 1.4;
      strokePath(c2d, points);
      c2d.fillStyle = color;
      this.drawHead(c2d, head, piece.dir, cell, 0, color, false);
      c2d.restore();
      return;
    }

    // 外圈柔光：不真的用 shadowBlur，代价太高，叠一层半透明的粗线就够
    c2d.strokeStyle = color;
    c2d.globalAlpha = alpha * 0.16;
    c2d.lineWidth = shaft * 2.1;
    strokePath(c2d, points);
    c2d.globalAlpha = alpha;

    if (hovered) {
      c2d.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      c2d.lineWidth = shaft * 2.3;
      strokePath(c2d, points);
      c2d.lineWidth = Math.max(1.5, cell * 0.05);
      this.drawHead(c2d, head, piece.dir, cell, HEAD_GROW, null, true);
    }
    if (piece.blocked) {
      c2d.strokeStyle = BLOCKED_HALO;
      c2d.lineWidth = shaft * 2.2;
      strokePath(c2d, points);
    }

    // 深色描边：叠在一起的两支箭头之间留一道沟，边界才看得清
    c2d.strokeStyle = OUTLINE;
    c2d.lineWidth = shaft + cell * 0.05;
    strokePath(c2d, points);
    c2d.fillStyle = OUTLINE;
    this.drawHead(c2d, head, piece.dir, cell, cell * 0.028, OUTLINE, false);

    // 本体：细杆 + 大三角箭头，这才是「箭头」该有的样子
    c2d.strokeStyle = color;
    c2d.lineWidth = shaft;
    strokePath(c2d, points);
    c2d.fillStyle = color;
    this.drawHead(c2d, head, piece.dir, cell, 0, color, false);

    c2d.restore();
  }

  /**
   * 画三角箭头。`grow` 是把三角形整体向外撑开的距离（画描边或高亮时用），
   * 正数撑大，0 就是本体；`fill` 传 null 表示不改填充色。
   */
  private drawHead(
    c2d: CanvasRenderingContext2D,
    point: { x: number; y: number },
    dir: number,
    cell: number,
    grow: number,
    fill: string | null,
    glowTip: boolean,
  ): void {
    const [dx, dy] = DIR_VECTORS[dir];
    const px = -dy;
    const py = dx;
    const tip = cell * HEAD_TIP + grow;
    const back = cell * HEAD_BACK - grow;
    const half = cell * HEAD_HALF + grow;
    c2d.beginPath();
    c2d.moveTo(point.x + dx * tip, point.y + dy * tip);
    c2d.lineTo(point.x + dx * back + px * half, point.y + dy * back + py * half);
    c2d.lineTo(point.x + dx * back - px * half, point.y + dy * back - py * half);
    c2d.closePath();
    if (fill) c2d.fillStyle = fill;
    if (!glowTip) c2d.fill();
    // 高亮时只勾边，不要整块白三角
    if (glowTip) c2d.stroke();
  }

  /**
   * 滑出中的箭头：把整支箭头当成一列挂在「自己身体这条轨道」上的车厢。
   * 每节都沿身体原来的折线往前挪，越过头部之后才直着冲出去，
   * 所以弯折的部分会像蛇身一样一段段被捋直、最后从尾巴甩出去，而不是整块平移。
   * 拖影取的是几个更早时刻的位置，沿着走过的轨道连成一条收细的尾巴。
   * 用棋盘矩形裁剪，滑到盘边就被切掉：看着是钻出画面，而不是飘在背景上。
   */
  private drawSlide(state: RenderState, slide: SlideView): void {
    const { c2d } = this;
    const { layout, board } = state;
    const t = Math.min(1, Math.max(0, slide.progress));

    const pad = layout.cell * 0.42;
    // 轨道只跟这一帧的进度有关，拖影采样共用同一份，别为每一层各建一次
    const track = this.slideTrack(state, slide, t);
    c2d.save();
    c2d.beginPath();
    roundRect(
      c2d,
      layout.x - pad,
      layout.y - pad,
      board.cols * layout.cell + pad * 2,
      board.rows * layout.cell + pad * 2,
      Math.min(22, layout.cell * 0.7),
    );
    c2d.clip();

    // 当前速度（每 1 进度走多少格，位移曲线求导）。t 很小时不让它贴近 0，否则下面除不动
    const perProgress = (slide.steps + 1.3) * TRAVEL_POWER * Math.pow(Math.max(t, 0.06), TRAVEL_POWER - 1);
    // 拖影盖住「刚过去的一小段时间」，总长随速度伸缩，但每层间距卡在 TRAIL_GAP 以内
    const dragCells = Math.min(slide.steps + 1.3, perProgress * TRAIL_SPAN);
    const layers = Math.max(TRAIL_MIN, Math.min(TRAIL_MAX, Math.round(dragCells / TRAIL_GAP)));
    // 本体出盘时（t → 1）拖影可能还有一截留在盘里，若跟着进度归零就会被「啪」地抹掉；
    // 末段单独淡出，尾巴是散掉的，不是被剪断的
    const tailFade = 1 - Math.min(1, Math.max(0, (t - 0.7) / 0.3));
    for (let index = layers; index >= 1; index--) {
      const sample = t - (dragCells * index) / layers / perProgress;
      if (sample <= 0.004) continue;
      // 平方衰减：靠近本体的两三层托住形状，远端只剩一层薄雾，连成一条尾巴而不是一串分身
      const weight = 1 - index / (layers + 1);
      const alpha = 0.16 * Math.pow(weight, 1.5) * (1 - t * 0.35) * tailFade;
      // 拖影本来就是半透明的一层雾，取样比本体粗一倍就够，省下的路径点留给本体那支
      this.paintPiece(state, slide.piece, this.slidePoints(state, slide, track, sample, BODY_SAMPLE * 2), alpha, false, true);
    }
    this.paintPiece(state, slide.piece, this.slidePoints(state, slide, track, t), 1, false);
    c2d.restore();
  }

  /**
   * 滑出用的轨道：身体折线 + 头部之外沿箭头方向的直线延长，每个拐角倒成圆弧。
   * 半径随进度渐显——刚点下的那一帧几乎还是静止时的尖角，不会「一出场形状就变软」。
   */
  private slideTrack(state: RenderState, slide: SlideView, t: number): TrackPoint[] {
    const { layout } = state;
    const { piece } = slide;
    const cell = layout.cell;
    const [dx, dy] = DIR_VECTORS[piece.dir];
    const nodes = this.piecePoints(state, piece);
    const head = nodes[nodes.length - 1];
    const extra = Math.ceil(slide.steps + 3);
    for (let step = 1; step <= extra; step++) {
      nodes.push({ x: head.x + dx * cell * step, y: head.y + dy * cell * step });
    }
    const radius = cell * CORNER_RADIUS * Math.min(1, t * 5);
    return buildTrack(nodes, radius);
  }

  /**
   * 某个进度下整支箭头的形状（沿轨道等弧长取的一串点）。
   *
   * 轨道从尾巴指向头部，身体上的点到尾端的弧长就是它「挂在轨道上的位置」：
   * 头部最靠前（位移全给），越往尾部走得越少（TAIL_STAGGER），到末尾再追平，
   * 所以弯折的部分是一段段被捋直的，而不是整块平移。
   *
   * 点是按 BODY_SAMPLE 细分取的、不是每格一个：一节一格的连线跨过拐角时会斜着切过去，
   * 细分之后蛇身过弯是连续的弧线，头部方向也跟着弧线平滑转过去。
   */
  private slidePoints(
    state: RenderState,
    slide: SlideView,
    track: TrackPoint[],
    progress: number,
    sample = BODY_SAMPLE,
  ): { x: number; y: number }[] {
    const cell = state.layout.cell;
    const { piece } = slide;
    const t = Math.min(1, Math.max(0, progress));
    // 点下去立刻就动，末段略快，读起来像「被抽出去射走」；
    // 多走一格多：棋盘外还有 0.42 格的内边距，只走 steps 会在边沿留一小截尾巴再突然消失
    const travel = cell * (slide.steps + 1.3) * Math.pow(t, TRAVEL_POWER);

    const bodyCells = (piece.cells.length - 1) * cell;
    if (bodyCells < 0.001) return [sampleTrack(track, travel)];

    const count = Math.max(2, Math.ceil(bodyCells / (cell * sample)) + 1);
    const points: { x: number; y: number }[] = [];
    for (let index = 0; index < count; index++) {
      const at = (bodyCells * index) / (count - 1);
      // fromHead：0 是头、1 是尾。尾部滞后用 (1-t)^1.7 收敛：
      // 中段就把弯折捋顺得差不多，最后一段尾巴不会被突然甩出去（那样尾巴反而比头快，看着像弹一下）
      const fromHead = 1 - at / bodyCells;
      const reach = 1 - TAIL_STAGGER * fromHead * Math.pow(1 - t, 1.7);
      points.push(sampleTrack(track, at + travel * reach));
    }
    return points;
  }

  private drawBanner(state: RenderState, banner: { title: string; sub: string; alpha: number }): void {
    const { c2d } = this;
    const { width, height } = state;
    c2d.save();
    c2d.globalAlpha = banner.alpha;
    c2d.textAlign = 'center';
    c2d.textBaseline = 'middle';
    const titleSize = Math.min(44, width * 0.085);
    const subSize = Math.min(22, width * 0.042);
    const centerY = height * 0.42;
    c2d.fillStyle = 'rgba(11, 16, 32, 0.72)';
    const boxWidth = Math.min(width * 0.7, titleSize * 7);
    const boxHeight = titleSize + subSize + 44;
    c2d.beginPath();
    roundRect(c2d, (width - boxWidth) / 2, centerY - boxHeight / 2, boxWidth, boxHeight, 18);
    c2d.fill();
    c2d.fillStyle = '#e8ecf8';
    c2d.font = `700 ${titleSize}px ${FONT_STACK}`;
    c2d.fillText(banner.title, width / 2, centerY - subSize * 0.5);
    c2d.fillStyle = '#9fb0d0';
    c2d.font = `600 ${subSize}px ${FONT_STACK}`;
    c2d.fillText(banner.sub, width / 2, centerY + titleSize * 0.55);
    c2d.restore();
  }
}

/** 轨道上的一个点，`s` 是从尾端起算的弧长 */
type TrackPoint = { x: number; y: number; s: number };

/**
 * 把格心折线做成一条「拐角倒圆」的轨道，并带上累计弧长。
 * 拐角用二次贝塞尔近似圆弧（控制点取拐点），直线段只留端点——
 * 采样时在段内按弧长线性插值本来就是精确的，不必提前细分。
 */
function buildTrack(nodes: { x: number; y: number }[], radius: number): TrackPoint[] {
  const out: TrackPoint[] = [{ x: nodes[0].x, y: nodes[0].y, s: 0 }];
  const push = (x: number, y: number): void => {
    const prev = out[out.length - 1];
    const step = Math.hypot(x - prev.x, y - prev.y);
    if (step < 1e-4) return;
    out.push({ x, y, s: prev.s + step });
  };

  for (let index = 1; index < nodes.length - 1; index++) {
    const prev = nodes[index - 1];
    const cur = nodes[index];
    const next = nodes[index + 1];
    const inLength = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const outLength = Math.hypot(next.x - cur.x, next.y - cur.y);
    if (inLength < 1e-4 || outLength < 1e-4) {
      push(cur.x, cur.y);
      continue;
    }
    const inX = (cur.x - prev.x) / inLength;
    const inY = (cur.y - prev.y) / inLength;
    const outX = (next.x - cur.x) / outLength;
    const outY = (next.y - cur.y) / outLength;
    // 直着过去就不用倒角
    if (radius < 0.01 || inX * outX + inY * outY > 0.9995) {
      push(cur.x, cur.y);
      continue;
    }
    // 切点不能超过相邻线段的一半，否则紧挨着的两个拐角会互相吃掉
    const cut = Math.min(radius, inLength * 0.45, outLength * 0.45);
    const from = { x: cur.x - inX * cut, y: cur.y - inY * cut };
    const to = { x: cur.x + outX * cut, y: cur.y + outY * cut };
    push(from.x, from.y);
    for (let step = 1; step <= CORNER_STEPS; step++) {
      const u = step / CORNER_STEPS;
      const w0 = (1 - u) * (1 - u);
      const w1 = 2 * (1 - u) * u;
      const w2 = u * u;
      push(w0 * from.x + w1 * cur.x + w2 * to.x, w0 * from.y + w1 * cur.y + w2 * to.y);
    }
  }

  if (nodes.length > 1) push(nodes[nodes.length - 1].x, nodes[nodes.length - 1].y);
  return out;
}

/**
 * 沿轨道取弧长 `distance` 处的点。轨道是几十个点的密集折线，
 * 顺序扫一遍比二分更快也更简单；超出末端就停在最后一个点（那已经在盘外）。
 */
function sampleTrack(track: TrackPoint[], distance: number): { x: number; y: number } {
  const last = track.length - 1;
  if (last <= 0) return { x: track[0].x, y: track[0].y };
  const target = Math.min(track[last].s, Math.max(0, distance));
  let index = 0;
  while (index < last && track[index + 1].s <= target) index++;
  const from = track[index];
  const to = track[Math.min(last, index + 1)];
  const span = to.s - from.s;
  const fraction = span > 1e-6 ? (target - from.s) / span : 0;
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

function strokePath(c2d: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
  c2d.beginPath();
  c2d.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index++) c2d.lineTo(points[index].x, points[index].y);
  c2d.stroke();
}

function roundRect(c2d: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  c2d.moveTo(x + radius, y);
  c2d.lineTo(x + w - radius, y);
  c2d.quadraticCurveTo(x + w, y, x + w, y + radius);
  c2d.lineTo(x + w, y + h - radius);
  c2d.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  c2d.lineTo(x + radius, y + h);
  c2d.quadraticCurveTo(x, y + h, x, y + h - radius);
  c2d.lineTo(x, y + radius);
  c2d.quadraticCurveTo(x, y, x + radius, y);
}

