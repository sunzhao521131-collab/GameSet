import * as THREE from 'three';
import {
  BOT_FLEE_RANGE,
  CHEST_VALUE,
  BOT_HUNT_RANGE,
  BOT_SEEK_RANGE,
  BOT_THINK_RANGE,
  HUNT_GRACE_SECONDS,
  randomBetween,
} from './Rules';
import type { Arena, Bounds, GroundCube } from './Arena';
import type { Snake } from './Snake';

/** 逃命时往两侧偏开的角度，免得直着撞到场地边上 */
const FLEE_SPREAD = Math.PI / 3;
/** 排斥力的影响范围 */
const CUBE_AVOID_RANGE = 3.2;
const WALL_AVOID_RANGE = 2.6;
const EDGE_AVOID_RANGE = 5;
const HEAD_AVOID_RANGE = 7;
/** 目标点离场地边至少这么远 */
const GOAL_MARGIN = 3;
/** 躲熔岩的时候体力剩到这个数以下就不冲了 */
const PANIC_SPRINT_STAMINA = 0.3;
/** 躲熔岩时比自己的警觉距离再多往里留这么多 */
const LAVA_SLACK = 3;
/** 开局不追玩家的那几秒里，能吃玩家的蛇头和玩家至少离这么远 */
const GRACE_DISTANCE = 5;

/**
 * 机器人的脑子：隔一小会儿做一次决定（躲熔岩 > 逃命 > 狩猎 > 觅食），
 * 每帧朝"目标点"转，再叠加躲开障碍的推力。迷宫里目标点会先经过寻路，所以会绕墙、过门。
 * 不追玩家的时间窗、消化变慢这些让玩家喘气的规则在 Rules 和 Snake 里。
 */
export class BotBrain {
  private thinkIn = Math.random() * BOT_THINK_RANGE.max;
  private readonly goal = new THREE.Vector2();
  /** 借给 Snake.desired 的那个向量，每帧原地改 */
  readonly desired = new THREE.Vector2();
  private readonly push = new THREE.Vector2();
  private readonly waypoint = new THREE.Vector2();
  private readonly nearby: GroundCube[] = [];
  private readonly nearbyWalls: number[] = [];
  /** 狩猎范围（熔岩模式过了前半程会变大） */
  huntRange = BOT_HUNT_RANGE;
  /** 对熔岩的警觉距离：离熔岩不到这么远才发现要跑。熔岩模式每局由游戏模块给每条蛇设一个 */
  caution = 0;

  update(dt: number, self: Snake, snakes: readonly Snake[], arena: Arena, elapsed: number): void {
    this.thinkIn -= dt;
    if (this.thinkIn <= 0) {
      this.thinkIn = randomBetween(BOT_THINK_RANGE.min, BOT_THINK_RANGE.max);
      this.think(self, snakes, arena, elapsed);
    }

    const x = self.position.x;
    const z = self.position.z;
    // 迷宫里先看路线上往前第 3 格在哪；其它模式下就是目标点本身
    arena.route(x, z, this.goal.x, this.goal.y, this.waypoint);
    this.desired.set(this.waypoint.x - x, this.waypoint.y - z);
    if (this.desired.lengthSq() < 0.04) this.desired.copy(self.direction);
    this.desired.normalize();
    this.push.set(0, 0);

    // 吃不下的方块是硬的，提前拐开
    arena.nearby(x, z, CUBE_AVOID_RANGE, this.nearby);
    for (const cube of this.nearby) {
      if (cube.value <= self.head) continue;
      this.pushAway(x - cube.x, z - cube.z, 1.1);
    }

    // 迷宫的墙：别蹭着墙走
    arena.wallsNear(x, z, WALL_AVOID_RANGE, this.nearbyWalls);
    for (let i = 0; i < this.nearbyWalls.length; i += 2) {
      this.pushAway(x - this.nearbyWalls[i], z - this.nearbyWalls[i + 1], 1.5);
    }

    // 快到边了往里让一让。熔岩模式不靠这一条：那边是"躲熔岩"，每条蛇的警觉距离不一样，才有蛇会被烧到
    if (!arena.edgeMargin) this.avoidEdge(x, z, arena.bounds);

    // 能吃自己的蛇头：离得越近推得越狠
    for (const other of snakes) {
      if (other === self || !other.alive) continue;
      const distance = Math.hypot(other.position.x - x, other.position.z - z);
      if (other.head > self.head) {
        if (distance < HEAD_AVOID_RANGE) {
          this.pushAway(x - other.position.x, z - other.position.z, ((HEAD_AVOID_RANGE - distance) / HEAD_AVOID_RANGE) * 3);
        }
        continue;
      }
      // 开局不追玩家的那几秒：能吃玩家的蛇也别"路过"时蹭到它，离它稍微远一点
      if (other.isPlayer && elapsed < HUNT_GRACE_SECONDS && distance < GRACE_DISTANCE) {
        this.pushAway(x - other.position.x, z - other.position.z, 2.5);
      }
    }

    this.desired.add(this.push);
    if (this.desired.lengthSq() > 1e-6) this.desired.normalize();
    self.desired = this.desired;
  }

