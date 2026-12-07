import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import { Arena, THEMES } from './Arena';
import { Bot, readBotOptions, readStartStage } from './Bot';
import { Effects } from './Effects';
import { loadModels, type Models } from './Models';
import { Pickups } from './Pickups';
import {
  BASE,
  RELIEF_FLOOR,
  RELIEF_RECOVER,
  RELIEF_STEP,
  REROLLS_PER_STAGE,
  WAVE_SECONDS,
  clearBonus,
  crateHp,
  formatNumber,
  nextPanelAt,
  snakeSpeed,
  stageConfig,
  type StageConfig,
} from './Rules';
import { applyCard, createStats, rollCards, type PlayerStats, type SkillCard } from './Skills';
import { Sfx } from './Sfx';
import { GUN_HEIGHT, Shooter, type HitHandler, type Target } from './Shooter';
import { Shockwave } from './Shockwave';
import { Snake, type Piece } from './Snake';
import { TrackPath, layoutById, type StageView } from './Track';
import { Ui } from './Ui';

/**
 * 巨蛇来袭。
 *
 * 玩家站在圆台正中，枪口跟着指针，一直自动开火。一条由数字节段串成的蛇沿着赛道从画面外爬过来，
 * 节段上的数字就是血量，打空一节就少一节。攒够技能能量会停下来三选一；圆台上的环充满以后放一圈冲击波。
 * 蛇头爬到圆台旁就开咬，玩家生命见底这一局就结束；把蛇身全部打光就过关，下一关更长、更硬、更快。
 *
 * 这个文件把各个部分接起来：瞄准、命中、技能、过关和失败。场地在 Arena.ts，蛇在 Snake.ts，
 * 玩家和子弹在 Shooter.ts，数值在 Rules.ts 和 Skills.ts。
 */

/** 横屏时的机位：圆台在画面正中，视场角 50°，俯角约 72° */
const SHOT_POSITION = new THREE.Vector3(0, 46, 15);
const SHOT_TARGET = new THREE.Vector3(0, 0, 0.5);
const SHOT_FOV = 50;
const WIDE_ASPECT = 16 / 9;
/** 画面比 16:9 窄时把视场角放宽，最多放到这么多 */
const MAX_FOV = 86;
/** 竖屏（宽高比不到 1）时镜头几乎垂直向下看，俯角这么大 */
const PORTRAIT_PITCH = 82;
/** 竖屏时画面上下方向很长，限制圆台前后各看到这么远就够了。草地的半长是 58 米，再远就露出边了 */
const PORTRAIT_HALF_HEIGHT = 50;
/** 过关、失败时的特写机位 */
const CLOSE_POSITION = new THREE.Vector3(0, 7.5, 9);
const CLOSE_TARGET = new THREE.Vector3(0, 2.2, 0);
const CLOSE_FOV = 42;

/** 每一关开场蛇先停一下再走 */
const INTRO_TIME = 0.9;
/** 能量球给玩家回多少生命 */
const ORB_HEAL = 15;
/** 木箱的判定半径 */
const CRATE_RADIUS = 1.25;

const PLATFORM_TOP = 0.55;
const SEGMENT_TOP = 1.032;

type Phase = 'intro' | 'fight' | 'clear' | 'dead';

/** 能被打的东西共有的记账：伤害先攒一小会儿，再合成一个数字飘出来 */
interface Hurt extends Target {
  readonly maxHp: number;
  pending: number;
  pendingCrit: boolean;
  pendingTimer: number;
  /** 最近一次扫过它的冲击波是第几波 */
  wave: number;
}

/** 赛道内侧挡子弹的木箱 */
interface Crate extends Hurt {
  readonly model: THREE.Group;
  readonly paint: THREE.MeshStandardMaterial[];
}

