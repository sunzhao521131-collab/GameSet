import * as THREE from 'three';
import { createStat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import {
  GROUND_Y,
  LEVEL_COUNT,
  LEVEL_NAMES,
  LEVELS,
  SCENES_PER_LEVEL,
  STARS_PER_LEVEL,
  LEVEL_SOLUTIONS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  findLevelIndex,
  levelById,
  levelIdOf,
  type DiscDef,
  type LevelDef,
  type RedRopeDef,
  type Relay22Def,
  type SolutionAction,
  type TutorialDef,
  type Vec2,
} from './levels';
import {
  CanvasRenderer,
  TRAIL_LIFE,
  sampleRope,
  type BalloonRuntime,
  type Banner,
  type BlowerRuntime,
  type CameraBounds,
  type ChainLogRuntime,
  type CoverRuntime,
  type DrawState,
  type ExtraCandyRuntime,
  type FlashKind,
  type FloatText,
  type HintGuide,
  type LevelStatus,
  type LogChainRuntime,
  type LogRuntime,
  type MoverRuntime,
  type Particle,
  type PatrolRuntime,
  type Phase,
  type PlankRuntime,
  type Remnant,
  type RopeRuntime,
  type RotoRuntime,
  type StarRuntime,
  type TrailPoint,
  isLevelArtSettled,
  preloadLevelArt,
} from './render';

// ---------- 物理与判定常量 ----------
const FIXED_STEP = 1 / 120;
// dt 上限 0.05s = 6 个物理子步：低帧率/手机重渲染下也保持物理实时推进，避免演示与手动时序漂移
const MAX_SUBSTEPS = 6;
const GRAVITY = 1900;
const ROPE_K = 180;
const ROPE_C = 8;
const MAX_STRETCH = 1.35;
const CANDY_RADIUS = 27;
const AIR_DAMPING = 0.08;
const MAX_SPEED = 1600;
const STAR_PICK_RADIUS = 46;
const MOUTH_RADIUS = 54;

// 1-22 真实物理常量
const RELAY22_G = 1900;
const RELAY22_SUBSTEPS = 4;
const RELAY22_RESTITUTION = 0.12;
const RELAY22_CANDY_R = 26;
const RELAY22_MU_CANDY_TOP = 0.112;
const RELAY22_MU_CANDY_BOTTOM = 0.3;
const RELAY22_MU_LOG_PLANK = 0.6;

// 1-23 真实物理常量
const CRADLE23_G = 1200;
const CRADLE23_SUBSTEPS = 4;
const CRADLE23_WIND_SPEED = 520;
const CRADLE23_WIND_GAIN = 7;
const CRADLE23_AIR_DRAG = 12;
const CRADLE23_BLOW_SEC = 0.6;
const CRADLE23_BLOWER_COOLDOWN = 0.95;
const CRADLE23_PLANK_LEN = 174;
const CRADLE23_PLANK_COM = 70;
const CRADLE23_PLANK_DAMP = 2.2;
const CRADLE23_CANDY_R = 26;
const CRADLE23_LEAF_HALF_THICK = 10;

// 1-24 真实物理常量
const CLAW24_G = 1600;
const CLAW24_WIND_ACC = 2100;
const CLAW24_SUBSTEPS = 4;
const CLAW24_CANDY_R = 26;
const CLAW24_ROPE_LEN = 190;
const CLAW24_ROTO_SPEED = 460;
const CLAW24_CANDY_REST = 0.1;
const CLAW24_LOG_REST = 0.06;
const CLAW24_RELEASE_VX = 0;

// 气球（净升力加速度作用在 0.3 质量的气球上；绳为不可伸长距离约束）
const BALLOON_MASS = 0.3;
const BALLOON_MAX_SPEED = 1900;
const ANCHOR_REST = 0.82;
const ANCHOR_MIN_BOUNCE = 240;
const BALLOON_COOLDOWN = 0.06;
// 锚定气球（1-8）：受浮力沿绳长圆摆动，强阻尼 + 限速避免绳端抖动；气球互撞软弹性
const ANCHOR_AIR_DAMPING = 8;
const ANCHOR_SPRING = 65;
const ANCHOR_MAX_SPEED = 1200;
const BALLOON_PAIR_REST = 0.15;

// 第 2 章 v2：圆木盘质量（约 2.5×糖果）、碰撞与运动参数
const LOG_MASS = 2.5;
const LOG_REST = 0.05;
const LOG_FRICTION = 0.35;
const LOG_ROPE_K = 120;
const LOG_ROPE_C = 10;
const MOUTH_RED_FRICTION = 0.1;
const MOUTH_RED_REST = 0.05;
// 1-12 动态圆木链 + 团仔下落（Roto 携带团仔）
// 团仔碰撞半径 46（世界直径≈90，与圆木盘直径 80 接近）
const OM_NOM_RADIUS = 46;
// 半链链节约束：每轮位置修正比例 / 求解迭代 / 空气阻尼 / 限速 / 释放外推初速
const CHAIN_LINK_SOFT = 0.45;
const CHAIN_SOLVE_ITERS = 4;
const CHAIN_LOG_AIR = 1.4;
const CHAIN_LOG_MAX_SPEED = 1100;
const CHAIN_RELEASE_PUSH = 260;
const CHAIN_OM_INV_LOG = 2.6;
const CHAIN_OM_REST = 0.05;
const CHAIN_OM_FRICTION = 0.15;
const CHAIN_SETTLE_TIME = 0.8;
const CHAIN_RELEASE_TIMEOUT = 6.0;
const DROP_CANDY_COOLDOWN = 0.15;
const INFINITE_INVENTORY = 99;

// HUD 道具：魔法手 / 时间冻结 / 气球 / 额外糖果（每次尝试重置；99 表示 ∞）
const HAND_DURATION = 3.0;
const HAND_GRAB_RADIUS = 120;
const HAND_MIN_X = 36;
const HAND_MIN_Y = 36;
const HAND_MAX_Y = 1130;
const FREEZE_DURATION = 4.0;
const DEFAULT_INVENTORY_HANDS = 1;
const DEFAULT_INVENTORY_FREEZES = 1;
const DEFAULT_INVENTORY_BALLOONS = 3;
const DEFAULT_INVENTORY_CANDIES = 1;

// 绳吊木板 / 托举木板：等效角加速度 = PLANK_ACCEL / L * cos(自由端角度)
const PLANK_ACCEL = 240;
const PLANK_DAMP = 0.9;
const PLANK_MAX_ANGLE = 1.5;
// 1-8 托举木板：只破一侧托举气球后木板绕另一端倾斜，倾到该角度便从剩余气球上滑落
const SUPPORT_SLIP_ANGLE = 0.505;
const PLANK_REST = 0.06;
const PLANK_FRICTION = 1.5;

// 1-7 气球柱托板平衡（balloonDeck）：木板架在左右两列最上层存活气球上，随破球重排/倾斜；
// 一侧无气球后绕剩余支撑下摆，最终斜靠底部碗叶
const DECK_ALONG_OFFSET = -6.5;
const DECK_SPRING_K = 196;
const DECK_SPRING_C = 28;
const DECK_SWING_DAMP = 0.4;
const DECK_SWING_MAX_TIME = 0.28;
const DECK_SWING_STOP_MARGIN = 0.12;
const DECK_LEAN_TIME = 0.18;
const DECK_REST_ANGLE = 0.76;
const DECK_STICK_GAP = 6;

// 叶片平台：胶囊碰撞
const LEAF_REST = 0.05;
const LEAF_FRICTION = 0.4;

// 1-16 真实物理：吊绳为不可伸长的最大长度约束（不做向内弹簧加速，避免能量注入）；
// 径向阻尼只在 dist >= l0 且径向速度向外时耗散；空气阻尼、左下吹风壶推动团仔沿叶速度
const HANG16_ROPE_C = 45;
const HANG16_AIR_DAMPING = 0.12;
const HANG16_OM_SPEED = 210;

// 1-17 真实物理：双气球独立浮力 + 最大长度绳约束（无向内弹簧）+ 蓝壶真实风场
// 质量/升力：气球不单独施加自身重力，`lift` 是「浮力 - 自身重力」的净向上加速度（净升力 force = mass * lift）。
// 每球净升力必须 = 全链重量的一半 = (糖果 1.0 + 上圆木 2.2 + 下圆木 3.2) * 1900 / 2 = 6080（力），
// 加速度 = 6080 / 0.5 = 12160；双球时 2 * 6080 = 12160 恰好托住整链（含下圆木），
// 破一颗后剩余链（糖果 1.0 + 上圆木 2.2 = 3.2，重 6080）也被剩余一球 6080 恰好中性，
// 不再持续上飘/下坠，只受风场与阻尼/绳约束移动；下圆木首次破球冲击后弱连接脱开坠落
const BLOW17_BALLOON_MASS = 0.5;
const BLOW17_CANDY_MASS = 1.0;
const BLOW17_UPPER_MASS = 2.2;
const BLOW17_LOWER_MASS = 3.2;
const BLOW17_BALLOON_LIFT =
  ((BLOW17_CANDY_MASS + BLOW17_UPPER_MASS + BLOW17_LOWER_MASS) * GRAVITY) / 2;
const BLOW17_BALLOON_NET_UP = BLOW17_BALLOON_LIFT / BLOW17_BALLOON_MASS;
const BLOW17_DAMPING = 2.8;
const BLOW17_WIND_SCALE = 0.25;
const BLOW17_SOLVE_ITERS = 4;
const BLOW17_CANDY_RADIUS = 27;
const BLOW17_MAX_SPEED = 1600;
const BLOW17_OM_BODY_CX = 770;
const BLOW17_OM_BODY_CY = 730;
const BLOW17_OM_BODY_R = 42;

// 1-9 吊盖掉落动画
const COVER_FALL_TIME = 1.15;
// 第 40 轮 1-9 原版 cover：木墩被撞落后，气球拉木板右端上升并竖挂露出团仔
const COVER_LIFT_TIME = 1.8;
const COVER_LIFT_RISE = 345;
const COVER_LOG_KNOCK_VX = -460;
const COVER_LOG_KNOCK_VY = -40;
const COVER_LOG_GRAVITY = 1500;

// 切绳判定同时按 CSS 像素设下限，保证手机横屏 844×390 也能可靠划断
const MIN_SWIPE = 8;
const CUT_TOLERANCE = 14;
const MIN_SWIPE_CSS = 6;
const CUT_TOLERANCE_CSS = 12;
const CUT_TAIL_TIME = 0.35;
const MAX_PARTICLES = 120;
const MAX_FLOATS = 6;
const MAX_ATTEMPTS = 5;
const INTRO_TIME = 1.0;
const WIN_TIME = 2.8;
const FAIL_TIME = 1.0;
const EMPTY_TIME = 0.6;
const SHAKE_TIME = 0.32;
const FLASH_TIME = 0.32;
const HINT_DURATION = 6.0;
/** 演示：动作后的引导残影演示时长（首步零预展，保证与已验证解法时序一致） */
const DEMO_LEAD_IN = 0;
/** 动作后的短暂留白（对齐原 CDP 回归脚本每步后的 45ms 采样间隔） */
const DEMO_ACTION_GAP = 0.05;
const DEMO_GHOST_TIME = 0.38;
const DEMO_MAX_IDLE = 60;
const DEMO_POINTER_ID = 98765;
const OUT_LEFT = -60;
const OUT_RIGHT = STAGE_WIDTH + 60;
const OUT_TOP = -400;
const PROGRESS_KEY = 'gameset:candy-rope-2-replica:progress';
const CONFETTI_COLORS = [0, 1, 2, 3, 5] as const;
const TAU = Math.PI * 2;

// 选关弹层：第 1 章 × 10 关（中性章节名）
const CHAPTER_TITLES = ['林间树屋', '沙漠大坝'] as const;
const GRID_ICON_SVG =
  '<svg class="cr-levels-btn-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">' +
  '<rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.4" fill="currentColor"/>' +
  '<rect x="9" y="1.5" width="5.5" height="5.5" rx="1.4" fill="currentColor" opacity=".72"/>' +
  '<rect x="1.5" y="9" width="5.5" height="5.5" rx="1.4" fill="currentColor" opacity=".72"/>' +
  '<rect x="9" y="9" width="5.5" height="5.5" rx="1.4" fill="currentColor"/>' +
  '</svg>';
const LOCK_ICON_SVG =
  '<svg class="cr-level-lock-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true" focusable="false">' +
  '<path d="M4.2 6V4.4a2.8 2.8 0 0 1 5.6 0V6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
  '<rect x="2.4" y="6" width="9.2" height="6.2" rx="1.6" fill="currentColor"/>' +
  '</svg>';
const HINT_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12 3.2a6.1 6.1 0 0 0-3.6 11c.6.5.9 1.1 1 1.8h5.2c.1-.7.4-1.3 1-1.8A6.1 6.1 0 0 0 12 3.2z"/>' +
  '<path d="M9.6 18.4h4.8M10.4 20.8h3.2"/>' +
  '<path d="M12 12.6l1.8-1.9M12 12.6l-1.5-1.5"/>' +
  '<path d="M12 1.2v1.1M4.9 3.6l.8.8M19.1 3.6l-.8.8"/>' +
  '</g></svg>';
const BALLOON_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<path d="M12 2.6c-3.8 0-6.6 3-6.6 6.7 0 2.8 1.7 5.2 3.8 6.3l.4 1.7h4.8l.4-1.7c2.1-1.1 3.8-3.5 3.8-6.3 0-3.7-2.8-6.7-6.6-6.7z" fill="currentColor"/>' +
  '<path d="M9.6 19.2h4.8M10.4 21.6h3.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
  '<path d="M9.4 8.4c.3-1.4 1.2-2.4 2.5-2.8" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';
const HAND_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<path d="M7.4 12.6V7.2a1.3 1.3 0 0 1 2.6 0v3.6V4.6a1.3 1.3 0 0 1 2.6 0v6.2V4a1.3 1.3 0 0 1 2.6 0v6.8V5.4a1.3 1.3 0 0 1 2.6 0v8.2c0 3.9-2.5 6.6-6.3 6.6-2.8 0-4.8-1.4-6.1-3.9l-1.8-3.5a1.35 1.35 0 0 1 2.4-1.3l1.4 1.1z" fill="currentColor"/>' +
  '</svg>';
const FREEZE_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8"/>' +
  '<path d="M12 6.2l-2.2-2.2M12 6.2l2.2-2.2M12 17.8l-2.2 2.2M12 17.8l2.2 2.2"/>' +
  '<path d="M6.4 9.4L3.5 9.9M6.4 14.6l-2.9-.5M17.6 9.4l2.9.5M17.6 14.6l2.9-.5"/>' +
  '</g></svg>';
const CANDY_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<circle cx="12" cy="12" r="8.4" fill="currentColor" opacity=".2"/>' +
  '<path d="M12 3.6a8.4 8.4 0 1 1-5.9 2.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
  '<path d="M12 7.4a4.6 4.6 0 1 0 3.9 2.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
  '<circle cx="12" cy="12" r="1.6" fill="currentColor"/>' +
  '</svg>';
const DEMO_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
  '<path d="M9.6 7.8l7 4.2-7 4.2z" fill="currentColor"/>' +
  '</svg>';
const STOP_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
  '<rect x="9" y="9" width="6" height="6" rx="1.4" fill="currentColor"/>' +
  '</svg>';
const RESTART_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M20 12a8 8 0 1 1-2.35-5.65"/>' +
  '<path d="M20 3.8v4.6h-4.6"/>' +
  '</g></svg>';
/** 1-8 道具气球教学：指向底部气球按钮的原创向下手形 */
const ITEM_TIP_HAND_SVG =
  '<svg viewBox="0 0 36 44" aria-hidden="true" focusable="false">' +
  '<g fill="#ffe9b8" stroke="#4a2c17" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M9 5.5h18a3 3 0 0 1 3 3v9.5a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8V8.5a3 3 0 0 1 3-3z"/>' +
  '<rect x="13" y="20" width="10" height="21" rx="5"/>' +
  '<path d="M27.5 11.5c2.4-.4 4.3 1 4.8 3.2l.5 2.4" fill="none"/>' +
  '</g>' +
  '<path d="M13 9.5h10" fill="none" stroke="#4a2c17" stroke-width="2" stroke-linecap="round" opacity=".4"/>' +
  '</svg>';

type FailReason = 'ground' | 'out';

/** 1-14 专用：双气球+糖果+双圆木盘悬挂摆动状态 */
interface Swing14Runtime {
  phase: 'idle' | 'drift' | 'hover' | 'fall' | 'failed';
  t: number;
  fallT: number;
  remain: number;
  targetMouth: boolean;
  remStartX: number;
  remStartY: number;
  logs: {
    x0: number;
    y0: number;
    rx: number;
    ry: number;
    r: number;
    t: number;
    settled: boolean;
    cut: boolean;
    vx: number;
    vy: number;
    gone: boolean;
    ang0: number;
    ang: number;
    angVel: number;
  }[];
}

interface Cradle15DebrisRuntime {
  kind: 'board' | 'column' | 'hinge';
  x0: number;
  y0: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rot0: number;
  rot: number;
  restX: number;
  restY: number;
  restRot: number;
  t: number;
  settled: boolean;
}

interface Cradle15Runtime {
  stage: 'idle' | 'swing' | 'release' | 'ride' | 'won' | 'failed';
  ropesCut: [boolean, boolean];
  pivotX: number;
  pivotY: number;
  delta: number;
  /** 空载（idle）摆角/角速度：正=秋千向右倾，单位 rad / rad/s */
  swayAngle: number;
  swayVel: number;
  swingFrom: number;
  swingTo: number;
  swingT: number;
  /** 第一刀瞬间团仔位置，摆动阶段以此点为基准旋转，避免切绳时瞬移 */
  swingBaseX: number;
  swingBaseY: number;
  broken: boolean;
  omX: number;
  omY: number;
  cutRope: number;
  releasePts: { x: number; y: number }[];
  releaseT: number;
  rideT: number;
  debris: Cradle15DebrisRuntime[];
}

interface Hang16Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  cut: [boolean, boolean, boolean];
  omX: number;
  omY: number;
  /** 团仔沿 omPath 的进度 0..1（仅左下吹风壶吹风时推进） */
  omT: number;
  /** 每根吊绳初始长度（锚点 → candyStart） */
  ropeLen: [number, number, number];
}

interface Blow17BalloonRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  popped: boolean;
  /** 自由状态净向上加速度（px/s²） */
  lift: number;
}

interface Blow17LogRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  r: number;
  attached: boolean;
  gone: boolean;
}

interface Blow17Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  /** 首次真实动作（破球/吹风）前冻结物理，保持初始构图稳定 */
  active: boolean;
  balloons: [Blow17BalloonRuntime, Blow17BalloonRuntime];
  candy: { x: number; y: number; vx: number; vy: number; rot: number };
  upper: Blow17LogRuntime;
  lower: Blow17LogRuntime;
  /** 初始绳长（气球→糖果 ×2、糖果→上圆木、上圆木→下圆木） */
  ropeLen: { balloons: [number, number]; candyUpper: number; upperLower: number };
  omX: number;
  omY: number;
  t: number;
  candyEaten: boolean;
}

type Relay18Carrier = 'rotoA' | 'rotoB' | null;
type Relay18OmState = 'leaf' | 'falling' | 'carried' | 'bowl' | 'failed';

interface Relay18Runtime {
  stage: 'idle' | 'relay' | 'won' | 'failed';
  ropesCut: [boolean, boolean];
  logX: number;
  logY: number;
  logVx: number;
  logVy: number;
  logRot: number;
  logGone: boolean;
  logCarriedBy: Relay18Carrier;
  candyX: number;
  candyY: number;
  candyVx: number;
  candyVy: number;
  candyCarriedBy: Relay18Carrier;
  candyRest: boolean;
  /** 刚被 Roto A 在左端放下时的防重抓冷却（秒） */
  candyCatchCooldown: number;
  omX: number;
  omY: number;
  omVx: number;
  omVy: number;
  omState: Relay18OmState;
  omCarriedBy: Relay18Carrier;
  /** 刚被 Roto B 放下时的短暂防重抓冷却 */
  omCatchCooldown: number;
  rotoAX: number;
  rotoAY: number;
  rotoADist: number;
  rotoADir: number;
  rotoBX: number;
  rotoBY: number;
  rotoBDist: number;
  rotoBDir: number;
  rotoACarrying: boolean;
  rotoBCarrying: boolean;
  t: number;
  candyEaten: boolean;
  leaving: boolean;
  /** 糖果落进空碗而团仔仍在叶台的累计时间 */
  emptyBowlT: number;
}

interface Lift20Runtime {
  stage: 'idle' | 'rise' | 'hover' | 'carry' | 'won' | 'failed';
  ropeCut: boolean;
  blown: boolean;
  blowT: number;
  candyX: number;
  candyY: number;
  riseT: number;
  carryT: number;
  balloonsAlive: boolean[];
  balloonPopT: number[];
  balloonX: number[];
  balloonY: number[];
  candyVx: number;
  candyVy: number;
  balloonVx: number[];
  balloonVy: number[];
  blowerUntil: number;
  omX: number;
  omY: number;
  omCelebrate: boolean;
  rotoX: number;
  rotoY: number;
  rotoPatrolDist: number;
  rotoPatrolDir: number;
  rotoDir: number;
  rotoCarrying: boolean;
  rotoCarryT: number;
  t: number;
  candyEaten: boolean;
  leaving: boolean;
}

interface Net21Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  balloonsAlive: boolean[];
  balloonX: number[];
  balloonY: number[];
  balloonVx: number[];
  balloonVy: number[];
  logsX: number[];
  logsY: number[];
  logsVx: number[];
  logsVy: number[];
  logsRot: number[];
  logsRotV: number[];
  logsR: number[];
  logsGone: boolean[];
  ropesCut: boolean[];
  logsFalling: boolean[];
  logsT: number[];
  candyDetached: boolean;
  candyX: number;
  candyY: number;
  candyVx: number;
  candyVy: number;
  carryT: number;
  omX: number;
  omY: number;
  omCelebrate: boolean;
  t: number;
  candyEaten: boolean;
  leaving: boolean;
}

interface Cradle23Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  ropesCut: [boolean, boolean];
  candyX: number;
  candyY: number;
  candyVx: number;
  candyVy: number;
  candyRot: number;
  plankAngle: number;
  plankOmega: number;
  plankTilt: number;
  omX: number;
  omY: number;
  t: number;
  blowLT: number;
  blowRT: number;
  blowerCoolUntil: [number, number];
  candyEaten: boolean;
  leaving: boolean;
  omCelebrate: boolean;
}

interface Claw24Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  ropeCut: boolean;
  blown: boolean;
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
  blowT: number;
  candyEaten: boolean;
  leaving: boolean;
  omCelebrate: boolean;
}

interface Relay22Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  ropesCut: [boolean, boolean];
  rotoAS: number;
  rotoADir: number;
  rotoAX: number;
  rotoAY: number;
  rotoBS: number;
  rotoBDir: number;
  rotoBX: number;
  rotoBY: number;
  candyX: number;
  candyY: number;
  candyVx: number;
  candyVy: number;
  candyRot: number;
  candyAngVel: number;
  candyCarrier: 'A' | 'B' | null;
  logX: number;
  logY: number;
  logVx: number;
  logVy: number;
  logRot: number;
  logAngVel: number;
  logCarrier: 'B' | null;
  logGone: boolean;
  logResting: boolean;
  carryVisitedLeft: boolean;
  omX: number;
  omY: number;
  t: number;
  catchCooldown: number;
  candyEaten: boolean;
  leaving: boolean;
  omCelebrate: boolean;
}

type Carry19RotoPhase =
  | 'idle'
  | 'toTrack'
  | 'patrol'
  | 'toLog'
  | 'carryLog'
  | 'toCandy'
  | 'carryCandy'
  | 'done';

type Carry19Carrier = 'roto' | null;

interface Carry19Piece {
  kind: 'beam' | 'roof' | 'base';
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
}

interface Carry19Runtime {
  stage: 'idle' | 'active' | 'won' | 'failed';
  ropeCut: boolean;
  candyX: number;
  candyY: number;
  candyVx: number;
  candyVy: number;
  candyRot: number;
  candyCarriedBy: Carry19Carrier;
  candyResting: boolean;
  swayX: number;
  swayY: number;
  swayVx: number;
  swayVy: number;
  logX: number;
  logY: number;
  logVx: number;
  logVy: number;
  logRot: number;
  logAngVel: number;
  logCarriedBy: Carry19Carrier;
  logResting: boolean;
  logGone: boolean;
  houseIntact: boolean;
  pieces: Carry19Piece[];
  balloonX: number;
  balloonY: number;
  balloonVx: number;
  balloonVy: number;
  balloonFree: boolean;
  balloonReleased: boolean;
  balloonPopped: boolean;
  balloonGone: boolean;
  balloonWobbleT: number;
  rotoX: number;
  rotoY: number;
  rotoVx: number;
  rotoVy: number;
  rotoTargetX: number;
  rotoTargetY: number;
  rotoPhase: Carry19RotoPhase;
  rotoDist: number;
  rotoDir: number;
  rotoCarrying: 'log' | 'candy' | null;
  rotoLogDone: boolean;
  carryDist: number;
  carryPts: { x: number; y: number }[];
  omX: number;
  omY: number;
  omCelebrate: boolean;
  t: number;
  candyEaten: boolean;
}

interface Carry19PieceSnapshot {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly rot: number;
  readonly halfLen: number;
  readonly radius: number;
  readonly resting: boolean;
  readonly gone: boolean;
}

interface Carry19Snapshot {
  readonly stage: string;
  readonly ropeCut: boolean;
  readonly candy: {
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly carriedBy: Carry19Carrier;
    readonly resting: boolean;
  };
  readonly roto: {
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly targetX: number;
    readonly targetY: number;
    readonly carrying: boolean;
    readonly carryKind: 'log' | 'candy' | null;
    readonly phase: string;
  };
  readonly log: {
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly r: number;
    readonly carriedBy: Carry19Carrier;
    readonly resting: boolean;
    readonly gone: boolean;
  };
  readonly house: {
    readonly intact: boolean;
    readonly pieces: readonly Carry19PieceSnapshot[];
  };
  readonly balloon: {
    readonly popped: boolean;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly r: number;
    readonly free: boolean;
    readonly released: boolean;
    readonly gone: boolean;
  };
  readonly om: { readonly x: number; readonly y: number };
  readonly mouth: { readonly x: number; readonly y: number; readonly r: number };
  readonly candyEaten: boolean;
  readonly stars: number;
  readonly starsCollected: readonly boolean[];
}

interface Progress {
  version: 2;
  unlocked: number;
  stars: Record<string, number>;
  /** 上次游玩关卡（1..LEVEL_COUNT），用于启动/重开时恢复 */
  lastPlayed: number;
}

/** waitFor 条件表达式使用的只读状态快照（与关卡解法脚本约定一致） */
interface HintSnapshot {
  readonly candy: { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number };
  readonly stars: readonly { readonly collected: boolean }[];
  readonly swingPhase: number;
  readonly swingLog: readonly { readonly x: number; readonly y: number }[];
  readonly cradle: {
    readonly ropesCut: readonly boolean[];
    readonly stage: string;
    readonly omX: number;
    readonly omY: number;
    readonly broken: boolean;
    readonly swayAngle: number;
    readonly swayVel: number;
  } | null;
  readonly hang: {
    readonly cut: readonly boolean[];
    readonly stage: string;
    readonly om: { readonly x: number; readonly y: number };
    readonly candyEaten: boolean;
  } | null;
  readonly blow17: {
    readonly stage: string;
    readonly active: boolean;
    readonly popped: readonly boolean[];
    readonly balloons: readonly {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly r: number;
      readonly popped: boolean;
      readonly lift: number;
    }[];
    readonly candy: { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number };
    readonly logs: readonly {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly r: number;
      readonly attached: boolean;
      readonly gone: boolean;
    }[];
    readonly upperLog: { readonly x: number; readonly y: number; readonly gone: boolean };
    readonly lowerLog: { readonly x: number; readonly y: number; readonly gone: boolean };
    readonly om: { readonly x: number; readonly y: number };
    readonly blowers: readonly {
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly radius: number;
      readonly blowing: boolean;
      readonly ready: boolean;
    }[];
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
  } | null;
  readonly relay18: {
    readonly stage: string;
    readonly ropesCut: readonly boolean[];
    readonly rotoA: { readonly x: number; readonly y: number; readonly dir: number; readonly carrying: boolean };
    readonly rotoB: { readonly x: number; readonly y: number; readonly dir: number; readonly carrying: boolean };
    readonly om: {
      readonly x: number;
      readonly y: number;
      readonly state: string;
      readonly carriedBy: string | null;
    };
    readonly candy: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly carriedBy: string | null;
    };
    readonly log: {
      readonly x: number;
      readonly y: number;
      readonly carriedBy: string | null;
      readonly gone: boolean;
    };
    readonly candyEaten: boolean;
    readonly stars: number;
  } | null;
  readonly carry19: Carry19Snapshot | null;
  readonly lift20: {
    readonly stage: string;
    readonly ropeCut: boolean;
    readonly blown: boolean;
    readonly balloonsAlive: readonly boolean[];
    readonly candy: { readonly x: number; readonly y: number };
    readonly om: { readonly x: number; readonly y: number };
    readonly roto: { readonly x: number; readonly y: number };
    readonly candyEaten: boolean;
    readonly stars: number;
  } | null;
  readonly net21: {
    readonly stage: string;
    readonly balloonsAlive: readonly boolean[];
    readonly ropesCut: readonly boolean[];
    readonly candy: { readonly x: number; readonly y: number };
    readonly logs: readonly { readonly x: number; readonly y: number; readonly gone: boolean }[];
    readonly om: { readonly x: number; readonly y: number };
    readonly candyEaten: boolean;
    readonly stars: number;
  } | null;
  readonly relay22: {
    readonly stage: string;
    readonly ropesCut: readonly boolean[];
    readonly ropeSegs: readonly {
      readonly rope: number;
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }[];
    readonly rotoA: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly trackS: number;
      readonly dir: number;
    };
    readonly rotoB: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly trackS: number;
      readonly dir: number;
    };
    readonly rotoAHome: { readonly x: number; readonly y: number };
    readonly rotoBHome: { readonly x: number; readonly y: number };
    readonly candy: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly carrier: 'A' | 'B' | null;
      readonly candyCarrier: 'A' | 'B' | null;
    };
    readonly log: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly resting: boolean;
      readonly gone: boolean;
      readonly carrier: 'B' | null;
    };
    readonly om: { readonly x: number; readonly y: number };
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
    readonly t: number;
  } | null;
  readonly cradle23: {
    readonly stage: string;
    readonly ropesCut: readonly boolean[];
    readonly ropeSegs: readonly {
      readonly rope: number;
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }[];
    readonly plankTilt: number;
    readonly candy: { readonly x: number; readonly y: number };
    readonly om: { readonly x: number; readonly y: number };
    readonly blowers: readonly {
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly blowing: boolean;
    }[];
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
  } | null;
  readonly claw24: {
    readonly stage: string;
    readonly ropeCut: boolean;
    readonly blown: boolean;
    readonly ropeSeg: { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number } | null;
    readonly log: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly rot: number;
      readonly unlocked: boolean;
    };
    readonly candy: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly rot: number;
      readonly carried: boolean;
    };
    readonly roto: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly dir: number;
      readonly targetX: number;
      readonly moving: boolean;
    };
    readonly om: { readonly x: number; readonly y: number };
    readonly blowers: readonly {
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly blowing: boolean;
    }[];
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
    readonly t: number;
    readonly blowT: number;
  } | null;
  readonly planks: readonly {
    readonly knocked: boolean;
    readonly settled: boolean;
    readonly rotating: boolean;
    readonly falling: boolean;
    readonly leftCut: boolean;
    readonly rightCut: boolean;
    readonly angle: number;
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
  }[];
  readonly balloons: readonly {
    readonly alive: boolean;
    readonly attach: string;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly radius: number;
  }[];
  readonly covers: readonly { readonly active: boolean; readonly falling: boolean }[];
  readonly roto: {
    readonly mode: 'omNom' | 'candy' | 'carrier';
    readonly x: number;
    readonly y: number;
    readonly carrying: boolean;
    readonly released: boolean;
    readonly omFalling: boolean;
    readonly leaving: boolean;
    readonly omX: number;
    readonly omY: number;
    readonly omVx: number;
    readonly omVy: number;
    readonly omNomDx: number;
    readonly omNomDy: number;
    readonly carryFromStart: boolean;
    readonly dropRadius: number;
    readonly candyX: number;
    readonly candyY: number;
    readonly state: string;
    readonly dir: number;
    readonly toFlying: boolean;
    readonly logX: number;
    readonly logY: number;
    readonly logR: number;
    readonly logRot: number;
    readonly logHeld: boolean;
    readonly logCarryDy: number;
    readonly carrierPath: readonly { readonly x: number; readonly y: number }[];
    readonly carrierGrabX: number;
    readonly carrierGrabY: number;
    readonly carrierEndX: number;
    readonly carrierEndY: number;
    readonly carrierT: number;
    readonly carrierCandyRopeCut: boolean;
    readonly carrierLogCut: boolean;
    readonly carrierLogFalling: boolean;
    readonly carrierLogGone: boolean;
    readonly carrierCandyOnLog: boolean;
    readonly carrierCandyDropped: boolean;
    readonly carrierCandyRollOffT: number;
  } | null;
  readonly ropes: readonly { readonly cut: boolean }[];
  readonly redRopes: readonly { readonly active: boolean }[];
  readonly mouth: { readonly x: number; readonly y: number };
  readonly clovers: readonly { readonly collected: boolean }[];
  readonly movers: readonly { readonly x: number; readonly y: number }[];
  readonly logs: readonly { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number }[];
  readonly chains: readonly {
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly r: number;
    readonly active: boolean;
  }[];
  readonly chainStates: readonly {
    readonly active: boolean;
    readonly cutSegments: readonly boolean[];
  }[];
  readonly candyEaten: boolean;
  readonly phase: string;
  readonly extraCandies: readonly { readonly x: number; readonly y: number }[];
  readonly inventoryBalloons: number;
  readonly balloonArmed: boolean;
  readonly spareAvailable: boolean;
  readonly spareUsed: boolean;
  readonly physicsTime: number;
}

interface LeafSegment {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly r: number;
  readonly friction?: number;
  readonly restitution?: number;
  readonly oneWayTop?: boolean;
}

type DeckMode = 'two' | 'swing' | 'lean' | 'free';

/** 1-7 气球托板木板运行时状态（独立于 PlankRuntime 的几何端点，便于渲染层复用） */
interface DeckPlankState {
  readonly left: readonly number[];
  readonly right: readonly number[];
  mode: DeckMode;
  cx: number;
  cy: number;
  theta: number;
  vx: number;
  vy: number;
  omega: number;
  pivotX: number;
  pivotY: number;
  pivotAlong: number;
  swingTime: number;
  swingSide: 'left' | 'right' | null;
  fromCx: number;
  fromCy: number;
  fromTheta: number;
  restCx: number;
  restCy: number;
  restTheta: number;
  leanTime: number;
}

interface CloverRuntime {
  readonly x: number;
  readonly y: number;
  collected: boolean;
  readonly phase: number;
}

interface BlowerState extends BlowerRuntime {
  blowing: boolean;
  readonly reach: number;
  readonly halfWidth: number;
  readonly force: number;
  readonly duration: number;
  blowUntil: number;
  cooldownUntil: number;
  tapped: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function loadProgress(): Progress {
  const fallback: Progress = { version: 2, unlocked: 1, stars: {}, lastPlayed: 1 };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return fallback;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return fallback;
    const obj = data as { unlocked?: unknown; stars?: unknown; lastPlayed?: unknown };
    const unlockedRaw =
      typeof obj.unlocked === 'number' && Number.isFinite(obj.unlocked) ? Math.floor(obj.unlocked) : 1;
    const unlocked = clamp(unlockedRaw, 1, LEVEL_COUNT);
    const lastPlayedRaw =
      typeof obj.lastPlayed === 'number' && Number.isFinite(obj.lastPlayed)
        ? Math.floor(obj.lastPlayed)
        : 1;
    const lastPlayed = clamp(lastPlayedRaw, 1, LEVEL_COUNT);
    const rawStars =
      typeof obj.stars === 'object' && obj.stars !== null && !Array.isArray(obj.stars)
        ? (obj.stars as Record<string, unknown>)
        : null;
    const stars: Record<string, number> = {};
    if (rawStars) {
      for (const [key, value] of Object.entries(rawStars)) {
        const id = Number(key);
        if (!Number.isInteger(id) || id < 1 || id > LEVEL_COUNT) continue;
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        const count = clamp(Math.floor(value), 0, STARS_PER_LEVEL);
        if (count > 0) stars[String(id)] = count;
      }
    }
    return { version: 2, unlocked, stars, lastPlayed };
  } catch {
    return fallback;
  }
}

function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // 隐私模式下可能写不进去，忽略即可
  }
}

const TUTORIAL_KEY = 'gameset:candy-rope-2-replica:tutorials';

function loadTutorialMastered(): Set<string> {
  try {
    const raw = localStorage.getItem(TUTORIAL_KEY);
    if (!raw) return new Set();
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return new Set();
    const set = new Set<string>();
    for (const item of data) if (typeof item === 'string' && item.length > 0) set.add(item);
    return set;
  } catch {
    return new Set();
  }
}

function saveTutorialMastered(set: Set<string>): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify([...set]));
  } catch {
    // 隐私模式下忽略
  }
}

/** 读取 URL 查询参数 ?level=1-3（兼容 hash 内 ?level=...）；返回顺序 id 或 null */
function parseRequestedLevel(): number | null {
  try {
    let raw = new URLSearchParams(window.location.search).get('level');
    if (!raw) {
      const hash = window.location.hash;
      const q = hash.indexOf('?');
      if (q >= 0) raw = new URLSearchParams(hash.slice(q + 1)).get('level');
    }
    return raw ? findLevelIndex(raw) : null;
  } catch {
    return null;
  }
}

/** 桌面 ?layout=landscape 回退旧版全屏横向舞台（用于 L01..L24.png 1:1 对照/旧回归） */
function parseLayoutLandscape(): boolean {
  try {
    let raw = new URLSearchParams(window.location.search).get('layout');
    if (!raw) {
      const hash = window.location.hash;
      const q = hash.indexOf('?');
      if (q >= 0) raw = new URLSearchParams(hash.slice(q + 1)).get('layout');
    }
    return raw === 'landscape';
  } catch {
    return false;
  }
}

/** 1-6 顶部 HUD/顶栏安全区（CSS px）：左气球飞到世界顶部上方时也保持在 UI 下方可见可点 */
const UI_TOP_INSET_16 = 120;

/** 1-6 底部道具栏安全区（CSS px）：团仔/碗叶保持在底部提示/演示/重来按钮行上方 */
const UI_BOTTOM_INSET_16 = 84;

/** 关卡可见/交互对象世界包围盒（竖屏相机取景用；世界坐标仍 1280×900） */
function levelCameraBounds(def: LevelDef): CameraBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (x: number, y: number, r: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    minX = Math.min(minX, x - r);
    maxX = Math.max(maxX, x + r);
    minY = Math.min(minY, y - r);
    maxY = Math.max(maxY, y + r);
  };
  const addPath = (points: readonly Vec2[], r: number): void => {
    for (const p of points) add(p.x, p.y, r);
  };
  const addSeg = (x1: number, y1: number, x2: number, y2: number, r: number): void => {
    add(x1, y1, r);
    add(x2, y2, r);
  };
  add(def.candy.x, def.candy.y, 44);
  add(def.mouth.x, def.mouth.y, (def.mouthRadius ?? 54) + 24);
  for (const s of def.stars) add(s.x, s.y, 34);
  for (const r of def.ropes) add(r.ax, r.ay, 20);
  for (const l of def.leaves ?? []) {
    const maxProfile = l.thicknessProfile && l.thicknessProfile.length > 0 ? Math.max(...l.thicknessProfile) : 0;
    const th = Math.max(l.thickness ?? 26, maxProfile) / 2 + 10;
    for (const p of l.points) {
      add(p.x, p.y, th);
      if (l.kind === 'wall' && !l.centerline) add(p.x + (l.side ?? 1) * (l.thickness ?? 26) / 2, p.y, th);
    }
  }
  for (const p of def.planks ?? []) {
    const th = (p.thickness ?? 24) / 2 + 14;
    add(p.x1, p.y1, th);
    add(p.x2, p.y2, th);
    if (p.leftPeg) add(p.leftPeg.x, p.leftPeg.y, 20);
    if (p.rightPeg) add(p.rightPeg.x, p.rightPeg.y, 20);
  }
  for (const b of def.balloons ?? []) {
    add(b.x, b.y, (b.radius ?? 40) + 18);
    if (b.anchor) add(b.anchor.x, b.anchor.y, 18);
  }
  for (const c of def.covers ?? []) {
    const th = c.board.thickness / 2 + 18;
    add(c.board.x1, c.board.y1, th);
    add(c.board.x2, c.board.y2, th);
    add(c.log.x, c.log.y, c.log.r + 18);
    add(c.balloon.x, c.balloon.y, (c.balloon.radius ?? 40) + 18);
  }
  for (const d of def.discs ?? []) add(d.x, d.y, d.r + 18);
  // 蓝壶（Blue）：壶身半径 r + 壶嘴延伸 1.55r + 脚下叶片托座 1.5r，取 1.6r+8 保证竖屏取景不被裁切
  for (const b of def.blowers ?? []) add(b.x, b.y, (b.radius ?? 56) * 1.6 + 8);
  // 第 2 章：红绳滑轨/嘟嘟、四叶草、水面线也纳入竖屏取景
  for (const rr of def.redRopes ?? []) {
    const th = (rr.radius ?? 7) + 18;
    add(rr.ax, rr.ay, th);
    add(rr.bx, rr.by, th);
    if (rr.dudu) add(rr.dudu.x, rr.dudu.y, 44);
  }
  for (const c of def.clovers ?? []) add(c.x, c.y, 38);
  for (const lg of def.logs ?? []) {
    add(lg.x, lg.y, lg.r + 18);
    if (lg.rope) add(lg.rope.ax, lg.rope.ay, 20);
  }
  for (const ch of def.logChains ?? []) {
    add(ch.anchors[0].x, ch.anchors[0].y, 44);
    add(ch.anchors[1].x, ch.anchors[1].y, 44);
    for (const lg of ch.logs) add(lg.x, lg.y, (ch.radius ?? 40) + 18);
  }
  for (const mv of def.movers ?? []) {
    const r = (mv.radius ?? 55) + 18;
    add(mv.x, mv.fromY - r, r);
    add(mv.x, mv.toY + r, r);
  }
  for (const pt of def.patrols ?? []) {
    for (const p of pt.path) add(p.x, p.y, (pt.radius ?? 26) + 24);
  }
  for (const h of def.balloonHints ?? []) add(h.x, h.y, 40);
  for (const e of def.extraCandies ?? []) add(e.x, e.y, 44);
  if (def.candySpawn) add(def.candySpawn.x, def.candySpawn.y, 44);
  if (def.mouthMotion?.start) {
    add(def.mouthMotion.start.x, def.mouthMotion.start.y, (def.mouthMotion.radius ?? 44) + 24);
  }
  if (def.mouthMotion?.floorY !== undefined) {
    add(def.mouth.x, def.mouthMotion.floorY, (def.mouthMotion.radius ?? 44) + 24);
  }
  if (def.waterY !== undefined) {
    minY = Math.min(minY, def.waterY - 16);
    maxY = Math.max(maxY, Math.min(STAGE_HEIGHT, def.waterY + 120));
  }
  // 1-6：左气球破右球后沿左斜叶绕到顶叶左上方，停在世界顶部上方（约 (584,-6)），纳入取景
  if (def.code === '1-6') add(584, -6, 60);
  if (def.roto) {
    const r = def.roto;
    const carryDy = r.mode === 'candy' ? (r.candyDy ?? 0) : (r.omNomDy ?? 0);
    const carryDx = r.mode === 'candy' ? (r.candyDx ?? 0) : 0;
    const top = r.trackY - 80;
    const bottom = r.trackY + Math.max(0, r.bodyOffsetY + carryDy) + 110;
    add(r.trackX1, top, 24);
    add(r.trackX2, bottom, 24);
    add(r.trackX1, bottom, 24);
    add(r.trackX2, top, 24);
    if (r.mode === 'carrier') {
      // 1-13：点按后 Roto 沿弧线抓走悬吊圆木
      if (r.carrierPath) addPath(r.carrierPath, 48);
      if (r.carrierGrab) add(r.carrierGrab.x, r.carrierGrab.y, (r.carrierLogRadius ?? 44) + 18);
      if (r.carrierEnd) {
        add(r.carrierEnd.x, r.carrierEnd.y, 60);
        add(
          r.carrierEnd.x,
          r.carrierEnd.y + (r.carrierLogCarryDy ?? 50),
          (r.carrierLogRadius ?? 44) + 18,
        );
      }
      if (r.carrierEndCtrl) add(r.carrierEndCtrl.x, r.carrierEndCtrl.y, 48);
      if (r.carrierCandyAnchor) add(r.carrierCandyAnchor.x, r.carrierCandyAnchor.y, 30);
      if (r.carrierLogAnchor) add(r.carrierLogAnchor.x, r.carrierLogAnchor.y, 30);
    } else if (r.mode === 'candy') {
      // 1-11：轨道往返 + 携带糖果范围纳入取景
      add(r.trackX1 + carryDx, r.trackY + r.bodyOffsetY + carryDy, 110);
      add(r.trackX2 + carryDx, r.trackY + r.bodyOffsetY + carryDy, 110);
    } else if (r.carryFromStart) {
      // 1-12：开局携带团仔沿轨道往返，整段携带轨迹纳入取景
      add(r.trackX1 + carryDx, r.trackY + r.bodyOffsetY + carryDy, 110);
      add(r.trackX2 + carryDx, r.trackY + r.bodyOffsetY + carryDy, 110);
      if (r.candy) add(r.candy.x, r.candy.y, 48);
    } else {
      if (r.omStart) add(r.omStart.x, r.omStart.y, 110);
      if (r.candy) add(r.candy.x, r.candy.y, 48);
    }
  }
  if (def.swing14) {
    const s = def.swing14;
    add(s.candyStart.x, s.candyStart.y, 48);
    add(s.hover.x, s.hover.y, 48);
    addPath(s.path, 48);
    add(s.candyStart.x + s.balloonOffset.x, s.candyStart.y + s.balloonOffset.y, 58);
    add(s.hover.x + s.balloonOffset.x, s.hover.y + s.balloonOffset.y, 58);
    for (const l of s.logs) {
      add(l.x, l.y, l.r + 18);
      add(l.rest.x, l.rest.y, 44);
    }
  }
  if (def.cradle15) {
    const c = def.cradle15;
    for (const a of c.anchors) add(a.x, a.y, 30);
    for (const e of c.ropeEnds) add(e.x, e.y, 30);
    add(c.omStart.x, c.omStart.y, 48);
    addSeg(c.board.x1, c.board.y1, c.board.x2, c.board.y2, c.board.thickness / 2 + 18);
    for (const col of c.columns) {
      add(col.x, col.y1, col.width / 2 + 18);
      add(col.x, col.y2, col.width / 2 + 18);
    }
    addPath(c.releasePath, 44);
    addPath(c.ridePath, 44);
    for (const d of c.debrisRest) add(d.x, d.y, 44);
  }
  if (def.hang16) {
    const h = def.hang16;
    for (const a of h.anchors) add(a.x, a.y, 30);
    add(h.candyStart.x, h.candyStart.y, 48);
    add(h.omStart.x, h.omStart.y, 48);
    add(h.omEnd.x, h.omEnd.y, 48);
    addPath(h.omPath, 44);
  }
  if (def.blow17) {
    const b = def.blow17;
    for (const p of b.balloons) add(p.x, p.y, b.balloonRadius + 18);
    add(b.candyStart.x, b.candyStart.y, 48);
    add(b.upperLog.x, b.upperLog.y, b.upperLog.r + 18);
    add(b.lowerLog.x, b.lowerLog.y, b.lowerLog.r + 18);
    add(b.bowl.x, b.bowl.y, b.bowl.r + 30);
    add(b.omStart.x, b.omStart.y, 48);
  }
  if (def.relay18) {
    const rl = def.relay18;
    for (const a of rl.anchors) add(a.x, a.y, 30);
    add(rl.log.x, rl.log.y, rl.log.r + 18);
    add(rl.omStart.x, rl.omStart.y, 48);
    add(rl.platform.x, rl.platform.y, Math.max(rl.platform.rx, rl.platform.ry) + 24);
    add(rl.bowl.x, rl.bowl.y, Math.max(rl.bowl.rx, rl.bowl.ry) + 30);
    addPath(rl.upperTrack, 34);
    addPath(rl.lowerTrack, 34);
    add(rl.rotoA.start.x, rl.rotoA.start.y, 44);
    add(rl.rotoB.start.x, rl.rotoB.start.y, 44);
  }
  if (def.carry19) {
    const c = def.carry19;
    add(c.anchor.x, c.anchor.y, 30);
    add(c.candyStart.x, c.candyStart.y, 48);
    add(c.cup.x, c.cup.y, Math.max(c.cup.rx, c.cup.ry) + 16);
    add(c.fish.x, c.fish.y, 30);
    add(c.log.x, c.log.y, c.log.r + 18);
    add(c.logEnd.x, c.logEnd.y, 44);
    add(c.balloon.x, c.balloon.y, c.balloon.r + 18);
    add(c.balloonRopeEnd.x, c.balloonRopeEnd.y, 30);
    add(c.frame.top.x, c.frame.top.y, 30);
    add(c.frame.leftFoot.x, c.frame.leftFoot.y, 34);
    add(c.frame.rightFoot.x, c.frame.rightFoot.y, 34);
    add(c.bowl.x, c.bowl.y, Math.max(c.bowl.rx, c.bowl.ry) + 16);
    add(c.omStart.x, c.omStart.y, 48);
    add(c.rotoStart.x, c.rotoStart.y, 44);
    addPath(c.track, 34);
    addPath(c.carryPath, 48);
  }
  if (def.lift20) {
    const l = def.lift20;
    add(l.anchor.x, l.anchor.y, 30);
    add(l.ropeMid.x, l.ropeMid.y, 30);
    add(l.candyStart.x, l.candyStart.y, 48);
    add(l.riseEnd.x, l.riseEnd.y, 48);
    for (const b of l.balloons) add(b.x, b.y, b.r + 18);
    add(l.blower.x, l.blower.y, l.blower.r * 1.6 + 8);
    add(l.omStart.x, l.omStart.y, 48);
    add(l.rotoStart.x, l.rotoStart.y, 44);
    addPath(l.track, 34);
    addPath(l.carryPath, 48);
    for (const arm of l.leafArms) addPath(arm, 30);
  }
  if (def.net21) {
    const n = def.net21;
    for (const b of n.balloons) add(b.x, b.y, b.r + 18);
    for (const lg of n.logs) {
      add(lg.x, lg.y, lg.r + 18);
      add(lg.x, lg.endY, lg.r + 18);
    }
    add(n.candyStart.x, n.candyStart.y, 48);
    add(n.omStart.x, n.omStart.y, 48);
    addPath(n.carryPath, 48);
    add(n.leaves.top.x, n.leaves.top.y, n.leaves.top.r + 24);
    add(n.leaves.mid.x, n.leaves.mid.y, n.leaves.mid.r + 24);
    add(n.leaves.boat.x, n.leaves.boat.y, Math.max(n.leaves.boat.rx, n.leaves.boat.ry) + 16);
    const lb = n.leaves.bowl;
    add(lb.x1, lb.topY, 30);
    add(lb.x2, lb.topY, 30);
    add(lb.x1, lb.bottomY, 30);
    add(lb.x2, lb.bottomY, 30);
  }
  if (def.relay22) {
    const rl = def.relay22;
    const logR = rl.logR + 18;
    add(rl.candyStart.x, rl.candyStart.y, 48);
    add(rl.logStart.x, rl.logStart.y, logR);
    add(rl.logRest.x, rl.logRest.y, logR);
    add(rl.rotoAStart.x, rl.rotoAStart.y, 44);
    const pa = rl.rotoAPatrol;
    add(pa.xMin, pa.y, 50);
    add(pa.xMax, pa.y, 50);
    add(rl.rotoBStart.x, rl.rotoBStart.y, 44);
    addPath(rl.rotoBTrack, 34);
    for (const base of [rl.rotoAStart, rl.rotoBStart]) {
      add(base.x + rl.candyOffset.x, base.y + rl.candyOffset.y, 48);
      add(base.x + rl.logOffset.x, base.y + rl.logOffset.y, logR);
    }
    for (const px of [pa.xMin, pa.xMax]) {
      add(px + rl.candyOffset.x, pa.y + rl.candyOffset.y, 48);
      add(px + rl.logOffset.x, pa.y + rl.logOffset.y, logR);
    }
    for (const a of rl.ropeAnchors) add(a.x, a.y, 30);
    add(rl.dropPoint.x, rl.dropPoint.y, 44);
    add(rl.candyDropCarry.x, rl.candyDropCarry.y, 44);
    add(rl.candyLand.x, rl.candyLand.y, 48);
    add(rl.candyRollEnd.x, rl.candyRollEnd.y, 48);
    addPath(rl.candyFallPath, 48);
    add(rl.catchPoint.x, rl.catchPoint.y, 48);
    addPath(rl.carryPath, 48);
    addPath(rl.topTrack, 34);
    addPath(rl.midTrack, 34);
    addSeg(rl.topPlank.x1, rl.topPlank.y1, rl.topPlank.x2, rl.topPlank.y2, rl.topPlank.thickness / 2 + 18);
    addSeg(
      rl.bottomPlank.x1,
      rl.bottomPlank.y1,
      rl.bottomPlank.x2,
      rl.bottomPlank.y2,
      rl.bottomPlank.thickness / 2 + 18,
    );
    for (const bed of rl.leafBeds) addSeg(bed[0].x, bed[0].y, bed[1].x, bed[1].y, 34);
    for (const p of rl.pillars) add(p.x, p.y, Math.hypot(p.w, p.h) / 2 + 16);
    addPath(rl.uChair, 34);
  }
  if (def.cradle23) {
    const c = def.cradle23;
    add(c.candyStart.x, c.candyStart.y, 48);
    add(c.omStart.x, c.omStart.y, 48);
    addPath(c.tray, 34);
    for (const b of c.blowers) add(b.x, b.y, b.r * 1.6 + 8);
    for (const lg of c.logs) add(lg.x, lg.y, lg.r + 18);
    addSeg(c.logBar.x1, c.logBar.y1, c.logBar.x2, c.logBar.y2, 24);
    for (const p of [c.rope0Top, c.rope0Bottom, c.rope1Top, c.rope1Bottom, c.ropeFixedTop, c.ropeFixedBottom]) {
      add(p.x, p.y, 28);
    }
    const pl = c.plank;
    addSeg(pl.x1, pl.y1, pl.x2, pl.y2, pl.thickness / 2 + 18);
    add(pl.pivotX, pl.pivotY, 20);
    addPath(c.smallLeaf, 32);
    addPath(c.bigLeaf, 32);
    add(c.anchorRing.x, c.anchorRing.y, 30);
    addPath(c.flyPath, 48);
    addPath(c.slidePath, 48);
    addPath(c.swingPath, 48);
  }
  if (def.claw24) {
    const c = def.claw24;
    add(c.track.x1, c.track.y, 50);
    add(c.track.x2, c.track.y, 50);
    add(c.rotoStart.x, c.rotoStart.y, 48);
    add(c.rotoEnd.x, c.rotoEnd.y, 48);
    add(c.candyStart.x, c.candyStart.y, 48);
    add(c.omStart.x, c.omStart.y, 48);
    addPath(c.claw, 34);
    add(c.blower.x, c.blower.y, c.blower.r * 1.6 + 8);
    add(c.logStart.x, c.logStart.y, c.logR + 18);
    add(c.logEnd.x, c.logEnd.y, c.logR + 18);
    addPath(c.bowl, 34 + c.bowlThickness / 2);
  }
  if (!Number.isFinite(minX)) return { minX: 320, minY: 60, maxX: 960, maxY: 870 };
  return { minX, minY, maxX, maxY };
}

/** 两线段最近点；out 返回第一条线段（p1→q1）上最近点与距离平方 */
function closestSegSeg(
  p1x: number,
  p1y: number,
  q1x: number,
  q1y: number,
  p2x: number,
  p2y: number,
  q2x: number,
  q2y: number,
  out: { x: number; y: number; d2: number },
): void {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  const eps = 1e-9;
  let s = 0;
  let t = 0;
  if (a <= eps && e <= eps) {
    s = 0;
    t = 0;
  } else if (a <= eps) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry;
    if (e <= eps) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y;
      const denom = a * e - b * b;
      s = denom > eps ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1x = p1x + d1x * s;
  const c1y = p1y + d1y * s;
  const c2x = p2x + d2x * t;
  const c2y = p2y + d2y * t;
  const dx = c1x - c2x;
  const dy = c1y - c2y;
  out.x = c1x;
  out.y = c1y;
  out.d2 = dx * dx + dy * dy;
}

type SoundName = 'cut' | 'star' | 'peg' | 'win' | 'fail' | 'ui' | 'pop' | 'bounce';

/** WebAudio 程序化音效：无外部音频、无循环音；首次用户手势后创建 / 恢复 AudioContext */
class RopeSfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private readonly active = new Set<AudioScheduledSourceNode>();
  private disposed = false;
  private unavailable = false;

  unlock(): void {
    if (this.disposed || this.unavailable) return;
    try {
      if (!this.ctx) {
        const audioWindow = window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
        if (!Ctor) {
          this.unavailable = true;
          return;
        }
        const ctx = new Ctor();
        this.ctx = ctx;
        this.noise = this.makeNoise(ctx);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.unavailable = true;
    }
  }

  play(name: SoundName, variant = 0): void {
    const ctx = this.ctx;
    const noise = this.noise;
    if (this.disposed || this.unavailable || !ctx || !noise) return;
    if (ctx.state !== 'running') {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const t = ctx.currentTime;
      switch (name) {
        case 'cut':
          this.noiseBurst(ctx, noise, t, 0.09, 0.28, 1300);
          this.tone(ctx, 'sine', 820, 260, t, 0.09, 0.28);
          break;
        case 'star': {
          const freq = variant <= 0 ? 660 : variant === 1 ? 784 : 988;
          this.tone(ctx, 'sine', freq, freq, t, 0.16, 0.32);
          this.tone(ctx, 'sine', freq * 1.5, freq * 1.5, t + 0.055, 0.12, 0.26);
          this.tone(ctx, 'sine', freq * 2, freq * 2, t, 0.1, 0.08);
          break;
        }
        case 'peg':
          this.tone(ctx, 'triangle', 240, 430, t, 0.055, 0.34);
          this.tone(ctx, 'triangle', 430, 240, t + 0.055, 0.07, 0.28);
          break;
        case 'win': {
          const notes = [523.25, 659.25, 783.99];
          for (let i = 0; i < notes.length; i++) {
            const freq = notes[i];
            this.tone(ctx, 'triangle', freq, freq, t + i * 0.1, 0.25, 0.3);
            this.tone(ctx, 'sine', freq * 2, freq * 2, t + i * 0.1, 0.16, 0.1);
          }
          break;
        }
        case 'fail':
          this.tone(ctx, 'sawtooth', 220, 130, t, 0.3, 0.22);
          this.tone(ctx, 'sine', 196, 110, t, 0.3, 0.26);
          this.noiseBurst(ctx, noise, t, 0.18, 0.12, 500);
          break;
        case 'ui':
          this.tone(ctx, 'sine', 880, 880, t, 0.05, 0.2);
          break;
        case 'pop':
          this.noiseBurst(ctx, noise, t, 0.06, 0.18, 900);
          this.tone(ctx, 'sine', 720, 320, t, 0.09, 0.26);
          break;
        case 'bounce':
          this.tone(ctx, 'sine', 340, 190, t, 0.2, 0.28);
          this.tone(ctx, 'triangle', 680, 380, t, 0.16, 0.1);
          break;
      }
    } catch {
      // 音频节点创建失败时静默兜底，不影响玩法
    }
  }

  suspend(): void {
    this.stopActive();
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
  }

  resume(): void {
    const ctx = this.ctx;
    if (ctx && !this.disposed && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  dispose(): void {
    this.disposed = true;
    this.stopActive();
    const ctx = this.ctx;
    this.ctx = null;
    this.noise = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }

  private stopActive(): void {
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        // 已经停掉的节点忽略
      }
    }
    this.active.clear();
  }

  private track(source: AudioScheduledSourceNode): void {
    this.active.add(source);
    source.addEventListener('ended', () => {
      this.active.delete(source);
    });
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    start: number,
    duration: number,
    gain: number,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), start);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, gain),
      start + Math.min(0.015, duration * 0.25),
    );
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    this.track(osc);
  }

  private noiseBurst(
    ctx: AudioContext,
    buffer: AudioBuffer,
    start: number,
    duration: number,
    gain: number,
    highpass: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpass, start);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.01);
    this.track(src);
  }
}

/**
 * 牵绳取糖2 · 复刻测试：割绳子2 miniplay 网页版第 1 章前 10 关（1-1..1-10）1:1 关卡布局复刻。
 *
 * 逻辑舞台 1280×900 横屏等比缩放居中；物理固定步长 1/120s（每帧最多 4 子步）。
 * 机关：通用切绳、叶片平台（胶囊碰撞）、绳吊/托举木板、动态与锚定气球、备用气球、
 * 1-9 木墩木板吊盖、1-10 Roto 轨道。外壳负责开始 / 暂停 / 结束面板与最高分。
 */
export class CandyRope implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  readonly outro = 0;

  private readonly ctx: GameContext;
  private readonly renderer = new CanvasRenderer();
  private readonly sfx = new RopeSfx();
  private readonly unsubscribeResize: () => void;

  private readonly hudRow = document.createElement('div');
  private readonly levelStat = createStat('关卡');
  private readonly attemptStat = createStat('尝试糖');
  private readonly starStat = createStat('糖星');
  private readonly cloverStat = createStat('四叶草');
  private readonly scoreStat = createStat('得分');
  private readonly levelsBtn = document.createElement('button');
  private readonly propsBar = document.createElement('div');
  private readonly handBtn = document.createElement('button');
  private readonly freezeBtn = document.createElement('button');
  private readonly spareBtn = document.createElement('button');
  private readonly candyBtn = document.createElement('button');
  private readonly hintBtn = document.createElement('button');
  private readonly demoBtn = document.createElement('button');
  private readonly restartBtn = document.createElement('button');
  private readonly hintTip = document.createElement('div');
  private readonly levelsRoot = document.createElement('div');
  private readonly levelsTitle = document.createElement('h2');
  private readonly levelsSummary = document.createElement('p');
  private readonly levelsClose = document.createElement('button');
  private readonly levelsBody = document.createElement('div');
  private levelsLastFocus: HTMLElement | null = null;
  private menuOpen = false;

  private readonly candy = { x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
  /** 运行时团仔位置（mouthMotion 启用时移动；否则固定在 def.mouth） */
  private readonly mouth = { x: 0, y: 0, vx: 0, vy: 0, r: 44 };
  private level: LevelDef = levelById(1);
  private ropes: RopeRuntime[] = [];
  private stars: StarRuntime[] = [];
  private planks: PlankRuntime[] = [];
  private deckStates: (DeckPlankState | null)[] = [];
  private balloons: BalloonRuntime[] = [];
  private covers: CoverRuntime[] = [];
  private blowers: BlowerState[] = [];
  private roto: RotoRuntime | null = null;
  private discs: readonly DiscDef[] = [];
  private logs: LogRuntime[] = [];
  private swing14: Swing14Runtime | null = null;
  private cradle15: Cradle15Runtime | null = null;
  private hang16: Hang16Runtime | null = null;
  private blow17: Blow17Runtime | null = null;
  private relay18: Relay18Runtime | null = null;
  private carry19: Carry19Runtime | null = null;
  private lift20: Lift20Runtime | null = null;
  private net21: Net21Runtime | null = null;
  private relay22: Relay22Runtime | null = null;
  private cradle23: Cradle23Runtime | null = null;
  private claw24: Claw24Runtime | null = null;
  private logChains: LogChainRuntime[] = [];
  private chainsActive = false;
  private omReleaseTime = -1;
  private omSettleTime = 0;
  private omOnBowl = false;
  private candyEaten = false;
  private movers: MoverRuntime[] = [];
  private patrols: PatrolRuntime[] = [];
  private extraCandies: ExtraCandyRuntime[] = [];
  private leafSegs: LeafSegment[] = [];
  /** 气球碰撞通道：collide:false 但 balloonCollide:true 的叶子（1-6 顶部小叶）只进这里 */
  private balloonLeafSegs: LeafSegment[] = [];
  private leafSegsBase: LeafSegment[] = [];
  private balloonLeafSegsBase: LeafSegment[] = [];
  private redRopeSegs: LeafSegment[] = [];
  private activeRedRopes: boolean[] = [];
  private clovers: CloverRuntime[] = [];
  private balloonCooldowns: number[] = [];
  private spareAvailable = false;
  private spareUsed = false;
  /** 库存气球剩余数量（99 = ∞） */
  private inventoryBalloons = 0;
  /** 库存漩涡糖剩余数量（99 = ∞） */
  private inventoryCandies = 0;
  /** 库存魔法手剩余数量（99 = ∞） */
  private inventoryHands = 0;
  /** 库存时间冻结剩余数量（99 = ∞） */
  private inventoryFreezes = 0;
  private balloonArmed = false;
  private dropCandyCooldownUntil = 0;
  private handArmed = false;
  private handGrabbing = false;
  private handHold = 0;
  private handPointerId: number | null = null;
  private freezeLeft = 0;
  private performedActions = new WeakSet<SolutionAction>();
  private requestedLevel: number | null = null;
  private physicsTime = 0;
  /** 首次切绳 / 首次解除 hold 的时刻（相对 physicsTime，重开归零为 -1） */
  private firstCutAt = -1;
  private awaitingFirstCut = false;
  /** retractAtCandyEnd 红绳已收起锁存（与 level.redRopes 同序） */
  private redRopeRetracted: boolean[] = [];
  private redRopeCycled: boolean[] = [];
  /** 事件出现红绳已出现锁存（与 level.redRopes 同序） */
  private redRopeAppeared: boolean[] = [];
  private pendingRopeReleases: { index: number; due: number; cutX: number; cutY: number }[] = [];

  private readonly remnants: Remnant[] = [];
  private readonly particles: Particle[] = [];
  private readonly floats: FloatText[] = [];
  private readonly trail: TrailPoint[] = [];
  private readonly view: DrawState;
  private readonly scratchX = new Float64Array(9);
  private readonly scratchY = new Float64Array(9);
  private readonly closest = { x: 0, y: 0, d2: 0 };

  private phase: Phase = 'ready';
  private levelStatus: LevelStatus = 'playing';
  private banner: Banner | null = null;
  private progress: Progress = { version: 2, unlocked: 1, stars: {}, lastPlayed: 1 };
  /** 本次运行内已计分的糖星（`关卡id:index`），重试同一星不重复加分 */
  private readonly scoredStars = new Set<string>();
  /** 本次运行内已加过关分的关卡 id，重试通关不重复加 +200 */
  private readonly scoredClears = new Set<number>();
  private attempts = MAX_ATTEMPTS;
  private score = 0;
  /** 当前关卡本次尝试已收集的糖星数（0..3） */
  private sceneCollected = 0;
  /** 当前关卡序号 1..LEVEL_COUNT（15） */
  private levelIndex = 1;
  private time = 0;
  private accumulator = 0;
  private introTimer = 0;
  /** 第 20 轮：关卡首屏美术资源未就绪时暂停开场倒计时并显示加载画面，超时后放行 fallback */
  private loadingWait = 0;
  private loadingTimedOut = false;
  private winTimer = 0;
  private failTimer = 0;
  /** 失败后失落表情窗（1.4s，纯视觉，跨自动重开延续，不改判定/物理时序） */
  private sadTimer = 0;
  private shake = 0;
  private flash = 0;
  private flashKind: FlashKind = 'none';
  private mouthEat = 0;
  private activePointerId: number | null = null;
  private paused = false;
  private hintLeft = 0;
  private hintStepIndex = 0;
  private hintWaitUntil = 0;
  private hintWaitActive = false;
  /** 自动演示状态：全部计时基于 physicsTime / time，不创建独立定时器 */
  private demoActive = false;
  private demoStepIndex = 0;
  private demoStepsExecuted = 0;
  private demoLeadUntil = 0;
  private demoActionGapUntil = 0;
  private demoRetries = 0;
  private demoWaitUntil = 0;
  private demoWaitActive = false;
  private demoWaitForStart: number | null = null;
  private demoFrameHandled = false;
  private demoGuide: HintGuide | null = null;
  private demoAfterGuide: { guide: HintGuide; until: number } | null = null;
  private demoWatchdog = 0;
  /** 最近一次演示结束原因（供本地自动化复核） */
  demoStopReason = '';
  /** 本局演示累计执行动作数 / 动作日志（停止后保留，供本地自动化复核） */
  demoTotalSteps = 0;
  demoActionLog: string[] = [];
  private demoLastLabel = '';
  private tutorialMastered: Set<string> = new Set();
  private tutorialDef: TutorialDef | null = null;
  private tutorialKey = '';
  private tutorialActive = false;
  private tutorialStartAt = 0;
  private tutorialUntil = 0;
  private tutorialGuideView: HintGuide | null = null;
  private tutorialLabelView = '';
  /** 1-8 道具气球教学：未武装时在气球按钮上方显示气泡提示（DOM 覆盖，不参与判定） */
  private itemTipOn = false;
  private itemTipShown = false;
  private itemTipText = '';
  private itemTipPosKey = '';
  private readonly itemTip = document.createElement('div');
  private readonly hintCondCache = new Map<string, (s: HintSnapshot) => boolean>();
  private lastHintTipText = '';
  private lastPropsUiKey = '';
  private lastPointerX = 0;
  private lastPointerY = 0;
  private particleCursor = 0;
  private lastLevelText = '';
  private lastAttemptText = '';
  private lastStarText = '';
  private lastCloverText = '';
  private lastScoreText = '';
  private lastSpareLabel = '';
  private lastHandLabel = '';
  private lastFreezeLabel = '';
  private lastCandyLabel = '';

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    ctx.renderer.setClearColor(0x173d2b, 1);
    this.renderer.attach(ctx.canvas);
    const forceLandscape = parseLayoutLandscape();
    this.renderer.setForceLandscape(forceLandscape);
    document.documentElement.classList.toggle('cr-layout-landscape', forceLandscape);

    this.hudRow.className = 'cr-hud';
    for (const stat of [this.levelStat, this.attemptStat, this.starStat, this.cloverStat, this.scoreStat]) {
      stat.root.classList.add('cr-stat');
    }
    this.levelStat.root.classList.add('cr-stat-level');
    this.cloverStat.root.classList.add('cr-stat-clover');
    this.cloverStat.root.hidden = true;
    this.levelsBtn.type = 'button';
    this.levelsBtn.className = 'cr-levels-btn';
    this.levelsBtn.setAttribute('aria-label', '选择关卡');
    this.levelsBtn.innerHTML = `${GRID_ICON_SVG}<span>选关</span>`;
    this.levelsBtn.addEventListener('click', this.onLevelsBtnClick);
    this.hudRow.append(
      this.levelStat.root,
      this.attemptStat.root,
      this.starStat.root,
      this.cloverStat.root,
      this.scoreStat.root,
      this.levelsBtn,
    );
    ctx.hud.append(this.hudRow);
    this.buildPropsUi();
    this.buildLevelsUi();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        rot: 0,
        vr: 0,
        color: 0,
      });
    }
    for (let i = 0; i < MAX_FLOATS; i++) {
      this.floats.push({ active: false, text: '', x: 0, y: 0, age: 0, life: 0.85 });
    }

    this.view = {
      level: this.level,
      chapter: this.level.chapter,
      candyX: 0,
      candyY: 0,
      candyRot: 0,
      candyVx: 0,
      candyVy: 0,
      candyVisible: true,
      ropes: this.ropes,
      stars: this.stars,
      clovers: this.clovers,
      remnants: this.remnants,
      particles: this.particles,
      floats: this.floats,
      trail: this.trail,
      planks: this.planks,
      balloons: this.balloons,
      covers: this.covers,
      blowers: this.blowers,
      roto: null,
      discs: [],
      mouthX: 0,
      mouthY: 0,
      redRopeActive: [],
      logs: [],
      swingLogCut: [],
      logChains: [],
      extraCandyList: [],
      patrols: [],
      movers: [],
      spareAvailable: false,
      spareUsed: false,
      banner: null,
      loadingTimedOut: false,
      phase: 'ready',
      levelStatus: 'playing',
      levelStars: 0,
      attempts: MAX_ATTEMPTS,
      time: 0,
      shake: 0,
      flash: 0,
      flashKind: 'none',
      mouthEat: 0,
      sadTimer: 0,
      pointerActive: false,
      hintGuide: null,
      tutorialGuide: null,
      tutorialLabel: '',
      freezeLeft: 0,
      handArmed: false,
      handGrabbing: false,
      handHold: 0,
    };

    this.progress = loadProgress();
    this.tutorialMastered = loadTutorialMastered();
    this.requestedLevel = parseRequestedLevel();
    const initialLevel = this.requestedLevel ?? clamp(this.progress.lastPlayed, 1, LEVEL_COUNT);
    this.loadLevel(initialLevel, 1, { showIntro: false, keepRun: false, remember: false });
    this.phase = 'ready';
    this.banner = null;
    this.updateHud(true);
    this.updatePropsUi();

    ctx.canvas.addEventListener('pointerdown', this.onPointerDown);
    ctx.canvas.addEventListener('pointermove', this.onPointerMove);
    ctx.canvas.addEventListener('pointerup', this.onPointerUp);
    ctx.canvas.addEventListener('pointercancel', this.onPointerUp);
    ctx.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.unsubscribeResize = ctx.on('resize', this.handleResize);
    window.addEventListener('blur', this.onGameBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    // 本游戏不需要暂停：捕获阶段拦截 P/Esc 与切后台，避免外壳触发暂停面板
    window.addEventListener('keydown', this.onBlockPauseKey, true);
    document.addEventListener('visibilitychange', this.onBlockVisibilityPause, true);
    this.resize();
    // 本地复刻测试钩子（dev 或 URL 带 ?test 时生效，供逐关自动化实测读取/驱动状态）
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('test')) {
      (globalThis as unknown as { __candyReplica?: CandyRope }).__candyReplica = this;
    }
  }

  onStart(): void {
    if (this.menuOpen) this.closeLevels(false);
    this.stopDemo('start');
    this.sfx.unlock();
    this.paused = false;
    this.progress = loadProgress();
    this.score = 0;
    this.attempts = MAX_ATTEMPTS;
    this.scoredStars.clear();
    this.scoredClears.clear();
    this.sadTimer = 0;
    this.time = 0;
    this.particleCursor = 0;
    this.physicsTime = 0;
    this.ctx.setScore(0);
    this.cancelPointer();
    const levelIndex = Math.min(LEVEL_COUNT, Math.max(1, Math.floor(this.requestedLevel ?? 1)));
    this.loadLevel(levelIndex, 1, { showIntro: true, keepRun: false });
    this.updateHud(true);
    this.syncView();
    this.renderer.draw(this.view);
  }

  update(dt: number, _time: number): void {
    if (this.menuOpen) return;
    const d = Math.min(Math.max(dt, 0), 0.05);
    // 首屏美术资源尚未就绪（弱网下常见）：保持加载画面，不推进开场倒计时/物理，等待图片到达
    if (this.phase === 'intro' && !this.loadingTimedOut && !isLevelArtSettled(this.level)) {
      this.loadingWait += d;
      if (this.loadingWait < 30) {
        this.syncView();
        this.renderer.draw(this.view);
        return;
      }
      this.loadingTimedOut = true;
    }
    this.time += d;
    if (this.sadTimer > 0) this.sadTimer = Math.max(0, this.sadTimer - d);
    this.updateEffects(d);
    if (this.roto) this.roto.propeller += d * 26;

    if (this.phase === 'intro') {
      this.introTimer -= d;
      if (this.introTimer <= 0) {
        this.introTimer = 0;
        this.phase = 'playing';
        this.banner = null;
        this.accumulator = 0;
        this.updatePropsUi();
      }
    } else if (this.phase === 'playing') {
      if (this.hintLeft > 0) this.hintLeft = Math.max(0, this.hintLeft - d);
      if (this.freezeLeft > 0) {
        // 时间冻结：只递减冻结计时，物理/机关/演示全部暂停，清空累加器避免解冻后瞬移
        this.freezeLeft = Math.max(0, this.freezeLeft - d);
        this.accumulator = 0;
      } else if (this.handGrabbing) {
        // 魔法手抓取：按住期间物理暂停，最长 HAND_DURATION 秒后自动松手
        this.handHold += d;
        this.accumulator = 0;
        if (this.handHold >= HAND_DURATION) this.releaseHandGrab();
      } else {
        this.accumulator += d;
        let steps = 0;
        let demoStepped = false;
        while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS && this.phase === 'playing') {
          this.stepPhysics(FIXED_STEP);
          this.accumulator -= FIXED_STEP;
          steps += 1;
          // 演示动作在每个物理子步后判定，避免低帧率下 wait/waitFor 被整帧量化错过窗口
          if (this.demoActive) {
            demoStepped = true;
            this.updateDemo();
          }
        }
        if (steps === MAX_SUBSTEPS && this.accumulator >= FIXED_STEP) this.accumulator = 0;
        if (demoStepped) this.demoFrameHandled = true;
      }
    } else if (this.phase === 'winOverlay') {
      this.advanceDeckPlanks(d);
      if (this.level.code === '1-17' && this.blow17) {
        // 1-17：过关后上圆木/链继续按物理落定到叶碗边，不冻结在半空
        this.accumulator = Math.min(this.accumulator + d, FIXED_STEP * MAX_SUBSTEPS);
        let steps = 0;
        while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
          this.updateBlow17(FIXED_STEP);
          this.accumulator -= FIXED_STEP;
          steps += 1;
        }
      }
      if (this.level.code === '1-22' && this.relay22) {
        // 1-22：过关后双 Roto 继续沿轨道巡逻
        this.accumulator = Math.min(this.accumulator + d, FIXED_STEP * MAX_SUBSTEPS);
        let steps = 0;
        while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
          this.updateRelay22(FIXED_STEP);
          this.accumulator -= FIXED_STEP;
          steps += 1;
        }
      }
      this.winTimer -= d;
      if (this.winTimer <= 0) this.afterWin();
    } else if (this.phase === 'failOverlay') {
      this.failTimer -= d;
      if (this.failTimer <= 0) this.afterFail();
    }

    if (this.phase !== 'playing') this.stopDemo('phase');
    else if (!this.demoFrameHandled) this.updateDemo();
    this.demoFrameHandled = false;
    this.updateTutorial();

    if (this.banner) this.banner.age += d;
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  onPause(): void {
    if (this.menuOpen) this.closeLevels(false);
    // 策略：暂停即明确停止演示，恢复后不自动继续
    this.stopDemo('pause');
    this.balloonArmed = false;
    this.paused = true;
    this.handArmed = false;
    this.releaseHandGrab();
    this.updatePropsUi();
    this.sfx.suspend();
    this.cancelPointer();
    this.view.hintGuide = null;
    this.view.tutorialGuide = null;
    this.tutorialActive = false;
    this.tutorialGuideView = null;
    this.tutorialLabelView = '';
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
    this.renderer.draw(this.view);
  }

  onResume(): void {
    this.paused = false;
    this.sfx.resume();
    this.cancelPointer();
    if (this.tutorialDef) this.tutorialStartAt = this.physicsTime + 0.45;
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  onEnd(): void {
    if (this.menuOpen) this.closeLevels(false);
    this.stopDemo('end');
    this.sfx.suspend();
    this.cancelPointer();
    this.balloonArmed = false;
    this.handArmed = false;
    this.releaseHandGrab();
    this.freezeLeft = 0;
    this.phase = 'ended';
    this.banner = null;
    this.accumulator = 0;
    this.introTimer = 0;
    this.winTimer = 0;
    this.failTimer = 0;
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  dispose(): void {
    const canvas = this.ctx.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    this.unsubscribeResize();
    window.removeEventListener('blur', this.onGameBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onBlockPauseKey, true);
    document.removeEventListener('visibilitychange', this.onBlockVisibilityPause, true);
    this.stopDemo('dispose');
    this.cancelPointer();
    this.handArmed = false;
    this.freezeLeft = 0;
    if (this.handGrabbing || this.handPointerId !== null) {
      const hid = this.handPointerId;
      this.handGrabbing = false;
      this.handHold = 0;
      this.handPointerId = null;
      if (hid !== null) {
        try {
          this.ctx.canvas.releasePointerCapture(hid);
        } catch {
          // ignore
        }
      }
    }
    this.handBtn.removeEventListener('click', this.onHandBtnClick);
    this.freezeBtn.removeEventListener('click', this.onFreezeBtnClick);
    this.spareBtn.removeEventListener('click', this.onSpareBtnClick);
    this.candyBtn.removeEventListener('click', this.onCandyBtnClick);
    this.hintBtn.removeEventListener('click', this.onHintBtnClick);
    this.demoBtn.removeEventListener('click', this.onDemoBtnClick);
    this.restartBtn.removeEventListener('click', this.onRestartBtnClick);
    this.hintTip.removeEventListener('click', this.onDemoTipClick);
    this.itemTip.remove();
    this.propsBar.replaceChildren();
    this.propsBar.remove();
    this.hintTip.remove();
    this.levelsBtn.removeEventListener('click', this.onLevelsBtnClick);
    this.levelsClose.removeEventListener('click', this.onLevelsCloseClick);
    this.levelsRoot.removeEventListener('click', this.onLevelsBackdropClick);
    this.levelsBody.removeEventListener('click', this.onLevelsBodyClick);
    window.removeEventListener('keydown', this.onLevelsKeyDown, true);
    if (this.menuOpen) {
      this.menuOpen = false;
      this.levelsRoot.classList.remove('is-open');
      this.levelsRoot.hidden = true;
    }
    this.levelsBody.replaceChildren();
    this.levelsRoot.remove();
    this.levelsLastFocus = null;
    this.renderer.removeDom();
    this.sfx.dispose();
    this.hudRow.remove();
    this.ropes.length = 0;
    this.stars.length = 0;
    this.planks.length = 0;
    this.deckStates.length = 0;
    this.balloons.length = 0;
    this.covers.length = 0;
    this.blowers.length = 0;
    this.leafSegs.length = 0;
    this.balloonLeafSegs.length = 0;
    this.leafSegsBase.length = 0;
    this.balloonLeafSegsBase.length = 0;
    this.redRopeSegs.length = 0;
    this.activeRedRopes.length = 0;
    this.balloonCooldowns.length = 0;
    this.clovers.length = 0;
    this.logs.length = 0;
    this.logChains.length = 0;
    this.movers.length = 0;
    this.patrols.length = 0;
    this.extraCandies.length = 0;
    this.roto = null;
    this.remnants.length = 0;
    this.particles.length = 0;
    this.floats.length = 0;
    this.trail.length = 0;
  }

  // ---------- HUD 道具（提示 / 1-7 备用气球） ----------

  private buildPropsUi(): void {
    this.propsBar.className = 'cr-props';
    this.propsBar.setAttribute('role', 'group');
    this.propsBar.setAttribute('aria-label', '道具');

    this.handBtn.type = 'button';
    this.handBtn.className = 'cr-prop-btn';
    this.handBtn.dataset.prop = 'hand';
    this.handBtn.setAttribute('aria-label', '魔法手：点按后按住糖果拖动，最长 3 秒');
    this.handBtn.setAttribute('aria-pressed', 'false');
    this.handBtn.innerHTML = `${HAND_ICON_SVG}<span class="cr-prop-label">魔法手</span>`;
    this.handBtn.addEventListener('click', this.onHandBtnClick);

    this.freezeBtn.type = 'button';
    this.freezeBtn.className = 'cr-prop-btn';
    this.freezeBtn.dataset.prop = 'freeze';
    this.freezeBtn.setAttribute('aria-label', '时间冻结：冻结物理与机关 4 秒');
    this.freezeBtn.setAttribute('aria-pressed', 'false');
    this.freezeBtn.innerHTML = `${FREEZE_ICON_SVG}<span class="cr-prop-label">冻结 ×1</span>`;
    this.freezeBtn.addEventListener('click', this.onFreezeBtnClick);

    this.spareBtn.type = 'button';
    this.spareBtn.className = 'cr-prop-btn';
    this.spareBtn.dataset.prop = 'balloon';
    this.spareBtn.setAttribute('aria-label', '备用气球：每局 1 个，点按挂到糖果上');
    this.spareBtn.setAttribute('aria-pressed', 'false');
    this.spareBtn.innerHTML = `${BALLOON_ICON_SVG}<span class="cr-prop-label">备用气球</span>`;
    this.spareBtn.hidden = true;
    this.spareBtn.style.display = 'none';
    this.spareBtn.addEventListener('click', this.onSpareBtnClick);

    this.candyBtn.type = 'button';
    this.candyBtn.className = 'cr-prop-btn';
    this.candyBtn.dataset.prop = 'candy';
    this.candyBtn.setAttribute('aria-label', '额外糖果：点按投放一颗额外糖果');
    this.candyBtn.setAttribute('aria-pressed', 'false');
    this.candyBtn.innerHTML = `${CANDY_ICON_SVG}<span class="cr-prop-label">加糖 ×1</span>`;
    this.candyBtn.addEventListener('click', this.onCandyBtnClick);

    this.hintBtn.type = 'button';
    this.hintBtn.className = 'cr-prop-btn';
    this.hintBtn.dataset.prop = 'hint';
    this.hintBtn.setAttribute('aria-label', '提示：显示当前关卡的过关提示（可重复点击）');
    this.hintBtn.setAttribute('aria-pressed', 'false');
    this.hintBtn.innerHTML = `${HINT_ICON_SVG}<span class="cr-prop-label">提示</span>`;
    this.hintBtn.addEventListener('click', this.onHintBtnClick);

    this.demoBtn.type = 'button';
    this.demoBtn.className = 'cr-prop-btn';
    this.demoBtn.dataset.prop = 'demo';
    this.demoBtn.setAttribute('aria-label', '演示：自动播放当前关卡的全部通关动作');
    this.demoBtn.setAttribute('aria-pressed', 'false');
    this.demoBtn.innerHTML = `${DEMO_ICON_SVG}<span class="cr-prop-label">演示</span>`;
    this.demoBtn.addEventListener('click', this.onDemoBtnClick);

    this.restartBtn.type = 'button';
    this.restartBtn.className = 'cr-prop-btn';
    this.restartBtn.dataset.prop = 'restart';
    this.restartBtn.setAttribute('aria-label', '重新开始：立即重置当前关卡');
    this.restartBtn.title = '重新开始当前关卡（重置本局得分与尝试次数）';
    this.restartBtn.innerHTML = `${RESTART_ICON_SVG}<span class="cr-prop-label">重来</span>`;
    this.restartBtn.addEventListener('click', this.onRestartBtnClick);

    this.hintTip.className = 'cr-hint-tip';
    this.hintTip.setAttribute('role', 'status');
    this.hintTip.setAttribute('aria-live', 'polite');
    this.hintTip.hidden = true;
    this.hintTip.addEventListener('click', this.onDemoTipClick);

    this.itemTip.className = 'cr-item-tip';
    this.itemTip.setAttribute('role', 'status');
    this.itemTip.setAttribute('aria-live', 'polite');
    this.itemTip.hidden = true;
    this.itemTip.style.display = 'none';
    this.itemTip.innerHTML =
      '<span class="cr-item-tip-text"></span>' +
      `<span class="cr-item-tip-hand" aria-hidden="true">${ITEM_TIP_HAND_SVG}</span>`;

    this.propsBar.append(
      this.handBtn,
      this.freezeBtn,
      this.spareBtn,
      this.candyBtn,
      this.hintBtn,
      this.demoBtn,
      this.restartBtn,
      this.itemTip,
    );
    this.ctx.hud.append(this.propsBar, this.hintTip);
    this.updatePropsUi();
  }

  private updatePropsUi(): void {
    const playing = this.phase === 'playing' && !this.menuOpen && !this.paused;
    const hintActive = playing && !this.demoActive && this.hintLeft > 0;
    const solution = LEVEL_SOLUTIONS[this.level.code];
    const demoAvailable = Array.isArray(solution?.steps) && solution.steps.length > 0;
    const invMode = this.inventoryBalloons > 0;
    const spareShown = this.level.spareBalloon === true || invMode;
    const spareDisabled = invMode
      ? !playing || this.demoActive || this.handGrabbing || this.inventoryBalloons <= 0
      : !playing || this.demoActive || this.handGrabbing || !this.spareAvailable || this.spareUsed;
    const spareUsedUi = invMode ? this.inventoryBalloons <= 0 : this.spareUsed;
    const armedUi = invMode && this.balloonArmed;
    const handDisabled =
      !playing || this.demoActive || this.handGrabbing || (this.inventoryHands <= 0 && !this.handArmed);
    const handUsedUi = this.inventoryHands <= 0 && !this.handArmed && !this.handGrabbing;
    const freezeActive = this.freezeLeft > 0;
    const freezeDisabled =
      !playing || this.demoActive || (this.inventoryFreezes <= 0 && !freezeActive);
    const freezeUsedUi = this.inventoryFreezes <= 0 && !freezeActive;
    const candyDisabled = !playing || this.demoActive || this.inventoryCandies <= 0;
    const candyUsedUi = this.inventoryCandies <= 0;
    const canRestart =
      (this.phase === 'playing' ||
        this.phase === 'intro' ||
        this.phase === 'winOverlay' ||
        this.phase === 'failOverlay') &&
      !this.menuOpen &&
      !this.paused;
    const restartHidden = this.phase === 'ready' || this.phase === 'ended';
    const key = `${playing ? 1 : 0}|${hintActive ? 1 : 0}|${spareShown ? 1 : 0}|${
      spareDisabled ? 1 : 0
    }|${spareUsedUi ? 1 : 0}|${this.demoActive ? 1 : 0}|${demoAvailable ? 1 : 0}|${
      invMode ? this.inventoryBalloons : -1
    }|${armedUi ? 1 : 0}|${canRestart ? 1 : 0}|${restartHidden ? 1 : 0}|${
      this.handArmed ? 1 : 0
    }|${this.handGrabbing ? 1 : 0}|${handDisabled ? 1 : 0}|${handUsedUi ? 1 : 0}|${
      this.inventoryHands
    }|${freezeActive ? 1 : 0}|${freezeDisabled ? 1 : 0}|${freezeUsedUi ? 1 : 0}|${
      this.inventoryFreezes
    }|${candyDisabled ? 1 : 0}|${candyUsedUi ? 1 : 0}|${this.inventoryCandies}`;
    if (key === this.lastPropsUiKey) return;
    this.lastPropsUiKey = key;

    this.hintBtn.disabled = !playing || this.demoActive;
    this.hintBtn.classList.toggle('is-active', hintActive);
    this.hintBtn.setAttribute('aria-pressed', hintActive ? 'true' : 'false');

    this.demoBtn.hidden = !playing;
    this.demoBtn.disabled = !playing || (!this.demoActive && !demoAvailable);
    this.demoBtn.classList.toggle('is-active', this.demoActive);
    this.demoBtn.setAttribute('aria-pressed', this.demoActive ? 'true' : 'false');
    const demoLabel = this.demoActive ? '停止演示' : '演示';
    if (demoLabel !== this.demoLastLabel) {
      this.demoLastLabel = demoLabel;
      this.demoBtn.innerHTML = `${this.demoActive ? STOP_ICON_SVG : DEMO_ICON_SVG}<span class="cr-prop-label">${demoLabel}</span>`;
    }
    this.demoBtn.title = this.demoActive
      ? '停止自动演示，恢复手动操作'
      : demoAvailable
        ? `自动播放「${this.level.code}」的全部通关动作`
        : '本关暂无可自动演示的解法步骤';
    this.demoBtn.setAttribute(
      'aria-label',
      this.demoActive
        ? '停止演示：立即取消自动演示并恢复手动操作'
        : demoAvailable
          ? `演示：自动播放 ${this.level.code} 的全部通关动作`
          : '演示：本关暂无可用演示步骤',
    );

    this.handBtn.disabled = handDisabled;
    this.handBtn.classList.toggle('is-armed', this.handArmed);
    this.handBtn.classList.toggle('is-grabbing', this.handGrabbing);
    this.handBtn.classList.toggle('is-used', handUsedUi);
    this.handBtn.setAttribute('aria-pressed', this.handArmed ? 'true' : 'false');
    const handLabel =
      this.inventoryHands > 1
        ? `魔法手 ${this.inventoryHands >= INFINITE_INVENTORY ? '∞' : `×${this.inventoryHands}`}`
        : '魔法手';
    if (handLabel !== this.lastHandLabel) {
      this.lastHandLabel = handLabel;
      this.handBtn.innerHTML = `${HAND_ICON_SVG}<span class="cr-prop-label">${handLabel}</span>`;
    }

    this.freezeBtn.disabled = freezeDisabled;
    this.freezeBtn.classList.toggle('is-active', freezeActive);
    this.freezeBtn.classList.toggle('is-used', freezeUsedUi);
    this.freezeBtn.setAttribute('aria-pressed', freezeActive ? 'true' : 'false');
    const freezeLabel = `冻结 ${
      this.inventoryFreezes >= INFINITE_INVENTORY ? '∞' : `×${this.inventoryFreezes}`
    }`;
    if (freezeLabel !== this.lastFreezeLabel) {
      this.lastFreezeLabel = freezeLabel;
      this.freezeBtn.innerHTML = `${FREEZE_ICON_SVG}<span class="cr-prop-label">${freezeLabel}</span>`;
    }

    this.spareBtn.hidden = !spareShown;
    this.spareBtn.style.display = spareShown ? '' : 'none';
    this.spareBtn.disabled = spareDisabled;
    this.spareBtn.classList.toggle('is-used', spareUsedUi);
    this.spareBtn.classList.toggle('is-armed', armedUi);
    this.spareBtn.setAttribute('aria-pressed', armedUi ? 'true' : 'false');
    const spareLabel = invMode
      ? `气球 ${this.inventoryBalloons >= INFINITE_INVENTORY ? '∞' : `×${this.inventoryBalloons}`}`
      : '备用气球';
    if (spareLabel !== this.lastSpareLabel) {
      this.lastSpareLabel = spareLabel;
      this.spareBtn.innerHTML = `${BALLOON_ICON_SVG}<span class="cr-prop-label">${spareLabel}</span>`;
    }
    this.spareBtn.setAttribute(
      'aria-label',
      invMode
        ? '气球：点按后选择糖果或可挂圆木盘放置气球'
        : '备用气球：每局 1 个，点按挂到糖果上',
    );

    this.candyBtn.disabled = candyDisabled;
    this.candyBtn.classList.toggle('is-used', candyUsedUi);
    this.candyBtn.setAttribute('aria-pressed', 'false');
    const candyLabel = `加糖 ${
      this.inventoryCandies >= INFINITE_INVENTORY ? '∞' : `×${this.inventoryCandies}`
    }`;
    if (candyLabel !== this.lastCandyLabel) {
      this.lastCandyLabel = candyLabel;
      this.candyBtn.innerHTML = `${CANDY_ICON_SVG}<span class="cr-prop-label">${candyLabel}</span>`;
    }

    this.restartBtn.hidden = restartHidden;
    this.restartBtn.disabled = !canRestart;
  }

  private readonly onHandBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing' || this.demoActive) return;
    if (this.handGrabbing) return;
    if (this.inventoryHands <= 0) return;
    this.sfx.unlock();
    this.handArmed = !this.handArmed;
    if (this.handArmed) this.balloonArmed = false;
    this.sfx.play('ui');
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onFreezeBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing' || this.demoActive) return;
    if (this.freezeLeft > 0 || this.inventoryFreezes <= 0) return;
    this.sfx.unlock();
    if (this.inventoryFreezes < INFINITE_INVENTORY) this.inventoryFreezes -= 1;
    this.freezeLeft = FREEZE_DURATION;
    this.sfx.play('ui');
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onCandyBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing' || this.demoActive) return;
    if (this.inventoryCandies <= 0) return;
    this.sfx.unlock();
    this.dropExtraCandy(true);
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onHintBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    this.sfx.unlock();
    this.hintLeft = HINT_DURATION;
    this.hintStepIndex = 0;
    this.hintWaitActive = false;
    this.sfx.play('ui');
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onSpareBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    if (this.handGrabbing) return;
    this.sfx.unlock();
    const invMode = this.inventoryBalloons > 0;
    if (invMode) {
      if (this.inventoryBalloons <= 0) return;
      this.balloonArmed = !this.balloonArmed;
      if (this.balloonArmed) this.handArmed = false;
      this.sfx.play('ui');
      this.updatePropsUi();
      this.syncView();
      this.renderer.draw(this.view);
      return;
    }
    this.handArmed = false;
    this.useSpare();
  };

  private readonly onDemoBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    this.sfx.unlock();
    if (this.demoActive) {
      this.stopDemo('user');
      return;
    }
    this.startDemo();
  };

  private readonly onRestartBtnClick = (): void => {
    if (this.menuOpen || this.paused) return;
    const phase = this.phase;
    if (phase !== 'playing' && phase !== 'intro' && phase !== 'winOverlay' && phase !== 'failOverlay') return;
    this.sfx.unlock();
    this.sfx.play('ui');
    this.stopDemo('restart');
    this.time = 0;
    this.particleCursor = 0;
    this.ctx.setScore(0);
    this.loadLevel(this.levelIndex, 1, { showIntro: false, keepRun: false });
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onDemoTipClick = (): void => {
    if (this.demoActive) this.stopDemo('tip');
  };

  private readonly onGameBlur = (): void => {
    if (this.demoActive) this.stopDemo('blur');
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden && this.demoActive) this.stopDemo('visibility');
  };

  private readonly onBlockPauseKey = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyP' && event.code !== 'Escape') return;
    // 选关弹层打开时把 Esc/P 留给弹层处理（只关闭弹层，不会进入暂停）
    if (this.menuOpen) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  private readonly onBlockVisibilityPause = (event: Event): void => {
    if (!document.hidden) return;
    if (this.demoActive) this.stopDemo('visibility');
    event.stopImmediatePropagation();
  };

  // ---------- 选关弹层 ----------

  private buildLevelsUi(): void {
    this.levelsRoot.className = 'cr-levels';
    this.levelsRoot.setAttribute('role', 'dialog');
    this.levelsRoot.setAttribute('aria-modal', 'true');
    this.levelsRoot.setAttribute('aria-label', '选择关卡');
    this.levelsRoot.hidden = true;

    const panel = document.createElement('div');
    panel.className = 'cr-levels-panel';
    if (SCENES_PER_LEVEL === 1) panel.classList.add('is-replica');

    const head = document.createElement('div');
    head.className = 'cr-levels-head';
    const headText = document.createElement('div');
    headText.className = 'cr-levels-head-text';
    this.levelsTitle.className = 'cr-levels-title';
    this.levelsTitle.textContent = '选择关卡';
    this.levelsSummary.className = 'cr-levels-summary';
    this.levelsSummary.textContent = `已收集糖星 0 / ${LEVEL_COUNT * STARS_PER_LEVEL}`;
    headText.append(this.levelsTitle, this.levelsSummary);

    this.levelsClose.type = 'button';
    this.levelsClose.className = 'cr-levels-close';
    this.levelsClose.setAttribute('aria-label', '关闭选关');
    this.levelsClose.textContent = '✕';
    head.append(headText, this.levelsClose);

    this.levelsBody.className = 'cr-levels-body';

    const foot = document.createElement('p');
    foot.className = 'cr-levels-foot';
    foot.textContent = '复刻关卡全部解锁 · 点选关卡直接开始 · Esc 关闭';

    panel.append(head, this.levelsBody, foot);
    this.levelsRoot.append(panel);
    this.ctx.hud.append(this.levelsRoot);

    this.levelsClose.addEventListener('click', this.onLevelsCloseClick);
    this.levelsRoot.addEventListener('click', this.onLevelsBackdropClick);
    this.levelsBody.addEventListener('click', this.onLevelsBodyClick);
  }

  private getUnlockedMax(): number {
    return LEVEL_COUNT;
  }

  private starsForLevel(id: number): number {
    const raw = this.progress.stars[String(id)];
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
    return clamp(Math.floor(value), 0, STARS_PER_LEVEL);
  }

  private openLevels(): void {
    if (this.menuOpen) return;
    if (this.phase === 'ready' || this.phase === 'ended') return;
    this.stopDemo('menu');
    this.menuOpen = true;
    this.cancelPointer();
    this.view.hintGuide = null;
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
    this.renderer.draw(this.view);
    this.updatePropsUi();
    this.levelsLastFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.renderLevels();
    this.levelsRoot.hidden = false;
    this.levelsRoot.classList.add('is-open');
    this.levelsBody.scrollTop = 0;
    window.addEventListener('keydown', this.onLevelsKeyDown, true);
    this.sfx.play('ui');
    const current = this.levelsBody.querySelector<HTMLButtonElement>(
      '.cr-level-card.is-current:not(:disabled)',
    );
    const firstUnlocked = this.levelsBody.querySelector<HTMLButtonElement>(
      '.cr-level-card:not(:disabled)',
    );
    (current ?? firstUnlocked ?? this.levelsClose).focus({ preventScroll: true });
  }

  private closeLevels(restoreFocus = true): void {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    this.levelsRoot.classList.remove('is-open');
    this.levelsRoot.hidden = true;
    window.removeEventListener('keydown', this.onLevelsKeyDown, true);
    this.levelsBody.replaceChildren();
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
    if (restoreFocus) {
      const target = this.levelsBtn.isConnected ? this.levelsBtn : this.levelsLastFocus;
      target?.focus({ preventScroll: true });
    }
    this.levelsLastFocus = null;
  }

  private renderLevels(): void {
    const unlockedMax = this.getUnlockedMax();
    let totalStars = 0;
    for (let id = 1; id <= LEVEL_COUNT; id++) totalStars += this.starsForLevel(id);
    this.levelsSummary.textContent = `已收集糖星 ${totalStars} / ${LEVEL_COUNT * STARS_PER_LEVEL}`;

    const chapters = new Map<number, LevelDef[]>();
    for (const def of LEVELS) {
      const list = chapters.get(def.chapter);
      if (list) list.push(def);
      else chapters.set(def.chapter, [def]);
    }
    const chapterNos = [...chapters.keys()].sort((a, b) => a - b);
    const fragment = document.createDocumentFragment();
    for (const chapterNo of chapterNos) {
      const defs = chapters.get(chapterNo) ?? [];
      const section = document.createElement('section');
      section.className = 'cr-chapter';
      section.dataset.chapter = String(chapterNo);

      const head = document.createElement('div');
      head.className = 'cr-chapter-head';
      const title = document.createElement('h3');
      title.className = 'cr-chapter-title';
      const chapterTitle = CHAPTER_TITLES[chapterNo - 1];
      title.textContent = chapterTitle ? `第 ${chapterNo} 章 · ${chapterTitle}` : `第 ${chapterNo} 章`;
      let chapterStars = 0;
      for (const def of defs) chapterStars += this.starsForLevel(def.id);
      const progressEl = document.createElement('span');
      progressEl.className = 'cr-chapter-progress';
      progressEl.textContent = `${chapterStars} / ${defs.length * STARS_PER_LEVEL}`;
      head.append(title, progressEl);

      const grid = document.createElement('div');
      grid.className = 'cr-level-grid';
      for (const def of defs) grid.append(this.createLevelCard(def.id, unlockedMax));
      section.append(head, grid);
      fragment.append(section);
    }
    this.levelsBody.replaceChildren(fragment);
  }

  private createLevelCard(id: number, unlockedMax: number): HTMLButtonElement {
    const def = levelById(id);
    const name = LEVEL_NAMES[id - 1] ?? def.name;
    const unlocked = id <= unlockedMax;
    const stars = this.starsForLevel(id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cr-level-card';
    card.dataset.level = String(id);
    if (id === this.levelIndex) card.classList.add('is-current');
    if (!unlocked) {
      card.classList.add('is-locked');
      card.disabled = true;
      card.setAttribute('aria-label', `关卡 ${def.code} ${name}，未解锁`);
    } else {
      if (stars > 0) card.classList.add('is-cleared');
      card.setAttribute('aria-label', `关卡 ${def.code} ${name}，已获得 ${stars} 颗糖星`);
    }

    const num = document.createElement('span');
    num.className = 'cr-level-num';
    num.textContent = def.code;

    const nameEl = document.createElement('span');
    nameEl.className = 'cr-level-name';
    nameEl.textContent = name;

    const starRow = document.createElement('span');
    starRow.className = 'cr-level-stars';
    for (let i = 0; i < STARS_PER_LEVEL; i++) {
      const star = document.createElement('span');
      star.className = i < stars ? 'cr-star is-earned' : 'cr-star';
      star.textContent = '★';
      star.setAttribute('aria-hidden', 'true');
      starRow.append(star);
    }

    card.append(num, nameEl, starRow);
    if (!unlocked) {
      const lock = document.createElement('span');
      lock.className = 'cr-level-lock';
      lock.innerHTML = LOCK_ICON_SVG;
      lock.append('未解锁');
      card.append(lock);
    }
    return card;
  }

  private startLevelFromMenu(id: number): void {
    this.closeLevels(false);
    this.requestedLevel = id;
    this.score = 0;
    this.attempts = MAX_ATTEMPTS;
    this.scoredStars.clear();
    this.scoredClears.clear();
    this.time = 0;
    this.particleCursor = 0;
    this.physicsTime = 0;
    this.ctx.setScore(0);
    this.cancelPointer();
    this.loadLevel(id, 1, { showIntro: true, keepRun: false });
    this.sfx.play('ui');
    this.updateHud(true);
    this.syncView();
    this.renderer.draw(this.view);
  }

  private trapLevelsFocus(event: KeyboardEvent): void {
    const focusables = Array.from(
      this.levelsRoot.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Node && this.levelsRoot.contains(active);
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private readonly onLevelsBtnClick = (): void => {
    if (this.menuOpen) return;
    if (this.phase === 'ready' || this.phase === 'ended') return;
    this.openLevels();
  };

  private readonly onLevelsCloseClick = (): void => {
    this.closeLevels();
  };

  private readonly onLevelsBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.levelsRoot) this.closeLevels();
  };

  private readonly onLevelsBodyClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const card = target.closest('.cr-level-card');
    if (!(card instanceof HTMLButtonElement)) return;
    event.stopPropagation();
    if (card.disabled) return;
    const rawId = card.dataset.level;
    const id = rawId ? Number(rawId) : Number.NaN;
    if (!Number.isInteger(id) || id < 1 || id > LEVEL_COUNT) return;
    if (id > this.getUnlockedMax()) return;
    if (this.phase === 'ended') return;
    this.startLevelFromMenu(id);
  };

  private readonly onLevelsKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      this.closeLevels();
      return;
    }
    if (event.code === 'Tab') this.trapLevelsFocus(event);
  };

  // ---------- 输入 ----------

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly onTouchMove = (event: TouchEvent): void => {
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.menuOpen) return;
    this.sfx.unlock();
    if (this.paused) return;
    if (this.handGrabbing) return;
    if (this.phase === 'winOverlay') {
      this.sfx.play('ui');
      this.afterWin();
      return;
    }
    if (this.phase === 'failOverlay') {
      this.sfx.play('ui');
      this.afterFail();
      return;
    }
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    const x = (event.clientX - rect.left - layout.originX) / layout.scale;
    const y = (event.clientY - rect.top - layout.originY) / layout.scale;
    // 魔法手已武装：点中糖果半径内优先抓取；点其他位置取消武装并继续原有切绳/点按
    if (this.phase === 'playing' && this.handArmed && this.inventoryHands > 0) {
      const hdx = x - this.candy.x;
      const hdy = y - this.candy.y;
      if (hdx * hdx + hdy * hdy <= HAND_GRAB_RADIUS * HAND_GRAB_RADIUS) {
        this.beginHandGrab(event);
        if (event.cancelable) event.preventDefault();
        return;
      }
      this.handArmed = false;
      this.updatePropsUi();
      this.syncView();
    }
    if (this.handleTap(x, y)) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (this.activePointerId !== null) return;
    this.activePointerId = event.pointerId;
    try {
      this.ctx.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 个别环境不支持指针捕获，忽略即可
    }
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pushTrail(x, y);
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.menuOpen || this.paused) return;
    if (this.handGrabbing && event.pointerId === this.handPointerId) {
      const rect = this.ctx.canvas.getBoundingClientRect();
      const layout = this.renderer.layout;
      const hx = (event.clientX - rect.left - layout.originX) / layout.scale;
      const hy = (event.clientY - rect.top - layout.originY) / layout.scale;
      this.candy.x = clamp(hx, HAND_MIN_X, STAGE_WIDTH - HAND_MIN_X);
      this.candy.y = clamp(hy, HAND_MIN_Y, HAND_MAX_Y);
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.syncView();
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.pointerId !== this.activePointerId) return;
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    const offsetX = rect.left + layout.originX;
    const offsetY = rect.top + layout.originY;
    const scale = layout.scale;
    const maybeCoalesced = (event as unknown as { getCoalescedEvents?: () => PointerEvent[] })
      .getCoalescedEvents;
    const coalesced = typeof maybeCoalesced === 'function' ? maybeCoalesced.call(event) : null;
    if (coalesced && coalesced.length > 0) {
      for (const ev of coalesced) {
        this.processPointerSample(ev.clientX, ev.clientY, offsetX, offsetY, scale);
      }
    } else {
      this.processPointerSample(event.clientX, event.clientY, offsetX, offsetY, scale);
    }
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.handGrabbing && event.pointerId === this.handPointerId) {
      this.releaseHandGrab();
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.pointerId !== this.activePointerId) return;
    try {
      this.ctx.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // 已释放或环境不支持，忽略
    }
    this.activePointerId = null;
  };

  private beginHandGrab(event: PointerEvent): void {
    this.cancelPointer();
    if (this.inventoryHands < INFINITE_INVENTORY) this.inventoryHands -= 1;
    this.handArmed = false;
    this.handGrabbing = true;
    this.handHold = 0;
    this.handPointerId = event.pointerId;
    this.candy.vx = 0;
    this.candy.vy = 0;
    this.trail.length = 0;
    // 抓取绕过切绳：清掉首切保持标记，让松手后物理立即按绳约束/重力继续
    if (this.awaitingFirstCut) this.noteFirstCut();
    this.accumulator = 0;
    try {
      this.ctx.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 个别环境不支持指针捕获，忽略即可
    }
    this.sfx.play('ui');
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private releaseHandGrab(): void {
    if (!this.handGrabbing) return;
    const id = this.handPointerId;
    this.handGrabbing = false;
    this.handPointerId = null;
    this.handHold = 0;
    if (id !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(id);
      } catch {
        // 已释放或环境不支持，忽略
      }
    }
    this.accumulator = 0;
    this.updatePropsUi();
    this.syncView();
  }

  private cancelPointer(): void {
    if (this.handGrabbing || this.handPointerId !== null) {
      const hid = this.handPointerId;
      this.handGrabbing = false;
      this.handHold = 0;
      this.handPointerId = null;
      if (hid !== null) {
        try {
          this.ctx.canvas.releasePointerCapture(hid);
        } catch {
          // ignore
        }
      }
      this.accumulator = 0;
    }
    this.handArmed = false;
    const id = this.activePointerId;
    if (id !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(id);
      } catch {
        // ignore
      }
      this.activePointerId = null;
    }
    this.trail.length = 0;
  }

  /** 点按命中：Roto/团仔 → 吊盖气球 → 红气球 → 1-7 糖果挂备用气球 */
  private handleTap(x: number, y: number): boolean {
    if (this.level.code === '1-15' && this.cradle15) {
      if (this.tryCutCradle15At(x, y)) return true;
    }
    if (this.level.code === '1-17' && this.blow17) {
      if (this.tryTapBlow17(x, y)) return true;
    }
    if (this.level.code === '1-19' && this.carry19) {
      if (this.tryTapCarry19(x, y)) return true;
    }
    if (this.level.code === '1-20' && this.lift20) {
      if (this.tryTapLift20(x, y)) return true;
    }
    if (this.level.code === '1-21' && this.net21) {
      if (this.tryTapNet21(x, y)) return true;
    }
    if (this.level.code === '1-23' && this.cradle23) {
      if (this.tryTapCradle23(x, y)) return true;
    }
    if (this.level.code === '1-24' && this.claw24) {
      if (this.tryTapClaw24(x, y)) return true;
    }
    const roto = this.roto;
    // 1-13 carrier 不再由点按 Roto 触发旧飞行（改由真实滑动割断圆盘绳/糖果绳）
    if (roto && roto.mode !== 'carrier' && roto.carrying && !roto.omFalling) {
      const bx = roto.x;
      const by = roto.y;
      const ox = roto.x + roto.omNomDx;
      const oy = roto.y + roto.omNomDy;
      const hitBody = (x - bx) * (x - bx) + (y - by) * (y - by) <= 62 * 62;
      const hitOm = (x - ox) * (x - ox) + (y - oy) * (y - oy) <= 84 * 84;
      if (hitBody || hitOm) {
        this.dropRoto();
        return true;
      }
    }
    for (let i = 0; i < this.blowers.length; i++) {
      const bl = this.blowers[i];
      if (Math.hypot(x - bl.x, y - bl.y) <= bl.radius) {
        this.tapBlower(i);
        return true;
      }
    }
    for (const cover of this.covers) {
      if (!cover.active || cover.falling) continue;
      const dx = x - cover.balloon.x;
      const dy = y - cover.balloon.y;
      const r = cover.balloon.radius + 20;
      if (dx * dx + dy * dy <= r * r) {
        this.popCover(cover);
        return true;
      }
    }
    // 气球点按容错：选最近的气球；1-5 单气球且手势手形覆盖气球，扩大触控半径避免手指偏一点就点不破；
    // 其它关卡保持原半径，避免多气球/相邻可点目标误点。
    const balloonPad =
      (this.level.code === '1-5' || this.level.code === '1-8') && this.balloons.length === 1
        ? 48
        : this.level.code === '1-7'
          ? 28
          : 18;
    let hitBalloon = -1;
    let hitDist2 = Infinity;
    for (let i = 0; i < this.balloons.length; i++) {
      const b = this.balloons[i];
      if (!b.alive) continue;
      const dx = x - b.x;
      const dy = y - b.y;
      const r = b.radius + balloonPad;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r * r && d2 < hitDist2) {
        hitBalloon = i;
        hitDist2 = d2;
      }
    }
    if (hitBalloon >= 0) {
      this.popBalloonAt(hitBalloon);
      return true;
    }
    // 教程手势容错：点在指向气球的手形/目标圈内也算点中气球。
    const tapGuide = this.tutorialGuideView;
    if (tapGuide && tapGuide.kind === 'tap' && this.tutorialDef) {
      const gdx = x - tapGuide.x;
      const gdy = y - tapGuide.y;
      const gr = Math.max((tapGuide.radius ?? 40) + 64, 108);
      if (gdx * gdx + gdy * gdy <= gr * gr) {
        if (this.tutorialDef.id === 'balloon') {
          const idx = this.tutorialDef.balloon ?? 0;
          if (this.balloons[idx]?.alive) {
            this.popBalloonAt(idx);
            return true;
          }
        } else if (this.tutorialDef.id === 'spare') {
          if (this.level.spareBalloon && this.spareAvailable && !this.spareUsed) {
            this.useSpare();
            return true;
          }
        } else if (this.tutorialDef.id === 'item' && this.balloonArmed) {
          if (this.placeInventoryBalloon('candy')) return true;
        } else if (this.tutorialDef.id === 'roto' && this.roto && this.roto.carrying && !this.roto.omFalling) {
          this.dropRoto();
          return true;
        }
      }
    }
    if (this.balloonArmed) {
      const cdx = x - this.candy.x;
      const cdy = y - this.candy.y;
      if (cdx * cdx + cdy * cdy <= 52 * 52) {
        if (this.placeInventoryBalloon('candy')) return true;
      }
      for (let i = this.logs.length - 1; i >= 0; i--) {
        const log = this.logs[i];
        if (!log.balloonable) continue;
        const r = log.r + 18;
        const ldx = x - log.x;
        const ldy = y - log.y;
        if (ldx * ldx + ldy * ldy <= r * r) {
          if (this.placeInventoryBalloon(i)) return true;
        }
      }
      // 点击空白取消武装
      this.balloonArmed = false;
      this.updatePropsUi();
      this.syncView();
      this.renderer.draw(this.view);
      return true;
    }
    if (this.level.spareBalloon && this.spareAvailable && !this.spareUsed) {
      const dx = x - this.candy.x;
      const dy = y - this.candy.y;
      if (dx * dx + dy * dy <= 52 * 52) {
        this.useSpare();
        return true;
      }
    }
    return false;
  }

  private tapBlower(index: number): void {
    const bl = this.blowers[index];
    if (!bl) return;
    if (this.level.code === '1-20' && this.lift20) {
      if (this.physicsTime < bl.cooldownUntil) return;
      bl.blowUntil = this.physicsTime + 1.2;
      bl.cooldownUntil = bl.blowUntil + 0.25;
      bl.tapped = true;
      this.blowLift20();
      return;
    }
    if (this.physicsTime < bl.cooldownUntil) return;
    const dur = this.level.code === '1-15' ? Math.max(bl.duration, 0.75) : bl.duration;
    bl.blowUntil = this.physicsTime + dur;
    bl.cooldownUntil = bl.blowUntil + 0.25;
    bl.tapped = true;
    if (this.level.code === '1-17' && this.blow17) {
      if (this.phase === 'intro') this.endIntro();
      if (this.blow17.stage === 'idle') this.blow17.stage = 'active';
      this.blow17.active = true;
    }
    if (this.level.code === '1-15' && this.cradle15 && this.cradle15.stage === 'idle') {
      // 1-15：点按喷壶给秋千角速度冲量（左壶向右推、右壶向左推）
      const sign = bl.dirX >= 0 ? 1 : -1;
      this.cradle15.swayVel += sign * 1.1;
    }
  }

  private processPointerSample(
    clientX: number,
    clientY: number,
    offsetX: number,
    offsetY: number,
    scale: number,
  ): void {
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    const x = (clientX - offsetX) / scale;
    const y = (clientY - offsetY) / scale;
    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    const minSwipe = Math.max(MIN_SWIPE, MIN_SWIPE_CSS / Math.max(scale, 1e-6));
    if (dx * dx + dy * dy < minSwipe * minSwipe) return;
    this.cutAlongSegment(this.lastPointerX, this.lastPointerY, x, y, scale);
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pushTrail(x, y);
  }

  private pushTrail(x: number, y: number): void {
    if (this.trail.length >= 32) this.trail.shift();
    this.trail.push({ x, y, age: 0 });
  }

  private cutAlongSegment(x0: number, y0: number, x1: number, y1: number, scale: number): void {
    if (this.level.code === '1-15' && this.cradle15) {
      this.cradle15CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-16' && this.hang16) {
      this.hang16CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-18' && this.relay18) {
      this.relay18CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-19' && this.carry19) {
      this.carry19CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-20' && this.lift20) {
      this.lift20CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-21' && this.net21) {
      this.net21CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-22' && this.relay22) {
      this.relay22CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-23' && this.cradle23) {
      this.cradle23CutAlong(x0, y0, x1, y1);
    }
    if (this.level.code === '1-24' && this.claw24) {
      this.claw24CutAlong(x0, y0, x1, y1);
    }
    const cutTolerance = Math.max(CUT_TOLERANCE, CUT_TOLERANCE_CSS / Math.max(scale, 1e-6));
    const tolSq = cutTolerance * cutTolerance;
    if (this.level.code === '1-14' && this.swing14) {
      for (let i = 0; i < this.swing14.logs.length; i++) {
        const lg = this.swing14.logs[i];
        const rt = this.logs[i];
        if (!lg || !rt || lg.cut || lg.gone) continue;
        closestSegSeg(this.candy.x, this.candy.y, rt.x, rt.y, x0, y0, x1, y1, this.closest);
        if (this.closest.d2 <= tolSq * 1.2) this.cutSwing14Log(i);
      }
    }
    for (const rope of this.ropes) {
      if (rope.cut) continue;
      sampleRope(
        rope.ax,
        rope.ay,
        this.candy.x,
        this.candy.y,
        rope.l0,
        this.scratchX,
        this.scratchY,
      );
      for (let i = 0; i < 8; i++) {
        closestSegSeg(
          this.scratchX[i],
          this.scratchY[i],
          this.scratchX[i + 1],
          this.scratchY[i + 1],
          x0,
          y0,
          x1,
          y1,
          this.closest,
        );
        if (this.closest.d2 <= tolSq) {
          this.cutRope(rope, this.closest.x, this.closest.y);
          break;
        }
      }
    }
    for (const plank of this.planks) {
      if (plank.fixed || plank.falling) continue;
      if (plank.leftPeg && !plank.leftCut) {
        closestSegSeg(
          plank.leftPeg.x,
          plank.leftPeg.y,
          plank.x1,
          plank.y1,
          x0,
          y0,
          x1,
          y1,
          this.closest,
        );
        if (this.closest.d2 <= tolSq) {
          this.cutPlank(plank, 'left', this.closest.x, this.closest.y);
        }
      }
      if (plank.rightPeg && !plank.rightCut) {
        closestSegSeg(
          plank.rightPeg.x,
          plank.rightPeg.y,
          plank.x2,
          plank.y2,
          x0,
          y0,
          x1,
          y1,
          this.closest,
        );
        if (this.closest.d2 <= tolSq) {
          this.cutPlank(plank, 'right', this.closest.x, this.closest.y);
        }
      }
    }
    // 1-13 carrier：左右两根悬吊绳可被真实划动割断（右侧圆盘绳 / 左侧糖果绳）
    if (this.level.code === '1-13' && this.roto && this.roto.mode === 'carrier') {
      const roto = this.roto;
      const def = this.level.roto;
      if (!roto.carrierCandyRopeCut) {
        const ax = def?.carrierCandyAnchor?.x ?? 697;
        const ay = (def?.carrierCandyAnchor?.y ?? 98) + 14;
        const bx = this.candy.x;
        const by = this.candy.y - 24;
        closestSegSeg(ax, ay, bx, by, x0, y0, x1, y1, this.closest);
        if (this.closest.d2 <= tolSq) {
          this.cutCarrierRope(0, this.closest.x, this.closest.y);
        }
      }
      if (
        !roto.carrierLogCut &&
        !roto.logHeld &&
        !roto.carrierLogGone &&
        !roto.carrierLogFalling
      ) {
        const ax = def?.carrierLogAnchor?.x ?? 841;
        const ay = (def?.carrierLogAnchor?.y ?? 94) + 14;
        const bx = roto.logX;
        const by = roto.logY - roto.logR + 4;
        closestSegSeg(ax, ay, bx, by, x0, y0, x1, y1, this.closest);
        if (this.closest.d2 <= tolSq) {
          this.cutCarrierRope(1, this.closest.x, this.closest.y);
        }
      }
    }
    // 1-12 圆木链：每段链绳都可被真实划动割断（一条划动可同时割断多条链/多段）
    for (const chain of this.logChains) {
      const n = chain.logs.length;
      const nodes: { x: number; y: number }[] = [
        { x: chain.ax, y: chain.ay },
        ...chain.logs.map((l) => ({ x: l.x, y: l.y })),
        { x: chain.bx, y: chain.by },
      ];
      for (let s = 0; s <= n; s++) {
        if (chain.cutSegments[s]) continue;
        const a = nodes[s];
        const b = nodes[s + 1];
        if (!a || !b) continue;
        closestSegSeg(a.x, a.y, b.x, b.y, x0, y0, x1, y1, this.closest);
        if (this.closest.d2 <= tolSq) {
          this.cutLogChainSegment(chain, s, this.closest.x, this.closest.y);
        }
      }
    }
  }

  /** 1-12 圆木链默认断段：中间偏右段（n=3 → 2，即 logs[1]→logs[2]） */
  private chainCutSegment(chain: LogChainRuntime): number {
    const n = chain.logs.length;
    return Math.min(n, Math.max(1, Math.ceil(n / 2)));
  }

  /** 1-12 圆木链某段当前端点（nodes[segment] → nodes[segment+1]） */
  private logChainSegmentEndpoints(
    chain: LogChainRuntime,
    segment: number,
  ): { ax: number; ay: number; bx: number; by: number } | null {
    const n = chain.logs.length;
    if (!Number.isInteger(segment) || segment < 0 || segment > n) return null;
    const nodes: { x: number; y: number }[] = [
      { x: chain.ax, y: chain.ay },
      ...chain.logs.map((l) => ({ x: l.x, y: l.y })),
      { x: chain.bx, y: chain.by },
    ];
    const a = nodes[segment];
    const b = nodes[segment + 1];
    if (!a || !b) return null;
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  }

  /**
   * 1-12 划断圆木链的一段绳：首次割断时激活该链，并按割点给左右两侧圆木盘初速（左向左、右向右），
   * 让半链向两侧垂落；后续再割同链其它段只断绳不重置已有速度。
   */
  private cutLogChainSegment(
    chain: LogChainRuntime,
    segment: number,
    cutX: number,
    cutY: number,
  ): void {
    if (segment < 0 || segment > chain.logs.length) return;
    if (chain.cutSegments[segment]) return;
    chain.cutSegments[segment] = true;
    if (!chain.active) {
      chain.active = true;
      this.chainsActive = true;
      const n = chain.logs.length;
      for (let i = 0; i < n; i++) {
        const log = chain.logs[i];
        log.vx = i < segment ? -CHAIN_RELEASE_PUSH : CHAIN_RELEASE_PUSH;
        log.vy = 0;
      }
    }
    this.noteFirstCut();
    this.spawnFiberBurst(cutX, cutY);
    this.sfx.play('cut');
    this.endIntro();
    this.syncView();
  }

  /**
   * 1-13 划断 carrier 悬吊绳：rope=0 左侧糖果绳（释放糖果，从静止开始仅受重力竖直下落，
   * 之后由圆木盘运动学推挤、走正常物理），rope=1 右侧圆盘绳（圆盘开始下落，由下方等待的 Roto 接住）。
   */
  private cutCarrierRope(rope: number, cutX: number, cutY: number): void {
    const roto = this.roto;
    if (!roto || roto.mode !== 'carrier') return;
    if (rope === 0) {
      if (roto.carrierCandyRopeCut) return;
      roto.carrierCandyRopeCut = true;
      roto.released = true;
      // 原版：割断糖果绳后糖果无水平初速度，先竖直下落落到小飞侠举着的圆木盘顶
      this.candy.vx = 0;
      this.candy.vy = 0;
    } else if (rope === 1) {
      if (roto.carrierLogCut) return;
      roto.carrierLogCut = true;
      roto.carrierLogFalling = true;
      roto.carrierLogVy = 0;
    } else {
      return;
    }
    this.noteFirstCut();
    this.spawnFiberBurst(cutX, cutY);
    this.sfx.play('cut');
    this.endIntro();
    this.syncView();
  }

  private cutRope(rope: RopeRuntime, cutX: number, cutY: number): void {
    this.noteFirstCut();
    rope.cut = true;
    rope.cutX = cutX;
    rope.cutY = cutY;
    rope.cutCandyX = this.candy.x;
    rope.cutCandyY = this.candy.y;
    this.remnants.push({
      kind: 0,
      ax: rope.ax,
      ay: rope.ay,
      cutX,
      cutY,
      candyX: this.candy.x,
      candyY: this.candy.y,
      colorIndex: rope.colorIndex,
      age: 0,
      maxAge: CUT_TAIL_TIME,
    });
    this.remnants.push({
      kind: 1,
      ax: rope.ax,
      ay: rope.ay,
      cutX,
      cutY,
      candyX: this.candy.x,
      candyY: this.candy.y,
      colorIndex: rope.colorIndex,
      age: 0,
      maxAge: CUT_TAIL_TIME,
    });
    this.spawnFiberBurst(cutX, cutY);
    this.sfx.play('cut');
    this.endIntro();
  }

  private cutPlank(plank: PlankRuntime, side: 'left' | 'right', cutX: number, cutY: number): void {
    if (plank.fixed || plank.falling) return;
    if (side === 'left' && (plank.leftCut || !plank.leftPeg)) return;
    if (side === 'right' && (plank.rightCut || !plank.rightPeg)) return;
    const peg = side === 'left' ? plank.leftPeg : plank.rightPeg;
    if (!peg) return;
    this.noteFirstCut();
    if (side === 'left') plank.leftCut = true;
    else plank.rightCut = true;
    for (const rel of this.level.releaseRopesOnPlankCut ?? []) {
      if (rel.plank !== plank.index || rel.side !== side) continue;
      for (const ri of rel.ropes) {
        if (rel.delay && rel.delay > 0) {
          this.pendingRopeReleases.push({ index: ri, due: this.physicsTime + rel.delay, cutX, cutY });
          continue;
        }
        const rope = this.ropes[ri];
        if (rope && !rope.cut) this.cutRope(rope, cutX, cutY);
      }
    }
    this.remnants.push({
      kind: 0,
      ax: peg.x,
      ay: peg.y,
      cutX,
      cutY,
      candyX: this.candy.x,
      candyY: this.candy.y,
      colorIndex: side === 'left' ? 0 : 1,
      age: 0,
      maxAge: CUT_TAIL_TIME,
    });
    this.spawnFiberBurst(cutX, cutY);
    this.sfx.play('cut');
    this.endIntro();
    const otherAttached =
      side === 'left'
        ? plank.rightPeg !== null && !plank.rightCut
        : plank.leftPeg !== null && !plank.leftCut;
    if (otherAttached) {
      // 左绳断 → 绕右端转；右绳断 → 绕左端转
      this.startPlankRotation(plank, side === 'left' ? 1 : -1);
    } else {
      this.dropPlank(plank);
    }
  }

  private startPlankRotation(plank: PlankRuntime, pivotSide: -1 | 1): void {
    if (plank.fixed || plank.falling || plank.rotating) return;
    plank.rotating = true;
    plank.pivotSide = pivotSide;
    if (pivotSide === -1) {
      plank.pivotX = plank.baseX1;
      plank.pivotY = plank.baseY1;
    } else {
      plank.pivotX = plank.baseX2;
      plank.pivotY = plank.baseY2;
    }
    plank.angle = 0;
    plank.omega = 0;
  }

  private knockPlank(plank: PlankRuntime, impactSpeed: number): void {
    const kd = plank.knockdown;
    if (!kd || plank.fixed || plank.knocked || plank.falling) return;
    plank.knocked = true;
    plank.settled = false;
    plank.rotating = true;
    plank.pivotSide = kd.pivotEnd === 1 ? -1 : 1;
    if (plank.pivotSide === -1) {
      plank.pivotX = plank.baseX1;
      plank.pivotY = plank.baseY1;
    } else {
      plank.pivotX = plank.baseX2;
      plank.pivotY = plank.baseY2;
    }
    const baseAng =
      plank.pivotSide === -1
        ? Math.atan2(plank.baseY2 - plank.baseY1, plank.baseX2 - plank.baseX1)
        : Math.atan2(plank.baseY1 - plank.baseY2, plank.baseX1 - plank.baseX2);
    plank.knockBaseAngle = baseAng + Math.PI / 2;
    plank.angle = 0;
    const L = Math.hypot(plank.baseX2 - plank.baseX1, plank.baseY2 - plank.baseY1);
    plank.omega = ((kd.kick ?? 1.1) * impactSpeed) / Math.max(60, L);
    this.spawnPegBurst(plank.x1, plank.y1);
    this.sfx.play('bounce');
  }

  private dropPlank(plank: PlankRuntime): void {
    if (plank.fixed || plank.falling) return;
    plank.rotating = false;
    plank.pivotSide = 0;
    plank.falling = true;
    plank.fallVx = 0;
    plank.fallVy = 60;
    plank.omega = plank.omega !== 0 ? plank.omega : 0.8;
  }

  /** 1-14：点破红气球。第一次：剩余气球牵糖果沿弧线荡过三星并悬停；第二次：糖果落向团仔嘴。 */
  private popBalloon14(index: number): void {
    const st = this.swing14;
    const def = this.level.swing14;
    const b = this.balloons[index];
    if (!st || !def || !b || !b.alive) return;
    this.noteFirstCut();
    b.alive = false;
    b.pop = 1;
    this.spawnBalloonBurst(b.x, b.y);
    this.sfx.play('pop');
    this.endIntro();
    if (st.phase === 'idle') {
      st.remain = index === 0 ? 1 : 0;
      const rem = this.balloons[st.remain];
      st.remStartX = rem ? rem.x : this.candy.x + def.balloonOffset.x;
      st.remStartY = rem ? rem.y : this.candy.y + def.balloonOffset.y;
      st.phase = 'drift';
      st.t = 0;
    } else if (st.phase === 'drift' || st.phase === 'hover') {
      const c = this.candy;
      const mx = this.mouth.x;
      const my = this.mouth.y;
      const late = st.phase === 'hover' || st.t / def.pathSec >= 0.98;
      st.targetMouth = late;
      if (late) {
        const dx = mx - c.x;
        const dy = my - c.y;
        const d = Math.hypot(dx, dy) || 1;
        c.vx = (dx / d) * 320;
        c.vy = (dy / d) * 320;
      } else {
        c.vx *= 0.35;
        c.vy = 0;
      }
      st.phase = 'fall';
      st.fallT = 0;
    }
    this.updatePropsUi();
    this.syncView();
  }

  private sampleSwing14Path(
    points: readonly { readonly x: number; readonly y: number }[],
    f: number,
  ): { x: number; y: number } {
    const n = points.length;
    if (n === 0) return { x: 0, y: 0 };
    if (n === 1) return { x: points[0].x, y: points[0].y };
    const s = clamp(f, 0, 1) * (n - 1);
    const seg = Math.min(n - 2, Math.floor(s));
    const u = s - seg;
    const p0 = points[Math.max(0, seg - 1)];
    const p1 = points[seg];
    const p2 = points[seg + 1];
    const p3 = points[Math.min(n - 1, seg + 2)];
    const u2 = u * u;
    const u3 = u2 * u;
    const x =
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * u +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * u +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
    return { x, y };
  }

  /** 1-14：划断吊着圆木盘的绳子，让该圆木盘自由落下 */
  private cutSwing14Log(index: number): boolean {
    const st = this.swing14;
    const lg = st?.logs[index];
    const rt = this.logs[index];
    if (!st || !lg || !rt || lg.cut || lg.gone) return false;
    lg.cut = true;
    lg.settled = false;
    lg.t = 0;
    if (Math.abs(rt.vx) < 1e-3) rt.vx = 0;
    if (Math.abs(rt.vy) < 1e-3) rt.vy = 0;
    this.spawnFiberBurst((this.candy.x + rt.x) / 2, (this.candy.y + rt.y) / 2);
    this.sfx.play('cut');
    this.syncView();
    return true;
  }

  /** 1-14 专用轻量状态机（不影响其他关卡气球物理） */
  private updateSwing14(h: number): void {
    const st = this.swing14;
    const def = this.level.swing14;
    if (!st || !def) return;
    const bigLeaf = this.level.leaves?.find((lf) => lf.points.length >= 6);
    const bigPts = bigLeaf ? bigLeaf.points : null;
    const leafRestY = (x: number): number | null => {
      if (!bigPts) return null;
      let topY: number | null = null;
      for (let pi = 0; pi < bigPts.length - 1; pi++) {
        const pa = bigPts[pi];
        const pb = bigPts[pi + 1];
        if (
          x >= Math.min(pa.x, pb.x) &&
          x <= Math.max(pa.x, pb.x) &&
          Math.abs(pb.x - pa.x) > 1e-6
        ) {
          const f = (x - pa.x) / (pb.x - pa.x);
          const y = pa.y + (pb.y - pa.y) * f;
          topY = topY === null ? y : Math.min(topY, y);
        }
      }
      return topY === null ? null : topY - (this.logs[0]?.r ?? 54);
    };
    const c = this.candy;
    const rem = this.balloons[st.remain];
    const off = def.balloonOffset;
    if (st.phase === 'idle') {
      c.x = def.candyStart.x;
      c.y = def.candyStart.y;
      c.vx = 0;
      c.vy = 0;
    } else if (st.phase === 'drift') {
      st.t += h;
      const anchorLg = st.logs[0];
      const anchorRt = this.logs[0];
      if (anchorLg && anchorRt && !anchorLg.cut && !anchorLg.gone) {
        const L = Math.hypot(anchorLg.x0 - def.candyStart.x, anchorLg.y0 - def.candyStart.y);
        const sub = 4;
        const hh = h / sub;
        for (let k = 0; k < sub; k++) {
          c.vy -= 200 * hh;
          c.vx *= 1 - 1.0 * hh;
          c.vy *= 1 - 1.0 * hh;
          c.x += c.vx * hh;
          c.y += c.vy * hh;
          const dx = c.x - anchorRt.x;
          const dy = c.y - anchorRt.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > L) {
            const nx = dx / d;
            const ny = dy / d;
            c.x = anchorRt.x + nx * L;
            c.y = anchorRt.y + ny * L;
            const vn = c.vx * nx + c.vy * ny;
            if (vn > 0) {
              c.vx -= nx * vn;
              c.vy -= ny * vn;
            }
          }
        }
      } else {
        c.vx = 0;
        c.vy = 0;
      }
      c.rot += c.vx * h * 0.004;
      if (rem && rem.alive) {
        const k = clamp(st.t / 0.3, 0, 1);
        const ke = k * k * (3 - 2 * k);
        const tx = c.x + off.x;
        const ty = c.y + off.y;
        rem.x = st.remStartX + (tx - st.remStartX) * ke;
        rem.y = st.remStartY + (ty - st.remStartY) * ke;
        rem.vx = 0;
        rem.vy = 0;
      }
      this.collectStars(c.x, c.y);
      if (st.t >= def.pathSec) st.phase = 'hover';
    } else if (st.phase === 'hover') {
      c.x = def.hover.x;
      c.y = def.hover.y;
      c.vx = 0;
      c.vy = 0;
      if (rem && rem.alive) {
        rem.x = c.x + off.x;
        rem.y = c.y + off.y;
        rem.vx = 0;
        rem.vy = 0;
      }
      this.collectStars(c.x, c.y);
    } else if (st.phase === 'fall') {
      st.fallT += h;
      c.vy += GRAVITY * h;
      if (st.targetMouth) {
        const dx = this.mouth.x - c.x;
        const dy = this.mouth.y - c.y;
        const d = Math.hypot(dx, dy) || 1;
        c.vx += (dx / d) * 1400 * h;
        c.vy += (dy / d) * 700 * h;
      }
      c.vx *= 1 - 0.6 * h;
      c.vy *= 1 - 0.15 * h;
      c.x += c.vx * h;
      c.y += c.vy * h;
      c.rot += c.vx * h * 0.004;
      this.collectStars(c.x, c.y);
      const mouthR = this.level.mouthRadius ?? 80;
      if (st.fallT >= 0.12 && Math.hypot(c.x - this.mouth.x, c.y - this.mouth.y) <= mouthR) {
        this.candyEaten = true;
        st.phase = 'failed';
        this.win();
      } else if (c.y > 980 || st.fallT > 4) {
        st.phase = 'failed';
        this.fail('ground');
      }
    }
    // 圆木盘：未断绳时随糖果悬挂摆动（idle 保持原位）；断绳后自由落下
    if (st.phase !== 'failed') {
      for (let i = 0; i < st.logs.length; i++) {
        const lg = st.logs[i];
        const rt = this.logs[i];
        if (!lg || !rt) continue;
        if (!lg.cut) {
          if (st.phase === 'idle') {
            rt.x = lg.x0;
            rt.y = lg.y0;
            rt.rot = 0;
            rt.vx = 0;
            rt.vy = 0;
          } else if (i === 0) {
            const slideSec = 1.8;
            const f = clamp(st.t / slideSec, 0, 1);
            const e = f * f * (3 - 2 * f);
            const nx = lg.x0 + (lg.rx - lg.x0) * e;
            const ny = leafRestY(nx) ?? lg.ry;
            rt.rot += (nx - rt.x) * 0.01;
            rt.x = nx;
            rt.y = ny;
            rt.vx = 0;
            rt.vy = 0;
          } else {
            const L1 = Math.hypot(lg.x0 - def.candyStart.x, lg.y0 - def.candyStart.y) * 1.45;
            rt.vy += GRAVITY * 0.9 * h;
            rt.x += rt.vx * h;
            rt.y += rt.vy * h;
            rt.rot += rt.vx * h * 0.003;
            rt.vx *= 1 - 0.2 * h;
            rt.vy *= 1 - 0.1 * h;
            let touched = false;
            for (const s of this.leafSegs) {
              const dxs = s.bx - s.ax;
              const dys = s.by - s.ay;
              const len2 = dxs * dxs + dys * dys;
              let tt = 0;
              if (len2 > 1e-9) tt = clamp(((rt.x - s.ax) * dxs + (rt.y - s.ay) * dys) / len2, 0, 1);
              const qx = s.ax + dxs * tt;
              const qy = s.ay + dys * tt;
              const ex = rt.x - qx;
              const ey = rt.y - qy;
              const minD = rt.r + s.r;
              const d2 = ex * ex + ey * ey;
              if (d2 < minD * minD) {
                const d = Math.sqrt(d2);
                let nx = 0;
                let ny = -1;
                if (d > 1e-6) {
                  nx = ex / d;
                  ny = ey / d;
                }
                rt.x = qx + nx * minD;
                rt.y = qy + ny * minD;
                const vn = rt.vx * nx + rt.vy * ny;
                if (vn < 0) {
                  rt.vx -= nx * vn * 1.1;
                  rt.vy -= ny * vn * 1.1;
                }
                const txv = -ny;
                const tyv = nx;
                const vt = rt.vx * txv + rt.vy * tyv;
                const kk = 1 - Math.exp(-2.0 * h);
                rt.vx -= txv * vt * kk;
                rt.vy -= tyv * vt * kk;
                rt.rot += vt * h * 0.02;
                touched = true;
              }
            }
            if (touched) rt.vx += 140 * h;
            const rdx = rt.x - c.x;
            const rdy = rt.y - c.y;
            const rd = Math.hypot(rdx, rdy) || 1;
            if (rd > L1) {
              const rnx = rdx / rd;
              const rny = rdy / rd;
              rt.x = c.x + rnx * L1;
              rt.y = c.y + rny * L1;
              const rvn = rt.vx * rnx + rt.vy * rny;
              if (rvn > 0) {
                rt.vx -= rnx * rvn;
                rt.vy -= rny * rvn;
              }
            }
          }
          continue;
        }
        if (lg.settled || lg.gone) continue;
        rt.vy += GRAVITY * 0.9 * h;
        rt.x += rt.vx * h;
        rt.y += rt.vy * h;
        rt.rot += rt.vx * h * 0.003;
        rt.vx *= 1 - 0.25 * h;
        let touched = false;
        for (const s of this.leafSegs) {
          const dxs = s.bx - s.ax;
          const dys = s.by - s.ay;
          const len2 = dxs * dxs + dys * dys;
          let tt = 0;
          if (len2 > 1e-9) tt = clamp(((rt.x - s.ax) * dxs + (rt.y - s.ay) * dys) / len2, 0, 1);
          const qx = s.ax + dxs * tt;
          const qy = s.ay + dys * tt;
          const ex = rt.x - qx;
          const ey = rt.y - qy;
          const minD = rt.r + s.r;
          const d2 = ex * ex + ey * ey;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2);
            let nx = 0;
            let ny = -1;
            if (d > 1e-6) {
              nx = ex / d;
              ny = ey / d;
            }
            rt.x = qx + nx * minD;
            rt.y = qy + ny * minD;
            const vn = rt.vx * nx + rt.vy * ny;
            if (vn < 0) {
              rt.vx -= nx * vn * 1.15;
              rt.vy -= ny * vn * 1.15;
            }
            const tx = -ny;
            const ty = nx;
            const vt = rt.vx * tx + rt.vy * ty;
            const k = 1 - Math.exp(-3.0 * h);
            rt.vx -= tx * vt * k;
            rt.vy -= ty * vt * k;
            rt.rot += vt * h * 0.02;
            touched = true;
          }
        }
        if (i === 0) {
          if (touched) {
            rt.vx += ((lg.rx - rt.x) * 60.0 - rt.vx * 12.0) * h;
            if (
              Math.abs(rt.x - lg.rx) < 16 &&
              Math.abs(rt.y - lg.ry) < 18 &&
              Math.hypot(rt.vx, rt.vy) < 180
            ) {
              rt.x = lg.rx;
              rt.y = lg.ry;
              rt.vx = 0;
              rt.vy = 0;
              lg.settled = true;
            }
          }
        } else {
          if (touched) rt.vx += 140 * h;
          if (rt.y > 1080) {
            lg.gone = true;
            lg.settled = true;
          }
        }
      }
      if (st.logs.length >= 2) {
        const la = st.logs[0];
        const lb = st.logs[1];
        const a = this.logs[0];
        const b = this.logs[1];
        if (la && lb && a && b && !la.gone && !lb.gone) {
          const ddx = b.x - a.x;
          const ddy = b.y - a.y;
          const d = Math.hypot(ddx, ddy);
          const minD = a.r + b.r;
          if (d > 1e-4 && d < minD) {
            const nx = ddx / d;
            const ny = ddy / d;
            const pen = minD - d;
            if (la.settled && !lb.settled) {
              b.x += nx * pen;
              b.y += ny * pen;
            } else if (lb.settled && !la.settled) {
              a.x -= nx * pen;
              a.y -= ny * pen;
            } else if (!la.settled && !lb.settled) {
              a.x -= nx * pen * 0.5;
              a.y -= ny * pen * 0.5;
              b.x += nx * pen * 0.5;
              b.y += ny * pen * 0.5;
            }
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const j = -vn * 0.5;
              if (!la.settled) {
                a.vx -= nx * j;
                a.vy -= ny * j;
              }
              if (!lb.settled) {
                b.vx += nx * j;
                b.vy += ny * j;
              }
            }
          }
        }
      }
    }
  }

  private rotateAbout(
    px: number,
    py: number,
    cx: number,
    cy: number,
    ang: number,
  ): { x: number; y: number } {
    const dx = px - cx;
    const dy = py - cy;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
  }

  /** 1-15：未切吊绳当前线段（随吊椅摆动旋转）；已切/解体返回 null */
  private cradle15RopeSegment(
    index: number,
  ): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.cradle15;
    const def = this.level.cradle15;
    if (!st || !def || st.broken || st.ropesCut[index]) return null;
    const a = def.anchors[index];
    const e = def.ropeEnds[index];
    let p = { x: e.x, y: e.y };
    if (st.stage === 'idle') {
      // 空载：整把吊椅绕双锚点中点按 -swayAngle 旋转（正摆角底部向右）
      const ang = -st.swayAngle;
      if (ang !== 0) {
        const mx = (def.anchors[0].x + def.anchors[1].x) / 2;
        const my = (def.anchors[0].y + def.anchors[1].y) / 2;
        p = this.rotateAbout(e.x, e.y, mx, my, ang);
      }
    } else if (st.delta !== 0) {
      p = this.rotateAbout(e.x, e.y, st.pivotX, st.pivotY, st.delta);
    }
    return { ax: a.x, ay: a.y, bx: p.x, by: p.y };
  }

  private tryCutCradle15At(x: number, y: number): boolean {
    const st = this.cradle15;
    if (!st || st.broken) return false;
    for (let i = 0; i < 2; i++) {
      const seg = this.cradle15RopeSegment(i);
      if (!seg) continue;
      const dx = seg.bx - seg.ax;
      const dy = seg.by - seg.ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - seg.ax) * dx + (y - seg.ay) * dy) / len2, 0, 1);
      const px = seg.ax + dx * t;
      const py = seg.ay + dy * t;
      const ex = x - px;
      const ey = y - py;
      if (ex * ex + ey * ey <= 26 * 26) {
        this.cutCradle15(i);
        return true;
      }
    }
    return false;
  }

  private cradle15CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.cradle15;
    if (!st || st.broken) return;
    const tol = 30;
    for (let i = 0; i < 2; i++) {
      const seg = this.cradle15RopeSegment(i);
      if (!seg) continue;
      closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
      if (this.closest.d2 <= tol * tol) this.cutCradle15(i);
    }
  }

  /** 1-15：真实输入切吊绳。第一刀 → 绕另一锚点摆动；第二刀 → 吊椅解体、团仔释放 */
  private cutCradle15(index: number): void {
    const st = this.cradle15;
    const def = this.level.cradle15;
    if (!st || !def || st.broken || st.stage === 'won' || st.stage === 'failed') return;
    if (index !== 0 && index !== 1) return;
    if (st.ropesCut[index]) return;
    this.noteFirstCut();
    st.ropesCut[index] = true;
    this.endIntro();
    this.sfx.play('cut');
    const anchor = def.anchors[index];
    const end = def.ropeEnds[index];
    this.spawnPegBurst((anchor.x + end.x) / 2, (anchor.y + end.y) / 2);
    if (st.stage === 'idle') {
      const pivotIdx = index === 0 ? 1 : 0;
      const piv = def.anchors[pivotIdx];
      const curX = st.omX;
      const curY = st.omY;
      const aCur = Math.atan2(curY - piv.y, curX - piv.x);
      const a0 = Math.atan2(def.omStart.y - piv.y, def.omStart.x - piv.x);
      const swingFrom = aCur - a0;
      st.pivotX = piv.x;
      st.pivotY = piv.y;
      st.delta = swingFrom;
      st.swingFrom = swingFrom;
      st.swingBaseX = curX;
      st.swingBaseY = curY;
      const star = this.stars[def.starsForCut[index]];
      const bothSideStars = !!(
        this.stars[def.starsForCut[0]]?.collected && this.stars[def.starsForCut[1]]?.collected
      );
      if (star && !star.collected && !bothSideStars) {
        const a1 = Math.atan2(star.y - piv.y, star.x - piv.x);
        let d = a1 - aCur;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        st.swingTo = swingFrom + d;
      } else {
        // 目标星已收或两侧星都已被喷壶收齐：不再强行甩向已收星
        st.swingTo = swingFrom;
      }
      st.swingT = 0;
      st.cutRope = index;
      st.omX = curX;
      st.omY = curY;
      st.stage = 'swing';
    } else if (st.stage === 'swing') {
      st.stage = 'release';
      st.broken = true;
      st.releaseT = 0;
      const pts: { x: number; y: number }[] = [{ x: st.omX, y: st.omY }];
      for (const idx of [def.starsForCut[0], def.starsForCut[1]]) {
        const star = this.stars[idx];
        if (star && !star.collected) pts.push({ x: star.x, y: star.y });
      }
      for (const p of def.releasePath) pts.push({ x: p.x, y: p.y });
      st.releasePts = pts;
      const rot = st.delta;
      const px = st.pivotX;
      const py = st.pivotY;
      const pieces: { kind: 'board' | 'column' | 'hinge'; lx: number; ly: number; w: number; h: number }[] =
        [];
      const b = def.board;
      pieces.push({
        kind: 'board',
        lx: (b.x1 + b.x2) / 2,
        ly: (b.y1 + b.y2) / 2,
        w: Math.abs(b.x2 - b.x1),
        h: b.thickness,
      });
      for (const col of def.columns) {
        pieces.push({
          kind: 'column',
          lx: col.x,
          ly: (col.y1 + col.y2) / 2,
          w: col.width,
          h: Math.abs(col.y2 - col.y1),
        });
      }
      pieces.push({ kind: 'hinge', lx: def.columns[0]?.x ?? 572, ly: 446, w: 30, h: 30 });
      pieces.push({ kind: 'hinge', lx: def.columns[1]?.x ?? 733, ly: 446, w: 30, h: 30 });
      st.debris = pieces.map((p, i) => {
        const w = this.rotateAbout(p.lx, p.ly, px, py, rot);
        const rest = def.debrisRest[i] ?? { x: 785, y: 715, rot: 0.2 };
        return {
          kind: p.kind,
          x0: w.x,
          y0: w.y,
          x: w.x,
          y: w.y,
          w: p.w,
          h: p.h,
          rot0: rot,
          rot,
          restX: rest.x,
          restY: rest.y,
          restRot: rest.rot,
          t: 0,
          settled: false,
        };
      });
    }
    this.syncView();
  }

  private updateCradleDebris(h: number): void {
    const st = this.cradle15;
    if (!st) return;
    for (const d of st.debris) {
      if (d.settled) continue;
      d.t = Math.min(1, d.t + h / 0.9);
      const e = d.t * d.t;
      d.x = d.x0 + (d.restX - d.x0) * e;
      d.y = d.y0 + (d.restY - d.y0) * e;
      d.rot = d.rot0 + (d.restRot - d.rot0) * e;
      if (d.t >= 1) d.settled = true;
    }
  }

  /** 1-16：未断吊绳线段（锚点 → 糖果当前位置，随糖果摆动动态更新） */
  private hang16RopeSegments(
    index: number,
  ): { ax: number; ay: number; bx: number; by: number }[] {
    const st = this.hang16;
    const def = this.level.hang16;
    if (!st || !def || st.cut[index]) return [];
    const a = def.anchors[index];
    return [{ ax: a.x, ay: a.y, bx: this.candy.x, by: this.candy.y }];
  }

  /** 1-16：仅真实滑动可切绳（点按不再切绳）；按线段命中当前动态绳段 */
  private hang16CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.hang16;
    if (!st || st.stage === 'won' || st.stage === 'failed') return;
    const tol = 32;
    for (let i = 0; i < 3; i++) {
      if (st.cut[i]) continue;
      for (const seg of this.hang16RopeSegments(i)) {
        closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
        if (this.closest.d2 <= tol * tol) {
          this.cutHang16(i);
          break;
        }
      }
    }
  }

  /** 1-16：划断一根吊绳；首刀后糖果进入真实物理（重力 + 剩余吊绳约束） */
  private cutHang16(index: number): void {
    const st = this.hang16;
    const def = this.level.hang16;
    if (!st || !def) return;
    if (index < 0 || index > 2 || st.cut[index] || st.stage === 'won' || st.stage === 'failed') return;
    this.noteFirstCut();
    st.cut[index] = true;
    this.endIntro();
    this.sfx.play('cut');
    const a = def.anchors[index];
    const cx = this.candy.x;
    const cy = this.candy.y;
    this.spawnPegBurst((a.x + cx) / 2, (a.y + cy) / 2);
    if (st.stage === 'idle') st.stage = 'active';
    this.syncView();
  }

  /**
   * 1-16 真实物理：
   * - 糖果：重力 + 未断吊绳最大长度约束（不可伸长，可自由摆动）+ 蓝壶风道加速度 + 长叶碰撞/滚动
   *   能量守恒：约束只移除外向径向速度（径向阻尼仅在拉紧且向外运动时耗散），不做向内弹簧加速
   * - 团仔：仅左下吹风壶（索引 2）吹风时沿 omPath 以 HANG16_OM_SPEED 向叶右端移动，停风即停
   * - 收星按糖果真实位置；糖果中心进入移动后的嘴半径即吃糖过关
   */
  private updateHang16(h: number): void {
    const st = this.hang16;
    const def = this.level.hang16;
    if (!st || !def) return;
    const c = this.candy;

    // 团仔：左下吹风壶吹风期间沿叶顶路径推进，未吹风停在当前进度
    const omBlower = this.blowers[2];
    if (omBlower && this.physicsTime < omBlower.blowUntil && st.omT < 1) {
      let total = 0;
      for (let i = 0; i < def.omPath.length - 1; i++) {
        total += Math.hypot(
          def.omPath[i + 1].x - def.omPath[i].x,
          def.omPath[i + 1].y - def.omPath[i].y,
        );
      }
      if (total > 1e-6) st.omT = clamp(st.omT + (HANG16_OM_SPEED * h) / total, 0, 1);
    }
    const omP = this.sampleSwing14Path(def.omPath, st.omT);
    st.omX = omP.x;
    st.omY = omP.y;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;

    if (st.stage === 'won' || st.stage === 'failed') return;

    if (st.stage === 'idle') {
      // 三根吊绳未断前糖果静止悬挂在初始位
      c.x = def.candyStart.x;
      c.y = def.candyStart.y;
      c.vx = 0;
      c.vy = 0;
      return;
    }

    // 1. 受力：重力 + 吊绳径向阻尼（仅 dist >= l0 且径向速度向外时耗散，绝不产生向内速度）+ 蓝壶风
    //    吊绳约束由第 2 步最大长度投影完成，不做向内弹簧加速，摆锤能量不增加
    let ax = 0;
    let ay = GRAVITY;
    for (let i = 0; i < 3; i++) {
      if (st.cut[i]) continue;
      const a = def.anchors[i];
      const l0 = st.ropeLen[i];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= l0 && dist > 1e-6) {
        const nx = dx / dist;
        const ny = dy / dist;
        const radial = c.vx * nx + c.vy * ny;
        if (radial > 0) {
          const k = 1 - Math.exp(-HANG16_ROPE_C * h);
          c.vx -= nx * radial * k;
          c.vy -= ny * radial * k;
        }
      }
    }
    // 左下壶（索引 2）在底绳未断前只负责吹团仔沿叶右移，不吹悬挂中的糖果（避免风场给吊绳系统注入能量）
    for (let bi = 0; bi < this.blowers.length; bi++) {
      if (bi === 2 && !st.cut[2]) continue;
      const blower = this.blowers[bi];
      if (this.physicsTime >= blower.blowUntil) continue;
      const ox = c.x - (blower.x + blower.dirX * (blower.radius + 6));
      const oy = c.y - (blower.y + blower.dirY * (blower.radius + 6));
      const along = ox * blower.dirX + oy * blower.dirY;
      if (along < 0 || along > blower.reach) continue;
      const perp = Math.abs(ox * -blower.dirY + oy * blower.dirX);
      if (perp > blower.halfWidth) continue;
      ax += blower.dirX * blower.force;
      ay += blower.dirY * blower.force;
    }
    c.vx += ax * h;
    c.vy += ay * h;
    const air = Math.exp(-HANG16_AIR_DAMPING * h);
    c.vx *= air;
    c.vy *= air;
    this.clampCandySpeed();
    c.x += c.vx * h;
    c.y += c.vy * h;

    // 2. 吊绳最大长度约束投影（允许自由摆动，多轮迭代处理双绳夹角）
    //    最大长度约束只移除外向径向速度，不做向内弹簧加速，确保摆锤能量不增加
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < 3; i++) {
        if (st.cut[i]) continue;
        const a = def.anchors[i];
        const l0 = st.ropeLen[i];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= l0 || dist < 1e-6) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        c.x = a.x + nx * l0;
        c.y = a.y + ny * l0;
        const radial = c.vx * nx + c.vy * ny;
        if (radial > 0) {
          c.vx -= nx * radial;
          c.vy -= ny * radial;
        }
      }
    }

    // 3. 底部深绿长叶顶面碰撞 + 摩擦滚动
    this.collideLeaves(h);
    this.clampCandySpeed();

    // 4. 按糖果真实位置收星
    if (!this.candyEaten) this.collectStars(c.x, c.y);

    // 5. 糖果中心进入移动后的团仔嘴半径 → 吃糖过关；掉出舞台 → 失败
    const mouthR = this.level.mouthRadius ?? 90;
    if (!this.candyEaten && Math.hypot(c.x - st.omX, c.y - st.omY) <= mouthR) {
      c.x = st.omX;
      c.y = st.omY;
      c.vx = 0;
      c.vy = 0;
      this.candyEaten = true;
      st.stage = 'won';
      this.win();
      return;
    }
    if (c.y + CANDY_RADIUS >= GROUND_Y) {
      st.stage = 'failed';
      this.fail('ground');
      return;
    }
    if (c.x < OUT_LEFT || c.x > OUT_RIGHT || c.y < OUT_TOP) {
      st.stage = 'failed';
      this.fail('out');
    }
  }

  /** 1-17 专用：点按红气球命中检测（按运行时气球位置；点空返回 false，让蓝壶等继续判定） */
  private tryTapBlow17(x: number, y: number): boolean {
    const st = this.blow17;
    if (!st) return false;
    if (st.stage === 'won' || st.stage === 'failed') return false;
    for (let i = 0; i < 2; i++) {
      const b = st.balloons[i];
      if (b.popped) continue;
      const dx = x - b.x;
      const dy = y - b.y;
      const hitR = b.r + 6;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.popBalloon17(i);
        return true;
      }
    }
    return false;
  }

  /** 1-17：点破指定红气球（两球独立可点；破一侧的张力释放给剩余链冲量，下圆木弱连接脱开） */
  private popBalloon17(index: number): void {
    const st = this.blow17;
    if (!st) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    if (index < 0 || index > 1) return;
    const b = st.balloons[index];
    if (b.popped) return;
    const wasIdle = st.stage === 'idle';
    b.popped = true;
    b.vx = 0;
    b.vy = 0;
    this.spawnBalloonBurst(b.x, b.y);
    this.sfx.play('pop');
    if (wasIdle) {
      st.stage = 'active';
      if (this.phase === 'intro') this.endIntro();
    }
    st.active = true;
    // 破球冲击：只在另一只气球仍在时产生，链被推向剩余气球一侧
    const other = index === 0 ? 1 : 0;
    const remain = st.balloons[other];
    if (!remain.popped) {
      const dx = remain.x - b.x;
      const dy = remain.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const kick = 110;
      const kx = (dx / d) * kick;
      const ky = (dy / d) * kick * 0.35;
      remain.vx += kx;
      remain.vy += ky;
      st.candy.vx += kx;
      st.candy.vy += ky;
      if (st.upper.attached && !st.upper.gone) {
        st.upper.vx += kx * 0.85;
        st.upper.vy += ky * 0.85;
      }
    }
    // 弱连接：首次破球冲击使下圆木脱开坠落
    if (st.lower.attached && !st.lower.gone) {
      st.lower.attached = false;
      st.lower.vx += index === 0 ? 55 : -55;
      st.lower.vy += 70;
    }
    this.syncBlow17View();
    this.syncView();
  }

  /** 1-17：把物理状态同步到外壳/渲染使用的 candy 与 mouth */
  private syncBlow17View(): void {
    const st = this.blow17;
    if (!st) return;
    const c = st.candy;
    this.candy.x = c.x;
    this.candy.y = c.y;
    this.candy.vx = c.vx;
    this.candy.vy = c.vy;
    this.candy.rot = c.rot;
    this.candyEaten = st.candyEaten;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
  }

  /** 1-17：蓝壶真实风场（未乘风压系数；与通用风场同一判定几何） */
  private blow17WindAt(x: number, y: number): { ax: number; ay: number } {
    let ax = 0;
    let ay = 0;
    for (const blower of this.blowers) {
      if (this.physicsTime >= blower.blowUntil) continue;
      const ox = x - (blower.x + blower.dirX * (blower.radius + 6));
      const oy = y - (blower.y + blower.dirY * (blower.radius + 6));
      const along = ox * blower.dirX + oy * blower.dirY;
      if (along < 0 || along > blower.reach) continue;
      const perp = Math.abs(ox * -blower.dirY + oy * blower.dirX);
      if (perp > blower.halfWidth) continue;
      ax += blower.dirX * blower.force;
      ay += blower.dirY * blower.force;
    }
    return { ax, ay };
  }

  /** 1-17：最大长度绳约束（只拉直、不注入能量；仅消除分离方向径向速度） */
  private solveBlow17Rope(
    a: { x: number; y: number; vx: number; vy: number },
    ma: number,
    b: { x: number; y: number; vx: number; vy: number },
    mb: number,
    l0: number,
  ): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6 || dist <= l0) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const invA = 1 / ma;
    const invB = 1 / mb;
    const invSum = invA + invB;
    const corr = dist - l0;
    a.x += nx * corr * (invA / invSum);
    a.y += ny * corr * (invA / invSum);
    b.x -= nx * corr * (invB / invSum);
    b.y -= ny * corr * (invB / invSum);
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel > 0) {
      const j = rel / invSum;
      a.vx += nx * j * invA;
      a.vy += ny * j * invA;
      b.vx -= nx * j * invB;
      b.vy -= ny * j * invB;
    }
  }

  /** 1-17：圆形碰撞体推出 + 法向/切向速度响应（叶碗、团仔身体） */
  private collideBlow17Circle(
    body: { x: number; y: number; vx: number; vy: number },
    radius: number,
    cx: number,
    cy: number,
    cr: number,
    restitution: number,
    friction: number,
  ): boolean {
    const dx = body.x - cx;
    const dy = body.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = radius + cr;
    if (dist >= minDist || dist < 1e-6) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const push = minDist - dist;
    body.x += nx * push;
    body.y += ny * push;
    const vn = body.vx * nx + body.vy * ny;
    if (vn < 0) {
      const tx = -ny;
      const ty = nx;
      const vt = body.vx * tx + body.vy * ty;
      const newVn = -vn * restitution;
      const newVt = vt * (1 - friction);
      body.vx = nx * newVn + tx * newVt;
      body.vy = ny * newVn + ty * newVt;
    }
    return true;
  }

  /** 1-17 真实物理：双气球独立浮力 + 绳约束链 + 蓝壶风场 + 叶碗/团仔碰撞 + 接触收星/入嘴 */
  private updateBlow17(h: number): void {
    const st = this.blow17;
    const def = this.level.blow17;
    if (!st || !def) return;
    st.omX = def.omStart.x;
    st.omY = def.omStart.y;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
    if (st.stage === 'idle' || !st.active) {
      // 首次真实动作前冻结初始构图
      const c0 = st.candy;
      for (let i = 0; i < 2; i++) {
        const b = st.balloons[i];
        if (!b.popped) {
          b.x = def.balloons[i].x;
          b.y = def.balloons[i].y;
          b.vx = 0;
          b.vy = 0;
        }
      }
      c0.x = def.candyStart.x;
      c0.y = def.candyStart.y;
      c0.vx = 0;
      c0.vy = 0;
      c0.rot = 0;
      st.upper.x = def.upperLog.x;
      st.upper.y = def.upperLog.y;
      st.upper.vx = 0;
      st.upper.vy = 0;
      st.upper.rot = 0;
      st.lower.x = def.lowerLog.x;
      st.lower.y = def.lowerLog.y;
      st.lower.vx = 0;
      st.lower.vy = 0;
      st.lower.rot = 0;
      this.syncBlow17View();
      return;
    }
    if (st.stage === 'failed') {
      this.syncBlow17View();
      return;
    }
    st.t += h;
    const c = st.candy;
    const up = st.upper;
    const lo = st.lower;
    const air = Math.exp(-BLOW17_DAMPING * h);
    const ws = BLOW17_WIND_SCALE;
    const maxSq = BLOW17_MAX_SPEED * BLOW17_MAX_SPEED;
    // 1) 气球：净升力 + 风场
    for (const b of st.balloons) {
      if (b.popped) continue;
      const w = this.blow17WindAt(b.x, b.y);
      b.vx = (b.vx + w.ax * ws * h) * air;
      b.vy = (b.vy + (-b.lift + w.ay * ws) * h) * air;
      const sp2 = b.vx * b.vx + b.vy * b.vy;
      if (sp2 > maxSq) {
        const inv = BLOW17_MAX_SPEED / Math.sqrt(sp2);
        b.vx *= inv;
        b.vy *= inv;
      }
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    // 2) 糖果：重力 + 风场
    {
      const w = this.blow17WindAt(c.x, c.y);
      c.vx = (c.vx + w.ax * ws * h) * air;
      c.vy = (c.vy + (GRAVITY + w.ay * ws) * h) * air;
      const sp2 = c.vx * c.vx + c.vy * c.vy;
      if (sp2 > maxSq) {
        const inv = BLOW17_MAX_SPEED / Math.sqrt(sp2);
        c.vx *= inv;
        c.vy *= inv;
      }
      c.x += c.vx * h;
      c.y += c.vy * h;
      c.rot += c.vx * h * 0.004;
    }
    // 3) 上圆木
    if (!up.gone) {
      const w = this.blow17WindAt(up.x, up.y);
      up.vx = (up.vx + w.ax * ws * h) * air;
      up.vy = (up.vy + (GRAVITY + w.ay * ws) * h) * air;
      const sp2 = up.vx * up.vx + up.vy * up.vy;
      if (sp2 > maxSq) {
        const inv = BLOW17_MAX_SPEED / Math.sqrt(sp2);
        up.vx *= inv;
        up.vy *= inv;
      }
      up.x += up.vx * h;
      up.y += up.vy * h;
      up.rot += up.vx * h * 0.002;
    }
    // 4) 下圆木
    if (!lo.gone) {
      const w = this.blow17WindAt(lo.x, lo.y);
      lo.vx = (lo.vx + w.ax * ws * h) * air;
      lo.vy = (lo.vy + (GRAVITY + w.ay * ws) * h) * air;
      const sp2 = lo.vx * lo.vx + lo.vy * lo.vy;
      if (sp2 > maxSq) {
        const inv = BLOW17_MAX_SPEED / Math.sqrt(sp2);
        lo.vx *= inv;
        lo.vy *= inv;
      }
      lo.x += lo.vx * h;
      lo.y += lo.vy * h;
      lo.rot += lo.vx * h * 0.003;
    }
    // 5) 绳约束（最大长度投影 + 分离速度消除），多迭代稳定链
    for (let iter = 0; iter < BLOW17_SOLVE_ITERS; iter++) {
      for (let i = 0; i < 2; i++) {
        const b = st.balloons[i];
        if (b.popped) continue;
        this.solveBlow17Rope(b, BLOW17_BALLOON_MASS, c, BLOW17_CANDY_MASS, st.ropeLen.balloons[i]);
      }
      if (!up.gone) {
        this.solveBlow17Rope(c, BLOW17_CANDY_MASS, up, BLOW17_UPPER_MASS, st.ropeLen.candyUpper);
        if (lo.attached && !lo.gone) {
          this.solveBlow17Rope(up, BLOW17_UPPER_MASS, lo, BLOW17_LOWER_MASS, st.ropeLen.upperLower);
        }
      }
    }
    // 6) 碰撞：叶碗 + 团仔身体（圆木）；糖果与叶碗
    const bowl = def.bowl;
    if (!up.gone) {
      this.collideBlow17Circle(up, up.r, bowl.x, bowl.y, bowl.r, 0.18, 0.28);
      if (this.collideBlow17Circle(up, up.r, BLOW17_OM_BODY_CX, BLOW17_OM_BODY_CY, BLOW17_OM_BODY_R, 0.2, 0.2)) {
        const dx = up.x - BLOW17_OM_BODY_CX;
        if (Math.abs(dx) < 14) {
          const s = dx >= 0 ? 1 : -1;
          up.x += s * 22 * h;
          up.vx += s * 180 * h;
        }
      }
      if (up.y > 1100 || up.x < OUT_LEFT - 80 || up.x > OUT_RIGHT + 80 || up.y < OUT_TOP) up.gone = true;
    }
    if (!lo.gone) {
      this.collideBlow17Circle(lo, lo.r, bowl.x, bowl.y, bowl.r, 0.18, 0.28);
      if (this.collideBlow17Circle(lo, lo.r, BLOW17_OM_BODY_CX, BLOW17_OM_BODY_CY, BLOW17_OM_BODY_R, 0.2, 0.2)) {
        const dx = lo.x - BLOW17_OM_BODY_CX;
        if (Math.abs(dx) < 14) {
          const s = dx >= 0 ? 1 : -1;
          lo.x += s * 22 * h;
          lo.vx += s * 180 * h;
        }
      }
      if (lo.y > 1100 || lo.x < OUT_LEFT - 80 || lo.x > OUT_RIGHT + 80 || lo.y < OUT_TOP) lo.gone = true;
    }
    if (!st.candyEaten) {
      this.collideBlow17Circle(c, BLOW17_CANDY_RADIUS, bowl.x, bowl.y, bowl.r, 0.16, 0.32);
    }
    // 7) 接触收星（仅按糖果真实位置）+ 入嘴胜利 / 掉出失败
    if (!st.candyEaten) {
      this.collectStars(c.x, c.y);
      const mouthR = this.level.mouthRadius ?? 72;
      if (Math.hypot(c.x - st.omX, c.y - st.omY) <= mouthR) {
        c.x = st.omX;
        c.y = st.omY;
        c.vx = 0;
        c.vy = 0;
        st.candyEaten = true;
        st.stage = 'won';
        this.syncBlow17View();
        this.win();
        return;
      }
      if (c.y - BLOW17_CANDY_RADIUS > GROUND_Y + 60) {
        st.stage = 'failed';
        this.syncBlow17View();
        this.fail('ground');
        return;
      }
      if (c.x < OUT_LEFT || c.x > OUT_RIGHT || c.y < OUT_TOP) {
        st.stage = 'failed';
        this.syncBlow17View();
        this.fail('out');
        return;
      }
    }
    this.syncBlow17View();
  }

  /** 1-18：两条悬吊绳的线段（左=圆木，右=糖果）；点按不切绳，只能真实滑动划断 */
  private relay18RopeSegment(index: number): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.relay18;
    const def = this.level.relay18;
    if (!st || !def) return null;
    if (st.stage === 'won' || st.stage === 'failed') return null;
    if (index < 0 || index > 1 || st.ropesCut[index]) return null;
    const anchor = def.anchors[index];
    if (index === 0) return { ax: anchor.x, ay: anchor.y, bx: st.logX, by: st.logY - def.log.r * 0.5 };
    return { ax: anchor.x, ay: anchor.y, bx: st.candyX, by: st.candyY - def.candyR * 0.85 };
  }

  /** 1-18：划线与未断绳段相交即切（容差 30） */
  private relay18CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.relay18;
    if (!st || (st.stage !== 'idle' && st.stage !== 'relay')) return;
    for (let i = 0; i < 2; i++) {
      if (st.ropesCut[i]) continue;
      const seg = this.relay18RopeSegment(i);
      if (!seg) continue;
      closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
      if (this.closest.d2 <= 30 * 30) this.cutRelay18(i);
    }
  }

  /** 1-18：真实切绳（左/右独立，不启动任何脚本时间轴，仅让对应物体进入自由物理） */
  private cutRelay18(index: number): void {
    const st = this.relay18;
    if (!st || index < 0 || index > 1 || st.ropesCut[index]) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    const seg = this.relay18RopeSegment(index);
    st.ropesCut[index] = true;
    this.endIntro();
    this.sfx.play('cut');
    if (seg) this.spawnFiberBurst((seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
    if (st.stage === 'idle') {
      st.stage = 'relay';
      st.t = 0;
    }
    this.syncView();
  }

  /** 1-19 只读状态快照（hint 条件与 window.__candyReplica.carry19State 共用） */
  private carry19Snapshot(): Carry19Snapshot | null {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def) return null;
    return {
      stage: st.stage,
      ropeCut: st.ropeCut,
      candy: {
        x: st.candyX,
        y: st.candyY,
        vx: st.candyVx,
        vy: st.candyVy,
        carriedBy: st.candyCarriedBy,
        resting: st.candyResting,
      },
      roto: {
        x: st.rotoX,
        y: st.rotoY,
        vx: st.rotoVx,
        vy: st.rotoVy,
        targetX: st.rotoTargetX,
        targetY: st.rotoTargetY,
        carrying: st.rotoCarrying !== null,
        carryKind: st.rotoCarrying,
        phase: st.rotoPhase,
      },
      log: {
        x: st.logX,
        y: st.logY,
        vx: st.logVx,
        vy: st.logVy,
        r: def.log.r,
        carriedBy: st.logCarriedBy,
        resting: st.logResting,
        gone: st.logGone,
      },
      house: {
        intact: st.houseIntact,
        pieces: st.pieces.map((p) => ({
          kind: p.kind,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          rot: p.rot,
          halfLen: p.halfLen,
          radius: p.radius,
          resting: p.resting,
          gone: p.gone,
        })),
      },
      balloon: {
        popped: st.balloonPopped,
        x: st.balloonX,
        y: st.balloonY,
        vx: st.balloonVx,
        vy: st.balloonVy,
        r: def.balloon.r,
        free: st.balloonFree,
        released: st.balloonReleased,
        gone: st.balloonGone,
      },
      om: { x: st.omX, y: st.omY },
      mouth: { x: this.mouth.x, y: this.mouth.y, r: this.level.mouthRadius ?? 78 },
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
    };
  }

  /** 1-19 木屋刚体片段世界线段（本地 x 轴 ±halfLen，按 rot 旋转） */
  private carry19PieceSeg(p: Carry19Piece): { ax: number; ay: number; bx: number; by: number } {
    const c = Math.cos(p.rot);
    const s = Math.sin(p.rot);
    const hx = c * p.halfLen;
    const hy = s * p.halfLen;
    return { ax: p.x - hx, ay: p.y - hy, bx: p.x + hx, by: p.y + hy };
  }

  /** 1-19 圆 vs 线段最近点检测；命中时写出法向与穿透深度 */
  private carry19CircleSeg(
    px: number,
    py: number,
    r: number,
    seg: { ax: number; ay: number; bx: number; by: number },
    out: { nx: number; ny: number; pen: number },
  ): boolean {
    closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, px, py, px, py, this.closest);
    const d2 = this.closest.d2;
    if (d2 > r * r) return false;
    const dx = px - this.closest.x;
    const dy = py - this.closest.y;
    const d = Math.sqrt(d2);
    if (d > 0.001) {
      out.nx = dx / d;
      out.ny = dy / d;
      out.pen = r - d;
    } else {
      const tx = seg.bx - seg.ax;
      const ty = seg.by - seg.ay;
      const l = Math.hypot(tx, ty) || 1;
      out.nx = -ty / l;
      out.ny = tx / l;
      out.pen = r;
    }
    return true;
  }

  /** 1-19 Roto 以真实速度朝目标点飞行；返回移动后剩余距离 */
  private carry19MoveRoto(tx: number, ty: number, speed: number, h: number): number {
    const st = this.carry19;
    if (!st) return 0;
    st.rotoTargetX = tx;
    st.rotoTargetY = ty;
    const dx = tx - st.rotoX;
    const dy = ty - st.rotoY;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0.001) {
      st.rotoVx = 0;
      st.rotoVy = 0;
      return 0;
    }
    const step = Math.min(dist, speed * h);
    st.rotoX += (dx / dist) * step;
    st.rotoY += (dy / dist) * step;
    st.rotoVx = (dx / dist) * speed;
    st.rotoVy = (dy / dist) * speed;
    return dist - step;
  }

  /** 1-19 圆木/坠落冲击触发木屋散架：片段获得真实初速度/角速度，气球脱离屋顶 */
  private shatterCarry19House(impactX: number, impactY: number, impactVx: number, impactVy: number): void {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def || !st.houseIntact) return;
    st.houseIntact = false;
    const midX = (def.frame.leftFoot.x + def.frame.rightFoot.x) / 2;
    for (let i = 0; i < st.pieces.length; i++) {
      const p = st.pieces[i];
      let dx = p.x - impactX;
      let dy = p.y - impactY;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const side = p.x < midX - 2 ? -1 : p.x > midX + 2 ? 1 : i % 2 === 0 ? -1 : 1;
      p.vx = impactVx * 0.28 + dx * 190 + side * 150;
      p.vy = impactVy * 0.22 + dy * 120 - 130 - i * 16;
      p.angVel = side * (4.6 + i * 0.7);
      p.resting = false;
    }
    // 圆木撞散木屋后脱手：沿木屋右侧斜梁弹向右下，初速不宜过大，靠重力与碗叶摩擦落定
    st.logCarriedBy = null;
    st.rotoCarrying = null;
    st.rotoLogDone = true;
    st.logVx = 130;
    st.logVy = -70;
    st.logAngVel = 3.2;
    st.logResting = false;
    // 红气球失去屋顶锚点：不是点破，而是释放后以真实浮力上浮
    st.balloonFree = true;
    st.balloonReleased = true;
    st.balloonPopped = false;
    st.balloonVx = 16;
    st.balloonVy = -60;
    if (st.rotoPhase === 'carryLog') {
      if (st.ropeCut) {
        st.rotoPhase = 'toCandy';
      } else {
        const near = this.relay18TrackNearest(def.track, st.rotoX, st.rotoY);
        st.rotoDist = near.dist;
        st.rotoDir = -1;
        st.rotoPhase = 'toTrack';
      }
    }
    this.spawnFiberBurst(impactX, impactY);
    this.sfx.play('bounce');
  }

  /** 1-19：点按 Roto 或气球（点气球只晃动，不引爆、不切绳） */
  private tryTapCarry19(x: number, y: number): boolean {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def) return false;
    if (st.stage === 'won' || st.stage === 'failed') return false;
    if (Math.hypot(x - st.rotoX, y - st.rotoY) <= 62) {
      this.tapRoto19();
      return true;
    }
    if (Math.hypot(x - st.balloonX, y - st.balloonY) <= def.balloon.r + 18) {
      // 点气球只做晃动反馈：不引爆、不触发木屋散架、不切绳
      st.balloonWobbleT = 1;
      if (this.phase === 'intro') this.endIntro();
      this.sfx.play('ui');
      return true;
    }
    return false;
  }

  /** 1-19：点按 Roto 激活沿点线飞行（飞行中再点反向；携带/搬运中不打断） */
  private tapRoto19(): void {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    this.endIntro();
    if (st.stage === 'idle') {
      st.stage = 'active';
      st.t = 0;
    }
    if (st.rotoPhase === 'idle') {
      const near = this.relay18TrackNearest(def.track, st.rotoX, st.rotoY);
      st.rotoDist = near.dist;
      st.rotoDir = -1;
      st.rotoPhase = 'toTrack';
      this.sfx.play('ui');
    } else if (st.rotoPhase === 'patrol') {
      st.rotoDir = -st.rotoDir;
      this.sfx.play('ui');
    }
    this.syncView();
  }

  /** 1-19：划线与未断顶绳（锚点→糖果）相交即切（容差 30）；点按不切绳 */
  private carry19CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def || st.ropeCut) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    closestSegSeg(def.anchor.x, def.anchor.y, st.candyX, st.candyY - 4, x0, y0, x1, y1, this.closest);
    if (this.closest.d2 <= 30 * 30) this.cutCarry19Rope();
  }

  private cutCarry19Rope(): void {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def || st.ropeCut) return;
    st.ropeCut = true;
    if (st.stage === 'idle') {
      st.stage = 'active';
      st.t = 0;
    }
    st.candyVx = st.swayVx;
    st.candyVy = st.swayVy;
    st.candyResting = false;
    this.endIntro();
    this.sfx.play('cut');
    this.spawnFiberBurst((def.anchor.x + st.candyX) / 2, (def.anchor.y + st.candyY) / 2);
    this.syncView();
  }

  /** 1-19 真实物理：顶绳可切、糖果重力/叶杯/木屋/碗/嘴碰撞、Roto 沿点线抓取搬运、木屋刚体散架、气球浮力上浮 */
  private updateCarry19(h: number): void {
    const st = this.carry19;
    const def = this.level.carry19;
    if (!st || !def) return;
    this.mouth.x = this.level.mouth.x;
    this.mouth.y = this.level.mouth.y;
    if (st.stage === 'won' || st.stage === 'failed') {
      this.candy.x = st.candyX;
      this.candy.y = st.candyY;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = st.candyRot;
      return;
    }
    if (st.stage === 'active') st.t += h;
    const t = st.t;
    const g = GRAVITY;
    const drag = Math.exp(-0.6 * h);
    const cup = def.cup;
    const bowl = def.bowl;
    const candyR = def.candyR;
    const logR = def.log.r;
    const mouthR = this.level.mouthRadius ?? 78;

    // ---- 红气球：系屋顶时轻晃 + 点按晃动；释放后真实浮力上浮出屏 ----
    if (st.balloonWobbleT > 0) st.balloonWobbleT = Math.max(0, st.balloonWobbleT - h * 1.6);
    if (!st.balloonReleased) {
      const wob =
        st.balloonWobbleT > 0 ? Math.sin(st.balloonWobbleT * 24) * 12 * st.balloonWobbleT : 0;
      const nx = def.balloon.x + Math.sin(t * 1.7) * 2.4 + wob;
      const ny = def.balloon.y + Math.sin(t * 1.3) * 1.6;
      st.balloonVx = h > 0 ? (nx - st.balloonX) / h : 0;
      st.balloonVy = h > 0 ? (ny - st.balloonY) / h : 0;
      st.balloonX = nx;
      st.balloonY = ny;
    } else if (!st.balloonGone) {
      st.balloonVy -= 560 * h;
      st.balloonVx += Math.sin(t * 2.6) * 22 * h;
      const bd = Math.exp(-1.35 * h);
      st.balloonVx *= bd;
      st.balloonVy *= bd;
      st.balloonX += st.balloonVx * h;
      st.balloonY += st.balloonVy * h;
      if (st.balloonY < -140) st.balloonGone = true;
    }

    // ---- 糖果悬吊轻微弹性 ----
    if (!st.ropeCut) {
      const k = 42;
      const c = 3;
      st.swayVx += (Math.sin(t * 2.4) * 140 - k * st.swayX - c * st.swayVx) * h;
      st.swayVy += (Math.sin(t * 1.9) * 80 - k * st.swayY - c * st.swayVy) * h;
      st.swayX = clamp(st.swayX + st.swayVx * h, -8, 8);
      st.swayY = clamp(st.swayY + st.swayVy * h, -8, 8);
      st.candyX = def.candyStart.x + st.swayX;
      st.candyY = def.candyStart.y + st.swayY;
      st.candyVx = st.swayVx;
      st.candyVy = st.swayVy;
      st.candyRot = st.swayX * 0.05;
    }

    // ---- 圆木自由物理（未被 Roto 携带时） ----
    if (st.logCarriedBy === null && !st.logGone && !st.logResting) {
      st.logVy = (st.logVy + g * h) * drag;
      st.logVx *= drag;
      st.logX += st.logVx * h;
      st.logY += st.logVy * h;
      st.logRot += st.logAngVel * h;
      st.logAngVel *= Math.exp(-0.5 * h);
      // 上叶杯右上栖架
      const perch = def.logPerch;
      if (st.logX >= perch.x1 && st.logX <= perch.x2 && st.logVy >= 0) {
        const bottom = st.logY + logR;
        if (bottom >= perch.y && bottom < perch.y + 46) {
          st.logY = perch.y - logR;
          st.logVy = st.logVy > 90 ? -st.logVy * 0.16 : 0;
          st.logVx *= 0.82;
          st.logAngVel *= 0.6;
          if (Math.abs(st.logVx) < 16 && Math.abs(st.logVy) < 26) {
            st.logVx = 0;
            st.logVy = 0;
            st.logAngVel = 0;
            st.logResting = true;
          }
        }
      }
      // 上叶杯椭圆面
      if (!st.logResting) {
        const dx = st.logX - cup.x;
        if (Math.abs(dx) < cup.rx) {
          const topY = cup.y - cup.ry * Math.sqrt(1 - (dx / cup.rx) * (dx / cup.rx));
          if (st.logY + logR > topY && st.logY < cup.y && st.logVy >= 0) {
            st.logY = topY - logR;
            st.logVy = st.logVy > 110 ? -st.logVy * 0.14 : 0;
            st.logVx *= 0.86;
            st.logAngVel *= 0.65;
            if (Math.abs(st.logVx) < 16 && Math.abs(st.logVy) < 26) {
              st.logVx = 0;
              st.logVy = 0;
              st.logAngVel = 0;
              st.logResting = true;
            }
          }
        }
      }
      // 团仔（碗内固定障碍）：标准圆-圆接触——推出穿透 + 消去向内法向速度（微回弹）+ 极轻切向阻尼，
      // 让重力沿切向把圆木从团仔右侧顺滑送到底碗弧面（旧版每子步 vt*0.35 等于超强摩擦，会把圆木卡在头顶）
      {
        const odx = st.logX - st.omX;
        const ody = st.logY - st.omY;
        const minD = logR + 30;
        const d = Math.hypot(odx, ody);
        if (d < minD) {
          const nx = d > 0.001 ? odx / d : 1;
          const ny = d > 0.001 ? ody / d : 0;
          st.logX = st.omX + nx * minD;
          st.logY = st.omY + ny * minD;
          const vn = st.logVx * nx + st.logVy * ny;
          if (vn < 0) {
            const tx = -ny;
            const ty = nx;
            const vt = st.logVx * tx + st.logVy * ty;
            const vnOut = -vn * 0.08;
            const vtOut = vt * Math.exp(-1.2 * h);
            st.logVx = nx * vnOut + tx * vtOut;
            st.logVy = ny * vnOut + ty * vtOut;
          }
          st.logAngVel *= Math.exp(-1.0 * h);
        }
      }
      // 碗叶右沿挡边：圆木滑到右缘时被碗沿托住，不越过碗沿掉出
      {
        const wallX = bowl.x + bowl.rx - logR * 0.8;
        if (st.logX > wallX && st.logY > bowl.y - bowl.ry - logR - 40) {
          st.logX = wallX;
          if (st.logVx > 0) st.logVx = -st.logVx * 0.15;
          st.logVx *= 0.6;
          st.logAngVel *= 0.6;
        }
      }
      // 底部碗叶（椭圆弧面：法向接触 + 库仑摩擦/静摩擦，让圆木停在团仔右侧弧面上）
      if (!st.logResting) {
        const dx = st.logX - bowl.x;
        if (Math.abs(dx) < bowl.rx) {
          const q = clamp(dx / bowl.rx, -0.999, 0.999);
          const arc = Math.sqrt(1 - q * q);
          const topY = bowl.y - bowl.ry * arc;
          const pen = st.logY + logR - topY;
          if (pen > 0 && st.logY < bowl.y + 10) {
            const slope = (bowl.ry / bowl.rx) * (q / Math.max(arc, 0.12));
            const inv = 1 / Math.sqrt(1 + slope * slope);
            const nx = slope * inv;
            const ny = -inv;
            const tx = inv;
            const ty = slope * inv;
            st.logX += nx * pen;
            st.logY += ny * pen;
            let vn = st.logVx * nx + st.logVy * ny;
            let vt = st.logVx * tx + st.logVy * ty;
            if (vn < 0) {
              const impact = -vn;
              vn = impact > 140 ? impact * 0.1 : 0;
              if (impact > 140) vt *= 0.65;
            }
            // 库仑摩擦：切向减速度 μ·g·cosθ；坡度 tanθ≤μ 时静摩擦咬住
            const dv = 0.7 * g * inv * h;
            if (Math.abs(vt) <= dv) vt = 0;
            else vt -= Math.sign(vt) * dv;
            st.logVx = nx * vn + tx * vt;
            st.logVy = ny * vn + ty * vt;
            st.logAngVel *= 0.55;
            if (Math.abs(slope) <= 0.7 && Math.abs(vn) < 12 && Math.abs(vt) < 14) {
              st.logVx = 0;
              st.logVy = 0;
              st.logAngVel = 0;
              st.logResting = true;
            }
          }
        }
      }
      if (st.logY > 1000 || st.logX < OUT_LEFT || st.logX > OUT_RIGHT) st.logGone = true;
    }

    // ---- Roto 状态机（真实位置/速度，不瞬移） ----
    const track = def.track;
    const trackLen = this.relay18PathLength(track);
    if (st.rotoPhase === 'toTrack') {
      const target = this.relay18PointAt(track, st.rotoDist);
      const remain = this.carry19MoveRoto(target.x, target.y, def.patrolSpeed, h);
      if (remain <= 3) {
        st.rotoX = target.x;
        st.rotoY = target.y;
        st.rotoPhase = 'patrol';
      }
    } else if (st.rotoPhase === 'patrol') {
      if (st.rotoLogDone && st.ropeCut && !st.candyEaten) {
        st.rotoPhase = 'toCandy';
      } else {
        const prevX = st.rotoX;
        const prevY = st.rotoY;
        st.rotoDist += st.rotoDir * def.patrolSpeed * h;
        if (st.rotoDist >= trackLen) {
          st.rotoDist = trackLen;
          if (!st.rotoLogDone && !st.logGone) {
            st.rotoPhase = 'toLog';
            st.rotoTargetX = st.logX;
            st.rotoTargetY = st.logY;
          } else {
            st.rotoDir = -1;
          }
        } else if (st.rotoDist <= 0) {
          st.rotoDist = 0;
          st.rotoDir = 1;
        }
        if (st.rotoPhase === 'patrol') {
          const p = this.relay18PointAt(track, st.rotoDist);
          st.rotoX = p.x;
          st.rotoY = p.y;
          st.rotoTargetX = p.x;
          st.rotoTargetY = p.y;
          st.rotoVx = h > 0 ? (p.x - prevX) / h : 0;
          st.rotoVy = h > 0 ? (p.y - prevY) / h : 0;
        }
      }
    }
    if (st.rotoPhase === 'toLog') {
      if (st.logGone) {
        st.rotoLogDone = true;
        st.rotoPhase = st.ropeCut ? 'toCandy' : 'patrol';
      } else {
        const remain = this.carry19MoveRoto(st.logX, st.logY, def.flySpeed, h);
        const grabR = logR + def.grabReach;
        if (remain <= grabR || Math.hypot(st.logX - st.rotoX, st.logY - st.rotoY) <= grabR) {
          st.rotoCarrying = 'log';
          st.logCarriedBy = 'roto';
          st.logResting = false;
          st.logX = st.rotoX;
          st.logY = st.rotoY + 20;
          st.logVx = st.rotoVx;
          st.logVy = st.rotoVy;
          st.rotoPhase = 'carryLog';
        }
      }
    }
    if (st.rotoPhase === 'carryLog') {
      const kp = def.knockPoint;
      const remain = this.carry19MoveRoto(kp.x, kp.y, def.flySpeed, h);
      st.logX = st.rotoX;
      st.logY = st.rotoY + 20;
      st.logVx = st.rotoVx;
      st.logVy = st.rotoVy;
      st.logRot += h * 3.4;
      if (st.houseIntact) {
        const logSpeed = Math.hypot(st.logVx, st.logVy);
        const hit = { nx: 0, ny: 0, pen: 0 };
        for (const p of st.pieces) {
          if (p.gone) continue;
          const seg = this.carry19PieceSeg(p);
          if (this.carry19CircleSeg(st.logX, st.logY, logR + p.radius, seg, hit)) {
            if (logSpeed >= def.knockSpeed) {
              this.shatterCarry19House(st.logX, st.logY, st.logVx, st.logVy);
            }
            break;
          }
        }
      }
      if (st.rotoPhase === 'carryLog' && remain <= 1) {
        st.rotoVx = 0;
        st.rotoVy = 0;
      }
    }
    if (st.rotoPhase === 'toCandy') {
      if (st.candyEaten) {
        st.rotoPhase = 'done';
      } else if (!st.ropeCut) {
        st.rotoPhase = 'patrol';
      } else {
        const remain = this.carry19MoveRoto(st.candyX, st.candyY, def.flySpeed, h);
        const grabR = candyR + def.grabReach;
        if (remain <= grabR || Math.hypot(st.candyX - st.rotoX, st.candyY - st.rotoY) <= grabR) {
          st.rotoCarrying = 'candy';
          st.candyCarriedBy = 'roto';
          st.candyResting = false;
          st.candyX = st.rotoX;
          st.candyY = st.rotoY + 14;
          st.candyVx = st.rotoVx;
          st.candyVy = st.rotoVy;
          st.carryPts = [{ x: st.candyX, y: st.candyY }];
          for (const pt of def.carryPath) st.carryPts.push({ x: pt.x, y: pt.y });
          st.carryDist = 0;
          st.rotoPhase = 'carryCandy';
        }
      }
    }
    if (st.rotoPhase === 'carryCandy') {
      const total = this.relay18PathLength(st.carryPts);
      const prevX = st.candyX;
      const prevY = st.candyY;
      st.carryDist = Math.min(st.carryDist + def.flySpeed * h, total);
      const p = this.relay18PointAt(st.carryPts, st.carryDist);
      st.candyX = p.x;
      st.candyY = p.y;
      st.rotoX = p.x;
      st.rotoY = p.y - 14;
      st.rotoTargetX = p.x;
      st.rotoTargetY = p.y;
      st.rotoVx = h > 0 ? (p.x - prevX) / h : 0;
      st.rotoVy = h > 0 ? (p.y - prevY) / h : 0;
      st.candyVx = st.rotoVx;
      st.candyVy = st.rotoVy;
      st.candyRot += h * 2.4;
      if (st.carryDist >= total - 0.01) {
        st.rotoCarrying = null;
        st.candyCarriedBy = null;
        st.candyVx = st.rotoVx * 0.4;
        st.candyVy = 40;
        st.rotoPhase = 'done';
      }
    }

    // ---- 糖果自由物理（断绳且未被携带） ----
    if (st.ropeCut && st.candyCarriedBy === null && !st.candyEaten && !st.candyResting) {
      st.candyVy = (st.candyVy + g * h) * drag;
      st.candyVx *= drag;
      st.candyX += st.candyVx * h;
      st.candyY += st.candyVy * h;
      st.candyRot += st.candyVx * h * 0.01;
      // 上叶杯椭圆面
      {
        const dx = st.candyX - cup.x;
        if (Math.abs(dx) < cup.rx) {
          const topY = cup.y - cup.ry * Math.sqrt(1 - (dx / cup.rx) * (dx / cup.rx));
          if (st.candyY + candyR > topY && st.candyY < cup.y && st.candyVy >= 0) {
            st.candyY = topY - candyR;
            st.candyVy = st.candyVy > 120 ? -st.candyVy * 0.14 : 0;
            st.candyVx *= 0.82;
            if (Math.abs(st.candyVx) < 14 && Math.abs(st.candyVy) < 30) {
              st.candyVx = 0;
              st.candyVy = 0;
              st.candyResting = true;
            }
          }
        }
      }
      // 完整木屋梁柱碰撞（真实圆-线段反弹）
      if (!st.candyResting && st.houseIntact) {
        const hit = { nx: 0, ny: 0, pen: 0 };
        for (const p of st.pieces) {
          if (p.gone) continue;
          const seg = this.carry19PieceSeg(p);
          if (this.carry19CircleSeg(st.candyX, st.candyY, candyR + p.radius, seg, hit)) {
            st.candyX += hit.nx * hit.pen;
            st.candyY += hit.ny * hit.pen;
            const vn = st.candyVx * hit.nx + st.candyVy * hit.ny;
            if (vn < 0) {
              st.candyVx -= vn * hit.nx * 1.25;
              st.candyVy -= vn * hit.ny * 1.25;
            }
            break;
          }
        }
      }
      // 底部碗叶
      if (!st.candyResting) {
        const dx = st.candyX - bowl.x;
        if (Math.abs(dx) < bowl.rx) {
          const topY = bowl.y - bowl.ry * Math.sqrt(1 - (dx / bowl.rx) * (dx / bowl.rx));
          if (st.candyY + candyR > topY && st.candyY < bowl.y + 10 && st.candyVy >= 0) {
            st.candyY = topY - candyR;
            st.candyVy = st.candyVy > 120 ? -st.candyVy * 0.16 : 0;
            st.candyVx *= 0.78;
            if (Math.abs(st.candyVx) < 14 && Math.abs(st.candyVy) < 30) {
              st.candyVx = 0;
              st.candyVy = 0;
              st.candyResting = true;
            }
          }
        }
      }
      if (st.candyY > 960 || st.candyX < OUT_LEFT || st.candyX > OUT_RIGHT || st.candyY < OUT_TOP) {
        st.stage = 'failed';
        this.fail('out');
        return;
      }
    }

    // ---- 木屋碎片自由物理（重力 / 旋转 / 落地停住 / 出界消失） ----
    if (!st.houseIntact) {
      const pd = Math.exp(-0.35 * h);
      for (const p of st.pieces) {
        if (p.gone || p.resting) continue;
        p.vy = (p.vy + g * h) * pd;
        p.vx *= pd;
        p.x += p.vx * h;
        p.y += p.vy * h;
        p.rot += p.angVel * h;
        p.angVel *= Math.exp(-0.45 * h);
        if (p.y + p.radius >= 872) {
          p.y = 872 - p.radius;
          p.vy = p.vy > 110 ? -p.vy * 0.22 : 0;
          p.vx *= 0.62;
          p.angVel *= 0.5;
          if (Math.abs(p.vx) < 12 && Math.abs(p.vy) < 26 && Math.abs(p.angVel) < 0.6) {
            p.vx = 0;
            p.vy = 0;
            p.angVel = 0;
            p.resting = true;
          }
        }
        if (p.y > 1040 || p.x < -140 || p.x > STAGE_WIDTH + 140) p.gone = true;
      }
    }

    // ---- 接触收星 / 进嘴 ----
    if (!st.candyEaten) {
      this.collectStars(st.candyX, st.candyY);
      if (Math.hypot(st.candyX - this.mouth.x, st.candyY - this.mouth.y) <= mouthR) {
        st.candyX = this.mouth.x;
        st.candyY = this.mouth.y;
        st.candyVx = 0;
        st.candyVy = 0;
        st.candyResting = true;
        st.candyCarriedBy = null;
        st.rotoCarrying = null;
        st.rotoPhase = 'done';
        st.candyEaten = true;
        st.omCelebrate = true;
        st.stage = 'won';
        this.candyEaten = true;
        this.win();
        this.candy.x = st.candyX;
        this.candy.y = st.candyY;
        this.candy.vx = 0;
        this.candy.vy = 0;
        return;
      }
    }

    // ---- 超时失败（长时间未达标） ----
    if (st.stage === 'active' && !st.candyEaten && st.t > def.timeoutSec) {
      st.stage = 'failed';
      this.fail('ground');
      return;
    }

    this.candy.x = st.candyX;
    this.candy.y = st.candyY;
    this.candy.vx = st.candyVx;
    this.candy.vy = st.candyVy;
    this.candy.rot = st.candyRot;
  }

  /** 1-22：未断棕绳线段（0 = 糖底→上板左顶，1 = 圆木右下→下板右顶）；任意阶段都可切未断绳 */
  private relay22RopeSegment(index: number): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.relay22;
    const def = this.level.relay22;
    if (!st || !def || index < 0 || index > 1 || st.ropesCut[index]) return null;
    const anchor = def.ropeAnchors[index];
    if (index === 0) {
      if (st.candyEaten) return null;
      return { ax: anchor.x, ay: anchor.y, bx: st.candyX, by: st.candyY + 15 };
    }
    if (st.logGone) return null;
    return { ax: anchor.x, ay: anchor.y, bx: st.logX + 28, by: st.logY + 30 };
  }

  /** 1-22：划线与未断棕绳相交即切（idle/active 都可切） */
  private relay22CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.relay22;
    if (!st || st.stage === 'won' || st.stage === 'failed') return;
    for (let i = 0; i < 2; i++) {
      if (st.ropesCut[i]) continue;
      const seg = this.relay22RopeSegment(i);
      if (!seg) continue;
      closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
      if (this.closest.d2 <= 30 * 30) this.cutRelay22(i);
    }
  }

  /** 1-22：切绳真实释放（顺序任意）：切 rope0 释放糖果、切 rope1 释放圆木，速度清零 */
  private cutRelay22(index: number): void {
    const st = this.relay22;
    const def = this.level.relay22;
    if (!st || !def || index < 0 || index > 1 || st.ropesCut[index]) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    const seg = this.relay22RopeSegment(index);
    st.ropesCut[index] = true;
    this.noteFirstCut();
    this.endIntro();
    this.sfx.play('cut');
    if (seg) this.spawnFiberBurst((seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
    if (st.stage === 'idle') st.stage = 'active';
    if (index === 0) {
      if (st.candyCarrier === 'A') st.candyCarrier = null;
      st.candyVx = 0;
      st.candyVy = 0;
    } else {
      if (st.logCarrier === 'B') st.logCarrier = null;
      st.logVx = 0;
      st.logVy = 0;
    }
    this.syncView();
  }

  /** 1-23：未断绳线段（0 = 糖果底→底部蓝环，1 = 左圆木底→木板左端） */
  private cradle23RopeSegment(index: number): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def) return null;
    if (index < 0 || index > 1 || st.ropesCut[index]) return null;
    if (index === 0) return { ax: def.rope0Top.x, ay: def.rope0Top.y, bx: def.rope0Bottom.x, by: def.rope0Bottom.y };
    return { ax: def.rope1Top.x, ay: def.rope1Top.y, bx: def.rope1Bottom.x, by: def.rope1Bottom.y };
  }

  /** 1-23：点按蓝壶（圆心距离 ≤ max(r+8, 60)）触发吹风 */
  private tryTapCradle23(x: number, y: number): boolean {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def) return false;
    for (let i = 0; i < def.blowers.length && i < 2; i++) {
      const b = def.blowers[i];
      const hitR = Math.max(b.r + 8, 60);
      const dx = x - b.x;
      const dy = y - b.y;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.tapCradle23Blower(i);
        return true;
      }
    }
    return false;
  }

  private tapCradle23Blower(index: number): void {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def || index < 0 || index > 1) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    if (this.physicsTime < st.blowerCoolUntil[index]) return;
    if (st.stage === 'idle') st.stage = 'active';
    this.noteFirstCut();
    this.endIntro();
    if (index === 0) st.blowLT = Math.max(st.blowLT, CRADLE23_BLOW_SEC);
    else st.blowRT = Math.max(st.blowRT, CRADLE23_BLOW_SEC);
    st.blowerCoolUntil[index] = this.physicsTime + CRADLE23_BLOWER_COOLDOWN;
    this.sfx.play('ui');
    this.syncView();
  }

  /** 1-23：划线与未断绳相交即切 */
  private cradle23CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.cradle23;
    if (!st) return;
    for (let i = 0; i < 2; i++) {
      if (st.ropesCut[i]) continue;
      const seg = this.cradle23RopeSegment(i);
      if (!seg) continue;
      closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
      if (this.closest.d2 <= 30 * 30) this.cutCradle23(i);
    }
  }

  /** 1-23：切绳（顺序任意）；rope0 释放糖果，rope1 让吊板开始真实倾斜 */
  private cutCradle23(index: number): void {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def || index < 0 || index > 1 || st.ropesCut[index]) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    const seg = this.cradle23RopeSegment(index);
    st.ropesCut[index] = true;
    this.noteFirstCut();
    this.endIntro();
    this.sfx.play('cut');
    if (seg) this.spawnFiberBurst((seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
    if (st.stage === 'idle') st.stage = 'active';
    if (index === 0) {
      st.candyX = def.candyStart.x;
      st.candyY = def.candyStart.y;
      st.candyVx = 0;
      st.candyVy = 0;
    }
    this.syncView();
  }

  /** 1-23 真实物理：PBD 4 子步（吊板绕右 pivot 重力转动 + 自由糖果受风/重力/碰撞/收星/进嘴） */
  private updateCradle23(h: number): void {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def) return;
    st.t += h;
    if (st.blowLT > 0) st.blowLT = Math.max(0, st.blowLT - h);
    if (st.blowRT > 0) st.blowRT = Math.max(0, st.blowRT - h);

    const dt = h / CRADLE23_SUBSTEPS;
    const G = CRADLE23_G;
    const plank = def.plank;
    const pvx = plank.pivotX;
    const pvy = plank.pivotY;
    const inertia =
      (CRADLE23_PLANK_LEN * CRADLE23_PLANK_LEN) / 12 + CRADLE23_PLANK_COM * CRADLE23_PLANK_COM;
    const blL = def.blowers[0];
    const blR = def.blowers[1];
    const mouthR = this.level.mouthRadius ?? MOUTH_RADIUS;

    for (let step = 0; step < CRADLE23_SUBSTEPS; step++) {
      // 吊板真实转动：φ=0 水平、负角=左端向下、-π/2 垂直稳定
      if (st.ropesCut[1] && st.stage !== 'won' && st.stage !== 'failed') {
        const alpha = -(CRADLE23_PLANK_COM * G * Math.cos(st.plankAngle)) / inertia;
        st.plankOmega += (alpha - CRADLE23_PLANK_DAMP * st.plankOmega) * dt;
        st.plankAngle += st.plankOmega * dt;
        const minAngle = -Math.PI / 2 - 0.12;
        if (st.plankAngle < minAngle) {
          st.plankAngle = minAngle;
          if (st.plankOmega < 0) st.plankOmega = 0;
        }
        if (st.plankAngle > 0) {
          st.plankAngle = 0;
          if (st.plankOmega > 0) st.plankOmega = 0;
        }
      } else if (!st.ropesCut[1]) {
        st.plankAngle = 0;
        st.plankOmega = 0;
      }

      if (!st.ropesCut[0]) {
        // 绳0 未断：糖果系在起点
        st.candyX = def.candyStart.x;
        st.candyY = def.candyStart.y;
        st.candyVx = 0;
        st.candyVy = 0;
        continue;
      }
      if (st.stage !== 'active' || st.candyEaten) continue;

      // 风力（只作用于自由糖）：速度目标风模型
      const leftBlowing =
        st.blowLT > 0 && !!blL && st.candyX > blL.x + 10 && st.candyX < blL.x + 650;
      const rightBlowing =
        st.blowRT > 0 && !!blR && st.candyX < blR.x - 10 && st.candyX > blR.x - 520;
      const blowing = leftBlowing || rightBlowing;
      if (blowing) {
        const target = leftBlowing ? CRADLE23_WIND_SPEED : -CRADLE23_WIND_SPEED;
        const k = Math.min(1, CRADLE23_WIND_GAIN * dt);
        st.candyVx += (target - st.candyVx) * k;
        st.candyVy += (0 - st.candyVy) * k;
      } else {
        st.candyVy += G * dt;
        st.candyVx *= Math.exp(-CRADLE23_AIR_DRAG * dt);
      }
      st.candyX += st.candyVx * dt;
      st.candyY += st.candyVy * dt;
      st.candyRot += (st.candyVx / CRADLE23_CANDY_R) * dt;

      // 吊板：旋转胶囊（pivot + 局部端点 left/right）
      const cosA = Math.cos(st.plankAngle);
      const sinA = Math.sin(st.plankAngle);
      const lLocalX = plank.x1 - pvx;
      const lLocalY = plank.y1 - pvy;
      const rLocalX = plank.x2 - pvx;
      const rLocalY = plank.y2 - pvy;
      const leftX = pvx + lLocalX * cosA - lLocalY * sinA;
      const leftY = pvy + lLocalX * sinA + lLocalY * cosA;
      const rightX = pvx + rLocalX * cosA - rLocalY * sinA;
      const rightY = pvy + rLocalX * sinA + rLocalY * cosA;
      this.collideCradle23Capsule(
        st,
        leftX,
        leftY,
        rightX,
        rightY,
        plank.thickness / 2 + CRADLE23_CANDY_R,
        0.05,
        0.995,
        true,
        pvx,
        pvy,
      );
      // 小叶托
      this.collideCradle23Capsule(
        st,
        410,
        425,
        490,
        440,
        CRADLE23_CANDY_R,
        0.02,
        0.98,
        false,
        pvx,
        pvy,
      );
      // 大叶折线
      for (let i = 0; i + 1 < def.bigLeaf.length; i++) {
        const a = def.bigLeaf[i];
        const b = def.bigLeaf[i + 1];
        this.collideCradle23Capsule(
          st,
          a.x,
          a.y,
          b.x,
          b.y,
          CRADLE23_CANDY_R + CRADLE23_LEAF_HALF_THICK,
          0.05,
          0.985,
          false,
          pvx,
          pvy,
        );
      }

      // 越界
      if (st.candyY > 980 || st.candyX < -120 || st.candyX > 1400) {
        st.stage = 'failed';
        st.candyVx = 0;
        st.candyVy = 0;
        this.fail('ground');
        break;
      }

      // 收星（接触才收）
      this.collectStars(st.candyX, st.candyY);

      // 进嘴
      const mdx = st.candyX - this.level.mouth.x;
      const mdy = st.candyY - this.level.mouth.y;
      if (mdx * mdx + mdy * mdy <= mouthR * mouthR) {
        st.candyEaten = true;
        st.leaving = true;
        st.omCelebrate = true;
        st.stage = 'won';
        st.candyVx = 0;
        st.candyVy = 0;
        st.candyX = st.omX;
        st.candyY = st.omY;
        this.candyEaten = true;
        this.win();
        break;
      }
    }

    st.plankTilt = def.plank.tiltAngle !== 0 ? st.plankAngle / def.plank.tiltAngle : 0;
    if (st.stage === 'won') {
      st.candyX = st.omX;
      st.candyY = st.omY;
      st.candyVx = 0;
      st.candyVy = 0;
    }
    this.candy.x = st.candyX;
    this.candy.y = st.candyY;
    this.candy.vx = st.candyVx;
    this.candy.vy = st.candyVy;
    this.candy.rot = st.candyRot;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
    this.syncView();
  }

  /** 1-23：圆 vs 胶囊线段碰撞（推出 + 法向恢复 + 切向摩擦；moving 时带板面速度） */
  private collideCradle23Capsule(
    st: Cradle23Runtime,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    radius: number,
    restitution: number,
    friction: number,
    moving: boolean,
    pivotX: number,
    pivotY: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const u = clamp(((st.candyX - ax) * dx + (st.candyY - ay) * dy) / len2, 0, 1);
    const cx = ax + dx * u;
    const cy = ay + dy * u;
    let nx = st.candyX - cx;
    let ny = st.candyY - cy;
    let dist = Math.hypot(nx, ny);
    if (dist >= radius) return;
    if (dist < 1e-6) {
      const len = Math.sqrt(len2) || 1;
      nx = dy / len;
      ny = -dx / len;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      dist = 0;
    } else {
      nx /= dist;
      ny /= dist;
    }
    const pen = radius - dist;
    st.candyX += nx * pen;
    st.candyY += ny * pen;
    let pvx = 0;
    let pvy = 0;
    if (moving) {
      const contactX = st.candyX - nx * radius;
      const contactY = st.candyY - ny * radius;
      const rx = contactX - pivotX;
      const ry = contactY - pivotY;
      pvx = -st.plankOmega * ry;
      pvy = st.plankOmega * rx;
    }
    const rvx = st.candyVx - pvx;
    const rvy = st.candyVy - pvy;
    const vn = rvx * nx + rvy * ny;
    const tx = -ny;
    const ty = nx;
    const vt = (rvx * tx + rvy * ty) * friction;
    const vnOut = vn < 0 ? -vn * restitution : vn;
    st.candyVx = pvx + nx * vnOut + tx * vt;
    st.candyVy = pvy + ny * vnOut + ty * vt;
  }

  /** 1-24：永不断开的绳子线段（糖果底 → 圆木盘左上，随真实位置每帧更新） */
  private claw24RopeSegment(): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def || st.candyEaten) return null;
    return { ax: st.candyX + 15, ay: st.candyY + 23, bx: st.logX - 18, by: st.logY - 18 };
  }

  /** 1-24：点按蓝壶（真实风，可重复、有冷却）或小飞虫（沿顶部点线搬运）；绳子永不断开 */
  private tryTapClaw24(x: number, y: number): boolean {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def) return false;
    if (st.stage === 'won' || st.stage === 'failed') return true;
    const bdx = x - def.blower.x;
    const bdy = y - def.blower.y;
    const hitR = Math.max(def.blower.r + 8, 66);
    if (bdx * bdx + bdy * bdy <= hitR * hitR) {
      const bl = this.blowers[0];
      if (bl && this.physicsTime < bl.cooldownUntil) return true;
      this.blowClaw24();
      return true;
    }
    const rdx = x - st.rotoX;
    const rdy = y - st.rotoY;
    if (rdx * rdx + rdy * rdy <= 86 * 86) {
      this.tapClaw24Roto();
      return true;
    }
    return false;
  }

  /** 1-24：点按小飞虫，沿顶部点线在左右端之间搬运（首次点按进入 active） */
  private tapClaw24Roto(): void {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    this.noteFirstCut();
    this.endIntro();
    if (st.stage === 'idle') st.stage = 'active';
    const midX = (def.rotoStart.x + def.rotoEnd.x) / 2;
    const toRight = st.rotoTargetX < midX;
    st.rotoTargetX = toRight ? def.rotoEnd.x : def.rotoStart.x;
    st.rotoDir = toRight ? 1 : -1;
    st.rotoAutoReturn = false;
    st.rotoMoving = Math.abs(st.rotoX - st.rotoTargetX) > 0.5;
    this.syncView();
  }

  /** 1-24：绳子永不断开，划动不切绳 */
  private claw24CutAlong(_x0: number, _y0: number, _x1: number, _y1: number): void {
    // 原版 1-24 糖果与圆木盘之间的绳子永不断开，不提供切绳交互
  }

  /** 1-24：点按蓝壶产生真实风（可重复点按、带冷却） */
  private blowClaw24(): void {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    const bl = this.blowers[0];
    if (bl && this.physicsTime < bl.cooldownUntil) return;
    st.blown = true;
    if (st.stage === 'idle') st.stage = 'active';
    const dur = this.level.blowers?.[0]?.duration ?? 0.75;
    st.blowT = clamp(dur, 0.75, 1.0);
    if (bl) {
      bl.blowUntil = this.physicsTime + 0.8;
      bl.cooldownUntil = bl.blowUntil + 0.25;
      bl.tapped = true;
    }
    this.noteFirstCut();
    this.endIntro();
    this.syncView();
  }

  /** 1-24：圆 vs 折线/闭合多边形边碰撞（圆半径 radius + 半厚 halfThick；低恢复 + 切向阻尼） */
  private claw24CollideBody(
    body: { x: number; y: number; vx: number; vy: number },
    radius: number,
    halfThick: number,
    points: readonly { readonly x: number; readonly y: number }[],
    closed: boolean,
    restitution: number,
    tangentDamp: number,
    dt: number,
  ): boolean {
    const minD = radius + halfThick;
    const edgeCount = closed ? points.length : points.length - 1;
    let anyHit = false;
    for (let i = 0; i < edgeCount; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const el2 = ex * ex + ey * ey || 1;
      const u = clamp(((body.x - a.x) * ex + (body.y - a.y) * ey) / el2, 0, 1);
      const qx = a.x + ex * u;
      const qy = a.y + ey * u;
      let dx = body.x - qx;
      let dy = body.y - qy;
      let d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 1e-6) {
        const len = Math.hypot(ex, ey) || 1;
        dx = -ey / len;
        dy = ex / len;
        if (dy > 0) {
          dx = -dx;
          dy = -dy;
        }
        d = 1;
      }
      const nx = dx / d;
      const ny = dy / d;
      body.x = qx + nx * minD;
      body.y = qy + ny * minD;
      const vn = body.vx * nx + body.vy * ny;
      if (vn < 0) {
        body.vx -= nx * vn * (1 + restitution);
        body.vy -= ny * vn * (1 + restitution);
      }
      const tx = -ny;
      const ty = nx;
      const vt = (body.vx * tx + body.vy * ty) * Math.exp(-tangentDamp * dt);
      const vnOut = body.vx * nx + body.vy * ny;
      body.vx = nx * vnOut + tx * vt;
      body.vy = ny * vnOut + ty * vt;
      anyHit = true;
    }
    return anyHit;
  }

  /** 1-24 真实物理：Roto 沿点线搬运糖果，绳子拖圆木在叶杯换槽，蓝壶真实风推圆木并释放糖果 */
  private updateClaw24(h: number): void {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def) return;
    const bl = this.blowers[0];
    st.t += h;
    if (st.blowT > 0) st.blowT = Math.max(0, st.blowT - h);

    // 1. 小飞虫沿顶部点线移动（真实位移，不瞬移）
    const idleAtStart =
      st.stage === 'idle' &&
      !st.rotoMoving &&
      st.rotoTargetX === def.rotoStart.x &&
      st.rotoX === def.rotoStart.x;
    if (st.rotoMoving) {
      const dx = st.rotoTargetX - st.rotoX;
      const dist = Math.abs(dx);
      const step = CLAW24_ROTO_SPEED * h;
      if (dist <= step) {
        st.rotoX = st.rotoTargetX;
        st.rotoMoving = false;
      } else {
        st.rotoX += Math.sign(dx) * step;
        st.rotoDir = dx >= 0 ? 1 : -1;
      }
      st.rotoY = def.rotoStart.y;
    } else if (st.rotoAutoReturn && !st.rotoCarrying && st.rotoTargetX !== def.rotoStart.x) {
      st.rotoTargetX = def.rotoStart.x;
      st.rotoDir = -1;
      st.rotoMoving = true;
    } else if (idleAtStart) {
      st.rotoY = def.rotoStart.y + Math.sin(st.t * 2.4) * 3;
    } else {
      st.rotoY = def.rotoStart.y;
    }
    const rotoVx = st.rotoMoving ? (st.rotoTargetX >= st.rotoX ? 1 : -1) * CLAW24_ROTO_SPEED : 0;

    const dt = h / CLAW24_SUBSTEPS;
    const logR = def.logR;
    const candyR = CLAW24_CANDY_R;
    const mouthR = this.level.mouthRadius ?? 90;
    const bd = def.blower;
    const bdLen = Math.hypot(bd.dirX, bd.dirY) || 1;
    const windX = bd.dirX / bdLen;
    const windY = bd.dirY / bdLen;
    const windOn =
      (bl !== undefined && this.physicsTime < bl.blowUntil) ||
      (st.blowT > 0 && bl !== undefined && bl.blowing);
    const logDamp = Math.exp(-0.35 * dt);

    for (let sub = 0; sub < CLAW24_SUBSTEPS; sub++) {
      // 2. 携带：糖果挂在小飞虫下方 offset(+18,+54)
      if (st.rotoCarrying && !st.candyEaten) {
        st.candyX = st.rotoX + 18;
        st.candyY = st.rotoY + 54;
        st.candyVx = 0;
        st.candyVy = 0;
        st.carried = true;
      } else {
        st.carried = false;
      }

      // 3. 吹风释放糖果：飞虫在右端附近且正在吹风时松开携带，飞虫空载自动回左
      if (
        st.stage === 'active' &&
        st.rotoCarrying &&
        !st.candyEaten &&
        st.blowT > 0 &&
        st.rotoX >= def.rotoEnd.x - 30 &&
        windOn
      ) {
        st.rotoCarrying = false;
        st.carried = false;
        st.rotoAutoReturn = true;
        st.rotoTargetX = def.rotoStart.x;
        st.rotoDir = -1;
        st.rotoMoving = true;
        st.candyVx = CLAW24_RELEASE_VX;
        st.candyVy = 0;
      }

      // 4. 圆木盘真实物理：重力 + 风 + 叶杯多边形碰撞 + 绳子 PBD 约束
      const logBody = { x: st.logX, y: st.logY, vx: st.logVx, vy: st.logVy };
      logBody.vy += CLAW24_G * dt;
      // 风只把圆木从左侧/中爪推向右槽；圆木已过中爪进入右槽后不再吹出右沿
      if (windOn && logBody.x < 660) {
        logBody.vx += windX * CLAW24_WIND_ACC * dt;
        logBody.vy += windY * CLAW24_WIND_ACC * dt;
      }
      logBody.vx *= logDamp;
      logBody.vy *= logDamp;
      logBody.x += logBody.vx * dt;
      logBody.y += logBody.vy * dt;
      this.claw24CollideBody(logBody, logR, 0, def.claw, true, CLAW24_LOG_REST, 0.9, dt);

      if (st.rotoCarrying && !st.candyEaten) {
        let ropeTaut = false;
        for (let iter = 0; iter < 2; iter++) {
          const dx = logBody.x - st.candyX;
          const dy = logBody.y - st.candyY;
          const dist = Math.hypot(dx, dy);
          if (dist > CLAW24_ROPE_LEN && dist > 1e-6) {
            ropeTaut = true;
            const nx = dx / dist;
            const ny = dy / dist;
            const corr = Math.min(dist - CLAW24_ROPE_LEN, 20);
            logBody.x -= nx * corr;
            logBody.y -= ny * corr;
            // 绳子不可伸长：去掉圆木相对糖果继续远离的径向速度（继承飞虫速度降到 15%）
            const rel = (logBody.vx - rotoVx * 0.15) * nx + logBody.vy * ny;
            if (rel > 0) {
              logBody.vx -= nx * rel;
              logBody.vy -= ny * rel;
            }
          }
          this.claw24CollideBody(logBody, logR, 0, def.claw, true, CLAW24_LOG_REST, 0.9, dt);
        }
        if (ropeTaut) {
          logBody.vx *= 0.78;
          logBody.vy *= 0.78;
        }
      }
      const logSpeed = Math.hypot(logBody.vx, logBody.vy);
      if (logSpeed > 1200) {
        logBody.vx = (logBody.vx / logSpeed) * 1200;
        logBody.vy = (logBody.vy / logSpeed) * 1200;
      }
      st.logRot += (logBody.vx / Math.max(logR, 1)) * dt;
      st.logX = logBody.x;
      st.logY = logBody.y;
      st.logVx = logBody.vx;
      st.logVy = logBody.vy;

      // 5. 圆木解锁与接触收星（仅 active 且圆木真实位移超过阈值；idle 不收星）
      if (!st.logUnlocked && Math.hypot(st.logX - def.logStart.x, st.logY - def.logStart.y) > 95) {
        st.logUnlocked = true;
      }
      if (st.stage === 'active' && st.logUnlocked) {
        const logOut = st.logY > 960 || st.logX < 80 || st.logX > 1220;
        if (!logOut) this.collectStars(st.logX, st.logY);
      }

      // 6. 自由糖果物理（脱离小飞虫后）
      if (!st.candyEaten && !st.rotoCarrying) {
        const cb = { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy };
        cb.vy += CLAW24_G * dt;
        cb.vx *= Math.exp(-0.15 * dt);
        cb.x += cb.vx * dt;
        cb.y += cb.vy * dt;
        // 自由糖果不碰叶杯多边形，只与圆木、底部叶碗碰撞
        // 与圆木盘圆-圆碰撞（轻推糖果）
        {
          let dx = cb.x - st.logX;
          let dy = cb.y - st.logY;
          let d = Math.hypot(dx, dy);
          const minD = candyR + logR;
          if (d < minD) {
            if (d < 1e-6) {
              dx = 0;
              dy = -1;
              d = 1;
            }
            const nx = dx / d;
            const ny = dy / d;
            cb.x = st.logX + nx * minD;
            cb.y = st.logY + ny * minD;
            const vn = cb.vx * nx + cb.vy * ny;
            if (vn < 0) {
              cb.vx -= nx * vn * (1 + CLAW24_CANDY_REST);
              cb.vy -= ny * vn * (1 + CLAW24_CANDY_REST);
            }
          }
        }
        // 底部浅宽叶碗胶囊碰撞（半厚 bowlThickness/2 + 糖果半径；低恢复 + 低滚动阻力）
        this.claw24CollideBody(
          cb,
          candyR,
          def.bowlThickness / 2,
          def.bowl,
          false,
          CLAW24_CANDY_REST,
          1.0,
          dt,
        );
        st.candyX = cb.x;
        st.candyY = cb.y;
        st.candyVx = cb.vx;
        st.candyVy = cb.vy;
        st.candyRot += (cb.vx / Math.max(candyR, 1)) * dt;

        if (st.stage === 'active') {
          this.collectStars(st.candyX, st.candyY);
          if (Math.hypot(st.candyX - this.level.mouth.x, st.candyY - this.level.mouth.y) <= mouthR) {
            st.stage = 'won';
            st.candyEaten = true;
            st.leaving = true;
            st.omCelebrate = true;
            st.candyVx = 0;
            st.candyVy = 0;
            st.candyX = st.omX;
            st.candyY = st.omY;
            this.candyEaten = true;
            this.win();
          } else if (st.candyY > 960 || st.candyX < 80 || st.candyX > 1220) {
            st.stage = 'failed';
            this.fail('ground');
          }
        }
      }
    }

    if (st.candyEaten) {
      st.candyX = st.omX;
      st.candyY = st.omY;
    }
    const c = this.candy;
    c.x = st.candyX;
    c.y = st.candyY;
    c.vx = st.candyVx;
    c.vy = st.candyVy;
    c.rot = st.candyRot;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
    this.syncView();
  }

  /** 1-22 真实物理：双 Roto 全轨道巡逻、双绳可切释放、自由体 PBD、B 接糖/送糖与真实吃星进嘴 */
  private updateRelay22(h: number): void {
    const st = this.relay22;
    const def = this.level.relay22;
    if (!st || !def) return;
    const lenA = this.relay18PathLength(def.topTrack);
    const lenB = this.relay18PathLength(def.midTrack);
    st.t += h;
    if (st.catchCooldown > 0) st.catchCooldown = Math.max(0, st.catchCooldown - h);

    // 1. Roto A/B 沿完整轨道乒乓巡逻（idle/active/won 持续运动）
    st.rotoAS += st.rotoADir * def.rotoAPatrol.speed * h;
    if (st.rotoAS >= lenA) {
      st.rotoAS = lenA;
      st.rotoADir = -1;
    } else if (st.rotoAS <= 0) {
      st.rotoAS = 0;
      st.rotoADir = 1;
    }
    const pa = this.relay18PointAt(def.topTrack, st.rotoAS);
    st.rotoAX = pa.x;
    st.rotoAY = pa.y;

    st.rotoBS += st.rotoBDir * def.rotoBSpeed * h;
    if (st.rotoBS >= lenB) {
      st.rotoBS = lenB;
      st.rotoBDir = -1;
    } else if (st.rotoBS <= 0) {
      st.rotoBS = 0;
      st.rotoBDir = 1;
    }
    const pb = this.relay18PointAt(def.midTrack, st.rotoBS);
    st.rotoBX = pb.x;
    st.rotoBY = pb.y;

    // 2. 携带位置同步
    if (st.candyCarrier === 'A') {
      st.candyX = st.rotoAX + def.candyOffset.x;
      st.candyY = st.rotoAY + def.candyOffset.y;
      st.candyVx = 0;
      st.candyVy = 0;
    } else if (st.candyCarrier === 'B') {
      st.candyX = st.rotoBX + def.logOffset.x;
      st.candyY = st.rotoBY + def.logOffset.y;
      st.candyVx = 0;
      st.candyVy = 0;
    }
    if (st.logCarrier === 'B') {
      st.logX = st.rotoBX + def.logOffset.x;
      st.logY = st.rotoBY + def.logOffset.y;
      st.logVx = 0;
      st.logVy = 0;
    }
    if (st.candyCarrier === 'B' && st.rotoBS <= 6) st.carryVisitedLeft = true;

    // 3. B 绕过左端后回到右端 → 松爪释放糖果（保留槽位，给初速）
    if (st.candyCarrier === 'B' && st.carryVisitedLeft && st.rotoBDir === 1 && st.rotoBS >= lenB - 14) {
      st.candyCarrier = null;
      st.catchCooldown = 1.0;
      st.candyVx = -110;
      st.candyVy = 30;
    }

    const dt = h / RELAY22_SUBSTEPS;
    const candyR = RELAY22_CANDY_R;
    const logR = def.logR;
    const mouthR = this.level.mouthRadius ?? 90;
    const slotBX = st.rotoBX + def.logOffset.x;
    const slotBY = st.rotoBY + def.logOffset.y;
    const minPair = candyR + logR;

    for (let sub = 0; sub < RELAY22_SUBSTEPS; sub++) {
      // 携带中每子步跟随 Roto
      if (st.candyCarrier === 'A') {
        st.candyX = st.rotoAX + def.candyOffset.x;
        st.candyY = st.rotoAY + def.candyOffset.y;
        st.candyVx = 0;
        st.candyVy = 0;
      } else if (st.candyCarrier === 'B') {
        st.candyX = slotBX;
        st.candyY = slotBY;
        st.candyVx = 0;
        st.candyVy = 0;
      }
      if (st.logCarrier === 'B') {
        st.logX = slotBX;
        st.logY = slotBY;
        st.logVx = 0;
        st.logVy = 0;
      }
      if (st.candyCarrier === 'B' && st.rotoBS <= 6) st.carryVisitedLeft = true;

      const candyFree =
        st.candyCarrier === null && !st.candyEaten && st.stage !== 'won' && st.stage !== 'failed';
      const logFree = st.logCarrier === null && !st.logGone && st.stage !== 'failed';

      if (candyFree) this.relay22StepBody(st, def, 'candy', candyR, dt);
      if (logFree) this.relay22StepBody(st, def, 'log', logR, dt);

      // 圆-圆碰撞：自由体互推；B 携带糖果时只把糖果沿法线推出圆木（堆叠在圆木上）
      if (candyFree && logFree) {
        const c = { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy };
        const l = { x: st.logX, y: st.logY, vx: st.logVx, vy: st.logVy };
        this.relay22PushCircles(c, l, minPair, true, true);
        st.candyX = c.x;
        st.candyY = c.y;
        st.candyVx = c.vx;
        st.candyVy = c.vy;
        st.logX = l.x;
        st.logY = l.y;
        st.logVx = l.vx;
        st.logVy = l.vy;
      } else if (st.candyCarrier === 'B' && !st.logGone) {
        const c = { x: st.candyX, y: st.candyY, vx: 0, vy: 0 };
        const l = { x: st.logX, y: st.logY, vx: st.logVx, vy: st.logVy };
        this.relay22PushCircles(c, l, minPair, true, false);
        st.candyX = c.x;
        st.candyY = c.y;
      } else if (candyFree && st.logCarrier === 'B') {
        const c = { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy };
        const l = { x: st.logX, y: st.logY, vx: 0, vy: 0 };
        this.relay22PushCircles(c, l, minPair, true, false);
        st.candyX = c.x;
        st.candyY = c.y;
        st.candyVx = c.vx;
        st.candyVy = c.vy;
      }

      if (candyFree && !st.candyEaten && st.stage !== 'won' && st.stage !== 'failed') {
        this.collectStars(st.candyX, st.candyY);
        if (Math.hypot(st.candyX - this.level.mouth.x, st.candyY - this.level.mouth.y) <= mouthR) {
          st.candyEaten = true;
          st.leaving = true;
          st.omCelebrate = true;
          st.stage = 'won';
          st.candyVx = 0;
          st.candyVy = 0;
          st.candyX = st.omX;
          st.candyY = st.omY;
          this.candyEaten = true;
          this.win();
        } else if (st.candyY > 940 || st.candyX < -120 || st.candyX > 1400) {
          st.stage = 'failed';
          this.fail('ground');
        } else if (st.rotoBS >= lenB * 0.66) {
          const dSlot = Math.hypot(st.candyX - slotBX, st.candyY - slotBY);
          if (st.catchCooldown <= 0 && dSlot <= 160) {
            st.candyCarrier = 'B';
            st.carryVisitedLeft = false;
            st.candyVx = 0;
            st.candyVy = 0;
            st.candyX = slotBX;
            st.candyY = slotBY;
          }
        }
      }

      if (logFree && !st.logGone && st.stage !== 'failed') {
        this.collectStars(st.logX, st.logY);
        if (st.logY > 940 || st.logX < -120 || st.logX > 1400) {
          st.logGone = true;
          st.logResting = false;
        }
      }
    }

    if (st.candyEaten) {
      st.candyX = st.omX;
      st.candyY = st.omY;
    }
    const c = this.candy;
    c.x = st.candyX;
    c.y = st.candyY;
    c.vx = st.candyVx;
    c.vy = st.candyVy;
    c.rot = st.candyRot;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
  }

  /** 1-22：单个自由体子步（重力 + 位移 + 板/叶/U椅胶囊碰撞 + 木板滚动摩阻 + 旋转） */
  private relay22StepBody(
    st: Relay22Runtime,
    def: Relay22Def,
    kind: 'candy' | 'log',
    radius: number,
    dt: number,
  ): void {
    const body =
      kind === 'candy'
        ? { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy }
        : { x: st.logX, y: st.logY, vx: st.logVx, vy: st.logVy };
    body.vy += RELAY22_G * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    let topN: { nx: number; ny: number } | null = null;
    let botN: { nx: number; ny: number } | null = null;
    let anyHit = false;
    for (let pass = 0; pass < 2; pass++) {
      const tp = def.topPlank;
      let hit = this.relay22Capsule(body, radius, tp.x1, tp.y1, tp.x2, tp.y2, tp.thickness / 2, false);
      if (hit.hit) {
        topN = hit;
        anyHit = true;
      }
      const bp = def.bottomPlank;
      hit = this.relay22Capsule(body, radius, bp.x1, bp.y1, bp.x2, bp.y2, bp.thickness / 2, false);
      if (hit.hit) {
        botN = hit;
        anyHit = true;
      }
      for (const bed of def.leafBeds) {
        hit = this.relay22Capsule(body, radius, bed[0].x, bed[0].y, bed[1].x, bed[1].y, 17, true);
        if (hit.hit) anyHit = true;
      }
      const chair = def.uChair;
      for (let i = 0; i + 1 < chair.length; i++) {
        hit = this.relay22Capsule(
          body,
          radius,
          chair[i].x,
          chair[i].y,
          chair[i + 1].x,
          chair[i + 1].y,
          21,
          true,
        );
        if (hit.hit) anyHit = true;
      }
    }
    if (topN) {
      const mu = kind === 'candy' ? RELAY22_MU_CANDY_TOP : RELAY22_MU_LOG_PLANK;
      this.relay22RollFriction(body, topN.nx, topN.ny, mu, dt);
    } else if (botN) {
      const mu = kind === 'candy' ? RELAY22_MU_CANDY_BOTTOM : RELAY22_MU_LOG_PLANK;
      this.relay22RollFriction(body, botN.nx, botN.ny, mu, dt);
    }
    const rollAng = body.vx / Math.max(radius, 1);
    if (kind === 'candy') {
      st.candyX = body.x;
      st.candyY = body.y;
      st.candyVx = body.vx;
      st.candyVy = body.vy;
      st.candyAngVel = anyHit ? rollAng : st.candyAngVel * Math.max(0, 1 - dt * 1.5);
      st.candyRot += st.candyAngVel * dt;
    } else {
      st.logX = body.x;
      st.logY = body.y;
      st.logVx = body.vx;
      st.logVy = body.vy;
      st.logAngVel = anyHit ? rollAng : st.logAngVel * Math.max(0, 1 - dt * 1.5);
      st.logRot += st.logAngVel * dt;
      st.logResting = anyHit && Math.hypot(body.vx, body.vy) < 8;
    }
  }

  /** 1-22：圆 vs 粗线段碰撞（沿法线推出，法向恢复系数 0.12，切向保留）；capEnds=false 为平头木板端面 */
  private relay22Capsule(
    body: { x: number; y: number; vx: number; vy: number },
    radius: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    half: number,
    capEnds: boolean,
  ): { nx: number; ny: number; hit: boolean } {
    const ex = bx - ax;
    const ey = by - ay;
    const el2 = ex * ex + ey * ey || 1;
    const rawU = ((body.x - ax) * ex + (body.y - ay) * ey) / el2;
    if (!capEnds && (rawU <= 0 || rawU >= 1)) return { nx: 0, ny: 0, hit: false };
    const u = clamp(rawU, 0, 1);
    const qx = ax + ex * u;
    const qy = ay + ey * u;
    let dx = body.x - qx;
    let dy = body.y - qy;
    let d = Math.hypot(dx, dy);
    const minD = radius + half;
    if (d >= minD) return { nx: 0, ny: 0, hit: false };
    if (d < 1e-6) {
      const len = Math.hypot(ex, ey) || 1;
      dx = -ey / len;
      dy = ex / len;
      if (dy > 0) {
        dx = -dx;
        dy = -dy;
      }
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    body.x = qx + nx * minD;
    body.y = qy + ny * minD;
    const vn = body.vx * nx + body.vy * ny;
    if (vn < 0) {
      const k = 1 + RELAY22_RESTITUTION;
      body.vx -= nx * vn * k;
      body.vy -= ny * vn * k;
      if (!capEnds && vn < -30) {
        // 粗糙木板落地冲击吸收切向速度，让糖果落板后从近静止开始慢滚
        const tx = -ny;
        const ty = nx;
        const vt = body.vx * tx + body.vy * ty;
        body.vx -= tx * vt;
        body.vy -= ty * vt;
      }
    }
    return { nx, ny, hit: true };
  }

  /** 1-22：接触木板时的切向滚动摩阻（方向与切向速度相反且不反向） */
  private relay22RollFriction(
    body: { x: number; y: number; vx: number; vy: number },
    nx: number,
    ny: number,
    muRoll: number,
    dt: number,
  ): void {
    const tx = -ny;
    const ty = nx;
    const vt = body.vx * tx + body.vy * ty;
    if (Math.abs(vt) < 1e-6) return;
    const dec = muRoll * RELAY22_G * Math.abs(ny) * dt;
    const newVt = Math.abs(vt) <= dec ? 0 : vt - Math.sign(vt) * dec;
    const dv = newVt - vt;
    body.vx += dv * tx;
    body.vy += dv * ty;
  }

  /** 1-22：两圆碰撞（按 pushA/pushB 决定谁被推动） */
  private relay22PushCircles(
    a: { x: number; y: number; vx: number; vy: number },
    b: { x: number; y: number; vx: number; vy: number },
    minDist: number,
    pushA: boolean,
    pushB: boolean,
  ): void {
    let dx = a.x - b.x;
    let dy = a.y - b.y;
    let d = Math.hypot(dx, dy);
    if (d >= minDist) return;
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    const overlap = minDist - d;
    const e = 1 + RELAY22_RESTITUTION;
    if (pushA && pushB) {
      a.x += nx * overlap * 0.5;
      a.y += ny * overlap * 0.5;
      b.x -= nx * overlap * 0.5;
      b.y -= ny * overlap * 0.5;
      const vrel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (vrel < 0) {
        const j = -e * vrel * 0.5;
        a.vx += nx * j;
        a.vy += ny * j;
        b.vx -= nx * j;
        b.vy -= ny * j;
      }
    } else if (pushA) {
      a.x += nx * overlap;
      a.y += ny * overlap;
      const vn = a.vx * nx + a.vy * ny;
      if (vn < 0) {
        a.vx -= nx * vn * e;
        a.vy -= ny * vn * e;
      }
    } else if (pushB) {
      b.x -= nx * overlap;
      b.y -= ny * overlap;
      const vn = b.vx * nx + b.vy * ny;
      if (vn > 0) {
        b.vx -= nx * vn * e;
        b.vy -= ny * vn * e;
      }
    }
  }

  /** 1-20：点破气球 / 点蓝壶 */
  private tryTapLift20(x: number, y: number): boolean {
    const st = this.lift20;
    const def = this.level.lift20;
    if (!st || !def) return false;
    for (let i = 0; i < 3; i++) {
      if (!st.balloonsAlive[i]) continue;
      if (Math.hypot(x - st.balloonX[i], y - st.balloonY[i]) <= 42) {
        st.balloonsAlive[i] = false;
        st.balloonPopT[i] = 0;
        for (const s of this.stars) {
          if (!s.collected && Math.hypot(def.balloons[i].x - s.x, def.balloons[i].y - s.y) <= 45) {
            this.collectStars(s.x, s.y);
          }
        }
        this.syncView();
        return true;
      }
    }
    const bdx = x - def.blower.x;
    const bdy = y - def.blower.y;
    const hitR = Math.max(def.blower.r + 8, 70);
    if (bdx * bdx + bdy * bdy <= hitR * hitR) {
      this.blowLift20();
      st.blowerUntil = this.physicsTime + (this.level.blowers?.[0]?.duration ?? 1.2);
      const bl = this.blowers[0];
      if (bl && !bl.tapped) {
        bl.blowUntil = Math.max(bl.blowUntil, st.blowerUntil);
        bl.cooldownUntil = bl.blowUntil + 0.25;
        bl.tapped = true;
      }
      return true;
    }
    return false;
  }

  /** 1-20：划线与底部锚点绳相交即切 */
  private lift20CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.lift20;
    const def = this.level.lift20;
    if (!st || !def || st.ropeCut) return;
    closestSegSeg(def.anchor.x, def.anchor.y, def.candyStart.x, def.candyStart.y, x0, y0, x1, y1, this.closest);
    if (this.closest.d2 <= 30 * 30) this.cutLift20Rope();
  }

  private cutLift20Rope(): void {
    const st = this.lift20;
    if (!st || st.ropeCut) return;
    st.ropeCut = true;
    st.stage = 'rise';
    st.riseT = 0;
    this.endIntro();
    this.sfx.play('cut');
    this.syncView();
  }

  private blowLift20(): void {
    const st = this.lift20;
    if (!st) return;
    st.blown = true;
    st.blowT = 0;
    this.syncView();
  }

  private updateLift20(h: number): void {
    const st = this.lift20;
    const def = this.level.lift20;
    if (!st || !def) return;
    st.t += h;
    if (st.blown) st.blowT = Math.min(st.blowT + h, 2);
    for (let i = 0; i < 3; i++) {
      if (!st.balloonsAlive[i] && st.balloonPopT[i] >= 0) st.balloonPopT[i] += h;
    }
    if (st.stage !== 'won' && st.stage !== 'failed' && !st.rotoCarrying) {
      const trackLen = this.relay18PathLength(def.track);
      st.rotoPatrolDist += def.patrolSpeed * st.rotoPatrolDir * h;
      if (st.rotoPatrolDist >= trackLen) {
        st.rotoPatrolDist = trackLen;
        st.rotoPatrolDir = -1;
      } else if (st.rotoPatrolDist <= 0) {
        st.rotoPatrolDist = 0;
        st.rotoPatrolDir = 1;
      }
      st.rotoDir = st.rotoPatrolDir;
      const rp = this.relay18PointAt(def.track, st.rotoPatrolDist);
      st.rotoX = rp.x;
      st.rotoY = rp.y;
    }
    st.omX = this.mouth.x;
    st.omY = this.mouth.y;

    const G = 1400;
    const BALLOON_M = 0.35;
    const BALLOON_ACC = -1700 / BALLOON_M;
    const CANDY_R = 26;
    const ARM_R = 14 + CANDY_R;
    const PEG_X = 640;
    const PEG_Y = 839;
    const PEG_R = 20 + CANDY_R;
    const mouthR = this.level.mouthRadius ?? 78;
    const ropeLen = [0, 1, 2].map((i) =>
      Math.hypot(def.balloons[i].x - def.candyStart.x, def.balloons[i].y - def.candyStart.y),
    );
    const windOn = this.physicsTime < st.blowerUntil;
    const bd = def.blower;
    const dlen = Math.hypot(bd.dirX, bd.dirY) || 1;
    const wx = windOn ? bd.dirX / dlen : 0;
    const wy = windOn ? bd.dirY / dlen : 0;

    if (st.rotoCarrying) {
      st.rotoCarryT += h;
      const trackLen = this.relay18PathLength(def.track);
      st.rotoPatrolDir = 1;
      st.rotoPatrolDist = Math.min(trackLen, st.rotoPatrolDist + 240 * h);
      const rp = this.relay18PointAt(def.track, st.rotoPatrolDist);
      st.rotoX = rp.x;
      st.rotoY = rp.y;
      st.candyX = rp.x;
      st.candyY = rp.y + 4;
      st.candyVx = 0;
      st.candyVy = 0;
      this.collectStars(st.candyX, st.candyY);
      if (
        st.rotoPatrolDist >= trackLen - 1 ||
        Math.hypot(st.candyX - this.mouth.x, st.candyY - this.mouth.y) <= mouthR
      ) {
        st.candyX = this.mouth.x;
        st.candyY = this.mouth.y;
        st.candyEaten = true;
        st.leaving = true;
        st.omCelebrate = true;
        st.stage = 'won';
        st.rotoCarrying = false;
        this.candyEaten = true;
        this.win();
      }
    } else if (st.stage !== 'won' && st.stage !== 'failed') {
      if (st.ropeCut && this.sceneCollected >= 3 && Math.hypot(st.candyX - st.rotoX, st.candyY - st.rotoY) <= 110) {
        st.rotoCarrying = true;
        st.rotoCarryT = 0;
      }
      if (!st.ropeCut) {
        st.candyX = def.candyStart.x;
        st.candyY = def.candyStart.y;
        st.candyVx = 0;
        st.candyVy = 0;
        for (let i = 0; i < 3; i++) {
          st.balloonX[i] = def.balloons[i].x;
          st.balloonY[i] = def.balloons[i].y;
          st.balloonVx[i] = 0;
          st.balloonVy[i] = 0;
        }
      } else {
        const steps = 4;
        const dt = h / steps;
        const dampC = Math.exp(-0.15 * dt);
        const dampB = Math.exp(-0.15 * dt);
        const wC = BALLOON_M / (1 + BALLOON_M);
        const wB = 1 / (1 + BALLOON_M);
        for (let s = 0; s < steps; s++) {
          st.candyVx = (st.candyVx + wx * 1400 * dt) * dampC;
          st.candyVy = (st.candyVy + (G + wy * 1400) * dt) * dampC;
          const spC = Math.hypot(st.candyVx, st.candyVy);
          st.candyVx -= 0.04 * spC * st.candyVx * dt;
          st.candyVy -= 0.04 * spC * st.candyVy * dt;
          st.candyX += st.candyVx * dt;
          st.candyY += st.candyVy * dt;
          for (let i = 0; i < 3; i++) {
            if (!st.balloonsAlive[i]) continue;
            st.balloonVx[i] = (st.balloonVx[i] + wx * 700 * dt) * dampB;
            st.balloonVy[i] = (st.balloonVy[i] + (BALLOON_ACC + wy * 700) * dt) * dampB;
            const spB = Math.hypot(st.balloonVx[i], st.balloonVy[i]);
            st.balloonVx[i] -= 0.04 * spB * st.balloonVx[i] * dt;
            st.balloonVy[i] -= 0.04 * spB * st.balloonVy[i] * dt;
            st.balloonX[i] += st.balloonVx[i] * dt;
            st.balloonY[i] += st.balloonVy[i] * dt;
          }
          for (let it = 0; it < 3; it++) {
            for (let i = 0; i < 3; i++) {
              if (!st.balloonsAlive[i]) continue;
              const dx = st.balloonX[i] - st.candyX;
              const dy = st.balloonY[i] - st.candyY;
              const dist = Math.hypot(dx, dy);
              const L = ropeLen[i];
              if (dist <= L || dist < 1e-6) continue;
              const nx = dx / dist;
              const ny = dy / dist;
              const excess = dist - L;
              st.candyX += nx * excess * wC;
              st.candyY += ny * excess * wC;
              st.balloonX[i] -= nx * excess * wB;
              st.balloonY[i] -= ny * excess * wB;
              const vrel = (st.balloonVx[i] - st.candyVx) * nx + (st.balloonVy[i] - st.candyVy) * ny;
              if (vrel > 0) {
                st.candyVx += nx * vrel * wC;
                st.candyVy += ny * vrel * wC;
                st.balloonVx[i] -= nx * vrel * wB;
                st.balloonVy[i] -= ny * vrel * wB;
              }
            }
          }
          // 糖果与底钉圆排斥
          {
            const px = st.candyX - PEG_X;
            const py = st.candyY - PEG_Y;
            const pd = Math.hypot(px, py);
            if (pd < PEG_R && pd > 1e-6) {
              const nx = px / pd;
              const ny = py / pd;
              st.candyX = PEG_X + nx * PEG_R;
              st.candyY = PEG_Y + ny * PEG_R;
              const vn = st.candyVx * nx + st.candyVy * ny;
              if (vn < 0) {
                st.candyVx -= nx * vn * 1.6;
                st.candyVy -= ny * vn * 1.6;
              }
            }
          }
          // 糖果与叶臂线段碰撞（胶囊）
          if (def.leafArms) {
            for (const arm of def.leafArms) {
              for (let k = 0; k + 1 < arm.length; k++) {
                const ax = arm[k].x;
                const ay = arm[k].y;
                const ex = arm[k + 1].x - ax;
                const ey = arm[k + 1].y - ay;
                const el2 = ex * ex + ey * ey || 1;
                const u = clamp(((st.candyX - ax) * ex + (st.candyY - ay) * ey) / el2, 0, 1);
                const qx = ax + ex * u;
                const qy = ay + ey * u;
                let dx = st.candyX - qx;
                let dy = st.candyY - qy;
                let dd = Math.hypot(dx, dy);
                if (dd >= ARM_R) continue;
                if (dd < 1e-6) {
                  dx = 0;
                  dy = -1;
                  dd = 1;
                }
                const nx = dx / dd;
                const ny = dy / dd;
                const push = ARM_R - dd;
                st.candyX += nx * push;
                st.candyY += ny * push;
                const vn = st.candyVx * nx + st.candyVy * ny;
                if (vn < 0) {
                  st.candyVx -= nx * vn * 1.6;
                  st.candyVy -= ny * vn * 1.6;
                }
              }
            }
          }
          this.collectStars(st.candyX, st.candyY);
          if (!st.candyEaten && Math.hypot(st.candyX - this.mouth.x, st.candyY - this.mouth.y) <= mouthR) {
            st.candyX = this.mouth.x;
            st.candyY = this.mouth.y;
            st.candyVx = 0;
            st.candyVy = 0;
            st.candyEaten = true;
            st.leaving = true;
            st.omCelebrate = true;
            st.stage = 'won';
            this.candyEaten = true;
            this.win();
            break;
          }
          if (st.candyY > 960 || st.candyX < 80 || st.candyX > 1120 || st.candyY < -200) {
            st.stage = 'failed';
            break;
          }
        }
      }
    }
    this.candy.x = st.candyX;
    this.candy.y = st.candyY;
    this.candy.vx = st.candyVx;
    this.candy.vy = st.candyVy;
  }

  /** 1-21 专用：点按红气球命中检测（动态坐标，命中半径 46） */
  private tryTapNet21(x: number, y: number): boolean {
    const st = this.net21;
    if (!st) return false;
    if (st.stage === 'won') return true;
    if (st.stage === 'failed') return false;
    for (let i = 0; i < 4; i++) {
      if (!st.balloonsAlive[i]) continue;
      if (Math.hypot(x - st.balloonX[i], y - st.balloonY[i]) <= 46) {
        this.popBalloon21(i);
        return true;
      }
    }
    return false;
  }

  /** 1-21：点破红气球（只移除该气球的浮力，位置保留；物理在 updateNet21 中真实演算） */
  private popBalloon21(index: number): void {
    const st = this.net21;
    if (!st) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    if (index < 0 || index > 3 || !st.balloonsAlive[index]) return;
    const bx = st.balloonX[index];
    const by = st.balloonY[index];
    st.balloonsAlive[index] = false;
    st.balloonVx[index] = 0;
    st.balloonVy[index] = 0;
    this.spawnBalloonBurst(bx, by);
    this.sfx.play('pop');
    this.endIntro();
    if (st.stage === 'idle') st.stage = 'active';
    this.syncView();
  }

  /** 1-21：第 i 条棕色绳（def.sticks[i]）的当前端点；绳已断或端点圆木已离场返回 null */
  private net21RopeSegment(index: number): { ax: number; ay: number; bx: number; by: number } | null {
    const st = this.net21;
    const def = this.level.net21;
    if (!st || !def || index < 0 || index > 2 || st.ropesCut[index]) return null;
    const pair = def.sticks[index];
    if (!pair) return null;
    const pos = (name: string): { x: number; y: number } | null => {
      if (name === 'candy') return { x: st.candyX, y: st.candyY };
      const n = name === 'log0' ? 0 : name === 'log1' ? 1 : name === 'log2' ? 2 : -1;
      if (n < 0 || st.logsGone[n]) return null;
      return { x: st.logsX[n], y: st.logsY[n] };
    };
    const a = pos(pair[0]);
    const b = pos(pair[1]);
    if (!a || !b) return null;
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  }

  /** 1-21：划线与未断棕色绳相交即切 */
  private net21CutAlong(x0: number, y0: number, x1: number, y1: number): void {
    const st = this.net21;
    if (!st || st.stage === 'won' || st.stage === 'failed') return;
    for (let i = 0; i < 3; i++) {
      if (st.ropesCut[i]) continue;
      const seg = this.net21RopeSegment(i);
      if (!seg) continue;
      closestSegSeg(seg.ax, seg.ay, seg.bx, seg.by, x0, y0, x1, y1, this.closest);
      if (this.closest.d2 <= 30 * 30) this.cutNet21(i);
    }
  }

  /** 1-21：切绳（只可划断，不可点断） */
  private cutNet21(index: number): void {
    const st = this.net21;
    if (!st || index < 0 || index > 2 || st.ropesCut[index]) return;
    if (st.stage === 'won' || st.stage === 'failed') return;
    const seg = this.net21RopeSegment(index);
    st.ropesCut[index] = true;
    this.noteFirstCut();
    this.endIntro();
    this.sfx.play('cut');
    if (seg) this.spawnFiberBurst((seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
    this.syncView();
  }

  /** 1-21 专用：真实 PBD/子步物理（气球净浮力 + 硬杆链 + 气球绳 + 叶片/船/碗/地面碰撞 + 真实吃星/进嘴） */
  private updateNet21(h: number): void {
    const st = this.net21;
    const def = this.level.net21;
    if (!st || !def) return;
    const c = this.candy;
    st.t += h;
    if (st.stage === 'won' || st.stage === 'failed') {
      c.x = st.candyX;
      c.y = st.candyY;
      c.vx = st.candyVx;
      c.vy = st.candyVy;
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      return;
    }
    if (st.stage === 'idle') st.stage = 'active';
    // 节点索引：0=log0, 1=log1, 2=log2, 3=candy
    const initX = [def.logs[0].x, def.logs[1].x, def.logs[2].x, def.candyStart.x];
    const initY = [def.logs[0].y, def.logs[1].y, def.logs[2].y, def.candyStart.y];
    const nx = [st.logsX[0], st.logsX[1], st.logsX[2], st.candyX];
    const ny = [st.logsY[0], st.logsY[1], st.logsY[2], st.candyY];
    const nvx = [st.logsVx[0], st.logsVx[1], st.logsVx[2], st.candyVx];
    const nvy = [st.logsVy[0], st.logsVy[1], st.logsVy[2], st.candyVy];
    const nrot = [st.logsRot[0], st.logsRot[1], st.logsRot[2]];
    const nr = [st.logsR[0], st.logsR[1], st.logsR[2], 26];
    const ninv = [1 / 1.3, 1 / 1.3, 1 / 1.3, 1];
    const bx = [st.balloonX[0], st.balloonX[1], st.balloonX[2], st.balloonX[3]];
    const by = [st.balloonY[0], st.balloonY[1], st.balloonY[2], st.balloonY[3]];
    const bvx = [st.balloonVx[0], st.balloonVx[1], st.balloonVx[2], st.balloonVx[3]];
    const bvy = [st.balloonVy[0], st.balloonVy[1], st.balloonVy[2], st.balloonVy[3]];
    const nodeIdx = (name: string): number =>
      name === 'log0' ? 0 : name === 'log1' ? 1 : name === 'log2' ? 2 : 3;
    const stickA: number[] = [];
    const stickB: number[] = [];
    const stickL: number[] = [];
    for (const pair of def.sticks) {
      const a = nodeIdx(pair[0]);
      const b = nodeIdx(pair[1]);
      stickA.push(a);
      stickB.push(b);
      stickL.push(Math.hypot(initX[b] - initX[a], initY[b] - initY[a]));
    }
    const ropeN: number[] = [];
    const ropeL: number[] = [];
    for (let i = 0; i < 4; i++) {
      const t = nodeIdx(def.ropeTargets[i]);
      ropeN.push(t);
      ropeL.push(Math.hypot(def.balloons[i].x - initX[t], def.balloons[i].y - initY[t]));
    }
    const G = 1100;
    const FL = 1400;
    const BAL_MASS = 0.25;
    const BAL_INV = 4;
    const DRAG = 0.04;
    const LIN_DAMP = 0.15;
    const STEPS = 4;
    const dt = h / STEPS;
    const mouthR = this.level.mouthRadius ?? 82;
    const topLeaf = def.leaves.top;
    const midLeaf = def.leaves.mid;
    const boat = def.leaves.boat;
    const bowl = def.leaves.bowl;
    const bowlCx = (bowl.x1 + bowl.x2) / 2;
    const bowlHalf = (bowl.x2 - bowl.x1) / 2;

    for (let s = 0; s < STEPS; s++) {
      // 积分：节点（重力 + 二次空气阻力 + 线性阻尼）
      for (let i = 0; i < 4; i++) {
        if (i < 3 && st.logsGone[i]) continue;
        const sp = Math.hypot(nvx[i], nvy[i]);
        const damp = DRAG * sp + LIN_DAMP;
        nvx[i] += -damp * nvx[i] * dt;
        nvy[i] += (G - damp * nvy[i]) * dt;
        nx[i] += nvx[i] * dt;
        ny[i] += nvy[i] * dt;
      }
      // 积分：存活气球（净向上力 FL 已扣自身重量，不再叠加额外重力）
      for (let i = 0; i < 4; i++) {
        if (!st.balloonsAlive[i]) continue;
        const sp = Math.hypot(bvx[i], bvy[i]);
        const damp = DRAG * sp + LIN_DAMP;
        bvx[i] += -damp * bvx[i] * dt;
        bvy[i] += (-FL / BAL_MASS - damp * bvy[i]) * dt;
        bx[i] += bvx[i] * dt;
        by[i] += bvy[i] * dt;
      }
      // 约束迭代 6 次
      for (let it = 0; it < 6; it++) {
        // 木棍硬杆（可划断；绳断或端点圆木离场后不再约束）
        for (let k = 0; k < stickA.length; k++) {
          if (st.ropesCut[k]) continue;
          const a = stickA[k];
          const b = stickB[k];
          if ((a < 3 && st.logsGone[a]) || (b < 3 && st.logsGone[b])) continue;
          const dx = nx[b] - nx[a];
          const dy = ny[b] - ny[a];
          const d = Math.hypot(dx, dy);
          if (d < 1e-6) continue;
          const ux = dx / d;
          const uy = dy / d;
          const wsum = ninv[a] + ninv[b];
          const corr = (d - stickL[k]) / d;
          nx[a] += dx * corr * (ninv[a] / wsum);
          ny[a] += dy * corr * (ninv[a] / wsum);
          nx[b] -= dx * corr * (ninv[b] / wsum);
          ny[b] -= dy * corr * (ninv[b] / wsum);
          const vrel = (nvx[b] - nvx[a]) * ux + (nvy[b] - nvy[a]) * uy;
          nvx[a] += ux * vrel * (ninv[a] / wsum);
          nvy[a] += uy * vrel * (ninv[a] / wsum);
          nvx[b] -= ux * vrel * (ninv[b] / wsum);
          nvy[b] -= uy * vrel * (ninv[b] / wsum);
        }
        // 气球绳（最大长度约束，保持真实摆动）
        for (let i = 0; i < 4; i++) {
          if (!st.balloonsAlive[i]) continue;
          const t = ropeN[i];
          if (t < 3 && st.logsGone[t]) continue;
          const dx = bx[i] - nx[t];
          const dy = by[i] - ny[t];
          const d = Math.hypot(dx, dy);
          if (d <= ropeL[i] || d < 1e-6) continue;
          const ux = dx / d;
          const uy = dy / d;
          const wsum = BAL_INV + ninv[t];
          const corr = (d - ropeL[i]) / d;
          bx[i] -= dx * corr * (BAL_INV / wsum);
          by[i] -= dy * corr * (BAL_INV / wsum);
          nx[t] += dx * corr * (ninv[t] / wsum);
          ny[t] += dy * corr * (ninv[t] / wsum);
          const vrel = (bvx[i] - nvx[t]) * ux + (bvy[i] - nvy[t]) * uy;
          if (vrel > 0) {
            bvx[i] -= ux * vrel * (BAL_INV / wsum);
            bvy[i] -= uy * vrel * (BAL_INV / wsum);
            nvx[t] += ux * vrel * (ninv[t] / wsum);
            nvy[t] += uy * vrel * (ninv[t] / wsum);
          }
        }
        // 节点碰撞：顶叶 / 中叶 / 船形叶 / 底碗
        for (let i = 0; i < 4; i++) {
          if (i < 3 && st.logsGone[i]) continue;
          for (let ci = 0; ci < 2; ci++) {
            const leaf = ci === 0 ? topLeaf : midLeaf;
            const dx = nx[i] - leaf.x;
            const dy = ny[i] - leaf.y;
            const d = Math.hypot(dx, dy);
            const minD = leaf.r + nr[i];
            if (d >= minD || d < 1e-6) continue;
            const ux = dx / d;
            const uy = dy / d;
            nx[i] = leaf.x + ux * minD;
            ny[i] = leaf.y + uy * minD;
            const vn = nvx[i] * ux + nvy[i] * uy;
            if (vn < 0) {
              const tx = -uy;
              const ty = ux;
              const vt = (nvx[i] * tx + nvy[i] * ty) * 0.995;
              const vnNew = -vn * 0.55;
              nvx[i] = ux * vnNew + tx * vt;
              nvy[i] = uy * vnNew + ty * vt;
            }
          }
          // 船形叶（椭圆近似）
          {
            const erx = boat.rx + nr[i];
            const ery = boat.ry + nr[i];
            const lx = (nx[i] - boat.x) / erx;
            const ly = (ny[i] - boat.y) / ery;
            const q2 = lx * lx + ly * ly;
            if (q2 < 1) {
              const q = Math.sqrt(q2);
              if (q < 1e-6) {
                ny[i] = boat.y - ery;
                if (nvy[i] > 0) nvy[i] *= -0.2;
              } else {
                nx[i] = boat.x + (lx / q) * erx;
                ny[i] = boat.y + (ly / q) * ery;
                let gx = lx / erx;
                let gy = ly / ery;
                const gl = Math.hypot(gx, gy);
                if (gl > 1e-6) {
                  gx /= gl;
                  gy /= gl;
                  const vn = nvx[i] * gx + nvy[i] * gy;
                  if (vn < 0) {
                    const tx = -gy;
                    const ty = gx;
                    const vt = (nvx[i] * tx + nvy[i] * ty) * 0.995;
                    const vnNew = -vn * 0.3;
                    nvx[i] = gx * vnNew + tx * vt;
                    nvy[i] = gy * vnNew + ty * vt;
                  }
                }
              }
            }
          }
          // 底碗：浅凹弧面（中心略低），边缘可托住圆心略外的落物；法向反弹 + 切向滚动
          const bowlEdge = nr[i] * 0.5;
          if (nx[i] >= bowl.x1 - bowlEdge && nx[i] <= bowl.x2 + bowlEdge) {
            const u = clamp((nx[i] - bowlCx) / bowlHalf, -1, 1);
            const floorY = bowl.topY + 12 * (1 - u * u);
            if (ny[i] + nr[i] > floorY) {
              ny[i] = floorY - nr[i];
              const fPrime = (-24 * u) / bowlHalf;
              const nLen = Math.hypot(fPrime, 1);
              const nxN = fPrime / nLen;
              const nyN = -1 / nLen;
              const tx = 1 / nLen;
              const ty = fPrime / nLen;
              const vn = nvx[i] * nxN + nvy[i] * nyN;
              if (vn < 0) {
                const vt = (nvx[i] * tx + nvy[i] * ty) * 0.995;
                const vnNew = -vn * 0.12;
                nvx[i] = nxN * vnNew + tx * vt;
                nvy[i] = nyN * vnNew + ty * vt;
              }
            }
          }
        }
        // 节点间防穿透：糖果与圆木（离场圆木跳过）
        for (let j = 0; j < 3; j++) {
          if (st.logsGone[j]) continue;
          const dx = nx[3] - nx[j];
          const dy = ny[3] - ny[j];
          const d = Math.hypot(dx, dy);
          const minD = nr[3] + nr[j];
          if (d >= minD || d < 1e-6) continue;
          const ux = dx / d;
          const uy = dy / d;
          const wsum = ninv[3] + ninv[j];
          const pen = minD - d;
          nx[3] += ux * pen * (ninv[3] / wsum);
          ny[3] += uy * pen * (ninv[3] / wsum);
          nx[j] -= ux * pen * (ninv[j] / wsum);
          ny[j] -= uy * pen * (ninv[j] / wsum);
          const vrel = (nvx[3] - nvx[j]) * ux + (nvy[3] - nvy[j]) * uy;
          if (vrel < 0) {
            nvx[3] -= ux * vrel * (ninv[3] / wsum);
            nvy[3] -= uy * vrel * (ninv[3] / wsum);
            nvx[j] += ux * vrel * (ninv[j] / wsum);
            nvy[j] += uy * vrel * (ninv[j] / wsum);
          }
        }
      }
      // 圆木掉出屏幕后消失并解除约束
      for (let i = 0; i < 3; i++) {
        if (st.logsGone[i]) continue;
        if (ny[i] > 1020 || nx[i] < -100 || nx[i] > 1380) {
          st.logsGone[i] = true;
          nvx[i] = 0;
          nvy[i] = 0;
        }
      }
      // 圆木滚动角度（装饰性）
      for (let i = 0; i < 3; i++) {
        if (st.logsGone[i]) continue;
        nrot[i] += (nvx[i] / nr[i]) * dt;
      }
      // 地面 / 出界（糖果掉出屏幕即失败）
      if (ny[3] > 980 || nx[3] < 60 || nx[3] > 1220) {
        st.stage = 'failed';
        break;
      }
      // 吃星与进嘴
      this.collectStars(nx[3], ny[3]);
      for (let i = 0; i < 3; i++) {
        if (!st.logsGone[i]) this.collectStars(nx[i], ny[i]);
      }
      if (
        !st.candyEaten &&
        Math.hypot(nx[3] - st.omX, ny[3] - st.omY) <= mouthR
      ) {
        nx[3] = st.omX;
        ny[3] = st.omY;
        nvx[3] = 0;
        nvy[3] = 0;
        st.candyEaten = true;
        st.stage = 'won';
        this.candyEaten = true;
        this.win();
        break;
      }
    }

    // 回写状态
    st.logsX[0] = nx[0];
    st.logsX[1] = nx[1];
    st.logsX[2] = nx[2];
    st.logsY[0] = ny[0];
    st.logsY[1] = ny[1];
    st.logsY[2] = ny[2];
    st.logsVx[0] = nvx[0];
    st.logsVx[1] = nvx[1];
    st.logsVx[2] = nvx[2];
    st.logsVy[0] = nvy[0];
    st.logsVy[1] = nvy[1];
    st.logsVy[2] = nvy[2];
    st.logsRot[0] = nrot[0];
    st.logsRot[1] = nrot[1];
    st.logsRot[2] = nrot[2];
    st.logsRotV[0] = nvx[0] / nr[0];
    st.logsRotV[1] = nvx[1] / nr[1];
    st.logsRotV[2] = nvx[2] / nr[2];
    st.candyX = nx[3];
    st.candyY = ny[3];
    st.candyVx = nvx[3];
    st.candyVy = nvy[3];
    for (let i = 0; i < 4; i++) {
      st.balloonX[i] = bx[i];
      st.balloonY[i] = by[i];
      st.balloonVx[i] = bvx[i];
      st.balloonVy[i] = bvy[i];
    }
    c.x = st.candyX;
    c.y = st.candyY;
    c.vx = st.candyVx;
    c.vy = st.candyVy;
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
  }

  private relay18PathLength(points: readonly { readonly x: number; readonly y: number }[]): number {
    let len = 0;
    for (let i = 1; i < points.length; i++) {
      len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return len;
  }

  private relay18PointAt(
    points: readonly { readonly x: number; readonly y: number }[],
    dist: number,
  ): { x: number; y: number } {
    if (points.length === 0) return { x: 0, y: 0 };
    if (points.length === 1) return { x: points[0].x, y: points[0].y };
    let remain = Math.max(0, dist);
    for (let i = 1; i < points.length; i++) {
      const seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      if (remain <= seg || i === points.length - 1) {
        const u = seg > 0 ? Math.min(1, remain / seg) : 1;
        return {
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * u,
          y: points[i - 1].y + (points[i].y - points[i - 1].y) * u,
        };
      }
      remain -= seg;
    }
    const last = points[points.length - 1];
    return { x: last.x, y: last.y };
  }

  /** 1-18：轨迹上离某点最近的投影点及其沿轨迹弧长 */
  private relay18TrackNearest(
    points: readonly { readonly x: number; readonly y: number }[],
    x: number,
    y: number,
  ): { x: number; y: number; dist: number } {
    if (points.length === 0) return { x: 0, y: 0, dist: 0 };
    let bestX = points[0].x;
    let bestY = points[0].y;
    let bestD2 = Infinity;
    let bestDist = 0;
    let acc = 0;
    for (let i = 1; i < points.length; i++) {
      const ax = points[i - 1].x;
      const ay = points[i - 1].y;
      const bx = points[i].x;
      const by = points[i].y;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const len = Math.sqrt(len2);
      const u = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
      const px = ax + dx * u;
      const py = ay + dy * u;
      const d2 = (x - px) * (x - px) + (y - py) * (y - py);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestX = px;
        bestY = py;
        bestDist = acc + len * u;
      }
      acc += len;
    }
    return { x: bestX, y: bestY, dist: bestDist };
  }

  /** 1-18 真实物理：双绳独立可切、重力/阻尼、双 Roto 沿点线抓取携带、团仔碰撞与碗/嘴判定 */
  private updateRelay18(h: number): void {
    const st = this.relay18;
    const def = this.level.relay18;
    if (!st || !def) return;
    const c = this.candy;
    if (st.stage === 'won' || st.stage === 'failed') {
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      if (!st.candyEaten) {
        c.x = st.candyX;
        c.y = st.candyY;
      }
      c.vx = 0;
      c.vy = 0;
      return;
    }
    if (st.stage === 'relay') st.t += h;
    if (st.candyCatchCooldown > 0) st.candyCatchCooldown = Math.max(0, st.candyCatchCooldown - h);
    const drag = Math.exp(-1.8 * h);
    const g = GRAVITY;

    // ---- Roto A：沿上点线往返巡逻 ----
    const trackA = def.upperTrack;
    const lenA = this.relay18PathLength(trackA);
    st.rotoADist += st.rotoADir * def.rotoA.speed * h;
    if (st.rotoADist >= lenA) {
      st.rotoADist = lenA;
      st.rotoADir = -1;
    } else if (st.rotoADist <= 0) {
      st.rotoADist = 0;
      st.rotoADir = 1;
    }
    const pa = this.relay18PointAt(trackA, st.rotoADist);
    const aVx = h > 0 ? (pa.x - st.rotoAX) / h : 0;
    const aVy = h > 0 ? (pa.y - st.rotoAY) / h : 0;
    st.rotoAX = pa.x;
    st.rotoAY = pa.y;

    if (st.logCarriedBy === 'rotoA') {
      st.logX = pa.x;
      st.logY = pa.y + def.rotoA.carryOffsetY;
      st.logVx = aVx;
      st.logVy = aVy;
      st.logRot += h * 1.6;
    }
    if (st.candyCarriedBy === 'rotoA') {
      st.candyX = pa.x;
      st.candyY = pa.y + def.rotoA.carryOffsetY;
      st.candyVx = aVx;
      st.candyVy = aVy;
    }
    // 圆木被带到右端前（已掠过右星）松手掉落
    if (st.logCarriedBy === 'rotoA' && st.rotoADir > 0 && st.rotoADist >= lenA - def.logDropBackA) {
      st.logCarriedBy = null;
      st.logVx = 0;
      st.logVy = 0;
    }
    // 糖果被 Roto A 带回左端释放区松手，竖直下落
    if (st.candyCarriedBy === 'rotoA' && st.rotoADir < 0 && st.rotoADist <= def.releaseDistA) {
      st.candyCarriedBy = null;
      st.candyVx = 0;
      st.candyVy = 0;
      st.candyCatchCooldown = 1.0;
    }
    st.rotoACarrying = st.logCarriedBy === 'rotoA' || st.candyCarriedBy === 'rotoA';

    // ---- Roto B：沿下点线巡逻；团仔坠落时沿点线追近；携带团仔时送到左端 ----
    const trackB = def.lowerTrack;
    const lenB = this.relay18PathLength(trackB);
    let bSpeed = def.rotoB.speed;
    let bTarget: number | null = null;
    if (st.omCarriedBy === 'rotoB') {
      bSpeed = def.deliverSpeed;
      bTarget = lenB;
    } else if (st.omState === 'falling') {
      bSpeed = def.chaseSpeed;
      bTarget = this.relay18TrackNearest(trackB, st.omX, st.omY).dist;
    }
    if (bTarget !== null) {
      const delta = bTarget - st.rotoBDist;
      const step = bSpeed * h;
      if (Math.abs(delta) <= step) {
        st.rotoBDist = bTarget;
      } else {
        st.rotoBDist += Math.sign(delta) * step;
        st.rotoBDir = delta >= 0 ? 1 : -1;
      }
      if (st.rotoBDist < 0) st.rotoBDist = 0;
      if (st.rotoBDist > lenB) st.rotoBDist = lenB;
    } else {
      st.rotoBDist += st.rotoBDir * bSpeed * h;
      if (st.rotoBDist >= lenB) {
        st.rotoBDist = lenB;
        st.rotoBDir = -1;
      } else if (st.rotoBDist <= 0) {
        st.rotoBDist = 0;
        st.rotoBDir = 1;
      }
    }
    const pb = this.relay18PointAt(trackB, st.rotoBDist);
    const bVx = h > 0 ? (pb.x - st.rotoBX) / h : 0;
    const bVy = h > 0 ? (pb.y - st.rotoBY) / h : 0;
    st.rotoBX = pb.x;
    st.rotoBY = pb.y;

    if (st.omCarriedBy === 'rotoB') {
      st.omX = pb.x;
      st.omY = pb.y + def.rotoB.carryOffsetY;
      st.omVx = bVx;
      st.omVy = bVy;
      if (st.rotoBDist >= lenB - 0.5) {
        // 到左端释放团仔，自由落进碗叶
        st.omCarriedBy = null;
        st.omState = 'falling';
        st.omVx = 0;
        st.omVy = 0;
        st.omCatchCooldown = 0.45;
        st.rotoBDir = -1;
      }
    }
    st.rotoBCarrying = st.omCarriedBy === 'rotoB';

    // ---- 圆木自由物理 ----
    if (st.ropesCut[0] && st.logCarriedBy === null && !st.logGone) {
      st.logVy = (st.logVy + g * h) * drag;
      st.logVx *= drag;
      st.logX += st.logVx * h;
      st.logY += st.logVy * h;
      st.logRot += h * 2.2;
      if (st.logY > 1060 || st.logX < OUT_LEFT || st.logX > OUT_RIGHT) st.logGone = true;
    }
    // 圆木被 Roto A 接住（靠近且 Roto A 空载；松手区（右端前 logDropBackA 内）不可再接，避免落下后立刻被重新抓住并一路带回左端）
    if (
      !st.logGone &&
      st.ropesCut[0] &&
      st.logCarriedBy === null &&
      !st.rotoACarrying &&
      st.rotoADist < lenA - def.logDropBackA
    ) {
      const dx = st.logX - st.rotoAX;
      const dy = st.logY - st.rotoAY;
      const rr = def.log.r + def.grabReach;
      if (dx * dx + dy * dy <= rr * rr) {
        st.logCarriedBy = 'rotoA';
        st.logX = st.rotoAX;
        st.logY = st.rotoAY + def.rotoA.carryOffsetY;
        st.logVx = 0;
        st.logVy = 0;
        st.rotoACarrying = true;
      }
    }

    // ---- 糖果自由物理 ----
    if (st.ropesCut[1] && st.candyCarriedBy === null && !st.candyRest && !st.candyEaten) {
      st.candyVy = (st.candyVy + g * h) * drag;
      st.candyVx *= drag;
      st.candyX += st.candyVx * h;
      st.candyY += st.candyVy * h;
      if (st.candyX < OUT_LEFT || st.candyX > OUT_RIGHT || st.candyY > 1060) {
        st.stage = 'failed';
        this.fail('out');
        return;
      }
    }
    // 糖果被 Roto A 接住（Roto A 空载；左端释放后冷却中/仍在左端释放区时不可再接，避免放下后立刻重抓并循环）
    if (
      !st.candyEaten &&
      st.ropesCut[1] &&
      st.candyCarriedBy === null &&
      !st.candyRest &&
      !st.rotoACarrying &&
      st.candyCatchCooldown <= 0 &&
      st.rotoADist > def.releaseDistA + 30
    ) {
      const dx = st.candyX - st.rotoAX;
      const dy = st.candyY - st.rotoAY;
      const rr = def.candyR + def.grabReach;
      if (dx * dx + dy * dy <= rr * rr) {
        st.candyCarriedBy = 'rotoA';
        st.candyX = st.rotoAX;
        st.candyY = st.rotoAY + def.rotoA.carryOffsetY;
        st.candyVx = 0;
        st.candyVy = 0;
        st.rotoACarrying = true;
      }
    }

    // ---- 团仔：叶台被圆木撞落 → 自由下落 → Roto B 接住 → 落进碗叶 ----
    if (st.omCatchCooldown > 0) st.omCatchCooldown = Math.max(0, st.omCatchCooldown - h);
    if (st.omState === 'leaf') {
      if (!st.logGone) {
        const dx = st.logX - st.omX;
        const dy = st.logY - st.omY;
        const rr = def.log.r + def.omR;
        if (dx * dx + dy * dy <= rr * rr) {
          st.omState = 'falling';
          st.omVx = (st.logVx >= 0 ? 1 : -1) * 130;
          st.omVy = 55;
        }
      }
    } else if (st.omState === 'falling') {
      st.omVy = (st.omVy + g * h) * drag;
      st.omVx *= drag;
      st.omX += st.omVx * h;
      st.omY += st.omVy * h;
      if (st.omCarriedBy === null && st.omCatchCooldown <= 0) {
        const dx = st.omX - st.rotoBX;
        const dy = st.omY - st.rotoBY;
        const rr = def.omR + def.grabReach;
        if (dx * dx + dy * dy <= rr * rr) {
          st.omCarriedBy = 'rotoB';
          st.omState = 'carried';
          st.omX = st.rotoBX;
          st.omY = st.rotoBY + def.rotoB.carryOffsetY;
          st.omVx = 0;
          st.omVy = 0;
          st.rotoBCarrying = true;
        }
      }
      if (st.omState === 'falling') {
        if (st.omY >= def.bowl.mouthY - 5 && Math.abs(st.omX - def.bowl.mouthX) <= def.bowl.rx - 10) {
          st.omState = 'bowl';
          st.omX = def.bowl.mouthX;
          st.omY = def.bowl.mouthY;
          st.omVx = 0;
          st.omVy = 0;
        } else if (st.omY > 1060 || st.omX < OUT_LEFT || st.omX > OUT_RIGHT) {
          st.omState = 'failed';
          st.stage = 'failed';
          this.fail('out');
          return;
        }
      }
    }

    // ---- 接触收星（圆木/糖果按真实位置，不强制补星） ----
    if (!st.logGone) this.collectStars(st.logX, st.logY);
    if (!st.candyEaten) this.collectStars(st.candyX, st.candyY);

    // ---- 糖果进碗 / 进嘴 ----
    if (!st.candyEaten && st.candyCarriedBy === null && !st.candyRest && st.ropesCut[1]) {
      if (
        st.candyY >= def.bowl.mouthY - 5 &&
        Math.abs(st.candyX - def.bowl.mouthX) <= def.bowl.rx - 10
      ) {
        st.candyY = def.bowl.mouthY;
        st.candyVx = 0;
        st.candyVy = 0;
        if (st.omState === 'bowl') {
          const dx = st.omX - st.candyX;
          const step = Math.min(Math.abs(dx), 180 * h);
          st.candyX += Math.sign(dx) * step;
        } else {
          st.candyRest = true;
        }
      }
    }
    const mouthR = this.level.mouthRadius ?? 62;
    if (
      !st.candyEaten &&
      st.omState === 'bowl' &&
      st.candyCarriedBy === null &&
      Math.hypot(st.candyX - st.omX, st.candyY - st.omY) <= mouthR
    ) {
      st.candyX = st.omX;
      st.candyY = st.omY;
      st.candyVx = 0;
      st.candyVy = 0;
      st.candyRest = true;
      st.candyEaten = true;
      this.candyEaten = true;
      st.leaving = true;
      st.stage = 'won';
      this.win();
    }

    // ---- 失败判定：糖落空碗而团仔仍在叶台 / 超时 ----
    if (st.stage === 'relay') {
      if (st.candyRest && st.omState === 'leaf') {
        st.emptyBowlT += h;
        if (st.emptyBowlT > 0.8) {
          st.stage = 'failed';
          this.fail('ground');
          return;
        }
      } else {
        st.emptyBowlT = 0;
      }
      if (st.stage === 'relay' && st.t > def.relayTimeoutSec) {
        st.stage = 'failed';
        this.fail('ground');
        return;
      }
    }

    // ---- 同步嘴/糖果 ----
    this.mouth.x = st.omX;
    this.mouth.y = st.omY;
    if (!st.candyEaten) {
      c.x = st.candyX;
      c.y = st.candyY;
      c.vx = st.candyVx;
      c.vy = st.candyVy;
      if (st.candyCarriedBy !== null || st.candyVy > 40) c.rot += h * 2.4;
    }
  }

  /** 1-15 专用轻量状态机（不影响其他关卡物理/绳索/气球） */
  private updateCradle15(h: number): void {
    const st = this.cradle15;
    const def = this.level.cradle15;
    if (!st || !def) return;
    const c = this.candy;
    const home = this.level.candy;
    if (!this.candyEaten) {
      c.x = home.x;
      c.y = home.y;
      c.vx = 0;
      c.vy = 0;
    }
    if (st.stage === 'idle') {
      // 空载阻尼摆：喷壶吹风给角加速度，松开后自然回摆衰减
      const mx = (def.anchors[0].x + def.anchors[1].x) / 2;
      const my = (def.anchors[0].y + def.anchors[1].y) / 2;
      const radius = Math.hypot(def.omStart.x - mx, def.omStart.y - my) || 1;
      let windAcc = 0;
      for (let i = 0; i < this.blowers.length; i++) {
        const bl = this.blowers[i];
        if (this.physicsTime < bl.blowUntil) {
          const sign = bl.dirX >= 0 ? 1 : -1;
          windAcc += sign * 1.85;
        }
      }
      st.swayVel +=
        (-(GRAVITY / radius) * Math.sin(st.swayAngle) - 0.85 * st.swayVel + windAcc) * h;
      st.swayAngle += st.swayVel * h;
      const maxSway = 0.65;
      if (st.swayAngle > maxSway) {
        st.swayAngle = maxSway;
        if (st.swayVel > 0) st.swayVel = 0;
      } else if (st.swayAngle < -maxSway) {
        st.swayAngle = -maxSway;
        if (st.swayVel < 0) st.swayVel = 0;
      }
      const p = this.rotateAbout(def.omStart.x, def.omStart.y, mx, my, -st.swayAngle);
      st.omX = p.x;
      st.omY = p.y;
      st.delta = -st.swayAngle;
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      this.collectStars(st.omX, st.omY);
      return;
    }
    if (st.stage === 'swing') {
      st.swingT = Math.min(def.swingSec, st.swingT + h);
      const f = clamp(st.swingT / def.swingSec, 0, 1);
      const e = 1 - Math.pow(1 - f, 3);
      st.delta = st.swingFrom + (st.swingTo - st.swingFrom) * e;
      // 从第一刀瞬间的团仔位置绕剩余锚点旋转，切绳不瞬移
      const p = this.rotateAbout(
        st.swingBaseX,
        st.swingBaseY,
        st.pivotX,
        st.pivotY,
        st.delta - st.swingFrom,
      );
      st.omX = p.x;
      st.omY = p.y;
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      this.collectStars(st.omX, st.omY);
      return;
    }
    if (st.stage === 'release') {
      st.releaseT = Math.min(def.releaseSec, st.releaseT + h);
      const f = clamp(st.releaseT / def.releaseSec, 0, 1);
      const e = f * f * (3 - 2 * f);
      const p = this.sampleSwing14Path(st.releasePts, e);
      st.omX = p.x;
      st.omY = p.y;
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      this.collectStars(st.omX, st.omY);
      this.updateCradleDebris(h);
      if (f > 0.55) {
        for (const bl of this.blowers) bl.blowUntil = Math.max(bl.blowUntil, this.physicsTime + 0.25);
      }
      if (f >= 1) {
        st.stage = 'ride';
        st.rideT = 0;
      }
      return;
    }
    if (st.stage === 'ride') {
      st.rideT = Math.min(def.rideSec, st.rideT + h);
      const f = clamp(st.rideT / def.rideSec, 0, 1);
      const p = this.sampleSwing14Path(def.ridePath, f);
      st.omX = p.x;
      st.omY = p.y;
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      this.collectStars(st.omX, st.omY);
      this.updateCradleDebris(h);
      for (const bl of this.blowers) bl.blowUntil = Math.max(bl.blowUntil, this.physicsTime + 0.3);
      const mouthR = this.level.mouthRadius ?? 90;
      const dist = Math.hypot(st.omX - home.x, st.omY - home.y);
      if ((f > 0.4 && dist <= mouthR) || f >= 1) {
        st.omX = home.x;
        st.omY = home.y;
        this.mouth.x = home.x;
        this.mouth.y = home.y;
        this.candyEaten = true;
        st.stage = 'won';
        this.win();
      }
      return;
    }
    if (st.stage === 'won') {
      this.mouth.x = st.omX;
      this.mouth.y = st.omY;
      this.updateCradleDebris(h);
    }
  }

  private popBalloonAt(index: number): void {
    if (this.level.code === '1-14' && this.swing14) {
      this.popBalloon14(index);
      return;
    }
    if (this.level.code === '1-17' && this.blow17) {
      this.popBalloon17(index);
      return;
    }
    if (this.level.code === '1-21' && this.net21) {
      this.popBalloon21(index);
      return;
    }
    const b = this.balloons[index];
    if (!b || !b.alive) return;
    this.noteFirstCut();
    b.alive = false;
    b.pop = 1;
    this.spawnBalloonBurst(b.x, b.y);
    this.sfx.play('pop');
    for (const plank of this.planks) {
      const sup = plank.supportBalloons;
      if (!sup || plank.fixed || plank.falling) continue;
      if (index !== sup[0] && index !== sup[1]) continue;
      const otherIdx = index === sup[0] ? sup[1] : sup[0];
      const other = this.balloons[otherIdx];
      const otherAlive = other ? other.alive : false;
      if (!otherAlive) {
        this.dropPlank(plank);
      } else if (!plank.rotating) {
        if (otherIdx === sup[0]) {
          // 左托举气球仍在 → 绕左端转
          plank.rightCut = true;
          this.startPlankRotation(plank, -1);
        } else {
          plank.leftCut = true;
          this.startPlankRotation(plank, 1);
        }
      }
    }
    this.endIntro();
    this.updatePropsUi();
    this.syncView();
  }

  private popCover(cover: CoverRuntime): void {
    if (!cover.active || cover.falling) return;
    cover.falling = true;
    cover.fallT = 0;
    cover.pop = 1;
    this.spawnBalloonBurst(cover.balloon.x, cover.balloon.y);
    this.sfx.play('pop');
    this.endIntro();
    this.syncView();
  }

  private dropRoto(): void {
    const roto = this.roto;
    if (!roto) return;
    if (roto.mode === 'carrier') {
      // 1-13：不再支持点按 Roto 触发旧飞行；由滑动割断圆盘绳驱动
      return;
    }
    if (!roto.carrying) return;
    if (roto.mode === 'candy') {
      if (roto.released) return;
      // 1-11：松开糖果，保留当前偏移位置与 Roto 当时水平速度，进入正常重力 + 双绳物理
      roto.carrying = false;
      roto.released = true;
      this.candy.x = roto.x + roto.candyDx;
      this.candy.y = roto.y + roto.candyDy;
      this.candy.vx = roto.dir * roto.speed;
      this.candy.vy = 0;
      roto.omX = this.candy.x;
      roto.omY = this.candy.y;
      this.sfx.play('bounce');
      this.endIntro();
      this.syncView();
      return;
    }
    if (roto.omFalling) return;
    roto.carrying = false;
    roto.omFalling = true;
    roto.omX = roto.x + roto.omNomDx;
    roto.omY = roto.y + roto.omNomDy;
    roto.omVx = roto.carryFromStart
      ? roto.dir * roto.speed * (this.level.roto?.releaseVxScale ?? 0.45)
      : 0;
    roto.omVy = 0;
    if (roto.carryFromStart) {
      roto.released = true;
      // 圆木链不再随松开自动断链：需玩家先划断链绳让半链垂落让出通道
      this.omReleaseTime = this.physicsTime;
      this.omSettleTime = 0;
      this.omOnBowl = false;
    }
    this.sfx.play('pop');
    this.spawnPegBurst(roto.omX, roto.omY);
    this.endIntro();
    this.syncView();
  }

  private useSpare(): void {
    if (!this.level.spareBalloon || !this.spareAvailable || this.spareUsed) return;
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    this.spareAvailable = false;
    this.spareUsed = true;
    this.endIntro();
    const rope = 132;
    const bx = this.candy.x;
    const by = this.candy.y - rope;
    const b: BalloonRuntime = {
      index: this.balloons.length,
      radius: 40,
      attach: 'spare',
      anchorX: 0,
      anchorY: 0,
      rope,
      baseX: bx,
      baseY: by,
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      alive: true,
      pop: 0,
      phase: this.balloons.length * 1.3,
      targetLog: -1,
    };
    this.balloons.push(b);
    this.balloonCooldowns.push(0);
    this.sfx.play('bounce');
    this.spawnPegBurst(bx, by + 20);
    this.updatePropsUi();
    this.syncView();
  }

  private endIntro(): void {
    if (this.phase === 'intro') {
      this.phase = 'playing';
      this.introTimer = 0;
      this.banner = null;
      this.accumulator = 0;
    }
  }

  // ---------- 关卡与状态机 ----------

  private loadLevel(
    levelIndex: number,
    sceneIndex: number,
    options: { showIntro: boolean; keepRun: boolean; resetLevel?: boolean; remember?: boolean },
  ): void {
    this.stopDemo('loadLevel');
    this.cancelPointer();
    const safeLevel = clamp(Math.floor(levelIndex), 1, LEVEL_COUNT);
    const safeScene = clamp(Math.floor(sceneIndex), 1, SCENES_PER_LEVEL);
    const def = levelById(levelIdOf(safeLevel, safeScene));
    this.levelIndex = safeLevel;
    this.requestedLevel = safeLevel;
    this.level = def;
    this.loadingWait = 0;
    this.loadingTimedOut = false;
    preloadLevelArt(def);
    const wantsSafeInsets = def.code === '1-6' || /^1-(1[3-9]|2[0-4])$/.test(def.code);
    this.renderer.setLevelBounds(
      levelCameraBounds(def),
      wantsSafeInsets ? UI_TOP_INSET_16 : 0,
      wantsSafeInsets ? UI_BOTTOM_INSET_16 : 0,
    );
    if (options.remember !== false && this.progress.lastPlayed !== safeLevel) {
      this.progress.lastPlayed = safeLevel;
      saveProgress(this.progress);
    }
    this.candy.x = def.candy.x;
    this.candy.y = def.candy.y;
    this.candy.vx = def.initialVelocity?.x ?? 0;
    this.candy.vy = def.initialVelocity?.y ?? 0;
    this.candy.rot = 0;
    this.mouth.x = def.mouthMotion?.start?.x ?? def.mouth.x;
    this.mouth.y = def.mouthMotion?.start?.y ?? def.mouth.y;
    this.mouth.vx = 0;
    this.mouth.vy = 0;
    this.mouth.r = def.mouthMotion?.radius ?? 44;
    this.balloonArmed = false;
    this.inventoryHands = def.inventoryHands ?? DEFAULT_INVENTORY_HANDS;
    this.inventoryFreezes = def.inventoryFreezes ?? DEFAULT_INVENTORY_FREEZES;
    this.inventoryBalloons =
      def.inventoryBalloons ?? (def.spareBalloon === true ? 0 : DEFAULT_INVENTORY_BALLOONS);
    this.inventoryCandies = def.inventoryCandies ?? DEFAULT_INVENTORY_CANDIES;
    this.dropCandyCooldownUntil = 0;
    this.handArmed = false;
    this.handGrabbing = false;
    this.handHold = 0;
    if (this.handPointerId !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(this.handPointerId);
      } catch {
        // 忽略
      }
      this.handPointerId = null;
    }
    this.freezeLeft = 0;
    this.performedActions = new WeakSet<SolutionAction>();
    this.physicsTime = 0;
    this.firstCutAt = -1;
    this.awaitingFirstCut = def.holdUntilFirstCut === true;
    this.redRopeRetracted = [];
    this.redRopeCycled = [];
    this.redRopeAppeared = [];
    this.pendingRopeReleases = [];
    this.chainsActive = false;
    this.omReleaseTime = -1;
    this.omSettleTime = 0;
    this.omOnBowl = false;
    this.candyEaten = false;
    this.setupTutorial(safeLevel, def);

    const ropeStretch = def.ropeStretch ?? 1;
    this.ropes = def.ropes.map((rope, index) => {
      const dx = def.candy.x - rope.ax;
      const dy = def.candy.y - rope.ay;
      const l0 = Math.hypot(dx, dy) * (rope.slack ?? 1);
      return {
        ax: rope.ax,
        ay: rope.ay,
        l0,
        maxLen: l0 * MAX_STRETCH * ropeStretch,
        rigid: rope.rigid === true,
        inextensible: rope.inextensible === true,
        colorIndex: index,
        cut: false,
        cutX: 0,
        cutY: 0,
        cutCandyX: def.candy.x,
        cutCandyY: def.candy.y,
      };
    });
    this.stars = def.stars.map((star, index) => ({
      x: star.x,
      y: star.y,
      collected: false,
      phase: index * 1.7,
    }));
    this.clovers = (def.clovers ?? []).map((c, index) => ({
      x: c.x,
      y: c.y,
      collected: false,
      phase: index * 1.3,
    }));

    this.planks = (def.planks ?? []).map((p, index) => ({
      index,
      thickness: p.thickness ?? 28,
      color: p.color ?? 'wood',
      fixed: p.fixed === true,
      leftPeg: p.leftPeg ?? null,
      rightPeg: p.rightPeg ?? null,
      supportBalloons: p.supportBalloons ?? null,
      baseX1: p.x1,
      baseY1: p.y1,
      baseX2: p.x2,
      baseY2: p.y2,
      x1: p.x1,
      y1: p.y1,
      x2: p.x2,
      y2: p.y2,
      knockdown: p.knockdown ?? null,
      knocked: false,
      settled: false,
      knockBaseAngle: 0,
      leftCut: false,
      rightCut: false,
      rotating: false,
      pivotSide: 0,
      pivotX: 0,
      pivotY: 0,
      angle: 0,
      omega: 0,
      falling: false,
      fallVx: 0,
      fallVy: 0,
    }));

    this.deckStates = this.planks.map((p, index): DeckPlankState | null => {
      const deckDef = def.planks?.[index]?.balloonDeck;
      if (!deckDef) return null;
      return {
        left: deckDef.left,
        right: deckDef.right,
        mode: 'two',
        cx: (p.x1 + p.x2) / 2,
        cy: (p.y1 + p.y2) / 2,
        theta: Math.atan2(p.y2 - p.y1, p.x2 - p.x1),
        vx: 0,
        vy: 0,
        omega: 0,
        pivotX: 0,
        pivotY: 0,
        pivotAlong: 0,
        swingTime: 0,
        swingSide: null,
        fromCx: 0,
        fromCy: 0,
        fromTheta: 0,
        restCx: 0,
        restCy: 0,
        restTheta: 0,
        leanTime: 0,
      };
    });

    this.logs = (def.logs ?? []).map((lg, index) => {
      const rope = lg.rope ?? null;
      const ropeAx = rope?.ax ?? 0;
      const ropeAy = rope?.ay ?? 0;
      const ropeLen = rope ? (rope.len ?? Math.hypot(lg.x - ropeAx, lg.y - ropeAy)) : 0;
      return {
        index,
        r: lg.r,
        fixed: lg.fixed === true,
        buoyant: lg.buoyant === true,
        balloonable: lg.balloonable === true,
        collide: lg.collide !== false,
        ropeAx,
        ropeAy,
        ropeLen,
        candyRopeLen: lg.candyRope ?? 0,
        x: lg.x,
        y: lg.y,
        vx: 0,
        vy: 0,
        rot: 0,
      };
    });

    this.logChains = (def.logChains ?? []).map((ch) => {
      const r = ch.radius ?? 40;
      const pts = [ch.anchors[0], ...ch.logs, ch.anchors[1]];
      const linkLen: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        linkLen.push(
          ch.link !== undefined
            ? ch.link
            : Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y),
        );
      }
      return {
        ax: ch.anchors[0].x,
        ay: ch.anchors[0].y,
        bx: ch.anchors[1].x,
        by: ch.anchors[1].y,
        logs: ch.logs.map((p) => ({
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          rot: 0,
          r,
          x0: p.x,
          y0: p.y,
        })),
        linkLen,
        cutSegments: pts.slice(0, -1).map(() => false),
        active: false,
      };
    });

    this.balloons = (def.balloons ?? []).map((b, index) => {
      const attach: 'candy' | 'anchor' | 'log' =
        b.attach === 'anchor' ? 'anchor' : b.attach === 'log' ? 'log' : 'candy';
      const targetLog = attach === 'log' ? (b.targetLog ?? -1) : -1;
      let initialRope: number;
      if (b.rope !== undefined) {
        initialRope = b.rope;
      } else if (attach === 'anchor') {
        // 锚定气球绳长 = 初始位置到固定引脚的距离（最大长度圆约束）
        initialRope = Math.hypot(b.x - (b.anchor?.x ?? b.x), b.y - (b.anchor?.y ?? b.y));
      } else if (attach === 'log') {
        const lg = this.logs[targetLog];
        initialRope = lg ? Math.hypot(b.x - lg.x, b.y - lg.y) : 0;
      } else {
        initialRope = Math.hypot(def.candy.x - b.x, def.candy.y - b.y);
      }
      return {
        index,
        radius: b.radius ?? 40,
        attach,
        anchorX: b.anchor?.x ?? 0,
        anchorY: b.anchor?.y ?? 0,
        rope: initialRope,
        ...(b.lift !== undefined ? { lift: b.lift } : {}),
        baseX: b.x,
        baseY: b.y,
        x: b.x,
        y: b.y,
        vx: 0,
        vy: 0,
        alive: true,
        pop: 0,
        phase: index * 1.3,
        targetLog,
      };
    });
    this.balloonCooldowns = this.balloons.map(() => 0);
    if (def.swing14) {
      this.logs = def.swing14.logs.map((lg, index) => ({
        index,
        r: lg.r,
        fixed: false,
        buoyant: false,
        balloonable: false,
        collide: false,
        ropeAx: 0,
        ropeAy: 0,
        ropeLen: 0,
        candyRopeLen: 0,
        x: lg.x,
        y: lg.y,
        vx: 0,
        vy: 0,
        rot: 0,
      }));
      this.swing14 = {
        phase: 'idle',
        t: 0,
        fallT: 0,
        remain: -1,
        targetMouth: false,
        remStartX: 0,
        remStartY: 0,
        logs: def.swing14.logs.map((lg) => {
          const ang0 = Math.atan2(lg.x - def.swing14!.candyStart.x, lg.y - def.swing14!.candyStart.y);
          return {
            x0: lg.x,
            y0: lg.y,
            rx: lg.rest.x,
            ry: lg.rest.y,
            r: lg.r,
            t: 0,
            settled: false,
            cut: false,
            vx: 0,
            vy: 0,
            gone: false,
            ang0,
            ang: ang0,
            angVel: 0,
          };
        }),
      };
      this.balloons.forEach((b, index) => {
        const bd = def.balloons?.[index];
        if (!bd) return;
        b.x = bd.x;
        b.y = bd.y;
        b.vx = 0;
        b.vy = 0;
        b.alive = true;
        b.pop = 0;
      });
      this.candy.x = def.swing14.candyStart.x;
      this.candy.y = def.swing14.candyStart.y;
    } else {
      this.swing14 = null;
    }
    if (def.cradle15) {
      const cd = def.cradle15;
      this.cradle15 = {
        stage: 'idle',
        ropesCut: [false, false],
        pivotX: (cd.anchors[0].x + cd.anchors[1].x) / 2,
        pivotY: (cd.anchors[0].y + cd.anchors[1].y) / 2,
        delta: 0,
        swayAngle: 0,
        swayVel: 0,
        swingFrom: 0,
        swingTo: 0,
        swingT: 0,
        swingBaseX: cd.omStart.x,
        swingBaseY: cd.omStart.y,
        broken: false,
        omX: cd.omStart.x,
        omY: cd.omStart.y,
        cutRope: -1,
        releasePts: [],
        releaseT: 0,
        rideT: 0,
        debris: [],
      };
      this.mouth.x = cd.omStart.x;
      this.mouth.y = cd.omStart.y;
      this.candy.x = def.candy.x;
      this.candy.y = def.candy.y;
    } else {
      this.cradle15 = null;
    }
    if (def.hang16) {
      const hd = def.hang16;
      const c0 = hd.candyStart;
      const ropeLenOf = (p: { x: number; y: number }): number => Math.hypot(c0.x - p.x, c0.y - p.y);
      this.hang16 = {
        stage: 'idle',
        cut: [false, false, false],
        omX: hd.omStart.x,
        omY: hd.omStart.y,
        omT: 0,
        ropeLen: [ropeLenOf(hd.anchors[0]), ropeLenOf(hd.anchors[1]), ropeLenOf(hd.anchors[2])],
      };
      this.mouth.x = hd.omStart.x;
      this.mouth.y = hd.omStart.y;
      this.candy.x = hd.candyStart.x;
      this.candy.y = hd.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
    } else {
      this.hang16 = null;
    }
    if (def.blow17) {
      const bd = def.blow17;
      const startCandy = bd.candyStart;
      const mkBalloon = (p: Vec2): Blow17BalloonRuntime => ({
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        r: bd.balloonRadius,
        popped: false,
        lift: BLOW17_BALLOON_NET_UP,
      });
      const mkLog = (l: {
        readonly x: number;
        readonly y: number;
        readonly r: number;
      }): Blow17LogRuntime => ({
        x: l.x,
        y: l.y,
        vx: 0,
        vy: 0,
        rot: 0,
        r: l.r,
        attached: true,
        gone: false,
      });
      this.blow17 = {
        stage: 'idle',
        active: false,
        balloons: [mkBalloon(bd.balloons[0]), mkBalloon(bd.balloons[1])],
        candy: {
          x: startCandy.x,
          y: startCandy.y,
          vx: 0,
          vy: 0,
          rot: 0,
        },
        upper: mkLog(bd.upperLog),
        lower: mkLog(bd.lowerLog),
        ropeLen: {
          balloons: [
            Math.hypot(startCandy.x - bd.balloons[0].x, startCandy.y - bd.balloons[0].y),
            Math.hypot(startCandy.x - bd.balloons[1].x, startCandy.y - bd.balloons[1].y),
          ],
          candyUpper: Math.hypot(startCandy.x - bd.upperLog.x, startCandy.y - bd.upperLog.y),
          upperLower: Math.hypot(bd.upperLog.x - bd.lowerLog.x, bd.upperLog.y - bd.lowerLog.y),
        },
        omX: bd.omStart.x,
        omY: bd.omStart.y,
        t: 0,
        candyEaten: false,
      };
      this.mouth.x = bd.omStart.x;
      this.mouth.y = bd.omStart.y;
      this.candy.x = startCandy.x;
      this.candy.y = startCandy.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = 0;
    } else {
      this.blow17 = null;
    }
    if (def.relay18) {
      const rd = def.relay18;
      this.relay18 = {
        stage: 'idle',
        ropesCut: [false, false],
        logX: rd.log.x,
        logY: rd.log.y,
        logVx: 0,
        logVy: 0,
        logRot: 0,
        logGone: false,
        logCarriedBy: null,
        candyX: def.candy.x,
        candyY: def.candy.y,
        candyVx: 0,
        candyVy: 0,
        candyCarriedBy: null,
        candyRest: false,
        candyCatchCooldown: 0,
        omX: rd.omStart.x,
        omY: rd.omStart.y,
        omVx: 0,
        omVy: 0,
        omState: 'leaf',
        omCarriedBy: null,
        omCatchCooldown: 0,
        rotoAX: rd.rotoA.start.x,
        rotoAY: rd.rotoA.start.y,
        rotoADist: rd.rotoA.startDist,
        rotoADir: rd.rotoA.startDir,
        rotoBX: rd.rotoB.start.x,
        rotoBY: rd.rotoB.start.y,
        rotoBDist: rd.rotoB.startDist,
        rotoBDir: rd.rotoB.startDir,
        rotoACarrying: false,
        rotoBCarrying: false,
        t: 0,
        candyEaten: false,
        leaving: false,
        emptyBowlT: 0,
      };
      this.mouth.x = rd.omStart.x;
      this.mouth.y = rd.omStart.y;
      this.candy.x = def.candy.x;
      this.candy.y = def.candy.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = 0;
    } else {
      this.relay18 = null;
    }
    if (def.carry19) {
      const cd = def.carry19;
      const fr = cd.frame;
      const lf = fr.leftFoot;
      const rf = fr.rightFoot;
      const top = fr.top;
      const mkPiece = (
        kind: Carry19Piece['kind'],
        x: number,
        y: number,
        halfLen: number,
        radius: number,
        rot: number,
      ): Carry19Piece => ({
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        rot,
        angVel: 0,
        halfLen,
        radius,
        resting: true,
        gone: false,
      });
      const leftBeamLen = Math.hypot(top.x - lf.x, top.y - lf.y);
      const rightBeamLen = Math.hypot(top.x - rf.x, top.y - rf.y);
      const baseY = Math.max(lf.y, rf.y) - 12;
      const baseX1 = lf.x + fr.baseInset;
      const baseX2 = rf.x - fr.baseInset;
      const pieces: Carry19Piece[] = [
        mkPiece(
          'beam',
          (top.x + lf.x) / 2,
          (top.y + lf.y) / 2,
          leftBeamLen / 2,
          13,
          Math.atan2(lf.y - top.y, lf.x - top.x),
        ),
        mkPiece(
          'beam',
          (top.x + rf.x) / 2,
          (top.y + rf.y) / 2,
          rightBeamLen / 2,
          13,
          Math.atan2(rf.y - top.y, rf.x - top.x),
        ),
        mkPiece('roof', top.x, top.y, fr.roofHalfWidth, 14, 0),
        mkPiece('base', (baseX1 + baseX2) / 2, baseY, (baseX2 - baseX1) / 2, 11, 0),
      ];
      this.carry19 = {
        stage: 'idle',
        ropeCut: false,
        candyX: cd.candyStart.x,
        candyY: cd.candyStart.y,
        candyVx: 0,
        candyVy: 0,
        candyRot: 0,
        candyCarriedBy: null,
        candyResting: false,
        swayX: 0,
        swayY: 0,
        swayVx: 0,
        swayVy: 0,
        logX: cd.log.x,
        logY: cd.log.y,
        logVx: 0,
        logVy: 0,
        logRot: 0,
        logAngVel: 0,
        logCarriedBy: null,
        logResting: true,
        logGone: false,
        houseIntact: true,
        pieces,
        balloonX: cd.balloon.x,
        balloonY: cd.balloon.y,
        balloonVx: 0,
        balloonVy: 0,
        balloonFree: false,
        balloonReleased: false,
        balloonPopped: false,
        balloonGone: false,
        balloonWobbleT: 0,
        rotoX: cd.rotoStart.x,
        rotoY: cd.rotoStart.y,
        rotoVx: 0,
        rotoVy: 0,
        rotoTargetX: cd.rotoStart.x,
        rotoTargetY: cd.rotoStart.y,
        rotoPhase: 'idle',
        rotoDist: this.relay18TrackNearest(cd.track, cd.rotoStart.x, cd.rotoStart.y).dist,
        rotoDir: -1,
        rotoCarrying: null,
        rotoLogDone: false,
        carryDist: 0,
        carryPts: [],
        omX: cd.omStart.x,
        omY: cd.omStart.y,
        omCelebrate: false,
        t: 0,
        candyEaten: false,
      };
      this.mouth.x = def.mouth.x;
      this.mouth.y = def.mouth.y;
      this.candy.x = cd.candyStart.x;
      this.candy.y = cd.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = 0;
      this.candyEaten = false;
    } else {
      this.carry19 = null;
    }
    if (def.lift20) {
      const ld = def.lift20;
      this.lift20 = {
        stage: 'idle',
        ropeCut: false,
        blown: false,
        blowT: 0,
        candyX: ld.candyStart.x,
        candyY: ld.candyStart.y,
        riseT: 0,
        carryT: 0,
        balloonsAlive: [true, true, true],
        balloonPopT: [-1, -1, -1],
        balloonX: [ld.balloons[0].x, ld.balloons[1].x, ld.balloons[2].x],
        balloonY: [ld.balloons[0].y, ld.balloons[1].y, ld.balloons[2].y],
        candyVx: 0,
        candyVy: 0,
        balloonVx: [0, 0, 0],
        balloonVy: [0, 0, 0],
        blowerUntil: 0,
        omX: ld.omStart.x,
        omY: ld.omStart.y,
        omCelebrate: false,
        rotoX: ld.rotoStart.x,
        rotoY: ld.rotoStart.y,
        rotoPatrolDist: 0,
        rotoPatrolDir: 1,
        rotoDir: 1,
        rotoCarrying: false,
        rotoCarryT: 0,
        t: 0,
        candyEaten: false,
        leaving: false,
      };
      this.mouth.x = def.mouth.x;
      this.mouth.y = def.mouth.y;
      this.candy.x = ld.candyStart.x;
      this.candy.y = ld.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candyEaten = false;
    } else {
      this.lift20 = null;
    }
    if (def.net21) {
      const nd = def.net21;
      this.net21 = {
        stage: 'idle',
        balloonsAlive: [true, true, true, true],
        balloonX: [nd.balloons[0].x, nd.balloons[1].x, nd.balloons[2].x, nd.balloons[3].x],
        balloonY: [nd.balloons[0].y, nd.balloons[1].y, nd.balloons[2].y, nd.balloons[3].y],
        balloonVx: [0, 0, 0, 0],
        balloonVy: [0, 0, 0, 0],
        logsX: [nd.logs[0].x, nd.logs[1].x, nd.logs[2].x],
        logsY: [nd.logs[0].y, nd.logs[1].y, nd.logs[2].y],
        logsVx: [0, 0, 0],
        logsVy: [0, 0, 0],
        logsRot: [0, 0, 0],
        logsRotV: [0, 0, 0],
        logsR: [nd.logs[0].r, nd.logs[1].r, nd.logs[2].r],
        logsGone: [false, false, false],
        ropesCut: [false, false, false],
        logsFalling: [false, false, false],
        logsT: [0, 0, 0],
        candyDetached: false,
        candyX: nd.candyStart.x,
        candyY: nd.candyStart.y,
        candyVx: 0,
        candyVy: 0,
        carryT: 0,
        omX: nd.omStart.x,
        omY: nd.omStart.y,
        omCelebrate: false,
        t: 0,
        candyEaten: false,
        leaving: false,
      };
      this.mouth.x = nd.omStart.x;
      this.mouth.y = nd.omStart.y;
      this.candy.x = nd.candyStart.x;
      this.candy.y = nd.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candyEaten = false;
    } else {
      this.net21 = null;
    }
    if (def.relay22) {
      const rd = def.relay22;
      const lenA = this.relay18PathLength(rd.topTrack);
      const pa = this.relay18PointAt(rd.topTrack, lenA);
      const pb = this.relay18PointAt(rd.midTrack, 0);
      const candyX = pa.x + rd.candyOffset.x;
      const candyY = pa.y + rd.candyOffset.y;
      const logX = pb.x + rd.logOffset.x;
      const logY = pb.y + rd.logOffset.y;
      this.relay22 = {
        stage: 'idle',
        ropesCut: [false, false],
        rotoAS: lenA,
        rotoADir: -1,
        rotoAX: pa.x,
        rotoAY: pa.y,
        rotoBS: 0,
        rotoBDir: 1,
        rotoBX: pb.x,
        rotoBY: pb.y,
        candyX,
        candyY,
        candyVx: 0,
        candyVy: 0,
        candyRot: 0,
        candyAngVel: 0,
        candyCarrier: 'A',
        logX,
        logY,
        logVx: 0,
        logVy: 0,
        logRot: 0,
        logAngVel: 0,
        logCarrier: 'B',
        logGone: false,
        logResting: false,
        carryVisitedLeft: false,
        omX: def.mouth.x,
        omY: def.mouth.y,
        t: 0,
        catchCooldown: 0,
        candyEaten: false,
        leaving: false,
        omCelebrate: false,
      };
      this.mouth.x = def.mouth.x;
      this.mouth.y = def.mouth.y;
      this.candy.x = candyX;
      this.candy.y = candyY;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candyEaten = false;
    } else {
      this.relay22 = null;
    }
    if (def.cradle23) {
      const cd = def.cradle23;
      this.cradle23 = {
        stage: 'idle',
        ropesCut: [false, false],
        candyX: cd.candyStart.x,
        candyY: cd.candyStart.y,
        candyVx: 0,
        candyVy: 0,
        candyRot: 0,
        plankAngle: 0,
        plankOmega: 0,
        plankTilt: 0,
        omX: cd.omStart.x,
        omY: cd.omStart.y,
        t: 0,
        blowLT: 0,
        blowRT: 0,
        blowerCoolUntil: [0, 0],
        candyEaten: false,
        leaving: false,
        omCelebrate: false,
      };
      this.mouth.x = def.mouth.x;
      this.mouth.y = def.mouth.y;
      this.candy.x = cd.candyStart.x;
      this.candy.y = cd.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = 0;
      this.candyEaten = false;
    } else {
      this.cradle23 = null;
    }
    if (def.claw24) {
      const kd = def.claw24;
      this.claw24 = {
        stage: 'idle',
        ropeCut: false,
        blown: false,
        candyX: kd.candyStart.x,
        candyY: kd.candyStart.y,
        candyVx: 0,
        candyVy: 0,
        candyRot: 0,
        carried: true,
        logX: kd.logStart.x,
        logY: kd.logStart.y,
        logVx: 0,
        logVy: 0,
        logRot: 0,
        logUnlocked: false,
        rotoX: kd.rotoStart.x,
        rotoY: kd.rotoStart.y,
        rotoDir: 1,
        rotoTargetX: kd.rotoStart.x,
        rotoMoving: false,
        rotoCarrying: true,
        rotoAutoReturn: false,
        omX: kd.omStart.x,
        omY: kd.omStart.y,
        t: 0,
        blowT: 0,
        candyEaten: false,
        leaving: false,
        omCelebrate: false,
      };
      this.mouth.x = def.mouth.x;
      this.mouth.y = def.mouth.y;
      this.candy.x = kd.candyStart.x;
      this.candy.y = kd.candyStart.y;
      this.candy.vx = 0;
      this.candy.vy = 0;
      this.candy.rot = 0;
      this.candyEaten = false;
    } else {
      this.claw24 = null;
    }
    if (def.initialVelocity) {
      for (const b of this.balloons) {
        if (b.attach === 'anchor') continue;
        b.vx = def.initialVelocity.x;
        b.vy = def.initialVelocity.y;
      }
    }

    this.covers = (def.covers ?? []).map((cv, index) => ({
      index,
      board: cv.board,
      log: cv.log,
      balloon: { x: cv.balloon.x, y: cv.balloon.y, radius: cv.balloon.radius ?? 40 },
      rope: cv.rope,
      touchRadius: cv.touchRadius ?? 78,
      active: true,
      falling: false,
      fallT: 0,
      pop: 0,
      phase: index * 1.7,
      boardDx: 0,
      boardDy: 0,
      boardRot: 0,
      logDx: 0,
      logDy: 0,
      logRot: 0,
      knocked: false,
      liftT: 0,
      logVx: 0,
      logVy: 0,
      logSpin: 0,
      logGone: false,
      balloonHomeX: cv.balloon.x,
      balloonHomeY: cv.balloon.y,
      boardLeftX: cv.board.x1,
      boardLeftY: cv.board.y1,
      boardRightX: cv.board.x2,
      boardRightY: cv.board.y1,
    }));

    this.blowers = (def.blowers ?? []).map((b) => {
      const dx = b.dirX ?? 1;
      const dy = b.dirY ?? 0;
      const len = Math.hypot(dx, dy) || 1;
      return {
        x: b.x,
        y: b.y,
        dirX: dx / len,
        dirY: dy / len,
        radius: b.radius ?? 56,
        blowing: false,
        reach: b.reach ?? 620,
        halfWidth: b.halfWidth ?? 150,
        force: b.force ?? 3000,
        duration: b.duration ?? 0.5,
        blowUntil: -1,
        cooldownUntil: -1,
        tapped: false,
      };
    });

    const rd = def.roto ?? null;
    if (rd) {
      const rdMode = rd.mode ?? 'omNom';
      const candyMode = rdMode === 'candy';
      const carryFromStart = rd.carryFromStart === true && !candyMode;
      const rdOmNomDx = candyMode ? (rd.candyDx ?? 0) : (rd.omNomDx ?? 0);
      const rdOmNomDy = candyMode ? (rd.candyDy ?? 0) : (rd.omNomDy ?? 0);
      const rdOmStartX = rd.omStart?.x ?? rd.startX;
      const rdOmStartY = rd.omStart?.y ?? rd.trackY + rd.bodyOffsetY;
      const rdCandyX = rd.candy?.x ?? def.mouth.x;
      const rdCandyY = rd.candy?.y ?? def.mouth.y;
      const rdCarrierPath = rd.carrierPath ? rd.carrierPath.map((p) => ({ x: p.x, y: p.y })) : [];
      const rdCarrierStart = rdMode === 'carrier' ? rdCarrierPath[0] : undefined;
      this.roto = {
        mode: rdMode,
        carryFromStart,
        x: rdCarrierStart?.x ?? rd.startX,
        y: rdCarrierStart?.y ?? rd.trackY + rd.bodyOffsetY,
        dir: rd.startDir,
        speed: rd.speed,
        trackX1: rd.trackX1,
        trackX2: rd.trackX2,
        trackY: rd.trackY,
        bodyOffsetY: rd.bodyOffsetY,
        omNomDx: rdOmNomDx,
        omNomDy: rdOmNomDy,
        carrying: candyMode || carryFromStart,
        leaving: false,
        omFalling: false,
        released: false,
        candyDx: rd.candyDx ?? 0,
        candyDy: rd.candyDy ?? 0,
        trackDotGap: rd.trackDotGap ?? 32,
        state: candyMode || carryFromStart ? 'fly' : 'wait',
        waitT: 0,
        waitSec: rd.waitSec ?? 2.4,
        leapT: 0,
        leapSec: rd.leapSec ?? 0.7,
        omStartX: rdOmStartX,
        omStartY: rdOmStartY,
        omX: candyMode
          ? rd.startX + (rd.candyDx ?? 0)
          : carryFromStart
            ? rd.startX + rdOmNomDx
            : rdOmStartX,
        omY: candyMode
          ? rd.trackY + rd.bodyOffsetY + (rd.candyDy ?? 0)
          : carryFromStart
            ? rd.trackY + rd.bodyOffsetY + rdOmNomDy
            : rdOmStartY,
        omVx: 0,
        omVy: 0,
        propeller: 0,
        dropRadius: rd.dropRadius ?? 48,
        candyX: rdCandyX,
        candyY: rdCandyY,
        carrierPath: rdCarrierPath,
        carrierGrabX: rd.carrierGrab?.x ?? rd.startX,
        carrierGrabY: rd.carrierGrab?.y ?? rd.trackY + rd.bodyOffsetY,
        carrierEndX: rd.carrierEnd?.x ?? rd.startX,
        carrierEndY: rd.carrierEnd?.y ?? rd.trackY + rd.bodyOffsetY,
        carrierEndCtrlX: rd.carrierEndCtrl?.x ?? rd.startX,
        carrierEndCtrlY: rd.carrierEndCtrl?.y ?? rd.trackY + rd.bodyOffsetY,
        carrierFlySec: rd.carrierFlySec ?? 0.9,
        carrierReturnSec: rd.carrierReturnSec ?? 0.8,
        carrierT: 0,
        toFlying: false,
        logX: rd.carrierGrab?.x ?? rd.startX,
        logY: rd.carrierGrab?.y ?? rd.trackY + rd.bodyOffsetY,
        logR: rd.carrierLogRadius ?? 44,
        logRot: 0,
        logHeld: false,
        logCarryDy: rd.carrierLogCarryDy ?? 50,
        logCarryDx: rd.carrierLogCarryDx ?? 0,
        logVx: 0,
        logVy: 0,
        carrierPauseT: 0,
        carrierCandyRopeCut: false,
        carrierLogCut: false,
        carrierLogFalling: false,
        carrierLogVy: 0,
        carrierLogGone: false,
        carrierCandyOnLog: false,
        carrierCandyDropped: false,
        carrierCandyRollOffT: 0,
      };
      if (candyMode) {
        // 1-11：开局糖果即被 Roto 抓在正下方，随 Roto 沿轨道移动
        this.candy.x = this.roto.x + this.roto.candyDx;
        this.candy.y = this.roto.y + this.roto.candyDy;
        this.candy.vx = this.roto.dir * this.roto.speed;
        this.candy.vy = 0;
      }
    } else {
      this.roto = null;
    }

    const segs: LeafSegment[] = [];
    const balloonSegs: LeafSegment[] = [];
    for (const leaf of def.leaves ?? []) {
      const candyCollide = leaf.collide !== false;
      const balloonCollide = candyCollide || leaf.balloonCollide === true;
      if (!candyCollide && !balloonCollide) continue;
      const pts = leaf.points;
      if (pts.length < 2) continue;
      const th = leaf.thickness ?? 26;
      const kind = leaf.kind ?? 'leaf';
      const side = leaf.side ?? 1;
      const r = th / 2;
      const profile =
        kind !== 'wall' && leaf.thicknessProfile && leaf.thicknessProfile.length === pts.length
          ? leaf.thicknessProfile
          : null;
      const bottomPts =
        kind !== 'wall' && leaf.bottomPoints && leaf.bottomPoints.length >= 2 ? leaf.bottomPoints : null;
      if (bottomPts) {
        // 自定义底缘叶形（1-8 月牙叶）：顶缘/底缘折线各建小半径胶囊，匹配视觉轮廓
        const edgeR = 1;
        const pushSeg = (ax: number, ay: number, bx: number, by: number): void => {
          const seg: LeafSegment = { ax, ay, bx, by, r: edgeR };
          if (candyCollide) segs.push(seg);
          if (balloonCollide) balloonSegs.push(seg);
        };
        for (let i = 0; i < pts.length - 1; i++) {
          pushSeg(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        }
        for (let i = 0; i < bottomPts.length - 1; i++) {
          pushSeg(bottomPts[i].x, bottomPts[i].y, bottomPts[i + 1].x, bottomPts[i + 1].y);
        }
        continue;
      }
      if (profile) {
        // 变厚度月牙叶（1-5）：碰撞沿顶缘/底缘折线的小半径胶囊，匹配视觉轮廓且斜边不外鼓
        const edgeR = 1;
        const botPts = pts.map((p, i) => ({ x: p.x, y: p.y + Math.max(2, profile[i]) }));
        const pushSeg = (ax: number, ay: number, bx: number, by: number): void => {
          const seg: LeafSegment = { ax, ay, bx, by, r: edgeR };
          if (candyCollide) segs.push(seg);
          if (balloonCollide) balloonSegs.push(seg);
        };
        for (let i = 0; i < pts.length - 1; i++) {
          pushSeg(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
          pushSeg(botPts[i].x, botPts[i].y, botPts[i + 1].x, botPts[i + 1].y);
        }
        for (const idx of [0, pts.length - 1]) {
          pushSeg(pts[idx].x, pts[idx].y, botPts[idx].x, botPts[idx].y);
        }
        continue;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        let ax = pts[i].x;
        let ay = pts[i].y;
        let bx = pts[i + 1].x;
        let by = pts[i + 1].y;
        if (kind === 'wall') {
          if (!leaf.centerline) {
            ax += side * r;
            bx += side * r;
          }
        } else {
          ay += r;
          by += r;
        }
        const seg: LeafSegment = { ax, ay, bx, by, r, ...(leaf.restitution !== undefined ? { restitution: leaf.restitution } : {}) };
        if (candyCollide) segs.push(seg);
        if (balloonCollide) balloonSegs.push(seg);
      }
    }
    this.leafSegsBase = segs;
    this.balloonLeafSegsBase = balloonSegs;
    this.redRopeSegs = (def.redRopes ?? []).map((rr) => {
      const f = clamp(rr.collideUntil ?? 1, 0, 1);
      return {
        ax: rr.ax,
        ay: rr.ay,
        bx: rr.ax + (rr.bx - rr.ax) * f,
        by: rr.ay + (rr.by - rr.ay) * f,
        r: rr.radius ?? 7,
        friction: rr.friction ?? 0.04,
        restitution: 0.05,
        ...(rr.oneWayTop ? { oneWayTop: true } : {}),
      };
    });
    this.activeRedRopes = (def.redRopes ?? []).map(() => false);
    this.updateRedRopeActivity();
    this.rebuildSegLists();
    this.discs = def.discs ?? [];

    this.movers = (def.movers ?? []).map((mv, index) => ({
      index,
      x: mv.x,
      r: mv.radius ?? 55,
      fromY: mv.fromY,
      toY: mv.toY,
      startAt: mv.startAt,
      duration: mv.duration,
      y: mv.fromY,
    }));
    this.updateMovers();

    this.patrols = (def.patrols ?? []).map((pt) => ({
      path: pt.path,
      speed: pt.speed,
      radius: pt.radius ?? 26,
      x: pt.path[0]?.x ?? 0,
      y: pt.path[0]?.y ?? 0,
      dirX: 1,
      dirY: 0,
    }));
    this.updatePatrols();

    this.extraCandies = (def.extraCandies ?? []).map((p) => ({
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      rot: 0,
    }));

    this.spareAvailable = def.spareBalloon === true;
    this.spareUsed = false;
    this.hintLeft = 0;
    this.hintStepIndex = 0;
    this.hintWaitActive = false;

    this.remnants.length = 0;
    this.trail.length = 0;
    for (const particle of this.particles) particle.active = false;
    for (const float of this.floats) float.active = false;

    this.sceneCollected = 0;
    if (!options.keepRun) {
      this.score = 0;
      this.attempts = MAX_ATTEMPTS;
      this.scoredStars.clear();
      this.scoredClears.clear();
    } else if (options.resetLevel) {
      this.attempts = MAX_ATTEMPTS;
    }
    this.levelStatus = 'playing';
    this.shake = 0;
    this.flash = 0;
    this.flashKind = 'none';
    this.mouthEat = 0;
    this.winTimer = 0;
    this.failTimer = 0;
    this.introTimer = 0;
    this.accumulator = 0;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    if (options.showIntro) {
      this.phase = 'intro';
      this.introTimer = INTRO_TIME;
      this.banner = {
        kind: 'intro',
        title: def.name,
        sub: def.hint,
        stars: 0,
        age: 0,
        duration: INTRO_TIME,
      };
    } else {
      this.phase = 'playing';
      this.banner = null;
    }
    this.updateHud(true);
    this.updatePropsUi();
  }

  private afterWin(): void {
    if (this.phase !== 'winOverlay') return;
    if (this.levelIndex >= LEVEL_COUNT) {
      this.finishRun();
      return;
    }
    this.loadLevel(this.levelIndex + 1, 1, {
      showIntro: true,
      keepRun: true,
      resetLevel: true,
    });
    this.syncView();
    this.renderer.draw(this.view);
  }

  private afterFail(): void {
    if (this.phase !== 'failOverlay') return;
    if (this.attempts <= 0) {
      this.finishRun();
      return;
    }
    this.loadLevel(this.levelIndex, 1, { showIntro: false, keepRun: true });
    this.syncView();
    this.renderer.draw(this.view);
  }

  private finishRun(): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.banner = null;
    this.cancelPointer();
    this.updatePropsUi();
    this.ctx.end();
  }

  private win(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'winOverlay';
    this.levelStatus = 'won';
    this.sadTimer = 0;
    this.winTimer = WIN_TIME;
    const sceneId = this.level.id;
    let gainedClear = false;
    if (!this.scoredClears.has(sceneId)) {
      this.scoredClears.add(sceneId);
      this.score += 200;
      this.ctx.setScore(this.score);
      gainedClear = true;
    }
    this.mouthEat = 1;
    this.flash = 1;
    this.flashKind = 'win';
    this.shake = 0.25;
    this.balloonArmed = false;
    const mx = this.mouth.x;
    const my = this.mouth.y;
    this.spawnWinBurst(mx, my);
    if (gainedClear) this.spawnFloatText('+200', mx, my - 72);
    this.sfx.play('win');

    const key = String(this.levelIndex);
    const prevRaw = this.progress.stars[key];
    const prev = typeof prevRaw === 'number' && Number.isFinite(prevRaw) ? prevRaw : 0;
    this.progress.stars[key] = clamp(Math.max(prev, this.sceneCollected), 0, STARS_PER_LEVEL);
    this.progress.unlocked = Math.min(
      LEVEL_COUNT,
      Math.max(this.progress.unlocked, this.levelIndex + 1),
    );
    saveProgress(this.progress);
    this.masterLevelTutorials();

    const rewardText = gainedClear ? '+200 分 · ' : '';
    const lastLevel = this.levelIndex >= LEVEL_COUNT;
    this.banner = {
      kind: 'win',
      title: '关卡通过！',
      sub: `${this.sceneCollected} / ${STARS_PER_LEVEL} 糖星 · ${rewardText}${
        lastLevel ? '点按查看结算' : '点按继续下一关'
      }`,
      stars: this.sceneCollected,
      age: 0,
      duration: WIN_TIME,
    };
    this.cancelPointer();
    this.updateHud();
    this.updatePropsUi();
  }

  private collectorPos(): { x: number; y: number } {
    const roto = this.roto;
    if (roto && roto.omFalling) return { x: roto.omX, y: roto.omY };
    return { x: this.candy.x, y: this.candy.y };
  }

  private fail(reason: FailReason): void {
    if (this.phase !== 'playing') return;
    this.phase = 'failOverlay';
    this.levelStatus = 'failed';
    this.sadTimer = 1.4;
    this.balloonArmed = false;
    this.attempts = Math.max(0, this.attempts - 1);
    this.failTimer = this.attempts <= 0 ? EMPTY_TIME : FAIL_TIME;
    this.shake = 1;
    this.flash = 1;
    this.flashKind = 'fail';
    const pos = this.collectorPos();
    this.spawnFailBurst(pos.x, pos.y);
    this.sfx.play('fail');

    const title =
      this.attempts <= 0 ? '糖罐空啦…' : reason === 'out' ? '糖果飞走了…' : '糖掉了…';
    const sub = this.attempts <= 0 ? '本局结束' : `点按重试 · 剩余尝试糖 ×${this.attempts}`;
    this.banner = {
      kind: 'fail',
      title,
      sub,
      stars: 0,
      age: 0,
      duration: this.failTimer,
    };
    this.cancelPointer();
    this.updateHud();
    this.updatePropsUi();
  }

  // ---------- 物理 ----------

  /** 记录首次切绳 / 首次解除 hold 的时刻（只记第一次） */
  private noteFirstCut(): void {
    if (this.firstCutAt < 0) this.firstCutAt = this.physicsTime;
    this.awaitingFirstCut = false;
  }

  /** 糖果是否已落在该红绳上并滑到指定端附近（贴绳 + 靠近端点） */
  private candyReachedRedRopeEnd(rr: RedRopeDef, end: 'a' | 'b'): boolean {
    const tol = rr.retractTolerance ?? 90;
    const ex = end === 'a' ? rr.ax : rr.bx;
    const ey = end === 'a' ? rr.ay : rr.by;
    const dx = rr.bx - rr.ax;
    const dy = rr.by - rr.ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-9) {
      t = clamp(((this.candy.x - rr.ax) * dx + (this.candy.y - rr.ay) * dy) / lenSq, 0, 1);
    }
    const qx = rr.ax + dx * t;
    const qy = rr.ay + dy * t;
    const segDist = Math.hypot(this.candy.x - qx, this.candy.y - qy);
    const endDist = Math.hypot(this.candy.x - ex, this.candy.y - ey);
    const nearRope = CANDY_RADIUS + (rr.radius ?? 7) + 16;
    return segDist <= nearRope && endDist <= tol;
  }

  /** 按 physicsTime（或首次切绳相对时间）、事件触发与糖果/团仔位置更新红绳活跃状态 */
  private updateRedRopeActivity(): void {
    const defs = this.level.redRopes ?? [];
    if (this.activeRedRopes.length !== defs.length) {
      this.activeRedRopes = defs.map(() => false);
      this.redRopeRetracted = defs.map(() => false);
      this.redRopeCycled = defs.map(() => false);
      this.redRopeAppeared = defs.map(() => false);
      this.rebuildSegLists();
    }
    if (this.redRopeRetracted.length !== defs.length) {
      const prev = this.redRopeRetracted;
      this.redRopeRetracted = defs.map((_, i) => prev[i] === true);
    }
    if (this.redRopeAppeared.length !== defs.length) {
      const prev = this.redRopeAppeared;
      this.redRopeAppeared = defs.map((_, i) => prev[i] === true);
    }
    if (this.redRopeCycled.length !== defs.length) {
      const prev = this.redRopeCycled;
      this.redRopeCycled = defs.map((_, i) => prev[i] === true);
    }
    const on: boolean[] = defs.map((rr, i) => {
      const from = rr.activeFrom ?? 0;
      const until = rr.activeUntil ?? Infinity;
      let active: boolean;
      if (rr.relativeToFirstCut) {
        if (this.firstCutAt < 0) active = false;
        else {
          const t = this.physicsTime - this.firstCutAt;
          active = t >= from && t < until;
        }
      } else {
        active = this.physicsTime >= from && this.physicsTime < until;
      }
      const hasAppearEvent = rr.appearWhenRopesCut !== undefined || rr.appearWhenCandyAboveY !== undefined;
      if (hasAppearEvent) {
        if (this.firstCutAt < 0) {
          active = false;
        } else {
          if (!this.redRopeAppeared[i]) {
            const ropesOk =
              !rr.appearWhenRopesCut || rr.appearWhenRopesCut.every((ri) => this.ropes[ri]?.cut === true);
            const heightOk =
              rr.appearWhenCandyAboveY === undefined || this.candy.y <= rr.appearWhenCandyAboveY;
            if (ropesOk && heightOk) this.redRopeAppeared[i] = true;
          }
          if (!this.redRopeAppeared[i]) active = false;
        }
      }
      return active;
    });
    for (let i = 0; i < defs.length; i++) {
      const rr = defs[i];
      if (this.redRopeRetracted[i]) {
        const reap = rr.reappearWhenRopesCut;
        if (reap && !this.redRopeCycled[i] && this.firstCutAt >= 0 && reap.every((ri) => this.ropes[ri]?.cut === true)) {
          this.redRopeRetracted[i] = false;
          this.redRopeCycled[i] = true;
          on[i] = true;
        } else {
          on[i] = false;
          continue;
        }
      }
      if (rr.retractWhenMouthOnRedRope !== undefined && on[i] && !this.redRopeCycled[i]) {
        const target = rr.retractWhenMouthOnRedRope;
        const seg = this.redRopeSegs[target];
        if (target >= 0 && target < defs.length && target !== i && on[target] && seg) {
          const dx = seg.bx - seg.ax;
          const dy = seg.by - seg.ay;
          const lenSq = dx * dx + dy * dy;
          let t = 0;
          if (lenSq > 1e-9) {
            t = clamp(((this.mouth.x - seg.ax) * dx + (this.mouth.y - seg.ay) * dy) / lenSq, 0, 1);
          }
          const qx = seg.ax + dx * t;
          const qy = seg.ay + dy * t;
          const tol = rr.retractMouthTolerance ?? 18;
          if (Math.hypot(this.mouth.x - qx, this.mouth.y - qy) <= this.mouth.r + seg.r + tol) {
            this.redRopeRetracted[i] = true;
            on[i] = false;
            continue;
          }
        }
      }
      if (rr.retractWhenMouthXAtMost !== undefined && on[i] && !this.redRopeCycled[i]) {
        const selfSeg = this.redRopeSegs[i];
        if (selfSeg && this.mouth.x <= rr.retractWhenMouthXAtMost) {
          const dx = selfSeg.bx - selfSeg.ax;
          const dy = selfSeg.by - selfSeg.ay;
          const lenSq = dx * dx + dy * dy;
          let t = 0;
          if (lenSq > 1e-9) t = clamp(((this.mouth.x - selfSeg.ax) * dx + (this.mouth.y - selfSeg.ay) * dy) / lenSq, 0, 1);
          const qx = selfSeg.ax + dx * t;
          const qy = selfSeg.ay + dy * t;
          const tol = rr.retractMouthTolerance ?? 18;
          if (Math.hypot(this.mouth.x - qx, this.mouth.y - qy) <= this.mouth.r + selfSeg.r + tol) {
            this.redRopeRetracted[i] = true;
            on[i] = false;
          }
        }
      }
      if (rr.retractAtCandyEnd && on[i] && this.firstCutAt >= 0) {
        const req = rr.retractRequiresActive;
        if (req === undefined || on[req]) {
          if (this.candyReachedRedRopeEnd(rr, rr.retractAtCandyEnd)) {
            this.redRopeRetracted[i] = true;
            on[i] = false;
          }
        }
      }
      const hasCandyRetract =
        rr.retractWhenStarCollected !== undefined || rr.retractWhenCandyXAtMost !== undefined;
      if (hasCandyRetract && on[i] && this.firstCutAt >= 0) {
        let ok = true;
        const reqMouth = rr.retractRequiresMouthOnRedRope;
        if (reqMouth !== undefined) {
          const ms = this.redRopeSegs[reqMouth];
          if (!ms) ok = false;
          else {
            const dx = ms.bx - ms.ax;
            const dy = ms.by - ms.ay;
            const lenSq = dx * dx + dy * dy;
            let t = 0;
            if (lenSq > 1e-9) t = clamp(((this.mouth.x - ms.ax) * dx + (this.mouth.y - ms.ay) * dy) / lenSq, 0, 1);
            const qx = ms.ax + dx * t;
            const qy = ms.ay + dy * t;
            const tol = rr.retractMouthTolerance ?? 18;
            if (Math.hypot(this.mouth.x - qx, this.mouth.y - qy) > this.mouth.r + ms.r + tol) ok = false;
          }
        }
        if (rr.retractWhenStarCollected !== undefined && this.stars[rr.retractWhenStarCollected]?.collected !== true) ok = false;
        if (rr.retractWhenCandyXAtMost !== undefined && this.candy.x > rr.retractWhenCandyXAtMost) ok = false;
        if (ok) {
          this.redRopeRetracted[i] = true;
          on[i] = false;
        }
      }
    }
    let changed = false;
    for (let i = 0; i < defs.length; i++) {
      if (this.activeRedRopes[i] !== on[i]) {
        this.activeRedRopes[i] = on[i];
        changed = true;
      }
    }
    if (changed) this.rebuildSegLists();
  }

  private rebuildSegLists(): void {
    const activeSegs: LeafSegment[] = [];
    for (let i = 0; i < this.redRopeSegs.length; i++) {
      if (this.activeRedRopes[i]) activeSegs.push(this.redRopeSegs[i]);
    }
    this.leafSegs = [...this.leafSegsBase, ...activeSegs];
    this.balloonLeafSegs = [...this.balloonLeafSegsBase, ...activeSegs];
  }

  private updateMovers(): void {
    for (const mv of this.movers) {
      const t =
        mv.duration <= 1e-6 ? 1 : clamp((this.physicsTime - mv.startAt) / mv.duration, 0, 1);
      const s = t * t * (3 - 2 * t);
      mv.y = mv.fromY + (mv.toY - mv.fromY) * s;
    }
  }

  private updatePatrols(): void {
    for (const p of this.patrols) {
      const pts = p.path;
      if (pts.length < 2) {
        p.x = pts[0]?.x ?? 0;
        p.y = pts[0]?.y ?? 0;
        continue;
      }
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      }
      if (total < 1e-6) {
        p.x = pts[0].x;
        p.y = pts[0].y;
        continue;
      }
      let dist = ((this.physicsTime * p.speed) % total + total) % total;
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const segLen = Math.hypot(dx, dy);
        if (dist <= segLen || i === pts.length - 2) {
          const t = segLen > 1e-6 ? clamp(dist / segLen, 0, 1) : 0;
          p.x = pts[i].x + dx * t;
          p.y = pts[i].y + dy * t;
          const len = segLen || 1;
          p.dirX = dx / len;
          p.dirY = dy / len;
          break;
        }
        dist -= segLen;
      }
    }
  }

  private stepPhysics(h: number): void {
    // 1-15：悬吊木椅 + 两绳可切 + U 形叶滑道专用状态机（独立分支，不影响其他关卡）
    if (this.level.code === '1-15' && this.cradle15) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateCradle15(h);
      return;
    }
    // 1-16：三锚点三吊绳 + 长叶平台 + 左下吹风送团仔专用状态机（独立分支，不影响其他关卡）
    if (this.level.code === '1-16' && this.hang16) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateHang16(h);
      return;
    }
    if (this.level.code === '1-17' && this.blow17) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateBlow17(h);
      return;
    }
    if (this.level.code === '1-18' && this.relay18) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateRelay18(h);
      return;
    }
    if (this.level.code === '1-19' && this.carry19) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateCarry19(h);
      return;
    }
    if (this.level.code === '1-20' && this.lift20) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateLift20(h);
      return;
    }
    if (this.level.code === '1-21' && this.net21) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateNet21(h);
      return;
    }
    if (this.level.code === '1-22' && this.relay22) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateRelay22(h);
      return;
    }
    if (this.level.code === '1-23' && this.cradle23) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateCradle23(h);
      return;
    }
    if (this.level.code === '1-24' && this.claw24) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateClaw24(h);
      return;
    }
    if (this.awaitingFirstCut) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      if (this.level.mouthMotion?.movesDuringHold) {
        this.updateMouth(h);
        if (this.level.mouthMotion.collectStars) this.collectStars(this.mouth.x, this.mouth.y, this.mouth.r + 20);
      }
      this.updateMovers();
      this.updatePatrols();
      return;
    }
    // 1-14：双气球+糖果+双圆木盘专用悬挂摆动（独立分支，不影响其他关卡）
    if (this.level.code === '1-14' && this.swing14) {
      this.physicsTime += h;
      this.updateRedRopeActivity();
      this.updateMovers();
      this.updatePatrols();
      this.updateSwing14(h);
      return;
    }
    const c = this.candy;
    this.physicsTime += h;
    this.updateRedRopeActivity();
    this.updateMovers();
    this.updatePatrols();
    this.updateMouth(h);
    if (this.pendingRopeReleases.length > 0) {
      const due = this.pendingRopeReleases.filter((r) => r.due <= this.physicsTime);
      if (due.length > 0) {
        this.pendingRopeReleases = this.pendingRopeReleases.filter((r) => r.due > this.physicsTime);
        for (const r of due) {
          const rope = this.ropes[r.index];
          if (rope && !rope.cut) this.cutRope(rope, r.cutX, r.cutY);
        }
      }
    }
    for (let i = 0; i < this.balloonCooldowns.length; i++) {
      if (this.balloonCooldowns[i] > 0) {
        this.balloonCooldowns[i] = Math.max(0, this.balloonCooldowns[i] - h);
      }
    }
    this.updatePlanks(h);
    this.updateCovers(h);
    if (this.roto) this.updateRoto(h);

    // 1-13 carrier：糖果绳未划断前糖果静止悬吊在初始位（不参与重力/碰撞）；
    // 割断后走下方正常物理（重力/叶片碰撞/收星/嘴判定），不再吸附圆木盘
    if (this.roto && this.roto.mode === 'carrier') {
      const roto = this.roto;
      if (!roto.carrierCandyRopeCut) {
        c.x = roto.candyX;
        c.y = roto.candyY;
        c.vx = 0;
        c.vy = 0;
        return;
      }
    }

    // 1-12：Roto 携带团仔巡逻 + 动态圆木链 + 团仔下落/吃糖/失败（独立分支，不影响 1-10/1-11）
    if (this.roto && this.roto.carryFromStart) {
      this.updateLogChains(h);
      this.updateExtraCandies(h);
      this.checkStarsAndOutcome();
      return;
    }

    // 1-11 糖果模式：Roto 携带期间糖果为运动学同步，跳过重力/绳/积分/碰撞/嘴与失败判定，仅顺路收星
    if (this.roto && this.roto.mode === 'candy' && this.roto.carrying) {
      c.x = this.roto.x + this.roto.candyDx;
      c.y = this.roto.y + this.roto.candyDy;
      c.vx = this.roto.dir * this.roto.speed;
      c.vy = 0;
      this.roto.omX = c.x;
      this.roto.omY = c.y;
      this.collectStars(c.x, c.y);
      this.collectClovers(c.x, c.y);
      return;
    }

    // 1. 糖果受力：重力 + 绳弹簧
    let ax = 0;
    let ay = GRAVITY;
    const stiff = this.level.ropeStiffness ?? 1;
    for (const rope of this.ropes) {
      if (rope.cut || rope.rigid) continue;
      const dx = c.x - rope.ax;
      const dy = c.y - rope.ay;
      const dist = Math.hypot(dx, dy);
      if (dist > rope.l0 && dist > 1e-6) {
        const nx = dx / dist;
        const ny = dy / dist;
        const spring = ROPE_K * stiff * (dist - rope.l0);
        ax -= nx * spring;
        ay -= ny * spring;
        const radial = c.vx * nx + c.vy * ny;
        const damp = ROPE_C * stiff * radial;
        ax -= nx * damp;
        ay -= ny * damp;
      }
    }
    for (const blower of this.blowers) {
      if (this.physicsTime >= blower.blowUntil) continue;
      const ox = c.x - (blower.x + blower.dirX * (blower.radius + 6));
      const oy = c.y - (blower.y + blower.dirY * (blower.radius + 6));
      const along = ox * blower.dirX + oy * blower.dirY;
      if (along < 0 || along > blower.reach) continue;
      const perp = Math.abs(ox * -blower.dirY + oy * blower.dirX);
      if (perp > blower.halfWidth) continue;
      ax += blower.dirX * blower.force;
      ay += blower.dirY * blower.force;
    }
    const waterY = this.level.waterY;
    const inWater = waterY !== undefined && c.y > waterY;
    if (inWater) ay -= this.level.waterBuoyancy ?? 3200;
    c.vx += ax * h;
    c.vy += ay * h;
    // 撞倒木板后，糖果的摆动能量被撞击与刚性绳摩擦快速吸收，停在摆弧底部附近等待切下绳
    const rigidAfterKnock =
      this.planks.some((p) => p.knocked) && this.ropes.some((r) => !r.cut && r.rigid);
    const baseDamp = this.level.airDamping ?? AIR_DAMPING;
    const damping = rigidAfterKnock
      ? 3.5
      : inWater
        ? Math.max(this.level.waterDrag ?? 2.2, baseDamp)
        : baseDamp;
    const air = Math.exp(-damping * h);
    c.vx *= air;
    c.vy *= air;
    this.clampCandySpeed();
    c.x += c.vx * h;
    c.y += c.vy * h;

    // 1-13 carrier：圆木盘运动学推挤糖果（在积分后、碰撞前施加；叶片/其它碰撞随后修正法向嵌入）
    if (this.roto && this.roto.mode === 'carrier') {
      this.pushCarrierCandyByLog();
    }

    // 2. 气球积分：动态气球受净升力；锚定气球以初始平衡位为弹簧支点（模拟绳+叶墙/木板平衡，
    //    被糖果/木板/其他气球推开后会回到原位，保持 1:1 初始构图）
    const lift = this.level.balloonLift ?? 7600;
    const balloonAir = Math.exp(-(this.level.balloonDamping ?? 0.12) * h);
    const anchorAir = Math.exp(-ANCHOR_AIR_DAMPING * h);
    for (const b of this.balloons) {
      if (!b.alive) continue;
      const isAnchor = b.attach === 'anchor';
      if (isAnchor) {
        b.vx += (b.baseX - b.x) * ANCHOR_SPRING * h;
        b.vy += (b.baseY - b.y) * ANCHOR_SPRING * h;
      } else {
        b.vy -= (b.lift ?? lift) * h;
      }
      const air = isAnchor ? anchorAir : balloonAir;
      b.vx *= air;
      b.vy *= air;
      const maxSpeed = isAnchor ? ANCHOR_MAX_SPEED : BALLOON_MAX_SPEED;
      const bs2 = b.vx * b.vx + b.vy * b.vy;
      if (bs2 > maxSpeed * maxSpeed) {
        const inv = maxSpeed / Math.sqrt(bs2);
        b.vx *= inv;
        b.vy *= inv;
      }
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    this.updateLogs(h);

    // 3. 气球绳约束（动态气球-糖果不可伸长；锚定气球-引脚最大长度圆；气球-圆木盘）+ 固定绳最大拉伸钳位
    for (let iter = 0; iter < 3; iter++) {
      for (const b of this.balloons) {
        if (!b.alive) continue;
        this.solveBalloonAttach(b);
      }
      this.solveLogRopes();
      this.clampFixedRopes();
    }

    // 4. 碰撞
    this.collideAnchorBalloons();
    this.collideLeaves(h);
    this.collidePlanks(h);
    this.collideDiscs(h);
    this.collideMovers(h);
    this.collideCovers(h);
    this.collideLogsGeometry(h);
    this.collideCandyLogs(h);
    if (this.level.balloonCollideLeaves !== false) {
      if (this.balloons.some((b) => b.alive && b.attach === 'anchor')) {
        // 锚定气球（1-8）：气球互撞 → 绳约束 → 障碍物碰撞多轮迭代，防止被绳拉穿/嵌进旋转木板
        for (let pass = 0; pass < 4; pass++) {
          this.collideBalloonPairs();
          for (const b of this.balloons) {
            if (!b.alive) continue;
            this.solveBalloonAttach(b);
          }
          this.solveLogRopes();
          for (const b of this.balloons) {
            if (!b.alive) continue;
            this.collideBalloonGeometry(b, h);
          }
        }
      } else {
        // 动态气球（1-5/1-6/1-14/1-15）：沿用 2 轮几何 + 中间补解气球绳，并加入气球互撞（几何收尾不嵌叶）
        this.collideBalloonPairs();
        for (let pass = 0; pass < 2; pass++) {
          for (const b of this.balloons) {
            if (!b.alive || b.attach === 'anchor') continue;
            this.collideBalloonGeometry(b, h);
          }
          if (pass === 0) {
            for (let iter = 0; iter < 2; iter++) {
              for (const b of this.balloons) {
                if (!b.alive || b.attach === 'anchor') continue;
                this.solveBalloonAttach(b);
              }
              this.solveLogRopes();
            }
            this.collideBalloonPairs();
          }
        }
      }
    } else {
      // 1-7 保持原行为：气球不与叶片/木板碰撞，仅做气球互撞（单气球/备用球实际不重叠）
      this.collideBalloonPairs();
    }
    this.checkCoverTouch();
    this.updateExtraCandies(h);

    // 5. 糖星与胜负判定
    this.checkStarsAndOutcome();
  }

  private clampCandySpeed(): void {
    const c = this.candy;
    const speedSq = c.vx * c.vx + c.vy * c.vy;
    if (speedSq > MAX_SPEED * MAX_SPEED) {
      const inv = MAX_SPEED / Math.sqrt(speedSq);
      c.vx *= inv;
      c.vy *= inv;
    }
  }

  private solveBalloonRope(b: BalloonRuntime): void {
    const c = this.candy;
    const dx = b.x - c.x;
    const dy = b.y - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= b.rope || dist < 1e-6) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const invC = 1;
    const invB = 1 / (this.level.balloonMass ?? BALLOON_MASS);
    const invSum = invC + invB;
    const corr = (dist - b.rope) / invSum;
    c.x += nx * corr * invC;
    c.y += ny * corr * invC;
    b.x -= nx * corr * invB;
    b.y -= ny * corr * invB;
    const rvx = b.vx - c.vx;
    const rvy = b.vy - c.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn > 0) {
      const j = vn / invSum;
      c.vx += nx * j * invC;
      c.vy += ny * j * invC;
      b.vx -= nx * j * invB;
      b.vy -= ny * j * invB;
    }
  }

  private solveBalloonAttach(b: BalloonRuntime): void {
    if (b.attach === 'anchor') this.solveAnchorRope(b);
    else if (b.attach === 'log') this.solveLogBalloonRope(b);
    else this.solveBalloonRope(b);
  }

  /** 圆木盘吊绳：最大长度圆约束（超出则拉回绳长并去掉径向向外速度） */
  private solveLogRopes(): void {
    for (const log of this.logs) {
      if (log.fixed || log.ropeLen <= 0) continue;
      const dx = log.x - log.ropeAx;
      const dy = log.y - log.ropeAy;
      const dist = Math.hypot(dx, dy);
      if (dist <= log.ropeLen || dist < 1e-6) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      log.x = log.ropeAx + nx * log.ropeLen;
      log.y = log.ropeAy + ny * log.ropeLen;
      const radial = log.vx * nx + log.vy * ny;
      if (radial > 0) {
        log.vx -= nx * radial;
        log.vy -= ny * radial;
      }
    }
  }

  /** 气球-圆木盘绳约束（圆木盘质量约 2.5×糖果；气球质量沿用 balloonMass） */
  private solveLogBalloonRope(b: BalloonRuntime): void {
    const log = this.logs[b.targetLog];
    if (!log) return;
    const dx = b.x - log.x;
    const dy = b.y - log.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= b.rope || dist < 1e-6) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const invL = log.fixed ? 0 : 1 / LOG_MASS;
    const invB = 1 / (this.level.balloonMass ?? BALLOON_MASS);
    const invSum = invL + invB;
    if (invSum <= 1e-9) return;
    const corr = (dist - b.rope) / invSum;
    if (!log.fixed) {
      log.x += nx * corr * invL;
      log.y += ny * corr * invL;
    }
    b.x -= nx * corr * invB;
    b.y -= ny * corr * invB;
    const rvx = b.vx - log.vx;
    const rvy = b.vy - log.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn > 0) {
      const j = vn / invSum;
      if (!log.fixed) {
        log.vx += nx * j * invL;
        log.vy += ny * j * invL;
      }
      b.vx -= nx * j * invB;
      b.vy -= ny * j * invB;
    }
  }

  /** 可移动团仔：重力 / 水中上浮 / 红绳滑索 / 平台停住 */
  private updateMouth(h: number): void {
    const mm = this.level.mouthMotion;
    if (!mm) return;
    const m = this.mouth;
    let ay = GRAVITY;
    const waterY = this.level.waterY;
    const inWater = mm.waterFloat === true && waterY !== undefined && m.y > waterY;
    if (inWater) ay -= this.level.waterBuoyancy ?? 3200;
    m.vy += ay * h;
    const damping = inWater ? Math.max(this.level.waterDrag ?? 2.2, 2.0) : 0.08;
    const air = Math.exp(-damping * h);
    m.vx *= air;
    m.vy *= air;
    const sp2 = m.vx * m.vx + m.vy * m.vy;
    if (sp2 > MAX_SPEED * MAX_SPEED) {
      const inv = MAX_SPEED / Math.sqrt(sp2);
      m.vx *= inv;
      m.vy *= inv;
    }
    m.x += m.vx * h;
    m.y += m.vy * h;
    if (mm.supportRedRopes) {
      for (let i = 0; i < this.redRopeSegs.length; i++) {
        if (!this.activeRedRopes[i]) continue;
        const s = this.redRopeSegs[i];
        const dx = s.bx - s.ax;
        const dy = s.by - s.ay;
        const lenSq = dx * dx + dy * dy;
        let t = 0;
        if (lenSq > 1e-9) t = clamp(((m.x - s.ax) * dx + (m.y - s.ay) * dy) / lenSq, 0, 1);
        const qx = s.ax + dx * t;
        const qy = s.ay + dy * t;
        const ex = m.x - qx;
        const ey = m.y - qy;
        const minD = m.r + s.r;
        const d2 = ex * ex + ey * ey;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = ex / d;
          ny = ey / d;
        }
        m.x = qx + nx * minD;
        m.y = qy + ny * minD;
        const vn = m.vx * nx + m.vy * ny;
        if (vn < 0) {
          m.vx -= nx * vn * (1 + MOUTH_RED_REST);
          m.vy -= ny * vn * (1 + MOUTH_RED_REST);
        }
        const tx = -ny;
        const ty = nx;
        const vt = m.vx * tx + m.vy * ty;
        const k = 1 - Math.exp(-MOUTH_RED_FRICTION * h);
        m.vx -= tx * vt * k;
        m.vy -= ty * vt * k;
      }
    }
    if (mm.floorY !== undefined) {
      const minY = mm.floorY - m.r;
      if (m.y > minY) {
        m.y = minY;
        if (m.vy > 0) m.vy = 0;
        m.vx *= Math.exp(-8 * h);
      }
    }
    if (mm.minX !== undefined && m.x < mm.minX) {
      m.x = mm.minX;
      if (m.vx < 0) m.vx = 0;
    }
  }

  /** 动态圆木盘积分：重力 + 吊绳弹簧 + 浮力 + 阻尼 */
  private updateLogs(h: number): void {
    const waterY = this.level.waterY;
    for (const log of this.logs) {
      if (log.fixed) continue;
      let ax = 0;
      let ay = GRAVITY;
      let drag = 0.1;
      if (log.ropeLen > 0) {
        const dx = log.x - log.ropeAx;
        const dy = log.y - log.ropeAy;
        const dist = Math.hypot(dx, dy);
        if (dist > log.ropeLen && dist > 1e-6) {
          const nx = dx / dist;
          const ny = dy / dist;
          const spring = LOG_ROPE_K * (dist - log.ropeLen);
          ax -= nx * spring;
          ay -= ny * spring;
          const radial = log.vx * nx + log.vy * ny;
          const damp = LOG_ROPE_C * radial;
          ax -= nx * damp;
          ay -= ny * damp;
        }
      }
      if (log.buoyant && waterY !== undefined && log.y + log.r > waterY) {
        const sub = clamp((log.y + log.r - waterY) / (2 * log.r), 0, 1);
        const buoy = this.level.waterBuoyancy ?? 3200;
        ay -= buoy * 1.4 * sub;
        drag = Math.max(this.level.waterDrag ?? 2.2, 3.0);
        ax -= log.vx * 2.5;
      }
      log.vx += ax * h;
      log.vy += ay * h;
      const air = Math.exp(-drag * h);
      log.vx *= air;
      log.vy *= air;
      const sp2 = log.vx * log.vx + log.vy * log.vy;
      if (sp2 > MAX_SPEED * MAX_SPEED) {
        const inv = MAX_SPEED / Math.sqrt(sp2);
        log.vx *= inv;
        log.vy *= inv;
      }
      log.x += log.vx * h;
      log.y += log.vy * h;
      log.rot += (log.vx * h) / Math.max(20, log.r);
    }
  }

  /** 糖果 vs 圆木盘：固定盘只推糖果；动态盘按质量比（2.5×糖果）互相推开并耦合速度 */
  private collideCandyLogs(h: number): void {
    if (this.logs.length === 0) return;
    const c = this.candy;
    for (const log of this.logs) {
      if (log.collide === false) continue;
      const dx = c.x - log.x;
      const dy = c.y - log.y;
      const minD = CANDY_RADIUS + log.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = dx / d;
        ny = dy / d;
      }
      const pen = minD - d;
      if (log.fixed) {
        c.x += nx * pen;
        c.y += ny * pen;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          c.vx -= nx * vn * (1 + LOG_REST);
          c.vy -= ny * vn * (1 + LOG_REST);
        }
        const tx = -ny;
        const ty = nx;
        const vt = c.vx * tx + c.vy * ty;
        const k = 1 - Math.exp(-LOG_FRICTION * h);
        c.vx -= tx * vt * k;
        c.vy -= ty * vt * k;
        continue;
      }
      const invC = 1;
      const invL = 1 / LOG_MASS;
      const invSum = invC + invL;
      c.x += nx * pen * (invC / invSum);
      c.y += ny * pen * (invC / invSum);
      log.x -= nx * pen * (invL / invSum);
      log.y -= ny * pen * (invL / invSum);
      const rvx = c.vx - log.vx;
      const rvy = c.vy - log.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const j = (-(1 + LOG_REST) * vn) / invSum;
        c.vx += nx * j * invC;
        c.vy += ny * j * invC;
        log.vx -= nx * j * invL;
        log.vy -= ny * j * invL;
      }
      const tx = -ny;
      const ty = nx;
      const rvt = (c.vx - log.vx) * tx + (c.vy - log.vy) * ty;
      const k = 1 - Math.exp(-LOG_FRICTION * h);
      const jt = (-rvt * k) / invSum;
      c.vx += tx * jt * invC;
      c.vy += ty * jt * invC;
      log.vx -= tx * jt * invL;
      log.vy -= ty * jt * invL;
    }
  }

  /** 动态圆木盘 vs 活跃叶片/红绳线段、圆盘、升降圆木台 */
  private collideLogsGeometry(h: number): void {
    for (const log of this.logs) {
      if (log.fixed) continue;
      for (const s of this.leafSegs) {
        const dx = s.bx - s.ax;
        const dy = s.by - s.ay;
        const lenSq = dx * dx + dy * dy;
        let t = 0;
        if (lenSq > 1e-9) t = clamp(((log.x - s.ax) * dx + (log.y - s.ay) * dy) / lenSq, 0, 1);
        const qx = s.ax + dx * t;
        const qy = s.ay + dy * t;
        const ex = log.x - qx;
        const ey = log.y - qy;
        const minD = log.r + s.r;
        const d2 = ex * ex + ey * ey;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = ex / d;
          ny = ey / d;
        }
        log.x = qx + nx * minD;
        log.y = qy + ny * minD;
        const vn = log.vx * nx + log.vy * ny;
        if (vn < 0) {
          const rest = s.restitution ?? 0.05;
          log.vx -= nx * vn * (1 + rest);
          log.vy -= ny * vn * (1 + rest);
        }
        const tx = -ny;
        const ty = nx;
        const vt = log.vx * tx + log.vy * ty;
        const k = 1 - Math.exp(-(s.friction ?? this.level.leafFriction ?? LOG_FRICTION) * h);
        log.vx -= tx * vt * k;
        log.vy -= ty * vt * k;
      }
      for (const d of this.discs) {
        const dx = log.x - d.x;
        const dy = log.y - d.y;
        const minD = log.r + d.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        log.x = d.x + nx * minD;
        log.y = d.y + ny * minD;
        const vn = log.vx * nx + log.vy * ny;
        if (vn < 0) {
          const rest = d.restitution ?? 0.35;
          log.vx -= nx * vn * (1 + rest);
          log.vy -= ny * vn * (1 + rest);
        }
        const tx = -ny;
        const ty = nx;
        const vt = log.vx * tx + log.vy * ty;
        const k = 1 - Math.exp(-(d.friction ?? LOG_FRICTION) * h);
        log.vx -= tx * vt * k;
        log.vy -= ty * vt * k;
      }
      for (const mv of this.movers) {
        const dx = log.x - mv.x;
        const dy = log.y - mv.y;
        const minD = log.r + mv.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        log.x = mv.x + nx * minD;
        log.y = mv.y + ny * minD;
        const vn = log.vx * nx + log.vy * ny;
        if (vn < 0) {
          log.vx -= nx * vn * 1.05;
          log.vy -= ny * vn * 1.05;
        }
      }
    }
  }

  /** 糖果 vs 升降圆木台（实心圆，简单圆碰撞 + 低回弹 + 切向摩擦） */
  private collideMovers(h: number): void {
    if (this.movers.length === 0) return;
    const c = this.candy;
    for (let iter = 0; iter < 2; iter++) {
      for (const mv of this.movers) {
        const dx = c.x - mv.x;
        const dy = c.y - mv.y;
        const minD = mv.r + CANDY_RADIUS;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        c.x = mv.x + nx * minD;
        c.y = mv.y + ny * minD;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          c.vx -= nx * vn * 1.05;
          c.vy -= ny * vn * 1.05;
        }
        const tx = -ny;
        const ty = nx;
        const vt = c.vx * tx + c.vy * ty;
        const k = 1 - Math.exp(-0.6 * h);
        c.vx -= tx * vt * k;
        c.vy -= ty * vt * k;
      }
    }
  }

  /** 额外糖果（2-22）：简单重力 + 空气阻尼 + 活跃叶片/红绳、圆木盘、升降台、圆盘碰撞 */
  private updateExtraCandies(h: number): void {
    const list = this.extraCandies;
    if (list.length === 0) return;
    const baseDamp = Math.max(this.level.airDamping ?? AIR_DAMPING, 0.25);
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      e.vy += GRAVITY * h;
      const air = Math.exp(-baseDamp * h);
      e.vx *= air;
      e.vy *= air;
      const sp2 = e.vx * e.vx + e.vy * e.vy;
      if (sp2 > MAX_SPEED * MAX_SPEED) {
        const inv = MAX_SPEED / Math.sqrt(sp2);
        e.vx *= inv;
        e.vy *= inv;
      }
      e.x += e.vx * h;
      e.y += e.vy * h;
      e.rot += (e.vx * h) / 90;
      for (const s of this.leafSegs) {
        const dx = s.bx - s.ax;
        const dy = s.by - s.ay;
        const lenSq = dx * dx + dy * dy;
        let t = 0;
        if (lenSq > 1e-9) t = clamp(((e.x - s.ax) * dx + (e.y - s.ay) * dy) / lenSq, 0, 1);
        const qx = s.ax + dx * t;
        const qy = s.ay + dy * t;
        const ex = e.x - qx;
        const ey = e.y - qy;
        const minD = CANDY_RADIUS + s.r;
        const d2 = ex * ex + ey * ey;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = ex / d;
          ny = ey / d;
        }
        e.x = qx + nx * minD;
        e.y = qy + ny * minD;
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          const rest = s.restitution ?? LEAF_REST;
          e.vx -= nx * vn * (1 + rest);
          e.vy -= ny * vn * (1 + rest);
        }
        const tx = -ny;
        const ty = nx;
        const vt = e.vx * tx + e.vy * ty;
        const k = 1 - Math.exp(-(s.friction ?? this.level.leafFriction ?? LEAF_FRICTION) * h);
        e.vx -= tx * vt * k;
        e.vy -= ty * vt * k;
      }
      for (const log of this.logs) {
        if (log.collide === false) continue;
        const dx = e.x - log.x;
        const dy = e.y - log.y;
        const minD = CANDY_RADIUS + log.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        const pen = minD - dist;
        e.x = log.x + nx * minD;
        e.y = log.y + ny * minD;
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          e.vx -= nx * vn * (1 + LOG_REST);
          e.vy -= ny * vn * (1 + LOG_REST);
        }
        if (!log.fixed) {
          log.x -= nx * pen * 0.15;
          log.y -= ny * pen * 0.15;
        }
      }
      for (const mv of this.movers) {
        const dx = e.x - mv.x;
        const dy = e.y - mv.y;
        const minD = CANDY_RADIUS + mv.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        e.x = mv.x + nx * minD;
        e.y = mv.y + ny * minD;
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          e.vx -= nx * vn * 1.05;
          e.vy -= ny * vn * 1.05;
        }
        const tx = -ny;
        const ty = nx;
        const vt = e.vx * tx + e.vy * ty;
        const k = 1 - Math.exp(-0.5 * h);
        e.vx -= tx * vt * k;
        e.vy -= ty * vt * k;
      }
      for (const d of this.discs) {
        const dx = e.x - d.x;
        const dy = e.y - d.y;
        const minD = CANDY_RADIUS + d.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        e.x = d.x + nx * minD;
        e.y = d.y + ny * minD;
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          const rest = d.restitution ?? 0.35;
          e.vx -= nx * vn * (1 + rest);
          e.vy -= ny * vn * (1 + rest);
        }
      }
      if (e.y - CANDY_RADIUS > GROUND_Y || e.x < OUT_LEFT || e.x > OUT_RIGHT || e.y < OUT_TOP) {
        list.splice(i, 1);
      }
    }
  }

  private markSolutionAction(kind: 'useBalloon' | 'dropCandy'): void {
    const steps = LEVEL_SOLUTIONS[this.level.code]?.steps ?? [];
    for (const step of steps) {
      if (step.kind === kind && !this.performedActions.has(step)) {
        this.performedActions.add(step);
        return;
      }
    }
  }

  private dropExtraCandy(force = false): void {
    if (this.inventoryCandies <= 0) return;
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    if (!force && this.physicsTime < this.dropCandyCooldownUntil) return;
    const spawn = this.level.candySpawn ?? { x: 640, y: 90 };
    this.extraCandies.push({ x: spawn.x, y: spawn.y, vx: 0, vy: 0, rot: 0 });
    if (this.inventoryCandies < INFINITE_INVENTORY) this.inventoryCandies -= 1;
    this.dropCandyCooldownUntil = this.physicsTime + DROP_CANDY_COOLDOWN;
    this.markSolutionAction('dropCandy');
    this.endIntro();
    this.spawnPegBurst(spawn.x, spawn.y);
    this.sfx.play('bounce');
    this.updatePropsUi();
    this.syncView();
  }

  private placeInventoryBalloon(target: 'candy' | number): boolean {
    if (this.phase !== 'intro' && this.phase !== 'playing') return false;
    if (this.inventoryBalloons <= 0) {
      this.balloonArmed = false;
      this.updatePropsUi();
      return false;
    }
    let tx: number;
    let ty: number;
    let attach: 'spare' | 'log';
    let targetLog = -1;
    let rope = 132;
    if (target === 'candy') {
      tx = this.candy.x;
      ty = this.candy.y;
      attach = 'spare';
    } else {
      const log = this.logs[target];
      if (!log || !log.balloonable) {
        this.balloonArmed = false;
        this.updatePropsUi();
        return false;
      }
      tx = log.x;
      ty = log.y;
      attach = 'log';
      targetLog = target;
      rope = 120;
    }
    const bx = tx;
    const by = ty - 120;
    if (attach === 'log') rope = Math.hypot(bx - tx, by - ty);
    const b: BalloonRuntime = {
      index: this.balloons.length,
      radius: 40,
      attach,
      anchorX: 0,
      anchorY: 0,
      rope,
      baseX: bx,
      baseY: by,
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      alive: true,
      pop: 0,
      phase: this.balloons.length * 1.3,
      targetLog,
    };
    this.balloons.push(b);
    this.balloonCooldowns.push(0);
    if (this.inventoryBalloons < INFINITE_INVENTORY) this.inventoryBalloons -= 1;
    this.balloonArmed = false;
    this.markSolutionAction('useBalloon');
    if (this.tutorialDef?.id === 'item') this.completeTutorial();
    this.endIntro();
    this.sfx.play('bounce');
    this.spawnPegBurst(bx, by + 20);
    this.updatePropsUi();
    this.syncView();
    return true;
  }

  /** 锚定气球绳：最大长度圆约束（超出则投影回圆上并去掉径向向外速度） */
  private solveAnchorRope(b: BalloonRuntime): void {
    const dx = b.x - b.anchorX;
    const dy = b.y - b.anchorY;
    const dist = Math.hypot(dx, dy);
    if (dist <= b.rope || dist < 1e-6) return;
    const nx = dx / dist;
    const ny = dy / dist;
    b.x = b.anchorX + nx * b.rope;
    b.y = b.anchorY + ny * b.rope;
    const radial = b.vx * nx + b.vy * ny;
    if (radial > 0) {
      b.vx -= nx * radial;
      b.vy -= ny * radial;
    }
  }

  /** 所有存活气球两两圆碰撞（等质量均分位置修正 + 法向速度冲量，含锚定/动态/备用） */
  private collideBalloonPairs(): void {
    if (this.level.balloonPairCollide === false) return;
    const list = this.balloons;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = dx / d;
          ny = dy / d;
        }
        const half = (minD - d) * 0.5;
        a.x -= nx * half;
        a.y -= ny * half;
        b.x += nx * half;
        b.y += ny * half;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const jImp = -(1 + BALLOON_PAIR_REST) * vn * 0.5;
          a.vx -= nx * jImp;
          a.vy -= ny * jImp;
          b.vx += nx * jImp;
          b.vy += ny * jImp;
        }
      }
    }
  }

  private clampFixedRopes(): void {
    const c = this.candy;
    for (let iter = 0; iter < 2; iter++) {
      for (const rope of this.ropes) {
        if (rope.cut) continue;
        const dx = c.x - rope.ax;
        const dy = c.y - rope.ay;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1e-6) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        if (rope.rigid) {
          // 不可伸长刚性绳：糖果沿以引脚为圆心、绳长为半径的圆弧运动
          const diff = dist - rope.l0;
          c.x -= nx * diff;
          c.y -= ny * diff;
          const radial = c.vx * nx + c.vy * ny;
          c.vx -= nx * radial;
          c.vy -= ny * radial;
          continue;
        }
        const lim = rope.inextensible ? rope.l0 : rope.maxLen;
        if (dist > lim) {
          c.x = rope.ax + nx * lim;
          c.y = rope.ay + ny * lim;
          const radial = c.vx * nx + c.vy * ny;
          if (radial > 0) {
            c.vx -= nx * radial;
            c.vy -= ny * radial;
          }
        }
      }
    }
  }

  private deckTopmost(indices: readonly number[]): BalloonRuntime | null {
    let best: BalloonRuntime | null = null;
    for (const idx of indices) {
      const b = this.balloons[idx];
      if (!b || !b.alive) continue;
      if (!best || b.y < best.y) best = b;
    }
    return best;
  }

  private deckLowest(indices: readonly number[]): BalloonRuntime | null {
    let best: BalloonRuntime | null = null;
    for (const idx of indices) {
      const b = this.balloons[idx];
      if (!b || !b.alive) continue;
      if (!best || b.y > best.y) best = b;
    }
    return best;
  }

  /** 1-7 碗叶顶面高度（碰撞胶囊顶缘 = points 的 y） */
  private deckBowlTopY(x: number): number | null {
    for (const leaf of this.level.leaves ?? []) {
      if (leaf.kind !== 'bowl') continue;
      const pts = leaf.points;
      if (pts.length < 2) continue;
      let minX = pts[0].x;
      let maxX = pts[0].x;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      }
      if (x < minX || x > maxX) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const lo = Math.min(a.x, b.x);
        const hi = Math.max(a.x, b.x);
        if (x >= lo && x <= hi) {
          const dx = b.x - a.x;
          const t = Math.abs(dx) > 1e-6 ? (x - a.x) / dx : 0;
          return a.y + (b.y - a.y) * t;
        }
      }
    }
    return null;
  }

  private deckDistToOBB(
    px: number,
    py: number,
    cx: number,
    cy: number,
    ux: number,
    uy: number,
    halfL: number,
    halfT: number,
  ): number {
    const nx = -uy;
    const ny = ux;
    const dx = px - cx;
    const dy = py - cy;
    const along = dx * ux + dy * uy;
    const perp = dx * nx + dy * ny;
    const qa = clamp(along, -halfL, halfL);
    const qb = clamp(perp, -halfT, halfT);
    return Math.hypot(along - qa, perp - qb);
  }

  /** 单侧失撑后的斜靠静置位姿：右/左端下角落在碗叶顶面，另一端靠剩余最低气球（原版约 45°） */
  private computeDeckRestPose(
    leanSide: 'left' | 'right',
    leanBalloon: BalloonRuntime | null,
    halfL: number,
    halfT: number,
  ): { cx: number; cy: number; theta: number } {
    const theta = leanSide === 'left' ? DECK_REST_ANGLE : -DECK_REST_ANGLE;
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const nx = -uy;
    const ny = ux;
    let minX = 560;
    let maxX = 920;
    for (const leaf of this.level.leaves ?? []) {
      if (leaf.kind !== 'bowl') continue;
      minX = Infinity;
      maxX = -Infinity;
      for (const pt of leaf.points) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
      }
      break;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      minX = 560;
      maxX = 920;
    }
    const poseAt = (endX: number): { cx: number; cy: number } => {
      const by = this.deckBowlTopY(endX) ?? 804;
      if (leanSide === 'left') {
        return {
          cx: endX - nx * halfT - ux * halfL,
          cy: by - ny * halfT - uy * halfL,
        };
      }
      return {
        cx: endX - nx * halfT + ux * halfL,
        cy: by - ny * halfT + uy * halfL,
      };
    };
    let bestX = leanSide === 'left' ? Math.min(maxX, 790) : Math.max(minX, 650);
    if (leanBalloon) {
      let bestErr = Infinity;
      const step = 2;
      for (let x = minX + 2; x <= maxX - 2; x += step) {
        const pose = poseAt(x);
        const d = this.deckDistToOBB(
          leanBalloon.x,
          leanBalloon.y,
          pose.cx,
          pose.cy,
          ux,
          uy,
          halfL,
          halfT,
        );
        const err = Math.abs(d - leanBalloon.radius);
        if (err < bestErr) {
          bestErr = err;
          bestX = x;
        }
      }
      const lo = Math.max(minX + 2, bestX - step);
      const hi = Math.min(maxX - 2, bestX + step);
      let bestFine = bestX;
      let bestFineErr = bestErr;
      for (let i = 0; i <= 16; i++) {
        const x = lo + ((hi - lo) * i) / 16;
        const pose = poseAt(x);
        const d = this.deckDistToOBB(
          leanBalloon.x,
          leanBalloon.y,
          pose.cx,
          pose.cy,
          ux,
          uy,
          halfL,
          halfT,
        );
        const err = Math.abs(d - leanBalloon.radius);
        if (err < bestFineErr) {
          bestFineErr = err;
          bestFine = x;
        }
      }
      bestX = bestFine;
    }
    const pose = poseAt(bestX);
    return { cx: pose.cx, cy: pose.cy, theta };
  }

  private advanceDeckPlanks(dt: number): void {
    const step = Math.max(0, Math.min(dt, 0.05)) / 3;
    if (step <= 0) return;
    for (const p of this.planks) {
      const deck = this.deckStates[p.index];
      if (!deck) continue;
      for (let i = 0; i < 3; i++) this.updateDeckPlank(p, deck, step);
    }
  }

  private updateDeckPlank(p: PlankRuntime, deck: DeckPlankState, h: number): void {
    const halfL = Math.hypot(p.baseX2 - p.baseX1, p.baseY2 - p.baseY1) / 2;
    const halfT = p.thickness / 2;
    if (halfL < 1) return;
    const leftSup = this.deckTopmost(deck.left);
    const rightSup = this.deckTopmost(deck.right);

    if (deck.mode === 'two') {
      if (leftSup && rightSup) {
        const dx = rightSup.x - leftSup.x;
        const dy = rightSup.y - leftSup.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const upx = uy;
        const upy = -ux;
        const midX = (leftSup.x + rightSup.x) / 2;
        const midY = (leftSup.y + rightSup.y) / 2;
        const rb = (leftSup.radius + rightSup.radius) / 2;
        const tx = midX + ux * DECK_ALONG_OFFSET + upx * (rb + halfT);
        const ty = midY + uy * DECK_ALONG_OFFSET + upy * (rb + halfT);
        const tTheta = Math.atan2(uy, ux);
        const ax = DECK_SPRING_K * (tx - deck.cx) - DECK_SPRING_C * deck.vx;
        const ay = DECK_SPRING_K * (ty - deck.cy) - DECK_SPRING_C * deck.vy;
        let dTheta = tTheta - deck.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;
        const alpha = DECK_SPRING_K * dTheta - DECK_SPRING_C * deck.omega;
        deck.vx += ax * h;
        deck.vy += ay * h;
        deck.omega += alpha * h;
        deck.cx += deck.vx * h;
        deck.cy += deck.vy * h;
        deck.theta += deck.omega * h;
      } else if (leftSup || rightSup) {
        const sup = leftSup ?? rightSup;
        if (sup) {
          const ux = Math.cos(deck.theta);
          const uy = Math.sin(deck.theta);
          const upx = uy;
          const upy = -ux;
          const pivotX = sup.x + upx * sup.radius;
          const pivotY = sup.y + upy * sup.radius;
          const along = (pivotX - deck.cx) * ux + (pivotY - deck.cy) * uy;
          deck.pivotX = pivotX;
          deck.pivotY = pivotY;
          deck.pivotAlong = clamp(along, -halfL, halfL);
          deck.swingSide = leftSup ? 'left' : 'right';
          deck.swingTime = 0;
          deck.omega = clamp(deck.omega, -1.5, 1.5);
          deck.mode = 'swing';
        }
      } else {
        deck.mode = 'free';
      }
    }

    if (deck.mode === 'swing') {
      const side = deck.swingSide;
      const sup = side === 'left' ? leftSup : side === 'right' ? rightSup : null;
      if (!sup) {
        const other = side === 'left' ? rightSup : leftSup;
        if (other) {
          const ux = Math.cos(deck.theta);
          const uy = Math.sin(deck.theta);
          const upx = uy;
          const upy = -ux;
          const pivotX = other.x + upx * other.radius;
          const pivotY = other.y + upy * other.radius;
          const along = (pivotX - deck.cx) * ux + (pivotY - deck.cy) * uy;
          deck.pivotX = pivotX;
          deck.pivotY = pivotY;
          deck.pivotAlong = clamp(along, -halfL, halfL);
          deck.swingSide = side === 'left' ? 'right' : 'left';
          deck.swingTime = 0;
        } else {
          deck.mode = 'free';
        }
      }
      if (deck.mode === 'swing') {
        const rAlong = -deck.pivotAlong;
        const L = halfL * 2;
        const inertia = (L * L) / 12 + rAlong * rAlong + halfT * halfT;
        const rx = rAlong * Math.cos(deck.theta) + halfT * Math.sin(deck.theta);
        const alpha = (GRAVITY * rx) / Math.max(1, inertia);
        deck.omega += alpha * h;
        deck.omega *= Math.exp(-DECK_SWING_DAMP * h);
        deck.theta += deck.omega * h;
        deck.swingTime += h;
        const ux = Math.cos(deck.theta);
        const uy = Math.sin(deck.theta);
        const upx = uy;
        const upy = -ux;
        deck.cx = deck.pivotX - ux * deck.pivotAlong + upx * halfT;
        deck.cy = deck.pivotY - uy * deck.pivotAlong + upy * halfT;
        if (
          Math.abs(deck.theta) >= DECK_REST_ANGLE - DECK_SWING_STOP_MARGIN ||
          deck.swingTime >= DECK_SWING_MAX_TIME
        ) {
          const sideNow = deck.swingSide ?? 'left';
          const leanBalloon = this.deckLowest(sideNow === 'left' ? deck.left : deck.right);
          const rest = this.computeDeckRestPose(sideNow, leanBalloon, halfL, halfT);
          deck.fromCx = deck.cx;
          deck.fromCy = deck.cy;
          deck.fromTheta = deck.theta;
          deck.restCx = rest.cx;
          deck.restCy = rest.cy;
          deck.restTheta = rest.theta;
          deck.leanTime = 0;
          deck.mode = 'lean';
        }
      }
    } else if (deck.mode === 'lean') {
      deck.leanTime += h;
      const t = clamp(deck.leanTime / DECK_LEAN_TIME, 0, 1);
      const s = t * t * (3 - 2 * t);
      deck.cx = deck.fromCx + (deck.restCx - deck.fromCx) * s;
      deck.cy = deck.fromCy + (deck.restCy - deck.fromCy) * s;
      deck.theta = deck.fromTheta + (deck.restTheta - deck.fromTheta) * s;
      deck.vx = 0;
      deck.vy = 0;
      deck.omega = 0;
    } else if (deck.mode === 'free') {
      deck.vy += GRAVITY * h;
      deck.vx *= Math.exp(-0.1 * h);
      deck.cx += deck.vx * h;
      deck.cy += deck.vy * h;
      deck.theta += deck.omega * h;
    }

    const ux = Math.cos(deck.theta);
    const uy = Math.sin(deck.theta);
    p.x1 = deck.cx - ux * halfL;
    p.y1 = deck.cy - uy * halfL;
    p.x2 = deck.cx + ux * halfL;
    p.y2 = deck.cy + uy * halfL;
    p.angle = deck.theta;
    p.omega = deck.omega;
    p.rotating = true;
    p.pivotSide = -1;
    p.pivotX = deck.cx;
    p.pivotY = deck.cy;
  }

  private updatePlanks(h: number): void {
    for (const p of this.planks) {
      const deck = this.deckStates[p.index];
      if (deck) {
        this.updateDeckPlank(p, deck, h);
        continue;
      }
      if (p.fixed) continue;
      const L = Math.hypot(p.baseX2 - p.baseX1, p.baseY2 - p.baseY1);
      if (L < 1) continue;
      if (p.falling) {
        p.fallVy += GRAVITY * h;
        p.x1 += p.fallVx * h;
        p.y1 += p.fallVy * h;
        p.x2 += p.fallVx * h;
        p.y2 += p.fallVy * h;
        p.angle += p.omega * h;
        continue;
      }
      if (!p.rotating || p.pivotSide === 0) continue;
      const baseAng =
        p.pivotSide === -1
          ? Math.atan2(p.baseY2 - p.baseY1, p.baseX2 - p.baseX1)
          : Math.atan2(p.baseY1 - p.baseY2, p.baseX1 - p.baseX2);
      let maxAngle = PLANK_MAX_ANGLE;
      if (p.knocked && p.knockdown) {
        // 撞倒的木板：均匀细杆绕底端在重力下自然倾倒，角加速度 = (3g/2L)·sin(偏离竖直的角度)
        const kd = p.knockdown;
        maxAngle = kd.maxAngle;
        const alpha = (3 * GRAVITY) / (2 * L) * Math.sin(p.knockBaseAngle + p.angle);
        p.omega += alpha * h;
        p.omega *= Math.exp(-0.25 * h);
        p.angle += p.omega * h;
        if (p.angle >= maxAngle) {
          p.angle = maxAngle;
          p.omega = 0;
          p.settled = true;
          p.rotating = false;
        }
      } else {
        const alpha = (PLANK_ACCEL * (this.level.plankAccelScale ?? 1) / L) * Math.cos(baseAng + p.angle);
        p.omega += alpha * h;
        p.omega *= Math.exp(-PLANK_DAMP * h);
        p.angle += p.omega * h;
        if (p.angle > maxAngle) {
          p.angle = maxAngle;
          p.omega = 0;
        } else if (p.angle < -maxAngle) {
          p.angle = -maxAngle;
          p.omega = 0;
        }
      }
      const a = baseAng + p.angle;
      const fx = p.pivotX + L * Math.cos(a);
      const fy = p.pivotY + L * Math.sin(a);
      if (p.pivotSide === -1) {
        p.x1 = p.pivotX;
        p.y1 = p.pivotY;
        p.x2 = fx;
        p.y2 = fy;
      } else {
        p.x2 = p.pivotX;
        p.y2 = p.pivotY;
        p.x1 = fx;
        p.y1 = fy;
      }
      if (p.supportBalloons && !p.knocked && p.rotating && Math.abs(p.angle) >= SUPPORT_SLIP_ANGLE) {
        this.dropPlank(p);
      }
    }
  }

  private updateCovers(h: number): void {
    for (const cover of this.covers) {
      if (cover.falling) {
        cover.fallT += h;
        const t = cover.fallT;
        cover.boardDy = 0.5 * 2200 * t * t;
        cover.boardDx = 18 * t * t;
        cover.boardRot = 0.9 * t * t;
        cover.logDy = 0.5 * 2500 * t * t;
        cover.logDx = 70 * t * t;
        cover.logRot = 1.4 * t * t;
        if (t > COVER_FALL_TIME) {
          cover.falling = false;
          cover.active = false;
          cover.pop = 0;
        }
        continue;
      }
      if (!cover.knocked) continue;
      cover.liftT += h;
      const raw = Math.min(1, cover.liftT / COVER_LIFT_TIME);
      const p = raw * raw * (3 - 2 * raw);
      const rise = COVER_LIFT_RISE * p;
      cover.balloon.x = cover.balloonHomeX;
      cover.balloon.y = cover.balloonHomeY - rise;
      const b = cover.board;
      const len = b.x2 - b.x1;
      const theta = Math.PI - (Math.PI / 2) * p;
      cover.boardRightX = b.x2;
      cover.boardRightY = b.y1 - rise;
      cover.boardLeftX = cover.boardRightX + Math.cos(theta) * len;
      cover.boardLeftY = cover.boardRightY + Math.sin(theta) * len;
      cover.boardDx = (cover.boardLeftX + cover.boardRightX) / 2 - (b.x1 + b.x2) / 2;
      cover.boardDy = (cover.boardLeftY + cover.boardRightY) / 2 - b.y1;
      cover.boardRot = Math.atan2(
        cover.boardRightY - cover.boardLeftY,
        cover.boardRightX - cover.boardLeftX,
      );
      if (!cover.logGone) {
        cover.logVy += COVER_LOG_GRAVITY * h;
        cover.logDx += cover.logVx * h;
        cover.logDy += cover.logVy * h;
        cover.logRot += cover.logSpin * h;
        const lx = cover.log.x + cover.logDx;
        const ly = cover.log.y + cover.logDy;
        if (lx < -cover.log.r - 30 || ly > 940 || ly < -260) cover.logGone = true;
      }
    }
  }

  /**
   * 1-13 carrier：圆木盘对糖果的运动学圆形推挤（不吸附、不瞬移到圆木盘/小飞侠中心）。
   * 糖果绳已割断且未进嘴时，若与圆木盘重叠则沿法向推出到接触面，并沿圆木盘运动方向施加法向速度与少量切向拖拽；
   * 上程圆木盘从右下顶糖沿叶向左上，回程向右下移动时把左侧糖果向右推，到顶端后糖果自然从左侧滚落。
   */
  private pushCarrierCandyByLog(): void {
    const roto = this.roto;
    if (!roto || roto.mode !== 'carrier') return;
    if (!roto.carrierCandyRopeCut || this.candyEaten) return;
    if (roto.carrierCandyDropped) return;
    const c = this.candy;
    const dx = c.x - roto.logX;
    const dy = c.y - roto.logY;
    const dist = Math.hypot(dx, dy);
    const contact = roto.logR + 12;
    if (dist >= contact || dist <= 0.001) return;
    const nx = dx / dist;
    const ny = dy / dist;
    // 沿法向推出到接触面，保持糖果独立（不放到圆木盘中心）
    c.x = roto.logX + nx * contact;
    c.y = roto.logY + ny * contact;
    // 相对法向压入速度：圆木盘运动方向推动糖果
    const vn = (roto.logVx - c.vx) * nx + (roto.logVy - c.vy) * ny;
    if (vn > 0) {
      c.vx += nx * vn;
      c.vy += ny * vn;
    }
    // 少量切向拖拽：让糖果在圆木盘缘稳定被顶着移动而不粘死
    const tx = -ny;
    const ty = nx;
    const vtLog = roto.logVx * tx + roto.logVy * ty;
    const vtCandy = c.vx * tx + c.vy * ty;
    c.vx += tx * (vtLog - vtCandy) * 0.25;
    c.vy += ty * (vtLog - vtCandy) * 0.25;
  }

  private updateRoto(h: number): void {
    const roto = this.roto;
    if (!roto) return;
    if (roto.mode === 'carrier') {
      roto.carrierCandyRollOffT = Math.max(0, roto.carrierCandyRollOffT - h);
      const path = roto.carrierPath;
      const p0 = path[0] ?? { x: roto.x, y: roto.y };
      const p1 = path[1] ?? { x: (p0.x + roto.carrierEndX) / 2, y: (p0.y + roto.carrierEndY) / 2 };
      const p2 = path[2] ?? { x: roto.carrierEndX, y: roto.carrierEndY };
      const prevLogX = roto.logX;
      const prevLogY = roto.logY;
      const carryDx = roto.logCarryDx;
      const endPause = 0.2;
      if (roto.state === 'wait') {
        roto.x = p0.x;
        roto.y = p0.y;
        if (roto.carrierLogFalling && !roto.logHeld) {
          roto.carrierLogVy += GRAVITY * h;
          roto.logY += roto.carrierLogVy * h;
          roto.logX += (roto.x + carryDx - roto.logX) * Math.min(1, h * 6);
          roto.logRot += h * 1.5;
          if (roto.logY >= roto.y + roto.logCarryDy) {
            roto.logX = roto.x + carryDx;
            roto.logY = roto.y + roto.logCarryDy;
            roto.logHeld = true;
            roto.carrierLogFalling = false;
            roto.carrierLogVy = 0;
            roto.state = 'carry';
            roto.carrierT = 0;
            roto.carrierPauseT = 0;
            roto.carrying = true;
            roto.toFlying = false;
            this.sfx.play('bounce');
          }
        }
      } else if (roto.state === 'carry') {
        if (roto.carrierT < 1) {
          roto.carrierT = Math.min(1, roto.carrierT + h / Math.max(0.05, roto.carrierFlySec));
        }
        const e = roto.carrierT * roto.carrierT * (3 - 2 * roto.carrierT);
        const u = 1 - e;
        roto.x = u * u * p0.x + 2 * u * e * p1.x + e * e * p2.x;
        roto.y = u * u * p0.y + 2 * u * e * p1.y + e * e * p2.y;
        if (roto.carrierT >= 1) {
          roto.x = roto.carrierEndX;
          roto.y = roto.carrierEndY;
          roto.carrierPauseT += h;
          if (roto.carrierPauseT >= endPause) {
            roto.state = 'return';
            roto.carrierT = 0;
            roto.carrierPauseT = 0;
          }
        }
      } else if (roto.state === 'return') {
        if (roto.carrierT < 1) {
          roto.carrierT = Math.min(1, roto.carrierT + h / Math.max(0.05, roto.carrierReturnSec));
        }
        const e = roto.carrierT * roto.carrierT * (3 - 2 * roto.carrierT);
        roto.x = p2.x + (p0.x - p2.x) * e;
        roto.y = p2.y + (p0.y - p2.y) * e;
        if (roto.carrierT >= 1) {
          roto.x = p0.x;
          roto.y = p0.y;
          roto.carrierPauseT += h;
          if (roto.carrierPauseT >= endPause) {
            roto.state = 'carry';
            roto.carrierT = 0;
            roto.carrierPauseT = 0;
          }
        }
      } else {
        // 兼容旧状态（done 等）：回到起点并重新进入巡回
        roto.x = p0.x;
        roto.y = p0.y;
        roto.state = 'carry';
        roto.carrierT = 0;
        roto.carrierPauseT = 0;
      }
      // 圆木盘全程可见（不设置 carrierLogGone），随 Roto 偏移保持 logHeld
      if (roto.logHeld) {
        roto.logX = roto.x + carryDx;
        roto.logY = roto.y + roto.logCarryDy;
        roto.logRot += h * 2.4;
      }
      // 记录本帧圆木盘速度（位置差分，首帧 0），供糖果运动学推挤使用
      if (h > 1e-6) {
        roto.logVx = (roto.logX - prevLogX) / h;
        roto.logVy = (roto.logY - prevLogY) / h;
      } else {
        roto.logVx = 0;
        roto.logVy = 0;
      }
      // 1-13 carrier：一次性顶端轻推（可选辅助；仅当糖果在圆木盘附近且尚未推过时触发一次）
      const rdef = this.level.roto;
      const candy = this.candy;
      if (
        roto.state === 'carry' &&
        roto.carrierT >= (rdef?.carrierDropT ?? 0.8) &&
        !roto.carrierCandyDropped &&
        roto.carrierCandyRopeCut &&
        !this.candyEaten
      ) {
        const nearLog =
          Math.hypot(candy.x - roto.logX, candy.y - roto.logY) <=
          roto.logR + CANDY_RADIUS + 60;
        if (nearLog) {
          candy.vx = rdef?.carrierDropVx ?? -230;
          candy.vy = rdef?.carrierDropVy ?? -20;
          roto.carrierCandyDropped = true;
          roto.carrierCandyRollOffT = 0.35;
        }
      }
      roto.omX = this.mouth.x;
      roto.omY = this.mouth.y;
      roto.omVx = 0;
      roto.omVy = 0;
      return;
    }
    roto.y = roto.trackY + roto.bodyOffsetY;
    if (roto.mode === 'candy') {
      // 1-11：携带/空载都沿轨道往返；携带时糖果由 stepPhysics 同步到正下方
      roto.x += roto.dir * roto.speed * h;
      if (roto.x >= roto.trackX2) {
        roto.x = roto.trackX2;
        roto.dir = -1;
      } else if (roto.x <= roto.trackX1) {
        roto.x = roto.trackX1;
        roto.dir = 1;
      }
      if (roto.carrying) {
        roto.omX = roto.x + roto.candyDx;
        roto.omY = roto.y + roto.candyDy;
      } else {
        roto.omX = this.candy.x;
        roto.omY = this.candy.y;
      }
      return;
    }
    if (roto.state === 'wait') {
      roto.omX = roto.omStartX;
      roto.omY = roto.omStartY;
      roto.waitT += h;
      if (roto.waitT >= roto.waitSec) {
        roto.state = 'leap';
        roto.leapT = 0;
        roto.omVx = 0;
        roto.omVy = 0;
      }
    } else if (roto.state === 'leap') {
      roto.leapT = Math.min(1, roto.leapT + h / Math.max(0.05, roto.leapSec));
      const t = roto.leapT;
      const tx = roto.x + roto.omNomDx;
      const ty = roto.y + roto.omNomDy;
      const ease = t * t * (3 - 2 * t);
      roto.omX = roto.omStartX + (tx - roto.omStartX) * ease;
      roto.omY = roto.omStartY + (ty - roto.omStartY) * ease - Math.sin(Math.PI * t) * 70;
      if (roto.leapT >= 1) {
        roto.state = 'fly';
        roto.carrying = true;
        roto.dir = 1;
        roto.omX = tx;
        roto.omY = ty;
      }
    } else {
      // fly：携带或已投放后 Roto 继续沿轨道往返巡逻
      roto.x += roto.dir * roto.speed * h;
      if (roto.x >= roto.trackX2) {
        roto.x = roto.trackX2;
        roto.dir = -1;
      } else if (roto.x <= roto.trackX1) {
        roto.x = roto.trackX1;
        roto.dir = 1;
      }
      if (roto.carrying) {
        roto.omX = roto.x + roto.omNomDx;
        roto.omY = roto.y + roto.omNomDy;
      }
    }
    if (roto.omFalling && !roto.carryFromStart) {
      roto.omVy += GRAVITY * h;
      roto.omX += roto.omVx * h;
      roto.omY += roto.omVy * h;
    }
  }

  // ---------- 1-12 动态圆木链 + 团仔下落 ----------

  /** 1-12：圆木链重力/积分 + 链节约束 + 圆木盘碰撞 + 团仔下落/碰撞 */
  private updateLogChains(h: number): void {
    const roto = this.roto;
    if (!roto) return;
    if (roto.carrying && !roto.omFalling) {
      roto.omX = roto.x + roto.omNomDx;
      roto.omY = roto.y + roto.omNomDy;
      roto.omVx = 0;
      roto.omVy = 0;
      // 携带期间若玩家已划断链绳，链仍要垂落；未激活则无需模拟
      if (!this.chainsActive) return;
    } else if (!this.chainsActive && !roto.omFalling) {
      return;
    }

    // 1. 圆木盘：重力 + 阻尼 + 积分
    const air = Math.exp(-CHAIN_LOG_AIR * h);
    for (const chain of this.logChains) {
      if (!chain.active) continue;
      for (const log of chain.logs) {
        log.vy += GRAVITY * h;
        log.vx *= air;
        log.vy *= air;
        const sp2 = log.vx * log.vx + log.vy * log.vy;
        if (sp2 > CHAIN_LOG_MAX_SPEED * CHAIN_LOG_MAX_SPEED) {
          const inv = CHAIN_LOG_MAX_SPEED / Math.sqrt(sp2);
          log.vx *= inv;
          log.vy *= inv;
        }
        log.x += log.vx * h;
        log.y += log.vy * h;
        log.rot += (log.vx * h) / Math.max(20, log.r);
      }
    }

    // 2. 团仔下落积分（保留少量水平速度）
    if (roto.omFalling) {
      roto.omVy += GRAVITY * h;
      const omAir = Math.exp(-(this.level.airDamping ?? 0.05) * h);
      roto.omVx *= omAir;
      roto.omVy *= omAir;
      roto.omX += roto.omVx * h;
      roto.omY += roto.omVy * h;
    }
    this.omOnBowl = false;

    // 3. 约束与碰撞迭代（半链刚性链节 + 圆木盘/叶片/团仔碰撞；1-12 团仔不碰圆木盘）
    for (let iter = 0; iter < CHAIN_SOLVE_ITERS; iter++) {
      this.solveLogChains();
      this.collideChainLogPairs();
      for (const chain of this.logChains) {
        if (!chain.active) continue;
        for (const log of chain.logs) {
          this.collideChainLogAnchors(log);
          this.collideChainLogLeaf(log, h);
        }
      }
      if (roto.omFalling) {
        this.collideOmNomChainLogs(h);
        this.collideOmNomLeaves(h);
      }
    }
    this.solveLogChains();

    // 4. 碗叶上停稳计时（远离糖果时触发失败；靠近糖果由 checkStarsAndOutcome 先判吃糖）
    if (roto.omFalling) {
      const sp = Math.hypot(roto.omVx, roto.omVy);
      if (this.omOnBowl && sp < 80) this.omSettleTime += h;
      else if (!this.omOnBowl || sp > 140) this.omSettleTime = 0;
    }
  }

  private solveLogChains(): void {
    for (const chain of this.logChains) {
      if (!chain.active) continue;
      const logs = chain.logs;
      const n = logs.length;
      if (n === 0) continue;
      // 已割断的段不约束，未割断的段照常保持链节长度（支持任意段割断）
      for (let s = 0; s <= n; s++) {
        if (chain.cutSegments[s]) continue;
        const rest = chain.linkLen[s] ?? 0;
        if (rest <= 0) continue;
        let ax: number;
        let ay: number;
        let bx: number;
        let by: number;
        let aLog: ChainLogRuntime | null = null;
        let bLog: ChainLogRuntime | null = null;
        if (s === 0) {
          ax = chain.ax;
          ay = chain.ay;
          bLog = logs[0];
          bx = bLog.x;
          by = bLog.y;
        } else if (s === n) {
          aLog = logs[n - 1];
          ax = aLog.x;
          ay = aLog.y;
          bx = chain.bx;
          by = chain.by;
        } else {
          aLog = logs[s - 1];
          ax = aLog.x;
          ay = aLog.y;
          bLog = logs[s];
          bx = bLog.x;
          by = bLog.y;
        }
        const dx = bx - ax;
        const dy = by - ay;
        const dist = Math.hypot(dx, dy);
        if (dist <= rest || dist < 1e-6) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const invA = aLog ? 1 : 0;
        const invB = bLog ? 1 : 0;
        const invSum = invA + invB;
        if (invSum <= 0) continue;
        const corr = ((dist - rest) * CHAIN_LINK_SOFT) / invSum;
        if (aLog) {
          aLog.x += nx * corr * invA;
          aLog.y += ny * corr * invA;
        }
        if (bLog) {
          bLog.x -= nx * corr * invB;
          bLog.y -= ny * corr * invB;
        }
        const avx = aLog ? aLog.vx : 0;
        const avy = aLog ? aLog.vy : 0;
        const bvx = bLog ? bLog.vx : 0;
        const bvy = bLog ? bLog.vy : 0;
        const vn = (bvx - avx) * nx + (bvy - avy) * ny;
        if (vn > 0) {
          const j = vn / invSum;
          if (aLog) {
            aLog.vx += nx * j * invA;
            aLog.vy += ny * j * invA;
          }
          if (bLog) {
            bLog.vx -= nx * j * invB;
            bLog.vy -= ny * j * invB;
          }
        }
      }
    }
  }

  /** 圆木盘之间互撞（6 个盘同场景，简单圆碰撞分离） */
  private collideChainLogPairs(): void {
    const all: ChainLogRuntime[] = [];
    for (const chain of this.logChains) {
      if (!chain.active) continue;
      for (const log of chain.logs) all.push(log);
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = dx / d;
          ny = dy / d;
        }
        const pen = (minD - d) * 0.5;
        a.x -= nx * pen;
        a.y -= ny * pen;
        b.x += nx * pen;
        b.y += ny * pen;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const j = (-(1 + LOG_REST) * vn) * 0.5;
          a.vx -= nx * j;
          a.vy -= ny * j;
          b.vx += nx * j;
          b.vy += ny * j;
        }
      }
    }
  }

  /** 圆木盘 vs 固定锚点灌木（静态圆，避免半链垂落时压在锚点灌木上） */
  private collideChainLogAnchors(log: ChainLogRuntime): void {
    for (const chain of this.logChains) {
      for (const [ax, ay] of [
        [chain.ax, chain.ay],
        [chain.bx, chain.by],
      ] as const) {
        const dx = log.x - ax;
        const dy = log.y - ay;
        const minD = log.r + 24;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = dx / d;
          ny = dy / d;
        }
        log.x = ax + nx * minD;
        log.y = ay + ny * minD;
        const vn = log.vx * nx + log.vy * ny;
        if (vn < 0) {
          log.vx -= nx * vn;
          log.vy -= ny * vn;
        }
      }
    }
  }

  /** 圆木盘 vs 叶片/碗叶（低回弹 + 摩擦） */
  private collideChainLogLeaf(log: ChainLogRuntime, h: number): void {
    for (const s of this.leafSegs) {
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const lenSq = dx * dx + dy * dy;
      let t = 0;
      if (lenSq > 1e-9) t = clamp(((log.x - s.ax) * dx + (log.y - s.ay) * dy) / lenSq, 0, 1);
      const qx = s.ax + dx * t;
      const qy = s.ay + dy * t;
      const ex = log.x - qx;
      const ey = log.y - qy;
      const minD = log.r + s.r;
      const d2 = ex * ex + ey * ey;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = ex / d;
        ny = ey / d;
      }
      log.x = qx + nx * minD;
      log.y = qy + ny * minD;
      const vn = log.vx * nx + log.vy * ny;
      if (vn < 0) {
        log.vx -= nx * vn * (1 + LEAF_REST);
        log.vy -= ny * vn * (1 + LEAF_REST);
      }
      const tx = -ny;
      const ty = nx;
      const vt = log.vx * tx + log.vy * ty;
      const k = 1 - Math.exp(-LOG_FRICTION * h);
      log.vx -= tx * vt * k;
      log.vy -= ty * vt * k;
    }
  }

  /** 团仔 vs 圆木盘：圆-圆碰撞，圆木盘被推开为主、低回弹低摩擦（1-10 团仔能撞开链让路） */
  private collideOmNomChainLogs(h: number): void {
    const roto = this.roto;
    if (!roto || !roto.omFalling) return;
    const invOm = 1;
    for (const chain of this.logChains) {
      // 未激活链（完整 W）的圆木盘视为不可推动的静态圆：挡住团仔，必须先划断链绳
      const invLog = chain.active ? CHAIN_OM_INV_LOG : 0;
      const invSum = invOm + invLog;
      for (const log of chain.logs) {
        const dx = roto.omX - log.x;
        const dy = roto.omY - log.y;
        const minD = OM_NOM_RADIUS + log.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (d > 1e-6) {
          nx = dx / d;
          ny = dy / d;
        }
        const pen = minD - d;
        roto.omX += nx * pen * (invOm / invSum);
        roto.omY += ny * pen * (invOm / invSum);
        if (invLog > 0) {
          log.x -= nx * pen * (invLog / invSum);
          log.y -= ny * pen * (invLog / invSum);
        }
        const vn = (roto.omVx - log.vx) * nx + (roto.omVy - log.vy) * ny;
        if (vn < 0) {
          const j = (-(1 + CHAIN_OM_REST) * vn) / invSum;
          roto.omVx += nx * j * invOm;
          roto.omVy += ny * j * invOm;
          if (invLog > 0) {
            log.vx -= nx * j * invLog;
            log.vy -= ny * j * invLog;
          }
        }
        const tx = -ny;
        const ty = nx;
        const rvt = (roto.omVx - log.vx) * tx + (roto.omVy - log.vy) * ty;
        const k = 1 - Math.exp(-CHAIN_OM_FRICTION * h);
        const jt = (-rvt * k) / invSum;
        roto.omVx += tx * jt * invOm;
        roto.omVy += ty * jt * invOm;
        if (invLog > 0) {
          log.vx -= tx * jt * invLog;
          log.vy -= ty * jt * invLog;
        }
      }
    }
  }

  /** 团仔 vs 碗叶：落上碗叶后高摩擦停住（远离糖果会触发停稳失败） */
  private collideOmNomLeaves(h: number): void {
    const roto = this.roto;
    if (!roto || !roto.omFalling) return;
    for (const s of this.leafSegs) {
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const lenSq = dx * dx + dy * dy;
      let t = 0;
      if (lenSq > 1e-9) t = clamp(((roto.omX - s.ax) * dx + (roto.omY - s.ay) * dy) / lenSq, 0, 1);
      const qx = s.ax + dx * t;
      const qy = s.ay + dy * t;
      const ex = roto.omX - qx;
      const ey = roto.omY - qy;
      const minD = OM_NOM_RADIUS + s.r;
      const d2 = ex * ex + ey * ey;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = ex / d;
        ny = ey / d;
      }
      roto.omX = qx + nx * minD;
      roto.omY = qy + ny * minD;
      this.omOnBowl = true;
      const vn = roto.omVx * nx + roto.omVy * ny;
      if (vn < 0) {
        roto.omVx -= nx * vn * (1 + LEAF_REST);
        roto.omVy -= ny * vn * (1 + LEAF_REST);
      }
      const tx = -ny;
      const ty = nx;
      const vt = roto.omVx * tx + roto.omVy * ty;
      const friction = this.level.leafFriction ?? LEAF_FRICTION;
      const k = 1 - Math.exp(-friction * h);
      roto.omVx -= tx * vt * k;
      roto.omVy -= ty * vt * k;
    }
  }

  private collideAnchorBalloons(): void {
    const c = this.candy;
    for (let i = 0; i < this.balloons.length; i++) {
      const b = this.balloons[i];
      if (!b.alive || b.attach !== 'anchor') continue;
      const dx = c.x - b.x;
      const dy = c.y - b.y;
      const minD = b.radius + CANDY_RADIUS;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = dx / d;
        ny = dy / d;
      }
      c.x = b.x + nx * minD;
      c.y = b.y + ny * minD;
      const vn = c.vx * nx + c.vy * ny;
      const cd = this.balloonCooldowns[i] ?? 0;
      if (cd > 0) {
        if (vn < 0) {
          c.vx -= nx * vn;
          c.vy -= ny * vn;
        }
      } else if (vn < 0) {
        const rest = this.level.balloons?.[i]?.rest ?? this.level.anchorRest ?? ANCHOR_REST;
        const bounce = Math.max(-vn * rest, ANCHOR_MIN_BOUNCE);
        c.vx += nx * (bounce - vn);
        c.vy += ny * (bounce - vn);
        this.balloonCooldowns[i] = BALLOON_COOLDOWN;
        this.spawnPegBurst(b.x + nx * b.radius, b.y + ny * b.radius);
        this.sfx.play('bounce');
      }
    }
  }

  private collideLeaves(h: number): void {
    if (this.roto && this.roto.mode === 'carrier' && this.roto.carrierCandyRollOffT > 0) return;
    const c = this.candy;
    for (const s of this.leafSegs) {
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const lenSq = dx * dx + dy * dy;
      let t = 0;
      if (lenSq > 1e-9) {
        t = clamp(((c.x - s.ax) * dx + (c.y - s.ay) * dy) / lenSq, 0, 1);
      }
      const qx = s.ax + dx * t;
      const qy = s.ay + dy * t;
      const ex = c.x - qx;
      const ey = c.y - qy;
      if (s.oneWayTop && (c.y >= qy || c.vy < 0)) continue;
      const minD = CANDY_RADIUS + s.r;
      const d2 = ex * ex + ey * ey;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = ex / d;
        ny = ey / d;
      }
      c.x = qx + nx * minD;
      c.y = qy + ny * minD;
      const vn = c.vx * nx + c.vy * ny;
      if (vn < 0) {
        const rest = s.restitution ?? LEAF_REST;
        c.vx -= nx * vn * (1 + rest);
        c.vy -= ny * vn * (1 + rest);
      }
      const tx = -ny;
      const ty = nx;
      const vt = c.vx * tx + c.vy * ty;
      const segFriction = s.friction ?? this.level.leafFriction ?? LEAF_FRICTION;
      const k = 1 - Math.exp(-segFriction * h);
      c.vx -= tx * vt * k;
      c.vy -= ty * vt * k;
    }
  }

  private collidePlanks(h: number): void {
    const c = this.candy;
    for (const p of this.planks) {
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const L = Math.hypot(dx, dy);
      if (L < 1) continue;
      const ux = dx / L;
      const uy = dy / L;
      const nx = -uy;
      const ny = ux;
      const cx = (p.x1 + p.x2) / 2;
      const cy = (p.y1 + p.y2) / 2;
      const deck = this.deckStates[p.index] ?? null;
      if (deck && deck.mode !== 'two') continue;
      const omega = deck ? deck.omega : p.rotating && p.pivotSide !== 0 ? p.omega : 0;
      const pivotX = deck ? deck.cx : p.pivotX;
      const pivotY = deck ? deck.cy : p.pivotY;
      const pvx = deck ? deck.vx : 0;
      const pvy = deck ? deck.vy : 0;
      if (p.knockdown && !p.knocked && !p.fixed) {
        const rx = c.x - cx;
        const ry = c.y - cy;
        const along = rx * ux + ry * uy;
        const perp = rx * nx + ry * ny;
        const approach = -(c.vx * nx + c.vy * ny);
        // 糖果从木板左侧撞上板身，且法向冲量足够大时触发倾倒
        if (
          perp > 0 &&
          Math.abs(along) <= L / 2 + CANDY_RADIUS &&
          perp <= p.thickness / 2 + CANDY_RADIUS + 3 &&
          approach >= p.knockdown.minSpeed
        ) {
          this.knockPlank(p, approach);
        }
      }
      this.collideCandyOBB(
        cx,
        cy,
        ux,
        uy,
        L / 2,
        p.thickness / 2,
        omega,
        pivotX,
        pivotY,
        PLANK_REST,
        PLANK_FRICTION,
        h,
        pvx,
        pvy,
        deck !== null,
      );
    }
  }

  /** 糖果 vs 静态圆盘木靶：位置修正 + 法向反弹 + 切向摩擦（不可切/不可点） */
  private collideDiscs(h: number): void {
    if (this.discs.length === 0) return;
    const c = this.candy;
    for (let iter = 0; iter < 2; iter++) {
      for (const d of this.discs) {
        const dx = c.x - d.x;
        const dy = c.y - d.y;
        const minD = d.r + CANDY_RADIUS;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const dist = Math.sqrt(d2);
        let nx = 0;
        let ny = -1;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        }
        c.x = d.x + nx * minD;
        c.y = d.y + ny * minD;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          const rest = d.restitution ?? 0.35;
          c.vx -= nx * vn * (1 + rest);
          c.vy -= ny * vn * (1 + rest);
        }
        const tx = -ny;
        const ty = nx;
        const vt = c.vx * tx + c.vy * ty;
        const k = 1 - Math.exp(-(d.friction ?? 0.35) * h);
        c.vx -= tx * vt * k;
        c.vy -= ty * vt * k;
      }
    }
  }

  /** 糖果 vs 有向矩形（木板 / 吊盖木板），omega 非 0 时按绕 pivot 旋转的表面速度耦合 */
  private collideCandyOBB(
    cx: number,
    cy: number,
    ux: number,
    uy: number,
    halfL: number,
    halfT: number,
    omega: number,
    pivotX: number,
    pivotY: number,
    restitution: number,
    friction: number,
    h: number,
    vx = 0,
    vy = 0,
    stickTop = false,
  ): void {
    const c = this.candy;
    const nx = -uy;
    const ny = ux;
    const rx = c.x - cx;
    const ry = c.y - cy;
    const along = rx * ux + ry * uy;
    const perp = rx * nx + ry * ny;
    const qa = clamp(along, -halfL, halfL);
    const qb = clamp(perp, -halfT, halfT);
    const da = along - qa;
    const db = perp - qb;
    const distSq = da * da + db * db;
    const topContact = stickTop && perp < -halfT && Math.abs(along) <= halfL + 4;
    const dist = Math.sqrt(distSq);
    if (distSq >= CANDY_RADIUS * CANDY_RADIUS) {
      if (!(topContact && dist < CANDY_RADIUS + DECK_STICK_GAP)) return;
    }
    let push: number;
    let na = 0;
    let nb = 0;
    if (distSq > 1e-8) {
      na = da / dist;
      nb = db / dist;
      push = CANDY_RADIUS - dist;
    } else {
      const penTop = perp + halfT;
      const penBottom = halfT - perp;
      const penLeft = along + halfL;
      const penRight = halfL - along;
      const minPen = Math.min(penTop, penBottom, penLeft, penRight);
      if (minPen === penTop) {
        na = 0;
        nb = -1;
        push = penTop + CANDY_RADIUS;
      } else if (minPen === penBottom) {
        na = 0;
        nb = 1;
        push = penBottom + CANDY_RADIUS;
      } else if (minPen === penLeft) {
        na = -1;
        nb = 0;
        push = penLeft + CANDY_RADIUS;
      } else {
        na = 1;
        nb = 0;
        push = penRight + CANDY_RADIUS;
      }
    }
    const wx = ux * na + nx * nb;
    const wy = uy * na + ny * nb;
    c.x += wx * push;
    c.y += wy * push;

    const qx = cx + ux * qa + nx * qb;
    const qy = cy + uy * qa + ny * qb;
    const vpx = vx - omega * (qy - pivotY);
    const vpy = vy + omega * (qx - pivotX);

    let rvx = c.vx - vpx;
    let rvy = c.vy - vpy;
    const vn = rvx * wx + rvy * wy;
    if (vn < 0) {
      const e = stickTop && vn > -40 ? 0 : restitution;
      const j = -(1 + e) * vn;
      c.vx += wx * j;
      c.vy += wy * j;
    } else if (topContact && vn > 0) {
      // 托板过渡时让糖果贴住板面（木板下落时不被甩离/穿透）
      c.vx -= wx * vn;
      c.vy -= wy * vn;
    }
    const tx = -wy;
    const ty = wx;
    rvx = c.vx - vpx;
    rvy = c.vy - vpy;
    const vt = rvx * tx + rvy * ty;
    const k = 1 - Math.exp(-friction * h);
    c.vx -= tx * vt * k;
    c.vy -= ty * vt * k;
  }

  private collideCovers(h: number): void {
    for (const cover of this.covers) {
      if (!cover.active || cover.falling || cover.knocked) continue;
      const b = cover.board;
      const c = this.candy;
      const ldx = c.x - cover.log.x;
      const ldy = c.y - cover.log.y;
      const hitR = cover.log.r + CANDY_RADIUS + 6;
      if (ldx * ldx + ldy * ldy <= hitR * hitR) {
        // 糖果从右侧摆来撞落圆木墩：木墩向左滚落，木板随后被气球拉起；气球本身不破
        cover.knocked = true;
        cover.liftT = 0;
        cover.logVx = COVER_LOG_KNOCK_VX;
        cover.logVy = COVER_LOG_KNOCK_VY;
        cover.logSpin = -7.5;
        continue;
      }
      this.collideCandyOBB(
        (b.x1 + b.x2) / 2,
        b.y1,
        1,
        0,
        (b.x2 - b.x1) / 2,
        b.thickness / 2,
        0,
        0,
        0,
        0.05,
        0.8,
        h,
      );
    }
  }

  /** 气球被叶片 / 木板 / 吊盖板 / 圆盘挡住（动态与锚定气球共用；1-7 关闭） */
  private collideBalloonGeometry(b: BalloonRuntime, h: number): void {
    let x = b.x;
    let y = b.y;
    const leafR = b.radius * (this.level.balloonLeafRadiusScale ?? 1);
    for (const s of this.balloonLeafSegs) {
      if (s.oneWayTop) continue;
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const lenSq = dx * dx + dy * dy;
      let t = 0;
      if (lenSq > 1e-9) {
        t = clamp(((x - s.ax) * dx + (y - s.ay) * dy) / lenSq, 0, 1);
      }
      const qx = s.ax + dx * t;
      const qy = s.ay + dy * t;
      const ex = x - qx;
      const ey = y - qy;
      const minD = leafR + s.r;
      const d2 = ex * ex + ey * ey;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = ex / d;
        ny = ey / d;
      }
      x = qx + nx * minD;
      y = qy + ny * minD;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= nx * vn;
        b.vy -= ny * vn;
      }
      const leafFriction = this.level.balloonLeafFriction ?? 0;
      if (leafFriction > 0) {
        const tx = -ny;
        const ty = nx;
        const vt = b.vx * tx + b.vy * ty;
        const k = 1 - Math.exp(-leafFriction * h);
        b.vx -= tx * vt * k;
        b.vy -= ty * vt * k;
      }
    }
    for (const p of this.planks) {
      // 脚本旋转/下落的木板不扫推锚定气球（1-8 托举木板下落时气球柱保持原位，避免被刚性木板扫飞）
      if (p.rotating || p.falling) continue;
      const ballR = b.radius * 0.9;
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const L = Math.hypot(dx, dy);
      if (L < 1) continue;
      const ux = dx / L;
      const uy = dy / L;
      const nx = -uy;
      const ny = ux;
      const cx = (p.x1 + p.x2) / 2;
      const cy = (p.y1 + p.y2) / 2;
      const rx = x - cx;
      const ry = y - cy;
      const along = rx * ux + ry * uy;
      const perp = rx * nx + ry * ny;
      const halfL = L / 2;
      const halfT = p.thickness / 2;
      const qa = clamp(along, -halfL, halfL);
      const qb = clamp(perp, -halfT, halfT);
      const da = along - qa;
      const db = perp - qb;
      const d2 = da * da + db * db;
      if (d2 >= ballR * ballR) continue;
      let push: number;
      let na = 0;
      let nb = 0;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        na = da / d;
        nb = db / d;
        push = ballR - d;
      } else {
        const penTop = perp + halfT;
        const penBottom = halfT - perp;
        const penLeft = along + halfL;
        const penRight = halfL - along;
        const minPen = Math.min(penTop, penBottom, penLeft, penRight);
        if (minPen === penTop) {
          na = 0;
          nb = -1;
          push = penTop + ballR;
        } else if (minPen === penBottom) {
          na = 0;
          nb = 1;
          push = penBottom + ballR;
        } else if (minPen === penLeft) {
          na = -1;
          nb = 0;
          push = penLeft + ballR;
        } else {
          na = 1;
          nb = 0;
          push = penRight + ballR;
        }
      }
      const wx = ux * na + nx * nb;
      const wy = uy * na + ny * nb;
      x += wx * push;
      y += wy * push;
      // 旋转/下落木板的接触点表面速度（气球被木板推开/带动，而不是被木板穿过）
      const qx = cx + ux * qa + nx * qb;
      const qy = cy + uy * qa + ny * qb;
      let vpx = 0;
      let vpy = 0;
      if (p.falling) {
        vpx = p.fallVx;
        vpy = p.fallVy;
      } else if (p.rotating && p.pivotSide !== 0) {
        vpx = -p.omega * (qy - p.pivotY);
        vpy = p.omega * (qx - p.pivotX);
      }
      const rvx = b.vx - vpx;
      const rvy = b.vy - vpy;
      const vn = rvx * wx + rvy * wy;
      if (vn < 0) {
        b.vx -= wx * vn;
        b.vy -= wy * vn;
      }
    }
    for (const cover of this.covers) {
      if (!cover.active || cover.falling) continue;
      const bd = cover.board;
      const minX = bd.x1;
      const maxX = bd.x2;
      const minY = bd.y1 - bd.thickness / 2;
      const maxY = bd.y1 + bd.thickness / 2;
      const qx = clamp(x, minX, maxX);
      const qy = clamp(y, minY, maxY);
      const ex = x - qx;
      const ey = y - qy;
      const d2 = ex * ex + ey * ey;
      if (d2 >= b.radius * b.radius) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = ex / d;
        ny = ey / d;
      }
      const push = b.radius - d;
      x += nx * push;
      y += ny * push;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= nx * vn;
        b.vy -= ny * vn;
      }
    }
    for (const d of this.discs) {
      const dx = x - d.x;
      const dy = y - d.y;
      const minD = b.radius + d.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const dist = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      }
      x = d.x + nx * minD;
      y = d.y + ny * minD;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        const rest = d.restitution ?? 0.35;
        b.vx -= nx * vn * (1 + rest);
        b.vy -= ny * vn * (1 + rest);
      }
    }
    b.x = x;
    b.y = y;
  }

  private checkCoverTouch(): void {
    // 第 40 轮：按原版 1-9，糖果摆荡经过气球不会把气球撞破；只保留玩家点按气球的旧交互
  }

  private collectStars(x: number, y: number, pickRadius?: number): void {
    const pickR = pickRadius ?? this.level.starRadius ?? STAR_PICK_RADIUS;
    const pickSq = pickR * pickR;
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      if (star.collected) continue;
      const dx = x - star.x;
      const dy = y - star.y;
      if (dx * dx + dy * dy > pickSq) continue;
      star.collected = true;
      this.sceneCollected += 1;
      const key = `${this.level.id}:${i}`;
      let gained = false;
      if (!this.scoredStars.has(key)) {
        this.scoredStars.add(key);
        this.score += 100;
        this.ctx.setScore(this.score);
        gained = true;
      }
      this.spawnStarBurst(star.x, star.y);
      if (gained) this.spawnFloatText('+100', star.x, star.y - 16);
      this.sfx.play('star', Math.min(2, this.sceneCollected - 1));
      this.updateHud();
    }
  }

  private collectClovers(x: number, y: number): void {
    const pickR = 62;
    const pickSq = pickR * pickR;
    for (const clover of this.clovers) {
      if (clover.collected) continue;
      const dx = x - clover.x;
      const dy = y - clover.y;
      if (dx * dx + dy * dy > pickSq) continue;
      clover.collected = true;
      this.spawnFloatText('四叶草', clover.x, clover.y - 16);
      this.updateHud();
    }
  }

  private checkStarsAndOutcome(): void {
    const roto = this.roto;
    if (roto && roto.mode === 'omNom' && roto.carryFromStart) {
      // 1-12：携带巡逻期间不收星；松开后团仔不与垂挂圆木盘碰撞、直落穿星，落点与糖果距离 ≤ dropRadius 就吃糖过关。
      // 不限制释放点在轨道的位置：右端（x≥775）松开水平飘出碗沿 → 距糖 > dropRadius → fail('ground')。
      if (roto.carrying && !roto.omFalling) return;
      if (!roto.omFalling) return;
      const ox = roto.omX;
      const oy = roto.omY;
      this.collectStars(ox, oy);
      const cdx = ox - roto.candyX;
      const cdy = oy - roto.candyY;
      const d2 = cdx * cdx + cdy * cdy;
      if (d2 <= roto.dropRadius * roto.dropRadius) {
        roto.omX = roto.candyX;
        roto.omY = roto.candyY;
        roto.omFalling = false;
        roto.leaving = true;
        this.candyEaten = true;
        this.win();
        return;
      }
      if (oy > 915 || ox < OUT_LEFT || ox > OUT_RIGHT) {
        this.fail(oy > 915 ? 'ground' : 'out');
        return;
      }
      if (this.omOnBowl && d2 > (roto.dropRadius + 10) * (roto.dropRadius + 10)) {
        this.fail('ground');
        return;
      }
      if (this.omSettleTime >= CHAIN_SETTLE_TIME) {
        this.fail('ground');
        return;
      }
      if (this.omReleaseTime >= 0 && this.physicsTime - this.omReleaseTime > CHAIN_RELEASE_TIMEOUT) {
        this.fail('ground');
      }
      return;
    }
    if (roto && roto.mode === 'candy') {
      // 1-11：携带时只收星（不判嘴/失败）；松开后走下方正常糖果判定
      if (roto.carrying) {
        this.collectStars(this.candy.x, this.candy.y);
        this.collectClovers(this.candy.x, this.candy.y);
        return;
      }
    } else if (roto && roto.mode === 'omNom') {
      // 1-10：悬挂携带时由团仔实体位置自动收星；投放后下落收剩余星并判定进碗/落地
      if (roto.carrying && !roto.omFalling) {
        this.collectStars(roto.omX, roto.omY);
        return;
      }
      if (!roto.omFalling) return;
      const ox = roto.omX;
      const oy = roto.omY;
      this.collectStars(ox, oy);
      const cdx = ox - roto.candyX;
      const cdy = oy - roto.candyY;
      if (cdx * cdx + cdy * cdy <= roto.dropRadius * roto.dropRadius) {
        roto.omX = roto.candyX;
        roto.omY = roto.candyY;
        roto.omFalling = false;
        roto.leaving = true;
        this.win();
        return;
      }
      if (oy > 815 || ox < OUT_LEFT || ox > OUT_RIGHT) {
        this.fail('ground');
      }
      return;
    }

    const c = this.candy;
    this.collectStars(c.x, c.y);
    this.collectClovers(c.x, c.y);
    if (this.level.mouthMotion?.collectStars) this.collectStars(this.mouth.x, this.mouth.y, this.mouth.r + 20);
    for (const e of this.extraCandies) {
      this.collectStars(e.x, e.y);
      this.collectClovers(e.x, e.y);
    }

    // 1-11：下绳 rope1 未切时糖果仍挂在绳上摆荡，不允许进嘴过关（嘴判定半径放宽后避免绕绳自动过关）
    const mouthLocked =
      !!roto &&
      roto.mode === 'candy' &&
      this.ropes.length > 1 &&
      !this.ropes[1].cut;
    const mouthR = this.level.mouthRadius ?? MOUTH_RADIUS;
    if (!mouthLocked) {
      const mdx = c.x - this.mouth.x;
      const mdy = c.y - this.mouth.y;
      if (mdx * mdx + mdy * mdy <= mouthR * mouthR) {
        if (roto && roto.mode === 'carrier') this.candyEaten = true;
        this.win();
        return;
      }
      for (const e of this.extraCandies) {
        const edx = e.x - this.mouth.x;
        const edy = e.y - this.mouth.y;
        if (edx * edx + edy * edy <= mouthR * mouthR) {
          this.win();
          return;
        }
      }
    }
    if (c.y + CANDY_RADIUS >= GROUND_Y) {
      this.fail('ground');
      return;
    }
    if (c.x < OUT_LEFT || c.x > OUT_RIGHT || c.y < OUT_TOP) {
      this.fail('out');
    }
  }

  // ---------- 特效 / 视图 ----------

  private updateEffects(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const gravity = p.kind === 2 ? 760 : p.kind === 1 ? 420 : 260;
      p.vy += gravity * dt;
      p.vx *= 1 - 0.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }

    for (const f of this.floats) {
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        continue;
      }
      f.y -= 38 * dt;
    }

    for (let i = this.remnants.length - 1; i >= 0; i--) {
      const r = this.remnants[i];
      r.age += dt;
      if (r.age >= r.maxAge) this.remnants.splice(i, 1);
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const point = this.trail[i];
      point.age += dt;
      if (point.age >= TRAIL_LIFE) this.trail.splice(i, 1);
    }

    for (const b of this.balloons) {
      if (b.pop > 0) b.pop = Math.max(0, b.pop - dt / 0.3);
    }
    for (const cover of this.covers) {
      if (cover.pop > 0) cover.pop = Math.max(0, cover.pop - dt / 0.3);
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt / SHAKE_TIME);
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt / FLASH_TIME);
      if (this.flash === 0) this.flashKind = 'none';
    }
    if (this.mouthEat > 0) this.mouthEat = Math.max(0, this.mouthEat - dt / 0.65);

    const targetRot = clamp(this.candy.vx / 1400, -1, 1) * 0.35;
    this.candy.rot += (targetRot - this.candy.rot) * Math.min(1, dt * 10);
  }

  private spawnParticle(
    kind: 0 | 1 | 2,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: number,
  ): void {
    let index = this.particleCursor % this.particles.length;
    for (let i = 0; i < this.particles.length; i++) {
      const candidate = (this.particleCursor + i) % this.particles.length;
      if (!this.particles[candidate].active) {
        index = candidate;
        break;
      }
    }
    const p = this.particles[index];
    this.particleCursor = (index + 1) % this.particles.length;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.rot = Math.random() * Math.PI * 2;
    p.vr = (Math.random() - 0.5) * 12;
    p.color = color;
  }

  private spawnFloatText(text: string, x: number, y: number): void {
    let target = this.floats[0];
    for (const f of this.floats) {
      if (!f.active) {
        target = f;
        break;
      }
      if (f.age / f.life > target.age / target.life) target = f;
    }
    target.active = true;
    target.text = text;
    target.x = x;
    target.y = y;
    target.age = 0;
    target.life = 0.85;
  }

  private spawnFiberBurst(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 220;
      const color = i % 3 === 0 ? 2 : 1;
      this.spawnParticle(
        1,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 40,
        0.32 + Math.random() * 0.25,
        2 + Math.random() * 2,
        color,
      );
    }
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 180;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.3 + Math.random() * 0.25,
        2 + Math.random() * 1.8,
        0,
      );
    }
  }

  private spawnStarBurst(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 200;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 40,
        0.36 + Math.random() * 0.3,
        2 + Math.random() * 2.2,
        i % 5 === 0 ? 2 : 0,
      );
    }
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 120;
      this.spawnParticle(
        2,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 50,
        0.45 + Math.random() * 0.3,
        3 + Math.random() * 2,
        i % 2 === 0 ? 0 : 3,
      );
    }
  }

  private spawnWinBurst(x: number, y: number): void {
    for (let i = 0; i < 28; i++) {
      const angle = -Math.PI * (0.1 + Math.random() * 0.8);
      const speed = 150 + Math.random() * 260;
      this.spawnParticle(
        2,
        x,
        y - 10,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 60,
        0.6 + Math.random() * 0.45,
        3 + Math.random() * 2.5,
        CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      );
    }
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 220;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 50,
        0.4 + Math.random() * 0.35,
        2.2 + Math.random() * 2,
        i % 3 === 0 ? 2 : 0,
      );
    }
  }

  private spawnFailBurst(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 200;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.34 + Math.random() * 0.28,
        2 + Math.random() * 2,
        i % 3 === 0 ? 5 : 4,
      );
    }
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 160;
      this.spawnParticle(
        1,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0.3 + Math.random() * 0.25,
        2 + Math.random() * 1.6,
        3,
      );
    }
  }

  private spawnPegBurst(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 140;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 20,
        0.28 + Math.random() * 0.22,
        1.8 + Math.random() * 1.5,
        i % 2 === 0 ? 1 : 2,
      );
    }
  }

  private spawnBalloonBurst(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * TAU + Math.random() * 0.3;
      const speed = 110 + Math.random() * 170;
      const color = i % 3 === 0 ? 2 : i % 3 === 1 ? 3 : 1;
      this.spawnParticle(
        i % 4 === 0 ? 1 : 0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.3 + Math.random() * 0.24,
        2 + Math.random() * 2,
        color,
      );
    }
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * TAU;
      const speed = 80 + Math.random() * 140;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 40,
        0.26 + Math.random() * 0.2,
        2 + Math.random() * 1.5,
        3,
      );
    }
  }

  // ---------- 提示视觉引导：根据解法步骤与引擎实时状态定位下一步目标 ----------

  /** 1-18 验证/调试快照（只读） */
  get relay18State(): {
    stage: string;
    ropesCut: readonly boolean[];
    log: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      carriedBy: Relay18Carrier;
      gone: boolean;
    };
    candy: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      carriedBy: Relay18Carrier;
      resting: boolean;
    };
    om: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      state: Relay18OmState;
      carriedBy: Relay18Carrier;
    };
    rotoA: { x: number; y: number; dir: number; carrying: boolean };
    rotoB: { x: number; y: number; dir: number; carrying: boolean };
    mouth: { x: number; y: number };
    candyEaten: boolean;
    stars: number;
    starsCollected: readonly boolean[];
  } | null {
    const st = this.relay18;
    const def = this.level.relay18;
    if (!st || !def) return null;
    return {
      stage: st.stage,
      ropesCut: [st.ropesCut[0], st.ropesCut[1]],
      log: {
        x: st.logX,
        y: st.logY,
        vx: st.logVx,
        vy: st.logVy,
        r: def.log.r,
        carriedBy: st.logCarriedBy,
        gone: st.logGone,
      },
      candy: {
        x: st.candyX,
        y: st.candyY,
        vx: st.candyVx,
        vy: st.candyVy,
        r: def.candyR,
        carriedBy: st.candyCarriedBy,
        resting: st.candyRest,
      },
      om: {
        x: st.omX,
        y: st.omY,
        vx: st.omVx,
        vy: st.omVy,
        state: st.omState,
        carriedBy: st.omCarriedBy,
      },
      rotoA: { x: st.rotoAX, y: st.rotoAY, dir: st.rotoADir, carrying: st.rotoACarrying },
      rotoB: { x: st.rotoBX, y: st.rotoBY, dir: st.rotoBDir, carrying: st.rotoBCarrying },
      mouth: { x: this.mouth.x, y: this.mouth.y },
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
    };
  }

  /** 1-19 验证/调试快照（只读） */
  get carry19State(): Carry19Snapshot | null {
    return this.carry19Snapshot();
  }

  /** 1-20 验证/调试快照（只读） */
  get lift20State(): {
    stage: string;
    ropeCut: boolean;
    blown: boolean;
    balloonsAlive: boolean[];
    balloons: { x: number; y: number; r: number; popped: boolean }[];
    candy: { x: number; y: number; vx: number; vy: number };
    om: { x: number; y: number };
    mouth: { x: number; y: number };
    roto: { x: number; y: number; carrying: boolean };
    blower: { x: number; y: number; dirX: number; dirY: number; blowing: boolean; ready: boolean };
    candyEaten: boolean;
    stars: number;
    starsCollected: boolean[];
  } | null {
    const st = this.lift20;
    if (!st) return null;
    const ld = this.level.lift20;
    const bl = this.blowers[0];
    return {
      stage: st.stage,
      ropeCut: st.ropeCut,
      blown: st.blown,
      balloonsAlive: [st.balloonsAlive[0], st.balloonsAlive[1], st.balloonsAlive[2]],
      balloons: [
        { x: st.balloonX[0], y: st.balloonY[0], r: ld?.balloons[0]?.r ?? 40, popped: !st.balloonsAlive[0] },
        { x: st.balloonX[1], y: st.balloonY[1], r: ld?.balloons[1]?.r ?? 40, popped: !st.balloonsAlive[1] },
        { x: st.balloonX[2], y: st.balloonY[2], r: ld?.balloons[2]?.r ?? 40, popped: !st.balloonsAlive[2] },
      ],
      candy: { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy },
      om: { x: st.omX, y: st.omY },
      mouth: { x: this.mouth.x, y: this.mouth.y },
      roto: { x: st.rotoX, y: st.rotoY, carrying: st.rotoCarrying },
      blower: {
        x: ld?.blower.x ?? 0,
        y: ld?.blower.y ?? 0,
        dirX: ld?.blower.dirX ?? 0,
        dirY: ld?.blower.dirY ?? 0,
        blowing: this.physicsTime < st.blowerUntil,
        ready: !bl || this.physicsTime >= bl.cooldownUntil,
      },
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: [
        this.stars[0]?.collected === true,
        this.stars[1]?.collected === true,
        this.stars[2]?.collected === true,
      ],
    };
  }

  /** 1-21 验证/调试快照（只读） */
  get net21State(): {
    stage: string;
    balloonsAlive: boolean[];
    balloons: { x: number; y: number; r: number; popped: boolean; alive: boolean }[];
    popped: boolean[];
    ropesCut: boolean[];
    logs: { x: number; y: number; vx: number; vy: number; r: number; gone: boolean }[];
    candy: { x: number; y: number; vx: number; vy: number };
    om: { x: number; y: number };
    mouth: { x: number; y: number };
    starsCollected: boolean[];
    stars: number;
    score: number;
    candyEaten: boolean;
    candyDetached: boolean;
  } | null {
    const st = this.net21;
    const def = this.level.net21;
    if (!st || !def) return null;
    const alive = [st.balloonsAlive[0], st.balloonsAlive[1], st.balloonsAlive[2], st.balloonsAlive[3]];
    return {
      stage: st.stage,
      balloonsAlive: alive,
      balloons: def.balloons.map((bp, i) => ({
        x: st.balloonX[i],
        y: st.balloonY[i],
        r: bp.r,
        popped: !st.balloonsAlive[i],
        alive: st.balloonsAlive[i],
      })),
      popped: alive.map((a) => !a),
      ropesCut: st.ropesCut,
      logs: [
        {
          x: st.logsX[0],
          y: st.logsY[0],
          vx: st.logsVx[0],
          vy: st.logsVy[0],
          r: st.logsR[0],
          gone: st.logsGone[0],
        },
        {
          x: st.logsX[1],
          y: st.logsY[1],
          vx: st.logsVx[1],
          vy: st.logsVy[1],
          r: st.logsR[1],
          gone: st.logsGone[1],
        },
        {
          x: st.logsX[2],
          y: st.logsY[2],
          vx: st.logsVx[2],
          vy: st.logsVy[2],
          r: st.logsR[2],
          gone: st.logsGone[2],
        },
      ],
      candy: { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy },
      om: { x: st.omX, y: st.omY },
      mouth: { x: st.omX, y: st.omY },
      starsCollected: this.stars.map((s) => s.collected),
      stars: this.stars.filter((s) => s.collected).length,
      score: this.score,
      candyEaten: st.candyEaten,
      candyDetached: st.candyDetached,
    };
  }

  get relay22State(): {
    readonly stage: string;
    readonly ropesCut: readonly boolean[];
    readonly ropeSegs: readonly {
      readonly rope: number;
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }[];
    readonly rotoA: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly trackS: number;
      readonly dir: number;
    };
    readonly rotoB: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly trackS: number;
      readonly dir: number;
    };
    readonly rotoAHome: { readonly x: number; readonly y: number };
    readonly rotoBHome: { readonly x: number; readonly y: number };
    readonly candy: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly carrier: 'A' | 'B' | null;
      readonly candyCarrier: 'A' | 'B' | null;
    };
    readonly log: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly resting: boolean;
      readonly gone: boolean;
      readonly carrier: 'B' | null;
    };
    readonly om: { readonly x: number; readonly y: number };
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
    readonly t: number;
  } | null {
    const st = this.relay22;
    const def = this.level.relay22;
    if (!st || !def) return null;
    const ropeSegs: { rope: number; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < 2; i++) {
      const seg = this.relay22RopeSegment(i);
      if (seg) ropeSegs.push({ rope: i, x1: seg.ax, y1: seg.ay, x2: seg.bx, y2: seg.by });
    }
    return {
      stage: st.stage,
      ropesCut: [st.ropesCut[0], st.ropesCut[1]],
      ropeSegs,
      rotoA: {
        x: st.rotoAX,
        y: st.rotoAY,
        carrying: st.candyCarrier === 'A',
        trackS: st.rotoAS,
        dir: st.rotoADir,
      },
      rotoB: {
        x: st.rotoBX,
        y: st.rotoBY,
        carrying: st.candyCarrier === 'B' || st.logCarrier === 'B',
        trackS: st.rotoBS,
        dir: st.rotoBDir,
      },
      rotoAHome: { x: def.rotoAStart.x, y: def.rotoAStart.y },
      rotoBHome: { x: def.rotoBStart.x, y: def.rotoBStart.y },
      candy: {
        x: st.candyX,
        y: st.candyY,
        vx: st.candyVx,
        vy: st.candyVy,
        carrier: st.candyCarrier,
        candyCarrier: st.candyCarrier,
      },
      log: {
        x: st.logX,
        y: st.logY,
        vx: st.logVx,
        vy: st.logVy,
        resting: st.logResting,
        gone: st.logGone,
        carrier: st.logCarrier,
      },
      om: { x: st.omX, y: st.omY },
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
      t: st.t,
    };
  }

  get cradle23State(): {
    readonly stage: string;
    readonly ropesCut: readonly boolean[];
    readonly ropeSegs: readonly {
      readonly rope: number;
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }[];
    readonly plankAngle: number;
    readonly plankTilt: number;
    readonly candy: { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number };
    readonly plank: {
      readonly left: { readonly x: number; readonly y: number };
      readonly right: { readonly x: number; readonly y: number };
      readonly angle: number;
    };
    readonly om: { readonly x: number; readonly y: number };
    readonly blowers: readonly {
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly blowing: boolean;
    }[];
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
    readonly t: number;
  } | null {
    const st = this.cradle23;
    const def = this.level.cradle23;
    if (!st || !def) return null;
    const ropeSegs: { rope: number; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < 2; i++) {
      const seg = this.cradle23RopeSegment(i);
      if (seg) ropeSegs.push({ rope: i, x1: seg.ax, y1: seg.ay, x2: seg.bx, y2: seg.by });
    }
    const pvx = def.plank.pivotX;
    const pvy = def.plank.pivotY;
    const cosA = Math.cos(st.plankAngle);
    const sinA = Math.sin(st.plankAngle);
    const rot = (lx: number, ly: number): { x: number; y: number } => ({
      x: pvx + lx * cosA - ly * sinA,
      y: pvy + lx * sinA + ly * cosA,
    });
    const plankLeft = rot(def.plank.x1 - pvx, def.plank.y1 - pvy);
    const plankRight = rot(def.plank.x2 - pvx, def.plank.y2 - pvy);
    return {
      stage: st.stage,
      ropesCut: [st.ropesCut[0], st.ropesCut[1]],
      ropeSegs,
      plankAngle: st.plankAngle,
      plankTilt: st.plankTilt,
      candy: { x: st.candyX, y: st.candyY, vx: st.candyVx, vy: st.candyVy },
      plank: { left: plankLeft, right: plankRight, angle: st.plankAngle },
      om: { x: st.omX, y: st.omY },
      blowers: [
        { x: def.blowers[0].x, y: def.blowers[0].y, dirX: def.blowers[0].dirX, dirY: def.blowers[0].dirY, blowing: st.blowLT > 0 },
        { x: def.blowers[1].x, y: def.blowers[1].y, dirX: def.blowers[1].dirX, dirY: def.blowers[1].dirY, blowing: st.blowRT > 0 },
      ],
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
      t: st.t,
    };
  }

  get claw24State(): {
    readonly stage: string;
    readonly ropeCut: boolean;
    readonly blown: boolean;
    readonly ropeSeg: { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number } | null;
    readonly log: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly rot: number;
      readonly unlocked: boolean;
    };
    readonly candy: {
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly rot: number;
      readonly carried: boolean;
    };
    readonly roto: {
      readonly x: number;
      readonly y: number;
      readonly carrying: boolean;
      readonly dir: number;
      readonly targetX: number;
      readonly moving: boolean;
    };
    readonly om: { readonly x: number; readonly y: number };
    readonly blowers: readonly {
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly blowing: boolean;
    }[];
    readonly candyEaten: boolean;
    readonly stars: number;
    readonly starsCollected: readonly boolean[];
    readonly t: number;
    readonly blowT: number;
  } | null {
    const st = this.claw24;
    const def = this.level.claw24;
    if (!st || !def) return null;
    const bl = this.blowers[0];
    return {
      stage: st.stage,
      ropeCut: st.ropeCut,
      blown: st.blown,
      ropeSeg: this.claw24RopeSegment(),
      log: {
        x: st.logX,
        y: st.logY,
        vx: st.logVx,
        vy: st.logVy,
        rot: st.logRot,
        unlocked: st.logUnlocked,
      },
      candy: {
        x: st.candyX,
        y: st.candyY,
        vx: st.candyVx,
        vy: st.candyVy,
        rot: st.candyRot,
        carried: st.rotoCarrying,
      },
      roto: {
        x: st.rotoX,
        y: st.rotoY,
        carrying: st.rotoCarrying,
        dir: st.rotoDir,
        targetX: st.rotoTargetX,
        moving: st.rotoMoving,
      },
      om: { x: st.omX, y: st.omY },
      blowers: [
        {
          x: def.blower.x,
          y: def.blower.y,
          dirX: def.blower.dirX,
          dirY: def.blower.dirY,
          blowing: bl ? this.physicsTime < bl.blowUntil : false,
        },
      ],
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
      t: st.t,
      blowT: st.blowT,
    };
  }

  /** 1-15 验证/调试快照（只读） */
  get cradle15State(): {
    stage: string;
    ropesCut: readonly boolean[];
    omX: number;
    omY: number;
    swayAngle: number;
    swayVel: number;
    delta: number;
    broken: boolean;
    pivotX: number;
    pivotY: number;
    ropeSegs: readonly {
      rope: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }[];
    candy: { x: number; y: number };
    blowers: readonly {
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      radius: number;
      blowing: boolean;
      tapped: boolean;
    }[];
    candyEaten: boolean;
    stars: number;
    starsCollected: readonly boolean[];
  } | null {
    const st = this.cradle15;
    if (!st) return null;
    const ropeSegs: { rope: number; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < 2; i++) {
      const seg = this.cradle15RopeSegment(i);
      if (seg) ropeSegs.push({ rope: i, x1: seg.ax, y1: seg.ay, x2: seg.bx, y2: seg.by });
    }
    return {
      stage: st.stage,
      ropesCut: [st.ropesCut[0], st.ropesCut[1]],
      omX: st.omX,
      omY: st.omY,
      swayAngle: st.swayAngle,
      swayVel: st.swayVel,
      delta: st.delta,
      broken: st.broken,
      pivotX: st.pivotX,
      pivotY: st.pivotY,
      ropeSegs,
      candy: { x: this.candy.x, y: this.candy.y },
      blowers: this.blowers.map((b) => ({
        x: b.x,
        y: b.y,
        dirX: b.dirX,
        dirY: b.dirY,
        radius: b.radius,
        blowing: this.physicsTime < b.blowUntil,
        tapped: b.tapped,
      })),
      candyEaten: this.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
    };
  }

  /** 1-16 验证/调试快照（只读） */
  get hang16State(): {
    stage: string;
    cut: readonly boolean[];
    candy: { x: number; y: number; vx: number; vy: number };
    omX: number;
    omY: number;
    omT: number;
    ropeSegs: readonly { rope: number; ax: number; ay: number; bx: number; by: number }[];
    blowers: readonly {
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      radius: number;
      blowing: boolean;
      tapped: boolean;
      ready: boolean;
    }[];
    candyEaten: boolean;
    stars: number;
    starsCollected: readonly boolean[];
  } | null {
    const st = this.hang16;
    if (!st) return null;
    const ropeSegs: { rope: number; ax: number; ay: number; bx: number; by: number }[] = [];
    for (let i = 0; i < 3; i++) {
      for (const seg of this.hang16RopeSegments(i)) {
        ropeSegs.push({ rope: i, ax: seg.ax, ay: seg.ay, bx: seg.bx, by: seg.by });
      }
    }
    return {
      stage: st.stage,
      cut: [st.cut[0], st.cut[1], st.cut[2]],
      candy: { x: this.candy.x, y: this.candy.y, vx: this.candy.vx, vy: this.candy.vy },
      omX: st.omX,
      omY: st.omY,
      omT: st.omT,
      ropeSegs,
      blowers: this.blowers.map((b) => ({
        x: b.x,
        y: b.y,
        dirX: b.dirX,
        dirY: b.dirY,
        radius: b.radius,
        blowing: this.physicsTime < b.blowUntil,
        tapped: b.tapped,
        ready: this.physicsTime >= b.cooldownUntil,
      })),
      candyEaten: this.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
    };
  }

  /** 1-17 只读状态快照（hint 条件与 window.__candyReplica.blow17State 共用） */
  private blow17Snapshot(): HintSnapshot['blow17'] {
    const st = this.blow17;
    if (!st) return null;
    return {
      stage: st.stage,
      active: st.active,
      popped: [st.balloons[0].popped, st.balloons[1].popped],
      balloons: st.balloons.map((b) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        r: b.r,
        popped: b.popped,
        lift: b.lift,
      })),
      candy: { x: st.candy.x, y: st.candy.y, vx: st.candy.vx, vy: st.candy.vy },
      logs: [st.upper, st.lower].map((l) => ({
        x: l.x,
        y: l.y,
        vx: l.vx,
        vy: l.vy,
        r: l.r,
        attached: l.attached,
        gone: l.gone,
      })),
      upperLog: { x: st.upper.x, y: st.upper.y, gone: st.upper.gone },
      lowerLog: { x: st.lower.x, y: st.lower.y, gone: st.lower.gone },
      om: { x: st.omX, y: st.omY },
      blowers: this.blowers.map((b) => ({
        x: b.x,
        y: b.y,
        dirX: b.dirX,
        dirY: b.dirY,
        radius: b.radius,
        blowing: this.physicsTime < b.blowUntil,
        ready: this.physicsTime >= b.cooldownUntil,
      })),
      candyEaten: st.candyEaten,
      stars: this.stars.filter((s) => s.collected).length,
      starsCollected: this.stars.map((s) => s.collected),
    };
  }

  /** 1-17 验证/调试快照（只读） */
  get blow17State(): HintSnapshot['blow17'] {
    return this.blow17Snapshot();
  }

  private hintSnapshot(): HintSnapshot {
    return {
      candy: { x: this.candy.x, y: this.candy.y, vx: this.candy.vx, vy: this.candy.vy },
      stars: this.stars.map((s) => ({ collected: s.collected })),
      swingPhase: !this.swing14
        ? 0
        : this.swing14.phase === 'idle'
          ? 0
          : this.swing14.phase === 'drift'
            ? 0.5
            : this.swing14.phase === 'hover'
              ? 1
              : this.swing14.phase === 'fall'
                ? 2
                : 3,
      swingLog: this.swing14 ? this.logs.map((l) => ({ x: l.x, y: l.y })) : [],
      cradle: this.cradle15
        ? {
            ropesCut: this.cradle15.ropesCut,
            stage: this.cradle15.stage,
            omX: this.cradle15.omX,
            omY: this.cradle15.omY,
            broken: this.cradle15.broken,
            swayAngle: this.cradle15.swayAngle,
            swayVel: this.cradle15.swayVel,
          }
        : null,
      hang: this.hang16
        ? {
            cut: [this.hang16.cut[0], this.hang16.cut[1], this.hang16.cut[2]],
            stage: this.hang16.stage,
            om: { x: this.hang16.omX, y: this.hang16.omY },
            candyEaten: this.candyEaten,
          }
        : null,
      blow17: this.blow17Snapshot(),
      relay18: this.relay18
        ? {
            stage: this.relay18.stage,
            ropesCut: [this.relay18.ropesCut[0], this.relay18.ropesCut[1]],
            rotoA: {
              x: this.relay18.rotoAX,
              y: this.relay18.rotoAY,
              dir: this.relay18.rotoADir,
              carrying: this.relay18.rotoACarrying,
            },
            rotoB: {
              x: this.relay18.rotoBX,
              y: this.relay18.rotoBY,
              dir: this.relay18.rotoBDir,
              carrying: this.relay18.rotoBCarrying,
            },
            om: {
              x: this.relay18.omX,
              y: this.relay18.omY,
              state: this.relay18.omState,
              carriedBy: this.relay18.omCarriedBy,
            },
            candy: {
              x: this.relay18.candyX,
              y: this.relay18.candyY,
              vx: this.relay18.candyVx,
              vy: this.relay18.candyVy,
              carriedBy: this.relay18.candyCarriedBy,
            },
            log: {
              x: this.relay18.logX,
              y: this.relay18.logY,
              carriedBy: this.relay18.logCarriedBy,
              gone: this.relay18.logGone,
            },
            candyEaten: this.relay18.candyEaten,
            stars: this.stars.filter((s) => s.collected).length,
          }
        : null,
      carry19: this.carry19Snapshot(),
      lift20: this.lift20
        ? {
            stage: this.lift20.stage,
            ropeCut: this.lift20.ropeCut,
            blown: this.lift20.blown,
            balloonsAlive: [this.lift20.balloonsAlive[0], this.lift20.balloonsAlive[1], this.lift20.balloonsAlive[2]],
            candy: { x: this.lift20.candyX, y: this.lift20.candyY },
            om: { x: this.lift20.omX, y: this.lift20.omY },
            roto: { x: this.lift20.rotoX, y: this.lift20.rotoY },
            candyEaten: this.lift20.candyEaten,
            stars: this.stars.filter((s) => s.collected).length,
          }
        : null,
      net21: this.net21
        ? {
            stage: this.net21.stage,
            balloonsAlive: [
              this.net21.balloonsAlive[0],
              this.net21.balloonsAlive[1],
              this.net21.balloonsAlive[2],
              this.net21.balloonsAlive[3],
            ],
            ropesCut: this.net21.ropesCut,
            candy: { x: this.net21.candyX, y: this.net21.candyY },
            logs: [
              { x: this.net21.logsX[0], y: this.net21.logsY[0], gone: this.net21.logsGone[0] },
              { x: this.net21.logsX[1], y: this.net21.logsY[1], gone: this.net21.logsGone[1] },
              { x: this.net21.logsX[2], y: this.net21.logsY[2], gone: this.net21.logsGone[2] },
            ],
            om: { x: this.net21.omX, y: this.net21.omY },
            candyEaten: this.net21.candyEaten,
            stars: this.stars.filter((s) => s.collected).length,
          }
        : null,
      relay22: this.relay22State,
      cradle23: this.cradle23State,
      claw24: this.claw24State,
      planks: this.planks.map((p) => ({
        knocked: p.knocked,
        settled: p.settled,
        rotating: p.rotating,
        falling: p.falling,
        leftCut: p.leftCut,
        rightCut: p.rightCut,
        angle: p.angle,
        x1: p.x1,
        y1: p.y1,
        x2: p.x2,
        y2: p.y2,
      })),
      balloons: this.balloons.map((b) => ({
        alive: b.alive,
        attach: b.attach,
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        radius: b.radius,
      })),
      covers: this.covers.map((cv) => ({
        active: cv.active,
        falling: cv.falling,
        knocked: cv.knocked,
        liftT: cv.liftT,
        logGone: cv.logGone,
        balloonX: cv.balloon.x,
        balloonY: cv.balloon.y,
        logX: cv.log.x + cv.logDx,
        logY: cv.log.y + cv.logDy,
        boardLeftX: cv.boardLeftX,
        boardLeftY: cv.boardLeftY,
        boardRightX: cv.boardRightX,
        boardRightY: cv.boardRightY,
      })),
      roto: this.roto
        ? {
            mode: this.roto.mode,
            x: this.roto.x,
            y: this.roto.y,
            carrying: this.roto.carrying,
            released: this.roto.released,
            omFalling: this.roto.omFalling,
            leaving: this.roto.leaving,
            omX: this.roto.omX,
            omY: this.roto.omY,
            omVx: this.roto.omVx,
            omVy: this.roto.omVy,
            omNomDx: this.roto.omNomDx,
            omNomDy: this.roto.omNomDy,
            carryFromStart: this.roto.carryFromStart,
            dropRadius: this.roto.dropRadius,
            candyX: this.roto.candyX,
            candyY: this.roto.candyY,
            state: this.roto.state,
            dir: this.roto.dir,
            toFlying: this.roto.toFlying,
            logX: this.roto.logX,
            logY: this.roto.logY,
            logR: this.roto.logR,
            logRot: this.roto.logRot,
            logHeld: this.roto.logHeld,
            logCarryDy: this.roto.logCarryDy,
            carrierPath: this.roto.carrierPath,
            carrierGrabX: this.roto.carrierGrabX,
            carrierGrabY: this.roto.carrierGrabY,
            carrierEndX: this.roto.carrierEndX,
            carrierEndY: this.roto.carrierEndY,
            carrierT: this.roto.carrierT,
            carrierCandyRopeCut: this.roto.carrierCandyRopeCut,
            carrierLogCut: this.roto.carrierLogCut,
            carrierLogFalling: this.roto.carrierLogFalling,
            carrierLogGone: this.roto.carrierLogGone,
            carrierCandyOnLog: this.roto.carrierCandyOnLog,
            carrierCandyDropped: this.roto.carrierCandyDropped,
            carrierCandyRollOffT: this.roto.carrierCandyRollOffT,
          }
        : null,
      ropes: this.ropes.map((r) => ({ cut: r.cut })),
      redRopes: this.activeRedRopes.map((active) => ({ active })),
      mouth: { x: this.mouth.x, y: this.mouth.y },
      clovers: this.clovers.map((c) => ({ collected: c.collected })),
      movers: this.movers.map((m) => ({ x: m.x, y: m.y })),
      logs: this.logs.map((l) => ({ x: l.x, y: l.y, vx: l.vx, vy: l.vy })),
      chains: this.logChains.flatMap((ch) =>
        ch.logs.map((l) => ({
          x: l.x,
          y: l.y,
          vx: l.vx,
          vy: l.vy,
          r: l.r,
          active: ch.active,
        })),
      ),
      chainStates: this.logChains.map((ch) => ({
        active: ch.active,
        cutSegments: [...ch.cutSegments],
      })),
      candyEaten: this.candyEaten,
      phase: this.phase,
      extraCandies: this.extraCandies.map((e) => ({ x: e.x, y: e.y })),
      inventoryBalloons: this.inventoryBalloons,
      balloonArmed: this.balloonArmed,
      spareAvailable: this.spareAvailable,
      spareUsed: this.spareUsed,
      physicsTime: this.physicsTime,
    };
  }

  private evalHintCond(cond: string): boolean {
    try {
      let fn = this.hintCondCache.get(cond);
      if (!fn) {
        // cond 为 levels.ts 内的固定字符串，不含玩家输入
        fn = new Function('s', `return (${cond});`) as (s: HintSnapshot) => boolean;
        this.hintCondCache.set(cond, fn);
      }
      return fn(this.hintSnapshot()) === true;
    } catch {
      return false;
    }
  }

  private isHintActionDone(action: SolutionAction): boolean {
    switch (action.kind) {
      case 'cut': {
        const r = this.ropes[action.rope];
        return !r || r.cut;
      }
      case 'cutPlank': {
        const p = this.planks[action.plank];
        if (!p || p.fixed || p.knocked || p.settled) return true;
        // 两侧悬吊绳各自独立：一侧已切导致木板旋转/坠落时，另一侧仍可继续切（1-13 演示）
        return action.side === 'left'
          ? p.leftCut || !p.leftPeg
          : p.rightCut || !p.rightPeg;
      }
      case 'cutCradle': {
        const st = this.cradle15;
        return !st || st.ropesCut[action.rope] === true;
      }
      case 'cutCarrierRope': {
        const r = this.roto;
        if (!r || r.mode !== 'carrier') return true;
        return action.rope === 0 ? r.carrierCandyRopeCut === true : r.carrierLogCut === true;
      }
      case 'cutChain': {
        const ch = this.logChains[action.chain];
        if (!ch) return true;
        const seg = action.segment ?? this.chainCutSegment(ch);
        return !!ch.cutSegments[seg];
      }
      case 'cutHang16': {
        const st = this.hang16;
        return !st || st.cut[action.rope] === true;
      }
      case 'cutRelay18': {
        const st = this.relay18;
        return !st || st.ropesCut[action.rope] === true;
      }
      case 'cutRelay22': {
        const st = this.relay22;
        return !st || st.ropesCut[action.rope] === true;
      }
      case 'cutSwingLog': {
        const st = this.swing14;
        return !st || st.logs[action.log]?.cut === true;
      }
      case 'cutCradle23': {
        const st = this.cradle23;
        return !st || st.ropesCut[action.rope] === true;
      }
      case 'tapCradle23Blower': {
        const st = this.cradle23;
        if (!st) return true;
        return action.blower === 0 ? st.blowLT > 0 : st.blowRT > 0;
      }
      case 'cutClaw24':
        return true;
      case 'tapClaw24': {
        const st = this.claw24;
        return !st || st.blown === true;
      }
      case 'tapClaw24Roto': {
        const st = this.claw24;
        const kd = this.level.claw24;
        if (!st || !kd) return true;
        return action.dir > 0 ? st.rotoTargetX >= kd.rotoEnd.x - 1 : st.rotoTargetX <= kd.rotoStart.x + 1;
      }
      case 'cutCarry19': {
        const st = this.carry19;
        return !st || st.ropeCut === true;
      }
      case 'tapRoto19': {
        const st = this.carry19;
        return !st || st.rotoPhase !== 'idle';
      }
      case 'cutLift20': {
        const st = this.lift20;
        return !st || st.ropeCut === true;
      }
      case 'cutNet21':
        return !this.net21 || this.net21.ropesCut[action.rope] === true;
      case 'popBalloon': {
        if (this.level.code === '1-17' && this.blow17) {
          return this.blow17.balloons[action.balloon]?.popped === true;
        }
        if (this.level.code === '1-20' && this.lift20) {
          return this.lift20.balloonsAlive[action.balloon] === false;
        }
        if (this.level.code === '1-21' && this.net21) {
          return this.net21.balloonsAlive[action.balloon] !== true;
        }
        const b = this.balloons[action.balloon];
        return !b || !b.alive;
      }
      case 'tapBlower': {
        const bl = this.blowers[action.blower];
        return !bl || bl.tapped;
      }
      case 'popCover': {
        const cv = this.covers[action.cover];
        return !cv || !cv.active || cv.falling;
      }
      case 'useSpare':
        return this.spareUsed || this.balloons.some((b) => b.attach === 'spare');
      case 'popSpare':
        return !this.balloons.some((b) => b.attach === 'spare' && b.alive);
      case 'dropRoto':
        if (this.roto && this.roto.mode === 'carrier') {
          return true;
        }
        if (this.roto && this.roto.mode === 'candy') {
          return !this.roto.carrying || this.roto.released;
        }
        return !this.roto || this.roto.omFalling || this.roto.leaving;
      case 'useBalloon':
      case 'dropCandy':
        return this.performedActions.has(action);
      case 'wait':
      case 'waitFor':
        return false;
    }
  }

  private guideForHintAction(action: SolutionAction, ready: boolean): HintGuide | null {
    switch (action.kind) {
      case 'cut': {
        const r = this.ropes[action.rope];
        if (!r || r.cut) return null;
        return {
          kind: 'cut',
          ready,
          ax: r.ax,
          ay: r.ay,
          bx: this.candy.x,
          by: this.candy.y,
          l0: r.l0,
        };
      }
      case 'cutPlank': {
        const p = this.planks[action.plank];
        if (!p) return null;
        const peg = action.side === 'left' ? p.leftPeg : p.rightPeg;
        if (!peg) return null;
        if (
          (action.side === 'left' ? p.leftCut : p.rightCut) ||
          p.rotating ||
          p.falling
        ) {
          return null;
        }
        return {
          kind: 'cut',
          ready,
          ax: peg.x,
          ay: peg.y,
          bx: action.side === 'left' ? p.x1 : p.x2,
          by: action.side === 'left' ? p.y1 : p.y2,
          l0: 0,
        };
      }
      case 'cutCradle': {
        const st = this.cradle15;
        if (!st || st.ropesCut[action.rope]) return null;
        const seg = this.cradle15RopeSegment(action.rope);
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'cutCarrierRope': {
        const r = this.roto;
        const def = this.level.roto;
        if (!r || r.mode !== 'carrier' || !def) return null;
        if (action.rope === 0) {
          if (r.carrierCandyRopeCut) return null;
          const a = def.carrierCandyAnchor ?? { x: 697, y: 98 };
          return {
            kind: 'cut',
            ready,
            ax: a.x,
            ay: a.y + 14,
            bx: this.candy.x,
            by: this.candy.y - 24,
            l0: 0,
          };
        }
        if (action.rope === 1) {
          if (r.carrierLogCut || r.logHeld || r.carrierLogGone) return null;
          const a = def.carrierLogAnchor ?? { x: 841, y: 94 };
          return {
            kind: 'cut',
            ready,
            ax: a.x,
            ay: a.y + 14,
            bx: r.logX,
            by: r.logY - r.logR + 4,
            l0: 0,
          };
        }
        return null;
      }
      case 'cutChain': {
        const ch = this.logChains[action.chain];
        if (!ch) return null;
        const seg = action.segment ?? this.chainCutSegment(ch);
        if (ch.cutSegments[seg]) return null;
        const ep = this.logChainSegmentEndpoints(ch, seg);
        if (!ep) return null;
        return {
          kind: 'cut',
          ready,
          ax: ep.ax,
          ay: ep.ay,
          bx: ep.bx,
          by: ep.by,
          l0: 0,
        };
      }
      case 'cutHang16': {
        const st = this.hang16;
        if (!st || st.cut[action.rope]) return null;
        const segs = this.hang16RopeSegments(action.rope);
        const seg = segs[0];
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'cutRelay22': {
        const st = this.relay22;
        if (!st || st.ropesCut[action.rope]) return null;
        const seg = this.relay22RopeSegment(action.rope);
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'cutSwingLog': {
        const st = this.swing14;
        const rt = this.logs[action.log];
        const lg = st?.logs[action.log];
        if (!st || !rt || !lg || lg.cut || lg.gone) return null;
        return {
          kind: 'cut',
          ready,
          ax: this.candy.x,
          ay: this.candy.y,
          bx: rt.x,
          by: rt.y,
          l0: Math.hypot(rt.x - this.candy.x, rt.y - this.candy.y),
        };
      }
      case 'cutCradle23': {
        const st = this.cradle23;
        if (!st || st.ropesCut[action.rope]) return null;
        const seg = this.cradle23RopeSegment(action.rope);
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'tapCradle23Blower': {
        const st = this.cradle23;
        const cd = this.level.cradle23;
        if (!st || !cd) return null;
        const bl = cd.blowers[action.blower];
        if (!bl) return null;
        return { kind: 'tap', ready, x: bl.x, y: bl.y, radius: bl.r };
      }
      case 'cutClaw24':
        return null;
      case 'tapClaw24': {
        const st = this.claw24;
        const kd = this.level.claw24;
        if (!st || !kd || st.blown || st.stage === 'won' || st.stage === 'failed') return null;
        const bl = this.blowers[0];
        if (bl && this.physicsTime < bl.cooldownUntil) return null;
        return { kind: 'tap', ready, x: kd.blower.x, y: kd.blower.y, radius: kd.blower.r };
      }
      case 'tapClaw24Roto': {
        const st = this.claw24;
        if (!st || st.stage === 'won' || st.stage === 'failed') return null;
        return { kind: 'tap', ready, x: st.rotoX, y: st.rotoY, radius: 86 };
      }
      case 'cutRelay18': {
        const st = this.relay18;
        if (!st || st.ropesCut[action.rope]) return null;
        const seg = this.relay18RopeSegment(action.rope);
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'cutCarry19': {
        const st = this.carry19;
        const cd = this.level.carry19;
        if (!st || !cd || st.ropeCut) return null;
        return {
          kind: 'cut',
          ready,
          ax: cd.anchor.x,
          ay: cd.anchor.y,
          bx: st.candyX,
          by: st.candyY - 4,
          l0: 0,
        };
      }
      case 'tapRoto19': {
        const st = this.carry19;
        if (!st || st.rotoPhase !== 'idle') return null;
        return { kind: 'tap', ready, x: st.rotoX, y: st.rotoY, radius: 46 };
      }
      case 'cutLift20': {
        const st = this.lift20;
        const ld = this.level.lift20;
        if (!st || !ld || st.ropeCut) return null;
        return {
          kind: 'cut',
          ready,
          ax: ld.anchor.x,
          ay: ld.anchor.y,
          bx: ld.candyStart.x,
          by: ld.candyStart.y,
          l0: 0,
        };
      }
      case 'cutNet21': {
        const st = this.net21;
        if (!st || st.ropesCut[action.rope]) return null;
        const seg = this.net21RopeSegment(action.rope);
        if (!seg) return null;
        return {
          kind: 'cut',
          ready,
          ax: seg.ax,
          ay: seg.ay,
          bx: seg.bx,
          by: seg.by,
          l0: 0,
        };
      }
      case 'popBalloon': {
        if (this.level.code === '1-17' && this.blow17) {
          const rb = this.blow17.balloons[action.balloon];
          if (!rb || rb.popped) return null;
          return { kind: 'tap', ready, x: rb.x, y: rb.y, radius: rb.r + 6 };
        }
        if (this.level.code === '1-20' && this.lift20) {
          const st = this.lift20;
          if (st.balloonsAlive[action.balloon] !== true) return null;
          return { kind: 'tap', ready, x: st.balloonX[action.balloon], y: st.balloonY[action.balloon], radius: 42 };
        }
        if (this.level.code === '1-21' && this.net21) {
          const st = this.net21;
          if (!st.balloonsAlive[action.balloon]) return null;
          return {
            kind: 'tap',
            ready,
            x: st.balloonX[action.balloon],
            y: st.balloonY[action.balloon],
            radius: 46,
          };
        }
        const b = this.balloons[action.balloon];
        if (!b || !b.alive) return null;
        return { kind: 'tap', ready, x: b.x, y: b.y, radius: b.radius };
      }
      case 'tapBlower': {
        const bl = this.blowers[action.blower];
        if (!bl) return null;
        return { kind: 'tap', ready, x: bl.x, y: bl.y, radius: bl.radius };
      }
      case 'popCover': {
        const cv = this.covers[action.cover];
        if (!cv || !cv.active || cv.falling) return null;
        return {
          kind: 'tap',
          ready,
          x: cv.balloon.x,
          y: cv.balloon.y,
          radius: cv.balloon.radius + 12,
        };
      }
      case 'useSpare':
        if (!this.spareAvailable || this.spareUsed) return null;
        return { kind: 'tap', ready, x: this.candy.x, y: this.candy.y, radius: 48 };
      case 'popSpare': {
        const b = this.balloons.find((it) => it.attach === 'spare' && it.alive);
        if (!b) return null;
        return { kind: 'tap', ready, x: b.x, y: b.y, radius: b.radius };
      }
      case 'dropRoto': {
        const roto = this.roto;
        if (roto && roto.mode === 'carrier') {
          return null;
        }
        if (!roto || !roto.carrying || roto.omFalling) return null;
        return {
          kind: 'tap',
          ready,
          x: roto.omX,
          y: roto.omY,
          radius: 60,
        };
      }
      case 'useBalloon': {
        if (this.inventoryBalloons <= 0) return null;
        if (action.target === undefined || action.target === 'candy') {
          return { kind: 'tap', ready, x: this.candy.x, y: this.candy.y, radius: 48 };
        }
        const log = this.logs[action.target];
        if (!log || !log.balloonable) return null;
        return { kind: 'tap', ready, x: log.x, y: log.y, radius: log.r + 18 };
      }
      case 'dropCandy': {
        if (this.inventoryCandies <= 0) return null;
        const spawn = this.level.candySpawn ?? { x: 640, y: 90 };
        return { kind: 'tap', ready, x: spawn.x, y: spawn.y, radius: 48 };
      }
      default:
        return null;
    }
  }

  private resolveHintGuide(): HintGuide | null {
    const steps = LEVEL_SOLUTIONS[this.level.code]?.steps ?? [];
    let waiting = false;
    let targetIndex = -1;
    let cursor = this.hintStepIndex;
    while (cursor < steps.length) {
      const step = steps[cursor];
      if (step.kind === 'wait') {
        if (!this.hintWaitActive) {
          this.hintWaitUntil = this.time + Math.max(0, step.sec);
          this.hintWaitActive = true;
        }
        if (this.time < this.hintWaitUntil) {
          waiting = true;
          targetIndex = this.findNextHintTarget(steps, cursor + 1);
          break;
        }
        this.hintWaitActive = false;
        cursor += 1;
        this.hintStepIndex = cursor;
        continue;
      }
      if (step.kind === 'waitFor') {
        if (!this.evalHintCond(step.cond)) {
          waiting = true;
          targetIndex = this.findNextHintTarget(steps, cursor + 1);
          break;
        }
        cursor += 1;
        this.hintStepIndex = cursor;
        continue;
      }
      if (this.isHintActionDone(step)) {
        this.hintWaitActive = false;
        cursor += 1;
        this.hintStepIndex = cursor;
        continue;
      }
      targetIndex = cursor;
      break;
    }
    if (targetIndex < 0) return null;
    const current = steps[targetIndex];
    if (current.kind === 'wait' || current.kind === 'waitFor') return null;
    return this.guideForHintAction(current, !waiting);
  }

  /** 等待阶段向后找下一个待操作对象，用柔和呼吸高亮提示而不误导立即操作 */
  private findNextHintTarget(steps: readonly SolutionAction[], from: number): number {
    for (let i = from; i < steps.length; i++) {
      const next = steps[i];
      if (next.kind === 'wait' || next.kind === 'waitFor') continue;
      if (!this.isHintActionDone(next)) return i;
    }
    return -1;
  }

  // ---------- 自动演示：按 LEVEL_SOLUTIONS 经真实指针输入回放通关 ----------

  private startDemo(): void {
    const steps = LEVEL_SOLUTIONS[this.level.code]?.steps ?? [];
    if (this.phase !== 'playing' || this.menuOpen || this.paused || steps.length === 0) return;
    this.stopDemo('restart');
    // 演示从关卡初始物理状态起播，避免不同帧率/负载下点击前糖果与气球已漂移导致动作时序漂移
    this.loadLevel(this.levelIndex, 1, { showIntro: false, keepRun: true });
    // 与手动提示引导互斥；演示结束后提示按钮照常可用
    this.hintLeft = 0;
    this.hintWaitActive = false;
    this.demoActive = true;
    this.demoStepIndex = 0;
    this.demoStepsExecuted = 0;
    this.demoTotalSteps = 0;
    this.demoActionLog = [];
    this.demoWaitActive = false;
    this.demoWaitForStart = null;
    this.demoGuide = null;
    this.demoAfterGuide = null;
    this.demoWatchdog = this.time + DEMO_LEAD_IN + DEMO_MAX_IDLE;
    this.demoLeadUntil = this.time + DEMO_LEAD_IN;
    this.demoActionGapUntil = 0;
    this.demoRetries = 0;
    this.sfx.play('ui');
    this.updatePropsUi();
    this.updateDemo();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private stopDemo(reason: string): void {
    if (!this.demoActive) return;
    this.demoActive = false;
    this.demoStopReason = reason;
    this.demoGuide = null;
    this.demoAfterGuide = null;
    this.demoStepIndex = 0;
    this.demoStepsExecuted = 0;
    this.demoWaitActive = false;
    this.demoWaitForStart = null;
    this.demoLeadUntil = 0;
    this.demoActionGapUntil = 0;
    this.demoRetries = 0;
    this.cancelPointer();
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private updateDemo(): void {
    if (!this.demoActive) return;
    if (this.phase !== 'playing' || this.menuOpen || this.paused) {
      this.stopDemo('phase');
      return;
    }
    if (this.time > this.demoWatchdog) {
      this.stopDemo('watchdog');
      return;
    }
    const steps = LEVEL_SOLUTIONS[this.level.code]?.steps ?? [];
    if (steps.length === 0) {
      this.stopDemo('no-solution');
      return;
    }
    if (this.time < this.demoLeadUntil) {
      this.demoGuide = this.demoGuideForPreview(steps, 0);
      return;
    }
    if (this.physicsTime < this.demoActionGapUntil) {
      this.demoGuide = this.demoGuideForPreview(steps, this.demoStepIndex);
      return;
    }
    if (this.demoStepIndex >= steps.length) {
      this.demoGuide = null;
      return;
    }
    const step = steps[this.demoStepIndex];
    if (step.kind === 'wait') {
      if (!this.demoWaitActive) {
        this.demoWaitUntil = this.physicsTime + Math.max(0, step.sec);
        this.demoWaitActive = true;
        this.demoActionGapUntil = 0;
      }
      if (this.physicsTime < this.demoWaitUntil) {
        this.demoGuide = this.demoGuideForPreview(steps, this.demoStepIndex + 1);
        return;
      }
      this.demoWaitActive = false;
      this.demoStepIndex += 1;
      this.demoWatchdog = this.time + DEMO_MAX_IDLE;
      return;
    }
    if (step.kind === 'waitFor') {
      if (this.demoWaitForStart === null) {
        this.demoWaitForStart = this.physicsTime;
        this.demoActionGapUntil = 0;
      }
      if (!this.evalHintCond(step.cond)) {
        if (step.maxMs !== undefined && this.physicsTime - this.demoWaitForStart >= step.maxMs / 1000) {
          this.stopDemo('condition-timeout');
          return;
        }
        this.demoGuide = this.demoGuideForPreview(steps, this.demoStepIndex + 1);
        return;
      }
      this.demoWaitForStart = null;
      this.demoStepIndex += 1;
      this.demoWatchdog = this.time + DEMO_MAX_IDLE;
      return;
    }
    if (
      step.kind === 'dropRoto' &&
      step.atX !== undefined &&
      this.roto &&
      this.roto.carrying &&
      !this.roto.omFalling &&
      this.roto.x < step.atX
    ) {
      this.demoGuide = {
        kind: 'tap',
        ready: false,
        x: this.roto.x + this.roto.omNomDx,
        y: this.roto.y + this.roto.omNomDy,
        radius: 60,
      };
      return;
    }
    const guide = this.guideForHintAction(step, true);
    this.demoGuide = guide;
    if (this.isHintActionDone(step)) {
      this.demoStepIndex += 1;
      this.demoWatchdog = this.time + DEMO_MAX_IDLE;
      return;
    }
    if (!this.performDemoAction(step)) {
      // 气球等动态目标可能短暂被相邻目标遮挡，下一帧重试（仍走真实指针输入）
      const tapLike =
        step.kind === 'popBalloon' ||
        step.kind === 'tapBlower' ||
        step.kind === 'tapCradle23Blower' ||
        step.kind === 'popSpare' ||
        step.kind === 'popCover' ||
        step.kind === 'dropRoto' ||
        step.kind === 'useSpare' ||
        step.kind === 'useBalloon';
      this.demoRetries += 1;
      if (!tapLike || this.demoRetries > 4) {
        this.stopDemo('action-failed');
        return;
      }
      return;
    }
    this.demoRetries = 0;
    this.demoStepsExecuted += 1;
    this.demoTotalSteps += 1;
    this.demoActionLog.push(
      step.kind === 'cut'
        ? `cut:${step.rope}`
        : step.kind === 'cutPlank'
          ? `cutPlank:${step.plank}.${step.side}`
          : step.kind === 'popBalloon'
            ? `popBalloon:${step.balloon}`
            : step.kind === 'tapBlower'
              ? `tapBlower:${step.blower}`
              : step.kind === 'popCover'
              ? `popCover:${step.cover}`
              : step.kind === 'cutRelay18'
                ? `cutRelay18:${step.rope}`
                : step.kind === 'cutCarrierRope'
                  ? `cutCarrierRope:${step.rope}`
                  : step.kind === 'cutSwingLog'
                    ? `cutSwingLog:${step.log}`
                  : step.kind === 'cutChain'
                    ? `cutChain:${step.chain}.${step.segment ?? ''}`
                    : step.kind,
    );
    this.demoWaitActive = false;
    this.demoWaitForStart = null;
    this.demoStepIndex += 1;
    this.demoWatchdog = this.time + DEMO_MAX_IDLE;
    if (guide) this.demoAfterGuide = { guide, until: this.time + DEMO_GHOST_TIME };
    this.demoActionGapUntil = this.physicsTime + DEMO_ACTION_GAP;
  }

  private demoGuideForPreview(steps: readonly SolutionAction[], from: number): HintGuide | null {
    const idx = this.findNextHintTarget(steps, from);
    if (idx < 0) return null;
    return this.guideForHintAction(steps[idx], false);
  }

  private performDemoAction(action: SolutionAction): boolean {
    switch (action.kind) {
      case 'cut': {
        for (const c of this.demoCutCandidates(action).slice(0, 6)) {
          this.demoDispatchSwipe(c.x0, c.y0, c.x1, c.y1);
          if (this.isHintActionDone(action)) return true;
        }
        return false;
      }
      case 'cutPlank': {
        for (const c of this.demoCutPlankCandidates(action).slice(0, 6)) {
          this.demoDispatchSwipe(c.x0, c.y0, c.x1, c.y1);
          if (this.isHintActionDone(action)) return true;
        }
        return false;
      }
      case 'cutSwingLog': {
        this.cutSwing14Log(action.log);
        return this.isHintActionDone(action);
      }
      case 'cutCradle': {
        const st = this.cradle15;
        if (!st || st.ropesCut[action.rope]) return true;
        const seg = this.cradle15RopeSegment(action.rope);
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'cutCarrierRope': {
        const roto = this.roto;
        if (!roto || roto.mode !== 'carrier') return true;
        if (this.isHintActionDone(action)) return true;
        const g = this.guideForHintAction(action, true);
        if (!g || g.kind !== 'cut') return true;
        const tx = g.bx - g.ax;
        const ty = g.by - g.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const half of [34, 44, 50]) {
          for (const frac of [0.5, 0.42, 0.58]) {
            const mx = g.ax + tx * frac;
            const my = g.ay + ty * frac;
            this.demoDispatchSwipe(mx + nx * half, my + ny * half, mx - nx * half, my - ny * half);
            if (this.isHintActionDone(action)) return true;
          }
        }
        return this.isHintActionDone(action);
      }
      case 'cutChain': {
        const ch = this.logChains[action.chain];
        if (!ch) return true;
        const seg = action.segment ?? this.chainCutSegment(ch);
        if (ch.cutSegments[seg]) return true;
        const ep = this.logChainSegmentEndpoints(ch, seg);
        if (!ep) return true;
        const tx = ep.bx - ep.ax;
        const ty = ep.by - ep.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const half of [34, 44, 50]) {
          for (const frac of [0.5, 0.42, 0.58]) {
            const mx = ep.ax + tx * frac;
            const my = ep.ay + ty * frac;
            this.demoDispatchSwipe(mx + nx * half, my + ny * half, mx - nx * half, my - ny * half);
            if (this.isHintActionDone(action)) return true;
          }
        }
        return this.isHintActionDone(action);
      }
      case 'cutHang16': {
        const st = this.hang16;
        if (!st || st.cut[action.rope]) return true;
        const segs = this.hang16RopeSegments(action.rope);
        const seg = segs[Math.floor(segs.length / 2)];
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'cutRelay22': {
        const st = this.relay22;
        if (!st || st.ropesCut[action.rope]) return true;
        const seg = this.relay22RopeSegment(action.rope);
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'cutCradle23': {
        const st = this.cradle23;
        if (!st || st.ropesCut[action.rope]) return true;
        const seg = this.cradle23RopeSegment(action.rope);
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'tapCradle23Blower': {
        const bl = this.level.cradle23?.blowers[action.blower];
        if (!bl) return true;
        if (this.isHintActionDone(action)) return true;
        const p = this.demoTapPoint(bl.x, bl.y, bl.r, `cradle23:blower:${action.blower}`);
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'cutClaw24':
        return true;
      case 'tapClaw24': {
        const st = this.claw24;
        const kd = this.level.claw24;
        if (!st || !kd || st.blown) return true;
        const p = this.demoTapPoint(kd.blower.x, kd.blower.y, kd.blower.r, 'claw24:blower');
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'tapClaw24Roto': {
        const st = this.claw24;
        if (!st) return true;
        if (this.isHintActionDone(action)) return true;
        const p = this.demoTapPoint(st.rotoX, st.rotoY, 86, 'claw24:roto');
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'cutRelay18': {
        const st = this.relay18;
        if (!st || st.ropesCut[action.rope]) return true;
        const seg = this.relay18RopeSegment(action.rope);
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'cutCarry19': {
        const st = this.carry19;
        const cd = this.level.carry19;
        if (!st || !cd || st.ropeCut) return true;
        const tx = st.candyX - cd.anchor.x;
        const ty = st.candyY - 4 - cd.anchor.y;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = cd.anchor.x + tx * frac;
          const my = cd.anchor.y + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'tapRoto19': {
        const st = this.carry19;
        if (!st || st.rotoPhase !== 'idle') return true;
        this.demoDispatchTap(st.rotoX, st.rotoY);
        return this.isHintActionDone(action);
      }
      case 'cutLift20': {
        const st = this.lift20;
        const ld = this.level.lift20;
        if (!st || !ld || st.ropeCut) return true;
        const tx = ld.candyStart.x - ld.anchor.x;
        const ty = ld.candyStart.y - ld.anchor.y;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = ld.anchor.x + tx * frac;
          const my = ld.anchor.y + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'cutNet21': {
        const st = this.net21;
        if (!st || st.ropesCut[action.rope]) return true;
        const seg = this.net21RopeSegment(action.rope);
        if (!seg) return true;
        const tx = seg.bx - seg.ax;
        const ty = seg.by - seg.ay;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        for (const frac of [0.5, 0.42, 0.58]) {
          const mx = seg.ax + tx * frac;
          const my = seg.ay + ty * frac;
          this.demoDispatchSwipe(mx + nx * 34, my + ny * 34, mx - nx * 34, my - ny * 34);
          if (this.isHintActionDone(action)) return true;
        }
        return this.isHintActionDone(action);
      }
      case 'popBalloon': {
        if (this.level.code === '1-17' && this.blow17) {
          const rb = this.blow17.balloons[action.balloon];
          if (!rb || rb.popped) return true;
          const p = this.demoTapPoint(rb.x, rb.y, rb.r + 6, `balloon17:${action.balloon}`);
          this.demoDispatchTap(p.x, p.y);
          return this.isHintActionDone(action);
        }
        if (this.level.code === '1-20' && this.lift20) {
          const st = this.lift20;
          if (!st.balloonsAlive[action.balloon]) return true;
          const p = this.demoTapPoint(
            st.balloonX[action.balloon],
            st.balloonY[action.balloon],
            42,
            `balloon20:${action.balloon}`,
          );
          this.demoDispatchTap(p.x, p.y);
          return this.isHintActionDone(action);
        }
        if (this.level.code === '1-21' && this.net21) {
          const st = this.net21;
          if (!st.balloonsAlive[action.balloon]) return true;
          const p = this.demoTapPoint(
            st.balloonX[action.balloon],
            st.balloonY[action.balloon],
            46,
            `balloon21:${action.balloon}`,
          );
          this.demoDispatchTap(p.x, p.y);
          return this.isHintActionDone(action);
        }
        const b = this.balloons[action.balloon];
        if (!b || !b.alive) return true;
        const p = this.demoTapPoint(b.x, b.y, b.radius + 18, `balloon:${action.balloon}`);
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'tapBlower': {
        const bl = this.blowers[action.blower];
        if (!bl) return true;
        const p = this.demoTapPoint(bl.x, bl.y, bl.radius, `blower:${action.blower}`);
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'popSpare': {
        const b = this.balloons.find((it) => it.attach === 'spare' && it.alive);
        if (!b) return true;
        const p = this.demoTapPoint(b.x, b.y, b.radius + 18, 'spare');
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'popCover': {
        const cv = this.covers[action.cover];
        if (!cv || !cv.active || cv.falling) return true;
        const p = this.demoTapPoint(
          cv.balloon.x,
          cv.balloon.y,
          cv.balloon.radius + 20,
          `cover:${action.cover}`,
        );
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'dropRoto': {
        const roto = this.roto;
        if (roto && roto.mode === 'carrier') {
          return true;
        }
        if (!roto || !roto.carrying || roto.omFalling) return true;
        const p = this.demoTapPoint(roto.omX, roto.omY, 84, 'roto');
        this.demoDispatchTap(p.x, p.y);
        return this.isHintActionDone(action);
      }
      case 'useSpare': {
        if (this.isHintActionDone(action)) return true;
        const p = this.demoTapPoint(this.candy.x, this.candy.y, 52, 'useSpare');
        this.demoDispatchTap(p.x, p.y);
        if (this.isHintActionDone(action)) return true;
        // 与玩家点击左下角「备用气球」按钮等价的 DOM 动作路径
        if (!this.spareBtn.disabled) this.spareBtn.click();
        return this.isHintActionDone(action);
      }
      case 'useBalloon': {
        if (this.isHintActionDone(action)) return true;
        if (this.inventoryBalloons <= 0) return true;
        if (!this.balloonArmed) {
          if (!this.spareBtn.disabled) this.spareBtn.click();
          else if (this.demoActive) this.onSpareBtnClick();
          if (!this.balloonArmed) return false;
        }
        const target = action.target ?? 'candy';
        if (target === 'candy') {
          const p = this.demoTapPoint(this.candy.x, this.candy.y, 52, 'useBalloon:candy');
          this.demoDispatchTap(p.x, p.y);
        } else {
          const log = this.logs[target];
          if (!log || !log.balloonable) {
            this.balloonArmed = false;
            this.updatePropsUi();
            return true;
          }
          const p = this.demoTapPoint(log.x, log.y, log.r + 18, `useBalloon:${target}`);
          this.demoDispatchTap(p.x, p.y);
        }
        return this.isHintActionDone(action);
      }
      case 'dropCandy': {
        if (this.isHintActionDone(action)) return true;
        if (this.inventoryCandies <= 0) return true;
        this.dropExtraCandy(true);
        return this.isHintActionDone(action);
      }
      case 'wait':
      case 'waitFor':
        return true;
    }
  }

  private demoInside(x: number, y: number): boolean {
    return x > 8 && x < STAGE_WIDTH - 8 && y > 8 && y < STAGE_HEIGHT - 8;
  }

  private demoClearance(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    targetRope: number,
    targetPlank: number,
    targetSide: 'left' | 'right' | null,
  ): number {
    const out = { x: 0, y: 0, d2: 0 };
    const sx = new Float64Array(9);
    const sy = new Float64Array(9);
    let min2 = Infinity;
    for (let i = 0; i < this.ropes.length; i++) {
      if (i === targetRope || this.ropes[i].cut) continue;
      const r = this.ropes[i];
      sampleRope(r.ax, r.ay, this.candy.x, this.candy.y, r.l0, sx, sy);
      for (let k = 0; k < 8; k++) {
        closestSegSeg(x0, y0, x1, y1, sx[k], sy[k], sx[k + 1], sy[k + 1], out);
        if (out.d2 < min2) min2 = out.d2;
      }
    }
    for (let i = 0; i < this.planks.length; i++) {
      const p = this.planks[i];
      if (p.fixed || p.falling) continue;
      for (const side of ['left', 'right'] as const) {
        if (i === targetPlank && side === targetSide) continue;
        const peg = side === 'left' ? p.leftPeg : p.rightPeg;
        if (!peg || (side === 'left' ? p.leftCut : p.rightCut)) continue;
        const ex = side === 'left' ? p.x1 : p.x2;
        const ey = side === 'left' ? p.y1 : p.y2;
        closestSegSeg(x0, y0, x1, y1, peg.x, peg.y, ex, ey, out);
        if (out.d2 < min2) min2 = out.d2;
      }
    }
    return Math.sqrt(min2);
  }

  private demoCutCandidates(
    action: Extract<SolutionAction, { kind: 'cut' }>,
  ): { x0: number; y0: number; x1: number; y1: number }[] {
    const r = this.ropes[action.rope];
    if (!r || r.cut) return [];
    const sx = new Float64Array(9);
    const sy = new Float64Array(9);
    sampleRope(r.ax, r.ay, this.candy.x, this.candy.y, r.l0, sx, sy);
    const out: { x0: number; y0: number; x1: number; y1: number; score: number }[] = [];
    for (let k = 2; k <= 6; k++) {
      const px = (sx[k] + sx[k + 1]) / 2;
      const py = (sy[k] + sy[k + 1]) / 2;
      const tx = sx[k + 1] - sx[k];
      const ty = sy[k + 1] - sy[k];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      for (const sign of [1, -1]) {
        for (const half of [30, 22, 40]) {
          const x0 = px + nx * sign * half;
          const y0 = py + ny * sign * half;
          const x1 = px - nx * sign * half;
          const y1 = py - ny * sign * half;
          if (!this.demoInside(x0, y0) || !this.demoInside(x1, y1)) continue;
          if (this.demoTapHit(x0, y0) || this.demoTapHit(x1, y1)) continue;
          out.push({
            x0,
            y0,
            x1,
            y1,
            score: this.demoClearance(x0, y0, x1, y1, action.rope, -1, null),
          });
        }
      }
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  private demoCutPlankCandidates(
    action: Extract<SolutionAction, { kind: 'cutPlank' }>,
  ): { x0: number; y0: number; x1: number; y1: number }[] {
    const p = this.planks[action.plank];
    const peg = action.side === 'left' ? p?.leftPeg : p?.rightPeg;
    if (!p || !peg) return [];
    const ex = action.side === 'left' ? p.x1 : p.x2;
    const ey = action.side === 'left' ? p.y1 : p.y2;
    const tx = ex - peg.x;
    const ty = ey - peg.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const out: { x0: number; y0: number; x1: number; y1: number; score: number }[] = [];
    for (const t of [0.5, 0.38, 0.62]) {
      const px = peg.x + tx * t;
      const py = peg.y + ty * t;
      for (const sign of [1, -1]) {
        for (const half of [30, 22, 40]) {
          const x0 = px + nx * sign * half;
          const y0 = py + ny * sign * half;
          const x1 = px - nx * sign * half;
          const y1 = py - ny * sign * half;
          if (!this.demoInside(x0, y0) || !this.demoInside(x1, y1)) continue;
          if (this.demoTapHit(x0, y0) || this.demoTapHit(x1, y1)) continue;
          out.push({
            x0,
            y0,
            x1,
            y1,
            score: this.demoClearance(x0, y0, x1, y1, -1, action.plank, action.side),
          });
        }
      }
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  /** 划绳起止点不得落在可点对象上（pointerdown 会先走 handleTap 命中判定） */
  private demoTapHit(x: number, y: number): boolean {
    if (this.blow17) {
      for (const b of this.blow17.balloons) {
        if (!b.popped && Math.hypot(x - b.x, y - b.y) <= b.r + 6) return true;
      }
    }
    for (const bl of this.blowers) {
      if (Math.hypot(x - bl.x, y - bl.y) <= bl.radius) return true;
    }
    for (const b of this.balloons) {
      if (!b.alive) continue;
      if (Math.hypot(x - b.x, y - b.y) <= b.radius + 18) return true;
    }
    for (const cv of this.covers) {
      if (!cv.active || cv.falling) continue;
      if (Math.hypot(x - cv.balloon.x, y - cv.balloon.y) <= cv.balloon.radius + 20) return true;
    }
    const roto = this.roto;
    if (roto && roto.carrying && !roto.omFalling) {
      if (Math.hypot(x - roto.x, y - roto.y) <= 62) return true;
      if (
        Math.hypot(x - (roto.x + roto.omNomDx), y - (roto.y + roto.omNomDy)) <= 84
      ) {
        return true;
      }
    }
    if (this.level.spareBalloon && this.spareAvailable && !this.spareUsed) {
      if (Math.hypot(x - this.candy.x, y - this.candy.y) <= 52) return true;
    }
    return false;
  }

  /** 与 handleTap 完全一致的命中优先级预判，确保演示点按命中预期目标 */
  private demoTapWouldHit(x: number, y: number, target: string): boolean {
    if (this.claw24 && this.level.claw24) {
      const st = this.claw24;
      const kd = this.level.claw24;
      const hitR = Math.max(kd.blower.r + 8, 66);
      if (Math.hypot(x - kd.blower.x, y - kd.blower.y) <= hitR) return target === 'claw24:blower';
      if (Math.hypot(x - st.rotoX, y - st.rotoY) <= 86) return target === 'claw24:roto';
    }
    if (this.cradle23 && this.level.cradle23) {
      const cd = this.level.cradle23;
      for (let i = 0; i < cd.blowers.length && i < 2; i++) {
        const b = cd.blowers[i];
        const hitR = Math.max(b.r + 8, 60);
        if (Math.hypot(x - b.x, y - b.y) <= hitR) {
          return target === `cradle23:blower:${i}`;
        }
      }
    }
    if (this.blow17) {
      for (let i = 0; i < 2; i++) {
        const b = this.blow17.balloons[i];
        if (!b.popped && Math.hypot(x - b.x, y - b.y) <= b.r + 6) {
          return target === `balloon17:${i}`;
        }
      }
    }
    const roto = this.roto;
    if (roto && roto.carrying && !roto.omFalling) {
      const ox = roto.x + roto.omNomDx;
      const oy = roto.y + roto.omNomDy;
      if (Math.hypot(x - roto.x, y - roto.y) <= 62 || Math.hypot(x - ox, y - oy) <= 84) {
        return target === 'roto';
      }
    }
    for (let i = 0; i < this.blowers.length; i++) {
      const bl = this.blowers[i];
      if (Math.hypot(x - bl.x, y - bl.y) <= bl.radius) {
        return target === `blower:${i}`;
      }
    }
    for (let i = this.covers.length - 1; i >= 0; i--) {
      const cv = this.covers[i];
      if (!cv.active || cv.falling) continue;
      if (Math.hypot(x - cv.balloon.x, y - cv.balloon.y) <= cv.balloon.radius + 20) {
        return target === `cover:${i}`;
      }
    }
    for (let i = this.balloons.length - 1; i >= 0; i--) {
      const b = this.balloons[i];
      if (!b.alive) continue;
      if (Math.hypot(x - b.x, y - b.y) <= b.radius + 18) {
        return target === `balloon:${i}` || (target === 'spare' && b.attach === 'spare');
      }
    }
    if (this.level.spareBalloon && this.spareAvailable && !this.spareUsed) {
      if (Math.hypot(x - this.candy.x, y - this.candy.y) <= 52) return target === 'useSpare';
    }
    return false;
  }

  /** 在目标命中圆内找能按 handleTap 优先级命中目标的落点 */
  private demoTapPoint(tx: number, ty: number, hitR: number, target: string): { x: number; y: number } {
    const rivals: { x: number; y: number; r: number }[] = [];
    if (this.blow17) {
      for (const b of this.blow17.balloons) {
        if (!b.popped) rivals.push({ x: b.x, y: b.y, r: b.r + 6 });
      }
    }
    for (const bl of this.blowers) rivals.push({ x: bl.x, y: bl.y, r: bl.radius });
    for (const b of this.balloons) {
      if (b.alive) rivals.push({ x: b.x, y: b.y, r: b.radius + 18 });
    }
    for (const cv of this.covers) {
      if (cv.active && !cv.falling) {
        rivals.push({ x: cv.balloon.x, y: cv.balloon.y, r: cv.balloon.radius + 20 });
      }
    }
    let best = { x: tx, y: ty, score: -Infinity };
    for (let a = 0; a < 36; a++) {
      for (const rr of [0, 10, 20, 30, 40, 50, 56]) {
        if (rr > hitR - 2) continue;
        const x = tx + Math.cos((a / 36) * TAU) * rr;
        const y = ty + Math.sin((a / 36) * TAU) * rr;
        if (!this.demoInside(x, y)) continue;
        let minD = Infinity;
        for (const rv of rivals) minD = Math.min(minD, Math.hypot(x - rv.x, y - rv.y) - rv.r);
        const score =
          (this.demoTapWouldHit(x, y, target) ? 1e6 : 0) + Math.min(minD, 120) - rr * 0.2;
        if (score > best.score) best = { x, y, score };
      }
    }
    return { x: best.x, y: best.y };
  }

  private demoStageToClient(x: number, y: number): { x: number; y: number } {
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    return {
      x: rect.left + layout.originX + x * layout.scale,
      y: rect.top + layout.originY + y * layout.scale,
    };
  }

  private demoDispatchTap(x: number, y: number): void {
    const p = this.demoStageToClient(x, y);
    const base = {
      pointerId: DEMO_POINTER_ID,
      pointerType: 'mouse' as const,
      isPrimary: true,
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: p.x,
      clientY: p.y,
    };
    const canvas = this.ctx.canvas;
    canvas.dispatchEvent(new PointerEvent('pointerdown', { ...base, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { ...base, buttons: 0 }));
  }

  private demoDispatchSwipe(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.demoStageToClient(x0, y0);
    const b = this.demoStageToClient(x1, y1);
    const base = {
      pointerId: DEMO_POINTER_ID,
      pointerType: 'mouse' as const,
      isPrimary: true,
      bubbles: true,
      cancelable: true,
      button: 0,
    };
    const canvas = this.ctx.canvas;
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { ...base, buttons: 1, clientX: a.x, clientY: a.y }),
    );
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          ...base,
          buttons: 1,
          clientX: a.x + (b.x - a.x) * t,
          clientY: a.y + (b.y - a.y) * t,
        }),
      );
    }
    canvas.dispatchEvent(
      new PointerEvent('pointerup', { ...base, buttons: 0, clientX: b.x, clientY: b.y }),
    );
  }

  // ---------- 新机制首次出现手势教程 ----------

  private setupTutorial(levelIndex: number, def: LevelDef): void {
    this.tutorialActive = false;
    this.tutorialGuideView = null;
    this.tutorialLabelView = '';
    this.tutorialDef = null;
    this.tutorialKey = '';
    this.tutorialUntil = 0;
    this.tutorialStartAt = this.physicsTime + 0.55;
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
    if (this.starsForLevel(levelIndex) >= 1 && !(def.tutorials ?? []).some((t) => t.id === 'roto')) return;
    for (const t of def.tutorials ?? []) {
      // 1-10 松手手势 v2：换新 key，保证旧版已掌握/已通关的玩家也能再看到一次新版释放引导
      const key = t.id === 'roto' ? `${levelIndex}:${t.id}:v2` : `${levelIndex}:${t.id}`;
      if (!this.tutorialMastered.has(key)) {
        this.tutorialDef = t;
        this.tutorialKey = key;
        break;
      }
    }
  }

  private updateTutorial(): void {
    this.itemTipOn = false;
    if (!this.tutorialDef) {
      this.tutorialActive = false;
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      return;
    }
    // 开场提示阶段（intro）也显示手势引导，让玩家在点开始后的提示卡阶段就看到指向目标的手势
    if ((this.phase !== 'playing' && this.phase !== 'intro') || this.menuOpen || this.paused || this.demoActive) {
      this.tutorialActive = false;
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      return;
    }
    if (this.isTutorialDone(this.tutorialDef)) {
      this.completeTutorial();
      return;
    }
    if (this.tutorialMastered.has(this.tutorialKey)) {
      this.tutorialActive = false;
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      return;
    }
    if (!this.tutorialActive) {
      if (this.tutorialDef.trigger === 'spare-ready') {
        if (!this.isSpareTutorialReady()) {
          this.tutorialGuideView = null;
          this.tutorialLabelView = '';
          return;
        }
      } else if (this.tutorialDef.waitFor && !this.evalHintCond(this.tutorialDef.waitFor)) {
        this.tutorialGuideView = null;
        this.tutorialLabelView = '';
        return;
      } else if (this.phase === 'playing' && this.physicsTime < this.tutorialStartAt) {
        this.tutorialGuideView = null;
        this.tutorialLabelView = '';
        return;
      }
      this.tutorialActive = true;
      this.tutorialUntil = this.physicsTime + 14;
    }
    if (this.hintLeft > 0) {
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      this.tutorialUntil = this.physicsTime + 14;
      return;
    }
    // 1-10 松手教学：携带团仔期间持续显示手势，直到玩家点按释放或过关
    if (this.tutorialDef.id === 'roto' && this.roto && this.roto.carrying && !this.roto.omFalling) {
      this.tutorialUntil = this.physicsTime + 14;
    }
    if (this.physicsTime > this.tutorialUntil) {
      this.tutorialActive = false;
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      return;
    }
    // 1-8 道具气球教学：糖果离开叶左端（如直接切绳落下）或已放球后撤回提示
    if (
      this.tutorialDef.id === 'item' &&
      this.tutorialDef.waitFor &&
      !this.balloonArmed &&
      !this.evalHintCond(this.tutorialDef.waitFor)
    ) {
      this.tutorialActive = false;
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      return;
    }
    const guide = this.buildTutorialGuide(this.tutorialDef);
    if (!guide) {
      this.tutorialGuideView = null;
      this.tutorialLabelView = '';
      if (this.tutorialDef.id === 'item' && !this.balloonArmed) this.itemTipOn = true;
      return;
    }
    this.tutorialGuideView = guide;
    this.tutorialLabelView = this.tutorialDef.label;
  }

  private isTutorialDone(def: TutorialDef): boolean {
    switch (def.id) {
      case 'cut':
        return this.ropes[def.rope ?? 0]?.cut === true;
      case 'balloon':
        return this.balloons[def.balloon ?? 0]?.alive === false;
      case 'spare':
        return this.spareUsed || this.balloons.some((b) => b.attach === 'spare' && b.alive);
      case 'item':
        return (
          this.balloons.some((b) => b.attach === 'spare') ||
          this.inventoryBalloons < (this.level.inventoryBalloons ?? 0)
        );
      case 'roto':
        return this.roto ? this.roto.leaving : true;
      default:
        return false;
    }
  }

  private isSpareTutorialReady(): boolean {
    if (!this.spareAvailable || this.spareUsed) return false;
    if (this.balloons.some((b) => b.attach === 'candy' && b.alive)) return false;
    return this.candy.y > 340 && Math.abs(this.candy.vy) < 160;
  }

  private buildTutorialGuide(def: TutorialDef): HintGuide | null {
    if (def.kind === 'cut') {
      const rope = this.ropes[def.rope ?? 0];
      if (!rope || rope.cut) return null;
      return {
        kind: 'cut',
        ready: true,
        ax: rope.ax,
        ay: rope.ay,
        bx: this.candy.x,
        by: this.candy.y,
        l0: rope.l0,
      };
    }
    if (def.id === 'balloon') {
      const b = this.balloons[def.balloon ?? 0];
      if (!b || !b.alive) return null;
      return { kind: 'tap', ready: true, x: b.x, y: b.y, radius: (b.radius ?? 40) + 8 };
    }
    if (def.id === 'spare') {
      if (!this.spareAvailable || this.spareUsed) return null;
      return { kind: 'tap', ready: true, x: this.candy.x, y: this.candy.y, radius: 48 };
    }
    if (def.id === 'item') {
      if (!this.balloonArmed) return null;
      return { kind: 'tap', ready: true, x: this.candy.x, y: this.candy.y, radius: 48 };
    }
    if (def.id === 'roto') {
      const r = this.roto;
      if (!r || !r.carrying || r.omFalling) return null;
      // 手势落在 Roto 脚与团仔头顶/叶子的紧抓区域中心，跟随 Roto 移动
      return {
        kind: 'tap',
        ready: true,
        x: r.x + r.omNomDx,
        y: r.y + Math.round(r.omNomDy * 0.52),
        radius: 78,
      };
    }
    return null;
  }

  private completeTutorial(): void {
    if (this.tutorialKey) {
      if (!this.tutorialMastered.has(this.tutorialKey)) {
        this.tutorialMastered.add(this.tutorialKey);
        saveTutorialMastered(this.tutorialMastered);
      }
    }
    this.tutorialDef = null;
    this.tutorialActive = false;
    this.tutorialGuideView = null;
    this.tutorialLabelView = '';
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
  }

  private masterLevelTutorials(): void {
    let changed = false;
    for (const t of this.level.tutorials ?? []) {
      const key = t.id === 'roto' ? `${this.levelIndex}:${t.id}:v2` : `${this.levelIndex}:${t.id}`;
      if (!this.tutorialMastered.has(key)) {
        this.tutorialMastered.add(key);
        changed = true;
      }
    }
    if (changed) saveTutorialMastered(this.tutorialMastered);
    this.tutorialDef = null;
    this.tutorialActive = false;
    this.tutorialGuideView = null;
    this.tutorialLabelView = '';
    this.itemTipOn = false;
    this.applyItemTutorialTip(false);
  }

  /** 1-8 道具气球教学：显示/隐藏气球按钮高亮与气泡提示（DOM 覆盖，pointer-events:none 不挡输入） */
  private applyItemTutorialTip(visible: boolean): void {
    if (this.itemTipShown !== visible) {
      this.itemTipShown = visible;
      this.itemTip.hidden = !visible;
      this.itemTip.style.display = visible ? '' : 'none';
      this.spareBtn.classList.toggle('is-tutorial', visible);
    }
    if (!visible) return;
    const text = this.tutorialDef?.prompt || '用气球道具把糖果吊起来！';
    if (text !== this.itemTipText) {
      this.itemTipText = text;
      const textEl = this.itemTip.querySelector('.cr-item-tip-text');
      if (textEl) textEl.textContent = text;
    }
    const btn = this.spareBtn;
    if (btn.offsetWidth > 0) {
      const left = btn.offsetLeft + btn.offsetWidth / 2;
      const posKey = `${left}|${btn.offsetWidth}`;
      if (posKey !== this.itemTipPosKey) {
        this.itemTipPosKey = posKey;
        this.itemTip.style.left = `${left}px`;
      }
    }
  }

  private syncView(): void {
    const v = this.view;
    v.level = this.level;
    v.chapter = this.level.chapter;
    v.candyX = this.candy.x;
    v.candyY = this.candy.y;
    v.candyRot = this.candy.rot;
    v.candyVx = this.candy.vx;
    v.candyVy = this.candy.vy;
    v.candyVisible = this.phase !== 'winOverlay' && this.phase !== 'ended' && !this.candyEaten;
    v.ropes = this.ropes;
    v.stars = this.stars;
    v.remnants = this.remnants;
    v.particles = this.particles;
    v.floats = this.floats;
    v.trail = this.trail;
    v.planks = this.planks;
    v.balloons = this.balloons;
    v.covers = this.covers;
    for (const b of this.blowers) b.blowing = this.physicsTime < b.blowUntil;
    v.blowers = this.blowers;
    v.cradle15 = this.cradle15;
    v.hang16 = this.hang16;
    v.blow17 = this.blow17;
    v.relay18 = this.relay18;
    v.carry19 = this.carry19;
    v.lift20 = this.lift20;
    v.relay22 = this.relay22;
    v.cradle23 = this.cradle23;
    v.claw24 = this.claw24;
    v.net21 = this.net21;
    v.roto = this.roto;
    v.discs = this.discs;
    v.spareAvailable = this.level.spareBalloon === true && this.spareAvailable;
    v.spareUsed = this.spareUsed;
    v.banner = this.banner;
    v.loadingTimedOut = this.loadingTimedOut;
    v.phase = this.phase;
    v.levelStatus = this.levelStatus;
    v.levelStars = this.sceneCollected;
    v.clovers = this.clovers;
    v.attempts = this.attempts;
    v.time = this.time;
    v.shake = this.shake;
    v.flash = this.flash;
    v.flashKind = this.flashKind;
    v.mouthEat = this.mouthEat;
    v.mouthX = this.mouth.x;
    v.mouthY = this.mouth.y;
    v.redRopeActive = this.activeRedRopes;
    v.logs = this.logs;
    v.swingLogCut = this.swing14 ? this.swing14.logs.map((l) => l.cut) : [];
    v.swingLogGone = this.swing14 ? this.swing14.logs.map((l) => l.gone) : [];
    v.logChains = this.logChains;
    v.extraCandyList = this.extraCandies;
    v.patrols = this.patrols;
    v.movers = this.movers;
    v.sadTimer = this.sadTimer;
    v.pointerActive = this.activePointerId !== null;
    v.freezeLeft = this.freezeLeft;
    v.handArmed = this.handArmed;
    v.handGrabbing = this.handGrabbing;
    v.handHold = this.handHold;

    const hintActive =
      this.phase === 'playing' && !this.menuOpen && !this.paused && this.hintLeft > 0;
    if (this.demoActive) {
      const ghost =
        this.demoAfterGuide && this.time < this.demoAfterGuide.until
          ? this.demoAfterGuide.guide
          : null;
      v.hintGuide = this.demoGuide ?? ghost;
    } else {
      v.hintGuide = hintActive ? this.resolveHintGuide() : null;
    }
    const tutorialVisible =
      (this.phase === 'playing' || this.phase === 'intro') &&
      !this.menuOpen &&
      !this.paused &&
      !this.demoActive &&
      !hintActive &&
      this.tutorialActive &&
      this.tutorialGuideView !== null;
    v.tutorialGuide = tutorialVisible ? this.tutorialGuideView : null;
    v.tutorialLabel = tutorialVisible ? this.tutorialLabelView : '';
    const itemTipVisible =
      this.itemTipOn &&
      this.tutorialDef?.id === 'item' &&
      this.tutorialActive &&
      !this.balloonArmed &&
      (this.phase === 'playing' || this.phase === 'intro') &&
      !this.menuOpen &&
      !this.paused &&
      !this.demoActive &&
      !hintActive &&
      !this.tutorialMastered.has(this.tutorialKey);
    this.applyItemTutorialTip(itemTipVisible);
    const tipText = this.demoActive
      ? `演示中 · 点击「停止演示」可随时取消`
      : hintActive
        ? `提示 · ${this.level.hint}`
        : '';
    if (tipText !== this.lastHintTipText) {
      this.lastHintTipText = tipText;
      this.hintTip.textContent = tipText;
    }
    this.hintTip.hidden = !this.demoActive && !hintActive;
    this.hintTip.classList.toggle('is-demo', this.demoActive);
  }

  private updateHud(force = false): void {
    const levelText = `第 ${this.level.chapter} 章 ${this.level.code}`;
    if (force || levelText !== this.lastLevelText) {
      this.lastLevelText = levelText;
      this.levelStat.set(levelText);
    }
    const attemptText = `×${this.attempts}`;
    if (force || attemptText !== this.lastAttemptText) {
      this.lastAttemptText = attemptText;
      this.attemptStat.set(attemptText);
    }
    const starText = `${Math.min(STARS_PER_LEVEL, this.sceneCollected)} / ${STARS_PER_LEVEL}`;
    if (force || starText !== this.lastStarText) {
      this.lastStarText = starText;
      this.starStat.set(starText);
    }
    const hasClovers = this.clovers.length > 0;
    this.cloverStat.root.hidden = !hasClovers;
    this.cloverStat.root.style.display = hasClovers ? '' : 'none';
    if (hasClovers) {
      const collectedClovers = this.clovers.reduce((n, c) => n + (c.collected ? 1 : 0), 0);
      const cloverText = `${collectedClovers} / ${this.clovers.length}`;
      if (force || cloverText !== this.lastCloverText) {
        this.lastCloverText = cloverText;
        this.cloverStat.set(cloverText);
      }
    }
    const scoreText = String(this.score);
    if (force || scoreText !== this.lastScoreText) {
      this.lastScoreText = scoreText;
      this.scoreStat.set(scoreText);
    }
  }

  private resize(): void {
    const { width, height } = this.ctx.size;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.resize(Math.max(1, width), Math.max(1, height), dpr);
    this.syncView();
    this.renderer.draw(this.view);
  }
}
