/**
 * 牵绳取糖 · 复刻关卡表（测试核对用，按 B 站录屏 BV1nt411M7Lb《割绳子》全章节三星攻略 1-1..1-20 提取）
 *
 * 来源：games/candy-rope/analysis/replica-ch1-3/replica-levels-old20.json（本地分析数据）
 * 坐标：录屏内容区 378×705 → 逻辑舞台 720×1280（X × 1.9048，Y × 1.8156）
 * 共 20 关（第 1 章 纸板盒 1-1..1-20），每关 1 个场景（SCENES_PER_LEVEL = 1）。
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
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
  /** 可选：单绳双向弹簧（预紧/弹射，默认跟随关卡 ropeElastic） */
  readonly elastic?: boolean;
  /** 可选：单绳刚度倍率（默认跟随关卡 ropeStiffness） */
  readonly stiffness?: number;
  /** 可选：单绳阻尼倍率（默认跟随关卡 ropeDamping） */
  readonly damping?: number;
  /** 可选：单绳最大拉伸倍率（默认跟随关卡 ropeStretch） */
  readonly stretch?: number;
}

export interface SpikeDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly move?: MoveDef;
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
  readonly bubbles?: readonly Vec2[];
  readonly portals?: readonly PortalDef[];
  readonly bouncers?: readonly BouncerDef[];
  readonly autoRopes?: readonly AutoRopeDef[];
  readonly cushions?: readonly CushionDef[];
  readonly rails?: readonly RailDef[];
  readonly sparks?: readonly SparkDef[];
  readonly special?: ReplicaSpecial | null;
  /** 纵向滚动关卡的世界高度（舞台像素，默认 STAGE_HEIGHT） */
  readonly worldHeight?: number;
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
        ]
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
        ]
      },
      {
        "kind": "cut",
        "x1": 420.9,
        "y1": 528.2,
        "x2": 496.3,
        "y2": 605.5,
        "ropes": [
          2
        ]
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
        ]
      },
      {
        "kind": "cut",
        "x1": 240.5,
        "y1": 472,
        "x2": 238.5,
        "y2": 580,
        "ropes": [
          1
        ]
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
        ]
      },
      {
        "kind": "pop"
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
        "kind": "pop"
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
        "x1": 501.4,
        "y1": 456.4,
        "x2": 432.4,
        "y2": 373.3,
        "ropes": [
          2
        ],
        "minTime": 0.75
      },
      {
        "kind": "cut",
        "x1": 444.7,
        "y1": 594.5,
        "x2": 493.7,
        "y2": 498.3,
        "ropes": [
          3
        ],
        "minTime": 1.0
      }
    ],
    "candy": {
      "x": 369.5,
      "y": 495.7
    },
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
        "slack": 0.8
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
        "stiffness": 0.15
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
        ]
      },
      {
        "kind": "cut",
        "x1": 259.7,
        "y1": 882.5,
        "x2": 312.2,
        "y2": 976.9,
        "ropes": [
          2
        ]
      },
      {
        "kind": "cut",
        "x1": 470.4,
        "y1": 872.1,
        "x2": 405.1,
        "y2": 786.1,
        "ropes": [
          1
        ]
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
        ]
      },
      {
        "kind": "cut",
        "x1": 152.7,
        "y1": 558.8,
        "x2": 235.7,
        "y2": 489.7,
        "ropes": [
          2
        ]
      },
      {
        "kind": "cut",
        "x1": 212.8,
        "y1": 632.5,
        "x2": 296,
        "y2": 563.7,
        "ropes": [
          3
        ]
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
        "x1": 416.1,
        "y1": 363.2,
        "x2": 308.2,
        "y2": 361.3,
        "ropes": [
          0
        ]
      },
      {
        "kind": "cut",
        "x1": 465,
        "y1": 437.4,
        "x2": 380.4,
        "y2": 370.3,
        "ropes": [
          2
        ],
        "minTime": 0.12
      },
      {
        "kind": "cut",
        "x1": 167.2,
        "y1": 417.9,
        "x2": 130.3,
        "y2": 393.9,
        "ropes": [
          1
        ],
        "minTime": 1.55
      },
      {
        "kind": "cut",
        "x1": 104.8,
        "y1": 458.4,
        "x2": 60.8,
        "y2": 458.7,
        "ropes": [
          3
        ],
        "minTime": 2.02
      },
      {
        "kind": "cut",
        "x1": 218.5,
        "y1": 794.7,
        "x2": 177.5,
        "y2": 778.7,
        "ropes": [
          4
        ],
        "minTime": 3.78
      },
      {
        "kind": "cut",
        "x1": 470.5,
        "y1": 771.3,
        "x2": 429.5,
        "y2": 754.5,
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
    "ropeStretch": 1.3,
    "ropeStiffness": 0.35,
    "ropeDamping": 0.4,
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
        "minTime": 2.0,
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
        "minTime": 2.70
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
        ]
      },
      {
        "kind": "cut",
        "x1": 351.4,
        "y1": 604.3,
        "x2": 309.4,
        "y2": 591,
        "ropes": [
          2
        ]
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
        "minTime": 1.02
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
        "minTime": 1.48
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
        "minTime": 2.25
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
        ]
      },
      {
        "kind": "cut",
        "x1": 686.2,
        "y1": 347.5,
        "x2": 647.9,
        "y2": 369.2,
        "ropes": [
          1
        ]
      },
      {
        "kind": "cut",
        "x1": 656.9,
        "y1": 604.5,
        "x2": 614.8,
        "y2": 617.6,
        "ropes": [
          2
        ]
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
        "slack": 1
      },
      {
        "ax": 588.4,
        "ay": 219.3,
        "slack": 1
      },
      {
        "ax": 583.4,
        "ay": 442.6,
        "slack": 1.42
      },
      {
        "ax": 152.2,
        "ay": 614.9,
        "slack": 1.32
      },
      {
        "ax": 586.1,
        "ay": 617.3,
        "slack": 1.36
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
    ]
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
        "tip": "等糖果荡进泡泡后，再划断右侧的绳子"
      },
      {
        "kind": "pop",
        "tip": "等泡泡升到高处再点破"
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
  }
];

/** 复刻关卡每关 1 个场景 */
export const SCENES_PER_LEVEL = 1;

/** 全部关卡/场景数 */
export const TOTAL_LEVELS = LEVELS.length;

/** 关卡总数 */
export const LEVEL_COUNT = LEVELS.length;

/** 每章关卡数（本版为纸板盒 1-1..1-20） */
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
