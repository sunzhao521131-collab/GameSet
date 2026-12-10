/**
 * 盘面绘制：全部画在一张 2D canvas 上，再交给 three.js 当纹理贴到全屏平面上。
 * 只在盘面变化（点掉一支、悬停、动画、横幅）时重绘，静止时零开销。
 */
import { DIR_VECTORS, blockingCell, type Board, type Piece } from './board';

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

    this.drawBackground(width, height);
    this.drawBoardSurface(state);

    const shaking = state.shake > 0.001;
    if (shaking) {
      const amount = state.shake * state.shake * 5;
      c2d.save();
      c2d.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }

    if (state.hoverId !== null) this.drawGuide(state, state.hoverId);
    for (const piece of state.board.pieces) {
      const hovered = piece.id === state.hoverId;
      this.drawPiece(state, piece, 0, 0, 1, hovered);
    }
    for (const slide of state.slides) this.drawSlide(state, slide);
    if (shaking) c2d.restore();

    for (const popup of state.popups) this.drawPopup(state, popup);
    if (state.banner) this.drawBanner(state, state.banner);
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

  private drawBackground(width: number, height: number): void {
    const { c2d } = this;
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

  private drawBoardSurface(state: RenderState): void {
    const { c2d } = this;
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

  /** 悬停提示：能走就画一条绿色虚线通到边界；被挡就在挡路的格子上画个红圈 */
  private drawGuide(state: RenderState, hoverId: number): void {
    const piece = state.board.pieces.find((item) => item.id === hoverId);
    if (!piece) return;
    const { c2d } = this;
    const { layout, board } = state;
    const head = piece.cells[piece.cells.length - 1];
    const [dx, dy] = DIR_VECTORS[piece.dir];
    const hx = layout.x + ((head % board.cols) + 0.5) * layout.cell;
    const hy = layout.y + (Math.floor(head / board.cols) + 0.5) * layout.cell;
    const blocker = blockingCell(board, piece);
    c2d.save();

    if (blocker < 0) {
      let ex = hx;
      let ey = hy;
      while (true) {
        const nx = ex + dx * layout.cell;
        const ny = ey + dy * layout.cell;
        const col = Math.round((nx - layout.x) / layout.cell);
        const row = Math.round((ny - layout.y) / layout.cell);
        if (col < 0 || col >= board.cols || row < 0 || row >= board.rows) break;
        ex = nx;
        ey = ny;
      }
      c2d.setLineDash([layout.cell * 0.16, layout.cell * 0.2]);
      c2d.lineWidth = Math.max(1.5, layout.cell * 0.07);
      c2d.strokeStyle = 'rgba(52, 211, 153, 0.55)';
      c2d.beginPath();
      c2d.moveTo(hx + dx * layout.cell * 0.5, hy + dy * layout.cell * 0.5);
      c2d.lineTo(ex + dx * layout.cell * 0.9, ey + dy * layout.cell * 0.9);
      c2d.stroke();
    } else {
      const bx = layout.x + ((blocker % board.cols) + 0.5) * layout.cell;
      const by = layout.y + (Math.floor(blocker / board.cols) + 0.5) * layout.cell;
      c2d.lineWidth = Math.max(2, layout.cell * 0.09);
      c2d.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      c2d.beginPath();
      c2d.arc(bx, by, layout.cell * 0.44, 0, Math.PI * 2);
      c2d.stroke();
    }
    c2d.restore();
  }

  private drawPiece(
    state: RenderState,
    piece: Piece,
    offsetX: number,
    offsetY: number,
    alpha: number,
    hovered: boolean,
  ): void {
    const { c2d } = this;
    const { layout, board } = state;
    const cell = layout.cell;
    const color = piece.blocked ? BLOCKED_COLOR : PALETTE[piece.color % PALETTE.length];
    const points = piece.cells.map((cellIndex) => ({
      x: layout.x + ((cellIndex % board.cols) + 0.5) * cell + offsetX,
      y: layout.y + (Math.floor(cellIndex / board.cols) + 0.5) * cell + offsetY,
    }));

    const shaft = cell * SHAFT_RATIO;
    const head = points[points.length - 1];

    c2d.save();
    c2d.globalAlpha = alpha;
    c2d.lineJoin = 'round';
    c2d.lineCap = 'round';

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

  /** 滑出中的箭头：本体 + 三层残影，越拖越淡 */
  private drawSlide(state: RenderState, slide: SlideView): void {
    const { layout, board } = state;
    const [dx, dy] = DIR_VECTORS[slide.piece.dir];
    const travel = layout.cell * slide.steps * easeOutCubic(slide.progress);
    const mainAlpha = 1 - slide.progress * slide.progress;
    for (let ghost = 3; ghost >= 1; ghost--) {
      const lag = layout.cell * ghost * 0.55 * (1 - slide.progress * 0.4);
      const alpha = mainAlpha * 0.14 * (4 - ghost);
      if (alpha <= 0.01) continue;
      this.drawPiece(
        state,
        slide.piece,
        dx * (travel - lag),
        dy * (travel - lag),
        alpha,
        false,
      );
    }
    this.drawPiece(state, slide.piece, dx * travel, dy * travel, mainAlpha, false);
    // 残留的淡淡轨迹点，暗示「这里刚清空」
    const { c2d } = this;
    const head = slide.piece.cells[slide.piece.cells.length - 1];
    const hx = layout.x + ((head % board.cols) + 0.5) * layout.cell + dx * travel;
    const hy = layout.y + (Math.floor(head / board.cols) + 0.5) * layout.cell + dy * travel;
    c2d.save();
    c2d.globalAlpha = 0.35 * (1 - slide.progress);
    c2d.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      c2d.beginPath();
      c2d.arc(hx - dx * layout.cell * (0.5 + i * 0.5), hy - dy * layout.cell * (0.5 + i * 0.5), Math.max(1, layout.cell * 0.04), 0, Math.PI * 2);
      c2d.fill();
    }
    c2d.restore();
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

function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

