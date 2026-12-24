/**
 * 牵绳取糖 · 程序化 Canvas2D 舞台绘制（「星夜甜品铺」原创主题）
 *
 * 静态夜空 / 星点 / 灯笼 / 甜品柜台 / 舞台边框缓存到离屏画布，只在 resize 时重画；
 * 每帧只画动态内容（糖星、绳、团仔、软糖、粒子、横幅）。全部程序化绘制，无外部图片/字体。
 */
import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH, type LevelDef } from './levels';

export type Phase = 'ready' | 'intro' | 'playing' | 'winOverlay' | 'failOverlay' | 'ended';
export type LevelStatus = 'playing' | 'won' | 'failed';
export type FlashKind = 'none' | 'fail' | 'win';

export interface RopeRuntime {
  readonly ax: number;
  readonly ay: number;
  readonly l0: number;
  readonly maxLen: number;
  readonly colorIndex: number;
  cut: boolean;
  cutX: number;
  cutY: number;
  cutCandyX: number;
  cutCandyY: number;
}

export interface StarRuntime {
  readonly x: number;
  readonly y: number;
  collected: boolean;
  readonly phase: number;
}

export interface Remnant {
  /** 0 = 锚点侧残段；1 = 糖果侧残段 */
  readonly kind: 0 | 1;
  readonly ax: number;
  readonly ay: number;
  readonly cutX: number;
  readonly cutY: number;
  readonly candyX: number;
  readonly candyY: number;
  readonly colorIndex: number;
  age: number;
  readonly maxAge: number;
}

export interface Particle {
  active: boolean;
  /** 0 = 星点；1 = 纤维；2 = 彩纸 */
  kind: 0 | 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rot: number;
  vr: number;
  /** PARTICLE_COLORS 下标 */
  color: number;
}

export interface FloatText {
  active: boolean;
  text: string;
  x: number;
  y: number;
  age: number;
  life: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface PegRuntime {
  readonly x: number;
  readonly y: number;
  pulse: number;
  cooldown: number;
}

export interface Banner {
  kind: 'intro' | 'win' | 'fail';
  title: string;
  sub: string;
  stars: number;
  age: number;
  duration: number;
}

export interface DrawState {
  level: LevelDef;
  candyX: number;
  candyY: number;
  candyRot: number;
  candyVx: number;
  candyVisible: boolean;
  ropes: readonly RopeRuntime[];
  stars: readonly StarRuntime[];
  remnants: readonly Remnant[];
  particles: readonly Particle[];
  floats: readonly FloatText[];
  trail: readonly TrailPoint[];
  pegs: readonly PegRuntime[];
  banner: Banner | null;
  phase: Phase;
  levelStatus: LevelStatus;
  levelStars: number;
  attempts: number;
  time: number;
  shake: number;
  flash: number;
  flashKind: FlashKind;
  mouthEat: number;
  pointerActive: boolean;
}

export interface StageLayout {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly originX: number;
  readonly originY: number;
  readonly stageW: number;
  readonly stageH: number;
  readonly landscape: boolean;
}

export const TRAIL_LIFE = 0.18;

const TAU = Math.PI * 2;
const FONT_STACK = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const PARTICLE_COLORS = ['#ffd96b', '#b9bec8', '#fff1d6', '#f08ac2', '#ff7b8a', '#b45cd6'];
const FIBER_COLORS: readonly [string, string] = ['#9aa0ab', '#c9ced7'];
const HOLE_OFFSETS: readonly (readonly [number, number])[] = [
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
];
const ROPE_COLORS = [
  { outline: '#26242d', base: '#7b808a', dark: '#5a5f69', light: '#d5d8e0' },
  { outline: '#26242d', base: '#868a92', dark: '#646870', light: '#dfe2e8' },
];
const SIDES = [-1, 1] as const;
const BUDDY_PUFFS: readonly (readonly [number, number, number])[] = [
  [0, 2, 60],
  [-44, 16, 34],
  [44, 16, 34],
  [-24, 38, 32],
  [24, 38, 32],
  [-28, -28, 32],
  [28, -28, 32],
];
const BUDDY_FROST: readonly (readonly [number, number, number])[] = [
  [-52, -8, 2.6],
  [50, -2, 2.2],
  [-36, 34, 1.8],
  [42, 36, 2.0],
  [10, 48, 1.6],
];
const CANDY_DOTS: readonly (readonly [number, number, number])[] = [
  [13, -12, 1.5],
  [-4, 16, 1.3],
  [17, 8, 1.1],
];
const STAR_PX = new Float64Array(10);
const STAR_PY = new Float64Array(10);

/** 按视口尺寸算 9:16 舞台的等比 contain 布局（桌面、手机竖屏、手机横屏各自留白） */
export function computeLayout(width: number, height: number): StageLayout {
  const landscape = width >= height;
  let topInset: number;
  let bottomInset: number;
  let sideInset: number;
  if (!landscape) {
    // 手机竖屏：HUD 下方铺满宽度，底部给拇指留出空间
    topInset = 104;
    bottomInset = 44;
    sideInset = 4;
  } else if (height < 520) {
    // 手机横屏：顶栏 + HUD 收窄后尽量给舞台留高度，左右留夜空
    topInset = 96;
    bottomInset = 6;
    sideInset = 12;
  } else {
    // 桌面：舞台高度约 600–640，底部避开外壳键盘提示
    topInset = 44;
    bottomInset = 34;
    sideInset = 16;
  }
  const availW = Math.max(80, width - sideInset * 2);
  const availH = Math.max(120, height - topInset - bottomInset);
  const scale = Math.max(0.05, Math.min(availW / STAGE_WIDTH, availH / STAGE_HEIGHT));
  const stageW = STAGE_WIDTH * scale;
  const stageH = STAGE_HEIGHT * scale;
  const originX = (width - stageW) / 2;
  const originY = topInset + (availH - stageH) / 2;
  return { width, height, scale, originX, originY, stageW, stageH, landscape };
}

/** 绳的折线采样：锚点 → 糖果 8 段（松弛时向下垂一点，绷紧时是直线） */
export function sampleRope(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  l0: number,
  outX: Float64Array,
  outY: Float64Array,
): void {
  const dist = Math.hypot(cx - ax, cy - ay);
  const sag = Math.max(0, l0 - dist) * 0.35;
  const mx = (ax + cx) / 2;
  const my = (ay + cy) / 2 + sag * 2;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const u = 1 - t;
    outX[i] = u * u * ax + 2 * u * t * mx + t * t * cx;
    outY[i] = u * u * ay + 2 * u * t * my + t * t * cy;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

/** 胖乎乎圆角五角星路径（星角与内凹都用二次贝塞尔圆滑） */
function starPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  rotation: number,
): void {
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = rotation - Math.PI / 2 + (i * Math.PI) / 5;
    STAR_PX[i] = cx + Math.cos(angle) * r;
    STAR_PY[i] = cy + Math.sin(angle) * r;
  }
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const prev = (i + 9) % 10;
    const next = (i + 1) % 10;
    const round = i % 2 === 0 ? 0.42 : 0.32;
    const ax = STAR_PX[i] + (STAR_PX[prev] - STAR_PX[i]) * round;
    const ay = STAR_PY[i] + (STAR_PY[prev] - STAR_PY[i]) * round;
    const bx = STAR_PX[i] + (STAR_PX[next] - STAR_PX[i]) * round;
    const by = STAR_PY[i] + (STAR_PY[next] - STAR_PY[i]) * round;
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
    ctx.quadraticCurveTo(STAR_PX[i], STAR_PY[i], bx, by);
  }
  ctx.closePath();
}

