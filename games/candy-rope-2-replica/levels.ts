/**
 * 牵绳取糖2 · 复刻测试关卡表（割绳子2 miniplay 网页版 第 1 章前 10 关 1-1..1-10）
 *
 * 坐标：全部为 1280×900 横屏截图原始像素（1:1 复刻测试，布局/数量/星位按实机采集）。
 * 数据来源：games/candy-rope-2-replica/analysis/LEVELS-NOTES.md +
 *           analysis/reference/features.json + final/L01..L10.png 核对。
 * 引擎、美术与文案为本项目原创；不复制原版代码 / 美术 / 音频 / 文案 / Logo。
 *
 * 每关 1 个场景（SCENES_PER_LEVEL = 1），每关 3 颗糖星（STARS_PER_LEVEL = 3）。
 * LEVEL_SOLUTIONS 给出每关可重复回放的操作序列（CDP 实测脚本用）。
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface RopeDef {
  readonly ax: number;
  readonly ay: number;
  /** 绳长相对初始距离的倍率（默认 1；>1 表示开局松弛/下垂） */
  readonly slack?: number;
}

export interface LeafDef {
  /** 叶片顶面 / 碰撞折线（世界坐标） */
  readonly points: readonly Vec2[];
  /** 视觉厚度（leaf/bowl 向下，wall 沿 side 方向） */
  readonly thickness?: number;
  /** leaf = 普通叶；bowl = 碗形/吊床叶；wall = 竖直叶墙 */
  readonly kind?: 'leaf' | 'bowl' | 'wall';
  /** wall 的厚度方向：-1 向左、1 向右（默认 1） */
  readonly side?: -1 | 1;
  /** 是否参与碰撞（默认 true；纯背景叶设 false） */
  readonly collide?: boolean;
  /** 渲染种子（叶脉 / 锯齿） */
  readonly seed?: number;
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
  /** 固定静态木板/木桩（不参与转动与掉落） */
  readonly fixed?: boolean;
  readonly color?: 'wood' | 'red';
}

export interface BalloonDef {
  readonly x: number;
  readonly y: number;
  readonly radius?: number;
  /**
   * candy = 动态气球，用绳吊着糖果；
   * anchor = 用绳拴在固定引脚/物块上的静态弹性气球（1-8，可戳破）；
   * cover  = 1-9 木墩/木板联动气球（在 covers 里定义）
   */
  readonly attach: 'candy' | 'anchor' | 'cover';
  /** anchor：固定引脚坐标（画绳 + 碰撞绳长） */
  readonly anchor?: Vec2;
  /** candy：气球到糖果的绳长（默认初始距离） */
  readonly rope?: number;
  /** anchor 气球弹性恢复系数（默认取关卡 anchorRest，否则 0.82） */
  readonly rest?: number;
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
  /** 气球到木墩的绳长 */
  readonly rope: number;
  /** 糖果靠近气球多近触发戳破（默认 78） */
  readonly touchRadius?: number;
}

export interface RotoDef {
  readonly trackX1: number;
  readonly trackX2: number;
  readonly trackY: number;
  readonly startX: number;
  readonly startDir: 1 | -1;
  readonly speed: number;
  /** Roto 本体中心相对轨道的 y 偏移（-50 → y=470） */
  readonly bodyOffsetY: number;
  /** 团仔相对 Roto 本体中心的偏移（14, 130） */
  readonly omNomDx: number;
  readonly omNomDy: number;
  /** 碗叶里的糖果（团仔落到这里即吃到过关） */
  readonly candy: Vec2;
  readonly dropRadius?: number;
}

