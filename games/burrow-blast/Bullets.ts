import * as THREE from 'three';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Enemy } from './Enemies';
import type { Player } from './Player';
import { glowTexture } from './Glow';

interface Bullet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  radius: number;
  friendly: boolean;
  pierce: number;
  explode: number;
  slow: number;
  flat: boolean;
  color: number;
  root: THREE.Group;
  core: THREE.Mesh;
  glow: THREE.Sprite;
}

export interface BulletTarget {
  x: number;
  y: number;
  radius: number;
  dead: boolean;
  hurt(amount: number, kx: number, ky: number): boolean;
}

export interface BulletWorld {
  readonly cave: Cave;
  readonly fx: Fx;
  readonly enemies: readonly Enemy[];
  readonly crates: readonly BulletTarget[];
  readonly boss: BulletTarget | null;
  readonly player: Player;
  onKill(enemy: Enemy): void;
  onBossHit(killed: boolean): void;
  onCrateBroken(crate: BulletTarget): void;
  onExplode(x: number, y: number, radius: number): void;
}

const PLAYER_COLOR = 0x7ff2ff;
const ENEMY_COLOR = 0xff7a6a;

/**
 * 子弹池：每颗子弹 = 一条拉长的发光弹体 + 一团贴脸光晕（Sprite 永远面向相机）。
 * 颜色按武器区分，形状按 stretch 区分（矿枪短、钉枪长、榴弹圆、冰霜细）。
 */
export class Bullets {
  readonly group = new THREE.Group();
  private readonly pool: Bullet[] = [];
  private readonly dartGeometry = new THREE.ConeGeometry(1, 2, 8); // 尖端朝 +Y
  private readonly orbGeometry = new THREE.SphereGeometry(1, 10, 8);
  private readonly glowMap = glowTexture();
  private readonly coreMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly glowMaterials = new Map<number, THREE.SpriteMaterial>();

