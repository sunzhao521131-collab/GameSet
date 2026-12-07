/**
 * 数值规则：每一关的蛇有多长、多硬、多快，玩家、子弹和冲击波的基础数值。
 *
 * 这里只有算术，不碰 three.js 和界面。想调难度，看 stageConfig()、hpGrowth() 和 Skills.ts；
 * 调完可以用机器人跑一遍（地址后面加 ?bot=1），它会按这些规则替你打，报告每关的用时。
 */

import type { LayoutId } from './Track';

/** 玩家、子弹和冲击波的基础数值，也就是一个技能都没捡的时候 */
export const BASE = {
  /** 每发子弹的伤害 */
  damage: 6,
  /** 两次齐射之间隔多少秒 */
  volleyInterval: 0.22,
  /** 齐射间隔的下限。再快的射速并进伤害里，每秒总伤害不变，画面上也不会糊成一片 */
  minVolleyInterval: 0.06,
  /** 子弹速度（米 / 秒） */
  bulletSpeed: 60,
  /** 暴击率，以及暴击是普通伤害的多少倍。暴击又少又狠，红色的大数字就是它 */
  critChance: 0,
  critMultiplier: 12,
  /** 玩家生命，以及蛇头几秒咬一口 */
  playerHp: 100,
  biteInterval: 1.5,
  /** 冲击波：充多久放一次、扫到多远。画面最远的角落离圆台 47 米，48 米足够扫过整个画面 */
  shockInterval: 10,
  shockRadius: 48,
} as const;

/**
 * 冲击波每扫到一节，打掉的血相当于照着正前方那一路的火力连打这么多秒。
 * 每 10 秒一次、每次顶 1.5 秒，大约占玩家总伤害的一两成，子弹仍然是主角。
 * 它不用瞄准、每一滴都打在血上，所以打得越吃力越显得有用。
 */
export const WAVE_SECONDS = 1.5;

/** 三种赛道布局轮流出场的顺序 */
const LAYOUT_ORDER: readonly LayoutId[] = ['spiral', 'loop', 'mirror'];

/** 主题的数量。每过 THEME_STAGES 关换一次配色 */
export const THEME_COUNT = 3;
const THEME_STAGES = 3;

/**
 * 从第 stage 关到下一关，蛇身血量乘上多少：4.8 + 0.32 × stage。
 *
 * 每一关玩家大约捡 5 张卡，火力涨 4 到 6 倍（会挑的涨得多，乱挑的涨得少）。
 * 倍数跟着卡片的收益走，而且一关比一关高一点，所以前几关还能越打越猛，
 * 到第 5–8 关开始被蛇追上。用机器人实测（各跑一局，波动有两三关）：乱挑卡的守到第 4–5 关，
 * 六成挑最好的第 6–11 关，每张都挑最好的第 9–12 关；一关 30–50 秒。
 * 想整体调难调易，改 HP_BASE；想调"后期追得多快"，改这里的斜率。
 */
const hpGrowth = (stage: number) => 4.8 + 0.32 * stage;

/** 第 1 关血量的基准 */
const HP_BASE = 78;

export interface StageConfig {
  /** 第几关，从 1 开始 */
  readonly index: number;
  readonly layout: LayoutId;
  /** 用第几套配色 */
  readonly theme: number;
  /** 蛇身有几节带数字的节段。不算蛇头、尾尖和宝箱 */
  readonly segments: number;
  /** 蛇身里夹着几个宝箱 */
  readonly boxes: number;
  /** 这一关节段血量的基准，实际血量见 segmentHp() */
  readonly hpScale: number;
  /** 蛇头从出现到爬到圆台旁要多少秒。越往后越急 */
  readonly arriveIn: number;
  /** 蛇头咬一口掉多少生命 */
  readonly bite: number;
  /** 挡子弹的木箱摆在哪里（地面坐标） */
  readonly crates: readonly (readonly [number, number])[];
}

/**
 * 上一关被蛇咬过，下一关的血量就乘上这个数（最低降到 RELIEF_FLOOR 倍）；没被咬则恢复一些。
 * 挑卡挑得差的玩家靠它在头几关缓一口气；一路提前打完的玩家永远乘 1，感觉不到它的存在。
 */
