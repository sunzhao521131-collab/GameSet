import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';
import { City } from './City';
import { SparkField } from './Effects';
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
  readonly halo: THREE.Object3D;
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
  readonly nitroOrbit: THREE.Object3D;
  readonly shieldOrbit: THREE.Object3D;
  readonly nitroMesh: THREE.Object3D;
  readonly shieldMesh: THREE.Object3D;
  readonly nitroMarker: THREE.Object3D;
  readonly shieldMarker: THREE.Object3D;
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
  private readonly steerPad = document.createElement('div');
  private readonly steerLeftButton = document.createElement('button');
  private readonly steerRightButton = document.createElement('button');
  private readonly throttleButton = document.createElement('button');
  private readonly countdownEl = document.createElement('div');
  private readonly bannerEl = document.createElement('div');
  private readonly flashEl = document.createElement('div');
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
  private readonly glowTexture: THREE.Texture;
  private readonly sparks: SparkField;
  private tailGlow: THREE.Sprite | null = null;
  private exhaustGlows: THREE.Sprite[] = [];
  private groundGlowMaterial: THREE.MeshBasicMaterial | null = null;
  private streakMaterial: THREE.LineBasicMaterial | null = null;
  private hammerNeon!: THREE.MeshStandardMaterial;
  private hammerRingMaterial!: THREE.MeshBasicMaterial;
  private spikeNeon!: THREE.MeshStandardMaterial;
  private turbineNeon!: THREE.MeshStandardMaterial;
  private turbineCore!: THREE.MeshStandardMaterial;
  private padArrowTexture!: THREE.CanvasTexture;
  private padBeamMaterial!: THREE.SpriteMaterial;
  private nitroNeon!: THREE.MeshStandardMaterial;
  private shieldNeon!: THREE.MeshStandardMaterial;
  private nitroBeamMaterial!: THREE.SpriteMaterial;
  private shieldBeamMaterial!: THREE.SpriteMaterial;
  private virtualSteerLeft = false;
  private virtualSteerRight = false;
  private virtualThrottle = false;
  private readonly releaseVirtualControls = (): void => {
    this.virtualSteerLeft = false;
    this.virtualSteerRight = false;
    this.virtualThrottle = false;
    this.steerLeftButton.dataset.held = 'false';
    this.steerRightButton.dataset.held = 'false';
    this.throttleButton.dataset.held = 'false';
  };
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
  private flash = 0;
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
    this.flashEl.className = 'nr-flash';
    ctx.hud.append(this.flashEl);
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

    this.steerPad.className = 'nr-steer';
    this.steerLeftButton.className = 'nr-hold nr-steer-btn';
    this.steerLeftButton.type = 'button';
    this.steerLeftButton.textContent = '◀';
    this.steerLeftButton.setAttribute('aria-label', '向左');
    this.steerRightButton.className = 'nr-hold nr-steer-btn';
    this.steerRightButton.type = 'button';
    this.steerRightButton.textContent = '▶';
    this.steerRightButton.setAttribute('aria-label', '向右');
    this.steerPad.append(this.steerLeftButton, this.steerRightButton);

    this.throttleButton.className = 'nr-hold nr-throttle';
    this.throttleButton.type = 'button';
    this.throttleButton.innerHTML = '油门<small>按住</small>';
    this.throttleButton.setAttribute('aria-label', '按住加速');
    ctx.hud.append(this.steerPad, this.throttleButton);

    this.bindHold(
      this.steerLeftButton,
      () => {
        this.virtualSteerLeft = true;
      },
      () => {
        this.virtualSteerLeft = false;
      },
    );
    this.bindHold(
      this.steerRightButton,
      () => {
        this.virtualSteerRight = true;
      },
      () => {
        this.virtualSteerRight = false;
      },
    );
    this.bindHold(
      this.throttleButton,
      () => {
        this.virtualThrottle = true;
      },
      () => {
        this.virtualThrottle = false;
      },
    );
    window.addEventListener('blur', this.releaseVirtualControls);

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

    this.glowTexture = makeGlowTexture();
    this.disposables.push(this.glowTexture);
    this.sparks = new SparkField(this.glowTexture, 260);
    this.disposables.push(this.sparks);
    this.scene.add(this.sparks.points);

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
    this.releaseVirtualControls();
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

    const steerButtons = this.virtualSteerLeft || this.virtualSteerRight;
    const steer =
      input.pointer.down && !steerButtons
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
      started &&
      !this.ended &&
      (input.down('KeyW') || input.down('ArrowUp') || input.pointer.down || this.virtualThrottle);

    if ((input.pressed('Space') || this.nitroQueued) && this.nitro > 0 && started && !this.ended) {
      this.nitro -= 1;
      this.nitroTimer = 2.6;
      this.sfx.play('boost', 0.75);
      this.sparks.burst(
        this.track.positionAt(this.progress - 2.2, this.lateral, 0.75),
        0x22d3ee,
        18,
        8,
        0.55,
      );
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
    this.updatePickups(dt, time);
    this.sparks.update(dt);
    this.flash = Math.max(0, this.flash - dt * 1.7);
    this.flashEl.style.opacity = String(this.flash);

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
    this.steerPad.remove();
    this.throttleButton.remove();
    this.countdownEl.remove();
    this.bannerEl.remove();
    this.flashEl.remove();
    window.removeEventListener('blur', this.releaseVirtualControls);
  }

  // —— 每局重置 ————————————————————————————————————————————————

  private resetRace(): void {
    this.releaseVirtualControls();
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
    this.flash = 0;
    this.flashEl.style.opacity = '0';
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
    const left =
      input.down('KeyA') || input.down('ArrowLeft') || this.virtualSteerLeft ? 1 : 0;
    const right =
      input.down('KeyD') || input.down('ArrowRight') || this.virtualSteerRight ? 1 : 0;
    return left - right;
  }

  /** 按住式虚拟按键：按下持续生效，抬起、取消或丢失指针捕获时释放 */
  private bindHold(button: HTMLButtonElement, onDown: () => void, onUp: () => void): void {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // 个别浏览器不支持指针捕获，pointerup 依然会触发
      }
      button.dataset.held = 'true';
      onDown();
    });
    const release = (): void => {
      button.dataset.held = 'false';
      onUp();
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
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
      // 贴到镜头里的对手会穿帮，直接藏掉；正常跟车不受影响
      if (!opponent.isBoss) {
        opponent.holder.visible =
          opponent.holder.position.distanceTo(this.camera.position) > 6.2;
      }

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
      this.sparks.burst(this.boss.holder.position.clone().setY(this.boss.holder.position.y + 1), 0xffd447, 28, 11, 0.75);
    }
  }

  // —— 障碍、道具与生成 ——————————————————————————————————————

  private updateObstacles(dt: number, time: number): void {
    const beat = time * 4.2;
    this.hammerNeon.emissiveIntensity = 2.8 + Math.sin(beat) * 0.5;
    this.hammerRingMaterial.opacity = 0.13 + Math.sin(beat) * 0.05;
    this.spikeNeon.emissiveIntensity = 1.8 + Math.sin(time * 5.6) * 0.45;
    this.turbineNeon.emissiveIntensity = 2.3 + Math.sin(time * 3.3) * 0.4;
    this.turbineCore.emissiveIntensity = 3.4 + Math.sin(time * 6.4) * 1.0;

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
      turbine.halo.rotation.z -= dt * 1.7;
      if (this.progress - turbine.progress > 30) {
        turbine.active = false;
        turbine.group.visible = false;
      }
    }
  }

  private updatePickups(dt: number, time: number): void {
    this.nitroNeon.emissiveIntensity = 2.6 + Math.sin(time * 4.6) * 0.5;
    this.shieldNeon.emissiveIntensity = 2.6 - Math.sin(time * 4.6) * 0.5;
    this.nitroBeamMaterial.opacity = 0.84 + Math.sin(time * 3.4) * 0.12;
    this.shieldBeamMaterial.opacity = 0.84 - Math.sin(time * 3.4) * 0.12;
    this.padBeamMaterial.opacity = 0.9 + Math.sin(time * 3.8) * 0.1;
    this.padArrowTexture.offset.y = (this.padArrowTexture.offset.y + dt * 1.3) % 1;

    for (const pad of this.pads) {
      if (!pad.active) continue;
      if (this.progress - pad.progress > 30) {
        pad.active = false;
        pad.group.visible = false;
      }
    }
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      const orbit = pickup.kind === 'nitro' ? pickup.nitroOrbit : pickup.shieldOrbit;
      orbit.rotation.y += dt * 2.1;
      orbit.rotation.x = Math.sin(time * 1.4 + pickup.phase) * 0.4;
      pickup.spin.position.y = 1.15 + Math.sin(time * 1.9 + pickup.phase) * 0.12;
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
        this.sparks.burst(this.track.positionAt(pad.progress, pad.lateral, 0.35), 0x3dff9e, 18, 8, 0.5);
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
        this.sparks.burst(
          this.track.positionAt(pickup.progress, pickup.lateral, 1.15),
          pickup.kind === 'nitro' ? 0x22d3ee : 0x9a6bff,
          22,
          9,
          0.6,
        );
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
      this.sparks.burst(this.track.positionAt(this.progress, this.lateral, 0.8), 0x9a6bff, 24, 10, 0.6);
      return;
    }
    this.speed = Math.min(this.speed, HIT_SPEED);
    this.invulnerable = 1.2;
    this.shake = 0.7;
    this.flash = 0.62;
    this.sfx.play('hit', 0.9);
    this.sparks.burst(this.track.positionAt(this.progress, this.lateral, 0.8), 0xff6b8a, 30, 12, 0.7);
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
    pickup.nitroMarker.visible = kind === 'nitro';
    pickup.shieldMarker.visible = kind === 'shield';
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
    this.sparks.burst(this.track.positionAt(FINISH_DISTANCE, 0, 2.4), 0xffd447, 40, 12, 0.9);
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
    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x151b2e,
      metalness: 0.85,
      roughness: 0.32,
    });
    const hammerNeon = new THREE.MeshStandardMaterial({
      color: 0x0b0b16,
      emissive: 0xff2d78,
      emissiveIntensity: 2.2,
      metalness: 0.3,
      roughness: 0.3,
    });
    const hammerStripe = new THREE.MeshStandardMaterial({
      color: 0x231a10,
      emissive: 0xffd9a0,
      emissiveIntensity: 1.8,
      metalness: 0.2,
      roughness: 0.45,
    });
    const spikeNeon = new THREE.MeshStandardMaterial({
      color: 0x140609,
      emissive: 0xff3b3b,
      emissiveIntensity: 1.8,
      metalness: 0.25,
      roughness: 0.35,
    });
    const turbineNeon = new THREE.MeshStandardMaterial({
      color: 0x06141a,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.3,
      metalness: 0.3,
      roughness: 0.3,
    });
    const turbineCore = new THREE.MeshStandardMaterial({
      color: 0x0a1c22,
      emissive: 0xc8f6ff,
      emissiveIntensity: 3.4,
      metalness: 0.1,
      roughness: 0.2,
    });
    const hammerRingMaterial = new THREE.MeshBasicMaterial({
      color: 0xff2d78,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const turbineRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.hammerNeon = hammerNeon;
    this.hammerRingMaterial = hammerRingMaterial;
    this.spikeNeon = spikeNeon;
    this.turbineNeon = turbineNeon;
    this.turbineCore = turbineCore;
    this.disposables.push(
      darkMetal,
      hammerNeon,
      hammerStripe,
      spikeNeon,
      turbineNeon,
      turbineCore,
      hammerRingMaterial,
      turbineRingMaterial,
    );

    // 铁锤：带警示灯的旋转底座 + 液压横臂 + 双面锤头，地面画出挥击范围
    const hammerBaseDark = mergedGeometry([
      [new THREE.BoxGeometry(1.9, 0.16, 1.9), placePart(0, 0.08, 0)],
      [new THREE.BoxGeometry(1.3, 0.26, 1.3), placePart(0, 0.3, 0)],
      [new THREE.CylinderGeometry(0.24, 0.36, 1.0, 12), placePart(0, 0.93, 0)],
      [new THREE.BoxGeometry(0.74, 0.72, 0.74), placePart(0, 1.5, 0)],
    ]);
    const hammerBaseNeon = mergedGeometry([
      [new THREE.BoxGeometry(1.92, 0.06, 0.08), placePart(0, 0.15, 0.92)],
      [new THREE.BoxGeometry(1.92, 0.06, 0.08), placePart(0, 0.15, -0.92)],
      [new THREE.BoxGeometry(0.08, 0.06, 1.92), placePart(0.92, 0.15, 0)],
      [new THREE.BoxGeometry(0.08, 0.06, 1.92), placePart(-0.92, 0.15, 0)],
      [new THREE.TorusGeometry(0.33, 0.04, 6, 18), placePart(0, 0.62, 0, Math.PI / 2)],
      [new THREE.BoxGeometry(0.07, 0.78, 0.07), placePart(0, 1.0, 0.3)],
      [new THREE.BoxGeometry(0.07, 0.78, 0.07), placePart(0, 1.0, -0.3)],
      [new THREE.BoxGeometry(0.18, 0.1, 0.18), placePart(0, 1.92, 0)],
    ]);
    const hammerSwingDark = mergedGeometry([
      [new THREE.BoxGeometry(6.2, 0.34, 0.46), placePart(3.15, 0, 0)],
      [new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12), placePart(0, 0, 0, 0, 0, Math.PI / 2)],
      [new THREE.BoxGeometry(0.8, 0.5, 0.56), placePart(-0.55, 0, 0)],
      [new THREE.BoxGeometry(1.2, 1.1, 1.34), placePart(6.05, -0.16, 0)],
      [new THREE.CylinderGeometry(0.52, 0.52, 0.14, 18), placePart(6.05, -0.16, 0.72, Math.PI / 2)],
      [new THREE.CylinderGeometry(0.52, 0.52, 0.14, 18), placePart(6.05, -0.16, -0.72, Math.PI / 2)],
      [new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), placePart(2.1, 0.26, 0, 0, 0, Math.PI / 2)],
    ]);
    // 横臂上的暖白警示环，和粉色霓虹交替，远处一眼看出是危险机械
    const hammerSwingStripe = mergedGeometry(
      [0.8, 1.7, 2.6, 3.5, 4.4, 5.3].map(
        (x): readonly [THREE.BufferGeometry, THREE.Matrix4] => [
          new THREE.BoxGeometry(0.3, 0.52, 0.62),
          placePart(x, 0, 0),
        ],
      ),
    );
    const hammerSwingNeon = mergedGeometry([
      [new THREE.BoxGeometry(5.4, 0.05, 0.05), placePart(3.0, 0.16, 0.2)],
      [new THREE.BoxGeometry(5.4, 0.05, 0.05), placePart(3.0, 0.16, -0.2)],
      [new THREE.BoxGeometry(0.07, 0.9, 0.9), placePart(6.68, -0.16, 0)],
      // 锤头两个朝向玩家的面：霓虹矩形描边 + 中心块，近距离一眼看出是锤子
      [new THREE.BoxGeometry(1.16, 0.12, 0.05), placePart(6.05, 0.36, 0.7)],
      [new THREE.BoxGeometry(1.16, 0.12, 0.05), placePart(6.05, -0.68, 0.7)],
      [new THREE.BoxGeometry(0.12, 1.04, 0.05), placePart(5.53, -0.16, 0.7)],
      [new THREE.BoxGeometry(0.12, 1.04, 0.05), placePart(6.57, -0.16, 0.7)],
      [new THREE.BoxGeometry(0.9, 0.14, 0.07), placePart(6.05, -0.16, 0.72)],
      [new THREE.BoxGeometry(0.14, 0.86, 0.07), placePart(6.05, -0.16, 0.72)],
      [new THREE.BoxGeometry(1.16, 0.12, 0.05), placePart(6.05, 0.36, -0.7)],
      [new THREE.BoxGeometry(1.16, 0.12, 0.05), placePart(6.05, -0.68, -0.7)],
      [new THREE.BoxGeometry(0.12, 1.04, 0.05), placePart(5.53, -0.16, -0.7)],
      [new THREE.BoxGeometry(0.12, 1.04, 0.05), placePart(6.57, -0.16, -0.7)],
      [new THREE.BoxGeometry(0.9, 0.14, 0.07), placePart(6.05, -0.16, -0.72)],
      [new THREE.BoxGeometry(0.14, 0.86, 0.07), placePart(6.05, -0.16, -0.72)],
      // 环绕锤头的霓虹腰带，侧视也能看出块头
      [new THREE.BoxGeometry(1.36, 0.08, 0.08), placePart(6.05, 0.4, 0.65)],
      [new THREE.BoxGeometry(1.36, 0.08, 0.08), placePart(6.05, 0.4, -0.65)],
      [new THREE.BoxGeometry(1.36, 0.08, 0.08), placePart(6.05, -0.72, 0.65)],
      [new THREE.BoxGeometry(1.36, 0.08, 0.08), placePart(6.05, -0.72, -0.65)],
    ]);
    const hammerDecalGeometry = new THREE.RingGeometry(5.4, 6.7, 48);
    this.disposables.push(
      hammerBaseDark,
      hammerBaseNeon,
      hammerSwingDark,
      hammerSwingStripe,
      hammerSwingNeon,
      hammerDecalGeometry,
    );

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const pivot = new THREE.Group();
      pivot.position.y = 1.5;
      const base = new THREE.Mesh(hammerBaseDark, darkMetal);
      const baseLights = new THREE.Mesh(hammerBaseNeon, hammerNeon);
      const arm = new THREE.Mesh(hammerSwingDark, darkMetal);
      const stripes = new THREE.Mesh(hammerSwingStripe, hammerStripe);
      const armLights = new THREE.Mesh(hammerSwingNeon, hammerNeon);
      const decal = new THREE.Mesh(hammerDecalGeometry, hammerRingMaterial);
      decal.rotation.x = -Math.PI / 2;
      decal.position.y = 0.04;
      const glow = makeGlow(this.disposables, this.glowTexture, 0xff2d78, 3.0, 2.0);
      glow.position.set(6.05, -0.16, 0);
      pivot.add(arm, stripes, armLights, glow);
      group.add(base, baseLights, decal, pivot);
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

    // 尖刺条：整排底板 + 交错钢刺，刺尖发红光
    const spikeParts: Array<readonly [THREE.BufferGeometry, THREE.Matrix4]> = [
      [new THREE.BoxGeometry(3.2, 0.16, 1.9), placePart(0, 0.08, 0)],
    ];
    const spikeTipParts: Array<readonly [THREE.BufferGeometry, THREE.Matrix4]> = [
      [new THREE.BoxGeometry(3.24, 0.05, 0.08), placePart(0, 0.17, 0.94)],
      [new THREE.BoxGeometry(3.24, 0.05, 0.08), placePart(0, 0.17, -0.94)],
    ];
    for (let k = 0; k < 7; k++) {
      const x = -1.35 + k * 0.45;
      const z = k % 2 === 0 ? 0.28 : -0.28;
      spikeParts.push([new THREE.ConeGeometry(0.2, 0.92, 6), placePart(x, 0.62, z)]);
      spikeTipParts.push([new THREE.ConeGeometry(0.085, 0.3, 6), placePart(x, 1.1, z)]);
    }
    const spikeBodyGeometry = mergedGeometry(spikeParts);
    const spikeTipGeometry = mergedGeometry(spikeTipParts);
    this.disposables.push(spikeBodyGeometry, spikeTipGeometry);

    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(spikeBodyGeometry, darkMetal);
      const tips = new THREE.Mesh(spikeTipGeometry, spikeNeon);
      const glow = makeGlow(this.disposables, this.glowTexture, 0xff3b3b, 2.4, 1.2);
      glow.position.y = 0.7;
      group.add(body, tips, glow);
      group.visible = false;
      this.scene.add(group);
      this.spikes.push({ group, progress: 0, lateral: 0, active: false, hit: false });
    }

    // 涡轮：立式支架 + 外圈光轮 + 六叶扭曲扇叶 + 发光轮毂，地面警示圈
    const turbineBaseGeometry = mergedGeometry([
      [new THREE.BoxGeometry(1.9, 0.16, 1.3), placePart(0, 0.08, 0)],
      [new THREE.BoxGeometry(1.1, 0.4, 0.8), placePart(0, 0.34, -0.05)],
      [new THREE.CylinderGeometry(0.15, 0.22, 1.0, 10), placePart(0, 0.98, -0.3)],
      [new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), placePart(0, 1.55, -0.05, Math.PI / 2)],
    ]);
    const haloParts: Array<readonly [THREE.BufferGeometry, THREE.Matrix4]> = [
      [new THREE.TorusGeometry(1.02, 0.07, 8, 28), placePart(0, 0, 0)],
    ];
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 2;
      haloParts.push([
        new THREE.BoxGeometry(0.16, 0.26, 0.1),
        placePart(Math.cos(angle) * 1.02, Math.sin(angle) * 1.02, 0, 0, 0, angle),
      ]);
    }
    const turbineHaloGeometry = mergedGeometry(haloParts);
    const rotorParts: Array<readonly [THREE.BufferGeometry, THREE.Matrix4]> = [
      [new THREE.CylinderGeometry(0.24, 0.24, 0.34, 14), placePart(0, 0, 0, Math.PI / 2)],
    ];
    for (let k = 0; k < 6; k++) {
      const matrix = new THREE.Matrix4().makeRotationZ((k * Math.PI) / 3);
      matrix.multiply(new THREE.Matrix4().makeRotationY(0.55));
      matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.62, 0));
      rotorParts.push([new THREE.BoxGeometry(0.32, 1.0, 0.06), matrix]);
    }
    const turbineRotorGeometry = mergedGeometry(rotorParts);
    const turbineCoreGeometry = mergedGeometry([
      [new THREE.CylinderGeometry(0.11, 0.11, 0.38, 12), placePart(0, 0, 0.02, Math.PI / 2)],
      [new THREE.TorusGeometry(0.3, 0.03, 6, 20), placePart(0, 0, 0.18)],
    ]);
    const turbineDecalGeometry = new THREE.RingGeometry(1.15, 1.55, 40);
    this.disposables.push(
      turbineBaseGeometry,
      turbineHaloGeometry,
      turbineRotorGeometry,
      turbineCoreGeometry,
      turbineDecalGeometry,
    );

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const stand = new THREE.Mesh(turbineBaseGeometry, darkMetal);
      const halo = new THREE.Group();
      halo.position.set(0, 1.55, 0.15);
      halo.add(new THREE.Mesh(turbineHaloGeometry, turbineNeon));
      const blades = new THREE.Group();
      blades.position.copy(halo.position);
      blades.add(
        new THREE.Mesh(turbineRotorGeometry, darkMetal),
        new THREE.Mesh(turbineCoreGeometry, turbineCore),
      );
      const decal = new THREE.Mesh(turbineDecalGeometry, turbineRingMaterial);
      decal.rotation.x = -Math.PI / 2;
      decal.position.y = 0.04;
      const glow = makeGlow(this.disposables, this.glowTexture, 0x22d3ee, 3.0, 3.0);
      glow.position.set(0, 1.55, 0.3);
      group.add(stand, halo, blades, decal, glow);
      group.visible = false;
      this.scene.add(group);
      this.turbines.push({
        group,
        blades,
        halo,
        progress: 0,
        lateral: 0,
        active: false,
        hit: false,
      });
    }
  }

  private buildPickupPools(): void {
    const beamTexture = makeBeamTexture();
    this.disposables.push(beamTexture);
    this.padBeamMaterial = makeBeamMaterial(beamTexture, 0x3dff9e);

    // 加速带：半透明发光边框 + 滚动箭头 + 两侧光轨 + 光柱
    const padBaseTexture = makePadBaseTexture();
    const padBaseMaterial = new THREE.MeshBasicMaterial({
      map: padBaseTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    });
    const padBaseGeometry = new THREE.PlaneGeometry(3.0, 3.6);
    this.padArrowTexture = makePadArrowTexture();
    const padArrowMaterial = new THREE.MeshBasicMaterial({
      map: this.padArrowTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    });
    const padArrowGeometry = new THREE.PlaneGeometry(2.3, 3.0);
    const padRailGeometry = mergedGeometry([
      [new THREE.BoxGeometry(0.08, 0.06, 3.6), placePart(-1.46, 0.04, 0)],
      [new THREE.BoxGeometry(0.08, 0.06, 3.6), placePart(1.46, 0.04, 0)],
    ]);
    const padRailMaterial = new THREE.MeshStandardMaterial({
      color: 0x061a10,
      emissive: 0x3dff9e,
      emissiveIntensity: 2.4,
      metalness: 0.2,
      roughness: 0.35,
    });
    this.disposables.push(
      padBaseTexture,
      padBaseMaterial,
      padBaseGeometry,
      this.padArrowTexture,
      padArrowMaterial,
      padArrowGeometry,
      padRailGeometry,
      padRailMaterial,
      this.padBeamMaterial,
    );

    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const base = new THREE.Mesh(padBaseGeometry, padBaseMaterial);
      base.rotation.x = -Math.PI / 2;
      base.position.y = 0.03;
      const arrows = new THREE.Mesh(padArrowGeometry, padArrowMaterial);
      arrows.rotation.x = -Math.PI / 2;
      arrows.position.y = 0.05;
      const rails = new THREE.Mesh(padRailGeometry, padRailMaterial);
      const beam = new THREE.Sprite(this.padBeamMaterial);
      beam.scale.set(2.6, 7.4, 1);
      beam.position.y = 3.0;
      group.add(base, arrows, rails, beam);
      group.visible = false;
      this.scene.add(group);
      this.pads.push({ group, progress: 0, lateral: 0, active: false, used: false });
    }

    // 氮气罐：金属瓶身 + 发光燃料环 + 三层全息轨道
    const nitroShell = new THREE.MeshStandardMaterial({
      color: 0x0e1a26,
      metalness: 0.9,
      roughness: 0.26,
    });
    this.nitroNeon = new THREE.MeshStandardMaterial({
      color: 0x06141a,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.6,
      metalness: 0.2,
      roughness: 0.25,
    });
    const shieldShell = new THREE.MeshStandardMaterial({
      color: 0x140d2a,
      metalness: 0.9,
      roughness: 0.26,
    });
    this.shieldNeon = new THREE.MeshStandardMaterial({
      color: 0x0b0720,
      emissive: 0x9a6bff,
      emissiveIntensity: 2.6,
      metalness: 0.2,
      roughness: 0.25,
    });
    this.nitroBeamMaterial = makeBeamMaterial(beamTexture, 0x22d3ee);
    this.shieldBeamMaterial = makeBeamMaterial(beamTexture, 0x9a6bff);
    this.disposables.push(
      nitroShell,
      this.nitroNeon,
      shieldShell,
      this.shieldNeon,
      this.nitroBeamMaterial,
      this.shieldBeamMaterial,
    );

    const nitroBodyGeometry = mergedGeometry([
      [new THREE.CylinderGeometry(0.24, 0.24, 0.62, 14), placePart(0, 0, 0)],
      [new THREE.CylinderGeometry(0.17, 0.24, 0.12, 14), placePart(0, 0.37, 0)],
      [new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), placePart(0, 0.5, 0)],
      [new THREE.CylinderGeometry(0.15, 0.15, 0.06, 10), placePart(0, 0.59, 0)],
      [new THREE.CylinderGeometry(0.24, 0.19, 0.1, 14), placePart(0, -0.36, 0)],
      [new THREE.ConeGeometry(0.09, 0.18, 8), placePart(0, -0.48, 0, Math.PI)],
    ]);
    const nitroGlowGeometry = mergedGeometry([
      [new THREE.TorusGeometry(0.245, 0.028, 6, 20), placePart(0, 0.3, 0, Math.PI / 2)],
      [new THREE.TorusGeometry(0.245, 0.028, 6, 20), placePart(0, -0.3, 0, Math.PI / 2)],
      [new THREE.BoxGeometry(0.06, 0.46, 0.06), placePart(0.24, 0, 0)],
      [new THREE.BoxGeometry(0.06, 0.46, 0.06), placePart(-0.24, 0, 0)],
      [new THREE.BoxGeometry(0.06, 0.46, 0.06), placePart(0, 0, 0.24)],
      [new THREE.BoxGeometry(0.06, 0.46, 0.06), placePart(0, 0, -0.24)],
    ]);
    const nitroOrbitGeometry = mergedGeometry([
      [new THREE.TorusGeometry(0.5, 0.022, 4, 28), placePart(0, 0, 0)],
      [new THREE.TorusGeometry(0.46, 0.018, 4, 24), placePart(0, 0, 0, Math.PI / 2)],
      [new THREE.TorusGeometry(0.42, 0.016, 4, 24), placePart(0, 0, 0, 0, Math.PI / 2)],
    ]);

    // 护盾：六边形装甲板 + 发光徽记 + 会旋转的轨道光环
    const shieldBodyGeometry = mergedGeometry([
      [new THREE.CylinderGeometry(0.46, 0.46, 0.09, 6), placePart(0, 0, 0, Math.PI / 2)],
      [new THREE.CylinderGeometry(0.3, 0.3, 0.1, 6), placePart(0, 0, 0.06, Math.PI / 2)],
    ]);
    const shieldEmblemGeometry = mergedGeometry([
      [new THREE.TorusGeometry(0.36, 0.028, 4, 6), placePart(0, 0, 0.12)],
      [new THREE.OctahedronGeometry(0.16, 0), placePart(0, 0, 0.14)],
    ]);
    const shieldOrbitGeometry = mergedGeometry([
      [new THREE.TorusGeometry(0.6, 0.016, 4, 32), placePart(0, 0, 0, 0, Math.PI / 2)],
      [new THREE.TorusGeometry(0.66, 0.014, 4, 40), placePart(0, 0, 0, Math.PI / 2)],
    ]);
    const markerGeometry = new THREE.RingGeometry(0.78, 1.02, 40);
    const nitroMarkerMaterial = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const shieldMarkerMaterial = new THREE.MeshBasicMaterial({
      color: 0x9a6bff,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.disposables.push(
      nitroBodyGeometry,
      nitroGlowGeometry,
      nitroOrbitGeometry,
      shieldBodyGeometry,
      shieldEmblemGeometry,
      shieldOrbitGeometry,
      markerGeometry,
      nitroMarkerMaterial,
      shieldMarkerMaterial,
    );

    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const spin = new THREE.Group();

      const nitro = new THREE.Group();
      nitro.scale.setScalar(1.3);
      const nitroOrbit = new THREE.Mesh(nitroOrbitGeometry, this.nitroNeon);
      nitro.add(
        new THREE.Mesh(nitroBodyGeometry, nitroShell),
        new THREE.Mesh(nitroGlowGeometry, this.nitroNeon),
        nitroOrbit,
      );
      const nitroGlow = makeGlow(this.disposables, this.glowTexture, 0x22d3ee, 2.2, 2.2);
      nitro.add(nitroGlow);
      const nitroBeam = new THREE.Sprite(this.nitroBeamMaterial);
      nitroBeam.scale.set(1.8, 6.6, 1);
      nitroBeam.position.y = 0.5;
      nitro.add(nitroBeam);

      const shield = new THREE.Group();
      shield.scale.setScalar(1.25);
      const shieldOrbit = new THREE.Mesh(shieldOrbitGeometry, this.shieldNeon);
      shield.add(
        new THREE.Mesh(shieldBodyGeometry, shieldShell),
        new THREE.Mesh(shieldEmblemGeometry, this.shieldNeon),
        shieldOrbit,
      );
      const shieldGlow = makeGlow(this.disposables, this.glowTexture, 0x9a6bff, 2.2, 2.2);
      shield.add(shieldGlow);
      const shieldBeam = new THREE.Sprite(this.shieldBeamMaterial);
      shieldBeam.scale.set(1.9, 6.8, 1);
      shieldBeam.position.y = 0.5;
      shield.add(shieldBeam);

      const nitroMarker = new THREE.Mesh(markerGeometry, nitroMarkerMaterial);
      nitroMarker.rotation.x = -Math.PI / 2;
      nitroMarker.position.y = 0.07;
      const shieldMarker = new THREE.Mesh(markerGeometry, shieldMarkerMaterial);
      shieldMarker.rotation.x = -Math.PI / 2;
      shieldMarker.position.y = 0.07;

      spin.add(nitro, shield);
      spin.position.y = 1.15;
      group.add(spin, nitroMarker, shieldMarker);
      group.visible = false;
      this.scene.add(group);
      this.pickups.push({
        group,
        spin,
        nitroOrbit,
        shieldOrbit,
        nitroMesh: nitro,
        shieldMesh: shield,
        nitroMarker,
        shieldMarker,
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

/** 把多个带变换的图元合成一个几何体，减少障碍物的 draw call */
function mergedGeometry(
  parts: ReadonlyArray<readonly [THREE.BufferGeometry, THREE.Matrix4]>,
): THREE.BufferGeometry {
  const geometries = parts.map(([source, matrix]) => {
    // 八面体这类多面体是非索引几何体，和索引几何体混在一起无法合并
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    return geometry.applyMatrix4(matrix);
  });
  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) throw new Error('障碍物几何体合并失败');
  return merged;
}

/** 生成只含平移/旋转的矩阵，用来摆放待合并的图元 */
function placePart(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
}

/** 竖直光柱贴图：底亮顶淡、左右羽化，让道具和加速带远远就能看见 */
function makeBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const vertical = ctx.createLinearGradient(0, 256, 0, 0);
    vertical.addColorStop(0, 'rgba(255,255,255,1)');
    vertical.addColorStop(0.55, 'rgba(255,255,255,0.8)');
    vertical.addColorStop(0.85, 'rgba(255,255,255,0.25)');
    vertical.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vertical;
    ctx.fillRect(0, 0, 64, 256);
    ctx.globalCompositeOperation = 'destination-in';
    const horizontal = ctx.createLinearGradient(0, 0, 64, 0);
    horizontal.addColorStop(0, 'rgba(0,0,0,0)');
    horizontal.addColorStop(0.5, 'rgba(0,0,0,1)');
    horizontal.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizontal;
    ctx.fillRect(0, 0, 64, 256);
    ctx.globalCompositeOperation = 'source-over';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeBeamMaterial(texture: THREE.Texture, color: number): THREE.SpriteMaterial {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  // 光柱要在霓虹路面和楼群里也能一眼看到，稍微过曝一点
  material.color.multiplyScalar(1.7);
  return material;
}

/** 加速带底板：半透明深色路面 + 荧光圆角边框和四角高亮 */
function makePadBaseTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    roundRectPath(ctx, 12, 12, 232, 232, 30);
    ctx.fillStyle = 'rgba(3, 20, 12, 0.55)';
    ctx.fill();
    ctx.strokeStyle = '#3dff9e';
    ctx.lineWidth = 8;
    ctx.shadowColor = '#3dff9e';
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.shadowBlur = 0;
    roundRectPath(ctx, 28, 28, 200, 200, 20);
    ctx.strokeStyle = 'rgba(61, 255, 158, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 255, 238, 0.95)';
    ctx.lineWidth = 6;
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [12, 12, 1, 1],
      [244, 12, -1, 1],
      [12, 244, 1, -1],
      [244, 244, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + sy * 34);
      ctx.lineTo(x, y);
      ctx.lineTo(x + sx * 34, y);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 加速带箭头贴图：一格箭头，靠 texture.offset 向下滚动。箭头指向画布下方，铺到路面上后指向前方 */
function makePadArrowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = '#3dff9e';
    ctx.lineWidth = 16;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'round';
    ctx.shadowColor = '#3dff9e';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(20, 30);
    ctx.lineTo(64, 74);
    ctx.lineTo(108, 30);
    ctx.stroke();
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(224, 255, 240, 0.9)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  return texture;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
