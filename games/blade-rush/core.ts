/**
 * 双刃冲锋的纯逻辑层：不依赖 three.js，也不碰 DOM（localStorage 通过参数注入）。
 * 关卡生成是确定性的：同一个 stage / round 永远得到同一组事件，方便离线校验和复现。
 */

export const LANE_WIDTH = 2.3;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_HALF_WIDTH = 4.2;

export const ROUNDS_PER_STAGE = 5;
/** 关卡总数：每关 5 个普通阶段 + Boss，共 20 个完整关卡 */
export const LEVEL_COUNT = 20;
/** 旧版固定段长，仅保留兼容文档/旧引用；实际普通段长度由 roundLengthFor 决定 */
export const ROUND_LENGTH = 240;
export const BOSS_LENGTH = 60;
export const BOSS_TRIGGER_D = 54;
export const BOSS_SEGMENT_ROUND = 6;

export const BASE_SPEED = 15;
export const SPEED_STEP = 1;
export const MAX_SPEED = 23;

/** 每局初始 / 最大生命值：仅作兼容保留（障碍物不再扣血，hp 恒为满值；Boss 等级不足才失败） */
export const MAX_HP = 3;
/** 撞到陷阱后的停顿时间（秒，真实时间） */
export const HIT_STAGGER_TIME = 0.45;

/** 敌人各阶段等级基准（乘以关卡倍率与精英/首领/等级墙倍率后：第 1 关约 Lv10–150，第 20 关约 Lv67–1000） */
export const BASE_ENEMY_LEVELS: readonly number[] = [10, 20, 35, 50, 70];
/** 敌群等级达到该阈值时切换为红色精英恶魔（外观分档，不影响数值与判定） */
export const ELITE_ENEMY_LEVEL = 30;
/** Boss 基础等级：第 1 关约 240，第 20 关约 1608（按 stageScaleFor 线性递增） */
export const BOSS_BASE_LEVEL = 240;
/** 门加值基准：提高前期加值让玩家开局即可斩怪，同时随关卡倍率缩放，保持 20 关加值曲线可控 */
export const BASE_GATE_ADD: readonly number[] = [7, 8, 8, 8, 8];
/** 线性难度：每过 1 关，敌人 / 门 / Boss 等级倍率 +0.3（第 1 关 1.0，第 20 关 6.7） */
export const STAGE_SCALE_STEP = 0.3;
export const MAX_LEVEL = 9_999_999_999_999;

export const GEM_PICKUP = 5;
export const GEM_SCORE = 10;
/** 跳台机制：跳台距段起点距离（米）、弹跳弧线最高点（米，非平台高度） */
export const JUMP_PAD_D = 93;
/** 旧单跳台飞行距离常量：仅保留导出兼容，现行跳台距离用 jumpDistanceFor(variant) */
export const JUMP_DISTANCE = 14;
/** 旧单跳台弧线峰值高度常量：仅保留导出兼容，现行跳台高度用 jumpHeightFor(variant) */
export const JUMP_HEIGHT = 3.2;
export const JUMP_GEM_REWARD = GEM_PICKUP;
/** 双跳台变体：弹簧线圈跳台（短距、低弧）与蓝色箭头弹射板（长距、高弧） */
export type JumpVariant = 'spring' | 'launch';
export const JUMP_SPRING_DISTANCE = 11;
export const JUMP_LAUNCH_DISTANCE = 19;
export const JUMP_SPRING_HEIGHT = 3.3;
export const JUMP_LAUNCH_HEIGHT = 3.8;
export function jumpDistanceFor(variant: JumpVariant): number {
  return variant === 'launch' ? JUMP_LAUNCH_DISTANCE : JUMP_SPRING_DISTANCE;
}
export function jumpHeightFor(variant: JumpVariant): number {
  return variant === 'launch' ? JUMP_LAUNCH_HEIGHT : JUMP_SPRING_HEIGHT;
}
export function jumpDurationFor(variant: JumpVariant, speed: number): number {
  return jumpDistanceFor(variant) / Math.max(1, speed);
}
/** 每通关 1 个小关推进的新角色解锁进度（每 5 关解锁 1 个角色） */
export const UNLOCK_STAGES_PER_CHARACTER = 5;
export const BOSS_SCORE_PER_STAGE = 500;
export const SAVE_KEY = 'gameset:blade-rush:save';
/** 敌群沿赛道排成一长列：最少 / 最多数量、前后间距（米） */
export const ENEMY_COUNT_MIN = 6;
export const ENEMY_COUNT_MAX = 10;
export const ENEMY_COLUMN_SPACING = 1.15;

/** 普通段基准长度表（round 1..5）+ 小型 stage 抖动，确定性可复现，保证 232–280m */
const ROUND_LENGTH_BASES: readonly number[] = [244, 256, 268, 252, 276];

export function roundLengthFor(stage: number, round: number): number {
  const roundIndex = clamp(Math.floor(round), 1, ROUNDS_PER_STAGE) - 1;
  const stageShift = (Math.floor(Math.max(1, stage)) - 1) % 3 - 1;
  return clamp(ROUND_LENGTH_BASES[roundIndex] + stageShift * 4, 232, 280);
}

export type LaneIndex = 0 | 1 | 2;
export type GateTone = 'add' | 'mult' | 'gems';
/** 普通段跳台布局：paired = 跳台与陷阱道配对，solo = 跳台独立出现 */
export type JumpLayout = 'paired' | 'solo';

/**
 * 决定普通段跳台是否与陷阱配对：每关 4 个普通段恰好 2 次 solo + 2 次 paired，交替出现并随关卡奇偶翻转。
 * 第 1 关为 solo / paired / solo / paired，第 2 关为 paired / solo / paired / solo，以此类推。
 * 纯函数、无副作用；boss 段（round=6）不会使用返回值。
 */
export function jumpLayoutFor(stage: number, round: number): JumpLayout {
  return (Math.floor(stage) + Math.floor(round)) % 2 === 0 ? 'solo' : 'paired';
}

export type GateEffect =
  | { readonly kind: 'add'; readonly amount: number }
  | { readonly kind: 'mult'; readonly factor: 2 | 3 }
  | { readonly kind: 'gems'; readonly amount: number };

export interface GateOption {
  readonly effect: GateEffect;
  readonly tone: GateTone;
  readonly label: string;
}

export interface HazardSlot {
  /** enemy 时 level / count 有效；trap 时两者为 0 */
  readonly kind: 'enemy' | 'trap';
  readonly level: number;
  readonly count: number;
}

export type GateTuple = [GateOption, GateOption, GateOption];
export type HazardTuple = [HazardSlot | null, HazardSlot | null, HazardSlot | null];

export type TrackEvent =
  | { readonly id: number; readonly kind: 'gate'; readonly d: number; readonly gates: GateTuple; resolved: boolean }
  | { readonly id: number; readonly kind: 'hazard'; readonly d: number; readonly slots: HazardTuple; resolved: boolean }
  | { readonly id: number; readonly kind: 'gem'; readonly d: number; readonly lane: LaneIndex; readonly amount: number; resolved: boolean }
  | { readonly id: number; readonly kind: 'jump'; readonly d: number; readonly lane: LaneIndex; readonly gems: number; readonly variant: JumpVariant; resolved: boolean }
  | { readonly id: number; readonly kind: 'boss'; readonly d: number; readonly level: number; resolved: boolean };

export interface Segment {
  readonly stage: number;
  /** 1..5 为普通小关，6 为 Boss 段 */
  readonly round: number;
  readonly isBoss: boolean;
  readonly length: number;
  readonly events: TrackEvent[];
}

export interface RunState {
  stage: number;
  round: number;
  level: number;
  score: number;
  /** 当前剩余生命值（跨小关 / Boss / 下一关保留，仅每局开始或重开重置） */
  hp: number;
  progress: number;
  speed: number;
  segment: Segment;
}

/* ------------------------------------------------------------------ */
/* 数值与格式化                                                        */
/* ------------------------------------------------------------------ */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function clampLane(lane: number): LaneIndex {
  return lane <= 0 ? 0 : lane >= 2 ? 2 : 1;
}

/** 线性关卡难度倍率：第 1 关 1，第 2 关 1.3，第 20 关 6.7（Boss 240 → 1608） */
export function stageScaleFor(stage: number): number {
  return Math.min(1e12, 1 + Math.max(0, Math.floor(stage) - 1) * STAGE_SCALE_STEP);
}

export function speedForStage(stage: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED + Math.max(0, stage - 1) * SPEED_STEP);
}

export function formatScore(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('zh-CN');
}

function trimCompact(value: number): string {
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  return value.toFixed(2).replace(/\.?0+$/, '');
}

/** 把大数字压成 12.3K / 4.5M / 2.1B 这类短标签，用于门、敌人头顶和角色等级 */
export function formatCompact(value: number): string {
  const n = Math.max(0, Math.round(value));
  if (n < 10_000) return String(n);
  if (n < 1_000_000) return `${trimCompact(n / 1_000)}K`;
  if (n < 1_000_000_000) return `${trimCompact(n / 1_000_000)}M`;
  if (n < 1_000_000_000_000) return `${trimCompact(n / 1_000_000_000)}B`;
  return `${trimCompact(n / 1_000_000_000_000)}T`;
}

export function applyGateEffect(level: number, effect: GateEffect): number {
  if (effect.kind === 'add') return Math.min(MAX_LEVEL, Math.max(1, level + effect.amount));
  if (effect.kind === 'mult') return Math.min(MAX_LEVEL, Math.max(1, Math.round(level * effect.factor)));
  return level;
}

export function gateScore(effect: GateEffect): number {
  if (effect.kind === 'add') return 5;
  if (effect.kind === 'mult') return 10;
  return effect.amount * 2;
}

export function enemyScore(enemyLevel: number): number {
  return enemyLevel * 2 + 20;
}

/** 击杀等级收益：提高比例，强化连斩成长反馈 */
export function enemyLevelGain(enemyLevel: number): number {
  return Math.max(1, Math.round(enemyLevel * 0.25));
}

/** 连斩整列敌群所需的演出/锁输入时长（秒），与敌列长度和当前速度匹配 */
export function enemyChainDuration(count: number, speed: number): number {
  const n = clamp(Math.floor(count), 1, ENEMY_COUNT_MAX);
  return clamp(((n - 1) * ENEMY_COLUMN_SPACING) / Math.max(1, speed) + 0.12, 0.32, 0.85);
}

export function killEnemyLevel(playerLevel: number, enemyLevel: number): number {
  return Math.min(MAX_LEVEL, playerLevel + enemyLevelGain(enemyLevel));
}

/** 撞到等级高于自身的角魔时扣除的等级：至少 10 级，约为敌群等级的一半 */
export const ENEMY_HIT_MIN_LEVEL_LOSS = 10;
export const ENEMY_HIT_LEVEL_LOSS_RATIO = 0.5;
export function enemyHitLevelLoss(enemyLevel: number): number {
  return Math.max(ENEMY_HIT_MIN_LEVEL_LOSS, Math.round(enemyLevel * ENEMY_HIT_LEVEL_LOSS_RATIO));
}
/** 撞到尖刺/路障只掉等级：固定扣 10 级（等级不低于 1），不扣血不死亡 */
export const TRAP_HIT_LEVEL_LOSS = 10;

/** 局内最低等级：撞怪 / 陷阱扣级后等级永远不会低于 1（不会因扣级到 0 或以下触发死亡） */
export const MIN_RUN_LEVEL = 1;

/**
 * 统一扣级：对当前等级与扣级做有限整数保护，最低保持 MIN_RUN_LEVEL。
 * 只影响等级数值，不触碰 HP / 死亡 / Boss 失败路径。
 */
export function applyLevelLoss(currentLevel: number, loss: number): number {
  const safeLevel = Number.isFinite(currentLevel) ? Math.max(MIN_RUN_LEVEL, Math.floor(currentLevel)) : MIN_RUN_LEVEL;
  const safeLoss = Number.isFinite(loss) ? Math.max(0, Math.round(loss)) : 0;
  return Math.max(MIN_RUN_LEVEL, safeLevel - safeLoss);
}