/** 团仔云朵身体的多个圆团合并路径 */
function traceBuddyBody(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  expand: number,
): void {
  ctx.beginPath();
  for (const [ox, oy, pr] of BUDDY_PUFFS) {
    const r = pr + expand;
    ctx.moveTo(bx + ox + r, by + oy);
    ctx.arc(bx + ox, by + oy, r, 0, TAU);
  }
}

/** 圆润立体糖星：暖金渐变 + 厚描边 + 内部亮面 + 接触阴影 + 柔光晕 */
function drawGlossyStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  rotation: number,
  glowStrength: number,
): void {
  const inner = outer * 0.56;

  if (glowStrength > 0.001) {
    const glowR = outer * 2.15;
    const glow = ctx.createRadialGradient(cx, cy, outer * 0.25, cx, cy, glowR);
    glow.addColorStop(0, `rgba(255,221,120,${(0.42 * glowStrength).toFixed(3)})`);
    glow.addColorStop(0.55, `rgba(255,196,84,${(0.16 * glowStrength).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(255,196,84,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, TAU);
    ctx.fill();
  }

  // 底部接触阴影
  ctx.fillStyle = 'rgba(72,34,16,0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + outer * 0.46, outer * 0.62, outer * 0.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(48,20,10,0.14)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + outer * 0.52, outer * 0.36, outer * 0.11, 0, 0, TAU);
  ctx.fill();

  // 软糖星主体：左上奶油亮 → 右下暖橙琥珀
  starPath(ctx, cx, cy, outer, inner, rotation);
  const fill = ctx.createLinearGradient(
    cx - outer * 0.62,
    cy - outer * 0.72,
    cx + outer * 0.55,
    cy + outer * 0.7,
  );
  fill.addColorStop(0, '#fff9d6');
  fill.addColorStop(0.3, '#ffe88f');
  fill.addColorStop(0.66, '#ffc94f');
  fill.addColorStop(1, '#e8962c');
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8f4a16';
  ctx.lineWidth = Math.max(2.4, outer * 0.145);
  ctx.stroke();
  ctx.restore();

  // 内部同心亮面与暗部
  ctx.save();
  starPath(ctx, cx, cy, outer, inner, rotation);
  ctx.clip();
  const sheen = ctx.createRadialGradient(
    cx - outer * 0.26,
    cy - outer * 0.3,
    outer * 0.04,
    cx - outer * 0.12,
    cy - outer * 0.16,
    outer * 1.02,
  );
  sheen.addColorStop(0, 'rgba(255,254,240,0.82)');
  sheen.addColorStop(0.32, 'rgba(255,244,200,0.34)');
  sheen.addColorStop(0.68, 'rgba(255,208,112,0)');
  sheen.addColorStop(1, 'rgba(188,94,20,0.3)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - outer * 1.15, cy - outer * 1.15, outer * 2.3, outer * 2.3);
  ctx.restore();

  // 高光斑（左上主高光 + 小反光）
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.beginPath();
  ctx.ellipse(
    cx - outer * 0.24,
    cy - outer * 0.3,
    outer * 0.2,
    outer * 0.11,
    -0.62,
    0,
    TAU,
  );
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.beginPath();
  ctx.arc(cx - outer * 0.02, cy - outer * 0.47, outer * 0.065, 0, TAU);
  ctx.fill();

  // 内圈柔光边
  starPath(ctx, cx, cy, outer * 0.84, inner * 0.84, rotation);
  ctx.strokeStyle = 'rgba(255,247,206,0.52)';
  ctx.lineWidth = Math.max(1.2, outer * 0.052);
  ctx.stroke();
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.restore();
}

function drawOuterLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  body: string,
): void {
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  glow.addColorStop(0, 'rgba(255,207,139,0.22)');
  glow.addColorStop(1, 'rgba(255,207,139,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,241,214,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - r);
  ctx.stroke();
  ctx.fillStyle = '#8a5a4a';
  ctx.fillRect(x - r * 0.42, y - r * 1.18, r * 0.84, r * 0.24);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.9, r * 1.08, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(138,90,74,0.4)';
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x - r * 0.28, y, x, y + r);
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.28, y, x, y + r);
  ctx.stroke();
  ctx.fillStyle = '#ffcf8b';
  ctx.beginPath();
  ctx.arc(x, y + r * 1.34, r * 0.16, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 舞台内的悬挂灯笼（逻辑坐标，画在缓存背景里） */
function drawStageLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.6);
  glow.addColorStop(0, 'rgba(255,207,139,0.26)');
  glow.addColorStop(1, 'rgba(255,207,139,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,241,214,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - r * 1.2);
  ctx.stroke();
  ctx.fillStyle = '#8a5a4a';
  ctx.fillRect(x - r * 0.42, y - r * 1.22, r * 0.84, r * 0.26);
  const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, 2, x, y, r * 1.1);
  body.addColorStop(0, '#fff3d4');
  body.addColorStop(0.55, '#ffcf8b');
  body.addColorStop(1, '#e89a58');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.9, r * 1.08, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(138,90,74,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x - r * 0.28, y, x, y + r);
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.28, y, x, y + r);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(138,90,74,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.05);
  ctx.lineTo(x, y + r * 1.55);
  ctx.stroke();
  ctx.fillStyle = '#ffcf8b';
  ctx.beginPath();
  ctx.arc(x, y + r * 1.66, r * 0.16, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawJar(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  variant: number,
): void {
  ctx.save();
  roundRectPath(ctx, x - 31, baseY - 76, 62, 76, 16);
  ctx.fillStyle = 'rgba(255,241,214,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,241,214,0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();
  roundRectPath(ctx, x - 22, baseY - 88, 44, 14, 6);
  ctx.fillStyle = 'rgba(255,241,214,0.16)';
  ctx.fill();
  const colors = variant === 0 ? ['#e77bb8', '#ffd96b', '#c3c8d2'] : ['#c3c8d2', '#ffc2b0', '#ffd96b'];
  for (let i = 0; i < 3; i++) {
    const lx = x - 16 + i * 16;
    ctx.strokeStyle = 'rgba(255,241,214,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, baseY - 8);
    ctx.lineTo(lx, baseY - 42 - i * 6);
    ctx.stroke();
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(lx, baseY - 48 - i * 6, 8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 甜品铺柜台（地面线 y = 1200） */
function drawCounter(ctx: CanvasRenderingContext2D): void {
  const body = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  body.addColorStop(0, '#3a2759');
  body.addColorStop(1, '#1b1133');
  ctx.fillStyle = body;
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);

  ctx.fillStyle = '#f7e6c8';
  ctx.fillRect(0, GROUND_Y - 6, STAGE_WIDTH, 10);
  for (let x = 18; x <= STAGE_WIDTH; x += 36) {
    ctx.beginPath();
    ctx.arc(x, GROUND_Y + 4, 17, 0, Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, GROUND_Y - 6, STAGE_WIDTH, 3);

  for (let x = 40; x < STAGE_WIDTH; x += 80) {
    ctx.fillStyle = (x / 80) % 2 < 1 ? '#e77bb8' : '#b9bec8';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(x, GROUND_Y + 36, 5, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,241,214,0.10)';
  ctx.lineWidth = 2;
  for (let x = 180; x <= 540; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 18);
    ctx.lineTo(x, STAGE_HEIGHT);
    ctx.stroke();
  }
  drawJar(ctx, 74, GROUND_Y - 6, 0);
  drawJar(ctx, STAGE_WIDTH - 74, GROUND_Y - 6, 1);
}

interface Twinkle {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export class CanvasRenderer {
  readonly canvas: HTMLCanvasElement;
  layout: StageLayout;

  private readonly c2d: CanvasRenderingContext2D;
  private readonly bg: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly twinkles: Twinkle[] = [];
  private readonly rx = new Float64Array(9);
  private readonly ry = new Float64Array(9);
  private readonly hx = new Float64Array(9);
  private readonly hy = new Float64Array(9);
  private dpr = 1;
  private bgKey = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cr-stage';
    this.canvas.setAttribute('aria-hidden', 'true');
    const c2d = this.canvas.getContext('2d');
    if (!c2d) throw new Error('浏览器不支持 2D canvas');
    this.c2d = c2d;

    this.bg = document.createElement('canvas');
    const bgCtx = this.bg.getContext('2d');
    if (!bgCtx) throw new Error('浏览器不支持 2D canvas');
    this.bgCtx = bgCtx;

    this.layout = computeLayout(1, 1);
    const rand = mulberry32(0x77aa11);
    for (let i = 0; i < 16; i++) {
      this.twinkles.push({
        x: 30 + rand() * 660,
        y: 60 + rand() * 1060,
        r: 1.1 + rand() * 1.8,
        phase: rand() * TAU,
      });
    }
  }

  /** 把舞台叠层插到 WebGL 画布之后、外壳 HUD / 面板之前 */
  attach(after: HTMLCanvasElement): void {
    const parent = after.parentElement;
    if (parent) parent.insertBefore(this.canvas, after.nextSibling);
  }

  removeDom(): void {
    this.canvas.remove();
  }

  resize(width: number, height: number, devicePixelRatio: number): StageLayout {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 1), 2);
    this.dpr = ratio;
    this.layout = computeLayout(w, h);
    const pw = Math.max(1, Math.round(w * ratio));
    const ph = Math.max(1, Math.round(h * ratio));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    if (this.bg.width !== pw || this.bg.height !== ph) {
      this.bg.width = pw;
      this.bg.height = ph;
    }
    this.paintBackground();
    return this.layout;
  }

  draw(state: DrawState): void {
    const ctx = this.c2d;
    const layout = this.layout;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, 0, 0);

    ctx.setTransform(dpr * layout.scale, 0, 0, dpr * layout.scale, dpr * layout.originX, dpr * layout.originY);
    ctx.save();
    roundRectPath(ctx, 0, 0, STAGE_WIDTH, STAGE_HEIGHT, 28);
    ctx.clip();

    if (state.shake > 0.001) {
      const amount = state.shake * state.shake * 9;
      ctx.translate((Math.random() - 0.5) * 2 * amount, (Math.random() - 0.5) * 2 * amount);
    }

    this.drawTwinkles(ctx, state.time);
    this.drawHazards(ctx, state);
    this.drawRemnants(ctx, state);
    this.drawRopes(ctx, state);

    for (const rope of state.ropes) {
      const dx = state.candyX - rope.ax;
      const dy = state.candyY - rope.ay;
      const taut = !rope.cut && Math.hypot(dx, dy) > rope.l0 * 1.02;
      this.drawAnchor(ctx, rope.ax, rope.ay, rope.colorIndex, taut);
    }

    for (const star of state.stars) {
      if (!star.collected) this.drawStar(ctx, star, state.time);
    }

    this.drawBuddy(ctx, state);
    if (state.candyVisible) this.drawCandy(ctx, state);
    this.drawParticles(ctx, state.particles);
    this.drawFloats(ctx, state.floats);
    this.drawTrail(ctx, state);

    if (state.flash > 0 && state.flashKind !== 'none') {
      ctx.fillStyle =
        state.flashKind === 'fail'
          ? `rgba(255,123,138,${(state.flash * 0.22).toFixed(3)})`
          : `rgba(255,217,107,${(state.flash * 0.16).toFixed(3)})`;
      ctx.fillRect(-40, -40, STAGE_WIDTH + 80, STAGE_HEIGHT + 80);
    }

    if (state.banner) this.drawBanner(ctx, state.banner);
    ctx.restore();
  }

  // ---------- 静态背景（缓存） ----------

  private paintBackground(): void {
    const layout = this.layout;
    const key = `${layout.width}x${layout.height}@${this.dpr}`;
    if (this.bgKey === key) return;
    this.bgKey = key;

    const ctx = this.bgCtx;
    const w = layout.width;
    const h = layout.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.bg.width, this.bg.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 整页夜空
    const page = ctx.createLinearGradient(0, 0, 0, h);
    page.addColorStop(0, '#0b0920');
    page.addColorStop(0.45, '#171333');
    page.addColorStop(1, '#241a47');
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, w, h);

    let glow = ctx.createRadialGradient(w * 0.1, h * 0.32, 0, w * 0.1, h * 0.32, Math.max(w, h) * 0.45);
    glow.addColorStop(0, 'rgba(255,207,139,0.12)');
    glow.addColorStop(1, 'rgba(255,207,139,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    glow = ctx.createRadialGradient(w * 0.9, h * 0.42, 0, w * 0.9, h * 0.42, Math.max(w, h) * 0.42);
    glow.addColorStop(0, 'rgba(180,92,214,0.12)');
    glow.addColorStop(1, 'rgba(180,92,214,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 远星点
    const rand = mulberry32(0x5eedc0de);
    for (let i = 0; i < 90; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 0.5 + rand() * 1.4;
      const alpha = 0.15 + rand() * 0.55;
      ctx.fillStyle = `rgba(255,244,214,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (i % 11 === 0) drawSparkle(ctx, x, y, r * 4, 'rgba(255,244,214,0.35)');
    }

    const sx = layout.originX;
    const sy = layout.originY;
    const sw = layout.stageW;
    const sh = layout.stageH;
    const radius = Math.max(10, 28 * layout.scale);

    // 舞台两侧的大灯笼（桌面 / 横屏留白时）
    const sideSpace = Math.min(sx, w - (sx + sw));
    if (sideSpace > 90) {
      drawOuterLantern(ctx, sx * 0.5, h * 0.24, Math.min(52, sideSpace * 0.26), '#ffcf8b');
      drawOuterLantern(ctx, w - sx * 0.5, h * 0.32, Math.min(44, sideSpace * 0.22), '#ffb7c9');
      drawOuterLantern(ctx, sx * 0.46, h * 0.68, Math.min(38, sideSpace * 0.2), '#ffe1a8');
      drawOuterLantern(ctx, w - sx * 0.46, h * 0.7, Math.min(48, sideSpace * 0.24), '#ffcf8b');
    }

    // 舞台面板外发光
    ctx.save();
    ctx.shadowColor = 'rgba(196,201,212,0.16)';
    ctx.shadowBlur = 34;
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.fillStyle = '#171333';
    ctx.fill();
    ctx.restore();

    // 舞台内部
    ctx.save();
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.clip();

    const stageBg = ctx.createLinearGradient(0, sy, 0, sy + sh);
    stageBg.addColorStop(0, '#171333');
    stageBg.addColorStop(0.5, '#221842');
    stageBg.addColorStop(1, '#2b1f52');
    ctx.fillStyle = stageBg;
    ctx.fillRect(sx, sy, sw, sh);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(layout.scale, layout.scale);

    // 暖光 / 果酱色氛围光
    const warmLeft = ctx.createRadialGradient(80, 220, 0, 80, 220, 320);
    warmLeft.addColorStop(0, 'rgba(255,207,139,0.20)');
    warmLeft.addColorStop(1, 'rgba(255,207,139,0)');
    ctx.fillStyle = warmLeft;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    const warmRight = ctx.createRadialGradient(640, 230, 0, 640, 230, 320);
    warmRight.addColorStop(0, 'rgba(255,207,139,0.18)');
    warmRight.addColorStop(1, 'rgba(255,207,139,0)');
    ctx.fillStyle = warmRight;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    const jamGlow = ctx.createRadialGradient(360, 1140, 0, 360, 1140, 420);
    jamGlow.addColorStop(0, 'rgba(231,123,184,0.14)');
    jamGlow.addColorStop(1, 'rgba(231,123,184,0)');
    ctx.fillStyle = jamGlow;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 舞台内星点
    const srand = mulberry32(0x1234abcd);
    for (let i = 0; i < 70; i++) {
      const x = srand() * STAGE_WIDTH;
      const y = 40 + srand() * 1080;
      const r = 0.9 + srand() * 2.2;
      const alpha = 0.18 + srand() * 0.5;
      ctx.fillStyle = `rgba(255,244,214,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (i % 9 === 0) drawSparkle(ctx, x, y, r * 4.5, 'rgba(255,244,214,0.32)');
    }

    drawCounter(ctx);
    drawStageLantern(ctx, 64, 230, 26);
    drawStageLantern(ctx, STAGE_WIDTH - 64, 230, 26);
    ctx.restore();
    ctx.restore();

    // 舞台描边
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.strokeStyle = 'rgba(255,241,214,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 手机横屏两侧的提示
    if (layout.landscape && h < 520 && sx > 120) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,241,214,0.42)';
      ctx.font = `600 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('竖屏游玩更甜', sx * 0.5, h * 0.55);
      ctx.fillText('竖屏游玩更甜', w - sx * 0.5, h * 0.55);
      ctx.restore();
    }
  }

  // ---------- 动态元素 ----------

  private drawTwinkles(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.strokeStyle = '#fff4d6';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.3;
    for (const t of this.twinkles) {
      const alpha = 0.15 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2.1 + t.phase));
      const r = t.r * 4;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(t.x - r, t.y);
      ctx.lineTo(t.x + r, t.y);
      ctx.moveTo(t.x, t.y - r);
      ctx.lineTo(t.x, t.y + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHazards(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const wind = state.level.wind;
    if (wind) {
      const w = wind.x2 - wind.x1;
      const h = wind.y2 - wind.y1;
      const cx = (wind.x1 + wind.x2) / 2;
      const cy = (wind.y1 + wind.y2) / 2;
      ctx.save();
      roundRectPath(ctx, wind.x1, wind.y1, w, h, 18);
      ctx.fillStyle = 'rgba(123,227,193,0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(123,227,193,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const mag = Math.hypot(wind.ax, wind.ay) || 1;
      const dx = wind.ax / mag;
      const dy = wind.ay / mag;
      const len = Math.min(w, h) * 0.18;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7be3c1';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const phase = (state.time * 0.6 + i / 3) % 1;
        const ox = cx + dx * (phase - 0.5) * w * 0.7;
        const oy = cy + dy * (phase - 0.5) * h * 0.7;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.35;
        ctx.beginPath();
        ctx.moveTo(ox - dx * len - dy * len * 0.5, oy - dy * len + dx * len * 0.5);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox - dx * len + dy * len * 0.5, oy - dy * len - dx * len * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    const spikes = state.level.spikes;
    if (spikes) {
      for (const sp of spikes) {
        const dx = sp.x2 - sp.x1;
        const dy = sp.y2 - sp.y1;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        let nx = -uy;
        let ny = ux;
        if (ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(141,107,181,0.85)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sp.x1, sp.y1);
        ctx.lineTo(sp.x2, sp.y2);
        ctx.stroke();
        const count = Math.max(2, Math.floor(len / 26));
        ctx.fillStyle = '#e6dcf5';
        ctx.strokeStyle = 'rgba(92,61,134,0.7)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          const px = sp.x1 + dx * t;
          const py = sp.y1 + dy * t;
          ctx.beginPath();
          ctx.moveTo(px - ux * 9, py - uy * 9);
          ctx.lineTo(px + nx * 20, py + ny * 20);
          ctx.lineTo(px + ux * 9, py + uy * 9);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    for (const peg of state.pegs) {
      const r = 26 * (1 + 0.12 * peg.pulse);
      ctx.save();
      const glow = ctx.createRadialGradient(peg.x, peg.y, 0, peg.x, peg.y, r * 2.2);
      glow.addColorStop(0, `rgba(255,241,214,${(0.18 + 0.25 * peg.pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255,241,214,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r * 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(8,5,22,0.3)';
      ctx.beginPath();
      ctx.arc(peg.x, peg.y + 4, r, 0, TAU);
      ctx.fill();
      const body = ctx.createRadialGradient(peg.x - 8, peg.y - 10, 2, peg.x, peg.y, r);
      body.addColorStop(0, '#fffdf5');
      body.addColorStop(0.65, '#ffe9c4');
      body.addColorStop(1, '#e2b97f');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(76,42,82,0.4)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,130,0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r * 0.55, 0.4, 2.4);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRemnants(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const r of state.remnants) {
      const t = clamp(r.age / r.maxAge, 0, 1);
      const alpha = Math.max(0, 1 - t);
      if (alpha <= 0.01) continue;
      const color = ROPE_COLORS[r.colorIndex % ROPE_COLORS.length];
      const shrink = 1 - 0.35 * t;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (r.kind === 0) {
        const ease = easeOutCubic(t);
        const ex = r.cutX + (r.ax - r.cutX) * ease;
        const ey = r.cutY + (r.ay - r.cutY) * ease;
        ctx.moveTo(r.ax, r.ay);
        ctx.quadraticCurveTo((r.ax + ex) / 2, (r.ay + ey) / 2 + 10 * (1 - ease), ex, ey);
      } else {
        const dx = r.cutX - r.candyX;
        const dy = r.cutY - r.candyY;
        const ex = state.candyX + dx * (1 - t);
        const ey = state.candyY + dy * (1 - t) + 46 * t * t;
        const mx = (state.candyX + ex) / 2;
        const my = (state.candyY + ey) / 2 + 18 * t;
        ctx.moveTo(state.candyX, state.candyY);
        ctx.quadraticCurveTo(mx, my, ex, ey);
      }
      ctx.strokeStyle = color.outline;
      ctx.lineWidth = 13.5 * shrink;
      ctx.stroke();
      ctx.strokeStyle = color.base;
      ctx.lineWidth = 9.5 * shrink;
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = color.light;
      ctx.lineWidth = Math.max(1.5, 3 * shrink);
      ctx.stroke();
      ctx.restore();
    }
  }

  private traceRope(
    ctx: CanvasRenderingContext2D,
    xs: Float64Array,
    ys: Float64Array,
  ): void {
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < 9; i++) ctx.lineTo(xs[i], ys[i]);
  }

  private strokeRope(
    ctx: CanvasRenderingContext2D,
    xs: Float64Array,
    ys: Float64Array,
    width: number,
    color: string,
  ): void {
    this.traceRope(ctx, xs, ys);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  /** 沿当前采样折线朝受光侧（左上）偏移，用于画高光条与暗部 */
  private offsetRope(outX: Float64Array, outY: Float64Array, offset: number): void {
    const lightX = -0.5;
    const lightY = -0.866;
    for (let i = 0; i < 9; i++) {
      const prev = i > 0 ? i - 1 : i;
      const next = i < 8 ? i + 1 : i;
      let tx = this.rx[next] - this.rx[prev];
      let ty = this.ry[next] - this.ry[prev];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      let nx = -ty;
      let ny = tx;
      if (nx * lightX + ny * lightY < 0) {
        nx = -nx;
        ny = -ny;
      }
      const taper = 0.55 + 0.45 * Math.min(1, i, 8 - i);
      outX[i] = this.rx[i] + nx * offset * taper;
      outY[i] = this.ry[i] + ny * offset * taper;
    }
  }

  private drawRopes(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const rope of state.ropes) {
      if (rope.cut) continue;
      const dx = state.candyX - rope.ax;
      const dy = state.candyY - rope.ay;
      const dist = Math.hypot(dx, dy);
      const stretch = clamp((dist / Math.max(1, rope.l0) - 1) / 0.35, 0, 1);
      sampleRope(rope.ax, rope.ay, state.candyX, state.candyY, rope.l0, this.rx, this.ry);
      const color = ROPE_COLORS[rope.colorIndex % ROPE_COLORS.length];

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 受拉伸略变细，松弛略粗
      const width = 14 - 4.5 * stretch;

      // 受力冷灰银高亮
      if (stretch > 0.03) {
        ctx.globalAlpha = 0.14 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width + 13, color.light);
        ctx.globalAlpha = 1;
      }

      // 深色描边 + 中灰绳体
      this.strokeRope(ctx, this.rx, this.ry, width + 5, color.outline);
      this.strokeRope(ctx, this.rx, this.ry, width, color.base);

      // 下侧暗部
      this.offsetRope(this.hx, this.hy, -width * 0.24);
      ctx.globalAlpha = 0.5;
      this.strokeRope(ctx, this.hx, this.hy, width * 0.46, color.dark);
      ctx.globalAlpha = 1;

      // 上侧浅灰高光条
      this.offsetRope(this.hx, this.hy, width * 0.25);
      ctx.globalAlpha = 0.62;
      this.strokeRope(ctx, this.hx, this.hy, width * 0.32, color.light);
      ctx.globalAlpha = 1;

      // 低对比扭转股纹：暗槽 + 亮股沿绳流动
      const flow = -((state.time * 22) % 16);
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = flow;
      ctx.globalAlpha = 0.34;
      this.strokeRope(ctx, this.rx, this.ry, width * 0.24, color.dark);
      ctx.setLineDash([4, 12]);
      ctx.lineDashOffset = flow + 5;
      this.offsetRope(this.hx, this.hy, width * 0.18);
      ctx.globalAlpha = 0.42;
      this.strokeRope(ctx, this.hx, this.hy, width * 0.18, color.light);
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.globalAlpha = 1;

      // 拉伸时中脊提亮
      if (stretch > 0.02) {
        ctx.globalAlpha = 0.32 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width * 0.34, '#eef0f4');
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }

  private drawAnchor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    colorIndex: number,
    taut: boolean,
  ): void {
    const cool = colorIndex % 2 === 0;
    ctx.save();
    ctx.fillStyle = 'rgba(8,5,22,0.35)';
    ctx.beginPath();
    ctx.arc(x, y + 4, 18, 0, TAU);
    ctx.fill();

    const body = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, 19);
    if (cool) {
      body.addColorStop(0, '#f7f8fb');
      body.addColorStop(0.58, '#c9ced8');
      body.addColorStop(1, '#8d93a0');
    } else {
      body.addColorStop(0, '#fffdf5');
      body.addColorStop(0.6, '#ffe9c4');
      body.addColorStop(1, '#e2b97f');
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,36,45,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(42,38,52,0.48)';
    for (const [ox, oy] of HOLE_OFFSETS) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 2.1, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 8, 4.5, 2.6, -0.6, 0, TAU);
    ctx.fill();

    if (taut) {
      ctx.strokeStyle = 'rgba(213,216,224,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawStar(ctx: CanvasRenderingContext2D, star: StarRuntime, time: number): void {
    const bob = Math.sin(time * 2.4 + star.phase) * 5;
    const rotation = 0.085 + Math.sin(time * 1.6 + star.phase) * 0.075;
    const pulse = 1 + 0.05 * Math.sin(time * 3 + star.phase);
    const glow = 0.85 + 0.15 * Math.sin(time * 2.4 + star.phase + 0.6);
    const x = star.x;
    const y = star.y + bob;

    ctx.save();
    drawGlossyStar(ctx, x, y, 21 * pulse, rotation, glow);
    drawSparkle(ctx, x + 21, y - 20, 5 + Math.sin(time * 3.3 + star.phase) * 1.5, 'rgba(255,246,194,0.8)');
    drawSparkle(ctx, x - 23, y + 16, 3.5 + Math.cos(time * 2.7 + star.phase) * 1.2, 'rgba(255,246,194,0.6)');
    ctx.restore();
  }

  private drawBuddy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const mx = state.level.mouth.x;
    const my = state.level.mouth.y;
    const happy = state.levelStatus === 'won';
    const sad = state.levelStatus === 'failed';
    const time = state.time;

    const candyDx = state.candyX - mx;
    const candyDy = state.candyY - my;
    const candyDist = Math.hypot(candyDx, candyDy);
    const near = !happy && !sad && state.candyVisible ? clamp(1 - candyDist / 260, 0, 1) : 0;

    let bob = Math.sin(time * 1.7) * 3;
    if (happy) bob -= Math.abs(Math.sin(state.mouthEat * Math.PI * 3)) * 8;
    else if (near > 0.05) bob -= near * (2.2 + Math.abs(Math.sin(time * 5.2)) * 3.6);

    const mouthY = my + bob;
    const bx = mx;
    const by = mouthY + 56;
    const baseOpen = happy
      ? 0.72 + 0.28 * Math.cos(state.mouthEat * 20)
      : sad
        ? 0.46
        : 0.98 + 0.05 * Math.sin(time * 2.1) + near * 0.16;
    const open = Math.max(0.2, baseOpen);
    const rx = 42 + near * 3.5;
    const ry = 30 * open;

    ctx.save();

    // 底部小椭圆阴影
    ctx.fillStyle = 'rgba(8,5,22,0.34)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 120, 76, 14, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(8,5,22,0.2)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 120, 48, 8, 0, 0, TAU);
    ctx.fill();

    // 极轻暖光晕
    const halo = ctx.createRadialGradient(bx, by, 20, bx, by, 128);
    halo.addColorStop(0, happy ? 'rgba(255,217,107,0.2)' : 'rgba(255,207,139,0.12)');
    halo.addColorStop(0.55, 'rgba(255,190,150,0.05)');
    halo.addColorStop(1, 'rgba(255,190,150,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bx, by, 128, 0, TAU);
    ctx.fill();

    // 小呆毛（身体后面）
    ctx.strokeStyle = '#6e3a4c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 44, by - 52);
    ctx.quadraticCurveTo(bx - 64, by - 64, bx - 54, by - 80);
    ctx.stroke();
    ctx.strokeStyle = '#ffe6d2';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bx - 45, by - 54);
    ctx.quadraticCurveTo(bx - 61, by - 65, bx - 54, by - 77);
    ctx.stroke();

    // 两只小圆耳（在身体后面）
    for (const side of SIDES) {
      const ex = bx + side * 48;
      const ey = by - 44;
      ctx.fillStyle = '#6e3a4c';
      ctx.beginPath();
      ctx.arc(ex, ey, 21.5, 0, TAU);
      ctx.fill();
      const ear = ctx.createRadialGradient(ex - 5, ey - 6, 2, ex, ey, 19);
      ear.addColorStop(0, '#fff9ee');
      ear.addColorStop(0.6, '#ffe1cc');
      ear.addColorStop(1, '#f3b7a4');
      ctx.fillStyle = ear;
      ctx.beginPath();
      ctx.arc(ex, ey, 18.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,160,178,0.6)';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1.5, 8.5, 9, side * 0.15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(ex - 4, ey - 8, 5.5, 2.8, -0.6, 0, TAU);
      ctx.fill();
    }

    // 小脚（身体下沿露出）
    for (const side of SIDES) {
      const fx = bx + side * 25;
      const fy = by + 66;
      ctx.fillStyle = '#6e3a4c';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 16.5, 10.5, side * 0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3e4';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 14, 8.2, side * 0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,176,0.55)';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 2, 10, 4.6, side * 0.12, 0, TAU);
      ctx.fill();
    }

    // 云团身体：先深暖棕描边层，再暖奶油→蜜桃渐变填充
    ctx.fillStyle = '#6e3a4c';
    traceBuddyBody(ctx, bx, by, 3.2);
    ctx.fill();
    const body = ctx.createRadialGradient(bx - 22, by - 28, 6, bx + 4, by + 14, 122);
    body.addColorStop(0, '#fffaf0');
    body.addColorStop(0.42, '#ffe7d2');
    body.addColorStop(0.74, '#ffc9b2');
    body.addColorStop(1, '#f2a18f');
    ctx.fillStyle = body;
    traceBuddyBody(ctx, bx, by, 0);
    ctx.fill();

    // 身体内部：底部暖暗部 + 左上柔光
    ctx.save();
    traceBuddyBody(ctx, bx, by, 0);
    ctx.clip();
    const bottom = ctx.createLinearGradient(0, by + 6, 0, by + 74);
    bottom.addColorStop(0, 'rgba(196,104,112,0)');
    bottom.addColorStop(1, 'rgba(168,76,98,0.36)');
    ctx.fillStyle = bottom;
    ctx.fillRect(bx - 90, by + 6, 180, 80);
    const soft = ctx.createRadialGradient(bx - 24, by - 26, 4, bx - 16, by - 16, 74);
    soft.addColorStop(0, 'rgba(255,255,255,0.62)');
    soft.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.ellipse(bx - 18, by - 16, 46, 34, -0.35, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 糖霜星点
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [ox, oy, pr] of BUDDY_FROST) {
      ctx.beginPath();
      ctx.arc(bx + ox, by + oy, pr, 0, TAU);
      ctx.fill();
    }

    // 小手（身体两侧）
    for (const side of SIDES) {
      const hx = bx + side * 62;
      const hy = by + 28;
      ctx.fillStyle = '#6e3a4c';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 13.5, 9.5, side * 0.55, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3e4';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 11, 7.2, side * 0.55, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,176,0.5)';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 2, 7.5, 3.6, side * 0.55, 0, TAU);
      ctx.fill();
    }

    // 腮红
    for (const side of SIDES) {
      const blushX = bx + side * 43;
      const blushY = by + 14;
      ctx.fillStyle = happy ? 'rgba(255,130,150,0.5)' : 'rgba(255,150,165,0.4)';
      ctx.beginPath();
      ctx.ellipse(blushX, blushY, 14, 9.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(blushX - 3, blushY - 3, 5, 2.6, -0.4, 0, TAU);
      ctx.fill();
    }

    // 大嘴（张嘴等糖）
    ctx.fillStyle = '#6e3a4c';
    ctx.beginPath();
    ctx.ellipse(mx, mouthY, rx + 4.5, ry + 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff1dc';
    ctx.beginPath();
    ctx.ellipse(mx, mouthY, rx + 2, ry + 2, 0, 0, TAU);
    ctx.fill();
    const mouthGrad = ctx.createLinearGradient(0, mouthY - ry, 0, mouthY + ry);
    mouthGrad.addColorStop(0, '#3a0f22');
    mouthGrad.addColorStop(0.55, '#641f36');
    mouthGrad.addColorStop(1, '#9c3a52');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.ellipse(mx, mouthY, rx, ry, 0, 0, TAU);
    ctx.fill();

    // 口腔内部：咽喉阴影 + 舌头
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mx, mouthY, rx, ry, 0, 0, TAU);
    ctx.clip();
    const throat = ctx.createRadialGradient(
      mx,
      mouthY + ry * 0.35,
      2,
      mx,
      mouthY + ry * 0.2,
      rx * 1.1,
    );
    throat.addColorStop(0, 'rgba(255,140,160,0.18)');
    throat.addColorStop(1, 'rgba(30,6,18,0.35)');
    ctx.fillStyle = throat;
    ctx.fillRect(mx - rx, mouthY - ry, rx * 2, ry * 2);
    const tongueY = mouthY + ry * 0.52;
    ctx.fillStyle = '#ff9db2';
    ctx.beginPath();
    ctx.ellipse(mx, tongueY, rx * 0.58, Math.max(6, ry * 0.42), 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,70,100,0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mx, tongueY - ry * 0.28);
    ctx.lineTo(mx, tongueY + ry * 0.1);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(
      mx - rx * 0.22,
      tongueY - ry * 0.18,
      rx * 0.16,
      Math.max(2.5, ry * 0.08),
      -0.3,
      0,
      TAU,
    );
    ctx.fill();
    ctx.restore();

    // 圆润小牙（难过时收起）
    if (!sad) {
      const toothW = 9;
      const toothH = Math.min(8, Math.max(4.5, ry * 0.32));
      const toothY = mouthY - ry + toothH * 0.68;
      ctx.fillStyle = '#fffaf0';
      ctx.strokeStyle = 'rgba(140,70,80,0.35)';
      ctx.lineWidth = 1.2;
      for (const side of SIDES) {
        const tx = mx + side * rx * 0.28;
        roundRectPath(ctx, tx - toothW / 2, toothY - toothH / 2, toothW, toothH, toothH * 0.45);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 嘴唇上沿柔光
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(mx, mouthY, rx + 1.5, ry + 1.5, 0, Math.PI * 1.08, Math.PI * 1.42);
    ctx.stroke();

    // 眼睛
    const eyeY = mouthY + 54;
    const blinkCycle = time % 3.6;
    const blink = blinkCycle < 0.12 ? Math.max(0.1, Math.abs(blinkCycle - 0.06) / 0.06) : 1;
    const lookDx = near > 0.04 ? clamp(candyDx / 140, -1, 1) : Math.sin(time * 0.8) * 0.15;
    const lookDy = near > 0.04 ? clamp(candyDy / 140, -1, 1) : 0;
    ctx.lineCap = 'round';
    if (happy) {
      ctx.strokeStyle = '#4a2233';
      ctx.lineWidth = 4.6;
      for (const side of SIDES) {
        const ex = bx + side * 24;
        ctx.beginPath();
        ctx.moveTo(ex - 10, eyeY + 3);
        ctx.quadraticCurveTo(ex, eyeY - 9, ex + 10, eyeY + 3);
        ctx.stroke();
      }
    } else if (sad) {
      for (const side of SIDES) {
        const ex = bx + side * 24;
        ctx.fillStyle = '#5a2c3e';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 2, 9.5, 10, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff5ea';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 2, 7.5, 8, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#3c1c18';
        ctx.beginPath();
        ctx.arc(ex, eyeY + 4.5, 4.2, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(ex - 1.5, eyeY + 3.2, 1.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffe4d0';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY - 6, 10.5, 6.5, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#4a2233';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        if (side === -1) {
          ctx.moveTo(ex - 9, eyeY - 4);
          ctx.lineTo(ex + 8, eyeY - 8);
        } else {
          ctx.moveTo(ex + 9, eyeY - 4);
          ctx.lineTo(ex - 8, eyeY - 8);
        }
        ctx.stroke();
        ctx.strokeStyle = '#6e3a4c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (side === -1) {
          ctx.moveTo(ex - 9, eyeY - 16);
          ctx.quadraticCurveTo(ex, eyeY - 19, ex + 8, eyeY - 15);
        } else {
          ctx.moveTo(ex + 9, eyeY - 16);
          ctx.quadraticCurveTo(ex, eyeY - 19, ex - 8, eyeY - 15);
        }
        ctx.stroke();
      }
      // 小泪滴
      const tearX = bx + 35;
      const tearY = eyeY + 17;
      ctx.fillStyle = 'rgba(156,220,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(tearX, tearY - 8);
      ctx.quadraticCurveTo(tearX + 6.5, tearY + 1, tearX, tearY + 6);
      ctx.quadraticCurveTo(tearX - 6.5, tearY + 1, tearX, tearY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(tearX - 2, tearY - 1, 1.6, 0, TAU);
      ctx.fill();
    } else {
      for (const side of SIDES) {
        const ex = bx + side * 24;
        if (blink <= 0.22) {
          ctx.strokeStyle = '#4a2233';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ex - 10, eyeY + 1);
          ctx.quadraticCurveTo(ex, eyeY + 6, ex + 10, eyeY + 1);
          ctx.stroke();
          continue;
        }
        const erx = 11;
        const ery = 12.5 * blink;
        ctx.fillStyle = '#5a2c3e';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx + 2.2, ery + 2.2, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fffaf2';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
        ctx.clip();
        const gazeX = lookDx * 2.8;
        const gazeY = lookDy * 2.4;
        const irisR = Math.min(erx * 0.72, ery * 0.72);
        const iris = ctx.createRadialGradient(
          ex + gazeX - irisR * 0.25,
          eyeY + gazeY - irisR * 0.3,
          1,
          ex + gazeX,
          eyeY + gazeY,
          irisR * 1.15,
        );
        iris.addColorStop(0, '#d99a5c');
        iris.addColorStop(0.55, '#8a4a2a');
        iris.addColorStop(1, '#3c1c18');
        ctx.fillStyle = iris;
        ctx.beginPath();
        ctx.arc(ex + gazeX, eyeY + gazeY, irisR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#241016';
        ctx.beginPath();
        ctx.arc(ex + gazeX, eyeY + gazeY, irisR * 0.52, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(
          ex + gazeX - irisR * 0.36,
          eyeY + gazeY - irisR * 0.42,
          irisR * 0.32,
          0,
          TAU,
        );
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(
          ex + gazeX + irisR * 0.36,
          eyeY + gazeY + irisR * 0.34,
          irisR * 0.17,
          0,
          TAU,
        );
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(74,34,51,0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx, ery, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
    }

    // 开心时的小星星
    if (happy) {
      const a = 0.5 + 0.5 * Math.sin(time * 6);
      drawSparkle(ctx, bx - 72, mouthY - 34, 6 + a * 2, 'rgba(255,246,194,0.85)');
      drawSparkle(ctx, bx + 74, mouthY - 20, 5 + a * 2, 'rgba(255,246,194,0.75)');
    }

    ctx.restore();
  }

  private drawCandy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const sad = state.levelStatus === 'failed';
    ctx.save();
    ctx.translate(state.candyX, state.candyY);
    ctx.rotate(state.candyRot);

    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
    glow.addColorStop(0, 'rgba(231,123,184,0.26)');
    glow.addColorStop(1, 'rgba(231,123,184,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(8,5,22,0.28)';
    ctx.beginPath();
    ctx.arc(0, 5, 27, 0, TAU);
    ctx.fill();

    const body = ctx.createRadialGradient(-9, -10, 3, 0, 0, 31);
    body.addColorStop(0, '#ffe3f2');
    body.addColorStop(0.45, '#f29ac9');
    body.addColorStop(0.8, '#c56ade');
    body.addColorStop(1, '#a64fc9');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(78,28,96,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 软糖果酱内层
    ctx.fillStyle = 'rgba(120,50,160,0.22)';
    ctx.beginPath();
    ctx.ellipse(8, 11, 15, 11, 0.4, 0, TAU);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-9, -10, 9, 5.5, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(-15, -1, 2.2, 0, TAU);
    ctx.fill();

    // 糖粒
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [sx, sy, sr] of CANDY_DOTS) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }

    // 小脸
    ctx.fillStyle = '#3a1d3a';
    ctx.beginPath();
    ctx.arc(-8, 0, 2.8, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(8, 0, 2.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-8.8, -0.8, 1.1, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(7.2, -0.8, 1.1, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#3a1d3a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (sad) {
      ctx.moveTo(-5, 8);
      ctx.quadraticCurveTo(0, 3, 5, 8);
    } else {
      ctx.moveTo(-5, 5);
      ctx.quadraticCurveTo(0, 9, 5, 5);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,150,180,0.45)';
    ctx.beginPath();
    ctx.ellipse(-14, 6, 3.5, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(14, 6, 3.5, 2.6, 0, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: readonly Particle[]): void {
    ctx.save();
    for (const p of particles) {
      if (!p.active) continue;
      const alpha = clamp(p.life / (p.maxLife * 0.4), 0, 1);
      if (alpha <= 0.01) continue;
      const color = PARTICLE_COLORS[p.color % PARTICLE_COLORS.length];
      ctx.globalAlpha = alpha;
      if (p.kind === 0) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, TAU);
        ctx.fill();
        if (p.size > 2.6) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x - p.size * 1.6, p.y);
          ctx.lineTo(p.x + p.size * 1.6, p.y);
          ctx.moveTo(p.x, p.y - p.size * 1.6);
          ctx.lineTo(p.x, p.y + p.size * 1.6);
          ctx.stroke();
        }
      } else if (p.kind === 1) {
        const cos = Math.cos(p.rot);
        const sin = Math.sin(p.rot);
        ctx.strokeStyle = p.color === 2 ? FIBER_COLORS[1] : p.color === 1 ? FIBER_COLORS[0] : color;
        ctx.lineWidth = Math.max(1, p.size * 0.75);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + cos * p.size * 3, p.y + sin * p.size * 3);
        ctx.stroke();
      } else {
        const cos = Math.cos(p.rot);
        const sin = Math.sin(p.rot);
        const hw = p.size;
        const hh = p.size * 0.62;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(p.x + cos * hw - sin * hh, p.y + sin * hw + cos * hh);
        ctx.lineTo(p.x - cos * hw - sin * hh, p.y - sin * hw + cos * hh);
        ctx.lineTo(p.x - cos * hw + sin * hh, p.y - sin * hw - cos * hh);
        ctx.lineTo(p.x + cos * hw + sin * hh, p.y + sin * hw - cos * hh);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawFloats(ctx: CanvasRenderingContext2D, floats: readonly FloatText[]): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 26px ${FONT_STACK}`;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    for (const f of floats) {
      if (!f.active) continue;
      const t = clamp(f.age / f.life, 0, 1);
      ctx.globalAlpha = clamp(1 - t * t, 0, 1);
      ctx.strokeStyle = 'rgba(64,28,78,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = '#ffd96b';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  private drawTrail(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const trail = state.trail;
    if (trail.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const age = Math.max(a.age, b.age);
      const alpha = clamp(1 - age / TRAIL_LIFE, 0, 1);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha * 0.22;
      ctx.strokeStyle = '#aeb4bf';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#f0f2f6';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (state.pointerActive) {
      const last = trail[trail.length - 1];
      const alpha = clamp(1 - last.age / TRAIL_LIFE, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#e6e9ef';
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBanner(ctx: CanvasRenderingContext2D, banner: Banner): void {
    const fadeIn = Math.min(1, banner.age / 0.12);
    const fadeOut = Math.min(1, (banner.duration - banner.age) / 0.18);
    const alpha = clamp(Math.min(fadeIn, fadeOut), 0, 1);
    if (alpha <= 0.002) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (banner.kind === 'intro') {
      const cx = STAGE_WIDTH / 2;
      const cy = 320;
      const w = 560;
      const h = 112;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.94 + 0.06 * easeOutCubic(Math.min(1, banner.age / 0.2));
      ctx.scale(pop, pop);
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 26);
      ctx.fillStyle = 'rgba(20,15,46,0.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,241,214,0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff1d6';
      ctx.font = `800 30px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -20);
      ctx.fillStyle = '#ffd9a8';
      ctx.font = `500 18px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 24);
      ctx.restore();
    } else if (banner.kind === 'win') {
      const cx = STAGE_WIDTH / 2;
      const cy = 540;
      const w = 460;
      const h = 236;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.86 + 0.14 * easeOutBack(Math.min(1, banner.age / 0.3));
      ctx.scale(pop, pop);
      const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 280);
      glow.addColorStop(0, 'rgba(255,217,107,0.22)');
      glow.addColorStop(1, 'rgba(255,217,107,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-280, -260, 560, 520);
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 30);
      const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      bg.addColorStop(0, 'rgba(56,40,102,0.94)');
      bg.addColorStop(1, 'rgba(32,22,68,0.94)');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,107,0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff1d6';
      ctx.font = `800 48px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -58);
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 62;
        const sy = 8;
        const filled = i < banner.stars;
        if (filled) {
          drawGlossyStar(ctx, sx, sy, 23, -0.06 + i * 0.05, 0.55);
        } else {
          starPath(ctx, sx, sy, 23, 23 * 0.56, 0);
          ctx.fillStyle = 'rgba(255,241,214,0.08)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,241,214,0.32)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#ffd9a8';
      ctx.font = `600 18px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 74);
      ctx.restore();
    } else {
      const cx = STAGE_WIDTH / 2;
      const cy = 540;
      const w = 440;
      const h = 186;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.88 + 0.12 * easeOutCubic(Math.min(1, banner.age / 0.22));
      ctx.scale(pop, pop);
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 28);
      const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      bg.addColorStop(0, 'rgba(72,28,66,0.94)');
      bg.addColorStop(1, 'rgba(38,18,48,0.94)');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,123,138,0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffe4e8';
      ctx.font = `800 42px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -32);
      ctx.fillStyle = '#ffb9c4';
      ctx.font = `600 17px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 38);
      ctx.restore();
    }

    ctx.restore();
  }
}
