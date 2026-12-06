import { cardValue, type PlayerStats, type SkillCard } from './Skills';

/**
 * 自动试玩的机器人：替玩家瞄准、替玩家挑卡，用来跑平衡和做回归测试。
 *
 * 地址后面加上 ?bot=1 就会让它上场，例如：
 *   /games/snakeVsHuman/?bot=1&speed=20&picks=greedy
 * speed 是游戏快进的倍数；picks 是挑卡的方式：greedy 每张都挑最好的，smart 六成挑最好的，random 乱挑；
 * delay 是技能面板出来以后它想多久再挑（毫秒），想给面板截图就把它调大。
 * 每过一关（或者守不住的时候）它会往控制台打一行 [sv] 开头的报告，里面有这一关的用时、命中率和冲击波占的伤害。
 *
 * 不带 bot 也可以加 ?stage=5，直接从第 5 关打起（重开也还是从这一关开始），用来看后面关卡的赛道和配色。
 */

export type BotStyle = 'greedy' | 'smart' | 'random';

export interface BotOptions {
  readonly style: BotStyle;
  readonly speed: number;
  readonly delay: number;
}

export function readBotOptions(search: string): BotOptions | null {
  const params = new URLSearchParams(search);
  if (!params.has('bot')) return null;
  const style = params.get('picks');
  const speed = Number(params.get('speed') ?? 20);
  const delay = Number(params.get('delay') ?? 40);
  return {
    style: style === 'random' || style === 'smart' ? style : 'greedy',
    speed: Number.isFinite(speed) ? Math.max(1, Math.min(60, speed)) : 20,
    delay: Number.isFinite(delay) ? Math.max(0, Math.min(60000, delay)) : 40,
  };
}

/** 地址参数 ?stage=N：从第几关打起。没写就是第 1 关 */
export function readStartStage(search: string): number {
  const value = Number(new URLSearchParams(search).get('stage') ?? 1);
  return Number.isFinite(value) ? Math.max(1, Math.min(99, Math.floor(value))) : 1;
}

export class Bot {
  constructor(
    readonly style: BotStyle,
    private readonly random: () => number,
  ) {}

  /** 三张卡里挑哪一张 */
  pick(cards: readonly SkillCard[], stats: PlayerStats): number {
    if (this.style === 'random' || (this.style === 'smart' && this.random() >= 0.6)) {
      return Math.floor(this.random() * cards.length);
    }
    let best = 0;
    for (let index = 1; index < cards.length; index++) {
      if (cardValue(stats, cards[index]) > cardValue(stats, cards[best])) best = index;
    }
    return best;
  }
}