export function bossScore(stage: number): number {
  return BOSS_SCORE_PER_STAGE * Math.max(1, Math.floor(stage));
}

/* ------------------------------------------------------------------ */
/* 确定性随机数                                                        */
/* ------------------------------------------------------------------ */

function hashSeed(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* 门与关卡生成                                                        */
/* ------------------------------------------------------------------ */

function gateAdd(amount: number): GateOption {
  const value = Math.max(1, Math.round(amount));
  return {
    effect: { kind: 'add', amount: value },
    tone: 'add',
    label: `+${formatCompact(value)}`,
  };
}

function gateMult(factor: 2 | 3): GateOption {
  return {
    effect: { kind: 'mult', factor },
    tone: 'mult',
    label: `×${factor}`,
  };
}

function gateGems(amount: number): GateOption {
  return {
    effect: { kind: 'gems', amount },
    tone: 'gems',
    label: `+${amount} 宝石`,
  };
}

/* -------------------- 原创母题库与前 20 关显式递进表 -------------------- */

type MotifKind =
  | 'gate-run'
  | 'gem-slalom'
  | 'serpentine-chain'
  | 'spike-carpet'
  | 'spike-stagger'
  | 'level-check'
  | 'level-wall'
  | 'jump-carpet';

interface MotifSpec {
  readonly kind: MotifKind;
  /** 行数 / 事件段数（gate 1–2、serpentine 3–5、carpet 5–8、stagger 2–4、check 1–3、jump 1–3） */
  readonly rows?: number;
  /** 引导宝石颗数（gem-slalom 为 4–8） */
  readonly trail?: number;
  /** 长蛇怪列：总计 18–20 只 */
  readonly long?: boolean;
  /** 蛇列 / 散刺 / 单道角魔的原创车道路径（0 左 / 1 中 / 2 右） */
  readonly path?: readonly number[];
  /** 刺毯被封车道（至少留 1 条空道） */
  readonly lanes?: readonly number[];
  /** 等级墙每道敌群数量（1–2） */
  readonly count?: number;
  /** 三路等级墙参数：弱道等级系数 / 强道等级系数 / 指定弱道位置（省略则由种子打乱） */
  readonly wall?: { readonly weak?: number; readonly strong?: number; readonly weakLane?: number };
}

export interface LevelEntry {
  readonly name: string;
  readonly motifs: readonly MotifSpec[];
}

/**
 * 20 个完整关卡（每关 5 个普通阶段 + Boss）的原创阶段配方表：
 * 第 N 关第 1 阶段使用 LEVEL_PROGRESSION[N-1]，第 k 阶段（roundIndex 0..4）使用
 * LEVEL_PROGRESSION[(N - 1 + k) % LEVEL_COUNT] 的滑动窗口（第 21 关起循环）。
 * 只借鉴抽象机制与难度曲线（长蛇怪列、长刺毯、三路角魔等级墙、斜向/弧线宝石、散刺、跳台/弹簧、成长门），
 * 母题顺序、车道路径、行数与数值全部为我方原创设计，配合 hashSeed(stage*97+13, round*131+7) + mulberry32
 * 确定性可复现；不复用原版任何坐标、障碍组合、关卡序列或数值表。
 */
export const LEVEL_PROGRESSION: readonly LevelEntry[] = [
  {
    name: '启程',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'serpentine-chain', rows: 4, path: [0, 0, 1, 1] },
      { kind: 'spike-stagger', rows: 3, path: [2, 0, 1] },
      { kind: 'gate-run' },
      { kind: 'level-check', rows: 1 },
    ],
  },
  {
    name: '长蛇',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [1, 2, 2, 1, 0] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'level-check', rows: 2, path: [0, 2] },
      { kind: 'spike-stagger', rows: 2, path: [1, 2] },
      { kind: 'gate-run' },
      { kind: 'gem-slalom', trail: 6 },
    ],
  },
  {
    name: '星刺',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'spike-carpet', rows: 5, lanes: [1] },
      { kind: 'serpentine-chain', rows: 3, path: [1, 1, 2] },
      { kind: 'level-check', rows: 1 },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '飞跃',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'spike-stagger', rows: 3, path: [0, 2, 1] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'serpentine-chain', rows: 4, path: [0, 0, 1, 2] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'level-check', rows: 2, path: [2, 0] },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '港区试炼',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 4, path: [2, 1, 1, 0] },
      { kind: 'level-check', rows: 2, path: [0, 1] },
      { kind: 'spike-carpet', rows: 6, lanes: [0] },
      { kind: 'level-wall' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '冰海初探',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'spike-carpet', rows: 5, lanes: [1] },
      { kind: 'serpentine-chain', rows: 4, path: [0, 1, 1, 2] },
      { kind: 'level-check', rows: 2, path: [2, 0] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '双毯',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 4, path: [1, 2, 2, 1] },
      { kind: 'spike-carpet', rows: 6, lanes: [0] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'level-wall' },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '刺影长廊',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'spike-stagger', rows: 4, path: [0, 1, 2, 0] },
      { kind: 'spike-carpet', rows: 7, lanes: [2] },
      { kind: 'level-check', rows: 2, path: [0, 1] },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [2, 1, 0, 0, 1] },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '等级试炼',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'level-check', rows: 2, path: [0, 2] },
      { kind: 'level-wall' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'spike-carpet', rows: 5, lanes: [1] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '冰海终场',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [1, 1, 2, 2, 0] },
      { kind: 'level-check', rows: 3, path: [0, 2, 1] },
      { kind: 'spike-carpet', rows: 7, lanes: [1] },
      { kind: 'level-wall' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '赤霞起步',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'spike-carpet', rows: 6, lanes: [0] },
      { kind: 'serpentine-chain', rows: 4, path: [0, 0, 1, 2] },
      { kind: 'level-check', rows: 2, path: [1, 2] },
      { kind: 'jump-carpet', rows: 1 },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '双跳毯',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'spike-stagger', rows: 3, path: [2, 0, 1] },
      { kind: 'serpentine-chain', rows: 5, path: [2, 2, 1, 0, 0] },
      { kind: 'level-wall' },
      { kind: 'spike-carpet', rows: 6, lanes: [2] },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '长链',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [0, 1, 1, 2, 2] },
      { kind: 'level-check', rows: 3, path: [2, 0, 1] },
      { kind: 'spike-carpet', rows: 7, lanes: [0] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '角魔阵',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'level-check', rows: 3, path: [0, 2, 1] },
      { kind: 'level-wall' },
      { kind: 'serpentine-chain', rows: 5, path: [1, 2, 2, 1, 0] },
      { kind: 'spike-carpet', rows: 6, lanes: [1] },
      { kind: 'spike-stagger', rows: 3, path: [0, 1, 2] },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '赤霞终场',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, path: [2, 1, 1, 0, 2] },
      { kind: 'spike-carpet', rows: 7, lanes: [2] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'level-wall' },
      { kind: 'level-check', rows: 2, path: [0, 1] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '碧晶起步',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, path: [0, 1, 2, 2, 1] },
      { kind: 'spike-carpet', rows: 6, lanes: [0] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'level-wall' },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '双壁',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'level-check', rows: 3, path: [1, 0, 2] },
      { kind: 'serpentine-chain', rows: 5, path: [1, 0, 0, 2, 2] },
      { kind: 'level-wall' },
      { kind: 'spike-carpet', rows: 7, lanes: [1] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '刺毯迷宫',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'spike-carpet', rows: 6, lanes: [0] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'spike-carpet', rows: 6, lanes: [2] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'serpentine-chain', rows: 5, path: [2, 2, 1, 0, 1] },
      { kind: 'level-wall' },
      { kind: 'gate-run' },
    ],
  },
  {
    name: '魔潮',
    motifs: [
      { kind: 'gate-run' },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [0, 0, 1, 2, 2] },
      { kind: 'level-check', rows: 3, path: [0, 1, 2] },
      { kind: 'level-wall' },
      { kind: 'spike-stagger', rows: 3, path: [1, 2, 0] },
      { kind: 'spike-carpet', rows: 7, lanes: [1] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
  {
    name: '终局试炼',
    motifs: [
      { kind: 'gate-run', rows: 2 },
      { kind: 'serpentine-chain', rows: 5, long: true, path: [1, 2, 2, 1, 0] },
      { kind: 'level-wall' },
      { kind: 'spike-carpet', rows: 7, lanes: [0] },
      { kind: 'jump-carpet', rows: 2 },
      { kind: 'spike-carpet', rows: 6, lanes: [2] },
      { kind: 'level-check', rows: 2, path: [0, 1] },
      { kind: 'gem-slalom', trail: 5 },
      { kind: 'gate-run', rows: 2 },
    ],
  },
];

/** 20 个关卡名（第 1 关启程 … 第 20 关终局试炼），供 HUD / 选关 UI 使用 */
export const LEVEL_NAMES: readonly string[] = LEVEL_PROGRESSION.map((item) => item.name);

function motifsFor(stage: number, roundIndex: number): readonly MotifSpec[] {
  const safeStage = Math.max(1, Math.floor(stage));
  const safeRound = clamp(Math.floor(roundIndex), 0, ROUNDS_PER_STAGE - 1);
  // 20 关滑动窗口：第 N 关首阶段对应关卡名，后续 4 个阶段顺延到下一关配方；第 21 关起循环
  const levelIndex = ((((safeStage - 1) + safeRound) % LEVEL_COUNT) + LEVEL_COUNT) % LEVEL_COUNT;
  return LEVEL_PROGRESSION[levelIndex]?.motifs ?? LEVEL_PROGRESSION[0].motifs;
}

function shuffledOptions(options: GateOption[], rng: () => number): GateTuple {
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = options[i];
    options[i] = options[j];
    options[j] = tmp;
  }
  return [options[0], options[1], options[2]];
}

/**
 * 等级门三选一：多数门排为两档不同加值 + 宝石，约 6% 门排含倍率（主要 ×2，极少数 ×3，×3 仍占其中 10%）；
 * 车道顺序每排确定性打乱，控制 20 关等级曲线不指数爆炸
 */
function makeGateRow(
  stage: number,
  roundIndex: number,
  rowIndex: number,
  rng: () => number,
): GateTuple {
  const base = BASE_GATE_ADD[roundIndex] * stageScaleFor(stage);
  const coefs: readonly number[] = [0.8, 1.5, 2.4];
  const coefIndex = (rowIndex + Math.floor(rng() * coefs.length)) % coefs.length;
  const coef = coefs[coefIndex];
  const add = gateAdd(Math.max(1, Math.round(base * coef)));
  const gemAmount = clamp(5 + Math.floor(rng() * 6) + Math.min(4, Math.floor(stage / 2)), 5, 14);
  // 约 6% 门排出现倍率（主要 ×2，极少数 ×3，×3 仍占其中 10%），其余门排为两档不同加值 + 宝石，避免等级指数爆炸
  if (rng() < 0.06) {
    const triple = rng() < 0.1;
    return shuffledOptions([add, gateMult(triple ? 3 : 2), gateGems(gemAmount)], rng);
  }
  const coef2 = coefs[(coefIndex + 1 + Math.floor(rng() * (coefs.length - 1))) % coefs.length];
  const add2 = gateAdd(Math.max(1, Math.round(base * coef2)));
  return shuffledOptions([add, add2, gateGems(gemAmount)], rng);
}

/** Boss 前三排门：全部为两档加值 + 宝石（不含倍率），避免最后连乘导致等级指数爆炸 */
function bossGateRows(stage: number, rng: () => number): GateTuple[] {
  const base = BASE_GATE_ADD[BASE_GATE_ADD.length - 1] * stageScaleFor(stage);
  return [
    shuffledOptions([gateAdd(base * 0.8), gateAdd(base * 1.5), gateGems(6)], rng),
    shuffledOptions([gateAdd(base * 1.5), gateAdd(base * 2.4), gateGems(10)], rng),
    shuffledOptions([gateAdd(base * 2.4), gateAdd(base * 1.5), gateGems(12)], rng),
  ];
}

