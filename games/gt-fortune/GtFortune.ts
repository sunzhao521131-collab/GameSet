import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import { CarFactory, type CarVisual } from './Cars';
import { Hud, type GatePreview } from './Hud';
import {
  CARS,
  LANE_X,
  PLAYER_LIMIT,
  RUN_LENGTH,
  UPGRADES,
  applyGate,
  carById,
  formatCash,
  loadMeta,
  makeRunPlan,
  mapById,
  nextUpgradeCost,
  prizeFor,
  roundMoney,
  runSpeed,
  saveMeta,
  startBounty,
  steerSpeed,
  trafficSpeed,
  type CarDef,
  type MapId,
  type Meta,
  type RunPlan,
  type UpgradeKey,
} from './Rules';
import { PointerSteer } from './PointerSteer';
import { Sfx } from './Sfx';
import { Track } from './Track';

/** 头几局在画面下方提示触屏转向怎么点 */
const HINT_RUNS = 3;
/** 最外侧车道中心：指针转向最远到这里 */
const LANE_EDGE = LANE_X[LANE_X.length - 1];

type Phase = 'garage' | 'run' | 'finish';

interface TrafficView {
  distance: number;
  x: number;
  speed: number;
  hit: boolean;
  active: boolean;
  group: THREE.Group;
}

/** 找到身价对应的最高档车；不会低于当前驾驶的车 */
function tierFor(bounty: number, minTier: number): CarDef {
  let best = CARS[Math.min(Math.max(minTier, 1), CARS.length) - 1];
  for (const car of CARS) {
    if (car.baseValue <= bounty && car.tier > best.tier) best = car;
  }
  return best;
}

/**
 * 超跑发财记：黄昏公路上的算术跑酷 + 车库收藏。
 * 一局的流程：车库 → 1500 米跑酷（门 / 钞票 / 车流）→ 终点转盘 → 外壳结算 → 车库处理战利品。
 */
