import * as THREE from 'three';
import { isLand } from './City';
import { Hole } from './Hole';
import { BOT_AI, HOLE_EAT_RATIO, type BotProfile } from './Rules';

/**
 * 七个 AI 黑洞。它们和玩家用同一个 Hole，区别只在「谁来决定往哪走」。
 *
 * 每隔零点几秒想一次「想去哪」：
 * 1. 有能吃我的黑洞靠近 → 跑（「谨慎」越高，跑得越早）
 * 2. 有我能吃的黑洞靠近 → 按「攻击性」追。追玩家最多连着追两三秒，然后歇一会儿再追：
 *    大黑洞比小玩家跑得快，一直追的话被盯上就跑不掉
 * 3. 不然就找吃的：在附近挑一个「分高、离得近、吞得动」的目标走过去；附近没吃的就随机游走
 *
 * 想去的方向不一定走得通，所以每一帧都先探一下前面：快顶上吞不动的楼、或者快下海了，就往左右偏一偏。
 * 追一个吃的追了一会儿却没靠近（多半隔着座楼），就先把它放一放，换一个。
 *
 * 操作水平体现在：速度系数、决策快慢、选方向时走神的概率。
 */

/** AI 放下的吃的，这么多米内的都先不挑 */
export const SKIP_RADIUS = 6;
/** 小黑洞离得这么近才追（米，另加自己半径的两倍） */
const HUNT_NEAR = 6;

/** AI 问外界三件事，这样它不用认识 Props 和 Buildings */
export interface BotWorld {
  /**
   * 在这个黑洞附近挑一个最划算的吃的（分高、离得近、吞得动），不要离 skip 里的点太近的。
   * 上一次的目标位置传进来，同一个目标给加分，免得在两个差不多的目标之间来回摇摆。
   */
  food(
    hole: Hole,
    lastX: number,
    lastZ: number,
    skip: readonly { readonly x: number; readonly z: number }[],
  ): { readonly x: number; readonly z: number } | null;
  /** 这个黑洞挪到某个位置会不会顶在吞不动的楼上 */
  blocked(hole: Hole, x: number, z: number): boolean;
  /** 现在能不能追这个黑洞（开局头几秒不追玩家） */
  canHunt(hole: Hole): boolean;
  /** 这个黑洞是不是玩家 */
  isPlayer(hole: Hole): boolean;
  /** 场上所有黑洞 */
  readonly holes: readonly Hole[];
}

/** 往前探多远：黑洞半径再加这么多米 */
const LOOK_AHEAD = 1.5;
/** 绕楼时依次试这么大的偏转（弧度），先试偏得少的 */
const DETOUR_STEPS = [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.45, 2.8] as const;
/** 一个吃的追了这么久还没靠近，就先放一放（秒） */
const GIVE_UP_SECONDS = 1.5;
/** 放下的吃的这么多秒内不再挑它 */
const SKIP_SECONDS = 8;
/** 同时最多记几个放下的位置 */
const SKIP_COUNT = 4;
/** 两轮追玩家之间隔不到这么久，就算同一阵追击（秒） */
const HUNT_BREAK = 1.5;

/** 一会儿再说的吃的 */
interface Skipped {
  x: number;
  z: number;
  /** 还剩几秒 */
  left: number;
}

interface Bot {
  readonly hole: Hole;
  readonly profile: BotProfile;
  /** 距离下次决策还有几秒 */
  thinkIn: number;
  /** 想往哪走（单位向量）：追、逃、找吃的、游走，由 think 决定 */
  wantX: number;
  wantZ: number;
  /** 实际往哪走（单位向量）：想走的方向被楼或海挡住时，会偏开一点 */
  dirX: number;
  dirZ: number;
  /** 被吃后还要几秒重生 */
  respawnIn: number;
  /** 随机游走的方向和剩余时间 */
  wanderX: number;
  wanderZ: number;
  wanderIn: number;
  /** 上一次选中的吃的在哪、追了多久、开始追时离多远；这一阵是不是在追它 */
  aimX: number;
  aimZ: number;
  aimFor: number;
  aimDistance: number;
  chasing: boolean;
  /** 这一阵追玩家累计追了多久；已经多久没追了（隔久了这一阵才算完）；追累了还要歇多久（追别的 AI 不算） */
  huntFor: number;
  huntIdle: number;
  huntRest: number;
  /** 追不上、先放一放的吃的在哪 */
  skipped: Skipped[];
  /** 上次绕楼是往左还是往右（1 或 -1）：一直绕同一边，免得在楼两边来回摇摆 */
  side: number;
}

export class Bots {
  readonly list: Bot[] = [];

