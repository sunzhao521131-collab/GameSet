import * as THREE from 'three';
import { WEAPONS, type WeaponKind } from './Rules';
import { cloneModel, collectMaterials, loadModel } from './ModelLoader';
import { glowTexture } from './Glow';

const FILES: Partial<Record<WeaponKind, string>> = {
  shotgun: 'drop_shotgun',
  nail: 'drop_nail',
  grenade: 'drop_grenade',
  frost: 'drop_frost',
};

/** 掉落武器：浮空 + 光晕 + 自转，模型加载失败就退回一个发光的方块 */
export class Drop {
  readonly group = new THREE.Group();
  readonly kind: WeaponKind;
  x: number;
  y: number;
  life = 18;
  dead = false;

  private readonly baseY: number;
  private readonly spin = new THREE.Group();
  private readonly halo: THREE.Sprite;
  private readonly fallback: THREE.Mesh;
  private readonly phase = Math.random() * Math.PI * 2;
  private readonly fallbackMaterial: THREE.MeshStandardMaterial;
  private modelMaterials: THREE.MeshStandardMaterial[] = [];

  constructor(x: number, y: number, kind: WeaponKind) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.baseY = y;
    const color = WEAPONS[kind].color;

    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.halo.scale.setScalar(1.9);
    this.halo.position.z = 0.1;
    this.group.add(this.halo);

    this.fallbackMaterial = new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.8,
      roughness: 0.3,
      flatShading: true,
    });
    this.fallback = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), this.fallbackMaterial);
    this.spin.add(this.fallback);
    this.group.add(this.spin);
    this.group.position.set(x, y, 0.85);

    const file = FILES[kind];
    if (file) {
      const url = new URL(`./models/out/${file}.glb`, import.meta.url).href;
      loadModel(url)
        .then((template) => {
          if (this.dead) return;
          const model = cloneModel(template);
          model.rotation.y = -Math.PI / 2; // 枪口朝屏幕右
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);
          const scale = 1.0 / Math.max(size.x, size.y, size.z, 0.001);
          model.scale.setScalar(scale);
          const center = new THREE.Vector3();
          box.getCenter(center);
          model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
          this.modelMaterials = collectMaterials(model);
          for (const material of this.modelMaterials) {
            const name = material.name.toLowerCase();
            if (name.includes('glow') || name.includes('gold') || name.includes('honey') || name.includes('ice')) {
              material.emissive.copy(material.color);
              material.emissiveIntensity = 0.3;
            }
          }
          this.fallback.visible = false;
          this.spin.add(model);
        })
        .catch(() => {
          // 加载失败就继续用发光方块
        });
    }
  }

  update(dt: number, time: number): void {
    if (this.dead) return;
    this.life -= dt;
    const bob = Math.sin(time * 2.4 + this.phase) * 0.12;
    this.group.position.set(this.x, this.baseY + bob, 0.85);
    this.spin.rotation.y += dt * 1.8;
    this.spin.rotation.z = Math.sin(time * 1.6 + this.phase) * 0.12;
    this.halo.scale.setScalar(1.9 + Math.sin(time * 3 + this.phase) * 0.2);
  }

  dispose(): void {
    this.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) material.dispose();
    });
    this.fallbackMaterial.dispose();
    const spriteMaterial = this.halo.material as THREE.SpriteMaterial;
    spriteMaterial.map?.dispose();
    spriteMaterial.dispose();
  }
}
