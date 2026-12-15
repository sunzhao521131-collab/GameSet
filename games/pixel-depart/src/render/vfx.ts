/** 粒子池（固定容量 128、同帧新发射 ≤24、活动上限 60）——全部程序化绘制，无贴图 */
import { COLOR_SPECS } from '../core/types';
import type { ColorId } from '../core/types';
import type { Rect } from './board';

export type Shape = 'circle' | 'rect' | 'star';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  color: string;
  shape: Shape;
  rot: number;
  vr: number;
  age: number;
  life: number;
}

const CAP = 128;
const ACTIVE_MAX = 60;
const FRAME_BURST_MAX = 24;

export class ParticleSystem {
  private readonly pool: Particle[] = [];
  private cursor = 0;
  private emittedThisFrame = 0;

  constructor() {
    for (let i = 0; i < CAP; i += 1) {
      this.pool.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 0, size: 3,
        color: '#fff', shape: 'circle', rot: 0, vr: 0, age: 0, life: 1,
      });
    }
  }

  beginFrame(): void {
    this.emittedThisFrame = 0;
  }

  clear(): void {
    for (const p of this.pool) p.active = false;
  }

  activeCount(): number {
    let n = 0;
    for (const p of this.pool) if (p.active) n += 1;
    return n;
  }

  emit(opts: {
    x: number; y: number; vx: number; vy: number; life: number; size: number; color: string;
    shape?: Shape; gravity?: number; drag?: number; rot?: number; vr?: number;
  }): void {
    if (this.emittedThisFrame >= FRAME_BURST_MAX) return;
    if (this.activeCount() >= ACTIVE_MAX) return;
    let slot: Particle | null = null;
    for (let i = 0; i < CAP; i += 1) {
      const p = this.pool[(this.cursor + i) % CAP];
      if (!p.active) {
        slot = p;
        this.cursor = (this.cursor + i + 1) % CAP;
        break;
      }
    }
    if (!slot) {
      slot = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % CAP;
    }
    slot.active = true;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.life = opts.life;
    slot.age = 0;
    slot.size = opts.size;
    slot.color = opts.color;
    slot.shape = opts.shape ?? 'circle';
    slot.gravity = opts.gravity ?? 0;
    slot.drag = opts.drag ?? 0;
    slot.rot = opts.rot ?? 0;
    slot.vr = opts.vr ?? 0;
    this.emittedThisFrame += 1;
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.drag > 0) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      const k = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.2));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        const w = p.size;
        const h = p.size * 1.6;
        roundRectLocal(ctx, -w / 2, -h / 2, w, h, Math.min(2, w * 0.3));
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

function roundRectLocal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 预设发射器 */
export const emit = {
  wake(ps: ParticleSystem, x: number, y: number, cell: number, color: ColorId): void {
    const spec = COLOR_SPECS[color];
    for (let i = 0; i < 2; i += 1) {
      const a = -Math.PI / 2 + (i === 0 ? -0.6 : 0.6);
      ps.emit({
        x, y, vx: Math.cos(a) * cell * 1.6, vy: Math.sin(a) * cell * 1.6,
        life: 0.18, size: Math.max(1.6, cell * 0.14), color: spec.light, gravity: cell * 4, drag: 2,
      });
    }
  },
  dust(ps: ParticleSystem, x: number, y: number, cell: number): void {
    for (let i = 0; i < 3; i += 1) {
      const a = Math.PI + (i - 1) * 0.5;
      ps.emit({
        x, y, vx: Math.cos(a) * cell * 3.2, vy: -Math.abs(Math.sin(a)) * cell * 1.2 - 8,
        life: 0.25, size: Math.max(1.8, cell * 0.12), color: '#FFF9EF', drag: 3,
      });
    }
  },
  sparks(ps: ParticleSystem, x: number, y: number, cell: number, color: ColorId): void {
    const spec = COLOR_SPECS[color];
    for (let i = 0; i < 2; i += 1) {
      const a = -Math.PI / 2 + (i === 0 ? -0.4 : 0.4);
      ps.emit({
        x, y, vx: Math.cos(a) * cell * 3.5, vy: Math.sin(a) * cell * 3.5,
        life: 0.16, size: Math.max(1.4, cell * 0.11), color: spec.light, gravity: cell * 6, drag: 1,
      });
    }
  },
  exhaust(ps: ParticleSystem, x: number, y: number, dir: number, cell: number): void {
    for (let i = 0; i < 4; i += 1) {
      ps.emit({
        x: x + dir * cell * 0.3 * i, y: y + (Math.random() - 0.5) * cell * 0.4,
        vx: dir * (20 + Math.random() * 24), vy: -(8 + Math.random() * 14),
        life: 0.35, size: Math.max(3, cell * 0.24), color: 'rgba(255,249,239,0.85)', drag: 2.4,
      });
    }
  },
  confetti(ps: ParticleSystem, rect: Rect, count: number): void {
    const colors = ['#FF4D4D', '#FF9838', '#FFD23F', '#6EDB58', '#35D3D6', '#FF78D2', '#FFF9EF', '#FFD23F'];
    for (let i = 0; i < count; i += 1) {
      const fromLeft = i % 2 === 0;
      ps.emit({
        x: fromLeft ? rect.x + rect.w * 0.1 : rect.x + rect.w * 0.9,
        y: -10 - Math.random() * 40,
        vx: (fromLeft ? 1 : -1) * (20 + Math.random() * 50),
        vy: 50 + Math.random() * 90,
        gravity: 26, drag: 0.3, life: 1.9, size: 4 + Math.random() * 2.5,
        color: colors[i % colors.length], shape: 'rect',
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 8,
      });
    }
  },
  crumbs(ps: ParticleSystem, x: number, y: number, color: ColorId, cell: number): void {
    const spec = COLOR_SPECS[color];
    for (let i = 0; i < 2; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = cell * (3 + Math.random() * 3);
      ps.emit({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - cell,
        life: 0.4, size: Math.max(1.6, cell * 0.14), color: i === 0 ? spec.light : spec.main,
        shape: i === 0 ? 'circle' : 'rect', gravity: cell * 5, drag: 2, rot: Math.random() * 3, vr: 6,
      });
    }
  },
  starBurst(ps: ParticleSystem, x: number, y: number, color: string, cell: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const sp = cell * (4 + Math.random() * 2);
      ps.emit({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.5, size: Math.max(2, cell * 0.16), color, gravity: cell * 2, drag: 2.4, shape: 'star',
      });
    }
  },
};
