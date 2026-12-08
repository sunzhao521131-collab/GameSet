import * as THREE from 'three';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Enemy } from './Enemies';
import type { Player } from './Player';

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
  terrain: number;
  pierce: number;
  explode: number;
  slow: number;
  flat: boolean;
  mesh: THREE.Mesh;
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
  readonly boss: BulletTarget | null;
  readonly player: Player;
  onKill(enemy: Enemy): void;
  onBossHit(killed: boolean): void;
  onExplode(x: number, y: number, radius: number): void;
}

const PLAYER_COLOR = 0x7ff2ff;
const ENEMY_COLOR = 0xff7a6a;

/** 子弹池：玩家和敌人共用一套几何，只是材质颜色不同 */
export class Bullets {
  readonly group = new THREE.Group();
  private readonly pool: Bullet[] = [];
  private readonly geometry = new THREE.SphereGeometry(1, 6, 5);
  private readonly playerMaterial = new THREE.MeshBasicMaterial({
    color: PLAYER_COLOR,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.95,
  });
  private readonly enemyMaterial = new THREE.MeshBasicMaterial({
    color: ENEMY_COLOR,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.95,
  });

  constructor(size = 120) {
    for (let i = 0; i < size; i += 1) {
      const mesh = new THREE.Mesh(this.geometry, this.playerMaterial);
      mesh.visible = false;
      mesh.scale.setScalar(0.14);
      mesh.frustumCulled = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pool.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 0, radius: 0.14,
        friendly: true, terrain: 0, pierce: 0, explode: 0, slow: 0, flat: false, mesh,
      });
    }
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
    terrain = 0,
    pierce = 0,
    explode = 0,
    slow = 0,
    flat = false,
  ): void {
    const bullet = this.pool.find((b) => !b.active);
    if (!bullet) return;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = dx * speed;
    bullet.vy = dy * speed;
    bullet.life = life;
    bullet.dmg = dmg;
    bullet.terrain = terrain;
    bullet.pierce = pierce;
    bullet.explode = explode;
    bullet.slow = slow;
    bullet.flat = flat;
    bullet.radius = radius;
    bullet.friendly = friendly;
    bullet.mesh.material = friendly ? this.playerMaterial : this.enemyMaterial;
    bullet.mesh.visible = true;
    bullet.mesh.position.set(x, y, 1.15);
    if (flat) {
      bullet.mesh.scale.set(radius * 3.2, radius * 0.85, radius);
    } else {
      // 顺速度方向拉长，看起来像一道光束而不是一颗豆子
      bullet.mesh.scale.set(radius * 2.6, radius * 0.9, radius);
      bullet.mesh.rotation.z = Math.atan2(dy, dx);
    }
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
        const cx = Math.floor(b.x);
        const cy = Math.floor(b.y);
        if (b.terrain > 0 && world.cave.damageAt(cx, cy, b.terrain)) {
          world.fx.burst(cx + 0.5, cy + 0.5, 5, 0xc9b79a, 6, 0.4, 0.13);
        }
        if (world.cave.solidAt(b.x, b.y)) {
          if (b.explode > 0) world.onExplode(b.x, b.y, b.explode);
          world.fx.burst(b.x, b.y, 4, b.friendly ? PLAYER_COLOR : ENEMY_COLOR, 5, 0.25, 0.1, 6);
          this.kill(b);
          break;
        }
        if (b.friendly && world.boss && !world.boss.dead) {
          const boss = world.boss;
          if (Math.hypot(boss.x - b.x, boss.y - b.y) < boss.radius + b.radius) {
            const speed = Math.hypot(b.vx, b.vy) || 1;
            const killed = boss.hurt(b.dmg, b.vx / speed, b.vy / speed);
            world.fx.burst(b.x, b.y, 4, 0xfff0c0, 7, 0.26, 0.1, 6);
            world.onBossHit(killed);
            this.kill(b);
            break;
          }
        }
        if (b.friendly) {
          let hit = false;
          for (const enemy of world.enemies) {
            if (enemy.dead) continue;
            if (Math.hypot(enemy.x - b.x, enemy.y - b.y) < enemy.radius + b.radius) {
              const speed = Math.hypot(b.vx, b.vy) || 1;
              const nx = b.vx / speed;
              const ny = b.vy / speed;
              if (b.slow > 0) enemy.slowTimer = Math.max(enemy.slowTimer, b.slow);
              const killed = enemy.hurt(b.dmg, nx, ny);
              world.fx.burst(b.x, b.y, 5, 0xfff0c0, 7, 0.28, 0.11, 6);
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
          if (world.player.hurt(1, b.x - b.vx * 0.1, b.y - b.vy * 0.1)) world.fx.burst(b.x, b.y, 8, 0xff9a6a, 8, 0.35, 0.12);
          this.kill(b);
          break;
        }
      }
      if (b.active) b.mesh.position.set(b.x, b.y, 1.15);
    }
  }

  reset(): void {
    for (const b of this.pool) this.kill(b);
  }

  private kill(b: Bullet): void {
    b.active = false;
    b.mesh.visible = false;
  }

  dispose(): void {
    this.geometry.dispose();
    this.playerMaterial.dispose();
    this.enemyMaterial.dispose();
    this.group.clear();
  }
}
