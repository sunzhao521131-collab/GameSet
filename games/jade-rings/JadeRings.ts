import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import rawLevels from './levels.json';
import {
  RING_JADE,
  RING_MAIN,
  aliveCount,
  channelAxisBlockedByDoubleChannel,
  clearIsolatedLegacyMains,
  cloneState,
  computeStars,
  createState,
  getHint,
  hammer,
  isRingBlocked,
  isRingClear,
  isSolved,
  legacyMainNeighborsGone,
  normalizeChannelState,
  openClipCount,
  parMoves,
  prepare,
  remainingCost,
  resolve,
  turn,
  type GameState,
  type Hint,
  type LevelDef,
  type LevelPack,
  type Prepared,
  type Wave,
} from './engine';
import {
  BoardRenderer,
  clamp,
  drawScenery,
  type DeathView,
  type DrawFrame,
  type ParticleView,
  type PreviewView,
  type RotateView,
  type TargetsView,
} from './render';
import { Sfx, type SoundName } from './Sfx';

const PACK = rawLevels as LevelPack;

/** 存档键：本机进度（关卡、玉星、灵石、音效） */
const PROGRESS_KEY = 'gameset:jade-rings:progress:v1';
/** 存档键：未通关关卡的当前盘面（每次旋转 / 消除 / 撤回后写入，过关或重开时清空） */
const SESSION_KEY = 'gameset:jade-rings:session:v1';

const HINT_COST = 15;
const ELIMINATE_COST = 50;
const REWARDS = [0, 30, 40, 50];
const STAR_SLOTS = [1, 2, 3];
const WAVE_GAP_MS = 92;
const WIN_DELAY_MS = 430;
/** 杆件 / 游离弧杆拉出消除后的原地渐隐时长（与普通玉环脱落 dur=430 一致） */
const ROD_FADE_MS = 430;
/** 拖动预览：缺口离“松手就能转开的锁扣 / 玉簪”不超过这个角度（90° 一格里的一半多）时高亮 */
const PREVIEW_DEG = 26;
/**
 * 拖动中「实时结算」容差：缺口中心真正到达锁扣 / 玉簪方向 ±8° 内才算对准。
 * 26°（PREVIEW_DEG）仍只做预览高亮，擦边不再触发消除；松手吸附仍用 CHANNEL_ALIGN_DEG=15。
 */
const LIVE_SETTLE_DEG = 8;
/**
 * R61 通道/轴关卡拖动中实时结算的「原地停顿」时长：缺口对准锁扣 / 玉簪方向 ±LIVE_SETTLE_DEG 后
 * 需保持静止（无新指针输入）约 120ms 才实时结算，连续扫过中间锁方向不触发；松手吸附仍按 CHANNEL_ALIGN_DEG=15 结算。
 */
const LIVE_SETTLE_HOLD_MS = 120;
/**
 * R69 单锁 / 仅剩最后一处可解目标的环：对准后原地停顿 50ms 即实时结算（远快于多锁 120ms）。
 * 仍保留 R61 扫过保护：连续拖动每 14–20ms 有 pointermove 重置计时，扫过中间锁方向不会触发；
 * 50ms 大于指针事件间隔（~14–20ms）、小于测试抖动间隔（75ms），故扫过不结算、停住即消。
 */
const LIVE_SETTLE_QUICK_MS = 50;
/**
 * R70 快速甩动经过判定：原始指针角速度 ≥ 0.25°/ms（250°/s）或单次指针事件/同时间戳 coalesced 批次角度跳变 ≥ 16°
 * （跳过整个 ±8° 对准带）时视为快速掠过唯一可消除目标；慢速回归拖动约 2.5–3°/12–14ms
 * （名义 0.18–0.22°/ms、实际步进 0.208–0.214°/ms，单事件≤3°）不会误判。R59 手机慢速 touch 擦边 D1 偶发失败
 * 经对照在 0.3°/ms 下同样存在，根因是 headless 触控事件间隔偶发 >50ms 使 quick50 在慢扫经过 ±8° 时触发，
 * 属既有环境时序 flake 而非 0.25 阈值导致；R73 保留 0.25°/ms（仍高于名义 0.18–0.22°/ms 与实际 0.208–0.214°/ms），
 * 可让 R70 F 纯速度压线测试在高负载 headless 下稳定通过。R72 的 coalesced 同时间戳合并 / 64 样本 /
 * span<1ms 大跳变逻辑保留，R73 的 CAC ±15° 立即结算与 15° 实时容差也保留。
 */
const FAST_PASS_DPS = 0.25;
const FAST_PASS_JUMP_DEG = 16;
/** R70 速度滑动窗：汇总最近 60ms 内事件的平均角速度，避免单个事件时间戳抖动误判慢速/漏判快速 */
const FAST_PASS_WINDOW_MS = 60;
/**
 * 通道/轴关卡（第 3 关）松手对准容差：画面缺口中心对着锁扣实际绘制方向（两环环心连线 / 单通道杆方向 / 玉簪杆方向）
 * 不超过这个角度时，允许把逻辑缺口落到该锁扣要求的 90° 方向（必要时把浮点画面角轻推到取整边界），
 * 避免锁射线贴近 90° 取整边界时“视觉已对准、整数取整却落到相邻方向”导致晃动才消除。
 */
const CHANNEL_ALIGN_DEG = 15;
/** 连锁飘字时长 */
const FLOAT_MS = 760;
/** 同一次操作里连续脱落 n 波（n ≥ 2）时的飘字 */
const CHAIN_TEXTS: Record<number, string> = { 2: '连锁 ×2', 3: '妙手 ×3' };

interface TipSeg {
  text: string;
  accent?: boolean;
}

interface Progress {
  version: number;
  currentLevel: number;
  maxUnlocked: number;
  coins: number;
  stars: Record<string, number>;
  bestMoves: Record<string, number>;
  sound: boolean;
  /** 是否在 HUD 显示实时帧率（旧存档缺失时默认开启） */
  showFps: boolean;
  totalClears: number;
}

interface HistoryEntry {
  state: GameState;
  cost: number;
  removedPins: boolean[];
  removedLoose: boolean[];
  pinSlide: number[];
  looseSlide: number[];
  viewGaps?: number[];
}

/** 本机保存的当前盘面（续玩用）：只保存纯规则状态，撤回记录与提示光圈不跨页面保留 */
interface SavedSession {
  version: number;
  levelId: number;
  gaps: number[];
  alive: boolean[];
  released: boolean[][];
  pinReleased: boolean[];
  moves: number;
  boosterUsed: number;
  removedPins?: boolean[];
  removedLoose?: boolean[];
  pinSlide?: number[];
  looseSlide?: number[];
  viewGaps?: number[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  r: number;
  color: string;
  shape: string;
  rot: number;
  spin: number;
  born: number;
  life: number;
  alpha: number;
}

interface DeathAnim {
  i: number;
  start: number;
  dur: number;
}

/** 杆件拉出后的视觉渐隐（仅绘制，不存盘；dx/dy 为消除瞬间的拉出位移，rot 为游离弧杆角度） */
interface RodFade {
  kind: 'pin' | 'loose';
  index: number;
  start: number;
  dur: number;
  dx: number;
  dy: number;
  rot?: number;
}

interface DragState {
  pointerId: number;
  index: number;
  centerX: number;
  centerY: number;
  minR: number;
  lastAngle: number | null;
  /** 累计拖过的角度（弧度，屏幕顺时针为正；已做碰撞钳制，供绘制与松手结算） */
  accum: number;
  /** 指针事件里累计的原始角度（未做碰撞钳制；每帧由 processDragFrame 转成 accum） */
  rawAccum: number;
  /** 是否收到新的原始指针输入，等待 processDragFrame 结算 */
  dirty: boolean;
  startX: number;
  startY: number;
  /** 最近一次指针位置（板内局部坐标） */
  lastX: number;
  lastY: number;
  moved: number;
  /** 拖动中是否进入过圆心附近死区（进入后角度重新锚定，释放时不再用直线挥动兜底） */
  grazedCenter: boolean;
  /** 拖动预览缓存（processDragFrame 更新；paint 复用，避免每帧重复计算） */
  preview?: PreviewView | null;
  /** 第 3 关拖动时是否被杆件 / T 钉 / 游离弧杆挡住过 */
  blockedByBar?: boolean;
  /** 第 3 关拖动时是否被通道锁突出部挡住过 */
  blockedByChannel?: boolean;
  /** 第 3 关拖动时是否被其它锁扣挡住过（随环旋转的残留锁碰撞） */
  blockedByLock?: boolean;
  /** 第 3 关拖动时是否被其它圆环挡住过 */
  blockedByRing?: boolean;
  /** 拖动中实时结算：当前逻辑 `state.gaps[index]` 对应的未取模整数方向（与 state.gaps[index] 同余） */
  settledUnwrapped: number;
  /** 拖动开始时逻辑状态 / 画面角度快照：一次拖动只记一条撤回历史 */
  beforeState: GameState;
  beforeViewGaps: number[];
  /** 本次拖动是否已经推入撤回历史快照 */
  snapshotTaken: boolean;
  /** R61/R69 通道/轴关卡：当前缺口对准的目标（原地停顿后实时结算用；任何指针移动或离开对准区清空）。
   *  quick=true 表示单锁 / 最后一把活锁环，停顿 LIVE_SETTLE_QUICK_MS 即可结算。 */
  holdAligned?: { targetDir: number; visualGap: number; quick?: boolean } | null;
  /** R61 最近一次原始指针输入时间戳（performance.now()），用于判断对准后是否已停顿足够久 */
  lastRawInputAt?: number;
  /** R70 上一处理帧的画面缺口角（processDragFrame 更新），用于判定快速掠过唯一可消除目标 */
  lastFrameGap?: number;
  /** R70 当前帧窗口是否收到快速原始指针移动（角速度 ≥ FAST_PASS_DPS 或单事件跳变 ≥ FAST_PASS_JUMP_DEG） */
  rawFast?: boolean;
  /** R70 上一次原始指针采样时间（ms），用于计算原始角速度 */
  lastRawSampleAt?: number;
  /** R70 最近事件的（起始时间, 角度增量）滑动窗样本，平滑单个事件时间戳抖动对速度判定的影响 */
  rawSpeedWindow?: { from: number; deg: number }[];
}

/** 第 3 关 G 形环旋转时可能挡路的通道锁障碍（银箍盒 / 连接银条 / 花形轴圆） */
interface RingRotLock {
  a: number;
  b: number;
  /** 环 a 自身侧的锁参考点（用于缺口豁免） */
  aRefX: number;
  aRefY: number;
  /** 环 b 自身侧的锁参考点 */
  bRefX: number;
  bRefY: number;
  boxes: Array<{ x: number; y: number; o: number; hr: number; ht: number }>;
  segs: Array<{ ax: number; ay: number; bx: number; by: number; halfW: number }>;
  circles: Array<{ x: number; y: number; r: number }>;
}

/** 随环旋转的残留锁碰撞几何（与 render.ts R52/R53 的通道锁绘制形状一致） */
interface LockShapeBox {
  x: number;
  y: number;
  o: number;
  hr: number;
  ht: number;
}

interface LockShapeSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  halfW: number;
}

interface LockShapeCircle {
  x: number;
  y: number;
  r: number;
}

interface LockShape {
  boxes: LockShapeBox[];
  segs: LockShapeSeg[];
  circles: LockShapeCircle[];
}

interface AttachedLockContext {
  moving: Array<{ ax: number; ay: number; cx: number; cy: number }>;
  staticLocks: LockShape[];
  baseRot: number;
}

/** 绕 (ox, oy) 旋转 ang（与 render.ts rotAround 一致，画布 y 轴向下，正角为屏幕顺时针） */
function rotPointAround(
  px: number,
  py: number,
  ox: number,
  oy: number,
  ang: number,
): { x: number; y: number } {
  if (!ang) return { x: px, y: py };
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const vx = px - ox;
  const vy = py - oy;
  return { x: ox + vx * cos - vy * sin, y: oy + vx * sin + vy * cos };
}

/**
 * 通道+轴（CA）锁的形状：轴侧环心 (axisX, axisY)，通道侧环心当前所在 (channelX, channelY)。
 * 盒 0.24R×0.31R、连接条半宽 0.065R、花形轴圆 0.264R（与 R26 ringRotLocks 参数一致）。
 */
function buildChannelAxisLockShape(
  axisX: number,
  axisY: number,
  channelX: number,
  channelY: number,
  R: number,
): LockShape | null {
  const dx = channelX - axisX;
  const dy = channelY - axisY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;
  const ux = dx / dist;
  const uy = dy / dist;
  const midX = (axisX + channelX) / 2;
  const midY = (axisY + channelY) / 2;
  const rim = Math.max(0.20 * R, dist / 2 - R);
  const chX = midX + rim * ux;
  const chY = midY + rim * uy;
  const axX = midX - rim * ux;
  const axY = midY - rim * uy;
  const o = Math.atan2(dy, dx);
  return {
    boxes: [{ x: chX, y: chY, o, hr: 0.24 * R, ht: 0.31 * R }],
    segs: [{ ax: axX, ay: axY, bx: chX, by: chY, halfW: 0.065 * R }],
    circles: [{ x: axX, y: axY, r: 0.264 * R }],
  };
}

interface RodDragState {
  pointerId: number;
  kind: 'pin' | 'loose';
  index: number; // pin 为玉环下标；loose 为 looseRods 下标
  startX: number;
  startY: number; // board 内局部坐标（canvasPoint）
  lastX: number;
  lastY: number;
  dx: number;
  dy: number;
  moved: number;
  /** 通道单位向量：杆件沿杆轴、游离弧杆沿银箍处弧切向 */
  ux: number;
  uy: number;
  /** 拖动位移在通道方向上的投影（有符号） */
  slide: number;
  /** 拖动开始时杆件已持久化的总位移（沿轴像素；pin 与 loose 统一用总位移坐标） */
  startSlide: number;
  /** 游离弧杆绕弧心的旋转弧度 */
  rot: number;
  /** 自身 pin 中心线采样点（相对自身环心、slide=0；仅 pin 使用） */
  ownArcPts?: Array<{ x: number; y: number }>;
  /** 初始位置自身 pin 到自身环弧的最小距离 */
  ownArcD0?: number;
  /** 起拖时各其它存活环到杆中心线的最近距离（实际弧/缺口/G/菱形几何；pin 专用，懒计算） */
  ringStartDist?: number[];
  /** 本次拖拽目标是否被碰撞夹住（滑不到目标） */
  blocked?: boolean;
  /** 本次拖拽最终被什么挡停：0 无 / 1 自身环弧 / 2 其它环（含游离弧） */
  blockedKind: 0 | 1 | 2;
}

interface HintMark {
  i: number;
  start: number;
  taps: number;
  /** 提示建议的转动方向：1 顺时针、-1 逆时针（与光圈光点的绕行方向一致） */
  dir: 1 | -1;
}

interface FloatText {
  i: number;
  text: string;
  start: number;
}

interface WinView {
  levelId: number;
  chapterName: string;
  stars: number;
  starList: Array<{ id: number; on: boolean }>;
  moves: number;
  par: number;
  best: number;
  isNewBest: boolean;
  reward: number;
  firstClear: boolean;
  usedBooster: boolean;
  /** 没拿到三星时的原因说明（用了消除 / 比最优多走了几步），三星时为空 */
  starTip: string;
  /** 这一关是本章最后一关（通关后结算缎带显示「本章圆满」） */
  chapterDone: boolean;
  hasNext: boolean;
  nextId: number;
  isFinal: boolean;
  title: string;
}

