import * as THREE from 'three';
import {
  ARENA_RADIUS,
  BOT_SLOWDOWN_TOTAL,
  SPRINT,
  blockSpacing,
  botSpeedFactor,
  chainOf,
  cubeSize,
  headSize,
  wrapAngle,
} from './Rules';

/** 蛇走过的地方每挪这么远记一个点，蛇身沿着这些点排在蛇头后面 */
const TRAIL_STEP = 0.12;
const TRAIL_MAX_POINTS = 400;
/** 新方块长出来、方块合并时弹一下，各用多久 */
const GROW_SECONDS = 0.22;
const POP_SECONDS = 0.26;
/** 合并时方块最大弹到多大 */
const POP_SCALE = 0.38;
/** 蛇身的摆动：波往蛇尾传得多快、相邻两块差多少相位、摆多宽（乘以方块边长）；往上拱多高 */
const WAVE_SPEED = 7;
const WAVE_STEP = 0.9;
const WAVE_SWAY = 0.17;
const WAVE_HOP = 0.07;
const HOP_STEP = 1.3;
/** 拐弯时身子往里侧倾多少（弧度，乘以转向的快慢 0–1） */
const LEAN = 0.22;

/** 往共用的 Blocks 里加一个方块的办法，见 Blocks.add */
export type AddBlock = (x: number, z: number, size: number, color: THREE.Color, value: number, lift?: number, yaw?: number) => void;

export interface BodyBlock {
  value: number;
  size: number;
  readonly position: THREE.Vector3;
  /** 0–1，从 0 涨到 1：新长出来的方块从小变大 */
  grow: number;
  /** 1–0：合并时弹一下 */
  pop: number;
}

/** 一条蛇身上发生的事，游戏模块每帧 update 之后拿去放音效、粒子、提示 */
export type SnakeEvent = { type: 'merge'; position: THREE.Vector3; value: number } | { type: 'head-up'; from: number; to: number };

export interface SnakeOptions {
  readonly name: string;
  readonly total: number;
  readonly isPlayer: boolean;
  readonly speed: number;
  readonly turnRate: number;
}

/**
 * 一条蛇：总分、蛇身方块、移动和跟随。
 * 蛇身方块由 writeBlocks() 写进共用的 Blocks；蛇头放在 view 这个组里，由外面的模型去填。
 */
export class Snake {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly speed: number;
  readonly turnRate: number;

  /** 蛇头在地面上的位置，y 恒为 0 */
  readonly position = new THREE.Vector3();
  /** 朝向（弧度）：0 朝 +Z，π 朝 -Z，也就是画面上方 */
  angle = Math.PI;
  readonly direction = new THREE.Vector2(0, -1);
  /** 这一刻想朝哪走，null 表示保持方向 */
  desired: THREE.Vector2 | null = null;
  wantSprint = false;
  sprinting = false;
  /** 冲刺体力 0–1 */
  stamina = 1;
  /** 护盾还剩几秒，大于 0 时不会被吃也不会被咬尾 */
  shield = 0;
  /** 磁铁还剩几秒（迷宫模式） */
  magnet = 0;
  /**
   * 这一刻贴着的墙：法线 (nx, nz) 朝向蛇这一侧，sign 是该顺着墙往哪边滑。
   * 由 Arena.collideWalls 每帧在蛇走完之后写，下一帧转向时用，用完就清掉。
   */
  wall: { nx: number; nz: number; sign: number } | null = null;
  /** 上一次贴墙时贴的哪面、往哪边滑：正对着一面墙时分不出该往哪边，就沿着同一个方向接着滑（离开墙就清掉） */
  slide: { nx: number; nz: number; sign: number } | null = null;
  /** 这一刻真的在走动多少（1 = 全速，0 = 被挡住不动）：蛇身摆不摆、拱不拱看它 */
  motion = 1;
  /** 蛇头这一刻往上拱了多少（摆机器人的蛇头方块用） */
  hop = 0;
  private clock = 0;
  private lean = 0;
  private lastX = 0;
  private lastZ = 0;
  alive = true;
  kills = 0;
  /** 蛇头这个组：模型放在里面，位置、朝向、大小由蛇来定 */
  readonly view = new THREE.Group();
  readonly body: BodyBlock[] = [];
  /** 这一帧里蛇身上发生的事，游戏模块每帧 update 之后取走 */
  readonly events: SnakeEvent[] = [];

  private chain: number[] = [];
  private totalValue = 1;
  private readonly trail: THREE.Vector3[] = [];
  private readonly target = new THREE.Vector3();
  private headPop = 0;

