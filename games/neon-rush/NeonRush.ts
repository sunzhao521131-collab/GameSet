import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';

/** 一局的赛程（米） */
const RACE_DISTANCE = 3000;
/** 赛道半宽，玩家可以左右活动的范围 */
const ROAD_HALF = 7.2;
const PLAYER_LIMIT = 5.6;
/** 五条车道中心 */
const LANES = [-4.4, -2.2, 0, 2.2, 4.4];
/** 巡航 / 满油门 / 氮气速度，单位米每秒 */
const CRUISE_SPEED = 36;
const MAX_SPEED = 61;
const BOOST_FACTOR = 1.22;
const NITRO_FACTOR = 1.4;
/** 撞击后的速度 */
const HIT_SPEED = 20;
/** 路面分段：12 段 × 40 米，循环使用 */
const SEGMENT_LENGTH = 40;
const SEGMENT_COUNT = 12;
const TRACK_LENGTH = SEGMENT_LENGTH * SEGMENT_COUNT;
/** 障碍在玩家前方多远生成 */
const SPAWN_AHEAD = 175;
/** 越过玩家多少米后回收：必须在镜头（z≈9.6）之前，否则会怼到镜头上 */
const PASS_BEHIND = 2.2;
/** 五辆 AI 加玩家自己 */
const OPPONENTS = 5;
const RACERS = OPPONENTS + 1;
/** 玩家起跑倒计时（秒）；最后 0.6 秒显示 GO 并允许起步 */
const COUNTDOWN = 3.6;
const GO_WINDOW = 0.6;
/** 三段赛程的雾色：街区、高架、Boss 区 */
const STAGE_FOG = [0x070b18, 0x0b0a22, 0x1a0714];
/** 检查点与终点 */
const GATE_DISTANCES = [600, 1200, 1800, 2400, RACE_DISTANCE];
/** 玩家可以选的三色车漆 */
const PAINTS = [0xff2d78, 0x22d3ee, 0xffd447];
const PAINT_KEY = 'neon-rush:paint';
/** AI 的配色 */
const AI_COLORS = [0x22d3ee, 0xffd447, 0x8a5cff, 0x3dff9e, 0xff8a3d];

interface Opponent {
  readonly model: THREE.Group;
  x: number;
  z: number;
  speed: number;
  baseSpeed: number;
  targetX: number;
  changeTimer: number;
  isBoss: boolean;
  passed: boolean;
  bumpCooldown: number;
}

interface Hammer {
  readonly group: THREE.Group;
  readonly pivot: THREE.Object3D;
  active: boolean;
  hit: boolean;
  phase: number;
  /** 0 在左边缘，π 在右边缘：横杆始终朝路中间扫 */
  baseAngle: number;
}

interface Spike {
  readonly group: THREE.Group;
  active: boolean;
  hit: boolean;
}

interface Turbine {
  readonly group: THREE.Group;
  readonly blades: THREE.Object3D;
  active: boolean;
  hit: boolean;
}

interface Pad {
  readonly group: THREE.Group;
  active: boolean;
  used: boolean;
}

interface Pickup {
  readonly group: THREE.Group;
  readonly nitroMesh: THREE.Object3D;
  readonly shieldMesh: THREE.Object3D;
  kind: 'nitro' | 'shield';
  active: boolean;
}

interface Gate {
  readonly group: THREE.Group;
  readonly distance: number;
  passed: boolean;
}

