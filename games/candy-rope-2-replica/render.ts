/**
 * 牵绳取糖2 · 复刻测试（1280×900 横屏舞台）程序化 Canvas2D 渲染
 *
 * 全部程序化绘制（原创明亮森林 / 树屋 / 叶片 / 木板 / 气球 / 吊床 / Roto 轨道），
 * 无外部图片 / 字体 / 音频；静态背景缓存到离屏画布，每帧只画动态元素。
 */
import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH, type DiscDef, type LeafDef, type LevelDef, type PlankKnockdownDef, type Vec2 } from './levels';

/**
 * 第 20 轮：图片懒加载 + 失败重试。全量 17 张精灵约 3.1MB，首屏只加载当前关必需资源，
 * 避免弱网下进入关卡时图片尚未到达而长时间显示旧程序化 fallback。
 */
interface LazyImage {
  img: HTMLImageElement;
  url: string;
  started: boolean;
  retries: number;
  failed: boolean;
}
const IMAGE_MAX_RETRIES = 3;

function createLazyImage(url: string): LazyImage {
  const img = new Image();
  img.decoding = 'async';
  return { img, url, started: false, retries: 0, failed: false };
}

function isImageReady(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0;
}

function ensureLazyImage(entry: LazyImage): void {
  if (entry.started || entry.failed || isImageReady(entry.img)) return;
  entry.started = true;
  const attempt = entry.retries;
  const src = attempt === 0 ? entry.url : `${entry.url}${entry.url.includes('?') ? '&' : '?'}retry=${attempt}`;
  entry.img.onload = () => {
    entry.started = false;
  };
  entry.img.onerror = () => {
    entry.started = false;
    if (entry.retries < IMAGE_MAX_RETRIES) {
      entry.retries += 1;
      setTimeout(() => ensureLazyImage(entry), 350 * entry.retries);
    } else {
      entry.failed = true;
    }
  };
  entry.img.src = src;
}

/** 用户选定的关卡背景图：Vite 打包时 hash 处理，未就绪时回退到程序化背景 */
const BG_SLOPE_URL = new URL('./assets/bg-slope.jpg', import.meta.url).href;
const bgSlopeEntry = createLazyImage(BG_SLOPE_URL);
const bgSlopeImage = bgSlopeEntry.img;

/** 原创角色/道具精灵图：Vite 打包时 hash 处理，未就绪时回退到程序化绘制 */
const ART_URLS = {
  mascotIdle: new URL('./assets/mascot-idle.png', import.meta.url).href,
  mascotHappy: new URL('./assets/mascot-happy.png', import.meta.url).href,
  mascotExcited: new URL('./assets/mascot-excited.png', import.meta.url).href,
  mascotSad: new URL('./assets/mascot-sad.png', import.meta.url).href,
  mascotBlink: new URL('./assets/mascot-blink.png', import.meta.url).href,
  mascotLook: new URL('./assets/mascot-look.png', import.meta.url).href,
  trackBug: new URL('./assets/track-bug.png', import.meta.url).href,
  candy: new URL('./assets/candy.png', import.meta.url).href,
  star: new URL('./assets/star.png', import.meta.url).href,
} as const;

type ArtKey = keyof typeof ART_URLS;
const artEntries = {} as Record<ArtKey, LazyImage>;
const artImages = {} as Record<ArtKey, HTMLImageElement>;
for (const key of Object.keys(ART_URLS) as ArtKey[]) {
  const entry = createLazyImage(ART_URLS[key]);
  artEntries[key] = entry;
  artImages[key] = entry.img;
}

function getArt(key: ArtKey): HTMLImageElement | null {
  const entry = artEntries[key];
  ensureLazyImage(entry);
  const img = artImages[key];
  return img && isImageReady(img) ? img : null;
}

/** 第 14/18 轮：关卡设施原创精灵图（木板 / 叶片纹理 / 叶墙 / 气球 / 木桩切片 / 喷壶），未就绪时回退程序化绘制 */
const FACILITY_URLS = {
  plank: new URL('./assets/facility-plank.png', import.meta.url).href,
  plankRed: new URL('./assets/facility-plank-red.png', import.meta.url).href,
  leafTex: new URL('./assets/facility-leaf.jpg', import.meta.url).href,
  leafWall: new URL('./assets/facility-leaf-wall.png', import.meta.url).href,
  balloon: new URL('./assets/facility-balloon.png', import.meta.url).href,
  disc: new URL('./assets/facility-disc.png', import.meta.url).href,
  blower: new URL('./assets/facility-blower.png', import.meta.url).href,
} as const;

type FacilityKey = keyof typeof FACILITY_URLS;
const facilityEntries = {} as Record<FacilityKey, LazyImage>;
const facilityImages = {} as Record<FacilityKey, HTMLImageElement>;
for (const key of Object.keys(FACILITY_URLS) as FacilityKey[]) {
  const entry = createLazyImage(FACILITY_URLS[key]);
  facilityEntries[key] = entry;
  facilityImages[key] = entry.img;
}

function getFacility(key: FacilityKey): HTMLImageElement | null {
  const entry = facilityEntries[key];
  ensureLazyImage(entry);
  const img = facilityImages[key];
  return img && isImageReady(img) ? img : null;
}

/** 当前关首屏必需的美术资源（背景、团仔待机、星、糖及本关用到的设施精灵） */
function levelFacilityKeys(def: LevelDef): FacilityKey[] {
  const keys: FacilityKey[] = [];
  if (def.leaves && def.leaves.length > 0) {
    keys.push('leafTex');
    if (def.leaves.some((leaf) => leaf.kind === 'wall')) keys.push('leafWall');
  }
  if (def.planks && def.planks.length > 0) {
    keys.push('plank');
    if (def.planks.some((plank) => plank.color === 'red')) keys.push('plankRed');
  }
  if ((def.balloons && def.balloons.length > 0) || def.spareBalloon || (def.inventoryBalloons ?? 0) > 0) {
    keys.push('balloon');
  }
  if (
    (def.discs && def.discs.length > 0) ||
    (def.covers && def.covers.length > 0) ||
    (def.logs && def.logs.length > 0)
  ) {
    keys.push('disc');
  }
  if (def.blowers && def.blowers.length > 0) keys.push('blower');
  return keys;
}

function requiredLevelEntries(def: LevelDef): LazyImage[] {
  const entries: LazyImage[] = [
    bgSlopeEntry,
    artEntries.mascotIdle,
    artEntries.star,
    artEntries.candy,
  ];
  if (def.patrols && def.patrols.length > 0) entries.push(artEntries.trackBug);
  for (const key of levelFacilityKeys(def)) entries.push(facilityEntries[key]);
  for (const entry of entries) ensureLazyImage(entry);
  return entries;
}

/** 关卡切入时预加载本关必需图片（其余表情/设施在首次绘制时按需懒加载） */
export function preloadLevelArt(def: LevelDef): void {
  requiredLevelEntries(def);
}

/** 本关首屏资源是否已全部加载完成或重试失败（失败后回退程序化绘制，不再阻塞） */
export function isLevelArtSettled(def: LevelDef): boolean {
  return requiredLevelEntries(def).every((entry) => isImageReady(entry.img) || entry.failed);
}

/** 本关首屏资源加载进度（0..1），用于加载中提示条 */
export function levelArtProgress(def: LevelDef): number {
  const entries = requiredLevelEntries(def);
  if (entries.length === 0) return 1;
  const done = entries.filter((entry) => isImageReady(entry.img) || entry.failed).length;
  return done / entries.length;
}

type CreatureMood = 'idle' | 'blink' | 'look' | 'excited' | 'happy' | 'sad';

const MOOD_ART: Record<CreatureMood, ArtKey> = {
  idle: 'mascotIdle',
  blink: 'mascotBlink',
  look: 'mascotLook',
  excited: 'mascotExcited',
  happy: 'mascotHappy',
  sad: 'mascotSad',
};

const MOOD_RATIO: Record<CreatureMood, number> = {
  idle: 0.52,
  blink: 0.52,
  look: 0.52,
  excited: 0.52,
  happy: 0.52,
  sad: 0.52,
};

/** 单只团仔的表情过渡缓存：避免状态切换生硬跳变 */
const moodMemory = new Map<number, { mood: CreatureMood; prev: CreatureMood; at: number; lastTime: number }>();

/** 每只团仔独立的确定性眨眼节奏：周期 2~4.5s，闭眼 0.12s */
function isBlinking(time: number, seed: number): boolean {
  const period = 2.0 + 2.5 * hash01(seed, 3.1);
  const offset = period * hash01(seed * 2.7, 1.4);
  return ((time + offset) % period) < 0.12;
}

/** 新表情未加载时统一回退到现有 idle/happy 逻辑，不破图 */
function resolveMoodArt(mood: CreatureMood): HTMLImageElement | null {
  return getArt(MOOD_ART[mood]) ?? getArt(mood === 'happy' ? 'mascotHappy' : 'mascotIdle');
}

/** ?test 下允许自动化只读/强制表情用于截图，不影响正常玩法 */
function debugMood(): CreatureMood | null {
  if (!new URLSearchParams(window.location.search).has('test')) return null;
  const forced = (globalThis as unknown as { __candyAnimOverride?: string }).__candyAnimOverride;
  return forced && forced in MOOD_ART ? (forced as CreatureMood) : null;
}

interface MoodMotion {
  dx: number;
  dy: number;
  tilt: number;
  sx: number;
  sy: number;
}

function moodMotion(mood: CreatureMood, time: number, lookDx: number, seed: number): MoodMotion {
  const toward = clamp(lookDx / 140, -1, 1);
  switch (mood) {
    case 'sad':
      return {
        dx: 0,
        dy: 3 + Math.sin(time * 1.7 + seed) * 1.2,
        tilt: Math.sin(time * 2.1 + seed) * 0.055,
        sx: 0.99,
        sy: 0.975,
      };
    case 'happy': {
      const beat = Math.abs(Math.sin(time * 7.2 + seed));
      return {
        dx: 0,
        dy: -beat * 6,
        tilt: Math.sin(time * 6.2 + seed) * 0.035,
        sx: 1 + beat * 0.025,
        sy: 1 - beat * 0.015,
      };
    }
    case 'excited': {
      const hop = Math.abs(Math.sin(time * 7.5 + seed));
      return {
        dx: toward * 3,
        dy: -hop * 5,
        tilt: toward * 0.065 + Math.sin(time * 7.5 + seed) * 0.018,
        sx: 1 - hop * 0.015,
        sy: 1 + hop * 0.025,
      };
    }
    case 'look':
      return {
        dx: clamp(lookDx / 520, -1, 1) * 4,
        dy: 0,
        tilt: toward * 0.055,
        sx: 1.015,
        sy: 0.99,
      };
    case 'blink':
      return {
        dx: 0,
        dy: 0,
        tilt: Math.sin(time * 1.3 + seed) * 0.015,
        sx: 1.012,
        sy: 0.988,
      };
    default:
      return {
        dx: 0,
        dy: 0,
        tilt: Math.sin(time * 1.15 + seed) * 0.018,
        sx: 1,
        sy: 1,
      };
  }
}

export type Phase = 'ready' | 'intro' | 'playing' | 'winOverlay' | 'failOverlay' | 'ended';
export type LevelStatus = 'playing' | 'won' | 'failed';
export type FlashKind = 'none' | 'fail' | 'win';

export interface RopeRuntime {
  ax: number;
  ay: number;
  readonly l0: number;
  readonly maxLen: number;
  readonly rigid: boolean;
  readonly inextensible: boolean;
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

export interface PlankRuntime {
  readonly index: number;
  readonly thickness: number;
  readonly color: 'wood' | 'red';
  readonly fixed: boolean;
  readonly leftPeg: { readonly x: number; readonly y: number } | null;
  readonly rightPeg: { readonly x: number; readonly y: number } | null;
  readonly supportBalloons: readonly [number, number] | null;
  readonly knockdown: PlankKnockdownDef | null;
  /** 是否已经被糖果撞倒 */
  knocked: boolean;
  /** 撞倒后是否已停稳成桥 */
  settled: boolean;
  /** 撞倒时从竖直向上方向量起的基准角，用于重力力矩 */
  knockBaseAngle: number;
  readonly baseX1: number;
  readonly baseY1: number;
  readonly baseX2: number;
  readonly baseY2: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  leftCut: boolean;
  rightCut: boolean;
  rotating: boolean;
  /** -1 = 绕左端转；1 = 绕右端转；0 = 无 */
  pivotSide: -1 | 0 | 1;
  pivotX: number;
  pivotY: number;
  angle: number;
  omega: number;
  falling: boolean;
  fallVx: number;
  fallVy: number;
}

export interface BalloonRuntime {
  readonly index: number;
  readonly radius: number;
  readonly attach: 'candy' | 'anchor' | 'spare' | 'log';
  readonly anchorX: number;
  readonly anchorY: number;
  readonly rope: number;
  /** 单个气球净升力覆盖（未设时用关卡 balloonLift） */
  readonly lift?: number;
  readonly baseX: number;
  readonly baseY: number;
  /** attach='log' 时目标圆木盘索引（否则 -1） */
  readonly targetLog: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  pop: number;
  phase: number;
}

/** 动态圆木盘运行时（位置/速度/吊绳/浮力） */
export interface LogRuntime {
  readonly index: number;
  readonly r: number;
  readonly fixed: boolean;
  readonly buoyant: boolean;
  readonly balloonable: boolean;
  readonly collide: boolean;
  readonly ropeAx: number;
  readonly ropeAy: number;
  readonly ropeLen: number;
  /** 与糖果相连的弹性棕绳自然长度（0 表示无） */
  readonly candyRopeLen: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
}

/** 额外糖果运行时（2-22 多糖果） */
export interface ExtraCandyRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
}

/** 螺旋桨小飞怪巡逻运行时（仅渲染） */
export interface PatrolRuntime {
  readonly path: readonly Vec2[];
  readonly speed: number;
  readonly radius: number;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
}

/** 升降圆木台运行时 */
export interface MoverRuntime {
  readonly index: number;
  readonly x: number;
  readonly r: number;
  readonly fromY: number;
  readonly toY: number;
  readonly startAt: number;
  readonly duration: number;
  y: number;
}

export interface CoverRuntime {
  readonly index: number;
  readonly board: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly thickness: number };
  readonly log: { readonly x: number; readonly y: number; readonly r: number };
  readonly balloon: { x: number; y: number; readonly radius: number };
  readonly rope: number;
  readonly touchRadius: number;
  active: boolean;
  falling: boolean;
  fallT: number;
  pop: number;
  phase: number;
  boardDx: number;
  boardDy: number;
  boardRot: number;
  logDx: number;
  logDy: number;
  logRot: number;
  // 第 40 轮 1-9 原版 cover 交互：糖果撞落木墩后，气球拉木板右端抬起竖挂，气球保持不破
  knocked: boolean;
  liftT: number;
  logVx: number;
  logVy: number;
  logSpin: number;
  logGone: boolean;
  balloonHomeX: number;
  balloonHomeY: number;
  boardLeftX: number;
  boardLeftY: number;
  boardRightX: number;
  boardRightY: number;
}

export interface RotoRuntime {
  /** omNom = 1-10 携带团仔；candy = 1-11 携带糖果；carrier = 1-13 抓走悬吊圆木 */
  mode: 'omNom' | 'candy' | 'carrier';
  /** 1-12：开局即携带团仔沿轨道巡逻（跳过上叶待机/跳扑） */
  carryFromStart: boolean;
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  trackX1: number;
  trackX2: number;
  trackY: number;
  bodyOffsetY: number;
  omNomDx: number;
  omNomDy: number;
  carrying: boolean;
  leaving: boolean;
  omFalling: boolean;
  /** 糖果模式：点按松开后置 true，Roto 继续空载巡逻 */
  released: boolean;
  /** 糖果模式：携带糖果相对本体中心偏移 */
  candyDx: number;
  candyDy: number;
  /** 轨道圆点间距 */
  trackDotGap: number;
  /** wait = 上叶待机，leap = 自动跳扑到 Roto 下方，fly = 携带/巡逻飞行；carrier：wait → carry ⇄ return 循环 */
  state: 'wait' | 'leap' | 'fly' | 'carry' | 'return' | 'done';
  waitT: number;
  waitSec: number;
  leapT: number;
  leapSec: number;
  omStartX: number;
  omStartY: number;
  omX: number;
  omY: number;
  omVx: number;
  omVy: number;
  propeller: number;
  dropRadius: number;
  candyX: number;
  candyY: number;
  /** 1-13 carrier：弧线轨迹 [起点, 控制点, 抓取点] */
  carrierPath: readonly { x: number; y: number }[];
  carrierGrabX: number;
  carrierGrabY: number;
  carrierEndX: number;
  carrierEndY: number;
  carrierEndCtrlX: number;
  carrierEndCtrlY: number;
  carrierFlySec: number;
  carrierReturnSec: number;
  carrierT: number;
  toFlying: boolean;
  logX: number;
  logY: number;
  logR: number;
  logRot: number;
  logHeld: boolean;
  logCarryDy: number;
  /** 1-13 carrier：携带圆木相对 Roto 本体的水平偏移（默认 0；负值让 Roto 位于圆木右上） */
  logCarryDx: number;
  /** 1-13 carrier：圆木盘本帧速度（位置差分，用于运动学推挤糖果） */
  logVx: number;
  logVy: number;
  /** 1-13 carrier：两端折返短暂停顿计时 */
  carrierPauseT: number;
  /** 1-13 carrier：左侧糖果绳已划断（糖果释放） */
  carrierCandyRopeCut: boolean;
  /** 1-13 carrier：右侧圆盘绳已划断（圆盘开始下落） */
  carrierLogCut: boolean;
  carrierLogFalling: boolean;
  carrierLogVy: number;
  /** 1-13 carrier：兼容保留，巡回中圆木盘全程可见，始终 false */
  carrierLogGone: boolean;
  /** 1-13 carrier：兼容保留，糖果走独立物理不再吸附，始终 false */
  carrierCandyOnLog: boolean;
  /** 1-13 carrier：已触发一次性顶端轻推（之后仍走独立物理） */
  carrierCandyDropped: boolean;
  carrierCandyRollOffT: number;
}

/** 1-12 动态圆木链上的单个圆木盘运行时 */
export interface ChainLogRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  readonly r: number;
  /** 初始位置（重置/验证对照） */
  readonly x0: number;
  readonly y0: number;
}

/** 1-12 动态圆木链运行时（两端固定锚点 + 圆木盘） */
export interface LogChainRuntime {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly logs: ChainLogRuntime[];
  /** 相邻节点链节长度（anchors[0]→logs[0]→…→logs[n-1]→anchors[1]） */
  readonly linkLen: readonly number[];
  /** 每段链绳是否已被划断（长度 logs.length + 1，与 linkLen 同序） */
  cutSegments: boolean[];
  /** 已激活（有段被割断后开始垂落；未激活时冻结在初始 W 位） */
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

/** 提示引导：cut 沿绳划线，tap 点按目标；ready=false 表示仍在等待时机 */
export type HintGuide =
  | {
      readonly kind: 'cut';
      readonly ready: boolean;
      readonly ax: number;
      readonly ay: number;
      readonly bx: number;
      readonly by: number;
      readonly l0: number;
    }
  | {
      readonly kind: 'tap';
      readonly ready: boolean;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    };

export interface BlowerRuntime {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly radius: number;
  readonly blowing: boolean;
}

export interface Cradle15DebrisDraw {
  kind: 'board' | 'column' | 'hinge';
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  settled: boolean;
}

interface Cradle23Draw {
  stage: string;
  ropesCut: readonly boolean[];
  candyX: number;
  candyY: number;
  candyRot: number;
  plankAngle: number;
  plankTilt: number;
  omX: number;
  omY: number;
  t: number;
  blowLT: number;
  blowRT: number;
  candyEaten: boolean;
  leaving: boolean;
  omCelebrate: boolean;
}

export interface Cradle15Draw {
  stage: string;
  ropesCut: readonly [boolean, boolean];
  pivotX: number;
  pivotY: number;
  delta: number;
  swayAngle: number;
  swayVel: number;
  broken: boolean;
  omX: number;
  omY: number;
  debris: readonly Cradle15DebrisDraw[];
}

export interface Blow17BalloonDraw {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  popped: boolean;
  lift: number;
}

export interface Blow17LogDraw {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  r: number;
  attached: boolean;
  gone: boolean;
}

export interface Blow17Draw {
  stage: 'idle' | 'active' | 'won' | 'failed';
  active: boolean;
  balloons: [Blow17BalloonDraw, Blow17BalloonDraw];
  candy: { x: number; y: number; vx: number; vy: number; rot: number };
  upper: Blow17LogDraw;
  lower: Blow17LogDraw;
  ropeLen: { balloons: [number, number]; candyUpper: number; upperLower: number };
  omX: number;
  omY: number;
  t: number;
  candyEaten: boolean;
}

export interface Relay18Draw {
  stage: 'idle' | 'relay' | 'won' | 'failed';
  ropesCut: [boolean, boolean];
  logX: number;
  logY: number;
  logRot: number;
  logGone: boolean;
  logCarriedBy: 'rotoA' | 'rotoB' | null;
  candyX: number;
  candyY: number;
  candyCarriedBy: 'rotoA' | 'rotoB' | null;
  omX: number;
  omY: number;
  omState: 'leaf' | 'falling' | 'carried' | 'bowl' | 'failed';
  omCarriedBy: 'rotoA' | 'rotoB' | null;
  rotoAX: number;
  rotoAY: number;
  rotoADir: number;
  rotoBX: number;
  rotoBY: number;
  rotoBDir: number;
  rotoACarrying: boolean;
  rotoBCarrying: boolean;
  candyEaten: boolean;
}

export interface Hang16Draw {
  stage: string;
  cut: readonly [boolean, boolean, boolean];
  omX: number;
  omY: number;
  omT: number;
}

export interface Net21Draw {
  stage: string;
  balloonsAlive: readonly boolean[];
  ropesCut?: readonly boolean[];
  balloonX: readonly number[];
  balloonY: readonly number[];
  logsX: readonly number[];
  logsY: readonly number[];
  logsRot: readonly number[];
  logsGone: readonly boolean[];
  logsFalling: readonly boolean[];
  logsT: readonly number[];
  candyDetached: boolean;
  candyX: number;
  candyY: number;
  carryT: number;
  omX: number;
  omY: number;
  omCelebrate: boolean;
  t: number;
  candyEaten: boolean;
  leaving: boolean;
}

interface Relay22Draw {
  stage: string;
  ropesCut: readonly boolean[];
  rotoAX: number;
  rotoAY: number;
  rotoADir: number;
  rotoBX: number;
  rotoBY: number;
  rotoBDir: number;
  candyX: number;
  candyY: number;
  candyRot: number;
  candyCarrier: 'A' | 'B' | null;
  logX: number;
  logY: number;
  logRot: number;
  logCarrier: 'B' | null;
  logGone: boolean;
  omX: number;
  omY: number;
  omCelebrate: boolean;
  candyEaten: boolean;
  leaving: boolean;
  t: number;
}

export interface DrawState {
  level: LevelDef;
  chapter: number;
  candyX: number;
  candyY: number;
  candyRot: number;
  candyVx: number;
  candyVy: number;
  candyVisible: boolean;
  ropes: readonly RopeRuntime[];
  stars: readonly StarRuntime[];
  remnants: readonly Remnant[];
  particles: readonly Particle[];
  floats: readonly FloatText[];
  trail: readonly TrailPoint[];
  planks: readonly PlankRuntime[];
  balloons: readonly BalloonRuntime[];
  covers: readonly CoverRuntime[];
  blowers: readonly BlowerRuntime[];
  cradle15?: Cradle15Draw | null;
  hang16?: Hang16Draw | null;
  blow17?: Blow17Draw | null;
  relay18?: Relay18Draw | null;
  carry19?: {
    stage: string;
    ropeCut: boolean;
    candyX: number;
    candyY: number;
    candyRot: number;
    candyCarriedBy: 'roto' | null;
    candyEaten: boolean;
    logX: number;
    logY: number;
    logRot: number;
    logCarriedBy: 'roto' | null;
    logResting: boolean;
    houseIntact: boolean;
    pieces: readonly {
      kind: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      angVel: number;
      halfLen: number;
      radius: number;
      resting: boolean;
      gone: boolean;
    }[];
    balloonX: number;
    balloonY: number;
    balloonVx: number;
    balloonVy: number;
    balloonFree: boolean;
    balloonReleased: boolean;
    balloonPopped: boolean;
    balloonGone: boolean;
    balloonWobbleT: number;
    omX: number;
    omY: number;
    omCelebrate: boolean;
    rotoX: number;
    rotoY: number;
    rotoVx: number;
    rotoVy: number;
    rotoCarrying: 'log' | 'candy' | null;
    rotoPhase: string;
  } | null;
  lift20?: {
    stage: string;
    ropeCut: boolean;
    blown: boolean;
    blowT: number;
    candyX: number;
    candyY: number;
    balloonsAlive: readonly boolean[];
    balloonPopT: readonly number[];
    balloonX: readonly number[];
    balloonY: readonly number[];
    omCelebrate: boolean;
    rotoX: number;
    rotoY: number;
    rotoDir: number;
    candyEaten: boolean;
  } | null;
  net21?: Net21Draw | null;
  relay22?: Relay22Draw | null;
  cradle23?: Cradle23Draw | null;
  claw24?: {
    stage: string;
    ropeCut: boolean;
    blown: boolean;
    blowT: number;
    candyX: number;
    candyY: number;
    candyVx: number;
    candyVy: number;
    candyRot: number;
    carried: boolean;
    logX: number;
    logY: number;
    logVx: number;
    logVy: number;
    logRot: number;
    logUnlocked: boolean;
    rotoX: number;
    rotoY: number;
    rotoDir: number;
    rotoTargetX: number;
    rotoMoving: boolean;
    rotoCarrying: boolean;
    rotoAutoReturn: boolean;
    omX: number;
    omY: number;
    t: number;
    candyEaten: boolean;
    leaving: boolean;
    omCelebrate: boolean;
  } | null;
  roto: RotoRuntime | null;
  discs: readonly DiscDef[];
  /** 运行时团仔嘴位置（mouthMotion 可移动） */
  mouthX: number;
  mouthY: number;
  /** 红绳活跃状态（与 level.redRopes 同序） */
  redRopeActive: readonly boolean[];
  logs: readonly LogRuntime[];
  swingLogCut?: readonly boolean[];
  swingLogGone?: readonly boolean[];
  logChains: readonly LogChainRuntime[];
  extraCandyList: readonly ExtraCandyRuntime[];
  patrols: readonly PatrolRuntime[];
  movers: readonly MoverRuntime[];
  spareAvailable: boolean;
  spareUsed: boolean;
  banner: Banner | null;
  /** 第 20 轮：首屏资源等待超时后放行程序化 fallback，避免一直停在加载画面 */
  loadingTimedOut: boolean;
  phase: Phase;
  levelStatus: LevelStatus;
  levelStars: number;
  clovers: readonly { readonly x: number; readonly y: number; readonly collected: boolean; readonly phase: number }[];
  attempts: number;
  time: number;
  shake: number;
  flash: number;
  flashKind: FlashKind;
  mouthEat: number;
  /** 失败后短暂保留的失落表情窗（纯视觉，不影响自动重开时序） */
  sadTimer: number;
  pointerActive: boolean;
  hintGuide: HintGuide | null;
  tutorialGuide: HintGuide | null;
  tutorialLabel: string;
  /** 时间冻结剩余秒数（>0 时绘制淡冰蓝蒙版与倒计时标签） */
  freezeLeft: number;
  /** 魔法手已武装（糖果周围绘制金色虚线圆环） */
  handArmed: boolean;
  /** 魔法手抓取中（金色圆环 + 剩余时间进度弧） */
  handGrabbing: boolean;
  /** 魔法手本次抓取已按住秒数 */
  handHold: number;
}

export interface CameraBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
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
  /** 竖屏相机模式：可见世界窗口为 viewX/viewY/viewW/viewH，世界坐标仍为 1280×900 */
  readonly portrait: boolean;
  readonly viewX: number;
  readonly viewY: number;
  readonly viewW: number;
  readonly viewH: number;
}

export const TRAIL_LIFE = 0.18;

const TAU = Math.PI * 2;
const FONT_STACK =
  '"Trebuchet MS", "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", ui-rounded, system-ui, sans-serif';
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
const FIBER_COLORS: readonly [string, string] = ['#8f6533', '#f2d9a4'];
/** 所有绳子统一使用原版细棕绳色系（第 36 轮：压暗主体、收细高光），不按索引切换颜色 */
const ROPE_COLORS = [
  { outline: '#2f2010', base: '#6b4a2a', dark: '#4e3520', light: '#b78b52' },
] as const;
const STAR_PX = new Float64Array(10);
const STAR_PY = new Float64Array(10);