  constructor(options: SnakeOptions) {
    this.name = options.name;
    this.isPlayer = options.isPlayer;
    this.speed = options.speed;
    this.turnRate = options.turnRate;
    this.syncChain(options.total, false);
    // 还没出生：spawn() 才会把它摆上场
    this.alive = false;
    this.view.visible = false;
  }

  get total(): number {
    return this.totalValue;
  }

  /** 蛇头值：总分里最大的那个 2 的幂 */
  get head(): number {
    return this.chain[0];
  }

  /** 蛇头边长 */
  get headSide(): number {
    return headSize(this.head);
  }

  get blockCount(): number {
    return this.chain.length;
  }

  /** 这一刻往里侧倾了多少（弧度）：拐弯的时候玩家的眼珠也往那边看 */
  get leanAngle(): number {
    return this.lean;
  }

  /** 蛇头这一刻的显示大小相对边长的倍数：合并时会弹一下 */
  get headScale(): number {
    return 1 + Math.sin(this.headPop * Math.PI) * POP_SCALE;
  }

  /** 出生（或重生）：放在 position，朝 angle，蛇身一次性在身后铺开 */
  spawn(position: THREE.Vector3, angle: number, total: number, shield: number): void {
    this.position.set(position.x, 0, position.z);
    this.angle = angle;
    this.direction.set(Math.sin(angle), Math.cos(angle));
    this.desired = null;
    this.wantSprint = false;
    this.sprinting = false;
    this.stamina = 1;
    this.shield = shield;
    this.magnet = 0;
    this.wall = null;
    this.slide = null;
    this.lean = 0;
    this.lastX = position.x;
    this.lastZ = position.z;
    this.alive = true;
    this.kills = 0;
    this.headPop = 0;
    this.events.length = 0;
    this.view.visible = true;

    this.syncChain(total, false);

    // 先在身后铺一条直线当"走过的路"，蛇身一出生就是展开的
    this.trail.length = 0;
    const steps = Math.ceil(this.bodyLength() / TRAIL_STEP);
    for (let i = steps; i >= 1; i--) {
      this.trail.push(
        new THREE.Vector3(
          this.position.x - this.direction.x * i * TRAIL_STEP,
          0,
          this.position.z - this.direction.y * i * TRAIL_STEP,
        ),
      );
    }
    this.trail.push(this.position.clone());
    for (const block of this.body) {
      block.position.set(this.position.x, 0, this.position.z);
      block.grow = 1;
    }
    this.follow(1);
    this.placeView();
  }

