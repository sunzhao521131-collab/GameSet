import * as THREE from 'three';
import { createStat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import {
  GROUND_Y,
  LEVEL_COUNT,
  LEVEL_NAMES,
  LEVELS,
  SCENES_PER_LEVEL,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TOTAL_LEVELS,
  findLevelIndex,
  levelById,
  levelIdOf,
  type HintGuideStep,
  type LevelDef,
} from './levels';
import {
  CanvasRenderer,
  TRAIL_LIFE,
  sampleRope,
  type AutoRopeRuntime,
  type Banner,
  type BouncerRuntime,
  type BubbleRuntime,
  type CushionRuntime,
  type DrawState,
  type FlashKind,
  type FloatText,
  type LevelStatus,
  type Particle,
  type PegRuntime,
  type Phase,
  type PortalRuntime,
  type RailRuntime,
  type Remnant,
  type RopeRuntime,
  type SparkRuntime,
  type SpikeRuntime,
  type StarRuntime,
  type TrailPoint,
} from './render';

// ---------- 物理与判定常量（DESIGN.md 第 6 节） ----------
const FIXED_STEP = 1 / 120;
const MAX_SUBSTEPS = 4;
// 演示模式：动作判定与物理统一按固定 60Hz 宏观步推进（每步 2 个 1/120 物理子步），
// 与显示帧率/rAF 帧间隔抖动解耦；60fps 下每显示帧恰好 1 个宏观步，与旧版逐帧轨迹一致。
const DEMO_STEP = 1 / 60;
const MAX_DEMO_STEPS = 4;
const GRAVITY = 1900;
const ROPE_K = 180;
const ROPE_C = 8;
const MAX_STRETCH = 1.35;
const CANDY_RADIUS = 27;
const AIR_DAMPING = 0.08;
const MAX_SPEED = 1600;
const STAR_PICK_RADIUS = 46;
/** 糖泡状态拾取半径 = 糖泡视觉半径 46 + 糖星视觉半径 24 ≈ 70，与画面接触一致 */
const STAR_PICK_RADIUS_BUBBLE = 70;
/** 每关最多可收集（结算界面展示）的糖星数 */
const MAX_STARS = 3;
// 容纳弹性绳拉伸后的摆动落点偏差，实机/仿真第 2/5/6/8/11/12 关最近 42.8–46.1px
const MOUTH_RADIUS = 54;
const BODY_OFFSET_Y = 56;
const BODY_RADIUS = 58;
const SPIKE_FAIL_DIST = 31;
const PEG_RADIUS = 26;
const PEG_RESTITUTION = 0.78;
const PEG_MIN_BOUNCE = 180;
const PEG_COOLDOWN = 0.08;

// 第 5 章机关：弹跳垫
const BOUNCER_DEFAULT_W = 160;
const BOUNCER_BOUNCE_VY = 880;
const BOUNCER_COOLDOWN = 0.12;
const BOUNCER_SQUASH_TIME = 0.22;

// HUD 道具：魔法手 / 时间冻结 / 提示（每场景各 1 次）
const HAND_DURATION = 3.0;
const HAND_GRAB_RADIUS = 120;
const HAND_MIN_X = 36;
const HAND_MIN_Y = 36;
const HAND_MAX_Y = 1150;
const FREEZE_DURATION = 4.0;
const HINT_DURATION = 6.0;

// 复刻新增机关：自动绳/蜘蛛、气垫、滑轨绳钩、电火花、superpower 近似
const AUTO_SPIDER_SPEED = 70;
const AUTO_SPIDER_CATCH = 28;
const CUSHION_HIT_RADIUS = 46;
const CUSHION_COOLDOWN = 0.25;
const CUSHION_BLOW_TIME = 0.3;
const CUSHION_ACCEL = 2400;
const CUSHION_LENGTH = 540;
const CUSHION_HALF_START = 72;
const CUSHION_HALF_END = 240;
const RAIL_HOOK_RADIUS = 42;
const SPARK_FAIL_DIST = 24;
const SUPERPOWER_ACCEL = 4400;
const SUPERPOWER_MAX_SPEED = 900;
const SUPERPOWER_GRAVITY_SCALE = 0.35;

// 第 4 章机关（糖泡 / 星门 / 顶部出界）
const TAU = Math.PI * 2;
const BUBBLE_CATCH_RADIUS = 76;
const BUBBLE_POP_RADIUS = 90;
const BUBBLE_LIFT = 2550;
const BUBBLE_DRAG_Y = 2.0;
const BUBBLE_DRAG_X = 4.0;
const BUBBLE_HOVER_Y = 96;
const PORTAL_TRIGGER_RADIUS = 34;
const PORTAL_COOLDOWN = 0.35;
const OUT_TOP = -80;

// 切绳判定同时按 CSS 像素设下限，保证手机横屏 844×390（scale≈0.22）也能可靠划断；
// 桌面 scale≈0.50 → 容差约 24 逻辑 px、最小滑动约 12 逻辑 px，手感仍然偏宽松。
const MIN_SWIPE = 8;
const CUT_TOLERANCE = 14;
const MIN_SWIPE_CSS = 6;
const CUT_TOLERANCE_CSS = 12;
const CUT_TAIL_TIME = 0.35;
const MAX_PARTICLES = 120;
const MAX_FLOATS = 6;
const MAX_ATTEMPTS = 5;
const INTRO_TIME = 0.8;
// 滚动关入场镜头平移时长，秒
const CAMERA_INTRO_TIME = 2.6;
const WIN_TIME = 2.8;
const FAIL_TIME = 1.0;
const EMPTY_TIME = 0.6;
const SHAKE_TIME = 0.32;
const FLASH_TIME = 0.32;
const OUT_LEFT = -40;
const PROGRESS_KEY = 'gameset:candy-rope:replica-progress';
const CONFETTI_COLORS = [0, 1, 2, 3, 5] as const;

/** 创建瞬间按初始几何算固定红色程度：仅开局已绷紧（初始 dist/l0 > 1.02）的绳子才红 */
function ropeTautRedness(dist: number, l0: number): number {
  const ratio = dist / Math.max(1e-6, l0);
  return Math.min(1, Math.max(0, (ratio - 1.02) / 0.1));
}

// 复刻选关弹层：3 章 × 25 关（中性章节名）
const CHAPTER_TITLES = ['纸板盒', '布艺盒'] as const;
const GRID_ICON_SVG =
  '<svg class="cr-levels-btn-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">' +
  '<rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.4" fill="currentColor"/>' +
  '<rect x="9" y="1.5" width="5.5" height="5.5" rx="1.4" fill="currentColor" opacity=".72"/>' +
  '<rect x="1.5" y="9" width="5.5" height="5.5" rx="1.4" fill="currentColor" opacity=".72"/>' +
  '<rect x="9" y="9" width="5.5" height="5.5" rx="1.4" fill="currentColor"/>' +
  '</svg>';
const LOCK_ICON_SVG =
  '<svg class="cr-level-lock-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true" focusable="false">' +
  '<path d="M4.2 6V4.4a2.8 2.8 0 0 1 5.6 0V6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
  '<rect x="2.4" y="6" width="9.2" height="6.2" rx="1.6" fill="currentColor"/>' +
  '</svg>';
const HAND_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<path d="M7.4 12.6V7.2a1.3 1.3 0 0 1 2.6 0v3.6V4.6a1.3 1.3 0 0 1 2.6 0v6.2V4a1.3 1.3 0 0 1 2.6 0v6.8V5.4a1.3 1.3 0 0 1 2.6 0v8.2c0 3.9-2.5 6.6-6.3 6.6-2.8 0-4.8-1.4-6.1-3.9l-1.8-3.5a1.35 1.35 0 0 1 2.4-1.3l1.4 1.1z" fill="currentColor"/>' +
  '</svg>';
const FREEZE_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8"/>' +
  '<path d="M12 6.2l-2.2-2.2M12 6.2l2.2-2.2M12 17.8l-2.2 2.2M12 17.8l2.2 2.2"/>' +
  '<path d="M6.4 9.4L3.5 9.9M6.4 14.6l-2.9-.5M17.6 9.4l2.9.5M17.6 14.6l2.9-.5"/>' +
  '</g></svg>';
const HINT_ICON_SVG =
  '<svg class="cr-prop-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12 3.2a6.1 6.1 0 0 0-3.6 11c.6.5.9 1.1 1 1.8h5.2c.1-.7.4-1.3 1-1.8A6.1 6.1 0 0 0 12 3.2z"/>' +
  '<path d="M9.6 18.4h4.8M10.4 20.8h3.2"/>' +
  '<path d="M12 12.6l1.8-1.9M12 12.6l-1.5-1.5"/>' +
  '<path d="M12 1.2v1.1M4.9 3.6l.8.8M19.1 3.6l-.8.8"/>' +
  '</g></svg>';
const RESTART_ICON_SVG =
  '<svg class="cr-restart-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M20 11a8 8 0 1 1-2.4-5.7"/>' +
  '<path d="M20 3.5v5.2h-5.2"/>' +
  '</g></svg>';
const DEMO_ICON_SVG =
  '<svg class="cr-demo-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M7 5.2l11 6.8-11 6.8z"/>' +
  '<path d="M4.5 4.5v15"/>' +
  '</g></svg>';

type DemoOutcome = 'idle' | 'playing' | 'won' | 'failed' | 'timeout' | 'stopped';

interface DemoState {
  active: boolean;
  outcome: DemoOutcome;
  stepIndex: number;
  stepTotal: number;
  step: HintGuideStep | null;
  stepInfo: string;
  stepElapsed: number;
  elapsed: number;
  actionWait: number;
  /** DEV 演示统一跟随延迟带来的 minTime 时间平移；默认 0，普通提示不受影响 */
  timeBias: number;
  /** 当前已开始执行的连续点按气垫步骤下标；同一多段 taps 的后续点按不再重复叠加跟随延迟 */
  actedCushionStep: number;
  pendingKey: string;
  swipeCuts: number;
  fallbackCuts: number;
  /** 演示结果（winOverlay/failOverlay）驻留，避免自动跳下一关或写存档 */
  holdResult: boolean;
}

type FailReason = 'ground' | 'face' | 'spike' | 'out';

interface ProgressV2 {
  version: 2;
  /** 最高可进关卡，1..LEVEL_COUNT */
  unlocked: number;
  /** stars[关卡 id] = 该关已收集糖星数 0..3 */
  stars: Record<string, number>;
  /** 最近游玩/可恢复关卡，1..LEVEL_COUNT */
  lastLevel?: number;
}

/** 校验存档中的 lastLevel 并 clamp 到 1..unlocked；非法/缺省返回 undefined */
function parseLastLevel(raw: unknown, unlocked: number): number | undefined {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > LEVEL_COUNT) {
    return undefined;
  }
  return clamp(raw, 1, unlocked);
}

/** 无 ?level= 时的恢复关卡：lastLevel 优先，缺省回退 unlocked */
function resumeLevelOf(progress: ProgressV2): number {
  return clamp(progress.lastLevel ?? progress.unlocked, 1, LEVEL_COUNT);
}

function loadProgress(): ProgressV2 {
  const fallback: ProgressV2 = { version: 2, unlocked: 1, stars: {} };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return fallback;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return fallback;
    const obj = data as { version?: unknown; unlocked?: unknown; stars?: unknown; lastLevel?: unknown };
    const rawStars =
      typeof obj.stars === 'object' && obj.stars !== null && !Array.isArray(obj.stars)
        ? (obj.stars as Record<string, unknown>)
        : null;

    if (obj.version === 2) {
      // v2：校验 unlocked 1..10、stars 仅接受 1..10 关卡键并 clamp 0..3，越界清理
      const unlockedRaw =
        typeof obj.unlocked === 'number' && Number.isFinite(obj.unlocked)
          ? Math.floor(obj.unlocked)
          : 1;
      const unlocked = clamp(unlockedRaw, 1, LEVEL_COUNT);
      const stars: Record<string, number> = {};
      if (rawStars) {
        for (const [key, value] of Object.entries(rawStars)) {
          const id = Number(key);
          if (!Number.isInteger(id) || id < 1 || id > LEVEL_COUNT) continue;
          if (typeof value !== 'number' || !Number.isFinite(value)) continue;
          const count = clamp(Math.floor(value), 0, MAX_STARS);
          if (count > 0) stars[String(id)] = count;
        }
      }
      const lastLevel = parseLastLevel(obj.lastLevel, unlocked);
      return lastLevel === undefined
        ? { version: 2, unlocked, stars }
        : { version: 2, unlocked, stars, lastLevel };
    }

    // 旧档（v1，无 version:2）：unlocked 1..30、stars[原场景 id] 0..3
    const oldUnlockedRaw =
      typeof obj.unlocked === 'number' && Number.isFinite(obj.unlocked)
        ? Math.floor(obj.unlocked)
        : 1;
    const oldUnlocked = clamp(oldUnlockedRaw, 1, TOTAL_LEVELS);
    const oldStars: Record<number, number> = {};
    if (rawStars) {
      for (const [key, value] of Object.entries(rawStars)) {
        const id = Number(key);
        if (!Number.isInteger(id) || id < 1 || id > TOTAL_LEVELS) continue;
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        oldStars[id] = clamp(Math.floor(value), 0, 3);
      }
    }
    const stars: Record<string, number> = {};
    for (let k = 1; k <= LEVEL_COUNT; k++) {
      let cleared = 0;
      for (let s = 1; s <= SCENES_PER_LEVEL; s++) {
        const oldId = levelIdOf(k, s);
        const oldStar = oldStars[oldId] ?? 0;
        if (oldId < oldUnlocked || oldStar > 0) cleared += 1;
      }
      const count = clamp(cleared, 0, SCENES_PER_LEVEL);
      if (count > 0) stars[String(k)] = count;
    }
    const unlocked = clamp(Math.ceil(oldUnlocked / SCENES_PER_LEVEL), 1, LEVEL_COUNT);
    const migrated: ProgressV2 = { version: 2, unlocked, stars };
    // 迁移后立刻回写 v2
    saveProgress(migrated);
    return migrated;
  } catch {
    return fallback;
  }
}

function saveProgress(progress: ProgressV2): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // 隐私模式下可能写不进去，忽略即可
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 复刻电火花相位：phase 0..1 视为相位比例，>1 视为秒数 */
function isSparkActive(sp: { period: number; phase: number; duty: number }, t: number): boolean {
  const period = sp.period > 0 ? sp.period : 1.6;
  const phaseFrac = sp.phase > 1 ? sp.phase / period : sp.phase;
  const wrapped = (((t / period + phaseFrac) % 1) + 1) % 1;
  return wrapped < sp.duty;
}

/** 读取 URL 查询参数 ?level=1-14（兼容 hash 内 ?level=...）；返回顺序 id 或 null */
function parseRequestedLevel(): number | null {
  try {
    let raw = new URLSearchParams(window.location.search).get('level');
    if (!raw) {
      const hash = window.location.hash;
      const q = hash.indexOf('?');
      if (q >= 0) raw = new URLSearchParams(hash.slice(q + 1)).get('level');
    }
    return raw ? findLevelIndex(raw) : null;
  } catch {
    return null;
  }
}

/** 点到线段的距离平方 */
function pointSegDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const qx = ax + dx * t;
  const qy = ay + dy * t;
  const ex = px - qx;
  const ey = py - qy;
  return ex * ex + ey * ey;
}

/** 两线段最近点；out 返回绳段（p1→q1）上最近点与距离平方 */
function closestSegSeg(
  p1x: number,
  p1y: number,
  q1x: number,
  q1y: number,
  p2x: number,
  p2y: number,
  q2x: number,
  q2y: number,
  out: { x: number; y: number; d2: number },
): void {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  const eps = 1e-9;
  let s = 0;
  let t = 0;
  if (a <= eps && e <= eps) {
    s = 0;
    t = 0;
  } else if (a <= eps) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry;
    if (e <= eps) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y;
      const denom = a * e - b * b;
      s = denom > eps ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1x = p1x + d1x * s;
  const c1y = p1y + d1y * s;
  const c2x = p2x + d2x * t;
  const c2y = p2y + d2y * t;
  const dx = c1x - c2x;
  const dy = c1y - c2y;
  out.x = c1x;
  out.y = c1y;
  out.d2 = dx * dx + dy * dy;
}

type SoundName =
  | 'cut'
  | 'star'
  | 'peg'
  | 'win'
  | 'fail'
  | 'ui'
  | 'bubble'
  | 'portal'
  | 'bounce'
  | 'hand'
  | 'freeze';

