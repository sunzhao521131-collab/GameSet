/**
 * 技能：面板上三张卡里挑一张。
 *
 * 卡片的种类、稀有度和每一张改哪些数值都写在这里，只有算术，不碰 three.js 和界面。
 * 玩家这一局捡到的全部技能记在一个 PlayerStats 里，开火、暴击、冲击波都从它读数。
 */

import { BASE, WAVE_SECONDS } from './Rules';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_NAMES: Record<Rarity, string> = {
  common: '普通',
  rare: '稀有',
  epic: '史诗',
  legendary: '传说',
};

/** 每一档稀有度在卡面上的主色 */
export const RARITY_COLOURS: Record<Rarity, string> = {
  common: '#b9c2d4',
  rare: '#49a7ff',
  epic: '#d45cf5',
  legendary: '#ffc233',
};

export type SkillId =
  | 'rate'
  | 'damage'
  | 'crit'
  | 'frontal'
  | 'diagonal'
  | 'lateral'
  | 'pierce'
  | 'splash'
  | 'shockDamage'
  | 'heal';

/** 玩家当前的火力。开局时各项都是基础值，每捡一张卡改一两行 */
export interface PlayerStats {
  /** 两次齐射之间隔多少秒 */
  volleyInterval: number;
  /** 每发子弹的伤害 */
  damage: number;
  critChance: number;
  critMultiplier: number;
  /** 每次齐射在正前方多发几发并排的子弹（每发伤害是 ROW_DAMAGE） */
  frontal: number;
  /** 每次齐射有几对斜向的子弹 */
  diagonal: number;
  /** 每次齐射有几对横向的子弹 */
  lateral: number;
  /** 子弹命中之后还能再穿过几节 */
  pierce: number;
  /** 子弹命中时爆炸的等级，0 是不爆炸 */
  splash: number;
  /** 冲击波的伤害相对基础值的倍数。半径和充能速度是固定的，见 Rules.ts 的 BASE */
  shockDamage: number;
  /** 生命上限 */
  maxHp: number;
}

export function createStats(): PlayerStats {
  return {
    volleyInterval: BASE.volleyInterval,
    damage: BASE.damage,
    critChance: BASE.critChance,
    critMultiplier: BASE.critMultiplier,
    frontal: 0,
    diagonal: 0,
    lateral: 0,
    pierce: 0,
    splash: 0,
    shockDamage: 1,
    maxHp: BASE.playerHp,
  };
}

/** 同一种技能的几个档次。value、extra 就是卡片说明里的那两个数字，含义见 applyCard() */
interface Variant {
  readonly rarity: Rarity;
  readonly text: string;
  readonly value: number;
  readonly extra?: number;
}

interface SkillDef {
  readonly id: SkillId;
  readonly name: string;
  /** 最多能捡几次。Infinity 的不限次 */
  readonly max: number;
  readonly variants: readonly Variant[];
}

/**
 * 同一档稀有度里，各张卡让火力涨的倍数差不多（普通 1.35 到 1.45，稀有 1.5，史诗 1.6 到 1.7）。
 * 暴击、斜向弹道这些时灵时不灵的，写出来的数字会更好看一些，补上落空的那部分。
 */
