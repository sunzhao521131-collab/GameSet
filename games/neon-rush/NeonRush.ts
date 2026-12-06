import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';
import { City } from './City';
import { ROAD_HALF, Track } from './Track';

/** 起跑线离赛道起点留出的距离，让镜头有地方站 */
const START_DISTANCE = 60;
/** 一局赛程（米） */
const RACE_DISTANCE = 3000;
const FINISH_DISTANCE = START_DISTANCE + RACE_DISTANCE;
/** 玩家左右活动范围 */
const PLAYER_LIMIT = 5.5;
/** 五条车道中心 */
const LANES = [-4.4, -2.2, 0, 2.2, 4.4];
/** 巡航 / 满油门 / 氮气速度，单位米每秒 */
const CRUISE_SPEED = 36;
const MAX_SPEED = 61;
const BOOST_FACTOR = 1.22;
const NITRO_FACTOR = 1.4;
/** 撞击后的速度 */
const HIT_SPEED = 20;
/** 障碍在玩家前方多远生成 */
const SPAWN_AHEAD = 170;
/** 五辆 AI 加玩家自己 */
const OPPONENTS = 5;
const RACERS = OPPONENTS + 1;
/** 起跑倒计时；最后 0.6 秒显示 GO 并允许起步 */
const COUNTDOWN = 3.6;
const GO_WINDOW = 0.6;
/** 三段赛程的雾色 */
const STAGE_FOG = [0x070b18, 0x0b0a22, 0x1a0714];
/** 检查点与终点（绝对里程） */
const GATE_DISTANCES = [600, 1200, 1800, 2400, RACE_DISTANCE].map((d) => START_DISTANCE + d);
/** 车漆 */
const PAINTS = [0xff2d78, 0x22d3ee, 0xffd447];
const PAINT_KEY = 'neon-rush:paint';
const AI_COLORS = [0x22d3ee, 0xffd447, 0x8a5cff, 0x3dff9e, 0xff8a3d];

interface Opponent {
  readonly holder: THREE.Group;
  readonly model: THREE.Group;
  progress: number;
  lateral: number;
  speed: number;
  baseSpeed: number;
  targetLateral: number;
  changeTimer: number;
  isBoss: boolean;
  passed: boolean;
  bumpCooldown: number;
}

interface Hammer {
  readonly group: THREE.Group;
  readonly pivot: THREE.Object3D;
  progress: number;
  lateral: number;
  baseAngle: number;
  phase: number;
  active: boolean;
  hit: boolean;
}

interface Spike {
  readonly group: THREE.Group;
  progress: number;
  lateral: number;
  active: boolean;
  hit: boolean;
}

interface Turbine {
  readonly group: THREE.Group;
  readonly blades: THREE.Object3D;
  progress: number;
  lateral: number;
  active: boolean;
  hit: boolean;
}

interface Pad {
  readonly group: THREE.Group;
  progress: number;
  lateral: number;
  active: boolean;
  used: boolean;
}

interface Pickup {
  readonly group: THREE.Group;
  readonly spin: THREE.Object3D;
  readonly nitroMesh: THREE.Object3D;
  readonly shieldMesh: THREE.Object3D;
  kind: 'nitro' | 'shield';
  progress: number;
  lateral: number;
  active: boolean;
  phase: number;
}

interface Gate {
  readonly group: THREE.Group;
  readonly distance: number;
}

