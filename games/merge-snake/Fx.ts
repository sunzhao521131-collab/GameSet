import * as THREE from 'three';

/** 画面里同时最多有多少颗小方块 */
const MAX_PARTICLES = 512;
/** 粒子最后这么点时间里缩小消失 */
const FADE_SECONDS = 0.25;
const GRAVITY = 22;

const CONFETTI_COLORS = [0xff6b7a, 0xf5c542, 0x4fd1a5, 0x4aa8ff, 0xe35bd0, 0xff9a3d];

interface Particle {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly color: number;
  readonly size: number;
  /** 受不受重力：往上炸的受，飞向赢家的不受 */
  readonly falling: boolean;
  /** 还能活几秒 */
  life: number;
  angle: number;
  readonly spin: number;
}

/**
 * 粒子：一个 InstancedMesh 装所有小方块——吃方块、合并、被吃、被咬尾、胜利纸屑都用它。
 */
export class Fx {
  readonly mesh: THREE.InstancedMesh;

  private readonly particles: Particle[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3();
  private readonly tint = new THREE.Color();

  constructor() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_PARTICLES);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
  }

  /** 从 position 往四周炸开一圈小方块 */
  burst(position: THREE.Vector3, color: number, count: number, speed = 5): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const outward = speed * (0.4 + Math.random() * 0.8);
      this.add(
        position,
        new THREE.Vector3(Math.cos(angle) * outward, 4 + Math.random() * speed, Math.sin(angle) * outward),
        color,
        0.16 + Math.random() * 0.14,
        0.45 + Math.random() * 0.35,
        true,
      );
    }
  }

  /** 一串方块从 from 飞向 to：被吃掉的蛇、被咬掉的尾巴都这样并进赢家 */
  stream(from: THREE.Vector3, to: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const speed = 13 + Math.random() * 8;
      const direction = new THREE.Vector3(to.x - from.x, 0.6 - from.y, to.z - from.z).normalize();
      const velocity = direction.multiplyScalar(speed);
      velocity.x += (Math.random() - 0.5) * 5;
      velocity.y += Math.random() * 3;
      velocity.z += (Math.random() - 0.5) * 5;
      this.add(from, velocity, color, 0.22 + Math.random() * 0.16, 0.3, false);
    }
  }

  /** 胜利的纸屑：从 center 上头撒下来 */
  confetti(center: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const outward = 2 + Math.random() * 6;
      const above = new THREE.Vector3(center.x, 9 + Math.random() * 3, center.z);
      const velocity = new THREE.Vector3(Math.cos(angle) * outward, -2 - Math.random() * 3, Math.sin(angle) * outward);
      this.add(above, velocity, CONFETTI_COLORS[i % CONFETTI_COLORS.length], 0.26 + Math.random() * 0.16, 2.4, false);
    }
  }

  /** 一圈光从 position 扩出去（蛇头升级） */
  ring(position: THREE.Vector3, color: number): void {
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2;
      this.add(position, new THREE.Vector3(Math.cos(angle) * 11, 1.5, Math.sin(angle) * 11), color, 0.24, 0.32, false);
    }
  }

  update(dt: number): void {
    let write = 0;
    for (let read = 0; read < this.particles.length; read++) {
      const particle = this.particles[read];
      particle.life -= dt;
      if (particle.life <= 0) continue;

      particle.position.addScaledVector(particle.velocity, dt);
      if (particle.falling) {
        particle.velocity.y -= GRAVITY * dt;
        const floor = particle.size / 2;
        if (particle.position.y < floor) {
          particle.position.y = floor;
          particle.velocity.y *= -0.35;
          particle.velocity.x *= 0.7;
          particle.velocity.z *= 0.7;
        }
      }
      particle.angle += particle.spin * dt;

      this.euler.set(particle.angle, particle.angle * 1.3, 0);
      this.quaternion.setFromEuler(this.euler);
      this.scale.setScalar(particle.size * Math.min(1, particle.life / FADE_SECONDS));
      this.matrix.compose(particle.position, this.quaternion, this.scale);
      this.mesh.setMatrixAt(write, this.matrix);
      this.mesh.setColorAt(write, this.tint.setHex(particle.color));
      this.particles[write++] = particle;
    }
    this.particles.length = write;
    this.mesh.count = write;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.particles.length = 0;
    this.mesh.count = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  private add(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    color: number,
    size: number,
    life: number,
    falling: boolean,
  ): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({
      position: position.clone(),
      velocity,
      color,
      size,
      life,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 14,
      falling,
    });
  }
}
