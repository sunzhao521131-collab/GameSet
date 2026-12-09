import * as THREE from 'three';
import { layerHpScale } from './Rules';
import { cloneModel, collectMaterials, loadModel } from './ModelLoader';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Sfx } from './Sfx';

export interface BossWorld {
  readonly cave: Cave;
  readonly fx: Fx;
  readonly sfx: Sfx;
  readonly player: { x: number; y: number; alive: boolean; hurt(amount: number, fromX?: number, fromY?: number): boolean };
  spawnGrub(x: number, y: number): void;
  hazard(x: number, y: number, dx: number, dy: number, speed: number, radius: number, life: number, flat?: boolean): void;
  shake(amount: number): void;
}

type Action = 'idle' | 'slam' | 'fan' | 'summon' | 'rocks';

const MAX_HP = 1000;

/**
 * 岩心巨像：每层末的 Boss。
 * 三个阶段都靠「预告 → 出手」的节奏，不做瞬发秒人：
 * 1. 砸地冲击波，2. 召唤岩壳虫 + 扇形弹幕，3. 狂暴 + 顶部落石。
 */
export class Boss {
  readonly group = new THREE.Group();
  readonly radius = 2.0;
  readonly maxHp: number;
  hp: number;
  x: number;
  y: number;
  phase = 1;
  dead = false;

  private readonly cave: Cave;
  private readonly coreMaterial: THREE.MeshBasicMaterial;
  private readonly plateMaterial: THREE.MeshStandardMaterial;
  private readonly body: THREE.Group;
  /** 占位几何：模型加载好后隐藏 */
  private readonly fallback = new THREE.Group();
  /** 晶核自带的小灯：Boss 离开玩家灯光范围时也不至于黑成一团 */
  private readonly glow = new THREE.PointLight(0x57e0ff, 3.2, 7, 2);
  private modelMaterials: THREE.MeshStandardMaterial[] = [];
  private coreMaterials: THREE.MeshStandardMaterial[] = [];
  private intro = 1.4;
  private actionTimer = 2.4;
  private telegraph = 0;
  private action: Action = 'idle';
  private time = 0;
  private facing = -1;
  private hitFlash = 0;

