import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import { Buildings } from './Buildings';
import { Bots, SKIP_RADIUS, type BotWorld } from './Bots';
import { City, SHORE, buildingPoints, isLand, type BuildingSpawn } from './City';
import { Hole } from './Hole';
import { Hud, type BoardRow } from './Hud';
import { createBuildingMaterial, createFadeableVertexMaterial, createVertexMaterial } from './Materials';
import { loadGeometries } from './Models';
import { Particles } from './Particles';
import { Shockwaves } from './Shockwaves';
import { Props, PED_AI, type PropItem } from './Props';
import {
  BOTS,
  BOT_AI,
  CAMERA,
  COUNTDOWN_SECONDS,
  DESKTOP_LIMITS,
  EAT_RATIO,
  HOLE_EAT_OVERLAP,
  HOLE_EAT_RATIO,
  LEVELS,
  MATCH_SECONDS,
  MOBILE_LIMITS,
  PLAYER_COLOR,
  PLAYER_GRACE_SECONDS,
  RESPAWN_SAFE_SECONDS,
  RESPAWN_SECONDS,
  RESPAWN_SCORE_KEEP,
  RIVAL_BONUS,
  SAFE_SECONDS,
  isTouchDevice,
  levelForScore,
  type DeviceLimits,
} from './Rules';
import { Sfx } from './Sfx';
import { World } from './World';
import { damp, range, type VertexGeometry } from './util';

/**
 * 黑洞吞城：一局 2 分钟的排位赛。玩家和七个 AI 黑洞在同一座海岛小城里比谁吞得多。
 *
 * 这里只做「把各部分接起来」：规则数值在 Rules.ts，城在 City.ts，能吞的东西在 Props / Buildings，
 * AI 在 Bots.ts，天地环境在 World.ts，界面在 Hud.ts。
 */

/** 城市的种子：固定它，每局都是同一座城 */
const CITY_SEED = 20261206;
/** 摇杆：拖出这么多像素才算动了，最多拖这么远（拖到头就是全速） */
const DEAD_ZONE = 6;
const MAX_TRAVEL = 60;
/** 名牌大概有多宽的一半：贴边的名牌往画面里收这么多 */
const TAG_HALF = 46;
/** 物件大到这个尺寸吞下去时镜头会震 */
const BIG_SIZE = 2.2;
/** 预警箭头离画面左右、下边缘多远 */
const WARN_MARGIN = 56;
/** 预警箭头离画面上边缘多远：要让开正上方的倒计时 */
const WARN_TOP = 150;
/** 预警标签的中心离洞口上缘多高（标签自己有一半高度） */
const WARN_LIFT = 38;

type Phase = 'countdown' | 'playing' | 'ending';
type EndKind = 'time' | 'eaten';

/** 升级时冲出去的那圈金光 */
const LEVEL_COLOR = new THREE.Color('#ffd76a');

const NO_HOLES: readonly Hole[] = [];

interface Projected {
  x: number;
  y: number;
  front: boolean;
}

/** 每帧复用的名牌 / 预警位置，所以字段可写 */
interface MutableTag {
  x: number;
  y: number;
  visible: boolean;
  level: number;
}

interface MutableWarn {
  x: number;
  y: number;
  angle: number;
  text: string;
}

