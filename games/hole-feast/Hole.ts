import * as THREE from 'three';
import { createHaloMaterial, createRingMaterial, createVoidMaterial } from './Materials';
import { levelForScore, radiusForScore, speedForRadius } from './Rules';
import { damp } from './util';

/**
 * 发光环和虚空上沿的高度。街区地面上最多叠三层（见 City.ts 的 ON_TOP = 0.15），
 * 环要抬到它们之上，不然走到小路、池塘上时环会被地面盖住。
 */
const RING_Y = 0.17;
const VOID_TOP = 0.16;

/**
 * 一个黑洞。玩家和 AI 共用这一个类：自己不管怎么决策，只管
 * 「朝哪个方向、用多大劲」→ 移动 → 按分数长个儿 → 把虚空和光环摆好。
 */
export class Hole {
  x: number;
  z: number;
  vx = 0;
  vz = 0;
  /** 想往哪边走（单位向量），0 表示停 */
  dirX = 0;
  dirZ = 0;
  /** 推杆的力度 0 到 1 */
  power = 0;
  /** 速度系数：AI 靠它分高下 */
  speedScale = 1;
  score = 0;
  level = 1;
  radius: number;
  /** 在场上。false = 被吃了，等重生 */
  active = true;
  /** 正在被别的洞吞掉：播缩小、滑进去的动画 */
  dying = false;
  /** 正在吞自己的那个洞 */
  eater: Hole | null = null;
  /** 视觉上的缩放：被吃时从 1 缩到 0 */
  visualScale = 1;
  /** 刚吞下东西，光环会亮一下：0 到 1，自己慢慢回落 */
  pulse = 0;
  /** 保护期还剩几秒：这时既不能被吃，也不能吃别的洞 */
  safeSeconds = 0;

  readonly name: string;
  readonly color: THREE.Color;
  readonly group = new THREE.Group();
  private readonly voidMesh: THREE.Mesh;
  private readonly ringMesh: THREE.Mesh;
  private readonly haloMesh: THREE.Mesh;
  private readonly voidMaterial: THREE.ShaderMaterial;
  private readonly ringMaterial: THREE.ShaderMaterial;
  private readonly haloMaterial: THREE.ShaderMaterial;

  constructor(name: string, color: THREE.Color, x: number, z: number, segments: number) {
    this.name = name;
    this.color = color.clone();
    this.x = x;
    this.z = z;
    this.radius = radiusForScore(0);

    this.voidMaterial = createVoidMaterial(this.color);
    this.ringMaterial = createRingMaterial(this.color);
    // 内壁：上大下小的桶，单位尺寸，用的时候按半径和深度拉
    const voidGeometry = new THREE.CylinderGeometry(1.06, 0.5, 1, segments, 3, false);
    this.voidMesh = new THREE.Mesh(voidGeometry, this.voidMaterial);
    // 光环：平躺的环，贴着洞口
    const ringGeometry = new THREE.RingGeometry(0.9, 1.26, segments, 1);
    ringGeometry.rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.Mesh(ringGeometry, this.ringMaterial);
    this.ringMesh.renderOrder = 5;
    // 光晕：贴地的大圆盘，从洞口往外散（不用后期泛光）
    const haloGeometry = new THREE.CircleGeometry(2.6, segments);
    haloGeometry.rotateX(-Math.PI / 2);
    this.haloMaterial = createHaloMaterial(this.color);
    this.haloMesh = new THREE.Mesh(haloGeometry, this.haloMaterial);
    this.haloMesh.renderOrder = 4;
    this.group.add(this.voidMesh, this.haloMesh, this.ringMesh);
  }

  /** 画面里的黑洞有多深 */
  get depth(): number {
    return Math.max(2.5, this.radius * 1.6);
  }

  get speed(): number {
    return speedForRadius(this.radius);
  }

  /** 能不能吃洞：在场上、没在被吃、也不在保护期里 */
  get hunting(): boolean {
    return this.active && !this.dying && this.safeSeconds <= 0;
  }

