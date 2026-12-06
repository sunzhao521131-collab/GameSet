import * as THREE from 'three';

/**
 * 一簇加法混合的粒子火花。
 * 位置、速度和淡出都在同一个 Points 里更新，整个特效只占一次 draw call。
 */
export class SparkField {
  readonly points: THREE.Points;

  private readonly capacity: number;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly velocities: Float32Array;
  private readonly baseColors: Float32Array;
  private readonly fade: Float32Array;
  private readonly decay: Float32Array;
  private cursor = 0;

  constructor(texture: THREE.Texture, capacity = 240) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.baseColors = new Float32Array(capacity * 3);
    this.fade = new Float32Array(capacity);
    this.decay = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -999;

    this.geometry = new THREE.BufferGeometry();
    const positionAttribute = new THREE.BufferAttribute(this.positions, 3);
    const colorAttribute = new THREE.BufferAttribute(this.colors, 3);
    positionAttribute.setUsage(THREE.DynamicDrawUsage);
    colorAttribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', positionAttribute);
    this.geometry.setAttribute('color', colorAttribute);

    this.material = new THREE.PointsMaterial({
      map: texture,
      size: 0.34,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  /** 在世界坐标处炸开一簇火星。颜色越亮、速度越快，看起来越有冲击力 */
  burst(
    origin: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count: number,
    speed = 9,
    lifetime = 0.6,
  ): void {
    const tint = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      const index = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const p = index * 3;
      const theta = Math.random() * Math.PI * 2;
      const up = Math.random();
      const horizontal = Math.sqrt(Math.max(0, 1 - up * up));
      const velocity = speed * (0.3 + Math.random() * 0.8);

      this.positions[p] = origin.x;
      this.positions[p + 1] = origin.y;
      this.positions[p + 2] = origin.z;
      this.velocities[p] = Math.cos(theta) * horizontal * velocity;
      this.velocities[p + 1] = (0.3 + up) * velocity;
      this.velocities[p + 2] = Math.sin(theta) * horizontal * velocity;

      const bright = 0.7 + Math.random() * 0.3;
      this.baseColors[p] = tint.r * bright;
      this.baseColors[p + 1] = tint.g * bright;
      this.baseColors[p + 2] = tint.b * bright;
      this.colors[p] = this.baseColors[p];
      this.colors[p + 1] = this.baseColors[p + 1];
      this.colors[p + 2] = this.baseColors[p + 2];
      this.fade[index] = 1;
      this.decay[index] = 1 / (lifetime * (0.55 + Math.random() * 0.8));
    }
  }

  update(dt: number): void {
    if (dt <= 0) return;
    const drag = Math.max(0, 1 - dt * 2.1);
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      if (this.fade[i] <= 0) continue;
      dirty = true;
      const p = i * 3;
      this.fade[i] = Math.max(0, this.fade[i] - this.decay[i] * dt);
      const fade = this.fade[i];
      this.velocities[p] *= drag;
      this.velocities[p + 1] = this.velocities[p + 1] * drag - 22 * dt;
      this.velocities[p + 2] *= drag;
      this.positions[p] += this.velocities[p] * dt;
      this.positions[p + 1] += this.velocities[p + 1] * dt;
      this.positions[p + 2] += this.velocities[p + 2] * dt;
      this.colors[p] = this.baseColors[p] * fade;
      this.colors[p + 1] = this.baseColors[p + 1] * fade;
      this.colors[p + 2] = this.baseColors[p + 2] * fade;
      if (fade <= 0) this.positions[p + 1] = -999;
    }
    if (!dirty) return;
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
