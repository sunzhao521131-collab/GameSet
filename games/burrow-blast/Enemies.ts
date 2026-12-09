import * as THREE from 'three';
import { ENEMIES, RULES, layerHpScale, layerSpeedScale, type EnemyKind } from './Rules';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Sfx } from './Sfx';
import { cloneModel, collectMaterials, loadModel } from './ModelLoader';

/** Forma 模型：每种敌人的 GLB、缩放、竖直偏移（模型原点不一定在碰撞中心） */
const MODELS: Record<EnemyKind, { file: string; scale: number; offsetY: number }> = {
  bat: { file: 'bat', scale: 0.72, offsetY: 0 },
  grub: { file: 'grub', scale: 0.56, offsetY: -0.24 },
  worm: { file: 'worm', scale: 0.44, offsetY: 0 },
  spitter: { file: 'spitter', scale: 0.62, offsetY: -0.42 },
  turret: { file: 'turret', scale: 0.86, offsetY: -0.44 },
};

/** 开局预载所有敌人模型：第一次刷怪时不至于先闪一下占位几何 */
export function preloadEnemyModels(): void {
  for (const spec of Object.values(MODELS)) {
    const url = new URL(`./models/out/${spec.file}.glb`, import.meta.url).href;
    void loadModel(url).catch(() => undefined);
  }
}

export interface EnemyWorld {
  readonly cave: Cave;
  readonly fx: Fx;
  readonly sfx: Sfx;
  readonly player: { x: number; y: number; hurt(amount: number, fromX?: number, fromY?: number): boolean; readonly alive: boolean };
  spawnEnemyBullet(x: number, y: number, dx: number, dy: number, speed: number): void;
}

const PALETTE: Record<EnemyKind, { body: number; accent: number }> = {
  bat: { body: 0x6b6f8f, accent: 0xd9d3e6 },
  grub: { body: 0x7d5a3c, accent: 0xe0b070 },
  worm: { body: 0x9a5a6b, accent: 0xffd0a0 },
  spitter: { body: 0x4f8f6a, accent: 0xd8ff9a },
  turret: { body: 0x6a3f7a, accent: 0xff8adf },
};

export class Enemy {
  readonly kind: EnemyKind;
  readonly group = new THREE.Group();
  readonly radius: number;
  readonly maxHp: number;
  hp: number;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  dead = false;

  private readonly speed: number;
  private readonly touch: number;
  private phase = Math.random() * Math.PI * 2;
  private timer = 0;
  private digTimer = 0;
  private onGroundRecently = false;
  private wake = 1.0;
  slowTimer = 0;
  /** 调试：是否处于穿岩脱困状态 */
  get ghosting(): boolean {
    return this.ghostOn;
  }
  /** 调试：存活时长（秒），判断 update 是否在跑 */
  get age(): number {
    return this.timer;
  }
  private hitFlash = 0;
  private readonly body: THREE.Mesh;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  /** 占位几何：GLB 加载好之后整体隐藏 */
  private readonly fallback = new THREE.Group();
  /** 模型容器：负责左右翻转（蠕虫负责对齐速度方向） */
  private readonly modelPivot = new THREE.Group();
  /** 动作容器（世界对齐，不跟翻转）：起伏、侧倾、压扁这些程序化小动作 */
  private readonly tilt = new THREE.Group();
  private modelMaterials: THREE.MeshStandardMaterial[] = [];
  /** 卡住自愈：离玩家越来越远（或在原地打转）就短暂穿墙脱困 */
  private lastDist = Number.POSITIVE_INFINITY;
  private sampleClock = 0;
  private phaseTimer = 0;
  private ghostOn = false;