  private think(self: Snake, snakes: readonly Snake[], arena: Arena, elapsed: number): void {
    const x = self.position.x;
    const z = self.position.z;

    // 0. 躲熔岩：离熔岩不到自己的警觉距离，丢下手头的事往里挪。
    //    只挪到警觉距离再往里一点为止，不是一路跑到圆心——不然开局大家全都冲向玩家出生的地方
    if (arena.edgeMargin) {
      const margin = arena.edgeMargin(x, z);
      if (margin < this.caution) {
        self.wantSprint = margin < this.caution * 0.6 && self.stamina > PANIC_SPRINT_STAMINA;
        const toCenterX = arena.bounds.x - x;
        const toCenterZ = arena.bounds.z - z;
        const toCenter = Math.hypot(toCenterX, toCenterZ) || 1;
        const step = Math.min(Math.max(0, this.caution + LAVA_SLACK - margin), toCenter);
        this.goal.set(x + (toCenterX / toCenter) * step, z + (toCenterZ / toCenter) * step);
        return;
      }
    }

    // 1. 逃命：有能吃自己的蛇头凑得很近，而且正朝这边来
    let threat: Snake | null = null;
    let threatDistance = Number.POSITIVE_INFINITY;
    for (const other of snakes) {
      if (other === self || !other.alive || other.head <= self.head) continue;
      const dx = x - other.position.x;
      const dz = z - other.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > BOT_FLEE_RANGE || distance >= threatDistance) continue;
      // 已经贴到脸上就不用看方向了；隔得远时只躲真的冲过来的
      const closing = distance > 1e-6 ? (dx * other.direction.x + dz * other.direction.y) / distance : 1;
      if (distance > 4 && closing < 0.2) continue;
      threat = other;
      threatDistance = distance;
    }
    if (threat) {
      self.wantSprint = self.stamina > 0.5;
      this.fleeGoal(x, z, threat.position.x, threat.position.z, arena.bounds);
      return;
    }

    // 2. 狩猎：自己大一级以上，对方的蛇头就在附近
    let prey: Snake | null = null;
    let preyDistance = Number.POSITIVE_INFINITY;
    for (const other of snakes) {
      if (other === self || !other.alive || other.shield > 0) continue;
      if (self.head < other.head * 2) continue;
      if (other.isPlayer && elapsed < HUNT_GRACE_SECONDS) continue;
      const distance = Math.hypot(other.position.x - x, other.position.z - z);
      if (distance < this.huntRange && distance < preyDistance) {
        prey = other;
        preyDistance = distance;
      }
    }
    if (prey) {
      self.wantSprint = preyDistance > 3 && self.stamina > 0.35;
      // 追它蛇头前面一点的地方
      this.goal.set(prey.position.x + prey.direction.x * 2, prey.position.z + prey.direction.y * 2);
      return;
    }

    // 3. 觅食：在方块和没开的宝箱里挑最值的那个（宝箱值 CHEST_VALUE）；附近什么都没有就往场地里走
    self.wantSprint = false;
    const cube = arena.pickCube(x, z, BOT_SEEK_RANGE, self.head);
    const chest = arena.pickChest(x, z, BOT_SEEK_RANGE);
    const cubeScore = cube ? cube.value / (Math.hypot(cube.x - x, cube.z - z) + 6) : 0;
    const chestScore = chest ? CHEST_VALUE / (chest.distance + 6) : 0;
    if (chest && chestScore > cubeScore) {
      this.goal.set(chest.chest.x, chest.chest.z);
    } else if (cube) {
      this.goal.set(cube.x, cube.z);
    } else {
      const distance = Math.hypot(x, z);
      this.goal.set(distance > 1 ? -x * 0.6 : 0, distance > 1 ? -z * 0.6 : 0);
    }
  }

  /** 逃跑的目标点：背对着威胁，必要时往切线方向偏，保证目标点还在边界里面 */
  private fleeGoal(x: number, z: number, threatX: number, threatZ: number, bounds: Bounds): void {
    let awayX = x - threatX;
    let awayZ = z - threatZ;
    const length = Math.hypot(awayX, awayZ) || 1;
    awayX /= length;
    awayZ /= length;
    // 10 个单位以外离圆心有多远
    const reach = (dirX: number, dirZ: number): number =>
      Math.hypot(x + dirX * 10 - bounds.x, z + dirZ * 10 - bounds.z);
    if (reach(awayX, awayZ) > bounds.radius - GOAL_MARGIN) {
      // 贴着半径方向转：往哪边转离圆心近就往哪边
      const cos = Math.cos(FLEE_SPREAD);
      const sin = Math.sin(FLEE_SPREAD);
      const leftX = awayX * cos - awayZ * sin;
      const leftZ = awayX * sin + awayZ * cos;
      const rightX = awayX * cos + awayZ * sin;
      const rightZ = -awayX * sin + awayZ * cos;
      if (reach(leftX, leftZ) < reach(rightX, rightZ)) {
        awayX = leftX;
        awayZ = leftZ;
      } else {
        awayX = rightX;
        awayZ = rightZ;
      }
    }
    this.goal.set(x + awayX * 12, z + awayZ * 12);
  }

  /** 快到边界了：往圆心方向推，越近推得越狠 */
  private avoidEdge(x: number, z: number, bounds: Bounds): void {
    const dx = x - bounds.x;
    const dz = z - bounds.z;
    const fromCenter = Math.hypot(dx, dz);
    const edgeLeft = bounds.radius - EDGE_AVOID_RANGE - fromCenter;
    if (edgeLeft >= 0 || fromCenter < 1e-6) return;
    const strength = (-edgeLeft / EDGE_AVOID_RANGE) * 2.4;
    this.push.x -= (dx / fromCenter) * strength;
    this.push.y -= (dz / fromCenter) * strength;
  }

  /** 把一个"离开的方向"按强弱累加到 push 上；离得越近推得越狠 */
  private pushAway(dx: number, dz: number, strength: number): void {
    const distanceSquared = dx * dx + dz * dz + 0.05;
    this.push.x += (dx / distanceSquared) * strength;
    this.push.y += (dz / distanceSquared) * strength;
  }
}
