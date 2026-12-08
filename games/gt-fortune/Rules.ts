/**
 * 规则和数值：车辆目录、门的运算、路书生成、存档。
 * 这个文件不碰 three.js 和 DOM，方便单独调数值。
 */

export const RUN_LENGTH = 1500;
/** 车道中心的 x 坐标（从左到右） */
export const LANE_X = [-4.8, -1.6, 1.6, 4.8] as const;
/** 路面半宽 */
export const ROAD_HALF = 7.0;
/** 车身中心能到的最外侧 */
export const PLAYER_LIMIT = 6.0;
/** 车身半宽，用来判定门和车流的碰撞 */
export const CAR_HALF_WIDTH = 0.85;

export type UpgradeKey = 'engine' | 'chassis' | 'fortune';

export type MapId = 'desert' | 'candy' | 'neon';

export interface MapDef {
  readonly id: MapId;
  readonly name: string;
  readonly blurb: string;
}

/** 三套地图主题：玩法和路书完全一致，只换场景氛围 */
export const MAPS: readonly MapDef[] = [
  { id: 'desert', name: '晴朗沙漠', blurb: '粉彩沙丘 · 笑脸太阳' },
  { id: 'candy', name: '糖果乐园', blurb: '棉花糖 · 棒棒糖' },
  { id: 'neon', name: '霓虹夜城', blurb: '赛博夜色 · 灯牌' },
];

export function mapById(id: string): MapDef {
  return MAPS.find((map) => map.id === id) ?? MAPS[0];
}

export interface UpgradeDef {
  readonly key: UpgradeKey;
  readonly name: string;
  readonly blurb: string;
  /** 买下一级的价格，长度就是最大等级 */
  readonly costs: readonly number[];
}

export const UPGRADES: readonly UpgradeDef[] = [
  { key: 'engine', name: '引擎', blurb: '极速 +4%/级', costs: [30_000, 120_000, 480_000] },
  { key: 'chassis', name: '底盘', blurb: '转向 +10%/级', costs: [25_000, 100_000, 400_000] },
  { key: 'fortune', name: '财运', blurb: '开局身价 +6%/级', costs: [50_000, 200_000, 800_000] },
];

export type BodyStyle = 'hatch' | 'coupe' | 'super' | 'hyper';

export interface CarDef {
  readonly id: string;
  readonly name: string;
  readonly tier: number;
  readonly baseValue: number;
  /** 米每秒 */
  readonly speed: number;
  readonly body: BodyStyle;
  readonly paint: number;
  readonly accent: number;
  readonly blurb: string;
}

/** 8 辆收藏车。第一辆是永远保留的旧车。 */
export const CARS: readonly CarDef[] = [
  {
    id: 'starter',
    name: '小破车',
    tier: 1,
    baseValue: 10_000,
    speed: 30,
    body: 'hatch',
    paint: 0x8a5a3c,
    accent: 0xc7a27a,
    blurb: '陪了你十年的旧车，引擎还能吼两声。',
  },
  {
    id: 'street',
    name: '街霸',
    tier: 2,
    baseValue: 50_000,
    speed: 33,
    body: 'coupe',
    paint: 0xf2b632,
    accent: 0x2b2b33,
    blurb: '街头发动机，红绿灯起步从不吃亏。',
  },
  {
    id: 'gale',
    name: '疾风',
    tier: 3,
    baseValue: 150_000,
    speed: 36,
    body: 'coupe',
    paint: 0x22b8d6,
    accent: 0xe8f7ff,
    blurb: '轻量化车身，过门像一阵风。',
  },
  {
    id: 'blaze',
    name: '烈焰',
    tier: 4,
    baseValue: 400_000,
    speed: 39,
    body: 'super',
    paint: 0xe2402f,
    accent: 0xffd45c,
    blurb: 'V8 的怒吼，后视镜里只剩你的尾灯。',
  },
  {
    id: 'thunder',
    name: '雷霆',
    tier: 5,
    baseValue: 1_000_000,
    speed: 42,
    body: 'super',
    paint: 0x7c5cff,
    accent: 0x22d3ee,
    blurb: '电控四驱，出弯就是一道紫光。',
  },
  {
    id: 'phantom',
    name: '幻影',
    tier: 6,
    baseValue: 2_500_000,
    speed: 45,
    body: 'hyper',
    paint: 0x3a4066,
    accent: 0x8fe8ff,
    blurb: '安静得像影子，快得只剩下影子。',
  },
  {
    id: 'starlord',
    name: '星爵',
    tier: 7,
    baseValue: 6_000_000,
    speed: 48,
    body: 'hyper',
    paint: 0xf2f0e8,
    accent: 0xd8b25c,
    blurb: '白色礼服配金线，车库里最贵的一盏灯。',
  },
  {
    id: 'apocalypse',
    name: '天启',
    tier: 8,
    baseValue: 15_000_000,
    speed: 51,
    body: 'hyper',
    paint: 0x17181c,
    accent: 0xffb020,
    blurb: '公路尽头的那台车，传说只留给集齐车库的人。',
  },
];