/** 按视口尺寸算舞台布局：竖屏用手机相机（按关卡包围盒取景、填满安全区），横向/回退模式等比 contain 1280×900 */
export function computeLayout(
  width: number,
  height: number,
  bounds?: CameraBounds | null,
  forceLandscape = false,
  uiTop = 0,
  uiBottom = 0,
): StageLayout {
  if (!forceLandscape && height > width) {
    // 顶部 HUD/顶栏 + 底部道具栏安全区：只压缩可用高度，内容取景在安全区之间垂直居中
    // （uiTop=0 / uiBottom=0 时与原布局逐像素一致）
    const safeTop = Math.max(0, Math.min(uiTop, height * 0.45));
    const safeBottom = Math.max(0, Math.min(uiBottom, height - safeTop - 120));
    const availH = Math.max(1, height - safeTop - safeBottom);
    const aspect = width / availH;
    const b = bounds ?? { minX: 320, minY: 60, maxX: 960, maxY: 870 };
    const pad = 22;
    const contentW = Math.max(1, b.maxX - b.minX);
    const contentH = Math.max(1, b.maxY - b.minY);
    const viewW = Math.max(600, contentW + pad * 2, (contentH + pad * 2) * aspect);
    const viewH = viewW / aspect;
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const viewX = cx - viewW / 2;
    const viewY = cy - viewH / 2;
    const scale = Math.max(0.05, Math.min(width / viewW, availH / viewH));
    const originX = (width - viewW * scale) / 2 - viewX * scale;
    const originY = safeTop + (availH - viewH * scale) / 2 - viewY * scale;
    return {
      width,
      height,
      scale,
      originX,
      originY,
      stageW: STAGE_WIDTH * scale,
      stageH: STAGE_HEIGHT * scale,
      landscape: false,
      portrait: true,
      viewX,
      viewY,
      viewW,
      viewH,
    };
  }
  const landscape = width >= height;
  let topInset: number;
  let bottomInset: number;
  let sideInset: number;
  if (!landscape) {
    if (width / height > 0.62) {
      topInset = 96;
      bottomInset = 64;
      sideInset = 4;
    } else {
      topInset = 118;
      bottomInset = 74;
      sideInset = 4;
    }
  } else if (height < 520) {
    topInset = 88;
    bottomInset = 6;
    sideInset = 8;
  } else {
    topInset = 68;
    bottomInset = 18;
    sideInset = 16;
  }
  // 顶部 HUD 安全区（横屏 contain）：抬高顶边距并保留至少 120px 舞台高度
  if (uiTop > 0) {
    const safe = Math.min(uiTop, Math.max(0, height - bottomInset - 120));
    topInset = Math.max(topInset, safe);
  }
  // 底部道具栏安全区（横屏 contain）：抬高底边距并保留至少 120px 舞台高度（uiBottom=0 时与原逻辑一致）
  const safeBottom = uiBottom > 0 ? Math.max(0, Math.min(uiBottom, height - topInset - 120)) : 0;
  const effectiveBottom = Math.max(bottomInset, safeBottom);
  const availW = Math.max(80, width - sideInset * 2);
  const availH = Math.max(120, height - topInset - effectiveBottom);
  const scale = Math.max(0.05, Math.min(availW / STAGE_WIDTH, availH / STAGE_HEIGHT));
  const stageW = STAGE_WIDTH * scale;
  const stageH = STAGE_HEIGHT * scale;
  const originX = (width - stageW) / 2;
  const originY = topInset + (availH - stageH) / 2;
  return {
    width,
    height,
    scale,
    originX,
    originY,
    stageW,
    stageH,
    landscape,
    portrait: false,
    viewX: 0,
    viewY: 0,
    viewW: STAGE_WIDTH,
    viewH: STAGE_HEIGHT,
  };
}

/** 绳的折线采样：锚点 → 目标 8 段（松弛时向下垂一点，绷紧时是直线） */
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