/** 霓虹狂飙：在赛博都市高架上的曲线竞速。过弯要反打方向，闪避障碍，抢在 Boss 前冲线 */
export class NeonRush implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 320);
  readonly outro = 1.4;

  private readonly ctx: GameContext;
  private readonly sfx = new Sfx();
  private readonly track: Track;
  private readonly city: City;
  private readonly rankStat: Stat = createStat('名次');
  private readonly speedStat: Stat = createStat('速度');
  private readonly scoreStat: Stat = createStat('得分');
  private readonly nitroBadge = document.createElement('div');
  private readonly shieldBadge = document.createElement('div');
  private readonly nitroButton = document.createElement('button');
  private readonly countdownEl = document.createElement('div');
  private readonly bannerEl = document.createElement('div');
  private readonly progressFill = document.createElement('div');
  private readonly fogColor = new THREE.Color(STAGE_FOG[0]);

  private readonly playerGroup = new THREE.Group();
  private readonly playerGlow = new THREE.PointLight(PAINTS[0], 10, 11, 2);
  private readonly sun = new THREE.DirectionalLight(0xa8c8ff, 1.5);
  private readonly rimPink = new THREE.DirectionalLight(0xff2d78, 0.9);
  private readonly rimCyan = new THREE.DirectionalLight(0x22d3ee, 0.7);
  private readonly disposables: { dispose(): void }[] = [];
  private readonly opponents: Opponent[] = [];
  private readonly hammers: Hammer[] = [];
  private readonly spikes: Spike[] = [];
  private readonly turbines: Turbine[] = [];
  private readonly pads: Pad[] = [];
  private readonly pickups: Pickup[] = [];
  private readonly gates: Gate[] = [];
  private readonly cameraGoal = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private playerPaintMaterials: THREE.MeshStandardMaterial[] = [];
  private playerAccentMaterials: THREE.MeshStandardMaterial[] = [];
  private playerModel: THREE.Group | null = null;
  private carTemplate: THREE.Object3D | null = null;
  private truckTemplate: THREE.Object3D | null = null;
  private gateTemplate: THREE.Object3D | null = null;
  private bossTruckHolder: THREE.Group | null = null;
  private finishTrophy: THREE.Group | null = null;
  private glowTexture: THREE.Texture | null = null;
  private tailGlow: THREE.Sprite | null = null;
  private exhaustGlows: THREE.Sprite[] = [];
  private groundGlowMaterial: THREE.MeshBasicMaterial | null = null;
  private streakMaterial: THREE.LineBasicMaterial | null = null;
  private readonly unsubscribeResize: () => void;
  private readonly paintKeyHandler: (event: KeyboardEvent) => void;

  private paintIndex = readPaintIndex();
  private progress = START_DISTANCE;
  private speed = 0;
  private lateral = 0;
  private lastSteer = 0;
  private score = 0;
  private bonus = 0;
  private rank = RACERS;
  private nitro = 0;
  private shield = false;
  private nitroTimer = 0;
  private boostTimer = 0;
  private invulnerable = 0;
  private shake = 0;
  private bumpCooldown = 0;
  private overtakeCooldown = 0;
  private countdown = COUNTDOWN;
  private countdownLabel = '';
  private bannerTimer = 0;
  private nitroQueued = false;
  private hudTimer = 0;
  private nextSpawn = START_DISTANCE + 120;
  private nextPad = START_DISTANCE + 240;
  private nextPickup = START_DISTANCE + 330;
  private pickupToggle = 0;

  private boss: Opponent | null = null;
  private bossSpawned = false;
  private bossDefeated = false;
  private bossDropTimer = 0;
  private ended = false;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.track = new Track();
    this.city = new City(this.track);
    this.scene.add(this.track.group, this.city.group);

    const scrim = document.createElement('div');
    scrim.className = 'nr-scrim';
    ctx.hud.append(scrim);
    ctx.hud.append(this.rankStat.root, this.speedStat.root, this.scoreStat.root);

    const badges = document.createElement('div');
    badges.className = 'nr-badges';
    this.nitroBadge.className = 'nr-badge';
    this.shieldBadge.className = 'nr-badge nr-shield';
    badges.append(this.nitroBadge, this.shieldBadge);
    ctx.hud.append(badges);

    this.progressFill.className = 'nr-progress-fill';
    const progress = document.createElement('div');
    progress.className = 'nr-progress';
    progress.append(this.progressFill);
    ctx.hud.append(progress);

    this.countdownEl.className = 'nr-countdown';
    this.bannerEl.className = 'nr-banner';
    ctx.hud.append(this.countdownEl, this.bannerEl);

    this.nitroButton.className = 'nr-nitro';
    this.nitroButton.type = 'button';
    this.nitroButton.innerHTML = '氮气<small>空格</small>';
    this.nitroButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.nitroQueued = true;
    });
    ctx.hud.append(this.nitroButton);

    this.scene.background = this.fogColor;
    this.scene.fog = new THREE.Fog(STAGE_FOG[0], 40, 280);
    this.scene.add(
      new THREE.HemisphereLight(0x9fc4ff, 0x1a0b2e, 0.95),
      this.sun,
      this.sun.target,
      this.rimPink,
      this.rimCyan,
    );
    this.sun.position.set(-26, 44, 24);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 150;
    this.sun.shadow.bias = -0.0007;
    this.rimPink.position.set(20, 12, -20);
    this.rimCyan.position.set(-20, 10, 18);

    this.playerGlow.position.set(0, 0.5, 0);
    this.playerGroup.add(this.playerGlow);
    this.scene.add(this.playerGroup);

    this.buildObstaclePools();
    this.buildPickupPools();
    this.buildTrophy();
    this.buildStreaks();
    this.buildEnvironment();

    this.camera.position.copy(this.track.positionAt(START_DISTANCE - 10, 0, 5));
    this.camera.lookAt(this.track.positionAt(START_DISTANCE + 20, 0, 1.5));

    this.unsubscribeResize = ctx.on('resize', () => {
      this.camera.fov = this.camera.aspect < 1 ? 76 : 64;
      this.camera.updateProjectionMatrix();
    });

    this.paintKeyHandler = (event) => {
      const index = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
      if (index < 0) return;
      this.paintIndex = index;
      writePaintIndex(index);
      this.tintPlayer();
    };
    window.addEventListener('keydown', this.paintKeyHandler);

    this.updateHud();
  }

  /** 加载 Forma 模型；外壳会先把面板停在"加载中" */
  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const [car, truck, gate] = await Promise.all([
      loader.loadAsync(new URL('./models/out/car.glb', import.meta.url).href),
      loader.loadAsync(new URL('./models/out/truck.glb', import.meta.url).href),
      loader.loadAsync(new URL('./models/out/gate.glb', import.meta.url).href),
    ]);
    this.carTemplate = car.scene;
    this.truckTemplate = truck.scene;
    this.gateTemplate = gate.scene;

    const player = car.scene.clone(true);
    const prepared = this.prepareInstance(player, PAINTS[this.paintIndex]);
    this.playerPaintMaterials = prepared.paint;
    this.playerAccentMaterials = prepared.accent;
    this.playerModel = player;
    this.playerGroup.add(player);
    this.addPlayerGlows();

    for (let i = 0; i < OPPONENTS; i++) {
      const holder = new THREE.Group();
      const model = car.scene.clone(true);
      this.prepareInstance(model, AI_COLORS[i % AI_COLORS.length]);
      holder.add(model);
      this.addTailGlow(holder, AI_COLORS[i % AI_COLORS.length]);
      this.scene.add(holder);
      this.opponents.push({
        holder,
        model,
        progress: START_DISTANCE,
        lateral: 0,
        speed: 0,
        baseSpeed: 54,
        targetLateral: 0,
        changeTimer: 0,
        isBoss: false,
        passed: false,
        bumpCooldown: 0,
      });
    }

    if (this.truckTemplate) {
      const holder = new THREE.Group();
      const model = this.truckTemplate.clone(true);
      this.prepareInstance(model, 0x8a5cff);
      holder.add(model);
      holder.visible = false;
      this.scene.add(holder);
      this.bossTruckHolder = holder;
    }

    this.buildGates();
    this.resetRace();
  }

  onStart(): void {
    this.resetRace();
    this.sfx.startAmbient();
  }

  onPause(): void {
    this.sfx.pauseAmbient();
  }

  onResume(): void {
    this.sfx.startAmbient();
  }

  onEnd(): void {
    this.sfx.stopAmbient();
    this.sfx.play('finish', 0.85);
  }

  update(dt: number, time: number): void {
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.overtakeCooldown = Math.max(0, this.overtakeCooldown - dt);
    this.boostTimer = Math.max(0, this.boostTimer - dt);
    this.nitroTimer = Math.max(0, this.nitroTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerEl.dataset.show = 'false';
        this.bannerEl.textContent = '';
      }
    }

    if (this.countdown > 0) {
      this.countdown -= dt;
      const label =
        this.countdown > 2.6 ? '3' : this.countdown > 1.6 ? '2' : this.countdown > GO_WINDOW ? '1' : 'GO';
      if (label !== this.countdownLabel) {
        this.countdownLabel = label;
        this.countdownEl.textContent = label;
        this.countdownEl.dataset.show = 'true';
        this.sfx.play('countdown', 0.55);
      }
      if (this.countdown <= 0) {
        this.countdownEl.dataset.show = 'false';
        this.countdownEl.textContent = '';
      }
    }

    const started = this.countdown <= GO_WINDOW;
    const input = this.ctx.input;
    const ratio = THREE.MathUtils.clamp(
      (this.speed - CRUISE_SPEED) / (MAX_SPEED * NITRO_FACTOR - CRUISE_SPEED),
      0,
      1,
    );

    const steer = input.pointer.down
      ? -THREE.MathUtils.clamp(input.pointer.x, -1, 1)
      : this.readSteering();
    this.lastSteer = steer;
    const steerSpeed = 14 - 4.5 * ratio;
    this.lateral += steer * steerSpeed * dt;
    this.lateral -= this.track.curvatureAt(this.progress) * this.speed * this.speed * 0.11 * dt;
    if (this.lateral > PLAYER_LIMIT || this.lateral < -PLAYER_LIMIT) {
      this.lateral = THREE.MathUtils.clamp(this.lateral, -PLAYER_LIMIT, PLAYER_LIMIT);
      this.speed *= 0.9995;
      this.shake = Math.max(this.shake, 0.12);
    }

    const throttle =
      started && !this.ended && (input.down('KeyW') || input.down('ArrowUp') || input.pointer.down);

    if ((input.pressed('Space') || this.nitroQueued) && this.nitro > 0 && started && !this.ended) {
      this.nitro -= 1;
      this.nitroTimer = 2.6;
      this.sfx.play('boost', 0.75);
    }
    this.nitroQueued = false;

    let targetSpeed = throttle ? MAX_SPEED : CRUISE_SPEED;
    if (this.countdown > GO_WINDOW) targetSpeed = 0;
    if (this.ended) targetSpeed = CRUISE_SPEED * 0.55;
    if (this.boostTimer > 0) targetSpeed = Math.max(targetSpeed, MAX_SPEED * BOOST_FACTOR);
    if (this.nitroTimer > 0) targetSpeed = Math.max(targetSpeed, MAX_SPEED * NITRO_FACTOR);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (throttle ? 1.1 : 1.5));
    if (targetSpeed === 0) this.speed = 0;

    if (started && !this.ended) {
      this.progress = Math.min(FINISH_DISTANCE, this.progress + this.speed * dt);
    }

    this.placePlayer(time, ratio);
    this.updateOpponents(dt);
    this.updateObstacles(dt, time);
    this.updatePickups(dt);

    for (const gate of this.gates) {
      gate.group.visible = Math.abs(gate.distance - this.progress) < 400;
    }

    if (started && !this.ended) {
      this.resolveHazards(dt);
      this.resolvePickups(dt);
      this.spawn();
    }

    this.updateBoss(dt);
    this.updateRank();
    this.updateCamera(dt, ratio);
    this.updateEnvironment(dt, ratio, throttle);
    this.sfx.setEnginePitch(ratio * 0.8 + (this.nitroTimer > 0 ? 0.2 : 0));

    this.score = Math.floor((this.progress - START_DISTANCE) / 10) + this.bonus;
    this.ctx.setScore(this.score);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.updateHud();
    }

    if (!this.ended && this.progress >= FINISH_DISTANCE) this.finish();
  }

  dispose(): void {
    this.sfx.dispose();
    this.unsubscribeResize();
    window.removeEventListener('keydown', this.paintKeyHandler);
    for (const item of this.disposables) item.dispose();
    this.track.dispose();
    this.city.dispose();
    for (const root of [this.carTemplate, this.truckTemplate, this.gateTemplate]) {
      if (root) disposeTree(root);
    }
    this.nitroButton.remove();
    this.countdownEl.remove();
    this.bannerEl.remove();
  }

  // —— 每局重置 ————————————————————————————————————————————————

  private resetRace(): void {
    this.progress = START_DISTANCE;
    this.speed = 0;
    this.lateral = 0;
    this.lastSteer = 0;
    this.score = 0;
    this.bonus = 0;
    this.rank = RACERS;
    this.nitro = 0;
    this.shield = false;
    this.nitroTimer = 0;
    this.boostTimer = 0;
    this.invulnerable = 0;
    this.shake = 0;
    this.bumpCooldown = 0;
    this.overtakeCooldown = 0;
    this.countdown = COUNTDOWN;
    this.countdownLabel = '';
    this.bannerTimer = 0;
    this.bannerEl.dataset.show = 'false';
    this.bannerEl.textContent = '';
    this.countdownEl.dataset.show = 'false';
    this.countdownEl.textContent = '';
    this.nitroQueued = false;
    this.hudTimer = 0;
    this.nextSpawn = START_DISTANCE + 120;
    this.nextPad = START_DISTANCE + 240;
    this.nextPickup = START_DISTANCE + 330;
    this.pickupToggle = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.bossDropTimer = 0;
    this.ended = false;
    if (this.bossTruckHolder) this.bossTruckHolder.visible = false;

    this.playerGroup.position.copy(this.track.positionAt(START_DISTANCE, 0, 0.05));
    this.track.basisAt(START_DISTANCE, this.basis);
    this.playerGroup.quaternion.setFromRotationMatrix(this.basis);
    if (this.playerModel) this.playerModel.rotation.set(0, 0, 0);

    for (let i = 0; i < this.opponents.length; i++) {
      const opponent = this.opponents[i];
      opponent.progress = START_DISTANCE + 10 + i * 8;
      opponent.lateral = LANES[i % LANES.length];
      opponent.targetLateral = opponent.lateral;
      opponent.speed = 0;
      opponent.baseSpeed = 50 + i * 1.2;
      opponent.changeTimer = 1 + Math.random() * 2;
      opponent.isBoss = false;
      opponent.passed = false;
      opponent.bumpCooldown = 0;
      opponent.model.visible = true;
      this.placeOpponent(opponent);
    }

    for (const hammer of this.hammers) {
      hammer.active = false;
      hammer.hit = false;
      hammer.group.visible = false;
    }
    for (const spike of this.spikes) {
      spike.active = false;
      spike.hit = false;
      spike.group.visible = false;
    }
    for (const turbine of this.turbines) {
      turbine.active = false;
      turbine.hit = false;
      turbine.group.visible = false;
    }
    for (const pad of this.pads) {
      pad.active = false;
      pad.used = false;
      pad.group.visible = false;
    }
    for (const pickup of this.pickups) {
      pickup.active = false;
      pickup.group.visible = false;
    }

    this.fogColor.setHex(STAGE_FOG[0]);
    this.snapCamera();
    this.updateHud();
  }

  // —— 输入与镜头 ————————————————————————————————————————————

  private readSteering(): number {
    const { input } = this.ctx;
    // 正数是向左（赛道的 lateral 正方向）
    const left = input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0;
    const right = input.down('KeyD') || input.down('ArrowRight') ? -1 : 0;
    return left + right;
  }

  private placePlayer(time: number, ratio: number): void {
    const frame = this.track.frameAt(this.progress);
    const bob = Math.sin(time * 18) * 0.006 * ratio;
    this.playerGroup.position
      .copy(frame.point)
      .addScaledVector(frame.side, this.lateral)
      .addScaledVector(frame.up, 0.05 + bob);
    this.track.basisAt(this.progress, this.basis);
    this.playerGroup.quaternion.setFromRotationMatrix(this.basis);
    if (this.playerModel) {
      this.playerModel.rotation.z = -this.lastSteer * 0.07;
      this.playerModel.rotation.x = -0.02 * ratio;
    }
  }

  private snapCamera(): void {
    const frame = this.track.frameAt(this.progress - 8.2);
    this.camera.position
      .copy(frame.point)
      .addScaledVector(frame.side, this.lateral * 0.55)
      .addScaledVector(frame.up, 3.95);
    const ahead = this.track.frameAt(this.progress + 19);
    this.lookAt.copy(ahead.point).addScaledVector(ahead.up, 1.25);
    this.camera.lookAt(this.lookAt);
  }

  private updateCamera(dt: number, ratio: number): void {
    const frame = this.track.frameAt(this.progress - 8.2);
    const ahead = this.track.frameAt(this.progress + 19);
    const jitter = this.shake > 0 ? this.shake * 0.4 : 0;
    this.cameraGoal
      .copy(frame.point)
      .addScaledVector(frame.side, this.lateral * 0.55 + (Math.random() - 0.5) * jitter)
      .addScaledVector(frame.up, 3.95 + ratio * 1.0 + (Math.random() - 0.5) * jitter);
    this.camera.position.lerp(this.cameraGoal, 1 - Math.exp(-dt * 7));
    this.lookAt
      .copy(ahead.point)
      .addScaledVector(ahead.side, this.lateral * 0.65)
      .addScaledVector(ahead.up, 1.25);
    this.camera.lookAt(this.lookAt);
    this.camera.rotateZ(
      THREE.MathUtils.clamp(this.track.curvatureAt(this.progress) * 10, -0.05, 0.05),
    );
    const fov = (this.camera.aspect < 1 ? 76 : 64) + ratio * 8;
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  private tintPlayer(): void {
    const color = PAINTS[this.paintIndex];
    for (const material of this.playerPaintMaterials) {
      material.color.setHex(color);
      material.emissive.setHex(color);
    }
    for (const material of this.playerAccentMaterials) {
      material.emissive.setHex(color);
    }
    this.playerGlow.color.setHex(color);
    if (this.tailGlow) (this.tailGlow.material as THREE.SpriteMaterial).color.setHex(color);
    if (this.groundGlowMaterial) this.groundGlowMaterial.color.setHex(color);
  }

  // —— 对手与 Boss ——————————————————————————————————————————

  private placeOpponent(opponent: Opponent): void {
    const frame = this.track.frameAt(opponent.progress);
    opponent.holder.position
      .copy(frame.point)
      .addScaledVector(frame.side, opponent.lateral)
      .addScaledVector(frame.up, 0.05);
    this.track.basisAt(opponent.progress, this.basis);
    opponent.holder.quaternion.setFromRotationMatrix(this.basis);
    opponent.model.rotation.z = (opponent.targetLateral - opponent.lateral) * -0.05;
    if (opponent.isBoss && this.bossTruckHolder) {
      this.bossTruckHolder.position.copy(opponent.holder.position);
      this.bossTruckHolder.quaternion.copy(opponent.holder.quaternion);
    }
  }

  private updateOpponents(dt: number): void {
    const stage = Math.min(2, Math.floor((this.progress - START_DISTANCE) / 1000));
    const racing = this.countdown <= GO_WINDOW && !this.ended;
    for (const opponent of this.opponents) {
      opponent.bumpCooldown = Math.max(0, opponent.bumpCooldown - dt);
      if (racing) {
        opponent.changeTimer -= dt;
        if (opponent.changeTimer <= 0) {
          opponent.changeTimer = 1.6 + Math.random() * 2.4;
          opponent.targetLateral = this.pickAiLane(opponent);
        }
        opponent.lateral += (opponent.targetLateral - opponent.lateral) * Math.min(1, dt * 1.7);
        const diff = opponent.progress - this.progress;
        const rubber = diff < -50 ? 6 : diff > 30 ? 4 : 0;
        const target = opponent.baseSpeed + stage * 0.5 + rubber;
        opponent.speed += (target - opponent.speed) * Math.min(1, dt * 0.9);
        opponent.progress += opponent.speed * dt;
      }
      this.placeOpponent(opponent);

      if (!opponent.isBoss && !this.ended && this.bumpCooldown <= 0) {
        if (
          Math.abs(opponent.progress - this.progress) < 2.4 &&
          Math.abs(opponent.lateral - this.lateral) < 1.65
        ) {
          this.speed = Math.max(HIT_SPEED, this.speed * 0.82);
          this.lateral = THREE.MathUtils.clamp(
            this.lateral + Math.sign(this.lateral - opponent.lateral || 1) * 0.4,
            -PLAYER_LIMIT,
            PLAYER_LIMIT,
          );
          this.bumpCooldown = 0.9;
          this.shake = 0.5;
          this.sfx.play('hit', 0.6);
        }
      }
    }
  }

  private pickAiLane(opponent: Opponent): number {
    let best = LANES[Math.floor(Math.random() * LANES.length)];
    for (let attempt = 0; attempt < 4; attempt++) {
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      const blocked = this.opponents.some(
        (other) =>
          other !== opponent &&
          Math.abs(other.progress - opponent.progress) < 6 &&
          Math.abs(other.lateral - lane) < 2.2,
      );
      if (!blocked) return lane;
      best = lane;
    }
    return best;
  }

  private updateBoss(dt: number): void {
    const travelled = this.progress - START_DISTANCE;
    if (!this.bossSpawned && travelled >= 2000) {
      this.bossSpawned = true;
      let leader: Opponent | null = null;
      for (const opponent of this.opponents) {
        if (!leader || opponent.progress > leader.progress) leader = opponent;
      }
      if (leader && this.bossTruckHolder) {
        this.boss = leader;
        leader.isBoss = true;
        leader.model.visible = false;
        leader.progress = Math.min(FINISH_DISTANCE + 40, this.progress + 40);
        leader.lateral = 0;
        leader.baseSpeed = 60;
        leader.speed = 60;
        this.bossTruckHolder.visible = true;
        this.bossTruckHolder.position.copy(leader.holder.position);
        this.bossDropTimer = 4;
        this.showBanner('Boss 出现：在终点前超越它！', 2.6);
        this.sfx.play('overtake', 0.8);
      }
    }

    if (!this.boss || this.bossDefeated || this.ended) return;

    this.bossDropTimer -= dt;
    if (this.bossDropTimer <= 0) {
      this.bossDropTimer = 5.5;
      this.spawnHammerAt(this.boss.lateral, this.boss.progress + 4);
    }

    if (this.boss.progress < this.progress - 0.5) {
      this.bossDefeated = true;
      this.bonus += 500;
      this.boss.baseSpeed = 24;
      this.boss.speed = 24;
      this.showBanner('击败 Boss！+500', 2.2);
      this.sfx.play('overtake', 0.9);
    }
  }

  // —— 障碍、道具与生成 ——————————————————————————————————————

  private updateObstacles(dt: number, time: number): void {
    for (const hammer of this.hammers) {
      if (!hammer.active) continue;
      hammer.pivot.rotation.y = hammer.baseAngle + Math.sin(time * 1.35 + hammer.phase) * 0.85;
      if (this.progress - hammer.progress > 30) {
        hammer.active = false;
        hammer.group.visible = false;
      }
    }
    for (const spike of this.spikes) {
      if (!spike.active) continue;
      if (this.progress - spike.progress > 30) {
        spike.active = false;
        spike.group.visible = false;
      }
    }
    for (const turbine of this.turbines) {
      if (!turbine.active) continue;
      turbine.blades.rotation.z += dt * (5 + (this.progress - START_DISTANCE) / 800);
      if (this.progress - turbine.progress > 30) {
        turbine.active = false;
        turbine.group.visible = false;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const pad of this.pads) {
      if (!pad.active) continue;
      if (this.progress - pad.progress > 30) {
        pad.active = false;
        pad.group.visible = false;
      }
    }
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      pickup.spin.rotation.y += dt * 2.2;
      pickup.spin.position.y = 1.15 + Math.sin(this.progress * 0.1 + pickup.phase) * 0.12;
      if (this.progress - pickup.progress > 30) {
        pickup.active = false;
        pickup.group.visible = false;
      }
    }
  }

  private resolveHazards(dt: number): void {
    const dtProgress = this.speed * dt;
    for (const hammer of this.hammers) {
      if (!hammer.active || hammer.hit) continue;
      if (Math.abs(hammer.progress - this.progress) > 12) continue;
      const angle = hammer.pivot.rotation.y;
      const tipLateral = hammer.lateral + Math.cos(angle) * 6.4;
      const tipProgress = hammer.progress - Math.sin(angle) * 6.4;
      if (
        pointSegmentDistance(
          this.lateral,
          this.progress,
          hammer.lateral,
          hammer.progress,
          tipLateral,
          tipProgress,
        ) < 1.0 + dtProgress
      ) {
        hammer.hit = true;
        this.takeHit();
      }
    }
    for (const spike of this.spikes) {
      if (!spike.active || spike.hit) continue;
      if (
        Math.abs(spike.lateral - this.lateral) < 1.25 &&
        spike.progress >= this.progress - 1.2 - dtProgress &&
        spike.progress <= this.progress + 1.2
      ) {
        spike.hit = true;
        this.takeHit();
      }
    }
    for (const turbine of this.turbines) {
      if (!turbine.active || turbine.hit) continue;
      if (
        Math.abs(turbine.lateral - this.lateral) < 1.6 &&
        turbine.progress >= this.progress - 1.6 - dtProgress &&
        turbine.progress <= this.progress + 1.6
      ) {
        turbine.hit = true;
        this.takeHit();
      }
    }
  }

  private resolvePickups(dt: number): void {
    const dtProgress = this.speed * dt;
    for (const pad of this.pads) {
      if (!pad.active || pad.used) continue;
      if (
        Math.abs(pad.lateral - this.lateral) < 1.35 &&
        pad.progress >= this.progress - 1.9 - dtProgress &&
        pad.progress <= this.progress + 1.9
      ) {
        pad.used = true;
        pad.active = false;
        pad.group.visible = false;
        this.boostTimer = 1.6;
        this.bonus += 10;
        this.sfx.play('boost', 0.55);
      }
    }
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      if (
        Math.abs(pickup.lateral - this.lateral) < 1.5 &&
        pickup.progress >= this.progress - 2.1 - dtProgress &&
        pickup.progress <= this.progress + 2.1
      ) {
        pickup.active = false;
        pickup.group.visible = false;
        this.bonus += 20;
        if (pickup.kind === 'nitro') {
          this.nitro = Math.min(2, this.nitro + 1);
          this.sfx.play('pickup', 0.8);
        } else {
          this.shield = true;
          this.sfx.play('shield', 0.8);
        }
      }
    }
  }

  private takeHit(): void {
    if (this.invulnerable > 0) return;
    if (this.shield) {
      this.shield = false;
      this.invulnerable = 1;
      this.shake = 0.4;
      this.sfx.play('shield', 0.9);
      this.showBanner('护盾挡下了一击', 1.1);
      return;
    }
    this.speed = Math.min(this.speed, HIT_SPEED);
    this.invulnerable = 1.2;
    this.shake = 0.7;
    this.sfx.play('hit', 0.9);
  }

  private spawn(): void {
    if (this.progress > FINISH_DISTANCE - 80) return;
    if (this.progress >= this.nextSpawn) {
      const stage = Math.min(2, Math.floor((this.progress - START_DISTANCE) / 1000));
      const gap = THREE.MathUtils.clamp(120 - stage * 16 - this.speed * 0.55, 64, 140);
      this.nextSpawn = this.progress + gap;
      this.spawnWave(stage);
    }
    if (this.progress >= this.nextPad) {
      this.nextPad = this.progress + 250 + Math.random() * 140;
      this.spawnPad();
    }
    if (this.progress >= this.nextPickup) {
      this.nextPickup = this.progress + 290 + Math.random() * 160;
      this.pickupToggle = (this.pickupToggle + 1) % 2;
      this.spawnPickup(this.pickupToggle === 0 ? 'nitro' : 'shield');
    }
  }

  private spawnWave(stage: number): void {
    const lanes = [0, 1, 2, 3, 4];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const count = stage === 0 ? 1 : stage === 1 ? 2 : Math.random() < 0.6 ? 2 : 3;
    const base = this.progress + SPAWN_AHEAD;
    for (let i = 0; i < count; i++) {
      const lane = lanes[i];
      const lateral = LANES[lane];
      const progress = base + Math.random() * 14;
      const roll = Math.random();
      if (roll < 0.36) {
        const side = lane < 2 ? -1 : 1;
        this.spawnHammerAt(side * (ROAD_HALF - 0.8), progress);
      } else if (roll < 0.68) {
        this.spawnSpike(lateral, progress);
      } else {
        this.spawnTurbine(lateral, progress);
      }
    }
  }

  private spawnHammerAt(lateral: number, progress: number): void {
    const hammer = this.hammers.find((item) => !item.active);
    if (!hammer) return;
    hammer.active = true;
    hammer.hit = false;
    hammer.progress = progress;
    hammer.lateral = lateral;
    hammer.phase = Math.random() * Math.PI * 2;
    hammer.baseAngle = lateral < 0 ? 0 : Math.PI;
    hammer.group.visible = true;
    this.placeRoadObject(hammer.group, progress, lateral);
    hammer.pivot.rotation.y = hammer.baseAngle;
  }

  private spawnSpike(lateral: number, progress: number): void {
    const spike = this.spikes.find((item) => !item.active);
    if (!spike) return;
    spike.active = true;
    spike.hit = false;
    spike.progress = progress;
    spike.lateral = lateral;
    spike.group.visible = true;
    this.placeRoadObject(spike.group, progress, lateral);
  }

  private spawnTurbine(lateral: number, progress: number): void {
    const turbine = this.turbines.find((item) => !item.active);
    if (!turbine) return;
    turbine.active = true;
    turbine.hit = false;
    turbine.progress = progress;
    turbine.lateral = lateral;
    turbine.group.visible = true;
    this.placeRoadObject(turbine.group, progress, lateral);
  }

  private spawnPad(): void {
    const pad = this.pads.find((item) => !item.active);
    if (!pad) return;
    const lateral = LANES[Math.floor(Math.random() * LANES.length)];
    pad.active = true;
    pad.used = false;
    pad.progress = this.progress + SPAWN_AHEAD + 20;
    pad.lateral = lateral;
    pad.group.visible = true;
    this.placeRoadObject(pad.group, pad.progress, lateral, 0.02);
  }

  private spawnPickup(kind: 'nitro' | 'shield'): void {
    const pickup = this.pickups.find((item) => !item.active);
    if (!pickup) return;
    const lateral = LANES[Math.floor(Math.random() * LANES.length)];
    pickup.active = true;
    pickup.kind = kind;
    pickup.progress = this.progress + SPAWN_AHEAD + 30;
    pickup.lateral = lateral;
    pickup.group.visible = true;
    this.placeRoadObject(pickup.group, pickup.progress, lateral);
    pickup.nitroMesh.visible = kind === 'nitro';
    pickup.shieldMesh.visible = kind === 'shield';
  }

  private placeRoadObject(group: THREE.Group, progress: number, lateral: number, height = 0.02): void {
    const frame = this.track.frameAt(progress);
    group.position
      .copy(frame.point)
      .addScaledVector(frame.side, lateral)
      .addScaledVector(frame.up, height);
    this.track.roadBasisAt(progress, this.basis);
    group.quaternion.setFromRotationMatrix(this.basis);
  }

  // —— 名次、终点与 HUD ————————————————————————————————————

  private updateRank(): void {
    let ahead = 0;
    let passedSomeone = false;
    for (const opponent of this.opponents) {
      if (opponent.progress > this.progress + 0.6) ahead += 1;
      if (opponent.progress < this.progress - 0.6 && !opponent.passed && !this.ended) {
        opponent.passed = true;
        this.bonus += 50;
        passedSomeone = true;
      }
    }
    this.rank = ahead + 1;
    if (passedSomeone && this.overtakeCooldown <= 0) {
      this.overtakeCooldown = 0.9;
      this.sfx.play('overtake', 0.6);
    }
  }

  private finish(): void {
    this.ended = true;
    const place = this.rank;
    const placeBonus = [500, 400, 300, 200, 100, 50][place - 1] ?? 50;
    this.bonus += placeBonus;
    this.score = Math.floor(RACE_DISTANCE / 10) + this.bonus;
    this.ctx.setScore(this.score);
    this.showBanner(place === 1 ? `冠军！+${placeBonus}` : `第 ${place} 名 · +${placeBonus}`, 3);
    this.ctx.end();
  }

  private updateHud(): void {
    const travelled = Math.max(0, this.progress - START_DISTANCE);
    this.rankStat.set(`${this.rank}/${RACERS}`);
    this.speedStat.set(`${Math.round(this.speed * 3.6)} km/h`);
    this.scoreStat.set(String(this.score));
    this.progressFill.style.width = `${Math.min(100, (travelled / RACE_DISTANCE) * 100).toFixed(1)}%`;
    this.nitroBadge.textContent = `氮气 ×${this.nitro}`;
    this.nitroBadge.dataset.off = this.nitro > 0 ? 'false' : 'true';
    this.shieldBadge.textContent = this.shield ? '护盾 就绪' : '护盾 —';
    this.shieldBadge.dataset.off = this.shield ? 'false' : 'true';
    this.nitroButton.disabled = this.nitro <= 0 || this.countdown > GO_WINDOW || this.ended;
  }

  private showBanner(text: string, seconds: number): void {
    this.bannerEl.textContent = text;
    this.bannerEl.dataset.show = 'true';
    this.bannerTimer = seconds;
  }

  private updateEnvironment(dt: number, ratio: number, throttle: boolean): void {
    const stage = Math.min(2, Math.floor((this.progress - START_DISTANCE) / 1000));
    const target = new THREE.Color(STAGE_FOG[stage]);
    const blend = 1 - Math.exp(-dt * 1.2);
    this.fogColor.lerp(target, blend);
    const fog = this.scene.fog;
    if (fog instanceof THREE.Fog) fog.color.lerp(target, blend);

    const playerPosition = this.playerGroup.position;
    this.sun.position.set(playerPosition.x - 26, playerPosition.y + 44, playerPosition.z + 24);
    this.sun.target.position.set(playerPosition.x, playerPosition.y, playerPosition.z - 20);
    this.sun.target.updateMatrixWorld();
    this.rimPink.position.set(playerPosition.x + 20, playerPosition.y + 12, playerPosition.z - 20);
    this.rimCyan.position.set(playerPosition.x - 20, playerPosition.y + 10, playerPosition.z + 18);

    this.city.update(dt, this.camera.position);
    if (this.streakMaterial) this.streakMaterial.opacity = ratio * 0.5;

    const flame = throttle || this.nitroTimer > 0 ? 0.9 : 0.18;
    for (const sprite of this.exhaustGlows) {
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = flame * (0.75 + Math.random() * 0.25);
      sprite.scale.set(0.9 + flame * 0.5, 0.5 + flame * 0.35, 1);
    }
    if (this.groundGlowMaterial) this.groundGlowMaterial.opacity = 0.1 + ratio * 0.1;
    this.playerGlow.intensity = 8 + ratio * 8;
  }

  // —— 场景搭建 ————————————————————————————————————————————

  private buildObstaclePools(): void {
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1b2440, metalness: 0.7, roughness: 0.4 });
    const pinkNeon = new THREE.MeshStandardMaterial({
      color: 0x0b0b16,
      emissive: 0xff2d78,
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    const barGeometry = new THREE.BoxGeometry(6.4, 0.28, 0.28);
    const headGeometry = new THREE.BoxGeometry(0.9, 0.5, 0.6);
    const postGeometry = new THREE.CylinderGeometry(0.18, 0.22, 1.1, 10);
    this.disposables.push(darkMetal, pinkNeon, barGeometry, headGeometry, postGeometry);

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const pivot = new THREE.Group();
      const post = new THREE.Mesh(postGeometry, darkMetal);
      post.position.y = 0.55;
      const bar = new THREE.Mesh(barGeometry, darkMetal);
      bar.position.set(3.2, 1.15, 0);
      const head = new THREE.Mesh(headGeometry, pinkNeon);
      head.position.set(6.2, 1.15, 0);
      pivot.add(bar, head);
      group.add(post, pivot);
      group.visible = false;
      this.scene.add(group);
      this.hammers.push({
        group,
        pivot,
        progress: 0,
        lateral: 0,
        baseAngle: 0,
        phase: 0,
        active: false,
        hit: false,
      });
    }

    const spikeMaterial = new THREE.MeshStandardMaterial({
      color: 0x11131f,
      emissive: 0xff3d3d,
      emissiveIntensity: 0.7,
      metalness: 0.5,
      roughness: 0.5,
    });
    const spikeGeometry = new THREE.ConeGeometry(0.26, 0.8, 6);
    this.disposables.push(spikeMaterial, spikeGeometry);
    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      for (let k = -2; k <= 2; k++) {
        const cone = new THREE.Mesh(spikeGeometry, spikeMaterial);
        cone.position.set(k * 0.46, 0.4, (k % 2) * 0.3);
        cone.castShadow = true;
        group.add(cone);
      }
      group.visible = false;
      this.scene.add(group);
      this.spikes.push({ group, progress: 0, lateral: 0, active: false, hit: false });
    }

    const turbineBody = new THREE.MeshStandardMaterial({ color: 0x1b2440, metalness: 0.8, roughness: 0.35 });
    const turbineNeon = new THREE.MeshStandardMaterial({
      color: 0x0b0b16,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    const ringGeometry = new THREE.TorusGeometry(0.95, 0.12, 8, 24);
    const bladeGeometry = new THREE.BoxGeometry(0.16, 1.7, 0.08);
    const standGeometry = new THREE.CylinderGeometry(0.14, 0.2, 0.9, 8);
    this.disposables.push(turbineBody, turbineNeon, ringGeometry, bladeGeometry, standGeometry);
    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const ring = new THREE.Mesh(ringGeometry, turbineNeon);
      ring.position.y = 1.15;
      const blades = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const blade = new THREE.Mesh(bladeGeometry, turbineBody);
        blade.rotation.z = (k * Math.PI) / 2;
        blade.castShadow = true;
        blades.add(blade);
      }
      blades.position.y = 1.15;
      const stand = new THREE.Mesh(standGeometry, turbineBody);
      stand.position.y = 0.45;
      group.add(ring, blades, stand);
      group.visible = false;
      this.scene.add(group);
      this.turbines.push({ group, blades, progress: 0, lateral: 0, active: false, hit: false });
    }
  }

  private buildPickupPools(): void {
    this.glowTexture = makeGlowTexture();
    this.disposables.push(this.glowTexture);

    const arrowTexture = makeArrowTexture();
    const padMaterial = new THREE.MeshBasicMaterial({
      map: arrowTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const padGeometry = new THREE.PlaneGeometry(2.8, 3.4);
    this.disposables.push(arrowTexture, padMaterial, padGeometry);
    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const pad = new THREE.Mesh(padGeometry, padMaterial);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.06;
      group.add(pad);
      group.visible = false;
      this.scene.add(group);
      this.pads.push({ group, progress: 0, lateral: 0, active: false, used: false });
    }

    const nitroMaterial = new THREE.MeshStandardMaterial({
      color: 0x07222e,
      emissive: 0x22d3ee,
      emissiveIntensity: 2,
      metalness: 0.6,
      roughness: 0.25,
    });
    const shieldMaterial = new THREE.MeshStandardMaterial({
      color: 0x140a2e,
      emissive: 0x8a5cff,
      emissiveIntensity: 2,
      metalness: 0.6,
      roughness: 0.25,
    });
    const tankGeometry = new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12);
    const ringGeometry = new THREE.TorusGeometry(0.44, 0.05, 8, 20);
    const shieldGeometry = new THREE.TorusGeometry(0.58, 0.1, 8, 24);
    this.disposables.push(nitroMaterial, shieldMaterial, tankGeometry, ringGeometry, shieldGeometry);

    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const spin = new THREE.Group();
      const nitro = new THREE.Group();
      const tank = new THREE.Mesh(tankGeometry, nitroMaterial);
      const ring = new THREE.Mesh(ringGeometry, nitroMaterial);
      ring.rotation.x = Math.PI / 2;
      nitro.add(tank, ring);
      const shield = new THREE.Group();
      const shieldRing = new THREE.Mesh(shieldGeometry, shieldMaterial);
      shield.add(shieldRing);
      spin.add(nitro, shield);
      spin.position.y = 1.15;
      group.add(spin);
      this.addGlowChild(group, 0x8a5cff, 1.8, 1.0, 1.15);
      group.visible = false;
      this.scene.add(group);
      this.pickups.push({
        group,
        spin,
        nitroMesh: nitro,
        shieldMesh: shield,
        kind: 'nitro',
        progress: 0,
        lateral: 0,
        active: false,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildTrophy(): void {
    const gold = new THREE.MeshStandardMaterial({
      color: 0xffd447,
      metalness: 1,
      roughness: 0.25,
      emissive: 0x6b4a00,
      emissiveIntensity: 0.5,
    });
    const cupGeometry = new THREE.CylinderGeometry(0.62, 0.34, 0.9, 16);
    const stemGeometry = new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10);
    const baseGeometry = new THREE.CylinderGeometry(0.5, 0.56, 0.22, 16);
    this.disposables.push(gold, cupGeometry, stemGeometry, baseGeometry);

    const trophy = new THREE.Group();
    const cup = new THREE.Mesh(cupGeometry, gold);
    cup.position.y = 1.15;
    const stem = new THREE.Mesh(stemGeometry, gold);
    stem.position.y = 0.48;
    const base = new THREE.Mesh(baseGeometry, gold);
    base.position.y = 0.14;
    trophy.add(cup, stem, base);
    trophy.position.set(0, 7.2, 0);
    trophy.scale.setScalar(1.1);
    this.finishTrophy = trophy;
  }

  private buildGates(): void {
    if (!this.gateTemplate) return;
    for (let i = 0; i < GATE_DISTANCES.length; i++) {
      const group = new THREE.Group();
      group.add(this.gateTemplate.clone(true));
      const isFinish = i === GATE_DISTANCES.length - 1;
      this.prepareGate(group, isFinish ? 0xffd447 : 0x22d3ee);
      const distance = GATE_DISTANCES[i];
      group.position.copy(this.track.positionAt(distance, 0, 0));
      this.track.basisAt(distance, this.basis);
      group.quaternion.setFromRotationMatrix(this.basis);
      if (isFinish && this.finishTrophy) group.add(this.finishTrophy);
      this.addGlowChild(group, isFinish ? 0xffd447 : 0x22d3ee, 12, 5, 5.4, 0.4);
      this.scene.add(group);
      group.visible = false;
      this.gates.push({ group, distance });
    }
  }

  private buildStreaks(): void {
    const count = 90;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const distance = START_DISTANCE - 40 + Math.random() * (this.track.length - START_DISTANCE);
      const frame = this.track.frameAt(distance);
      const lateral = (Math.random() < 0.5 ? -1 : 1) * (8.5 + Math.random() * 26);
      const height = 1 + Math.random() * 16;
      const start = frame.point
        .clone()
        .addScaledVector(frame.side, lateral)
        .addScaledVector(frame.up, height);
      const end = start.clone().addScaledVector(frame.tangent, 3 + Math.random() * 5);
      positions[i * 6] = start.x;
      positions[i * 6 + 1] = start.y;
      positions[i * 6 + 2] = start.z;
      positions[i * 6 + 3] = end.x;
      positions[i * 6 + 4] = end.y;
      positions[i * 6 + 5] = end.z;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.streakMaterial = new THREE.LineBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(geometry, this.streakMaterial);
    this.scene.add(new THREE.LineSegments(geometry, this.streakMaterial));
  }

  private buildEnvironment(): void {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x03040a);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const panels: [number, number, number, number, number, number, number][] = [
      [0x22d3ee, -8, 3, -10, 10, 2, 2],
      [0xff2d78, 8, 2, 6, 8, 2, 2],
      [0x8a5cff, 0, 8, -6, 6, 2, 2],
      [0xffd447, 0, -1, 12, 6, 1, 1],
      [0x101830, 0, 12, 0, 20, 1, 20],
    ];
    const envMaterials: THREE.Material[] = [];
    for (const [color, x, y, z, sx, sy, sz] of panels) {
      const material = new THREE.MeshBasicMaterial({ color });
      envMaterials.push(material);
      const panel = new THREE.Mesh(geometry, material);
      panel.position.set(x, y, z);
      panel.scale.set(sx, sy, sz);
      envScene.add(panel);
    }
    const pmrem = new THREE.PMREMGenerator(this.ctx.renderer);
    const environment = pmrem.fromScene(envScene, 0.05).texture;
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();
    geometry.dispose();
    for (const material of envMaterials) material.dispose();
    this.disposables.push(environment);
  }

  private addPlayerGlows(): void {
    if (!this.glowTexture) return;
    const color = PAINTS[this.paintIndex];
    const tail = makeGlow(this.disposables, this.glowTexture, color, 2.0, 0.6);
    tail.position.set(0, 0.62, 2.35);
    this.tailGlow = tail;
    this.playerGroup.add(tail);

    for (const x of [-0.55, 0.55]) {
      const light = makeGlow(this.disposables, this.glowTexture, 0xd8f6ff, 0.9, 0.55);
      light.position.set(x, 0.58, -2.45);
      this.playerGroup.add(light);
    }

    for (const x of [-0.42, 0.42]) {
      const flame = makeGlow(this.disposables, this.glowTexture, 0x66e0ff, 0.5, 0.28);
      flame.position.set(x, 0.36, 2.52);
      this.exhaustGlows.push(flame);
      this.playerGroup.add(flame);
    }

    const groundMaterial = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const groundGeometry = new THREE.PlaneGeometry(3.2, 4.8);
    this.groundGlowMaterial = groundMaterial;
    this.disposables.push(groundMaterial, groundGeometry);
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.02;
    this.playerGroup.add(ground);

    // 一圈接触阴影，把车压回路面，避免看起来在飘
    const shadowTexture = makeShadowTexture();
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      toneMapped: false,
    });
    const shadowGeometry = new THREE.PlaneGeometry(3.2, 5.4);
    this.disposables.push(shadowTexture, shadowMaterial, shadowGeometry);
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    this.playerGroup.add(shadow);
  }

  private addTailGlow(holder: THREE.Group, color: number): void {
    if (!this.glowTexture) return;
    const glow = makeGlow(this.disposables, this.glowTexture, color, 1.6, 0.5);
    glow.position.set(0, 0.6, 2.35);
    holder.add(glow);
  }

  private addGlowChild(
    parent: THREE.Group,
    color: number,
    width: number,
    height: number,
    y: number,
    z = 0,
  ): void {
    if (!this.glowTexture) return;
    const glow = makeGlow(this.disposables, this.glowTexture, color, width, height);
    glow.position.set(0, y, z);
    parent.add(glow);
  }

  // —— 模型准备 ————————————————————————————————————————————

  private prepareInstance(
    root: THREE.Object3D,
    paint: number,
  ): { paint: THREE.MeshStandardMaterial[]; accent: THREE.MeshStandardMaterial[] } {
    const paintMaterials: THREE.MeshStandardMaterial[] = [];
    const accentMaterials: THREE.MeshStandardMaterial[] = [];
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      const original = object.material;
      const list = Array.isArray(original) ? original : [original];
      const next = list.map((material) => {
        if (material.name === 'neon' || material.name === 'neon2' || material.name === 'neon3') {
          const color = material.name === 'neon' ? 0xd8f6ff : paint;
          const neon = new THREE.MeshStandardMaterial({
            color: 0x0a0a12,
            emissive: color,
            emissiveIntensity: material.name === 'neon3' ? 1.6 : 2.4,
            roughness: 0.34,
            metalness: 0,
          });
          this.disposables.push(neon);
          if (material.name !== 'neon') accentMaterials.push(neon);
          return neon;
        }
        const clone = material.clone();
        if (clone instanceof THREE.MeshStandardMaterial && material.name.startsWith('paint')) {
          clone.color.setHex(paint);
          clone.emissive.setHex(paint);
          clone.emissiveIntensity = 0.18;
          paintMaterials.push(clone);
        } else if (clone instanceof THREE.MeshStandardMaterial && material.name === 'cargo') {
          clone.color.setHex(0x241c48);
          clone.emissive.setHex(0x1a0f33);
          clone.emissiveIntensity = 0.55;
        }
        this.disposables.push(clone);
        return clone;
      });
      object.material = Array.isArray(original) ? next : next[0];
    });
    return { paint: paintMaterials, accent: accentMaterials };
  }

  private prepareGate(root: THREE.Object3D, neonColor: number): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const original = object.material;
      const list = Array.isArray(original) ? original : [original];
      const next = list.map((material) => {
        if (material.name === 'neon' || material.name === 'sign') {
          const glow = new THREE.MeshStandardMaterial({
            color: 0x0b0b16,
            emissive: material.name === 'sign' ? 0xff2d78 : neonColor,
            emissiveIntensity: material.name === 'sign' ? 1.1 : 2.4,
            roughness: 0.4,
          });
          this.disposables.push(glow);
          return glow;
        }
        const clone = material.clone();
        this.disposables.push(clone);
        return clone;
      });
      object.material = Array.isArray(original) ? next : next[0];
    });
  }
}

