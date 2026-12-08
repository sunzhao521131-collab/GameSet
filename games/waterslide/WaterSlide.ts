import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';
import { createTrackFrame, Track, type TrackFrame } from './Track';
import { SEA_LEVEL, Scenery } from './Scenery';
import { PATH_STEP, type ShortcutZone } from './Path';
import { RIDE_LIFT, RIM_HEIGHT, RIM_X, surfaceHeight, surfaceSlope } from './Profile';
import {
  AIR_GRAVITY,
  beginFlight,
  createAirState,
  createAirTarget,
  landingVelocity,
  predictLanding,
  rimLaunchVelocity,
  stepFlight,
  type AirState,
  type AirTarget,
  type FloorAt,
} from './Flight';

const RACERS = 4;
/** 贴着滑道时的巡航速度 */
const BASE_SPEED = 26;
/** 起跳后的冲刺速度 */
const JUMP_SPEED = 30;
/** 起跳加速持续的秒数 */
const BOOST_TIME = 2.2;
/** 贴地跳跃时的起跳速度（沿滑道法线，米/秒） */
const HOP_UP = 7.5;
/** 贴地横向：满舵推力、阻尼、碗壁把人往中心拉的力度 */
const LATERAL_THRUST = 22;
const LATERAL_DRAG = 2.4;
const WALL_GRAVITY = 13;
/** 拖动多少像素算死区、拖到多少像素满舵（手机上不用拖很远就能打满） */
const DRAG_DEADZONE = 8;
const DRAG_FULL = 46;
/** 落水后在水面扑腾多久再回到滑道 */
const SPLASH_TIME = 1.1;
/** 腾空超过这么久，保持 / 左满舵 / 右满舵 三种飞法都看不到落点，才认定落不回去了 */
const MAX_AIR_TIME = 4.6;
/** 落点比起飞点靠后这么多里程，就是落到了下一圈：抄近道 */
const SHORTCUT_GAIN = 150;
/** 抄近道一次的加分 */
const SHORTCUT_BONUS = 300;
/** 落地后这么长时间里横向阻尼加大：斜着落到下一圈，不会被横向速度又甩出去 */
const LANDING_GRIP = 0.8;
/** 镜头在贴地、空中两套机位之间过渡的秒数（起飞 / 落地） */
const CAM_BLEND_OUT = 0.7;
const CAM_BLEND_IN = 0.75;
/** 空中镜头比贴地多拉开多少视场角 */
const CAM_AIR_FOV = 5;
const MODEL_FILES = ['racer_cow', 'racer_pig', 'racer_rabbit', 'racer_dog'] as const;
const SKILLS = [0, 0.6, 0.4, 0.25] as const;

/** ride 贴着滑道；hop 是贴着滑道轨迹的小跳；fly 是真实抛物线飞行；splash 是落水后等着回到滑道 */
type RacerMode = 'ride' | 'hop' | 'fly' | 'splash';

/** 空中某种飞法的预测结果：0 落空，1 落回本圈，2 落到下一圈 */
type Landing = 0 | 1 | 2;

interface Racer {
  readonly model: THREE.Group;
  readonly wake: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  readonly isPlayer: boolean;
  readonly air: AirState;
  readonly target: AirTarget;
  /** AI 每个抄近道区去尝试的概率 */
  readonly skill: number;
  /** AI 空中起飞后过多久才开始修正方向：本事越小反应越慢 */
  readonly airDelay: number;
  /** AI 自己的巡航速度偏移 */
  readonly pace: number;
  readonly phase: number;
  mode: RacerMode;
  /** 里程（米） */
  s: number;
  /** 横向位置（米，正数在左侧） */
  x: number;
  vx: number;
  speed: number;
  /** 小跳时离地的高度和竖直速度 */
  hopY: number;
  hopVy: number;
  /** 跳跃加速剩余时间 */
  boost: number;
  /** 起飞点的里程：落水以后回到这里；落点比它靠后很多就算抄近道 */
  launchS: number;
  /** 这次飞行是被人撞出去的 */
  knocked: boolean;
  /** 落地后横向阻尼加大的倒计时 */
  grip: number;
  /** 落地后姿态从飞行姿态转回贴面姿态的进度，1 是完成 */
  settle: number;
  readonly settleFrom: THREE.Quaternion;
  /** 落水后在水面扑腾的时间 */
  splashTimer: number;
  /** 冲过终点后继续冲出滑道尽头的距离 */
  coast: number;
  coastSplash: boolean;
  bumpCooldown: number;
  /** 刚被撞开的倒计时：这段时间里冲出沿口算撞飞 */
  bumpedTimer: number;
  bumpedBy: Racer | null;
  knockCounted: boolean;
  aiTimer: number;
  laneTarget: number;
  /** AI 计划好的抄近道起飞点 */
  plan: { launchS: number; side: number } | null;
  /** AI 下一个要考虑的抄近道区序号 */
  planZone: number;
  /** 空中三种飞法的预测结果，每 0.15 s 更新一次 */
  airTimer: number;
  optionHold: Landing;
  optionLeft: Landing;
  optionRight: Landing;
  /** AI 空中当前打的舵 */
  airPick: number;
  finished: boolean;
  finishPlace: number;
  rank: number;
  shortcuts: number;
}

/** 一套镜头的平滑状态 */
interface CameraRig {
  /** 镜头朝向（水平） */
  forward: THREE.Vector3;
  up: THREE.Vector3;
  position: THREE.Vector3;
  look: THREE.Vector3;
}

function createCameraRig(): CameraRig {
  return {
    forward: new THREE.Vector3(0, 0, -1),
    up: new THREE.Vector3(0, 1, 0),
    position: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };
}

/**
 * 水滑道竞速：四位动物选手围着海岛盘旋而下，转向、跳跃、撞开对手，争第一。
 *
 * 滑道是「锥形盘旋」：一圈比一圈往外、往下，所以从沿口冲出去以后斜下方永远有下一圈。
 * 腾空是真实抛物线（Flight.ts），空中拉方向可以落到下一圈（抄近道）或落回本圈；落点和离线模拟完全一致。
 */
