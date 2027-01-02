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
  /** 不可伸长但可松弛：仅拉直时约束为绳长（超过 l0 才拉回），松弛时不推离（2-3/2-4 摆绳） */
  readonly inextensible?: boolean;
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
  /**
   * true 时 activeFrom / activeUntil 改为相对「首次切绳/首次解除 hold 的时刻」计时，
   * 且首切前红绳不触发；缺省 false 保持相对 physicsTime 的旧语义
   */
  readonly relativeToFirstCut?: boolean;
  /**
   * 糖果落到该红绳并滑到指定端附近时永久收起该红绳（'a' = ax,ay 端；'b' = bx,by 端）
   */
  readonly retractAtCandyEnd?: 'a' | 'b';
  /** retractAtCandyEnd 触发前要求已激活的另一条红绳索引（2-2：等左下嘟嘟拉出下绳后上绳再收） */
  readonly retractRequiresActive?: number;
  /** retractAtCandyEnd 的端部/贴绳判定容差（世界像素，默认 90） */
  readonly retractTolerance?: number;
  /**
   * 事件出现：所列吊绳全部被割断后才出现（首切前不出现，出现后保持；
   * 与 appearWhenCandyAboveY 同时给出时须同时满足）
   */
  readonly appearWhenRopesCut?: readonly number[];
  /** 已收起的红绳在所列吊绳全部被割断后重新伸出（2-4 上红绳：团仔离开后收回，切左吊绳再伸出接糖） */
  readonly reappearWhenRopesCut?: readonly number[];
  /** 事件出现：糖果中心 y <= 该值（升到该高度以上）后出现，出现后保持 */
  readonly appearWhenCandyAboveY?: number;
  /** 事件收起：团仔贴到指定索引红绳（例如从绳上滑落到下一条红绳）后本绳永久收起 */
  readonly retractWhenMouthOnRedRope?: number;
  /** 团仔贴在本红绳上且中心 x <= 该值时本绳收起（2-4 团仔沿上红绳滑到左端后上绳收起，团仔落到下绳左下） */
  readonly retractWhenMouthXAtMost?: number;
  /** retractWhenMouthOnRedRope 的贴绳判定容差（世界像素，默认 18） */
  readonly retractMouthTolerance?: number;
  /** 未激活时隐藏嘟嘟（2-3 拉出前、2-4 上绳收回后） */
  readonly hideDuduWhenInactive?: boolean;
  /** 事件收回附加条件：糖果已收集指定索引星（与其他收回条件同时满足才收） */
  readonly retractWhenStarCollected?: number;
  /** 事件收回附加条件：糖果中心 x <= 该值（2-4 糖沿上红绳返回左侧时收上绳） */
  readonly retractWhenCandyXAtMost?: number;
  /** 事件收回附加条件：团仔已贴到指定索引红绳（2-4 团仔换乘到下红绳后） */
  readonly retractRequiresMouthOnRedRope?: number;
  /** 单向红绳：只从上方承接糖果，糖果/气球从下方上升时穿过 */
  readonly oneWayTop?: boolean;
}