  constructor(size = 140) {
    for (let i = 0; i < size; i += 1) {
      const root = new THREE.Group();
      const core = new THREE.Mesh(this.dartGeometry, this.coreMaterial(PLAYER_COLOR));
      core.frustumCulled = false;
      const glow = new THREE.Sprite(this.glowMaterial(PLAYER_COLOR));
      glow.scale.set(1.4, 0.7, 1);
      root.add(core, glow);
      root.visible = false;
      this.group.add(root);
      this.pool.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 0, radius: 0.14,
        friendly: true, pierce: 0, explode: 0, slow: 0, flat: false, color: PLAYER_COLOR,
        root, core, glow,
      });
    }
  }

  private coreMaterial(color: number): THREE.MeshBasicMaterial {
    let material = this.coreMaterials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        color,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
      });
      this.coreMaterials.set(color, material);
    }
    return material;
  }

  private glowMaterial(color: number): THREE.SpriteMaterial {
    let material = this.glowMaterials.get(color);
    if (!material) {
      material = new THREE.SpriteMaterial({
        map: this.glowMap,
        color,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
      });
      this.glowMaterials.set(color, material);
    }
    return material;
  }

  spawn(
    x: number,
    y: number,
    dx: number,
    dy: number,
    speed: number,
    dmg: number,
    friendly: boolean,
    radius = 0.14,
    life = 1.6,
    pierce = 0,
    explode = 0,
    slow = 0,
    flat = false,
    color = -1,
    stretch = 3.2,
  ): void {
    const bullet = this.pool.find((b) => !b.active);
    if (!bullet) return;
    const tint = color >= 0 ? color : friendly ? PLAYER_COLOR : ENEMY_COLOR;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = dx * speed;
    bullet.vy = dy * speed;
    bullet.life = life;
    bullet.dmg = dmg;
    bullet.pierce = pierce;
    bullet.explode = explode;
    bullet.slow = slow;
    bullet.flat = flat;
    bullet.radius = radius;
    bullet.friendly = friendly;
    bullet.color = tint;
    bullet.core.material = this.coreMaterial(tint);
    bullet.glow.material = this.glowMaterial(tint);
    bullet.root.visible = true;
    bullet.root.position.set(x, y, 1.15);

    // 光晕保持小而圆（Sprite 永远正对相机，拉长反而会和飞行方向对不上）
    // 视觉尺寸跟碰撞半径脱钩：碰撞可以很大，画面上必须是小弹丸
    const visual = Math.min(radius, 0.16);
    const halo = Math.min(0.42, visual * 2.6);
    const orb = stretch <= 1.3;
    bullet.core.geometry = orb ? this.orbGeometry : this.dartGeometry;
    if (flat) {
      bullet.core.scale.set(radius * 3.2, radius * 0.85, radius * 0.85);
      bullet.core.rotation.z = 0;
    } else if (orb) {
      // 圆弹（榴弹）：一颗发光的球
      bullet.core.scale.setScalar(visual * 1.5);
      bullet.core.rotation.z = 0;
    } else {
      // 锥形弹体：尖端朝速度方向，stretch 越大越长
      bullet.core.scale.set(visual * 0.5, visual * stretch * 1.3, visual * 0.5);
      bullet.core.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    }
    bullet.glow.scale.set(halo, halo, 1);
  }

  update(dt: number, world: BulletWorld): void {
    for (const b of this.pool) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        if (b.explode > 0) world.onExplode(b.x, b.y, b.explode);
        this.kill(b);
        continue;
      }
      // 拆小步，避免高速穿过 1 米岩块
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 0.3));
      const sub = dt / steps;
      for (let i = 0; i < steps; i += 1) {
        b.x += b.vx * sub;
        b.y += b.vy * sub;
        // 地形不可破坏：子弹只被岩壁挡下，不会啃穿洞窟
        if (world.cave.solidAt(b.x, b.y)) {
          if (b.explode > 0) world.onExplode(b.x, b.y, b.explode);
          world.fx.burst(b.x, b.y, 5, b.color, 6, 0.25, 0.1, 6);
          this.kill(b);
          break;
        }
        if (b.friendly && world.boss && !world.boss.dead) {
          const boss = world.boss;
          if (Math.hypot(boss.x - b.x, boss.y - b.y) < boss.radius + b.radius) {
            const speed = Math.hypot(b.vx, b.vy) || 1;
            const killed = boss.hurt(b.dmg, b.vx / speed, b.vy / speed);
            world.fx.burst(b.x, b.y, 5, b.color, 8, 0.26, 0.1, 6);
            world.onBossHit(killed);
            this.kill(b);
            break;
          }
        }
        if (b.friendly) {
          let hit = false;
          // 补给箱：能被射爆，打碎后掉强力武器
          for (const crate of world.crates) {
            if (crate.dead) continue;
            if (Math.hypot(crate.x - b.x, crate.y - b.y) >= crate.radius + b.radius) continue;
            if (crate.hurt(b.dmg, 0, 0)) world.onCrateBroken(crate);
            world.fx.burst(b.x, b.y, 6, 0xffe1a0, 7, 0.26, 0.1, 5);
            if (b.pierce > 0) {
              b.pierce -= 1;
              continue;
            }
            hit = true;
            break;
          }
          if (hit) {
            this.kill(b);
            break;
          }
          for (const enemy of world.enemies) {
            if (enemy.dead) continue;
            if (Math.hypot(enemy.x - b.x, enemy.y - b.y) < enemy.radius + b.radius) {
              const speed = Math.hypot(b.vx, b.vy) || 1;
              const nx = b.vx / speed;
              const ny = b.vy / speed;
              if (b.slow > 0) enemy.slowTimer = Math.max(enemy.slowTimer, b.slow);
              const killed = enemy.hurt(b.dmg, nx, ny);
              world.fx.burst(b.x, b.y, 6, b.color, 8, 0.28, 0.1, 6);
              world.fx.burst(b.x, b.y, 3, 0xffffff, 4, 0.18, 0.08, 2);
              if (killed) world.onKill(enemy);
              if (b.explode > 0) {
                world.onExplode(b.x, b.y, b.explode);
                this.kill(b);
                hit = true;
                break;
              }
              if (b.pierce > 0) {
                b.pierce -= 1;
                continue;
              }
              hit = true;
              break;
            }
          }
          if (hit) {
            this.kill(b);
            break;
          }
        } else if (world.player.alive && Math.hypot(world.player.x - b.x, world.player.y - b.y) < 0.55 + b.radius) {
          if (world.player.hurt(1, b.x - b.vx * 0.1, b.y - b.vy * 0.1)) {
            world.fx.burst(b.x, b.y, 9, b.color, 9, 0.35, 0.12);
          }
          this.kill(b);
          break;
        }
      }
      if (b.active) b.root.position.set(b.x, b.y, 1.15);
    }
  }

  reset(): void {
    for (const b of this.pool) this.kill(b);
  }

  private kill(b: Bullet): void {
    b.active = false;
    b.root.visible = false;
  }

  dispose(): void {
    this.dartGeometry.dispose();
    this.orbGeometry.dispose();
    this.glowMap.dispose();
    for (const material of this.coreMaterials.values()) material.dispose();
    for (const material of this.glowMaterials.values()) material.dispose();
    this.group.clear();
  }
}
