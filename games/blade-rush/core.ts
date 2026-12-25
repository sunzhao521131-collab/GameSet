/**
 * 双刃冲锋的纯逻辑层：不依赖 three.js，也不碰 DOM（localStorage 通过参数注入）。
 * 关卡生成是确定性的：同一个 stage / round 永远得到同一组事件，方便离线校验和复现。
 */

export const LANE_WIDTH = 2.3;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_HALF_WIDTH = 4.2;

export const ROUNDS_PER_STAGE = 5;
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
export const ENEMY_COUNT_MIN = 8;
export const ENEMY_COUNT_MAX = 9;
export const ENEMY_COLUMN_SPACING = 1.15;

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

function roundGateRows(stage: number, roundIndex: number): GateTuple[] {
  const scale = stageScaleFor(stage);
  const base = BASE_GATE_ADD[roundIndex] * scale;
  const small = Math.max(1, Math.round(base));
  const mid = Math.max(1, Math.round(base * 2.5));
  const large = Math.max(1, Math.round(base * 4));
  const medium = Math.max(1, Math.round(base * 1.5));
  const triple = (stage + roundIndex) % 3 === 1;

  return [
    // 第一排：小额加成 / ×2 / 少量宝石
    [gateAdd(small), gateMult(2), gateGems(5)],
    // 第二排：中额加成 / ×2 / 中量宝石
    [gateAdd(mid), gateMult(2), gateGems(8)],
    // 第三排：中额加成 / 偶尔 ×3 / 中量宝石
    [gateAdd(medium), gateMult(triple ? 3 : 2), gateGems(6)],
    // 第四排：大额加成 / ×2 / 大量宝石
    [gateAdd(large), gateMult(2), gateGems(10)],
  ];
}

function bossGateRows(stage: number): GateTuple[] {
  const scale = stageScaleFor(stage);
  const base = BASE_GATE_ADD[BASE_GATE_ADD.length - 1] * scale;
  return [
    [gateAdd(base), gateMult(2), gateGems(6)],
    [gateAdd(base * 2.5), gateMult(3), gateGems(10)],
    [gateAdd(base * 4), gateMult(2), gateGems(12)],
  ];
}

function hazardRow(
  enemyLane: number,
  enemyLevel: number,
  enemyCount: number,
  trapLane: number | null,
): HazardTuple {
  const slots: HazardTuple = [null, null, null];
  slots[clampLane(enemyLane)] = {
    kind: 'enemy',
    level: Math.max(1, Math.round(enemyLevel)),
    count: clamp(Math.round(enemyCount), 1, ENEMY_COUNT_MAX),
  };
  if (trapLane !== null && trapLane !== enemyLane) {
    slots[clampLane(trapLane)] = { kind: 'trap', level: 0, count: 0 };
  }
  return slots;
}

function normalSegment(stage: number, round: number): Segment {
  const roundIndex = round - 1;
  const rng = mulberry32(hashSeed(stage * 97 + 13, round * 131 + 7));
  const scale = stageScaleFor(stage);
  const baseEnemy = BASE_ENEMY_LEVELS[roundIndex] * scale;
  const gates = roundGateRows(stage, roundIndex);

  const h1Lane = Math.floor(rng() * 3);
  const h1Level = Math.max(1, Math.round(baseEnemy * (0.9 + rng() * 0.2)));
  const h1Count = ENEMY_COUNT_MIN + Math.floor(rng() * 2);

  const h2EnemyLane = Math.floor(rng() * 3);
  const trapLane = (h2EnemyLane + 1 + Math.floor(rng() * 2)) % 3;
  const h2Level = Math.max(1, Math.round(baseEnemy * (0.9 + rng() * 0.2)));
  const h2Count = ENEMY_COUNT_MAX;

  const gem1Lane = clampLane(Math.floor(rng() * 3));
  const gem2Lane = clampLane(Math.floor(rng() * 3));

  // paired：跳台位于 d=93 陷阱道前方 7m，踩台飞越 d=100 陷阱（93 + 14 = 107 覆盖）；
  // solo：d=100 只留敌群、不生成陷阱，跳台从两条非敌群车道中选出，成为独立奖励型跳台。
  const layout = jumpLayoutFor(stage, round);
  // 额外 rng 调用放在宝石之后，不改变既有敌人等级/数量与宝石车道的随机序列
  const jumpLane =
    layout === 'solo' ? clampLane((h2EnemyLane + 1 + Math.floor(rng() * 2)) % 3) : clampLane(trapLane);
  const h2TrapLane = layout === 'solo' ? null : trapLane;

  let id = 0;
  const events: TrackEvent[] = [
    { id: ++id, kind: 'gate', d: 16, gates: gates[0], resolved: false },
    { id: ++id, kind: 'hazard', d: 44, slots: hazardRow(h1Lane, h1Level, h1Count, null), resolved: false },
    { id: ++id, kind: 'gate', d: 72, gates: gates[1], resolved: false },
    { id: ++id, kind: 'jump', d: JUMP_PAD_D, lane: jumpLane, gems: JUMP_GEM_REWARD, resolved: false },
    { id: ++id, kind: 'hazard', d: 100, slots: hazardRow(h2EnemyLane, h2Level, h2Count, h2TrapLane), resolved: false },
    { id: ++id, kind: 'gem', d: 128, lane: gem1Lane, amount: GEM_PICKUP, resolved: false },
    { id: ++id, kind: 'gate', d: 156, gates: gates[2], resolved: false },
    { id: ++id, kind: 'gem', d: 184, lane: gem2Lane, amount: GEM_PICKUP, resolved: false },
    { id: ++id, kind: 'gate', d: 212, gates: gates[3], resolved: false },
  ];

  return { stage, round, isBoss: false, length: ROUND_LENGTH, events };
}

