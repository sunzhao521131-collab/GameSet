/**
 * 翻倍贪吃蛇的规则和数值：全是纯函数和常量，不碰场景，调数值只改这里。
 * 规则的来龙去脉见同目录的 DESIGN.md。
 */

/** 总分到这个数就赢 */
export const WIN_TOTAL = 2048;
/** 场地半径。一个地面方块占 1×1 */
export const ARENA_RADIUS = 34;

/** 玩家的速度（单位 / 秒）。原版场地直径大约 15 秒的路程，我们 68 个单位，取 4.5 差不多 */
export const PLAYER_SPEED = 4.5;
/** 机器人的速度是玩家的多少倍，每条在这个范围里随机取一个 */
export const BOT_SPEED_RANGE = { min: 0.88, max: 0.98 } as const;
/** 蛇头的最大转向速度（弧度 / 秒）：按住才一直转，转满 90° 约 0.37 秒，慢一点更顺 */
export const PLAYER_TURN_RATE = 4.2;
export const BOT_TURN_RATE = 3.2;

/** 冲刺：速度倍率、体力能用几秒、耗尽后要回到多少才能再用、每秒回多少 */
export const SPRINT = { speed: 1.65, seconds: 3, unlock: 0.3, recharge: 1 / 5.5 } as const;

/**
 * 开局保护期：这么多秒内机器人不追玩家，也离玩家远远的，玩家的出生护盾正好盖满这段时间（见 graceSeconds）。
 * 只靠"机器人不追"挡不住路过的大蛇：保护期里被贴脸碾死的比保护期结束后还多；护盾到期时它们也已经被推开了
 */
export const HUNT_GRACE_SECONDS = 6;
export const BOT_SHIELD_SECONDS = 2;
/** 机器人被吃掉后隔几秒重生 */
export const BOT_RESPAWN_SECONDS = 4;
/** 开局保护期里，能吃掉玩家的蛇不和玩家靠得比这更近（绕着走） */
export const GRACE_KEEP_OUT = 10;
/**
 * 机器人越跑越慢：按蛇头值算的速度倍率。玩家的速度不变，所以被大蛇追的时候直线跑得掉
 * （大蛇头的击杀半径有 1.7 个单位，要是它又和你一样快，就躲不开了）
 */
export const botSpeedFactor = (head: number): number => clamp(1.06 - 0.03 * Math.log2(head / 2), 0.8, 1);

/** 机器人总分到了这个数之后开始消化变慢，好让玩家后期追得上 */
export const BOT_SLOWDOWN_TOTAL = 512;
/** 开局过了这么多秒之后，重生的机器人可以带着大一点的体型回来 */
export const BOT_RESPAWN_GROWUP_SECONDS = 60;

/** 场上保持多少个地面方块（再多的话吃得太快，熟练几十秒就通关了） */
export const CUBE_TARGET = 170;
/** 方块不够时每秒最多补几个 */
export const CUBE_REFILL_PER_SECOND = 8;
export const BOT_COUNT = 11;
/**
 * 迷宫里只放这么多条机器人。迷宫能走的格子只有圆场的三分之一多，11 条挤在一起，
 * 开局保护期一结束玩家身边就围着两三条大蛇（自动驾驶头几局有一半在 20 秒内被吃）
 */
export const MAZE_BOTS = 7;
/** 迷宫里机器人的开局体型：大蛇照样有，中个头的少两条 */
export const MAZE_BOT_TIERS = [
  { count: 2, total: [2, 14] },
  { count: 2, total: [16, 62] },
  { count: 2, total: [64, 254] },
  { count: 1, total: [256, 510] },
] as const;

/** 相邻两个方块的中心距是两者边长之和的多少倍 */
const BLOCK_GAP = 0.56;