export const STARTER_ID = 'starter';

export function carById(id: string): CarDef {
  return CARS.find((car) => car.id === id) ?? CARS[0];
}

export type GateTone = 'good' | 'bad';
export type GateKind = 'mul' | 'add' | 'sub' | 'flat';

export interface GateOp {
  readonly kind: GateKind;
  /** 乘到身价上的倍率；flat 固定为 1 */
  readonly factor: number;
  /** flat 的金额变化，其它为 0 */
  readonly delta: number;
  readonly label: string;
  readonly tone: GateTone;
}

export interface GatePlan {
  readonly distance: number;
  /** 左门所在车道；wide 时是左边那条车道 */
  readonly laneA: number;
  /** 右门所在车道；wide 时为 -1 */
  readonly laneB: number;
  readonly opA: GateOp;
  readonly opB: GateOp | null;
  readonly wide: boolean;
}

export interface PickupPlan {
  readonly distance: number;
  readonly lane: number;
}

export interface TrafficPlan {
  readonly distance: number;
  readonly lane: number;
  /** 相对玩家速度的比例，0.35–0.6 */
  readonly slowFactor: number;
  readonly kind: 'van' | 'truck';
}

export interface RunPlan {
  readonly gates: readonly GatePlan[];
  readonly pickups: readonly PickupPlan[];
  readonly traffic: readonly TrafficPlan[];
}

const trim = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
};

function mulOp(factor: number): GateOp {
  return { kind: 'mul', factor, delta: 0, label: `×${trim(factor)}`, tone: factor >= 1 ? 'good' : 'bad' };
}

function divOp(divisor: number): GateOp {
  return { kind: 'mul', factor: 1 / divisor, delta: 0, label: `÷${trim(divisor)}`, tone: 'bad' };
}

function addOp(percent: number): GateOp {
  return { kind: 'add', factor: 1 + percent, delta: 0, label: `+${Math.round(percent * 100)}%`, tone: 'good' };
}

function subOp(percent: number): GateOp {
  return { kind: 'sub', factor: 1 - percent, delta: 0, label: `−${Math.round(percent * 100)}%`, tone: 'bad' };
}

function flatOp(delta: number): GateOp {
  return {
    kind: 'flat',
    factor: 1,
    delta,
    label: `${delta >= 0 ? '+' : '−'}$${formatCompact(Math.abs(delta))}`,
    tone: delta >= 0 ? 'good' : 'bad',
  };
}

/** 身价取整：数值越大，保留的有效位数越少，HUD 上好读 */
export function roundMoney(value: number): number {
  const safe = Math.max(0, value);
  if (safe < 10_000) return Math.max(100, Math.round(safe / 100) * 100);
  if (safe < 1_000_000) return Math.round(safe / 1_000) * 1_000;
  if (safe < 10_000_000) return Math.round(safe / 10_000) * 10_000;
  return Math.round(safe / 100_000) * 100_000;
}

export function applyGate(value: number, op: GateOp): number {
  const next = op.kind === 'flat' ? value + op.delta : value * op.factor;
  return Math.max(100, roundMoney(next));
}

/** 身价的短格式：$950、$12.4K、$1.25M */
export function formatMoney(value: number): string {
  return `$${formatCompact(value)}`;
}

export function formatCompact(value: number): string {
  const safe = Math.max(0, value);
  if (safe >= 1_000_000) {
    const millions = safe / 1_000_000;
    return `${trimDigits(millions, millions >= 10 ? 1 : 2)}M`;
  }
  if (safe >= 1_000) {
    const thousands = safe / 1_000;
    return `${trimDigits(thousands, thousands >= 100 ? 0 : 1)}K`;
  }
  return String(Math.round(safe));
}

