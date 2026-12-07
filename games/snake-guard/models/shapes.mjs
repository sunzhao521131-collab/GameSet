// shapes.mjs — 场地里那些"算出来"的轮廓：草地、河和河岸。
// build.mjs 会把 .forma 源文件里的 {{名字}} 换成这里返回的点列。
//
// 坐标是 Forma 的 XY 平面（单位：米）：+x 向右，+y 在游戏画面里朝上，也就是离镜头更远的一边。
// 导出成 glb 之后变成 three.js 的 XZ 平面：x 不变，z = −y。
//
// 赛道不在这里：每一关的赛道形状不同，由游戏按中心线在运行时画出来（../Track.ts）。

const TAU = Math.PI * 2;

/** 场地的草地和那条河 */
export const land = {
  /** 草地。比画面大得多，玩家永远看不到它的边 */
  ground: { cx: 0, cy: 0, rx: 68, ry: 58 },
  /** 圆角方形的方圆程度 */
  squareness: 0.4,
  /** 河的中心线是一条三次贝塞尔曲线：从画面右侧外进来，斜穿过右下角，从画面下方出去 */
  riverCurve: [
    [62, 14],
    [34, 0],
    [22, -18],
    [-6, -42],
  ],
  /** 河面半宽 */
  riverWidth: 2.1,
  /** 河岸（含河面）半宽 */
  bankWidth: 3.4,
};

const fixed = (value) => value.toFixed(3);
const point = ([x, y]) => `(${fixed(x)}, ${fixed(y)})`;
/** 点列写成 Forma 的列表字面量：[(x, y), (x, y), …] */
const points = (list) => `[${list.map(point).join(", ")}]`;

/**
 * 蛇的配色（sRGB）和整体缩放。蛇头、蛇身、尾巴、宝箱四个模型共用这一份。
 * 展开成几行标量赋值，写法是 {{snakePalette}}，源文件里用 color=cScale 这样引用。
 * kBody 把蛇整体放大：蛇要比赛道带（宽 2.0）宽出一截，压在赛道上才显得有威胁。
 */
export function snakePalette() {
  return [
    ...Object.entries({
      cScale: "#7B3FD0",
      cScaleDark: "#552495",
      cBelly: "#E2C6F5",
      cEye: "#FFFFFF",
      cPupil: "#1C1230",
      cTongue: "#FF6FA8",
    }).map(([name, hex]) => `${name} = hex("${hex}")`),
    "kBody = 1.25",
  ].join("\n");
}

function superellipse({ cx, cy, rx, ry }, squareness, steps = 128) {  return Array.from({ length: steps }, (_, index) => {
    const theta = (index / steps) * TAU;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return [
      cx + rx * Math.sign(c) * Math.abs(c) ** squareness,
      cy + ry * Math.sign(s) * Math.abs(s) ** squareness,
    ];
  });
}

/** 三次贝塞尔曲线上的一串点 */
function bezier([p0, p1, p2, p3], steps) {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const u = 1 - t;
    return [0, 1].map((axis) => u ** 3 * p0[axis] + 3 * u ** 2 * t * p1[axis] + 3 * u * t ** 2 * p2[axis] + t ** 3 * p3[axis]);
  });
}

const angleOf = ([x, y]) => Math.atan2(y, x);

/** 从 a0 扫到 a1 的圆弧，方向选经过 through 的那一边 */
function arc(center, radius, a0, a1, through, steps) {
  const normalize = (value) => ((value % TAU) + TAU) % TAU;
  const distance = (a, b) => {
    const delta = normalize(a - b);
    return Math.min(delta, TAU - delta);
  };
  const ccw = normalize(a1 - a0);
  const counterClockwise = distance(normalize(a0 + ccw / 2), through) < Math.PI / 2;
  const sweep = counterClockwise ? ccw : -normalize(a0 - a1);
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = a0 + (sweep * index) / steps;
    return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
  });
}

/** 一条有宽度的曲线：两侧偏移 + 两端圆头，返回闭合多边形 */
function stroke(center, half, capSteps = 12) {
  const left = [];
  const right = [];
  const tangentAt = (index) => {
    const before = center[Math.max(0, index - 1)];
    const after = center[Math.min(center.length - 1, index + 1)];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]);
    return [(after[0] - before[0]) / length, (after[1] - before[1]) / length];
  };
  for (let index = 0; index < center.length; index++) {
    const [tx, ty] = tangentAt(index);
    const normal = [-ty, tx];
    left.push([center[index][0] + normal[0] * half, center[index][1] + normal[1] * half]);
    right.push([center[index][0] - normal[0] * half, center[index][1] - normal[1] * half]);
  }

  const first = tangentAt(0);
  const last = tangentAt(center.length - 1);
  const endCap = arc(center.at(-1), half, angleOf([-last[1], last[0]]), angleOf([last[1], -last[0]]), angleOf(last), capSteps);
  const startCap = arc(center[0], half, angleOf([first[1], -first[0]]), angleOf([-first[1], first[0]]), angleOf([-first[0], -first[1]]), capSteps);
  // 两端圆弧的首尾点和两侧边线的端点重合，去掉，免得轮廓上出现长度为 0 的边
  return [...left, ...endCap.slice(1, -1), ...right.reverse(), ...startCap.slice(1, -1)];
}

/** 草地的外轮廓 */
export function groundOutline() {
  return points(superellipse(land.ground, land.squareness));
}

/** 河岸（含河面）。草地按这个轮廓挖出一个洞 */
export function riverBank() {
  return points(stroke(bezier(land.riverCurve, 48), land.bankWidth));
}

/** 河面 */
export function riverWater() {
  return points(stroke(bezier(land.riverCurve, 48), land.riverWidth));
}
