import * as THREE from 'three';
import { ENEMIES, RULES, layerHpScale, layerSpeedScale, type EnemyKind } from './Rules';
import type { Cave } from './Cave';
import type { Fx } from './Fx';
import type { Sfx } from './Sfx';

export interface EnemyWorld {
  readonly cave: Cave;
  readonly fx: Fx;
  readonly sfx: Sfx;
  readonly player: { x: number; y: number; hurt(amount: number, fromX?: number, fromY?: number): boolean; readonly alive: boolean };
  spawnEnemyBullet(x: number, y: number, dx: number, dy: number, speed: number): void;
}

const PALETTE: Record<EnemyKind, { body: number; accent: number }> = {
  bat: { body: 0x6b6f8f, accent: 0xd9d3e6 },
  grub: { body: 0x7d5a3c, accent: 0xe0b070 },
  worm: { body: 0x9a5a6b, accent: 0xffd0a0 },
  spitter: { body: 0x4f8f6a, accent: 0xd8ff9a },
  turret: { body: 0x6a3f7a, accent: 0xff8adf },
};

export class Enemy {
  readonly kind: EnemyKind;
  readonly group = new THREE.Group();
  readonly radius: number;
  readonly maxHp: number;
  hp: number;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  dead = false;

  private readonly speed: number;
  private readonly touch: number;
  private phase = Math.random() * Math.PI * 2;
  private timer = 0;
  private digTimer = 0;
  private onGroundRecently = false;
  private wake = 1.0;
  slowTimer = 0;
  private hitFlash = 0;
  private readonly body: THREE.Mesh;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;


