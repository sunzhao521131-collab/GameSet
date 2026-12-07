/**
 * 滑道中心线：纯数学，不依赖 three.js，方便用脚本离线模拟飞行和落点。
 *
 * 赛道由一串「路元」拼成：每段有长度和这一段总共转过的角度（正数左转）。
 * 直道的转角是 0，一整圈螺旋环是 360。把每个路元的曲率涂在细网格上再做高斯平滑，
 * 得到的方向角是连续的，所以弯道入口不会突然折一下。
 */

/** 中心线上某一处的采样 */
export interface PathSample {
  x: number;
  y: number;
  z: number;
  /** 单位切线 */
  tx: number;
  ty: number;
  tz: number;
  /** 倾角（弧度）。正数表示左侧更低，也就是左转弯的外侧超高 */
  bank: number;
  /** 滑道宽度倍率，1 是标准宽度；落回区会更宽 */
  width: number;
}

/** 一段路元：长度（米）和总转角（度，正数左转） */
export interface PathElement {
  length: number;
  turn: number;
}

/** 一处断道飞跃：launch 是起跳点的里程，gap 是断开的长度，t 是跳台末端的朝向 */
export interface Kicker {
  launch: number;
  gap: number;
  tx: number;
  ty: number;
  tz: number;
}

/** 一处加宽的落回区。pools 里前 loops.length 个按顺序对应每个螺旋环的出口直道 */
export interface LandingPool {
  from: number;
  to: number;
  peak: number;
}

export interface PathOptions {
  elements: readonly PathElement[];
  /** 断道飞跃：这些路元的前 ramp 米是跳台，之后断开 gap 米 */
  kickers: readonly { element: number; ramp: number; gap: number }[];
  /** 螺旋环所在的路元序号，出环后的直道加宽成落回区 */
  loops: readonly { element: number; exitElement: number }[];
  /** 基础坡度（每米下降多少） */
  grade: number;
  /** 终点高度 */
  endHeight: number;
  /** 起点朝向（弧度），默认朝 -Z */
  startHeading?: number;
}

export const PATH_STEP = 0.5;

const CURVATURE_GRID = 0.25;
/** 曲率平滑的标准差（米） */
const CURVATURE_SIGMA = 5;
/** 设计速度和重力，只用来算倾角 */
const BANK_SPEED = 26;
const BANK_GRAVITY = 10;
/** 倾角只取物理值的一半多，整条道翻得没那么厉害 */
const BANK_SCALE = 0.58;
const BANK_LIMIT = (42 * Math.PI) / 180;
/** 跳台长度 */
export const RAMP_LENGTH = 10;
/** 跳台末端的坡度：+0.2 约等于 11° */
const RAMP_SLOPE = 0.2;
/** 断道长度：正常速度起跳正好落在对面的落回区里（由离线模拟校准） */
export const DEFAULT_GAP = 31;
/** 螺旋环入口前的抄近道区（环前这么多米到环起点）：从外侧沿口冲出去，会落到环后面的出口直道上 */
export const SHORTCUT_LEAD = 30;
/** 螺旋环入口前的起跳区（环前 24 米到 8 米）：在这里起跳会直接飞过整个环 */
export const JUMP_ZONE_FROM = 24;
export const JUMP_ZONE_TO = 8;

export class TrackPath {
  readonly length: number;
  readonly count: number;
  readonly kickers: readonly Kicker[];
  readonly pools: readonly LandingPool[];
  /** 每个螺旋环起点的里程 */
  readonly loopStarts: readonly number[];
  /** 每个螺旋环的转向（度，正数左转） */
  readonly loopTurns: readonly number[];
  readonly endHeight: number;

  /** 位置 [x, y, z] × count，给落点搜索按步长扫 */
  readonly positions: Float64Array;
  /** 单位切线 [x, y, z] × count */
  readonly tangents: Float64Array;
  readonly banks: Float64Array;
  readonly widths: Float64Array;

