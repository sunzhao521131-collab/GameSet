/**
 * 牵绳取糖 · 程序化 Canvas2D 舞台绘制（「木盒糖果铺」明快卡通风原创主题）
 *
 * 静态木盒 / 条纹雨棚 / 木板墙 / 甜品柜台缓存到离屏画布，只在 resize 时重画；
 * 每帧只画动态内容（糖星、焦糖绳、团仔、草莓软糖、机关、道具特效、粒子、横幅）。
 * 全部程序化绘制，无外部图片/字体。
 */
import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH, type LevelDef, type MoveDef } from './levels';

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

const TAU = Math.PI * 2;
const FONT_STACK =
  '"Trebuchet MS", "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", ui-rounded, system-ui, sans-serif';
const COCOA = '#5b341f';
const PARTICLE_COLORS = [
  '#ffd23f',
  '#ff9a4d',
  '#fff3cf',
  '#ff5d73',
  '#ff7eb6',
  '#b06be8',
  '#4fd6c8',
  '#8ecbff',
  '#ffd98f',
];
const PORTAL_COLORS = ['#ff4f6d', '#2fd3e0', '#ffb02e', '#9a5cf0'] as const;
const PORTAL_RGB = ['255,79,109', '47,211,224', '255,176,46', '154,92,240'] as const;
const FIBER_COLORS: readonly [string, string] = ['#c98342', '#ffe8b8'];
const HOLE_OFFSETS: readonly (readonly [number, number])[] = [
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
];
const ROPE_COLORS = [
  { outline: '#5b341f', base: '#c98342', dark: '#9c5a26', light: '#ffe3a8' },
  { outline: '#5b341f', base: '#d18f4a', dark: '#a6632a', light: '#ffecc0' },
];
const SIDES = [-1, 1] as const;
const BUDDY_OUTLINE = '#5b341f';
const BUDDY_LINE = '#6b4024';
interface WindBand {
  readonly off: number;
  readonly seed: number;
  readonly len: number;
  readonly thick: number;
  readonly amp: number;
  readonly alpha: number;
}
const WIND_BANDS: readonly WindBand[] = [
  { off: -0.42, seed: 0.1, len: 0.86, thick: 0.34, amp: 0.06, alpha: 0.9 },
  { off: 0.08, seed: 0.47, len: 0.78, thick: 0.42, amp: 0.075, alpha: 0.8 },
  { off: 0.5, seed: 0.79, len: 0.7, thick: 0.28, amp: 0.05, alpha: 0.78 },
];

interface WindGust {
  readonly off: number;
  readonly seed: number;
  readonly speed: number;
  readonly len: number;
  readonly travel: number;
  readonly bend: number;
  readonly wobble: number;
  readonly sway: number;
}
const WIND_GUSTS: readonly WindGust[] = [
  { off: -0.5, seed: 0.02, speed: 0.145, len: 0.62, travel: 0.64, bend: 0.18, wobble: 5.5, sway: 1.9 },
  { off: 0.05, seed: 0.35, speed: 0.12, len: 0.56, travel: 0.68, bend: -0.16, wobble: 6.5, sway: 2.3 },
  { off: 0.48, seed: 0.68, speed: 0.165, len: 0.58, travel: 0.6, bend: 0.2, wobble: 4.5, sway: 1.7 },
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
  { off: -0.72, seed: 0.05, speed: 0.115, len: 0.34, bend: 0.14, color: 1, dash: [36, 60], hook: false, width: 4.2, alpha: 0.62 },
  { off: 0.66, seed: 0.22, speed: 0.095, len: 0.42, bend: -0.16, color: 0, dash: null, hook: true, width: 4.6, alpha: 0.7 },
  { off: -0.28, seed: 0.41, speed: 0.13, len: 0.28, bend: 0.12, color: 2, dash: [32, 52], hook: false, width: 3.6, alpha: 0.56 },
  { off: 0.18, seed: 0.58, speed: 0.105, len: 0.38, bend: -0.13, color: 0, dash: [44, 70], hook: false, width: 4.0, alpha: 0.64 },
  { off: -0.52, seed: 0.73, speed: 0.12, len: 0.25, bend: -0.1, color: 1, dash: null, hook: true, width: 4.4, alpha: 0.68 },
  { off: 0.78, seed: 0.88, speed: 0.09, len: 0.45, bend: 0.15, color: 2, dash: [40, 66], hook: false, width: 4.8, alpha: 0.6 },
];
const WIND_WISP_COLORS = ['#ffffff', '#7fe8d8', '#bfe4ff'] as const;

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
  { off: -0.62, seed: 0.12, speed: 0.085, radius: 15, turns: 1.1, color: 1, spin: 0.35, alpha: 0.6 },
  { off: 0.54, seed: 0.33, speed: 0.07, radius: 12, turns: 0.95, color: 0, spin: -0.28, alpha: 0.55 },
  { off: -0.14, seed: 0.51, speed: 0.1, radius: 10, turns: 1.0, color: 2, spin: 0.42, alpha: 0.5 },
  { off: 0.78, seed: 0.72, speed: 0.06, radius: 13.5, turns: 1.15, color: 1, spin: -0.3, alpha: 0.52 },
  { off: -0.78, seed: 0.9, speed: 0.095, radius: 9.5, turns: 0.85, color: 0, spin: 0.38, alpha: 0.46 },
];
const WIND_SWIRL_COLORS = ['#ffffff', '#7fe8d8', '#bfe4ff'] as const;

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
const WIND_PARTICLE_COLORS = ['#fff7e0', '#ffd98f', '#7fe8d8', '#bfe4ff', '#ffc0d8'] as const;

/** 风区采样 scratch（固定长度，避免每帧分配数组） */
const WIND_SAMPLE_N = 24;
const WIND_X = new Float64Array(WIND_SAMPLE_N);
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