  /**
   * 回到场上。keepScore 为 true 时保留分数（AI 被吃后重生用），否则从 0 分开始。
   */
  reset(x: number, z: number, safeSeconds: number, keepScore = false): void {
    this.x = x;
    this.z = z;
    this.vx = 0;
    this.vz = 0;
    this.dirX = 0;
    this.dirZ = 0;
    this.power = 0;
    this.active = true;
    this.dying = false;
    this.eater = null;
    this.visualScale = 1;
    this.pulse = 0;
    this.safeSeconds = safeSeconds;
    if (!keepScore) this.score = 0;
    this.level = levelForScore(this.score);
    this.radius = this.targetRadius;
  }

  addScore(points: number): void {
    this.score += points;
    this.level = levelForScore(this.score);
  }

  /** 按分数该有多大的半径 */
  get targetRadius(): number {
    return radiusForScore(this.score);
  }

  setDirection(x: number, z: number, power: number): void {
    const length = Math.hypot(x, z);
    if (length < 1e-6 || power <= 0) {
      this.dirX = 0;
      this.dirZ = 0;
      this.power = 0;
      return;
    }
    this.dirX = x / length;
    this.dirZ = z / length;
    this.power = Math.min(1, power);
  }

  /** 被另一个洞吞掉：开始缩小、朝对方滑过去 */
  startDying(eater: Hole): void {
    this.dying = true;
    this.eater = eater;
    this.dirX = 0;
    this.dirZ = 0;
    this.power = 0;
  }

  update(dt: number, time: number): void {
    this.safeSeconds = Math.max(0, this.safeSeconds - dt);
    if (this.dying) {
      this.updateDying(dt, time);
      return;
    }
    // 个儿是慢慢长出来的，不是一跳一跳的
    this.radius = damp(this.radius, this.targetRadius, 0.35, dt);
    // 速度平滑地追上目标
    const full = this.speed * this.speedScale;
    this.vx = damp(this.vx, this.dirX * this.power * full, 0.12, dt);
    this.vz = damp(this.vz, this.dirZ * this.power * full, 0.12, dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.pulse = damp(this.pulse, 0, 0.28, dt);
    this.sync(time);
  }

  private updateDying(dt: number, time: number): void {
    const eater = this.eater;
    if (!eater) {
      this.dying = false;
      this.active = false;
      return;
    }
    this.visualScale = Math.max(0, this.visualScale - dt * 2.4);
    this.x = damp(this.x, eater.x, 0.12, dt);
    this.z = damp(this.z, eater.z, 0.12, dt);
    this.radius = damp(this.radius, eater.radius * 0.5, 0.2, dt);
    if (this.visualScale <= 0) {
      this.active = false;
      this.dying = false;
      this.eater = null;
      this.visualScale = 1;
      this.sync(time);
      return;
    }
    this.sync(time);
  }

  /** 把网格摆到位置上。被吃掉的洞整体藏起来。 */
  sync(time: number): void {
    const shown = this.active && this.visualScale > 0.01;
    this.group.visible = shown;
    if (!shown) return;
    const scale = this.radius * this.visualScale;
    const depth = this.depth;
    this.group.position.set(this.x, 0, this.z);
    this.voidMesh.scale.set(scale, depth * this.visualScale, scale);
    this.voidMesh.position.set(0, VOID_TOP - (depth * this.visualScale) / 2, 0);
    this.haloMesh.scale.set(scale, 1, scale);
    this.haloMesh.position.set(0, RING_Y - 0.006, 0);
    this.ringMesh.scale.set(scale, 1, scale);
    this.ringMesh.position.set(0, RING_Y + (1 - this.visualScale) * 0.2, 0);
    this.voidMaterial.uniforms.uTime.value = time;
    this.voidMaterial.uniforms.uPulse.value = this.pulse;
    this.haloMaterial.uniforms.uTime.value = time;
    this.haloMaterial.uniforms.uPulse.value = this.pulse;
    this.ringMaterial.uniforms.uTime.value = time;
    this.ringMaterial.uniforms.uPulse.value = this.pulse;
  }

  dispose(): void {
    this.voidMesh.geometry.dispose();
    this.ringMesh.geometry.dispose();
    this.haloMesh.geometry.dispose();
    this.voidMaterial.dispose();
    this.ringMaterial.dispose();
    this.haloMaterial.dispose();
  }
}
