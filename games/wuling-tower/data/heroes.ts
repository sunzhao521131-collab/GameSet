/**
 * 8 名原创英雄的定义：基础数值、技能池（三选一来源）、造型参数。
 * 文案全部原创；数值表见 DESIGN.md 第 5 节。
 */

/** 英雄技能对属性的可累加数值项 */
export type NumericMod =
  | 'dmg'
  | 'rate'
  | 'range'
  | 'splash'
  | 'multishot'
  | 'hits'
  | 'chain'
  | 'bounce'
  | 'poisonPerHit'
  | 'poisonDmg'
  | 'slow'
  | 'slowDur'
  | 'stun'
  | 'stunDur'
  | 'heal'
  | 'healInterval'
  | 'aoe'
  | 'burn'
  | 'elite';

/** 天赋质变开关 */
export type TalentFlag = 'burnExplode' | 'freeze' | 'aoeStun' | 'doubleBlast' | 'poisonBurst' | 'chainNoDecay' | 'cleanse';

export interface SkillDef {
  readonly name: string;
  /** 技能系标签，卡片上显示 */
  readonly tag: string;
  /** 天赋卡（约 15% 概率出现） */
  readonly talent?: boolean;
  readonly max: number;
  /** 每升一级累加到英雄属性上的数值 */
  readonly add?: Partial<Record<NumericMod, number>>;
  /** 升级时同时写入的代价（负值，例如伤害降低） */
  readonly cost?: Partial<Record<NumericMod, number>>;
  /** 解锁的天赋质变 */
  readonly flag?: TalentFlag;
  readonly text: string;
}

export interface HeroBase {
  readonly dmg: number;
  /** 攻击间隔（秒） */
  readonly interval: number;
  /** 射程（格 = 世界单位） */
  readonly range: number;
}

export interface HeroDef {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly color: number;
  /** 主武器描述，布阵卡片用 */
  readonly weapon: string;
  readonly base: HeroBase;
  readonly skills: readonly SkillDef[];
}

/** 运行时英雄属性：基础值 + 技能累加，pick3 后重算 */
export interface HeroStats {
  dmg: number;
  /** 攻速加成（interval = base.interval / (1 + rate)） */
  rate: number;
  interval: number;
  range: number;
  splash: number;
  multishot: number;
  hits: number;
  chain: number;
  bounce: number;
  poisonPerHit: number;
  poisonDmg: number;
  slow: number;
  slowDur: number;
  stun: number;
  stunDur: number;
  heal: number;
  healInterval: number;
  aoe: number;
  burn: number;
  elite: number;
  flags: Set<TalentFlag>;
}

const BASE_STATS: HeroStats = {
  dmg: 0,
  rate: 0,
  interval: 1,
  range: 0,
  splash: 0,
  multishot: 0,
  hits: 1,
  chain: 0,
  bounce: 0.6,
  poisonPerHit: 0,
  poisonDmg: 0.1,
  slow: 0,
  slowDur: 0,
  stun: 0,
  stunDur: 0,
  heal: 0,
  healInterval: 0,
  aoe: 0,
  burn: 0,
  elite: 0,
  flags: new Set(),
};

/** 按已获得的技能等级重算一名英雄的全部属性 */
export function computeStats(hero: HeroDef, levels: Map<SkillDef, number>): HeroStats {
  const stats: HeroStats = {
    ...BASE_STATS,
    dmg: hero.base.dmg,
    interval: hero.base.interval,
    range: hero.base.range,
    flags: new Set(),
  };  // 蔓蔓之外 heals 从 0 起；带 heal 基础量的英雄在这里给底
  if (hero.id === 'manman') {
    stats.heal = 2;
    stats.healInterval = 3;
  }
  // 小棘的毒：每击叠 1 层是出厂能力
  if (hero.id === 'xiaoji') stats.poisonPerHit = 1;
  // 阿凛 / 晞晞的控制是出厂能力
  if (hero.id === 'alin') {
    stats.slow = 0.4;
    stats.slowDur = 1.5;
  }
  if (hero.id === 'xixi') {
    stats.stun = 0.1;
    stats.stunDur = 0.8;
  }
  // 灼灼溅射、轰隆弹坑、奇奇弹射的底值
  if (hero.id === 'zhuozhuo') stats.splash = 0.9;
  if (hero.id === 'honglong') stats.aoe = 1.5;
  if (hero.id === 'qiqi') stats.chain = 3;

  for (const [skill, level] of levels) {
    if (level <= 0) continue;
    if (skill.add) {
      for (const [key, value] of Object.entries(skill.add) as [NumericMod, number][]) {
        stats[key] += value * level;
      }
    }
    if (skill.cost) {
      for (const [key, value] of Object.entries(skill.cost) as [NumericMod, number][]) {
        stats[key] += value * level;
      }
    }
    if (skill.flag && level > 0) stats.flags.add(skill.flag);
  }
  // chainNoDecay：弹射不再衰减
  if (stats.flags.has('chainNoDecay')) stats.bounce = 1;
  // 攻速加成换算成实际间隔
  stats.interval = hero.base.interval / (1 + Math.max(0, stats.rate));
  return stats;
}

