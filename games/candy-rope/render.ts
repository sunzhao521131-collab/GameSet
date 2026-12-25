/**
 * 牵绳取糖 · 程序化 Canvas2D 舞台绘制（牛皮纸手工拼贴 + 粗深棕手绘描边卡通风原创主题）
 *
 * 静态牛皮纸拼贴背景 / 撕边纸片 / 瓦楞纸条 / 胶带 / 地面托板缓存到离屏画布，只在 resize 时重画；
 * 每帧只画动态内容（糖星、麻绳、团仔、红橙旋涡硬糖、机关、道具特效、粒子、横幅）。
 * 全部程序化绘制，无外部图片/字体。
 */
import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH, type HintGuideStep, type LevelDef, type MoveDef } from './levels';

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

export interface SpikeRuntime {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  readonly bx1: number;
  readonly by1: number;
  readonly bx2: number;
  readonly by2: number;
  readonly move: MoveDef | null;
}

export interface PegRuntime {
  x: number;
  y: number;
  readonly bx: number;
  readonly by: number;
  readonly move: MoveDef | null;
  pulse: number;
  cooldown: number;
}

export interface BubbleRuntime {
  readonly x: number;
  readonly y: number;
  /** false = 场景中的糖泡；true = 已被接住/已消失 */
  used: boolean;
}

export interface PortalRuntime {
  readonly x: number;
  readonly y: number;
  /** 同一对星门同 pair（0,1,...） */
  readonly pair: number;
  /** pair % 4（草莓红/青/金/葡萄紫） */
  readonly colorIndex: number;
  /** 同一 pair 所有端点同步设置 */
  cooldown: number;
  /** 传送后 1 → 衰减到 0（用于视觉） */
  pulse: number;
}

/** 第 5 章弹跳垫运行时（squash 1 → 0 表示垫面压扁回弹） */
export interface BouncerRuntime {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  squash: number;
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
  spikes: readonly SpikeRuntime[];
  bubbles: readonly BubbleRuntime[];
  portals: readonly PortalRuntime[];
  bouncers: readonly BouncerRuntime[];
  freezeLeft: number;
  handArmed: boolean;
  handGrabbing: boolean;
  hintLeft: number;
  hintStep: HintGuideStep | null;
  hintStepIndex: number;
  hintStepTotal: number;
  candyInBubble: boolean;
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
const HINT_CUT_DASH: number[] = [22, 16];
const HINT_POP_DASH: number[] = [18, 14];

const TAU = Math.PI * 2;
const FONT_STACK =
  '"Trebuchet MS", "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", ui-rounded, system-ui, sans-serif';
const COCOA = '#4a2c17';
const PARTICLE_COLORS = [
  '#ffd23f',
  '#ff7a2f',
  '#fff3cf',
  '#ff4d5e',
  '#4fc3f7',
  '#a06be8',
  '#7ed957',
  '#ffb347',
  '#fff6da',
];
const PORTAL_COLORS = ['#ff6b3d', '#3db8e8', '#ffc531', '#9a6bff'] as const;
const PORTAL_RGB = ['255,107,61', '61,184,232', '255,197,49', '154,107,255'] as const;
const FIBER_COLORS: readonly [string, string] = ['#6b4930', '#e8cf9c'];
const HOLE_OFFSETS: readonly (readonly [number, number])[] = [
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
];
const ROPE_COLORS = [
  { outline: '#33200f', base: '#6b4930', dark: '#4a3120', light: '#b08a63' },
  { outline: '#33200f', base: '#755132', dark: '#523622', light: '#c09a70' },
];
const SIDES = [-1, 1] as const;
const BUDDY_OUTLINE = '#3f2714';
const BUDDY_LINE = '#4a2c17';
interface WindBand {
  readonly off: number;
  readonly seed: number;
  readonly len: number;
  readonly thick: number;
  readonly amp: number;
  readonly alpha: number;
}
const WIND_BANDS: readonly WindBand[] = [
  { off: -0.48, seed: 0.1, len: 0.9, thick: 0.32, amp: 0.06, alpha: 0.5 },
  { off: 0.46, seed: 0.47, len: 0.84, thick: 0.36, amp: 0.072, alpha: 0.46 },
  { off: 0, seed: 0.79, len: 0.72, thick: 0.2, amp: 0.045, alpha: 0.28 },
];

interface WindRibbon {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly len: number;
  readonly travel: number;
  readonly bend: number;
  readonly wobble: number;
  readonly sway: number;
  readonly thick: number;
  readonly curl: number;
  readonly alpha: number;
}
const WIND_RIBBONS: readonly WindRibbon[] = [
  { off: -0.58, seed: 0.04, speed: 0.11, len: 0.68, travel: 0.7, bend: 0.17, wobble: 5, sway: 1.7, thick: 0.62, curl: 1.08, alpha: 0.8 },
  { off: 0.56, seed: 0.37, speed: 0.09, len: 0.62, travel: 0.74, bend: -0.15, wobble: 5.5, sway: 2.0, thick: 0.54, curl: 0.98, alpha: 0.74 },
  { off: -0.16, seed: 0.69, speed: 0.125, len: 0.54, travel: 0.66, bend: 0.12, wobble: 4.2, sway: 1.5, thick: 0.4, curl: 0.86, alpha: 0.56 },
];

interface WindWisp {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly len: number;
  readonly bend: number;
  readonly color: number;
  readonly dash: number[] | null;
  readonly hook: boolean;
  readonly width: number;
  readonly alpha: number;
}
const WIND_WISPS: readonly WindWisp[] = [
  { off: -0.74, seed: 0.05, speed: 0.115, len: 0.36, bend: 0.13, color: 0, dash: [38, 46], hook: false, width: 4.4, alpha: 0.72 },
  { off: 0.72, seed: 0.22, speed: 0.095, len: 0.44, bend: -0.15, color: 1, dash: null, hook: true, width: 5.2, alpha: 0.8 },
  { off: -0.3, seed: 0.41, speed: 0.13, len: 0.3, bend: 0.11, color: 1, dash: [34, 40], hook: false, width: 4.0, alpha: 0.68 },
  { off: 0.26, seed: 0.58, speed: 0.105, len: 0.38, bend: -0.12, color: 0, dash: [46, 52], hook: false, width: 4.2, alpha: 0.7 },
  { off: -0.54, seed: 0.73, speed: 0.12, len: 0.27, bend: -0.1, color: 2, dash: null, hook: true, width: 4.8, alpha: 0.76 },
  { off: 0.82, seed: 0.88, speed: 0.09, len: 0.46, bend: 0.14, color: 2, dash: [42, 48], hook: false, width: 5.4, alpha: 0.68 },
];
const WIND_WISP_COLORS = ['#256f8a', '#2f8ba8', '#3aa69c'] as const;

interface WindArrow {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly size: number;
  readonly alpha: number;
}
const WIND_ARROWS: readonly WindArrow[] = [
  { off: -0.62, seed: 0.08, speed: 0.13, size: 17, alpha: 0.86 },
  { off: 0.62, seed: 0.3, speed: 0.115, size: 16, alpha: 0.82 },
  { off: -0.28, seed: 0.52, speed: 0.15, size: 14, alpha: 0.74 },
  { off: 0.26, seed: 0.74, speed: 0.14, size: 14, alpha: 0.72 },
  { off: 0.04, seed: 0.9, speed: 0.16, size: 13, alpha: 0.62 },
];

interface WindSwirl {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly radius: number;
  readonly turns: number;
  readonly color: number;
  readonly spin: number;
  readonly alpha: number;
}
const WIND_SWIRLS: readonly WindSwirl[] = [
  { off: -0.66, seed: 0.12, speed: 0.085, radius: 18, turns: 1.1, color: 1, spin: 0.4, alpha: 0.78 },
  { off: 0.58, seed: 0.33, speed: 0.07, radius: 15, turns: 0.95, color: 0, spin: -0.32, alpha: 0.72 },
  { off: -0.12, seed: 0.51, speed: 0.1, radius: 12, turns: 1.0, color: 2, spin: 0.46, alpha: 0.64 },
  { off: 0.8, seed: 0.72, speed: 0.06, radius: 16, turns: 1.15, color: 1, spin: -0.34, alpha: 0.68 },
  { off: -0.8, seed: 0.9, speed: 0.095, radius: 11, turns: 0.85, color: 0, spin: 0.42, alpha: 0.6 },
];
const WIND_SWIRL_COLORS = ['#256f8a', '#2f8ba8', '#3aa69c'] as const;

interface WindParticle {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly size: number;
  /** 0 = 四角星 / 闪光十字；1 = 糖珠；2 = 糖叶 / 糖瓣 */
  readonly kind: 0 | 1 | 2;
  readonly color: number;
  readonly spin: number;
  readonly tail: boolean;
}
const WIND_PARTICLES: readonly WindParticle[] = [
  { off: -0.68, seed: 0.04, speed: 0.1, size: 6.5, kind: 0, color: 0, spin: 0.6, tail: true },
  { off: 0.42, seed: 0.27, speed: 0.085, size: 5.5, kind: 0, color: 1, spin: -0.5, tail: false },
  { off: -0.2, seed: 0.46, speed: 0.115, size: 4.5, kind: 0, color: 0, spin: 0.8, tail: true },
  { off: 0.72, seed: 0.63, speed: 0.075, size: 6.0, kind: 0, color: 1, spin: -0.7, tail: false },
  { off: 0.08, seed: 0.84, speed: 0.105, size: 5.0, kind: 0, color: 0, spin: 0.55, tail: true },
  { off: -0.78, seed: 0.14, speed: 0.09, size: 3.2, kind: 1, color: 2, spin: 0, tail: false },
  { off: 0.28, seed: 0.38, speed: 0.12, size: 3.8, kind: 1, color: 0, spin: 0, tail: false },
  { off: -0.45, seed: 0.57, speed: 0.08, size: 2.6, kind: 1, color: 3, spin: 0, tail: false },
  { off: 0.62, seed: 0.76, speed: 0.1, size: 3.5, kind: 1, color: 2, spin: 0, tail: false },
  { off: -0.58, seed: 0.2, speed: 0.11, size: 4.8, kind: 2, color: 2, spin: 2.4, tail: false },
  { off: 0.36, seed: 0.44, speed: 0.095, size: 4.2, kind: 2, color: 1, spin: -2.0, tail: false },
  { off: -0.1, seed: 0.66, speed: 0.125, size: 5.2, kind: 2, color: 4, spin: 2.8, tail: false },
  { off: 0.8, seed: 0.91, speed: 0.07, size: 3.8, kind: 2, color: 3, spin: -2.2, tail: false },
];
const WIND_PARTICLE_COLORS = ['#fff8e6', '#bfeaf7', '#7fd4f5', '#9ef0e0', '#5bb8cf'] as const;

/** 风区采样 scratch（固定长度，避免每帧分配数组） */
const WIND_SAMPLE_N = 24;const WIND_X = new Float64Array(WIND_SAMPLE_N);
const WIND_Y = new Float64Array(WIND_SAMPLE_N);
const WIND_NX = new Float64Array(WIND_SAMPLE_N);
const WIND_NY = new Float64Array(WIND_SAMPLE_N);
const WIND_CX = new Float64Array(WIND_SAMPLE_N);
const WIND_CY = new Float64Array(WIND_SAMPLE_N);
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

/** 风区小卷螺旋路径：半径 r0 渐缩到 r1，从 startAngle 扫过 sweep 弧度 */
function windSpiralPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  startAngle: number,
  sweep: number,
  segments: number,
): void {
  ctx.beginPath();
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const r = r0 + (r1 - r0) * s;
    const a = startAngle + sweep * s;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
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

/** 团仔矮胖圆润坐姿身体路径（顶部略窄、腹部宽、底部圆润） */
function traceBuddyBody(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  topY: number,
  bottomY: number,
  widen = 0,
  lean = 0,
): void {
  const topHalf = 44;
  const w = 1 + widen;
  const x = (off: number): number => mx + off * w;
  const topL = lean;
  const midL = lean * 0.35;
  ctx.beginPath();
  ctx.moveTo(x(-topHalf + 8) + topL, topY);
  ctx.lineTo(x(topHalf - 8) + topL, topY);
  ctx.quadraticCurveTo(x(topHalf) + topL, topY, x(topHalf + 2) + topL * 0.85, topY + 8);
  ctx.bezierCurveTo(x(62) + topL * 0.55, topY + 16, x(78) + midL, my + 22, x(78), my + 54);
  ctx.bezierCurveTo(x(78), my + 84, x(58), bottomY - 6, x(30), bottomY);
  ctx.bezierCurveTo(x(13), bottomY + 4, x(-13), bottomY + 4, x(-30), bottomY);
  ctx.bezierCurveTo(x(-58), bottomY - 6, x(-78), my + 84, x(-78), my + 54);
  ctx.bezierCurveTo(x(-78) + midL, my + 22, x(-62) + topL * 0.55, topY + 16, x(-topHalf - 2) + topL * 0.85, topY + 8);
  ctx.quadraticCurveTo(x(-topHalf) + topL, topY, x(-topHalf + 8) + topL, topY);
  ctx.closePath();
}

/** 手撕纸五角星路径：保持五角星中心/半径语义，顶点做轻微不等边抖动 */
function traceTornStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  rotation: number,
  seed: number,
  jitter: number,
): void {
  const px = new Float64Array(10);
  const py = new Float64Array(10);
  for (let i = 0; i < 10; i++) {
    const baseR = i % 2 === 0 ? outer : inner;
    const h1 = hash01(i * 1.7 + 0.5, seed);
    const h2 = hash01(i * 2.9 + 1.3, seed + 13);
    const r = baseR * (1 - jitter * h1);
    const angle = rotation - Math.PI / 2 + (i * Math.PI) / 5 + (h2 - 0.5) * jitter * 0.9;
    px[i] = cx + Math.cos(angle) * r;
    py[i] = cy + Math.sin(angle) * r;
  }
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const prev = (i + 9) % 10;
    const next = (i + 1) % 10;
    const round = i % 2 === 0 ? 0.42 : 0.32;
    const ax = px[i] + (px[prev] - px[i]) * round;
    const ay = py[i] + (py[prev] - py[i]) * round;
    const bx = px[i] + (px[next] - px[i]) * round;
    const by = py[i] + (py[next] - py[i]) * round;
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
    ctx.quadraticCurveTo(px[i], py[i], bx, by);
  }
  ctx.closePath();
}

const STAR_SPRITE_OUTER = 32;
const STAR_SPRITE_EXTENT = 40;
const STAR_SPRITE_PX = 320;
let starSprite: HTMLCanvasElement | null = null;
let starGlowSprite: HTMLCanvasElement | null = null;

function buildStarGlowSprite(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,226,116,0.62)');
  g.addColorStop(0.5, 'rgba(255,200,90,0.24)');
  g.addColorStop(1, 'rgba(255,196,84,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return cv;
}