const SKILLS: readonly SkillDef[] = [
  {
    id: 'rate',
    name: '射速提升',
    max: Infinity,
    variants: [
      { rarity: 'common', text: '开火速度 +35%', value: 1.35 },
      { rarity: 'rare', text: '开火速度 +45%', value: 1.45 },
      { rarity: 'epic', text: '开火速度 +60%', value: 1.6 },
    ],
  },
  {
    id: 'damage',
    name: '火力增强',
    max: Infinity,
    variants: [
      { rarity: 'common', text: '子弹伤害 +40%', value: 1.4 },
      { rarity: 'rare', text: '子弹伤害 +50%', value: 1.5 },
      { rarity: 'epic', text: '子弹伤害 +65%', value: 1.65 },
    ],
  },
  {
    id: 'crit',
    name: '要害打击',
    max: 10,
    variants: [
      { rarity: 'common', text: '暴击率 +4%。暴击是 12 倍伤害', value: 0.04 },
      { rarity: 'rare', text: '暴击率 +6%。暴击是 12 倍伤害', value: 0.06 },
      { rarity: 'epic', text: '暴击率 +9%。暴击是 12 倍伤害', value: 0.09 },
    ],
  },
  {
    id: 'frontal',
    name: '并排弹道',
    max: 3,
    variants: [{ rarity: 'rare', text: '正前方再多一发并排的子弹，伤害减半', value: 1 }],
  },
  {
    id: 'diagonal',
    name: '斜向弹道',
    max: 3,
    variants: [{ rarity: 'rare', text: '左右两侧各多一发斜向子弹', value: 1 }],
  },
  {
    id: 'lateral',
    name: '横向弹道',
    max: 2,
    variants: [{ rarity: 'common', text: '左右两侧各多一发横向子弹', value: 1 }],
  },
  {
    id: 'pierce',
    name: '穿甲弹头',
    max: 2,
    variants: [{ rarity: 'epic', text: '子弹命中后还能再多穿过一节蛇身', value: 1 }],
  },
  {
    id: 'splash',
    name: '爆炸弹头',
    max: 2,
    variants: [{ rarity: 'legendary', text: '子弹命中时爆炸，波及附近的蛇身', value: 1 }],
  },
  {
    id: 'shockDamage',
    name: '冲击波强化',
    max: 2,
    variants: [{ rarity: 'common', text: '冲击波伤害 ×3', value: 3 }],
  },
  {
    id: 'heal',
    name: '急救包',
    max: Infinity,
    variants: [{ rarity: 'common', text: '立刻恢复 50 点生命，生命上限 +20', value: 50, extra: 20 }],
  },
];

/** 每档稀有度出现的权重 */
const RARITY_WEIGHT: Record<Rarity, number> = { common: 55, rare: 29, epic: 12, legendary: 4 };

/** 面板上的一张卡 */
export interface SkillCard {
  readonly id: SkillId;
  readonly name: string;
  readonly description: string;
  readonly rarity: Rarity;
  readonly value: number;
  readonly extra: number;
}

/**
 * 有次数上限的技能：记次数的字段，以及每捡一次这个字段乘上多少。
 * 弹道类每捡一次加 1，冲击波类每捡一次乘一个倍数。
 */
const LEVELS: Partial<Record<SkillId, { readonly field: keyof PlayerStats; readonly perPick: number }>> = {
  frontal: { field: 'frontal', perPick: 1 },
  diagonal: { field: 'diagonal', perPick: 1 },
  lateral: { field: 'lateral', perPick: 1 },
  pierce: { field: 'pierce', perPick: 1 },
  splash: { field: 'splash', perPick: 1 },
  shockDamage: { field: 'shockDamage', perPick: 3 },
};

/** 已经捡到上限的技能不再出现；急救包只在生命掉了三成以上时出现，暴击率满了就不再出暴击卡 */
function available(skill: SkillDef, stats: PlayerStats, hpRatio: number): boolean {
  if (skill.id === 'heal') return hpRatio < 0.7;
  if (skill.id === 'crit') return stats.critChance < 0.999;
  const level = LEVELS[skill.id];
  if (!level) return true;
  return (stats[level.field] as number) < level.perPick ** skill.max - 1e-9;
}

/**
 * 抽 count 张互不相同的卡。random 是 0 到 1 的随机数，由调用方传入，机器人试玩时可以换成固定的。
 */
export function rollCards(stats: PlayerStats, hpRatio: number, random: () => number, count = 3): SkillCard[] {
  const pool = SKILLS.filter((skill) => available(skill, stats, hpRatio));
  const cards: SkillCard[] = [];
  while (cards.length < count && pool.length > 0) {
    const skill = pool.splice(Math.min(pool.length - 1, Math.floor(random() * pool.length)), 1)[0];
    cards.push(drawVariant(skill, random));
  }
  return cards;
}

/** 给一种技能抽一个档次：只在这种技能有的档次里抽，按稀有度的权重 */
function drawVariant(skill: SkillDef, random: () => number): SkillCard {
  const total = skill.variants.reduce((sum, variant) => sum + RARITY_WEIGHT[variant.rarity], 0);
  let roll = random() * total;
  let variant = skill.variants[0];
  for (const candidate of skill.variants) {
    roll -= RARITY_WEIGHT[candidate.rarity];
    if (roll <= 0) {
      variant = candidate;
      break;
    }
  }
  return {
    id: skill.id,
    name: skill.name,
    description: variant.text,
    rarity: variant.rarity,
    value: variant.value,
    extra: variant.extra ?? 1,
  };
}