export const HEROES: readonly HeroDef[] = [
  {
    id: 'zhuozhuo',
    name: '灼灼',
    role: '溅射输出',
    color: 0xff7a3c,
    weapon: '火球，命中小范围溅射',
    base: { dmg: 18, interval: 1 / 1.2, range: 7.2 },
    skills: [
      { name: '火舌蔓延', tag: '引燃', max: 5, add: { splash: 0.18 }, text: '溅射范围 +0.18 格' },
      { name: '灼烧印记', tag: '引燃', max: 5, add: { burn: 0.25 }, text: '命中附加灼烧（每级灼烧伤害提升）' },
      { name: '引燃引爆', tag: '引燃', talent: true, max: 1, flag: 'burnExplode', text: '灼烧中的目标死亡时爆炸，波及周围' },
      { name: '烈焰精研', tag: '引燃', max: 5, add: { dmg: 2.4 }, text: '伤害 +20%' },
      {
        name: '齐发火球',
        tag: '引燃',
        max: 2,
        add: { multishot: 1 },
        cost: { dmg: -2.4 },
        text: '齐发数 +1，伤害 −20%',
      },
      { name: '炽热节奏', tag: '引燃', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
    ],
  },
  {
    id: 'minlei',
    name: '鸣雷',
    role: '单体爆发',
    color: 0xffd94a,
    weapon: '雷矢，高单体，优先血量最高',
    base: { dmg: 44, interval: 1 / 0.6, range: 9.0 },
    skills: [
      { name: '连击', tag: '连击', max: 3, add: { hits: 1 }, text: '每次攻击追加一击' },
      { name: '破军', tag: '连击', max: 5, add: { elite: 0.25 }, text: '对精英与 BOSS 伤害 +25%' },
      { name: '雷刃淬炼', tag: '连击', max: 5, add: { dmg: 6.6 }, text: '伤害 +22%' },
      { name: '引雷针', tag: '连击', max: 5, add: { range: 0.3 }, text: '射程 +0.3 格' },
      { name: '天罚', tag: '连击', talent: true, max: 1, add: { hits: 2 }, text: '连击数 +2' },
      { name: '疾雷', tag: '连击', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
    ],
  },
  {
    id: 'manman',
    name: '蔓蔓',
    role: '防线修复',
    color: 0x6fe08a,
    weapon: '不攻击；每 3 秒修复防线',
    base: { dmg: 0, interval: 1, range: 0 },
    skills: [
      { name: '甘霖', tag: '续愈', max: 5, add: { heal: 0.8 }, text: '每次修复量 +0.8' },
      { name: '涌泉', tag: '续愈', max: 4, add: { healInterval: -0.3 }, text: '修复间隔 −0.3 秒' },
      { name: '净化甘霖', tag: '续愈', talent: true, max: 1, flag: 'cleanse', text: '修复时驱散全队停火状态' },
      { name: '繁茂', tag: '续愈', max: 5, add: { heal: 1.2 }, text: '每次修复量 +1.2' },
      { name: '滋养', tag: '续愈', max: 5, add: { heal: 2 }, text: '每次修复量 +2' },
      { name: '回春', tag: '续愈', max: 4, add: { healInterval: -0.25 }, text: '修复间隔 −0.25 秒' },
    ],
  },
  {
    id: 'alin',
    name: '阿凛',
    role: '控制',
    color: 0x7cc8ff,
    weapon: '冰锥，命中减速 40% / 1.5 秒',
    base: { dmg: 12, interval: 1 / 0.9, range: 6.8 },
    skills: [
      { name: '凝霜', tag: '凝霜', max: 5, add: { slow: 0.06 }, text: '减速幅度 +6%' },
      { name: '严寒', tag: '凝霜', max: 4, add: { slowDur: 0.4 }, text: '减速持续 +0.4 秒' },
      { name: '冰晶爆', tag: '凝霜', talent: true, max: 1, flag: 'freeze', add: { stun: 0.1, stunDur: 1.5 }, text: '命中 10% 概率冻结 1.5 秒' },
      { name: '霜刃', tag: '凝霜', max: 5, add: { dmg: 1.6 }, text: '伤害 +20%' },
      { name: '双锥', tag: '凝霜', max: 2, add: { multishot: 1 }, cost: { rate: -0.1 }, text: '齐发数 +1，攻击速度 −10%' },
      { name: '凛风', tag: '凝霜', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
    ],
  },
  {
    id: 'xixi',
    name: '晞晞',
    role: '控制',
    color: 0xc79bff,
    weapon: '光弹，10% 眩晕 0.8 秒',
    base: { dmg: 15, interval: 1.0, range: 7.4 },
    skills: [
      { name: '圣光震荡', tag: '圣辉', max: 5, add: { stun: 0.05 }, text: '眩晕概率 +5%' },
      { name: '长明', tag: '圣辉', max: 3, add: { stunDur: 0.3 }, text: '眩晕持续 +0.3 秒' },
      { name: '辉光环照', tag: '圣辉', talent: true, max: 1, flag: 'aoeStun', text: '眩晕扩散到命中点周围小范围' },
      { name: '圣辉', tag: '圣辉', max: 5, add: { dmg: 2 }, text: '伤害 +20%' },
      { name: '光束', tag: '圣辉', max: 5, add: { range: 0.3 }, text: '射程 +0.3 格' },
      { name: '流光', tag: '圣辉', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
    ],
  },
  {
    id: 'honglong',
    name: '轰隆',
    role: 'AOE 重炮',
    color: 0xff9d5c,
    weapon: '迫击弹，低攻速高伤 AOE',
    base: { dmg: 66, interval: 1 / 0.35, range: 8.6 },
    skills: [
      { name: '重装药膛', tag: '轰天', max: 5, add: { dmg: 11.25 }, text: '伤害 +25%' },
      { name: '扩容弹坑', tag: '轰天', max: 5, add: { aoe: 0.2 }, text: '爆炸范围 +0.2 格' },
      { name: '二次爆炸', tag: '轰天', talent: true, max: 1, flag: 'doubleBlast', text: '落点后再炸一次小范围' },
      { name: '稳固基座', tag: '轰天', max: 4, add: { rate: 0.08 }, text: '攻击速度 +8%' },
      { name: '远程校准', tag: '轰天', max: 5, add: { range: 0.4 }, text: '射程 +0.4 格' },
      {
        name: '烈性装药',
        tag: '轰天',
        max: 2,
        add: { aoe: 0.5 },
        cost: { rate: -0.15 },
        text: '爆炸范围 +0.5 格，攻击速度 −15%',
      },
    ],
  },
  {
    id: 'xiaoji',
    name: '小棘',
    role: '持续毒伤',
    color: 0x9be05a,
    weapon: '毒刺，叠毒（每层 10% 攻击 / 秒，最多 5 层）',
    base: { dmg: 13, interval: 1 / 0.8, range: 7.2 },
    skills: [
      { name: '浓缩毒液', tag: '蚀毒', max: 5, add: { poisonDmg: 0.02 }, text: '每层毒伤 +2% 攻击 / 秒' },
      {
        name: '毒牙',
        tag: '蚀毒',
        max: 2,
        add: { poisonPerHit: 1 },
        cost: { rate: -0.1 },
        text: '每次命中多叠 1 层，攻击速度 −10%',
      },
      { name: '毒爆', tag: '蚀毒', talent: true, max: 1, flag: 'poisonBurst', text: '满 5 层的目标死亡时毒爆波及周围' },
      { name: '剧毒', tag: '蚀毒', max: 5, add: { poisonDmg: 0.03 }, text: '每层毒伤 +3% 攻击 / 秒' },
      { name: '疾刺', tag: '蚀毒', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
      { name: '透骨', tag: '蚀毒', max: 5, add: { dmg: 1.8 }, text: '伤害 +20%' },
    ],
  },
  {
    id: 'qiqi',
    name: '奇奇',
    role: '连锁',
    color: 0x66e6d0,
    weapon: '电球，弹射 3 目标（每跳 60% 伤害）',
    base: { dmg: 21, interval: 1 / 0.9, range: 7.8 },
    skills: [
      { name: '雷链延伸', tag: '雷暴', max: 3, add: { chain: 1 }, text: '弹射目标 +1' },
      { name: '导电', tag: '雷暴', max: 5, add: { bounce: 0.06 }, text: '每跳伤害衰减降低 6%' },
      { name: '雷暴', tag: '雷暴', talent: true, max: 1, flag: 'chainNoDecay', text: '链电伤害不再衰减' },
      { name: '电荷', tag: '雷暴', max: 5, add: { dmg: 2.5 }, text: '伤害 +18%' },
      { name: '超频', tag: '雷暴', max: 5, add: { rate: 0.12 }, text: '攻击速度 +12%' },
      { name: '感电', tag: '雷暴', max: 4, add: { elite: 0.2 }, text: '对精英与 BOSS 伤害 +20%' },
    ],
  },
];

export function heroById(id: string): HeroDef {
  const hero = HEROES.find((item) => item.id === id);
  if (!hero) throw new Error(`未知英雄：${id}`);
  return hero;
}

/** 卡片稀有度权重：天赋约 15% */
export const TALENT_CHANCE = 0.15;
