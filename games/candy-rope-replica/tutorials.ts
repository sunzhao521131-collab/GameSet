/** 复刻测试路由：原版新机制首次出现时的自写中文文字引导（净室原创文案） */

export interface ReplicaTutorial {
  /** 每行一条，按行高 1.42× 居中排布 */
  readonly lines: readonly string[];
  /** 720×1280 逻辑舞台坐标，文本块中心 */
  readonly x: number;
  readonly y: number;
  /** 字号，默认 26 */
  readonly size?: number;
  /** 云朵气泡框（仅 1-14） */
  readonly box?: 'cloud';
  /** 原创简笔图标 */
  readonly icon?: 'bulb' | 'warn' | 'hand';
  readonly iconX?: number;
  readonly iconY?: number;
  /** 同一关的第二条引导（仅 1-1） */
  readonly extra?: {
    readonly lines: readonly string[];
    readonly x: number;
    readonly y: number;
  };
}

export const REPLICA_TUTORIALS: Record<string, ReplicaTutorial> = {
  '1-1': {
    lines: ['滑动手指，划过绳子', '就能把绳子剪断'],
    x: 500,
    y: 300,
    icon: 'hand',
    iconX: 150,
    iconY: 470,
    extra: {
      lines: ['把糖果送到团仔嘴边'],
      x: 510,
      y: 900,
    },
  },
  '1-2': {
    lines: ['尽可能多地', '收集星星'],
    x: 455,
    y: 825,
    icon: 'bulb',
    iconX: 340,
    iconY: 825,
  },
  '1-5': {
    lines: ['泡泡会把糖果托起来'],
    x: 470,
    y: 855,
    size: 25,
  },
  '1-6': {
    lines: ['别让糖果', '掉出盒子'],
    x: 440,
    y: 385,
    icon: 'bulb',
    iconX: 340,
    iconY: 385,
  },
  '1-10': {
    lines: ['糖果进入虚线圆圈时，', '会自动出现新绳子'],
    x: 490,
    y: 300,
  },
  '1-14': {
    lines: ['释放团仔的超能力！', '按住屏幕任意位置，', '用感应场牵引糖果收集隐藏星星'],
    x: 350,
    y: 1040,
    box: 'cloud',
    size: 24,
    icon: 'hand',
    iconX: 150,
    iconY: 290,
  },
  '1-16': {
    lines: ['别让糖果碰到尖刺'],
    x: 405,
    y: 855,
    icon: 'warn',
    iconX: 210,
    iconY: 855,
  },
  '1-20': {
    lines: ['一次划过，可以同时', '剪断好几根绳子'],
    x: 410,
    y: 285,
  },
  '1-24': {
    lines: ['有些关卡需要', '眼疾手快'],
    x: 405,
    y: 905,
    icon: 'bulb',
    iconX: 290,
    iconY: 905,
  },
  '2-1': {
    lines: ['点按气垫，', '就能吹动糖果'],
    x: 320,
    y: 975,
  },
  '2-9': {
    lines: ['在蜘蛛抓到糖果前，', '剪断绳子'],
    x: 330,
    y: 1160,
  },
  '2-17': {
    lines: ['眼疾手快，', '才能拿到某些星星'],
    x: 465,
    y: 865,
    icon: 'bulb',
    iconX: 335,
    iconY: 865,
  },
  '3-1': {
    lines: ['用手指拖动', '轨道上的绳钩'],
    x: 460,
    y: 900,
  },
  '3-14': {
    lines: ['注意避开电火花'],
    x: 455,
    y: 865,
    icon: 'warn',
    iconX: 310,
    iconY: 865,
  },
};
