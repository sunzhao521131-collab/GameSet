/**
 * 牵绳取糖 · 程序化 Canvas2D 舞台绘制（牛皮纸手工拼贴 + 粗深棕手绘描边卡通风原创主题）
 *
 * 静态牛皮纸拼贴背景 / 撕边纸片 / 瓦楞纸条 / 胶带 / 地面托板缓存到离屏画布，只在 resize 时重画；
 * 每帧只画动态内容（糖星、麻绳、团仔、红橙旋涡硬糖、机关、道具特效、粒子、横幅）。
 * 全部程序化绘制，无外部图片/字体。
 */
import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH, type HintGuideStep, type LevelDef, type MoveDef } from './levels';
import { REPLICA_TUTORIALS, type ReplicaTutorial } from './tutorials';

export type Phase = 'ready' | 'intro' | 'playing' | 'winOverlay' | 'failOverlay' | 'ended';
export type LevelStatus = 'playing' | 'won' | 'failed';
export type FlashKind = 'none' | 'fail' | 'win';

export interface RopeRuntime {
  /** 复刻滑轨绳钩会让锚点随钩移动，因此 ax/ay 可变 */
  ax: number;
  ay: number;
  readonly l0: number;
  readonly maxLen: number;
  readonly colorIndex: number;
  /** 创建瞬间按初始几何确定的固定红色程度（0=棕，1=全红），之后不再随拉伸变化 */
  readonly tautRedness: number;
  cut: boolean;
  cutX: number;
  cutY: number;
  cutCandyX: number;
  cutCandyY: number;
  /** 初始绳蜘蛛（2-12 / 2-15） */
  readonly spider: boolean;
  spiderActive: boolean;
  spiderTravel: number;
  spiderX: number;
  spiderY: number;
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
  readonly spin: { readonly cx: number; readonly cy: number; readonly r: number; readonly omega: number; readonly phase: number } | null;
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
  /** 易破泡泡：碰到即破、不接糖果 */
  readonly fragile: boolean;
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

/** 复刻：自动绳 / 蜘蛛触发圈运行时 */
export interface AutoRopeRuntime {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly kind: 'rope' | 'spider';
  triggered: boolean;
  /** 触发后生成的绳子在 ropes 中的下标；-1 = 尚未生成 */
  ropeIndex: number;
  /** spider：蛛丝是否仍有效（绳子被切后作废） */
  spiderActive: boolean;
  /** spider：沿绳从锚点爬行的弧长（逻辑 px） */
  spiderTravel: number;
  spiderX: number;
  spiderY: number;
}

/** 复刻：鼓风气垫运行时 */
export interface CushionRuntime {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  cooldown: number;
  /** 剩余吹气时间（秒），>0 表示正在吹气 */
  blow: number;
  /** 已成功点按次数（提示引导用） */
  taps: number;
}

/** 复刻：滑轨与可拖动绳钩运行时 */
export interface RailRuntime {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  hookX: number;
  hookY: number;
  readonly rope: boolean;
  /** rope=true 时对应 ropes 下标，否则 -1 */
  ropeIndex: number;
  dragging: boolean;
}

/** 复刻：周期性电火花运行时 */
export interface SparkRuntime {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly period: number;
  readonly phase: number;
  readonly duty: number;
  active: boolean;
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
  /** 纵向滚动关卡的镜头 Y 偏移（舞台像素，0=显示世界顶部） */
  cameraY: number;
  /** 横向滚动关卡的镜头 X 偏移（舞台像素，0=显示世界左侧） */
  cameraX: number;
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
  autoRopes: readonly AutoRopeRuntime[];
  cushions: readonly CushionRuntime[];
  rails: readonly RailRuntime[];
  sparks: readonly SparkRuntime[];
  superpowerActive: boolean;
  superpowerX: number;
  superpowerY: number;
  freezeLeft: number;
  handArmed: boolean;
  handGrabbing: boolean;
  hintLeft: number;
  hintElapsed: number;
  hintStep: HintGuideStep | null;
  hintStepIndex: number;
  hintStepTotal: number;
  /** 自动通关演示进行中（复用提示手绘制并叠加演示标识） */
  demoActive: boolean;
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
interface RopePalette {
  readonly outline: string;
  readonly base: string;
  readonly dark: string;
  readonly light: string;
  readonly ridge: string;
}
const ROPE_COLORS: readonly RopePalette[] = [
  { outline: '#33200f', base: '#6b4930', dark: '#4a3120', light: '#b08a63', ridge: '#f3e0b8' },
  { outline: '#33200f', base: '#755132', dark: '#523622', light: '#c09a70', ridge: '#f3e0b8' },
];
/** 拉紧发红配色（亮红绳体 + 深红描边/暗部 + 橙红高光） */
const ROPE_TAUT: RopePalette = {
  outline: '#5a120b',
  base: '#dc2f22',
  dark: '#9c1a12',
  light: '#ff8358',
  ridge: '#ffc09c',
};
const ROPE_RED_STEPS = 16;
const ROPE_BLEND_TABLES: readonly (readonly RopePalette[])[] = ROPE_COLORS.map((brown) => {
  const table: RopePalette[] = [];
  const keys = ['outline', 'base', 'dark', 'light', 'ridge'] as const;
  const brownRgb = keys.map((k) => parseHexColor(brown[k]));
  const tautRgb = keys.map((k) => parseHexColor(ROPE_TAUT[k]));
  for (let step = 0; step < ROPE_RED_STEPS; step++) {
    const t = step / (ROPE_RED_STEPS - 1);
    const mixed = keys.map((_k, i) => mixRgbHex(brownRgb[i], tautRgb[i], t));
    table.push({ outline: mixed[0], base: mixed[1], dark: mixed[2], light: mixed[3], ridge: mixed[4] });
  }
  return table;
});

function parseHexColor(hex: string): readonly [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function mixRgbHex(a: readonly [number, number, number], b: readonly [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}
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
const WIND_WISP_COLORS = ['#1e7494', '#2d9cc0', '#35b5a6'] as const;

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
const WIND_SWIRL_COLORS = ['#1e7494', '#2d9cc0', '#35b5a6'] as const;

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

/** 按视口尺寸算 9:16 舞台的等比 contain 布局（桌面竖屏框、手机竖屏、手机横屏各自留白） */
export function computeLayout(width: number, height: number): StageLayout {
  const landscape = width >= height;
  let topInset: number;
  let bottomInset: number;
  let sideInset: number;
  if (!landscape) {
    // 竖屏 / 4:5 框：底部预留道具栏纸板留白区，三枚道具横排在舞台下方，不遮挡玩法区
    // （与 style.css 底部 .cr-props 尺寸对应：4:5 框按钮随框高放大，其它竖屏用紧凑按钮）
    const frameLike = width / height > 0.7;
    const dockH = frameLike ? clamp(height * 0.085, 76, 112) : 76;
    if (width / height > 0.5) {
      // R17 桌面横屏的 4:5 竖屏框：HUD 浮在舞台顶部保留区（逻辑 y<110）
      topInset = 44;
      bottomInset = dockH;
      sideInset = 4;
    } else {
      // 手机竖屏：HUD 下方铺满宽度，底部留给道具栏与拇指
      topInset = 104;
      bottomInset = Math.max(44, dockH);
      sideInset = 4;
    }
  } else if (height < 520) {
    // 手机横屏：顶栏 + HUD 收窄后尽量给舞台留高度，左右留夜空；道具栏横排在舞台左侧留白
    topInset = 96;
    bottomInset = 6;
    sideInset = 12;
  } else {
    // 桌面 / 宽横屏：底部预留道具栏高度，避开道具按钮
    topInset = 44;
    bottomInset = 76;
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

/** 牛皮纸拼贴纸片：手撕边 + 柔和小投影 + 纸纤维纹理 + 轻微亮边/暗边（低对比，无硬框） */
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
  fillTornShadow(ctx, 0, 0, w, h, seed, jag, 2.6, 4.6, 0.17, 5);
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  sheen.addColorStop(0, 'rgba(232,174,106,0.09)');
  sheen.addColorStop(0.5, 'rgba(232,174,106,0.02)');
  sheen.addColorStop(1, 'rgba(62,34,14,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const fiberN = clamp(Math.round((w * h) / 900), 6, 46);
  for (let i = 0; i < fiberN; i++) {
    const fx = (hash01(i * 1.7 + 0.3, seed) - 0.5) * w;
    const fy = (hash01(i * 2.9 + 1.1, seed + 17) - 0.5) * h;
    const fl = 5 + hash01(i * 3.3, seed + 29) * 14;
    const fa = hash01(i * 4.1, seed + 41) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(62,34,14,0.10)' : 'rgba(230,172,104,0.07)';
    ctx.lineWidth = 0.9 + hash01(i, seed + 7) * 0.8;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(230,172,104,0.20)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(62,34,14,0.20)';
  ctx.lineWidth = 0.9;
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

/** 自然平铺的纸板/纸片：手撕边 + 极淡偏移阴影 + 低对比纸纹与细瓦楞暗纹（无深色硬描边） */
function drawCardboardSheet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot: number,
  fill: string,
  seed: number,
  jag = 4,
  flutes: 'none' | 'v' | 'h' = 'none',
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  for (let k = 0; k < 3; k++) {
    const grow = (3 - k) * 3.2;
    ctx.save();
    ctx.translate(3.2 * (1 - k * 0.2), 4.8 * (1 - k * 0.2));
    traceTornRect(ctx, 0, 0, w + grow * 2, h + grow * 2, seed, jag);
    ctx.fillStyle = k === 0 ? 'rgba(88,54,24,0.058)' : k === 1 ? 'rgba(88,54,24,0.05)' : 'rgba(88,54,24,0.038)';
    ctx.fill();
    ctx.restore();
  }
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  sheen.addColorStop(0, 'rgba(232,174,106,0.055)');
  sheen.addColorStop(0.55, 'rgba(232,174,106,0.015)');
  sheen.addColorStop(1, 'rgba(62,34,14,0.06)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (flutes !== 'none') {
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(62,34,14,0.09)';
    ctx.beginPath();
    if (flutes === 'v') {
      for (let x = -w / 2 + 5; x < w / 2; x += 12) {
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
    } else {
      for (let y = -h / 2 + 5; y < h / 2; y += 12) {
        ctx.moveTo(-w / 2, y);
        ctx.lineTo(w / 2, y);
      }
    }
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(230,172,104,0.06)';
    ctx.beginPath();
    if (flutes === 'v') {
      for (let x = -w / 2 + 8; x < w / 2; x += 12) {
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
    } else {
      for (let y = -h / 2 + 8; y < h / 2; y += 12) {
        ctx.moveTo(-w / 2, y);
        ctx.lineTo(w / 2, y);
      }
    }
    ctx.stroke();
  }
  const fiberN = clamp(Math.round((w * h) / 1500), 4, 32);
  for (let i = 0; i < fiberN; i++) {
    const fx = (hash01(i * 1.9 + 0.4, seed) - 0.5) * w;
    const fy = (hash01(i * 2.7 + 1.2, seed + 19) - 0.5) * h;
    const fl = 5 + hash01(i * 3.5, seed + 31) * 13;
    const fa = hash01(i * 4.3, seed + 43) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(62,34,14,0.085)' : 'rgba(230,172,104,0.06)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.restore();
  traceTornRect(ctx, 0, 0, w, h, seed, jag);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(230,172,104,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(62,34,14,0.16)';
  ctx.lineWidth = 0.9;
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

/** 自然纸板地面：与深暖背景同色系的深牛皮折盖 + 柔和细瓦楞纹 + 手绘深棕地面线（y = GROUND_Y，无深棕厚底条） */
function drawGroundBoard(ctx: CanvasRenderingContext2D): void {
  const base = ctx.createLinearGradient(0, GROUND_Y - 20, 0, STAGE_HEIGHT);
  base.addColorStop(0, 'rgba(148,98,52,0)');
  base.addColorStop(0.3, 'rgba(138,90,46,0.46)');
  base.addColorStop(1, 'rgba(128,82,40,0.68)');
  ctx.fillStyle = base;
  ctx.fillRect(0, GROUND_Y - 20, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y + 20);

  // 箱底折盖的柔和两层暖牛皮叠压与低对比细瓦楞纹（不是深色块）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND_Y + 4, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y - 4);
  ctx.clip();
  const fold = ctx.createLinearGradient(0, GROUND_Y + 8, 0, GROUND_Y + 44);
  fold.addColorStop(0, 'rgba(226,168,102,0.07)');
  fold.addColorStop(1, 'rgba(120,74,36,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(0, GROUND_Y + 8, STAGE_WIDTH, 36);
  for (let x = 0, i = 0; x < STAGE_WIDTH; x += 12, i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(222,164,100,0.07)' : 'rgba(62,34,14,0.11)';
    ctx.fillRect(x, GROUND_Y + 4, 5.5, STAGE_HEIGHT - GROUND_Y - 4);
  }
  for (let i = 0; i < 36; i++) {
    const fx = hash01(i * 2.1 + 0.7, 0x91a7) * STAGE_WIDTH;
    const fy = GROUND_Y + 5 + hash01(i * 3.7 + 1.3, 0x91a7 + 5) * (STAGE_HEIGHT - GROUND_Y - 10);
    const fl = 6 + hash01(i * 4.3, 0x91a7 + 11) * 14;
    const fa = hash01(i * 5.1, 0x91a7 + 17) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(62,34,14,0.1)' : 'rgba(222,164,100,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }
  ctx.restore();

  // 折盖接缝：暖牛皮纸边 + 极淡阴影，柔和过渡，不形成底边框
  ctx.save();
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(230,172,104,0.24)';
  ctx.beginPath();
  for (let x = 0; x <= STAGE_WIDTH; x += 16) {
    const y = GROUND_Y + 2 + (hash01(x * 0.21, 0x91b1) - 0.5) * 2.5;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(62,34,14,0.2)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = 0; x <= STAGE_WIDTH; x += 16) {
    const y = GROUND_Y + 5 + (hash01(x * 0.21, 0x91b1) - 0.5) * 2.5;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // 地面线 y=1200：深棕手绘细线 + 稀疏小锯齿，标示尖刺/团仔的地面基准
  ctx.save();
  ctx.strokeStyle = 'rgba(58,34,16,0.82)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let x = 0; x <= STAGE_WIDTH; x += 12) {
    const y = GROUND_Y + (hash01(x * 0.13, 0x91a7) - 0.5) * 3;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(74,44,23,0.28)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let x = 14; x < STAGE_WIDTH - 10; x += 34) {
    ctx.moveTo(x, GROUND_Y + 3);
    ctx.lineTo(x + 5, GROUND_Y + 7);
    ctx.lineTo(x + 10, GROUND_Y + 3);
  }
  ctx.stroke();
  ctx.restore();

  // 两侧纸面小涂鸦星星（低对比，远离核心玩法）
  drawDoodleStar(ctx, 56, 1126, 14, -0.2, 0.15);
  drawDoodleStar(ctx, STAGE_WIDTH - 56, 1126, 14, 0.25, 0.15);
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

/** 整幅自然平铺的纸箱/牛皮纸拼贴：暖牛皮三档块面错落叠压，局部伸出的撕边瓦楞翻盖，无围绕玩法区的边框 */
function drawCardboardTiling(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sy: number,
  sh: number,
): void {
  // 三档深暖焦糖/深牛皮色（色相 31~32°、饱和度 0.46~0.53、R≤199 避开金色检测阈值），相邻档亮度差约 13~14
  const tiers = [
    ['#c59968', '#c79b6c', '#c89c6b'],
    ['#b78b5b', '#b98d5e', '#b98b5d'],
    ['#aa7e50', '#ab8052', '#a87c4e'],
  ] as const;

  // 1) 大块牛皮纸板：宽大错落，慷慨重叠并伸出画布，相邻板面分档保证柔和但可辨的明暗差
  const cellW = clamp(w / 3.6, 140, 260);
  const cellH = clamp(h / 3.2, 155, 230);
  const cols = Math.max(2, Math.ceil(w / cellW) + 1);
  const rows = Math.max(2, Math.ceil(h / cellH) + 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = (r * cols + c) * 37 + 0x6101;
      const cx = (c + 0.5) * cellW + (hash01(seed, 1.3) - 0.5) * cellW * 0.58;
      const cy = (r + 0.5) * cellH + (hash01(seed, 2.7) - 0.5) * cellH * 0.58;
      const pw = cellW * (1.12 + hash01(seed, 3.1) * 0.42);
      const ph = cellH * (1.1 + hash01(seed, 4.9) * 0.42);
      const rot = (hash01(seed, 5.7) - 0.5) * 0.14;
      const tier = (r * 2 + c + 1) % 3;
      const group = tiers[tier];
      const color = group[Math.floor(hash01(seed, 6.3) * group.length)];
      const pick = hash01(seed, 7.1);
      const flutes: 'none' | 'v' | 'h' = pick < 0.4 ? 'v' : pick < 0.7 ? 'h' : 'none';
      drawCardboardSheet(ctx, cx, cy, pw, ph, rot, color, seed, 4 + hash01(seed, 8.9) * 3.5, flutes);
    }
  }

  // 2) 中等叠压纸片：压在大板接缝上，320px 桌面框内也能一眼读出层叠
  const mediumCount = clamp(Math.round((w * h) / 150000), 8, 15);
  for (let i = 0; i < mediumCount; i++) {
    const seed = 0x6a01 + i * 53;
    const cx = (0.04 + hash01(seed, 1.1) * 0.92) * w;
    const cy = (0.04 + hash01(seed, 2.3) * 0.92) * h;
    const pw = clamp(w * (0.15 + hash01(seed, 3.7) * 0.13), 115, 300);
    const ph = clamp(h * (0.17 + hash01(seed, 4.1) * 0.17), 115, 275);
    const rot = (hash01(seed, 5.3) - 0.5) * 0.24;
    const tier = (i + Math.floor(hash01(seed, 6.7) * 2)) % 3;
    const group = tiers[(tier + 1) % 3];
    const color = group[Math.floor(hash01(seed, 7.9) * group.length)];
    const flutes: 'none' | 'v' | 'h' = hash01(seed, 8.3) < 0.35 ? 'v' : 'none';
    drawCardboardSheet(ctx, cx, cy, pw, ph, rot, color, seed, 3.4 + hash01(seed, 9.7) * 3, flutes);
  }

  // 3) 局部伸入的瓦楞纸板翻盖边（非连续、不对称，露出细楞纹与撕边）
  const flaps: readonly (readonly [number, number, number, number, number, string, number, 'v' | 'h'])[] = [
    [-w * 0.02, h * 0.15, w * 0.33, h * 0.12, -0.11, '#aa7e50', 0x6b01, 'v'],
    [w * 0.03, h * 0.88, w * 0.27, h * 0.09, 0.1, '#b78b5b', 0x6b03, 'h'],
    [w * 1.01, h * 0.73, w * 0.29, h * 0.13, -0.09, '#b78b5b', 0x6b05, 'v'],
  ];
  for (const [cx, cy, pw, ph, rot, fill, seed, flutes] of flaps) {
    drawCardboardSheet(ctx, cx, cy, pw, ph, rot, fill, seed, 4.2, flutes);
  }

  // 4) 少量斜搭的狭长纸片/角贴，打破块面规律感
  const strips: readonly (readonly [number, number, number, number, number, string, number])[] = [
    [-w * 0.04, h * 0.09, w * 0.4, h * 0.045, -0.17, '#b78b5b', 0x6301],
    [w * 1.02, h * 0.71, w * 0.44, h * 0.05, 0.13, '#aa7e50', 0x6303],
    [w * 0.14, h * 1.01, w * 0.48, h * 0.04, 0.09, '#b78b5b', 0x6305],
  ];
  for (const [cx, cy, pw, ph, rot, fill, seed] of strips) {
    drawCardboardSheet(ctx, cx, cy, pw, ph, rot, fill, seed, 2.5, ph > pw ? 'v' : 'h');
  }

  // 5) 角落几片稍亮的小纸片（低对比，不压中央玩法区）
  const cornerScraps: readonly (readonly [number, number, number, number, number, string, number])[] = [
    [w * 0.06, sy * 0.16, clamp(w * 0.28, 62, 130), clamp(sy * 0.44, 32, 70), -0.04, '#d9b88e', 0x6411],
    [w * 0.95, sy * 0.24, clamp(w * 0.22, 54, 110), clamp(sy * 0.36, 28, 60), 0.05, '#aa7e50', 0x6413],
    [w * 0.08, sy + sh + 6, clamp(w * 0.26, 56, 120), clamp((h - sy - sh) * 0.8, 22, 50), 0.04, '#b78b5b', 0x6415],
  ];
  for (const [cx, cy, pw, ph, rot, fill, seed] of cornerScraps) {
    if (ph > 24) drawPaperScrap(ctx, cx, cy, pw, ph, rot, fill, seed, 4);
  }
}

/** 边缘/留白处的纸艺生活细节：胶带、订书钉、标签、邮票、圆形印章、水渍折痕与铅笔涂鸦（避开中央玩法区） */
function drawCardboardCollageDetails(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sx: number,
  sy: number,
  sh: number,
  scale: number,
): void {
  const px = (wx: number): number => sx + wx * scale;
  const py = (wy: number): number => sy + wy * scale;
  const s = scale;

  // 顶部 HUD 留白带：与舞台同材质的轻拼贴，保证 HUD 深棕数值牌可读
  if (sy > 58) {
    drawTape(ctx, w * 0.14, sy * 0.22, clamp(w * 0.13, 28, 52), clamp(sy * 0.12, 9, 15), -0.5);
    drawBoxLabel(ctx, w * 0.83, sy * 0.34, clamp(w * 0.16, 36, 62), clamp(sy * 0.2, 15, 24), 0.04, 0, 0x6501);
    drawBoxStaple(ctx, w * 0.38, sy * 0.24, 0.08, 0.72);
    drawDoodleHeart(ctx, w * 0.52, sy * 0.28, 9, -0.12, 0.11);
    drawDoodleWave(ctx, w * 0.46, sy * 0.78, w * 0.67, sy * 0.74, 4, 0.1);
    drawDoodleDots(ctx, w * 0.9, sy * 0.72, 4, 6, 0.1);
    drawSoftCrease(ctx, w * 0.03, sy * 0.12, w * 0.2, sy * 0.5, w * 0.29, sy * 0.94, 0.07, 1.3);
    drawBoxWaterStain(ctx, w * 0.72, sy * 0.16, 13, 0x6503, 0.08);
  }

  // 底部留白带（手机横屏几乎无留白，自动跳过）
  const botM = h - (sy + sh);
  if (botM > 24) {
    drawTape(ctx, w * 0.22, h - botM * 0.44, clamp(w * 0.12, 26, 48), clamp(botM * 0.26, 8, 13), 0.45);
    drawBoxStaple(ctx, w * 0.79, h - botM * 0.5, -0.05, 0.68);
    drawDoodleSpiral(ctx, w * 0.56, h - botM * 0.48, 8, 0.3, 0.11);
    drawDoodleDots(ctx, w * 0.4, h - botM * 0.52, 4, 5, 0.1);
    drawCrease(ctx, w * 0.08, h - botM * 0.72, w * 0.92, h - botM * 0.7, 0.06);
  }

  // 舞台上方角落：胶带 / 邮票 / 标签 / 印章 / 淡铅笔涂鸦
  drawTape(ctx, px(54), py(44), 46 * s, 14 * s, -0.48);
  drawBoxPostageStamp(ctx, px(302), py(54), 28 * s, 0.07);
  drawBoxLabel(ctx, px(610), py(56), 78 * s, 30 * s, -0.04, 0, 0x6511);
  drawBoxStamp(ctx, px(110), py(62), 16 * s, -0.1, 0, 0.32, 'brown');
  drawBoxStaple(ctx, px(186), py(38), 0.09, 0.8 * s);
  drawDoodleStar(ctx, px(456), py(46), 11 * s, 0.18, 0.16);
  drawDoodleSpiral(ctx, px(664), py(148), 11 * s, 0.25, 0.17);

  // 左侧留白与边缘小涂鸦
  drawDoodleRuler(ctx, px(34), py(220), px(34), py(346), 0.16);
  drawKraftTape(ctx, px(36), py(458), 42 * s, 15 * s, 0.06, 0x6513);
  drawDoodleRopeLoop(ctx, px(40), py(610), 15 * s, 0.22, 0.18);
  drawDoodleCandyWrapper(ctx, px(38), py(768), 15 * s, -0.16, 0.18);
  drawBoxStamp(ctx, px(38), py(900), 15 * s, 0.08, 2, 0.3, 'blue');
  drawBoxStaple(ctx, px(52), py(1034), -0.05, 0.78 * s);
  drawBoxWaterStain(ctx, px(26), py(1080), 22 * s, 0x6515, 0.09);
  drawSoftCrease(ctx, px(12), py(140), px(28), py(320), px(46), py(490), 0.08, 1.3);

  // 右侧留白与边缘小涂鸦
  drawTape(ctx, px(684), py(258), 44 * s, 14 * s, -0.08);
  drawDoodleLollipop(ctx, px(680), py(408), 15 * s, -0.1, 0.18);
  drawDoodleSwirlCandy(ctx, px(680), py(552), 15 * s, 0.1, 0.18);
  drawBoxStamp(ctx, px(680), py(706), 16 * s, -0.08, 1, 0.3, 'brown');
  drawDoodleRuler(ctx, px(656), py(858), px(656), py(974), 0.15);
  drawBoxStaple(ctx, px(658), py(1040), 0.05, 0.78 * s);
  drawSoftCrease(ctx, px(708), py(420), px(692), py(640), px(678), py(860), 0.08, 1.3);

  // 底部角落（地面之上）：小标签、波浪与箭头，保持低对比
  drawTape(ctx, px(88), py(1150), 44 * s, 13 * s, 0.42);
  drawDoodleWave(ctx, px(150), py(1148), px(268), py(1150), 5, 0.14);
  drawBoxStamp(ctx, px(318), py(1148), 13 * s, 0.1, 3, 0.3, 'brown');
  drawBoxLabel(ctx, px(568), py(1146), 68 * s, 22 * s, -0.02, 2, 0x6517);
  drawDoodleArrow(ctx, px(616), py(1084), px(660), py(1106), 0.13);
  drawStitchLine(ctx, px(18), py(220), px(18), py(360), 9, 8, 0.09, 1.4);
  drawStitchLine(ctx, px(702), py(920), px(702), py(1050), 9, 8, 0.09, 1.4);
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
  private hintPx = 0;
  private hintPy = 0;
  private hintTx = 1;
  private hintTy = 0;
  private dpr = 1;
  private bgKey = '';
  private bgChapter = 0;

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
    this.paintBackground(this.bgChapter || 1);
    return this.layout;
  }

  draw(state: DrawState): void {
    const ctx = this.c2d;
    const layout = this.layout;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const chapter = state.level.chapter === 2 ? 2 : 1;
    if (this.bgChapter !== chapter) {
      this.bgChapter = chapter;
      this.bgKey = '';
      this.paintBackground(chapter);
    }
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

    const worldHeight = state.level.worldHeight ?? STAGE_HEIGHT;
    const worldWidth = state.level.worldWidth ?? STAGE_WIDTH;
    const camY = clamp(state.cameraY, 0, Math.max(0, worldHeight - STAGE_HEIGHT));
    const camX = clamp(state.cameraX, 0, Math.max(0, worldWidth - STAGE_WIDTH));
    ctx.save();
    ctx.translate(-camX, -camY);
    if (chapter === 2) this.drawFabricWorld(ctx, state);
    this.drawTwinkles(ctx, state.time);
    this.drawReplicaTracks(ctx, state);
    this.drawHazards(ctx, state);
    this.drawRemnants(ctx, state);
    this.drawRopes(ctx, state);

    for (const rope of state.ropes) {
      const dx = state.candyX - rope.ax;
      const dy = state.candyY - rope.ay;
      const taut = !rope.cut && Math.hypot(dx, dy) > rope.l0 * 1.02;
      this.drawAnchor(ctx, rope.ax, rope.ay, rope.colorIndex, taut);
    }
    this.drawRailHooks(ctx, state);

    for (const star of state.stars) {
      if (!star.collected) this.drawStar(ctx, star, state.time);
    }

    this.drawBuddy(ctx, state);
    if (state.candyVisible) this.drawCandy(ctx, state);
    this.drawHandHint(ctx, state);
    if (state.candyInBubble && state.candyVisible) this.drawCandyBubble(ctx, state);
    this.drawReplicaDevices(ctx, state);
    this.drawFx(ctx);
    this.drawParticles(ctx, state.particles);
    this.drawFloats(ctx, state.floats);
    this.drawTrail(ctx, state);
    ctx.restore();
    if (state.freezeLeft > 0) this.drawFreeze(ctx, state);
    this.drawReplicaTutorial(ctx, state);
    this.drawHintGuide(ctx, state);
    if (state.demoActive) this.drawDemoBadge(ctx, state);

    if (state.flash > 0 && state.flashKind !== 'none') {
      ctx.fillStyle =
        state.flashKind === 'fail'
          ? `rgba(255,77,94,${(state.flash * 0.22).toFixed(3)})`
          : `rgba(255,214,140,${(state.flash * 0.16).toFixed(3)})`;
      ctx.fillRect(-40, -40, STAGE_WIDTH + 80, STAGE_HEIGHT + 80);
    }

    if (state.banner) this.drawBanner(ctx, state.banner);
    ctx.restore();
  }

  // ---------- 静态背景（缓存） ----------

  /** 布艺盒世界背景：四叶草暗纹、缝线边框与布艺贴袋（随横向/纵向滚动一起移动） */
  private drawFabricWorld(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const worldW = state.level.worldWidth ?? STAGE_WIDTH;
    const worldH = state.level.worldHeight ?? STAGE_HEIGHT;
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, worldW * 0.25, worldH);
    g.addColorStop(0, '#bbd254');
    g.addColorStop(0.5, '#aac647');
    g.addColorStop(1, '#98b63d');
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, worldW + 80, worldH + 80);

    const cols = Math.ceil(worldW / 84) + 2;
    const rows = Math.ceil(worldH / 76) + 2;
    for (let r = -1; r < rows; r++) {
      for (let c = -1; c < cols; c++) {
        const x = c * 84 + (r % 2 === 0 ? 0 : 42) + 18;
        const y = r * 76 + 22;
        const tone = (((r * 7 + c * 13 + state.level.id * 5) % 5) + 5) % 5;
        if (tone > 2) continue;
        ctx.fillStyle = tone === 0 ? 'rgba(112,148,40,0.15)' : 'rgba(238,246,156,0.13)';
        ctx.beginPath();
        const rad = 17 + (tone === 1 ? 5 : 0);
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2) + 0.35;
          const px = x + Math.cos(a) * rad * 0.62;
          const py = y + Math.sin(a) * rad * 0.62;
          ctx.moveTo(px + rad * 0.55, py);
          ctx.arc(px, py, rad * 0.55, 0, TAU);
        }
        ctx.fill();
      }
    }

    ctx.lineJoin = 'round';
    ctx.setLineDash([12, 11]);
    ctx.strokeStyle = 'rgba(247,251,210,0.62)';
    ctx.lineWidth = 3.2;
    roundRectPath(ctx, 26, 26, worldW - 52, worldH - 52, 26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(80,106,30,0.22)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 34, 34, worldW - 68, worldH - 68, 22);
    ctx.stroke();

    ctx.setLineDash([10, 9]);
    ctx.lineWidth = 2.6;
    for (const p of this.fabricPockets(state.level)) {
      ctx.fillStyle = 'rgba(100,134,36,0.10)';
      roundRectPath(ctx, p.x, p.y, p.w, p.h, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(247,251,212,0.55)';
      roundRectPath(ctx, p.x + 9, p.y + 9, p.w - 18, p.h - 18, 12);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private fabricPockets(level: LevelDef): { x: number; y: number; w: number; h: number }[] {
    const worldW = level.worldWidth ?? STAGE_WIDTH;
    const worldH = level.worldHeight ?? STAGE_HEIGHT;
    if (worldW > STAGE_WIDTH) {
      return [
        { x: 176, y: 196, w: 252, h: 216 },
        { x: worldW - 520, y: 196, w: 252, h: 216 },
        { x: 140, y: worldH - 410, w: 226, h: 250 },
      ];
    }
    if (worldH > STAGE_HEIGHT) {
      return [
        { x: 200, y: 176, w: 236, h: 204 },
        { x: 78, y: worldH - 430, w: 222, h: 246 },
        { x: 88, y: 820, w: 218, h: 210 },
      ];
    }
    const s = level.id * 37;
    return [
      { x: 150 + (s % 210), y: 250 + (s % 150), w: 234, h: 212 },
      { x: 60 + ((s * 3) % 110), y: 780 + (s % 120), w: 212, h: 222 },
    ];
  }

  private paintBackground(chapter = 1): void {
    const layout = this.layout;
    const key = `${layout.width}x${layout.height}@${this.dpr}#${chapter}`;
    if (this.bgKey === key) return;
    this.bgKey = key;
    this.bgChapter = chapter;

    const ctx = this.bgCtx;
    const w = layout.width;
    const h = layout.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.bg.width, this.bg.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (chapter === 2) {
      // 布艺盒：黄绿绒布底 + 柔和明暗斑
      const page2 = ctx.createLinearGradient(0, 0, w * 0.35, h);
      page2.addColorStop(0, '#b9d055');
      page2.addColorStop(0.5, '#a7c246');
      page2.addColorStop(1, '#91ae3b');
      ctx.fillStyle = page2;
      ctx.fillRect(0, 0, w, h);
      const rand2 = mulberry32(0x5e0c2b);
      const blots = Math.min(240, Math.round((w * h) / 6200));
      for (let i = 0; i < blots; i++) {
        const x = rand2() * w;
        const y = rand2() * h;
        const r = 8 + rand2() * 42;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(84,116,32,0.05)' : 'rgba(240,250,180,0.055)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
      return;
    }

    // 整页：深暖焦糖牛皮纸箱底 + 大范围柔和明暗斑（无暗角/无深色边框）
    const page = ctx.createLinearGradient(0, 0, w * 0.4, h);
    page.addColorStop(0, '#8a5e35');
    page.addColorStop(0.5, '#7a512d');
    page.addColorStop(1, '#6c4726');
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, w, h);

    let glow = ctx.createRadialGradient(w * 0.2, h * 0.14, 0, w * 0.2, h * 0.14, Math.max(w, h) * 0.6);
    glow.addColorStop(0, 'rgba(232,170,96,0.055)');
    glow.addColorStop(1, 'rgba(232,170,96,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const mx = hash01(i + 1, 17.3) * w;
      const my = hash01(i + 5, 29.7) * h;
      const mr = Math.max(w, h) * (0.18 + hash01(i + 9, 41.1) * 0.16);
      const blot = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      const dark = i % 2 === 0;
      blot.addColorStop(0, dark ? 'rgba(62,34,14,0.07)' : 'rgba(230,170,100,0.045)');
      blot.addColorStop(1, dark ? 'rgba(62,34,14,0)' : 'rgba(230,170,100,0)');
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
          ? `rgba(64,38,16,${(0.06 + rand() * 0.05).toFixed(3)})`
          : `rgba(228,168,100,${(0.045 + rand() * 0.045).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 110; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 6 + rand() * 16;
      const a = rand() * Math.PI;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(62,34,14,0.075)' : 'rgba(228,168,100,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }

    const sx = layout.originX;
    const sy = layout.originY;
    const sh = layout.stageH;

    // 整张 canvas 连续自然平铺的纸箱/牛皮纸拼贴：舞台与四周留白同材质，舞台边界不可见
    drawCardboardTiling(ctx, w, h, sy, sh);

    // 中央玩法区：柔和的暖焦糖亮光（中心略亮于边缘，保留纸板层叠差，不泛灰白）
    const centerGlow = ctx.createRadialGradient(
      w * 0.5,
      sy + sh * 0.5,
      Math.min(w, h) * 0.06,
      w * 0.5,
      sy + sh * 0.5,
      Math.max(w, h) * 0.72,
    );
    centerGlow.addColorStop(0, 'rgba(232,172,104,0.12)');
    centerGlow.addColorStop(0.62, 'rgba(232,172,104,0.045)');
    centerGlow.addColorStop(1, 'rgba(232,172,104,0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);

    // 边缘/留白处的纸艺生活细节（胶带、订书钉、标签、邮票、印章、水渍、铅笔涂鸦）
    drawCardboardCollageDetails(ctx, w, h, sx, sy, sh, layout.scale);

    // 自然纸板地面（GROUND_Y = 1200 玩法基准不变）
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(layout.scale, layout.scale);
    drawGroundBoard(ctx);
    ctx.restore();

    // 最后一层柔和统一光，让地面与整张拼贴自然融合，中心通透
    const unify = ctx.createRadialGradient(
      w * 0.5,
      sy + sh * 0.52,
      0,
      w * 0.5,
      sy + sh * 0.52,
      Math.max(w, h) * 0.7,
    );
    unify.addColorStop(0, 'rgba(226,166,100,0.02)');
    unify.addColorStop(1, 'rgba(226,166,100,0)');
    ctx.fillStyle = unify;
    ctx.fillRect(0, 0, w, h);

    // 整页统一一层极淡深焦糖色，保持纸面温和厚度与金色引导对比
    ctx.fillStyle = 'rgba(62,34,14,0.02)';
    ctx.fillRect(0, 0, w, h);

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

  /** 纸艺气流风区：无框无底，仅宽柔底气流带 + 顺风纸艺飘带（卷曲风头）+ 流动虚线/纸箭头/小旋涡 + 糖尘纸屑 */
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
    // 气流元素收进内缩包络，避免在风区上下裁剪边出现硬切直线
    perpSpan *= 0.86;
    const chord = span * 2;
    const angle = Math.atan2(dy, dx);
    const corner = Math.min(40, Math.min(w, h) * 0.12);

    ctx.save();
    // 不可见的圆角裁剪边界：只约束气流元素，不画任何底色或描边
    roundRectPath(ctx, x1, y1, w, h, corner);
    ctx.clip();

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

  // ---------- 复刻关卡新增机关（轨道 / 触发圈 / 气垫 / 蜘蛛 / 电火花） ----------

  /** 底层：自动绳触发圈、气垫囊体、滑轨胶囊、电火花电极 */
  private drawReplicaTracks(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;

    // 自动绳触发圈（淡蓝灰虚线，脉动）
    for (const ar of state.autoRopes) {
      ctx.save();
      if (!ar.triggered) {
        const pulse = Math.sin(time * 2.6 + ar.x * 0.013 + ar.y * 0.007);
        const rr = ar.r + pulse * 3;
        ctx.fillStyle = 'rgba(122,182,214,0.08)';
        ctx.beginPath();
        ctx.arc(ar.x, ar.y, rr, 0, TAU);
        ctx.fill();
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -time * 18;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(47,134,196,0.55)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ar.x, ar.y, rr, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
        this.drawAnchor(ctx, ar.x, ar.y, 0, false);
      } else {
        ctx.setLineDash([5, 9]);
        ctx.strokeStyle = 'rgba(122,160,184,0.22)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ar.x, ar.y, ar.r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 蓝色鼓风气垫（囊体 + 喷嘴）
    for (const cushion of state.cushions) {
      ctx.save();
      ctx.translate(cushion.x, cushion.y);
      ctx.rotate(cushion.angle);
      ctx.fillStyle = 'rgba(52,28,12,0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 34, 30, 0, 0, TAU);
      ctx.fill();
      // 喷嘴
      ctx.fillStyle = '#3f95cc';
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(22, -16);
      ctx.lineTo(48, -11);
      ctx.lineTo(48, 11);
      ctx.lineTo(22, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9f2ff';
      ctx.beginPath();
      ctx.ellipse(47, 0, 4.5, 10, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // 囊体
      const body = ctx.createRadialGradient(-9, -11, 3, 0, 0, 36);
      body.addColorStop(0, '#e3f6ff');
      body.addColorStop(0.5, '#63bdea');
      body.addColorStop(1, '#2477b2');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 4;
      ctx.stroke();
      // 鼓风折痕
      ctx.strokeStyle = 'rgba(18,64,104,0.34)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.quadraticCurveTo(-8, -14, 4, -8);
      ctx.moveTo(-22, 8);
      ctx.quadraticCurveTo(-8, 14, 4, 8);
      ctx.stroke();
      // 高光
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(-12, -14, 8, 4.5, -0.55, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 蓝色圆角滑轨（胶囊条 + 浅蓝高光）
    for (const rail of state.rails) {
      const dx = rail.x2 - rail.x1;
      const dy = rail.y2 - rail.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(rail.x1, rail.y1);
      ctx.lineTo(rail.x2, rail.y2);
      ctx.stroke();
      ctx.strokeStyle = '#4aa6dc';
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(rail.x1, rail.y1);
      ctx.lineTo(rail.x2, rail.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217,242,255,0.85)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(rail.x1 - nx * 3.6, rail.y1 - ny * 3.6);
      ctx.lineTo(rail.x2 - nx * 3.6, rail.y2 - ny * 3.6);
      ctx.stroke();
      for (const [ex, ey] of [
        [rail.x1, rail.y1],
        [rail.x2, rail.y2],
      ] as const) {
        ctx.fillStyle = '#1e4468';
        ctx.beginPath();
        ctx.arc(ex, ey, 12.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#8fd0f2';
        ctx.beginPath();
        ctx.arc(ex, ey, 8.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(ex - 2.4, ey - 2.6, 2.8, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 电火花电极（灰蓝圆盘 + 白色端头）
    for (const sp of state.sparks) {
      const dx = sp.x2 - sp.x1;
      const dy = sp.y2 - sp.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      for (const [ex, ey, dir] of [
        [sp.x1, sp.y1, 1],
        [sp.x2, sp.y2, -1],
      ] as const) {
        ctx.save();
        ctx.fillStyle = 'rgba(52,28,12,0.22)';
        ctx.beginPath();
        ctx.arc(ex + 1, ey + 3, 13, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#3e5266';
        ctx.strokeStyle = '#1b2c3d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex, ey, 12, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6b859a';
        ctx.beginPath();
        ctx.arc(ex - 2, ey - 2.5, 7, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff8e6';
        ctx.strokeStyle = '#1b2c3d';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ex + ux * dir * 7, ey + uy * dir * 7, 5, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (!sp.active) {
        const pulse = 0.35 + 0.25 * Math.sin(time * 6 + sp.x1 * 0.03);
        ctx.save();
        ctx.fillStyle = `rgba(160,220,255,${pulse.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sp.x1 + ux * 14, sp.y1 + uy * 14, 2.2, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sp.x2 - ux * 14, sp.y2 - uy * 14, 2.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** 滑轨上的圆形绳钩（白/浅蓝环 + 深边） */
  private drawRailHooks(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const rail of state.rails) {
      const x = rail.hookX;
      const y = rail.hookY;
      ctx.save();
      if (rail.dragging) {
        ctx.strokeStyle = 'rgba(255,210,63,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 22 + Math.sin(state.time * 6) * 1.5, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(52,28,12,0.28)';
      ctx.beginPath();
      ctx.arc(x, y + 3, 16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#eaf6ff';
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(x, y, 15.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4aa6dc';
      ctx.strokeStyle = '#1e4468';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, 11.2, Math.PI * 1.05, Math.PI * 1.55);
      ctx.stroke();
      if (rail.rope) {
        ctx.fillStyle = '#1e4468';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 上层：气垫吹气动画、蜘蛛、电火花电弧、superpower 牵引 */
  private drawReplicaDevices(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const time = state.time;

    // 气垫吹气气流（持续 0.3s）
    for (const cushion of state.cushions) {
      if (cushion.blow <= 0) continue;
      const k = clamp(cushion.blow / 0.3, 0, 1);
      ctx.save();
      ctx.translate(cushion.x, cushion.y);
      ctx.rotate(cushion.angle);
      ctx.lineCap = 'round';
      const nx0 = 48;
      ctx.fillStyle = `rgba(180,228,255,${(0.16 * k).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(nx0, -8);
      ctx.lineTo(nx0 + 200, -50);
      ctx.lineTo(nx0 + 200, 50);
      ctx.lineTo(nx0, 8);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const off = (i - 2) * 11;
        const phase = ((1 - k) * 2.2 + i * 0.37) % 1;
        const x0 = nx0 + 6 + phase * 120;
        const len = 26 + (i % 3) * 8;
        const alpha = (1 - phase) * k;
        ctx.strokeStyle =
          i % 2 === 0
            ? `rgba(255,255,255,${(0.9 * alpha).toFixed(3)})`
            : `rgba(190,234,255,${(0.85 * alpha).toFixed(3)})`;
        ctx.lineWidth = 4.2 - (i % 2) * 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, off * 0.9);
        ctx.lineTo(x0 + len, off * 1.15);
        ctx.stroke();
      }
      const ringR = 16 + (1 - k) * 44;
      ctx.strokeStyle = `rgba(255,255,255,${(0.55 * k).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(nx0 + 24 + (1 - k) * 30, 0, ringR * 0.5, ringR * 0.9, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 蜘蛛（未触发时蹲在锚钉上；触发后沿绳爬向糖果；绳子被切后消失）
    for (const ar of state.autoRopes) {
      if (ar.kind !== 'spider') continue;
      let sx: number;
      let sy: number;
      if (!ar.triggered) {
        sx = ar.x;
        sy = ar.y - 24;
      } else if (ar.spiderActive) {
        sx = ar.spiderX;
        sy = ar.spiderY;
      } else {
        continue;
      }
      this.drawReplicaSpider(ctx, sx, sy, time, ar.x * 0.01 + ar.y * 0.013);
    }
    // 复刻 2-12 / 2-15：附在初始绳上的蜘蛛
    for (const rope of state.ropes) {
      if (!rope.spider || !rope.spiderActive || rope.cut) continue;
      this.drawReplicaSpider(ctx, rope.spiderX, rope.spiderY, time, rope.ax * 0.01 + rope.ay * 0.013);
    }

    // 激活的电火花：端口光晕 + 确定性锯齿电弧 + 短分叉
    for (let idx = 0; idx < state.sparks.length; idx++) {
      const sp = state.sparks[idx];
      if (!sp.active) continue;
      const dx = sp.x2 - sp.x1;
      const dy = sp.y2 - sp.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const tick = Math.floor(time * 24);
      for (const [ex, ey] of [
        [sp.x1, sp.y1],
        [sp.x2, sp.y2],
      ] as const) {
        const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, 34);
        glow.addColorStop(0, 'rgba(190,240,255,0.75)');
        glow.addColorStop(0.5, 'rgba(110,200,255,0.28)');
        glow.addColorStop(1, 'rgba(110,200,255,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ex, ey, 34, 0, TAU);
        ctx.fill();
      }
      const segs = 9;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sp.x1 + ux * 12, sp.y1 + uy * 12);
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const env = Math.sin(Math.PI * t);
        const jit = (hash01(i + idx * 17, tick * 0.37 + idx) * 2 - 1) * 13 * env;
        ctx.lineTo(sp.x1 + dx * t + nx * jit, sp.y1 + dy * t + ny * jit);
      }
      ctx.lineTo(sp.x2 - ux * 12, sp.y2 - uy * 12);
      ctx.strokeStyle = 'rgba(140,224,255,0.42)';
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = '#f2fbff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let b = 0; b < 2; b++) {
        const bt = b === 0 ? 0.34 : 0.68;
        const env = Math.sin(Math.PI * bt);
        const jit = (hash01(b + idx * 23 + 5, tick * 0.53 + idx) * 2 - 1) * 13 * env;
        const bx = sp.x1 + dx * bt + nx * jit;
        const by = sp.y1 + dy * bt + ny * jit;
        const side = hash01(b + idx * 7, tick * 0.71) > 0.5 ? 1 : -1;
        const fl = 16 + hash01(b + idx * 11, tick * 0.91) * 14;
        ctx.strokeStyle = 'rgba(190,240,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + nx * side * fl + ux * 6, by + ny * side * fl + uy * 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1-14 superpower 近似：牵引虚线 + 糖果光环 + 指针目标圈
    if (state.superpowerActive && state.phase === 'playing' && state.candyVisible) {
      const px = state.superpowerX;
      const py = state.superpowerY;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([10, 9]);
      ctx.lineDashOffset = -time * 40;
      ctx.strokeStyle = 'rgba(74,44,23,0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(state.candyX, state.candyY);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,224,120,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(state.candyX, state.candyY);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      const r = 44 + Math.sin(time * 5) * 3;
      ctx.strokeStyle = 'rgba(74,44,23,0.5)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(state.candyX, state.candyY, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffe078';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(state.candyX, state.candyY, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(74,44,23,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(px, py, 18, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,224,120,0.95)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(px, py, 18, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** 原创卡通示意蜘蛛：黑毛球 + 两只白眼睛（确定性轻微摆动） */
  private drawReplicaSpider(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    seed: number,
  ): void {
    const wobble = Math.sin(time * 9 + seed * 5) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wobble);
    ctx.fillStyle = 'rgba(30,18,10,0.26)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 18, 15, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1c1613';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.18;
      const inner = 13.5;
      const outer = 20.5 + (i % 2) * 2.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }
    const body = ctx.createRadialGradient(-5, -6, 2, 0, 0, 17);
    body.addColorStop(0, '#5a4d42');
    body.addColorStop(0.55, '#2f2721');
    body.addColorStop(1, '#17120f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#0f0b09';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const ex of [-5.6, 5.6]) {
      ctx.fillStyle = '#fff8e6';
      ctx.strokeStyle = '#17120f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, -4, 4.4, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#17120f';
      ctx.beginPath();
      ctx.arc(ex, -3.4, 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(ex - 1.4, -4.8, 0.9, 0, TAU);
      ctx.fill();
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
      const count = Math.max(2, Math.round(len / 42) + 1);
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
      const ratio = dist / Math.max(1, rope.l0);
      const stretch = clamp((ratio - 1) / 0.35, 0, 1);
      // 红色只由创建时的初始紧绷状态决定（开局紧绷的绳子才红），之后拉伸/摆动/换绳都不再变色
      const redness = clamp(rope.tautRedness, 0, 1);
      sampleRope(rope.ax, rope.ay, state.candyX, state.candyY, rope.l0, this.rx, this.ry);
      const table = ROPE_BLEND_TABLES[rope.colorIndex % ROPE_BLEND_TABLES.length];
      const color = table[Math.round(redness * (ROPE_RED_STEPS - 1))];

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
        this.strokeRope(ctx, this.rx, this.ry, width * 0.34, color.ridge);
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

  /** 布艺盒：团仔身下的黄色布垫（折叠下沿 + 缝线） */
  private drawFabricMat(
    ctx: CanvasRenderingContext2D,
    mx: number,
    my: number,
    time: number,
    happy: boolean,
  ): void {
    const bob = happy ? Math.sin(time * 8) * 1.5 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(46,64,18,0.26)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 114, 104, 12, 0, 0, TAU);
    ctx.fill();
    ctx.translate(mx, my - 2 + bob);
    ctx.rotate(-0.018);
    const w = 204;
    const h = 196;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 14);
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, '#f8d861');
    grad.addColorStop(0.6, '#f0c845');
    grad.addColorStop(1, '#dfa934');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(92,58,18,0.72)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,208,0.52)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 7]);
    roundRectPath(ctx, -w / 2 + 10, -h / 2 + 10, w - 20, h - 52, 9);
    ctx.stroke();
    ctx.setLineDash([]);
    roundRectPath(ctx, -w / 2 + 5, h / 2 - 46, w - 10, 38, 12);
    ctx.fillStyle = '#d99b2c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(92,58,18,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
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

    if (state.level.chapter === 2) {
      this.drawFabricMat(ctx, mx, my, time, happy);
    } else {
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

    }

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
        const stageRight = state.level.worldWidth ?? STAGE_WIDTH;
        const maxHx = stageRight - 14.2 * handScale;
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

  /** 自动演示标识：舞台右上角小木牌，与提示手同时出现，不遮挡 HUD */
  private drawDemoBadge(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const x = STAGE_WIDTH - 162;
    const y = 126;
    const w = 146;
    const h = 42;
    ctx.save();
    roundRectPath(ctx, x + 2, y + 3, w, h, 14);
    ctx.fillStyle = 'rgba(48,26,12,0.32)';
    ctx.fill();
    roundRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = '#2d8f6f';
    ctx.fill();
    ctx.strokeStyle = '#1e5e48';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4fff8';
    ctx.font = `800 20px ${FONT_STACK}`;
    const total = state.hintStepTotal;
    const idx = state.hintStepIndex;
    const text = total > 0 ? `演示 ${Math.min(total, idx + 1)}/${total}` : '演示中';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1, w - 18);
    ctx.restore();
  }

  /** R18b 提示道具：可重复点击的单步手势演示（原创卡通指示手 + 循环动作） */
  private hintEase(t: number): number {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  private drawHintGuide(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (state.phase !== 'playing' || state.hintLeft <= 0) return;
    const step = state.hintStep;
    if (!step) return;
    const fade = clamp(state.hintLeft / 0.35, 0, 1);
    if (fade <= 0.002) return;
    // 横屏舞台缩放较小，适度放大线宽但不臃肿
    const k = clamp(0.46 / Math.max(0.05, this.layout.scale), 1, 1.6);
    const age = Math.max(0, state.hintElapsed);
    const worldHeight = state.level.worldHeight ?? STAGE_HEIGHT;
    const worldWidth = state.level.worldWidth ?? STAGE_WIDTH;
    const camY = clamp(state.cameraY, 0, Math.max(0, worldHeight - STAGE_HEIGHT));
    const camX = clamp(state.cameraX, 0, Math.max(0, worldWidth - STAGE_WIDTH));
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (camY > 0.01 || camX > 0.01) ctx.translate(-camX, -camY);
    if (step.kind === 'cut') {
      this.drawHintCut(ctx, state, step, age, k);
    } else if (step.kind === 'pop') {
      this.drawHintPop(ctx, state, step, age, k);
    } else {
      this.drawHintCushion(ctx, state, step, age, k);
    }
    ctx.restore();
  }

  private drawHintCut(
    ctx: CanvasRenderingContext2D,
    state: DrawState,
    step: Extract<HintGuideStep, { kind: 'cut' }>,
    age: number,
    k: number,
  ): void {
    // 沿真正要切的未断绳实际路径画柔和金色高亮（指示「切哪根绳」）
    const targets = step.ropes.map((index) => state.ropes[index]).filter((rope) => rope && !rope.cut);
    for (const rope of targets) {
      sampleRope(rope.ax, rope.ay, state.candyX, state.candyY, rope.l0, this.rx, this.ry);
      this.strokeHintRope(ctx, age, k);
    }
    // 手势轨迹默认用指南给定的划断线段 (x1,y1)→(x2,y2)；
    // 单根目标绳时改为按绳当前实际位置取中点垂线（自动绳 / 摆动中的绳也能划准）
    let gx1 = step.x1;
    let gy1 = step.y1;
    let gx2 = step.x2;
    let gy2 = step.y2;
    if (targets.length === 1) {
      const rope = targets[0];
      sampleRope(rope.ax, rope.ay, state.candyX, state.candyY, rope.l0, this.rx, this.ry);
      const mx = (this.rx[3] + this.rx[5]) * 0.5;
      const my = (this.ry[3] + this.ry[5]) * 0.5;
      const tx = this.rx[5] - this.rx[3];
      const ty = this.ry[5] - this.ry[3];
      const tl = Math.hypot(tx, ty);
      if (tl > 0.5) {
        let nx = -ty / tl;
        let ny = tx / tl;
        // 保持指南给定的划动方向（与给定线段同向）
        if ((step.x2 - step.x1) * nx + (step.y2 - step.y1) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        const half = clamp(tl * 0.32, 38, 64);
        gx1 = mx - nx * half;
        gy1 = my - ny * half;
        gx2 = mx + nx * half;
        gy2 = my + ny * half;
      }
    }
    const dx = gx2 - gx1;
    const dy = gy2 - gy1;
    if (Math.hypot(dx, dy) < 1) return;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      this.rx[i] = gx1 + dx * t;
      this.ry[i] = gy1 + dy * t;
    }
    this.sampleHintPath(0);

    // 手指从起点沿绳滑到终点，短暂停顿后循环；短线段收窄手势避免堆叠
    const pathLen = this.hintPathLength();
    if (pathLen < 8) return;
    const sizeMul = pathLen < 80 ? clamp(pathLen / 80, 0.75, 0.88) : 1;
    const CUT_CYCLE = 1.25;
    const SLIDE = 0.52; // 约 0.65s 滑过
    const phase = (age % CUT_CYCLE) / CUT_CYCLE;
    const u = phase < SLIDE ? this.hintEase(phase / SLIDE) : 1;
    const handAlpha = clamp(phase / 0.06, 0, 1) * clamp((0.82 - phase) / 0.14, 0, 1);
    if (handAlpha <= 0.01) return;

    const baseAlpha = ctx.globalAlpha;
    ctx.globalAlpha = baseAlpha * handAlpha;
    // 指尖身后 3 段渐隐流光
    const segFrac = pathLen < 80 ? 0.12 : 0.1;
    for (let j = 2; j >= 0; j--) {
      const a = Math.max(0, u - (j + 1) * segFrac);
      const b = u - j * segFrac;
      if (b <= a) continue;
      this.sampleHintPath(a);
      const ax = this.hintPx, ay = this.hintPy;
      this.sampleHintPath(b);
      ctx.globalAlpha = baseAlpha * handAlpha * (0.85 - j * 0.24);
      ctx.strokeStyle = j === 0 ? '#fff6c8' : '#ffd23f';
      ctx.lineWidth = (4.6 - j * 0.8) * k * sizeMul;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(this.hintPx, this.hintPy);
      ctx.stroke();
    }
    const sparkCount = pathLen < 80 ? 2 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const t = clamp(u - segFrac * (0.5 + i * 0.9), 0, 1);
      this.sampleHintPath(t);
      const side = i % 2 === 0 ? -1 : 1;
      drawSparkle(
        ctx,
        this.hintPx - this.hintTy * side * (8 + i * 2) * k * sizeMul,
        this.hintPy + this.hintTx * side * (8 + i * 2) * k * sizeMul,
        (3.2 + (i % 2)) * k * sizeMul,
        i === 1 ? '#ffd23f' : '#fff6c8',
      );
    }
    this.sampleHintPath(u);
    this.drawHintHand(
      ctx,
      this.hintPx,
      this.hintPy,
      Math.atan2(this.hintTy, this.hintTx),
      phase < SLIDE ? 0.55 : 0,
      k,
      sizeMul,
    );
    ctx.globalAlpha = baseAlpha;
  }

  /** 沿采样折线画柔和金光 + 亮金核心 + 流动奶黄虚线（高亮目标绳，不遮挡手势） */
  private strokeHintRope(ctx: CanvasRenderingContext2D, age: number, k: number): void {
    const pathLen = this.hintPathLength();
    if (pathLen < 1) return;
    const baseAlpha = ctx.globalAlpha;
    const pulse = 0.5 + 0.5 * Math.sin(age * 3.2);

    ctx.globalAlpha = baseAlpha * (0.22 + pulse * 0.1);
    this.strokeRope(ctx, this.rx, this.ry, (13 + pulse * 3) * k, '#ffb21f');

    ctx.globalAlpha = baseAlpha * (0.82 + pulse * 0.13);
    this.strokeRope(ctx, this.rx, this.ry, 5 * k, '#ffd23f');

    ctx.setLineDash([Math.min(9 * k, pathLen * 0.14), Math.min(20 * k, pathLen * 0.28)]);
    ctx.lineDashOffset = -age * 44 * k;
    ctx.globalAlpha = baseAlpha * 0.9;
    this.strokeRope(ctx, this.rx, this.ry, 2.1 * k, '#fff6c8');
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.globalAlpha = baseAlpha;
  }

  /** 按弧长比例 t∈[0,1] 采样当前提示绳路径 */
  private hintPathLength(): number {
    let len = 0;
    for (let i = 1; i < 9; i++) {
      len += Math.hypot(this.rx[i] - this.rx[i - 1], this.ry[i] - this.ry[i - 1]);
    }
    return len;
  }

  private sampleHintPath(t: number): void {
    const total = this.hintPathLength();
    if (total < 1) {
      this.hintPx = this.rx[0];
      this.hintPy = this.ry[0];
      this.hintTx = 1;
      this.hintTy = 0;
      return;
    }
    let remain = clamp(t, 0, 1) * total;
    for (let i = 1; i < 9; i++) {
      const dx = this.rx[i] - this.rx[i - 1];
      const dy = this.ry[i] - this.ry[i - 1];
      const seg = Math.hypot(dx, dy);
      if (remain <= seg || i === 8) {
        const f = seg > 0 ? clamp(remain / seg, 0, 1) : 0;
        this.hintPx = this.rx[i - 1] + dx * f;
        this.hintPy = this.ry[i - 1] + dy * f;
        this.hintTx = seg > 0 ? dx / seg : 1;
        this.hintTy = seg > 0 ? dy / seg : 0;
        return;
      }
      remain -= seg;
    }
  }

  /** 提示手势复用教程卡通手：指尖对齐 tipX/tipY，食指朝向 angle 方向 */
  private drawHintHand(
    ctx: CanvasRenderingContext2D,
    tipX: number,
    tipY: number,
    angle: number,
    press: number,
    k: number,
    size: number,
  ): void {
    const s = k * size * 0.92 * (1 - press * 0.05);
    ctx.save();
    ctx.translate(tipX, tipY);
    // 教程手食指朝 -y，旋转 angle + π/2 使其指向 angle 方向
    ctx.rotate(angle + Math.PI / 2);
    ctx.scale(s, s);
    // 将教程手食指尖 (0,-29) 对齐到传入指尖
    ctx.translate(0, 29 - press * 3);
    this.drawCartoonHand(ctx);
    ctx.restore();
  }

  private drawHintPop(
    ctx: CanvasRenderingContext2D,
    state: DrawState,
    step: Extract<HintGuideStep, { kind: 'pop' }>,
    age: number,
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
    this.drawHintTap(ctx, tx, ty, age, k, baseAlpha, 50);
  }

  private drawHintTap(
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    age: number,
    k: number,
    baseAlpha: number,
    rBase: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(age * 3.6);
    const r = rBase + pulse * 3 + (k - 1) * 2;

    // 暖金脉冲轮廓 + 柔光，糖泡中心完全留空
    ctx.globalAlpha = baseAlpha * (0.72 + pulse * 0.12);
    ctx.strokeStyle = 'rgba(255,196,80,0.28)';
    ctx.lineWidth = 9 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TAU);
    ctx.stroke();

    ctx.globalAlpha = baseAlpha * (0.85 + pulse * 0.12);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4.2 * k;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TAU);
    ctx.stroke();

    const POP_CYCLE = 1.35;
    const APPROACH = 0.28;
    const TAP1 = 0.31;
    const TAP2 = 0.54;
    const TAP_LEN = 0.17;
    const phase = (age % POP_CYCLE) / POP_CYCLE;
    // 两次点按各发出一圈暖金细涟漪
    for (const start of [TAP1, TAP2]) {
      if (phase < start || phase > start + 0.34) continue;
      const rp = (phase - start) / 0.34;
      ctx.globalAlpha = baseAlpha * (1 - rp) * 0.62;
      ctx.strokeStyle = rp < 0.5 ? '#ffd23f' : '#fff6c8';
      ctx.lineWidth = 2.4 * k;
      ctx.beginPath();
      ctx.arc(tx, ty, r + 3 + rp * 22 * k, 0, TAU);
      ctx.stroke();
    }

    const handAlpha = clamp(phase / 0.06, 0, 1) * clamp((0.86 - phase) / 0.14, 0, 1);
    if (handAlpha > 0.01) {
      ctx.globalAlpha = baseAlpha * handAlpha;
      const approachU = this.hintEase(phase / APPROACH);
      const startX = tx + 54 * k;
      const startY = ty - 76 * k;
      const endX = tx + 12 * k;
      const endY = ty - 43 * k;
      let fx = startX + (endX - startX) * approachU;
      let fy = startY + (endY - startY) * approachU;
      let press = 0;
      for (const start of [TAP1, TAP2]) {
        const tt = (phase - start) / TAP_LEN;
        if (tt > 0 && tt < 1) press = Math.max(press, Math.sin(Math.PI * tt));
      }
      const dist = Math.hypot(tx - endX, ty - endY) || 1;
      const dirX = (tx - endX) / dist;
      const dirY = (ty - endY) / dist;
      fx += dirX * press * 5 * k;
      fy += dirY * press * 5 * k;
      // 指尖旁两条短动作线 + 一枚小星光，增强点按语义
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.2 * k;
      for (const side of [-1, 1]) {
        const ox = -dirY * side * 9 * k;
        const oy = dirX * side * 9 * k;
        ctx.beginPath();
        ctx.moveTo(fx - dirX * (6 + press * 2) * k + ox * 0.65, fy - dirY * (6 + press * 2) * k + oy * 0.65);
        ctx.lineTo(fx - dirX * 14 * k + ox, fy - dirY * 14 * k + oy);
        ctx.stroke();
      }
      drawSparkle(ctx, fx - dirX * 20 * k, fy - dirY * 20 * k, (3.2 + press * 1.5) * k, '#fff6c8');
      this.drawHintHand(ctx, fx, fy, Math.atan2(dirY, dirX), press, k, 0.95);
    }
    ctx.globalAlpha = baseAlpha;
  }

  private drawHintCushion(
    ctx: CanvasRenderingContext2D,
    state: DrawState,
    step: Extract<HintGuideStep, { kind: 'cushion' }>,
    age: number,
    k: number,
  ): void {
    const cushion = state.cushions[step.c];
    if (!cushion) return;
    const baseAlpha = ctx.globalAlpha;
    const pulse = 0.5 + 0.5 * Math.sin(age * 3.6);
    // 沿气垫吹气方向的暖金箭头，提示点按后会把糖果吹向哪边
    const dirX = Math.cos(cushion.angle);
    const dirY = Math.sin(cushion.angle);
    const ax = cushion.x + dirX * 40;
    const ay = cushion.y + dirY * 40;
    const bx = cushion.x + dirX * (92 + pulse * 10);
    const by = cushion.y + dirY * (92 + pulse * 10);
    ctx.globalAlpha = baseAlpha * (0.72 + pulse * 0.14);
    ctx.strokeStyle = 'rgba(255,196,80,0.3)';
    ctx.lineWidth = 9 * k;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha * (0.86 + pulse * 0.12);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4.2 * k;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    const nx = -dirY;
    const ny = dirX;
    ctx.beginPath();
    ctx.moveTo(bx + dirX * 18 * k, by + dirY * 18 * k);
    ctx.lineTo(bx - dirX * 6 * k + nx * 13 * k, by - dirY * 6 * k + ny * 13 * k);
    ctx.lineTo(bx - dirX * 6 * k - nx * 13 * k, by - dirY * 6 * k - ny * 13 * k);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,210,63,0.9)';
    ctx.fill();
    ctx.globalAlpha = baseAlpha;
    this.drawHintTap(ctx, cushion.x, cushion.y, age, k, baseAlpha, 46);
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

  // ---------- 复刻测试路由：新机制文字教学引导（原创简笔图标 + 自写文案） ----------

  private drawReplicaTutorial(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (state.phase !== 'playing') return;
    const tutorial = REPLICA_TUTORIALS[state.level.code];
    if (!tutorial) return;
    const size = tutorial.size ?? 26;
    ctx.save();
    ctx.lineJoin = 'round';
    if (tutorial.box === 'cloud') this.drawTutorialCloud(ctx, tutorial.x, tutorial.y, 520, 160);
    this.drawTutorialLines(ctx, tutorial.lines, tutorial.x, tutorial.y, size);
    if (tutorial.icon) {
      this.drawTutorialIcon(
        ctx,
        tutorial.icon,
        tutorial.iconX ?? tutorial.x - 70,
        tutorial.iconY ?? tutorial.y,
        state.time,
      );
    }
    if (tutorial.extra) {
      this.drawTutorialLines(ctx, tutorial.extra.lines, tutorial.extra.x, tutorial.extra.y, size);
    }
    ctx.restore();
  }

  private drawTutorialLines(
    ctx: CanvasRenderingContext2D,
    lines: readonly string[],
    x: number,
    y: number,
    size: number,
  ): void {
    const lineHeight = size * 1.42;
    const firstY = y - ((lines.length - 1) * lineHeight) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < lines.length; i++) {
      const ly = firstY + i * lineHeight;
      ctx.fillStyle = 'rgba(74,44,23,0.16)';
      ctx.fillText(lines[i], x + 2, ly + 3);
      ctx.strokeStyle = 'rgba(255,244,222,0.88)';
      ctx.lineWidth = 5.5;
      ctx.strokeText(lines[i], x, ly);
      ctx.fillStyle = '#2f1d10';
      ctx.fillText(lines[i], x, ly);
    }
    ctx.restore();
  }

  private drawTutorialCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number): void {
    const l = cx - w / 2;
    const t = cy - h / 2;
    const trace = (): void => {
      const q = (cfx: number, cfy: number, fx: number, fy: number): void => {
        ctx.quadraticCurveTo(l + w * cfx, t + h * cfy, l + w * fx, t + h * fy);
      };
      ctx.beginPath();
      ctx.moveTo(l + w * 0.06, t + h * 0.14);
      q(0.12, -0.12, 0.20, 0.08);
      q(0.28, -0.16, 0.36, 0.06);
      q(0.45, -0.14, 0.54, 0.07);
      q(0.63, -0.15, 0.72, 0.07);
      q(0.82, -0.12, 0.91, 0.12);
      q(1.04, 0.14, 0.97, 0.36);
      q(1.05, 0.52, 0.96, 0.68);
      q(1.03, 0.88, 0.90, 0.92);
      q(0.82, 1.10, 0.72, 0.94);
      q(0.62, 1.12, 0.52, 0.94);
      q(0.42, 1.12, 0.33, 0.94);
      q(0.22, 1.10, 0.13, 0.92);
      q(-0.03, 0.88, 0.04, 0.66);
      q(-0.04, 0.46, 0.04, 0.30);
      q(-0.03, 0.16, 0.06, 0.14);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(4, 6);
    trace();
    ctx.fillStyle = 'rgba(74,44,23,0.18)';
    ctx.fill();
    ctx.restore();
    trace();
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(74,44,23,0.65)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  private drawTutorialIcon(
    ctx: CanvasRenderingContext2D,
    kind: NonNullable<ReplicaTutorial['icon']>,
    x: number,
    y: number,
    time: number,
  ): void {
    if (kind === 'bulb') {
      this.drawTutorialBulb(ctx, x, y);
    } else if (kind === 'warn') {
      this.drawTutorialWarn(ctx, x, y);
    } else {
      this.drawTutorialHand(ctx, x, y, time);
    }
  }

  private drawTutorialBulb(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffbf3f';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.92 + (i / 6) * Math.PI * 0.84;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 23, -8 + Math.sin(a) * 23);
      ctx.lineTo(Math.cos(a) * 30, -8 + Math.sin(a) * 30);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -8, 16, Math.PI * 0.82, Math.PI * 2.18);
    ctx.lineTo(9, 13);
    ctx.lineTo(-9, 13);
    ctx.closePath();
    ctx.fillStyle = '#ffd94d';
    ctx.fill();
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, -14, 4.2, Math.PI * 0.9, Math.PI * 1.6);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 9);
    ctx.lineTo(0, 2);
    ctx.lineTo(5, 9);
    ctx.strokeStyle = '#b8762c';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    roundRectPath(ctx, -10, 13, 20, 9, 3);
    ctx.fillStyle = '#c98b4b';
    ctx.fill();
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, 17.5);
    ctx.lineTo(6, 17.5);
    ctx.strokeStyle = 'rgba(74,44,23,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawTutorialWarn(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const trace = (): void => {
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(27, 21);
      ctx.quadraticCurveTo(30, 27, 23, 27);
      ctx.lineTo(-23, 27);
      ctx.quadraticCurveTo(-30, 27, -27, 21);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(2, 3);
    trace();
    ctx.fillStyle = 'rgba(74,44,23,0.2)';
    ctx.fill();
    ctx.restore();
    trace();
    ctx.fillStyle = '#ffc94d';
    ctx.fill();
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 7);
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 17, 2.8, 0, TAU);
    ctx.fillStyle = '#4a2c17';
    ctx.fill();
    ctx.restore();
  }

  /** 教学与提示共用的原创卡通手造型：食指尖约在 (0,-29)、朝 -y 方向 */
  private drawCartoonHand(ctx: CanvasRenderingContext2D): void {
    const trace = (): void => {
      ctx.beginPath();
      ctx.moveTo(-7, -25);
      ctx.quadraticCurveTo(-3, -32, 3, -26);
      ctx.lineTo(3, -4);
      ctx.quadraticCurveTo(15, -8, 19, 2);
      ctx.lineTo(21, 16);
      ctx.quadraticCurveTo(21, 25, 11, 25);
      ctx.lineTo(-10, 25);
      ctx.quadraticCurveTo(-19, 25, -19, 16);
      ctx.lineTo(-17, -2);
      ctx.quadraticCurveTo(-16, -8, -11, -6);
      ctx.lineTo(-7, -3);
      ctx.closePath();
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(2.5, 3);
    trace();
    ctx.fillStyle = 'rgba(74,44,23,0.2)';
    ctx.fill();
    ctx.restore();
    trace();
    ctx.fillStyle = '#ffe3bd';
    ctx.fill();
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-17, 4);
    ctx.lineTo(-10, 5);
    ctx.moveTo(-17, 12);
    ctx.lineTo(-10, 12);
    ctx.strokeStyle = 'rgba(74,44,23,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    roundRectPath(ctx, -20, 23, 41, 9, 3);
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    ctx.strokeStyle = '#4a2c17';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawTutorialHand(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    // 在要割断的绳子上左右来回滑动，示意沿绳划过即可割断
    const period = 1.9;
    const phase = (((time % period) + period) % period) / period;
    const swing = Math.sin(phase * Math.PI * 2);
    const slide = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2); // 0→1→0 往复
    const hx = x + (slide - 0.5) * 88;
    const tipY = y - 28;
    const nearCut = clamp(1 - Math.abs(hx - x) / 28, 0, 1);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 指尖后方的金色滑动流光（横向划过绳身）
    const dir = swing >= 0 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const a = hx + dir * i * 16;
      const b = hx + dir * (i + 1) * 16;
      ctx.globalAlpha = (0.62 - i * 0.18) * (0.45 + 0.55 * Math.abs(swing));
      ctx.strokeStyle = i === 0 ? '#fff6c8' : '#ffd23f';
      ctx.lineWidth = (5.6 - i * 1.3) * (0.75 + 0.25 * nearCut);
      ctx.beginPath();
      ctx.moveTo(a, tipY);
      ctx.lineTo(b, tipY);
      ctx.stroke();
    }
    // 划过绳身时在交点迸出小星光
    if (nearCut > 0.15) {
      ctx.globalAlpha = nearCut;
      drawSparkle(ctx, x, tipY, 5 + nearCut * 9, '#fff6c8');
      drawSparkle(ctx, x + 7, tipY - 5, 2.5 + nearCut * 4, '#ffd23f');
    }
    ctx.globalAlpha = 1;

    ctx.translate(hx, y);
    ctx.rotate(-0.2 + swing * 0.26);
    this.drawCartoonHand(ctx);
    ctx.restore();
  }
}