function hash01(i: number, seed: number): number {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** 第 27 轮：Catmull-Rom 采样平滑叶缘，绘制圆润草块轮廓（仅视觉，不改碰撞 points） */
function smoothLeafPoints(points: readonly { readonly x: number; readonly y: number }[], samplesPerSeg = 6): { x: number; y: number }[] {
  if (points.length < 3) return points.map((p) => ({ x: p.x, y: p.y }));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < samplesPerSeg; k++) {
      const t = k / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  const last = points[points.length - 1];
  out.push({ x: last.x, y: last.y });
  return out;
}

/** 第 33 轮：圆头草块叶荚轮廓（直段两侧带浅叶瓣起伏 + 两端半圆），与 27 轮草块风格统一 */
function traceLeafPod(ctx: CanvasRenderingContext2D, straightHalf: number, r: number, lobes: number): void {
  const steps = Math.max(18, lobes * 8);
  const bumpAt = (t: number): number => Math.pow(Math.abs(Math.sin(t * Math.PI * lobes)), 1.5) * r * 0.1 * Math.sin(Math.PI * t);
  const capSteps = 12;
  ctx.beginPath();
  ctx.moveTo(-straightHalf, -r);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    ctx.lineTo(-straightHalf + 2 * straightHalf * t, -r - bumpAt(t));
  }
  for (let i = 1; i <= capSteps; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / capSteps;
    ctx.lineTo(straightHalf + Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = 1; i <= steps; i++) {
    const t = 1 - i / steps;
    ctx.lineTo(-straightHalf + 2 * straightHalf * t, r + bumpAt(t));
  }
  for (let i = 1; i < capSteps; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / capSteps;
    ctx.lineTo(-straightHalf + Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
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

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.2);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.restore();
}

export class CanvasRenderer {
  readonly canvas: HTMLCanvasElement;
  layout: StageLayout;

  private readonly c2d: CanvasRenderingContext2D;
  private readonly bg: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly rx = new Float64Array(9);
  private readonly ry = new Float64Array(9);
  private readonly hx = new Float64Array(9);
  private readonly hy = new Float64Array(9);
  private dpr = 1;
  private bgKey = '';
  private cameraBounds: CameraBounds | null = null;
  private forceLandscape = false;
  private uiTopInset = 0;
  private uiBottomInset = 0;

  /**
   * 关卡相机包围盒（竖屏取景用，世界坐标 1280×900 不变）；
   * uiTop / uiBottom 为顶部 HUD/顶栏与底部道具栏安全区 CSS px
   */
  setLevelBounds(bounds: CameraBounds | null, uiTop = 0, uiBottom = 0): void {
    this.cameraBounds = bounds;
    this.uiTopInset = Math.max(0, uiTop);
    this.uiBottomInset = Math.max(0, uiBottom);
    if (this.layout.width > 1 || this.layout.height > 1) {
      this.layout = computeLayout(
        this.layout.width,
        this.layout.height,
        this.cameraBounds,
        this.forceLandscape,
        this.uiTopInset,
        this.uiBottomInset,
      );
    }
  }

  /** 桌面 ?layout=landscape 回退旧版 1280×900 横向舞台 */
  setForceLandscape(flag: boolean): void {
    this.forceLandscape = flag;
    if (this.layout.width > 1 || this.layout.height > 1) {
      this.layout = computeLayout(
        this.layout.width,
        this.layout.height,
        this.cameraBounds,
        this.forceLandscape,
        this.uiTopInset,
        this.uiBottomInset,
      );
    }
  }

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
  }

  /** 把舞台叠层插到 WebGL 画布之后、外壳 HUD / 面板之前 */
  attach(after: HTMLCanvasElement): void {
    const parent = after.parentElement;
    if (!parent) return;
    parent.insertBefore(this.canvas, after.nextSibling);
    const title = parent.querySelector<HTMLElement>('.gs-title');
    if (title) {
      title.style.color = '#fff7d6';
      title.style.textShadow = '0 2px 0 rgba(20,44,16,0.95), 0 0 12px rgba(10,30,10,0.7)';
    }
    const toast = parent.querySelector<HTMLElement>('.gs-toast');
    if (toast) {
      toast.style.color = '#fff7d6';
      toast.style.textShadow = '0 2px 0 rgba(20,44,16,0.95), 0 0 10px rgba(10,30,10,0.7)';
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
    this.layout = computeLayout(w, h, this.cameraBounds, this.forceLandscape, this.uiTopInset, this.uiBottomInset);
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

  /** 第 20 轮：首屏资源尚未就绪时显示加载中画面，避免进入关卡先闪出旧程序化 fallback */
  private drawLoadingScreen(progress: number): void {
    const ctx = this.c2d;
    const dpr = this.dpr;
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#a9e0f4');
    bg.addColorStop(0.55, '#d7f0c3');
    bg.addColorStop(1, '#6fb75a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(96, 168, 88, 0.55)';
    ctx.beginPath();
    ctx.ellipse(w * 0.28, h * 0.96, w * 0.55, h * 0.18, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(126, 190, 105, 0.5)';
    ctx.beginPath();
    ctx.ellipse(w * 0.78, h * 0.99, w * 0.5, h * 0.17, 0, 0, TAU);
    ctx.fill();

    const cx = w / 2;
    const cy = h / 2 - 8;
    const cardW = Math.min(236, w * 0.72);
    const cardH = 128;
    ctx.save();
    roundRectPath(ctx, cx - cardW / 2, cy - cardH / 2 + 8, cardW, cardH, 22);
    ctx.fillStyle = 'rgba(28, 78, 46, 0.18)';
    ctx.fill();
    roundRectPath(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 22);
    const cardGrad = ctx.createLinearGradient(0, cy - cardH / 2, 0, cy + cardH / 2);
    cardGrad.addColorStop(0, '#fffdf2');
    cardGrad.addColorStop(1, '#f5e9c8');
    ctx.fillStyle = cardGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#6b4a2b';
    ctx.stroke();
    ctx.restore();

    const spin = (performance.now() / 1000) * 3.6;
    const ringR = 22;
    ctx.save();
    ctx.translate(cx, cy - 24);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(107, 74, 43, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#2f8a56';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, spin, spin + Math.PI * 1.35);
    ctx.stroke();
    ctx.restore();

    const barW = cardW - 56;
    const barH = 10;
    const barX = cx - barW / 2;
    const barY = cy + 16;
    ctx.save();
    roundRectPath(ctx, barX, barY, barW, barH, 5);
    ctx.fillStyle = 'rgba(107, 74, 43, 0.16)';
    ctx.fill();
    const clamped = Math.max(0, Math.min(1, progress));
    if (clamped > 0) {
      roundRectPath(ctx, barX, barY, Math.max(barH, barW * clamped), barH, 5);
      ctx.fillStyle = '#3b9b63';
      ctx.fill();
    }
    ctx.fillStyle = '#4a3a25';
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('美术资源加载中…', cx, cy + 42);
    ctx.restore();
  }

  draw(state: DrawState): void {
    if (state.phase === 'intro' && !state.loadingTimedOut && !isLevelArtSettled(state.level)) {
      this.drawLoadingScreen(levelArtProgress(state.level));
      return;
    }
    const ctx = this.c2d;
    const layout = this.layout;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, 0, 0);

    ctx.setTransform(dpr * layout.scale, 0, 0, dpr * layout.scale, dpr * layout.originX, dpr * layout.originY);
    ctx.save();
    if (!layout.portrait) {
      roundRectPath(ctx, 0, 0, STAGE_WIDTH, STAGE_HEIGHT, 28);
      ctx.clip();
    }

    if (state.shake > 0.001) {
      const amount = state.shake * state.shake * 9;
      ctx.translate((Math.random() - 0.5) * 2 * amount, (Math.random() - 0.5) * 2 * amount);
    }

    this.drawBackdrop(ctx, state.time, state.chapter);
    this.drawWater(ctx, state);
    this.drawLeaves(ctx, state);
    this.drawPlanks(ctx, state);
    this.drawDiscs(ctx, state);
    this.drawLogs(ctx, state);
    this.drawLogChains(ctx, state);
    this.drawMovers(ctx, state);
    if (state.level.code === '1-15' && state.cradle15) this.drawCradle15(ctx, state);
    if (state.level.code === '1-16' && state.hang16) this.drawHang16(ctx, state);
    if (state.level.code === '1-17' && state.blow17) this.drawBlow17(ctx, state);
    if (state.level.code === '1-18' && state.relay18) this.drawRelay18(ctx, state);
    if (state.level.code === '1-19' && state.carry19) this.drawCarry19(ctx, state);
    if (state.level.code === '1-20' && state.lift20) this.drawLift20(ctx, state);
    if (state.level.code === '1-21' && state.net21) this.drawNet21(ctx, state);
    if (state.level.code === '1-22' && state.relay22) this.drawRelay22(ctx, state);
    if (state.level.code === '1-23' && state.cradle23) this.drawCradle23(ctx, state);
    if (state.level.code === '1-24' && state.claw24) this.drawClaw24(ctx, state);
    this.drawBlowers(ctx, state);
    this.drawCovers(ctx, state);
    this.drawRemnants(ctx, state);
    this.drawRopes(ctx, state);
    this.drawRedRopes(ctx, state);

    for (const rope of state.ropes) {
      const dx = state.candyX - rope.ax;
      const dy = state.candyY - rope.ay;
      const taut = !rope.cut && Math.hypot(dx, dy) > rope.l0 * 1.02;
      this.drawAnchor(ctx, rope.ax, rope.ay, taut);
    }
    for (const plank of state.planks) {
      if (plank.leftPeg) this.drawAnchor(ctx, plank.leftPeg.x, plank.leftPeg.y, false);
      if (plank.rightPeg) this.drawAnchor(ctx, plank.rightPeg.x, plank.rightPeg.y, false);
    }

    if (state.level.code === '1-14') this.drawSwing14Ropes(ctx, state);
    this.drawBalloons(ctx, state);
    this.drawBalloonHints(ctx, state);
    this.drawPatrols(ctx, state);
    this.drawCarrierRig(ctx, state);

    for (const star of state.stars) {
      if (!star.collected) this.drawStar(ctx, star, state.time);
    }
    this.drawClovers(ctx, state);

    if (state.roto && state.roto.mode !== 'candy') {
      this.drawRoto(ctx, state, state.roto);
    } else {
      this.drawBuddy(ctx, state);
    }

    if (state.spareAvailable && state.candyVisible && state.phase === 'playing') {
      this.drawSpareHint(ctx, state);
    }
    if (state.candyVisible) this.drawCandy(ctx, state);
    if (state.candyVisible) {
      for (const extra of state.extraCandyList) {
        this.drawCandyAt(ctx, extra.x, extra.y, extra.rot);
      }
    }
    // 1-11 糖果模式：Roto 画在糖果之上，让小脚自然压住糖果顶部（紧抓感）
    if (state.roto && state.roto.mode === 'candy') {
      this.drawRoto(ctx, state, state.roto);
    }

    this.drawParticles(ctx, state.particles);
    this.drawFloats(ctx, state.floats);
    this.drawTrail(ctx, state);
    if (state.hintGuide && state.phase === 'playing') this.drawHintGuide(ctx, state);
    if (state.tutorialGuide && (state.phase === 'playing' || state.phase === 'intro') && !state.hintGuide) {
      this.drawTutorialGuide(ctx, state);
    }

    if (state.freezeLeft > 0) this.drawFreezeOverlay(ctx, state);
    if (state.phase === 'playing' && (state.handArmed || state.handGrabbing)) {
      this.drawHandFeedback(ctx, state);
    }

    if (state.flash > 0 && state.flashKind !== 'none') {
      ctx.fillStyle =
        state.flashKind === 'fail'
          ? `rgba(255,77,94,${(state.flash * 0.22).toFixed(3)})`
          : `rgba(255,232,150,${(state.flash * 0.2).toFixed(3)})`;
      ctx.fillRect(-40, -40, STAGE_WIDTH + 80, STAGE_HEIGHT + 80);
    }

    if (state.banner) this.drawBanner(ctx, state.banner, state);
    ctx.restore();
  }

  /** 时间冻结：可见舞台范围的淡冰蓝蒙版 + 霜色边框/四角 + 剩余秒数标签（原创轻量视觉） */
  private drawFreezeOverlay(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const layout = this.layout;
    const vx = layout.portrait ? layout.viewX : 0;
    const vy = layout.portrait ? layout.viewY : 0;
    const vw = layout.portrait ? layout.viewW : STAGE_WIDTH;
    const vh = layout.portrait ? layout.viewH : STAGE_HEIGHT;
    ctx.save();
    ctx.fillStyle = 'rgba(120, 200, 255, 0.13)';
    ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeStyle = 'rgba(180, 232, 255, 0.58)';
    ctx.lineWidth = 7;
    ctx.strokeRect(vx + 4, vy + 4, vw - 8, vh - 8);
    // 四角霜花短线
    ctx.strokeStyle = 'rgba(235, 250, 255, 0.82)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    const corner = Math.min(46, Math.min(vw, vh) * 0.08);
    const corners: readonly [number, number, number, number][] = [
      [vx + 14, vy + 14, 1, 1],
      [vx + vw - 14, vy + 14, -1, 1],
      [vx + 14, vy + vh - 14, 1, -1],
      [vx + vw - 14, vy + vh - 14, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * corner);
      ctx.moveTo(cx + sx * corner * 0.55, cy + sy * 12);
      ctx.lineTo(cx + sx * 12, cy + sy * 12);
      ctx.lineTo(cx + sx * 12, cy + sy * corner * 0.55);
      ctx.stroke();
    }
    const label = `冻结 ${state.freezeLeft.toFixed(1)}s`;
    ctx.font = `800 26px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    const lw = tw + 42;
    const lh = 44;
    const lx = vx + vw / 2 - lw / 2;
    const offset = layout.portrait ? Math.min(190, vh * 0.15) : Math.min(120, vh * 0.14);
    const ly = vy + offset;
    roundRectPath(ctx, lx, ly, lw, lh, 22);
    ctx.fillStyle = 'rgba(22, 68, 108, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 234, 255, 0.92)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ecf9ff';
    ctx.fillText(label, vx + vw / 2, ly + lh / 2 + 1);
    ctx.restore();
  }

  /** 魔法手反馈：武装时糖果周围金色虚线圆环，抓取时实线圆环 + 剩余时长进度弧 */
  private drawHandFeedback(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const cx = state.candyX;
    const cy = state.candyY;
    const r = 56;
    ctx.save();
    if (state.handGrabbing) {
      const remain = clamp(1 - state.handHold / 3.0, 0, 1);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * remain);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 84, 31, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 9, 0, TAU);
      ctx.stroke();
    } else if (state.handArmed) {
      const pulse = 0.75 + 0.25 * Math.sin(state.time * 5.2);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.setLineDash([16, 11]);
      ctx.lineDashOffset = -state.time * 42;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(232, 84, 31, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 9, 0, TAU);
      ctx.stroke();
    }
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

    const page = ctx.createLinearGradient(0, 0, w * 0.3, h);
    page.addColorStop(0, '#173d2b');
    page.addColorStop(0.55, '#123224');
    page.addColorStop(1, '#0c241a');
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.18, h * 0.12, 0, w * 0.18, h * 0.12, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(140,214,130,0.12)');
    glow.addColorStop(1, 'rgba(140,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 46; i++) {
      const x = hash01(i * 1.7 + 0.3, 7.3) * w;
      const y = hash01(i * 2.9 + 1.1, 9.7) * h;
      const r = 6 + hash01(i * 3.1, 11.3) * 16;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(8,26,16,0.16)' : 'rgba(150,220,140,0.045)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.7, hash01(i, 5.5) * Math.PI, 0, TAU);
      ctx.fill();
    }

    // 手机横屏左右留白处的柔和提示
    if (layout.landscape && h < 520 && layout.originX > 90) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,247,214,0.72)';
      ctx.font = `700 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('横屏游玩', layout.originX * 0.5, h * 0.55);
      ctx.fillText('横屏游玩', w - layout.originX * 0.5, h * 0.55);
      ctx.restore();
    }
  }

  // ---------- 舞台内背景 ----------

  private drawBackdrop(ctx: CanvasRenderingContext2D, time: number, chapter = 1): void {
    if (chapter === 2) {
      this.drawDesertBackdrop(ctx, time);
      return;
    }
    const layout = this.layout;
    if (bgSlopeImage.complete && bgSlopeImage.naturalWidth > 0) {
      if (layout.portrait) {
        // 竖屏相机：背景以 cover 等比裁切铺满可见窗口，不拉伸变形
        const imgAspect = bgSlopeImage.naturalWidth / Math.max(1, bgSlopeImage.naturalHeight);
        const viewAspect = layout.viewW / Math.max(1, layout.viewH);
        let dw = layout.viewW;
        let dh = layout.viewH;
        let dx = layout.viewX;
        let dy = layout.viewY;
        if (imgAspect > viewAspect) {
          dh = layout.viewH;
          dw = dh * imgAspect;
          dx = layout.viewX + (layout.viewW - dw) / 2;
        } else {
          dw = layout.viewW;
          dh = dw / imgAspect;
          dy = layout.viewY + (layout.viewH - dh) / 2;
        }
        // 第 31 轮：1-6 顶部 HUD 安全区使取景窗口下移，画布顶部会露出暗色页底；
        // 用背景图顶部边缘行向上无缝拉伸补齐，让天空延伸到 HUD 后方（安全区功能不变）。
        const topWorld = layout.originY > 0 ? -layout.originY / layout.scale : layout.viewY;
        const gapTop = dy - topWorld;
        if (gapTop > 0.5) {
          const srcW = bgSlopeImage.naturalWidth;
          let sx = ((layout.viewX - dx) / dw) * srcW;
          let sw = (layout.viewW / dw) * srcW;
          sx = Math.max(0, Math.min(srcW - 1, sx));
          sw = Math.max(1, Math.min(srcW - sx, sw));
          ctx.drawImage(bgSlopeImage, sx, 0, sw, 1, layout.viewX, topWorld, layout.viewW, gapTop + 0.5);
        }
        ctx.drawImage(bgSlopeImage, dx, dy, dw, dh);
        // 第 42 轮：1-6 底部道具栏安全区使取景窗口上移，画布底部会露出暗色页底；
        // 用背景图底部边缘行向下无缝拉伸补齐（仅在存在底部安全区时生效）。
        const bottomWorld = (layout.height - layout.originY) / layout.scale;
        const gapBottom = bottomWorld - (dy + dh);
        if (gapBottom > 0.5) {
          const srcW = bgSlopeImage.naturalWidth;
          const srcH = bgSlopeImage.naturalHeight;
          let sx = ((layout.viewX - dx) / dw) * srcW;
          let sw = (layout.viewW / dw) * srcW;
          sx = Math.max(0, Math.min(srcW - 1, sx));
          sw = Math.max(1, Math.min(srcW - sx, sw));
          ctx.drawImage(bgSlopeImage, sx, Math.max(0, srcH - 1), sw, 1, layout.viewX, dy + dh - 0.5, layout.viewW, gapBottom + 1);
        }
      } else {
        ctx.drawImage(bgSlopeImage, 0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      }
      return;
    }

    if (layout.portrait) {
      // 图片回退：先铺满竖屏可见窗口（含顶部安全区），再由下方程序化背景覆盖世界范围
      const topWorld = layout.originY > 0 ? -layout.originY / layout.scale : layout.viewY;
      if (topWorld < layout.viewY) {
        ctx.fillStyle = '#8fd6ea';
        ctx.fillRect(layout.viewX, topWorld, layout.viewW, layout.viewY - topWorld + 0.5);
      }
      const grad = ctx.createLinearGradient(0, layout.viewY, 0, layout.viewY + layout.viewH);
      grad.addColorStop(0, '#8fd6ea');
      grad.addColorStop(0.5, '#c7e6a2');
      grad.addColorStop(0.78, '#c7e6a2');
      grad.addColorStop(1, '#3f7a32');
      ctx.fillStyle = grad;
      ctx.fillRect(layout.viewX, layout.viewY, layout.viewW, layout.viewH);
      // 底部安全区（同图片分支）：程序化背景兜底补草地色，避免露出暗色页底
      const bottomWorld = (layout.height - layout.originY) / layout.scale;
      const gapBottom = bottomWorld - (layout.viewY + layout.viewH);
      if (gapBottom > 0.5) {
        ctx.fillStyle = '#3f7a32';
        ctx.fillRect(layout.viewX, layout.viewY + layout.viewH, layout.viewW, gapBottom + 0.5);
      }
    }

    // 天空：青蓝 → 薄荷 → 暖奶油
    const sky = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    sky.addColorStop(0, '#8fd6ea');
    sky.addColorStop(0.42, '#bde9df');
    sky.addColorStop(0.72, '#dff3c6');
    sky.addColorStop(1, '#c7e6a2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 太阳柔光
    const sun = ctx.createRadialGradient(180, 130, 10, 180, 130, 360);
    sun.addColorStop(0, 'rgba(255,250,214,0.78)');
    sun.addColorStop(0.35, 'rgba(255,244,190,0.28)');
    sun.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, 760, 560);
    ctx.fillStyle = 'rgba(255,252,224,0.85)';
    ctx.beginPath();
    ctx.arc(180, 130, 46, 0, TAU);
    ctx.fill();

    // 斜射光柱
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#fffbe0';
    for (let i = 0; i < 4; i++) {
      const x0 = 120 + i * 250;
      ctx.beginPath();
      ctx.moveTo(x0, -20);
      ctx.lineTo(x0 + 110, -20);
      ctx.lineTo(x0 + 330, STAGE_HEIGHT + 20);
      ctx.lineTo(x0 + 150, STAGE_HEIGHT + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 远山 / 树丛剪影
    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer === 0 ? 'rgba(112,178,130,0.42)' : 'rgba(84,150,104,0.5)';
      ctx.beginPath();
      ctx.moveTo(-20, 520 + layer * 60);
      for (let x = -20; x <= STAGE_WIDTH + 40; x += 80) {
        const y = 470 + layer * 60 + Math.sin(x * 0.008 + layer * 2.1) * 46 + Math.sin(x * 0.021 + layer) * 18;
        ctx.quadraticCurveTo(x + 40, y - 46, x + 80, y);
      }
      ctx.lineTo(STAGE_WIDTH + 40, STAGE_HEIGHT);
      ctx.lineTo(-20, STAGE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 左侧树干与藤蔓（低对比背景）
    ctx.save();
    const trunk = ctx.createLinearGradient(0, 0, 120, 0);
    trunk.addColorStop(0, 'rgba(72,52,28,0.55)');
    trunk.addColorStop(1, 'rgba(72,52,28,0)');
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(74, 0);
    ctx.quadraticCurveTo(58, 300, 96, 620);
    ctx.quadraticCurveTo(120, 780, 80, STAGE_HEIGHT);
    ctx.lineTo(0, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();
    // 右侧树干
    const trunkR = ctx.createLinearGradient(STAGE_WIDTH, 0, STAGE_WIDTH - 110, 0);
    trunkR.addColorStop(0, 'rgba(72,52,28,0.5)');
    trunkR.addColorStop(1, 'rgba(72,52,28,0)');
    ctx.fillStyle = trunkR;
    ctx.beginPath();
    ctx.moveTo(STAGE_WIDTH, 0);
    ctx.lineTo(STAGE_WIDTH - 64, 0);
    ctx.quadraticCurveTo(STAGE_WIDTH - 50, 320, STAGE_WIDTH - 92, 600);
    ctx.quadraticCurveTo(STAGE_WIDTH - 118, 780, STAGE_WIDTH - 78, STAGE_HEIGHT);
    ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();
    // 垂藤
    ctx.strokeStyle = 'rgba(52,110,52,0.42)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const x = 140 + i * 240 + Math.sin(i * 2.1) * 30;
      const len = 150 + (i % 3) * 70;
      const sway = Math.sin(time * 0.7 + i) * 10;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.quadraticCurveTo(x + sway, len * 0.55, x + sway * 1.4, len);
      ctx.stroke();
      ctx.fillStyle = 'rgba(86,158,72,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + sway * 1.4, len + 4, 13, 7, 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 漂浮花粉光点
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const bx = hash01(i * 1.3 + 0.2, 21.1) * STAGE_WIDTH;
      const by = 80 + hash01(i * 2.7 + 0.6, 23.3) * 700;
      const px = bx + Math.sin(time * 0.5 + i * 1.7) * 22;
      const py = by + Math.cos(time * 0.4 + i * 0.9) * 16;
      const a = 0.16 + 0.14 * (0.5 + 0.5 * Math.sin(time * 1.6 + i * 2.3));
      ctx.fillStyle = `rgba(255,250,210,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + (i % 3), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 草地地面（GROUND_Y 起）
    const soil = ctx.createLinearGradient(0, GROUND_Y - 40, 0, STAGE_HEIGHT);
    soil.addColorStop(0, 'rgba(126,196,86,0)');
    soil.addColorStop(0.25, 'rgba(118,190,80,0.9)');
    soil.addColorStop(0.55, '#6fb24a');
    soil.addColorStop(1, '#3f7a32');
    ctx.fillStyle = soil;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 6);
    for (let x = 0; x <= STAGE_WIDTH; x += 24) {
      const y = GROUND_Y - 8 + Math.sin(x * 0.014) * 7 + Math.sin(x * 0.037) * 3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
    ctx.lineTo(0, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,84,30,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= STAGE_WIDTH; x += 24) {
      const y = GROUND_Y - 8 + Math.sin(x * 0.014) * 7 + Math.sin(x * 0.037) * 3;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(46,102,34,0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const gx = 16 + hash01(i * 1.9 + 0.4, 31.7) * (STAGE_WIDTH - 32);
      const gh = 12 + hash01(i * 2.3, 33.1) * 16;
      const lean = (hash01(i * 3.1, 35.9) - 0.5) * 12;
      ctx.beginPath();
      ctx.moveTo(gx, GROUND_Y + 6);
      ctx.quadraticCurveTo(gx + lean * 0.5, GROUND_Y + 6 - gh * 0.6, gx + lean, GROUND_Y + 6 - gh);
      ctx.stroke();
    }
  }

  /** 第 2 章：原创程序化沙漠大坝峡谷背景（1280×900 世界坐标，暖桃/赭红/奶油色） */
  private drawDesertBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
    const layout = this.layout;
    const topWorld = layout.originY > 0 ? -layout.originY / layout.scale : Math.min(0, layout.viewY);
    if (topWorld < 0) {
      ctx.fillStyle = '#8fd6e6';
      ctx.fillRect(0, topWorld, STAGE_WIDTH, -topWorld + 1);
    }

    // 天空：浅青蓝 → 奶油暖米黄光带
    const sky = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    sky.addColorStop(0, '#8fd6e6');
    sky.addColorStop(0.3, '#c2e4dd');
    sky.addColorStop(0.5, '#f7e8c8');
    sky.addColorStop(0.68, '#ffe2b0');
    sky.addColorStop(1, '#d99a7a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    const poly = (points: readonly (readonly number[])[], fill: string): void => {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const ridge = (points: readonly (readonly number[])[], color: string, width: number): void => {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    };

    // 地平线暖光与雾化日轮
    const glow = ctx.createRadialGradient(640, 520, 20, 640, 520, 560);
    glow.addColorStop(0, 'rgba(255,244,214,0.78)');
    glow.addColorStop(0.4, 'rgba(255,226,176,0.34)');
    glow.addColorStop(1, 'rgba(255,226,176,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 100, STAGE_WIDTH, 740);
    ctx.fillStyle = 'rgba(255,248,226,0.7)';
    ctx.beginPath();
    ctx.arc(640, 468, 56, 0, TAU);
    ctx.fill();

    // 中部远处雾化岩柱 / 山影
    const pillars: readonly (readonly [number, number, number])[] = [
      [338, 74, 214],
      [438, 52, 154],
      [520, 44, 118],
      [760, 48, 130],
      [846, 62, 176],
      [940, 82, 222],
    ];
    for (let i = 0; i < pillars.length; i++) {
      const [px, pw, ph] = pillars[i];
      const baseY = 668;
      const topY = baseY - ph;
      const lean = (i % 2 === 0 ? -1 : 1) * pw * 0.12;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(201,124,98,0.34)' : 'rgba(217,154,122,0.36)';
      ctx.beginPath();
      ctx.moveTo(px - pw * 0.5, baseY);
      ctx.lineTo(px - pw * 0.36 + lean, baseY - ph * 0.76);
      ctx.lineTo(px - pw * 0.18 + lean, topY);
      ctx.lineTo(px + pw * 0.2 + lean, topY + ph * 0.06);
      ctx.lineTo(px + pw * 0.38 + lean, baseY - ph * 0.68);
      ctx.lineTo(px + pw * 0.5, baseY);
      ctx.closePath();
      ctx.fill();
      // 背光面
      ctx.fillStyle = 'rgba(112,52,78,0.18)';
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.06 + lean, topY + ph * 0.04);
      ctx.lineTo(px + pw * 0.2 + lean, topY + ph * 0.06);
      ctx.lineTo(px + pw * 0.38 + lean, baseY - ph * 0.68);
      ctx.lineTo(px + pw * 0.5, baseY);
      ctx.lineTo(px + pw * 0.12, baseY);
      ctx.closePath();
      ctx.fill();
      // 受光顶棱
      ctx.strokeStyle = 'rgba(255,226,176,0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - pw * 0.18 + lean, topY + 1);
      ctx.lineTo(px + pw * 0.2 + lean, topY + ph * 0.06 + 1);
      ctx.stroke();
    }

    // 远处大坝剪影（梯形坝体 + 扶壁分缝）
    ctx.fillStyle = 'rgba(201,124,98,0.32)';
    ctx.beginPath();
    ctx.moveTo(286, 672);
    ctx.lineTo(322, 592);
    ctx.lineTo(452, 574);
    ctx.lineTo(828, 574);
    ctx.lineTo(958, 592);
    ctx.lineTo(994, 672);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(112,52,78,0.16)';
    for (let i = 0; i < 7; i++) {
      const bx = 352 + i * 96;
      ctx.beginPath();
      ctx.moveTo(bx, 584);
      ctx.lineTo(bx + 26, 584);
      ctx.lineTo(bx + 34, 668);
      ctx.lineTo(bx - 8, 668);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,232,190,0.42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(452, 576);
    ctx.lineTo(828, 576);
    ctx.stroke();

    // 中景雾带
    const mist = ctx.createLinearGradient(0, 530, 0, 730);
    mist.addColorStop(0, 'rgba(247,232,200,0)');
    mist.addColorStop(0.45, 'rgba(255,232,190,0.52)');
    mist.addColorStop(1, 'rgba(247,232,200,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 530, STAGE_WIDTH, 200);

    // 左侧分层峡谷岩壁：浅桃远景 → 暖橙中景 → 赭红近景 → 暗紫红背光面
    poly(
      [[0, 0], [238, 0], [212, 92], [256, 168], [214, 268], [288, 358], [252, 468], [332, 558], [282, 678], [352, 780], [300, 900], [0, 900]],
      '#f1c9a5',
    );
    poly(
      [[256, 168], [214, 268], [288, 358], [252, 468], [332, 558], [282, 678], [352, 780], [300, 900], [0, 900], [0, 640], [150, 560], [92, 402], [174, 262]],
      'rgba(112,52,78,0.22)',
    );
    poly(
      [[0, 150], [154, 118], [188, 230], [132, 340], [218, 430], [172, 540], [248, 640], [202, 760], [262, 900], [0, 900]],
      '#d99a7a',
    );
    poly(
      [[0, 360], [98, 318], [138, 430], [88, 540], [168, 640], [132, 760], [184, 900], [0, 900]],
      '#c97c62',
    );
    poly(
      [[98, 318], [138, 430], [88, 540], [168, 640], [132, 760], [184, 900], [0, 900], [0, 700], [70, 610], [44, 468], [82, 398]],
      'rgba(86,38,64,0.38)',
    );
    ridge([[238, 0], [212, 92], [256, 168], [214, 268], [288, 358]], 'rgba(255,236,208,0.78)', 6);
    ridge([[154, 118], [188, 230], [132, 340], [218, 430], [172, 540], [248, 640]], 'rgba(255,226,188,0.62)', 5);
    ridge([[98, 318], [138, 430], [88, 540], [168, 640]], 'rgba(255,214,176,0.52)', 4);
    ridge([[46, 248], [118, 288], [86, 356]], 'rgba(255,238,214,0.34)', 3);
    ridge([[24, 504], [110, 548], [84, 604]], 'rgba(86,38,64,0.24)', 3);

    // 右侧分层峡谷岩壁（与左侧错落呼应）
    poly(
      [[1280, 0], [1044, 0], [1068, 104], [1020, 190], [1064, 290], [994, 382], [1032, 502], [958, 602], [1002, 712], [932, 812], [970, 900], [1280, 900]],
      '#f1c9a5',
    );
    poly(
      [[1020, 190], [1064, 290], [994, 382], [1032, 502], [958, 602], [1002, 712], [932, 812], [970, 900], [1280, 900], [1280, 630], [1134, 552], [1190, 410], [1104, 274]],
      'rgba(112,52,78,0.22)',
    );
    poly(
      [[1280, 132], [1122, 96], [1082, 222], [1146, 332], [1052, 432], [1102, 552], [1012, 662], [1068, 782], [1000, 900], [1280, 900]],
      '#d99a7a',
    );
    poly(
      [[1280, 332], [1182, 292], [1132, 422], [1192, 542], [1102, 662], [1152, 792], [1088, 900], [1280, 900]],
      '#c97c62',
    );
    poly(
      [[1182, 292], [1132, 422], [1192, 542], [1102, 662], [1152, 792], [1088, 900], [1280, 900], [1280, 720], [1212, 622], [1244, 486], [1202, 380]],
      'rgba(86,38,64,0.38)',
    );
    ridge([[1044, 0], [1068, 104], [1020, 190], [1064, 290], [994, 382]], 'rgba(255,236,208,0.74)', 6);
    ridge([[1122, 96], [1082, 222], [1146, 332], [1052, 432], [1102, 552], [1012, 662]], 'rgba(255,226,188,0.6)', 5);
    ridge([[1182, 292], [1132, 422], [1192, 542], [1102, 662]], 'rgba(255,214,176,0.5)', 4);
    ridge([[1226, 236], [1158, 278], [1190, 348]], 'rgba(255,238,214,0.32)', 3);
    ridge([[1248, 520], [1176, 562], [1202, 618]], 'rgba(86,38,64,0.24)', 3);

    // 峡谷地面 / 暖色岩层
    const floorY = Math.max(GROUND_Y - 26, 700);
    const floor = ctx.createLinearGradient(0, floorY - 20, 0, STAGE_HEIGHT);
    floor.addColorStop(0, '#d99a7a');
    floor.addColorStop(0.5, '#c97c62');
    floor.addColorStop(1, '#9e5c5c');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(0, floorY + 18);
    ctx.lineTo(214, floorY - 12);
    ctx.lineTo(432, floorY + 8);
    ctx.lineTo(640, floorY - 20);
    ctx.lineTo(882, floorY + 4);
    ctx.lineTo(1082, floorY - 16);
    ctx.lineTo(STAGE_WIDTH, floorY + 14);
    ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
    ctx.lineTo(0, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();
    poly([[0, floorY + 96], [332, floorY + 72], [538, floorY + 128], [268, floorY + 216], [0, floorY + 196]], 'rgba(241,201,165,0.34)');
    poly([[760, floorY + 106], [1080, floorY + 82], [1280, floorY + 124], [1280, floorY + 232], [1010, floorY + 204]], 'rgba(241,201,165,0.28)');
    poly([[402, floorY + 164], [690, floorY + 138], [856, floorY + 190], [610, floorY + 250]], 'rgba(86,38,64,0.22)');
    ridge(
      [[0, floorY + 18], [214, floorY - 12], [432, floorY + 8], [640, floorY - 20], [882, floorY + 4], [1082, floorY - 16], [STAGE_WIDTH, floorY + 14]],
      'rgba(255,226,188,0.55)',
      5,
    );
    ridge([[0, floorY + 132], [286, floorY + 112], [512, floorY + 158]], 'rgba(255,214,176,0.3)', 3);
    ridge([[792, floorY + 150], [1044, floorY + 124], [1280, floorY + 160]], 'rgba(86,38,64,0.24)', 3);

    // 缓慢上升的暖色尘埃 / 光点
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const seed = hash01(i * 1.73 + 0.5, 61.7);
      const speed = 9 + hash01(i * 2.11 + 0.2, 63.9) * 17;
      const cycle = 780;
      const baseX = 36 + hash01(i * 3.7 + 0.9, 67.3) * (STAGE_WIDTH - 72);
      const y = 860 - ((time * speed + seed * cycle) % cycle);
      const x = baseX + Math.sin(time * 0.55 + i * 1.9) * 24 + Math.sin(time * 0.23 + i * 0.7) * 11;
      const twinkle = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(time * 1.8 + i * 2.7));
      const r = 1.4 + hash01(i * 4.3 + 0.4, 69.1) * 2.6;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(255,244,214,${twinkle.toFixed(3)})`
          : `rgba(255,205,150,${twinkle.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 竖屏安全区兜底（保持与第一章相同的页底覆盖方式）
    const bottomWorld = (layout.height - layout.originY) / layout.scale;
    if (bottomWorld > STAGE_HEIGHT) {
      ctx.fillStyle = '#9e5c5c';
      ctx.fillRect(0, STAGE_HEIGHT - 0.5, STAGE_WIDTH, bottomWorld - STAGE_HEIGHT + 1);
    }
  }

  /** 第 2 章：深紫切角岩台 / 岩柱 / U 形岩槽（沿 leaf.points/kind/thickness 原几何绘制） */
  private drawRockLeaf(ctx: CanvasRenderingContext2D, leaf: LeafDef, seed: number): void {
    const pts = leaf.points;
    if (pts.length < 2) return;
    const thickness = leaf.thickness ?? 26;
    const kind = leaf.kind ?? 'leaf';
    const collide = leaf.collide !== false;
    const alpha = collide ? 1 : 0.86;
    const rnd = (n: number): number => hash01(seed * 1.37 + n * 2.19 + 0.3, 71.3 + n * 0.7);
    const trace = (shape: readonly { x: number; y: number }[]): void => {
      ctx.beginPath();
      ctx.moveTo(shape[0].x, shape[0].y);
      for (let i = 1; i < shape.length; i++) ctx.lineTo(shape[i].x, shape[i].y);
      ctx.closePath();
    };
    const traceLine = (shape: readonly { x: number; y: number }[]): void => {
      ctx.beginPath();
      ctx.moveTo(shape[0].x, shape[0].y);
      for (let i = 1; i < shape.length; i++) ctx.lineTo(shape[i].x, shape[i].y);
    };

    let body: { x: number; y: number }[] = [];
    let highlight: { x: number; y: number }[] = [];
    let trough: { x: number; y: number }[] | null = null;
    let troughRim: { x: number; y: number }[] | null = null;

    if (kind === 'wall') {
      if (leaf.centerline) {
        const ax = pts[0].x;
        const ay = pts[0].y;
        const bx = pts[1].x;
        const by = pts[1].y;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const h = Math.max(4, thickness / 2);
        const c = Math.min(h * 0.75, len * 0.24 + 2);
        const pt = (s: number, t: number): { x: number; y: number } => ({
          x: ax + ux * s + nx * t,
          y: ay + uy * s + ny * t,
        });
        body = [
          pt(-h, -h * 0.5),
          pt(-h + c, -h * 0.86),
          pt(len + h - c, -h * 0.86),
          pt(len + h, -h * 0.5),
          pt(len + h, h * 0.5),
          pt(len + h - c, h * 0.86),
          pt(-h + c, h * 0.86),
          pt(-h, h * 0.5),
        ];
        highlight = [pt(-h + c * 0.7, -h * 0.74), pt(len + h - c * 0.7, -h * 0.74)];
      } else {
        const side = leaf.side ?? 1;
        const x0 = pts[0].x;
        const yTop = Math.min(pts[0].y, pts[1].y);
        const yBot = Math.max(pts[0].y, pts[1].y);
        const xL = side >= 0 ? x0 : x0 - thickness;
        const xR = side >= 0 ? x0 + thickness : x0;
        const ch = Math.max(4, Math.min(thickness * 0.3, (yBot - yTop) * 0.18));
        body = [
          { x: xL + ch, y: yTop },
          { x: xR - ch, y: yTop },
          { x: xR, y: yTop + ch },
          { x: xR, y: yBot - ch },
          { x: xR - ch, y: yBot },
          { x: xL + ch, y: yBot },
          { x: xL, y: yBot - ch },
          { x: xL, y: yTop + ch },
        ];
        highlight = [
          { x: xL + ch, y: yTop + 1.5 },
          { x: xR - ch, y: yTop + 1.5 },
        ];
      }
    } else {
      const n = pts.length;
      const profile =
        leaf.thicknessProfile && leaf.thicknessProfile.length === n ? leaf.thicknessProfile : null;
      const bottomDef =
        leaf.bottomPoints && leaf.bottomPoints.length >= 2 ? leaf.bottomPoints : null;
      const top: { x: number; y: number }[] = [];
      const bottom: { x: number; y: number }[] = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        top.push({ x: p.x, y: p.y });
        const t = i / Math.max(1, n - 1);
        const taper = Math.sin(Math.PI * clamp(t, 0, 1));
        const th = profile ? Math.max(2, profile[i]) : thickness * (0.35 + 0.65 * Math.pow(taper, 0.6));
        bottom.push({ x: p.x, y: p.y + th });
      }
      if (bottomDef) {
        const customBottom = bottomDef.map((p) => ({ x: p.x, y: p.y }));
        body = top.concat([...customBottom].reverse());
        if (kind === 'bowl') {
          const innerBottom = customBottom.map((p) => ({
            x: p.x,
            y: p.y - Math.max(4, thickness * 0.18),
          }));
          trough = top
            .map((p) => ({ x: p.x, y: p.y + Math.max(5, thickness * 0.26) }))
            .concat([...innerBottom].reverse());
          troughRim = top.map((p) => ({ x: p.x, y: p.y + Math.max(5, thickness * 0.26) }));
        }
      } else {
        body = top.concat([...bottom].reverse());
        if (kind === 'bowl') {
          const innerBottom = bottom.map((p) => ({
            x: p.x,
            y: p.y - Math.max(4, thickness * 0.18),
          }));
          trough = top
            .map((p) => ({ x: p.x, y: p.y + Math.max(5, thickness * 0.26) }))
            .concat([...innerBottom].reverse());
          troughRim = top.map((p) => ({ x: p.x, y: p.y + Math.max(5, thickness * 0.26) }));
        }
      }
      highlight = top;
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    let minX = body[0].x;
    let maxX = body[0].x;
    let minY = body[0].y;
    let maxY = body[0].y;
    for (const p of body) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    // 1) 底部深色投影
    ctx.save();
    ctx.translate(5, 8);
    trace(body);
    ctx.fillStyle = 'rgba(31,16,36,0.34)';
    ctx.fill();
    ctx.restore();

    // 2) 暗紫体积渐变
    const g = ctx.createLinearGradient(minX, minY, maxX, maxY);
    g.addColorStop(0, '#5e3a65');
    g.addColorStop(0.48, '#4a2c55');
    g.addColorStop(1, '#3a2445');
    trace(body);
    ctx.fillStyle = g;
    ctx.fill();

    // 3) 切面 / 裂纹 / 斑点（裁剪在岩体轮廓内）
    ctx.save();
    trace(body);
    ctx.clip();
    // 受光切面（左上）与背光切面（右下）
    ctx.fillStyle = 'rgba(141,106,152,0.22)';
    ctx.beginPath();
    ctx.moveTo(minX, minY);
    ctx.lineTo(minX + spanX * 0.56, minY);
    ctx.lineTo(minX + spanX * 0.28, maxY);
    ctx.lineTo(minX, maxY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(31,16,36,0.24)';
    ctx.beginPath();
    ctx.moveTo(maxX, minY);
    ctx.lineTo(maxX, maxY);
    ctx.lineTo(minX + spanX * 0.72, maxY);
    ctx.lineTo(minX + spanX * 0.58, minY);
    ctx.closePath();
    ctx.fill();
    // 顶部暖高光带
    const topBand = ctx.createLinearGradient(0, minY, 0, minY + Math.min(spanY * 0.42, 22));
    topBand.addColorStop(0, 'rgba(201,160,192,0.42)');
    topBand.addColorStop(1, 'rgba(141,106,152,0)');
    ctx.fillStyle = topBand;
    ctx.fillRect(minX - 4, minY - 4, spanX + 8, Math.min(spanY * 0.42, 22) + 4);
    // 底部深色投影带
    const bottomShade = ctx.createLinearGradient(0, maxY - Math.min(spanY * 0.5, 26), 0, maxY);
    bottomShade.addColorStop(0, 'rgba(58,36,69,0)');
    bottomShade.addColorStop(1, 'rgba(27,14,34,0.5)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(minX - 4, maxY - Math.min(spanY * 0.5, 26), spanX + 8, Math.min(spanY * 0.5, 26) + 4);

    // U 形岩槽内壁
    if (trough) {
      trace(trough);
      ctx.fillStyle = 'rgba(58,36,69,0.58)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(31,16,36,0.45)';
      ctx.lineWidth = Math.max(2, thickness * 0.07);
      ctx.lineJoin = 'bevel';
      ctx.stroke();
    }

    // 切面棱线
    ctx.strokeStyle = 'rgba(141,106,152,0.28)';
    ctx.lineWidth = Math.max(1.5, thickness * 0.05);
    ctx.lineJoin = 'bevel';
    const facetCount = 2 + Math.floor(rnd(1) * 2);
    for (let k = 0; k < facetCount; k++) {
      const fx = minX + spanX * (0.18 + rnd(4 + k * 4) * 0.52);
      ctx.beginPath();
      ctx.moveTo(fx, minY + spanY * 0.08);
      ctx.lineTo(fx + spanX * (rnd(5 + k * 4) - 0.5) * 0.2, minY + spanY * 0.52);
      ctx.lineTo(fx + spanX * (rnd(6 + k * 4) - 0.5) * 0.26, maxY - spanY * 0.06);
      ctx.stroke();
    }
    // 裂纹
    ctx.strokeStyle = 'rgba(31,16,36,0.55)';
    ctx.lineWidth = Math.max(1.2, thickness * 0.045);
    const crackCount = 2 + Math.floor(rnd(2) * 2);
    for (let k = 0; k < crackCount; k++) {
      const cx = minX + spanX * (0.16 + rnd(30 + k * 5) * 0.68);
      const cy = minY + spanY * (0.2 + rnd(31 + k * 5) * 0.24);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (rnd(32 + k * 5) - 0.5) * spanX * 0.16, cy + spanY * 0.22);
      ctx.lineTo(cx + (rnd(33 + k * 5) - 0.5) * spanX * 0.24, cy + spanY * 0.48);
      ctx.stroke();
    }
    // 斑点
    const speckCount = 6 + Math.floor(rnd(3) * 4);
    for (let k = 0; k < speckCount; k++) {
      const px = minX + spanX * (0.1 + rnd(50 + k * 4) * 0.8);
      const py = minY + spanY * (0.14 + rnd(51 + k * 4) * 0.72);
      const r = 1.1 + rnd(52 + k * 4) * 2.3;
      ctx.fillStyle = k % 2 === 0 ? 'rgba(201,160,192,0.28)' : 'rgba(31,16,36,0.34)';
      ctx.beginPath();
      ctx.moveTo(px, py - r);
      ctx.lineTo(px + r, py);
      ctx.lineTo(px, py + r);
      ctx.lineTo(px - r, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4) 深色描边（切角棱角感）
    trace(body);
    ctx.strokeStyle = '#2c1737';
    ctx.lineWidth = Math.max(3, Math.min(5, thickness * 0.14));
    ctx.lineJoin = 'bevel';
    ctx.stroke();

    // 5) 顶面受光棱：暗紫过渡 + 暖高光
    if (highlight.length >= 2) {
      ctx.lineJoin = 'bevel';
      ctx.lineCap = 'butt';
      traceLine(highlight);
      ctx.strokeStyle = '#8d6a98';
      ctx.lineWidth = Math.max(4, Math.min(8, thickness * 0.18));
      ctx.stroke();
      traceLine(highlight.map((p) => ({ x: p.x, y: p.y - 1.2 })));
      ctx.strokeStyle = '#c9a0c0';
      ctx.lineWidth = Math.max(1.8, Math.min(4, thickness * 0.075));
      ctx.stroke();
    }
    if (troughRim && troughRim.length >= 2) {
      traceLine(troughRim);
      ctx.strokeStyle = 'rgba(201,160,192,0.42)';
      ctx.lineWidth = Math.max(2, Math.min(4, thickness * 0.09));
      ctx.lineJoin = 'bevel';
      ctx.stroke();
    }

    ctx.restore();
  }

  // ---------- 叶片 / 吊床 / 叶墙 ----------

  private drawLeaves(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const leaves = state.level.leaves;
    if (!leaves) return;
    if (state.chapter === 2) {
      for (let i = 0; i < leaves.length; i++) {
        this.drawRockLeaf(ctx, leaves[i], i);
      }
      return;
    }
    for (let i = 0; i < leaves.length; i++) {
      this.drawLeaf(ctx, leaves[i]);
    }
  }

  /** 第 33 轮：圆头草块叶荚/叶柱绘制（统一叶格纹理、体积渐变、受光高光与深绿粗描边） */
  private drawLeafPod(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    angle: number,
    straightHalf: number,
    r: number,
    alpha: number,
    highlightSign: number,
  ): void {
    const totalHalf = straightHalf + r;
    const lobes = Math.max(2, Math.min(7, Math.round((totalHalf * 2) / 70)));
    // 1) 柔和落影
    ctx.save();
    ctx.translate(cx, cy + 5);
    ctx.rotate(angle);
    traceLeafPod(ctx, straightHalf, r, lobes);
    ctx.fillStyle = 'rgba(14,54,22,0.24)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    // 2) 体积渐变（顶部亮嫩绿受光 → 翡翠 → 底部深绿，与普通草块同色系）
    const g = ctx.createLinearGradient(0, -r * 1.15, 0, r * 1.15);
    g.addColorStop(0, '#8cd451');
    g.addColorStop(0.24, '#54b23f');
    g.addColorStop(0.58, '#2f8b32');
    g.addColorStop(0.84, '#1c6128');
    g.addColorStop(1, '#123f1e');
    traceLeafPod(ctx, straightHalf, r, lobes);
    ctx.fillStyle = g;
    ctx.fill();

    // 3) 鳞片叶格纹理 + 明暗罩层 + 受光高光（裁剪在叶荚轮廓内）
    ctx.save();
    traceLeafPod(ctx, straightHalf, r, lobes);
    ctx.clip();
    const leafTex = getFacility('leafTex');
    if (leafTex) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.86;
      const texW = totalHalf * 2 + 16;
      const texH = r * 2.3 + 10;
      // 长叶墙按叶格比例横向/纵向平铺（短叶荚仅 1~2 片），避免纹理拉成长条
      const tileSize = Math.max(48, r * 1.9);
      const tiles = Math.max(1, Math.round(texW / tileSize));
      const tileW = texW / tiles;
      for (let i = 0; i < tiles; i++) {
        ctx.drawImage(leafTex, -totalHalf - 8 + i * tileW, -r * 1.15 - 5, tileW, texH);
      }
      ctx.restore();
    }
    const shade = ctx.createLinearGradient(0, -r * 1.1, 0, r * 1.1);
    shade.addColorStop(0, 'rgba(214,250,150,0.26)');
    shade.addColorStop(0.32, 'rgba(70,150,60,0)');
    shade.addColorStop(0.72, 'rgba(16,62,26,0.28)');
    shade.addColorStop(1, 'rgba(7,34,18,0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(-totalHalf - 10, -r * 1.3, totalHalf * 2 + 20, r * 2.6);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const hiY = highlightSign * r * 0.68;
    ctx.strokeStyle = 'rgba(203,246,124,0.58)';
    ctx.lineWidth = Math.max(2.4, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(-totalHalf * 0.78, hiY);
    ctx.lineTo(totalHalf * 0.78, hiY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(238,255,190,0.38)';
    ctx.lineWidth = Math.max(1.4, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(-totalHalf * 0.64, hiY + highlightSign * r * 0.13);
    ctx.lineTo(totalHalf * 0.64, hiY + highlightSign * r * 0.13);
    ctx.stroke();
    ctx.restore();

    // 4) 深绿粗描边
    traceLeafPod(ctx, straightHalf, r, lobes);
    ctx.strokeStyle = '#184820';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  private drawLeaf(ctx: CanvasRenderingContext2D, leaf: LeafDef): void {
    const pts = leaf.points;
    if (pts.length < 2) return;
    const thickness = leaf.thickness ?? 26;
    const kind = leaf.kind ?? 'leaf';
    const collide = leaf.collide !== false;
    const alpha = collide ? 1 : 0.86;
    ctx.save();
    ctx.globalAlpha = alpha;

    if (kind === 'wall') {
      if (leaf.centerline) {
        // 第 33 轮：斜叶夹口与普通草块统一风格 —— 沿胶囊中轴线绘制圆头草块叶荚
        const r = thickness / 2;
        const ax = pts[0].x;
        const ay = pts[0].y;
        const bx = pts[1].x;
        const by = pts[1].y;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const side = leaf.side ?? 1;
        this.drawLeafPod(ctx, (ax + bx) / 2, (ay + by) / 2, Math.atan2(dy, dx), len / 2, r, alpha, -side);
      } else {
        // 第 33 轮：竖叶墙统一草块风格，保持 x0..x0+thickness、yTop..yBot 的视觉范围
        const side = leaf.side ?? 1;
        const x0 = pts[0].x;
        const yTop = Math.min(pts[0].y, pts[1].y);
        const yBot = Math.max(pts[0].y, pts[1].y);
        const r = thickness / 2;
        const straightHalf = Math.max(0, (yBot - yTop) / 2 - r);
        this.drawLeafPod(ctx, x0 + side * r, (yTop + yBot) / 2, Math.PI / 2, straightHalf, r, alpha, side);
      }
    } else {
      const n = pts.length;
      const profile =
        leaf.thicknessProfile && leaf.thicknessProfile.length === n ? leaf.thicknessProfile : null;
      const bottomDef =
        leaf.bottomPoints && leaf.bottomPoints.length >= 2 ? leaf.bottomPoints : null;
      let minX = pts[0].x;
      let maxX = pts[0].x;
      let minY = pts[0].y;
      let maxY = pts[0].y;
      for (const p of pts) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      let bottomCurve: { x: number; y: number }[];
      if (bottomDef) {
        // 自定义底缘（1-8 月牙叶）：直接平滑外弧，不再按厚度向下挤出
        for (const p of bottomDef) {
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
        bottomCurve = smoothLeafPoints(bottomDef, 6);
      } else {
        // 第 27 轮：平滑上下叶缘（Catmull-Rom 采样），保留厚度轮廓与碰撞 points 不变
        const rawBottom: { x: number; y: number }[] = [];
        for (let i = 0; i < n; i++) {
          const p = pts[i];
          const t = i / (n - 1);
          const taper = Math.sin(Math.PI * clamp(t, 0, 1));
          const th = profile ? Math.max(2, profile[i]) : thickness * (0.35 + 0.65 * Math.pow(taper, 0.6));
          maxY = Math.max(maxY, p.y + th);
          rawBottom.push({ x: p.x, y: p.y + th });
        }
        const spanX = Math.max(1, maxX - minX);
        // 下缘圆润叶瓣起伏（原版草块蓬松叶缘），两端收拢
        const lobeCount = Math.max(2, Math.round(spanX / 62));
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const th = rawBottom[i].y - pts[i].y;
          const wave = Math.pow(Math.abs(Math.sin(t * Math.PI * lobeCount)), 1.4);
          rawBottom[i].y += wave * Math.min(7, th * 0.16) * Math.sin(Math.PI * t);
          maxY = Math.max(maxY, rawBottom[i].y);
        }
        bottomCurve = smoothLeafPoints(rawBottom, 6);
      }
      const topCurve = smoothLeafPoints(pts, 6);
      const traceLeafBody = (): void => {
        ctx.beginPath();
        ctx.moveTo(topCurve[0].x, topCurve[0].y);
        for (let i = 1; i < topCurve.length; i++) ctx.lineTo(topCurve[i].x, topCurve[i].y);
        const tEnd = topCurve[topCurve.length - 1];
        const bEnd = bottomCurve[bottomCurve.length - 1];
        ctx.quadraticCurveTo(bottomDef ? tEnd.x : tEnd.x + 14, (tEnd.y + bEnd.y) / 2, bEnd.x, bEnd.y);
        for (let i = bottomCurve.length - 2; i >= 0; i--) ctx.lineTo(bottomCurve[i].x, bottomCurve[i].y);
        const tStart = topCurve[0];
        const bStart = bottomCurve[0];
        ctx.quadraticCurveTo(bottomDef ? tStart.x : tStart.x - 14, (tStart.y + bStart.y) / 2, tStart.x, tStart.y);
        ctx.closePath();
      };
      // 1) 柔和落影：偏移深绿底层，让草块有厚度和浮起感
      ctx.save();
      ctx.translate(4, 8);
      traceLeafBody();
      ctx.fillStyle = 'rgba(14,54,22,0.24)';
      ctx.fill();
      ctx.restore();
      // 2) 体积渐变：顶部亮嫩绿受光 → 翡翠绿 → 底部深绿
      const g = ctx.createLinearGradient(0, minY - 6, 0, maxY + 8);
      g.addColorStop(0, '#8cd451');
      g.addColorStop(0.24, '#54b23f');
      g.addColorStop(0.58, '#2f8b32');
      g.addColorStop(0.84, '#1c6128');
      g.addColorStop(1, '#123f1e');
      traceLeafBody();
      ctx.fillStyle = g;
      ctx.fill();
      // 3) 原版风草块纹理（深绿鳞片叶格）叠加 + 体积明暗罩层（裁剪在叶形内）
      const leafTex = getFacility('leafTex');
      ctx.save();
      traceLeafBody();
      ctx.clip();
      if (leafTex) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.86;
        ctx.drawImage(leafTex, minX - 10, minY - 10, maxX - minX + 20, maxY - minY + 26);
        ctx.restore();
      }
      const shade = ctx.createLinearGradient(0, minY - 4, 0, maxY + 6);
      shade.addColorStop(0, 'rgba(214,250,150,0.26)');
      shade.addColorStop(0.32, 'rgba(70,150,60,0)');
      shade.addColorStop(0.72, 'rgba(16,62,26,0.28)');
      shade.addColorStop(1, 'rgba(7,34,18,0.55)');
      ctx.fillStyle = shade;
      ctx.fillRect(minX - 16, minY - 14, maxX - minX + 32, maxY - minY + 36);
      // 4) 顶部圆润受光高光（厚实绘本草块质感）
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(203,246,124,0.62)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(topCurve[0].x + 6, topCurve[0].y + 5.5);
      for (let i = 1; i < topCurve.length; i++) ctx.lineTo(topCurve[i].x, topCurve[i].y + 5.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(238,255,190,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(topCurve[0].x + 10, topCurve[0].y + 4);
      for (let i = 1; i < topCurve.length; i++) ctx.lineTo(topCurve[i].x, topCurve[i].y + 4);
      ctx.stroke();
      ctx.restore();
      // 5) 深绿粗描边（手绘厚涂轮廓）
      traceLeafBody();
      ctx.strokeStyle = '#184820';
      ctx.lineWidth = 5.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- 木板 ----------

  private drawPlanks(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const plank of state.planks) {
      // 吊绳（1-3）
      if (!plank.fixed) {
        ctx.save();
        ctx.lineCap = 'round';
        if (plank.leftPeg && !plank.leftCut) {
          this.drawSimpleRope(ctx, plank.leftPeg.x, plank.leftPeg.y, plank.x1, plank.y1);
        }
        if (plank.rightPeg && !plank.rightCut) {
          this.drawSimpleRope(ctx, plank.rightPeg.x, plank.rightPeg.y, plank.x2, plank.y2);
        }
        ctx.restore();
      }
      // 按当前端点/倾角绘制（含撞倒过程中的倾斜木板与倒下后的桥面）
      this.drawPlankBody(ctx, plank.x1, plank.y1, plank.x2, plank.y2, plank.thickness, plank.color, plank.fixed);
    }
  }

  private drawSimpleRope(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): void {
    const color = ROPE_COLORS[0];
    ctx.strokeStyle = color.outline;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = color.base;
    ctx.lineWidth = 4.1;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    // 细窄单侧高光：参照原版细棕绳，去掉粗白虚线
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let ox = -dy / len;
    let oy = dx / len;
    if (ox * -0.5 + oy * -0.866 < 0) {
      ox = -ox;
      oy = -oy;
    }
    ctx.strokeStyle = 'rgba(214,178,122,0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(ax + ox * 0.95, ay + oy * 0.95);
    ctx.lineTo(bx + ox * 0.95, by + oy * 0.95);
    ctx.stroke();
  }

  private drawPlankBody(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    color: 'wood' | 'red',
    fixed: boolean,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const angle = Math.atan2(dy, dx);
    const half = thickness / 2;
    ctx.save();
    ctx.translate((x1 + x2) / 2, (y1 + y2) / 2);
    ctx.rotate(angle);
    // 投影
    ctx.fillStyle = 'rgba(30,48,18,0.24)';
    roundRectPath(ctx, -len / 2 + 2, -half + 5, len, thickness, half * 0.7);
    ctx.fill();
    // 第 14 轮：木板精灵（圆润端头 / 木纹结疤 / 端钉 / 深棕描边）；未加载时回退程序化绘制
    const plankImg = getFacility(color === 'red' ? 'plankRed' : 'plank');
    if (plankImg) {
      ctx.drawImage(plankImg, -len / 2, -half, len, thickness);
      if (fixed) {
        ctx.fillStyle = 'rgba(60,40,18,0.16)';
        roundRectPath(ctx, -len / 2 + 4, -half + 4, len - 8, thickness * 0.35, 4);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    const g = ctx.createLinearGradient(0, -half, 0, half);
    if (color === 'red') {
      g.addColorStop(0, '#ff8a6a');
      g.addColorStop(0.4, '#e8503f');
      g.addColorStop(1, '#a82a26');
    } else {
      g.addColorStop(0, '#e6b06a');
      g.addColorStop(0.4, '#c98a4c');
      g.addColorStop(1, '#8a5628');
    }
    roundRectPath(ctx, -len / 2, -half, len, thickness, half * 0.7);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = color === 'red' ? '#6b1c18' : '#4a2c14';
    ctx.lineWidth = 4;
    ctx.stroke();
    // 木纹 / 高光
    ctx.save();
    roundRectPath(ctx, -len / 2, -half, len, thickness, half * 0.7);
    ctx.clip();
    ctx.strokeStyle = color === 'red' ? 'rgba(255,206,180,0.5)' : 'rgba(255,238,196,0.55)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = -half * 0.5 + i * half * 0.5;
      ctx.beginPath();
      ctx.moveTo(-len / 2 + 10, yy);
      ctx.quadraticCurveTo(0, yy + (i === 1 ? 3 : -2), len / 2 - 10, yy);
      ctx.stroke();
    }
    ctx.strokeStyle = color === 'red' ? 'rgba(110,24,22,0.35)' : 'rgba(84,48,20,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const xx = -len / 2 + 18 + i * (len - 36) / 3;
      ctx.beginPath();
      ctx.moveTo(xx, -half + 3);
      ctx.lineTo(xx, half - 3);
      ctx.stroke();
    }
    ctx.restore();
    // 两端端钉
    ctx.fillStyle = color === 'red' ? '#ffd9a8' : '#f2d49a';
    ctx.strokeStyle = color === 'red' ? '#6b1c18' : '#4a2c14';
    ctx.lineWidth = 2;
    for (const ex of [-len / 2 + 8, len / 2 - 8]) {
      ctx.beginPath();
      ctx.arc(ex, 0, Math.min(4.5, half * 0.34), 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    if (fixed) {
      ctx.fillStyle = 'rgba(60,40,18,0.18)';
      roundRectPath(ctx, -len / 2 + 4, -half + 4, len - 8, thickness * 0.35, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- 圆盘木靶（1-12 起，静态圆碰撞体；原创木质同心圆绘制） ----------

  private drawDiscs(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const disc of state.discs) {
      const r = disc.r;
      const inner = r * 0.68;
      ctx.save();
      ctx.translate(disc.x, disc.y);
      const discImg = getFacility('disc');
      if (discImg) {
        // 第 14 轮：圆形木桩切片精灵（树皮外圈 + 年轮 + 中心木钉），保持圆盘碰撞半径 r 的视觉边界
        ctx.fillStyle = 'rgba(30,48,18,0.22)';
        ctx.beginPath();
        ctx.ellipse(3, 7, r, r * 0.96, 0, 0, TAU);
        ctx.fill();
        ctx.drawImage(discImg, -r, -r, r * 2, r * 2);
        ctx.restore();
        continue;
      }
      // 投影
      ctx.fillStyle = 'rgba(30,48,18,0.22)';
      ctx.beginPath();
      ctx.arc(3, 6, r, 0, TAU);
      ctx.fill();
      // 外圈
      const outerG = ctx.createLinearGradient(-r, -r, r, r);
      outerG.addColorStop(0, '#e6b06a');
      outerG.addColorStop(0.5, '#c98a4c');
      outerG.addColorStop(1, '#8a5628');
      ctx.fillStyle = outerG;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = 4;
      ctx.stroke();
      // 木纹同心弧
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,238,196,0.45)';
      ctx.lineWidth = 2;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.12, r * (0.35 + i * 0.19), 0.4, 4.2);
        ctx.stroke();
      }
      ctx.restore();
      // 内芯
      const innerG = ctx.createRadialGradient(-inner * 0.25, -inner * 0.3, inner * 0.1, 0, 0, inner);
      innerG.addColorStop(0, '#f2cf92');
      innerG.addColorStop(0.6, '#d49a57');
      innerG.addColorStop(1, '#a86a34');
      ctx.fillStyle = innerG;
      ctx.beginPath();
      ctx.arc(0, 0, inner, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#5c3518';
      ctx.lineWidth = 3;
      ctx.stroke();
      // 中心钉与高光
      ctx.fillStyle = '#f2d49a';
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, r * 0.11), 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,246,214,0.55)';
      ctx.beginPath();
      ctx.ellipse(-inner * 0.35, -inner * 0.42, inner * 0.26, inner * 0.13, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------- 1-9 木墩 + 木板 + 气球吊盖 ----------

  private drawBlowers(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const b of state.blowers) {
      const ang = Math.atan2(b.dirY, b.dirX);
      const r = b.radius;
      // 蓝壶脚下的叶片托座
      ctx.save();
      ctx.translate(b.x, b.y + r * 0.72);
      const pad = ctx.createLinearGradient(0, -14, 0, 20);
      pad.addColorStop(0, '#4ea85a');
      pad.addColorStop(1, '#1f6b3d');
      ctx.fillStyle = pad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.5, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,52,35,0.55)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();

      // 吹风气流
      if (b.blowing) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const ph = (state.time * 2.2 + i * 0.23) % 1;
          const yy = (i - 2) * 22 + Math.sin(state.time * 9 + i) * 5;
          const x0 = r * 1.15 + ph * 70;
          const len = 70 + ph * 150;
          ctx.strokeStyle = `rgba(232,250,255,${((1 - ph) * 0.68).toFixed(3)})`;
          ctx.lineWidth = 7 - i * 0.6;
          ctx.beginPath();
          ctx.moveTo(x0, yy);
          ctx.quadraticCurveTo(x0 + len * 0.5, yy - 10, x0 + len, yy + 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      const blowerSprite = getFacility('blower');
      if (blowerSprite) {
        // 第 18 轮：原创喷壶精灵（壶嘴朝右），按吹风方向水平翻转并限制倾斜角，保持脸部可读
        const flip = b.dirX < 0 ? -1 : 1;
        const rawTilt =
          flip < 0
            ? -Math.atan2(b.dirY, Math.max(0.0001, -b.dirX))
            : Math.atan2(b.dirY, Math.max(0.0001, b.dirX));
        const tilt = Math.max(-0.62, Math.min(0.62, rawTilt));
        const size = r * 3.4;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(tilt);
        ctx.scale(flip, 1);
        ctx.drawImage(blowerSprite, -size * 0.5, -size * 0.55, size, size);
        ctx.restore();
      } else {
        // 程序化 fallback：蓝色圆壶身 + 壶嘴 + 眼睛
        ctx.save();
        ctx.translate(b.x, b.y);
        const body = ctx.createLinearGradient(-r * 0.7, -r * 0.8, r * 0.7, r * 0.85);
        body.addColorStop(0, '#8ec7ff');
        body.addColorStop(0.45, '#4a8fe6');
        body.addColorStop(1, '#2a5bb5');
        ctx.fillStyle = body;
        ctx.strokeStyle = '#183a7a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 肚皮高光
        ctx.fillStyle = 'rgba(190,225,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.26, r * 0.42, r * 0.3, -0.5, 0, Math.PI * 2);
        ctx.fill();
        // 壶嘴（朝吹风方向）
        ctx.rotate(ang);
        const spout = ctx.createLinearGradient(r * 0.55, 0, r * 1.45, 0);
        spout.addColorStop(0, '#4a8fe6');
        spout.addColorStop(1, '#7ab6f5');
        ctx.fillStyle = spout;
        ctx.strokeStyle = '#183a7a';
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(r * 0.42, -r * 0.33);
        ctx.lineTo(r * 1.26, -r * 0.48);
        ctx.quadraticCurveTo(r * 1.55, -r * 0.2, r * 1.52, 0);
        ctx.quadraticCurveTo(r * 1.55, r * 0.2, r * 1.26, r * 0.48);
        ctx.lineTo(r * 0.42, r * 0.33);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cfe8ff';
        ctx.beginPath();
        ctx.ellipse(r * 1.42, 0, r * 0.1, r * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // 眼睛与腮红
        ctx.save();
        ctx.translate(b.x, b.y);
        const eyeX = -b.dirX * r * 0.08 + 4;
        const eyeY = -r * 0.14;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#183a7a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(eyeX - 13, eyeY, 10, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(eyeX + 13, eyeY, 10, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#16305e';
        ctx.beginPath();
        ctx.arc(eyeX - 11 + b.dirX * 3, eyeY + 2 + b.dirY * 2, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eyeX + 15 + b.dirX * 3, eyeY + 2 + b.dirY * 2, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,150,170,0.55)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.5, r * 0.28, 10, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.5, r * 0.28, 10, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawCovers(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const cover of state.covers) {
      if (!cover.active && !cover.falling) continue;
      const time = state.time;
      const b = cover.board;
      // 气球到木板右端的绳（原版：气球吊住木板右端，木墩只是压在木板上）
      if (!cover.falling && cover.pop <= 0.01) {
        this.drawSimpleRope(
          ctx,
          cover.balloon.x,
          cover.balloon.y + cover.balloon.radius * 0.85,
          cover.boardRightX,
          cover.boardRightY,
        );
      }
      // 木板
      if (cover.falling) {
        ctx.save();
        ctx.translate(cover.boardDx, cover.boardDy);
        ctx.translate((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2);
        ctx.rotate(cover.boardRot);
        ctx.translate(-(b.x1 + b.x2) / 2, -(b.y1 + b.y2) / 2);
        this.drawPlankBody(ctx, b.x1, b.y1, b.x2, b.y2, b.thickness, 'wood', false);
        ctx.restore();
      } else {
        this.drawPlankBody(
          ctx,
          cover.boardLeftX,
          cover.boardLeftY,
          cover.boardRightX,
          cover.boardRightY,
          b.thickness,
          'wood',
          false,
        );
      }
      // 圆木墩
      if (!cover.logGone) {
        ctx.save();
        ctx.translate(cover.log.x + cover.logDx, cover.log.y + cover.logDy);
        ctx.rotate(cover.logRot);
        ctx.fillStyle = 'rgba(30,48,18,0.24)';
        ctx.beginPath();
        ctx.ellipse(2, 6, cover.log.r, cover.log.r * 0.94, 0, 0, TAU);
        ctx.fill();
        const logDiscImg = getFacility('disc');
        if (logDiscImg) {
          // 第 14 轮：圆木墩使用木桩切片精灵，随 logRot 旋转
          ctx.drawImage(logDiscImg, -cover.log.r, -cover.log.r, cover.log.r * 2, cover.log.r * 2);
        } else {
          const lg = ctx.createRadialGradient(-cover.log.r * 0.3, -cover.log.r * 0.35, 4, 0, 0, cover.log.r);
          lg.addColorStop(0, '#f0c486');
          lg.addColorStop(0.55, '#c98a4c');
          lg.addColorStop(1, '#8a5628');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(0, 0, cover.log.r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#4a2c14';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(84,48,20,0.5)';
          ctx.lineWidth = 2.6;
          for (let i = 1; i <= 3; i++) {
            ctx.beginPath();
            ctx.arc(0, 0, cover.log.r * (0.22 + i * 0.2), 0.2, TAU * 0.86);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(255,240,204,0.5)';
          ctx.beginPath();
          ctx.ellipse(-cover.log.r * 0.34, -cover.log.r * 0.38, cover.log.r * 0.22, cover.log.r * 0.12, -0.6, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      // 气球（未破时）
      if (!cover.falling && cover.pop <= 0.01) {
        this.drawBalloonShape(ctx, cover.balloon.x, cover.balloon.y + Math.sin(time * 2.1 + cover.phase) * 3, cover.balloon.radius, cover.phase);
      } else if (cover.pop > 0.01 && !cover.falling) {
        this.drawPopBurst(ctx, cover.balloon.x, cover.balloon.y, cover.balloon.radius, cover.pop);
      }
    }
  }

  // ---------- 绳 / 残段 / 引脚 ----------

  private traceRope(ctx: CanvasRenderingContext2D, xs: Float64Array, ys: Float64Array): void {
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
      const stretch = clamp((dist / Math.max(1, rope.l0) - 1) / 0.4, 0, 1);
      sampleRope(rope.ax, rope.ay, state.candyX, state.candyY, rope.l0, this.rx, this.ry);
      const color = ROPE_COLORS[rope.colorIndex % ROPE_COLORS.length];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 第 36 轮：按原版细棕绳收紧到约 5.5px（原 12px），只保留细描边 + 单侧高光
      const width = 4.2 - 1.2 * stretch;
      if (stretch > 0.03) {
        ctx.globalAlpha = 0.12 * stretch;
        this.strokeRope(ctx, this.rx, this.ry, width + 4, color.light);
        ctx.globalAlpha = 1;
      }
      this.strokeRope(ctx, this.rx, this.ry, width + 1.5, color.outline);
      this.strokeRope(ctx, this.rx, this.ry, width, color.base);
      this.offsetRope(this.hx, this.hy, -width * 0.2);
      ctx.globalAlpha = 0.5;
      this.strokeRope(ctx, this.hx, this.hy, width * 0.32, color.dark);
      ctx.globalAlpha = 1;
      this.offsetRope(this.hx, this.hy, width * 0.2);
      ctx.globalAlpha = 0.68;
      this.strokeRope(ctx, this.hx, this.hy, width * 0.26, color.light);
      ctx.globalAlpha = 1;
      // 锚点侧小绳结（随绳身收细）
      const knotD = Math.min(14, dist * 0.5);
      const kx = rope.ax + (dx / Math.max(1, dist)) * knotD;
      const ky = rope.ay + (dy / Math.max(1, dist)) * knotD;
      ctx.fillStyle = color.outline;
      ctx.beginPath();
      ctx.arc(kx, ky, 3.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.base;
      ctx.beginPath();
      ctx.arc(kx, ky, 2.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.light;
      ctx.beginPath();
      ctx.arc(kx - 0.8, ky - 0.9, 0.85, 0, TAU);
      ctx.fill();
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
        ctx.moveTo(state.candyX, state.candyY);
        ctx.quadraticCurveTo((state.candyX + ex) / 2, (state.candyY + ey) / 2 + 18 * t, ex, ey);
      }
      ctx.strokeStyle = color.outline;
      ctx.lineWidth = 5.8 * shrink;
      ctx.stroke();
      ctx.strokeStyle = color.base;
      ctx.lineWidth = 4.1 * shrink;
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = color.light;
      ctx.lineWidth = Math.max(0.8, 1.1 * shrink);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      const knotR = 4.2 * shrink;
      ctx.fillStyle = color.outline;
      ctx.beginPath();
      ctx.arc(endX, endY, knotR + 1.6, 0, TAU);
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

  private drawAnchor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    taut: boolean,
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(30,48,18,0.28)';
    ctx.beginPath();
    ctx.arc(x, y + 4, 18, 0, TAU);
    ctx.fill();
    const body = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, 19);
    body.addColorStop(0, '#eefaff');
    body.addColorStop(0.46, '#74c9f2');
    body.addColorStop(0.85, '#3a97d4');
    body.addColorStop(1, '#2a78b4');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1e4468';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.stroke();
    // 内圈阴影增强镜面金属质感
    ctx.strokeStyle = 'rgba(18,56,92,0.34)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(18,56,92,0.78)';
    for (const [ox, oy] of [
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 2.1, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 8, 4.8, 2.8, -0.6, 0, TAU);
    ctx.fill();
    if (taut) {
      ctx.strokeStyle = 'rgba(255,246,208,0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- 气球 ----------

  private drawBalloonShape(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    phase: number,
  ): void {
    ctx.save();
    // 第 14 轮：亮面红气球精灵（高光 / 暗部 / 底部打结气球嘴 / 深红棕描边），未加载时回退程序化气球
    const balloonImg = getFacility('balloon');
    if (balloonImg) {
      const size = r * 2.4;
      const bob = Math.sin(phase) * 1.2;
      ctx.drawImage(balloonImg, x - size / 2, y - size / 2 + bob, size, size);
      ctx.restore();
      return;
    }
    // 高光气球体
    const g = ctx.createRadialGradient(x - r * 0.32, y - r * 0.36, r * 0.1, x, y, r * 1.05);
    g.addColorStop(0, '#ffd0b8');
    g.addColorStop(0.32, '#ff7a5e');
    g.addColorStop(0.72, '#e83b32');
    g.addColorStop(1, '#a81f22');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.94, r, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#6b1614';
    ctx.lineWidth = Math.max(3, r * 0.11);
    ctx.stroke();
    // 气球嘴
    ctx.fillStyle = '#c22b26';
    ctx.strokeStyle = '#6b1614';
    ctx.lineWidth = Math.max(2.4, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.16, y + r * 0.94);
    ctx.lineTo(x, y + r * 1.14);
    ctx.lineTo(x + r * 0.16, y + r * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 高光弧
    ctx.strokeStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = Math.max(3, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, Math.PI * 1.04, Math.PI * 1.46);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.42 + Math.sin(phase) * 1.2, r * 0.16, r * 0.09, -0.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawPopBurst(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    progress: number,
  ): void {
    const t = clamp(progress, 0, 1);
    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.7 + t * 0.9), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ff7a5e';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      const d = r * (0.4 + t * 1.5);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 5 * (1 - t), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 1-14：糖果与未划断圆木盘之间的悬挂细棕绳（气球-糖果绳由 drawBalloons 负责） */
  private drawSwing14Ropes(ctx: CanvasRenderingContext2D, state: DrawState): void {
    if (!state.level.swing14) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < state.logs.length; i++) {
      if (state.swingLogCut?.[i]) continue;
      if (state.swingLogGone?.[i]) continue;
      const log = state.logs[i];
      if (!log) continue;
      const dx = log.x - state.candyX;
      const dy = log.y - state.candyY;
      const d = Math.hypot(dx, dy) || 1;
      const sx = state.candyX + (dx / d) * 23;
      const sy = state.candyY + (dy / d) * 23;
      const ex = log.x - (dx / d) * log.r * 0.8;
      const ey = log.y - (dy / d) * log.r * 0.8;
      this.drawSimpleRope(ctx, sx, sy, ex, ey);
    }
    ctx.restore();
  }

  private drawBalloons(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const b of state.balloons) {
      if (b.pop > 0.01) {
        this.drawPopBurst(ctx, b.x, b.y, b.radius, b.pop);
        continue;
      }
      if (!b.alive) continue;
      const time = state.time;
      if (b.attach === 'anchor') {
        this.drawSimpleRope(ctx, b.anchorX, b.anchorY, b.x, b.y + b.radius * 0.95);
      } else if (b.attach === 'log') {
        const log = state.logs[b.targetLog];
        if (log) {
          ctx.save();
          ctx.lineCap = 'round';
          this.drawSimpleRope(ctx, b.x, b.y + b.radius * 0.95, log.x, log.y - log.r * 0.35);
          ctx.restore();
        }
      } else if (state.candyVisible) {
        ctx.save();
        ctx.lineCap = 'round';
        this.drawSimpleRope(ctx, b.x, b.y + b.radius * 0.95, state.candyX, state.candyY);
        ctx.restore();
      }
      const bob = b.attach === 'anchor' ? Math.sin(time * 2.2 + b.phase) * 2.4 : 0;
      this.drawBalloonShape(ctx, b.x, b.y + bob, b.radius, b.phase + time);
      if (b.attach === 'anchor') {
        // 被绳拴住的引脚
        this.drawAnchor(ctx, b.anchorX, b.anchorY, false);
      }
    }
  }

  /** 1-13 carrier：顶部双蓝锚点 + 悬吊绳 + 悬吊圆木 + 弧形圆点轨迹 + 碗叶团仔（原创程序化绘制） */
  private drawCradleWood(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    h: number,
    rot: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const horizontal = w >= h;
    const x = -w / 2;
    const y = -h / 2;
    const r = Math.max(4, Math.min(horizontal ? h * 0.34 : w * 0.34, 14));
    // 底部投影
    ctx.fillStyle = 'rgba(30,48,18,0.28)';
    roundRectPath(ctx, x + 3, y + 6, w, h, r);
    ctx.fill();
    // 暖橙木料主渐变
    const base = horizontal
      ? ctx.createLinearGradient(0, y, 0, y + h)
      : ctx.createLinearGradient(x, 0, x + w, 0);
    base.addColorStop(0, '#efb46c');
    base.addColorStop(0.26, '#d9964f');
    base.addColorStop(0.6, '#b9773d');
    base.addColorStop(0.86, '#985a2b');
    base.addColorStop(1, '#7a451f');
    ctx.fillStyle = base;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // 座板中央浅色木纹面
    if (horizontal && w >= 120) {
      const inset = Math.max(3, Math.min(h * 0.2, 7));
      const face = ctx.createLinearGradient(0, y + inset, 0, y + h - inset);
      face.addColorStop(0, 'rgba(255,228,178,0.58)');
      face.addColorStop(0.5, 'rgba(236,186,120,0.36)');
      face.addColorStop(1, 'rgba(150,90,42,0.12)');
      ctx.fillStyle = face;
      roundRectPath(ctx, x + 12, y + inset, w - 24, h - inset * 2, Math.max(2, r * 0.5));
      ctx.fill();
    }

    // 多层木纹曲线（裁剪在木料内）
    ctx.save();
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(2, r - 2));
    ctx.clip();
    ctx.lineCap = 'round';
    const grainCount = horizontal
      ? Math.max(3, Math.round(h / 7))
      : Math.max(4, Math.round(w / 7));
    for (let i = 0; i < grainCount; i++) {
      const t = (i + 0.5) / grainCount;
      const dark = i % 2 === 0;
      ctx.strokeStyle = dark ? 'rgba(118,66,28,0.42)' : 'rgba(255,224,170,0.3)';
      ctx.lineWidth = dark ? 1.7 : 1.2;
      ctx.beginPath();
      if (horizontal) {
        const gy = y + h * (0.14 + 0.72 * t);
        const amp = 2.2 + (i % 3) * 0.8;
        ctx.moveTo(x + 6, gy);
        for (let k = 1; k <= 6; k++) {
          const px = x + 6 + ((w - 12) * k) / 6;
          const py = gy + Math.sin((k / 6) * Math.PI * 2 + i * 1.7) * amp;
          ctx.quadraticCurveTo(
            px - (w - 12) / 12,
            gy + Math.sin((k / 6) * Math.PI * 2 + i * 1.7 + 1) * amp,
            px,
            py,
          );
        }
        ctx.stroke();
      } else {
        const gx = x + w * (0.18 + 0.64 * t);
        const amp = 1.6 + (i % 3) * 0.6;
        ctx.moveTo(gx, y + 6);
        for (let k = 1; k <= 5; k++) {
          const py = y + 6 + ((h - 12) * k) / 5;
          const px = gx + Math.sin((k / 5) * Math.PI * 2 + i * 1.4) * amp;
          ctx.quadraticCurveTo(
            gx + Math.sin((k / 5) * Math.PI * 2 + i * 1.4 + 1) * amp,
            py - (h - 12) / 10,
            px,
            py,
          );
        }
        ctx.stroke();
      }
    }
    // 木节
    if (horizontal && w >= 100) {
      const knots: readonly [number, number, number][] = [
        [-w * 0.27, h * 0.05, 4.6],
        [w * 0.2, -h * 0.09, 3.8],
      ];
      for (const [kx, ky, kr] of knots) {
        ctx.fillStyle = 'rgba(104,58,24,0.55)';
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr, kr * 0.62, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,214,158,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr * 1.7, kr * 1.1, 0.3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 受光高光 + 底部暗边
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,238,196,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x + r + 2, y + 5);
      ctx.lineTo(x + w - r - 2, y + 5);
    } else {
      ctx.moveTo(x + 5, y + r + 2);
      ctx.lineTo(x + 5, y + h - r - 2);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(92,50,22,0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x + r + 2, y + h - 4.5);
      ctx.lineTo(x + w - r - 2, y + h - 4.5);
    } else {
      ctx.moveTo(x + w - 4.5, y + r + 2);
      ctx.lineTo(x + w - 4.5, y + h - r - 2);
    }
    ctx.stroke();

    // 双线描边
    ctx.strokeStyle = '#5a3416';
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,180,0.38)';
    ctx.lineWidth = 1.3;
    roundRectPath(ctx, x + 3.2, y + 3.2, w - 6.4, h - 6.4, Math.max(2, r - 2.6));
    ctx.stroke();

    // 钉帽
    const nail = (nx: number, ny: number): void => {
      ctx.fillStyle = '#f4d9a0';
      ctx.beginPath();
      ctx.arc(nx, ny, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(84,46,20,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    if (horizontal && w >= 100) {
      nail(x + 12, y + h * 0.3);
      nail(x + 12, y + h * 0.7);
      nail(x + w - 12, y + h * 0.3);
      nail(x + w - 12, y + h * 0.7);
    } else {
      nail(x + w * 0.3, y + 10);
      nail(x + w * 0.7, y + 10);
      nail(x + w * 0.3, y + h - 10);
      nail(x + w * 0.7, y + h - 10);
    }
    ctx.restore();
  }

  private drawCradleHinge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    side: number,
    rot = 0,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(side >= 0 ? 1 : -1, 1);
    // 固定底座角铁
    ctx.fillStyle = '#2b6fa8';
    ctx.strokeStyle = '#163f6b';
    ctx.lineWidth = 2.4;
    roundRectPath(ctx, -13, -8, 15, 22, 4);
    ctx.fill();
    ctx.stroke();
    // 蓝色弯曲金属把手（外伸弧管）
    const handlePath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-4, -9);
      ctx.quadraticCurveTo(22, -10, 24, 1);
      ctx.quadraticCurveTo(24, 12, 2, 13);
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#12395f';
    ctx.lineWidth = 10.5;
    handlePath();
    ctx.stroke();
    const metal = ctx.createLinearGradient(0, -12, 0, 16);
    metal.addColorStop(0, '#c9efff');
    metal.addColorStop(0.32, '#6fc0f2');
    metal.addColorStop(0.72, '#3189cf');
    metal.addColorStop(1, '#1c5c96');
    ctx.strokeStyle = metal;
    ctx.lineWidth = 6.6;
    handlePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(1, -7);
    ctx.quadraticCurveTo(19, -7.5, 21.5, 0.5);
    ctx.stroke();
    // 铆钉
    ctx.fillStyle = '#d8f1ff';
    ctx.strokeStyle = '#12395f';
    ctx.lineWidth = 1.4;
    for (const [rx, ry] of [
      [-8.5, -3],
      [-8.5, 7],
    ] as readonly (readonly [number, number])[]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCradle15(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.cradle15;
    const def = state.level.cradle15;
    if (!st || !def) return;
    const idlePivotX = (def.anchors[0].x + def.anchors[1].x) / 2;
    const idlePivotY = (def.anchors[0].y + def.anchors[1].y) / 2;
    const rot = (x: number, y: number): { x: number; y: number } => {
      if (st.broken) return { x, y };
      let ang = 0;
      let px = st.pivotX;
      let py = st.pivotY;
      if (st.stage === 'idle') {
        ang = -st.swayAngle;
        px = idlePivotX;
        py = idlePivotY;
      } else {
        ang = st.delta;
      }
      if (ang === 0) return { x, y };
      const dx = x - px;
      const dy = y - py;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return { x: px + dx * c - dy * s, y: py + dx * s + dy * c };
    };
    const drawRopeKnot = (x: number, y: number, ang: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#5d3a1c';
      ctx.lineWidth = 3;
      for (const off of [-6, -1]) {
        ctx.beginPath();
        ctx.moveTo(off, -6);
        ctx.lineTo(off + 4, 6);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,220,170,0.55)';
      ctx.lineWidth = 1.2;
      for (const off of [-6, -1]) {
        ctx.beginPath();
        ctx.moveTo(off - 1, -5);
        ctx.lineTo(off + 3, 5);
        ctx.stroke();
      }
      ctx.restore();
    };
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a = def.anchors[i];
      this.drawAnchor(ctx, a.x, a.y, !st.broken && !st.ropesCut[i]);
      if (st.broken) continue;
      if (st.ropesCut[i]) {
        ctx.strokeStyle = '#7a4b26';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 12);
        ctx.quadraticCurveTo(
          a.x + (i === 0 ? 6 : -6),
          a.y + 26,
          a.x + (i === 0 ? -2 : 2),
          a.y + 38,
        );
        ctx.stroke();
      } else {
        const e = rot(def.ropeEnds[i].x, def.ropeEnds[i].y);
        this.drawSimpleRope(ctx, a.x, a.y + 10, e.x, e.y);
        drawRopeKnot(e.x, e.y, Math.atan2(e.y - (a.y + 10), e.x - a.x));
      }
    }
    if (!st.broken) {
      const handleRot = st.stage === 'idle' ? -st.swayAngle : st.delta;
      for (const col of def.columns) {
        const top = rot(col.x, col.y1);
        const bot = rot(col.x, col.y2);
        const midx = (top.x + bot.x) / 2;
        const midy = (top.y + bot.y) / 2;
        const len = Math.hypot(bot.x - top.x, bot.y - top.y) || 1;
        const ang = Math.atan2(bot.y - top.y, bot.x - top.x);
        this.drawCradleWood(ctx, midx, midy, col.width, len, ang - Math.PI / 2);
        const handle = rot(col.x, col.y2 - 28);
        this.drawCradleHinge(ctx, handle.x, handle.y, col.x < 650 ? -1 : 1, handleRot);
      }
      const b1 = rot(def.board.x1, def.board.y1);
      const b2 = rot(def.board.x2, def.board.y2);
      const bcx = (b1.x + b2.x) / 2;
      const bcy = (b1.y + b2.y) / 2;
      const blen = Math.hypot(b2.x - b1.x, b2.y - b1.y) || 1;
      const bang = Math.atan2(b2.y - b1.y, b2.x - b1.x);
      this.drawCradleWood(ctx, bcx, bcy, blen, def.board.thickness, bang);
    } else {
      for (const d of st.debris) {
        if (d.kind === 'hinge') {
          this.drawCradleHinge(ctx, d.x, d.y, 1, d.rot);
        } else {
          this.drawCradleWood(ctx, d.x, d.y, d.w, d.h, d.rot);
        }
      }
    }
    ctx.restore();
  }

  private drawHang16(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.hang16;
    const def = state.level.hang16;
    if (!st || !def) return;
    const candyX = state.candyX;
    const candyY = state.candyY;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = def.anchors[i];
      this.drawAnchor(ctx, a.x, a.y, !st.cut[i]);
      if (st.cut[i]) {
        // 断绳：锚点下方保留一小段断口
        ctx.strokeStyle = '#7a4b26';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 12);
        ctx.quadraticCurveTo(
          a.x + (i === 0 ? 6 : -6),
          a.y + 26,
          a.x + (i === 0 ? -2 : 2),
          a.y + 38,
        );
        ctx.stroke();
        continue;
      }
      // 未断吊绳：锚点 → 糖果当前位置（随糖果摆动实时更新）
      this.drawSimpleRope(ctx, a.x, a.y + 10, candyX, candyY);
    }
    ctx.restore();
  }

  private drawBlow17(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.blow17;
    const def = state.level.blow17;
    if (!st || !def) return;
    const time = state.time;
    // 底部大圆深绿叶碗（原创厚叶圆丘，圆心 (785,895) r≈105，托住团仔且不遮星）
    ctx.save();
    const bowl = def.bowl;
    const bg = ctx.createRadialGradient(
      bowl.x - bowl.r * 0.3,
      bowl.y - bowl.r * 0.75,
      bowl.r * 0.15,
      bowl.x,
      bowl.y,
      bowl.r * 1.15,
    );
    bg.addColorStop(0, '#3f8f46');
    bg.addColorStop(0.55, '#22602f');
    bg.addColorStop(1, '#12381c');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(bowl.x, bowl.y, bowl.r, bowl.r * 0.86, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#0e2f17';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#2c7437';
    ctx.beginPath();
    ctx.ellipse(bowl.x, bowl.y - bowl.r * 0.58, bowl.r * 0.86, bowl.r * 0.26, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,54,24,0.55)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      ctx.beginPath();
      ctx.moveTo(bowl.x + Math.sin(a) * bowl.r * 0.2, bowl.y - bowl.r * 0.45);
      ctx.quadraticCurveTo(
        bowl.x + Math.sin(a) * bowl.r * 0.72,
        bowl.y - bowl.r * 0.05,
        bowl.x + Math.sin(a) * bowl.r * 0.9,
        bowl.y + bowl.r * 0.42,
      );
      ctx.stroke();
    }
    ctx.restore();
    const idle = st.stage === 'idle' && !st.active;
    const balloonPos = (i: number): { x: number; y: number } => {
      const b = st.balloons[i];
      if (idle) return { x: b.x, y: b.y + Math.sin(time * 1.8 + i * 1.3) * 3 };
      return { x: b.x, y: b.y };
    };
    // 细棕绳：气球→糖果、糖果→上圆木、上圆木→下圆木（仅弱连接未脱开时），全部按实时位置绘制
    const candyX = state.candyX;
    const candyY = state.candyY;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const b = st.balloons[i];
      if (b.popped) continue;
      const bp = balloonPos(i);
      this.drawSimpleRope(ctx, bp.x, bp.y + b.r * 0.86, candyX, candyY - 16);
    }
    if (!st.upper.gone) {
      this.drawSimpleRope(ctx, candyX, candyY + 20, st.upper.x, st.upper.y - st.upper.r + 6);
      if (st.lower.attached && !st.lower.gone) {
        this.drawSimpleRope(
          ctx,
          st.upper.x,
          st.upper.y + st.upper.r - 6,
          st.lower.x,
          st.lower.y - st.lower.r + 6,
        );
      }
    }
    ctx.restore();
    // 圆木盘（年轮木切片，半径保持原版 45 / 57）
    const drawLog = (x: number, y: number, r: number, rot: number, seed: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(30,48,18,0.22)';
      ctx.beginPath();
      ctx.ellipse(3, 6, r, r * 0.94, 0, 0, TAU);
      ctx.fill();
      this.drawWoodSlice(ctx, r, seed);
      ctx.restore();
    };
    if (!st.upper.gone) drawLog(st.upper.x, st.upper.y, st.upper.r, st.upper.rot, 17);
    if (!st.lower.gone) drawLog(st.lower.x, st.lower.y, st.lower.r, st.lower.rot, 18);
    // 红气球：两只独立可点破，破后不再绘制（爆裂粒子由通用粒子系统表现）
    for (let i = 0; i < 2; i++) {
      const b = st.balloons[i];
      if (b.popped) continue;
      const bp = balloonPos(i);
      const tilt = Math.atan2(b.vx, 1400) * 0.35;
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(tilt);
      this.drawBalloonShape(ctx, 0, 0, b.r, time + i);
      ctx.restore();
    }
  }

  private drawCarrierRig(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const roto = state.roto;
    if (!roto || roto.mode !== 'carrier') return;
    const def = state.level.roto;
    const candyAx = def?.carrierCandyAnchor?.x ?? 697;
    const candyAy = def?.carrierCandyAnchor?.y ?? 98;
    const logAx = def?.carrierLogAnchor?.x ?? 841;
    const logAy = def?.carrierLogAnchor?.y ?? 94;
    // 弧形圆点轨迹（二次贝塞尔均匀采样）
    const path = roto.carrierPath;
    if (path.length >= 3) {
      const p0 = path[0];
      const p1 = path[1];
      const p2 = path[2];
      const gap = def?.carrierDotGap ?? 26;
      const steps = 48;
      const pts: { x: number; y: number }[] = [];
      let total = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
        const y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y;
        if (i > 0) total += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
        pts.push({ x, y });
      }
      const count = Math.max(2, Math.round(total / gap));
      ctx.save();
      for (let k = 0; k <= count; k++) {
        const target = (total * k) / count;
        let acc = 0;
        let px = pts[0].x;
        let py = pts[0].y;
        for (let i = 1; i < pts.length; i++) {
          const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          if (acc + seg >= target || i === pts.length - 1) {
            const f = seg > 1e-6 ? (target - acc) / seg : 0;
            px = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f;
            py = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f;
            break;
          }
          acc += seg;
        }
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, TAU);
        ctx.fillStyle = 'rgba(255,250,228,0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(122,92,58,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
    const drawRope = (ax: number, ay: number, bx: number, by: number): void => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = '#d9b77c';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
    };
    if (!roto.carrierCandyRopeCut) drawRope(candyAx, candyAy + 14, state.candyX, state.candyY - 24);
    if (!roto.carrierLogCut && !roto.logHeld) {
      drawRope(logAx, logAy + 14, roto.logX, roto.logY - roto.logR + 4);
    }
    this.drawAnchor(ctx, candyAx, candyAy, false);
    this.drawAnchor(ctx, logAx, logAy, false);
    // 圆木盘（原创年轮木切片）：沿点线轨道循环巡回，全程可见（carrierLogGone 保持 false）
    if (!roto.carrierLogGone) {
      ctx.save();
      ctx.translate(roto.logX, roto.logY);
      ctx.rotate(roto.logRot);
      ctx.fillStyle = 'rgba(30,48,18,0.22)';
      ctx.beginPath();
      ctx.ellipse(3, 6, roto.logR, roto.logR * 0.94, 0, 0, TAU);
      ctx.fill();
      this.drawWoodSlice(ctx, roto.logR, 13);
      ctx.restore();
    }
    // 碗叶里的团仔
    const omHappy = state.levelStatus === 'won' || state.mouthEat > 0.2;
    const omSad = state.levelStatus === 'failed' || state.sadTimer > 0;
    this.drawCreature(
      ctx,
      state.mouthX,
      state.mouthY,
      state.time,
      omHappy,
      omSad,
      state.mouthEat > 0 ? 0.6 : 0.3,
      0,
      0,
      state.mouthEat,
      false,
      false,
      1.7,
      0.58,
    );
  }

  // ---------- 1-10 Roto ----------

  private drawClaw24(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.claw24;
    const def = state.level.claw24;
    if (!st || !def) return;
    const time = state.time || 0;

    // 顶部奶白圆点轨道
    ctx.save();
    ctx.fillStyle = 'rgba(255,248,230,0.92)';
    for (let x = def.track.x1; x <= def.track.x2 + 0.01; x += def.track.gap) {
      ctx.beginPath();
      ctx.arc(x, def.track.y, 5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 底部宽平深绿大叶碗
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(def.bowl[0].x, def.bowl[0].y);
    for (let i = 1; i < def.bowl.length; i++) ctx.lineTo(def.bowl[i].x, def.bowl[i].y);
    ctx.strokeStyle = '#123f26';
    ctx.lineWidth = def.bowlThickness;
    ctx.stroke();
    ctx.strokeStyle = '#2f7d46';
    ctx.lineWidth = def.bowlThickness * 0.42;
    ctx.stroke();
    ctx.restore();

    // 中央深绿三爪厚叶杯
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(def.claw[0].x, def.claw[0].y);
    for (let i = 1; i < def.claw.length; i++) ctx.lineTo(def.claw[i].x, def.claw[i].y);
    ctx.closePath();
    ctx.fillStyle = '#1f6b3d';
    ctx.fill();
    ctx.strokeStyle = '#0d3520';
    ctx.lineWidth = 12;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(def.claw[1].x, def.claw[1].y);
    ctx.quadraticCurveTo(def.claw[2].x, def.claw[2].y + 26, def.claw[4].x, def.claw[4].y);
    ctx.strokeStyle = '#2a8048';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // 吹气高亮环（壶身与风线由 drawBlowers 绘制）
    if (st.blowT > 0 && state.blowers[0] && state.blowers[0].blowing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(160,225,255,0.75)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(def.blower.x, def.blower.y, def.blower.r + 10 + Math.sin(time * 12) * 4, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 持久棕色绳：糖果 ↔ 圆木盘永不断开（随真实位置每帧更新）
    if (!st.candyEaten) {
      const ax = st.candyX + 15;
      const ay = st.candyY + 23;
      const bx = st.logX - 18;
      const by = st.logY - 18;
      ctx.save();
      ctx.strokeStyle = '#7a4a24';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2 + 10, (ay + by) / 2 - 14, bx, by);
      ctx.stroke();
      ctx.strokeStyle = '#b07a44';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // 年轮圆木盘（左槽 → 被吹到右槽）
    ctx.save();
    ctx.translate(st.logX, st.logY);
    ctx.rotate(st.logRot);
    this.drawWoodSlice(ctx, def.logR, 24);
    ctx.restore();

    // 轨道 Roto
    this.drawRelay18Roto(ctx, st.rotoX, st.rotoY, time, st.rotoCarrying, st.rotoDir);
  }

  private drawCradle23(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.cradle23;
    const def = state.level.cradle23;
    if (!st || !def) return;
    const time = state.time || 0;
    const leafPath = (pts: readonly { readonly x: number; readonly y: number }[]): void => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[i - 1];
        const mx = (prev.x + p.x) / 2;
        const my = (prev.y + p.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.closePath();
    };
    // 底部深绿大微笑叶
    leafPath(def.bigLeaf);
    const bigGrad = ctx.createLinearGradient(360, 620, 900, 820);
    bigGrad.addColorStop(0, '#2f7a42');
    bigGrad.addColorStop(0.55, '#1e5c38');
    bigGrad.addColorStop(1, '#164a2f');
    ctx.fillStyle = bigGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,44,28,0.7)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = 'rgba(126,201,120,0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(400, 640);
    ctx.quadraticCurveTo(560, 770, 790, 735);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,72,42,0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(560, 712);
    ctx.quadraticCurveTo(680, 748, 820, 704);
    ctx.stroke();
    ctx.restore();
    // 左侧小深绿叶台
    leafPath(def.smallLeaf);
    const smallGrad = ctx.createLinearGradient(355, 425, 490, 505);
    smallGrad.addColorStop(0, '#3a8a4a');
    smallGrad.addColorStop(1, '#1c5836');
    ctx.fillStyle = smallGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,44,28,0.65)';
    ctx.lineWidth = 6;
    ctx.stroke();
    // 顶部深绿弯叶托盘/摇篮
    leafPath(def.tray);
    const trayGrad = ctx.createLinearGradient(335, 150, 955, 285);
    trayGrad.addColorStop(0, '#2f7a42');
    trayGrad.addColorStop(0.5, '#1f6139');
    trayGrad.addColorStop(1, '#174d30');
    ctx.fillStyle = trayGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(9,40,26,0.75)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = 'rgba(140,214,130,0.6)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(350, 185);
    ctx.quadraticCurveTo(645, 160, 940, 190);
    ctx.stroke();
    for (const vx of [430, 560, 645, 760, 880]) {
      ctx.beginPath();
      ctx.moveTo(vx, 205);
      ctx.lineTo(vx + (vx - 645) * 0.06, 262);
      ctx.stroke();
    }
    ctx.restore();
    // 蓝环锚点
    this.drawAnchor(ctx, def.anchorRing.x, def.anchorRing.y, !st.ropesCut[0]);
    // 悬吊绳（左可切 / 右固定）
    const drawRope = (ax: number, ay: number, bx: number, by: number): void => {
      ctx.save();
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(214,166,104,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    };
    drawRope(def.ropeFixedTop.x, def.ropeFixedTop.y, def.ropeFixedBottom.x, def.ropeFixedBottom.y);
    if (!st.ropesCut[1]) drawRope(def.rope1Top.x, def.rope1Top.y, def.rope1Bottom.x, def.rope1Bottom.y);
    if (!st.ropesCut[0]) drawRope(def.rope0Top.x, def.rope0Top.y, def.rope0Bottom.x, def.rope0Bottom.y);
    // 悬吊木板（绕右端固定点真实倾斜）
    const tilt = st.plankAngle;
    ctx.save();
    ctx.translate(def.plank.pivotX, def.plank.pivotY);
    ctx.rotate(tilt);
    ctx.translate(-def.plank.pivotX, -def.plank.pivotY);
    const px1 = Math.min(def.plank.x1, def.plank.x2);
    const px2 = Math.max(def.plank.x1, def.plank.x2);
    const pcy = (def.plank.y1 + def.plank.y2) / 2;
    const th = def.plank.thickness;
    ctx.fillStyle = '#c98a4b';
    ctx.strokeStyle = '#6f4420';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px1 + 10, pcy - th / 2);
    ctx.lineTo(px2 - 10, pcy - th / 2);
    ctx.quadraticCurveTo(px2, pcy - th / 2, px2, pcy);
    ctx.quadraticCurveTo(px2, pcy + th / 2, px2 - 10, pcy + th / 2);
    ctx.lineTo(px1 + 10, pcy + th / 2);
    ctx.quadraticCurveTo(px1, pcy + th / 2, px1, pcy);
    ctx.quadraticCurveTo(px1, pcy - th / 2, px1 + 10, pcy - th / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(122,74,32,0.55)';
    ctx.lineWidth = 3;
    for (let i = 1; i <= 3; i++) {
      const ly = pcy - th / 2 + (th * i) / 4;
      ctx.beginPath();
      ctx.moveTo(px1 + 14, ly);
      ctx.lineTo(px2 - 14, ly);
      ctx.stroke();
    }
    ctx.restore();
    // 顶部两圆木 + 短连接杆
    const wob = st.blowLT > 0 || st.blowRT > 0 ? Math.sin(time * 9) * 0.08 : 0;
    ctx.save();
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(def.logBar.x1, def.logBar.y1);
    ctx.lineTo(def.logBar.x2, def.logBar.y2);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < def.logs.length; i++) {
      const lg = def.logs[i];
      ctx.save();
      ctx.translate(lg.x, lg.y);
      ctx.rotate(wob * (i === 0 ? 1 : -1));
      this.drawWoodSlice(ctx, lg.r, 31 + i);
      ctx.restore();
    }
    // 两只蓝色吹风壶
    for (let i = 0; i < def.blowers.length; i++) {
      const b = def.blowers[i];
      const blowing = i === 0 ? st.blowLT > 0 : st.blowRT > 0;
      const ang = Math.atan2(b.dirY, b.dirX);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.fillStyle = blowing ? '#4fb6f2' : '#3a97d4';
      ctx.strokeStyle = '#1f5f92';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = blowing ? '#7fd2ff' : '#4aa7e0';
      ctx.beginPath();
      ctx.moveTo(b.r * 0.62, -b.r * 0.38);
      ctx.lineTo(b.r * 1.22, -b.r * 0.16);
      ctx.lineTo(b.r * 1.22, b.r * 0.16);
      ctx.lineTo(b.r * 0.62, b.r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(230,248,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(-b.r * 0.28, -b.r * 0.32, b.r * 0.34, b.r * 0.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
      if (blowing) {
        ctx.strokeStyle = 'rgba(200,240,255,0.85)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const yoff = (k - 1) * 16;
          const shift = ((time * 260 + k * 26) % 60);
          ctx.beginPath();
          ctx.moveTo(b.r * 1.3 + shift, yoff);
          ctx.lineTo(b.r * 1.3 + shift + 26, yoff);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // 糖果由通用 drawCandy 按 state.candyX/Y/rot 绘制
  }

  private drawRelay22(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.relay22;
    const def = state.level.relay22;
    if (!st || !def) return;
    const time = state.time || 0;

    const drawDots = (pts: readonly { readonly x: number; readonly y: number }[], spacing: number): void => {
      ctx.save();
      ctx.fillStyle = 'rgba(255,250,228,0.92)';
      let carry = 0;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1].x;
        const ay = pts[i - 1].y;
        const bx = pts[i].x;
        const by = pts[i].y;
        const len = Math.hypot(bx - ax, by - ay);
        if (len <= 0) continue;
        let d = carry;
        while (d < len) {
          const u = d / len;
          ctx.beginPath();
          ctx.arc(ax + (bx - ax) * u, ay + (by - ay) * u, 4.5, 0, TAU);
          ctx.fill();
          d += spacing;
        }
        carry = d - len;
      }
      ctx.restore();
    };

    const drawLeafBar = (
      a: { readonly x: number; readonly y: number },
      b: { readonly x: number; readonly y: number },
      width: number,
    ): void => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#143d20';
      ctx.lineWidth = width + 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      const grad = ctx.createLinearGradient(a.x, a.y - width / 2, a.x, a.y + width / 2);
      grad.addColorStop(0, '#2f7a3e');
      grad.addColorStop(0.55, '#1f5a2e');
      grad.addColorStop(1, '#123a1e');
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    };

    const drawWoodBoard = (p: {
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly thickness: number;
    }): void => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = p.thickness + 6;
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
      const grad = ctx.createLinearGradient(p.x1, p.y1, p.x2, p.y2);
      grad.addColorStop(0, '#e8b877');
      grad.addColorStop(0.5, '#c98a4c');
      grad.addColorStop(1, '#8a5626');
      ctx.strokeStyle = grad;
      ctx.lineWidth = p.thickness;
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(74,44,20,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x1 + 6, p.y1 - 4);
      ctx.lineTo(p.x2 - 6, p.y2 - 4);
      ctx.stroke();
      ctx.restore();
    };

    drawDots(def.topTrack, 26);
    drawDots(def.midTrack, 26);

    for (const pl of def.pillars) {
      ctx.save();
      const r = Math.min(pl.w, pl.h) / 2;
      const x = pl.x - pl.w / 2;
      const y = pl.y - pl.h / 2;
      ctx.fillStyle = '#143d20';
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 3, pl.w + 6, pl.h + 6, r + 3);
      ctx.fill();
      const g = ctx.createLinearGradient(x, y, x + pl.w, y + pl.h);
      g.addColorStop(0, '#2f7a3e');
      g.addColorStop(0.55, '#1f5a2e');
      g.addColorStop(1, '#123a1e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, pl.w, pl.h, r);
      ctx.fill();
      ctx.restore();
    }

    for (const bed of def.leafBeds) drawLeafBar(bed[0], bed[1], 34);
    drawWoodBoard(def.topPlank);
    drawWoodBoard(def.bottomPlank);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const chair = def.uChair;
    const strokeChair = (color: string, w: number): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(chair[0].x, chair[0].y);
      for (let i = 1; i < chair.length; i++) ctx.lineTo(chair[i].x, chair[i].y);
      ctx.stroke();
    };
    strokeChair('#143d20', 48);
    strokeChair('#1f5a2e', 42);
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7a4a22';
    ctx.lineWidth = 8;
    if (!st.ropesCut[0] && !st.candyEaten) {
      ctx.beginPath();
      ctx.moveTo(def.ropeAnchors[0].x, def.ropeAnchors[0].y);
      ctx.lineTo(st.candyX, st.candyY + 15);
      ctx.stroke();
    }
    if (!st.ropesCut[1] && !st.logGone) {
      ctx.beginPath();
      ctx.moveTo(def.ropeAnchors[1].x, def.ropeAnchors[1].y);
      ctx.lineTo(st.logX + 28, st.logY + 30);
      ctx.stroke();
    }
    ctx.restore();

    if (!st.logGone) {
      ctx.save();
      ctx.translate(st.logX, st.logY);
      ctx.rotate(st.logRot);
      this.drawWoodSlice(ctx, def.logR, 22);
      ctx.restore();
    }

    if (!st.candyEaten) {
      ctx.save();
      ctx.translate(st.candyX, st.candyY);
      ctx.rotate(st.candyRot + Math.sin(time * 2.2) * 0.06);
      ctx.fillStyle = '#b3202c';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#7d1320';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = '#fff4e6';
      ctx.lineWidth = 5;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 11, i * Math.PI, i * Math.PI + Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    const carryingA = st.candyCarrier === 'A';
    const carryingB = st.candyCarrier === 'B' || st.logCarrier === 'B';
    this.drawRelay18Roto(ctx, st.rotoAX, st.rotoAY, time, carryingA, st.rotoADir);
    this.drawRelay18Roto(ctx, st.rotoBX, st.rotoBY, time + 0.6, carryingB, st.rotoBDir);
  }

  private drawRelay18(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.relay18;
    const def = state.level.relay18;
    if (!st || !def) return;
    const time = state.time;
    // 顶部弯曲深绿树枝
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#173d24';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(446, 112);
    ctx.quadraticCurveTo(660, 46, 876, 112);
    ctx.stroke();
    ctx.strokeStyle = '#2f6b3a';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(450, 108);
    ctx.quadraticCurveTo(660, 46, 872, 108);
    ctx.stroke();
    ctx.strokeStyle = '#66a84e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(470, 94);
    ctx.quadraticCurveTo(660, 42, 850, 94);
    ctx.stroke();
    ctx.fillStyle = '#255a33';
    ctx.beginPath();
    ctx.ellipse(430, 118, 30, 13, -0.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(892, 118, 30, 13, 0.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 奶白圆点轨道
    this.drawRelay18Dots(ctx, def.upperTrack, 28, 4.2, 'rgba(255,248,224,0.92)');
    this.drawRelay18Dots(ctx, def.lowerTrack, 28, 4.2, 'rgba(255,248,224,0.92)');

    // 中间椭圆叶台
    const pf = def.platform;
    ctx.save();
    ctx.fillStyle = 'rgba(10,26,16,0.3)';
    ctx.beginPath();
    ctx.ellipse(pf.x, pf.y + 12, pf.rx * 0.95, pf.ry * 0.5, 0, 0, TAU);
    ctx.fill();
    const platGrad = ctx.createRadialGradient(pf.x - 14, pf.y - 8, 6, pf.x, pf.y, pf.rx);
    platGrad.addColorStop(0, '#3f8448');
    platGrad.addColorStop(0.65, '#28613a');
    platGrad.addColorStop(1, '#173f27');
    ctx.fillStyle = platGrad;
    ctx.beginPath();
    ctx.ellipse(pf.x, pf.y, pf.rx, pf.ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#122f1e';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,214,120,0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(pf.x, pf.y - 2, pf.rx - 10, Math.max(4, pf.ry - 6), 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,54,32,0.55)';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(pf.x + i * 18, pf.y - pf.ry + 4);
      ctx.lineTo(pf.x + i * 24, pf.y + pf.ry - 4);
      ctx.stroke();
    }
    ctx.restore();

    // 底部左侧深绿碗叶
    const bw = def.bowl;
    ctx.save();
    ctx.fillStyle = 'rgba(8,22,14,0.32)';
    ctx.beginPath();
    ctx.ellipse(bw.x, bw.y + 4, bw.rx * 1.05, bw.ry * 0.55, 0, 0, TAU);
    ctx.fill();
    const bowlGrad = ctx.createLinearGradient(
      bw.x - bw.rx,
      bw.y - bw.ry,
      bw.x + bw.rx,
      bw.y + bw.ry,
    );
    bowlGrad.addColorStop(0, '#3b7d43');
    bowlGrad.addColorStop(0.55, '#255a34');
    bowlGrad.addColorStop(1, '#163c25');
    ctx.fillStyle = bowlGrad;
    ctx.beginPath();
    ctx.moveTo(bw.x - bw.rx, bw.y - 26);
    ctx.quadraticCurveTo(bw.x - bw.rx * 0.7, bw.y + bw.ry, bw.x, bw.y + bw.ry);
    ctx.quadraticCurveTo(bw.x + bw.rx * 0.7, bw.y + bw.ry, bw.x + bw.rx, bw.y - 18);
    ctx.quadraticCurveTo(bw.x + bw.rx * 0.55, bw.y - bw.ry, bw.x, bw.y - bw.ry);
    ctx.quadraticCurveTo(bw.x - bw.rx * 0.55, bw.y - bw.ry, bw.x - bw.rx, bw.y - 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#102e1c';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,222,128,0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bw.x - bw.rx * 0.8, bw.y - bw.ry * 0.35);
    ctx.quadraticCurveTo(bw.x, bw.y - bw.ry - 2, bw.x + bw.rx * 0.8, bw.y - bw.ry * 0.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16,44,28,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bw.x, bw.y - bw.ry + 4);
    ctx.lineTo(bw.x, bw.y + bw.ry - 6);
    ctx.stroke();
    ctx.restore();

    // 蓝锚点
    this.drawAnchor(ctx, def.anchors[0].x, def.anchors[0].y, !st.ropesCut[0]);
    this.drawAnchor(ctx, def.anchors[1].x, def.anchors[1].y, !st.ropesCut[1]);

    // 悬吊绳（断后留短垂头）
    if (!st.ropesCut[0]) {
      this.drawSimpleRope(ctx, def.anchors[0].x, def.anchors[0].y + 12, st.logX, st.logY - def.log.r * 0.5);
    } else {
      this.drawSimpleRope(ctx, def.anchors[0].x, def.anchors[0].y + 12, def.anchors[0].x + 3, def.anchors[0].y + 38);
    }
    if (!st.ropesCut[1]) {
      this.drawSimpleRope(ctx, def.anchors[1].x, def.anchors[1].y + 12, st.candyX, st.candyY - def.candyR * 0.85);
    } else {
      this.drawSimpleRope(ctx, def.anchors[1].x, def.anchors[1].y + 12, def.anchors[1].x - 3, def.anchors[1].y + 38);
    }

    // 圆木（年轮，r=44）
    if (!st.logGone) {
      ctx.save();
      ctx.translate(st.logX, st.logY);
      ctx.rotate(st.logRot);
      this.drawWoodSlice(ctx, def.log.r, 18);
      ctx.restore();
    }

    // 团仔被小飞侠携带时的蓝色光环
    if (st.omState === 'carried') {
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      ctx.save();
      ctx.translate(st.omX, st.omY);
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(92,176,255,0.2)';
      ctx.strokeStyle = 'rgba(120,206,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 小飞侠携带时的抓拽连线
    if (st.rotoACarrying) {
      const tx = st.logCarriedBy === 'rotoA' ? st.logX : st.candyX;
      const ty = st.logCarriedBy === 'rotoA' ? st.logY : st.candyY;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(st.rotoAX, st.rotoAY + 12);
      ctx.lineTo(tx, ty - 12);
      ctx.stroke();
      ctx.restore();
    }

    // 两只小飞侠
    this.drawRelay18Roto(ctx, st.rotoAX, st.rotoAY, time, st.rotoACarrying, st.rotoADir);
    this.drawRelay18Roto(ctx, st.rotoBX, st.rotoBY, time + 0.6, st.rotoBCarrying, st.rotoBDir);
  }

  private drawRelay18Dots(
    ctx: CanvasRenderingContext2D,
    points: readonly { readonly x: number; readonly y: number }[],
    spacing: number,
    radius: number,
    color: string,
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 1; i < points.length; i++) {
      const ax = points[i - 1].x;
      const ay = points[i - 1].y;
      const bx = points[i].x;
      const by = points[i].y;
      const seg = Math.hypot(bx - ax, by - ay);
      if (seg <= 0) continue;
      const n = Math.max(1, Math.round(seg / spacing));
      for (let k = 0; k < n; k++) {
        const u = k / n;
        ctx.beginPath();
        ctx.arc(ax + (bx - ax) * u, ay + (by - ay) * u, radius, 0, TAU);
        ctx.fill();
      }
    }
    const last = points[points.length - 1];
    if (last) {
      ctx.beginPath();
      ctx.arc(last.x, last.y, radius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRelay18Roto(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    carrying: boolean,
    dir: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(time * 5) * 0.06);
    const spin = time * 26;
    ctx.save();
    ctx.translate(0, -24);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#dff4ff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(spin) * 19, Math.sin(spin) * 5);
    ctx.lineTo(-Math.cos(spin) * 19, -Math.sin(spin) * 5);
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.lineTo(19, 0);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#4b6b7a';
    ctx.beginPath();
    ctx.rect(-2.5, -24, 5, 10);
    ctx.fill();
    const body = ctx.createRadialGradient(-6, -8, 3, 0, 0, 22);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.6, '#f2f7f5');
    body.addColorStop(1, '#c9d8d2');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 17, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4c6470';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#23343d';
    ctx.beginPath();
    ctx.arc(dir >= 0 ? 5 : -5, -3, 3, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dir >= 0 ? 12 : -12, -3, 3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#6a818c';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, 13);
    ctx.lineTo(-9, carrying ? 23 : 19);
    ctx.moveTo(7, 13);
    ctx.lineTo(9, carrying ? 23 : 19);
    ctx.stroke();
    ctx.restore();
  }

  /** 1-19 专用：W 顶叶托 + 上叶杯/蓝鱼 + 圆木 + 红气球 + A 字木屋（刚体片段）+ 碗叶 + 点线轨道/Roto */
  private drawCarry19(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.carry19;
    const def = state.level.carry19;
    if (!st || !def) return;
    const time = state.time || 0;

    // 顶部 W 形深绿叶托
    const branch = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      w: number,
      color: string,
    ) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    branch(480, 110, 560, 158, def.anchor.x, def.anchor.y, 17, '#235a31');
    branch(def.anchor.x, def.anchor.y, 752, 152, 840, 80, 17, '#235a31');
    branch(492, 108, 566, 148, def.anchor.x, def.anchor.y - 3, 4, '#3c7d48');
    branch(def.anchor.x, def.anchor.y - 3, 748, 142, 830, 80, 4, '#3c7d48');
    for (const [lx, ly, lr] of [
      [512, 126, 10],
      [548, 142, 9],
      [592, 136, 10],
      [630, 118, 9],
      [690, 122, 10],
      [734, 136, 9],
      [782, 116, 10],
      [814, 94, 9],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr, lr * 0.55, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#2f6d3b';
      ctx.fill();
    }

    // 锚点与顶绳（真实连接糖果；断后留残端）
    this.drawAnchor(ctx, def.anchor.x, def.anchor.y, !st.ropeCut);
    if (!st.ropeCut) {
      this.drawSimpleRope(ctx, def.anchor.x, def.anchor.y + 6, st.candyX, st.candyY - 18);
    } else {
      ctx.beginPath();
      ctx.moveTo(def.anchor.x, def.anchor.y + 8);
      ctx.quadraticCurveTo(def.anchor.x - 4, def.anchor.y + 20, def.anchor.x + 2, def.anchor.y + 30);
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#9a7444';
      ctx.stroke();
    }

    // 点线弧轨迹（Roto 巡逻路径）
    {
      let acc = 0;
      let nextD = 0;
      for (let i = 1; i < def.track.length; i++) {
        const a = def.track[i - 1];
        const b = def.track[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        while (nextD <= acc + segLen) {
          const u = segLen > 0 ? (nextD - acc) / segLen : 0;
          const px = a.x + (b.x - a.x) * u;
          const py = a.y + (b.y - a.y) * u;
          ctx.beginPath();
          ctx.arc(px, py, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(247,241,222,0.85)';
          ctx.fill();
          nextD += 28;
        }
        acc += segLen;
      }
    }

    // 底部深绿碗叶
    const bw = def.bowl;
    const rimY = bw.y - bw.ry * 0.8;
    const bottomY = bw.y + bw.ry * 0.9;
    ctx.beginPath();
    ctx.moveTo(bw.x - bw.rx, rimY);
    ctx.quadraticCurveTo(bw.x - bw.rx * 0.5, rimY - 14, bw.x, rimY - 6);
    ctx.quadraticCurveTo(bw.x + bw.rx * 0.5, rimY - 14, bw.x + bw.rx, rimY);
    ctx.quadraticCurveTo(bw.x + bw.rx * 0.72, bottomY, bw.x, bottomY);
    ctx.quadraticCurveTo(bw.x - bw.rx * 0.72, bottomY, bw.x - bw.rx, rimY);
    ctx.closePath();
    ctx.fillStyle = '#255c33';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#173f22';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,190,120,0.25)';
    ctx.lineWidth = 3;
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const x = bw.x - bw.rx + bw.rx * 2 * t;
      ctx.beginPath();
      ctx.moveTo(x, rimY + 12);
      ctx.quadraticCurveTo(x + (t - 0.5) * 26, (rimY + bottomY) / 2, x + (t - 0.5) * 48, bottomY - 12);
      ctx.stroke();
    }

    // 上叶杯（椭圆浅杯 + 右沿栖架托住圆木）
    const cup = def.cup;
    {
      const cg = ctx.createLinearGradient(cup.x, cup.y - cup.ry, cup.x, cup.y + cup.ry);
      cg.addColorStop(0, '#3d8049');
      cg.addColorStop(0.55, '#2c6b3a');
      cg.addColorStop(1, '#1c4827');
      ctx.beginPath();
      ctx.ellipse(cup.x, cup.y, cup.rx, cup.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#1c4827';
      ctx.stroke();
      // 杯内叶脉
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cup.x, cup.y, cup.rx - 8, cup.ry - 8, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(130,200,130,0.28)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = Math.PI + (i / 5) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(cup.x, cup.y + cup.ry * 0.2);
        ctx.quadraticCurveTo(
          cup.x + Math.cos(a) * cup.rx * 0.5,
          cup.y + Math.sin(a) * cup.ry * 0.5,
          cup.x + Math.cos(a) * cup.rx * 0.95,
          cup.y + Math.sin(a) * cup.ry * 0.95,
        );
        ctx.stroke();
      }
      ctx.restore();
      // 右上栖架（圆木落座的小凸沿）
      const perch = def.logPerch;
      ctx.beginPath();
      ctx.moveTo(perch.x1, perch.y + 8);
      ctx.quadraticCurveTo((perch.x1 + perch.x2) / 2, perch.y - 6, perch.x2, perch.y + 10);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#2f6d3b';
      ctx.stroke();
    }

    // 杯内蓝鱼装饰（纯视觉，点按无效果）
    {
      const fx = def.fish.x;
      const fy = def.fish.y;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-0.22);
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(-46, -14);
      ctx.lineTo(-42, 0);
      ctx.lineTo(-46, 14);
      ctx.closePath();
      ctx.fillStyle = '#2f78bd';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#4aa3ea';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#235a94';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, -13);
      ctx.quadraticCurveTo(4, -24, 14, -18);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2f78bd';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, -3, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#102a44';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(15, -4, 1.1, 0, Math.PI * 2);
      ctx.fillStyle = '#eaf6ff';
      ctx.fill();
      ctx.restore();
    }

    // A 字木屋：完整时画梁/屋顶/底座与蓝钉；散架后按片段刚体位置旋转绘制
    if (st.houseIntact) {
      const f = def.frame;
      const wood = '#b07a3e';
      const hinge = '#3f8fd8';
      const beam = (x0: number, y0: number, x1: number, y1: number, w: number) => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.strokeStyle = wood;
        ctx.stroke();
        ctx.lineWidth = Math.max(2, w * 0.28);
        ctx.strokeStyle = 'rgba(125,82,36,0.55)';
        ctx.stroke();
      };
      beam(f.top.x, f.top.y, f.leftFoot.x, f.leftFoot.y, 24);
      beam(f.top.x, f.top.y, f.rightFoot.x, f.rightFoot.y, 24);
      const baseY = Math.max(f.leftFoot.y, f.rightFoot.y) - 12;
      beam(f.leftFoot.x + f.baseInset, baseY, f.rightFoot.x - f.baseInset, baseY, 20);
      beam(f.top.x - f.roofHalfWidth, f.top.y, f.top.x + f.roofHalfWidth, f.top.y, 26);
      const arc = (x: number, y: number, r: number, a0: number, a1: number) => {
        ctx.beginPath();
        ctx.arc(x, y, r, a0, a1);
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = hinge;
        ctx.stroke();
      };
      arc(f.top.x, f.top.y + 16, 20, Math.PI * 1.1, Math.PI * 1.9);
      arc(f.leftFoot.x, f.leftFoot.y - 12, 17, Math.PI * 1.2, Math.PI * 1.95);
      arc(f.rightFoot.x, f.rightFoot.y - 12, 17, Math.PI * 1.05, Math.PI * 1.8);
    } else {
      for (const p of st.pieces) {
        if (p.gone) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const w = p.radius * 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-p.halfLen, 0);
        ctx.lineTo(p.halfLen, 0);
        ctx.lineWidth = w;
        ctx.strokeStyle = p.kind === 'roof' ? '#9a6a34' : p.kind === 'base' ? '#a8733a' : '#b07a3e';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-p.halfLen + 6, -p.radius * 0.34);
        ctx.lineTo(p.halfLen - 6, -p.radius * 0.34);
        ctx.lineWidth = Math.max(2, p.radius * 0.5);
        ctx.strokeStyle = 'rgba(255,225,170,0.35)';
        ctx.stroke();
        if (p.kind === 'beam') {
          ctx.fillStyle = '#3f8fd8';
          for (const sx of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(sx * (p.halfLen - 9), 0, 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // 年轮圆木盘
    ctx.save();
    ctx.translate(st.logX, st.logY);
    ctx.rotate(st.logRot);
    this.drawWoodSlice(ctx, def.log.r, 19);
    ctx.restore();

    // 红气球与气球绳（脱离屋顶后只留短飘带，随浮力上浮）
    const br = def.balloon.r;
    if (!st.balloonGone && st.balloonY > -120) {
      if (!st.balloonReleased) {
        this.drawSimpleRope(
          ctx,
          st.balloonX,
          st.balloonY + br * 0.9,
          def.balloonRopeEnd.x,
          def.balloonRopeEnd.y,
        );
      } else {
        ctx.beginPath();
        ctx.moveTo(st.balloonX, st.balloonY + br * 0.92);
        ctx.quadraticCurveTo(
          st.balloonX + Math.sin(time * 8) * 8,
          st.balloonY + br + 18,
          st.balloonX + Math.sin(time * 6) * 5,
          st.balloonY + br + 34,
        );
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#9a7444';
        ctx.stroke();
      }
      this.drawBalloonShape(ctx, st.balloonX, st.balloonY, br, time * 2.2);
    }

    // Roto（白色螺旋桨小飞虫）
    ctx.save();
    ctx.translate(st.rotoX, st.rotoY);
    ctx.save();
    ctx.rotate(time * 16);
    ctx.beginPath();
    ctx.ellipse(0, -13, 26, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(250,248,240,0.92)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 13, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#f4f1e8';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#8a8a80';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-5, -2, 2.4, 0, Math.PI * 2);
    ctx.arc(5, -2, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#2b2b2b';
    ctx.fill();
    if (st.rotoCarrying !== null) {
      const holdY = st.rotoCarrying === 'log' ? 20 : 14;
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(-6, holdY);
      ctx.moveTo(6, 12);
      ctx.lineTo(6, holdY);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#9a7444';
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 1-20 专用：四条深绿弯叶臂 + 三红气球 + 弧形棕绳 + 底锚点 + Roto/圆点弧线轨道 */
  /** 1-21 专用：深绿大叶/碗叶平台 + 四红气球细棕绳 + 三只年轮圆木 + 木棍连接（原创程序化绘制） */
  private drawNet21(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.net21;
    const def = state.level.net21;
    if (!st || !def) return;
    const time = state.time || 0;
    const lv = def.leaves;

    const drawRoundLeaf = (cx: number, cy: number, r: number, seed: number): void => {
      ctx.save();
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.15, cx, cy, r);
      g.addColorStop(0, '#2f7a3e');
      g.addColorStop(0.55, '#1f5a2e');
      g.addColorStop(1, '#143d20');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#12351c';
      ctx.lineWidth = Math.max(4, r * 0.06);
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = 'rgba(120,190,120,0.28)';
      ctx.lineWidth = Math.max(2, r * 0.03);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + seed * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.18, cy + Math.sin(a) * r * 0.18);
        ctx.quadraticCurveTo(
          cx + Math.cos(a + 0.35) * r * 0.6,
          cy + Math.sin(a + 0.35) * r * 0.6,
          cx + Math.cos(a) * r * 0.95,
          cy + Math.sin(a) * r * 0.95,
        );
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    };
    drawRoundLeaf(lv.top.x, lv.top.y, lv.top.r, 1);
    drawRoundLeaf(lv.mid.x, lv.mid.y, lv.mid.r, 2);

    // 右侧小船形叶
    ctx.save();
    ctx.translate(lv.boat.x, lv.boat.y);
    const bg = ctx.createLinearGradient(0, -lv.boat.ry, 0, lv.boat.ry);
    bg.addColorStop(0, '#2f7a3e');
    bg.addColorStop(1, '#143d20');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, lv.boat.rx, lv.boat.ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#12351c';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // 底部碗叶平台
    const bw = lv.bowl;
    const bowlG = ctx.createLinearGradient(0, bw.topY, 0, bw.bottomY);
    bowlG.addColorStop(0, '#2f7a3e');
    bowlG.addColorStop(0.55, '#1f5a2e');
    bowlG.addColorStop(1, '#0f3018');
    ctx.fillStyle = bowlG;
    ctx.beginPath();
    ctx.moveTo(bw.x1, bw.topY);
    ctx.quadraticCurveTo((bw.x1 + bw.x2) / 2, bw.topY + 20, bw.x2, bw.topY);
    ctx.quadraticCurveTo(bw.x2 - 6, bw.bottomY, (bw.x1 + bw.x2) / 2, bw.bottomY);
    ctx.quadraticCurveTo(bw.x1 + 6, bw.bottomY, bw.x1, bw.topY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#12351c';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,190,120,0.25)';
    ctx.lineWidth = 3;
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const x = bw.x1 + (bw.x2 - bw.x1) * t;
      ctx.beginPath();
      ctx.moveTo(x, bw.topY + 12);
      ctx.quadraticCurveTo(x + (t - 0.5) * 30, (bw.topY + bw.bottomY) / 2, x + (t - 0.5) * 60, bw.bottomY - 12);
      ctx.stroke();
    }

    const nodePos = (name: string): { x: number; y: number } | null => {
      if (name === 'candy') return { x: st.candyX, y: st.candyY };
      const idx = name === 'log0' ? 0 : name === 'log1' ? 1 : 2;
      if (st.logsGone[idx]) return null;
      return { x: st.logsX[idx], y: st.logsY[idx] };
    };

    // 棕色木棍连接（圆木断落后对应木棍消失）
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a5a2c';
    ctx.lineWidth = 7;
    for (let si = 0; si < def.sticks.length; si++) {
      if (st.ropesCut?.[si]) continue;
      const [a, b] = def.sticks[si];
      const pa = nodePos(a);
      const pb = nodePos(b);
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    ctx.restore();

    // 四只红气球 + 细棕绳（爆掉后消失）
    for (let i = 0; i < 4; i++) {
      const bp = def.balloons[i];
      if (!st.balloonsAlive[i]) continue;
      const bx = st.balloonX?.[i] ?? def.balloons[i].x;
      const by = st.balloonY?.[i] ?? def.balloons[i].y;
      const target = nodePos(def.ropeTargets[i]);
      if (target) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by + bp.r * 0.9);
        ctx.quadraticCurveTo((bx + target.x) / 2, (by + target.y) / 2, target.x, target.y);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#8a6438';
        ctx.stroke();
        ctx.restore();
      }
      this.drawBalloonShape(ctx, bx, by + Math.sin(time * 2.2 + i) * 2.2, bp.r, time * 2 + i);
    }

    // 三只大年轮圆木盘（坠落旋转）
    for (let i = 0; i < 3; i++) {
      if (st.logsGone[i]) continue;
      const ld = def.logs[i];
      ctx.save();
      ctx.translate(st.logsX[i], st.logsY[i]);
      ctx.rotate(st.logsRot[i]);
      this.drawWoodSlice(ctx, ld.r, 20 + i);
      ctx.restore();
    }
  }

  private drawLift20(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const st = state.lift20;
    const def = state.level.lift20;
    if (!st || !def) return;
    const time = state.time || 0;

    // 四条深绿弯叶臂
    const drawArm = (pts: readonly { readonly x: number; readonly y: number }[], w: number): void => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.strokeStyle = '#1f5a2e';
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.strokeStyle = '#2f7a3e';
      ctx.lineWidth = Math.max(3, w * 0.32);
      ctx.stroke();
      ctx.restore();
    };
    for (const arm of def.leafArms) drawArm(arm, 26);

    // 奶白圆点弧线轨道
    let acc = 0;
    let nextD = 0;
    for (let i = 1; i < def.track.length; i++) {
      const a = def.track[i - 1];
      const b = def.track[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      while (nextD <= acc + segLen) {
        const u = segLen > 0 ? (nextD - acc) / segLen : 0;
        const px = a.x + (b.x - a.x) * u;
        const py = a.y + (b.y - a.y) * u;
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(247,241,222,0.85)';
        ctx.fill();
        nextD += 24;
      }
      acc += segLen;
    }

    // Roto（白色螺旋桨小飞虫）
    this.drawRelay18Roto(ctx, st.rotoX, st.rotoY, time, false, st.rotoDir);

    // 底部蓝色锚点
    this.drawAnchor(ctx, def.anchor.x, def.anchor.y, !st.ropeCut);

    // 底部锚点→糖果 细棕绳（断后消失）
    if (!st.ropeCut && !st.candyEaten) {
      ctx.beginPath();
      ctx.moveTo(def.anchor.x, def.anchor.y - 6);
      ctx.lineTo(st.candyX, st.candyY);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#9a7444';
      ctx.stroke();
    }

    // 三只红气球 + 弧形棕绳（左/中/右 → 糖果）
    const ropeStroke = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      w: number,
    ): void => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#8a6438';
      ctx.stroke();
    };
    for (let i = 0; i < 3; i++) {
      const bx = st.balloonX[i];
      const by = st.balloonY[i];
      if (!st.balloonsAlive[i]) {
        const pt = st.balloonPopT[i];
        if (pt >= 0 && pt < 0.4) {
          const k = pt / 0.4;
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = '#e2574c';
          ctx.lineWidth = 4;
          for (let j = 0; j < 6; j++) {
            const ang = (j / 6) * Math.PI * 2;
            const r0 = 14 + k * 26;
            const r1 = r0 + 14;
            ctx.beginPath();
            ctx.moveTo(bx + Math.cos(ang) * r0, by + Math.sin(ang) * r0);
            ctx.lineTo(bx + Math.cos(ang) * r1, by + Math.sin(ang) * r1);
            ctx.stroke();
          }
          ctx.restore();
        }
        continue;
      }
      if (!st.candyEaten) {
        if (i === 0) {
          ropeStroke(bx, by + 40, bx, (by + st.candyY) / 2 + 10, st.candyX, st.candyY, 3.5);
        } else if (i === 1) {
          ropeStroke(bx, by + 40, bx + 40, st.candyY + 40, st.candyX - 12, st.candyY, 3.5);
        } else {
          ropeStroke(bx, by + 40, bx - 40, st.candyY + 40, st.candyX + 12, st.candyY, 3.5);
        }
      }
      this.drawBalloonShape(ctx, bx, by, def.balloons[i].r, time * 2 + i);
    }
  }

  private drawRoto(ctx: CanvasRenderingContext2D, state: DrawState, roto: RotoRuntime): void {
    const time = state.time;
    const candyMode = roto.mode === 'candy';
    // 轨道：原版简略一排奶白小圆点（静态，不画粗虚线/端点大圆）；carrier 用弧形轨迹，不画直线轨道
    if (roto.mode !== 'carrier') {
      ctx.save();
      const dotR = 4.5;
      const spacing = roto.trackDotGap > 0 ? roto.trackDotGap : 32;
      const span = roto.trackX2 - roto.trackX1;
      const count = Math.max(1, Math.round(span / spacing));
      for (let i = 0; i <= count; i++) {
        const px = roto.trackX1 + (span * i) / count;
        ctx.beginPath();
        ctx.arc(px, roto.trackY, dotR, 0, TAU);
        ctx.fillStyle = 'rgba(255,250,228,0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(122,92,58,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    const bob = candyMode
      ? roto.carrying
        ? 0
        : Math.sin(time * 4.4) * 2
      : roto.mode === 'carrier'
        ? 0
        : Math.sin(time * 4.4) * 3;
    const rotoHappy = state.levelStatus === 'won';
    const rotoSad = state.levelStatus === 'failed' || state.sadTimer > 0;

    if (!candyMode && roto.mode !== 'carrier') {
      // 团仔：上叶待机 / 跳扑弧线 / 悬挂携带 / 下落 / 碗里开心吃糖（仅 1-10/1-12）
      // 1-12 团仔缩小到半径≈46（绘制缩放 0.58），与圆木盘尺寸协调；1-10 保持既有尺寸
      const omScale = roto.carryFromStart ? 0.58 : 1;
      if (roto.state === 'wait') {
        this.drawCreature(ctx, roto.omStartX, roto.omStartY, time,
          rotoHappy, rotoSad, 0.3, 0, 0, 0, false, false, 1.7, omScale);
      } else if (roto.state === 'leap') {
        this.drawCreature(ctx, roto.omX, roto.omY, time,
          rotoHappy, rotoSad, 0.3, 0, 0, 0, false, false, 1.7, omScale);
      } else if (roto.carrying && !roto.omFalling) {
        this.drawCreature(ctx, roto.omX, roto.omY + bob, time,
          rotoHappy, rotoSad, 0.3, 0, 0, 0, false, false, 1.7, omScale);
      } else if (roto.omFalling || roto.leaving) {
        this.drawCreature(ctx, roto.omX, roto.omY, time,
          rotoHappy, rotoSad, 0.6, 0, 0, 0, false, false, 3.1, omScale);
      }
    }

    // Roto 本体：原创极简奶白小萝卜灯泡飞虫（1-10 宽约 118 世界像素；1-11 糖果模式按 0.56 缩放；
    // 1-12 按 0.58 缩放，身体宽约 44 ≈ 团仔直径 90 的 0.49 倍）
    const bx = roto.x;
    const by = roto.y;
    const bodyScale = candyMode ? 0.56 : roto.carryFromStart || roto.mode === 'carrier' ? 0.58 : 1;

    if (candyMode) {
      // 糖果模式：小脚按固定世界偏移绘制，脚底压住正下方糖果顶部（candyDy=55，糖果半径 27 → 顶部 +28）
      ctx.save();
      ctx.translate(bx, by + bob);
      ctx.scale(roto.dir, 1);
      for (const side of [-1, 1]) {
        ctx.strokeStyle = '#8a6b4a';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * 8, 13);
        ctx.lineTo(side * 11, 25);
        ctx.stroke();
        ctx.fillStyle = '#c98b4a';
        ctx.strokeStyle = '#7a4f2a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(side * 11, 27.5, 6.5, 4.5, side * 0.15, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bx, by + bob);
    ctx.scale(roto.dir * bodyScale, bodyScale);

    // 底部两只小棕脚（1-10 保持原样；糖果模式的小脚在上面单独绘制）
    if (!candyMode) {
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#c98b4a';
        ctx.strokeStyle = '#7a4f2a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(side * 15, 29, 8.5, 5.5, side * 0.18, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 顶部细杆
    ctx.strokeStyle = '#8a6b4a';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -44);
    ctx.stroke();

    // 双叶橙棕小螺旋桨（总宽约 118）
    ctx.save();
    ctx.translate(0, -46);
    ctx.rotate(roto.propeller * 0.6);
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? '#e08a3c' : '#d27a30';
      ctx.strokeStyle = '#9a5624';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(side * 32, 0, 27, 8, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4f2a';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 身体：奶白简洁椭圆
    const bodyGrad = ctx.createLinearGradient(0, -30, 0, 30);
    bodyGrad.addColorStop(0, '#fffdf6');
    bodyGrad.addColorStop(0.65, '#f6ecd6');
    bodyGrad.addColorStop(1, '#e3cfa8');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#8a6b4a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 38, 30, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // 两只小点眼
    for (const ex of [-12, 12]) {
      ctx.fillStyle = '#3a2a1c';
      ctx.beginPath();
      ctx.arc(ex, -4, 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(ex - 1.3, -5.3, 1.4, 0, TAU);
      ctx.fill();
    }
    // 小嘴
    ctx.strokeStyle = '#8a6b4a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 7, 5.5, 0.25, Math.PI - 0.25);
    ctx.stroke();

    ctx.restore();
  }

  // ---------- 糖星 / 糖果 ----------

  private drawStar(ctx: CanvasRenderingContext2D, star: StarRuntime, time: number): void {
    const bob = Math.sin(time * 2.4 + star.phase) * 5;
    const rotation = 0.085 + Math.sin(time * 1.6 + star.phase) * 0.075;
    const pulse = 1 + 0.05 * Math.sin(time * 3 + star.phase);
    const x = star.x;
    const y = star.y + bob;
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 56);
    glow.addColorStop(0, 'rgba(255,236,140,0.55)');
    glow.addColorStop(0.55, 'rgba(255,210,80,0.2)');
    glow.addColorStop(1, 'rgba(255,210,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 56, 0, TAU);
    ctx.fill();
    const starArt = getArt('star');
    if (starArt) {
      const size = 64 * pulse;
      ctx.save();
      ctx.translate(x, y - 2);
      ctx.rotate(rotation);
      ctx.drawImage(starArt, -size / 2, -size / 2, size, size);
      ctx.restore();
    } else {
      const outer = 27 * pulse;
      starPath(ctx, x, y, outer, outer * 0.56, rotation);
      const g = ctx.createLinearGradient(x - outer * 0.6, y - outer * 0.8, x + outer * 0.6, y + outer * 0.7);
      g.addColorStop(0, '#fff6a8');
      g.addColorStop(0.5, '#ffd23f');
      g.addColorStop(1, '#f09a22');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#7a4310';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      starPath(ctx, x, y, outer * 0.6, outer * 0.32, rotation + 0.08);
      ctx.fillStyle = 'rgba(255,252,214,0.72)';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(x - outer * 0.24, y - outer * 0.32, outer * 0.17, outer * 0.08, -0.55, 0, TAU);
      ctx.fill();
    }
    drawSparkle(ctx, x + 25, y - 23, 5 + Math.sin(time * 3.3 + star.phase) * 1.5, 'rgba(255,250,220,0.95)');
    drawSparkle(ctx, x - 27, y + 19, 3.5 + Math.cos(time * 2.7 + star.phase) * 1.2, 'rgba(255,232,170,0.85)');
    ctx.restore();
  }

  private drawCandy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    this.drawCandyAt(ctx, state.candyX, state.candyY, state.candyRot);
  }

  private drawCandyAt(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number): void {
    const r = 27;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    // 柔光
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 50);
    glow.addColorStop(0, 'rgba(255,170,80,0.34)');
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, TAU);
    ctx.fill();
    // 接触阴影
    ctx.fillStyle = 'rgba(84,38,16,0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 26, 23, 0, 0, TAU);
    ctx.fill();
    const candyArt = getArt('candy');
    if (candyArt) {
      const size = 56;
      ctx.drawImage(candyArt, -size / 2, -size / 2, size, size);
    } else {
    const body = ctx.createRadialGradient(-8, -9, 2, 0, 0, 31);
    body.addColorStop(0, '#ffd562');
    body.addColorStop(0.24, '#ffa93c');
    body.addColorStop(0.52, '#ff7226');
    body.addColorStop(0.78, '#e6401a');
    body.addColorStop(1, '#b3230f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    // 旋涡奶油条纹
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const start = k * (TAU / 3) + 0.32;
      ctx.strokeStyle = k % 2 === 0 ? '#ffe7a0' : '#fff3cb';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const rr = 3 + 25 * Math.pow(t, 1.05);
        const a = start + 1.6 * t;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const rr = 3 + 25 * Math.pow(t, 1.05);
        const a = start + 1.6 * t + 0.06;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    const innerShade = ctx.createRadialGradient(3, 5, 10, 2, 4, 29);
    innerShade.addColorStop(0, 'rgba(140,26,8,0)');
    innerShade.addColorStop(0.7, 'rgba(140,26,8,0)');
    innerShade.addColorStop(1, 'rgba(118,20,8,0.4)');
    ctx.fillStyle = innerShade;
    ctx.fillRect(-28, -28, 56, 56);
    ctx.restore();
    ctx.strokeStyle = '#6b1c10';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 17.5, Math.PI * 1.04, Math.PI * 1.46);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.ellipse(-9, -11, 5.5, 3.4, -0.5, 0, TAU);
    ctx.fill();
    }
    ctx.restore();
  }

  // ---------- 提示视觉引导（原创动画覆盖层，仅绘制不影响判定） ----------

  private drawHintGuide(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const guide = state.hintGuide;
    if (!guide) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const time = state.time;
    if (guide.kind === 'cut') this.drawCutHint(ctx, guide, time);
    else this.drawTapHint(ctx, guide, time);

    // 等待阶段：只在糖果周围做柔和等待脉冲，不发出「立刻操作」的划线动作
    if (!guide.ready && state.candyVisible) {
      const p = (time * 0.65) % 1;
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.strokeStyle = '#ffe9a3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.candyX, state.candyY, 32 + p * 34, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  private strokeHintRope(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    ctx.moveTo(this.rx[0], this.ry[0]);
    for (let i = 1; i <= 8; i++) ctx.lineTo(this.rx[i], this.ry[i]);
    ctx.stroke();
  }

  private drawCutHint(
    ctx: CanvasRenderingContext2D,
    guide: Extract<HintGuide, { kind: 'cut' }>,
    time: number,
  ): void {
    sampleRope(guide.ax, guide.ay, guide.bx, guide.by, guide.l0, this.rx, this.ry);
    const alpha = guide.ready ? 1 : 0.42 + 0.18 * Math.sin(time * 3.4);

    ctx.save();
    ctx.globalAlpha = alpha * (0.24 + 0.06 * Math.sin(time * 4));
    ctx.strokeStyle = '#ffd76b';
    ctx.lineWidth = 24;
    this.strokeHintRope(ctx);
    ctx.globalAlpha = alpha * 0.88;
    ctx.strokeStyle = '#fff6d2';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = guide.ready ? -((time * 72) % 28) : 0;
    this.strokeHintRope(ctx);
    ctx.setLineDash([]);
    ctx.restore();

    // 横切位置：沿绳走向约 55%（锚点 → 糖果）
    const cutX = this.rx[4] + (this.rx[5] - this.rx[4]) * 0.4;
    const cutY = this.ry[4] + (this.ry[5] - this.ry[4]) * 0.4;
    let tx = this.rx[5] - this.rx[3];
    let ty = this.ry[5] - this.ry[3];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(255,246,205,0.92)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(cutX - nx * 42, cutY - ny * 42);
    ctx.lineTo(cutX + nx * 42, cutY + ny * 42);
    ctx.stroke();
    ctx.setLineDash([]);
    const p = (time / 1.4) % 1;
    ctx.globalAlpha = alpha * (1 - p) * 0.9;
    ctx.strokeStyle = '#ffe27c';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cutX, cutY, 10 + p * 32, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (!guide.ready) return;

    // 原创卡通手指指针：1.4s 一个循环，垂直于绳来回划过并留下亮光拖尾
    const phase = (time * TAU) / 1.4;
    const slide = Math.sin(phase);
    const dir = Math.cos(phase) >= 0 ? 1 : -1;
    const reach = 48;
    const fx = cutX + nx * slide * reach;
    const fy = cutY + ny * slide * reach;
    const trailStart = Math.max(-1, Math.min(1, slide - dir * 0.75));
    const sx = cutX + nx * trailStart * reach;
    const sy = cutY + ny * trailStart * reach;
    const grad = ctx.createLinearGradient(sx, sy, fx, fy);
    grad.addColorStop(0, 'rgba(255,226,124,0)');
    grad.addColorStop(1, 'rgba(255,250,220,0.95)');
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = grad;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.restore();

    this.drawGuideFinger(ctx, fx, fy, Math.atan2(ny * dir, nx * dir), 1);
    this.drawHintStar(ctx, cutX + nx * 16, cutY + ny * 16 - 10, 7 + 2 * Math.sin(time * 6), 0.9);
  }

  private drawTapHint(
    ctx: CanvasRenderingContext2D,
    guide: Extract<HintGuide, { kind: 'tap' }>,
    time: number,
  ): void {
    const alpha = guide.ready ? 1 : 0.4 + 0.18 * Math.sin(time * 3.4);
    const baseR = Math.max(24, guide.radius);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffe27c';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = guide.ready ? (time * 30) % 19 : 0;
    ctx.beginPath();
    ctx.arc(guide.x, guide.y, baseR + 12, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 2; k++) {
      const p = (time / 1.2 + k * 0.5) % 1;
      ctx.globalAlpha = alpha * (1 - p) * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(guide.x, guide.y, baseR * 0.55 + p * (baseR * 0.85 + 30), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    this.drawHintStar(
      ctx,
      guide.x + baseR * 0.7,
      guide.y - baseR * 0.75,
      8 + 2 * Math.sin(time * 7),
      alpha,
    );
    if (!guide.ready) return;

    // 快速点按缩放的卡通手指
    const cycle = (time / 0.9) % 1;
    const tap = cycle < 0.28 ? Math.sin((cycle / 0.28) * Math.PI) : 0;
    const fx = guide.x + baseR * 0.62 + 18 - tap * 10;
    const fy = guide.y + baseR * 0.62 + 18 - tap * 10;
    this.drawGuideFinger(ctx, fx, fy, Math.atan2(guide.y - fy, guide.x - fx), 0.95 + tap * 0.1);
    if (tap > 0.05) {
      ctx.save();
      ctx.globalAlpha = tap * 0.9;
      ctx.strokeStyle = '#fff8d8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(guide.x, guide.y, baseR * 0.45 + tap * 8, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawGuideFinger(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    scale: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(40,24,8,0.22)';
    ctx.beginPath();
    ctx.ellipse(-6, 9, 18, 10, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#5a3a18';
    ctx.lineWidth = 3.2;
    ctx.fillStyle = '#fffdf4';
    roundRectPath(ctx, -18, -12, 22, 24, 10);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 0, -6.5, 28, 13, 6.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff8e8';
    roundRectPath(ctx, -10, -16, 13, 9, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,58,24,0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, -3);
    ctx.lineTo(12, 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawHintStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff8cc';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? r : r * 0.38;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- 新机制首次出现手势教程（原创手形覆盖层，仅绘制不影响判定） ----------

  private drawTutorialGuide(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const guide = state.tutorialGuide;
    if (!guide) return;
    const time = state.time;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (guide.kind === 'cut') this.drawTutorialCut(ctx, guide, time);
    else this.drawTutorialTap(ctx, guide, time);
    if (state.tutorialLabel) this.drawTutorialCaption(ctx, guide, state.tutorialLabel);
    ctx.restore();
  }

  private drawTutorialCut(
    ctx: CanvasRenderingContext2D,
    guide: Extract<HintGuide, { kind: 'cut' }>,
    time: number,
  ): void {
    sampleRope(guide.ax, guide.ay, guide.bx, guide.by, guide.l0, this.rx, this.ry);
    ctx.save();
    ctx.globalAlpha = 0.2 + 0.06 * Math.sin(time * 4);
    ctx.strokeStyle = '#ffd76b';
    ctx.lineWidth = 26;
    this.strokeHintRope(ctx);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#fff6d2';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -((time * 72) % 28);
    this.strokeHintRope(ctx);
    ctx.setLineDash([]);
    ctx.restore();

    const cutX = this.rx[4] + (this.rx[5] - this.rx[4]) * 0.4;
    const cutY = this.ry[4] + (this.ry[5] - this.ry[4]) * 0.4;
    let tx = this.rx[5] - this.rx[3];
    let ty = this.ry[5] - this.ry[3];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;

    ctx.save();
    ctx.strokeStyle = 'rgba(255,246,205,0.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(cutX - nx * 48, cutY - ny * 48);
    ctx.lineTo(cutX + nx * 48, cutY + ny * 48);
    ctx.stroke();
    ctx.setLineDash([]);
    const p = (time / 1.25) % 1;
    ctx.globalAlpha = (1 - p) * 0.8;
    ctx.strokeStyle = '#ffe27c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cutX, cutY, 12 + p * 36, 0, TAU);
    ctx.stroke();
    ctx.restore();

    const phase = (time * TAU) / 1.65;
    const slide = Math.sin(phase);
    const dir = Math.cos(phase) >= 0 ? 1 : -1;
    const reach = 52;
    const fx = cutX + nx * slide * reach;
    const fy = cutY + ny * slide * reach;
    const trailStart = Math.max(-1, Math.min(1, slide - dir * 0.8));
    const sx = cutX + nx * trailStart * reach;
    const sy = cutY + ny * trailStart * reach;
    const grad = ctx.createLinearGradient(sx, sy, fx, fy);
    grad.addColorStop(0, 'rgba(255,226,124,0)');
    grad.addColorStop(1, 'rgba(255,250,220,0.95)');
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = grad;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.restore();
    const angle = Math.atan2(ny * dir, nx * dir) + Math.PI / 2;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(angle);
    this.drawTutorialHand(ctx, 0.92);
    ctx.restore();
  }

  private drawTutorialTap(
    ctx: CanvasRenderingContext2D,
    guide: Extract<HintGuide, { kind: 'tap' }>,
    time: number,
  ): void {
    const baseR = Math.max(28, guide.radius);
    ctx.save();
    ctx.strokeStyle = '#ffe27c';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = (time * 30) % 19;
    ctx.beginPath();
    ctx.arc(guide.x, guide.y, baseR + 14, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 2; k++) {
      const p = (time / 1.25 + k * 0.5) % 1;
      ctx.globalAlpha = (1 - p) * 0.8;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(guide.x, guide.y, baseR * 0.5 + p * (baseR * 0.85 + 28), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    const cycle = (time / 0.95) % 1;
    const tap = cycle < 0.3 ? Math.sin((cycle / 0.3) * Math.PI) : 0;
    const tipY = guide.y - 8 + (1 - tap) * 12;
    ctx.save();
    ctx.translate(guide.x + 2, tipY);
    ctx.rotate(-0.1);
    this.drawTutorialHand(ctx, 0.96);
    ctx.restore();
    if (tap > 0.05) {
      ctx.save();
      ctx.globalAlpha = tap * 0.9;
      ctx.strokeStyle = '#fff8d8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(guide.x, guide.y, baseR * 0.4 + tap * 10, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** 原创卡通手：食指伸出指向目标（局部坐标指尖在 0,0，手掌/袖口向下延伸） */
  private drawTutorialHand(ctx: CanvasRenderingContext2D, scale: number): void {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(40,24,8,0.18)';
    ctx.beginPath();
    ctx.ellipse(26, 110, 60, 26, 0.28, 0, TAU);
    ctx.fill();

    const outline = '#5a3a18';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 蓝色袖口
    ctx.fillStyle = '#8fd6ea';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.5;
    roundRectPath(ctx, -8, 112, 88, 40, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c9eef8';
    roundRectPath(ctx, 0, 121, 24, 22, 8);
    ctx.fill();

    // 手掌主体
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-24, 34);
    ctx.quadraticCurveTo(-31, 86, 10, 112);
    ctx.quadraticCurveTo(52, 129, 86, 100);
    ctx.quadraticCurveTo(109, 76, 89, 43);
    ctx.quadraticCurveTo(68, 22, 35, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 卷起的其余三指
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const fx = 49 + i * 14;
      const fy = 48 + i * 12;
      roundRectPath(ctx, fx - 13, fy - 10, 31, 21, 10);
      ctx.fill();
      ctx.stroke();
    }

    // 拇指
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4;
    roundRectPath(ctx, -46, 52, 30, 46, 14);
    ctx.fill();
    ctx.stroke();

    // 食指
    ctx.fillStyle = '#ffdf9c';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-17, 8);
    ctx.quadraticCurveTo(-19, -4, 0, -4);
    ctx.quadraticCurveTo(19, -4, 17, 8);
    ctx.lineTo(20, 70);
    ctx.quadraticCurveTo(18, 84, 0, 84);
    ctx.quadraticCurveTo(-18, 84, -20, 70);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,220,0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-7, 12);
    ctx.lineTo(-9, 52);
    ctx.stroke();
    ctx.restore();
  }

  private drawTutorialCaption(
    ctx: CanvasRenderingContext2D,
    guide: HintGuide,
    label: string,
  ): void {
    const px = guide.kind === 'cut' ? (guide.ax + guide.bx) / 2 : guide.x;
    const py =
      guide.kind === 'cut'
        ? (guide.ay + guide.by) / 2 - 130
        : guide.y - Math.max(74, guide.radius + 98);
    ctx.save();
    ctx.font = `800 24px ${FONT_STACK}`;
    const w = ctx.measureText(label).width + 40;
    const h = 46;
    const l = this.layout;
    const x = Math.max(l.viewX + 16, Math.min(l.viewX + l.viewW - w - 16, px - w / 2));
    const y = Math.max(l.viewY + 16, Math.min(l.viewY + l.viewH - h - 16, py));
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = 'rgba(46,28,12,0.84)';
    roundRectPath(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,238,190,0.88)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, 18);
    ctx.stroke();
    ctx.fillStyle = '#fff8d6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  // ---------- 备用气球提示（1-7） ----------

  private drawSpareHint(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const x = state.candyX + 44;
    const y = state.candyY - 48 + Math.sin(state.time * 3.2) * 4;
    const r = 15;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#fff7d6';
    ctx.lineWidth = 5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(state.candyX, state.candyY, 40, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    this.drawBalloonShape(ctx, x, y, r, state.time);
    ctx.fillStyle = '#fff7d6';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(30,48,18,0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText('+', x + 28, y);
    ctx.fillText('+', x + 28, y);
    ctx.restore();
  }

  // ---------- 团仔（原创圆润绿色小生物） ----------

  private drawBuddy(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const mx = state.mouthX;
    const my = state.mouthY;
    const happy = state.levelStatus === 'won';
    const sad = state.levelStatus === 'failed' || state.sadTimer > 0;
    const dx = state.candyX - mx;
    const dy = state.candyY - my;
    const dist = Math.hypot(dx, dy);
    const near = !happy && !sad && state.candyVisible ? clamp(1 - dist / 240, 0, 1) : 0;
    // 期待：糖果朝嘴下落且进入近距（<420px），或已经贴近嘴（<220px）
    const fallingToward = state.candyVy > 25 && dy < 90 && Math.abs(dx) < 260;
    const excited = !happy && !sad && state.candyVisible && dist < 420 && (dist < 220 || fallingToward);
    // 张望：糖果在 520px 内且明显偏左/右
    const look = !happy && !sad && !excited && state.candyVisible && dist < 520 && Math.abs(dx) > 24;
    // 1-15 吊椅：团仔略缩小，坐在两立柱之间、不遮挡蓝色把手
    const buddyScale = state.level.code === '1-15' ? 0.8 : 1;
    this.drawCreature(
      ctx,
      mx,
      my,
      state.time,
      happy,
      sad,
      near,
      dx,
      dy,
      state.mouthEat,
      excited,
      look,
      0,
      buddyScale,
    );
  }

  private drawCreature(
    ctx: CanvasRenderingContext2D,
    mx: number,
    my: number,
    time: number,
    happy: boolean,
    sad: boolean,
    near: number,
    lookDx = 0,
    lookDy = 0,
    mouthEat = 0,
    excited = false,
    look = false,
    seed = 0,
    scale = 1,
  ): void {
    const bob = Math.sin(time * 2.0) * 2;
    const eat = happy || mouthEat > 0;
    // 优先级：sad > happy/eat > excited > blink > look > idle（眨眼仅在 idle）
    const mood: CreatureMood =
      debugMood() ??
      (sad
        ? 'sad'
        : eat
          ? 'happy'
          : excited
            ? 'excited'
            : isBlinking(time, seed) && !look
              ? 'blink'
              : look
                ? 'look'
                : 'idle');

    const memKey = Math.round(seed * 100) / 100;
    let mem = moodMemory.get(memKey);
    let fresh = false;
    if (!mem || time < mem.lastTime - 0.001) {
      mem = { mood, prev: mood, at: time, lastTime: time };
      fresh = true;
    } else if (mem.mood !== mood) {
      mem.prev = mem.mood;
      mem.mood = mood;
      mem.at = time;
    }
    mem.lastTime = time;
    moodMemory.set(memKey, mem);
    const blend = fresh ? 1 : clamp((time - mem.at) / 0.09, 0, 1);
    // 新表情未加载时，连动作也一并回退到 idle/happy 逻辑
    const artMood: CreatureMood = getArt(MOOD_ART[mem.mood]) ? mem.mood : mem.mood === 'happy' ? 'happy' : 'idle';
    const artPrev: CreatureMood = getArt(MOOD_ART[mem.prev]) ? mem.prev : mem.prev === 'happy' ? 'happy' : 'idle';
    const mouthRatio = MOOD_RATIO[artPrev] + (MOOD_RATIO[artMood] - MOOD_RATIO[artPrev]) * blend;
    const creatureArt = resolveMoodArt(artMood);
    const prevArt = resolveMoodArt(artPrev);
    ctx.save();
    ctx.translate(mx, my + bob * 0.35);
    if (scale !== 1) ctx.scale(scale, scale);

    // 地面接触影
    ctx.fillStyle = 'rgba(26,52,20,0.24)';
    ctx.beginPath();
    if (creatureArt || prevArt) {
      ctx.ellipse(0, Math.round(190 * (0.97 - mouthRatio)) + 3, 60, 10, 0, 0, TAU);
    } else {
      ctx.ellipse(0, 104, 68, 11, 0, 0, TAU);
    }
    ctx.fill();

    if (creatureArt || prevArt) {
      // 把精灵图里的嘴中心（约 52%/54.8% 高度）对齐到逻辑嘴点 (0,0)
      const size = 190;
      const cur = moodMotion(artMood, time, lookDx, seed);
      const old = moodMotion(artPrev, time, lookDx, seed);
      const motion: MoodMotion = {
        dx: old.dx + (cur.dx - old.dx) * blend,
        dy: old.dy + (cur.dy - old.dy) * blend,
        tilt: old.tilt + (cur.tilt - old.tilt) * blend,
        sx: old.sx + (cur.sx - old.sx) * blend,
        sy: old.sy + (cur.sy - old.sy) * blend,
      };
      const chew = mouthEat > 0 ? Math.sin(mouthEat * Math.PI * 6) * 0.03 : 0;
      ctx.save();
      ctx.translate(motion.dx, motion.dy);
      ctx.rotate(motion.tilt);
      ctx.scale(motion.sx * (1 + near * 0.015 + chew), motion.sy * (1 - chew));
      const drawSprite = (art: HTMLImageElement | null, moodForFlip: CreatureMood, alpha: number): void => {
        if (!art) return;
        const flip = moodForFlip === 'look' && lookDx < -24 ? -1 : 1;
        ctx.save();
        ctx.scale(flip, 1);
        ctx.globalAlpha = alpha;
        ctx.drawImage(art, -size / 2, -mouthRatio * size, size, size);
        ctx.restore();
      };
      if (blend < 1 && artPrev !== artMood) drawSprite(prevArt, artPrev, 1);
      drawSprite(creatureArt, artMood, blend);
      ctx.restore();
      if (artMood === 'happy' || artPrev === 'happy') {
        const a = 0.5 + 0.5 * Math.sin(time * 6);
        const alpha = artMood === 'happy' ? blend : 1 - blend;
        ctx.save();
        ctx.globalAlpha = alpha;
        drawSparkle(ctx, -78, -42, 5.5 + a * 2, 'rgba(255,250,220,0.95)');
        drawSparkle(ctx, 82, -30, 4.5 + a * 2, 'rgba(255,232,150,0.95)');
        drawSparkle(ctx, -92, 18, 3 + (1 - a) * 2, 'rgba(255,168,190,0.9)');
        drawSparkle(ctx, 96, 6, 3 + a * 1.5, 'rgba(255,250,220,0.9)');
        ctx.restore();
      } else if (artMood === 'excited') {
        const a = 0.5 + 0.5 * Math.sin(time * 13);
        drawSparkle(ctx, -86, -48, 3.5 + a * 2.5, 'rgba(255,246,170,0.9)');
        drawSparkle(ctx, 88, -44, 3 + (1 - a) * 2.5, 'rgba(255,236,140,0.9)');
      }
      ctx.restore();
      return;
    }

    // 两只小脚
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#3f7a1f';
      ctx.beginPath();
      ctx.ellipse(side * 26, 98, 19, 11, side * 0.08, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#6ec43a';
      ctx.beginPath();
      ctx.ellipse(side * 26, 96, 15, 8, side * 0.08, 0, TAU);
      ctx.fill();
    }

    // 头顶嫩芽
    ctx.strokeStyle = '#2f6b1c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.quadraticCurveTo(-4, -48, 2, -58);
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(2, -58);
      ctx.rotate(side * 0.55 + Math.sin(time * 1.6 + side) * 0.08);
      ctx.fillStyle = side < 0 ? '#8adf46' : '#a6e85a';
      ctx.strokeStyle = '#2f6b1c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * 6, -14, side * 22, -18, side * 24, -6);
      ctx.bezierCurveTo(side * 18, 2, side * 8, 4, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 身体
    const bodyGrad = ctx.createLinearGradient(0, -40, 0, 108);
    bodyGrad.addColorStop(0, '#bdf36c');
    bodyGrad.addColorStop(0.3, '#8adf46');
    bodyGrad.addColorStop(0.68, '#5fc032');
    bodyGrad.addColorStop(1, '#3d9422');
    ctx.beginPath();
    ctx.moveTo(-44, -24);
    ctx.bezierCurveTo(-78, -8, -84, 56, -56, 90);
    ctx.bezierCurveTo(-36, 110, 36, 110, 56, 90);
    ctx.bezierCurveTo(84, 56, 78, -8, 44, -24);
    ctx.bezierCurveTo(20, -36, -20, -36, -44, -24);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#234d1c';
    ctx.lineWidth = 4.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 肚皮柔光
    const belly = ctx.createRadialGradient(0, 58, 4, 0, 58, 44);
    belly.addColorStop(0, 'rgba(226,252,164,0.86)');
    belly.addColorStop(1, 'rgba(200,240,138,0)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, 58, 40, 30, 0, 0, TAU);
    ctx.fill();
    // 左上高光
    ctx.strokeStyle = 'rgba(255,255,232,0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(-28, -6, 30, 18, -0.55, Math.PI * 1.02, Math.PI * 1.7);
    ctx.stroke();

    // 腮红
    for (const side of [-1, 1]) {
      const bx = side * 50;
      const by = 10;
      const blush = ctx.createRadialGradient(bx, by, 1, bx, by, 15);
      blush.addColorStop(0, `rgba(255,150,150,${happy ? 0.5 : 0.3})`);
      blush.addColorStop(1, 'rgba(255,150,150,0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.ellipse(bx, by, 15, 9, 0, 0, TAU);
      ctx.fill();
    }

    // 眼睛
    const eyeY = -34;
    const eyeX = 21;
    if (happy) {
      ctx.strokeStyle = '#234d1c';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const ex = side * eyeX;
        ctx.beginPath();
        ctx.moveTo(ex - 13, eyeY + 5);
        ctx.quadraticCurveTo(ex, eyeY - 13, ex + 13, eyeY + 5);
        ctx.stroke();
      }
    } else {
      const blink = Math.sin(time * 0.9 + 1.2) > 0.985;
      for (const side of [-1, 1]) {
        const ex = side * eyeX;
        ctx.fillStyle = '#fffdf5';
        ctx.strokeStyle = '#3f2714';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 17, 18, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        if (blink && !sad) {
          ctx.strokeStyle = '#234d1c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ex - 11, eyeY);
          ctx.quadraticCurveTo(ex, eyeY + 7, ex + 11, eyeY);
          ctx.stroke();
        } else {
          const lx = near > 0.04 ? clamp(lookDx / 140, -1, 1) : Math.sin(time * 0.8 + side) * 0.25;
          const ly = near > 0.04 ? clamp(lookDy / 140, -1, 1) : Math.sin(time * 0.6) * 0.12;
          const px = ex + lx * 5;
          const py = eyeY + (sad ? 4 : 1) + ly * 4.4;
          ctx.fillStyle = '#3a2414';
          ctx.beginPath();
          ctx.arc(px, py, 6.4, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#1d120c';
          ctx.beginPath();
          ctx.arc(px, py, 4.4, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath();
          ctx.arc(px - 2, py - 2.2, 1.9, 0, TAU);
          ctx.fill();
        }
      }
      if (sad) {
        ctx.strokeStyle = '#234d1c';
        ctx.lineWidth = 3.2;
        for (const side of [-1, 1]) {
          const ex = side * eyeX;
          ctx.beginPath();
          ctx.moveTo(ex - side * 10, eyeY - 23);
          ctx.lineTo(ex + side * 12, eyeY - 17);
          ctx.stroke();
        }
      }
    }

    // 嘴巴（中心严格对齐 (mx, my)）
    let rx = 36;
    let ry = 17 + Math.sin(time * 2.1) * 0.8;
    if (happy) {
      rx = 38;
      ry = 21 + 5 * Math.cos(mouthEat * Math.PI * 6);
    } else if (sad) {
      rx = 28;
      ry = 8;
    } else if (near > 0.02) {
      const open = near * near * (3 - 2 * near);
      rx = 36 + open * 3;
      ry = ry * (1 + open * 0.5) + Math.sin(time * 8.5) * 0.6 * open;
    }
    ry = Math.max(7, ry);
    ctx.fillStyle = 'rgba(40,22,10,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 2, rx + 2.5, ry + 2.5, 0, 0, TAU);
    ctx.fill();
    const mg = ctx.createLinearGradient(0, -ry, 0, ry);
    mg.addColorStop(0, '#5e0b0f');
    mg.addColorStop(0.55, '#8a1215');
    mg.addColorStop(1, '#ad1c1c');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fill();
    if (ry > 11) {
      const tg = ctx.createLinearGradient(0, ry * 0.1, 0, ry);
      tg.addColorStop(0, '#ff8a72');
      tg.addColorStop(1, '#d63c3a');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.48, rx * 0.54, ry * 0.4, 0, 0, TAU);
      ctx.fill();
    }
    if (!sad) {
      const toothH = clamp(ry * 0.32, 5, 8);
      ctx.fillStyle = '#fffdf5';
      ctx.strokeStyle = 'rgba(63,39,20,0.85)';
      ctx.lineWidth = 1.4;
      for (const side of [-1, 1]) {
        const tx = side * rx * 0.72;
        const ty = -ry * Math.sqrt(1 - 0.72 * 0.72);
        ctx.beginPath();
        ctx.moveTo(tx - 4, ty + 1);
        ctx.lineTo(tx + 4, ty + 1);
        ctx.lineTo(tx + side * 1, ty + toothH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#3f2714';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.stroke();

    // 开心小星光
    if (happy) {
      const a = 0.5 + 0.5 * Math.sin(time * 6);
      drawSparkle(ctx, -78, -42, 5.5 + a * 2, 'rgba(255,250,220,0.95)');
      drawSparkle(ctx, 82, -30, 4.5 + a * 2, 'rgba(255,232,150,0.95)');
    }
    ctx.restore();
  }

  // ---------- 粒子 / 飘字 / 拖尾 ----------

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
        ctx.strokeStyle = p.color === 2 ? FIBER_COLORS[1] : FIBER_COLORS[0];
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
        ctx.strokeStyle = 'rgba(38,51,15,0.4)';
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
    ctx.font = `800 30px ${FONT_STACK}`;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    for (const f of floats) {
      if (!f.active) continue;
      const t = clamp(f.age / f.life, 0, 1);
      ctx.globalAlpha = clamp(1 - t * t, 0, 1);
      ctx.strokeStyle = 'rgba(30,48,18,0.95)';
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
      ctx.strokeStyle = '#26330f';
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
      ctx.strokeStyle = 'rgba(38,51,15,0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- 横幅 ----------

  /** 按画布当前字号把文本逐字折行，适配不同视口下的提示卡宽度 */
  private wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const ch of text) {
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const next = line + ch;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = ch;
      } else {
        line = next;
      }
    }
    if (line || lines.length === 0) lines.push(line);
    return lines;
  }

  private drawBanner(ctx: CanvasRenderingContext2D, banner: Banner, state: DrawState): void {
    const fadeIn = Math.min(1, banner.age / 0.14);
    const fadeOut = Math.min(1, (banner.duration - banner.age) / 0.22);
    const alpha = clamp(Math.min(fadeIn, fadeOut), 0, 1);
    if (alpha <= 0.002) return;
    const l = this.layout;
    const cx = l.viewX + l.viewW / 2;
    const guide = state.tutorialGuide;
    const guideY = guide ? (guide.kind === 'cut' ? (guide.ay + guide.by) / 2 : guide.y) : null;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (banner.kind === 'intro') {
      const w = Math.min(560, l.viewW - 48);
      ctx.font = `700 18px ${FONT_STACK}`;
      const lines = this.wrapText(ctx, banner.sub, w - 56);
      const lineH = 24;
      const topPad = 30;
      const titleH = 34;
      const gap = 12;
      const bottomPad = 26;
      const h = topPad + titleH + gap + lines.length * lineH + bottomPad;
      // 开场卡按可见窗口居中；有手势引导时避开手势指向的区域（竖屏上/下半区，横屏顶部/440 处）
      let cy: number;
      if (l.portrait) {
        if (guideY === null) cy = l.viewY + l.viewH * 0.5;
        else cy = guideY < l.viewY + l.viewH * 0.5 ? l.viewY + l.viewH * 0.78 : l.viewY + l.viewH * 0.24;
      } else if (guideY === null) {
        cy = 300;
      } else {
        cy = guideY < 340 ? 440 : 140;
      }
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.94 + 0.06 * easeOutCubic(Math.min(1, banner.age / 0.2));
      ctx.scale(pop, pop);
      ctx.rotate(-0.015);
      ctx.fillStyle = 'rgba(20,44,16,0.28)';
      roundRectPath(ctx, -w / 2 + 4, -h / 2 + 8, w, h, 26);
      ctx.fill();
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 26);
      const paper = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      paper.addColorStop(0, '#fff6da');
      paper.addColorStop(1, '#f2dfb0');
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.strokeStyle = '#4a3418';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#3a2a10';
      ctx.font = `800 32px ${FONT_STACK}`;
      ctx.fillText(banner.title, 0, -h / 2 + topPad + titleH / 2, w - 48);
      ctx.fillStyle = '#6b5528';
      ctx.font = `700 18px ${FONT_STACK}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], 0, -h / 2 + topPad + titleH + gap + lineH * (i + 0.5));
      }
      ctx.restore();
    } else {
      const cy = l.portrait ? l.viewY + l.viewH * 0.5 : 500;
      const w = Math.min(460, l.viewW - 48);
      const h = 210;
      ctx.save();
      ctx.translate(cx, cy);
      const pop = 0.88 + 0.12 * easeOutCubic(Math.min(1, banner.age / 0.22));
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(20,44,16,0.3)';
      roundRectPath(ctx, -w / 2 + 4, -h / 2 + 8, w, h, 28);
      ctx.fill();
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 28);
      const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      if (banner.kind === 'win') {
        bg.addColorStop(0, '#fff8de');
        bg.addColorStop(1, '#f4dc9c');
      } else {
        bg.addColorStop(0, '#fff0e0');
        bg.addColorStop(1, '#f0c8a0');
      }
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = '#4a3418';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.font = `800 50px ${FONT_STACK}`;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,250,230,0.95)';
      ctx.lineWidth = 13;
      ctx.strokeText(banner.title, 0, -42, w - 70);
      ctx.strokeStyle = banner.kind === 'win' ? '#7a4a10' : '#7a2a14';
      ctx.lineWidth = 9;
      ctx.strokeText(banner.title, 0, -42, w - 70);
      const titleFill = ctx.createLinearGradient(0, -68, 0, -16);
      if (banner.kind === 'win') {
        titleFill.addColorStop(0, '#fff06a');
        titleFill.addColorStop(0.55, '#ffd83a');
        titleFill.addColorStop(1, '#ffb420');
      } else {
        titleFill.addColorStop(0, '#ffb07a');
        titleFill.addColorStop(1, '#f05a3a');
      }
      ctx.fillStyle = titleFill;
      ctx.fillText(banner.title, 0, -42, w - 70);
      if (banner.kind === 'win') {
        const starCount = Math.max(0, Math.min(3, Math.round(banner.stars)));
        for (let i = 0; i < 3; i++) {
          const sx = (i - 1) * 74;
          const sy = 18;
          const landed = clamp((banner.age - (0.4 + i * 0.24)) / 0.3, 0, 1);
          const filled = i < starCount && landed > 0;
          const sc = filled ? easeOutBack(landed) : 1;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(sc, sc);
          starPath(ctx, 0, 0, 27, 27 * 0.56, -0.06 + i * 0.05);
          if (filled) {
            const g = ctx.createLinearGradient(-20, -24, 20, 22);
            g.addColorStop(0, '#fff6a8');
            g.addColorStop(0.5, '#ffd23f');
            g.addColorStop(1, '#f09a22');
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = 'rgba(110,74,38,0.14)';
          }
          ctx.fill();
          ctx.strokeStyle = filled ? '#7a4310' : 'rgba(90,58,28,0.5)';
          ctx.lineWidth = 3.4;
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = '#4a3418';
      ctx.font = `700 19px ${FONT_STACK}`;
      ctx.fillText(banner.sub, 0, 74, w - 56);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- 第 2 章 v2：圆木盘 / 升降台 / 虚线圈 / 巡逻飞怪 ----------

  private drawLogs(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const log of state.logs) {
      if (log.ropeLen > 0) {
        this.drawSimpleRope(ctx, log.ropeAx, log.ropeAy, log.x, log.y);
        this.drawAnchor(ctx, log.ropeAx, log.ropeAy, false);
      }
      // 吊绳只在开场气球仍存活时显示（气球破后木盘已脱落，避免在底部/托举阶段拖出长线）
      if (log.candyRopeLen > 0 && (state.balloons.length === 0 || state.balloons[0]?.alive === true)) {
        const dx = log.x - state.candyX;
        const dy = log.y - state.candyY;
        const d = Math.hypot(dx, dy) || 1;
        const sx = state.candyX + (dx / d) * 23;
        const sy = state.candyY + (dy / d) * 23;
        this.drawSimpleRope(ctx, sx, sy, log.x, log.y);
      }
      ctx.save();
      ctx.translate(log.x, log.y);
      ctx.rotate(log.rot);
      ctx.fillStyle = 'rgba(30,48,18,0.22)';
      ctx.beginPath();
      ctx.ellipse(3, 6, log.r, log.r * 0.94, 0, 0, TAU);
      ctx.fill();
      this.drawWoodSlice(ctx, log.r, log.index + 1);
      ctx.restore();
    }
  }

  /** 原创圆木切片：树皮外圈 + 年轮 + 放射木纹 + 中心木结 */
  private drawWoodSlice(ctx: CanvasRenderingContext2D, r: number, seed: number): void {
    const outer = ctx.createLinearGradient(-r, -r, r, r);
    outer.addColorStop(0, '#e8b877');
    outer.addColorStop(0.5, '#c98a4c');
    outer.addColorStop(1, '#7e4c22');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = Math.max(3.5, r * 0.09);
    ctx.stroke();

    const innerR = r * 0.86;
    const inner = ctx.createRadialGradient(-innerR * 0.25, -innerR * 0.3, innerR * 0.1, 0, 0, innerR);
    inner.addColorStop(0, '#f4d39a');
    inner.addColorStop(0.55, '#d9a261');
    inner.addColorStop(1, '#a86a34');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92,53,24,0.7)';
    ctx.lineWidth = Math.max(2, r * 0.045);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, innerR - 1, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = 'rgba(112,66,28,0.5)';
    ctx.lineWidth = Math.max(1.6, r * 0.035);
    for (let i = 1; i <= 4; i++) {
      const rr = innerR * (0.2 + i * 0.19);
      ctx.beginPath();
      ctx.arc(-innerR * 0.06, -innerR * 0.05, rr, 0.3 + seed * 0.1, TAU - 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120,72,30,0.28)';
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + hash01(i + seed, 3.7) * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * innerR * 0.35, Math.sin(a) * innerR * 0.35);
      ctx.lineTo(Math.cos(a) * innerR * 0.92, Math.sin(a) * innerR * 0.92);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#8a5628';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3.5, r * 0.1), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,214,0.5)';
    ctx.beginPath();
    ctx.ellipse(-innerR * 0.36, -innerR * 0.4, innerR * 0.26, innerR * 0.12, -0.6, 0, TAU);
    ctx.fill();
  }

  /** 1-12 圆木链：灌木锚点（蓝心圆环 + 绿叶）+ 棕色链节 + 原创圆木盘 */
  private drawLogChains(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (let ci = 0; ci < state.logChains.length; ci++) {
      const chain = state.logChains[ci];
      // 1) 链节：锚点 0 → 圆木盘 0 → … → 锚点 1 完整 W 形；被划断的段跳过不画，留出缺口
      const logs = chain.logs;
      const nodes: { x: number; y: number }[] = [
        { x: chain.ax, y: chain.ay },
        ...logs.map((l) => ({ x: l.x, y: l.y })),
        { x: chain.bx, y: chain.by },
      ];
      for (let s = 0; s < nodes.length - 1; s++) {
        if (chain.cutSegments[s]) continue;
        const a = nodes[s];
        const b = nodes[s + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        // 深棕外描边
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#4a2c14';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // 棕橙链身
        ctx.strokeStyle = '#b97a3e';
        ctx.lineWidth = 5.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // 链节短横档
        const links = Math.max(2, Math.round(len / 26));
        ctx.strokeStyle = 'rgba(74,44,20,0.72)';
        ctx.lineWidth = 2.4;
        for (let k = 1; k < links; k++) {
          const t = k / links;
          const px = a.x + dx * t;
          const py = a.y + dy * t;
          const nx = -uy;
          const ny = ux;
          ctx.beginPath();
          ctx.moveTo(px + nx * 4.5, py + ny * 4.5);
          ctx.lineTo(px - nx * 4.5, py - ny * 4.5);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 2) 灌木/木桩锚点：绿叶丛 + 蓝心圆环（复用原创 rope anchor 绘制）
      for (const [ax, ay] of [
        [chain.ax, chain.ay],
        [chain.bx, chain.by],
      ] as const) {
        ctx.save();
        // 绿叶丛（4 片椭圆叶围绕锚点，原创配色）
        const leafAngles = [-2.35, -0.78, 0.78, 2.35];
        for (let k = 0; k < leafAngles.length; k++) {
          const ang = leafAngles[k] + ci * 0.35;
          ctx.save();
          ctx.translate(ax + Math.cos(ang) * 20, ay + Math.sin(ang) * 16);
          ctx.rotate(ang);
          const g = ctx.createLinearGradient(-18, 0, 18, 0);
          g.addColorStop(0, '#3d8b34');
          g.addColorStop(0.6, '#59ab3f');
          g.addColorStop(1, '#8ccf58');
          ctx.fillStyle = g;
          ctx.strokeStyle = '#1d4a22';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, 21, 10.5, 0, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // 木桩底托
        ctx.fillStyle = '#8a5a2e';
        ctx.strokeStyle = '#4a2c14';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ax, ay, 22, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        this.drawAnchor(ctx, ax, ay, false);
      }
      // 3) 圆木盘（原创木切片，同心年轮）
      for (let i = 0; i < chain.logs.length; i++) {
        const log = chain.logs[i];
        ctx.save();
        ctx.translate(log.x, log.y);
        ctx.rotate(log.rot);
        ctx.fillStyle = 'rgba(30,48,18,0.22)';
        ctx.beginPath();
        ctx.ellipse(3, 6, log.r, log.r * 0.94, 0, 0, TAU);
        ctx.fill();
        this.drawWoodSlice(ctx, log.r, ci * 3 + i + 1);
        ctx.restore();
      }
    }
  }

  private drawMovers(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const mv of state.movers) {
      const r = mv.r;
      const time = state.time;
      ctx.save();
      ctx.translate(mv.x, mv.y);
      ctx.fillStyle = 'rgba(30,48,18,0.22)';
      ctx.beginPath();
      ctx.ellipse(3, 6, r, r * 0.94, 0, 0, TAU);
      ctx.fill();
      this.drawWoodSlice(ctx, r, mv.index + 5);

      // 白色圆头 + 顶部螺旋桨
      const headY = -r - 26;
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(0, headY + 14);
      ctx.stroke();
      ctx.save();
      ctx.translate(0, headY - 22);
      const spin = Math.sin(time * 26 + mv.index) * 0.9;
      ctx.rotate(spin);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = 'rgba(70,80,86,0.75)';
      ctx.lineWidth = 2.5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * 20, 0, 22, 7, side * 0.12, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#f7fbff';
      ctx.strokeStyle = '#54606a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, headY, 17, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#54606a';
      ctx.beginPath();
      ctx.arc(0, headY, 5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBalloonHints(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const hints = state.level.balloonHints;
    if (!hints || hints.length === 0) return;
    for (const h of hints) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.86)';
      ctx.lineWidth = 4;
      ctx.setLineDash([11, 10]);
      ctx.lineDashOffset = (state.time * 18) % 21;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 34, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 27, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPatrols(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const p of state.patrols) {
      const time = state.time;
      ctx.save();
      if (p.path.length >= 2) {
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([12, 12]);
        ctx.lineDashOffset = -((time * 24) % 24);
        ctx.beginPath();
        ctx.moveTo(p.path[0].x, p.path[0].y);
        for (let i = 1; i < p.path.length; i++) ctx.lineTo(p.path[i].x, p.path[i].y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const bob = Math.sin(time * 4.2 + p.x * 0.01) * 3;
      const x = p.x;
      const y = p.y + bob;
      const r = p.radius;
      ctx.fillStyle = 'rgba(30,48,18,0.16)';
      ctx.beginPath();
      ctx.ellipse(x + 3, y + r + 8, r * 0.9, r * 0.3, 0, 0, TAU);
      ctx.fill();
      // 螺旋桨
      ctx.save();
      ctx.translate(x, y - r * 0.95);
      const spin = Math.sin(time * 28 + p.x * 0.02) * 0.95;
      ctx.rotate(spin);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = 'rgba(80,92,100,0.8)';
      ctx.lineWidth = 2.6;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * r * 0.8, 0, r * 0.9, r * 0.28, side * 0.12, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      // 白色圆头身体
      const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.15, x, y, r);
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.65, '#eef4f8');
      body.addColorStop(1, '#c7d3db');
      ctx.fillStyle = body;
      ctx.strokeStyle = '#56626b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#56626b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + side * r * 0.34, y - r * 0.08, r * 0.22, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2b353c';
        ctx.beginPath();
        ctx.arc(
          x + side * r * 0.34 + p.dirX * r * 0.08,
          y - r * 0.06 + p.dirY * r * 0.06,
          r * 0.11,
          0,
          TAU,
        );
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ---------- 第 2 章：水域 / 红绳嘟嘟 / 四叶草 ----------

  private drawWater(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const wy = state.level.waterY;
    if (wy === undefined) return;
    const top = Math.max(0, wy);
    const g = ctx.createLinearGradient(0, top, 0, STAGE_HEIGHT);
    const desert = state.chapter === 2;
    g.addColorStop(0, desert ? 'rgba(112,196,198,0.36)' : 'rgba(76,170,214,0.34)');
    g.addColorStop(0.35, desert ? 'rgba(54,142,164,0.46)' : 'rgba(42,126,186,0.42)');
    g.addColorStop(1, desert ? 'rgba(22,84,112,0.60)' : 'rgba(18,74,128,0.58)');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, STAGE_WIDTH, STAGE_HEIGHT - top);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, top);
    for (let x = 0; x <= STAGE_WIDTH; x += 32) {
      const y = top + Math.sin(x * 0.018 + state.time * 1.7) * 5 + Math.sin(x * 0.041 - state.time * 1.1) * 2.2;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(STAGE_WIDTH, top + 18);
    ctx.lineTo(0, top + 18);
    ctx.closePath();
    ctx.fillStyle = 'rgba(150,224,242,0.36)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,250,255,0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= STAGE_WIDTH; x += 28) {
      const y = top + Math.sin(x * 0.018 + state.time * 1.7) * 5 + Math.sin(x * 0.041 - state.time * 1.1) * 2.2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < 14; i++) {
      const bx = ((i * 197 + 83) % 1240) + 20;
      const speed = 34 + (i % 4) * 12;
      const by = STAGE_HEIGHT - ((state.time * speed + i * 131) % Math.max(40, STAGE_HEIGHT - top));
      const r = 3.5 + (i % 3) * 2;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TAU);
      ctx.strokeStyle = 'rgba(220,248,255,0.5)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRedRopes(ctx: CanvasRenderingContext2D, state: DrawState): void {
    const list = state.level.redRopes;
    if (!list || list.length === 0) return;
    for (let ri = 0; ri < list.length; ri++) {
      const rr = list[ri];
      const active = state.redRopeActive[ri] !== false;
      ctx.save();
      ctx.lineCap = 'round';
      if (active) {
        ctx.strokeStyle = 'rgba(70,24,16,0.28)';
        ctx.lineWidth = 7.4;
        ctx.beginPath();
        ctx.moveTo(rr.ax, rr.ay + 3);
        ctx.lineTo(rr.bx, rr.by + 3);
        ctx.stroke();
        ctx.strokeStyle = '#b73222';
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(rr.ax, rr.ay);
        ctx.lineTo(rr.bx, rr.by);
        ctx.stroke();
        ctx.strokeStyle = '#f06648';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(rr.ax, rr.ay - 1.2);
        ctx.lineTo(rr.bx, rr.by - 1.2);
        ctx.stroke();
      }
      if (rr.dudu && (active || !rr.hideDuduWhenInactive)) {
      const dx = rr.dudu.x;
      const dy = rr.dudu.y;
      ctx.translate(dx, dy);
      const bob = Math.sin(state.time * 3.1 + rr.ax * 0.01) * 3;
      ctx.fillStyle = 'rgba(30,18,10,0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 28, 24, 7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e85a32';
      ctx.beginPath();
      ctx.ellipse(0, bob, 26, 24, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#7c2a14';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffb48a';
      ctx.beginPath();
      ctx.ellipse(0, 4 + bob, 12, 10, 0, 0, TAU);
      ctx.fill();
      for (const sx of [-1, 1]) {
        ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        ctx.ellipse(sx * 9, -6 + bob, 7.5, 8.5, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#2c1e1a';
        ctx.beginPath();
        ctx.arc(sx * 9 + 1, -5 + bob, 3.6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(sx * 9 + 2.4, -6.5 + bob, 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = '#7c2a14';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 5 + bob, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawClovers(ctx: CanvasRenderingContext2D, state: DrawState): void {
    for (const c of state.clovers) {
      if (c.collected) continue;
      ctx.save();
      ctx.translate(c.x, c.y + Math.sin(state.time * 2.4 + c.phase) * 4);
      ctx.rotate(Math.sin(state.time * 1.3 + c.phase) * 0.12);
      ctx.fillStyle = 'rgba(20,60,24,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 20, 24, 7, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#237a32';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(7, 18, 1, 28);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const lx = Math.cos(ang) * 14;
        const ly = Math.sin(ang) * 14;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.fillStyle = '#3fbf4d';
        ctx.strokeStyle = '#1c5c26';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 12, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(180,255,160,0.55)';
        ctx.beginPath();
        ctx.ellipse(-4, -4, 6, 4, -0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe36a';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}
