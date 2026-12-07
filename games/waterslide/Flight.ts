/**
 * 腾空飞行：真实抛物线 + 空中横向控制 + 落点搜索。
 * 纯数学，不依赖 three.js；离线模拟和游戏共用这一份，保证验证过的落点就是线上的落点。
 */
import { PATH_STEP, type TrackPath } from './Path';
import { RIM_SLOPE, RIM_X, surfaceHeight } from './Profile';

/** 空中重力（m/s²），比真实值略小，飞起来更飘、更容易调整 */
export const AIR_GRAVITY = 10;
/** 空中满舵的横向加速度 */
export const AIR_STEER = 9;
/** 空中横向速度上限 */
export const AIR_LAT_MAX = 11;
/** 落点离沿口至少这么远（米），浮圈才不会半个身子悬在沿口外 */
const LANDING_MARGIN = 0.6;
/** 最短腾空时间，起跳头几帧不判落地 */
const MIN_AIR_TIME = 0.3;
/** 扫描步长：每 1 米看一个采样 */
const SCAN_STEP = 2;
/** 横截面采样步长（标准宽度单位） */
const PROFILE_STEP = 0.25;
const PROFILE_STEPS = Math.ceil(RIM_X / PROFILE_STEP);
/** 横截面采样点的高度，从中心到沿口 */
const PROFILE_HEIGHT = new Float64Array(PROFILE_STEPS + 1);
for (let step = 0; step <= PROFILE_STEPS; step++) PROFILE_HEIGHT[step] = surfaceHeight(step * PROFILE_STEP);

export interface AirState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 已经腾空多少秒 */
  time: number;
  /** 起飞点之后才开始找落点 */
  fromIndex: number;
  /** 重力倍率：确认落不回去以后调大，让下坠快一点结束 */
  gravity: number;
}

export interface AirTarget {
  /** 脚下最合适的落点采样；-1 表示脚下没有可落的滑道 */
  index: number;
  /** 落点相对这段滑道中心线的横向位置（标准宽度单位，正数在左侧） */
  lat: number;
  /** 落点处的表面高度 */
  surfaceY: number;
  /** 落点那段滑道的宽度倍率 */
  width: number;
  /** 离骑手最近的前方采样：估算进度、给提示和 AI 瞄准用 */
  nearIndex: number;
  /** 骑手相对最近采样的水平横向距离（米，正数在滑道左侧） */
  nearLat: number;
}

export type FlightStep = 'flying' | 'landed';

/**
 * 推进一帧飞行：先积分到这一帧末的位置，再看上一帧和这一帧之间有没有穿过滑道面。
 *
 * @param steer   -1 到 1，正数朝飞行方向左侧
 */
export function stepFlight(path: TrackPath, air: AirState, steer: number, dt: number, out: AirTarget): FlightStep {
  // 1. 空中横向控制：只改水平速度里垂直于飞行方向的那一部分
  const speedH = Math.hypot(air.vx, air.vz);
  if (speedH > 0.001) {
    const leftX = air.vz / speedH;
    const leftZ = -air.vx / speedH;
    const latV = air.vx * leftX + air.vz * leftZ;
    const goal = Math.max(-AIR_LAT_MAX, Math.min(AIR_LAT_MAX, latV + steer * AIR_STEER * dt));
    const delta = goal - latV;
    air.vx += leftX * delta;
    air.vz += leftZ * delta;
  }

  // 2. 积分
  const prevY = air.y;
  air.vy -= AIR_GRAVITY * air.gravity * dt;
  air.x += air.vx * dt;
  air.y += air.vy * dt;
  air.z += air.vz * dt;
  air.time += dt;

  // 3. 落点：只认「上一帧还在其上方、这一帧已经落到其下方」的滑道面
  findTarget(path, air, prevY, out);
  if (out.index >= 0 && air.time >= MIN_AIR_TIME && air.y <= out.surfaceY) return 'landed';
  return 'flying';
}

/** 预测：保持当前的转向不变，这次飞行会落在哪里。给落点标记和提示用 */
export function predictLanding(
  path: TrackPath,
  air: AirState,
  steer: number,
  out: AirTarget,
  scratch: AirState,
  seconds = 4,
): boolean {
  scratch.x = air.x;
  scratch.y = air.y;
  scratch.z = air.z;
  scratch.vx = air.vx;
  scratch.vy = air.vy;
  scratch.vz = air.vz;
  scratch.time = air.time;
  scratch.fromIndex = air.fromIndex;
  scratch.gravity = 1;
  const dt = 1 / 12;
  for (let step = 0; step < seconds * 12; step++) {
    if (stepFlight(path, scratch, steer, dt, out) === 'landed') return true;
    if (scratch.y < -2) break;
  }
  out.index = -1;
  return false;
}

/**
 * 在滑道上找骑手脚下的落点和最近的前方采样。
 * 把滑道当成水平面上的高度场：对每个刚好被骑手「跨过」的采样，在横截面上找出水平位置正好对上的那一点。
 */
