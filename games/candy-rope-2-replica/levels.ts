/**
 * 牵绳取糖2 · 复刻测试关卡表（割绳子2 miniplay 网页版 第 1 章 1-1..1-20）
 *
 * 坐标：全部为 1280×900 横屏截图原始像素（1:1 复刻测试，布局/数量/星位按实机采集）。
 * 数据来源：games/candy-rope-2-replica/analysis/LEVELS-NOTES.md +
 *           analysis/reference/features.json + final/L01..L10.png 核对。
 * 引擎、美术与文案为本项目原创；不复制原版代码 / 美术 / 音频 / 文案 / Logo。
 *
 * 每关 1 个场景（SCENES_PER_LEVEL = 1），每关 3 颗糖星（STARS_PER_LEVEL = 3）。
 * LEVEL_SOLUTIONS 给出每关可重复回放的操作序列（CDP 实测脚本用）。
 */

import { CHAPTER2_LEVELS, CHAPTER2_SOLUTIONS } from './levels-ch2';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface RopeDef {
  readonly ax: number;
  readonly ay: number;
  /** 绳长相对初始距离的倍率（默认 1；>1 表示开局松弛/下垂） */
  readonly slack?: number;
  /** 不可伸长刚性约束绳（1-4 下绳：糖果绕引脚沿圆弧摆荡，而非松弛直落） */
  readonly rigid?: boolean;
}

/** 第 2 章红绳：嘟嘟拉直的绷紧红绳，可作滑轨/挡板（静态线段碰撞） */
export interface RedRopeDef {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  /** 碰撞厚度半径（默认 7） */
  readonly radius?: number;
  /** 切向摩擦（1/s，默认 0.04；2-21 加大让糖果沿红绳慢滑） */
  readonly friction?: number;
  /** 碰撞有效段占整条绳的比例（0~1，默认 1；2-21 右绳碰撞在嘟嘟前收住让糖落到团仔嘴里，绘制仍画满整条） */
  readonly collideUntil?: number;
  /** 拉绳小怪嘟嘟的位置（默认 bx,by） */
  readonly dudu?: Vec2;
  /** 活跃窗口起点（秒，相对 physicsTime；缺省 0） */
  readonly activeFrom?: number;
  /** 活跃窗口终点（秒，相对 physicsTime；缺省 ∞） */
  readonly activeUntil?: number;
}

/** 可移动团仔（坐红绳滑索 / 水中上浮 / 落到平台） */
export interface MouthMotionDef {
  /** 与当前活跃红绳线段做圆-线段碰撞（低摩擦 0.1、低回弹 0.05） */
  readonly supportRedRopes?: boolean;
  /** 关卡有 waterY 时在水中上浮到水面附近 */
  readonly waterFloat?: boolean;
  /** 下落至此高度停住（团仔中心 y = floorY - radius） */
  readonly floorY?: number;
  /** 碰撞半径（默认 44） */
  readonly radius?: number;
}

/** 动态圆木盘（可吊绳 / 浮水 / 被气球吊起 / 被糖果推动） */
export interface LogDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** 连到固定锚点 (ax,ay) 的吊绳（len 缺省为初始距离） */
  readonly rope?: { readonly ax: number; readonly ay: number; readonly len?: number } | null;
  /** 固定不动的圆木盘（只参与碰撞） */
  readonly fixed?: boolean;
  /** 浮于水面附近（需要关卡 waterY） */
  readonly buoyant?: boolean;
  /** 可被库存气球挂上（点击放置气球的目标） */
  readonly balloonable?: boolean;
  /** 与糖果相连的棕绳长度（>0 时在木盘与糖果间绘制吊绳；2-21 木盘吊在糖果下方） */
  readonly candyRope?: number;
  /** 是否与糖果/额外糖果碰撞（默认 true；2-21 固定木盘仅作视觉与吊绳端点） */
  readonly collide?: boolean;
}

/** 白色螺旋桨小飞怪沿折线循环巡逻（仅渲染，不参与物理） */
export interface PatrolDef {
  readonly path: readonly Vec2[];
  readonly speed: number;
  readonly radius?: number;
}

/** 白色圆头螺旋桨升降圆木台（实心圆，参与糖果/额外糖果/日志碰撞） */
export interface MoverDef {
  readonly x: number;
  readonly fromY: number;
  readonly toY: number;
  /** physicsTime >= startAt 起在 duration 秒内从 fromY 平滑移动到 toY */
  readonly startAt: number;
  readonly duration: number;
  readonly radius?: number;
}

export interface LeafDef {
  /** 叶片顶面 / 碰撞折线（世界坐标） */
  readonly points: readonly Vec2[];
  /** 视觉厚度（leaf/bowl 向下，wall 沿 side 方向） */
  readonly thickness?: number;
  /** 每个顶点的实际叶厚（与 points 等长；1-5 左薄右厚月牙草叶，缺省时按 thickness 均匀） */
  readonly thicknessProfile?: readonly number[];
  /** 自定义底缘折线（与 points 首尾相接；1-8 月牙叶的深绿外弧，缺省时按厚度向下挤出） */
  readonly bottomPoints?: readonly Vec2[];
  /** leaf = 普通叶；bowl = 碗形/吊床叶；wall = 竖直叶墙 */
  readonly kind?: 'leaf' | 'bowl' | 'wall';
  /** wall 的厚度方向：-1 向左、1 向右（默认 1） */
  readonly side?: -1 | 1;
  /**
   * wall 倾斜胶囊模式（默认 false）：points 作为胶囊中轴线两端点、thickness 为直径，
   * 不再沿 side 水平挤出（1-6 原版斜叶：上端朝外、下端朝内，外侧气球被兜在叶外侧下方）
   */
  readonly centerline?: boolean;
  /** 是否参与碰撞（默认 true；纯背景叶设 false） */
  readonly collide?: boolean;
  /** 气球专用碰撞通道：collide:false 时仍让气球与该叶碰撞（不影响糖果路径，1-6 顶部小叶） */
  readonly balloonCollide?: boolean;
  /** 渲染种子（叶脉 / 锯齿） */
  readonly seed?: number;
}

/** 可被运动糖果撞倒的动态木板（撞倒后绕底部端点在重力下倾倒成桥） */
export interface PlankKnockdownDef {
  /** 触发撞倒所需的最小法向撞击速度（px/s） */
  readonly minSpeed: number;
  /** 倾倒停住时的最大角度（弧度，从竖直起算；1.69 ≈ 96.8°） */
  readonly maxAngle: number;
  /** 支点端点：1 = x1/y1，2 = x2/y2（默认 2） */
  readonly pivotEnd?: 1 | 2;
  /** 撞击初始角速度系数（ω0 = kick * 撞击速度 / 板长，默认 1.1） */
  readonly kick?: number;
}

export interface PlankDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly thickness?: number;
  /** 左端吊绳引脚；null/缺省表示该端没有绳 */
  readonly leftPeg?: Vec2 | null;
  /** 右端吊绳引脚；null/缺省表示该端没有绳 */
  readonly rightPeg?: Vec2 | null;
  /** 1-8：静置时由两块顶部气球托住（索引指向 balloons）；气球被戳破后木板绕另一端转动 */
  readonly supportBalloons?: readonly [number, number] | null;
  /**
   * 1-7 气球柱托板平衡：木板始终架在左右两列最上层存活气球上，随破球重排/倾斜；
   * 一侧无气球后木板绕另一侧支撑下摆并斜靠底部碗叶。左右为气球索引列表。
   */
  readonly balloonDeck?: { readonly left: readonly number[]; readonly right: readonly number[] } | null;
  /** 固定静态木板/木桩（不参与转动与掉落） */
  readonly fixed?: boolean;
  /** 可被糖果撞倒的木板（1-4 专属） */
  readonly knockdown?: PlankKnockdownDef;
  readonly color?: 'wood' | 'red';
}

export interface BalloonDef {
  readonly x: number;
  readonly y: number;
  readonly radius?: number;
  /**
   * candy = 动态气球，用绳吊着糖果；
   * anchor = 用绳拴在固定引脚/物块上的静态弹性气球（1-8，可戳破）；
   * cover  = 1-9 木墩/木板联动气球（在 covers 里定义）；
   * log    = 用绳吊着 logs[targetLog] 的圆木盘（提供升力）
   */
  readonly attach: 'candy' | 'anchor' | 'cover' | 'log';
  /** attach='log' 时目标圆木盘索引（logs 数组下标） */
  readonly targetLog?: number;
  /** anchor：固定引脚坐标（画绳 + 碰撞绳长） */
  readonly anchor?: Vec2;
  /** candy：气球到糖果的绳长（默认初始距离） */
  readonly rope?: number;
  /** 单个气球净升力覆盖（默认取关卡 balloonLift；2-21 开场气球近中性浮力） */
  readonly lift?: number;
  /** anchor 气球弹性恢复系数（默认取关卡 anchorRest，否则 0.82） */
  readonly rest?: number;
}

/** 静态圆形木靶/圆盘碰撞体（不可切、不可点、不吃绳；参与糖果圆碰撞与反弹摩擦） */
export interface DiscDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** 法向恢复系数（默认 0.35） */
  readonly restitution?: number;
  /** 切向滚动摩擦（1/s，默认 0.35） */
  readonly friction?: number;
}

/** 1-12 动态圆木链：两端固定锚点，中间若干圆木盘由链节约束相连；释放团仔时中间链节断开，两侧半链垂落 */
export interface LogChainDef {
  /** 两端固定锚点（从 anchors[0] 经各圆木盘连到 anchors[1]） */
  readonly anchors: readonly [Vec2, Vec2];
  /** 链上圆木盘初始位置（按锚点 0 → 锚点 1 顺序） */
  readonly logs: readonly Vec2[];
  /** 圆木盘半径（默认 40） */
  readonly radius?: number;
  /** 显式链节长度（缺省按初始相邻节点中心距） */
  readonly link?: number;
}

/** 蓝壶（Blue）吹风机关：点按后朝壶嘴方向吹出一阵风，推动范围内的糖果 */
export interface BlowerDef {
  readonly x: number;
  readonly y: number;
  /** 壶嘴朝向（单位向量，缺省 (1,0)） */
  readonly dirX?: number;
  readonly dirY?: number;
  /** 有效吹程（默认 620） */
  readonly reach?: number;
  /** 风道半宽（默认 150） */
  readonly halfWidth?: number;
  /** 风加速度（默认 3000 px/s²） */
  readonly force?: number;
  /** 单次吹风持续秒数（默认 0.5） */
  readonly duration?: number;
  /** 点按命中半径（默认 56） */
  readonly radius?: number;
}

export interface CoverDef {
  /** 水平木板（盖住吊床） */
  readonly board: {
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly thickness: number;
  };
  /** 压在木板上的圆木墩 */
  readonly log: { readonly x: number; readonly y: number; readonly r: number };
  /** 被点按/糖果碰到就破的红气球 */
  readonly balloon: { readonly x: number; readonly y: number; readonly radius?: number };
  /** 气球到木板右端的绳长 */
  readonly rope: number;
  /** 旧版糖果靠近气球触发戳破半径（1-9 第 40 轮起不再使用，保留兼容） */
  readonly touchRadius?: number;
}