/** 可移动团仔（坐红绳滑索 / 水中上浮 / 落到平台） */
export interface MouthMotionDef {
  /** 开局团仔位置（缺省用 level.mouth；2-4 开局坐在上红绳上） */
  readonly start?: Vec2;
  /** 与当前活跃红绳线段做圆-线段碰撞（低摩擦 0.1、低回弹 0.05） */
  readonly supportRedRopes?: boolean;
  /** 关卡有 waterY 时在水中上浮到水面附近 */
  readonly waterFloat?: boolean;
  /** 下落至此高度停住（团仔中心 y = floorY - radius） */
  readonly floorY?: number;
  /** 碰撞半径（默认 44） */
  readonly radius?: number;
  /** 首切保持期间团仔仍沿红绳滑动（2-4 开局团仔自己滑到左下） */
  readonly movesDuringHold?: boolean;
  /** 团仔身体接触也收星（2-4 团仔滑到左下时收左下星） */
  readonly collectStars?: boolean;
  /** 团仔水平下限（2-4 滑到左下嘴边后停在原地不再滑出屏幕） */ readonly minX?: number;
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
  /** 碰撞回弹（缺省沿用 LEAF_REST 0.05；2-3 右岩壁需要较高回弹让糖果反弹回左） */
  readonly restitution?: number;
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
  /** carrier 模式（1-13）：圆点直线轨迹 [起点, 中点控制点, 终点]（二次贝塞尔控制点取中点即直线） */
  readonly carrierPath?: readonly Vec2[];
  /** 悬吊圆木静止中心（默认 trackY+bodyOffsetY） */
  readonly carrierGrab?: Vec2;
  /** 携带圆木飞行终点 */
  readonly carrierEnd?: Vec2;
  /** 旧抓取点到终点的二次贝塞尔控制点（兼容保留；carrier 飞行改用 carrierPath） */
  readonly carrierEndCtrl?: Vec2;
  readonly carrierFlySec?: number;
  readonly carrierReturnSec?: number;
  readonly carrierLogRadius?: number;
  /** 被抓走后圆木相对 Roto 本体中心的下垂偏移（默认 50） */
  readonly carrierLogCarryDy?: number;
  /** 被抓走后圆木相对 Roto 本体中心的水平偏移（默认 0；正值让圆木盘位于 Roto 右下） */
  readonly carrierLogCarryDx?: number;
  /** 顶部两个悬吊锚点（仅渲染） */
  readonly carrierCandyAnchor?: Vec2;
  readonly carrierLogAnchor?: Vec2;
  /** 旧糖果脱绳初速度（兼容保留；1-13 已改为无水平初速度竖直下落，引擎不再使用） */
  readonly carrierReleaseVx?: number;
  readonly carrierReleaseVy?: number;
  /** 1-13 carrier：糖果随圆木盘移动到该进度（carrierT）时从盘左侧滚落（默认 0.8） */
  readonly carrierDropT?: number;
  /** 1-13 carrier：糖果从盘左侧滚落瞬间水平初速度（默认 -230，向左） */
  readonly carrierDropVx?: number;
  /** 1-13 carrier：糖果从盘左侧滚落瞬间竖直初速度（默认 -20，略向上） */
  readonly carrierDropVy?: number;
  /** 1-13 carrier：糖果落到圆木盘顶的额外判定容差像素（默认 0） */
  readonly carrierCatchTol?: number;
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

/** 1-16 专用：顶部三锚点三根可切吊绳（顶/右/下）+ 长叶平台 + 左下吹风送团仔 */
export interface Hang16Def {
  /** 锚点顺序：0=顶 (560,80)、1=右 (735,248)、2=下 (563,390) */
  readonly anchors: readonly [Vec2, Vec2, Vec2];
  readonly candyStart: Vec2;
  readonly omStart: Vec2;
  readonly omEnd: Vec2;
  /** 团仔被左下吹风壶沿叶滚到右端的路径（含起点与终点） */
  readonly omPath: readonly Vec2[];
  /** 底部深绿长叶顶缘折线（与 leaves[0].points 一致，供参考/调试） */
  readonly leafPath?: readonly Vec2[];
}

/** 1-17 专用：双红气球 + 糖果 + 上下圆木竖直链；真实物理（独立浮力气球、绳约束、蓝壶真实风场） */
export interface Blow17Def {
  /** 两颗红气球初始位置 [左, 右] */
  readonly balloons: readonly [Vec2, Vec2];
  /** 气球半径 */
  readonly balloonRadius: number;
  /** 糖果初始位置 */
  readonly candyStart: Vec2;
  /** 上圆木（绳连糖果下方，全程随链运动） */
  readonly upperLog: { readonly x: number; readonly y: number; readonly r: number };
  /** 下圆木（弱连接于上圆木下方，首次破球冲击后脱开坠落） */
  readonly lowerLog: { readonly x: number; readonly y: number; readonly r: number };
  /** 底部深绿叶碗（真实碰撞与视觉） */
  readonly bowl: { readonly x: number; readonly y: number; readonly r: number };
  /** 团仔（嘴）位置 */
  readonly omStart: Vec2;
}

/** 1-18 专用：Roto 沿点线轨迹往返巡逻/搬运（轨迹使用关卡 upperTrack / lowerTrack） */
export interface Relay18RotoDef {
  readonly start: Vec2;
  readonly speed: number;
  /** 初始沿点线的弧长位置（0 = 轨迹起点） */
  readonly startDist: number;
  /** 初始行进方向（+1 沿点线向后，-1 沿点线向前） */
  readonly startDir: number;
  /** 携带物体相对 Roto 中心的竖直偏移（向下为正） */
  readonly carryOffsetY: number;
}

/** 1-18 专用：真实物理 —— 双悬吊绳可分别划断，圆木/糖果/团仔自由下落，双 Roto 沿点线抓取搬运 */
export interface Relay18Def {
  /** [左锚点, 右锚点]（顶部弯枝上，左挂圆木，右挂糖果） */
  readonly anchors: readonly [Vec2, Vec2];
  readonly log: { readonly x: number; readonly y: number; readonly r: number };
  readonly candyR: number;
  readonly omStart: Vec2;
  readonly omR: number;
  /** 中间椭圆叶台（团仔初始所坐） */
  readonly platform: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
  /** 底部左侧深绿碗叶与嘴位置 */
  readonly bowl: {
    readonly x: number;
    readonly y: number;
    readonly rx: number;
    readonly ry: number;
    readonly mouthX: number;
    readonly mouthY: number;
  };
  /** 上方圆点弧线轨道（Roto A 往返） */
  readonly upperTrack: readonly Vec2[];
  /** 下方圆点轨道（Roto B 往返） */
  readonly lowerTrack: readonly Vec2[];
  readonly rotoA: Relay18RotoDef;
  readonly rotoB: Relay18RotoDef;
  /** Roto A 沿上轨返回左端时的放糖弧长位置 */
  readonly releaseDistA: number;
  /** Roto A 带圆木到右端前多少像素处松手 */
  readonly logDropBackA: number;
  /** 抓取额外半径（中心距 = 物体半径 + grabReach） */
  readonly grabReach: number;
  /** Roto B 追逐坠落团仔的沿轨速度 */
  readonly chaseSpeed: number;
  /** Roto B 携带团仔送往左端的速度 */
  readonly deliverSpeed: number;
  /** 接力超时（秒） */
  readonly relayTimeoutSec: number;
}

/** 1-19 专用：真实物理 —— 划断顶绳落糖、点 Roto 沿点线搬运圆木撞散 A 字木屋、气球脱离上浮、带糖过三星送团仔 */
export interface Carry19FrameDef {
  readonly top: Vec2;
  readonly leftFoot: Vec2;
  readonly rightFoot: Vec2;
  readonly roofHalfWidth: number;
  readonly baseInset: number;
}

export interface Carry19Def {
  readonly anchor: Vec2;
  readonly candyStart: Vec2;
  readonly candyR: number;
  /** 上叶杯（椭圆浅杯，左侧托住落糖，右上栖架托住圆木） */
  readonly cup: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
  /** 杯内蓝色鱼形装饰（仅视觉，点按无效果） */
  readonly fish: { readonly x: number; readonly y: number };
  readonly log: { readonly x: number; readonly y: number; readonly r: number };
  /** 圆木初始栖架（上叶杯右上沿） */
  readonly logPerch: { readonly x1: number; readonly x2: number; readonly y: number };
  /** 圆木最终落点参考（碗叶团仔右侧，非脚本强制） */
  readonly logEnd: Vec2;
  readonly balloon: { readonly x: number; readonly y: number; readonly r: number };
  readonly balloonRopeEnd: Vec2;
  readonly frame: Carry19FrameDef;
  /** 底部深绿碗叶（椭圆近似） */
  readonly bowl: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
  readonly omStart: Vec2;
  readonly rotoStart: Vec2;
  /** 小飞侠巡逻点线弧（左→右） */
  readonly track: readonly Vec2[];
  readonly patrolSpeed: number;
  readonly flySpeed: number;
  /** 携带糖果经过的星位路线（糖果中心轨迹，最后到团仔嘴） */
  readonly carryPath: readonly Vec2[];
  readonly grabReach: number;
  /** 携带圆木撞向木屋的目标点（Roto 位置） */
  readonly knockPoint: Vec2;
  readonly knockSpeed: number;
  readonly timeoutSec: number;
}

export interface Lift20BalloonDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** 1-20 专用：切底绳 → 三红气球托糖上升 → 点蓝壶吹风沿弧线过三星进团仔嘴 */
export interface Lift20Def {
  /** 底部蓝色锚点（底绳上端，可划断） */
  readonly anchor: Vec2;
  /** 底绳中点（提示/命中参考） */
  readonly ropeMid: Vec2;
  readonly candyStart: Vec2;
  /** 切绳后上升悬停点 */
  readonly riseEnd: Vec2;
  readonly riseSec: number;
  /** 三只红气球 [中间, 左, 右] 初始位置 */
  readonly balloons: readonly [Lift20BalloonDef, Lift20BalloonDef, Lift20BalloonDef];
  /** 左上蓝色吹风壶 */
  readonly blower: { readonly x: number; readonly y: number; readonly r: number; readonly dirX: number; readonly dirY: number };
  readonly omStart: Vec2;
  readonly rotoStart: Vec2;
  /** 奶白圆点弧线巡逻轨道（往返） */
  readonly track: readonly Vec2[];
  readonly patrolSpeed: number;
  /** 吹风运送路径（含起点与团仔嘴终点） */
  readonly carryPath: readonly Vec2[];
  readonly carrySec: number;
  /** 四条深绿弯叶臂（上左托壶 / 上右托团仔 / 下左气球钩 / 下右气球钩） */
  readonly leafArms: readonly (readonly Vec2[])[];
}

export interface Net21LogDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** 悬挂该圆木的气球索引（0 左 / 2 上右 / 3 右） */
  readonly balloon: number;
  readonly fallSec: number;
  readonly endY: number;
  /** 坠落经过可收的星索引（-1 表示无） */
  readonly star: number;
}

/** 1-21 专用：四红气球点破 → 三圆木坠落收星 → 糖果沿路径收星进团仔嘴 */
export interface Net21Def {
  /** 四只红气球 [左 B0, 上左 B1, 上右 B2, 右 B3] */
  readonly balloons: readonly [Lift20BalloonDef, Lift20BalloonDef, Lift20BalloonDef, Lift20BalloonDef];
  /** 三只大年轮圆木 [左 L0, 中 L1, 右 L2] */
  readonly logs: readonly [Net21LogDef, Net21LogDef, Net21LogDef];
  readonly candyStart: Vec2;
  readonly omStart: Vec2;
  /** 气球绳连接目标 ['log0','candy','log1','log2'] 对应四只气球 */
  readonly ropeTargets: readonly [string, string, string, string];
  /** 棕色木棍连接（节点名：log0/log1/log2/candy） */
  readonly sticks: readonly (readonly [string, string])[];
  readonly carryPath: readonly Vec2[];
  readonly carrySec: number;
  readonly leaves: {
    readonly top: { readonly x: number; readonly y: number; readonly r: number };
    readonly mid: { readonly x: number; readonly y: number; readonly r: number };
    readonly boat: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
    readonly bowl: { readonly x1: number; readonly x2: number; readonly topY: number; readonly bottomY: number };
  };
}