export class SnakeVsHuman implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(SHOT_FOV, 1, 0.5, 400);
  /** 倒下之后让镜头停一停再出结束面板 */
  readonly outro = 2;

  private readonly ctx: GameContext;
  private readonly models: Models;
  private readonly ui: Ui;
  private readonly effects: Effects;
  private readonly sfx = new Sfx();
  private readonly arena: Arena;
  private readonly snake: Snake;
  private readonly shooter: Shooter;
  private readonly pickups: Pickups;
  private readonly shockwave = new Shockwave();
  private readonly bot: Bot | null;
  private readonly timeScale: number;
  private readonly botDelay: number;
  private readonly crates: Crate[] = [];
  private readonly targets: Hurt[] = [];

  private stage = 1;
  private config: StageConfig = stageConfig(1);
  private path = new TrackPath([]);
  private speed = 0;
  private stats: PlayerStats = createStats();
  private hp: number = BASE.playerHp;
  private score = 0;
  /** 技能能量：水晶飞到玩家身上就涨 */
  private energy = 0;
  /** 这一关已经弹过几次技能面板 */
  private panels = 0;
  private rerolls = 0;
  /** 冲击波的充能，0 到 1 */
  private charge = 0;
  private picked: string[] = [];
  /** 机器人还要等多久才挑卡。换一批以后要重新等 */
  private botTimer = 0;
  /** 下一关血量的折扣，见 Rules.ts 的 RELIEF_* */
  private relief = 1;

  /** 这一关里子弹和冲击波各打掉多少血，以及放了几波冲击波 */
  private bulletTotal = 0;
  private waveTotal = 0;
  private waves = 0;

  private phase: Phase = 'intro';
  private time = 0;
  private stageTime = 0;
  private clearTimer = 0;
  private clearShown = false;
  private deathTimer = 0;
  private arrivedShown = false;

  private aimX = 0;
  private aimZ = -1;
  private manualAim = false;
  /** 指针上一帧的位置。null 表示还没记过 */
  private lastPX: number | null = null;
  private lastPY = 0;
  private closeUp = 0;
  private shake = 0;
  private baseFov = SHOT_FOV;
  private readonly cameraHome = new THREE.Vector3();
  /** 平时镜头看着的点。竖屏时它不在圆台上，见 frameCamera() */
  private readonly homeTarget = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  /** 镜头看得到的地面范围。画面外的蛇身打不到，蛇头也从这里出发 */
  private view: StageView = { top: -1e4, bottom: 1e4, nearHalf: 1e4, farHalf: 1e4 };
  private readonly ndc = new THREE.Vector3();
  private hudTimer = 0;

  private constructor(
    ctx: GameContext,
    models: Models,
    bot: Bot | null,
    timeScale: number,
    botDelay: number,
    /** 每一局从第几关开始。正常是 1，调试时可以用地址参数改 */
    private readonly firstStage: number,
  ) {
    this.ctx = ctx;
    this.models = models;
    this.bot = bot;
    this.timeScale = timeScale;
    this.botDelay = botDelay;
    this.scene.background = new THREE.Color(0x4f8f2a);

    this.arena = new Arena(models.arena, { tree: models.tree, bush: models.bush, rock: models.rock });
    this.snake = new Snake(models['snake-segment'], models['snake-head'], models['snake-tail'], models['mystery-box']);
    this.shooter = new Shooter(models.player);
    this.pickups = new Pickups(models.crystal, models.orb);
    this.scene.add(this.arena.group, this.snake.group, this.shooter.group, this.pickups.group, this.shockwave.group);

    // 叠加画布排在所有界面下面，所以先建它
    this.effects = new Effects(ctx.hud);
    this.ui = new Ui(ctx.hud);
    this.sfx.setMuted(this.ui.isMuted || bot !== null);

    ctx.on('resize', () => this.frameCamera());
    this.frameCamera();
    this.startRun();
  }

  static async create(ctx: GameContext): Promise<SnakeVsHuman> {
    const options = readBotOptions(location.search);
    const models = await loadModels();
    return new SnakeVsHuman(
      ctx,
      models,
      options ? new Bot(options.style, Math.random) : null,
      options?.speed ?? 1,
      options?.delay ?? 40,
      readStartStage(location.search),
    );
  }

  /** 每局开始（包括重开）：从头一关重来 */
  onStart(): void {
    this.startRun();
  }

  onPause(): void {
    this.sfx.suspend();
  }

  onResume(): void {
    this.sfx.resume();
  }

  update(dt: number): void {
    // 技能面板开着的时候整个世界停住，顺便把上一帧留在叠加画布上的东西擦掉
    if (this.ui.isSkillPanelOpen) {
      this.effects.wipe();
      return;
    }
    for (let step = 0; step < this.timeScale; step++) {
      this.step(dt);
      if (this.ui.isSkillPanelOpen) break;
    }
    this.draw();
  }

  dispose(): void {
    this.ui.dispose();
    this.effects.dispose();
    this.sfx.dispose();
    this.arena.dispose();
    this.snake.dispose();
    this.shooter.dispose();
    this.pickups.dispose();
    this.shockwave.dispose();
    for (const crate of this.crates) disposeModel(crate.model);
    for (const model of Object.values(this.models)) disposeModel(model);
  }

  // ---------------------------------------------------------------- 每帧

  /** 游戏时间往前走 dt 秒 */
  private step(dt: number): void {
    this.time += dt;
    this.ui.update(dt);
    this.sfx.setMuted(this.ui.isMuted || this.bot !== null);

    if (this.phase === 'dead') {
      this.deathTimer += dt;
      this.shooter.setFallen(Math.min(1, this.deathTimer / 0.6));
      this.shooter.update(dt);
      // 蛇头还在一下一下地咬；刚被打掉、还在缩的那几节也让它缩完
      this.snake.advance(dt, 0, this.path);
      this.snake.update(dt);
      this.finishFrame(dt);
      return;
    }

    // 过关面板开着：只让镜头和剩下的碎屑动
    if (this.ui.isClearPanelOpen) {
      this.finishFrame(dt);
      return;
    }

    this.stageTime += dt;
    if (this.phase === 'intro' && this.stageTime >= INTRO_TIME) this.phase = 'fight';

    this.updateAim();
    this.shooter.update(dt);

    if (this.phase === 'clear') {
      this.clearTimer += dt;
      this.pickups.update(dt);
      // 最后一节是在这一关结束的同一帧被打掉的：不往前走它就停在半缩的状态
      this.snake.update(dt);
      this.finishFrame(dt);
      if (!this.clearShown && this.clearTimer >= 1) {
        this.clearShown = true;
        const bonus = clearBonus(this.stage);
        this.score += bonus;
        this.ui.showClear(this.stage, bonus, Math.floor(this.score), () => this.nextStage());
        if (this.bot) window.setTimeout(() => this.ui.confirmClear(), this.botDelay);
      }
      return;
    }

    while (this.shooter.trigger) this.shooter.fireVolley(this.playShot);
    this.shooter.moveBullets(dt, this.targets, this.onHit);

    if (this.phase === 'fight') {
      if (this.snake.advance(dt, this.speed, this.path) > 0) this.hurt(this.config.bite);
      if (!this.arrivedShown && this.snake.isArrived) {
        this.arrivedShown = true;
        this.ui.showBanner('蛇头到了！', '把剩下的数字全部打掉', 1.8, true);
        this.sfx.play('arrive');
        this.report(`蛇头在第 ${this.stageTime.toFixed(1)} 秒爬到圆台（设定 ${this.config.arriveIn.toFixed(0)} 秒）`);
      }
    }

    // 冲击波：充满就放，扫到谁谁掉血
    this.charge = Math.min(1, this.charge + dt / BASE.shockInterval);
    if (this.charge >= 1 && !this.shockwave.isRunning) {
      this.shockwave.release();
      this.charge = 0;
      this.waves++;
      this.shake = Math.max(this.shake, 0.6);
      this.sfx.play('shock');
    }
    const reach = this.shockwave.update(dt, BASE.shockRadius);
    if (reach > 0) {
      // 每一节只挨同一波的一次。伤害相当于照着眼下的火力连打 WAVE_SECONDS 秒
      const id = this.shockwave.waveId;
      const amount = this.shooter.dps * WAVE_SECONDS * this.stats.shockDamage;
      for (const target of this.targets) {
        if (!target.alive || !target.onScreen || target.wave === id) continue;
        if (Math.hypot(target.x, target.z) <= reach) {
          target.wave = id;
          this.damage(target, amount, false, true);
        }
      }
    }

    this.snake.update(dt);
    this.flushNumbers(dt);

    const [crystals, orbs] = this.pickups.update(dt);
    if (orbs > 0) {
      this.hp = Math.min(this.stats.maxHp, this.hp + orbs * ORB_HEAL);
      this.effects.float(`+${orbs * ORB_HEAL}`, 0, 2.6, 0.5, '#7dff8a', 26, Math.random);
      this.sfx.play('heal');
    }
    if (crystals > 0) {
      this.energy += crystals;
      this.sfx.play('pickup');
    }

    this.finishFrame(dt);
    this.ctx.setScore(Math.floor(this.score));

    if (this.phase === 'fight' && this.stageTime > 1.2 && this.energy >= nextPanelAt(this.panels, this.config.segments)) {
      this.openSkills();
    }
  }

  /** 一步算完以后：把东西摆到画面上、推镜头、刷新 HUD */
  private finishFrame(dt: number): void {
    this.shooter.sync();
    this.snake.sync(this.path, this.time);
    this.pickups.sync(this.time);
    this.shockwave.setCharge(this.charge, this.time);
    for (const crate of this.crates) {
      if (crate.alive && crate.flash > 0) crate.flash = Math.max(0, crate.flash - dt * 7);
    }
    this.paintCrates();
    this.updateCamera(dt);
    this.effects.update(dt);

    this.hudTimer -= dt;
    if (this.hudTimer > 0) return;
    this.hudTimer = 0.1;
    this.ui.setHp(this.hp, this.stats.maxHp);
    this.ui.setScore(Math.floor(this.score));
    const segments = this.config.segments;
    const need = nextPanelAt(this.panels, segments);
    const base = this.panels === 0 ? 0 : nextPanelAt(this.panels - 1, segments);
    this.ui.setEnergy(this.energy - base, need - base);
  }

  // ---------------------------------------------------------------- 一局、一关

  private startRun(): void {
    this.stats = createStats();
    this.shooter.setStats(this.stats);
    this.hp = this.stats.maxHp;
    this.score = 0;
    this.picked = [];
    this.relief = 1;
    this.closeUp = 0;
    this.shake = 0;
    this.effects.clear();
    this.pickups.clear();
    this.shooter.reset();
    if (!this.bot) this.sfx.unlock();
    this.stage = this.firstStage;
    this.loadStage(stageConfig(this.firstStage, this.relief));
    this.ui.showBanner(`第 ${this.firstStage} 关`, '把蛇身上的数字全部打到零', 2);
    this.sfx.play('stage');
    this.ctx.setScore(0);
  }

  private loadStage(config: StageConfig): void {
    this.config = config;
    const theme = THEMES[config.theme % THEMES.length];
    const layout = layoutById(config.layout);
    this.path = new TrackPath(layout.points);
    this.arena.setStage(layout.points, theme);

    // 蛇头从画面边上出发，身体都还在画面外面
    const startAt = this.path.firstInside(this.view);
    this.speed = snakeSpeed(config, this.path.length - startAt);
    this.snake.build(config, startAt);
    this.snake.setLook(theme.snakeHue, 0);
    this.buildCrates(config);
    this.targets.length = 0;
    this.targets.push(...this.snake.pieces, ...this.crates);

    this.energy = 0;
    this.panels = 0;
    this.rerolls = REROLLS_PER_STAGE;
    this.charge = 0;
    this.shockwave.reset();
    this.phase = 'intro';
    this.stageTime = 0;
    this.arrivedShown = false;
    this.bulletTotal = 0;
    this.waveTotal = 0;
    this.waves = 0;
    this.ui.setStage(config.index, `${layout.name} · ${theme.name}`);
    this.ui.setEnergy(0, 1);
  }

  private buildCrates(config: StageConfig): void {
    for (const crate of this.crates) {
      this.scene.remove(crate.model);
      disposeModel(crate.model);
    }
    this.crates.length = 0;
    for (const [x, z] of config.crates) {
      const model = this.models.crate.clone(true);
      const paint: THREE.MeshStandardMaterial[] = [];
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
        object.material = object.material.clone();
        object.castShadow = true;
        object.receiveShadow = true;
        paint.push(object.material);
      });
      model.position.set(x, 0, z);
      model.rotation.y = (Math.random() - 0.5) * 0.3;
      this.scene.add(model);
      const hp = crateHp(config);
      this.crates.push({
        kind: 'crate',
        x,
        z,
        radius: CRATE_RADIUS,
        hp,
        maxHp: hp,
        alive: true,
        onScreen: true,
        flash: 0,
        pending: 0,
        pendingCrit: false,
        pendingTimer: 0,
        wave: -1,
        model,
        paint,
      });
    }
  }

  private paintCrates(): void {
    for (const crate of this.crates) {
      for (const material of crate.paint) material.emissive.setRGB(crate.flash, crate.flash * 0.15, 0);
    }
  }

  private nextStage(): void {
    this.ui.hideClear();
    this.stage++;
    this.loadStage(stageConfig(this.stage, this.relief));
    this.pickups.clear();
    this.effects.clear();
    this.ui.showBanner(`第 ${this.stage} 关`, '蛇更长了，数字也更大了', 1.8);
    this.sfx.play('stage');
  }

  // ---------------------------------------------------------------- 瞄准和开火

  /** 枪口指向哪里：指针动过就跟着指针；没动过（或者机器人在打）就瞄着蛇头后面已经进了画面的第一节 */
  private updateAim(): void {
    const { input } = this.ctx;
    if (!this.bot) {
      const { px, py } = input.pointer;
      // 第一帧只记下指针在哪，之后它动过了才改听指针的
      if (this.lastPX === null) {
        this.lastPX = px;
        this.lastPY = py;
      } else if (px !== this.lastPX || py !== this.lastPY) {
        this.manualAim = true;
      }
    }

    if (this.bot || !this.manualAim) {
      const target = this.snake.pieces.find((piece) => piece.alive && piece.onScreen);
      if (target) {
        this.aimX = target.x;
        this.aimZ = target.z;
      }
    } else {
      // 从镜头出发、经过指针的一条射线，取它到达枪口高度时的那一点
      this.ndc.set(input.pointer.x, -input.pointer.y, 0.5).unproject(this.camera);
      const drop = this.ndc.y - this.camera.position.y;
      const t = drop < -1e-6 ? (GUN_HEIGHT - this.camera.position.y) / drop : 0;
      if (t > 0) {
        this.aimX = this.camera.position.x + (this.ndc.x - this.camera.position.x) * t;
        this.aimZ = this.camera.position.z + (this.ndc.z - this.camera.position.z) * t;
      }
    }
    // 指针落在圆台上、离玩家太近的时候不改方向
    if (Math.hypot(this.aimX, this.aimZ) > 2.2) this.shooter.aim(this.aimX, this.aimZ);
  }

  private readonly playShot = (): void => {
    this.sfx.play('shot');
  };

  /** 子弹打中了 target，打在 (x, z)。power 是这一发相对第一发的伤害；(dx, dz) 是子弹飞来的方向 */
  private readonly onHit: HitHandler = (target, x, z, power, dx, dz) => {
    const crit = Math.random() < this.stats.critChance;
    const base = this.shooter.bulletDamage * power;
    this.damage(target, base * (crit ? this.stats.critMultiplier : 1), crit);
    const height = GUN_HEIGHT - 0.3;

    // 命中：一朵星形火花，加一圈往外溅的光屑；暴击是橙色的、大一号，再多一个冲击圈，镜头跟着一震
    this.effects.spark(x, height, z, crit ? '#ffb257' : '#fffbe0', crit ? 1.7 : 1);
    this.effects.streaks(x, height, z, crit ? '#ffb257' : '#fff3c4', crit ? 10 : 4, Math.random);
    if (crit) {
      this.effects.flare(x, height, z, '#ffe0b0', 1.4, 0.18);
      this.effects.ring(x, height, z, '#ffc98a', 0.3, 2.4, 0.3);
      this.shake = Math.max(this.shake, 0.14);
    }
    // 被打中的那一节顺着子弹的方向往后顶一下，再弹回来
    if (target.kind !== 'crate') this.snake.nudge(target as Piece, dx, dz, crit ? 0.2 : 0.09);
    this.sfx.play('hit');

    // 爆炸弹头：一团火光炸开，波及落点附近的蛇身
    const level = this.stats.splash;
    if (level <= 0) return;
    const radius = 3.2 + 1.5 * level;
    const blast = this.shooter.bulletDamage * 0.6 * level;
    for (const piece of this.snake.pieces) {
      if (!piece.alive || piece === target) continue;
      if (Math.hypot(piece.x - x, piece.z - z) <= radius) this.damage(piece, blast, false);
    }
    this.effects.flare(x, 1.4, z, '#ffb347', radius * 0.55, 0.3);
    this.effects.ring(x, 1.2, z, '#ffd9a0', 0.5, radius, 0.4);
    this.effects.burst(x, 1.4, z, '#ffc257', 6 + 4 * level, Math.random, 13);
    this.shake = Math.max(this.shake, 0.22);
  };

  // ---------------------------------------------------------------- 伤害、击毁、拾取

  /** 打掉 target 一点血。wave 为 true 表示是冲击波打的，只用来分开记账 */
  private damage(target: Target, amount: number, crit: boolean, wave = false): void {
    if (!target.alive) return;
    const hurt = target as Hurt;
    const dealt = Math.min(target.hp, amount);
    this.score += dealt;
    if (wave) this.waveTotal += dealt;
    else this.bulletTotal += dealt;
    target.hp -= amount;
    target.flash = 1;
    // 同一节上连着挨的打先攒着，过一小会儿合成一个数字
    if (hurt.pending === 0) hurt.pendingTimer = 0.09;
    hurt.pending += amount;
    hurt.pendingCrit ||= crit;
    if (target.hp <= 0) this.destroy(hurt);
  }

  private destroy(target: Hurt): void {
    target.alive = false;
    if (target.kind === 'crate') {
      const crate = target as Crate;
      crate.model.visible = false;
      this.effects.burst(target.x, 1, target.z, '#d98a4a', 16, Math.random, 11);
      this.effects.ring(target.x, 1, target.z, '#ffcf8a', 0.5, 2.8, 0.35);
      this.effects.flare(target.x, 1.2, target.z, '#ffd9a0', 1.5, 0.2);
      this.pickups.spawn('crystal', target.x, target.z, Math.random);
      this.sfx.play('crate');
      return;
    }

    const piece = target as Piece;
    const box = piece.kind === 'box';
    this.snake.kill(piece);
    this.effects.burst(target.x, 1.2, target.z, box ? '#d04cf0' : '#8a3fd8', box ? 22 : 12, Math.random, box ? 12 : 9);
    this.effects.spark(target.x, 1.4, target.z, '#ffffff', 1.4);
    // 打碎：中心闪一下，一圈冲击波散开；宝箱更大
    this.effects.flare(target.x, 1.4, target.z, box ? '#f7b8ff' : '#e6ccff', box ? 2.6 : 1.9, 0.26);
    this.effects.ring(target.x, 1.2, target.z, box ? '#f3a0ff' : '#d9b3ff', 0.6, box ? 4.6 : 3.4, 0.42);
    // 一节掉一颗水晶，宝箱掉三颗再加一颗回命的能量球
    for (let drop = 0; drop < (box ? 3 : 1); drop++) this.pickups.spawn('crystal', target.x, target.z, Math.random);
    if (box) this.pickups.spawn('orb', target.x, target.z, Math.random);
    this.sfx.play(box ? 'box' : 'break');
    this.shake = Math.max(this.shake, box ? 0.5 : 0.15);
    if (this.snake.aliveCount === 0) this.beginClear();
  }

  /** 把攒下的伤害写成数字飘出来 */
  private flushNumbers(dt: number): void {
    for (const target of this.targets) {
      if (target.pending <= 0) continue;
      target.pendingTimer -= dt;
      if (target.pendingTimer > 0) continue;
      const crit = target.pendingCrit;
      const piece = target as Piece;
      // 相邻两节的数字一高一低，同一时刻冒出来一串（比如冲击波扫过）的时候才分得清
      const lift = piece.order % 2 === 1 ? 1.4 : 0.5;
      this.effects.float(`−${formatNumber(target.pending)}`, target.x, SEGMENT_TOP + lift, target.z, crit ? '#ff6247' : '#ffe680', crit ? 32 : 23, Math.random);
      target.pending = 0;
      target.pendingCrit = false;
    }
  }

  // ---------------------------------------------------------------- 被咬、过关、技能

  private hurt(amount: number): void {
    if (this.phase !== 'fight') return;
    this.hp = Math.max(0, this.hp - amount);
    this.shooter.setHurt();
    this.ui.flashHit();
    this.shake = 1;
    this.effects.float(`−${amount}`, 0, 2.9, 0.3, '#ff5a4d', 34, Math.random);
    this.sfx.play('bite');
    if (this.hp <= 0) this.die();
  }

  private die(): void {
    this.phase = 'dead';
    this.deathTimer = 0;
    this.shooter.clearBullets();
    this.pickups.clear();
    this.ctx.setScore(Math.floor(this.score));
    this.sfx.play('over');
    this.report(
      `守不住：第 ${this.stageTime.toFixed(1)} 秒被咬死，蛇身还剩 ${this.snake.aliveCount}/${this.snake.pieces.length} 节，得分 ${Math.floor(this.score)}，技能 ${this.picked.join(' ') || '无'}${this.reportAccuracy()}`,
    );
    this.ctx.end();
  }

  private beginClear(): void {
    this.phase = 'clear';
    this.clearTimer = 0;
    this.clearShown = false;
    this.shooter.clearBullets();
    // 蛇头倒向一边、变暗
    this.snake.setLook(THEMES[this.config.theme % THEMES.length].snakeHue, 1);
    // 蛇头爬到圆台才打完，说明已经打得很吃力：下一关的蛇软一点
    this.relief = THREE.MathUtils.clamp(
      this.relief * (this.snake.isArrived ? RELIEF_STEP : RELIEF_RECOVER),
      RELIEF_FLOOR,
      1,
    );
    this.sfx.play('clear');
    this.report(
      `过关：第 ${this.stageTime.toFixed(1)} 秒打完 ${this.snake.pieces.length} 节（共 ${Math.floor(this.score)} 分），生命 ${Math.ceil(this.hp)}/${this.stats.maxHp}，技能 ${this.picked.join(' ')}${this.reportAccuracy()}`,
    );
  }

  private openSkills(): void {
    const cards = rollCards(this.stats, this.hp / this.stats.maxHp, Math.random);
    this.ui.showSkills({
      cards,
      rerolls: this.rerolls,
      flyTo: this.playerOnScreen,
      onPick: (index) => this.takeCard(cards[index]),
      onReroll: () => {
        this.rerolls--;
        this.openSkills();
      },
    });
    this.sfx.play('skill');
    if (this.bot) {
      // 换一批会把面板重新打开一次：上一次还没想完的那次作废，对着新的一排卡重新想
      const bot = this.bot;
      window.clearTimeout(this.botTimer);
      this.botTimer = window.setTimeout(() => this.ui.pickCard(bot.pick(cards, this.stats)), this.botDelay);
    }
  }

  private takeCard(card: SkillCard): void {
    const healed = applyCard(this.stats, card);
    this.shooter.setStats(this.stats);
    this.panels++;
    this.picked.push(card.id);
    if (healed > 0) {
      this.hp = Math.min(this.stats.maxHp, this.hp + healed);
      this.effects.float(`+${healed}`, 0, 2.6, 0.5, '#7dff8a', 26, Math.random);
      this.sfx.play('heal');
    }
  }

  // ---------------------------------------------------------------- 镜头

  /**
   * 按画面的宽高比取景。横屏用标准机位，画面窄了就放宽视场角；
   * 竖屏时横向太窄，镜头改成几乎垂直向下、离得更远，整条螺旋才装得下，上下多出来的画面留给草地。
   * 取完景顺便算出画面里看得到的地面范围。
   */
  private frameCamera(): void {
    const aspect = this.camera.aspect > 0 ? this.camera.aspect : 1;
    const wideFov = THREE.MathUtils.degToRad(SHOT_FOV);
    if (aspect >= 1) {
      const wanted = 2 * Math.atan(Math.tan(wideFov / 2) * (WIDE_ASPECT / aspect));
      const fov = THREE.MathUtils.clamp(wanted, wideFov, THREE.MathUtils.degToRad(MAX_FOV));
      const pullBack = Math.tan(wanted / 2) / Math.tan(fov / 2);
      this.baseFov = THREE.MathUtils.radToDeg(fov);
      this.cameraHome.copy(SHOT_POSITION).sub(SHOT_TARGET).multiplyScalar(pullBack).add(SHOT_TARGET);
      this.homeTarget.copy(SHOT_TARGET);
    } else {
      this.baseFov = MAX_FOV;
      const pitch = THREE.MathUtils.degToRad(PORTRAIT_PITCH);
      const half = THREE.MathUtils.degToRad(MAX_FOV) / 2;
      // 画面上边、下边的光线落在镜头正下方往前 ahead、往后 behind 个镜头高度的地方
      const ahead = 1 / Math.tan(pitch - half);
      const behind = Math.tan(pitch + half - Math.PI / 2);
      const height = (2 * PORTRAIT_HALF_HEIGHT) / (ahead + behind);
      // 把圆台摆在画面正中：镜头挪到圆台前方一点，看得远的那一半刚好抵消
      const ground = SHOT_TARGET.z + ((ahead - behind) / 2) * height;
      this.cameraHome.set(0, height, ground);
      this.homeTarget.set(0, 0, ground - height / Math.tan(pitch));
    }

    this.camera.position.copy(this.cameraHome);
    this.camera.fov = this.baseFov;
    this.camera.lookAt(this.homeTarget);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.view = groundView(this.camera);
    this.snake.view = this.view;
    this.effects.resize(this.ctx.size.width, this.ctx.size.height);
  }

  private updateCamera(dt: number): void {
    // 过关、失败时推近到角色身上，其余时候回到标准机位
    const close = this.phase === 'clear' || this.phase === 'dead';
    this.closeUp = THREE.MathUtils.clamp(this.closeUp + (close ? dt : -dt) * 3, 0, 1);
    const t = this.closeUp * this.closeUp * (3 - 2 * this.closeUp);
    this.shake = Math.max(0, this.shake - dt * 3);
    const jitter = this.shake * this.shake * 0.7;

    this.camera.position.lerpVectors(this.cameraHome, CLOSE_POSITION, t);
    if (jitter > 0) {
      this.camera.position.x += (Math.random() - 0.5) * 2 * jitter;
      this.camera.position.y += (Math.random() - 0.5) * 2 * jitter;
    }
    this.lookAt.lerpVectors(this.homeTarget, CLOSE_TARGET, t);
    this.camera.lookAt(this.lookAt);
    const fov = THREE.MathUtils.lerp(this.baseFov, CLOSE_FOV, t);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private readonly playerOnScreen = (): readonly [number, number] => {
    this.effects.camera = this.camera;
    this.effects.project(0, PLATFORM_TOP + 1, 0);
    return [this.effects.x, this.effects.y];
  };

  // ---------------------------------------------------------------- 叠加在画面上的东西

  private draw(): void {
    const { effects } = this;
    const fighting = this.phase === 'intro' || this.phase === 'fight';
    if (!effects.hasContent && !fighting) return;
    effects.camera = this.camera;
    effects.begin();
    if (fighting) this.drawAim();
    effects.drawFlares();
    effects.drawRings();
    effects.drawParticles();
    if (fighting) this.drawLabels();
    effects.drawStreaks();
    effects.drawSparks();
    effects.drawTexts();
  }

  /** 从枪口到指针的一条渐隐的线，加一个瞄准圈 */
  private drawAim(): void {
    const { effects } = this;
    const muzzle = this.shooter.muzzle;
    if (!effects.project(muzzle.x, muzzle.y, muzzle.z)) return;
    const x0 = effects.x;
    const y0 = effects.y;
    if (!effects.project(this.aimX, GUN_HEIGHT, this.aimZ)) return;
    const x1 = effects.x;
    const y1 = effects.y;
    if (Math.hypot(x1 - x0, y1 - y0) < 16) return;
    effects.fadeLine(x0, y0, x1, y1, 'rgba(255, 255, 255, 0.8)', 2);
    effects.circle(x1, y1, 9, 'rgba(255, 255, 255, 0.9)', 2);
  }

  /** 每一节顶上的血量数字，宝箱头顶的血条 */
  private drawLabels(): void {
    const { effects } = this;
    // 圆台旁边一米有多少像素：数字的大小按它来定，镜头拉远时字也跟着变小
    effects.project(0, 1, 0);
    const x0 = effects.x;
    effects.project(1, 1, 0);
    // 节段比以前窄了（要给摆动留地方），数字也跟着收一点，太长的缩到刚好盖在节段上
    const size = THREE.MathUtils.clamp((Math.abs(effects.x - x0) * 1.15) / effects.scale, 11, 27);

    for (const piece of this.snake.pieces) {
      if (!piece.alive) continue;
      if (piece.kind === 'box') {
        if (!effects.project(piece.x, 2.5, piece.z)) continue;
        this.drawBar(effects.x, effects.y, piece.hp / piece.maxHp);
        continue;
      }
      if (!effects.project(piece.x, SEGMENT_TOP + 0.06, piece.z)) continue;
      effects.text(formatNumber(piece.hp), effects.x, effects.y, '#ffffff', size, 'rgba(42, 21, 64, 0.95)', size * 1.9);
    }
  }

  private drawBar(x: number, y: number, ratio: number): void {
    const { context, scale } = this.effects;
    const width = 64 * scale;
    const height = 9 * scale;
    const left = x - width / 2;
    context.fillStyle = 'rgba(30, 18, 48, 0.92)';
    context.beginPath();
    context.roundRect(left - 2 * scale, y - 2 * scale, width + 4 * scale, height + 4 * scale, 4 * scale);
    context.fill();
    context.fillStyle = '#ff4455';
    context.beginPath();
    context.roundRect(left, y, width * Math.max(0, ratio), height, 3 * scale);
    context.fill();
  }

  /** 机器人试玩时往控制台打一行报告 */
  private report(text: string): void {
    if (this.bot) console.log(`[sv] 第 ${this.stage} 关（${this.config.layout}，${this.snake.pieces.length} 节）：${text}`);
  }

  /** 这一关的命中率和伤害构成，接在过关、守不住的报告后面。Skills.ts 里估火力的那几个比例照着它校准 */
  private reportAccuracy(): string {
    const rate = (kind: number) =>
      this.shooter.fired[kind] > 0
        ? `${Math.round((100 * this.shooter.landed[kind]) / this.shooter.fired[kind])}%`
        : '-';
    const total = this.bulletTotal + this.waveTotal;
    const share = total > 0 ? Math.round((100 * this.waveTotal) / total) : 0;
    return `｜命中 正前 ${rate(0)} 斜 ${rate(1)} 横 ${rate(2)}｜冲击波 ${this.waves} 波占 ${share}%`;
  }
}

/** 镜头摆好以后，算出它看得到的地面范围：四个角的光线各和地面交于一点 */
function groundView(camera: THREE.PerspectiveCamera): StageView {
  const corner = new THREE.Vector3();
  let top = Infinity;
  let bottom = -Infinity;
  let nearHalf = 0;
  let farHalf = 0;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    corner.set(x, y, 0.5).unproject(camera).sub(camera.position);
    if (corner.y >= -1e-6) continue;
    corner.multiplyScalar(-camera.position.y / corner.y).add(camera.position);
    top = Math.min(top, corner.z);
    bottom = Math.max(bottom, corner.z);
    // 画面下面（离镜头近的那一头）的两个角对应 y = −1
    if (y === -1) nearHalf = Math.max(nearHalf, Math.abs(corner.x));
    else farHalf = Math.max(farHalf, Math.abs(corner.x));
  }
  return { top, bottom, nearHalf, farHalf };
}

function disposeModel(model: THREE.Object3D): void {
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material.dispose();
  });
}
