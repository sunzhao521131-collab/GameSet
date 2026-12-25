/**
 * 双刃冲锋的纯逻辑层：不依赖 three.js，也不碰 DOM（localStorage 通过参数注入）。
 * 关卡生成是确定性的：同一个 stage / round 永远得到同一组事件，方便离线校验和复现。
 */

export const LANE_WIDTH = 2.3;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_HALF_WIDTH = 4.2;

export const ROUNDS_PER_STAGE = 5;
/** 旧版固定段长，仅保留兼容文档/旧引用；实际普通段长度由 roundLengthFor 决定 */
export const ROUND_LENGTH = 240;
export const BOSS_LENGTH = 60;
export const BOSS_TRIGGER_D = 54;
export const BOSS_SEGMENT_ROUND = 6;

export const BASE_SPEED = 15;
export const SPEED_STEP = 1;
export const MAX_SPEED = 23;

/** 每局初始 / 最大生命值：撞到陷阱扣 1 点，归零才失败 */
export const MAX_HP = 3;
/** 撞到陷阱后的停顿时间（秒，真实时间） */
export const HIT_STAGGER_TIME = 0.45;

export const BASE_ENEMY_LEVELS: readonly number[] = [10, 30, 70, 120, 180];
/** 敌群等级达到该阈值时切换为红色精英恶魔（外观分档，不影响数值与判定） */
export const ELITE_ENEMY_LEVEL = 30;
export const BOSS_BASE_LEVEL = 900;
export const BASE_GATE_ADD: readonly number[] = [20, 40, 80, 150, 240];
export const STAGE_SCALE_BASE = 2.4;
export const MAX_LEVEL = 9_999_999_999_999;

export const GEM_PICKUP = 5;
export const GEM_SCORE = 10;
/** 跳台机制：跳台距段起点距离（米）、踩台后飞行覆盖距离（米）、弹跳弧线最高点（米，非平台高度） */
export const JUMP_PAD_D = 93;
export const JUMP_DISTANCE = 14;
/** 弹跳飞行的抛物线弧线峰值高度（米）：纯腾空飞行，不是高架平台 */
export const JUMP_HEIGHT = 3.2;
export const JUMP_GEM_REWARD = GEM_PICKUP;
/** 每通关 1 个小关推进的新角色解锁进度（每 5 关解锁 1 个角色） */
export const UNLOCK_STAGES_PER_CHARACTER = 5;
export const BOSS_SCORE_PER_STAGE = 500;
export const SAVE_KEY = 'gameset:blade-rush:save';
/** 敌群沿赛道排成一长列：最少 / 最多数量、前后间距（米） */
export const ENEMY_COUNT_MIN = 6;
export const ENEMY_COUNT_MAX = 10;
export const ENEMY_COLUMN_SPACING = 1.15;

/** 普通段基准长度表（round 1..5）+ 小型 stage 抖动，确定性可复现，保证 ≥220m */
const ROUND_LENGTH_BASES: readonly number[] = [236, 252, 264, 244, 272];

