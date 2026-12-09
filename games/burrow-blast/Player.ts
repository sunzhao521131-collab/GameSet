import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cloneModel, loadModel } from './ModelLoader';
import { RULES, WEAPONS, type WeaponKind } from './Rules';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Sfx } from './Sfx';

export interface PlayerCommand {
  readonly moveX: number;
  readonly up: boolean;
  readonly down: boolean;
  readonly shoot: boolean;
  readonly drill: boolean;
  readonly dash: boolean;
  readonly aimX: number;
  readonly aimY: number;
}

export interface ShotSpec {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly speed: number;
  readonly damage: number;
  readonly radius: number;
  readonly life: number;
  readonly pierce: number;
  readonly explode: number;
  readonly slow: number;
  readonly color: number;
  readonly stretch: number;
}

export interface PlayerHooks {
  readonly cave: Cave;
  readonly fx: Fx;
  readonly sfx: Sfx;
  fire(spec: ShotSpec): void;
  drillEnemies(x: number, y: number, radius: number, amount: number): void;
  onHurt(): void;
}

const HW = RULES.bodyHalfW;
const HH = RULES.bodyHalfH;

/** 手持武器模型：矿枪用鼹鼠模型自带的，特殊武器用对应掉落 GLB 缩小版 */
const HELD_FILES: Partial<Record<WeaponKind, string>> = {
  shotgun: 'drop_shotgun',
  nail: 'drop_nail',
  grenade: 'drop_grenade',
  frost: 'drop_frost',
};

/** 机械鼹鼠矿工：移动、喷气、冲刺、开火、凿岩 */
export class Player {
  readonly group = new THREE.Group();
  hearts = RULES.heartMax;
  heartsMax = RULES.heartMax;
  fuel = RULES.fuelMax;
  fuelMax = RULES.fuelMax;
  onGround = false;
  alive = true;

  /** 改装叠出来的倍率，开局重置 */
  fireRateMul = 1;
  spreadAdd = 0;
  drillMul = 1;
  magnet = 0;
  weapon: WeaponKind = 'gun';
  ammo = Number.POSITIVE_INFINITY;
  crystalMul = 1;
  iframeBonus = 0;
  refillMul = 1;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  aimX = 1;
  aimY = 0;

  private iframes = 0;
  private facing = 1;
  private fuelLock = 0;
  private fireCd = 0;
  private dashLeft = 0;
  private dashCd = 0;
  private drillTick = 0;
  private jetting = false;
  private readonly hooks: PlayerHooks;
  private readonly body: THREE.Group;
  private readonly flame: THREE.Mesh;
  private readonly drill: THREE.Mesh;
  private readonly gun: THREE.Mesh;
  private readonly muzzle: THREE.Mesh;
  private readonly muzzleMaterial: THREE.MeshBasicMaterial;
  private muzzleTimer = 0;
  private modelPivot: THREE.Group | null = null;
  /** 手持武器挂点：特殊武器时显示对应模型，矿枪时隐藏（鼹鼠模型自带矿枪） */
  private readonly mount = new THREE.Group();
  private readonly heldTemplates = new Map<WeaponKind, THREE.Group>();
  private held: THREE.Group | null = null;
  private time = 0;