  constructor(kind: EnemyKind, x: number, y: number, layer: number) {
    this.kind = kind;
    const def = ENEMIES[kind];
    this.radius = def.radius;
    this.maxHp = Math.round(def.hp * layerHpScale(layer));
    this.hp = this.maxHp;
    this.speed = def.speed * layerSpeedScale(layer);
    this.touch = def.touch;
    this.x = x;
    this.y = y;

    const colors = PALETTE[kind];
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.8, flatShading: true });
    const accent = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.6, flatShading: true });

    let geometry: THREE.BufferGeometry = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    if (kind === 'bat') geometry = new THREE.SphereGeometry(0.36, 8, 6);
    if (kind === 'grub') geometry = new THREE.CapsuleGeometry(0.34, 0.4, 3, 8);
    if (kind === 'worm') geometry = new THREE.ConeGeometry(0.42, 1.0, 7);
    if (kind === 'spitter') geometry = new THREE.DodecahedronGeometry(0.44, 0);
    if (kind === 'turret') geometry = new THREE.OctahedronGeometry(0.62, 0);
    this.body = new THREE.Mesh(geometry, this.bodyMaterial);
    this.group.add(this.body);

    if (kind === 'bat') {
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.3), accent);
        wing.position.set(side * 0.46, 0.12, -0.05);
        wing.rotation.z = side * 0.55;
        wing.rotation.y = side * 0.25;
        this.group.add(wing);
      }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff5c7a }));
      eye.position.set(0.22, 0.12, 0.3);
      this.group.add(eye);
    } else if (kind === 'grub') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), accent);
      shell.position.y = 0.12;
      this.group.add(shell);
    } else if (kind === 'worm') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 6), accent);
      tip.position.y = 0.7;
      this.group.add(tip);
    } else if (kind === 'turret') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 6, 12), accent);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.5;
      this.group.add(ring);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd0f4 }));
      eye.position.set(0, 0, 0.5);
      this.group.add(eye);
    } else {
      const spikes = 6;
      for (let i = 0; i < spikes; i += 1) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 5), accent);
        const a = (i / spikes) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
        spike.rotation.z = a - Math.PI / 2;
        this.group.add(spike);
      }
    }

    this.group.position.set(x, y, 0.9);
    this.group.scale.setScalar(0.25);
  }

  /** 受击：返回是否这一下打死了它 */
  hurt(amount: number, kx: number, ky: number): boolean {
    if (this.dead) return false;
    this.hp -= amount;
    this.hitFlash = 0.12;
    this.vx += kx * 2.4;
    this.vy += ky * 2.4;
    if (this.hp <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  update(dt: number, world: EnemyWorld): void {
    if (this.dead) return;
    this.timer += dt;
    if (this.wake > 0) {
      this.wake -= dt;
      const grow = 0.25 + (1 - Math.max(0, this.wake) / 1.0) * 0.75;
      this.group.scale.setScalar(grow);
      this.body.rotation.y += dt * 6;
      this.group.position.set(this.x, this.y, 0.9);
      return;
    }
    this.group.scale.setScalar(1);
    if (this.wake > 0) {
      this.wake -= dt;
      const grow = 0.25 + (1 - Math.max(0, this.wake) / 1.0) * 0.75;
      this.group.scale.setScalar(grow);
      this.body.rotation.y += dt * 6;
      this.group.position.set(this.x, this.y, 0.9);
      return;
    }
    this.group.scale.setScalar(1);
    if (this.slowTimer > 0) this.bodyMaterial.emissive = new THREE.Color(0x5ec8ff);
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.bodyMaterial.emissive = new THREE.Color(0xffffff);
      this.bodyMaterial.emissiveIntensity = this.hitFlash * 6;
    } else {
      this.bodyMaterial.emissiveIntensity = this.slowTimer > 0 ? 0.35 : 0;
    }

    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    const slowScale = this.slowTimer > 0 ? 0.45 : 1;
    const px = world.player.x;
    const py = world.player.y;
    const dx = px - this.x;
    const dy = py - this.y;
    const dist = Math.hypot(dx, dy) || 1;

    switch (this.kind) {
      case 'bat': {
        const wobble = Math.sin(this.timer * 3 + this.phase) * 0.9;
        this.vx += ((dx / dist) * this.speed * slowScale - this.vx) * Math.min(1, dt * 2.4);
        this.vy += ((dy / dist) * this.speed * slowScale + wobble - this.vy) * Math.min(1, dt * 2.4);
        this.fly(dt, world.cave, true);
        break;
      }
      case 'grub': {
        this.vy -= RULES.gravity * 0.8 * dt;
        const dir = Math.sign(dx);
        this.vx += (dir * this.speed * slowScale - this.vx) * Math.min(1, dt * 3);
        const blocked = this.walk(dt, world.cave);
        if (blocked && this.onGroundRecently) this.vy = 7.5;
        if (this.vy < -RULES.maxFall) this.vy = -RULES.maxFall;
        break;
      }
      case 'worm': {
        // 在岩层里游动：不跟岩块碰撞，贴着玩家方向一路凿过去
        const dirX = dx / dist;
        const dirY = dy / dist;
        this.vx += (dirX * this.speed * slowScale - this.vx) * Math.min(1, dt * 3);
        this.vy += (dirY * this.speed * slowScale - this.vy) * Math.min(1, dt * 3);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.digTimer -= dt;
        if (this.digTimer <= 0) {
          this.digTimer = 0.8;
          const cx = Math.floor(this.x + dirX * 0.8);
          const cy = Math.floor(this.y + dirY * 0.8);
          if (world.cave.damageAt(cx, cy, 30)) {
            world.fx.burst(cx + 0.5, cy + 0.5, 6, 0xb08a6a, 5, 0.4, 0.14);
          }
        }
        this.group.rotation.z = Math.atan2(this.vy, this.vx) - Math.PI / 2;
        break;
      }
      case 'turret': {
        this.vx = 0;
        this.vy = 0;
        this.group.rotation.y = Math.sin(this.timer * 0.8 + this.phase) * 0.5;
        if (this.timer > 2.2 && dist < 20) {
          this.timer = 0;
          const base = Math.atan2(dy, dx);
          for (let i = -1; i <= 1; i += 1) {
            const angle = base + i * 0.22;
            world.spawnEnemyBullet(this.x, this.y, Math.cos(angle), Math.sin(angle), 9);
          }
        }
        break;
      }
      case 'spitter': {
        const want = 9;
        const away = dist < want ? -1 : 1;
        const slow = Math.min(1, dt * 1.6);
        this.vx += ((dx / dist) * this.speed * slowScale * away - this.vx) * slow;
        this.vy += ((dy / dist) * this.speed * slowScale * away + Math.sin(this.timer * 1.8) * 0.6 - this.vy) * slow;
        this.fly(dt, world.cave, false);
        if (this.timer > 1.4 && dist < 18) {
          this.timer = 0;
          world.spawnEnemyBullet(this.x, this.y, dx / dist, dy / dist, 9);
        }
        break;
      }
    }

    this.group.position.set(this.x, this.y, 0.9);
    this.body.rotation.x = Math.sin(this.timer * 4 + this.phase) * 0.2;

    // 接触伤害
    const hitDist = this.radius + 0.42;
    if (world.player.alive && Math.hypot(world.player.x - this.x, world.player.y - this.y) < hitDist) {
      if (world.player.hurt(this.touch, this.x, this.y)) {
        world.fx.burst(this.x, this.y, 8, 0xff9a6a, 8, 0.4, 0.13);
      }
    }
  }

  /** 会跟岩块碰撞的飞行：撞墙就沿墙滑 */
  private fly(dt: number, cave: Cave, bounce: boolean): void {
    const nx = this.x + this.vx * dt;
    if (!cave.boxHits(nx, this.y, this.radius * 0.8, this.radius * 0.8)) this.x = nx;
    else if (bounce) {
      this.vx *= -0.6;
      this.x += Math.sign(this.vx) * 0.05;
    } else this.vx *= -0.2;
    const ny = this.y + this.vy * dt;
    if (!cave.boxHits(this.x, ny, this.radius * 0.8, this.radius * 0.8)) this.y = ny;
    else {
      this.vy *= bounce ? -0.55 : -0.2;
    }
  }

  /** 地面行走：返回是否被墙挡住 */
  private walk(dt: number, cave: Cave): boolean {
    let blocked = false;
    const nx = this.x + this.vx * dt;
    if (!cave.boxHits(nx, this.y, this.radius * 0.8, this.radius * 0.8)) this.x = nx;
    else {
      blocked = true;
      this.vx = 0;
    }
    const ny = this.y + this.vy * dt;
    if (!cave.boxHits(this.x, ny, this.radius * 0.8, this.radius * 0.8)) {
      this.y = ny;
      this.onGroundRecently = false;
    } else {
      if (this.vy < 0) this.onGroundRecently = true;
      this.vy = 0;
    }
    return blocked;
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
  }
}
