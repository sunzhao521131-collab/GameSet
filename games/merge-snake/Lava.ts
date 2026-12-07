import * as THREE from 'three';
import { ARENA_RADIUS, LAVA_EDGE, LAVA_WAVES } from './Rules';

/** 熔岩圆盘的半径：要盖住整块场外 */
const DISC_RADIUS = 170;

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vXz;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vXz = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/**
 * 一整块圆盘，片元离"安全区圆心"的距离减去"安全区半径 × (1 − 波纹)"就是它超出安全区多远：
 * 小于 0 的丢掉（露出岛面），0–1.8 是岸边烧灼的一圈，再往外是三层滚动的岩浆花纹，越远越暗。
 */
const FRAGMENT_SHADER = /* glsl */ `
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vXz;

  void main() {
    vec2 offset = vXz - uCenter;
    float dist = length(offset);
    float angle = atan(offset.y, offset.x);
    float edge = uRadius * (1.0
      - ${LAVA_EDGE.lobes.toFixed(2)} * (1.0 + sin(3.0 * angle + uPhase))
      - ${LAVA_EDGE.ripple.toFixed(2)} * (1.0 + sin(5.0 * angle - uTime * 0.25 + uPhase * 1.7)));
    float beyond = dist - edge;
    if (beyond < 0.0) discard;

    // 两层慢慢流动的大花纹 + 一层细的岩浆缝
    vec2 p = vXz * 0.5;
    float t = uTime;
    float n1 = sin(p.x + t * 0.35 + sin(p.y * 1.3 + t * 0.2)) * cos(p.y * 0.9 - t * 0.28);
    float n2 = sin((p.x - p.y) * 0.7 - t * 0.5 + 2.0 * sin(p.x * 0.4 + p.y * 0.3 + t * 0.15));
    vec2 q = vXz * 1.6;
    float n3 = sin(q.x * 1.1 + t * 0.6 + sin(q.y * 0.9 - t * 0.4)) * sin(q.y * 1.2 - t * 0.5 + sin(q.x * 0.8 + t * 0.3));
    float m = n1 * 0.42 + n2 * 0.38 + n3 * 0.2;

    // 暗红的地壳 → 橙红的岩浆 → 黄亮的最热处（比 1 还亮，经色调映射后发白光）
    vec3 color = mix(vec3(0.34, 0.03, 0.01), vec3(1.2, 0.36, 0.03), smoothstep(-0.5, 0.35, m));
    color = mix(color, vec3(1.7, 1.1, 0.26), smoothstep(0.55, 0.9, m));
    color += vec3(0.9, 0.7, 0.25) * smoothstep(0.84, 1.0, m);
    // 离岸越远越暗一点，看着更深
    color *= mix(1.0, 0.7, smoothstep(4.0, 46.0, beyond));
    // 岸边烧灼的一圈最亮
    float rim = 1.0 - smoothstep(0.0, 1.8, beyond);
    color = mix(color, vec3(1.8, 1.4, 0.7), rim);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * 熔岩模式的安全区：半径按时间表一波一波缩小，圆心往随机的一侧挪，边上是起伏的波纹。
 * Lava 只管"现在是多大、在哪"和画出来；谁被烧死由游戏模块判断。
 */
export class Lava {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly uniforms: {
    uCenter: { value: THREE.Vector2 };
    uRadius: { value: number };
    uTime: { value: number };
    uPhase: { value: number };
  };
  private elapsed = 0;
  private readonly direction = new THREE.Vector2(1, 0);
  private readonly center = new THREE.Vector2();
  private radius = ARENA_RADIUS;

  constructor() {
    this.uniforms = {
      uCenter: { value: new THREE.Vector2() },
      uRadius: { value: ARENA_RADIUS },
      uTime: { value: 0 },
      uPhase: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({ vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, uniforms: this.uniforms });
    const geometry = new THREE.CircleGeometry(DISC_RADIUS, 72);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    // 比地面和方块都高一点点，盖住被吞掉的地方
    this.mesh.position.y = 0.14;
    this.mesh.frustumCulled = false;
    this.reset();
  }

  /** 开局：挑一个圆心最后要偏向的方向和波纹的相位 */
  reset(random: () => number = Math.random): void {
    this.elapsed = 0;
    const angle = random() * Math.PI * 2;
    this.direction.set(Math.cos(angle), Math.sin(angle));
    this.uniforms.uPhase.value = random() * Math.PI * 2;
    this.apply();
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.apply();
  }

  get time(): number {
    return this.elapsed;
  }

  /** 安全区圆心（世界坐标 XZ） */
  get safeCenter(): THREE.Vector2 {
    return this.center;
  }

  get safeRadius(): number {
    return this.radius;
  }

  /** 这一刻熔岩是不是在涨 */
  get rising(): boolean {
    return LAVA_WAVES.some((wave) => this.elapsed > wave.from && this.elapsed < wave.to);
  }

  /** 离下一波开始还有几秒；没有下一波了返回 -1 */
  get nextWaveIn(): number {
    const wave = LAVA_WAVES.find((item) => item.from > this.elapsed);
    return wave ? wave.from - this.elapsed : -1;
  }

  /**
   * (x, z) 离安全区边有多远：大于 0 在安全区里，数字就是到边的距离（按半径算的近似值）；小于 0 已经在熔岩里。
   */
  margin(x: number, z: number): number {
    const dx = x - this.center.x;
    const dz = z - this.center.y;
    const distance = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const phase = this.uniforms.uPhase.value;
    const edge =
      this.radius *
      (1 -
        LAVA_EDGE.lobes * (1 + Math.sin(3 * angle + phase)) -
        LAVA_EDGE.ripple * (1 + Math.sin(5 * angle - this.elapsed * 0.25 + phase * 1.7)));
    return edge - distance;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }

  /** 按时间表算出这一刻的半径和圆心，写进着色器 */
  private apply(): void {
    let radius = ARENA_RADIUS;
    let offset = 0;
    for (const wave of LAVA_WAVES) {
      if (this.elapsed >= wave.to) {
        radius = wave.radius;
        offset = wave.offset;
        continue;
      }
      if (this.elapsed > wave.from) {
        // 前后都缓一下，波开始和结束的时候不生硬
        const t = (this.elapsed - wave.from) / (wave.to - wave.from);
        const eased = t * t * (3 - 2 * t);
        radius = THREE.MathUtils.lerp(radius, wave.radius, eased);
        offset = THREE.MathUtils.lerp(offset, wave.offset, eased);
      }
      break;
    }
    this.radius = radius;
    this.center.copy(this.direction).multiplyScalar(offset);
    this.uniforms.uCenter.value.copy(this.center);
    this.uniforms.uRadius.value = radius;
    this.uniforms.uTime.value = this.elapsed;
  }
}