export interface LevelDef {
  readonly id: number;
  /** 关卡编号 "1-1".."1-10" */
  readonly code: string;
  readonly chapter: number;
  readonly index: number;
  readonly name: string;
  readonly hint: string;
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
  readonly roto?: RotoDef | null;
  /** 1-7：每局 1 个备用气球（点 HUD 气球按钮或点糖果挂上） */
  readonly spareBalloon?: boolean;
  /** 糖果空气阻尼（默认 0.08；1-4 加大让摆速在 1.4s 左右衰减到合适值） */
  readonly airDamping?: number;
  /** 绳最大拉伸倍率（默认 1；1-9 弹性绳 1.6） */
  readonly ropeStretch?: number;
  /** 绳刚度倍率（默认 1） */
  readonly ropeStiffness?: number;
  /** 气球净升力加速度（作用在 0.3 质量的气球上；默认 7600） */
  readonly balloonLift?: number;
  /** 动态气球是否与叶片/木板碰撞（默认 true；1-6 关闭避免顶部气球卡在夹口叶下） */
  readonly balloonCollideLeaves?: boolean;
  /** 叶片滚动摩擦（1/s，默认 0.4；1-3 用 0.8 让糖果停在团仔嘴边） */
  readonly leafFriction?: number;
  /** 锚定气球（1-8）弹性恢复系数（默认 0.82；1-8 用 2.0 让糖果从左侧气球弹起吃到右上两颗星） */
  readonly anchorRest?: number;
  /** 动态气球质量（默认 0.3；越大绳子约束越偏向拉动糖果，用于 1-6 横向导向） */
  readonly balloonMass?: number;
  /** 重力倍率（默认 1；1-4 调摆锤周期，让原版节奏落在宽松窗口内） */
  readonly gravityScale?: number;
  /** 右碗叶向右滚动导向（1-4：糖果落到右叶/两叶夹口时顺势滚向团仔嘴） */
  readonly rightLeafAssist?: boolean;
  /** 切指定绳时的抛投微调（1-4：切左绳时按摆速给一个朝下一颗糖星的平滑抛投速度，保持真实重力飞行） */
  readonly releaseAim?: {
    readonly rope: number;
    readonly star: number;
    readonly minVx: number;
    readonly maxVx: number;
    readonly maxVy: number;
    readonly vxScale?: number;
  };
}

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 900;
export const GROUND_Y = 900;