export function findTarget(path: TrackPath, air: AirState, prevY: number, out: AirTarget): void {
  const positions = path.positions;
  const tangents = path.tangents;
  let bestY = -Infinity;
  let bestIndex = -1;
  let bestLat = 0;
  let bestWidth = 1;
  let nearDistance = Infinity;
  let nearIndex = -1;
  let nearLat = 0;

  for (let i = air.fromIndex; i < path.count; i += SCAN_STEP) {
    const base = i * 3;
    const dx = air.x - positions[base];
    const dz = air.z - positions[base + 2];
    const tx = tangents[base];
    const tz = tangents[base + 2];
    const horizontal = Math.hypot(tx, tz);
    if (horizontal < 0.0001) continue;
    // 水平方向的前进方向和左方向
    const hx = tx / horizontal;
    const hz = tz / horizontal;
    const latH = dx * hz - dz * hx;
    const distance = dx * dx + dz * dz;
    if (distance < nearDistance) {
      nearDistance = distance;
      nearIndex = i;
      nearLat = latH;
    }
    const along = dx * hx + dz * hz;
    if (Math.abs(along) > 1.0) continue;
    if (!path.isSolid(i * PATH_STEP)) continue;

    const width = path.widths[i];
    const bank = path.banks[i];
    const cosBank = Math.cos(bank);
    const sinBank = Math.sin(bank);
    const sideScale = width * cosBank;
    const centerY = positions[base + 1];
    // 横截面上某一点（归一化横向 x、高度 h）的水平横向偏移和世界高度
    const lateralOf = (x: number, h: number): number => x * sideScale + h * sinBank;
    const heightOf = (x: number, h: number): number =>
      centerY - horizontal * sinBank * x * width + horizontal * cosBank * h;

    const sign = latH < 0 ? -1 : 1;
    let previousX = 0;
    let previousLateral = 0;
    let previousHeight = heightOf(0, PROFILE_HEIGHT[0]);
    let surfaceX = 0;
    let surfaceY = 0;
    let found = false;
    for (let step = 1; step <= PROFILE_STEPS; step++) {
      const x = sign * step * PROFILE_STEP;
      const h = PROFILE_HEIGHT[step];
      const lateral = lateralOf(x, h);
      if (lateral * sign >= latH * sign) {
        const span = lateral - previousLateral;
        const frac = Math.abs(span) > 1e-6 ? (latH - previousLateral) / span : 0;
        surfaceX = previousX + (x - previousX) * frac;
        surfaceY = previousHeight + (heightOf(x, h) - previousHeight) * frac;
        found = true;
        break;
      }
      previousX = x;
      previousLateral = lateral;
      previousHeight = heightOf(x, h);
    }
    // 骑手在沿口以外，这一段接不住
    if (!found) continue;
    if (Math.abs(surfaceX) > RIM_X - LANDING_MARGIN / width) continue;
    // 从下面穿上来的不算
    if (surfaceY > prevY) continue;
    if (surfaceY > bestY) {
      bestY = surfaceY;
      bestIndex = i;
      bestLat = surfaceX;
      bestWidth = width;
    }
  }
  out.index = bestIndex;
  out.lat = bestLat;
  out.surfaceY = bestY;
  out.width = bestWidth;
  out.nearIndex = nearIndex;
  out.nearLat = nearLat;
}

/** 冲上沿口时，横向速度里留作水平向外的比例：其余的都沿着 60° 的沿口转成向上 */
const RIM_OUTWARD = 0.4;

/**
 * 从沿口飞出去时的初速度：沿着滑道方向前进，横向冲上来的速度大部分转成向上，
 * 水平方向只留一点点向外，所以飞出去以后是贴着滑道往前飘，而不是被甩到一边。
 *
 * @param sideSign  飞出的一侧：1 左沿，-1 右沿
 * @param lateralSpeed  冲上沿口时的横向速度（m/s，取绝对值）
 */
export function rimLaunchVelocity(
  tx: number,
  ty: number,
  tz: number,
  sx: number,
  sz: number,
  sideSign: number,
  speed: number,
  lateralSpeed: number,
  out: { vx: number; vy: number; vz: number },
): void {
  out.vx = tx * speed + sx * sideSign * RIM_OUTWARD;
  out.vy = ty * speed + Math.abs(lateralSpeed) * Math.sin(RIM_SLOPE);
  out.vz = tz * speed + sz * sideSign * RIM_OUTWARD;
}

/** 落地瞬间的前进速度和横向速度（相对落点那段滑道） */
export function landingVelocity(path: TrackPath, index: number, air: AirState, out: { forward: number; lateral: number }): void {
  const base = index * 3;
  const tx = path.tangents[base];
  const ty = path.tangents[base + 1];
  const tz = path.tangents[base + 2];
  const horizontal = Math.hypot(tx, tz);
  // 左方向（水平）
  const sx = tz / horizontal;
  const sz = -tx / horizontal;
  out.forward = air.vx * tx + air.vy * ty + air.vz * tz;
  out.lateral = air.vx * sx + air.vz * sz;
}