/** WebAudio 程序化音效：无外部音频、无循环音；首次用户手势后创建 / 恢复 AudioContext */
class RopeSfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private readonly active = new Set<AudioScheduledSourceNode>();
  private disposed = false;
  private unavailable = false;

  unlock(): void {
    if (this.disposed || this.unavailable) return;
    try {
      if (!this.ctx) {
        const audioWindow = window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
        if (!Ctor) {
          this.unavailable = true;
          return;
        }
        const ctx = new Ctor();
        this.ctx = ctx;
        this.noise = this.makeNoise(ctx);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.unavailable = true;
    }
  }

  play(name: SoundName, variant = 0): void {
    const ctx = this.ctx;
    const noise = this.noise;
    if (this.disposed || this.unavailable || !ctx || !noise) return;
    if (ctx.state !== 'running') {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const t = ctx.currentTime;
      switch (name) {
        case 'cut':
          this.noiseBurst(ctx, noise, t, 0.09, 0.28, 1300);
          this.tone(ctx, 'sine', 820, 260, t, 0.09, 0.28);
          break;
        case 'star': {
          const freq = variant <= 0 ? 660 : variant === 1 ? 784 : 988;
          this.tone(ctx, 'sine', freq, freq, t, 0.16, 0.32);
          this.tone(ctx, 'sine', freq * 1.5, freq * 1.5, t + 0.055, 0.12, 0.26);
          this.tone(ctx, 'sine', freq * 2, freq * 2, t, 0.1, 0.08);
          break;
        }
        case 'peg':
          this.tone(ctx, 'triangle', 240, 430, t, 0.055, 0.34);
          this.tone(ctx, 'triangle', 430, 240, t + 0.055, 0.07, 0.28);
          break;
        case 'win': {
          const notes = [523.25, 659.25, 783.99];
          for (let i = 0; i < notes.length; i++) {
            const freq = notes[i];
            this.tone(ctx, 'triangle', freq, freq, t + i * 0.1, 0.25, 0.3);
            this.tone(ctx, 'sine', freq * 2, freq * 2, t + i * 0.1, 0.16, 0.1);
          }
          break;
        }
        case 'fail':
          this.tone(ctx, 'sawtooth', 220, 130, t, 0.3, 0.22);
          this.tone(ctx, 'sine', 196, 110, t, 0.3, 0.26);
          this.noiseBurst(ctx, noise, t, 0.18, 0.12, 500);
          break;
        case 'ui':
          this.tone(ctx, 'sine', 880, 880, t, 0.05, 0.2);
          break;
        case 'bubble':
          if (variant === 0) {
            // 接住/升起：柔和上升 bloop
            this.tone(ctx, 'sine', 380, 640, t, 0.16, 0.2);
            this.tone(ctx, 'triangle', 420, 680, t + 0.02, 0.14, 0.1);
          } else {
            // 点破：短促「啵」
            this.noiseBurst(ctx, noise, t, 0.06, 0.16, 900);
            this.tone(ctx, 'sine', 720, 320, t, 0.09, 0.26);
          }
          break;
        case 'portal':
          // 空灵短 whoosh + 两音闪烁
          this.noiseBurst(ctx, noise, t, 0.22, 0.12, 700);
          this.tone(ctx, 'sine', 520, 880, t, 0.2, 0.16);
          this.tone(ctx, 'triangle', 880, 880, t + 0.1, 0.12, 0.1);
          break;
        case 'bounce':
          // Q 弹果冻「boing」：正弦下滑 + 三角波泛音
          this.tone(ctx, 'sine', 340, 190, t, 0.2, 0.28);
          this.tone(ctx, 'triangle', 680, 380, t, 0.16, 0.1);
          break;
        case 'hand':
          // 魔法手抓取/松开的轻快滑音
          if (variant === 0) this.tone(ctx, 'sine', 420, 720, t, 0.14, 0.2);
          else this.tone(ctx, 'sine', 720, 460, t, 0.1, 0.15);
          break;
        case 'freeze':
          // 时间冻结/解冻的冰晶铃音
          if (variant === 0) {
            this.tone(ctx, 'sine', 1320, 1320, t, 0.18, 0.18);
            this.tone(ctx, 'sine', 1760, 1760, t + 0.03, 0.16, 0.14);
          } else {
            this.tone(ctx, 'sine', 880, 1175, t, 0.12, 0.14);
            this.tone(ctx, 'sine', 1175, 1568, t + 0.03, 0.1, 0.1);
          }
          break;
      }
    } catch {
      // 音频节点创建失败时静默兜底，不影响玩法
    }
  }

  suspend(): void {
    this.stopActive();
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
  }

  resume(): void {
    const ctx = this.ctx;
    if (ctx && !this.disposed && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  dispose(): void {
    this.disposed = true;
    this.stopActive();
    const ctx = this.ctx;
    this.ctx = null;
    this.noise = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }

  private stopActive(): void {
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        // 已经停掉的节点忽略
      }
    }
    this.active.clear();
  }

  private track(source: AudioScheduledSourceNode): void {
    this.active.add(source);
    source.addEventListener('ended', () => {
      this.active.delete(source);
    });
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    start: number,
    duration: number,
    gain: number,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), start);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.015, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    this.track(osc);
  }

  private noiseBurst(
    ctx: AudioContext,
    buffer: AudioBuffer,
    start: number,
    duration: number,
    gain: number,
    highpass: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpass, start);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.01);
    this.track(src);
  }
}

/**
 * 牵绳取糖：2D 弹性绳物理解谜（10 关 × 3 场景 = 30 个场景，5 章 × 每章 2 关）。
 *
 * 逻辑舞台 720×1280 等比缩放居中；物理固定步长 1/120s（每帧最多 4 子步）；
 * 指针滑动线段与绳折线做线段相交切绳；外壳负责开始 / 暂停 / 结束面板与最高分。
 */
