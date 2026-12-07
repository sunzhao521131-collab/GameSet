import * as THREE from 'three';
import { BASE } from './Rules';
import { ROW_DAMAGE, fireParams, volleyAngles, type PlayerStats } from './Skills';

/**
 * 玩家和子弹。
 *
 * 玩家站在圆台正中不动，面朝瞄准方向，一直自动开火。
 * 子弹沿直线飞，打到路线上碰到的第一个东西就停下（穿甲弹头除外）。
 * 碰撞都按圆算、在地面平面上算，不看高度。
 * 画面上一颗子弹是两层：又细又亮的弹芯，加后面拖着的一块光尾；三路子弹颜色不同，每开一次火枪口闪一下。
 */

/** 子弹能打中的东西：蛇身节段、宝箱、木箱 */
export interface Target {
  readonly kind: 'segment' | 'box' | 'crate';
  x: number;
  z: number;
  /** 判定半径 */
  radius: number;
  hp: number;
  alive: boolean;
  /** 在不在画面里。画面外的蛇身打不到 */
  onScreen: boolean;
  /** 刚被打中，红一下。从 1 衰减到 0 */
  flash: number;
}

/** 子弹从哪一路打出来的：正前方（含并排的）、斜向、横向 */
export const BULLET_KINDS = 3;

export interface Bullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** 命中之后还能再穿过几个 */
  pierce: number;
  life: number;
  alive: boolean;
  /** 伤害是第一发的多少（并排的那几发减半） */
  power: number;
  /** BULLET_KINDS 里的一路 */
  kind: number;
  /** 打中过东西没有。统计命中率时每颗子弹只算第一次 */
  hitOnce: boolean;
}

/**
 * 子弹打中东西时交给 onHit 的几样东西：打中了谁、打在哪里、这一发伤害多少，
 * 以及子弹飞来的方向（被打中的东西顺着它往后顶一下）。
 */
export type HitHandler = (target: Target, x: number, z: number, power: number, dx: number, dz: number) => void;

/** 圆台石面的高度 */
const PLATFORM_TOP = 0.55;
/** 枪口在模型里的位置：离脚底多高、在身前多远 */
const MUZZLE_UP = 1.16;
const MUZZLE_AHEAD = 1.14;
/** 子弹离地的高度 */
export const GUN_HEIGHT = PLATFORM_TOP + MUZZLE_UP;

/** 一次齐射最多 14 发，最快的射速下同时在天上的子弹大约两百发 */
const MAX_BULLETS = 480;
/** 并排的子弹之间隔多远 */
const ROW_GAP = 0.75;
/** 三路子弹的颜色：正前方（连同并排的）金色，斜向青色，横向品红 */
const BULLET_COLOURS: readonly number[] = [0xffd24a, 0x5ee8ff, 0xff7cf0];
/** 光尾多长、多宽（米） */
const TAIL_LENGTH = 4.4;
const TAIL_WIDTH = 1.1;

const UP = new THREE.Vector3(0, 1, 0);
const HURT_COLOUR = new THREE.Color(1, 0.25, 0.1);
const WHITE = new THREE.Color(1, 1, 1);

/**
 * 光尾的贴图：一条中间亮、两边淡，头亮尾淡的白色光带。颜色由每个实例自己给，这里只有明暗。
 * 贴图的下面一行（v = 0）是子弹的头。
 */
function streakTexture(): THREE.Texture {
  const width = 32;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器不支持 2D 画布');
  const image = context.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    const v = 1 - row / (height - 1);
    // 头上 8% 从全暗亮起来，往尾巴越来越淡
    const along = (1 - v) ** 1.6 * Math.min(1, v / 0.08);
    for (let column = 0; column < width; column++) {
      const u = (column + 0.5) / width - 0.5;
      const across = Math.exp(-(u * u) / (2 * 0.17 * 0.17));
      const at = (row * width + column) * 4;
      image.data[at] = 255;
      image.data[at + 1] = 255;
      image.data[at + 2] = 255;
      image.data[at + 3] = Math.round(255 * 0.75 * along * across);
    }
  }
  context.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/** 枪口火光的贴图：中间一团亮，上下左右各一根短刺 */
function flashTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器不支持 2D 画布');
  const glow = context.createRadialGradient(32, 32, 0, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.6)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  context.translate(32, 32);
  for (let spike = 0; spike < 4; spike++) {
    context.rotate(Math.PI / 2);
    const fade = context.createLinearGradient(0, 0, 0, -31);
    fade.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = fade;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(0, -31);
    context.lineTo(5, 0);
    context.closePath();
    context.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

export class Shooter {
  readonly group = new THREE.Group();
  /** 枪口此刻在世界里的位置 */
  readonly muzzle = new THREE.Vector3();

  private readonly body: THREE.Object3D;
  private readonly jacket: THREE.MeshStandardMaterial[] = [];
  private readonly bullets: Bullet[] = [];
  /** 弹芯和它后面的光尾 */
  private readonly core: THREE.InstancedMesh;
  private readonly tail: THREE.InstancedMesh;
  private readonly layers: THREE.InstancedMesh[];
  /** 枪口火光 */
  private readonly flash: THREE.Sprite;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly tailScale = new THREE.Vector3();
  private readonly colour = new THREE.Color();

  private aimX = 0;
  private aimZ = -1;
  private rows = 1;
  private angles: number[] = [];
  /** 斜向的子弹有几对。angles 里排在前面的就是它们 */
  private diagonal = 0;
  private interval: number = BASE.volleyInterval;
  private damage: number = BASE.damage;
  /** 正前方那一路一次齐射的伤害，按第一发算（并排的减半） */
  private straight = 1;
  private pierce = 0;
  /** 下一次找空位从哪一颗开始 */
  private nextFree = 0;
  private cooldown = 0;
  private recoil = 0;
  /** 枪口火光还剩多亮，0 就是灭了 */
  private flashLeft = 0;
  private hurt = 0;
  private fall = 0;

  /** 这一关里每一路子弹打出多少颗、其中多少颗打中过东西。机器人报告命中率用 */
  readonly fired = new Array<number>(BULLET_KINDS).fill(0);
  readonly landed = new Array<number>(BULLET_KINDS).fill(0);

  constructor(playerModel: THREE.Object3D) {
    // 复制一份模型，并给每个部件自己的材质：受伤时变红只影响这一个
    this.body = playerModel.clone(true);
    this.body.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
      object.material = object.material.clone();
      object.castShadow = true;
      object.receiveShadow = true;
      if (object.material instanceof THREE.MeshStandardMaterial && object.material.name === 'jacket') {
        this.jacket.push(object.material);
      }
    });
    this.body.position.y = PLATFORM_TOP;
    this.group.add(this.body);

    // 弹芯：细、短、很亮
    this.core = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.13, 0.13, 1.0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      MAX_BULLETS,
    );
    // 光尾：平铺在子弹高度上的一块亮片，叠加混合，贴图里黑的地方等于透明
    const quad = new THREE.PlaneGeometry(1, 1);
    // 平放下来，贴图的下面一行朝前
    quad.rotateX(-Math.PI / 2);
    this.tail = new THREE.InstancedMesh(
      quad,
      new THREE.MeshBasicMaterial({
        map: streakTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      MAX_BULLETS,
    );
    this.layers = [this.tail, this.core];
    for (const layer of this.layers) {
      layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      layer.frustumCulled = false;
      layer.count = 0;
      this.group.add(layer);
    }
    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flashTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.flash.visible = false;
    this.flash.renderOrder = 10;
    this.group.add(this.flash);
    for (let index = 0; index < MAX_BULLETS; index++) {
      this.bullets.push({ x: 0, z: 0, vx: 0, vz: 0, pierce: 0, life: 0, alive: false, power: 1, kind: 0, hitOnce: false });
    }
  }

  /** 捡了技能之后重新读一遍开火参数 */
  setStats(stats: PlayerStats): void {
    const fire = fireParams(stats);
    this.interval = fire.interval;
    this.damage = fire.damage;
    this.straight = 1 + ROW_DAMAGE * stats.frontal;
    this.pierce = stats.pierce;
    this.rows = 1 + stats.frontal;
    this.angles = volleyAngles(stats);
    this.diagonal = stats.diagonal;
  }

  /** 瞄准圆台外的某一点（相对圆台中心的坐标） */
  aim(x: number, z: number): void {
    const length = Math.hypot(x, z);
    // 指针落在角色身上时保持原来的朝向，免得枪口乱转
    if (length < 0.001) return;
    this.aimX = x / length;
    this.aimZ = z / length;
  }

  /** 玩家受伤：红一下 */
  setHurt(): void {
    this.hurt = 1;
  }

  /** 倒下的程度，0 是站着，1 是仰面倒下 */
  setFallen(amount: number): void {
    this.fall = amount;
  }

  /** 冷却好了没有，好了就该开火 */
  get trigger(): boolean {
    return this.cooldown <= 0;
  }

  /**
   * 开一次火。冷却不是清零而是加上开火间隔：帧率低的时候，下一帧会把少开的那几次补回来。
   * onShot 用来放枪声。
   */
  fireVolley(onShot: () => void): void {
    const { aimX, aimZ } = this;
    for (let row = 0; row < this.rows; row++) {
      // 并排的子弹沿着和瞄准方向垂直的方向错开
      const offset = (row - (this.rows - 1) / 2) * ROW_GAP;
      this.spawn(aimX * MUZZLE_AHEAD - aimZ * offset, aimZ * MUZZLE_AHEAD + aimX * offset, aimX, aimZ, row === 0 ? 1 : ROW_DAMAGE, 0);
    }
    this.angles.forEach((degrees, index) => {
      const radians = THREE.MathUtils.degToRad(degrees);
      const cos = Math.cos(radians);
      const sin = Math.sin(radians);
      const kind = index < this.diagonal ? 1 : 2;
      // 把瞄准方向左右各转这么多
      this.spawn(aimX * MUZZLE_AHEAD, aimZ * MUZZLE_AHEAD, aimX * cos - aimZ * sin, aimX * sin + aimZ * cos, 1, kind);
      this.spawn(aimX * MUZZLE_AHEAD, aimZ * MUZZLE_AHEAD, aimX * cos + aimZ * sin, -aimX * sin + aimZ * cos, 1, kind);
    });
    this.recoil = 1;
    this.flashLeft = 1;
    // 每次的火光转一个方向，连开的时候不会看着像同一张图在闪
    this.flash.material.rotation = Math.random() * Math.PI;
    this.cooldown += this.interval;
    onShot();
  }

  update(dt: number): void {
    // 暂停、换关回来以后冷却不会攒成负的一大截，一上来连开好几次
    this.cooldown = Math.max(this.cooldown - dt, -this.interval);
    this.recoil = Math.max(0, this.recoil - dt * 14);
    this.hurt = Math.max(0, this.hurt - dt * 5);

    // 每开一枪往后顿一下；倒下时向后仰
    this.body.position.set(-this.aimX * this.recoil * 0.1, PLATFORM_TOP + this.fall * 0.3, -this.aimZ * this.recoil * 0.1);
    this.body.rotation.set(-this.fall * Math.PI * 0.45, Math.atan2(this.aimX, this.aimZ), 0);
    this.body.updateMatrixWorld();
    this.muzzle.set(0, MUZZLE_UP, MUZZLE_AHEAD).applyMatrix4(this.body.matrixWorld);
    for (const material of this.jacket) material.emissive.copy(HURT_COLOUR).multiplyScalar(this.hurt * 0.8);

    // 枪口火光：开火那一瞬间最大最亮，七十毫秒左右熄掉
    this.flashLeft = Math.max(0, this.flashLeft - dt * 15);
    this.flash.visible = this.flashLeft > 0;
    if (this.flash.visible) {
      const size = 1.1 + 1.1 * this.flashLeft;
      this.flash.position.copy(this.muzzle);
      this.flash.scale.set(size, size, 1);
      this.flash.material.opacity = this.flashLeft;
    }
  }

  /**
   * 让子弹飞 dt 秒。碰到 targets 里排在路线最前面的那一个时调用 onHit，
   * 之后子弹消失；带穿甲的从这个圆的另一边穿出去继续飞。
   */
  moveBullets(dt: number, targets: readonly Target[], onHit: HitHandler): void {
    for (const bullet of this.bullets) {
      if (!bullet.alive) continue;
      const dx = bullet.vx * dt;
      const dz = bullet.vz * dt;
      // 子弹这一帧走过的是一条线段。求它最先碰到哪个判定圆：t 是碰到的地方在线段上的位置，0 到 1
      const a = dx * dx + dz * dz;
      let enter = 1;
      let leave = 1;
      let hit: Target | null = null;
      for (const target of targets) {
        if (!target.alive || !target.onScreen) continue;
        const mx = bullet.x - target.x;
        const mz = bullet.z - target.z;
        const b = mx * dx + mz * dz;
        const c = mx * mx + mz * mz - target.radius * target.radius;
        const discriminant = b * b - a * c;
        if (discriminant < 0) continue;
        const root = Math.sqrt(discriminant);
        const at = Math.max(0, (-b - root) / a);
        if (at > enter) continue;
        enter = at;
        leave = (-b + root) / a;
        hit = target;
      }

      bullet.x += dx * enter;
      bullet.z += dz * enter;
      if (hit) {
        if (!bullet.hitOnce) {
          bullet.hitOnce = true;
          this.landed[bullet.kind]++;
        }
        onHit(hit, bullet.x, bullet.z, bullet.power, bullet.vx / BASE.bulletSpeed, bullet.vz / BASE.bulletSpeed);
        if (bullet.pierce > 0) {
          bullet.pierce--;
          // 直接挪到圆的另一边，下一帧才不会又撞上同一个
          bullet.x += dx * (leave - enter);
          bullet.z += dz * (leave - enter);
        } else {
          bullet.alive = false;
          continue;
        }
      }
      bullet.life -= dt;
      if (bullet.life <= 0 || Math.abs(bullet.x) > 95 || Math.abs(bullet.z) > 95) bullet.alive = false;
    }
  }

  /** 把还活着的子弹摆出来：一条亮弹芯，后面拖着一块光尾 */
  sync(): void {
    let count = 0;
    const speed = BASE.bulletSpeed;
    for (const bullet of this.bullets) {
      if (!bullet.alive) continue;
      const heading = Math.atan2(bullet.vx, bullet.vz);
      const dx = bullet.vx / speed;
      const dz = bullet.vz / speed;
      this.quaternion.setFromAxisAngle(UP, heading);
      this.matrix.compose(this.position.set(bullet.x, GUN_HEIGHT, bullet.z), this.quaternion, this.scale);
      this.core.setMatrixAt(count, this.matrix);
      // 光尾的中心挪到子弹后面，前沿比弹芯稍微探出一点
      const behind = TAIL_LENGTH / 2 - 0.5;
      this.matrix.compose(
        this.position.set(bullet.x - dx * behind, GUN_HEIGHT - 0.03, bullet.z - dz * behind),
        this.quaternion,
        this.tailScale.set(TAIL_WIDTH, 1, TAIL_LENGTH),
      );
      this.tail.setMatrixAt(count, this.matrix);
      // 并排的那几发伤害减半，光也暗一点；弹芯偏白，光尾才是子弹自己的颜色
      this.colour.setHex(BULLET_COLOURS[bullet.kind] ?? 0xffffff).multiplyScalar(0.6 + 0.4 * bullet.power);
      this.tail.setColorAt(count, this.colour);
      this.core.setColorAt(count, this.colour.lerp(WHITE, 0.6));
      count++;
    }
    for (const layer of this.layers) {
      layer.count = count;
      layer.instanceMatrix.needsUpdate = true;
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    }
  }

  clearBullets(): void {
    for (const bullet of this.bullets) bullet.alive = false;
  }

  reset(): void {
    this.clearBullets();
    this.cooldown = 0;
    this.recoil = 0;
    this.flashLeft = 0;
    this.hurt = 0;
    this.fall = 0;
    this.fired.fill(0);
    this.landed.fill(0);
  }

  dispose(): void {
    for (const layer of this.layers) {
      const material = layer.material as THREE.MeshBasicMaterial;
      layer.geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
    this.flash.material.map?.dispose();
    this.flash.material.dispose();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const material = object.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
  }

  /** 每发子弹的伤害（射速压到下限以后，多出来的部分已经并进这里了） */
  get bulletDamage(): number {
    return this.damage;
  }

  /** 正前方那一路每秒打出去的伤害，按每一发都打中算。冲击波的伤害和它成正比 */
  get dps(): number {
    return (this.damage * this.straight) / this.interval;
  }

  private spawn(x: number, z: number, dx: number, dz: number, power: number, kind: number): void {
    // 从上次停下的地方往后找一个空位；都占着就挪用这一颗
    let index = this.nextFree;
    for (let tries = 0; tries < MAX_BULLETS && this.bullets[index].alive; tries++) {
      index = (index + 1) % MAX_BULLETS;
    }
    this.nextFree = (index + 1) % MAX_BULLETS;
    const bullet = this.bullets[index];
    bullet.x = x;
    bullet.z = z;
    bullet.vx = dx * BASE.bulletSpeed;
    bullet.vz = dz * BASE.bulletSpeed;
    bullet.pierce = this.pierce;
    bullet.power = power;
    bullet.kind = kind;
    bullet.hitOnce = false;
    this.fired[kind]++;
    bullet.life = 2.2;
    bullet.alive = true;
  }
}
