import * as THREE from 'three';

/**
 * 赛道。
 *
 * 每一关的赛道都是一串中心线采样点：蛇沿着它爬，赛道带也照它画出来，
 * 所以两者永远对得上。换一个关卡形状只是换一组点，不需要重新做模型。
 *
 * 坐标是 three.js 的地面平面：x 向右，z 朝镜头（画面下方）。圆台在原点。
 */

/** 中心线上的一个采样点 */
export interface TrackPoint {
  readonly x: number;
  readonly z: number;
}

export type LayoutId = 'spiral' | 'loop' | 'mirror';

/** 一种布局：中心线上的采样点，从入口到圆台旁依次排列 */
export interface Layout {
  readonly id: LayoutId;
  readonly name: string;
  readonly points: readonly TrackPoint[];
}

const TAU = Math.PI * 2;
/** 赛道半宽 */
const HALF_WIDTH = 1;
/** 赛道底下那圈描边比路面每边宽出多少 */
const EDGE_EXTRA = 0.22;
/** 路面离草地的高度，和描边离草地的高度 */
const TRACK_TOP = 0.12;
const EDGE_TOP = 0.06;
/** 入口直道的起点离圆台多远。要一直伸出画面外，蛇才像是从画面外爬进来的 */
const ENTRY_START = 52;
/** 相邻两条赛道带的中心线隔多远。带子连描边宽 2.44，这样两条带子之间还留着 0.76 米草地 */
const LANE_GAP = 3.2;

/**
 * 螺旋赛道（第一关的样子）的参数。从外圈往里转 turns 圈，最后接一段弯钩绕到圆台旁。
 * 长度都和圆台半径（2.9）成比例：圈距 1.1 倍圆台半径。
 */
interface SpiralParams {
  /** 从外圈的顶点转到最内一圈的顶点，一共绕多少圈 */
  readonly turns: number;
  /** 最内一圈的半径 */
  readonly r0: number;
  /** 每绕一圈半径增加多少 */
  readonly pitch: number;
  /** 1 是正圆，越小越接近圆角方形 */
  readonly squareness: number;
  /** 纵向（画面上下方向）拉长的倍数 */
  readonly aspect: number;
  /** 螺线中心相对圆台的偏移 */
  readonly centerX: number;
  readonly centerZ: number;
  /** 弯钩的半径：蛇从最内一圈的顶点拐向圆台时转的弯 */
  readonly hookRadius: number;
  /**
   * 弯钩开始之前先直行多远。太短的话弯钩会贴到内圈的右上角上（两条带子叠在一起会闪），
   * 按 SPIRAL 的参数算，2.2 米时两条带子的描边之间还留着 0.27 米的草地。
   */
  readonly hookStraight: number;
  /** 上下翻转：从左下入场、逆时针转，最后从圆台靠近镜头的这一侧绕上来 */
  readonly flip: boolean;
}

/** 第一关：圆角方形的螺旋，从左上入场 */
const SPIRAL: SpiralParams = {
  turns: 2,
  r0: 5.4,
  pitch: LANE_GAP,
  squareness: 0.6,
  aspect: 1.15,
  centerX: 0,
  centerZ: 0.5,
  hookRadius: 2.7,
  hookStraight: 2.2,
  flip: false,
};

/** 第三种布局：同一个螺旋上下翻转，蛇从离镜头近的这一侧爬过来 */
const FLIPPED: SpiralParams = { ...SPIRAL, flip: true };

/**
 * 回环赛道的参数。外面是一个圆角方形的大环；从左下角拐进大环里面掉个头，
 * 再贴着圆台绕四分之三圈，最后拐到圆台跟前。
 * 绕圆台的那一圈让这种布局和螺旋一样，总有一段赛道离圆台很近——冲击波才扫得到。
 */
interface LoopShape {
  /** 大环中心线的半边长 */
  readonly half: number;
  /** 大环圆角的半径，也是拐进大环里时第一段弯的半径 */
  readonly corner: number;
  /** 贴着圆台绕的那一圈的半径，以及圆心的位置 */
  readonly ring: number;
  readonly ringZ: number;
  /** 最后拐向圆台的那段弯的半径 */
  readonly hook: number;
}

/** 第二关：从左下入场，贴着大环逆时针绕过大半圈，掉头以后绕着圆台转四分之三圈 */
const LOOP: LoopShape = { half: 15, corner: 4, ring: 5.6, ringZ: 0.5, hook: 2.2 };