  constructor(kind: EnemyKind, x: number, y: number, layer: number) {
    this.kind = kind;
    const def = ENEMIES[kind];
    this.radius = def.radius;
    this.maxHp = Math.round(def.hp * layerHpScale(layer));
    this.hp = this.maxHp;
    this.speed = def.speed * layerSpeedScale(layer);
    this.touch = def.touch;
    this.x = x;
    this.y = y;

    const colors = PALETTE[kind];
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.8, flatShading: true });
    const accent = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.6, flatShading: true });

    let geometry: THREE.BufferGeometry = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    if (kind === 'bat') geometry = new THREE.SphereGeometry(0.36, 8, 6);
    if (kind === 'grub') geometry = new THREE.CapsuleGeometry(0.34, 0.4, 3, 8);
    if (kind === 'worm') geometry = new THREE.ConeGeometry(0.42, 1.0, 7);
    if (kind === 'spitter') geometry = new THREE.DodecahedronGeometry(0.44, 0);
    if (kind === 'turret') geometry = new THREE.OctahedronGeometry(0.62, 0);
    this.body = new THREE.Mesh(geometry, this.bodyMaterial);
    this.fallback.add(this.body);

    if (kind === 'bat') {
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.3), accent);
        wing.position.set(side * 0.46, 0.12, -0.05);
        wing.rotation.z = side * 0.55;
        wing.rotation.y = side * 0.25;
        this.fallback.add(wing);
      }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff5c7a }));
      eye.position.set(0.22, 0.12, 0.3);
      this.fallback.add(eye);
    } else if (kind === 'grub') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), accent);
      shell.position.y = 0.12;
      this.fallback.add(shell);
    } else if (kind === 'worm') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 6), accent);
      tip.position.y = 0.7;
      this.fallback.add(tip);
    } else if (kind === 'turret') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 6, 12), accent);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.5;
      this.fallback.add(ring);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd0f4 }));
      eye.position.set(0, 0, 0.5);
      this.fallback.add(eye);
    } else {
      const spikes = 6;
      for (let i = 0; i < spikes; i += 1) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 5), accent);
        const a = (i / spikes) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
        spike.rotation.z = a - Math.PI / 2;
        this.fallback.add(spike);
      }
    }

    this.tilt.add(this.fallback, this.modelPivot);
    this.group.add(this.tilt);
    this.group.position.set(x, y, 0.9);
    this.group.scale.setScalar(0.25);
    this.lastDist = Number.POSITIVE_INFINITY;
    this.loadModel();
  }

  /** 异步换成 Forma 做的模型；失败就继续用占位几何 */
  private loadModel(): void {
    const spec = MODELS[this.kind];
    const url = new URL(`./models/out/${spec.file}.glb`, import.meta.url).href;
    loadModel(url)
      .then((template) => {
        if (this.dead) return;
        const model = cloneModel(template);
        model.rotation.y = -Math.PI / 2; // Forma 面朝 −Z → 屏幕右 +X
        model.scale.setScalar(spec.scale);
        model.position.y = spec.offsetY;
        this.modelMaterials = collectMaterials(model);
        for (const material of this.modelMaterials) {
          const name = material.name.toLowerCase();
          // 眼睛、晶核、孢子这些部位自己发光，暗洞里也看得清
          if (name.includes('eye') || name.includes('glow') || name.includes('crystal') || name.includes('lamp')) {
            material.emissive.copy(material.color);
            material.emissiveIntensity = 1.1;
            material.userData.glow = true;
          }
        }
        this.fallback.visible = false;
        this.modelPivot.add(model);
      })
      .catch(() => {
        // GLB 加载失败：占位几何继续用
      });
  }

  /** 受击：返回是否这一下打死了它 */
  hurt(amount: number, kx: number, ky: number): boolean {
    if (this.dead) return false;
    this.hp -= amount;
    this.hitFlash = 0.12;
    this.vx += kx * 2.4;
    this.vy += ky * 2.4;
    if (this.hp <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  update(dt: number, world: EnemyWorld): void {
    if (this.dead) return;
    this.timer += dt;
    if (this.wake > 0) {
      this.wake -= dt;
      const grow = 0.25 + (1 - Math.max(0, this.wake) / 1.0) * 0.75;
      this.group.scale.setScalar(grow);
      this.body.rotation.y += dt * 6;
      this.group.position.set(this.x, this.y, 0.9);
      return;
    }
    this.group.scale.setScalar(1);
    this.tickStuck(dt, world.cave, world.player.x, world.player.y);
    if (this.slowTimer > 0) this.bodyMaterial.emissive = new THREE.Color(0x5ec8ff);
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.bodyMaterial.emissive = new THREE.Color(0xffffff);
      this.bodyMaterial.emissiveIntensity = this.hitFlash * 6;
    } else {
      this.bodyMaterial.emissiveIntensity = this.slowTimer > 0 ? 0.35 : 0;
    }
    this.applyModelTint();

    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    const slowScale = this.slowTimer > 0 ? 0.45 : 1;
    const px = world.player.x;
    const py = world.player.y;
    const dx = px - this.x;
    const dy = py - this.y;
    const dist = Math.hypot(dx, dy) || 1;

    switch (this.kind) {
      case 'bat': {
        const wobble = Math.sin(this.timer * 3 + this.phase) * 1.3;
        this.vx += ((dx / dist) * this.speed * slowScale - this.vx) * Math.min(1, dt * 3.2);
        this.vy += ((dy / dist) * this.speed * slowScale + wobble - this.vy) * Math.min(1, dt * 3.2);
        this.fly(dt, world.cave, true, px, py);
        break;
      }
      case 'grub': {
        this.vy -= RULES.gravity * 0.8 * dt;
        const dir = Math.sign(dx);
        this.vx += (dir * this.speed * slowScale - this.vx) * Math.min(1, dt * 3);
        const blocked = this.walk(dt, world.cave, px, py);
        if (blocked && this.onGroundRecently) this.vy = 7.5;
        if (this.vy < -RULES.maxFall) this.vy = -RULES.maxFall;
        break;
      }
      case 'worm': {
        // 在岩层里游动：不跟岩块碰撞，贴着玩家方向一路凿过去
        const dirX = dx / dist;
        const dirY = dy / dist;
        this.vx += (dirX * this.speed * slowScale - this.vx) * Math.min(1, dt * 3);
        this.vy += (dirY * this.speed * slowScale - this.vy) * Math.min(1, dt * 3);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.digTimer -= dt;
        if (this.digTimer <= 0) {
          this.digTimer = 0.8;
          // 地形不可破坏：蠕虫在岩层里游过只带起粉尘，不会掏出通道
          const cx = this.x + dirX * 0.8;
          const cy = this.y + dirY * 0.8;
          if (world.cave.solidAt(cx, cy)) {
            world.fx.burst(cx, cy, 4, 0xb08a6a, 4, 0.3, 0.1);
          }
        }
        this.group.rotation.z = Math.atan2(this.vy, this.vx) - Math.PI / 2;
        break;
      }
      case 'turret': {
        this.vx = 0;
        this.vy = 0;
        this.group.rotation.y = Math.sin(this.timer * 0.8 + this.phase) * 0.5;
        if (this.timer > 2.2 && dist < 20) {
          this.timer = 0;
          const base = Math.atan2(dy, dx);
          for (let i = -1; i <= 1; i += 1) {
            const angle = base + i * 0.22;
            world.spawnEnemyBullet(this.x, this.y, Math.cos(angle), Math.sin(angle), 9);
          }
        }
        break;
      }
      case 'spitter': {
        const want = 9;
        const away = dist < want ? -1 : 1;
        const slow = Math.min(1, dt * 1.6);
        this.vx += ((dx / dist) * this.speed * slowScale * away - this.vx) * slow;
        this.vy += ((dy / dist) * this.speed * slowScale * away + Math.sin(this.timer * 1.8) * 0.6 - this.vy) * slow;
        this.fly(dt, world.cave, false, px, py);
        if (this.timer > 1.4 && dist < 18) {
          this.timer = 0;
          world.spawnEnemyBullet(this.x, this.y, dx / dist, dy / dist, 9);
        }
        break;
      }
    }

    // 陷进岩块就弹回最近空腔（优先靠玩家侧）：否则边缘的怪子弹永远够不着
    if (this.kind !== 'worm' && this.phaseTimer <= 0) this.unstick(world.cave, world.player.x, world.player.y);
    // 穿岩脱困时的视觉反馈：扬尘代替旧版半透明
    if (this.ghostOn && this.kind !== 'worm' && Math.random() < dt * 10) {
      world.fx.burst(this.x, this.y, 2, 0xb08a6a, 2.5, 0.3, 0.09, 3);
    }

    this.group.position.set(this.x, this.y, 0.9);
    this.body.rotation.x = Math.sin(this.timer * 4 + this.phase) * 0.2;
    this.updateModel(dt, world);
    this.animate();

    // 接触伤害
    const hitDist = this.radius + 0.42;
    if (world.player.alive && Math.hypot(world.player.x - this.x, world.player.y - this.y) < hitDist) {
      if (world.player.hurt(this.touch, this.x, this.y)) {
        world.fx.burst(this.x, this.y, 8, 0xff9a6a, 8, 0.4, 0.13);
      }
    }
  }

  /** 模型朝向：普通敌人平滑转身面向玩家，蠕虫对齐游动方向 */
  private updateModel(dt: number, world: EnemyWorld): void {
    if (this.modelMaterials.length === 0) return;
    if (this.kind === 'worm') {
      // 蠕虫模型额外转 90°，让 group.rotation.z（已有的速度朝向）继续生效
      this.modelPivot.rotation.y = 0;
      this.modelPivot.rotation.z = Math.PI / 2;
      return;
    }
    // 平滑转身：不再瞬间 180° 掉头，而是快速转过去，动作更自然
    const want = world.player.x >= this.x ? 0 : Math.PI;
    let diff = want - this.modelPivot.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.modelPivot.rotation.y += diff * Math.min(1, dt * 14);
  }

  /**
   * 程序化动作：模型是整块 GLB，动不了骨骼，
   * 就在外层 pivot 上做起伏、侧倾、压扁回弹，让怪看起来是「活」的。
   */
  private animate(): void {
    const t = this.timer + this.phase;
    const p = this.tilt;
    let bob = 0;
    let bank = 0;
    let sway = 0;
    let squash = 1;
    switch (this.kind) {
      case 'bat': {
        // 高频扑翼：明显地上下颠 + 大幅滚转 + 朝横移方向压低身体
        bob = Math.sin(t * 10) * 0.13;
        sway = Math.sin(t * 10 + 0.7) * 0.3;
        bank = THREE.MathUtils.clamp(this.vx * 0.07, -0.45, 0.45);
        break;
      }
      case 'grub': {
        // 蠕动爬行：一压一伸 + 小颠簸
        squash = 1 + Math.sin(t * 6.5) * 0.14;
        bob = Math.abs(Math.sin(t * 6.5)) * 0.06;
        sway = Math.sin(t * 6.5) * 0.09;
        break;
      }
      case 'worm': {
        // 游动摆动
        sway = Math.sin(t * 8) * 0.3;
        break;
      }
      case 'spitter': {
        // 悬停漂浮：慢频上下 + 轻微摇晃
        bob = Math.sin(t * 2.4) * 0.11;
        sway = Math.sin(t * 1.9) * 0.12;
        bank = THREE.MathUtils.clamp(this.vx * 0.04, -0.25, 0.25);
        break;
      }
      case 'turret': {
        // 呼吸式起伏
        squash = 1 + Math.sin(t * 2.1) * 0.07;
        break;
      }
    }
    p.position.y = bob;
    p.rotation.z = bank;
    p.rotation.x = sway;
    const wide = 1 / Math.sqrt(squash);
    p.scale.set(wide, squash, 1);
  }

  /** 边缘卡死修复：身体陷进岩块（子弹会被岩壁挡住够不着）就弹回最近的空腔，优先靠玩家一侧 */
  private unstick(cave: Cave, tx: number, ty: number): void {
    const r = this.radius * 0.6;
    if (!cave.boxHits(this.x, this.y, r, r)) return;
    for (let ring = 1; ring <= 8; ring += 1) {
      const steps = 4 + ring * 4;
      let bestX = 0;
      let bestY = 0;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < steps; i += 1) {
        const a = (i / steps) * Math.PI * 2;
        const nx = this.x + Math.cos(a) * ring * 0.45;
        const ny = this.y + Math.sin(a) * ring * 0.45;
        if (nx < 1.5 || ny < 1.5 || nx > cave.width - 1.5 || ny > cave.height - 1.5) continue;
        if (!cave.boxHits(nx, ny, r, r)) {
          const d = Math.hypot(tx - nx, ty - ny);
          if (d < bestDist) {
            bestDist = d;
            bestX = nx;
            bestY = ny;
          }
        }
      }
      if (bestDist < Number.POSITIVE_INFINITY) {
        this.x = bestX;
        this.y = bestY;
        this.vx *= 0.25;
        this.vy *= 0.25;
        return;
      }
    }
  }

  /** 受击白闪 / 减速冰蓝 / 平时让眼睛和晶核保持自发光 */
  private applyModelTint(): void {
    if (this.modelMaterials.length === 0) return;
    for (const material of this.modelMaterials) {
      if (this.hitFlash > 0) {
        material.emissive.setHex(0xffffff);
        material.emissiveIntensity = Math.max(0, this.hitFlash) * 8;
      } else if (this.slowTimer > 0) {
        material.emissive.setHex(0x5ec8ff);
        material.emissiveIntensity = 0.6;
      } else if (material.userData.glow) {
        material.emissive.copy(material.color);
        material.emissiveIntensity = 1.1;
      } else {
        material.emissiveIntensity = 0;
      }
    }
  }

  /**
   * 会跟岩块碰撞的飞行：正前方被挡就按 ±30°/±60°/±90° 绕行，
   * 实在被围住（phaseTimer > 0）就短暂穿岩，绝不会贴着墙原地打转。
   */
  private fly(dt: number, cave: Cave, bounce: boolean, targetX: number, targetY: number): void {
    const r = this.radius * 0.8;
    const ax = this.x + this.vx * 0.35;
    const ay = this.y + this.vy * 0.35;
    if (cave.boxHits(ax, ay, r, r)) {
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 0.05) {
        const angleTo = Math.atan2(targetY - this.y, targetX - this.x);
        const curDist = Math.hypot(targetX - this.x, targetY - this.y);
        // 绕行方向只在「真的更接近玩家」里挑：否则贴着天花板越绕越偏，
        // 最后沿着洞顶边缘的缝隙一直钻边缘
        let best: number | null = null;
        let bestDist = curDist;
        for (const off of [0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1]) {
          const a = angleTo + off;
          const sx = this.x + Math.cos(a) * 1.0;
          const sy = this.y + Math.sin(a) * 1.0;
          if (cave.boxHits(sx, sy, r, r)) continue;
          const d = Math.hypot(targetX - sx, targetY - sy);
          if (d < bestDist) {
            bestDist = d;
            best = a;
          }
        }
        if (best !== null) {
          this.vx = Math.cos(best) * speed;
          this.vy = Math.sin(best) * speed;
        } else {
          // 所有绕行方向都越绕越远（贴边/死角）：短暂穿岩直接朝玩家去
          this.phaseTimer = Math.max(this.phaseTimer, 0.5);
        }
      }
    }

    if (this.phaseTimer > 0) {
      // 脱困：直接穿过岩块，保持在世界范围内
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.clampToWorld(cave);
      return;
    }

    const nx = this.x + this.vx * dt;
    if (!cave.boxHits(nx, this.y, r, r)) this.x = nx;
    else if (bounce) {
      this.vx *= -0.6;
      this.x += Math.sign(this.vx) * 0.05;
    } else this.vx *= -0.2;
    const ny = this.y + this.vy * dt;
    if (!cave.boxHits(this.x, ny, r, r)) this.y = ny;
    else {
      this.vy *= bounce ? -0.55 : -0.2;
    }
  }

  private clampToWorld(cave: Cave): void {
    this.x = Math.max(2.5, Math.min(cave.width - 2.5, this.x));
    this.y = Math.max(2.5, Math.min(cave.height - 2.5, this.y));
  }

  /**
   * 卡住自愈：每 0.9 秒看一次「和玩家的距离有没有缩短」。
   * 没缩短就进入 1.2 秒穿岩状态——近战怪（岩壳虫）在坑里原地跳也能脱身。
   */
  private tickStuck(dt: number, cave: Cave, px: number, py: number): void {
    if (this.kind === 'turret' || this.kind === 'worm') return;
    if (this.wake > 0) return;
    if (this.phaseTimer > 0) this.phaseTimer -= dt;
    this.sampleClock += dt;
    if (this.sampleClock >= 0.7) {
      this.sampleClock = 0;
      const dist = Math.hypot(px - this.x, py - this.y);
      // 离玩家超过接触范围、而且这 0.7 秒几乎没挪（蹭着墙/高台边缘打转也算），
      // 就当被地形卡住了，穿岩直扑玩家
      if (dist > 1.2 && this.lastDist - dist < 0.12 && this.phaseTimer <= 0) this.phaseTimer = 1.0;
      this.lastDist = dist;
    }
    const ghost = this.phaseTimer > 0;
    if (ghost !== this.ghostOn) this.setGhost(ghost);
    void cave;
  }

  private setGhost(on: boolean): void {
    // 只记状态，不再改材质透明度——穿岩时怪物忽而半透明看起来像bug，
    // 改由 update() 里的扬尘粒子表现「正在岩层里钻」
    this.ghostOn = on;
  }

  /** 地面行走：返回是否被墙挡住 */
  private walk(dt: number, cave: Cave, px: number, py: number): boolean {
    if (this.phaseTimer > 0) {
      // 脱困：直接朝着玩家钻过去（和蠕虫同款的游动方式），
      // 钻到玩家附近的开阔处就恢复普通行走。贴壁上爬方案在高台/洞顶下全是死角，弃用。
      const dx = px - this.x;
      const dy = py - this.y;
      const d = Math.hypot(dx, dy) || 1;
      this.x += (dx / d) * this.speed * dt;
      this.y += (dy / d) * this.speed * dt;
      this.clampToWorld(cave);
      return false;
    }
    let blocked = false;
    const nx = this.x + this.vx * dt;
    if (!cave.boxHits(nx, this.y, this.radius * 0.8, this.radius * 0.8)) this.x = nx;
    else {
      blocked = true;
      this.vx = 0;
    }
    const ny = this.y + this.vy * dt;
    if (!cave.boxHits(this.x, ny, this.radius * 0.8, this.radius * 0.8)) {
      this.y = ny;
      this.onGroundRecently = false;
    } else {
      if (this.vy < 0) this.onGroundRecently = true;
      this.vy = 0;
    }
    return blocked;
  }

  /** 开发期调试：模型是否加载、缩放与位置 */
  debug(): { kind: EnemyKind; x: number; y: number; loaded: boolean; scale: number; meshes: number; flash: number; emi: number; col: string } {
    let meshes = 0;
    this.modelPivot.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes += 1;
    });
    const first = this.modelMaterials[0];
    return { kind: this.kind, x: +this.x.toFixed(1), y: +this.y.toFixed(1), loaded: this.modelMaterials.length > 0, scale: +this.group.scale.x.toFixed(2), meshes, flash: +this.hitFlash.toFixed(3), emi: first ? +first.emissiveIntensity.toFixed(2) : -1, col: first ? first.color.getHexString() : '?' };
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const material = node.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    });
  }
}
