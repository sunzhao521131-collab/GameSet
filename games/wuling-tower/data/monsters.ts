/**
 * 8 种原创怪物（含 2 个 BOSS）的定义：数值基准、行为、造型参数。
 * 数值基准是 1-1 第 1 波；实际 HP = 基础 × 章节系数 × 关卡系数 × 1.18^波次。
 */

export type MonsterBehavior =
  | 'rusher'
  | 'vinery'
  | 'swarm'
  | 'bomber'
  | 'flyer'
  | 'caster'
  | 'bossStomp'
  | 'bossSummon'
  | 'bossFrost'
  | 'bossMagma';

export interface MonsterDef {
  readonly id: string;
  readonly name: string;
  readonly behavior: MonsterBehavior;
  /** 数值基准（1-1 第 1 波） */
  readonly hp: number;
  /** 移动速度（格 / 秒） */
  readonly speed: number;
  /** 击杀经验 */
  readonly xp: number;
  /** 抵达防线时防线扣血 */
  readonly lineDamage: number;
  /** 体型（半径，格）；BOSS 更大 */
  readonly size: number;
  readonly color: number;
  /** 受击伤害减免（藤甲兵 0.5），灼烧 / 毒伤无视 */
  readonly armor?: number;
  /** 是否 BOSS */
  readonly boss?: boolean;
}

export const MONSTERS: Record<string, MonsterDef> = {
  rusher: {
    id: 'rusher',
    name: '冲锋崽',
    behavior: 'rusher',
    hp: 8,
    speed: 1.9,
    xp: 3,
    lineDamage: 5,
    size: 0.6,
    color: 0xe8894a,
  },
  vinery: {
    id: 'vinery',
    name: '藤甲兵',
    behavior: 'vinery',
    hp: 46,
    speed: 1.1,
    xp: 3,
    lineDamage: 5,
    size: 0.74,
    color: 0x5a9e4a,
    armor: 0.5,
  },
  swarm: {
    id: 'swarm',
    name: '潮涌虫',
    behavior: 'swarm',
    hp: 8,
    speed: 1.6,
    xp: 3,
    lineDamage: 5,
    size: 0.46,
    color: 0x4aa8d8,
  },
  bomber: {
    id: 'bomber',
    name: '自爆菇',
    behavior: 'bomber',
    hp: 30,
    speed: 1.5,
    xp: 3,
    lineDamage: 5,
    size: 0.6,
    color: 0xb46ad8,
  },
  flyer: {
    id: 'flyer',
    name: '浮翼妖',
    behavior: 'flyer',
    hp: 25,
    speed: 2.0,
    xp: 3,
    lineDamage: 5,
    size: 0.52,
    color: 0x66c8e8,
  },
  caster: {
    id: 'caster',
    name: '咒术师',
    behavior: 'caster',
    hp: 40,
    speed: 1.4,
    xp: 3,
    lineDamage: 5,
    size: 0.66,
    color: 0x9a6ae0,
  },
  bossStomp: {
    id: 'bossStomp',
    name: '腐岩巨像',
    behavior: 'bossStomp',
    hp: 1200,
    speed: 0.7,
    xp: 40,
    lineDamage: 30,
    size: 1.35,
    color: 0x8a5a3c,
    boss: true,
  },
  bossSummon: {
    id: 'bossSummon',
    name: '深渊巨喙',
    behavior: 'bossSummon',
    hp: 2200,
    speed: 0.8,
    xp: 40,
    lineDamage: 30,
    size: 1.45,
    color: 0x3c4a6a,
    boss: true,
  },
  bossFrost: {
    id: 'bossFrost',
    name: '霜蚀女皇',
    behavior: 'bossFrost',
    hp: 2600,
    speed: 0.75,
    xp: 40,
    lineDamage: 30,
    size: 1.4,
    color: 0x5a9ee0,
    boss: true,
  },
  bossMagma: {
    id: 'bossMagma',
    name: '熔核暴君',
    behavior: 'bossMagma',
    hp: 3400,
    speed: 0.7,
    xp: 40,
    lineDamage: 30,
    size: 1.5,
    color: 0xe04818,
    boss: true,
  },
};

