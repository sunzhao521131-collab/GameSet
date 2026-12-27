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
    }
  | { readonly kind: 'pop'; readonly x?: number; readonly y?: number };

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
        "slack": 1
      },
      {
        "ax": 619.8,
        "ay": 270.3,
        "slack": 1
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
    "candy": {
      "x": 539,
      "y": 488.4
    },
    "ropes": [
      {
        "ax": 342.3,
        "ay": 326.4,
        "slack": 1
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
        "slack": 1
      },
      {
        "ax": 652.4,
        "ay": 522.5,
        "slack": 1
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
        "slack": 1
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
        "x": 361.9,
        "y": 753.5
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
        "slack": 1
      },
      {
        "ax": 606.9,
        "ay": 616.4,
        "slack": 1
      },
      {
        "ax": 152.2,
        "ay": 621.5,
        "slack": 1
      },
      {
        "ax": 370.9,
        "ay": 741.7,
        "slack": 1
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
    "candy": {
      "x": 188.6,
      "y": 577.4
    },
    "ropes": [
      {
        "ax": 345.5,
        "ay": 313.4,
        "slack": 1
      },
      {
        "ax": 349.5,
        "ay": 662,
        "slack": 1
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
        "slack": 1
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
    "candy": {
      "x": 360,
      "y": 483
    },
    "ropes": [
      {
        "ax": 365.1,
        "ay": 195.4,
        "slack": 1
      },
      {
        "ax": 222.9,
        "ay": 291.8,
        "slack": 1
      },
      {
        "ax": 509.3,
        "ay": 294.5,
        "slack": 1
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
    "candy": {
      "x": 161.9,
      "y": 806.1
    },
    "ropes": [
      {
        "ax": 282.1,
        "ay": 532.9,
        "slack": 1
      },
      {
        "ax": 112.6,
        "ay": 980.4,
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
    "candy": {
      "x": 510.5,
      "y": 924.1
    },
    "ropes": [
      {
        "ax": 164.2,
        "ay": 404.2,
        "slack": 1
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
        "slack": 1
      },
      {
        "ax": 369.9,
        "ay": 472.8,
        "slack": 1
      },
      {
        "ax": 365.9,
        "ay": 680.3,
        "slack": 1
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
        "slack": 1
      },
      {
        "ax": 176.8,
        "ay": 564.5,
        "slack": 1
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
        "slack": 1
      },
      {
        "ax": 152.2,
        "ay": 614.9,
        "slack": 1
      },
      {
        "ax": 586.1,
        "ay": 617.3,
        "slack": 1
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
        "slack": 1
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
