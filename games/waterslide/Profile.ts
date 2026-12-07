/**
 * 滑道横截面：中间是半径 14 米的大碗，两侧接到一段急墙，墙顶就是可以飞出去的沿口。
 * 纯数学，不依赖 three.js；骑手贴面、网格和离线模拟都用这一份。
 *
 * x 是到中心线的横向距离（按标准宽度归一化），y 是相对滑道基准线的高度。
 */

/** 碗形底的圆弧半径 */
export const BOWL_RADIUS = 14;
/** 碗形底的半宽，从这里开始接急墙 */
export const BOWL_EDGE = 4.0;
/** 急墙的圆弧半径 */
export const WALL_RADIUS = 2.6;
/** 沿口处的坡角 */
export const RIM_SLOPE = (60 * Math.PI) / 180;
/** 急墙起点（碗形底接到墙的地方）的坡角 */
export const WALL_START_ANGLE = Math.asin(BOWL_EDGE / BOWL_RADIUS);

const wallCenterX = BOWL_EDGE - WALL_RADIUS * Math.sin(WALL_START_ANGLE);
const wallCenterY =
  BOWL_RADIUS - Math.sqrt(BOWL_RADIUS * BOWL_RADIUS - BOWL_EDGE * BOWL_EDGE) + WALL_RADIUS * Math.cos(WALL_START_ANGLE);

/** 沿口的横向位置：骑手中心超过它就算飞出滑道 */
export const RIM_X = wallCenterX + WALL_RADIUS * Math.sin(RIM_SLOPE);
/** 沿口高度 */
export const RIM_HEIGHT = wallCenterY - WALL_RADIUS * Math.cos(RIM_SLOPE);
/** 骑手的浮圈中心离滑道面的高度（沿坡面法线）：浮圈下半截浸在水里 */
export const RIDE_LIFT = 0.16;
/** 水膜浮在滑道面上的高度 */
export const WATER_FILM_LIFT = 0.03;

/** 横截面上某一点的高度（只算到沿口为止） */
export function surfaceHeight(x: number): number {
  const lateral = Math.min(RIM_X, Math.abs(x));
  if (lateral <= BOWL_EDGE) {
    return BOWL_RADIUS - Math.sqrt(BOWL_RADIUS * BOWL_RADIUS - lateral * lateral);
  }
  return wallCenterY - WALL_RADIUS * Math.cos(Math.asin(Math.min(1, (lateral - wallCenterX) / WALL_RADIUS)));
}

/** 横截面上某一点的坡角（弧度，不带方向），沿口处是 60° */
export function surfaceSlope(x: number): number {
  const lateral = Math.min(RIM_X, Math.abs(x));
  if (lateral <= BOWL_EDGE) return Math.asin(lateral / BOWL_RADIUS);
  return Math.asin(Math.min(1, (lateral - wallCenterX) / WALL_RADIUS));
}

/** 右侧急墙上坡角为 angle 的点，结果写进 out */
export function wallPoint(angle: number, out: { x: number; y: number }): void {
  out.x = wallCenterX + WALL_RADIUS * Math.sin(angle);
  out.y = wallCenterY - WALL_RADIUS * Math.cos(angle);
}

/** 一侧横截面的采样点（从中心向外），网格和物理都用它 */
function halfProfile(): ReadonlyArray<readonly [number, number]> {
  const points: Array<[number, number]> = [];
  for (const x of [0, 1, 2, 3, 3.6, 4.0]) points.push([x, surfaceHeight(x)]);
  for (const degree of [26, 36, 46, 56, 60]) {
    const angle = (degree * Math.PI) / 180;
    points.push([wallCenterX + WALL_RADIUS * Math.sin(angle), wallCenterY - WALL_RADIUS * Math.cos(angle)]);
  }
  // 沿口包一圈白边，再往下翻出外壁，让滑道看起来有厚度
  points.push([RIM_X + 0.15, RIM_HEIGHT + 0.07]);
  points.push([RIM_X + 0.25, RIM_HEIGHT - 0.03]);
  points.push([RIM_X + 0.23, RIM_HEIGHT - 0.19]);
  points.push([RIM_X + 0.09, RIM_HEIGHT - 0.62]);
  points.push([RIM_X - 0.26, RIM_HEIGHT - 1.15]);
  points.push([RIM_X - 0.81, RIM_HEIGHT - 1.59]);
  points.push([3.9, -0.12]);
  return points;
}

export interface Profile {
  /** [x, y] × count，从左外壁出发绕到右外壁，再沿船底回到左边 */
  points: Float32Array;
  count: number;
  /** 一侧截面的点数（含中心） */
  halfCount: number;
}

/** 完整横截面：左外壁 → 左沿口 → 碗底 → 右沿口 → 右外壁 → 船底。首尾相接，是个闭合的管子 */
export function fullProfile(): Profile {
  const half = halfProfile();
  const halfCount = half.length;
  const open = halfCount * 2 - 1;
  // 碗底下面补一块浅浅的船底，从下面看是实心的
  const belly = 3;
  const count = open + belly;
  const points = new Float32Array(count * 2);
  // 左侧：把半截面镜像后从外向内排
  for (let i = 0; i < halfCount; i++) {
    const [x, y] = half[halfCount - 1 - i];
    points[i * 2] = -x;
    points[i * 2 + 1] = y;
  }
  // 中心点和右侧
  for (let i = 1; i < halfCount; i++) {
    const [x, y] = half[i];
    points[(halfCount - 1 + i) * 2] = x;
    points[(halfCount - 1 + i) * 2 + 1] = y;
  }
  points[open * 2] = 2;
  points[open * 2 + 1] = -0.34;
  points[(open + 1) * 2] = 0;
  points[(open + 1) * 2 + 1] = -0.42;
  points[(open + 2) * 2] = -2;
  points[(open + 2) * 2 + 1] = -0.34;
  return { points, count, halfCount };
}

/** 贴着碗形底的一层水膜采样点（横向位置） */
export const WATER_FILM_X: readonly number[] = [-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9];