/** 总分 → 从蛇头到蛇尾严格递减的 2 的幂，也就是总分的二进制分解 */
export function chainOf(total: number): number[] {
  const chain: number[] = [];
  for (let bit = 1 << 30; bit >= 1; bit >>= 1) {
    if (total & bit) chain.push(bit);
  }
  return chain;
}

/** 蛇头值：不超过 total 的最大的 2 的幂（total ≥ 1） */
export function headOf(total: number): number {
  return 1 << (31 - Math.clz32(total));
}

/** 蛇头边长：数值越大越大，到 2.2 封顶 */
export const headSize = (head: number): number => Math.min(2.2, 1.15 + 0.16 * Math.log2(head / 2));

/** 蛇身方块和地面方块的边长 */
export const cubeSize = (value: number): number => Math.min(1.1, 0.55 + 0.1 * Math.log2(value / 2));

/** 相邻两个方块（前一个 prev、后一个 next）的中心距 */
export const blockSpacing = (prevSize: number, nextSize: number): number => (prevSize + nextSize) * BLOCK_GAP;

/** 碰撞都按圆算，半径是边长的一半多一点 */
export const hitRadius = (size: number): number => size * 0.5;

/** 各个数值的颜色，下标是 log2(数值) - 1。越大越"热" */
export const VALUE_COLORS = [
  0x3fe3a4, 0x3ea6ff, 0x9068ff, 0xea55d6, 0xff5f73, 0xff9a2e, 0xffd23a, 0xa6e22e, 0x22cfc0, 0x5d6bff, 0xfff3b0,
] as const;

export function valueColor(value: number): number {
  return VALUE_COLORS[Math.log2(value) - 1] ?? 0xffffff;
}

/** 数字图集里的格子编号：图集 4×4，一格一个数值 */
export const ATLAS_COLUMNS = 4;
export const atlasCell = (value: number): number => Math.log2(value) - 1;

/**
 * 地面方块的数值按到场地中心的距离分带：小的在中间多，越往外越值钱。
 * 但每一带都要有刚出生（蛇头是 2）和头是 4 的蛇吃得下的方块，不然一离开中心就没东西可吃。
 * 每一项是 [离中心多远以内, [[数值, 权重], ...]]。
 */
const ZONES: readonly (readonly [number, readonly (readonly [number, number])[]])[] = [
  [12, [[2, 65], [4, 35]]],
  [23, [[2, 22], [4, 36], [8, 32], [16, 10]]],
  [Number.POSITIVE_INFINITY, [[2, 10], [4, 28], [8, 34], [16, 20], [32, 8]]],
];

export function cubeValueAt(distance: number, random: () => number = Math.random): number {
  const zone = ZONES.find(([limit]) => distance < limit) ?? ZONES[ZONES.length - 1];
  let roll = random() * zone[1].reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of zone[1]) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return zone[1][zone[1].length - 1][0];
}

/** 机器人的名字：两个词库各抽一个拼起来，比如"奶油猫" */
const NAME_HEADS = [
  '奶油', '芒果', '泡泡', '辣椒', '云朵', '月亮', '苏打', '布丁', '柠檬', '可可',
  '雪球', '抹茶', '焦糖', '薄荷', '桃子', '芝士', '汽水', '椰子', '莓果', '香草',
];
const NAME_TAILS = [
  '猫', '狗', '兔', '熊', '狐', '鸭', '蛙', '鼠', '鹿', '鹅', '虎', '熊猫', '鹦鹉', '水獭', '刺猬', '企鹅',
];

export function botNames(count: number): string[] {
  const pairs: string[] = [];
  for (const head of NAME_HEADS) for (const tail of NAME_TAILS) pairs.push(head + tail);
  // 洗一次牌，取前 count 个，保证不重名
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return pairs.slice(0, count);
}

/** 开局机器人的体型：条数和总分的范围，让排行榜一开局就有大有小 */
export const BOT_TIERS = [
  { count: 3, total: [2, 14] },
  { count: 4, total: [16, 62] },
  { count: 3, total: [64, 254] },
  { count: 1, total: [256, 510] },
] as const;

