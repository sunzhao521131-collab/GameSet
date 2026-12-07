import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStat, type Stat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import { Sfx } from './Sfx';
import { createTrackFrame, Track, type JumpZone, type ShortcutZone, type TrackFrame } from './Track';
import { SEA_LEVEL, Scenery } from './Scenery';
import { PATH_STEP, RAMP_LENGTH, type Kicker } from './Path';
import { RIDE_LIFT, RIM_HEIGHT, RIM_X, surfaceHeight, surfaceSlope } from './Profile';
import {
  AIR_GRAVITY,
  landingVelocity,
  predictLanding,
  rimLaunchVelocity,
  stepFlight,
  type AirState,
  type AirTarget,
} from './Flight';

const RACERS = 4;
/** 贴着滑道时的巡航速度 */
const BASE_SPEED = 26;
/** 起跳后的冲刺速度 */
const JUMP_SPEED = 30;
/** 起跳加速持续的秒数 */
const BOOST_TIME = 2.2;
/** 断道起跳的保底速度：低于它飞不过缺口 */
const KICKER_SPEED = 27.5;
/** 贴着滑道跳跃时的起跳速度（沿滑道法线，米/秒） */
const HOP_UP = 7.5;
/** 在环口起跳区起跳、直接飞过螺旋环时的向上速度 */
const LOOP_JUMP_UP = 7;
/** 贴地横向：满舵推力、阻尼、碗壁把人往中心拉的力度 */
const LATERAL_THRUST = 22;
const LATERAL_DRAG = 2.4;
const WALL_GRAVITY = 16;
/** 拖动多少像素算死区、拖到多少像素满舵 */
const DRAG_DEADZONE = 10;
const DRAG_FULL = 70;
/** 落水后在水面扑腾多久再回到滑道 */
const SPLASH_TIME = 1.1;
/** 腾空超过这么久还看不到落点，就认定落不回去了 */
const MAX_AIR_TIME = 2.6;
/** 抄近道一次的加分 */
const SHORTCUT_BONUS = 300;
const MODEL_FILES = ['racer_cow', 'racer_pig', 'racer_rabbit', 'racer_dog'] as const;

/** ride 贴着滑道；hop 是贴着滑道轨迹的小跳；fly 是真实抛物线飞行；splash 是落水后等着回到滑道 */
type RacerMode = 'ride' | 'hop' | 'fly' | 'splash';

interface Racer {
  readonly model: THREE.Group;
  readonly wake: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  readonly isPlayer: boolean;
  readonly air: AirState;
  readonly target: AirTarget;
  /** AI 每个螺旋环去抄近道的概率 */
  readonly skill: number;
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
  /** 起飞点的里程：落水以后回到这里 */
  launchS: number;
  /** 这次飞行是不是从抄近道区飞出去的 */
  shortcut: boolean;
  /** 落水后在水面扑腾的时间 */
  splashTimer: number;
  /** 冲过终点后继续冲出滑道尽头的距离 */
  coast: number;
  coastSplash: boolean;
  bumpCooldown: number;
  /** 刚被撞开的倒计时：这段时间里被撞出滑道算撞飞 */
  bumpedTimer: number;
  bumpedBy: Racer | null;
  knockCounted: boolean;
  aiTimer: number;
  laneTarget: number;
  /** AI 计划好的抄近道起飞点 */
  plan: { launchS: number; outer: number } | null;
  /** AI 已经对第几个螺旋环做过决定（-1 表示还没开始） */
  planLoop: number;
  finished: boolean;
  finishPlace: number;
  rank: number;
  shortcuts: number;
}