  constructor(hooks: PlayerHooks) {
    this.hooks = hooks;
    this.body = new THREE.Group();

    const brass = new THREE.MeshStandardMaterial({ color: 0xa9681f, roughness: 0.7, metalness: 0.18, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.7, metalness: 0.4, flatShading: true });
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9c2d0, roughness: 0.35, metalness: 0.85, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: 0x7ff2ff, toneMapped: false });

    const torsoGeometry = new THREE.BoxGeometry(0.72, 0.78, 0.62);
    const torso = new THREE.Mesh(torsoGeometry, brass);
    torso.position.y = 0.1;
    const headGeometry = new THREE.SphereGeometry(0.33, 10, 8);
    const head = new THREE.Mesh(headGeometry, dark);
    head.position.y = 0.62;

    // 描边：同一份几何放大一点、只画背面，最便宜的剪影线
    const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x0d1018, side: THREE.BackSide });
    const torsoOutline = new THREE.Mesh(torsoGeometry, outlineMaterial);
    torsoOutline.position.copy(torso.position);
    torsoOutline.scale.setScalar(1.12);
    const headOutline = new THREE.Mesh(headGeometry, outlineMaterial);
    headOutline.position.copy(head.position);
    headOutline.scale.setScalar(1.1);
    this.body.add(torsoOutline, headOutline);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.1), glow);
    visor.position.set(0.16, 0.64, 0.26);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.6, 0.34), dark);
    pack.position.set(-0.38, 0.16, -0.18);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 6), steel);
    nozzle.position.set(-0.38, -0.2, -0.18);
    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.9, 7),
      new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92 }),
    );
    this.flame.position.set(-0.26, -0.24, -0.06);
    this.flame.rotation.z = Math.PI;
    this.flame.visible = false;

    this.drill = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 6), steel);
    this.drill.position.set(0.64, 0.02, 0.1);
    this.drill.rotation.z = -Math.PI / 2;

    this.gun = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.13), steel);
    this.gun.position.set(0.42, -0.14, 0.2);

    this.muzzleMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a8, toneMapped: false });
    this.muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 5), this.muzzleMaterial);
    this.muzzle.position.set(0.78, -0.14, 0.2);
    this.muzzle.rotation.z = -Math.PI / 2;
    this.muzzle.visible = false;

    this.body.add(torso, head, visor, pack, nozzle, this.flame, this.drill, this.gun, this.muzzle);
    this.group.add(this.body);
    this.body.add(this.mount);

    // 预载四种特殊武器的手持模型，加载完若是当前武器立即挂上
    for (const [kind, file] of Object.entries(HELD_FILES)) {
      const url = new URL(`./models/out/${file}.glb`, import.meta.url).href;
      loadModel(url)
        .then((template) => {
          this.heldTemplates.set(kind as WeaponKind, template);
          if (this.weapon === kind) this.applyHeld(kind as WeaponKind);
        })
        .catch(() => console.warn(`手持模型 ${file} 加载失败`));
    }

    this.loadModel();
  }

  /** Forma 导出的 GLB：Z 朝上、+Y 朝前，这里转成 3D 侧视要的朝向 */
  private loadModel(): void {
    const url = new URL('./models/out/miner.glb', import.meta.url).href;
    new GLTFLoader().load(
      url,
      (gltf) => {
        // Forma 导出的 GLB 已经是 Y-up 站立姿态（脚底 Y=0、头顶 Y≈2.08），
        // 脸/钻头/枪统一面朝 −Z；这里只需绕 Y 轴 −90° 把前方转到 +X（屏幕右）。
        // 千万不要再绕 X 轴旋转——那是把站立的模型放倒的元凶。
        const inner = gltf.scene;
        // 与敌人一致：Forma 颜色按线性写入，当成 sRGB 校正一次，毛色才不会发灰。
        // 注意 GLTF 里多个部件可能共享同一个材质实例，必须先按材质去重，否则会被反复转换、越转越黑。
        const seen = new Set<THREE.Material>();
        inner.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const material of list) {
            if (!material || seen.has(material)) continue;
            seen.add(material);
            const standard = material as THREE.MeshStandardMaterial;
            standard.color?.convertSRGBToLinear();
            standard.emissive?.convertSRGBToLinear();
            const name = (standard.name || '').toLowerCase();
            if (name.includes('lamp') || name.includes('glint')) {
              standard.emissive?.copy(standard.color);
              standard.emissiveIntensity = 1.1;
            }
          }
        });
        const outer = new THREE.Group();
        outer.add(inner);
        outer.rotation.y = -Math.PI / 2;
        // 模型全高 2.08m，缩到约 1.45m 贴合 1m 体素比例；脚底对齐玩家中心下方 0.55m
        outer.scale.setScalar(0.62);
        outer.position.y = -0.55;
        // GLB 自带钻头和枪，藏掉占位的钻头/枪（占位是低多边形棱锥，会叠在模型上穿模）；
        // 喷气火焰、枪口光效和手持武器挂点是动态件，保留
        for (const child of this.body.children) {
          if (child !== this.flame && child !== this.muzzle && child !== this.mount) {
            child.visible = false;
          }
        }
        // 枪口光效对齐 GLB 枪管出口（原点在玩家中心，模型缩放 0.62 后枪口约在 x≈0.6）
        this.muzzle.position.set(0.68, 0.06, 0.21);
        // 存下模型容器：凿岩抖动、瞄准倾斜都作用在它上面
        this.modelPivot = outer;
        this.body.add(outer);
      },
      undefined,
      (error) => console.warn('模型加载失败，用占位几何', error),
    );
  }

  spawn(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.hearts = RULES.heartMax;
    this.heartsMax = RULES.heartMax;
    this.fuel = RULES.fuelMax;
    this.fuelMax = RULES.fuelMax;
    this.iframes = 0;
    this.fuelLock = 0;
    this.fireCd = 0;
    this.dashLeft = 0;
    this.dashCd = 0;
    this.drillTick = 0;
    this.alive = true;
    this.fireRateMul = 1;
    this.spreadAdd = 0;
    this.drillMul = 1;
    this.magnet = 0;
    this.crystalMul = 1;
    this.iframeBonus = 0;
    this.refillMul = 1;
    this.weapon = 'gun';
    this.ammo = Number.POSITIVE_INFINITY;
    this.muzzleMaterial.color.setHex(WEAPONS.gun.color);
    this.applyHeld('gun');
    this.aimX = 1;
    this.aimY = 0;
    this.group.position.set(x, y, 0.9);
    this.group.visible = true;
  }

  get invulnerable(): boolean {
    return this.iframes > 0;
  }

  hurt(amount: number, fromX = this.x - 1, fromY = this.y): boolean {
    if (!this.alive || this.iframes > 0) return false;
    this.hearts -= amount;
    const kx = Math.sign(this.x - fromX) || 1;
    const ky = Math.sign(this.y - fromY) || 1;
    this.vx = kx * 7.5;
    this.vy = Math.max(this.vy, ky * 4.5);
    this.iframes = RULES.iframes + this.iframeBonus;
    this.hooks.sfx.play('hurt');
    this.hooks.onHurt();
    this.hooks.fx.burst(this.x, this.y, 10, 0xff6a6a, 9, 0.5, 0.14);
    this.hooks.fx.burst(this.x, this.y, 6, 0xffffff, 6, 0.3, 0.1);
    if (this.hearts <= 0) {
      this.hearts = 0;
      this.alive = false;
    }
    return true;
  }

  equip(kind: WeaponKind): void {
    this.muzzleMaterial.color.setHex(WEAPONS[kind].color);
    this.weapon = kind;
    this.ammo = WEAPONS[kind].ammo;
    this.applyHeld(kind);
  }

  /** 切换手上拿的武器：矿枪藏挂点（模型自带），特殊武器挂对应 GLB 缩小版 */
  private applyHeld(kind: WeaponKind): void {
    if (this.held) {
      this.mount.remove(this.held);
      this.held = null;
    }
    this.mount.visible = false;
    if (kind === 'gun') return;
    const template = this.heldTemplates.get(kind);
    if (!template) return;
    const model = cloneModel(template);
    model.rotation.y = -Math.PI / 2; // 枪口朝屏幕右；body.scale.x 随朝向翻转，向左也自动正确
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const scale = 0.55 / Math.max(size.x, size.y, size.z, 0.001);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    this.held = model;
    this.mount.position.set(0.5, -0.06, 0.2);
    this.mount.add(model);
    this.mount.visible = true;
  }

  heal(amount: number): void {
    this.hearts = Math.min(this.heartsMax, this.hearts + amount);
  }

  update(dt: number, cmd: PlayerCommand): void {
    this.time += dt;
    if (this.iframes > 0) this.iframes = Math.max(0, this.iframes - dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);
    if (this.fuelLock > 0) this.fuelLock = Math.max(0, this.fuelLock - dt);
    if (this.fireCd > 0) this.fireCd = Math.max(0, this.fireCd - dt);

    if (!this.alive) {
      this.vy -= RULES.gravity * dt;
      this.moveAxis(dt);
      return;
    }

    // 瞄准：右摇杆 / 鼠标；没有输入时朝身体朝向
    if (Math.hypot(cmd.aimX, cmd.aimY) > 0.2) {
      const len = Math.hypot(cmd.aimX, cmd.aimY);
      this.aimX = cmd.aimX / len;
      this.aimY = cmd.aimY / len;
    } else if (Math.abs(cmd.moveX) > 0.2) {
      this.aimX = Math.sign(cmd.moveX);
      this.aimY = 0;
    }
    if (Math.abs(this.aimX) > 0.15) this.facing = Math.sign(this.aimX);

    // 冲刺
    if (cmd.dash && this.dashCd <= 0 && this.dashLeft <= 0) {
      this.dashLeft = RULES.dashTime;
      this.dashCd = RULES.dashCooldown;
      this.vx = (Math.abs(cmd.moveX) > 0.2 ? Math.sign(cmd.moveX) : this.facing) * RULES.dashSpeed;
      this.vy = 0;
      this.hooks.sfx.play('dash');
      this.hooks.fx.burst(this.x, this.y, 8, 0x9fe8ff, 8, 0.35, 0.12, 4);
    }

    if (this.dashLeft > 0) {
      this.dashLeft = Math.max(0, this.dashLeft - dt);
      this.moveAxis(dt);
      this.updateVisual(true);
      return;
    }

    // 水平
    const control = this.onGround ? 1 : RULES.airControl;
    const target = cmd.moveX * RULES.moveSpeed;
    const accel = RULES.moveAccel * control * dt;
    if (this.vx < target) this.vx = Math.min(target, this.vx + accel);
    else if (this.vx > target) this.vx = Math.max(target, this.vx - accel);
    if (Math.abs(cmd.moveX) < 0.05) this.vx *= this.onGround ? 0.72 : 0.94;

    // 漂浮：没有重力，上下直接由输入控制，松手就悬停
    const vTarget = cmd.up ? RULES.floatSpeed : cmd.down ? -RULES.floatSpeed : 0;
    this.vy += (vTarget - this.vy) * Math.min(1, dt * 7);
    this.jetting = cmd.up;
    if (Math.abs(this.vy) < 0.05) this.vy = 0;

    this.moveAxis(dt);

    // 岩浆：踩进去掉一心并弹一下
    if (this.hooks.cave.lavaAt(this.x, this.y - 0.5) || this.hooks.cave.lavaAt(this.x, this.y - 0.2)) {
      if (this.hurt(1, this.x, this.y - 2)) this.vy = Math.max(this.vy, 9);
    }

    // 开火：按当前武器打，弹药打空自动回退矿枪
    const def = WEAPONS[this.weapon];
    if (cmd.shoot && this.fireCd <= 0) {
      this.fireCd = 1 / (def.fireRate * this.fireRateMul);
      const baseSpread = def.spread + this.spreadAdd;
      for (let i = 0; i < def.pellets; i += 1) {
        const jitter = (Math.random() - 0.5) * baseSpread * 2;
        const cos = Math.cos(jitter);
        const sin = Math.sin(jitter);
        const dx = this.aimX * cos - this.aimY * sin;
        const dy = this.aimX * sin + this.aimY * cos;
        this.hooks.fire({
          x: this.x + dx * 0.75,
          y: this.y + 0.05 + dy * 0.75,
          dx,
          dy,
          speed: def.speed,
          damage: def.damage,
          radius: def.radius,
          life: def.life,
          pierce: def.pierce,
          explode: def.explode,
          slow: def.slow,
          color: def.color,
          stretch: def.stretch,
        });
      }
      this.hooks.sfx.play('shoot');
      this.muzzleTimer = 0.055;
      this.muzzle.visible = true;
      this.muzzle.scale.set(0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.6, 1);
      this.vx -= this.aimX * (def.kind === 'shotgun' ? 3.4 : def.kind === 'grenade' ? 2.2 : 1.2);
      if (def.ammo !== Number.POSITIVE_INFINITY) {
        this.ammo -= 1;
        if (this.ammo <= 0) {
          this.weapon = 'gun';
          this.ammo = Number.POSITIVE_INFINITY;
          this.muzzleMaterial.color.setHex(WEAPONS.gun.color);
          this.applyHeld('gun');
        }
      }
    }

    // 凿岩：地形不可破坏，这一招改成贴身近战——打敌人、打补给箱，顶到岩壁只冒火花
    if (cmd.drill) {
      this.drillTick -= dt;
      const tipX = this.x + this.aimX * 0.9;
      const tipY = this.y + this.aimY * 0.9;
      if (this.modelPivot) this.modelPivot.rotation.z = Math.sin(this.time * 40) * 0.05;
      if (this.drillTick <= 0) {
        this.drillTick = RULES.drillTick;
        this.hooks.drillEnemies(tipX, tipY, 1.4, RULES.drillEnemyDmg);
        if (this.hooks.cave.solidAt(tipX, tipY)) {
          this.hooks.fx.burst(tipX, tipY, 5, 0xffd08a, 6, 0.3, 0.1);
          this.hooks.sfx.play('break');
        }
      }
    } else if (this.modelPivot) {
      this.modelPivot.rotation.z = 0;
    }

    this.updateVisual(this.jetting);
  }

  private moveAxis(dt: number): void {
    const steps = Math.max(1, Math.ceil((Math.abs(this.vx) + Math.abs(this.vy)) * dt / 0.35));
    const sub = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      const prevX = this.x;
      this.x += this.vx * sub;
      if (this.hooks.cave.boxHits(this.x, this.y, HW, HH)) {
        this.x = prevX;
        this.vx = 0;
      }
      const prevY = this.y;
      this.y += this.vy * sub;
      if (this.hooks.cave.boxHits(this.x, this.y, HW, HH)) {
        this.y = prevY;
        if (this.vy < 0) this.onGround = true;
        this.vy = 0;
      } else if (this.vy < -0.1) {
        this.onGround = false;
      }
    }
    this.onGround = this.hooks.cave.boxHits(this.x, this.y - 0.08, HW, HH) || (this.vy === 0 && this.onGround);
    const maxX = this.hooks.cave.width - 3;
    this.x = Math.max(3, Math.min(maxX, this.x));
    this.y = Math.max(2.5, Math.min(this.hooks.cave.height - 2.5, this.y));
  }

  private updateVisual(thrusting: boolean): void {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= 1 / 60;
      if (this.muzzleTimer <= 0) this.muzzle.visible = false;
    }
    this.group.position.set(this.x, this.y, 0.9);
    this.body.scale.set(1.12 * this.facing, 1.12, 1.12);
    this.flame.visible = thrusting;
    if (thrusting) {
      const k = 0.85 + Math.sin(this.time * 40) * 0.3;
      this.flame.scale.set(1.1, k * 1.15, 1.1);
      this.flame.position.x = -0.26 * this.facing;
    }
    const tilt = Math.max(-0.7, Math.min(0.7, this.aimY * this.facing));
    // 瞄准上下时让整个身体模型轻微俯仰（占位枪已藏，倾斜作用在模型上更自然）
    if (this.modelPivot && this.modelPivot.rotation.z === 0) {
      this.modelPivot.rotation.z = tilt * 0.25;
    }
    // 手持武器跟着瞄准一起俯仰
    this.mount.rotation.z = tilt * 0.25;
    this.body.rotation.z = this.alive ? Math.sin(this.time * 6) * 0.02 : -1.1;
    this.group.visible = this.alive || Math.floor(this.time * 20) % 2 === 0;
    // 无敌帧不做频闪：去掉光晕后，角色忽隐忽现反而更晃眼，受击反馈交给 HUD 红闪与击退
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

/** 一张边缘柔和的白点贴图，给矿灯用；比后期泛光便宜得多 */