export const RELIEF_STEP = 0.7;
export const RELIEF_RECOVER = 1.25;
export const RELIEF_FLOOR = 0.2;

/**
 * 第 stage 关（从 1 开始）的设置。relief 是上面说的那个折扣，由游戏按玩家上一关的表现传进来。
 */
export function stageConfig(stage: number, relief = 1): StageConfig {
  const n = Math.max(0, stage - 1);
  let growth = 1;
  for (let stage = 1; stage <= n; stage++) growth *= hpGrowth(stage);

  const layout = LAYOUT_ORDER[n % LAYOUT_ORDER.length];
  return {
    index: stage,
    layout,
    theme: Math.floor(n / THEME_STAGES) % THEME_COUNT,
    segments: Math.min(56, 24 + 4 * n),
    boxes: stage < 4 ? 1 : 2,
    hpScale: HP_BASE * growth * relief,
    arriveIn: Math.max(44, 56 - 1.7 * n),
    bite: Math.min(40, 10 + 2 * n),
    crates: layout === 'loop' ? CRATES_IN_LOOP : [],
  };
}

/** 回环赛道里，大环左边和掉头弯之间那块草地上摆四个木箱，挡住朝左边射过去的子弹 */
const CRATES_IN_LOOP: readonly (readonly [number, number])[] = [
  [-12, -1.5],
  [-8.6, -1.5],
  [-12, 2.3],
  [-8.6, 2.3],
];

/**
 * 蛇身第 index 节的血量（index 从蛇头那头数起，0 到 count − 1）。
 * 越靠近蛇尾越硬：头几节是基准的 0.6 倍，尾节是 3 倍。
 */
export function segmentHp(config: StageConfig, index: number, count: number): number {
  const t = count > 1 ? index / (count - 1) : 1;
  return Math.max(1, Math.round(config.hpScale * (0.6 + 2.4 * t ** 1.5)));
}

/** 宝箱比它旁边的蛇身硬得多 */
export function boxHp(config: StageConfig): number {
  return Math.round(config.hpScale * 5);
}

/** 木箱的血量 */
export function crateHp(config: StageConfig): number {
  return Math.round(config.hpScale * 1.2);
}

/** 蛇的速度：要在 config.arriveIn 秒里爬完 distance 米 */
export function snakeSpeed(config: StageConfig, distance: number): number {
  return distance / config.arriveIn;
}

/** 打掉一点血得一分，另外每过一关有一笔过关奖励 */
export function clearBonus(stage: number): number {
  return 500 * stage * stage;
}

/** 消灭一节蛇身得到的技能能量；宝箱算三节 */
export const ENERGY_PER_KILL = 1;
export const ENERGY_PER_BOX = 3;

/** 第 panel 次技能面板（从 0 数）要攒多少能量。一次比一次多 */
function panelCost(panel: number, segments: number): number {
  return Math.max(3, Math.round(segments * (0.13 + 0.03 * panel)));
}

/** 攒满 nextPanelAt(panel) 点能量，就轮到第 panel 次技能面板 */
export function nextPanelAt(panel: number, segments: number): number {
  let total = 0;
  for (let index = 0; index <= panel; index++) total += panelCost(index, segments);
  return total;
}

/** 每一关可以免费把技能卡换几次 */
export const REROLLS_PER_STAGE = 1;

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'] as const;

/**
 * 把血量写成节段顶上显示的样子：999 以内是整数，往后用 K、M、B……
 * 小数点后最多留一位，而且只在位数还空得出来的时候留。
 */
export function formatNumber(value: number): string {
  const safe = Math.max(0, value);
  const group = Math.min(SUFFIXES.length - 1, Math.max(0, Math.floor(Math.log10(safe) / 3)));
  const scaled = safe / 1000 ** group;
  if (group === 0) return String(Math.round(scaled));
  // 保留一位小数之后还是三位数的话，就去掉小数位，比如 99.6K 写成 100K
  const digits = scaled >= 99.95 ? String(Math.round(scaled)) : scaled.toFixed(1).replace(/\.0$/, '');
  return `${digits}${SUFFIXES[group]}`;
}