  constructor(options: PathOptions) {
    const { elements } = options;
    const total = elements.reduce((sum, item) => sum + item.length, 0);
    const count = Math.floor(total / PATH_STEP) + 1;
    this.count = count;
    this.length = (count - 1) * PATH_STEP;
    this.endHeight = options.endHeight;

    // 每个路元的起始里程
    const starts: number[] = [];
    let cursor = 0;
    for (const item of elements) {
      starts.push(cursor);
      cursor += item.length;
    }

    this.kickers = options.kickers.map((item) => ({
      launch: starts[item.element] + item.ramp,
      gap: item.gap,
      tx: 0,
      ty: 0,
      tz: 0,
    }));
    const pools: LandingPool[] = options.loops.map((item) => ({
      from: starts[item.element + 1] - 4,
      to: starts[item.element + 1] + 62,
      peak: 1.5,
    }));
    for (const kicker of this.kickers) {
      pools.push({ from: kicker.launch + kicker.gap - 2, to: kicker.launch + kicker.gap + 62, peak: 1.5 });
    }
    this.pools = pools;
    this.loopStarts = options.loops.map((item) => starts[item.element]);
    this.loopTurns = options.loops.map((item) => elements[item.element].turn);

    // 1. 曲率：涂在细网格上，再做高斯平滑
    const gridCount = Math.ceil(total / CURVATURE_GRID) + 2;
    const raw = new Float64Array(gridCount);
    for (let i = 0; i < elements.length; i++) {
      const kappa = ((elements[i].turn * Math.PI) / 180) / elements[i].length;
      const from = Math.floor(starts[i] / CURVATURE_GRID);
      const to = Math.floor((starts[i] + elements[i].length) / CURVATURE_GRID);
      for (let j = from; j < to && j < gridCount; j++) raw[j] = kappa;
    }
    const smooth = new Float64Array(gridCount);
    const radius = Math.ceil((CURVATURE_SIGMA * 2.5) / CURVATURE_GRID);
    const kernel: number[] = [];
    let kernelSum = 0;
    for (let j = -radius; j <= radius; j++) {
      const weight = Math.exp(-(j * j * CURVATURE_GRID * CURVATURE_GRID) / (2 * CURVATURE_SIGMA * CURVATURE_SIGMA));
      kernel.push(weight);
      kernelSum += weight;
    }
    for (let i = 0; i < gridCount; i++) {
      let sum = 0;
      for (let j = -radius; j <= radius; j++) {
        const index = i + j;
        if (index < 0 || index >= gridCount) continue;
        sum += raw[index] * kernel[j + radius];
      }
      smooth[i] = sum / kernelSum;
    }
    const kappaAt = (distance: number): number => {
      const position = distance / CURVATURE_GRID;
      const index = Math.min(gridCount - 2, Math.max(0, Math.floor(position)));
      const frac = Math.min(1, Math.max(0, position - index));
      return smooth[index] + (smooth[index + 1] - smooth[index]) * frac;
    };

    // 2. 坡度：最后一段放缓，滑道贴着海岛滑进泻湖；跳台额外抬起来
    const runoutFrom = this.length - 190;
    const runoutTo = this.length - 50;
    const gradeAt = (distance: number): number => {
      if (distance <= runoutFrom) return options.grade;
      const frac = Math.min(1, Math.max(0, (distance - runoutFrom) / (runoutTo - runoutFrom)));
      const eased = frac * frac * (3 - 2 * frac);
      return options.grade + (0.012 - options.grade) * eased;
    };
    // 跳台坡度按 sin² 从 0 升到 RAMP_SLOPE：入口和末端都平顺，末端正好是最陡的起跳角
    const rampSlope = (distance: number): number => {
      let slope = 0;
      for (const kicker of this.kickers) {
        const u = (distance - (kicker.launch - RAMP_LENGTH)) / RAMP_LENGTH;
        if (u > 0 && u < 1) {
          const wave = Math.sin((u * Math.PI) / 2);
          slope += (RAMP_SLOPE + options.grade) * wave * wave;
        }
      }
      return slope;
    };

    // 3. 积分出中心线
    this.positions = new Float64Array(count * 3);
    this.tangents = new Float64Array(count * 3);
    this.banks = new Float64Array(count);
    this.widths = new Float64Array(count);
    let heading = options.startHeading ?? -Math.PI / 2;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < count; i++) {
      const distance = i * PATH_STEP;
      const kappa = kappaAt(distance);
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
      this.banks[i] = clamp(
        BANK_SCALE * Math.atan((BANK_SPEED * BANK_SPEED * kappa) / BANK_GRAVITY),
        -BANK_LIMIT,
        BANK_LIMIT,
      );
      this.widths[i] = widthAt(distance, pools);
      heading -= kappa * PATH_STEP;
      x += Math.cos(heading) * PATH_STEP;
      z += Math.sin(heading) * PATH_STEP;
      y += (rampSlope(distance) - gradeAt(distance)) * PATH_STEP;
    }

