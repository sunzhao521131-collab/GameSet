/**
 * 牵绳取糖2 · 复刻测试路由：本版不复刻原版教程弹窗/引导手指，
 * 仅保留极简原创文字提示（HUD「提示」按钮显示 level.hint）。
 * 坐标若将来扩展为画布内引导，统一使用 1280×900 逻辑舞台。
 */
export interface ReplicaTutorial {
  readonly lines: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly size?: number;
}

export const REPLICA_TUTORIALS: Record<string, ReplicaTutorial> = {};
