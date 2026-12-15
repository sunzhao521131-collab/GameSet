/**
 * 盘面绘制：全部画在一张直接叠在游戏画布上的 2D canvas 上（浏览器原生合成，
 * 不走 WebGL 纹理上传——每帧贴图会让滑动掉帧）。只在盘面变化（点掉一支、动画、
 * 横幅）时重绘，静止时零开销。鼠标悬停不改任何像素。
 */
import { DIR_VECTORS, type Board, type Piece } from './board';

/** 箭头调色板：高饱和宝石色，深底上分得开 */
const PALETTE = ['#7c8cff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#c084fc', '#f97316', '#38bdf8'];
/** 点错时整支闪的鲜红（原版就是「红一下再变回去」，不留下任何持久标记） */
const FLASH_COLOR = '#ff3b30';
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
/**
 * 蛇身沿轨道每隔多少格取一个绘制点。轨道就是格心折线本身、拐角不倒圆，
 * 所以取样只决定弧线有多细：0.2 格时一个拐角两侧最多差 0.1 格，
 * 再靠「把拐点原样插进路径」保证身体一格都不偏。
 */
const BODY_SAMPLE = 0.2;
/**
 * 身体整支走到盘外之后，再多走几格才算走完（格）。这个量同时决定动画时长：
 * 时长 = (steps + EXIT_OVER) × 每格用时，所以「每格用时」是唯一的速度参数。
 * 棋盘外面还有 0.42 格内边距，裁剪框就到那里为止：只要越过 0.42 格尾巴就看不见了，
 * 留 0.9 格只是给圆头线帽一点余量——再多走的那段是「什么都没发生」的死时间。
 */
export const EXIT_OVER = 0.9;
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

export interface RenderState {
  readonly board: Board;
  readonly layout: Layout;
  readonly width: number;
  readonly height: number;
  readonly slides: readonly SlideView[];
  /** 正在闪红的箭头 id；点了就走不动时置上，0.2 秒后自己褪回本色，不留标记 */
  readonly flashId: number | null;
  /** 闪红强度 0 → 1：1 是全红，往 0 走就是颜色褪回本色 */
  readonly flash: number;
  /** 0 → 1，点错时的抖动强度 */
  readonly shake: number;
  readonly banner: { readonly title: string; readonly sub: string; readonly alpha: number } | null;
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
  /**
   * 顶部留给 HUD 的高度。HUD 是居中的一行：关卡 · 上一关 · 计时牌 · 下一关 · 爱心。
   * - 高 ≥ 520：HUD 从 60 起，计时牌 44px 高约 54，底边约 114，留 116；
   * - 矮屏（高度 ≤ 460，横屏手机）：HUD 从 50 起，跳关按钮 44px 高，底边 94，留 100；
   * - 461–519 之间用的是大号计时牌（底边约 114），留 118。
   */
  const topInset = height < 520 ? (height <= 460 ? 100 : 118) : 116;
  // 桌面横屏底部有「按 P 或 Esc 暂停」提示（外壳画的，约 16 px 高、贴底 14 px）：
  // 盘面变大后留 16 px 会被那行字压住底边框，这里给到 32 px 让开；手机横屏没有这行提示，保持 16。
  const bottomInset = landscape ? (height >= 520 ? 32 : 16) : 42;
  const sideInset = 14;
  const usableWidth = Math.max(80, width - sideInset * 2);
  const usableHeight = Math.max(80, height - topInset - bottomInset);
  // 盘面四周还有 0.42 格的内边距，算格子大小时一起扣掉，否则窄屏会被裁掉
  const padding = 0.84;
  /**
   * 格子最大 50 px：大屏上棋盘不再随视口无限放大（原版盘面也是固定尺寸），
   * 保持和 1280×720 接近的视觉体量。滑出速度是恒定像素速度（720 px/s），
   * 单帧位移与格子大小无关，封顶只是防止盘面在大屏上显得过于空旷。
   */
  const MAX_CELL = 50;
  const cell = Math.max(12, Math.min(MAX_CELL, Math.floor(Math.min(usableWidth / (cols + padding), usableHeight / (rows + padding)))));
  const boardWidth = cell * cols;
  const boardHeight = cell * rows;
  const x = Math.round((width - boardWidth) / 2);
  // 竖屏时略微上移，下方留白给拇指；大屏上剩下的高度不再把棋盘往下推，保持贴着 HUD 下方
  const spare = Math.max(0, usableHeight - boardHeight);
  const gap = Math.min(spare * (landscape ? 0.5 : 0.42), landscape ? 26 : 76);
  const y = Math.round(topInset + gap);
  return { cell, x, y };
}