function enemySlot(level: number, count: number): HazardSlot {
  return {
    kind: 'enemy',
    level: Math.max(1, Math.round(level)),
    count: clamp(Math.round(count), 1, ENEMY_COUNT_MAX),
  };
}

function trapSlot(): HazardSlot {
  return { kind: 'trap', level: 0, count: 0 };
}

function emptyHazard(): HazardTuple {
  return [null, null, null];
}

function enemyLevelFor(baseEnemy: number, rng: () => number, boost = 1): number {
  return Math.max(1, Math.round(baseEnemy * boost * (0.8 + rng() * 0.4)));
}

function enemyCountFor(rng: () => number): number {
  return ENEMY_COUNT_MIN + Math.floor(rng() * (ENEMY_COUNT_MAX - ENEMY_COUNT_MIN + 1));
}

/** 第 21 关起逐级提高的敌人等级倍率（密度由段长/母题轮换与宝石引导提供） */
function enemyBoostFor(stage: number): number {
  return stage >= 5 ? 1 + Math.min(0.25, (stage - 5) * 0.05) : 1;
}

function gemAmountFor(stage: number, roundIndex: number, rng: () => number): number {
  return clamp(
    3 + Math.floor(rng() * 3) + (stage >= 2 ? 1 : 0) + Math.floor((stage + roundIndex) / 4),
    3,
    7,
  );
}

/** 母题生成中间态：rel 为该事件相对母题起点的距离，落位时再统一加绝对 d */
type PlannedEvent =
  | { readonly rel: number; readonly kind: 'gate'; readonly gates: GateTuple }
  | { readonly rel: number; readonly kind: 'hazard'; readonly slots: HazardTuple }
  | { readonly rel: number; readonly kind: 'gem'; readonly lane: LaneIndex; readonly amount: number }
  | { readonly rel: number; readonly kind: 'jump'; readonly lane: LaneIndex; readonly gems: number; readonly variant: JumpVariant };

interface PlanContext {
  readonly stage: number;
  readonly roundIndex: number;
  readonly scale: number;
  readonly baseEnemy: number;
  readonly flip: boolean;
  readonly rng: () => number;
}

function rndInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function laneOf(lane: number, flip: boolean): LaneIndex {
  return clampLane(flip ? 2 - lane : lane);
}

function shiftLane(lane: number, dir: number): { readonly lane: number; readonly dir: number } {
  if (lane + dir < 0 || lane + dir > 2) return { lane: lane - dir, dir: -dir };
  return { lane: lane + dir, dir };
}

function planGateRun(spec: MotifSpec, ctx: PlanContext, rowSeed: number): PlannedEvent[] {
  const rows = spec.rows ?? 1;
  const plan: PlannedEvent[] = [];
  for (let r = 0; r < rows; r += 1) {
    plan.push({ rel: r * 14, kind: 'gate', gates: makeGateRow(ctx.stage, ctx.roundIndex, rowSeed + r, ctx.rng) });
  }
  return plan;
}

