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
  /** 底板下沿相对棋盘底边的留白（默认与其它三边相同的 pad；给底部入口编号标签留出条带时传更大值） */
  platePadBottom?: number;
  glow?: string | null;
}

/** 画棋盘（含主题底板与图案外轮廓光）。ctx 坐标系为 CSS px（已应用 dpr 变换）。 */
export function drawBoard(ctx: CanvasRenderingContext2D, opts: BoardDrawOpts): void {
  const { board, rect, cell, dpr } = opts;
  ctx.save();
  if (opts.plate) {
    const pad = Math.max(6, cell * 0.5);
    const padB = Math.max(pad, opts.platePadBottom ?? pad);
    roundRect(ctx, rect.x - pad, rect.y - pad, rect.w + pad * 2, rect.h + pad + padB, Math.min(28, cell * 1.8));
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
    const padB = Math.max(pad, (opts.platePadBottom ?? 0) - 2);
    roundRect(ctx, rect.x - pad, rect.y - pad, rect.w + pad * 2, rect.h + pad + padB, Math.min(20, cell * 1.4));
    ctx.strokeStyle = opts.glow;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}
