/**
 * 牵绳取糖 · 复刻关卡表（测试核对用，按 B 站录屏 BV1nt411M7Lb《割绳子》全章节三星攻略 1-1..2-25 提取）
 *
 * 来源：games/candy-rope/analysis/replica-ch1-3/replica-levels-old20.json（1-1..1-20）
 *       games/candy-rope/analysis/replica-ch1-3/replica-levels-old50-part2.json（1-21..1-25、2-1..2-25）
 * 坐标：录屏内容区 378×705 → 逻辑舞台 720×1280（X × 1.9048，Y × 1.8156）
 * 共 50 关（第 1 章 纸板盒 1-1..1-25，第 2 章 布艺盒 2-1..2-25），每关 1 个场景（SCENES_PER_LEVEL = 1）。
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface BubbleDef {
  readonly x: number;
  readonly y: number;
  /** 易破泡泡：碰到即破、不接糖果（2-6 泡泡阵 / 2-19 泡泡墙） */
  readonly fragile?: boolean;
}

export interface MoveDef {
  readonly dx: number;
  readonly dy: number;
  readonly period: number;
  readonly phase?: number;
}

export interface PegDef extends Vec2 {
  readonly move?: MoveDef;
}

export interface PortalDef {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

export interface RopeDef {
  readonly ax: number;
  readonly ay: number;
  readonly slack: number;
  /** 可选：蜘蛛附在这根初始绳上，从锚点沿绳爬向糖果（2-12 / 2-15） */
  readonly spider?: boolean;
  /** 可选：单绳双向弹簧（预紧/弹射，默认跟随关卡 ropeElastic；1-7 的 r5 用它还原原版绕锚点5 的高能量摆荡） */
  readonly elastic?: boolean;
  /** 可选：单绳刚度倍率（默认跟随关卡 ropeStiffness） */
  readonly stiffness?: number;
  /** 可选：单绳阻尼倍率（默认跟随关卡 ropeDamping） */
  readonly damping?: number;
  /** 可选：单绳最大拉伸倍率（默认跟随关卡 ropeStretch） */
  readonly stretch?: number;
}

export interface SpikeSpinDef {
  /** 旋转中心（舞台像素） */
  readonly cx: number;
  readonly cy: number;
  /** 半长（舞台像素） */
  readonly r: number;
  /** 角速度（弧度/秒，屏幕坐标顺时针为正） */
  readonly omega: number;
  /** 初始角度（x1 端相对旋转中心，屏幕坐标） */
  readonly phase: number;
}

export interface SpikeDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly move?: MoveDef;
  /** 复刻 2-8：绕中心旋转的刺条（优先于 move） */
  readonly spin?: SpikeSpinDef;
}

export interface WindDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly ax: number;
  readonly ay: number;
}

export interface BouncerDef {
  readonly x: number;
  readonly y: number;
  readonly w?: number;
}

export interface AutoRopeDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly kind: 'rope' | 'spider';
}

export interface CushionDef {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

export interface RailDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly hook: Vec2;
  readonly rope: boolean;
}

export interface SparkDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly period: number;
  readonly phase: number;
  readonly duty: number;
}

export type ReplicaSpecial = 'superpower';

export type HintGuideStep =
  | {
      readonly kind: 'cut';
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly ropes: readonly number[];
      /** 可选：物理开始后至少经过该秒数才显示此步手势（等待类自动绳） */
      readonly minTime?: number;
      /** 可选：糖泡中糖果升到该高度（舞台 y ≤ holdY）才显示手势（1-22/1-23 等） */
      readonly holdY?: number;
      /** 可选的单步提示文案（覆盖默认「划断高亮的绳子」） */
      readonly tip?: string;
    }
  | {
      readonly kind: 'pop';
      readonly x?: number;
      readonly y?: number;
      /** 可选：第几次点破糖泡（多段泡泡链按 1/2/3 计数） */
      readonly popIndex?: number;
      /** 可选：物理开始后至少经过该秒数才显示点破手势 */
      readonly minTime?: number;
      /** 可选：糖泡中糖果升到该高度（舞台 y ≤ holdY）才显示点破手势（1-21/1-22） */
      readonly holdY?: number;
      readonly tip?: string;
    }
  | {
      readonly kind: 'cushion';
      /** 气垫下标（对应关卡 cushions 序号） */
      readonly c: number;
      /** 本步需累计点按次数（默认 1） */
      readonly taps?: number;
      /** 可选：物理开始后至少经过该秒数才显示此步手势 */
      readonly minTime?: number;
      /** 可选：糖果位置条件（y ≤ holdY 才显示手势） */
      readonly holdY?: number;
      readonly tip?: string;
    };

export interface LevelDef {
  /** 顺序 id（1..LEVELS.length） */
  readonly id: number;
  /** 原版关卡编号，如 "1-14" */
  readonly code: string;
  readonly chapter: number;
  readonly index: number;
  readonly name: string;
  readonly hint: string;
  readonly hintGuide?: readonly HintGuideStep[];
  readonly candy: Vec2;
  readonly ropes: readonly RopeDef[];
  readonly stars: readonly Vec2[];
  readonly mouth: Vec2;
  readonly pegs?: readonly PegDef[];
  readonly spikes?: readonly SpikeDef[];
  readonly wind?: WindDef;
  readonly bubbles?: readonly BubbleDef[];
  readonly portals?: readonly PortalDef[];
  readonly bouncers?: readonly BouncerDef[];
  readonly autoRopes?: readonly AutoRopeDef[];
  readonly cushions?: readonly CushionDef[];
  readonly rails?: readonly RailDef[];
  readonly sparks?: readonly SparkDef[];
  readonly special?: ReplicaSpecial | null;
  /** 纵向滚动关卡的世界高度（舞台像素，默认 STAGE_HEIGHT） */
  readonly worldHeight?: number;
  /** 横向滚动关卡的世界宽度（舞台像素，默认 STAGE_WIDTH；2-12） */
  readonly worldWidth?: number;
  /** 绳索最大拉伸倍率（默认 1，实际上限 = MAX_STRETCH × ropeStretch） */
  readonly ropeStretch?: number;
  /** 绳索弹簧/阻尼刚度倍率（默认 1；1-19 按录屏软绳调低） */
  readonly ropeStiffness?: number;
  /** 绳索双向弹簧（压缩时也有预紧力，仅在显式启用的复刻关使用） */
  readonly ropeElastic?: boolean;
  /** 绳索径向阻尼倍率（默认 1） */
  readonly ropeDamping?: number;
  /** 糖泡内水平牵引系数（仅复刻 1-13 三段泡泡链启用，默认 0） */
  readonly bubbleDrift?: number;
  /** 无剩余糖泡时是否牵引向嘴部 */
  readonly bubbleDriftMouth?: boolean;
  /** 糖泡内额外拾星半径（仅复刻 1-13 启用，默认 0） */
  readonly bubbleStarBonus?: number;
  /** 糖泡内水平阻尼（默认 BUBBLE_DRAG_X=4） */
  readonly bubbleDragX?: number;
  /** 糖泡接住糖果时保留的最大下坠速度（默认 300；1-21 按下坠冲量深潜取星） */
  readonly bubbleMomentum?: number;
  /** 左边界出界判定（默认 -40；复刻 1-23 等摆荡关放宽避免过早判负） */
  readonly outLeft?: number;
  /** 蜘蛛爬行速度（舞台像素/秒，默认 AUTO_SPIDER_SPEED） */
  readonly spiderSpeed?: number;
  /** 气垫吹气加速度倍率（默认 1；个别关卡调低便于控制） */
  readonly cushionPower?: number;
  /** 自动绳感应圈触发时糖心额外半径（默认糖心半径；糖泡中按泡半径 +50） */
  readonly autoTriggerPad?: number;
  readonly par?: string;
}

export const STAGE_WIDTH = 720;
export const STAGE_HEIGHT = 1280;
export const GROUND_Y = 1200;