/** 霓虹狂飙：赛博朋克都市竞速。左右闪避铁锤、尖刺和涡轮，踩加速带、放氮气，超越对手并在终点前击败 Boss */
export class NeonRush implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
  readonly outro = 1.4;

  private readonly ctx: GameContext;
  private readonly sfx = new Sfx();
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
  private readonly playerGlow = new THREE.PointLight(PAINTS[0], 9, 10, 2);
  private readonly sun = new THREE.DirectionalLight(0xa8c8ff, 1.7);
  private readonly disposables: { dispose(): void }[] = [];
  private readonly segments: THREE.Group[] = [];
  private readonly opponents: Opponent[] = [];
  private readonly hammers: Hammer[] = [];
  private readonly spikes: Spike[] = [];
  private readonly turbines: Turbine[] = [];
  private readonly pads: Pad[] = [];
  private readonly pickups: Pickup[] = [];
  private readonly gates: Gate[] = [];
  private readonly cameraGoal = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private playerPaintMaterials: THREE.MeshStandardMaterial[] = [];
  private playerModel: THREE.Group | null = null;
  private carTemplate: THREE.Object3D | null = null;
  private truckTemplate: THREE.Object3D | null = null;
  private gateTemplate: THREE.Object3D | null = null;
  private bossTruck: THREE.Group | null = null;
  private finishTrophy: THREE.Group | null = null;
  private readonly unsubscribeResize: () => void;
  private readonly paintKeyHandler: (event: KeyboardEvent) => void;

  private paintIndex = readPaintIndex();
  private x = 0;
  private speed = 0;
  private distance = 0;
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
  private nextSpawn = 150;
  private nextPad = 260;
  private nextPickup = 340;
  private pickupToggle = 0;

  private boss: Opponent | null = null;
  private bossSpawned = false;
  private bossDefeated = false;
  private bossDropTimer = 0;
  private ended = false;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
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
    this.scene.fog = new THREE.Fog(STAGE_FOG[0], 34, 210);
    this.scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x1a0b2e, 1.15), this.sun, this.sun.target);
    this.sun.position.set(-28, 46, 26);
    this.sun.target.position.set(0, 0, -40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -34;
    this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 40;
    this.sun.shadow.camera.bottom = -40;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 160;
    this.sun.shadow.bias = -0.0006;

    this.playerGlow.position.set(0, 0.5, 0);
    this.playerGroup.add(this.playerGlow);
    this.scene.add(this.playerGroup);

    this.buildTrack();
    this.buildObstaclePools();
    this.buildPickupPools();
    this.buildTrophy();

    this.camera.position.set(0, 5, 10);
    this.camera.lookAt(0, 1.4, -20);

    this.unsubscribeResize = ctx.on('resize', () => {
      this.camera.fov = this.camera.aspect < 1 ? 74 : 62;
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

  /** 加载 Forma 生成的模型；外壳会先把面板停在"加载中" */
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
    this.playerPaintMaterials = this.prepareInstance(player, PAINTS[this.paintIndex]);
    this.playerModel = player;
    this.playerGroup.add(player);

    for (let i = 0; i < OPPONENTS; i++) {
      const model = car.scene.clone(true);
      this.prepareInstance(model, AI_COLORS[i % AI_COLORS.length]);
      this.scene.add(model);
      this.opponents.push({
        model,
        x: 0,
        z: 0,
        speed: 42,
        baseSpeed: 42,
        targetX: 0,
        changeTimer: 0,
        isBoss: false,
        passed: false,
        bumpCooldown: 0,
      });
    }

    if (this.truckTemplate) {
      this.bossTruck = new THREE.Group();
      this.bossTruck.add(this.truckTemplate.clone(true));
      this.prepareInstance(this.bossTruck, 0x8a5cff);
      this.bossTruck.visible = false;
      this.scene.add(this.bossTruck);
    }

    this.buildGates();
    this.resetRace();
    this.updateGates();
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
    const steering = this.readSteering();
    const throttle = started && !this.ended && (input.down('KeyW') || input.down('ArrowUp') || input.pointer.down);

    if (input.pointer.down) {
      const targetX = THREE.MathUtils.clamp(input.pointer.x, -1, 1) * PLAYER_LIMIT;
      this.x += (targetX - this.x) * Math.min(1, dt * 6.5);
      this.x = THREE.MathUtils.clamp(this.x, -PLAYER_LIMIT, PLAYER_LIMIT);
    } else {
      this.x = THREE.MathUtils.clamp(this.x + steering * 13 * dt, -PLAYER_LIMIT, PLAYER_LIMIT);
    }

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
      this.distance = Math.min(RACE_DISTANCE, this.distance + this.speed * dt);
    }

    const ratio = THREE.MathUtils.clamp(
      (this.speed - CRUISE_SPEED) / (MAX_SPEED * NITRO_FACTOR - CRUISE_SPEED),
      0,
      1,
    );
    this.playerGroup.position.set(this.x, 0.04 + Math.sin(time * 18) * 0.008 * ratio, 0);
    if (this.playerModel) {
      this.playerModel.rotation.z = -steering * 0.06;
      this.playerModel.rotation.x = -0.025 * ratio;
    }

    this.updateOpponents(dt, time);
    this.updateObstacles(dt, time);
    this.updatePads(dt);
    this.updatePickups(dt);
    this.updateGates();

    if (started && !this.ended) {
      this.resolveHazards(dt);
      this.resolvePickups(dt);
      this.spawn();
    }

    this.updateBoss(dt);
    this.updateRank();
    this.updateCamera(dt, ratio);
    this.updateEnvironment(dt);
    this.sfx.setEnginePitch(ratio * 0.8 + (this.nitroTimer > 0 ? 0.2 : 0));

    this.score = Math.floor(this.distance / 10) + this.bonus;
    this.ctx.setScore(this.score);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.updateHud();
    }

    if (!this.ended && this.distance >= RACE_DISTANCE) this.finish();
  }

  dispose(): void {
    this.sfx.dispose();
    this.unsubscribeResize();
    window.removeEventListener('keydown', this.paintKeyHandler);
    for (const item of this.disposables) item.dispose();
    for (const root of [this.carTemplate, this.truckTemplate, this.gateTemplate]) {
      if (root) disposeTree(root);
    }
    this.nitroButton.remove();
    this.countdownEl.remove();
    this.bannerEl.remove();
  }

  // —— 每局重置 ————————————————————————————————————————————————

  private resetRace(): void {
    this.x = 0;
    this.speed = 0;
    this.distance = 0;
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
    this.nextSpawn = 150;
    this.nextPad = 260;
    this.nextPickup = 340;
    this.pickupToggle = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.bossDropTimer = 0;
    this.ended = false;
    this.bossTruck && (this.bossTruck.visible = false);

    this.playerGroup.position.set(0, 0.04, 0);
    if (this.playerModel) this.playerModel.rotation.set(0, 0, 0);

    for (let i = 0; i < this.opponents.length; i++) {
      const opponent = this.opponents[i];
      opponent.z = -15 - i * 8;
      opponent.x = LANES[i % LANES.length];
      opponent.targetX = opponent.x;
      opponent.baseSpeed = 54 + i * 1.0;
      opponent.speed = 0;
      opponent.changeTimer = 1 + Math.random() * 2;
      opponent.isBoss = false;
      opponent.passed = false;
      opponent.bumpCooldown = 0;
      opponent.model.visible = true;
      opponent.model.position.set(opponent.x, 0.04, opponent.z);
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
    for (const gate of this.gates) gate.passed = false;

    this.fogColor.setHex(STAGE_FOG[0]);
    this.updateGates();
    this.updateHud();
  }

  // —— 输入与镜头 ————————————————————————————————————————————

  private readSteering(): number {
    const { input } = this.ctx;
    const left = input.down('KeyA') || input.down('ArrowLeft') ? -1 : 0;
    const right = input.down('KeyD') || input.down('ArrowRight') ? 1 : 0;
    return left + right;
  }

  private updateCamera(dt: number, ratio: number): void {
    const shake = this.shake > 0 ? this.shake * 0.35 : 0;
    const jitterX = (Math.random() - 0.5) * shake;
    const jitterY = (Math.random() - 0.5) * shake;
    this.cameraGoal.set(this.x * 0.58 + jitterX, 4.6 + ratio * 1.3 + jitterY, 9.6 + ratio * 1.5);
    this.camera.position.lerp(this.cameraGoal, 1 - Math.exp(-dt * 6));
    this.lookAt.set(this.x * 0.72 + jitterX * 0.5, 1.4 + jitterY * 0.4, -24);
    this.camera.lookAt(this.lookAt);
    const fov = (this.camera.aspect < 1 ? 74 : 62) + ratio * 7;
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  private tintPlayer(): void {
    for (const material of this.playerPaintMaterials) {
      material.color.setHex(PAINTS[this.paintIndex]);
      material.emissive.setHex(PAINTS[this.paintIndex]);
    }
    this.playerGlow.color.setHex(PAINTS[this.paintIndex]);
  }

  // —— 对手与 Boss ——————————————————————————————————————————

  private updateOpponents(dt: number, time: number): void {
    const stage = Math.min(2, Math.floor(this.distance / 1000));
    const racing = this.countdown <= GO_WINDOW && !this.ended;
    for (const opponent of this.opponents) {
      opponent.bumpCooldown = Math.max(0, opponent.bumpCooldown - dt);
      if (racing) {
        opponent.changeTimer -= dt;
        if (opponent.changeTimer <= 0) {
          opponent.changeTimer = 1.6 + Math.random() * 2.4;
          opponent.targetX = this.pickAiLane(opponent);
        }
        opponent.x += (opponent.targetX - opponent.x) * Math.min(1, dt * 1.8);

        const rubber = opponent.z < -100 ? -3 : opponent.z > 25 ? 8 : 0;
        const target = opponent.baseSpeed + stage * 0.5 + rubber;
        opponent.speed += (target - opponent.speed) * Math.min(1, dt * 0.9);
        opponent.z += (this.speed - opponent.speed) * dt;
      }

      const lean = (opponent.targetX - opponent.x) * -0.03;
      if (opponent.isBoss && this.bossTruck) {
        this.bossTruck.position.set(opponent.x, 0.02, opponent.z);
        this.bossTruck.rotation.z = lean;
        this.bossTruck.rotation.x = Math.sin(time * 2 + opponent.baseSpeed) * 0.01;
      } else {
        opponent.model.position.set(opponent.x, 0.04, opponent.z);
        opponent.model.rotation.z = lean;
      }

      if (!opponent.isBoss && !this.ended && this.bumpCooldown <= 0) {
        if (Math.abs(opponent.z) < 2.4 && Math.abs(opponent.x - this.x) < 1.65) {
          this.speed = Math.max(HIT_SPEED, this.speed * 0.82);
          this.x = THREE.MathUtils.clamp(
            this.x + Math.sign(this.x - opponent.x || 1) * 0.5,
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
          other !== opponent && Math.abs(other.z - opponent.z) < 6 && Math.abs(other.x - lane) < 2.2,
      );
      if (!blocked) return lane;
      best = lane;
    }
    return best;
  }

  private updateBoss(dt: number): void {
    if (!this.bossSpawned && this.distance >= 2000) {
      this.bossSpawned = true;
      let leader: Opponent | null = null;
      for (const opponent of this.opponents) {
        if (!leader || opponent.z < leader.z) leader = opponent;
      }
      if (leader && this.bossTruck) {
        this.boss = leader;
        leader.isBoss = true;
        leader.model.visible = false;
        // Boss 固定在玩家前方 40 米出现，保证看得到、也追得上
        leader.z = -40;
        leader.baseSpeed = 60;
        leader.speed = 60;
        this.bossTruck.visible = true;
        this.bossTruck.position.set(leader.x, 0.02, leader.z);
        this.bossDropTimer = 4;
        this.showBanner('Boss 出现：在终点前超越它！', 2.6);
        this.sfx.play('overtake', 0.8);
      }
    }

    if (!this.boss || this.bossDefeated || this.ended) return;

    this.bossDropTimer -= dt;
    if (this.bossDropTimer <= 0) {
      this.bossDropTimer = 5.5;
      this.spawnHammerAt(this.boss.x, this.boss.z + 4);
    }

    if (this.boss.z > 0.4) {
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
      hammer.group.position.z += this.speed * dt;
      hammer.pivot.rotation.y = hammer.baseAngle + Math.sin(time * 1.35 + hammer.phase) * 0.85;
      if (hammer.group.position.z > PASS_BEHIND) this.deactivateHammer(hammer);
    }
    for (const spike of this.spikes) {
      if (!spike.active) continue;
      spike.group.position.z += this.speed * dt;
      if (spike.group.position.z > PASS_BEHIND) this.deactivateSpike(spike);
    }
    for (const turbine of this.turbines) {
      if (!turbine.active) continue;
      turbine.group.position.z += this.speed * dt;
      turbine.blades.rotation.z += dt * (5 + this.distance / 800);
      if (turbine.group.position.z > PASS_BEHIND) this.deactivateTurbine(turbine);
    }
  }

  private updatePads(dt: number): void {
    for (const pad of this.pads) {
      if (!pad.active) continue;
      pad.group.position.z += this.speed * dt;
      if (pad.group.position.z > PASS_BEHIND) {
        pad.active = false;
        pad.group.visible = false;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      pickup.group.position.z += this.speed * dt;
      pickup.group.rotation.y += dt * 2.2;
      if (pickup.group.position.z > PASS_BEHIND) {
        pickup.active = false;
        pickup.group.visible = false;
      }
    }
  }

  private resolveHazards(dt: number): void {
    const playerX = this.x;
    const dz = Math.abs(this.speed) * dt;
    for (const hammer of this.hammers) {
      if (!hammer.active || hammer.hit) continue;
      const z = hammer.group.position.z;
      if (z < -8 || z - dz > 8) continue;
      const baseX = hammer.group.position.x;
      const angle = hammer.pivot.rotation.y;
      const tipX = baseX + Math.cos(angle) * 6.4;
      const tipZ = z - Math.sin(angle) * 6.4;
      if (pointSegmentDistance(playerX, 0, baseX, z, tipX, tipZ) < 1.0) {
        hammer.hit = true;
        this.takeHit();
      }
    }
    for (const spike of this.spikes) {
      if (!spike.active || spike.hit) continue;
      const spikeZ = spike.group.position.z;
      if (Math.abs(spike.group.position.x - playerX) < 1.25 && spikeZ >= -1.2 && spikeZ - dz <= 1.2) {
        spike.hit = true;
        this.takeHit();
      }
    }
    for (const turbine of this.turbines) {
      if (!turbine.active || turbine.hit) continue;
      const dx = turbine.group.position.x - playerX;
      const turbineZ = turbine.group.position.z;
      // 一帧可能移动好几米，扫掠检查避免高速穿过
      if (Math.abs(dx) < 1.6 && turbineZ >= -1.6 && turbineZ - dz <= 1.6) {
        turbine.hit = true;
        this.takeHit();
      }
    }
  }

  private resolvePickups(dt: number): void {
    const playerX = this.x;
    const dz = Math.abs(this.speed) * dt;
    for (const pad of this.pads) {
      if (!pad.active || pad.used) continue;
      const padZ = pad.group.position.z;
      if (Math.abs(pad.group.position.x - playerX) < 1.35 && padZ >= -1.9 && padZ - dz <= 1.9) {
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
      const pickupZ = pickup.group.position.z;
      if (Math.abs(pickup.group.position.x - playerX) < 1.5 && pickupZ >= -2.1 && pickupZ - dz <= 2.1) {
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
    if (this.distance >= this.nextSpawn) {
      const stage = Math.min(2, Math.floor(this.distance / 1000));
      const gap = THREE.MathUtils.clamp(112 - stage * 18 - this.speed * 0.5, 62, 130);
      this.nextSpawn = this.distance + gap;
      this.spawnWave(stage);
    }
    if (this.distance >= this.nextPad) {
      this.nextPad = this.distance + 250 + Math.random() * 140;
      this.spawnPad();
    }
    if (this.distance >= this.nextPickup) {
      this.nextPickup = this.distance + 290 + Math.random() * 160;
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
    for (let i = 0; i < count; i++) {
      const lane = lanes[i];
      const x = LANES[lane];
      const roll = Math.random();
      if (roll < 0.36) {
        const side = lane < 2 ? -1 : 1;
        this.spawnHammerAt(side * (ROAD_HALF - 0.8), -SPAWN_AHEAD);
      } else if (roll < 0.68) {
        this.spawnSpike(x, -SPAWN_AHEAD - Math.random() * 12);
      } else {
        this.spawnTurbine(x, -SPAWN_AHEAD - Math.random() * 12);
      }
    }
  }

  private spawnHammerAt(x: number, z: number): void {
    const hammer = this.hammers.find((item) => !item.active);
    if (!hammer) return;
    hammer.active = true;
    hammer.hit = false;
    hammer.phase = Math.random() * Math.PI * 2;
    hammer.baseAngle = x < 0 ? 0 : Math.PI;
    hammer.group.visible = true;
    hammer.group.position.set(x, 0, z);
    hammer.pivot.rotation.y = hammer.baseAngle;
  }

  private spawnSpike(x: number, z: number): void {
    const spike = this.spikes.find((item) => !item.active);
    if (!spike) return;
    spike.active = true;
    spike.hit = false;
    spike.group.visible = true;
    spike.group.position.set(x, 0, z);
  }

  private spawnTurbine(x: number, z: number): void {
    const turbine = this.turbines.find((item) => !item.active);
    if (!turbine) return;
    turbine.active = true;
    turbine.hit = false;
    turbine.group.visible = true;
    turbine.group.position.set(x, 0, z);
  }

  private spawnPad(): void {
    const pad = this.pads.find((item) => !item.active);
    if (!pad) return;
    pad.active = true;
    pad.used = false;
    pad.group.visible = true;
    pad.group.position.set(LANES[Math.floor(Math.random() * LANES.length)], 0, -SPAWN_AHEAD - 20);
  }

  private spawnPickup(kind: 'nitro' | 'shield'): void {
    const pickup = this.pickups.find((item) => !item.active);
    if (!pickup) return;
    pickup.active = true;
    pickup.kind = kind;
    pickup.group.visible = true;
    pickup.group.position.set(LANES[Math.floor(Math.random() * LANES.length)], 0, -SPAWN_AHEAD - 30);
    pickup.nitroMesh.visible = kind === 'nitro';
    pickup.shieldMesh.visible = kind === 'shield';
  }

  private deactivateHammer(hammer: Hammer): void {
    hammer.active = false;
    hammer.group.visible = false;
  }

  private deactivateSpike(spike: Spike): void {
    spike.active = false;
    spike.group.visible = false;
  }

  private deactivateTurbine(turbine: Turbine): void {
    turbine.active = false;
    turbine.group.visible = false;
  }

  // —— 名次、终点与 HUD ————————————————————————————————————

  private updateRank(): void {
    let ahead = 0;
    let passedSomeone = false;
    for (const opponent of this.opponents) {
      const progress = this.distance - opponent.z;
      if (progress > this.distance + 0.6) ahead += 1;
      if (opponent.z > 0.6 && !opponent.passed && !this.ended) {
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
    this.score = Math.floor(this.distance / 10) + this.bonus;
    this.ctx.setScore(this.score);
    this.showBanner(place === 1 ? `冠军！+${placeBonus}` : `第 ${place} 名 · +${placeBonus}`, 3);
    this.ctx.end();
  }

  private updateHud(): void {
    this.rankStat.set(`${this.rank}/${RACERS}`);
    this.speedStat.set(`${Math.round(this.speed * 3.6)} km/h`);
    this.scoreStat.set(String(this.score));
    this.progressFill.style.width = `${Math.min(100, (this.distance / RACE_DISTANCE) * 100).toFixed(1)}%`;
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

  // —— 场景搭建 ————————————————————————————————————————————

  private buildTrack(): void {
    const roadTexture = makeRoadTexture();
    const roadMaterial = new THREE.MeshStandardMaterial({
      map: roadTexture,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.18,
    });
    const roadGeometry = new THREE.PlaneGeometry(ROAD_HALF * 2, SEGMENT_LENGTH);
    const groundGeometry = new THREE.BoxGeometry(64, 0.3, SEGMENT_LENGTH);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x05070f, roughness: 0.95 });
    const buildingMaterials = [
      makeBuildingMaterial(0x22d3ee),
      makeBuildingMaterial(0xff2d78),
      makeBuildingMaterial(0xffd447),
      makeBuildingMaterial(0x8a5cff),
    ];
    const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.disposables.push(
      roadTexture,
      roadMaterial,
      roadGeometry,
      groundGeometry,
      groundMaterial,
      buildingGeometry,
      ...buildingMaterials,
    );
    for (const material of buildingMaterials) {
      if (material.map) this.disposables.push(material.map);
    }

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const segment = new THREE.Group();
      segment.position.z = -i * SEGMENT_LENGTH;

      const road = new THREE.Mesh(roadGeometry, roadMaterial);
      road.rotation.x = -Math.PI / 2;
      road.position.y = 0.01;
      road.receiveShadow = true;
      segment.add(road);

      const ground = new THREE.Mesh(groundGeometry, groundMaterial);
      ground.position.y = -0.16;
      ground.receiveShadow = true;
      segment.add(ground);

      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const width = 4 + Math.random() * 4.5;
          const height = 9 + Math.random() * 21;
          const depth = 5 + Math.random() * 6;
          const building = new THREE.Mesh(buildingGeometry, buildingMaterials[(i + k) % buildingMaterials.length]);
          building.scale.set(width, height, depth);
          building.position.set(
            side * (ROAD_HALF + 3.4 + Math.random() * 7),
            height / 2 - 0.1,
            -SEGMENT_LENGTH / 2 + Math.random() * SEGMENT_LENGTH,
          );
          segment.add(building);

          if (k === 0) {
            const sign = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, height * 0.45, 0.9),
              new THREE.MeshStandardMaterial({
                color: 0x0b0b16,
                emissive: side < 0 ? 0x22d3ee : 0xff2d78,
                emissiveIntensity: 1.6,
                roughness: 0.4,
              }),
            );
            sign.position.set(side * (ROAD_HALF + 2.4), height * 0.45, building.position.z + 0.8);
            this.disposables.push(sign.geometry, sign.material);
            segment.add(sign);
          }
        }
      }

      this.segments.push(segment);
      this.scene.add(segment);
    }
  }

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
      this.hammers.push({ group, pivot, active: false, hit: false, phase: 0, baseAngle: 0 });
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
      this.spikes.push({ group, active: false, hit: false });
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
      this.turbines.push({ group, blades, active: false, hit: false });
    }
  }

  private buildPickupPools(): void {
    const arrowTexture = makeArrowTexture();
    const padMaterial = new THREE.MeshBasicMaterial({
      map: arrowTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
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
      this.pads.push({ group, active: false, used: false });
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
      const nitro = new THREE.Group();
      const tank = new THREE.Mesh(tankGeometry, nitroMaterial);
      const ring = new THREE.Mesh(ringGeometry, nitroMaterial);
      ring.rotation.x = Math.PI / 2;
      nitro.add(tank, ring);
      nitro.position.y = 1.15;

      const shield = new THREE.Group();
      const shieldRing = new THREE.Mesh(shieldGeometry, shieldMaterial);
      shield.add(shieldRing);
      shield.position.y = 1.15;

      group.add(nitro, shield);
      group.visible = false;
      this.scene.add(group);
      this.pickups.push({ group, nitroMesh: nitro, shieldMesh: shield, kind: 'nitro', active: false });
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
      group.position.set(0, 0, -GATE_DISTANCES[i]);
      if (isFinish && this.finishTrophy) group.add(this.finishTrophy);
      this.scene.add(group);
      this.gates.push({ group, distance: GATE_DISTANCES[i], passed: false });
    }
  }

  private updateGates(): void {
    for (const gate of this.gates) {
      const z = -(gate.distance - this.distance);
      gate.group.position.z = z;
      gate.group.visible = z > -340 && z < 24 && !gate.passed;
      if (z > 24) gate.passed = true;
    }
  }

  private updateEnvironment(dt: number): void {
    const stage = Math.min(2, Math.floor(this.distance / 1000));
    const target = new THREE.Color(STAGE_FOG[stage]);
    const blend = 1 - Math.exp(-dt * 1.2);
    this.fogColor.lerp(target, blend);
    const fog = this.scene.fog;
    if (fog instanceof THREE.Fog) fog.color.lerp(target, blend);

    for (const segment of this.segments) {
      segment.position.z += this.speed * dt;
      if (segment.position.z > SEGMENT_LENGTH) segment.position.z -= TRACK_LENGTH;
    }
  }

  // —— 模型准备 ————————————————————————————————————————————

  private prepareInstance(root: THREE.Object3D, paint: number): THREE.MeshStandardMaterial[] {
    const paintMaterials: THREE.MeshStandardMaterial[] = [];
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
            emissiveIntensity: material.name === 'neon3' ? 1.5 : 2.2,
            roughness: 0.36,
            metalness: 0,
          });
          this.disposables.push(neon);
          return neon;
        }
        const clone = material.clone();
        if (clone instanceof THREE.MeshStandardMaterial && material.name.startsWith('paint')) {
          clone.color.setHex(paint);
          clone.emissive.setHex(paint);
          clone.emissiveIntensity = 0.16;
          paintMaterials.push(clone);
        } else if (clone instanceof THREE.MeshStandardMaterial && material.name === 'cargo') {
          // Boss 卡车的货厢在夜里几乎全黑，补一点自发光让轮廓看得出来
          clone.color.setHex(0x241c48);
          clone.emissive.setHex(0x1a0f33);
          clone.emissiveIntensity = 0.55;
        }
        this.disposables.push(clone);
        return clone;
      });
      object.material = Array.isArray(original) ? next : next[0];
    });
    return paintMaterials;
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
            emissiveIntensity: material.name === 'sign' ? 1.1 : 2.2,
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

