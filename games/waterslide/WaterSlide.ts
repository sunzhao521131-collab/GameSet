import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';
import { TRACK_HALF_WIDTH, WATER_SURFACE, Track } from './Track';

const RACERS = 4;
const BASE_SPEED = 25.5;
const JUMP_SPEED = 34;
const AIR_TIME = 0.9;
/** 冲出滑道后的腾空时间：留足左右调整、尝试落回滑道的时间 */
const EDGE_AIR_TIME = 2.2;
/** 冲出滑道后的前冲速度，略低于主动跳跃 */
const EDGE_AIR_SPEED = 30;
/** 滑道内 / 滑道外分界（lane 单位） */
const EDGE_LANE = 1.06;
/** 落回滑道的判定宽度，比飞出阈值略宽一点，手感更宽容 */
const LANDING_LANE = 1.16;
/** 腾空时允许离开滑道中心的最大横向距离 */
const AIR_LANE_LIMIT = 2.6;
const FALL_TIME = 1.1;
const FALL_SPEED = 12;
/** 浮圈中心离滑道基准线的高度：正好让浮圈下半截浸在水里 */
const RIDE_HEIGHT = 0.12;
/** 横向 -1 到 1 对应的实际半宽，给浮圈留出贴墙的空间 */
const RIDE_LANE_SCALE = TRACK_HALF_WIDTH - 0.85;
const MODEL_FILES = ['racer_cow', 'racer_pig', 'racer_rabbit', 'racer_dog'] as const;

interface Racer {
  readonly model: THREE.Group;
  readonly wake: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  readonly isPlayer: boolean;
  readonly phase: number;
  /** 0 到 1 的赛道进度 */
  u: number;
  /** 横向位置，-1 到 1 在滑道内 */
  lane: number;
  laneVelocity: number;
  laneTarget: number;
  speed: number;
  /** 剩余腾空时间 */
  air: number;
  /** 本次腾空的持续时间，用来计算高度弧线 */
  airMax: number;
  /** 是否是从滑道边缘飞出去的腾空 */
  offEdge: boolean;
  /** 剩余落水时间 */
  falling: number;
  bumpCooldown: number;
  aiTimer: number;
  finished: boolean;
  /** 冲线的名次，1 最早 */
  finishPlace: number;
  rank: number;
}