type ModalName = '' | 'win' | 'levels' | 'help';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function defaultProgress(): Progress {
  return {
    version: 1,
    currentLevel: 1,
    maxUnlocked: 1,
    coins: 150,
    stars: {},
    bestMoves: {},
    sound: true,
    showFps: true,
    totalClears: 0,
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeButton(className: string, html: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.innerHTML = html;
  return btn;
}

/**
 * 玲珑解环：国风玉环解扣。
 *
 * 规则与求解在 engine.ts（纯逻辑），绘制在 render.ts（Canvas 2D 山水 + 玉盘），
 * 这里负责把游戏接到 GameSet 外壳上：HUD、关卡、动画、存档与音效。
 */
export class JadeRings implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  private readonly ctx: GameContext;
  private readonly sfx = new Sfx();

  private readonly bgCanvas: HTMLCanvasElement;
  private readonly stageCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly stageCtx: CanvasRenderingContext2D;
  private dpr = 1;

  private readonly hudRoot: HTMLDivElement;
  private readonly topbar: HTMLDivElement;
  private readonly plaqueText: HTMLSpanElement;
  private readonly plaqueSub: HTMLSpanElement;
  private readonly tipInline: HTMLSpanElement;
  private readonly fpsEl: HTMLSpanElement;
  private readonly coinNum: HTMLSpanElement;
  private readonly bubble: HTMLDivElement;
  private readonly bubbleLine: HTMLDivElement;
  private readonly bottombar: HTMLDivElement;
  private readonly elimBtn: HTMLButtonElement;
  private readonly elimName: HTMLSpanElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly undoSub: HTMLSpanElement;
  private readonly hintBtn: HTMLButtonElement;
  private readonly progressText: HTMLSpanElement;
  private readonly progressMain: HTMLSpanElement;
  private readonly progressSub: HTMLSpanElement;
  private readonly winOverlay: HTMLDivElement;
  private readonly panelOverlay: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;

  private progress: Progress = defaultProgress();
  private level: LevelDef | null = null;
  private prepared: Prepared | null = null;
  private state: GameState | null = null;
  private renderer: BoardRenderer | null = null;
  private boardRect: Rect = { x: 0, y: 0, w: 300, h: 400 };

  private history: HistoryEntry[] = [];
  private viewAlive: boolean[] = [];
  private viewGaps: number[] = [];
  private viewReleased: boolean[][] = [];
  private viewPinReleased: boolean[] = [];
  private par = 0;
  private drag: DragState | null = null;
  private rodDrag: RodDragState | null = null;
  private ringRotIndex = -1;
  private ringRotBars: Array<{ pts: Array<{ x: number; y: number }>; eff: number }> = [];
  private ringRotLocks: RingRotLock[] = [];
  private ringRotBase = 0;
  private ringStaticLocks: LockShape[] = [];
  private ringMovingLocks: Array<{ ax: number; ay: number; cx: number; cy: number }> = [];
  private ringAttachedLockClear0 = Infinity;
  private ringRotLockBlocked = false;
  private ringRotChannelBlocked = false;
  private ringRotRingBlocked = false;
  private removedPins: boolean[] = [];
  private removedLoose: boolean[] = [];
  private pinSlide: number[] = [];
  private looseSlide: number[] = [];
  private dragHintShown = false;
  /** 被两处以上锁扣夹住的玉环白转了一次：用来控制“先解开旁边的玉环”提示的次数 */
  private blockedTipCount = 0;
  private blockedTipPending = false;
  private cascadeWaves: Wave[] | null = null;
  private cascadeIdx = 0;
  private cascadeStart = 0;
  private deathAnims: DeathAnim[] = [];
  private rodFades: RodFade[] = [];
  private particles: Particle[] = [];
  private floatTexts: FloatText[] = [];
  private hint: HintMark | null = null;
  private eliminating = false;

  private busy = false;
  /** 是否处于「暂停中」：此时再点外壳的「再来一局」要重开本关，而不是恢复刚才的盘面 */
  private wasPaused = false;
  private clockMs = 0;
  private dirty = true;
  private winAt = -1;
  private win: WinView | null = null;
  private modal: ModalName = '';
  private lastBubbleKey = '';
  private lastHudKey = '';
  private toastTimer = 0;
  private winHtml = '';

  /** 画布在视口中的位置缓存（resize / pointerdown 时刷新，pointermove 不再读布局） */
  private canvasLeft = 0;
  private canvasTop = 0;

  /** 实时帧率采样（performance.now 真实 rAF 间隔；约 0.5 秒窗口平滑） */
  private fpsLastTs = 0;
  private fpsWindowStart = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    ctx.renderer.setClearColor(0xdcebe2, 1);

    this.progress = this.loadProgress();
    this.sfx.setEnabled(this.progress.sound);

    // 两层 2D canvas 叠在 WebGL 画布之上：背景只画一次，棋盘层只画变化的一帧
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.className = 'jr-bg';
    this.bgCanvas.setAttribute('aria-hidden', 'true');
    this.stageCanvas = document.createElement('canvas');
    this.stageCanvas.className = 'jr-stage';
    this.stageCanvas.setAttribute('aria-hidden', 'true');
    const host = ctx.canvas.parentElement;
    if (host) {
      host.insertBefore(this.bgCanvas, ctx.canvas.nextSibling);
      host.insertBefore(this.stageCanvas, this.bgCanvas.nextSibling);
    }
    this.bgCtx = this.bgCanvas.getContext('2d') as CanvasRenderingContext2D;
    this.stageCtx = this.stageCanvas.getContext('2d') as CanvasRenderingContext2D;

    // ---------------- HUD ----------------
    this.hudRoot = el('div', 'jr-hud');

    this.topbar = el('div', 'jr-topbar');
    const scrollBtn = makeButton('jr-scroll-btn', '<span class="jr-scroll-icon" aria-hidden="true"></span><span>卷轴</span>');
    scrollBtn.setAttribute('aria-label', '打开关卡卷轴');
    scrollBtn.addEventListener('click', () => this.openLevels());
    const plaque = el('div', 'jr-plaque');
    this.plaqueText = el('span', 'jr-plaque-text', '第 1 关');
    this.plaqueSub = el('span', 'jr-plaque-sub', '');
    plaque.append(this.plaqueText, this.plaqueSub);
    this.tipInline = el('span', 'jr-tip-inline', '');
    this.fpsEl = el('span', 'jr-fps', '-- FPS');
    this.fpsEl.setAttribute('aria-hidden', 'true');
    this.fpsEl.title = '实时帧率（约每 0.5 秒刷新）';
    const coin = el('div', 'jr-coin');
    const coinIcon = el('span', 'jr-coin-icon');
    this.coinNum = el('span', 'jr-coin-num', '150');
    coin.append(coinIcon, this.coinNum);
    coin.title = '灵石：通关获得，用于提示与消除';
    this.topbar.append(scrollBtn, plaque, this.tipInline, this.fpsEl, coin);

    this.bubble = el('div', 'jr-bubble');
    this.bubble.append(el('span', 'jr-pin jr-pin-l'), el('span', 'jr-pin jr-pin-r'));
    this.bubbleLine = el('div', 'jr-bubble-line');
    this.bubble.append(this.bubbleLine);

    this.bottombar = el('div', 'jr-bottombar');
    this.elimBtn = makeButton(
      'jr-tool jr-tool-elim',
      '<span class="jr-tool-icon"><i class="jr-tool-ring"></i><b class="jr-tool-glyph">✦</b></span><span class="jr-tool-name">消除</span><span class="jr-tool-cost">50 灵石</span>',
    );
    this.elimName = this.elimBtn.querySelector('.jr-tool-name') as HTMLSpanElement;
    this.elimBtn.addEventListener('click', () => this.toggleEliminate());
    this.undoBtn = makeButton(
      'jr-tool jr-tool-undo',
      '<span class="jr-tool-icon"><b class="jr-tool-glyph jr-glyph-text">↺</b></span><span class="jr-tool-name">撤回</span><span class="jr-tool-cost">上一步</span>',
    );
    this.undoSub = this.undoBtn.querySelector('.jr-tool-cost') as HTMLSpanElement;
    this.undoBtn.addEventListener('click', () => this.handleUndo());
    this.hintBtn = makeButton(
      'jr-tool jr-tool-hint',
      '<span class="jr-tool-icon"><i class="jr-tool-ring"></i><b class="jr-tool-glyph">?</b></span><span class="jr-tool-name">提示</span><span class="jr-tool-cost">15 灵石</span>',
    );
    this.hintBtn.addEventListener('click', () => this.handleHint());
    this.progressText = el('span', 'jr-progress');
    this.progressText.title = '步数不超过最优步数且不用消除，可得三星';
    this.progressMain = el('span', 'jr-progress-main', '已解 0 / 0 环');
    this.progressSub = el('span', 'jr-progress-sub', '步数 0 · 最优 0');
    this.progressText.append(this.progressMain, this.progressSub);
    this.bottombar.append(this.elimBtn, this.undoBtn, this.hintBtn, this.progressText);

    this.winOverlay = el('div', 'jr-mask jr-win-mask');
    this.winOverlay.hidden = true;
    this.winOverlay.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target === this.winOverlay) return;
      const btn = target?.closest<HTMLElement>('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'next') this.handleNext();
      else if (act === 'replay') this.handleReplay();
      else if (act === 'levels') this.openLevels();
    });

    this.panelOverlay = el('div', 'jr-mask');
    this.panelOverlay.hidden = true;
    this.panelOverlay.addEventListener('click', (event) => this.onPanelClick(event));

    this.toastEl = el('div', 'jr-toast');
    this.toastEl.setAttribute('role', 'status');

    this.hudRoot.append(this.topbar, this.bubble, this.bottombar, this.winOverlay, this.panelOverlay, this.toastEl);
    ctx.hud.append(this.hudRoot);

    ctx.canvas.addEventListener('pointerdown', this.onPointerDown);
    ctx.canvas.addEventListener('pointermove', this.onPointerMove);
    ctx.canvas.addEventListener('pointerup', this.onPointerUp);
    ctx.canvas.addEventListener('pointercancel', this.onPointerCancel);
    ctx.on('resize', () => this.resize());

    this.syncFpsVisibility();
    this.resize();
    // 开始画面背后先把进度里的关卡摆好；点「开始游戏」时再由 onStart 决定恢复盘面还是重开
    if (this.progress.currentLevel >= 1) this.loadLevel(this.progress.currentLevel, true);
  }

  /* ============================ 外壳生命周期 ============================ */

  onStart(): void {
    // 「开始游戏 / 再来一局」一定是用户手势：在这里解锁音频
    this.progress = this.loadProgress();
    this.sfx.setEnabled(this.progress.sound);
    this.syncFpsVisibility();
    this.resetFpsSampling();
    if (this.progress.showFps !== false) this.fpsEl.textContent = '-- FPS';
    this.sfx.unlock(['tap']);
    this.sfx.play('tap');
    // 从暂停面板点「再来一局」：重开本关（清空盘面存档）；从开始画面进入：恢复上次未通关的盘面
    const restart = this.wasPaused;
    this.wasPaused = false;
    this.loadLevel(this.progress.currentLevel, !restart);
  }

  onPause(): void {
    this.wasPaused = true;
    this.resetFpsSampling();
    if (this.progress.showFps !== false) this.fpsEl.textContent = '-- FPS';
  }

  onResume(): void {
    this.wasPaused = false;
    this.resetFpsSampling();
  }

  update(dt: number, _time: number): void {
    this.sampleFps();
    this.processDragFrame();
    this.checkDragHoldSettle();
    if (!this.state || !this.level) return;
    this.clockMs += dt * 1000;
    const now = this.clockMs;
    const dtMs = dt * 1000;
    let animating = false;

    // 粒子
    if (this.particles.length) {
      for (const p of this.particles) {
        p.x += p.vx * dtMs;
        p.y += p.vy * dtMs;
        p.vy += p.g * dtMs;
        p.rot += p.spin * dtMs;
      }
      this.particles = this.particles.filter((p) => now - p.born < p.life);
      animating = true;
    }

    // 连锁飘字
    if (this.floatTexts.length) {
      this.floatTexts = this.floatTexts.filter((t) => now - t.start < FLOAT_MS);
      animating = true;
    }

    // 脱落波次
    if (this.cascadeWaves) {
      animating = true;
      while (this.cascadeIdx < this.cascadeWaves.length && now >= this.cascadeStart + this.cascadeIdx * WAVE_GAP_MS) {
        this.spawnWave(this.cascadeWaves[this.cascadeIdx], now);
        this.cascadeIdx += 1;
      }
      if (this.cascadeIdx < this.cascadeWaves.length) animating = true;
      if (this.deathAnims.length) {
        this.deathAnims = this.deathAnims.filter((d) => now - d.start < d.dur);
        if (this.deathAnims.length) animating = true;
      }
      if (this.cascadeIdx >= this.cascadeWaves.length && this.deathAnims.length === 0) {
        this.cascadeWaves = null;
        this.afterCascade();
      } else {
        animating = true;
      }
    }

    // 提示光圈 / 消除选择光圈
    if (this.hint) {
      if (now - this.hint.start > 12000) {
        this.hint = null;
        if (this.prepared && this.state && !this.busy && !isSolved(this.prepared, this.state)) {
          this.updateBubble(this.remainingBubble(this.remaining()));
        }
        animating = true;
      } else {
        animating = true;
      }
    }
    if (this.eliminating) animating = true;

    // 过关后稍等一拍再弹结算卡，让最后一波玉环落完
    if (this.winAt >= 0 && now >= this.winAt) {
      this.winAt = -1;
      this.showWinCard();
      animating = true;
    }

    // 锁扣短淡出：不再夹环的锁扣在 220ms 淡出窗口内需逐帧重绘。没有波次/死亡动画/提示、
    // 盘面静止或旧档归一后也要把淡出画完，否则会留下半透明鬼影；窗口过后 false 自动停止重绘。
    if (this.renderer && this.renderer.hasPendingLockFade(now)) animating = true;

    // 杆件拉出渐隐：过期过滤后仍标记 animating，让最后一条刚过期的那一帧也重绘一次
    // （此时 rodFades 已空、pinRemoved/looseRemoved 为 true，画布重建缓存彻底清掉鬼影）。
    if (this.rodFades.length) {
      this.rodFades = this.rodFades.filter((f) => now - f.start < f.dur);
      animating = true;
    }

    if (animating) this.dirty = true;
    if (this.dirty) {
      this.paint();
      this.dirty = false;
    }
  }

  dispose(): void {
    window.clearTimeout(this.toastTimer);
    this.resetFpsSampling();
    this.ctx.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.ctx.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.ctx.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.ctx.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.ctx.canvas.style.cursor = '';
    this.renderer?.dispose();
    this.renderer = null;
    this.bgCanvas.remove();
    this.stageCanvas.remove();
    this.hudRoot.remove();
    this.sfx.dispose();
  }

  /* ============================ 帧率显示 ============================ */

  /** 根据 Progress.showFps 显示 / 隐藏 HUD 帧率徽标；关闭时清空文字并停止采样 */
  private syncFpsVisibility(): void {
    const on = this.progress.showFps !== false;
    this.fpsEl.hidden = !on;
    if (!on) {
      this.resetFpsSampling();
      this.fpsEl.textContent = '';
    } else if (this.fpsLastTs === 0) {
      this.fpsEl.textContent = '-- FPS';
    }
  }

  private resetFpsSampling(): void {
    this.fpsLastTs = 0;
    this.fpsWindowStart = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
  }

  /**
   * 用 performance.now() 采样真实 rAF 帧间隔（外壳传入的 dt 被钳制在 0.05s，不能反映高帧率）。
   * 约 0.5 秒窗口取平均后四舍五入为整数，且每个窗口只更新一次 DOM textContent。
   */
  private sampleFps(): void {
    if (this.progress.showFps === false) return;
    const now = performance.now();
    if (this.fpsWindowStart === 0) {
      this.fpsWindowStart = now;
      this.fpsLastTs = now;
      return;
    }
    if (this.fpsLastTs > 0) {
      const delta = now - this.fpsLastTs;
      if (delta > 0 && delta < 1000) {
        this.fpsAccum += delta;
        this.fpsFrames += 1;
      }
    }
    this.fpsLastTs = now;
    if (now - this.fpsWindowStart >= 500) {
      if (this.fpsFrames > 0 && this.fpsAccum > 0) {
        const fps = Math.round((this.fpsFrames * 1000) / this.fpsAccum);
        if (fps > 0) this.fpsEl.textContent = `${fps} FPS`;
      }
      this.fpsWindowStart = now;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  }

  /* ============================ 存档 ============================ */

  private loadProgress(): Progress {
    const base = defaultProgress();
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<Progress>;
        const p: Progress = { ...base, ...data };
        p.coins = Number.isFinite(Number(p.coins)) ? Math.max(0, Math.floor(Number(p.coins))) : 150;
        p.stars = p.stars && typeof p.stars === 'object' ? p.stars : {};
        p.bestMoves = p.bestMoves && typeof p.bestMoves === 'object' ? p.bestMoves : {};
        p.maxUnlocked = clamp(parseInt(String(p.maxUnlocked), 10) || 1, 1, PACK.levels.length);
        p.currentLevel = clamp(parseInt(String(p.currentLevel), 10) || 1, 1, p.maxUnlocked);
        p.sound = p.sound !== false;
        p.showFps = p.showFps !== false;
        p.totalClears = Object.keys(p.stars).filter((k) => Number(p.stars[k]) > 0).length;
        return p;
      }
    } catch {
      // 隐私模式或损坏数据：回到默认进度
    }
    return base;
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(this.progress));
    } catch {
      // 写不进去时只在本次会话有效
    }
  }

  /** 把当前未通关的盘面写入本机存档（每步旋转 / 消除 / 撤回后调用） */
  private saveSession(): void {
    if (!this.level || !this.prepared || !this.state) return;
    if (
      (this.state.moves === 0 &&
        this.state.boosterUsed === 0 &&
        !this.removedPins.some(Boolean) &&
        !this.removedLoose.some(Boolean) &&
        !this.pinSlide.some((v) => Math.abs(v) > 1e-6) &&
        !this.looseSlide.some((v) => Math.abs(v) > 1e-6)) ||
      isSolved(this.prepared, this.state)
    ) {
      this.clearSession();
      return;
    }
    const data: SavedSession = {
      version: 2,
      levelId: this.level.id,
      gaps: this.state.gaps.slice(),
      alive: this.state.alive.slice(),
      released: this.state.released.map((row) => row.slice()),
      pinReleased: this.state.pinReleased.slice(),
      moves: this.state.moves,
      boosterUsed: this.state.boosterUsed,
      removedPins: this.removedPins.slice(),
      removedLoose: this.removedLoose.slice(),
      pinSlide: this.pinSlide.slice(),
      looseSlide: this.looseSlide.slice(),
      viewGaps: this.viewGaps.slice(),
    };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(data));
    } catch {
      // 写不进去时只在本次会话有效
    }
  }

  private clearSession(): void {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // 隐私模式下可能删不掉，读取时还会再校验一次
    }
  }

  /**
   * 读取并校验当前关卡的盘面存档：结构对不上、已经通关或剩余局面无解（关卡数据更新、存档损坏）
   * 一律丢弃，回到新开局。
   * 盘面存档 R50 起写 version 2（读取兼容 version 1/2）：R49 及以前消除双通道锁相连的玉环时会把
   * 死端 released 标成 true，与自然单侧脱落无法区分；version 1 旧档统一按「消除/遗留完整锁」归一
   * （死端 released 改回 false，渲染实色银箍，死端不参与逻辑），归一结果由调用方回写 version 2。
   * 通道/轴旧档（R43–R46）先按 CAC 一端死亡 latch 迁移，再经 normalizeChannelState 做 A2 顺序归一
   * （下锁提前松开的重置为未松、按当前缺口重算 latch / 脱落），归一结果由调用方回写存档。
   */
  private loadSession(
    prepared: Prepared,
    levelId: number,
  ): {
    state: GameState;
    removedPins: boolean[];
    removedLoose: boolean[];
    pinSlide: number[];
    looseSlide: number[];
    viewGaps?: number[];
    /** 旧档是否经过 R50 旧档 CAC 归一 / A2 顺序归一（需要回写存档，避免每次刷新重复迁移） */
    normalized: boolean;
  } | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as Partial<SavedSession>;
      if (!data || (data.version !== 1 && data.version !== 2) || data.levelId !== levelId) return null;
      const n = prepared.rings.length;
      const looseCount = (prepared.looseRods || []).length;
      const removedPins =
        Array.isArray(data.removedPins) && data.removedPins.length === n
          ? data.removedPins.map((v) => v === true)
          : new Array<boolean>(n).fill(false);
      const removedLoose =
        Array.isArray(data.removedLoose) && data.removedLoose.length === looseCount
          ? data.removedLoose.map((v) => v === true)
          : new Array<boolean>(looseCount).fill(false);
      const pinSlide =
        Array.isArray(data.pinSlide) && data.pinSlide.length === n
          ? data.pinSlide.map((v) => {
              const num = Number(v);
              return Number.isFinite(num) ? clamp(num, -4, 4) : 0;
            })
          : new Array<number>(n).fill(0);
      const looseSlide =
        Array.isArray(data.looseSlide) && data.looseSlide.length === looseCount
          ? data.looseSlide.map((v) => {
              const num = Number(v);
              return Number.isFinite(num) ? clamp(num, -4, 4) : 0;
            })
          : new Array<number>(looseCount).fill(0);
      const { gaps, alive, released, pinReleased } = data;
      if (!Array.isArray(gaps) || gaps.length !== n) return null;
      if (!Array.isArray(alive) || alive.length !== n) return null;
      if (!Array.isArray(released) || released.length !== n) return null;
      if (!Array.isArray(pinReleased) || pinReleased.length !== n) return null;
      const state: GameState = {
        gaps: new Array<number>(n).fill(-1),
        alive: alive.map((v) => v === true),
        released: new Array<boolean[]>(n),
        pinReleased: new Array<boolean>(n).fill(true),
        moves: Math.max(0, Math.floor(Number(data.moves) || 0)),
        boosterUsed: Math.max(0, Math.floor(Number(data.boosterUsed) || 0)),
      };
      for (let i = 0; i < n; i += 1) {
        const ring = prepared.rings[i];
        const row = released[i];
        if (!Array.isArray(row) || row.length !== prepared.adj[i].length) return null;
        state.released[i] = row.map((v) => v === true);
        state.pinReleased[i] = ring.pin < 0 ? true : pinReleased[i] === true;
        if (ring.type === RING_MAIN) {
          // R76：legacy 主环可在所有相邻环消失后提前消除；若仍有存活相邻环却已脱落则视为损坏存档。
          // channelAxis 关卡的闭合环 / 菱形框可以在其余环仍存活时提前自动消除，不能据此判损坏。
          if (
            prepared.lockMode !== 'channelAxis' &&
            !state.alive[i] &&
            state.alive.some((v, k) => k !== i && v) &&
            !legacyMainNeighborsGone(prepared, state, i)
          ) {
            return null;
          }
        } else {
          const gap = Number(gaps[i]);
          if (!Number.isInteger(gap) || gap < 0 || gap > 3) return null;
          state.gaps[i] = gap;
        }
      }
      // 旧版存档兼容：双通道锁（channelAxisChannel）旧版曾允许单侧缺口对准就永久松开这一端；
      // 新规则单侧对准只在本环其余锁端/玉簪全松开时才会松开（随后本环即脱落），两端同时对准则两端一起松开。
      // 恢复时把两端都存活、两侧 released 不一致的旧状态按当前缺口重算为一致；任一端已死亡的保留现状
      // （死亡端已 released、存活端仍夹住锁，等待存活端自己对准/脱落）。
      for (let i = 0; i < n; i += 1) {
        const list = prepared.adj[i];
        for (let k = 0; k < list.length; k += 1) {
          const edge = list[k];
          if (edge.kind !== 'channelAxisChannel' || edge.j < 0) continue;
          const j = edge.j;
          const back = prepared.adj[j].findIndex((e) => e.j === i);
          if (back < 0 || !state.alive[i] || !state.alive[j]) continue;
          if (state.released[i][k] === state.released[j][back]) continue;
          const bothAligned = state.gaps[i] === edge.dir && state.gaps[j] === prepared.adj[j][back].dir;
          state.released[i][k] = bothAligned;
          state.released[j][back] = bothAligned;
        }
      }
      // R49 旧档（version 1）兼容：旧逻辑消除双通道锁相连的玉环时会把死端 released 标成 true
      // （与自然单侧脱落相同）。新规则下消除应把双通道锁完整留盘（死端 released 保持 false、渲染实色银箍）；
      // 对 version 1 的 channelAxis 旧档统一归一：一端已死且 released=true、另一端存活且仍夹着（released=false）
      // 时，把死端 released 改回 false。死端不参与 endGrips / 求解 / 后续 unlockAtGap，逻辑不变，仅恢复完整锁外观；
      // normalized=true 让 loadLevel 回写 version 2，避免每次刷新重复迁移。
      let normalized = false;
      if (data.version === 1 && prepared.lockMode === 'channelAxis') {
        for (let i = 0; i < n; i += 1) {
          const list = prepared.adj[i];
          for (let k = 0; k < list.length; k += 1) {
            const edge = list[k];
            if (edge.kind !== 'channelAxisChannel' || edge.j < 0) continue;
            const j = edge.j;
            const back = prepared.adj[j].findIndex((e) => e.j === i);
            if (back < 0) continue;
            if (!state.alive[i] && state.alive[j] && state.released[i][k] && !state.released[j][back]) {
              state.released[i][k] = false;
              normalized = true;
            }
          }
        }
      }
      // A2 顺序归一：把旧档里提前松开的下锁恢复为未松，再按当前缺口重算 latch / 脱落
      if (normalizeChannelState(prepared, state)) normalized = true;
      // R76 旧档迁移：仅定向清除孤立 legacy 主环（不调用全量 resolve，避免静默清掉普通玉环绕过下方损坏校验）
      if (clearIsolatedLegacyMains(prepared, state).length > 0) normalized = true;
      let viewGaps: number[] | undefined;
      if (Array.isArray(data.viewGaps) && data.viewGaps.length === n) {
        viewGaps = new Array<number>(n);
        for (let i = 0; i < n; i += 1) {
          const ring = prepared.rings[i];
          const num = Number(data.viewGaps[i]);
          if (ring.type === RING_MAIN || !Number.isFinite(num)) {
            viewGaps[i] = state.gaps[i];
          } else if (Math.abs(num - state.gaps[i]) <= 0.51) {
            viewGaps[i] = num;
          } else {
            viewGaps[i] = state.gaps[i];
          }
        }
      }
      if (isSolved(prepared, state)) return null;
      // 至少还要有一枚普通玉环可操作；正常存档写入前已经结算过脱落，不该有“满足脱落条件却还活着”的玉环
      if (!prepared.jadeIds.some((i) => state.alive[i])) return null;
      if (prepared.jadeIds.some((i) => state.alive[i] && isRingClear(prepared, state, i))) return null;
      if (!Number.isFinite(remainingCost(prepared, state))) return null;
      return { state, removedPins, removedLoose, pinSlide, looseSlide, viewGaps, normalized };
    } catch {
      return null;
    }
  }

  /* ============================ 布局与画布 ============================ */

  private resize(): void {
    const W = Math.max(1, this.ctx.size.width);
    const H = Math.max(1, this.ctx.size.height);
    if (W < 50 || H < 50) return;
    // 尺寸变化（手机地址栏收起、旋转屏幕等）会让拖动锚点失效：先把进行中的拖动按取消处理
    if (this.drag) this.finishDrag(false);
    if (this.rodDrag) this.finishRodDrag(false);
    // 触屏 / 手机端把 2D 画布 DPR 上限收到 1.5：390×844 下从 780×1688 降到 585×1266，
    // 像素量与每帧清屏 / 合成开销约降 44%，1.5x 仍保持清晰；桌面端保持 2。
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    for (const [canvas, c2d] of [
      [this.bgCanvas, this.bgCtx],
      [this.stageCanvas, this.stageCtx],
    ] as Array<[HTMLCanvasElement, CanvasRenderingContext2D]>) {
      canvas.width = Math.round(W * this.dpr);
      canvas.height = Math.round(H * this.dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      c2d.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.canvasLeft = rect.left;
    this.canvasTop = rect.top;
    drawScenery(this.bgCtx, W, H);
    this.computeBoardRect();
    this.particles = [];
    this.floatTexts = [];
    this.deathAnims = [];
    this.rodFades = [];
    this.rebuildRenderer();
    this.dirty = true;
    this.paint();
  }

  private computeBoardRect(): void {
    const W = this.ctx.size.width;
    const H = this.ctx.size.height;
    const compact = H < 560;
    this.hudRoot.classList.toggle('jr-compact', compact);

    const topRect = this.topbar.getBoundingClientRect();
    const bottomRect = this.bottombar.getBoundingClientRect();
    const bubbleRect = this.bubble.getBoundingClientRect();
    const pad = 6;

    let left = 8;
    let right = W - 8;
    let top = topRect.bottom + pad;
    let bottom = H - pad - 6;
    if (compact) {
      // 横屏矮屏：工具栏竖排在右侧，棋盘用左侧剩余空间；提示改在顶栏单行显示
      right = Math.min(right, bottomRect.left - pad);
    } else {
      bottom = Math.min(bottom, (bubbleRect.height > 0 ? bubbleRect.top : bottomRect.top) - pad);
    }
    const availW = Math.max(80, right - left);
    const availH = Math.max(80, bottom - top);

    // 棋盘按关卡的“列 × 行”取比例：格子尽量接近正方形，避免矮关卡拉成细长条。
    // 与 BoardRenderer.computeLayout 的留白公式对齐：padX = max(20, 0.065W)、padY = max(18, 0.05H)。
    const rows = this.prepared ? this.prepared.rows : 4;
    const cols = this.prepared ? this.prepared.cols : 4;
    const boxW = (cell: number): number => Math.max(cols * cell + 40, (cols * cell) / 0.87);
    const boxH = (cell: number): number => Math.max(rows * cell + 36, (rows * cell) / 0.9);
    const MAX_CELL = 104;
    let cell = 16;
    for (let cand = MAX_CELL; cand >= 16; cand -= 1) {
      if (boxW(cand) <= availW && boxH(cand) <= availH) {
        cell = cand;
        break;
      }
    }
    const bw = Math.round(Math.min(availW, boxW(cell)));
    const bh = Math.round(Math.min(availH, boxH(cell)));
    this.boardRect = {
      x: Math.round(left + (availW - bw) / 2),
      y: Math.round(top + (availH - bh) / 2),
      w: bw,
      h: bh,
    };
  }

  private rebuildRenderer(): void {
    this.renderer?.dispose();
    if (!this.prepared || this.boardRect.w < 40 || this.boardRect.h < 40) {
      this.renderer = null;
      return;
    }
    this.renderer = new BoardRenderer(this.stageCtx, this.boardRect.w, this.boardRect.h, this.prepared, this.dpr);
  }

  /* ============================ 绘制 ============================ */

  private paint(): void {
    const ctx = this.stageCtx;
    const W = this.ctx.size.width;
    const H = this.ctx.size.height;
    if (W < 50 || H < 50) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!this.renderer || !this.state) return;

    const now = this.clockMs;
    const deaths: DeathView[] = this.deathAnims.map((d) => ({ i: d.i, t: clamp((now - d.start) / d.dur, 0, 1) }));
    let rotate: RotateView | null = null;
    let preview: PreviewView | null = null;
    if (this.drag && this.drag.index >= 0 && this.viewAlive[this.drag.index]) {
      // 拖动中：玉环角度实时跟随手指，松手直接定格；缺口正对着“松手就能转开”的
      // 锁扣 / 玉簪时先把它高亮出来（预览由 processDragFrame 缓存，paint 不重复计算）
      const quarter = Math.PI / 2;
      preview = this.drag.preview ?? null;
      rotate = {
        i: this.drag.index,
        from: this.viewGaps[this.drag.index],
        to: this.viewGaps[this.drag.index] + this.drag.accum / quarter,
        t: 1,
        held: true,
      };
    }
    let hint: { i: number; progress: number; dir: 1 | -1 } | null = null;
    if (this.hint) {
      hint = { i: this.hint.i, progress: ((now - this.hint.start) % 1600) / 1600, dir: this.hint.dir };
    }
    let targets: TargetsView | null = null;
    if (this.eliminating) targets = { active: true, progress: (now % 1500) / 1500 };
    const particles: ParticleView[] = this.particles.map((p) => ({
      x: p.x,
      y: p.y,
      r: p.r,
      color: p.color,
      shape: p.shape,
      rot: p.rot,
      alpha: p.alpha,
      t: clamp((now - p.born) / p.life, 0, 1),
    }));

    const prepared = this.prepared;
    if (!prepared) return;
    const renderer = this.renderer;
    const pinOffsets = prepared.rings.map((ring, i) => {
      const s = (this.pinSlide[i] ?? 0) * renderer.layout.R;
      if (Math.abs(s) < 1e-6) return null;
      const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
      return { dx: Math.cos(ang) * s, dy: Math.sin(ang) * s };
    });
    const looseRots = (prepared.looseRods || []).map((_, k) => this.looseRodRot(k));
    const pinFades: Array<{ i: number; t: number; dx: number; dy: number }> = [];
    const looseFades: Array<{ k: number; t: number; rot: number; dx?: number; dy?: number }> = [];
    for (const f of this.rodFades) {
      const t = clamp((now - f.start) / f.dur, 0, 1);
      if (f.kind === 'pin') pinFades.push({ i: f.index, t, dx: f.dx, dy: f.dy });
      else looseFades.push({ k: f.index, t, rot: f.rot ?? 0, dx: f.dx, dy: f.dy });
    }
    const frame: DrawFrame = {
      gaps: this.viewGaps,
      alive: this.viewAlive,
      rotate,
      deaths,
      hint,
      targets,
      particles,
      released: this.viewReleased,
      pinReleased: this.viewPinReleased,
      pinRemoved: this.removedPins,
      looseRemoved: this.removedLoose,
      pinOffsets,
      looseRots,
      pinDrag:
        this.rodDrag && this.rodDrag.kind === 'pin'
          ? { i: this.rodDrag.index, dx: this.rodDrag.dx, dy: this.rodDrag.dy }
          : null,
      looseDrag:
        this.rodDrag && this.rodDrag.kind === 'loose'
          ? { i: this.rodDrag.index, rot: this.rodDrag.rot }
          : null,
      pinFades,
      looseFades,
      preview,
      now,
      texts: this.floatTexts.map((t) => {
        const c = this.renderer ? this.renderer.layout.centers[t.i] : { x: 0, y: 0 };
        return { x: c.x, y: c.y, text: t.text, t: clamp((now - t.start) / FLOAT_MS, 0, 1) };
      }),
    };
    ctx.save();
    ctx.translate(this.boardRect.x, this.boardRect.y);
    this.renderer.draw(frame);
    ctx.restore();
  }

  /**
   * 通道/轴关卡：按画面缺口角找当前环最近的可对准目标（未松开的通道锁或尚未松开的玉簪）。
   * 目标角按盘面实际绘制方向：通道+轴 / 双通道锁取到另一环环心的连线方向，单通道锁取 edge.dir 方向，
   * 玉簪取 pin 方向加 pinTilt；返回与画面缺口中心夹角最小的候选（diffDeg 不超过 maxDiffDeg）。
   * A2 顺序：本环仍有未松的双通道锁端时，通道+轴的通道侧先不作为候选（要先双通道、后通道+轴）。
   */
  private channelAimCandidate(
    index: number,
    visualGap: number,
    maxDiffDeg: number,
  ): { kind: 'edge' | 'pin'; k: number; dir: number; diffDeg: number; signedDeg: number } | null {
    if (!this.prepared || !this.state || !this.renderer) return null;
    if (this.prepared.lockMode !== 'channelAxis') return null;
    const ring = this.prepared.rings[index];
    const center = this.renderer.layout.centers[index];
    if (!ring || !center) return null;
    const centers = this.renderer.layout.centers;
    const gapOffsetRad = ((ring.gapOffset ?? 0) * Math.PI) / 180;
    let gapAng = -Math.PI / 2 + visualGap * (Math.PI / 2) + gapOffsetRad;
    if (ring.shape === 'g') {
      // G 形环的缺口弧由 gTerm.angle（含 pinTilt-gapOffset）起画到 gapAngle+2π-26°，实际缺口中心偏移 (pinTilt-gapOffset)/2-13°
      gapAng += (((ring.pinTilt ?? 0) - (ring.gapOffset ?? 0)) * Math.PI) / 180 / 2 - (13 * Math.PI) / 180;
    }
    // 带符号夹角：归一到 (-180,180]，正值表示缺口中心相对目标方向偏屏幕顺时针一侧。
    // 实时结算除用 |signedDeg| 判断 ±8° 对准外，还用它反推目标画面角做快速拖拽的跨窗兜底。
    const signedDeg = (targetAng: number): number => {
      let da = gapAng - targetAng;
      while (da <= -Math.PI) da += Math.PI * 2;
      while (da > Math.PI) da -= Math.PI * 2;
      return (da * 180) / Math.PI;
    };
    let best: { kind: 'edge' | 'pin'; k: number; dir: number; diffDeg: number; signedDeg: number } | null = null;
    const consider = (kind: 'edge' | 'pin', k: number, dir: number, targetAng: number): void => {
      const signed = signedDeg(targetAng);
      const d = Math.abs(signed);
      if (d > maxDiffDeg) return;
      if (!best || d < best.diffDeg) best = { kind, k, dir, diffDeg: d, signedDeg: signed };
    };
    const list = this.prepared.adj[index];
    for (let k = 0; k < list.length; k += 1) {
      const edge = list[k];
      if (!edge.isChannel || this.state.released[index][k]) continue;
      // A2 顺序：本环还有未松的双通道锁端时，「通道+轴」通道侧还不能对准 / 吸附（下锁须等上锁先松），
      // 不作为瞄准候选，避免拖过南向时错误高亮、吸附或实时解锁。单通道锁、双通道锁、玉簪不受影响。
      if (edge.kind === 'channelAxis' && channelAxisBlockedByDoubleChannel(this.prepared, this.state, index)) {
        continue;
      }
      if (edge.kind === 'channel' || edge.j < 0) {
        consider('edge', k, edge.dir, -Math.PI / 2 + (edge.dir * Math.PI) / 2);
        continue;
      }
      if (edge.j < 0 || !centers[edge.j]) continue;
      const other = centers[edge.j];
      consider('edge', k, edge.dir, Math.atan2(other.y - center.y, other.x - center.x));
    }
    if (ring.pin >= 0 && !this.state.pinReleased[index]) {
      const tilt = ((ring.pinTilt ?? 0) * Math.PI) / 180;
      consider('pin', -1, ring.pin, -Math.PI / 2 + (ring.pin * Math.PI) / 2 + tilt);
    }
    return best;
  }

  /**
   * R69：本环是否只剩一处「仍生效的未松目标」（单锁 / 最后一把活锁环）。
   * 仍生效 = 未松的通道锁端且（j<0 单通道锁，或轴侧环仍存活），再加上未松的玉簪各算一处。
   * 只有 ≤1 处且当前预览候选正是它时才走「对准即实时结算」快速路径：此时没有中间锁会被扫过误松；
   * 多锁环 / 带未松玉簪环（≥2 处）仍走 R61 的 120ms 停顿，R68 gating 也保持不变。
   */
  private isSingleRemainingTarget(index: number, preview: PreviewView): boolean {
    if (!this.prepared || !this.state) return false;
    const ring = this.prepared.rings[index];
    if (!ring) return false;
    const list = this.prepared.adj[index];
    const released = this.state.released[index] || [];
    let targets = 0;
    let matched = false;
    for (let k = 0; k < list.length; k += 1) {
      const edge = list[k];
      if (!edge.isChannel || released[k]) continue;
      // 轴侧环已消失的锁端不再夹住本环，不算生效目标（#20 的 19-20 在 #19 死后不再计数）
      if (edge.j >= 0 && !this.state.alive[edge.j]) continue;
      targets += 1;
      if (preview.k === k) matched = true;
    }
    if (ring.pin >= 0 && !this.state.pinReleased[index]) {
      targets += 1;
      if (preview.k === -1) matched = true;
    }
    return targets <= 1 && matched;
  }

  /**
   * R71：双通道锁（channelAxisChannel）本端是否已达到「对准即松开本端」的引擎条件。
   * 与 engine.ts unlockAtGap 的 CAC 规则一致：对端仍存活且当前缺口也正好对准锁方向（otherAligned），
   * 或对端已失效 / 不可参与对准（!partnerCanAlign，如死环 / 闭合环 / 主环 / 无效缺口）时可单侧 latch。
   * 仅检查锁端本身未松开且为通道端；本环其它锁端是否松开由调用方 / engine 的 othersClear 规则处理。
   */
  private isChannelCacReadyEnd(index: number, k: number): boolean {
    if (!this.prepared || !this.state) return false;
    const edge = this.prepared.adj[index]?.[k];
    if (!edge || edge.kind !== 'channelAxisChannel' || !edge.isChannel || this.state.released[index]?.[k]) return false;
    const j = edge.j;
    if (j < 0 || j >= this.prepared.adj.length) return false;
    const back = this.prepared.adj[j].findIndex((e) => e.j === index);
    if (back < 0) return false;
    const otherEdge = this.prepared.adj[j][back];
    const otherAligned = this.state.alive[j] && this.state.gaps[j] === otherEdge.dir;
    const partnerCanAlign =
      this.state.alive[j] &&
      otherEdge.kind === 'channelAxisChannel' &&
      this.prepared.rings[j].type === RING_JADE &&
      this.prepared.rings[j].gap >= 0;
    return otherAligned || !partnerCanAlign;
  }

  /**
   * R70：快速甩动经过判定用的唯一目标查找。
   * 仅当本环为「只剩一处仍生效未松目标」（isSingleRemainingTarget）或当前候选是已满足单侧/同时对准
   * 释放条件的双通道锁端（isChannelCacReadyEnd，R71），且目标未被 A2 / CAC 单侧 /
   * ring blocked 拦下时返回目标方向与当前偏差；多目标环返回 null（保持 R61 扫过保护与 120ms 停顿）。
   */
  private channelFastAimTarget(
    index: number,
    visualGap: number,
  ): { targetDir: number; k: number; signedDeg: number } | null {
    if (!this.prepared || !this.state || !this.renderer) return null;
    if (this.prepared.lockMode !== 'channelAxis') return null;
    const ring = this.prepared.rings[index];
    if (!ring || isRingBlocked(this.prepared, this.state, index)) return null;
    const cand = this.channelAimCandidate(index, visualGap, 180);
    if (!cand) return null;
    const singleTarget = this.isSingleRemainingTarget(index, { i: index, k: cand.k });
    const cacReady = cand.kind === 'edge' && this.isChannelCacReadyEnd(index, cand.k);
    if (!singleTarget && !cacReady) return null;
    if (cand.kind === 'edge') {
      const edge = this.prepared.adj[index][cand.k];
      if (edge.kind === 'channelAxisChannel') {
        const j = edge.j;
        const back = j >= 0 ? this.prepared.adj[j].findIndex((e) => e.j === index) : -1;
        const otherAligned =
          j >= 0 && back >= 0 && this.state.alive[j] && this.state.gaps[j] === this.prepared.adj[j][back].dir;
        const partnerCanAlign =
          j >= 0 &&
          back >= 0 &&
          this.state.alive[j] &&
          this.prepared.adj[j][back].kind === 'channelAxisChannel' &&
          this.prepared.rings[j].type === RING_JADE &&
          this.prepared.rings[j].gap >= 0;
        if (!otherAligned && partnerCanAlign) {
          if (ring.pin >= 0 && !this.state.pinReleased[index]) return null;
          const list = this.prepared.adj[index];
          for (let t = 0; t < list.length; t += 1) {
            if (t !== cand.k && !this.state.released[index][t]) return null;
          }
        }
      }
    }
    return { targetDir: cand.dir, k: cand.k, signedDeg: cand.signedDeg };
  }

  /**
   * 通道/轴关卡松手时：画面缺口已对准某个锁扣 / 玉簪（容差 CHANNEL_ALIGN_DEG 内），
   * 但当前浮点画面角四舍五入后的整数方向不是该目标方向（锁射线靠近 45° 取整边界）时，
   * 把画面角轻推到目标整数方向的取整边界内侧（保持 state.gaps = round(viewGaps) 不变式），
   * 让 turn()/unlockAtGap 正常结算；画面朝锁扣方向最多轻移约 14°，多数情况仅 0.8°–7°。
   */
  private snapChannelAlignment(index: number, visualGap: number, baseGap: number): number {
    const cand = this.channelAimCandidate(index, visualGap, CHANNEL_ALIGN_DEG);
    if (!cand) return visualGap;
    const rounded = ((Math.round(visualGap) % 4) + 4) % 4;
    if (rounded === cand.dir) return visualGap;
    const targetInt = cand.dir + 4 * Math.round((visualGap - cand.dir) / 4);
    let adjusted: number;
    if (visualGap < targetInt - 0.5) adjusted = targetInt - 0.5;
    else if (visualGap >= targetInt + 0.5) adjusted = targetInt + 0.5 - 1e-4;
    else return visualGap;
    if ((((Math.round(adjusted) % 4) + 4) % 4) !== cand.dir) return visualGap;
    if (Math.abs(Math.round(adjusted) - baseGap) > 3) return visualGap;
    return adjusted;
  }

  /**
   * 拖动预览：按松手时会吸附到的方向看，缺口是否正对着这枚玉环“最后一处未松开的锁扣”或尚未松开的玉簪
   * （离对准不超过 PREVIEW_DEG 才算），是的话返回它，让画面先高亮；被两处以上锁扣夹住的玉环怎么转都不松，不预览。
   * 通道/轴关卡改按锁扣/玉簪的实际绘制方向与松手容差判断，与松手结算保持一致。
   */
  private dragPreview(d: DragState): PreviewView | null {
    if (!this.prepared || !this.state || !this.level) return null;
    const i = d.index;
    const ring = this.prepared.rings[i];
    if (isRingBlocked(this.prepared, this.state, i)) return null;
    const quarter = Math.PI / 2;
    const unwrapped = this.viewGaps[i] + d.accum / quarter;
    if (this.prepared.lockMode === 'channelAxis') {
      const cand = this.channelAimCandidate(i, unwrapped, PREVIEW_DEG);
      if (!cand) return null;
      const rounded = ((Math.round(unwrapped) % 4) + 4) % 4;
      if (cand.diffDeg > CHANNEL_ALIGN_DEG && rounded !== cand.dir) return null;
      if (cand.kind === 'pin') return { i, k: -1 };
      const edge = this.prepared.adj[i][cand.k];
      if (edge.kind === 'channelAxisChannel') {
        const j = edge.j;
        const back = j >= 0 ? this.prepared.adj[j].findIndex((e) => e.j === i) : -1;
        const otherAligned =
          j >= 0 && back >= 0 && this.state.alive[j] && this.state.gaps[j] === this.prepared.adj[j][back].dir;
        // 与 engine.ts unlockAtGap 的 CAC 单侧规则同步：另一端存活且是开口普通环（partnerCanAlign）
        // 时，单侧对准须等本环其余锁端/玉簪全松开才 latch；另一端已死亡/闭合/主环/无效时
        // !partnerCanAlign，本端对准即 latch（不受本环其它锁/玉簪限制），预览须放行。
        const partnerCanAlign =
          j >= 0 &&
          back >= 0 &&
          this.state.alive[j] &&
          this.prepared.adj[j][back].kind === 'channelAxisChannel' &&
          this.prepared.rings[j].type === RING_JADE &&
          this.prepared.rings[j].gap >= 0;
        if (!otherAligned && partnerCanAlign) {
          // 仅本端对准、另一端仍可参与双端对准：本环还剩别的锁端或玉簪未松开时单侧对准不改变锁状态，
          // 不提前预览（保持锁外观不变）；与 engine 的 othersClear 条件一致。
          if (ring.pin >= 0 && !this.state.pinReleased[i]) return null;
          const list = this.prepared.adj[i];
          for (let t = 0; t < list.length; t += 1) {
            if (t !== cand.k && !this.state.released[i][t]) return null;
          }
        }
        // otherAligned（两端同时对准）或 !partnerCanAlign（单侧 latch）都直接返回预览。
      }
      return { i, k: cand.k };
    }
    const nearest = Math.round(unwrapped);
    if (Math.abs(unwrapped - nearest) * 90 > PREVIEW_DEG) return null;
    const dir = ((nearest % 4) + 4) % 4;
    if (ring.pin >= 0 && !this.state.pinReleased[i] && ring.pin === dir) return { i, k: -1 };
    if (openClipCount(this.prepared, this.state, i) !== 1) return null;
    const k = this.state.released[i].findIndex((open) => !open);
    if (k < 0 || this.prepared.adj[i][k].dir !== dir) return null;
    return { i, k };
  }

  /* ============================ 音效与提示 ============================ */

  private playSound(name: SoundName): void {
    if (!this.progress.sound) return;
    this.sfx.setEnabled(true);
    this.sfx.play(name);
  }

  private toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 1900);
  }

  /* ============================ 文案 ============================ */

  private remainingBubble(n: number): TipSeg[] {
    return [{ text: '再解开' }, { text: `${n} 环`, accent: true }, { text: '就可以过关啦！' }];
  }

  private hintBubble(taps: number, dir: 1 | -1): TipSeg[] {
    return [
      { text: '看，' },
      { text: '金色光圈', accent: true },
      { text: '里的玉环再' },
      { text: `${dir > 0 ? '顺' : '逆'}时针转 ${taps} 下`, accent: true },
      { text: '，转开缺口就能解扣！' },
    ];
  }

  private solvedBubble(): TipSeg[] {
    return [{ text: '太棒了，' }, { text: '全部玉环', accent: true }, { text: '都解开啦！' }];
  }

  private updateBubble(segments: TipSeg[]): void {
    const key = segments.map((s) => `${s.accent ? '*' : ''}${s.text}`).join('|');
    if (key === this.lastBubbleKey) return;
    this.lastBubbleKey = key;
    this.bubbleLine.textContent = '';
    for (const seg of segments) {
      const span = el('span', seg.accent ? 'jr-bubble-seg accent' : 'jr-bubble-seg', seg.text);
      this.bubbleLine.append(span);
    }
    this.tipInline.textContent = segments.map((s) => s.text).join('');
  }

  /* ============================ 关卡装载 ============================ */

  /**
   * 装载关卡。restore 为真时（从开始画面进入）尝试恢复本机关卡上次未通关的盘面；
   * 换关、重玩本关、再来一局都走新开局并清掉旧盘面存档。
   */
  private loadLevel(levelId: number, restore = false): void {
    const id = clamp(Math.round(levelId), 1, PACK.levels.length);
    const def = PACK.levels[id - 1];
    if (!def) return;
    const prepared = prepare(def);
    const saved = restore ? this.loadSession(prepared, id) : null;
    let migratedPins = false;
    if (saved) {
      // 旧版本存档迁移：R30/R32 中被其它环挡停而留在原地的杆件若已滑出足够远，恢复时按已消除处理，
      // 避免刷新后仍悬空。阈值口径（R60，单位均为 R）：max(1.84, 该侧归一化拉出间隙 + 0.02)。
      //   直杆 / 其它：rodPullGapUnits=1.1，取 1.84 下限不变（高于 22px 下限与 1.1R），
      //                R54 既有 #14 旧档 pinSlide=-2.33R 仍迁移为已移除；
      //   弯杆（l / lLong）：按 slide 符号取正向 fx-x0 或反向 len-fx 的银箍几何间隙（见 rodPullGapUnits，
      //                     如 #27 正向 2.97R、反向 1.53R），新规则下合法的部分拉出（2.5R < 2.97R）
      //                     不会被误删；反向侧仍被 1.84 下限兜住，不删合法短距离残留。
      // viewGaps 回写时机不变（仍在 saveSession 时一并写回）。
      for (let i = 0; i < prepared.rings.length; i += 1) {
        const ring = prepared.rings[i];
        if (prepared.lockMode !== 'channelAxis' || ring.pin < 0 || saved.removedPins[i]) continue;
        const slide = saved.pinSlide[i];
        const sign = slide > 0 ? 1 : slide < 0 ? -1 : 0;
        const threshold = Math.max(1.84, this.rodPullGapUnits(ring, sign === 0 ? 1 : sign) + 0.02);
        if (Math.abs(slide) < threshold) continue;
        saved.removedPins[i] = true;
        saved.pinSlide[i] = 0;
        if (!saved.state.pinReleased[i]) saved.state.pinReleased[i] = true;
        migratedPins = true;
      }
      if (migratedPins) resolve(prepared, saved.state);
    }
    const resumed =
      !!saved &&
      (saved.state.moves > 0 ||
        saved.state.boosterUsed > 0 ||
        saved.removedPins.some(Boolean) ||
        saved.removedLoose.some(Boolean) ||
        saved.pinSlide.some((v) => Math.abs(v) > 1e-6) ||
        saved.looseSlide.some((v) => Math.abs(v) > 1e-6));
    const state = resumed && saved ? saved.state : createState(prepared);
    // 新开局 / 损坏或过期的存档：直接清掉，免得下次刷新再读一遍
    if (!resumed) this.clearSession();

    this.gen += 1;
    this.level = def;
    this.prepared = prepared;
    this.state = state;
    this.removedPins =
      resumed && saved ? saved.removedPins.slice() : new Array<boolean>(prepared.rings.length).fill(false);
    this.removedLoose =
      resumed && saved
        ? saved.removedLoose.slice()
        : new Array<boolean>((prepared.looseRods || []).length).fill(false);
    this.pinSlide =
      resumed && saved ? saved.pinSlide.slice() : new Array<number>(prepared.rings.length).fill(0);
    this.looseSlide =
      resumed && saved
        ? saved.looseSlide.slice()
        : new Array<number>((prepared.looseRods || []).length).fill(0);
    this.history = [];
    this.particles = [];
    this.floatTexts = [];
    this.deathAnims = [];
    this.rodFades = [];
    this.drag = null;
    this.rodDrag = null;
    this.ringRotBars = [];
    this.ringRotLocks = [];
    this.ringRotBase = 0;
    this.ringStaticLocks = [];
    this.ringMovingLocks = [];
    this.ringAttachedLockClear0 = Infinity;
    this.ringRotLockBlocked = false;
    this.ringRotIndex = -1;
    this.ctx.canvas.style.cursor = '';
    this.cascadeWaves = null;
    this.cascadeIdx = 0;
    this.hint = null;
    this.eliminating = false;
    this.busy = false;
    this.blockedTipCount = 0;
    this.blockedTipPending = false;
    this.winAt = -1;
    this.win = null;
    this.winHtml = '';
    this.modal = '';
    this.par = parMoves(prepared);
    this.viewAlive = state.alive.slice();
    this.viewGaps = resumed && saved?.viewGaps ? saved.viewGaps.slice() : state.gaps.slice();
    this.syncReleasedView();
    // 旧档归一（pinSlide 迁移 / A2 归一等）后立刻回写，避免每次刷新重复迁移（state / viewGaps / released 视图均已就绪）
    if (migratedPins || (resumed && saved?.normalized)) this.saveSession();

    this.progress.currentLevel = id;
    this.saveProgress();
    this.resetFpsSampling();
    if (this.progress.showFps !== false) this.fpsEl.textContent = '-- FPS';

    // 换关 / 重开时收起上一关残留的轻提示
    window.clearTimeout(this.toastTimer);
    this.toastEl.classList.remove('show');
    this.updateBubble(this.remainingBubble(aliveCount(prepared, state)));
    this.lastHudKey = '';
    this.syncHud();
    this.syncPanels();
    this.computeBoardRect();
    this.rebuildRenderer();
    if (resumed) {
      this.toast('已恢复上次的进度');
    } else {
      // 开局就已经所有锁扣都解开、玉簪也松开的玉环（正常关卡不会有）立即脱落
      const opening = resolve(prepared, this.state);
      if (opening.length) {
        this.busy = true;
        this.beginCascade(this.clockMs, opening);
      }
    }
    this.dirty = true;
    this.paint();
  }

  /** 换关或重开时递增，用来让旧的延迟回调失效 */
  private gen = 0;

  private remaining(): number {
    if (!this.prepared || !this.state) return 0;
    return aliveCount(this.prepared, this.state);
  }

  /** 把逻辑状态里的“锁扣这一端是否已松开 / 玉簪是否已松开”同步到画面用的视图 */
  private syncReleasedView(): void {
    if (!this.state) return;
    this.viewReleased = this.state.released.map((row) => row.slice());
    this.viewPinReleased = this.state.pinReleased.slice();
  }

  private syncViewFromState(): void {
    if (!this.state) return;
    this.viewAlive = this.state.alive.slice();
    this.syncReleasedView();
  }

  /* ============================ 动画与消除链 ============================ */

  private beginCascade(now: number, waves: Wave[]): void {
    if (!waves || !waves.length) {
      this.afterCascade();
      return;
    }
    this.cascadeWaves = waves;
    this.cascadeIdx = 0;
    this.cascadeStart = now;
    this.dirty = true;
  }

  private spawnWave(wave: Wave, now: number): void {
    const ids = wave.rings.filter((i) => this.viewAlive[i]);
    if (!ids.length) return;
    for (const i of ids) {
      this.viewAlive[i] = false;
      const ring = this.prepared!.rings[i];
      const isMain = ring.type === RING_MAIN;
      this.deathAnims.push({ i, start: now, dur: isMain ? 560 : 430 });
      // R59：环脱落改为原地平滑渐隐，不再喷菱形 / 圆点粒子造成「爆开」观感（杆件粒子另有来源，不受影响）
    }
    // 同一次操作里连锁脱落到第 2 波以后：在波次里第一枚玉环的位置飘字（主环结算那一波不飘）
    const chain = this.cascadeIdx + 1;
    if (wave.reason !== 'main' && chain >= 2) {
      this.floatTexts.push({
        i: ids[0],
        text: CHAIN_TEXTS[chain] || `出神入化 ×${chain}`,
        start: now,
      });
    }
    if (wave.reason === 'free') this.playSound('unlock');
    else if (wave.reason === 'hammer') this.playSound('hammer');
    else if (wave.reason === 'main') this.playSound('chime');
  }

  private afterCascade(): void {
    if (!this.prepared || !this.state || !this.level) return;
    const remaining = aliveCount(this.prepared, this.state);
    this.syncViewFromState();
    this.deathAnims = [];
    this.busy = false;
    this.dirty = true;
    if (isSolved(this.prepared, this.state)) {
      this.handleWin();
      return;
    }
    if (this.blockedTipPending) {
      this.blockedTipPending = false;
      if (this.blockedTipCount < 3) {
        this.blockedTipCount += 1;
        this.toast('这枚玉环被两处以上锁扣夹住，转不开——先解开旁边的玉环');
      }
    }
    // 提示光圈：标出的玉环已经脱落就收掉；还在就沿用，并把剩余点数与方向刷新成最新的
    let hintTaps = 0;
    let hintDir: 1 | -1 = 1;
    if (this.hint) {
      const stillHint = this.state.alive[this.hint.i];
      const next = stillHint ? this.feasibleHint() : null;
      if (next && next.index === this.hint.i) {
        this.hint.taps = next.taps;
        this.hint.dir = next.dir;
        hintTaps = next.taps;
        hintDir = next.dir;
      } else {
        this.hint = null;
      }
    }
    if (this.hint) this.updateBubble(this.hintBubble(hintTaps, hintDir));
    else this.updateBubble(this.remainingBubble(remaining));
    this.syncHud();
  }

  /* ============================ 输入 ============================ */

  private canvasPoint(event: PointerEvent): { x: number; y: number } {
    return {
      x: event.clientX - this.canvasLeft - this.boardRect.x,
      y: event.clientY - this.canvasTop - this.boardRect.y,
    };
  }

  /** 第 3 关：命中测试长条杆件 / T 钉 / 粉色游离弧杆（返回离指针最近的杆件） */
  private hitRod(x: number, y: number): { kind: 'pin' | 'loose'; index: number; dist: number } | null {
    if (!this.prepared || !this.state || !this.renderer || this.prepared.lockMode !== 'channelAxis') return null;
    const R = this.renderer.layout.R;
    const centers = this.renderer.layout.centers;
    const hitW = Math.max(14, R * 0.7);
    let bestKind: 'pin' | 'loose' | null = null;
    let bestIndex = -1;
    let bestDist = Infinity;
    const distSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
      const vx = bx - ax;
      const vy = by - ay;
      const len2 = vx * vx + vy * vy;
      if (len2 <= 1e-6) return Math.hypot(px - ax, py - ay);
      const t = clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1);
      return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
    };
    for (let i = 0; i < this.prepared.rings.length; i += 1) {
      const ring = this.prepared.rings[i];
      if (ring.pin < 0 || this.removedPins[i] || (!this.state.alive[i] && this.prepared.lockMode !== 'channelAxis')) continue;
      const c = centers[i];
      const dx = x - c.x;
      const dy = y - c.y;
      const style = ring.pinStyle || 'l';
      const theta = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const slide = this.pinSlidePx(i);
      const oy = (ring.pinOffset ?? 0) * R;
      const lx = dx * cos + dy * sin - slide;
      const ly = -dx * sin + dy * cos - oy;
      const x0 = (ring.pinInner ?? 0.72) * R;
      const len = (ring.pinLen ?? (style === 'lLong' ? 2.35 : 1.8)) * R;
      const bend = (ring.pinBend ?? (style === 'lLong' ? 0.95 : style === 'l' ? 0.72 : 0)) * R;
      let dist = distSeg(lx, ly, x0, 0, len, 0);
      if (bend > 0) dist = Math.min(dist, distSeg(lx, ly, len, 0, len, bend));
      if (style === 't' || style === 'redT') {
        const head = R * (style === 't' ? 0.52 : 0.42);
        dist = Math.min(dist, distSeg(lx, ly, len, -head, len, head));
      }
      if (dist <= hitW && dist < bestDist) {
        bestDist = dist;
        bestKind = 'pin';
        bestIndex = i;
      }
    }
    const rods = this.prepared.looseRods || [];
    for (let k = 0; k < rods.length; k += 1) {
      if (this.removedLoose[k]) continue;
      const rod = rods[k];
      const padX = Math.max(14, this.boardRect.w * 0.05);
      const padY = Math.max(14, this.boardRect.h * 0.04);
      const cx = padX + rod.x * (this.boardRect.w - 2 * padX);
      const cy = padY + rod.y * (this.boardRect.h - 2 * padY);
      const rad = (rod.radius ?? 0.94) * R;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.abs(Math.hypot(dx, dy) - rad);
      if (dist > hitW) continue;
      const ang = (((Math.atan2(dy, dx) * 180) / Math.PI) + 360) % 360;
      const rot = this.looseRodRot(k);
      const rotDeg = (rot * 180) / Math.PI;
      const start = (rod.start ?? 200) + rotDeg;
      const end = (rod.end ?? 350) + rotDeg;
      const span = (((end - start) % 360) + 360) % 360;
      const rel = (((ang - start) % 360) + 360) % 360;
      if (rel <= span && dist < bestDist) {
        bestDist = dist;
        bestKind = 'loose';
        bestIndex = k;
      }
    }
    return bestKind !== null ? { kind: bestKind, index: bestIndex, dist: bestDist } : null;
  }

  /** 第 j 个环对滑动物体的阻挡半径（环外沿 + 杆半厚余量） */
  private rodBlockLimit(j: number): number {
    const R = this.renderer ? this.renderer.layout.R : 0;
    const ring = this.prepared ? this.prepared.rings[j] : null;
    const outer = ring && ring.shape === 'diamond' ? 1.40 : 1.17;
    return (outer + 0.17) * R;
  }

  /** 采样杆件中心线线段（含端点），步长与 prepareRodOwnArc 一致 */
  private rodSegSamples(
    segs: Array<{ ax: number; ay: number; bx: number; by: number }>,
  ): Array<{ x: number; y: number }> {
    if (segs.length === 0) return [];
    const R = this.renderer?.layout.R ?? 0;
    const step = Math.max(1, R * 0.04);
    const pts: Array<{ x: number; y: number }> = [];
    for (const s of segs) {
      const L = Math.hypot(s.bx - s.ax, s.by - s.ay);
      const n = Math.max(1, Math.ceil(L / step));
      for (let k = 0; k <= n; k += 1) {
        const t = k / n;
        pts.push({ x: s.ax + (s.bx - s.ax) * t, y: s.ay + (s.by - s.ay) * t });
      }
    }
    return pts;
  }

  /** 点 (px,py) 到第 j 枚环实体中心线几何（弧+缺口 / G 凸起 / 菱形框）的最近距离 */
  private ringSolidDist(px: number, py: number, j: number): number {
    if (!this.prepared || !this.renderer) return Infinity;
    const R = this.renderer.layout.R;
    const ring = this.prepared.rings[j];
    const c = this.renderer.layout.centers[j];
    if (!ring || !c) return Infinity;
    if (ring.shape === 'diamond') {
      const rad = R * 1.16;
      const verts: Array<{ x: number; y: number }> = [
        { x: c.x, y: c.y - rad },
        { x: c.x + rad, y: c.y },
        { x: c.x, y: c.y + rad },
        { x: c.x - rad, y: c.y },
      ];
      let best = Infinity;
      for (let k = 0; k < 4; k += 1) {
        const a = verts[k];
        const b = verts[(k + 1) % 4];
        const d = this.distPointSeg(px, py, a.x, a.y, b.x, b.y);
        if (d < best) best = d;
      }
      return best;
    }
    if (ring.type === RING_MAIN || ring.gap < 0) {
      return Math.abs(Math.hypot(px - c.x, py - c.y) - R);
    }
    const gap = this.ringGapBase(j);
    const halfGap = (26 * Math.PI) / 180;
    const isG = ring.shape === 'g';
    const gOff = isG ? (((ring.pinTilt ?? 0) - (ring.gapOffset ?? 0)) * Math.PI) / 180 : halfGap;
    let best = this.distToRingArc(px, py, c.x, c.y, R, gap, halfGap, gOff);
    if (isG) {
      // 与 ringCollisionReason 中 G 十字头几何一致
      const gAngle = gap + gOff;
      const gx = Math.cos(gAngle);
      const gy = Math.sin(gAngle);
      const pxT = -gy;
      const pyT = gx;
      const sA = { x: c.x + gx * R * 0.72, y: c.y + gy * R * 0.72 };
      const sB = { x: c.x + gx * R * 1.56, y: c.y + gy * R * 1.56 };
      const hubX = c.x + gx * R;
      const hubY = c.y + gy * R;
      const hA = { x: hubX - pxT * R * 0.31, y: hubY - pyT * R * 0.31 };
      const hB = { x: hubX + pxT * R * 0.31, y: hubY + pyT * R * 0.31 };
      best = Math.min(
        best,
        this.distPointSeg(px, py, sA.x, sA.y, sB.x, sB.y),
        this.distPointSeg(px, py, hA.x, hA.y, hB.x, hB.y),
      );
    }
    return best;
  }

  /** 在 slide 处是否与其它存活环碰撞（初始穿透容忍：只禁止加深穿透或越过） */
  private rodCollidesAt(rd: RodDragState, slide: number): 0 | 1 | 2 {
    if (!this.prepared || !this.state || !this.renderer) return 0;
    const R = this.renderer.layout.R;
    const centers = this.renderer.layout.centers;
    if (rd.kind === 'pin') {
      const ring = this.prepared.rings[rd.index];
      if (!ring || ring.pin < 0) return 0;
      const c = centers[rd.index];
      if (!rd.ownArcPts) this.prepareRodOwnArc(rd);
      if (rd.ownArcPts && this.state.alive[rd.index]) {
        const d0 = rd.ownArcD0 ?? Infinity;
        if (d0 <= 0.05 * R) {
          if (slide < -1e-4) return 1;
        } else {
          const limit = 0.17 * R + 0.17 * R;
          const eff = Math.min(limit, d0);
          const gap = this.ringGapBase(rd.index);
          const halfGap = (26 * Math.PI) / 180;
          for (const pt of rd.ownArcPts) {
            const px = c.x + pt.x + slide * rd.ux;
            const py = c.y + pt.y + slide * rd.uy;
            if (this.distToRingArc(px, py, c.x, c.y, R, gap, halfGap) < eff - 0.05) return 1;
          }
        }
      }
      // 其它存活环（按盘面实际几何：圆环弧+缺口 / G 凸起 / 菱形框）
      const pinLimit = 0.17 * R + 0.17 * R;
      const pinLimitHalf = 0.17 * R; // 杆半宽（与现有 pinLimit = 0.17R+0.17R 一致）
      const segsNow = this.pinWorldSegs(rd.index, slide);
      const segsStart = slide === rd.startSlide ? segsNow : this.pinWorldSegs(rd.index, rd.startSlide);
      const pinPtsNow = this.rodSegSamples(segsNow);
      // 懒计算起拖时各环最近距离（每根杆拖动期间只算一次）
      if (!rd.ringStartDist) {
        const startPts = slide === rd.startSlide ? pinPtsNow : this.rodSegSamples(segsStart);
        const arr = new Array<number>(this.prepared.rings.length).fill(Infinity);
        for (let j = 0; j < this.prepared.rings.length; j += 1) {
          if (j === rd.index || !this.state.alive[j]) continue;
          let best = Infinity;
          for (const pt of startPts) {
            const d = this.ringSolidDist(pt.x, pt.y, j);
            if (d < best) best = d;
          }
          arr[j] = best;
        }
        rd.ringStartDist = arr;
      }
      for (let j = 0; j < this.prepared.rings.length; j += 1) {
        if (j === rd.index || !this.state.alive[j]) continue;
        const rj = this.prepared.rings[j];
        const o = centers[j];
        const ringHalf = (rj.shape === 'diamond' ? 0.195 : 0.17) * R; // diamond 线宽 0.39R，其余 modern 0.34R
        const sumHalf = ringHalf + pinLimitHalf;
        const maxCenterline = (rj.shape === 'diamond' ? 1.16 : rj.shape === 'g' ? 1.56 : 1.0) * R;
        // 预筛：环中心到杆中心线的最小距离（若已大于 maxCenterline+sumHalf+0.1R 必不碰）
        let centerDist = Infinity;
        for (const a of segsNow) {
          const cd = this.distPointSeg(o.x, o.y, a.ax, a.ay, a.bx, a.by);
          if (cd < centerDist) centerDist = cd;
        }
        if (centerDist > maxCenterline + sumHalf + 0.1 * R) continue;
        let dNow = Infinity;
        for (const pt of pinPtsNow) {
          const d = this.ringSolidDist(pt.x, pt.y, j);
          if (d < dNow) dNow = d;
        }
        const d0 = rd.ringStartDist[j] ?? Infinity;
        if (dNow < Math.min(sumHalf, d0) - 0.05) return 2;
      }
      // 其它长杆件（主杆 / L 弯臂 / T 头，按各自当前滑动位置与 pinOffset）
      for (let j = 0; j < this.prepared.rings.length; j += 1) {
        if (j === rd.index) continue;
        const rj = this.prepared.rings[j];
        if (rj.pin < 0 || this.removedPins[j]) continue;
        if (!this.state.alive[j] && this.prepared.lockMode !== 'channelAxis') continue;
        const other = this.pinWorldSegs(j, this.pinSlidePx(j));
        let d = Infinity;
        for (const a of segsNow) {
          for (const b of other) {
            const v = this.segSegDist(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
            if (v < d) d = v;
          }
        }
        if (d >= pinLimit) continue;
        let d0 = Infinity;
        for (const a of segsStart) {
          for (const b of other) {
            const v = this.segSegDist(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
            if (v < d0) d0 = v;
          }
        }
        if (d < Math.min(pinLimit, d0) - 0.05) return 2;
      }
      // 粉色游离弧杆（当前旋转位置）
      const looseRods = this.prepared.looseRods || [];
      for (let k = 0; k < looseRods.length; k += 1) {
        if (this.removedLoose[k]) continue;
        const pts = this.looseArcPts(k);
        let d = Infinity;
        for (const pt of pts) {
          for (const a of segsNow) {
            const v = this.distPointSeg(pt.x, pt.y, a.ax, a.ay, a.bx, a.by);
            if (v < d) d = v;
          }
        }
        if (d >= pinLimit) continue;
        let d0 = Infinity;
        for (const pt of pts) {
          for (const a of segsStart) {
            const v = this.distPointSeg(pt.x, pt.y, a.ax, a.ay, a.bx, a.by);
            if (v < d0) d0 = v;
          }
        }
        if (d < Math.min(pinLimit, d0) - 0.05) return 2;
      }
      return 0;
    }
    const rod = (this.prepared.looseRods || [])[rd.index];
    if (!rod) return 0;
    const padX = Math.max(14, this.boardRect.w * 0.05);
    const padY = Math.max(14, this.boardRect.h * 0.04);
    const baseX = padX + rod.x * (this.boardRect.w - 2 * padX);
    const baseY = padY + rod.y * (this.boardRect.h - 2 * padY);
    const rad = (rod.radius ?? 0.94) * R;
    const a0 = ((rod.start ?? 200) * Math.PI) / 180;
    const a1 = ((rod.end ?? 350) * Math.PI) / 180;
    const ca = ((rod.cuffAngle ?? 289) * Math.PI) / 180;
    const margin = (6 * Math.PI) / 180;
    const lo = ca - a1 + margin;
    const hi = ca - a0 - margin;
    const rotOf = (s: number): number =>
      rad > 0 && lo <= hi ? clamp(s / rad, lo, hi) : rad > 0 ? s / rad : 0;
    const distPointArc = (px: number, py: number, rot: number): number => {
      const dx = px - baseX;
      const dy = py - baseY;
      const dist = Math.hypot(dx, dy);
      const ang = (((Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const start = a0 + rot;
      const span = a1 - a0;
      const rel = (((ang - start) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (rel <= span) return Math.abs(dist - rad);
      const e0x = baseX + rad * Math.cos(start);
      const e0y = baseY + rad * Math.sin(start);
      const e1x = baseX + rad * Math.cos(start + span);
      const e1y = baseY + rad * Math.sin(start + span);
      return Math.min(Math.hypot(px - e0x, py - e0y), Math.hypot(px - e1x, py - e1y));
    };
    for (let j = 0; j < this.prepared.rings.length; j += 1) {
      if (!this.state.alive[j]) continue;
      const c = centers[j];
      const d = distPointArc(c.x, c.y, rotOf(slide));
      const d0 = distPointArc(c.x, c.y, rotOf(rd.startSlide));
      const limit = this.rodBlockLimit(j);
      if (d < Math.min(limit, d0) - 0.05) return 2;
    }
    // 其它存活长杆件（按各自当前滑动位置与 pinOffset）
    const pinLimit = 0.17 * R + 0.17 * R;
    const sampleArc = (rt: number): Array<{ x: number; y: number }> => {
      const stepDeg = (5 * Math.PI) / 180;
      const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / stepDeg));
      const pts: Array<{ x: number; y: number }> = [];
      for (let k = 0; k <= n; k += 1) {
        const a = a0 + rt + ((a1 - a0) * k) / n;
        pts.push({ x: baseX + rad * Math.cos(a), y: baseY + rad * Math.sin(a) });
      }
      return pts;
    };
    const arcNow = sampleArc(rotOf(slide));
    const arcStart = sampleArc(rotOf(rd.startSlide));
    for (let j = 0; j < this.prepared.rings.length; j += 1) {
      const rj = this.prepared.rings[j];
      if (rj.pin < 0 || this.removedPins[j]) continue;
      if (!this.state.alive[j] && this.prepared.lockMode !== 'channelAxis') continue;
      const segs = this.pinWorldSegs(j, this.pinSlidePx(j));
      let d = Infinity;
      for (const pt of arcNow) {
        for (const s of segs) {
          const v = this.distPointSeg(pt.x, pt.y, s.ax, s.ay, s.bx, s.by);
          if (v < d) d = v;
        }
      }
      if (d >= pinLimit) continue;
      let d0 = Infinity;
      for (const pt of arcStart) {
        for (const s of segs) {
          const v = this.distPointSeg(pt.x, pt.y, s.ax, s.ay, s.bx, s.by);
          if (v < d0) d0 = v;
        }
      }
      if (d < Math.min(pinLimit, d0) - 0.05) return 2;
    }
    return 0;
  }

  /** pin i 的持久滑动位移（像素，沿 pin 轴向） */
  private pinSlidePx(i: number): number {
    return this.renderer ? (this.pinSlide[i] ?? 0) * this.renderer.layout.R : 0;
  }

  /** 粉弧 k 当前持久旋转角（弧度，已夹在弧段范围内） */
  private looseRodRot(k: number): number {
    if (!this.renderer) return 0;
    const R = this.renderer.layout.R;
    const rod = (this.prepared?.looseRods || [])[k];
    if (!rod) return 0;
    const rad = (rod.radius ?? 0.94) * R;
    const slide = (this.looseSlide[k] ?? 0) * R;
    const ca = ((rod.cuffAngle ?? 289) * Math.PI) / 180;
    const a0 = ((rod.start ?? 200) * Math.PI) / 180;
    const a1 = ((rod.end ?? 350) * Math.PI) / 180;
    const margin = (6 * Math.PI) / 180;
    const lo = ca - a1 + margin;
    const hi = ca - a0 - margin;
    const raw = rad > 0 ? slide / rad : 0;
    return rad > 0 && lo <= hi ? clamp(raw, lo, hi) : raw;
  }

  /** 第 3 关滑动自身 pin 前：采样自身 pin 中心线并记录初始到自身环弧的最小距离 */
  private prepareRodOwnArc(rd: RodDragState): void {
    if (rd.kind !== 'pin' || !this.prepared || !this.renderer) return;
    const ring = this.prepared.rings[rd.index];
    if (!ring || ring.pin < 0) return;
    const R = this.renderer.layout.R;
    const c = this.renderer.layout.centers[rd.index];
    const gap = this.ringGapBase(rd.index);
    const halfGap = (26 * Math.PI) / 180;
    const style = ring.pinStyle || 'l';
    const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const x0 = (ring.pinInner ?? 0.72) * R;
    const len = (ring.pinLen ?? (style === 'lLong' ? 2.35 : 1.8)) * R;
    const bent = style === 'l' || style === 'lLong';
    const bend = (ring.pinBend ?? (bent ? (style === 'lLong' ? 0.95 : 0.72) : 0)) * R;
    const head = style === 't' || style === 'redT' ? R * (style === 't' ? 0.50 : 0.42) : 0;
    const oy = (ring.pinOffset ?? 0) * R;
    const step = Math.max(1, R * 0.04);
    const pts: Array<{ x: number; y: number }> = [];
    const sampleSeg = (ax: number, ay: number, bx: number, by: number): void => {
      const L = Math.hypot(bx - ax, by - ay);
      const n = Math.max(1, Math.ceil(L / step));
      for (let s = 0; s <= n; s += 1) {
        const t = s / n;
        const lx = ax + (bx - ax) * t;
        const ly = ay + (by - ay) * t;
        pts.push({ x: lx * cos - (ly + oy) * sin, y: lx * sin + (ly + oy) * cos });
      }
    };
    sampleSeg(x0, 0, len, 0);
    if (bend > 0) sampleSeg(len, 0, len, bend);
    if (head > 0) sampleSeg(len, -head, len, head);
    let d0 = Infinity;
    const baseSlide = rd.startSlide;
    for (const pt of pts) {
      const d = this.distToRingArc(
        c.x + pt.x + baseSlide * rd.ux,
        c.y + pt.y + baseSlide * rd.uy,
        c.x,
        c.y,
        R,
        gap,
        halfGap,
      );
      if (d < d0) d0 = d;
    }
    rd.ownArcPts = pts;
    rd.ownArcD0 = d0;
  }

  private distPointSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    if (len2 <= 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  /** pin i 在给定沿轴位移（像素）下的世界坐标线段：主杆 / L 弯臂 / T 头 */
  private pinWorldSegs(
    i: number,
    slidePx: number,
  ): Array<{ ax: number; ay: number; bx: number; by: number }> {
    if (!this.prepared || !this.renderer) return [];
    const ring = this.prepared.rings[i];
    if (!ring || ring.pin < 0) return [];
    const R = this.renderer.layout.R;
    const c = this.renderer.layout.centers[i];
    const style = ring.pinStyle || 'l';
    const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const x0 = (ring.pinInner ?? 0.72) * R;
    const len = (ring.pinLen ?? (style === 'lLong' ? 2.35 : 1.8)) * R;
    const bent = style === 'l' || style === 'lLong';
    const bend = (ring.pinBend ?? (bent ? (style === 'lLong' ? 0.95 : 0.72) : 0)) * R;
    const head = style === 't' || style === 'redT' ? R * (style === 't' ? 0.5 : 0.42) : 0;
    const oy = (ring.pinOffset ?? 0) * R;
    const at = (lx: number, ly: number): { x: number; y: number } => {
      const lx2 = lx + slidePx;
      const ly2 = ly + oy;
      return { x: c.x + lx2 * cos - ly2 * sin, y: c.y + lx2 * sin + ly2 * cos };
    };
    const segs: Array<{ ax: number; ay: number; bx: number; by: number }> = [];
    const add = (ax: number, ay: number, bx: number, by: number): void => {
      const a = at(ax, ay);
      const b = at(bx, by);
      segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
    };
    add(x0, 0, len, 0);
    if (bend > 0) add(len, 0, len, bend);
    if (head > 0) add(len, -head, len, head);
    return segs;
  }

  /** 游离弧杆 k 当前旋转位置（含持久位移）下的世界采样点 */
  private looseArcPts(k: number): Array<{ x: number; y: number }> {
    if (!this.prepared || !this.renderer) return [];
    const rod = (this.prepared.looseRods || [])[k];
    if (!rod) return [];
    const R = this.renderer.layout.R;
    const padX = Math.max(14, this.boardRect.w * 0.05);
    const padY = Math.max(14, this.boardRect.h * 0.04);
    const baseX = padX + rod.x * (this.boardRect.w - 2 * padX);
    const baseY = padY + rod.y * (this.boardRect.h - 2 * padY);
    const rad = (rod.radius ?? 0.94) * R;
    const a0 = ((rod.start ?? 200) * Math.PI) / 180;
    const a1 = ((rod.end ?? 350) * Math.PI) / 180;
    const rot = this.looseRodRot(k);
    const stepDeg = (5 * Math.PI) / 180;
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / stepDeg));
    const pts: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= n; s += 1) {
      const a = a0 + rot + ((a1 - a0) * s) / n;
      pts.push({ x: baseX + rad * Math.cos(a), y: baseY + rad * Math.sin(a) });
    }
    return pts;
  }

  /** 两条线段之间的最短距离 */
  private segSegDist(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
  ): number {
    const cross = (ux: number, uy: number, vx: number, vy: number): number => ux * vy - uy * vx;
    const d1 = cross(dx - cx, dy - cy, ax - cx, ay - cy);
    const d2 = cross(dx - cx, dy - cy, bx - cx, by - cy);
    const d3 = cross(bx - ax, by - ay, cx - ax, cy - ay);
    const d4 = cross(bx - ax, by - ay, dx - ax, dy - ay);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
      return 0;
    }
    return Math.min(
      this.distPointSeg(ax, ay, cx, cy, dx, dy),
      this.distPointSeg(bx, by, cx, cy, dx, dy),
      this.distPointSeg(cx, cy, ax, ay, bx, by),
      this.distPointSeg(dx, dy, ax, ay, bx, by),
    );
  }

  private distToRingArc(
    px: number,
    py: number,
    cx: number,
    cy: number,
    R: number,
    gap: number,
    halfGap: number,
    posHalf = halfGap,
  ): number {
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    let da = Math.atan2(dy, dx) - gap;
    while (da <= -Math.PI) da += Math.PI * 2;
    while (da > Math.PI) da -= Math.PI * 2;
    if (posHalf === halfGap) {
      if (Math.abs(da) >= halfGap) return Math.abs(d - R);
    } else if (da < -halfGap || da > posHalf) {
      return Math.abs(d - R);
    }
    const e0x = cx + R * Math.cos(gap - halfGap);
    const e0y = cy + R * Math.sin(gap - halfGap);
    const e1x = cx + R * Math.cos(gap + posHalf);
    const e1y = cy + R * Math.sin(gap + posHalf);
    return Math.min(
      this.distPointSeg(px, py, e0x, e0y, e0x, e0y),
      this.distPointSeg(px, py, e1x, e1y, e1x, e1y),
    );
  }

  /** 第 3 关开始拖动玉环前：采样盘上的长条杆件 / T 钉 / 游离弧杆，供旋转碰撞检测 */
  private prepareRingRotBars(i: number): void {
    this.ringRotIndex = i;
    this.ringRotBars = [];
    this.ringRotLocks = [];
    this.ringRotBase = 0;
    this.ringStaticLocks = [];
    this.ringMovingLocks = [];
    this.ringAttachedLockClear0 = Infinity;
    this.ringRotLockBlocked = false;
    if (!this.prepared || !this.state || !this.renderer) return;
    const R = this.renderer.layout.R;
    const centers = this.renderer.layout.centers;
    const step = Math.max(2, R * 0.12);
    const halfGap = (26 * Math.PI) / 180;

    const sampleSeg = (
      pts: Array<{ x: number; y: number }>,
      ax: number,
      ay: number,
      bx: number,
      by: number,
    ): void => {
      const L = Math.hypot(bx - ax, by - ay);
      const n = Math.max(1, Math.ceil(L / step));
      for (let s = 0; s <= n; s += 1) {
        const t = s / n;
        pts.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
      }
    };

    for (let k = 0; k < this.prepared.rings.length; k += 1) {
      const ring = this.prepared.rings[k];
      if (ring.pin < 0 || this.removedPins[k]) continue;
      if (!this.state.alive[k] && this.prepared.lockMode !== 'channelAxis') continue;
      const style = ring.pinStyle || 'l';
      const isT = style === 't' || style === 'redT';
      const isOwn = k === i;
      if (isT && !isOwn) continue;
      const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const x0 = (ring.pinInner ?? 0.72) * R;
      const len = (ring.pinLen ?? (style === 'lLong' ? 2.35 : 1.8)) * R;
      const bent = style === 'l' || style === 'lLong';
      const bend = (ring.pinBend ?? (bent ? (style === 'lLong' ? 0.95 : 0.72) : 0)) * R;
      const head = style === 't' || style === 'redT' ? R * (style === 't' ? 0.5 : 0.42) : 0;
      const oy = (ring.pinOffset ?? 0) * R;
      const localPts: Array<{ x: number; y: number }> = [];
      sampleSeg(localPts, x0, 0, len, 0);
      if (bend > 0) sampleSeg(localPts, len, 0, len, bend);
      if (head > 0) sampleSeg(localPts, len, -head, len, head);
      const c = centers[k];
      const slide = this.pinSlidePx(k);
      const pts = localPts.map((pt) => {
        const py = pt.y + oy;
        return {
          x: c.x + pt.x * cos - py * sin + slide * cos,
          y: c.y + pt.x * sin + py * cos + slide * sin,
        };
      });
      let d0 = Infinity;
      for (const pt of pts) {
        const d = this.distToRingArc(pt.x, pt.y, centers[i].x, centers[i].y, R, this.ringGapBase(i), halfGap);
        if (d < d0) d0 = d;
      }
      const limit = 0.17 * R + 0.17 * R;
      let eff: number;
      if (!isOwn) eff = limit;                 // 其它杆件：只要接触/重叠就挡（如橙杆 #5 挡橙环 #7）
      else if (d0 <= 0.05 * R) eff = limit;    // 自己的杆穿过实心环身（d0≈0）：立即严格阻挡
      else eff = Math.min(limit, d0);          // 自己的杆在缺口内：容忍初始贴靠，但旋转加深穿透即挡
      this.ringRotBars.push({ pts, eff });
    }

    const rods = this.prepared.looseRods || [];
    const padX = Math.max(14, this.boardRect.w * 0.05);
    const padY = Math.max(14, this.boardRect.h * 0.04);
    const stepDeg = (5 * Math.PI) / 180;
    for (let k = 0; k < rods.length; k += 1) {
      if (this.removedLoose[k]) continue;
      const rod = rods[k];
      const baseX = padX + rod.x * (this.boardRect.w - 2 * padX);
      const baseY = padY + rod.y * (this.boardRect.h - 2 * padY);
      const rad = (rod.radius ?? 0.94) * R;
      const a0 = ((rod.start ?? 200) * Math.PI) / 180;
      const a1 = ((rod.end ?? 350) * Math.PI) / 180;
      const span = a1 - a0;
      const n = Math.max(1, Math.ceil(Math.abs(span) / stepDeg));
      const pts: Array<{ x: number; y: number }> = [];
      const rot = this.looseRodRot(k);
      for (let s = 0; s <= n; s += 1) {
        const a = a0 + rot + (span * s) / n;
        pts.push({ x: baseX + rad * Math.cos(a), y: baseY + rad * Math.sin(a) });
      }
      const limit = 0.17 * R + 0.17 * R;
      this.ringRotBars.push({ pts, eff: limit });
    }

    if (this.prepared.lockMode === 'channelAxis') {
      const adj = this.prepared.adj;
      const state = this.state;
      for (let a = 0; a < adj.length; a += 1) {
        for (let k = 0; k < adj[a].length; k += 1) {
          const edge = adj[a][k];
          if (edge.j < 0) {
            if (state.alive[a] && !state.released[a][k]) {
              const ang = -Math.PI / 2 + (edge.dir * Math.PI) / 2;
              const cx = centers[a].x + Math.cos(ang) * R;
              const cy = centers[a].y + Math.sin(ang) * R;
              this.ringRotLocks.push({
                a,
                b: -1,
                aRefX: cx,
                aRefY: cy,
                bRefX: cx,
                bRefY: cy,
                boxes: [{ x: cx, y: cy, o: ang, hr: 0.24 * R, ht: 0.31 * R }],
                segs: [],
                circles: [],
              });
            }
            continue;
          }
          if (edge.j <= a) continue;
          const b = edge.j;
          const kb = adj[b].findIndex((back) => back.j === a);
          if (kb < 0) continue;
          const A = centers[a];
          const B = centers[b];
          const dist = Math.hypot(B.x - A.x, B.y - A.y);
          if (dist < 1) continue;
          const angle = Math.atan2(B.y - A.y, B.x - A.x);
          const midX = (A.x + B.x) / 2;
          const midY = (A.y + B.y) / 2;
          const rim = Math.max(0.20 * R, dist / 2 - R);
          const ux = Math.cos(angle);
          const uy = Math.sin(angle);
          if (edge.kind === 'channelAxis') {
            const active =
              state.alive[a] && state.alive[b] && !state.released[a][k] && !state.released[b][kb];
            if (!active) continue;
            const chX = midX + (edge.isChannel ? -1 : 1) * rim * ux;
            const chY = midY + (edge.isChannel ? -1 : 1) * rim * uy;
            const axX = midX + (edge.isChannel ? 1 : -1) * rim * ux;
            const axY = midY + (edge.isChannel ? 1 : -1) * rim * uy;
            this.ringRotLocks.push({
              a,
              b,
              aRefX: edge.isChannel ? chX : axX,
              aRefY: edge.isChannel ? chY : axY,
              bRefX: edge.isChannel ? axX : chX,
              bRefY: edge.isChannel ? axY : chY,
              boxes: [{ x: chX, y: chY, o: angle, hr: 0.24 * R, ht: 0.31 * R }],
              segs: [{ ax: chX, ay: chY, bx: axX, by: axY, halfW: 0.065 * R }],
              circles: [{ x: axX, y: axY, r: 0.264 * R }],
            });
          } else if (edge.kind === 'channelAxisChannel') {
            const activeA = state.alive[a] && !state.released[a][k];
            const activeB = state.alive[b] && !state.released[b][kb];
            if (!activeA && !activeB) continue;
            const aChX = midX - rim * ux;
            const aChY = midY - rim * uy;
            const bChX = midX + rim * ux;
            const bChY = midY + rim * uy;
            const boxes: RingRotLock['boxes'] = [];
            if (activeA) boxes.push({ x: aChX, y: aChY, o: angle, hr: 0.24 * R, ht: 0.31 * R });
            if (activeB) boxes.push({ x: bChX, y: bChY, o: angle, hr: 0.24 * R, ht: 0.31 * R });
            this.ringRotLocks.push({
              a,
              b,
              aRefX: activeA ? aChX : midX,
              aRefY: activeA ? aChY : midY,
              bRefX: activeB ? bChX : midX,
              bRefY: activeB ? bChY : midY,
              boxes,
              segs: [],
              circles: [{ x: midX, y: midY, r: 0.264 * R }],
            });
          }
        }
      }
      // 随环旋转的残留锁 vs 盘上其它锁：预构建几何与初始最小间隙
      const baseGap = this.viewGaps[i] ?? this.prepared.rings[i].gap;
      const ctx = this.buildAttachedLockContext(i, baseGap);
      this.ringRotBase = ctx.baseRot;
      this.ringStaticLocks = ctx.staticLocks;
      this.ringMovingLocks = ctx.moving;
      this.ringAttachedLockClear0 = this.attachedLocksClearanceFrom(
        ctx.moving,
        ctx.staticLocks,
        ctx.baseRot,
        0,
        R,
      );
    }
  }

  /**
   * 构建环 i 旋转时的残留锁碰撞上下文（仅 prepared.lockMode === 'channelAxis' 有意义）：
   * - moving：轴侧为环 i 的 CA 锁（随 i 绕自身环心旋转）；
   * - staticLocks：盘上当前可见的其它锁（轴侧为他环的 CA 锁按他环当前视角旋转后的几何；CAC 固定几何）；
   * - baseRot：环 i 从 ring.gap 起的当前旋转角（baseGap 为环 i 的当前缺口格）。
   */
  private buildAttachedLockContext(i: number, baseGap: number): AttachedLockContext {
    const empty: AttachedLockContext = { moving: [], staticLocks: [], baseRot: 0 };
    if (
      !this.prepared ||
      !this.state ||
      !this.renderer ||
      this.prepared.lockMode !== 'channelAxis' ||
      !this.prepared.rings[i]
    ) {
      return empty;
    }
    const R = this.renderer.layout.R;
    const centers = this.renderer.layout.centers;
    const rings = this.prepared.rings;
    const state = this.state;
    const adj = this.prepared.adj;
    const baseRot = ((baseGap - rings[i].gap) * Math.PI) / 2;
    const moving: Array<{ ax: number; ay: number; cx: number; cy: number }> = [];
    const staticLocks: LockShape[] = [];
    for (let a = 0; a < adj.length; a += 1) {
      for (let k = 0; k < adj[a].length; k += 1) {
        const edge = adj[a][k];
        if (edge.j < 0) continue;
        if (edge.j <= a) continue;
        const b = edge.j;
        if (edge.kind === 'channelAxis') {
          const channelIsA = edge.isChannel;
          const cIdx = channelIsA ? a : b;
          const axisIdx = channelIsA ? b : a;
          if (!state.alive[axisIdx]) continue;
          if (axisIdx === i) {
            // 属于旋转环 i 的随动锁（axis 侧为 i）
            if (!state.alive[i] || !centers[i] || !centers[cIdx]) continue;
            moving.push({ ax: centers[i].x, ay: centers[i].y, cx: centers[cIdx].x, cy: centers[cIdx].y });
            continue;
          }
          if (!centers[axisIdx] || !centers[cIdx]) continue;
          const axisGap = this.viewGaps[axisIdx] ?? rings[axisIdx].gap;
          const rotAxis = ((axisGap - rings[axisIdx].gap) * Math.PI) / 2;
          const C = rotPointAround(
            centers[cIdx].x,
            centers[cIdx].y,
            centers[axisIdx].x,
            centers[axisIdx].y,
            rotAxis,
          );
          const shape = buildChannelAxisLockShape(
            centers[axisIdx].x,
            centers[axisIdx].y,
            C.x,
            C.y,
            R,
          );
          if (shape) staticLocks.push(shape);
        } else if (edge.kind === 'channelAxisChannel') {
          // 双通道锁不随环旋转（固定几何）；与渲染 R53 一致：只有存活且本端未松开的环夹持锁，
          // 两端都不再夹持（两端均松开，或一端死另一端已松开）时整锁 openFade 淡出、不再参与碰撞。
          const kb = adj[b].findIndex((back) => back.j === a);
          const gripA = !!state.alive[a] && !(state.released[a] && state.released[a][k]);
          const gripB =
            !!state.alive[b] && kb >= 0 && !(state.released[b] && state.released[b][kb]);
          if (!gripA && !gripB) continue;
          if (!centers[a] || !centers[b]) continue;
          const A = centers[a];
          const B = centers[b];
          const dx = B.x - A.x;
          const dy = B.y - A.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 1) continue;
          const angle = Math.atan2(dy, dx);
          const ux = dx / dist;
          const uy = dy / dist;
          const midX = (A.x + B.x) / 2;
          const midY = (A.y + B.y) / 2;
          const rim = Math.max(0.20 * R, dist / 2 - R);
          staticLocks.push({
            boxes: [
              { x: midX - rim * ux, y: midY - rim * uy, o: angle, hr: 0.24 * R, ht: 0.31 * R },
              { x: midX + rim * ux, y: midY + rim * uy, o: angle, hr: 0.24 * R, ht: 0.31 * R },
            ],
            segs: [],
            circles: [{ x: midX, y: midY, r: 0.264 * R }],
          });
        }
      }
    }
    return { moving, staticLocks, baseRot };
  }

  private ringGapBase(i: number): number {
    const gapOffset = this.prepared ? (this.prepared.rings[i].gapOffset ?? 0) : 0;
    return -Math.PI / 2 + (this.viewGaps[i] * Math.PI) / 2 + (gapOffset * Math.PI) / 180;
  }

  private distPointBox(px: number, py: number, box: LockShapeBox): number {
    const cos = Math.cos(box.o);
    const sin = Math.sin(box.o);
    const wx = px - box.x;
    const wy = py - box.y;
    const lr = wx * cos + wy * sin;
    const lt = -wx * sin + wy * cos;
    return Math.hypot(
      Math.max(0, Math.abs(lr) - box.hr),
      Math.max(0, Math.abs(lt) - box.ht),
    );
  }

  private segBoxDist(seg: LockShapeSeg, box: LockShapeBox): number {
    const cos = Math.cos(box.o);
    const sin = Math.sin(box.o);
    const toLocal = (px: number, py: number): { x: number; y: number } => {
      const wx = px - box.x;
      const wy = py - box.y;
      return { x: wx * cos + wy * sin, y: -wx * sin + wy * cos };
    };
    const a = toLocal(seg.ax, seg.ay);
    const b = toLocal(seg.bx, seg.by);
    const { hr, ht } = box;
    if (Math.abs(a.x) <= hr && Math.abs(a.y) <= ht) return 0;
    if (Math.abs(b.x) <= hr && Math.abs(b.y) <= ht) return 0;
    // 盒 4 条边（局部坐标，与线段同处一个局部系，距离不变）
    const corners: Array<{ x: number; y: number }> = [
      { x: hr, y: ht },
      { x: -hr, y: ht },
      { x: -hr, y: -ht },
      { x: hr, y: -ht },
    ];
    let best = Infinity;
    for (let e = 0; e < 4; e += 1) {
      const p = corners[e];
      const q = corners[(e + 1) % 4];
      const d = this.segSegDist(a.x, a.y, b.x, b.y, p.x, p.y, q.x, q.y);
      if (d < best) best = d;
    }
    return best;
  }

  private boxBoxSeparation(b1: LockShapeBox, b2: LockShapeBox): number {
    const c1 = Math.cos(b1.o);
    const s1 = Math.sin(b1.o);
    const c2 = Math.cos(b2.o);
    const s2 = Math.sin(b2.o);
    const dx = b2.x - b1.x;
    const dy = b2.y - b1.y;
    const axes: Array<{ x: number; y: number }> = [
      { x: c1, y: s1 },
      { x: -s1, y: c1 },
      { x: c2, y: s2 },
      { x: -s2, y: c2 },
    ];
    const proj = (box: LockShapeBox, c: number, s: number, ax: number, ay: number): number =>
      box.hr * Math.abs(ax * c + ay * s) + box.ht * Math.abs(-ax * s + ay * c);
    let minOverlap = Infinity;
    for (const axis of axes) {
      const dist = Math.abs(dx * axis.x + dy * axis.y);
      const r1 = proj(b1, c1, s1, axis.x, axis.y);
      const r2 = proj(b2, c2, s2, axis.x, axis.y);
      const overlap = r1 + r2 - dist;
      if (overlap <= 0) {
        // 分离轴存在：返回两盒 4 条边之间的最小线段距离
        const corners = (box: LockShapeBox, c: number, s: number): Array<{ x: number; y: number }> => {
          const ex = { x: c * box.hr, y: s * box.hr };
          const ey = { x: -s * box.ht, y: c * box.ht };
          return [
            { x: box.x + ex.x + ey.x, y: box.y + ex.y + ey.y },
            { x: box.x - ex.x + ey.x, y: box.y - ex.y + ey.y },
            { x: box.x - ex.x - ey.x, y: box.y - ex.y - ey.y },
            { x: box.x + ex.x - ey.x, y: box.y + ex.y - ey.y },
          ];
        };
        const p1 = corners(b1, c1, s1);
        const p2 = corners(b2, c2, s2);
        let best = Infinity;
        for (let i = 0; i < 4; i += 1) {
          const a0 = p1[i];
          const a1 = p1[(i + 1) % 4];
          for (let j = 0; j < 4; j += 1) {
            const b0 = p2[j];
            const b1c = p2[(j + 1) % 4];
            const d = this.segSegDist(a0.x, a0.y, a1.x, a1.y, b0.x, b0.y, b1c.x, b1c.y);
            if (d < best) best = d;
          }
        }
        return best;
      }
      if (overlap < minOverlap) minOverlap = overlap;
    }
    return -minOverlap;
  }

  private lockShapeSeparation(a: LockShape, b: LockShape): number {
    let best = Infinity;
    const upd = (v: number): void => {
      if (v < best) best = v;
    };
    for (const boxA of a.boxes) {
      for (const boxB of b.boxes) upd(this.boxBoxSeparation(boxA, boxB));
      for (const segB of b.segs) upd(this.segBoxDist(segB, boxA) - segB.halfW);
      for (const cirB of b.circles) upd(this.distPointBox(cirB.x, cirB.y, boxA) - cirB.r);
    }
    for (const segA of a.segs) {
      for (const boxB of b.boxes) upd(this.segBoxDist(segA, boxB) - segA.halfW);
      for (const segB of b.segs) {
        upd(
          this.segSegDist(segA.ax, segA.ay, segA.bx, segA.by, segB.ax, segB.ay, segB.bx, segB.by) -
            segA.halfW -
            segB.halfW,
        );
      }
      for (const cirB of b.circles) {
        upd(this.distPointSeg(cirB.x, cirB.y, segA.ax, segA.ay, segA.bx, segA.by) - segA.halfW - cirB.r);
      }
    }
    for (const cirA of a.circles) {
      for (const boxB of b.boxes) upd(this.distPointBox(cirA.x, cirA.y, boxB) - cirA.r);
      for (const segB of b.segs) {
        upd(this.distPointSeg(cirA.x, cirA.y, segB.ax, segB.ay, segB.bx, segB.by) - segB.halfW - cirA.r);
      }
      for (const cirB of b.circles) {
        upd(Math.hypot(cirA.x - cirB.x, cirA.y - cirB.y) - cirA.r - cirB.r);
      }
    }
    return best;
  }

  private attachedLocksClearanceFrom(
    moving: Array<{ ax: number; ay: number; cx: number; cy: number }>,
    staticLocks: LockShape[],
    baseRot: number,
    delta: number,
    R: number,
  ): number {
    if (!moving.length || !staticLocks.length) return Infinity;
    const rot = baseRot + delta;
    let best = Infinity;
    for (const m of moving) {
      const C = rotPointAround(m.cx, m.cy, m.ax, m.ay, rot);
      const shape = buildChannelAxisLockShape(m.ax, m.ay, C.x, C.y, R);
      if (!shape) continue;
      for (const other of staticLocks) {
        const d = this.lockShapeSeparation(shape, other);
        if (d < best) best = d;
      }
    }
    return best;
  }

  private attachedLocksClearance(_i: number, delta: number): number {
    if (!this.renderer) return Infinity;
    return this.attachedLocksClearanceFrom(
      this.ringMovingLocks,
      this.ringStaticLocks,
      this.ringRotBase,
      delta,
      this.renderer.layout.R,
    );
  }

  private attachedLockBlockedAt(i: number, delta: number): boolean {
    if (!this.prepared || this.prepared.lockMode !== 'channelAxis' || !this.renderer) return false;
    if (!this.ringMovingLocks.length || !this.ringStaticLocks.length) return false;
    if (!this.prepared.rings[i]) return false;
    const R = this.renderer.layout.R;
    const clear = this.attachedLocksClearance(i, delta);
    const tol = 0.02 * R;
    return clear < Math.min(this.ringAttachedLockClear0, 0) - tol;
  }

  /** 旋转碰撞原因：0 = 无，1 = 杆件，2 = 通道锁突出部，3 = 其它圆环，4 = 被其它锁扣挡住 */
  private ringCollisionReason(i: number, delta: number): 0 | 1 | 2 | 3 | 4 {
    if (!this.prepared || !this.renderer || !this.state || !this.prepared.rings[i]) return 0;
    const state = this.state;
    const ring = this.prepared.rings[i];
    if (ring.type === RING_MAIN) return 0;
    if (i !== this.ringRotIndex) return 0;
    const R = this.renderer.layout.R;
    const c = this.renderer.layout.centers[i];
    const gap = this.ringGapBase(i) + delta;
    const halfGap = (26 * Math.PI) / 180;
    const isG = ring.shape === 'g';
    const gOff = isG ? (((ring.pinTilt ?? 0) - (ring.gapOffset ?? 0)) * Math.PI) / 180 : halfGap;
    const gAngle = gap + gOff;
    const gx = Math.cos(gAngle);
    const gy = Math.sin(gAngle);
    const px = -gy;
    const py = gx;
    const gInner = R * 0.72;
    const gOuter = R * 1.56;
    const gHub = R * 1.0;
    const gBar = R * 0.31;
    const stemAX = c.x + gx * gInner;
    const stemAY = c.y + gy * gInner;
    const stemBX = c.x + gx * gOuter;
    const stemBY = c.y + gy * gOuter;
    const headAX = c.x + gx * gHub - px * gBar;
    const headAY = c.y + gy * gHub - py * gBar;
    const headBX = c.x + gx * gHub + px * gBar;
    const headBY = c.y + gy * gHub + py * gBar;
    const distToG = (x: number, y: number): number =>
      Math.min(
        this.distPointSeg(x, y, stemAX, stemAY, stemBX, stemBY),
        this.distPointSeg(x, y, headAX, headAY, headBX, headBY),
      );

    for (const bar of this.ringRotBars) {
      for (const pt of bar.pts) {
        const dx = pt.x - c.x;
        const dy = pt.y - c.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(d - R) < bar.eff) {
          if (this.distToRingArc(pt.x, pt.y, c.x, c.y, R, gap, halfGap, gOff) < bar.eff - 0.05) return 1;
        }
        if (isG && distToG(pt.x, pt.y) < bar.eff - 0.05) return 1;
      }
    }

    // 随环旋转的残留锁（CA 轴侧锁）也会被盘上其它锁扣挡住；普通环也适用
    if (this.attachedLockBlockedAt(i, delta)) return 4;

    if (!isG) return 0;
    const gapStart = gap - halfGap;
    const gapSpan = halfGap + gOff;
    const TAU = Math.PI * 2;
    const step = Math.max(0.5, R * 0.03);
    const segs: Array<{ ax: number; ay: number; bx: number; by: number }> = [
      { ax: stemAX, ay: stemAY, bx: stemBX, by: stemBY },
      { ax: headAX, ay: headAY, bx: headBX, by: headBY },
    ];
    const distSegBox = (
      seg: { ax: number; ay: number; bx: number; by: number },
      box: { x: number; y: number; o: number; hr: number; ht: number },
    ): number => {
      const L = Math.hypot(seg.bx - seg.ax, seg.by - seg.ay);
      const n = Math.max(1, Math.ceil(L / step));
      const cos = Math.cos(box.o);
      const sin = Math.sin(box.o);
      let best = Infinity;
      for (let s = 0; s <= n; s += 1) {
        const t = s / n;
        const wx = seg.ax + (seg.bx - seg.ax) * t - box.x;
        const wy = seg.ay + (seg.by - seg.ay) * t - box.y;
        const lr = wx * cos + wy * sin;
        const lt = -wx * sin + wy * cos;
        const d = Math.hypot(Math.max(0, Math.abs(lr) - box.hr), Math.max(0, Math.abs(lt) - box.ht));
        if (d < best) best = d;
      }
      return best;
    };
    const cross = (ux: number, uy: number, vx: number, vy: number): number => ux * vy - uy * vx;
    const distSegSeg = (
      a1x: number,
      a1y: number,
      a2x: number,
      a2y: number,
      b1x: number,
      b1y: number,
      b2x: number,
      b2y: number,
    ): number => {
      const d1 = cross(b2x - b1x, b2y - b1y, a1x - b1x, a1y - b1y);
      const d2 = cross(b2x - b1x, b2y - b1y, a2x - b1x, a2y - b1y);
      const d3 = cross(a2x - a1x, a2y - a1y, b1x - a1x, b1y - a1y);
      const d4 = cross(a2x - a1x, a2y - a1y, b2x - a1x, b2y - a1y);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
        return 0;
      }
      return Math.min(
        this.distPointSeg(a1x, a1y, b1x, b1y, b2x, b2y),
        this.distPointSeg(a2x, a2y, b1x, b1y, b2x, b2y),
        this.distPointSeg(b1x, b1y, a1x, a1y, a2x, a2y),
        this.distPointSeg(b2x, b2y, a1x, a1y, a2x, a2y),
      );
    };
    for (const lock of this.ringRotLocks) {
      if (i === lock.a || i === lock.b) {
        const refX = i === lock.a ? lock.aRefX : lock.bRefX;
        const refY = i === lock.a ? lock.aRefY : lock.bRefY;
        const refAng = Math.atan2(refY - c.y, refX - c.x);
        const rel = (((refAng - gapStart) % TAU) + TAU) % TAU;
        if (rel <= gapSpan + 1e-6) continue;
      }
      for (const seg of segs) {
        for (const box of lock.boxes) {
          if (distSegBox(seg, box) < R * 0.17 - 0.05) return 2;
        }
        for (const ls of lock.segs) {
          if (distSegSeg(seg.ax, seg.ay, seg.bx, seg.by, ls.ax, ls.ay, ls.bx, ls.by) < R * (0.17 + 0.065) - 0.05) {
            return 2;
          }
        }
        for (const circle of lock.circles) {
          if (this.distPointSeg(circle.x, circle.y, seg.ax, seg.ay, seg.bx, seg.by) < R * (0.17 + 0.264) - 0.05) {
            return 2;
          }
        }
      }
    }
    // 其它存活圆环的实心弧也会挡住 G 端头
    const rings = this.prepared.rings;
    const adjI = this.prepared.adj[i] || [];
    const ringStep = Math.max(0.5, R * 0.04);
    for (let j = 0; j < rings.length; j += 1) {
      if (j === i || !state.alive[j]) continue;
      const rj = rings[j];
      // 菱形离 G 环 >8R，当前无交互
      if (rj.shape === 'diamond') continue;
      const cj = this.renderer.layout.centers[j];
      const cd = Math.hypot(cj.x - c.x, cj.y - c.y);
      if (cd > 3.0 * R) continue;
      // 锁伴环缺口豁免：当前缺口正覆盖朝 j 的方向且 i/j 之间仍有生效的锁
      if (cd > 1e-6) {
        const dirJ = Math.atan2(cj.y - c.y, cj.x - c.x);
        const relJ = (((dirJ - gapStart) % TAU) + TAU) % TAU;
        if (relJ <= gapSpan + 1e-6) {
          let exempt = false;
          for (let k = 0; k < adjI.length; k += 1) {
            if (adjI[k].j === j && !state.released[i][k]) {
              exempt = true;
              break;
            }
          }
          if (exempt) continue;
        }
      }
      const closedJ = rj.type === RING_MAIN || rj.gap < 0;
      let gapJ = 0;
      let posHalfJ = halfGap;
      if (!closedJ) {
        gapJ = this.ringGapBase(j);
        posHalfJ = rj.shape === 'g' ? (((rj.pinTilt ?? 0) - (rj.gapOffset ?? 0)) * Math.PI) / 180 : halfGap;
      }
      const hitDist = R * (0.17 + 0.17) - 0.05;
      for (const seg of segs) {
        const L = Math.hypot(seg.bx - seg.ax, seg.by - seg.ay);
        const n = Math.max(1, Math.ceil(L / ringStep));
        for (let s = 0; s <= n; s += 1) {
          const t = s / n;
          const sx = seg.ax + (seg.bx - seg.ax) * t;
          const sy = seg.ay + (seg.by - seg.ay) * t;
          const dj = closedJ
            ? Math.abs(Math.hypot(sx - cj.x, sy - cj.y) - R)
            : this.distToRingArc(sx, sy, cj.x, cj.y, R, gapJ, halfGap, posHalfJ);
          if (dj < hitDist) return 3;
        }
      }
    }
    return 0;
  }

  private ringCollidesAt(i: number, delta: number): boolean {
    return this.ringCollisionReason(i, delta) !== 0;
  }

  private clampRingRotation(i: number, target: number): number {
    this.ringRotChannelBlocked = false;
    this.ringRotRingBlocked = false;
    this.ringRotLockBlocked = false;
    if (!this.renderer) return target;
    if (
      !this.ringRotBars.length &&
      !this.ringRotLocks.length &&
      !this.ringMovingLocks.length &&
      this.prepared?.rings[i]?.shape !== 'g'
    ) {
      return target;
    }
    const cap = Math.PI * 1.5;
    const t = clamp(target, -cap, cap);
    if (t === 0) return 0;
    const dir = t > 0 ? 1 : -1;
    const maxAbs = Math.abs(t);
    const step = (3 * Math.PI) / 180;
    let a = 0;
    while (Math.abs(a) < maxAbs) {
      const next = dir > 0 ? Math.min(t, a + step) : Math.max(t, a - step);
      if (this.ringCollidesAt(i, next)) {
        const reason = this.ringCollisionReason(i, next);
        let lo = a;
        let hi = next;
        let hiReason: 0 | 1 | 2 | 3 | 4 = reason;
        for (let k = 0; k < 10; k += 1) {
          const mid = (lo + hi) / 2;
          const mr = this.ringCollisionReason(i, mid);
          if (mr !== 0) {
            hi = mid;
            hiReason = mr;
          } else {
            lo = mid;
          }
        }
        if (hiReason === 2) this.ringRotChannelBlocked = true;
        else if (hiReason === 3) this.ringRotRingBlocked = true;
        else if (hiReason === 4) this.ringRotLockBlocked = true;
        return lo;
      }
      a = next;
    }
    return t;
  }

  /** 把目标 slide 限制到路径上第一个碰撞点之前 */
  private clampRodSlide(rd: RodDragState, target: number): number {
    if (!this.renderer) return target;
    const R = this.renderer.layout.R;
    const cap = R * 4;
    const base = clamp(rd.startSlide, -cap, cap);
    const t = clamp(target, -cap, cap);
    rd.blockedKind = 0;
    if (Math.abs(t - base) <= 1e-6) return t;
    const dir = t > base ? 1 : -1;
    const step = Math.max(1, R * 0.06);
    let s = base;
    while (dir > 0 ? s < t : s > t) {
      const next = dir > 0 ? Math.min(t, s + step) : Math.max(t, s - step);
      const hitKind = this.rodCollidesAt(rd, next);
      if (hitKind !== 0) {
        let lo = s;
        let hi = next;
        let kind: 0 | 1 | 2 = hitKind;
        for (let k = 0; k < 10; k += 1) {
          const mid = (lo + hi) / 2;
          const midKind = this.rodCollidesAt(rd, mid);
          if (midKind !== 0) {
            hi = mid;
            kind = midKind;
          } else {
            lo = mid;
          }
        }
        rd.blockedKind = kind;
        return lo;
      }
      s = next;
    }
    return t;
  }

  private startRodDrag(
    event: PointerEvent,
    hit: { kind: 'pin' | 'loose'; index: number },
    x: number,
    y: number,
  ): void {
    let ux = 1;
    let uy = 0;
    if (hit.kind === 'pin') {
      const ring = this.prepared!.rings[hit.index];
      const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
      ux = Math.cos(ang);
      uy = Math.sin(ang);
    } else {
      const rod = (this.prepared!.looseRods || [])[hit.index];
      const ca = ((rod?.cuffAngle ?? 289) * Math.PI) / 180;
      ux = -Math.sin(ca);
      uy = Math.cos(ca);
    }
    const R = this.renderer?.layout.R ?? 0;
    const startSlide =
      hit.kind === 'pin'
        ? (this.pinSlide[hit.index] ?? 0) * R
        : (this.looseSlide[hit.index] ?? 0) * R;
    const rd: RodDragState = {
      pointerId: event.pointerId,
      kind: hit.kind,
      index: hit.index,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      dx: hit.kind === 'pin' ? startSlide * ux : 0,
      dy: hit.kind === 'pin' ? startSlide * uy : 0,
      moved: 0,
      ux,
      uy,
      slide: startSlide,
      startSlide,
      rot: hit.kind === 'loose' ? this.looseRodRot(hit.index) : 0,
      blocked: false,
      blockedKind: 0,
    };
    this.rodDrag = rd;
    if (hit.kind === 'pin') this.prepareRodOwnArc(rd);
    try {
      this.ctx.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件或旧浏览器没有指针捕获时，画布内拖动仍然有效
    }
    this.ctx.canvas.style.cursor = 'grabbing';
    this.dirty = true;
  }

  /**
   * 杆件沿轴拉出的「几何间隙」口径，单位为 R（不含 22px 下限）。
   * 直杆 / T 钉 / 短簪等仍是原来的 1.1；L 形弯杆（l / lLong）的银箍离内侧尾端很远，
   * 必须按 render.ts drawPin(modern) 的实际几何算圆头是否完全离开银箍：
   *   正向（向外，slide>0）：内侧尾端 x0 的圆头越过银箍外沿 fx+fw/2；
   *   反向（向内，slide<0）：外侧远端 len 的圆头越过银箍内沿 fx-fw/2；
   * 两者都要再算上圆头半厚 thick/2。fw=0.56R、thick=0.32R（modern），pinOffset 是局部 y 偏移不影响轴向间隙。
   * 供 rodPulledOut（乘 R 后取像素阈值）与 loadLevel 旧档迁移（保留本函数值判阈值）共用。
   */
  private rodPullGapUnits(ring: Prepared['rings'][number], slideSign: number): number {
    const style = ring.pinStyle || 'l';
    if (style !== 'l' && style !== 'lLong') return 1.1;
    const x0 = ring.pinInner ?? 0.72;
    const len = ring.pinLen ?? (style === 'lLong' ? 2.35 : 1.8);
    const fx = typeof ring.pinCollar === 'number' ? ring.pinCollar : 1.04;
    const clearance = (0.56 + 0.32) / 2; // 银箍半宽 fw/2 + 圆头半厚 thick/2
    return Math.max(1.1, slideSign < 0 ? len - fx + clearance : fx - x0 + clearance);
  }

  /** 像素拉出阈值：保留原 22px 下限与直杆 1.1R；弯杆用 rodPullGapUnits 的几何间隙 */
  private rodPullThreshold(ring: Prepared['rings'][number], slideSign: number, R: number): number {
    const base = Math.max(22, R * 1.1);
    const style = ring.pinStyle || 'l';
    if (style !== 'l' && style !== 'lLong') return base;
    // rodPullGapUnits 按 thick=0.32R 计算；R<15 时 render.ts 的 4.8px 下限会补一点半厚，这里同步补回
    const thick = Math.max(4.8, R * 0.32);
    return Math.max(base, this.rodPullGapUnits(ring, slideSign) * R + (thick - R * 0.32) / 2);
  }

  /** 共用判定：拖动中 / 松手时杆件是否已拉出通道达到消除条件（拖出即实时消除，松手兜底） */
  private rodPulledOut(d: RodDragState): boolean {
    if (!this.renderer) return false;
    const R = this.renderer.layout.R;
    const base = Math.max(22, R * 1.1);
    const startAbs = Math.abs(d.startSlide);
    const slideAbs = Math.abs(d.slide);
    const startSign = d.startSlide > 0 ? 1 : d.startSlide < 0 ? -1 : 0;
    const crossed =
      d.startSlide !== 0 && d.slide !== 0 && (d.startSlide > 0) !== (d.slide > 0);
    // 粉弧保持原绝对位置判定，与方向无关；起拖已在阈值外则须越过原点（started/crossed B1）
    if (d.kind === 'loose') {
      return (
        !d.blocked &&
        d.moved > 0.01 &&
        slideAbs >= base &&
        (startAbs < base || crossed)
      );
    }
    // 宿主玉环仍存活时只能沿杆轴正向（向外）拉出；向内（slide<=0）即使在自身环弧挡停前经过阈值也不消除；
    // 宿主已死的持久 pin 可正反双向拉出。
    if (this.state?.alive[d.index] && d.slide <= 0) return false;
    const ring = this.prepared?.rings[d.index];
    if (!ring || ring.pin < 0) return false;
    // 弯杆按当前方向取对应阈值（正=尾端越过银箍外沿，反=远端越过银箍内沿）；直杆沿用 base。
    const threshold = this.rodPullThreshold(ring, d.slide > 0 ? 1 : -1, R);
    // 「起拖时已在同侧超过阈值」（旧档 / 挡停残留）必须用起点那一侧的阈值判断：
    // 正 / 反几何间隙不同，不能用当前 threshold 混算，否则会误删或漏删。
    const startThreshold = startSign !== 0 ? this.rodPullThreshold(ring, startSign, R) : threshold;
    // 本次确有位移、未被自身环弧挡停（kind=1）即消除；被其它环挡停（kind=2）达阈值仍消除；
    // 起拖已在阈值外时须 crossed 越过原点、并在另一侧重新达到该侧阈值才消除。
    return (
      d.moved > 0.01 &&
      d.blockedKind !== 1 &&
      slideAbs >= threshold &&
      (startAbs < startThreshold || crossed)
    );
  }

  private finishRodDrag(commit: boolean): void {
    const d = this.rodDrag;
    if (!d) return;
    this.rodDrag = null;
    try {
      if (this.ctx.canvas.hasPointerCapture(d.pointerId)) {
        this.ctx.canvas.releasePointerCapture(d.pointerId);
      }
    } catch {
      // 忽略不支持指针捕获的环境
    }
    this.ctx.canvas.style.cursor = '';
    if (!this.prepared || !this.state || !this.renderer) {
      this.dirty = true;
      return;
    }
    // 共用判定与松手兜底：拖动中达到拖出条件通常已在 onPointerMove 实时消除；
    // 若松手瞬间才满足（或实时分支未触发），在此补结算并走同一套 history / session / HUD / 音效
    const pulledOut = this.rodPulledOut(d);
    if (commit && pulledOut) {
      this.applyRodRemove(d.kind, d.index, d);
    } else if (commit) {
      const state = this.state;
      if (!state) {
        this.dirty = true;
        return;
      }
      const R = this.renderer.layout.R;
      const prevPin = this.pinSlide.slice();
      const prevLoose = this.looseSlide.slice();
      let changed = false;
      if (d.kind === 'pin') {
        const next = d.slide / R;
        changed = Math.abs(next - (this.pinSlide[d.index] ?? 0)) > 1e-6;
        this.pinSlide[d.index] = next;
      } else {
        const rod = (this.prepared.looseRods || [])[d.index];
        const rad = (rod?.radius ?? 0.94) * R;
        const next = rad > 0 ? (d.rot * rad) / R : 0;
        changed = Math.abs(next - (this.looseSlide[d.index] ?? 0)) > 1e-6;
        this.looseSlide[d.index] = next;
      }
      if (changed) {
        this.history.push({
          state: cloneState(state),
          cost: 0,
          removedPins: this.removedPins.slice(),
          removedLoose: this.removedLoose.slice(),
          pinSlide: prevPin,
          looseSlide: prevLoose,
          viewGaps: this.viewGaps.slice(),
        });
        if (this.history.length > 80) this.history.shift();
        this.saveSession();
        this.syncHud();
      }
      this.dirty = true;
    } else {
      this.dirty = true;
    }
  }

  private applyRodRemove(kind: 'pin' | 'loose', index: number, drag: RodDragState | null = null): void {
    if (!this.prepared || !this.state) return;
    if (kind === 'pin') {
      const ring = this.prepared.rings[index];
      if (!ring || ring.pin < 0 || this.removedPins[index]) return;
      if (!this.state.alive[index] && this.prepared.lockMode !== 'channelAxis') return;
    } else {
      const rods = this.prepared.looseRods || [];
      if (index < 0 || index >= rods.length || this.removedLoose[index]) return;
    }
    // 捕获消除瞬间的拉出姿态：finishRodDrag 已清 this.rodDrag，故显式传入本次 drag；
    // rd.dx/dy 已含起始 pinSlide 与指针位移；无 drag 时用持久 slide / looseRodRot 兜底。
    const rd = drag ?? (this.rodDrag && this.rodDrag.kind === kind && this.rodDrag.index === index ? this.rodDrag : null);
    let dx = 0;
    let dy = 0;
    let rot: number | undefined;
    if (kind === 'pin') {
      if (rd) {
        dx = rd.dx;
        dy = rd.dy;
      } else if (this.renderer) {
        const ring = this.prepared.rings[index];
        const ang = -Math.PI / 2 + (ring.pin * Math.PI) / 2 + ((ring.pinTilt ?? 0) * Math.PI) / 180;
        const slide = (this.pinSlide[index] ?? 0) * this.renderer.layout.R;
        dx = Math.cos(ang) * slide;
        dy = Math.sin(ang) * slide;
      }
    } else {
      rot = rd && typeof rd.rot === 'number' ? rd.rot : this.looseRodRot(index);
      dx = rd?.dx ?? 0;
      dy = rd?.dy ?? 0;
    }
    this.rodFades.push({ kind, index, start: this.clockMs, dur: ROD_FADE_MS, dx, dy, rot });
    const before = cloneState(this.state);
    const bp = this.removedPins.slice();
    const bl = this.removedLoose.slice();
    const bpPin = this.pinSlide.slice();
    const bpLoose = this.looseSlide.slice();
    let waves: Wave[] | null = null;
    if (kind === 'pin') {
      this.removedPins[index] = true;
      this.pinSlide[index] = 0;
      if (!this.state.pinReleased[index]) {
        this.state.pinReleased[index] = true;
        if (this.state.alive[index] && isRingClear(this.prepared, this.state, index)) {
          waves = resolve(this.prepared, this.state);
        }
      }
    } else {
      this.removedLoose[index] = true;
      this.looseSlide[index] = 0;
    }
    this.history.push({
      state: before,
      cost: 0,
      removedPins: bp,
      removedLoose: bl,
      pinSlide: bpPin,
      looseSlide: bpLoose,
      viewGaps: this.viewGaps.slice(),
    });
    if (this.history.length > 80) this.history.shift();
    this.saveSession();
    this.syncHud();
    this.playSound('unlock');
    if (waves && waves.length) {
      this.syncReleasedView();
      this.beginCascade(this.clockMs, waves);
      this.busy = true;
    }
    this.dirty = true;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.modal !== '' || this.busy) return;
    if (!this.renderer || !this.state || !this.prepared) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.drag || this.rodDrag) return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.canvasLeft = rect.left;
    this.canvasTop = rect.top;
    const { x, y } = this.canvasPoint(event);
    const idx = this.renderer.hitTest(x, y);
    if (!this.eliminating && this.prepared.lockMode === 'channelAxis') {
      const hit = this.hitRod(x, y);
      if (hit) {
        // 杆件命中区比杆身粗得多，可能盖住相邻玉环的环身（如 #27 绿 L 杆贴着 #37 黄环顶部）。
        // 指针实际更靠近玉环实体弧时优先转环，只有更贴近杆件时才拖杆。
        let takeRod = true;
        const ring = idx >= 0 ? this.prepared.rings[idx] : null;
        if (ring && this.state.alive[idx]) {
          const R = this.renderer.layout.R;
          const c = this.renderer.layout.centers[idx];
          const halfGap = (26 * Math.PI) / 180;
          const arcDist = this.distToRingArc(x, y, c.x, c.y, R, this.ringGapBase(idx), halfGap);
          // 指针必须真正贴近杆身实体（而非仅落在 0.7R 宽的杆件命中区内）才允许杆件抢在玉环前面：
          // 杆件滑进环心后仍可按住杆身任意位置拖出；点在环心空白 / 环身时仍优先转环。
          const onRodStroke = hit.dist <= R * 0.24;
          if (!onRodStroke || arcDist <= hit.dist + R * 0.02) takeRod = false;
        }
        if (takeRod) {
          event.preventDefault();
          this.startRodDrag(event, hit, x, y);
          return;
        }
      }
    }
    if (idx < 0) return;

    if (this.eliminating) {
      event.preventDefault();
      this.handleRingClick(idx);
      return;
    }
    const ring = this.prepared.rings[idx];
    if (!ring || !this.state.alive[idx]) return;
    if (ring.type === RING_MAIN) {
      event.preventDefault();
      this.toast(
        this.prepared.lockMode === 'channelAxis'
          ? '闭合圆环和菱形框无法转动，松开它们身上的锁扣后会自动消除'
          : '主环无法转动，清空其余玉环即可',
      );
      this.playSound('error');
      return;
    }
    if (isRingBlocked(this.prepared, this.state, idx)) {
      event.preventDefault();
      this.toast('这枚玉环被轴固定住了——先把通道侧玉环的缺口转到锁扣');
      this.playSound('error');
      return;
    }
    event.preventDefault();
    this.playSound('tap');

    const c = this.renderer.layout.centers[idx];
    const R = this.renderer.layout.R;
    const dx = x - c.x;
    const dy = y - c.y;
    const r = Math.hypot(dx, dy);
    const baseGap = this.state.gaps[idx];
    const settledUnwrapped = baseGap + 4 * Math.round((this.viewGaps[idx] - baseGap) / 4);
    const drag: DragState = {
      pointerId: event.pointerId,
      index: idx,
      centerX: c.x,
      centerY: c.y,
      minR: R * 0.28,
      lastAngle: r >= R * 0.28 ? Math.atan2(dy, dx) : null,
      accum: 0,
      rawAccum: 0,
      dirty: false,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      moved: 0,
      grazedCenter: r < R * 0.28,
      blockedByBar: false,
      blockedByChannel: false,
      blockedByLock: false,
      blockedByRing: false,
      settledUnwrapped,
      beforeState: cloneState(this.state),
      beforeViewGaps: this.viewGaps.slice(),
      snapshotTaken: false,
      preview: null,
      holdAligned: null,
      lastRawInputAt: performance.now(),
      lastFrameGap: this.viewGaps[idx],
      rawFast: false,
      lastRawSampleAt: performance.now(),
      rawSpeedWindow: undefined,
    };
    this.drag = drag;
    this.ringRotBars = [];
    this.ringRotLocks = [];
    this.ringRotBase = 0;
    this.ringStaticLocks = [];
    this.ringMovingLocks = [];
    this.ringAttachedLockClear0 = Infinity;
    this.ringRotLockBlocked = false;
    this.ringRotIndex = -1;
    if (this.prepared.lockMode === 'channelAxis') this.prepareRingRotBars(idx);
    drag.preview = this.dragPreview(drag);
    try {
      this.ctx.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件或旧浏览器没有指针捕获时，画布内拖动仍然有效
    }
    this.ctx.canvas.style.cursor = 'grabbing';
    this.dirty = true;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.renderer || !this.state || !this.prepared) return;
    if (this.rodDrag) {
      const rd = this.rodDrag;
      if (event.pointerId !== rd.pointerId) return;
      const { x, y } = this.canvasPoint(event);
      const rawX = x - rd.startX;
      const rawY = y - rd.startY;
      const R = this.renderer.layout.R;
      const rawTarget = clamp(rd.startSlide + rawX * rd.ux + rawY * rd.uy, -R * 4, R * 4);
      const slide = this.clampRodSlide(rd, rawTarget);
      rd.blocked = Math.abs(slide - rawTarget) > 0.01;
      rd.slide = slide;
      rd.moved = Math.abs(slide - rd.startSlide);
      rd.lastX = x;
      rd.lastY = y;
      if (rd.kind === 'pin') {
        rd.dx = slide * rd.ux;
        rd.dy = slide * rd.uy;
        rd.rot = 0;
      } else {
        const rod = (this.prepared.looseRods || [])[rd.index];
        const rad = (rod?.radius ?? 0.94) * R;
        const ca = ((rod?.cuffAngle ?? 289) * Math.PI) / 180;
        const a0 = ((rod?.start ?? 200) * Math.PI) / 180;
        const a1 = ((rod?.end ?? 350) * Math.PI) / 180;
        const margin = (6 * Math.PI) / 180;
        const lo = ca - a1 + margin;
        const hi = ca - a0 - margin;
        const rawRot = rad > 0 ? slide / rad : 0;
        rd.rot = lo <= hi ? clamp(rawRot, lo, hi) : rawRot;
        rd.dx = 0;
        rd.dy = 0;
      }
      // 拖动中实时消除：长杆 / 游离弧杆拖出银箍（通道）达到阈值立即消除，不等松手；
      // 结束后 rodDrag 已清空，后续 pointerup / pointermove / pointercancel 自动忽略，不重复结算
      if (this.rodPulledOut(rd)) {
        this.finishRodDrag(true);
        return;
      }
      this.dirty = true;
      return;
    }
    if (this.drag) {
      const d = this.drag;
      if (event.pointerId !== d.pointerId) return;
      // R61 任何指针移动都清零对准保持计时：扫过中间锁方向不触发实时结算，须停住 LIVE_SETTLE_HOLD_MS 才结算
      d.lastRawInputAt = performance.now();
      d.holdAligned = null;
      // 热路径只累计原始角度：不做碰撞钳制 / 预览 / 实时结算 / 音频，留给每帧 processDragFrame 一次处理
      let samples: readonly PointerEvent[] | null = null;
      const maybeCoalesced = event as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
      if (typeof maybeCoalesced.getCoalescedEvents === 'function') {
        try {
          const coalesced = maybeCoalesced.getCoalescedEvents?.();
          if (coalesced && coalesced.length) samples = coalesced;
        } catch {
          samples = null;
        }
      }
      const list = samples ?? [event];
      const limit = Math.PI * 1.5; // 一次拖动最多累计 3 格（540° → 3 格）
      for (const ev of list) {
        const { x, y } = this.canvasPoint(ev);
        d.lastX = x;
        d.lastY = y;
        d.moved = Math.max(d.moved, Math.hypot(x - d.startX, y - d.startY));
        const dx = x - d.centerX;
        const dy = y - d.centerY;
        const r = Math.hypot(dx, dy);
        if (r < d.minR) {
          // 手指太靠近圆心时角度跳变不可靠，等移出圆心附近再重新锚定
          d.grazedCenter = true;
          d.lastAngle = null;
          d.lastRawSampleAt = undefined;
          d.rawSpeedWindow = undefined;
        } else {
          const angle = Math.atan2(dy, dx);
          if (d.lastAngle !== null) {
            let delta = angle - d.lastAngle;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            d.rawAccum = clamp(d.rawAccum + delta, -limit, limit);
            // R70：按原始指针事件时间戳/滑动窗平均角速度（或单事件大跳变）识别快速甩动，供 processDragFrame 快速经过判定
            const fallbackNow = performance.now();
            const ts = ev.timeStamp;
            const evAt =
              typeof ts === 'number' && Number.isFinite(ts) && ts > 0 && Math.abs(ts - fallbackNow) < 60000
                ? ts
                : fallbackNow;
            const prevAt = d.lastRawSampleAt;
            if (prevAt !== undefined) {
              const dtMs = evAt - prevAt;
              const deltaDeg = Math.abs(delta) * (180 / Math.PI);
              let fastSpeed = false;
              if (dtMs >= 0 && dtMs <= 500) {
                const win = d.rawSpeedWindow ?? (d.rawSpeedWindow = []);
                // R72：合并同一时间戳的 coalesced 样本（真实触摸 / 高回报率指针常共享帧时间戳，dt=0）。
                // 旧逻辑要求 dt>=1ms 才记录角位移，会丢掉零间隔样本的位移，把快速甩动误判成慢速。
                const lastWin = win[win.length - 1];
                if (lastWin && lastWin.from === prevAt) lastWin.deg += deltaDeg;
                else win.push({ from: prevAt, deg: deltaDeg });
                while (win.length > 64) win.shift();
                let sumDeg = 0;
                let firstFrom = evAt;
                let count = 0;
                for (let q = win.length - 1; q >= 0; q -= 1) {
                  const s = win[q];
                  if (count > 0 && evAt - s.from > FAST_PASS_WINDOW_MS) break;
                  sumDeg += s.deg;
                  firstFrom = s.from;
                  count += 1;
                }
                const spanMs = evAt - firstFrom;
                if (count > 0) {
                  if (spanMs >= 1) {
                    if (sumDeg / spanMs >= FAST_PASS_DPS) fastSpeed = true;
                  } else if (sumDeg >= FAST_PASS_JUMP_DEG) {
                    // 同时间戳 coalesced 批次内已扫过 ≥16°，等价于单事件大跳变
                    fastSpeed = true;
                  }
                }
              }
              if (fastSpeed || deltaDeg >= FAST_PASS_JUMP_DEG) d.rawFast = true;
            }
            d.lastRawSampleAt = evAt;
          }
          d.lastAngle = angle;
        }
      }
      d.dirty = true;
      return;
    }
    // 桌面悬停：可拖动的玉环上显示抓手
    if (event.pointerType === 'mouse' && this.modal === '' && !this.busy && !this.eliminating) {
      const { x, y } = this.canvasPoint(event);
      const idx = this.renderer.hitTest(x, y);
      const canDrag =
        (idx >= 0 &&
          this.state.alive[idx] &&
          this.prepared.rings[idx].type !== RING_MAIN &&
          !isRingBlocked(this.prepared, this.state, idx)) ||
        (this.prepared.lockMode === 'channelAxis' && !!this.hitRod(x, y));
      this.ctx.canvas.style.cursor = canDrag ? 'grab' : '';
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.rodDrag) {
      if (event.pointerId !== this.rodDrag.pointerId) return;
      this.finishRodDrag(true);
      return;
    }
    const d = this.drag;
    if (!d || event.pointerId !== d.pointerId) return;
    this.finishDrag(true);
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    if (this.rodDrag) {
      if (event.pointerId !== this.rodDrag.pointerId) return;
      this.finishRodDrag(false);
      return;
    }
    const d = this.drag;
    if (!d || event.pointerId !== d.pointerId) return;
    this.finishDrag(false);
  };

  /**
   * 每帧（update 开头）以及松手/取消前处理指针事件累计的原始拖动角：
   * 做碰撞钳制、更新预览缓存；旧关卡在缺口对准可解锁目标时立即实时结算，
   * 通道/轴关卡（R61/R69）只记录对准状态，由 checkDragHoldSettle 在原地停顿后结算：
   * 单锁 / 最后一把活锁环 LIVE_SETTLE_QUICK_MS（50ms），多锁 LIVE_SETTLE_HOLD_MS（120ms）。
   */
  private processDragFrame(): void {
    const d = this.drag;
    if (!d || !d.dirty) return;
    d.dirty = false;
    const rawFast = d.rawFast === true;
    d.rawFast = false;
    if (!this.renderer || !this.state || !this.prepared) return;
    const quarter = Math.PI / 2;
    // 上一次已处理帧的画面缺口角，用于旧关卡快速拖拽跨过 ±8° 对准窗口的兜底
    const prevVisualGap = this.viewGaps[d.index] + d.accum / quarter;
    const rawAccum = d.rawAccum;
    if (this.prepared.lockMode === 'channelAxis') {
      const clamped = this.clampRingRotation(d.index, rawAccum);
      if (Math.abs(clamped - rawAccum) > 0.002) {
        if (this.ringRotRingBlocked) d.blockedByRing = true;
        else if (this.ringRotChannelBlocked) d.blockedByChannel = true;
        else if (this.ringRotLockBlocked) d.blockedByLock = true;
        else d.blockedByBar = true;
      }
      d.accum = clamped;
    } else {
      d.accum = rawAccum;
    }
    // 拖动中实时结算：只有缺口中心真正到达锁扣 / 玉簪方向 ±LIVE_SETTLE_DEG 内才算对准；
    // PREVIEW_DEG=26° 仍只做预览高亮，擦边不触发。保留松手 CHANNEL_ALIGN_DEG=15° 吸附与旧关卡 R45 立即结算。
    const visualGap = this.viewGaps[d.index] + d.accum / quarter;
    const preview = this.dragPreview(d);
    d.preview = preview;
    if (this.prepared.lockMode === 'channelAxis') {
      // R61/R69 通道/轴关卡：这里只记录当前是否对准（不含跨窗兜底，也不在扫过瞬间结算），
      // 由 checkDragHoldSettle 在原地停顿后结算；任何指针移动都会清空 holdAligned，扫过中间锁方向不松锁。
      // R69：单锁 / 最后一把活锁环对准后只需停顿 LIVE_SETTLE_QUICK_MS（50ms），多锁仍为 120ms。
      // R73：CAC-ready 残锁端在 ±15° 实时容差内立即（与松手吸附一致）结算，其余环保持上述口径。
      d.holdAligned = null;
      // R70：快速甩动掠过/越过唯一可消除目标（单锁 / 最后一把活锁环）时立即实时结算，
      // 不要求停在 ±8° 内或松手；慢速擦边（R59 15°/19° 按住）与多目标扫过（R61）仍不触发。
      const framePrevGap = d.lastFrameGap ?? visualGap;
      if (rawFast) {
        const aim = this.channelFastAimTarget(d.index, visualGap);
        if (aim && Math.abs(visualGap - framePrevGap) > 1e-5) {
          const movedDeg = (visualGap - framePrevGap) * 90;
          const curOff = aim.signedDeg;
          const prevOff = curOff - movedDeg;
          const lo = Math.min(prevOff, curOff);
          const hi = Math.max(prevOff, curOff);
          let touched = false;
          let curInBand = false;
          let prevInBand = false;
          let crossedCenter = false;
          // 目标方向每 360° 同余一次；快速甩动单帧可能扫过较大角度，同时检查附近副本
          for (let m = -2; m <= 2; m += 1) {
            const center = 360 * m;
            if (hi >= center - LIVE_SETTLE_DEG && lo <= center + LIVE_SETTLE_DEG) touched = true;
            if (Math.abs(curOff - center) <= LIVE_SETTLE_DEG) curInBand = true;
            if (Math.abs(prevOff - center) <= LIVE_SETTLE_DEG) prevInBand = true;
            const prevRel = prevOff - center;
            const curRel = curOff - center;
            if ((prevRel < 0 && curRel > 0) || (prevRel > 0 && curRel < 0)) crossedCenter = true;
          }
          // 从带外进入/跨过、在带内快速移动，或从带内穿到另一侧才算经过；
          // 仅从带内同侧快速离开（如起手已在带内）不算，避免起手误消。
          if (touched && (curInBand || !prevInBand || crossedCenter)) {
            // 画面角对齐到锁扣/玉簪实际绘制方向再结算（不保留过冲角），保持 viewGaps ≡ state.gaps (mod 4)
            const alignedVisualGap = visualGap - aim.signedDeg / 90;
            const targetUnwrapped = aim.targetDir + 4 * Math.round((alignedVisualGap - aim.targetDir) / 4);
            const prevSnap = d.snapshotTaken;
            const prevSettled = d.settledUnwrapped;
            d.lastFrameGap = visualGap;
            if (this.settleDragLive(d, targetUnwrapped, alignedVisualGap)) {
              d.preview = undefined;
              this.dirty = true;
              return;
            }
            if (d.snapshotTaken !== prevSnap || d.settledUnwrapped !== prevSettled) {
              d.preview = this.dragPreview(d);
            }
            this.dirty = true;
            return;
          }
        }
      }
      d.lastFrameGap = visualGap;
      if (preview && preview.i === d.index) {
        const ring = this.prepared.rings[d.index];
        const targetDir = preview.k < 0 ? ring.pin : this.prepared.adj[d.index][preview.k].dir;
        if (targetDir >= 0) {
          // 通道/轴关卡按锁扣 / 玉簪实际绘制方向判断（与 dragPreview 用同一候选），而非仅落入 26° 预览区
          const cand = this.channelAimCandidate(d.index, visualGap, PREVIEW_DEG);
          if (
            cand &&
            cand.kind === (preview.k < 0 ? 'pin' : 'edge') &&
            cand.k === preview.k
          ) {
            const tightAligned = cand.diffDeg <= LIVE_SETTLE_DEG;
            // R69 对准口径：所有环基础都是严格 ±8°（tightAligned）。额外只对「结构性单锁环」
            // （adj 只有一处锁）放宽到「缺口落在目标整数格（rounded === cand.dir）且偏差 ≤ CHANNEL_ALIGN_DEG=15°」，
            // 覆盖 #2/#31/#37 等 gapOffset/pinTilt 偏角环停在整数目标格（松手吸附也会消）的情况。
            // 多锁环（含 #29/#20 只剩一把活锁）只认 8°，避免 R59 A5a 15° 按住 / 擦边回归。
            const singleTarget = this.isSingleRemainingTarget(d.index, preview);
            // R71：残双通道锁端满足释放条件（对端失效单侧 latch / 两端已同时对准）时与单目标同样按
            // quick 口径结算（快速经过走 R70、停在 ±8° 内走 50ms 快速停顿）；多锁普通通道锁仍须 120ms。
            const cacReadyTarget = cand.kind === 'edge' && this.isChannelCacReadyEnd(d.index, cand.k);
            const quickTarget = singleTarget || cacReadyTarget;
            const structuralSingleLock = this.prepared.adj[d.index].length === 1;
            const rounded = ((Math.round(visualGap) % 4) + 4) % 4;
            // R73：CAC-ready 残锁端实时容差与松手吸附统一为 CHANNEL_ALIGN_DEG=15°；
            // 落入 ±15° 即当帧立即结算，普通单锁/多锁/非 CAC 环口径不变。
            const cacReadyAligned = cacReadyTarget && cand.diffDeg <= CHANNEL_ALIGN_DEG;
            const aligned =
              tightAligned ||
              cacReadyAligned ||
              (structuralSingleLock && rounded === cand.dir && cand.diffDeg <= CHANNEL_ALIGN_DEG);
            // R73：CAC-ready 端在 ±15° 实时容差内（与松手吸附一致）立即复用 settleDragLive 结算，不再等 50ms 停顿，
            // 避免「对准后很快松手」或「触摸微抖不断重置 lastRawInputAt」导致只能松手才消锁。
            // R73 P2：按几何锁方向对齐画面角（与 R70 channelFastAimTarget 路径同口径）；非 wave latch（仅松锁扣）时
            // 同步 d.rawAccum/d.accum，避免松手 finishDrag 按原始 visualGap 多算 -1 步、多转 90°。
            if (cacReadyTarget && cacReadyAligned) {
              const alignedVisualGap = visualGap - cand.signedDeg / 90;
              const targetUnwrapped = targetDir + 4 * Math.round((alignedVisualGap - targetDir) / 4);
              const prevSnap = d.snapshotTaken;
              const prevSettled = d.settledUnwrapped;
              if (this.settleDragLive(d, targetUnwrapped, alignedVisualGap)) {
                d.preview = undefined;
                this.dirty = true;
                return;
              }
              if (d.snapshotTaken !== prevSnap || d.settledUnwrapped !== prevSettled) {
                const startVisualGap = this.viewGaps[d.index];
                const syncedAccum = (alignedVisualGap - startVisualGap) * quarter;
                d.rawAccum = syncedAccum;
                d.accum = syncedAccum;
                d.preview = this.dragPreview(d);
                this.dirty = true;
                return;
              }
            }
            if ((quickTarget && aligned) || tightAligned) {
              d.holdAligned = { targetDir, visualGap, quick: quickTarget };
            }
          }
        }
      }
    } else if (preview && preview.i === d.index) {
      const ring = this.prepared.rings[d.index];
      const targetDir = preview.k < 0 ? ring.pin : this.prepared.adj[d.index][preview.k].dir;
      if (targetDir >= 0) {
        const win = LIVE_SETTLE_DEG / 90;
        // 旧关卡：缺口中心与目标 90° 格方向的夹角（含跨窗兜底）
        const nearest = Math.round(visualGap);
        const aligned =
          Math.abs(visualGap - nearest) * 90 <= LIVE_SETTLE_DEG ||
          (Math.min(prevVisualGap, visualGap) <= nearest + win &&
            Math.max(prevVisualGap, visualGap) >= nearest - win);
        if (aligned) {
          const targetUnwrapped = targetDir + 4 * Math.round((visualGap - targetDir) / 4);
          const prevSnap = d.snapshotTaken;
          const prevSettled = d.settledUnwrapped;
          if (this.settleDragLive(d, targetUnwrapped, visualGap)) {
            d.preview = undefined;
            this.dirty = true;
            return;
          }
          if (d.snapshotTaken !== prevSnap || d.settledUnwrapped !== prevSettled) {
            d.preview = this.dragPreview(d);
          }
        }
      }
    }
    this.dirty = true;
  }

  /**
   * R61/R69 通道/轴关卡：缺口对准锁扣 / 玉簪方向后原地停顿才实时结算。
   * 单锁 / 最后一把活锁环停顿 LIVE_SETTLE_QUICK_MS（50ms），多锁停顿 LIVE_SETTLE_HOLD_MS（120ms）。
   * R73：CAC-ready 残锁端在 ±15° 实时容差内（与松手吸附一致）由 processDragFrame 立即结算，不走这里的 quick50 停顿。
   * 任何指针移动都会在 onPointerMove 清零 holdAligned 并刷新 lastRawInputAt，扫过中间锁方向不触发。
   */
  private checkDragHoldSettle(): void {
    const d = this.drag;
    if (!d || !d.holdAligned || !this.state || !this.prepared || !this.renderer) return;
    if (this.busy || this.eliminating || this.modal !== '') return;
    const now = performance.now();
    const holdMs = d.holdAligned.quick ? LIVE_SETTLE_QUICK_MS : LIVE_SETTLE_HOLD_MS;
    if (now - (d.lastRawInputAt ?? now) < holdMs) return;
    const { targetDir, visualGap } = d.holdAligned;
    d.holdAligned = null;
    // 结算后需再次停顿 holdMs（或有新指针输入）才会触发下一次实时结算
    d.lastRawInputAt = now;
    const targetUnwrapped = targetDir + 4 * Math.round((visualGap - targetDir) / 4);
    const prevSnap = d.snapshotTaken;
    const prevSettled = d.settledUnwrapped;
    if (this.settleDragLive(d, targetUnwrapped, visualGap)) {
      d.preview = undefined;
      this.dirty = true;
      return;
    }
    if (d.snapshotTaken !== prevSnap || d.settledUnwrapped !== prevSettled) {
      d.preview = this.dragPreview(d);
    }
    d.dirty = true;
  }

  /**
   * 拖动中实时结算：旧关卡缺口进入可解锁对准时立即结算这一格（不等松手）；
   * 通道/轴关卡由 checkDragHoldSettle 在缺口对准并原地停顿 LIVE_SETTLE_HOLD_MS 后调用；
   * R73 另由 processDragFrame 对 CAC-ready 残锁端在 ±15° 实时容差内（与松手吸附一致）立即调用。
   * 返回 true 表示本环满足脱落条件、已启动波次并自动结束本次拖动（调用方应直接 return）；
   * 返回 false 表示只松开了某处锁扣 / 玉簪（或无法结算），拖动继续。
   */
  private settleDragLive(d: DragState, targetUnwrapped: number, visualGap: number): boolean {
    if (!this.prepared || !this.state || this.busy) return false;
    // 与 settledUnwrapped 相差整整一圈时归一到同一逻辑方向（如反向拖回原方向：-4 → 0 不重复结算）；仍限制单次最多 3 格
    let deltaSteps = targetUnwrapped - d.settledUnwrapped;
    while (deltaSteps > 3) deltaSteps -= 4;
    while (deltaSteps < -3) deltaSteps += 4;
    if (deltaSteps === 0) return false;
    const backup = cloneState(this.state);
    const res = turn(this.prepared, this.state, d.index, deltaSteps);
    if (!res.ok || res.steps === 0) {
      this.state = backup;
      return false;
    }
    const signedSteps = deltaSteps > 0 ? res.steps : -res.steps;
    if (signedSteps !== deltaSteps) {
      this.state = backup;
      return false;
    }
    d.settledUnwrapped += signedSteps;
    if (!d.snapshotTaken) {
      this.history.push({
        state: d.beforeState,
        cost: 0,
        removedPins: this.removedPins.slice(),
        removedLoose: this.removedLoose.slice(),
        pinSlide: this.pinSlide.slice(),
        looseSlide: this.looseSlide.slice(),
        viewGaps: d.beforeViewGaps,
      });
      if (this.history.length > 80) this.history.shift();
      d.snapshotTaken = true;
    }
    if (this.hint && this.hint.i !== d.index) this.hint = null;
    this.syncReleasedView();
    // 松开锁扣后障碍几何要刷新（保留 ringRotIndex）
    if (this.prepared.lockMode === 'channelAxis') this.prepareRingRotBars(d.index);
    if (res.waves && res.waves.length > 0) {
      // 本环满足脱落条件：保持对齐后的浮点对准角 visualGap，并按 state.gaps 做同余归一（mod 4）。
      // 实时触发：普通通道/轴与旧关卡为 LIVE_SETTLE_DEG=8°（R61 通道/轴关卡另要求原地停顿 LIVE_SETTLE_HOLD_MS /
      // quick50）；CAC-ready 残锁端按 R73 为松手吸附同口径 CHANNEL_ALIGN_DEG=15° 且立即结算。
      // 传入的 visualGap 已按几何锁方向对齐（alignedVisualGap），直接停在该浮点角即真正对准锁/玉簪实际绘制方向
      // （与 finishDrag/applyTurn 松手一致）；若跳到整数格方向反而会偏离真实锁方向最多约 17°。
      // 保持 viewGaps ≡ state.gaps (mod 4)；非脱落（仅松开锁扣）情况仍由 paint 跟手绘制。
      this.viewGaps[d.index] = visualGap - 4 * Math.round((visualGap - this.state.gaps[d.index]) / 4);
      try {
        if (this.ctx.canvas.hasPointerCapture(d.pointerId)) {
          this.ctx.canvas.releasePointerCapture(d.pointerId);
        }
      } catch {
        // 忽略不支持指针捕获的环境
      }
      this.drag = null;
      this.ctx.canvas.style.cursor = '';
      this.ringRotBars = [];
      this.ringRotLocks = [];
      this.ringRotBase = 0;
      this.ringStaticLocks = [];
      this.ringMovingLocks = [];
      this.ringAttachedLockClear0 = Infinity;
      this.ringRotLockBlocked = false;
      this.ringRotIndex = -1;
      this.saveSession();
      this.syncHud();
      this.dirty = true;
      this.busy = true;
      this.beginCascade(this.clockMs, res.waves);
      this.playSound('rotate');
      return true;
    }
    this.saveSession();
    this.syncHud();
    this.dirty = true;
    if (this.hint && this.hint.i === d.index) {
      const next = this.state.alive[d.index] ? this.feasibleHint() : null;
      if (next && next.index === d.index) {
        this.hint.taps = next.taps;
        this.hint.dir = next.dir;
        this.updateBubble(this.hintBubble(next.taps, next.dir));
      } else {
        this.hint = null;
        this.updateBubble(this.remainingBubble(this.remaining()));
      }
    }
    return false;
  }

  private finishDrag(commit: boolean): void {
    // 松手 / 取消前先把指针事件里最后一段未处理的原始累计结算掉（可能触发实时脱落并自动结束拖动）
    this.processDragFrame();
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    try {
      if (this.ctx.canvas.hasPointerCapture(d.pointerId)) {
        this.ctx.canvas.releasePointerCapture(d.pointerId);
      }
    } catch {
      // 忽略不支持指针捕获的环境
    }
    this.ctx.canvas.style.cursor = '';
    if (!this.state || !this.prepared) {
      this.ringRotBars = [];
      this.ringRotLocks = [];
      this.ringRotBase = 0;
      this.ringStaticLocks = [];
      this.ringMovingLocks = [];
      this.ringAttachedLockClear0 = Infinity;
      this.ringRotLockBlocked = false;
      this.ringRotIndex = -1;
      this.dirty = true;
      return;
    }
    const quarter = Math.PI / 2;
    const startVisual = this.viewGaps[d.index];
    const rawVisualGap = startVisual + d.accum / quarter;
    let visualGap = rawVisualGap;
    // 对齐吸附的基准取起拖画面角所在整格（拖动全程中 viewGaps 不变）；剩余步数则相对已实时结算的 settledUnwrapped
    const baseGap = Math.round(startVisual);
    if (commit && this.prepared.lockMode === 'channelAxis') {
      visualGap = this.snapChannelAlignment(d.index, visualGap, baseGap);
    }
    // 拖动中可能已经实时结算过若干格：以未取模的 settledUnwrapped 为基准算剩余步数
    let steps = 0;
    if (commit) {
      steps = Math.round(visualGap) - d.settledUnwrapped;
      while (steps > 3) steps -= 4;
      while (steps < -3) steps += 4;
    }
    let snapToGrid = false;
    // 直线/斜向挥动兜底：指尖贴着环身向外划时离圆心越来越远，绕圆心累计角度可能始终不到半格
    // （例如按在 #38 左上方环身向左水平划，累计角度上限只有 45°，永远吸附不上），松手会白白回弹。
    // 未经过圆心死区、起手在环身上、净位移足够且方向明确是绕环切向时，补成该方向 1 格；
    // 径向拉拽（叉积占比小）或与累计角度反向时不触发，仍按原逻辑回弹。
    if (steps === 0 && commit && !d.snapshotTaken && !d.grazedCenter && this.renderer) {
      const R = this.renderer.layout.R;
      const sdx = d.lastX - d.startX;
      const sdy = d.lastY - d.startY;
      const swipe = Math.hypot(sdx, sdy);
      const r0x = d.startX - d.centerX;
      const r0y = d.startY - d.centerY;
      const r0 = Math.hypot(r0x, r0y);
      const cross = r0x * sdy - r0y * sdx;
      const tangential = r0 > 1e-3 && swipe > 1e-3 && Math.abs(cross) >= r0 * swipe * 0.55;
      if (tangential && r0 >= R * 0.5 && swipe >= R * 0.9 && d.accum * cross >= 0) {
        steps = cross > 0 ? 1 : -1;
        snapToGrid = true;
      }
    }
    if (steps !== 0 && this.prepared.lockMode === 'channelAxis') {
      const stepDir = steps > 0 ? 1 : -1;
      let allowed = 0;
      for (let k = Math.abs(steps); k >= 1; k -= 1) {
        const targetUnwrapped = d.settledUnwrapped + stepDir * k;
        const targetDelta = (targetUnwrapped - startVisual) * quarter;
        const clear = this.clampRingRotation(d.index, targetDelta);
        if (Math.abs(clear - targetDelta) <= 1e-4) {
          allowed = stepDir * k;
          break;
        }
      }
      if (allowed === 0) {
        if (this.ringRotRingBlocked) d.blockedByRing = true;
        else if (this.ringRotChannelBlocked) d.blockedByChannel = true;
        else if (this.ringRotLockBlocked) d.blockedByLock = true;
        else d.blockedByBar = true;
      }
      steps = allowed;
    }
    // 吸附到取整边界后若实际被碰撞挡停/回退到别的格，画面角度退回松手原值，避免 state.gaps 与 viewGaps 取整不一致。
    // 注意 steps===0 且 finalDir===snappedDir（当前逻辑方向已是目标方向、只等另一端）时保留吸附边界值。
    if (visualGap !== rawVisualGap) {
      const snappedDir = ((Math.round(visualGap) % 4) + 4) % 4;
      const finalDir = (((d.settledUnwrapped + steps) % 4) + 4) % 4;
      if (finalDir !== snappedDir) visualGap = rawVisualGap;
    }
    if (steps === 0) {
      if (!commit) {
        if (d.snapshotTaken) {
          // 拖动中已实时结算过：取消时画面直接对齐当前逻辑缺口，不播回弹动画
          this.viewGaps[d.index] = this.state.gaps[d.index];
          this.saveSession();
          this.syncHud();
        } else {
          // 取消拖动：当帧立即恢复到起拖时的画面角度，不计步数、不留尾动
          this.viewGaps[d.index] = startVisual;
          if (
            Math.abs(d.accum) <= 1e-4 &&
            d.moved < 8 &&
            !this.dragHintShown &&
            this.modal === '' &&
            !this.eliminating
          ) {
            this.dragHintShown = true;
            this.toast('按住玉环拖动旋转，转够四分之一圈再松手');
          }
        }
      } else {
        // 松手当帧直接定格在松手处：不播吸附 / 回弹动画。被挡停且未实时结算的情况例外——
        // 当帧直接复位到起拖角，不能停在挡停偏移角（R54 回归要求回到初始，无回弹动画、不留尾动）。
        const wasBlocked = !!(d.blockedByBar || d.blockedByChannel || d.blockedByRing || d.blockedByLock);
        if (wasBlocked && !d.snapshotTaken && Math.abs(visualGap - startVisual) > 1e-4) {
          this.viewGaps[d.index] = startVisual;
        } else {
          // 普通松手 / 已实时结算：保留浮点画面角度并对齐到与 state.gaps 同余的等价角，不跳回整数角
          this.viewGaps[d.index] = visualGap - 4 * Math.round((visualGap - this.state.gaps[d.index]) / 4);
        }
        if (
          Math.abs(d.accum) <= 1e-4 &&
          d.moved < 8 &&
          !d.snapshotTaken &&
          !this.dragHintShown &&
          this.modal === '' &&
          !this.eliminating
        ) {
          this.dragHintShown = true;
          this.toast('按住玉环拖动旋转，转够四分之一圈再松手');
        }
        if (d.snapshotTaken) {
          this.saveSession();
          this.syncHud();
        }
      }
      if (commit && !d.snapshotTaken && d.blockedByRing && !d.blockedByLock && d.moved >= 8 && this.modal === '' && !this.eliminating) {
        this.toast('被其他玉环挡住了——先把挡路的玉环转开');
      } else if (commit && !d.snapshotTaken && d.blockedByChannel && !d.blockedByBar && !d.blockedByLock && d.moved >= 8 && this.modal === '' && !this.eliminating) {
        this.toast('被通道挡住了——换个方向转动试试');
      } else if (commit && !d.snapshotTaken && d.blockedByLock && !d.blockedByBar && d.moved >= 8 && this.modal === '' && !this.eliminating) {
        this.toast('被其他锁扣挡住了——先解开旁边的锁扣');
      } else if (commit && !d.snapshotTaken && d.blockedByBar && d.moved >= 8 && this.modal === '' && !this.eliminating) {
        this.toast('被杆件挡住了——先沿通道把杆件滑开或拖出');
      }
      this.ringRotBars = [];
      this.ringRotLocks = [];
      this.ringRotBase = 0;
      this.ringStaticLocks = [];
      this.ringMovingLocks = [];
      this.ringAttachedLockClear0 = Infinity;
      this.ringRotLockBlocked = false;
      this.ringRotIndex = -1;
      this.dirty = true;
      return;
    }
    this.applyTurn(d.index, steps, visualGap, snapToGrid, d);
    this.ringRotBars = [];
    this.ringRotLocks = [];
    this.ringRotBase = 0;
    this.ringStaticLocks = [];
    this.ringMovingLocks = [];
    this.ringAttachedLockClear0 = Infinity;
    this.ringRotLockBlocked = false;
    this.ringRotIndex = -1;
  }

  /** 提交一次拖动：按松手时吸附的格数转动玉环（正为顺时针、负为逆时针） */
  private applyTurn(
    index: number,
    steps: number,
    fromUnwrapped: number,
    snapToGrid = false,
    drag?: DragState,
  ): void {
    if (this.busy || !this.state || !this.prepared) return;
    const beforeViewGaps = drag ? drag.beforeViewGaps : this.viewGaps.slice();
    const oldVisual = this.viewGaps[index];
    const before = drag ? drag.beforeState : cloneState(this.state);
    const res = turn(this.prepared, this.state, index, steps);
    if (!res.ok || res.steps === 0) {
      this.viewGaps[index] = oldVisual;
      if (drag && (this.ringRotRingBlocked || this.ringRotChannelBlocked || this.ringRotLockBlocked)) {
        if (this.ringRotRingBlocked) drag.blockedByRing = true;
        else if (this.ringRotChannelBlocked) drag.blockedByChannel = true;
        else drag.blockedByLock = true;
      }
      if (!res.ok && res.reason === 'blocked') {
        this.toast('这枚玉环被轴固定住了——先把通道侧玉环的缺口转到锁扣');
        this.playSound('error');
      }
      this.dirty = true;
      return;
    }
    // 旧关卡：被两处以上锁扣夹住的玉环怎么转都松不开：转完没有任何脱落时提示玩家先解开旁边的玉环
    this.blockedTipPending =
      this.prepared.lockMode !== 'channelAxis' &&
      this.state.alive[index] &&
      res.waves.length === 0 &&
      openClipCount(this.prepared, this.state, index) >= 2;
    if (!drag || !drag.snapshotTaken) {
      this.history.push({
        state: before,
        cost: 0,
        removedPins: this.removedPins.slice(),
        removedLoose: this.removedLoose.slice(),
        pinSlide: this.pinSlide.slice(),
        looseSlide: this.looseSlide.slice(),
        viewGaps: beforeViewGaps,
      });
      if (this.history.length > 80) this.history.shift();
    }
    // 松手后画面角度保持不动：取与逻辑落点相隔整圈（4 格）的等价浮点角度，保证与 state.gaps 对齐可保存
    this.viewGaps[index] = snapToGrid
      ? res.to
      : fromUnwrapped - 4 * Math.round((fromUnwrapped - res.to) / 4);
    this.saveSession();
    // 拖的是提示的那枚玉环时保留光圈，拖了别的环才收掉提示
    if (this.hint && this.hint.i !== index) this.hint = null;
    this.busy = true;
    this.syncReleasedView();
    this.beginCascade(this.clockMs, res.waves || []);
    this.syncHud();
    this.playSound('rotate');
    this.dirty = true;
  }

  /** 点击玉环：仅用于「消除」模式选取目标（普通模式下玉环只能拖动旋转） */
  private handleRingClick(index: number): void {
    if (this.busy || !this.state || !this.prepared) return;
    const ring = this.prepared.rings[index];
    if (!ring) return;
    if (ring.type === RING_MAIN) {
      if (this.prepared.lockMode === 'channelAxis') {
        this.toast(
          this.eliminating
            ? '闭合圆环和菱形框不可消除'
            : '闭合圆环和菱形框无法转动，松开它们身上的锁扣后会自动消除',
        );
      } else {
        this.toast(this.eliminating ? '主环不可消除' : '主环无法转动，清空其余玉环即可');
      }
      this.playSound('error');
      return;
    }
    if (!this.state.alive[index]) return;
    if (this.eliminating) this.applyEliminate(index);
  }

  private applyEliminate(index: number): void {
    if (!this.prepared || !this.state) return;
    if (this.progress.coins < ELIMINATE_COST) {
      this.setEliminating(false);
      this.updateBubble(this.remainingBubble(this.remaining()));
      this.toast('灵石不足，通关可获得灵石');
      this.playSound('error');
      return;
    }
    const before = cloneState(this.state);
    const res = hammer(this.prepared, this.state, index);
    if (!res.ok) return;
    this.history.push({
      state: before,
      cost: ELIMINATE_COST,
      removedPins: this.removedPins.slice(),
      removedLoose: this.removedLoose.slice(),
      pinSlide: this.pinSlide.slice(),
      looseSlide: this.looseSlide.slice(),
      viewGaps: this.viewGaps.slice(),
    });
    if (this.history.length > 80) this.history.shift();
    this.progress.coins -= ELIMINATE_COST;
    this.saveProgress();
    this.saveSession();
    this.hint = null;
    this.setEliminating(false);
    this.busy = true;
    // 消除时被拿走的玉环连同与它相连的普通/通道+轴锁扣一起随波次淡出，邻环那一端顺势松开（通道+轴锁扣留在轴侧环上）；双通道锁则完整留在另一端环上（两端银箍 + 花芯保留、仍夹住它；若邻环缺口本来已对准本端，会当场按 latch 松开邻环端，锁随之消失），不随波淡出，直到那枚玉环自己把缺口转到本端对准松开 / 脱落 / 被消除才消失；连主环的锁扣等主环结算时才消失
    this.syncReleasedView();
    this.beginCascade(this.clockMs, res.waves);
    this.syncHud();
    this.dirty = true;
  }

  private setEliminating(on: boolean): void {
    this.eliminating = on;
    this.syncHud();
    this.dirty = true;
  }

  private toggleEliminate(): void {
    if (this.busy || this.modal !== '' || !this.state) return;
    if (this.eliminating) {
      this.setEliminating(false);
      this.updateBubble(this.remainingBubble(this.remaining()));
      this.playSound('tap');
      return;
    }
    if (this.progress.coins < ELIMINATE_COST) {
      this.toast('灵石不足，通关可获得灵石');
      this.playSound('error');
      return;
    }
    this.hint = null;
    this.setEliminating(true);
    this.updateBubble([
      { text: '点选一枚普通玉环消除（' },
      { text: `${ELIMINATE_COST} 灵石`, accent: true },
      { text: '，不计步数）' },
    ]);
    this.playSound('tap');
  }

  /**
   * 提示可行性：环 index 若有随环旋转的 CA 轴侧锁，按 3° 步进模拟朝 dir 转 steps 格，
   * 任一旋转角上残留锁与盘上其它锁的穿透比初始加深超过 0.02R 即视为被挡住。
   * 其它环（无 CA 轴侧锁）或已死亡环直接放行；不修改任何拖动态字段。
   */
  private hintTurnLockClear(index: number, dir: 1 | -1, steps: number): boolean {
    if (!this.prepared || !this.state || !this.renderer) return true;
    if (this.prepared.lockMode !== 'channelAxis') return true;
    if (!this.state.alive[index]) return true;
    const adjI = this.prepared.adj[index] || [];
    if (!adjI.some((e) => e.kind === 'channelAxis' && !e.isChannel)) return true;
    const R = this.renderer.layout.R;
    const ctx = this.buildAttachedLockContext(index, this.state.gaps[index]);
    if (!ctx.moving.length || !ctx.staticLocks.length) return true;
    const clear0 = this.attachedLocksClearanceFrom(
      ctx.moving,
      ctx.staticLocks,
      ctx.baseRot,
      0,
      R,
    );
    const threshold = Math.min(clear0, 0) - 0.02 * R;
    const target = dir * steps * (Math.PI / 2);
    if (Math.abs(target) < 1e-6) return true;
    const step = (3 * Math.PI) / 180;
    const n = Math.max(1, Math.ceil(Math.abs(target) / step));
    for (let k = 1; k <= n; k += 1) {
      const delta = (target * k) / n;
      const clear = this.attachedLocksClearanceFrom(
        ctx.moving,
        ctx.staticLocks,
        ctx.baseRot,
        delta,
        R,
      );
      if (clear < threshold) return false;
    }
    return true;
  }

  private feasibleHint(): Hint | null {
    return this.prepared && this.state
      ? getHint(this.prepared, this.state, (i, dir, steps) => this.hintTurnLockClear(i, dir, steps))
      : null;
  }

  private handleHint(): void {
    if (this.busy || this.modal !== '' || !this.state || !this.prepared || !this.level) return;
    if (isSolved(this.prepared, this.state)) return;
    const hint: Hint | null = this.feasibleHint();
    if (!hint) {
      this.toast('暂时找不到下一步，试试撤回或重玩');
      return;
    }
    // 同一处提示仍在闪烁时，只刷新光圈与剩余点数 / 方向，不重复扣费
    if (this.hint && this.hint.i === hint.index && this.clockMs - this.hint.start < 12000) {
      this.hint.start = this.clockMs;
      this.hint.taps = hint.taps;
      this.hint.dir = hint.dir;
      this.updateBubble(this.hintBubble(hint.taps, hint.dir));
      this.dirty = true;
      return;
    }
    if (this.progress.coins < HINT_COST) {
      this.toast('灵石不足，通关可获得灵石');
      this.playSound('error');
      return;
    }
    this.progress.coins -= HINT_COST;
    this.saveProgress();
    this.setEliminating(false);
    this.hint = { i: hint.index, start: this.clockMs, taps: hint.taps, dir: hint.dir };
    this.updateBubble(this.hintBubble(hint.taps, hint.dir));
    this.syncHud();
    this.playSound('tap');
    this.dirty = true;
  }

  private handleUndo(): void {
    if (this.busy || this.modal !== '' || !this.state || !this.prepared || !this.level) return;
    if (this.drag || this.rodDrag) return;
    const prev = this.history.pop();
    if (!prev) {
      this.toast('还没有可撤回的步骤');
      return;
    }
    this.state = prev.state;
    this.removedPins = prev.removedPins.slice();
    this.removedLoose = prev.removedLoose.slice();
    this.pinSlide = prev.pinSlide.slice();
    this.looseSlide = prev.looseSlide.slice();
    this.rodDrag = null;
    // 消除消耗的灵石随撤回返还；提示消耗不返还
    if (prev.cost) {
      this.progress.coins += prev.cost;
      this.saveProgress();
    }
    this.saveSession();
    this.syncViewFromState();
    this.viewGaps = prev.viewGaps ? prev.viewGaps.slice() : this.state.gaps.slice();
    this.cascadeWaves = null;
    this.deathAnims = [];
    this.rodFades = [];
    this.particles = [];
    this.floatTexts = [];
    this.hint = null;
    this.eliminating = false;
    this.blockedTipPending = false;
    this.busy = false;
    this.updateBubble(this.remainingBubble(this.remaining()));
    this.syncHud();
    this.playSound('tap');
    this.dirty = true;
  }

  /* ============================ 结算 ============================ */

  private handleWin(): void {
    if (!this.level || !this.prepared || !this.state) return;
    const level = this.level;
    const prepared = this.prepared;
    const state = this.state;
    const stars = computeStars(prepared, state, this.par);
    const key = String(level.id);
    const prevStars = Number(this.progress.stars[key]) || 0;
    const firstClear = prevStars === 0;
    const reward = firstClear ? REWARDS[stars] : 0;
    const prevBest = this.progress.bestMoves[key];
    const isNewBest = prevBest === undefined || state.moves < prevBest;
    const nextId = level.id < PACK.levels.length ? level.id + 1 : 0;

    this.progress.stars[key] = Math.max(prevStars, stars);
    this.progress.bestMoves[key] = prevBest === undefined ? state.moves : Math.min(prevBest, state.moves);
    if (level.id >= this.progress.maxUnlocked) {
      this.progress.maxUnlocked = Math.min(PACK.levels.length, nextId || level.id);
    }
    this.progress.currentLevel = nextId || level.id;
    this.progress.coins += reward;
    this.progress.totalClears = Object.keys(this.progress.stars).filter((k) => Number(this.progress.stars[k]) > 0).length;
    this.saveProgress();
    // 过关后盘面存档作废：下次进入从下一关新开局
    this.clearSession();

    // 没拿到三星时告诉玩家差在哪：用了消除 / 比最优步数多走了几步
    let starTip = '';
    if (stars < 3) {
      const reasons: string[] = [];
      if (state.boosterUsed > 0) reasons.push('使用了「消除」');
      const over = state.moves - this.par;
      if (over > 0) reasons.push(`比最优步数多走了 ${over} 步`);
      starTip = `${reasons.join('，')}；三星需不超过 ${this.par} 步且不用消除`;
    }

    const chapter = PACK.chapters[level.chapter];
    this.win = {
      levelId: level.id,
      chapterName: chapter ? chapter.name : '',
      stars,
      starList: STAR_SLOTS.map((n) => ({ id: n, on: n <= stars })),
      moves: state.moves,
      par: this.par,
      best: this.progress.bestMoves[key],
      isNewBest,
      reward,
      firstClear,
      usedBooster: state.boosterUsed > 0,
      starTip,
      chapterDone: !!chapter && level.id === chapter.to,
      hasNext: !!nextId,
      nextId,
      isFinal: !nextId,
      title: stars === 3 ? '天工巧手' : stars === 2 ? '环环相扣' : '初解连环',
    };

    this.busy = true;
    this.hint = null;
    this.eliminating = false;
    this.updateBubble(this.solvedBubble());
    this.syncHud();
    this.playSound('win');
    this.winAt = this.clockMs + WIN_DELAY_MS;
    this.dirty = true;
  }

  private winCardHtml(win: WinView): string {
    const starsHtml = win.starList
      .map((s, i) => `<span class="jr-win-star${s.on ? ' on' : ''}" style="animation-delay:${i * 130}ms">★</span>`)
      .join('');
    let note = '';
    if (win.reward > 0) {
      note = `<div class="jr-win-note"><b>灵石 +${win.reward}</b><span>首次通关奖励</span></div>`;
    } else if (win.isNewBest) {
      // 复玩刷新最佳步数：告诉玩家离最优步数还有几步
      const gap = win.moves - win.par;
      const sub = gap <= 0 ? '已追平最优步数' : `距最优步数还差 ${gap} 步`;
      note = `<div class="jr-win-note"><b>刷新最佳步数</b><span>${sub}</span></div>`;
    } else if (win.stars === 3) {
      // 三星复玩不再重复“三星条件”，改为对比最佳纪录
      const diff = win.moves - win.best;
      const sub = diff <= 0 ? `追平最佳纪录 ${win.best} 步` : `距最佳纪录还差 ${diff} 步`;
      note = `<div class="jr-win-note"><b>三星达成</b><span>${sub}</span></div>`;
    } else {
      note = `<div class="jr-win-note"><b>本关已通过</b><span>最佳纪录 ${win.best} 步 · 最优 ${win.par} 步</span></div>`;
    }
    const ribbon = win.isFinal ? '完美收官' : win.chapterDone ? '本章圆满' : '过关大吉';
    const tip = win.starTip ? `<div class="jr-win-tip">${win.starTip}</div>` : '';
    return `
      <div class="jr-win-card" role="dialog" aria-modal="true" aria-label="过关结算">
        <div class="jr-ribbon">${ribbon}</div>
        <div class="jr-win-chapter">${win.chapterName} · 第 ${win.levelId} 关</div>
        <div class="jr-win-stars">${starsHtml}</div>
        <div class="jr-win-title">${win.title}</div>
        <div class="jr-win-stats">
          <div><b>${win.moves}</b><span>我的步数</span></div>
          <i></i>
          <div><b>${win.par}</b><span>最优步数</span></div>
          <i></i>
          <div><b>${win.best}</b><span>最佳纪录</span></div>
        </div>
        ${note}
        ${tip}
        <button type="button" class="jr-primary jr-win-primary" data-act="next">${win.hasNext ? '下一关' : '回顾关卡'}</button>
        <div class="jr-win-secondary">
          <button type="button" class="jr-ghost" data-act="replay">再玩一次</button>
          <button type="button" class="jr-ghost" data-act="levels">关卡卷轴</button>
        </div>
      </div>`;
  }

  private showWinCard(): void {
    if (!this.win) return;
    this.modal = 'win';
    this.winHtml = this.winCardHtml(this.win);
    this.winOverlay.innerHTML = this.winHtml;
    this.syncPanels();
  }

  private handleNext(): void {
    const win = this.win;
    if (!win) return;
    this.playSound('tap');
    if (win.hasNext) {
      this.loadLevel(win.nextId);
    } else {
      this.openLevels();
    }
  }

  private handleReplay(): void {
    const win = this.win;
    if (!win) return;
    this.playSound('tap');
    this.loadLevel(win.levelId);
  }

  /* ============================ 弹窗与面板 ============================ */

  private syncPanels(): void {
    const showWin = this.modal === 'win' && !!this.win;
    this.winOverlay.hidden = !showWin;
    if (showWin && this.winOverlay.innerHTML !== this.winHtml) this.winOverlay.innerHTML = this.winHtml;
    if (this.modal === 'win' && this.win && this.winOverlay.firstElementChild) {
      const first = this.winOverlay.querySelector<HTMLElement>('.jr-win-primary');
      if (first) first.focus({ preventScroll: true });
    }
    const showPanel = this.modal === 'levels' || this.modal === 'help';
    this.panelOverlay.hidden = !showPanel;
    if (this.modal === 'levels') {
      this.panelOverlay.innerHTML = this.levelsPanelHtml();
      this.panelOverlay.scrollTop = 0;
      // 打开卷轴时直接定位到当前关所在章节，并把当前关滚进可视区
      const cur = PACK.levels[clamp(this.progress.currentLevel, 1, PACK.levels.length) - 1];
      this.scrollLevelsToChapter(cur ? cur.chapter : 0, false);
      const list = this.panelOverlay.querySelector<HTMLElement>('.jr-chapters');
      if (list) this.bindChapterScroll(list);
    } else if (this.modal === 'help') {
      this.panelOverlay.innerHTML = this.helpPanelHtml();
    } else if (!showPanel) {
      this.panelOverlay.innerHTML = '';
    }
  }

  private chapterSummary(): { cleared: number; stars: number; totalStars: number } {
    let cleared = 0;
    let stars = 0;
    for (const lv of PACK.levels) {
      const s = Number(this.progress.stars[String(lv.id)]) || 0;
      if (s > 0) cleared += 1;
      stars += s;
    }
    return { cleared, stars, totalStars: PACK.levels.length * 3 };
  }

  /** 把关卡卷轴滚到第 chapterIdx 章的开头；当前关在这章里但没露全时再多滚一点 */
  private scrollLevelsToChapter(chapterIdx: number, smooth: boolean): void {
    const list = this.panelOverlay.querySelector<HTMLElement>('.jr-chapters');
    const sec = this.panelOverlay.querySelector<HTMLElement>(`.jr-chapter[data-chapter="${chapterIdx}"]`);
    if (!list || !sec) return;
    const base = list.getBoundingClientRect().top;
    const secTop = sec.getBoundingClientRect().top - base + list.scrollTop - 2;
    let target = Math.max(0, Math.round(secTop));
    const cur = sec.querySelector<HTMLElement>('.jr-tile.current');
    if (cur) {
      const curBottom = cur.getBoundingClientRect().bottom - base + list.scrollTop;
      if (curBottom > target + list.clientHeight) target = Math.round(curBottom - list.clientHeight + 6);
    }
    target = Math.max(0, Math.min(target, list.scrollHeight - list.clientHeight));
    if (smooth) list.scrollTo({ top: target, behavior: 'smooth' });
    else list.scrollTop = target;
    const tabs = Array.from(this.panelOverlay.querySelectorAll<HTMLElement>('.jr-chapter-tab'));
    tabs.forEach((tab, idx) => tab.classList.toggle('active', idx === chapterIdx));
  }

  /** 手动滚动章节列表时，让顶部的章节页签跟着当前看到的那一章高亮 */
  private bindChapterScroll(list: HTMLElement): void {
    list.addEventListener(
      'scroll',
      () => {
        const sections = Array.from(list.querySelectorAll<HTMLElement>('.jr-chapter'));
        const tabs = Array.from(this.panelOverlay.querySelectorAll<HTMLElement>('.jr-chapter-tab'));
        if (!sections.length || tabs.length !== sections.length) return;
        const base = list.getBoundingClientRect().top + 24;
        let active = 0;
        sections.forEach((sec, idx) => {
          if (sec.getBoundingClientRect().top <= base) active = idx;
        });
        if (list.scrollTop + list.clientHeight >= list.scrollHeight - 4) active = sections.length - 1;
        tabs.forEach((tab, idx) => tab.classList.toggle('active', idx === active));
      },
      { passive: true },
    );
  }

  private levelsPanelHtml(): string {
    const sum = this.chapterSummary();
    const curLevel = PACK.levels[clamp(this.progress.currentLevel, 1, PACK.levels.length) - 1];
    const curChapter = curLevel ? curLevel.chapter : 0;
    const tabsHtml = PACK.chapters
      .map(
        (ch) =>
          `<button type="button" class="jr-chapter-tab${ch.index === curChapter ? ' active' : ''}" data-act="chapter" data-chapter="${ch.index}" aria-label="第 ${ch.index + 1} 章 ${ch.name}"><b>${ch.index + 1}</b>${ch.name.slice(0, 2)}</button>`,
      )
      .join('');
    const chaptersHtml = PACK.chapters
      .map((ch) => {
        const tiles: string[] = [];
        let starSum = 0;
        for (let id = ch.from; id <= ch.to; id += 1) {
          const s = Number(this.progress.stars[String(id)]) || 0;
          starSum += s;
          const unlocked = id <= this.progress.maxUnlocked;
          const current = id === this.progress.currentLevel;
          const cls = ['jr-tile'];
          if (!unlocked) cls.push('locked');
          if (s > 0) cls.push('cleared');
          if (current) cls.push('current');
          const dots = STAR_SLOTS.map((n) => `<i class="jr-dot${n <= s ? ' on' : ''}"></i>`).join('');
          const lv = PACK.levels[id - 1];
          const best = Number(this.progress.bestMoves[String(id)]) || 0;
          const tip = unlocked
            ? `第 ${id} 关 · 最优 ${lv ? lv.par : '?'} 步${s > 0 && best > 0 ? ` · 最佳 ${best} 步` : ''}`
            : `第 ${id} 关 · 通过前一关后解锁`;
          tiles.push(
            `<button type="button" class="${cls.join(' ')}" data-act="level" data-id="${id}" data-unlocked="${unlocked ? '1' : '0'}" title="${tip}" aria-label="第 ${id} 关${unlocked ? '' : '（未解锁）'}"><span class="jr-tile-num">${id}</span><span class="jr-tile-dots">${dots}</span></button>`,
          );
        }
        return `
          <section class="jr-chapter" data-chapter="${ch.index}">
            <div class="jr-chapter-head">
              <div class="jr-chapter-name"><span class="jr-seal">${ch.index + 1}</span><b>${ch.name}</b></div>
              <span class="jr-chapter-stars">${starSum} / ${(ch.to - ch.from + 1) * 3} 星</span>
            </div>
            <p class="jr-chapter-desc">${ch.desc}</p>
            <div class="jr-level-grid">${tiles.join('')}</div>
          </section>`;
      })
      .join('');
    const soundLabel = this.progress.sound ? '音效 · 开' : '音效 · 关';
    const fpsLabel = this.progress.showFps ? '帧率 · 开' : '帧率 · 关';
    return `
      <div class="jr-sheet" role="dialog" aria-modal="true" aria-label="关卡卷轴">
        <div class="jr-sheet-head">
          <div>
            <div class="jr-kicker">JIE HUAN · 60 关</div>
            <div class="jr-sheet-title">关卡卷轴</div>
          </div>
          <button type="button" class="jr-close" data-act="close" aria-label="关闭">×</button>
        </div>
        <div class="jr-summary">
          <div class="jr-sum-cell"><b>${sum.cleared}<i>/${PACK.levels.length}</i></b><span>已通关</span></div>
          <div class="jr-sum-line"></div>
          <div class="jr-sum-cell"><b>${sum.stars}<i>/${sum.totalStars}</i></b><span>玉星</span></div>
          <div class="jr-sum-line"></div>
          <div class="jr-sum-cell"><b>${this.progress.coins}</b><span>灵石</span></div>
        </div>
        <div class="jr-sheet-actions">
          <button type="button" class="jr-chip" data-act="help">玩法说明</button>
          <button type="button" class="jr-chip" data-act="restart">重玩本关</button>
          <button type="button" class="jr-chip${this.progress.sound ? ' on' : ''}" data-act="sound" aria-pressed="${this.progress.sound ? 'true' : 'false'}">${soundLabel}</button>
          <button type="button" class="jr-chip${this.progress.showFps ? ' on' : ''}" data-act="fps" aria-pressed="${this.progress.showFps ? 'true' : 'false'}">${fpsLabel}</button>
        </div>
        <div class="jr-chapter-tabs" role="tablist" aria-label="章节">${tabsHtml}</div>
        <div class="jr-chapters">${chaptersHtml}</div>
        <div class="jr-sheet-foot">进度与玉星会自动保存在本机</div>
      </div>`;
  }

  private helpPanelHtml(): string {
    const rules: Array<[string, string, string]> = [
      ['壹', '拖动玉环转缺口', '按住普通玉环拖动，玉环跟着手指顺 / 逆时针转动，松手吸附到最近的 90°，转满一格计 1 步（没转满半格会弹回，轻点不会转）。拖动时被按住的玉环会描边高亮；拖动中缺口一旦进入可解锁对准就立即松开锁扣 / 玉簪（只松开部分锁扣时继续拖动；本环满足脱落条件立即脱落、不等松手）；未对准的经过不结算，松手停在当前角度并提交剩余整格（玉簪在缺口转到簪头方向时松开）。'],
      ['贰', '普通锁扣（第 3 关以外）', '一枚玉环只有在自己身上只剩最后一处未松开的锁扣时，才能把缺口转过去松开它；被两处以上锁扣同时夹住的玉环无论怎么转都松不开，要先解开旁边的玉环，让它身上的锁扣少到一处。玉环身上的锁扣全部松开、玉簪也松开，才会自己脱落。只转开缺口但没有玉环脱落时，锁扣不会消失（松开的一端银箍变淡）；玉环一脱落，夹在邻环身上的那一端顺势松开并随之消失。邻环若因此只剩最后一处锁扣、而缺口正好对着它，会立刻连锁脱落。连向红色主环的锁扣只能由玉环这一端松开；清空其余玉环后主环自动解开。'],
      ['叁', '通道与轴（第 3 关）', '银箍是「通道」，花形是「轴」。① 通道+轴：通道侧玉环可以转，轴侧玉环被固定住不能拖；通道侧环把缺口转到通道方向就从这处锁脱离，轴侧环同时解锁可以转；但本环若还有未松的双通道锁，缺口对准这处通道+轴锁也不会脱离（不锁存、无残留），须先解双通道锁、再转回来对准通道+轴锁才松（先双通道后通道+轴）；锁扣随后留在轴侧环上，直到轴侧环脱落/被消除才消失。② 通道+轴+通道：两端都是通道，两枚环都能转；两枚环缺口同时对着锁扣时两端一起松开、整条锁消失；若本环其余锁扣/玉簪已经松开，本环缺口单独对准本端即可先从这端脱离、本环脱落，整把锁完整留在另一端环上（两端银箍与花芯都保留、仍夹住该端，直到另一端自己缺口对准/脱落/被消除才消失；被『消除』拿走一端时同样完整留着）；本环还有其它未松锁扣或玉簪时单侧对准不松开、不锁存，转开无残余。自己身上所有锁 / 玉簪都脱离后脱落。③ 通道（只有银箍、套在杆件或环身上）：不固定玉环，对应玉环可以直接转，缺口转到通道方向即脱离。闭合圆环和菱形框没有缺口、不能转，它们身上的锁扣全部松开后会自动消除。第 3 关的长条杆件和粉色游离弧杆可以按住沿通道拖出，拖出银箍即自动消除、无需松手（宿主玉环仍在时只能沿杆轴向外拉出，玉环脱落/被消除后正反方向均可，向内拖不会消除；不耗灵石、不计步数，可用撤回还原）。L 形长杆按杆身实际几何判断：必须把整根杆完全拉出银箍才自动消除——向外拉时内侧尾端也要越过银箍外沿、不再压在银箍上，向内拉时外侧弯脚端也要越过银箍内沿；杆尾还挂在银箍里时不会消除。直杆与粉色游离弧杆仍按原规则拖出即消。'],
      ['肆', '锁扣消失与提示', '通道+轴的通道侧在满足先解双通道锁的顺序后脱离，锁扣留在轴侧环上、不再夹住轴侧环（轴侧环可以转），轴侧环脱落或被消除时锁扣才随之消失；双通道锁一端脱落后（自然脱落或被『消除』），整把锁完整留在另一端环上（两端银箍与花芯都保留、仍夹住该端，直到另一端自己缺口对准/脱落/被消除才消失）；其余锁扣在玉环脱落或被消除时一并消失并放开另一端。提示花费 15 灵石，用金色光圈标出现在就能转开、照做走在最优步数上的玉环，并写明该顺时针还是逆时针转几下（光圈上的光点也顺着这个方向绕行）。消除花费 50 灵石，轻点直接拿走一枚普通玉环，与它相连的普通锁扣放开并顺势松开邻环那一端、通道+轴锁扣留在轴侧环上（照旧）；双通道锁则完整留在另一端环上（两端银箍与花芯都保留、仍夹住它），直到那枚玉环自己把缺口转到本端对准松开 / 脱落 / 被消除才消失（若那枚玉环缺口本来就正对本端，消除后会立刻松开它的这一端、锁随之淡出）；不计步数，但本关最高只能得二星。'],
      ['伍', '玉星怎么算', '步数不超过最优步数且没有使用消除，得三星；步数不超过“最优步数 + 环数四分之一（至少加 2）”，得二星；其余得一星。首次通关按星级奖励 30 / 40 / 50 灵石。'],
      ['陆', '卡住时', '“撤回”可以退回上一步旋转或消除并返还消除费用（提示费用不返还）；也可在关卡卷轴里重玩本关。进度自动保存在本机。'],
    ];
    const rulesHtml = rules
      .map(
        ([no, title, text]) =>
          `<div class="jr-rule"><span class="jr-rule-no">${no}</span><div><b>${title}</b><p>${text}</p></div></div>`,
      )
      .join('');
    return `
      <div class="jr-sheet jr-help" role="dialog" aria-modal="true" aria-label="解环心法">
        <div class="jr-sheet-head">
          <div>
            <div class="jr-kicker">HOW TO PLAY</div>
            <div class="jr-sheet-title">解环心法</div>
          </div>
          <button type="button" class="jr-close" data-act="close-help" aria-label="关闭">×</button>
        </div>
        <div class="jr-rules">${rulesHtml}</div>
        <button type="button" class="jr-primary" data-act="close-help">知道了</button>
      </div>`;
  }

  private onPanelClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target === this.panelOverlay) {
      this.closePanel();
      return;
    }
    const btn = target.closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'close') {
      this.closePanel();
    } else if (act === 'close-help') {
      this.modal = 'levels';
      this.syncPanels();
    } else if (act === 'help') {
      this.modal = 'help';
      this.syncPanels();
    } else if (act === 'sound') {
      this.progress.sound = !this.progress.sound;
      this.saveProgress();
      this.sfx.setEnabled(this.progress.sound);
      if (this.progress.sound) this.sfx.play('tap');
      this.syncPanels();
    } else if (act === 'fps') {
      this.progress.showFps = !this.progress.showFps;
      this.saveProgress();
      this.resetFpsSampling();
      this.syncFpsVisibility();
      this.syncPanels();
    } else if (act === 'restart') {
      const id = this.level ? this.level.id : this.progress.currentLevel;
      this.playSound('tap');
      this.loadLevel(id);
      this.toast('已重新开始本关');
    } else if (act === 'chapter') {
      const idx = parseInt(btn.dataset.chapter || '', 10);
      if (Number.isFinite(idx)) {
        this.playSound('tap');
        this.scrollLevelsToChapter(idx, true);
      }
    } else if (act === 'level') {
      const id = parseInt(btn.dataset.id || '', 10);
      if (!id) return;
      if (btn.dataset.unlocked !== '1') {
        this.toast('通过前一关后解锁');
        this.playSound('error');
        return;
      }
      // 点的就是正在玩的这一关：收起卷轴、保留盘面进度（想重开请用「重玩本关」）
      const solved = !!(this.win && this.state && this.prepared && isSolved(this.prepared, this.state));
      if (this.level && id === this.level.id && !solved) {
        this.closePanel();
        return;
      }
      this.playSound('tap');
      this.loadLevel(id);
    }
  }

  private openLevels(): void {
    if (this.busy && this.winAt >= 0) return;
    this.playSound('tap');
    this.modal = 'levels';
    this.syncPanels();
    const close = this.panelOverlay.querySelector<HTMLElement>('.jr-close');
    if (close) close.focus({ preventScroll: true });
  }

  private closePanel(): void {
    this.playSound('tap');
    // 通关结算打开卷轴后关掉卷轴：回到结算卡，而不是停在一盘已解完的棋上
    this.modal = this.win && this.state && this.prepared && isSolved(this.prepared, this.state) ? 'win' : '';
    this.syncPanels();
    this.dirty = true;
  }

  /* ============================ HUD 同步 ============================ */

  private syncHud(): void {
    if (!this.level || !this.prepared || !this.state) return;
    const total = this.prepared.rings.length;
    const remaining = aliveCount(this.prepared, this.state);
    const key = [
      this.level.id,
      total - remaining,
      total,
      this.state.moves,
      this.par,
      this.state.boosterUsed,
      this.progress.coins,
      this.history.length > 0 ? 1 : 0,
      this.eliminating ? 1 : 0,
      this.busy ? 1 : 0,
    ].join(',');
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.plaqueText.textContent = `第 ${this.level.id} 关`;
    const chapter = PACK.chapters[this.level.chapter];
    this.plaqueSub.textContent = chapter ? chapter.name : '';
    this.coinNum.textContent = String(this.progress.coins);
    this.progressMain.textContent = `已解 ${total - remaining} / ${total} 环`;
    // 局内直接显示步数与最优步数：超过最优（或用了消除）就变红，提醒三星条件已经不满足
    const overPar = this.state.moves > this.par;
    const usedBooster = this.state.boosterUsed > 0;
    let sub = `步数 ${this.state.moves} · 最优 ${this.par}`;
    if (overPar) sub = `步数 ${this.state.moves} · 已超最优 ${this.par}`;
    else if (usedBooster) sub = `步数 ${this.state.moves} · 已用消除`;
    this.progressSub.textContent = sub;
    this.progressSub.classList.toggle('over', overPar || usedBooster);
    this.undoBtn.disabled = this.history.length === 0;
    this.undoSub.textContent = this.history.length > 0 ? '上一步' : '暂无可撤';
    this.elimBtn.classList.toggle('active', this.eliminating);
    this.elimBtn.classList.toggle('disabled', !this.eliminating && this.progress.coins < ELIMINATE_COST);
    this.elimName.textContent = this.eliminating ? '取消' : '消除';
    this.hintBtn.classList.toggle('disabled', this.progress.coins < HINT_COST);
  }
}