/** 1-22 专用：双 Roto 沿圆点轨道搬糖/圆木，划断两条棕色绳后圆木落左下、糖果经木板坠星被接进团仔嘴 */
export interface Relay22Def {
  readonly candyStart: Vec2;
  readonly logStart: Vec2;
  readonly logR: number;
  readonly rotoAStart: Vec2;
  readonly rotoAPatrol: { readonly xMin: number; readonly xMax: number; readonly y: number; readonly speed: number };
  readonly rotoBStart: Vec2;
  readonly rotoBTrack: readonly Vec2[];
  readonly rotoBPatrolMaxT: number;
  readonly rotoBSpeed: number;
  readonly candyOffset: Vec2;
  readonly logOffset: Vec2;
  /** 两条绳的固定端点 [rope0 上板左顶, rope1 下板右顶] */
  readonly ropeAnchors: readonly [Vec2, Vec2];
  readonly logRest: Vec2;
  readonly logFallSec: number;
  readonly dropPoint: Vec2;
  readonly candyDropCarry: Vec2;
  readonly candyDropSec: number;
  readonly candyLand: Vec2;
  readonly candyLandSec: number;
  readonly candyRollEnd: Vec2;
  readonly candyRollSec: number;
  readonly candyFallPath: readonly Vec2[];
  readonly candyFallSec: number;
  readonly catchPoint: Vec2;
  readonly rotoBFlySec: number;
  readonly carryPath: readonly Vec2[];
  readonly carrySec: number;
  readonly topTrack: readonly Vec2[];
  readonly midTrack: readonly Vec2[];
  readonly topPlank: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly thickness: number };
  readonly bottomPlank: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly thickness: number };
  readonly leafBeds: readonly (readonly [Vec2, Vec2])[];
  readonly pillars: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
  readonly uChair: readonly Vec2[];
}

/** 1-23 专用：顶部弯叶摇篮 + 双蓝壶 + 双圆木 + 悬吊木板 + 叶台糖果双绳 */
export interface Cradle23Def {
  readonly candyStart: Vec2;
  readonly omStart: Vec2;
  readonly tray: readonly Vec2[];
  readonly blowers: readonly {
    readonly x: number;
    readonly y: number;
    readonly r: number;
    readonly dirX: number;
    readonly dirY: number;
  }[];
  readonly logs: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly logBar: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };
  readonly rope0Top: Vec2;
  readonly rope0Bottom: Vec2;
  readonly rope1Top: Vec2;
  readonly rope1Bottom: Vec2;
  readonly ropeFixedTop: Vec2;
  readonly ropeFixedBottom: Vec2;
  readonly plank: {
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly thickness: number;
    readonly pivotX: number;
    readonly pivotY: number;
    readonly tiltAngle: number;
    readonly tiltSec: number;
  };
  readonly smallLeaf: readonly Vec2[];
  readonly bigLeaf: readonly Vec2[];
  readonly anchorRing: Vec2;
  readonly flyPath: readonly Vec2[];
  readonly flySec: number;
  readonly slidePath: readonly Vec2[];
  readonly slideSec: number;
  readonly swingPath: readonly Vec2[];
  readonly swingSec: number;
  readonly blowSec: number;
}