/**
 * 开局机器人的出生圈：离场地中心多远 [最近, 最远]。蛇越大出生得越远，
 * 不然玩家一睁眼就被几条大蛇围住，前几秒只能逃命
 */
export const BOT_SPAWN_RING = {
  small: [12, 26],
  medium: [17, 28],
  large: [24, 30],
} as const;

/** 机器人的总分到了多少算"中个头"、"大个子"，决定用哪个出生圈 */
export const BOT_MEDIUM_TOTAL = 16;
export const BOT_LARGE_TOTAL = 64;

/** 机器人的决策间隔（秒），每条在这个范围里随机取一个 */
export const BOT_THINK_RANGE = { min: 0.35, max: 0.7 } as const;
/**
 * 逃跑：能吃自己的蛇头离这么近并且朝着自己就跑。
 * 一开始是 9：大蛇冲刺起来一秒能蹿 9 个多单位，进了 9 才反应基本来不及，得给它留出转身的时间
 */
export const BOT_FLEE_RANGE = 12;
/** 狩猎：能吃的蛇的蛇头离这么近就追 */
export const BOT_HUNT_RANGE = 8;
/** 迷宫里的狩猎范围：墙多，逃跑要绕路，大蛇别追得那么远 */
export const MAZE_HUNT_RANGE = 6;
/** 迷宫里的开局保护期：地盘小、墙多，转个身就撞墙，给玩家多一点时间先长起来 */
export const MAZE_GRACE_SECONDS = 10;
/** 这个模式的开局保护期有多长：护盾盖满它，机器人这段时间里不追玩家、离玩家远远的 */
export const graceSeconds = (mode: Mode): number => (mode === 'maze' ? MAZE_GRACE_SECONDS : HUNT_GRACE_SECONDS);
/**
 * 保护期到点的时候，还有能吃玩家的蛇在这么近：保护期先不结束，等它走开。
 * 不然大蛇一直等在保护圈边上，护盾一没就扑上来（代打的数据里，迷宫一半的局死在保护期结束后的两秒之内）
 */
export const GRACE_END_RANGE = 8;
/** 但最多再等这么多秒，免得玩家躲在保护里不出来 */
export const GRACE_EXTEND_SECONDS = 6;
/**
 * 追玩家不许贴脸起手：离玩家不到这么远的大蛇先让开，拉开到这个距离之外才开始追。
 * 不然保护期一结束，正好路过的大蛇零点几秒就把玩家吃了，玩家什么都来不及看
 */
export const BOT_HUNT_NEAR = 5;
/**
 * 和玩家一样大的蛇，吃一个方块就变得比玩家大。它要是正好贴在玩家身边，下一帧就把玩家吃了，什么都来不及看。
 * 所以蛇头刚变得能吃玩家的机器人，离玩家不到 SUDDEN_RANGE 时，给玩家 SUDDEN_SECONDS 的护盾，
 * 这条蛇也按"不许贴脸起手"先让开
 */
export const SUDDEN_RANGE = 7;
export const SUDDEN_SECONDS = 1.5;
/** 觅食：在这么远以内挑方块 */
export const BOT_SEEK_RANGE = 22;

// ---------- 模式 ----------

/** 三个模式：无尽（合到 2048）、熔岩（活到最后）、迷宫（走出出口） */
export type Mode = 'endless' | 'lava' | 'maze';
export const MODES: readonly Mode[] = ['endless', 'lava', 'maze'];
export const MODE_INFO: Record<Mode, { readonly name: string; readonly goal: string; readonly key: string }> = {
  endless: { name: '无尽', goal: '合成 2048', key: '1' },
  lava: { name: '熔岩', goal: '熔岩吞岛，活到最后', key: '2' },
  maze: { name: '迷宫', goal: '长到蛇头 256，走出迷宫', key: '3' },
};