/** 把一张卡的效果加到 stats 上。返回这张卡恢复了多少生命（急救包以外都是 0） */
export function applyCard(stats: PlayerStats, card: SkillCard): number {
  switch (card.id) {
    case 'rate':
      stats.volleyInterval /= card.value;
      break;
    case 'damage':
      stats.damage *= card.value;
      break;
    case 'crit':
      stats.critChance = Math.min(1, stats.critChance + card.value);
      break;
    case 'frontal':
      stats.frontal += card.value;
      break;
    case 'diagonal':
      stats.diagonal += card.value;
      break;
    case 'lateral':
      stats.lateral += card.value;
      break;
    case 'pierce':
      stats.pierce += card.value;
      break;
    case 'splash':
      stats.splash += card.value;
      break;
    case 'shockDamage':
      stats.shockDamage *= card.value;
      break;
    case 'heal':
      stats.maxHp += card.extra;
      return card.value;
  }
  return 0;
}

/** 并排的那几发子弹，伤害是第一发的多少 */
export const ROW_DAMAGE = 0.5;

/**
 * 实际的开火节奏。齐射间隔压到下限之后，多出来的射速并进伤害，
 * 这样每秒总伤害和卡片上写的照样对得上。
 */
export function fireParams(stats: PlayerStats): { interval: number; damage: number } {
  const interval = Math.max(stats.volleyInterval, BASE.minVolleyInterval);
  return { interval, damage: (stats.damage * interval) / stats.volleyInterval };
}

/** 每次齐射里，各对斜向、横向子弹偏离瞄准方向多少度 */
export function volleyAngles(stats: PlayerStats): number[] {
  const angles: number[] = [];
  for (let pair = 0; pair < stats.diagonal; pair++) angles.push([25, 50, 70][Math.min(pair, 2)]);
  for (let pair = 0; pair < stats.lateral; pair++) angles.push(100 + 18 * pair);
  return angles;
}

/** 斜向、横向的子弹不一定有蛇身可打：蛇绕着圆台转的时候差不多都能打中，还在直道上的时候多半落空 */
const DIAGONAL_HITS = 0.6;
const LATERAL_HITS = 0.5;
/**
 * 平均下来，冲击波摊到每秒的伤害是正前方那一路子弹的多少倍。
 * 实际占比会比它高一些：子弹会打空、会打过头，冲击波每一滴都打在血上。
 */
const SHOCK_SHARE = WAVE_SECONDS / BASE.shockInterval;

/**
 * 火力的粗略估计：每秒打出去的总伤害，冲击波按它摊到每秒的量算。
 * 机器人挑卡、调平衡时用它比较两张卡谁更值。
 * 斜向、横向的命中率和冲击波的占比都可以拿机器人的实测来对（见 SnakeVsHuman.ts 每关结束时的报告）。
 */
export function estimateDps(stats: PlayerStats): number {
  const { interval, damage } = fireParams(stats);
  const crit = 1 + stats.critChance * (stats.critMultiplier - 1);
  // 穿甲只有蛇身正好排在这条弹道上才多用得上；爆炸一般能波及到前后两节
  const through = (1 + 0.35 * stats.pierce) * (1 + 0.9 * stats.splash);
  const aimed = 1 + ROW_DAMAGE * stats.frontal + 2 * (DIAGONAL_HITS * stats.diagonal + LATERAL_HITS * stats.lateral);
  // 冲击波只和正前方那一路的基础火力成正比：斜向、横向的子弹不一定打得中，不算数
  const straight = (damage * (1 + ROW_DAMAGE * stats.frontal)) / interval;
  const shock = straight * SHOCK_SHARE * stats.shockDamage;
  return ((damage * crit * through * aimed) / interval) + shock;
}

/** 捡了这张卡以后火力变成现在的多少倍 */
export function cardValue(stats: PlayerStats, card: SkillCard): number {
  const before = estimateDps(stats);
  const after = { ...stats };
  applyCard(after, card);
  return estimateDps(after) / before;
}