function planGemSlalom(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const count = clamp((spec.trail ?? 5) + (ctx.stage >= 5 ? 1 : 0), 4, 8);
  const step = 1.9 + ctx.rng() * 0.4; // 1.9–2.3m，斜线/之字换道
  let lane = rndInt(ctx.rng, 0, 2);
  let dir = ctx.rng() < 0.5 ? 1 : -1;
  const plan: PlannedEvent[] = [];
  for (let k = 0; k < count; k += 1) {
    if (k > 0 && (k % 2 === 0 || ctx.rng() < 0.4)) {
      const next = shiftLane(lane, dir);
      lane = next.lane;
      dir = next.dir;
    }
    plan.push({
      rel: Math.round(k * step * 10) / 10,
      kind: 'gem',
      lane: laneOf(lane, ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/** 蛇形长怪列：3–5 个单道敌群事件沿原创车道路径换道，队首 ×1.45–1.60 高等级角魔，总计 12–20 只 */
function planSerpentine(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const eventCount = clamp(spec.rows ?? (spec.long ? 5 : 4), 3, 5);
  const step = 4.4 + ctx.rng() * 1.6; // 4.4–6.0m
  let lane = spec.path?.[0] !== undefined ? clampLane(spec.path[0]) : rndInt(ctx.rng, 0, 2);
  let dir = ctx.rng() < 0.5 ? 1 : -1;
  const lanes: number[] = [];
  for (let i = 0; i < eventCount; i += 1) {
    lanes.push(lane);
    if (i + 1 < eventCount) {
      const planned = spec.path?.[i + 1];
      if (planned !== undefined) lane = clampLane(planned);
      else if (ctx.rng() >= 0.25) {
        const next = shiftLane(lane, dir);
        lane = next.lane;
        dir = next.dir;
      }
    }
  }
  const totalEnemies = spec.long || ctx.stage >= 5 ? rndInt(ctx.rng, 18, 20) : rndInt(ctx.rng, 12, 16);
  const leaderCount = eventCount <= 3 ? 2 : 1;
  const remainingEvents = eventCount - 1;
  const baseCount = Math.floor((totalEnemies - leaderCount) / remainingEvents);
  let remainder = totalEnemies - leaderCount - baseCount * remainingEvents;
  const counts: number[] = [leaderCount];
  for (let i = 0; i < remainingEvents; i += 1) {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    counts.push(clamp(baseCount + extra, 1, ENEMY_COUNT_MAX));
  }
  const leaderLevel = Math.round(ctx.baseEnemy * (1.45 + ctx.rng() * 0.15));
  const boost = enemyBoostFor(ctx.stage);
  const plan: PlannedEvent[] = [];
  for (let i = 0; i < eventCount; i += 1) {
    const slots = emptyHazard();
    slots[laneOf(lanes[i], ctx.flip)] = enemySlot(
      i === 0 ? Math.round(leaderLevel * boost) : enemyLevelFor(ctx.baseEnemy, ctx.rng, boost),
      counts[i],
    );
    plan.push({ rel: Math.round(i * step * 10) / 10, kind: 'hazard', slots });
  }
  const guideLane = [0, 1, 2].find((l) => l !== lanes[0] && l !== lanes[1]) ?? 0;
  const guideCount = spec.long ? 2 : 3;
  for (let k = 0; k < guideCount; k += 1) {
    plan.push({
      rel: Math.round((1 + k * 2.2) * 10) / 10,
      kind: 'gem',
      lane: laneOf(guideLane, ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/** 长刺毯：5–8 排相同 1–2 道紧刺（至少留 1 空道），安全道配 4–6 颗斜线引导宝石 */
function planSpikeCarpet(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const rows = clamp(spec.rows ?? 6, 5, 8);
  const step = 1.85 + ctx.rng() * 0.25; // 1.85–2.10m
  let trapLanes: number[];
  if (spec.lanes && spec.lanes.length > 0) {
    const unique = spec.lanes.map((l) => clampLane(l)).filter((l, i, arr) => arr.indexOf(l) === i);
    trapLanes = unique.slice(0, 2);
  } else {
    const safeLane = rndInt(ctx.rng, 0, 2);
    const trapCount = ctx.rng() < 0.5 ? 1 : 2;
    trapLanes = [0, 1, 2].filter((l) => l !== safeLane).slice(0, trapCount);
  }
  const freeLanes = [0, 1, 2].filter((l) => !trapLanes.includes(l));
  const plan: PlannedEvent[] = [];
  for (let r = 0; r < rows; r += 1) {
    const slots = emptyHazard();
    for (const tl of trapLanes) slots[laneOf(tl, ctx.flip)] = trapSlot();
    plan.push({ rel: Math.round(r * step * 10) / 10, kind: 'hazard', slots });
  }
  const gemCount = clamp(
    Math.min(rows - 1, Math.floor(((rows - 1) * step - 0.4) / 2.05) + 1, 6),
    4,
    6,
  );
  for (let k = 0; k < gemCount; k += 1) {
    plan.push({
      rel: Math.round((0.4 + k * 2.05) * 10) / 10,
      kind: 'gem',
      lane: laneOf(freeLanes[k % freeLanes.length], ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/** 散刺回廊：2–4 排单道陷阱，间距 8.5–11m、错落换道，始终留 2 空道 */
function planSpikeStagger(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const rows = clamp(spec.rows ?? 2, 2, 4);
  const step = 8.5 + ctx.rng() * 2.5;
  let lane = spec.path?.[0] !== undefined ? clampLane(spec.path[0]) : rndInt(ctx.rng, 0, 2);
  const lanes: number[] = [];
  const plan: PlannedEvent[] = [];
  for (let r = 0; r < rows; r += 1) {
    lanes.push(lane);
    const slots = emptyHazard();
    slots[laneOf(lane, ctx.flip)] = trapSlot();
    plan.push({ rel: Math.round(r * step * 10) / 10, kind: 'hazard', slots });
    const planned = spec.path?.[r + 1];
    lane = planned !== undefined ? clampLane(planned) : (lane + 1 + Math.floor(ctx.rng() * 2)) % 3;
  }
  const guideLane = (lanes[0] + 1) % 3;
  for (let k = 0; k < 3; k += 1) {
    plan.push({
      rel: Math.round((0.8 + k * 2.2) * 10) / 10,
      kind: 'gem',
      lane: laneOf(guideLane, ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/** 等级墙：1–3 只巨型角魔错落单道阻挡，必 ≥ ELITE_ENEMY_LEVEL 且留 ≥2 空道 */
function planLevelCheck(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const count = clamp(spec.rows ?? 1, 1, 3);
  const step = 9.5 + ctx.rng() * 2.5;
  let lane = spec.path?.[0] !== undefined ? clampLane(spec.path[0]) : rndInt(ctx.rng, 0, 2);
  const lanes: number[] = [];
  const plan: PlannedEvent[] = [];
  const boost = enemyBoostFor(ctx.stage);
  for (let r = 0; r < count; r += 1) {
    lanes.push(lane);
    const level = Math.max(
      ELITE_ENEMY_LEVEL,
      Math.round(ELITE_ENEMY_LEVEL * ctx.scale * (1.15 + ctx.rng() * 0.45)),
      Math.round(ctx.baseEnemy * boost * (1.15 + ctx.rng() * 0.65)),
    );
    const slots = emptyHazard();
    slots[laneOf(lane, ctx.flip)] = enemySlot(level, 1 + Math.floor(ctx.rng() * 2));
    plan.push({ rel: Math.round(r * step * 10) / 10, kind: 'hazard', slots });
    const planned = spec.path?.[r + 1];
    lane = planned !== undefined ? clampLane(planned) : (lane + 1 + Math.floor(ctx.rng() * 2)) % 3;
  }
  const used = new Set(lanes);
  const guideLane = [0, 1, 2].find((l) => !used.has(l)) ?? (lanes[0] + 1) % 3;
  const guideCount = count >= 3 ? 2 : 3;
  for (let k = 0; k < guideCount; k += 1) {
    plan.push({
      rel: Math.round((1.0 + k * 2.3) * 10) / 10,
      kind: 'gem',
      lane: laneOf(guideLane, ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/** 三路等级墙：三条 lane 全为角魔（每道 1–2 只），弱道 ≈ baseEnemy×0.9–1.15、强道 ≈ ×1.7–2.3，弱道位置由种子打乱 */
function planLevelWall(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(ctx.rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  const weakLane = spec.wall?.weakLane !== undefined && spec.wall.weakLane >= 0 && spec.wall.weakLane <= 2
    ? spec.wall.weakLane
    : order[0];
  const weakFactor = clamp(spec.wall?.weak ?? 0.9 + ctx.rng() * 0.25, 0.9, 1.15);
  const strongFactor = clamp(spec.wall?.strong ?? 1.7 + ctx.rng() * 0.6, 1.7, 2.3);
  const weak = Math.max(1, Math.round(ctx.baseEnemy * weakFactor));
  const strong = Math.max(
    weak + 1,
    Math.ceil(weak * 1.4),
    Math.round(ctx.baseEnemy * strongFactor * enemyBoostFor(ctx.stage)),
  );
  const count = clamp(spec.count ?? rndInt(ctx.rng, 1, 2), 1, 2);
  const slots = emptyHazard();
  for (let lane = 0; lane < 3; lane += 1) {
    slots[laneOf(lane, ctx.flip)] = enemySlot(lane === weakLane ? weak : strong, count);
  }
  const trail = clamp(spec.trail ?? 2, 2, 3);
  // 引导宝石放在墙前弱道，提前提示玩家该斩哪一路
  const wallRel = Math.round(trail * 2.2 * 10) / 10;
  const plan: PlannedEvent[] = [{ rel: wallRel, kind: 'hazard', slots }];
  for (let k = 0; k < trail; k += 1) {
    plan.push({
      rel: Math.round(k * 2.2 * 10) / 10,
      kind: 'gem',
      lane: laneOf(weakLane, ctx.flip),
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  return plan;
}

/**
 * 刺毯飞跃：跳台前 3 颗引导宝石，跳台后 5–9.5m 放陷阱排（全部落在对应变体的飞行窗口内）。
 * 偶数轮为弹簧跳台（11m 窗口，1–2 排），奇数轮为蓝箭头弹射板（19m 窗口，2–3 排）。
 */
function planJumpCarpet(spec: MotifSpec, ctx: PlanContext): PlannedEvent[] {
  const variant: JumpVariant = ctx.roundIndex % 2 === 0 ? 'spring' : 'launch';
  const jumpRel = 8;
  const jumpLane = laneOf(rndInt(ctx.rng, 0, 2), ctx.flip);
  const trapRows =
    variant === 'spring'
      ? clamp(spec.rows ?? rndInt(ctx.rng, 1, 2), 1, 2)
      : clamp(spec.rows ?? rndInt(ctx.rng, 2, 3), 2, 3);
  const trapStep = 1.9 + ctx.rng() * 0.3;
  const plan: PlannedEvent[] = [];
  for (let k = 0; k < 3; k += 1) {
    plan.push({
      rel: 1 + k * 2.2,
      kind: 'gem',
      lane: jumpLane,
      amount: gemAmountFor(ctx.stage, ctx.roundIndex, ctx.rng),
    });
  }
  plan.push({ rel: jumpRel, kind: 'jump', lane: jumpLane, gems: JUMP_GEM_REWARD, variant });
  for (let r = 0; r < trapRows; r += 1) {
    plan.push({
      rel: Math.round((jumpRel + 5 + r * trapStep) * 10) / 10,
      kind: 'hazard',
      slots: [trapSlot(), trapSlot(), trapSlot()],
    });
  }
  return plan;
}

/**
 * 三路等级墙的弱道等级按「到达墙前的贪心可达等级 ×0.9」封顶：
 * 与 validateStage 使用同一套门 / 击杀累计规则，保证弱道永远可斩、强道仍保持威慑。
 */
function tuneLevelWalls(events: TrackEvent[], startLevel: number): void {
  let level = startLevel;
  for (const event of events) {
    if (event.kind === 'gate') {
      let best = level;
      for (const gate of event.gates) best = Math.max(best, applyGateEffect(level, gate.effect));
      level = best;
      continue;
    }
    if (event.kind !== 'hazard') continue;
    if (isLevelWall(event.slots)) {
      let weakLane = 0;
      let weakLevel = Infinity;
      for (let lane = 0; lane < 3; lane += 1) {
        const slot = event.slots[lane];
        if (slot && slot.kind === 'enemy' && slot.level < weakLevel) {
          weakLevel = slot.level;
          weakLane = lane;
        }
      }
      const weak = event.slots[weakLane];
      if (weak && weak.kind === 'enemy') {
        const capped = Math.min(weak.level, Math.max(1, Math.floor(level * 0.9)));
        if (capped !== weak.level) event.slots[weakLane] = enemySlot(capped, weak.count);
      }
    }
    for (const slot of event.slots) {
      if (slot && slot.kind === 'enemy' && level >= slot.level) {
        level = Math.max(level, killEnemyLevel(level, slot.level));
      }
    }
  }
}

function normalSegment(stage: number, round: number): Segment {
  const roundIndex = round - 1;
  const rng = mulberry32(hashSeed(stage * 97 + 13, round * 131 + 7));
  const scale = stageScaleFor(stage);
  const baseEnemy = BASE_ENEMY_LEVELS[roundIndex] * scale;
  const length = roundLengthFor(stage, round);
  const flip = (Math.floor(stage) - 1) % 2 === 1;
  const motifs = motifsFor(stage, roundIndex);

  const plans: PlannedEvent[][] = [];
  const widths: number[] = [];
  for (let m = 0; m < motifs.length; m += 1) {
    const spec = motifs[m];
    const ctx: PlanContext = { stage, roundIndex, scale, baseEnemy, flip, rng };
    let plan: PlannedEvent[];
    switch (spec.kind) {
      case 'gate-run': plan = planGateRun(spec, ctx, m); break;
      case 'gem-slalom': plan = planGemSlalom(spec, ctx); break;
      case 'serpentine-chain': plan = planSerpentine(spec, ctx); break;
      case 'spike-carpet': plan = planSpikeCarpet(spec, ctx); break;
      case 'spike-stagger': plan = planSpikeStagger(spec, ctx); break;
      case 'level-check': plan = planLevelCheck(spec, ctx); break;
      case 'level-wall': plan = planLevelWall(spec, ctx); break;
      case 'jump-carpet': plan = planJumpCarpet(spec, ctx); break;
    }
    plan.sort((a, b) => a.rel - b.rel);
    plans.push(plan);
    widths.push(plan.reduce((max, ev) => Math.max(max, ev.rel), 0));
  }

  // 组间间距确定性分配：总预算 = endD - startD，每组至少 9m（校验下限 8m）
  const startD = 12;
  const endD = length - 30;
  const gapCount = Math.max(1, motifs.length - 1);
  const minGap = 9;
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);
  const gapBudget = Math.max(minGap * gapCount, endD - startD - totalWidth);
  const extra = gapBudget - minGap * gapCount;
  const weights = Array.from({ length: gapCount }, () => 1 + rng() * 0.5);
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const gaps = weights.map((w) => minGap + (extra * w) / weightSum);

  const events: TrackEvent[] = [];
  let id = 0;
  let cursor = startD;
  let lastD = 0;
  const push = (rel: number, build: (d: number) => TrackEvent): void => {
    let d = Math.round((cursor + rel) * 10) / 10;
    if (d <= lastD) d = Math.round((lastD + 0.2) * 10) / 10;
    events.push(build(d));
    lastD = d;
  };
  for (let m = 0; m < plans.length; m += 1) {
    const motifStart = cursor;
    for (const item of plans[m]) {
      switch (item.kind) {
        case 'gate':
          push(item.rel, (d) => ({ id: ++id, kind: 'gate', d, gates: item.gates, resolved: false }));
          break;
        case 'hazard':
          push(item.rel, (d) => ({ id: ++id, kind: 'hazard', d, slots: item.slots, resolved: false }));
          break;
        case 'gem':
          push(item.rel, (d) => ({ id: ++id, kind: 'gem', d, lane: item.lane, amount: item.amount, resolved: false }));
          break;
        case 'jump':
          push(item.rel, (d) => ({ id: ++id, kind: 'jump', d, lane: item.lane, gems: item.gems, variant: item.variant, resolved: false }));
          break;
      }
    }
    cursor = motifStart + widths[m] + (m < gaps.length ? gaps[m] : 0);
    if (cursor <= lastD + 0.1) cursor = Math.round((lastD + minGap) * 10) / 10;
  }
  tuneLevelWalls(events, stageStartLevel(stage));
  // push 已按严格递增的 d 追加，events 天然有序、id 与顺序一致
  return { stage, round, isBoss: false, length, events };
}

function bossSegment(stage: number): Segment {
  const rng = mulberry32(hashSeed(stage * 97 + 13, BOSS_SEGMENT_ROUND * 131 + 7));
  const gates = bossGateRows(stage, rng);
  const bossLevel = Math.max(1, Math.round(BOSS_BASE_LEVEL * stageScaleFor(stage)));
  const evenStage = Math.floor(stage) % 2 === 0;
  const gateDs = [6, 18, 30];
  const safeLane = (Math.floor(rng() * 3) % 3) as LaneIndex;
  const slots = emptyHazard();
  if (evenStage) {
    slots[(safeLane + 1) % 3] = trapSlot();
    slots[(safeLane + 2) % 3] = trapSlot();
  } else {
    slots[(safeLane + 1) % 3] = enemySlot(
      Math.max(1, Math.round(BASE_ENEMY_LEVELS[BASE_ENEMY_LEVELS.length - 1] * stageScaleFor(stage) * 0.9)),
      enemyCountFor(rng),
    );
  }
  const events: TrackEvent[] = [
    { id: 1, kind: 'gate', d: gateDs[0], gates: gates[0], resolved: false },
    { id: 2, kind: 'gate', d: gateDs[1], gates: gates[1], resolved: false },
    { id: 3, kind: 'gate', d: gateDs[2], gates: gates[2], resolved: false },
    { id: 4, kind: 'gem', d: 33, lane: safeLane, amount: 4, resolved: false },
    { id: 5, kind: 'gem', d: 35.8, lane: safeLane, amount: 4, resolved: false },
    { id: 6, kind: 'gem', d: 38.6, lane: safeLane, amount: 4, resolved: false },
    { id: 7, kind: 'hazard', d: 42, slots, resolved: false },
    { id: 8, kind: 'boss', d: BOSS_TRIGGER_D, level: bossLevel, resolved: false },
  ];
  return { stage, round: BOSS_SEGMENT_ROUND, isBoss: true, length: BOSS_LENGTH, events };
}

/** 生成某一关的某一段（round 1..5 普通小关，6 为 Boss 段） */
export function generateSegment(stage: number, round: number): Segment {
  const safeStage = Math.max(1, Math.floor(stage));
  if (round >= BOSS_SEGMENT_ROUND) return bossSegment(safeStage);
  return normalSegment(safeStage, clamp(Math.floor(round), 1, ROUNDS_PER_STAGE));
}

/** 每关开始重置为 Lv1（对齐原版每关重置等级；起始等级升级偏移另加） */
export function stageStartLevel(_stage: number): number {
  return 1;
}

/** 起始等级升级的偏移：startLevel 1 级时不额外加级 */
export function startLevelOffsetFrom(startLevel: number): number {
  return Math.max(0, Math.floor(startLevel) - 1);
}

/** 从指定关卡（1..LEVEL_COUNT）开始新一局：第 1 阶段、0 分、满血，等级 = stageStartLevel(stage) + 起始等级偏移 */
export function createRunAtLevel(stage: number, startLevelOffset = 0): RunState {
  const safeStage = clamp(Math.floor(stage), 1, LEVEL_COUNT);
  const offset = Math.max(0, Math.floor(startLevelOffset));
  return {
    stage: safeStage,
    round: 1,
    level: stageStartLevel(safeStage) + offset,
    score: 0,
    hp: MAX_HP,
    progress: 0,
    speed: speedForStage(safeStage),
    segment: generateSegment(safeStage, 1),
  };
}

/** 从第 1 关开始新一局（保留导出/签名/行为兼容） */
export function createRun(startLevelOffset = 0): RunState {
  return createRunAtLevel(1, startLevelOffset);
}

/** 扣除生命值并返回是否死亡（hp 归零） */
export function damageRun(run: RunState, amount = 1): boolean {
  const damage = Math.max(0, Math.floor(amount));
  run.hp = Math.max(0, run.hp - damage);
  return run.hp <= 0;
}

/**
 * 连续推进当前关的下一段（普通小关 1→2→…→5→Boss）。
 * 连续关卡：等级、得分、宝石、生命值跨段继承，仅在新大关开始（enterNextStage）重置等级。
 */
export function advanceSegment(run: RunState): Segment {
  run.progress = 0;
  if (run.round < ROUNDS_PER_STAGE) {
    run.round += 1;
  } else {
    run.round = BOSS_SEGMENT_ROUND;
  }
  run.speed = speedForStage(run.stage);
  run.segment = generateSegment(run.stage, run.round);
  return run.segment;
}

/**
 * 旧版逐段重置行为（保留导出兼容，不再用于连续关卡流程）：
 * 进入当前关的下一段（普通小关 1→2→…→5→Boss），
 * 每小关开始时等级重置为 stageStartLevel(run.stage) + 起始等级升级偏移。
 */
export function enterNextSegment(run: RunState, startLevelOffset = 0): Segment {
  const offset = Math.max(0, Math.floor(startLevelOffset));
  run.progress = 0;
  if (run.round < ROUNDS_PER_STAGE) {
    run.round += 1;
  } else {
    run.round = BOSS_SEGMENT_ROUND;
  }
  run.level = stageStartLevel(run.stage) + offset;
  run.speed = speedForStage(run.stage);
  run.segment = generateSegment(run.stage, run.round);
  return run.segment;
}

/** Boss 击败后进入下一关：等级重置为 stageStartLevel(新 stage) + 偏移，得分、宝石、生命值全部保留 */
export function enterNextStage(run: RunState, startLevelOffset = 0): Segment {
  const offset = Math.max(0, Math.floor(startLevelOffset));
  run.stage += 1;
  run.round = 1;
  run.level = stageStartLevel(run.stage) + offset;
  run.progress = 0;
  run.speed = speedForStage(run.stage);
  run.segment = generateSegment(run.stage, 1);
  return run.segment;
}

/* ------------------------------------------------------------------ */
/* 离线公平性校验                                                      */
/* ------------------------------------------------------------------ */

export interface StageValidation {
  readonly ok: boolean;
  readonly issues: readonly string[];
  readonly bossLevel: number;
  readonly maxLevelAtBoss: number;
}

function isTrapOnlyHazard(slots: HazardTuple): boolean {
  return slots.every((slot) => slot === null || slot.kind === 'trap');
}

/** 三路等级墙：三条 lane 全为 enemy（无空道、无陷阱），要求存在可斩弱道 */
function isLevelWall(slots: HazardTuple): boolean {
  return slots.every((slot) => slot !== null && slot.kind === 'enemy');
}

interface HazardShape {
  readonly enemyLanes: readonly number[];
  readonly trapLanes: readonly number[];
  readonly enemyOnlySingle: boolean;
  readonly trapOnly: boolean;
  readonly fullTrap: boolean;
  readonly emptyLanes: number;
}

function shapeOf(slots: HazardTuple): HazardShape {
  const enemyLanes: number[] = [];
  const trapLanes: number[] = [];
  for (let lane = 0; lane < 3; lane += 1) {
    const slot = slots[lane];
    if (!slot) continue;
    if (slot.kind === 'enemy') enemyLanes.push(lane);
    else trapLanes.push(lane);
  }
  return {
    enemyLanes,
    trapLanes,
    enemyOnlySingle: enemyLanes.length === 1 && trapLanes.length === 0,
    trapOnly: enemyLanes.length === 0 && trapLanes.length > 0,
    fullTrap: enemyLanes.length === 0 && trapLanes.length === 3,
    emptyLanes: 3 - enemyLanes.length - trapLanes.length,
  };
}

type Relation = 'chain' | 'carpet' | 'jump-cover' | 'jump-trap-row' | 'stagger' | 'separate' | 'invalid';
type StructuralEvent = Exclude<TrackEvent, { kind: 'gem' }>;

/** 相邻结构事件（gate / hazard / jump）的合法关系与最小间距 */
function relationBetween(a: StructuralEvent, b: StructuralEvent): Relation {
  const gap = b.d - a.d;
  if (a.kind === 'jump' && b.kind === 'jump') return gap >= 22 ? 'separate' : 'invalid';
  if (a.kind === 'jump' && b.kind === 'hazard') {
    if (gap >= 4 && gap <= 12 && isTrapOnlyHazard(b.slots)) return 'jump-cover';
    return gap >= 8 ? 'separate' : 'invalid';
  }
  if (a.kind === 'hazard' && b.kind === 'hazard') {
    const sa = shapeOf(a.slots);
    const sb = shapeOf(b.slots);
    // 三路等级墙按独立母题组处理，与其它 hazard 组保持 ≥8m
    if (isLevelWall(a.slots) || isLevelWall(b.slots)) return gap >= 8 ? 'separate' : 'invalid';
    if (sa.trapOnly && sb.trapOnly) {
      if (!sa.fullTrap && !sb.fullTrap && gap >= 1.6 && gap <= 4.2) return 'carpet';
      if (sa.fullTrap && sb.fullTrap && gap >= 1.6 && gap <= 4.2) return 'jump-trap-row';
      if (sa.trapLanes.length === 1 && sb.trapLanes.length === 1 && gap >= 7.5 && gap <= 12.5) return 'stagger';
    }
    if (sa.enemyOnlySingle && sb.enemyOnlySingle && gap >= 4.0 && gap <= 6.8) return 'chain';
    return gap >= 8 ? 'separate' : 'invalid';
  }
  return gap >= 8 ? 'separate' : 'invalid';
}

function eventSignature(ev: TrackEvent): string {
  if (ev.kind === 'hazard') {
    return `hazard:${ev.slots.map((slot) => (slot === null ? '-' : slot.kind === 'enemy' ? 'E' : 'T')).join('')}`;
  }
  return ev.kind;
}

/** 段签名包含事件距离与形状，用于判定同关相邻段 / 不同大关不重复 */
function segmentSignature(segment: Segment): string {
  return segment.events.map((ev) => `${ev.d.toFixed(1)}:${eventSignature(ev)}`).join('|');
}

function validLane(lane: number): boolean {
  return lane === 0 || lane === 1 || lane === 2;
}

/**
 * 校验一关是否公平、可通关（跨 6 段连续累计等级）与节奏密度：
 * - 普通段事件 ∈ [12, length - 30]（长度 232–280m），boss 段事件 ≤ BOSS_TRIGGER_D；
 * - 严格按 d 排序无重复；蛇列相邻单道敌群 4.0–6.8m，刺毯连续 trap-only 行 1.6–4.2m，
 *   散刺 7.5–12.5m，跳台覆盖 4–(变体飞行距离-3)m，其余结构事件间隔 ≥8m；gem 间 ≥1.6m，跳台间 ≥22m；
 * - 门三选一含成长、enemy count 1..ENEMY_COUNT_MAX、gem/jump 车道与数值合法；
 * - 每普通段 2–4 排门、8–24 个 hazard、0–2 个跳台、≥3 个 hazard 母题组、
 *   ≥1 条 ≥4 颗 gem 引导线、≥4 种事件签名；相邻段签名不同、不同大关不完全相同；
 * - 每行 hazard 至少一条安全路径（空道 / 可斩敌群 / 3 道全 trap 由跳台飞行窗口内覆盖），
 *   level-check 必 ≥ ELITE_ENEMY_LEVEL 且留 ≥2 空道；level-wall 三条 lane 全 enemy，
 *   弱道 ≤ 可达等级 ×0.9 且前方 ≥9m 有成长门、强道 ≥ 弱道 ×1.4、每道 1–2 只；Boss 等级可达。
 * - 每个普通段 3–8 个 hazard 母题组（含 level-wall 独立组）。
 */
export function validateStage(stage: number): StageValidation {
  const issues: string[] = [];
  const segments: Segment[] = [];
  for (let round = 1; round <= BOSS_SEGMENT_ROUND; round += 1) segments.push(generateSegment(stage, round));

  let bossLevel = 0;
  let maxLevelAtBoss = 0;
  // 连续关卡：等级在新大关开始重置一次，之后各段继承累计
  let level = stageStartLevel(stage);
  const normalSignatures: string[] = [];

  for (const segment of segments) {
    const tag = `第 ${stage} 关第 ${segment.round} 段`;
    const limitD = segment.isBoss ? BOSS_TRIGGER_D : segment.length - 30;
    if (segment.isBoss ? segment.length !== BOSS_LENGTH : segment.length < 232 || segment.length > 280) {
      issues.push(`${tag}：段长越界（${segment.length}）`);
    }
    const sorted = [...segment.events].sort((a, b) => a.d - b.d);
    const structural = sorted.filter((ev): ev is StructuralEvent => ev.kind !== 'gem');
    if (sorted.length !== segment.events.length) issues.push(`${tag}：事件存在重复距离`);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].d <= sorted[i - 1].d) issues.push(`${tag}：事件未按距离严格递增`);
    }
    if (!segment.isBoss) normalSignatures.push(segmentSignature(segment));

    let previousD = 0;
    let previousGemD = -Infinity;
    let trail = 0;
    let longestTrail = 0;
    let gateRows = 0;
    let hazardRows = 0;

    for (const event of sorted) {
      if (event.d < (segment.isBoss ? 0 : 12) || event.d > limitD) {
        issues.push(`${tag}：事件 ${event.id} 超出合法范围（d=${event.d}）`);
      }
      if (event.d <= previousD) issues.push(`${tag}：事件 ${event.id} 与前一事件距离重复`);
      previousD = event.d;

      if (event.kind === 'gem') {
        if (!validLane(event.lane)) issues.push(`${tag}：宝石 ${event.id} 车道非法`);
        if (!(event.amount > 0)) issues.push(`${tag}：宝石数量非法`);
        if (event.d - previousGemD < 1.6) issues.push(`${tag}：宝石 ${event.id} 与上一颗间距不足 1.6m`);
        trail = event.d - previousGemD <= 2.6 ? trail + 1 : 1;
        longestTrail = Math.max(longestTrail, trail);
        previousGemD = event.d;
        continue;
      }

      if (event.kind === 'gate') {
        gateRows += 1;
        if (event.gates.length !== 3) issues.push(`${tag}：门没有覆盖三条道`);
        let best = level;
        let hasGrowth = false;
        for (const gate of event.gates) {
          if (gate.effect.kind === 'add') {
            hasGrowth = true;
            if (!(gate.effect.amount >= 1)) issues.push(`${tag}：门加值非法`);
          } else if (gate.effect.kind === 'mult') {
            hasGrowth = true;
          } else if (!(gate.effect.amount > 0)) {
            issues.push(`${tag}：门宝石数非法`);
          }
          best = Math.max(best, applyGateEffect(level, gate.effect));
        }
        if (!hasGrowth) issues.push(`${tag}：门排缺少成长选择`);
        level = best;
        continue;
      }

      if (event.kind === 'boss') {
        bossLevel = event.level;
        maxLevelAtBoss = level;
        if (level < event.level) issues.push(`第 ${stage} 关：Boss 等级 ${event.level} 高于可达等级 ${level}`);
        continue;
      }

      if (event.kind === 'jump') {
        if (!validLane(event.lane)) issues.push(`${tag}：跳台车道非法`);
        if (!(event.gems > 0)) issues.push(`${tag}：跳台宝石数量非法`);
        if (event.variant !== 'spring' && event.variant !== 'launch') {
          issues.push(`${tag}：跳台 ${event.id} 变体非法`);
        }
        continue;
      }

      hazardRows += 1;
      if (event.slots.length !== 3) issues.push(`${tag}：hazard 没有覆盖三条道`);
      const shape = shapeOf(event.slots);
      const wall = isLevelWall(event.slots);
      const jumpCover = shape.trapOnly && structural.some((candidate) => {
        if (candidate.kind !== 'jump' || !validLane(candidate.lane)) return false;
        const limit = jumpDistanceFor(candidate.variant) - 3;
        return event.d - candidate.d >= 4 && event.d - candidate.d <= limit;
      });
      const passable =
        jumpCover ||
        shape.emptyLanes > 0 ||
        event.slots.some((slot) => slot !== null && slot.kind === 'enemy' && level >= slot.level);
      if (shape.emptyLanes === 0 && !jumpCover && !wall) issues.push(`${tag}：事件 ${event.id} 三条道全被堵死且无跳台覆盖`);
      if (!passable) issues.push(`${tag}：事件 ${event.id} 没有可通过的路线（等级 ${level}）`);
      if (wall) {
        const weakEnough = event.slots.some((slot) =>
          slot !== null && slot.kind === 'enemy' && level * 0.9 >= slot.level,
        );
        if (!weakEnough) issues.push(`${tag}：等级墙 ${event.id} 弱道等级高于可达等级 ×0.9（等级 ${level}）`);
        const gateBefore = structural.some((prev) => prev.kind === 'gate' && event.d - prev.d >= 9);
        if (!gateBefore) issues.push(`${tag}：等级墙 ${event.id} 之前 9m 内没有成长门`);
      }
      for (const slot of event.slots) {
        if (!slot || slot.kind !== 'enemy') continue;
        if (slot.level < 1 || slot.count < 1 || slot.count > ENEMY_COUNT_MAX) {
          issues.push(`${tag}：敌群数值越界`);
        }
        if (level >= slot.level) level = Math.max(level, killEnemyLevel(level, slot.level));
      }
    }

    // 结构事件（不含宝石）的间距与母题组聚类校验
    const relations = structural.slice(0, -1).map((_, index) => relationBetween(structural[index], structural[index + 1]));
    for (let index = 0; index < relations.length; index += 1) {
      if (relations[index] === 'invalid') {
        const gap = structural[index + 1].d - structural[index].d;
        issues.push(`${tag}：事件 ${structural[index].id} 与 ${structural[index + 1].id} 间距不合规（${gap.toFixed(1)}m）`);
      }
    }

    let hazardGroups = 0;
    let j = 0;
    // 母题组聚类只对普通段校验；Boss 段沿用 3 门 + 宝石线 + 1 障碍 + Boss 契约
    while (!segment.isBoss && j < structural.length) {
      const ev = structural[j];
      if (ev.kind === 'gate') {
        j += 1;
        continue;
      }
      // 三路等级墙：单行 3 道 enemy 作为独立 hazard 组
      if (ev.kind === 'hazard' && isLevelWall(ev.slots)) {
        hazardGroups += 1;
        for (let lane = 0; lane < 3; lane += 1) {
          const slot = ev.slots[lane];
          if (!slot || slot.kind !== 'enemy' || slot.count < 1 || slot.count > 2 || slot.level < 1) {
            issues.push(`${tag}：等级墙 ${ev.id} 车道 ${lane} 不是 1–2 只的合法角魔`);
          }
        }
        const strong = Math.max(...ev.slots.map((slot) => (slot?.kind === 'enemy' ? slot.level : 0)));
        const weak = Math.min(...ev.slots.map((slot) => (slot?.kind === 'enemy' ? slot.level : Infinity)));
        if (strong < Math.ceil(weak * 1.4)) {
          issues.push(`${tag}：等级墙 ${ev.id} 强弱道等级差不足`);
        }
        j += 1;
        continue;
      }

      if (ev.kind === 'jump') {
        let k = j + 1;
        while (k < structural.length && (relations[k - 1] === 'jump-cover' || relations[k - 1] === 'jump-trap-row')) k += 1;
        const covered = structural.slice(j + 1, k);
        if (covered.length < 1 || covered.length > 3) {
          issues.push(`${tag}：跳台 ${ev.id} 覆盖刺排数 ${covered.length} 不在 1–3`);
        }
        for (const row of covered) {
          if (row.kind !== 'hazard' || !shapeOf(row.slots).fullTrap) {
            issues.push(`${tag}：跳台 ${ev.id} 后必须是三道全陷阱刺排`);
          }
        }
        if (covered.length > 0) {
          const span = covered[covered.length - 1].d - covered[0].d;
          if (span > 8) issues.push(`${tag}：跳台 ${ev.id} 刺排总长 ${span.toFixed(1)}m 超过 8m`);
          const jumpDistance = jumpDistanceFor(ev.variant);
          if (covered[covered.length - 1].d - ev.d > jumpDistance) {
            issues.push(`${tag}：跳台 ${ev.id} 刺排超出 ${jumpDistance}m 飞行窗口`);
          }
        }
        hazardGroups += 1;
        j = k;
        continue;
      }

      const rel = j + 1 < structural.length ? relations[j] : 'separate';
      if (rel === 'chain' || rel === 'carpet' || rel === 'stagger') {
        let k = j + 1;
        while (k < structural.length && relations[k - 1] === rel) k += 1;
        const group = structural.slice(j, k);
        hazardGroups += 1;
        if (rel === 'chain') {
          if (group.length < 3 || group.length > 5) {
            issues.push(`${tag}：蛇形怪列事件数 ${group.length} 不在 3–5`);
          }
          const total = group.reduce(
            (sum, row) => sum + (row.kind === 'hazard'
              ? row.slots.reduce((s, slot) => s + (slot?.kind === 'enemy' ? slot.count : 0), 0)
              : 0),
            0,
          );
          if (total < 12 || total > 20) issues.push(`${tag}：蛇形怪列总怪数 ${total} 不在 12–20`);
        } else if (rel === 'carpet') {
          if (group.length < 5 || group.length > 8) {
            issues.push(`${tag}：长刺毯排数 ${group.length} 不在 5–8`);
          }
          const first = group[0];
          const firstTraps = first.kind === 'hazard' ? shapeOf(first.slots).trapLanes.join('') : '';
          for (const row of group) {
            if (row.kind !== 'hazard') continue;
            const rowShape = shapeOf(row.slots);
            if (rowShape.emptyLanes < 1 || rowShape.fullTrap) issues.push(`${tag}：刺毯 ${row.id} 未留安全道`);
            if (rowShape.trapLanes.join('') !== firstTraps) issues.push(`${tag}：刺毯 ${row.id} 陷阱车道与同组不一致`);
          }
        } else {
          if (group.length < 2 || group.length > 4) {
            issues.push(`${tag}：散刺回廊排数 ${group.length} 不在 2–4`);
          }
          for (const row of group) {
            if (row.kind !== 'hazard' || shapeOf(row.slots).trapLanes.length !== 1) {
              issues.push(`${tag}：散刺 ${row.id} 不是单排单道陷阱`);
            }
          }
        }
        j = k;
        continue;
      }

      // 等级墙：连续 1–3 只单道角魔，间距 9–13m，每只留 ≥2 空道
      let k = j + 1;
      while (k < structural.length) {
        const next = structural[k];
        if (
          relations[k - 1] !== 'separate' ||
          next.kind !== 'hazard' ||
          !shapeOf(next.slots).enemyOnlySingle ||
          next.d - structural[k - 1].d > 14
        ) break;
        k += 1;
      }
      const blockers = structural.slice(j, k);
      hazardGroups += 1;
      for (const row of blockers) {
        if (row.kind !== 'hazard') continue;
        const slots = row.slots.filter((slot): slot is NonNullable<typeof slot> => slot !== null);
        if (slots.length !== 1 || slots[0].kind !== 'enemy') {
          issues.push(`${tag}：等级墙 ${row.id} 不是单道角魔`);
          continue;
        }
        if (slots[0].level < ELITE_ENEMY_LEVEL || slots[0].count < 1 || slots[0].count > 2) {
          issues.push(`${tag}：等级墙 ${row.id} 等级/数量不合规`);
        }
        if (shapeOf(row.slots).emptyLanes < 2) issues.push(`${tag}：等级墙 ${row.id} 未留 ≥2 空道`);
      }
      j = k;
    }

    const jumps = structural.filter((ev): ev is Extract<TrackEvent, { kind: 'jump' }> => ev.kind === 'jump');
    for (let a = 1; a < jumps.length; a += 1) {
      if (jumps[a].d - jumps[a - 1].d < 22) issues.push(`${tag}：跳台间距不足 22m`);
    }
    if (jumps.length > 2) issues.push(`${tag}：跳台数量 ${jumps.length} 超过 2`);

    if (!segment.isBoss) {
      if (gateRows < 2 || gateRows > 4) issues.push(`${tag}：门排数 ${gateRows} 不在 2–4`);
      if (hazardRows < 8 || hazardRows > 24) issues.push(`${tag}：hazard 事件数 ${hazardRows} 不在 8–24`);
      if (longestTrail < 4) issues.push(`${tag}：缺少 ≥4 个 gem 事件的宝石引导线`);
      if (hazardGroups < 3 || hazardGroups > 8) issues.push(`${tag}：hazard 母题组数 ${hazardGroups} 不在 3–8`);
      if (new Set(sorted.map(eventSignature)).size < 4) issues.push(`${tag}：事件签名种类少于 4`);
    }
  }

  if (new Set(normalSignatures).size < 4) issues.push(`第 ${stage} 关：5 个普通段布局差异不足 4 种`);
  for (let i = 1; i < normalSignatures.length; i += 1) {
    if (normalSignatures[i] === normalSignatures[i - 1]) {
      issues.push(`第 ${stage} 关：第 ${i} 与第 ${i + 1} 段布局完全相同`);
    }
  }
  if (stage > 1) {
    for (let round = 1; round <= ROUNDS_PER_STAGE; round += 1) {
      if (segmentSignature(generateSegment(stage, round)) === segmentSignature(generateSegment(stage - 1, round))) {
        issues.push(`第 ${stage} 关第 ${round} 段与第 ${stage - 1} 关完全相同`);
      }
    }
  }

  return { ok: issues.length === 0, issues, bossLevel, maxLevelAtBoss };
}

/* ------------------------------------------------------------------ */
/* 外观与商店数据                                                      */
/* ------------------------------------------------------------------ */

export type ThemeId = 'skyport' | 'sunset' | 'crimson' | 'midnight' | 'jade' | 'temple';
/** 20 关对应的生物群系轮换（4/4/3/3/3/3 关，共 20 项） */
export const BIOME_BY_STAGE: readonly ThemeId[] = [
  'skyport', 'skyport', 'skyport', 'skyport',
  'sunset', 'sunset', 'sunset', 'sunset',
  'crimson', 'crimson', 'crimson',
  'midnight', 'midnight', 'midnight',
  'jade', 'jade', 'jade',
  'temple', 'temple', 'temple',
];
export function biomeForStage(stage: number): ThemeId {
  const i = clamp(Math.floor(stage), 1, LEVEL_COUNT) - 1;
  return BIOME_BY_STAGE[i] ?? 'skyport';
}
export type SkinId = 'azure' | 'coral' | 'mint' | 'royal' | 'sakura' | 'aurora';
export type WeaponId = 'twin' | 'long' | 'nova';
export type ShopTab = 'skins' | 'weapons' | 'themes';

export interface SkinDef {
  readonly id: SkinId;
  readonly name: string;
  readonly desc: string;
  readonly price: number;
  /** 通关解锁角色：不可用宝石购买，只能在关卡通过时推进解锁进度 */
  readonly unlockOnly?: boolean;
  readonly body: number;
  readonly emissive: number;
  readonly cape: number;
  readonly scarf: number;
  readonly mask: number;
  readonly trim: number;
}

export interface WeaponDef {
  readonly id: WeaponId;
  readonly name: string;
  readonly desc: string;
  readonly price: number;
  readonly shape: WeaponId;
  readonly blade: number;
  readonly edge: number;
  readonly glow: number;
}

export interface ThemeDef {
  readonly id: ThemeId;
  readonly name: string;
  readonly desc: string;
  readonly price: number;
  readonly skyTop: number;
  readonly skyMid: number;
  readonly skyHorizon: number;
  readonly skyBottom: number;
  readonly fog: number;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly road: number;
  readonly shoulder: number;
  readonly laneLine: number;
  readonly arrow: number;
  readonly edge: number;
  readonly accent: number;
  readonly accent2: number;
  readonly ground: number;
  readonly silhouette: readonly [number, number, number];
  readonly prop: readonly [number, number, number];
  readonly cloud: number;
  readonly sun: number;
  readonly sunGlow: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
}

export const SKINS: readonly SkinDef[] = [
  {
    id: 'azure',
    name: '幽蓝刃客',
    desc: '深海蓝战甲与黑钢内衬，青蓝目镜在暗夜里亮起；暗影边境的初始猎手。',
    price: 0,
    body: 0x1d4f9a,
    emissive: 0x0f3a7a,
    cape: 0x111a33,
    scarf: 0x35d8ff,
    mask: 0x0b1020,
    trim: 0x6fe6ff,
  },
  {
    id: 'coral',
    name: '熔铁剑士',
    desc: '赤铁重甲与炭黑战斗服，熔金纹路沿甲缝流动，像刚从熔炉里走出。',
    price: 80,
    body: 0x9a3a20,
    emissive: 0x6a1a0c,
    cape: 0x3a120e,
    scarf: 0xff7a3d,
    mask: 0x1a0d0c,
    trim: 0xffb347,
  },
  {
    id: 'mint',
    name: '幽绿影刃',
    desc: '墨绿轻甲与暗色披风，青绿刃光收敛在袖口，安静得像林间影子。',
    price: 150,
    body: 0x1e6a58,
    emissive: 0x0e4a3c,
    cape: 0x0f2a24,
    scarf: 0x5cf2c0,
    mask: 0x081410,
    trim: 0x9cffd8,
  },
  {
    id: 'royal',
    name: '紫夜领主',
    desc: '暗紫重甲配黑绒披风，金色扣饰与紫电披带在夜城下格外醒目。',
    price: 220,
    body: 0x4a2a8a,
    emissive: 0x3a1a7a,
    cape: 0x24103f,
    scarf: 0xc07aff,
    mask: 0x0d0818,
    trim: 0xffd36e,
  },
  {
    id: 'sakura',
    name: '血樱刺客',
    desc: '通关解锁：暗红轻甲与炭黑披风，绯红披带像一线落樱。',
    price: 0,
    unlockOnly: true,
    body: 0x7a2438,
    emissive: 0x5a1228,
    cape: 0x2a0d18,
    scarf: 0xff6a9a,
    mask: 0x140810,
    trim: 0xffb3c8,
  },
  {
    id: 'aurora',
    name: '寒霜君王',
    desc: '通关解锁：冰蓝战甲与玄黑披风，极光披带在身后划出冷冽弧光。',
    price: 0,
    unlockOnly: true,
    body: 0x1a5a7a,
    emissive: 0x0f3a5a,
    cape: 0x0d2030,
    scarf: 0x7ff0ff,
    mask: 0x06101a,
    trim: 0xd8f6ff,
  },
];

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'twin',
    name: '裂魂双刃',
    desc: '暗钢月牙双刃，青蓝刃口在挥斩时拖出冷光。',
    price: 0,
    shape: 'twin',
    blade: 0x3a4254,
    edge: 0xb8f4ff,
    glow: 0x5cf2e0,
  },
  {
    id: 'long',
    name: '熔痕长刃',
    desc: '黑铁长刃镶熔金刃脊，斩击留下灼热长痕。',
    price: 100,
    shape: 'long',
    blade: 0x2a2420,
    edge: 0xffb347,
    glow: 0xff7a3d,
  },
  {
    id: 'nova',
    name: '霜魂晶刃',
    desc: '暗紫晶刃嵌冰蓝刃芒，挥动时迸出霜色碎光。',
    price: 180,
    shape: 'nova',
    blade: 0x3a2a6a,
    edge: 0xb8f0ff,
    glow: 0xc07aff,
  },
];

export const THEMES: readonly ThemeDef[] = [
  {
    id: 'skyport',
    name: '霜港水城',
    desc: '青蓝冰海水城与高塔浮冰，冷雾沿冰晶赛道缓缓流动。',
    price: 0,
    skyTop: 0x0f5fbf,
    skyMid: 0x2f9fe0,
    skyHorizon: 0xbfeeff,
    skyBottom: 0x6cc9ef,
    fog: 0xbfe9f8,
    fogNear: 54,
    fogFar: 148,
    road: 0xdff7ff,
    shoulder: 0x9fe4ff,
    laneLine: 0x5ecdf5,
    arrow: 0x2bc6ff,
    edge: 0x17a8f0,
    accent: 0x2fd0ff,
    accent2: 0xffd34d,
    ground: 0x2f9fdc,
    silhouette: [0x1d4f9e, 0x2f7fd4, 0x143a78],
    prop: [0xd9f4ff, 0x7fd4ff, 0x3f9ce6],
    cloud: 0xeafcff,
    sun: 0xfff3c4,
    sunGlow: 0x9fdcff,
    hemiSky: 0xb8eaff,
    hemiGround: 0x184878,
    sunColor: 0xfff3d6,
    sunIntensity: 2.1,
  },
  {
    id: 'sunset',
    name: '赤霞沙海',
    desc: '橙霞沙漠、砂岩遗迹与孤峰，热风卷着赤色沙尘掠过赛道。',
    price: 120,
    skyTop: 0xb83a2a,
    skyMid: 0xf0793f,
    skyHorizon: 0xffd08a,
    skyBottom: 0xe08a4a,
    fog: 0xf0b87a,
    fogNear: 52,
    fogFar: 144,
    road: 0xffe8c8,
    shoulder: 0xf2b070,
    laneLine: 0xff9a55,
    arrow: 0xff7a3d,
    edge: 0xff5f2e,
    accent: 0xff8a3d,
    accent2: 0xffd36e,
    ground: 0xb8562e,
    silhouette: [0x6e2b1e, 0xa84028, 0xd0703c],
    prop: [0xe2a25c, 0xb96a3a, 0x7c3e2a],
    cloud: 0xffe2b8,
    sun: 0xfff0b8,
    sunGlow: 0xff9a4d,
    hemiSky: 0xffd9b8,
    hemiGround: 0x4a1c10,
    sunColor: 0xffd9a0,
    sunIntensity: 2.4,
  },
  {
    id: 'crimson',
    name: '赤焰裂谷',
    desc: '黑曜岩峡、熔岩裂隙与赤红天幕，灼热灰烬在谷底翻涌。',
    price: 220,
    skyTop: 0x22070c,
    skyMid: 0x6e1414,
    skyHorizon: 0xf04a22,
    skyBottom: 0x8a1c16,
    fog: 0x5a1210,
    fogNear: 46,
    fogFar: 136,
    road: 0x2a1b22,
    shoulder: 0x4a2a2c,
    laneLine: 0xff6a3a,
    arrow: 0xff8a3d,
    edge: 0xff3b1f,
    accent: 0xff5a2a,
    accent2: 0xffb347,
    ground: 0x5e100e,
    silhouette: [0x16080c, 0x2e1014, 0x4a1816],
    prop: [0x1a1014, 0x2e1c22, 0xff6a2a],
    cloud: 0x4a2428,
    sun: 0xffc26a,
    sunGlow: 0xff5a2a,
    hemiSky: 0xff9a6a,
    hemiGround: 0x1a0506,
    sunColor: 0xffb070,
    sunIntensity: 2.2,
  },
  {
    id: 'midnight',
    name: '紫夜魔城',
    desc: '紫夜城邦、哥特尖塔与幽紫灯火，冷月悬在尖顶之上。',
    price: 280,
    skyTop: 0x070518,
    skyMid: 0x1a1048,
    skyHorizon: 0x5a2a9a,
    skyBottom: 0x24145a,
    fog: 0x241650,
    fogNear: 46,
    fogFar: 136,
    road: 0x2a2348,
    shoulder: 0x3a3060,
    laneLine: 0x8d6bff,
    arrow: 0xc07aff,
    edge: 0x7a4dff,
    accent: 0xb06bff,
    accent2: 0xff5ad2,
    ground: 0x120d2e,
    silhouette: [0x0c0822, 0x1e1448, 0x321e68],
    prop: [0x1b123a, 0x3a2470, 0xff5ad2],
    cloud: 0x5a4890,
    sun: 0xcfe4ff,
    sunGlow: 0x8d7aff,
    hemiSky: 0x7a6ad8,
    hemiGround: 0x080514,
    sunColor: 0xc8d8ff,
    sunIntensity: 1.8,
  },
  {
    id: 'jade',
    name: '霜晶冰原',
    desc: '极光冰原、霜晶尖峰与冻湖，寒光在冰面下缓缓游走。',
    price: 200,
    skyTop: 0x0a3554,
    skyMid: 0x2678ac,
    skyHorizon: 0xbff2ff,
    skyBottom: 0x70c4dd,
    fog: 0xa8e4f0,
    fogNear: 50,
    fogFar: 146,
    road: 0xd9f4ff,
    shoulder: 0x9fdcec,
    laneLine: 0x6fd4f0,
    arrow: 0x7ff0ff,
    edge: 0x4ad4f0,
    accent: 0x5ef2ff,
    accent2: 0xb9a8ff,
    ground: 0x3f86b0,
    silhouette: [0x1e5478, 0x3a86ac, 0x7cc6dc],
    prop: [0xe8fbff, 0x8fe0f2, 0x4fa8cc],
    cloud: 0xf2fdff,
    sun: 0xeaffff,
    sunGlow: 0x8fe8ff,
    hemiSky: 0xc9f4ff,
    hemiGround: 0x163a50,
    sunColor: 0xd8f6ff,
    sunIntensity: 2.1,
  },
  {
    id: 'temple',
    name: '天空神殿',
    desc: '云海神殿、浮空石柱与金色天光，圣阶悬于云层之上。',
    price: 320,
    skyTop: 0x103f9a,
    skyMid: 0x3f86dc,
    skyHorizon: 0xe0f0ff,
    skyBottom: 0xa8ccff,
    fog: 0xcfe4ff,
    fogNear: 54,
    fogFar: 148,
    road: 0xeef4ff,
    shoulder: 0xcfdfff,
    laneLine: 0x9fc0ff,
    arrow: 0xffd76a,
    edge: 0xffd76a,
    accent: 0xffd76a,
    accent2: 0x6fd6ff,
    ground: 0x7fa8e0,
    silhouette: [0x3a5aa0, 0x6f96d8, 0xb8d0ff],
    prop: [0xf0f6ff, 0xa8c8ff, 0xffd76a],
    cloud: 0xffffff,
    sun: 0xfff6d0,
    sunGlow: 0xffe07a,
    hemiSky: 0xe8f2ff,
    hemiGround: 0x2f4a82,
    sunColor: 0xfff0c8,
    sunIntensity: 2.4,
  },
];

export function getSkin(id: string): SkinDef {
  return SKINS.find((item) => item.id === id) ?? SKINS[0];
}

export function getWeapon(id: string): WeaponDef {
  return WEAPONS.find((item) => item.id === id) ?? WEAPONS[0];
}

export function getTheme(id: string): ThemeDef {
  return THEMES.find((item) => item.id === id) ?? THEMES[0];
}

export function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

export interface ShopEntry {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly price: number;
  /** 仅通关解锁（不可用宝石购买） */
  readonly unlockOnly: boolean;
  readonly swatch: readonly string[];
}

export const SHOP_ENTRIES: Record<ShopTab, readonly ShopEntry[]> = {
  skins: SKINS.map((skin) => ({
    id: skin.id,
    name: skin.name,
    desc: skin.desc,
    price: skin.price,
    unlockOnly: skin.unlockOnly === true,
    swatch: [hexColor(skin.body), hexColor(skin.cape), hexColor(skin.scarf), hexColor(skin.trim)],
  })),
  weapons: WEAPONS.map((weapon) => ({
    id: weapon.id,
    name: weapon.name,
    desc: weapon.desc,
    price: weapon.price,
    unlockOnly: false,
    swatch: [hexColor(weapon.blade), hexColor(weapon.glow), hexColor(weapon.edge)],
  })),
  themes: [
    {
      id: 'auto',
      name: '跟随关卡',
      desc: '随关卡自动轮换 6 种生物群系（霜港/沙海/裂谷/夜城/冰原/神殿）',
      price: 0,
      unlockOnly: false,
      swatch: ['#2f9fe0', '#ff8a3d', '#f04a22', '#5a2a9a'],
    },
    ...THEMES.map((theme) => ({
      id: theme.id,
      name: theme.name,
      desc: theme.desc,
      price: theme.price,
      unlockOnly: false,
      swatch: [hexColor(theme.skyTop), hexColor(theme.skyHorizon), hexColor(theme.road), hexColor(theme.accent)],
    })),
  ],
};

/* ------------------------------------------------------------------ */
/* 存档与商店逻辑                                                      */
/* ------------------------------------------------------------------ */

export interface SaveData {
  gems: number;
  skin: string;
  weapon: string;
  theme: string;
  /** 是否跟随关卡自动切换生物群系主题（默认 true；选择固定主题时置 false） */
  themeAuto: boolean;
  owned: {
    skins: string[];
    weapons: string[];
    themes: string[];
  };
  tutorialSeen: boolean;
  muted: boolean;
  /** 当前所在关卡（1..LEVEL_COUNT）：通关 / 选关后保存，刷新或重开时从该关恢复 */
  selectedLevel: number;
  /** 通关解锁进度：每通过 1 个小关 +1，封顶为可解锁角色数 × 5 */
  unlockProgress: number;
  /** 准备界面购买的永久升级 */
  upgrades: {
    /** 每关起始等级基准：Lv.1 为不额外加级 */
    startLevel: number;
    /** 离线每小时奖励的宝石数 */
    offlineReward: number;
    /** Boss 攻击加成百分比（判定时按 等级 × (1 + 百分比/100)） */
    bossAttack: number;
  };
  /** 上次离开/存档的时间戳（毫秒），用于离线奖励结算 */
  lastSeen: number;
}

export interface ShopResult {
  readonly result: 'equipped' | 'bought' | 'insufficient' | 'unknown' | 'locked';
  readonly cost: number;
  readonly missing: number;
}

export interface StageUnlockResult {
  readonly progress: number;
  readonly targetIndex: number;
  readonly targetSkinId: string | null;
  readonly current: number;
  readonly need: number;
  readonly unlockedNow: string | null;
  readonly allDone: boolean;
  readonly totalOwned: number;
  readonly totalCount: number;
}

export interface UnlockStatus {
  readonly targetSkinId: string | null;
  readonly current: number;
  readonly need: number;
  readonly allDone: boolean;
  readonly totalOwned: number;
  readonly totalCount: number;
}

function unlockableSkins(): readonly SkinDef[] {
  return SKINS.filter((skin) => skin.unlockOnly === true);
}

export function defaultSave(): SaveData {
  return {
    gems: 0,
    skin: 'azure',
    weapon: 'twin',
    theme: 'skyport',
    themeAuto: true,
    owned: {
      skins: ['azure'],
      weapons: ['twin'],
      themes: ['skyport'],
    },
    tutorialSeen: false,
    muted: false,
    selectedLevel: 1,
    unlockProgress: 0,
    upgrades: {
      startLevel: 1,
      offlineReward: 5,
      bossAttack: 0.5,
    },
    lastSeen: 0,
  };
}

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readOwned(value: unknown, valid: readonly string[], fallback: string): string[] {
  const result: string[] = [fallback];
  if (!Array.isArray(value)) return result;
  for (const item of value) {
    if (typeof item === 'string' && valid.includes(item) && !result.includes(item)) result.push(item);
  }
  return result;
}

/** 读取存档；任何字段损坏、缺失或 localStorage 不可用都回退到默认值 */
export function loadSave(storage: ReadStorage | null = defaultStorage()): SaveData {
  const fallback = defaultSave();
  if (!storage) return fallback;
  let parsed: unknown;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return fallback;
  }
  if (!parsed || typeof parsed !== 'object') return fallback;

  const data = parsed as Record<string, unknown>;
  const skinIds = SKINS.map((item) => item.id);
  const weaponIds = WEAPONS.map((item) => item.id);
  const themeIds = THEMES.map((item) => item.id);

  const ownedRaw = data.owned && typeof data.owned === 'object' ? (data.owned as Record<string, unknown>) : {};
  const owned = {
    skins: readOwned(ownedRaw.skins, skinIds, fallback.skin),
    weapons: readOwned(ownedRaw.weapons, weaponIds, fallback.weapon),
    themes: readOwned(ownedRaw.themes, themeIds, fallback.theme),
  };

  const gemsRaw = typeof data.gems === 'number' && Number.isFinite(data.gems) ? data.gems : 0;
  const unlockRaw =
    typeof data.unlockProgress === 'number' && Number.isFinite(data.unlockProgress) ? data.unlockProgress : 0;
  const maxUnlock = unlockableSkins().length * UNLOCK_STAGES_PER_CHARACTER;
  const skin = typeof data.skin === 'string' && owned.skins.includes(data.skin) ? data.skin : fallback.skin;
  const weapon =
    typeof data.weapon === 'string' && owned.weapons.includes(data.weapon) ? data.weapon : fallback.weapon;
  const theme = typeof data.theme === 'string' && owned.themes.includes(data.theme) ? data.theme : fallback.theme;

  const upgradesRaw =
    data.upgrades && typeof data.upgrades === 'object' ? (data.upgrades as Record<string, unknown>) : {};
  const numberOr = (value: unknown, fallbackValue: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallbackValue;
  const upgrades = {
    startLevel: Math.floor(clamp(numberOr(upgradesRaw.startLevel, fallback.upgrades.startLevel), 1, 999)),
    offlineReward: Math.floor(clamp(numberOr(upgradesRaw.offlineReward, fallback.upgrades.offlineReward), 1, 9999)),
    bossAttack: clamp(numberOr(upgradesRaw.bossAttack, fallback.upgrades.bossAttack), 0.5, 100),
  };
  const lastSeenRaw = numberOr(data.lastSeen, fallback.lastSeen);
  const lastSeen = lastSeenRaw >= 0 ? lastSeenRaw : fallback.lastSeen;
  // 旧存档没有 selectedLevel 字段时自动回退到第 1 关；越界/非整数统一夹到 1..LEVEL_COUNT
  const selectedLevel = clamp(Math.floor(numberOr(data.selectedLevel, fallback.selectedLevel)), 1, LEVEL_COUNT);

  return {
    gems: Math.max(0, Math.min(MAX_LEVEL, Math.floor(gemsRaw))),
    skin,
    weapon,
    theme,
    // 旧存档缺字段按 true 处理：默认随关卡自动轮换生物群系
    themeAuto: data.themeAuto !== false,
    owned,
    tutorialSeen: data.tutorialSeen === true,
    muted: data.muted === true,
    selectedLevel,
    unlockProgress: clamp(Math.floor(unlockRaw), 0, maxUnlock),
    upgrades,
    lastSeen,
  };
}

export function writeSave(save: SaveData, storage: WriteStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // 隐私模式或配额已满：本次会话内继续保留内存里的存档
  }
}

function equipItem(save: SaveData, tab: ShopTab, id: string): void {
  if (tab === 'skins') save.skin = id;
  else if (tab === 'weapons') save.weapon = id;
  else {
    save.theme = id;
    save.themeAuto = false;
  }
}

function ownedListFor(save: SaveData, tab: ShopTab): string[] {
  if (tab === 'skins') return save.owned.skins;
  if (tab === 'weapons') return save.owned.weapons;
  return save.owned.themes;
}

/** 读取当前解锁进度状态，不修改存档；供商店卡片与皮肤面板使用 */
export function unlockStatusFor(save: SaveData): UnlockStatus {
  const unlockable = unlockableSkins();
  const need = UNLOCK_STAGES_PER_CHARACTER;
  const totalCount = unlockable.length;
  const max = totalCount * need;
  const raw = Number.isFinite(save.unlockProgress) ? Math.floor(save.unlockProgress) : 0;
  const progress = clamp(raw, 0, max);
  const totalOwned = unlockable.filter((skin) => save.owned.skins.includes(skin.id)).length;
  const allDone = totalCount > 0 && totalOwned >= totalCount;
  if (allDone) {
    return {
      targetSkinId: unlockable[totalCount - 1]?.id ?? null,
      current: need,
      need,
      allDone: true,
      totalOwned,
      totalCount,
    };
  }
  if (totalCount === 0) {
    return { targetSkinId: null, current: 0, need, allDone: false, totalOwned: 0, totalCount: 0 };
  }
  const targetIndex = progress === 0 ? 0 : Math.min(Math.floor((progress - 1) / need), totalCount - 1);
  const current = progress === 0 ? 0 : Math.min(need, progress - targetIndex * need);
  return {
    targetSkinId: unlockable[targetIndex].id,
    current,
    need,
    allDone: false,
    totalOwned,
    totalCount,
  };
}

/**
 * 通过一个关卡：推进解锁进度（封顶），进度满 5 时把对应角色加入已拥有列表。
 * 纯函数式修改传入的 save，返回本次推进结果。
 */
export function recordStageClear(save: SaveData): StageUnlockResult {
  const unlockable = unlockableSkins();
  const need = UNLOCK_STAGES_PER_CHARACTER;
  const totalCount = unlockable.length;
  const max = totalCount * need;
  const prevRaw = Number.isFinite(save.unlockProgress) ? Math.floor(save.unlockProgress) : 0;
  const prev = clamp(prevRaw, 0, max);
  const progress = Math.min(max, prev + 1);
  save.unlockProgress = progress;

  let targetIndex = 0;
  let current = 0;
  let targetSkinId: string | null = null;
  if (totalCount > 0 && progress > 0) {
    targetIndex = Math.min(Math.floor((progress - 1) / need), totalCount - 1);
    current = Math.min(need, progress - targetIndex * need);
    targetSkinId = unlockable[targetIndex].id;
  }

  let unlockedNow: string | null = null;
  if (totalCount > 0 && current >= need) {
    const skin = unlockable[targetIndex];
    if (skin && !save.owned.skins.includes(skin.id)) {
      save.owned.skins.push(skin.id);
      unlockedNow = skin.id;
    }
  }

  const totalOwned = unlockable.filter((skin) => save.owned.skins.includes(skin.id)).length;
  const allDone = totalCount > 0 && totalOwned >= totalCount;
  if (allDone) {
    targetSkinId = unlockable[totalCount - 1]?.id ?? targetSkinId;
    current = need;
  } else if (targetSkinId === null && totalCount > 0) {
    targetSkinId = unlockable[0].id;
  }

  return {
    progress,
    targetIndex,
    targetSkinId,
    current,
    need,
    unlockedNow,
    allDone,
    totalOwned,
    totalCount,
  };
}

/**
 * 点商店里的一个项目：
 * - 已拥有：直接装备；
 * - 仅通关解锁且未拥有：返回 locked，不扣宝石、不改存档；
 * - 未拥有但宝石够：扣宝石、加入已拥有并装备；
 * - 宝石不够：返回差额，不改动存档。
 */
export function trySelectOrBuy(save: SaveData, tab: ShopTab, id: string): ShopResult {
  const entry = SHOP_ENTRIES[tab].find((item) => item.id === id);
  if (!entry) return { result: 'unknown', cost: 0, missing: 0 };
  // 主题「跟随关卡」：免费、无需拥有，直接开启自动轮换
  if (tab === 'themes' && id === 'auto') {
    save.themeAuto = true;
    return { result: 'equipped', cost: 0, missing: 0 };
  }
  const owned = ownedListFor(save, tab);
  if (owned.includes(id)) {
    equipItem(save, tab, id);
    return { result: 'equipped', cost: 0, missing: 0 };
  }
  if (entry.unlockOnly) return { result: 'locked', cost: 0, missing: 0 };
  if (save.gems >= entry.price) {
    save.gems -= entry.price;
    owned.push(id);
    equipItem(save, tab, id);
    return { result: 'bought', cost: entry.price, missing: 0 };
  }
  return { result: 'insufficient', cost: entry.price, missing: entry.price - save.gems };
}