export interface Claw24Def {
  readonly track: { readonly x1: number; readonly x2: number; readonly y: number; readonly gap: number };
  readonly rotoStart: Vec2;
  readonly rotoEnd: Vec2;
  readonly candyStart: Vec2;
  readonly omStart: Vec2;
  readonly claw: readonly Vec2[];
  readonly blower: { readonly x: number; readonly y: number; readonly r: number; readonly dirX: number; readonly dirY: number };
  readonly logStart: Vec2;
  readonly logEnd: Vec2;
  readonly logR: number;
  readonly bowl: readonly Vec2[];
  readonly bowlThickness: number;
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
  /** 1-16 专用：三锚点三吊绳 + 长叶平台 + 左下吹风送团仔 */
  readonly hang16?: Hang16Def;
  /** 1-17 专用：双红气球 + 糖果 + 双圆木盘，点破气球后吹风摆荡 */
  readonly blow17?: Blow17Def;
  /** 1-18 专用：双 Roto 接力运送糖果与团仔到左下碗叶 */
  readonly relay18?: Relay18Def;
  /** 1-19 专用：切绳+点气球双步触发（蓝壶吹木、木屋解体、Roto 携糖过三星） */
  readonly carry19?: Carry19Def;
  /** 1-20 专用：切底绳托糖上升 + 点蓝壶吹风运糖进团仔嘴 */
  readonly lift20?: Lift20Def;
  /** 1-21 专用：四红气球点破 → 三圆木坠落收星 → 糖果沿路径收星进团仔嘴 */
  readonly net21?: Net21Def;
  /** 1-22 专用：双 Roto 携糖/圆木巡逻，划断两绳后接力运送收三星进团仔嘴 */
  readonly relay22?: Relay22Def;
  /** 1-23 专用：弯叶摇篮双蓝壶 + 圆木悬吊木板 + 糖果双绳 + 滑梯送糖 */
  readonly cradle23?: Cradle23Def;
  /** 1-24 专用：顶部圆点轨道 Roto 携糖 + 三爪深绿叶杯 + 单蓝壶吹圆木换槽 + 糖果飞星进团仔 */
  readonly claw24?: Claw24Def;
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
    hint: '先划断两条圆木链中间的绳子，让圆木盘向两侧垂落让出通道；再点按小飞侠松开团仔，团仔穿过三颗星落进碗里吃糖。',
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
      omNomDy: 54,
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
    hint: '先划断右边绑着圆木盘的绳子，小飞侠会接住圆木盘沿点线轨道来回巡回；再划断糖果绳，糖果由圆木盘顶着沿大斜叶向左上移动，到顶端后从左侧滚落穿过三颗星；回程圆木盘还会把挡路的糖果向右推，最后滚进团仔嘴里。',
    candy: { x: 699, y: 254 },
    ropes: [],
    stars: [
      { x: 592, y: 269 },
      { x: 426, y: 544 },
      { x: 617, y: 694 },
    ],
    mouth: { x: 850, y: 790 },
    mouthRadius: 100,
    starRadius: 100,
    airDamping: 0.08,
    leafFriction: 0.6,
    leaves: [
      {
        // 中央大斜叶：上缘贴近圆木巡回路径下方，缝隙远小于糖果直径以防漏糖
        points: [
          { x: 544, y: 309 },
          { x: 660, y: 452 },
          { x: 824, y: 656 },
        ],
        thickness: 44,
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
        { x: 693, y: 394.5 },
        { x: 553, y: 221 },
      ],
      carrierGrab: { x: 842, y: 256 },
      carrierEnd: { x: 553, y: 221 },
      carrierEndCtrl: { x: 693, y: 394.5 },
      carrierFlySec: 1.8,
      carrierReturnSec: 1.8,
      carrierLogRadius: 44,
      carrierLogCarryDy: 55,
      // 正值让圆木盘位于 Roto 右下
      carrierLogCarryDx: 31,
      carrierCandyAnchor: { x: 697, y: 98 },
      carrierLogAnchor: { x: 841, y: 94 },
      carrierReleaseVx: 0,
      carrierReleaseVy: 0,
      carrierDropT: 0.7,
      carrierDropVx: -360,
      carrierDropVy: -180,
      carrierCatchTol: 0,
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
    hint: '先点破一只红气球；圆木盘会沿大叶滑动带动糖果荡过三颗星；等糖果悬停后，点破剩下的红气球，糖果落进团仔嘴里。',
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
          { x: 360, y: 750 },
          { x: 485, y: 748 },
          { x: 592, y: 704 },
          { x: 710, y: 603 },
          { x: 790, y: 580 },
          { x: 852, y: 577 },
          { x: 908, y: 618 },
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
      hover: { x: 558, y: 468 },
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
        { x: 754, y: 536, r: 54, rest: { x: 499, y: 688 } },
        { x: 872, y: 536, r: 54, rest: { x: 1130, y: 900 } },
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
    hint: '点按左右蓝色喷壶把木秋千吹得左右摆动，收两侧星星；再划断吊绳让团仔落到大叶上，喷壶会把它送到右端吃糖。',
    candy: { x: 819, y: 754 },
    staticCandy: true,
    ropes: [],
    stars: [
      { x: 424, y: 290 },
      { x: 848, y: 267 },
      { x: 600, y: 655 },
    ],
    mouth: { x: 819, y: 754 },
    mouthRadius: 90,
    starRadius: 115,
    leaves: [
      {
        points: [
          { x: 370, y: 560 },
          { x: 400, y: 700 },
          { x: 500, y: 790 },
          { x: 650, y: 810 },
          { x: 755, y: 784 },
          { x: 815, y: 760 },
          { x: 842, y: 690 },
          { x: 860, y: 560 },
        ],
        thickness: 64,
        kind: 'bowl',
        seed: 151,
      },
    ],
    blowers: [
      { x: 420, y: 530, dirX: 1, dirY: -0.28, radius: 52 },
      { x: 855, y: 530, dirX: -1, dirY: -0.28, radius: 52 },
    ],
    cradle15: {
      anchors: [
        { x: 537, y: 136 },
        { x: 740, y: 136 },
      ],
      ropeEnds: [
        { x: 545, y: 350 },
        { x: 755, y: 350 },
      ],
      omStart: { x: 650, y: 405 },
      board: { x1: 525, y1: 468, x2: 775, y2: 468, thickness: 32 },
      columns: [
        { x: 545, y1: 348, y2: 468, width: 30 },
        { x: 755, y1: 348, y2: 468, width: 30 },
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
        { x: 819, y: 754 },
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
    hint: '依次划断吊绳让糖果逐级摆落，点按左上/右中吹风壶推动糖果穿过三颗星；点左下吹风壶把团仔沿叶吹到右端，糖果滚进嘴里。',
    candy: { x: 562, y: 258 },
    ropes: [],
    stars: [
      { x: 728, y: 386 },
      { x: 538, y: 513 },
      { x: 810, y: 627 },
    ],
    mouth: { x: 790, y: 735 },
    mouthRadius: 90,
    starRadius: 115,
    leaves: [
      {
        points: [
          { x: 355, y: 585 },
          { x: 430, y: 655 },
          { x: 540, y: 735 },
          { x: 700, y: 780 },
          { x: 840, y: 755 },
          { x: 930, y: 730 },
        ],
        thickness: 40,
        kind: 'leaf',
        seed: 161,
      },
    ],
    blowers: [
      { x: 420, y: 240, dirX: 1, dirY: 0, force: 6200, duration: 1.2, halfWidth: 230, reach: 760, radius: 56 },
      { x: 855, y: 445, dirX: -1, dirY: 0, force: 6200, duration: 1.2, halfWidth: 230, reach: 760, radius: 56 },
      { x: 405, y: 650, dirX: 1, dirY: 0, force: 5200, duration: 1.6, halfWidth: 220, reach: 720, radius: 56 },
    ],
    hang16: {
      anchors: [
        { x: 560, y: 80 },
        { x: 735, y: 248 },
        { x: 563, y: 390 },
      ],
      candyStart: { x: 562, y: 258 },
      omStart: { x: 545, y: 690 },
      omEnd: { x: 790, y: 735 },
      omPath: [
        { x: 545, y: 690 },
        { x: 600, y: 742 },
        { x: 690, y: 770 },
        { x: 790, y: 735 },
      ],
      leafPath: [
        { x: 355, y: 585 },
        { x: 430, y: 655 },
        { x: 540, y: 735 },
        { x: 700, y: 780 },
        { x: 840, y: 755 },
        { x: 930, y: 730 },
      ],
    },
  },

  // ---------------------------------------------------------------- 1-17
  {
    id: 17,
    code: '1-17',
    chapter: 1,
    index: 17,
    name: '复刻 1-17',
    hint: '两颗红气球可以分别点破：先破一颗，剩下的气球会吊着糖果和上圆木摆动，下圆木随即坠落。点按左右吹风壶（蓝壶）吹风，把摆链吹过三颗星；看准时机点破最后一颗气球，让糖果落进团仔嘴里。',
    candy: { x: 710, y: 242 },
    ropes: [],
    stars: [
      { x: 569, y: 332 },
      { x: 783, y: 477 },
      { x: 772, y: 649 },
    ],
    mouth: { x: 770, y: 725 },
    mouthRadius: 72,
    starRadius: 80,
    blowers: [
      { x: 450, y: 470, dirX: 1, dirY: -0.25, force: 4600, duration: 0.6, halfWidth: 360, reach: 900, radius: 60 },
      { x: 845, y: 235, dirX: -1, dirY: 0.45, force: 3800, duration: 0.4, halfWidth: 220, reach: 700, radius: 60 },
    ],
    blow17: {
      balloons: [
        { x: 668, y: 143 },
        { x: 744, y: 143 },
      ],
      balloonRadius: 40,
      candyStart: { x: 710, y: 242 },
      upperLog: { x: 705, y: 357, r: 45 },
      lowerLog: { x: 700, y: 513, r: 57 },
      bowl: { x: 785, y: 895, r: 105 },
      omStart: { x: 770, y: 725 },
    },
  },

  // ---------------------------------------------------------------- 1-18
  {
    id: 18,
    code: '1-18',
    chapter: 1,
    index: 18,
    name: '复刻 1-18',
    hint: '先划断左绳，让圆木落下被小飞侠接住，沿点线飞向右侧收星并撞落中叶台上的团仔，另一只小飞侠会把他接进左下碗里；再等小飞侠飞回右侧时划断右绳，糖果会被带回左端落下，穿过两颗星掉进团仔嘴里。',
    holdUntilFirstCut: false,
    staticCandy: true,
    candy: { x: 843, y: 259 },
    ropes: [],
    stars: [
      { x: 472, y: 529 },
      { x: 836, y: 509 },
      { x: 482, y: 771 },
    ],
    mouth: { x: 490, y: 825 },
    mouthRadius: 62,
    starRadius: 40,
    airDamping: 0.08,
    leafFriction: 0.35,
    relay18: {
      anchors: [
        { x: 466, y: 105 },
        { x: 841, y: 103 },
      ],
      log: { x: 470, y: 256, r: 44 },
      candyR: 31,
      omStart: { x: 650, y: 412 },
      omR: 42,
      platform: { x: 650, y: 490, rx: 68, ry: 22 },
      bowl: { x: 490, y: 815, rx: 130, ry: 45, mouthX: 490, mouthY: 825 },
      upperTrack: [
        { x: 430, y: 385 },
        { x: 465, y: 400 },
        { x: 540, y: 345 },
        { x: 650, y: 325 },
        { x: 780, y: 410 },
        { x: 845, y: 520 },
      ],
      lowerTrack: [
        { x: 835, y: 595 },
        { x: 770, y: 630 },
        { x: 680, y: 641 },
        { x: 580, y: 636 },
        { x: 495, y: 605 },
      ],
      rotoA: {
        start: { x: 465, y: 400 },
        speed: 110,
        startDist: 38.08,
        startDir: -1,
        carryOffsetY: 20,
      },
      rotoB: {
        start: { x: 835, y: 595 },
        speed: 120,
        startDist: 0,
        startDir: 1,
        carryOffsetY: 30,
      },
      releaseDistA: 46,
      logDropBackA: 60,
      grabReach: 46,
      chaseSpeed: 320,
      deliverSpeed: 140,
      relayTimeoutSec: 30,
    },
  },

  // ---------------------------------------------------------------- 1-19
  {
    id: 19,
    code: '1-19',
    chapter: 1,
    index: 19,
    name: '复刻 1-19',
    hint: '先划断顶部绳子让糖果落下；点按小飞侠沿点线飞行，抓起上叶杯的圆木撞散木屋，红气球会脱离屋顶飘走；小飞侠再接住糖果，依次经过三颗星送进团仔嘴里。',
    holdUntilFirstCut: false,
    staticCandy: true,
    candy: { x: 563, y: 260 },
    ropes: [],
    stars: [
      { x: 848, y: 439 },
      { x: 446, y: 584 },
      { x: 527, y: 629 },
    ],
    mouth: { x: 680, y: 744 },
    mouthRadius: 78,
    starRadius: 58,
    airDamping: 0.08,
    leafFriction: 0.35,
    carry19: {
      anchor: { x: 656, y: 105 },
      candyStart: { x: 563, y: 260 },
      candyR: 28,
      cup: { x: 650, y: 345, rx: 135, ry: 58 },
      fish: { x: 660, y: 345 },
      log: { x: 731, y: 247, r: 37 },
      logPerch: { x1: 696, x2: 768, y: 284 },
      logEnd: { x: 740, y: 752 },
      balloon: { x: 662, y: 454, r: 40 },
      balloonRopeEnd: { x: 658, y: 600 },
      frame: {
        top: { x: 658, y: 600 },
        leftFoot: { x: 590, y: 755 },
        rightFoot: { x: 742, y: 755 },
        roofHalfWidth: 44,
        baseInset: 14,
      },
      bowl: { x: 650, y: 830, rx: 150, ry: 55 },
      omStart: { x: 680, y: 738 },
      rotoStart: { x: 840, y: 360 },
      track: [
        { x: 510, y: 415 },
        { x: 600, y: 432 },
        { x: 700, y: 430 },
        { x: 790, y: 405 },
        { x: 870, y: 365 },
      ],
      patrolSpeed: 260,
      flySpeed: 420,
      carryPath: [
        { x: 446, y: 584 },
        { x: 527, y: 629 },
        { x: 848, y: 439 },
        { x: 680, y: 744 },
      ],
      grabReach: 34,
      knockPoint: { x: 658, y: 536 },
      knockSpeed: 150,
      timeoutSec: 45,
    },
  },

  // ---------------------------------------------------------------- 1-20
  {
    id: 20,
    code: '1-20',
    chapter: 1,
    index: 20,
    name: '复刻 1-20',
    hint: '划断底部绳子让三只红气球托起糖果；按顺序点破气球，借浮力漂移收齐三颗星，再让糖果飘进右上团仔的嘴里（左上吹风壶可吹风微调）。',
    staticCandy: true,
    candy: { x: 641, y: 700 },
    ropes: [],
    stars: [
      { x: 639, y: 453 },
      { x: 433, y: 608 },
      { x: 728, y: 612 },
    ],
    mouth: { x: 780, y: 315 },
    mouthRadius: 78,
    starRadius: 115,
    leaves: [],
    blowers: [{ x: 480, y: 260, dirX: 0.65, dirY: 0.75, radius: 62, halfWidth: 100, force: 1400, duration: 1.2 }],
    lift20: {
      anchor: { x: 640, y: 839 },
      ropeMid: { x: 640, y: 770 },
      candyStart: { x: 641, y: 700 },
      riseEnd: { x: 641, y: 565 },
      riseSec: 0.6,
      balloons: [
        { x: 433, y: 598, r: 40 },
        { x: 641, y: 595, r: 40 },
        { x: 859, y: 606, r: 40 },
      ],
      blower: { x: 480, y: 260, r: 62, dirX: 0.65, dirY: 0.75 },
      omStart: { x: 780, y: 315 },
      rotoStart: { x: 637, y: 295 },
      track: [
        { x: 637, y: 295 },
        { x: 680, y: 285 },
        { x: 725, y: 290 },
        { x: 765, y: 305 },
        { x: 780, y: 315 },
      ],
      patrolSpeed: 8,
      carryPath: [
        { x: 641, y: 565 },
        { x: 540, y: 595 },
        { x: 470, y: 608 },
        { x: 433, y: 608 },
        { x: 520, y: 618 },
        { x: 640, y: 618 },
        { x: 728, y: 612 },
        { x: 805, y: 560 },
        { x: 835, y: 450 },
        { x: 800, y: 360 },
        { x: 780, y: 315 },
      ],
      carrySec: 2.6,
      leafArms: [
        [
          { x: 405, y: 355 },
          { x: 480, y: 345 },
          { x: 560, y: 362 },
        ],
        [
          { x: 705, y: 368 },
          { x: 790, y: 355 },
          { x: 875, y: 378 },
        ],
        [
          { x: 390, y: 545 },
          { x: 430, y: 552 },
          { x: 470, y: 562 },
        ],
        [
          { x: 830, y: 562 },
          { x: 875, y: 555 },
          { x: 915, y: 548 },
        ],
      ],
    },
  },

  // ---------------------------------------------------------------- 1-21
  {
    id: 21,
    code: '1-21',
    chapter: 1,
    index: 21,
    name: '复刻 1-21',
    hint: '逐个点破红气球并划断棕色绳，让圆木与糖果真实摆动坠落；先收右上与左侧星星，再让糖果落到碗里团仔的嘴中。',
    candy: { x: 572, y: 431 },
    ropes: [],
    staticCandy: true,
    balloons: [],
    stars: [
      { x: 728, y: 333 },
      { x: 420, y: 679 },
      { x: 708, y: 691 },
    ],
    mouth: { x: 592, y: 750 },
    mouthRadius: 82,
    starRadius: 80,
    net21: {
      balloons: [
        { x: 436, y: 318, r: 40 },
        { x: 569, y: 248, r: 40 },
        { x: 718, y: 269, r: 40 },
        { x: 875, y: 322, r: 40 },
      ],
      logs: [
        { x: 455, y: 516, r: 44, balloon: 0, fallSec: 1.2, endY: 1040, star: -1 },
        { x: 707, y: 449, r: 41, balloon: 2, fallSec: 1.3, endY: 1040, star: -1 },
        { x: 869, y: 520, r: 41, balloon: 3, fallSec: 1.1, endY: 1040, star: -1 },
      ],
      candyStart: { x: 572, y: 431 },
      omStart: { x: 592, y: 750 },
      ropeTargets: ['log0', 'candy', 'log1', 'log2'],
      sticks: [
        ['log0', 'candy'],
        ['candy', 'log1'],
        ['log1', 'log2'],
      ],
      carryPath: [
        { x: 565, y: 425 },
        { x: 630, y: 365 },
        { x: 700, y: 340 },
        { x: 735, y: 335 },
        { x: 780, y: 430 },
        { x: 760, y: 560 },
        { x: 680, y: 660 },
        { x: 600, y: 730 },
      ],
      carrySec: 2.4,
      leaves: {
        top: { x: 585, y: 135, r: 108 },
        mid: { x: 590, y: 575, r: 78 },
        boat: { x: 855, y: 655, rx: 85, ry: 38 },
        bowl: { x1: 515, x2: 735, topY: 790, bottomY: 880 },
      },
    },
  },

  // ---------------------------------------------------------------- 1-22
  {
    id: 22,
    code: '1-22',
    chapter: 1,
    index: 22,
    name: '复刻 1-22',
    hint: '看准小飞虫带着糖果或圆木经过木板时划断棕色绳，让它们落到木板上；小飞虫会接住糖果绕一圈，再松爪送进团仔嘴里。',
    holdUntilFirstCut: true,
    staticCandy: true,
    candy: { x: 776, y: 190 },
    ropes: [],
    stars: [
      { x: 848, y: 439 },
      { x: 437, y: 612 },
      { x: 754, y: 737 },
    ],
    mouth: { x: 812, y: 780 },
    mouthRadius: 90,
    starRadius: 78,
    relay22: {
      candyStart: { x: 776, y: 190 },
      logStart: { x: 477, y: 562 },
      logR: 46,
      rotoAStart: { x: 785, y: 130 },
      rotoAPatrol: { xMin: 424, xMax: 785, y: 130, speed: 62 },
      rotoBStart: { x: 480, y: 492 },
      rotoBTrack: [
        { x: 480, y: 492 },
        { x: 520, y: 492 },
        { x: 700, y: 492 },
        { x: 800, y: 492 },
        { x: 828, y: 560 },
        { x: 832, y: 600 },
      ],
      rotoBPatrolMaxT: 1,
      rotoBSpeed: 70,
      candyOffset: { x: -9, y: 60 },
      logOffset: { x: -3, y: 70 },
      ropeAnchors: [
        { x: 722, y: 262 },
        { x: 572, y: 660 },
      ],
      logRest: { x: 415, y: 640 },
      logFallSec: 0.6,
      dropPoint: { x: 735, y: 150 },
      candyDropCarry: { x: 735, y: 210 },
      candyDropSec: 0.5,
      candyLand: { x: 735, y: 238 },
      candyLandSec: 0.15,
      candyRollEnd: { x: 878, y: 262 },
      candyRollSec: 0.6,
      candyFallPath: [
        { x: 878, y: 262 },
        { x: 878, y: 300 },
        { x: 858, y: 439 },
        { x: 840, y: 530 },
      ],
      candyFallSec: 0.85,
      catchPoint: { x: 840, y: 530 },
      rotoBFlySec: 0.7,
      carryPath: [
        { x: 840, y: 530 },
        { x: 800, y: 620 },
        { x: 754, y: 737 },
        { x: 784, y: 772 },
        { x: 812, y: 780 },
      ],
      carrySec: 1.4,
      topTrack: [
        { x: 424, y: 182 },
        { x: 440, y: 148 },
        { x: 480, y: 132 },
        { x: 785, y: 130 },
      ],
      midTrack: [
        { x: 480, y: 492 },
        { x: 520, y: 492 },
        { x: 700, y: 492 },
        { x: 800, y: 492 },
        { x: 828, y: 560 },
        { x: 832, y: 600 },
      ],
      topPlank: { x1: 680, y1: 258, x2: 886, y2: 282, thickness: 24 },
      bottomPlank: { x1: 398, y1: 660, x2: 604, y2: 664, thickness: 24 },
      leafBeds: [
        [{ x: 605, y: 306 }, { x: 818, y: 344 }],
        [{ x: 460, y: 704 }, { x: 708, y: 748 }],
      ],
      pillars: [
        { x: 908, y: 275, w: 34, h: 140 },
        { x: 356, y: 690, w: 36, h: 136 },
      ],
      uChair: [
        { x: 740, y: 705 },
        { x: 752, y: 790 },
        { x: 800, y: 865 },
        { x: 862, y: 832 },
        { x: 902, y: 690 },
      ],
    },
  },

  // ---------------------------------------------------------------- 1-23
  {
    id: 23,
    code: '1-23',
    chapter: 1,
    index: 23,
    name: '复刻 1-23',
    hint: '先划断糖果下方的绳，再点左侧蓝色吹风壶把糖果吹到吊板上；划断吊板左绳让木板绕右绳倾斜，点右壶把糖果吹过左下两颗星，再点左壶把它吹进团仔嘴里。',
    holdUntilFirstCut: true,
    staticCandy: true,
    candy: { x: 446, y: 403 },
    ropes: [],
    stars: [
      { x: 780, y: 385 },
      { x: 465, y: 612 },
      { x: 534, y: 635 },
    ],
    mouth: { x: 798, y: 672 },
    mouthRadius: 90,
    starRadius: 78,
    cradle23: {
      candyStart: { x: 446, y: 403 },
      omStart: { x: 798, y: 672 },
      tray: [
        { x: 335, y: 180 },
        { x: 420, y: 152 },
        { x: 645, y: 178 },
        { x: 880, y: 150 },
        { x: 955, y: 188 },
        { x: 938, y: 235 },
        { x: 828, y: 268 },
        { x: 645, y: 282 },
        { x: 460, y: 268 },
        { x: 352, y: 228 },
      ],
      blowers: [
        { x: 400, y: 195, r: 48, dirX: 1, dirY: 0.15 },
        { x: 870, y: 200, r: 48, dirX: -1, dirY: 0.15 },
      ],
      logs: [
        { x: 653, y: 203, r: 39 },
        { x: 772, y: 202, r: 39 },
      ],
      logBar: { x1: 692, y1: 212, x2: 732, y2: 212 },
      rope0Top: { x: 446, y: 435 },
      rope0Bottom: { x: 404, y: 690 },
      rope1Top: { x: 654, y: 246 },
      rope1Bottom: { x: 646, y: 452 },
      ropeFixedTop: { x: 771, y: 246 },
      ropeFixedBottom: { x: 790, y: 452 },
      plank: {
        x1: 637,
        y1: 465,
        x2: 803,
        y2: 465,
        thickness: 26,
        pivotX: 790,
        pivotY: 452,
        tiltAngle: -1.45,
        tiltSec: 0.5,
      },
      smallLeaf: [
        { x: 355, y: 450 },
        { x: 410, y: 425 },
        { x: 490, y: 440 },
        { x: 485, y: 490 },
        { x: 410, y: 505 },
        { x: 355, y: 480 },
      ],
      bigLeaf: [
        { x: 360, y: 625 },
        { x: 450, y: 690 },
        { x: 560, y: 790 },
        { x: 680, y: 810 },
        { x: 820, y: 770 },
        { x: 905, y: 715 },
      ],
      anchorRing: { x: 404, y: 690 },
      flyPath: [
        { x: 446, y: 403 },
        { x: 540, y: 340 },
        { x: 640, y: 385 },
        { x: 716, y: 440 },
      ],
      flySec: 0.85,
      slidePath: [
        { x: 716, y: 440 },
        { x: 710, y: 500 },
        { x: 700, y: 558 },
      ],
      slideSec: 0.5,
      swingPath: [
        { x: 700, y: 558 },
        { x: 660, y: 600 },
        { x: 590, y: 625 },
        { x: 534, y: 635 },
        { x: 490, y: 635 },
        { x: 465, y: 612 },
        { x: 470, y: 560 },
        { x: 560, y: 530 },
        { x: 680, y: 575 },
        { x: 766, y: 640 },
        { x: 798, y: 672 },
      ],
      swingSec: 1.4,
      blowSec: 1.1,
    },
  },

  // ---------------------------------------------------------------- 1-24
  {
    id: 24,
    code: '1-24',
    chapter: 1,
    index: 24,
    name: '复刻 1-24',
    hint: '点按小飞虫沿点线左右搬运糖果，绳子会拖着圆木盘在叶杯里换槽；把小飞虫移到右端时点按下方蓝色吹风壶，把圆木吹进右槽并放开糖果，让它穿过星星落进团仔嘴里。',
    candy: { x: 465, y: 222 },
    ropes: [],
    staticCandy: true,
    stars: [
      { x: 573, y: 342 },
      { x: 718, y: 344 },
      { x: 808, y: 481 },
    ],
    mouth: { x: 648, y: 655 },
    mouthRadius: 90,
    starRadius: 78,
    blowers: [
      { x: 655, y: 445, radius: 50, dirX: 0.55, dirY: -0.85, reach: 260, halfWidth: 120, force: 0, duration: 0.75 },
    ],
    claw24: {
      track: { x1: 440, x2: 835, y: 180, gap: 26 },
      rotoStart: { x: 447, y: 168 },
      rotoEnd: { x: 825, y: 168 },
      candyStart: { x: 465, y: 222 },
      omStart: { x: 648, y: 655 },
      claw: [
        { x: 520, y: 288 },
        { x: 500, y: 320 },
        { x: 494, y: 355 },
        { x: 505, y: 400 },
        { x: 530, y: 440 },
        { x: 575, y: 475 },
        { x: 615, y: 500 },
        { x: 650, y: 516 },
        { x: 690, y: 500 },
        { x: 725, y: 475 },
        { x: 760, y: 445 },
        { x: 785, y: 415 },
        { x: 798, y: 385 },
        { x: 805, y: 350 },
        { x: 798, y: 315 },
        { x: 784, y: 285 },
        { x: 766, y: 330 },
        { x: 754, y: 360 },
        { x: 742, y: 386 },
        { x: 716, y: 392 },
        { x: 685, y: 380 },
        { x: 678, y: 355 },
        { x: 670, y: 320 },
        { x: 650, y: 278 },
        { x: 628, y: 320 },
        { x: 612, y: 360 },
        { x: 594, y: 388 },
        { x: 570, y: 389 },
        { x: 552, y: 370 },
        { x: 534, y: 330 },
      ],
      blower: { x: 655, y: 445, r: 50, dirX: 0.55, dirY: -0.85 },
      logStart: { x: 568, y: 338 },
      logEnd: { x: 718, y: 345 },
      logR: 38,
      bowl: [
        { x: 400, y: 700 },
        { x: 480, y: 730 },
        { x: 650, y: 742 },
        { x: 820, y: 728 },
        { x: 900, y: 698 },
      ],
      bowlThickness: 60,
    },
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
  | { readonly kind: 'cutSwingLog'; readonly log: number }
  | { readonly kind: 'cutCradle'; readonly rope: number }
  | { readonly kind: 'cutCarrierRope'; readonly rope: number }
  | { readonly kind: 'cutChain'; readonly chain: number; readonly segment?: number }
  | { readonly kind: 'cutHang16'; readonly rope: number }
  | { readonly kind: 'cutRelay18'; readonly rope: number }
  | { readonly kind: 'cutRelay22'; readonly rope: number }
  | { readonly kind: 'cutCradle23'; readonly rope: number }
  | { readonly kind: 'tapCradle23Blower'; readonly blower: number }
  | { readonly kind: 'cutClaw24'; readonly rope: number }
  | { readonly kind: 'tapClaw24'; readonly blower: number }
  | { readonly kind: 'tapClaw24Roto'; readonly dir: 1 | -1 }
  | { readonly kind: 'cutCarry19'; readonly rope: number }
  | { readonly kind: 'tapRoto19' }
  | { readonly kind: 'cutLift20'; readonly rope: number }
  | { readonly kind: 'cutNet21'; readonly rope: number }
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
      { kind: 'cutChain', chain: 0 },
      { kind: 'wait', sec: 0.35 },
      { kind: 'cutChain', chain: 1 },
      { kind: 'wait', sec: 0.35 },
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
    note: '先划断两条圆木链的中间绳（各在链中右段），左右半链垂落让出通道；等 Roto 携带团仔飞到右侧（rotoX≈700、向右）点按 Roto/团仔松开：团仔保留少量水平速度下落，依次穿过竖排三颗星 (645,334)/(649,518)/(650,608)，落入底部碗叶糖果 (693,779) 处吃掉，3★ 500 过关。',
  },
  '1-13': {
    code: '1-13',
    steps: [
      { kind: 'cutCarrierRope', rope: 1 },
      { kind: 'wait', sec: 0.9 },
      { kind: 'cutCarrierRope', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.stars.every((x) => x.collected) && s.candyEaten',
        maxMs: 9000,
      },
      { kind: 'wait', sec: 2.5 },
    ],
    note: '先划断右侧圆盘绳，小飞侠接住圆木盘后沿点线轨道左上→顶端折返→右下循环巡回，圆木盘全程可见；再划断左侧糖果绳，糖果竖直下落由圆木盘从右下顶着沿大斜叶向左上移动（独立物理，不吸附圆木盘/小飞侠），到顶端附近受一次轻推并从左侧滚落，依次穿过三星（顶星 592,269 被顶升途中收，左星 426,544、底星 617,694），沿小叶滚入右下碗叶团仔嘴里 (850,790)；回程圆木盘向右下移动时可把挡路的糖果向右推，3★ 500 过关。',
  },
  '1-14': {
    code: '1-14',
    steps: [
      { kind: 'popBalloon', balloon: 0 },
      {
        kind: 'waitFor',
        cond: 's.stars.every((x) => x.collected) && s.swingPhase >= 1',
        maxMs: 7000,
      },
      { kind: 'wait', sec: 0.3 },
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'wait', sec: 2.5 },
    ],
    note: '点破左气球后左圆木沿大叶左滑拉糖果荡过三星、右圆木滚落出屏，糖果悬停后点破右气球落入团仔嘴里，3★500 过关。',
  },
  '1-15': {
    code: '1-15',
    steps: [
      { kind: 'tapBlower', blower: 0 },
      { kind: 'waitFor', cond: 's.stars[1].collected', maxMs: 4500 },
      { kind: 'tapBlower', blower: 1 },
      { kind: 'waitFor', cond: 's.stars[0].collected', maxMs: 4500 },
      { kind: 'cutCradle', rope: 0 },
      { kind: 'wait', sec: 0.45 },
      { kind: 'cutCradle', rope: 1 },
      { kind: 'wait', sec: 4.5 },
    ],
    note: '点左喷壶把秋千吹向右收右上星，点右喷壶吹向左收左上星；再划断一侧吊绳让吊椅摆动，划断另一侧吊绳团仔落到 U 叶补收中下星，被喷壶送到右端吃糖 (819,754)，3★ 500 过关。',
  },
  '1-16': {
    code: '1-16',
    steps: [
      { kind: 'tapBlower', blower: 2 },
      { kind: 'wait', sec: 1.7 },
      { kind: 'cutHang16', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.stars[0].collected && s.candy.x > 650 && s.candy.y > 390 && Math.hypot(s.candy.vx, s.candy.vy) < 170',
        maxMs: 4000,
      },
      { kind: 'wait', sec: 0.15 },
      { kind: 'cutHang16', rope: 1 },
      { kind: 'waitFor', cond: 's.stars[1].collected', maxMs: 4000 },
      {
        kind: 'waitFor',
        cond: 's.candy.x > 565 && s.candy.y > 505 && s.candy.vx > 100',
        maxMs: 5000,
      },
      { kind: 'cutHang16', rope: 2 },
      { kind: 'waitFor', cond: 's.stars.every((x) => x.collected) && s.hang.candyEaten', maxMs: 5000 },
      { kind: 'wait', sec: 0.5 },
    ],
    note: '先点左下吹风壶 (405,650) 把团仔沿长叶吹到右端 (790,735)；划断顶绳让糖果被右/下绳拉住摆落到 (692,416) 收右上星 (728,386)；划断右绳后糖果绕下钉 (563,390) 向左摆过 (538,513) 收左星；等糖果回摆到下方朝右时划断下绳，糖果向右下飞过右下星 (810,627) 落进团仔嘴里，3★ 500 过关。',
  },
  '1-17': {
    code: '1-17',
    steps: [
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'tapBlower', blower: 1 },
      {
        kind: 'waitFor',
        cond:
          's.blow17 && s.stars[0].collected && !s.blow17.blowers.some((b) => b.blowing) && Math.hypot(s.candy.vx, s.candy.vy) < 140',
        maxMs: 4000,
      },
      { kind: 'tapBlower', blower: 0 },
      {
        kind: 'waitFor',
        cond:
          's.blow17 && !s.blow17.blowers.some((b) => b.blowing) && s.candy.x >= 740 && s.candy.x <= 820 && Math.abs(s.candy.vx) < 70 && Math.abs(s.candy.vy) < 90',
        maxMs: 4500,
      },
      { kind: 'popBalloon', balloon: 0 },
      {
        kind: 'waitFor',
        cond: "s.phase === 'winOverlay' && s.blow17 && s.blow17.candyEaten",
        maxMs: 6000,
      },
      { kind: 'wait', sec: 0.5 },
    ],
    note: '真实动作：点破右气球（744,143）→ 下圆木脱开坠落；点按右吹风壶（845,235）向左下吹风，剩余左气球吊着糖果与上圆木摆向左下收星 (569,332)；等风停链稳后点按左吹风壶（450,470）向右上吹风把摆链送到嘴上方 (≈765,≈242)；点破最后一只气球，糖果竖直下落依次收 (783,477)/(772,649) 两星落入团仔嘴 (770,725)，3★ 500 过关。',
  },
  '1-18': {
    code: '1-18',
    steps: [
      {
        kind: 'waitFor',
        cond:
          's.relay18 && s.relay18.rotoA.dir > 0 && Math.hypot(s.relay18.rotoA.x - 465, s.relay18.rotoA.y - 400) < 32',
        maxMs: 12000,
      },
      { kind: 'cutRelay18', rope: 0 },
      {
        kind: 'waitFor',
        cond: 's.relay18 && s.relay18.log.carriedBy === "rotoA"',
        maxMs: 5000,
      },
      {
        kind: 'waitFor',
        cond:
          's.relay18 && s.relay18.om.state === "bowl" && Math.abs(s.relay18.om.x - 490) < 30 && Math.abs(s.relay18.om.y - 825) < 30',
        maxMs: 12000,
      },
      {
        kind: 'waitFor',
        cond:
          's.relay18 && s.relay18.ropesCut[1] === false && s.relay18.rotoA.dir > 0 && s.relay18.rotoA.carrying === false && Math.hypot(845 - s.relay18.rotoA.x, 520 - s.relay18.rotoA.y) < 95 && Math.hypot(845 - s.relay18.rotoA.x, 520 - s.relay18.rotoA.y) > 30',
        maxMs: 12000,
      },
      { kind: 'cutRelay18', rope: 1 },
      {
        kind: 'waitFor',
        cond:
          's.phase === "winOverlay" && s.relay18 && s.relay18.candyEaten && s.stars.every((x) => x.collected)',
        maxMs: 15000,
      },
      { kind: 'wait', sec: 0.5 },
    ],
    note: '真实动作：等 Roto A 回到左端朝右飞时划断左绳 → 圆木落下被 Roto A 接住，沿上点线向右飞（经过右星 836,509 收星，并在中叶台处撞落团仔）→ Roto B 沿下点线接住团仔送到左端释放，团仔落入左下碗叶 (490,825)；等 Roto A 再次飞近右端时划断右绳 → 糖果落到 Roto A 上被带回左端放下，竖直下落穿过左星 (472,529) 与下星 (482,771) 落进团仔嘴里，3★ 500 过关。',
  },
  '1-19': {
    code: '1-19',
    steps: [
      { kind: 'cutCarry19', rope: 0 },
      { kind: 'wait', sec: 0.4 },
      { kind: 'tapRoto19' },
      {
        kind: 'waitFor',
        cond:
          's.phase === "winOverlay" && s.carry19 && s.carry19.candyEaten && s.stars.every((x) => x.collected)',
        maxMs: 30000,
      },
      { kind: 'wait', sec: 0.4 },
    ],
    note: '真实动作：划断顶部锚点绳（656,105→563,260），糖果落到上叶杯沿；点按小飞侠沿点线弧巡逻 → 抓住上叶杯右上的圆木 → 带圆木真实撞散 A 字木屋，红气球随屋顶脱落上浮，圆木受重力落碗叶团仔右侧 → 小飞侠接住糖果沿左星 (446,584)、下星 (527,629)、右星 (848,439) 送进团仔嘴 (680,744)，3★ 500 过关。',
  },
  '1-20': {
    code: '1-20',
    steps: [
      { kind: 'cutLift20', rope: 0 },
      { kind: 'wait', sec: 0.2 },
      { kind: 'popBalloon', balloon: 2 },
      { kind: 'wait', sec: 0.8 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 6 },
    ],
    note: '真实动作：划断底部锚点绳（640,839→641,700）让三只红气球托起糖果；先点破右气球 (2)，0.8 秒后点破左气球 (0) 并按气球初始位置收掉左星，保留中气球 (1) 托糖升至顶部；Roto 在轨道起点附近缓慢巡逻接住糖果送进右上团仔嘴里 (780,315)，不点蓝壶，3★ 500 过关。',
  },
  '1-21': {
    code: '1-21',
    steps: [
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 5.0 },
      { kind: 'cutNet21', rope: 0 },
      { kind: 'wait', sec: 1.5 },
      { kind: 'popBalloon', balloon: 3 },
      { kind: 'wait', sec: 4.0 },
      { kind: 'cutNet21', rope: 2 },
      { kind: 'wait', sec: 2.0 },
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'wait', sec: 3.5 },
      { kind: 'cutNet21', rope: 1 },
      { kind: 'wait', sec: 4.0 },
    ],
    note: '真实操作：点破左气球让左圆木下垂并接触收左星；划断左圆木-糖果棕绳；点破右气球让右圆木落向中间星；等糖链上摆时划断中圆木-右圆木棕绳，糖果上摆接触收右上星；点破糖气球让糖果落到碗叶右侧，最后划断糖果-中圆木棕绳，糖果沿凹面滚进团仔嘴 (592,750)，3★ 500 过关。',
  },
  '1-22': {
    code: '1-22',
    steps: [
      { kind: 'cutRelay22', rope: 1 },
      { kind: 'wait', sec: 0.15 },
      { kind: 'cutRelay22', rope: 0 },
      { kind: 'wait', sec: 21 },
    ],
    note: '先划断圆木绳让圆木落到下方木板收左星；再划断糖果绳，糖果落到上层木板慢慢滚到右端落下，被绕回的小飞虫接住，绕到左侧（叠到圆木上）再回右下松爪，穿过右星落进团仔嘴 (812,780)，3★ 500 过关。',
  },
  '1-23': {
    code: '1-23',
    steps: [
      { kind: 'cutCradle23', rope: 0 },
      { kind: 'wait', sec: 0.35 },
      { kind: 'tapCradle23Blower', blower: 0 },
      { kind: 'wait', sec: 1.5 },
      { kind: 'cutCradle23', rope: 1 },
      { kind: 'wait', sec: 0.55 },
      { kind: 'tapCradle23Blower', blower: 1 },
      { kind: 'wait', sec: 1.2 },
      { kind: 'tapCradle23Blower', blower: 0 },
      { kind: 'wait', sec: 2.5 },
    ],
    note: '先划断糖果下方的绳 (446,435)-(404,690)，点左侧蓝壶 (400,195) 把糖果吹到水平吊板上（收右上星 780,385）；再划断吊板左绳 (654,246)-(646,452)，吊板绕右端 pivot 重力倾斜近垂直；点右壶 (870,200) 把糖果向左吹过左下两星 (534,635)/(465,612) 落到大叶左侧，再点左壶 (400,195) 把糖果向右吹进团仔嘴 (798,672)，3★ 500 过关。',
  },
  '1-24': {
    code: '1-24',
    steps: [
      { kind: 'tapClaw24Roto', dir: 1 },
      { kind: 'wait', sec: 1.4 },
      { kind: 'tapClaw24Roto', dir: -1 },
      { kind: 'wait', sec: 1.4 },
      { kind: 'tapClaw24Roto', dir: 1 },
      { kind: 'wait', sec: 1.2 },
      { kind: 'tapClaw24', blower: 0 },
      { kind: 'wait', sec: 3.5 },
    ],
    note: '原版机制：点按小飞虫沿点线移动拖动圆木；先到右端再回左端收集星1、星2，再移到右端点蓝壶，真实风吹稳圆木并把糖果松开，糖果穿过右下星落进团仔嘴，3★500 过关。',
  },
  ...CHAPTER2_SOLUTIONS,
};