export interface RotoDef {
  /** 携带目标：omNom = 1-10 携带团仔；candy = 1-11 直接抓着糖果沿轨道飞行；carrier = 1-13 点按后沿弧线抓走悬吊圆木 */
  readonly mode?: 'omNom' | 'candy' | 'carrier';
  readonly trackX1: number;
  readonly trackX2: number;
  readonly trackY: number;
  readonly startX: number;
  readonly startDir: 1 | -1;
  readonly speed: number;
  /** Roto 本体中心相对轨道的 y 偏移（-50 → y=470） */
  readonly bodyOffsetY: number;
  /** 团仔相对 Roto 本体中心的偏移（14, 130；omNom 模式必填） */
  readonly omNomDx?: number;
  readonly omNomDy?: number;
  /** 开局团仔站在上叶的锚点（嘴/身体中心；omNom 模式必填） */
  readonly omStart?: Vec2;
  /** 开局等待自动跳扑秒数（默认 2.4） */
  readonly waitSec?: number;
  /** 跳扑动画秒数（默认 0.55） */
  readonly leapSec?: number;
  /** 碗叶里的糖果（团仔落到这里即吃到过关；omNom 模式必填） */
  readonly candy?: Vec2;
  readonly dropRadius?: number;
  /** 糖果模式下被携带糖果相对 Roto 本体中心的偏移（Roto 正下方） */
  readonly candyDx?: number;
  readonly candyDy?: number;
  /** 轨道奶白圆点间距（默认 32；1-11 约 24.5） */
  readonly trackDotGap?: number;
  /** 开局即携带团仔沿轨道巡逻（1-12：跳过 wait/leap，无需 omStart） */
  readonly carryFromStart?: boolean;
  /** 松开时团仔保留的水平速度倍率（默认 0；1-12 取 0.3，接近垂直下落） */
  readonly releaseVxScale?: number;
  /** carrier 模式（1-13）：点按后沿二次贝塞尔弧线 [起点, 控制点, 抓取点] 飞到悬吊圆木 */
  readonly carrierPath?: readonly Vec2[];
  /** 悬吊圆木静止中心（默认 trackY+bodyOffsetY） */
  readonly carrierGrab?: Vec2;
  /** 抓走圆木后 Roto 停靠/盘旋的终点 */
  readonly carrierEnd?: Vec2;
  /** 抓取点到终点的二次贝塞尔控制点 */
  readonly carrierEndCtrl?: Vec2;
  readonly carrierFlySec?: number;
  readonly carrierReturnSec?: number;
  readonly carrierLogRadius?: number;
  /** 被抓走后圆木相对 Roto 本体中心的下垂偏移（默认 50） */
  readonly carrierLogCarryDy?: number;
  /** 顶部两个悬吊锚点（仅渲染） */
  readonly carrierCandyAnchor?: Vec2;
  readonly carrierLogAnchor?: Vec2;
  /** 糖果脱绳瞬间初速度（1-13 向左甩出） */
  readonly carrierReleaseVx?: number;
  readonly carrierReleaseVy?: number;
  /** 弧形轨迹奶白圆点间距（默认 26） */
  readonly carrierDotGap?: number;
}

/** 新机制首次出现的手势引导教程（自动显示，完成后持久化不再自动显示） */
export interface TutorialDef {
  readonly id: 'cut' | 'balloon' | 'spare' | 'item' | 'roto';
  readonly kind: 'cut' | 'tap';
  readonly label: string;
  readonly rope?: number;
  readonly balloon?: number;
  /** start = 进关短暂延迟后显示；spare-ready = 1-7 首次气球破后备用气球可用时显示 */
  readonly trigger?: 'start' | 'spare-ready';
  /** 可选：满足 hint 条件表达式后才显示手势（1-5 等气球贴叶滑到左侧停稳后再提示点按） */
  readonly waitFor?: string;
  /** 可选：道具按钮待点阶段的气泡提示文案（1-8 道具气球教学，原创文案） */
  readonly prompt?: string;
}

/** 1-14 专用：双气球+糖果+双圆木盘悬挂摆动 */
export interface Swing14LogDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** 脱落后停靠点（左圆木落在底部大波浪叶左段；右圆木滚落画面外） */
  readonly rest: Vec2;
}

export interface Swing14Def {
  readonly candyStart: Vec2;
  /** 收完三星后的悬停点（团仔左上方，挂在剩余气球下方） */
  readonly hover: Vec2;
  /** 糖果沿弧线依次经过的控制点（含起点与悬停点） */
  readonly path: readonly Vec2[];
  /** 剩余气球相对糖果的固定偏移 */
  readonly balloonOffset: Vec2;
  /** 第一次点破后沿路径漂移的秒数 */
  readonly pathSec: number;
  readonly logs: readonly Swing14LogDef[];
}

/** 1-15 专用：顶部双锚点悬吊木椅 + 两根可切吊绳 + U 形大叶滑道 */
export interface Cradle15Def {
  readonly anchors: readonly [Vec2, Vec2];
  readonly ropeEnds: readonly [Vec2, Vec2];
  readonly omStart: Vec2;
  readonly board: {
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly thickness: number;
  };
  readonly columns: readonly {
    readonly x: number;
    readonly y1: number;
    readonly y2: number;
    readonly width: number;
  }[];
  /** 切 rope[0] 收 starsForCut[0]（右上星）；切 rope[1] 收 starsForCut[1]（左上星） */
  readonly starsForCut: readonly [number, number];
  readonly midStar: number;
  readonly swingSec: number;
  readonly releaseSec: number;
  readonly rideSec: number;
  /** 第二刀后团仔释放路径的固定航点（中下星、U 叶落点） */
  readonly releasePath: readonly Vec2[];
  /** 落到 U 叶后沿叶底滑到糖果的航点 */
  readonly ridePath: readonly Vec2[];
  /** 碎木/铰链落点（板、左柱、右柱、左铰链、右铰链） */
  readonly debrisRest: readonly { readonly x: number; readonly y: number; readonly rot: number }[];
}

export interface LevelDef {
  readonly id: number;
  /** 关卡编号 "1-1".."1-10" */
  readonly code: string;
  readonly chapter: number;
  readonly index: number;
  readonly name: string;
  readonly hint: string;
  /** 首次出现的新机制手势教程（最多自动取第一条未掌握的） */
  readonly tutorials?: readonly TutorialDef[];
  readonly candy: Vec2;
  readonly ropes: readonly RopeDef[];
  readonly stars: readonly Vec2[];
  readonly mouth: Vec2;
  /** 吃糖判定半径（默认 54；1-10 为团仔落点半径） */
  readonly mouthRadius?: number;
  /** 糖星拾取半径（默认 46；个别关卡按下落路径放宽） */
  readonly starRadius?: number;
  readonly leaves?: readonly LeafDef[];
  readonly planks?: readonly PlankDef[];
  readonly balloons?: readonly BalloonDef[];
  readonly covers?: readonly CoverDef[];
  /** 静态圆盘木靶阵列（1-13/1-14 复用；1-12 第 46 轮改为动态圆木链后不再使用） */
  readonly discs?: readonly DiscDef[];
  /** 1-14 专用：双气球+糖果+双圆木盘悬挂摆动 */
  readonly swing14?: Swing14Def;
  /** 1-15 专用：双锚点悬吊木椅 + 可切吊绳 + U 形叶滑道 */
  readonly cradle15?: Cradle15Def;
  /** 1-12 动态圆木链（两端锚点 + 圆木盘链节） */
  readonly logChains?: readonly LogChainDef[];
  /** 糖果固定在碗内不参与重力/碰撞（1-12：糖果只是目标，由团仔落点判定吃糖） */
  readonly staticCandy?: boolean;
  readonly blowers?: readonly BlowerDef[];
  readonly roto?: RotoDef | null;
  /** 1-7：每局 1 个备用气球（点 HUD 气球按钮或点糖果挂上） */
  readonly spareBalloon?: boolean;
  /** 糖果空气阻尼（默认 0.08；1-7 加大让气球摆动衰减） */
  readonly airDamping?: number;
  /** 绳最大拉伸倍率（默认 1；1-9 弹性绳 1.6） */
  readonly ropeStretch?: number;
  /** 绳刚度倍率（默认 1） */
  readonly ropeStiffness?: number;
  /** 绳吊木板重力角加速度倍率（默认 1；1-13 悬吊斜板摆开让出三星通道） */
  readonly plankAccelScale?: number;
  /** 气球净升力加速度（作用在 0.3 质量的气球上；默认 7600） */
  readonly balloonLift?: number;
  /** 动态气球空气阻尼（1/s，默认 0.12；1-6 加大以贴合原版爬叶/单摆节奏） */
  readonly balloonDamping?: number;
  /** 气球贴叶滑动时的切向摩擦（1/s，默认 0；1-5 草叶让气球沿叶缓滑并停在叶拱顶） */
  readonly balloonLeafFriction?: number;
  /** 气球是否与叶片/木板碰撞（默认 true；1-7 关闭以保持既有 3★ 路径，仅做气球互撞） */
  readonly balloonCollideLeaves?: boolean;
  /** 气球与叶片/叶墙碰撞的有效半径倍率（默认 1；1-8 用 0.6 模拟软气球压墙，避免初始硬推跳变） */
  readonly balloonLeafRadiusScale?: number;
  /** 气球之间是否互撞（默认 true；1-14 双气球初始重叠且轨迹敏感，关闭以保持既有 3★ 解法） */
  readonly balloonPairCollide?: boolean;
  /** 叶片滚动摩擦（1/s，默认 0.4；1-3 用 0.8 让糖果停在团仔嘴边） */
  readonly leafFriction?: number;
  /** 锚定气球（1-8）弹性恢复系数（默认 0.82；1-8 用 2.0 让糖果从左侧气球弹起吃到右上两颗星） */
  readonly anchorRest?: number;
  /** 动态气球质量（默认 0.3；越大绳子约束越偏向拉动糖果，用于 1-6 横向导向） */
  readonly balloonMass?: number;
  /** 切悬吊板绳时同步释放的初始约束绳（1-15 补齐原版限位绳，空载保持静止） */
  readonly releaseRopesOnPlankCut?: readonly {
    readonly plank: number;
    readonly side: 'left' | 'right';
    readonly ropes: readonly number[];
    /** 物理时间延迟（秒，默认 0；1-13 用固定延迟消除输入延迟对摆幅的影响） */
    readonly delay?: number;
  }[];
  /** 第 2 章：红绳滑轨/挡板（静态线段碰撞，带嘟嘟外观） */
  readonly redRopes?: readonly RedRopeDef[];
  /** 第 2 章：四叶草收集物（仅收集展示，不计入糖星与过关） */
  readonly clovers?: readonly Vec2[];
  /** 第 2 章：可移动团仔（坐红绳 / 水中上浮 / 平台） */
  readonly mouthMotion?: MouthMotionDef;
  /** 第 2 章：动态圆木盘 */
  readonly logs?: readonly LogDef[];
  /** 库存气球数量（未设置且非 spareBalloon 时默认 3；99 表示 ∞；每次尝试重置） */
  readonly inventoryBalloons?: number;
  /** 库存魔法手数量（默认 1；99 表示 ∞；每次尝试重置） */
  readonly inventoryHands?: number;
  /** 库存时间冻结数量（默认 1；99 表示 ∞；每次尝试重置） */
  readonly inventoryFreezes?: number;
  /** 第 2 章：白色虚线圈气球位提示（纯视觉） */
  readonly balloonHints?: readonly Vec2[];
  /** 第 2 章：额外糖果初始位置（2-22 多糖果下落） */
  readonly extraCandies?: readonly Vec2[];
  /** 第 2 章：库存漩涡糖数量（未设置时默认 1；99 表示 ∞；每次尝试重置） */
  readonly inventoryCandies?: number;
  /** 第 2 章：投放额外糖果的出生点（默认 640,90） */
  readonly candySpawn?: Vec2;
  /** 第 2 章：螺旋桨小飞怪折线巡逻（仅渲染） */
  readonly patrols?: readonly PatrolDef[];
  /** 第 2 章：螺旋桨升降圆木台 */
  readonly movers?: readonly MoverDef[];
  /** 第 2 章：水面高度 y；水面以下受浮力与强阻尼 */
  readonly waterY?: number;
  /** 水中净上浮加速度（默认 3200，扣除重力 1800 后净上浮 1400） */
  readonly waterBuoyancy?: number;
  /** 水中阻尼（默认 2.2，覆盖空气阻尼） */
  readonly waterDrag?: number;
  /** 双绳初始静力平衡保持：首次输入前冻结糖果，避免弹簧求解器在刚性绳切向重力下自走（1-11） */
  readonly holdUntilFirstCut?: boolean;
  /** 开场初速度（px/s）：同时施加给糖果与随糖果漂浮的气球（2-21 开场被木盘牵带左移） */
  readonly initialVelocity?: Vec2;
}

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 900;
export const GROUND_Y = 900;

