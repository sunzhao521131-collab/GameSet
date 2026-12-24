/**
 * Canvas 2D 绘制：青绿山水背景 + 玉环棋盘。
 * 不依赖 DOM 之外的东西，所有函数只接收 CanvasRenderingContext2D。
 */
import type { Prepared } from './engine';

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

export interface JadePalette {
  readonly main: string;
  readonly light: string;
  readonly dark: string;
  readonly glow: string;
  readonly particle: string;
}

export const JADE: JadePalette[] = [
  { main: '#a66ff0', light: '#eadcff', dark: '#6c3fc0', glow: '#c29cff', particle: '#b98af5' }, // 紫玉 0
  { main: '#49c7b6', light: '#d2f8f0', dark: '#218f86', glow: '#86e3d5', particle: '#6fd8ca' }, // 青玉 1
  { main: '#43bd68', light: '#d0f5d2', dark: '#1c874c', glow: '#83dba0', particle: '#6fd08c' }, // 翠玉 2
  { main: '#a9da50', light: '#f1fbc9', dark: '#6a9828', glow: '#cdeb7d', particle: '#c5e86e' }, // 黄玉 3
  { main: '#f26ba9', light: '#ffd5e9', dark: '#c03373', glow: '#ffa3cb', particle: '#ff8fbf' }, // 粉玉 4
  { main: '#48b9ef', light: '#d0f1ff', dark: '#1c7bb8', glow: '#8bd8f8', particle: '#7fd3f7' }, // 蓝玉 5
  { main: '#f26166', light: '#ffd3cf', dark: '#b32d3e', glow: '#ff9d96', particle: '#ff8b84' }, // 主环 6
  { main: '#ecd23f', light: '#fff6c4', dark: '#ad8d1b', glow: '#ffe47a', particle: '#ffe06e' }, // 明黄 7
  { main: '#ee9245', light: '#ffe0bf', dark: '#ad5a17', glow: '#ffc27a', particle: '#ffb968' }, // 橙玉 8
  { main: '#4c75e8', light: '#d6e2ff', dark: '#2745a0', glow: '#90adff', particle: '#94adff' }, // 靛蓝 9
];

const MODERN_JADE: JadePalette[] = [
  { main: '#b16fea', light: '#f2e3ff', dark: '#6f3ec4', glow: '#c9a4ff', particle: '#bd90f4' }, // 紫玉 0
  { main: '#50ceb6', light: '#d8fbf3', dark: '#23988d', glow: '#8fe8db', particle: '#79dfd2' }, // 青玉 1
  { main: '#45c96a', light: '#d5f8d6', dark: '#1c8f52', glow: '#8fe2aa', particle: '#79d894' }, // 翠玉 2
  { main: '#9cd94d', light: '#eefbc8', dark: '#679829', glow: '#c7ee7a', particle: '#c1e86c' }, // 黄绿 3
  { main: '#f26ba9', light: '#ffd5e9', dark: '#c03373', glow: '#ffa3cb', particle: '#ff8fbf' }, // 粉玉 4
  { main: '#45c1f0', light: '#d4f3ff', dark: '#1a7fc0', glow: '#8ddcfa', particle: '#82d6f7' }, // 蓝玉 5
  { main: '#f26166', light: '#ffd3cf', dark: '#b32d3e', glow: '#ff9d96', particle: '#ff8b84' }, // 主环 6
  { main: '#ecd23f', light: '#fff6c4', dark: '#ad8d1b', glow: '#ffe47a', particle: '#ffe06e' }, // 明黄 7
  { main: '#ee9245', light: '#ffe0bf', dark: '#ad5a17', glow: '#ffc27a', particle: '#ffb968' }, // 橙玉 8
  { main: '#4c75e8', light: '#d6e2ff', dark: '#2745a0', glow: '#90adff', particle: '#94adff' }, // 靛蓝 9
];

export const PIN_COLORS: ReadonlyArray<{ main: string; light: string; dark: string }> = [
  { main: '#a071ea', light: '#dcc6ff', dark: '#6d45b6' },
  { main: '#3fb77a', light: '#bdf2d3', dark: '#1f7c54' },
  { main: '#eab24b', light: '#ffedbd', dark: '#a56f1e' },
  { main: '#ef73a8', light: '#ffd3e4', dark: '#b13e75' },
  { main: '#e8535a', light: '#ffd0d0', dark: '#a32c36' }, // 红杆 / 红 T 钉
  { main: '#4c9fe8', light: '#cfe8ff', dark: '#2266a8' }, // 蓝杆
  { main: '#f08a3c', light: '#ffe0c2', dark: '#ad5519' }, // 橙杆
  { main: '#a6d94c', light: '#eaf9c0', dark: '#6d9a28' }, // 青绿杆件 7
];

const DIR_VEC = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const p = 1 - clamp(t, 0, 1);
  return 1 - p * p * p;
}

/** 平滑淡出：t=0 时为 1，t=1 时为 0，两端导数为 0（环与锁统一用它做渐隐消除） */
export function smoothFade(t: number): number {
  const p = clamp(t, 0, 1);
  return 1 - p * p * (3 - 2 * p);
}

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return function rng(): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/* 山水背景                                                             */
/* ------------------------------------------------------------------ */

