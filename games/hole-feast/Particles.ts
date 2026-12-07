import * as THREE from 'three';

/**
 * 一池通用的点粒子：吞东西时溅起的光点、楼倒下扬起的尘土、黑洞边上往里掉的小碎屑。
 * 一个 THREE.Points 画完，位置和寿命在 CPU 上算（最多几百个，很便宜）。
 */

const OUTPUT = ['#include <tonemapping_fragment>', '#include <colorspace_fragment>'].join('\n');
const WARM = new THREE.Color('#fff1c4');
const WHITE = new THREE.Color('#ffffff');
const DUST = new THREE.Color('#e6d6b4');

export class Particles {
  readonly points: THREE.Points;
  private readonly capacity: number;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly gravities: Float32Array;
  private readonly lifes: Float32Array;
  private readonly maxLifes: Float32Array;
  private readonly drags: Float32Array;
  private readonly colors: Float32Array;
  private readonly lifeAttribute: THREE.Float32BufferAttribute;
  private readonly sizeAttribute: THREE.Float32BufferAttribute;
  private readonly colorAttribute: THREE.Float32BufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly sizes: Float32Array;
  /** 1 = 浮尘（会一明一暗地闪），0 = 其它粒子 */
  private readonly sparks: Float32Array;
  private readonly sparkAttribute: THREE.Float32BufferAttribute;
  private cursor = 0;
  private alive = 0;
  private readonly tint = new THREE.Color();

  constructor(capacity: number) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.gravities = new Float32Array(capacity);
    this.lifes = new Float32Array(capacity);
    this.maxLifes = new Float32Array(capacity);
    this.drags = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.sparks = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -500;

    this.geometry = new THREE.BufferGeometry();
    const position = new THREE.Float32BufferAttribute(this.positions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    this.lifeAttribute = new THREE.Float32BufferAttribute(new Float32Array(capacity), 1);
    this.sizeAttribute = new THREE.Float32BufferAttribute(this.sizes, 1);
    this.colorAttribute = new THREE.Float32BufferAttribute(this.colors, 3);
    this.sparkAttribute = new THREE.Float32BufferAttribute(this.sparks, 1);
    this.sparkAttribute.setUsage(THREE.DynamicDrawUsage);
    this.lifeAttribute.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttribute.setUsage(THREE.DynamicDrawUsage);
    this.colorAttribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', position);
    this.geometry.setAttribute('aLife', this.lifeAttribute);
    this.geometry.setAttribute('aSize', this.sizeAttribute);
    this.geometry.setAttribute('aColor', this.colorAttribute);
    this.geometry.setAttribute('aSpark', this.sparkAttribute);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aLife;
        attribute float aSize;
        attribute float aSpark;
        uniform float uPixelRatio;
        uniform float uTime;
        varying vec3 vColor;
        varying float vLife;
        varying float vGain;
        void main() {
          vColor = aColor;
          vLife = aLife;
          // 浮尘一明一暗地闪；别的粒子 aSpark 是 0，亮度照旧
          float twinkle = sin(uTime * 4.2 + position.x * 1.7 + position.y * 3.3 + position.z * 2.9);
          vGain = mix(1.0, 0.3 + twinkle * twinkle, aSpark);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(96.0, aSize * uPixelRatio * (460.0 / max(1.0, -mv.z)));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vLife;
        varying float vGain;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          float alpha = (1.0 - smoothstep(0.3, 1.0, d)) * min(1.0, vLife * 2.5);
          gl_FragColor = vec4(vColor * (0.55 + 0.6 * vLife) * vGain, alpha);
          ${OUTPUT}
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  /**
   * 放一个粒子。
   * @param drag 每秒速度衰减多少（0 不衰减，1 一秒减没）
   * @param spark 当浮尘用：会一明一暗地闪
   */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, gravity = 9, drag = 0, spark = false): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.sparks[i] = spark ? 1 : 0;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
    this.lifes[i] = life;
    this.maxLifes[i] = life;
    this.gravities[i] = gravity;
    this.drags[i] = drag;
    this.sizes[i] = size;
    this.colors[i * 3] = color.r;
    this.colors[i * 3 + 1] = color.g;
    this.colors[i * 3 + 2] = color.b;
    this.geometry.getAttribute('aColor').needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.sparkAttribute.needsUpdate = true;
    this.alive = Math.min(this.capacity, this.alive + 1);
  }

