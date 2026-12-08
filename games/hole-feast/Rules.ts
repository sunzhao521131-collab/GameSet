import * as THREE from 'three';

/**
 * 黑洞吞城的全部数值。要调手感只改这里，其它文件不写魔法数字。
 * 每个数值的来历见 DESIGN.md 第 3、6 节。
 */

/** 一局多少秒 */
export const MATCH_SECONDS = 120;
/** 开局的 3、2、1 倒数 */
export const COUNTDOWN_SECONDS = 2.4;
/** 开局后这么多秒内黑洞之间不能互吃 */
export const SAFE_SECONDS = 5;
/**
 * 开局后这么多秒内玩家不会被吃：AI 不追它，路过也吞不掉它。
 * AI 是围着玩家出生的，刚上手的人总在出生广场附近打转，得给一段熟悉操作的时间。
 */
export const PLAYER_GRACE_SECONDS = 12;
/** 被吃的 AI 多少秒后重生，重生后多少秒不能被吃 */
export const RESPAWN_SECONDS = 5;
export const RESPAWN_SAFE_SECONDS = 3;
/** 被吃后保留多少分数 */
export const RESPAWN_SCORE_KEEP = 0.6;

/** 物件尺寸不超过黑洞半径的这个倍数才能被吞 */
export const EAT_RATIO = 0.8;
/** 大多少才能吃另一个黑洞，以及两心要靠近到什么程度 */
export const HOLE_EAT_RATIO = 1.15;
export const HOLE_EAT_OVERLAP = 0.55;
/** 吃掉对手时拿到对方分数的多少 */
export const RIVAL_BONUS = 0.3;

/**
 * 速度：越大越快。屏幕上横穿一遍的时间：最小的时候四秒多，满级十来秒（之前是五秒到二十秒，越大越显得笨重）。
 * 上限只是兜底，正常玩到不了。
 */
export function speedForRadius(radius: number): number {
  return Math.min(30, 8.2 + 1.0 * radius);
}

export interface LevelDef {
  /** 达到这个分数就升到这一级 */
  readonly score: number;
  /** 这一级起点的黑洞半径（米） */
  readonly radius: number;
  /** 到这一级新解锁的猎物，显示在升级提示里 */
  readonly unlocks: string;
}

/**
 * 等级门槛。按脚本试玩的数据：手熟的玩家一分钟左右满级，之后是「想吞什么吞什么」的爽快阶段；
 * 一般玩家局末能到 LV6 左右，保证绝大多数人都能体验到吞楼。
 */
export const LEVELS: readonly LevelDef[] = [
  { score: 0, radius: 1.1, unlocks: '行人、路锥、长椅' },
  { score: 20, radius: 1.8, unlocks: '汽车、小树、售货亭' },
  { score: 90, radius: 2.9, unlocks: '大树、巴士' },
  { score: 260, radius: 4.7, unlocks: '小屋' },
  { score: 650, radius: 7.4, unlocks: '矮楼' },
  { score: 1500, radius: 11.5, unlocks: '中层楼、高塔' },
  { score: 3200, radius: 17, unlocks: '摩天楼' },
];

export const MAX_LEVEL = LEVELS.length;

/** 分数对应的等级，1 起 */
export function levelForScore(score: number): number {
  let level = 1;
  for (let i = 1; i < LEVELS.length; i++) {
    if (score >= LEVELS[i].score) level = i + 1;
  }
  return level;
}

/** 分数对应的黑洞半径（米）。两档之间按几何插值，满级后最多再涨到 1.2 倍。 */
export function radiusForScore(score: number): number {
  const last = LEVELS.length - 1;
  for (let i = 0; i < last; i++) {
    const from = LEVELS[i];
    const to = LEVELS[i + 1];
    if (score < to.score) {
      const t = THREE.MathUtils.clamp((score - from.score) / (to.score - from.score), 0, 1);
      return from.radius * (to.radius / from.radius) ** t;
    }
  }
  const full = LEVELS[last];
  return full.radius * (1 + 0.2 * THREE.MathUtils.clamp((score - full.score) / full.score, 0, 1));
}

