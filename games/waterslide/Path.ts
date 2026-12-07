/**
 * 滑道中心线：纯数学，不依赖 three.js，方便用脚本离线模拟飞行和落点。
 *
 * 整条滑道是一路往下的「锥形盘旋」：俯视是一圈圈往外扩的螺线，盘旋中心就是终点海岛的岛心。
 * 从外侧沿口冲出去以后，斜下方永远有下一圈接着。每一圈再按正弦做出几个急弯和几段缓弯（曲折）：
 *  - 急弯处滑道很快从脚下弯走，人会飞出去落到下一圈 —— 抄近道；
 *  - 缓弯处把方向拉回来，就能落回原来这一圈。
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

/** 一处加宽的落回区 */
export interface LandingPool {
  from: number;
  to: number;
  peak: number;
}

/** 一处抄近道区：这段里程里从外侧沿口冲出去，能落到下一圈滑道上 */
export interface ShortcutZone {
  readonly from: number;
  readonly to: number;
  /** 外侧是哪一边：1 左沿，-1 右沿 */
  readonly side: number;
}

export interface SpiralOptions {
  /** 起步直道（米）：先从一条直线滑进盘旋，开局能看清整座岛和下面的滑道 */
  lead: number;
  /** 盘旋起点的半径（米） */
  r0: number;
  /** 每圈往外扩多少米（按圈给），也就是相邻两圈的水平间距 */
  spread: readonly number[];
  /** 一共盘多少圈 */
  laps: number;
  /** 最后多少弧度不再外扩：贴着岛边巡游，滑进泻湖 */
  shore: number;
  /**
   * 曲折：半径起伏的比例（按圈给，圈与圈交界处平滑过渡）、每圈几个急弯、相位。
   * 起伏越强弯越急；相位取 0 时每圈起点处起伏正好为 0，所以圈与圈之间半径是连续的。
   */
  wobble: readonly number[];
  lobes: number;
  phase: number;
  /** 基础坡度（每米下降多少） */
  grade: number;
  /** 终点高度 */
  endHeight: number;
  /** 转向：1 左盘（外侧是右沿），-1 右盘 */
  turn: 1 | -1;
  /** 抄近道区（里程范围）：不转向从外侧冲出去也能落到下一圈的路段，由离线模拟扫出来 */
  shortcuts: readonly (readonly [number, number])[];
  pools?: readonly LandingPool[];
}

export const PATH_STEP = 0.5;

/** 设计速度和重力，只用来算倾角 */
const BANK_SPEED = 26;
const BANK_GRAVITY = 10;
/** 倾角只取物理值的一半多，整条道翻得没那么厉害 */
const BANK_SCALE = 0.58;
const BANK_LIMIT = (42 * Math.PI) / 180;
/** 曲率平滑的标准差（米） */
const CURVATURE_SIGMA = 6;
/** 倾角从 0 升到设计值的过渡长度（米），从起步直道的末段开始 */
const BANK_RAMP = 18;
/** 曲折在贴岸段入口收平的弧度 */
const WOBBLE_TAPER = 0.4;

/**
 * 滑道布局：40 米起步直道 → 从 20 米半径的圈顶盘 2.75 圈下来，一圈比一圈往外、往下，岛心就是盘旋中心。
 * 圈距和曲折都按圈给（离线模拟 `.zcode/tmp/ws-spiral.mts` 扫出来的）：
 *  - 圈距：越往外每圈的弧越长、要掉得越深才够得到下一圈，所以里圈间距大、外圈略小；
 *  - 曲折：第 1 圈弯道本来就急；第 2、3 圈略作起伏，急弯处冲出去够得着下一圈，缓弯处拉回来能落回本圈。
 * 不转向从外沿冲出去：第 1 圈 86%、第 2 圈 38% 的位置能直接落到下一圈；空中拉一把方向则三圈都能落回滑道。
 * 抄近道区只放「正好落到下一圈」的路段：2 米细扫时有几段会一口气飞过下一圈、落到再下面一圈，不算进去。
 */
export const SLIDE: SpiralOptions = {
  lead: 40,
  r0: 20,
  spread: [48, 44, 42],
  laps: 2.75,
  shore: 0.9,
  wobble: [0.06, 0.04, 0.04],
  lobes: 3,
  phase: 0,
  grade: 0.078,
  endHeight: 1.5,
  turn: 1,
  // 2 米细扫（正好落到下一圈的连续段，两头各留 4 米余量）：第 1 圈 54–104 / 126–196 / 234–260，
  // 第 2 圈 374–486 / 540–638；起步直道上的 24–48 不放，免得开局还没看清就先教人飞出去。
  // 最后一个区不到 638：再往后飞会越过终点拱门才落地
  shortcuts: [
    [58, 100],
    [130, 192],
    [238, 256],
    [378, 482],
    [544, 616],
  ],
};