/** 螺线每圈取多少个点 */
const SAMPLES_PER_TURN = 100;
/** 圆弧和直线上相邻两点的最大间距 */
const ARC_STEP = 0.4;

/** 一段圆弧上的点，from、to 是弧度 */
function arc(cx: number, cz: number, radius: number, from: number, to: number): [number, number][] {
  const steps = Math.max(2, Math.ceil((Math.abs(to - from) * radius) / ARC_STEP));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps;
    return [cx + radius * Math.cos(angle), cz + radius * Math.sin(angle)];
  });
}

/** 一段直线上的点，两端都算 */
function line(x0: number, z0: number, x1: number, z1: number): [number, number][] {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / ARC_STEP));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
  });
}

/** 把几段接起来，去掉接头处重复的点 */
function join(parts: readonly (readonly [number, number][])[]): [number, number][] {
  const points: [number, number][] = [];
  for (const part of parts) {
    for (const point of part) {
      const last = points.at(-1);
      if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-6) points.push(point);
    }
  }
  return points;
}

/** 螺线上角度 theta 处的点（从外圈的顶点量起，顺时针增加）。r 随着转过的角度一圈圈变小 */
function spiralPoint(params: SpiralParams, theta: number): [number, number] {
  const outer = params.r0 + params.pitch * params.turns;
  const start = -Math.PI / 2;
  const r = outer - (params.pitch * (theta - start)) / TAU;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    params.centerX + r * Math.sign(c) * Math.abs(c) ** params.squareness,
    params.centerZ + params.aspect * r * Math.sign(s) * Math.abs(s) ** params.squareness,
  ];
}

/** 螺旋赛道：入口直道 + 几圈螺线 + 绕到圆台旁的弯钩 */
function spiralLayout(id: LayoutId, name: string, params: SpiralParams): Layout {
  const start = -Math.PI / 2;
  const count = Math.round(params.turns * SAMPLES_PER_TURN);
  const outer = spiralPoint(params, start);
  const inner = spiralPoint(params, start + params.turns * TAU);
  const sign = params.flip ? -1 : 1;

  const centerline = join([
    line(-ENTRY_START, outer[1], outer[0], outer[1]),
    Array.from({ length: count + 1 }, (_, index) => spiralPoint(params, start + (params.turns * TAU * index) / count)),
    // 弯钩：先直行，再转 135°，结束时蛇头正对着圆台的边
    line(inner[0], inner[1], inner[0] + params.hookStraight, inner[1]),
    arc(inner[0] + params.hookStraight, inner[1] + params.hookRadius, params.hookRadius, -Math.PI / 2, Math.PI / 4),
  ]);

  const points: TrackPoint[] = centerline.map(([x, z]) => ({ x, z: z * sign }));
  return { id, name, points };
}

/**
 * 回环赛道：从左下入场，贴着一个圆角方形逆时针绕过大半圈。
 * 左边走到底以后不拐回下边（那会压在入口的赛道上），而是拐进大环里面掉个头，
 * 掉完头正对着圆台，贴着圆台绕四分之三圈，再拐到圆台跟前。整条中心线没有任何一段和自己重叠。
 */
function loopLayout(): Layout {
  const { half, corner, ring, ringZ, hook } = LOOP;
  const k = half - corner;
  // 掉头的最低点比大环的下边高出一个车道间距
  const lane = half - LANE_GAP;
  // 掉头分两段弯：半径 corner 的那一段和大环的圆角一样，半径 turn 的那一段转完正好接上绕圆台那一圈的左边
  const turn = half - corner - ring;

  const centerline = join([
    line(-ENTRY_START, half, k, half),
    arc(k, k, corner, Math.PI / 2, 0),
    line(half, k, half, -k),
    arc(k, -k, corner, 0, -Math.PI / 2),
    line(k, -half, -k, -half),
    arc(-k, -k, corner, -Math.PI / 2, -Math.PI),
    line(-half, -k, -half, lane - corner),
    arc(-k, lane - corner, corner, Math.PI, Math.PI / 2),
    arc(-k, lane - turn, turn, Math.PI / 2, 0),
    line(-ring, lane - turn, -ring, ringZ),
    // 从左边往上绕：上、右、下，停在圆台正前方，头朝左
    arc(0, ringZ, ring, Math.PI, Math.PI * 2.5),
    // 再往右拐 90°，蛇头停在圆台左前方，正对着圆台
    arc(0, ringZ + ring - hook, hook, Math.PI / 2, Math.PI),
  ]);
  return { id: 'loop', name: '回环', points: centerline.map(([x, z]) => ({ x, z })) };
}