export class GtFortune implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1700);
  /** 终点收尾 1.7 秒，让转盘和横幅播完 */
  readonly outro = 1.7;

  private readonly ctx: GameContext;
  private track: Track;
  private readonly carFactory = new CarFactory();
  private readonly hud: Hud;
  private readonly sfx = new Sfx();
  private readonly carHolder = new THREE.Group();
  private readonly carVisuals = new Map<string, CarVisual>();
  private readonly trafficPool: { kind: 'van' | 'truck'; visual: CarVisual }[] = [];
  private readonly traffic: TrafficView[] = [];
  private readonly pointerSteer: PointerSteer;
  private readonly lookAt = new THREE.Vector3();
  private envTexture: THREE.Texture | null = null;
  private readonly underglowTexture: THREE.Texture;
  private readonly underglowMaterial: THREE.MeshBasicMaterial;
  private readonly underglowGeometry: THREE.PlaneGeometry;

  private meta: Meta;
  private phase: Phase = 'garage';
  private selectedCar: CarDef = CARS[0];
  private evolvedCar: CarDef = CARS[0];
  private activeVisual: CarVisual | null = null;
  private plan: RunPlan | null = null;
  private distance = 0;
  private bounty = 0;
  private runCash = 0;
  private speed = 0;
  private targetX = 0;
  private currentX = 0;
  private readonly applied = new Set<number>();
  private invulnerable = 0;
  private slowTimer = 0;
  private railCooldown = 0;
  /** 这一帧车顶着护栏还在往外走 */
  private railPush = false;
  private shake = 0;
  private finishTime = 0;
  private lastFov = 0;
  private yaw = 0;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.meta = loadMeta();
    this.selectedCar = carById(this.meta.selected);
    this.evolvedCar = this.selectedCar;

    this.track = new Track(this.scene, mapById(this.meta.map));
    this.scene.add(this.carHolder);
    this.buildEnvironment();

    this.underglowTexture = this.makeUnderglowTexture();
    this.underglowGeometry = new THREE.PlaneGeometry(2.4, 4.6);
    this.underglowMaterial = new THREE.MeshBasicMaterial({
      map: this.underglowTexture,
      color: 0x35e0ff,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const underglow = new THREE.Mesh(this.underglowGeometry, this.underglowMaterial);
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = 0.045;
    underglow.renderOrder = 2;
    this.carHolder.add(underglow);

    this.hud = new Hud(ctx.hud);
    this.hud.onPickCar = (id) => this.pickCar(id);
    this.hud.onPickMap = (id) => this.pickMap(id);
    this.hud.onUpgrade = (key) => this.buyUpgrade(key);
    this.hud.onGo = () => this.startRun();
    this.hud.onSellPrize = () => this.resolvePrize(false);
    this.hud.onKeepPrize = () => this.resolvePrize(true);

    this.pointerSteer = new PointerSteer(ctx.canvas);
    this.pointerSteer.onActivity = (side) => this.hud.setSteer(side);

    ctx.on('resize', () => this.frameCamera(0));
    this.frameCamera(0);
  }

  /** 用黄昏天空生成一张环境贴图，让车漆、轮毂、玻璃有反射和高光 */
  private buildEnvironment(): void {
    const envScene = new THREE.Scene();
    const skyGeometry = new THREE.SphereGeometry(50, 24, 16);
    const skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x7ec8f5).convertSRGBToLinear() },
        midColor: { value: new THREE.Color(0xc9e9fb).convertSRGBToLinear() },
        botColor: { value: new THREE.Color(0xffe4b8).convertSRGBToLinear() },
        sunColor: { value: new THREE.Color(0xfff6d2).convertSRGBToLinear() },
        sunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'varying vec3 vDir; uniform vec3 topColor; uniform vec3 midColor; uniform vec3 botColor; uniform vec3 sunColor; uniform vec3 sunDir;' +
        'void main() { vec3 d = normalize(vDir); float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);' +
        'vec3 c = mix(botColor, midColor, smoothstep(0.0, 0.52, h)); c = mix(c, topColor, smoothstep(0.5, 1.0, h));' +
        'float sun = pow(clamp(dot(d, sunDir), 0.0, 1.0), 220.0);' +
        'gl_FragColor = vec4(c + sunColor * sun * 9.0, 1.0); }',
    });
    envScene.add(new THREE.Mesh(skyGeometry, skyMaterial));
    const pmrem = new THREE.PMREMGenerator(this.ctx.renderer);
    const target = pmrem.fromScene(envScene, 0.03);
    this.envTexture = target.texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.8;
    pmrem.dispose();
    skyGeometry.dispose();
    skyMaterial.dispose();
  }

  /** 车底光晕贴图 */
  private makeUnderglowTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
      gradient.addColorStop(0.45, 'rgba(255,255,255,0.4)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /** 加载车模；失败时使用代码几何替身，游戏照常能玩 */
  async load(): Promise<void> {
    await this.carFactory.load();
    for (let i = 0; i < 14; i++) {
      const visual = this.carFactory.createTraffic('van', 0x3b5f8a);
      visual.group.visible = false;
      this.scene.add(visual.group);
      this.trafficPool.push({ kind: 'van', visual });
    }
    for (let i = 0; i < 6; i++) {
      const visual = this.carFactory.createTraffic('truck', 0x8a4a3b);
      visual.group.visible = false;
      this.scene.add(visual.group);
      this.trafficPool.push({ kind: 'truck', visual });
    }
    this.showVisual(this.selectedCar.id);
    this.track.enterGarage();
    this.frameCamera(0);
  }

  onStart(): void {
    this.meta = loadMeta();
    this.selectedCar = carById(this.meta.selected);
    this.evolvedCar = this.selectedCar;
    this.phase = 'garage';
    this.plan = null;
    this.distance = 0;
    this.bounty = 0;
    this.runCash = 0;
    this.speed = 0;
    this.currentX = 0;
    this.targetX = 0;
    this.applied.clear();
    this.invulnerable = 0;
    this.slowTimer = 0;
    this.railCooldown = 0;
    this.shake = 0;
    this.finishTime = 0;
    this.pointerSteer.reset();
    this.hideRunContent();
    this.track.enterGarage();
    this.showVisual(this.selectedCar.id);
    this.carHolder.position.set(0, 0.38, 0);
    this.carHolder.rotation.set(0, 0, 0);
    this.hud.showGarage(this.meta, this.ctx.best, this.selectedCar);
    this.sfx.stopEngine();
    this.ctx.setScore(0);
    this.frameCamera(0);
  }

  update(dt: number, time: number): void {
    if (this.phase === 'garage') {
      this.track.update(dt, time, 0, true);
      this.carHolder.position.set(0, 0.38, 0);
      this.carHolder.rotation.set(0, this.track.startTurntable.rotation.y, 0);
      this.frameCamera(time);
      this.track.follow(0, 0);
      return;
    }
    if (this.phase === 'run') {
      this.updateRun(dt, time);
      return;
    }
    this.updateFinish(dt);
  }

  onPause(): void {
    this.sfx.pauseEngine();
    this.pointerSteer.reset();
  }

  onResume(): void {
    this.pointerSteer.reset();
    if (this.phase === 'run') this.sfx.startEngine();
  }

  onEnd(): void {
    this.sfx.stopEngine();
    this.hud.setPreview([]);
  }

  dispose(): void {
    this.sfx.dispose();
    this.pointerSteer.dispose();
    this.hud.dispose();
    this.track.dispose();
    this.carFactory.dispose();
    this.envTexture?.dispose();
    this.envTexture = null;
    this.underglowTexture.dispose();
    this.underglowMaterial.dispose();
    this.underglowGeometry.dispose();
    this.scene.clear();
  }

  // ---------- 车库 ----------

  private pickCar(id: string): void {
    if (!this.meta.owned.includes(id) || id === this.meta.selected) return;
    this.meta.selected = id;
    saveMeta(this.meta);
    this.selectedCar = carById(id);
    this.evolvedCar = this.selectedCar;
    this.showVisual(id);
    this.sfx.play('click');
    this.hud.showGarage(this.meta, this.ctx.best, this.selectedCar);
  }

  /** 车库里换地图：重建场景（只换视觉，不动路书和存档里的其它字段） */
  private pickMap(id: MapId): void {
    if (this.meta.map === id || this.phase !== 'garage') return;
    this.meta.map = id;
    saveMeta(this.meta);
    this.track.dispose();
    this.track = new Track(this.scene, mapById(id));
    // 旧场景从场景树里移走后，太阳阴影目标要重新跟着车库镜头
    this.track.enterGarage();
    this.track.follow(0, 0);
    this.hud.showGarage(this.meta, this.ctx.best, this.selectedCar);
    this.sfx.play('click');
  }

  private buyUpgrade(key: UpgradeKey): void {
    const upgrade = UPGRADES.find((item) => item.key === key);
    if (!upgrade) return;
    const cost = nextUpgradeCost(this.meta, upgrade);
    if (cost === null) return;
    if (this.meta.cash < cost) {
      this.hud.toast(`还差 ${formatCash(cost - this.meta.cash)} 现金`);
      return;
    }
    this.meta.cash -= cost;
    this.meta.upgrades[key] = Math.min(upgrade.costs.length, this.meta.upgrades[key] + 1);
    saveMeta(this.meta);
    this.sfx.play('click');
    this.hud.showGarage(this.meta, this.ctx.best, this.selectedCar);
  }

  private resolvePrize(keep: boolean): void {
    const pending = this.meta.pendingPrize;
    if (!pending) return;
    const prize = carById(pending.carId);
    if (keep && !this.meta.owned.includes(prize.id)) {
      this.meta.owned.push(prize.id);
      this.meta.selected = prize.id;
      this.selectedCar = prize;
      this.evolvedCar = prize;
      this.showVisual(prize.id);
      this.hud.toast(`已收藏 ${prize.name}`);
      this.sfx.play('evolve');
    } else {
      this.meta.cash += pending.bounty;
      this.hud.toast(`+${formatCash(pending.bounty)} 现金`);
      this.sfx.play('pickup');
    }
    this.meta.pendingPrize = null;
    saveMeta(this.meta);
    this.hud.showGarage(this.meta, this.ctx.best, this.selectedCar);
  }

  private startRun(): void {
    if (this.phase !== 'garage' || this.meta.pendingPrize) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const car = this.selectedCar;
    const level = this.meta.runs + 1;
    this.plan = makeRunPlan(level, car.baseValue);
    this.track.reset(this.plan);
    this.resetTraffic(this.plan);
    this.distance = 0;
    this.bounty = startBounty(car, this.meta);
    this.runCash = 0;
    this.speed = 0;
    this.currentX = LANE_X[2];
    this.targetX = LANE_X[2];
    this.applied.clear();
    this.invulnerable = 0;
    this.slowTimer = 0;
    this.railCooldown = 0;
    this.shake = 0;
    this.finishTime = 0;
    this.yaw = 0;
    this.evolvedCar = car;
    this.showVisual(car.id);
    this.track.leaveGarage();
    this.carHolder.position.set(this.currentX, 0, 0);
    this.carHolder.rotation.set(0, 0, 0);
    // 车库里点在车身上的那一下不该带进赛道
    this.pointerSteer.reset();
    this.phase = 'run';
    const touchUi = window.matchMedia('(hover: none) and (pointer: coarse)').matches || this.pointerSteer.touchSeen;
    this.hud.startRun(level, car, this.meta.cash, touchUi, this.meta.runs < HINT_RUNS);
    this.hud.setPreview([]);
    this.hud.pop('出发！', 'good');
    this.ctx.setScore(this.bounty);
    this.sfx.startEngine();
    this.sfx.setEnginePitch(0.2);
    this.frameCamera(0);
  }

  // ---------- 跑酷 ----------

  private updateRun(dt: number, time: number): void {
    const car = this.selectedCar;
    const level = this.meta.runs + 1;
    const targetSpeed = runSpeed(car, this.meta) * (this.slowTimer > 0 ? 0.7 : 1);
    const accelerate = this.speed < targetSpeed ? 9 : 15;
    this.speed += THREE.MathUtils.clamp(targetSpeed - this.speed, -accelerate * dt, accelerate * dt);
    const previous = this.distance;
    this.distance = Math.min(RUN_LENGTH, this.distance + this.speed * dt);
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.railCooldown = Math.max(0, this.railCooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);

    this.steer(dt);
    this.collectGates(previous);
    this.collectPickups(previous);
    this.updateTraffic(dt);
    this.checkRail();

    const tier = tierFor(this.bounty, car.tier);
    if (tier.id !== this.evolvedCar.id) {
      const evolvedUp = tier.tier > this.evolvedCar.tier;
      this.evolvedCar = tier;
      this.showVisual(tier.id);
      if (evolvedUp) {
        this.hud.pop(`进化 · ${tier.name}`, 'good');
        this.sfx.play('evolve');
      }
    }

    this.hud.setRun(level, this.distance, this.bounty, this.meta.cash + this.runCash, this.evolvedCar.name);
    this.updateGatePreview();
    this.updateCameraForRun();
    this.track.update(dt, time, this.distance, false);
    this.track.follow(this.currentX, -this.distance);
    this.spinWheels(dt);
    this.ctx.setScore(Math.floor(this.bounty));

    if (this.distance >= RUN_LENGTH) this.finishRun();
  }

  private steer(dt: number): void {
    const { input } = this.ctx;
    const steer = steerSpeed(this.meta);
    // 指针优先：轻点换道、按住持续转向、拖动跟手，最远到外侧车道中心（再往外只有护栏）；
    // 没有指针输入时用键盘
    const steered = this.pointerSteer.apply(dt, this.targetX, steer, LANE_EDGE);
    if (steered !== null) {
      this.targetX = steered;
    } else {
      const axis = input.axisX();
      if (axis !== 0) {
        this.targetX = THREE.MathUtils.clamp(this.targetX + axis * steer * dt, -PLAYER_LIMIT, PLAYER_LIMIT);
      }
    }
    const previousX = this.currentX;
    const step = steer * 1.35 * dt;
    this.currentX += THREE.MathUtils.clamp(this.targetX - this.currentX, -step, step);
    this.currentX = THREE.MathUtils.clamp(this.currentX, -PLAYER_LIMIT, PLAYER_LIMIT);
    const lateral = dt > 0 ? (this.currentX - previousX) / dt : 0;
    // 这一帧是不是顶着护栏还在往外走：只有这种接触才刮蹭，停在护栏边不算
    this.railPush = Math.abs(this.currentX) >= PLAYER_LIMIT - 0.02 && lateral * Math.sign(this.currentX) > 0.01;
    const lean = THREE.MathUtils.clamp(lateral / steer, -1, 1);
    this.yaw += (lean * 0.13 - this.yaw) * Math.min(1, dt * 9);
    this.carHolder.position.set(this.currentX, 0, -this.distance);
    this.carHolder.rotation.set(0, -this.yaw * 0.42, -this.yaw);
  }

  private collectGates(previous: number): void {
    if (!this.plan) return;
    for (const gate of this.track.gates) {
      if (!gate.active || this.applied.has(gate.planIndex)) continue;
      if (gate.distance <= previous || gate.distance > this.distance) continue;
      if (Math.abs(this.currentX - gate.x) > gate.halfWidth) continue;
      this.applied.add(gate.planIndex);
      const op = gate.op;
      const before = this.bounty;
      this.bounty = applyGate(this.bounty, op);
      this.track.flashGate(gate);
      this.sfx.play(op.tone === 'good' ? 'gateGood' : 'gateBad');
      this.hud.pop(`${op.label}  ${formatCash(before)} → ${formatCash(this.bounty)}`, op.tone);
    }
  }

  private collectPickups(previous: number): void {
    for (const pickup of this.track.pickups) {
      if (!pickup.active) continue;
      if (pickup.distance <= previous || pickup.distance > this.distance) continue;
      if (Math.abs(this.currentX - pickup.x) > 1.45) continue;
      pickup.active = false;
      pickup.group.visible = false;
      const cash = Math.max(200, roundMoney(this.bounty * 0.005));
      this.runCash += cash;
      this.hud.pop(`+${formatCash(cash)} 现金`, 'cash');
      this.sfx.play('pickup');
    }
  }

  private resetTraffic(plan: RunPlan): void {
    for (const item of this.trafficPool) item.visual.group.visible = false;
    this.traffic.length = 0;
    const used = new Set<number>();
    const playerSpeed = runSpeed(this.selectedCar, this.meta);
    plan.traffic.forEach((item) => {
      let slot = -1;
      for (let i = 0; i < this.trafficPool.length; i++) {
        if (used.has(i)) continue;
        if (this.trafficPool[i].kind === item.kind) {
          slot = i;
          break;
        }
      }
      if (slot < 0) {
        for (let i = 0; i < this.trafficPool.length; i++) {
          if (!used.has(i)) {
            slot = i;
            break;
          }
        }
      }
      if (slot < 0) return;
      used.add(slot);
      const pool = this.trafficPool[slot];
      pool.visual.group.visible = true;
      pool.visual.group.position.set(LANE_X[item.lane] ?? 0, 0, -item.distance);
      this.traffic.push({
        distance: item.distance,
        x: LANE_X[item.lane] ?? 0,
        speed: trafficSpeed(item, playerSpeed),
        hit: false,
        active: true,
        group: pool.visual.group,
      });
    });
  }

  private updateTraffic(dt: number): void {
    for (const item of this.traffic) {
      if (!item.active) continue;
      item.distance += item.speed * dt;
      item.group.position.z = -item.distance;
      const ahead = item.distance - this.distance;
      item.group.visible = ahead < 330 && ahead > -35;
      if (!item.hit && this.invulnerable <= 0 && Math.abs(ahead) < 3.1 && Math.abs(this.currentX - item.x) < 1.55) {
        item.hit = true;
        this.takeHit(0.92, '撞击 −8%', 1);
      }
      if (ahead < -35) {
        item.active = false;
        item.group.visible = false;
      }
    }
  }

  private checkRail(): void {
    if (!this.railPush || this.railCooldown > 0) return;
    // 被顶回车道后目标跟着回来：这次接触只刮一次，松开方向键后不会接着刮
    this.railCooldown = 1.4;
    this.takeHit(0.94, '刮蹭 −6%', 0.55);
    this.currentX = THREE.MathUtils.clamp(this.currentX, -PLAYER_LIMIT + 0.15, PLAYER_LIMIT - 0.15);
    this.targetX = this.currentX;
  }

  private takeHit(factor: number, text: string, shake: number): void {
    this.bounty = Math.max(100, roundMoney(this.bounty * factor));
    this.slowTimer = 1.15;
    this.invulnerable = 0.85;
    this.shake = Math.max(this.shake, shake);
    this.sfx.play('crash');
    this.hud.pop(text, 'bad');
  }

  private updateGatePreview(): void {
    if (!this.plan || this.distance < 30) {
      this.hud.setPreview([]);
      return;
    }
    const next = this.plan.gates.find((gate) => gate.distance > this.distance - 2);
    if (!next || next.distance - this.distance > 150) {
      this.hud.setPreview([]);
      return;
    }
    const items: GatePreview[] = [];
    if (next.wide) {
      items.push({
        side: 'wide',
        op: next.opA.label,
        result: formatCash(applyGate(this.bounty, next.opA)),
        tone: next.opA.tone,
      });
    } else {
      items.push({
        side: 'left',
        op: next.opA.label,
        result: formatCash(applyGate(this.bounty, next.opA)),
        tone: next.opA.tone,
      });
      if (next.opB) {
        items.push({
          side: 'right',
          op: next.opB.label,
          result: formatCash(applyGate(this.bounty, next.opB)),
          tone: next.opB.tone,
        });
      }
    }
    this.hud.setPreview(items);
  }

  private spinWheels(dt: number): void {
    if (!this.activeVisual) return;
    const spin = (this.speed / 0.38) * dt;
    for (const wheel of this.activeVisual.wheels) wheel.rotation.x -= spin;
  }

  private updateCameraForRun(): void {
    const { width, height } = this.ctx.size;
    const portrait = width > 0 && height > width;
    const ratio = THREE.MathUtils.clamp(
      this.speed / Math.max(1, runSpeed(this.selectedCar, this.meta)),
      0,
      1.25,
    );
    const compact = !portrait && height <= 540;
    const back = portrait ? 11.8 : compact ? 8.2 : 8.8;
    const camHeight = portrait ? 6.2 : compact ? 3.7 : 4.3;
    const ahead = portrait ? 22 : compact ? 23 : 26;
    const shake = this.shake * this.shake;
    const targetFov = (portrait ? 72 : compact ? 54 : 60) + ratio * 5;
    if (Math.abs(targetFov - this.lastFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
      this.lastFov = targetFov;
    }
    this.camera.position.set(
      this.currentX * 0.72 + (Math.random() - 0.5) * shake * 0.8,
      camHeight + (Math.random() - 0.5) * shake * 0.5,
      -this.distance + back,
    );
    this.lookAt.set(this.currentX * 0.8, 1.1 + (Math.random() - 0.5) * shake * 0.3, -this.distance - ahead);
    this.camera.lookAt(this.lookAt);
    this.camera.updateMatrixWorld();
  }

  private updateFinish(dt: number): void {
    this.finishTime += dt;
    this.track.update(dt, this.finishTime, RUN_LENGTH, false);
    this.track.follow(0, -RUN_LENGTH);
    const carZ = -RUN_LENGTH;
    this.carHolder.position.set(0, 0.38, carZ);
    this.carHolder.rotation.set(0, this.track.finishTurntable.rotation.y, 0);
    const angle = this.finishTime * 0.55 + 0.6;
    const radius = 9.2;
    this.camera.position.set(Math.sin(angle) * radius, 3.3, carZ + Math.cos(angle) * radius);
    this.lookAt.set(0, 0.9, carZ);
    this.camera.lookAt(this.lookAt);
    this.camera.updateMatrixWorld();
  }

  private finishRun(): void {
    if (this.phase !== 'run') return;
    this.phase = 'finish';
    this.finishTime = 0;
    this.pointerSteer.reset();
    this.hud.setPreview([]);
    // 终点镜头会绕着车转，赛道上的车流必须先藏掉，否则卡车会挡住结算画面
    for (const item of this.traffic) {
      item.active = false;
      item.group.visible = false;
    }
    this.sfx.stopEngine();
    this.sfx.play('finish');
    const bounty = Math.max(100, Math.round(this.bounty));
    this.bounty = bounty;
    const prize = prizeFor(bounty, this.selectedCar.tier, this.meta.owned);
    this.meta.runs += 1;
    this.meta.cash += this.runCash;
    this.runCash = 0;
    if (prize) {
      this.meta.pendingPrize = { carId: prize.id, bounty };
    } else {
      this.meta.cash += bounty;
    }
    saveMeta(this.meta);
    this.evolvedCar = tierFor(bounty, this.selectedCar.tier);
    this.showVisual(this.evolvedCar.id);
    this.hud.showFinish(bounty, prize, bounty);
    this.hud.setRun(this.meta.runs, RUN_LENGTH, bounty, this.meta.cash, this.evolvedCar.name);
    this.carHolder.position.set(0, 0.38, -RUN_LENGTH);
    this.carHolder.rotation.set(0, 0, 0);
    this.ctx.setScore(bounty);
    this.ctx.end();
  }

  // ---------- 视觉与相机 ----------

  private showVisual(carId: string): void {
    let visual = this.carVisuals.get(carId);
    if (!visual) {
      visual = this.carFactory.createCar(carById(carId));
      this.carVisuals.set(carId, visual);
      visual.group.visible = false;
    }
    if (this.activeVisual && this.activeVisual !== visual) {
      this.carHolder.remove(this.activeVisual.group);
      this.activeVisual.group.visible = false;
    }
    visual.group.visible = true;
    if (visual.group.parent !== this.carHolder) this.carHolder.add(visual.group);
    this.activeVisual = visual;
  }

  private hideRunContent(): void {
    this.track.reset({ gates: [], pickups: [], traffic: [] });
    for (const item of this.trafficPool) item.visual.group.visible = false;
    this.traffic.length = 0;
    this.hud.setPreview([]);
  }

  private frameCamera(time: number): void {
    const { width, height } = this.ctx.size;
    const portrait = width > 0 && height > width;
    const compact = !portrait && height <= 540;
    if (this.phase === 'garage') {
      const angle = Math.sin(time * 0.22) * 0.16;
      if (portrait) {
        this.camera.position.set(Math.sin(angle) * 14.5, 3.6, Math.cos(angle) * 14.5);
        this.lookAt.set(0, -0.5, 0);
        this.camera.fov = 52;
      } else if (compact) {
        // 手机横屏：车放左边，右边留给车库面板
        this.camera.position.set(1.6 + Math.sin(angle) * 1.2, 3.1, 12.8);
        this.lookAt.set(6.2, -0.4, 0);
        this.camera.fov = 52;
      } else {
        this.camera.position.set(Math.sin(angle) * 8.6, 2.6, Math.cos(angle) * 8.6);
        this.lookAt.set(0.35, -0.35, 0);
        this.camera.fov = 50;
      }
      this.lastFov = this.camera.fov;
      this.camera.lookAt(this.lookAt);
      this.camera.updateProjectionMatrix();
    } else if (this.phase === 'run') {
      this.updateCameraForRun();
    }
  }
}