function bossSegment(stage: number): Segment {
  const gates = bossGateRows(stage);
  const bossLevel = Math.max(1, Math.round(BOSS_BASE_LEVEL * stageScaleFor(stage)));
  let id = 0;
  const events: TrackEvent[] = [
    { id: ++id, kind: 'gate', d: 10, gates: gates[0], resolved: false },
    { id: ++id, kind: 'gate', d: 24, gates: gates[1], resolved: false },
    { id: ++id, kind: 'gate', d: 38, gates: gates[2], resolved: false },
    { id: ++id, kind: 'boss', d: BOSS_TRIGGER_D, level: bossLevel, resolved: false },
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

/**
 * 校验一关是否公平、可通关：
 * - 新大关开始时等级重置为 stageStartLevel(stage)，段间连续累计（普通小关 1..5 与 Boss 段共享等级）；
 * - 事件间距 ≥ 10m，且不越过段尾；
 * - 每排门都有成长选项（加值或倍率）；
 * - 每排敌人/陷阱至少留一条安全道，或存在一条等级足够的可通过道；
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

  for (const segment of segments) {
    const sorted = [...segment.events].sort((a, b) => a.d - b.d);
    let previousD = 0;
    let gateRows = 0;
    let hazardRows = 0;

    for (let index = 0; index < sorted.length; index += 1) {
      const event = sorted[index];
      if (event.kind === 'jump') {
        // 跳台可插在门与障碍排之间（d=93），不参与 10m 间距与门/障碍排数统计
        if (event.d > segment.length - 4) {
          issues.push(`第 ${stage} 关第 ${segment.round} 段：事件 ${event.id} 超过段尾`);
        }
        if (event.lane !== 0 && event.lane !== 1 && event.lane !== 2) {
          issues.push(`第 ${stage} 关第 ${segment.round} 段：跳台车道非法`);
        }
        if (!(event.gems > 0)) {
          issues.push(`第 ${stage} 关第 ${segment.round} 段：跳台宝石数量非法`);
        }
        continue;
      }
      if (index > 0 && event.d - previousD < 10) {
        issues.push(`第 ${stage} 关第 ${segment.round} 段：事件 ${event.id} 间距不足 10m`);
      }
      if (event.d > segment.length - 4) {
        issues.push(`第 ${stage} 关第 ${segment.round} 段：事件 ${event.id} 超过段尾`);
      }
      previousD = event.d;

      if (event.kind === 'gate') {
        gateRows += 1;
        if (event.gates.length !== 3) issues.push(`第 ${stage} 关第 ${segment.round} 段：门没有覆盖三条道`);
        let best = level;
        let hasGrowth = false;
        for (const gate of event.gates) {
          if (gate.effect.kind === 'add' || gate.effect.kind === 'mult') hasGrowth = true;
          best = Math.max(best, applyGateEffect(level, gate.effect));
        }
        if (!hasGrowth) issues.push(`第 ${stage} 关第 ${segment.round} 段：门排缺少成长选择`);
        level = best;
      } else if (event.kind === 'hazard') {
        hazardRows += 1;
        const occupied = event.slots.filter((slot) => slot !== null).length;
        const passable = event.slots.some(
          (slot) => slot === null || (slot.kind === 'enemy' && level >= slot.level),
        );
        if (occupied >= 3) issues.push(`第 ${stage} 关第 ${segment.round} 段：三条道全被堵死`);
        if (!passable) issues.push(`第 ${stage} 关第 ${segment.round} 段：没有可通过的路线（等级 ${level}）`);
        let best = level;
        for (const slot of event.slots) {
          if (!slot) continue;
          if (slot.kind === 'enemy') {
            if (slot.level < 1 || slot.count < 1 || slot.count > ENEMY_COUNT_MAX) {
              issues.push(`第 ${stage} 关第 ${segment.round} 段：敌群数值越界`);
            }
            if (level >= slot.level) best = Math.max(best, killEnemyLevel(level, slot.level));
          }
        }
        level = best;
      } else if (event.kind === 'gem') {
        if (event.amount <= 0) issues.push(`第 ${stage} 关第 ${segment.round} 段：宝石数量非法`);
      } else {
        bossLevel = event.level;
        maxLevelAtBoss = level;
        if (level < event.level) {
          issues.push(`第 ${stage} 关：Boss 等级 ${event.level} 高于可达等级 ${level}`);
        }
      }
    }

    if (!segment.isBoss && (gateRows !== 4 || hazardRows !== 2)) {
      issues.push(`第 ${stage} 关第 ${segment.round} 段：门/障碍排数不是 4 + 2`);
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
    name: '晴空行者',
    desc: '亮面晴空蓝身躯配云白披风，干净又轻快。',
    price: 0,
    body: 0x3d8bff,
    emissive: 0x1746c8,
    cape: 0x74dcff,
    scarf: 0xffd166,
    mask: 0x12275e,
    trim: 0xa8f0ff,
  },
  {
    id: 'coral',
    name: '赤霞游侠',
    desc: '亮面珊瑚橙身躯配落日金围巾，跑起来像一团晚霞。',
    price: 80,
    body: 0xff7657,
    emissive: 0xa82a1e,
    cape: 0xffc46b,
    scarf: 0xfff0c8,
    mask: 0x5a1b2c,
    trim: 0xffe08a,
  },
  {
    id: 'mint',
    name: '碧晶剑客',
    desc: '亮面薄荷青身躯配紫晶围巾，清冽得像山涧里的风。',
    price: 150,
    body: 0x34d6ad,
    emissive: 0x0c7a68,
    cape: 0xb8ffea,
    scarf: 0x9b8cff,
    mask: 0x0e3d4a,
    trim: 0xe8fff8,
  },
  {
    id: 'royal',
    name: '星夜刃主',
    desc: '亮面暮紫身躯配霓虹粉披风，夜跑时最亮的那道刃光。',
    price: 220,
    body: 0x8a6bff,
    emissive: 0x3d1ca8,
    cape: 0xff7ad9,
    scarf: 0x66f0ff,
    mask: 0x1b1142,
    trim: 0xffe08a,
  },
  {
    id: 'sakura',
    name: '绯樱剑客',
    desc: '通关解锁：亮面绯樱粉身躯与花瓣披风，刃光如落樱。',
    price: 0,
    unlockOnly: true,
    body: 0xff7fb2,
    emissive: 0xa82a64,
    cape: 0xffd0e4,
    scarf: 0xffe08a,
    mask: 0x5a1238,
    trim: 0xfff0f6,
  },
  {
    id: 'aurora',
    name: '极光刃使',
    desc: '通关解锁：亮面极光青身躯与星辉披风。',
    price: 0,
    unlockOnly: true,
    body: 0x4fe0e8,
    emissive: 0x1a6f9a,
    cape: 0xa98cff,
    scarf: 0xff9ce0,
    mask: 0x101a54,
    trim: 0x8ff7ff,
  },
];

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'twin',
    name: '双月弯刃',
    desc: '一对青白弯月短刃，轻巧顺手，斩击弧光清亮。',
    price: 0,
    shape: 'twin',
    blade: 0xe8fbff,
    edge: 0x6fe4ff,
    glow: 0x35c8ff,
  },
  {
    id: 'long',
    name: '长虹双刃',
    desc: '加长金色双刃，刃光拖得更远，像两道金色长虹。',
    price: 100,
    shape: 'long',
    blade: 0xfff3c4,
    edge: 0xffc04a,
    glow: 0xff9a2e,
  },
  {
    id: 'nova',
    name: '星辉晶刃',
    desc: '紫粉锯齿晶刃，斩击时迸出星屑般的霓虹光。',
    price: 180,
    shape: 'nova',
    blade: 0xffe0fb,
    edge: 0xff7ad9,
    glow: 0xc06bff,
  },
];

export const THEMES: readonly ThemeDef[] = [
  {
    id: 'skyport',
    name: '晴空港',
    desc: '亮青蓝天空、奶白赛道与青蓝纸雕城市，海风从耳边掠过。',
    price: 0,
    skyTop: 0x1f8fff,
    skyMid: 0x67ccff,
    skyHorizon: 0xe8fbff,
    skyBottom: 0x9fe6ff,
    fog: 0xd9f5ff,
    fogNear: 56,
    fogFar: 150,
    road: 0xf2fbff,
    shoulder: 0xbfefff,
    laneLine: 0x7fd4f5,
    arrow: 0x3cc9ff,
    edge: 0x1fb8ff,
    accent: 0x24c8ff,
    accent2: 0xffe066,
    ground: 0x7fd9f5,
    silhouette: [0x3f8fe0, 0x59b6f0, 0x2f73c8],
    prop: [0xe6f8ff, 0x9fe8ff, 0x5fc8f5],
    cloud: 0xffffff,
    sun: 0xfff6c8,
    sunGlow: 0xffe27a,
    hemiSky: 0xd8f4ff,
    hemiGround: 0x4f8fb8,
    sunColor: 0xfff3d6,
    sunIntensity: 2.2,
  },
  {
    id: 'sunset',
    name: '赤霞谷',
    desc: '桃橙天空、奶油赛道与赤褐台地，暖阳把影子拉得很长。',
    price: 120,
    skyTop: 0xff5f5a,
    skyMid: 0xff9a5f,
    skyHorizon: 0xffe0a6,
    skyBottom: 0xffb877,
    fog: 0xffd7a3,
    fogNear: 54,
    fogFar: 146,
    road: 0xfff1d4,
    shoulder: 0xffc58a,
    laneLine: 0xffb36b,
    arrow: 0xff7a3d,
    edge: 0xff5f3a,
    accent: 0xff8a3d,
    accent2: 0xffe36e,
    ground: 0xe98f58,
    silhouette: [0xc24f3a, 0xe26a45, 0x9c3c34],
    prop: [0xffd7a0, 0xf28b52, 0xc95a3c],
    cloud: 0xfff1dc,
    sun: 0xfff4c2,
    sunGlow: 0xffb347,
    hemiSky: 0xffe6cf,
    hemiGround: 0x8a4030,
    sunColor: 0xffd9a0,
    sunIntensity: 2.3,
  },
  {
    id: 'jade',
    name: '碧晶涧',
    desc: '薄荷青与靛蓝暮色、淡紫赛道，水晶柱和拱桥在雾里发光。',
    price: 200,
    skyTop: 0x272c7e,
    skyMid: 0x4f58bd,
    skyHorizon: 0xa6f2e2,
    skyBottom: 0x6bc9c4,
    fog: 0xa2e6de,
    fogNear: 54,
    fogFar: 148,
    road: 0xe4ddff,
    shoulder: 0xbcb0f0,
    laneLine: 0xb7a6ff,
    arrow: 0x7cf5df,
    edge: 0x5ef2d6,
    accent: 0x5ef2d6,
    accent2: 0xc9a8ff,
    ground: 0x4652ac,
    silhouette: [0x303a8f, 0x4a55b8, 0x6d6fd6],
    prop: [0x9ff7e4, 0xc9b8ff, 0x7f8fe8],
    cloud: 0xe8fff8,
    sun: 0xf2ffe0,
    sunGlow: 0x9ff7e4,
    hemiSky: 0xbff5ec,
    hemiGround: 0x2a2f6a,
    sunColor: 0xd8fff2,
    sunIntensity: 1.9,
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