/** 三种布局，按关卡轮流出现 */
const LAYOUTS: readonly Layout[] = [
  spiralLayout('spiral', '螺旋', SPIRAL),
  loopLayout(),
  spiralLayout('mirror', '倒螺旋', FLIPPED),
];

/** 全部布局。摆树、石头的时候要避开每一种赛道的所在位置 */
export function allLayouts(): readonly Layout[] {
  return LAYOUTS;
}

export function layoutById(id: LayoutId): Layout {
  return LAYOUTS.find((layout) => layout.id === id) ?? LAYOUTS[0];
}

/**
 * 镜头看得到的地面范围。透视镜头斜着往下看，画面是一个上宽下窄的梯形：
 * 上下各到 z 多少，以及在那两处横向各能看到离中线多远。
 * 画面外的蛇身打不到，蛇头也从画面边上出发，靠的都是它。
 */
export interface StageView {
  readonly top: number;
  readonly bottom: number;
  readonly nearHalf: number;
  readonly farHalf: number;
}

/** 地面上的 (x, z) 在不在画面里 */
export function onStage(x: number, z: number, view: StageView): boolean {
  const depth = (view.bottom - z) / (view.bottom - view.top);
  if (depth < 0 || depth > 1) return false;
  return Math.abs(x) <= view.nearHalf + (view.farHalf - view.nearHalf) * depth;
}

/**
 * 赛道中心线，按弧长取样。
 * points 的顺序就是蛇前进的方向：第一个点在入口，最后一个点在圆台旁。
 */
export class TrackPath {
  readonly length: number;
  private readonly xs: Float64Array;
  private readonly zs: Float64Array;
  /** 每个采样点离入口的距离 */
  private readonly distances: Float64Array;

  constructor(readonly points: readonly TrackPoint[]) {
    const count = points.length;
    this.xs = Float64Array.from(points, (point) => point.x);
    this.zs = Float64Array.from(points, (point) => point.z);
    this.distances = new Float64Array(count);
    for (let index = 1; index < count; index++) {
      this.distances[index] =
        this.distances[index - 1] + Math.hypot(this.xs[index] - this.xs[index - 1], this.zs[index] - this.zs[index - 1]);
    }
    this.length = this.distances[count - 1] ?? 0;
  }

  /** 离入口 distance 米处的位置（y 由调用者给）和朝向。超出两端时沿着端点的方向直线延伸 */
  frame(distance: number, y: number, position: THREE.Vector3, direction: THREE.Vector3): void {
    const last = this.xs.length - 1;
    // 二分找出 distance 落在哪一段
    let low = 0;
    let high = last;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.distances[middle] <= distance) low = middle;
      else high = middle;
    }
    const span = this.distances[low + 1] - this.distances[low];
    const t = span > 0 ? (distance - this.distances[low]) / span : 0;
    position.set(
      this.xs[low] + (this.xs[low + 1] - this.xs[low]) * t,
      y,
      this.zs[low] + (this.zs[low + 1] - this.zs[low]) * t,
    );
    direction.set(this.xs[low + 1] - this.xs[low], 0, this.zs[low + 1] - this.zs[low]).normalize();
  }

  /** 地面上一点到赛道中心线的最短距离。摆树、石头时用它避开赛道 */
  distanceTo(x: number, z: number): number {
    let best = Infinity;
    for (let index = 0; index < this.xs.length; index++) {
      const dx = this.xs[index] - x;
      const dz = this.zs[index] - z;
      const distance = dx * dx + dz * dz;
      if (distance < best) best = distance;
    }
    return Math.sqrt(best);
  }

  /**
   * 中心线上第一个落进画面范围的点离入口多远。
   * 蛇头从这里开始爬，开局时身体都还在画面外面。
   */
  firstInside(view: StageView): number {
    for (let index = 0; index < this.xs.length; index++) {
      if (onStage(this.xs[index], this.zs[index], view)) return this.distances[index];
    }
    return 0;
  }
}