  constructor(x: number, y: number, layer: number, cave: Cave) {
    this.x = x;
    this.y = y;
    this.cave = cave;
    this.maxHp = Math.round(MAX_HP * layerHpScale(layer));
    this.hp = this.maxHp;

    this.plateMaterial = new THREE.MeshStandardMaterial({ color: 0x6f5140, roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3b2e28, roughness: 0.95, flatShading: true });
    this.coreMaterial = new THREE.MeshBasicMaterial({ color: 0x57e0ff, toneMapped: false });

    this.body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 1.5), this.plateMaterial);
    torso.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.1), dark);
    head.position.y = 2.1;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), this.plateMaterial);
    jaw.position.set(0, 1.75, 0.2);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), this.coreMaterial);
    core.position.set(0, 1.0, 0.85);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.7, 0.9), this.plateMaterial);
      arm.position.set(side * 1.75, 0.55, 0);
      arm.rotation.z = side * 0.16;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 1.0), dark);
      leg.position.set(side * 0.75, -0.95, 0);
      this.fallback.add(arm, leg);
    }
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.1), this.coreMaterial);
    eye.position.set(0.28, 2.15, 0.56);
    const eye2 = eye.clone();
    eye2.position.x = -0.28;
    this.fallback.add(torso, head, jaw, core, eye, eye2);
    this.glow.position.set(0, 0.6, 2.3);
    this.body.add(this.fallback, this.glow);
    this.group.add(this.body);
    this.loadModel();
    this.group.position.set(x, y, 0.9);
    this.group.scale.setScalar(0.85);
  }

  /** 换成 Forma 做的岩心巨像；失败继续用占位几何 */
  private loadModel(): void {
    const url = new URL('./models/out/boss.glb', import.meta.url).href;
    loadModel(url)
      .then((template) => {
        if (this.dead) return;
        const model = cloneModel(template);
        model.rotation.y = -Math.PI / 2; // 面朝屏幕右
        model.scale.setScalar(0.85);
        model.position.y = -0.95;
        this.modelMaterials = collectMaterials(model);
        for (const material of this.modelMaterials) {
          const name = material.name.toLowerCase();
          if (name.includes('core') || name.includes('eye')) {
            material.emissive.copy(material.color);
            material.emissiveIntensity = 1.8;
            if (name.includes('core')) this.coreMaterials.push(material);
          } else if (name.includes('crystal')) {
            material.emissive.copy(material.color);
            material.emissiveIntensity = 1.2;
          }
        }
        this.fallback.visible = false;
        this.body.add(model);
      })
      .catch(() => {
        // 加载失败：占位几何继续用
      });
  }

  /** 晶核发光色：占位核心和模型晶核一起换色 */
  private setCoreColor(hex: number): void {
    this.coreMaterial.color.setHex(hex);
    this.glow.color.setHex(hex);
    for (const material of this.coreMaterials) {
      material.emissive.setHex(hex);
      material.emissiveIntensity = 1.8;
    }
  }

  get alive(): boolean {
    return !this.dead;
  }

  hurt(amount: number, kx: number, ky: number): boolean {
    if (this.dead) return false;
    this.hp -= amount;
    this.hitFlash = 0.1;
    void kx;
    void ky;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      return true;
    }
    return false;
  }

  update(dt: number, world: BossWorld): void {
    if (this.dead) return;
    this.time += dt;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.plateMaterial.emissive = new THREE.Color(0xffffff);
      this.plateMaterial.emissiveIntensity = this.hitFlash * 5;
    } else {
      this.plateMaterial.emissiveIntensity = 0;
    }
    for (const material of this.modelMaterials) {
      if (this.hitFlash > 0 && !this.coreMaterials.includes(material)) {
        material.emissive.setHex(0xffffff);
        material.emissiveIntensity = Math.max(0, this.hitFlash) * 6;
      } else if (this.hitFlash <= 0 && !this.coreMaterials.includes(material)) {
        material.emissiveIntensity = 0;
      }
    }

    if (this.intro > 0) {
      this.intro -= dt;
      this.group.position.set(this.x, this.y + Math.sin(this.time * 12) * 0.06, 0.9);
      this.setCoreColor(Math.floor(this.time * 8) % 2 === 0 ? 0xffffff : 0x57e0ff);
      if (this.intro <= 0) this.setCoreColor(0x57e0ff);
      return;
    }

    const ratio = this.hp / this.maxHp;
    this.phase = ratio > 0.6 ? 1 : ratio > 0.25 ? 2 : 3;
    this.setCoreColor(this.phase === 1 ? 0x57e0ff : this.phase === 2 ? 0xffc457 : 0xff6a4a);

    const px = world.player.x;
    const py = world.player.y;
    const dx = px - this.x;
    const dy = py - this.y;
    this.facing = dx < 0 ? -1 : 1;

    // 走动：保持中距离。太远才靠近，贴太近就退，不会一直把玩家顶在墙角
    const distance = Math.abs(dx);
    const speed = this.phase === 3 ? 2.9 : 2.2;
    const desired = 5.5;
    let move = 0;
    if (distance > desired + 1) move = Math.sign(dx) * speed;
    else if (distance < desired - 1.5) move = -Math.sign(dx) * speed * 0.8;
    if (move !== 0) {
      const nx = this.x + move * dt;
      if (!this.cave.boxHits(nx, this.y, this.radius * 0.7, this.radius * 0.7)) this.x = nx;
    }
    // 悬浮在玩家同一层：不追台阶，保证两边能互相看见、能对射
    const hover = world.player.y + 1.2;
    this.y += Math.max(-2.2, Math.min(2.2, (hover - this.y) * 3)) * dt;
    this.y = Math.max(4, Math.min(this.cave.height - 6, this.y));
    void dy;

    // 出手节奏
    const tempo = this.phase === 3 ? 1.5 : this.phase === 2 ? 1.15 : 1;
    if (this.telegraph > 0) {
      this.telegraph -= dt;
      this.setCoreColor(Math.floor(this.time * 16) % 2 === 0 ? 0xffffff : 0xff6a4a);
      if (this.telegraph <= 0) this.execute(world);
    } else {
      this.actionTimer -= dt / tempo;
      if (this.actionTimer <= 0) {
        this.action = this.pickAction();
        this.telegraph = 0.45;
        this.actionTimer = this.phase === 1 ? 3.2 : this.phase === 2 ? 2.6 : 2.2;
        world.sfx.play('roar');
      }
    }

    // 身体与动作表现
    const bob = Math.sin(this.time * 3.4) * 0.08;
    this.group.position.set(this.x, this.y + bob, 0.9);
    this.body.rotation.z = Math.sin(this.time * 2.2) * 0.03;
    this.body.scale.x = this.facing * (this.telegraph > 0 ? 1.06 : 1);
    this.body.rotation.y = Math.sin(this.time * 6) * (this.telegraph > 0 ? 0.12 : 0.02);

    // 接触伤害
    if (world.player.alive && Math.hypot(px - this.x, py - this.y) < this.radius + 0.5) {
      world.player.hurt(1, this.x, this.y);
    }
  }

  private pickAction(): Action {
    if (this.phase === 1) return 'slam';
    if (this.phase === 2) return this.action === 'summon' ? 'fan' : 'summon';
    return this.action === 'rocks' ? 'fan' : 'rocks';
  }

  private execute(world: BossWorld): void {
    switch (this.action) {
      case 'slam': {
        world.sfx.play('slam');
        world.shake(0.35);
        world.fx.burst(this.x, this.y - 1.4, 26, 0xc9a06a, 12, 0.7, 0.2);
        for (const dir of [-1, 1]) {
          world.hazard(this.x + dir * 1.6, this.y - 1.5, dir, 0, 12, 0.5, 2.2, true);
        }
        break;
      }
      case 'fan': {
        world.sfx.play('shoot');
        const base = Math.atan2(world.player.y - this.y, world.player.x - this.x);
        for (let i = -2; i <= 2; i += 1) {
          const angle = base + i * 0.16;
          world.hazard(this.x, this.y + 0.9, Math.cos(angle), Math.sin(angle), 10, 0.34, 3.2);
        }
        break;
      }
      case 'summon': {
        world.sfx.play('wave');
        world.spawnGrub(this.x - 4.5, this.y - 1.5);
        world.spawnGrub(this.x + 4.5, this.y - 1.5);
        world.fx.burst(this.x, this.y - 1.6, 16, 0x9a7a6a, 8, 0.6, 0.18);
        break;
      }
      case 'rocks': {
        world.sfx.play('slam');
        world.shake(0.2);
        for (let i = 0; i < 3; i += 1) {
          const rx = world.player.x + (i - 1) * 2.6;
          world.hazard(rx, world.player.y + 10, 0, -1, 9, 0.8, 2.4);
          world.fx.burst(rx, world.player.y + 11, 4, 0xffb45a, 2, 0.4, 0.1, 0);
        }
        break;
      }
      default:
        break;
    }
    this.action = 'idle';
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const material = node.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    });
    this.plateMaterial.dispose();
    this.coreMaterial.dispose();
  }
}