/** 水滑道竞速：四位动物选手从高处一路滑下，转向、跳跃抄近路、撞开对手，争第一 */
export class WaterSlide implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  readonly outro = 1.2;

  private readonly ctx: GameContext;
  private readonly track = new Track();
  private readonly sfx = new Sfx();
  private readonly racers: Racer[] = [];
  private readonly rankBadge = document.createElement('div');
  private readonly rankValue = document.createElement('span');
  private readonly koValue = document.createElement('span');
  private readonly callout = document.createElement('div');
  private readonly touchHint = document.createElement('div');
  private readonly airHint = document.createElement('div');
  private readonly timeStat: Stat = createStat('用时');
  private readonly speedStat: Stat = createStat('速度');
  private readonly progressFill: HTMLElement;
  /** 触屏转向用相对拖动，避免按住屏幕边缘就满舵 */
  private readonly coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  private readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
  private readonly disposables: { dispose(): void }[] = [];

  private palmTemplate: THREE.Object3D | null = null;
  private archTemplate: THREE.Object3D | null = null;
  private sky: THREE.Mesh | null = null;
  private sunGlow: THREE.Sprite | null = null;
  private readonly sunGlowOffset = new THREE.Vector3(-170, 62, -300);

  private splashPoints: THREE.Points | null = null;
  private splashPositions: Float32Array | null = null;
  private splashVelocities: Float32Array | null = null;
  private splashLife: Float32Array | null = null;
  private splashCursor = 0;

  private elapsed = 0;
  private pointerWasDown = false;
  private touchAnchorX = 0;
  private lastRank = 1;
  private overtakeCooldown = 0;
  private calloutCooldown = 0;
  private knockouts = 0;
  private slideTimer = 1.5;
  private finalScore = 0;
  private finishCount = 0;
  private ended = false;

  private readonly lookAt = new THREE.Vector3();
  private readonly cameraGoal = new THREE.Vector3();
  private readonly racerPosition = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly wakeBasis = new THREE.Matrix4();
  private readonly sunOffset = new THREE.Vector3(-26, 46, 18);

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    ctx.renderer.toneMappingExposure = 1.0;
    this.rankBadge.className = 'ws-rank';
    this.rankValue.className = 'ws-rank-value';
    this.rankValue.textContent = '1ST';
    this.koValue.className = 'ws-rank-ko';
    this.koValue.textContent = 'KO ×0';
    this.rankBadge.append(this.rankValue, this.koValue);
    this.callout.className = 'ws-callout';
    this.callout.setAttribute('aria-hidden', 'true');
    this.airHint.className = 'ws-air-hint';
    this.airHint.setAttribute('aria-hidden', 'true');
    ctx.hud.append(this.rankBadge, this.timeStat.root, this.speedStat.root, this.callout, this.airHint);

    this.progressFill = document.createElement('div');
    this.progressFill.className = 'ws-progress-fill';
    const progress = document.createElement('div');
    progress.className = 'ws-progress';
    progress.append(this.progressFill);
    ctx.hud.append(progress);

    // 触屏上给一个常驻的局内操作提示，避免玩家忘了怎么转向
    if (this.coarsePointer) {
      this.touchHint.className = 'ws-touch-hint';
      this.touchHint.setAttribute('aria-hidden', 'true');
      const steer = document.createElement('span');
      steer.className = 'ws-touch-hint-steer';
      const left = document.createElement('span');
      left.className = 'ws-touch-hint-arrow';
      left.textContent = '←';
      const right = document.createElement('span');
      right.className = 'ws-touch-hint-arrow';
      right.textContent = '→';
      steer.append(left, ' 按住屏幕左右拖动转向 ', right);
      const jump = document.createElement('span');
      jump.className = 'ws-touch-hint-jump';
      jump.textContent = '点上方跳跃 ▲ · 飞出后反向拖动救回';
      this.touchHint.append(steer, jump);
      ctx.hud.append(this.touchHint);
    }

    this.scene.background = new THREE.Color(0x9fe8ff);
    this.scene.fog = new THREE.Fog(0xbdefff, 120, 430);
    this.scene.add(
      new THREE.HemisphereLight(0xe6f8ff, 0x3d7f9c, 1.2),
      this.sun,
      this.sun.target,
      this.track.group,
    );
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -32;
    this.sun.shadow.camera.right = 32;
    this.sun.shadow.camera.top = 32;
    this.sun.shadow.camera.bottom = -32;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 130;
    this.sun.shadow.bias = -0.0005;

    this.buildSky();
    this.buildSunGlow();
    this.buildClouds();
    this.buildSplash();
    ctx.on('resize', () => {
      this.camera.fov = this.camera.aspect < 1 ? 78 : 62;
      this.camera.updateProjectionMatrix();
    });
  }

  /** 加载 Forma 生成的模型；外壳会先把面板停在"加载中" */
  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const modelUrls = MODEL_FILES.map((name) => new URL(`./models/out/${name}.glb`, import.meta.url).href);
    const [cow, pig, rabbit, dog, palm, arch] = await Promise.all([
      ...modelUrls.map((url) => loader.loadAsync(url)),
      loader.loadAsync(new URL('./models/out/palm.glb', import.meta.url).href),
      loader.loadAsync(new URL('./models/out/finish_arch.glb', import.meta.url).href),
    ]);

    const wakeGeometry = new THREE.PlaneGeometry(2.7, 2.7);
    const wakeTexture = makeWakeTexture();
    const wakeMaterial = new THREE.MeshBasicMaterial({
      map: wakeTexture,
      color: 0xe8fbff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shadowGeometry = new THREE.CircleGeometry(1, 24);
    const shadowTexture = makeShadowTexture();
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(wakeGeometry, wakeTexture, wakeMaterial, shadowGeometry, shadowTexture, shadowMaterial);

    const models = [cow.scene, pig.scene, rabbit.scene, dog.scene];
    for (let i = 0; i < RACERS; i++) {
      const model = models[i];
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
      });
      model.scale.setScalar(i === 0 ? 1.16 : 1.06);
      if (i === 0) addPlayerMarker(model);
      const wake = new THREE.Mesh(wakeGeometry, wakeMaterial);
      wake.renderOrder = 1;
      this.scene.add(wake);
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.renderOrder = 2;
      this.scene.add(shadow);
      this.racers.push({
        model,
        wake,
        shadow,
        isPlayer: i === 0,
        phase: i * 1.7,
        u: 0,
        lane: 0,
        laneVelocity: 0,
        laneTarget: 0,
        speed: BASE_SPEED,
        air: 0,
        airMax: 0,
        offEdge: false,
        falling: 0,
        bumpCooldown: 0,
        aiTimer: 1 + i * 0.4,
        finished: false,
        finishPlace: 0,
        rank: i + 1,
      });
      this.scene.add(model);
    }

    this.palmTemplate = palm.scene;
    this.archTemplate = arch.scene;
    this.buildIslands();
    this.buildTrackDecor();
    this.buildFinishArch();
    this.resetRacers();
    this.snapCamera();
  }

  onStart(): void {
    this.lastRank = 1;
    this.resetRacers();
    this.clearSplash();
    this.elapsed = 0;
    this.ended = false;
    this.finalScore = 0;
    this.finishCount = 0;
    this.overtakeCooldown = 0;
    this.calloutCooldown = 0;
    this.knockouts = 0;
    this.slideTimer = 1.5;
    this.pointerWasDown = false;
    this.touchAnchorX = 0;
    this.snapCamera();
    this.sfx.startAmbient();
    this.sfx.play('launch', 0.7);
    this.showCallout('出发！', 'gold', true);
    this.touchHint.classList.add('is-visible');
    this.airHint.classList.remove('is-visible');
  }

  onPause(): void {
    this.touchHint.classList.remove('is-visible');
    this.airHint.classList.remove('is-visible');
    this.sfx.pauseAmbient();
    if (this.coarsePointer) {
      // 共享外壳的暂停面板会写「按 P / Esc 暂停」；触屏上等面板渲染完再隐藏这句
      queueMicrotask(() => {
        const hint = document.querySelector<HTMLElement>('.gs-modal p');
        if (hint) hint.hidden = true;
      });
    }
  }

  onResume(): void {
    this.sfx.startAmbient();
    this.touchHint.classList.add('is-visible');
  }

  onEnd(): void {
    this.touchHint.classList.remove('is-visible');
    this.airHint.classList.remove('is-visible');
    this.sfx.stopAmbient();
    this.sfx.play('finish', 0.9);
  }

  update(dt: number, time: number): void {
    this.elapsed = time;
    this.overtakeCooldown = Math.max(0, this.overtakeCooldown - dt);
    this.calloutCooldown = Math.max(0, this.calloutCooldown - dt);
    this.slideTimer -= dt;
    const player = this.racers[0];
    if (this.slideTimer <= 0 && player.air <= 0 && player.falling <= 0 && !this.ended) {
      this.slideTimer = 2.4;
      this.sfx.play('slide', 0.28);
    }

    const pointer = this.ctx.input.pointer;
    const pointerPressed = pointer.down && !this.pointerWasDown;
    // 触屏从按下的位置开始计算拖动量；鼠标仍然可以按住屏幕左右侧直接转向
    if (pointerPressed) this.touchAnchorX = pointer.x;
    const steer = this.readSteering();
    if (pointerPressed && pointer.y < -0.25) this.jump(player);
    this.pointerWasDown = pointer.down;
    if (this.ctx.input.pressed('Space') || this.ctx.input.pressed('ArrowUp')) this.jump(player);

    for (const racer of this.racers) {
      if (racer.finished) continue;
      if (!racer.isPlayer) this.updateAI(racer, dt);
      this.advance(racer, dt, racer.isPlayer ? steer : racer.laneTarget - racer.lane);
      this.placeRacer(racer);
    }

    if (!this.ended) this.resolveBumps();
    this.updateRanks();
    this.track.animate(dt);
    this.updateSplash(dt);
    this.spawnSpray(dt);
    this.updateSun(player);
    this.updateCamera(dt);
    this.updateHud();
  }

  dispose(): void {
    this.sfx.dispose();
    this.track.dispose();
    for (const item of this.disposables) item.dispose();
    for (const racer of this.racers) disposeTree(racer.model);
    for (const root of [this.palmTemplate, this.archTemplate]) {
      if (root) disposeTree(root);
    }
  }

  /** 重置选手到起跑线，每局开始和重开都会调用 */
  private resetRacers(): void {
    const startLanes = [0, -0.55, 0.4, 0.85];
    for (let i = 0; i < this.racers.length; i++) {
      const racer = this.racers[i];
      racer.u = 0.004;
      racer.lane = startLanes[i];
      racer.laneVelocity = 0;
      racer.laneTarget = racer.lane;
      racer.speed = BASE_SPEED;
      racer.air = 0;
      racer.airMax = 0;
      racer.offEdge = false;
      racer.falling = 0;
      racer.bumpCooldown = 0;
      racer.aiTimer = 1 + i * 0.4;
      racer.finished = false;
      racer.finishPlace = 0;
      racer.rank = i + 1;
      this.placeRacer(racer);
    }
    this.updateRanks();
    this.updateHud();
  }

  private readSteering(): number {
    const { input } = this.ctx;
    // lane 的正方向是滑道左侧（frame.side），输入的正方向是屏幕右侧，所以整体取反
    if (input.pointer.down) {
      if (this.coarsePointer) {
        return THREE.MathUtils.clamp((this.touchAnchorX - input.pointer.x) * 2.6, -1, 1);
      }
      return THREE.MathUtils.clamp(-input.pointer.x * 1.5, -1, 1);
    }
    return -input.axisX();
  }

  /** AI 简单但不太笨：会换道、偶尔跳跃，速度有小幅起伏 */
  private updateAI(racer: Racer, dt: number): void {
    racer.aiTimer -= dt;
    if (racer.aiTimer <= 0) {
      racer.aiTimer = 1.3 + Math.random() * 1.7;
      racer.laneTarget = THREE.MathUtils.clamp((Math.random() * 2 - 1) * 0.62, -0.62, 0.62);
      if (Math.random() < 0.24) this.jump(racer);
    }
  }

  private jump(racer: Racer): void {
    if (racer.air > 0 || racer.falling > 0 || racer.finished) return;
    racer.air = AIR_TIME;
    racer.airMax = AIR_TIME;
    racer.offEdge = false;
    racer.speed = Math.max(racer.speed, JUMP_SPEED);
    this.burst(racer, 16);
    if (racer.isPlayer) this.sfx.play('jump', 0.75);
  }

  /** 从滑道边缘冲出去：进入较长的腾空，玩家可以在空中转向尝试落回滑道 */
  private takeOff(racer: Racer): void {
    if (racer.air > 0 || racer.falling > 0 || racer.finished) return;
    racer.air = EDGE_AIR_TIME;
    racer.airMax = EDGE_AIR_TIME;
    racer.offEdge = true;
    racer.speed = Math.max(racer.speed, EDGE_AIR_SPEED);
    racer.laneVelocity *= 0.3;
    this.burst(racer, 18);
    if (racer.isPlayer) {
      this.sfx.play('jump', 0.75);
      this.showCallout('飞出滑道！', 'pink', true);
    }
  }

  /** 推进一位选手：前进、横移、起跳 / 落水 */
  private advance(racer: Racer, dt: number, steer: number): void {
    racer.bumpCooldown = Math.max(0, racer.bumpCooldown - dt);
    // 腾空时给更强一点的横向控制，方便从滑道外拉回来
    const steerAccel = racer.offEdge ? 4.0 : 2.6;
    racer.laneVelocity +=
      (THREE.MathUtils.clamp(steer, -1, 1) * steerAccel - racer.laneVelocity) * Math.min(1, dt * 8);

    if (racer.falling > 0) {
      // 落水后速度掉下来，同时慢慢漂回滑道中间，过一会儿复位
      racer.falling -= dt;
      racer.speed += (BASE_SPEED * 0.55 - racer.speed) * Math.min(1, dt * 1.6);
      racer.laneVelocity *= 0.82;
      racer.lane *= Math.pow(0.22, dt);
      if (racer.falling <= 0) {
        racer.lane = THREE.MathUtils.clamp(racer.lane, -0.82, 0.82);
        racer.speed = BASE_SPEED * 0.8;
        if (racer.isPlayer) this.sfx.play('splash', 0.5);
      }
    } else if (racer.air > 0) {
      // 腾空：主动跳跃或从边缘飞出去，都允许在空中继续转向
      racer.air -= dt;
      const airSpeed = racer.offEdge ? EDGE_AIR_SPEED : JUMP_SPEED;
      racer.speed += (airSpeed - racer.speed) * Math.min(1, dt * 6);
      racer.lane += racer.laneVelocity * dt * (racer.offEdge ? 1.1 : 1.35);
      racer.lane = THREE.MathUtils.clamp(racer.lane, -AIR_LANE_LIMIT, AIR_LANE_LIMIT);
      if (racer.air <= 0) {
        if (Math.abs(racer.lane) <= LANDING_LANE) {
          racer.lane = THREE.MathUtils.clamp(racer.lane, -1.12, 1.12);
          if (racer.offEdge) {
            racer.speed = Math.min(racer.speed, BASE_SPEED * 0.92);
            if (racer.isPlayer) this.showCallout('回到滑道！', 'blue', true);
          }
          if (racer.isPlayer) this.sfx.play('splash', 0.5);
          this.burst(racer, racer.offEdge ? 16 : 10);
        } else {
          this.fall(racer);
        }
        racer.offEdge = false;
        racer.airMax = 0;
      }
    } else {
      const target = racer.isPlayer
        ? BASE_SPEED + Math.sin(this.elapsed * 0.8 + racer.phase) * 0.8
        : BASE_SPEED + Math.sin(this.elapsed * 0.7 + racer.phase) * 1.6 + (racer.phase - 2.5) * 0.5;
      racer.speed += (target - racer.speed) * Math.min(1, dt * 2.4);
      // 急转弯会稍微减速
      racer.speed -= Math.abs(racer.laneVelocity) * dt * 0.35;
      racer.lane = THREE.MathUtils.clamp(racer.lane + racer.laneVelocity * dt, -1.16, 1.16);
      if (Math.abs(racer.lane) >= 1.16) {
        racer.lane = Math.sign(racer.lane) * 1.16;
        racer.laneVelocity = 0;
      }
      // 贴着墙沿继续往外滑就会飞出去；腾空后还有机会转向落回滑道
      if (Math.abs(racer.lane) > EDGE_LANE) this.takeOff(racer);
    }

    racer.u += (racer.speed * dt) / this.track.length;
    if (racer.u >= 1) {
      racer.u = 1;
      racer.finished = true;
      racer.finishPlace = ++this.finishCount;
      if (racer.isPlayer && !this.ended) {
        this.ended = true;
        this.burst(racer, 26);
        this.showCallout(
          racer.finishPlace === 1 ? '冠军！' : `第 ${racer.finishPlace} 名`,
          racer.finishPlace === 1 ? 'gold' : 'blue',
          true,
        );
        this.finalScore = Math.max(
          Math.floor(this.progressScore(racer)),
          (RACERS - racer.finishPlace) * 1200 +
            Math.max(0, 3000 - Math.floor(this.elapsed * 25)) +
            this.knockouts * 250,
        );
        this.ctx.setScore(this.finalScore);
        this.ctx.end();
      }
    } else if (racer.isPlayer) {
      this.ctx.setScore(Math.floor(this.progressScore(racer)));
    }
  }

  private fall(racer: Racer, fromBump = false): void {
    if (racer.falling > 0) return;
    racer.falling = FALL_TIME;
    racer.air = 0;
    racer.airMax = 0;
    racer.offEdge = false;
    racer.speed = FALL_SPEED;
    racer.lane = THREE.MathUtils.clamp(racer.lane, -1.14, 1.14);
    this.burst(racer, 22);
    if (racer.isPlayer) {
      this.sfx.play('splash', 0.9);
      if (!fromBump) this.showCallout('落水！', 'pink');
    }
  }

  /** 撞到一起时，横向速度更大的一方把对方挤开 */
  private resolveBumps(): void {
    const uWindow = 2.8 / this.track.length;
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (a.finished || b.finished || a.falling > 0 || b.falling > 0) continue;
        if (Math.abs(a.u - b.u) > uWindow || Math.abs(a.lane - b.lane) > 0.4) continue;
        if (a.bumpCooldown > 0 || b.bumpCooldown > 0) continue;

        const aPush = Math.abs(a.laneVelocity) + (a.air > 0 ? 2 : 0) + (a.isPlayer ? 0.6 : 0);
        const bPush = Math.abs(b.laneVelocity) + (b.air > 0 ? 2 : 0) + (b.isPlayer ? 0.6 : 0);
        const winner = aPush >= bPush ? a : b;
        const loser = winner === a ? b : a;
        const direction = Math.sign(loser.lane - winner.lane) || (Math.random() < 0.5 ? -1 : 1);

        winner.bumpCooldown = 0.45;
        loser.bumpCooldown = 0.8;
        loser.laneVelocity += direction * 2.9;
        loser.speed *= 0.86;
        this.burst(winner, 6);
        this.burst(loser, 10);
        const knockedOut = Math.abs(loser.lane) > 1.0;
        if (knockedOut) this.fall(loser, true);
        if (winner.isPlayer) {
          if (knockedOut) {
            this.knockouts++;
            this.pulseKo();
            this.showCallout(`撞飞 ×${this.knockouts}`, 'gold');
          } else {
            this.showCallout('碰撞！', 'blue');
          }
        } else if (loser.isPlayer) {
          this.showCallout(knockedOut ? '被撞飞！' : '被撞开！', 'pink');
        }
        if (winner.isPlayer || loser.isPlayer) this.sfx.play('bump', 0.8);
      }
    }
  }

  private updateRanks(): void {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishPlace - b.finishPlace;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.u - a.u;
    });
    for (let i = 0; i < sorted.length; i++) sorted[i].rank = i + 1;
    const playerRank = this.racers[0].rank;
    if (playerRank < this.lastRank && this.overtakeCooldown <= 0 && !this.ended) {
      this.sfx.play('overtake', 0.5);
      this.showCallout('超车！', 'gold');
      this.overtakeCooldown = 1.2;
    }
    this.lastRank = playerRank;
  }

  /** 画面中央的大字反馈，像原版里的 SLIDE / BATTLE 提示 */
  private showCallout(text: string, tone: 'gold' | 'pink' | 'blue', force = false): void {
    if (!force && this.calloutCooldown > 0) return;
    this.calloutCooldown = 0.8;
    this.callout.textContent = text;
    this.callout.dataset.tone = tone;
    this.callout.classList.remove('is-show');
    // 强制回流，让连续两次相同的提示也能重新播放动画
    void this.callout.offsetWidth;
    this.callout.classList.add('is-show');
  }

  private progressScore(racer: Racer): number {
    return racer.u * 1000 + (RACERS - racer.rank) * 120;
  }

  /** 把选手模型摆到滑道上，并让它沿滑道方向倾斜 */
  private placeRacer(racer: Racer): void {
    const frame = this.track.frameAt(Math.max(0, racer.u));
    let height = RIDE_HEIGHT;
    if (racer.air > 0) {
      const p = 1 - racer.air / Math.max(0.001, racer.airMax);
      height += Math.sin(THREE.MathUtils.clamp(p, 0, 1) * Math.PI) * (racer.offEdge ? 3.6 : 3.1);
    } else if (racer.falling > 0) {
      const p = 1 - racer.falling / FALL_TIME;
      height -= Math.sin(p * Math.PI) * 3.4;
    } else {
      height += Math.sin(this.elapsed * 5.5 + racer.phase) * 0.035;
    }

    this.racerPosition
      .copy(frame.point)
      .addScaledVector(frame.side, THREE.MathUtils.clamp(racer.lane, -AIR_LANE_LIMIT, AIR_LANE_LIMIT) * RIDE_LANE_SCALE)
      .addScaledVector(frame.up, height);
    racer.model.position.copy(this.racerPosition);

    // Forma 导出的模型是 Y 朝上、+Z 朝前；滑道的三个方向正好组成一组右手基
    this.basis.makeBasis(frame.side, frame.up, frame.tangent);
    racer.model.quaternion.setFromRotationMatrix(this.basis);
    // 转向时稍微侧倾，跳跃时抬头，落水时低头
    racer.model.rotateZ(-racer.laneVelocity * 0.06);
    racer.model.rotateX(racer.air > 0 ? (racer.offEdge ? -0.25 : -0.12) : racer.falling > 0 ? 0.35 : 0);

    racer.wake.position
      .copy(this.racerPosition)
      .addScaledVector(frame.up, -0.04)
      .addScaledVector(frame.tangent, -0.4);
    this.wakeBasis.makeBasis(frame.side, frame.tangent, frame.up);
    racer.wake.quaternion.setFromRotationMatrix(this.wakeBasis);
    // 追尾镜头里，落在玩家身后太远的对手会贴在镜头前，直接藏起来
    const player = this.racers[0];
    const behind = !racer.isPlayer && racer.u < player.u - 0.004;
    const falling = racer.falling > 0;
    const flyingOffEdge = racer.offEdge && racer.air > 0;
    racer.model.visible = !behind && !falling;
    racer.wake.visible = !behind && !falling && !flyingOffEdge && !racer.finished;
    racer.wake.scale.setScalar(racer.air > 0 ? 0.55 : 1.18);

    racer.shadow.position
      .copy(frame.point)
      .addScaledVector(frame.side, THREE.MathUtils.clamp(racer.lane, -1.14, 1.14) * RIDE_LANE_SCALE)
      .addScaledVector(frame.up, WATER_SURFACE + 0.01);
    racer.shadow.quaternion.setFromRotationMatrix(this.wakeBasis);
    racer.shadow.visible = !behind && !falling && !racer.finished;
    const shadowScale = racer.air > 0 ? 1.05 : 1.45;
    racer.shadow.scale.setScalar(shadowScale);
  }

  /** 追尾镜头：始终在玩家身后几米，跳跃时抬高一点 */
  private updateCamera(dt: number): void {
    const player = this.racers[0];
    const frame = this.track.frameAt(player.u);
    const airBoost = player.air > 0 ? 1.4 : 0;
    const portrait = this.camera.aspect < 1;
    const distance = portrait ? 8.6 : 9.8;
    const height = portrait ? 4.4 : 4.9;
    this.cameraGoal
      .copy(frame.point)
      .addScaledVector(frame.side, player.lane * RIDE_LANE_SCALE)
      .addScaledVector(frame.tangent, -distance)
      .addScaledVector(frame.up, height + airBoost);
    this.camera.position.lerp(this.cameraGoal, 1 - Math.exp(-dt * 6.5));

    this.lookAt
      .copy(frame.point)
      .addScaledVector(frame.side, player.lane * RIDE_LANE_SCALE * 0.4)
      .addScaledVector(frame.tangent, 7.5)
      .addScaledVector(frame.up, (portrait ? 1.4 : 1.8) + airBoost * 0.4);
    this.camera.lookAt(this.lookAt);
    if (this.sky) this.sky.position.copy(this.camera.position);
    if (this.sunGlow) this.sunGlow.position.copy(this.camera.position).add(this.sunGlowOffset);
  }

  private snapCamera(): void {
    const player = this.racers[0];
    const frame = this.track.frameAt(player.u);
    const portrait = this.camera.aspect < 1;
    this.camera.position
      .copy(frame.point)
      .addScaledVector(frame.side, player.lane * RIDE_LANE_SCALE)
      .addScaledVector(frame.tangent, portrait ? -8.6 : -9.8)
      .addScaledVector(frame.up, portrait ? 4.4 : 4.9);
    this.lookAt
      .copy(frame.point)
      .addScaledVector(frame.side, player.lane * RIDE_LANE_SCALE * 0.4)
      .addScaledVector(frame.tangent, 7.5)
      .addScaledVector(frame.up, portrait ? 1.4 : 1.8);
    this.camera.lookAt(this.lookAt);
    if (this.sky) this.sky.position.copy(this.camera.position);
    if (this.sunGlow) this.sunGlow.position.copy(this.camera.position).add(this.sunGlowOffset);
  }

  private updateHud(): void {
    const player = this.racers[0];
    this.rankValue.textContent = ordinal(player.rank);
    this.koValue.textContent = `KO ×${this.knockouts}`;
    this.timeStat.set(`${this.elapsed.toFixed(1)}s`);
    this.speedStat.set(`${player.speed.toFixed(1)} m/s`);
    this.progressFill.style.width = `${Math.max(0, Math.min(100, player.u * 100)).toFixed(1)}%`;

    // 飞出滑道时直接告诉玩家往哪边拉回来
    const flying = player.offEdge && player.air > 0;
    this.airHint.classList.toggle('is-visible', flying);
    if (flying) {
      const arrow = player.lane > 0 ? '→' : '←';
      const action = this.coarsePointer ? '拖动' : '转向';
      this.airHint.textContent = `${arrow} 向滑道方向${action}，落回滑道`;
    }
  }

  /** 撞飞计数跳一下，给玩家一个即时的正反馈 */
  private pulseKo(): void {
    this.koValue.classList.remove('is-pop');
    void this.koValue.offsetWidth;
    this.koValue.classList.add('is-pop');
  }

  private updateSun(player: Racer): void {
    const focus = player.model.position;
    this.sun.position.copy(focus).add(this.sunOffset);
    this.sun.target.position.copy(focus);
  }

  /** 渐变天空球，跟着相机走，永远不会穿帮 */
  private buildSky(): void {
    const texture = makeSkyTexture();
    const geometry = new THREE.SphereGeometry(420, 32, 18);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(geometry, material);
    sky.renderOrder = -1;
    this.sky = sky;
    this.scene.add(sky);
    this.disposables.push(texture, geometry, material);
  }

  /** 天空里的太阳光晕，让画面有一个暖色的光源 */
  private buildSunGlow(): void {
    const texture = makeSunTexture();
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.62,
    });
    const glow = new THREE.Sprite(material);
    glow.scale.setScalar(130);
    this.sunGlow = glow;
    this.scene.add(glow);
    this.disposables.push(texture, material);
  }

  /** 大朵大朵的云，部分在滑道下方，像漂浮在云海之上 */
  private buildClouds(): void {
    const geometry = new THREE.SphereGeometry(1, 10, 7);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      emissive: 0xcaf3ff,
      emissiveIntensity: 0.12,
    });
    this.disposables.push(geometry, material);

    for (let i = 0; i < 60; i++) {
      const t = (i + 0.3) / 60;
      const frame = this.track.frameAt(t);
      const cloud = new THREE.Group();
      const puffs = 3;
      for (let j = 0; j < puffs; j++) {
        const puff = new THREE.Mesh(geometry, material);
        const scale = 3 + ((i * 7 + j * 13) % 7);
        puff.position.set(j * 3.6 - puffs * 1.6, Math.sin(j * 1.7) * 0.9, Math.cos(j * 2.1) * 1.4);
        puff.scale.set(scale, scale * 0.48, scale * 0.7);
        cloud.add(puff);
      }
      const side = i % 2 === 0 ? 1 : -1;
      const high = i % 5 === 0;
      const offset = high ? 55 + ((i * 17) % 55) : 24 + ((i * 17) % 48);
      cloud.position
        .copy(frame.point)
        .addScaledVector(frame.side, side * offset)
        .addScaledVector(frame.up, high ? 12 + (i % 3) * 9 : -12 - ((i * 11) % 30))
        .addScaledVector(frame.tangent, -24 + ((i * 13) % 48));
      this.scene.add(cloud);
    }
  }

  /** 天空浮岛：沙地、岩石底座、椰子树、遮阳伞和沙滩球 */
  private buildIslands(): void {
    if (!this.palmTemplate) return;
    const sand = new THREE.MeshStandardMaterial({ color: 0xf4d79b, roughness: 0.95, metalness: 0 });
    const rock = new THREE.MeshStandardMaterial({ color: 0xb97c4d, roughness: 1, metalness: 0 });
    const grass = new THREE.MeshStandardMaterial({ color: 0x63c76f, roughness: 0.9, metalness: 0 });
    const pool = new THREE.MeshStandardMaterial({
      color: 0x45d6f5,
      roughness: 0.16,
      metalness: 0.1,
      emissive: 0x1a8fc4,
      emissiveIntensity: 0.25,
    });
    const umbrellaColors = [0xff5d73, 0x2d6cdf, 0xffd23f, 0x22c55e].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0 }),
    );
    const ballColors = [0xff5d73, 0xffd23f, 0x22c55e, 0xa855f7].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0 }),
    );
    const boulderGeometry = new THREE.DodecahedronGeometry(1, 0);
    const bushGeometry = new THREE.SphereGeometry(1, 9, 7);
    const ballGeometry = new THREE.SphereGeometry(0.7, 12, 8);
    const poleGeometry = new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8);
    const canopyGeometry = new THREE.ConeGeometry(2.4, 0.9, 10);
    const buoyGeometry = new THREE.TorusGeometry(0.9, 0.18, 8, 16);
    const buoyMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
    this.disposables.push(
      sand,
      rock,
      grass,
      pool,
      ...umbrellaColors,
      ...ballColors,
      boulderGeometry,
      bushGeometry,
      ballGeometry,
      poleGeometry,
      canopyGeometry,
      buoyGeometry,
      buoyMaterial,
    );

    for (let i = 0; i < 14; i++) {
      const t = 0.05 + i * 0.065;
      const frame = this.track.frameAt(t);
      const radius = 11 + ((i * 7) % 8);
      const island = new THREE.Group();
      const side = i % 2 === 0 ? 1 : -1;
      const offset = radius + 7 + (i % 3) * 4;
      island.position
        .copy(frame.point)
        .addScaledVector(frame.side, side * offset)
        .addScaledVector(frame.up, -8 - (i % 4) * 5)
        .addScaledVector(frame.tangent, -14 + (i % 4) * 9);

      const topGeometry = new THREE.CylinderGeometry(radius, radius * 0.94, 1.5, 14);
      const top = new THREE.Mesh(topGeometry, sand);
      top.position.y = -0.75;
      island.add(top);
      this.disposables.push(topGeometry);

      const domeGeometry = new THREE.SphereGeometry(radius * 0.99, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const dome = new THREE.Mesh(domeGeometry, sand);
      dome.scale.y = 0.13;
      island.add(dome);
      this.disposables.push(domeGeometry);

      const rockHeight = 10 + (i % 4) * 4;
      const rockGeometry = new THREE.CylinderGeometry(radius * 0.93, radius * 0.2, rockHeight, 10, 2);
      const base = new THREE.Mesh(rockGeometry, rock);
      base.position.y = -0.75 - rockHeight / 2;
      island.add(base);
      this.disposables.push(rockGeometry);

      for (let j = 0; j < 2; j++) {
        const boulder = new THREE.Mesh(boulderGeometry, rock);
        const angle = (j / 2) * Math.PI * 2 + i;
        boulder.position.set(Math.cos(angle) * radius * 0.62, -1.6 - (j % 2) * 2.2, Math.sin(angle) * radius * 0.62);
        boulder.scale.set(2 + (j % 2), 2.6 + (j % 3), 2.1);
        boulder.rotation.set(i + j, i * 0.7, j);
        island.add(boulder);
      }

      for (let j = 0; j < 3; j++) {
        const bush = new THREE.Mesh(bushGeometry, grass);
        const angle = (j / 3) * Math.PI * 2 + i * 0.8;
        bush.position.set(Math.cos(angle) * radius * 0.62, 0.25, Math.sin(angle) * radius * 0.62);
        bush.scale.set(1.8 + (j % 2), 1.1, 1.6 + (j % 3));
        island.add(bush);
      }

      if (i % 2 === 0) {
        const poolGeometry = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, 0.14, 16);
        const water = new THREE.Mesh(poolGeometry, pool);
        water.position.set(radius * 0.28, 0.08, -radius * 0.18);
        island.add(water);
        this.disposables.push(poolGeometry);
      }

      const palms = 2 + (i % 2);
      for (let j = 0; j < palms; j++) {
        const palm = this.palmTemplate.clone(true);
        const scale = 0.75 + ((i + j) % 4) * 0.13;
        const angle = (j / palms) * Math.PI * 2 + i * 1.3;
        palm.position.set(
          Math.cos(angle) * radius * 0.55,
          1.7 * scale,
          Math.sin(angle) * radius * 0.55,
        );
        palm.rotation.y = (i * 2.3 + j * 1.7) % (Math.PI * 2);
        palm.scale.setScalar(scale);
        palm.traverse((object) => {
          if (object instanceof THREE.Mesh) object.castShadow = true;
        });
        island.add(palm);
      }

      const umbrellaCount = 1;
      for (let j = 0; j < umbrellaCount; j++) {
        const angle = (j / umbrellaCount) * Math.PI * 2 + i * 2.1;
        const x = Math.cos(angle) * radius * 0.3;
        const z = Math.sin(angle) * radius * 0.3;
        const pole = new THREE.Mesh(poleGeometry, buoyMaterial);
        pole.position.set(x, 1.6, z);
        island.add(pole);
        const canopy = new THREE.Mesh(canopyGeometry, umbrellaColors[(i + j) % umbrellaColors.length]);
        canopy.position.set(x, 3.25, z);
        canopy.rotation.y = i + j;
        island.add(canopy);
      }

      for (let j = 0; j < 1; j++) {
        const ball = new THREE.Mesh(ballGeometry, ballColors[(i + j) % ballColors.length]);
        const angle = (j / 1) * Math.PI * 2 + i * 1.7;
        ball.position.set(Math.cos(angle) * radius * 0.42, 0.7, Math.sin(angle) * radius * 0.42);
        island.add(ball);
      }

      const buoy = new THREE.Mesh(buoyGeometry, buoyMaterial);
      buoy.position.set(-radius * 0.2, 0.22, radius * 0.25);
      buoy.rotation.x = Math.PI / 2;
      buoy.rotation.z = i * 0.8;
      island.add(buoy);

      this.scene.add(island);
    }
  }

  /** 滑道边上的漂浮救生圈 */
  private buildTrackDecor(): void {
    const ringGeometry = new THREE.TorusGeometry(0.78, 0.2, 8, 16);
    this.disposables.push(ringGeometry);
    const ringMaterials = [0xff5d8f, 0xffd23f, 0x22c55e, 0xa855f7].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.05 }),
    );
    this.disposables.push(...ringMaterials);

    for (let i = 0; i < 26; i++) {
      const t = 0.06 + (i / 26) * 0.88;
      const frame = this.track.frameAt(t);
      const side = i % 2 === 0 ? 1 : -1;
      const ring = new THREE.Mesh(ringGeometry, ringMaterials[i % ringMaterials.length]);
      ring.position
        .copy(frame.point)
        .addScaledVector(frame.side, side * (TRACK_HALF_WIDTH + 4.6))
        .addScaledVector(frame.up, 2.3 + (i % 3) * 0.35);
      const basis = new THREE.Matrix4().makeBasis(frame.tangent, frame.up, frame.side);
      ring.quaternion.setFromRotationMatrix(basis);
      ring.rotateX(i * 0.4);
      this.scene.add(ring);
    }

  }

  private buildFinishArch(): void {
    if (!this.archTemplate) return;
    const arch = this.archTemplate.clone(true);
    const frame = this.track.endFrame;
    arch.position.copy(frame.point).addScaledVector(frame.up, WATER_SURFACE);
    this.basis.makeBasis(frame.side, frame.up, frame.tangent);
    arch.quaternion.setFromRotationMatrix(this.basis);
    arch.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = true;
    });
    this.scene.add(arch);

    const bannerTexture = makeBannerTexture('FINISH');
    const bannerGeometry = new THREE.PlaneGeometry(8.6, 1.5);
    const bannerMaterial = new THREE.MeshBasicMaterial({
      map: bannerTexture,
      side: THREE.DoubleSide,
      transparent: true,
    });
    const banner = new THREE.Mesh(bannerGeometry, bannerMaterial);
    banner.position.copy(frame.point).addScaledVector(frame.up, 4.0).addScaledVector(frame.tangent, -0.35);
    banner.quaternion.setFromRotationMatrix(this.basis);
    this.scene.add(banner);
    this.disposables.push(bannerTexture, bannerGeometry, bannerMaterial);
  }

  /** 水花粒子：每次跳跃、落水、碰撞都会炸开一小簇 */
  private buildSplash(): void {
    const count = 280;
    this.splashPositions = new Float32Array(count * 3);
    this.splashVelocities = new Float32Array(count * 3);
    this.splashLife = new Float32Array(count);
    for (let i = 0; i < count; i++) this.splashPositions[i * 3 + 1] = -999;

    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(this.splashPositions, 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attribute);
    const texture = makeParticleTexture();
    const material = new THREE.PointsMaterial({
      size: 0.42,
      map: texture,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      color: 0xffffff,
      alphaTest: 0.04,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.splashPoints = points;
    this.scene.add(points);
    this.disposables.push(geometry, material, texture);
  }

  private spawnSplash(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    count: number,
  ): void {
    if (!this.splashPositions || !this.splashVelocities || !this.splashLife) return;
    const total = this.splashLife.length;
    for (let n = 0; n < count; n++) {
      const index = this.splashCursor++ % total;
      const p = index * 3;
      this.splashPositions[p] = x + (Math.random() - 0.5) * 0.5;
      this.splashPositions[p + 1] = y + Math.random() * 0.25;
      this.splashPositions[p + 2] = z + (Math.random() - 0.5) * 0.5;
      this.splashVelocities[p] = vx + (Math.random() - 0.5) * 2.2;
      this.splashVelocities[p + 1] = vy + Math.random() * 1.6;
      this.splashVelocities[p + 2] = vz + (Math.random() - 0.5) * 2.2;
      this.splashLife[index] = 0.45 + Math.random() * 0.45;
    }
  }

  private burst(racer: Racer, count: number): void {
    const frame = this.track.frameAt(Math.max(0, racer.u));
    const position = racer.model.position;
    const lateral = (Math.random() - 0.5) * 2.5;
    this.spawnSplash(
      position.x,
      position.y,
      position.z,
      frame.side.x * lateral + frame.tangent.x * -1.4,
      2.2,
      frame.side.z * lateral + frame.tangent.z * -1.4,
      count,
    );
  }

  private spawnSpray(dt: number): void {
    for (const racer of this.racers) {
      if (racer.falling > 0 || racer.finished) continue;
      if (Math.random() > dt * 17) continue;
      const frame = this.track.frameAt(Math.max(0, racer.u));
      const position = racer.model.position;
      const lateral = (Math.random() - 0.5) * 3;
      const backward = 1.5 + Math.random() * 2.2;
      this.spawnSplash(
        position.x,
        position.y - 0.1,
        position.z,
        frame.side.x * lateral + frame.tangent.x * -backward,
        1.2 + Math.random() * 1.8,
        frame.side.z * lateral + frame.tangent.z * -backward,
        1,
      );
    }
  }

  private updateSplash(dt: number): void {
    if (!this.splashPositions || !this.splashVelocities || !this.splashLife || !this.splashPoints) return;
    const positions = this.splashPositions;
    const velocities = this.splashVelocities;
    const life = this.splashLife;
    for (let i = 0; i < life.length; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const p = i * 3;
      if (life[i] <= 0) {
        positions[p + 1] = -999;
        continue;
      }
      velocities[p + 1] -= 13 * dt;
      positions[p] += velocities[p] * dt;
      positions[p + 1] += velocities[p + 1] * dt;
      positions[p + 2] += velocities[p + 2] * dt;
    }
    const attribute = this.splashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.needsUpdate = true;
  }

  private clearSplash(): void {
    if (!this.splashPositions || !this.splashLife) return;
    for (let i = 0; i < this.splashLife.length; i++) {
      this.splashLife[i] = 0;
      this.splashPositions[i * 3 + 1] = -999;
    }
    if (this.splashPoints) {
      (this.splashPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

function ordinal(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return '4TH';
}

/** 渐变天空：上方深一点的蓝，靠近地平线变成浅青和奶油色 */
function makeSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#1e8fe0');
    gradient.addColorStop(0.42, '#5fc8ff');
    gradient.addColorStop(0.72, '#a8ecff');
    gradient.addColorStop(1, '#ffe9c8');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** 太阳光晕的贴图 */
function makeSunTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,235,0.95)');
    gradient.addColorStop(0.2, 'rgba(255,244,190,0.7)');
    gradient.addColorStop(0.55, 'rgba(255,224,140,0.22)');
    gradient.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 圆形的白色水花贴图 */
function makeParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.45, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 浮圈下面的软阴影，让角色贴在滑道上 */
function makeShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(4,45,72,0.55)');
    gradient.addColorStop(0.55, 'rgba(4,45,72,0.32)');
    gradient.addColorStop(1, 'rgba(4,45,72,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 浮圈后面的白色尾迹 */
function makeWakeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    gradient.addColorStop(0.76, 'rgba(255,255,255,0.72)');
    gradient.addColorStop(0.9, 'rgba(255,255,255,0.3)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(size / 2 + Math.cos(angle) * 20, size / 2 + Math.sin(angle) * 20);
      ctx.lineTo(size / 2 + Math.cos(angle) * 56, size / 2 + Math.sin(angle) * 56);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 起点 / 终点横幅：蓝底、金色描边字 */
function makeBannerTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 104);
    gradient.addColorStop(0, '#2d6cdf');
    gradient.addColorStop(1, '#173a8a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 104);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 96);
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#8a4b00';
    ctx.strokeText(text, 256, 54);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(text, 256, 54);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 玩家头顶的小金箭头，避免在人群里找不到自己 */
function addPlayerMarker(model: THREE.Object3D): void {
  const geometry = new THREE.ConeGeometry(0.17, 0.3, 8);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0xffa800,
    emissiveIntensity: 0.55,
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.position.set(0, 2.05, 0);
  marker.rotation.x = Math.PI;
  marker.castShadow = false;
  model.add(marker);
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) material.dispose();
  });
}