function trimDigits(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
}

/** 现金用整数显示，避免 HUD 上出现 $12.3K 和 $12.4K 对不上 */
export function formatCash(value: number): string {
  return formatMoney(value);
}

const goodPool = (level: number, baseValue: number): GateOp[] => {
  const pool: GateOp[] = [addOp(0.25), addOp(0.4), mulOp(1.2), mulOp(1.5)];
  if (level <= 2) pool.push(flatOp(roundMoney(baseValue * 0.6)));
  if (level >= 3) pool.push(mulOp(2));
  if (level >= 7) pool.push(mulOp(3));
  return pool;
};

const badPool = (level: number, baseValue: number): GateOp[] => {
  const pool: GateOp[] = [subOp(0.2), subOp(0.35), divOp(1.2), divOp(1.5)];
  if (level <= 2) pool.push(flatOp(-roundMoney(baseValue * 0.4)));
  if (level >= 5) pool.push(divOp(2));
  if (level >= 8) pool.push(divOp(3));
  return pool;
};

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const randInt = (min: number, max: number): number => min + Math.floor(Math.random() * (max - min + 1));
const jitter = (amount: number): number => (Math.random() * 2 - 1) * amount;

function makePair(level: number, baseValue: number): { a: GateOp; b: GateOp } {
  const roll = Math.random();
  const good = goodPool(level, baseValue);
  const bad = badPool(level, baseValue);
  let a: GateOp;
  let b: GateOp;
  if (level >= 3 && roll < 0.28) {
    // 两个都是增益，比哪个更划算
    a = pick(good);
    b = pick(good);
  } else if (level >= 4 && roll < 0.46) {
    // 两个都是损失，挑损失小的
    a = pick(bad);
    b = pick(bad);
  } else {
    a = pick(good);
    b = pick(bad);
  }
  for (let tries = 0; tries < 8 && a.label === b.label; tries++) {
    b = pick(b.tone === 'good' ? good : bad);
  }
  return { a, b };
}

function tooClose(distance: number, list: readonly { distance: number }[], gap: number): boolean {
  return list.some((item) => Math.abs(item.distance - distance) < gap);
}

/** 生成整局路书：门、钞票、慢速车流 */
export function makeRunPlan(level: number, baseValue: number): RunPlan {
  const gates: GatePlan[] = [];
  const gateCount = 16;
  for (let i = 0; i < gateCount; i++) {
    const distance = Math.round(120 + i * 88 + jitter(8));
    const wide = level >= 2 && Math.random() < 0.16;
    if (wide) {
      const laneA = randInt(0, 2);
      const op = pick(goodPool(level, baseValue));
      gates.push({ distance, laneA, laneB: -1, opA: op, opB: null, wide: true });
      continue;
    }
    const laneA = randInt(0, 2);
    const { a, b } = makePair(level, baseValue);
    const swap = Math.random() < 0.5;
    gates.push({
      distance,
      laneA,
      laneB: laneA + 1,
      opA: swap ? b : a,
      opB: swap ? a : b,
      wide: false,
    });
  }

  const pickups: PickupPlan[] = [];
  for (let i = 0; i < 26; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const distance = Math.round(70 + Math.random() * (RUN_LENGTH - 120));
      if (tooClose(distance, gates, 16) || tooClose(distance, pickups, 12)) continue;
      pickups.push({ distance, lane: randInt(0, LANE_X.length - 1) });
      break;
    }
  }

  const traffic: TrafficPlan[] = [];
  const trafficCount = 5 + Math.min(level, 9);
  for (let i = 0; i < trafficCount; i++) {
    for (let tries = 0; tries < 60; tries++) {
      const distance = Math.round(240 + Math.random() * (RUN_LENGTH - 340));
      const lane = randInt(0, LANE_X.length - 1);
      if (tooClose(distance, gates, 30) || tooClose(distance, pickups, 12)) continue;
      if (tooClose(distance, traffic, 26)) continue;
      if (traffic.some((item) => item.lane === lane && Math.abs(item.distance - distance) < 70)) continue;
      traffic.push({ distance, lane, slowFactor: 0.35 + Math.random() * 0.25, kind: Math.random() < 0.28 ? 'truck' : 'van' });
      break;
    }
  }

  gates.sort((a, b) => a.distance - b.distance);
  pickups.sort((a, b) => a.distance - b.distance);
  traffic.sort((a, b) => a.distance - b.distance);
  return { gates, pickups, traffic };
}

