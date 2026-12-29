/**
 * 牵绳取糖 · 复刻测试路由：B 站录屏 BV1nt411M7Lb 前 20 关的新机制文字教学引导。
 * 文案按项目净室规则自写中文（角色统一称「团仔」，不照抄原版英文/中文原文）；
 * 图标为原创 Canvas 简笔画（灯泡 / 警示三角 / 指向手势）。坐标=720×1280 逻辑舞台。
 */
export interface ReplicaTutorial {
  /** 每行一条，按行高 1.42× 居中排布 */
  readonly lines: readonly string[];
  /** 720×1280 逻辑舞台坐标，文本块中心 */
  readonly x: number;
  readonly y: number;
  /** 字号，默认 26 */
  readonly size?: number;
  /** 云朵气泡框 */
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
    x: 548,
    y: 185,
    size: 24,
    icon: 'hand',
    iconX: 358.5,
    iconY: 350,
    extra: { lines: ['把糖果送到团仔嘴边'], x: 560, y: 615 },
  },
  '1-2': {
    lines: ['尽可能多地', '收集星星'],
    x: 525,
    y: 795,
    size: 24,
    icon: 'bulb',
    iconX: 390,
    iconY: 795,
  },
  '1-5': {
    lines: ['泡泡会把糖果托起来'],
    x: 545,
    y: 765,
    size: 24,
  },
  '1-6': {
    lines: ['别让糖果', '掉出盒子'],
    x: 330,
    y: 395,
    size: 24,
    icon: 'bulb',
    iconX: 155,
    iconY: 395,
  },
  '1-8': {
    lines: ['卡住时，可以按左下角', '按钮重新开始'],
    x: 280,
    y: 830,
    size: 23,
  },
  '1-10': {
    lines: ['糖果进入虚线圆圈时，', '会自动出现新绳子'],
    x: 545,
    y: 235,
    size: 22,
  },
  '1-12': {
    lines: ['绳子拉得太紧', '会变成红色'],
    x: 280,
    y: 465,
    size: 22,
    icon: 'bulb',
    iconX: 145,
    iconY: 300,
  },
  '1-16': {
    lines: ['别让糖果碰到尖刺'],
    x: 575,
    y: 960,
    size: 24,
    icon: 'warn',
    iconX: 440,
    iconY: 960,
  },
  '1-20': {
    lines: ['一次划过，可以同时', '剪断好几根绳子'],
    x: 380,
    y: 290,
    size: 24,
  },
  '1-24': {
    lines: ['有时候，你需要快一点', '才能拿到糖星'],
    x: 251,
    y: 970,
    size: 23,
    icon: 'bulb',
    iconX: 168,
    iconY: 880,
  },
  '2-1': {
    lines: ['点按蓝色气垫', '可以把物品吹起来'],
    x: 213,
    y: 1040,
    size: 22,
  },
  '2-9': {
    lines: ['在蜘蛛爬到糖果之前', '划断它牵出的蛛丝'],
    x: 390,
    y: 848,
    size: 23,
    icon: 'bulb',
    iconX: 95,
    iconY: 825,
  },
  '2-17': {
    lines: ['有些糖星要眼疾手快', '才能收集得到'],
    x: 390,
    y: 660,
    size: 23,
    icon: 'bulb',
    iconX: 95,
    iconY: 645,
  },
};