function drawWillow(ctx: Ctx, W: number, H: number, rng: Rng, side: number): void {
  // side: -1 左上，1 右上
  const originX = side < 0 ? W * 0.02 : W * 0.98;
  ctx.save();
  ctx.lineCap = 'round';
  for (let b = 0; b < 3; b += 1) {
    const reach = W * (0.2 + rng() * 0.12);
    const drop = H * (0.2 + rng() * 0.14);
    const endX = originX - side * reach;
    const endY = H * 0.02 + drop;
    ctx.strokeStyle = 'rgba(62, 102, 78, 0.42)';
    ctx.lineWidth = 2.4 - b * 0.4;
    ctx.beginPath();
    ctx.moveTo(originX, -10 + b * 12);
    ctx.quadraticCurveTo(originX - side * reach * 0.45, H * 0.02 + b * 10 + drop * 0.25, endX, endY);
    ctx.stroke();
    // 垂柳丝
    for (let s = 0; s < 4; s += 1) {
      const t = 0.28 + s * 0.2;
      const sx = lerp(originX, endX, t) + side * -6;
      const sy = lerp(H * 0.02 + b * 10, endY, t * 0.8);
      const len = H * (0.07 + rng() * 0.1);
      const sway = (rng() - 0.5) * 18;
      ctx.strokeStyle = 'rgba(72, 118, 86, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + sway * 0.4, sy + len * 0.5, sx + sway, sy + len);
      ctx.stroke();
      // 柳叶
      for (let l = 0; l < 5; l += 1) {
        const lt = 0.15 + l * 0.18;
        const lx = sx + sway * lt * lt;
        const ly = sy + len * lt;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((l % 2 === 0 ? 1 : -1) * 0.5 + side * 0.1);
        ctx.fillStyle = `rgba(86, 138, 92, ${0.22 + rng() * 0.16})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawBlossoms(ctx: Ctx, W: number, H: number, rng: Rng): void {
  const bx = W * 0.88;
  const by = H * 0.035;
  // 枝干
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 74, 62, 0.5)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W + 10, by + H * 0.02);
  ctx.quadraticCurveTo(bx + W * 0.07, by + 20, bx - W * 0.08, by + H * 0.075);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(bx + W * 0.03, by + H * 0.025);
  ctx.quadraticCurveTo(bx - W * 0.02, by + 8, bx - W * 0.05, by + H * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx + W * 0.02, by + H * 0.035);
  ctx.quadraticCurveTo(bx + W * 0.04, by + H * 0.085, bx + W * 0.01, by + H * 0.12);
  ctx.stroke();
  // 花团
  const clusters: ReadonlyArray<readonly [number, number, number]> = [
    [bx - W * 0.07, by + H * 0.065, 13],
    [bx - W * 0.015, by + H * 0.035, 11],
    [bx + W * 0.03, by + H * 0.085, 12],
    [bx + W * 0.005, by + H * 0.115, 8],
    [bx + W * 0.085, by + H * 0.055, 9],
  ];
  clusters.forEach((c) => {
    for (let i = 0; i < c[2]; i += 1) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 17;
      const x = c[0] + Math.cos(a) * d;
      const y = c[1] + Math.sin(a) * d * 0.8;
      const r = 3 + rng() * 3.4;
      ctx.fillStyle = `rgba(${235 + Math.floor(rng() * 15)}, ${150 + Math.floor(rng() * 45)}, ${175 + Math.floor(rng() * 30)}, ${0.32 + rng() * 0.3})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 226, 0.55)';
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.restore();
}

function drawLotus(ctx: Ctx, x: number, y: number, size: number, rng: Rng, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rng() - 0.5) * 0.9);
  const grad = ctx.createRadialGradient(-size * 0.25, -size * 0.3, size * 0.1, 0, 0, size);
  grad.addColorStop(0, `rgba(126, 179, 143, ${alpha})`);
  grad.addColorStop(1, `rgba(74, 134, 106, ${alpha})`);
  ctx.fillStyle = grad;
  // 带缺口的荷叶
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, size, 0.3, Math.PI * 2 - 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = `rgba(228, 245, 226, ${alpha * 0.8})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i += 1) {
    const a = 0.45 + (i / 8) * (Math.PI * 1.8);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * size * 0.12, Math.sin(a) * size * 0.12);
    ctx.quadraticCurveTo(Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.45, Math.cos(a) * size * 0.9, Math.sin(a) * size * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(86, 148, 110, ${alpha * 0.9})`;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLotusFlower(ctx: Ctx, x: number, y: number, size: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  for (let layer = 0; layer < 2; layer += 1) {
    const n = layer === 0 ? 7 : 5;
    const len = size * (layer === 0 ? 1 : 0.72);
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.4 + (layer ? 0.1 : 0);
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      const grad = ctx.createLinearGradient(0, 0, 0, -len);
      grad.addColorStop(0, `rgba(255, 248, 242, ${alpha})`);
      grad.addColorStop(0.55, `rgba(250, 202, 216, ${alpha})`);
      grad.addColorStop(1, `rgba(238, 138, 172, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-size * 0.24, -len * 0.35, -size * 0.2, -len * 0.8, 0, -len);
      ctx.bezierCurveTo(size * 0.2, -len * 0.8, size * 0.24, -len * 0.35, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = `rgba(246, 205, 108, ${alpha})`;
  ctx.beginPath();
  ctx.arc(0, -size * 0.16, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPavilion(ctx: Ctx, x: number, y: number, s: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  // 水墨远亭
  ctx.fillStyle = '#496d66';
  // 屋顶
  ctx.beginPath();
  ctx.moveTo(-s * 1.05, -s * 0.05);
  ctx.quadraticCurveTo(-s * 0.55, -s * 0.2, 0, -s * 0.95);
  ctx.quadraticCurveTo(s * 0.55, -s * 0.2, s * 1.05, -s * 0.05);
  ctx.quadraticCurveTo(s * 0.62, -s * 0.08, s * 0.46, -s * 0.02);
  ctx.lineTo(-s * 0.46, -s * 0.02);
  ctx.quadraticCurveTo(-s * 0.62, -s * 0.08, -s * 1.05, -s * 0.05);
  ctx.closePath();
  ctx.fill();
  // 顶
  ctx.beginPath();
  ctx.arc(0, -s * 0.98, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // 柱子
  ctx.fillRect(-s * 0.42, 0, s * 0.08, s * 0.72);
  ctx.fillRect(s * 0.34, 0, s * 0.08, s * 0.72);
  ctx.fillRect(-s * 0.04, 0, s * 0.07, s * 0.72);
  // 栏杆
  ctx.fillRect(-s * 0.5, s * 0.42, s * 1.0, s * 0.05);
  ctx.fillRect(-s * 0.56, s * 0.7, s * 1.12, s * 0.08);
  ctx.restore();
}

export function drawScenery(ctx: Ctx, W: number, H: number): void {
  const rng = makeRng(20261215);
  // 天空底色：淡青绿宣纸
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#e2eee3');
  sky.addColorStop(0.32, '#edf3e8');
  sky.addColorStop(0.62, '#e6f0e7');
  sky.addColorStop(1, '#d6e8df');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 暖色宣纸光晕
  const warm = ctx.createRadialGradient(W * 0.78, H * 0.12, 10, W * 0.78, H * 0.12, W * 0.85);
  warm.addColorStop(0, 'rgba(255, 247, 225, 0.72)');
  warm.addColorStop(0.45, 'rgba(255, 247, 230, 0.22)');
  warm.addColorStop(1, 'rgba(255, 247, 230, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, W, H);

  // 淡日
  const sun = ctx.createRadialGradient(W * 0.7, H * 0.14, 2, W * 0.7, H * 0.14, W * 0.16);
  sun.addColorStop(0, 'rgba(255, 238, 198, 0.8)');
  sun.addColorStop(0.55, 'rgba(255, 236, 196, 0.28)');
  sun.addColorStop(1, 'rgba(255, 236, 196, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(W * 0.7, H * 0.14, W * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // 远山（三层水墨）
  const drawMountain = (points: ReadonlyArray<readonly [number, number]>, topColor: string, bottomColor: string, alpha: number): void => {
    ctx.save();
    const g = ctx.createLinearGradient(0, H * 0.12, 0, H * 0.62);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    ctx.fillStyle = g;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, points[0][1] * H);
    for (let i = 1; i < points.length - 1; i += 1) {
      const p = points[i];
      const n = points[i + 1];
      const mx = ((p[0] + n[0]) / 2) * W;
      const my = ((p[1] + n[1]) / 2) * H;
      ctx.quadraticCurveTo(p[0] * W, p[1] * H, mx, my);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last[0] * W, last[1] * H);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawMountain(
    [[-0.05, 0.42], [0.06, 0.3], [0.17, 0.38], [0.3, 0.2], [0.42, 0.36], [0.54, 0.28], [0.68, 0.4], [0.82, 0.24], [0.94, 0.34], [1.05, 0.28]],
    '#9fbfb4',
    'rgba(214, 232, 222, 0.1)',
    0.34,
  );
  drawMountain(
    [[-0.05, 0.5], [0.1, 0.37], [0.22, 0.45], [0.34, 0.34], [0.46, 0.46], [0.6, 0.4], [0.76, 0.5], [0.9, 0.4], [1.05, 0.46]],
    '#6f9b93',
    'rgba(206, 227, 217, 0.08)',
    0.26,
  );
  // 山间云雾
  const mist = (y: number, h: number, a: number): void => {
    const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, 'rgba(248, 251, 245, 0)');
    g.addColorStop(0.5, `rgba(248, 251, 245, ${a})`);
    g.addColorStop(1, 'rgba(248, 251, 245, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - h / 2, W, h);
  };
  mist(H * 0.36, H * 0.14, 0.72);
  mist(H * 0.47, H * 0.12, 0.58);

  // 水面
  const water = ctx.createLinearGradient(0, H * 0.46, 0, H);
  water.addColorStop(0, 'rgba(194, 223, 211, 0)');
  water.addColorStop(0.22, 'rgba(178, 214, 203, 0.55)');
  water.addColorStop(1, 'rgba(142, 192, 181, 0.72)');
  ctx.fillStyle = water;
  ctx.fillRect(0, H * 0.46, W, H * 0.54);

  // 水纹
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i < 15; i += 1) {
    const y = H * (0.54 + i * 0.032) + (rng() - 0.5) * 8;
    const x = rng() * W * 0.72;
    const len = W * (0.1 + rng() * 0.24);
    ctx.strokeStyle = `rgba(247, 252, 248, ${0.16 + rng() * 0.22})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.3, y - 2.5, x + len * 0.55, y);
    ctx.quadraticCurveTo(x + len * 0.8, y + 2.5, x + len, y);
    ctx.stroke();
  }
  ctx.restore();

  // 左岸小桥与亭台
  ctx.save();
  ctx.globalAlpha = 0.85;
  drawPavilion(ctx, W * 0.14, H * 0.34, W * 0.075, 0.42);
  ctx.strokeStyle = 'rgba(74, 110, 102, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.02, H * 0.43);
  ctx.quadraticCurveTo(W * 0.14, H * 0.4, W * 0.3, H * 0.435);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i += 1) {
    const x = W * (0.05 + i * 0.05);
    const y = H * (0.428 - Math.sin((i / 4) * Math.PI) * 0.012);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - H * 0.016);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(W * 0.045, H * 0.412);
  ctx.quadraticCurveTo(W * 0.14, H * 0.388, W * 0.275, H * 0.416);
  ctx.stroke();
  ctx.restore();

  // 右侧远树
  ctx.save();
  ctx.globalAlpha = 0.26;
  for (let i = 0; i < 5; i += 1) {
    const tx = W * (0.78 + i * 0.05);
    const th = H * (0.1 + rng() * 0.07);
    ctx.strokeStyle = '#47685d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, H * 0.47);
    ctx.quadraticCurveTo(tx - 4, H * 0.47 - th * 0.4, tx + 6, H * 0.47 - th);
    ctx.stroke();
    ctx.fillStyle = '#5f8d7f';
    ctx.beginPath();
    ctx.ellipse(tx + 6, H * 0.47 - th, W * 0.045, H * 0.024, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 垂柳与桃花
  drawWillow(ctx, W, H, rng, -1);
  drawBlossoms(ctx, W, H, rng);

  // 荷花与荷叶（画面下半部，避开中央棋盘）
  ctx.save();
  ctx.globalAlpha = 0.8;
  drawLotus(ctx, W * 0.065, H * 0.68, W * 0.12, rng, 0.5);
  drawLotus(ctx, W * 0.025, H * 0.82, W * 0.095, rng, 0.46);
  drawLotus(ctx, W * 0.955, H * 0.74, W * 0.105, rng, 0.5);
  drawLotus(ctx, W * 0.9, H * 0.9, W * 0.115, rng, 0.44);
  drawLotusFlower(ctx, W * 0.085, H * 0.6, W * 0.06, 0.72);
  drawLotusFlower(ctx, W * 0.925, H * 0.64, W * 0.052, 0.62);
  ctx.restore();

  // 底部雾气
  const fogg = ctx.createLinearGradient(0, H * 0.78, 0, H);
  fogg.addColorStop(0, 'rgba(239, 246, 240, 0)');
  fogg.addColorStop(1, 'rgba(236, 245, 238, 0.72)');
  ctx.fillStyle = fogg;
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  // 宣纸纤维颗粒
  ctx.save();
  for (let i = 0; i < 180; i += 1) {
    ctx.fillStyle = `rgba(80, 112, 94, ${0.02 + rng() * 0.035})`;
    ctx.beginPath();
    ctx.arc(rng() * W, rng() * H, 0.5 + rng() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 棋盘渲染器                                                           */
/* ------------------------------------------------------------------ */

export interface BoardLayout {
  board: { x: number; y: number; w: number; h: number; r: number };
  cellW: number;
  cellH: number;
  R: number;
  centers: Array<{ x: number; y: number }>;
  pinsLong: boolean[];
  scale: number;
  free: boolean;
}

export interface RotateView {
  i: number;
  from: number;
  to: number;
  t: number;
  /** 正被手指按住拖动（而非松手后的吸附动画）：玉环描边高亮并轻微放大 */
  held?: boolean;
}

export interface DeathView {
  i: number;
  t: number;
}

export interface HintView {
  i: number;
  progress: number;
  /** 提示建议的转动方向：1 顺时针、-1 逆时针；光圈上的光点顺着这个方向绕行 */
  dir: 1 | -1;
}

export interface TargetsView {
  active: boolean;
  progress: number;
}

/** 拖动预览：松手后会被转开的锁扣（第 i 枚玉环 adj 下标 k 处）；转动过程中只高亮，不结算 */
export interface PreviewView {
  i: number;
  /** 会被转开的锁扣在 adj[i] 里的下标；-1 表示对准的是玉簪 */
  k: number;
}

/** 连锁脱落的飘字（「连锁 ×2」等） */
export interface FloatTextView {
  x: number;
  y: number;
  text: string;
  t: number;
}

export const FLOAT_FONT = '"STKaiti", "KaiTi", "Kaiti SC", "Songti SC", "Noto Serif SC", serif';
/** 锁扣不再夹着任何玉环、又没有玉环正在脱落时的淡出时长 */
export const LOCK_OPEN_MS = 220;

export interface ParticleView {
  x: number;
  y: number;
  r: number;
  color: string;
  shape: string;
  rot?: number;
  alpha?: number;
  t: number;
}

export interface DrawFrame {
  gaps: number[];
  alive: boolean[];
  rotate?: RotateView | null;
  deaths?: DeathView[];
  hint?: HintView | null;
  targets?: TargetsView | null;
  particles?: ParticleView[];
  /** released[i][k]：第 i 枚玉环在 adj[i][k] 这处锁扣的这一端是否已松开（它是本环最后一处锁扣且缺口转到该方向，或相连玉环脱落时顺势松开） */
  released?: boolean[][];
  /** pinReleased[i]：第 i 枚玉环的玉簪是否已经松开 */
  pinReleased?: boolean[];
  /** pinRemoved[i]：第 i 枚玉环的杆件/钉已拖出盘外，不再绘制 */
  pinRemoved?: boolean[];
  /** looseRemoved[k]：第 k 根游离装饰杆已拖出 */
  looseRemoved?: boolean[];
  /** 正在拖动的杆件/钉：按 dx/dy 画布像素平移绘制 */
  pinDrag?: { i: number; dx: number; dy: number } | null;
  /** 正在拖动的游离装饰杆：绕弧心旋转 rot 弧度（dx/dy 可选平移），银箍固定原位 */
  looseDrag?: { i: number; dx?: number; dy?: number; rot?: number } | null;
  /** pinOffsets[i]：未拖动时杆件 i 的持久滑动偏移（画布像素；银箍仍固定在原通道位） */
  pinOffsets?: Array<{ dx: number; dy: number } | null>;
  /** looseRots[k]：未拖动时游离弧杆 k 的持久旋转角（弧度） */
  looseRots?: number[];
  /** 杆件拉出消除后的原地渐隐条目：t=elapsed/dur 0→1，alpha=smoothFade(t)（t=0 全不透明、t=1 完全透明） */
  pinFades?: Array<{ i: number; t: number; dx: number; dy: number }>;
  looseFades?: Array<{ k: number; t: number; rot: number; dx?: number; dy?: number }>;
  /** 拖动预览：缺口正对着“松手就能转开”的锁扣 / 玉簪时高亮它 */
  preview?: PreviewView | null;
  /** 连锁飘字 */
  texts?: FloatTextView[];
  /** 当前时刻（ms），用于“不再夹着玉环的锁扣”的短淡出计时 */
  now?: number;
}

/** 离屏精灵缓存：canvas 像素与离屏图层设备像素对齐，贴回时 1:1 不重采样 */
interface CachedSprite {
  canvas: HTMLCanvasElement;
  key: string;
  /** 贴回逻辑坐标（相对棋盘左上角）与逻辑尺寸 */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/** 通道+轴锁扣的固定拓扑（通道/轴关卡里唯一会随轴侧玉环转动的锁型） */
interface ChannelAxisLock {
  i: number;
  k: number;
  j: number;
  kj: number;
  channelIsI: boolean;
  cIdx: number;
  aIdx: number;
  kC: number;
}

export class BoardRenderer {
  private ctx: Ctx;
  private readonly W: number;
  private readonly H: number;
  private readonly prepared: Prepared;
  private readonly modern: boolean;
  private readonly dpr: number;
  /** 离屏图层四周留白（逻辑像素），避免圆角投影 / 外发光被图层边缘裁掉 */
  private readonly layerPad = 32;
  /** 静态棋盘底板缓存：只在重建渲染器 / 尺寸变化时绘制一次 */
  private bgLayer: HTMLCanvasElement | null = null;
  /** 静态存活玉环缓存（拖动中的那一枚除外，逐帧单独绘制） */
  private ringsLayer: HTMLCanvasElement | null = null;
  private ringsLayerCtx: Ctx | null = null;
  private ringsKey = '';
  /** 上一次合成 ringsLayer 时排除的旋转环下标（-1 表示无；变化时只贴精灵重合成，不重画矢量） */
  private ringsSkip = -2;
  /** 每枚玉环按当前缺口缓存一张离屏精灵 */
  private ringSprites: Array<CachedSprite | null> = [];
  /** 锁扣 / 玉簪 / 游离弧杆缓存（通道+轴锁单独走精灵/动态绘制；有淡出、死亡动画、杆件拖动时绕过） */
  private propsLayer: HTMLCanvasElement | null = null;
  private propsLayerCtx: Ctx | null = null;
  private propsKey = '';
  /** 通道+轴锁扣清单与逐锁精灵缓存（随旋转环转动的残留锁逐帧单独绘制） */
  private readonly channelAxisLocks: ChannelAxisLock[];
  private axisLockSprites: Array<CachedSprite | null> = [];
  /** adjRev[i][k]：第 i 枚玉环的第 k 个邻接在邻环 adj 里的下标 */
  private readonly adjRev: number[][];
  /** lockOpenAt：每处锁扣从什么时刻起不再夹着任何玉环（用于短淡出；重新夹住玉环时清除） */
  private readonly lockOpenAt = new Map<string, number>();
  readonly layout: BoardLayout;

  constructor(ctx: Ctx, width: number, height: number, prepared: Prepared, dpr = 1) {
    this.ctx = ctx;
    this.W = width;
    this.H = height;
    this.prepared = prepared;
    this.modern = prepared.lockMode === 'channelAxis';
    this.dpr = clamp(dpr || 1, 0.5, 3);
    this.adjRev = prepared.adj.map((list, i) =>
      list.map((edge) => (edge.j < 0 ? -1 : prepared.adj[edge.j].findIndex((back) => back.j === i))),
    );
    this.ringSprites = new Array<CachedSprite | null>(prepared.rings.length).fill(null);
    const axisLocks: ChannelAxisLock[] = [];
    if (this.modern) {
      prepared.adj.forEach((list, i) => {
        list.forEach((edge, k) => {
          if (edge.kind !== 'channelAxis' || edge.j < 0 || edge.j <= i) return;
          const kj = this.adjRev[i][k];
          if (kj < 0) return;
          const channelIsI = edge.isChannel;
          axisLocks.push({
            i,
            k,
            j: edge.j,
            kj,
            channelIsI,
            cIdx: channelIsI ? i : edge.j,
            aIdx: channelIsI ? edge.j : i,
            kC: channelIsI ? k : kj,
          });
        });
      });
    }
    this.channelAxisLocks = axisLocks;
    this.axisLockSprites = new Array<CachedSprite | null>(axisLocks.length).fill(null);
    this.layout = this.computeLayout();
  }

  /** 释放离屏缓存（重建渲染器或页面销毁时调用） */
  dispose(): void {
    for (const layer of [this.bgLayer, this.ringsLayer, this.propsLayer]) {
      if (layer) {
        layer.width = 0;
        layer.height = 0;
      }
    }
    this.bgLayer = null;
    this.ringsLayer = null;
    this.ringsLayerCtx = null;
    this.ringsKey = '';
    this.ringsSkip = -2;
    this.propsLayer = null;
    this.propsLayerCtx = null;
    this.propsKey = '';
    for (const sprite of this.ringSprites) {
      if (sprite) {
        sprite.canvas.width = 0;
        sprite.canvas.height = 0;
      }
    }
    this.ringSprites.length = 0;
    for (const sprite of this.axisLockSprites) {
      if (sprite) {
        sprite.canvas.width = 0;
        sprite.canvas.height = 0;
      }
    }
    this.axisLockSprites.length = 0;
  }

  /** 新建一张与主画布同 DPR、带留白的离屏图层 */
  private createLayer(): { canvas: HTMLCanvasElement; ctx: Ctx } | null {
    const scale = this.dpr;
    const pad = this.layerPad;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil((this.W + pad * 2) * scale));
    canvas.height = Math.max(1, Math.ceil((this.H + pad * 2) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
    return { canvas, ctx };
  }

  /** 清空复用图层的设备像素（保持图层 transform 不变） */
  private clearLayerCanvas(canvas: HTMLCanvasElement, ctx: Ctx): void {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  /** 把离屏图层按 1:1 设备像素贴回主画布（含四周留白） */
  private blitLayer(layer: HTMLCanvasElement): void {
    const pad = this.layerPad;
    this.ctx.drawImage(layer, -pad, -pad, this.W + pad * 2, this.H + pad * 2);
  }

  /**
   * 把世界坐标里 (cx, cy) 周围 halfW/halfH 区域绘制到一张小精灵 canvas：
   * 精灵按 dpr 光栅化并裁到整设备像素，贴回图层/主画布时 1:1 映射、不重采样，
   * 半像素相位与直接绘制完全一致。prev 存在时复用其 canvas（旧内容可释放）。
   */
  private renderSprite(
    prev: CachedSprite | null,
    key: string,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    paint: () => void,
  ): CachedSprite | null {
    const dpr = this.dpr;
    const pad = this.layerPad;
    const leftPx = Math.floor((pad + cx - halfW) * dpr);
    const topPx = Math.floor((pad + cy - halfH) * dpr);
    const rightPx = Math.ceil((pad + cx + halfW) * dpr);
    const bottomPx = Math.ceil((pad + cy + halfH) * dpr);
    const widthPx = Math.max(1, rightPx - leftPx);
    const heightPx = Math.max(1, bottomPx - topPx);
    let canvas: HTMLCanvasElement;
    if (prev) {
      canvas = prev.canvas;
      if (canvas.width !== widthPx || canvas.height !== heightPx) {
        canvas.width = widthPx;
        canvas.height = heightPx;
      }
    } else {
      canvas = document.createElement('canvas');
      canvas.width = widthPx;
      canvas.height = heightPx;
    }
    const sctx = canvas.getContext('2d');
    if (!sctx) return null;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, widthPx, heightPx);
    sctx.setTransform(dpr, 0, 0, dpr, pad * dpr - leftPx, pad * dpr - topPx);
    const mainCtx = this.ctx;
    this.ctx = sctx;
    try {
      paint();
    } finally {
      this.ctx = mainCtx;
    }
    return {
      canvas,
      key,
      dx: leftPx / dpr - pad,
      dy: topPx / dpr - pad,
      dw: widthPx / dpr,
      dh: heightPx / dpr,
    };
  }

  /**
   * 是否还有“不再夹环、正在 220ms 淡出窗口内（含结束帧余量）”的锁扣，用于驱动重绘。
   * 只做只读扫描：不删除 lockOpenAt 条目——删了会让重绘时 openFade 误以为刚开始淡出而从 1 重新画，锁扣鬼影反而重现。
   * 超过 LOCK_OPEN_MS + 40 后返回 false，避免盘面静止时永久重绘（最后一帧 open<=0，draw 已跳过锁扣）。
   */
  hasPendingLockFade(now: number): boolean {
    for (const since of this.lockOpenAt.values()) {
      const d = now - since;
      if (d >= 0 && d <= LOCK_OPEN_MS + 40) return true;
    }
    return false;
  }

  computeLayout(): BoardLayout {
    const { W, H, prepared } = this;
    const rows = prepared.rows;
    const cols = prepared.cols;
    const padX = Math.max(14, W * 0.05);
    const padY = Math.max(14, H * 0.04);
    const board = { x: 5, y: 5, w: W - 10, h: H - 10, r: 26 };
    const free = prepared.rings.some((r) => typeof r.x === 'number' && typeof r.y === 'number');
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    // 玉环画得接近原版比例：相邻玉环的环身几乎相碰，锁扣才有“夹在两枚环身上”的样子
    const R = clamp(Math.min(cellW, cellH) * (free ? 0.313 : 0.42), 12, 64);
    const centers = free
      ? prepared.rings.map((ring) => ({
          x: padX + (typeof ring.x === 'number' ? ring.x : 0.5) * innerW,
          y: padY + (typeof ring.y === 'number' ? ring.y : 0.5) * innerH,
        }))
      : prepared.rings.map((ring) => ({
          x: padX + (ring.c + 0.5) * cellW,
          y: padY + (ring.r + 0.5) * cellH,
        }));
    const occ: Record<string, boolean> = {};
    prepared.rings.forEach((ring) => {
      occ[`${ring.r},${ring.c}`] = true;
    });
    const pinsLong = prepared.rings.map((ring) => {
      if (ring.pin < 0) return false;
      const d = DIR_VEC[ring.pin];
      const nr = ring.r + d[0];
      const nc = ring.c + d[1];
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) return true;
      return !occ[`${nr},${nc}`];
    });
    return { board, cellW, cellH, R, centers, pinsLong, scale: clamp(R / 28, 0.72, 1.08), free };
  }

  hitTest(x: number, y: number): number {
    const { centers, R, cellW, cellH, free } = this.layout;
    let best = -1;
    let bestDist = Infinity;
    // 命中框至少覆盖整格（宽/高取格半宽与环外扩的较大值），随 R 同步放大
    const reachX = free ? R * 1.35 : Math.max(R * 1.22, cellW * 0.5);
    const reachY = free ? R * 1.35 : Math.max(R * 1.22, cellH * 0.5);
    const rings = this.prepared.rings;
    for (let i = 0; i < centers.length; i += 1) {
      const dx = x - centers[i].x;
      const dy = y - centers[i].y;
      const isG = rings[i]?.shape === 'g';
      const rx = isG ? R * 1.78 : reachX;
      const ry = isG ? R * 1.78 : reachY;
      if (Math.abs(dx) > rx || Math.abs(dy) > ry) continue;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        best = i;
        bestDist = d;
      }
    }
    return best;
  }

  /* ------------------------- 棋盘底 ------------------------- */
  drawBoardBackground(): void {
    if (!this.bgLayer) {
      const layer = this.createLayer();
      if (layer) {
        this.paintBoardBackground(layer.ctx);
        this.bgLayer = layer.canvas;
      }
    }
    if (this.bgLayer) {
      this.blitLayer(this.bgLayer);
    } else {
      this.paintBoardBackground(this.ctx);
    }
  }

  /** 绘制静态棋盘底板（圆角外发光、渐变、角落浅纹、金边）；只画进离屏缓存一次 */
  private paintBoardBackground(ctx: Ctx): void {
    const W = this.W;
    const b = this.layout.board;
    ctx.save();
    // 外发光
    ctx.shadowColor = 'rgba(48, 92, 78, 0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    rr(ctx, b.x, b.y, b.w, b.h, b.r);
    const bg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    bg.addColorStop(0, '#eaf5ea');
    bg.addColorStop(0.5, '#dbeee3');
    bg.addColorStop(1, '#cfe6db');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    rr(ctx, b.x, b.y, b.w, b.h, b.r);
    ctx.clip();
    // 顶部玉质高光
    const topLight = ctx.createRadialGradient(W * 0.5, b.y + 10, 10, W * 0.5, b.y + 10, W * 0.8);
    topLight.addColorStop(0, 'rgba(255, 255, 250, 0.62)');
    topLight.addColorStop(0.55, 'rgba(255, 255, 250, 0.12)');
    topLight.addColorStop(1, 'rgba(255, 255, 250, 0)');
    ctx.fillStyle = topLight;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    // 角落浅纹：祥云 / 玉璧
    ctx.strokeStyle = 'rgba(120, 164, 145, 0.16)';
    ctx.lineWidth = 1.2;
    const corners: ReadonlyArray<readonly [number, number, number]> = [
      [b.x + b.w - 44, b.y + b.h - 48, 1],
      [b.x + 46, b.y + b.h - 46, -1],
    ];
    corners.forEach(([cx, cy, flip]) => {
      for (let k = 0; k < 3; k += 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, 16 + k * 13, Math.PI * 1.05, Math.PI * 1.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + flip * 13, cy + 8, 9 + k * 10, Math.PI * 1.05, Math.PI * 1.75);
        ctx.stroke();
      }
    });
    // 底部内阴影
    const inner = ctx.createLinearGradient(0, b.y + b.h - 44, 0, b.y + b.h);
    inner.addColorStop(0, 'rgba(44, 98, 80, 0)');
    inner.addColorStop(1, 'rgba(44, 98, 80, 0.14)');
    ctx.fillStyle = inner;
    ctx.fillRect(b.x, b.y + b.h - 44, b.w, 44);
    // 顶部内阴影
    const innerTop = ctx.createLinearGradient(0, b.y, 0, b.y + 26);
    innerTop.addColorStop(0, 'rgba(44, 98, 80, 0.12)');
    innerTop.addColorStop(1, 'rgba(44, 98, 80, 0)');
    ctx.fillStyle = innerTop;
    ctx.fillRect(b.x, b.y, b.w, 26);
    ctx.restore();

    // 金边
    ctx.save();
    rr(ctx, b.x, b.y, b.w, b.h, b.r);
    const edge = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    edge.addColorStop(0, '#e7cd99');
    edge.addColorStop(0.3, '#c49b58');
    edge.addColorStop(0.65, '#f0dcae');
    edge.addColorStop(1, '#ad8648');
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    rr(ctx, b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7, b.r - 3);
    ctx.strokeStyle = 'rgba(255, 252, 238, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  /* ------------------------- 基础图形 ------------------------- */
  drawUnglazedGlow(cx: number, cy: number, R: number, color: string, alpha: number): void {
    const { ctx } = this;
    const g = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.65);
    g.addColorStop(0, hexToRgba(color, 0.36 * alpha));
    g.addColorStop(0.55, hexToRgba(color, 0.16 * alpha));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.65, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHalo(cx: number, cy: number, R: number, progress: number, color: string, strong: boolean, dir: 1 | -1 = 1): void {
    const { ctx } = this;
    const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = strong ? 0.9 : 0.38;
    const radius = R * (1.42 + 0.07 * pulse);
    const g = ctx.createRadialGradient(0, 0, R * 0.9, 0, 0, radius + 6);
    g.addColorStop(0, hexToRgba(color, 0));
    g.addColorStop(0.72, hexToRgba(color, 0.12 + pulse * 0.12));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
    ctx.fill();
    if (strong) {
      ctx.strokeStyle = hexToRgba(color, 0.82);
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -dir * progress * 26;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 光圈上的两颗小光点顺着提示的转动方向绕行（顺时针 dir=1 / 逆时针 dir=-1），配合气泡里的方向文字
      const a = R * 0.16;
      for (let k = 0; k < 2; k += 1) {
        const ang = dir * (progress * Math.PI * 2 + k * Math.PI);
        const px = Math.cos(ang) * radius;
        const py = Math.sin(ang) * radius;
        ctx.fillStyle = hexToRgba(color, 0.95);
        ctx.beginPath();
        ctx.arc(px, py, a * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawJadeRing(cx: number, cy: number, R: number, gapAngle: number, colorIndex: number, alpha: number, scale: number, isMain: boolean, modern = false, gTerm?: { angle: number; hub: number; inner: number; outer: number; bar: number }): void {
    const { ctx } = this;
    const pal = (this.modern ? MODERN_JADE[colorIndex] : JADE[colorIndex]) || JADE[1];
    const w = R * (modern ? 0.34 : isMain ? 0.40 : 0.38);
    const halfGap = (isMain ? 0 : modern ? 26 : 39) * (Math.PI / 180);
    const g = modern && gTerm ? gTerm : null;
    const start = g ? g.angle : gapAngle + halfGap;
    let end = gapAngle + Math.PI * 2 - halfGap;
    if (g && end <= start) end += Math.PI * 2;
    const gx = g ? Math.cos(g.angle) : 0;
    const gy = g ? Math.sin(g.angle) : 0;
    const gpx = -gy;
    const gpy = gx;
    const traceRing = (rad: number, a0: number, a1: number): void => {
      ctx.beginPath();
      if (g) {
        const k = rad / R;
        ctx.moveTo(gx * g.inner * k, gy * g.inner * k);
        ctx.lineTo(gx * g.outer * k, gy * g.outer * k);
        const hx = gx * g.hub * k;
        const hy = gy * g.hub * k;
        ctx.moveTo(hx - gpx * g.bar * k, hy - gpy * g.bar * k);
        ctx.lineTo(hx + gpx * g.bar * k, hy + gpy * g.bar * k);
        ctx.moveTo(gx * rad, gy * rad);
        ctx.arc(0, 0, rad, g.angle, end);
      } else {
        ctx.arc(0, 0, rad, a0, a1);
      }
    };
    ctx.save();
    ctx.translate(cx, cy);
    if (scale !== 1) ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    if (g) ctx.lineJoin = 'round';

    // 0. 闭合环（type 1）内部的淡色玉石内芯；diamond 由独立绘制函数处理，开口环不加
    if (isMain && !modern) {
      const innerR = R - w * 0.42;
      const core = ctx.createRadialGradient(-R * 0.22, -R * 0.26, R * 0.06, 0, 0, innerR);
      core.addColorStop(0, hexToRgba(pal.light, 0.48));
      core.addColorStop(0.55, hexToRgba(pal.main, 0.2));
      core.addColorStop(1, hexToRgba(pal.dark, 0.07));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1. 深色底 + 投影
    ctx.save();
    ctx.shadowColor = 'rgba(20, 64, 54, 0.36)';
    ctx.shadowBlur = R * 0.2;
    ctx.shadowOffsetY = R * 0.085;
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = w;
    traceRing(R, start, end);
    ctx.stroke();
    ctx.restore();

    // 2. 玉质渐变主体
    const grad = ctx.createLinearGradient(-R, -R, R, R);
    grad.addColorStop(0, pal.light);
    grad.addColorStop(modern ? 0.30 : 0.36, pal.main);
    grad.addColorStop(1, pal.dark);
    ctx.strokeStyle = grad;
    ctx.lineWidth = w - 1;
    traceRing(R, start, end);
    ctx.stroke();

    // 3. 内圈高光（玉的润泽感）
    ctx.strokeStyle = `rgba(255, 255, 255, ${modern ? 0.50 : 0.42})`;
    ctx.lineWidth = w * (modern ? 0.27 : 0.24);
    ctx.beginPath();
    ctx.arc(0, 0, R - w * 0.2, start + 0.16, end - 0.42);
    ctx.stroke();

    if (g) {
      const offX = -gpx * w * 0.10;
      const offY = -gpy * w * 0.10;
      // 径向臂细白高光
      ctx.strokeStyle = 'rgba(255,255,255,0.36)';
      ctx.lineWidth = Math.max(1, w * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx * (g.inner + w * 0.35) + offX, gy * (g.inner + w * 0.35) + offY);
      ctx.lineTo(gx * (g.outer - w * 0.35) + offX, gy * (g.outer - w * 0.35) + offY);
      ctx.stroke();
      // 横杆细高光
      const hx = gx * g.hub;
      const hy = gy * g.hub;
      ctx.strokeStyle = 'rgba(255,255,255,0.30)';
      ctx.beginPath();
      ctx.moveTo(hx - gpx * g.bar * 0.62 + offX, hy - gpy * g.bar * 0.62 + offY);
      ctx.lineTo(hx + gpx * g.bar * 0.62 + offX, hy + gpy * g.bar * 0.62 + offY);
      ctx.stroke();
    }

    // 4. 外圈微暗边
    ctx.strokeStyle = modern ? 'rgba(10, 40, 34, 0.28)' : 'rgba(10, 40, 34, 0.14)';
    ctx.lineWidth = modern ? Math.max(1.1, w * 0.11) : Math.max(1, w * 0.09);
    if (g) {
      ctx.beginPath();
      ctx.arc(0, 0, R + w * 0.42, start + 0.04, end - 0.04);
      ctx.stroke();
    } else {
      traceRing(R + w * 0.42, start + 0.04, end - 0.04);
      ctx.stroke();
    }

    // 5. 左上方镜面光斑
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.arc(Math.cos(-2.42) * R, Math.sin(-2.42) * R, w * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(Math.cos(-2.12) * R, Math.sin(-2.12) * R, w * 0.085, 0, Math.PI * 2);
    ctx.fill();

    // 6. 缺口两端的圆头（额外打一点亮）
    if (!isMain) {
      const drawCap = (px: number, py: number): void => {
        const capGrad = ctx.createRadialGradient(px - w * 0.12, py - w * 0.12, 0.5, px, py, w * 0.55);
        capGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
        capGrad.addColorStop(0.55, hexToRgba(pal.light, 0.32));
        capGrad.addColorStop(1, hexToRgba(pal.light, 0));
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.arc(px, py, w * 0.56, 0, Math.PI * 2);
        ctx.fill();
      };
      if (g) {
        drawCap(Math.cos(end) * R, Math.sin(end) * R);
        drawCap(gx * g.inner, gy * g.inner);
        drawCap(gx * g.outer, gy * g.outer);
        drawCap(gx * g.hub - gpx * g.bar, gy * g.hub - gpy * g.bar);
        drawCap(gx * g.hub + gpx * g.bar, gy * g.hub + gpy * g.bar);
      } else {
        [start, end].forEach((ang) => {
          drawCap(Math.cos(ang) * R, Math.sin(ang) * R);
        });
      }
    } else if (!modern) {
      // 主环：四枚小金钉点缀
      for (let k = 0; k < 4; k += 1) {
        const ang = Math.PI / 4 + (k * Math.PI) / 2;
        const px = Math.cos(ang) * R;
        const py = Math.sin(ang) * R;
        ctx.fillStyle = 'rgba(255, 231, 176, 0.88)';
        ctx.beginPath();
        ctx.arc(px, py, w * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** 闭合菱形框（原版中右部的蓝色菱形）：空心、无缺口、不可转；线宽与玉环相近 */
  drawDiamondFrame(cx: number, cy: number, R: number, colorIndex: number, alpha: number, scale: number): void {
    const { ctx } = this;
    const pal = (this.modern ? MODERN_JADE[colorIndex] : JADE[colorIndex]) || JADE[1];
    const w = R * (this.modern ? 0.39 : 0.35);
    const rad = R * 1.16;
    const diamond = (radius: number): void => {
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.lineTo(radius, 0);
      ctx.lineTo(0, radius);
      ctx.lineTo(-radius, 0);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(cx, cy);
    if (scale !== 1) ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 深色底 + 投影
    ctx.save();
    ctx.shadowColor = 'rgba(20, 64, 54, 0.36)';
    ctx.shadowBlur = R * 0.2;
    ctx.shadowOffsetY = R * 0.085;
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = w;
    diamond(rad);
    ctx.stroke();
    ctx.restore();

    // 2. 玉质渐变主体
    const grad = ctx.createLinearGradient(-rad, -rad, rad, rad);
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.36, pal.main);
    grad.addColorStop(1, pal.dark);
    ctx.strokeStyle = grad;
    ctx.lineWidth = w - 1;
    diamond(rad);
    ctx.stroke();

    // 3. 内圈高光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = w * 0.24;
    diamond(rad - w * 0.28);
    ctx.stroke();

    // 4. 外圈微暗边
    ctx.strokeStyle = 'rgba(10, 40, 34, 0.14)';
    ctx.lineWidth = Math.max(1, w * 0.09);
    diamond(rad + w * 0.42);
    ctx.stroke();

    // 5. 四角与左上方镜面光斑
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.arc(-rad * 0.62, -rad * 0.34, w * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-rad * 0.78, -rad * 0.14, w * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** 锁扣上的一只银箍：local 坐标里绕 (x, y) 画一个带金属渐变的圆角箍 */
  private drawCollar(x: number, y: number, cw: number, chh: number, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= alpha;
    // 投影
    ctx.save();
    ctx.shadowColor = 'rgba(20, 58, 52, 0.34)';
    ctx.shadowBlur = cw * 0.24;
    ctx.shadowOffsetY = cw * 0.1;
    rr(ctx, x - cw, y - chh, cw * 2, chh * 2, chh * 0.42);
    ctx.fillStyle = this.modern ? '#aab6c5' : '#b9c4d2';
    ctx.fill();
    ctx.restore();
    // 金属底
    const body = ctx.createLinearGradient(0, y - chh, 0, y + chh);
    if (this.modern) {
      body.addColorStop(0, '#f4f7fb');
      body.addColorStop(0.30, '#e4eaf2');
      body.addColorStop(0.68, '#bcc7d6');
      body.addColorStop(1, '#8a97aa');
    } else {
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.32, '#eef2f7');
      body.addColorStop(0.68, '#bfcad8');
      body.addColorStop(1, '#8d9aad');
    }
    rr(ctx, x - cw, y - chh, cw * 2, chh * 2, chh * 0.42);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = this.modern ? 'rgba(74, 90, 112, 0.72)' : 'rgba(74, 90, 112, 0.66)';
    ctx.lineWidth = Math.max(1, cw * (this.modern ? 0.11 : 0.09));
    ctx.stroke();
    // 上沿高光 + 下沿暗边
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    rr(ctx, x - cw + cw * 0.14, y - chh + chh * 0.16, cw * 2 - cw * 0.28, chh * 0.42, chh * 0.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 76, 98, 0.2)';
    rr(ctx, x - cw + cw * 0.14, y + chh * 0.62, cw * 2 - cw * 0.28, chh * 0.3, chh * 0.12);
    ctx.fill();
    ctx.restore();
  }

  /** 锁扣中央的小花锁芯 */
  private drawRosette(x: number, y: number, r: number, alpha: number): void {
    const { ctx } = this;
    if (this.modern) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      const petal = (k: number): void => {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.48, r * 0.62, 0, Math.PI * 2);
      };
      ctx.save();
      ctx.shadowColor = 'rgba(20, 58, 52, 0.3)';
      ctx.shadowBlur = r * 0.4;
      ctx.shadowOffsetY = r * 0.14;
      ctx.fillStyle = '#c7d1de';
      for (let k = 0; k < 4; k += 1) {
        petal(k);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.55, '#dbe2eb');
      core.addColorStop(1, '#98a4b5');
      ctx.fillStyle = core;
      ctx.strokeStyle = 'rgba(68, 82, 102, 0.65)';
      ctx.lineWidth = Math.max(1, r * 0.08);
      for (let k = 0; k < 4; k += 1) {
        petal(k);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.save();
    ctx.shadowColor = 'rgba(20, 58, 52, 0.3)';
    ctx.shadowBlur = r * 0.4;
    ctx.shadowOffsetY = r * 0.14;
    ctx.fillStyle = '#aab6c5';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.55, '#dbe2eb');
    core.addColorStop(1, '#8d99ab');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(68, 82, 102, 0.72)';
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.stroke();
    // 四瓣小花
    ctx.fillStyle = '#5f6d81';
    for (let k = 0; k < 4; k += 1) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36, r * 0.28, r * 0.17, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f4f7fa';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 双锁扣：两只银箍跨夹在相邻两枚玉环的环身上，中间由花形锁芯连起来。
   * (x, y) 为两环中点，angle 为“从环 i 指向环 j”的方向，dist 为两环中心距。
   * showI / showJ：对应那一端是否画银箍（玉环在盘上时照常；双通道锁一端已死——自然脱落或被“消除”——
   * 另一端仍存活时，整把锁完整留在盘上，死端银箍也画实色并常驻；两端都不再夹着玉环时调用方整条淡出）。
   * alphaI / alphaJ：两侧银箍各自的不透明度（已松开的一端变淡、随玉环脱落淡出；双通道锁的死端保持实色），
   * alphaCore 为锁芯不透明度。
   * aimI / aimJ：拖动预览——松手就能转开的那一端银箍描一圈金边。
   */
  drawBuckle(
    x: number,
    y: number,
    angle: number,
    dist: number,
    showI: boolean,
    showJ: boolean,
    alphaI: number,
    alphaJ: number,
    alphaCore: number,
    aimI: boolean,
    aimJ: boolean,
  ): void {
    const { ctx } = this;
    const R0 = this.layout.R;
    const R = R0;
    const cw = (this.modern ? 0.24 : 0.33) * R;
    const chh = (this.modern ? 0.31 : 0.37) * R;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // 两枚环身到中点的距离（减去半径就是环身中心到中点的距离）
    const rim = this.buckleRim(dist);
    if (showI && alphaI > 0) this.drawCollar(-rim, 0, cw, chh, alphaI);
    if (showJ && alphaJ > 0) this.drawCollar(rim, 0, cw, chh, alphaJ);
    this.drawRosette(0, 0, (this.modern ? 0.24 : 0.27) * R, alphaCore);
    // 拖动预览：被对准的那只银箍描金边
    if (aimI) this.strokeAimBox(-rim, 1, cw, chh, chh * 0.5);
    if (aimJ) this.strokeAimBox(rim, 1, cw, chh, chh * 0.5);
    ctx.restore();
  }

  /** 在已平移/旋转到锁扣局部坐标的 ctx 上描一只银箍的预览金边（调用方负责 save/restore 外层变换） */
  private strokeAimBox(cxLocal: number, alpha: number, cw: number, chh: number, radius: number): void {
    const { ctx } = this;
    const R = this.layout.R;
    ctx.save();
    ctx.globalAlpha *= alpha || 1;
    ctx.shadowColor = 'rgba(255, 196, 92, 0.9)';
    ctx.shadowBlur = R * 0.3;
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = Math.max(1.6, R * 0.07);
    rr(ctx, cxLocal - cw - R * 0.07, -chh - R * 0.07, cw * 2 + R * 0.14, chh * 2 + R * 0.14, radius);
    ctx.stroke();
    ctx.restore();
  }

  /** 银箍中心到两环中点的距离 */
  private buckleRim(dist: number): number {
    const R = this.layout.R;
    return this.modern
      ? Math.max(0.20 * R, dist / 2 - R)
      : Math.max(0.06 * R, dist / 2 - R);
  }

  /** 拖动预览高亮：在锁扣 / 玉簪的银箍后面垫一圈暖金光 */
  private drawAimGlow(x: number, y: number, radius: number): void {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    g.addColorStop(0, 'rgba(255, 222, 140, 0.72)');
    g.addColorStop(0.6, 'rgba(255, 200, 96, 0.3)');
    g.addColorStop(1, 'rgba(255, 200, 96, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 连锁飘字：先弹出放大、上浮，末段淡出 */
  drawFloatText(view: FloatTextView): void {
    const { ctx } = this;
    const t = clamp(view.t, 0, 1);
    const R = this.layout.R;
    const size = clamp(R * 0.62, 14, 26);
    const pop = t < 0.2 ? 0.6 + 0.6 * easeOutCubic(t / 0.2) : 1.2 - 0.2 * Math.min(1, (t - 0.2) / 0.3);
    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const rise = 16 * easeOutCubic(t);
    ctx.save();
    ctx.globalAlpha *= clamp(alpha, 0, 1);
    ctx.translate(view.x, view.y - rise);
    ctx.scale(pop, pop);
    ctx.font = `700 ${size}px ${FLOAT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(20, 56, 46, 0.45)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.strokeStyle = 'rgba(31, 86, 70, 0.9)';
    ctx.lineWidth = Math.max(3, size * 0.2);
    ctx.strokeText(view.text, 0, 0);
    const grad = ctx.createLinearGradient(0, -size * 0.6, 0, size * 0.6);
    grad.addColorStop(0, '#fff6d8');
    grad.addColorStop(0.5, '#ffd77a');
    grad.addColorStop(1, '#e9a23b');
    ctx.fillStyle = grad;
    ctx.fillText(view.text, 0, 0);
    ctx.restore();
  }

  drawPin(ringIndex: number, cx: number, cy: number, R: number, alpha: number, dragDx = 0, dragDy = 0): void {
    const { ctx, prepared } = this;
    const ring = prepared.rings[ringIndex];
    if (ring.pin < 0) return;
    const dir = ring.pin;
    const isLong = this.layout.pinsLong[ringIndex];
    const colorIdx =
      typeof ring.pinColor === 'number'
        ? ((ring.pinColor % PIN_COLORS.length) + PIN_COLORS.length) % PIN_COLORS.length
        : (ringIndex + dir) % PIN_COLORS.length;
    const pc = PIN_COLORS[colorIdx] || PIN_COLORS[0];
    const style = ring.pinStyle || (isLong ? 'l' : 'short');
    const bent = style === 'l' || style === 'lLong';
    const isArc = style === 'arc';
    const s = this.layout.scale;
    const ang = -Math.PI / 2 + (dir * Math.PI) / 2; // 0 -> 北, 1 -> 东...
    const tilt = typeof ring.pinTilt === 'number' ? (ring.pinTilt * Math.PI) / 180 : 0;
    ctx.save();
    ctx.translate(cx + dragDx, cy + dragDy);
    ctx.rotate(ang + tilt); // 本地 +x 指向玉簪方向
    const pinOffset = typeof ring.pinOffset === 'number' ? ring.pinOffset * R : 0;
    if (pinOffset !== 0) ctx.translate(0, pinOffset);
    ctx.globalAlpha *= alpha;
    // 银箍留在世界原位：把世界位移换算到旋转后的局部坐标
    const ct = Math.cos(ang + tilt);
    const st = Math.sin(ang + tilt);
    const dlx = dragDx * ct + dragDy * st;
    const dly = -dragDx * st + dragDy * ct;

    const thick = this.modern ? Math.max(4.8, R * 0.32) : Math.max(5.4, R * 0.26);
    const x0 = typeof ring.pinInner === 'number' ? R * ring.pinInner : R * 0.72;
    const bend =
      typeof ring.pinBend === 'number'
        ? R * ring.pinBend
        : bent
          ? style === 'lLong'
            ? Math.max(22, R * 0.95)
            : Math.max(18, R * 0.72)
          : 0;
    let len = R + 9 * s;
    if (typeof ring.pinLen === 'number') len = R * ring.pinLen;
    else if (isArc) len = Math.max(R + 18, R * 1.85);
    else if (bent) len = style === 'lLong' ? Math.max(R + 26, R * 2.35) : Math.max(R + 10, R * 1.35);
    else if (style === 'rod' || style === 'redRod') len = isLong ? Math.max(R + 16, R * 1.72) : Math.max(R + 12, R * 1.52);
    else if (style === 't' || style === 'redT') len = Math.max(R + 10, R * 1.38);
    const rodEnd = style === 't' && this.modern ? len + R * 0.28 : len;

    const arcMid = (x0 + len) / 2;
    const arcR = (len - x0) / 2;
    const drawRod = (width: number, color: string | CanvasGradient): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (isArc) {
        ctx.arc(arcMid, 0, arcR, Math.PI, Math.PI * 2);
      } else {
        ctx.moveTo(x0, 0);
        ctx.lineTo(rodEnd, 0);
        if (bent) {
          ctx.lineTo(len, bend);
        }
      }
      ctx.stroke();
    };
    ctx.save();
    ctx.shadowColor = 'rgba(22, 58, 54, 0.3)';
    ctx.shadowBlur = 4.5;
    ctx.shadowOffsetY = 1.8;
    drawRod(thick, pc.dark);
    ctx.restore();
    const rodGrad = ctx.createLinearGradient(x0, -thick, len, thick);
    rodGrad.addColorStop(0, pc.light);
    rodGrad.addColorStop(0.4, pc.main);
    rodGrad.addColorStop(1, pc.dark);
    drawRod(thick - 1, rodGrad);
    // 高光细线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = Math.max(1, thick * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isArc) {
      ctx.arc(arcMid, 0, Math.max(1, arcR - thick * 0.22), Math.PI * 1.04, Math.PI * 1.96);
    } else {
      ctx.moveTo(x0 + 2, -thick * 0.22);
      ctx.lineTo(rodEnd - 2, -thick * 0.22);
      if (bent) ctx.lineTo(len - 2, bend - 3);
    }
    ctx.stroke();

    // T 形头（绿色 T 杆 / 红色 T 钉）
    if (style === 't' || style === 'redT') {
      const head =
        style === 't'
          ? Math.max(R * 0.44, 8 * s)
          : Math.max(R * 0.42, 8 * s);
      const drawHead = (width: number, color: string | CanvasGradient): void => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(len, -head);
        ctx.lineTo(len, head);
        ctx.stroke();
      };
      ctx.save();
      ctx.shadowColor = 'rgba(22, 58, 54, 0.3)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
      drawHead(thick, pc.dark);
      ctx.restore();
      const headGrad = ctx.createLinearGradient(len - thick, -head, len + thick, head);
      headGrad.addColorStop(0, pc.light);
      headGrad.addColorStop(0.45, pc.main);
      headGrad.addColorStop(1, pc.dark);
      drawHead(thick - 1, headGrad);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = Math.max(1, thick * 0.2);
      ctx.beginPath();
      ctx.moveTo(len - thick * 0.2, -head + 2);
      ctx.lineTo(len - thick * 0.2, head - 2);
      ctx.stroke();
    }

    // 银箍
    if (ring.pinCuff !== false) {
      const fw = this.modern ? R * 0.56 : 6.6 * s + 1.8;
      const fh = this.modern ? R * 0.57 : thick + 4.4;
      const fx = typeof ring.pinCollar === 'number' ? R * ring.pinCollar : isArc ? R * 0.92 : R * 1.04;
      const cuffX = fx - dlx;
      const cuffY = -dly;
      ctx.save();
      ctx.shadowColor = 'rgba(20, 58, 52, 0.3)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
      rr(ctx, cuffX - fw / 2, cuffY - fh / 2, fw, fh, 2.4);
      const fgrad = ctx.createLinearGradient(cuffX - fw / 2, cuffY, cuffX + fw / 2, cuffY);
      fgrad.addColorStop(0, '#f8fafc');
      fgrad.addColorStop(0.45, '#cfd7e1');
      fgrad.addColorStop(1, '#8f9cae');
      ctx.fillStyle = fgrad;
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(74, 88, 108, 0.6)';
      ctx.lineWidth = 0.9;
      rr(ctx, cuffX - fw / 2, cuffY - fh / 2, fw, fh, 2.4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(cuffX - fw / 2 + 1.2, cuffY - fh / 2 + 1.4, fw * 0.25, fh - 2.8);
    }

    // 短簪：末端小玉珠（旧关卡默认短簪造型）
    if (!ring.pinStyle && !isLong) {
      ctx.fillStyle = pc.main;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(len + 1, 0, thick * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticle(p: ParticleView): void {
    const { ctx } = this;
    const t = clamp(p.t, 0, 1);
    const alpha = 1 - t;
    ctx.save();
    ctx.globalAlpha = alpha * (p.alpha || 1);
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);
    if (p.shape === 'diamond') {
      const s = p.r * (1 - t * 0.3);
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.7, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.7, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'spark') {
      const s = p.r * (1 - t * 0.5);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, s * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.moveTo(0, -s);
      ctx.lineTo(0, s);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 通道单锁：银箍 + 短直杆，套在玉环环身上，不固定玉环 */
  private drawSingleChannel(cx: number, cy: number, dir: number, alpha: number, aim: boolean, colorIndex?: number): void {
    const { ctx } = this;
    const R = this.layout.R;
    const ang = -Math.PI / 2 + (dir * Math.PI) / 2;
    const hasPal = typeof colorIndex === 'number';
    const palIdx = hasPal ? ((colorIndex % PIN_COLORS.length) + PIN_COLORS.length) % PIN_COLORS.length : 0;
    const pc = hasPal ? PIN_COLORS[palIdx] || PIN_COLORS[6] : null;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalAlpha *= alpha;
    const thick = Math.max(4.8, R * 0.22);
    const x0 = R * 0.52;
    // 杆尾限制在棋盘内，避免贴边玉环的通道单锁探出棋盘/画布
    const b = this.layout.board;
    const inset = 2.5 + thick / 2;
    let maxX = Infinity;
    if (dir === 0) maxX = cy - (b.y + inset);
    else if (dir === 1) maxX = b.x + b.w - inset - cx;
    else if (dir === 2) maxX = b.y + b.h - inset - cy;
    else maxX = cx - (b.x + inset);
    const x1 = Math.min(R * 1.9, Math.max(x0 + 4, maxX));
    ctx.save();
    ctx.shadowColor = 'rgba(22, 58, 54, 0.3)';
    ctx.shadowBlur = 4.5;
    ctx.shadowOffsetY = 1.8;
    ctx.strokeStyle = pc ? pc.dark : '#a86a22';
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.stroke();
    ctx.restore();
    const rodGrad = ctx.createLinearGradient(x0, -thick, x1, thick);
    if (pc) {
      rodGrad.addColorStop(0, pc.light);
      rodGrad.addColorStop(0.45, pc.main);
      rodGrad.addColorStop(1, pc.dark);
    } else {
      rodGrad.addColorStop(0, '#ffe2b0');
      rodGrad.addColorStop(0.45, '#e3a24c');
      rodGrad.addColorStop(1, '#b97428');
    }
    ctx.strokeStyle = rodGrad;
    ctx.lineWidth = thick - 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = Math.max(1, thick * 0.2);
    ctx.beginPath();
    ctx.moveTo(x0 + 2, -thick * 0.2);
    ctx.lineTo(x1 - 2, -thick * 0.2);
    ctx.stroke();
    if (aim) this.drawAimGlow(R * 1.02, 0, R * 0.95);
    this.drawCollar(R * 1.02, 0, R * 0.2, R * 0.34, 1);
    if (aim) this.strokeAimBox(R * 1.02, 1, R * 0.2, R * 0.34, R * 0.14);
    ctx.restore();
  }

  /** 通道+轴：一端银箍（通道）套在通道侧环身，另一端花形轴固定在轴侧环身，中间银条相连 */
  private drawChannelAxisLock(
    a: { x: number; y: number },
    b: { x: number; y: number },
    channelIsA: boolean,
    showChannel: boolean,
    showAxis: boolean,
    alphaChannel: number,
    alphaAxis: number,
    aimChannel: boolean,
  ): void {
    const { ctx } = this;
    const R0 = this.layout.R;
    const R = R0;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const angle = Math.atan2(dy, dx);
    const rim = this.buckleRim(dist);
    const cw = (this.modern ? 0.24 : 0.33) * R;
    const chh = (this.modern ? 0.31 : 0.37) * R;
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(angle);
    const cx = channelIsA ? -rim : rim;
    const ax = channelIsA ? rim : -rim;
    // 连接银条
    ctx.save();
    ctx.globalAlpha *= Math.min(alphaChannel || 0, alphaAxis || 0, 1) || 0;
    ctx.strokeStyle = '#9aa6b6';
    ctx.lineWidth = Math.max(2.4, R * 0.13);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(ax, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1, R * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx, -R * 0.04);
    ctx.lineTo(ax, -R * 0.04);
    ctx.stroke();
    ctx.restore();
    if (showChannel && alphaChannel > 0) this.drawCollar(cx, 0, cw, chh, alphaChannel);
    if (showAxis && alphaAxis > 0) this.drawRosette(ax, 0, (this.modern ? 0.24 : 0.28) * R, alphaAxis);
    if (aimChannel) this.strokeAimBox(cx, alphaChannel, cw, chh, chh * 0.5);
    ctx.restore();
  }

  /** 玉环画面旋转角增量（弧度）：拖动（rotate.t=1）与回弹/吸附动画都走 frame.rotate */
  private ringRotation(frame: DrawFrame, idx: number): number {
    let gapValue = frame.gaps[idx];
    if (frame.rotate && frame.rotate.i === idx) {
      gapValue = lerp(frame.rotate.from, frame.rotate.to, easeOutCubic(frame.rotate.t));
    }
    return ((gapValue - this.prepared.rings[idx].gap) * Math.PI) / 2;
  }

  /** 只读的锁扣淡出系数（预览叠加用，不写 lockOpenAt） */
  private openFadeReadOnly(
    key: string,
    now: number,
    dyingA: DeathView | undefined,
    dyingB: DeathView | undefined,
    visA: boolean,
    visB: boolean,
    fadeOf: (r: number) => number,
  ): number {
    const since = this.lockOpenAt.get(key);
    const fadeMs = since === undefined ? 1 : clamp(1 - (now - since) / LOCK_OPEN_MS, 0, 1);
    let dyingFade = 1;
    if (dyingA) dyingFade = Math.min(dyingFade, fadeOf(dyingA.i));
    if (dyingB) dyingFade = Math.min(dyingFade, fadeOf(dyingB.i));
    if (!visA && !visB) dyingFade = 0;
    return Math.min(fadeMs, dyingFade);
  }

  /** 玉簪预览高亮：根部暖金光晕（画在玉簪下层） */
  private drawPinAimGlow(c: { x: number; y: number }, R: number, ring: Prepared['rings'][number]): void {
    const tilt = typeof ring.pinTilt === 'number' ? (ring.pinTilt * Math.PI) / 180 : 0;
    const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + tilt;
    const pinOffset = (ring.pinOffset ?? 0) * R;
    const glowX = Math.cos(ang) * R * 1.04 - Math.sin(ang) * pinOffset;
    const glowY = Math.sin(ang) * R * 1.04 + Math.cos(ang) * pinOffset;
    this.drawAimGlow(c.x + glowX, c.y + glowY, R * 0.95);
  }

  /** 玉簪预览高亮：根部银箍描金边（画在玉簪下层） */
  private drawPinAimOutline(c: { x: number; y: number }, R: number, ring: Prepared['rings'][number]): void {
    const { ctx } = this;
    const tilt = typeof ring.pinTilt === 'number' ? (ring.pinTilt * Math.PI) / 180 : 0;
    const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + tilt;
    const pinOffset = (ring.pinOffset ?? 0) * R;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ang);
    if (pinOffset !== 0) ctx.translate(0, pinOffset);
    ctx.shadowColor = 'rgba(255, 196, 92, 0.9)';
    ctx.shadowBlur = R * 0.3;
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = Math.max(1.6, R * 0.07);
    rr(ctx, R * 1.04 - R * 0.2, -R * 0.22, R * 0.4, R * 0.44, R * 0.1);
    ctx.stroke();
    ctx.restore();
  }

  /** 通道/轴关卡：三种锁型（通道+轴 / 通道+轴+通道 / 通道）分别绘制 */
  private drawChannelLocks(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    dying: Record<number, DeathView>,
    isVis: (i: number) => boolean,
    fadeOf: (r: number) => number,
    now: number,
    preview: PreviewView | null,
    forCache: boolean,
  ): void {
    const { prepared } = this;
    const released = frame.released || [];
    const ringRot = (idx: number): number => this.ringRotation(frame, idx);
    const rotAround = (
      p: { x: number; y: number },
      o: { x: number; y: number },
      ang: number,
    ): { x: number; y: number } => {
      if (!ang) return { x: p.x, y: p.y };
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const px = p.x - o.x;
      const py = p.y - o.y;
      return { x: o.x + px * cos - py * sin, y: o.y + px * sin + py * cos };
    };
    const openFade = (key: string, visA: boolean, visB: boolean, dyingA: DeathView | undefined, dyingB: DeathView | undefined): number => {
      const since = this.lockOpenAt.get(key);
      if (since === undefined) this.lockOpenAt.set(key, now);
      const fadeMs = since === undefined ? 1 : smoothFade((now - since) / LOCK_OPEN_MS);
      let dyingFade = 1;
      if (dyingA) dyingFade = Math.min(dyingFade, fadeOf(dyingA.i));
      if (dyingB) dyingFade = Math.min(dyingFade, fadeOf(dyingB.i));
      if (!visA && !visB) dyingFade = 0;
      return Math.min(fadeMs, dyingFade);
    };

    prepared.adj.forEach((list, i) => {
      list.forEach((edge, k) => {
        const j = edge.j;
        // 通道单锁：只有一只银箍套在环身 / 杆身上
        if (j < 0) {
          if (!isVis(i)) return;
          const key = `${i}:${k}`;
          const active = !!frame.alive[i] && !(released[i] && released[i][k]);
          let open = 1;
          if (!active) {
            open = openFade(key, true, false, dying[i], undefined);
            if (open <= 0) return;
          } else {
            this.lockOpenAt.delete(key);
          }
          const alpha = fadeOf(i) * open;
          const aim = !!preview && preview.i === i && preview.k === k && active;
          if (aim) {
            const c = centers[i];
            const ang = -Math.PI / 2 + (edge.dir * Math.PI) / 2;
            this.drawAimGlow(c.x + Math.cos(ang) * R * 1.02, c.y + Math.sin(ang) * R * 1.02, R * 0.95);
          }
          this.drawSingleChannel(centers[i].x, centers[i].y, edge.dir, alpha, aim, edge.color);
          return;
        }
        if (j <= i) return;
        const kj = this.adjRev[i][k];
        if (kj < 0) return;
        const visI = isVis(i);
        const visJ = isVis(j);
        if (!visI && !visJ) return;
        const key = `${i}:${k}`;

        if (edge.kind === 'channelAxis') {
          // 静态缓存不画通道+轴锁：它们由逐锁精灵/随动动态绘制，避免旋转环时整层重建
          if (forCache) return;
          const channelIsI = edge.isChannel;
          const cIdx = channelIsI ? i : j;
          const aIdx = channelIsI ? j : i;
          const kC = channelIsI ? k : kj;
          // 通道+轴锁扣留在轴侧环上：通道侧脱离只松开通道端并解锁轴侧环，通道端松开后仍实色、整锁完整留在轴侧环上，锁扣随轴侧环离开盘面淡出
          if (!isVis(aIdx)) return;
          const alphaA = fadeOf(aIdx);
          const alphaChannel = alphaA;
          const alphaAxis = alphaA;
          // 仅通道+轴锁：通道端脱离/消失后，锁扣作为残留锚留在轴侧环上，随轴侧环刚体绕其环心旋转
          // （通道端绕轴侧环心转到新位置）。轴侧环未松时被 isRingBlocked 固定、ringRot(aIdx)=0；
          // released 后轴侧环才可转，此时锁扣跟手。通道+轴+通道锁不随环转（见下方分支）。
          const axisPoint = centers[aIdx];
          const channelPoint = rotAround(centers[cIdx], axisPoint, ringRot(aIdx));
          const aRot = channelIsI ? channelPoint : axisPoint;
          const bRot = channelIsI ? axisPoint : channelPoint;
          const adx = bRot.x - aRot.x;
          const ady = bRot.y - aRot.y;
          const adist = Math.hypot(adx, ady);
          const aimChannel =
            !!preview &&
            preview.i === cIdx &&
            preview.k === kC &&
            !!frame.alive[cIdx] &&
            !!frame.alive[aIdx] &&
            !(released[cIdx] && released[cIdx][kC]);
          if (aimChannel) {
            const ch = channelPoint;
            const other = axisPoint;
            const ux = adist > 0 ? (other.x - ch.x) / adist : 0;
            const uy = adist > 0 ? (other.y - ch.y) / adist : 0;
            this.drawAimGlow(ch.x + ux * R, ch.y + uy * R, R * 1.15);
          }
          this.drawChannelAxisLock(aRot, bRot, channelIsI, true, true, alphaChannel, alphaAxis, aimChannel);
          return;
        }

        if (edge.kind === 'channelAxisChannel') {
          // 逻辑夹持：只有存活且本端未松开的环才夹着锁（用于 open 淡出判断与拖动预览）。
          const aliveI = !!frame.alive[i];
          const aliveJ = !!frame.alive[j];
          const relI = !!(released[i] && released[i][k]);
          const relJ = !!(released[j] && released[j][kj]);
          const gripI = aliveI && !relI;
          const gripJ = aliveJ && !relJ;
          // 双通道锁的死端（自然脱落或“消除”，无论 released 为 true 还是 false）：只要另一端仍存活，
          // 整把锁完整留在盘上，死端银箍按实色常驻，不受 visI / 死亡动画 fadeOf(i) 影响；
          // 若两端都已松开（!gripI && !gripJ）则照常走 openFade 整条淡出，不因 dead 而常驻。
          const deadI = !aliveI;
          const deadJ = !aliveJ;
          const showI = visI || deadI;
          const showJ = visJ || deadJ;
          let open = 1;
          if (!gripI && !gripJ) {
            open = openFade(key, visI, visJ, dying[i], dying[j]);
            if (open <= 0) return;
          } else {
            this.lockOpenAt.delete(key);
          }
          const alphaI = deadI ? open : fadeOf(i) * (gripI ? 1 : 0.3) * open;
          const alphaJ = deadJ ? open : fadeOf(j) * (gripJ ? 1 : 0.3) * open;
          const coreAlpha =
            (frame.alive[i] || frame.alive[j] ? 1 : Math.min(visI ? fadeOf(i) : 1, visJ ? fadeOf(j) : 1)) * open;
          const aimI = !!preview && preview.i === i && preview.k === k && gripI;
          const aimJ = !!preview && preview.i === j && preview.k === kj && gripJ;
          // 双通道锁两端是夹在环缘上的功能性夹扣，锁方向固定（engine 中锁位不随环转）：
          // 未松开的一端需要玉环转动缺口对准固定锁位，因此这里使用固定的环心几何，
          // 锁扣不随玉环旋转（否则“缺口对准固定方向才解锁、但夹扣已转到别处”会不一致）。
          const a = centers[i];
          const b = centers[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const angle = Math.atan2(dy, dx);
          const rim = this.buckleRim(dist);
          if (aimI || aimJ) {
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            if (aimI) this.drawAimGlow(mx + (dx / dist) * -rim, my + (dy / dist) * -rim, R * 1.2);
            if (aimJ) this.drawAimGlow(mx + (dx / dist) * rim, my + (dy / dist) * rim, R * 1.2);
          }
          this.drawBuckle(
            (a.x + b.x) / 2,
            (a.y + b.y) / 2,
            angle,
            dist,
            showI,
            showJ,
            alphaI,
            alphaJ,
            coreAlpha,
            aimI,
            aimJ,
          );
        }
      });
    });
  }

  /** 游离装饰杆（原版第 3 关粉色弧杆）：不参与玩法，仅按归一化坐标绘制 */
  private drawLooseRods(frame: DrawFrame, forCache: boolean): void {
    const { ctx, prepared, W, H } = this;
    const rods = prepared.looseRods || [];
    if (rods.length === 0) return;
    const fades = forCache ? [] : frame.looseFades || [];
    if (!(frame.alive.some(Boolean) || (frame.deaths && frame.deaths.length > 0) || fades.length > 0)) return;
    const R = this.layout.R;
    const padX = Math.max(14, W * 0.05);
    const padY = Math.max(14, H * 0.04);
    const drawOne = (k: number, alpha: number, dragX: number, dragY: number, dragRot: number): void => {
      const rod = rods[k];
      if (!rod || alpha <= 0) return;
      const style = rod.style ?? 'arc';
      if (style !== 'arc') return;
      const baseX = padX + rod.x * (W - padX * 2);
      const baseY = padY + rod.y * (H - padY * 2);
      const rad = (rod.radius ?? 0.94) * R;
      const a0 = ((rod.start ?? 200) * Math.PI) / 180;
      const a1 = ((rod.end ?? 350) * Math.PI) / 180;
      const rawIdx = rod.color ?? 3;
      const colorIdx = ((rawIdx % PIN_COLORS.length) + PIN_COLORS.length) % PIN_COLORS.length;
      const pc = PIN_COLORS[colorIdx] || PIN_COLORS[3];
      const thick = Math.max(4.8, R * (this.modern ? 0.32 : 0.28));
      // 弧身与银箍共用 alpha 整条渐隐
      ctx.save();
      ctx.globalAlpha *= alpha;
      // 弧身：可旋转 / 平移
      ctx.save();
      ctx.translate(baseX + dragX, baseY + dragY);
      ctx.rotate(dragRot);
      ctx.lineCap = 'round';
      // 深色底 + 投影
      ctx.save();
      ctx.shadowColor = 'rgba(22, 58, 54, 0.3)';
      ctx.shadowBlur = 4.5;
      ctx.shadowOffsetY = 1.8;
      ctx.strokeStyle = pc.dark;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.arc(0, 0, rad, a0, a1);
      ctx.stroke();
      ctx.restore();
      // 渐变主体
      const grad = ctx.createLinearGradient(-rad, -rad, rad, rad);
      grad.addColorStop(0, pc.light);
      grad.addColorStop(0.4, pc.main);
      grad.addColorStop(1, pc.dark);
      ctx.strokeStyle = grad;
      ctx.lineWidth = thick - 1;
      ctx.beginPath();
      ctx.arc(0, 0, rad, a0, a1);
      ctx.stroke();
      // 白色细高光
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = Math.max(1, thick * 0.22);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, rad - thick * 0.22), a0 + 0.04, a1 - 0.04);
      ctx.stroke();
      ctx.restore();
      // 银箍（沿弧切线方向），永远固定在原弧位
      const ca = ((rod.cuffAngle ?? 289) * Math.PI) / 180;
      ctx.save();
      ctx.translate(baseX, baseY);
      ctx.translate(Math.cos(ca) * rad, Math.sin(ca) * rad);
      ctx.rotate(ca + Math.PI / 2);
      this.drawCollar(0, 0, R * (this.modern ? 0.26 : 0.2), R * (this.modern ? 0.33 : 0.34), 1);
      ctx.restore();
      ctx.restore();
    };
    rods.forEach((_, k) => {
      if (frame.looseRemoved && frame.looseRemoved[k]) return;
      const ld = frame.looseDrag && frame.looseDrag.i === k ? frame.looseDrag : null;
      const dragX = ld && typeof ld.dx === 'number' ? ld.dx : 0;
      const dragY = ld && typeof ld.dy === 'number' ? ld.dy : 0;
      const dragRot = ld && typeof ld.rot === 'number' ? ld.rot : (frame.looseRots?.[k] ?? 0);
      drawOne(k, 1, dragX, dragY, dragRot);
    });
    // 消除后的原地渐隐：仍按消除瞬间的旋转角与银箍原位绘制，直至 alpha 归零
    const removed = frame.looseRemoved || [];
    for (const f of fades) {
      if (!removed[f.k]) continue;
      drawOne(f.k, smoothFade(f.t), f.dx ?? 0, f.dy ?? 0, f.rot);
    }
  }

  /** 绘制一枚存活玉环（静态缓存与拖动中的动态环共用，保证画面一致） */
  private drawAliveRing(ring: Prepared['rings'][number], c: { x: number; y: number }, R: number, gapValue: number): void {
    const gapAngle = -Math.PI / 2 + (gapValue * Math.PI) / 2 + (typeof ring.gapOffset === 'number' ? ring.gapOffset : 0) * Math.PI / 180;
    const isMain = ring.type === 1;
    if (ring.shape === 'diamond') {
      this.drawDiamondFrame(c.x, c.y, R, ring.color, 1, 1);
    } else {
      const gTerm =
        this.modern && ring.shape === 'g'
          ? {
              angle: gapAngle + (((ring.pinTilt ?? 0) - (ring.gapOffset ?? 0)) * Math.PI) / 180,
              hub: R * 1.0,
              inner: R * 0.72,
              outer: R * 1.56,
              bar: R * 0.31,
            }
          : undefined;
      this.drawJadeRing(c.x, c.y, R, gapAngle, ring.color, 1, 1, isMain, this.modern, gTerm);
    }
  }

  private ringsLayerKey(frame: DrawFrame): string {
    let key = '';
    for (let i = 0; i < frame.alive.length; i += 1) key += frame.alive[i] ? '1' : '0';
    key += '|';
    for (let i = 0; i < frame.gaps.length; i += 1) key += `${frame.gaps[i]},`;
    return key;
  }

  /** 单枚玉环精灵的半径（含阴影 / 菱形外扩 / G 形臂与圆头留白） */
  private ringSpriteHalf(ring: Prepared['rings'][number], R: number): number {
    const w =
      ring.shape === 'diamond'
        ? R * (this.modern ? 0.39 : 0.35)
        : R * (this.modern ? 0.34 : ring.type === 1 ? 0.40 : 0.38);
    const shadow = R * 0.2 * 2 + R * 0.085;
    let extent: number;
    if (ring.shape === 'diamond') {
      const rad = R * 1.16;
      extent = Math.max(rad + w * 0.42 + Math.max(1, w * 0.09), rad + w * 0.5 + shadow);
    } else if (this.modern && ring.shape === 'g') {
      extent = Math.max(R * 1.56 + w * 0.56, R + w * 0.5 + shadow);
    } else {
      extent = Math.max(R + w * 0.56, R + w * 0.5 + shadow);
    }
    return Math.ceil(extent + 3);
  }

  /** 取第 i 枚玉环当前缺口的精灵；缺口变化时复用同一 canvas 重画，旧精灵内容被清除 */
  private getRingSprite(
    i: number,
    ring: Prepared['rings'][number],
    c: { x: number; y: number },
    R: number,
    gapValue: number,
  ): CachedSprite | null {
    const key = `${gapValue}`;
    const prev = this.ringSprites[i] || null;
    if (prev && prev.key === key) return prev;
    const half = this.ringSpriteHalf(ring, R);
    const sprite = this.renderSprite(prev, key, c.x, c.y, half, half, () => {
      this.drawAliveRing(ring, c, R, gapValue);
    });
    this.ringSprites[i] = sprite;
    return sprite;
  }

  /** 把主环柔光与所有不动的存活玉环画进离屏图层（拖动 / 回弹中的那一枚排除在外） */
  private paintStaticRings(frame: DrawFrame, centers: Array<{ x: number; y: number }>, R: number, skipI: number): void {
    const { prepared } = this;
    prepared.mainIds.forEach((i) => {
      if (!frame.alive[i]) return;
      const c = centers[i];
      const ringColor = prepared.rings[i].color;
      const mainPal = JADE[ringColor] || JADE[6];
      this.drawUnglazedGlow(c.x, c.y, R * 0.95, ringColor === 6 ? '#ffb08a' : mainPal.glow, 0.75);
    });
    prepared.rings.forEach((ring, i) => {
      if (!frame.alive[i] || i === skipI) return;
      const sprite = this.getRingSprite(i, ring, centers[i], R, frame.gaps[i]);
      if (sprite) {
        this.ctx.drawImage(sprite.canvas, sprite.dx, sprite.dy, sprite.dw, sprite.dh);
      } else {
        this.drawAliveRing(ring, centers[i], R, frame.gaps[i]);
      }
    });
  }

  private ensureRingsLayer(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    skipI: number,
  ): HTMLCanvasElement | null {
    const key = this.ringsLayerKey(frame);
    if (this.ringsLayer && this.ringsLayerCtx && key === this.ringsKey && skipI === this.ringsSkip) {
      return this.ringsLayer;
    }
    let layerCtx = this.ringsLayerCtx;
    if (!this.ringsLayer || !layerCtx) {
      const layer = this.createLayer();
      if (!layer) return null;
      this.ringsLayer = layer.canvas;
      this.ringsLayerCtx = layer.ctx;
      layerCtx = layer.ctx;
    } else {
      this.clearLayerCanvas(this.ringsLayer, layerCtx);
    }
    const mainCtx = this.ctx;
    this.ctx = layerCtx;
    try {
      this.paintStaticRings(frame, centers, R, skipI);
    } finally {
      this.ctx = mainCtx;
    }
    this.ringsKey = key;
    this.ringsSkip = skipI;
    return this.ringsLayer;
  }

  private propsLayerKey(frame: DrawFrame): string {
    const parts: string[] = [];
    parts.push(frame.alive.map((v) => (v ? '1' : '0')).join(''));
    parts.push(frame.gaps.map((v) => `${v}`).join(','));
    const released = frame.released || [];
    parts.push(released.map((row) => row.map((v) => (v ? '1' : '0')).join('')).join(';'));
    parts.push((frame.pinReleased || []).map((v) => (v ? '1' : '0')).join(''));
    parts.push((frame.pinRemoved || []).map((v) => (v ? '1' : '0')).join(''));
    parts.push((frame.looseRemoved || []).map((v) => (v ? '1' : '0')).join(''));
    parts.push((frame.pinOffsets || []).map((o) => (o ? `${o.dx},${o.dy}` : '')).join(';'));
    parts.push((frame.looseRots || []).map((v) => `${v}`).join(','));
    // preview 不再进 key：预览高亮在 blit 缓存后动态叠加
    return parts.join('|');
  }

  /** 锁扣 / 玉簪 / 游离弧杆的绘制内容（可画进离屏缓存，也可直接画到主画布） */
  private drawPropsContent(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    dying: Record<number, DeathView>,
    isVis: (i: number) => boolean,
    fadeOf: (r: number) => number,
    now: number,
    forCache: boolean,
  ): void {
    const { prepared } = this;
    // 4. 双锁扣：缺口转到“最后一处锁扣”方向只松开这一端（银箍变淡）；只要还夹着一端玉环，锁扣就留在盘上。
    //    两端都不再夹着玉环时锁扣消失：相连玉环脱落时另一端会顺势松开，所以玉环一脱落，与它相连的锁扣
    //    随之消失（有玉环正在脱落就随它一起淡出；只靠转动松开两端的用短淡出）。
    //    连主环的锁扣始终夹着主环，要等主环结算时才消失。
    const released = frame.released || [];
    const onBoard = (r: number): boolean => isVis(r);
    // 静态缓存不烘焙预览高亮：预览改为 blit 后动态叠加；缓存也不含通道+轴锁（单独精灵/动态绘制）
    const preview = forCache ? null : frame.preview || null;
    if (prepared.lockMode === 'channelAxis') {
      this.drawChannelLocks(frame, centers, R, dying, isVis, fadeOf, now, preview, forCache);
    } else {
      prepared.adj.forEach((list, i) => {
      list.forEach((edge, k) => {
        const j = edge.j;
        if (j <= i) return;
        const kj = this.adjRev[i][k];
        if (kj < 0) return;
        const visI = onBoard(i);
        const visJ = onBoard(j);
        if (!visI && !visJ) return;
        const looseI = prepared.rings[i].type === 0 && !!(released[i] && released[i][k]);
        const looseJ = prepared.rings[j].type === 0 && !!(released[j] && released[j][kj]);

        // 这处锁扣是否还夹着玉环：某一端的玉环存活且这一端没有松开（主环不能转，只要在盘上就一直夹着）
        const gripI = !!frame.alive[i] && !looseI;
        const gripJ = !!frame.alive[j] && !looseJ;
        let open = 1;
        let syncFade = false; // 两端都不再夹环、且有玉环正在脱落：整把锁随脱落环 fadeOf 同步渐隐
        if (!gripI && !gripJ) {
          // 不再夹着任何玉环：整条锁扣淡出。
          // 两端只靠转动松开（无 dying 宿主）时从这一刻起走 220 ms 短淡出；
          // 有玉环正在脱落时随它同步渐隐（锁与环用同一条 smoothFade 曲线），不再被 220 ms 截断。
          const key = `${i}:${k}`;
          const since = this.lockOpenAt.get(key);
          if (since === undefined) this.lockOpenAt.set(key, now);
          const fadeMs = since === undefined ? 1 : smoothFade((now - since) / LOCK_OPEN_MS);
          // R75: 仅在旧淡出尚未结束时才随将死宿主同步渐隐；已过期锁不得因邻环进入 dying 而重新出现。
          syncFade = !!(dying[i] || dying[j]) && fadeMs > 0;
          // 仍记录 lockOpenAt：环消失（430/560 ms）后短淡出窗口早已过，锁不会再闪回。
          open = syncFade ? 1 : fadeMs;
          if (open <= 0) return;
        } else {
          this.lockOpenAt.delete(`${i}:${k}`);
        }

        const a = centers[i];
        const b = centers[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx); // 从环 i 指向环 j
        const rim = this.buckleRim(dist);
        // 某一端的玉环正在脱落时，另一端已顺势松开的银箍从实色渐变到淡色，而不是瞬间变淡
        const settleI = looseI ? Math.max(0.3, visJ ? fadeOf(j) : 0) : 1;
        const settleJ = looseJ ? Math.max(0.3, visI ? fadeOf(i) : 0) : 1;
        let alphaI = fadeOf(i) * settleI * open;
        let alphaJ = fadeOf(j) * settleJ * open;
        // 锁芯：只要还有一端玉环稳稳留在盘上就不动；只剩正在脱落的玉环时随它一起淡出
        let coreAlpha =
          (frame.alive[i] || frame.alive[j] ? 1 : Math.min(visI ? fadeOf(i) : 1, visJ ? fadeOf(j) : 1)) * open;
        if (syncFade) {
          // 整把锁随脱落环同步渐隐：两端银箍与锁芯共用同一个 fadeOf（存活端为 1，取 min 即跟随脱落环），
          // 不再二次乘 fadeOf（临死宿主侧平方会让锁早于环消失），也不套用 0.3 底。
          const lockFade = Math.min(fadeOf(i), fadeOf(j));
          alphaI = lockFade;
          alphaJ = lockFade;
          coreAlpha = lockFade;
        }

        // 拖动预览高亮：被按住的玉环缺口正对着这处“松手就能转开”的锁扣
        const aimI = !!preview && preview.i === i && preview.k === k && !looseI;
        const aimJ = !!preview && preview.i === j && preview.k === kj && !looseJ;
        if (aimI || aimJ) {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          if (aimI) this.drawAimGlow(mx + (dx / dist) * -rim, my + (dy / dist) * -rim, R * 1.2);
          if (aimJ) this.drawAimGlow(mx + (dx / dist) * rim, my + (dy / dist) * rim, R * 1.2);
        }
        this.drawBuckle((a.x + b.x) / 2, (a.y + b.y) / 2, angle, dist, visI, visJ, alphaI, alphaJ, coreAlpha, aimI, aimJ);
      });
    });
    }

    // 5. 玉簪：缺口转到簪头方向后才松开、消失；通道/轴关的长条杆件独立于宿主环保留
    const persistentPin = prepared.lockMode === 'channelAxis';
    const boardVisible = frame.alive.some(Boolean) || !!(frame.deaths && frame.deaths.length > 0);
    prepared.rings.forEach((ring, i) => {
      if (ring.pin < 0) return;
      if (persistentPin) {
        if (!boardVisible) return;
        if (frame.pinRemoved && frame.pinRemoved[i]) return;
      } else {
        if (!isVis(i)) return;
        if (frame.pinReleased && frame.pinReleased[i]) return;
        if (frame.pinRemoved && frame.pinRemoved[i]) return;
      }
      let alpha = 1;
      if (!persistentPin && dying[i]) alpha = smoothFade(dying[i].t);
      const c = centers[i];
      if (preview && preview.i === i && preview.k < 0 && alpha > 0.5) {
        this.drawPinAimGlow(c, R, ring);
        this.drawPinAimOutline(c, R, ring);
      }
      if (frame.pinDrag && frame.pinDrag.i === i) {
        this.drawPin(i, c.x, c.y, R, alpha, frame.pinDrag.dx, frame.pinDrag.dy);
      } else {
        const po = frame.pinOffsets?.[i];
        if (po) this.drawPin(i, c.x, c.y, R, alpha, po.dx, po.dy);
        else this.drawPin(i, c.x, c.y, R, alpha);
      }
    });

    // 5.5 游离装饰杆
    this.drawLooseRods(frame, forCache);
    // 5.6 杆件拉出后的原地渐隐：按消除瞬间的拉出位移绘制，银箍仍留在世界原位（drawPin 既有逻辑）
    if (!forCache && frame.pinFades && frame.pinFades.length) {
      const removed = frame.pinRemoved || [];
      for (const f of frame.pinFades) {
        if (!removed[f.i]) continue;
        const alpha = smoothFade(f.t);
        if (alpha <= 0) continue;
        const c = centers[f.i];
        if (!c) continue;
        this.drawPin(f.i, c.x, c.y, R, alpha, f.dx, f.dy);
      }
    }
  }

  /**
   * 拖动预览高亮（不进静态缓存，随帧叠加）：
   * under=true 画锁扣/玉簪下层的暖金光晕与玉簪金边；under=false 画锁扣银箍的描金边。
   * 条件与几何和 drawPropsContent 完全一致，但只读 lockOpenAt（不改淡出计时）。
   */
  private drawPreviewHighlights(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    dying: Record<number, DeathView>,
    isVis: (i: number) => boolean,
    fadeOf: (r: number) => number,
    now: number,
    under: boolean,
  ): void {
    const preview = frame.preview;
    if (!preview) return;
    const { ctx, prepared } = this;
    const released = frame.released || [];
    const drawBuckleAim = (a: { x: number; y: number }, b: { x: number; y: number }, aimI: boolean, aimJ: boolean): void => {
      if (!aimI && !aimJ) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const rim = this.buckleRim(dist);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (under) {
        if (aimI) this.drawAimGlow(mx + (dx / dist) * -rim, my + (dy / dist) * -rim, R * 1.2);
        if (aimJ) this.drawAimGlow(mx + (dx / dist) * rim, my + (dy / dist) * rim, R * 1.2);
        return;
      }
      const angle = Math.atan2(dy, dx);
      const cw = (this.modern ? 0.24 : 0.33) * R;
      const chh = (this.modern ? 0.31 : 0.37) * R;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      if (aimI) this.strokeAimBox(-rim, 1, cw, chh, chh * 0.5);
      if (aimJ) this.strokeAimBox(rim, 1, cw, chh, chh * 0.5);
      ctx.restore();
    };

    if (prepared.lockMode === 'channelAxis') {
      prepared.adj.forEach((list, i) => {
        list.forEach((edge, k) => {
          const j = edge.j;
          if (j < 0) {
            if (!isVis(i)) return;
            const key = `${i}:${k}`;
            const active = !!frame.alive[i] && !(released[i] && released[i][k]);
            let open = 1;
            if (!active) {
              open = this.openFadeReadOnly(key, now, dying[i], undefined, true, false, fadeOf);
              if (open <= 0) return;
            }
            const aim = preview.i === i && preview.k === k && active;
            if (!aim) return;
            const c = centers[i];
            const ang = -Math.PI / 2 + (edge.dir * Math.PI) / 2;
            if (under) {
              const gx = c.x + Math.cos(ang) * R * 1.02;
              const gy = c.y + Math.sin(ang) * R * 1.02;
              // 外层光晕 + drawSingleChannel 内部银箍前的同位置光晕
              this.drawAimGlow(gx, gy, R * 0.95);
              this.drawAimGlow(gx, gy, R * 0.95);
            } else {
              const alpha = fadeOf(i) * open;
              ctx.save();
              ctx.translate(c.x, c.y);
              ctx.rotate(ang);
              ctx.globalAlpha *= alpha;
              this.strokeAimBox(R * 1.02, 1, R * 0.2, R * 0.34, R * 0.14);
              ctx.restore();
            }
            return;
          }
          if (j <= i) return;
          const kj = this.adjRev[i][k];
          if (kj < 0) return;
          const visI = isVis(i);
          const visJ = isVis(j);
          if (!visI && !visJ) return;
          const key = `${i}:${k}`;

          if (edge.kind === 'channelAxis') {
            const channelIsI = edge.isChannel;
            const cIdx = channelIsI ? i : j;
            const aIdx = channelIsI ? j : i;
            const kC = channelIsI ? k : kj;
            if (!isVis(aIdx)) return;
            const aimChannel =
              preview.i === cIdx &&
              preview.k === kC &&
              !!frame.alive[cIdx] &&
              !!frame.alive[aIdx] &&
              !(released[cIdx] && released[cIdx][kC]);
            if (!aimChannel) return;
            const axisPoint = centers[aIdx];
            const cp = centers[cIdx];
            const ang = this.ringRotation(frame, aIdx);
            let chx = cp.x;
            let chy = cp.y;
            if (ang) {
              const cos = Math.cos(ang);
              const sin = Math.sin(ang);
              const px = cp.x - axisPoint.x;
              const py = cp.y - axisPoint.y;
              chx = axisPoint.x + px * cos - py * sin;
              chy = axisPoint.y + px * sin + py * cos;
            }
            if (under) {
              const dx = axisPoint.x - chx;
              const dy = axisPoint.y - chy;
              const dist = Math.hypot(dx, dy);
              const ux = dist > 0 ? dx / dist : 0;
              const uy = dist > 0 ? dy / dist : 0;
              this.drawAimGlow(chx + ux * R, chy + uy * R, R * 1.15);
            } else {
              const channelPoint = { x: chx, y: chy };
              const aRot = channelIsI ? channelPoint : axisPoint;
              const bRot = channelIsI ? axisPoint : channelPoint;
              const adx = bRot.x - aRot.x;
              const ady = bRot.y - aRot.y;
              const dist = Math.hypot(adx, ady);
              const rim = this.buckleRim(dist);
              const cw = (this.modern ? 0.24 : 0.33) * R;
              const chh = (this.modern ? 0.31 : 0.37) * R;
              const cxLocal = channelIsI ? -rim : rim;
              const alphaChannel = fadeOf(aIdx);
              ctx.save();
              ctx.translate((aRot.x + bRot.x) / 2, (aRot.y + bRot.y) / 2);
              ctx.rotate(Math.atan2(ady, adx));
              this.strokeAimBox(cxLocal, alphaChannel, cw, chh, chh * 0.5);
              ctx.restore();
            }
            return;
          }

          if (edge.kind === 'channelAxisChannel') {
            const aliveI = !!frame.alive[i];
            const aliveJ = !!frame.alive[j];
            const relI = !!(released[i] && released[i][k]);
            const relJ = !!(released[j] && released[j][kj]);
            const gripI = aliveI && !relI;
            const gripJ = aliveJ && !relJ;
            if (!gripI && !gripJ) {
              const open = this.openFadeReadOnly(key, now, dying[i], dying[j], visI, visJ, fadeOf);
              if (open <= 0) return;
            }
            const aimI = preview.i === i && preview.k === k && gripI;
            const aimJ = preview.i === j && preview.k === kj && gripJ;
            drawBuckleAim(centers[i], centers[j], aimI, aimJ);
          }
        });
      });
    } else {
      prepared.adj.forEach((list, i) => {
        list.forEach((edge, k) => {
          const j = edge.j;
          if (j <= i) return;
          const kj = this.adjRev[i][k];
          if (kj < 0) return;
          const visI = isVis(i);
          const visJ = isVis(j);
          if (!visI && !visJ) return;
          const looseI = prepared.rings[i].type === 0 && !!(released[i] && released[i][k]);
          const looseJ = prepared.rings[j].type === 0 && !!(released[j] && released[j][kj]);
          const gripI = !!frame.alive[i] && !looseI;
          const gripJ = !!frame.alive[j] && !looseJ;
          if (!gripI && !gripJ) {
            const open = this.openFadeReadOnly(`${i}:${k}`, now, dying[i], dying[j], visI, visJ, fadeOf);
            if (open <= 0) return;
          }
          const aimI = preview.i === i && preview.k === k && !looseI;
          const aimJ = preview.i === j && preview.k === kj && !looseJ;
          drawBuckleAim(centers[i], centers[j], aimI, aimJ);
        });
      });
    }

    // 玉簪预览：光晕与根部金边都在玉簪下层（与原绘制顺序一致），只在 under 阶段画
    if (!under) return;
    const persistentPin = prepared.lockMode === 'channelAxis';
    const boardVisible = frame.alive.some(Boolean) || !!(frame.deaths && frame.deaths.length > 0);
    prepared.rings.forEach((ring, i) => {
      if (ring.pin < 0) return;
      if (persistentPin) {
        if (!boardVisible) return;
        if (frame.pinRemoved && frame.pinRemoved[i]) return;
      } else {
        if (!isVis(i)) return;
        if (frame.pinReleased && frame.pinReleased[i]) return;
        if (frame.pinRemoved && frame.pinRemoved[i]) return;
      }
      if (preview.i !== i || preview.k >= 0) return;
      let alpha = 1;
      if (!persistentPin && dying[i]) alpha = Math.max(0, 1 - dying[i].t * 1.45);
      if (alpha <= 0.5) return;
      const c = centers[i];
      this.drawPinAimGlow(c, R, ring);
      this.drawPinAimOutline(c, R, ring);
    });
  }

  /** 通道+轴锁：静止时贴逐锁精灵，锚在旋转环上的残留锁逐帧按实时旋转角单独绘制 */
  private drawChannelAxisLocksCached(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    rotateI: number,
    isVis: (i: number) => boolean,
    fadeOf: (r: number) => number,
  ): void {
    if (this.channelAxisLocks.length === 0) return;
    for (let idx = 0; idx < this.channelAxisLocks.length; idx += 1) {
      const lock = this.channelAxisLocks[idx];
      if (!isVis(lock.aIdx)) continue;
      const alphaA = fadeOf(lock.aIdx);
      const alphaChannel = alphaA;
      const alphaAxis = alphaA;
      const moving = rotateI >= 0 && lock.aIdx === rotateI && !!frame.alive[rotateI];
      const axisPoint = centers[lock.aIdx];
      const cp = centers[lock.cIdx];
      // 残留锁随轴侧玉环刚体旋转：既包含拖动中的实时角度，也包含轴侧环已转过的累计缺口角
      const ang = this.ringRotation(frame, lock.aIdx);
      let channelPoint = cp;
      if (ang) {
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const px = cp.x - axisPoint.x;
        const py = cp.y - axisPoint.y;
        channelPoint = { x: axisPoint.x + px * cos - py * sin, y: axisPoint.y + px * sin + py * cos };
      }
      const a = lock.channelIsI ? channelPoint : axisPoint;
      const b = lock.channelIsI ? axisPoint : channelPoint;
      if (moving) {
        this.drawChannelAxisLock(a, b, lock.channelIsI, true, true, alphaChannel, alphaAxis, false);
        continue;
      }
      const key = `${ang}|${alphaChannel}`;
      const prev = this.axisLockSprites[idx] || null;
      let sprite = prev && prev.key === key ? prev : null;
      if (!sprite) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const rim = this.buckleRim(dist);
        const cw = (this.modern ? 0.24 : 0.33) * R;
        const chh = (this.modern ? 0.31 : 0.37) * R;
        const r = (this.modern ? 0.24 : 0.28) * R;
        const halfL = rim + Math.max(cw * 1.8, r * 2.25) + 4;
        const halfP = Math.max(chh * 1.8, r * 2.25) + 4;
        const cosA = dist > 0 ? Math.abs(dx) / dist : 1;
        const sinA = dist > 0 ? Math.abs(dy) / dist : 0;
        const halfW = cosA * halfL + sinA * halfP;
        const halfH = sinA * halfL + cosA * halfP;
        sprite = this.renderSprite(prev, key, (a.x + b.x) / 2, (a.y + b.y) / 2, halfW, halfH, () => {
          this.drawChannelAxisLock(a, b, lock.channelIsI, true, true, alphaChannel, alphaAxis, false);
        });
        this.axisLockSprites[idx] = sprite;
      }
      if (sprite) {
        this.ctx.drawImage(sprite.canvas, sprite.dx, sprite.dy, sprite.dw, sprite.dh);
      } else {
        this.drawChannelAxisLock(a, b, lock.channelIsI, true, true, alphaChannel, alphaAxis, false);
      }
    }
  }

  /** 锁扣 / 玉簪层：静止帧走离屏缓存，有淡出、死亡动画、杆件拖动时逐帧重画 */
  private drawProps(
    frame: DrawFrame,
    centers: Array<{ x: number; y: number }>,
    R: number,
    dying: Record<number, DeathView>,
    isVis: (i: number) => boolean,
    fadeOf: (r: number) => number,
    now: number,
    rotateI: number,
  ): void {
    const pendingLockFade = this.hasPendingLockFade(now);
    const animated =
      !!(frame.deaths && frame.deaths.length > 0) ||
      !!frame.pinDrag ||
      !!frame.looseDrag ||
      !!(frame.pinFades && frame.pinFades.length > 0) ||
      !!(frame.looseFades && frame.looseFades.length > 0) ||
      pendingLockFade;
    if (animated) {
      // R74: 淡出期间缓存可能已把 openFade 首次 fadeMs=1 的实色锁烘焙进去
      //（R73 实时松开后 released 变化使 propsLayerKey 变化，当帧 hasPendingLockFade 仍为 false 而重建缓存）。
      // 必须失效缓存 key（propsLayer 画布仍复用只重绘），否则淡出结束后下一帧会 blit 旧缓存、幽灵锁复现至松手。
      if (pendingLockFade) this.propsKey = '';
      this.drawPropsContent(frame, centers, R, dying, isVis, fadeOf, now, false);
      return;
    }
    const key = this.propsLayerKey(frame);
    if (!this.propsLayer || !this.propsLayerCtx || key !== this.propsKey) {
      let layerCtx = this.propsLayerCtx;
      if (!this.propsLayer || !layerCtx) {
        const layer = this.createLayer();
        if (!layer) {
          this.drawPropsContent(frame, centers, R, dying, isVis, fadeOf, now, false);
          return;
        }
        this.propsLayer = layer.canvas;
        this.propsLayerCtx = layer.ctx;
        layerCtx = layer.ctx;
      } else {
        this.clearLayerCanvas(this.propsLayer, layerCtx);
      }
      const mainCtx = this.ctx;
      this.ctx = layerCtx;
      try {
        this.drawPropsContent(frame, centers, R, dying, isVis, fadeOf, now, true);
      } finally {
        this.ctx = mainCtx;
      }
      this.propsKey = key;
    }
    // 预览高亮与随动残留锁不进静态缓存：缓存前画下层光晕/玉簪高亮与通道+轴锁，blit 后再叠锁扣描金边
    this.drawPreviewHighlights(frame, centers, R, dying, isVis, fadeOf, now, true);
    this.drawChannelAxisLocksCached(frame, centers, R, rotateI, isVis, fadeOf);
    const propsLayer = this.propsLayer;
    if (propsLayer) this.blitLayer(propsLayer);
    this.drawPreviewHighlights(frame, centers, R, dying, isVis, fadeOf, now, false);
  }

  draw(frame: DrawFrame): void {
    const { ctx, prepared, W, H } = this;
    const { centers, R } = this.layout;
    ctx.clearRect(0, 0, W, H);

    this.drawBoardBackground();

    const dying: Record<number, DeathView> = {};
    (frame.deaths || []).forEach((d) => {
      dying[d.i] = d;
    });
    const isVis = (i: number): boolean => !!frame.alive[i] || dying[i] !== undefined;

    // 1. 光环类
    if (frame.targets && frame.targets.active) {
      const targets = frame.targets;
      const pulse = 0.5 + 0.5 * Math.sin(targets.progress * Math.PI * 2);
      prepared.jadeIds.forEach((i) => {
        if (!frame.alive[i]) return;
        const c = centers[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.strokeStyle = `rgba(233, 143, 92, ${0.32 + pulse * 0.26})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
        ctx.lineDashOffset = -targets.progress * 18;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }
    if (frame.hint && frame.hint.i >= 0 && frame.alive[frame.hint.i]) {
      const c = centers[frame.hint.i];
      this.drawHalo(c.x, c.y, R, frame.hint.progress, '#f0ae3c', true, frame.hint.dir);
    }
    // R59：玉环脱落不再画放大光环，改为原地平滑渐隐（见下方「正在脱落的玉环」）

    // 2. 存活玉环：主环柔光与不动的玉环走离屏缓存，拖动 / 回弹中的那一枚逐帧单独绘制
    //    拖动刚开始 / 仅轻点（角度还没变化）时不把环从静态缓存里拆出来，避免无谓重建缓存。
    let rotateI = -1;
    let rotateGapValue = 0;
    if (frame.rotate && frame.rotate.i >= 0 && frame.rotate.i < prepared.rings.length) {
      const ri = frame.rotate.i;
      const gapValue = lerp(frame.rotate.from, frame.rotate.to, easeOutCubic(frame.rotate.t));
      if (frame.alive[ri] && Math.abs(gapValue - frame.gaps[ri]) > 1e-6) {
        rotateI = ri;
        rotateGapValue = gapValue;
      }
    }
    const ringsLayer = this.ensureRingsLayer(frame, centers, R, rotateI);
    // 注意：rotateI 变化只重合成精灵层（不重画矢量环）
    if (ringsLayer) {
      this.blitLayer(ringsLayer);
    } else {
      this.paintStaticRings(frame, centers, R, rotateI);
    }
    if (rotateI >= 0) {
      this.drawAliveRing(prepared.rings[rotateI], centers[rotateI], R, rotateGapValue);
    }

    // 3. 正在脱落的玉环：原地平滑渐隐（保持原尺寸 / 位置，不放大、不发光、不喷粒子）
    (frame.deaths || []).forEach((d) => {
      const ring = prepared.rings[d.i];
      const c = centers[d.i];
      const alpha = smoothFade(d.t);
      const gapAngle = -Math.PI / 2 + (frame.gaps[d.i] * Math.PI) / 2 + (typeof ring.gapOffset === 'number' ? ring.gapOffset : 0) * Math.PI / 180;
      if (ring.shape === 'diamond') {
        this.drawDiamondFrame(c.x, c.y, R, ring.color, alpha, 1);
      } else {
        const gTerm =
          this.modern && ring.shape === 'g'
            ? {
                angle: gapAngle + (((ring.pinTilt ?? 0) - (ring.gapOffset ?? 0)) * Math.PI) / 180,
                hub: R * 1.0,
                inner: R * 0.72,
                outer: R * 1.56,
                bar: R * 0.31,
              }
            : undefined;
        this.drawJadeRing(c.x, c.y, R, gapAngle, ring.color, alpha, 1, ring.type === 1, this.modern, gTerm);
      }
    });

    // 4-5.5 锁扣 / 玉簪 / 游离弧杆：静止帧走离屏缓存，动画 / 淡出 / 拖动时逐帧重画
    const now = frame.now ?? 0;
    // 随环脱落消失的锁与环用同一条淡出曲线，保证不早于环消失；R50/R53 死端实色常驻仍由各分支自行处理
    const fadeOf = (r: number): number => {
      const d = dying[r];
      return d ? smoothFade(d.t) : 1;
    };
    this.drawProps(frame, centers, R, dying, isVis, fadeOf, now, rotateI);

    // 6. 粒子
    (frame.particles || []).forEach((p) => this.drawParticle(p));

    // 7. 连锁飘字
    (frame.texts || []).forEach((t) => this.drawFloatText(t));
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  if (!hex || hex[0] !== '#') return `rgba(255,255,255,${alpha})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const num = parseInt(h, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