/** 每关场景数（1 个场景 = 整关） */
export const SCENES_PER_LEVEL = 1;
/** 每关糖星数 */
export const STARS_PER_LEVEL = 3;
/** 全部关卡数 */
export const LEVEL_COUNT = 10;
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
    hint: '依次切下绳、上绳；等糖果摆到下方、朝右摆的瞬间切左绳，抛向团仔。',
    candy: { x: 608, y: 242 },
    ropes: [
      { ax: 616, ay: 70, slack: 1 },
      { ax: 443, ay: 226, slack: 1 },
      { ax: 613, ay: 403, slack: 1 },
    ],
    stars: [
      { x: 535, y: 428 },
      { x: 435, y: 426 },
      { x: 658, y: 682 },
    ],
    mouth: { x: 845, y: 700 },
    mouthRadius: 58,
    // 摆锤节奏与抛投容差：放慢重力、减小阻尼，让「切下→切上→约 1.4~2.6s 朝右切左绳」成为连续 3 星窗口。
    gravityScale: 0.6,
    airDamping: 0.35,
    starRadius: 72,
    rightLeafAssist: true,
    releaseAim: { rope: 1, star: 2, minVx: 100, maxVx: 620, maxVy: 80, vxScale: 0.95 },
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
        x1: 525,
        y1: 500,
        x2: 525,
        y2: 728,
        thickness: 52,
        fixed: true,
        color: 'wood',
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
    hint: '点按气球戳破它，糖果会竖直穿过糖星落进团仔嘴里。',
    candy: { x: 601, y: 339 },
    ropes: [],
    stars: [
      { x: 589, y: 429 },
      { x: 672, y: 508 },
      { x: 588, y: 587 },
    ],
    mouth: { x: 568, y: 690 },
    mouthRadius: 58,
    // 糖果竖直下落 x≈610，第二颗星在 (672,508)，水平差 62px，放宽本关拾取半径。
    starRadius: 80,
    balloonLift: 6350,
    leaves: [
      {
        points: [
          { x: 480, y: 230 },
          { x: 560, y: 168 },
          { x: 680, y: 142 },
          { x: 800, y: 150 },
          { x: 900, y: 200 },
          { x: 928, y: 270 },
        ],
        thickness: 60,
        kind: 'leaf',
        collide: false,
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
    balloons: [{ x: 597, y: 188, radius: 40, attach: 'candy', rope: 151 }],
  },

  // ---------------------------------------------------------------- 1-6
  {
    id: 6,
    code: '1-6',
    chapter: 1,
    index: 6,
    name: '复刻 1-6',
    hint: '切掉底绳让三个气球托起糖果；依次戳破气球把糖果引过夹口收星。',
    candy: { x: 644, y: 732 },
    ropes: [{ ax: 639, ay: 860, slack: 1 }],
    stars: [
      { x: 645, y: 125 },
      { x: 546, y: 331 },
      { x: 736, y: 334 },
    ],
    mouth: { x: 840, y: 816 },
    mouthRadius: 64,
    starRadius: 105,
    // 3 气球净升力约 1180px/s²、2 气球约 540px/s²、1 气球下沉约 400px/s²
    balloonLift: 950,
    balloonMass: 1,
    balloonCollideLeaves: false,
    leaves: [
      {
        points: [
          { x: 570, y: 200 },
          { x: 620, y: 170 },
          { x: 660, y: 168 },
          { x: 700, y: 186 },
          { x: 705, y: 230 },
        ],
        thickness: 24,
        kind: 'leaf',
        collide: false,
        seed: 61,
      },
      {
        points: [
          { x: 600, y: 500 },
          { x: 600, y: 380 },
        ],
        thickness: 90,
        kind: 'wall',
        side: -1,
        seed: 63,
      },
      {
        points: [
          { x: 700, y: 500 },
          { x: 700, y: 380 },
        ],
        thickness: 90,
        kind: 'wall',
        side: 1,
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
      { x: 573, y: 583, radius: 40, attach: 'candy', rope: 165 },
      { x: 644, y: 608, radius: 40, attach: 'candy', rope: 124 },
      { x: 716, y: 584, radius: 40, attach: 'candy', rope: 165 },
    ],
  },

  // ---------------------------------------------------------------- 1-7
  {
    id: 7,
    code: '1-7',
    chapter: 1,
    index: 7,
    name: '复刻 1-7',
    hint: '切底绳让气球把糖果吊到叶引脚上方；戳破后点糖果/气球按钮挂备用气球，再破球切绳落进碗叶。',
    candy: { x: 856, y: 539 },
    ropes: [
      { ax: 731, ay: 491, slack: 1.5 },
      { ax: 860, ay: 725, slack: 1 },
    ],
    stars: [
      { x: 429, y: 583 },
      { x: 714, y: 284 },
      { x: 562, y: 362 },
    ],
    mouth: { x: 432, y: 726 },
    mouthRadius: 60,
    starRadius: 50,
    balloonLift: 8500,
    airDamping: 1.2,
    spareBalloon: true,
    balloonCollideLeaves: false,
    leaves: [
      {
        points: [
          { x: 510, y: 480 },
          { x: 600, y: 462 },
          { x: 700, y: 446 },
          { x: 785, y: 433 },
        ],
        thickness: 28,
        kind: 'leaf',
        seed: 71,
      },
      {
        points: [
          { x: 600, y: 660 },
          { x: 585, y: 715 },
          { x: 560, y: 752 },
          { x: 515, y: 776 },
          { x: 460, y: 778 },
          { x: 410, y: 768 },
          { x: 383, y: 744 },
        ],
        thickness: 30,
        kind: 'bowl',
        seed: 73,
      },
    ],
    balloons: [{ x: 854, y: 412, radius: 40, attach: 'candy', rope: 127 }],
  },

  // ---------------------------------------------------------------- 1-8
  {
    id: 8,
    code: '1-8',
    chapter: 1,
    index: 8,
    name: '复刻 1-8',
    hint: '戳破木板右上的托举气球让木板右倾，糖果会在气球柱间弹着收星落进团仔嘴里。',
    candy: { x: 568, y: 146 },
    ropes: [],
    stars: [
      { x: 681, y: 235 },
      { x: 538, y: 315 },
      { x: 721, y: 383 },
    ],
    mouth: { x: 828, y: 755 },
    mouthRadius: 72,
    starRadius: 58,
    anchorRest: 2.0,
    leafFriction: 0.12,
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
        y1: 187,
        x2: 812,
        y2: 187,
        thickness: 26,
        leftPeg: null,
        rightPeg: null,
        supportBalloons: [0, 1],
        color: 'red',
      },
    ],
    balloons: [
      { x: 477, y: 238, radius: 40, attach: 'anchor', anchor: { x: 385, y: 365 } },
      { x: 788, y: 236, radius: 40, attach: 'anchor', anchor: { x: 884, y: 358 }, rest: 1.8 },
      { x: 477, y: 328, radius: 40, attach: 'anchor', anchor: { x: 389, y: 459 } },
      { x: 788, y: 326, radius: 40, attach: 'anchor', anchor: { x: 891, y: 462 }, rest: 1.8 },
      { x: 482, y: 422, radius: 40, attach: 'anchor', anchor: { x: 387, y: 556 } },
      { x: 787, y: 410, radius: 40, attach: 'anchor', anchor: { x: 884, y: 545 }, rest: 1.8 },
      { x: 491, y: 521, radius: 40, attach: 'anchor', anchor: { x: 395, y: 641 } },
      { x: 783, y: 498, radius: 40, attach: 'anchor', anchor: { x: 877, y: 618 }, rest: 1.8 },
    ],
  },

  // ---------------------------------------------------------------- 1-9
  {
    id: 9,
    code: '1-9',
    chapter: 1,
    index: 9,
    name: '复刻 1-9',
    hint: '切掉上方两根绳让糖果摆动碰到气球（或直接戳破）；等它摆到左侧再切最后一根绳落进吊床。',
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
        board: { x1: 464, y1: 635, x2: 696, y2: 635, thickness: 24 },
        log: { x: 643, y: 573, r: 45 },
        balloon: { x: 689, y: 402, radius: 40 },
        rope: 175,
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
    hint: '等 Roto 飞到右侧、团仔对准碗叶里的糖果时，点按 Roto 或团仔把它丢下去。',
    candy: { x: 764, y: 768 },
    ropes: [],
    stars: [
      { x: 761, y: 617 },
      { x: 761, y: 676 },
      { x: 761, y: 729 },
    ],
    mouth: { x: 757, y: 770 },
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
      trackX1: 445,
      trackX2: 795,
      trackY: 520,
      startX: 668,
      startDir: 1,
      speed: 130,
      bodyOffsetY: -50,
      omNomDx: 14,
      omNomDy: 130,
      candy: { x: 764, y: 768 },
      dropRadius: 48,
    },
  },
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
  | { readonly kind: 'popCover'; readonly cover: number }
  | { readonly kind: 'useSpare' }
  | { readonly kind: 'popSpare' }
  | { readonly kind: 'dropRoto'; readonly atX?: number }
  | { readonly kind: 'wait'; readonly sec: number }
  | { readonly kind: 'waitFor'; readonly cond: string; readonly maxMs?: number };