  constructor(profiles: readonly BotProfile[], segments: number) {
    profiles.forEach((profile, index) => {
      const hole = new Hole(profile.name, new THREE.Color(profile.color), 0, 0, segments);
      hole.speedScale = BOT_AI.speedBase + profile.skill * BOT_AI.speedPerSkill;
      this.list.push({
        hole,
        profile,
        thinkIn: 0.1 + index * 0.06,
        wantX: 0,
        wantZ: 0,
        dirX: 0,
        dirZ: 0,
        respawnIn: 0,
        wanderX: 0,
        wanderZ: 0,
        wanderIn: 0,
        aimX: 0,
        aimZ: 0,
        aimFor: 0,
        aimDistance: 0,
        chasing: false,
        huntFor: 0,
        huntIdle: 0,
        huntRest: 0,
        skipped: [],
        side: Math.random() < 0.5 ? 1 : -1,
      });
    });
  }

  /** 开局：围成一圈站在玩家旁边 */
  reset(x: number, z: number, safeSeconds: number): void {
    this.list.forEach((bot, index) => {
      const angle = (index / this.list.length) * Math.PI * 2 + 0.45;
      const distance = 9 + (index % 3) * 1.8;
      bot.hole.reset(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance, safeSeconds);
      bot.thinkIn = 0.2 + index * 0.07;
      bot.wantX = 0;
      bot.wantZ = 0;
      bot.dirX = 0;
      bot.dirZ = 0;
      bot.respawnIn = 0;
      bot.wanderIn = 0;
      bot.aimFor = 0;
      bot.chasing = false;
      bot.huntFor = 0;
      bot.huntIdle = 0;
      bot.huntRest = 0;
      bot.skipped = [];
    });
  }

  update(dt: number, world: BotWorld): void {
    for (const bot of this.list) {
      if (bot.respawnIn > 0 || bot.hole.dying) continue;
      bot.thinkIn -= dt;
      if (bot.wanderIn > 0) bot.wanderIn -= dt;
      bot.huntRest = Math.max(0, bot.huntRest - dt);
      if (bot.thinkIn <= 0) {
        const interval = BOT_AI.thinkBase + (1 - bot.profile.skill) * BOT_AI.thinkPerSkill;
        bot.thinkIn = interval;
        this.think(bot, world, interval);
      }
      // 想走的方向前面走不通就偏开一点
      this.steer(bot, world);
      bot.hole.setDirection(bot.dirX, bot.dirZ, 1);
    }
  }

  /** 朝这个方向走一小段会不会顶楼、会不会下海 */
  private walkable(bot: Bot, world: BotWorld, angle: number): boolean {
    const { hole } = bot;
    // 越大越快，拐弯要花的时间也越长：往前多看一点，免得一头撞进吞不动的楼里
    const ahead = hole.radius + LOOK_AHEAD + hole.speed * 0.12;
    const x = hole.x + Math.cos(angle) * ahead;
    const z = hole.z + Math.sin(angle) * ahead;
    return isLand(x, z) && !world.blocked(hole, x, z);
  }

  /** 想走 want 方向；前面走不通就往左右偏，挑偏得最少、又走得通的那边 */
  private steer(bot: Bot, world: BotWorld): void {
    const angle = Math.atan2(bot.wantZ, bot.wantX);
    let heading = angle;
    if (!this.walkable(bot, world, angle)) {
      // 上次往哪边绕这次还往那边，那边实在绕不过去才换另一边
      for (const sign of [bot.side, -bot.side]) {
        const turn = DETOUR_STEPS.find((step) => this.walkable(bot, world, angle + step * sign));
        if (turn === undefined) continue;
        heading = angle + turn * sign;
        bot.side = sign;
        break;
      }
    }
    bot.dirX = Math.cos(heading);
    bot.dirZ = Math.sin(heading);
  }