export interface Meta {
  cash: number;
  owned: string[];
  selected: string;
  upgrades: Record<UpgradeKey, number>;
  /** 已经跑完的局数；等级 = runs + 1 */
  runs: number;
  /** 当前地图主题 */
  map: MapId;
  pendingPrize: { carId: string; bounty: number } | null;
}

export const META_KEY = 'gt-fortune:meta:v1';

export function defaultMeta(): Meta {
  return {
    cash: 0,
    owned: [STARTER_ID],
    selected: STARTER_ID,
    upgrades: { engine: 0, chassis: 0, fortune: 0 },
    runs: 0,
    map: 'desert',
    pendingPrize: null,
  };
}

export function loadMeta(): Meta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw) as Partial<Meta>;
    const meta = defaultMeta();
    if (typeof parsed.cash === 'number' && Number.isFinite(parsed.cash)) meta.cash = Math.max(0, Math.floor(parsed.cash));
    if (Array.isArray(parsed.owned)) {
      const owned = parsed.owned.filter((id): id is string => typeof id === 'string' && CARS.some((car) => car.id === id));
      meta.owned = Array.from(new Set([STARTER_ID, ...owned]));
    }
    if (typeof parsed.selected === 'string' && meta.owned.includes(parsed.selected)) meta.selected = parsed.selected;
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const upgrade of UPGRADES) {
        const level = Number((parsed.upgrades as Record<string, unknown>)[upgrade.key]);
        meta.upgrades[upgrade.key] = Number.isFinite(level) ? Math.min(upgrade.costs.length, Math.max(0, Math.floor(level))) : 0;
      }
    }
    if (typeof parsed.runs === 'number' && Number.isFinite(parsed.runs)) meta.runs = Math.max(0, Math.floor(parsed.runs));
    if (typeof parsed.map === 'string' && MAPS.some((map) => map.id === parsed.map)) meta.map = parsed.map as MapId;
    const prize = parsed.pendingPrize;
    if (prize && typeof prize.carId === 'string' && typeof prize.bounty === 'number' && Number.isFinite(prize.bounty) && prize.bounty > 0) {
      const car = CARS.find((item) => item.id === prize.carId);
      if (car && !meta.owned.includes(car.id)) meta.pendingPrize = { carId: car.id, bounty: Math.floor(prize.bounty) };
    }
    return meta;
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: Meta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // 隐私模式写不进去：这局仍然能玩，只是刷新后回到默认存档
  }
}

/** 买下一级的价格；已满级返回 null */
export function nextUpgradeCost(meta: Meta, upgrade: UpgradeDef): number | null {
  const level = meta.upgrades[upgrade.key];
  return level >= upgrade.costs.length ? null : upgrade.costs[level];
}

export function runSpeed(car: CarDef, meta: Meta): number {
  const level = meta.runs + 1;
  return car.speed * (1 + 0.015 * Math.min(level - 1, 20)) * (1 + 0.04 * meta.upgrades.engine);
}

export function startBounty(car: CarDef, meta: Meta): number {
  return roundMoney(car.baseValue * (1 + 0.06 * meta.upgrades.fortune));
}

export function steerSpeed(meta: Meta): number {
  return 9 * (1 + 0.1 * meta.upgrades.chassis);
}

/** 本局达标可以收藏的下一辆车：比当前车高至少一档、还没有、身价够得着 */
export function prizeFor(bounty: number, drivingTier: number, owned: readonly string[]): CarDef | null {
  for (let i = CARS.length - 1; i >= 0; i--) {
    const car = CARS[i];
    if (car.tier <= drivingTier) continue;
    if (owned.includes(car.id)) continue;
    if (bounty >= car.baseValue) return car;
  }
  return null;
}

/** 车流的速度（米/秒），按玩家这局的速度算 */
export function trafficSpeed(plan: TrafficPlan, playerSpeed: number): number {
  return playerSpeed * plan.slowFactor;
}
