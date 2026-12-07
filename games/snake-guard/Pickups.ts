import * as THREE from 'three';

/**
 * 拾取物：蛇身打碎以后掉出来的蓝色水晶，和宝箱掉出来的红色能量球。
 *
 * 先往上抛、落地弹一下，然后飞向圆台上的玩家。水晶到了玩家身上算一点技能能量，
 * 能量球给玩家回一点生命。两种各用一个 InstancedMesh 画。
 */

export type PickupKind = 'crystal' | 'orb';

interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  alive: boolean;
  spin: number;
}

/** 水晶掉出来以后先飞一小会儿，再转向玩家 */
const HOMING_DELAY = 0.4;
/** 玩家胸口的位置，拾取物往这里飞 */
const HOME = new THREE.Vector3(0, 1.35, 0);
const MAX_PICKUPS = 64;

export class Pickups {
  readonly group = new THREE.Group();

  private readonly items: Pickup[] = [];
  private readonly meshes: Record<PickupKind, THREE.InstancedMesh>;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(0.55, 0.55, 0.55);
  private readonly axis = new THREE.Vector3(0.2, 1, 0.1).normalize();
  private readonly counts: Record<PickupKind, number> = { crystal: 0, orb: 0 };

  constructor(crystalModel: THREE.Object3D, orbModel: THREE.Object3D) {
    const meshOf = (model: THREE.Object3D, name: string): THREE.BufferGeometry => {
      const mesh = model.getObjectByName(name);
      if (!(mesh instanceof THREE.Mesh)) throw new Error(`模型里找不到部件 ${name}`);
      return mesh.geometry;
    };
    const make = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, MAX_PICKUPS);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.meshes = {
      crystal: make(
        meshOf(crystalModel, 'crystal'),
        new THREE.MeshStandardMaterial({ color: 0x3fc0f0, emissive: 0x1a7fb8, emissiveIntensity: 0.7, roughness: 0.3 }),
      ),
      orb: make(
        meshOf(orbModel, 'core'),
        new THREE.MeshStandardMaterial({ color: 0xff4455, emissive: 0xb01020, emissiveIntensity: 0.7, roughness: 0.3 }),
      ),
    };
    for (let index = 0; index < MAX_PICKUPS; index++) {
      this.items.push({ kind: 'crystal', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, alive: false, spin: 0 });
    }
  }

  spawn(kind: PickupKind, x: number, z: number, random: () => number): void {
    const item = this.items.find((candidate) => !candidate.alive);
    if (!item) return;
    item.kind = kind;
    item.x = x + (random() - 0.5) * 1.2;
    item.y = 1.2;
    item.z = z + (random() - 0.5) * 1.2;
    item.vx = (random() - 0.5) * 9;
    item.vy = 5 + random() * 5;
    item.vz = (random() - 0.5) * 9;
    item.age = 0;
    item.spin = random() * Math.PI * 2;
    item.alive = true;
  }

  /** 让它们飞 dt 秒。返回这一帧飞到玩家身上的水晶数和能量球数 */
  update(dt: number): readonly [number, number] {
    let crystals = 0;
    let orbs = 0;
    for (const item of this.items) {
      if (!item.alive) continue;
      item.age += dt;
      if (item.age < HOMING_DELAY) {
        item.vy -= 24 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        // 落到地上弹一下
        if (item.y < 0.6) {
          item.y = 0.6;
          item.vy = Math.abs(item.vy) * 0.45;
          item.vx *= 0.7;
          item.vz *= 0.7;
        }
        continue;
      }

      // 越飞越快地奔向玩家
      const dx = HOME.x - item.x;
      const dy = HOME.y - item.y;
      const dz = HOME.z - item.z;
      const distance = Math.hypot(dx, dy, dz) || 1;
      item.vx += (dx / distance) * 220 * dt;
      item.vy += (dy / distance) * 220 * dt;
      item.vz += (dz / distance) * 220 * dt;
      const speed = Math.hypot(item.vx, item.vy, item.vz);
      const capped = Math.min(speed, 48);
      const brake = speed > 0 ? capped / speed : 1;
      item.vx *= brake;
      item.vy *= brake;
      item.vz *= brake;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      if (distance < 1.2) {
        item.alive = false;
        if (item.kind === 'crystal') crystals++;
        else orbs++;
      }
    }
    return [crystals, orbs];
  }

  sync(time: number): void {
    this.counts.crystal = 0;
    this.counts.orb = 0;
    for (const item of this.items) {
      if (!item.alive) continue;
      this.matrix.compose(
        this.position.set(item.x, item.y + Math.sin(time * 6 + item.spin) * 0.08, item.z),
        this.quaternion.setFromAxisAngle(this.axis, item.spin + time * 4),
        this.scale,
      );
      this.meshes[item.kind].setMatrixAt(this.counts[item.kind]++, this.matrix);
    }
    for (const kind of ['crystal', 'orb'] as const) {
      const mesh = this.meshes[kind];
      mesh.count = this.counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    for (const item of this.items) item.alive = false;
  }

  dispose(): void {
    for (const mesh of Object.values(this.meshes)) {
      const material = mesh.material;
      if (!Array.isArray(material)) material.dispose();
      mesh.dispose();
    }
  }
}