/** 精英：第 5 波起混入，2 倍 HP 光环、体型 1.3 倍、经验 15 */
export const ELITE = {
  hpMul: 2,
  scale: 1.3,
  xp: 15,
  lineDamage: 10,
};

/** 章节主题：怪物池 / 色调随关卡切换 */
export interface ChapterDef {
  readonly index: number;
  readonly name: string;
  /** 地面与雾色调 */
  readonly ground: number;
  readonly fog: number;
  readonly accent: number;
  /** 章节难度系数 */
  readonly hpFactor: number;
  /** 本章会出的普通怪 */
  readonly pool: readonly string[];
  /** 熔岩章（第三章）每 8 秒喷发 */
  readonly lava?: boolean;
}

export const CHAPTERS: readonly ChapterDef[] = [
  {
    index: 1,
    name: '翠林平原',
    ground: 0x2e4a30,
    fog: 0x16241a,
    accent: 0x4a7a3c,
    hpFactor: 1.0,
    // 第一章只出轻装怪：藤甲兵（护甲）放到第二章再上，保证第一关能通关
    pool: ['rusher', 'rusher', 'rusher', 'swarm', 'swarm', 'bomber'],
  },
  {
    index: 2,
    name: '雾泽雪原',
    ground: 0xb8c8d4,
    fog: 0x3a4a5c,
    accent: 0x8aa8c0,
    hpFactor: 2.2,
    pool: ['rusher', 'rusher', 'vinery', 'swarm', 'flyer', 'caster', 'bomber'],
  },
  {
    index: 3,
    name: '熔岩裂谷',
    ground: 0x3a1e18,
    fog: 0x240c08,
    accent: 0xe04818,
    hpFactor: 3.6,
    pool: ['rusher', 'vinery', 'flyer', 'caster', 'bomber', 'swarm'],
    lava: true,
  },
];

/** 关卡 → 章节：1-4 第一章，5-8 第二章，9+ 第三章 */
export function chapterForLevel(level: number): ChapterDef {
  const index = Math.min(3, 1 + Math.floor((level - 1) / 4));
  return CHAPTERS[index - 1];
}

/** 每关波次数：第一章 15 波，第二章起 20 波 */
export function wavesPerLevel(level: number): number {
  return level <= 4 ? 15 : 20;
}

/** BOSS 选择：按章节各配 BOSS（第二章霜蚀女皇 / 深渊巨喙交替；HP 按轮次增长） */
export function bossForLevel(level: number): MonsterDef {
  const chapter = chapterForLevel(level).index;
  if (chapter === 1) return MONSTERS.bossStomp;
  if (chapter === 2) return level % 2 === 0 ? MONSTERS.bossSummon : MONSTERS.bossFrost;
  return MONSTERS.bossMagma;
}

/** 怪物 HP：普通怪 = 基础 × 章节系数 × 关卡系数 × 波次成长；BOSS 不吃波次成长（否则末波必崩） */
export function monsterHp(def: MonsterDef, level: number, wave: number, elite: boolean): number {
  const chapter = chapterForLevel(level);
  const levelFactor = 1 + 0.12 * (level - 1);
  const waveFactor = Math.pow(1.07, wave - 1);
  const base = def.boss
    ? def.hp * chapter.hpFactor * levelFactor * 2.2
    : def.hp * chapter.hpFactor * levelFactor * waveFactor;
  return Math.round(base * (elite ? ELITE.hpMul : 1));
}

/** 每波怪数：12 + 波次 × 4 + 连续推关序号 × 3（上限 60，保持密集但不压垮性能）；前 3 波 ×0.8 */
export function waveMonsterCount(level: number, wave: number): number {
  const base = Math.min(44, 12 + wave * 4 + (level - 1) * 3);
  return wave <= 3 ? Math.round(base * 0.8) : base;
}
