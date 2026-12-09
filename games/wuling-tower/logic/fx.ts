/**
 * 战斗特效：弹射光束、爆炸 / 践踏光环、伤害数字。
 * 全部池化复用；伤害数字是 DOM 元素（相机固定，投影一次即可），同屏 ≤ 40。
 */
import * as THREE from 'three';

export interface Registry {
  track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T;
}

interface Beam {
  line: THREE.Line;
  material: THREE.LineBasicMaterial;
  active: boolean;
  life: number;
  total: number;
}

interface Ring {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  total: number;
  fromScale: number;
  toScale: number;
}

interface DamageNumber {
  el: HTMLElement;
  active: boolean;
  life: number;
  total: number;
}

interface Flash {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  total: number;
  fromScale: number;
  toScale: number;
  peak: number;
}

/** 弹道拖尾：沿飞行路径留下的小光点 */
interface TrailDot {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  total: number;
  size: number;
}

const BEAM_COUNT = 72;
const RING_COUNT = 28;
const FLASH_COUNT = 24;
const TRAIL_COUNT = 160;
const NUMBER_COUNT = 40;

/** 程序化径向渐变贴图：所有光晕共用，做出柔和的 Bloom 感 */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.3, 'rgba(255,255,255,0.62)');
    gradient.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

let glowTexture: THREE.CanvasTexture | null = null;

/** 全局共享的径向渐变贴图（弹道光晕与命中闪光共用，dispose 时统一释放） */
export function getGlowTexture(): THREE.CanvasTexture {
  if (!glowTexture) glowTexture = makeGlowTexture();
  return glowTexture;
}

export class Fx {
  private readonly beams: Beam[] = [];
  private readonly rings: Ring[] = [];
  private readonly flashes: Flash[] = [];
  private readonly trails: TrailDot[] = [];
  private readonly numbers: DamageNumber[] = [];
  private readonly camera: THREE.Camera;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly projection = new THREE.Vector3();
  private readonly tmpTo = new THREE.Vector3();
  private trailCursor = 0;