export const LEVELS: readonly LevelDef[] = [
  {
    "id": 1,
    "code": "1-1",
    "chapter": 1,
    "index": 1,
    "name": "复刻 1-1",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 412.8,
        "y1": 385.7,
        "x2": 304.8,
        "y2": 385.9,
        "ropes": [
          0
        ]
      }
    ],
    "candy": {
      "x": 359,
      "y": 497.5
    },
    "ropes": [
      {
        "ax": 358.5,
        "ay": 231.5,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 364,
        "y": 634.2
      },
      {
        "x": 363.2,
        "y": 775.3
      },
      {
        "x": 361.5,
        "y": 917.2
      }
    ],
    "mouth": {
      "x": 361.1,
      "y": 1088.8
    }
  },
  {
    "id": 2,
    "code": "1-2",
    "chapter": 1,
    "index": 2,
    "name": "复刻 1-2",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 167.5,
        "y1": 428.8,
        "x2": 59.5,
        "y2": 425.9,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 257.6,
        "y1": 463.7,
        "x2": 179.6,
        "y2": 389,
        "ropes": [
          1
        ],
        "minTime": 3.2
      }
    ],
    "candy": {
      "x": 110.5,
      "y": 539.2
    },
    "ropes": [
      {
        "ax": 117.7,
        "ay": 272.9,
        "slack": 1
      },
      {
        "ax": 367.8,
        "ay": 270.5,
        "slack": 1.2
      },
      {
        "ax": 619.8,
        "ay": 270.3,
        "slack": 1.32
      }
    ],
    "stars": [
      {
        "x": 118.3,
        "y": 654.2
      },
      {
        "x": 630.7,
        "y": 668.7
      },
      {
        "x": 116.6,
        "y": 908.3
      }
    ],
    "mouth": {
      "x": 593.1,
      "y": 1058.3
    }
  },
  {
    "id": 3,
    "code": "1-3",
    "chapter": 1,
    "index": 3,
    "name": "复刻 1-3",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 617.6,
        "y1": 443.9,
        "x2": 518.8,
        "y2": 400.3,
        "ropes": [
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 490.7,
        "y1": 378.7,
        "x2": 422.1,
        "y2": 462,
        "ropes": [
          0
        ],
        "minTime": 1.17
      },
      {
        "kind": "cut",
        "x1": 420.9,
        "y1": 528.2,
        "x2": 496.3,
        "y2": 605.5,
        "ropes": [
          2
        ],
        "minTime": 2.23
      }
    ],
    "candy": {
      "x": 539,
      "y": 488.4
    },
    "ropes": [
      {
        "ax": 342.3,
        "ay": 326.4,
        "slack": 1.08
      },
      {
        "ax": 608.6,
        "ay": 330.6,
        "slack": 1
      },
      {
        "ax": 347.6,
        "ay": 675.2,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 169.5,
        "y": 555.4
      },
      {
        "x": 82.3,
        "y": 711.4
      },
      {
        "x": 348.6,
        "y": 939.8
      }
    ],
    "mouth": {
      "x": 588.8,
      "y": 935.6
    }
  },
  {
    "id": 4,
    "code": "1-4",
    "chapter": 1,
    "index": 4,
    "name": "复刻 1-4",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 416.9,
        "y1": 410.5,
        "x2": 309,
        "y2": 407.9,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 483.9,
        "y1": 579.9,
        "x2": 481.7,
        "y2": 471.9,
        "ropes": [
          2
        ],
        "minTime": 0.43
      },
      {
        "kind": "cut",
        "x1": 240.5,
        "y1": 472,
        "x2": 238.5,
        "y2": 580,
        "ropes": [
          1
        ],
        "minTime": 1.33
      }
    ],
    "candy": {
      "x": 360,
      "y": 528.3
    },
    "ropes": [
      {
        "ax": 367,
        "ay": 244.7,
        "slack": 1
      },
      {
        "ax": 73.1,
        "ay": 522.9,
        "slack": 1.05
      },
      {
        "ax": 652.4,
        "ay": 522.5,
        "slack": 1.08
      },
      {
        "ax": 362.3,
        "ay": 801.6,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 356.4,
        "y": 612.6
      },
      {
        "x": 68.4,
        "y": 790
      },
      {
        "x": 362.9,
        "y": 1055.6
      }
    ],
    "mouth": {
      "x": 588.8,
      "y": 935.6
    }
  },
  {
    "id": 5,
    "code": "1-5",
    "chapter": 1,
    "index": 5,
    "name": "复刻 1-5",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 271.8,
        "y1": 576.3,
        "x2": 163.8,
        "y2": 575.7,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 338.7,
        "y1": 731.9,
        "x2": 329.6,
        "y2": 624.3,
        "ropes": [
          1
        ],
        "minTime": 5.83
      },
      {
        "kind": "pop",
        "minTime": 6.07
      }
    ],
    "candy": {
      "x": 217.1,
      "y": 688.1
    },
    "ropes": [
      {
        "ax": 218.7,
        "ay": 421.2,
        "slack": 1
      },
      {
        "ax": 495.8,
        "ay": 664.3,
        "slack": 1.25
      }
    ],
    "stars": [
      {
        "x": 490.3,
        "y": 278.7
      },
      {
        "x": 484,
        "y": 575.5
      },
      {
        "x": 236.6,
        "y": 824.8
      }
    ],
    "mouth": {
      "x": 491.4,
      "y": 1084.8
    },
    "bubbles": [
      {
        "x": 222.9,
        "y": 964.1
      }
    ]
  },
  {
    "id": 6,
    "code": "1-6",
    "chapter": 1,
    "index": 6,
    "name": "复刻 1-6",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 419.2,
        "y1": 554.2,
        "x2": 311.2,
        "y2": 552.1,
        "ropes": [
          0
        ]
      },
      {
        "kind": "pop",
        "minTime": 2.13
      }
    ],
    "candy": {
      "x": 363.8,
      "y": 628.2
    },
    "ropes": [
      {
        "ax": 367.2,
        "ay": 449.5,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 369.9,
        "y": 321.7
      },
      {
        "x": 370.9,
        "y": 753.1
      },
      {
        "x": 370.1,
        "y": 929
      }
    ],
    "mouth": {
      "x": 359,
      "y": 1086.5
    },
    "bubbles": [
      {
        "x": 356.5,
        "y": 745.6
      }
    ]
  },
  {
    "id": 7,
    "code": "1-7",
    "chapter": 1,
    "index": 7,
    "name": "复刻 1-7",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 424.2,
        "y1": 377.1,
        "x2": 316.2,
        "y2": 376.5,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 314.9,
        "y1": 375.3,
        "x2": 243.3,
        "y2": 456.1,
        "ropes": [
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 251.2,
        "y1": 501.8,
        "x2": 305.3,
        "y2": 595.3,
        "ropes": [
          4
        ]
      },
      {
        "kind": "cut",
        "x1": 595.8,
        "y1": 436.9,
        "x2": 669.5,
        "y2": 418.3,
        "ropes": [
          2
        ],
        "minTime": 0.39
      },
      {
        "kind": "cut",
        "x1": 575.2,
        "y1": 738.1,
        "x2": 645.7,
        "y2": 709.6,
        "ropes": [
          3
        ],
        "minTime": 2.63
      }
    ],
    "candy": {
      "x": 369.5,
      "y": 495.7
    },
    "ropeStiffness": 2.04,
    "ropeDamping": 1.26,
    "ropes": [
      {
        "ax": 371.2,
        "ay": 212.6,
        "slack": 1
      },
      {
        "ax": 154.3,
        "ay": 305.2,
        "slack": 1
      },
      {
        "ax": 601.3,
        "ay": 303.2,
        "slack": 1
      },
      {
        "ax": 606.9,
        "ay": 616.4,
        "slack": 1.2
      },
      {
        "ax": 152.2,
        "ay": 621.5,
        "slack": 1.17
      },
      {
        "ax": 370.9,
        "ay": 741.7,
        "slack": 1.07,
        "elastic": true,
        "stiffness": 0.27,
        "damping": 0.136,
        "stretch": 1.24
      }
    ],
    "stars": [
      {
        "x": 606.3,
        "y": 553.6
      },
      {
        "x": 580,
        "y": 887.3
      },
      {
        "x": 150.1,
        "y": 896.5
      }
    ],
    "mouth": {
      "x": 582.7,
      "y": 1085.2
    }
  },
  {
    "id": 8,
    "code": "1-8",
    "chapter": 1,
    "index": 8,
    "name": "复刻 1-8",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 300.9,
        "y1": 494.1,
        "x2": 208.1,
        "y2": 438.9,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 231,
        "y1": 660.7,
        "x2": 281.3,
        "y2": 565.1,
        "ropes": [
          1
        ],
        "minTime": 2.95
      },
      {
        "kind": "pop",
        "minTime": 4.3,
        "tip": "等糖果绕着绳子升到高处再点破糖泡"
      }
    ],
    "candy": {
      "x": 188.6,
      "y": 577.4
    },
    "ropeElastic": true,
    "ropeStiffness": 0.45,
    "ropes": [
      {
        "ax": 345.5,
        "ay": 313.4,
        "slack": 1
      },
      {
        "ax": 349.5,
        "ay": 662,
        "slack": 1.3
      }
    ],
    "stars": [
      {
        "x": 344.8,
        "y": 209.2
      },
      {
        "x": 622.7,
        "y": 672.9
      },
      {
        "x": 77.9,
        "y": 671
      }
    ],
    "mouth": {
      "x": 347.6,
      "y": 1081.4
    },
    "bubbles": [
      {
        "x": 567.6,
        "y": 913.2
      }
    ]
  },
  {
    "id": 9,
    "code": "1-9",
    "chapter": 1,
    "index": 9,
    "name": "复刻 1-9",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 418,
        "y1": 679.8,
        "x2": 310,
        "y2": 676.7,
        "ropes": [
          0
        ],
        "minTime": 0.45
      },
      {
        "kind": "cut",
        "x1": 259.7,
        "y1": 882.5,
        "x2": 312.2,
        "y2": 976.9,
        "ropes": [
          2
        ],
        "minTime": 3.9
      },
      {
        "kind": "cut",
        "x1": 470.4,
        "y1": 872.1,
        "x2": 405.1,
        "y2": 786.1,
        "ropes": [
          1
        ],
        "minTime": 5.7
      }
    ],
    "candy": {
      "x": 358.1,
      "y": 889.6
    },
    "ropes": [
      {
        "ax": 372.2,
        "ay": 386.4,
        "slack": 1
      },
      {
        "ax": 547.8,
        "ay": 745.5,
        "slack": 1.39
      },
      {
        "ax": 186.3,
        "ay": 985.1,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 220,
        "y": 610.8
      },
      {
        "x": 221,
        "y": 756.2
      },
      {
        "x": 377.7,
        "y": 1022.4
      }
    ],
    "mouth": {
      "x": 365.9,
      "y": 301.2
    },
    "bubbles": [
      {
        "x": 371.4,
        "y": 1029.4
      }
    ]
  },
  {
    "id": 10,
    "code": "1-10",
    "chapter": 1,
    "index": 10,
    "name": "复刻 1-10",
    "hint": "靠近虚线圆圈会出现新的绳锚。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 143.5,
        "y1": 321.3,
        "x2": 35.6,
        "y2": 315.8,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 92,
        "y1": 485.8,
        "x2": 174.9,
        "y2": 416.7,
        "ropes": [
          1
        ],
        "minTime": 0.56
      },
      {
        "kind": "cut",
        "x1": 152.7,
        "y1": 558.8,
        "x2": 235.7,
        "y2": 489.7,
        "ropes": [
          2
        ],
        "minTime": 0.83
      },
      {
        "kind": "cut",
        "x1": 212.8,
        "y1": 632.5,
        "x2": 296,
        "y2": 563.7,
        "ropes": [
          3
        ],
        "minTime": 1.09
      }
    ],
    "candy": {
      "x": 85.7,
      "y": 394
    },
    "ropes": [
      {
        "ax": 94.9,
        "ay": 214.4,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 192.4,
        "y": 697.2
      },
      {
        "x": 333.5,
        "y": 875.1
      },
      {
        "x": 459.6,
        "y": 1059.2
      }
    ],
    "mouth": {
      "x": 593.5,
      "y": 1080.5
    },
    "autoRopes": [
      {
        "x": 199.4,
        "y": 530.3,
        "r": 101,
        "kind": "rope"
      },
      {
        "x": 344,
        "y": 704.1,
        "r": 101,
        "kind": "rope"
      },
      {
        "x": 487.4,
        "y": 880,
        "r": 101,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 11,
    "code": "1-11",
    "chapter": 1,
    "index": 11,
    "name": "复刻 1-11",
    "hint": "靠近虚线圆圈会出现新的绳锚。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 400.5,
        "y1": 339.9,
        "x2": 324.6,
        "y2": 338.5,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 465.5,
        "y1": 435.5,
        "x2": 401.5,
        "y2": 393,
        "ropes": [
          2
        ],
        "minTime": 0.12
      },
      {
        "kind": "cut",
        "x1": 204,
        "y1": 432.5,
        "x2": 135,
        "y2": 403,
        "ropes": [
          1
        ],
        "minTime": 1.55
      },
      {
        "kind": "cut",
        "x1": 148,
        "y1": 518,
        "x2": 76,
        "y2": 542,
        "ropes": [
          3
        ],
        "minTime": 2.02
      },
      {
        "kind": "cut",
        "x1": 327,
        "y1": 736,
        "x2": 279,
        "y2": 795,
        "ropes": [
          4
        ],
        "minTime": 3.7
      },
      {
        "kind": "cut",
        "x1": 542,
        "y1": 812,
        "x2": 466,
        "y2": 805,
        "ropes": [
          5
        ],
        "minTime": 5.25
      }
    ],
    "candy": {
      "x": 360,
      "y": 483
    },
    "ropeStretch": 1.35,
    "ropeStiffness": 0.32,
    "ropeDamping": 0.32,
    "ropes": [
      {
        "ax": 365.1,
        "ay": 195.4,
        "slack": 1,
        "stiffness": 1,
        "damping": 1,
        "stretch": 1
      },
      {
        "ax": 222.9,
        "ay": 291.8,
        "slack": 1.12,
        "stiffness": 1,
        "damping": 1,
        "stretch": 1
      },
      {
        "ax": 509.3,
        "ay": 294.5,
        "slack": 1.14,
        "stiffness": 1,
        "damping": 1,
        "stretch": 1
      }
    ],
    "stars": [
      {
        "x": 65.7,
        "y": 643.8
      },
      {
        "x": 506.1,
        "y": 937.2
      },
      {
        "x": 213,
        "y": 935
      }
    ],
    "mouth": {
      "x": 364,
      "y": 1080.6
    },
    "autoRopes": [
      {
        "x": 82.7,
        "y": 442.1,
        "r": 101,
        "kind": "rope"
      },
      {
        "x": 656.6,
        "y": 444.3,
        "r": 101,
        "kind": "rope"
      },
      {
        "x": 229.3,
        "y": 706.5,
        "r": 101,
        "kind": "rope"
      },
      {
        "x": 512.2,
        "y": 711.4,
        "r": 101,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 12,
    "code": "1-12",
    "chapter": 1,
    "index": 12,
    "name": "复刻 1-12",
    "hint": "靠近虚线圆圈会出现新的绳锚。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 89.2,
        "y1": 864.6,
        "x2": 193.2,
        "y2": 894,
        "ropes": [
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 360.9,
        "y1": 813.9,
        "x2": 336.5,
        "y2": 777.3,
        "ropes": [
          2
        ],
        "minTime": 0.45
      },
      {
        "kind": "cut",
        "x1": 261.8,
        "y1": 713.1,
        "x2": 163,
        "y2": 669.6,
        "ropes": [
          0
        ],
        "minTime": 0.7
      },
      {
        "kind": "cut",
        "x1": 517.3,
        "y1": 745,
        "x2": 507,
        "y2": 788,
        "ropes": [
          3
        ],
        "minTime": 1.45
      }
    ],
    "candy": {
      "x": 161.9,
      "y": 806.1
    },
    "ropeStretch": 1.1,
    "ropeStiffness": 2.5,
    "ropeDamping": 0.2,
    "ropes": [
      {
        "ax": 282.1,
        "ay": 532.9,
        "slack": 0.7
      },
      {
        "ax": 112.5,
        "ay": 943.5,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 332,
        "y": 431
      },
      {
        "x": 286.3,
        "y": 857.5
      },
      {
        "x": 578.9,
        "y": 873.8
      }
    ],
    "mouth": {
      "x": 276.2,
      "y": 1085.7
    },
    "autoRopes": [
      {
        "x": 557.9,
        "y": 322.3,
        "r": 123.8,
        "kind": "rope"
      },
      {
        "x": 424.8,
        "y": 744.8,
        "r": 146.7,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 13,
    "code": "1-13",
    "chapter": 1,
    "index": 13,
    "name": "复刻 1-13",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 410,
        "y1": 675.8,
        "x2": 320.1,
        "y2": 735.7,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 518.4,
        "y1": 696.4,
        "x2": 412.6,
        "y2": 718.3,
        "ropes": [
          1
        ]
      },
      {
        "kind": "pop",
        "x": 470,
        "y": 750,
        "minTime": 2,
        "tip": "等糖泡托着糖果升到上方糖星附近再点破"
      },
      {
        "kind": "pop",
        "x": 323,
        "y": 513,
        "popIndex": 2,
        "minTime": 5.2,
        "tip": "第二个糖泡升到高处时再点破，让第三段糖泡托糖进嘴"
      }
    ],
    "candy": {
      "x": 510.5,
      "y": 924.1
    },
    "bubbleDrift": 1.3,
    "bubbleDriftMouth": true,
    "bubbleStarBonus": 65,
    "ropes": [
      {
        "ax": 164.2,
        "ay": 404.2,
        "slack": 1.12
      },
      {
        "ax": 403.4,
        "ay": 408,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 160.4,
        "y": 541.4
      },
      {
        "x": 569.5,
        "y": 746.9
      },
      {
        "x": 397.9,
        "y": 1039.4
      }
    ],
    "mouth": {
      "x": 161.5,
      "y": 297.6
    },
    "bubbles": [
      {
        "x": 215.2,
        "y": 1014.9
      },
      {
        "x": 392.4,
        "y": 1033.1
      },
      {
        "x": 567.6,
        "y": 1020.4
      }
    ]
  },
  {
    "id": 14,
    "code": "1-14",
    "chapter": 1,
    "index": 14,
    "name": "复刻 1-14",
    "hint": "按住并拖动，用牵引力把糖果带过障碍。靠近虚线圆圈会出现新的绳锚。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 200.6,
        "y1": 772.4,
        "x2": 92.6,
        "y2": 770.1,
        "ropes": [
          0
        ]
      },
      {
        "kind": "pop",
        "x": 145,
        "y": 528,
        "minTime": 2.7
      },
      {
        "kind": "cut",
        "x1": 237.7,
        "y1": 508.1,
        "x2": 230.5,
        "y2": 464.7,
        "ropes": [
          1
        ],
        "minTime": 3.74
      }
    ],
    "candy": {
      "x": 144.8,
      "y": 855.1
    },
    "ropes": [
      {
        "ax": 149,
        "ay": 655.4,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 145.9,
        "y": 548.9
      },
      {
        "x": 541.3,
        "y": 552.3
      },
      {
        "x": 148.4,
        "y": 1040.3
      }
    ],
    "mouth": {
      "x": 548.6,
      "y": 321.4
    },
    "bubbles": [
      {
        "x": 146.7,
        "y": 1034.9
      },
      {
        "x": 535.2,
        "y": 555.6
      }
    ],
    "autoRopes": [
      {
        "x": 323.4,
        "y": 465.5,
        "r": 169.5,
        "kind": "rope"
      }
    ],
    "special": "superpower"
  },
  {
    "id": 15,
    "code": "1-15",
    "chapter": 1,
    "index": 15,
    "name": "复刻 1-15",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 416,
        "y1": 1758.3,
        "x2": 308.2,
        "y2": 1752.5,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 287.7,
        "y1": 1496.5,
        "x2": 287.7,
        "y2": 1604.5,
        "ropes": [
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 435.7,
        "y1": 1328.6,
        "x2": 435.7,
        "y2": 1220.6,
        "ropes": [
          2
        ]
      },
      {
        "kind": "cut",
        "x1": 287.7,
        "y1": 948.2,
        "x2": 287.7,
        "y2": 1056.2,
        "ropes": [
          3
        ]
      },
      {
        "kind": "cut",
        "x1": 435.7,
        "y1": 782.1,
        "x2": 435.7,
        "y2": 674.1,
        "ropes": [
          4
        ]
      },
      {
        "kind": "cut",
        "x1": 287.7,
        "y1": 403.5,
        "x2": 287.7,
        "y2": 511.5,
        "ropes": [
          5
        ]
      }
    ],
    "candy": {
      "x": 358.1,
      "y": 1830.1
    },
    "ropes": [
      {
        "ax": 367.6,
        "ay": 1652.2,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 363.8,
        "y": 318.8
      },
      {
        "x": 358.3,
        "y": 685.2
      },
      {
        "x": 360,
        "y": 1251
      }
    ],
    "mouth": {
      "x": 364,
      "y": 211.9
    },
    "bubbles": [
      {
        "x": 358.1,
        "y": 1993.5
      }
    ],
    "autoRopes": [
      {
        "x": 190.5,
        "y": 457.5,
        "r": 158.1,
        "kind": "rope"
      },
      {
        "x": 542.9,
        "y": 728.1,
        "r": 158.1,
        "kind": "rope"
      },
      {
        "x": 190.5,
        "y": 1002.2,
        "r": 158.1,
        "kind": "rope"
      },
      {
        "x": 542.9,
        "y": 1274.6,
        "r": 158.1,
        "kind": "rope"
      },
      {
        "x": 190.5,
        "y": 1550.5,
        "r": 158.1,
        "kind": "rope"
      }
    ],
    "worldHeight": 2225.9
  },
  {
    "id": 16,
    "code": "1-16",
    "chapter": 1,
    "index": 16,
    "name": "复刻 1-16",
    "hint": "别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 186.4,
        "y1": 351.6,
        "x2": 143.2,
        "y2": 359.6,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 485.1,
        "y1": 361.5,
        "x2": 452.9,
        "y2": 391.5,
        "ropes": [
          1
        ],
        "minTime": 1.37
      },
      {
        "kind": "cut",
        "x1": 351.4,
        "y1": 604.3,
        "x2": 309.4,
        "y2": 591,
        "ropes": [
          2
        ],
        "minTime": 2.17
      }
    ],
    "candy": {
      "x": 181,
      "y": 443
    },
    "ropes": [
      {
        "ax": 148.6,
        "ay": 268.2,
        "slack": 1
      },
      {
        "ax": 367.8,
        "ay": 268.2,
        "slack": 1.13
      },
      {
        "ax": 369.9,
        "ay": 472.8,
        "slack": 1.26
      },
      {
        "ax": 365.9,
        "ay": 680.3,
        "slack": 1.17
      }
    ],
    "stars": [
      {
        "x": 569.5,
        "y": 479.3
      },
      {
        "x": 561.3,
        "y": 713
      },
      {
        "x": 146.3,
        "y": 711.4
      }
    ],
    "mouth": {
      "x": 365.7,
      "y": 1076.5
    },
    "spikes": [
      {
        "x1": 272.4,
        "y1": 615.5,
        "x2": 441.9,
        "y2": 615.5
      },
      {
        "x1": 276.2,
        "y1": 829.7,
        "x2": 447.6,
        "y2": 829.7
      }
    ]
  },
  {
    "id": 17,
    "code": "1-17",
    "chapter": 1,
    "index": 17,
    "name": "复刻 1-17",
    "hint": "别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 136.5,
        "y1": 341.9,
        "x2": 28.7,
        "y2": 347,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 200,
        "y1": 530,
        "x2": 200,
        "y2": 620,
        "ropes": [
          3
        ],
        "minTime": 0.98
      },
      {
        "kind": "cut",
        "x1": 472,
        "y1": 519,
        "x2": 445.5,
        "y2": 527.8,
        "ropes": [
          1
        ],
        "minTime": 1.45
      },
      {
        "kind": "cut",
        "x1": 426,
        "y1": 851.4,
        "x2": 399.1,
        "y2": 843.8,
        "ropes": [
          2
        ],
        "minTime": 2.2
      }
    ],
    "candy": {
      "x": 85.7,
      "y": 410.3
    },
    "ropes": [
      {
        "ax": 78.3,
        "ay": 253.5,
        "slack": 1
      },
      {
        "ax": 368.8,
        "ay": 253.6,
        "slack": 1
      },
      {
        "ax": 581.9,
        "ay": 251.5,
        "slack": 1.35
      },
      {
        "ax": 176.8,
        "ay": 564.5,
        "slack": 1.45,
        "stiffness": 0.2,
        "damping": 2.5
      }
    ],
    "stars": [
      {
        "x": 170.7,
        "y": 480.6
      },
      {
        "x": 496.4,
        "y": 526.3
      },
      {
        "x": 293.9,
        "y": 982.2
      }
    ],
    "mouth": {
      "x": 544.6,
      "y": 943.2
    },
    "spikes": [
      {
        "x1": 573.3,
        "y1": 441.2,
        "x2": 573.3,
        "y2": 604.6
      },
      {
        "x1": 175.2,
        "y1": 693.6,
        "x2": 175.2,
        "y2": 940.5
      }
    ]
  },
  {
    "id": 18,
    "code": "1-18",
    "chapter": 1,
    "index": 18,
    "name": "复刻 1-18",
    "hint": "别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 311.2,
        "y1": 305.4,
        "x2": 235,
        "y2": 381.9,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 338.1,
        "y1": 557.3,
        "x2": 346.3,
        "y2": 600.5,
        "ropes": [
          3
        ],
        "minTime": 0.512
      },
      {
        "kind": "cut",
        "x1": 686.2,
        "y1": 347.5,
        "x2": 647.9,
        "y2": 369.2,
        "ropes": [
          1
        ],
        "minTime": 1.422
      },
      {
        "kind": "cut",
        "x1": 656.9,
        "y1": 604.5,
        "x2": 614.8,
        "y2": 617.6,
        "ropes": [
          2
        ],
        "minTime": 2.513
      }
    ],
    "candy": {
      "x": 361.9,
      "y": 432.1
    },
    "ropes": [
      {
        "ax": 150.5,
        "ay": 221.5,
        "slack": 1,
        "stiffness": 1
      },
      {
        "ax": 588.4,
        "ay": 219.3,
        "slack": 1,
        "stiffness": 0.639
      },
      {
        "ax": 583.4,
        "ay": 442.6,
        "slack": 1.557,
        "stiffness": 0.858
      },
      {
        "ax": 152.2,
        "ay": 614.9,
        "slack": 1.13,
        "stiffness": 1
      },
      {
        "ax": 586.1,
        "ay": 617.3,
        "slack": 1.536,
        "stiffness": 1
      }
    ],
    "stars": [
      {
        "x": 583.8,
        "y": 525.3
      },
      {
        "x": 576.4,
        "y": 837.7
      },
      {
        "x": 364.6,
        "y": 1032
      }
    ],
    "mouth": {
      "x": 609.1,
      "y": 1075.7
    },
    "spikes": [
      {
        "x1": 358.1,
        "y1": 601,
        "x2": 358.1,
        "y2": 680.9
      },
      {
        "x1": 560,
        "y1": 947.7,
        "x2": 643.8,
        "y2": 947.7
      }
    ],
    "ropeStretch": 0.844,
    "ropeStiffness": 0.969,
    "ropeDamping": 0.966
  },
  {
    "id": 19,
    "code": "1-19",
    "chapter": 1,
    "index": 19,
    "name": "复刻 1-19",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 473.9,
        "y1": 896.9,
        "x2": 437.6,
        "y2": 872.1,
        "ropes": [
          0
        ],
        "tip": "等糖果荡进泡泡后，再划断右侧的绳子",
        "minTime": 1.22
      },
      {
        "kind": "pop",
        "tip": "等泡泡升到高处再点破",
        "minTime": 2.38
      }
    ],
    "candy": {
      "x": 647.6,
      "y": 426.7
    },
    "ropes": [],
    "stars": [
      {
        "x": 289.3,
        "y": 307.7
      },
      {
        "x": 651,
        "y": 552.3
      },
      {
        "x": 199.4,
        "y": 649.8
      }
    ],
    "mouth": {
      "x": 193.1,
      "y": 790.7
    },
    "spikes": [
      {
        "x1": 186.7,
        "y1": 223.3,
        "x2": 186.7,
        "y2": 386.7
      },
      {
        "x1": 514.3,
        "y1": 392.2,
        "x2": 516.2,
        "y2": 717.2
      }
    ],
    "bubbles": [
      {
        "x": 400,
        "y": 1022.2
      }
    ],
    "autoRopes": [
      {
        "x": 197.1,
        "y": 467.9,
        "r": 135.2,
        "kind": "rope"
      },
      {
        "x": 512.4,
        "y": 801.8,
        "r": 135.2,
        "kind": "rope"
      }
    ],
    "ropeStretch": 1.5,
    "ropeStiffness": 0.35
  },
  {
    "id": 20,
    "code": "1-20",
    "chapter": 1,
    "index": 20,
    "name": "复刻 1-20",
    "hint": "靠近虚线圆圈会出现新的绳锚。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 235,
        "y1": 330,
        "x2": 510,
        "y2": 330,
        "ropes": [
          0,
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 250,
        "y1": 590,
        "x2": 490,
        "y2": 590,
        "ropes": [
          2,
          3
        ]
      }
    ],
    "candy": {
      "x": 369.5,
      "y": 423
    },
    "ropes": [
      {
        "ax": 192.6,
        "ay": 223.1,
        "slack": 1
      },
      {
        "ax": 554.7,
        "ay": 223.3,
        "slack": 1.04
      }
    ],
    "stars": [
      {
        "x": 361.3,
        "y": 581.7
      },
      {
        "x": 361.5,
        "y": 731.9
      },
      {
        "x": 364.2,
        "y": 866.2
      }
    ],
    "mouth": {
      "x": 364.2,
      "y": 1072.1
    },
    "spikes": [
      {
        "x1": 264.8,
        "y1": 628.2,
        "x2": 205.7,
        "y2": 949.6
      },
      {
        "x1": 468.6,
        "y1": 628.2,
        "x2": 527.6,
        "y2": 949.6
      }
    ],
    "autoRopes": [
      {
        "x": 199.8,
        "y": 657.1,
        "r": 181,
        "kind": "rope"
      },
      {
        "x": 532.6,
        "y": 661.4,
        "r": 181,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 21,
    "code": "1-21",
    "chapter": 1,
    "index": 21,
    "name": "复刻 1-21",
    "hint": "糖泡会托起糖果，注意时机与方向。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 281.2,
        "y1": 788.8,
        "x2": 212,
        "y2": 705.8,
        "ropes": [
          2
        ],
        "minTime": 0.26
      },
      {
        "kind": "cut",
        "x1": 521.6,
        "y1": 707.2,
        "x2": 451.4,
        "y2": 789.2,
        "ropes": [
          3
        ],
        "minTime": 1.06
      },
      {
        "kind": "cut",
        "x1": 252.7,
        "y1": 714.7,
        "x2": 239.7,
        "y2": 607.5,
        "ropes": [
          1
        ],
        "minTime": 2.56
      },
      {
        "kind": "cut",
        "x1": 492.2,
        "y1": 605.8,
        "x2": 480.3,
        "y2": 713.1,
        "ropes": [
          0
        ],
        "minTime": 2.66
      },
      {
        "kind": "pop",
        "holdY": 340
      }
    ],
    "candy": {
      "x": 367.619,
      "y": 646.355
    },
    "ropes": [
      {
        "ax": 650.095,
        "ay": 677.583,
        "slack": 1
      },
      {
        "ax": 78.476,
        "ay": 681.396,
        "slack": 1
      },
      {
        "ax": 79.429,
        "ay": 886.74,
        "slack": 1
      },
      {
        "ax": 650.667,
        "ay": 888.919,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 360,
        "y": 341.333
      },
      {
        "x": 468.571,
        "y": 521.078
      },
      {
        "x": 360,
        "y": 1054.865
      }
    ],
    "mouth": {
      "x": 356.952,
      "y": 248.011
    },
    "bubbles": [
      {
        "x": 366.667,
        "y": 651.257
      },
      {
        "x": 359.81,
        "y": 881.475
      }
    ],
    "ropeStretch": 1.15,
    "ropeStiffness": 0.035,
    "ropeDamping": 6,
    "bubbleMomentum": 1000,
    "bubbleStarBonus": 45
  },
  {
    "id": 22,
    "code": "1-22",
    "chapter": 1,
    "index": 22,
    "name": "复刻 1-22",
    "hint": "糖泡会托起糖果，注意时机与方向。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 213.7,
        "y1": 382.3,
        "x2": 77.2,
        "y2": 351,
        "ropes": [
          1
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 577.9,
        "y1": 435.4,
        "x2": 671.8,
        "y2": 331.6,
        "ropes": [
          0
        ],
        "minTime": 0.42
      },
      {
        "kind": "pop",
        "holdY": 928
      },
      {
        "kind": "cut",
        "x1": 350.6,
        "y1": 527.6,
        "x2": 367.1,
        "y2": 636.4,
        "ropes": [
          2
        ],
        "minTime": 3.44
      },
      {
        "kind": "pop",
        "minTime": 4.08,
        "popIndex": 2
      }
    ],
    "candy": {
      "x": 367.619,
      "y": 417.589
    },
    "ropes": [
      {
        "ax": 658.095,
        "ay": 346.78,
        "slack": 1
      },
      {
        "ax": 77.905,
        "ay": 351.138,
        "slack": 1
      },
      {
        "ax": 368.952,
        "ay": 648.533,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 366.667,
        "y": 265.078
      },
      {
        "x": 112.381,
        "y": 671.773
      },
      {
        "x": 615.238,
        "y": 686.298
      }
    ],
    "mouth": {
      "x": 363.81,
      "y": 1055.773
    },
    "spikes": [
      {
        "x1": 216,
        "y1": 918.513,
        "x2": 299.81,
        "y2": 918.513
      },
      {
        "x1": 417.714,
        "y1": 918.513,
        "x2": 501.524,
        "y2": 918.695
      }
    ],
    "bubbles": [
      {
        "x": 112.571,
        "y": 683.938
      },
      {
        "x": 614.476,
        "y": 688.113
      }
    ],
    "ropeStretch": 1.3,
    "ropeStiffness": 2,
    "ropeDamping": 3,
    "bubbleMomentum": 1000,
    "bubbleStarBonus": 45
  },
  {
    "id": 23,
    "code": "1-23",
    "chapter": 1,
    "index": 23,
    "name": "复刻 1-23",
    "hint": "糖泡会托起糖果，注意时机与方向。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 487.4,
        "y1": 469.5,
        "x2": 483.9,
        "y2": 577.4,
        "ropes": [
          3
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 444.8,
        "y1": 397.8,
        "x2": 503.4,
        "y2": 488.5,
        "ropes": [
          0
        ],
        "minTime": 0.39
      },
      {
        "kind": "cut",
        "x1": 235.3,
        "y1": 577.3,
        "x2": 231.8,
        "y2": 469.3,
        "ropes": [
          2
        ],
        "minTime": 0.52
      },
      {
        "kind": "cut",
        "x1": 511,
        "y1": 548.3,
        "x2": 455.8,
        "y2": 641.2,
        "ropes": [
          5
        ],
        "minTime": 0.72
      },
      {
        "kind": "cut",
        "x1": 262.5,
        "y1": 639.7,
        "x2": 206.2,
        "y2": 547.5,
        "ropes": [
          4
        ],
        "minTime": 1.66
      },
      {
        "kind": "cut",
        "x1": 209.3,
        "y1": 497.2,
        "x2": 263.1,
        "y2": 403.5,
        "ropes": [
          1
        ],
        "minTime": 3.19
      }
    ],
    "candy": {
      "x": 356.19,
      "y": 519.262
    },
    "ropes": [
      {
        "ax": 636.952,
        "ay": 338.065,
        "slack": 1
      },
      {
        "ax": 70.476,
        "ay": 355.132,
        "slack": 1
      },
      {
        "ax": 64.19,
        "ay": 528.885,
        "slack": 1,
        "stiffness": 0.28
      },
      {
        "ax": 664.381,
        "ay": 529.248,
        "slack": 1
      },
      {
        "ax": 66.095,
        "ay": 696.284,
        "slack": 1,
        "stiffness": 0.045
      },
      {
        "ax": 659.048,
        "ay": 699.007,
        "slack": 1,
        "stiffness": 0.045
      }
    ],
    "stars": [
      {
        "x": 363.81,
        "y": 664.511
      },
      {
        "x": 135.238,
        "y": 891.461
      },
      {
        "x": 361.905,
        "y": 1013.106
      }
    ],
    "mouth": {
      "x": 370.286,
      "y": 259.087
    },
    "spikes": [
      {
        "x1": 204.381,
        "y1": 376.556,
        "x2": 204.381,
        "y2": 701.73
      },
      {
        "x1": 512.762,
        "y1": 374.559,
        "x2": 512.762,
        "y2": 699.733
      }
    ],
    "bubbles": [
      {
        "x": 364.19,
        "y": 1027.813
      }
    ],
    "ropeStretch": 2.5,
    "ropeStiffness": 0.09,
    "ropeDamping": 0.2,
    "bubbleMomentum": 1000,
    "bubbleStarBonus": 45,
    "outLeft": -260
  },
  {
    "id": 24,
    "code": "1-24",
    "chapter": 1,
    "index": 24,
    "name": "复刻 1-24",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 538.4,
        "y1": 906.5,
        "x2": 582.2,
        "y2": 1039.5,
        "ropes": [
          2
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 525.0,
        "y1": 599.2,
        "x2": 626.9,
        "y2": 503.2,
        "ropes": [
          0
        ],
        "minTime": 0.1
      },
      {
        "kind": "cut",
        "x1": 224.6,
        "y1": 645.6,
        "x2": 227.6,
        "y2": 725.5,
        "ropes": [
          1
        ],
        "minTime": 0.493
      }
    ],
    "candy": {
      "x": 514.286,
      "y": 833.362
    },
    "ropes": [
      {
        "ax": 625.524,
        "ay": 504.556,
        "slack": 0.767
      },
      {
        "ax": 224.19,
        "ay": 634.372,
        "slack": 0.764
      },
      {
        "ax": 581.143,
        "ay": 1036.346,
        "slack": 0.648
      }
    ],
    "stars": [
      {
        "x": 266.667,
        "y": 314.099
      },
      {
        "x": 385.714,
        "y": 508.369
      },
      {
        "x": 453.333,
        "y": 708.085
      }
    ],
    "mouth": {
      "x": 145.714,
      "y": 349.14
    },
    "ropeStretch": 1.762,
    "ropeStiffness": 1.267,
    "ropeDamping": 0.3
  },
  {
    "id": 25,
    "code": "1-25",
    "chapter": 1,
    "index": 25,
    "name": "复刻 1-25",
    "hint": "糖泡会托起糖果，注意时机与方向。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 424.8,
        "y1": 260.4,
        "x2": 486.1,
        "y2": 349.4,
        "ropes": [
          1
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 321.1,
        "y1": 484.8,
        "x2": 246.1,
        "y2": 407.1,
        "ropes": [
          2,
          0
        ],
        "minTime": 1.71
      },
      {
        "kind": "cut",
        "x1": 483.5,
        "y1": 403.9,
        "x2": 409.2,
        "y2": 482.3,
        "ropes": [
          3
        ],
        "minTime": 2.08
      },
      {
        "kind": "pop",
        "holdY": 250
      },
      {
        "kind": "cut",
        "x1": 367.8,
        "y1": 548.1,
        "x2": 264.3,
        "y2": 517.1,
        "ropes": [
          4
        ],
        "minTime": 4.34
      }
    ],
    "candy": {
      "x": 365.714,
      "y": 366.752
    },
    "ropes": [
      {
        "ax": 156.19,
        "ay": 219.325,
        "slack": 1
      },
      {
        "ax": 579.429,
        "ay": 219.506,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 360,
        "y": 245.106
      },
      {
        "x": 365.714,
        "y": 539.234
      },
      {
        "x": 360,
        "y": 766.184
      }
    ],
    "mouth": {
      "x": 358.667,
      "y": 1090.996
    },
    "spikes": [
      {
        "x1": 26.476,
        "y1": 887.285,
        "x2": 110.286,
        "y2": 887.104
      },
      {
        "x1": 604.571,
        "y1": 885.288,
        "x2": 688.571,
        "y2": 885.288
      }
    ],
    "bubbles": [
      {
        "x": 363.048,
        "y": 545.589
      }
    ],
    "autoRopes": [
      {
        "x": 170.286,
        "y": 555.393,
        "r": 179.048,
        "kind": "rope"
      },
      {
        "x": 557.714,
        "y": 548.494,
        "r": 180.952,
        "kind": "rope"
      },
      {
        "x": 247.429,
        "y": 761.645,
        "r": 110.476,
        "kind": "rope"
      },
      {
        "x": 492,
        "y": 763.824,
        "r": 112.381,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 26,
    "code": "2-1",
    "chapter": 2,
    "index": 1,
    "name": "复刻 2-1",
    "hint": "点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 2,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 3,
        "minTime": 1.61
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 2.06
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 3.04
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 4,
        "minTime": 3.37
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 4.35
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 5,
        "minTime": 5.02
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 3,
        "minTime": 5.92
      },
      {
        "kind": "cut",
        "x1": 312.1,
        "y1": 509.5,
        "x2": 420.1,
        "y2": 509.9,
        "ropes": [
          0
        ],
        "minTime": 6.03
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 6,
        "minTime": 6.19
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 6.49
      }
    ],
    "candy": {
      "x": 365.714,
      "y": 637.277
    },
    "ropes": [
      {
        "ax": 366.667,
        "ay": 333.526,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 38.095,
        "y": 334.071
      },
      {
        "x": 358.095,
        "y": 508.369
      },
      {
        "x": 666.667,
        "y": 332.255
      }
    ],
    "mouth": {
      "x": 572.952,
      "y": 1055.591
    },
    "cushions": [
      {
        "x": 93.524,
        "y": 659.064,
        "angle": 0
      },
      {
        "x": 624.19,
        "y": 641.452,
        "angle": 3.1416
      },
      {
        "x": 367.048,
        "y": 842.621,
        "angle": 4.71
      }
    ]
  },
  {
    "id": 27,
    "code": "2-2",
    "chapter": 2,
    "index": 2,
    "name": "复刻 2-2",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 312.4,
        "y1": 768.4,
        "x2": 420.4,
        "y2": 766.8,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 0.83
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 1.23
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 1.31
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 4,
        "minTime": 2.24
      }
    ],
    "candy": {
      "x": 367.619,
      "y": 849.702
    },
    "ropes": [
      {
        "ax": 364.762,
        "ay": 654.162,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 215.238,
        "y": 432.113
      },
      {
        "x": 499.048,
        "y": 615.489
      },
      {
        "x": 361.905,
        "y": 1022.184
      }
    ],
    "mouth": {
      "x": 218.095,
      "y": 339.699
    },
    "bubbles": [
      {
        "x": 364.19,
        "y": 1040.704
      }
    ],
    "cushions": [
      {
        "x": 68.762,
        "y": 745.305,
        "angle": 0
      },
      {
        "x": 651.238,
        "y": 572.641,
        "angle": 3.1416
      }
    ]
  },
  {
    "id": 28,
    "code": "2-3",
    "chapter": 2,
    "index": 3,
    "name": "复刻 2-3",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 1.23
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 1.41
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 1.51
      },
      {
        "kind": "pop",
        "minTime": 3.54
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 3,
        "minTime": 3.69
      },
      {
        "kind": "cut",
        "x1": 440.9,
        "y1": 448.2,
        "x2": 548.8,
        "y2": 451.6,
        "ropes": [
          0
        ],
        "minTime": 3.82
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 4.41
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 4,
        "minTime": 4.53
      }
    ],
    "candy": {
      "x": 491.429,
      "y": 559.206
    },
    "ropes": [
      {
        "ax": 499.619,
        "ay": 299.03,
        "slack": 1
      },
      {
        "ax": 227.81,
        "ay": 572.641,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 215.238,
        "y": 290.496
      },
      {
        "x": 215.238,
        "y": 666.326
      },
      {
        "x": 215.238,
        "y": 858.78
      }
    ],
    "mouth": {
      "x": 428,
      "y": 854.241
    },
    "spikes": [
      {
        "x1": 40,
        "y1": 674.678,
        "x2": 124,
        "y2": 674.678
      },
      {
        "x1": 323.048,
        "y1": 672.318,
        "x2": 663.81,
        "y2": 672.499
      }
    ],
    "bubbles": [
      {
        "x": 218.286,
        "y": 434.292
      }
    ],
    "cushions": [
      {
        "x": 82.286,
        "y": 865.498,
        "angle": 0
      },
      {
        "x": 640,
        "y": 566.287,
        "angle": 3.1416
      }
    ]
  },
  {
    "id": 29,
    "code": "2-4",
    "chapter": 2,
    "index": 4,
    "name": "复刻 2-4",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 4,
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 271.4,
        "y1": 388.3,
        "x2": 374.1,
        "y2": 421.7,
        "ropes": [
          1
        ],
        "minTime": 1.54
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 5,
        "minTime": 1.74
      },
      {
        "kind": "cut",
        "x1": 184.7,
        "y1": 429.6,
        "x2": 281,
        "y2": 380.7,
        "ropes": [
          0
        ],
        "minTime": 1.83
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 6,
        "minTime": 2.96
      },
      {
        "kind": "cut",
        "x1": 271.9,
        "y1": 614.5,
        "x2": 189.8,
        "y2": 544.3,
        "ropes": [
          2
        ],
        "minTime": 3.06
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 9,
        "minTime": 4.28
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 10,
        "minTime": 5.61
      },
      {
        "kind": "cut",
        "x1": 346.9,
        "y1": 573,
        "x2": 239.2,
        "y2": 582,
        "ropes": [
          3
        ],
        "minTime": 5.93
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 12,
        "minTime": 6.08
      }
    ],
    "candy": {
      "x": 287.619,
      "y": 512.908
    },
    "ropes": [
      {
        "ax": 157.143,
        "ay": 256.363,
        "slack": 1
      },
      {
        "ax": 371.238,
        "ay": 256,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 70.476,
        "y": 728.057
      },
      {
        "x": 647.619,
        "y": 729.872
      },
      {
        "x": 525.714,
        "y": 969.532
      }
    ],
    "mouth": {
      "x": 533.905,
      "y": 370.928
    },
    "bubbles": [
      {
        "x": 528.571,
        "y": 971.529
      }
    ],
    "autoRopes": [
      {
        "x": 152.381,
        "y": 671.228,
        "r": 66.667,
        "kind": "rope"
      },
      {
        "x": 300.571,
        "y": 666.689,
        "r": 66.667,
        "kind": "rope"
      },
      {
        "x": 447.238,
        "y": 668.505,
        "r": 66.667,
        "kind": "rope"
      },
      {
        "x": 595.238,
        "y": 664.511,
        "r": 66.667,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 64,
        "y": 844.074,
        "angle": 0
      }
    ]
  },
  {
    "id": 30,
    "code": "2-5",
    "chapter": 2,
    "index": 5,
    "name": "复刻 2-5",
    "hint": "点按蓝色气垫，把糖果吹向团仔。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 148,
        "y1": 322.8,
        "x2": 255.7,
        "y2": 314,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 267.6,
        "y1": 326.3,
        "x2": 281.5,
        "y2": 433.4,
        "ropes": [
          2
        ],
        "minTime": 0.527
      },
      {
        "kind": "cut",
        "x1": 312.6,
        "y1": 410.2,
        "x2": 240.4,
        "y2": 490.6,
        "ropes": [
          3
        ],
        "minTime": 1.9
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 3.5
      }
    ],
    "candy": {
      "x": 207.619,
      "y": 388.539
    },
    "ropes": [
      {
        "ax": 193.905,
        "ay": 221.504,
        "slack": 1
      },
      {
        "ax": 368.762,
        "ay": 219.143,
        "slack": 1,
        "stiffness": 0.0245,
        "damping": 0.095,
        "stretch": 2.6971
      },
      {
        "ax": 367.048,
        "ay": 367.841,
        "slack": 0.65
      },
      {
        "ax": 371.619,
        "ay": 535.784,
        "slack": 1.15,
        "stiffness": 0.3763,
        "damping": 1.8575,
        "stretch": 1.8272
      }
    ],
    "stars": [
      {
        "x": 419.048,
        "y": 1009.475
      },
      {
        "x": 580.952,
        "y": 619.121
      },
      {
        "x": 127.619,
        "y": 724.426
      }
    ],
    "mouth": {
      "x": 126.667,
      "y": 1051.052
    },
    "spikes": [
      {
        "x1": 48.571,
        "y1": 612.221,
        "x2": 389.333,
        "y2": 612.403
      },
      {
        "x1": 325.333,
        "y1": 885.106,
        "x2": 665.524,
        "y2": 884.199
      },
      {
        "x1": 683.619,
        "y1": 905.078,
        "x2": 683.429,
        "y2": 1068.301
      }
    ],
    "cushions": [
      {
        "x": 585.905,
        "y": 1000.579,
        "angle": 3.1416
      }
    ],
    "ropeStretch": 1.9,
    "ropeStiffness": 0.35,
    "ropeDamping": 2
  },
  {
    "id": 31,
    "code": "2-6",
    "chapter": 2,
    "index": 6,
    "name": "复刻 2-6",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 3,
        "taps": 1,
        "minTime": 0.227
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 0.441
      },
      {
        "kind": "cushion",
        "c": 3,
        "taps": 2,
        "minTime": 0.505
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 1,
        "minTime": 1.897
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 1.943
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 2,
        "minTime": 2.015
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 3,
        "minTime": 2.302
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 2.451
      },
      {
        "kind": "cushion",
        "c": 3,
        "taps": 3,
        "minTime": 2.924
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 3.097
      },
      {
        "kind": "cut",
        "x1": 319,
        "y1": 297.7,
        "x2": 426.8,
        "y2": 291.5,
        "ropes": [
          0
        ],
        "minTime": 3.298
      },
      {
        "kind": "cushion",
        "c": 3,
        "taps": 4,
        "minTime": 3.814
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 3,
        "minTime": 4.066
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 4.723
      }
    ],
    "candy": {
      "x": 377.143,
      "y": 367.66
    },
    "ropes": [
      {
        "ax": 367.048,
        "ay": 193.725,
        "slack": 1.1054
      }
    ],
    "stars": [
      {
        "x": 220.952,
        "y": 357.674
      },
      {
        "x": 491.429,
        "y": 648.17
      },
      {
        "x": 228.571,
        "y": 927.773
      }
    ],
    "mouth": {
      "x": 492.571,
      "y": 1093.356
    },
    "bubbles": [
      {
        "x": 83.238,
        "y": 355.858,
        "fragile": true
      },
      {
        "x": 495.048,
        "y": 360.216,
        "fragile": true
      },
      {
        "x": 630.095,
        "y": 362.394,
        "fragile": true
      },
      {
        "x": 83.238,
        "y": 510.366,
        "fragile": true
      },
      {
        "x": 224.952,
        "y": 501.833,
        "fragile": true
      },
      {
        "x": 357.714,
        "y": 506.009,
        "fragile": true
      },
      {
        "x": 490.476,
        "y": 506.009,
        "fragile": true
      },
      {
        "x": 630.095,
        "y": 506.009,
        "fragile": true
      },
      {
        "x": 224.952,
        "y": 643.268,
        "fragile": true
      },
      {
        "x": 357.714,
        "y": 647.626,
        "fragile": true
      },
      {
        "x": 89.905,
        "y": 793.418,
        "fragile": true
      },
      {
        "x": 224.952,
        "y": 784.885,
        "fragile": true
      },
      {
        "x": 357.714,
        "y": 789.061,
        "fragile": true
      },
      {
        "x": 490.476,
        "y": 789.061,
        "fragile": true
      },
      {
        "x": 623.238,
        "y": 789.061,
        "fragile": true
      },
      {
        "x": 362.286,
        "y": 928.499,
        "fragile": true
      },
      {
        "x": 495.048,
        "y": 928.499,
        "fragile": true
      }
    ],
    "cushions": [
      {
        "x": 79.429,
        "y": 659.064,
        "angle": 5.89
      },
      {
        "x": 81.714,
        "y": 936.67,
        "angle": 5.89
      },
      {
        "x": 641.524,
        "y": 646.173,
        "angle": 3.53
      },
      {
        "x": 641.714,
        "y": 923.96,
        "angle": 3.53
      }
    ],
    "cushionPower": 2.8148,
    "ropeStiffness": 0.7264,
    "ropeDamping": 0.5664,
    "ropeStretch": 0.8714
  },
  {
    "id": 32,
    "code": "2-7",
    "chapter": 2,
    "index": 7,
    "name": "复刻 2-7",
    "hint": "点按蓝色气垫，把糖果吹向团仔。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 0.003
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 0.302
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 0.398
      },
      {
        "kind": "cut",
        "x1": 305.4,
        "y1": 503,
        "x2": 413.3,
        "y2": 507.4,
        "ropes": [
          1
        ],
        "minTime": 0.447
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 4,
        "minTime": 0.481
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 5,
        "minTime": 0.751
      },
      {
        "kind": "cut",
        "x1": 304,
        "y1": 552.3,
        "x2": 411.9,
        "y2": 557.7,
        "ropes": [
          2
        ],
        "minTime": 1.232
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 1.937
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 6,
        "minTime": 2.809
      },
      {
        "kind": "cut",
        "x1": 304.5,
        "y1": 458.7,
        "x2": 412.5,
        "y2": 461.4,
        "ropes": [
          0
        ],
        "minTime": 4.304
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 4.836
      }
    ],
    "candy": {
      "x": 354.286,
      "y": 628.199
    },
    "ropes": [
      {
        "ax": 364.381,
        "ay": 227.858,
        "slack": 1.714
      },
      {
        "ax": 366.286,
        "ay": 335.342,
        "slack": 0.7901
      },
      {
        "ax": 363.048,
        "ay": 453.901,
        "slack": 0.7399
      }
    ],
    "stars": [
      {
        "x": 523.81,
        "y": 466.61
      },
      {
        "x": 356.19,
        "y": 809.759
      },
      {
        "x": 360,
        "y": 991.319
      }
    ],
    "mouth": {
      "x": 572.952,
      "y": 1048.148
    },
    "spikes": [
      {
        "x1": 318.857,
        "y1": 874.757,
        "x2": 402.667,
        "y2": 874.576
      }
    ],
    "cushions": [
      {
        "x": 124.952,
        "y": 633.282,
        "angle": 0
      },
      {
        "x": 590.476,
        "y": 800.681,
        "angle": 3.1416
      }
    ],
    "cushionPower": 0.953,
    "ropeStretch": 2.466,
    "ropeStiffness": 0.2284,
    "ropeDamping": 0.7706
  },
  {
    "id": 33,
    "code": "2-8",
    "chapter": 2,
    "index": 8,
    "name": "复刻 2-8",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 2.58
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 4.24
      },
      {
        "kind": "cut",
        "x1": 285.8,
        "y1": 982.5,
        "x2": 177.8,
        "y2": 984.5,
        "ropes": [
          0
        ],
        "minTime": 4.65
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 5.18
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 6,
        "minTime": 5.9
      },
      {
        "kind": "pop",
        "holdY": 360
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 8,
        "minTime": 8.01
      },
      {
        "kind": "cut",
        "x1": 317.5,
        "y1": 684.6,
        "x2": 407,
        "y2": 745.1,
        "ropes": [
          1
        ],
        "minTime": 8.86
      }
    ],
    "candy": {
      "x": 230.476,
      "y": 909.617
    },
    "ropes": [
      {
        "ax": 233.714,
        "ay": 1085.549,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 535.238,
        "y": 321.362
      },
      {
        "x": 260.952,
        "y": 457.532
      },
      {
        "x": 529.524,
        "y": 867.858
      }
    ],
    "mouth": {
      "x": 537.524,
      "y": 1063.943
    },
    "spikes": [
      {
        "x1": 230.667,
        "y1": 747.847,
        "x2": 520.762,
        "y2": 576.999,
        "spin": {
          "cx": 375.619,
          "cy": 662.695,
          "r": 168,
          "omega": 2.0944,
          "phase": 2.588
        }
      }
    ],
    "bubbles": [
      {
        "x": 234.286,
        "y": 910.706
      }
    ],
    "autoRopes": [
      {
        "x": 544.19,
        "y": 445.912,
        "r": 78.095,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 120.381,
        "y": 463.342,
        "angle": 0
      }
    ],
    "cushionPower": 0.75
  },
  {
    "id": 34,
    "code": "2-9",
    "chapter": 2,
    "index": 9,
    "name": "复刻 2-9",
    "hint": "别让蜘蛛碰到糖果。别让糖果碰到尖刺。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 206.9,
        "y1": 306.6,
        "x2": 314.9,
        "y2": 309.7,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 353.7,
        "y1": 451.8,
        "x2": 255.1,
        "y2": 495.8,
        "ropes": [
          1
        ],
        "minTime": 1.83
      }
    ],
    "candy": {
      "x": 259.048,
      "y": 372.199
    },
    "ropes": [
      {
        "ax": 263.429,
        "ay": 219.688,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 251.429,
        "y": 590.071
      },
      {
        "x": 567.619,
        "y": 738.95
      },
      {
        "x": 360,
        "y": 925.957
      }
    ],
    "mouth": {
      "x": 367.048,
      "y": 1086.638
    },
    "spikes": [
      {
        "x1": 227.048,
        "y1": 955.007,
        "x2": 226.857,
        "y2": 1035.438
      },
      {
        "x1": 494.667,
        "y1": 953.01,
        "x2": 494.667,
        "y2": 1033.078
      }
    ],
    "autoRopes": [
      {
        "x": 367.048,
        "y": 614.037,
        "r": 179.048,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 35,
    "code": "2-10",
    "chapter": 2,
    "index": 10,
    "name": "复刻 2-10",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 56.2,
        "y1": 412.1,
        "x2": 164.2,
        "y2": 411.8,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 219,
        "y1": 527.8,
        "x2": 141.6,
        "y2": 603.2,
        "ropes": [
          2
        ],
        "minTime": 1.3
      },
      {
        "kind": "cut",
        "x1": 212.1,
        "y1": 412.2,
        "x2": 238.8,
        "y2": 516.9,
        "ropes": [
          1
        ],
        "minTime": 2.05
      },
      {
        "kind": "pop",
        "holdY": 340
      },
      {
        "kind": "cut",
        "x1": 295.5,
        "y1": 515.2,
        "x2": 252.5,
        "y2": 614.3,
        "ropes": [
          3
        ],
        "minTime": 4.4
      }
    ],
    "candy": {
      "x": 110.476,
      "y": 493.844
    },
    "ropes": [
      {
        "ax": 109.905,
        "ay": 298.848,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 255.238,
        "y": 299.574
      },
      {
        "x": 563.81,
        "y": 884.199
      },
      {
        "x": 99.048,
        "y": 835.177
      }
    ],
    "mouth": {
      "x": 564.952,
      "y": 1071.932
    },
    "bubbles": [
      {
        "x": 375.81,
        "y": 877.481
      }
    ],
    "autoRopes": [
      {
        "x": 384.19,
        "y": 424.125,
        "r": 146.667,
        "kind": "rope"
      },
      {
        "x": 276.762,
        "y": 664.511,
        "r": 146.667,
        "kind": "spider"
      },
      {
        "x": 499.81,
        "y": 662.695,
        "r": 146.667,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 36,
    "code": "2-11",
    "chapter": 2,
    "index": 11,
    "name": "复刻 2-11",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 259.4,
        "y1": 691.1,
        "x2": 313.5,
        "y2": 597.6,
        "ropes": [
          0,
          2
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 425.7,
        "y1": 597.6,
        "x2": 481.6,
        "y2": 690,
        "ropes": [
          1
        ],
        "minTime": 0.36
      },
      {
        "kind": "cut",
        "x1": 480.6,
        "y1": 697.6,
        "x2": 423.8,
        "y2": 789.4,
        "ropes": [
          3
        ],
        "minTime": 3.41
      },
      {
        "kind": "pop",
        "holdY": 300
      },
      {
        "kind": "cut",
        "x1": 321.3,
        "y1": 585.3,
        "x2": 429.2,
        "y2": 589.2,
        "ropes": [
          4
        ],
        "minTime": 6.51
      }
    ],
    "candy": {
      "x": 371.429,
      "y": 693.56
    },
    "ropes": [
      {
        "ax": 169.143,
        "ay": 576.454,
        "slack": 0.8,
        "stiffness": 1,
        "stretch": 1
      },
      {
        "ax": 567.238,
        "ay": 575.001,
        "slack": 0.8,
        "stiffness": 1,
        "stretch": 1
      },
      {
        "ax": 165.905,
        "ay": 812.301,
        "slack": 0.8,
        "stiffness": 1,
        "stretch": 1
      },
      {
        "ax": 563.81,
        "ay": 812.482,
        "slack": 0.8,
        "stiffness": 1,
        "stretch": 1
      }
    ],
    "stars": [
      {
        "x": 146.667,
        "y": 686.298
      },
      {
        "x": 575.238,
        "y": 697.191
      },
      {
        "x": 567.619,
        "y": 437.56
      }
    ],
    "mouth": {
      "x": 157.333,
      "y": 1004.573
    },
    "spikes": [
      {
        "x1": 321.143,
        "y1": 625.112,
        "x2": 405.143,
        "y2": 625.112
      },
      {
        "x1": 321.143,
        "y1": 762.916,
        "x2": 405.143,
        "y2": 762.916
      }
    ],
    "bubbles": [
      {
        "x": 553.143,
        "y": 1002.031
      }
    ],
    "autoRopes": [
      {
        "x": 380.571,
        "y": 440.465,
        "r": 163.81,
        "kind": "spider"
      }
    ],
    "ropeStretch": 1.05,
    "ropeStiffness": 0.05,
    "bubbleStarBonus": 45,
    "spiderSpeed": 42,
    "autoTriggerPad": 27
  },
  {
    "id": 37,
    "code": "2-12",
    "chapter": 2,
    "index": 12,
    "name": "复刻 2-12",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 193.5,
        "y1": 398.2,
        "x2": 301.1,
        "y2": 407.5,
        "ropes": [
          0
        ],
        "minTime": 0.001
      },
      {
        "kind": "cut",
        "x1": 175.3,
        "y1": 520.1,
        "x2": 193.5,
        "y2": 413.7,
        "ropes": [
          1
        ],
        "minTime": 0.011
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 1.54
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 1.63
      },
      {
        "kind": "cushion",
        "c": 3,
        "taps": 1,
        "minTime": 2.39
      },
      {
        "kind": "cushion",
        "c": 4,
        "taps": 1,
        "minTime": 4.97
      },
      {
        "kind": "pop",
        "minTime": 3.42
      }
    ],
    "candy": {
      "x": 240.952,
      "y": 476.596
    },
    "ropes": [
      {
        "ax": 256,
        "ay": 301.027,
        "slack": 1
      },
      {
        "ax": 106.286,
        "ay": 453.538,
        "slack": 1,
        "spider": true
      }
    ],
    "stars": [
      {
        "x": 461.524,
        "y": 531.79
      },
      {
        "x": 846.667,
        "y": 524.709
      },
      {
        "x": 1243.429,
        "y": 535.603
      }
    ],
    "mouth": {
      "x": 1040.381,
      "y": 1070.479
    },
    "spikes": [
      {
        "x1": 1318.095,
        "y1": 395.983,
        "x2": 1318.095,
        "y2": 721.339
      }
    ],
    "bubbles": [
      {
        "x": 245.143,
        "y": 677.22
      }
    ],
    "cushions": [
      {
        "x": 143.81,
        "y": 281.418,
        "angle": 0.785
      },
      {
        "x": 357.905,
        "y": 281.418,
        "angle": 0.785
      },
      {
        "x": 576.381,
        "y": 282.326,
        "angle": 0.785
      },
      {
        "x": 789.524,
        "y": 282.326,
        "angle": 0.785
      },
      {
        "x": 987.619,
        "y": 282.326,
        "angle": 0.785
      }
    ],
    "worldWidth": 1440,
    "bubbleDrift": 1.55,
    "bubbleDriftMouth": true,
    "bubbleDragX": 2.51,
    "cushionPower": 1.22
  },
  {
    "id": 38,
    "code": "2-13",
    "chapter": 2,
    "index": 13,
    "name": "复刻 2-13",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 299.6,
        "y1": 443.5,
        "x2": 380.8,
        "y2": 372.2,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 399.1,
        "y1": 371.5,
        "x2": 478.8,
        "y2": 444.4,
        "ropes": [
          1
        ],
        "minTime": 2.27
      },
      {
        "kind": "cut",
        "x1": 434.3,
        "y1": 624.2,
        "x2": 326.5,
        "y2": 618.7,
        "ropes": [
          2
        ],
        "minTime": 4.46
      },
      {
        "kind": "pop",
        "holdY": 310
      }
    ],
    "candy": {
      "x": 388.571,
      "y": 462.979
    },
    "ropes": [
      {
        "ax": 273.333,
        "ay": 331.711,
        "slack": 1
      },
      {
        "ax": 508.571,
        "ay": 331.892,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 600,
        "y": 481.135
      },
      {
        "x": 171.429,
        "y": 867.858
      },
      {
        "x": 529.524,
        "y": 876.936
      }
    ],
    "mouth": {
      "x": 391.429,
      "y": 262.718
    },
    "bubbles": [
      {
        "x": 362.286,
        "y": 634.735
      },
      {
        "x": 211.429,
        "y": 716.255
      },
      {
        "x": 173.333,
        "y": 866.406
      },
      {
        "x": 222.667,
        "y": 1003.665
      },
      {
        "x": 357.714,
        "y": 1065.759
      }
    ],
    "autoRopes": [
      {
        "x": 369.143,
        "y": 840.261,
        "r": 135.238,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 39,
    "code": "2-14",
    "chapter": 2,
    "index": 14,
    "name": "复刻 2-14",
    "hint": "别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 213,
        "y1": 587.2,
        "x2": 290.8,
        "y2": 512.2,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 425.4,
        "y1": 751,
        "x2": 317.4,
        "y2": 751,
        "ropes": [
          3
        ],
        "minTime": 0.13
      },
      {
        "kind": "cut",
        "x1": 451.6,
        "y1": 510,
        "x2": 530.1,
        "y2": 584.2,
        "ropes": [
          2
        ],
        "minTime": 0.54
      },
      {
        "kind": "cut",
        "x1": 320,
        "y1": 549.5,
        "x2": 428,
        "y2": 551.7,
        "ropes": [
          1
        ],
        "minTime": 1.96
      },
      {
        "kind": "cut",
        "x1": 291.1,
        "y1": 733.9,
        "x2": 282.8,
        "y2": 626.2,
        "ropes": [
          4
        ],
        "minTime": 2.37
      }
    ],
    "candy": {
      "x": 371.429,
      "y": 673.589
    },
    "ropes": [
      {
        "ax": 86.857,
        "ay": 378.553,
        "slack": 0.6
      },
      {
        "ax": 377.524,
        "ay": 380.732,
        "slack": 0.48
      },
      {
        "ax": 655.81,
        "ay": 372.38,
        "slack": 0.68
      },
      {
        "ax": 371.429,
        "ay": 857.872,
        "slack": 0.6
      }
    ],
    "stars": [
      {
        "x": 379.048,
        "y": 232.397
      },
      {
        "x": 529.524,
        "y": 399.433
      },
      {
        "x": 137.143,
        "y": 824.284
      }
    ],
    "mouth": {
      "x": 361.524,
      "y": 1095.535
    },
    "autoRopes": [
      {
        "x": 170.286,
        "y": 689.021,
        "r": 90.476,
        "kind": "spider"
      },
      {
        "x": 567.048,
        "y": 689.203,
        "r": 90.476,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 40,
    "code": "2-15",
    "chapter": 2,
    "index": 15,
    "name": "复刻 2-15",
    "hint": "别让蜘蛛碰到糖果。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 406.8,
        "y1": 713.4,
        "x2": 299.2,
        "y2": 722.1,
        "ropes": [
          1
        ],
        "minTime": 0.83
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 1.83
      },
      {
        "kind": "cut",
        "x1": 297.9,
        "y1": 422.3,
        "x2": 405.7,
        "y2": 428.1,
        "ropes": [
          0
        ],
        "minTime": 2.75
      }
    ],
    "candy": {
      "x": 342.857,
      "y": 591.887
    },
    "ropes": [
      {
        "ax": 364.19,
        "ay": 194.996,
        "slack": 1,
        "spider": true
      },
      {
        "ax": 367.048,
        "ay": 891.643,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 186.667,
        "y": 599.149
      },
      {
        "x": 531.429,
        "y": 600.965
      },
      {
        "x": 356.19,
        "y": 984.057
      }
    ],
    "mouth": {
      "x": 354.667,
      "y": 1106.247
    },
    "spikes": [
      {
        "x1": 318.857,
        "y1": 528.522,
        "x2": 402.857,
        "y2": 528.522
      }
    ],
    "cushions": [
      {
        "x": 59.81,
        "y": 616.216,
        "angle": 0
      },
      {
        "x": 647.429,
        "y": 592.976,
        "angle": 3.1416
      }
    ]
  },
  {
    "id": 41,
    "code": "2-16",
    "chapter": 2,
    "index": 16,
    "name": "复刻 2-16",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 437.1,
        "y1": 1034.7,
        "x2": 365.1,
        "y2": 954.2,
        "ropes": [
          2,
          3
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 514.1,
        "y1": 810.3,
        "x2": 592.3,
        "y2": 884.8,
        "ropes": [
          0
        ],
        "minTime": 0.1
      },
      {
        "kind": "cut",
        "x1": 366.2,
        "y1": 896.1,
        "x2": 435.4,
        "y2": 813.2,
        "ropes": [
          1
        ],
        "minTime": 1.21
      },
      {
        "kind": "cut",
        "x1": 318.7,
        "y1": 835.3,
        "x2": 395.2,
        "y2": 759,
        "ropes": [
          4
        ],
        "minTime": 1.89
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "holdY": 500
      },
      {
        "kind": "pop",
        "holdY": 250
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 4
      }
    ],
    "candy": {
      "x": 481.905,
      "y": 922.326
    },
    "ropes": [
      {
        "ax": 651.619,
        "ay": 744.216,
        "slack": 0.6
      },
      {
        "ax": 288.762,
        "ay": 761.101,
        "slack": 0.75
      },
      {
        "ax": 289.524,
        "ay": 1094.082,
        "slack": 1
      },
      {
        "ax": 660.762,
        "ay": 1094.082,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 308.571,
        "y": 281.418
      },
      {
        "x": 462.857,
        "y": 677.22
      },
      {
        "x": 180.952,
        "y": 813.39
      }
    ],
    "mouth": {
      "x": 452.19,
      "y": 539.597
    },
    "bubbles": [
      {
        "x": 175.048,
        "y": 924.323
      }
    ],
    "autoRopes": [
      {
        "x": 184.381,
        "y": 624.386,
        "r": 112.381,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 75.619,
        "y": 426.848,
        "angle": 0
      }
    ],
    "ropeStretch": 1.3,
    "cushionPower": 1,
    "bubbleDragX": 8,
    "bubbleStarBonus": 8,
    "ropeDamping": 2,
    "autoTriggerPad": 27
  },
  {
    "id": 42,
    "code": "2-17",
    "chapter": 2,
    "index": 17,
    "name": "复刻 2-17",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 168.5,
        "y1": 452.8,
        "x2": 276.5,
        "y2": 455.3,
        "ropes": [
          0
        ],
        "minTime": 0
      },
      {
        "kind": "pop",
        "holdY": 200
      },
      {
        "kind": "cut",
        "x1": 255.1,
        "y1": 380.9,
        "x2": 342.8,
        "y2": 443.8,
        "ropes": [
          1
        ],
        "minTime": 6.51
      }
    ],
    "candy": {
      "x": 220.952,
      "y": 521.078
    },
    "ropes": [
      {
        "ax": 224.571,
        "ay": 361.487,
        "slack": 1,
        "stiffness": 1
      }
    ],
    "stars": [
      {
        "x": 217.143,
        "y": 259.631
      },
      {
        "x": 588.571,
        "y": 475.688
      },
      {
        "x": 407.619,
        "y": 853.333
      }
    ],
    "mouth": {
      "x": 416.19,
      "y": 1087.365
    },
    "bubbles": [
      {
        "x": 220.381,
        "y": 868.584
      }
    ],
    "autoRopes": [
      {
        "x": 406.667,
        "y": 262.173,
        "r": 158.095,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 232,
        "y": 1070.298,
        "angle": 4.71
      }
    ],
    "ropeStiffness": 0.15,
    "spiderSpeed": 35,
    "autoTriggerPad": 50
  },
  {
    "id": 43,
    "code": "2-18",
    "chapter": 2,
    "index": 18,
    "name": "复刻 2-18",
    "hint": "糖泡会托起糖果，注意时机与方向。别让蜘蛛碰到糖果。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 218.4,
        "y1": 312.8,
        "x2": 286.9,
        "y2": 396.3,
        "ropes": [
          1
        ],
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 109.8,
        "y1": 363.9,
        "x2": 217,
        "y2": 350.5,
        "ropes": [
          0
        ],
        "minTime": 0.7
      },
      {
        "kind": "cut",
        "x1": 298.2,
        "y1": 533.4,
        "x2": 204.6,
        "y2": 587.2,
        "ropes": [
          2
        ],
        "minTime": 2.62
      },
      {
        "kind": "pop",
        "minTime": 3.17
      },
      {
        "kind": "cut",
        "x1": 303.9,
        "y1": 748.3,
        "x2": 198.8,
        "y2": 773,
        "ropes": [
          3
        ],
        "minTime": 3.85
      }
    ],
    "candy": {
      "x": 171.429,
      "y": 421.22
    },
    "ropes": [
      {
        "ax": 152.381,
        "ay": 268.709,
        "slack": 1
      },
      {
        "ax": 364.762,
        "ay": 262.536,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 80,
        "y": 951.376
      },
      {
        "x": 638.095,
        "y": 987.688
      },
      {
        "x": 76.19,
        "y": 1401.645
      }
    ],
    "mouth": {
      "x": 577.143,
      "y": 1608.624
    },
    "spikes": [
      {
        "x1": 364.19,
        "y1": 821.56,
        "x2": 364.19,
        "y2": 901.991
      },
      {
        "x1": 364.19,
        "y1": 1294.706,
        "x2": 364.19,
        "y2": 1374.593
      }
    ],
    "bubbles": [
      {
        "x": 76.19,
        "y": 1407.637
      }
    ],
    "autoRopes": [
      {
        "x": 361.905,
        "y": 752.386,
        "r": 236.19,
        "kind": "spider"
      },
      {
        "x": 361.714,
        "y": 1229.345,
        "r": 236.19,
        "kind": "spider"
      }
    ],
    "worldHeight": 1830.672,
    "ropeStretch": 1.5,
    "ropeStiffness": 0.35,
    "ropeDamping": 0.9,
    "bubbleMomentum": 150,
    "bubbleStarBonus": 28
  },
  {
    "id": 44,
    "code": "2-19",
    "chapter": 2,
    "index": 19,
    "name": "复刻 2-19",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 405.1,
        "y1": 893.8,
        "x2": 513.1,
        "y2": 893.9,
        "ropes": [
          0
        ],
        "minTime": 0.001
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 2.95
      },
      {
        "kind": "pop",
        "minTime": 4.05
      }
    ],
    "candy": {
      "x": 459.048,
      "y": 956.823
    },
    "ropes": [
      {
        "ax": 459.238,
        "ay": 806.854,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 137.143,
        "y": 372.199
      },
      {
        "x": 457.143,
        "y": 375.83
      },
      {
        "x": 125.714,
        "y": 804.312
      }
    ],
    "mouth": {
      "x": 123.429,
      "y": 1054.321
    },
    "spikes": [
      {
        "x1": 292.381,
        "y1": 514.36,
        "x2": 292.381,
        "y2": 839.535
      }
    ],
    "bubbles": [
      {
        "x": 137.333,
        "y": 375.285,
        "fragile": true
      },
      {
        "x": 294.667,
        "y": 375.285,
        "fragile": true
      },
      {
        "x": 456.762,
        "y": 379.461,
        "fragile": true
      },
      {
        "x": 130.476,
        "y": 518.899,
        "fragile": true
      },
      {
        "x": 461.333,
        "y": 518.899,
        "fragile": true
      },
      {
        "x": 130.476,
        "y": 660.516,
        "fragile": true
      },
      {
        "x": 461.333,
        "y": 656.159,
        "fragile": true
      },
      {
        "x": 125.905,
        "y": 801.952,
        "fragile": true
      },
      {
        "x": 456.762,
        "y": 797.776,
        "fragile": true
      },
      {
        "x": 451.429,
        "y": 1079.376
      }
    ],
    "cushions": [
      {
        "x": 626.667,
        "y": 379.098,
        "angle": 3.1416
      }
    ],
    "bubbleDragX": 2.27
  },
  {
    "id": 45,
    "code": "2-20",
    "chapter": 2,
    "index": 20,
    "name": "复刻 2-20",
    "hint": "糖泡会托起糖果，注意时机与方向。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 422.3,
        "y1": 602.8,
        "x2": 413.4,
        "y2": 495.2,
        "ropes": [
          0
        ],
        "minTime": 0.86
      },
      {
        "kind": "pop",
        "holdY": 352
      },
      {
        "kind": "cut",
        "x1": 471.3,
        "y1": 716.1,
        "x2": 368.7,
        "y2": 682.6,
        "ropes": [
          1
        ],
        "minTime": 4.65
      }
    ],
    "candy": {
      "x": 470.476,
      "y": 544.681
    },
    "ropes": [],
    "stars": [
      {
        "x": 217.143,
        "y": 245.106
      },
      {
        "x": 215.238,
        "y": 916.879
      },
      {
        "x": 573.333,
        "y": 900.539
      }
    ],
    "mouth": {
      "x": 577.143,
      "y": 726.241
    },
    "bubbles": [
      {
        "x": 233.524,
        "y": 775.807
      },
      {
        "x": 481.333,
        "y": 1057.77
      }
    ],
    "autoRopes": [
      {
        "x": 345.143,
        "y": 555.03,
        "r": 135.238,
        "kind": "rope"
      },
      {
        "x": 350.286,
        "y": 912.885,
        "r": 100.952,
        "kind": "rope"
      }
    ],
    "bubbleMomentum": 212,
    "bubbleDragX": 5.16,
    "bubbleDrift": 0.02,
    "bubbleStarBonus": 94,
    "ropeStiffness": 1.63,
    "ropeDamping": 1.74,
    "autoTriggerPad": 47
  },
  {
    "id": 46,
    "code": "2-21",
    "chapter": 2,
    "index": 21,
    "name": "复刻 2-21",
    "hint": "糖泡会托起糖果，注意时机与方向。",
    "hintGuide": [
      {
        "kind": "cut",
        "x1": 248.2,
        "y1": 542.6,
        "x2": 282.8,
        "y2": 440.3,
        "ropes": [
          0
        ],
        "minTime": 0.01
      },
      {
        "kind": "cut",
        "x1": 326.1,
        "y1": 650.2,
        "x2": 260.9,
        "y2": 564.1,
        "ropes": [
          2
        ],
        "minTime": 0.07
      },
      {
        "kind": "cut",
        "x1": 430.6,
        "y1": 397.8,
        "x2": 514.7,
        "y2": 465.4,
        "ropes": [
          1
        ],
        "minTime": 0.42
      },
      {
        "kind": "cut",
        "x1": 477.1,
        "y1": 644.5,
        "x2": 373,
        "y2": 673.3,
        "ropes": [
          3
        ],
        "minTime": 4
      }
    ],
    "candy": {
      "x": 390.476,
      "y": 533.787
    },
    "ropes": [
      {
        "ax": 92.952,
        "ay": 433.021,
        "slack": 1
      },
      {
        "ax": 586.095,
        "ay": 290.496,
        "slack": 1
      },
      {
        "ax": 159.619,
        "ay": 708.448,
        "slack": 1
      },
      {
        "ax": 472.762,
        "ay": 831.728,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 260.952,
        "y": 597.333
      },
      {
        "x": 643.81,
        "y": 735.319
      },
      {
        "x": 289.524,
        "y": 1043.972
      }
    ],
    "mouth": {
      "x": 434.476,
      "y": 271.07
    },
    "bubbles": [
      {
        "x": 289.714,
        "y": 1055.591
      }
    ],
    "bubbleStarBonus": 6
  },
  {
    "id": 47,
    "code": "2-22",
    "chapter": 2,
    "index": 22,
    "name": "复刻 2-22",
    "hint": "糖泡会托起糖果，注意时机与方向。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 0.001
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 5,
        "minTime": 1.94
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 6,
        "minTime": 4.08
      },
      {
        "kind": "cut",
        "x1": 377.7,
        "y1": 319.4,
        "x2": 485.5,
        "y2": 325.2,
        "ropes": [
          0
        ],
        "minTime": 4.4
      },
      {
        "kind": "cut",
        "x1": 486.5,
        "y1": 522.7,
        "x2": 378.7,
        "y2": 528.5,
        "ropes": [
          1
        ],
        "minTime": 4.74
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 7,
        "minTime": 8.25
      },
      {
        "kind": "pop",
        "minTime": 9.75
      }
    ],
    "candy": {
      "x": 426.667,
      "y": 413.957
    },
    "ropes": [
      {
        "ax": 438.476,
        "ay": 195.722,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 169.524,
        "y": 533.787
      },
      {
        "x": 643.81,
        "y": 285.05
      },
      {
        "x": 434.286,
        "y": 913.248
      }
    ],
    "mouth": {
      "x": 157.905,
      "y": 747.484
    },
    "spikes": [
      {
        "x1": 283.048,
        "y1": 630.014,
        "x2": 283.238,
        "y2": 793.055
      },
      {
        "x1": 573.714,
        "y1": 630.196,
        "x2": 573.714,
        "y2": 793.055
      }
    ],
    "bubbles": [
      {
        "x": 436.19,
        "y": 1053.413
      }
    ],
    "autoRopes": [
      {
        "x": 440.762,
        "y": 679.762,
        "r": 91.429,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 631.619,
        "y": 433.748,
        "angle": 3.1416
      }
    ],
    "bubbleDragX": 1,
    "ropeStiffness": 1.4,
    "ropeDamping": 1.09
  },
  {
    "id": 48,
    "code": "2-23",
    "chapter": 2,
    "index": 23,
    "name": "复刻 2-23",
    "hint": "别让蜘蛛碰到糖果。点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 0.13
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 0.36
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 1,
        "minTime": 0.82
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 0.85
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 2,
        "minTime": 0.47
      },
      {
        "kind": "cut",
        "x1": 257,
        "y1": 676.1,
        "x2": 343.3,
        "y2": 611.1,
        "ropes": [
          0
        ],
        "minTime": 0.22
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 4,
        "minTime": 1.74
      },
      {
        "kind": "cut",
        "x1": 251.2,
        "y1": 587.5,
        "x2": 351.8,
        "y2": 548.3,
        "ropes": [
          2
        ],
        "minTime": 1.96
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 3,
        "minTime": 2.81
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 2.72
      },
      {
        "kind": "cut",
        "x1": 378,
        "y1": 547.5,
        "x2": 478.3,
        "y2": 587.6,
        "ropes": [
          3
        ],
        "minTime": 1.93
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 4,
        "minTime": 2.45
      },
      {
        "kind": "cushion",
        "c": 2,
        "taps": 5,
        "minTime": 3.37
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 4,
        "minTime": 3.11
      },
      {
        "kind": "cut",
        "x1": 386.5,
        "y1": 610,
        "x2": 472.1,
        "y2": 675.8,
        "ropes": [
          1
        ],
        "minTime": 2.04
      }
    ],
    "candy": {
      "x": 363.81,
      "y": 728.057
    },
    "ropes": [
      {
        "ax": 212.19,
        "ay": 526.888,
        "slack": 1
      },
      {
        "ax": 519.81,
        "ay": 525.254,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 360,
        "y": 344.965
      },
      {
        "x": 354.286,
        "y": 493.844
      },
      {
        "x": 360,
        "y": 945.929
      }
    ],
    "mouth": {
      "x": 140.19,
      "y": 1049.782
    },
    "autoRopes": [
      {
        "x": 215.429,
        "y": 346.78,
        "r": 141.905,
        "kind": "spider"
      },
      {
        "x": 516.952,
        "y": 345.872,
        "r": 141.905,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 364.762,
        "y": 619.121,
        "angle": 4.12
      },
      {
        "x": 369.143,
        "y": 844.618,
        "angle": 4.71
      },
      {
        "x": 373.714,
        "y": 1079.013,
        "angle": 4.71
      }
    ],
    "cushionPower": 1.22,
    "ropeStiffness": 1.25,
    "ropeDamping": 1.62,
    "autoTriggerPad": 8
  },
  {
    "id": 49,
    "code": "2-24",
    "chapter": 2,
    "index": 24,
    "name": "复刻 2-24",
    "hint": "点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cut",
        "x1": 421,
        "y1": 271,
        "x2": 490.8,
        "y2": 353.4,
        "ropes": [
          2
        ],
        "minTime": 0.6
      },
      {
        "kind": "cut",
        "x1": 313.2,
        "y1": 310.2,
        "x2": 421.1,
        "y2": 312.2,
        "ropes": [
          1
        ],
        "minTime": 1.67
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 1.88
      },
      {
        "kind": "cut",
        "x1": 242.1,
        "y1": 350.6,
        "x2": 314,
        "y2": 270,
        "ropes": [
          0
        ],
        "minTime": 2.43
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 2.45
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 2.91
      },
      {
        "kind": "cut",
        "x1": 333.9,
        "y1": 506,
        "x2": 253,
        "y2": 434.4,
        "ropes": [
          3
        ],
        "minTime": 3
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 3,
        "minTime": 3.06
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 3,
        "minTime": 3.23
      },
      {
        "kind": "cut",
        "x1": 478.5,
        "y1": 437,
        "x2": 396.6,
        "y2": 507.4,
        "ropes": [
          4
        ],
        "minTime": 4.58
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 4,
        "minTime": 4.97
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 4,
        "minTime": 5.09
      }
    ],
    "candy": {
      "x": 365.714,
      "y": 388.539
    },
    "ropes": [
      {
        "ax": 156.952,
        "ay": 202.258,
        "slack": 1
      },
      {
        "ax": 369.143,
        "ay": 204.437,
        "slack": 1
      },
      {
        "ax": 580.381,
        "ay": 206.797,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 110.476,
        "y": 577.362
      },
      {
        "x": 615.238,
        "y": 573.73
      },
      {
        "x": 360,
        "y": 858.78
      }
    ],
    "mouth": {
      "x": 360.571,
      "y": 1064.67
    },
    "autoRopes": [
      {
        "x": 193.714,
        "y": 582.99,
        "r": 89.524,
        "kind": "rope"
      },
      {
        "x": 536.762,
        "y": 587.711,
        "r": 89.524,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 64.19,
        "y": 805.22,
        "angle": 0
      },
      {
        "x": 655.81,
        "y": 789.787,
        "angle": 3.1416
      }
    ]
  },
  {
    "id": 50,
    "code": "2-25",
    "chapter": 2,
    "index": 25,
    "name": "复刻 2-25",
    "hint": "点按蓝色气垫，把糖果吹向团仔。",
    "hintGuide": [
      {
        "kind": "cushion",
        "c": 0,
        "taps": 1,
        "minTime": 0
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 1,
        "minTime": 0.12
      },
      {
        "kind": "cushion",
        "c": 0,
        "taps": 2,
        "minTime": 0.34
      },
      {
        "kind": "cushion",
        "c": 1,
        "taps": 2,
        "minTime": 1.27
      }
    ],
    "candy": {
      "x": 375.238,
      "y": 393.986
    },
    "ropes": [
      {
        "ax": 368.952,
        "ay": 675.767,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 264.762,
        "y": 461.163
      },
      {
        "x": 647.619,
        "y": 668.142
      },
      {
        "x": 74.286,
        "y": 664.511
      }
    ],
    "mouth": {
      "x": 367.619,
      "y": 701.549
    },
    "cushions": [
      {
        "x": 211.619,
        "y": 382.548,
        "angle": 0
      },
      {
        "x": 471.048,
        "y": 897.271,
        "angle": 3.1416
      }
    ]
  }
];

/** 复刻关卡每关 1 个场景 */
export const SCENES_PER_LEVEL = 1;

/** 全部关卡/场景数 */
export const TOTAL_LEVELS = LEVELS.length;

/** 关卡总数 */
export const LEVEL_COUNT = LEVELS.length;

/** 每章关卡数（本版为 1-2 章，共 50 关） */
export const LEVELS_PER_CHAPTER = LEVEL_COUNT;

/** 关卡显示名（按顺序 id - 1 取） */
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

/** URL 参数 ?level=1-14 或数字 id → 顺序 id；无法匹配返回 null */
export function findLevelIndex(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  const byCode = LEVELS.find((level) => level.code.toLowerCase() === value.toLowerCase());
  if (byCode) return byCode.id;
  const numeric = Number(value);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= LEVEL_COUNT) return numeric;
  return null;
}
