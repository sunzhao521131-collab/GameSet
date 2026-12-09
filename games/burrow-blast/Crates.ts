import * as THREE from 'three';
import { cloneModel, collectMaterials, loadModel } from './ModelLoader';

const CRATE_HP = 90;
const CRATE_RADIUS = 0.7;

/** 补给箱外观的兜底几何：GLB 还没加载完（或加载失败）时先撑一下 */
function buildFallback(): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xb0762f, roughness: 0.62, metalness: 0.12, flatShading: true });
  const trim = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.32, metalness: 0.88, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wood);
  group.add(body);
  for (const dir of [-1, 1]) {
    const bandV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.96), trim);
    bandV.position.x = dir * 0.26;
    const bandH = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), trim);
    bandH.position.y = dir * 0.26;
    group.add(bandV, bandH);
  }
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0x9ff6ff, toneMapped: false }),
  );
  core.position.z = 0.48;
  group.add(core);
  return group;
}

/** 光晕贴图：一圈径向渐变，补给箱在暗洞里也能被一眼看到 */
function glowTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(180, 255, 255, 0.95)');
    gradient.addColorStop(0.45, 'rgba(90, 220, 255, 0.35)');
    gradient.addColorStop(1, 'rgba(60, 180, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 漂浮补给箱：能被射爆，打碎后掉强力武器 */
export class Crate {
  readonly group = new THREE.Group();
  readonly radius = CRATE_RADIUS;
  readonly maxHp = CRATE_HP;
  hp = CRATE_HP;
  dead = false;
  x: number;
  y: number;

  private readonly baseY: number;
  private readonly phase = Math.random() * Math.PI * 2;
  private flash = 0;
  private readonly spin: THREE.Group;
  private readonly fallback: THREE.Group;
  private readonly halo: THREE.Sprite;
  private modelMaterials: THREE.MeshStandardMaterial[] = [];

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.baseY = y;

    // 发光光晕：不受光照影响，永远亮着
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0x9ff6ff,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.halo.scale.setScalar(2.6);
    this.halo.position.z = 0.6;
    this.group.add(this.halo);

    this.spin = new THREE.Group();
    this.fallback = buildFallback();
    this.spin.add(this.fallback);
    this.group.add(this.spin);
    this.group.position.set(x, y, 0.85);

    // 模型到位后替换兜底几何
    const url = new URL('./models/out/crate.glb', import.meta.url).href;
    loadModel(url)
      .then((template) => {
        if (this.dead) return;
        const model = cloneModel(template);
        model.rotation.y = -Math.PI / 2;
        this.modelMaterials = collectMaterials(model);
        this.fallback.visible = false;
        this.spin.add(model);
      })
      .catch(() => {
        // GLB 加载失败就继续用兜底几何
      });
  }

  /** 受击：返回这一下是否打碎 */
  hurt(amount: number, _kx = 0, _ky = 0): boolean {
    if (this.dead) return false;
    this.hp -= amount;
    this.flash = 0.14;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      return true;
    }
    return false;
  }

  update(dt: number, time: number): void {
    if (this.dead) return;
    const bob = Math.sin(time * 1.9 + this.phase) * 0.16;
    this.group.position.set(this.x, this.baseY + bob, 0.85);
    this.spin.rotation.y += dt * 0.9;
    this.spin.rotation.z = Math.sin(time * 1.2 + this.phase) * 0.08;
    this.halo.scale.setScalar(2.5 + Math.sin(time * 2.4 + this.phase) * 0.25);

    if (this.flash > 0) this.flash -= dt;
    const lit = this.flash > 0 ? Math.max(0, this.flash) * 8 : 0;
    for (const material of this.modelMaterials) {
      material.emissive.setHex(this.flash > 0 ? 0xffffff : 0x000000);
      material.emissiveIntensity = lit;
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) material.dispose();
    });
    const spriteMaterial = this.halo.material as THREE.SpriteMaterial;
    spriteMaterial.map?.dispose();
    spriteMaterial.dispose();
  }
}