/** 手撕纸拼贴五角星精灵：2~3 层黄/金/橙/奶油黄纸片 + 折面高光 + 粗深棕描边 */
function buildStarSprite(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = STAR_SPRITE_PX;
  cv.height = STAR_SPRITE_PX;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  const s = STAR_SPRITE_PX / (STAR_SPRITE_EXTENT * 2);
  ctx.scale(s, s);
  ctx.translate(STAR_SPRITE_EXTENT, STAR_SPRITE_EXTENT);

  const outer = STAR_SPRITE_OUTER;
  const inner = outer * 0.58;

  // 纸片叠层投影（偏移剪影，无 shadowBlur）
  ctx.save();
  ctx.translate(1.8, 2.8);
  traceTornStar(ctx, 0, 0, outer * 0.99, inner * 0.99, 0.055, 0x71a3, 0.07);
  ctx.fillStyle = 'rgba(58,30,12,0.26)';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(3.0, 4.6);
  traceTornStar(ctx, 0, 0, outer * 0.97, inner * 0.97, 0.055, 0x71a3, 0.07);
  ctx.fillStyle = 'rgba(58,30,12,0.12)';
  ctx.fill();
  ctx.restore();

  // 底层橙棕纸星（略大、手撕不等边）
  traceTornStar(ctx, 0, 0, outer, inner, 0.055, 0x71a3, 0.07);
  const backGrad = ctx.createLinearGradient(-outer * 0.7, -outer * 0.75, outer * 0.6, outer * 0.75);
  backGrad.addColorStop(0, '#f0a437');
  backGrad.addColorStop(0.55, '#d78224');
  backGrad.addColorStop(1, '#b45c16');
  ctx.fillStyle = backGrad;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#6a3410';
  ctx.lineWidth = 5;
  ctx.stroke();

  // 中层金黄纸星（略小、反向微转）
  traceTornStar(ctx, 0, 0, outer * 0.88, inner * 0.9, -0.045, 0x83b7, 0.06);
  const midGrad = ctx.createLinearGradient(-outer * 0.55, -outer * 0.65, outer * 0.55, outer * 0.65);
  midGrad.addColorStop(0, '#fff07a');
  midGrad.addColorStop(0.48, '#ffd645');
  midGrad.addColorStop(1, '#f0a024');
  ctx.fillStyle = midGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,62,16,0.78)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 顶层折面：左上亮面 / 右下暗面 + 折痕高光与暗线
  ctx.save();
  traceTornStar(ctx, 0, 0, outer * 0.88, inner * 0.9, -0.045, 0x83b7, 0.06);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,248,190,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, -outer * 0.98);
  ctx.lineTo(outer * 0.95, -outer * 0.25);
  ctx.lineTo(0, outer * 0.08);
  ctx.lineTo(-outer * 0.95, -outer * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(210,104,20,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, outer * 0.1);
  ctx.lineTo(outer * 0.9, outer * 0.36);
  ctx.lineTo(0, outer * 0.98);
  ctx.lineTo(-outer * 0.9, outer * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'round';
  const creaseAngles = [-Math.PI / 2, -Math.PI / 2 + (Math.PI * 2) / 5, -Math.PI / 2 - (Math.PI * 2) / 5];
  for (let i = 0; i < creaseAngles.length; i++) {
    const a = creaseAngles[i];
    ctx.strokeStyle = i === 1 ? 'rgba(255,252,220,0.72)' : 'rgba(255,246,196,0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * outer * 0.08, Math.sin(a) * outer * 0.08);
    ctx.lineTo(Math.cos(a) * outer * 0.86, Math.sin(a) * outer * 0.86);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(176,84,18,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(outer * 0.78, outer * 0.36);
  ctx.moveTo(0, 0);
  ctx.lineTo(-outer * 0.78, outer * 0.36);
  ctx.stroke();
  ctx.restore();

  // 内层奶油黄小亮星
  traceTornStar(ctx, 0, 0, outer * 0.54, inner * 0.6, 0.1, 0x95c1, 0.08);
  const coreGrad = ctx.createRadialGradient(-outer * 0.16, -outer * 0.2, 1, 0, 0, outer * 0.58);
  coreGrad.addColorStop(0, 'rgba(255,253,222,0.92)');
  coreGrad.addColorStop(0.55, 'rgba(255,236,144,0.68)');
  coreGrad.addColorStop(1, 'rgba(255,206,80,0.2)');
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,82,20,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 左上高光弧 + 小亮点
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(-outer * 0.25, -outer * 0.34, outer * 0.19, outer * 0.085, -0.62, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(-outer * 0.04, -outer * 0.5, outer * 0.05, 0, TAU);
  ctx.fill();

  return cv;
}

/** 手撕纸拼贴五角星：柔和暖光晕 + 纸片叠层星体（精灵缓存，旋转/缩放绘制） */
function drawGlossyStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  rotation: number,
  glowStrength: number,
): void {
  if (glowStrength > 0.001) {
    const glowSprite = starGlowSprite ?? (starGlowSprite = buildStarGlowSprite());
    const glowR = outer * 2.2;
    ctx.save();
    ctx.globalAlpha *= clamp(glowStrength, 0, 1);
    ctx.drawImage(glowSprite, cx - glowR, cy - glowR, glowR * 2, glowR * 2);
    ctx.restore();
  }

  // 底部柔和接触阴影
  ctx.fillStyle = 'rgba(60,32,14,0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + outer * 0.48, outer * 0.62, outer * 0.18, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(48,20,10,0.13)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + outer * 0.54, outer * 0.36, outer * 0.1, 0, 0, TAU);
  ctx.fill();

  const sprite = starSprite ?? (starSprite = buildStarSprite());
  const k = outer / STAR_SPRITE_OUTER;
  const ext = STAR_SPRITE_EXTENT * k;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.drawImage(sprite, -ext, -ext, ext * 2, ext * 2);
  ctx.restore();
}

const CANDY_SPRITE_EXTENT = 60;
const CANDY_SPRITE_PX = 320;
let candySprite: HTMLCanvasElement | null = null;

/** 粗细收尖的旋涡带（填充多边形，沿螺旋中线渐变宽度） */
function fillSwirlRibbon(
  ctx: CanvasRenderingContext2D,
  r0: number,
  r1: number,
  startAngle: number,
  sweep: number,
  widthMid: number,
  color: string,
): void {
  const segs = 28;
  const xs = new Float64Array(segs + 1);
  const ys = new Float64Array(segs + 1);
  const ws = new Float64Array(segs + 1);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = r0 + (r1 - r0) * Math.pow(t, 1.08);
    const a = startAngle + sweep * t;
    xs[i] = Math.cos(a) * r;
    ys[i] = Math.sin(a) * r;
    ws[i] = 0.5 + widthMid * Math.pow(Math.sin(Math.PI * clamp(t * 0.94 + 0.03, 0, 1)), 0.72);
  }
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const prev = i === 0 ? 0 : i - 1;
    const next = i === segs ? segs : i + 1;
    const tx = xs[next] - xs[prev];
    const ty = ys[next] - ys[prev];
    const len = Math.hypot(tx, ty) || 1;
    const hx = (-ty / len) * ws[i] * 0.5;
    const hy = (tx / len) * ws[i] * 0.5;
    if (i === 0) ctx.moveTo(xs[i] + hx, ys[i] + hy);
    else ctx.lineTo(xs[i] + hx, ys[i] + hy);
  }
  for (let i = segs; i >= 0; i--) {
    const prev = i === 0 ? 0 : i - 1;
    const next = i === segs ? segs : i + 1;
    const tx = xs[next] - xs[prev];
    const ty = ys[next] - ys[prev];
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    ctx.lineTo(xs[i] - nx * ws[i] * 0.5, ys[i] - ny * ws[i] * 0.5);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** 红橙亮面旋涡硬糖精灵：多层体积渐变 + 3 股收尖奶油旋涡 + 内圈斜面 + 高光/反光 */
function buildCandySprite(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = CANDY_SPRITE_PX;
  cv.height = CANDY_SPRITE_PX;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  const s = CANDY_SPRITE_PX / (CANDY_SPRITE_EXTENT * 2);
  ctx.scale(s, s);
  ctx.translate(CANDY_SPRITE_EXTENT, CANDY_SPRITE_EXTENT);

  // 暖橙柔光
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
  glow.addColorStop(0, 'rgba(255,158,66,0.32)');
  glow.addColorStop(0.6, 'rgba(255,140,54,0.12)');
  glow.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, TAU);
  ctx.fill();

  // 接触阴影（略椭圆，贴在糖底）
  ctx.fillStyle = 'rgba(84,38,16,0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 5.5, 27, 24.5, 0, 0, TAU);
  ctx.fill();

  // 红橙亮面硬糖底：深红 → 亮橙 → 暖黄多层体积渐变
  const body = ctx.createRadialGradient(-8, -9, 2, 0, 0, 31);
  body.addColorStop(0, '#ffd562');
  body.addColorStop(0.24, '#ffa93c');
  body.addColorStop(0.52, '#ff7226');
  body.addColorStop(0.78, '#e6401a');
  body.addColorStop(1, '#b3230f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, TAU);
  ctx.clip();

  // 旋涡间隙深橙红细带
  for (let k = 0; k < 3; k++) {
    const start = k * (TAU / 3) + 0.32 + TAU / 6;
    fillSwirlRibbon(ctx, 3.0, 28.5, start, 1.35, 4.2, 'rgba(204,52,16,0.42)');
  }
  // 3 股奶油黄旋涡：深色投影带 → 奶油带 → 细高光带
  for (let k = 0; k < 3; k++) {
    const start = k * (TAU / 3) + 0.32;
    fillSwirlRibbon(ctx, 2.2, 29.5, start + 0.07, 1.62, 8.6, 'rgba(158,42,12,0.4)');
  }
  for (let k = 0; k < 3; k++) {
    const start = k * (TAU / 3) + 0.32;
    fillSwirlRibbon(ctx, 2.2, 29.5, start, 1.62, 6.6, k % 2 === 0 ? '#ffe7a0' : '#fff3cb');
  }
  for (let k = 0; k < 3; k++) {
    const start = k * (TAU / 3) + 0.32;
    fillSwirlRibbon(ctx, 3.2, 26.5, start + 0.06, 1.42, 2.2, 'rgba(255,255,255,0.55)');
  }

  // 内圈斜面 / 边光 + 右下暗部
  const innerShade = ctx.createRadialGradient(3, 5, 10, 2, 4, 29.5);
  innerShade.addColorStop(0, 'rgba(140,26,8,0)');
  innerShade.addColorStop(0.68, 'rgba(140,26,8,0)');
  innerShade.addColorStop(1, 'rgba(118,20,8,0.42)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(-28, -28, 56, 56);

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,232,170,0.5)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 22.6, Math.PI * 1.08, Math.PI * 1.46);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,110,0.36)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 22.6, Math.PI * 0.12, Math.PI * 0.4);
  ctx.stroke();

  // 小亮点
  ctx.fillStyle = 'rgba(255,246,214,0.5)';
  for (const [dx, dy, dr] of CANDY_DOTS) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr * 0.9, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // 外圈深红棕粗描边 + 内圈橙红边光
  ctx.strokeStyle = '#6b1c10';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,150,80,0.32)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 25.2, 0, TAU);
  ctx.stroke();

  // 左上白色弧形高光 + 小高光点
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 17.5, Math.PI * 1.04, Math.PI * 1.46);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(-9, -11, 5.5, 3.4, -0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.arc(-15.5, -2, 2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(-2.5, -16.5, 1.4, 0, TAU);
  ctx.fill();
  // 右下反光弧
  ctx.strokeStyle = 'rgba(255,236,190,0.48)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 20.5, Math.PI * 0.12, Math.PI * 0.42);
  ctx.stroke();

  return cv;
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

/** 确定性伪随机（0..1），用于撕边/纸纤维等静态纹理 */
function hash01(i: number, seed: number): number {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** 手撕纸片轮廓：四边带不规则锯齿/缺角的居中矩形路径 */
function traceTornRect(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  seed: number,
  jag: number,
): void {
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const x1 = cx + w / 2;
  const y1 = cy + h / 2;
  const nTop = Math.max(3, Math.round(w / 22));
  const nSide = Math.max(3, Math.round(h / 22));
  const nz = (i: number, k: number) => (hash01(i * 3.17 + k * 11.3, seed) - 0.5) * 2 * jag;
  ctx.beginPath();
  ctx.moveTo(x0 + nz(0, 1) * 0.5, y0 + nz(0, 2));
  for (let i = 1; i <= nTop; i++) {
    const t = i / nTop;
    ctx.lineTo(x0 + w * t, y0 + nz(i, 2));
  }
  for (let j = 1; j <= nSide; j++) {
    const t = j / nSide;
    ctx.lineTo(x1 + nz(j, 3), y0 + h * t);
  }
  for (let i = nTop - 1; i >= 0; i--) {
    const t = i / nTop;
    ctx.lineTo(x0 + w * t, y1 + nz(i, 4));
  }
  for (let j = nSide - 1; j >= 1; j--) {
    const t = j / nSide;
    ctx.lineTo(x0 + nz(j, 5), y0 + h * t);
  }
  ctx.closePath();
}

/** 纸片柔和投影：多层偏移剪影叠加（静态缓存路径使用，避免 shadowBlur） */
function fillTornShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  seed: number,
  jag: number,
  dx: number,
  dy: number,
  alpha: number,
  spread = 6,
): void {
  const layers = 3;
  for (let k = 0; k < layers; k++) {
    const grow = ((layers - k) / layers) * spread;
    ctx.save();
    ctx.translate(dx * (1 - k * 0.18), dy * (1 - k * 0.18));
    traceTornRect(ctx, cx, cy, w + grow * 2, h + grow * 2, seed, jag);
    ctx.fillStyle = `rgba(52,28,12,${((alpha / layers) * (1.25 - k * 0.2)).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }
}

/** 牛皮纸拼贴纸片：手撕边 + 多层柔和投影 + 纸纤维纹理 + 轻微亮边/暗边 */
function drawPaperScrap(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
  fill: string,
  seed: number,
  jag = 5,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  fillTornShadow(ctx, 0, 0, w, h, seed, jag, 3, 6, 0.36, 6);
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  sheen.addColorStop(0, 'rgba(255,248,226,0.26)');
  sheen.addColorStop(0.5, 'rgba(255,244,214,0.04)');
  sheen.addColorStop(1, 'rgba(74,42,18,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const fiberN = clamp(Math.round((w * h) / 900), 6, 46);
  for (let i = 0; i < fiberN; i++) {
    const fx = (hash01(i * 1.7 + 0.3, seed) - 0.5) * w;
    const fy = (hash01(i * 2.9 + 1.1, seed + 17) - 0.5) * h;
    const fl = 5 + hash01(i * 3.3, seed + 29) * 14;
    const fa = hash01(i * 4.1, seed + 41) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(84,50,22,0.1)' : 'rgba(255,244,214,0.16)';
    ctx.lineWidth = 0.9 + hash01(i, seed + 7) * 0.8;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,244,214,0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(74,44,23,0.3)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/** 半透明米黄胶带：锯齿撕边 + 轻微纹理 + 投影 */
function drawTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
): void {
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -h / 2;
  const y1 = h / 2;
  const teeth = 4;
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(x0 + 4, y0);
    ctx.lineTo(x1 - 4, y0);
    for (let i = 0; i <= teeth; i++) {
      const t = i / teeth;
      ctx.lineTo(x1 - (i % 2) * 4, y0 + h * t);
    }
    ctx.lineTo(x0 + 4, y1);
    for (let i = teeth; i >= 0; i--) {
      const t = i / teeth;
      ctx.lineTo(x0 + (i % 2) * 4, y0 + h * t);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // 叠层投影（偏移剪影，避免动态层 shadowBlur）
  ctx.save();
  ctx.translate(2.4, 3.4);
  trace();
  ctx.fillStyle = 'rgba(52,28,12,0.22)';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(1.1, 1.6);
  trace();
  ctx.fillStyle = 'rgba(52,28,12,0.12)';
  ctx.fill();
  ctx.restore();
  trace();
  const tapeGrad = ctx.createLinearGradient(x0, y0, x1, y1);
  tapeGrad.addColorStop(0, 'rgba(251,238,196,0.84)');
  tapeGrad.addColorStop(0.5, 'rgba(244,226,176,0.74)');
  tapeGrad.addColorStop(1, 'rgba(231,208,152,0.8)');
  ctx.fillStyle = tapeGrad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = -w / 2 + 8; i < w / 2; i += 13) {
    ctx.strokeStyle = 'rgba(255,250,230,0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(i, y0);
    ctx.lineTo(i + 3, y1);
    ctx.stroke();
  }
  // 微褶：斜向细亮/暗线
  for (let i = 0; i < 3; i++) {
    const wx = x0 + w * (0.2 + i * 0.3);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,252,238,0.34)' : 'rgba(150,110,60,0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(wx, y0 + 1);
    ctx.quadraticCurveTo(wx + 3, 0, wx - 1.5, y1 - 1);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,252,238,0.22)';
  ctx.fillRect(x0, y0, w, Math.max(2, h * 0.18));
  ctx.restore();
  trace();
  ctx.strokeStyle = 'rgba(150,110,60,0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/** 瓦楞纸板条：手撕边 + 沿长向楞纹（竖向/横向）+ 深棕描边 */
function drawCorrugatedStrip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
  vertical: boolean,
  seed = 0x51a7,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  fillTornShadow(ctx, 0, 0, w, h, seed, 1.8, 2.6, 4.6, 0.34, 4);
  traceTornRect(ctx, 0, 0, w, h, seed, 1.8);
  const base = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  base.addColorStop(0, '#ca9762');
  base.addColorStop(0.5, '#b07b45');
  base.addColorStop(1, '#946237');
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.8);
  ctx.clip();
  if (vertical) {
    // 竖向楞纹：沿纸条长向的瓦楞芯沟槽
    for (let x = -w / 2 + 2, i = 0; x < w / 2; x += 7, i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(214,162,108,0.5)' : 'rgba(116,74,38,0.46)';
      ctx.fillRect(x, -h / 2, 3.2, h);
      ctx.fillStyle = 'rgba(255,238,204,0.2)';
      ctx.fillRect(x + 3.2, -h / 2, 1.1, h);
    }
    const edge = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    edge.addColorStop(0, 'rgba(58,32,14,0.28)');
    edge.addColorStop(0.28, 'rgba(58,32,14,0)');
    edge.addColorStop(0.72, 'rgba(58,32,14,0)');
    edge.addColorStop(1, 'rgba(58,32,14,0.26)');
    ctx.fillStyle = edge;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  } else {
    for (let y = -h / 2 + 2, i = 0; y < h / 2; y += 7, i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(214,162,108,0.5)' : 'rgba(116,74,38,0.46)';
      ctx.fillRect(-w / 2, y, w, 3.2);
      ctx.fillStyle = 'rgba(255,238,204,0.2)';
      ctx.fillRect(-w / 2, y + 3.2, w, 1.1);
    }
    const edge = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    edge.addColorStop(0, 'rgba(58,32,14,0.26)');
    edge.addColorStop(0.28, 'rgba(58,32,14,0)');
    edge.addColorStop(0.72, 'rgba(58,32,14,0)');
    edge.addColorStop(1, 'rgba(58,32,14,0.28)');
    ctx.fillStyle = edge;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.8);
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  traceTornRect(ctx, 0, 0, w - 4, h - 4, seed, 1.4);
  ctx.strokeStyle = 'rgba(255,238,204,0.32)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function doodleStyle(ctx: CanvasRenderingContext2D, alpha: number, width = 2.2): void {
  ctx.strokeStyle = `rgba(74,44,23,${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** 铅笔涂鸦：小星星 */
function drawDoodleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  doodleStyle(ctx, alpha, Math.max(1.6, r * 0.16));
  starPath(ctx, x, y, r, r * 0.46, rot);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：小爱心 */
function drawDoodleHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  doodleStyle(ctx, alpha, Math.max(1.8, r * 0.18));
  ctx.beginPath();
  ctx.moveTo(0, r * 0.82);
  ctx.bezierCurveTo(-r * 1.25, r * 0.05, -r * 0.72, -r * 0.95, 0, -r * 0.32);
  ctx.bezierCurveTo(r * 0.72, -r * 0.95, r * 1.25, r * 0.05, 0, r * 0.82);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：螺旋 */
function drawDoodleSpiral(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  doodleStyle(ctx, alpha, 2);
  windSpiralPath(ctx, x, y, r, r * 0.12, rot, TAU * 1.35, 22);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：波浪虚线 */
function drawDoodleWave(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amp: number,
  alpha: number,
): void {
  ctx.save();
  doodleStyle(ctx, alpha, 2);
  ctx.setLineDash([9, 8]);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx + nx * amp, cy + ny * amp, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** 铅笔涂鸦：小箭头 */
function drawDoodleArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  alpha: number,
): void {
  ctx.save();
  doodleStyle(ctx, alpha, 2.2);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2 + (y2 - y1) * 0.16, (y1 + y2) / 2 - (x2 - x1) * 0.16, x2, y2);
  ctx.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(a - 0.5) * 11, y2 - Math.sin(a - 0.5) * 11);
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(a + 0.5) * 11, y2 - Math.sin(a + 0.5) * 11);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：一簇小圆点（克制点缀） */
function drawDoodleDots(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  r: number,
  alpha: number,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(74,44,23,${alpha.toFixed(3)})`;
  for (let i = 0; i < count; i++) {
    const angle = i * 1.9 + 0.5;
    const dist = r * (0.4 + i * 0.42);
    const px = x + Math.cos(angle) * dist;
    const py = y + Math.sin(angle) * dist * 0.8;
    const rr = r * (0.16 + hash01(i + 1, x * 0.13 + y * 0.07) * 0.12);
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 铅笔折痕线 */
function drawCrease(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  alpha: number,
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(74,44,23,${alpha.toFixed(3)})`;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** 地面托板：撕边浅牛皮纸板 + 瓦楞芯条纹 + 深棕手绘锯齿地面线（y = GROUND_Y） */
function drawGroundBoard(ctx: CanvasRenderingContext2D): void {
  // 地面以下：深牛皮纸 / 瓦楞纸盒底
  const base = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  base.addColorStop(0, '#b07b45');
  base.addColorStop(0.5, '#9a6a3a');
  base.addColorStop(1, '#835430');
  ctx.fillStyle = base;
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  for (let x = 0, i = 0; x < STAGE_WIDTH; x += 8, i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(168,116,63,0.5)' : 'rgba(143,95,51,0.5)';
    ctx.fillRect(x, GROUND_Y + 2, 4, STAGE_HEIGHT - GROUND_Y);
  }

  // 撕边浅牛皮纸地面托板（y≈1159..1203）：多层投影 + 纸纤维 + 深棕描边
  fillTornShadow(ctx, STAGE_WIDTH / 2, 1181, STAGE_WIDTH + 30, 44, 0x91a7, 5.5, 2, 7, 0.4, 6);
  traceTornRect(ctx, STAGE_WIDTH / 2, 1181, STAGE_WIDTH + 30, 44, 0x91a7, 5.5);
  const board = ctx.createLinearGradient(0, 1159, 0, 1203);
  board.addColorStop(0, '#f5dcae');
  board.addColorStop(0.55, '#e6c18a');
  board.addColorStop(1, '#cfa166');
  ctx.fillStyle = board;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, STAGE_WIDTH / 2, 1181, STAGE_WIDTH + 30, 44, 0x91a7, 5.5);
  ctx.clip();
  for (let i = 0; i < 42; i++) {
    const fx = hash01(i * 2.1 + 0.7, 0x91a7) * STAGE_WIDTH;
    const fy = 1161 + hash01(i * 3.7 + 1.3, 0x91a7 + 5) * 38;
    const fl = 6 + hash01(i * 4.3, 0x91a7 + 11) * 14;
    const fa = hash01(i * 5.1, 0x91a7 + 17) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(104,66,30,0.12)' : 'rgba(255,246,220,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.restore();
  traceTornRect(ctx, STAGE_WIDTH / 2, 1181, STAGE_WIDTH + 30, 44, 0x91a7, 5.5);
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  traceTornRect(ctx, STAGE_WIDTH / 2, 1179, STAGE_WIDTH + 18, 35, 0x91a7, 4.4);
  ctx.strokeStyle = 'rgba(255,246,220,0.4)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 托板下沿瓦楞芯条纹（竖向楞纹）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 1196, STAGE_WIDTH, 12);
  ctx.clip();
  for (let x = 0, i = 0; x < STAGE_WIDTH; x += 9, i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(168,116,63,0.55)' : 'rgba(143,95,51,0.55)';
    ctx.fillRect(x, 1196, 4.5, 12);
  }
  ctx.restore();

  // 地面线 y=1200：深棕手绘锯齿虚线
  ctx.save();
  ctx.strokeStyle = 'rgba(74,44,23,0.78)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let x = 4; x <= STAGE_WIDTH - 4; x += 26) {
    ctx.moveTo(x, GROUND_Y - 3);
    ctx.lineTo(x + 8, GROUND_Y + 3);
    ctx.lineTo(x + 16, GROUND_Y - 3);
    ctx.lineTo(x + 24, GROUND_Y + 3);
  }
  ctx.stroke();
  ctx.restore();

  // 两侧纸面小涂鸦星星（替代玻璃糖罐）
  drawDoodleStar(ctx, 56, 1126, 16, -0.2, 0.16);
  drawDoodleStar(ctx, STAGE_WIDTH - 56, 1126, 16, 0.25, 0.16);
}

interface Twinkle {
  x: number;
  y: number;
  r: number;
  phase: number;
}

/** 瞬时反馈特效类型：0 点破糖泡 / 1 糖泡接住 / 2 场景糖泡被使用 / 3 收星 */
type FxKind = 0 | 1 | 2 | 3;

interface FxRing {
  active: boolean;
  kind: FxKind;
  x: number;
  y: number;
  age: number;
  life: number;
  seed: number;
}

const MAX_FX_RINGS = 24;

/** 整页边缘的牛皮纸拼贴：角落多层撕边纸片 + 瓦楞条 + 胶带 + 涂鸦 + 侧栏拼贴 */
function drawPageCollage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sx: number,
  sy: number,
  sh: number,
  sideSpace: number,
  base: number,
): void {
  const cs = clamp(base * 0.27, 126, 330);
  const corners: readonly (readonly [number, number, number, number, number])[] = [
    [0, 0, 1, 1, 301],
    [w, 0, -1, 1, 331],
    [0, h, 1, -1, 361],
    [w, h, -1, -1, 391],
  ];
  for (const [cx, cy, dx, dy, seed] of corners) {
    drawPaperScrap(
      ctx,
      cx + dx * cs * 0.26,
      cy + dy * cs * 0.19,
      cs * 1.16,
      cs * 0.8,
      dx * dy * 0.055,
      '#b9824e',
      seed,
      8,
    );
    drawPaperScrap(
      ctx,
      cx + dx * cs * 0.2,
      cy + dy * cs * 0.15,
      cs * 0.84,
      cs * 0.56,
      -dx * dy * 0.035,
      '#e3bb83',
      seed + 7,
      7,
    );
    drawPaperScrap(
      ctx,
      cx + dx * cs * 0.135,
      cy + dy * cs * 0.1,
      cs * 0.5,
      cs * 0.32,
      dx * 0.03,
      '#f4dfbb',
      seed + 13,
      5,
    );
    drawTape(
      ctx,
      cx + dx * cs * 0.34,
      cy + dy * cs * 0.23,
      clamp(cs * 0.32, 48, 88),
      clamp(cs * 0.1, 15, 27),
      dx * 0.56,
    );
    if (dx > 0) {
      drawCorrugatedStrip(
        ctx,
        cx + dx * cs * 0.1,
        cy + dy * cs * 0.62,
        20,
        clamp(cs * 0.5, 80, 190),
        0.012 * dy,
        true,
        seed + 19,
      );
    } else {
      drawCorrugatedStrip(
        ctx,
        cx + dx * cs * 0.62,
        cy + dy * cs * 0.1,
        clamp(cs * 0.5, 80, 190),
        20,
        0.01 * dy,
        false,
        seed + 19,
      );
    }
    drawDoodleHeart(ctx, cx + dx * cs * 0.44, cy + dy * cs * 0.38, clamp(cs * 0.055, 9, 15), dx * 0.18, 0.11);
    drawDoodleDots(ctx, cx + dx * cs * 0.18, cy + dy * cs * 0.42, 4, clamp(cs * 0.045, 7, 11), 0.12);
  }

  if (sideSpace > 90) {
    const colW = clamp(sideSpace * 0.68, 100, 310);
    const colH = clamp(base * 0.36, 120, 300);
    const tw = clamp(base * 0.12, 46, 84);
    const th = tw * 0.32;
    // 左侧栏拼贴
    drawPaperScrap(ctx, sx * 0.5, h * 0.33, colW, colH, -0.055, '#d8ac74', 501, 8);
    drawPaperScrap(ctx, sx * 0.46, h * 0.42, colW * 0.78, colH * 0.62, 0.045, '#efd3a3', 503, 6);
    drawPaperScrap(ctx, sx * 0.5, h * 0.72, colW * 0.92, colH * 0.9, 0.05, '#c6915a', 505, 8);
    drawPaperScrap(ctx, sx * 0.52, h * 0.8, colW * 0.7, colH * 0.5, -0.04, '#e6c089', 507, 6);
    // 右侧栏拼贴
    drawPaperScrap(ctx, w - sx * 0.5, h * 0.38, colW * 0.95, colH, 0.055, '#e6c089', 511, 8);
    drawPaperScrap(ctx, w - sx * 0.46, h * 0.48, colW * 0.74, colH * 0.58, -0.045, '#f0d7ad', 513, 6);
    drawPaperScrap(ctx, w - sx * 0.5, h * 0.76, colW, colH * 0.86, -0.04, '#c6915a', 515, 8);
    drawPaperScrap(ctx, w - sx * 0.48, h * 0.84, colW * 0.72, colH * 0.48, 0.05, '#efd3a3', 517, 6);
    // 胶带
    drawTape(ctx, sx * 0.5 - colW * 0.24, h * 0.33 - colH * 0.42, tw, th, -0.55);
    drawTape(ctx, sx * 0.5 + colW * 0.28, h * 0.33 + colH * 0.38, tw * 0.9, th, 0.5);
    drawTape(ctx, w - sx * 0.5 + colW * 0.26, h * 0.38 - colH * 0.42, tw, th, 0.55);
    drawTape(ctx, w - sx * 0.5 - colW * 0.24, h * 0.38 + colH * 0.38, tw * 0.9, th, -0.5);
    // 侧栏竖向瓦楞条
    drawCorrugatedStrip(ctx, sx * 0.16, h * 0.5, 22, clamp(h * 0.34, 120, 300), 0.012, true, 521);
    drawCorrugatedStrip(ctx, w - sx * 0.16, h * 0.62, 22, clamp(h * 0.32, 110, 280), -0.012, true, 523);
    // 涂鸦
    drawDoodleStar(ctx, sx * 0.5 + colW * 0.18, h * 0.2, 15, 0.2, 0.12);
    drawDoodleHeart(ctx, sx * 0.5 - colW * 0.14, h * 0.56, 14, -0.15, 0.11);
    drawDoodleSpiral(ctx, sx * 0.5 + colW * 0.1, h * 0.88, 15, 0.3, 0.11);
    drawDoodleWave(ctx, sx * 0.2, h * 0.46, sx * 0.8, h * 0.48, 8, 0.1);
    drawDoodleArrow(ctx, sx * 0.7, h * 0.13, sx * 0.88, h * 0.19, 0.1);
    drawDoodleStar(ctx, w - sx * 0.5 - colW * 0.18, h * 0.26, 15, -0.25, 0.12);
    drawDoodleHeart(ctx, w - sx * 0.5 + colW * 0.14, h * 0.62, 14, 0.2, 0.11);
    drawDoodleSpiral(ctx, w - sx * 0.5 - colW * 0.1, h * 0.92, 15, -0.4, 0.11);
    drawDoodleWave(ctx, w - sx * 0.8, h * 0.56, w - sx * 0.2, h * 0.58, -8, 0.1);
    drawDoodleArrow(ctx, w - sx * 0.7, h * 0.1, w - sx * 0.88, h * 0.16, 0.1);
    drawDoodleDots(ctx, sx * 0.26, h * 0.9, 5, 9, 0.11);
    drawDoodleDots(ctx, w - sx * 0.26, h * 0.72, 5, 9, 0.11);
    drawCrease(ctx, sx * 0.18, h * 0.08, sx * 0.82, h * 0.94, 0.07);
    drawCrease(ctx, w - sx * 0.18, h * 0.08, w - sx * 0.82, h * 0.94, 0.07);
    // 页边缝线与糖纸涂鸦（小幅增强整页拼贴）
    drawStitchLine(ctx, sx * 0.1, h * 0.1, sx * 0.1, h * 0.9, 12, 10, 0.15, 2);
    drawStitchLine(ctx, w - sx * 0.1, h * 0.1, w - sx * 0.1, h * 0.9, 12, 10, 0.15, 2);
    drawDoodleCandyWrapper(ctx, sx * 0.5, h * 0.12, clamp(colW * 0.13, 14, 24), -0.2, 0.14);
    drawDoodleCandyWrapper(ctx, w - sx * 0.5, h * 0.9, clamp(colW * 0.13, 14, 24), 0.2, 0.14);
  } else {
    const topM = sy;
    const botM = h - (sy + sh);
    if (topM > 40) {
      drawPaperScrap(ctx, w * 0.5, topM * 0.28, w * 0.72, topM * 0.62, -0.015, '#d8ac74', 541, 5);
      drawPaperScrap(ctx, w * 0.32, topM * 0.22, w * 0.4, topM * 0.45, 0.025, '#f0d7ad', 543, 4);
      drawTape(ctx, w * 0.2, topM * 0.34, 54, 17, -0.5);
      drawTape(ctx, w * 0.82, topM * 0.3, 52, 16, 0.5);
      drawDoodleHeart(ctx, w * 0.5, topM * 0.26, 11, -0.12, 0.11);
      drawDoodleDots(ctx, w * 0.66, topM * 0.36, 4, 7, 0.11);
      drawCorrugatedStrip(ctx, w * 0.08, topM * 0.5, 18, topM * 0.56, 0.012, true, 547);
      drawCorrugatedStrip(ctx, w * 0.92, topM * 0.5, 18, topM * 0.56, -0.012, true, 549);
    }
    if (botM > 26) {
      drawPaperScrap(ctx, w * 0.5, h - botM * 0.28, w * 0.8, botM * 0.7, 0.012, '#c6915a', 551, 5);
      drawPaperScrap(ctx, w * 0.68, h - botM * 0.26, w * 0.36, botM * 0.46, -0.02, '#e6c089', 553, 4);
      drawTape(ctx, w * 0.78, h - botM * 0.34, 50, 16, 0.48);
      drawDoodleSpiral(ctx, w * 0.14, h - botM * 0.35, 12, 0.3, 0.1);
      drawDoodleWave(ctx, w * 0.6, h - botM * 0.32, w * 0.86, h - botM * 0.32, 5, 0.1);
    }
    if (topM > 40) drawStitchLine(ctx, w * 0.12, topM * 0.72, w * 0.88, topM * 0.72, 12, 9, 0.14, 2);
    if (botM > 26) drawStitchLine(ctx, w * 0.12, h - botM * 0.72, w * 0.88, h - botM * 0.72, 12, 9, 0.14, 2);
  }
}

/** 舞台外缘瓦楞纸箱边：瓦楞纸板窄边 + 封箱胶带贴边 + 订书钉（集中在边缘与四角，中央保持干净） */
function drawStageBorderCollage(ctx: CanvasRenderingContext2D): void {
  const W = STAGE_WIDTH;
  const H = STAGE_HEIGHT;
  // 外缘瓦楞纸板窄边（露出瓦楞芯条纹，像纸箱裁切边）
  drawBoxFluteEdge(ctx, W / 2, 4, W + 36, 18, true, 0x9a01, 0, 4);
  drawBoxFluteEdge(ctx, 4, H / 2, H + 36, 18, false, 0x9a05, 4, 0);
  drawBoxFluteEdge(ctx, W - 4, H / 2, H + 36, 18, false, 0x9a07, -4, 0);
  // 四角封箱胶带贴边
  drawTape(ctx, 44, 36, 64, 20, -0.58);
  drawTape(ctx, W - 44, 36, 62, 19, 0.58);
  drawTape(ctx, 46, 1136, 60, 19, 0.55);
  drawTape(ctx, W - 46, 1136, 58, 18, -0.55);
  // 四角订书钉
  drawBoxStaple(ctx, 96, 20, 0.1, 1);
  drawBoxStaple(ctx, W - 96, 20, -0.1, 1);
  drawBoxStaple(ctx, 86, 1112, -0.08, 1);
  drawBoxStaple(ctx, W - 86, 1112, 0.08, 1);
}

/** 手缝虚线：深棕线 + 偏移奶油高光，模拟布料/纸片缝线 */
function drawStitchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash = 10,
  gap = 8,
  alpha = 0.22,
  width = 1.8,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([dash, gap]);
  ctx.strokeStyle = `rgba(74,44,23,${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,244,214,${(alpha * 0.75).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.8, width * 0.55);
  ctx.beginPath();
  ctx.moveTo(x1 + 1.2, y1 + 1.4);
  ctx.lineTo(x2 + 1.2, y2 + 1.4);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：糖纸扭结糖 */
function drawDoodleCandyWrapper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  doodleStyle(ctx, alpha, Math.max(1.6, r * 0.11));
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.62, r * 0.46, 0, 0, TAU);
  ctx.stroke();
  for (const s of SIDES) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.58, -r * 0.2);
    ctx.lineTo(s * r * 1.12, -r * 0.52);
    ctx.lineTo(s * r * 0.94, 0);
    ctx.lineTo(s * r * 1.12, r * 0.52);
    ctx.lineTo(s * r * 0.58, r * 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * r * 0.68, -r * 0.08);
    ctx.lineTo(s * r * 1.0, -r * 0.28);
    ctx.moveTo(s * r * 0.68, r * 0.08);
    ctx.lineTo(s * r * 1.0, r * 0.28);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, -r * 0.12);
  ctx.quadraticCurveTo(0, -r * 0.36, r * 0.32, -r * 0.1);
  ctx.moveTo(-r * 0.32, r * 0.12);
  ctx.quadraticCurveTo(0, r * 0.34, r * 0.32, r * 0.1);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：棒棒糖（糖盘 + 旋纹 + 糖棍） */
function drawDoodleLollipop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  doodleStyle(ctx, alpha, Math.max(1.6, r * 0.12));
  ctx.beginPath();
  ctx.moveTo(0, r * 0.82);
  ctx.lineTo(0, r * 1.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, TAU);
  ctx.stroke();
  windSpiralPath(ctx, 0, 0, r * 0.68, r * 0.12, 0.4, TAU * 1.15, 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, Math.PI * 1.05, Math.PI * 1.38);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：两端扭结的旋涡硬糖 */
function drawDoodleSwirlCandy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  doodleStyle(ctx, alpha, Math.max(1.6, r * 0.12));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  windSpiralPath(ctx, 0, 0, r * 0.86, r * 0.14, 0.2, TAU * 1.4, 22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, Math.PI * 1.08, Math.PI * 1.4);
  ctx.stroke();
  for (const s of SIDES) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.96, -r * 0.24);
    ctx.lineTo(s * r * 1.36, -r * 0.42);
    ctx.lineTo(s * r * 1.24, 0);
    ctx.lineTo(s * r * 1.36, r * 0.42);
    ctx.lineTo(s * r * 0.96, r * 0.24);
    ctx.stroke();
  }
  ctx.restore();
}

/** 纸箱瓦楞裁切边：撕边纸面 + 瓦楞芯沟槽 + 落向箱内的叠层投影（静态缓存，避免 shadowBlur） */
function drawBoxFluteEdge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  thickness: number,
  horizontal: boolean,
  seed: number,
  shadowDx: number,
  shadowDy: number,
): void {
  const w = horizontal ? length : thickness;
  const h = horizontal ? thickness : length;
  ctx.save();
  ctx.translate(cx, cy);
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(shadowDx * (1 - k * 0.25), shadowDy * (1 - k * 0.25));
    traceTornRect(ctx, 0, 0, w, h, seed, 1.5);
    ctx.fillStyle = k === 0 ? 'rgba(52,28,12,0.2)' : 'rgba(52,28,12,0.1)';
    ctx.fill();
    ctx.restore();
  }
  traceTornRect(ctx, 0, 0, w, h, seed, 1.5);
  const base = ctx.createLinearGradient(
    horizontal ? 0 : -w / 2,
    horizontal ? -h / 2 : 0,
    horizontal ? 0 : w / 2,
    horizontal ? h / 2 : 0,
  );
  base.addColorStop(0, '#d8aa72');
  base.addColorStop(0.5, '#c18d56');
  base.addColorStop(1, '#a67240');
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.5);
  ctx.clip();
  if (horizontal) {
    for (let x = -w / 2 + 2, i = 0; x < w / 2; x += 10, i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,232,192,0.34)' : 'rgba(92,54,24,0.44)';
      ctx.fillRect(x, -h / 2, 4.8, h);
    }
    const edge = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    edge.addColorStop(0, 'rgba(58,32,14,0.26)');
    edge.addColorStop(0.4, 'rgba(58,32,14,0)');
    edge.addColorStop(1, 'rgba(255,236,200,0.12)');
    ctx.fillStyle = edge;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  } else {
    for (let y = -h / 2 + 2, i = 0; y < h / 2; y += 10, i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,232,192,0.34)' : 'rgba(92,54,24,0.44)';
      ctx.fillRect(-w / 2, y, w, 4.8);
    }
    const edge = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    edge.addColorStop(0, 'rgba(58,32,14,0.26)');
    edge.addColorStop(0.4, 'rgba(58,32,14,0)');
    edge.addColorStop(1, 'rgba(255,236,200,0.12)');
    ctx.fillStyle = edge;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.5);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(74,44,23,0.46)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  traceTornRect(ctx, 0, 0, w - 3, h - 3, seed, 1.2);
  ctx.strokeStyle = 'rgba(255,238,204,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** 牛皮纸封箱胶带：撕边 + 纸纤维 + 轻微高光/投影 */
function drawKraftTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  fillTornShadow(ctx, 0, 0, w, h, seed, 1.3, 2.2, 3.2, 0.3, 3.4);
  traceTornRect(ctx, 0, 0, w, h, seed, 1.3);
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, 'rgba(190,148,98,0.9)');
  g.addColorStop(0.5, 'rgba(176,134,88,0.86)');
  g.addColorStop(1, 'rgba(158,118,74,0.9)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.3);
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    const fx = (hash01(i * 1.7 + 0.5, seed) - 0.5) * w * 0.86;
    const fy = (hash01(i * 2.3 + 1.1, seed + 13) - 0.5) * h * 0.72;
    const fl = 5 + hash01(i * 3.1, seed + 23) * 10;
    const fa = hash01(i * 4.7, seed + 31) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(96,62,30,0.16)' : 'rgba(255,244,214,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,248,228,0.14)';
  ctx.fillRect(-w / 2, -h / 2, w, Math.max(2, h * 0.16));
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.3);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,240,210,0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  traceTornRect(ctx, 0, 0, w - 2, h - 2, seed, 1);
  ctx.strokeStyle = 'rgba(86,54,26,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** 订书钉：小 U 形金属钉（深棕灰 + 奶油高光 + 偏移投影） */
function drawBoxStaple(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(-5.2, -4);
    ctx.lineTo(-5.2, 2);
    ctx.lineTo(5.2, 2);
    ctx.lineTo(5.2, -4);
  };
  ctx.save();
  ctx.translate(1, 1.4);
  trace();
  ctx.strokeStyle = 'rgba(48,32,20,0.26)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();
  trace();
  ctx.strokeStyle = 'rgba(74,58,44,0.72)';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.save();
  ctx.translate(-0.5, -0.6);
  trace();
  ctx.strokeStyle = 'rgba(255,240,214,0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/** 圆形印章：双圈 + 环刻度 + 原创小图标（0 旋涡糖 / 1 星 / 2 向上双箭头 / 3 绳圈） */
function drawBoxStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  icon: 0 | 1 | 2 | 3,
  alpha: number,
  tone: 'brown' | 'blue',
): void {
  const ink = tone === 'brown' ? `rgba(122,64,42,${alpha.toFixed(3)})` : `rgba(72,102,114,${alpha.toFixed(3)})`;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const draw = (): void => {
    ctx.lineWidth = Math.max(1.4, r * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
      ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
      ctx.stroke();
    }
    if (icon === 0) {
      windSpiralPath(ctx, 0, 0, r * 0.1, r * 0.52, 0.3, TAU * 1.25, 22);
      ctx.lineWidth = Math.max(1.3, r * 0.09);
      ctx.stroke();
    } else if (icon === 1) {
      starPath(ctx, 0, 0, r * 0.5, r * 0.23, -0.2);
      ctx.lineWidth = Math.max(1.3, r * 0.08);
      ctx.stroke();
    } else if (icon === 2) {
      ctx.lineWidth = Math.max(1.4, r * 0.1);
      for (const off of [-0.18, 0.16]) {
        ctx.beginPath();
        ctx.moveTo(0, r * (0.42 + off));
        ctx.lineTo(0, r * (-0.34 + off));
        ctx.moveTo(-r * 0.3, r * (-0.08 + off));
        ctx.lineTo(0, r * (-0.4 + off));
        ctx.lineTo(r * 0.3, r * (-0.08 + off));
        ctx.stroke();
      }
    } else {
      ctx.lineWidth = Math.max(1.3, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(-r * 0.08, -r * 0.06, r * 0.36, r * 0.24, 0.5, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.1, r * 0.08, r * 0.36, r * 0.24, 0.5, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.3, r * 0.24);
      ctx.quadraticCurveTo(r * 0.48, r * 0.4, r * 0.2, r * 0.44);
      ctx.stroke();
    }
  };
  draw();
  ctx.translate(0.8, 0.6);
  ctx.globalAlpha = 0.35;
  draw();
  ctx.restore();
}

/** 纸箱标签：撕边浅纸 + 原创几何图标/条码状竖线/抽象手写线（无文字、无品牌） */
function drawBoxLabel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
  kind: 0 | 1 | 2,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  fillTornShadow(ctx, 0, 0, w, h, seed, 1.4, 2, 3.2, 0.3, 3.4);
  traceTornRect(ctx, 0, 0, w, h, seed, 1.4);
  ctx.fillStyle = kind === 1 ? '#f2e2c2' : '#eedcb8';
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.4);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  sheen.addColorStop(0, 'rgba(255,250,236,0.34)');
  sheen.addColorStop(1, 'rgba(118,80,42,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  for (let i = 0; i < 6; i++) {
    const fx = (hash01(i * 2.1 + 0.4, seed) - 0.5) * w * 0.8;
    const fy = (hash01(i * 3.3 + 0.9, seed + 11) - 0.5) * h * 0.7;
    const fl = 4 + hash01(i * 4.1, seed + 19) * 8;
    const fa = hash01(i * 5.7, seed + 29) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(110,74,38,0.12)' : 'rgba(255,248,230,0.2)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  const ink = 'rgba(88,56,28,0.5)';
  const accent = kind === 1 ? 'rgba(122,64,44,0.46)' : 'rgba(72,102,114,0.46)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = (x1: number, y1: number, x2: number, y2: number, width = 1.5, color = ink): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  if (kind === 0) {
    ctx.fillStyle = accent;
    ctx.fillRect(-w / 2 + 5, -h / 2 + 5, w - 10, Math.max(3, h * 0.1));
    const ax = -w / 2 + w * 0.26;
    const ay = -h / 2 + h * 0.42;
    const ar = Math.min(w, h) * 0.13;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    for (const off of [-ar * 0.35, ar * 0.35]) {
      ctx.beginPath();
      ctx.moveTo(ax, ay + ar + off);
      ctx.lineTo(ax, ay - ar + off);
      ctx.moveTo(ax - ar * 0.62, ay - ar * 0.24 + off);
      ctx.lineTo(ax, ay - ar + off);
      ctx.lineTo(ax + ar * 0.62, ay - ar * 0.24 + off);
      ctx.stroke();
    }
    const lx = -w / 2 + w * 0.44;
    const lw = w * 0.42;
    line(lx, -h / 2 + h * 0.3, lx + lw * 0.82, -h / 2 + h * 0.3, 1.5);
    line(lx, -h / 2 + h * 0.42, lx + lw, -h / 2 + h * 0.42, 1.5);
    line(lx, -h / 2 + h * 0.54, lx + lw * 0.66, -h / 2 + h * 0.54, 1.5);
    let bx = -w / 2 + w * 0.14;
    const by = h / 2 - Math.max(6, h * 0.22);
    const bh = Math.max(5, h * 0.14);
    let bi = 0;
    while (bx < w / 2 - w * 0.14) {
      const bw = 1 + hash01(bi * 1.7 + 0.6, seed + 41) * 2.2;
      ctx.fillStyle = ink;
      ctx.fillRect(bx, by, bw, bh);
      bx += bw + 2.2 + hash01(bi * 2.3, seed + 43) * 1.4;
      bi++;
    }
  } else if (kind === 1) {
    const r = Math.min(w, h) * 0.2;
    const cyIcon = -h / 2 + h * 0.32;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, cyIcon, r, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, cyIcon, r * 0.76, 0, TAU);
    ctx.stroke();
    windSpiralPath(ctx, 0, cyIcon, r * 0.12, r * 0.55, 0.3, TAU * 1.25, 18);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    line(-w * 0.3, h * 0.08, w * 0.26, h * 0.08, 1.5);
    line(-w * 0.24, h * 0.2, w * 0.14, h * 0.2, 1.5);
    starPath(ctx, w * 0.22, h * 0.3, Math.min(w, h) * 0.08, Math.min(w, h) * 0.038, 0.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else {
    let bx = -w / 2 + w * 0.12;
    const by = -h / 2 + h * 0.14;
    const bh = Math.max(8, h * 0.24);
    let bi = 0;
    while (bx < w / 2 - w * 0.12) {
      const bw = 1 + hash01(bi * 1.3 + 0.2, seed + 51) * 2.4;
      ctx.fillStyle = ink;
      ctx.fillRect(bx, by, bw, bh);
      bx += bw + 2.4 + hash01(bi * 2.9, seed + 53) * 1.6;
      bi++;
    }
    const lx = -w / 2 + w * 0.18;
    const ly = h / 2 - h * 0.36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(lx + w * 0.16, ly, w * 0.13, h * 0.07, -0.35, 0.2, TAU * 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(lx + w * 0.19, ly + h * 0.02, w * 0.08, h * 0.045, -0.35, 0.4, TAU * 0.9);
    ctx.stroke();
    line(-w / 2 + w * 0.44, ly - h * 0.02, w / 2 - w * 0.12, ly - h * 0.02, 1.4);
    line(-w / 2 + w * 0.44, ly + h * 0.07, w / 2 - w * 0.2, ly + h * 0.07, 1.4);
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, 1.4);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(74,44,23,0.36)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/** 纸箱邮票：锯齿边小方票 + 内框 + 旋涡糖小图标（原创几何，无文字） */
function drawBoxPostageStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const half = size / 2;
  const n = 5;
  const step = size / n;
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(-half, -half);
    for (let i = 0; i < n; i++) {
      const x0 = -half + i * step;
      ctx.quadraticCurveTo(x0 + step * 0.5, -half - step * 0.3, x0 + step, -half);
    }
    for (let i = 0; i < n; i++) {
      const y0 = -half + i * step;
      ctx.quadraticCurveTo(half + step * 0.3, y0 + step * 0.5, half, y0 + step);
    }
    for (let i = 0; i < n; i++) {
      const x0 = half - i * step;
      ctx.quadraticCurveTo(x0 - step * 0.5, half + step * 0.3, x0 - step, half);
    }
    for (let i = 0; i < n; i++) {
      const y0 = half - i * step;
      ctx.quadraticCurveTo(-half - step * 0.3, y0 - step * 0.5, -half, y0 - step);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(2, 3.2);
  trace();
  ctx.fillStyle = 'rgba(52,28,12,0.26)';
  ctx.fill();
  ctx.restore();
  trace();
  ctx.fillStyle = '#f2e2c2';
  ctx.fill();
  ctx.strokeStyle = 'rgba(74,44,23,0.34)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(116,78,42,0.46)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-half + size * 0.18, -half + size * 0.18, size * 0.64, size * 0.64);
  ctx.strokeStyle = 'rgba(122,64,44,0.5)';
  ctx.lineWidth = 1.4;
  windSpiralPath(ctx, 0, 0, size * 0.05, size * 0.22, 0.3, TAU * 1.25, 16);
  ctx.stroke();
  ctx.fillStyle = 'rgba(72,102,114,0.4)';
  ctx.fillRect(-size * 0.16, -half + size * 0.12, size * 0.32, Math.max(1.6, size * 0.06));
  ctx.restore();
}

/** 纸箱水渍：低对比叠环 + 淡晕（静态缓存，无 shadowBlur） */
function drawBoxWaterStain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  seed: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((hash01(seed, 7.3) - 0.5) * 0.8);
  const g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
  g.addColorStop(0, `rgba(92,58,26,${(alpha * 0.25).toFixed(3)})`);
  g.addColorStop(0.65, `rgba(92,58,26,${(alpha * 0.5).toFixed(3)})`);
  g.addColorStop(0.86, `rgba(92,58,26,${(alpha * 0.8).toFixed(3)})`);
  g.addColorStop(1, 'rgba(92,58,26,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.82, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = `rgba(92,58,26,${(alpha * 0.9).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.9, r * 0.74, 0, 0.2, TAU * 0.94);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,236,200,${(alpha * 0.55).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(-r * 0.05, -r * 0.04, r * 0.86, r * 0.7, 0, Math.PI * 1.1, Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();
}

/** 纸板柔和压痕/折痕：深棕细线 + 偏移奶油高光（可弯曲） */
function drawSoftCrease(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  alpha: number,
  width = 1.6,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(74,44,23,${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,236,198,${(alpha * 0.7).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.8, width * 0.55);
  ctx.beginPath();
  ctx.moveTo(x1 + 1.3, y1 + 1.6);
  ctx.quadraticCurveTo(cx + 1.3, cy + 1.6, x2 + 1.3, y2 + 1.6);
  ctx.stroke();
  ctx.restore();
}

/** 铅笔涂鸦：尺子刻度线（直线 + 长短刻度） */
function drawDoodleRuler(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  alpha: number,
): void {
  ctx.save();
  doodleStyle(ctx, alpha, 1.8);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const count = Math.max(3, Math.floor(len / 11));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const tl = i % 4 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + nx * tl, py + ny * tl);
    ctx.stroke();
  }
  ctx.restore();
}

/** 铅笔涂鸦：绳圈（开口叠绳 + 绳尾，不画团块） */
function drawDoodleRopeLoop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  doodleStyle(ctx, alpha, Math.max(1.5, r * 0.12));
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.9, r * 0.58, -0.25, 0.15, TAU * 0.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(r * 0.08, r * 0.04, r * 0.6, r * 0.38, -0.25, 0.35, TAU * 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(r * 0.82, -r * 0.34);
  ctx.quadraticCurveTo(r * 1.05, -r * 0.05, r * 0.72, r * 0.4);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + i * 1.15;
    const px = Math.cos(a) * r * 0.82;
    const py = Math.sin(a) * r * 0.52;
    ctx.beginPath();
    ctx.moveTo(px - r * 0.1, py + r * 0.08);
    ctx.lineTo(px + r * 0.1, py - r * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

/** 舞台内部「打开的瓦楞纸箱」底层：四壁折盖/瓦楞纹/箱角暗部/折痕接缝 + 中央浅色纸箱底板（静态缓存） */
function drawCardboardBoxBase(ctx: CanvasRenderingContext2D): void {
  const W = STAGE_WIDTH;
  const H = STAGE_HEIGHT;
  const fx0 = 80;
  const fx1 = 640;
  const fy0 = 88;
  const fy1 = 1112;

  // 1) 四块梯形内壁：从外框向底板收拢，形成往打开的纸箱里看的纵深
  const walls: readonly {
    readonly pts: readonly (readonly [number, number])[];
    readonly g: readonly [number, number, number, number];
    readonly stops: readonly (readonly [number, string])[];
    readonly flutes: 'v' | 'h';
  }[] = [
    {
      pts: [
        [0, 0],
        [W, 0],
        [fx1, fy0],
        [fx0, fy0],
      ],
      g: [0, 0, 0, fy0],
      stops: [
        [0, '#b58550'],
        [0.55, '#c08d57'],
        [1, '#b17d48'],
      ],
      flutes: 'v',
    },
    {
      pts: [
        [W, 0],
        [W, GROUND_Y],
        [fx1, fy1],
        [fx1, fy0],
      ],
      g: [fx1, 0, W, 0],
      stops: [
        [0, '#b07b45'],
        [0.55, '#a4703e'],
        [1, '#936134'],
      ],
      flutes: 'h',
    },
    {
      pts: [
        [W, GROUND_Y],
        [0, GROUND_Y],
        [fx0, fy1],
        [fx1, fy1],
      ],
      g: [0, fy1, 0, GROUND_Y],
      stops: [
        [0, '#ab7744'],
        [0.5, '#9d6a3a'],
        [1, '#8f5f33'],
      ],
      flutes: 'v',
    },
    {
      pts: [
        [0, GROUND_Y],
        [0, 0],
        [fx0, fy0],
        [fx0, fy1],
      ],
      g: [0, 0, fx0, 0],
      stops: [
        [0, '#b8844f'],
        [0.5, '#c18d57'],
        [1, '#ad7844'],
      ],
      flutes: 'h',
    },
  ];

  for (const wall of walls) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wall.pts[0][0], wall.pts[0][1]);
    for (let i = 1; i < wall.pts.length; i++) ctx.lineTo(wall.pts[i][0], wall.pts[i][1]);
    ctx.closePath();
    const grad = ctx.createLinearGradient(wall.g[0], wall.g[1], wall.g[2], wall.g[3]);
    for (const [t, c] of wall.stops) grad.addColorStop(t, c);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (wall.flutes === 'v') {
      for (let x = -4, i = 0; x < W + 8; x += 11, i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,226,182,0.08)' : 'rgba(84,48,20,0.11)';
        ctx.fillRect(x, 0, 5.5, GROUND_Y);
      }
    } else {
      for (let y = -4, i = 0; y < GROUND_Y + 8; y += 11, i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,226,182,0.08)' : 'rgba(84,48,20,0.11)';
        ctx.fillRect(0, y, W, 5.5);
      }
    }
    ctx.restore();
    ctx.restore();
  }

  // 2) 箱壁外缘压暗、近底板折线提亮 + 四角暗部层次（只画在箱壁区域，底板另绘）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, GROUND_Y);
  ctx.rect(fx0, fy0, fx1 - fx0, fy1 - fy0);
  ctx.clip('evenodd');
  const edgeShades: readonly {
    readonly g: readonly [number, number, number, number];
    readonly stops: readonly (readonly [number, string])[];
  }[] = [
    {
      g: [0, 0, 0, 122],
      stops: [
        [0, 'rgba(58,34,14,0.2)'],
        [1, 'rgba(58,34,14,0)'],
      ],
    },
    {
      g: [0, 0, 122, 0],
      stops: [
        [0, 'rgba(58,34,14,0.18)'],
        [1, 'rgba(58,34,14,0)'],
      ],
    },
    {
      g: [W, 0, W - 132, 0],
      stops: [
        [0, 'rgba(52,30,12,0.24)'],
        [1, 'rgba(52,30,12,0)'],
      ],
    },
    {
      g: [0, GROUND_Y, 0, GROUND_Y - 122],
      stops: [
        [0, 'rgba(52,30,12,0.2)'],
        [1, 'rgba(52,30,12,0)'],
      ],
    },
  ];
  for (const s of edgeShades) {
    const g = ctx.createLinearGradient(s.g[0], s.g[1], s.g[2], s.g[3]);
    for (const [t, c] of s.stops) g.addColorStop(t, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  const cornerPts: readonly (readonly [number, number])[] = [
    [0, 0],
    [W, 0],
    [0, GROUND_Y],
    [W, GROUND_Y],
  ];
  for (const [cx, cy] of cornerPts) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 230);
    g.addColorStop(0, 'rgba(52,30,12,0.26)');
    g.addColorStop(0.55, 'rgba(52,30,12,0.1)');
    g.addColorStop(1, 'rgba(52,30,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // 箱壁纸纤维与颗粒（底板会盖住中央，只留在箱壁上）
  const wallRand = mulberry32(0x77aa22);
  for (let i = 0; i < 110; i++) {
    const x = wallRand() * W;
    const y = wallRand() * H;
    const r = 0.7 + wallRand() * 1.5;
    if (x > fx0 && x < fx1 && y > fy0 && y < fy1) continue;
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(70,42,20,${(0.08 + wallRand() * 0.08).toFixed(3)})`
        : `rgba(255,232,194,${(0.07 + wallRand() * 0.08).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 45; i++) {
    const x = wallRand() * W;
    const y = wallRand() * H;
    const len = 6 + wallRand() * 14;
    const a = wallRand() * Math.PI;
    if (x > fx0 && x < fx1 && y > fy0 && y < fy1) continue;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(70,42,20,0.1)' : 'rgba(255,232,194,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // 3) 箱角折线接缝（外角 → 底板内角）与折盖折痕
  const seams: readonly (readonly [number, number, number, number])[] = [
    [0, 0, fx0, fy0],
    [W, 0, fx1, fy0],
    [W, GROUND_Y, fx1, fy1],
    [0, GROUND_Y, fx0, fy1],
  ];
  for (const [x1, y1, x2, y2] of seams) {
    drawSoftCrease(ctx, x1, y1, (x1 + x2) / 2, (y1 + y2) / 2, x2, y2, 0.34, 2.2);
  }
  drawSoftCrease(ctx, fx0, 54, W / 2, 56, fx1, 54, 0.2, 1.8);
  drawSoftCrease(ctx, W / 2, 0, W / 2, fy0 / 2, W / 2, fy0, 0.24, 1.8);
  drawSoftCrease(ctx, 42, fy0, 43, (fy0 + fy1) / 2, 42, fy1, 0.14, 1.6);
  drawSoftCrease(ctx, W - 42, fy0, W - 43, (fy0 + fy1) / 2, W - 42, fy1, 0.14, 1.6);
  drawSoftCrease(ctx, fx0, 1148, W / 2, 1150, fx1, 1148, 0.16, 1.6);

  // 4) 中央浅色纸箱底板（撕边浅牛皮纸/奶油纸）：承载玩法，中心保持低对比
  const linerCx = (fx0 + fx1) / 2;
  const linerCy = (fy0 + fy1) / 2;
  const linerW = fx1 - fx0;
  const linerH = fy1 - fy0;
  const linerSeed = 0x8b11;
  for (let k = 0; k < 2; k++) {
    const grow = (2 - k) * 4;
    traceTornRect(ctx, linerCx, linerCy + 3 + (2 - k) * 2, linerW + grow * 2, linerH + grow * 2, linerSeed, 4.5);
    ctx.fillStyle = `rgba(52,28,12,${(0.09 + k * 0.04).toFixed(3)})`;
    ctx.fill();
  }
  traceTornRect(ctx, linerCx, linerCy, linerW, linerH, linerSeed, 4.5);
  const linerGrad = ctx.createLinearGradient(0, fy0, 0, fy1);
  linerGrad.addColorStop(0, '#fbf0d8');
  linerGrad.addColorStop(0.32, '#f9e9cd');
  linerGrad.addColorStop(0.7, '#f6e2c4');
  linerGrad.addColorStop(1, '#f1dab6');
  ctx.fillStyle = linerGrad;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, linerCx, linerCy, linerW, linerH, linerSeed, 4.5);
  ctx.clip();
  const glow = ctx.createRadialGradient(360, 540, 70, 360, 560, 720);
  glow.addColorStop(0, 'rgba(255,251,238,0.44)');
  glow.addColorStop(0.58, 'rgba(255,246,224,0.12)');
  glow.addColorStop(1, 'rgba(255,246,224,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(fx0, fy0, linerW, linerH);
  const blotX = fx0 + hash01(3.1, 0x8b21) * linerW;
  const blotY = fy0 + hash01(6.7, 0x8b23) * linerH;
  const blotR = 200 + hash01(9.3, 0x8b25) * 140;
  const blot = ctx.createRadialGradient(blotX, blotY, 0, blotX, blotY, blotR);
  blot.addColorStop(0, 'rgba(255,247,226,0.16)');
  blot.addColorStop(1, 'rgba(255,247,226,0)');
  ctx.fillStyle = blot;
  ctx.fillRect(fx0, fy0, linerW, linerH);
  const linerRand = mulberry32(0x77aa11);
  for (let i = 0; i < 150; i++) {
    const fx = fx0 + linerRand() * linerW;
    const fy = fy0 + linerRand() * linerH;
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(110,72,34,${(0.04 + linerRand() * 0.05).toFixed(3)})`
        : `rgba(255,244,214,${(0.06 + linerRand() * 0.08).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 0.8 + linerRand() * 1.5, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 40; i++) {
    const fx = fx0 + linerRand() * linerW;
    const fy = fy0 + linerRand() * linerH;
    const fl = 8 + linerRand() * 16;
    const fa = linerRand() * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(110,72,34,0.055)' : 'rgba(255,244,214,0.08)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  // 底板四边内投影（只画窄条，箱壁压在底板上边缘略深，中心干净）
  const topShade = ctx.createLinearGradient(0, fy0, 0, fy0 + 46);
  topShade.addColorStop(0, 'rgba(74,44,23,0.16)');
  topShade.addColorStop(1, 'rgba(74,44,23,0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(fx0, fy0, linerW, 46);
  const botShade = ctx.createLinearGradient(0, fy1, 0, fy1 - 42);
  botShade.addColorStop(0, 'rgba(74,44,23,0.14)');
  botShade.addColorStop(1, 'rgba(74,44,23,0)');
  ctx.fillStyle = botShade;
  ctx.fillRect(fx0, fy1 - 42, linerW, 42);
  const leftShade = ctx.createLinearGradient(fx0, 0, fx0 + 40, 0);
  leftShade.addColorStop(0, 'rgba(74,44,23,0.12)');
  leftShade.addColorStop(1, 'rgba(74,44,23,0)');
  ctx.fillStyle = leftShade;
  ctx.fillRect(fx0, fy0, 40, linerH);
  const rightShade = ctx.createLinearGradient(fx1, 0, fx1 - 44, 0);
  rightShade.addColorStop(0, 'rgba(74,44,23,0.16)');
  rightShade.addColorStop(1, 'rgba(74,44,23,0)');
  ctx.fillStyle = rightShade;
  ctx.fillRect(fx1 - 44, fy0, 44, linerH);
  // 底板折线（底部横向折线 + 短中缝，低对比，不穿过核心玩法区）
  drawSoftCrease(ctx, fx0 + 20, 1062, 360, 1064, fx1 - 20, 1062, 0.1, 1.5);
  drawSoftCrease(ctx, 360, 1064, 360, 1088, 360, fy1 - 8, 0.09, 1.5);
  ctx.restore();
  traceTornRect(ctx, linerCx, linerCy, linerW, linerH, linerSeed, 4.5);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,244,216,0.46)';
  ctx.lineWidth = 2;
  ctx.stroke();
  traceTornRect(ctx, linerCx, linerCy, linerW, linerH, linerSeed, 4.5);
  ctx.strokeStyle = 'rgba(74,44,23,0.28)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 5) 底板四边的瓦楞裁切边（露出瓦楞芯条纹，并落投影到箱内）
  drawBoxFluteEdge(ctx, W / 2, fy0, 576, 15, true, 0x8a01, 0, 5);
  drawBoxFluteEdge(ctx, W / 2, fy1, 576, 15, true, 0x8a03, 0, -5);
  drawBoxFluteEdge(ctx, fx0, (fy0 + fy1) / 2, fy1 - fy0, 15, false, 0x8a05, 5, 0);
  drawBoxFluteEdge(ctx, fx1, (fy0 + fy1) / 2, fy1 - fy0, 15, false, 0x8a07, -5, 0);
}

/** 舞台内部纸箱生活细节：胶带补丁/订书钉/标签与印章/铅笔涂鸦/水渍折痕（集中在箱壁与四角，中央留净） */
function drawCardboardBoxDetails(ctx: CanvasRenderingContext2D): void {
  // 箱壁轻微压痕/水渍（低对比）
  drawBoxWaterStain(ctx, 330, 66, 20, 0x8d01, 0.16);
  drawBoxWaterStain(ctx, 690, 252, 24, 0x8d03, 0.15);
  drawBoxWaterStain(ctx, 28, 1076, 28, 0x8d05, 0.16);
  drawBoxWaterStain(ctx, 430, 1138, 18, 0x8d07, 0.14);
  drawSoftCrease(ctx, 12, 130, 26, 300, 58, 470, 0.12, 1.4);
  drawSoftCrease(ctx, 696, 430, 706, 650, 682, 860, 0.12, 1.4);
  drawSoftCrease(ctx, 120, 24, 330, 32, 560, 22, 0.12, 1.4);

  // 顶部折盖：封箱牛皮纸胶带 + 订书钉 + 邮票/标签/印章 + 小涂鸦
  drawKraftTape(ctx, 360, 36, 34, 88, 0, 0x8e01);
  drawBoxStaple(ctx, 196, 64, 0.08, 1);
  drawBoxStaple(ctx, 262, 18, 0.04, 0.9);
  drawBoxStaple(ctx, 628, 68, -0.06, 0.9);
  drawBoxPostageStamp(ctx, 296, 46, 34, 0.06);
  drawBoxLabel(ctx, 558, 42, 112, 48, -0.035, 0, 0x8e11);
  drawBoxStamp(ctx, 126, 44, 19, -0.12, 0, 0.42, 'brown');
  drawDoodleSpiral(ctx, 216, 36, 10, 0.25, 0.22);
  drawDoodleStar(ctx, 486, 28, 8, 0.15, 0.2);

  // 左侧箱壁
  drawDoodleRuler(ctx, 62, 140, 62, 292, 0.22);
  drawTape(ctx, 40, 334, 62, 19, 0.08);
  drawBoxLabel(ctx, 41, 452, 52, 106, -0.02, 1, 0x8e21);
  drawBoxStamp(ctx, 40, 588, 18, 0.1, 2, 0.42, 'blue');
  drawDoodleSwirlCandy(ctx, 42, 680, 16, -0.1, 0.24);
  drawDoodleRopeLoop(ctx, 41, 776, 15, 0.25, 0.24);
  drawDoodleCandyWrapper(ctx, 40, 868, 16, -0.18, 0.24);
  drawDoodleLollipop(ctx, 42, 952, 16, 0.12, 0.24);
  drawBoxStaple(ctx, 64, 190, 0.06, 0.9);
  drawBoxStaple(ctx, 62, 1024, -0.05, 0.9);
  drawKraftTape(ctx, 40, 1064, 56, 18, 0.06, 0x8e23);

  // 右侧箱壁
  drawTape(ctx, 680, 222, 62, 19, -0.07);
  drawBoxLabel(ctx, 679, 352, 54, 106, 0.025, 2, 0x8e31);
  drawBoxStamp(ctx, 680, 506, 19, -0.08, 0, 0.42, 'brown');
  drawDoodleRopeLoop(ctx, 680, 620, 15, -0.22, 0.24);
  drawDoodleLollipop(ctx, 680, 716, 16, -0.12, 0.24);
  drawDoodleSwirlCandy(ctx, 680, 820, 16, 0.1, 0.24);
  drawDoodleCandyWrapper(ctx, 680, 916, 16, 0.18, 0.24);
  drawDoodleRuler(ctx, 656, 980, 656, 1060, 0.2);
  drawBoxStaple(ctx, 658, 176, -0.06, 0.9);
  drawBoxStaple(ctx, 660, 1036, 0.05, 0.9);
  drawBoxStamp(ctx, 680, 1092, 14, 0.15, 1, 0.36, 'blue');

  // 底部箱壁（y 1112–1200，地面托板只露上沿）
  drawBoxStamp(ctx, 164, 1136, 14, 0.08, 3, 0.38, 'brown');
  drawDoodleRuler(ctx, 100, 1148, 252, 1148, 0.2);
  drawDoodleWave(ctx, 300, 1140, 420, 1142, 4, 0.18);
  drawBoxStaple(ctx, 446, 1136, 0.02, 0.9);
  drawBoxLabel(ctx, 548, 1134, 88, 24, -0.01, 2, 0x8e41);

  // 底板边缘小胶带/贴片与低对比涂鸦（避开中央核心玩法区与提示检测区）
  drawTape(ctx, 602, 122, 58, 18, -0.5);
  drawTape(ctx, 112, 1086, 54, 17, 0.45);
  drawKraftTape(ctx, 560, 1092, 52, 18, -0.04, 0x8e51);
  drawDoodleStar(ctx, 126, 282, 10, 0.18, 0.18);
  drawDoodleDots(ctx, 590, 1058, 4, 7, 0.18);
}

/** 风区四角风向小标：卷曲风线 + 纸箭头（奶油衬底 + 墨蓝勾边，局部 x 为风向；不画团块） */
function drawWindCornerMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const traceArrow = (): void => {
    ctx.beginPath();
    ctx.moveTo(-size * 0.52, 0);
    ctx.lineTo(size * 0.42, 0);
  };
  const traceArrowHead = (): void => {
    ctx.beginPath();
    ctx.moveTo(size * 0.4, -size * 0.34);
    ctx.lineTo(size * 0.74, 0);
    ctx.lineTo(size * 0.4, size * 0.34);
    ctx.closePath();
  };
  const traceCurl = (): void => {
    // 尾部卷曲风线 + 顺势短风线，保持卷曲风旋的轻量造型
    windSpiralPath(ctx, -size * 0.86, size * 0.04, size * 0.3, size * 0.09, 0.5, TAU * 0.82, 14);
    const a = 0.5 + TAU * 0.82;
    const ex = -size * 0.86 + Math.cos(a) * size * 0.09;
    const ey = size * 0.04 + Math.sin(a) * size * 0.09;
    ctx.moveTo(ex, ey);
    ctx.quadraticCurveTo(-size * 0.52, -size * 0.18, -size * 0.24, 0);
    ctx.lineTo(-size * 0.04, 0);
    ctx.moveTo(-size * 1.18, -size * 0.42);
    ctx.quadraticCurveTo(-size * 0.86, -size * 0.58, -size * 0.52, -size * 0.44);
  };
  // 奶油衬底
  ctx.strokeStyle = 'rgba(255,248,230,0.86)';
  ctx.lineWidth = 4.6;
  traceArrow();
  ctx.stroke();
  traceCurl();
  ctx.stroke();
  ctx.lineWidth = 3.4;
  traceArrowHead();
  ctx.stroke();
  // 墨蓝主体 + 奶油纸箭头
  ctx.strokeStyle = 'rgba(34,66,86,0.66)';
  ctx.lineWidth = 2.2;
  traceArrow();
  ctx.stroke();
  traceCurl();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,248,230,0.92)';
  traceArrowHead();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 团仔 idle 小剧场周期（秒）；.zcode/tmp/shot-r14-buddy.mjs 复用同一组常量做取样 */
const BUDDY_IDLE_CYCLE = 6.8;
const BUDDY_GAZE_PERIOD = 1.85;
const BUDDY_GAZE_X = [-0.72, 0.72, 0.12, 0, -0.36, 0.48] as const;
const BUDDY_GAZE_Y = [0.14, 0.14, -0.62, 0.05, 0.38, -0.44] as const;

/** 不规则眨眼时间表：6 个间隔 2.15–4.3s（起始间隔约 3.1–4.8s），闭眼 0.10–0.16s，第 3 次连眨两下 */
const BUDDY_BLINK_AT: number[] = [];
const BUDDY_BLINK_DUR: number[] = [];
const BUDDY_BLINK_LOOP: number = (() => {
  let t = 1.05 + hash01(0, 21.7) * 1.4;
  for (let i = 0; i < 6; i++) {
    BUDDY_BLINK_AT.push(t);
    BUDDY_BLINK_DUR.push(0.1 + hash01(i, 26.3) * 0.06);
    if (i === 2 || hash01(i, 27.1) < 0.28) {
      BUDDY_BLINK_AT.push(t + BUDDY_BLINK_DUR[i] + 0.08);
      BUDDY_BLINK_DUR.push(0.09 + hash01(i + 9, 26.3) * 0.03);
    }
    t += 2.15 + hash01(i + 1, 21.7) * 2.15;
  }
  return t;
})();

function buddyBlinkClosed(time: number): boolean {
  const loop = BUDDY_BLINK_LOOP;
  const t = ((time % loop) + loop) % loop;
  for (let i = 0; i < BUDDY_BLINK_AT.length; i++) {
    const local = t - BUDDY_BLINK_AT[i];
    if (local >= 0 && local < BUDDY_BLINK_DUR[i]) {
      const p = local / BUDDY_BLINK_DUR[i];
      return p > 0.18 && p < 0.82;
    }
  }
  return false;
}

interface BuddyIdlePose {
  idle: number;
  breath: number;
  leanX: number;
  widen: number;
  topShift: number;
  squash: number;
  hopY: number;
  hopAir: number;
  stretch: number;
  leafSpread: number;
  leafShake: number;
  leafTwitch: number;
  gazeX: number;
  gazeY: number;
  yawn: number;
  mouthRxDelta: number;
  mouthRyDelta: number;
  tongue: number;
  eyeClose: number;
  eyeSquint: number;
  eyeWiden: number;
  brow: number;
  waveSide: number;
  waveEnv: number;
  patSide: number;
  patEnv: number;
  bellyPulse: number;
  scratchSide: number;
  scratchEnv: number;
  footTapL: number;
  footTapR: number;
  footSquashL: number;
  footSquashR: number;
}

const BUDDY_IDLE_POSE: BuddyIdlePose = {
  idle: 0,
  breath: 0,
  leanX: 0,
  widen: 0,
  topShift: 0,
  squash: 0,
  hopY: 0,
  hopAir: 0,
  stretch: 0,
  leafSpread: 0,
  leafShake: 0,
  leafTwitch: 0,
  gazeX: 0,
  gazeY: 0,
  yawn: 0,
  mouthRxDelta: 0,
  mouthRyDelta: 0,
  tongue: 0,
  eyeClose: 0,
  eyeSquint: 0,
  eyeWiden: 0,
  brow: 0,
  waveSide: 0,
  waveEnv: 0,
  patSide: 0,
  patEnv: 0,
  bellyPulse: 0,
  scratchSide: 0,
  scratchEnv: 0,
  footTapL: 0,
  footTapR: 0,
  footSquashL: 0,
  footSquashR: 0,
};

/**
 * R14 团仔 idle 动画姿态：只依赖 state.time 与已有状态，确定性、可循环、无每帧分配。
 * 空闲权重在 !happy && !sad 时：playing=1，其它阶段（intro 等）0.55 只保留静息呼吸；
 * 随 near 升高用 smoothstep(0.04, 0.32) 平滑淡出到 0，不干扰靠近期待/赢/输动画。
 */
function updateBuddyIdlePose(
  pose: BuddyIdlePose,
  time: number,
  phase: Phase,
  candyVisible: boolean,
  near: number,
  candyDx: number,
  candyDy: number,
  happy: boolean,
  sad: boolean,
): void {
  const nearFade = 1 - smoothstep(0.04, 0.32, near);
  const baseWeight = happy || sad ? 0 : phase === 'playing' ? 1 : 0.55;
  const idle = baseWeight * nearFade;
  const breath = Math.sin(time * 1.848) * 0.72 + Math.sin(time * 0.92 + 0.7) * 0.28;
  pose.idle = idle;
  pose.breath = breath;
  pose.leanX = idle * (Math.sin(time * 0.74) * 1.4 + Math.sin(time * 1.86 + 0.4) * 0.5);
  pose.widen = breath * 0.01 * idle;
  pose.topShift = -breath * 1.4 * idle;
  pose.squash = 0;
  pose.hopY = 0;
  pose.hopAir = 0;
  pose.stretch = 0;
  pose.leafSpread = 0;
  pose.leafShake = 0;
  pose.leafTwitch = 0;
  pose.gazeX = 0;
  pose.gazeY = 0;
  pose.yawn = 0;
  pose.mouthRxDelta = idle * breath * 0.5;
  pose.mouthRyDelta = idle * breath * 0.55;
  pose.tongue = 0;
  pose.eyeClose = 0;
  pose.eyeSquint = 0;
  pose.eyeWiden = 0;
  pose.brow = 0;
  pose.waveSide = 0;
  pose.waveEnv = 0;
  pose.patSide = 0;
  pose.patEnv = 0;
  pose.bellyPulse = 0;
  pose.scratchSide = 0;
  pose.scratchEnv = 0;
  pose.footTapL = 0;
  pose.footTapR = 0;
  pose.footSquashL = 0;
  pose.footSquashR = 0;

  if (idle <= 0.001) return;

  // 视线：每 1.85s 在左/右/上看绳/糖果/前下/右上之间切换，0.34s 平滑过渡并停顿
  const gp = time / BUDDY_GAZE_PERIOD;
  const gi = Math.floor(gp);
  const gf = gp - gi;
  const gCount = BUDDY_GAZE_X.length;
  const cur = Math.floor(hash01(gi * 4.1 + 0.7, 31.1) * gCount) % gCount;
  const prev = Math.floor(hash01((gi - 1) * 4.1 + 0.7, 31.1) * gCount) % gCount;
  const gBlend = smoothstep(0, 0.34, gf);
  const gx = (k: number): number =>
    k === 3 && candyVisible ? clamp(candyDx / 170, -0.85, 0.85) : BUDDY_GAZE_X[k];
  const gy = (k: number): number =>
    k === 3 && candyVisible ? clamp(candyDy / 170, -0.75, 0.75) : BUDDY_GAZE_Y[k];
  pose.gazeX = (gx(prev) + (gx(cur) - gx(prev)) * gBlend) * idle;
  pose.gazeY = (gy(prev) + (gy(cur) - gy(prev)) * gBlend) * idle;

  // 偶发睁大 / 眯眼
  const wc = 6.4;
  const wi = Math.floor(time / wc);
  const wt = time - wi * wc;
  const wAt = 0.6 + hash01(wi, 37.9) * 4.6;
  if (wt > wAt && wt < wAt + 0.6) {
    pose.eyeWiden = Math.max(pose.eyeWiden, Math.sin(((wt - wAt) / 0.6) * Math.PI) * idle);
  }
  const sc = 7.3;
  const si = Math.floor(time / sc);
  const st = time - si * sc;
  const sAt = 0.5 + hash01(si, 43.1) * 5.4;
  if (st > sAt && st < sAt + 0.55) {
    pose.eyeSquint = Math.max(pose.eyeSquint, Math.sin(((st - sAt) / 0.55) * Math.PI) * 0.7 * idle);
  }

  // 偶发舔嘴唇 / 抿嘴（舌头左右扫一下）
  const lc = 5.9;
  const li = Math.floor(time / lc);
  const lt = time - li * lc;
  const lAt = 0.7 + hash01(li, 47.3) * 3.6;
  if (lt > lAt && lt < lAt + 0.46) {
    const p = (lt - lAt) / 0.46;
    const e = Math.sin(p * Math.PI) * idle;
    pose.mouthRxDelta -= e * 1.8;
    pose.mouthRyDelta += e * 1.0;
    pose.tongue += Math.sin(p * Math.PI * 2) * e;
  }

  // 偶发快速抖叶
  const tc = 4.9;
  const ti = Math.floor(time / tc);
  const tt = time - ti * tc;
  if (hash01(ti, 53.7) < 0.72) {
    const tAt = 0.5 + hash01(ti, 55.1) * 3.4;
    if (tt > tAt && tt < tAt + 0.44) {
      const p = (tt - tAt) / 0.44;
      pose.leafTwitch = Math.sin(p * Math.PI * 5) * (1 - p) * 0.12 * idle;
    }
  }

  // 脚趾/脚跟轻点：每 2.9s 一只脚轻抬 ~3.4px 后落地小压扁
  const fc = 2.9;
  const fi = Math.floor(time / fc);
  const ft = time - fi * fc;
  const fAt = 0.35 + hash01(fi, 59.1) * 1.5;
  if (ft > fAt && ft < fAt + 0.62) {
    const p = (ft - fAt) / 0.62;
    const lift = Math.sin(clamp(p / 0.7, 0, 1) * Math.PI) * 3.4 * idle;
    const sq = p > 0.7 ? Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.9 * idle : 0;
    if (hash01(fi, 61.3) > 0.5) {
      pose.footTapR = lift;
      pose.footSquashR = sq;
    } else {
      pose.footTapL = lift;
      pose.footSquashL = sq;
    }
  }

  // 周期性 idle 小剧场：每 6.8s 一轮，按轮次确定性地在 5 种动作间轮换
  const ci = Math.floor(time / BUDDY_IDLE_CYCLE);
  const ct = time - ci * BUDDY_IDLE_CYCLE;
  const actionType = (ci * 2 + (hash01(ci, 5.3) > 0.5 ? 1 : 0)) % 5;
  const actionStart = 1.0 + hash01(ci, 8.9) * 1.0;
  const actionDur = 1.15 + hash01(ci, 9.7) * 0.35;
  const local = ct - actionStart;
  if (local <= 0 || local >= actionDur) return;
  const u = local / actionDur;

  if (actionType === 0) {
    // 0 伸懒腰/深呼吸：身体拉长、双臂上举外展、闭眼、叶子展开，收回轻弹
    const env = smoothstep(0, 0.2, u) * (1 - smoothstep(0.74, 1, u));
    const rebound = Math.sin(clamp((u - 0.76) / 0.24, 0, 1) * Math.PI);
    const s = env * idle;
    pose.stretch = s;
    pose.widen -= 0.022 * s;
    pose.topShift -= 5.2 * s;
    pose.leafSpread = s;
    pose.eyeClose = Math.max(
      pose.eyeClose,
      smoothstep(0.12, 0.32, u) * (1 - smoothstep(0.6, 0.84, u)) * idle,
    );
    pose.mouthRxDelta -= 1.6 * s;
    pose.mouthRyDelta += 2.4 * s;
    pose.bellyPulse = Math.max(pose.bellyPulse, 0.8 * s);
    pose.squash += 0.5 * rebound * idle;
    pose.leafShake += rebound * Math.sin(u * Math.PI * 6) * 0.05 * idle;
  } else if (actionType === 1) {
    // 1 好奇张望：身体轻倾，眼睛左→右/上看绳，挑眉睁大
    const env = smoothstep(0, 0.18, u) * (1 - smoothstep(0.82, 1, u));
    const dir = hash01(ci, 12.3) > 0.5 ? 1 : -1;
    pose.leanX += dir * 3.2 * env * idle;
    pose.topShift -= 1.2 * env * idle;
    pose.gazeX = pose.gazeX * (1 - env) + Math.sin(u * Math.PI * 2) * 0.85 * dir * env * idle;
    pose.gazeY = pose.gazeY * (1 - env) + (-0.35 * Math.sin(u * Math.PI) + 0.1) * env * idle;
    pose.brow = Math.max(pose.brow, env * idle);
    pose.eyeWiden = Math.max(pose.eyeWiden, env * 0.5 * idle);
    pose.leafShake += Math.sin(u * Math.PI * 2) * 0.05 * env * idle;
    pose.leafSpread += 0.35 * env * idle;
  } else if (actionType === 2) {
    // 2 打哈欠/舔嘴：嘴张圆、眯眼、身体微后仰，随后咂嘴 + 舌头扫一下
    const open = smoothstep(0.04, 0.32, u) * (1 - smoothstep(0.54, 0.78, u));
    const smackEnv = smoothstep(0.58, 0.68, u) * (1 - smoothstep(0.88, 1, u));
    const smackOsc = Math.max(0, Math.sin((u - 0.58) * Math.PI * 14));
    const yawn = open * idle;
    pose.yawn = yawn;
    pose.eyeSquint = Math.max(
      pose.eyeSquint,
      smoothstep(0.08, 0.3, u) * (1 - smoothstep(0.58, 0.8, u)) * 0.85 * idle,
    );
    pose.mouthRxDelta -= 10 * yawn;
    pose.mouthRyDelta += 8.5 * yawn;
    pose.mouthRxDelta -= 1.8 * smackEnv * idle;
    pose.mouthRyDelta += 1.5 * smackOsc * smackEnv * idle;
    const lickP = clamp((u - 0.5) / 0.42, 0, 1);
    pose.tongue +=
      Math.sin(lickP * Math.PI * 2) *
      smoothstep(0, 0.15, lickP) *
      (1 - smoothstep(0.82, 1, lickP)) *
      0.9 *
      idle;
    pose.leanX -= (hash01(ci, 13.7) > 0.5 ? 1 : -1) * 1.8 * yawn;
    pose.topShift -= 1.5 * yawn;
    pose.leafShake += 0.04 * yawn;
    pose.brow = Math.max(pose.brow, 0.4 * yawn);
  } else if (actionType === 3) {
    // 3 小跳 / 挥手 / 拍肚子（按轮次哈希选一种）
    const variant = hash01(ci, 15.1);
    if (variant < 0.34) {
      const crouch = Math.sin(clamp(u / 0.14, 0, 1) * Math.PI);
      const air = Math.sin(clamp((u - 0.12) / 0.56, 0, 1) * Math.PI);
      const land = Math.sin(clamp((u - 0.68) / 0.3, 0, 1) * Math.PI);
      const hopHeight = 5.5 + hash01(ci, 17.3) * 2.0;
      pose.hopY = air * hopHeight * idle;
      pose.hopAir = air * idle;
      pose.squash += (crouch * 0.55 + land * 0.85) * idle;
      pose.leafShake += (land * Math.sin(u * Math.PI * 10) * 0.14 + air * 0.04) * idle;
      pose.eyeWiden = Math.max(pose.eyeWiden, air * 0.45 * idle);
      pose.mouthRyDelta += air * 1.6 * idle;
      pose.bellyPulse = Math.max(pose.bellyPulse, land * 0.6 * idle);
    } else if (variant < 0.67) {
      const env = smoothstep(0, 0.2, u) * (1 - smoothstep(0.78, 1, u));
      const side = hash01(ci, 16.7) > 0.5 ? 1 : -1;
      pose.waveSide = side;
      pose.waveEnv = env * idle;
      pose.leanX += side * 1.4 * env * idle;
      pose.eyeSquint = Math.max(pose.eyeSquint, env * 0.22 * idle);
      pose.mouthRyDelta += env * 1.4 * idle;
      pose.leafShake += Math.sin(u * Math.PI * 4) * 0.05 * env * idle;
      pose.brow = Math.max(pose.brow, env * 0.6 * idle);
    } else {
      const env = smoothstep(0, 0.18, u) * (1 - smoothstep(0.8, 1, u));
      const side = hash01(ci, 16.7) > 0.5 ? 1 : -1;
      pose.patSide = side;
      pose.patEnv = env * idle;
      const patOsc = 0.5 + 0.5 * Math.sin(time * 10.5);
      pose.bellyPulse = Math.max(pose.bellyPulse, patOsc * env * idle);
      pose.mouthRyDelta += env * 1.2 * idle;
      pose.leanX += side * 0.8 * env * idle;
      pose.eyeSquint = Math.max(pose.eyeSquint, env * 0.18 * idle);
    }
  } else {
    // 4 挠头 / 晃叶鼓腮（按轮次哈希选一种）
    const env = smoothstep(0, 0.2, u) * (1 - smoothstep(0.8, 1, u));
    if (hash01(ci, 19.9) < 0.58) {
      const side = hash01(ci, 21.3) > 0.5 ? 1 : -1;
      pose.scratchSide = side;
      pose.scratchEnv = env * idle;
      pose.leanX += side * 2.2 * env * idle;
      pose.eyeSquint = Math.max(pose.eyeSquint, env * 0.3 * idle);
      pose.brow = Math.max(pose.brow, env * 0.5 * idle);
      pose.leafShake += Math.sin(u * Math.PI * 6) * 0.06 * env * idle;
      pose.mouthRxDelta -= env * 1.4 * idle;
    } else {
      pose.leafShake += Math.sin(u * Math.PI * 10) * 0.16 * env * idle;
      pose.eyeSquint = Math.max(pose.eyeSquint, env * 0.35 * idle);
      pose.eyeWiden = Math.max(pose.eyeWiden, Math.max(0, Math.sin(u * Math.PI * 4)) * 0.3 * env * idle);
      pose.leanX += Math.sin(u * Math.PI * 10) * 0.8 * env * idle;
      pose.mouthRyDelta += env * 1.2 * idle;
      pose.bellyPulse = Math.max(pose.bellyPulse, env * 0.4 * idle);
      pose.squash += Math.sin(u * Math.PI * 4) * 0.15 * env * idle;
    }
  }

  pose.topShift += pose.squash * 4.6;
  pose.widen += pose.squash * 0.022;
}

export class CanvasRenderer {
  readonly canvas: HTMLCanvasElement;
  layout: StageLayout;

  private readonly c2d: CanvasRenderingContext2D;
  private readonly bg: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly twinkles: Twinkle[] = [];
  private readonly fxRings: FxRing[] = [];
  private fxSeed = 0;
  private prevLevelId = -1;
  private prevPhase: Phase = 'ready';
  private prevTime = -1;
  private prevCandyInBubble = false;
  private prevCandyX = 0;
  private prevCandyY = 0;
  private readonly prevBubbleUsed: boolean[] = [];
  private readonly prevStarCollected: boolean[] = [];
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
    for (let i = 0; i < MAX_FX_RINGS; i++) {
      this.fxRings.push({ active: false, kind: 0, x: 0, y: 0, age: 0, life: 1, seed: 0 });
    }
  }

  /** 把舞台叠层插到 WebGL 画布之后、外壳 HUD / 面板之前 */
  attach(after: HTMLCanvasElement): void {
    const parent = after.parentElement;
    if (!parent) return;
    parent.insertBefore(this.canvas, after.nextSibling);
    // 暖牛皮纸背景上，外壳顶栏标题与底部键盘提示用深棕 + 奶油柔光保证清晰可读
    const title = parent.querySelector<HTMLElement>('.gs-title');
    if (title) {
      title.style.color = '#3f2714';
      title.style.textShadow = '0 1px 0 rgba(255,241,212,0.92), 0 2px 8px rgba(255,228,178,0.85)';
    }
    const toast = parent.querySelector<HTMLElement>('.gs-toast');
    if (toast) {
      toast.style.color = '#4a2c17';
      toast.style.textShadow = '0 1px 0 rgba(255,241,212,0.9), 0 0 8px rgba(255,228,178,0.8)';
    }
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

    this.updateFx(state);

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
    this.drawHandHint(ctx, state);
    if (state.candyInBubble && state.candyVisible) this.drawCandyBubble(ctx, state);
    this.drawFx(ctx);
    this.drawParticles(ctx, state.particles);
    this.drawFloats(ctx, state.floats);
    this.drawTrail(ctx, state);
    if (state.freezeLeft > 0) this.drawFreeze(ctx, state);
    this.drawHintGuide(ctx, state);

    if (state.flash > 0 && state.flashKind !== 'none') {
      ctx.fillStyle =
        state.flashKind === 'fail'
          ? `rgba(255,77,94,${(state.flash * 0.22).toFixed(3)})`
          : `rgba(255,214,90,${(state.flash * 0.18).toFixed(3)})`;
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

    // 整页：暖牛皮纸底 + 纸面大块柔和明暗斑
    const page = ctx.createLinearGradient(0, 0, w * 0.35, h);
    page.addColorStop(0, '#cda06a');
    page.addColorStop(0.5, '#c3905a');
    page.addColorStop(1, '#b8844f');
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, w, h);

    let glow = ctx.createRadialGradient(w * 0.18, h * 0.16, 0, w * 0.18, h * 0.16, Math.max(w, h) * 0.55);
    glow.addColorStop(0, 'rgba(255,240,212,0.24)');
    glow.addColorStop(1, 'rgba(255,240,212,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    glow = ctx.createRadialGradient(w * 0.85, h * 0.86, 0, w * 0.85, h * 0.86, Math.max(w, h) * 0.5);
    glow.addColorStop(0, 'rgba(86,50,22,0.18)');
    glow.addColorStop(1, 'rgba(86,50,22,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const mx = hash01(i + 1, 17.3) * w;
      const my = hash01(i + 5, 29.7) * h;
      const mr = Math.max(w, h) * (0.18 + hash01(i + 9, 41.1) * 0.16);
      const blot = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      const dark = i % 2 === 0;
      blot.addColorStop(0, dark ? 'rgba(84,48,20,0.09)' : 'rgba(255,240,208,0.1)');
      blot.addColorStop(1, dark ? 'rgba(84,48,20,0)' : 'rgba(255,240,208,0)');
      ctx.fillStyle = blot;
      ctx.fillRect(0, 0, w, h);
    }

    // 细纸纤维噪点（克制）
    const rand = mulberry32(0x5eedc0de);
    const fiberCount = Math.min(340, Math.round((w * h) / 4200));
    for (let i = 0; i < fiberCount; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 0.7 + rand() * 1.5;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(92,58,26,${(0.08 + rand() * 0.1).toFixed(3)})`
          : `rgba(255,238,206,${(0.1 + rand() * 0.12).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 110; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 6 + rand() * 16;
      const a = rand() * Math.PI;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(92,58,26,0.1)' : 'rgba(255,240,210,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }

    const sx = layout.originX;
    const sy = layout.originY;
    const sw = layout.stageW;
    const sh = layout.stageH;
    const radius = Math.max(10, 28 * layout.scale);
    const base = Math.min(w, h);
    const sideSpace = Math.min(sx, w - (sx + sw));

    // 整页牛皮纸拼贴：角落/侧栏多层撕边纸片 + 瓦楞条 + 胶带 + 涂鸦（舞台盖住中间，主要装饰留边）
    drawPageCollage(ctx, w, h, sx, sy, sh, sideSpace, base);

    // 整页四周柔和暖暗角
    const pageVignette = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.3,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    pageVignette.addColorStop(0, 'rgba(64,36,16,0)');
    pageVignette.addColorStop(0.7, 'rgba(64,36,16,0.06)');
    pageVignette.addColorStop(1, 'rgba(64,36,16,0.24)');
    ctx.fillStyle = pageVignette;
    ctx.fillRect(0, 0, w, h);

    // 舞台面板投影：多层偏移剪影（静态缓存，避免 shadowBlur）
    for (let k = 0; k < 4; k++) {
      const grow = (3 - k) * 3;
      roundRectPath(
        ctx,
        sx - grow,
        sy + 6 + (3 - k) * 2.5,
        sw + grow * 2,
        sh + grow * 2,
        radius + grow,
      );
      ctx.fillStyle = `rgba(52,28,12,${(0.1 + k * 0.03).toFixed(3)})`;
      ctx.fill();
    }
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.fillStyle = '#8f5f33';
    ctx.fill();

    // 舞台内部：打开的瓦楞纸箱（内壁/折盖/折痕/中央浅色底板）
    ctx.save();
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.clip();

    const stageBg = ctx.createLinearGradient(0, sy, 0, sy + sh);
    stageBg.addColorStop(0, '#f9e9cd');
    stageBg.addColorStop(0.42, '#f6e2c4');
    stageBg.addColorStop(0.78, '#f2dcbb');
    stageBg.addColorStop(1, '#ecd2ad');
    ctx.fillStyle = stageBg;
    ctx.fillRect(sx, sy, sw, sh);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(layout.scale, layout.scale);

    // 中央柔和奶油亮面，保持玩法区低对比（底板内另叠同位置柔光，确保中心通透）
    const stageGlow = ctx.createRadialGradient(360, 520, 90, 360, 560, 780);
    stageGlow.addColorStop(0, 'rgba(255,250,236,0.52)');
    stageGlow.addColorStop(0.6, 'rgba(255,246,224,0.14)');
    stageGlow.addColorStop(1, 'rgba(255,246,224,0)');
    ctx.fillStyle = stageGlow;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 舞台内部「打开的瓦楞纸箱」底层：四壁折盖/瓦楞纹/箱角暗部/折痕接缝 + 中央浅色纸箱底板
    drawCardboardBoxBase(ctx);
    // 箱壁生活细节：封箱胶带/订书钉/标签与印章/铅笔涂鸦/水渍折痕
    drawCardboardBoxDetails(ctx);
    // 舞台外缘瓦楞纸箱边与四角封箱胶带
    drawStageBorderCollage(ctx);

    // 柔和暖色暗角（压在边框上统一氛围，中心保持干净）
    const vignette = ctx.createRadialGradient(
      STAGE_WIDTH / 2,
      STAGE_HEIGHT * 0.46,
      300,
      STAGE_WIDTH / 2,
      STAGE_HEIGHT * 0.5,
      880,
    );
    vignette.addColorStop(0, 'rgba(96,58,24,0)');
    vignette.addColorStop(0.72, 'rgba(96,58,24,0.05)');
    vignette.addColorStop(1, 'rgba(96,58,24,0.18)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    drawGroundBoard(ctx);
    ctx.restore();
    ctx.restore();

    // 舞台描边：手绘粗深棕线 + 内圈浅纸高光
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.save();
    roundRectPath(ctx, sx + 3.5, sy + 3.5, sw - 7, sh - 7, Math.max(6, radius - 3));
    ctx.strokeStyle = 'rgba(255,240,208,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 舞台四角胶带 / 纸角折痕
    const cornerTapeW = clamp(sw * 0.13, 34, 68);
    const cornerTapeH = cornerTapeW * 0.32;
    drawTape(ctx, sx + cornerTapeW * 0.42, sy + 6, cornerTapeW, cornerTapeH, -0.58);
    drawTape(ctx, sx + sw - cornerTapeW * 0.42, sy + 6, cornerTapeW, cornerTapeH, 0.58);
    ctx.save();
    ctx.strokeStyle = 'rgba(74,44,23,0.4)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + sw - 26, sy + sh - 3);
    ctx.lineTo(sx + sw - 26, sy + sh - 26);
    ctx.lineTo(sx + sw - 3, sy + sh - 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx + 26, sy + sh - 3);
    ctx.lineTo(sx + 26, sy + sh - 26);
    ctx.lineTo(sx + 3, sy + sh - 26);
    ctx.stroke();
    ctx.restore();

    // 手机横屏两侧的提示（文字柔光用描边模拟，避免 shadowBlur）
    if (layout.landscape && h < 520 && sx > 120) {
      ctx.save();
      ctx.fillStyle = '#3f2714';
      ctx.font = `700 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,236,200,0.95)';
      ctx.lineWidth = 4;
      ctx.strokeText('竖屏游玩更甜', sx * 0.5, h * 0.55);
      ctx.strokeText('竖屏游玩更甜', w - sx * 0.5, h * 0.55);
      ctx.fillText('竖屏游玩更甜', sx * 0.5, h * 0.55);
      ctx.fillText('竖屏游玩更甜', w - sx * 0.5, h * 0.55);
      ctx.restore();
    }
  }

  // ---------- 动态元素 ----------

  private drawTwinkles(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < this.twinkles.length; i++) {
      const t = this.twinkles[i];
      const alpha = 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(time * 2.1 + t.phase));
      const r = t.r * 3.2;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = i % 3 === 0 ? '#fff3cf' : '#ffe4a3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x - r, t.y);
      ctx.lineTo(t.x + r, t.y);
      ctx.moveTo(t.x, t.y - r);
      ctx.lineTo(t.x, t.y + r);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillStyle = '#fff8e6';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 1.2 + t.r * 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 纸艺气流风区：淡蓝圆角纸区 + 纸纹/虚线边框 + 四角风向小标 + 顺风纸艺飘带（卷曲风头）+ 流动虚线/纸箭头/小旋涡 + 糖尘纸屑 */
  private drawWind(
    ctx: CanvasRenderingContext2D,
    wind: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly ax: number; readonly ay: number },
    time: number,
  ): void {
    const { x1, y1, x2, y2, ax, ay } = wind;
    const w = x2 - x1;
    const h = y2 - y1;
    if (w <= 0 || h <= 0) return;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const halfW = w / 2;
    const halfH = h / 2;
    const mag = Math.hypot(ax, ay) || 1;
    const dx = ax / mag;
    const dy = ay / mag;
    const px = -dy;
    const py = dx;
    let span = Infinity;
    if (Math.abs(dx) > 1e-4) span = Math.min(span, halfW / Math.abs(dx));
    if (Math.abs(dy) > 1e-4) span = Math.min(span, halfH / Math.abs(dy));
    if (!Number.isFinite(span) || span <= 0) span = Math.min(halfW, halfH);
    let perpSpan = Infinity;
    if (Math.abs(px) > 1e-4) perpSpan = Math.min(perpSpan, halfW / Math.abs(px));
    if (Math.abs(py) > 1e-4) perpSpan = Math.min(perpSpan, halfH / Math.abs(py));
    if (!Number.isFinite(perpSpan) || perpSpan <= 0) perpSpan = Math.min(halfW, halfH);
    const chord = span * 2;
    const angle = Math.atan2(dy, dx);
    const corner = Math.min(40, Math.min(w, h) * 0.12);

    ctx.save();
    // 全部风元素裁剪在风区圆角矩形内
    roundRectPath(ctx, x1, y1, w, h, corner);
    ctx.clip();

    // ---------- 0) 风区纸面提示：淡蓝圆角纸区 + 边缘纸纹晕染 ----------
    roundRectPath(ctx, x1, y1, w, h, corner);
    ctx.fillStyle = 'rgba(127,212,245,0.12)';
    ctx.fill();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(halfW, halfH);
    const tint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    tint.addColorStop(0, 'rgba(127,212,245,0)');
    tint.addColorStop(0.55, 'rgba(127,212,245,0.06)');
    tint.addColorStop(0.84, 'rgba(91,184,207,0.16)');
    tint.addColorStop(1, 'rgba(91,184,207,0.24)');
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 顺风方向纸纹短线（低对比静态纸纹）
    ctx.save();
    ctx.strokeStyle = 'rgba(38,86,106,0.1)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 42; i++) {
      const gx = x1 + 14 + hash01(i * 1.9 + 0.4, 0x71ad) * (w - 28);
      const gy = y1 + 14 + hash01(i * 2.7 + 1.1, 0x72bf) * (h - 28);
      const gl = 10 + hash01(i * 3.3, 0x73c1) * 20;
      ctx.beginPath();
      ctx.moveTo(gx - dx * gl * 0.5, gy - dy * gl * 0.5);
      ctx.lineTo(gx + dx * gl * 0.5, gy + dy * gl * 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // 纸胶带式圆角虚线边框：奶油衬底 + 顺风流动的墨蓝虚线
    ctx.save();
    roundRectPath(ctx, x1 + 2, y1 + 2, w - 4, h - 4, Math.max(6, corner - 2));
    ctx.strokeStyle = 'rgba(255,248,230,0.6)';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34,66,86,0.58)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([16, 11]);
    ctx.lineDashOffset = -((time * 22) % 27);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.restore();

    // 四角风向小标（卷曲风线纸箭头，指向下风方向）
    const markSize = clamp(Math.min(w, h) * 0.05, 14, 22);
    const markInset = corner * 0.55 + markSize * 1.05;
    drawWindCornerMark(ctx, x1 + markInset, y1 + markInset, angle, markSize, 0.7);
    drawWindCornerMark(ctx, x2 - markInset, y1 + markInset, angle, markSize, 0.7);
    drawWindCornerMark(ctx, x1 + markInset, y2 - markInset, angle, markSize, 0.7);
    drawWindCornerMark(ctx, x2 - markInset, y2 - markInset, angle, markSize, 0.7);

    // 以下在顺风局部坐标系绘制：局部 x = 风向，局部 y = 垂直方向
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ---------- 1) 宽而柔的底气流带（低透明青蓝纸晕） ----------
    for (let b = 0; b < WIND_BANDS.length; b++) {
      const band = WIND_BANDS[b];
      const len = chord * band.len;
      const drift = Math.sin(time * 0.21 + band.seed * TAU) * chord * 0.035;
      const breathe = 0.82 + 0.18 * Math.sin(time * 0.33 + band.seed * 5.3);
      const halfT = perpSpan * band.thick * 0.5;
      const amp = perpSpan * band.amp;
      const wavePhase = time * 0.42 + band.seed * TAU;
      const n = 18;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const lx = (u - 0.5) * len + drift;
        const env = Math.pow(Math.sin(Math.PI * u), 0.65);
        const wave =
          Math.sin(u * TAU * 1.35 + wavePhase) * amp +
          Math.sin(u * TAU * 0.7 - wavePhase * 0.6) * amp * 0.45;
        const yc = band.off * perpSpan + wave;
        const th = halfT * env;
        WIND_X[i] = lx;
        WIND_Y[i] = yc - th;
        WIND_NX[i] = lx;
        WIND_NY[i] = yc + th;
      }
      const grad = ctx.createLinearGradient(-len * 0.5 + drift, 0, len * 0.5 + drift, 0);
      grad.addColorStop(0, 'rgba(127,212,245,0)');
      grad.addColorStop(0.16, 'rgba(127,212,245,0.26)');
      grad.addColorStop(0.45, 'rgba(255,248,230,0.24)');
      grad.addColorStop(0.72, 'rgba(91,184,207,0.22)');
      grad.addColorStop(0.88, 'rgba(158,240,224,0.16)');
      grad.addColorStop(1, 'rgba(158,240,224,0)');
      ctx.globalAlpha = band.alpha * breathe;
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        if (i === 0) ctx.moveTo(WIND_X[i], WIND_Y[i]);
        else ctx.lineTo(WIND_X[i], WIND_Y[i]);
      }
      for (let i = n; i >= 0; i--) ctx.lineTo(WIND_NX[i], WIND_NY[i]);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ---------- 2) 主角：3 条纸艺飘带（青蓝纸面 + 墨蓝纸边 + 奶油高光 + 卷曲风头） ----------
    const baseW = clamp(perpSpan * 0.155, 22, 48);
    const coreW = clamp(perpSpan * 0.01, 2.4, 3.6);
    const curlBaseR = clamp(perpSpan * 0.13, 16, 32);
    const curlW = clamp(perpSpan * 0.028, 6.5, 9.5);
    const gn = 18;
    for (let r = 0; r < WIND_RIBBONS.length; r++) {
      const ribbon = WIND_RIBBONS[r];
      const t = (((time * ribbon.speed + ribbon.seed) % 1) + 1) % 1;
      const rawEnv = Math.sin(Math.PI * t);
      const env = rawEnv * rawEnv * (3 - 2 * rawEnv);
      if (env <= 0.015) continue;
      const gx = (t - 0.5) * chord * ribbon.travel;
      const gy = ribbon.off * perpSpan + Math.sin(time * ribbon.sway + ribbon.seed * 11) * ribbon.wobble;
      const len = chord * ribbon.len;
      const amp = perpSpan * ribbon.bend;
      const x0 = gx - len / 2;
      const x3 = gx + len / 2;
      const c1x = gx - len / 6;
      const c1y = gy + amp;
      const c2x = gx + len / 6;
      const c2y = gy - amp;
      const ribbonW = baseW * ribbon.thick;

      for (let i = 0; i <= gn; i++) {
        const u = i / gn;
        const iu = 1 - u;
        const bx = iu * iu * iu * x0 + 3 * iu * iu * u * c1x + 3 * iu * u * u * c2x + u * u * u * x3;
        const by = iu * iu * iu * gy + 3 * iu * iu * u * c1y + 3 * iu * u * u * c2y + u * u * u * gy;
        let tx = 3 * iu * iu * (c1x - x0) + 6 * iu * u * (c2x - c1x) + 3 * u * u * (x3 - c2x);
        let ty = 3 * iu * iu * (c1y - gy) + 6 * iu * u * (c2y - c1y) + 3 * u * u * (gy - c2y);
        const tm = Math.hypot(tx, ty) || 1;
        tx /= tm;
        ty /= tm;
        const nx = -ty;
        const ny = tx;
        let prof: number;
        if (u < 0.64) {
          const ru = u / 0.64;
          prof = Math.pow(Math.sin(ru * Math.PI * 0.5), 1.15);
        } else {
          prof = 1 - 0.26 * ((u - 0.64) / 0.36);
        }
        const half = ribbonW * 0.5 * prof;
        WIND_X[i] = bx + nx * half;
        WIND_Y[i] = by + ny * half;
        WIND_NX[i] = bx - nx * half;
        WIND_NY[i] = by - ny * half;
        WIND_CX[i] = bx;
        WIND_CY[i] = by;
      }

      // 错位纸影（静态偏移剪影，避免 shadowBlur）
      ctx.save();
      ctx.translate(2, 3.4);
      ctx.globalAlpha = env * ribbon.alpha * 0.24;
      ctx.fillStyle = '#22425a';
      ctx.beginPath();
      ctx.moveTo(WIND_X[0], WIND_Y[0]);
      for (let i = 1; i <= gn; i++) ctx.lineTo(WIND_X[i], WIND_Y[i]);
      for (let i = gn; i >= 0; i--) ctx.lineTo(WIND_NX[i], WIND_NY[i]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 纸带本体渐变：天蓝 → 青蓝 → 薄荷 → 透明
      const grad = ctx.createLinearGradient(x0, gy, x3, gy);
      grad.addColorStop(0, 'rgba(127,212,245,0)');
      grad.addColorStop(0.12, 'rgba(127,212,245,0.7)');
      grad.addColorStop(0.42, 'rgba(91,184,207,0.76)');
      grad.addColorStop(0.72, 'rgba(158,240,224,0.66)');
      grad.addColorStop(0.9, 'rgba(127,212,245,0.42)');
      grad.addColorStop(1, 'rgba(127,212,245,0)');
      ctx.globalAlpha = env * ribbon.alpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(WIND_X[0], WIND_Y[0]);
      for (let i = 1; i <= gn; i++) ctx.lineTo(WIND_X[i], WIND_Y[i]);
      for (let i = gn; i >= 0; i--) ctx.lineTo(WIND_NX[i], WIND_NY[i]);
      ctx.closePath();
      ctx.fill();

      // 墨蓝纸边描边
      ctx.strokeStyle = 'rgba(34,66,86,0.5)';
      ctx.lineWidth = clamp(coreW * 0.85, 1.8, 2.8);
      ctx.stroke();

      // 上缘奶油高光芯线
      ctx.strokeStyle = 'rgba(255,248,230,0.92)';
      ctx.lineWidth = clamp(coreW * 1.05, 2.2, 3.4);
      ctx.beginPath();
      for (let i = 2; i <= gn; i++) {
        const hx = (WIND_CX[i] + WIND_X[i]) * 0.5;
        const hy = (WIND_CY[i] + WIND_Y[i]) * 0.5;
        if (i === 2) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.stroke();

      // 前端卷曲风头（固定顺风卷起方向，下游端）
      const headX = WIND_CX[gn];
      const headY = WIND_CY[gn];
      let htx = x3 - c2x;
      let hty = gy - c2y;
      const htm = Math.hypot(htx, hty) || 1;
      htx /= htm;
      hty /= htm;
      const rr = curlBaseR * ribbon.curl * (1 + 0.07 * Math.sin(time * 2 + ribbon.seed * 9));
      const scx = headX + hty * rr;
      const scy = headY - htx * rr;
      const startA = Math.atan2(htx, -hty);

      // 卷头：墨蓝外描边 + 青蓝主体 + 奶油高光
      ctx.strokeStyle = 'rgba(34,66,86,0.58)';
      ctx.lineWidth = curlW + 5;
      windSpiralPath(ctx, scx, scy, rr, 3.5, startA, -TAU * 1.25, 24);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(91,184,207,0.88)';
      ctx.lineWidth = curlW;
      windSpiralPath(ctx, scx, scy, rr, 3.5, startA, -TAU * 1.25, 24);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,230,0.92)';
      ctx.lineWidth = clamp(coreW, 2.2, 3.2);
      windSpiralPath(ctx, scx, scy, rr * 0.98, 4.2, startA, -TAU * 1.2, 22);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ---------- 3) 流动虚线风丝（顺风流动虚线 / 小卷钩） ----------
    for (let i = 0; i < WIND_WISPS.length; i++) {
      const wisp = WIND_WISPS[i];
      const t = (((time * wisp.speed + wisp.seed) % 1) + 1) % 1;
      const env = Math.sin(Math.PI * t);
      if (env <= 0.015) continue;
      const gx = (t - 0.5) * chord * 0.74;
      const gy = wisp.off * perpSpan + Math.sin(time * 1.3 + wisp.seed * 13) * 5;
      const len = chord * wisp.len;
      const x0 = gx - len / 2;
      const x3 = gx + len / 2;
      const bend = perpSpan * wisp.bend;
      const c1x = x0 + len * 0.34;
      const c1y = gy + bend;
      const c2x = x0 + len * 0.68;
      const c2y = gy - bend * 0.85;

      ctx.save();
      ctx.globalAlpha = env * wisp.alpha;
      ctx.strokeStyle = WIND_WISP_COLORS[wisp.color % WIND_WISP_COLORS.length];
      ctx.lineWidth = wisp.width;
      if (wisp.dash) {
        const period = wisp.dash[0] + wisp.dash[1];
        ctx.setLineDash(wisp.dash);
        ctx.lineDashOffset = -((time * 58 + wisp.seed * 60) % period);
      }
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x3, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

      if (wisp.hook) {
        let htx = x3 - c2x;
        let hty = gy - c2y;
        const htm = Math.hypot(htx, hty) || 1;
        htx /= htm;
        hty /= htm;
        const hr = clamp(perpSpan * 0.045, 9, 16);
        const ccx = x3 + hty * hr;
        const ccy = gy - htx * hr;
        const startA = Math.atan2(htx, -hty);
        ctx.lineWidth = clamp(wisp.width + 2.2, 5, 6.4);
        ctx.strokeStyle = 'rgba(34,66,86,0.45)';
        windSpiralPath(ctx, ccx, ccy, hr, hr * 0.32, startA, -TAU * 0.82, 14);
        ctx.stroke();
        ctx.lineWidth = clamp(wisp.width * 0.95, 3.4, 4.6);
        ctx.strokeStyle = WIND_WISP_COLORS[wisp.color % WIND_WISP_COLORS.length];
        windSpiralPath(ctx, ccx, ccy, hr, hr * 0.32, startA, -TAU * 0.82, 14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---------- 4) 顺风纸箭头（奶油纸面 + 墨蓝勾边 + 错位纸影） ----------
    for (let i = 0; i < WIND_ARROWS.length; i++) {
      const arrow = WIND_ARROWS[i];
      const t = (((time * arrow.speed + arrow.seed) % 1) + 1) % 1;
      const rawEnv = Math.sin(Math.PI * t);
      const env = rawEnv * rawEnv * (3 - 2 * rawEnv);
      if (env <= 0.02) continue;
      const axp = (t - 0.5) * chord * 0.86;
      const ayp = arrow.off * perpSpan + Math.sin(time * 1.15 + arrow.seed * 17) * 5;
      const s = arrow.size;
      ctx.save();
      ctx.translate(axp, ayp);
      ctx.globalAlpha = env * arrow.alpha;
      const traceArrow = (): void => {
        ctx.beginPath();
        ctx.moveTo(s, 0);
        ctx.lineTo(-s * 0.78, -s * 0.62);
        ctx.lineTo(-s * 0.36, 0);
        ctx.lineTo(-s * 0.78, s * 0.62);
        ctx.closePath();
      };
      ctx.save();
      ctx.translate(1.6, 2.4);
      traceArrow();
      ctx.fillStyle = 'rgba(34,66,86,0.22)';
      ctx.fill();
      ctx.restore();
      traceArrow();
      ctx.fillStyle = 'rgba(255,248,230,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34,66,86,0.66)';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
      // 箭尾速度线
      ctx.strokeStyle = 'rgba(63,159,188,0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s * 1.15, -s * 0.3);
      ctx.lineTo(-s * 0.78, -s * 0.3);
      ctx.moveTo(-s * 1.05, s * 0.3);
      ctx.lineTo(-s * 0.78, s * 0.3);
      ctx.stroke();
      ctx.restore();
    }

    // ---------- 5) 小旋涡 / 小卷风（墨蓝描边 + 青蓝/薄荷主体） ----------
    const swirlScale = clamp(perpSpan / 300, 0.6, 1.2);
    for (let i = 0; i < WIND_SWIRLS.length; i++) {
      const sw = WIND_SWIRLS[i];
      const t = (((time * sw.speed + sw.seed) % 1) + 1) % 1;
      const env = Math.sin(Math.PI * t);
      if (env <= 0.02) continue;
      const sx = (t - 0.5) * chord * 0.72;
      const sy = sw.off * perpSpan + Math.sin(time * 0.9 + sw.seed * TAU) * 8;
      const r = Math.max(8, sw.radius * swirlScale);
      const rot = time * sw.spin + sw.seed * TAU;
      ctx.save();
      ctx.globalAlpha = env * sw.alpha;
      ctx.strokeStyle = 'rgba(34,66,86,0.52)';
      ctx.lineWidth = clamp(r * 0.3, 4, 5.6);
      windSpiralPath(ctx, sx, sy, r, Math.max(2.5, r * 0.24), rot, -TAU * sw.turns, 18);
      ctx.stroke();
      ctx.strokeStyle = WIND_SWIRL_COLORS[sw.color % WIND_SWIRL_COLORS.length];
      ctx.lineWidth = clamp(r * 0.24, 2.6, 4);
      windSpiralPath(ctx, sx, sy, r, Math.max(2.5, r * 0.24), rot, -TAU * sw.turns, 18);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,230,0.86)';
      ctx.lineWidth = 1.6;
      windSpiralPath(ctx, sx, sy, r * 0.94, Math.max(2.5, r * 0.24), rot, -TAU * sw.turns * 0.8, 14);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // ---------- 6) 糖尘 / 纸屑 / 糖粒（世界坐标，位置 clamp 在风区内） ----------
    const pSpan = chord * 0.92;
    for (let i = 0; i < WIND_PARTICLES.length; i++) {
      const p = WIND_PARTICLES[i];
      const phase = (((time * p.speed + p.seed) % 1) + 1) % 1;
      const rawA = Math.sin(Math.PI * phase);
      const alpha = rawA * (0.68 + 0.25 * rawA);
      if (alpha <= 0.02) continue;
      const along = (phase - 0.5) * pSpan;
      const perp = p.off * perpSpan * 0.85 + Math.sin(time * 1.25 + p.seed * 15) * 6;
      const wx = clamp(cx + dx * along + px * perp, x1 + 6, x2 - 6);
      const wy = clamp(cy + dy * along + py * perp, y1 + 6, y2 - 6);
      const size = p.size;
      const color = WIND_PARTICLE_COLORS[p.color % WIND_PARTICLE_COLORS.length];

      ctx.save();
      ctx.translate(wx, wy);
      if (p.kind === 0) {
        // 柔和光点
        ctx.globalAlpha = alpha * 0.3;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.85, 0, TAU);
        ctx.fill();
        // 小星后的双速度尾线
        if (p.tail) {
          ctx.globalAlpha = alpha * 0.55;
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.4, size * 0.28);
          ctx.lineCap = 'round';
          const tailLen = size * 2.4;
          const bx = -dx;
          const by = -dy;
          ctx.beginPath();
          ctx.moveTo(bx * size * 0.9 + px * size * 0.42, by * size * 0.9 + py * size * 0.42);
          ctx.lineTo(bx * tailLen + px * size * 0.62, by * tailLen + py * size * 0.62);
          ctx.moveTo(bx * size * 0.9 - px * size * 0.42, by * size * 0.9 - py * size * 0.42);
          ctx.lineTo(bx * tailLen - px * size * 0.62, by * tailLen - py * size * 0.62);
          ctx.stroke();
        }
        // 四角闪光十字
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        const r = size;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
        ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
        ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
        ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = '#fff8e6';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.24, 0, TAU);
        ctx.fill();
      } else if (p.kind === 1) {
        // 糖珠（墨蓝细勾边）
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34,66,86,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#fff8e6';
        ctx.beginPath();
        ctx.arc(-size * 0.3, -size * 0.3, size * 0.36, 0, TAU);
        ctx.fill();
      } else {
        // 旋转小纸屑 / 糖叶（带墨蓝勾边）
        ctx.rotate(time * p.spin + p.seed * TAU);
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.3, size * 0.62, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34,66,86,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.6;
        ctx.strokeStyle = '#fff8e6';
        ctx.lineWidth = Math.max(1, size * 0.2);
        ctx.beginPath();
        ctx.moveTo(-size * 1.05, 0);
        ctx.lineTo(size * 1.05, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawHazards(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const wind = state.level.wind;
    if (wind) this.drawWind(ctx, wind, state.time);

    this.drawPortals(ctx, state);
    this.drawBubbles(ctx, state);

    // 移动机关轨道提示：沿 ±(dx, dy) 画极淡虚线
    for (const sp of state.spikes) {
      const move = sp.move;
      if (!move) continue;
      this.drawMoveTrack(ctx, sp.bx1, sp.by1, move.dx, move.dy);
      this.drawMoveTrack(ctx, sp.bx2, sp.by2, move.dx, move.dy);
    }
    for (const peg of state.pegs) {
      const move = peg.move;
      if (!move) continue;
      this.drawMoveTrack(ctx, peg.bx, peg.by, move.dx, move.dy);
    }

    this.drawBouncers(ctx, state);

    // 卡通银色尖刺：深棕粗描边 + 深灰棕底座带铆钉 + 白高光
    for (const sp of state.spikes) {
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
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
      ctx.strokeStyle = '#5c4a3a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,200,0.4)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 - 2);
      ctx.lineTo(sp.x2, sp.y2 - 2);
      ctx.stroke();
      // 底座铆钉小点
      const rivets = Math.max(2, Math.floor(len / 24));
      for (let i = 0; i < rivets; i++) {
        const t = (i + 0.5) / rivets;
        const rx = sp.x1 + dx * t;
        const ry = sp.y1 + dy * t;
        ctx.fillStyle = 'rgba(255,240,214,0.65)';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.2, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(46,30,18,0.45)';
        ctx.beginPath();
        ctx.arc(rx + 0.6, ry + 0.8, 1.1, 0, TAU);
        ctx.fill();
      }
      const count = Math.max(2, Math.floor(len / 26));
      const spikeFill = ctx.createLinearGradient(0, 0, 0, 20);
      spikeFill.addColorStop(0, '#ffffff');
      spikeFill.addColorStop(0.55, '#e3e8ec');
      spikeFill.addColorStop(1, '#b3bfc9');
      ctx.fillStyle = spikeFill;
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const px = sp.x1 + dx * t;
        const py = sp.y1 + dy * t;
        ctx.beginPath();
        ctx.moveTo(px - ux * 9, py - uy * 9);
        ctx.lineTo(px + nx * 21, py + ny * 21);
        ctx.lineTo(px + ux * 9, py + uy * 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px - ux * 2.5, py - uy * 2.5);
        ctx.lineTo(px + nx * 14, py + ny * 14);
        ctx.stroke();
        ctx.strokeStyle = COCOA;
        ctx.lineWidth = 2.6;
      }
      ctx.restore();
    }

    // 糖条纹糖钉：草莓红白条纹 + 金色顶盖 + 深棕粗描边（卡通糖果保险杠）
    for (const peg of state.pegs) {
      const r = 26 * (1 + 0.12 * peg.pulse);
      ctx.save();
      const glow = ctx.createRadialGradient(peg.x, peg.y, 0, peg.x, peg.y, r * 2.2);
      glow.addColorStop(0, `rgba(255,243,207,${(0.22 + 0.3 * peg.pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255,243,207,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r * 2.2, 0, TAU);
      ctx.fill();
      // 暖棕接触阴影
      ctx.fillStyle = 'rgba(60,34,16,0.28)';
      ctx.beginPath();
      ctx.arc(peg.x, peg.y + 4, r, 0, TAU);
      ctx.fill();
      // 糖果圆面
      const body = ctx.createRadialGradient(peg.x - 8, peg.y - 10, 2, peg.x, peg.y, r);
      body.addColorStop(0, '#fffaf4');
      body.addColorStop(0.6, '#ffe8d8');
      body.addColorStop(1, '#ffbea4');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r - 1, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = '#ff4d5e';
      ctx.lineWidth = r * 0.32;
      for (let k = -3; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(peg.x - r + k * r * 0.62 - r * 0.7, peg.y - r);
        ctx.lineTo(peg.x - r + k * r * 0.62 + r * 0.7, peg.y + r);
        ctx.stroke();
      }
      // 底部暖暗部
      const pegShade = ctx.createLinearGradient(0, peg.y, 0, peg.y + r);
      pegShade.addColorStop(0, 'rgba(90,40,20,0)');
      pegShade.addColorStop(1, 'rgba(90,40,20,0.22)');
      ctx.fillStyle = pegShade;
      ctx.fillRect(peg.x - r, peg.y, r * 2, r);
      ctx.restore();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r, 0, TAU);
      ctx.stroke();
      // 金色顶盖
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r * 0.28, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(peg.x - r * 0.36, peg.y - r * 0.42, r * 0.24, r * 0.12, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  /** 第 5 章弹跳垫：金/奶油弹簧底座 + 亮青蓝亮面果冻鼓面（squash 压扁） */
  private drawBouncers(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const b of state.bouncers) {
      const squash = clamp(b.squash, 0, 1);
      const padH = 26 * (1 - 0.46 * squash);
      const baseY = b.y + 56;
      const springTop = b.y + padH - 4;
      const springBottom = baseY - 2;
      const halfW = b.w / 2;
      ctx.save();

      // 落地柔影
      ctx.fillStyle = 'rgba(60,34,16,0.26)';
      ctx.beginPath();
      ctx.ellipse(b.x, baseY + 8, halfW * 0.78, 8, 0, 0, TAU);
      ctx.fill();

      // 金色弹簧（3 圈）
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const coils = 3;
      const segs = coils * 2;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const sy = springTop + (springBottom - springTop) * t;
        const sx = b.x + (i === 0 || i === segs ? 0 : i % 2 === 0 ? -1 : 1) * halfW * 0.44;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,230,0.78)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 底座：深棕圆角底板
      const baseW = halfW * 1.16;
      roundRectPath(ctx, b.x - baseW, baseY - 4, baseW * 2, 14, 7);
      ctx.fillStyle = '#5c3a22';
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,236,204,0.4)';
      roundRectPath(ctx, b.x - baseW + 6, baseY - 1, baseW * 2 - 12, 3.5, 1.8);
      ctx.fill();

      // 果冻鼓面（天蓝 / 青绿果冻）
      const padY = b.y;
      if (squash > 0.02) {
        const glow = ctx.createRadialGradient(b.x, padY + padH / 2, 4, b.x, padY + padH / 2, halfW * 1.5);
        glow.addColorStop(0, `rgba(127,212,245,${(0.36 * squash).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(127,212,245,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(b.x, padY + padH / 2, halfW * 1.5, 34, 0, 0, TAU);
        ctx.fill();
      }
      const padGrad = ctx.createLinearGradient(0, padY, 0, padY + padH);
      padGrad.addColorStop(0, '#c8f7ff');
      padGrad.addColorStop(0.42, '#3fc8e8');
      padGrad.addColorStop(1, '#1a7fb5');
      roundRectPath(ctx, b.x - halfW, padY, b.w, padH, padH / 2);
      ctx.fillStyle = padGrad;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 4;
      ctx.stroke();
      // 缝线圆点（沿垫面下沿）
      ctx.fillStyle = 'rgba(255,248,230,0.72)';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(b.x + i * halfW * 0.26, padY + padH * 0.74, Math.max(1.8, padH * 0.075), 0, TAU);
        ctx.fill();
      }
      // 奶油高光
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      ctx.beginPath();
      ctx.ellipse(b.x - halfW * 0.34, padY + padH * 0.34, halfW * 0.36, padH * 0.17, -0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(b.x - halfW * 0.06, padY + padH * 0.3, Math.max(2, padH * 0.08), 0, TAU);
      ctx.fill();
      // 顶部亮边
      ctx.strokeStyle = 'rgba(255,248,230,0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(b.x - halfW * 0.66, padY + padH * 0.42);
      ctx.quadraticCurveTo(b.x, padY + padH * 0.06, b.x + halfW * 0.66, padY + padH * 0.42);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMoveTrack(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    dx: number,
    dy: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(74,44,23,0.25)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** 成对星门：柔光外晕 + 深色内盘 + 旋转螺旋臂 + 外缘环线 + 4 颗绕转星屑 */
  private drawPortals(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;
    for (const portal of state.portals) {
      const color = PORTAL_COLORS[portal.colorIndex % PORTAL_COLORS.length];
      const rgb = PORTAL_RGB[portal.colorIndex % PORTAL_RGB.length];
      const pulse = clamp(portal.pulse, 0, 1);
      const r = 30 * (1 + 0.18 * pulse);
      const x = portal.x;
      const y = portal.y;
      ctx.save();

      // 柔和外发光
      const glowR = r * 2.1;
      const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, glowR);
      glow.addColorStop(0, `rgba(${rgb},${(0.22 + 0.26 * pulse).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, glowR, 0, TAU);
      ctx.fill();

      // 鲜明彩色旋涡内盘
      const disc = ctx.createRadialGradient(x - r * 0.2, y - r * 0.24, 2, x, y, r * 0.9);
      disc.addColorStop(0, '#ffffff');
      disc.addColorStop(0.42, color);
      disc.addColorStop(1, `rgba(${rgb},0.78)`);
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.86, 0, TAU);
      ctx.fill();

      // 旋转螺旋臂
      const rot = time * 2.0 + portal.pair * 1.7 + (portal.x + portal.y) * 0.01;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.9 * (0.75 + 0.25 * pulse);
      for (let k = 0; k < 3; k++) {
        const start = rot + (k * TAU) / 3;
        windSpiralPath(ctx, x, y, r * 0.72, r * 0.16, start, TAU * 0.55, 14);
        ctx.stroke();
      }

      // 外缘环线：深棕粗描边 + 亮色环 + 奶白高光弧
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,230,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.86, Math.PI * 1.08, Math.PI * 1.5);
      ctx.stroke();

      // 4 颗绕转小星屑 + 纸片感小方屑
      ctx.globalAlpha = 0.95;
      for (let i = 0; i < 4; i++) {
        const a = -rot * 0.7 + (i * TAU) / 4;
        const sx = x + Math.cos(a) * r * 1.24;
        const sy = y + Math.sin(a) * r * 1.24;
        drawSparkle(ctx, sx, sy, 3.4 + 1.2 * pulse, '#fff8e6');
        drawSparkle(ctx, sx, sy, 1.8 + 0.6 * pulse, color);
        ctx.save();
        ctx.translate(x + Math.cos(a + 0.5) * r * 1.05, y + Math.sin(a + 0.5) * r * 1.05);
        ctx.rotate(a * 2 + rot);
        ctx.fillStyle = 'rgba(255,243,207,0.85)';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /** 场景糖泡：柔和外发光 + 半透明球体 + 外圈描边 + 左上高光弧 + 小高光点 + 小闪光 */
  private drawBubbles(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;
    for (const bubble of state.bubbles) {
      if (bubble.used) continue;
      const r = 46;
      const x = bubble.x;
      const y = bubble.y + Math.sin(time * 1.6 + bubble.x * 0.01) * 3;
      ctx.save();

      // 柔和外发光
      const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.6);
      glow.addColorStop(0, 'rgba(138,216,255,0.3)');
      glow.addColorStop(0.55, 'rgba(255,242,200,0.12)');
      glow.addColorStop(1, 'rgba(138,216,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.6, 0, TAU);
      ctx.fill();

      // 球体径向渐变（天蓝 → 粉紫 → 奶油虹彩）
      const body = ctx.createRadialGradient(x - r * 0.12, y - r * 0.18, r * 0.08, x, y, r);
      body.addColorStop(0, 'rgba(255,248,230,0.3)');
      body.addColorStop(0.5, 'rgba(138,216,255,0.24)');
      body.addColorStop(0.82, 'rgba(255,182,216,0.26)');
      body.addColorStop(1, 'rgba(255,242,200,0.44)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();

      // 外圈描边：深蓝棕细边 + 奶白亮边
      ctx.strokeStyle = 'rgba(46,96,132,0.58)';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,230,0.94)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 左上弧形高光
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.78, Math.PI * 1.08, Math.PI * 1.55);
      ctx.stroke();

      // 右下小高光点
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(x + r * 0.42, y + r * 0.4, 3.2, 0, TAU);
      ctx.fill();

      // 一颗小闪光
      const twinkle = 0.65 + 0.35 * Math.sin(time * 2.4 + bubble.y * 0.02);
      drawSparkle(
        ctx,
        x - r * 0.5,
        y - r * 0.42,
        4.5 + twinkle * 1.5,
        `rgba(255,248,230,${(0.6 + 0.28 * twinkle).toFixed(3)})`,
      );
      drawSparkle(
        ctx,
        x + r * 0.48,
        y - r * 0.1,
        3 + twinkle * 1.1,
        `rgba(255,228,163,${(0.5 + 0.25 * twinkle).toFixed(3)})`,
      );
      ctx.restore();
    }
  }

  /** 包裹软糖的半透明糖泡（在 drawCandy 之后叠加，不遮挡软糖） */
  private drawCandyBubble(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;
    const x = state.candyX;
    const y = state.candyY;
    const r = 50;
    const wobble = Math.sin(time * 3) * 0.035;
    ctx.save();

    // 极淡虹彩球体渐变（天蓝 → 粉紫 → 奶油）
    const body = ctx.createRadialGradient(x - r * 0.12, y - r * 0.16, r * 0.1, x, y, r);
    body.addColorStop(0, 'rgba(255,248,230,0.16)');
    body.addColorStop(0.58, 'rgba(138,216,255,0.14)');
    body.addColorStop(0.86, 'rgba(255,182,216,0.16)');
    body.addColorStop(1, 'rgba(255,242,200,0.34)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    // 外圈描边：深蓝棕细边 + 奶白亮边
    ctx.strokeStyle = 'rgba(46,96,132,0.52)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,230,0.94)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 左上弧形高光（轻微摆动）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,250,236,0.96)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, Math.PI * (1.08 + wobble), Math.PI * 1.55);
    ctx.stroke();

    // 小高光点
    ctx.fillStyle = 'rgba(255,250,236,0.92)';
    ctx.beginPath();
    ctx.arc(x - r * 0.5, y - r * 0.46 + Math.sin(time * 3 + 0.6) * 1.5, 4, 0, TAU);
    ctx.fill();

    // 底部粉蓝虹彩反光（奶油暖边）
    ctx.strokeStyle = 'rgba(255,190,220,0.62)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.84, Math.PI * 0.22, Math.PI * 0.55);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,242,200,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.88, Math.PI * 0.58, Math.PI * 0.78);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- 瞬时反馈特效（差分触发，仅内部自管，不改 DrawState 契约） ----------

  private clearFx(): void {
    for (const fx of this.fxRings) fx.active = false;
  }

  private syncFxPrev(state: DrawState): void {
    this.prevCandyInBubble = state.candyInBubble;
    this.prevCandyX = state.candyX;
    this.prevCandyY = state.candyY;
    this.prevBubbleUsed.length = state.bubbles.length;
    for (let i = 0; i < state.bubbles.length; i++) this.prevBubbleUsed[i] = state.bubbles[i].used;
    this.prevStarCollected.length = state.stars.length;
    for (let i = 0; i < state.stars.length; i++) this.prevStarCollected[i] = state.stars[i].collected;
    this.prevTime = state.time;
  }

  private updateFx(state: DrawState): void {
    const time = state.time;
    const reloaded =
      (this.prevPhase === 'failOverlay' || this.prevPhase === 'ended') &&
      state.phase !== this.prevPhase &&
      state.phase !== 'failOverlay' &&
      state.phase !== 'ended';
    if (this.prevLevelId !== state.level.id || this.prevTime < 0 || time < this.prevTime || reloaded) {
      this.clearFx();
      this.prevLevelId = state.level.id;
      this.prevPhase = state.phase;
      this.syncFxPrev(state);
      return;
    }
    this.prevPhase = state.phase;

    const dt = time - this.prevTime;
    if (dt > 0) {
      for (const fx of this.fxRings) {
        if (!fx.active) continue;
        fx.age += dt;
        if (fx.age >= fx.life) fx.active = false;
      }
    }

    // 数组长度变化（重开同场景等）只同步记录，不误触发
    if (state.bubbles.length !== this.prevBubbleUsed.length) {
      this.prevBubbleUsed.length = state.bubbles.length;
      for (let i = 0; i < state.bubbles.length; i++) this.prevBubbleUsed[i] = state.bubbles[i].used;
    }
    if (state.stars.length !== this.prevStarCollected.length) {
      this.prevStarCollected.length = state.stars.length;
      for (let i = 0; i < state.stars.length; i++) this.prevStarCollected[i] = state.stars[i].collected;
    }

    let ringSpawned = false;
    if (this.prevCandyInBubble && !state.candyInBubble) {
      // 点破糖泡：在上一帧糖果位置生成扩张环 + 水珠
      this.spawnFx(0, this.prevCandyX, this.prevCandyY);
      ringSpawned = true;
    } else if (!this.prevCandyInBubble && state.candyInBubble) {
      // 糖泡接住糖果：小环 + 闪点
      this.spawnFx(1, state.candyX, state.candyY);
      ringSpawned = true;
    }

    for (let i = 0; i < state.bubbles.length; i++) {
      const bubble = state.bubbles[i];
      const was = this.prevBubbleUsed[i] ?? false;
      if (!was && bubble.used && !ringSpawned) {
        this.spawnFx(2, bubble.x, bubble.y);
        ringSpawned = true;
      }
      this.prevBubbleUsed[i] = bubble.used;
    }

    for (let i = 0; i < state.stars.length; i++) {
      const star = state.stars[i];
      const was = this.prevStarCollected[i] ?? false;
      if (!was && star.collected) this.spawnFx(3, star.x, star.y);
      this.prevStarCollected[i] = star.collected;
    }

    this.prevCandyInBubble = state.candyInBubble;
    this.prevCandyX = state.candyX;
    this.prevCandyY = state.candyY;
    this.prevTime = time;
  }

  private spawnFx(kind: FxKind, x: number, y: number): void {
    let target: FxRing | null = null;
    let oldest: FxRing | null = null;
    let oldestT = -1;
    for (const fx of this.fxRings) {
      if (!fx.active) {
        target = fx;
        break;
      }
      const t = fx.age / fx.life;
      if (t > oldestT) {
        oldestT = t;
        oldest = fx;
      }
    }
    const slot = target ?? oldest;
    if (!slot) return;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.age = 0;
    slot.life = kind === 0 ? 0.36 : kind === 1 ? 0.28 : kind === 2 ? 0.34 : 0.32;
    slot.seed = this.fxSeed;
    this.fxSeed = (this.fxSeed + 1) % 997;
  }

  private drawFx(ctx: CanvasRenderingContext2D): void {
    for (const fx of this.fxRings) {
      if (!fx.active) continue;
      const t = clamp(fx.age / fx.life, 0, 1);
      if (t >= 1) continue;
      const ease = easeOutCubic(t);
      const fade = 1 - t;

      if (fx.kind === 0) {
        // 点破糖泡：46 → 78 扩张环 + 5~7 个向外水珠/亮点（轻重力）
        const radius = 46 + 32 * ease;
        ctx.save();
        ctx.globalAlpha = clamp(fade * 0.9, 0, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#8ad8ff';
        ctx.lineWidth = 6 * fade + 1.2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#fff8e6';
        ctx.lineWidth = 2.6 * fade + 0.8;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius * 0.94, 0, TAU);
        ctx.stroke();
        const drops = 5 + (fx.seed % 3);
        for (let i = 0; i < drops; i++) {
          const r1 = hash01(i + 1, fx.seed * 0.37 + 1.1);
          const r2 = hash01(i + 11, fx.seed * 0.51 + 2.7);
          const ang = (i / drops) * TAU + fx.seed * 0.7;
          const dist = 30 + ease * (26 + r1 * 24);
          const px = fx.x + Math.cos(ang) * dist;
          const py = fx.y + Math.sin(ang) * dist + 42 * t * t;
          const size = (2.2 + r2 * 2.2) * (1 - t * 0.45);
          ctx.globalAlpha = clamp(fade * (0.72 + r2 * 0.28), 0, 1);
          ctx.fillStyle = i % 2 === 0 ? '#fff8e6' : '#9fe2ff';
          ctx.beginPath();
          ctx.arc(px, py, size, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 1) {
        // 糖泡接住：30 → 62 小环 + 4 个闪点
        const radius = 30 + 32 * ease;
        ctx.save();
        ctx.globalAlpha = clamp(fade * 0.92, 0, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#8ad8ff';
        ctx.lineWidth = 5 * fade + 1.2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#fff3cf';
        ctx.lineWidth = 2.2 * fade + 0.7;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius * 0.9, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * TAU + 0.45 + fx.seed * 0.3;
          const dist = 26 + 22 * ease;
          const px = fx.x + Math.cos(ang) * dist;
          const py = fx.y + Math.sin(ang) * dist * 0.9;
          drawSparkle(ctx, px, py, (4.2 + (i % 2) * 1.2) * (0.55 + 0.45 * fade), 'rgba(255,248,230,0.95)');
        }
        ctx.restore();
      } else if (fx.kind === 2) {
        // 场景糖泡被使用：柔环 + 小闪点（0.34s）
        const radius = 22 + 34 * ease;
        ctx.save();
        ctx.globalAlpha = clamp(fade * 0.9, 0, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffe4a3';
        ctx.lineWidth = 4.5 * fade + 1;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#fff8e6';
        ctx.lineWidth = 2 * fade + 0.6;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, radius * 0.82, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * TAU + 0.8 + fx.seed * 0.25;
          const dist = 24 + 20 * ease;
          const px = fx.x + Math.cos(ang) * dist;
          const py = fx.y + Math.sin(ang) * dist;
          drawSparkle(ctx, px, py, (3.4 + (i % 2) * 1.1) * (0.55 + 0.45 * fade), 'rgba(255,248,230,0.9)');
        }
        ctx.restore();
      } else {
        // 收星：五角星轮廓脉冲 0.85 → 1.6 + 2 个小闪点
        const scale = 0.85 + 0.75 * ease;
        const outer = 24 * scale;
        const rot = fx.seed * 0.35;
        ctx.save();
        ctx.globalAlpha = clamp(fade, 0, 1);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        starPath(ctx, fx.x, fx.y, outer, outer * 0.58, rot);
        ctx.fillStyle = 'rgba(255,240,170,0.16)';
        ctx.fill();
        ctx.strokeStyle = '#ffe27a';
        ctx.lineWidth = 4.2 * fade + 1.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,248,230,0.9)';
        ctx.lineWidth = 1.6 * fade + 0.5;
        ctx.stroke();
        for (let i = 0; i < 2; i++) {
          const ang = i * Math.PI + 0.6 + fx.seed * 0.4;
          const dist = 26 + 20 * ease;
          const px = fx.x + Math.cos(ang) * dist;
          const py = fx.y + Math.sin(ang) * dist;
          drawSparkle(ctx, px, py, (4.6 - i) * (0.6 + 0.4 * fade), 'rgba(255,248,214,0.95)');
        }
        ctx.restore();
      }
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
      let endX = r.ax;
      let endY = r.ay;
      if (r.kind === 0) {
        const ease = easeOutCubic(t);
        const ex = r.cutX + (r.ax - r.cutX) * ease;
        const ey = r.cutY + (r.ay - r.cutY) * ease;
        endX = ex;
        endY = ey;
        ctx.moveTo(r.ax, r.ay);
        ctx.quadraticCurveTo((r.ax + ex) / 2, (r.ay + ey) / 2 + 10 * (1 - ease), ex, ey);
      } else {
        const dx = r.cutX - r.candyX;
        const dy = r.cutY - r.candyY;
        const ex = state.candyX + dx * (1 - t);
        const ey = state.candyY + dy * (1 - t) + 46 * t * t;
        endX = ex;
        endY = ey;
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
      // 断口小绳结
      ctx.globalAlpha = alpha;
      const knotR = 6.2 * shrink;
      ctx.fillStyle = color.outline;
      ctx.beginPath();
      ctx.arc(endX, endY, knotR + 2.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.base;
      ctx.beginPath();
      ctx.arc(endX, endY, knotR, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.light;
      ctx.beginPath();
      ctx.arc(endX - knotR * 0.28, endY - knotR * 0.3, knotR * 0.32, 0, TAU);
      ctx.fill();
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
      const width = 8.5 - 2.6 * stretch;

      // 受力冷灰银高亮
      if (stretch > 0.03) {
        ctx.globalAlpha = 0.14 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width + 8, color.light);
        ctx.globalAlpha = 1;
      }

      // 深色描边 + 中灰绳体
      this.strokeRope(ctx, this.rx, this.ry, width + 3.5, color.outline);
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
        ctx.globalAlpha = 0.36 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width * 0.34, '#f3e0b8');
        ctx.globalAlpha = 1;
      }

      // 锚点侧小绳结
      const knotD = Math.min(22, dist * 0.5);
      const kx = rope.ax + (dx / Math.max(1, dist)) * knotD;
      const ky = rope.ay + (dy / Math.max(1, dist)) * knotD;
      ctx.fillStyle = color.outline;
      ctx.beginPath();
      ctx.arc(kx, ky, 5.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.base;
      ctx.beginPath();
      ctx.arc(kx, ky, 3.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.light;
      ctx.beginPath();
      ctx.arc(kx - 1.2, ky - 1.3, 1.2, 0, TAU);
      ctx.fill();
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
    // 暖棕接触阴影
    ctx.fillStyle = 'rgba(52,28,12,0.3)';
    ctx.beginPath();
    ctx.arc(x, y + 4, 18, 0, TAU);
    ctx.fill();

    // 亮面蓝色圆钉 / 圆扣（两色略有深浅）
    const body = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, 19);
    if (cool) {
      body.addColorStop(0, '#d9f2ff');
      body.addColorStop(0.5, '#63bdea');
      body.addColorStop(1, '#2f86c4');
    } else {
      body.addColorStop(0, '#e3f6ff');
      body.addColorStop(0.5, '#4fb4e4');
      body.addColorStop(1, '#2477b2');
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.fill();
    // 下缘深蓝阴影弧
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.clip();
    const under = ctx.createLinearGradient(0, y + 2, 0, y + 18);
    under.addColorStop(0, 'rgba(18,64,104,0)');
    under.addColorStop(1, 'rgba(18,64,104,0.38)');
    ctx.fillStyle = under;
    ctx.fillRect(x - 18, y, 36, 18);
    ctx.restore();
    ctx.strokeStyle = '#1e4468';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(18,56,92,0.78)';
    for (const [ox, oy] of HOLE_OFFSETS) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 2.1, 0, TAU);
      ctx.fill();
    }

    // 左上白色高光斑 + 右下反光弧
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 8, 4.8, 2.8, -0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(x - 1.5, y - 12.5, 1.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, 12.6, Math.PI * 0.16, Math.PI * 0.5);
    ctx.stroke();

    if (taut) {
      ctx.strokeStyle = 'rgba(255,243,214,0.9)';
      ctx.lineWidth = 2.4;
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
    drawGlossyStar(ctx, x, y, 24 * pulse, rotation, glow);
    drawSparkle(ctx, x + 25, y - 23, 5 + Math.sin(time * 3.3 + star.phase) * 1.5, 'rgba(255,248,214,0.95)');
    drawSparkle(ctx, x - 27, y + 19, 3.5 + Math.cos(time * 2.7 + star.phase) * 1.2, 'rgba(255,228,163,0.85)');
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

    const pose = BUDDY_IDLE_POSE;
    updateBuddyIdlePose(pose, time, state.phase, state.candyVisible, near, candyDx, candyDy, happy, sad);

    let upperBob = Math.sin(time * 1.9) * 1.7;
    if (happy) {
      upperBob -= Math.abs(Math.sin(state.mouthEat * Math.PI * 3)) * 7;
      // 吞下后轻微回弹（±1.6px 级别）
      upperBob += Math.sin(state.mouthEat * Math.PI * 2) * 1.6;
    } else if (near > 0.05) upperBob -= near * (2 + Math.abs(Math.sin(time * 5.2)) * 3.2);
    else if (sad) upperBob += 2.4;

    const bodyLift = pose.topShift;
    const lean = pose.leanX;
    const topY = my - 30 + upperBob + bodyLift;
    const bottomY = my + 108;
    const eyeY = my - 34 + upperBob * 0.85 + bodyLift * 0.9;
    const handY = my + 48 + upperBob * 0.7 + bodyLift * 0.5;

    ctx.save();

    // 坐姿下方撕边瓦楞纸片 + 叠层投影
    ctx.fillStyle = 'rgba(52,28,12,0.24)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 121, 82, 8.5, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(mx, my + 108);
    ctx.rotate(-0.012);
    // 底层深一点的牛皮纸撕片
    ctx.save();
    ctx.translate(2, 4);
    traceTornRect(ctx, 0, 0, 190, 31, 0x3c0d, 3.8);
    ctx.fillStyle = 'rgba(52,28,12,0.22)';
    ctx.fill();
    ctx.restore();
    traceTornRect(ctx, 0, 0, 190, 31, 0x3c0d, 3.8);
    ctx.fillStyle = '#c9925b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(63,39,20,0.8)';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 上层浅牛皮纸 + 竖向瓦楞纹
    ctx.save();
    ctx.translate(0, -2);
    traceTornRect(ctx, 0, 0, 180, 27, 0x4d1e, 3.4);
    const scrapGrad = ctx.createLinearGradient(0, -14, 0, 14);
    scrapGrad.addColorStop(0, '#f6dfb4');
    scrapGrad.addColorStop(0.55, '#eccd99');
    scrapGrad.addColorStop(1, '#d9b47c');
    ctx.fillStyle = scrapGrad;
    ctx.fill();
    ctx.save();
    traceTornRect(ctx, 0, 0, 180, 27, 0x4d1e, 3.4);
    ctx.clip();
    for (let x = -90 + 4, i = 0; x < 90; x += 8, i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(176,123,69,0.24)' : 'rgba(255,244,214,0.22)';
      ctx.fillRect(x, -15, 2.6, 30);
    }
    ctx.restore();
    traceTornRect(ctx, 0, 0, 180, 27, 0x4d1e, 3.4);
    ctx.strokeStyle = 'rgba(63,39,20,0.86)';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    traceTornRect(ctx, 0, -1.5, 168, 20, 0x4d1e, 2.8);
    ctx.strokeStyle = 'rgba(255,246,220,0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 极轻暖光晕
    const halo = ctx.createRadialGradient(mx, my + 28, 18, mx, my + 28, 126);
    halo.addColorStop(
      0,
      happy
        ? 'rgba(255,214,90,0.28)'
        : near > 0.05
          ? `rgba(190,240,120,${(0.16 + near * 0.08).toFixed(3)})`
          : 'rgba(190,240,120,0.14)',
    );
    halo.addColorStop(0.55, 'rgba(190,240,120,0.05)');
    halo.addColorStop(1, 'rgba(190,240,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my + 28, 126, 0, TAU);
    ctx.fill();

    // idle 小跳：角色整体上移，平台/投影/光晕保持不动
    ctx.save();
    ctx.translate(0, -pose.hopY);

    // 矮胖坐姿身体：果冻体积感（亮草绿→深绿 + 左上高光弧 + 底部透光/暗部 + 肚皮柔光）
    traceBuddyBody(ctx, mx, my, topY, bottomY, pose.widen, lean);
    const body = ctx.createLinearGradient(0, topY, 0, bottomY);
    body.addColorStop(0, '#bdf36c');
    body.addColorStop(0.3, '#8adf46');
    body.addColorStop(0.68, '#5fc032');
    body.addColorStop(1, '#3d9422');
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    traceBuddyBody(ctx, mx, my, topY, bottomY, pose.widen, lean);
    ctx.clip();
    // 左上柔和高光
    const topLight = ctx.createRadialGradient(
      mx - 26 + lean * 0.7,
      topY + 24,
      4,
      mx - 16 + lean * 0.7,
      topY + 42,
      98,
    );
    topLight.addColorStop(0, 'rgba(244,255,196,0.58)');
    topLight.addColorStop(0.42, 'rgba(204,248,146,0.16)');
    topLight.addColorStop(1, 'rgba(200,245,140,0)');
    ctx.fillStyle = topLight;
    ctx.fillRect(mx - 92, topY - 4, 184, 154);
    // 右侧/底部暖暗部
    const bottomShade = ctx.createLinearGradient(mx - 20, my + 40, mx + 30, bottomY);
    bottomShade.addColorStop(0, 'rgba(34,92,20,0)');
    bottomShade.addColorStop(1, 'rgba(30,84,18,0.42)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(mx - 92, my + 34, 184, bottomY - my - 30);
    // 底部边缘透光 / 反光弧
    ctx.strokeStyle = 'rgba(214,255,150,0.3)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(mx, my + 48, 68, 54, 0, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    // 左缘透光
    ctx.strokeStyle = 'rgba(226,255,170,0.24)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(mx, my + 44, 74, 58, 0, Math.PI * 0.72, Math.PI * 1.04);
    ctx.stroke();
    // 浅黄绿肚皮柔光（随呼吸/拍肚子微胀微亮）
    const bellyRx = 37 + pose.breath * 1.5 * pose.idle + pose.bellyPulse * 2.2;
    const bellyRy = 28 + pose.breath * 1.1 * pose.idle + pose.bellyPulse * 1.6;
    const belly = ctx.createRadialGradient(mx, my + 74, 4, mx, my + 74, 40);
    belly.addColorStop(0, 'rgba(224,250,160,0.9)');
    belly.addColorStop(0.55, 'rgba(200,240,138,0.42)');
    belly.addColorStop(1, 'rgba(200,240,138,0)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(mx, my + 74, bellyRx, bellyRy, 0, 0, TAU);
    ctx.fill();
    // 左上果冻高光弧（白/浅黄绿）
    ctx.strokeStyle = 'rgba(255,255,232,0.5)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(
      mx - 30 + lean * 0.7,
      topY + 34,
      33 + pose.breath * 0.8 * pose.idle,
      21 + pose.breath * 0.5 * pose.idle,
      -0.55,
      Math.PI * 1.02,
      Math.PI * 1.72,
    );
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,245,0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(
      mx - 28 + lean * 0.7,
      topY + 33,
      29 + pose.breath * 0.7 * pose.idle,
      17 + pose.breath * 0.4 * pose.idle,
      -0.55,
      Math.PI * 1.12,
      Math.PI * 1.56,
    );
    ctx.stroke();
    // 果冻小亮点
    ctx.fillStyle = 'rgba(255,255,235,0.5)';
    ctx.beginPath();
    ctx.ellipse(mx - 38 + lean * 0.7, topY + 52, 7, 4 + pose.breath * 0.3 * pose.idle, -0.6, 0, TAU);
    ctx.fill();
    // 内缘浅色透光描边
    traceBuddyBody(ctx, mx, my, topY, bottomY, pose.widen, lean);
    ctx.strokeStyle = 'rgba(220,255,164,0.26)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();

    traceBuddyBody(ctx, mx, my, topY, bottomY, pose.widen, lean);
    ctx.strokeStyle = BUDDY_OUTLINE;
    ctx.lineWidth = 4.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 两侧短小绿色手臂（短圆筒状 + 圆润手掌/指缝线/高光；idle 时轻摆/手势）
    for (const side of SIDES) {
      const sx = mx + side * 52 + lean * 0.35;
      const sy = my + 40 + upperBob * 0.5 + bodyLift * 0.4;
      let hx = mx + side * 72 + lean * 0.45;
      let hy = handY;
      let cx = mx + side * 64;
      let cy = sy + 5;
      let handRot = 0;
      let handScale = 1;

      // 持续微摆：手掌随呼吸轻晃 + 手指微动
      hx += side * Math.sin(time * 1.3 + side * 0.7) * 1.5 * pose.idle;
      hy += Math.sin(time * 1.7 + side * 0.9) * 1.8 * pose.idle;
      handRot += Math.sin(time * 2.1 + side * 0.5) * 0.06 * pose.idle;
      const fingerWiggle = Math.sin(time * 2.6 + side * 1.1) * 0.5 * pose.idle;

      // 伸懒腰：双手向两侧/斜上伸展（幅度避开旁边星星与舞台边缘）
      if (pose.stretch > 0) {
        const st = pose.stretch;
        hx += side * 2 * st;
        hy -= 24 * st;
        cx += side * 12 * st;
        cy -= 10 * st;
        handRot += side * 0.45 * st;
        handScale += 0.1 * st;
      }
      // 挥手打招呼：一只手抬到脸侧左右摆
      if (pose.waveEnv > 0 && side === pose.waveSide) {
        const wv = pose.waveEnv;
        const osc = Math.sin(time * 11.5) * 6;
        hx += (-side * 10 + osc) * wv;
        hy -= 36 * wv;
        cx += side * 10 * wv;
        cy -= 10 * wv;
        handRot += (0.35 + Math.sin(time * 11.5 + 0.6) * 0.4) * wv;
        handScale += 0.06 * wv;
      }
      // 拍肚子：手移到肚皮前轻拍
      if (pose.patEnv > 0 && side === pose.patSide) {
        const pe = pose.patEnv;
        const pat = Math.sin(time * 10.5) * 2.4;
        hx += -side * 36 * pe;
        hy += (20 + pat) * pe;
        cx += side * 6 * pe;
        cy += 8 * pe;
        handRot += -side * 0.85 * pe;
        handScale += 0.05 * pe;
      }
      // 挠头：手抬到头侧小幅打圈
      if (pose.scratchEnv > 0 && side === pose.scratchSide) {
        const se = pose.scratchEnv;
        const wig = time * 9;
        hx += (-side * 30 + Math.cos(wig) * 2.5) * se;
        hy += (-66 + Math.sin(wig) * 2.5) * se;
        cx += side * 6 * se;
        cy -= 10 * se;
        handRot += side * 0.7 * se;
        handScale += 0.03 * se;
      }
      // 小跳时手臂轻抬保持平衡 / 打哈欠时手臂略垂
      if (pose.hopAir > 0) {
        hx += side * 2 * pose.hopAir;
        hy -= 6 * pose.hopAir;
        cx += side * 4 * pose.hopAir;
      }
      if (pose.yawn > 0) {
        hy += 2.5 * pose.yawn;
        hx -= side * 1.5 * pose.yawn;
      }
      // 舞台右缘保护：团仔在场景 1 贴近右缘，idle 时把右手轻收进舞台内避免手掌被裁切（near/happy/sad 保持原布局）
      if (side === 1 && pose.idle > 0.001) {
        const maxHx = STAGE_WIDTH - 14.2 * handScale;
        if (hx > maxHx) hx += (maxHx - hx) * pose.idle;
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = BUDDY_OUTLINE;
      ctx.lineWidth = 19.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, hx, hy);
      ctx.stroke();
      ctx.strokeStyle = '#5cbd31';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, hx, hy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(182,240,100,0.82)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(sx + side * 2, sy - 3);
      ctx.quadraticCurveTo(cx - side * 2, cy - 4, hx - side * 2, hy - 5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(38,102,22,0.3)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sx + side * 3, sy + 4);
      ctx.quadraticCurveTo(cx - side * 2, cy + 3, hx - side * 2, hy + 5);
      ctx.stroke();
      ctx.restore();
      // 手掌：深棕描边 + 径向渐变 + 掌部高光 + 指缝线（随手势旋转/缩放/手指微动）
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(handRot);
      const hs = handScale;
      ctx.fillStyle = BUDDY_OUTLINE;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13.6 * hs, 12 * hs, side * 0.35, 0, TAU);
      ctx.fill();
      const hand = ctx.createRadialGradient(-3.5 * hs, -4.5 * hs, 1, 0, 0, 12.5 * hs);
      hand.addColorStop(0, '#bdf36c');
      hand.addColorStop(0.55, '#6fce38');
      hand.addColorStop(1, '#4aa72a');
      ctx.fillStyle = hand;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.2 * hs, 8.8 * hs, side * 0.35, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,255,205,0.5)';
      ctx.beginPath();
      ctx.ellipse(-3 * hs, -3.6 * hs, 3.6 * hs, 2.1 * hs, -0.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44,100,26,0.72)';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 1 + fingerWiggle * 0.3, -3.4);
      ctx.quadraticCurveTo(side * 1.6 + fingerWiggle * 0.6, 0, side * 1.2 + fingerWiggle * 0.3, 3);
      ctx.moveTo(side * 5.6 + fingerWiggle * 0.8, -1.8);
      ctx.quadraticCurveTo(side * 6.2 + fingerWiggle, 0.8, side * 5.8 + fingerWiggle * 0.7, 3.4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(44,100,26,0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(
        -side * 1.5,
        1.5,
        4.2,
        (side > 0 ? -0.9 : Math.PI - 0.9) + fingerWiggle * 0.18,
        (side > 0 ? 0.8 : Math.PI + 0.8) + fingerWiggle * 0.18,
      );
      ctx.stroke();
      ctx.restore();
    }

    // 底部两只小绿脚（圆润脚掌 + 脚趾线/高光/底部暗面；idle 轻点/压扁，happy 轻踮）
    const happyFootLift = happy ? Math.abs(Math.sin(state.mouthEat * Math.PI * 3)) * 2.2 : 0;
    for (const side of SIDES) {
      const fx = mx + side * 26;
      const tapLift = side === -1 ? pose.footTapL : pose.footTapR;
      const tapSquash = (side === -1 ? pose.footSquashL : pose.footSquashR) + pose.squash * 0.55;
      const fy = my + 101 - tapLift - happyFootLift;
      const fsq = clamp(tapSquash, 0, 1.4);
      ctx.fillStyle = BUDDY_OUTLINE;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 20.6 * (1 + 0.05 * fsq), 13 * (1 - 0.12 * fsq), side * 0.08, 0, TAU);
      ctx.fill();
      const foot = ctx.createLinearGradient(0, fy - 11, 0, fy + 12);
      foot.addColorStop(0, '#a8e85a');
      foot.addColorStop(0.5, '#6fce38');
      foot.addColorStop(1, '#3a8f22');
      ctx.fillStyle = foot;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 16.8 * (1 + 0.05 * fsq), 9.6 * (1 - 0.12 * fsq), side * 0.08, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,255,205,0.5)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(
        fx,
        fy,
        12.2 * (1 + 0.04 * fsq),
        6.2 * (1 - 0.1 * fsq),
        side * 0.08,
        Math.PI * 1.12,
        Math.PI * 1.62,
      );
      ctx.stroke();
      ctx.fillStyle = 'rgba(32,84,20,0.32)';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4.4, 11.4 * (1 + 0.04 * fsq), 3.4 * (1 - 0.08 * fsq), side * 0.08, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44,100,26,0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx - 4.5, fy + 1.8);
      ctx.quadraticCurveTo(fx - 4.2, fy + 4.6, fx - 3.4, fy + 6.4);
      ctx.moveTo(fx + 4.5, fy + 1.8);
      ctx.quadraticCurveTo(fx + 4.2, fy + 4.6, fx + 3.4, fy + 6.4);
      ctx.stroke();
    }

    // 嘴巴：视觉中心严格对齐 (mx, my)
    let mouthRx = 39;
    let mouthRy = 19.5 + Math.sin(time * 2.1) * 0.7;
    if (happy) {
      mouthRx = 40;
      mouthRy = 21 + 5 * Math.cos(state.mouthEat * Math.PI * 6) + Math.sin(state.mouthEat * Math.PI * 2) * 0.8;
    } else if (sad) {
      mouthRx = 32;
      mouthRy = 9;
    } else if (near > 0.01) {
      const nearOpen = near * near * (3 - 2 * near);
      mouthRx = 39 + nearOpen * 2.5;
      mouthRy =
        (19.5 + Math.sin(time * 2.1) * 0.7) * (1 + nearOpen * 0.42) +
        nearOpen * 1.2 +
        Math.sin(time * 8.5) * 0.5 * near * near;
    } else if (pose.idle > 0.001) {
      mouthRx += pose.mouthRxDelta;
      mouthRy += pose.mouthRyDelta;
    }
    mouthRy = Math.max(8, mouthRy);

    ctx.fillStyle = 'rgba(48,26,12,0.18)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 2, mouthRx + 2.5, mouthRy + 2.5, 0, 0, TAU);
    ctx.fill();

    const mouthGrad = ctx.createLinearGradient(0, my - mouthRy, 0, my + mouthRy);
    mouthGrad.addColorStop(0, '#5e0b0f');
    mouthGrad.addColorStop(0.5, '#8a1215');
    mouthGrad.addColorStop(1, '#ad1c1c');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.clip();
    // 口腔上沿内阴影（深红）
    ctx.fillStyle = 'rgba(54,5,9,0.42)';
    ctx.beginPath();
    ctx.ellipse(mx, my - mouthRy * 0.94, mouthRx * 1.04, mouthRy * 0.62, 0, 0, TAU);
    ctx.fill();
    if (mouthRy > 11) {
      const tongueY = my + mouthRy * 0.48;
      const tongueX = mx + pose.tongue * mouthRx * 0.24;
      const tongueGrad = ctx.createLinearGradient(0, tongueY - mouthRy * 0.42, 0, tongueY + mouthRy * 0.42);
      tongueGrad.addColorStop(0, '#ff8a72');
      tongueGrad.addColorStop(0.55, '#f25c50');
      tongueGrad.addColorStop(1, '#d63c3a');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(tongueX, tongueY, mouthRx * 0.56, mouthRy * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,186,170,0.58)';
      ctx.beginPath();
      ctx.ellipse(
        tongueX - mouthRx * 0.16,
        tongueY - mouthRy * 0.12,
        mouthRx * 0.18,
        Math.max(2, mouthRy * 0.08),
        -0.3,
        0,
        TAU,
      );
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,26,26,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tongueX, tongueY - mouthRy * 0.18);
      ctx.lineTo(tongueX, tongueY + mouthRy * 0.12);
      ctx.stroke();
    }
    ctx.restore();

    // 两颗小尖牙（上沿两侧，失败时收起）
    if (!sad) {
      const toothH = clamp(mouthRy * 0.34, 5.5, 8.2);
      const toothW = 8;
      const edgeFactor = 0.76;
      const edgeY = my - mouthRy * Math.sqrt(1 - edgeFactor * edgeFactor);
      ctx.fillStyle = '#fffdf5';
      ctx.strokeStyle = 'rgba(63,39,20,0.85)';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      for (const side of SIDES) {
        const tx = mx + side * mouthRx * edgeFactor;
        ctx.beginPath();
        ctx.moveTo(tx - toothW / 2, edgeY + 1);
        ctx.lineTo(tx + toothW / 2, edgeY + 1);
        ctx.lineTo(tx + side * 1.2, edgeY + toothH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.strokeStyle = BUDDY_OUTLINE;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx * 0.86, mouthRy * 0.86, 0, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();

    // 淡粉腮红（嘴两侧轻粉红）
    for (const side of SIDES) {
      const bx = mx + side * 57 + lean * 0.45;
      const by = my + 8 + upperBob * 0.2 + bodyLift * 0.15;
      const blushAlpha = happy ? 0.52 : sad ? 0.18 : 0.34 + pose.bellyPulse * 0.08;
      const blush = ctx.createRadialGradient(bx, by, 1, bx, by, 16);
      blush.addColorStop(0, `rgba(255,150,150,${(blushAlpha * 0.72).toFixed(3)})`);
      blush.addColorStop(1, 'rgba(255,150,150,0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.ellipse(bx, by, 16, 9.5, 0, 0, TAU);
      ctx.fill();
    }

    // 头顶双叶卷曲嫩芽（带叶脉/高光，随呼吸/身体延迟轻摆 + 偶发抖叶）
    const sway =
      Math.sin(time * 1.9 + 0.4) * 0.12 +
      (near > 0.05 ? Math.sin(time * 5.2) * 0.05 : 0) +
      pose.idle * (Math.sin(time * 1.32) * 0.05 + Math.sin(time * 0.71 + 1.1) * 0.03) +
      pose.leafShake * 0.35 +
      pose.leafSpread * 0.04;
    const leafLRot =
      -0.35 +
      pose.idle * (Math.sin(time * 1.32 - 0.55) * 0.1 + Math.sin(time * 2.1 + 0.3) * 0.03) -
      pose.leafSpread * 0.2 -
      pose.leafShake +
      pose.leafTwitch;
    const leafRRot =
      0.38 +
      pose.idle * (Math.sin(time * 1.32 - 0.95) * 0.12 + Math.sin(time * 2.3 + 1.0) * 0.03) +
      pose.leafSpread * 0.22 +
      pose.leafShake -
      pose.leafTwitch;
    ctx.save();
    ctx.translate(mx + 2 + lean, topY + 3);
    ctx.rotate(sway);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 茎：深棕绿描边 + 亮绿茎 + 高光
    ctx.strokeStyle = '#2f6b1c';
    ctx.lineWidth = 6.4;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-3, -11, 0, -21);
    ctx.quadraticCurveTo(1, -25, 1, -27);
    ctx.stroke();
    ctx.strokeStyle = '#6fce38';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-3, -11, 0, -21);
    ctx.quadraticCurveTo(1, -25, 1, -27);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,245,140,0.7)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.quadraticCurveTo(-4, -11, -1, -20);
    ctx.stroke();
    // 左小叶
    ctx.save();
    ctx.translate(-1, -21);
    ctx.rotate(leafLRot);
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(-9, 1, -14, -6, -12, -12);
    ctx.bezierCurveTo(-6, -12, -1, -7, 0, 2);
    ctx.closePath();
    const leafL = ctx.createLinearGradient(0, -12, -10, 2);
    leafL.addColorStop(0, '#d2f78c');
    leafL.addColorStop(0.5, '#8adf46');
    leafL.addColorStop(1, '#5fc032');
    ctx.fillStyle = leafL;
    ctx.fill();
    ctx.strokeStyle = '#2f6b1c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(47,107,28,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.quadraticCurveTo(-5, -4, -9, -9);
    ctx.moveTo(-4, -4);
    ctx.lineTo(-4, -9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,235,0.5)';
    ctx.beginPath();
    ctx.ellipse(-7, -8, 2.6, 1.2, -0.7, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 右大叶
    ctx.save();
    ctx.translate(1, -22);
    ctx.rotate(leafRRot);
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(8, 2, 16, -4, 15, -13);
    ctx.bezierCurveTo(8, -13, 2, -7, 0, 2);
    ctx.closePath();
    const leafR = ctx.createLinearGradient(0, -13, 12, 2);
    leafR.addColorStop(0, '#d8fa96');
    leafR.addColorStop(0.45, '#8adf46');
    leafR.addColorStop(1, '#52b62c');
    ctx.fillStyle = leafR;
    ctx.fill();
    ctx.strokeStyle = '#2f6b1c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(47,107,28,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.quadraticCurveTo(7, -5, 12, -10);
    ctx.moveTo(6, -4);
    ctx.lineTo(5, -9);
    ctx.moveTo(9, -7);
    ctx.lineTo(11, -5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,235,0.55)';
    ctx.beginPath();
    ctx.ellipse(8, -8, 3.2, 1.4, -0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // 两只大白眼：在嘴巴上方并排
    const blink = buddyBlinkClosed(time) || pose.eyeClose > 0.5;
    let lookDx: number;
    let lookDy: number;
    if (near > 0.04) {
      lookDx = clamp(candyDx / 150, -1, 1);
      lookDy = clamp(candyDy / 150, -1, 1);
    } else {
      lookDx = Math.sin(time * 0.8) * 0.18 * (1 - pose.idle) + pose.gazeX;
      lookDy = Math.sin(time * 0.6) * 0.08 * (1 - pose.idle) + pose.gazeY;
    }
    const eyeScale = (sad ? 0.97 : near > 0.02 ? 1 + near * 0.05 : 1) + pose.eyeWiden * 0.055;
    const erx = 19 * eyeScale;
    const ery = 19.8 * eyeScale * (1 - pose.eyeSquint * 0.16);
    const eyeX = 21.5;
    ctx.lineCap = 'round';

    if (happy) {
      ctx.strokeStyle = BUDDY_OUTLINE;
      ctx.lineWidth = 4.8;
      for (const side of SIDES) {
        const ex = mx + side * eyeX;
        ctx.beginPath();
        ctx.moveTo(ex - 13, eyeY + 5);
        ctx.quadraticCurveTo(ex, eyeY - 14, ex + 13, eyeY + 5);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ex - 8, eyeY + 1.5);
        ctx.quadraticCurveTo(ex, eyeY - 9.5, ex + 8, eyeY + 1.5);
        ctx.stroke();
        ctx.strokeStyle = BUDDY_OUTLINE;
        ctx.lineWidth = 4.8;
      }
    } else {
      for (const side of SIDES) {
        const ex = mx + side * eyeX + lean * 0.65;
        if (sad) {
          ctx.fillStyle = '#fffdf5';
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = BUDDY_LINE;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#5a341c';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6, eyeY + 5, 6.2, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#24140e';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6, eyeY + 5, 5.1, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6 - 1.7, eyeY + 3.4, 1.7, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6 + 1.5, eyeY + 6.4, 0.85, 0, TAU);
          ctx.fill();
          // 上眼睑下垂
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.clip();
          const lidY = eyeY - 2.4;
          const lid = ctx.createLinearGradient(0, eyeY - 24, 0, lidY + 4);
          lid.addColorStop(0, '#6fce38');
          lid.addColorStop(1, '#8edc4a');
          ctx.fillStyle = lid;
          ctx.beginPath();
          ctx.moveTo(ex - 24, eyeY - 28);
          ctx.lineTo(ex + 24, eyeY - 28);
          ctx.lineTo(ex + 24, lidY + side * 2.6);
          ctx.lineTo(ex - 24, lidY - side * 2.6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(ex - 14, lidY - side * 2.2 * 0.6);
          ctx.lineTo(ex + 14, lidY + side * 2.2 * 0.6);
          ctx.stroke();
          // 八字眉
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ex - side * 9, eyeY - 25);
          ctx.quadraticCurveTo(ex, eyeY - 27, ex + side * 11, eyeY - 20);
          ctx.stroke();
        } else if (blink) {
          // 闭合眼睑鼓包 + 睫毛弧线：盖住鼓出头顶的眼位（与睁眼位置一致），不再是头顶上方的漂浮弧线。
          const lidRx = erx * 0.94;
          const lidRy = Math.max(9.5, ery * 0.62);
          const lidCy = eyeY - 1.5 + 0.8 + pose.eyeSquint * 0.6;
          // 鼓包下方柔和投影，与身体区分
          ctx.fillStyle = 'rgba(44,100,26,0.22)';
          ctx.beginPath();
          ctx.ellipse(ex, lidCy + lidRy * 0.56, lidRx * 0.9, lidRy * 0.55, 0, 0, TAU);
          ctx.fill();
          // 闭合眼睑鼓包：上亮下深绿色渐变 + 深棕描边
          const lidGrad = ctx.createLinearGradient(0, lidCy - lidRy, 0, lidCy + lidRy);
          lidGrad.addColorStop(0, '#c2f476');
          lidGrad.addColorStop(0.55, '#7ed843');
          lidGrad.addColorStop(1, '#57b82d');
          ctx.fillStyle = lidGrad;
          ctx.beginPath();
          ctx.ellipse(ex, lidCy, lidRx, lidRy, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 3.8;
          ctx.stroke();
          // 上部柔和奶油高光小弧
          ctx.strokeStyle = 'rgba(255,252,230,0.72)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(ex, lidCy, lidRx * 0.62, lidRy * 0.62, 0, Math.PI * 1.08, Math.PI * 1.62);
          ctx.stroke();
          // 下眼睑细褶
          ctx.strokeStyle = 'rgba(44,100,26,0.55)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ex - lidRx * 0.48, lidCy + lidRy * 0.64);
          ctx.quadraticCurveTo(ex, lidCy + lidRy * 0.8, ex + lidRx * 0.48, lidCy + lidRy * 0.64);
          ctx.stroke();
          // 闭合睫毛弧线（鼓包中下部）
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(ex - lidRx * 0.62, eyeY + lidRy * 0.05);
          ctx.quadraticCurveTo(ex, eyeY + lidRy * 0.55, ex + lidRx * 0.62, eyeY + lidRy * 0.05);
          ctx.stroke();
        } else {
          const white = ctx.createRadialGradient(ex - 5, eyeY - 6, 1, ex, eyeY, ery * 1.15);
          white.addColorStop(0, '#fffef8');
          white.addColorStop(0.68, '#fcf5e6');
          white.addColorStop(1, '#f1e8d4');
          ctx.fillStyle = white;
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = BUDDY_LINE;
          ctx.lineWidth = 3;
          ctx.stroke();
          // 眼底柔和内阴影
          ctx.fillStyle = 'rgba(178,148,108,0.16)';
          ctx.beginPath();
          ctx.ellipse(ex, eyeY + ery * 0.56, erx * 0.74, ery * 0.24, 0, 0, TAU);
          ctx.fill();

          const px = ex + lookDx * 5.0;
          const py = eyeY + lookDy * 4.3;
          const pr = 5.4 + near * 0.5;
          // 深棕虹膜外环 + 深棕大瞳孔 + 双高光
          ctx.fillStyle = '#5a341c';
          ctx.beginPath();
          ctx.arc(px, py, pr + 1.15, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#24140e';
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.beginPath();
          ctx.arc(px - 2.0, py - 2.3, 2.05, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.76)';
          ctx.beginPath();
          ctx.arc(px + 1.9, py + 1.8, 1.0, 0, TAU);
          ctx.fill();

          // 上眼睑 / 小眉线
          ctx.strokeStyle = 'rgba(63,39,20,0.45)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx + 1.2, ery + 1.2, 0, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();

          // idle 眯眼：上眼睑压下来一点（打哈欠/拍肚子/挠头时）
          if (pose.eyeSquint > 0.02) {
            const lidY = eyeY - ery + ery * 1.15 * pose.eyeSquint;
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
            ctx.clip();
            const lid = ctx.createLinearGradient(0, eyeY - 24, 0, lidY + 4);
            lid.addColorStop(0, '#6fce38');
            lid.addColorStop(1, '#8edc4a');
            ctx.fillStyle = lid;
            ctx.fillRect(ex - erx - 2, eyeY - ery - 2, erx * 2 + 4, lidY - (eyeY - ery) + 3);
            ctx.restore();
            ctx.strokeStyle = BUDDY_OUTLINE;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ex - erx * 0.78, lidY + 1);
            ctx.quadraticCurveTo(ex, lidY + 3, ex + erx * 0.78, lidY + 1);
            ctx.stroke();
          }

          // idle 挑眉：眼睛上方的小眉弧
          if (pose.brow > 0.02) {
            const browAlpha = clamp(pose.brow * 0.6, 0, 0.6);
            const browY = eyeY - ery - 4.5 - pose.brow * 3.2;
            ctx.strokeStyle = `rgba(63,39,20,${browAlpha.toFixed(3)})`;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ex - 8, browY + 1.5);
            ctx.quadraticCurveTo(ex, browY - 2.5, ex + 8, browY + 1.5);
            ctx.stroke();
          }
        }
      }
      if (sad) {
        const tearX = mx + 38;
        const tearY = eyeY + 17 + Math.sin(time * 2.4) * 1.2;
        ctx.fillStyle = 'rgba(156,220,255,0.94)';
        ctx.beginPath();
        ctx.moveTo(tearX, tearY - 8.5);
        ctx.quadraticCurveTo(tearX + 6.8, tearY + 1, tearX, tearY + 6.2);
        ctx.quadraticCurveTo(tearX - 6.8, tearY + 1, tearX, tearY - 8.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(63,39,20,0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(tearX - 2, tearY - 1, 1.6, 0, TAU);
        ctx.fill();
      }
    }

    // 开心时的小星星
    if (happy) {
      const a = 0.5 + 0.5 * Math.sin(time * 6);
      drawSparkle(ctx, mx - 80, my - 44 + upperBob, 5.5 + a * 2, 'rgba(255,248,214,0.95)');
      drawSparkle(ctx, mx + 82, my - 28 + upperBob, 4.5 + a * 2, 'rgba(255,224,120,0.95)');
    }

    ctx.restore();
    ctx.restore();
  }

  private drawCandy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const sprite = candySprite ?? (candySprite = buildCandySprite());
    ctx.save();
    ctx.translate(state.candyX, state.candyY);
    ctx.rotate(state.candyRot + (state.candyInBubble ? Math.sin(state.time * 2.2) * 0.05 : 0));
    ctx.drawImage(
      sprite,
      -CANDY_SPRITE_EXTENT,
      -CANDY_SPRITE_EXTENT,
      CANDY_SPRITE_EXTENT * 2,
      CANDY_SPRITE_EXTENT * 2,
    );
    ctx.restore();
  }

  /** 魔法手已武装 / 抓取中：亮黄/橙红手绘虚线环 + 深棕描边 */
  private drawHandHint(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (!state.candyVisible) return;
    if (!state.handArmed && !state.handGrabbing) return;
    const x = state.candyX;
    const y = state.candyY;
    const r = state.handGrabbing ? 40 : 48 + Math.sin(state.time * 5) * 3;
    const main = state.handGrabbing ? '#ff7a2f' : '#ffd23f';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([11, 8]);
    ctx.lineDashOffset = -state.time * 34;
    // 深棕粗描边底
    ctx.strokeStyle = 'rgba(74,44,23,0.92)';
    ctx.lineWidth = state.handGrabbing ? 8.6 : 7.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    // 亮色主体
    ctx.strokeStyle = main;
    ctx.lineWidth = state.handGrabbing ? 4.6 : 3.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    // 内圈奶白高光细环
    ctx.strokeStyle = 'rgba(255,248,230,0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r - 5, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = state.time * 1.6 + (i * TAU) / 4;
      const sx = x + Math.cos(a) * (r + 8);
      const sy = y + Math.sin(a) * (r + 8);
      drawSparkle(ctx, sx, sy, 4.8, 'rgba(74,44,23,0.85)');
      drawSparkle(ctx, sx, sy, 3.2, state.handGrabbing ? '#ffb347' : '#fff3cf');
    }
    ctx.restore();
  }

  /** R11 提示道具：当前步骤的原创 Canvas2D 引导（划绳箭头 / 糖泡脉冲环），横幅之下 */
  private drawHintGuide(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (state.phase !== 'playing' || state.hintLeft <= 0) return;
    const step = state.hintStep;
    if (!step) return;
    const fade = clamp(state.hintLeft / 0.35, 0, 1);
    if (fade <= 0.002) return;
    // 横屏舞台缩放较小，按比例加粗/放大引导，保证手机横屏也清晰可见
    const k = clamp(0.46 / Math.max(0.05, this.layout.scale), 1, 1.9);
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (step.kind === 'cut') {
      this.drawHintCut(ctx, step, state.time, k);
    } else {
      this.drawHintPop(ctx, state, step, state.time, k);
    }
    ctx.restore();
  }

  private drawHintCut(
    ctx: CanvasRenderingContext2D,
    step: Extract<HintGuideStep, { kind: 'cut' }>,
    time: number,
    k: number,
  ): void {
    const { x1, y1, x2, y2 } = step;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const baseAlpha = ctx.globalAlpha;

    // 起点 / 终点脉冲圆环：暖金光晕 + 深棕描边 + 亮黄/暖橙环
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    const ringR = (18 + pulse * 7) * k;
    ctx.globalAlpha = baseAlpha * (0.6 + pulse * 0.35);
    for (let i = 0; i < 2; i++) {
      const px = i === 0 ? x1 : x2;
      const py = i === 0 ? y1 : y2;
      const pr = ringR + (i === 0 ? 0 : 2 * k);
      ctx.strokeStyle = 'rgba(255,196,80,0.32)';
      ctx.lineWidth = 15 * k;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(74,44,23,0.92)';
      ctx.lineWidth = 7.5 * k;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = i === 0 ? '#ffd23f' : '#ff9a3c';
      ctx.lineWidth = 3.6 * k;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = baseAlpha;

    // 分层划绳引导线：暖金光晕 → 深棕描边 → 流动虚线核心 → 奶黄高光
    ctx.strokeStyle = 'rgba(255,196,80,0.3)';
    ctx.lineWidth = 30 * k;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(74,44,23,0.92)';
    ctx.lineWidth = 17 * k;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.setLineDash(HINT_CUT_DASH);
    ctx.lineDashOffset = -time * 70;
    ctx.strokeStyle = '#ffb21f';
    ctx.lineWidth = 10.5 * k;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#fff6c8';
    ctx.lineWidth = 4.2 * k;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // 终点箭头三角（长度按线段收窄，避免短划段被箭头占满）
    const headLen = Math.min(26 * k, len * 0.5);
    const headW = headLen * 0.86;
    const baseX = x2 - ux * headLen;
    const baseY = y2 - uy * headLen;
    const nx = -uy;
    const ny = ux;
    ctx.beginPath();
    ctx.moveTo(x2 + ux * 2 * k, y2 + uy * 2 * k);
    ctx.lineTo(baseX + nx * headW * 0.5, baseY + ny * headW * 0.5);
    ctx.lineTo(baseX - nx * headW * 0.5, baseY - ny * headW * 0.5);
    ctx.closePath();
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(74,44,23,0.95)';
    ctx.lineWidth = 5.5 * k;
    ctx.stroke();
  }

  private drawHintPop(
    ctx: CanvasRenderingContext2D,
    state: DrawState,
    step: Extract<HintGuideStep, { kind: 'pop' }>,
    time: number,
    k: number,
  ): void {
    const baseAlpha = ctx.globalAlpha;
    // 优先跟随泡中糖心；否则选离步骤坐标最近（或首个）未使用糖泡；无泡时退回步骤坐标
    let tx = step.x ?? 0;
    let ty = step.y ?? 0;
    if (state.candyInBubble) {
      tx = state.candyX;
      ty = state.candyY;
    } else {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < state.bubbles.length; i++) {
        const bubble = state.bubbles[i];
        if (bubble.used) continue;
        if (step.x === undefined || step.y === undefined) {
          best = i;
          break;
        }
        const ddx = bubble.x - step.x;
        const ddy = bubble.y - step.y;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < bestD) {
          bestD = d2;
          best = i;
        }
      }
      if (best >= 0) {
        tx = state.bubbles[best].x;
        ty = state.bubbles[best].y;
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 4.4);
    const r = (46 + pulse * 9) * k;
    const r2 = r + 15 * k;

    // 外圈柔光
    ctx.globalAlpha = baseAlpha * 0.85;
    ctx.strokeStyle = 'rgba(255,196,80,0.3)';
    ctx.lineWidth = 18 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TAU);
    ctx.stroke();

    // 深棕描边 + 亮黄主环
    ctx.globalAlpha = baseAlpha;
    ctx.strokeStyle = 'rgba(74,44,23,0.92)';
    ctx.lineWidth = 9 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 5.2 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TAU);
    ctx.stroke();

    // 外圈流动虚线环（深棕底 + 暖橙虚线）
    ctx.strokeStyle = 'rgba(74,44,23,0.9)';
    ctx.lineWidth = 6.6 * k;
    ctx.setLineDash(HINT_POP_DASH);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath();
    ctx.arc(tx, ty, r2, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 3.4 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r2, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // 3 个旋转闪点提示点击
    for (let i = 0; i < 3; i++) {
      const a = time * 1.7 + (i * TAU) / 3;
      const sx = tx + Math.cos(a) * (r2 + 14 * k);
      const sy = ty + Math.sin(a) * (r2 + 14 * k);
      const sr = (i === 0 ? 8.5 : 6.5) * k;
      ctx.globalAlpha = baseAlpha;
      drawSparkle(ctx, sx, sy, sr, 'rgba(74,44,23,0.9)');
      drawSparkle(ctx, sx, sy, sr * 0.58, i % 2 === 0 ? '#fff6c8' : '#ffb21f');
    }
  }

  /** 时间冻结：克制的冰蓝霜雾边角 + 固定数量雪花/冰晶 + 糖果淡蓝霜环（轻量、不遮玩法） */
  private drawFreeze(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;
    ctx.save();
    // 边缘冰蓝渐晕
    const vig = ctx.createRadialGradient(360, 640, 300, 360, 640, 820);
    vig.addColorStop(0, 'rgba(170,225,255,0)');
    vig.addColorStop(0.72, 'rgba(170,225,255,0.12)');
    vig.addColorStop(1, 'rgba(160,220,255,0.38)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    const top = ctx.createLinearGradient(0, 0, 0, 130);
    top.addColorStop(0, 'rgba(200,238,255,0.46)');
    top.addColorStop(1, 'rgba(200,238,255,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, STAGE_WIDTH, 130);
    const bot = ctx.createLinearGradient(0, STAGE_HEIGHT - 150, 0, STAGE_HEIGHT);
    bot.addColorStop(0, 'rgba(200,238,255,0)');
    bot.addColorStop(1, 'rgba(200,238,255,0.4)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, STAGE_HEIGHT - 150, STAGE_WIDTH, 150);

    // 霜冻边框：深棕细描边 + 冰蓝霜边 + 奶白高光虚线
    roundRectPath(ctx, 16, 16, STAGE_WIDTH - 32, STAGE_HEIGHT - 32, 24);
    ctx.strokeStyle = 'rgba(74,44,23,0.55)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    roundRectPath(ctx, 19.5, 19.5, STAGE_WIDTH - 39, STAGE_HEIGHT - 39, 21);
    ctx.strokeStyle = 'rgba(200,238,255,0.88)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    roundRectPath(ctx, 24, 24, STAGE_WIDTH - 48, STAGE_HEIGHT - 48, 18);
    ctx.strokeStyle = 'rgba(255,250,236,0.82)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 固定 22 片雪花（位置由下标/时间解析计算，不分配数组）
    const span = STAGE_HEIGHT - 120;
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const seed = i * 137.508;
      const x = (((seed * 2.31 + Math.sin(time * 0.4 + i) * 18) % STAGE_WIDTH) + STAGE_WIDTH) % STAGE_WIDTH;
      const baseY = (seed * 5.17) % span;
      const y = 60 + (((baseY + time * (18 + (i % 5) * 5)) % span) + span) % span;
      const size = 4 + (i % 4) * 1.6;
      const alpha = 0.4 + (i % 3) * 0.14;
      const rot = time * 0.35 + i;
      // 深棕细描边底
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = '#4a2c17';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI) / 3;
        const c = Math.cos(a) * size;
        const s = Math.sin(a) * size;
        ctx.moveTo(x - c, y - s);
        ctx.lineTo(x + c, y + s);
      }
      ctx.stroke();
      // 奶白雪花
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fffdf5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI) / 3;
        const c = Math.cos(a) * size;
        const s = Math.sin(a) * size;
        ctx.moveTo(x - c, y - s);
        ctx.lineTo(x + c, y + s);
      }
      ctx.stroke();
      if (i % 4 === 0) {
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = '#bfe8ff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = rot * 0.6 + (k * Math.PI) / 3;
          const px = x + Math.cos(a) * (size + 5);
          const py = y + Math.sin(a) * (size + 5);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 糖果周围霜环
    if (state.candyVisible) {
      const cx = state.candyX;
      const cy = state.candyY;
      const pulse = 1 + 0.06 * Math.sin(time * 5);
      // 深棕细描边底
      ctx.strokeStyle = 'rgba(74,44,23,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 44 * pulse, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,228,255,0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 44 * pulse, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,236,0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = time * 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 50 * pulse, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = 'rgba(190,235,255,0.94)';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + time * 0.5;
        const r0 = 46 * pulse;
        const r1 = 55 * pulse;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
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
        ctx.strokeStyle = 'rgba(74,44,23,0.4)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawFloats(ctx: CanvasRenderingContext2D, floats: readonly FloatText[]): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 28px ${FONT_STACK}`;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    for (const f of floats) {
      if (!f.active) continue;
      const t = clamp(f.age / f.life, 0, 1);
      ctx.globalAlpha = clamp(1 - t * t, 0, 1);
      ctx.strokeStyle = 'rgba(74,44,23,0.95)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = '#ffd23f';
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
      ctx.globalAlpha = alpha * 0.32;
      ctx.strokeStyle = '#4a2c17';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = '#fff3cf';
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
      ctx.fillStyle = '#ff7a2f';
      ctx.strokeStyle = 'rgba(74,44,23,0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBanner(ctx: CanvasRenderingContext2D, banner: Banner): void {
    if (banner.kind === 'win') {
      this.drawWinBanner(ctx, banner);
      return;
    }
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
      const h = 118;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.94 + 0.06 * easeOutCubic(Math.min(1, banner.age / 0.2));
      ctx.scale(pop, pop);
      ctx.rotate(-0.018);
      // 斜贴牛皮纸便签：撕边 + 叠层投影 + 深棕描边
      ctx.save();
      ctx.translate(2, 6);
      traceTornRect(ctx, 0, 0, w, h, 0x1a2b, 4.5);
      ctx.fillStyle = 'rgba(48,26,12,0.28)';
      ctx.fill();
      ctx.restore();
      traceTornRect(ctx, 0, 0, w, h, 0x1a2b, 4.5);
      const paper = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      paper.addColorStop(0, '#f8e6c0');
      paper.addColorStop(1, '#ecd2a0');
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      traceTornRect(ctx, 0, 0, w - 18, h - 18, 0x2c4d, 2.5);
      ctx.strokeStyle = 'rgba(255,248,226,0.55)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      drawTape(ctx, -w * 0.32, -h * 0.45, 76, 22, -0.42);
      drawTape(ctx, w * 0.33, -h * 0.44, 70, 21, 0.4);
      ctx.fillStyle = '#3f2714';
      ctx.font = `800 28px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -20, w - 52);
      ctx.fillStyle = '#7a5230';
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 26, w - 60);
      ctx.restore();
    } else {
      const cx = STAGE_WIDTH / 2;
      const cy = 540;
      const w = 450;
      const h = 196;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.88 + 0.12 * easeOutCubic(Math.min(1, banner.age / 0.22));
      ctx.scale(pop, pop);
      // 牛皮纸卡 + 撕边 + 投影 + 胶带
      ctx.save();
      ctx.translate(0, 4);
      ctx.rotate(0.02);
      ctx.save();
      ctx.translate(3, 7);
      traceTornRect(ctx, 0, 0, w, h, 0x6b2d, 4.5);
      ctx.fillStyle = 'rgba(48,26,12,0.3)';
      ctx.fill();
      ctx.restore();
      traceTornRect(ctx, 0, 0, w, h, 0x6b2d, 4.5);
      const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      bg.addColorStop(0, '#f8e6c2');
      bg.addColorStop(1, '#e9c997');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      drawTape(ctx, -w * 0.34, -h * 0.46, 74, 21, -0.44);
      drawTape(ctx, w * 0.34, -h * 0.45, 70, 20, 0.42);
      ctx.restore();
      // 手绘大字：红橙渐变 + 深棕粗描边 + 轻旋转
      ctx.save();
      ctx.translate(0, -36);
      ctx.rotate(-0.028);
      ctx.font = `800 46px ${FONT_STACK}`;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,248,226,0.9)';
      ctx.lineWidth = 12;
      ctx.strokeText(banner.title, 0, 0, w - 70);
      ctx.strokeStyle = '#5a2a12';
      ctx.lineWidth = 9;
      ctx.strokeText(banner.title, 0, 0, w - 70);
      const titleFill = ctx.createLinearGradient(0, -26, 0, 24);
      titleFill.addColorStop(0, '#ff9a4a');
      titleFill.addColorStop(0.5, '#ff5a2e');
      titleFill.addColorStop(1, '#e83a1c');
      ctx.fillStyle = titleFill;
      ctx.fillText(banner.title, 0, 0, w - 70);
      ctx.restore();
      ctx.fillStyle = '#4a2c17';
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 48, w - 52);
      ctx.restore();
    }

    ctx.restore();
  }

  /** 胜利横幅分阶段演出：纸卡弹入 → 标题弹入 → 空星槽 → 金星逐个弹入 → 副标题 → 暖光脉冲/呼吸 → 淡出 */
  private drawWinBanner(ctx: CanvasRenderingContext2D, banner: Banner): void {
    const t = banner.age;
    const fadeIn = clamp((t - 0.17) / 0.09, 0, 1);
    const fadeOut = clamp((banner.duration - t) / 0.25, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.002) return;

    const cx = STAGE_WIDTH / 2;
    const cy = 540;
    const w = 470;
    const h = 248;

    const cardT = clamp((t - 0.18) / 0.37, 0, 1);
    const cardPop = 0.84 + 0.16 * easeOutBack(cardT);
    const cardSettle = easeOutCubic(cardT);

    const titleT = clamp((t - 0.42) / 0.43, 0, 1);
    const titleScale = 0.72 + 0.28 * easeOutBack(titleT);
    const titleRot = (1 - easeOutCubic(titleT)) * 0.12;
    const titleAlpha = clamp((t - 0.42) / 0.1, 0, 1);

    const slotT = clamp((t - 0.5) / 0.22, 0, 1);
    const slotScale = 0.62 + 0.38 * easeOutBack(slotT);
    const slotAlpha = easeOutCubic(slotT);

    const subT = clamp((t - 0.85) / 0.28, 0, 1);
    const subEase = easeOutCubic(subT);

    const starCount = Math.max(0, Math.min(3, Math.floor(banner.stars)));
    const lastStarStart = 0.72 + Math.max(0, starCount - 1) * 0.28;
    const lastLandT = lastStarStart + 0.34;
    const pulseAge = t - lastLandT;
    const pulseEnv = pulseAge >= 0 ? clamp(1 - pulseAge / 0.75, 0, 1) : 0;
    const breathe = 0.5 + 0.5 * Math.sin(t * 3.6);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(cardPop, cardPop);

    // 暖光晕（随纸卡落定增强，最后一颗星落定后脉冲）
    const glowStrength = cardSettle * (0.62 + 0.14 * breathe + 0.4 * pulseEnv);
    if (glowStrength > 0.002) {
      const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 290);
      glow.addColorStop(0, `rgba(255,214,90,${(0.42 * glowStrength).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255,214,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-290, -270, 580, 540);
    }

    // 奶油纸卡 + 撕边 + 投影 + 胶带（旋转回正）
    ctx.save();
    ctx.translate(0, 4);
    ctx.rotate(-0.02 + (1 - cardSettle) * 0.09);
    ctx.save();
    ctx.translate(3, 7);
    traceTornRect(ctx, 0, 0, w, h, 0x5a11, 5);
    ctx.fillStyle = 'rgba(48,26,12,0.3)';
    ctx.fill();
    ctx.restore();
    traceTornRect(ctx, 0, 0, w, h, 0x5a11, 5);
    const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    bg.addColorStop(0, '#fbf0d2');
    bg.addColorStop(1, '#efd6a2');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    drawTape(ctx, -w * 0.34, -h * 0.47, 82, 23, -0.45);
    drawTape(ctx, w * 0.35, -h * 0.46, 78, 22, 0.42);
    ctx.restore();

    // 最后一颗星落定后的中央暖光脉冲 + 星屑
    if (pulseEnv > 0.002) {
      const pr = 90 + 46 * (1 - pulseEnv);
      const pglow = ctx.createRadialGradient(0, 16, 6, 0, 16, pr);
      pglow.addColorStop(0, `rgba(255,246,196,${(0.5 * pulseEnv).toFixed(3)})`);
      pglow.addColorStop(0.5, `rgba(255,214,90,${(0.24 * pulseEnv).toFixed(3)})`);
      pglow.addColorStop(1, 'rgba(255,214,90,0)');
      ctx.fillStyle = pglow;
      ctx.beginPath();
      ctx.arc(0, 16, pr, 0, TAU);
      ctx.fill();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + 0.3;
        const rr = 56 + 26 * (1 - pulseEnv) + hash01(k + 3, 7.3) * 16;
        drawSparkle(
          ctx,
          Math.cos(a) * rr,
          16 + Math.sin(a) * rr * 0.62,
          3.4 + 2.2 * pulseEnv,
          `rgba(255,246,200,${(0.85 * pulseEnv).toFixed(3)})`,
        );
      }
    }

    // 标题独立弹入（放大过冲 + 旋转回正；深棕粗描边 / 渐变填充 / 白外轮廓保留）
    if (titleAlpha > 0.002) {
      ctx.save();
      ctx.translate(0, -60);
      ctx.rotate(-0.035 + titleRot);
      ctx.scale(titleScale, titleScale);
      ctx.globalAlpha = alpha * titleAlpha;
      ctx.font = `800 56px ${FONT_STACK}`;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,248,226,0.95)';
      ctx.lineWidth = 15;
      ctx.strokeText(banner.title, 0, 0, w - 64);
      ctx.strokeStyle = '#7a3a12';
      ctx.lineWidth = 11;
      ctx.strokeText(banner.title, 0, 0, w - 64);
      const titleFill = ctx.createLinearGradient(0, -30, 0, 26);
      titleFill.addColorStop(0, '#fff06a');
      titleFill.addColorStop(0.55, '#ffd83a');
      titleFill.addColorStop(1, '#ffb420');
      ctx.fillStyle = titleFill;
      ctx.fillText(banner.title, 0, 0, w - 64);
      ctx.restore();
    }

    // 3 个星槽先出现；已得金星逐个弹入，未得保持灰棕空槽
    if (slotAlpha > 0.002) {
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 74;
        const sy = 16;
        const filled = i < starCount;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(slotScale, slotScale);
        ctx.globalAlpha = alpha * slotAlpha;
        starPath(ctx, 0, 0, 29, 29 * 0.58, 0);
        ctx.fillStyle = 'rgba(110,74,38,0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,58,28,0.5)';
        ctx.lineWidth = 3.4;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();

        if (!filled) continue;
        const starT = clamp((t - (0.72 + i * 0.28)) / 0.34, 0, 1);
        if (starT <= 0) continue;

        const back = easeOutBack(starT);
        const settle = easeOutCubic(starT);
        const flash = 1 - starT;
        const starScale =
          starT >= 1
            ? 1 + 0.022 * Math.sin(t * 4.2 + i * 1.4)
            : back + 0.06 * Math.sin(Math.PI * starT) * (1 - starT * 0.35);
        const spin = (i % 2 === 0 ? -1 : 1) * 0.3 * (1 - settle);
        const rot = -0.06 + i * 0.05 + spin;

        // 暖金径向闪光 + 光环
        if (flash > 0.01) {
          const fr = 46 + 26 * settle;
          const fg = ctx.createRadialGradient(sx, sy, 4, sx, sy, fr);
          fg.addColorStop(0, `rgba(255,246,196,${(0.55 * flash).toFixed(3)})`);
          fg.addColorStop(0.55, `rgba(255,214,90,${(0.26 * flash).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(255,214,90,0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(sx, sy, fr, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,232,150,${(0.7 * flash).toFixed(3)})`;
          ctx.lineWidth = 3.2 * flash + 0.8;
          ctx.beginPath();
          ctx.arc(sx, sy, 28 + 22 * settle, 0, TAU);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(starScale, starScale);
        ctx.globalAlpha = alpha;
        drawGlossyStar(ctx, 0, 0, 29, rot, 0.62 + 0.45 * flash + (starT >= 1 ? 0.1 * breathe : 0));
        ctx.restore();

        // 2~3 个闪点
        const sparkFade = clamp(flash, 0, 1);
        if (starT > 0.05 && sparkFade > 0.02) {
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * TAU + i * 0.9 + 0.4;
            const rad = 30 + 18 * settle + k * 3;
            drawSparkle(
              ctx,
              sx + Math.cos(ang) * rad,
              sy + Math.sin(ang) * rad * 0.86,
              (3.6 + (k % 2) * 1.4) * (0.6 + 0.4 * sparkFade),
              `rgba(255,248,214,${(0.95 * sparkFade * slotAlpha).toFixed(3)})`,
            );
          }
        }
      }
    }

    // 全部亮起后保持轻微闪光到结尾
    if (t > lastLandT) {
      const tw = 0.5 + 0.5 * Math.sin(t * 4.6);
      const tw2 = 0.5 + 0.5 * Math.sin(t * 3.7 + 1.8);
      drawSparkle(ctx, -126, -2, 4.5 + tw * 2.2, `rgba(255,248,214,${(0.55 + 0.35 * tw).toFixed(3)})`);
      drawSparkle(ctx, 128, 30, 3.8 + tw2 * 1.8, `rgba(255,228,163,${(0.5 + 0.3 * tw2).toFixed(3)})`);
    }

    // 副标题：深棕小字 + 奶油柔光底，约 0.85s 后淡入上移
    if (subT > 0.002) {
      const subY = 86 + (1 - subEase) * 8;
      ctx.save();
      ctx.globalAlpha = alpha * subEase;
      const subGlow = ctx.createRadialGradient(0, subY, 10, 0, subY, 150);
      subGlow.addColorStop(0, 'rgba(255,248,226,0.78)');
      subGlow.addColorStop(1, 'rgba(255,248,226,0)');
      ctx.fillStyle = subGlow;
      ctx.fillRect(-160, subY - 26, 320, 54);
      ctx.fillStyle = '#4a2c17';
      ctx.font = `800 19px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, subY, w - 56);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }
}
