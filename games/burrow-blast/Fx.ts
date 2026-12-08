import * as THREE from 'three';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const POOL = 280;

/** 碎石、火星、晶石碎屑：一个 InstancedMesh 全包了，手机上也不会掉帧 */
export class Fx {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly particles: Particle[] = [];
  private readonly cursor = { index: 0 };

  constructor() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, POOL);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    for (let i = 0; i < POOL; i += 1) {
      this.particles.push({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        gravity: 0,
        color: new THREE.Color(0xffffff),
      });
    }
    this.writeMatrices();
  }

  burst(x: number, y: number, count: number, color: number, speed: number, life: number, size = 0.16, gravity = 22): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.next();
      const angle = Math.random() * Math.PI * 2;
      const vel = speed * (0.35 + Math.random() * 0.9);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * vel;
      p.vy = Math.sin(angle) * vel;
      p.life = life * (0.6 + Math.random() * 0.7);
      p.maxLife = p.life;
      p.size = size * (0.6 + Math.random() * 0.8);
      p.gravity = gravity;
      p.color.setHex(color);
    }
  }

  update(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.writeMatrices();
  }

  private next(): Particle {
    const p = this.particles[this.cursor.index];
    this.cursor.index = (this.cursor.index + 1) % POOL;
    return p;
  }

  private writeMatrices(): void {
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      if (p.life <= 0) {
        this.dummy.position.set(0, 0, 0);
        this.dummy.scale.setScalar(0.0001);
      } else {
        const k = Math.max(0.15, p.life / p.maxLife);
        this.dummy.position.set(p.x, p.y, 0.75);
        this.dummy.scale.setScalar(p.size * k);
      }
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, p.life > 0 ? p.color : EMPTY_COLOR);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.group.clear();
  }
}

const EMPTY_COLOR = new THREE.Color(0x000000);