/**
 * 水滑道竞速：四位动物选手从高空一路盘旋滑进海岛，转向、跳跃、撞开对手，争第一。
 *
 * 滑道是「曲折下降」的：三处螺旋环、两处断道。从沿口冲出去或者在环口起跳，会飞过整段弯道、
 * 落到更靠下的滑道上——这就是抄近道。腾空用的是真实抛物线（Flight.ts），落点和离线模拟完全一致。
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
  private lastRank = 1;
  private overtakeCooldown = 0;
  private calloutCooldown = 0;
  private knockouts = 0;
  private slideTimer = 1.5;
  private hintLoop = 0;
  private finalScore = 0;
  private finishCount = 0;
  private ended = false;
  /** 玩家这次飞行按当前转向能不能落回滑道 */
  private predicted = false;

  private readonly frame = createTrackFrame();
  private readonly aiFrame = createTrackFrame();
  private readonly reticleFrame = createTrackFrame();
  private readonly cameraFrame = createTrackFrame();
  private readonly launchFrame = createTrackFrame();
  private readonly predictScratch: AirState = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, time: 0, fromIndex: 0, gravity: 1 };
  private readonly predictedTarget: AirTarget = { index: -1, lat: 0, surfaceY: 0, width: 1, nearIndex: -1, nearLat: 0 };
  private readonly landing = { forward: 0, lateral: 0 };
  private readonly launchVelocity = { vx: 0, vy: 0, vz: 0 };
  /** 镜头朝向（水平）和竖直方向，逐帧平滑 */
  private readonly forward = new THREE.Vector3(0, 0, -1);
  private readonly forwardGoal = new THREE.Vector3(0, 0, -1);
  private readonly camUp = new THREE.Vector3(0, 1, 0);
  private readonly camUpGoal = new THREE.Vector3(0, 1, 0);
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly cameraGoal = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly groundSide = new THREE.Vector3();
  private readonly groundNormal = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly wakeBasis = new THREE.Matrix4();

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
      jump.textContent = '点上方跳跃 · 冲出滑道后拖回滑道 = 抄近道';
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
    ctx.on('resize', () => {
      this.camera.fov = this.camera.aspect < 1 ? 78 : 62;
      this.camera.updateProjectionMatrix();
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
    const skills = [0, 0.6, 0.4, 0.25];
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
        air: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, time: 0, fromIndex: 0, gravity: 1 },
        target: { index: -1, lat: 0, surfaceY: 0, width: 1, nearIndex: -1, nearLat: 0 },
        skill: skills[i],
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
        shortcut: false,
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
        planLoop: -1,
        finished: false,
        finishPlace: 0,
        rank: i + 1,
        shortcuts: 0,
      });
      this.scene.add(model);
    }

    this.archTemplate = arch.scene;
    this.camera.fov = this.camera.aspect < 1 ? 78 : 62;
    this.camera.updateProjectionMatrix();
    this.scenery = new Scenery(this.track.path, this.track.finishDistance, arch.scene);
    this.scene.add(this.scenery.group);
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
    this.hintLoop = 0;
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
      this.anchorX = pointer.px;
      // 触屏：手指按在上半屏就是跳
      if (pointer.y < -0.2) this.jump(player);
    }
    this.pointerWasDown = pointer.down;
    const steer = this.readSteering();
    if (input.pressed('Space') || input.pressed('ArrowUp') || input.pressed('KeyW')) this.jump(player);

    for (const racer of this.racers) {
      if (racer.mode === 'splash') {
        racer.splashTimer -= dt;
        racer.model.position.y -= 2.2 * dt;
        racer.model.visible = false;
        if (racer.splashTimer <= 0) this.respawn(racer);
        continue;
      }
      if (!racer.isPlayer && !racer.finished) this.updateAI(racer, dt);
      const control = racer.finished ? 0 : racer.isPlayer ? steer : racer.mode === 'fly' ? 0 : this.botSteer(racer);
      this.advance(racer, dt, control);
      this.placeRacer(racer, time);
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
    if (player.mode === 'fly' && !player.finished) {
      this.predicted = predictLanding(this.track.path, player.air, steer, this.predictedTarget, this.predictScratch);
    } else {
      this.predicted = false;
    }
    this.updateReticle(time);
    this.updateCamera(dt);
    this.updateHud();
  }

  dispose(): void {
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
      racer.shortcut = false;
      racer.splashTimer = 0;
      racer.coast = 0;
      racer.coastSplash = false;
      racer.bumpCooldown = 0;
      racer.bumpedTimer = 0;
      racer.bumpedBy = null;
      racer.knockCounted = false;
      racer.aiTimer = 1 + i * 0.4;
      racer.plan = null;
      racer.planLoop = -1;
      racer.finished = false;
      racer.finishPlace = 0;
      racer.rank = i + 1;
      racer.shortcuts = 0;
      racer.model.visible = true;
      this.placeRacer(racer, 0);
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

  /** 跳跃：冲刺一小段；在环口起跳区按跳跃，直接飞过整个螺旋环 */
  private jump(racer: Racer): void {
    if (racer.mode !== 'ride' || racer.finished) return;
    racer.speed = Math.max(racer.speed, JUMP_SPEED);
    racer.boost = BOOST_TIME;
    const zone = this.track.jumpZones.find((item) => racer.s >= item.from && racer.s <= item.to);
    if (zone) {
      this.launchOverLoop(racer, zone);
    } else {
      racer.mode = 'hop';
      racer.hopY = 0;
      racer.hopVy = HOP_UP;
    }
    this.burst(racer, 16);
    if (racer.isPlayer) this.sfx.play('jump', 0.75);
  }

  private advance(racer: Racer, dt: number, steer: number): void {
    racer.bumpCooldown = Math.max(0, racer.bumpCooldown - dt);
    racer.bumpedTimer = Math.max(0, racer.bumpedTimer - dt);
    racer.boost = Math.max(0, racer.boost - dt);
    if (racer.mode === 'ride') this.ride(racer, dt, steer);
    else if (racer.mode === 'hop') this.hopStep(racer, dt, steer);
    else if (racer.mode === 'fly') this.flyStep(racer, dt, steer);
  }

  /** 贴着滑道：前进、横向受力、冲上沿口、断道起跳 */
  private ride(racer: Racer, dt: number, steer: number): void {
    const frame = this.track.frameAt(racer.s, this.frame);
    racer.speed += (this.targetSpeed(racer) - racer.speed) * Math.min(1, dt * 1.6);
    // 碗壁越陡越把人往中心拉
    const slope = surfaceSlope(racer.x / frame.width);
    const pull = WALL_GRAVITY * Math.sin(slope) * Math.cos(slope) * Math.sign(racer.x);
    racer.vx += (steer * LATERAL_THRUST - LATERAL_DRAG * racer.vx - pull) * dt;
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

  /** 沿滑道前进；越过断道或终点线时做相应处理。返回 false 表示这一帧已经切换到别的状态 */
  private moveAlong(racer: Racer, dt: number): boolean {
    const before = racer.s;
    racer.s += racer.speed * dt;
    const kicker = this.track.path.kickerCrossed(before, racer.s);
    if (kicker) {
      this.launchKicker(racer, kicker);
      return false;
    }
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

  /** 真实飞行：抛物线 + 落点搜索；落到海面就算落水 */
  private flyStep(racer: Racer, dt: number, steer: number): void {
    const path = this.track.path;
    if (stepFlight(path, racer.air, steer, dt, racer.target) === 'landed') {
      this.land(racer);
      return;
    }
    // 空中的进度按最近的前方采样算，排名和进度条才跟得上
    const near = racer.target.nearIndex;
    if (near >= 0) racer.s = Math.max(racer.s, near * PATH_STEP);
    const air = racer.air;
    if (air.time > MAX_AIR_TIME) {
      // 这么久还落不到滑道上，后面基本也没戏了：加大重力让下坠快点结束
      const willLand = racer.isPlayer
        ? this.predicted || predictLanding(path, air, 0, this.predictedTarget, this.predictScratch)
        : predictLanding(path, air, 0, racer.target, this.predictScratch);
      if (!willLand) air.gravity = 4;
    }
    if (air.y <= SEA_LEVEL + 0.25 || air.time > 7) this.splash(racer);
  }

  /** 从沿口冲出去：真实的抛物线飞行 */
  private launchFromRim(racer: Racer, frame: TrackFrame): void {
    const sign = Math.sign(racer.x) || 1;
    racer.x = sign * RIM_X * frame.width;
    racer.launchS = racer.s;
    racer.shortcut = this.inShortcutZone(racer.s, sign) !== undefined;
    racer.mode = 'fly';
    rimLaunchVelocity(
      frame.tangent.x,
      frame.tangent.y,
      frame.tangent.z,
      frame.side.x,
      frame.side.z,
      sign,
      racer.speed,
      racer.vx,
      this.launchVelocity,
    );
    this.startFlight(
      racer,
      frame.point.x + frame.bankSide.x * racer.x + frame.bankUp.x * (RIM_HEIGHT + 0.3),
      frame.point.y + frame.bankSide.y * racer.x + frame.bankUp.y * (RIM_HEIGHT + 0.3),
      frame.point.z + frame.bankSide.z * racer.x + frame.bankUp.z * (RIM_HEIGHT + 0.3),
    );
    this.burst(racer, 18);
    if (racer.isPlayer) {
      this.sfx.play('jump', 0.75);
      this.showCallout(racer.shortcut ? '抄近道！' : '飞出滑道！', racer.shortcut ? 'gold' : 'pink', true);
    }
    this.countKnockout(racer);
  }

  /** 小跳途中冲出沿口：带着现有的高度和速度转成真实飞行 */
  private launchFromHop(racer: Racer, frame: TrackFrame): void {
    const sign = Math.sign(racer.x) || 1;
    racer.x = sign * RIM_X * frame.width;
    racer.launchS = racer.s;
    racer.shortcut = this.inShortcutZone(racer.s, sign) !== undefined;
    racer.mode = 'fly';
    racer.hopY = 0;
    const height = surfaceHeight(sign * RIM_X) + RIDE_LIFT + racer.hopY;
    this.launchVelocity.vx = frame.tangent.x * racer.speed + frame.side.x * racer.vx;
    this.launchVelocity.vy = frame.tangent.y * racer.speed + racer.hopVy;
    this.launchVelocity.vz = frame.tangent.z * racer.speed + frame.side.z * racer.vx;
    this.startFlight(
      racer,
      frame.point.x + frame.bankSide.x * racer.x + frame.bankUp.x * height,
      frame.point.y + frame.bankSide.y * racer.x + frame.bankUp.y * height,
      frame.point.z + frame.bankSide.z * racer.x + frame.bankUp.z * height,
    );
    if (racer.isPlayer) this.sfx.play('jump', 0.75);
    this.countKnockout(racer);
  }

  /** 在环口起跳区起跳：直接飞过整个螺旋环，落点只认出口直道 */
  private launchOverLoop(racer: Racer, zone: JumpZone): void {
    const path = this.track.path;
    const frame = this.track.frameAt(racer.s, this.frame);
    racer.launchS = racer.s;
    racer.shortcut = true;
    racer.mode = 'fly';
    const height = surfaceHeight(racer.x / frame.width) + RIDE_LIFT;
    // 沿出口直道的朝向起飞：环是 360°，入口直道和出口直道同向，横向偏移全程不变。
    // 用脚下的切线会因为高斯平滑的残余曲率偏几度，飞到两百米外就偏出落回区了。
    const guide = this.track.frameAt(path.pools[zone.loopIndex].from + 20, this.launchFrame);
    const horizontal = Math.hypot(guide.tangent.x, guide.tangent.z) || 1;
    this.launchVelocity.vx = (guide.tangent.x / horizontal) * racer.speed;
    this.launchVelocity.vy = guide.tangent.y * racer.speed + LOOP_JUMP_UP;
    this.launchVelocity.vz = (guide.tangent.z / horizontal) * racer.speed;
    this.startFlight(
      racer,
      frame.point.x + frame.bankSide.x * racer.x + frame.bankUp.x * height,
      frame.point.y + frame.bankSide.y * racer.x + frame.bankUp.y * height,
      frame.point.z + frame.bankSide.z * racer.x + frame.bankUp.z * height,
      Math.round(path.pools[zone.loopIndex].from / PATH_STEP),
    );
    if (racer.isPlayer) {
      this.sfx.play('jump', 0.8);
      this.showCallout('飞过螺旋环！', 'gold', true);
    }
  }

  /** 断道起跳：所有人都自动飞出去，速度有保底 */
  private launchKicker(racer: Racer, kicker: Kicker): void {
    racer.s = kicker.launch;
    racer.mode = 'fly';
    racer.hopY = 0;
    racer.shortcut = false;
    racer.speed = Math.max(racer.speed, KICKER_SPEED);
    // 落水回到跳台前面，重新冲一次
    racer.launchS = kicker.launch - RAMP_LENGTH - 4;
    const frame = this.track.frameAt(kicker.launch, this.frame);
    const lateral = THREE.MathUtils.clamp(racer.x, -3.2, 3.2);
    racer.x = lateral;
    const height = surfaceHeight(lateral / frame.width) + RIDE_LIFT;
    this.launchVelocity.vx = kicker.tx * racer.speed;
    this.launchVelocity.vy = kicker.ty * racer.speed;
    this.launchVelocity.vz = kicker.tz * racer.speed;
    this.startFlight(
      racer,
      frame.point.x + frame.bankSide.x * lateral + frame.bankUp.x * height,
      frame.point.y + frame.bankSide.y * lateral + frame.bankUp.y * height,
      frame.point.z + frame.bankSide.z * lateral + frame.bankUp.z * height,
    );
    this.burst(racer, 20);
    if (racer.isPlayer) {
      this.sfx.play('jump', 0.85);
      this.showCallout('飞跃！', 'blue', true);
    }
  }

  private startFlight(racer: Racer, x: number, y: number, z: number, fromIndex?: number): void {
    const air = racer.air;
    air.x = x;
    air.y = y;
    air.z = z;
    air.vx = this.launchVelocity.vx;
    air.vy = this.launchVelocity.vy;
    air.vz = this.launchVelocity.vz;
    air.time = 0;
    air.gravity = 1;
    const path = this.track.path;
    air.fromIndex = fromIndex ?? Math.min(path.count - 1, Math.round(racer.s / PATH_STEP) + 4);
    racer.target.index = -1;
    racer.target.nearIndex = Math.round(racer.s / PATH_STEP);
  }

  /** 落回滑道：沿着落点继续往下滑 */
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
    racer.x = target.lat * target.width;
    landingVelocity(path, index, racer.air, this.landing);
    racer.speed = THREE.MathUtils.clamp(this.landing.forward, BASE_SPEED * 0.8, BASE_SPEED * 1.25);
    racer.vx = THREE.MathUtils.clamp(this.landing.lateral / Math.max(0.5, Math.cos(path.banks[index])), -6, 6);
    racer.mode = 'ride';
    racer.hopY = 0;
    this.burst(racer, 20);
    if (racer.isPlayer) {
      this.sfx.play('splash', 0.55);
      if (racer.shortcut) {
        racer.shortcuts++;
        this.sfx.play('overtake', 0.6);
        this.showCallout(`抄近道！ +${SHORTCUT_BONUS}`, 'gold', true);
      } else {
        this.showCallout('回到滑道！', 'blue', true);
      }
    } else if (racer.shortcut) {
      racer.shortcuts++;
    }
  }

  /** 落水：从起飞点重新回到滑道 */
  private splash(racer: Racer): void {
    racer.mode = 'splash';
    racer.splashTimer = SPLASH_TIME;
    racer.hopY = 0;
    racer.plan = null;
    racer.wake.visible = false;
    racer.shadow.visible = false;
    const air = racer.air;
    this.spawnSplash(air.x, SEA_LEVEL + 0.1, air.z, 0, 7, 0, 34);
    if (racer.isPlayer) {
      this.sfx.play('splash', 0.9);
      this.showCallout('落水！回到滑道', 'pink', true);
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
    this.placeRacer(racer, this.elapsed);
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

  /** 这段里程、这一侧沿口，是不是某个螺旋环的抄近道区 */
  private inShortcutZone(s: number, side: number): ShortcutZone | undefined {
    return this.track.shortcutZones.find((zone) => s >= zone.from && s <= zone.to && zone.outer === side);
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

  /** AI：换道、偶尔跳跃；快到螺旋环时按本事决定要不要从外沿抄近道 */
  private updateAI(racer: Racer, dt: number): void {
    const path = this.track.path;
    for (let i = racer.planLoop + 1; i < path.loopStarts.length; i++) {
      const start = path.loopStarts[i];
      if (racer.s < start - 100) break;
      racer.planLoop = i;
      if (Math.random() >= racer.skill) continue;
      // 先站到外侧，起飞前按固定节奏满舵冲上沿口：从环前 12 米起飞，落点大致在环前 19–9 米起步，
      // 正好在抄近道区里（模拟验证过这里一定落到出口直道）
      racer.plan = { launchS: start - 12, outer: this.track.shortcutZones[i].outer };
      racer.laneTarget = this.track.shortcutZones[i].outer * 2;
    }

    racer.aiTimer -= dt;
    if (racer.aiTimer > 0 || racer.mode !== 'ride') return;
    racer.aiTimer = 1.3 + Math.random() * 1.7;
    racer.laneTarget = (Math.random() * 2 - 1) * 2.4;
    if (racer.plan) return;
    // 环口和断道附近不乱跳：那里要么会触发抄近道，要么马上要自动起跳
    const nearLoop = path.loopStarts.some((start) => racer.s > start - 110 && racer.s < start + 8);
    const nearKicker = path.kickers.some((kicker) => racer.s > kicker.launch - 60 && racer.s < kicker.launch + kicker.gap + 10);
    if (!nearLoop && !nearKicker && Math.random() < 0.24) this.jump(racer);
  }

  /** AI 的横向转向：朝目标位置开环控制；有抄近道计划时瞄准外侧沿口 */
  private botSteer(racer: Racer): number {
    const frame = this.track.frameAt(racer.s, this.aiFrame);
    let goal = racer.laneTarget;
    if (racer.plan) {
      const remain = racer.plan.launchS - racer.s;
      if (remain <= -3) racer.plan = null;
      // 提前 26 米开始往沿口打舵。瞄准沿口外 3 米，让推力一直加到冲过沿口，而不是在沿口前刹住
      else if (remain < 26) goal = racer.plan.outer * (RIM_X * frame.width + 3);
    }
    return THREE.MathUtils.clamp((goal - racer.x) * 1.1 - racer.vx * 0.3, -1, 1);
  }

  /** 快到螺旋环时告诉玩家这里可以抄近道 */
  private updateZoneHint(): void {
    const player = this.racers[0];
    const starts = this.track.path.loopStarts;
    if (this.hintLoop >= starts.length || player.s < starts[this.hintLoop] - 95 || this.ended) return;
    const outer = this.track.shortcutZones[this.hintLoop].outer > 0 ? '左' : '右';
    this.hintLoop++;
    this.showCallout(`抄近道：起跳，或冲上${outer}沿！`, 'blue');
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
   * 外缘才不会插进两侧的墙里（以前是固定高度平放，一往边上走就穿模）。
   */
  private placeRacer(racer: Racer, time: number): void {
    const player = this.racers[0];
    // 追尾镜头里，卡在玩家和镜头之间的对手会糊在镜头前，直接藏起来
    const behind = !racer.isPlayer && player.s - racer.s > 2 && player.s - racer.s < 17;

    if (racer.mode === 'fly') {
      const air = racer.air;
      racer.model.visible = !behind;
      racer.model.position.set(air.x, air.y, air.z);
      // 朝飞行方向，鼻子跟着竖直速度起伏
      const horizontal = Math.hypot(air.vx, air.vz);
      const pitch = -Math.atan2(air.vy, Math.max(0.001, horizontal)) * 0.55;
      racer.model.rotation.set(pitch, Math.atan2(air.vx, air.vz), 0, 'YXZ');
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
    const height = surface + RIDE_LIFT + bob + racer.hopY;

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
    racer.model.quaternion.setFromRotationMatrix(this.basis);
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
    this.wakeBasis.makeBasis(frame.tangent, this.groundSide, this.groundNormal);
    racer.shadow.quaternion.setFromRotationMatrix(this.wakeBasis);
    racer.shadow.visible = !behind && racer.coast < 0.6;
    racer.shadow.scale.setScalar(hopping ? 1.05 : 1.45);
  }

  /** 落点光圈和光柱：这次飞行按当前转向会落到的位置；落不回滑道时隐藏 */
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
    const lateral = target.lat * target.width;
    const surface = surfaceHeight(target.lat);
    const point = reticle.position
      .copy(frame.point)
      .addScaledVector(frame.bankSide, lateral)
      .addScaledVector(frame.bankUp, surface + 0.14);
    this.basis.makeBasis(frame.tangent, frame.bankSide, frame.bankUp);
    reticle.quaternion.setFromRotationMatrix(this.basis);
    reticle.scale.setScalar(1 + Math.sin(time * 9) * 0.1);
    reticle.visible = true;
    beam.position.copy(point).addScaledVector(frame.bankUp, 4.6);
    beam.quaternion.copy(reticle.quaternion);
    beam.rotateX(Math.PI / 2);
    beam.visible = true;
  }

  /** 追尾镜头：贴着滑道时朝滑道前方，腾空时朝飞行方向并拉远，好看到下面的落点 */
  private updateCamera(dt: number): void {
    const player = this.racers[0];
    const flying = player.mode === 'fly';
    const focus = player.model.position;
    const portrait = this.camera.aspect < 1;
    if (flying) {
      const horizontal = Math.hypot(player.air.vx, player.air.vz) || 1;
      this.forwardGoal.set(player.air.vx / horizontal, 0, player.air.vz / horizontal);
      this.camUpGoal.copy(this.worldUp);
      const distance = portrait ? 15 : 17;
      this.cameraGoal.copy(focus).addScaledVector(this.forwardGoal, -distance);
      this.cameraGoal.y = focus.y + (portrait ? 6.5 : 7.5);
    } else {
      this.track.frameAt(player.s, this.frame);
      this.forwardGoal.set(this.frame.tangent.x, 0, this.frame.tangent.z).normalize();
      // 镜头跟着滑道稍微侧倾：外侧高、内侧低，能感觉到压弯
      this.camUpGoal.copy(this.worldUp).multiplyScalar(0.7).addScaledVector(this.frame.bankUp, 0.3).normalize();
      // 镜头挂在身后十几米那段滑道的正上方：再怎么大倾角、急的弯，它都在碗的上方，
      // 不会被外墙挡在镜头和选手之间（挂在切线延长线上就会）。
      const height = portrait ? 5.8 : 6.4;
      this.track.frameAt(Math.max(0, player.s - (portrait ? 10.5 : 12)), this.cameraFrame);
      this.cameraGoal
        .copy(this.cameraFrame.point)
        .addScaledVector(this.cameraFrame.bankSide, THREE.MathUtils.clamp(player.x * 0.5, -2.2, 2.2))
        .addScaledVector(this.worldUp, height * 0.45)
        .addScaledVector(this.cameraFrame.bankUp, height * 0.55);
    }
    this.forward.lerp(this.forwardGoal, 1 - Math.exp(-dt * (flying ? 2.6 : 7)));
    this.forward.y = 0;
    this.forward.normalize();
    this.camUp.lerp(this.camUpGoal, 1 - Math.exp(-dt * 4)).normalize();

    this.camera.position.lerp(this.cameraGoal, 1 - Math.exp(-dt * (flying ? 6 : 9)));
    if (flying) {
      // 竖直方向跟得更紧，下坠时选手不会跑出画面
      this.camera.position.y += (this.cameraGoal.y - this.camera.position.y) * (1 - Math.exp(-dt * 4));
    }

    this.lookAt.copy(focus).addScaledVector(this.forward, portrait ? 10 : 12);
    this.lookAt.y += flying ? -2.5 : 1.6;
    this.camera.up.copy(this.camUp);
    this.camera.lookAt(this.lookAt);
    this.scenery?.follow(this.camera.position);
  }

  private snapCamera(): void {
    const player = this.racers[0];
    const portrait = this.camera.aspect < 1;
    this.track.frameAt(player.s, this.frame);
    this.forward.set(this.frame.tangent.x, 0, this.frame.tangent.z).normalize();
    this.forwardGoal.copy(this.forward);
    this.camUp.copy(this.worldUp).multiplyScalar(0.7).addScaledVector(this.frame.bankUp, 0.3).normalize();
    this.camUpGoal.copy(this.camUp);
    const height = portrait ? 5.8 : 6.4;
    this.track.frameAt(Math.max(0, player.s - (portrait ? 10.5 : 12)), this.cameraFrame);
    this.camera.position
      .copy(this.cameraFrame.point)
      .addScaledVector(this.cameraFrame.bankSide, THREE.MathUtils.clamp(player.x * 0.5, -2.2, 2.2))
      .addScaledVector(this.worldUp, height * 0.45)
      .addScaledVector(this.cameraFrame.bankUp, height * 0.55);
    this.lookAt.copy(player.model.position).addScaledVector(this.forward, portrait ? 10 : 12);
    this.lookAt.y += 1.6;
    this.camera.up.copy(this.camUp);
    this.camera.lookAt(this.lookAt);
    this.scenery?.follow(this.camera.position);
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

    // 飞行中直接告诉玩家能不能落回、往哪边拉
    const flying = player.mode === 'fly' && !player.finished;
    this.airHint.classList.toggle('is-visible', flying);
    if (!flying) return;
    if (this.predicted) {
      this.airHint.dataset.tone = 'ok';
      this.airHint.textContent = player.shortcut ? '抄近道！落点在前方滑道' : '稳了！马上落回滑道';
    } else if (player.air.time > MAX_AIR_TIME) {
      this.airHint.dataset.tone = 'lost';
      this.airHint.textContent = '落不回滑道了…';
    } else {
      this.airHint.dataset.tone = 'warn';
      const arrow = player.target.nearLat < 0 ? '←' : '→';
      const action = window.matchMedia('(pointer: coarse)').matches ? '拖动' : '转向';
      this.airHint.textContent = `${arrow} 往滑道方向${action}！`;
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