export class CandyRope implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  readonly outro = 0;

  private readonly ctx: GameContext;
  private readonly renderer = new CanvasRenderer();
  private readonly sfx = new RopeSfx();
  private readonly unsubscribeResize: () => void;

  private readonly hudRow = document.createElement('div');
  private readonly levelStat = createStat('原版关卡');
  private readonly attemptStat = createStat('尝试糖');
  private readonly starStat = createStat('糖星');
  private readonly scoreStat = createStat('得分');
  private readonly levelsBtn = document.createElement('button');
  private readonly propsBar = document.createElement('div');
  private readonly handBtn = document.createElement('button');
  private readonly freezeBtn = document.createElement('button');
  private readonly hintBtn = document.createElement('button');
  private readonly restartBtn = document.createElement('button');
  private readonly demoBtn = document.createElement('button');
  private readonly hintTip = document.createElement('div');
  private readonly levelsRoot = document.createElement('div');
  private readonly levelsTitle = document.createElement('h2');
  private readonly levelsSummary = document.createElement('p');
  private readonly levelsClose = document.createElement('button');
  private readonly levelsBody = document.createElement('div');
  private levelsLastFocus: HTMLElement | null = null;
  private menuOpen = false;

  private readonly candy = { x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
  private level: LevelDef = levelById(1);
  /** 与 ropes 平行的复刻绳物理参数（渲染层 RopeRuntime 不含这些字段） */
  private ropePhysics: { elastic: boolean; stiff: number; damping: number; stretch: number }[] = [];
  private ropes: RopeRuntime[] = [];
  private stars: StarRuntime[] = [];
  private pegs: PegRuntime[] = [];
  private spikes: SpikeRuntime[] = [];
  private bubbles: BubbleRuntime[] = [];
  private portals: PortalRuntime[] = [];
  private bouncers: BouncerRuntime[] = [];
  private bouncerCooldowns: number[] = [];
  private autoRopes: AutoRopeRuntime[] = [];
  private cushions: CushionRuntime[] = [];
  private rails: RailRuntime[] = [];
  private sparks: SparkRuntime[] = [];
  private hookDragIndex: number | null = null;
  private hookDragPointerId: number | null = null;
  private requestedLevel: number | null = null;
  private candyInBubble = false;
  private physicsTime = 0;
  private popCount = 0;
  private readonly remnants: Remnant[] = [];
  private readonly particles: Particle[] = [];
  private readonly floats: FloatText[] = [];
  private readonly trail: TrailPoint[] = [];
  private readonly view: DrawState;
  private readonly scratchX = new Float64Array(9);
  private readonly scratchY = new Float64Array(9);
  private readonly closest = { x: 0, y: 0, d2: 0 };

  private phase: Phase = 'ready';
  private levelStatus: LevelStatus = 'playing';
  private banner: Banner | null = null;
  private progress: ProgressV2 = { version: 2, unlocked: 1, stars: {} };
  /** 本次运行内已计分的糖星（`原场景id:index`），重试同一星不重复加分 */
  private readonly scoredStars = new Set<string>();
  /** 本次运行内已加过关分的原场景 id，重试通关不重复加 +200 */
  private readonly scoredClears = new Set<number>();
  private attempts = MAX_ATTEMPTS;
  private score = 0;
  /** 本次运行当前关卡已通过的场景数（0..3），即 HUD 关卡星 */
  private levelStars = 0;
  /** 当前场景本次尝试已收集的糖星数（0..3，仅用于收星音效音高） */
  private sceneCollected = 0;
  /** 当前关卡序号 1..LEVEL_COUNT（10） */
  private levelIndex = 1;
  /** 当前关内场景序号 1..SCENES_PER_LEVEL（3） */
  private sceneIndex = 1;
  /** 纵向滚动关卡的镜头 Y 偏移（0..worldHeight-STAGE_HEIGHT；普通关卡恒为 0） */
  private cameraY = 0;
  /** 横向滚动关卡的镜头 X 偏移（0..worldWidth-STAGE_WIDTH；普通关卡恒为 0） */
  private cameraX = 0;
  private cameraIntroActive = false;
  private cameraIntroElapsed = 0;
  private cameraIntroFromX = 0;
  private cameraIntroFromY = 0;
  private cameraIntroToX = 0;
  private cameraIntroToY = 0;
  private time = 0;
  private physicsStarted = false;
  private accumulator = 0;
  private introTimer = 0;
  private winTimer = 0;
  private failTimer = 0;
  private shake = 0;
  private flash = 0;
  private flashKind: FlashKind = 'none';
  private mouthEat = 0;
  private activePointerId: number | null = null;
  /** 产生超能力牵引的指针 id；只有按下时已脱绳的手势才记录 */
  private superPowerPointerId: number | null = null;
  private paused = false;
  /** 道具：魔法手（每关一次，3 秒拖动） */
  private handUsed = false;
  private handArmed = false;
  private handGrabbing = false;
  private handHold = 0;
  private handPointerId: number | null = null;
  /** 道具：时间冻结（每关一次，4 秒） */
  private freezeUsed = false;
  private freezeLeft = 0;
  /** 道具：提示（可重复点击，6 秒单步手势演示，点击时锁定当前第一个未完成步骤） */
  private hintLeft = 0;
  private hintElapsed = 0;
  private hintClickSeq = 0;
  private hintLocked: { step: HintGuideStep | null; index: number; total: number } | null = null;
  private lastHintTipText = '';
  private lastHintStepText = '';
  private lastHintLeftText = '';
  private lastHintClickText = '';
  private lastHintPhaseText = '';
  private lastPropsUiKey = '';
  private lastRestartAt = 0;
  private readonly demo: DemoState = {
    active: false,
    outcome: 'idle',
    stepIndex: 0,
    stepTotal: 0,
    step: null,
    stepInfo: '',
    stepElapsed: 0,
    elapsed: 0,
    actionWait: 0,
    timeBias: 0,
    actedCushionStep: -1,
    pendingKey: '',
    swipeCuts: 0,
    fallbackCuts: 0,
    holdResult: false,
  };
  private readonly demoScratchX = new Float64Array(9);
  private readonly demoScratchY = new Float64Array(9);
  private readonly demoHitX = new Float64Array(9);
  private readonly demoHitY = new Float64Array(9);
  private readonly demoHit = { x: 0, y: 0, d2: 0 };
  private lastPointerX = 0;
  private lastPointerY = 0;
  private particleCursor = 0;
  private lastLevelText = '';
  private lastAttemptText = '';
  private lastStarText = '';
  private lastScoreText = '';

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    ctx.renderer.setClearColor(0xffd98f, 1);
    this.renderer.attach(ctx.canvas);

    this.hudRow.className = 'cr-hud';
    for (const stat of [this.levelStat, this.attemptStat, this.starStat, this.scoreStat]) {
      stat.root.classList.add('cr-stat');
    }
    this.levelStat.root.classList.add('cr-stat-level');
    this.levelsBtn.type = 'button';
    this.levelsBtn.className = 'cr-levels-btn';
    this.levelsBtn.setAttribute('aria-label', '选择关卡');
    this.levelsBtn.innerHTML = `${GRID_ICON_SVG}<span>选关</span>`;
    this.levelsBtn.addEventListener('click', this.onLevelsBtnClick);
    this.hudRow.append(
      this.levelStat.root,
      this.attemptStat.root,
      this.starStat.root,
      this.scoreStat.root,
      this.levelsBtn,
    );
    ctx.hud.append(this.hudRow);
    this.buildPropsUi();
    this.buildLevelsUi();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        rot: 0,
        vr: 0,
        color: 0,
      });
    }
    for (let i = 0; i < MAX_FLOATS; i++) {
      this.floats.push({ active: false, text: '', x: 0, y: 0, age: 0, life: 0.85 });
    }

    this.view = {
      level: this.level,
      candyX: 0,
      candyY: 0,
      candyRot: 0,
      cameraY: 0,
      cameraX: 0,
      candyVx: 0,
      candyVisible: true,
      ropes: this.ropes,
      stars: this.stars,
      remnants: this.remnants,
      particles: this.particles,
      floats: this.floats,
      trail: this.trail,
      pegs: this.pegs,
      spikes: this.spikes,
      bubbles: this.bubbles,
      portals: this.portals,
      bouncers: this.bouncers,
      autoRopes: this.autoRopes,
      cushions: this.cushions,
      rails: this.rails,
      sparks: this.sparks,
      superpowerActive: false,
      superpowerX: 0,
      superpowerY: 0,
      freezeLeft: 0,
      handArmed: false,
      handGrabbing: false,
      hintLeft: 0,
      hintElapsed: 0,
      hintStep: null,
      hintStepIndex: 0,
      hintStepTotal: 0,
      demoActive: false,
      candyInBubble: false,
      banner: null,
      phase: 'ready',
      levelStatus: 'playing',
      levelStars: 0,
      attempts: MAX_ATTEMPTS,
      time: 0,
      shake: 0,
      flash: 0,
      flashKind: 'none',
      mouthEat: 0,
      pointerActive: false,
    };

    this.progress = loadProgress();
    this.requestedLevel = parseRequestedLevel();
    this.loadLevel(
      this.requestedLevel ?? resumeLevelOf(this.progress),
      1,
      { showIntro: false, keepRun: false },
    );
    this.phase = 'ready';
    this.banner = null;
    this.updateHud(true);

    ctx.canvas.addEventListener('pointerdown', this.onPointerDown);
    ctx.canvas.addEventListener('pointermove', this.onPointerMove);
    ctx.canvas.addEventListener('pointerup', this.onPointerUp);
    ctx.canvas.addEventListener('pointercancel', this.onPointerUp);
    ctx.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('keydown', this.onGlobalKeyDown);
    this.unsubscribeResize = ctx.on('resize', this.handleResize);
    this.resize();
    // 本地复刻测试钩子（仅 dev 生效，供逐关自动化实测读取/驱动状态；生产构建不含）
    if (import.meta.env.DEV) {
      (globalThis as unknown as { __candyReplica?: CandyRope }).__candyReplica = this;
    }
  }

  /** 演示只读状态（供开发钩子与自动化验收读取） */
  get demoActive(): boolean {
    return this.demo.active;
  }

  get demoStepIndex(): number {
    return this.demo.stepIndex;
  }

  get demoStepTotal(): number {
    return this.demo.stepTotal;
  }

  get demoOutcome(): DemoOutcome {
    return this.demo.outcome;
  }

  get demoStepInfo(): string {
    return this.demo.stepInfo;
  }

  get demoStats(): Readonly<{ swipeCuts: number; fallbackCuts: number; elapsed: number }> {
    return {
      swipeCuts: this.demo.swipeCuts,
      fallbackCuts: this.demo.fallbackCuts,
      elapsed: this.demo.elapsed,
    };
  }

  onStart(): void {
    if (this.demo.active || this.demo.holdResult) this.stopDemo(false);
    if (this.menuOpen) this.closeLevels(false);
    this.sfx.unlock();
    this.paused = false;
    this.progress = loadProgress();
    this.score = 0;
    this.attempts = MAX_ATTEMPTS;
    this.levelStars = 0;
    this.scoredStars.clear();
    this.scoredClears.clear();
    this.time = 0;
    this.particleCursor = 0;
    this.candyInBubble = false;
    this.physicsTime = 0;
    this.ctx.setScore(0);
    this.cancelPointer();
    const levelIndex = Math.min(
      LEVEL_COUNT,
      Math.max(1, Math.floor(this.requestedLevel ?? resumeLevelOf(this.progress))),
    );
    this.loadLevel(levelIndex, 1, {
      showIntro: true,
      keepRun: false,
    });
    this.setLastLevel(levelIndex);
    this.updateHud(true);
    this.syncView();
    this.renderer.draw(this.view);
  }

  update(dt: number, _time: number): void {
    if (this.menuOpen) return;
    const d = Math.min(Math.max(dt, 0), 0.05);
    this.time += d;
    this.updateEffects(d);

    if (this.phase === 'intro') {
      this.introTimer -= d;
      if (this.introTimer <= 0) {
        this.introTimer = 0;
        this.phase = 'playing';
        this.banner = null;
        this.updatePropsUi();
      }
    } else if (this.phase === 'playing') {
      // 提示：计时只在游玩中递减（暂停/选关冻结，intro 不计）
      if (this.hintLeft > 0) {
        this.hintLeft = Math.max(0, this.hintLeft - d);
        this.hintElapsed += d;
        if (this.hintLeft <= 0) this.clearHint();
      }
      // 时间冻结：只递减剩余时间，物理与机关全停，输入（切绳/点泡）仍可用
      if (this.freezeLeft > 0) {
        this.freezeLeft = Math.max(0, this.freezeLeft - d);
        if (this.freezeLeft <= 0) {
          this.freezeLeft = 0;
          this.sfx.play('freeze', 1);
        }
      }
      if (this.demo.active) {
        // 演示模式：物理与演示动作统一按固定 DEMO_STEP(1/60s) 宏观步推进。
        // 每个宏观步先跑 2 个 1/120 物理子步，再执行一次 updateDemo(1/60)；
        // 这样 120/144Hz 或 20/30fps 下动作发生的物理时刻与 60fps 完全一致，
        // 不会因显示帧步长不同而提前/推迟动作拍点（2-23 等强耦合关卡因此稳定）。
        // 普通游玩不走此分支，保持原有 120Hz accumulator 行为不变。
        this.accumulator += d;
        let steps = 0;
        while (
          this.accumulator >= DEMO_STEP - 1e-9 &&
          steps < MAX_DEMO_STEPS &&
          this.phase === 'playing' &&
          this.demo.active
        ) {
          if (this.handGrabbing) {
            // 魔法手抓取期间：物理冻结，只累计持握时间，到时自动松手
            this.handHold += DEMO_STEP;
            if (this.handHold >= HAND_DURATION) this.releaseHandGrab();
          } else if (this.freezeLeft <= 0 && this.physicsStarted) {
            this.stepPhysics(FIXED_STEP);
            // 第一个子步若已结束本局（进嘴/失败），第二个子步不再推进
            if (this.phase === 'playing' && this.demo.active) this.stepPhysics(FIXED_STEP);
          }
          if (this.phase !== 'playing' || !this.demo.active) {
            this.accumulator = 0;
            break;
          }
          this.updateDemo(DEMO_STEP);
          this.accumulator -= DEMO_STEP;
          if (this.accumulator < 0) this.accumulator = 0;
          steps += 1;
        }
        // dt 上限 0.05s 最多需要 3 个宏观步；异常大残留直接丢弃，避免追帧雪崩
        if (steps === MAX_DEMO_STEPS && this.accumulator >= DEMO_STEP - 1e-9) {
          this.accumulator = 0;
        }
      } else if (this.handGrabbing) {
        // 魔法手抓取期间：物理冻结，只累计持握时间，到时自动松手
        this.handHold += d;
        if (this.handHold >= HAND_DURATION) this.releaseHandGrab();
      } else if (this.freezeLeft <= 0 && this.physicsStarted) {
        this.accumulator += d;
        let steps = 0;
        while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS && this.phase === 'playing') {
          this.stepPhysics(FIXED_STEP);
          this.accumulator -= FIXED_STEP;
          steps += 1;
        }
        if (steps === MAX_SUBSTEPS && this.accumulator >= FIXED_STEP) this.accumulator = 0;
      }
    } else if (this.phase === 'winOverlay') {
      this.winTimer -= d;
      if (this.winTimer <= 0) this.afterWin();
    } else if (this.phase === 'failOverlay') {
      this.failTimer -= d;
      if (this.failTimer <= 0) this.afterFail();
    }

    if (this.banner) this.banner.age += d;
    this.updateCamera(d);
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private updateCamera(dt: number): void {
    if (this.cameraIntroActive) {
      this.cameraIntroElapsed += dt;
      const t = Math.min(1, this.cameraIntroElapsed / CAMERA_INTRO_TIME);
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
      this.cameraX = this.cameraIntroFromX + (this.cameraIntroToX - this.cameraIntroFromX) * ease;
      this.cameraY = this.cameraIntroFromY + (this.cameraIntroToY - this.cameraIntroFromY) * ease;
      if (t >= 1) {
        this.cameraIntroActive = false;
        this.cameraX = this.cameraIntroToX;
        this.cameraY = this.cameraIntroToY;
      }
      return;
    }
    const step = 620 * dt;
    const worldWidth = this.level.worldWidth ?? STAGE_WIDTH;
    const maxX = Math.max(0, worldWidth - STAGE_WIDTH);
    if (maxX <= 0) {
      this.cameraX = 0;
    } else {
      const targetX = clamp(this.candy.x - STAGE_WIDTH * 0.5, 0, maxX);
      const diffX = targetX - this.cameraX;
      this.cameraX += clamp(diffX, -step, step);
    }
    const worldHeight = this.level.worldHeight ?? STAGE_HEIGHT;
    const maxY = Math.max(0, worldHeight - STAGE_HEIGHT);
    if (maxY <= 0) {
      this.cameraY = 0;
    } else {
      const targetY = clamp(this.candy.y - STAGE_HEIGHT * 0.5, 0, maxY);
      const diffY = targetY - this.cameraY;
      this.cameraY += clamp(diffY, -step, step);
    }
  }

  onPause(): void {
    if (this.demo.active || this.demo.holdResult) this.stopDemo(true);
    if (this.menuOpen) this.closeLevels(false);
    this.paused = true;
    this.sfx.suspend();
    this.cancelPointer();
    this.cancelHandAndFreeze();
    this.updatePropsUi();
    this.renderer.draw(this.view);
  }

  onResume(): void {
    this.paused = false;
    this.sfx.resume();
    this.cancelPointer();
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  onEnd(): void {
    if (this.demo.active || this.demo.holdResult) this.stopDemo(false);
    if (this.menuOpen) this.closeLevels(false);
    this.sfx.suspend();
    this.cancelPointer();
    this.clearHint();
    this.cancelHandAndFreeze();
    this.phase = 'ended';
    this.banner = null;
    this.accumulator = 0;
    this.introTimer = 0;
    this.winTimer = 0;
    this.failTimer = 0;
    this.updatePropsUi();
  }

  dispose(): void {
    if (this.demo.active || this.demo.holdResult) this.stopDemo(false);
    const canvas = this.ctx.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    this.unsubscribeResize();
    this.cancelPointer();
    this.cancelHandAndFreeze();
    this.handBtn.removeEventListener('click', this.onHandBtnClick);
    this.freezeBtn.removeEventListener('click', this.onFreezeBtnClick);
    this.hintBtn.removeEventListener('click', this.onHintBtnClick);
    this.restartBtn.removeEventListener('pointerdown', this.onRestartBtnPointerDown);
    this.restartBtn.removeEventListener('click', this.onRestartBtnClick);
    this.demoBtn.removeEventListener('pointerdown', this.onDemoBtnPointerDown);
    this.demoBtn.removeEventListener('click', this.onDemoBtnClick);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    this.propsBar.replaceChildren();
    this.propsBar.remove();
    this.restartBtn.remove();
    this.demoBtn.remove();
    this.hintTip.remove();
    this.levelsBtn.removeEventListener('click', this.onLevelsBtnClick);
    this.levelsClose.removeEventListener('click', this.onLevelsCloseClick);
    this.levelsRoot.removeEventListener('click', this.onLevelsBackdropClick);
    this.levelsBody.removeEventListener('click', this.onLevelsBodyClick);
    window.removeEventListener('keydown', this.onLevelsKeyDown, true);
    if (this.menuOpen) {
      this.menuOpen = false;
      this.levelsRoot.classList.remove('is-open');
      this.levelsRoot.hidden = true;
    }
    this.levelsBody.replaceChildren();
    this.levelsRoot.remove();
    this.levelsLastFocus = null;
    this.renderer.removeDom();
    this.sfx.dispose();
    this.hudRow.remove();
    this.ropes.length = 0;
    this.stars.length = 0;
    this.pegs.length = 0;
    this.spikes.length = 0;
    this.bubbles.length = 0;
    this.portals.length = 0;
    this.bouncers.length = 0;
    this.bouncerCooldowns.length = 0;
    this.autoRopes.length = 0;
    this.cushions.length = 0;
    this.rails.length = 0;
    this.sparks.length = 0;
    this.hookDragIndex = null;
    this.hookDragPointerId = null;
    this.candyInBubble = false;
    this.remnants.length = 0;
    this.particles.length = 0;
    this.floats.length = 0;
    this.trail.length = 0;
  }

  // ---------- HUD 道具 ----------

  private buildPropsUi(): void {
    this.propsBar.className = 'cr-props';
    this.propsBar.setAttribute('role', 'group');
    this.propsBar.setAttribute('aria-label', '道具');

    this.handBtn.type = 'button';
    this.handBtn.className = 'cr-prop-btn';
    this.handBtn.dataset.prop = 'hand';
    this.handBtn.setAttribute('aria-label', '魔法手：每关一次，抓住糖果拖动 3 秒');
    this.handBtn.setAttribute('aria-pressed', 'false');
    this.handBtn.innerHTML = `${HAND_ICON_SVG}<span class="cr-prop-label">魔法手</span>`;
    this.handBtn.addEventListener('click', this.onHandBtnClick);

    this.freezeBtn.type = 'button';
    this.freezeBtn.className = 'cr-prop-btn';
    this.freezeBtn.dataset.prop = 'freeze';
    this.freezeBtn.setAttribute('aria-label', '时间冻结：每关一次，冻结物理 4 秒');
    this.freezeBtn.setAttribute('aria-pressed', 'false');
    this.freezeBtn.innerHTML = `${FREEZE_ICON_SVG}<span class="cr-prop-label">时间冻结</span>`;
    this.freezeBtn.addEventListener('click', this.onFreezeBtnClick);

    this.hintBtn.type = 'button';
    this.hintBtn.className = 'cr-prop-btn';
    this.hintBtn.dataset.prop = 'hint';
    this.hintBtn.setAttribute('aria-label', '提示：显示当前一步操作指引（可重复点击）');
    this.hintBtn.setAttribute('aria-pressed', 'false');
    this.hintBtn.innerHTML = `${HINT_ICON_SVG}<span class="cr-prop-label">提示</span>`;
    this.hintBtn.addEventListener('click', this.onHintBtnClick);

    this.hintTip.className = 'cr-hint-tip';
    this.hintTip.setAttribute('role', 'status');
    this.hintTip.setAttribute('aria-live', 'polite');
    this.hintTip.hidden = true;

    this.restartBtn.type = 'button';
    this.restartBtn.className = 'cr-restart-btn';
    this.restartBtn.setAttribute('aria-label', '重新开始');
    this.restartBtn.title = '重新开始';
    this.restartBtn.innerHTML = `${RESTART_ICON_SVG}<span class="cr-restart-label">重新开始</span>`;
    this.restartBtn.addEventListener('pointerdown', this.onRestartBtnPointerDown);
    this.restartBtn.addEventListener('click', this.onRestartBtnClick);

    this.demoBtn.type = 'button';
    this.demoBtn.className = 'cr-demo-btn';
    this.demoBtn.setAttribute('aria-label', '演示：自动播放当前关卡三星通关动作');
    this.demoBtn.title = '演示：自动播放当前关卡通关动作';
    this.demoBtn.innerHTML = `${DEMO_ICON_SVG}<span class="cr-demo-label">演示</span>`;
    this.demoBtn.addEventListener('pointerdown', this.onDemoBtnPointerDown);
    this.demoBtn.addEventListener('click', this.onDemoBtnClick);

    this.propsBar.append(this.handBtn, this.freezeBtn, this.hintBtn);
    this.ctx.hud.append(this.propsBar, this.hintTip, this.restartBtn, this.demoBtn);
    this.updatePropsUi();
  }

  private canRestart(): boolean {
    return (
      !this.menuOpen &&
      !this.paused &&
      !this.demo.active &&
      (this.phase === 'ready' ||
        this.phase === 'intro' ||
        this.phase === 'playing' ||
        this.demo.holdResult)
    );
  }

  private canDemo(): boolean {
    return (
      !this.menuOpen &&
      !this.paused &&
      (this.phase === 'ready' ||
        this.phase === 'intro' ||
        this.phase === 'playing' ||
        this.demo.holdResult)
    );
  }

  private updatePropsUi(): void {
    const playing = this.phase === 'playing' && !this.menuOpen && !this.paused;
    const freezeActive = this.freezeLeft > 0;
    const hintActive = playing && this.hintLeft > 0;
    const restartEnabled = this.canRestart();
    const demoEnabled = this.canDemo();
    const demoRunning = this.demo.active;
    const key = `${playing ? 1 : 0}|${this.handUsed ? 1 : 0}|${this.handArmed ? 1 : 0}|${
      this.handGrabbing ? 1 : 0
    }|${this.freezeUsed ? 1 : 0}|${freezeActive ? 1 : 0}|${hintActive ? 1 : 0}|${
      restartEnabled ? 1 : 0
    }|${demoEnabled ? 1 : 0}|${demoRunning ? 1 : 0}`;
    if (key === this.lastPropsUiKey) return;
    this.lastPropsUiKey = key;

    this.restartBtn.hidden = !restartEnabled;
    this.restartBtn.disabled = !restartEnabled;
    this.propsBar.hidden = demoRunning;
    this.demoBtn.hidden = !demoEnabled;
    this.demoBtn.disabled = !demoEnabled;
    this.demoBtn.classList.toggle('is-active', demoRunning);
    this.demoBtn.setAttribute('aria-pressed', demoRunning ? 'true' : 'false');
    this.demoBtn.setAttribute('aria-label', demoRunning ? '停止演示并重置当前关卡' : '演示：自动播放当前关卡通关动作');
    this.demoBtn.title = demoRunning ? '停止演示' : '演示：自动播放当前关卡通关动作';
    const demoLabel = this.demoBtn.querySelector('.cr-demo-label');
    if (demoLabel) demoLabel.textContent = demoRunning ? '停止演示' : '演示';

    this.handBtn.disabled = !playing || this.handUsed || this.handGrabbing;
    this.handBtn.classList.toggle('is-armed', this.handArmed);
    this.handBtn.classList.toggle('is-used', this.handUsed);
    this.handBtn.classList.toggle('is-grabbing', this.handGrabbing);
    this.handBtn.setAttribute('aria-pressed', this.handArmed ? 'true' : 'false');

    this.freezeBtn.disabled = !playing || this.freezeUsed;
    this.freezeBtn.classList.toggle('is-active', freezeActive);
    this.freezeBtn.classList.toggle('is-used', this.freezeUsed && !freezeActive);
    this.freezeBtn.setAttribute('aria-pressed', freezeActive ? 'true' : 'false');

    this.hintBtn.disabled = !playing;
    this.hintBtn.classList.toggle('is-active', hintActive);
    this.hintBtn.setAttribute('aria-pressed', hintActive ? 'true' : 'false');
  }

  private readonly onHandBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    if (this.handUsed || this.handGrabbing) return;
    this.sfx.unlock();
    if (this.handArmed) {
      this.handArmed = false;
      this.sfx.play('ui');
    } else {
      this.handArmed = true;
      this.sfx.play('ui');
    }
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onFreezeBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    if (this.freezeUsed || this.freezeLeft > 0) return;
    this.sfx.unlock();
    this.freezeUsed = true;
    this.freezeLeft = FREEZE_DURATION;
    this.sfx.play('freeze', 0);
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onHintBtnClick = (): void => {
    if (this.menuOpen || this.paused || this.phase !== 'playing') return;
    this.sfx.unlock();
    // 每次点击按当下进度重新锁定第一个未完成步骤；进行中再点则重播并重置动画相位
    const info = this.computeHintStep();
    // 首步要求等待 minTime>0 时，点提示需要启动物理让起跑计时前进，否则等待手势永不出现
    const first = this.level.hintGuide?.[0];
    if (!this.physicsStarted && first != null && first.minTime != null && first.minTime > 0) {
      this.physicsStarted = true;
    }
    this.hintLeft = HINT_DURATION;
    this.hintElapsed = 0;
    this.hintClickSeq += 1;
    this.hintLocked = info;
    this.sfx.play('ui');
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  };

  private readonly onRestartBtnPointerDown = (event: PointerEvent): void => {
    event.stopPropagation();
  };

  private readonly onRestartBtnClick = (event: MouseEvent): void => {
    event.stopPropagation();
    this.restartCurrentLevel();
  };

  private readonly onDemoBtnPointerDown = (event: PointerEvent): void => {
    event.stopPropagation();
  };

  private readonly onDemoBtnClick = (event: MouseEvent): void => {
    event.stopPropagation();
    if (this.demo.active) {
      this.stopDemo(true);
      return;
    }
    this.startDemo();
  };

  private readonly onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (this.menuOpen || this.paused || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== 'r' && event.key !== 'R') return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    ) {
      return;
    }
    if (!this.canRestart()) return;
    event.preventDefault();
    this.restartCurrentLevel();
  };

  /** 重新开始当前关卡：仅重置本局运行与当前场景，不动 unlocked / stars / lastLevel 存档 */
  private restartCurrentLevel(): void {
    if (!this.canRestart()) return;
    const now = performance.now();
    if (now - this.lastRestartAt < 250) return;
    this.lastRestartAt = now;
    this.sfx.unlock();
    this.sfx.play('ui');
    this.resetCurrentLevelState();
  }

  /** 当前关卡干净初始态（重新开始 / 演示开始与停止共用），不写任何存档 */
  private resetCurrentLevelState(): void {
    this.score = 0;
    this.time = 0;
    this.particleCursor = 0;
    this.ctx.setScore(0);
    this.cancelPointer();
    this.cancelHandAndFreeze();
    this.loadLevel(this.levelIndex, this.sceneIndex, {
      showIntro: false,
      keepRun: false,
    });
    this.updatePropsUi();
    this.updateHud(true);
    this.syncView();
    this.renderer.draw(this.view);
  }

  private beginHandGrab(pointerId: number): void {
    this.handUsed = true;
    this.handArmed = false;
    this.handGrabbing = true;
    this.handHold = 0;
    this.handPointerId = pointerId;
    this.candy.vx = 0;
    this.candy.vy = 0;
    this.trail.length = 0;
    // 魔法手抓取会绕过切绳；置位后松手下一帧即启动物理，按绳约束/碰撞/收星/嘴心正常结算
    this.physicsStarted = true;
    this.accumulator = 0;
    try {
      this.ctx.canvas.setPointerCapture(pointerId);
    } catch {
      // 个别环境不支持指针捕获，忽略即可
    }
    this.sfx.play('hand', 0);
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private moveHandGrab(event: PointerEvent): void {
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    const x = (event.clientX - rect.left - layout.originX) / layout.scale + this.cameraX;
    const y = (event.clientY - rect.top - layout.originY) / layout.scale + this.cameraY;
    const handMaxX = Math.max(HAND_MIN_X, (this.level.worldWidth ?? STAGE_WIDTH) - HAND_MIN_X);
    this.candy.x = clamp(x, HAND_MIN_X, handMaxX);
    this.candy.y = clamp(y, HAND_MIN_Y, HAND_MAX_Y);
    this.candy.vx = 0;
    this.candy.vy = 0;
    this.syncView();
  }

  private releaseHandGrab(): void {
    if (!this.handGrabbing) return;
    const id = this.handPointerId;
    this.handGrabbing = false;
    this.handPointerId = null;
    this.handHold = 0;
    if (id !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(id);
      } catch {
        // 已释放或环境不支持，忽略
      }
    }
    this.candy.vx = 0;
    this.candy.vy = 0;
    this.sfx.play('hand', 1);
    // 松手位置直接结算（嘴心/星/危险区），避免下一帧绳长钳位先把糖拉回嘴外
    if (this.phase === 'playing') this.checkStarsAndOutcome();
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  /** 暂停 / 打开选关 / 结束：终止抓取与冻结（已消耗不退还） */
  private cancelHandAndFreeze(): void {
    if (this.handGrabbing) {
      this.handGrabbing = false;
      this.handHold = 0;
      const id = this.handPointerId;
      if (id !== null) {
        try {
          this.ctx.canvas.releasePointerCapture(id);
        } catch {
          // ignore
        }
        this.handPointerId = null;
      }
      this.candy.vx = 0;
      this.candy.vy = 0;
    }
    this.handArmed = false;
    if (this.freezeLeft > 0) {
      this.freezeLeft = 0;
      this.freezeUsed = true;
    }
    this.updatePropsUi();
    this.syncView();
  }

  // ---------- 选关弹层 ----------

  private buildLevelsUi(): void {
    this.levelsRoot.className = 'cr-levels';
    this.levelsRoot.setAttribute('role', 'dialog');
    this.levelsRoot.setAttribute('aria-modal', 'true');
    this.levelsRoot.setAttribute('aria-label', '选择关卡');
    this.levelsRoot.hidden = true;

    const panel = document.createElement('div');
    panel.className = 'cr-levels-panel';
    if (SCENES_PER_LEVEL === 1) panel.classList.add('is-replica');

    const head = document.createElement('div');
    head.className = 'cr-levels-head';
    const headText = document.createElement('div');
    headText.className = 'cr-levels-head-text';
    this.levelsTitle.className = 'cr-levels-title';
    this.levelsTitle.textContent = '选择关卡';
    this.levelsSummary.className = 'cr-levels-summary';
    this.levelsSummary.textContent = `已收集糖星 0 / ${LEVEL_COUNT * SCENES_PER_LEVEL}`;
    headText.append(this.levelsTitle, this.levelsSummary);

    this.levelsClose.type = 'button';
    this.levelsClose.className = 'cr-levels-close';
    this.levelsClose.setAttribute('aria-label', '关闭选关');
    this.levelsClose.textContent = '✕';
    head.append(headText, this.levelsClose);

    this.levelsBody.className = 'cr-levels-body';

    const foot = document.createElement('p');
    foot.className = 'cr-levels-foot';
    foot.textContent =
      SCENES_PER_LEVEL === 1
        ? '复刻关卡全部解锁 · 点选关卡直接开始 · Esc 关闭'
        : '点选已解锁关卡开始新挑战 · Esc 关闭';

    panel.append(head, this.levelsBody, foot);
    this.levelsRoot.append(panel);
    this.ctx.hud.append(this.levelsRoot);

    this.levelsClose.addEventListener('click', this.onLevelsCloseClick);
    this.levelsRoot.addEventListener('click', this.onLevelsBackdropClick);
    this.levelsBody.addEventListener('click', this.onLevelsBodyClick);
  }

  private getUnlockedMax(): number {
    if (SCENES_PER_LEVEL === 1) return LEVEL_COUNT;
    return Math.min(LEVEL_COUNT, Math.max(1, Math.floor(this.progress.unlocked)));
  }

  private starsForLevel(id: number): number {
    const raw = this.progress.stars[String(id)];
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
    return Math.max(0, Math.min(MAX_STARS, Math.floor(value)));
  }

  private openLevels(): void {
    if (this.menuOpen) return;
    if (this.phase === 'ready' || this.phase === 'ended') return;
    if (this.demo.active || this.demo.holdResult) this.stopDemo(true);
    this.menuOpen = true;
    this.cancelPointer();
    this.cancelHandAndFreeze();
    this.renderer.draw(this.view);
    this.updatePropsUi();
    this.levelsLastFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.renderLevels();
    this.levelsRoot.hidden = false;
    this.levelsRoot.classList.add('is-open');
    this.levelsBody.scrollTop = 0;
    window.addEventListener('keydown', this.onLevelsKeyDown, true);
    this.sfx.play('ui');
    const current = this.levelsBody.querySelector<HTMLButtonElement>(
      '.cr-level-card.is-current:not(:disabled)',
    );
    const firstUnlocked = this.levelsBody.querySelector<HTMLButtonElement>(
      '.cr-level-card:not(:disabled)',
    );
    (current ?? firstUnlocked ?? this.levelsClose).focus({ preventScroll: true });
  }

  private closeLevels(restoreFocus = true): void {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    this.levelsRoot.classList.remove('is-open');
    this.levelsRoot.hidden = true;
    window.removeEventListener('keydown', this.onLevelsKeyDown, true);
    this.levelsBody.replaceChildren();
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
    if (restoreFocus) {
      const target = this.levelsBtn.isConnected ? this.levelsBtn : this.levelsLastFocus;
      target?.focus({ preventScroll: true });
    }
    this.levelsLastFocus = null;
  }

  private renderLevels(): void {
    const unlockedMax = this.getUnlockedMax();
    let totalStars = 0;
    for (let id = 1; id <= LEVEL_COUNT; id++) totalStars += this.starsForLevel(id);
    this.levelsSummary.textContent = `已收集糖星 ${totalStars} / ${LEVEL_COUNT * MAX_STARS}`;

    // 按关卡数据的 chapter 分组（复刻为 3 章 × 25 关；mock 数据也可正常分组）
    const chapters = new Map<number, LevelDef[]>();
    for (const def of LEVELS) {
      const list = chapters.get(def.chapter);
      if (list) list.push(def);
      else chapters.set(def.chapter, [def]);
    }
    const chapterNos = [...chapters.keys()].sort((a, b) => a - b);
    const fragment = document.createDocumentFragment();
    for (const chapterNo of chapterNos) {
      const defs = chapters.get(chapterNo) ?? [];
      const section = document.createElement('section');
      section.className = 'cr-chapter';
      section.dataset.chapter = String(chapterNo);

      const head = document.createElement('div');
      head.className = 'cr-chapter-head';
      const title = document.createElement('h3');
      title.className = 'cr-chapter-title';
      const chapterTitle = CHAPTER_TITLES[chapterNo - 1];
      title.textContent = chapterTitle
        ? `第 ${chapterNo} 章 · ${chapterTitle}`
        : `第 ${chapterNo} 章`;
      let chapterStars = 0;
      for (const def of defs) chapterStars += this.starsForLevel(def.id);
      const progressEl = document.createElement('span');
      progressEl.className = 'cr-chapter-progress';
      progressEl.textContent = `${chapterStars} / ${defs.length * MAX_STARS}`;
      head.append(title, progressEl);

      const grid = document.createElement('div');
      grid.className = 'cr-level-grid';
      for (const def of defs) {
        grid.append(this.createLevelCard(def.id, unlockedMax));
      }
      section.append(head, grid);
      fragment.append(section);
    }
    this.levelsBody.replaceChildren(fragment);
  }

  private createLevelCard(id: number, unlockedMax: number): HTMLButtonElement {
    const def = levelById(id);
    const name = LEVEL_NAMES[id - 1] ?? def.name;
    const unlocked = id <= unlockedMax;
    const stars = this.starsForLevel(id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cr-level-card';
    card.dataset.level = String(id);
    if (id === this.levelIndex) card.classList.add('is-current');
    if (!unlocked) {
      card.classList.add('is-locked');
      card.disabled = true;
      card.setAttribute('aria-label', `关卡 ${def.code} ${name}，未解锁`);
    } else {
      if (stars > 0) card.classList.add('is-cleared');
      card.setAttribute('aria-label', `关卡 ${def.code} ${name}，已获得 ${stars} 颗糖星`);
    }

    const num = document.createElement('span');
    num.className = 'cr-level-num';
    num.textContent = def.code;

    const nameEl = document.createElement('span');
    nameEl.className = 'cr-level-name';
    nameEl.textContent = name;

    const starRow = document.createElement('span');
    starRow.className = 'cr-level-stars';
    for (let i = 0; i < MAX_STARS; i++) {
      const star = document.createElement('span');
      star.className = i < stars ? 'cr-star is-earned' : 'cr-star';
      star.textContent = '★';
      star.setAttribute('aria-hidden', 'true');
      starRow.append(star);
    }

    card.append(num, nameEl, starRow);
    if (SCENES_PER_LEVEL > 1) {
      const scenes = document.createElement('span');
      scenes.className = 'cr-level-scenes';
      for (let s = 1; s <= SCENES_PER_LEVEL; s++) {
        const sceneDef = levelById(levelIdOf(id, s));
        const chip = document.createElement('span');
        chip.className = s <= stars ? 'cr-scene-chip is-done' : 'cr-scene-chip';
        chip.dataset.scene = String(s);
        chip.textContent = `${s} ${sceneDef.name}`;
        scenes.append(chip);
      }
      card.append(scenes);
    }
    if (!unlocked) {
      const lock = document.createElement('span');
      lock.className = 'cr-level-lock';
      lock.innerHTML = LOCK_ICON_SVG;
      lock.append('未解锁');
      card.append(lock);
    }
    return card;
  }

  private startLevelFromMenu(id: number): void {
    if (this.demo.active || this.demo.holdResult) this.stopDemo(false);
    this.closeLevels(false);
    this.requestedLevel = id;
    this.score = 0;
    this.attempts = MAX_ATTEMPTS;
    this.levelStars = 0;
    this.scoredStars.clear();
    this.scoredClears.clear();
    this.time = 0;
    this.particleCursor = 0;
    this.ctx.setScore(0);
    this.cancelPointer();
    this.cancelHandAndFreeze();
    this.loadLevel(id, 1, { showIntro: true, keepRun: false });
    this.setLastLevel(id);
    this.sfx.play('ui');
    this.updateHud(true);
    this.syncView();
    this.renderer.draw(this.view);
  }

  private trapLevelsFocus(event: KeyboardEvent): void {
    const focusables = Array.from(
      this.levelsRoot.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Node && this.levelsRoot.contains(active);
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private readonly onLevelsBtnClick = (): void => {
    if (this.menuOpen) return;
    if (this.phase === 'ready' || this.phase === 'ended') return;
    this.openLevels();
  };

  private readonly onLevelsCloseClick = (): void => {
    this.closeLevels();
  };

  private readonly onLevelsBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.levelsRoot) this.closeLevels();
  };

  private readonly onLevelsBodyClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const card = target.closest('.cr-level-card');
    if (!(card instanceof HTMLButtonElement)) return;
    event.stopPropagation();
    if (card.disabled) return;
    const rawId = card.dataset.level;
    const id = rawId ? Number(rawId) : Number.NaN;
    if (!Number.isInteger(id) || id < 1 || id > LEVEL_COUNT) return;
    if (id > this.getUnlockedMax()) return;
    if (this.phase === 'ended') return;
    this.startLevelFromMenu(id);
  };

  private readonly onLevelsKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      this.closeLevels();
      return;
    }
    if (event.code === 'Tab') this.trapLevelsFocus(event);
  };

  // ---------- 输入 ----------

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly onTouchMove = (event: TouchEvent): void => {
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.demo.active || this.menuOpen) return;
    this.sfx.unlock();
    if (this.paused) return;
    if (this.phase === 'winOverlay') {
      this.sfx.play('ui');
      this.afterWin();
      return;
    }
    if (this.phase === 'failOverlay') {
      this.sfx.play('ui');
      this.afterFail();
      return;
    }
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.handGrabbing) return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    const x = (event.clientX - rect.left - layout.originX) / layout.scale + this.cameraX;
    const y = (event.clientY - rect.top - layout.originY) / layout.scale + this.cameraY;
    // 魔法手已武装：点中糖果附近即抓取，不触发切绳/点泡
    if (this.phase === 'playing' && this.handArmed && !this.handUsed) {
      const hdx = x - this.candy.x;
      const hdy = y - this.candy.y;
      if (hdx * hdx + hdy * hdy <= HAND_GRAB_RADIUS * HAND_GRAB_RADIUS) {
        this.beginHandGrab(event.pointerId);
        if (event.cancelable) event.preventDefault();
        return;
      }
      this.handArmed = false;
      this.updatePropsUi();
      this.syncView();
    }
    // 复刻：滑轨绳钩拖动 / 气垫吹气（命中后不进入切绳指针）
    if (this.phase === 'intro' || this.phase === 'playing') {
      let hitRail = -1;
      let hitDist = RAIL_HOOK_RADIUS * RAIL_HOOK_RADIUS;
      for (let i = 0; i < this.rails.length; i++) {
        const rail = this.rails[i];
        const hdx = x - rail.hookX;
        const hdy = y - rail.hookY;
        const d2 = hdx * hdx + hdy * hdy;
        if (d2 <= hitDist) {
          hitDist = d2;
          hitRail = i;
        }
      }
      if (hitRail >= 0) {
        this.beginHookDrag(event.pointerId, hitRail, x, y);
        if (event.cancelable) event.preventDefault();
        return;
      }
      for (const cushion of this.cushions) {
        const cdx = x - cushion.x;
        const cdy = y - cushion.y;
        if (cdx * cdx + cdy * cdy <= CUSHION_HIT_RADIUS * CUSHION_HIT_RADIUS) {
          this.triggerCushion(cushion);
          if (event.cancelable) event.preventDefault();
          return;
        }
      }
    }
    // 糖泡中：点按糖心附近即点破，随后仍可继续拖动切绳
    if (this.phase === 'playing' && this.candyInBubble) {
      const dx = x - this.candy.x;
      const dy = y - this.candy.y;
      if (dx * dx + dy * dy <= BUBBLE_POP_RADIUS * BUBBLE_POP_RADIUS) this.popBubble();
    }
    if (this.activePointerId !== null) return;
    this.activePointerId = event.pointerId;
    this.superPowerPointerId = this.hasAttachedRope() ? null : event.pointerId;
    try {
      this.ctx.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 个别环境不支持指针捕获，忽略即可
    }
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pushTrail(this.lastPointerX, this.lastPointerY);
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.demo.active || this.menuOpen) return;
    if (this.paused) return;
    if (this.handGrabbing) {
      if (event.pointerId !== this.handPointerId) return;
      this.moveHandGrab(event);
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (this.hookDragIndex !== null && event.pointerId === this.hookDragPointerId) {
      const rect = this.ctx.canvas.getBoundingClientRect();
      const layout = this.renderer.layout;
      const x = (event.clientX - rect.left - layout.originX) / layout.scale + this.cameraX;
      const y = (event.clientY - rect.top - layout.originY) / layout.scale + this.cameraY;
      this.updateHookDrag(x, y);
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.pointerId !== this.activePointerId) return;
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    const layout = this.renderer.layout;
    const offsetX = rect.left + layout.originX;
    const offsetY = rect.top + layout.originY;
    const scale = layout.scale;
    const maybeCoalesced = (event as unknown as { getCoalescedEvents?: () => PointerEvent[] })
      .getCoalescedEvents;
    const coalesced = typeof maybeCoalesced === 'function' ? maybeCoalesced.call(event) : null;
    if (coalesced && coalesced.length > 0) {
      for (const ev of coalesced) {
        this.processPointerSample(ev.clientX, ev.clientY, offsetX, offsetY, scale);
      }
    } else {
      this.processPointerSample(event.clientX, event.clientY, offsetX, offsetY, scale);
    }
    if (event.cancelable) event.preventDefault();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.demo.active) return;
    if (this.handGrabbing && event.pointerId === this.handPointerId) {
      this.releaseHandGrab();
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (this.hookDragIndex !== null && event.pointerId === this.hookDragPointerId) {
      this.releaseHookDrag();
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.pointerId !== this.activePointerId) return;
    try {
      this.ctx.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // 已释放或环境不支持，忽略
    }
    this.activePointerId = null;
    this.superPowerPointerId = null;
  };

  private cancelPointer(): void {
    const id = this.activePointerId;
    if (id !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(id);
      } catch {
        // ignore
      }
      this.activePointerId = null;
    }
    this.superPowerPointerId = null;
    this.releaseHookDrag();
    this.trail.length = 0;
  }

  // ---------- 复刻机关交互 ----------

  private beginHookDrag(pointerId: number, railIndex: number, x: number, y: number): void {
    this.releaseHookDrag();
    const rail = this.rails[railIndex];
    if (!rail) return;
    this.hookDragIndex = railIndex;
    this.hookDragPointerId = pointerId;
    rail.dragging = true;
    this.updateHookDrag(x, y);
    try {
      this.ctx.canvas.setPointerCapture(pointerId);
    } catch {
      // 个别环境不支持指针捕获，忽略即可
    }
  }

  /** 把指针投影到轨道线段（t∈[0,1]）更新绳钩与对应绳锚；l0 保持不变 */
  private updateHookDrag(x: number, y: number): void {
    if (this.hookDragIndex === null) return;
    const rail = this.rails[this.hookDragIndex];
    if (!rail) return;
    const dx = rail.x2 - rail.x1;
    const dy = rail.y2 - rail.y1;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-6 ? clamp(((x - rail.x1) * dx + (y - rail.y1) * dy) / lenSq, 0, 1) : 0;
    rail.hookX = rail.x1 + dx * t;
    rail.hookY = rail.y1 + dy * t;
    if (rail.rope && rail.ropeIndex >= 0) {
      const rope = this.ropes[rail.ropeIndex];
      if (rope) {
        rope.ax = rail.hookX;
        rope.ay = rail.hookY;
      }
    }
  }

  private releaseHookDrag(): void {
    const id = this.hookDragPointerId;
    if (id !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(id);
      } catch {
        // ignore
      }
    }
    if (this.hookDragIndex !== null) {
      const rail = this.rails[this.hookDragIndex];
      if (rail) rail.dragging = false;
    }
    this.hookDragIndex = null;
    this.hookDragPointerId = null;
  }

  private triggerCushion(cushion: CushionRuntime): void {
    if (cushion.cooldown > 0) return;
    cushion.cooldown = CUSHION_COOLDOWN;
    cushion.blow = CUSHION_BLOW_TIME;
    cushion.taps += 1;
    this.physicsStarted = true;
    if (this.phase === 'intro') {
      this.phase = 'playing';
      this.introTimer = 0;
      this.banner = null;
    }
    this.sfx.play('bounce');
  }

  private processPointerSample(
    clientX: number,
    clientY: number,
    offsetX: number,
    offsetY: number,
    scale: number,
  ): void {
    if (this.handGrabbing) return;
    const x = (clientX - offsetX) / scale + this.cameraX;
    const y = (clientY - offsetY) / scale + this.cameraY;
    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    const minSwipe = Math.max(MIN_SWIPE, MIN_SWIPE_CSS / Math.max(scale, 1e-6));
    if (dx * dx + dy * dy < minSwipe * minSwipe) return;
    this.cutRopesAlongSegment(this.lastPointerX, this.lastPointerY, x, y, scale);
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pushTrail(x, y);
  }

  private pushTrail(x: number, y: number): void {
    if (this.trail.length >= 32) this.trail.shift();
    this.trail.push({ x, y, age: 0 });
  }

  private cutRopesAlongSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    scale: number,
  ): void {
    const cutTolerance = Math.max(CUT_TOLERANCE, CUT_TOLERANCE_CSS / Math.max(scale, 1e-6));
    const tolSq = cutTolerance * cutTolerance;
    for (const rope of this.ropes) {
      if (rope.cut) continue;
      sampleRope(
        rope.ax,
        rope.ay,
        this.candy.x,
        this.candy.y,
        rope.l0,
        this.scratchX,
        this.scratchY,
      );
      for (let i = 0; i < 8; i++) {
        closestSegSeg(
          this.scratchX[i],
          this.scratchY[i],
          this.scratchX[i + 1],
          this.scratchY[i + 1],
          x0,
          y0,
          x1,
          y1,
          this.closest,
        );
        if (this.closest.d2 <= tolSq) {
          this.cutRope(rope, this.closest.x, this.closest.y);
          break;
        }
      }
    }
  }

  private cutRope(rope: RopeRuntime, cutX: number, cutY: number): void {
    rope.cut = true;
    rope.cutX = cutX;
    rope.cutY = cutY;
    rope.cutCandyX = this.candy.x;
    rope.cutCandyY = this.candy.y;

    this.remnants.push({
      kind: 0,
      ax: rope.ax,
      ay: rope.ay,
      cutX,
      cutY,
      candyX: this.candy.x,
      candyY: this.candy.y,
      colorIndex: rope.colorIndex,
      age: 0,
      maxAge: CUT_TAIL_TIME,
    });
    this.remnants.push({
      kind: 1,
      ax: rope.ax,
      ay: rope.ay,
      cutX,
      cutY,
      candyX: this.candy.x,
      candyY: this.candy.y,
      colorIndex: rope.colorIndex,
      age: 0,
      maxAge: CUT_TAIL_TIME,
    });

    this.spawnFiberBurst(cutX, cutY, rope.colorIndex);
    // 复刻：切掉蜘蛛所爬的自动绳 → 蛛丝/蜘蛛作废，触发状态保持已触发
    for (const ar of this.autoRopes) {
      if (ar.kind === 'spider' && ar.ropeIndex >= 0 && this.ropes[ar.ropeIndex] === rope) {
        ar.spiderActive = false;
      }
    }
    if (rope.spider) rope.spiderActive = false;
    this.sfx.play('cut');
    this.physicsStarted = true;
    if (this.phase === 'intro') {
      this.phase = 'playing';
      this.introTimer = 0;
      this.banner = null;
    }
  }

  private popBubble(): void {
    if (!this.candyInBubble) return;
    this.candyInBubble = false;
    this.popCount += 1;
    this.spawnBubbleBurst(this.candy.x, this.candy.y, true);
    this.sfx.play('bubble', 1);
  }

  // ---------- 自动通关演示（真实物理 + 真实动作路径，不写存档） ----------

  private startDemo(): void {
    if (!this.canDemo()) return;
    if (this.demo.active || this.demo.holdResult) this.stopDemo(false);
    this.sfx.unlock();
    this.sfx.play('ui');
    this.resetCurrentLevelState();
    this.demo.active = true;
    this.demo.outcome = 'playing';
    this.demo.stepIndex = 0;
    this.demo.stepTotal = this.level.hintGuide?.length ?? 0;
    this.demo.step = null;
    this.demo.stepInfo = '准备开始';
    this.demo.stepElapsed = 0;
    this.demo.elapsed = 0;
    this.demo.actionWait = 0.06;
    this.demo.timeBias = 0;
    this.demo.actedCushionStep = -1;
    this.demo.pendingKey = '';
    this.demo.swipeCuts = 0;
    this.demo.fallbackCuts = 0;
    this.demo.holdResult = false;
    // 与真实游玩一致：首个动作（划绳/点气垫）才启动物理；仅当指南首步要求等待 minTime 时提前起跑
    const first = this.level.hintGuide?.[0];
    this.physicsStarted = first != null && first.minTime != null && first.minTime > 0;
    this.accumulator = 0;
    this.updatePropsUi();
    this.syncView();
    this.renderer.draw(this.view);
  }

  /** 停止演示：resetLevel=true 时把当前关恢复到干净初始态并恢复可玩 */
  private stopDemo(resetLevel: boolean): void {
    if (!this.demo.active && !this.demo.holdResult && this.demo.outcome !== 'playing') return;
    const wasActive = this.demo.active;
    this.demo.active = false;
    this.demo.holdResult = false;
    this.demo.outcome = wasActive ? 'stopped' : 'idle';
    this.demo.step = null;
    this.demo.stepInfo = '';
    this.demo.stepElapsed = 0;
    this.demo.actionWait = 0;
    this.demo.timeBias = 0;
    this.demo.actedCushionStep = -1;
    this.demo.pendingKey = '';
    this.clearHint();
    this.cancelHandAndFreeze();
    this.cancelPointer();
    if (resetLevel) {
      this.resetCurrentLevelState();
    } else {
      this.updatePropsUi();
      this.syncView();
      this.renderer.draw(this.view);
    }
  }

  /** 演示到达结局：保留结果横幅但隔离正常存档与跳关逻辑 */
  private finishDemo(outcome: 'won' | 'failed' | 'timeout'): void {
    if (!this.demo.active) return;
    this.demo.active = false;
    this.demo.outcome = outcome;
    this.demo.step = null;
    this.demo.stepInfo = '';
    this.demo.stepElapsed = 0;
    this.demo.pendingKey = '';
    this.demo.holdResult = true;
    this.clearHint();
    this.cancelHandAndFreeze();
    this.cancelPointer();
    if (outcome === 'timeout') {
      this.phase = 'failOverlay';
      this.levelStatus = 'failed';
      this.failTimer = 20;
      this.banner = {
        kind: 'fail',
        title: '演示超时',
        sub: '未能在时限内进嘴 · 不计入存档',
        stars: 0,
        age: 0,
        duration: 20,
      };
      this.sfx.play('fail');
    }
    this.updatePropsUi();
    this.updateHud();
    this.syncView();
    this.renderer.draw(this.view);
  }

  private updateDemo(dt: number): void {
    this.demo.elapsed += dt;
    this.demo.stepElapsed += dt;
    // DEV 演示把 __demoStepDelay 视为「玩家跟随提示的统一反应延迟」：
    // 相对默认 0.05s 的额外延迟用于整体平移 minTime 门槛，避免长提示链逐条累加漂移；
    // 普通游玩（非演示）与默认 0.05s 时 timeBias 恒为 0，行为完全不变。
    const demoDelay = import.meta.env.DEV
      ? (globalThis as unknown as { __demoStepDelay?: number }).__demoStepDelay
      : undefined;
    const rawDelay =
      typeof demoDelay === 'number' && Number.isFinite(demoDelay)
        ? Math.max(0, demoDelay)
        : 0.05;
    // hintGuide 的 minTime 拍点按 0.05s 基线反应调参：更快反应（<0.05s）不再提前，
    // 避免演示动作早于关卡调好的安全拍点（如 2-23 的 0.03s 情形）。
    const stepDelay = Math.max(0.05, rawDelay);
    this.demo.timeBias = Math.max(0, stepDelay - 0.05);
    if (this.demo.elapsed > 30) {
      this.finishDemo('timeout');
      return;
    }
    const info = this.computeHintStep();
    const step = info.step;
    this.demo.stepIndex = info.index;
    this.demo.stepTotal = info.total;
    this.demo.step = step;

    if (!step) {
      this.demo.stepInfo =
        info.index >= info.total
          ? '等待糖果进入嘴里'
          : `等待时机（第 ${info.index + 1}/${info.total} 步）`;
      this.demo.pendingKey = '';
      return;
    }

    let ready = false;
    let progress = 0;
    if (step.kind === 'cut') {
      // 自动绳目标索引可能晚于初始 ropes 才生成，必须等全部目标存在再动手
      const targets = step.ropes.filter((i) => this.ropes[i] && !this.ropes[i].cut);
      progress = step.ropes.filter((i) => this.ropes[i]?.cut).length;
      ready = targets.length > 0 && step.ropes.every((i) => this.ropes[i] !== undefined);
      this.demo.stepInfo = ready
        ? `切绳（第 ${info.index + 1}/${info.total} 步）`
        : `等待目标绳生成（第 ${info.index + 1}/${info.total} 步）`;
    } else if (step.kind === 'pop') {
      progress = this.popCount;
      ready = this.candyInBubble && this.popCount < (step.popIndex ?? 1);
      this.demo.stepInfo = `点破糖泡（第 ${info.index + 1}/${info.total} 步）`;
    } else {
      const cushion = this.cushions[step.c];
      progress = cushion?.taps ?? 0;
      ready = !!cushion && cushion.cooldown <= 0 && cushion.taps < (step.taps ?? 1);
      this.demo.stepInfo = `点按气垫（第 ${info.index + 1}/${info.total} 步）`;
    }

    if (!ready) {
      this.demo.pendingKey = '';
      return;
    }
    const key = `${info.index}|${step.kind}|${progress}`;
    if (this.demo.pendingKey !== key) {
      this.demo.pendingKey = key;
      // 多段点按气垫（同一步 taps>1）的后续点按属于同一次手势，只在冷却结束后补默认 0.05s，
      // 不随 __demoStepDelay 重复叠加；默认 0.05s 与普通玩法行为不变。
      const isCushionContinuation =
        step.kind === 'cushion' && this.demo.actedCushionStep === info.index;
      // 带 minTime 的步骤已由 timeBias 整体平移门槛，这里只补默认 0.05s；
      // 状态触发的步骤（无 minTime / minTime=0）仍按完整跟随延迟等待。
      this.demo.actionWait =
        isCushionContinuation ||
        (step.minTime != null && step.minTime > 0 && this.demo.timeBias > 0)
          ? 0.05
          : stepDelay;
      this.demo.stepElapsed = 0;
    }
    this.demo.actionWait -= dt;
    // 用极小容差代替 <= 0：0.05s 在 60fps 下恰好 3 帧，浮点累计会得到 6.9e-18
    // 这类正残差导致多等一帧（1/60 与 0.0166667 步长结果分叉）；普通游玩不走演示分支，不受影响。
    if (this.demo.actionWait <= 1e-6) {
      this.executeDemoStep(step);
      this.demo.pendingKey = '';
    }
  }

  private executeDemoStep(step: HintGuideStep): void {
    if (step.kind === 'cut') {
      const targets = step.ropes.filter((i) => this.ropes[i] && !this.ropes[i].cut);
      const swipe = this.planDemoCut(targets);
      if (swipe) {
        const before = this.ropes.map((r) => r.cut);
        this.cutRopesAlongSegment(swipe.x1, swipe.y1, swipe.x2, swipe.y2, this.renderer.layout.scale);
        this.pushTrail(swipe.x1, swipe.y1);
        this.pushTrail(swipe.x2, swipe.y2);
        const wrongCut = this.ropes.some((r, i) => r.cut && !before[i] && !targets.includes(i));
        const done = targets.every((i) => this.ropes[i]?.cut);
        if (done && !wrongCut) {
          this.demo.swipeCuts += 1;
          return;
        }
      }
      // 几何上无法避开非目标绳时，只显式切断目标绳（不计真实 swipe）
      for (const i of targets) {
        const rope = this.ropes[i];
        if (!rope || rope.cut) continue;
        sampleRope(
          rope.ax,
          rope.ay,
          this.candy.x,
          this.candy.y,
          rope.l0,
          this.demoScratchX,
          this.demoScratchY,
        );
        const mx = (this.demoScratchX[3] + this.demoScratchX[5]) * 0.5;
        const my = (this.demoScratchY[3] + this.demoScratchY[5]) * 0.5;
        this.cutRope(rope, mx, my);
        this.demo.fallbackCuts += 1;
      }
      return;
    }
    if (step.kind === 'pop') {
      const before = this.popCount;
      this.popBubble();
      if (this.popCount > before) this.demo.stepInfo = '已点破糖泡';
      return;
    }
    const cushion = this.cushions[step.c];
    if (!cushion || cushion.cooldown > 0) return;
    const before = cushion.taps;
    this.demo.actedCushionStep = this.demo.stepIndex;
    this.triggerCushion(cushion);
    if (cushion.taps > before) this.demo.stepInfo = `已点按气垫 ${cushion.taps}`;
  }

  private demoRopeHit(
    rope: RopeRuntime,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    tolSq: number,
  ): boolean {
    sampleRope(
      rope.ax,
      rope.ay,
      this.candy.x,
      this.candy.y,
      rope.l0,
      this.demoHitX,
      this.demoHitY,
    );
    for (let i = 0; i < 8; i++) {
      closestSegSeg(
        this.demoHitX[i],
        this.demoHitY[i],
        this.demoHitX[i + 1],
        this.demoHitY[i + 1],
        x0,
        y0,
        x1,
        y1,
        this.demoHit,
      );
      if (this.demoHit.d2 <= tolSq) return true;
    }
    return false;
  }

  /** 沿目标绳实时折线搜索一条不与任何非目标绳相交的真实划绳线段 */
  private planDemoCut(targets: readonly number[]): {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null {
    const scale = Math.max(this.renderer.layout.scale, 1e-6);
    const cutTolerance = Math.max(CUT_TOLERANCE, CUT_TOLERANCE_CSS / scale);
    const tolSq = cutTolerance * cutTolerance;
    const minLen = Math.max(MIN_SWIPE, MIN_SWIPE_CSS / scale) * 1.4;
    const forbidden: number[] = [];
    for (let i = 0; i < this.ropes.length; i++) {
      if (!this.ropes[i].cut && !targets.includes(i)) forbidden.push(i);
    }
    let best: { x1: number; y1: number; x2: number; y2: number; score: number } | null = null;
    for (const ti of targets) {
      const rope = this.ropes[ti];
      if (!rope || rope.cut) continue;
      sampleRope(
        rope.ax,
        rope.ay,
        this.candy.x,
        this.candy.y,
        rope.l0,
        this.demoScratchX,
        this.demoScratchY,
      );
      for (let seg = 0; seg < 8; seg++) {
        const ax = this.demoScratchX[seg];
        const ay = this.demoScratchY[seg];
        const tx = this.demoScratchX[seg + 1] - ax;
        const ty = this.demoScratchY[seg + 1] - ay;
        const tl = Math.hypot(tx, ty);
        if (tl < 1) continue;
        const baseNx = -ty / tl;
        const baseNy = tx / tl;
        for (const frac of [0.25, 0.5, 0.75]) {
          const mx = ax + tx * frac;
          const my = ay + ty * frac;
          for (const ang of [0, 0.35, -0.35, 0.7, -0.7]) {
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const nx = baseNx * ca - baseNy * sa;
            const ny = baseNx * sa + baseNy * ca;
            for (const half of [Math.max(14, minLen / 2), 26, 36, 48, 62]) {
              if (half * 2 < minLen) continue;
              const x1 = mx - nx * half;
              const y1 = my - ny * half;
              const x2 = mx + nx * half;
              const y2 = my + ny * half;
              let blocked = false;
              for (const fi of forbidden) {
                if (this.demoRopeHit(this.ropes[fi], x1, y1, x2, y2, tolSq)) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) continue;
              if (!this.demoRopeHit(rope, x1, y1, x2, y2, tolSq)) continue;
              const score = half * 10 + Math.abs(ang) * 100 + seg * 3;
              if (!best || score < best.score) best = { x1, y1, x2, y2, score };
            }
          }
        }
      }
    }
    return best;
  }

  private syncDemoTip(): void {
    this.hintTip.classList.add('is-demo');
    let text: string;
    const step = this.demo.step;
    if (step) {
      const label =
        step.kind === 'cut' ? '划断绳子' : step.kind === 'pop' ? '点破糖泡' : '点按气垫';
      text = `演示中 · 第 ${this.demo.stepIndex + 1}/${this.demo.stepTotal} 步：${
        step.tip ?? label
      }`;
    } else if (this.demo.stepIndex < this.demo.stepTotal) {
      text = `演示中 · 第 ${this.demo.stepIndex + 1}/${this.demo.stepTotal} 步：${
        this.level.hintGuide?.[this.demo.stepIndex]?.tip ?? '等待时机'
      }`;
    } else {
      text = '演示中 · 等待糖果进入嘴里';
    }
    if (text !== this.lastHintTipText) {
      this.lastHintTipText = text;
      this.hintTip.textContent = text;
    }
    this.hintTip.dataset.hintStep = String(this.demo.stepIndex);
    this.hintTip.hidden = false;
  }

  // ---------- 关卡与状态机 ----------

  private setLastLevel(level: number): void {
    this.progress.lastLevel = clamp(Math.floor(level), 1, LEVEL_COUNT);
    saveProgress(this.progress);
  }

  private loadLevel(
    levelIndex: number,
    sceneIndex: number,
    options: { showIntro: boolean; keepRun: boolean; resetLevel?: boolean; initialStars?: number },
  ): void {
    if (this.demo.active) this.stopDemo(false);
    this.cancelPointer();
    const safeLevel = Math.min(LEVEL_COUNT, Math.max(1, Math.floor(levelIndex)));
    const safeScene = Math.min(SCENES_PER_LEVEL, Math.max(1, Math.floor(sceneIndex)));
    const def = levelById(levelIdOf(safeLevel, safeScene));
    this.levelIndex = safeLevel;
    this.sceneIndex = safeScene;
    this.requestedLevel = safeLevel;
    this.level = def;
    const worldWidth = def.worldWidth ?? STAGE_WIDTH;
    const worldHeight = def.worldHeight ?? STAGE_HEIGHT;
    const maxX = Math.max(0, worldWidth - STAGE_WIDTH);
    const maxY = Math.max(0, worldHeight - STAGE_HEIGHT);
    const restX = clamp(def.candy.x - STAGE_WIDTH * 0.5, 0, maxX);
    const restY = clamp(def.candy.y - STAGE_HEIGHT * 0.5, 0, maxY);
    this.cameraX = restX;
    this.cameraY = restY;
    this.cameraIntroActive = false;
    this.cameraIntroElapsed = 0;
    this.cameraIntroFromX = restX;
    this.cameraIntroFromY = restY;
    this.cameraIntroToX = restX;
    this.cameraIntroToY = restY;
    // 滚动长关入场镜头：从关卡另一端平滑平移到以糖果为中心的起始视野，先展示关卡与角色位置
    if (options.showIntro && (maxX > 0 || maxY > 0)) {
      this.cameraIntroFromX = maxX > 0 ? (restX <= maxX * 0.5 ? maxX : 0) : restX;
      this.cameraIntroFromY = maxY > 0 ? (restY <= maxY * 0.5 ? maxY : 0) : restY;
      this.cameraX = this.cameraIntroFromX;
      this.cameraY = this.cameraIntroFromY;
      this.cameraIntroActive = true;
    }
    this.candy.x = def.candy.x;
    this.candy.y = def.candy.y;
    this.candy.vx = 0;
    this.candy.vy = 0;
    this.candy.rot = 0;
    this.candyInBubble = false;
    this.physicsTime = 0;
    this.popCount = 0;

    const ropeStretch = def.ropeStretch ?? 1;
    this.ropePhysics = [];
    this.ropes = def.ropes.map((rope, index) => {
      const dx = def.candy.x - rope.ax;
      const dy = def.candy.y - rope.ay;
      const dist = Math.hypot(dx, dy);
      const l0 = dist * rope.slack;
      const stretch = rope.stretch ?? ropeStretch;
      this.ropePhysics.push({
        elastic: rope.elastic ?? def.ropeElastic ?? false,
        stiff: rope.stiffness ?? def.ropeStiffness ?? 1,
        damping: rope.damping ?? def.ropeDamping ?? 1,
        stretch,
      });
      return {
        ax: rope.ax,
        ay: rope.ay,
        l0,
        maxLen: l0 * MAX_STRETCH * stretch,
        colorIndex: index,
        tautRedness: ropeTautRedness(dist, l0),
        cut: false,
        cutX: 0,
        cutY: 0,
        cutCandyX: def.candy.x,
        cutCandyY: def.candy.y,
        spider: rope.spider ?? false,
        spiderActive: rope.spider ?? false,
        spiderTravel: 0,
        spiderX: rope.ax,
        spiderY: rope.ay - 24,
      };
    });
    this.stars = def.stars.map((star, index) => ({
      x: star.x,
      y: star.y,
      collected: false,
      phase: index * 1.7,
    }));
    this.pegs = (def.pegs ?? []).map((peg) => ({
      x: peg.x,
      y: peg.y,
      bx: peg.x,
      by: peg.y,
      move: peg.move ?? null,
      pulse: 0,
      cooldown: 0,
    }));
    this.spikes = (def.spikes ?? []).map((sp) => ({
      x1: sp.x1,
      y1: sp.y1,
      x2: sp.x2,
      y2: sp.y2,
      bx1: sp.x1,
      by1: sp.y1,
      bx2: sp.x2,
      by2: sp.y2,
      move: sp.move ?? null,
      spin: sp.spin ?? null,
    }));
    this.bubbles = (def.bubbles ?? []).map((bubble) => ({
      x: bubble.x,
      y: bubble.y,
      fragile: bubble.fragile ?? false,
      used: false,
    }));
    this.portals = [];
    (def.portals ?? []).forEach((portal, pair) => {
      this.portals.push({
        x: portal.ax,
        y: portal.ay,
        pair,
        colorIndex: pair % 4,
        cooldown: 0,
        pulse: 0,
      });
      this.portals.push({
        x: portal.bx,
        y: portal.by,
        pair,
        colorIndex: pair % 4,
        cooldown: 0,
        pulse: 0,
      });
    });
    this.bouncers = (def.bouncers ?? []).map((b) => ({
      x: b.x,
      y: b.y,
      w: b.w ?? BOUNCER_DEFAULT_W,
      squash: 0,
    }));
    this.bouncerCooldowns = this.bouncers.map(() => 0);

    // 复刻新增机关运行时
    this.autoRopes = (def.autoRopes ?? []).map((ar) => ({
      x: ar.x,
      y: ar.y,
      r: ar.r,
      kind: ar.kind,
      triggered: false,
      ropeIndex: -1,
      spiderActive: false,
      spiderTravel: 0,
      spiderX: ar.x,
      spiderY: ar.y,
    }));
    this.cushions = (def.cushions ?? []).map((c) => ({
      x: c.x,
      y: c.y,
      angle: c.angle,
      cooldown: 0,
      blow: 0,
      taps: 0,
    }));
    this.rails = (def.rails ?? []).map((r) => ({
      x1: r.x1,
      y1: r.y1,
      x2: r.x2,
      y2: r.y2,
      hookX: r.hook.x,
      hookY: r.hook.y,
      rope: r.rope,
      ropeIndex: -1,
      dragging: false,
    }));
    // 每个 rope=true 的滑轨创建动态锚点绳：初始 L0 = 初始绳钩到糖果距离（slack=1.0）
    for (const rail of this.rails) {
      if (!rail.rope) continue;
      const railDist = Math.hypot(def.candy.x - rail.hookX, def.candy.y - rail.hookY);
      const l0 = Math.max(1, railDist);
      rail.ropeIndex = this.ropes.length;
      this.ropePhysics.push({
        elastic: this.level.ropeElastic ?? false,
        stiff: this.level.ropeStiffness ?? 1,
        damping: this.level.ropeDamping ?? 1,
        stretch: this.level.ropeStretch ?? 1,
      });
      this.ropes.push({
        ax: rail.hookX,
        ay: rail.hookY,
        l0,
        maxLen: l0 * MAX_STRETCH,
        colorIndex: this.ropes.length,
        tautRedness: ropeTautRedness(railDist, l0),
        cut: false,
        cutX: 0,
        cutY: 0,
        cutCandyX: def.candy.x,
        cutCandyY: def.candy.y,
        spider: false,
        spiderActive: false,
        spiderTravel: 0,
        spiderX: rail.hookX,
        spiderY: rail.hookY,
      });
    }
    this.sparks = (def.sparks ?? []).map((sp) => ({
      x1: sp.x1,
      y1: sp.y1,
      x2: sp.x2,
      y2: sp.y2,
      period: sp.period,
      phase: sp.phase,
      duty: sp.duty,
      active: isSparkActive(sp, 0),
    }));
    this.updateMovingHazards();

    // 道具每场景重置（切换场景 / 失败自动重试都恢复一次）
    const heldId = this.handPointerId;
    if (heldId !== null) {
      try {
        this.ctx.canvas.releasePointerCapture(heldId);
      } catch {
        // ignore
      }
      this.handPointerId = null;
    }
    this.handUsed = false;
    this.handArmed = false;
    this.handGrabbing = false;
    this.handHold = 0;
    this.superPowerPointerId = null;
    this.freezeUsed = false;
    this.freezeLeft = 0;
    this.clearHint();

    this.remnants.length = 0;
    this.trail.length = 0;
    for (const particle of this.particles) particle.active = false;
    for (const float of this.floats) float.active = false;

    // 复刻：糖果开局就在糖泡内（2-20 / 3-23）时糖泡会立即托起糖果，物理必须从开局就启动
    const startsInBubble = (def.bubbles ?? []).some(
      (b) =>
        (def.candy.x - b.x) * (def.candy.x - b.x) + (def.candy.y - b.y) * (def.candy.y - b.y) <=
        BUBBLE_CATCH_RADIUS * BUBBLE_CATCH_RADIUS,
    );
    this.physicsStarted = def.ropes.length === 0 || startsInBubble;
    this.accumulator = 0;
    this.sceneCollected = 0;
    if (!options.keepRun) {
      this.score = 0;
      this.attempts = MAX_ATTEMPTS;
      this.levelStars = Math.max(0, Math.min(MAX_STARS, options.initialStars ?? 0));
      this.scoredStars.clear();
      this.scoredClears.clear();
    } else if (options.resetLevel) {
      this.attempts = MAX_ATTEMPTS;
      this.levelStars = 0;
    }
    this.levelStatus = 'playing';
    this.shake = 0;
    this.flash = 0;
    this.flashKind = 'none';
    this.mouthEat = 0;
    this.winTimer = 0;
    this.failTimer = 0;
    this.introTimer = 0;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    if (options.showIntro) {
      this.phase = 'intro';
      this.introTimer = INTRO_TIME;
      this.banner = {
        kind: 'intro',
        title: def.name,
        sub: def.hint,
        stars: 0,
        age: 0,
        duration: INTRO_TIME,
      };
    } else {
      this.phase = 'playing';
      this.banner = null;
    }
    this.updateHud(true);
    this.updatePropsUi();
  }

  private afterWin(): void {
    if (this.phase !== 'winOverlay') return;
    if (this.demo.holdResult) {
      this.demo.holdResult = false;
      this.demo.outcome = 'idle';
      this.resetCurrentLevelState();
      return;
    }
    if (this.sceneIndex < SCENES_PER_LEVEL) {
      this.loadLevel(this.levelIndex, this.sceneIndex + 1, {
        showIntro: true,
        keepRun: true,
      });
    } else if (this.levelIndex >= LEVEL_COUNT) {
      this.finishRun();
      return;
    } else {
      const nextLevel = Math.min(LEVEL_COUNT, this.levelIndex + 1);
      this.loadLevel(nextLevel, 1, {
        showIntro: true,
        keepRun: true,
        resetLevel: true,
      });
      this.setLastLevel(nextLevel);
    }
    this.syncView();
    this.renderer.draw(this.view);
  }

  private afterFail(): void {
    if (this.phase !== 'failOverlay') return;
    if (this.demo.holdResult) {
      this.demo.holdResult = false;
      this.demo.outcome = 'idle';
      this.resetCurrentLevelState();
      return;
    }
    if (this.attempts <= 0) {
      this.finishRun();
      return;
    }
    this.loadLevel(this.levelIndex, this.sceneIndex, {
      showIntro: false,
      keepRun: true,
    });
    this.syncView();
    this.renderer.draw(this.view);
  }

  private finishRun(): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.banner = null;
    this.cancelPointer();
    this.updatePropsUi();
    this.ctx.end();
  }

  private win(): void {
    if (this.phase !== 'playing') return;
    const demo = this.demo.active;
    this.phase = 'winOverlay';
    this.levelStatus = 'won';
    this.winTimer = demo ? 20 : WIN_TIME;
    let gainedClear = false;
    if (!demo) {
      const sceneId = this.level.id;
      // 场景过关分同一场景每次运行只加一次（重试通关不重复加）
      if (!this.scoredClears.has(sceneId)) {
        this.scoredClears.add(sceneId);
        this.score += 200;
        this.ctx.setScore(this.score);
        gainedClear = true;
      }
    }
    this.mouthEat = 1;
    this.flash = 1;
    this.flashKind = 'win';
    this.shake = 0.25;
    this.spawnWinBurst(this.level.mouth.x, this.level.mouth.y);
    if (gainedClear) this.spawnFloatText('+200', this.level.mouth.x, this.level.mouth.y - 72);
    this.sfx.play('win');

    // 关卡星 = 本关已收集糖星数（0..3，只增不减）；演示态绝不写 progress / 存档
    const collectedStars = Math.min(MAX_STARS, this.sceneCollected);
    this.levelStars = Math.max(this.levelStars, collectedStars);
    if (demo) {
      this.banner = {
        kind: 'win',
        title: '演示完成',
        sub: `${collectedStars} / 3 糖星 · 不计入存档`,
        stars: collectedStars,
        age: 0,
        duration: 20,
      };
      this.cancelPointer();
      this.clearHint();
      this.cancelHandAndFreeze();
      this.finishDemo('won');
      return;
    }
    const key = String(this.levelIndex);
    const prevRaw = this.progress.stars[key];
    const prev = typeof prevRaw === 'number' && Number.isFinite(prevRaw) ? prevRaw : 0;
    this.progress.stars[key] = Math.min(MAX_STARS, Math.max(0, Math.max(prev, collectedStars)));
    if (this.sceneIndex === SCENES_PER_LEVEL) {
      this.progress.unlocked = Math.min(
        LEVEL_COUNT,
        Math.max(this.progress.unlocked, this.levelIndex + 1),
      );
      // 通关 overlay 直接关页面时也从下一关恢复（最后一关保持 LEVEL_COUNT）
      this.progress.lastLevel = Math.min(LEVEL_COUNT, this.levelIndex + 1);
    }
    saveProgress(this.progress);

    const rewardText = gainedClear ? '+200 分 · ' : '';
    const finalScene = this.sceneIndex === SCENES_PER_LEVEL;
    const lastLevel = this.levelIndex >= LEVEL_COUNT;
    this.banner = finalScene
      ? {
          kind: 'win',
          title: '关卡通过！',
          sub: `${collectedStars} / 3 糖星 · ${rewardText}${
            lastLevel ? '点按查看结算' : '点按继续下一关'
          }`,
          stars: collectedStars,
          age: 0,
          duration: WIN_TIME,
        }
      : {
          kind: 'win',
          title: '场景通过！',
          sub: `+1 星 · ${rewardText}点按继续`,
          stars: this.levelStars,
          age: 0,
          duration: WIN_TIME,
        };
    this.cancelPointer();
    this.clearHint();
    this.cancelHandAndFreeze();
    this.updateHud();
    this.updatePropsUi();
  }

  private fail(reason: FailReason): void {
    if (this.phase !== 'playing') return;
    const demo = this.demo.active;
    this.phase = 'failOverlay';
    this.levelStatus = 'failed';
    if (!demo) this.attempts = Math.max(0, this.attempts - 1);
    this.failTimer = demo ? 20 : this.attempts <= 0 ? EMPTY_TIME : FAIL_TIME;
    this.shake = 1;
    this.flash = 1;
    this.flashKind = 'fail';
    this.spawnFailBurst(this.candy.x, this.candy.y);
    this.sfx.play('fail');

    const title = demo ? '演示未通关' : this.attempts <= 0 ? '糖罐空啦…' : reason === 'spike' ? '扎到啦…' : '糖掉了…';
    const sub = demo
      ? '不计入存档 · 可重新演示或手动挑战'
      : this.attempts <= 0
        ? '本局结束'
        : `点按重试 · 剩余尝试糖 ×${this.attempts}`;
    this.banner = {
      kind: 'fail',
      title,
      sub,
      stars: 0,
      age: 0,
      duration: this.failTimer,
    };
    this.cancelPointer();
    this.clearHint();
    this.cancelHandAndFreeze();
    this.updateHud();
    this.updatePropsUi();
    if (demo) this.finishDemo('failed');
  }

  // ---------- 物理 ----------

  /** 糖果是否仍被未切断的绳子拴住：此时指针只用于划绳，不触发超能力牵引 */
  private hasAttachedRope(): boolean {
    return this.ropes.some((rope) => !rope.cut);
  }

  private stepPhysics(h: number): void {
    const c = this.candy;
    const prevX = c.x;
    const prevY = c.y;
    this.physicsTime += h;
    this.updateMovingHazards();
    for (const peg of this.pegs) {
      if (peg.cooldown > 0) peg.cooldown = Math.max(0, peg.cooldown - h);
    }
    for (const portal of this.portals) {
      if (portal.cooldown > 0) portal.cooldown = Math.max(0, portal.cooldown - h);
    }
    for (let i = 0; i < this.bouncerCooldowns.length; i++) {
      if (this.bouncerCooldowns[i] > 0) {
        this.bouncerCooldowns[i] = Math.max(0, this.bouncerCooldowns[i] - h);
      }
    }
    for (const cushion of this.cushions) {
      if (cushion.cooldown > 0) cushion.cooldown = Math.max(0, cushion.cooldown - h);
      if (cushion.blow > 0) cushion.blow = Math.max(0, cushion.blow - h);
    }
    // 复刻：糖果边缘碰到虚线感应圈 → 生成一根新绳（蜘蛛开始爬行）
    this.triggerAutoRopes();
    // 复刻 1-14 superpower 近似：仅当本次按下手势开始时糖果已脱绳（且当前仍无绳）才减弱重力并施加强吸引力，
    // 避免划绳手势切断绳子后在同一手势里把糖果带偏；脱绳后按住可让糖果跟随手指上升/移动
    let superActive = false;
    let superAx = 0;
    let superAy = 0;
    if (
      this.level.special === 'superpower' &&
      this.activePointerId !== null &&
      this.superPowerPointerId === this.activePointerId &&
      !this.handGrabbing &&
      !this.hasAttachedRope()
    ) {
      const targetX = clamp(this.lastPointerX, 0, this.level.worldWidth ?? STAGE_WIDTH);
      const targetY = clamp(this.lastPointerY, 0, this.level.worldHeight ?? STAGE_HEIGHT);
      const sdx = targetX - c.x;
      const sdy = targetY - c.y;
      const sd = Math.hypot(sdx, sdy);
      if (sd > 8) {
        superAx = (sdx / sd) * SUPERPOWER_ACCEL;
        superAy = (sdy / sd) * SUPERPOWER_ACCEL;
        superActive = true;
      }
    }
    let ax = superAx;
    let ay = GRAVITY * (superActive ? SUPERPOWER_GRAVITY_SCALE : 1) + superAy;

    const wind = this.level.wind;
    if (
      wind &&
      c.x >= wind.x1 &&
      c.x <= wind.x2 &&
      c.y >= wind.y1 &&
      c.y <= wind.y2
    ) {
      ax += wind.ax;
      ay += wind.ay;
    }
    if (this.candyInBubble) ay -= BUBBLE_LIFT;

    // 复刻：气垫吹气（沿 angle 的梯形气流区内施加持续加速度）
    for (const cushion of this.cushions) {
      if (cushion.blow <= 0) continue;
      const dx = c.x - cushion.x;
      const dy = c.y - cushion.y;
      const dirX = Math.cos(cushion.angle);
      const dirY = Math.sin(cushion.angle);
      const along = dx * dirX + dy * dirY;
      if (along < 0 || along > CUSHION_LENGTH) continue;
      const perp = Math.abs(-dx * dirY + dy * dirX);
      const halfW =
        CUSHION_HALF_START +
        ((CUSHION_HALF_END - CUSHION_HALF_START) * along) / CUSHION_LENGTH;
      if (perp <= halfW) {
        const power = this.level.cushionPower ?? 1;
        ax += dirX * CUSHION_ACCEL * power;
        ay += dirY * CUSHION_ACCEL * power;
      }
    }

    // 复刻：elastic 绳为双向弹簧（压缩时也有预紧力），可还原原版拉紧/弹射轨迹；默认关闭不影响其它关卡
    for (let ri = 0; ri < this.ropes.length; ri++) {
      const rope = this.ropes[ri];
      if (rope.cut) continue;
      const ph = this.ropePhysics[ri] ?? {
        elastic: this.level.ropeElastic ?? false,
        stiff: this.level.ropeStiffness ?? 1,
        damping: this.level.ropeDamping ?? 1,
        stretch: this.level.ropeStretch ?? 1,
      };
      const dx = c.x - rope.ax;
      const dy = c.y - rope.ay;
      const dist = Math.hypot(dx, dy);
      if ((ph.elastic ? dist > 1e-6 : dist > rope.l0 && dist > 1e-6)) {
        const nx = dx / dist;
        const ny = dy / dist;
        const spring = ROPE_K * ph.stiff * (dist - rope.l0);
        ax -= nx * spring;
        ay -= ny * spring;
        const radial = c.vx * nx + c.vy * ny;
        const damp = ROPE_C * ph.stiff * ph.damping * radial;
        ax -= nx * damp;
        ay -= ny * damp;
      }
    }
    // 复刻：三段泡泡链的水平牵引（仅 1-13 启用，默认关闭）
    const bubbleDrift = this.level.bubbleDrift ?? 0;
    if (this.candyInBubble && bubbleDrift > 0) {
      let best: BubbleRuntime | null = null;
      let bestD2 = Infinity;
      for (const b of this.bubbles) {
        if (b.used) continue;
        const d2 = (b.x - c.x) ** 2 + (b.y - c.y) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = b; }
      }
      if (best) ax += (best.x - c.x) * bubbleDrift;
      else if (this.level.bubbleDriftMouth) ax += (this.level.mouth.x - c.x) * bubbleDrift;
    }

    c.vx += ax * h;
    c.vy += ay * h;
    const air = Math.exp(-AIR_DAMPING * h);
    c.vx *= air;
    c.vy *= air;
    if (this.candyInBubble) {
      c.vx *= Math.exp(-(this.level.bubbleDragX ?? BUBBLE_DRAG_X) * h);
      c.vy *= Math.exp(-BUBBLE_DRAG_Y * h);
    }
    const maxSpeed = superActive ? SUPERPOWER_MAX_SPEED : MAX_SPEED;
    const speedSq = c.vx * c.vx + c.vy * c.vy;
    if (speedSq > maxSpeed * maxSpeed) {
      const inv = maxSpeed / Math.sqrt(speedSq);
      c.vx *= inv;
      c.vy *= inv;
    }
    c.x += c.vx * h;
    c.y += c.vy * h;
    if (this.candyInBubble && c.y < BUBBLE_HOVER_Y) {
      c.y = BUBBLE_HOVER_Y;
      if (c.vy < 0) c.vy = 0;
    }

    // 最大拉伸硬钳位（多绳时迭代两次，避免互相拉扯后越界）
    for (let iter = 0; iter < 2; iter++) {
      for (const rope of this.ropes) {
        if (rope.cut) continue;
        const dx = c.x - rope.ax;
        const dy = c.y - rope.ay;
        const dist = Math.hypot(dx, dy);
        if (dist > rope.maxLen && dist > 1e-6) {
          const nx = dx / dist;
          const ny = dy / dist;
          c.x = rope.ax + nx * rope.maxLen;
          c.y = rope.ay + ny * rope.maxLen;
          const radial = c.vx * nx + c.vy * ny;
          if (radial > 0) {
            c.vx -= nx * radial;
            c.vy -= ny * radial;
          }
        }
      }
    }

    // 复刻：蜘蛛沿绳爬向糖果（进入捕捉距离即失败）
    if (this.updateSpiders(h)) return;

    // 复刻：电火花激活时接触即失败（与尖刺同一失败路径）
    for (const sp of this.sparks) {
      sp.active = isSparkActive(sp, this.getWorldTime());
      if (
        sp.active &&
        pointSegDistSq(c.x, c.y, sp.x1, sp.y1, sp.x2, sp.y2) <=
          SPARK_FAIL_DIST * SPARK_FAIL_DIST
      ) {
        this.fail('spike');
        return;
      }
    }

    // 第 5 章弹跳垫：下落到垫面顶部即反弹（子步扫掠，防止高速穿透）
    this.collideBouncers(prevY);

    // 糖泡接住：糖心进入未使用的糖泡范围即被托起；易破泡泡（2-6 / 2-19）碰到即破
    const bubbleCatchR2 = BUBBLE_CATCH_RADIUS * BUBBLE_CATCH_RADIUS;
    if (!this.candyInBubble) {
      for (const bubble of this.bubbles) {
        if (bubble.used) continue;
        const bdx = c.x - bubble.x;
        const bdy = c.y - bubble.y;
        if (bdx * bdx + bdy * bdy > bubbleCatchR2) continue;
        if (bubble.fragile) {
          bubble.used = true;
          c.vx *= 0.88;
          c.vy *= 0.88;
          this.spawnBubbleBurst(bubble.x, bubble.y, true);
          this.sfx.play('bubble', 0);
          continue;
        }
        bubble.used = true;
        this.candyInBubble = true;
        // 复刻：糖泡接住高速下落的糖果时吸收下坠速度（默认保留 300；1-21 等按冲量深潜）
        const keepVy = this.level.bubbleMomentum ?? 300;
        if (c.vy > keepVy) c.vy = keepVy;
        this.spawnBubbleBurst(bubble.x, bubble.y, false);
        this.sfx.play('bubble', 0);
        break;
      }
    } else {
      // 糖果已在糖泡里：上浮途中撞到其它糖泡时把对方撞破，不重复接住
      for (const bubble of this.bubbles) {
        if (bubble.used) continue;
        const bdx = c.x - bubble.x;
        const bdy = c.y - bubble.y;
        if (bdx * bdx + bdy * bdy > bubbleCatchR2) continue;
        bubble.used = true;
        this.spawnBubbleBurst(bubble.x, bubble.y, true);
        this.sfx.play('bubble', 0);
        break;
      }
    }

    this.collidePegs(prevX, prevY);
    this.checkStarsAndOutcome();
  }

  /** 复刻：未触发的自动绳在糖果边缘碰到虚线感应圈时生成新绳（只触发一次） */
  private triggerAutoRopes(): void {
    const c = this.candy;
    // 原版边缘碰到虚线感应圈即触发（1-10 验证）：中心距 ≤ ar.r + 糖心半径；糖泡中按泡半径触发（2-17）
    const AUTO_ROPE_EDGE_PAD = this.level.autoTriggerPad ?? CANDY_RADIUS;
    for (const ar of this.autoRopes) {
      if (ar.triggered) continue;
      const dx = c.x - ar.x;
      const dy = c.y - ar.y;
      const triggerR = ar.r + AUTO_ROPE_EDGE_PAD;
      if (dx * dx + dy * dy > triggerR * triggerR) continue;
      ar.triggered = true;
      const autoDist = Math.hypot(dx, dy);
      const l0 = Math.max(1, autoDist);
      const stretch = this.level.ropeStretch ?? 1;
      this.ropePhysics.push({
        elastic: this.level.ropeElastic ?? false,
        stiff: this.level.ropeStiffness ?? 1,
        damping: this.level.ropeDamping ?? 1,
        stretch,
      });
      this.ropes.push({
        ax: ar.x,
        ay: ar.y,
        l0,
        maxLen: l0 * MAX_STRETCH * stretch,
        colorIndex: this.ropes.length,
        tautRedness: ropeTautRedness(autoDist, l0),
        cut: false,
        cutX: 0,
        cutY: 0,
        cutCandyX: c.x,
        cutCandyY: c.y,
        spider: false,
        spiderActive: false,
        spiderTravel: 0,
        spiderX: ar.x,
        spiderY: ar.y,
      });
      ar.ropeIndex = this.ropes.length - 1;
      if (ar.kind === 'spider') {
        ar.spiderActive = true;
        ar.spiderTravel = 0;
        ar.spiderX = ar.x;
        ar.spiderY = ar.y;
      }
      this.sfx.play('peg');
      // 自动绳重新拴住糖果后，即使玩家仍按着同根手指划断新绳，也不在同一手势里立刻牵引偏移；需重新按下
      this.superPowerPointerId = null;
    }
  }

  /** 复刻：蜘蛛沿自动绳采样爬行；距糖果 ≤ 28 返回 true 并已判失败 */
  private updateSpiders(h: number): boolean {
    const c = this.candy;
    const spiderSpeed = this.level.spiderSpeed ?? AUTO_SPIDER_SPEED;
    // 复刻 2-12 / 2-15：附在初始绳上的蜘蛛从锚点沿绳爬向糖果，剪断该绳后消失
    for (const rope of this.ropes) {
      if (!rope.spider || !rope.spiderActive || rope.cut) continue;
      rope.spiderTravel += spiderSpeed * h;
      sampleRope(rope.ax, rope.ay, c.x, c.y, rope.l0, this.scratchX, this.scratchY);
      let remaining = rope.spiderTravel;
      let px = rope.ax;
      let py = rope.ay;
      for (let i = 0; i < 8; i++) {
        const x0 = this.scratchX[i];
        const y0 = this.scratchY[i];
        const x1 = this.scratchX[i + 1];
        const y1 = this.scratchY[i + 1];
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        if (remaining <= segLen || i === 7) {
          const t = segLen > 1e-6 ? Math.min(1, remaining / segLen) : 0;
          px = x0 + (x1 - x0) * t;
          py = y0 + (y1 - y0) * t;
          break;
        }
        remaining -= segLen;
      }
      rope.spiderX = px;
      rope.spiderY = py - 24 * Math.max(0, 1 - rope.spiderTravel / 28);
      const rdx = c.x - px;
      const rdy = c.y - py;
      if (rdx * rdx + rdy * rdy <= AUTO_SPIDER_CATCH * AUTO_SPIDER_CATCH) {
        this.fail('spike');
        return true;
      }
    }
    for (const ar of this.autoRopes) {
      if (ar.kind !== 'spider' || !ar.triggered || !ar.spiderActive) continue;
      ar.spiderTravel += spiderSpeed * h;
      const rope = ar.ropeIndex >= 0 ? this.ropes[ar.ropeIndex] : undefined;
      sampleRope(ar.x, ar.y, c.x, c.y, rope ? rope.l0 : 0, this.scratchX, this.scratchY);
      let remaining = ar.spiderTravel;
      let px = ar.x;
      let py = ar.y;
      for (let i = 0; i < 8; i++) {
        const x0 = this.scratchX[i];
        const y0 = this.scratchY[i];
        const x1 = this.scratchX[i + 1];
        const y1 = this.scratchY[i + 1];
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        if (remaining <= segLen || i === 7) {
          const t = segLen > 1e-6 ? Math.min(1, remaining / segLen) : 0;
          px = x0 + (x1 - x0) * t;
          py = y0 + (y1 - y0) * t;
          break;
        }
        remaining -= segLen;
      }
      ar.spiderX = px;
      ar.spiderY = py;
      const ddx = c.x - px;
      const ddy = c.y - py;
      if (ddx * ddx + ddy * ddy <= AUTO_SPIDER_CATCH * AUTO_SPIDER_CATCH) {
        this.fail('spike');
        return true;
      }
    }
    return false;
  }

  /**
   * 演示模式下的世界时钟：与提示动作使用同一条时间轴（扣除 timeBias），
   * 让旋转尖刺 / 往返糖钉 / 电火花在不同 __demoStepDelay 下与提示动作保持同一相位；
   * 普通游玩与默认 0.05s 时 timeBias 恒为 0，等价于 physicsTime。
   */
  private getWorldTime(): number {
    return this.demo.active ? this.physicsTime - this.demo.timeBias : this.physicsTime;
  }

  /** 驱动带 move 的糖钉 / 尖刺做正弦往返（物理时间 t 秒） */
  private updateMovingHazards(): void {
    const t = this.getWorldTime();
    for (const peg of this.pegs) {
      const move = peg.move;
      if (!move) {
        peg.x = peg.bx;
        peg.y = peg.by;
        continue;
      }
      const off = Math.sin(TAU * (t / move.period + (move.phase ?? 0)));
      peg.x = peg.bx + move.dx * off;
      peg.y = peg.by + move.dy * off;
    }
    for (const sp of this.spikes) {
      const spin = sp.spin;
      if (spin) {
        const ang = spin.phase + spin.omega * t;
        const ca = Math.cos(ang) * spin.r;
        const sa = Math.sin(ang) * spin.r;
        sp.x1 = spin.cx + ca;
        sp.y1 = spin.cy + sa;
        sp.x2 = spin.cx - ca;
        sp.y2 = spin.cy - sa;
        continue;
      }
      const move = sp.move;
      if (!move) {
        sp.x1 = sp.bx1;
        sp.y1 = sp.by1;
        sp.x2 = sp.bx2;
        sp.y2 = sp.by2;
        continue;
      }
      const off = Math.sin(TAU * (t / move.period + (move.phase ?? 0)));
      sp.x1 = sp.bx1 + move.dx * off;
      sp.y1 = sp.by1 + move.dy * off;
      sp.x2 = sp.bx2 + move.dx * off;
      sp.y2 = sp.by2 + move.dy * off;
    }
  }

  /** 子步扫掠（CCD）糖钉碰撞：碰撞距离 = 糖钉 26 + 糖果 27 = 53 px */
  private collidePegs(prevX: number, prevY: number): void {
    const c = this.candy;
    const minDist = PEG_RADIUS + CANDY_RADIUS;
    const minDistSq = minDist * minDist;
    for (const peg of this.pegs) {
      const dx0 = prevX - peg.x;
      const dy0 = prevY - peg.y;
      const dx1 = c.x - peg.x;
      const dy1 = c.y - peg.y;
      const startD2 = dx0 * dx0 + dy0 * dy0;
      const endD2 = dx1 * dx1 + dy1 * dy1;

      if (peg.cooldown > 0) {
        // 冷却期内不再弹跳/发声，但仍把糖果推出表面，避免嵌进糖钉
        if (endD2 < minDistSq && endD2 > 1e-12) {
          const d = Math.sqrt(endD2);
          const nx = dx1 / d;
          const ny = dy1 / d;
          c.x = peg.x + nx * minDist;
          c.y = peg.y + ny * minDist;
          const vn = c.vx * nx + c.vy * ny;
          if (vn < 0) {
            c.vx -= nx * vn;
            c.vy -= ny * vn;
          }
        }
        continue;
      }

      if (startD2 >= minDistSq && endD2 >= minDistSq) {
        // 整段都在糖钉外：检查子步位移线段是否穿过碰撞圆
        const mx = c.x - prevX;
        const my = c.y - prevY;
        const a = mx * mx + my * my;
        if (a < 1e-12) continue;
        const fx = prevX - peg.x;
        const fy = prevY - peg.y;
        const b = 2 * (fx * mx + fy * my);
        const cc = startD2 - minDistSq;
        const disc = b * b - 4 * a * cc;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t > 1) continue;
        const px = prevX + mx * t;
        const py = prevY + my * t;
        const nx = (px - peg.x) / minDist;
        const ny = (py - peg.y) / minDist;
        this.resolvePegHit(peg, nx, ny);
        continue;
      }

      // 起点或终点已在碰撞圆内：用当前位置/起点法向推出
      let nx: number;
      let ny: number;
      if (startD2 < minDistSq && startD2 > 1e-12) {
        const d = Math.sqrt(startD2);
        nx = dx0 / d;
        ny = dy0 / d;
      } else if (endD2 > 1e-12) {
        const d = Math.sqrt(endD2);
        nx = dx1 / d;
        ny = dy1 / d;
      } else {
        nx = 0;
        ny = -1;
      }
      this.resolvePegHit(peg, nx, ny);
    }
  }

  private resolvePegHit(peg: PegRuntime, nx: number, ny: number): void {
    const c = this.candy;
    const minDist = PEG_RADIUS + CANDY_RADIUS;
    c.x = peg.x + nx * minDist;
    c.y = peg.y + ny * minDist;
    const vn = c.vx * nx + c.vy * ny;
    if (vn >= 0) return;
    const bounce = Math.max(-vn * PEG_RESTITUTION, PEG_MIN_BOUNCE);
    c.vx += nx * (bounce - vn);
    c.vy += ny * (bounce - vn);
    peg.cooldown = PEG_COOLDOWN;
    peg.pulse = 1;
    this.spawnPegBurst(peg.x + nx * PEG_RADIUS, peg.y + ny * PEG_RADIUS);
    this.sfx.play('peg');
  }

  /** 弹跳垫：只有下落（vy > 0）且子步前底边在垫面上方时触发一次反弹 */
  private collideBouncers(prevY: number): void {
    const c = this.candy;
    const prevBottom = prevY + CANDY_RADIUS;
    for (let i = 0; i < this.bouncers.length; i++) {
      const b = this.bouncers[i];
      if (this.bouncerCooldowns[i] > 0) continue;
      if (c.vy <= 0) continue;
      if (prevBottom > b.y + 6) continue;
      if (c.y + CANDY_RADIUS < b.y) continue;
      if (Math.abs(c.x - b.x) > b.w / 2 + 12) continue;
      c.y = b.y - CANDY_RADIUS;
      c.vy = -BOUNCER_BOUNCE_VY;
      c.vx *= 0.92;
      this.bouncerCooldowns[i] = BOUNCER_COOLDOWN;
      b.squash = 1;
      this.spawnBouncerBurst(c.x, b.y);
      this.sfx.play('bounce');
    }
  }

  private checkStarsAndOutcome(): void {
    const c = this.candy;

    // 星门传送：每子步最多传送一次，保留速度、不改变糖泡状态
    for (let i = 0; i < this.portals.length; i++) {
      const portal = this.portals[i];
      if (portal.cooldown > 0) continue;
      const pdx = c.x - portal.x;
      const pdy = c.y - portal.y;
      if (pdx * pdx + pdy * pdy > PORTAL_TRIGGER_RADIUS * PORTAL_TRIGGER_RADIUS) continue;
      let partner: PortalRuntime | null = null;
      for (const other of this.portals) {
        if (other.pair === portal.pair && other !== portal) {
          partner = other;
          break;
        }
      }
      if (!partner) continue;
      const oldX = c.x;
      const oldY = c.y;
      c.x = partner.x;
      c.y = partner.y;
      for (const other of this.portals) {
        if (other.pair === portal.pair) {
          other.cooldown = PORTAL_COOLDOWN;
          other.pulse = 1;
        }
      }
      this.spawnPortalBurst(oldX, oldY, portal.colorIndex);
      this.spawnPortalBurst(partner.x, partner.y, portal.colorIndex);
      this.sfx.play('portal');
      break;
    }

    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      if (star.collected) continue;
      const dx = c.x - star.x;
      const dy = c.y - star.y;
      // 拾取半径与视觉接触一致：正常糖果 27+24≈46，糖泡 46+24≈70，不按关卡放大
      const pickR = this.candyInBubble ? STAR_PICK_RADIUS_BUBBLE : STAR_PICK_RADIUS;
      if (dx * dx + dy * dy <= pickR * pickR) {
        star.collected = true;
        this.sceneCollected += 1;
        const key = `${this.level.id}:${i}`;
        let gained = false;
        if (!this.scoredStars.has(key)) {
          this.scoredStars.add(key);
          this.score += 100;
          this.ctx.setScore(this.score);
          gained = true;
        }
        this.spawnStarBurst(star.x, star.y);
        if (gained) this.spawnFloatText('+100', star.x, star.y - 16);
        this.sfx.play('star', Math.min(2, this.sceneCollected - 1));
        this.updateHud();
      }
    }

    // 每个物理子步先判嘴部胜利，再判身体 / 尖刺 / 地面 / 出界
    const mx = this.level.mouth.x;
    const my = this.level.mouth.y;
    const mdx = c.x - mx;
    const mdy = c.y - my;
    if (mdx * mdx + mdy * mdy <= MOUTH_RADIUS * MOUTH_RADIUS) {
      this.win();
      return;
    }

    const bdx = c.x - mx;
    // 复刻：团仔位于画面上半部（嘴心 y<640）时为倒挂/俯视布局，身体在嘴部上方；
    // 否则沿用原判定的身体在嘴部下方（+56）。避免顶部团仔身体圆挡住下方气泡上浮入嘴。
    const bodyOffsetY = my < 640 ? -BODY_OFFSET_Y : BODY_OFFSET_Y;
    const bdy = c.y - (my + bodyOffsetY);
    const faceRadius = BODY_RADIUS + CANDY_RADIUS;
    // 嘴部开口区域属于口腔而非身体：从下方/斜下方进嘴的糖果不应被身体圆挡住（1-4 原版同轨迹正常进嘴）
    const nearMouth = mdx * mdx + mdy * mdy <= (MOUTH_RADIUS + CANDY_RADIUS) ** 2;
    // 仅豁免贴近嘴部且明确正对嘴飞入的糖果，避免远处任意朝嘴运动都免于身体判定
    const mdist = Math.hypot(mdx, mdy);
    const speed = Math.hypot(c.vx, c.vy);
    const mouthApproach =
      mdist <= 140 &&
      speed > 1e-6 &&
      (-mdx) * c.vx + (-mdy) * c.vy > 0.7 * mdist * speed;
    if (bdx * bdx + bdy * bdy <= faceRadius * faceRadius && !(nearMouth || mouthApproach)) {
      this.fail('face');
      return;
    }

    for (const sp of this.spikes) {
      if (
        pointSegDistSq(c.x, c.y, sp.x1, sp.y1, sp.x2, sp.y2) <=
        SPIKE_FAIL_DIST * SPIKE_FAIL_DIST
      ) {
        this.fail('spike');
        return;
      }
    }

    const worldBottom = this.level.worldHeight ? this.level.worldHeight : GROUND_Y;
    if (c.y + CANDY_RADIUS >= worldBottom) {
      this.fail('ground');
      return;
    }
    const worldWidth = this.level.worldWidth ?? STAGE_WIDTH;
    if (c.x < OUT_LEFT || c.x > worldWidth + 40 || c.y > (this.level.worldHeight ?? STAGE_HEIGHT) || c.y < OUT_TOP) {
      this.fail('out');
    }
  }

  // ---------- 特效 / 视图 ----------

  private updateEffects(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const gravity = p.kind === 2 ? 760 : p.kind === 1 ? 420 : 260;
      p.vy += gravity * dt;
      p.vx *= 1 - 0.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }

    for (const f of this.floats) {
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        continue;
      }
      f.y -= 38 * dt;
    }

    for (let i = this.remnants.length - 1; i >= 0; i--) {
      const r = this.remnants[i];
      r.age += dt;
      if (r.age >= r.maxAge) this.remnants.splice(i, 1);
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const point = this.trail[i];
      point.age += dt;
      if (point.age >= TRAIL_LIFE) this.trail.splice(i, 1);
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt / SHAKE_TIME);
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt / FLASH_TIME);
      if (this.flash === 0) this.flashKind = 'none';
    }
    if (this.mouthEat > 0) this.mouthEat = Math.max(0, this.mouthEat - dt / 0.65);

    for (const peg of this.pegs) {
      if (peg.pulse > 0) peg.pulse = Math.max(0, peg.pulse - dt / 0.25);
    }
    for (const portal of this.portals) {
      if (portal.pulse > 0) portal.pulse = Math.max(0, portal.pulse - dt / 0.35);
    }
    for (const b of this.bouncers) {
      if (b.squash > 0) b.squash = Math.max(0, b.squash - dt / BOUNCER_SQUASH_TIME);
    }

    const targetRot = clamp(this.candy.vx / 1400, -1, 1) * 0.35;
    this.candy.rot += (targetRot - this.candy.rot) * Math.min(1, dt * 10);
  }

  private spawnParticle(
    kind: 0 | 1 | 2,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: number,
  ): void {
    let index = this.particleCursor % this.particles.length;
    for (let i = 0; i < this.particles.length; i++) {
      const candidate = (this.particleCursor + i) % this.particles.length;
      if (!this.particles[candidate].active) {
        index = candidate;
        break;
      }
    }
    const p = this.particles[index];
    this.particleCursor = (index + 1) % this.particles.length;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.rot = Math.random() * Math.PI * 2;
    p.vr = (Math.random() - 0.5) * 12;
    p.color = color;
  }

  private spawnFloatText(text: string, x: number, y: number): void {
    let target = this.floats[0];
    for (const f of this.floats) {
      if (!f.active) {
        target = f;
        break;
      }
      if (f.age / f.life > target.age / target.life) target = f;
    }
    target.active = true;
    target.text = text;
    target.x = x;
    target.y = y;
    target.age = 0;
    target.life = 0.85;
  }

  private spawnFiberBurst(x: number, y: number, colorIndex: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 220;
      const color = i % 4 === 0 ? 2 : i % 4 === 1 ? 1 : i % 4 === 2 ? 3 : colorIndex % 2 === 0 ? 3 : 1;
      this.spawnParticle(
        1,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 40,
        0.32 + Math.random() * 0.25,
        2 + Math.random() * 2,
        color,
      );
    }
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 180;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.3 + Math.random() * 0.25,
        2 + Math.random() * 1.8,
        0,
      );
    }
  }

  private spawnStarBurst(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 200;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 40,
        0.36 + Math.random() * 0.3,
        2 + Math.random() * 2.2,
        i % 5 === 0 ? 2 : 0,
      );
    }
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 120;
      this.spawnParticle(
        2,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 50,
        0.45 + Math.random() * 0.3,
        3 + Math.random() * 2,
        i % 2 === 0 ? 0 : 3,
      );
    }
  }

  private spawnWinBurst(x: number, y: number): void {
    for (let i = 0; i < 28; i++) {
      const angle = -Math.PI * (0.1 + Math.random() * 0.8);
      const speed = 150 + Math.random() * 260;
      this.spawnParticle(
        2,
        x,
        y - 10,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 60,
        0.6 + Math.random() * 0.45,
        3 + Math.random() * 2.5,
        CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      );
    }
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 220;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 50,
        0.4 + Math.random() * 0.35,
        2.2 + Math.random() * 2,
        i % 3 === 0 ? 2 : 0,
      );
    }
  }

  private spawnFailBurst(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 200;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.34 + Math.random() * 0.28,
        2 + Math.random() * 2,
        i % 3 === 0 ? 5 : 4,
      );
    }
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 160;
      this.spawnParticle(
        1,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0.3 + Math.random() * 0.25,
        2 + Math.random() * 1.6,
        3,
      );
    }
  }

  private spawnBubbleBurst(x: number, y: number, pop: boolean): void {
    const count = pop ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const angle = pop ? (i / count) * TAU + Math.random() * 0.3 : Math.random() * TAU;
      const speed = pop ? 110 + Math.random() * 130 : 50 + Math.random() * 90;
      const color = i % 2 === 0 ? 6 : 2;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed + (pop ? 0 : -60),
        pop ? 0.3 + Math.random() * 0.22 : 0.34 + Math.random() * 0.2,
        2 + Math.random() * 1.6,
        color,
      );
    }
  }

  private spawnPortalBurst(x: number, y: number, colorIndex: number): void {
    const colors = [6, 7, 8, 3] as const;
    const color = colors[colorIndex % colors.length];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * TAU + Math.random() * 0.3;
      const speed = 90 + Math.random() * 140;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0.28 + Math.random() * 0.22,
        2 + Math.random() * 1.6,
        i % 4 === 0 ? 2 : color,
      );
    }
  }

  private spawnPegBurst(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 140;
      this.spawnParticle(
        0,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 20,
        0.28 + Math.random() * 0.22,
        1.8 + Math.random() * 1.5,
        i % 2 === 0 ? 1 : 2,
      );
    }
  }

  private spawnBouncerBurst(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 90 + Math.random() * 160;
      this.spawnParticle(
        i % 3 === 0 ? 2 : 0,
        x + (Math.random() - 0.5) * 28,
        y - 4,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.3 + Math.random() * 0.22,
        2 + Math.random() * 2,
        i % 2 === 0 ? 6 : 0,
      );
    }
  }

  /** 按 hintGuide 顺序找第一个未完成步骤（切绳全部已切 / 糖泡已点破指定次数） */
  private computeHintStep(): { step: HintGuideStep | null; index: number; total: number } {
    const guide = this.level.hintGuide;
    if (!guide || guide.length === 0) return { step: null, index: 0, total: 0 };
    const now = this.demo.active ? this.physicsTime - this.demo.timeBias : this.physicsTime;
    for (let i = 0; i < guide.length; i++) {
      const step = guide[i];
      // 已完成的步骤直接跳过，不能被它自己的 minTime / holdY 等待条件卡住
      // （例如 2-20 的 pop 步骤完成后，糖果又被第二个糖泡托起时仍会满足 holdY 等待）
      if (this.isHintStepDone(step)) continue;
      if (step.minTime != null && step.minTime > 0 && now < step.minTime) {
        // 等待时机：此步尚无手势，避免过早切绳/点破（移动自动绳、三段泡泡链）
        return { step: null, index: i, total: guide.length };
      }
      if (step.holdY != null && this.candyInBubble && this.candy.y > step.holdY) {
        // 等待糖泡托着糖果升到指定高度再显示手势（1-21/1-22/1-23）
        return { step: null, index: i, total: guide.length };
      }
      return { step, index: i, total: guide.length };
    }
    return { step: null, index: guide.length, total: guide.length };
  }

  private isHintStepDone(step: HintGuideStep): boolean {
    if (step.kind === 'cut') {
      return step.ropes.every((ropeIndex) => this.ropes[ropeIndex]?.cut === true);
    }
    if (step.kind === 'cushion') {
      return (this.cushions[step.c]?.taps ?? 0) >= (step.taps ?? 1);
    }
    return this.popCount >= (step.popIndex ?? 1);
  }

  /** 结束本次提示并清空锁定；按钮保持可重复点击 */
  private clearHint(): void {
    this.hintLeft = 0;
    this.hintElapsed = 0;
    this.hintLocked = null;
    this.hintTip.classList.remove('is-demo');
    this.syncHintTip(false, null, 0, 0);
  }

  private syncHintTip(active: boolean, step: HintGuideStep | null, index: number, total: number): void {
    this.hintTip.hidden = !active;
    let text: string;
    if (!active) {
      text = '';
    } else if (total === 0) {
      text = `提示 · ${this.level.hint}`;
    } else if (!step) {
      const waitTip = this.level.hintGuide?.[index]?.tip;
      text = waitTip ? `提示 · ${waitTip}` : '提示 · 让糖果飞进团仔嘴里';
    } else if (step.tip) {
      text = `提示 · ${step.tip}`;
    } else if (step.kind === 'cut') {
      text = '提示 · 跟着手势划断高亮的绳子';
    } else if (step.kind === 'cushion') {
      text = '提示 · 跟着手势点按高亮的气垫';
    } else {
      text = '提示 · 跟着手势点破高亮的糖泡';
    }
    if (text !== this.lastHintTipText) {
      this.lastHintTipText = text;
      this.hintTip.textContent = text;
    }
    const stepKey = active && step ? String(index) : '';
    if (stepKey !== this.lastHintStepText) {
      this.lastHintStepText = stepKey;
      this.hintTip.dataset.hintStep = stepKey;
    }
    const clickKey = active ? String(this.hintClickSeq) : '';
    if (clickKey !== this.lastHintClickText) {
      this.lastHintClickText = clickKey;
      this.hintTip.dataset.hintClick = clickKey;
    }
    const phaseKey = active ? String(Math.floor(this.hintElapsed * 2)) : '';
    if (phaseKey !== this.lastHintPhaseText) {
      this.lastHintPhaseText = phaseKey;
      this.hintTip.dataset.hintPhase = phaseKey;
    }
    const leftKey = active ? this.hintLeft.toFixed(1) : '0.0';
    if (leftKey !== this.lastHintLeftText) {
      this.lastHintLeftText = leftKey;
      this.hintTip.dataset.hintLeft = leftKey;
    }
  }

  private syncView(): void {
    const v = this.view;
    v.level = this.level;
    v.cameraY = this.cameraY;
    v.cameraX = this.cameraX;
    v.candyX = this.candy.x;
    v.candyY = this.candy.y;
    v.candyRot = this.candy.rot;
    v.candyVx = this.candy.vx;
    v.candyVisible = this.phase !== 'winOverlay' && this.phase !== 'ended';
    v.ropes = this.ropes;
    v.stars = this.stars;
    v.remnants = this.remnants;
    v.particles = this.particles;
    v.floats = this.floats;
    v.trail = this.trail;
    v.pegs = this.pegs;
    v.spikes = this.spikes;
    v.bubbles = this.bubbles;
    v.portals = this.portals;
    v.bouncers = this.bouncers;
    v.autoRopes = this.autoRopes;
    v.cushions = this.cushions;
    v.rails = this.rails;
    for (const sp of this.sparks) sp.active = isSparkActive(sp, this.getWorldTime());
    v.sparks = this.sparks;
    const superpowerActive =
      this.phase === 'playing' &&
      this.level.special === 'superpower' &&
      this.activePointerId !== null &&
      this.superPowerPointerId === this.activePointerId &&
      !this.handGrabbing &&
      !this.hasAttachedRope();
    v.superpowerActive = superpowerActive;
    v.superpowerX = clamp(this.lastPointerX, 0, this.level.worldWidth ?? STAGE_WIDTH);
    v.superpowerY = clamp(this.lastPointerY, 0, this.level.worldHeight ?? STAGE_HEIGHT);
    v.freezeLeft = this.freezeLeft;
    v.handArmed = this.handArmed;
    v.handGrabbing = this.handGrabbing;
    // 等待类步骤（minTime/holdY 未满足时锁定为 step:null）：条件达成后自动补上该步手势，
    // 避免玩家提前点提示后一直只看到等待文案、错过最佳切绳时机
    if (this.hintLocked && !this.hintLocked.step) {
      const next = this.computeHintStep();
      if (next.step || next.index !== this.hintLocked.index) this.hintLocked = next;
    }
    // 锁定的单步被玩家完成时立即结束本次提示，绝不推进到下一步
    if (this.hintLocked?.step && this.isHintStepDone(this.hintLocked.step)) {
      this.clearHint();
    }
    v.demoActive = this.demo.active;
    const hintActive = this.phase === 'playing' && !this.menuOpen && !this.paused && this.hintLeft > 0;
    if (this.demo.active) {
      // 演示复用提示手绘制与提示条，但不消耗 hintLeft / 不锁定 hintLocked
      v.hintLeft = 1;
      v.hintElapsed = this.demo.stepElapsed;
      v.hintStep = this.demo.step;
      v.hintStepIndex = this.demo.stepIndex;
      v.hintStepTotal = this.demo.stepTotal;
      this.syncDemoTip();
    } else if (hintActive && this.hintLocked) {
      const locked = this.hintLocked;
      v.hintLeft = this.hintLeft;
      v.hintElapsed = this.hintElapsed;
      v.hintStep = locked.step;
      v.hintStepIndex = locked.index;
      v.hintStepTotal = locked.total;
      this.syncHintTip(true, locked.step, locked.index, locked.total);
    } else {
      v.hintLeft = 0;
      v.hintElapsed = 0;
      v.hintStep = null;
      v.hintStepIndex = 0;
      v.hintStepTotal = 0;
      this.syncHintTip(false, null, 0, 0);
    }
    v.candyInBubble = this.candyInBubble;
    v.banner = this.banner;
    v.phase = this.phase;
    v.levelStatus = this.levelStatus;
    v.levelStars = this.levelStars;
    v.attempts = this.attempts;
    v.time = this.time;
    v.shake = this.shake;
    v.flash = this.flash;
    v.flashKind = this.flashKind;
    v.mouthEat = this.mouthEat;
    v.pointerActive = this.activePointerId !== null;
  }

  private updateHud(force = false): void {
    const levelText = `第 ${this.level.chapter} 章 ${this.level.code}`;
    if (force || levelText !== this.lastLevelText) {
      this.lastLevelText = levelText;
      this.levelStat.set(levelText);
    }
    const attemptText = `×${this.attempts}`;
    if (force || attemptText !== this.lastAttemptText) {
      this.lastAttemptText = attemptText;
      this.attemptStat.set(attemptText);
    }
    const starText = `${Math.min(3, this.sceneCollected)} / 3`;
    if (force || starText !== this.lastStarText) {
      this.lastStarText = starText;
      this.starStat.set(starText);
    }
    const scoreText = String(this.score);
    if (force || scoreText !== this.lastScoreText) {
      this.lastScoreText = scoreText;
      this.scoreStat.set(scoreText);
    }
  }

  private resize(): void {
    const { width, height } = this.ctx.size;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.resize(Math.max(1, width), Math.max(1, height), dpr);
    this.syncView();
    this.renderer.draw(this.view);
  }
}
