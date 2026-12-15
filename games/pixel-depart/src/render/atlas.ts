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
// 车辆绘制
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

function paintBodyPath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 底盘
  roundRect(ctx, w * 0.06, h * 0.40, w * 0.88, h * 0.40, w * 0.12);
  // 车顶（略窄，叠在底盘上方）
  roundRect(ctx, w * 0.18, h * 0.11, w * 0.64, h * 0.50, w * 0.13);
}

function fillPart(ctx: CanvasRenderingContext2D, w: number, h: number, color: ColorId, ink: number): void {
  const spec = COLOR_SPECS[color];
  // 先整块墨描边，再填主面（描边被填充盖住一半，形成外轮廓）
  ctx.save();
  paintBodyPath(ctx, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2.1;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.save();
  paintBodyPath(ctx, w, h);
  ctx.fillStyle = spec.main;
  ctx.fill();
  ctx.clip();
  // 顶部高光带
  ctx.fillStyle = spec.light;
  ctx.globalAlpha = 0.9;
  roundRect(ctx, w * 0.24, h * 0.14, w * 0.52, h * 0.07, h * 0.035);
  ctx.fill();
  roundRect(ctx, w * 0.10, h * 0.43, w * 0.7, h * 0.055, h * 0.03);
  ctx.fill();
  // 底部暗部
  ctx.fillStyle = spec.dark;
  ctx.globalAlpha = 0.75;
  roundRect(ctx, 0, h * 0.72, w, h * 0.12, h * 0.04);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawCarStandard(ctx: CanvasRenderingContext2D, w: number, h: number, spec: CarDrawSpec, color: ColorId): void {
  const ink = Math.max(1.2, w * 0.036);
  const actualKind = spec.kind;
  // 车窗/前脸
  const isBig = actualKind === 'big';

  // 轮胎
  const wheelW = w * 0.15;
  const wheelH = h * 0.16;
  for (const wx of [w * 0.12, w * 0.73]) {
    ctx.save();
    roundRect(ctx, wx, h * 0.70, wheelW, wheelH, wheelW * 0.4);
    ctx.fillStyle = '#1B1B24';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.stroke();
    ctx.fillStyle = '#5A5878';
    ellipse(ctx, wx + wheelW * 0.5, h * 0.70 + wheelH * 0.5, wheelW * 0.22, wheelW * 0.22);
    ctx.fill();
    ctx.restore();
  }
  // 车底投影
  ctx.save();
  ctx.fillStyle = 'rgba(27,27,36,0.28)';
  ellipse(ctx, w * 0.5, h * 0.87, w * 0.4, h * 0.06);
  ctx.fill();
  ctx.restore();

  fillPart(ctx, w, h, color, ink);

  // 墨色车加冷灰轮廓光
  if (color === 'ink') {
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.strokeStyle = 'rgba(141,141,168,0.75)';
    ctx.lineWidth = ink * 1.1;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    ctx.fillStyle = '#4A4A5E';
    roundRect(ctx, w * 0.24, h * 0.15, w * 0.52, h * 0.065, h * 0.03);
    ctx.fill();
    ctx.restore();
  }

  // 色弱纹理
  if (spec.colorBlind) {
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    drawTexture(ctx, w * 0.05, h * 0.08, w * 0.9, h * 0.74, color);
    ctx.restore();
  }

  // 大巴腰线与车窗带
  if (isBig) {
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    ctx.fillStyle = CREAM;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(w * 0.06, h * 0.52, w * 0.88, h * 0.045);
    for (let i = 0; i < 3; i += 1) {
      roundRect(ctx, w * (0.17 + i * 0.23), h * 0.585, w * 0.17, h * 0.085, h * 0.03);
      ctx.fillStyle = 'rgba(255,253,247,0.78)';
      ctx.fill();
    }
    ctx.restore();
  }

  // 车灯
  for (const lx of [w * 0.2, w * 0.8]) {
    ctx.save();
    ellipse(ctx, lx, h * 0.74, w * 0.055, w * 0.055);
    ctx.fillStyle = '#FFE79A';
    ctx.fill();
    ctx.lineWidth = ink * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }

  // 皮肤装饰
  if (spec.skin === 'taxi') {
    // 腰线棋盘格
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    const cellW = w * 0.07;
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < 14; i += 1) {
        if ((i + row) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,249,239,0.85)';
          ctx.fillRect(w * 0.06 + i * cellW, h * 0.66 + row * h * 0.035, cellW, h * 0.035);
        }
      }
    }
    // 奶油护条
    ctx.fillStyle = CREAM;
    roundRect(ctx, w * 0.05, h * 0.775, w * 0.9, h * 0.045, h * 0.02);
    ctx.fill();
    ctx.restore();
    // 车顶小灯箱
    ctx.save();
    roundRect(ctx, w * 0.38, h * 0.045, w * 0.24, h * 0.085, h * 0.03);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = '#FF9838';
    roundRect(ctx, w * 0.42, h * 0.068, w * 0.045, h * 0.038, 2);
    ctx.fill();
    roundRect(ctx, w * 0.535, h * 0.068, w * 0.045, h * 0.038, 2);
    ctx.fill();
    ctx.restore();
  } else if (spec.skin === 'ambulance') {
    // 车顶灰蓝警灯
    ctx.save();
    roundRect(ctx, w * 0.35, h * 0.045, w * 0.3, h * 0.08, h * 0.035);
    ctx.fillStyle = '#6D8DB8';
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    roundRect(ctx, w * 0.39, h * 0.06, w * 0.09, h * 0.025, 2);
    ctx.fill();
    ctx.restore();
    // 加厚奶油保险杠
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    ctx.fillStyle = CREAM;
    roundRect(ctx, w * 0.05, h * 0.755, w * 0.9, h * 0.06, h * 0.025);
    ctx.fill();
    // 车侧小十字标
    ellipse(ctx, w * 0.2, h * 0.61, w * 0.065, w * 0.065);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink * 0.8;
    ctx.stroke();
    ctx.fillStyle = COLOR_SPECS.red.main;
    ctx.fillRect(w * 0.188, h * 0.585, w * 0.024, h * 0.095);
    ctx.fillRect(w * 0.16, h * 0.622, w * 0.08, h * 0.03);
    ctx.restore();
  }

  // 车顶标记（顶部中央）
  const badgeR = Math.max(w * 0.085, 6);
  const badgeY = Math.max(h * 0.155, badgeR + 1);
  markerBadge(ctx, w * (isBig ? 0.3 : 0.5), badgeY, badgeR, color);

  // 挡风玻璃数字底板
  const pw = w * (isBig ? 0.42 : 0.46);
  const ph = h * 0.27;
  const px = w * (isBig ? 0.5 : 0.5) - pw / 2;
  const py = h * 0.24;
  ctx.save();
  roundRect(ctx, px, py, pw, ph, Math.min(ph * 0.28, w * 0.08));
  ctx.fillStyle = PLAQUE;
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, px + pw * 0.08, py + ph * 0.1, pw * 0.84, ph * 0.24, ph * 0.1);
  ctx.fill();
  ctx.restore();

  // 数字（白字 + 墨描边 + 下阴影）
  const text = String(spec.remaining);
  const baseFont = Math.max(10, Math.min(w * 0.34, h * 0.22));
  const fontSize = text.length >= 2 ? baseFont * 0.9 : baseFont;
  ctx.save();
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const cx = px + pw / 2;
  const cy = py + ph / 2 + fontSize * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(text, cx, cy + Math.max(1.5, fontSize * 0.08));
  ctx.lineWidth = Math.max(2.4, fontSize * 0.22);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = '#FFFDF7';
  ctx.fillText(text, cx, cy);
  ctx.restore();
}