  constructor(scene: THREE.Scene, camera: THREE.Camera, registry: Registry, numberLayer: HTMLElement) {
    this.camera = camera;

    const beamGeo = registry.track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]));
    for (let i = 0; i < BEAM_COUNT; i += 1) {
      const material = registry.track(new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0 }));
      const line = new THREE.Line(beamGeo, material);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.beams.push({ line, material, active: false, life: 0, total: 0.12 });
      this.disposables.push(material);
    }

    const ringGeo = registry.track(new THREE.RingGeometry(0.84, 1, 32));
    for (let i = 0; i < RING_COUNT; i += 1) {
      const material = registry.track(
        new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      );
      const mesh = new THREE.Mesh(ringGeo, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, material, active: false, life: 0, total: 0.4, fromScale: 1, toScale: 2 });
      this.disposables.push(material);
    }

    // 命中闪光：柔和光晕贴图（Billboard，永远面向相机）
    const glowTex = getGlowTexture();
    this.disposables.push(glowTex);
    for (let i = 0; i < FLASH_COUNT; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe6a0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.scale.setScalar(0.5);
      scene.add(sprite);
      this.flashes.push({ sprite, material, active: false, life: 0, total: 0.2, fromScale: 0.3, toScale: 1.4, peak: 0.9 });
      this.disposables.push(material);
    }

    // 弹道拖尾光点
    for (let i = 0; i < TRAIL_COUNT; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe0a0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.scale.setScalar(0.2);
      scene.add(sprite);
      this.trails.push({ sprite, material, active: false, life: 0, total: 0.2, size: 0.2 });
      this.disposables.push(material);
    }

    for (let i = 0; i < NUMBER_COUNT; i += 1) {
      const el = document.createElement('span');
      el.className = 'wt-dmg';
      el.style.display = 'none';
      numberLayer.append(el);
      this.numbers.push({ el, active: false, life: 0, total: 0.65 });
    }
  }

  /** 一次链电 / 连锁的光束 */
  beam(from: THREE.Vector3, to: THREE.Vector3, color = 0x9fe8ff, life = 0.12): void {
    const item = this.beams.find((b) => !b.active);
    if (!item) return;
    const positions = item.line.geometry.attributes.position as THREE.BufferAttribute;
    positions.setXYZ(0, from.x, from.y, from.z);
    positions.setXYZ(1, to.x, to.y, to.z);
    positions.needsUpdate = true;
    item.material.color.setHex(color);
    item.material.opacity = 0.9;
    item.line.visible = true;
    item.active = true;
    item.life = life;
    item.total = life;
  }

  /** 爆炸 / 践踏 / 喷发预警的光环 */
  ring(position: THREE.Vector3, color: number, toScale = 2, total = 0.4): void {
    const item = this.rings.find((r) => !r.active);
    if (!item) return;
    item.mesh.position.set(position.x, 0.08, position.z);
    item.material.color.setHex(color);
    item.material.opacity = 0.7;
    item.mesh.visible = true;
    item.active = true;
    item.life = total;
    item.total = total;
    item.fromScale = 0.6;
    item.toScale = toScale;
    item.mesh.scale.setScalar(item.fromScale);
  }

  /** 命中闪光：柔和光晕（炮口 / 命中点 / 爆炸核心） */
  flash(position: THREE.Vector3, color: number, size = 0.5, life = 0.2): void {
    const item = this.flashes.find((f) => !f.active);
    if (!item) return;
    item.sprite.position.set(position.x, position.y, position.z);
    item.material.color.setHex(color);
    item.material.opacity = 0.9;
    item.sprite.visible = true;
    item.active = true;
    item.life = life;
    item.total = life;
    item.fromScale = size * 0.4;
    item.toScale = size * 1.6;
    item.peak = 0.85;
    item.sprite.scale.setScalar(item.fromScale);
  }

  /** 弹道拖尾光点（环形复用，O(1)） */
  trail(position: THREE.Vector3, color: number, size = 0.2, life = 0.22): void {
    const item = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % this.trails.length;
    item.sprite.position.set(position.x, position.y, position.z);
    item.material.color.setHex(color);
    item.material.opacity = 0.85;
    item.sprite.visible = true;
    item.sprite.scale.setScalar(size);
    item.active = true;
    item.life = life;
    item.total = life;
    item.size = size;
  }

  /** 迸射火花：以中心向随机方向飞的短光束 */  sparks(position: THREE.Vector3, color: number, count = 4, spread = 1.2): void {
    for (let i = 0; i < count; i += 1) {
      const dx = Math.random() * 2 - 1;
      const dy = Math.random() * 1.2;
      const dz = Math.random() * 2 - 1;
      const len = Math.hypot(dx, dy, dz) || 1;
      const reach = spread * (0.6 + Math.random() * 0.8);
      const from = this.projection.set(position.x, position.y, position.z);
      const to = this.tmpTo.set(
        position.x + (dx / len) * reach,
        position.y + (dy / len) * reach,
        position.z + (dz / len) * reach,
      );
      this.beam(from, to, color, 0.16);
    }
  }

  /** 命中 / 击杀爆发：光环 + 闪光 + 火花三件套 */
  burst(position: THREE.Vector3, color: number, scale = 1): void {
    this.ring(position, color, scale * 1.5, 0.3);
    if (scale > 1.1) this.ring(position, color, scale * 2.1, 0.42);
    this.flash(position, color, scale * 0.8, 0.18);
    this.sparks(position, color, scale > 1.3 ? 11 : 6, scale * 1.15);
  }

  /** 伤害数字：投影一次，CSS 上浮动画 */
  number(position: THREE.Vector3, value: number, crit = false): void {
    const item = this.numbers.find((n) => !n.active);
    if (!item) return;
    this.projection.copy(position);
    this.projection.y += 0.8;
    this.projection.project(this.camera);
    if (this.projection.z > 1) return;
    const x = (this.projection.x * 0.5 + 0.5) * 100;
    const y = (-this.projection.y * 0.5 + 0.5) * 100;
    item.el.textContent = String(Math.max(1, Math.round(value)));
    item.el.style.display = 'block';
    item.el.style.left = `${x.toFixed(2)}%`;
    item.el.style.top = `${y.toFixed(2)}%`;
    item.el.classList.toggle('is-crit', crit);
    item.el.style.setProperty('--wt-dmg-x', `${(Math.random() * 24 - 12).toFixed(1)}px`);
    item.active = true;
    item.life = item.total;
    // 触发 CSS 动画重放
    item.el.style.animation = 'none';
    void item.el.offsetWidth;
    item.el.style.animation = '';
  }

  update(dt: number): void {
    for (const beam of this.beams) {
      if (!beam.active) continue;
      beam.life -= dt;
      beam.material.opacity = Math.max(0, (beam.life / beam.total) * 0.9);
      if (beam.life <= 0) {
        beam.active = false;
        beam.line.visible = false;
      }
    }
    for (const ring of this.rings) {
      if (!ring.active) continue;
      ring.life -= dt;
      const t = 1 - Math.max(0, ring.life / ring.total);
      ring.mesh.scale.setScalar(ring.fromScale + (ring.toScale - ring.fromScale) * t);
      ring.material.opacity = Math.max(0, 0.7 * (1 - t));
      if (ring.life <= 0) {
        ring.active = false;
        ring.mesh.visible = false;
      }
    }
    for (const flash of this.flashes) {
      if (!flash.active) continue;
      flash.life -= dt;
      const t = 1 - Math.max(0, flash.life / flash.total);
      const s = flash.fromScale + (flash.toScale - flash.fromScale) * Math.min(1, t * 1.7);
      flash.sprite.scale.setScalar(s);
      flash.material.opacity = Math.max(0, flash.peak * (1 - t));
      if (flash.life <= 0) {
        flash.active = false;
        flash.sprite.visible = false;
      }
    }
    for (const dot of this.trails) {
      if (!dot.active) continue;
      dot.life -= dt;
      const t = 1 - Math.max(0, dot.life / dot.total);
      dot.sprite.scale.setScalar(dot.size * (1 + t * 1.8));
      dot.material.opacity = Math.max(0, 0.85 * (1 - t));
      if (dot.life <= 0) {
        dot.active = false;
        dot.sprite.visible = false;
      }
    }
    for (const number of this.numbers) {
      if (!number.active) continue;
      number.life -= dt;
      if (number.life <= 0) {
        number.active = false;
        number.el.style.display = 'none';
      }
    }
  }

  /** 清掉所有正在播的特效（重开时调用） */
  reset(): void {
    for (const beam of this.beams) {
      beam.active = false;
      beam.line.visible = false;
    }
    for (const ring of this.rings) {
      ring.active = false;
      ring.mesh.visible = false;
    }
    for (const flash of this.flashes) {
      flash.active = false;
      flash.sprite.visible = false;
    }
    for (const dot of this.trails) {
      dot.active = false;
      dot.sprite.visible = false;
    }
    for (const number of this.numbers) {
      number.active = false;
      number.el.style.display = 'none';
    }
  }

  dispose(): void {
    for (const number of this.numbers) number.el.remove();
    this.disposables.forEach((item) => item.dispose());
  }
}
