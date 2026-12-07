import * as THREE from 'three';
import { easeOut } from './util';

/**
 * 冲击波：吞下大东西、升级时，从洞口沿地面往外扩的一圈光。加色混合，扩到最大就没了。
 * 固定数量的环轮流用，不临时建对象。高度比黑洞的发光环再高一点点（见 Hole.ts 的 RING_Y）。
 */
const WAVE_Y = 0.174;

interface Wave {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly color: THREE.Color;
  readonly fade: { value: number };
  age: number;
  /** 这一圈活多久；0 表示没在用 */
  life: number;
  from: number;
  to: number;
  strength: number;
}

const WAVE_VERTEX = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WAVE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFade;
  varying vec3 vLocal;
  void main() {
    float d = length(vLocal.xz);
    // 一圈亮边，后面拖着一片渐渐散掉的光
    float edge = smoothstep(0.86, 0.93, d) * (1.0 - smoothstep(0.95, 1.0, d));
    float trail = pow(smoothstep(0.25, 0.9, d), 2.2) * 0.45;
    // 亮边偏白、但还带着黑洞自己的颜色，后面拖的光是纯色
    vec3 col = uColor * (1.5 + 1.0 * edge) + vec3(1.0) * edge * 0.7;
    gl_FragColor = vec4(col, clamp((edge + trail) * uFade, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Shockwaves {
  readonly group = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly pool: Wave[] = [];
  private next = 0;

  constructor(count = 10, segments = 64) {
    const geometry = new THREE.RingGeometry(0.25, 1, segments, 1);
    geometry.rotateX(-Math.PI / 2);
    this.geometry = geometry;
    for (let i = 0; i < count; i++) {
      const color = new THREE.Color();
      const fade = { value: 0 };
      const material = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: color }, uFade: fade },
        vertexShader: WAVE_VERTEX,
        fragmentShader: WAVE_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 6;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pool.push({ mesh, material, color, fade, age: 0, life: 0, from: 1, to: 1, strength: 0 });
    }
  }

  /** 从 from 半径扩到 to 半径（米），历时 life 秒 */
  spawn(x: number, z: number, color: THREE.Color, from: number, to: number, life: number, strength: number): void {
    const wave = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    wave.mesh.position.set(x, WAVE_Y, z);
    wave.mesh.visible = true;
    wave.color.copy(color);
    wave.age = 0;
    wave.life = life;
    wave.from = from;
    wave.to = to;
    wave.strength = strength;
  }

  update(dt: number): void {
    for (const wave of this.pool) {
      if (wave.life <= 0) continue;
      const t = (wave.age += dt) / wave.life;
      if (t >= 1) {
        wave.life = 0;
        wave.mesh.visible = false;
        continue;
      }
      const radius = wave.from + (wave.to - wave.from) * easeOut(t);
      wave.mesh.scale.set(radius, 1, radius);
      wave.fade.value = (1 - t) * (1 - t) * wave.strength;
    }
  }

  clear(): void {
    for (const wave of this.pool) {
      wave.life = 0;
      wave.mesh.visible = false;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    for (const wave of this.pool) wave.material.dispose();
  }
}