/**
 * 按中心线铺出一条有厚度的带子：上面是路面，四面是侧壁，两端是圆头。
 * points 是中心线，grow 是相对中心线每边再宽出多少，bottom、top 是带子底面和顶面的高度。
 */
function ribbon(points: readonly TrackPoint[], grow: number, bottom: number, top: number, material: THREE.Material) {
  const positions: number[] = [];
  const indices: number[] = [];

  // 加一个四边形，a、b、c、d 依次绕一圈。算出来的法线要和 want 同向，不然把绕序反过来
  const quad = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    want: readonly [number, number, number],
  ) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const flip = normal[0] * want[0] + normal[1] * want[1] + normal[2] * want[2] < 0;
    indices.push(base, base + (flip ? 2 : 1), base + (flip ? 1 : 2), base, base + (flip ? 3 : 2), base + (flip ? 2 : 3));
  };

  // 每个采样点的切线方向和左右边线
  const tangents: [number, number][] = [];
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let index = 0; index < points.length; index++) {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    let tx = after.x - before.x;
    let tz = after.z - before.z;
    const length = Math.hypot(tx, tz) || 1;
    tx /= length;
    tz /= length;
    const half = HALF_WIDTH + grow;
    tangents.push([tx, tz]);
    left.push([points[index].x - tz * half, points[index].z + tx * half]);
    right.push([points[index].x + tz * half, points[index].z - tx * half]);
  }

  const up: [number, number, number] = [0, 1, 0];
  for (let index = 0; index + 1 < points.length; index++) {
    const next = index + 1;
    quad(
      [left[index][0], top, left[index][1]],
      [left[next][0], top, left[next][1]],
      [right[next][0], top, right[next][1]],
      [right[index][0], top, right[index][1]],
      up,
    );
    // 左右侧壁，法线朝外
    const [tx, tz] = tangents[index];
    quad(
      [left[index][0], top, left[index][1]],
      [left[next][0], top, left[next][1]],
      [left[next][0], bottom, left[next][1]],
      [left[index][0], bottom, left[index][1]],
      [-tz, 0, tx],
    );
    quad(
      [right[index][0], top, right[index][1]],
      [right[next][0], top, right[next][1]],
      [right[next][0], bottom, right[next][1]],
      [right[index][0], bottom, right[index][1]],
      [tz, 0, -tx],
    );
  }

  // 两端的圆头：从一侧的边线绕过端点转到另一侧
  const cap = (atEnd: boolean) => {
    const index = atEnd ? points.length - 1 : 0;
    const [tx, tz] = tangents[index];
    const half = HALF_WIDTH + grow;
    const sign = atEnd ? 1 : -1;
    const rim: [number, number][] = [];
    const steps = 10;
    for (let step = 0; step <= steps; step++) {
      const angle = (Math.PI * step) / steps;
      rim.push([
        points[index].x + (sign * tx * Math.sin(angle) - tz * Math.cos(angle)) * half,
        points[index].z + (sign * tz * Math.sin(angle) + tx * Math.cos(angle)) * half,
      ]);
    }
    for (let step = 0; step < steps; step++) {
      const [ax, az] = rim[step];
      const [bx, bz] = rim[step + 1];
      quad([points[index].x, top, points[index].z], [ax, top, az], [bx, top, bz], [bx, top, bz], up);
      quad([ax, top, az], [bx, top, bz], [bx, bottom, bz], [ax, bottom, az], [
        (ax + bx) / 2 - points[index].x,
        0,
        (az + bz) / 2 - points[index].z,
      ]);
    }
  };
  cap(false);
  cap(true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** 赛道带的配色：路面和它底下那圈描边 */
export interface TrackColours {
  readonly top: number;
  readonly edge: number;
}

/**
 * 造出整条赛道带：底下一圈略宽、略深的描边，上面是路面。
 * 调用方负责在换关卡时 dispose()。
 */
export function buildTrack(points: readonly TrackPoint[], colours: TrackColours): THREE.Group {
  const edge = new THREE.MeshStandardMaterial({ color: colours.edge, roughness: 0.85 });
  const top = new THREE.MeshStandardMaterial({ color: colours.top, roughness: 0.85 });
  const group = new THREE.Group();
  group.add(
    ribbon(points, EDGE_EXTRA, 0, EDGE_TOP, edge),
    ribbon(points, 0, 0, TRACK_TOP, top),
  );
  return group;
}
