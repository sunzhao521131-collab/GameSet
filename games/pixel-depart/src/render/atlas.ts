import { COLOR_SPECS, COLOR_IDS } from '../core/types';
import type { CarKind, ColorId } from '../core/types';

/** 糖果像素 × 软萌玩具车：全部图形用 Canvas 2D 按固定参数程序化绘制（无位图资产） */

const INK = '#1B1B24';
const CREAM = '#FFF9EF';
const PLAQUE = '#262637';
export const SKINS = ['classic', 'taxi', 'ambulance'] as const;
export type SkinId = (typeof SKINS)[number];

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, Math.min(Math.abs(w), Math.abs(h)) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function ellipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
}

/** 色弱辅助纹理（叠加在车漆 / 方块主面上，透明度 24%） */
function drawTexture(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: ColorId): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const light = color === 'ink' || color === 'red' ? 'rgba(255,255,255,0.55)' : 'rgba(27,27,36,0.55)';
  ctx.strokeStyle = light;
  ctx.fillStyle = light;
  ctx.lineWidth = Math.max(1, w * 0.045);
  const step = Math.max(3, w * 0.16);
  switch (color) {
    case 'red':
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath();
        ctx.moveTo(x + i, y + h);
        ctx.lineTo(x + i + h, y);
        ctx.stroke();
      }
      break;
    case 'orange':
    case 'yellow':
      for (let yy = y + step * 0.5; yy < y + h; yy += step) {
        for (let xx = x + ((Math.round((yy - y) / step) % 2) * step) / 2 + step * 0.3; xx < x + w; xx += step) {
          ctx.beginPath();
          ctx.arc(xx, yy, step * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'green':
    case 'cyan':
      for (let xx = x + step * 0.5; xx < x + w; xx += step) {
        ctx.beginPath();
        ctx.moveTo(xx, y);
        ctx.lineTo(xx, y + h);
        ctx.stroke();
      }
      if (color === 'cyan') {
        ctx.lineWidth = Math.max(1, w * 0.03);
        for (let yy = y + step * 0.7; yy < y + h; yy += step * 1.6) {
          ctx.beginPath();
          ctx.moveTo(x, yy);
          ctx.lineTo(x + w, yy);
          ctx.stroke();
        }
      }
      break;
    case 'pink':
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + h, y + h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + i, y + h);
        ctx.lineTo(x + i + h, y);
        ctx.stroke();
      }
      break;
    case 'white':
      for (let yy = y + step * 0.6; yy < y + h; yy += step) {
        for (let xx = x + step * 0.6; xx < x + w; xx += step) {
          ctx.beginPath();
          ctx.arc(xx, yy, step * 0.3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    case 'ink':
      for (let yy = y + step * 0.5; yy < y + h; yy += step) {
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x + w, yy);
        ctx.stroke();
      }
      break;
    default:
      break;
  }
  ctx.restore();
}

/** 车顶 / 小人标记形状（红心、橙旗、黄星、绿叶、青滴、粉结、白菱、墨双条） */
export function drawMarker(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: ColorId, outline = true): void {
  const spec = COLOR_SPECS[color];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.28);
  ctx.strokeStyle = INK;
  ctx.fillStyle = spec.main;
  const path = (): void => {
    ctx.beginPath();
    switch (color) {
      case 'red': {
        const s = r * 1.05;
        ctx.moveTo(0, s * 0.8);
        ctx.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.75, -s * 1.1, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.75, -s * 1.1, s * 1.5, -s * 0.1, 0, s * 0.8);
        ctx.closePath();
        break;
      }
      case 'orange': {
        const s = r;
        ctx.moveTo(-s * 0.9, -s * 0.2);
        ctx.lineTo(s, -s * 0.2);
        ctx.lineTo(-s * 0.9, s * 0.9);
        ctx.closePath();
        break;
      }
      case 'yellow': {
        for (let i = 0; i < 10; i += 1) {
          const rad = i % 2 === 0 ? r * 1.15 : r * 0.5;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      case 'green': {
        const s = r;
        ctx.moveTo(-s * 0.9, s * 0.8);
        ctx.quadraticCurveTo(-s * 0.9, -s * 0.9, s * 0.95, -s * 0.9);
        ctx.quadraticCurveTo(s * 0.9, s * 0.8, -s * 0.9, s * 0.8);
        ctx.closePath();
        break;
      }
      case 'cyan': {
        const s = r;
        ctx.moveTo(0, -s * 1.05);
        ctx.bezierCurveTo(s * 0.95, -s * 0.15, s * 0.85, s * 0.95, 0, s * 0.95);
        ctx.bezierCurveTo(-s * 0.85, s * 0.95, -s * 0.95, -s * 0.15, 0, -s * 1.05);
        ctx.closePath();
        break;
      }
      case 'pink': {
        const s = r;
        ctx.moveTo(-s * 0.2, 0);
        ctx.lineTo(-s * 1.05, -s * 0.75);
        ctx.quadraticCurveTo(-s * 1.1, s * 0.2, -s * 0.2, 0);
        ctx.moveTo(s * 0.2, 0);
        ctx.lineTo(s * 1.05, -s * 0.75);
        ctx.quadraticCurveTo(s * 1.1, s * 0.2, s * 0.2, 0);
        ctx.moveTo(s * 0.3, 0);
        ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
        break;
      }
      case 'white': {
        const s = r * 1.05;
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.85, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.85, 0);
        ctx.closePath();
        break;
      }
      case 'ink':
      default: {
        roundRect(ctx, -r * 0.95, -r * 0.55, r * 1.9, r * 0.45, r * 0.2);
        // 第二条在 fill 之后单独画
        break;
      }
    }
  };
  if (color === 'pink') {
    path();
    ctx.fill();
    if (outline) ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    if (outline) ctx.stroke();
  } else if (color === 'ink') {
    roundRect(ctx, -r * 0.95, -r * 0.72, r * 1.9, r * 0.52, r * 0.22);
    ctx.fill();
    if (outline) ctx.stroke();
    roundRect(ctx, -r * 0.95, r * 0.12, r * 1.9, r * 0.52, r * 0.22);
    ctx.fill();
    if (outline) ctx.stroke();
  } else {
    path();
    ctx.fill();
    if (outline) ctx.stroke();
  }
  ctx.restore();
}