export class HoleFeast implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, 3400);
  /** ctx.end() 之后继续播多久收尾画面，结束时按情况改 */
  outro = 4.5;

  private readonly ctx: GameContext;
  private readonly mobile: boolean;
  private readonly limits: DeviceLimits;
  private readonly world: World;
  private readonly city: City;
  private readonly holes: Hole[] = [];
  private readonly player: Hole;
  private readonly bots: Bots;
  private readonly buildings: Buildings;
  private readonly props: Props;
  private readonly particles: Particles;
  private readonly shockwaves: Shockwaves;
  /** 升级时视野猛地张开一点：1 是刚发生，慢慢回到 0 */
  private fovKick = 0;
  private readonly hud: Hud;
  private readonly sfx = new Sfx();
  private readonly botWorld: BotWorld;

  private phase: Phase = 'countdown';
  private countdown = 0;
  private lastCountShown = 0;
  private timeLeft = MATCH_SECONDS;
  private lastTickSecond = -1;
  private endingFor = 0;
  /** 收尾画面还剩这么多秒时把界面收成只剩排行榜（外壳的结束面板紧接着出来） */
  private boardOnlyAt = 3.6;
  private shake = 0;
  private cameraDistance = 0;
  private lookX = 0;
  private lookZ = 0;
  private stickX = 0;
  private stickY = 0;
  private pointerWasDown = false;
  private eatSoundAt = 0;
  private popPoints = 0;
  private popCount = 0;
  /** 手里攒着的飘分已经等了多久（秒） */
  private popWait = 0;
  /** 浮尘的发放进度：攒够 1 个放一粒 */
  private moteCarry = 0;
  private reportedScore = -1;
  private shownLevel = 1;
  private hudWidth = 0;
  private hudHeight = 0;
  private readonly point = new THREE.Vector3();
  private readonly tagViews: MutableTag[] = [];
  private readonly warnView: MutableWarn = { x: 0, y: 0, angle: 0, text: '' };
  private debugHandle: { __holeFeast?: unknown; __holeFeastAI?: unknown; __holeFeastPed?: unknown } | null = null;

  constructor(ctx: GameContext, geometries: ReadonlyMap<string, VertexGeometry>) {
    this.ctx = ctx;
    this.mobile = isTouchDevice();
    this.limits = this.mobile ? MOBILE_LIMITS : DESKTOP_LIMITS;

    this.city = new City(CITY_SEED);
    this.world = new World(this.scene, ctx.renderer, this.city.ground, this.limits.shadowMap);

    const vertexMaterial = createVertexMaterial();
    const buildingMaterial = createBuildingMaterial();
    // 楼的附加件单独一个可淡出的材质：楼挡住玩家时，屋顶和雨篷也要跟着变透明
    const pieceMaterial = createFadeableVertexMaterial();
    this.props = new Props(this.city, vertexMaterial, this.limits, geometries, this.mobile, {
      onSwallow: (item, hole) => this.onSwallowProp(item, hole),
    });
    this.buildings = new Buildings(this.city.buildings, buildingMaterial, pieceMaterial, {
      onSwallow: (spawn, hole) => this.onSwallowBuilding(spawn, hole),
    });
    this.scene.add(this.props.group, this.buildings.group);

    this.player = new Hole('你', new THREE.Color(PLAYER_COLOR), 0, 0, this.limits.holeSegments);
    this.bots = new Bots(BOTS, this.limits.holeSegments);
    this.holes = [this.player, ...this.bots.list.map((bot) => bot.hole)];
    for (const hole of this.holes) {
      this.scene.add(hole.group);
      this.tagViews.push({ x: 0, y: 0, visible: false, level: 1 });
    }

    this.particles = new Particles(this.limits.particles);
    this.shockwaves = new Shockwaves();
    this.scene.add(this.shockwaves.group);
    this.scene.add(this.particles.points);

    this.hud = new Hud(ctx.hud, this.holes.map((hole) => hole.name), [PLAYER_COLOR, ...BOTS.map((bot) => bot.color)]);
    this.botWorld = {
      holes: this.holes,
      food: (hole, lastX, lastZ, skip) => this.bestFood(hole, lastX, lastZ, skip),
      blocked: (hole, x, z) => this.buildings.blocked(hole, x, z),
      canHunt: (hole) => hole !== this.player || !this.playerShielded(),
      isPlayer: (hole) => hole === this.player,
    };

    this.resetMatch();
    this.hud.setVisible(false);

    // 带上 ?debug 时把游戏挂到 window 上，方便自动试玩和查问题
    if (new URLSearchParams(location.search).has('debug')) {
      this.debugHandle = window as unknown as { __holeFeast?: unknown; __holeFeastAI?: unknown; __holeFeastPed?: unknown };
      this.debugHandle.__holeFeast = this;
      // AI 和行人的手感数值也挂出来，方便不动代码就试不同的强度
      this.debugHandle.__holeFeastAI = BOT_AI;
      this.debugHandle.__holeFeastPed = PED_AI;
    }
  }

  static async create(ctx: GameContext): Promise<HoleFeast> {
    const geometries = await loadGeometries();
    return new HoleFeast(ctx, geometries);
  }

  // ------------------------------------------------------------ 外壳回调

  onStart(): void {
    this.resetMatch();
    this.hud.reset();
    this.hud.setVisible(true);
    this.hud.showHint(this.mobile ? '按住屏幕拖动，移动黑洞' : 'WASD / 方向键移动，也可以按住鼠标拖动');
    // 「开始游戏」就是第一次用户手势，这之后才允许出声
    this.sfx.startAmbient();
  }

  onPause(): void {
    this.sfx.pauseAmbient();
    this.hud.setDim(true);
  }

  onResume(): void {
    this.sfx.resumeAmbient();
    this.hud.setDim(false);
  }

  onEnd(): void {
    this.sfx.stopAmbient();
  }

  dispose(): void {
    if (this.debugHandle) delete this.debugHandle.__holeFeast;
    this.sfx.dispose();
    this.hud.dispose();
    this.particles.dispose();
    this.shockwaves.dispose();
    this.props.dispose();
    this.buildings.dispose();
    for (const hole of this.holes) hole.dispose();
    this.bots.dispose();
    this.world.dispose();
  }

  // ------------------------------------------------------------ 一局的生命周期

  private resetMatch(): void {
    this.phase = 'countdown';
    this.countdown = COUNTDOWN_SECONDS;
    this.lastCountShown = 0;
    this.timeLeft = MATCH_SECONDS;
    this.lastTickSecond = -1;
    this.endingFor = 0;
    this.shake = 0;
    this.popPoints = 0;
    this.popCount = 0;
    this.popWait = 0;
    this.reportedScore = -1;
    this.shownLevel = 1;
    this.pointerWasDown = false;
    this.props.reset();
    this.buildings.reset();
    this.particles.clear();
    this.shockwaves.clear();
    this.fovKick = 0;
    const { x, z } = this.city.spawn;
    this.player.reset(x, z, SAFE_SECONDS + COUNTDOWN_SECONDS);
    this.bots.reset(x, z, SAFE_SECONDS + COUNTDOWN_SECONDS);
    for (const hole of this.holes) hole.sync(0);
    this.snapCamera();
    this.writeHoles();
    this.presentHud();
  }

  update(dt: number, time: number): void {
    if (this.phase === 'countdown') {
      this.tickCountdown(dt, time);
    } else if (this.phase === 'playing') {
      this.tickPlaying(dt, time);
    } else {
      this.tickEnding(dt, time);
    }
    this.present(dt, time);
  }

  private tickCountdown(dt: number, time: number): void {
    this.countdown -= dt;
    const left = Math.ceil(this.countdown / (COUNTDOWN_SECONDS / 3));
    if (left > 0 && left !== this.lastCountShown) {
      this.lastCountShown = left;
      this.hud.callout(String(left), '', 'time');
      this.sfx.play('tick');
    }
    // 倒数时谁都不动，只让黑洞的个儿和保护期计时
    for (const hole of this.holes) hole.update(dt, time);
    if (this.countdown <= 0) {
      this.phase = 'playing';
      this.hud.callout('开始！', '吞掉比你小的东西', 'violet');
      this.sfx.play('go');
    }
  }

  private tickPlaying(dt: number, time: number): void {
    this.timeLeft -= dt;
    this.readInput();
    this.bots.update(dt, this.botWorld);
    for (const hole of this.holes) {
      if (!hole.active) continue;
      hole.update(dt, time);
      if (hole.dying) continue;
      this.buildings.collide(hole);
      this.keepOnIsland(hole);
    }
    this.props.update(dt, time, this.holes);
    this.buildings.update(dt);
    this.resolveHoles();
    if (this.phase !== 'playing') return;
    this.respawnBots(dt);

    if (this.timeLeft <= 0) {
      this.endMatch('time', '');
      return;
    }
    const second = Math.ceil(this.timeLeft);
    if (second !== this.lastTickSecond && second <= 10) {
      this.lastTickSecond = second;
      this.sfx.play('tick', second <= 5 ? 1 : 0.45);
      // 最后 5 秒屏幕中央出大号数字
      if (second <= 5) this.hud.callout(String(second), '', 'time');
    }
  }

  private tickEnding(dt: number, time: number): void {
    this.endingFor += dt;
    // 收尾画面里只播动画：已经掉进去的东西继续掉，正在被吃的洞继续缩
    for (const hole of this.holes) {
      if (hole.dying) hole.update(dt, time);
    }
    this.props.update(dt, time, NO_HOLES);
    this.buildings.update(dt);
    if (this.endingFor >= this.boardOnlyAt) this.hud.showBoardOnly();
  }

  private endMatch(kind: EndKind, eaterName: string): void {
    this.phase = 'ending';
    this.outro = kind === 'time' ? 4.5 : 2.8;
    this.boardOnlyAt = this.outro - 0.9;
    for (const hole of this.holes) hole.setDirection(0, 0, 0);
    const rank = this.playerRank();
    const score = Math.round(this.player.score);
    const place = `第 ${rank} 名`;
    if (kind === 'time') {
      this.hud.showBanner('时间到', place, `得分 ${score.toLocaleString('zh-CN')}`, rank <= 3 ? 'gold' : 'violet');
    } else {
      this.hud.showBanner(`被 ${eaterName} 吞掉了`, place, `得分 ${score.toLocaleString('zh-CN')}`, 'danger');
    }
    this.sfx.stopAmbient();
    this.sfx.play(kind === 'time' ? 'finish' : 'eaten');
    this.ctx.setScore(score);
    this.reportedScore = score;
    this.ctx.end();
  }

  /** 玩家现在排第几（同分时玩家在前） */
  private playerRank(): number {
    let rank = 1;
    for (const bot of this.bots.list) {
      if (bot.hole.score > this.player.score) rank++;
    }
    return rank;
  }

  // ------------------------------------------------------------ 玩法

  private readInput(): void {
    const pointer = this.ctx.input.pointer;
    if (pointer.down) {
      if (!this.pointerWasDown) {
        this.pointerWasDown = true;
        this.stickX = pointer.px;
        this.stickY = pointer.py;
      }
      const dx = pointer.px - this.stickX;
      const dy = pointer.py - this.stickY;
      const length = Math.hypot(dx, dy);
      const travel = Math.min(length, MAX_TRAVEL);
      const unit = length > 0 ? travel / length : 0;
      this.hud.setStick(this.stickX, this.stickY, this.stickX + dx * unit, this.stickY + dy * unit);
      // 画面上的右、下就是世界里的 +x、+z
      if (length > DEAD_ZONE) {
        this.player.setDirection(dx, dy, (length - DEAD_ZONE) / (MAX_TRAVEL - DEAD_ZONE));
        if (length > DEAD_ZONE * 3) this.hud.hideHint();
      } else {
        this.player.setDirection(0, 0, 0);
      }
      return;
    }
    if (this.pointerWasDown) {
      this.pointerWasDown = false;
      this.hud.hideStick();
    }
    const x = this.ctx.input.axisX();
    const y = this.ctx.input.axisY();
    if (x !== 0 || y !== 0) this.hud.hideHint();
    this.player.setDirection(x, y, x !== 0 || y !== 0 ? 1 : 0);
  }

  /** 黑洞不能离开海岛：出了岸就按到岸线以内 */
  private keepOnIsland(hole: Hole): void {
    const straight = SHORE - 3;
    const diagonal = 2 * SHORE - 28;
    const a = Math.min(straight, Math.abs(hole.x));
    const b = Math.min(straight, Math.abs(hole.z));
    const scale = a + b > diagonal ? diagonal / (a + b) : 1;
    hole.x = Math.sign(hole.x) * a * scale;
    hole.z = Math.sign(hole.z) * b * scale;
  }

  /**
   * 开局头几秒玩家还不会被吃。AI 是围着玩家出生的，刚上手的人总在出生广场附近打转，
   * 不保护的话不是被追死，而是被去吃同一批小件的 AI 路过顺手吞掉。
   */
  private playerShielded(): boolean {
    return this.timeLeft > MATCH_SECONDS - PLAYER_GRACE_SECONDS;
  }

  /** 黑洞吃黑洞：够大、离得够近、双方都不在保护期 */
  private resolveHoles(): void {
    for (const eater of this.holes) {
      if (!eater.hunting) continue;
      for (const prey of this.holes) {
        if (prey === eater || !prey.hunting) continue;
        if (prey === this.player && this.playerShielded()) continue;
        if (eater.radius < prey.radius * HOLE_EAT_RATIO) continue;
        const distance = Math.hypot(eater.x - prey.x, eater.z - prey.z);
        if (distance < eater.radius * HOLE_EAT_OVERLAP) {
          this.devourHole(eater, prey);
          if (this.phase !== 'playing') return;
        }
      }
    }
  }

  private devourHole(eater: Hole, prey: Hole): void {
    const bonus = Math.round(prey.score * RIVAL_BONUS);
    prey.startDying(eater);
    eater.addScore(prey.score * RIVAL_BONUS);
    eater.pulse = 1;
    this.particles.burst(prey.x, prey.z, prey.color, prey.radius, this.limits.particles * 0.14, true);
    this.shockwaves.spawn(eater.x, eater.z, eater.color, eater.radius * 1.1, eater.radius * 3.2, 0.8, 1.4);
    if (prey === this.player) {
      // 玩家被吞这一局就结束了，分数原样留着去结算；扣分只给会重生的 AI
      this.shake = 1;
      this.endMatch('eaten', eater.name);
      return;
    }
    prey.score *= RESPAWN_SCORE_KEEP;
    prey.level = levelForScore(prey.score);
    const bot = this.bots.list.find((candidate) => candidate.hole === prey);
    if (bot) bot.respawnIn = RESPAWN_SECONDS;
    if (eater === this.player) {
      this.shake = 1;
      this.hud.flash(true);
      this.hud.callout(`吞掉了 ${prey.name}！`, `奖励 ${bonus} 分`, 'violet');
      this.sfx.play('eatHole');
    } else {
      this.sfx.play('eatHole', 0.45);
    }
  }

  private respawnBots(dt: number): void {
    for (const bot of this.bots.list) {
      if (bot.respawnIn <= 0) continue;
      bot.respawnIn -= dt;
      if (bot.respawnIn > 0) continue;
      const spot = this.findRespawn(bot.hole);
      bot.hole.reset(spot.x, spot.z, RESPAWN_SAFE_SECONDS, true);
      this.buildings.collide(bot.hole);
      bot.thinkIn = 0;
    }
  }

  /**
   * AI 找吃的：在这个黑洞附近挑一个「分高、离得近、吞得动」的东西。
   * 离上次的目标很近的候选加一分，这样 AI 不会在两个差不多的目标之间来回摇摆。
   * skip 是这个 AI 已经追不上、放下的位置，附近的先不挑。
   */
  private bestFood(
    hole: Hole,
    lastX: number,
    lastZ: number,
    skip: readonly { readonly x: number; readonly z: number }[],
  ): { readonly x: number; readonly z: number } | null {
    const limit = hole.radius * EAT_RATIO;
    let best = 0;
    let x = 0;
    let z = 0;
    const consider = (px: number, pz: number, points: number, size: number, idle: boolean) => {
      if (!idle || size > limit) return;
      for (const point of skip) {
        if (Math.hypot(px - point.x, pz - point.z) < SKIP_RADIUS) return;
      }
      const distance = Math.hypot(px - hole.x, pz - hole.z);
      const stick = Math.hypot(px - lastX, pz - lastZ) < 4 ? 1.6 : 1;
      const noise = 1 - BOT_AI.pickNoise / 2 + Math.random() * BOT_AI.pickNoise;
      const score = (points / (distance + 3)) * noise * stick;
      if (score > best) {
        best = score;
        x = px;
        z = pz;
      }
    };
    const { foodRange, buildingRange } = BOT_AI;
    this.props.forEachNear(hole.x, hole.z, foodRange, (item) => consider(item.x, item.z, item.points, item.size, item.state === 'idle'));
    this.buildings.near(hole.x, hole.z, buildingRange, (item) => consider(item.spawn.x, item.spawn.z, item.points, item.size, item.state === 'idle'));
    return best > 0 ? { x, z } : null;
  }

  /** 给重生 AI 挑地方：离所有吃得动它的黑洞至少 60 米，挑不到就挑最远的 */
  private findRespawn(small: Hole): { readonly x: number; readonly z: number } {
    let best = { x: 0, z: 0 };
    let bestDistance = -1;
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = range(Math.random, -150, 150);
      const z = range(Math.random, -150, 150);
      if (!isLand(x, z)) continue;
      let nearest = Infinity;
      for (const other of this.holes) {
        if (other === small || !other.active) continue;
        if (other.radius < small.radius * HOLE_EAT_RATIO) continue;
        nearest = Math.min(nearest, Math.hypot(other.x - x, other.z - z));
      }
      if (nearest >= 60) return { x, z };
      if (nearest > bestDistance) {
        bestDistance = nearest;
        best = { x, z };
      }
    }
    return best;
  }

  private onSwallowProp(item: PropItem, hole: Hole): void {
    const big = item.size >= BIG_SIZE;
    hole.addScore(item.points);
    hole.pulse = Math.min(1, hole.pulse + (big ? 0.6 : 0.25));
    this.particles.burst(item.x, item.z, hole.color, hole.radius, big ? 16 : 4, big);
    // 吞下大东西：一圈光从洞口冲出去
    if (big) this.shockwaves.spawn(item.x, item.z, hole.color, hole.radius * 1.1, hole.radius * 2.6, 0.5, 0.9);
    if (hole !== this.player) return;
    this.popPoints += item.points;
    this.popCount++;
    if (big) this.shake = 1;
    const now = performance.now();
    // 小东西一次吞一堆，声音要限频
    if (big || now - this.eatSoundAt > 75) {
      this.eatSoundAt = now;
      this.sfx.play(item.size < 0.6 ? 'eatSmall' : big ? 'eatBig' : 'eatMid', big ? 1 : 0.5);
    }
  }

  private onSwallowBuilding(spawn: BuildingSpawn, hole: Hole): void {
    const points = buildingPoints(spawn.category);
    hole.addScore(points);
    hole.pulse = 1;
    this.particles.dust(spawn.x, spawn.z, Math.max(spawn.w, spawn.d) / 2, 20);
    this.shockwaves.spawn(spawn.x, spawn.z, hole.color, hole.radius * 1.1, hole.radius * 3, 0.75, 1.3);
    if (hole !== this.player) return;
    this.shake = 1;
    this.hud.flash(false);
    this.popPoints += points;
    this.popCount++;
    this.sfx.play('eatBig');
  }

  // ------------------------------------------------------------ 每帧的画面

  private present(dt: number, time: number): void {
    // 每个黑洞洞口一直有小碎屑往里掉
    const feedRate = this.mobile ? 6 : 13;
    for (const hole of this.holes) {
      if (hole.active && Math.random() < dt * feedRate) this.particles.feed(hole.x, hole.z, hole.color, hole.radius, 1);
    }
    // 阳光里的浮尘：镜头越高，光点越大、铺得越开；窄屏只往前后铺
    this.moteCarry += dt * (this.mobile ? 3 : 7);
    if (this.moteCarry >= 1) {
      const distance = this.cameraDistance;
      const scale = Math.max(1, distance / 30);
      const halfX = distance * Math.min(0.95, 0.3 * (this.ctx.size.width / Math.max(1, this.ctx.size.height)) + 0.1);
      while (this.moteCarry >= 1) {
        this.moteCarry -= 1;
        this.particles.mote(
          this.lookX + (Math.random() - 0.5) * halfX * 2,
          0.6 + Math.random() * 6 * scale,
          this.lookZ - distance * 0.1 + (Math.random() - 0.5) * distance * 1.4,
          (0.16 + Math.random() * 0.14) * scale,
        );
      }
    }
    this.particles.update(dt);
    this.shockwaves.update(dt);
    this.updateCamera(dt);
    const horizontal = this.cameraDistance * Math.cos(CAMERA.pitch);
    const height = this.cameraDistance * Math.sin(CAMERA.pitch);
    this.props.setView(this.cameraDistance);
    this.props.cull(this.camera);
    this.world.update(time, this.camera, this.player.x, this.player.z, horizontal);
    this.buildings.updateFade(this.player, height, horizontal);
    this.writeHoles();
    this.presentHud(dt);
  }

  private snapCamera(): void {
    this.cameraDistance = this.targetDistance();
    this.lookX = this.player.x;
    this.lookZ = this.player.z;
    this.updateCamera(0);
  }

  private targetDistance(): number {
    // 竖屏时画面窄，镜头要拉远一点才看得够宽
    const aspect = this.ctx.size.width / Math.max(1, this.ctx.size.height);
    const portrait = THREE.MathUtils.clamp((1.5 / aspect) ** 0.6, 1, 1.7);
    return CAMERA.distance * this.player.radius ** CAMERA.exponent * portrait;
  }

  private updateCamera(dt: number): void {
    this.cameraDistance = damp(this.cameraDistance, this.targetDistance(), 0.6, dt);
    const horizontal = this.cameraDistance * Math.cos(CAMERA.pitch);
    const height = this.cameraDistance * Math.sin(CAMERA.pitch);
    // 往前进方向稍微看过去一点
    const speed = Math.hypot(this.player.vx, this.player.vz);
    const lead = speed > 0.01 ? Math.min(5, this.player.radius * 0.9) / speed : 0;
    this.lookX = damp(this.lookX, this.player.x + this.player.vx * lead, 0.36, dt);
    this.lookZ = damp(this.lookZ, this.player.z + this.player.vz * lead, 0.36, dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const jitter = this.shake * this.shake * 0.4;
    this.camera.position.set(this.lookX + (Math.random() - 0.5) * jitter, height, this.lookZ + horizontal + (Math.random() - 0.5) * jitter * 0.5);
    // 升级时视野猛地张开一点再收回来
    this.fovKick = damp(this.fovKick, 0, 0.4, dt);
    this.camera.fov = CAMERA.fov + this.fovKick * 3.5;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.lookX, 0, this.lookZ);
    // 裁剪要读镜头的逆矩阵，渲染之前先把它更新好
    this.camera.updateMatrixWorld();
  }

  /** 把所有在场的黑洞写给地面着色器，让它把这些地方挖掉 */
  private writeHoles(): void {
    const uniforms = this.world.holes;
    let count = 0;
    for (const hole of this.holes) {
      if (!hole.active || hole.visualScale <= 0.01) continue;
      uniforms.uHoles.value[count].set(hole.x, hole.z, hole.radius * hole.visualScale, 0);
      count++;
    }
    uniforms.uHoleCount.value = count;
  }

  /**
   * 世界坐标换算成画面上的位置（CSS 像素）。
   * 每次都返回新对象：调用的地方常常连着问两个点再比较，共用一个对象的话前一个结果会被后一个盖掉。
   */
  private project(x: number, y: number, z: number): Projected {
    this.point.set(x, y, z).project(this.camera);
    return {
      x: (this.point.x + 1) * 0.5 * this.ctx.size.width,
      y: (1 - this.point.y) * 0.5 * this.ctx.size.height,
      front: this.point.z > -1 && this.point.z < 1,
    };
  }

  private presentHud(dt = 0): void {
    const width = this.ctx.size.width;
    const height = this.ctx.size.height;
    // 画面大小变了，顶上的界面块跟着换位置（窄屏还会把排行榜换成一行名次），重量一次
    if (width !== this.hudWidth || height !== this.hudHeight) {
      this.hudWidth = width;
      this.hudHeight = height;
      this.hud.measureTop();
    }
    this.hud.setScore(this.player.score, LEVELS, this.player.level);
    this.hud.setTimer(this.timeLeft);

    // 升级提示
    if (this.player.level > this.shownLevel && this.phase === 'playing') {
      this.shownLevel = this.player.level;
      const unlock = LEVELS[this.player.level - 1]?.unlocks ?? '';
      this.hud.callout(`LV ${this.player.level}`, unlock ? `现在可以吞：${unlock}` : '', 'gold');
      this.sfx.play('levelUp');
      // 一圈金光冲出去、溅一蓬金色的光点，镜头视野猛地张开一点
      this.shockwaves.spawn(this.player.x, this.player.z, LEVEL_COLOR, this.player.radius * 1.1, this.player.radius * 3.6, 0.9, 1.6);
      this.particles.burst(this.player.x, this.player.z, LEVEL_COLOR, this.player.radius, Math.round(this.limits.particles * 0.09), true);
      this.fovKick = 1;
      this.hud.flash(true);
    }

    // 分数报给外壳（结束面板和最高分用它）
    const score = Math.round(this.player.score);
    if (score !== this.reportedScore) {
      this.reportedScore = score;
      this.ctx.setScore(score);
    }

    // 飘分：小东西攒 0.18 秒一起飘一次（连着吞一串时不会满屏叠字），楼这样的大分数马上飘
    if (this.popPoints > 0 && this.phase === 'playing') {
      this.popWait += dt;
      if (this.popPoints >= 40 || this.popWait >= 0.18) {
        const where = this.project(this.player.x, 0.5, this.player.z - this.player.radius * 1.6);
        this.hud.pop(where.x, where.y, `+${this.popPoints}${this.popCount > 1 ? ` ×${this.popCount}` : ''}`, this.popPoints >= 40);
        this.popPoints = 0;
        this.popCount = 0;
        this.popWait = 0;
      }
    }

    // 预警：有吃得动我的黑洞在附近。先算它，名牌好给它让位
    const warn = this.warnView;
    let threat: Hole | null = null;
    let nearest = Infinity;
    if (this.player.hunting) {
      for (const other of this.holes) {
        if (other === this.player || !other.hunting || other.radius < this.player.radius * HOLE_EAT_RATIO) continue;
        const distance = Math.hypot(other.x - this.player.x, other.z - this.player.z);
        if (distance < 70 && distance < nearest) {
          nearest = distance;
          threat = other;
        }
      }
    }
    if (!threat) {
      this.hud.setWarn(null);
    } else {
      const where = this.project(threat.x, 0, threat.z);
      const edge = this.project(threat.x + threat.radius, 0, threat.z);
      const radiusPx = Math.abs(edge.x - where.x);
      // 标签是「箭头在上、字在下」一摞，这里算的是它的中心点离洞口多远（标签自己有一半高度）
      const lift = radiusPx * 1.2 + WARN_LIFT;
      warn.text = `${threat.name} · ${Math.round(nearest)} 米`;
      if (where.front && where.y > 0 && where.y < height - WARN_MARGIN && where.x > -40 && where.x < width + 40) {
        // 在画面里：标签贴着洞口，箭头指向它。上方放得下就放上方，放不下（会压到倒计时）就放下方
        const below = where.y - lift < WARN_TOP;
        warn.x = THREE.MathUtils.clamp(where.x, WARN_MARGIN, width - WARN_MARGIN);
        warn.y = below ? where.y + lift : where.y - lift;
        warn.angle = below ? -Math.PI / 2 : Math.PI / 2;
      } else {
        // 在画面外：贴着画面边缘，箭头指向它。顶上要让开倒计时，左右要让开边
        const centerX = width / 2;
        const centerY = height / 2;
        const dx = where.x - centerX;
        const dy = where.y - centerY;
        const length = Math.hypot(dx, dy) || 1;
        const reach = Math.min(
          (width / 2 - WARN_MARGIN) / Math.max(Math.abs(dx) / length, 1e-3),
          (dy < 0 ? centerY - WARN_TOP : height - WARN_MARGIN - centerY) / Math.max(Math.abs(dy) / length, 1e-3),
        );
        warn.x = centerX + (dx / length) * reach;
        warn.y = centerY + (dy / length) * reach;
        warn.angle = Math.atan2(dy, dx);
      }
      this.hud.setWarn(warn);
    }

    // 名牌
    this.holes.forEach((hole, index) => {
      const view = this.tagViews[index];
      // 正在预警的那个洞不挂名牌，不然两块字叠在一起
      if (!hole.active || hole === threat) {
        view.visible = false;
        return;
      }
      const where = this.project(hole.x, 0.3, hole.z - hole.radius * 1.3 - 0.6);
      view.level = hole.level;
      // 镜头拉得很远时黑洞在画面里只有几个像素，名牌只会叠成一团：太小的不挂名牌
      const edge = this.project(hole.x + hole.radius, 0, hole.z);
      const radiusPx = Math.abs(edge.x - where.x);
      // 洞贴着屏幕边时名牌会被裁掉一半，往画面里收一点
      view.x = THREE.MathUtils.clamp(where.x, TAG_HALF, width - TAG_HALF);
      view.y = where.y;
      // 压到顶上的分数、倒计时、排行榜的名牌不挂
      view.visible =
        (index === 0 || radiusPx >= 15) &&
        where.front &&
        where.x > -70 &&
        where.x < width + 70 &&
        where.y > -10 &&
        where.y < height + 20 &&
        !this.hud.blocksTag(view.x, view.y, TAG_HALF);
    });
    this.hud.setTags(this.tagViews);

    // 排行榜
    const player = this.player;
    const order = [...this.holes].sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      return a === player ? -1 : b === player ? 1 : 0;
    });
    this.hud.setBoard(
      order.map(
        (hole): BoardRow => ({
          name: hole.name,
          score: hole.score,
          color: `#${hole.color.getHexString()}`,
          player: hole === this.player,
          out: !hole.active || hole.dying,
        }),
      ),
    );
  }
}