export function roundLengthFor(stage: number, round: number): number {
  const roundIndex = clamp(Math.floor(round), 1, ROUNDS_PER_STAGE) - 1;
  const stageShift = (Math.floor(Math.max(1, stage)) - 1) % 3 - 1;
  return clamp(ROUND_LENGTH_BASES[roundIndex] + stageShift * 4, 232, 276);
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
  | { readonly id: number; readonly kind: 'jump'; readonly d: number; readonly lane: LaneIndex; readonly gems: number; resolved: boolean }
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

export function stageScaleFor(stage: number): number {
  return Math.min(1e12, Math.pow(STAGE_SCALE_BASE, Math.max(0, stage - 1)));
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

export function enemyLevelGain(enemyLevel: number): number {
  return Math.max(1, Math.round(enemyLevel * 0.15));
}

/** 连斩整列敌群所需的演出/锁输入时长（秒），与敌列长度和当前速度匹配 */
export function enemyChainDuration(count: number, speed: number): number {
  const n = clamp(Math.floor(count), 1, ENEMY_COUNT_MAX);
  return clamp(((n - 1) * ENEMY_COLUMN_SPACING) / Math.max(1, speed) + 0.12, 0.32, 0.85);
}

export function killEnemyLevel(playerLevel: number, enemyLevel: number): number {
  return Math.min(MAX_LEVEL, playerLevel + enemyLevelGain(enemyLevel));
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

/* -------------------- 原创母题库与轮次配方 -------------------- */

type MotifKind =
  | 'gate-run'
  | 'gem-weave'
  | 'enemy-single'
  | 'enemy-gauntlet'
  | 'slalom-spikes'
  | 'jump-carpet'
  | 'elite-check';

interface MotifSpec {
  readonly kind: MotifKind;
  readonly rows?: number;
  readonly trail?: number;
}

/**
 * 5 个普通段的母题配方（前松后紧，每轮 2–4 排门、2–4 排 hazard、0–1 个跳台、至少 1 条 ≥3 颗宝石线）：
 * R1 暖身门廊 → R2 刺影回廊 → R3 星毯飞跃 → R4 长列敌阵 → R5 终极试炼
 * 全部为原创排布，不复用原版任何坐标、障碍组合或关卡序列。
 */
const ROUND_RECIPES: readonly (readonly MotifSpec[])[] = [
  [
    { kind: 'gate-run' },
    { kind: 'gem-weave', trail: 4 },
    { kind: 'enemy-single' },
    { kind: 'slalom-spikes', rows: 2 },
    { kind: 'gate-run' },
  ],
  [
    { kind: 'gate-run' },
    { kind: 'slalom-spikes', rows: 2 },
    { kind: 'jump-carpet' },
    { kind: 'enemy-single' },
    { kind: 'gem-weave', trail: 4 },
    { kind: 'gate-run' },
  ],
  [
    { kind: 'gate-run', rows: 2 },
    { kind: 'jump-carpet' },
    { kind: 'enemy-gauntlet', rows: 1 },
    { kind: 'gem-weave', trail: 4 },
    { kind: 'slalom-spikes', rows: 1 },
    { kind: 'gate-run' },
  ],
  [
    { kind: 'gate-run' },
    { kind: 'enemy-gauntlet', rows: 2 },
    { kind: 'gem-weave', trail: 4 },
    { kind: 'elite-check' },
    { kind: 'gate-run', rows: 2 },
  ],
  [
    { kind: 'gate-run', rows: 2 },
    { kind: 'slalom-spikes', rows: 2 },
    { kind: 'jump-carpet' },
    { kind: 'elite-check' },
    { kind: 'gem-weave', trail: 4 },
    { kind: 'gate-run' },
  ],
];

function motifsFor(stage: number, roundIndex: number): readonly MotifSpec[] {
  const base = ROUND_RECIPES[roundIndex];
  const shift = Math.floor(stage) - 1;
  if (shift <= 0) return base;
  // stage≥2 时确定性轮换中间母题顺序，首尾成长门廊保留
  const head = base[0];
  const tail = base[base.length - 1];
  const mid = base.slice(1, -1);
  const rot = shift % mid.length;
  return [head, ...mid.slice(rot), ...mid.slice(0, rot), tail];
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

/** 等级门三选一：一种 add、一种 mult(2|3)、一种 gems；车道顺序每排确定性打乱 */
function makeGateRow(
  stage: number,
  roundIndex: number,
  rowIndex: number,
  rng: () => number,
): GateTuple {
  const base = BASE_GATE_ADD[roundIndex] * stageScaleFor(stage);
  const coefs: readonly number[] = [0.8, 1.5, 2.4];
  const coef = coefs[(rowIndex + Math.floor(rng() * coefs.length)) % coefs.length];
  const add = gateAdd(Math.max(1, Math.round(base * coef)));
  const triple = rng() < (roundIndex >= 2 ? 0.4 : 0.2);
  const mult = gateMult(triple ? 3 : 2);
  const gemAmount = clamp(5 + Math.floor(rng() * 6) + Math.min(4, Math.floor(stage / 2)), 5, 14);
  return shuffledOptions([add, mult, gateGems(gemAmount)], rng);
}

function bossGateRows(stage: number, rng: () => number): GateTuple[] {
  const base = BASE_GATE_ADD[BASE_GATE_ADD.length - 1] * stageScaleFor(stage);
  return [
    shuffledOptions([gateAdd(base * 0.8), gateMult(2), gateGems(6)], rng),
    shuffledOptions([gateAdd(base * 1.5), gateMult(3), gateGems(10)], rng),
    shuffledOptions([gateAdd(base * 2.4), gateMult(2), gateGems(12)], rng),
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

function gemAmountFor(stage: number, roundIndex: number, rng: () => number): number {
  return clamp(3 + Math.floor(rng() * 3) + Math.floor((stage + roundIndex) / 3), 3, 7);
}

function normalSegment(stage: number, round: number): Segment {
  const roundIndex = round - 1;
  const rng = mulberry32(hashSeed(stage * 97 + 13, round * 131 + 7));
  const scale = stageScaleFor(stage);
  const baseEnemy = BASE_ENEMY_LEVELS[roundIndex] * scale;
  const length = roundLengthFor(stage, round);
  const events: TrackEvent[] = [];
  let id = 0;
  const addGate = (d: number, gates: GateTuple): void => {
    events.push({ id: ++id, kind: 'gate', d: Math.round(d * 10) / 10, gates, resolved: false });
  };
  const addHazard = (d: number, slots: HazardTuple): void => {
    events.push({ id: ++id, kind: 'hazard', d: Math.round(d * 10) / 10, slots, resolved: false });
  };
  const addGem = (d: number, lane: number, amount: number): void => {
    events.push({ id: ++id, kind: 'gem', d: Math.round(d * 10) / 10, lane: clampLane(lane), amount, resolved: false });
  };
  const addJump = (d: number, lane: number, gems: number): void => {
    events.push({ id: ++id, kind: 'jump', d: Math.round(d * 10) / 10, lane: clampLane(lane), gems, resolved: false });
  };

  const motifs = motifsFor(stage, roundIndex);
  const startD = 12;
  const endD = length - 30;
  const slotSpan = (endD - startD) / motifs.length;
  // 每段最多 4 排 hazard：先按母题预算行数，只有预算有余量时才允许双排刺毯
  const hazardBudget = motifs.reduce((sum, spec) => {
    if (spec.kind === 'enemy-single' || spec.kind === 'jump-carpet' || spec.kind === 'elite-check') return sum + 1;
    if (spec.kind === 'slalom-spikes') return sum + (spec.rows ?? 2);
    if (spec.kind === 'enemy-gauntlet') return sum + (spec.rows ?? 1);
    return sum;
  }, 0);

  for (let m = 0; m < motifs.length; m += 1) {
    const spec = motifs[m];
    const slotStart = startD + m * slotSpan;
    const slotEnd = slotStart + slotSpan;
    const rowIndex = m;
    const laneSeed = Math.floor(rng() * 3);
    const dir = rng() < 0.5 ? 1 : -1;

    switch (spec.kind) {
      case 'gate-run': {
        const rows = spec.rows ?? 1;
        for (let r = 0; r < rows; r += 1) {
          const d = rows === 1 ? slotStart + 12 : slotStart + 6 + r * 15;
          addGate(d, makeGateRow(stage, roundIndex, rowIndex + r, rng));
        }
        break;
      }
      case 'gem-weave': {
        const n = spec.trail ?? 4;
        const step = 2.6 + rng() * 0.6;
        let lane = laneSeed;
        for (let k = 0; k < n; k += 1) {
          if (k > 0 && (k % 2 === 0 || rng() < 0.35)) lane = clampLane(lane + dir);
          addGem(slotStart + 6 + k * step, lane, gemAmountFor(stage, roundIndex, rng));
        }
        break;
      }
      case 'enemy-single': {
        const enemyLane = laneSeed;
        const slots = emptyHazard();
        slots[enemyLane] = enemySlot(enemyLevelFor(baseEnemy, rng), enemyCountFor(rng));
        if (roundIndex >= 2 && rng() < 0.55) {
          const trapLane = (enemyLane + 1 + Math.floor(rng() * 2)) % 3;
          slots[trapLane] = trapSlot();
        }
        const safeLane = slots.findIndex((slot) => slot === null);
        for (let k = 0; k < 3; k += 1) {
          addGem(slotStart + 3 + k * 2.8, safeLane, gemAmountFor(stage, roundIndex, rng));
        }
        addHazard(slotStart + 12, slots);
        break;
      }
      case 'enemy-gauntlet': {
        const rows = spec.rows ?? 1;
        for (let r = 0; r < rows; r += 1) {
          const first = (laneSeed + r) % 3;
          const second = (first + 1) % 3;
          const safeLane = (first + 2) % 3;
          const slots = emptyHazard();
          slots[first] = enemySlot(enemyLevelFor(baseEnemy, rng, 0.9), enemyCountFor(rng));
          slots[second] = enemySlot(enemyLevelFor(baseEnemy, rng, 1.1), enemyCountFor(rng));
          addHazard(slotStart + 8 + r * 16, slots);
          if (r === rows - 1) {
            for (let k = 0; k < 3; k += 1) {
              addGem(slotStart + 8 + r * 16 + 3 + k * 2.8, safeLane, gemAmountFor(stage, roundIndex, rng));
            }
          }
        }
        break;
      }
      case 'slalom-spikes': {
        const rows = spec.rows ?? 2;
        let safeLane = laneSeed;
        const trail = 3 + Math.floor(rng() * 2);
        for (let k = 0; k < trail; k += 1) {
          if (k >= rows && rng() < 0.5) safeLane = clampLane(safeLane + dir);
          addGem(slotStart + 1 + k * 2.8, safeLane, gemAmountFor(stage, roundIndex, rng));
        }
        for (let r = 0; r < rows; r += 1) {
          const slots = emptyHazard();
          const trapCount = rng() < 0.55 ? 2 : 1;
          slots[safeLane] = null;
          let placed = 0;
          for (let offset = 1; offset <= 2 && placed < trapCount; offset += 1) {
            slots[(safeLane + offset) % 3] = trapSlot();
            placed += 1;
          }
          addHazard(slotStart + 10 + r * 15, slots);
          if (r + 1 < rows && rng() < 0.5) safeLane = clampLane(safeLane + dir);
        }
        break;
      }
      case 'jump-carpet': {
        const jumpLane = laneSeed;
        const jumpD = slotStart + 16;
        for (let k = 0; k < 3; k += 1) {
          addGem(jumpD - 12 + k * 2.7, jumpLane, gemAmountFor(stage, roundIndex, rng));
        }
        addJump(jumpD, jumpLane, JUMP_GEM_REWARD);
        const doubleCarpet = hazardBudget < 4 && slotEnd - slotStart >= 36 && rng() < 0.5;
        const offsets = doubleCarpet ? [5.0, 8.4] : [7.0];
        for (const offset of offsets) {
          addHazard(jumpD + offset, [trapSlot(), trapSlot(), trapSlot()]);
        }
        break;
      }
      case 'elite-check': {
        const eliteLane = laneSeed;
        const eliteLevel = Math.max(
          Math.round(ELITE_ENEMY_LEVEL * scale * 1.2),
          Math.round(baseEnemy * (1.15 + rng() * 0.15)),
        );
        addGate(slotStart + 6, makeGateRow(stage, roundIndex, rowIndex, rng));
        const slots = emptyHazard();
        slots[eliteLane] = enemySlot(eliteLevel, 7 + Math.floor(rng() * 4));
        addHazard(slotStart + 20, slots);
        const safeLane = (eliteLane + 1 + Math.floor(rng() * 2)) % 3;
        for (let k = 0; k < 3; k += 1) {
          addGem(slotStart + 24 + k * 2.7, safeLane, gemAmountFor(stage, roundIndex, rng));
        }
        break;
      }
    }
  }

  events.sort((a, b) => a.d - b.d);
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

/** 进入新关卡等级归 0，首关开局 1 级 */
export function stageStartLevel(stage: number): number {
  return stage <= 1 ? 1 : 0;
}

/** 起始等级升级的偏移：startLevel 1 级时不额外加级 */
export function startLevelOffsetFrom(startLevel: number): number {
  return Math.max(0, Math.floor(startLevel) - 1);
}

/** 开局等级 = stageStartLevel(1) + 升级带来的起始等级偏移（仅新大关开始时重置到基准） */
export function createRun(startLevelOffset = 0): RunState {
  const offset = Math.max(0, Math.floor(startLevelOffset));
  return {
    stage: 1,
    round: 1,
    level: stageStartLevel(1) + offset,
    score: 0,
    hp: MAX_HP,
    progress: 0,
    speed: speedForStage(1),
    segment: generateSegment(1, 1),
  };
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

function validLane(lane: number): boolean {
  return lane === 0 || lane === 1 || lane === 2;
}

/**
 * 校验一关是否公平、可通关（跨 6 段连续累计等级）：
 * - 普通段事件全部位于 [12, length - 30]，boss 事件位于 ≤ BOSS_TRIGGER_D；
 * - 事件严格按 d 排序无重复；门/障碍/跳台之间 ≥12m，连续 trap-only 刺毯允许 2.6–4m，
 *   被跳台覆盖的刺毯距跳台 4–12m；gem 之间 ≥2.4m，可贴近其他事件；
 * - 每排门三选一且至少 1 个成长选项；hazard 至少一条可通过道（空道 / 可斩敌群 / 跳台覆盖），
 *   三路全 trap 必须被跳台覆盖；跳台车道合法且 gems>0，跳台间隔 ≥24m；
 * - 普通段 2–4 排门、2–4 排 hazard、0–2 个跳台、至少 1 条含 ≥3 个 gem 事件的宝石线，
 *   同大关 5 段至少 3 种不同事件类型签名且相邻不同；
 * - 沿“每次选收益最高的门、能斩就斩”的贪心最优路线，最终等级能击败 Boss。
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
    if (segment.isBoss ? segment.length !== BOSS_LENGTH : segment.length < 220 || segment.length > 290) {
      issues.push(`${tag}：段长越界（${segment.length}）`);
    }
    const sorted = [...segment.events].sort((a, b) => a.d - b.d);
    if (sorted.length !== segment.events.length) issues.push(`${tag}：事件存在重复距离`);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].d <= sorted[i - 1].d) issues.push(`${tag}：事件未按距离严格递增`);
    }
    if (!segment.isBoss) normalSignatures.push(segment.events.map((ev) => ev.kind).join('|'));

    const jumps = sorted.filter((ev): ev is Extract<TrackEvent, { kind: 'jump' }> => ev.kind === 'jump');
    let gateRows = 0;
    let hazardRows = 0;
    let previousD = 0;
    let previousStructural: TrackEvent | null = null;
    let previousGemD = -Infinity;
    let trail = 0;
    let longestTrail = 0;

    for (let index = 0; index < sorted.length; index += 1) {
      const event = sorted[index];
      if (event.d < 0 || event.d > limitD) {
        issues.push(`${tag}：事件 ${event.id} 超出合法范围 [0, ${limitD}]（d=${event.d}）`);
      }
      if (event.d <= previousD) issues.push(`${tag}：事件 ${event.id} 与前一事件距离重复`);
      previousD = event.d;

      if (event.kind === 'gem') {
        if (!validLane(event.lane)) issues.push(`${tag}：宝石 ${event.id} 车道非法`);
        if (!(event.amount > 0)) issues.push(`${tag}：宝石数量非法`);
        if (event.d - previousGemD < 2.4) issues.push(`${tag}：宝石 ${event.id} 与上一颗间距不足 2.4m`);
        trail = event.d - previousGemD <= 4.0 ? trail + 1 : 1;
        longestTrail = Math.max(longestTrail, trail);
        previousGemD = event.d;
        continue;
      }

      if (previousStructural) {
        const gap = event.d - previousStructural.d;
        const carpetPair =
          previousStructural.kind === 'hazard' &&
          event.kind === 'hazard' &&
          isTrapOnlyHazard(previousStructural.slots) &&
          isTrapOnlyHazard(event.slots) &&
          gap >= 2.6 &&
          gap <= 4.0;
        const jumpCovered =
          previousStructural.kind === 'jump' &&
          event.kind === 'hazard' &&
          gap >= 4 &&
          gap <= 12 &&
          isTrapOnlyHazard(event.slots);
        const minGap =
          previousStructural.kind === 'jump' && event.kind === 'jump' ? 24 : 12;
        if (!carpetPair && !jumpCovered && gap < minGap) {
          issues.push(`${tag}：事件 ${event.id} 与 ${previousStructural.id} 间距不足 ${minGap}m（${gap}m）`);
        }
      }
      previousStructural = event;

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
      } else if (event.kind === 'hazard') {
        hazardRows += 1;
        if (event.slots.length !== 3) issues.push(`${tag}：hazard 没有覆盖三条道`);
        const occupied = event.slots.filter((slot) => slot !== null).length;
        const trapOnly = isTrapOnlyHazard(event.slots);
        const jumpCover = jumps.some(
          (jump) =>
            event.d - jump.d >= 4 &&
            event.d - jump.d <= 12 &&
            trapOnly &&
            validLane(jump.lane),
        );
        const passable =
          jumpCover ||
          event.slots.some((slot) => slot === null || (slot.kind === 'enemy' && level >= slot.level));
        if (occupied >= 3 && !jumpCover) issues.push(`${tag}：三条道全被堵死且无跳台覆盖`);
        if (!passable) issues.push(`${tag}：没有可通过的路线（等级 ${level}）`);
        let best = level;
        for (const slot of event.slots) {
          if (!slot) continue;
          if (slot.kind === 'enemy') {
            if (slot.level < 1 || slot.count < 1 || slot.count > ENEMY_COUNT_MAX) {
              issues.push(`${tag}：敌群数值越界`);
            }
            if (level >= slot.level) best = Math.max(best, killEnemyLevel(level, slot.level));
          }
        }
        level = best;
      } else if (event.kind === 'jump') {
        if (!validLane(event.lane)) issues.push(`${tag}：跳台车道非法`);
        if (!(event.gems > 0)) issues.push(`${tag}：跳台宝石数量非法`);
      } else {
        bossLevel = event.level;
        maxLevelAtBoss = level;
        if (level < event.level) {
          issues.push(`第 ${stage} 关：Boss 等级 ${event.level} 高于可达等级 ${level}`);
        }
      }
    }

    if (jumps.length > 2) issues.push(`${tag}：跳台数量 ${jumps.length} 超过 2`);
    if (longestTrail < 3) issues.push(`${tag}：缺少 ≥3 个 gem 事件的宝石线`);
    if (!segment.isBoss) {
      if (gateRows < 2 || gateRows > 4) issues.push(`${tag}：门排数 ${gateRows} 不在 2–4`);
      if (hazardRows < 2 || hazardRows > 4) issues.push(`${tag}：障碍排数 ${hazardRows} 不在 2–4`);
    }
  }

  if (new Set(normalSignatures).size < 3) issues.push(`第 ${stage} 关：5 个普通段布局差异不足 3 种`);
  for (let i = 1; i < normalSignatures.length; i += 1) {
    if (normalSignatures[i] === normalSignatures[i - 1]) {
      issues.push(`第 ${stage} 关：第 ${i} 与第 ${i + 1} 段布局完全相同`);
    }
  }

  return { ok: issues.length === 0, issues, bossLevel, maxLevelAtBoss };
}

/* ------------------------------------------------------------------ */
/* 外观与商店数据                                                      */
/* ------------------------------------------------------------------ */

export type ThemeId = 'skyport' | 'sunset' | 'jade';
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
    name: '棱晶游侠',
    desc: '珍珠白与淡紫陶瓷甲配极光青护目镜，月光下最轻盈的星旅者。',
    price: 0,
    body: 0xf7f4ff,
    emissive: 0xc9b8ff,
    cape: 0xc9b8ff,
    scarf: 0x5cf2e0,
    mask: 0x1b2a6b,
    trim: 0x5cf2e0,
  },
  {
    id: 'coral',
    name: '蜜桃星使',
    desc: '蜜桃珊瑚陶瓷甲配瓷奶油披肩与暖金护目镜，像一颗落进星海的糖。',
    price: 80,
    body: 0xff9f8a,
    emissive: 0xff7ac8,
    cape: 0xfff2dd,
    scarf: 0xffd36e,
    mask: 0x34246e,
    trim: 0xffd36e,
  },
  {
    id: 'mint',
    name: '薄荷晶客',
    desc: '薄荷釉青陶瓷甲配极光青飘带，清冽得像掠过玻璃星港的风。',
    price: 150,
    body: 0xa8ffe8,
    emissive: 0x5cf2e0,
    cape: 0x5cf2e0,
    scarf: 0xc9b8ff,
    mask: 0x1b2a6b,
    trim: 0x5cf2e0,
  },
  {
    id: 'royal',
    name: '暮星领主',
    desc: '淡紫陶瓷甲配棱镜粉披肩与暖金星徽，暮色里最耀眼的一抹星辉。',
    price: 220,
    body: 0xc9b8ff,
    emissive: 0x8a6bff,
    cape: 0xff7ac8,
    scarf: 0x5cf2e0,
    mask: 0x231a3f,
    trim: 0xffd36e,
  },
  {
    id: 'sakura',
    name: '樱晶剑客',
    desc: '通关解锁：樱粉珍珠陶瓷甲与奶油披肩，刃光如星屑落樱。',
    price: 0,
    unlockOnly: true,
    body: 0xffd2e6,
    emissive: 0xff7ac8,
    cape: 0xfff2dd,
    scarf: 0xff9f8a,
    mask: 0x34246e,
    trim: 0xff7ac8,
  },
  {
    id: 'aurora',
    name: '极光星刃',
    desc: '通关解锁：极光青陶瓷甲与淡紫星辉披风，随身流转双色星轨。',
    price: 0,
    unlockOnly: true,
    body: 0x5cf2e0,
    emissive: 0xa8ffe8,
    cape: 0xc9b8ff,
    scarf: 0xff7ac8,
    mask: 0x1b2a6b,
    trim: 0xff7ac8,
  },
];

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'twin',
    name: '棱镜双刃',
    desc: '一对半透明月牙双刃，青绿渐变到棱镜粉，暖金护手轻巧顺手。',
    price: 0,
    shape: 'twin',
    blade: 0xf7f4ff,
    edge: 0xa8ffe8,
    glow: 0x5cf2e0,
  },
  {
    id: 'long',
    name: '流光长刃',
    desc: '加长奶油金月牙刃，暖金到蜜桃珊瑚渐变，斩击拉出长长星痕。',
    price: 100,
    shape: 'long',
    blade: 0xfff2dd,
    edge: 0xffd36e,
    glow: 0xff9f8a,
  },
  {
    id: 'nova',
    name: '星云晶刃',
    desc: '淡紫到极光青的星芒晶刃，挥动时迸出棱镜粉星屑。',
    price: 180,
    shape: 'nova',
    blade: 0xf7f4ff,
    edge: 0xff7ac8,
    glow: 0xff7ac8,
  },
];

export const THEMES: readonly ThemeDef[] = [
  {
    id: 'skyport',
    name: '极光云港',
    desc: '深靛极光夜空、珍珠瓷赛道与浮空玻璃港，星灯和水晶灌木一路闪耀。',
    price: 0,
    skyTop: 0x1b2a6b,
    skyMid: 0x34246e,
    skyHorizon: 0xff9f8a,
    skyBottom: 0xa8ffe8,
    fog: 0xd8d4ff,
    fogNear: 56,
    fogFar: 150,
    road: 0xfff2dd,
    shoulder: 0xc9b8ff,
    laneLine: 0x5cf2e0,
    arrow: 0xff7ac8,
    edge: 0x5cf2e0,
    accent: 0x5cf2e0,
    accent2: 0xffd36e,
    ground: 0x5f6fd8,
    silhouette: [0x4a4bb8, 0x7a5fd8, 0x2f358f],
    prop: [0xfff2dd, 0x5cf2e0, 0xff7ac8],
    cloud: 0xf7f4ff,
    sun: 0xfff2dd,
    sunGlow: 0xffd36e,
    hemiSky: 0xd8e4ff,
    hemiGround: 0x4a4b9a,
    sunColor: 0xfff4e0,
    sunIntensity: 2.2,
  },
  {
    id: 'sunset',
    name: '琥珀暮谷',
    desc: '暮紫到暖金的夕阳天空、奶油蜜桃赛道与琥珀水晶峡谷，天灯在暮色里升起。',
    price: 120,
    skyTop: 0x34246e,
    skyMid: 0x8a3f8a,
    skyHorizon: 0xffd36e,
    skyBottom: 0xff9f8a,
    fog: 0xffd9b8,
    fogNear: 54,
    fogFar: 146,
    road: 0xfff0d8,
    shoulder: 0xffb98a,
    laneLine: 0xffd36e,
    arrow: 0xff7ac8,
    edge: 0xff9f8a,
    accent: 0xff9f8a,
    accent2: 0xffd36e,
    ground: 0xd98a78,
    silhouette: [0x6e2f6e, 0xa8456a, 0x4a2460],
    prop: [0xfff2dd, 0xffd36e, 0xff9f8a],
    cloud: 0xffe4d4,
    sun: 0xfff2c8,
    sunGlow: 0xffb45a,
    hemiSky: 0xffe2cc,
    hemiGround: 0x7a3a5a,
    sunColor: 0xffd9a0,
    sunIntensity: 2.3,
  },
  {
    id: 'jade',
    name: '萤光翠涧',
    desc: '深青到薄荷的夜涧、象牙白赛道与水晶莲池，发光蘑菇和瀑布光带在雾里摇曳。',
    price: 200,
    skyTop: 0x0e2a5a,
    skyMid: 0x124a7a,
    skyHorizon: 0xa8ffe8,
    skyBottom: 0x5cf2e0,
    fog: 0xc8fff0,
    fogNear: 54,
    fogFar: 148,
    road: 0xf4fffb,
    shoulder: 0xa8ffe8,
    laneLine: 0x5cf2e0,
    arrow: 0x5cf2e0,
    edge: 0x5cf2e0,
    accent: 0x5cf2e0,
    accent2: 0xffd36e,
    ground: 0x1f9a8a,
    silhouette: [0x145a72, 0x1f8a8a, 0x0f4458],
    prop: [0xf7f4ff, 0xa8ffe8, 0xff7ac8],
    cloud: 0xf0fff8,
    sun: 0xf2ffe0,
    sunGlow: 0x9ff7e4,
    hemiSky: 0xc8fff2,
    hemiGround: 0x1a4a5a,
    sunColor: 0xd8fff2,
    sunIntensity: 2.0,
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
  themes: THEMES.map((theme) => ({
    id: theme.id,
    name: theme.name,
    desc: theme.desc,
    price: theme.price,
    unlockOnly: false,
    swatch: [hexColor(theme.skyTop), hexColor(theme.skyHorizon), hexColor(theme.road), hexColor(theme.accent)],
  })),
};

/* ------------------------------------------------------------------ */
/* 存档与商店逻辑                                                      */
/* ------------------------------------------------------------------ */

export interface SaveData {
  gems: number;
  skin: string;
  weapon: string;
  theme: string;
  owned: {
    skins: string[];
    weapons: string[];
    themes: string[];
  };
  tutorialSeen: boolean;
  muted: boolean;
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
    owned: {
      skins: ['azure'],
      weapons: ['twin'],
      themes: ['skyport'],
    },
    tutorialSeen: false,
    muted: false,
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

  return {
    gems: Math.max(0, Math.min(MAX_LEVEL, Math.floor(gemsRaw))),
    skin,
    weapon,
    theme,
    owned,
    tutorialSeen: data.tutorialSeen === true,
    muted: data.muted === true,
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
  else save.theme = id;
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