  /** 想去哪：逃、追、找吃的、游走，四选一 */
  private think(bot: Bot, world: BotWorld, interval: number): void {
    const me = bot.hole;
    const { profile } = bot;

    // 放下的吃的过时了就忘掉
    for (const skipped of bot.skipped) skipped.left -= interval;
    bot.skipped = bot.skipped.filter((skipped) => skipped.left > 0);
    // 上一阵在追一个吃的，追了这么久却没靠近多少：多半隔着座楼，先放下它
    if (bot.chasing) {
      bot.aimFor += interval;
      const left = Math.hypot(bot.aimX - me.x, bot.aimZ - me.z);
      if (bot.aimFor >= GIVE_UP_SECONDS && left > bot.aimDistance - bot.aimFor * me.speed * 0.4) {
        bot.skipped.push({ x: bot.aimX, z: bot.aimZ, left: SKIP_SECONDS });
        if (bot.skipped.length > SKIP_COUNT) bot.skipped.shift();
        bot.aimFor = 0;
      }
    }

    const guarded = me.safeSeconds > 0;
    let fleeX = 0;
    let fleeZ = 0;
    let danger = 0;
    let huntX = 0;
    let huntZ = 0;
    let hunting = false;
    let huntIsPlayer = false;
    let nearestPrey = Infinity;

    for (const other of world.holes) {
      if (other === me || !other.active || other.dying || other.safeSeconds > 0 || guarded) continue;
      const dx = me.x - other.x;
      const dz = me.z - other.z;
      const distance = Math.hypot(dx, dz) || 1;
      if (other.radius >= me.radius * HOLE_EAT_RATIO) {
        // 对方够大、又离得近才跑。跑得太早只会光顾着跑、忘了吃
        const alert = other.radius * 2.5 + 3 + profile.caution * 5;
        if (distance < alert) {
          const weight = (alert - distance) / alert;
          danger += weight;
          fleeX += (dx / distance) * weight;
          fleeZ += (dz / distance) * weight;
        }
      } else if (
        me.radius >= other.radius * HOLE_EAT_RATIO &&
        world.canHunt(other) &&
        distance < me.radius * 2 + HUNT_NEAR &&
        distance < nearestPrey
      ) {
        // 对方够小、又几乎撞上了才追：追一个会跑的洞很费时间，追不上就不如去吃东西
        nearestPrey = distance;
        huntX = -dx / distance;
        huntZ = -dz / distance;
        hunting = true;
        huntIsPlayer = world.isPlayer(other);
      }
    }

    let dirX = 0;
    let dirZ = 0;
    bot.chasing = false;
    if (danger > 0.2) {
      dirX = fleeX;
      dirZ = fleeZ;
    } else {
      // 追别的 AI 不限时；追玩家最多追一小阵，追累了歇一会儿再追
      const hunt = hunting && Math.random() < profile.aggression && (!huntIsPlayer || bot.huntRest <= 0);
      // 每一轮都按攻击性重新决定追不追，所以是追追停停的：停得不久就算同一阵
      if (huntIsPlayer && bot.huntFor > 0) {
        bot.huntIdle += interval;
        if (bot.huntIdle >= HUNT_BREAK) bot.huntFor = 0;
      }
      if (hunt && huntIsPlayer) {
        bot.huntFor += interval;
        bot.huntIdle = 0;
        if (bot.huntFor >= BOT_AI.huntSeconds) {
          bot.huntFor = 0;
          bot.huntRest = BOT_AI.huntRest;
        }
      }
      if (hunt) {
        dirX = huntX;
        dirZ = huntZ;
      } else {
        // 手越潮越容易走神：这一次决策不看吃的，随便晃一阵（ AI 比人弱就弱在这里 ）
        const distracted = Math.random() < BOT_AI.distractBase + (1 - profile.skill) * BOT_AI.distractPerSkill;
        // 找吃的：让外界在自己的活动范围内挑一个最划算的目标，朝它走
        const food = distracted ? null : world.food(me, bot.aimX, bot.aimZ, bot.skipped);
        if (food) {
          const dx = food.x - me.x;
          const dz = food.z - me.z;
          const distance = Math.hypot(dx, dz) || 1;
          bot.chasing = true;
          // 换了目标才重新计时；还是原来那个就接着追
          if (Math.hypot(food.x - bot.aimX, food.z - bot.aimZ) > 1) {
            bot.aimX = food.x;
            bot.aimZ = food.z;
            bot.aimFor = 0;
            bot.aimDistance = distance;
          }
          dirX = dx / distance;
          dirZ = dz / distance;
        } else {
          // 没在找吃的（走神了，或者附近没吃的）：随便挑个方向走一阵，同时稍微往岛心靠
          if (bot.wanderIn <= 0) {
            const angle = Math.random() * Math.PI * 2;
            bot.wanderX = Math.cos(angle);
            bot.wanderZ = Math.sin(angle);
            bot.wanderIn = 1 + Math.random() * 2;
          }
          dirX = bot.wanderX - me.x / 190;
          dirZ = bot.wanderZ - me.z / 190;
        }
      }
      // 找吃的的时候也稍微让着点危险
      if (danger > 0) {
        dirX += fleeX * 3;
        dirZ += fleeZ * 3;
      }
    }

    // 前面是海：掉头往岛心走
    const ahead = Math.max(6, me.radius * 2);
    if (!isLand(me.x + dirX * ahead, me.z + dirZ * ahead)) {
      dirX = -me.x;
      dirZ = -me.z;
    }
    const length = Math.hypot(dirX, dirZ);
    bot.wantX = length > 0 ? dirX / length : 0;
    bot.wantZ = length > 0 ? dirZ / length : 0;
  }

  dispose(): void {
    for (const bot of this.list) bot.hole.dispose();
  }
}