    // 先把整条道抬到「终点正好在 endHeight」
    const shift = options.endHeight - this.positions[(count - 1) * 3 + 1];
    for (let i = 0; i < count; i++) this.positions[i * 3 + 1] += shift;
    // 再用前后点求切线
    for (let i = 0; i < count; i++) {
      const previous = Math.max(0, i - 1);
      const next = Math.min(count - 1, i + 1);
      const dx = this.positions[next * 3] - this.positions[previous * 3];
      const dy = this.positions[next * 3 + 1] - this.positions[previous * 3 + 1];
      const dz = this.positions[next * 3 + 2] - this.positions[previous * 3 + 2];
      const inverse = 1 / Math.hypot(dx, dy, dz);
      this.tangents[i * 3] = dx * inverse;
      this.tangents[i * 3 + 1] = dy * inverse;
      this.tangents[i * 3 + 2] = dz * inverse;
    }
    // 起跳点的切线会被缺口那一段拉平，这里单独取跳台最后一米的朝向
    for (const kicker of this.kickers) {
      const index = Math.max(1, Math.round(kicker.launch / PATH_STEP) - 1);
      kicker.tx = this.tangents[index * 3];
      kicker.ty = this.tangents[index * 3 + 1];
      kicker.tz = this.tangents[index * 3 + 2];
    }
  }

  /** 取某一里程处的采样，结果写进 out（避免每帧分配对象） */
  at(distance: number, out: PathSample): PathSample {
    const position = Math.min(this.length, Math.max(0, distance)) / PATH_STEP;
    const index = Math.min(this.count - 2, Math.max(0, Math.floor(position)));
    const frac = Math.min(1, Math.max(0, position - index));
    const base = index * 3;
    const next = base + 3;
    out.x = this.positions[base] + (this.positions[next] - this.positions[base]) * frac;
    out.y = this.positions[base + 1] + (this.positions[next + 1] - this.positions[base + 1]) * frac;
    out.z = this.positions[base + 2] + (this.positions[next + 2] - this.positions[base + 2]) * frac;
    out.tx = this.tangents[base] + (this.tangents[next] - this.tangents[base]) * frac;
    out.ty = this.tangents[base + 1] + (this.tangents[next + 1] - this.tangents[base + 1]) * frac;
    out.tz = this.tangents[base + 2] + (this.tangents[next + 2] - this.tangents[base + 2]) * frac;
    const inverse = 1 / Math.hypot(out.tx, out.ty, out.tz);
    out.tx *= inverse;
    out.ty *= inverse;
    out.tz *= inverse;
    out.bank = this.banks[index] + (this.banks[index + 1] - this.banks[index]) * frac;
    out.width = this.widths[index] + (this.widths[index + 1] - this.widths[index]) * frac;
    return out;
  }

  /** 这一里程处有没有滑道（断道飞跃的缺口里没有） */
  isSolid(distance: number): boolean {
    for (const kicker of this.kickers) {
      if (distance > kicker.launch + 0.01 && distance < kicker.launch + kicker.gap) return false;
    }
    return true;
  }

  /** 从 from 开始第一段有滑道的里程 */
  nextSolid(from: number): number {
    let distance = from;
    while (distance < this.length && !this.isSolid(distance)) distance += PATH_STEP;
    return Math.min(distance, this.length);
  }

  /** 刚刚越过哪一个起跳点（上一帧在跳台前、这一帧在跳台后），没有就返回 null */
  kickerCrossed(before: number, after: number): Kicker | null {
    for (const kicker of this.kickers) {
      if (before < kicker.launch && after >= kicker.launch) return kicker;
    }
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function widthAt(distance: number, pools: readonly LandingPool[]): number {
  let width = 1;
  for (const pool of pools) {
    const leadIn = 16;
    const taper = 50;
    if (distance < pool.from - leadIn || distance > pool.to + taper) continue;
    let scale = pool.peak;
    if (distance < pool.from) scale = 1 + ((distance - (pool.from - leadIn)) / leadIn) * (pool.peak - 1);
    else if (distance > pool.to) scale = pool.peak - ((distance - pool.to) / taper) * (pool.peak - 1);
    width = Math.max(width, scale);
  }
  return width;
}

/** 滑道布局：起步直道 → S 弯 → 螺旋环 → … → 海岛。长度单位米，转角单位度（正数左转） */
export const SLIDE_ELEMENTS: readonly PathElement[] = [
  { length: 50, turn: 0 },
  { length: 24.4, turn: -40 },
  { length: 48.9, turn: 80 },
  { length: 24.4, turn: -40 },
  { length: 30, turn: 0 },
  { length: 151, turn: 360 },
  { length: 90, turn: 0 },
  { length: 26.2, turn: 50 },
  { length: 52.4, turn: -100 },
  { length: 26.2, turn: 50 },
  { length: 20, turn: 0 },
  { length: 151, turn: -360 },
  { length: 80, turn: 0 },
  { length: 100, turn: 0 },
  { length: 21, turn: -40 },
  { length: 41.9, turn: 80 },
  { length: 21, turn: -40 },
  { length: 20, turn: 0 },
  { length: 138, turn: 360 },
  { length: 80, turn: 0 },
  { length: 96, turn: 0 },
  { length: 50, turn: 0 },
  { length: 55, turn: -90 },
  { length: 50, turn: 0 },
];

export const SLIDE_KICKERS: readonly { element: number; ramp: number; gap: number }[] = [
  { element: 13, ramp: RAMP_LENGTH, gap: DEFAULT_GAP },
  { element: 20, ramp: RAMP_LENGTH, gap: DEFAULT_GAP },
];

export const SLIDE_LOOPS: readonly { element: number; exitElement: number }[] = [
  { element: 5, exitElement: 6 },
  { element: 11, exitElement: 12 },
  { element: 18, exitElement: 19 },
];

export function createSlidePath(): TrackPath {
  return new TrackPath({
    elements: SLIDE_ELEMENTS,
    kickers: SLIDE_KICKERS,
    loops: SLIDE_LOOPS,
    grade: 0.078,
    endHeight: 1.5,
  });
}
