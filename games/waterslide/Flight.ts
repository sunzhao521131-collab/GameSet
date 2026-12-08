/**
 * 腾空飞行：真实抛物线 + 空中转向 + 落点搜索。
 * 纯数学，不依赖 three.js；离线模拟和游戏共用这一份，保证验证过的落点就是线上的落点。
 */
import type { TrackPath } from './Path';
import { RIM_HEIGHT, RIM_SLOPE, RIM_X, surfaceHeight } from './Profile';

/** 空中重力（m/s²），比真实值略小，飞起来更飘、更容易调整 */
export const AIR_GRAVITY = 10;
/** 空中满舵的向心加速度（m/s²）：26 m/s 时大约每秒转 29° */
export const AIR_STEER = 13;
/** 从沿口起飞的水平速度：固定，和起跳前的冲刺、AI 的节奏都无关 */
export const RIM_LAUNCH_SPEED = 26;
/** 冲上沿口时的向上弹跳：按 5 m/s 的横向速度沿 60° 沿口转成向上（约 4.3 m/s），也是固定的 */
const RIM_POP_SPEED = 5;
/** 冲上沿口时，横向速度里留作水平向外的比例 */
const RIM_OUTWARD = 0.4;
/** 落点离沿口至少这么远（米），浮圈才不会半个身子悬在沿口外 */
const LANDING_MARGIN = 0.6;
/** 擦沿容差（米）：落到沿口外面这么多以内也算接住，落地后拉回到沿口里面 */
const CATCH_ASSIST = 2;
/** 起飞后头这么多米（18 米）不开擦沿容差：那时人还贴着起飞的沿口，不然轻轻一蹭就算落回 */
const ASSIST_CLEARANCE = 36;
/** 最短腾空时间，起跳头几帧不判落地 */
const MIN_AIR_TIME = 0.3;
/** 上一帧还在滑道上方、这一帧已经穿到下面：这么短的时间里穿的也算落回（帧率低时不会从沿口边上漏过去） */
const TUNNEL_WINDOW = 0.12;
/** 扫描步长：每 1 米看一个采样 */
const SCAN_STEP = 2;
/** 离骑手水平超过这么远的滑道不用看：飞不到 */
const SCAN_RANGE_SQ = 170 * 170;
/** 预测的时间步长和秒数 */
const PREDICT_STEP = 1 / 12;
const PREDICT_SECONDS = 4.6;
/** 横截面采样步长（标准宽度单位） */
const PROFILE_STEP = 0.25;
const PROFILE_STEPS = Math.ceil(RIM_X / PROFILE_STEP);
/** 沿口外面再平铺出擦沿容差那么宽：骑手落在沿口外一点点也算踩到了沿口 */
const PROFILE_EXTRA = Math.ceil(CATCH_ASSIST / PROFILE_STEP) + 1;
const PROFILE_TOTAL = PROFILE_STEPS + PROFILE_EXTRA;
/** 横截面采样点的高度，从中心到沿口，再往外平铺一段 */
const PROFILE_HEIGHT = new Float64Array(PROFILE_TOTAL + 1);
for (let step = 0; step <= PROFILE_TOTAL; step++) {
  PROFILE_HEIGHT[step] = step <= PROFILE_STEPS ? surfaceHeight(step * PROFILE_STEP) : RIM_HEIGHT;
}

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
  /** 最近一次「脚下有滑道」的记录（采样下标、归一化横向位置、表面高度、距今多少秒） */
  overIndex: number;
  overLat: number;
  overSurfaceY: number;
  overAge: number;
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

/** 脚下这一点的地面（海面或岛面）高度：低于它就算落水 / 落地 */
export type FloorAt = (x: number, z: number) => number;

export function createAirState(): AirState {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, time: 0, fromIndex: 0, gravity: 1, overIndex: -1, overLat: 0, overSurfaceY: 0, overAge: 99 };
}

export function createAirTarget(): AirTarget {
  return { index: -1, lat: 0, surfaceY: 0, width: 1, nearIndex: -1, nearLat: 0 };
}

/** 在某个位置、带着某个速度开始飞。fromIndex 之前的滑道不找落点 */
export function beginFlight(air: AirState, x: number, y: number, z: number, vx: number, vy: number, vz: number, fromIndex: number): void {
  air.x = x;
  air.y = y;
  air.z = z;
  air.vx = vx;
  air.vy = vy;
  air.vz = vz;
  air.time = 0;
  air.gravity = 1;
  air.fromIndex = fromIndex;
  air.overIndex = -1;
  air.overLat = 0;
  air.overSurfaceY = 0;
  air.overAge = 99;
}

/**
 * 推进一帧飞行：先积分到这一帧末的位置，再看上一帧和这一帧之间有没有穿过滑道面。
 *
 * @param steer   -1 到 1，正数朝飞行方向左侧
 */