export class TrackPath {
  readonly length: number;
  readonly count: number;
  readonly endHeight: number;
  readonly pools: readonly LandingPool[];
  readonly shortcutZones: readonly ShortcutZone[];
  /** 盘旋中心，也就是海岛中心 */
  readonly centerX = 0;
  readonly centerZ = 0;
  /** 贴岸巡游的半径，滑道离岛心最远到这里 */
  readonly shoreRadius: number;
  /** 外侧是哪一边：1 左沿，-1 右沿 */
  readonly outer: number;

  /** 位置 [x, y, z] × count，给落点搜索按步长扫 */
  readonly positions: Float64Array;
  /** 单位切线 [x, y, z] × count */
  readonly tangents: Float64Array;
  readonly banks: Float64Array;
  readonly widths: Float64Array;
  /** 切线的水平长度 × count：落点搜索每一步都要用，先算好 */
  readonly horizontals: Float64Array;
  /** 每个采样对应的圈角，只增不减 */
  private readonly thetas: Float64Array;

  constructor(options: SpiralOptions) {
    const sweep = options.laps * Math.PI * 2;
    const flatFrom = sweep - options.shore;
    const spreads = options.spread;
    // 半径：一圈一圈往外扩，每圈的扩幅可以不同；贴岸段不再外扩
    const base = (theta: number): number => {
      let r = options.r0;
      const flat = Math.min(theta, flatFrom);
      for (let lap = 0; lap * Math.PI * 2 < flat; lap++) {
        // 这一圈走了多少弧度（最后一圈可能不满一圈）；圈距没给够的沿用最后一个
        const span = Math.min(Math.PI * 2, Math.max(0, flat - Math.PI * 2 * lap));
        const growth = spreads[Math.min(lap, spreads.length - 1)];
        r += (growth * span) / (Math.PI * 2);
      }
      return r;
    };
    const wobbles = options.wobble;
    const wobbleAt = (theta: number): number => {
      if (wobbles.length === 1) return wobbles[0];
      const lap = theta / (Math.PI * 2);
      const index = Math.max(0, Math.min(wobbles.length - 2, Math.floor(lap)));
      // 圈与圈交界处（0.06 圈宽）平滑过渡，圈中间保持各自的起伏强度
      const blend = smoothstep((lap - index - 0.97) / 0.06);
      return wobbles[index] + (wobbles[index + 1] - wobbles[index]) * blend;
    };
    const radius = (theta: number): number => {
      // 起伏在贴岸段入口收平，最后一段是干净的圆弧
      const taper = smoothstep((flatFrom - theta) / WOBBLE_TAPER);
      return base(theta) * (1 + taper * wobbleAt(theta) * Math.sin(options.lobes * theta + options.phase));
    };
    // 走 1 弧度对应多少米（极坐标下的弧长）
    const stepPerRadian = (theta: number): number => {
      const delta = 1e-4;
      const slope = (radius(theta + delta) - radius(theta - delta)) / (2 * delta);
      return Math.hypot(radius(theta), slope);
    };
    this.shoreRadius = radius(flatFrom);
    this.outer = options.turn > 0 ? -1 : 1;
    this.endHeight = options.endHeight;
    this.pools = options.pools ?? [];

    // 1. 先量出螺线总长，加上起步直道，才能按 0.5 米等距采样
    let length = 0;
    const fine = 2e-4;
    for (let theta = 0; theta < sweep; theta += fine) length += stepPerRadian(theta) * fine;
    const leadCount = Math.round(options.lead / PATH_STEP);
    const count = leadCount + Math.floor(length / PATH_STEP) + 1;
    this.length = (count - 1) * PATH_STEP;
    this.count = count;

    // 2. 坡度：最后一段放缓，滑道贴着海岛滑进泻湖
    const runoutFrom = this.length - 190;
    const runoutTo = this.length - 50;
    const gradeAt = (distance: number): number => {
      if (distance <= runoutFrom) return options.grade;
      const frac = Math.min(1, Math.max(0, (distance - runoutFrom) / (runoutTo - runoutFrom)));
      return options.grade + (0.012 - options.grade) * smoothstep(frac);
    };

    // 3. 起步直道沿着螺线起点处的切线铺回来，之后接着沿螺线积分
    this.positions = new Float64Array(count * 3);
    this.thetas = new Float64Array(count);
    this.banks = new Float64Array(count);
    this.widths = new Float64Array(count);
    const startRadius = radius(0);
    const startSlope = (radius(fine) - radius(0)) / fine;
    const startLength = Math.hypot(startSlope, startRadius);
    const dirX = startSlope / startLength;
    const dirZ = (-options.turn * startRadius) / startLength;
    let theta = 0;
    let y = 0;
    for (let i = 0; i < count; i++) {
      const distance = i * PATH_STEP;
      this.widths[i] = widthAt(distance, this.pools);
      y -= gradeAt(distance) * PATH_STEP;
      if (i < leadCount) {
        const back = (leadCount - i) * PATH_STEP;
        this.positions[i * 3] = startRadius - dirX * back;
        this.positions[i * 3 + 1] = y;
        this.positions[i * 3 + 2] = -dirZ * back;
        continue;
      }
      const r = radius(theta);
      this.positions[i * 3] = Math.cos(theta) * r;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = -options.turn * Math.sin(theta) * r;
      this.thetas[i] = theta;
      theta += PATH_STEP / stepPerRadian(theta);
    }
    // 先把整条道抬到「终点正好在 endHeight」
    const shift = options.endHeight - this.positions[(count - 1) * 3 + 1];
    for (let i = 0; i < count; i++) this.positions[i * 3 + 1] += shift;

    // 4. 用前后点求切线
    this.tangents = new Float64Array(count * 3);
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
    this.horizontals = new Float64Array(count);
    for (let i = 0; i < count; i++) this.horizontals[i] = Math.hypot(this.tangents[i * 3], this.tangents[i * 3 + 2]);

    // 5. 倾角：由水平航向的变化率算曲率，高斯平滑后按设计速度给超高
    const raw = new Float64Array(count);
    for (let i = 1; i < count - 1; i++) {
      const before = Math.atan2(this.tangents[(i - 1) * 3 + 2], this.tangents[(i - 1) * 3]);
      const after = Math.atan2(this.tangents[(i + 1) * 3 + 2], this.tangents[(i + 1) * 3]);
      // 航向角变小是左转，曲率记正数
      raw[i] = -Math.atan2(Math.sin(after - before), Math.cos(after - before)) / (2 * PATH_STEP);
    }
    raw[0] = raw[1];
    raw[count - 1] = raw[count - 2];
    const reach = Math.ceil((CURVATURE_SIGMA * 2.5) / PATH_STEP);
    const kernel: number[] = [];
    let kernelSum = 0;
    for (let j = -reach; j <= reach; j++) {
      const weight = Math.exp(-(j * j * PATH_STEP * PATH_STEP) / (2 * CURVATURE_SIGMA * CURVATURE_SIGMA));
      kernel.push(weight);
      kernelSum += weight;
    }
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let j = -reach; j <= reach; j++) {
        const index = Math.min(count - 1, Math.max(0, i + j));
        sum += raw[index] * kernel[j + reach];
      }
      const kappa = sum / kernelSum;
      // 起步直道是平的，倾角从直道末段开始升到设计值
      const ramp = smoothstep(((i - leadCount) * PATH_STEP + 6) / BANK_RAMP);
      this.banks[i] = clamp(BANK_SCALE * Math.atan((BANK_SPEED * BANK_SPEED * kappa) / BANK_GRAVITY), -BANK_LIMIT, BANK_LIMIT) * ramp;
    }

    // 6. 抄近道区：布局里给的里程范围，外侧沿口上画箭头，AI 也照着这里计划
    this.shortcutZones = options.shortcuts
      .filter(([from, to]) => from >= 0 && to - from >= 4)
      .map(([from, to]) => ({ from, to, side: this.outer }));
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

  /** 圈角对应的里程 */
  distanceAtTheta(theta: number): number {
    return this.indexAtTheta(theta) * PATH_STEP;
  }

  /** 圈角对应的采样下标 */
  private indexAtTheta(theta: number): number {
    let low = 0;
    let high = this.count - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.thetas[middle] < theta) low = middle + 1;
      else high = middle;
    }
    return low;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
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

export function createSlidePath(overrides: Partial<SpiralOptions> = {}): TrackPath {
  return new TrackPath({ ...SLIDE, ...overrides });
}
