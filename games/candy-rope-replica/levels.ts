/**
 * 牵绳取糖 · 复刻关卡表（本地测试用，由 replica/build-levels.mjs 自动生成，请勿手改）
 *
 * 输入：D:/Projects/GameSet/games/candy-rope/analysis/replica-ch1-3/replica-levels.json
 * 坐标：原版 640×1280 帧像素 → 逻辑舞台 720×1280（X × 1.125，Y × 1）；
 *       触发圈半径同步 × 1.125，角度不变。
 * 共 75 关，每关 1 个场景（SCENES_PER_LEVEL = 1）。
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

/** 复刻新增：靠近触发圈后生成一根自动绳；spider 会沿绳爬向糖果 */
export interface AutoRopeDef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly kind: 'rope' | 'spider';
}

/** 复刻新增：可点击鼓风的蓝色气垫，angle 为吹气方向（弧度） */
export interface CushionDef {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

/** 复刻新增：滑轨与可拖动绳钩；rope=true 时绳锚跟随绳钩 */
export interface RailDef {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly hook: Vec2;
  readonly rope: boolean;
}

/** 复刻新增：周期性电火花（phase 0..1 为相位比例；>1 时按秒处理） */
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
      "x": 363.375,
      "y": 511
    },
    "ropes": [
      {
        "ax": 360,
        "ay": 262,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 363.375,
        "y": 636
      },
      {
        "x": 345.375,
        "y": 822
      },
      {
        "x": 355.5,
        "y": 896
      }
    ],
    "mouth": {
      "x": 363.375,
      "y": 1056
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
      "x": 198,
      "y": 674
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 298,
        "slack": 1
      },
      {
        "ax": 621,
        "ay": 298,
        "slack": 1
      },
      {
        "ax": 119.25,
        "ay": 300,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 499.5,
        "y": 681
      },
      {
        "x": 316.125,
        "y": 690
      },
      {
        "x": 113.625,
        "y": 893
      }
    ],
    "mouth": {
      "x": 596.25,
      "y": 1032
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
      "x": 556.875,
      "y": 504
    },
    "ropes": [
      {
        "ax": 344.25,
        "ay": 350,
        "slack": 1
      },
      {
        "ax": 609.75,
        "ay": 354,
        "slack": 1
      },
      {
        "ax": 347.625,
        "ay": 674,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 491.625,
        "y": 565
      },
      {
        "x": 79.875,
        "y": 704
      },
      {
        "x": 337.5,
        "y": 910
      }
    ],
    "mouth": {
      "x": 590.625,
      "y": 919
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
      "x": 365.625,
      "y": 648
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 274,
        "slack": 1
      },
      {
        "ax": 75.375,
        "ay": 533,
        "slack": 1
      },
      {
        "ax": 653.625,
        "ay": 533,
        "slack": 1
      },
      {
        "ax": 363.375,
        "ay": 792,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 267.75,
        "y": 747
      },
      {
        "x": 66.375,
        "y": 774
      },
      {
        "x": 354.375,
        "y": 1019
      }
    ],
    "mouth": {
      "x": 591.75,
      "y": 918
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
      "x": 225,
      "y": 932
    },
    "ropes": [
      {
        "ax": 218.25,
        "ay": 438,
        "slack": 1
      },
      {
        "ax": 496.125,
        "ay": 664,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 487.125,
        "y": 302
      },
      {
        "x": 487.125,
        "y": 582
      },
      {
        "x": 192.375,
        "y": 816
      }
    ],
    "mouth": {
      "x": 495,
      "y": 1048
    },
    "bubbles": [
      {
        "x": 222.75,
        "y": 943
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
      "x": 358.875,
      "y": 670
    },
    "ropes": [
      {
        "ax": 369,
        "ay": 464,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 361.125,
        "y": 348
      },
      {
        "x": 358.875,
        "y": 667
      },
      {
        "x": 355.5,
        "y": 904
      }
    ],
    "mouth": {
      "x": 362.25,
      "y": 1058
    },
    "bubbles": [
      {
        "x": 362.25,
        "y": 747
      },
      {
        "x": 356.625,
        "y": 668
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
      "x": 382.5,
      "y": 504
    },
    "ropes": [
      {
        "ax": 371.25,
        "ay": 244,
        "slack": 1
      },
      {
        "ax": 600.75,
        "ay": 328,
        "slack": 1
      },
      {
        "ax": 154.125,
        "ay": 330,
        "slack": 1
      },
      {
        "ax": 608.625,
        "ay": 619,
        "slack": 1
      },
      {
        "ax": 153,
        "ay": 625,
        "slack": 1
      },
      {
        "ax": 371.25,
        "ay": 736,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 452.25,
        "y": 571
      },
      {
        "x": 574.875,
        "y": 876
      },
      {
        "x": 144,
        "y": 877
      }
    ],
    "mouth": {
      "x": 585,
      "y": 1058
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
      "x": 474.75,
      "y": 580
    },
    "ropes": [
      {
        "ax": 346.5,
        "ay": 338,
        "slack": 1
      },
      {
        "ax": 348.75,
        "ay": 661,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 540,
        "y": 534
      },
      {
        "x": 266.625,
        "y": 593
      },
      {
        "x": 77.625,
        "y": 658
      }
    ],
    "mouth": {
      "x": 351,
      "y": 1055
    },
    "bubbles": [
      {
        "x": 567,
        "y": 895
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
      "x": 379.125,
      "y": 875
    },
    "ropes": [
      {
        "ax": 373.5,
        "ay": 406,
        "slack": 1
      },
      {
        "ax": 549,
        "ay": 740,
        "slack": 1
      },
      {
        "ax": 187.875,
        "ay": 963,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 216,
        "y": 615
      },
      {
        "x": 217.125,
        "y": 750
      },
      {
        "x": 372.375,
        "y": 1004
      }
    ],
    "mouth": {
      "x": 367.875,
      "y": 329
    },
    "bubbles": [
      {
        "x": 365.625,
        "y": 322
      },
      {
        "x": 371.25,
        "y": 1003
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
      "x": 88.875,
      "y": 464
    },
    "ropes": [
      {
        "ax": 96.75,
        "ay": 246,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 365.625,
        "y": 639
      },
      {
        "x": 67.5,
        "y": 692
      },
      {
        "x": 289.125,
        "y": 700
      }
    ],
    "mouth": {
      "x": 595.125,
      "y": 1055
    },
    "autoRopes": [
      {
        "x": 343.125,
        "y": 704,
        "r": 101.25,
        "kind": "rope"
      },
      {
        "x": 487.125,
        "y": 868,
        "r": 101.25,
        "kind": "rope"
      },
      {
        "x": 200.25,
        "y": 542,
        "r": 101.25,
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
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。",
    "candy": {
      "x": 102.375,
      "y": 538
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 228,
        "slack": 1
      },
      {
        "ax": 223.875,
        "ay": 318,
        "slack": 1
      },
      {
        "ax": 510.75,
        "ay": 320,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 142.875,
        "y": 589
      },
      {
        "x": 59.625,
        "y": 649
      },
      {
        "x": 212.625,
        "y": 915
      }
    ],
    "mouth": {
      "x": 366.75,
      "y": 1055
    },
    "autoRopes": [
      {
        "x": 511.875,
        "y": 710,
        "r": 101.25,
        "kind": "rope"
      },
      {
        "x": 228.375,
        "y": 706,
        "r": 101.25,
        "kind": "rope"
      },
      {
        "x": 655.875,
        "y": 461,
        "r": 101.25,
        "kind": "rope"
      },
      {
        "x": 82.125,
        "y": 459,
        "r": 102.375,
        "kind": "spider"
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
      "x": 127.125,
      "y": 890
    },
    "ropes": [
      {
        "ax": 281.25,
        "ay": 541,
        "slack": 1
      },
      {
        "ax": 111.375,
        "ay": 924,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 507.375,
        "y": 529
      },
      {
        "x": 238.5,
        "y": 653
      },
      {
        "x": 169.875,
        "y": 794
      }
    ],
    "mouth": {
      "x": 279,
      "y": 1060
    },
    "autoRopes": [
      {
        "x": 556.875,
        "y": 347,
        "r": 123.75,
        "kind": "rope"
      },
      {
        "x": 424.125,
        "y": 741,
        "r": 146.25,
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
      "x": 240.75,
      "y": 894
    },
    "ropes": [
      {
        "ax": 166.5,
        "ay": 422,
        "slack": 1
      },
      {
        "ax": 405,
        "ay": 426,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 239.625,
        "y": 889
      },
      {
        "x": 569.25,
        "y": 739
      },
      {
        "x": 392.625,
        "y": 999
      }
    ],
    "mouth": {
      "x": 163.125,
      "y": 327
    },
    "bubbles": [
      {
        "x": 216,
        "y": 991
      },
      {
        "x": 391.5,
        "y": 1007
      },
      {
        "x": 567,
        "y": 995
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
      "x": 150.75,
      "y": 837
    },
    "ropes": [
      {
        "ax": 150.75,
        "ay": 655,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 432,
        "y": 1009
      },
      {
        "x": 139.5,
        "y": 1007
      },
      {
        "x": 141.75,
        "y": 549
      }
    ],
    "mouth": {
      "x": 552.375,
      "y": 363
    },
    "bubbles": [
      {
        "x": 535.5,
        "y": 563
      },
      {
        "x": 146.25,
        "y": 1009
      }
    ],
    "autoRopes": [
      {
        "x": 322.875,
        "y": 481,
        "r": 168.75,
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
      "x": 364.5,
      "y": 1074
    },
    "ropes": [
      {
        "ax": 537.75,
        "ay": 56,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 354.375,
        "y": 421
      },
      {
        "x": 353.25,
        "y": 526
      },
      {
        "x": 364.5,
        "y": 967
      }
    ],
    "mouth": {
      "x": 365.625,
      "y": 315
    },
    "bubbles": [
      {
        "x": 362.25,
        "y": 1073
      }
    ],
    "autoRopes": [
      {
        "x": 190.125,
        "y": 307,
        "r": 157.5,
        "kind": "rope"
      },
      {
        "x": 543.375,
        "y": 561,
        "r": 157.5,
        "kind": "rope"
      },
      {
        "x": 185.625,
        "y": 819,
        "r": 157.5,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 16,
    "code": "1-16",
    "chapter": 1,
    "index": 16,
    "name": "复刻 1-16",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "candy": {
      "x": 241.875,
      "y": 540
    },
    "ropes": [
      {
        "ax": 150.75,
        "ay": 296,
        "slack": 1
      },
      {
        "ax": 367.875,
        "ay": 296,
        "slack": 1
      },
      {
        "ax": 370.125,
        "ay": 486,
        "slack": 1
      },
      {
        "ax": 367.875,
        "ay": 678,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 411.75,
        "y": 557
      },
      {
        "x": 236.25,
        "y": 702
      },
      {
        "x": 138.375,
        "y": 713
      }
    ],
    "mouth": {
      "x": 369,
      "y": 1049
    },
    "spikes": [
      {
        "x1": 261,
        "y1": 620,
        "x2": 460.125,
        "y2": 620
      },
      {
        "x1": 263.25,
        "y1": 820,
        "x2": 464.625,
        "y2": 820
      }
    ]
  },
  {
    "id": 17,
    "code": "1-17",
    "chapter": 1,
    "index": 17,
    "name": "复刻 1-17",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "candy": {
      "x": 354.375,
      "y": 575
    },
    "ropes": [
      {
        "ax": 580.5,
        "ay": 280,
        "slack": 1
      },
      {
        "ax": 78.75,
        "ay": 283,
        "slack": 1
      },
      {
        "ax": 370.125,
        "ay": 282,
        "slack": 1
      },
      {
        "ax": 176.625,
        "ay": 570,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 265.5,
        "y": 550
      },
      {
        "x": 456.75,
        "y": 553
      },
      {
        "x": 283.5,
        "y": 962
      }
    ],
    "mouth": {
      "x": 545.625,
      "y": 902
    },
    "spikes": [
      {
        "x1": 577.125,
        "y1": 445,
        "x2": 577.125,
        "y2": 623
      },
      {
        "x1": 177.75,
        "y1": 680,
        "x2": 177.75,
        "y2": 935
      }
    ]
  },
  {
    "id": 18,
    "code": "1-18",
    "chapter": 1,
    "index": 18,
    "name": "复刻 1-18",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "candy": {
      "x": 382.5,
      "y": 455
    },
    "ropes": [
      {
        "ax": 587.25,
        "ay": 250,
        "slack": 1
      },
      {
        "ax": 151.875,
        "ay": 252,
        "slack": 1
      },
      {
        "ax": 583.875,
        "ay": 458,
        "slack": 1
      },
      {
        "ax": 153,
        "ay": 618,
        "slack": 1
      },
      {
        "ax": 586.125,
        "ay": 620,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 499.5,
        "y": 513
      },
      {
        "x": 469.125,
        "y": 671
      },
      {
        "x": 570.375,
        "y": 819
      }
    ],
    "mouth": {
      "x": 612,
      "y": 1051
    },
    "spikes": [
      {
        "x1": 361.125,
        "y1": 594,
        "x2": 361.125,
        "y2": 694
      },
      {
        "x1": 547.875,
        "y1": 930,
        "x2": 661.5,
        "y2": 930
      }
    ]
  },
  {
    "id": 19,
    "code": "1-19",
    "chapter": 1,
    "index": 19,
    "name": "复刻 1-19",
    "hint": "靠近虚线圆圈会出现新的绳锚。",
    "candy": {
      "x": 331.875,
      "y": 487
    },
    "ropes": [
      {
        "ax": 198,
        "ay": 484,
        "slack": 1
      },
      {
        "ax": 513,
        "ay": 793,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 286.875,
        "y": 338
      },
      {
        "x": 194.625,
        "y": 645
      },
      {
        "x": 504,
        "y": 935
      }
    ],
    "mouth": {
      "x": 195.75,
      "y": 760
    },
    "spikes": [
      {
        "x1": 189,
        "y1": 243,
        "x2": 189,
        "y2": 422
      },
      {
        "x1": 517.5,
        "y1": 400,
        "x2": 517.5,
        "y2": 729
      }
    ],
    "autoRopes": [
      {
        "x": 198,
        "y": 483,
        "r": 135,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 20,
    "code": "1-20",
    "chapter": 1,
    "index": 20,
    "name": "复刻 1-20",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "candy": {
      "x": 702,
      "y": 850
    },
    "ropes": [
      {
        "ax": 193.5,
        "ay": 254,
        "slack": 1
      },
      {
        "ax": 554.625,
        "ay": 254,
        "slack": 1
      },
      {
        "ax": 200.25,
        "ay": 659,
        "slack": 1
      },
      {
        "ax": 533.25,
        "ay": 664,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 352.125,
        "y": 854
      },
      {
        "x": 603,
        "y": 931
      },
      {
        "x": 487.125,
        "y": 946
      }
    ],
    "mouth": {
      "x": 366.75,
      "y": 1038
    }
  },
  {
    "id": 21,
    "code": "1-21",
    "chapter": 1,
    "index": 21,
    "name": "复刻 1-21",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 366.75,
      "y": 621
    },
    "ropes": [
      {
        "ax": 651.375,
        "ay": 676,
        "slack": 1
      },
      {
        "ax": 81,
        "ay": 681,
        "slack": 1
      },
      {
        "ax": 81,
        "ay": 872,
        "slack": 1
      },
      {
        "ax": 652.5,
        "ay": 874,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 357.75,
        "y": 368
      },
      {
        "x": 373.5,
        "y": 625
      },
      {
        "x": 159.75,
        "y": 1042
      }
    ],
    "mouth": {
      "x": 360,
      "y": 275
    },
    "bubbles": [
      {
        "x": 358.875,
        "y": 863
      },
      {
        "x": 363.375,
        "y": 616
      }
    ]
  },
  {
    "id": 22,
    "code": "1-22",
    "chapter": 1,
    "index": 22,
    "name": "复刻 1-22",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 545.625,
      "y": 632
    },
    "ropes": [
      {
        "ax": 659.25,
        "ay": 368,
        "slack": 1
      },
      {
        "ax": 81,
        "ay": 372,
        "slack": 1
      },
      {
        "ax": 367.875,
        "ay": 649,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 110.25,
        "y": 684
      },
      {
        "x": 639,
        "y": 778
      },
      {
        "x": 369,
        "y": 914
      }
    ],
    "mouth": {
      "x": 366.75,
      "y": 1026
    },
    "spikes": [
      {
        "x1": 153,
        "y1": 971,
        "x2": 267.75,
        "y2": 971
      },
      {
        "x1": 456.75,
        "y1": 971,
        "x2": 570.375,
        "y2": 971
      }
    ],
    "bubbles": [
      {
        "x": 112.5,
        "y": 681
      },
      {
        "x": 614.25,
        "y": 685
      }
    ]
  },
  {
    "id": 23,
    "code": "1-23",
    "chapter": 1,
    "index": 23,
    "name": "复刻 1-23",
    "hint": "糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 358.875,
      "y": 529
    },
    "ropes": [
      {
        "ax": 636.75,
        "ay": 360,
        "slack": 1
      },
      {
        "ax": 70.875,
        "ay": 376,
        "slack": 1
      },
      {
        "ax": 64.125,
        "ay": 538,
        "slack": 1
      },
      {
        "ax": 667.125,
        "ay": 538,
        "slack": 1
      },
      {
        "ax": 66.375,
        "ay": 694,
        "slack": 1
      },
      {
        "ax": 660.375,
        "ay": 696,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 229.5,
        "y": 645
      },
      {
        "x": 139.5,
        "y": 867
      },
      {
        "x": 360,
        "y": 1000
      }
    ],
    "mouth": {
      "x": 372.375,
      "y": 286
    },
    "spikes": [
      {
        "x1": 208.125,
        "y1": 386,
        "x2": 208.125,
        "y2": 715
      },
      {
        "x1": 515.25,
        "y1": 384,
        "x2": 515.25,
        "y2": 713
      }
    ],
    "bubbles": [
      {
        "x": 364.5,
        "y": 1001
      }
    ]
  },
  {
    "id": 24,
    "code": "1-24",
    "chapter": 1,
    "index": 24,
    "name": "复刻 1-24",
    "hint": "切断绳子，让糖果收齐糖星落进团仔嘴里。",
    "candy": {
      "x": 510.75,
      "y": 821
    },
    "ropes": [
      {
        "ax": 626.625,
        "ay": 516,
        "slack": 1
      },
      {
        "ax": 226.125,
        "ay": 636,
        "slack": 1
      },
      {
        "ax": 583.875,
        "ay": 1010,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 266.625,
        "y": 340
      },
      {
        "x": 385.875,
        "y": 519
      },
      {
        "x": 455.625,
        "y": 697
      }
    ],
    "mouth": {
      "x": 148.5,
      "y": 366
    }
  },
  {
    "id": 25,
    "code": "1-25",
    "chapter": 1,
    "index": 25,
    "name": "复刻 1-25",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 367.875,
      "y": 389
    },
    "ropes": [
      {
        "ax": 155.25,
        "ay": 250,
        "slack": 1
      },
      {
        "ax": 580.5,
        "ay": 250,
        "slack": 1
      },
      {
        "ax": 556.875,
        "ay": 557,
        "slack": 1
      },
      {
        "ax": 169.875,
        "ay": 563,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 367.875,
        "y": 386
      },
      {
        "x": 365.625,
        "y": 540
      },
      {
        "x": 362.25,
        "y": 760
      }
    ],
    "mouth": {
      "x": 361.125,
      "y": 1061
    },
    "spikes": [
      {
        "x1": 14.625,
        "y1": 875,
        "x2": 128.25,
        "y2": 875
      },
      {
        "x1": 592.875,
        "y1": 872,
        "x2": 706.5,
        "y2": 872
      }
    ],
    "bubbles": [
      {
        "x": 362.25,
        "y": 553
      }
    ],
    "autoRopes": [
      {
        "x": 490.5,
        "y": 753,
        "r": 112.5,
        "kind": "rope"
      },
      {
        "x": 245.25,
        "y": 751,
        "r": 112.5,
        "kind": "rope"
      },
      {
        "x": 275.625,
        "y": 495,
        "r": 111.375,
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
    "hint": "点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 367.875,
      "y": 642
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 356,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 39.375,
        "y": 352
      },
      {
        "x": 667.125,
        "y": 359
      },
      {
        "x": 360,
        "y": 524
      }
    ],
    "mouth": {
      "x": 567,
      "y": 1026
    },
    "cushions": [
      {
        "x": 627.75,
        "y": 644,
        "angle": 3.139
      },
      {
        "x": 94.5,
        "y": 660,
        "angle": 6.278
      },
      {
        "x": 369,
        "y": 832,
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
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 363.375,
      "y": 840
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 654,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 214.875,
        "y": 467
      },
      {
        "x": 496.125,
        "y": 630
      },
      {
        "x": 361.125,
        "y": 928
      }
    ],
    "mouth": {
      "x": 221.625,
      "y": 381
    },
    "bubbles": [
      {
        "x": 364.5,
        "y": 1013
      }
    ],
    "cushions": [
      {
        "x": 654.75,
        "y": 580,
        "angle": 3.14
      },
      {
        "x": 69.75,
        "y": 740,
        "angle": 6.275
      }
    ]
  },
  {
    "id": 28,
    "code": "2-3",
    "chapter": 2,
    "index": 3,
    "name": "复刻 2-3",
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 486,
      "y": 569
    },
    "ropes": [
      {
        "ax": 501.75,
        "ay": 324,
        "slack": 1
      },
      {
        "ax": 228.375,
        "ay": 579,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 217.125,
        "y": 314
      },
      {
        "x": 217.125,
        "y": 657
      },
      {
        "x": 213.75,
        "y": 850
      }
    ],
    "mouth": {
      "x": 429.75,
      "y": 840
    },
    "spikes": [
      {
        "x1": 310.5,
        "y1": 674,
        "x2": 681.75,
        "y2": 674
      },
      {
        "x1": 28.125,
        "y1": 676,
        "x2": 140.625,
        "y2": 676
      }
    ],
    "bubbles": [
      {
        "x": 218.25,
        "y": 449
      }
    ],
    "cushions": [
      {
        "x": 643.5,
        "y": 574,
        "angle": 3.139
      },
      {
        "x": 83.25,
        "y": 852,
        "angle": 6.276
      }
    ]
  },
  {
    "id": 29,
    "code": "2-4",
    "chapter": 2,
    "index": 4,
    "name": "复刻 2-4",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 261,
      "y": 532
    },
    "ropes": [
      {
        "ax": 159.75,
        "ay": 284,
        "slack": 1
      },
      {
        "ax": 371.25,
        "ay": 284,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 650.25,
        "y": 721
      },
      {
        "x": 69.75,
        "y": 723
      },
      {
        "x": 525.375,
        "y": 948
      }
    ],
    "mouth": {
      "x": 540,
      "y": 425
    },
    "bubbles": [
      {
        "x": 528.75,
        "y": 949
      }
    ],
    "autoRopes": [
      {
        "x": 447.75,
        "y": 670,
        "r": 67.5,
        "kind": "rope"
      },
      {
        "x": 300.375,
        "y": 668,
        "r": 67.5,
        "kind": "rope"
      },
      {
        "x": 596.25,
        "y": 665,
        "r": 67.5,
        "kind": "rope"
      },
      {
        "x": 153,
        "y": 671,
        "r": 67.5,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 64.125,
        "y": 832,
        "angle": 6.277
      }
    ]
  },
  {
    "id": 30,
    "code": "2-5",
    "chapter": 2,
    "index": 5,
    "name": "复刻 2-5",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 496.125,
      "y": 538
    },
    "ropes": [
      {
        "ax": 367.875,
        "ay": 250,
        "slack": 1
      },
      {
        "ax": 195.75,
        "ay": 252,
        "slack": 1
      },
      {
        "ax": 367.875,
        "ay": 388,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 496.125,
        "y": 532
      },
      {
        "x": 124.875,
        "y": 710
      },
      {
        "x": 420.75,
        "y": 983
      }
    ],
    "mouth": {
      "x": 128.25,
      "y": 1024
    },
    "spikes": [
      {
        "x1": 36,
        "y1": 618,
        "x2": 407.25,
        "y2": 618
      },
      {
        "x1": 313.875,
        "y1": 872,
        "x2": 641.25,
        "y2": 872
      },
      {
        "x1": 684,
        "y1": 914,
        "x2": 684,
        "y2": 1054
      }
    ],
    "autoRopes": [
      {
        "x": 371.25,
        "y": 544,
        "r": 124.875,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 589.5,
        "y": 978,
        "angle": 3.138
      }
    ]
  },
  {
    "id": 31,
    "code": "2-6",
    "chapter": 2,
    "index": 6,
    "name": "复刻 2-6",
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 354.375,
      "y": 391
    },
    "ropes": [
      {
        "ax": 367.875,
        "ay": 226,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 219.375,
        "y": 381
      },
      {
        "x": 484.875,
        "y": 648
      },
      {
        "x": 227.25,
        "y": 907
      }
    ],
    "mouth": {
      "x": 495,
      "y": 1061
    },
    "bubbles": [
      {
        "x": 83.25,
        "y": 377
      },
      {
        "x": 220.5,
        "y": 379
      },
      {
        "x": 495,
        "y": 381
      },
      {
        "x": 630,
        "y": 383
      },
      {
        "x": 83.25,
        "y": 521
      },
      {
        "x": 225,
        "y": 513
      },
      {
        "x": 357.75,
        "y": 517
      },
      {
        "x": 490.5,
        "y": 517
      },
      {
        "x": 630,
        "y": 517
      },
      {
        "x": 225,
        "y": 645
      },
      {
        "x": 357.75,
        "y": 649
      },
      {
        "x": 490.5,
        "y": 649
      },
      {
        "x": 90,
        "y": 785
      },
      {
        "x": 225,
        "y": 777
      },
      {
        "x": 357.75,
        "y": 781
      },
      {
        "x": 490.5,
        "y": 781
      },
      {
        "x": 623.25,
        "y": 781
      },
      {
        "x": 229.5,
        "y": 907
      },
      {
        "x": 362.25,
        "y": 911
      },
      {
        "x": 495,
        "y": 911
      }
    ],
    "cushions": [
      {
        "x": 644.625,
        "y": 649,
        "angle": 3.531
      },
      {
        "x": 79.875,
        "y": 660,
        "angle": 5.889
      },
      {
        "x": 644.625,
        "y": 907,
        "angle": 3.533
      },
      {
        "x": 82.125,
        "y": 918,
        "angle": 5.886
      }
    ]
  },
  {
    "id": 32,
    "code": "2-7",
    "chapter": 2,
    "index": 7,
    "name": "复刻 2-7",
    "hint": "点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 249.75,
      "y": 598
    },
    "ropes": [
      {
        "ax": 363.375,
        "ay": 258,
        "slack": 1
      },
      {
        "ax": 364.5,
        "ay": 358,
        "slack": 1
      },
      {
        "ax": 365.625,
        "ay": 468,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 331.875,
        "y": 629
      },
      {
        "x": 354.375,
        "y": 798
      },
      {
        "x": 361.125,
        "y": 962
      }
    ],
    "mouth": {
      "x": 576,
      "y": 1023
    },
    "cushions": [
      {
        "x": 124.875,
        "y": 636,
        "angle": 6.278
      },
      {
        "x": 594,
        "y": 792,
        "angle": 3.14
      }
    ]
  },
  {
    "id": 33,
    "code": "2-8",
    "chapter": 2,
    "index": 8,
    "name": "复刻 2-8",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 234,
      "y": 592
    },
    "ropes": [
      {
        "ax": 234,
        "ay": 1055,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 536.625,
        "y": 339
      },
      {
        "x": 261,
        "y": 472
      },
      {
        "x": 531,
        "y": 851
      }
    ],
    "mouth": {
      "x": 540,
      "y": 1036
    },
    "spikes": [
      {
        "x1": 276.75,
        "y1": 665,
        "x2": 563.625,
        "y2": 665
      }
    ],
    "bubbles": [
      {
        "x": 231.75,
        "y": 589
      }
    ],
    "autoRopes": [
      {
        "x": 544.5,
        "y": 461,
        "r": 78.75,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 120.375,
        "y": 478,
        "angle": 6.28
      }
    ]
  },
  {
    "id": 34,
    "code": "2-9",
    "chapter": 2,
    "index": 9,
    "name": "复刻 2-9",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。",
    "candy": {
      "x": 262.125,
      "y": 397
    },
    "ropes": [
      {
        "ax": 264.375,
        "ay": 249,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 249.75,
        "y": 594
      },
      {
        "x": 568.125,
        "y": 733
      },
      {
        "x": 360,
        "y": 909
      }
    ],
    "mouth": {
      "x": 369,
      "y": 1054
    },
    "autoRopes": [
      {
        "x": 364.5,
        "y": 617,
        "r": 180,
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
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 369,
      "y": 867
    },
    "ropes": [
      {
        "ax": 109.125,
        "ay": 324,
        "slack": 1
      },
      {
        "ax": 273.375,
        "ay": 663,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 259.875,
        "y": 322
      },
      {
        "x": 562.5,
        "y": 866
      },
      {
        "x": 102.375,
        "y": 826
      }
    ],
    "mouth": {
      "x": 567,
      "y": 1043
    },
    "bubbles": [
      {
        "x": 375.75,
        "y": 862
      }
    ],
    "autoRopes": [
      {
        "x": 382.5,
        "y": 437,
        "r": 146.25,
        "kind": "rope"
      },
      {
        "x": 496.125,
        "y": 653,
        "r": 146.25,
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
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 414,
      "y": 704
    },
    "ropes": [
      {
        "ax": 169.875,
        "ay": 582,
        "slack": 1
      },
      {
        "ax": 166.5,
        "ay": 802,
        "slack": 1
      },
      {
        "ax": 565.875,
        "ay": 802,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 568.125,
        "y": 458
      },
      {
        "x": 146.25,
        "y": 685
      },
      {
        "x": 574.875,
        "y": 694
      }
    ],
    "mouth": {
      "x": 159.75,
      "y": 978
    },
    "bubbles": [
      {
        "x": 553.5,
        "y": 977
      }
    ],
    "autoRopes": [
      {
        "x": 378,
        "y": 447,
        "r": 164.25,
        "kind": "spider"
      },
      {
        "x": 568.125,
        "y": 580,
        "r": 114.75,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 37,
    "code": "2-12",
    "chapter": 2,
    "index": 12,
    "name": "复刻 2-12",
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 222.75,
      "y": 490
    },
    "ropes": [
      {
        "ax": 198,
        "ay": 326,
        "slack": 1
      },
      {
        "ax": 47.25,
        "ay": 473,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 271.125,
        "y": 487
      },
      {
        "x": 460.125,
        "y": 534
      },
      {
        "x": 406.125,
        "y": 540
      }
    ],
    "mouth": {
      "x": 378,
      "y": 1026
    },
    "bubbles": [
      {
        "x": 186.75,
        "y": 673
      }
    ],
    "cushions": [
      {
        "x": 86.625,
        "y": 306,
        "angle": 0.785
      },
      {
        "x": 300.375,
        "y": 306,
        "angle": 0.785
      },
      {
        "x": 518.625,
        "y": 308,
        "angle": 0.785
      }
    ]
  },
  {
    "id": 38,
    "code": "2-13",
    "chapter": 2,
    "index": 13,
    "name": "复刻 2-13",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 610.875,
      "y": 491
    },
    "ropes": [
      {
        "ax": 274.5,
        "ay": 355,
        "slack": 1
      },
      {
        "ax": 507.375,
        "ay": 354,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 563.625,
        "y": 580
      },
      {
        "x": 171,
        "y": 853
      },
      {
        "x": 529.875,
        "y": 859
      }
    ],
    "mouth": {
      "x": 394.875,
      "y": 288
    },
    "bubbles": [
      {
        "x": 362.25,
        "y": 637
      },
      {
        "x": 211.5,
        "y": 713
      },
      {
        "x": 173.25,
        "y": 853
      },
      {
        "x": 222.75,
        "y": 981
      },
      {
        "x": 357.75,
        "y": 1039
      }
    ],
    "autoRopes": [
      {
        "x": 365.625,
        "y": 819,
        "r": 135,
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
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。",
    "candy": {
      "x": 640.125,
      "y": 248
    },
    "ropes": [
      {
        "ax": 658.125,
        "ay": 393,
        "slack": 1
      },
      {
        "ax": 90,
        "ay": 399,
        "slack": 1
      },
      {
        "ax": 376.875,
        "ay": 402,
        "slack": 1
      },
      {
        "ax": 567,
        "ay": 684,
        "slack": 1
      },
      {
        "ax": 372.375,
        "ay": 843,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 379.125,
        "y": 263
      },
      {
        "x": 478.125,
        "y": 612
      },
      {
        "x": 137.25,
        "y": 814
      }
    ],
    "mouth": {
      "x": 363.375,
      "y": 1062
    },
    "autoRopes": [
      {
        "x": 169.875,
        "y": 689,
        "r": 90,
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
    "hint": "点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 374.625,
      "y": 599
    },
    "ropes": [
      {
        "ax": 364.5,
        "ay": 226,
        "slack": 1
      },
      {
        "ax": 369,
        "ay": 876,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 374.625,
        "y": 594
      },
      {
        "x": 186.75,
        "y": 603
      },
      {
        "x": 531,
        "y": 603
      }
    ],
    "mouth": {
      "x": 357.75,
      "y": 1073
    },
    "spikes": [
      {
        "x1": 307.125,
        "y1": 540,
        "x2": 420.75,
        "y2": 540
      }
    ],
    "cushions": [
      {
        "x": 661.5,
        "y": 598,
        "angle": 3.138
      },
      {
        "x": 59.625,
        "y": 620,
        "angle": 6.28
      }
    ]
  },
  {
    "id": 41,
    "code": "2-16",
    "chapter": 2,
    "index": 16,
    "name": "复刻 2-16",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 483.75,
      "y": 908
    },
    "ropes": [
      {
        "ax": 653.625,
        "ay": 738,
        "slack": 1
      },
      {
        "ax": 289.125,
        "ay": 754,
        "slack": 1
      },
      {
        "ax": 290.25,
        "ay": 1064,
        "slack": 1
      },
      {
        "ax": 662.625,
        "ay": 1064,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 311.625,
        "y": 303
      },
      {
        "x": 464.625,
        "y": 677
      },
      {
        "x": 173.25,
        "y": 792
      }
    ],
    "mouth": {
      "x": 454.5,
      "y": 545
    },
    "bubbles": [
      {
        "x": 175.5,
        "y": 903
      }
    ],
    "autoRopes": [
      {
        "x": 183.375,
        "y": 628,
        "r": 117,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 76.5,
        "y": 444,
        "angle": 6.277
      }
    ]
  },
  {
    "id": 42,
    "code": "2-17",
    "chapter": 2,
    "index": 17,
    "name": "复刻 2-17",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 223.875,
      "y": 532
    },
    "ropes": [
      {
        "ax": 223.875,
        "ay": 382,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 217.125,
        "y": 283
      },
      {
        "x": 589.5,
        "y": 487
      },
      {
        "x": 411.75,
        "y": 848
      }
    ],
    "mouth": {
      "x": 418.5,
      "y": 1058
    },
    "bubbles": [
      {
        "x": 220.5,
        "y": 853
      }
    ],
    "autoRopes": [
      {
        "x": 405,
        "y": 287,
        "r": 157.5,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 234,
        "y": 1044,
        "angle": 4.71
      }
    ]
  },
  {
    "id": 43,
    "code": "2-18",
    "chapter": 2,
    "index": 18,
    "name": "复刻 2-18",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。",
    "candy": {
      "x": 248.625,
      "y": 652
    },
    "ropes": [
      {
        "ax": 151.875,
        "ay": 275,
        "slack": 1
      },
      {
        "ax": 367.875,
        "ay": 268,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 147.375,
        "y": 341
      },
      {
        "x": 174.375,
        "y": 432
      },
      {
        "x": 635.625,
        "y": 925
      }
    ],
    "mouth": {
      "x": 579.375,
      "y": 1050
    },
    "spikes": [
      {
        "x1": 361.125,
        "y1": 768,
        "x2": 361.125,
        "y2": 884
      },
      {
        "x1": 361.125,
        "y1": 1212,
        "x2": 361.125,
        "y2": 1280
      }
    ],
    "autoRopes": [
      {
        "x": 360,
        "y": 718,
        "r": 237.375,
        "kind": "spider"
      },
      {
        "x": 360,
        "y": 1160,
        "r": 236.25,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 44,
    "code": "2-19",
    "chapter": 2,
    "index": 19,
    "name": "复刻 2-19",
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 465.75,
      "y": 993
    },
    "ropes": [
      {
        "ax": 461.25,
        "ay": 799,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 136.125,
        "y": 393
      },
      {
        "x": 456.75,
        "y": 401
      },
      {
        "x": 127.125,
        "y": 795
      }
    ],
    "mouth": {
      "x": 124.875,
      "y": 1022
    },
    "bubbles": [
      {
        "x": 137.25,
        "y": 395
      },
      {
        "x": 294.75,
        "y": 395
      },
      {
        "x": 456.75,
        "y": 399
      },
      {
        "x": 130.5,
        "y": 529
      },
      {
        "x": 461.25,
        "y": 529
      },
      {
        "x": 130.5,
        "y": 661
      },
      {
        "x": 461.25,
        "y": 657
      },
      {
        "x": 126,
        "y": 793
      },
      {
        "x": 456.75,
        "y": 789
      },
      {
        "x": 121.5,
        "y": 985
      },
      {
        "x": 461.25,
        "y": 988
      }
    ],
    "cushions": [
      {
        "x": 630,
        "y": 400,
        "angle": 3.136
      }
    ]
  },
  {
    "id": 45,
    "code": "2-20",
    "chapter": 2,
    "index": 20,
    "name": "复刻 2-20",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 120.375,
      "y": 561
    },
    "ropes": [
      {
        "ax": 347.625,
        "ay": 563,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 216,
        "y": 270
      },
      {
        "x": 213.75,
        "y": 889
      },
      {
        "x": 577.125,
        "y": 889
      }
    ],
    "mouth": {
      "x": 578.25,
      "y": 724
    },
    "bubbles": [
      {
        "x": 110.25,
        "y": 558
      },
      {
        "x": 481.5,
        "y": 1029
      }
    ],
    "autoRopes": [
      {
        "x": 351,
        "y": 896,
        "r": 101.25,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 46,
    "code": "2-21",
    "chapter": 2,
    "index": 21,
    "name": "复刻 2-21",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 392.625,
      "y": 546
    },
    "ropes": [
      {
        "ax": 94.5,
        "ay": 448,
        "slack": 1
      },
      {
        "ax": 163.125,
        "ay": 705,
        "slack": 1
      },
      {
        "ax": 473.625,
        "ay": 818,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 362.25,
        "y": 327
      },
      {
        "x": 262.125,
        "y": 601
      },
      {
        "x": 290.25,
        "y": 1020
      }
    ],
    "mouth": {
      "x": 436.5,
      "y": 326
    },
    "bubbles": [
      {
        "x": 290.25,
        "y": 1027
      },
      {
        "x": 436.5,
        "y": 251
      }
    ],
    "autoRopes": [
      {
        "x": 586.125,
        "y": 316,
        "r": 105.75,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 47,
    "code": "2-22",
    "chapter": 2,
    "index": 22,
    "name": "复刻 2-22",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 220.5,
      "y": 248
    },
    "ropes": [
      {
        "ax": 439.875,
        "ay": 228,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 217.125,
        "y": 247
      },
      {
        "x": 644.625,
        "y": 312
      },
      {
        "x": 434.25,
        "y": 896
      }
    ],
    "mouth": {
      "x": 159.75,
      "y": 740
    },
    "bubbles": [
      {
        "x": 436.5,
        "y": 1025
      },
      {
        "x": 155.25,
        "y": 703
      }
    ],
    "autoRopes": [
      {
        "x": 441,
        "y": 679,
        "r": 90,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 643.5,
        "y": 450,
        "angle": 3.14
      }
    ]
  },
  {
    "id": 48,
    "code": "2-23",
    "chapter": 2,
    "index": 23,
    "name": "复刻 2-23",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 358.875,
      "y": 557
    },
    "ropes": [
      {
        "ax": 519.75,
        "ay": 534,
        "slack": 1
      },
      {
        "ax": 212.625,
        "ay": 536,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 361.125,
        "y": 355
      },
      {
        "x": 360,
        "y": 732
      },
      {
        "x": 362.25,
        "y": 924
      }
    ],
    "mouth": {
      "x": 141.75,
      "y": 1023
    },
    "autoRopes": [
      {
        "x": 515.25,
        "y": 359,
        "r": 141.75,
        "kind": "spider"
      },
      {
        "x": 212.625,
        "y": 359,
        "r": 141.75,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 366.75,
        "y": 629,
        "angle": 4.123
      },
      {
        "x": 371.25,
        "y": 833,
        "angle": 4.709
      },
      {
        "x": 375.75,
        "y": 1052,
        "angle": 4.71
      }
    ]
  },
  {
    "id": 49,
    "code": "2-24",
    "chapter": 2,
    "index": 24,
    "name": "复刻 2-24",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 352.125,
      "y": 443
    },
    "ropes": [
      {
        "ax": 158.625,
        "ay": 234,
        "slack": 1
      },
      {
        "ax": 370.125,
        "ay": 237,
        "slack": 1
      },
      {
        "ax": 580.5,
        "ay": 238,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 346.5,
        "y": 435
      },
      {
        "x": 616.5,
        "y": 585
      },
      {
        "x": 110.25,
        "y": 592
      }
    ],
    "mouth": {
      "x": 362.25,
      "y": 1036
    },
    "autoRopes": [
      {
        "x": 536.625,
        "y": 593,
        "r": 90,
        "kind": "rope"
      },
      {
        "x": 193.5,
        "y": 590,
        "r": 90,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 659.25,
        "y": 782,
        "angle": 3.14
      },
      {
        "x": 64.125,
        "y": 796,
        "angle": 6.277
      }
    ]
  },
  {
    "id": 50,
    "code": "2-25",
    "chapter": 2,
    "index": 25,
    "name": "复刻 2-25",
    "hint": "点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 360,
      "y": 408
    },
    "ropes": [
      {
        "ax": 371.25,
        "ay": 675,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 264.375,
        "y": 475
      },
      {
        "x": 648,
        "y": 664
      },
      {
        "x": 72,
        "y": 671
      }
    ],
    "mouth": {
      "x": 369,
      "y": 697
    },
    "cushions": [
      {
        "x": 212.625,
        "y": 398,
        "angle": 1.807
      },
      {
        "x": 474.75,
        "y": 882,
        "angle": 3.14
      }
    ]
  },
  {
    "id": 51,
    "code": "3-1",
    "chapter": 3,
    "index": 1,
    "name": "复刻 3-1",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 149.625,
      "y": 909
    },
    "ropes": [],
    "stars": [
      {
        "x": 607.5,
        "y": 368
      },
      {
        "x": 392.625,
        "y": 520
      },
      {
        "x": 358.875,
        "y": 908
      }
    ],
    "mouth": {
      "x": 147.375,
      "y": 399
    },
    "rails": [
      {
        "x1": 136.125,
        "y1": 639,
        "x2": 623.25,
        "y2": 639,
        "hook": {
          "x": 144,
          "y": 639
        },
        "rope": true
      }
    ]
  },
  {
    "id": 52,
    "code": "3-2",
    "chapter": 3,
    "index": 2,
    "name": "复刻 3-2",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 491.625,
      "y": 435
    },
    "ropes": [
      {
        "ax": 509.625,
        "ay": 272,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 490.5,
        "y": 501
      },
      {
        "x": 487.125,
        "y": 797
      },
      {
        "x": 385.875,
        "y": 1037
      }
    ],
    "mouth": {
      "x": 189,
      "y": 972
    },
    "rails": [
      {
        "x1": 335.25,
        "y1": 264,
        "x2": 335.25,
        "y2": 517,
        "hook": {
          "x": 335.25,
          "y": 350
        },
        "rope": true
      }
    ]
  },
  {
    "id": 53,
    "code": "3-3",
    "chapter": 3,
    "index": 3,
    "name": "复刻 3-3",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 561.375,
      "y": 818
    },
    "ropes": [
      {
        "ax": 659.25,
        "ay": 548,
        "slack": 1
      },
      {
        "ax": 455.625,
        "ay": 550,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 430.875,
        "y": 406
      },
      {
        "x": 348.75,
        "y": 559
      },
      {
        "x": 174.375,
        "y": 676
      }
    ],
    "mouth": {
      "x": 546.75,
      "y": 344
    },
    "autoRopes": [
      {
        "x": 213.75,
        "y": 477,
        "r": 135,
        "kind": "spider"
      },
      {
        "x": 211.5,
        "y": 870,
        "r": 135,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 74.25,
        "y": 305,
        "angle": 6.28
      }
    ],
    "rails": [
      {
        "x1": 172.125,
        "y1": 480,
        "x2": 353.25,
        "y2": 480,
        "hook": {
          "x": 221.625,
          "y": 480
        },
        "rope": true
      },
      {
        "x1": 167.625,
        "y1": 872,
        "x2": 351,
        "y2": 872,
        "hook": {
          "x": 218.25,
          "y": 872
        },
        "rope": true
      }
    ]
  },
  {
    "id": 54,
    "code": "3-4",
    "chapter": 3,
    "index": 4,
    "name": "复刻 3-4",
    "hint": "靠近虚线圆圈会出现新的绳锚。拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 122.625,
      "y": 1005
    },
    "ropes": [],
    "stars": [
      {
        "x": 567,
        "y": 447
      },
      {
        "x": 433.125,
        "y": 491
      },
      {
        "x": 390.375,
        "y": 999
      }
    ],
    "mouth": {
      "x": 144,
      "y": 303
    },
    "spikes": [
      {
        "x1": 222.75,
        "y1": 666,
        "x2": 532.125,
        "y2": 566
      },
      {
        "x1": 307.125,
        "y1": 460,
        "x2": 661.5,
        "y2": 347
      }
    ],
    "autoRopes": [
      {
        "x": 381.375,
        "y": 687,
        "r": 86.625,
        "kind": "rope"
      }
    ],
    "rails": [
      {
        "x1": 99,
        "y1": 741,
        "x2": 630,
        "y2": 741,
        "hook": {
          "x": 99,
          "y": 741
        },
        "rope": true
      }
    ]
  },
  {
    "id": 55,
    "code": "3-5",
    "chapter": 3,
    "index": 5,
    "name": "复刻 3-5",
    "hint": "靠近虚线圆圈会出现新的绳锚。拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 307.125,
      "y": 402
    },
    "ropes": [],
    "stars": [
      {
        "x": 303.75,
        "y": 399
      },
      {
        "x": 86.625,
        "y": 505
      },
      {
        "x": 525.375,
        "y": 859
      }
    ],
    "mouth": {
      "x": 354.375,
      "y": 1067
    },
    "spikes": [
      {
        "x1": 671.625,
        "y1": 739,
        "x2": 671.625,
        "y2": 1069
      },
      {
        "x1": 160.875,
        "y1": 320,
        "x2": 160.875,
        "y2": 463
      }
    ],
    "autoRopes": [
      {
        "x": 445.5,
        "y": 790,
        "r": 135,
        "kind": "rope"
      }
    ],
    "rails": [
      {
        "x1": 232.875,
        "y1": 298,
        "x2": 491.625,
        "y2": 298,
        "hook": {
          "x": 444.375,
          "y": 297
        },
        "rope": true
      },
      {
        "x1": 194.625,
        "y1": 485,
        "x2": 465.75,
        "y2": 485,
        "hook": {
          "x": 243,
          "y": 484
        },
        "rope": true
      },
      {
        "x1": 236.25,
        "y1": 791,
        "x2": 493.875,
        "y2": 791,
        "hook": {
          "x": 445.5,
          "y": 792
        },
        "rope": true
      }
    ]
  },
  {
    "id": 56,
    "code": "3-6",
    "chapter": 3,
    "index": 6,
    "name": "复刻 3-6",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 487.125,
      "y": 437
    },
    "ropes": [],
    "stars": [
      {
        "x": 427.5,
        "y": 281
      },
      {
        "x": 591.75,
        "y": 365
      },
      {
        "x": 587.25,
        "y": 408
      }
    ],
    "mouth": {
      "x": 642.375,
      "y": 1019
    },
    "spikes": [
      {
        "x1": 266.625,
        "y1": 1031,
        "x2": 466.875,
        "y2": 1031
      },
      {
        "x1": 264.375,
        "y1": 767,
        "x2": 464.625,
        "y2": 767
      },
      {
        "x1": 259.875,
        "y1": 505,
        "x2": 460.125,
        "y2": 505
      }
    ],
    "rails": [
      {
        "x1": 74.25,
        "y1": 301,
        "x2": 672.75,
        "y2": 301,
        "hook": {
          "x": 446.625,
          "y": 316
        },
        "rope": true
      },
      {
        "x1": 75.375,
        "y1": 553,
        "x2": 696.375,
        "y2": 553,
        "hook": {
          "x": 646.875,
          "y": 554
        },
        "rope": true
      },
      {
        "x1": 41.625,
        "y1": 815,
        "x2": 677.25,
        "y2": 815,
        "hook": {
          "x": 95.625,
          "y": 815
        },
        "rope": true
      }
    ]
  },
  {
    "id": 57,
    "code": "3-7",
    "chapter": 3,
    "index": 7,
    "name": "复刻 3-7",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 364.5,
      "y": 950
    },
    "ropes": [
      {
        "ax": 366.75,
        "ay": 786,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 307.125,
        "y": 429
      },
      {
        "x": 308.25,
        "y": 485
      },
      {
        "x": 366.75,
        "y": 894
      }
    ],
    "mouth": {
      "x": 578.25,
      "y": 1109
    },
    "spikes": [
      {
        "x1": 210.375,
        "y1": 435,
        "x2": 210.375,
        "y2": 536
      },
      {
        "x1": 401.625,
        "y1": 435,
        "x2": 401.625,
        "y2": 536
      }
    ],
    "bubbles": [
      {
        "x": 362.25,
        "y": 1097
      }
    ],
    "autoRopes": [
      {
        "x": 221.625,
        "y": 798,
        "r": 135,
        "kind": "spider"
      },
      {
        "x": 443.25,
        "y": 321,
        "r": 135,
        "kind": "spider"
      }
    ]
  },
  {
    "id": 58,
    "code": "3-8",
    "chapter": 3,
    "index": 8,
    "name": "复刻 3-8",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 308.25,
      "y": 467
    },
    "ropes": [],
    "stars": [
      {
        "x": 374.625,
        "y": 459
      },
      {
        "x": 571.5,
        "y": 471
      },
      {
        "x": 144,
        "y": 474
      }
    ],
    "mouth": {
      "x": 366.75,
      "y": 1084
    },
    "spikes": [
      {
        "x1": 304.875,
        "y1": 737,
        "x2": 304.875,
        "y2": 915
      },
      {
        "x1": 228.375,
        "y1": 927,
        "x2": 228.375,
        "y2": 1105
      },
      {
        "x1": 505.125,
        "y1": 929,
        "x2": 505.125,
        "y2": 1107
      },
      {
        "x1": 424.125,
        "y1": 741,
        "x2": 424.125,
        "y2": 919
      }
    ],
    "rails": [
      {
        "x1": 288,
        "y1": 260,
        "x2": 480.375,
        "y2": 260,
        "hook": {
          "x": 433.125,
          "y": 260
        },
        "rope": true
      }
    ]
  },
  {
    "id": 59,
    "code": "3-9",
    "chapter": 3,
    "index": 9,
    "name": "复刻 3-9",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 362.25,
      "y": 697
    },
    "ropes": [],
    "stars": [
      {
        "x": 361.125,
        "y": 310
      },
      {
        "x": 622.125,
        "y": 580
      },
      {
        "x": 97.875,
        "y": 977
      }
    ],
    "mouth": {
      "x": 585,
      "y": 1026
    },
    "rails": [
      {
        "x1": 63,
        "y1": 495,
        "x2": 677.25,
        "y2": 495,
        "hook": {
          "x": 109.125,
          "y": 496
        },
        "rope": true
      },
      {
        "x1": 41.625,
        "y1": 683,
        "x2": 675,
        "y2": 683,
        "hook": {
          "x": 92.25,
          "y": 684
        },
        "rope": true
      },
      {
        "x1": 41.625,
        "y1": 874,
        "x2": 675,
        "y2": 874,
        "hook": {
          "x": 93.375,
          "y": 874
        },
        "rope": true
      }
    ]
  },
  {
    "id": 60,
    "code": "3-10",
    "chapter": 3,
    "index": 10,
    "name": "复刻 3-10",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 369,
      "y": 769
    },
    "ropes": [
      {
        "ax": 369,
        "ay": 524,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 371.25,
        "y": 434
      },
      {
        "x": 597.375,
        "y": 460
      },
      {
        "x": 556.875,
        "y": 525
      }
    ],
    "mouth": {
      "x": 140.625,
      "y": 518
    },
    "spikes": [
      {
        "x1": 168.75,
        "y1": 255,
        "x2": 538.875,
        "y2": 255
      },
      {
        "x1": 85.5,
        "y1": 595,
        "x2": 241.875,
        "y2": 595
      }
    ],
    "rails": [
      {
        "x1": 73.125,
        "y1": 305,
        "x2": 693,
        "y2": 305,
        "hook": {
          "x": 112.5,
          "y": 304
        },
        "rope": true
      },
      {
        "x1": 367.875,
        "y1": 886,
        "x2": 367.875,
        "y2": 1113,
        "hook": {
          "x": 367.875,
          "y": 886
        },
        "rope": true
      }
    ]
  },
  {
    "id": 61,
    "code": "3-11",
    "chapter": 3,
    "index": 11,
    "name": "复刻 3-11",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 367.875,
      "y": 447
    },
    "ropes": [],
    "stars": [
      {
        "x": 195.75,
        "y": 540
      },
      {
        "x": 367.875,
        "y": 444
      },
      {
        "x": 546.75,
        "y": 958
      }
    ],
    "mouth": {
      "x": 595.125,
      "y": 1051
    },
    "autoRopes": [
      {
        "x": 182.25,
        "y": 213,
        "r": 84.375,
        "kind": "spider"
      },
      {
        "x": 559.125,
        "y": 216,
        "r": 84.375,
        "kind": "spider"
      }
    ],
    "rails": [
      {
        "x1": 118.125,
        "y1": 103,
        "x2": 118.125,
        "y2": 1278,
        "hook": {
          "x": 118.125,
          "y": 138
        },
        "rope": true
      },
      {
        "x1": 625.5,
        "y1": 110,
        "x2": 625.5,
        "y2": 1278,
        "hook": {
          "x": 626.625,
          "y": 146
        },
        "rope": true
      }
    ]
  },
  {
    "id": 62,
    "code": "3-12",
    "chapter": 3,
    "index": 12,
    "name": "复刻 3-12",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 184.5,
      "y": 956
    },
    "ropes": [],
    "stars": [
      {
        "x": 385.875,
        "y": 523
      },
      {
        "x": 576,
        "y": 589
      },
      {
        "x": 186.75,
        "y": 953
      }
    ],
    "mouth": {
      "x": 546.75,
      "y": 1076
    },
    "autoRopes": [
      {
        "x": 578.25,
        "y": 333,
        "r": 135,
        "kind": "rope"
      },
      {
        "x": 578.25,
        "y": 778,
        "r": 135,
        "kind": "rope"
      },
      {
        "x": 187.875,
        "y": 427,
        "r": 135,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 63,
        "y": 631,
        "angle": 6.28
      }
    ],
    "rails": [
      {
        "x1": 578.25,
        "y1": 293,
        "x2": 578.25,
        "y2": 459,
        "hook": {
          "x": 578.25,
          "y": 342
        },
        "rope": true
      },
      {
        "x1": 579.375,
        "y1": 738,
        "x2": 579.375,
        "y2": 903,
        "hook": {
          "x": 579.375,
          "y": 786
        },
        "rope": true
      }
    ]
  },
  {
    "id": 63,
    "code": "3-13",
    "chapter": 3,
    "index": 13,
    "name": "复刻 3-13",
    "hint": "点击蓝色气垫，把糖果吹向目标。拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 272.25,
      "y": 967
    },
    "ropes": [],
    "stars": [
      {
        "x": 464.625,
        "y": 311
      },
      {
        "x": 464.625,
        "y": 504
      },
      {
        "x": 469.125,
        "y": 694
      }
    ],
    "mouth": {
      "x": 288,
      "y": 327
    },
    "spikes": [
      {
        "x1": 563.625,
        "y1": 472,
        "x2": 563.625,
        "y2": 728
      },
      {
        "x1": 372.375,
        "y1": 476,
        "x2": 372.375,
        "y2": 732
      }
    ],
    "bubbles": [
      {
        "x": 150.75,
        "y": 922
      },
      {
        "x": 292.5,
        "y": 742
      },
      {
        "x": 270,
        "y": 966
      },
      {
        "x": 294.75,
        "y": 1037
      }
    ],
    "cushions": [
      {
        "x": 156.375,
        "y": 923,
        "angle": 6.276
      }
    ],
    "rails": [
      {
        "x1": 294.75,
        "y1": 484,
        "x2": 294.75,
        "y2": 952,
        "hook": {
          "x": 294.75,
          "y": 743
        },
        "rope": true
      }
    ]
  },
  {
    "id": 64,
    "code": "3-14",
    "chapter": 3,
    "index": 14,
    "name": "复刻 3-14",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 67.5,
      "y": 406
    },
    "ropes": [
      {
        "ax": 76.5,
        "ay": 262,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 67.5,
        "y": 600
      },
      {
        "x": 354.375,
        "y": 733
      },
      {
        "x": 645.75,
        "y": 758
      }
    ],
    "mouth": {
      "x": 517.5,
      "y": 1049
    },
    "autoRopes": [
      {
        "x": 212.625,
        "y": 599,
        "r": 157.5,
        "kind": "spider"
      },
      {
        "x": 510.75,
        "y": 601,
        "r": 146.25,
        "kind": "spider"
      }
    ],
    "sparks": [
      {
        "x1": 356.625,
        "y1": 897,
        "x2": 657,
        "y2": 896,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 65,
    "code": "3-15",
    "chapter": 3,
    "index": 15,
    "name": "复刻 3-15",
    "hint": "靠近虚线圆圈会出现新的绳锚。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 288,
      "y": 848
    },
    "ropes": [
      {
        "ax": 292.5,
        "ay": 684,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 284.625,
        "y": 503
      },
      {
        "x": 568.125,
        "y": 825
      },
      {
        "x": 286.875,
        "y": 846
      }
    ],
    "mouth": {
      "x": 564.75,
      "y": 1046
    },
    "bubbles": [
      {
        "x": 288,
        "y": 1029
      }
    ],
    "autoRopes": [
      {
        "x": 583.875,
        "y": 515,
        "r": 112.5,
        "kind": "rope"
      }
    ],
    "cushions": [
      {
        "x": 281.25,
        "y": 291,
        "angle": 1.567
      },
      {
        "x": 99,
        "y": 517,
        "angle": 6.276
      }
    ],
    "sparks": [
      {
        "x1": 429.75,
        "y1": 371,
        "x2": 429.75,
        "y2": 638,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 66,
    "code": "3-16",
    "chapter": 3,
    "index": 16,
    "name": "复刻 3-16",
    "hint": "等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 430.875,
      "y": 773
    },
    "ropes": [
      {
        "ax": 367.875,
        "ay": 558,
        "slack": 1
      },
      {
        "ax": 102.375,
        "ay": 971,
        "slack": 1
      },
      {
        "ax": 631.125,
        "ay": 979,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 633.375,
        "y": 527
      },
      {
        "x": 372.375,
        "y": 841
      },
      {
        "x": 354.375,
        "y": 928
      }
    ],
    "mouth": {
      "x": 366.75,
      "y": 1062
    },
    "sparks": [
      {
        "x1": 371.25,
        "y1": 237,
        "x2": 372.375,
        "y2": 504,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 67,
    "code": "3-17",
    "chapter": 3,
    "index": 17,
    "name": "复刻 3-17",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 371.25,
      "y": 279
    },
    "ropes": [
      {
        "ax": 219.375,
        "ay": 334,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 156.375,
        "y": 268
      },
      {
        "x": 372.375,
        "y": 275
      },
      {
        "x": 57.375,
        "y": 848
      }
    ],
    "mouth": {
      "x": 112.5,
      "y": 1021
    },
    "spikes": [
      {
        "x1": 36,
        "y1": 661,
        "x2": 635.625,
        "y2": 661
      }
    ],
    "autoRopes": [
      {
        "x": 500.625,
        "y": 851,
        "r": 90,
        "kind": "spider"
      },
      {
        "x": 212.625,
        "y": 855,
        "r": 90,
        "kind": "spider"
      },
      {
        "x": 502.875,
        "y": 338,
        "r": 84.375,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 337.5,
        "y": 529,
        "angle": 6.28
      },
      {
        "x": 75.375,
        "y": 533,
        "angle": 6.276
      },
      {
        "x": 67.5,
        "y": 1023,
        "angle": 3.134
      },
      {
        "x": 376.875,
        "y": 1029,
        "angle": 3.136
      },
      {
        "x": 658.125,
        "y": 1028,
        "angle": 3.131
      }
    ]
  },
  {
    "id": 68,
    "code": "3-18",
    "chapter": 3,
    "index": 18,
    "name": "复刻 3-18",
    "hint": "点击蓝色气垫，把糖果吹向目标。等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 478.125,
      "y": 504
    },
    "ropes": [
      {
        "ax": 390.375,
        "ay": 635,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 378,
        "y": 894
      },
      {
        "x": 380.25,
        "y": 1041
      },
      {
        "x": 535.5,
        "y": 500
      }
    ],
    "mouth": {
      "x": 394.875,
      "y": 326
    },
    "bubbles": [
      {
        "x": 382.5,
        "y": 899
      }
    ],
    "cushions": [
      {
        "x": 133.875,
        "y": 475,
        "angle": 6.277
      },
      {
        "x": 383.625,
        "y": 711,
        "angle": 1.567
      }
    ],
    "sparks": [
      {
        "x1": 228.375,
        "y1": 636,
        "x2": 531,
        "y2": 636,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 232.875,
        "y1": 987,
        "x2": 535.5,
        "y2": 987,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 69,
    "code": "3-19",
    "chapter": 3,
    "index": 19,
    "name": "复刻 3-19",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。点击蓝色气垫，把糖果吹向目标。",
    "candy": {
      "x": 558,
      "y": 386
    },
    "ropes": [
      {
        "ax": 478.125,
        "ay": 216,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 321.75,
        "y": 251
      },
      {
        "x": 445.5,
        "y": 396
      },
      {
        "x": 315,
        "y": 605
      }
    ],
    "mouth": {
      "x": 405,
      "y": 1052
    },
    "autoRopes": [
      {
        "x": 189,
        "y": 608,
        "r": 112.5,
        "kind": "spider"
      }
    ],
    "cushions": [
      {
        "x": 135,
        "y": 367,
        "angle": 6.279
      },
      {
        "x": 585,
        "y": 785,
        "angle": 3.141
      }
    ],
    "sparks": [
      {
        "x1": 115.875,
        "y1": 485,
        "x2": 416.25,
        "y2": 484,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 113.625,
        "y1": 873,
        "x2": 412.875,
        "y2": 872,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 302.625,
        "y1": 675,
        "x2": 601.875,
        "y2": 675,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 70,
    "code": "3-20",
    "chapter": 3,
    "index": 20,
    "name": "复刻 3-20",
    "hint": "拖动滑轨上的绳钩，调整绳子的悬挂点。等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 373.5,
      "y": 454
    },
    "ropes": [],
    "stars": [
      {
        "x": 358.875,
        "y": 601
      },
      {
        "x": 362.25,
        "y": 746
      },
      {
        "x": 357.75,
        "y": 875
      }
    ],
    "mouth": {
      "x": 369,
      "y": 1068
    },
    "rails": [
      {
        "x1": 517.5,
        "y1": 231,
        "x2": 517.5,
        "y2": 457,
        "hook": {
          "x": 518.625,
          "y": 278
        },
        "rope": true
      },
      {
        "x1": 220.5,
        "y1": 240,
        "x2": 220.5,
        "y2": 463,
        "hook": {
          "x": 220.5,
          "y": 282
        },
        "rope": true
      },
      {
        "x1": 222.75,
        "y1": 714,
        "x2": 222.75,
        "y2": 938,
        "hook": {
          "x": 222.75,
          "y": 758
        },
        "rope": true
      },
      {
        "x1": 518.625,
        "y1": 742,
        "x2": 518.625,
        "y2": 954,
        "hook": {
          "x": 518.625,
          "y": 911
        },
        "rope": true
      }
    ],
    "sparks": [
      {
        "x1": 212.625,
        "y1": 517,
        "x2": 513,
        "y2": 516,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 221.625,
        "y1": 957,
        "x2": 519.75,
        "y2": 960,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 71,
    "code": "3-21",
    "chapter": 3,
    "index": 21,
    "name": "复刻 3-21",
    "hint": "点击蓝色气垫，把糖果吹向目标。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 243,
      "y": 848
    },
    "ropes": [
      {
        "ax": 252,
        "ay": 684,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 689.625,
        "y": 534
      },
      {
        "x": 277.875,
        "y": 887
      },
      {
        "x": 291.375,
        "y": 975
      }
    ],
    "mouth": {
      "x": 614.25,
      "y": 1052
    },
    "bubbles": [
      {
        "x": 108,
        "y": 423
      },
      {
        "x": 249.75,
        "y": 419
      },
      {
        "x": 391.5,
        "y": 415
      },
      {
        "x": 254.25,
        "y": 539
      },
      {
        "x": 391.5,
        "y": 533
      },
      {
        "x": 531,
        "y": 533
      },
      {
        "x": 393.75,
        "y": 655
      },
      {
        "x": 533.25,
        "y": 659
      },
      {
        "x": 105.75,
        "y": 669
      },
      {
        "x": 110.25,
        "y": 793
      },
      {
        "x": 535.5,
        "y": 791
      },
      {
        "x": 247.5,
        "y": 971
      }
    ],
    "cushions": [
      {
        "x": 533.25,
        "y": 417,
        "angle": 6.276
      },
      {
        "x": 100.125,
        "y": 547,
        "angle": 6.277
      },
      {
        "x": 667.125,
        "y": 667,
        "angle": 5.694
      },
      {
        "x": 392.625,
        "y": 779,
        "angle": 6.276
      }
    ]
  },
  {
    "id": 72,
    "code": "3-22",
    "chapter": 3,
    "index": 22,
    "name": "复刻 3-22",
    "hint": "靠近虚线圆圈会出现新的绳锚。拖动滑轨上的绳钩，调整绳子的悬挂点。",
    "candy": {
      "x": 235.125,
      "y": 454
    },
    "ropes": [],
    "stars": [
      {
        "x": 311.625,
        "y": 440
      },
      {
        "x": 578.25,
        "y": 558
      },
      {
        "x": 289.125,
        "y": 760
      }
    ],
    "mouth": {
      "x": 578.25,
      "y": 399
    },
    "bubbles": [
      {
        "x": 569.25,
        "y": 1033
      }
    ],
    "autoRopes": [
      {
        "x": 576,
        "y": 872,
        "r": 90,
        "kind": "rope"
      }
    ],
    "rails": [
      {
        "x1": 69.75,
        "y1": 292,
        "x2": 335.25,
        "y2": 292,
        "hook": {
          "x": 246.375,
          "y": 296
        },
        "rope": true
      },
      {
        "x1": 72,
        "y1": 610,
        "x2": 331.875,
        "y2": 610,
        "hook": {
          "x": 232.875,
          "y": 604
        },
        "rope": true
      },
      {
        "x1": 117,
        "y1": 873,
        "x2": 624.375,
        "y2": 873,
        "hook": {
          "x": 576,
          "y": 874
        },
        "rope": true
      }
    ]
  },
  {
    "id": 73,
    "code": "3-23",
    "chapter": 3,
    "index": 23,
    "name": "复刻 3-23",
    "hint": "别让蜘蛛追上糖果，及时切断它爬的绳子。等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 355.5,
      "y": 927
    },
    "ropes": [
      {
        "ax": 360,
        "ay": 519,
        "slack": 1
      },
      {
        "ax": 354.375,
        "ay": 1088,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 550.125,
        "y": 513
      },
      {
        "x": 195.75,
        "y": 514
      },
      {
        "x": 192.375,
        "y": 741
      }
    ],
    "mouth": {
      "x": 549,
      "y": 311
    },
    "bubbles": [
      {
        "x": 353.25,
        "y": 925
      }
    ],
    "autoRopes": [
      {
        "x": 357.75,
        "y": 516,
        "r": 157.5,
        "kind": "spider"
      },
      {
        "x": 542.25,
        "y": 743,
        "r": 157.5,
        "kind": "spider"
      },
      {
        "x": 194.625,
        "y": 745,
        "r": 157.5,
        "kind": "rope"
      }
    ],
    "sparks": [
      {
        "x1": 28.125,
        "y1": 433,
        "x2": 328.5,
        "y2": 432,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 381.375,
        "y1": 433,
        "x2": 681.75,
        "y2": 432,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 28.125,
        "y1": 641,
        "x2": 328.5,
        "y2": 640,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 383.625,
        "y1": 641,
        "x2": 684,
        "y2": 640,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 31.5,
        "y1": 845,
        "x2": 330.75,
        "y2": 844,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      },
      {
        "x1": 383.625,
        "y1": 845,
        "x2": 684,
        "y2": 844,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
      }
    ]
  },
  {
    "id": 74,
    "code": "3-24",
    "chapter": 3,
    "index": 24,
    "name": "复刻 3-24",
    "hint": "靠近虚线圆圈会出现新的绳锚。糖泡会托起糖果，点破的时机很关键。",
    "candy": {
      "x": 153,
      "y": 415
    },
    "ropes": [
      {
        "ax": 113.625,
        "ay": 255,
        "slack": 1
      },
      {
        "ax": 543.375,
        "ay": 259,
        "slack": 1
      },
      {
        "ax": 330.75,
        "ay": 260,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 99,
        "y": 417
      },
      {
        "x": 567,
        "y": 472
      },
      {
        "x": 264.375,
        "y": 570
      }
    ],
    "mouth": {
      "x": 576,
      "y": 1054
    },
    "spikes": [
      {
        "x1": 308.25,
        "y1": 539,
        "x2": 540,
        "y2": 460
      },
      {
        "x1": 177.75,
        "y1": 762,
        "x2": 409.5,
        "y2": 684
      }
    ],
    "bubbles": [
      {
        "x": 571.5,
        "y": 769
      }
    ],
    "autoRopes": [
      {
        "x": 571.5,
        "y": 770,
        "r": 112.5,
        "kind": "rope"
      },
      {
        "x": 219.375,
        "y": 328,
        "r": 115.875,
        "kind": "rope"
      }
    ]
  },
  {
    "id": 75,
    "code": "3-25",
    "chapter": 3,
    "index": 25,
    "name": "复刻 3-25",
    "hint": "点击蓝色气垫，把糖果吹向目标。等电火花熄灭的间隙再让糖果通过。",
    "candy": {
      "x": 402.75,
      "y": 324
    },
    "ropes": [
      {
        "ax": 409.5,
        "ay": 150,
        "slack": 1
      }
    ],
    "stars": [
      {
        "x": 101.25,
        "y": 214
      },
      {
        "x": 402.75,
        "y": 321
      },
      {
        "x": 401.625,
        "y": 813
      }
    ],
    "mouth": {
      "x": 114.75,
      "y": 700
    },
    "bubbles": [
      {
        "x": 414,
        "y": 589
      }
    ],
    "cushions": [
      {
        "x": 643.5,
        "y": 327,
        "angle": 3.138
      },
      {
        "x": 410.625,
        "y": 473,
        "angle": 1.567
      },
      {
        "x": 408.375,
        "y": 699,
        "angle": 1.566
      },
      {
        "x": 405,
        "y": 921,
        "angle": 1.568
      },
      {
        "x": 632.25,
        "y": 929,
        "angle": 3.581
      },
      {
        "x": 406.125,
        "y": 1157,
        "angle": 1.567
      }
    ],
    "sparks": [
      {
        "x1": 264.375,
        "y1": 867,
        "x2": 564.75,
        "y2": 867,
        "period": 1.6,
        "phase": 0,
        "duty": 0.45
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

/** 每章关卡数（复刻前三章 3 章 × 25 关） */
export const LEVELS_PER_CHAPTER = 25;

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