  /** 阳光里的浮尘：一粒慢慢往上飘、一明一暗的暖白光点 */
  mote(x: number, y: number, z: number, size: number): void {
    this.tint.copy(WARM).multiplyScalar(0.5);
    this.emit(x, y, z, (Math.random() - 0.5) * 0.5, 0.15 + Math.random() * 0.25, (Math.random() - 0.5) * 0.5, 2.4 + Math.random() * 2.6, size, this.tint, 0, 0, true);
  }

  /** 吞下东西：洞口溅一圈往里飞的光点，颜色一半跟黑洞、一半是暖白 */
  burst(x: number, z: number, ring: THREE.Color, radius: number, count: number, warm: boolean): void {
    for (let n = 0; n < count; n++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = radius * (0.55 + Math.random() * 0.5);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tangential = 1.2 + Math.random() * 2.2;
      const inward = 0.8 + Math.random() * 1.6;
      this.tint.copy(ring);
      if (warm || Math.random() < 0.45) this.tint.lerp(WARM, 0.6);
      this.emit(
        x + cos * distance,
        0.15 + Math.random() * 0.2,
        z + sin * distance,
        -sin * tangential - cos * inward,
        2.4 + Math.random() * 3.6,
        cos * tangential - sin * inward,
        0.4 + Math.random() * 0.45,
        0.16 + Math.random() * 0.2,
        this.tint,
        11,
        0.6,
      );
    }
  }

  /** 大东西倒下去：扬起一圈尘土（暗一点的暖色，飞得慢） */
  dust(x: number, z: number, radius: number, count: number): void {
    for (let n = 0; n < count; n++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = radius * Math.random() * 0.9;
      this.tint.copy(DUST).multiplyScalar(0.3 + Math.random() * 0.2);
      this.emit(
        x + Math.cos(angle) * distance,
        0.3 + Math.random() * 1.2,
        z + Math.sin(angle) * distance,
        Math.cos(angle) * (1 + Math.random() * 3),
        1.2 + Math.random() * 2.6,
        Math.sin(angle) * (1 + Math.random() * 3),
        0.7 + Math.random() * 0.6,
        0.7 + Math.random() * 0.9,
        this.tint,
        1.5,
        1.6,
      );
    }
  }

  /** 洞口一直有的小碎屑：贴着边转着往里掉 */
  feed(x: number, z: number, ring: THREE.Color, radius: number, count: number): void {
    for (let n = 0; n < count; n++) {
      const angle = Math.random() * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      this.tint.copy(ring).lerp(WHITE, Math.random() * 0.5);
      this.emit(
        x + cos * radius * (1.02 + Math.random() * 0.22),
        0.12,
        z + sin * radius * (1.02 + Math.random() * 0.22),
        -sin * 1.1 - cos * 0.5,
        0.25,
        cos * 1.1 - sin * 0.5,
        0.5 + Math.random() * 0.35,
        0.08 + radius * 0.012,
        this.tint,
        0,
        0,
      );
    }
  }

  update(dt: number): void {
    // 时间给浮尘的闪烁用，没有粒子的时候也要走
    this.material.uniforms.uTime.value += dt;
    if (this.alive <= 0) return;
    const lifeArray = this.lifeAttribute.array as Float32Array;
    let living = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.lifes[i] <= 0) continue;
      this.lifes[i] -= dt;
      if (this.lifes[i] <= 0) {
        this.positions[i * 3 + 1] = -500;
        lifeArray[i] = 0;
        continue;
      }
      living++;
      const drag = Math.max(0, 1 - this.drags[i] * dt);
      this.velocities[i * 3] *= drag;
      this.velocities[i * 3 + 2] *= drag;
      this.velocities[i * 3 + 1] = this.velocities[i * 3 + 1] * drag - this.gravities[i] * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      lifeArray[i] = this.lifes[i] / this.maxLifes[i];
    }
    this.alive = living;
    this.geometry.getAttribute('position').needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
  }

  clear(): void {
    this.lifes.fill(0);
    (this.lifeAttribute.array as Float32Array).fill(0);
    for (let i = 0; i < this.capacity; i++) this.positions[i * 3 + 1] = -500;
    this.alive = 0;
    this.geometry.getAttribute('position').needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