/** 每关场景数（1 个场景 = 整关） */
export const SCENES_PER_LEVEL = 1;
/** 每关糖星数 */
export const STARS_PER_LEVEL = 3;
/** 全部关卡数 */
export const LEVEL_COUNT = 48;
export const TOTAL_LEVELS = LEVEL_COUNT;
export const LEVELS_PER_CHAPTER = LEVEL_COUNT;

export const LEVELS: readonly LevelDef[] = [
  // ---------------------------------------------------------------- 1-1
  {
    id: 1,
    code: '1-1',
    chapter: 1,
    index: 1,
    name: '复刻 1-1',
    hint: '划过顶部的绳子，让糖果竖直落进团仔嘴里。',
    tutorials: [{ id: 'cut', kind: 'cut', rope: 0, label: '划过绳子' }],
    candy: { x: 717, y: 281 },
    ropes: [{ ax: 712, ay: 78, slack: 1 }],
    stars: [
      { x: 716, y: 365 },
      { x: 719, y: 446 },
      { x: 718, y: 522 },
    ],
    mouth: { x: 718, y: 650 },
    mouthRadius: 56,
    leaves: [
      {
        points: [
          { x: 600, y: 690 },
          { x: 650, y: 716 },
          { x: 718, y: 726 },
          { x: 780, y: 712 },
          { x: 800, y: 688 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 11,
      },
      {
        points: [
          { x: 380, y: 724 },
          { x: 440, y: 712 },
          { x: 500, y: 720 },
          { x: 540, y: 736 },
        ],
        thickness: 22,
        kind: 'leaf',
        seed: 12,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-2
  {
    id: 2,
    code: '1-2',
    chapter: 1,
    index: 2,
    name: '复刻 1-2',
    hint: '先切左上绳让糖果沿斜叶滑下，再切右绳让它沿大叶滚进嘴里。',
    candy: { x: 613, y: 326 },
    ropes: [
      { ax: 455, ay: 130, slack: 1 },
      { ax: 870, ay: 333, slack: 0.92 },
    ],
    stars: [
      { x: 801, y: 583 },
      { x: 587, y: 657 },
      { x: 763, y: 417 },
    ],
    mouth: { x: 486, y: 650 },
    mouthRadius: 58,
    starRadius: 56,
    leaves: [
      {
        points: [
          { x: 490, y: 352 },
          { x: 560, y: 344 },
          { x: 593, y: 344 },
          { x: 660, y: 372 },
          { x: 720, y: 410 },
          { x: 780, y: 440 },
        ],
        thickness: 26,
        kind: 'leaf',
        seed: 21,
      },
      {
        points: [
          { x: 457, y: 662 },
          { x: 520, y: 674 },
          { x: 600, y: 682 },
          { x: 680, y: 690 },
          { x: 760, y: 674 },
          { x: 840, y: 644 },
          { x: 905, y: 610 },
        ],
        thickness: 34,
        kind: 'bowl',
        seed: 22,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-3
  {
    id: 3,
    code: '1-3',
    chapter: 1,
    index: 3,
    name: '复刻 1-3',
    hint: '先切顶部木板右侧绳让糖果滚到下方木板，再切下方木板左侧绳。',
    candy: { x: 481, y: 272 },
    ropes: [],
    stars: [
      { x: 652, y: 366 },
      { x: 833, y: 531 },
      { x: 662, y: 635 },
    ],
    mouth: { x: 560, y: 628 },
    mouthRadius: 74,
    starRadius: 68,
    leafFriction: 0.5,
    leaves: [
      {
        // 中部斜叶：左高右低，糖果落在上面会向右滚落到下方木板
        points: [
          { x: 500, y: 420 },
          { x: 560, y: 428 },
          { x: 620, y: 437 },
          { x: 680, y: 446 },
          { x: 733, y: 462 },
        ],
        thickness: 28,
        kind: 'leaf',
        seed: 31,
      },
      {
        // 底部碗叶：中间低，糖果落入后向左滚过团仔嘴
        points: [
          { x: 512, y: 700 },
          { x: 560, y: 712 },
          { x: 600, y: 720 },
          { x: 640, y: 724 },
          { x: 690, y: 724 },
          { x: 740, y: 714 },
          { x: 790, y: 700 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 33,
      },
    ],
    planks: [
      {
        x1: 378,
        y1: 318,
        x2: 588,
        y2: 318,
        thickness: 34,
        leftPeg: { x: 386, y: 160 },
        rightPeg: { x: 573, y: 160 },
        color: 'wood',
      },
      {
        x1: 707,
        y1: 588,
        x2: 915,
        y2: 588,
        thickness: 26,
        leftPeg: { x: 713, y: 437 },
        rightPeg: { x: 903, y: 437 },
        color: 'wood',
      },
    ],
  },

  // ---------------------------------------------------------------- 1-4
  {
    id: 4,
    code: '1-4',
    chapter: 1,
    index: 4,
    name: '复刻 1-4',
    hint: '切上绳和左绳，让糖果绕下绳摆过去撞倒木板；木板搭成桥后切下绳，糖果沿木板滚进团仔嘴里。',
    candy: { x: 608, y: 242 },
    ropes: [
      { ax: 616, ay: 70, slack: 1 },
      { ax: 443, ay: 226, slack: 1 },
      // 下绳为不可伸长约束，使糖果绕 (613,403) 沿圆弧摆下而非松弛直落
      { ax: 613, ay: 403, rigid: true },
    ],
    stars: [
      { x: 535, y: 428 },
      { x: 435, y: 426 },
      { x: 658, y: 682 },
    ],
    mouth: { x: 845, y: 700 },
    mouthRadius: 58,
    // 自然重力与空气阻尼；星半径覆盖摆弧上 (535,428) 的 79px 距离
    starRadius: 86,
    leaves: [
      {
        points: [
          { x: 448, y: 752 },
          { x: 500, y: 748 },
          { x: 560, y: 752 },
          { x: 624, y: 764 },
        ],
        thickness: 26,
        kind: 'leaf',
        seed: 41,
      },
      {
        points: [
          { x: 690, y: 772 },
          { x: 760, y: 784 },
          { x: 845, y: 786 },
          { x: 904, y: 764 },
        ],
        thickness: 34,
        kind: 'bowl',
        seed: 43,
      },
    ],
    planks: [
      {
        x1: 536,
        y1: 481,
        x2: 536,
        y2: 739,
        thickness: 32,
        fixed: false,
        color: 'wood',
        knockdown: { minSpeed: 180, maxAngle: 1.69, pivotEnd: 2, kick: 1.1 },
      },
    ],
  },

  // ---------------------------------------------------------------- 1-5
  {
    id: 5,
    code: '1-5',
    chapter: 1,
    index: 5,
    name: '复刻 1-5',
    hint: '看准气球顺着草叶滑到左侧停稳的位置，让糖果穿过三颗星落进团仔嘴里。',
    tutorials: [
      {
        id: 'balloon',
        kind: 'tap',
        balloon: 0,
        label: '',
        waitFor:
          's.balloons[0] && s.balloons[0].alive && s.balloons[0].x <= 610 && Math.abs(s.balloons[0].vx) < 30 && Math.abs(s.balloons[0].vy) < 30',
      },
    ],
    candy: { x: 753, y: 575 },
    ropes: [],
    stars: [
      { x: 589, y: 429 },
      { x: 672, y: 508 },
      { x: 588, y: 587 },
    ],
    mouth: { x: 568, y: 690 },
    mouthRadius: 58,
    // 糖果从左侧落下 x≈590，第二颗星在 (672,508)，水平差约 80px，保留本关放宽拾取半径。
    starRadius: 74,
    balloonLift: 7000,
    balloonLeafFriction: 4.0,
    leaves: [
      {
        // 原版 1-5 月牙草叶：顶缘左低→中拱→右下垂，左薄右厚（按攻略录屏 1P 90s 轮廓逐点测量）
        points: [
          { x: 486, y: 209 },
          { x: 502, y: 189 },
          { x: 517, y: 177 },
          { x: 546, y: 159 },
          { x: 575, y: 147 },
          { x: 590, y: 143 },
          { x: 605, y: 140 },
          { x: 634, y: 133 },
          { x: 664, y: 134 },
          { x: 693, y: 137 },
          { x: 723, y: 143 },
          { x: 752, y: 152 },
          { x: 782, y: 163 },
          { x: 811, y: 181 },
          { x: 840, y: 208 },
          { x: 860, y: 230 },
          { x: 872, y: 255 },
        ],
        thickness: 120,
        thicknessProfile: [2, 23, 34, 41, 40, 41, 47, 57, 69, 82, 97, 116, 140, 155, 131, 92, 45],
        kind: 'leaf',
        collide: true,
        seed: 51,
      },
      {
        points: [
          { x: 488, y: 760 },
          { x: 540, y: 744 },
          { x: 600, y: 750 },
          { x: 660, y: 768 },
          { x: 704, y: 790 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 52,
      },
    ],
    balloons: [{ x: 754, y: 450, radius: 36, attach: 'candy', rope: 125 }],
  },

  // ---------------------------------------------------------------- 1-6
  {
    id: 6,
    code: '1-6',
    chapter: 1,
    index: 6,
    name: '复刻 1-6',
    hint: '切底绳让三只气球托起糖果：中气球进夹口、外气球被斜叶兜在外侧；先戳破右侧气球，左气球会沿斜叶外缘绕到顶部小叶左侧，带糖果收左星和顶星；再戳破左气球，糖果借中气球绳摆过去收右星；最后戳破中气球让糖果落进碗叶滚进团仔嘴。',
    holdUntilFirstCut: true,
    candy: { x: 644, y: 732 },
    ropes: [{ ax: 639, ay: 860, slack: 1 }],
    stars: [
      { x: 645, y: 125 },
      { x: 546, y: 331 },
      { x: 736, y: 334 },
    ],
    mouth: { x: 840, y: 816 },
    mouthRadius: 64,
    starRadius: 68,
    // 原版 1-6 节奏：切绳 ~1.2s 到稳态、破右后左球沿叶爬升 ~2s、总通关 ~13s
    balloonLift: 3000,
    balloonMass: 1,
    balloonDamping: 9,
    leaves: [
      {
        points: [
          { x: 570, y: 200 },
          { x: 620, y: 170 },
          { x: 660, y: 168 },
          { x: 700, y: 186 },
          { x: 705, y: 230 },
        ],
        thickness: 56,
        kind: 'leaf',
        collide: true,
        balloonCollide: true,
        seed: 61,
      },
      {
        // 原版斜叶（按 L06.png 暗叶轮廓拟合的双胶囊）：上端朝外、下端朝内，外气球被兜在外侧下方
        points: [
          { x: 534, y: 436 },
          { x: 582, y: 495 },
        ],
        thickness: 59,
        kind: 'wall',
        side: -1,
        centerline: true,
        seed: 63,
      },
      {
        points: [
          { x: 561, y: 452 },
          { x: 564, y: 467 },
        ],
        thickness: 82,
        kind: 'wall',
        side: -1,
        centerline: true,
        seed: 63,
      },
      {
        points: [
          { x: 768, y: 437 },
          { x: 738, y: 486 },
        ],
        thickness: 51,
        kind: 'wall',
        side: 1,
        centerline: true,
        seed: 64,
      },
      {
        points: [
          { x: 726, y: 445 },
          { x: 713, y: 508 },
        ],
        thickness: 45,
        kind: 'wall',
        side: 1,
        centerline: true,
        seed: 64,
      },
      {
        // 底部大碗叶：低点在团仔嘴下方 (840,838)，糖果落在碗里会滚向团仔
        points: [
          { x: 528, y: 800 },
          { x: 600, y: 822 },
          { x: 680, y: 838 },
          { x: 760, y: 848 },
          { x: 840, y: 848 },
          { x: 905, y: 832 },
          { x: 950, y: 806 },
        ],
        thickness: 36,
        kind: 'bowl',
        seed: 62,
      },
    ],
    balloons: [
      { x: 573, y: 583, radius: 40, attach: 'candy', rope: 156 },
      { x: 644, y: 608, radius: 40, attach: 'candy', rope: 124 },
      { x: 716, y: 584, radius: 40, attach: 'candy', rope: 160 },
    ],
  },

  // ---------------------------------------------------------------- 1-7
  {
    id: 7,
    code: '1-7',
    chapter: 1,
    index: 7,
    name: '复刻 1-7',
    hint: '戳破两侧的气球让木板倾斜，引导糖果滚过三颗星，最后从右端落入团仔嘴里。',
    candy: { x: 611, y: 145 },
    ropes: [],
    stars: [
      { x: 677, y: 236 },
      { x: 546, y: 318 },
      { x: 723, y: 381 },
    ],
    mouth: { x: 830, y: 750 },
    mouthRadius: 82,
    starRadius: 58,
    leafFriction: 0.12,
    balloonLeafRadiusScale: 0.6,
    leaves: [
      {
        points: [
          { x: 452, y: 160 },
          { x: 452, y: 670 },
        ],
        thickness: 100,
        kind: 'wall',
        side: -1,
        seed: 81,
      },
      {
        points: [
          { x: 818, y: 160 },
          { x: 818, y: 670 },
        ],
        thickness: 105,
        kind: 'wall',
        side: 1,
        seed: 82,
      },
      {
        points: [
          { x: 528, y: 830 },
          { x: 580, y: 812 },
          { x: 620, y: 807 },
          { x: 680, y: 804 },
          { x: 740, y: 803 },
          { x: 800, y: 804 },
          { x: 860, y: 806 },
          { x: 900, y: 808 },
          { x: 940, y: 818 },
        ],
        thickness: 36,
        kind: 'bowl',
        seed: 83,
      },
    ],
    planks: [
      {
        x1: 440,
        y1: 185,
        x2: 812,
        y2: 185,
        thickness: 26,
        leftPeg: null,
        rightPeg: null,
        balloonDeck: { left: [0, 2, 4, 6], right: [1, 3, 5, 7] },
        color: 'wood',
      },
    ],
    balloons: [
      { x: 477, y: 238, radius: 40, attach: 'anchor', anchor: { x: 385, y: 365 } },
      { x: 788, y: 238, radius: 40, attach: 'anchor', anchor: { x: 884, y: 358 } },
      { x: 477, y: 328, radius: 40, attach: 'anchor', anchor: { x: 389, y: 459 } },
      { x: 788, y: 326, radius: 40, attach: 'anchor', anchor: { x: 891, y: 462 } },
      { x: 482, y: 422, radius: 40, attach: 'anchor', anchor: { x: 387, y: 556 } },
      { x: 787, y: 410, radius: 40, attach: 'anchor', anchor: { x: 884, y: 545 } },
      { x: 491, y: 521, radius: 40, attach: 'anchor', anchor: { x: 395, y: 641 } },
      { x: 783, y: 498, radius: 40, attach: 'anchor', anchor: { x: 877, y: 618 } },
    ],
  },

  // ---------------------------------------------------------------- 1-8
  {
    id: 8,
    code: '1-8',
    chapter: 1,
    index: 8,
    name: '复刻 1-8',
    hint: '先切右下绳让内置气球把糖果吊到上叶蓝环正上方收顶星并戳破；糖果落到厚叶滚到左端后，点底部「气球」道具再点糖果，用道具气球把糖果吊起收中星；再戳破气球、切上绳让糖果滚落进团仔嘴。',
    tutorials: [
      {
        id: 'item',
        kind: 'tap',
        label: '点按糖果挂上气球',
        prompt: '用气球道具把糖果吊起来！',
        waitFor:
          "!s.stars[1].collected && s.inventoryBalloons > 0 && !s.balloons.some(b => b.attach === 'candy' && b.alive) && !s.balloons.some(b => b.attach === 'spare' && b.alive) && s.candy.x <= 640 && s.candy.y >= 400 && s.candy.y <= 500 && Math.abs(s.candy.vx) < 90 && Math.abs(s.candy.vy) < 90",
      },
    ],
    candy: { x: 850, y: 532 },
    ropes: [
      // rope0：上叶蓝环，自然长度≈210（初始松弛；摆到蓝环正上方时糖果≈(738,277)）
      { ax: 738, ay: 490, slack: 1.7556 },
      // rope1：右下蓝环，初始竖直拉直（长度≈191）
      { ax: 849, ay: 723, slack: 1 },
    ],
    stars: [
      { x: 726, y: 277 },
      // 中左星 B 回到原版位置：在厚叶滚道上方约 70 单位，正常滚叶碰不到；道具气球沿 rope0 圆弧吊起糖果时经过
      { x: 568, y: 378 },
      { x: 435, y: 616 },
    ],
    mouth: { x: 422, y: 745 },
    mouthRadius: 80,
    // 收星判定保持接触半径（默认 46）
    starRadius: 46,
    // 原版 1-8 道具教学：底部/右下显示 9 个道具气球
    inventoryBalloons: 9,
    // 原版节奏：切下绳后上升+摆弧约 2.5–3.5s 稳定，破球滚叶约 1.5s，切上绳落嘴约 0.8s
    balloonLift: 8000,
    airDamping: 1.4,
    balloonDamping: 1.4,
    balloonLeafRadiusScale: 0.8,
    leafFriction: 0.4,
    leaves: [
      {
        // 上叶厚叶平台：顶面左低右高（约 12°），糖果落在上面向左滚；左尖薄、中右厚、右尖薄
        points: [
          { x: 499, y: 490 },
          { x: 521, y: 480 },
          { x: 543, y: 477 },
          { x: 565, y: 474 },
          { x: 587, y: 471 },
          { x: 609, y: 468 },
          { x: 631, y: 465 },
          { x: 653, y: 460 },
          { x: 676, y: 454 },
          { x: 698, y: 449 },
          { x: 720, y: 443 },
          { x: 742, y: 438 },
          { x: 764, y: 433 },
          { x: 786, y: 427 },
          { x: 808, y: 429 },
          { x: 822, y: 435 },
        ],
        thickness: 120,
        thicknessProfile: [6, 36, 55, 71, 85, 94, 107, 113, 117, 118, 117, 110, 104, 79, 39, 5],
        kind: 'leaf',
        seed: 85,
      },
      {
        // 下叶月牙（团仔座位）：points 为凹形内弧/上表面，bottomPoints 为深绿外弧；整体右移 14 让左端落糖滑入凹窝
        points: [
          { x: 380.8, y: 781.3 },
          { x: 393.4, y: 775.0 },
          { x: 420.2, y: 773.4 },
          { x: 451.7, y: 779.7 },
          { x: 483.2, y: 778.1 },
          { x: 503.6, y: 762.4 },
          { x: 517.8, y: 723.0 },
          { x: 530.4, y: 667.9 },
          { x: 539.9, y: 612.8 },
        ],
        bottomPoints: [
          { x: 380.8, y: 781.3 },
          { x: 401.3, y: 801.8 },
          { x: 432.8, y: 825.4 },
          { x: 472.1, y: 844.3 },
          { x: 511.5, y: 852.2 },
          { x: 550.9, y: 849.0 },
          { x: 590.3, y: 833.3 },
          { x: 610.7, y: 801.8 },
          { x: 618.6, y: 770.3 },
          { x: 606.0, y: 723.0 },
          { x: 587.1, y: 675.8 },
          { x: 558.8, y: 636.4 },
          { x: 539.9, y: 612.8 },
        ],
        thickness: 120,
        kind: 'leaf',
        seed: 86,
      },
    ],
    balloons: [{ x: 855, y: 413, radius: 38, attach: 'candy', rope: 120 }],
  },

  // ---------------------------------------------------------------- 1-9
  {
    id: 9,
    code: '1-9',
    chapter: 1,
    index: 9,
    name: '复刻 1-9',
    hint: '切掉上方两根绳，让糖果摆荡撞落木板上的圆木墩；气球拉起木板露出团仔后，再切左中绳让糖果落进团仔嘴里。',
    candy: { x: 802, y: 249 },
    ropes: [
      { ax: 630, ay: 92, slack: 1 },
      { ax: 815, ay: 92, slack: 1 },
      { ax: 627, ay: 251, slack: 1 },
    ],
    stars: [
      { x: 810, y: 454 },
      { x: 566, y: 588 },
      { x: 474, y: 267 },
    ],
    mouth: { x: 568, y: 728 },
    mouthRadius: 72,
    starRadius: 76,
    ropeStretch: 1.6,
    // 弹性绳：k = 180 * 0.25 ≈ 45，释放后糖果先近乎竖直下落到星 (810,454) 附近再被绳拉回左摆
    ropeStiffness: 0.3,
    leaves: [
      {
        points: [
          { x: 704, y: 690 },
          { x: 700, y: 760 },
          { x: 672, y: 798 },
          { x: 600, y: 814 },
          { x: 520, y: 812 },
          { x: 456, y: 790 },
          { x: 438, y: 750 },
        ],
        thickness: 34,
        kind: 'bowl',
        seed: 91,
      },
    ],
    covers: [
      {
        board: { x1: 483, y1: 638, x2: 691, y2: 638, thickness: 24 },
        log: { x: 660, y: 554, r: 56 },
        balloon: { x: 690, y: 398, radius: 40 },
        rope: 190,
        touchRadius: 78,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-10
  {
    id: 10,
    code: '1-10',
    chapter: 1,
    index: 10,
    name: '复刻 1-10',
    hint: '团仔会自动跳上 Roto 并随它沿轨道飞过三颗星；等飞到右侧碗叶正上方时，点按 Roto 或团仔把它丢进碗里吃糖。',
    tutorials: [
      {
        id: 'roto',
        kind: 'tap',
        label: '点按 Roto 松开团仔',
        waitFor: 's.roto && s.roto.carrying && !s.roto.omFalling',
      },
    ],
    candy: { x: 764, y: 768 },
    ropes: [],
    stars: [
      { x: 551, y: 613 },
      { x: 657, y: 613 },
      { x: 764, y: 613 },
    ],
    mouth: { x: 764, y: 768 },
    mouthRadius: 48,
    starRadius: 46,
    leaves: [
      {
        points: [
          { x: 625, y: 280 },
          { x: 680, y: 240 },
          { x: 750, y: 220 },
          { x: 820, y: 230 },
          { x: 875, y: 260 },
          { x: 895, y: 300 },
        ],
        thickness: 50,
        kind: 'leaf',
        collide: false,
        seed: 101,
      },
      {
        points: [
          { x: 605, y: 792 },
          { x: 660, y: 806 },
          { x: 710, y: 812 },
          { x: 757, y: 812 },
          { x: 820, y: 806 },
          { x: 875, y: 790 },
          { x: 915, y: 770 },
        ],
        thickness: 38,
        kind: 'bowl',
        seed: 102,
      },
    ],
    roto: {
      trackX1: 450,
      trackX2: 750,
      trackY: 516,
      startX: 450,
      startDir: 1,
      speed: 90,
      bodyOffsetY: 0,
      omNomDx: 14,
      omNomDy: 104,
      omStart: { x: 760, y: 132 },
      waitSec: 2.4,
      leapSec: 0.7,
      candy: { x: 764, y: 768 },
      dropRadius: 48,
    },
  },

  // ---------------------------------------------------------------- 1-11
  {
    id: 11,
    code: '1-11',
    chapter: 1,
    index: 11,
    name: '复刻 1-11',
    hint: '小飞侠会抓着糖果沿圆点轨道来回飞：先划断上绳，顺路收下中间星后，在右侧点按它松开糖果，让糖果只绕下钉摆到左边收星，再切下绳把糖果荡进团仔嘴里。',
    candy: { x: 518, y: 269 },
    ropes: [
      { ax: 653, ay: 112, slack: 1.05 },
      { ax: 654, ay: 459, slack: 1 },
    ],
    roto: {
      mode: 'candy',
      trackX1: 490,
      trackX2: 828,
      trackY: 224,
      startX: 490,
      startDir: 1,
      speed: 90,
      bodyOffsetY: 0,
      candyDx: 0,
      candyDy: 55,
      trackDotGap: 24.5,
    },
    stars: [
      { x: 648, y: 381 },
      { x: 443, y: 502 },
      { x: 572, y: 708 },
    ],
    mouth: { x: 736, y: 750 },
    mouthRadius: 120,
    starRadius: 105,
    airDamping: 0.02,
    ropeStiffness: 8,
    ropeStretch: 2.5,
    leafFriction: 1.2,
    leaves: [
      {
        points: [
          { x: 550, y: 832 },
          { x: 605, y: 794 },
          { x: 736, y: 758 },
          { x: 804, y: 805 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 111,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-12
  {
    id: 12,
    code: '1-12',
    chapter: 1,
    index: 12,
    name: '复刻 1-12',
    hint: '小飞侠带着团仔沿顶部圆点轨道巡逻。点按它松开团仔，两条圆木链会断开向两侧垂落让出通道，团仔穿过三颗星落进碗里吃糖。',
    candy: { x: 693, y: 779 },
    ropes: [],
    stars: [
      { x: 645, y: 334 },
      { x: 649, y: 518 },
      { x: 650, y: 608 },
    ],
    mouth: { x: 693, y: 779 },
    mouthRadius: 96,
    starRadius: 100,
    airDamping: 0.05,
    leafFriction: 10,
    staticCandy: true,
    logChains: [
      {
        anchors: [
          { x: 399, y: 276 },
          { x: 871, y: 274 },
        ],
        logs: [
          { x: 515, y: 382 },
          { x: 640, y: 428 },
          { x: 758, y: 377 },
        ],
        radius: 40,
      },
      {
        anchors: [
          { x: 407, y: 545 },
          { x: 874, y: 543 },
        ],
        logs: [
          { x: 519, y: 649 },
          { x: 640, y: 695 },
          { x: 761, y: 644 },
        ],
        radius: 40,
      },
    ],
    leaves: [
      {
        points: [
          { x: 452, y: 756 },
          { x: 520, y: 800 },
          { x: 612, y: 826 },
          { x: 700, y: 822 },
          { x: 806, y: 788 },
          { x: 872, y: 750 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 121,
      },
    ],
    roto: {
      mode: 'omNom',
      carryFromStart: true,
      trackX1: 500,
      trackX2: 830,
      trackY: 140,
      startX: 515,
      startDir: 1,
      speed: 90,
      bodyOffsetY: -15,
      omNomDx: 0,
      omNomDy: 77,
      candy: { x: 693, y: 779 },
      dropRadius: 96,
      releaseVxScale: 0.3,
    },
  },

  // ---------------------------------------------------------------- 1-13
  {
    id: 13,
    code: '1-13',
    chapter: 1,
    index: 13,
    name: '复刻 1-13',
    hint: '点按小飞侠，让它抓走圆木，糖果会顺着叶片滚进团仔嘴里。',
    candy: { x: 699, y: 254 },
    ropes: [],
    stars: [
      { x: 592, y: 269 },
      { x: 426, y: 544 },
      { x: 617, y: 694 },
    ],
    mouth: { x: 850, y: 790 },
    mouthRadius: 100,
    starRadius: 108,
    airDamping: 0.08,
    leafFriction: 0.6,
    leaves: [
      {
        // 中央大斜叶（供糖果滚落；左上端略让开糖果飞行路径）
        points: [
          { x: 585, y: 405 },
          { x: 670, y: 500 },
          { x: 760, y: 630 },
        ],
        thickness: 36,
        kind: 'leaf',
        seed: 131,
      },
      {
        // 左下小叶：承接糖果并向右下引导
        points: [
          { x: 355, y: 570 },
          { x: 425, y: 630 },
          { x: 500, y: 690 },
        ],
        thickness: 30,
        kind: 'leaf',
        seed: 132,
      },
      {
        // 底部小叶：经过第三颗星 (617,694)
        points: [
          { x: 500, y: 695 },
          { x: 600, y: 730 },
          { x: 680, y: 760 },
        ],
        thickness: 28,
        kind: 'leaf',
        seed: 133,
      },
      {
        // 右下碗叶：团仔在 (850,790) 张嘴接糖
        points: [
          { x: 700, y: 770 },
          { x: 800, y: 835 },
          { x: 890, y: 900 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 134,
      },
    ],
    roto: {
      mode: 'carrier',
      trackX1: 833,
      trackX2: 833,
      trackY: 568,
      startX: 833,
      startDir: 1,
      speed: 0,
      bodyOffsetY: 0,
      candy: { x: 699, y: 254 },
      dropRadius: 100,
      carrierPath: [
        { x: 833, y: 568 },
        { x: 690, y: 380 },
        { x: 842, y: 206 },
      ],
      carrierGrab: { x: 842, y: 256 },
      carrierEnd: { x: 420, y: 120 },
      carrierEndCtrl: { x: 600, y: 150 },
      carrierFlySec: 0.9,
      carrierReturnSec: 0.8,
      carrierLogRadius: 44,
      carrierLogCarryDy: 50,
      carrierCandyAnchor: { x: 697, y: 98 },
      carrierLogAnchor: { x: 841, y: 94 },
      carrierReleaseVx: -450,
      carrierReleaseVy: 0,
      carrierDotGap: 26,
    },
  },

  // ---------------------------------------------------------------- 1-14
  {
    id: 14,
    code: '1-14',
    chapter: 1,
    index: 14,
    name: '复刻 1-14',
    hint: '先点破一只红气球，让糖果和剩下的气球荡过三颗星；再点破另一只红气球，让糖果落进团仔嘴里。',
    candy: { x: 810, y: 315 },
    ropes: [],
    stars: [
      { x: 552, y: 420 },
      { x: 632, y: 520 },
      { x: 692, y: 562 },
    ],
    mouth: { x: 440, y: 490 },
    mouthRadius: 80,
    starRadius: 105,
    staticCandy: true,
    leaves: [
      {
        points: [
          { x: 355, y: 175 },
          { x: 500, y: 158 },
          { x: 660, y: 140 },
        ],
        thickness: 32,
        kind: 'leaf',
        seed: 141,
      },
      {
        points: [
          { x: 350, y: 545 },
          { x: 435, y: 540 },
          { x: 520, y: 555 },
        ],
        thickness: 28,
        kind: 'leaf',
        seed: 142,
      },
      {
        points: [
          { x: 360, y: 740 },
          { x: 500, y: 700 },
          { x: 700, y: 620 },
          { x: 910, y: 650 },
        ],
        thickness: 32,
        kind: 'leaf',
        seed: 143,
      },
    ],
    balloons: [
      { x: 765, y: 139, radius: 40, attach: 'candy' },
      { x: 845, y: 139, radius: 40, attach: 'candy' },
    ],
    swing14: {
      candyStart: { x: 810, y: 315 },
      hover: { x: 470, y: 455 },
      path: [
        { x: 810, y: 315 },
        { x: 760, y: 500 },
        { x: 692, y: 562 },
        { x: 632, y: 520 },
        { x: 552, y: 420 },
        { x: 470, y: 455 },
      ],
      balloonOffset: { x: -15, y: -170 },
      pathSec: 2.6,
      logs: [
        { x: 755, y: 515, r: 42, rest: { x: 495, y: 655 } },
        { x: 865, y: 515, r: 42, rest: { x: 1130, y: 900 } },
      ],
    },
  },

  // ---------------------------------------------------------------- 1-15
  {
    id: 15,
    code: '1-15',
    chapter: 1,
    index: 15,
    name: '复刻 1-15',
    hint: '先划断一侧吊绳让木吊椅摆动，再划断另一侧；团仔会落到大叶上，被两只蓝色吹风壶送到右端吃掉糖果。',
    candy: { x: 825, y: 765 },
    staticCandy: true,
    ropes: [],
    stars: [
      { x: 424, y: 290 },
      { x: 848, y: 267 },
      { x: 600, y: 655 },
    ],
    mouth: { x: 825, y: 765 },
    mouthRadius: 90,
    starRadius: 115,
    leaves: [
      {
        points: [
          { x: 370, y: 560 },
          { x: 400, y: 700 },
          { x: 500, y: 790 },
          { x: 650, y: 805 },
          { x: 760, y: 770 },
          { x: 840, y: 680 },
          { x: 860, y: 560 },
        ],
        thickness: 36,
        kind: 'bowl',
        seed: 151,
      },
    ],
    blowers: [
      { x: 415, y: 525, dirX: 1, dirY: -0.15, radius: 52 },
      { x: 850, y: 525, dirX: -1, dirY: -0.15, radius: 52 },
    ],
    cradle15: {
      anchors: [
        { x: 537, y: 136 },
        { x: 740, y: 136 },
      ],
      ropeEnds: [
        { x: 572, y: 390 },
        { x: 733, y: 390 },
      ],
      omStart: { x: 635, y: 395 },
      board: { x1: 560, y1: 455, x2: 745, y2: 455, thickness: 24 },
      columns: [
        { x: 572, y1: 385, y2: 452, width: 20 },
        { x: 733, y1: 385, y2: 452, width: 20 },
      ],
      starsForCut: [1, 0],
      midStar: 2,
      swingSec: 0.65,
      releaseSec: 2.2,
      rideSec: 1.2,
      releasePath: [
        { x: 600, y: 655 },
        { x: 520, y: 748 },
      ],
      ridePath: [
        { x: 520, y: 748 },
        { x: 580, y: 778 },
        { x: 650, y: 788 },
        { x: 720, y: 782 },
        { x: 785, y: 772 },
        { x: 825, y: 765 },
      ],
      debrisRest: [
        { x: 785, y: 715, rot: 0.22 },
        { x: 738, y: 734, rot: -0.95 },
        { x: 834, y: 728, rot: 0.85 },
        { x: 752, y: 716, rot: 0.4 },
        { x: 820, y: 712, rot: -0.3 },
      ],
    },
  },

  // ---------------------------------------------------------------- 1-16
  {
    id: 16,
    code: '1-16',
    chapter: 1,
    index: 16,
    name: '复刻 1-16',
    hint: '先切顶部绳，让糖果沿下方刚性绳摆荡收右星与下星；等糖果再次摆到最低点向右运动时切底部刚性绳，右侧长绳兜住糖果绕右引脚摆过第三颗星并落进碗叶团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 564, y: 256 },
    ropes: [
      { ax: 560, ay: 81, slack: 1 },
      { ax: 567, ay: 391, slack: 1, rigid: true },
      // 补上 spec 漏检的右侧 (733,248) 绳：slack 2.29 → 自然长约 387（大于底部刚性摆弧最远 334，摆荡阶段不干扰），
      // 切底部刚性绳后糖果飞向右侧，在约 (733±,630) 被长绳兜住绕 (733,248) 摆回左侧，掠过 (810,627) 星并进入团仔嘴。
      { ax: 733, ay: 248, slack: 2.5 },
    ],
    stars: [
      { x: 728, y: 386 },
      { x: 538, y: 513 },
      { x: 810, y: 627 },
    ],
    mouth: { x: 565, y: 708 },
    mouthRadius: 105,
    starRadius: 105,
    airDamping: 0.12,
    leafFriction: 0.5,
    leaves: [
      {
        points: [
          { x: 396, y: 638 },
          { x: 564, y: 708 },
          { x: 622, y: 884 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 161,
      },
    ],
    // 底部斜板为碗叶下方支撑木；spec 的竖板 (486,126)-(590,332) 与背景木纹重合且压住糖果初始位，按背景处理不建碰撞
    planks: [{ x1: 385, y1: 729, x2: 562, y2: 859, thickness: 30, fixed: true, color: 'wood' }],
    blowers: [
      { x: 405, y: 250, dirX: 1, dirY: 0 },
      { x: 865, y: 445, dirX: -1, dirY: 0, halfWidth: 320, force: 4000, duration: 0.5 },
      { x: 420, y: 635, dirX: 1, dirY: 0 },
    ],
  },

  // ---------------------------------------------------------------- 1-17
  {
    id: 17,
    code: '1-17',
    chapter: 1,
    index: 17,
    name: '复刻 1-17',
    hint: '先戳右侧气球，左气球带糖果向左摆过圆盘收左星；等糖果回摆向右时戳破左气球，糖果飞向右木墙通道收右下两星并落进团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 708, y: 231 },
    ropes: [],
    stars: [
      { x: 569, y: 332 },
      { x: 784, y: 477 },
      { x: 772, y: 649 },
    ],
    mouth: { x: 734, y: 840 },
    mouthRadius: 75,
    starRadius: 105,
    balloonLift: 4000,
    balloonMass: 0.3,
    balloonPairCollide: false,
    airDamping: 0.08,
    leafFriction: 0.35,
    balloons: [
      { x: 669, y: 147, radius: 40, attach: 'candy' },
      { x: 746, y: 147, radius: 40, attach: 'candy' },
    ],
    planks: [
      { x1: 495, y1: 124, x2: 575, y2: 330, thickness: 24, fixed: true, color: 'wood' },
      // 右侧竖直木墙：按实机左表面 x≈802 建 228 厚墙（spec 中心框 688..916 会压住糖果/圆盘/嘴位）
      { x1: 916, y1: 185, x2: 916, y2: 870, thickness: 228, fixed: true, color: 'wood' },
    ],
    discs: [
      { x: 708, y: 363, r: 40, restitution: 0.55, friction: 0.15 },
      { x: 706, y: 515, r: 41, restitution: 0.55, friction: 0.15 },
    ],
    // 原版 1-17 的蓝壶（Blue）吹风机关：左壶向右吹、右壶向左吹，用来把糖果从左侧星推回右侧圆盘/木墙通道
    blowers: [
      { x: 405, y: 495, dirX: 1, dirY: 0 },
      { x: 835, y: 205, dirX: -1, dirY: 0 },
    ],
  },

  // ---------------------------------------------------------------- 1-18
  {
    id: 18,
    code: '1-18',
    chapter: 1,
    index: 18,
    name: '复刻 1-18',
    hint: '先切右侧刚性绳，让糖果沿左侧长弹性绳摆荡依次收齐上方与左侧星，摆回时落进碗叶团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 843, y: 259 },
    ropes: [
      { ax: 841, ay: 103, slack: 1, rigid: true },
      { ax: 466, ay: 105, slack: 1 },
    ],
    stars: [
      { x: 836, y: 509 },
      { x: 472, y: 529 },
      { x: 482, y: 771 },
    ],
    mouth: { x: 696, y: 491 },
    mouthRadius: 95,
    starRadius: 115,
    airDamping: 0.08,
    ropeStiffness: 0.08,
    ropeStretch: 2.5,
    leafFriction: 0.35,
    leaves: [
      {
        points: [
          { x: 614, y: 526 },
          { x: 667, y: 516 },
          { x: 696, y: 491 },
          { x: 759, y: 618 },
        ],
        thickness: 26,
        kind: 'bowl',
        seed: 181,
      },
    ],
    planks: [{ x1: 488, y1: 121, x2: 586, y2: 327, thickness: 26, fixed: true, color: 'wood' }],
    discs: [
      { x: 470, y: 256, r: 44, restitution: 0.35, friction: 0.35 },
      // spec (843,259,r28) 与糖果初始位置重合（被糖果遮挡/误检），不建碰撞体以免开局把糖果弹出
    ],
  },

  // ---------------------------------------------------------------- 1-19
  {
    id: 19,
    code: '1-19',
    chapter: 1,
    index: 19,
    name: '复刻 1-19',
    hint: '切顶部绳让气球托糖果左下摆收左两星；先把左下蓝壶吹向右上穿过右星，再用右侧蓝壶把糖果吹回团仔嘴里。',
    holdUntilFirstCut: false,
    candy: { x: 563, y: 260 },
    ropes: [{ ax: 656, ay: 105, slack: 1 }],
    stars: [
      { x: 446, y: 584 },
      { x: 527, y: 629 },
      { x: 848, y: 431 },
    ],
    mouth: { x: 665, y: 700 },
    mouthRadius: 110,
    starRadius: 105,
    balloonLift: 4000,
    balloonMass: 0.3,
    airDamping: 0.15,
    leafFriction: 0.35,
    balloons: [{ x: 662, y: 454, radius: 39, attach: 'candy', rope: 218 }],
    leaves: [
      {
        points: [
          { x: 556, y: 774 },
          { x: 703, y: 750 },
          { x: 729, y: 797 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 191,
      },
    ],
    planks: [{ x1: 694, y1: 610, x2: 732, y2: 804, thickness: 28, fixed: true, color: 'wood' }],
    discs: [{ x: 731, y: 247, r: 37, restitution: 0.35, friction: 0.35 }],
    blowers: [
      { x: 650, y: 335, dirX: -0.8, dirY: -0.6 },
      { x: 350, y: 700, dirX: 0.8, dirY: -0.6, force: 20000, duration: 0.5 },
      { x: 1240, y: 360, dirX: -0.76, dirY: 0.65, reach: 700, halfWidth: 300, radius: 30, force: 14000, duration: 0.5 },
    ],
  },

  // ---------------------------------------------------------------- 1-20
  {
    id: 20,
    code: '1-20',
    chapter: 1,
    index: 20,
    name: '复刻 1-20',
    hint: '先切底部引脚绳让三气球托糖果上升收上方两星，再先戳破右气球让糖果向左摆过左侧星，最后戳破左气球借中间气球落入碗叶团仔。',
    holdUntilFirstCut: true,
    candy: { x: 641, y: 700 },
    ropes: [
      { ax: 639, ay: 839, slack: 1 },
      // 右引脚 (712,696) 绳保留 1:1 视觉；给较大 slack（自然长 426）避免糖果向左摆去收左星时被拉回
      { ax: 712, ay: 696, slack: 6 },
    ],
    stars: [
      { x: 639, y: 453 },
      { x: 433, y: 608 },
      { x: 728, y: 612 },
    ],
    mouth: { x: 760, y: 315 },
    mouthRadius: 90,
    starRadius: 145,
    balloonLift: 1500,
    balloonMass: 1.5,
    airDamping: 0.12,
    leafFriction: 0.35,
    balloons: [
      { x: 641, y: 595, radius: 39, attach: 'candy', rope: 120 },
      { x: 433, y: 598, radius: 40, attach: 'candy' },
      { x: 859, y: 606, radius: 40, attach: 'candy' },
    ],
    leaves: [
      {
        points: [
          { x: 500, y: 784 },
          { x: 562, y: 788 },
          { x: 616, y: 824 },
          { x: 705, y: 831 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 201,
      },
    ],
    blowers: [{ x: 480, y: 260, dirX: 1, dirY: 0, halfWidth: 280, force: 2500, duration: 0.5 }],
    // spec 背景木墙 (791,397,232×498) 为背景木纹（与右气球重叠），不建碰撞体
  },

  // ---------------------------------------------------------------- 1-21
  {
    id: 21,
    code: '1-21',
    chapter: 1,
    index: 21,
    name: '复刻 1-21',
    hint: '先戳破气球控制四气球群下落，利用三块圆盘缓冲依次收顶星、左下星与底星，再落进团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 572, y: 431 },
    ropes: [],
    balloons: [
      { x: 569, y: 248, radius: 39, attach: 'candy' },
      { x: 718, y: 269, radius: 40, attach: 'candy' },
      { x: 436, y: 318, radius: 40, attach: 'candy' },
      { x: 875, y: 322, radius: 39, attach: 'candy' },
    ],
    stars: [
      { x: 717, y: 208 },
      { x: 420, y: 679 },
      { x: 708, y: 691 },
    ],
    mouth: { x: 600, y: 725 },
    mouthRadius: 90,
    starRadius: 230,
    balloonLift: 1400,
    balloonMass: 1.5,
    airDamping: 0.1,
    leafFriction: 0.3,
    discs: [
      { x: 455, y: 516, r: 42, restitution: 0.4, friction: 0.3 },
      { x: 707, y: 449, r: 42, restitution: 0.4, friction: 0.3 },
      { x: 869, y: 520, r: 42, restitution: 0.4, friction: 0.3 },
    ],
    planks: [{ x1: 485, y1: 218, x2: 552, y2: 327, thickness: 26, fixed: true, color: 'wood' }],
    leaves: [
      {
        points: [
          { x: 520, y: 790 },
          { x: 600, y: 770 },
          { x: 730, y: 800 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 211,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-22
  {
    id: 22,
    code: '1-22',
    chapter: 1,
    index: 22,
    name: '复刻 1-22',
    hint: '切绳让糖果落在上层斜木板上，沿三层木板折返收齐右、左、下三星并滑进团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 784, y: 191 },
    ropes: [{ ax: 852, ay: 328, slack: 1 }],
    stars: [
      { x: 848, y: 439 },
      { x: 437, y: 612 },
      { x: 754, y: 737 },
    ],
    mouth: { x: 800, y: 710 },
    mouthRadius: 130,
    starRadius: 120,
    airDamping: 0.04,
    leafFriction: 0.0,
    planks: [
      { x1: 690, y1: 245, x2: 890, y2: 258, thickness: 24, fixed: true, color: 'wood' },
      { x1: 980, y1: 500, x2: 400, y2: 620, thickness: 24, fixed: true, color: 'wood' },
      { x1: 100, y1: 690, x2: 770, y2: 840, thickness: 24, fixed: true, color: 'wood' },
    ],
    leaves: [
      {
        points: [
          { x: 740, y: 720 },
          { x: 830, y: 680 },
          { x: 900, y: 760 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 221,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-23
  {
    id: 23,
    code: '1-23',
    chapter: 1,
    index: 23,
    name: '复刻 1-23',
    hint: '先切绳让糖果下落收左两星，再点左下蓝壶斜向上吹，穿过右上星后落入大叶上的团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 446, y: 403 },
    ropes: [{ ax: 402, ay: 690, slack: 1 }],
    stars: [
      { x: 466, y: 612 },
      { x: 536, y: 635 },
      { x: 780, y: 380 },
    ],
    mouth: { x: 810, y: 675 },
    mouthRadius: 105,
    starRadius: 105,
    airDamping: 0.06,
    leafFriction: 0.3,
    discs: [
      { x: 650, y: 205, r: 38, restitution: 0.35, friction: 0.3 },
      { x: 752, y: 205, r: 38, restitution: 0.35, friction: 0.3 },
    ],
    blowers: [
      { x: 405, y: 195, dirX: 1, dirY: 0 },
      { x: 870, y: 195, dirX: -1, dirY: 0 },
      { x: 350, y: 650, dirX: 0.75, dirY: -0.66, reach: 700, halfWidth: 300, force: 20000, duration: 0.5 },
      { x: 1240, y: 360, dirX: -0.76, dirY: 0.65, reach: 700, halfWidth: 300, radius: 30, force: 20000, duration: 0.5 },
    ],
    leaves: [
      {
        points: [
          { x: 360, y: 610 },
          { x: 430, y: 690 },
          { x: 600, y: 735 },
          { x: 760, y: 700 },
          { x: 910, y: 650 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 231,
      },
    ],
  },

  // ---------------------------------------------------------------- 1-24
  {
    id: 24,
    code: '1-24',
    chapter: 1,
    index: 24,
    name: '复刻 1-24',
    hint: '切绳让糖果落到右侧，再借左右蓝壶依次穿过三颗星并送回底部团仔嘴里。',
    holdUntilFirstCut: true,
    candy: { x: 464, y: 215 },
    ropes: [{ ax: 473, ay: 266, slack: 1 }],
    stars: [
      { x: 573, y: 341 },
      { x: 718, y: 344 },
      { x: 808, y: 481 },
    ],
    mouth: { x: 620, y: 690 },
    mouthRadius: 105,
    starRadius: 170,
    airDamping: 0.06,
    leafFriction: 0.3,
    blowers: [
      { x: 650, y: 440, dirX: -0.4, dirY: -0.9 },
      { x: 340, y: 330, dirX: 1, dirY: 0, reach: 700, halfWidth: 280, force: 9000, duration: 0.5 },
      { x: 980, y: 380, dirX: -0.76, dirY: 0.65, reach: 700, halfWidth: 300, radius: 30, force: 12000, duration: 0.5 },
    ],
    leaves: [
      {
        points: [
          { x: 500, y: 365 },
          { x: 560, y: 470 },
          { x: 650, y: 500 },
          { x: 720, y: 455 },
          { x: 760, y: 360 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 241,
      },
      {
        points: [
          { x: 430, y: 690 },
          { x: 560, y: 740 },
          { x: 700, y: 730 },
          { x: 890, y: 670 },
        ],
        thickness: 28,
        kind: 'bowl',
        seed: 242,
      },
    ],
  },
  ...CHAPTER2_LEVELS,
];

export const LEVEL_NAMES: readonly string[] = LEVELS.map((level) => level.name);

export function levelById(id: number): LevelDef {
  return LEVELS.find((level) => level.id === id) ?? LEVELS[0];
}

function clampIndex(value: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

/** (关卡 1..LEVEL_COUNT, 场景 1..SCENES_PER_LEVEL) → 顺序 id */
export function levelIdOf(levelIndex: number, sceneIndex: number): number {
  const level = clampIndex(levelIndex, LEVEL_COUNT);
  const scene = clampIndex(sceneIndex, SCENES_PER_LEVEL);
  return (level - 1) * SCENES_PER_LEVEL + scene;
}

/** 顺序 id → 所属关卡 1..LEVEL_COUNT */
export function levelIndexOf(sceneId: number): number {
  const id = clampIndex(sceneId, TOTAL_LEVELS);
  return Math.floor((id - 1) / SCENES_PER_LEVEL) + 1;
}

/** 顺序 id → 关内场景序号 1..SCENES_PER_LEVEL */
export function sceneIndexOf(sceneId: number): number {
  const id = clampIndex(sceneId, TOTAL_LEVELS);
  return ((id - 1) % SCENES_PER_LEVEL) + 1;
}

/** URL 参数 ?level=1-3 或数字 id → 顺序 id；无法匹配返回 null */
export function findLevelIndex(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  const byCode = LEVELS.find((level) => level.code.toLowerCase() === value.toLowerCase());
  if (byCode) return byCode.id;
  const numeric = Number(value);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= LEVEL_COUNT) return numeric;
  return null;
}

// ---------------------------------------------------------------- 解法脚本

export type SolutionAction =
  | { readonly kind: 'cut'; readonly rope: number; readonly label?: string }
  | { readonly kind: 'cutPlank'; readonly plank: number; readonly side: 'left' | 'right' }
  | { readonly kind: 'popBalloon'; readonly balloon: number }
  | { readonly kind: 'tapBlower'; readonly blower: number }
  | { readonly kind: 'popCover'; readonly cover: number }
  | { readonly kind: 'useSpare' }
  | { readonly kind: 'useBalloon'; readonly target?: number | 'candy' }
  | { readonly kind: 'popSpare' }
  | { readonly kind: 'dropCandy' }
  | { readonly kind: 'dropRoto'; readonly atX?: number }
  | { readonly kind: 'cutCradle'; readonly rope: number }
  | { readonly kind: 'wait'; readonly sec: number }
  | { readonly kind: 'waitFor'; readonly cond: string; readonly maxMs?: number };

export interface LevelSolution {
  readonly code: string;
  /** 操作序列：cut/pop 为瞬时操作，wait 为等待秒数（从上一操作起算） */
  readonly steps: readonly SolutionAction[];
  readonly note: string;
}

/**
 * 20 关可重复解法（CDP 回放测试用）。
 * 坐标/绳索引均对应本文件 LEVELS 的数组顺序；1-4 按「撞倒木板 → 搭桥 → 滚进嘴」的节奏给出。
 */
export const LEVEL_SOLUTIONS: Record<string, LevelSolution> = {
  '1-1': {
    code: '1-1',
    steps: [{ kind: 'cut', rope: 0 }],
    note: '切顶部单绳，糖果竖直穿过 3 星落进嘴里（约 0.6s 后过关）。',
  },
  '1-2': {
    code: '1-2',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'wait', sec: 2.3 },
      { kind: 'cut', rope: 1 },
    ],
    note: '切左上绳 → 糖果沿斜叶滑下并落到右侧大叶（收 763,417 / 801,583 星）；约 2.3s 后（糖果已落在大叶右侧、时间窗口约 1.6–2.8s）切右绳，糖果沿碗叶滚进左侧团仔嘴（收 587,657 星）。',
  },
  '1-3': {
    code: '1-3',
    steps: [
      { kind: 'cutPlank', plank: 0, side: 'right' },
      { kind: 'wait', sec: 1.2 },
      { kind: 'cutPlank', plank: 1, side: 'left' },
    ],
    note: '先切顶部木板右绳 → 木板绕左端右倾（角加速度 240/L），糖果滑过斜叶落到下方木板（收 652,366 / 833,531 星）；约 1.2s 后（窗口 1.0–1.4s）切下方木板左绳 → 木板绕右端左倾，糖果落入底部碗叶向左滚进团仔嘴（收 662,635 星）。切错端会掉出画面。',
  },
  '1-4': {
    code: '1-4',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'cut', rope: 1 },
      { kind: 'waitFor', cond: 's.planks[0].knocked === true', maxMs: 14000 },
      { kind: 'wait', sec: 0.6 },
      { kind: 'cut', rope: 2 },
    ],
    note: '切上绳与左绳（任意顺序，保留下绳）→ 糖果绕下引脚（613,403）沿刚性圆弧向左摆下，收 (435,426)/(535,428) 星并撞倒竖直木板；木板顺时针倒下搭到右叶（约 96.8°，撞倒后约 0.53s 停稳），撞倒后 0.0~2.0s 内任意时刻切下绳均可，糖果落到木板斜面上向右滚，收 (658,682) 星并滚进团仔嘴 (845,700)。',
  },
  '1-5': {
    code: '1-5',
    steps: [
      {
        kind: 'waitFor',
        cond: 's.balloons[0] && s.balloons[0].x <= 610 && Math.abs(s.balloons[0].vx) < 30 && Math.abs(s.balloons[0].vy) < 30',
        maxMs: 9000,
      },
      { kind: 'waitFor', cond: 's.candy.x >= 596 && s.candy.vx > 0', maxMs: 5000 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 3.2 },
    ],
    note: '等气球浮起贴着上方草叶滑到左侧拱顶停稳，糖果摆到右侧时戳破，糖果下落穿过 3 星进团仔嘴。',
  },
  '1-6': {
    code: '1-6',
    steps: [
      { kind: 'cut', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.balloons[1].y <= 365 && s.balloons[0].x <= 505 && s.balloons[2].x >= 790 && s.candy.y <= 510',
        maxMs: 8000,
      },
      { kind: 'wait', sec: 0.5 },
      { kind: 'popBalloon', balloon: 2 },
      { kind: 'waitFor', cond: 's.stars[1].collected && s.stars[0].collected', maxMs: 12000 },
      { kind: 'wait', sec: 0.5 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'waitFor', cond: 's.stars[2].collected', maxMs: 8000 },
      {
        kind: 'waitFor',
        cond: 's.stars[2].collected && s.candy.x >= 560 && s.candy.x <= 660 && s.candy.vx >= 0 && s.candy.y >= 300',
        maxMs: 6000,
      },
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'wait', sec: 3 },
    ],
    note: '切底绳 → 约 1.5s 三球到位稳态：中球悬在夹口上方 (~648,350)、左右外球被斜叶兜在叶外侧下方 (~486,490)/(~804,503)、糖果在夹口 (~646,472)；戳破右球（index 2）→ 左球沿左斜叶外缘上升绕到顶叶左侧，把糖果拉过左星 (546,331) 再送上顶叶左上方收顶星 (645,125)（糖果 ~(588,153)，中球被加厚的顶叶下沿钉在 (~638,267)，左球停在 (~580,-5)）；戳破左球（index 0）→ 糖果只剩中球绳，从顶叶左侧滑落做单摆，右摆经过右星 (736,334) 收星后回摆；戳破中球（index 1）→ 糖果落碗叶滚进团仔嘴 (840,816)。',
  },
  '1-7': {
    code: '1-7',
    steps: [
      { kind: 'popBalloon', balloon: 1 },
      {
        kind: 'waitFor',
        cond: 's.stars[0].collected && s.candy.x >= 782 && Math.abs(s.candy.vx) < 40',
        maxMs: 9000,
      },
      { kind: 'wait', sec: 0.4 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 0.8 },
      { kind: 'popBalloon', balloon: 2 },
      {
        kind: 'waitFor',
        cond: 's.stars[1].collected && s.candy.x <= 486 && Math.abs(s.candy.vx) < 40',
        maxMs: 9000,
      },
      { kind: 'wait', sec: 0.4 },
      { kind: 'popBalloon', balloon: 3 },
      { kind: 'wait', sec: 0.8 },
      { kind: 'popBalloon', balloon: 5 },
      {
        kind: 'waitFor',
        cond: 's.stars[2].collected && s.candy.x >= 782 && Math.abs(s.candy.vx) < 40',
        maxMs: 9000,
      },
      { kind: 'wait', sec: 0.4 },
      { kind: 'popBalloon', balloon: 7 },
      { kind: 'wait', sec: 2.5 },
    ],
    note: '戳破右顶气球（1）→ 木板右倾、糖果右滚收顶星（677,236）停在右端；戳破左顶（0）→ 两侧均第二层、木板回平下降；戳破左二（2）→ 木板左倾、糖果左滚收左星（546,318）；戳破右二（3）→ 木板近水平；戳破右三（5）→ 木板右倾、糖果右滚收右星（723,381）；戳破右四（7）→ 右列无气球、木板绕左支撑下摆斜靠碗叶，糖果从右端竖直落入团仔嘴（830,750）3★过关。',
  },
  '1-8': {
    code: '1-8',
    steps: [
      { kind: 'cut', rope: 1 },
      {
        kind: 'waitFor',
        cond: 's.stars[0].collected && (s.candy.x - 738) * (s.candy.x - 738) + (s.candy.y - 277) * (s.candy.y - 277) < 2500 && Math.abs(s.candy.vx) < 60 && Math.abs(s.candy.vy) < 60',
        maxMs: 10000,
      },
      { kind: 'popBalloon', balloon: 0 },
      {
        kind: 'waitFor',
        cond: '!s.balloons[0].alive && s.candy.x >= 505 && s.candy.x <= 580 && s.candy.y >= 415 && s.candy.y <= 490 && Math.abs(s.candy.vx) < 60 && Math.abs(s.candy.vy) < 60',
        maxMs: 12000,
      },
      { kind: 'useBalloon', target: 'candy' },
      {
        kind: 'waitFor',
        cond: 's.stars[1].collected && s.balloons[1] && s.balloons[1].alive',
        maxMs: 6000,
      },
      { kind: 'popBalloon', balloon: 1 },
      {
        kind: 'waitFor',
        cond: 's.balloons[1] && !s.balloons[1].alive && s.candy.x >= 505 && s.candy.x <= 580 && s.candy.y >= 415 && s.candy.y <= 490 && Math.abs(s.candy.vx) < 60 && Math.abs(s.candy.vy) < 60',
        maxMs: 12000,
      },
      { kind: 'cut', rope: 0 },
      { kind: 'wait', sec: 3 },
    ],
    note: '切右下绳（rope1）→ 内置气球吊糖果上升，被上叶蓝环松弛绳（rope0，自然长≈210）兜住绕环摆到正上方收顶星 A（726,277）；戳破内置气球 → 糖果落在上叶厚叶平台向左滚到左端停稳（中左星 B（568,378）在滚道上方，正常滚叶收不到）；点底部「气球」道具按钮再点糖果，在糖果上方挂上道具气球（inventoryBalloons 9→8，balloons[1] attach=spare）→ 道具气球把糖果沿 rope0 圆弧吊起经过 B 收中星；戳破道具气球 → 糖果落回上叶滚到左端停稳；切上绳（rope0）→ 糖果下落掠过底星 C（435,616）滑入月牙叶凹窝落进团仔嘴（422,745），3★ 500 过关。',
  },
  '1-9': {
    code: '1-9',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'cut', rope: 1 },
      {
        kind: 'waitFor',
        cond: 's.stars[2].collected && s.covers[0].knocked && s.covers[0].liftT >= 0.80 && s.candy.x >= 455 && s.candy.x <= 495 && s.candy.y >= 315 && s.candy.y <= 395 && s.candy.vx >= 0',
        maxMs: 5000,
      },
      { kind: 'cut', rope: 2 },
      { kind: 'wait', sec: 1.6 },
    ],
    note: '切上左（630,92）与上右（815,92）两根绳 → 弹性绳让糖果先下落到右侧收右星 (810,454)，再绕左中引脚（627,251）向左摆收顶星 (474,267) 并从右侧撞落木板上的圆木墩；木墩向左滚落，气球拉着木板右端升起并竖挂露出团仔（气球全程不破）。等糖果摆回左侧上方、木板抬起时切最后一根绳 rope2，糖果下落穿过下方星 (566,588) 进团仔嘴（568,728），3★ 500。',
  },
  '1-10': {
    code: '1-10',
    steps: [
      {
        kind: 'waitFor',
        cond: 's.roto && s.roto.carrying && !s.roto.omFalling && s.roto.x >= 715 && s.stars.every((x) => x.collected)',
        maxMs: 12000,
      },
      { kind: 'dropRoto', atX: 715 },
    ],
    note: '开局等待约 2.4s 团仔自动跳上左侧 Roto，Roto 带团仔沿水平轨道向右飞并依次扫过三颗横排星（551/657/764,613）；飞到右侧碗叶上方（rotoX≈715–750，团仔 x≈729–764）时点按 Roto/团仔 → 团仔垂直下落进碗吃糖（764,768），3★ 500 过关。',
  },
  '1-11': {
    code: '1-11',
    steps: [
      { kind: 'cut', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.roto && s.roto.carrying && s.roto.dir === 1 && s.roto.x >= 750 && s.stars[0].collected',
        maxMs: 12000,
      },
      { kind: 'dropRoto' },
      { kind: 'waitFor', cond: 's.stars[1].collected && s.stars[2].collected', maxMs: 8000 },
      {
        kind: 'waitFor',
        cond: 's.candy.vx > 150 && s.candy.x >= 560 && s.candy.y >= 640',
        maxMs: 8000,
      },
      { kind: 'cut', rope: 1 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先划断上绳 rope0（小飞侠携带期间切绳不生效，松开后才生效）→ Roto 抓着糖果沿圆点轨道向右飞，顺路自动收中星 (648,381)；飞到右侧（x≈750–790、仍向右）点按 Roto/糖果松开（糖果保留水平速度，只绕下钉 B(654,459) 摆荡）→ 摆到左侧收左星 (443,502) 与底星 (572,708) → 摆回右侧经过下方（vx>150、x≥560、y≥640）时切下绳 rope1，糖果落入团仔嘴 (736,750)，3★ 500 过关。',
  },
  '1-12': {
    code: '1-12',
    steps: [
      {
        kind: 'waitFor',
        cond: 's.roto && s.roto.carrying && !s.roto.omFalling && s.roto.dir === 1 && s.roto.x >= 700 && s.roto.x <= 740',
        maxMs: 12000,
      },
      { kind: 'dropRoto' },
      {
        kind: 'waitFor',
        cond: 's.stars.every((x) => x.collected) && !s.roto.omFalling',
        maxMs: 6000,
      },
      { kind: 'wait', sec: 2 },
    ],
    note: 'Roto 开局携带团仔在顶部圆点轨道从左端向右巡逻（往返）。飞到右侧（rotoX≈700、向右）时点按 Roto/团仔松开：团仔保留少量水平速度下落，两条圆木链中间链节断开、半链向两侧垂落让出中间通道，团仔依次穿过竖排三颗星 (645,334)/(649,518)/(650,608)，落入底部碗叶糖果 (693,779) 处吃掉，3★ 500 过关。',
  },
  '1-13': {
    code: '1-13',
    steps: [{ kind: 'dropRoto' }, { kind: 'wait', sec: 5 }],
    note: '点按右下小飞侠 Roto，它沿弧形圆点轨迹飞到悬吊圆木处抓走圆木向左上飞离；同时糖果脱绳向左下甩出，掠过 (592,269) 与 (426,544) 两颗星落上左下小叶，沿底部小叶收 (617,694) 星滚入右下碗叶团仔嘴 (850,790) 吃糖，3★ 500 过关。',
  },
  '1-14': {
    code: '1-14',
    steps: [
      { kind: 'popBalloon', balloon: 1 },
      {
        kind: 'waitFor',
        cond: 's.stars.every((x) => x.collected) && s.swingPhase >= 1',
        maxMs: 6000,
      },
      { kind: 'wait', sec: 0.3 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 2.5 },
    ],
    note: '先点破右侧红气球，糖果与剩余气球沿弧线依次荡过 (692,562)/(632,520)/(552,420) 三颗星并悬停在团仔左上方；再点破剩余红气球，糖果落进团仔嘴里，3★ 500 过关。',
  },
  '1-15': {
    code: '1-15',
    steps: [
      { kind: 'cutCradle', rope: 0 },
      { kind: 'wait', sec: 0.45 },
      { kind: 'cutCradle', rope: 1 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先划断左侧吊绳让木吊椅绕右锚点摆向右侧收右上星；再划断右侧吊绳，木椅解体、团仔补收左上星与中下星落到 U 形大叶上，被两只蓝色吹风壶沿叶底送到右端吃糖 (825,765)，3★ 500 过关。',
  },
  '1-16': {
    code: '1-16',
    steps: [
      { kind: 'cut', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.stars[0].collected && s.stars[1].collected && s.candy.y >= 400 && s.candy.vy >= 300',
        maxMs: 9000,
      },
      { kind: 'cut', rope: 1 },
      { kind: 'waitFor', cond: 's.stars[2].collected', maxMs: 4000 },
      { kind: 'tapBlower', blower: 1 },
      { kind: 'wait', sec: 4 },
    ],
    note: '切顶部绳（560,81），糖果沿底部刚性绳摆过 (538,513)/(728,386) 两星；再次向右下运动时切底绳，糖果绕右侧长绳（733,248）掠过第三星 (810,627)；收齐三星后点右侧蓝壶（865,445）向左吹，把糖果送进团仔嘴 (565,708)。',
  },
  '1-17': {
    code: '1-17',
    steps: [
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'waitFor', cond: 's.stars[0].collected && s.candy.y >= 350', maxMs: 5000 },
      { kind: 'tapBlower', blower: 0 },
      { kind: 'waitFor', cond: 's.candy.x >= 715', maxMs: 5000 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先戳右侧气球（746,147），剩余左气球牵引糖果向左下摆并借 (708,363) 圆盘反弹收 (569,332) 星；等糖果回摆向右（vx≥180）时戳破左气球，糖果向右飞入右木墙（左表面 x≈802）左侧通道，依次收 (784,477)/(772,649) 两星并沿墙滑入团仔嘴 (734,840)。',
  },
  '1-18': {
    code: '1-18',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.stars.every((x) => x.collected)', maxMs: 12000 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先切右侧刚性绳（841,103），保留左侧长弹性绳（466,105，k=0.08、d=0.08）：糖果借弹性长绳下摆收 (836,509) 星，径向回弹与左摆依次掠过 (472,529)/(482,771) 两星；收齐三星后等待摆回碗叶团仔嘴 (696,491)。',
  },
  '1-19': {
    code: '1-19',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.stars[0].collected && s.stars[1].collected', maxMs: 4000 },
      { kind: 'tapBlower', blower: 1 },
      { kind: 'waitFor', cond: 's.stars[2].collected', maxMs: 3000 },
      { kind: 'tapBlower', blower: 2 },
      { kind: 'wait', sec: 4 },
    ],
    note: '切顶部绳（656,105），气球托糖果沿左下弧依次收 (446,584)/(527,629) 两星；点底部蓝壶向右上吹，糖果穿过右星 (848,431)；再点右侧蓝壶把糖果吹回团仔嘴 (665,700)。',
  },
  '1-20': {
    code: '1-20',
    steps: [
      { kind: 'popBalloon', balloon: 2 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.stars.every((x) => x.collected) && s.candy.y <= 430', maxMs: 4000 },
      { kind: 'tapBlower', blower: 0 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先在底部引脚绳仍固定糖果时戳破右气球（859,606）与中间气球（641,595），再切底部引脚绳（639,839）；只剩左气球（433,598）牵引糖果向左上摆过三颗星，随后点顶部蓝壶（480,260）向右吹，把糖果送进右上团仔嘴 (760,315)。',
  },
  '1-21': {
    code: '1-21',
    steps: [
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'waitFor', cond: 's.stars[0].collected', maxMs: 3000 },
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'popBalloon', balloon: 3 },
      { kind: 'waitFor', cond: 's.candy.x <= 552 && s.candy.y < 280 && s.candy.y > 120', maxMs: 4000 },
      { kind: 'popBalloon', balloon: 2 },
      { kind: 'wait', sec: 4 },
    ],
    note: '先戳破左上气球，糖果在其余气球牵引下上升收顶星 (717,208)；顶星收后戳破右侧两只气球，剩余左气球把糖果拉向左上；当糖果落到约 (552,225) 时戳破左气球，糖果借木板与圆盘回落，收左下星 (420,679)、底星 (708,691) 并落进团仔嘴 (600,725)。',
  },
  '1-22': {
    code: '1-22',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.stars.every((x) => x.collected)', maxMs: 12000 },
      { kind: 'wait', sec: 4 },
    ],
    note: '切顶部绳，糖果沿上层木板滚落，依次在二、三层木板折返收齐右星 (848,439)、左星 (437,612)、下星 (754,737)，沿底层木板滑入团仔嘴 (800,710)。',
  },
  '1-23': {
    code: '1-23',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.stars[0].collected && s.stars[1].collected', maxMs: 4000 },
      { kind: 'tapBlower', blower: 2 },
      { kind: 'waitFor', cond: 's.stars[2].collected', maxMs: 3000 },
      { kind: 'tapBlower', blower: 3 },
      { kind: 'wait', sec: 4 },
    ],
    note: '切顶部绳，糖果下落收左两星 (466,612)/(536,635)；点左下蓝壶 (350,650) 斜向右上吹过右星 (780,380)；再点右侧蓝壶 (1240,360) 把糖果吹回大叶上的团仔嘴 (810,675)。',
  },
  '1-24': {
    code: '1-24',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.candy.y >= 258 && s.candy.vy > 0', maxMs: 2000 },
      { kind: 'tapBlower', blower: 1 },
      { kind: 'waitFor', cond: 's.stars[2].collected && s.candy.x >= 850 && s.candy.y >= 455', maxMs: 3000 },
      { kind: 'tapBlower', blower: 2 },
      { kind: 'wait', sec: 4 },
    ],
    note: '切顶部绳，糖果下落到约 (464,270) 时点左蓝壶 (340,330) 向右吹，穿过 (573,341)/(718,344) 两星并落进杯叶减速，越过右壁时收 (808,481) 星；再点右蓝壶 (980,380) 斜向左下吹回团仔嘴 (620,690)。',
  },
  ...CHAPTER2_SOLUTIONS,
};