/** 点 (px, pz) 到线段 (ax, az)-(bx, bz) 的距离，铁锤的横杆碰撞用 */
function pointSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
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

/** 路面贴图：一段 40 米，深色沥青 + 青色边线 + 虚线车道线 */
function makeRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#080b14';
    ctx.fillRect(0, 0, 256, 1024);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.random() * 0.025})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 1024, 2, 10 + Math.random() * 16);
    }
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillRect(6, 0, 4, 1024);
    ctx.fillRect(246, 0, 4, 1024);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#6f7dff';
    for (const x of [70, 108, 148, 186]) {
      for (let y = 0; y < 1024; y += 140) ctx.fillRect(x, y, 3, 70);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** 楼房贴图：暗色楼体上亮着的赛博朋克窗户 */
function makeBuildingMaterial(accent: number): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#04050b';
    ctx.fillRect(0, 0, 64, 128);
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 6; col++) {
        if (Math.random() < 0.42) continue;
        const color = Math.random() < 0.35 ? accent : Math.random() < 0.6 ? 0x22d3ee : 0x8a5cff;
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.globalAlpha = 0.35 + Math.random() * 0.6;
        ctx.fillRect(3 + col * 10, 3 + row * 8, 6, 5);
      }
    }
    ctx.globalAlpha = 1;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: texture,
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.95,
    roughness: 0.85,
    metalness: 0.1,
  });
}

/** 绿色箭头加速带贴图 */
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
      const y = 18 + i * 46;
      ctx.beginPath();
      ctx.moveTo(16, y + 30);
      ctx.lineTo(64, y);
      ctx.lineTo(112, y + 30);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