export function stepFlight(path: TrackPath, air: AirState, steer: number, dt: number, out: AirTarget): FlightStep {
  // 1. 空中转向：垂直于飞行方向的向心加速度。前进速度基本不变，航向以有限的转弯率转过去
  const speedH = Math.hypot(air.vx, air.vz);
  if (speedH > 0.001 && steer !== 0) {
    const push = (steer * AIR_STEER * dt) / speedH;
    const forwardX = air.vx;
    const forwardZ = air.vz;
    air.vx = forwardX + forwardZ * push;
    air.vz = forwardZ - forwardX * push;
  }

  // 2. 积分：竖直方向用精确的抛物线，轨迹不随帧率变，预测（12 Hz）和实飞（60 Hz）才是同一条线
  const gravity = AIR_GRAVITY * air.gravity;
  const prevY = air.y;
  air.x += air.vx * dt;
  air.z += air.vz * dt;
  air.y += air.vy * dt - 0.5 * gravity * dt * dt;
  air.vy -= gravity * dt;
  air.time += dt;
  air.overAge += dt;

  // 3. 落点：只认「上一帧还在其上方、这一帧已经落到其下方」的滑道面
  findTarget(path, air, prevY, out);
  if (out.index >= 0) {
    if (air.time >= MIN_AIR_TIME && air.y <= out.surfaceY) return 'landed';
    air.overIndex = out.index;
    air.overLat = out.lat;
    air.overSurfaceY = out.surfaceY;
    air.overAge = 0;
    return 'flying';
  }
  // 刚才还在滑道上方，这一帧已经落到那段滑道面以下：算穿过去了，落回刚才脚下那段
  if (air.overIndex >= 0 && air.overAge <= TUNNEL_WINDOW && air.vy < 0 && air.y <= air.overSurfaceY) {
    out.index = air.overIndex;
    out.lat = air.overLat;
    out.surfaceY = air.overSurfaceY;
    out.width = path.widths[air.overIndex];
    return 'landed';
  }
  return 'flying';
}

/**
 * 预测：保持当前的转向不变，这次飞行会落在哪里。给落点标记和提示用。
 * 还没碰到滑道就先碰到地面（floor）的，算落不回。
 */
export function predictLanding(
  path: TrackPath,
  air: AirState,
  steer: number,
  out: AirTarget,
  scratch: AirState,
  floor: FloorAt = seaFloor,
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
  scratch.overIndex = air.overIndex;
  scratch.overLat = air.overLat;
  scratch.overSurfaceY = air.overSurfaceY;
  scratch.overAge = air.overAge;
  for (let step = 0; step * PREDICT_STEP < PREDICT_SECONDS; step++) {
    if (stepFlight(path, scratch, steer, PREDICT_STEP, out) === 'landed') return true;
    if (scratch.y < floor(scratch.x, scratch.z) + 0.25) break;
  }
  out.index = -1;
  return false;
}

const seaFloor: FloorAt = () => 0;

/**
 * 在滑道上找骑手脚下的落点和最近的前方采样。
 * 把滑道当成水平面上的高度场：对每个刚好被骑手「跨过」的采样，在横截面上找出水平位置正好对上的那一点。
 */
export function findTarget(path: TrackPath, air: AirState, prevY: number, out: AirTarget): void {
  const positions = path.positions;
  const tangents = path.tangents;
  const horizontals = path.horizontals;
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
    const distance = dx * dx + dz * dz;
    if (distance > SCAN_RANGE_SQ) continue;
    const horizontal = horizontals[i];
    if (horizontal < 0.0001) continue;
    // 水平方向的前进方向和左方向
    const hx = tangents[base] / horizontal;
    const hz = tangents[base + 2] / horizontal;
    const latH = dx * hz - dz * hx;
    if (distance < nearDistance) {
      nearDistance = distance;
      nearIndex = i;
      nearLat = latH;
    }
    const along = dx * hx + dz * hz;
    if (Math.abs(along) > 1.0) continue;

    const width = path.widths[i];
    // 刚起飞时人还贴着沿口漂，这段只认沿口里面的真实滑道面；飞出去以后才开擦沿容差
    const assist = i - air.fromIndex >= ASSIST_CLEARANCE ? CATCH_ASSIST / width : 0;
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
    for (let step = 1; step <= (assist > 0 ? PROFILE_TOTAL : PROFILE_STEPS); step++) {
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
    // 骑手在沿口以外，这一段接不住（擦沿容差以内还算）
    if (!found) continue;
    if (Math.abs(surfaceX) > RIM_X + assist - LANDING_MARGIN / width) continue;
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

/**
 * 从沿口飞出去时的初速度：水平速度和弹跳都是固定的（RIM_LAUNCH_SPEED、RIM_POP_SPEED），
 * 沿着滑道方向前进，只留一点点向外。所以不管冲得多猛、之前有没有冲刺，每次飞出去的轨迹都差不多，落点才学得会。
 *
 * @param sideSign  飞出的一侧：1 左沿，-1 右沿
 */
export function rimLaunchVelocity(
  tx: number,
  ty: number,
  tz: number,
  sx: number,
  sz: number,
  sideSign: number,
  out: { vx: number; vy: number; vz: number },
): void {
  out.vx = tx * RIM_LAUNCH_SPEED + sx * sideSign * RIM_OUTWARD;
  out.vy = ty * RIM_LAUNCH_SPEED + RIM_POP_SPEED * Math.sin(RIM_SLOPE);
  out.vz = tz * RIM_LAUNCH_SPEED + sz * sideSign * RIM_OUTWARD;
}

/** 落地瞬间的前进速度和横向速度（相对落点那段滑道） */
export function landingVelocity(
  path: TrackPath,
  index: number,
  air: AirState,
  out: { forward: number; lateral: number },
): void {
  const base = index * 3;
  const tx = path.tangents[base];
  const ty = path.tangents[base + 1];
  const tz = path.tangents[base + 2];
  const horizontal = path.horizontals[index] || 1;
  // 左方向（水平）
  const sx = tz / horizontal;
  const sz = -tx / horizontal;
  out.forward = air.vx * tx + air.vy * ty + air.vz * tz;
  out.lateral = air.vx * sx + air.vz * sz;
}