export class BoardRenderer {
  /** 盘面层：只覆盖棋盘那一块（不再每帧重绘整个视口），浏览器原生合成 */
  readonly canvas: HTMLCanvasElement;
  /** 页面背景层：渐变 + 柔光，只在尺寸变化时画一次，静止不动 */
  readonly backgroundCanvas: HTMLCanvasElement;
  private readonly c2d: CanvasRenderingContext2D;
  /** 画布实际像素比，用于把 CSS 坐标换算成像素坐标 */
  private scale = 1;
  /** 盘面层在视口里的位置与 CSS 尺寸（整数，避免每帧重采样） */
  private boxX = 0;
  private boxY = 0;
  private boxW = 0;
  private boxH = 0;
  private backgroundKey = '';
  /** 盘面底（圆角底 + 点阵）缓存：与盘面层同尺寸，每帧 1:1 贴上 */
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  /** 静止箭头层：滑出动画期间复用，避免每帧把整盘箭头重画一遍 */
  private still: HTMLCanvasElement | null = null;
  private stillKey = '';
  /** 过关 / 失败横幅单独一层：只有出现横幅时才显示，平时不占合成开销 */
  private bannerCanvas: HTMLCanvasElement | null = null;
  private bannerShown = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('浏览器不支持 2D canvas');
    this.c2d = context;
    this.backgroundCanvas = document.createElement('canvas');
  }

  /**
   * 调整画布分辨率。上限按像素总数压一下，低端机上传纹理不吃力。
   */
  resize(width: number, height: number, devicePixelRatio: number): void {
    const budget = 2_400_000;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(budget / Math.max(1, width * height)));
    this.scale = Math.max(1, scale);
  }

  /** 移除挂到页面上的三层画布（随游戏销毁调用） */
  removeDom(): void {
    this.canvas.remove();
    this.backgroundCanvas.remove();
    this.bannerCanvas?.remove();
    this.bannerCanvas = null;
    this.bannerShown = false;
  }

  draw(state: RenderState): void {
    const { c2d } = this;
    const { board } = state;
    const scale = this.scale;
    this.drawBackground(state);
    this.layoutStage(state);
    this.prepareBackdrop(state);

    const shaking = state.shake > 0.001;
    let shakeX = 0;
    let shakeY = 0;
    if (shaking) {
      const amount = state.shake * state.shake * 5 * scale;
      shakeX = (Math.random() - 0.5) * amount;
      shakeY = (Math.random() - 0.5) * amount;
    }

    // 盘面层只有棋盘那么大：清屏 + 贴底 + 贴静止层都在这块小画布上做（大屏上不再每帧重绘整个视口）
    c2d.setTransform(1, 0, 0, 1, 0, 0);
    c2d.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.backdrop) c2d.drawImage(this.backdrop, 0, 0);

    // 有箭头在滑出时，静止的那些箭头这一帧并不会动，却要陪着重画一遍（整盘二十多支 = 上百次路径绘制）：
    // 缓存成一层图，滑出期间每帧只贴一次图，再画蛇形的那一支
    const still = this.stillPieces(state);
    if (still) {
      c2d.save();
      if (shaking) c2d.translate(shakeX, shakeY);
      c2d.drawImage(still, 0, 0);
      c2d.restore();
    }

    c2d.save();
    c2d.setTransform(scale, 0, 0, scale, -this.boxX * scale + shakeX, -this.boxY * scale + shakeY);
    if (!still) {
      for (const piece of board.pieces) this.drawPiece(state, piece);
    }
    for (const slide of state.slides) this.drawSlide(state, slide);
    c2d.restore();

    if (state.banner) this.drawBannerOverlay(state, state.banner);
    else this.hideBanner();
  }

  /**
   * 静止箭头层：只在「确实有箭头在滑出」时启用——静止的箭头每帧都不会变，没道理跟着重画。
   * 用内容签名判断要不要重画：棋盘、每支箭头的 id / 长度 / 朝向 / 颜色，任一变了就重建。
   */
  private stillPieces(state: RenderState): HTMLCanvasElement | null {
    if (state.slides.length === 0) return null;
    // 闪红期间颜色每帧都在变，缓存必然失效，索性不用（一次闪红只有 0.2 秒）
    if (state.flashId !== null && state.flash > 0.002) return null;
    const { board, layout } = state;
    // 画布像素尺寸 / scale 也要进 key：resize（含 DPR 变化）会换掉 this.canvas 的尺寸，
    // 若只按 layout 判断，缓存层还是旧尺寸，drawImage 会把旧层拉伸到新尺寸上
    let key = `${this.canvas.width}x${this.canvas.height}@${this.scale}|${layout.cell},${layout.x},${layout.y},${board.cols},${board.pieces.length}`;
    for (const piece of board.pieces) {
      key += `|${piece.id},${piece.cells.length},${piece.dir},${piece.color}`;
    }
    if (this.still && this.stillKey === key) return this.still;

    const layer = this.still ?? document.createElement('canvas');
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return null;
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, layer.width, layer.height);
    layerCtx.setTransform(this.scale, 0, 0, this.scale, -this.boxX * this.scale, -this.boxY * this.scale);
    for (const piece of board.pieces) this.drawPiece(state, piece, layerCtx);
    this.still = layer;
    this.stillKey = key;
    return layer;
  }

  /** 页面背景（渐变 + 柔光）：单独一层画布，只在视口 / DPR 变化时重画 */
  private drawBackground(state: RenderState): void {
    const { width, height } = state;
    const key = `${width}x${height}@${this.scale}`;
    if (this.backgroundKey === key) return;
    const canvas = this.backgroundCanvas;
    const pw = Math.max(1, Math.round(width * this.scale));
    const ph = Math.max(1, Math.round(height * this.scale));
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.paintBackground(ctx, width, height);
    this.backgroundKey = key;
  }

  /** 把盘面层摆到棋盘那一块（CSS 像素对齐到整数），并按设备像素比设好缓冲尺寸 */
  private layoutStage(state: RenderState): void {
    const { layout, board } = state;
    const pad = layout.cell * 0.42;
    const x = Math.floor(layout.x - pad);
    const y = Math.floor(layout.y - pad);
    const w = Math.ceil(layout.x + board.cols * layout.cell + pad) - x;
    const h = Math.ceil(layout.y + board.rows * layout.cell + pad) - y;
    if (this.boxX !== x || this.boxY !== y || this.boxW !== w || this.boxH !== h) {
      this.boxX = x;
      this.boxY = y;
      this.boxW = w;
      this.boxH = h;
      const style = this.canvas.style;
      style.left = `${x}px`;
      style.top = `${y}px`;
      style.width = `${w}px`;
      style.height = `${h}px`;
    }
    const pw = Math.max(1, Math.round(w * this.scale));
    const ph = Math.max(1, Math.round(h * this.scale));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  /**
   * 盘面底（圆角底 + 边线 + 点阵）和盘面层同尺寸，单独缓存：每帧 1:1 贴一次，
   * 省掉上百个小圆和圆角路径的重画。
   */
  private prepareBackdrop(state: RenderState): void {
    const { layout, board } = state;
    const key = `${this.canvas.width}x${this.canvas.height}@${this.scale}|${layout.cell},${layout.x},${layout.y},${board.cols},${board.rows}`;
    if (this.backdrop && this.backdropKey === key) return;
    const layer = this.backdrop ?? document.createElement('canvas');
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return;
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, layer.width, layer.height);
    layerCtx.setTransform(this.scale, 0, 0, this.scale, -this.boxX * this.scale, -this.boxY * this.scale);
    this.drawBoardSurface(state, layerCtx);
    this.backdrop = layer;
    this.backdropKey = key;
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

  /** 每节身体所在的格子中心（CSS 像素），顺序和 `piece.cells` 一致，头部在最后 */
  private piecePoints(state: RenderState, piece: Piece): { x: number; y: number }[] {
    const { layout, board } = state;
    return piece.cells.map((cellIndex) => ({
      x: layout.x + ((cellIndex % board.cols) + 0.5) * layout.cell,
      y: layout.y + (Math.floor(cellIndex / board.cols) + 0.5) * layout.cell,
    }));
  }

  private drawPiece(state: RenderState, piece: Piece, ctx: CanvasRenderingContext2D = this.c2d): void {
    this.paintPiece(state, piece, this.piecePoints(state, piece), ctx);
  }

  /**
   * 按已经算好位置的点把一支箭头画出来；点是逐节给的，所以每节可以各走各的。
   * 箭头就是「深色描边 + 纯色本体」两层，没有外发光、没有悬停高亮——原版那种干净的实心箭头。
   */
  private paintPiece(
    state: RenderState,
    piece: Piece,
    points: { x: number; y: number }[],
    ctx: CanvasRenderingContext2D = this.c2d,
  ): void {
    const c2d = ctx;
    const cell = state.layout.cell;
    // 点错的那支在闪红：本色按强度往鲜红混，强度归零就回到本色，盘面不留任何灰/红标记
    const base = PALETTE[piece.color % PALETTE.length];
    const flash = state.flashId === piece.id ? Math.min(1, Math.max(0, state.flash)) : 0;
    const color = flash > 0.002 ? mixColor(base, FLASH_COLOR, flash) : base;
    const shaft = cell * SHAFT_RATIO;
    const head = points[points.length - 1];

    c2d.save();
    c2d.lineJoin = 'round';
    c2d.lineCap = 'round';

    // 深色描边：叠在一起的两支箭头之间留一道沟，边界才看得清（闪红时不描红边，免得整支糊成一团）

    c2d.strokeStyle = OUTLINE;
    c2d.lineWidth = shaft + cell * 0.05;
    strokePath(c2d, points);
    c2d.fillStyle = OUTLINE;
    this.drawHead(c2d, head, piece.dir, cell, cell * 0.028, OUTLINE);

    // 本体：细杆 + 大三角箭头，这才是「箭头」该有的样子
    c2d.strokeStyle = color;
    c2d.lineWidth = shaft;
    strokePath(c2d, points);
    c2d.fillStyle = color;
    this.drawHead(c2d, head, piece.dir, cell, 0, color);

    c2d.restore();
  }

  /**
   * 画三角箭头。`grow` 是把三角形整体向外撑开的距离（画描边时用），
   * 正数撑大，0 就是本体；`fill` 传 null 表示不改填充色。
   */
  private drawHead(
    c2d: CanvasRenderingContext2D,
    point: { x: number; y: number },
    dir: number,
    cell: number,
    grow: number,
    fill: string | null,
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
    c2d.fill();
  }

  /**
   * 滑出中的箭头：把整支箭头当成一列挂在「自己身体这条轨道」上的车厢。
   * 每节都沿身体原来的折线往前挪，越过头部之后才直着冲出去，
   * 所以弯折的部分会像蛇身一样一段段被捋直、最后从尾巴甩出去，而不是整块平移。
   * 只画本体一支，不叠任何拖影/残像——滑出时每一帧都只有一个清晰的箭头。
   * 用棋盘矩形裁剪，滑到盘边就被切掉：看着是钻出画面，而不是飘在背景上。
   */
  private drawSlide(state: RenderState, slide: SlideView): void {
    const { c2d } = this;
    const { layout, board } = state;
    const t = Math.min(1, Math.max(0, slide.progress));

    const pad = layout.cell * 0.42;
    const track = this.slideTrack(state, slide);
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

    this.paintPiece(state, slide.piece, this.slidePoints(state, slide, track, t), c2d);
    c2d.restore();
  }

  /**
   * 滑出用的轨道：身体折线 + 头部之外沿箭头方向的直线延长。
   * 折线就取格心，拐角不做倒圆——身体始终压在原来那几格上，过弯不会往内侧偏；
   * 观感上的圆滑交给 0.2 格细分和描边的圆角线帽。
   */
  private slideTrack(state: RenderState, slide: SlideView): TrackPoint[] {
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
    return buildTrack(nodes);
  }

  /**
   * 某个进度下整支箭头的形状（沿轨道等弧长取的一串点）。
   *
   * 轨道从尾巴指向头部，身体上的点到尾端的弧长就是它「挂在轨道上的位置」：
   * 整支沿轨道平移同一个 `travel`，相邻两点之间的弧长始终是取样间距，
   * 所以**身体长度一点都不会变**——弯折是固定的轨道带着身体走出来的（像列车过弯），
   * 不是把身体拉长。早先给尾部加过滞后，结果是先滑的箭头被抻长了（离边越远拉得越明显）。
   */
  private slidePoints(
    state: RenderState,
    slide: SlideView,
    track: TrackPoint[],
    progress: number,
  ): { x: number; y: number }[] {
    const cell = state.layout.cell;
    const { piece } = slide;
    const t = Math.min(1, Math.max(0, progress));
    // 匀速：位移和进度成正比（原版就是这么走的——固定每格用时、没有缓入缓出）。
    // 整支走到盘外再多走 EXIT_OVER 格，越过 0.42 格内边距裁剪就收工，不让尾巴在边沿留一截。
    // 时长在 ArrowOut 那边按「格数 × 每格用时」算，所以不论箭头多长，屏幕上的速度都一样。
    const travel = cell * (slide.steps + EXIT_OVER) * t;

    const bodyCells = (piece.cells.length - 1) * cell;
    if (bodyCells < 0.001) return traceTrack(track, [travel]);

    const count = Math.max(2, Math.ceil(bodyCells / (cell * BODY_SAMPLE)) + 1);
    const distances: number[] = [];
    for (let index = 0; index < count; index++) {
      const at = (bodyCells * index) / (count - 1);
      distances.push(at + travel);
    }
    return traceTrack(track, distances);
  }

  /** 横幅单独画在一层全屏透明画布上：只有出现横幅时才显示这层 */
  private drawBannerOverlay(state: RenderState, banner: { title: string; sub: string; alpha: number }): void {
    let canvas = this.bannerCanvas;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'ao-banner';
      canvas.setAttribute('aria-hidden', 'true');
      this.canvas.parentElement?.insertBefore(canvas, this.canvas.nextSibling);
      this.bannerCanvas = canvas;
    }
    canvas.style.display = 'block';
    const pw = Math.max(1, Math.round(state.width * this.scale));
    const ph = Math.max(1, Math.round(state.height * this.scale));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.drawBanner(state, banner, ctx);
    this.bannerShown = true;
  }

  private hideBanner(): void {
    if (!this.bannerShown || !this.bannerCanvas) return;
    this.bannerCanvas.style.display = 'none';
    this.bannerShown = false;
  }

  private drawBanner(
    state: RenderState,
    banner: { title: string; sub: string; alpha: number },
    c2d: CanvasRenderingContext2D,
  ): void {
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
 * 把格心折线做成轨道，并带上累计弧长。
 * 全部顶点都保留（包括拐角）：轨道就是原来那条路，采样时在段内按弧长线性插值是精确的。
 */
function buildTrack(nodes: { x: number; y: number }[]): TrackPoint[] {
  const out: TrackPoint[] = [{ x: nodes[0].x, y: nodes[0].y, s: 0 }];
  for (let index = 1; index < nodes.length; index++) {
    const prev = out[out.length - 1];
    const step = Math.hypot(nodes[index].x - prev.x, nodes[index].y - prev.y);
    if (step < 1e-4) continue;
    out.push({ x: nodes[index].x, y: nodes[index].y, s: prev.s + step });
  }
  return out;
}

/**
 * 沿轨道取一串点，并把夹在相邻两个目标之间的轨道顶点原样插进路径。
 * 不插顶点的话，跨在拐角两侧的相邻两点会被一条弦连起来，就是「斜切拐角」；
 * 插进去之后身体严丝合缝压在原轨迹上，拐弯不往内偏一点，
 * 视觉上的圆滑由描边的圆角接线（lineJoin / lineCap）负责。
 *
 * 只有**两个采样点之间**的顶点才算身体的一部分：第一个点之前的顶点是身体还没走到的地方，
 * 一旦顺手画进去，尾巴后面就会多出一根伸回起点的长杆——看着就是滑出时箭头突然变长了。
 */
function traceTrack(track: TrackPoint[], distances: number[]): { x: number; y: number }[] {
  const last = track.length - 1;
  if (last <= 0) return [{ x: track[0].x, y: track[0].y }];
  const out: { x: number; y: number }[] = [];
  const push = (x: number, y: number): void => {
    const prev = out[out.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 1e-4) return;
    out.push({ x, y });
  };
  let index = 0;
  for (let step = 0; step < distances.length; step++) {
    const target = Math.min(track[last].s, Math.max(0, distances[step]));
    while (index < last && track[index + 1].s < target - 1e-4) {
      index++;
      if (step > 0) push(track[index].x, track[index].y);
    }
    const from = track[index];
    const to = track[Math.min(last, index + 1)];
    const span = to.s - from.s;
    const fraction = span > 1e-6 ? (target - from.s) / span : 0;
    push(from.x + (to.x - from.x) * fraction, from.y + (to.y - from.y) * fraction);
  }
  return out;
}

/**
 * 把箭头本色往鲜红方向混：`t` = 1 是全红，0 就是本色。
 * 不直接换颜色，是因为「红 → 本色」硬切会跳一下；逐帧混色读起来才是
 * 「红一下、再褪回去」，而且形状一个像素都不动，只有颜色在变。
 */
function mixColor(from: string, to: string, t: number): string {
  const channel = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16);
  const mix = (a: number, b: number): number => Math.round(a + (b - a) * t);
  return `rgb(${mix(channel(from, 1), channel(to, 1))}, ${mix(channel(from, 3), channel(to, 3))}, ${mix(
    channel(from, 5),
    channel(to, 5),
  )})`;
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