export class WaterSlide implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1800);
  readonly outro = 1.4;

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
  private readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
  private readonly sunOffset = new THREE.Vector3(-26, 46, 18);
  private readonly disposables: { dispose(): void }[] = [];
  /** 贴地 / 竖屏的基础视场角 */
  private baseFov = 62;

  private scenery: Scenery | null = null;
  private archTemplate: THREE.Object3D | null = null;
  private reticle: THREE.Mesh | null = null;
  private reticleBeam: THREE.Mesh | null = null;

  private splashPoints: THREE.Points | null = null;
  private splashPositions: Float32Array | null = null;
  private splashVelocities: Float32Array | null = null;
  private splashLife: Float32Array | null = null;
  private splashCursor = 0;

  private elapsed = 0;
  private pointerWasDown = false;
  private anchorX = 0;
  /** 这一下按在画布上的横向位置（CSS px），拖动转向的基准点 */
  private pointerDownX = 0;
  private readonly onPointerDown = (event: PointerEvent): void => {
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.pointerDownX = event.clientX - rect.left;
  };
  private lastRank = 1;
  private overtakeCooldown = 0;
  private calloutCooldown = 0;
  private knockouts = 0;
  private slideTimer = 1.5;
  private hintZone = 0;
  private finalScore = 0;
  private finishCount = 0;
  private ended = false;
  /** 玩家这次飞行按当前转向能不能落回滑道、是不是落到下一圈 */
  private predicted = false;
  private predictedNext = false;
  /** 左满舵 / 右满舵能不能落回：每 0.1 s 算一次，给空中提示用 */
  private airProbe = 0;

  // 镜头：贴地和空中各有一套机位，各自平滑；起飞 / 落地时在两套机位之间过渡，不再硬切
  private readonly rideCam = createCameraRig();
  private readonly flyCam = createCameraRig();
  /** 0 是贴地机位，1 是空中机位 */
  private camAir = 0;
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly goalForward = new THREE.Vector3(0, 0, -1);
  private readonly goalUp = new THREE.Vector3(0, 1, 0);
  private readonly goalPosition = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  /** 实际注视点：再低通一次。落地瞬间落点会往前/后跳一小段，直接跟会甩一下 */
  private readonly cameraLook = new THREE.Vector3();

  private readonly frame = createTrackFrame();
  private readonly aiFrame = createTrackFrame();
  private readonly reticleFrame = createTrackFrame();
  private readonly cameraFrame = createTrackFrame();
  private readonly predictScratch = createAirState();
  private readonly predictedTarget = createAirTarget();
  private readonly probeTarget = createAirTarget();
  private readonly landing = { forward: 0, lateral: 0 };
  private readonly launchVelocity = { vx: 0, vy: 0, vz: 0 };
  private readonly groundSide = new THREE.Vector3();
  private readonly groundNormal = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly wakeBasis = new THREE.Matrix4();
  private readonly groundRotation = new THREE.Quaternion();
  private readonly airRotation = new THREE.Quaternion();
  private readonly airEuler = new THREE.Euler();
  /** 腾空时脚下这一点的地面高度（海面或岛面） */
  private readonly floorAt: FloorAt = (x, z) =>
    this.scenery ? Math.max(SEA_LEVEL, this.scenery.groundAt(x, z)) : SEA_LEVEL;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    // 自己记按下点：Input 的 pointer.px 在快速甩动时可能已经离开按下位置了
    ctx.canvas.addEventListener('pointerdown', this.onPointerDown);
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
    if (window.matchMedia('(pointer: coarse)').matches) {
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
      jump.textContent = '点上方跳跃 · 冲出滑道后拖动转向，落回滑道 = 抄近道';
      this.touchHint.append(steer, jump);
      ctx.hud.append(this.touchHint);
    }

    this.scene.background = new THREE.Color(0x9fe8ff);
    this.scene.fog = new THREE.Fog(0xc9eeff, 240, 1150);
    this.scene.add(
      new THREE.HemisphereLight(0xe6f8ff, 0x3d7f9c, 1.2),
      this.sun,
      this.sun.target,
      this.track.group,
    );
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -34;
    this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 150;
    this.sun.shadow.bias = -0.0005;

    this.buildReticle();
    this.buildSplash();
    this.baseFov = this.camera.aspect < 1 ? 78 : 62;
    this.camera.fov = this.baseFov;
    ctx.on('resize', () => {
      this.baseFov = this.camera.aspect < 1 ? 78 : 62;
    });
  }

  /** 加载 Forma 生成的模型；外壳会先把面板停在"加载中" */
  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const modelUrls = MODEL_FILES.map((name) => new URL(`./models/out/${name}.glb`, import.meta.url).href);
    const [cow, pig, rabbit, dog, arch] = await Promise.all([
      ...modelUrls.map((url) => loader.loadAsync(url)),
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
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(wakeGeometry, wakeTexture, wakeMaterial, shadowGeometry, shadowTexture, shadowMaterial);

    const models = [cow.scene, pig.scene, rabbit.scene, dog.scene];
    const paces = [0, 0.5, -0.2, -0.8];
    for (let i = 0; i < RACERS; i++) {
      const model = models[i];
      mergeStaticModel(model);
      model.scale.setScalar(i === 0 ? 1.16 : 1.06);
      if (i === 0) addPlayerMarker(model);
      const wake = new THREE.Mesh(wakeGeometry, wakeMaterial);
      wake.renderOrder = 2;
      this.scene.add(wake);
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.renderOrder = 2;
      this.scene.add(shadow);
      this.racers.push({
        model,
        wake,
        shadow,
        isPlayer: i === 0,
        air: createAirState(),
        target: createAirTarget(),
        skill: SKILLS[i],
        // 起飞后 0.9–1.3 s 才开始修正方向，本事越小越慢
        airDelay: 0.7 + (1 - SKILLS[i]) * 0.8,
        pace: paces[i],
        phase: i * 1.7,
        mode: 'ride',
        s: 0,
        x: 0,
        vx: 0,
        speed: BASE_SPEED,
        hopY: 0,
        hopVy: 0,
        boost: 0,
        launchS: 0,
        knocked: false,
        grip: 0,
        settle: 1,
        settleFrom: new THREE.Quaternion(),
        splashTimer: 0,
        coast: 0,
        coastSplash: false,
        bumpCooldown: 0,
        bumpedTimer: 0,
        bumpedBy: null,
        knockCounted: false,
        aiTimer: 1 + i * 0.4,
        laneTarget: 0,
        plan: null,
        planZone: 0,
        airTimer: 0,
        optionHold: 0,
        optionLeft: 0,
        optionRight: 0,
        airPick: 0,
        finished: false,
        finishPlace: 0,
        rank: i + 1,
        shortcuts: 0,
      });
      this.scene.add(model);
    }

    this.archTemplate = arch.scene;
    this.scenery = new Scenery(this.track.path, this.track.finishDistance, arch.scene);
    this.scene.add(this.scenery.group);
    this.resetRacers();
    this.snapCamera();
    this.updateCamera(5);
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
    this.hintZone = 0;
    this.airProbe = 0;
    this.predicted = false;
    this.pointerWasDown = false;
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
    // 共享外壳的暂停面板会写「按 P / Esc 暂停」；触屏上等面板渲染完再隐藏这句
    queueMicrotask(() => {
      if (!window.matchMedia('(pointer: coarse)').matches) return;
      const hint = document.querySelector<HTMLElement>('.gs-modal p');
      if (hint) hint.hidden = true;
    });
  }

  onResume(): void {
    this.sfx.startAmbient();
    this.touchHint.classList.add('is-visible');
  }

  onEnd(): void {
    this.touchHint.classList.remove('is-visible');
    this.airHint.classList.remove('is-visible');
    if (this.reticle) this.reticle.visible = false;
    if (this.reticleBeam) this.reticleBeam.visible = false;
    this.sfx.stopAmbient();
    this.sfx.play('finish', 0.9);
  }

  update(dt: number, time: number): void {
    this.elapsed = time;
    this.overtakeCooldown = Math.max(0, this.overtakeCooldown - dt);
    this.calloutCooldown = Math.max(0, this.calloutCooldown - dt);
    this.slideTimer -= dt;
    const player = this.racers[0];
    if (this.slideTimer <= 0 && player.mode === 'ride' && !this.ended) {
      this.slideTimer = 2.4;
      this.sfx.play('slide', 0.28);
    }

    const { input } = this.ctx;
    const pointer = input.pointer;
    const pressed = pointer.down && !this.pointerWasDown;
    if (pressed) {
      // 用真正的按下点当基准：按下后可能在同一帧里已经拖了一截，直接拿 pointer.px 会把这一截吃掉
      this.anchorX = this.pointerDownX;
      // 触屏：手指按在上半屏就是跳
      if (pointer.y < -0.2) this.jump(player);
    }
    this.pointerWasDown = pointer.down;
    const steer = this.readSteering();
    if (input.pressed('Space') || input.pressed('ArrowUp') || input.pressed('KeyW')) this.jump(player);

    for (const racer of this.racers) {
      if (racer.mode === 'splash') {
        racer.splashTimer -= dt;
        racer.model.visible = false;
        if (racer.splashTimer <= 0) this.respawn(racer);
        continue;
      }
      if (!racer.isPlayer && !racer.finished) this.updateAI(racer, dt);
      this.advance(racer, dt, this.control(racer, dt, steer));
      this.placeRacer(racer, dt, time);
    }
    this.updateZoneHint();

    if (!this.ended) this.resolveBumps();
    this.updateRanks();
    this.track.animate(dt);
    this.scenery?.animate(dt);
    this.updateSplash(dt);
    this.spawnSpray(dt);
    this.updateSun(player);

    // 落点预测：按玩家此刻的转向，这次飞行落在哪里
    this.predicted = false;
    this.predictedNext = false;
    if (player.mode === 'fly' && !player.finished) {
      this.predicted = predictLanding(
        this.track.path,
        player.air,
        steer,
        this.predictedTarget,
        this.predictScratch,
        this.floorAt,
      );
      this.predictedNext = this.predicted && this.predictedTarget.index * PATH_STEP - player.launchS > SHORTCUT_GAIN;
      // 左满舵 / 右满舵能不能救回来：不用每帧算
      this.airProbe -= dt;
      if (this.airProbe <= 0) {
        this.airProbe = 0.1;
        this.assessAir(player, steer);
      }
    }
    this.updateReticle(time);
    this.updateCamera(dt);
    this.updateHud();
  }

  dispose(): void {
    this.ctx.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.sfx.dispose();
    this.track.dispose();
    this.scenery?.dispose();
    for (const item of this.disposables) item.dispose();
    for (const racer of this.racers) disposeTree(racer.model);
    if (this.archTemplate) disposeTree(this.archTemplate);
  }

  /** 重置选手到起跑线，每局开始和重开都会调用 */
  private resetRacers(): void {
    const startLanes = [0, -1.6, 1.5, 2.8];
    for (let i = 0; i < this.racers.length; i++) {
      const racer = this.racers[i];
      racer.mode = 'ride';
      racer.s = 3;
      racer.x = startLanes[i];
      racer.laneTarget = racer.x;
      racer.vx = 0;
      racer.speed = BASE_SPEED;
      racer.hopY = 0;
      racer.hopVy = 0;
      racer.boost = 0;
      racer.launchS = racer.s;
      racer.knocked = false;
      racer.grip = 0;
      racer.settle = 1;
      racer.splashTimer = 0;
      racer.coast = 0;
      racer.coastSplash = false;
      racer.bumpCooldown = 0;
      racer.bumpedTimer = 0;
      racer.bumpedBy = null;
      racer.knockCounted = false;
      racer.aiTimer = 1 + i * 0.4;
      racer.plan = null;
      racer.planZone = 0;
      racer.airTimer = 0;
      racer.airPick = 0;
      racer.finished = false;
      racer.finishPlace = 0;
      racer.rank = i + 1;
      racer.shortcuts = 0;
      racer.model.visible = true;
      this.placeRacer(racer, 0, 0);
    }
    this.updateRanks();
    this.updateHud();
  }

  /** 指针：从按下的位置算拖动量，往左拖就是向左转；键盘：← → 或 A D */
  private readSteering(): number {
    const { input } = this.ctx;
    if (!input.pointer.down) return -input.axisX();
    const drag = this.anchorX - input.pointer.px;
    const amount = Math.max(0, Math.abs(drag) - DRAG_DEADZONE) / (DRAG_FULL - DRAG_DEADZONE);
    return Math.sign(drag) * Math.min(1, amount);
  }

  /** 跳跃：冲刺一小段，并贴着滑道轨迹小跳；小跳途中冲出沿口会带着现有速度转成真实飞行 */
  private jump(racer: Racer): void {
    if (racer.mode !== 'ride' || racer.finished) return;
    racer.speed = Math.max(racer.speed, JUMP_SPEED);
    racer.boost = BOOST_TIME;
    racer.mode = 'hop';
    racer.hopY = 0;
    racer.hopVy = HOP_UP;
    this.burst(racer, 16);
    if (racer.isPlayer) this.sfx.play('jump', 0.75);
  }

  /** 这一位这一帧打多少舵：玩家看输入；AI 在地上瞄准、在空中按预测结果修正 */
  private control(racer: Racer, dt: number, steer: number): number {
    if (racer.finished) return 0;
    if (racer.isPlayer) return steer;
    if (racer.mode !== 'fly') return this.botSteer(racer);
    racer.airTimer -= dt;
    if (racer.airTimer <= 0) {
      racer.airTimer = 0.15;
      this.assessAir(racer, 0);
      racer.airPick = pickLanding(racer.optionHold, racer.optionLeft, racer.optionRight);
    }
    return racer.air.time < racer.airDelay ? 0 : racer.airPick;
  }

  private advance(racer: Racer, dt: number, steer: number): void {
    racer.bumpCooldown = Math.max(0, racer.bumpCooldown - dt);
    racer.bumpedTimer = Math.max(0, racer.bumpedTimer - dt);
    racer.boost = Math.max(0, racer.boost - dt);
    racer.grip = Math.max(0, racer.grip - dt);
    if (racer.mode === 'ride') this.ride(racer, dt, steer);
    else if (racer.mode === 'hop') this.hopStep(racer, dt, steer);
    else if (racer.mode === 'fly') this.flyStep(racer, dt, steer);
  }

  /** 贴着滑道：前进、横向受力、冲上沿口 */
  private ride(racer: Racer, dt: number, steer: number): void {
    const frame = this.track.frameAt(racer.s, this.frame);
    racer.speed += (this.targetSpeed(racer) - racer.speed) * Math.min(1, dt * 1.6);
    // 碗壁越陡越把人往中心拉
    const slope = surfaceSlope(racer.x / frame.width);
    const pull = WALL_GRAVITY * Math.sin(slope) * Math.cos(slope) * Math.sign(racer.x);
    // 刚落地那一下横向阻尼更大，斜着落下来不会顺势又被甩出沿口
    const drag = LATERAL_DRAG * (racer.grip > 0 ? 4 : 1);
    racer.vx += (steer * LATERAL_THRUST - drag * racer.vx - pull) * dt;
    racer.x += racer.vx * dt;
    // 贴着墙沿继续往外滑就冲出去了
    if (Math.abs(racer.x) >= RIM_X * frame.width) {
      this.launchFromRim(racer, frame);
      return;
    }
    this.moveAlong(racer, dt);
  }

  /** 小跳：沿着滑道的轨迹腾空，弯道上也能落回原处 */
  private hopStep(racer: Racer, dt: number, steer: number): void {
    const frame = this.track.frameAt(racer.s, this.frame);
    racer.speed += (this.targetSpeed(racer) - racer.speed) * Math.min(1, dt * 1.6);
    racer.vx += (steer * LATERAL_THRUST - LATERAL_DRAG * racer.vx) * dt;
    racer.x += racer.vx * dt;
    racer.hopVy -= AIR_GRAVITY * dt;
    racer.hopY += racer.hopVy * dt;
    if (Math.abs(racer.x) >= RIM_X * frame.width) {
      this.launchFromHop(racer, frame);
      return;
    }
    if (!this.moveAlong(racer, dt)) return;
    if (racer.hopY <= 0) {
      racer.hopY = 0;
      racer.mode = 'ride';
      this.burst(racer, 10);
      if (racer.isPlayer) this.sfx.play('splash', 0.4);
    }
  }

  /** 沿滑道前进；越过终点线时做相应处理。返回 false 表示这一帧已经切换到别的状态 */
  private moveAlong(racer: Racer, dt: number): boolean {
    racer.s += racer.speed * dt;
    if (!racer.finished && racer.s >= this.track.finishDistance) this.finish(racer);
    // 冲过终点以后继续往前滑；到滑道尽头就冲进泻湖
    const end = this.track.path.length - 0.5;
    if (racer.s >= end) {
      racer.s = end;
      racer.coast += racer.speed * dt;
      racer.speed = Math.max(0, racer.speed - 16 * dt);
    }
    return true;
  }

  /** 真实飞行：抛物线 + 落点搜索；碰到海面或岛面就算落水 */
  private flyStep(racer: Racer, dt: number, steer: number): void {
    const air = racer.air;
    if (stepFlight(this.track.path, air, steer, dt, racer.target) === 'landed') {
      this.land(racer);
      return;
    }
    // 空中的进度按最近的前方采样算，排名和进度条才跟得上
    const near = racer.target.nearIndex;
    if (near >= 0) racer.s = Math.max(racer.s, near * PATH_STEP);
    if (air.time > MAX_AIR_TIME && air.gravity === 1) {
      // 这么久还落不到滑道上，三种飞法也都看不到落点：后面基本没戏了，加大重力让下坠快点结束
      if (racer.optionHold === 0 && racer.optionLeft === 0 && racer.optionRight === 0) air.gravity = 4;
    }
    if (air.y <= this.floorAt(air.x, air.z) + 0.25 || air.time > 8) {
      const onIsland = this.scenery ? this.scenery.groundAt(air.x, air.z) > SEA_LEVEL + 0.3 : false;
      this.splash(racer, onIsland);
    }
  }

  /** 三种飞法（保持 / 左满舵 / 右满舵）各自能落到哪，写进选手的预测结果 */
  private assessAir(racer: Racer, steer: number): void {
    const path = this.track.path;
    const check = (input: number): Landing => {
      if (!predictLanding(path, racer.air, input, this.probeTarget, this.predictScratch, this.floorAt)) return 0;
      return this.probeTarget.index * PATH_STEP - racer.launchS > SHORTCUT_GAIN ? 2 : 1;
    };
    racer.optionHold = check(steer);
    racer.optionLeft = check(1);
    racer.optionRight = check(-1);
  }

  /** 从沿口冲出去：固定速度、固定弹跳的真实抛物线飞行 */
  private launchFromRim(racer: Racer, frame: TrackFrame): void {
    const sign = Math.sign(racer.x) || 1;
    racer.x = sign * RIM_X * frame.width;
    rimLaunchVelocity(frame.tangent.x, frame.tangent.y, frame.tangent.z, frame.side.x, frame.side.z, sign, this.launchVelocity);
    this.takeOff(racer, frame, RIM_HEIGHT + 0.3);
    if (racer.isPlayer) {
      const zone = this.inShortcutZone(racer.s, sign) !== undefined;
      this.sfx.play('jump', 0.75);
      this.showCallout(zone ? '抄近道起飞！' : '飞出滑道！', zone ? 'gold' : 'pink', true);
    }
  }

  /** 小跳途中冲出沿口：带着现有的高度和速度转成真实飞行 */
  private launchFromHop(racer: Racer, frame: TrackFrame): void {
    const sign = Math.sign(racer.x) || 1;
    racer.x = sign * RIM_X * frame.width;
    racer.hopY = 0;
    this.launchVelocity.vx = frame.tangent.x * racer.speed + frame.side.x * racer.vx;
    this.launchVelocity.vy = frame.tangent.y * racer.speed + racer.hopVy;
    this.launchVelocity.vz = frame.tangent.z * racer.speed + frame.side.z * racer.vx;
    this.takeOff(racer, frame, surfaceHeight(sign * RIM_X) + RIDE_LIFT + racer.hopY);
    if (racer.isPlayer) this.sfx.play('jump', 0.75);
  }

  /** 冲出沿口的公共部分：记下起飞点、清掉 AI 的计划、开始飞 */
  private takeOff(racer: Racer, frame: TrackFrame, height: number): void {
    racer.launchS = racer.s;
    racer.knocked = racer.bumpedTimer > 0;
    racer.mode = 'fly';
    racer.plan = null;
    racer.airTimer = 0;
    const lateral = racer.x;
    beginFlight(
      racer.air,
      frame.point.x + frame.bankSide.x * lateral + frame.bankUp.x * height,
      frame.point.y + frame.bankSide.y * lateral + frame.bankUp.y * height,
      frame.point.z + frame.bankSide.z * lateral + frame.bankUp.z * height,
      this.launchVelocity.vx,
      this.launchVelocity.vy,
      this.launchVelocity.vz,
      Math.min(this.track.path.count - 1, Math.round(racer.s / PATH_STEP) + 4),
    );
    racer.target.index = -1;
    racer.target.nearIndex = Math.round(racer.s / PATH_STEP);
    this.burst(racer, 18);
    this.countKnockout(racer);
  }

  /** 落回滑道：落到下一圈是抄近道，落回本圈就接着滑 */
  private land(racer: Racer): void {
    const path = this.track.path;
    const target = racer.target;
    const index = target.index;
    // 采样点是一米一个的，沿切线再细算一下，落地时不会突然跳一下
    const base = index * 3;
    const along =
      (racer.air.x - path.positions[base]) * path.tangents[base] +
      (racer.air.y - path.positions[base + 1]) * path.tangents[base + 1] +
      (racer.air.z - path.positions[base + 2]) * path.tangents[base + 2];
    racer.s = index * PATH_STEP + THREE.MathUtils.clamp(along, -0.6, 0.6);
    // 擦沿接住的落点可能在沿口外面一点，拉回沿口里面
    const limit = RIM_X * target.width - 0.6;
    racer.x = THREE.MathUtils.clamp(target.lat * target.width, -limit, limit);
    landingVelocity(path, index, racer.air, this.landing);
    racer.speed = THREE.MathUtils.clamp(this.landing.forward, BASE_SPEED * 0.8, BASE_SPEED * 1.25);
    // 被撞飞出去的：落地要吃点亏，撞人才划算
    if (racer.knocked) racer.speed *= 0.75;
    racer.vx = THREE.MathUtils.clamp(this.landing.lateral / Math.max(0.5, Math.cos(path.banks[index])), -3, 3);
    racer.mode = 'ride';
    racer.hopY = 0;
    racer.grip = LANDING_GRIP;
    racer.settle = 0;
    racer.settleFrom.copy(racer.model.quaternion);
    const shortcut = !racer.knocked && racer.s - racer.launchS > SHORTCUT_GAIN;
    if (shortcut) racer.shortcuts++;
    this.burst(racer, 20);
    if (!racer.isPlayer) return;
    this.sfx.play('splash', 0.55);
    if (shortcut) {
      this.sfx.play('overtake', 0.6);
      this.showCallout(`抄近道！ +${SHORTCUT_BONUS}`, 'gold', true);
    } else {
      this.showCallout('回到滑道！', 'blue', true);
    }
  }

  /** 落水或摔到岛上：从起飞点重新回到滑道 */
  private splash(racer: Racer, onIsland: boolean): void {
    racer.mode = 'splash';
    racer.splashTimer = SPLASH_TIME;
    racer.hopY = 0;
    racer.plan = null;
    racer.wake.visible = false;
    racer.shadow.visible = false;
    const air = racer.air;
    this.spawnSplash(air.x, Math.max(SEA_LEVEL, this.floorAt(air.x, air.z)) + 0.1, air.z, 0, 7, 0, 34);
    if (racer.isPlayer) {
      this.sfx.play('splash', 0.9);
      this.showCallout(onIsland ? '摔到岛上！回到滑道' : '落水！回到滑道', 'pink', true);
    }
    this.countKnockout(racer);
  }

  private respawn(racer: Racer): void {
    racer.mode = 'ride';
    racer.s = racer.launchS;
    racer.x = 0;
    racer.vx = 0;
    racer.speed = BASE_SPEED * 0.75;
    racer.boost = 0;
    racer.settle = 1;
    this.placeRacer(racer, 0, this.elapsed);
    if (racer.isPlayer) this.snapCamera();
  }

  private finish(racer: Racer): void {
    racer.finished = true;
    racer.finishPlace = ++this.finishCount;
    racer.hopY = 0;
    if (!racer.isPlayer || this.ended) return;
    this.ended = true;
    this.burst(racer, 26);
    this.showCallout(racer.finishPlace === 1 ? '冠军！' : `第 ${racer.finishPlace} 名`, racer.finishPlace === 1 ? 'gold' : 'blue', true);
    this.finalScore = Math.max(
      Math.floor(this.progressScore(racer)),
      (RACERS - racer.finishPlace) * 1200 +
        Math.max(0, 3000 - Math.floor(this.elapsed * 25)) +
        this.knockouts * 250 +
        racer.shortcuts * SHORTCUT_BONUS,
    );
    this.ctx.setScore(this.finalScore);
    this.ctx.end();
  }

  /** 被别人撞出滑道算撞飞 */
  private countKnockout(racer: Racer): void {
    if (racer.bumpedTimer <= 0 || racer.knockCounted) return;
    racer.knockCounted = true;
    const winner = racer.bumpedBy;
    if (winner?.isPlayer) {
      this.knockouts++;
      this.pulseKo();
      this.showCallout(`撞飞 ×${this.knockouts}`, 'gold');
    } else if (racer.isPlayer) {
      this.showCallout('被撞飞！', 'pink');
    }
  }

  /** 这段里程、这一侧沿口，是不是抄近道区 */
  private inShortcutZone(s: number, side: number): ShortcutZone | undefined {
    return this.track.shortcutZones.find((zone) => s >= zone.from && s <= zone.to && zone.side === side);
  }

  /** 巡航速度：跳跃加速时更高；AI 各有自己的节奏，离玩家太远时稍微等等或追一追 */
  private targetSpeed(racer: Racer): number {
    let target = BASE_SPEED;
    if (racer.boost > 0) target += (JUMP_SPEED - BASE_SPEED) * Math.min(1, racer.boost / 1.2);
    if (racer.isPlayer) {
      target += Math.sin(this.elapsed * 0.8) * 0.4;
    } else {
      target += racer.pace + THREE.MathUtils.clamp((this.racers[0].s - racer.s) * 0.02, -1.8, 2.4);
    }
    return target;
  }

  /** AI：换道、偶尔跳跃；快到抄近道区时按本事决定要不要从外沿冲出去 */
  private updateAI(racer: Racer, dt: number): void {
    const zones = this.track.shortcutZones;
    // 已经滑过的区跳掉（抄近道落到下一圈以后会一次跳过好几个）
    while (racer.planZone < zones.length && racer.s >= zones[racer.planZone].to) racer.planZone++;
    const zone = zones[racer.planZone];
    // 手里还有没执行完的计划时不要换下一个区：区挨得近时会把当前计划直接顶掉，AI 就永远不起飞了
    if (zone && !racer.plan && racer.s >= zone.from - 90) {
      racer.planZone++;
      if (Math.random() < racer.skill) {
        // 在区的中段起飞：那里不转向也一定落到下一圈（离线模拟验证过）
        racer.plan = { launchS: zone.from + (zone.to - zone.from) * (0.35 + Math.random() * 0.3), side: zone.side };
        racer.laneTarget = zone.side * 2.2;
      }
    }

    racer.aiTimer -= dt;
    if (racer.aiTimer > 0 || racer.mode !== 'ride') return;
    racer.aiTimer = 1.3 + Math.random() * 1.7;
    // 有抄近道计划时不乱换道、不乱跳，免得打乱瞄准
    if (racer.plan) return;
    racer.laneTarget = (Math.random() * 2 - 1) * 2.4;
    if (Math.random() < 0.24) this.jump(racer);
  }

  /** AI 的横向转向：朝目标位置开环控制；有抄近道计划时瞄准外侧沿口 */
  private botSteer(racer: Racer): number {
    const frame = this.track.frameAt(racer.s, this.aiFrame);
    let goal = racer.laneTarget;
    if (racer.plan) {
      const remain = racer.plan.launchS - racer.s;
      if (remain <= -4) racer.plan = null;
      // 提前 26 米开始往沿口打舵。瞄准沿口外 3 米，让推力一直加到冲过沿口，而不是在沿口前刹住
      else if (remain < 26) goal = racer.plan.side * (RIM_X * frame.width + 3);
    }
    return THREE.MathUtils.clamp((goal - racer.x) * 1.1 - racer.vx * 0.3, -1, 1);
  }

  /** 进抄近道区前提醒玩家：从这里冲上外侧沿口能落到下一圈 */
  private updateZoneHint(): void {
    const player = this.racers[0];
    const zones = this.track.shortcutZones;
    if (this.ended || this.calloutCooldown > 0) return;
    while (this.hintZone < zones.length && player.s > zones[this.hintZone].to) this.hintZone++;
    const zone = zones[this.hintZone];
    if (!zone || player.s < zone.from - (this.hintZone === 0 ? 12 : 26)) return;
    this.hintZone++;
    const outer = zone.side > 0 ? '左' : '右';
    this.showCallout(this.hintZone === 1 ? `冲上${outer}沿，飞到下一圈！` : `抄近道区：冲上${outer}沿！`, 'blue');
  }

  /** 撞到一起时，横向速度更大的一方把对方挤开 */
  private resolveBumps(): void {
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (a.finished || b.finished || a.mode === 'fly' || a.mode === 'splash' || b.mode === 'fly' || b.mode === 'splash') continue;
        if ((a.mode === 'hop') !== (b.mode === 'hop')) continue;
        if (Math.abs(a.s - b.s) > 2.8 || Math.abs(a.x - b.x) > 1.5) continue;
        if (a.bumpCooldown > 0 || b.bumpCooldown > 0) continue;

        const aPush = Math.abs(a.vx) + (a.mode === 'hop' ? 2 : 0) + (a.isPlayer ? 0.6 : 0);
        const bPush = Math.abs(b.vx) + (b.mode === 'hop' ? 2 : 0) + (b.isPlayer ? 0.6 : 0);
        const winner = aPush >= bPush ? a : b;
        const loser = winner === a ? b : a;
        const direction = Math.sign(loser.x - winner.x) || (Math.random() < 0.5 ? -1 : 1);

        winner.bumpCooldown = 0.45;
        loser.bumpCooldown = 0.8;
        loser.bumpedTimer = 1.2;
        loser.bumpedBy = winner;
        loser.knockCounted = false;
        loser.vx += direction * 3.2;
        loser.speed *= 0.86;
        this.burst(winner, 6);
        this.burst(loser, 10);
        if (winner.isPlayer) this.showCallout('碰撞！', 'blue');
        else if (loser.isPlayer) this.showCallout('被撞开！', 'pink');
        if (winner.isPlayer || loser.isPlayer) this.sfx.play('bump', 0.8);
      }
    }
  }

  private updateRanks(): void {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishPlace - b.finishPlace;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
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

  /** 画面中央的大字反馈 */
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
    return (racer.s / this.track.path.length) * 1000 + (RACERS - racer.rank) * 120 + racer.shortcuts * SHORTCUT_BONUS;
  }

  /**
   * 把选手摆到滑道上。
   * 关键是贴面：碗底和急墙是弧面，浮圈要顺着「脚下这一点的坡角」侧倾、中心沿法线抬起，
   * 外缘才不会插进两侧的墙里。空中朝飞行方向；起飞、落地那两下姿态是平滑转过去的，不再瞬间跳变。
   */
  private placeRacer(racer: Racer, dt: number, time: number): void {
    const player = this.racers[0];
    // 追尾镜头里，卡在玩家和镜头之间的对手会糊在镜头前，直接藏起来
    const behind = !racer.isPlayer && player.s - racer.s > 2 && player.s - racer.s < 17;

    if (racer.mode === 'fly') {
      const air = racer.air;
      racer.model.visible = !behind;
      racer.model.position.set(air.x, air.y, air.z);
      // 朝飞行方向，鼻子跟着竖直速度起伏；从沿口那种贴墙的姿态平滑转过来
      const horizontal = Math.hypot(air.vx, air.vz);
      const pitch = -Math.atan2(air.vy, Math.max(0.001, horizontal)) * 0.55;
      this.airRotation.setFromEuler(this.airEuler.set(pitch, Math.atan2(air.vx, air.vz), 0, 'YXZ'));
      racer.model.quaternion.slerp(this.airRotation, 1 - Math.exp(-dt * 8));
      racer.wake.visible = false;
      racer.shadow.visible = false;
      return;
    }

    const frame = this.track.frameAt(racer.s, this.frame);
    const normalized = racer.x / frame.width;
    const hopping = racer.mode === 'hop';
    // 小跳离地以后不再贴面，逐渐转平
    const contact = hopping ? Math.max(0, 1 - racer.hopY / 0.6) : 1;
    const tilt = surfaceSlope(normalized) * Math.sign(normalized) * contact;
    // 坡面法线朝中心歪，侧向沿着坡面往上
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    this.groundNormal.copy(frame.bankUp).multiplyScalar(cos).addScaledVector(frame.bankSide, -sin);
    this.groundSide.copy(frame.bankSide).multiplyScalar(cos).addScaledVector(frame.bankUp, sin);
    const surface = surfaceHeight(normalized);
    const bob = hopping ? 0 : Math.sin(time * 5.5 + racer.phase) * 0.03;
    // 刚落地时抬起来再落下：像落地弹一下，也给转回贴面姿态留出空间，落在陡壁上不会插进去。
    // 用正弦从 0 开始，落地那一帧位置不跳
    const settleLift = racer.settle < 1 ? Math.sin((1 - racer.settle) * Math.PI) * 0.32 : 0;
    const height = surface + RIDE_LIFT + bob + racer.hopY + settleLift;

    racer.model.position
      .copy(frame.point)
      .addScaledVector(frame.bankSide, racer.x)
      .addScaledVector(frame.bankUp, height);
    // 终点之后冲出滑道尽头，栽进泻湖
    if (racer.coast > 0) {
      racer.model.position.addScaledVector(frame.tangent, racer.coast);
      racer.model.position.y -= racer.coast * racer.coast * 0.035;
      if (!racer.coastSplash && racer.coast > 2.2) {
        racer.coastSplash = true;
        this.spawnSplash(racer.model.position.x, SEA_LEVEL + 0.2, racer.model.position.z, 0, 6, 0, 24);
        if (racer.isPlayer) this.sfx.play('splash', 0.8);
      }
    }
    // Forma 导出的模型是 Y 朝上、+Z 朝前；(侧向, 法线, 前进方向) 正好是一组右手基
    this.basis.makeBasis(this.groundSide, this.groundNormal, frame.tangent);
    this.groundRotation.setFromRotationMatrix(this.basis);
    if (racer.settle < 1) {
      // 落地后从飞行姿态平滑转回贴面姿态；配合上面那点抬升，落在陡壁上也不会插进去。
      // 陡壁上要转的角度大（最多约 100°），转慢一点，别像翻了个个儿
      const settleTime = Math.abs(normalized) > 0.6 ? 0.32 : 0.22;
      racer.settle = Math.min(1, racer.settle + dt / settleTime);
      const t = racer.settle * racer.settle * (3 - 2 * racer.settle);
      racer.model.quaternion.copy(racer.settleFrom).slerp(this.groundRotation, t);
    } else {
      racer.model.quaternion.copy(this.groundRotation);
    }
    // 转向时朝外侧压（像惯性），小跳时抬头
    racer.model.rotateZ(-racer.vx * 0.045);
    racer.model.rotateX(hopping ? -0.14 * contact : 0);
    racer.model.visible = !behind && racer.coast < 14;

    racer.wake.position
      .copy(frame.point)
      .addScaledVector(frame.bankSide, racer.x)
      .addScaledVector(frame.bankUp, surface + 0.05 + racer.hopY);
    this.wakeBasis.makeBasis(frame.tangent, this.groundSide, this.groundNormal);
    racer.wake.quaternion.setFromRotationMatrix(this.wakeBasis);
    racer.wake.visible = !behind && racer.coast < 0.6;
    racer.wake.scale.setScalar(hopping ? 0.7 + 0.5 * contact : 1.18);

    racer.shadow.position
      .copy(frame.point)
      .addScaledVector(frame.bankSide, racer.x)
      .addScaledVector(frame.bankUp, surface + 0.045);
    racer.shadow.quaternion.copy(racer.wake.quaternion);
    racer.shadow.visible = !behind && racer.coast < 0.6;
    racer.shadow.scale.setScalar(hopping ? 1.05 : 1.45);
  }

  /** 落点光圈和光柱：这次飞行按当前转向会落到的位置；落到下一圈是金色，落回本圈是绿色 */
  private buildReticle(): void {
    const geometry = new THREE.RingGeometry(2, 2.8, 40);
    const material = new THREE.MeshBasicMaterial({
      color: 0x6dff9a,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.disposables.push(geometry, material);
    const reticle = new THREE.Mesh(geometry, material);
    reticle.renderOrder = 3;
    reticle.visible = false;
    this.reticle = reticle;
    this.scene.add(reticle);

    // 光柱：飞到一百多米外时，光圈只有几个像素，有一束光才看得出落点在哪
    const beamGeometry = new THREE.CylinderGeometry(0.35, 1, 9, 10, 1, true);
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: 0x8dffc0,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.disposables.push(beamGeometry, beamMaterial);
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.renderOrder = 3;
    beam.visible = false;
    this.reticleBeam = beam;
    this.scene.add(beam);
  }

  private updateReticle(time: number): void {
    const reticle = this.reticle;
    const beam = this.reticleBeam;
    if (!reticle || !beam) return;
    if (!this.predicted || this.ended) {
      reticle.visible = false;
      beam.visible = false;
      return;
    }
    const target = this.predictedTarget;
    const frame = this.track.frameAt(target.index * PATH_STEP, this.reticleFrame);
    const lateral = THREE.MathUtils.clamp(target.lat * target.width, -RIM_X * target.width + 0.6, RIM_X * target.width - 0.6);
    const surface = surfaceHeight(lateral / target.width);
    const point = reticle.position
      .copy(frame.point)
      .addScaledVector(frame.bankSide, lateral)
      .addScaledVector(frame.bankUp, surface + 0.14);
    this.basis.makeBasis(frame.tangent, frame.bankSide, frame.bankUp);
    reticle.quaternion.setFromRotationMatrix(this.basis);
    reticle.scale.setScalar(1 + Math.sin(time * 9) * 0.1);
    reticle.visible = true;
    (reticle.material as THREE.MeshBasicMaterial).color.setHex(this.predictedNext ? 0xffd23f : 0x6dff9a);
    beam.position.copy(point).addScaledVector(frame.bankUp, 4.6);
    beam.quaternion.copy(reticle.quaternion);
    beam.rotateX(Math.PI / 2);
    beam.visible = true;
    (beam.material as THREE.MeshBasicMaterial).color.setHex(this.predictedNext ? 0xffe28a : 0x8dffc0);
  }

  /**
   * 追尾镜头。贴地和空中各是一套机位，各自逐帧平滑，每帧都更新（没在用的那套也跟着走）；
   * 起飞、落地时只在两套机位之间按权重过渡（机位、注视点、上方向、视场角一起变），
   * 所以切换那一瞬间镜头速度是连续的，不会硬切、也不会甩一下。
   */
  private updateCamera(dt: number): void {
    const player = this.racers[0];
    const flying = player.mode === 'fly';
    const focus = player.model.position;
    const portrait = this.camera.aspect < 1;
    const lookAhead = portrait ? 10 : 12;
    const ride = this.rideCam;
    const fly = this.flyCam;

    // 1. 贴地机位：挂在身后十几米那段滑道的正上方。再怎么大倾角、急的弯，它都在碗的上方，
    //    不会被外墙挡在镜头和选手之间（挂在切线延长线上就会）。
    this.track.frameAt(player.s, this.frame);
    this.goalForward.set(this.frame.tangent.x, 0, this.frame.tangent.z).normalize();
    ride.forward.lerp(this.goalForward, 1 - Math.exp(-dt * 7));
    ride.forward.y = 0;
    ride.forward.normalize();
    // 镜头跟着滑道稍微侧倾：外侧高、内侧低，能感觉到压弯
    this.goalUp.copy(this.worldUp).multiplyScalar(0.7).addScaledVector(this.frame.bankUp, 0.3).normalize();
    ride.up.lerp(this.goalUp, 1 - Math.exp(-dt * 4)).normalize();
    const height = portrait ? 5.8 : 6.4;
    this.track.frameAt(Math.max(0, player.s - (portrait ? 10.5 : 12)), this.cameraFrame);
    this.goalPosition
      .copy(this.cameraFrame.point)
      .addScaledVector(this.cameraFrame.bankSide, THREE.MathUtils.clamp(player.x * 0.5, -2.2, 2.2))
      .addScaledVector(this.worldUp, height * 0.45)
      .addScaledVector(this.cameraFrame.bankUp, height * 0.55);
    ride.position.lerp(this.goalPosition, 1 - Math.exp(-dt * 9));
    ride.look.copy(focus).addScaledVector(ride.forward, lookAhead);
    ride.look.y += 1.6;

    // 2. 空中机位：拉远抬高，朝飞行方向，视线下压，好看到下面的落点。
    //    贴地时它按滑道朝向跟着走，起飞那一瞬已经站在该在的位置。
    if (flying) {
      const horizontal = Math.hypot(player.air.vx, player.air.vz) || 1;
      this.goalForward.set(player.air.vx / horizontal, 0, player.air.vz / horizontal);
    }
    fly.forward.lerp(this.goalForward, 1 - Math.exp(-dt * 2.6));
    fly.forward.y = 0;
    fly.forward.normalize();
    fly.up.lerp(this.worldUp, 1 - Math.exp(-dt * 4)).normalize();
    // 比贴地机位更高更远：飞出外沿、贴着下一个沿口往回拉时，能从上面看过去，不被近处的沿口挡住
    this.goalPosition.copy(focus).addScaledVector(fly.forward, portrait ? -16 : -18);
    this.goalPosition.y = focus.y + (portrait ? 8.2 : 9.4);
    fly.position.lerp(this.goalPosition, 1 - Math.exp(-dt * 6));
    // 竖直方向跟得更紧，下坠时选手不会跑出画面
    fly.position.y += (this.goalPosition.y - fly.position.y) * (1 - Math.exp(-dt * 4));
    fly.look.copy(focus).addScaledVector(fly.forward, lookAhead);
    fly.look.y -= 2.5;

    // 3. 两套机位之间过渡
    this.camAir = THREE.MathUtils.clamp(this.camAir + (flying ? dt / CAM_BLEND_OUT : -dt / CAM_BLEND_IN), 0, 1);
    const blend = this.camAir * this.camAir * (3 - 2 * this.camAir);
    this.camera.position.lerpVectors(ride.position, fly.position, blend);
    this.lookAt.lerpVectors(ride.look, fly.look, blend);
    this.camera.up.lerpVectors(ride.up, fly.up, blend).normalize();
    this.cameraLook.lerp(this.lookAt, 1 - Math.exp(-dt * 14));
    this.camera.lookAt(this.cameraLook);
    const fov = this.baseFov + CAM_AIR_FOV * blend;
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.scenery?.follow(this.camera.position);
  }

  /** 镜头直接对到位：开局、重开、落水回到滑道时用 */
  private snapCamera(): void {
    if (this.racers.length === 0) return;
    this.camAir = this.racers[0].mode === 'fly' ? 1 : 0;
    this.updateCamera(5);
  }

  private updateHud(): void {
    const player = this.racers[0];
    this.rankValue.textContent = ordinal(player.rank);
    this.koValue.textContent = `KO ×${this.knockouts}`;
    this.timeStat.set(`${this.elapsed.toFixed(1)}s`);
    // 飞行时速度显示实际水平速度，不再停在起跳那一瞬间
    const speed =
      player.mode === 'fly' ? Math.hypot(player.air.vx, player.air.vz) : player.speed;
    this.speedStat.set(`${speed.toFixed(1)} m/s`);
    const progress = Math.max(0, Math.min(1, player.s / this.track.finishDistance));
    this.progressFill.style.width = `${(progress * 100).toFixed(1)}%`;

    // 飞行中直接告诉玩家能不能落回、该往哪边拉
    const flying = player.mode === 'fly' && !player.finished;
    this.airHint.classList.toggle('is-visible', flying);
    if (!flying) return;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const action = coarse ? '拖动' : '拉';
    if (this.predicted) {
      this.airHint.dataset.tone = 'ok';
      this.airHint.textContent = this.predictedNext ? '抄近道！落到下一圈' : '稳了！落回滑道';
      return;
    }
    // 保持现在的舵落不回：看看满舵往哪边拉还有救
    const left = player.optionLeft;
    const right = player.optionRight;
    if (left === 0 && right === 0) {
      if (player.air.time > 1.2) {
        this.airHint.dataset.tone = 'lost';
        this.airHint.textContent = '落不回滑道了…';
      } else {
        this.airHint.dataset.tone = 'warn';
        // nearLat 是「人在滑道中心线的哪一侧」：人在左侧（>0）就要往右拉，人在右侧就要往左拉
        this.airHint.textContent = `${player.target.nearLat >= 0 ? '→' : '←'} 往滑道方向${action}！`;
      }
      return;
    }
    // 两边落得一样好时，往滑道中心线那一侧拉：人在左侧就拉右，人在右侧就拉左
    const preferLeft = left > right || (left === right && player.target.nearLat < 0);
    const outcome = preferLeft ? left : right;
    const name = preferLeft ? '左' : '右';
    this.airHint.dataset.tone = 'warn';
    this.airHint.textContent = `${preferLeft ? '←' : '→'} 往${name}${action}，${outcome === 2 ? '抄近道！' : '落回滑道！'}`;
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

  /** 水花粒子：每次跳跃、落水、碰撞都会炸开一小簇 */
  private buildSplash(): void {
    const count = 320;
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
      size: 0.46,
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

  private spawnSplash(x: number, y: number, z: number, vx: number, vy: number, vz: number, count: number): void {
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
    const position = racer.model.position;
    const lateral = (Math.random() - 0.5) * 2.5;
    this.track.frameAt(racer.s, this.frame);
    this.spawnSplash(
      position.x,
      position.y,
      position.z,
      this.frame.side.x * lateral - this.frame.tangent.x * 1.4,
      2.2,
      this.frame.side.z * lateral - this.frame.tangent.z * 1.4,
      count,
    );
  }

  /** 贴着滑道滑行时，身后不断带起一点水花 */
  private spawnSpray(dt: number): void {
    for (const racer of this.racers) {
      if (racer.mode !== 'ride' || !racer.model.visible) continue;
      if (Math.random() > dt * 17) continue;
      this.track.frameAt(racer.s, this.frame);
      const position = racer.model.position;
      const lateral = (Math.random() - 0.5) * 3;
      const backward = 1.5 + Math.random() * 2.2;
      this.spawnSplash(
        position.x,
        position.y - 0.1,
        position.z,
        this.frame.side.x * lateral - this.frame.tangent.x * backward,
        1.2 + Math.random() * 1.8,
        this.frame.side.z * lateral - this.frame.tangent.z * backward,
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
    (this.splashPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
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

/** 三种飞法里挑最好的：能落到下一圈最好，其次是落回本圈；一样好时优先保持 */
function pickLanding(hold: Landing, left: Landing, right: Landing): number {
  if (hold >= left && hold >= right) return 0;
  return left >= right ? 1 : -1;
}

function ordinal(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return '4TH';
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

/**
 * 选手模型是静止的，但每个部件各是一个网格（一只动物 30 个左右）。按材质把网格合并，
 * 一只动物只剩十几次绘制。
 */
function mergeStaticModel(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const originals: THREE.BufferGeometry[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    let geometry = object.geometry.clone();
    if (geometry.index) geometry = geometry.toNonIndexed();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInverse, object.matrixWorld));
    const bucket = groups.get(object.material);
    if (bucket) bucket.push(geometry);
    else groups.set(object.material, [geometry]);
    originals.push(object.geometry);
  });
  root.clear();
  for (const [material, geometries] of groups) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    const parts = merged ? [merged] : geometries;
    for (const part of parts) {
      const mesh = new THREE.Mesh(part, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }
  for (const geometry of originals) geometry.dispose();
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
