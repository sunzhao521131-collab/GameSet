import { cellSprite, roundRect } from './atlas';
import type { ColorId } from '../core/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardDrawOpts {
  board: readonly (readonly (ColorId | null)[])[];
  rect: Rect;
  cell: number;
  dpr: number;
  highlighted?: ReadonlySet<string>;
  colorBlind: boolean;
  plate?: string | null;
  glow?: string | null;
}

/** 画棋盘（含主题底板与图案外轮廓光）。ctx 坐标系为 CSS px（已应用 dpr 变换）。 */
export function drawBoard(ctx: CanvasRenderingContext2D, opts: BoardDrawOpts): void {
  const { board, rect, cell, dpr } = opts;
  ctx.save();
  if (opts.plate) {
    const pad = Math.max(6, cell * 0.5);
    roundRect(ctx, rect.x - pad, rect.y - pad, rect.w + pad * 2, rect.h + pad * 2, Math.min(28, cell * 1.8));
    ctx.fillStyle = opts.plate;
    ctx.fill();
  }
  const px = Math.max(4, Math.round(cell * dpr));
  for (let y = 0; y < board.length; y += 1) {
    const row = board[y];
    for (let x = 0; x < row.length; x += 1) {
      const color = row[x];
      if (!color) continue;
      const sprite = cellSprite({
        color,
        px,
        colorBlind: opts.colorBlind,
        highlight: Boolean(opts.highlighted?.has(`${x},${y}`)),
      });
      ctx.drawImage(sprite, rect.x + x * cell, rect.y + y * cell, cell, cell);
    }
  }
  if (opts.glow) {
    // 霓虹主题：图案外围 2px 轮廓光（只在棋盘外沿）
    const pad = Math.max(4, cell * 0.35);
    roundRect(ctx, rect.x - pad, rect.y - pad, rect.w + pad * 2, rect.h + pad * 2, Math.min(20, cell * 1.4));
    ctx.strokeStyle = opts.glow;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** 选中车辆时：在棋盘底边显示入口圆点（同色 + 白色内圈 + 墨描边） */
export function drawEntryDots(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  cell: number,
  gateCols: readonly number[],
  color: ColorId,
  mainColor: string,
  alpha = 1,
): void {
  for (const c of gateCols) {
    const cx = rect.x + (c + 0.5) * cell;
    const cy = rect.y + rect.h - cell * 0.08;
    const r = Math.max(4, cell * 0.26);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 1.6, 0, Math.PI * 2);
    ctx.fillStyle = '#1B1B24';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF7';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = mainColor;
    ctx.fill();
    ctx.restore();
  }
  void color;
}