/** 团仔圆润坐姿团子身体路径（顶部圆角平坦、下部略宽） */
function traceBuddyBody(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  topY: number,
  bottomY: number,
): void {
  const topHalf = 22;
  const midY = my + 38;
  ctx.beginPath();
  ctx.moveTo(mx - topHalf, topY);
  ctx.lineTo(mx + topHalf, topY);
  ctx.bezierCurveTo(mx + 32, topY, mx + 39, topY + 10, mx + 40, topY + 20);
  ctx.bezierCurveTo(mx + 43, midY, mx + 43, my + 84, mx + 30, bottomY - 8);
  ctx.bezierCurveTo(mx + 22, bottomY + 2, mx - 22, bottomY + 2, mx - 30, bottomY - 8);
  ctx.bezierCurveTo(mx - 43, my + 84, mx - 43, midY, mx - 40, topY + 20);
  ctx.bezierCurveTo(mx - 39, topY + 10, mx - 32, topY, mx - topHalf, topY);
  ctx.closePath();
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
  ctx.strokeStyle = '#6b3a12';
  ctx.lineWidth = Math.max(2.4, outer * 0.15);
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

/** 舞台外留白区的棒棒糖装饰（桌面 / 横屏） */
function drawOuterLollipop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  body: string,
  accent: string,
): void {
  ctx.save();
  // 棒子
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = Math.max(5, r * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.8);
  ctx.lineTo(x, y + r * 2.5);
  ctx.stroke();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = Math.max(2.5, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.lineTo(x, y + r * 2.35);
  ctx.stroke();
  // 糖体
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(4, r * 0.26);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const rr = r * (0.28 + i * 0.3);
    ctx.beginPath();
    ctx.arc(x - r * 0.1, y + r * 0.08, rr, Math.PI * (0.15 + i * 0.2), Math.PI * 1.35);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = Math.max(3, r * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.36, y - r * 0.4, r * 0.24, r * 0.14, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 舞台角落的小糖纸装饰（逻辑坐标，画在缓存背景里） */
function drawWrappedCandy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  body: string,
  accent: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  // 糖纸两端
  ctx.fillStyle = accent;
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = Math.max(2, r * 0.18);
  ctx.lineJoin = 'round';
  for (const side of SIDES) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.82, 0);
    ctx.lineTo(side * r * 1.55, -r * 0.55);
    ctx.lineTo(side * r * 1.42, 0);
    ctx.lineTo(side * r * 1.55, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // 糖体
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.78, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2.5, r * 0.2);
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.5);
  ctx.lineTo(r * 0.45, r * 0.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.3, r * 0.24, r * 0.13, -0.5, 0, TAU);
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
  // 玻璃罐身
  roundRectPath(ctx, x - 31, baseY - 76, 62, 76, 16);
  const glass = ctx.createLinearGradient(x - 31, baseY - 76, x + 31, baseY);
  glass.addColorStop(0, 'rgba(255,255,255,0.78)');
  glass.addColorStop(0.55, 'rgba(214,246,255,0.42)');
  glass.addColorStop(1, 'rgba(150,215,240,0.36)');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // 罐盖
  roundRectPath(ctx, x - 22, baseY - 88, 44, 14, 6);
  ctx.fillStyle = variant === 0 ? '#ff5d73' : '#4fd6c8';
  ctx.fill();
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // 彩色糖球
  const colors =
    variant === 0 ? ['#ff5d73', '#ffd23f', '#4fd6c8'] : ['#4fd6c8', '#ff9a4d', '#ffd23f'];
  for (let i = 0; i < 3; i++) {
    const lx = x - 16 + i * 16;
    ctx.strokeStyle = 'rgba(120,72,36,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, baseY - 8);
    ctx.lineTo(lx, baseY - 42 - i * 6);
    ctx.stroke();
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(lx, baseY - 48 - i * 6, 8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(91,52,31,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(lx - 2.4, baseY - 50.4 - i * 6, 2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 甜品木柜台（地面线 y = 1200） */
function drawCounter(ctx: CanvasRenderingContext2D): void {
  // 木质柜体
  const body = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  body.addColorStop(0, '#c9803f');
  body.addColorStop(0.5, '#b06a30');
  body.addColorStop(1, '#8c4f22');
  ctx.fillStyle = body;
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);

  // 木纹
  ctx.strokeStyle = 'rgba(91,52,31,0.22)';
  ctx.lineWidth = 2.5;
  for (let y = GROUND_Y + 26; y < STAGE_HEIGHT; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= STAGE_WIDTH; x += 60) {
      ctx.lineTo(x, y + Math.sin((x + y) * 0.03) * 3);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(91,52,31,0.28)';
  ctx.lineWidth = 3;
  for (let x = 180; x <= 540; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 16);
    ctx.lineTo(x, STAGE_HEIGHT);
    ctx.stroke();
  }

  // 奶油糖霜台面（圆润扇贝边）
  ctx.fillStyle = '#fff4d9';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y - 8);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y - 8);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y + 4);
  for (let x = STAGE_WIDTH; x >= 0; x -= 36) {
    ctx.quadraticCurveTo(x - 18, GROUND_Y + 26, x - 36, GROUND_Y + 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COCOA;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y - 8);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y - 8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y - 3);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y - 3);
  ctx.stroke();

  // 彩色糖针
  const sprinkleColors = ['#ff5d73', '#ffd23f', '#4fd6c8', '#ff9a4d', '#b06be8'];
  for (let i = 0; i < 14; i++) {
    const x = 26 + i * 52;
    const y = GROUND_Y + 20 + (i % 3) * 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i % 2 === 0 ? 1 : -1) * 0.6);
    ctx.fillStyle = sprinkleColors[i % sprinkleColors.length];
    roundRectPath(ctx, -7, -2.5, 14, 5, 2.5);
    ctx.fill();
    ctx.restore();
  }
  drawJar(ctx, 74, GROUND_Y - 8, 0);
  drawJar(ctx, STAGE_WIDTH - 74, GROUND_Y - 8, 1);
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
    if (!parent) return;
    parent.insertBefore(this.canvas, after.nextSibling);
    // 浅色蜂蜜奶油背景上，外壳顶栏标题与底部键盘提示改用深可可棕 + 奶油柔光，保证清晰可读
    const title = parent.querySelector<HTMLElement>('.gs-title');
    if (title) {
      title.style.color = '#4a2b16';
      title.style.textShadow = '0 1px 0 rgba(255,255,255,0.92), 0 2px 8px rgba(255,246,222,0.9)';
    }
    const toast = parent.querySelector<HTMLElement>('.gs-toast');
    if (toast) {
      toast.style.color = '#5b341f';
      toast.style.textShadow = '0 1px 0 rgba(255,255,255,0.9), 0 0 8px rgba(255,246,222,0.85)';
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
    this.drawParticles(ctx, state.particles);
    this.drawFloats(ctx, state.floats);
    this.drawTrail(ctx, state);
    if (state.freezeLeft > 0) this.drawFreeze(ctx, state);

    if (state.flash > 0 && state.flashKind !== 'none') {
      ctx.fillStyle =
        state.flashKind === 'fail'
          ? `rgba(255,93,115,${(state.flash * 0.22).toFixed(3)})`
          : `rgba(255,210,63,${(state.flash * 0.18).toFixed(3)})`;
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

    // 整页：蜂蜜奶油 → 暖橙糖果盒
    const page = ctx.createLinearGradient(0, 0, 0, h);
    page.addColorStop(0, '#fff3cf');
    page.addColorStop(0.5, '#ffd98f');
    page.addColorStop(1, '#f6b35a');
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, w, h);

    let glow = ctx.createRadialGradient(w * 0.12, h * 0.2, 0, w * 0.12, h * 0.2, Math.max(w, h) * 0.5);
    glow.addColorStop(0, 'rgba(255,255,255,0.42)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    glow = ctx.createRadialGradient(w * 0.9, h * 0.78, 0, w * 0.9, h * 0.78, Math.max(w, h) * 0.46);
    glow.addColorStop(0, 'rgba(255,150,110,0.2)');
    glow.addColorStop(1, 'rgba(255,150,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 页面散落的彩色糖针 / 小糖点（替代夜空星点）
    const rand = mulberry32(0x5eedc0de);
    const pageSprinkles = ['#ff5d73', '#4fd6c8', '#ffd23f', '#ff9a4d', '#b06be8', '#ffffff'];
    for (let i = 0; i < 46; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 2 + rand() * 4;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.globalAlpha = 0.32 + rand() * 0.3;
      ctx.fillStyle = pageSprinkles[i % pageSprinkles.length];
      roundRectPath(ctx, -r * 1.8, -r * 0.55, r * 3.6, r * 1.1, r * 0.55);
      ctx.fill();
      ctx.restore();
    }

    const sx = layout.originX;
    const sy = layout.originY;
    const sw = layout.stageW;
    const sh = layout.stageH;
    const radius = Math.max(10, 28 * layout.scale);

    // 舞台两侧留白：棒棒糖装饰（桌面 / 横屏）
    const sideSpace = Math.min(sx, w - (sx + sw));
    if (sideSpace > 90) {
      drawOuterLollipop(ctx, sx * 0.5, h * 0.22, Math.min(42, sideSpace * 0.2), '#ff5d73', '#fff3cf');
      drawOuterLollipop(ctx, w - sx * 0.5, h * 0.3, Math.min(38, sideSpace * 0.18), '#4fd6c8', '#fff3cf');
      drawOuterLollipop(ctx, sx * 0.46, h * 0.68, Math.min(34, sideSpace * 0.16), '#ffd23f', '#ff9a4d');
      drawOuterLollipop(ctx, w - sx * 0.46, h * 0.72, Math.min(40, sideSpace * 0.19), '#b06be8', '#fff3cf');
    }

    // 舞台面板暖色投影
    ctx.save();
    ctx.shadowColor = 'rgba(120,72,36,0.35)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.fillStyle = '#8c4f22';
    ctx.fill();
    ctx.restore();

    // 舞台内部：木盒糖果铺内景
    ctx.save();
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.clip();

    const stageBg = ctx.createLinearGradient(0, sy, 0, sy + sh);
    stageBg.addColorStop(0, '#fff6da');
    stageBg.addColorStop(0.42, '#ffe7b0');
    stageBg.addColorStop(0.78, '#ffd48c');
    stageBg.addColorStop(1, '#f6b35a');
    ctx.fillStyle = stageBg;
    ctx.fillRect(sx, sy, sw, sh);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(layout.scale, layout.scale);

    // 瓦楞纸盒 / 木板内壁：竖向板缝 + 柔和木纹
    const boardRand = mulberry32(0x77aa11);
    for (let x = 0; x <= STAGE_WIDTH; x += 90) {
      ctx.strokeStyle = 'rgba(150,90,40,0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GROUND_Y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 3, 0);
      ctx.lineTo(x + 3, GROUND_Y);
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const gx = boardRand() * STAGE_WIDTH;
      const gy = 70 + boardRand() * 1050;
      const gl = 30 + boardRand() * 70;
      ctx.strokeStyle = `rgba(160,100,45,${(0.06 + boardRand() * 0.06).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + gl * 0.5, gy + 8 + boardRand() * 10, gx + gl, gy);
      ctx.stroke();
    }

    // 顶部红白 / 奶油橙条纹雨棚（盒盖边）
    const awningH = 44;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_WIDTH, awningH + 26);
    ctx.clip();
    for (let i = 0; i < 16; i++) {
      const sx0 = i * 45;
      ctx.fillStyle = i % 2 === 0 ? '#ff5d73' : '#fff4d9';
      ctx.fillRect(sx0, 0, 45, awningH);
    }
    // 扇贝下沿
    for (let i = 0; i < 16; i++) {
      const cx0 = i * 45 + 22.5;
      ctx.fillStyle = i % 2 === 0 ? '#ff5d73' : '#fff4d9';
      ctx.beginPath();
      ctx.arc(cx0, awningH, 22.5, 0, Math.PI);
      ctx.fill();
    }
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, awningH);
    for (let i = 0; i < 16; i++) {
      const cx0 = i * 45;
      ctx.arc(cx0 + 22.5, awningH, 22.5, 0, Math.PI);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(STAGE_WIDTH, 6);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(STAGE_WIDTH, 1);
    ctx.stroke();

    // 角落小彩灯串 / 糖纸装饰
    const buntingColors = ['#ff5d73', '#ffd23f', '#4fd6c8', '#ff9a4d', '#b06be8'];
    ctx.strokeStyle = 'rgba(91,52,31,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 66);
    ctx.quadraticCurveTo(120, 104, 250, 70);
    ctx.moveTo(STAGE_WIDTH, 66);
    ctx.quadraticCurveTo(STAGE_WIDTH - 120, 104, STAGE_WIDTH - 250, 70);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      for (const side of SIDES) {
        const bx = side < 0 ? 250 * t : STAGE_WIDTH - 250 * t;
        const by = 66 + (1 - (2 * t - 1) * (2 * t - 1)) * 24 + 4;
        ctx.fillStyle = buntingColors[(i + (side < 0 ? 0 : 2)) % buntingColors.length];
        ctx.strokeStyle = COCOA;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.arc(bx - 2, by - 2.2, 2, 0, TAU);
        ctx.fill();
      }
    }
    drawWrappedCandy(ctx, 86, 160, 13, '#ff9a4d', '#fff4d9');
    drawWrappedCandy(ctx, STAGE_WIDTH - 86, 160, 13, '#4fd6c8', '#fff4d9');

    // 四角柔和暖光
    const cornerGlow = ctx.createRadialGradient(STAGE_WIDTH / 2, 180, 60, STAGE_WIDTH / 2, 320, 640);
    cornerGlow.addColorStop(0, 'rgba(255,255,255,0.34)');
    cornerGlow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cornerGlow;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 轻微暖色暗角
    const vignette = ctx.createRadialGradient(
      STAGE_WIDTH / 2,
      STAGE_HEIGHT * 0.45,
      260,
      STAGE_WIDTH / 2,
      STAGE_HEIGHT * 0.5,
      820,
    );
    vignette.addColorStop(0, 'rgba(150,85,30,0)');
    vignette.addColorStop(1, 'rgba(150,85,30,0.16)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    drawCounter(ctx);
    ctx.restore();
    ctx.restore();

    // 舞台描边：深可可粗描边 + 奶油内高光
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.save();
    roundRectPath(ctx, sx + 3, sy + 3, sw - 6, sh - 6, Math.max(6, radius - 3));
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 手机横屏两侧的提示
    if (layout.landscape && h < 520 && sx > 120) {
      ctx.save();
      ctx.fillStyle = '#4a2b16';
      ctx.font = `700 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(255,246,222,0.95)';
      ctx.shadowBlur = 6;
      ctx.fillText('竖屏游玩更甜', sx * 0.5, h * 0.55);
      ctx.fillText('竖屏游玩更甜', w - sx * 0.5, h * 0.55);
      ctx.restore();
    }
  }

  // ---------- 动态元素 ----------

  private drawTwinkles(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5;
    for (const t of this.twinkles) {
      const alpha = 0.12 + 0.34 * (0.5 + 0.5 * Math.sin(time * 2.1 + t.phase));
      const r = t.r * 3.6;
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

  /** 糖霜风区：柔光雾底 + 波浪气流带 + 阵风飘带与卷曲风头 + 风丝 / 小旋涡 + 糖尘星屑 */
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

    // 大面积极柔和椭圆雾底（淡天蓝 → 淡薄荷 → 透明，无硬边）
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(halfW, halfH);
    const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fog.addColorStop(0, 'rgba(111,214,238,0.18)');
    fog.addColorStop(0.48, 'rgba(127,232,216,0.11)');
    fog.addColorStop(0.8, 'rgba(191,228,255,0.06)');
    fog.addColorStop(1, 'rgba(191,228,255,0)');
    ctx.fillStyle = fog;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 以下在顺风局部坐标系绘制：局部 x = 风向，局部 y = 垂直方向
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ---------- 1) 宽而柔的波浪气流带（极光 / 柔软空气） ----------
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
      grad.addColorStop(0, 'rgba(111,214,238,0)');
      grad.addColorStop(0.16, 'rgba(111,214,238,0.16)');
      grad.addColorStop(0.42, 'rgba(255,255,255,0.2)');
      grad.addColorStop(0.68, 'rgba(127,232,216,0.14)');
      grad.addColorStop(0.86, 'rgba(191,228,255,0.12)');
      grad.addColorStop(1, 'rgba(191,228,255,0)');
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

    // ---------- 2) 主角：3 条大号阵风飘带（带卷曲风头） ----------
    const gustW = clamp(perpSpan * 0.065, 9, 22);
    const curlR = clamp(perpSpan * 0.11, 14, 26);
    const curlW = clamp(perpSpan * 0.019, 4.5, 6);
    const coreW = clamp(perpSpan * 0.0085, 2.1, 3);
    const gn = 18;
    for (let g = 0; g < WIND_GUSTS.length; g++) {
      const gust = WIND_GUSTS[g];
      const t = (((time * gust.speed + gust.seed) % 1) + 1) % 1;
      const rawEnv = Math.sin(Math.PI * t);
      const env = rawEnv * rawEnv * (3 - 2 * rawEnv);
      if (env <= 0.015) continue;
      const gx = (t - 0.5) * chord * gust.travel;
      const gy = gust.off * perpSpan + Math.sin(time * gust.sway + gust.seed * 11) * gust.wobble;
      const len = chord * gust.len;
      const amp = perpSpan * gust.bend;
      const x0 = gx - len / 2;
      const x3 = gx + len / 2;
      const c1x = gx - len / 6;
      const c1y = gy + amp;
      const c2x = gx + len / 6;
      const c2y = gy - amp;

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
          const r = u / 0.64;
          prof = Math.pow(Math.sin(r * Math.PI * 0.5), 1.15);
        } else {
          prof = 1 - 0.28 * ((u - 0.64) / 0.36);
        }
        const half = gustW * 0.5 * prof;
        WIND_X[i] = bx + nx * half;
        WIND_Y[i] = by + ny * half;
        WIND_NX[i] = bx - nx * half;
        WIND_NY[i] = by - ny * half;
        WIND_CX[i] = bx;
        WIND_CY[i] = by;
      }

      // 外圈低透明柔光（仅柔光层用 lighter）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = env;
      ctx.strokeStyle = 'rgba(111,214,238,0.2)';
      ctx.lineWidth = gustW * 1.75;
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x3, gy);
      ctx.stroke();
      ctx.restore();

      // 渐细飘带本体：奶油白 → 亮天蓝 → 薄荷 → 透明
      const grad = ctx.createLinearGradient(x0, gy, x3, gy);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.14, 'rgba(255,255,255,0.78)');
      grad.addColorStop(0.45, 'rgba(111,214,238,0.66)');
      grad.addColorStop(0.75, 'rgba(127,232,216,0.44)');
      grad.addColorStop(1, 'rgba(127,232,216,0.08)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = env;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(WIND_X[0], WIND_Y[0]);
      for (let i = 1; i <= gn; i++) ctx.lineTo(WIND_X[i], WIND_Y[i]);
      for (let i = gn; i >= 0; i--) ctx.lineTo(WIND_NX[i], WIND_NY[i]);
      ctx.closePath();
      ctx.fill();

      // 上缘高光芯线
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = coreW;
      ctx.beginPath();
      for (let i = 2; i <= gn; i++) {
        const hx = (WIND_CX[i] + WIND_X[i]) * 0.5;
        const hy = (WIND_CY[i] + WIND_Y[i]) * 0.5;
        if (i === 2) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.stroke();

      // 前端卷曲螺旋风头（固定顺风卷起方向，下游端）
      const headX = WIND_CX[gn];
      const headY = WIND_CY[gn];
      let htx = x3 - c2x;
      let hty = gy - c2y;
      const htm = Math.hypot(htx, hty) || 1;
      htx /= htm;
      hty /= htm;
      const rr = curlR * (1 + 0.08 * Math.sin(time * 2.0 + gust.seed * 9));
      const scx = headX + hty * rr;
      const scy = headY - htx * rr;
      const startA = Math.atan2(htx, -hty);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = env;
      ctx.strokeStyle = 'rgba(111,214,238,0.22)';
      ctx.lineWidth = curlW * 1.9;
      windSpiralPath(ctx, scx, scy, rr, 3.5, startA, -TAU * 1.25, 24);
      ctx.stroke();
      ctx.restore();

      ctx.globalAlpha = env;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = curlW;
      windSpiralPath(ctx, scx, scy, rr, 3.5, startA, -TAU * 1.25, 24);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = coreW;
      windSpiralPath(ctx, scx, scy, rr * 0.98, 4.2, startA, -TAU * 1.2, 22);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ---------- 3) 辅助风丝（弯曲弧线 + 流动光段 + 小卷钩） ----------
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
        ctx.lineDashOffset = -((time * 52 + wisp.seed * 60) % period);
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
        const hr = clamp(perpSpan * 0.042, 9, 15);
        const ccx = x3 + hty * hr;
        const ccy = gy - htx * hr;
        const startA = Math.atan2(htx, -hty);
        ctx.globalAlpha = env * Math.min(0.75, wisp.alpha + 0.08);
        ctx.lineWidth = clamp(wisp.width * 0.95, 3.5, 4.5);
        windSpiralPath(ctx, ccx, ccy, hr, hr * 0.32, startA, -TAU * 0.82, 14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---------- 4) 小旋涡 / 小卷风 ----------
    const swirlScale = clamp(perpSpan / 300, 0.55, 1.15);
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
      ctx.strokeStyle = WIND_SWIRL_COLORS[sw.color % WIND_SWIRL_COLORS.length];
      ctx.lineWidth = clamp(r * 0.26, 2.8, 4);
      windSpiralPath(ctx, sx, sy, r, Math.max(2.5, r * 0.24), rot, -TAU * sw.turns, 18);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // ---------- 5) 糖尘 / 星屑 / 糖粒（世界坐标，位置 clamp 在风区内） ----------
    const pSpan = chord * 0.92;
    for (let i = 0; i < WIND_PARTICLES.length; i++) {
      const p = WIND_PARTICLES[i];
      const phase = (((time * p.speed + p.seed) % 1) + 1) % 1;
      const rawA = Math.sin(Math.PI * phase);
      const alpha = rawA * (0.65 + 0.25 * rawA);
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
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.24, 0, TAU);
        ctx.fill();
      } else if (p.kind === 1) {
        // 糖珠
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.8;
        ctx.fillStyle = '#fffdf6';
        ctx.beginPath();
        ctx.arc(-size * 0.3, -size * 0.3, size * 0.36, 0, TAU);
        ctx.fill();
      } else {
        // 旋转小糖叶 / 糖瓣
        ctx.rotate(time * p.spin + p.seed * TAU);
        ctx.globalAlpha = alpha * 0.88;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.3, size * 0.62, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = '#fffdf6';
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

    // 卡通银色尖刺：深可可粗描边 + 危险红底座 + 白高光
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
      ctx.strokeStyle = '#e8453c';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,63,0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 - 2);
      ctx.lineTo(sp.x2, sp.y2 - 2);
      ctx.stroke();
      const count = Math.max(2, Math.floor(len / 26));
      const spikeFill = ctx.createLinearGradient(0, 0, 0, 20);
      spikeFill.addColorStop(0, '#ffffff');
      spikeFill.addColorStop(1, '#c9d3dc');
      ctx.fillStyle = spikeFill;
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 2.4;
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
        ctx.lineWidth = 2.4;
      }
      ctx.restore();
    }

    // 糖条纹糖钉：草莓红白条纹 + 金色顶盖 + 深可可粗描边
    for (const peg of state.pegs) {
      const r = 26 * (1 + 0.12 * peg.pulse);
      ctx.save();
      const glow = ctx.createRadialGradient(peg.x, peg.y, 0, peg.x, peg.y, r * 2.2);
      glow.addColorStop(0, `rgba(255,255,255,${(0.2 + 0.3 * peg.pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r * 2.2, 0, TAU);
      ctx.fill();
      // 暖棕接触阴影
      ctx.fillStyle = 'rgba(120,72,36,0.24)';
      ctx.beginPath();
      ctx.arc(peg.x, peg.y + 4, r, 0, TAU);
      ctx.fill();
      // 糖果圆面
      const body = ctx.createRadialGradient(peg.x - 8, peg.y - 10, 2, peg.x, peg.y, r);
      body.addColorStop(0, '#fff6f2');
      body.addColorStop(0.6, '#ffe3d8');
      body.addColorStop(1, '#ffb9a8');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r - 1, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = '#ff5d73';
      ctx.lineWidth = r * 0.32;
      for (let k = -3; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(peg.x - r + k * r * 0.62 - r * 0.7, peg.y - r);
        ctx.lineTo(peg.x - r + k * r * 0.62 + r * 0.7, peg.y + r);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, r, 0, TAU);
      ctx.stroke();
      // 金色顶盖
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 2.4;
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
      ctx.fillStyle = 'rgba(120,72,36,0.22)';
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
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 底座：奶油金圆角底板
      const baseW = halfW * 1.16;
      roundRectPath(ctx, b.x - baseW, baseY - 4, baseW * 2, 14, 7);
      ctx.fillStyle = '#ffe6a8';
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      roundRectPath(ctx, b.x - baseW + 6, baseY - 1, baseW * 2 - 12, 3.5, 1.8);
      ctx.fill();

      // 果冻鼓面
      const padY = b.y;
      if (squash > 0.02) {
        const glow = ctx.createRadialGradient(b.x, padY + padH / 2, 4, b.x, padY + padH / 2, halfW * 1.5);
        glow.addColorStop(0, `rgba(127,240,224,${(0.35 * squash).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(127,240,224,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(b.x, padY + padH / 2, halfW * 1.5, 34, 0, 0, TAU);
        ctx.fill();
      }
      const padGrad = ctx.createLinearGradient(0, padY, 0, padY + padH);
      padGrad.addColorStop(0, '#b9fff4');
      padGrad.addColorStop(0.42, '#3fd6e0');
      padGrad.addColorStop(1, '#168fbd');
      roundRectPath(ctx, b.x - halfW, padY, b.w, padH, padH / 2);
      ctx.fillStyle = padGrad;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 4;
      ctx.stroke();
      // 奶油高光
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.beginPath();
      ctx.ellipse(b.x - halfW * 0.34, padY + padH * 0.34, halfW * 0.36, padH * 0.17, -0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(b.x - halfW * 0.06, padY + padH * 0.3, Math.max(2, padH * 0.08), 0, TAU);
      ctx.fill();
      // 顶部亮边
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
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
    ctx.strokeStyle = 'rgba(120,72,36,0.32)';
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

      // 外缘环线：深可可粗描边 + 亮色环
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();

      // 4 颗绕转小星屑
      ctx.globalAlpha = 0.95;
      for (let i = 0; i < 4; i++) {
        const a = -rot * 0.7 + (i * TAU) / 4;
        const sx = x + Math.cos(a) * r * 1.24;
        const sy = y + Math.sin(a) * r * 1.24;
        drawSparkle(ctx, sx, sy, 3.4 + 1.2 * pulse, '#ffffff');
        drawSparkle(ctx, sx, sy, 1.8 + 0.6 * pulse, color);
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
      glow.addColorStop(0, 'rgba(140,220,255,0.28)');
      glow.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.6, 0, TAU);
      ctx.fill();

      // 球体径向渐变（天蓝 → 粉白虹彩）
      const body = ctx.createRadialGradient(x - r * 0.12, y - r * 0.18, r * 0.08, x, y, r);
      body.addColorStop(0, 'rgba(230,250,255,0.26)');
      body.addColorStop(0.55, 'rgba(140,220,255,0.2)');
      body.addColorStop(0.85, 'rgba(255,190,225,0.24)');
      body.addColorStop(1, 'rgba(160,230,255,0.4)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();

      // 外圈描边：可可细边 + 白亮边
      ctx.strokeStyle = 'rgba(70,120,160,0.5)';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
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
        `rgba(255,255,255,${(0.55 + 0.25 * twinkle).toFixed(3)})`,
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

    // 极淡虹彩球体渐变
    const body = ctx.createRadialGradient(x - r * 0.12, y - r * 0.16, r * 0.1, x, y, r);
    body.addColorStop(0, 'rgba(230,250,255,0.16)');
    body.addColorStop(0.6, 'rgba(140,220,255,0.12)');
    body.addColorStop(0.86, 'rgba(255,190,225,0.14)');
    body.addColorStop(1, 'rgba(140,220,255,0.3)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    // 外圈描边
    ctx.strokeStyle = 'rgba(70,120,160,0.45)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 左上弧形高光（轻微摆动）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, Math.PI * (1.08 + wobble), Math.PI * 1.55);
    ctx.stroke();

    // 小高光点
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(x - r * 0.5, y - r * 0.46 + Math.sin(time * 3 + 0.6) * 1.5, 4, 0, TAU);
    ctx.fill();

    // 底部粉蓝虹彩反光
    ctx.strokeStyle = 'rgba(255,170,220,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.84, Math.PI * 0.22, Math.PI * 0.55);
    ctx.stroke();
    ctx.restore();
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
        ctx.globalAlpha = 0.36 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width * 0.34, '#fff4d6');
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
    // 暖棕接触阴影
    ctx.fillStyle = 'rgba(120,72,36,0.28)';
    ctx.beginPath();
    ctx.arc(x, y + 4, 18, 0, TAU);
    ctx.fill();

    // 亮面糖果扣 / 金扣
    const body = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, 19);
    if (cool) {
      body.addColorStop(0, '#fff4f4');
      body.addColorStop(0.5, '#ff7a8c');
      body.addColorStop(1, '#d62b4a');
    } else {
      body.addColorStop(0, '#fffbe0');
      body.addColorStop(0.55, '#ffd34d');
      body.addColorStop(1, '#d98a1a');
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 3.6;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(91,52,31,0.72)';
    for (const [ox, oy] of HOLE_OFFSETS) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 2.1, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 8, 4.8, 2.8, -0.6, 0, TAU);
    ctx.fill();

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
    drawGlossyStar(ctx, x, y, 21 * pulse, rotation, glow);
    drawSparkle(ctx, x + 21, y - 20, 5 + Math.sin(time * 3.3 + star.phase) * 1.5, 'rgba(255,255,255,0.95)');
    drawSparkle(ctx, x - 23, y + 16, 3.5 + Math.cos(time * 2.7 + star.phase) * 1.2, 'rgba(255,255,255,0.8)');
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

    let upperBob = Math.sin(time * 1.9) * 1.7;
    if (happy) upperBob -= Math.abs(Math.sin(state.mouthEat * Math.PI * 3)) * 7;
    else if (near > 0.05) upperBob -= near * (2 + Math.abs(Math.sin(time * 5.2)) * 3.2);
    else if (sad) upperBob += 2.4;

    const topY = my - 44 + upperBob;
    const bottomY = my + 108;
    const eyeY = my - 31 + upperBob * 0.85;
    const earY = my - 47 + upperBob;
    const handY = my + 46 + upperBob * 0.8;

    ctx.save();

    // 底部接触阴影
    ctx.fillStyle = 'rgba(120,72,36,0.28)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 116, 64, 12.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,72,36,0.16)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 116, 40, 7.5, 0, 0, TAU);
    ctx.fill();

    // 极轻暖光晕
    const halo = ctx.createRadialGradient(mx, my + 28, 18, mx, my + 28, 126);
    halo.addColorStop(
      0,
      happy
        ? 'rgba(255,210,63,0.3)'
        : near > 0.05
          ? `rgba(190,240,120,${(0.18 + near * 0.08).toFixed(3)})`
          : 'rgba(190,240,120,0.16)',
    );
    halo.addColorStop(0.55, 'rgba(190,240,120,0.06)');
    halo.addColorStop(1, 'rgba(190,240,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my + 28, 126, 0, TAU);
    ctx.fill();

    // 小奶油卷（身体后面）
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = BUDDY_OUTLINE;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(mx - 1, topY + 5);
    ctx.quadraticCurveTo(mx + 3, topY - 7, mx + 11, topY - 13);
    ctx.quadraticCurveTo(mx + 17, topY - 16, mx + 15, topY - 8);
    ctx.stroke();
    ctx.strokeStyle = '#fff0c2';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mx - 1, topY + 4);
    ctx.quadraticCurveTo(mx + 3, topY - 6, mx + 11, topY - 12);
    ctx.quadraticCurveTo(mx + 15, topY - 14, mx + 14, topY - 8);
    ctx.stroke();
    ctx.restore();

    // 两只小圆耳（在身体后面，露在眼睛上方两侧）
    for (const side of SIDES) {
      const ex = mx + side * 32;
      ctx.fillStyle = BUDDY_OUTLINE;
      ctx.beginPath();
      ctx.arc(ex, earY, 17.8, 0, TAU);
      ctx.fill();
      const ear = ctx.createRadialGradient(ex - 4, earY - 5, 2, ex, earY, 16);
      ear.addColorStop(0, '#f4ffd9');
      ear.addColorStop(0.55, '#c3f07a');
      ear.addColorStop(1, '#8fd34f');
      ctx.fillStyle = ear;
      ctx.beginPath();
      ctx.arc(ex, earY, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,150,170,0.62)';
      ctx.beginPath();
      ctx.ellipse(ex, earY + 1.5, 7, 7.8, side * 0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(ex - 3.5, earY - 6.5, 4.4, 2.2, -0.6, 0, TAU);
      ctx.fill();
    }

    // 小短手（身体两侧，在身体后面）
    for (const side of SIDES) {
      const sx = mx + side * 30;
      const sy = my + 41 + upperBob * 0.6;
      const hx = mx + side * 59;
      const hy = handY + 1;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = BUDDY_OUTLINE;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx + side * 54, hy);
      ctx.stroke();
      ctx.strokeStyle = '#b8e878';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx + side * 54, hy);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = BUDDY_OUTLINE;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 12.5, 10, side * 0.35, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e6ffc0';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 9.6, 7.2, side * 0.35, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,186,172,0.45)';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 1.5, 6.2, 3.4, side * 0.35, 0, TAU);
      ctx.fill();
    }

    // 小脚（身体下沿露出）
    for (const side of SIDES) {
      const fx = mx + side * 23;
      const fy = my + 103;
      ctx.fillStyle = BUDDY_OUTLINE;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 16, 10, side * 0.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c9ef86';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 13.4, 7.8, side * 0.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,180,170,0.5)';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 1.4, 9, 4.4, side * 0.1, 0, TAU);
      ctx.fill();
    }

    // 圆润坐姿团子身体：青苹果 / 春绿果冻麻薯渐变
    traceBuddyBody(ctx, mx, my, topY, bottomY);
    const body = ctx.createRadialGradient(mx - 15, topY + 22, 5, mx + 2, my + 34, 112);
    body.addColorStop(0, '#f0ffd4');
    body.addColorStop(0.32, '#c3f07a');
    body.addColorStop(0.66, '#8fd34f');
    body.addColorStop(0.88, '#74bd3c');
    body.addColorStop(1, '#5ea330');
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    traceBuddyBody(ctx, mx, my, topY, bottomY);
    ctx.clip();
    const bottomShade = ctx.createLinearGradient(0, my + 8, 0, bottomY);
    bottomShade.addColorStop(0, 'rgba(58,110,30,0)');
    bottomShade.addColorStop(1, 'rgba(44,92,26,0.34)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(mx - 70, my + 8, 140, bottomY - my);
    // 奶油色肚皮
    ctx.fillStyle = 'rgba(255,240,194,0.92)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 72, 27, 25, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(91,52,31,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const soft = ctx.createRadialGradient(mx - 17, my - 10, 3, mx - 10, my + 2, 70);
    soft.addColorStop(0, 'rgba(255,255,255,0.62)');
    soft.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.ellipse(mx - 15, my - 2, 40, 30, -0.35, 0, TAU);
    ctx.fill();
    ctx.restore();

    traceBuddyBody(ctx, mx, my, topY, bottomY);
    ctx.strokeStyle = BUDDY_OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 腮红（嘴两侧）
    for (const side of SIDES) {
      const bx = mx + side * 48;
      const by = my + 5 + upperBob * 0.25;
      const blushAlpha = happy ? 0.5 : sad ? 0.24 : 0.38;
      ctx.fillStyle = `rgba(255,138,156,${(blushAlpha * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(bx, by, 14.5, 9.2, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(255,120,144,${(blushAlpha * 0.62).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(bx, by, 9.4, 5.8, 0, 0, TAU);
      ctx.fill();
    }

    // 嘴巴：视觉中心严格对齐 (mx, my)
    let mouthRx = 37;
    let mouthRy = 19.5 + Math.sin(time * 2.1) * 0.7;
    if (happy) {
      mouthRx = 38;
      mouthRy = 21 + 5 * Math.cos(state.mouthEat * Math.PI * 6);
    } else if (sad) {
      mouthRx = 31;
      mouthRy = 9;
    } else if (near > 0.01) {
      mouthRx = 37 + near * 2.5;
      mouthRy = (19.5 + Math.sin(time * 2.1) * 0.7) * (1 + near * 0.36) + near * 1.2;
    }
    mouthRy = Math.max(8, mouthRy);

    ctx.fillStyle = 'rgba(96,42,40,0.15)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 1.5, mouthRx + 3, mouthRy + 3, 0, 0, TAU);
    ctx.fill();

    const mouthGrad = ctx.createLinearGradient(0, my - mouthRy, 0, my + mouthRy);
    mouthGrad.addColorStop(0, '#42141e');
    mouthGrad.addColorStop(0.55, '#752a2e');
    mouthGrad.addColorStop(1, '#a54745');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.clip();
    const throat = ctx.createRadialGradient(mx, my + mouthRy * 0.3, 2, mx, my + mouthRy * 0.15, mouthRx * 1.05);
    throat.addColorStop(0, 'rgba(255,140,150,0.16)');
    throat.addColorStop(1, 'rgba(26,6,12,0.34)');
    ctx.fillStyle = throat;
    ctx.fillRect(mx - mouthRx, my - mouthRy, mouthRx * 2, mouthRy * 2);
    if (mouthRy > 11) {
      const tongueY = my + mouthRy * 0.48;
      ctx.fillStyle = '#ff9cab';
      ctx.beginPath();
      ctx.ellipse(mx, tongueY, mouthRx * 0.54, mouthRy * 0.4, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,70,90,0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, tongueY - mouthRy * 0.2);
      ctx.lineTo(mx, tongueY + mouthRy * 0.14);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.beginPath();
      ctx.ellipse(mx - mouthRx * 0.2, tongueY - mouthRy * 0.14, mouthRx * 0.15, Math.max(2, mouthRy * 0.07), -0.3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 两颗小尖牙（上沿两侧，失败时收起）
    if (!sad) {
      const toothH = clamp(mouthRy * 0.32, 4.5, 7.5);
      const toothW = 7.2;
      const edgeFactor = 0.8;
      const edgeY = my - mouthRy * Math.sqrt(1 - edgeFactor * edgeFactor);
      ctx.fillStyle = '#fffaf0';
      ctx.strokeStyle = 'rgba(120,58,52,0.42)';
      ctx.lineWidth = 1.1;
      for (const side of SIDES) {
        const tx = mx + side * mouthRx * edgeFactor;
        roundRectPath(ctx, tx - toothW / 2, edgeY - 0.5, toothW, toothH, toothH * 0.45);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.strokeStyle = BUDDY_OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx, mouthRy, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(mx, my, mouthRx * 0.86, mouthRy * 0.86, 0, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();

    // 两只大白眼：在嘴巴上方并排
    const blinkCycle = time % 3.6;
    const blink = blinkCycle < 0.11;
    const lookDx = near > 0.04 ? clamp(candyDx / 150, -1, 1) : Math.sin(time * 0.8) * 0.18;
    const lookDy = near > 0.04 ? clamp(candyDy / 150, -1, 1) : Math.sin(time * 0.6) * 0.08;
    const eyeScale = sad ? 0.96 : near > 0.02 ? 1 + near * 0.05 : 1;
    const erx = 15.5 * eyeScale;
    const ery = 16.3 * eyeScale;
    ctx.lineCap = 'round';

    if (happy) {
      ctx.strokeStyle = BUDDY_OUTLINE;
      ctx.lineWidth = 3.8;
      for (const side of SIDES) {
        const ex = mx + side * 21.5;
        ctx.beginPath();
        ctx.moveTo(ex - 10.5, eyeY + 4);
        ctx.quadraticCurveTo(ex, eyeY - 11, ex + 10.5, eyeY + 4);
        ctx.stroke();
      }
    } else {
      for (const side of SIDES) {
        const ex = mx + side * 21.5;
        if (sad) {
          ctx.fillStyle = '#fffaf0';
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = BUDDY_LINE;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.fillStyle = '#341714';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6, eyeY + 4.2, 5.3, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6 - 1.8, eyeY + 2.5, 1.8, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.arc(ex + lookDx * 1.6 + 1.6, eyeY + 5.6, 0.9, 0, TAU);
          ctx.fill();
          // 上眼睑下垂
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.clip();
          const lidY = eyeY - 2.6;
          ctx.fillStyle = '#c9ef86';
          ctx.beginPath();
          ctx.moveTo(ex - 20, eyeY - 24);
          ctx.lineTo(ex + 20, eyeY - 24);
          ctx.lineTo(ex + 20, lidY + side * 2.4);
          ctx.lineTo(ex - 20, lidY - side * 2.4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(ex - 12, lidY - side * 2.4 * 0.6);
          ctx.lineTo(ex + 12, lidY + side * 2.4 * 0.6);
          ctx.stroke();
          // 八字眉
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ex - side * 8, eyeY - 22);
          ctx.quadraticCurveTo(ex, eyeY - 24, ex + side * 10, eyeY - 18);
          ctx.stroke();
        } else if (blink) {
          ctx.strokeStyle = BUDDY_OUTLINE;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ex - 10, eyeY + 1);
          ctx.quadraticCurveTo(ex, eyeY + 5.5, ex + 10, eyeY + 1);
          ctx.stroke();
        } else {
          const white = ctx.createRadialGradient(ex - 4, eyeY - 5, 1, ex, eyeY, ery * 1.15);
          white.addColorStop(0, '#ffffff');
          white.addColorStop(0.7, '#fffaf0');
          white.addColorStop(1, '#f4ffd8');
          ctx.fillStyle = white;
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx, ery, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = BUDDY_LINE;
          ctx.lineWidth = 1.8;
          ctx.stroke();

          const px = ex + lookDx * 4.2;
          const py = eyeY + lookDy * 3.6;
          const pr = 5.8 + near * 0.4;
          ctx.fillStyle = '#341714';
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath();
          ctx.arc(px - 2.1, py - 2.3, 2.1, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.arc(px + 1.9, py + 1.8, 1.05, 0, TAU);
          ctx.fill();

          ctx.strokeStyle = 'rgba(91,52,31,0.3)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, erx + 2.6, ery + 2.6, 0, Math.PI * 1.16, Math.PI * 1.84);
          ctx.stroke();
        }
      }
      if (sad) {
        const tearX = mx + 36;
        const tearY = eyeY + 15 + Math.sin(time * 2.4) * 1.2;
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
      }
    }

    // 开心时的小星星
    if (happy) {
      const a = 0.5 + 0.5 * Math.sin(time * 6);
      drawSparkle(ctx, mx - 70, my - 46 + upperBob, 5.5 + a * 2, 'rgba(255,255,255,0.95)');
      drawSparkle(ctx, mx + 72, my - 30 + upperBob, 4.5 + a * 2, 'rgba(255,240,160,0.95)');
    }

    ctx.restore();
  }

  private drawCandy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const sad = state.levelStatus === 'failed';
    ctx.save();
    ctx.translate(state.candyX, state.candyY);
    ctx.rotate(state.candyRot);

    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
    glow.addColorStop(0, 'rgba(255,93,115,0.3)');
    glow.addColorStop(1, 'rgba(255,93,115,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(120,50,30,0.26)';
    ctx.beginPath();
    ctx.arc(0, 5, 27, 0, TAU);
    ctx.fill();

    // 亮面草莓 / 樱桃红软糖
    const body = ctx.createRadialGradient(-9, -10, 3, 0, 0, 31);
    body.addColorStop(0, '#fff1f0');
    body.addColorStop(0.42, '#ff8a9a');
    body.addColorStop(0.78, '#f23d5e');
    body.addColorStop(1, '#c41f45');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = COCOA;
    ctx.lineWidth = 3.4;
    ctx.stroke();

    // 软糖果酱内层
    ctx.fillStyle = 'rgba(170,30,60,0.22)';
    ctx.beginPath();
    ctx.ellipse(8, 11, 15, 11, 0.4, 0, TAU);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-9, -10, 9, 5.5, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-15, -1, 2.2, 0, TAU);
    ctx.fill();

    // 糖粒
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (const [sx, sy, sr] of CANDY_DOTS) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }

    // 小脸
    ctx.fillStyle = '#5b2418';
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

    ctx.strokeStyle = '#5b2418';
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

    ctx.fillStyle = 'rgba(255,160,180,0.55)';
    ctx.beginPath();
    ctx.ellipse(-14, 6, 3.5, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(14, 6, 3.5, 2.6, 0, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /** 魔法手已武装 / 抓取中：糖果外圈暖金虚线提示环 */
  private drawHandHint(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (!state.candyVisible) return;
    if (!state.handArmed && !state.handGrabbing) return;
    const x = state.candyX;
    const y = state.candyY;
    const r = state.handGrabbing ? 40 : 48 + Math.sin(state.time * 5) * 3;
    ctx.save();
    ctx.strokeStyle = state.handGrabbing
      ? 'rgba(255,170,40,0.96)'
      : 'rgba(255,196,64,0.94)';
    ctx.lineWidth = state.handGrabbing ? 4.5 : 3.6;
    ctx.setLineDash([11, 8]);
    ctx.lineDashOffset = -state.time * 34;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    for (let i = 0; i < 4; i++) {
      const a = state.time * 1.6 + (i * TAU) / 4;
      drawSparkle(
        ctx,
        x + Math.cos(a) * (r + 8),
        y + Math.sin(a) * (r + 8),
        4,
        'rgba(255,240,170,0.95)',
      );
    }
    ctx.restore();
  }

  /** 时间冻结：克制的冰蓝霜雾边角 + 固定数量雪花/冰晶 + 糖果淡蓝霜环（轻量、不遮玩法） */
  private drawFreeze(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;
    ctx.save();
    // 边缘冰蓝渐晕
    const vig = ctx.createRadialGradient(360, 640, 300, 360, 640, 820);
    vig.addColorStop(0, 'rgba(160,220,255,0)');
    vig.addColorStop(0.72, 'rgba(160,220,255,0.1)');
    vig.addColorStop(1, 'rgba(150,215,255,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    const top = ctx.createLinearGradient(0, 0, 0, 130);
    top.addColorStop(0, 'rgba(190,235,255,0.42)');
    top.addColorStop(1, 'rgba(190,235,255,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, STAGE_WIDTH, 130);
    const bot = ctx.createLinearGradient(0, STAGE_HEIGHT - 150, 0, STAGE_HEIGHT);
    bot.addColorStop(0, 'rgba(190,235,255,0)');
    bot.addColorStop(1, 'rgba(190,235,255,0.36)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, STAGE_HEIGHT - 150, STAGE_WIDTH, 150);

    // 固定 22 片雪花（位置由下标/时间解析计算，不分配数组）
    const span = STAGE_HEIGHT - 120;
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const seed = i * 137.508;
      const x = (((seed * 2.31 + Math.sin(time * 0.4 + i) * 18) % STAGE_WIDTH) + STAGE_WIDTH) % STAGE_WIDTH;
      const baseY = (seed * 5.17) % span;
      const y = 60 + (((baseY + time * (18 + (i % 5) * 5)) % span) + span) % span;
      const size = 4 + (i % 4) * 1.6;
      const alpha = 0.35 + (i % 3) * 0.14;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      const rot = time * 0.35 + i;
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

    // 糖果周围淡蓝霜环
    if (state.candyVisible) {
      const cx = state.candyX;
      const cy = state.candyY;
      const pulse = 1 + 0.06 * Math.sin(time * 5);
      ctx.strokeStyle = 'rgba(170,228,255,0.88)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 44 * pulse, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = time * 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 50 * pulse, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = 'rgba(190,235,255,0.92)';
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
      ctx.strokeStyle = 'rgba(91,52,31,0.92)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = '#ffe36e';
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
      ctx.globalAlpha = alpha * 0.3;
      ctx.strokeStyle = '#c98342';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = '#fff6e0';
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
      ctx.fillStyle = '#ff5d73';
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
      ctx.fillStyle = 'rgba(255,248,228,0.97)';
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 20);
      ctx.stroke();
      ctx.fillStyle = '#4a2b16';
      ctx.font = `800 30px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -20, w - 48);
      ctx.fillStyle = '#9a5a2a';
      ctx.font = `600 18px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 24, w - 52);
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
      glow.addColorStop(0, 'rgba(255,210,63,0.34)');
      glow.addColorStop(1, 'rgba(255,210,63,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-280, -260, 560, 520);
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 30);
      const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      bg.addColorStop(0, '#fffaf0');
      bg.addColorStop(1, '#ffe7b0');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,176,46,0.85)';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 24);
      ctx.stroke();
      ctx.fillStyle = '#4a2b16';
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
          ctx.fillStyle = 'rgba(120,72,36,0.1)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,72,36,0.4)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#9a5a2a';
      ctx.font = `700 18px ${FONT_STACK}`;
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
      bg.addColorStop(0, '#fff6f0');
      bg.addColorStop(1, '#ffd9d0');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = COCOA;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232,69,60,0.75)';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 22);
      ctx.stroke();
      ctx.fillStyle = '#8c2230';
      ctx.font = `800 42px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -32);
      ctx.fillStyle = '#a3483a';
      ctx.font = `700 17px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 38);
      ctx.restore();
    }

    ctx.restore();
  }
}