/** 小圆徽章里放车顶标记（奶油底 + 同色标记） */
function markerBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: ColorId): void {
  ctx.save();
  ellipse(ctx, cx, cy, r, r);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.3);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
  drawMarker(ctx, cx, cy, r * 0.62, color, false);
}

// ----------------------------------------------------------------------------
// 静态方块精灵缓存（棋盘每一格：圆角主面 + 左上高光 + 右下暗部 + 格缝）
// ----------------------------------------------------------------------------

const cellCache = new Map<string, HTMLCanvasElement>();

export interface CellSpriteOpts {
  color: ColorId;
  px: number; // 设备像素边长（整数）
  colorBlind: boolean;
  highlight: boolean;
}

export function cellSprite(opts: CellSpriteOpts): HTMLCanvasElement {
  const px = Math.max(4, Math.round(opts.px));
  const key = `${opts.color}|${px}|${opts.colorBlind ? 1 : 0}|${opts.highlight ? 1 : 0}`;
  const hit = cellCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const spec = COLOR_SPECS[opts.color];
  const s = px;
  const gap = Math.max(0.5, s * 0.035);
  const x = gap;
  const y = gap;
  const w = s - gap * 2;
  const h = s - gap * 2;
  const r = Math.max(1.5, s * 0.2);
  // 主面
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = spec.main;
  ctx.fill();
  ctx.clip();
  // 右下暗部（底 + 右）
  ctx.fillStyle = spec.dark;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(x, y + h - h * 0.17, w, h * 0.17);
  ctx.fillRect(x + w - w * 0.12, y, w * 0.12, h);
  ctx.globalAlpha = 1;
  // 左上高光条
  ctx.fillStyle = spec.light;
  ctx.globalAlpha = 0.9;
  roundRect(ctx, x + w * 0.1, y + h * 0.1, w * 0.44, h * 0.15, h * 0.07);
  ctx.fill();
  if (s >= 16) {
    roundRect(ctx, x + w * 0.63, y + h * 0.11, w * 0.13, h * 0.11, h * 0.05);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 白色方块额外描缝
  if (opts.color === 'white') {
    ctx.strokeStyle = 'rgba(27,27,36,0.22)';
    ctx.lineWidth = Math.max(1, s * 0.045);
    roundRect(ctx, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth, r);
    ctx.stroke();
  }
  if (opts.colorBlind) {
    ctx.globalAlpha = 0.5;
    drawTexture(ctx, x, y, w, h, opts.color);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // 选中可达高亮：白色内描边 + 左上角标记
  if (opts.highlight) {
    ctx.save();
    const lw = Math.max(1.5, s * 0.075);
    roundRect(ctx, x + lw * 0.9, y + lw * 0.9, w - lw * 1.8, h - lw * 1.8, Math.max(1, r - lw * 0.5));
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.restore();
    const mr = Math.max(2.2, s * 0.15);
    ctx.save();
    ellipse(ctx, x + mr * 1.5, y + mr * 1.5, mr * 1.15, mr * 1.15);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.restore();
    drawMarker(ctx, x + mr * 1.5, y + mr * 1.5, mr * 0.72, opts.color, true);
  }
  // 外描边（墨）
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = opts.color === 'ink' ? 'rgba(141,141,168,0.55)' : 'rgba(27,27,36,0.28)';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
  ctx.restore();
  cellCache.set(key, c);
  return c;
}

// ----------------------------------------------------------------------------
// 车辆绘制（俯视糖果小汽车：按车头朝上设计，行驶时由调用方旋转画布）
// ----------------------------------------------------------------------------

export interface CarDrawSpec {
  kind: CarKind;
  colors: [ColorId] | [ColorId, ColorId];
  caps: [number] | [number, number];
  segIndex: 0 | 1;
  remaining: number;
  skin: SkinId;
  colorBlind: boolean;
  alpha?: number;
  scale?: number;
}

/** 俯视车辆基准设计尺寸（按此比例等比居中适配进任意画布矩形） */
const CAR_W = 100;
const CAR_H = 120;
const CAR_FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const CAR_INK = 2.6;

function fitCarBox(w: number, h: number): { s: number; ox: number; oy: number } {
  const s = Math.min(w / CAR_W, h / CAR_H);
  return { s, ox: (w - CAR_W * s) / 2, oy: (h - CAR_H * s) / 2 };
}

function carBodyPath(ctx: CanvasRenderingContext2D): void {
  roundRect(ctx, 3, 2, 94, 116, 28);
}

function drawWheels(ctx: CanvasRenderingContext2D, ink: number): void {
  for (const [x, y] of [[-1, 22], [90, 22], [-1, 76], [90, 76]] as const) {
    roundRect(ctx, x, y, 11, 20, 4.5);
    ctx.fillStyle = '#1E1E2A';
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();
    roundRect(ctx, x + 3.4, y + 4, 2.8, 12, 1.4);
    ctx.fillStyle = '#56557A';
    ctx.fill();
  }
}

function drawMirror(ctx: CanvasRenderingContext2D, ink: number, mx: number, color: ColorId): void {
  ctx.save();
  roundRect(ctx, mx, 54, 10, 7, 3.5);
  ctx.fillStyle = COLOR_SPECS[color].main;
  ctx.fill();
  ctx.lineWidth = ink * 0.7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** 车漆主体：墨描边 + 提亮渐变 + 左上高光 + 右下淡暗边 */
function paintCarBody(ctx: CanvasRenderingContext2D, ink: number, color: ColorId): void {
  const cs = COLOR_SPECS[color];
  ctx.save();
  carBodyPath(ctx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2.0;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.save();
  carBodyPath(ctx);
  const g = ctx.createLinearGradient(0, 2, 0, 118);
  g.addColorStop(0, cs.light);
  g.addColorStop(0.16, cs.main);
  g.addColorStop(0.82, cs.main);
  g.addColorStop(1, cs.dark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  roundRect(ctx, 11, 8, 20, 48, 10);
  ctx.fill();
  roundRect(ctx, 11, 8, 62, 6, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(15,14,30,0.13)';
  roundRect(ctx, 87, 16, 10, 94, 5);
  ctx.fill();
  roundRect(ctx, 16, 108, 68, 9, 4.5);
  ctx.fill();
  ctx.restore();
  // 墨色车加冷灰轮廓光，避免在深色背景上糊成一团
  if (color === 'ink') {
    ctx.save();
    carBodyPath(ctx);
    ctx.strokeStyle = 'rgba(160,160,196,0.78)';
    ctx.lineWidth = ink * 0.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

/** 车窗：蓝灰玻璃 + 两道斜向高光 + 墨描边 */
function drawCarGlass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, ink: number): void {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#8197C2');
  g.addColorStop(0.45, '#43567F');
  g.addColorStop(1, '#28324F');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.16, y);
  ctx.lineTo(x + w * 0.33, y);
  ctx.lineTo(x + w * 0.16, y + h);
  ctx.lineTo(x - 2, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w * 0.45, y);
  ctx.lineTo(x + w * 0.51, y);
  ctx.lineTo(x + w * 0.34, y + h);
  ctx.lineTo(x + w * 0.28, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 车顶剩余人数牌：深色底板 + 当前段配色描边 + 粗体白字 */
function drawCarPlaque(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  text: string,
  border: string,
  ink: number,
): void {
  const x = cx - pw / 2;
  const y = cy - ph / 2;
  ctx.save();
  roundRect(ctx, x, y, pw, ph, ph * 0.34);
  ctx.fillStyle = PLAQUE;
  ctx.fill();
  ctx.lineWidth = ink * 1.05;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.save();
  roundRect(ctx, x, y, pw, ph, ph * 0.34);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + pw * 0.12, y + ph * 0.1, pw * 0.76, ph * 0.24, ph * 0.12);
  ctx.fill();
  ctx.restore();
  ctx.restore();
  const len = text.length;
  const fontSize = len >= 3 ? ph * 0.58 : len === 2 ? ph * 0.74 : ph * 0.86;
  const ty = cy + fontSize * 0.04;
  ctx.save();
  ctx.font = `900 ${fontSize}px ${CAR_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillText(text, cx, ty + 1.2);
  ctx.lineWidth = Math.max(3, fontSize * 0.26);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, cx, ty);
  ctx.fillStyle = '#FFFDF7';
  ctx.fillText(text, cx, ty);
  ctx.restore();
}

function drawHeadlights(ctx: CanvasRenderingContext2D, ink: number): void {
  for (const lx of [21, 79]) {
    ctx.save();
    ellipse(ctx, lx, 13.5, 7.4, 5);
    ctx.fillStyle = '#FFF4B8';
    ctx.fill();
    ctx.lineWidth = ink * 0.75;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ellipse(ctx, lx - 1.6, 12.4, 2.6, 1.6);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.restore();
  }
}

function drawTaillights(ctx: CanvasRenderingContext2D, ink: number): void {
  for (const lx of [21, 79]) {
    ctx.save();
    ellipse(ctx, lx, 110.5, 7.4, 4);
    ctx.fillStyle = '#FF5A5F';
    ctx.fill();
    ctx.lineWidth = ink * 0.75;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ellipse(ctx, lx, 109.9, 3.2, 1.4);
    ctx.fillStyle = 'rgba(255,220,216,0.92)';
    ctx.fill();
    ctx.restore();
  }
}

function drawCarStandard(ctx: CanvasRenderingContext2D, spec: CarDrawSpec): void {
  const ink = CAR_INK;
  const color = spec.colors[0] ?? 'ink';
  drawWheels(ctx, ink);
  drawMirror(ctx, ink, -1.5, color);
  drawMirror(ctx, ink, 91.5, color);
  paintCarBody(ctx, ink, color);

  // 色弱纹理
  if (spec.colorBlind) {
    ctx.save();
    carBodyPath(ctx);
    ctx.clip();
    ctx.globalAlpha = 0.5;
    drawTexture(ctx, 3, 2, 94, 116, color);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 出租车：两侧棋盘格腰线
  if (spec.skin === 'taxi') {
    ctx.save();
    carBodyPath(ctx);
    ctx.clip();
    const sq = 7;
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        if ((row + col) % 2 === 0) continue;
        ctx.fillStyle = 'rgba(255,249,239,0.94)';
        ctx.fillRect(4 + col * sq, 55 + row * sq, sq, sq);
        ctx.fillRect(96 - (col + 1) * sq, 55 + row * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  drawHeadlights(ctx, ink);
  drawTaillights(ctx, ink);

  // 前挡风 + 后窗
  drawCarGlass(ctx, 15, 35, 70, 18, 8, ink * 0.85);
  drawCarGlass(ctx, 19, 94, 62, 12, 6, ink * 0.85);

  // 大巴：车顶多一条天窗带
  if (spec.kind === 'big') {
    ctx.save();
    roundRect(ctx, 16, 56, 68, 4, 2);
    ctx.fillStyle = 'rgba(255,253,247,0.78)';
    ctx.fill();
    ctx.restore();
  }

  // 救护车：车头蓝红警灯 + 后窗红十字
  if (spec.skin === 'ambulance') {
    ctx.save();
    roundRect(ctx, 31, 4, 19, 7, 3.5);
    ctx.fillStyle = '#4F8DFF';
    ctx.fill();
    ctx.lineWidth = ink * 0.65;
    ctx.strokeStyle = INK;
    ctx.stroke();
    roundRect(ctx, 50, 4, 19, 7, 3.5);
    ctx.fillStyle = '#FF5A5F';
    ctx.fill();
    ctx.lineWidth = ink * 0.65;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ellipse(ctx, 50, 100, 6.2, 6.2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink * 0.65;
    ctx.stroke();
    ctx.fillStyle = COLOR_SPECS.red.main;
    ctx.fillRect(47.8, 95.6, 4.4, 8.8);
    ctx.fillRect(46, 97.4, 8, 4.4);
    ctx.restore();
  }

  // 车顶徽章 + 人数牌
  markerBadge(ctx, 50, 22.5, 10.5, color);
  drawCarPlaque(ctx, 50, 74, 66, 32, String(spec.remaining), INK, ink);
}

function drawCarDouble(ctx: CanvasRenderingContext2D, spec: CarDrawSpec): void {
  const ink = CAR_INK;
  const c0 = spec.colors[0] ?? 'cyan';
  const c1 = spec.colors[1] ?? c0;
  const caps = spec.caps;
  drawWheels(ctx, ink);
  drawMirror(ctx, ink, -1.5, c0);
  drawMirror(ctx, ink, 91.5, c1);

  // 整体墨描边
  ctx.save();
  carBodyPath(ctx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2.0;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 左右分色
  for (const [idx, color] of [c0, c1].entries()) {
    const cs = COLOR_SPECS[color];
    ctx.save();
    carBodyPath(ctx);
    ctx.clip();
    ctx.beginPath();
    if (idx === 0) ctx.rect(0, 0, 50, CAR_H);
    else ctx.rect(50, 0, 50, CAR_H);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 2, 0, 118);
    g.addColorStop(0, cs.light);
    g.addColorStop(0.16, cs.main);
    g.addColorStop(0.82, cs.main);
    g.addColorStop(1, cs.dark);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CAR_W, CAR_H);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, idx === 0 ? 11 : 57, 8, 19, 48, 10);
    ctx.fill();
    if (spec.colorBlind) {
      ctx.globalAlpha = 0.5;
      drawTexture(ctx, idx === 0 ? 3 : 50, 2, 47, 116, color);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // 中缝奶油白 + 墨线
  ctx.save();
  carBodyPath(ctx);
  ctx.clip();
  ctx.fillStyle = CREAM;
  ctx.fillRect(45.5, 0, 9, CAR_H);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(45.5, 2);
  ctx.lineTo(45.5, 118);
  ctx.moveTo(54.5, 2);
  ctx.lineTo(54.5, 118);
  ctx.stroke();
  ctx.restore();

  drawHeadlights(ctx, ink);
  drawTaillights(ctx, ink);
  drawCarGlass(ctx, 15, 35, 70, 18, 8, ink * 0.85);

  // 双段容量小牌
  for (let i = 0; i < 2; i += 1) {
    const cx = 50 + (i === 0 ? -15.5 : 15.5);
    const color = i === 0 ? c0 : c1;
    const done = i < spec.segIndex;
    const active = i === spec.segIndex;
    ctx.save();
    ctx.globalAlpha = done ? 0.55 : 1;
    roundRect(ctx, cx - 12.5, 93.5, 25, 13.5, 6.5);
    ctx.fillStyle = COLOR_SPECS[color].main;
    ctx.fill();
    ctx.lineWidth = active ? 2.8 : 1.9;
    ctx.strokeStyle = active ? '#FFFFFF' : INK;
    ctx.stroke();
    const label = done ? '✓' : String(caps[i] ?? 0);
    ctx.font = `900 10.5px ${CAR_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = INK;
    ctx.strokeText(label, cx, 100.8);
    ctx.fillStyle = '#FFFDF7';
    ctx.fillText(label, cx, 100.8);
    ctx.restore();
  }

  // 双徽章 + 人数牌
  markerBadge(ctx, 27, 22.5, 9.2, c0);
  markerBadge(ctx, 73, 22.5, 9.2, c1);
  const activeColor = COLOR_SPECS[spec.segIndex === 0 ? c0 : c1].main;
  drawCarPlaque(ctx, 50, 74, 64, 31, String(spec.remaining), activeColor, ink);
}

/** 按给定矩形画一辆车（用于队列卡、车位、画廊预览、行驶动画） */
export function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spec: CarDrawSpec): void {
  ctx.save();
  ctx.translate(x, y);
  if (spec.alpha !== undefined) ctx.globalAlpha = spec.alpha;
  if (spec.scale !== undefined && spec.scale !== 1) {
    ctx.translate(w / 2, h / 2);
    ctx.scale(spec.scale, spec.scale);
    ctx.translate(-w / 2, -h / 2);
  }
  const { s, ox, oy } = fitCarBox(w, h);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  if (spec.kind === 'double') drawCarDouble(ctx, spec);
  else drawCarStandard(ctx, spec);
  ctx.restore();
  ctx.restore();
}

/** 把一辆车画进独立 canvas（按 client 尺寸 × dpr） */
export function paintCarCanvas(
  canvas: HTMLCanvasElement,
  cssW: number,
  cssH: number,
  spec: CarDrawSpec,
  dpr = Math.min(window.devicePixelRatio || 1, 2),
): void {
  const pw = Math.max(1, Math.round(cssW * dpr));
  const ph = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCar(ctx, 0, 0, cssW, cssH, spec);
}

// ----------------------------------------------------------------------------
// 行走小人（豆豆眼 + 连帽衫 + 4 帧摆腿）
// ----------------------------------------------------------------------------

export interface WalkerDrawOpts {
  size: number; // 单格 CSS px
  color: ColorId;
  phase: number; // 0..1
  colorBlind: boolean;
  alpha?: number;
}

export function drawWalker(ctx: CanvasRenderingContext2D, cx: number, footY: number, opts: WalkerDrawOpts): void {
  const s = opts.size;
  const color = opts.color;
  const spec = COLOR_SPECS[color];
  const bob = Math.abs(Math.sin(opts.phase * Math.PI * 2)) * s * 0.06;
  const legSwing = Math.sin(opts.phase * Math.PI * 2) * s * 0.14;
  const ink = Math.max(1.2, s * 0.075);
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

  // 脚底影子
  ctx.fillStyle = 'rgba(27,27,36,0.25)';
  ellipse(ctx, cx, footY, s * 0.27, s * 0.08);
  ctx.fill();

  const bodyW = s * 0.56;
  const bodyH = s * 0.5;
  const bodyX = cx - bodyW / 2;
  const bodyY = footY - s * 0.12 - bodyH - bob * 0.6;

  // 腿
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, s * 0.1);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * s * 0.13, footY - s * 0.18 - bob * 0.6);
    ctx.lineTo(cx + side * s * 0.13 + side * legSwing * 0.5, footY - s * 0.02 - Math.max(0, side * legSwing));
    ctx.stroke();
  }

  // 连帽衫身体
  ctx.save();
  roundRect(ctx, bodyX, bodyY, bodyW, bodyH, s * 0.17);
  ctx.fillStyle = spec.main;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = spec.light;
  ctx.globalAlpha = 0.85;
  roundRect(ctx, bodyX + bodyW * 0.1, bodyY + bodyH * 0.12, bodyW * 0.42, bodyH * 0.16, bodyH * 0.08);
  ctx.fill();
  ctx.restore();

  // 胸口标记
  if (opts.colorBlind) {
    drawMarker(ctx, cx, bodyY + bodyH * 0.62, s * 0.11, color, true);
  }

  // 头
  const headR = s * 0.25;
  const headCy = bodyY - headR * 0.65 - bob * 0.4;
  ctx.save();
  ellipse(ctx, cx, headCy, headR, headR);
  ctx.fillStyle = '#FFE4C8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2;
  ctx.stroke();
  ctx.restore();
  // 兜帽边（顶部同色弧）
  ctx.save();
  ellipse(ctx, cx, headCy, headR, headR);
  ctx.clip();
  ctx.fillStyle = spec.main;
  ctx.fillRect(cx - headR, headCy - headR, headR * 2, headR * 0.55);
  ctx.fillStyle = spec.light;
  ctx.fillRect(cx - headR * 0.7, headCy - headR, headR * 0.5, headR * 0.22);
  ctx.restore();
  // 豆豆眼
  ctx.fillStyle = INK;
  const eyeR = Math.max(1, s * 0.045);
  ellipse(ctx, cx - headR * 0.36, headCy + headR * 0.12, eyeR, eyeR * 1.3);
  ctx.fill();
  ellipse(ctx, cx + headR * 0.36, headCy + headR * 0.12, eyeR, eyeR * 1.3);
  ctx.fill();
  ctx.restore();
}

/** 色弱辅助 / 图鉴用：画一幅静态像素画（按最多 cols×rows 居中适配） */
export function drawPicture(
  canvas: HTMLCanvasElement,
  board: readonly (readonly (ColorId | null)[])[],
  cssW: number,
  cssH: number,
  opts: { colorBlind?: boolean; dim?: boolean } = {},
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.max(1, Math.round(cssW * dpr));
  const ph = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const h = board.length;
  const w = board[0]?.length ?? 0;
  if (!w || !h) return;
  const cs = Math.min(cssW / w, cssH / h);
  const ox = (cssW - w * cs) / 2;
  const oy = (cssH - h * cs) / 2;
  const px = Math.max(2, Math.round(cs * dpr));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const color = board[y][x];
      if (!color) continue;
      const sprite = cellSprite({ color, px, colorBlind: Boolean(opts.colorBlind), highlight: false });
      ctx.drawImage(sprite, ox + x * cs, oy + y * cs, cs, cs);
    }
  }
  if (opts.dim) {
    ctx.save();
    ctx.fillStyle = 'rgba(40,38,60,0.45)';
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.restore();
  }
}

/** 图案剪影（未解锁图鉴）：只用单色剪影 */
export function drawSilhouette(canvas: HTMLCanvasElement, board: readonly (readonly (ColorId | null)[])[], cssW: number, cssH: number): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.max(1, Math.round(cssW * dpr));
  const ph = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const h = board.length;
  const w = board[0]?.length ?? 0;
  if (!w || !h) return;
  const cs = Math.min(cssW / w, cssH / h);
  const ox = (cssW - w * cs) / 2;
  const oy = (cssH - h * cs) / 2;
  ctx.fillStyle = 'rgba(74,72,104,0.42)';
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!board[y][x]) continue;
      roundRect(ctx, ox + x * cs + cs * 0.06, oy + y * cs + cs * 0.06, cs * 0.88, cs * 0.88, cs * 0.2);
      ctx.fill();
    }
  }
}

export function colorList(): readonly ColorId[] {
  return COLOR_IDS;
}