// —— 小工具 ————————————————————————————————————————————————

function pointSegmentDistance(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  let t = lengthSq > 0 ? ((px - ax) * dx + (pz - az) * dz) / lengthSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return Math.hypot(px - cx, pz - cz);
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) material.dispose();
  });
}

function readPaintIndex(): number {
  try {
    const value = Number(localStorage.getItem(PAINT_KEY));
    return Number.isInteger(value) && value >= 0 && value < PAINTS.length ? value : 0;
  } catch {
    return 0;
  }
}

function writePaintIndex(index: number): void {
  try {
    localStorage.setItem(PAINT_KEY, String(index));
  } catch {
    // 隐私模式下写不进去，只影响下次打开时的默认车漆
  }
}

/** 一圈径向渐变，用作车灯、尾灯、排气和道具的光晕 */
function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.65)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGlow(
  disposables: { dispose(): void }[],
  texture: THREE.Texture,
  color: number,
  width: number,
  height: number,
): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(material);
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  return sprite;
}

/** 车底接触阴影的径向渐变 */
function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(0,0,0,0.8)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.35)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 绿色加速带：箭头指向画布下方，铺到路面上后正好指向前方 */
function makeArrowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 160);
    ctx.strokeStyle = '#3dff9e';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';
    ctx.shadowColor = '#3dff9e';
    ctx.shadowBlur = 18;
    for (let i = 0; i < 3; i++) {
      const y = 12 + i * 48;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(64, y + 34);
      ctx.lineTo(112, y);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