/** 距离下一次升级还差多少分；已经满级时返回 null */
export function nextLevelGap(score: number): number | null {
  for (const level of LEVELS) {
    if (score < level.score) return level.score - score;
  }
  return null;
}

/** 当前等级的进度：0 到 1；满级为 1 */
export function levelProgress(score: number): number {
  const level = levelForScore(score);
  if (level >= LEVELS.length) return 1;
  const from = LEVELS[level - 1].score;
  const to = LEVELS[level].score;
  return THREE.MathUtils.clamp((score - from) / (to - from), 0, 1);
}

export const CAMERA = {
  fov: 42,
  /** 镜头往下看的俯角 */
  pitch: THREE.MathUtils.degToRad(58),
  /** 到黑洞的距离 = distance × 半径 ^ exponent */
  distance: 22,
  exponent: 0.78,
} as const;

export const PLAYER_COLOR = '#a66bff';

export interface BotProfile {
  readonly name: string;
  readonly color: string;
  /** 0 到 1：越高找吃的越准、跑得越快 */
  readonly skill: number;
  /** 0 到 1：追小黑洞的意愿 */
  readonly aggression: number;
  /** 0 到 1：躲大黑洞的敏感程度 */
  readonly caution: number;
}

/** 七个对手：两个强、三个中、两个弱 */
export const BOTS: readonly BotProfile[] = [
  { name: '旋旋', color: '#ff5c7a', skill: 0.9, aggression: 0.8, caution: 0.85 },
  { name: '咕噜', color: '#ffb020', skill: 0.86, aggression: 0.45, caution: 0.9 },
  { name: '小漩风', color: '#35d0a0', skill: 0.7, aggression: 0.5, caution: 0.6 },
  { name: '无底洞', color: '#4aa8ff', skill: 0.66, aggression: 0.65, caution: 0.55 },
  { name: '夜壶', color: '#ff7ad9', skill: 0.62, aggression: 0.3, caution: 0.7 },
  { name: '贪吃豆', color: '#b7ff3c', skill: 0.5, aggression: 0.4, caution: 0.4 },
  { name: '黑洞洞', color: '#ff8a4c', skill: 0.46, aggression: 0.35, caution: 0.45 },
];

/**
 * AI 黑洞的手感。只影响 AI，玩家不受这些数影响。
 * 技术 = BotProfile.skill（0 到 1）。
 */
export const BOT_AI = {
  /** AI 的速度 = 玩家速度 × (speedBase + 技术 × speedPerSkill) */
  speedBase: 0.76,
  speedPerSkill: 0.12,
  /** 每次决策走神的概率 = distractBase + (1 - 技术) × distractPerSkill。走神时不看吃的，随便走一段 */
  distractBase: 0.12,
  distractPerSkill: 0.3,
  /** 多久想一次（秒）= thinkBase + (1 - 技术) × thinkPerSkill */
  thinkBase: 0.4,
  thinkPerSkill: 0.35,
  /** AI 连着追玩家最多追这么久，然后歇一会儿再追（追别的 AI 不限）。玩家跑不过大黑洞，不限时的话被盯上就跑不掉 */
  huntSeconds: 2.5,
  huntRest: 6,
  /** 找吃的时看多远：街上的东西 / 楼（米） */
  foodRange: 38,
  buildingRange: 60,
  /** 挑吃的时给每个候选的分数乘一个随机系数，范围 (1 - pickNoise / 2) 到 (1 + pickNoise / 2)。越大越挑不准 */
  pickNoise: 0.6,
};

export interface DeviceLimits {
  readonly pedestrians: number;
  readonly cars: number;
  readonly shadowMap: number;
  readonly particles: number;
  readonly holeSegments: number;
}

export const DESKTOP_LIMITS: DeviceLimits = { pedestrians: 320, cars: 160, shadowMap: 2048, particles: 900, holeSegments: 72 };
export const MOBILE_LIMITS: DeviceLimits = { pedestrians: 190, cars: 96, shadowMap: 1024, particles: 450, holeSegments: 48 };

/** 触屏设备（没有鼠标悬停、指针粗）按手机预算跑 */
export function isTouchDevice(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
}