/**
 * 熔岩：一波 [从第几秒开始, 到第几秒结束, 这一波结束时的安全半径, 这一波结束时圆心偏移多少]。
 * 两波之间熔岩不动。110 秒之后安全区停在半径 5，到 LAVA_OVERTIME_AT 秒还有别人活着就按总分判。
 * 涨速是 0.3–0.7 个单位 / 秒，比蛇慢得多：熔岩本身追不上人，危险在于地盘越来越小。
 */
export const LAVA_WAVES = [
  { from: 12, to: 26, radius: 24, offset: 2 },
  { from: 40, to: 54, radius: 16, offset: 4 },
  { from: 68, to: 82, radius: 9, offset: 6 },
  { from: 96, to: 110, radius: 5, offset: 8 },
] as const;
/** 每一波开始前这么多秒提示 */
export const LAVA_WARN_SECONDS = 5;
export const LAVA_OVERTIME_AT = 170;
/**
 * 安全区的边不是光溜溜的圆：往里叠了 3 瓣和 5 瓣两个波纹。
 * 只往里凹、不往外凸（两个波纹都写成"1 + 正弦"再乘系数），所以边永远不会超过半径，
 * 开局时岛的最外圈不会凭空缺一块。
 */
export const LAVA_EDGE = { lobes: 0.05, ripple: 0.03 } as const;
/** 蛇头离熔岩不到这个距离时画面四边发红 */
export const LAVA_HEAT_RANGE = 6;
/** 机器人对熔岩的警觉距离：离熔岩不到这么多才发现要跑（每条每局随机一个） */
export const LAVA_CAUTION_RANGE = { min: 2, max: 9 } as const;
/**
 * 熔岩模式一场一共多少条蛇（含玩家），对应原版的 "21 left"。
 * 开局场上 11 条机器人，其余的在场下等着；死一条计数减一，场下还有人的话隔几秒空降补位。计数到 1 就是玩家赢。
 * 不设补位的话，光是机器人互相吃，半分钟就只剩两三条，"活到最后"太容易了。
 */
export const LAVA_ENTRANTS = 24;
/** 熔岩模式里，过了这个时间点狩猎范围变大（地盘小了，更容易打起来） */
export const LAVA_LATE_FROM = 54;
export const LAVA_LATE_HUNT_RANGE = 12;

/** 迷宫：MAZE_CELLS × MAZE_CELLS 的方格，中心格在原点；每间房 MAZE_ROOM × MAZE_ROOM，墙厚 1 格 */
export const MAZE_CELLS = 41;
export const MAZE_ROOMS = 5;
export const MAZE_ROOM = 7;
/** 门有多宽（格）。剩下没打通的相邻房间，再按这个概率多开一个门，形成环路 */
export const MAZE_DOOR = 4;
export const MAZE_EXTRA_DOOR = 0.35;
export const WALL_HEIGHT = 0.9;
/** 迷宫里能走的格子只有圆场的三分之一多一点，方块少放一些 */
export const MAZE_CUBE_TARGET = 64;
export const MAZE_CUBE_REFILL_PER_SECOND = 4;
/** 蛇头值到了这个数，出口才开 */
export const MAZE_EXIT_HEAD = 256;
export const CHEST_COUNT = 8;
export const MAGNET_COUNT = 3;
/** 磁铁：捡到以后这么多秒内，这么远以内吃得下的方块会被吸过来 */
export const MAGNET = { seconds: 6, range: 7, speed: 16 } as const;
/**
 * 打开一个宝箱加多少总分（谁开都一样）。一开始写的是"2 × 打开者的蛇头值"，
 * 实玩里大机器人开一个箱子就从 500 跳到 800 多，滚雪球太快；固定值对小蛇是惊喜，对大蛇只是零头。
 */
export const CHEST_VALUE = 32;

export const randomBetween = (min: number, max: number): number => min + Math.random() * (max - min);

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** 把角度差归一到 -π..π */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