function drawCarDouble(ctx: CanvasRenderingContext2D, w: number, h: number, spec: CarDrawSpec): void {
  const ink = Math.max(1.2, w * 0.036);
  const c0 = spec.colors[0] ?? 'cyan';
  const c1 = spec.colors[1] ?? c0;
  const cap0 = spec.caps[0] ?? 0;
  const cap1 = spec.caps[1] ?? 0;

  // 轮胎 + 投影
  const wheelW = w * 0.15;
  const wheelH = h * 0.16;
  for (const wx of [w * 0.12, w * 0.73]) {
    ctx.save();
    roundRect(ctx, wx, h * 0.70, wheelW, wheelH, wheelW * 0.4);
    ctx.fillStyle = '#1B1B24';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = 'rgba(27,27,36,0.28)';
  ellipse(ctx, w * 0.5, h * 0.87, w * 0.4, h * 0.06);
  ctx.fill();
  ctx.restore();

  // 整体墨轮廓
  ctx.save();
  paintBodyPath(ctx, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2.1;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 左右分色
  for (const [idx, color] of [c0, c1].entries()) {
    ctx.save();
    if (idx === 0) {
      ctx.beginPath();
      ctx.rect(0, 0, w * 0.5, h);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(w * 0.5, 0, w * 0.5, h);
      ctx.clip();
    }
    paintBodyPath(ctx, w, h);
    ctx.fillStyle = COLOR_SPECS[color].main;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = COLOR_SPECS[color].light;
    ctx.globalAlpha = 0.9;
    roundRect(ctx, w * 0.22, h * 0.14, w * 0.56, h * 0.065, h * 0.03);
    ctx.fill();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = COLOR_SPECS[color].dark;
    roundRect(ctx, 0, h * 0.73, w, h * 0.11, h * 0.04);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (spec.colorBlind) {
      ctx.globalAlpha = 0.5;
      drawTexture(ctx, 0, h * 0.08, w, h * 0.74, color);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // 中缝奶油白 + 墨线
  ctx.save();
  paintBodyPath(ctx, w, h);
  ctx.clip();
  ctx.fillStyle = CREAM;
  ctx.fillRect(w * 0.5 - w * 0.035, 0, w * 0.07, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, ink * 0.75);
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - w * 0.04, 0);
  ctx.lineTo(w * 0.5 - w * 0.04, h);
  ctx.moveTo(w * 0.5 + w * 0.04, 0);
  ctx.lineTo(w * 0.5 + w * 0.04, h);
  ctx.stroke();
  ctx.restore();

  // 两枚车顶标记
  const badgeR = Math.max(w * 0.08, 5.5);
  const badgeY = Math.max(h * 0.155, badgeR + 1);
  markerBadge(ctx, w * 0.27, badgeY, badgeR, c0);
  markerBadge(ctx, w * 0.73, badgeY, badgeR, c1);

  // 双芯片（显示两段容量；当前段白圈高亮，已完成打勾）
  const chipW = w * 0.27;
  const chipH = h * 0.15;
  for (let i = 0; i < 2; i += 1) {
    const cx0 = w * 0.5 + (i === 0 ? -1 : 1) * (chipW * 0.5 + w * 0.025);
    const color = i === 0 ? c0 : c1;
    const done = i < spec.segIndex;
    const active = i === spec.segIndex;
    ctx.save();
    ctx.globalAlpha = done ? 0.45 : 1;
    roundRect(ctx, cx0 - chipW / 2, h * 0.655, chipW, chipH, chipH / 2);
    ctx.fillStyle = COLOR_SPECS[color].main;
    ctx.fill();
    ctx.lineWidth = active ? Math.max(1.8, ink * 1.2) : ink * 0.8;
    ctx.strokeStyle = active ? '#FFFFFF' : INK;
    ctx.stroke();
    ctx.fillStyle = '#FFFDF7';
    ctx.font = `800 ${Math.max(8, chipH * 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1.5, chipH * 0.14);
    ctx.strokeStyle = INK;
    const label = done ? '✓' : String(i === 0 ? cap0 : cap1);
    ctx.strokeText(label, cx0, h * 0.655 + chipH * 0.54);
    ctx.fillText(label, cx0, h * 0.655 + chipH * 0.54);
    ctx.restore();
  }

  // 数字底板
  const pw = w * 0.46;
  const ph = h * 0.25;
  const px = w * 0.5 - pw / 2;
  const py = h * 0.265;
  ctx.save();
  roundRect(ctx, px, py, pw, ph, Math.min(ph * 0.28, w * 0.08));
  ctx.fillStyle = PLAQUE;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, ink * 1.1);
  ctx.strokeStyle = COLOR_SPECS[spec.segIndex === 0 ? c0 : c1].main;
  ctx.stroke();
  ctx.restore();

  const text = String(spec.remaining);
  const baseFont = Math.max(10, Math.min(w * 0.32, h * 0.2));
  const fontSize = text.length >= 2 ? baseFont * 0.9 : baseFont;
  ctx.save();
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const cx = px + pw / 2;
  const cy = py + ph / 2 + fontSize * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(text, cx, cy + Math.max(1.5, fontSize * 0.08));
  ctx.lineWidth = Math.max(2.4, fontSize * 0.22);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = '#FFFDF7';
  ctx.fillText(text, cx, cy);
  ctx.restore();

  // 皮肤装饰
  if (spec.skin === 'taxi' || spec.skin === 'ambulance') {
    ctx.save();
    paintBodyPath(ctx, w, h);
    ctx.clip();
    ctx.fillStyle = CREAM;
    roundRect(ctx, w * 0.05, h * 0.775, w * 0.9, h * 0.045, h * 0.02);
    ctx.fill();
    ctx.restore();
  }
}

/** 按给定矩形画一辆车（用于队列卡、车位、拖拽幽灵、飞车） */
export function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spec: CarDrawSpec): void {
  ctx.save();
  ctx.translate(x, y);
  if (spec.alpha !== undefined) ctx.globalAlpha = spec.alpha;
  if (spec.scale !== undefined && spec.scale !== 1) {
    ctx.translate(w / 2, h / 2);
    ctx.scale(spec.scale, spec.scale);
    ctx.translate(-w / 2, -h / 2);
  }
  if (spec.kind === 'double') drawCarDouble(ctx, w, h, spec);
  else drawCarStandard(ctx, w, h, spec, spec.colors[0]);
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