export interface LevelSolution {
  readonly code: string;
  /** 操作序列：cut/pop 为瞬时操作，wait 为等待秒数（从上一操作起算） */
  readonly steps: readonly SolutionAction[];
  readonly note: string;
}

/**
 * 10 关可重复解法（CDP 回放测试用）。
 * 坐标/绳索引均对应本文件 LEVELS 的数组顺序；1-4 的等待时机按 gravityScale=0.6 / airDamping=0.35 的摆动周期给出。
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
      { kind: 'wait', sec: 2.2 },
      { kind: 'cut', rope: 1 },
    ],
    note: '切左上绳 → 糖果沿斜叶滑下并落到右侧大叶（收 763,417 / 801,583 星）；约 2.2s 后（糖果已落在大叶右侧、时间窗口约 1.6–2.8s）切右绳，糖果沿碗叶滚进左侧团仔嘴（收 587,657 星）。',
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
      { kind: 'cut', rope: 2 },
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.candy.x >= 358 && s.candy.vx > 0', maxMs: 15000 },
      { kind: 'cut', rope: 1 },
    ],
    note: '切下绳（不动）→ 切上绳 → 糖果绕左引脚（443,226）向左摆起再回摆（收 435,426 / 535,428 星）；约 1.8~2.0s 糖果摆到左下方朝右（x≥358、vx>0）时切左绳，向右抛出穿过 658,682 星落到右碗叶滚进团仔嘴。实测切左绳时机 1.4~2.6s 连续均 3 星（gravityScale=0.6、airDamping=0.35、starRadius=72，切左绳抛投微调 + 右碗叶滚动导向）。',
  },
  '1-5': {
    code: '1-5',
    steps: [{ kind: 'popBalloon', balloon: 0 }],
    note: '戳破唯一红气球，糖果竖直下落穿 3 星进嘴（第二颗星水平差 62px，本关拾取半径 72）。',
  },
  '1-6': {
    code: '1-6',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'waitFor', cond: 's.candy.y <= 180', maxMs: 8000 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'popBalloon', balloon: 2 },
    ],
    note: '切底绳 → 3 气球垂直托起糖果穿过两片中叶夹口，依次收 (546,331)、(736,334)、(645,125) 三星（本关拾取半径 105 覆盖夹口两侧星）；糖果升到 y≤180（约 2.27s）后依次戳破 3 个气球，糖果落回底部碗叶向右滚进团仔嘴 (840,816)。',
  },
  '1-7': {
    code: '1-7',
    steps: [
      { kind: 'cut', rope: 1 },
      { kind: 'wait', sec: 1.5 },
      { kind: 'popBalloon', balloon: 0 },
      { kind: 'wait', sec: 1.6 },
      { kind: 'useSpare' },
      { kind: 'waitFor', cond: 's.balloons.some(b=>b.attach==="spare"&&b.alive) && s.candy.x <= 705 && s.candy.vx < 0 && s.candy.y < 350', maxMs: 12000 },
      { kind: 'popSpare' },
      { kind: 'cut', rope: 0 },
    ],
    note: '切底绳（860,725）→ 气球吊糖果绕叶引脚（731,491）上升并摆到引脚上方（收 714,284 星，约 1.5s）；戳破气球 → 糖果落回斜叶左端（约 1.6s）；点备用气球（关内自带机关）再次吊升并沿左弧收 562,362 星；等备用气球摆动到左侧最远端（x≤705、vx<0、y<350，约 7.3s）立刻戳破备用气球并切叶引脚绳 → 糖果落斜叶滚下左端，穿过 429,583 星落入 C 形碗叶团仔嘴（432,726）。',
  },
  '1-8': {
    code: '1-8',
    steps: [
      { kind: 'popBalloon', balloon: 1 },
      { kind: 'waitFor', cond: 's.candy.x >= 690 && s.candy.y >= 280', maxMs: 8000 },
      { kind: 'popBalloon', balloon: 0 },
    ],
    note: '戳破右上托举气球（788,236）→ 木板右倾，糖果滑过 (681,235) 星并撞右侧气球柱（约 1.5s、x≥690,y≥280）；此时戳破左上托举气球（477,238），糖果在左右各 4 个锚定气球间弹跳，依次收 (538,315) 与 (721,383) 星，落进底部碗叶向右滚进团仔嘴（828,755）。',
  },
  '1-9': {
    code: '1-9',
    steps: [
      { kind: 'cut', rope: 0 },
      { kind: 'cut', rope: 1 },
      { kind: 'wait', sec: 0.35 },
      { kind: 'popCover', cover: 0 },
      { kind: 'waitFor', cond: 's.stars[2].collected && s.candy.y >= 385 && s.candy.vy > 350', maxMs: 8000 },
      { kind: 'cut', rope: 2 },
      { kind: 'wait', sec: 1.2 },
    ],
    note: '切上左（630,92）与上右（815,92）两根绳 → 弹性绳（ropeStiffness 0.25、stretch 1.6）让糖果先几乎竖直下落到 810,454 星附近，再被绳拉回绕左中引脚（627,251）向左摆过 474,267 星；0.35s 时戳破气球（689,402）让木墩与木板掉落露出吊床；等糖果收齐 (474,267) 星并摆回 y≥385、vy>350（约 1.7s）时切最后一根绳，糖果下落穿过 566,588 星进吊床团仔嘴（568,728）。',
  },
  '1-10': {
    code: '1-10',
    steps: [
      { kind: 'wait', sec: 0.62 },
      { kind: 'dropRoto', atX: 747 },
    ],
    note: '等待 Roto 向右飞到 rotoX≈747（团仔 x≈761）时点按 Roto/团仔 → 团仔脱离下落，穿过 761,617 / 761,676 / 761,729 三星落到碗叶糖果（757,770）处过关。',
  },
};