  update(dt: number): void {
    if (!this.alive) return;
    this.events.length = 0;
    this.shield = Math.max(0, this.shield - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    this.clock += dt;
    const wall = this.wall;
    // 这次贴墙的信息只用一帧；还贴着的话 Arena.collideWalls 这一帧走完会再写
    this.wall = null;

    // 机器人越大越慢，玩家速度不变：被大蛇追的时候跑得掉
    const base = this.isPlayer ? this.speed : this.speed * botSpeedFactor(this.head);
    // 上一帧实际挪了多远（算上被墙推回来的）：和全速比一下，就是"真的在走"多少
    const moved = Math.hypot(this.position.x - this.lastX, this.position.z - this.lastZ) / Math.max(dt, 1e-4);
    this.motion += (THREE.MathUtils.clamp(moved / base, 0, 1) - this.motion) * (1 - Math.exp(-dt * 10));
    this.lastX = this.position.x;
    this.lastZ = this.position.z;

    // 冲刺：体力用光之后要回到 SPRINT.unlock 才能再按出来
    const canSprint = this.sprinting ? this.stamina > 0 : this.stamina >= SPRINT.unlock;
    this.sprinting = this.wantSprint && canSprint;
    this.stamina = THREE.MathUtils.clamp(
      this.stamina + (this.sprinting ? -1 / SPRINT.seconds : SPRINT.recharge) * dt,
      0,
      1,
    );

    // 想朝哪个角度走；null 表示保持方向
    let heading: number | null = null;
    if (this.desired) {
      let dx = this.desired.x;
      let dy = this.desired.y;
      if (wall) {
        // 贴着墙：去掉往墙里扎的那一半，剩下的就是沿着墙滑的方向；一点都不剩就按滑动的方向走
        const into = dx * wall.nx + dy * wall.nz;
        if (into < 0) {
          dx -= into * wall.nx;
          dy -= into * wall.nz;
        }
        if (dx * dx + dy * dy < 0.05) {
          dx = -wall.nz * wall.sign;
          dy = wall.nx * wall.sign;
        }
      }
      heading = Math.atan2(dx, dy);
    } else if (wall) {
      // 没人操纵也会顺着墙滑，不会顶死在墙上
      heading = Math.atan2(-wall.nz * wall.sign, wall.nx * wall.sign);
    }
    if (heading !== null) {
      const difference = wrapAngle(heading - this.angle);
      const capacity = this.turnRate * dt;
      const turn = THREE.MathUtils.clamp(difference, -capacity, capacity);
      this.angle += turn;
      this.direction.set(Math.sin(this.angle), Math.cos(this.angle));
      // 拐得越急，身子往里侧倾得越多；回正的时候慢慢立回来
      const steering = capacity > 1e-6 ? turn / capacity : 0;
      this.lean += (steering * LEAN - this.lean) * (1 - Math.exp(-dt * 8));
    } else {
      this.lean *= Math.exp(-dt * 8);
    }

    const velocity = base * (this.sprinting ? SPRINT.speed : 1);
    this.position.x += this.direction.x * velocity * dt;
    this.position.z += this.direction.y * velocity * dt;
    // 场地边缘：只把超出半径的那部分挪回来，另一个分量还在，所以是沿着边滑而不是停住
    const limit = ARENA_RADIUS - this.headSide * 0.5;
    const distance = Math.hypot(this.position.x, this.position.z);
    if (distance > limit) {
      this.position.x *= limit / distance;
      this.position.z *= limit / distance;
    }

    const last = this.trail[this.trail.length - 1];
    if (!last || last.distanceToSquared(this.position) >= TRAIL_STEP * TRAIL_STEP) {
      this.trail.push(this.position.clone());
      if (this.trail.length > TRAIL_MAX_POINTS) this.trail.shift();
    }
    this.follow(dt);

    this.headPop = Math.max(0, this.headPop - dt / POP_SECONDS);
    for (const block of this.body) {
      block.grow = Math.min(1, block.grow + dt / GROW_SECONDS);
      block.pop = Math.max(0, block.pop - dt / POP_SECONDS);
    }
    this.placeView();
  }

  /** 吃到一个方块，或者从别的蛇那里抢来一段 */
  gain(value: number): void {
    if (!this.alive || value <= 0) return;
    // 机器人太大了以后消化变慢（吃到手的按 512 / 总分 折算），越接近 2048 长得越慢，玩家后期才追得上
    const digest = !this.isPlayer ? Math.min(1, BOT_SLOWDOWN_TOTAL / this.totalValue) : 1;
    this.syncChain(this.totalValue + Math.max(1, Math.round(value * digest)), true);
  }

  /**
   * 被咬尾：从第 k 块开始（k ≥ 1，0 是蛇头）到蛇尾都归别人，返回被咬掉的总值。
   * 被咬掉的方块在哪、长什么样，调用方在调用之前自己看 body。
   * 蛇身是规范分解，砍掉尾巴之后剩下的还是规范分解，不用重新排。
   */
  cutFrom(k: number): number {
    if (k < 1 || k >= this.chain.length) return 0;
    let lost = 0;
    for (let i = k; i < this.chain.length; i++) lost += this.chain[i];
    this.syncChain(this.totalValue - lost, false);
    return lost;
  }

  die(): void {
    if (!this.alive) return;
    this.alive = false;
    this.sprinting = false;
    this.view.visible = false;
  }

  /** 第 k 块的中心：0 是蛇头，其余是蛇身 */
  blockPosition(k: number, out: THREE.Vector3): THREE.Vector3 {
    if (k === 0) return out.set(this.position.x, 0, this.position.z);
    const block = this.body[k - 1];
    return block ? out.copy(block.position) : out.copy(this.position);
  }

  /** 蛇身方块拉直有多长 */
  private bodyLength(): number {
    let length = 0;
    for (let k = 1; k < this.chain.length; k++) length += blockSpacing(this.side(k - 1), this.side(k));
    return length;
  }

  /**
   * 把蛇身方块写进共用的 Blocks。蛇身不是一串死方块：一边走一边左右轻轻摆（波从蛇头往蛇尾传），
   * 每一块又一点一点往上拱，像在爬；被墙挡住走不动的时候就不摆了。time 是对局时间。
   */
  writeBlocks(add: AddBlock, color: THREE.Color, colorOf: (value: number) => number, time = 0): void {
    if (!this.alive) return;
    for (let k = 0; k < this.body.length; k++) {
      const block = this.body[k];
      const bump = 1 + Math.sin(block.pop * Math.PI) * POP_SCALE;
      const size = block.size * block.grow * bump;
      if (size <= 0.001) continue;
      // 波往蛇尾传：越靠后的块相位越落后
      const wave = Math.sin(time * WAVE_SPEED - k * WAVE_STEP) * WAVE_SWAY * size * this.motion;
      const hop = Math.abs(Math.sin(time * WAVE_SPEED * 0.5 - k * HOP_STEP)) * WAVE_HOP * this.motion;
      // 摆的方向垂直于"这一块 → 它前面那一块"，第一块看蛇头
      const ahead = k === 0 ? this.position : this.body[k - 1].position;
      const dx = ahead.x - block.position.x;
      const dz = ahead.z - block.position.z;
      const length = Math.hypot(dx, dz);
      const sideX = length > 1e-4 ? -dz / length : 0;
      const sideZ = length > 1e-4 ? dx / length : 0;
      add(block.position.x + sideX * wave, block.position.z + sideZ * wave, size, color.setHex(colorOf(block.value)), block.value, hop);
    }
  }

  private side(k: number): number {
    return k === 0 ? this.headSide : this.body[k - 1].size;
  }

  /** 把蛇头组摆到位置上：大小随蛇头值变，合并时弹一下；走的时候一点一点往上拱，拐弯的时候身子往里侧倾 */
  private placeView(): void {
    const side = this.headSide * this.headScale;
    this.hop = Math.abs(Math.sin(this.clock * WAVE_SPEED * 0.5)) * WAVE_HOP * this.motion;
    this.view.position.set(this.position.x, side / 2 + this.hop, this.position.z);
    // 模型的脸画在本地 +Z，但镜头永远在蛇头后面：转 180°，脸就总是朝着镜头（和原版一样一直看着玩家）。
    // 机器人的 view 是空的，转不转都一样
    this.view.rotation.set(0, this.angle + Math.PI, -this.lean);
    this.view.scale.setScalar(side);
  }

  /** 摆蛇身：第 k 块跟在第 k-1 块后面，沿着走过的路量出中心距 */
  private follow(dt: number): void {
    let needed = 0;
    let walked = 0;
    let point = this.trail.length - 1;
    const ease = 1 - Math.exp(-dt * 22);

    for (let k = 1; k < this.chain.length; k++) {
      const block = this.body[k - 1];
      needed += blockSpacing(this.side(k - 1), this.side(k));
      while (point > 0) {
        const here = this.trail[point];
        const ahead = this.trail[point - 1];
        const span = here.distanceTo(ahead);
        if (walked + span >= needed) {
          this.target.lerpVectors(here, ahead, span > 1e-6 ? (needed - walked) / span : 0);
          break;
        }
        walked += span;
        point--;
      }
      if (point === 0) this.target.copy(this.trail[0]);
      block.position.lerp(this.target, ease);
    }
  }

  /**
   * 总分变了：重新分解。按位置对比新旧方块——同一个位置上数字变了就是合并，
   * 多出来的尾巴收掉，不够的从尾巴长出来。
   */
  private syncChain(total: number, animate: boolean): void {
    const beforeHead = this.chain[0];
    this.totalValue = Math.max(1, Math.round(total));
    this.chain = chainOf(this.totalValue);

    while (this.body.length > this.chain.length - 1) {
      const removed = this.body.pop();
      if (removed && animate) {
        this.events.push({ type: 'merge', position: removed.position.clone(), value: removed.value });
      }
    }
    while (this.body.length < this.chain.length - 1) {
      const value = this.chain[this.body.length + 1];
      const last = this.body[this.body.length - 1];
      this.body.push({
        value,
        size: cubeSize(value),
        position: last ? last.position.clone() : this.position.clone(),
        grow: animate ? 0 : 1,
        pop: 0,
      });
    }
    this.body.forEach((block, i) => {
      const value = this.chain[i + 1];
      if (block.value !== value) {
        block.value = value;
        block.size = cubeSize(value);
        block.grow = 1;
        if (animate) {
          block.pop = 1;
          this.events.push({ type: 'merge', position: block.position.clone(), value });
        }
      }
    });

    if (animate && beforeHead !== undefined && this.chain[0] !== beforeHead) {
      this.headPop = 1;
      if (this.chain[0] > beforeHead) this.events.push({ type: 'head-up', from: beforeHead, to: this.chain[0] });
    }
  }
}
