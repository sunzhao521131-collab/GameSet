/**
 * 牵绳取糖 · 原创场景表（10 关 × 3 场景 = 30 个场景；5 章 × 每章 2 关）
 *
 * 坐标均为逻辑舞台 720×1280 的像素（左上原点，y 向下），对应 DESIGN.md 第 5 节。
 * R10 难度重做（场景 1–30，全部 30 个场景已完成）：全部改为需要「选绳 / 切序 / 时机 / 机关」的原创关卡——
 * 第 1 章用 2–3 根绳的摆动、松绳兜网与切序制造第一层判断；第 2 章把糖钉（含移动糖钉）与
 * 移动尖刺门变成必经路径，错误切法会漏星、撞钉失败或落出舞台；第 3 章让移动尖刺门与风区
 * 真正改变落点（风负责送偏、送星、送进嘴）；第 4 章以糖泡与星门为核心解谜；第 5 章以弹跳垫
 * 为核心并结合风 / 糖泡 / 星门 / 移动尖刺。每关至少 2 个操作，3 颗星不在一条直落线上；
 * 确定性解法与容差见本地分析文档 analysis/LEVELS-R10.md 与 .zcode/tmp/r10-solutions.mjs。
 * 魔法手与时间冻结是可选辅助道具，不是通关必需。
 * R11 提示道具：hintGuide 为每个场景的下一步操作指引（由确定性解法派生，世界坐标 720×1280），
 * 仅用于 HUD 提示高亮，不参与物理与判定。
 * 关卡 k 场景 s 对应原场景 id (k-1)*3+s（关卡 1 = 场景 1–3，关卡 10 = 场景 28–30）。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R19 设施防重合 + 难度曲线调优（1–30，全部 30 场景 0 重合、窗口达标或已记录取舍）：
 * 消除弹跳垫/移动尖刺/星门/糖钉/锚点/星位重合；第 1 章教程化（场景 1/2 主窗口 ≥2s/1.1s），
 * 各章按原版前 20 关「教学→单机关→双机关→组合峰值」节奏放宽窗口至章底线，
 * 并用轨迹星位拟合消除「全切@0」「漏切首刀」等三星捷径；场景 4/6 增补松绳兜网，
 * 场景 7/9 糖钉加入上下移动制造时机窗口，场景 20 精简为单道移动尖刺门保证公平。
 * 确定性解法见 .zcode/tmp/r10-solutions.mjs，重叠审计与难度分析见 analysis/LEVELS-R18.md。
 * R12 团仔遮挡修复：场景 29 团仔移至 (270,565) 并把左侧松绳锚点移到 (100,430) 避免挡住糖线与锚点；
 * 场景 4 团仔下移到 (680,560)、场景 6 下移到 (640,550) 以消除解法轨迹中糖线扫过团仔框。
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface MoveDef {
  /** 相对基准位置的最大位移（逻辑 px） */
  readonly dx: number;
  readonly dy: number;
  /** 正弦往返周期（秒，≥0.5） */
  readonly period: number;
  /** 相位（0~1，默认 0） */
  readonly phase?: number;
}

export interface PegDef extends Vec2 {
  readonly move?: MoveDef;
}

export interface PortalDef {
  /** 入口 A 与出口 B 的逻辑坐标（成对互通，双向触发） */
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

export interface RopeDef {
  /** 锚点坐标 */
  readonly ax: number;
  readonly ay: number;
  /** 静止绳长 = 初始锚点-糖果距离 × slack（slack ∈ [1.0, 2.2]） */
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
  /** 区内恒定加速度（px/s²） */
  readonly ax: number;
  readonly ay: number;
}

export interface BouncerDef {
  /** 垫面中心 x */
  readonly x: number;
  /** 垫面顶部表面 y */
  readonly y: number;
  /** 垫面总宽，默认 160 */
  readonly w?: number;
}

/** R11 提示道具：场景下一步操作指引（世界坐标 720×1280） */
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
  readonly id: number;
  readonly name: string;
  /** 关卡开始时的机制提示短句（原创） */
  readonly hint: string;
  /** R11 提示道具：按顺序排列的下一步操作指引（可选） */
  readonly hintGuide?: readonly HintGuideStep[];
  readonly candy: Vec2;
  readonly ropes: readonly RopeDef[];
  readonly stars: readonly Vec2[];
  /** 团仔嘴心 M；身体圆中心为 (M.x, M.y + 56) */
  readonly mouth: Vec2;
  /** 第 2 章起：弹力糖钉（第 4 章起可带正弦移动） */
  readonly pegs?: readonly PegDef[];
  /** 第 3 章起：尖刺带（第 4 章起可带正弦移动） */
  readonly spikes?: readonly SpikeDef[];
  /** 第 3 章起：风区 */
  readonly wind?: WindDef;
  /** 第 4 章起：糖泡中心（糖心进入会被接住上浮，点破后落下） */
  readonly bubbles?: readonly Vec2[];
  /** 第 4 章起：成对星门（A/B 双向传送） */
  readonly portals?: readonly PortalDef[];
  /** 第 5 章起：弹跳垫（亮面果冻弹簧垫，踩中弹起软糖） */
  readonly bouncers?: readonly BouncerDef[];
  /** 策划参考「切绳次数 / 目标通关秒数」（非代码常量） */
  readonly par?: string;
}

export const STAGE_WIDTH = 720;
export const STAGE_HEIGHT = 1280;
export const GROUND_Y = 1200;

export const LEVELS: readonly LevelDef[] = [
  // ---------------- 第 1 章「初尝甜味」1–6：绳索 / 摆动 / 选绳 / 切序（教程化，宽窗口） ----------------
  {
    id: 1,
    name: '第一颗星',
    hint: '别把绳子一次剪光，等一等再放开左边的松绳。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 180, x2: 388, y2: 180, ropes: [0] },
      { kind: 'cut', x1: 172, y1: 180, x2: 228, y2: 180, ropes: [2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 180, slack: 1 },
      { ax: 520, ay: 180, slack: 1.65 },
      { ax: 200, ay: 180, slack: 1.4 },
    ],
    stars: [
      { x: 360, y: 410 },
      { x: 360, y: 461 },
      { x: 318, y: 576 },
    ],
    mouth: { x: 640, y: 650 },
    par: '2 切 / 3 s',
    // R19 教程化：切直绳 A，等待 1.5s 让糖在松绳上轻摆，再切左绳 C；主窗口 ≥2s，两刀顺序与时机宽松，3 星沿自然摆动路径。
  },
  {
    id: 2,
    name: '荡一荡',
    hint: '留哪根绳当轴，决定你荡向哪边；动手前先看清节奏。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 240, x2: 168, y2: 240, ropes: [0] },
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [1] },
    ],
    candy: { x: 320, y: 400 },
    ropes: [
      { ax: 140, ay: 240, slack: 1.4 },
      { ax: 360, ay: 120, slack: 1 },
      { ax: 500, ay: 220, slack: 1 },
    ],
    stars: [
      { x: 380, y: 450 },
      { x: 393, y: 413 },
      { x: 449, y: 478 },
    ],
    mouth: { x: 640, y: 500 },
    par: '2 切 / 3 s',
    // R19：切 A 后等 1.5s 再切 B，只留 C 当轴向右摆收 3 星入嘴；星位避开「两刀同切」的捷径路径。
  },
  {
    id: 3,
    name: '三绳选边',
    hint: '先松一边，等荡起来再松另一边。',
    hintGuide: [
      { kind: 'cut', x1: 512, y1: 200, x2: 568, y2: 200, ropes: [1] },
      { kind: 'cut', x1: 192, y1: 180, x2: 248, y2: 180, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 180, slack: 1.2 },
      { ax: 540, ay: 200, slack: 1 },
      { ax: 560, ay: 320, slack: 2 },
    ],
    stars: [
      { x: 355, y: 450 },
      { x: 310, y: 690 },
      { x: 410, y: 745 },
    ],
    mouth: { x: 520, y: 800 },
    par: '2 切 / 2 s',
    // R19：先切 B 让糖绕 A 向左摆，0.35–1.5s 间切 A 释放，落到 C 的松绳上向右下摆收 3 星入嘴。
  },
  {
    id: 4,
    name: '高吊低接',
    hint: '两根绳一起松才会摆，摆到位置再松最后一根；下方松绳会接住你。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 172, y1: 220, x2: 228, y2: 220, ropes: [1] },
      { kind: 'cut', x1: 492, y1: 220, x2: 548, y2: 220, ropes: [2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 200, ay: 220, slack: 1 },
      { ax: 520, ay: 220, slack: 1 },
      { ax: 560, ay: 340, slack: 1.8 },
    ],
    stars: [
      { x: 360, y: 407 },
      { x: 414, y: 441 },
      { x: 535, y: 477 },
    ],
    mouth: { x: 560, y: 780 },
    par: '3 切 / 2 s',
    // R19：切 A、B 留 C 当摆轴，1.4s 左右切 C 释放，借新加的右下松绳 D 兜住摆进嘴心；松开 C 太早会漏嘴。
  },
  {
    id: 5,
    name: '双锚夹心',
    hint: '等摆到右边再放开，下面的松绳会接住你。',
    hintGuide: [
      { kind: 'cut', x1: 172, y1: 220, x2: 228, y2: 220, ropes: [0] },
      { kind: 'cut', x1: 492, y1: 180, x2: 548, y2: 180, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 200, ay: 220, slack: 1 },
      { ax: 520, ay: 180, slack: 1 },
      { ax: 464, ay: 256, slack: 2.2 },
    ],
    stars: [
      { x: 430, y: 457 },
      { x: 605, y: 625 },
      { x: 510, y: 660 },
    ],
    mouth: { x: 465, y: 700 },
    par: '2 切 / 2 s',
    // R19：先切 A 让糖绕 B 向右摆，0.65–1.5s 间切 B 释放，被 C 的松绳接住摆回左下方收 3 星入嘴。
  },
  {
    id: 6,
    name: '钟摆终章',
    hint: '留下右边的绳当钟摆，摆到合适的位置再松手；下方松绳是兜网。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 240, x2: 168, y2: 240, ropes: [2] },
      { kind: 'cut', x1: 192, y1: 200, x2: 248, y2: 200, ropes: [0] },
      { kind: 'cut', x1: 472, y1: 200, x2: 528, y2: 200, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 200, slack: 1 },
      { ax: 500, ay: 200, slack: 1 },
      { ax: 140, ay: 240, slack: 1 },
      { ax: 540, ay: 280, slack: 2 },
    ],
    stars: [
      { x: 360, y: 406 },
      { x: 409, y: 432 },
      { x: 514, y: 458 },
    ],
    mouth: { x: 620, y: 760 },
    par: '3 切 / 2 s',
    // R19：切 C、A 留 B 当钟摆，1.1s 左右切 B 释放，落到新增的右下松绳 D 上摆进嘴心；D 兜住糖保证宽容窗口。
  },

  // ---------------- 第 2 章「弹弹糖星」7–12：糖钉（含移动）必经路径、移动尖刺门与选绳时机 ----------------
  {
    id: 7,
    name: '糖钉夹道',
    hint: '糖钉会上下弹跳，先剪掉左边的松绳，再趁钉子抬升时放手。',
    hintGuide: [
      { kind: 'cut', x1: 152, y1: 200, x2: 208, y2: 200, ropes: [1] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 180, ay: 200, slack: 1 },
      { ax: 600, ay: 651, slack: 1.2 },
    ],
    stars: [
      { x: 360, y: 407 },
      { x: 360, y: 449 },
      { x: 288, y: 555 },
    ],
    mouth: { x: 235, y: 720 },
    pegs: [
      { x: 380, y: 700, move: { dx: 0, dy: 80, period: 3.2, phase: 0 } },
    ],
    par: '2 切 / 3 s',
    // R19：先切左边松绳 C，等上下移动的糖钉抬升到位（1.6s 左右）再切直绳 A；糖撞钉弹向左，被右边松绳兜住摆进嘴。
  },
  {
    id: 8,
    name: '双钉回旋',
    hint: '等移动的糖钉升到位再松手。',
    hintGuide: [
      { kind: 'cut', x1: 192, y1: 160, x2: 248, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 160, slack: 1 },
      { ax: 360, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 360, y: 407 },
      { x: 360, y: 450 },
      { x: 165, y: 622 },
    ],
    mouth: { x: 90, y: 690 },
    pegs: [
      { x: 380, y: 700, move: { dx: 0, dy: 45, period: 4, phase: 0.7 } },
    ],
    par: '2 切 / 2 s',
    // R19：切 A 留 B，等移动糖钉升到位再切 B 释放；糖撞钉弹向左收 3 星入嘴。
  },
  {
    id: 9,
    name: '钉影秋千',
    hint: '两颗糖钉会接力弹你，右边的松绳要剪掉，等时机对了再放。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 512, y1: 220, x2: 568, y2: 220, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 540, ay: 220, slack: 1.6 },
      { ax: 440, ay: 560, slack: 1.5 },
    ],
    stars: [
      { x: 360, y: 410 },
      { x: 360, y: 461 },
      { x: 402, y: 565 },
    ],
    mouth: { x: 300, y: 870 },
    pegs: [
      { x: 380, y: 700, move: { dx: 30, dy: 50, period: 2, phase: 0.4 } },
      { x: 150, y: 640 },
    ],
    par: '2 切 / 3 s',
    // R19：切直绳 A，1.6s 左右切右边松绳 C；糖经两颗（首颗上下移动）糖钉接力弹向左上，被下方松绳兜住收 3 星入嘴。
  },
  {
    id: 10,
    name: '双钉护航',
    hint: '等横移的糖钉让开缺口再放。',
    hintGuide: [
      { kind: 'cut', x1: 192, y1: 160, x2: 248, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 160, slack: 1 },
      { ax: 360, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 300, y: 620 },
      { x: 205, y: 597 },
      { x: 135, y: 612 },
    ],
    mouth: { x: 90, y: 690 },
    pegs: [
      { x: 360, y: 500, move: { dx: -140, dy: 0, period: 6, phase: 0.4 } },
      { x: 380, y: 700 },
    ],
    par: '2 切 / 2 s',
    // R19：切 A 留 B，等横向移动糖钉让开缺口再切 B 释放；糖穿过缺口撞下方糖钉弹向左收 3 星入嘴。
  },
  {
    id: 11,
    name: '糖钉走廊',
    hint: '尖刺门会左右移动，先剪掉右边的松绳，等门让开再放。',
    hintGuide: [
      { kind: 'cut', x1: 192, y1: 160, x2: 248, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 512, y1: 220, x2: 568, y2: 220, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 160, slack: 1 },
      { ax: 360, ay: 160, slack: 1 },
      { ax: 540, ay: 220, slack: 1.6 },
    ],
    stars: [
      { x: 300, y: 620 },
      { x: 205, y: 597 },
      { x: 135, y: 612 },
    ],
    mouth: { x: 90, y: 690 },
    pegs: [
      { x: 380, y: 700 },
    ],
    spikes: [
      { x1: 330, y1: 500, x2: 390, y2: 500, move: { dx: -160, dy: 0, period: 6, phase: 0.41 } },
    ],
    par: '3 切 / 2 s',
    // R19：切 A、C 后留 B，等移动尖刺门让开再切 B 释放；糖过门撞钉弹向左收 3 星入嘴。
  },
  {
    id: 12,
    name: '长摆收官',
    hint: '门和糖钉都在动，看准两个机关的节奏再放。',
    hintGuide: [
      { kind: 'cut', x1: 192, y1: 160, x2: 248, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 512, y1: 220, x2: 568, y2: 220, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 160, slack: 1 },
      { ax: 360, ay: 160, slack: 1 },
      { ax: 540, ay: 220, slack: 1.6 },
    ],
    stars: [
      { x: 300, y: 620 },
      { x: 205, y: 597 },
      { x: 135, y: 612 },
    ],
    mouth: { x: 90, y: 690 },
    pegs: [
      { x: 380, y: 700, move: { dx: 0, dy: 0, period: 4.2, phase: 0.16 } },
    ],
    spikes: [
      { x1: 330, y1: 500, x2: 390, y2: 500, move: { dx: -160, dy: 0, period: 3.6, phase: 0.41 } },
    ],
    par: '3 切 / 2 s',
    // R19：切 A、C 后留 B，看准移动尖刺门与移动糖钉相位再切 B 释放，弹向左收 3 星入嘴。
  },

  // ---------------- 第 3 章「星夜奇遇」13–18：尖刺（含移动门）/ 风区 + 绳子 / 糖钉 ----------------
  {
    id: 13,
    name: '尖刺初现',
    hint: '等门让开再下落，下面的风会把你送到嘴边。',
    hintGuide: [
      { kind: 'cut', x1: 192, y1: 160, x2: 248, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [1] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 220, ay: 160, slack: 1 },
      { ax: 360, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 361, y: 560 },
      { x: 384, y: 800 },
      { x: 410, y: 980 },
    ],
    mouth: { x: 426, y: 1080 },
    spikes: [
      { x1: 350, y1: 620, x2: 390, y2: 620, move: { dx: -160, dy: 0, period: 6, phase: 0.3694 } },
      { x1: 0, y1: 1130, x2: 230, y2: 1130 },
      { x1: 620, y1: 1130, x2: 720, y2: 1130 },
    ],
    wind: { x1: 0, y1: 520, x2: 720, y2: 1040, ax: 520, ay: 0 },
    par: '2 切 / 2 s',
    // R19：切 A 留 B，等移动尖刺门让开再切 B 释放；糖穿门后落入风区，被右风吹偏收 3 星入嘴。
  },
  {
    id: 14,
    name: '绕开刺台',
    hint: '两根侧绳一起剪断才会下落，风会把你吹过尖刺门。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 374, y: 520 },
      { x: 280, y: 625 },
      { x: 145, y: 760 },
    ],
    mouth: { x: 108, y: 1025 },
    pegs: [
      { x: 450, y: 740 },
    ],
    spikes: [
      { x1: 345, y1: 480, x2: 385, y2: 480, move: { dx: 160, dy: 0, period: 6, phase: 0.3944 } },
      { x1: 470, y1: 1080, x2: 700, y2: 1080 },
    ],
    wind: { x1: 0, y1: 420, x2: 720, y2: 900, ax: 700, ay: 0 },
    par: '2 切 / 2 s',
    // R19：切 A 后 B、C 对称拉住糖；等移动尖刺门让开一划同切 B、C，借右风过门撞糖钉反弹收 3 星入嘴。首绳锚点左移以消除「漏切首刀」捷径。
  },
  {
    id: 15,
    name: '夜风起',
    hint: '两道门都要等时机，借糖钉反弹和夜风回到嘴边。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 375, y: 555 },
      { x: 280, y: 573 },
      { x: 285, y: 789 },
    ],
    mouth: { x: 325, y: 1040 },
    pegs: [
      { x: 420, y: 740 },
    ],
    spikes: [
      { x1: 345, y1: 480, x2: 385, y2: 480, move: { dx: 100, dy: 0, period: 3.6, phase: 0.3944 } },
      { x1: 273, y1: 840, x2: 313, y2: 840, move: { dx: -160, dy: 0, period: 3, phase: 0.9333 } },
      { x1: 470, y1: 1080, x2: 700, y2: 1080 },
    ],
    wind: { x1: 0, y1: 440, x2: 720, y2: 920, ax: 650, ay: 0 },
    par: '2 切 / 2 s',
    // R19：切 A 后一划同切 B、C 释放；糖借风穿两道移动尖刺门、撞糖钉反弹收 3 星入嘴。
  },
  {
    id: 16,
    name: '逆风取星',
    hint: '先看清哪根绳在拖后腿，再趁尖刺门让开时松手。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 660, x2: 588, y2: 660, ropes: [3] },
      { kind: 'cut', x1: 230, y1: 160, x2: 490, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 260, ay: 160, slack: 1 },
      { ax: 460, ay: 160, slack: 1 },
      { ax: 560, ay: 660, slack: 1.1 },
    ],
    stars: [
      { x: 360, y: 480 },
      { x: 308, y: 735 },
      { x: 248, y: 942 },
    ],
    mouth: { x: 190, y: 1115 },
    spikes: [
      { x1: 350, y1: 540, x2: 390, y2: 540, move: { dx: -160, dy: 0, period: 2.5, phase: 0.25 } },
      { x1: 280, y1: 860, x2: 320, y2: 860, move: { dx: -100, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 320, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 460, x2: 720, y2: 1080, ax: -1000, ay: 0 },
    par: '3 切 / 2 s',
    // R19：切 A、D（右下兜网陷阱），趁两道移动尖刺门让开时一划同切 B、C；左风送糖收 3 星入嘴。
  },
  {
    id: 17,
    name: '风钉双关',
    hint: '松绳会碍事，右风会把你送向糖钉与尖刺之间。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 640, x2: 588, y2: 640, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 560, ay: 640, slack: 1.05 },
    ],
    stars: [
      { x: 330, y: 470 },
      { x: 315, y: 790 },
      { x: 240, y: 942 },
    ],
    mouth: { x: 166, y: 1108 },
    pegs: [
      { x: 440, y: 700 },
    ],
    spikes: [
      { x1: 360, y1: 540, x2: 400, y2: 540, move: { dx: -160, dy: 0, period: 2.5, phase: 0.25 } },
      { x1: 260, y1: 860, x2: 300, y2: 860, move: { dx: -160, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 260, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 460, x2: 720, y2: 860, ax: -1000, ay: 0 },
    par: '3 切 / 2 s',
    // R19：切 A、D，趁尖刺门让开时一划同切 B、C；右风送糖撞糖钉反弹穿两道门收 3 星入嘴；星位已避开尖刺扫掠。
  },
  {
    id: 18,
    name: '星夜终甜',
    hint: '三根绳、一颗糖钉、三道门：晚一点松手，夜风会带你绕过去。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 132, y1: 620, x2: 188, y2: 620, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 160, ay: 620, slack: 1 },
    ],
    stars: [
      { x: 360, y: 405 },
      { x: 376, y: 445 },
      { x: 388, y: 599 },
    ],
    mouth: { x: 560, y: 1120 },
    pegs: [
      { x: 270, y: 740 },
    ],
    spikes: [
      { x1: 340, y1: 560, x2: 380, y2: 560, move: { dx: 160, dy: 0, period: 3.9, phase: 0.35 } },
      { x1: 380, y1: 820, x2: 420, y2: 820, move: { dx: -55, dy: 0, period: 3.6, phase: 0.78 } },
      { x1: 450, y1: 980, x2: 490, y2: 980, move: { dx: -160, dy: 0, period: 3.6, phase: 0.24 } },
      { x1: 0, y1: 1120, x2: 240, y2: 1120 },
    ],
    wind: { x1: 0, y1: 450, x2: 720, y2: 900, ax: 1000, ay: 0 },
    par: '3 切 / 2 s',
    // R19：切 A、D，趁尖刺门让开时一划同切 B、C；右风送糖撞钉弹向右下连过三道门收 3 星入嘴；嘴位右移避开 y=980 尖刺扫掠，星位已避开尖刺。
  },

  // ---------------- 第 4 章「糖泡星门」19–24：糖泡、星门与移动尖刺门组合 ----------------
  {
    id: 19,
    name: '糖泡初升',
    hint: '糖泡会托着你往上飘，点破的时机决定能不能落进嘴里。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'pop', x: 360, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
    ],
    stars: [
      { x: 360, y: 470 },
      { x: 360, y: 280 },
      { x: 360, y: 980 },
    ],
    mouth: { x: 360, y: 1100 },
    spikes: [
      { x1: 340, y1: 800, x2: 380, y2: 800, move: { dx: -160, dy: 0, period: 4.6, phase: 0 } },
      { x1: 0, y1: 1120, x2: 260, y2: 1120 },
      { x1: 460, y1: 1120, x2: 720, y2: 1120 },
    ],
    bubbles: [{ x: 360, y: 620 }],
    par: '1 切 + 1 点破 / 6 s',
    // R19：切 A 下落收星1 → 被糖泡接住上浮收星2 → 悬停；等 y=800 移动尖刺门让开，4.2–5.25s 间点破糖泡下落收星3入嘴。
  },
  {
    id: 20,
    name: '糖泡秋千',
    hint: '多出来的松绳会把你带偏；升到最高再点破，等尖刺门让开。',
    hintGuide: [
      { kind: 'cut', x1: 132, y1: 260, x2: 188, y2: 260, ropes: [1] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'pop', x: 360, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 160, ay: 260, slack: 1.5 },
    ],
    stars: [
      { x: 360, y: 387 },
      { x: 376, y: 432 },
      { x: 360, y: 549 },
    ],
    mouth: { x: 360, y: 1110 },
    spikes: [
      { x1: 340, y1: 720, x2: 380, y2: 720, move: { dx: 130, dy: 0, period: 5, phase: 0.35 } },
      { x1: 0, y1: 1120, x2: 250, y2: 1120 },
      { x1: 470, y1: 1120, x2: 720, y2: 1120 },
    ],
    bubbles: [{ x: 360, y: 620 }],
    par: '2 切 + 1 点破 / 7 s',
    // R19：先切 B 再切 A，糖泡上浮收星后等移动尖刺门让开，5.5s 左右点破下落穿门收星3入嘴；两道门精简为一道以保证公平窗口。
  },
  {
    id: 21,
    name: '星门初开',
    hint: '星门会把你送到另一侧，出口下方的尖刺门需要耐心。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 292, y1: 620, x2: 348, y2: 620, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 320, ay: 620, slack: 1.2 },
    ],
    stars: [
      { x: 360, y: 480 },
      { x: 150, y: 850 },
      { x: 150, y: 990 },
    ],
    mouth: { x: 150, y: 1090 },
    spikes: [
      { x1: 140, y1: 900, x2: 180, y2: 900, move: { dx: -160, dy: 0, period: 3.9, phase: 0.33 } },
      { x1: 300, y1: 1120, x2: 720, y2: 1120 },
      { x1: 0, y1: 1120, x2: 60, y2: 1120 },
    ],
    portals: [{ ax: 360, ay: 580, bx: 150, by: 760 }],
    par: '3 切 / 2 s',
    // R19：切 A、D（拦路松绳），一划同切 B、C 释放；糖进星门到左侧，避开出口下方移动尖刺门收 3 星入嘴。
  },
  {
    id: 22,
    name: '双门连星',
    hint: '两对星门接力传送，先想好释放时机，再让糖自己找路。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 120, x2: 168, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 650, x2: 588, y2: 650, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 140, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 560, ay: 650, slack: 1 },
    ],
    stars: [
      { x: 360, y: 480 },
      { x: 145, y: 490 },
      { x: 518, y: 820 },
    ],
    mouth: { x: 520, y: 1090 },
    spikes: [
      { x1: 130, y1: 560, x2: 170, y2: 560, move: { dx: -105, dy: 0, period: 3.2, phase: 0.33 } },
      { x1: 510, y1: 780, x2: 550, y2: 780, move: { dx: -160, dy: 0, period: 3.9, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 420, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    portals: [{ ax: 360, ay: 560, bx: 140, by: 425 }, { ax: 140, ay: 760, bx: 520, by: 420 }],
    par: '3 切 / 2 s',
    // R19：切 A、D（兜网陷阱），一划同切 B、C 释放；糖经两对星门接力避开两道移动尖刺门，收 3 星入嘴；星位已避开尖刺扫掠。
  },
  {
    id: 23,
    name: '泡泡穿门',
    hint: '糖泡带着糖穿门，落下时还会从原门回来；点破要挑尖刺让开的时刻。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 400, x2: 588, y2: 400, ropes: [1] },
      { kind: 'pop', x: 520, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 560, ay: 400, slack: 1.25 },
    ],
    stars: [
      { x: 360, y: 470 },
      { x: 520, y: 230 },
      { x: 360, y: 900 },
    ],
    mouth: { x: 360, y: 1100 },
    spikes: [
      { x1: 340, y1: 820, x2: 380, y2: 820, move: { dx: -160, dy: 0, period: 6, phase: 0.3 } },
      { x1: 340, y1: 980, x2: 380, y2: 980, move: { dx: -110, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 250, y2: 1120 },
      { x1: 470, y1: 1120, x2: 720, y2: 1120 },
    ],
    bubbles: [{ x: 360, y: 620 }],
    portals: [{ ax: 360, ay: 300, bx: 520, by: 340 }],
    par: '2 切 + 1 点破 / 6 s',
    // R19：切 A、0.1s 内切右侧松绳 B；糖泡上浮穿星门收星2并悬停；等两道移动尖刺门让开，点破后回穿星门下落收星3入嘴。嘴位保留 y=1100 避开 y=900 星与 y=980 尖刺扫掠。
  },
  {
    id: 24,
    name: '甜夜终章',
    hint: '先让糖泡把你送进星门，再从高处点破，让糖连续穿过两对门。',
    hintGuide: [
      { kind: 'cut', x1: 392, y1: 140, x2: 448, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 592, y1: 300, x2: 648, y2: 300, ropes: [3] },
      { kind: 'cut', x1: 310, y1: 180, x2: 530, y2: 180, ropes: [1, 2] },
      { kind: 'pop', x: 570, y: 96 },
    ],
    candy: { x: 420, y: 380 },
    ropes: [
      { ax: 420, ay: 140, slack: 1 },
      { ax: 340, ay: 180, slack: 1 },
      { ax: 500, ay: 180, slack: 1 },
      { ax: 620, ay: 300, slack: 1 },
    ],
    stars: [
      { x: 421, y: 385 },
      { x: 420, y: 425 },
      { x: 560, y: 263 },
    ],
    mouth: { x: 160, y: 1100 },
    spikes: [
      { x1: 140, y1: 920, x2: 180, y2: 920, move: { dx: -160, dy: 0, period: 4.6, phase: 0.33 } },
      { x1: 140, y1: 1040, x2: 180, y2: 1040, move: { dx: -100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 60, y2: 1120 },
      { x1: 260, y1: 1120, x2: 720, y2: 1120 },
    ],
    bubbles: [{ x: 420, y: 500 }],
    portals: [{ ax: 420, ay: 300, bx: 560, by: 340 }, { ax: 420, ay: 820, bx: 160, by: 760 }],
    par: '3 切 + 1 点破 / 6 s',
    // R19：切 A、D，一划同切 B、C；糖泡上浮穿 0 号星门收星2并悬停；等两道移动尖刺门让开，点破后连续穿门收星3入嘴。嘴位保留 y=1100 避开 y=920 尖刺扫掠；右上松绳锚点右移避开星门出口。
  },

  // ---------------- 第 5 章「果冻弹垫」25–30：弹跳垫 / 糖泡 / 星门 / 移动尖刺终极组合 ----------------
  {
    id: 25,
    name: '果冻弹垫',
    hint: '松手太早会撞上移动尖刺，弹垫只认准时机。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 140, x2: 168, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 520, x2: 588, y2: 520, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 180, x2: 470, y2: 180, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 140, ay: 140, slack: 1 },
      { ax: 280, ay: 180, slack: 1 },
      { ax: 440, ay: 180, slack: 1 },
      { ax: 560, ay: 520, slack: 1 },
    ],
    stars: [
      { x: 380, y: 460 },
      { x: 480, y: 505 },
      { x: 616, y: 655 },
    ],
    mouth: { x: 695, y: 900 },
    spikes: [
      { x1: 620, y1: 760, x2: 660, y2: 760, move: { dx: 110, dy: 0, period: 3, phase: 0.88 } },
      { x1: 0, y1: 1120, x2: 500, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 250, x2: 720, y2: 850, ax: 260, ay: 0 },
    bouncers: [{ x: 350, y: 720, w: 140 }],
    par: '3 切 / 2 s',
    // R19：切 A、D（兜网陷阱），0.6–1.6s 间一划同切 B、C；糖落弹跳垫弹起，借右风收 3 星，避开 y=760 移动尖刺门入嘴。
  },
  {
    id: 26,
    name: '逆风弹垫',
    hint: '弹垫把你弹向糖钉，再借风拐进嘴里；释放时机要跟着尖刺走。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 140, x2: 168, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 592, y1: 460, x2: 648, y2: 460, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 180, x2: 470, y2: 180, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 140, ay: 140, slack: 1 },
      { ax: 280, ay: 180, slack: 1 },
      { ax: 440, ay: 180, slack: 1 },
      { ax: 620, ay: 460, slack: 1.1 },
    ],
    stars: [
      { x: 361, y: 385 },
      { x: 386, y: 419 },
      { x: 401, y: 527 },
    ],
    mouth: { x: 440, y: 940 },
    pegs: [
      { x: 550, y: 500, move: { dx: 0, dy: 30, period: 2, phase: 0.2 } },
    ],
    spikes: [
      { x1: 410, y1: 850, x2: 450, y2: 850, move: { dx: 110, dy: 0, period: 2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 300, y2: 1120 },
      { x1: 560, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 250, x2: 720, y2: 850, ax: 260, ay: 0 },
    bouncers: [{ x: 350, y: 720, w: 140 }],
    par: '3 切 / 5 s',
    // R19：切 A、D，趁移动尖刺门让开一划同切 B、C；弹垫弹起借风撞糖钉反弹收 3 星入嘴。嘴位下移避开弹垫与尖刺扫掠，尖刺相位与释放时机同步；右下锚点右移避开糖钉。
  },
  {
    id: 27,
    name: '弹垫糖泡',
    hint: '弹垫把你送进糖泡，悬停后挑尖刺让开的瞬间点破。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 512, y1: 460, x2: 568, y2: 460, ropes: [1] },
      { kind: 'pop', x: 531, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 540, ay: 460, slack: 1.1 },
    ],
    stars: [
      { x: 363, y: 443 },
      { x: 390, y: 585 },
      { x: 605, y: 950 },
    ],
    mouth: { x: 618, y: 1060 },
    spikes: [
      { x1: 578, y1: 700, x2: 618, y2: 700, move: { dx: 160, dy: 0, period: 5.3, phase: 0.1 } },
      { x1: 582, y1: 850, x2: 622, y2: 850, move: { dx: 160, dy: 0, period: 6, phase: 0.1 } },
      { x1: 0, y1: 1120, x2: 360, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 400, x2: 720, y2: 900, ax: 180, ay: 0 },
    bubbles: [{ x: 455, y: 520 }],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    par: '2 切 + 1 点破 / 4 s',
    // R19：切 A、0.1s 内切右侧松绳 D；弹垫弹入糖泡悬停，等移动尖刺门让开点破下落收星3入嘴。
  },
  {
    id: 28,
    name: '弹垫星门',
    hint: '先断两根侧绳留住弹垫，再卡准移动尖刺让开的时机松手。',
    hintGuide: [
      { kind: 'cut', x1: 532, y1: 480, x2: 588, y2: 480, ropes: [1] },
      { kind: 'cut', x1: 132, y1: 480, x2: 188, y2: 480, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 560, ay: 480, slack: 1 },
      { ax: 160, ay: 480, slack: 1.2 },
    ],
    stars: [
      { x: 360, y: 407 },
      { x: 360, y: 457 },
      { x: 379, y: 546 },
    ],
    mouth: { x: 314, y: 1050 },
    spikes: [
      { x1: 250, y1: 850, x2: 290, y2: 850, move: { dx: 105, dy: 0, period: 6, phase: 0.17 } },
      { x1: 0, y1: 1120, x2: 220, y2: 1120 },
      { x1: 420, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 450, x2: 720, y2: 900, ax: 200, ay: 0 },
    portals: [{ ax: 460, ay: 500, bx: 160, by: 285 }],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    par: '3 切 / 2 s',
    // R19：先切右侧 B、再切左侧松绳 C，1.07–1.77s 间切 A 释放；弹垫弹起借右风进星门，避开 y=850 移动尖刺门收 3 星入嘴。
  },
  {
    id: 29,
    name: '弹垫接力',
    hint: '两颗弹垫接力把你送进星门，落点要避开巡逻尖刺。',
    hintGuide: [
      { kind: 'cut', x1: 532, y1: 480, x2: 588, y2: 480, ropes: [1] },
      { kind: 'cut', x1: 32, y1: 470, x2: 88, y2: 470, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 560, ay: 480, slack: 1 },
      { ax: 60, ay: 470, slack: 1.2 },
    ],
    stars: [
      { x: 362, y: 455 },
      { x: 430, y: 505 },
      { x: 202, y: 388 },
    ],
    mouth: { x: 270, y: 565 },
    spikes: [
      { x1: 140, y1: 440, x2: 180, y2: 440, move: { dx: 55, dy: 0, period: 6, phase: 0.73 } },
      { x1: 0, y1: 1120, x2: 400, y2: 1120 },
      { x1: 600, y1: 1120, x2: 720, y2: 1120 },
    ],
    wind: { x1: 0, y1: 430, x2: 720, y2: 900, ax: 180, ay: 0 },
    portals: [{ ax: 560, ay: 690, bx: 120, by: 500 }],
    bouncers: [{ x: 350, y: 720, w: 140 }, { x: 520, y: 800, w: 140 }],
    par: '3 切 / 4 s',
    // R19/R12 修复：团仔回到下方 (270,565)，保留 R19 设施布局（松绳 C 锚点 (60,470)、y=440 巡逻尖刺），
    // 星门 A 由 (560,715) 微调至 (560,690) 使两次弹垫接力后的出口弧线落回 (270,565)；
    // 团仔框与绳/锚点/星/尖刺/弹垫/星门均无静态重叠；先切 B、再切松绳 C，卡准时机切 A 收 3 星入嘴。
  },
  {
    id: 30,
    name: '魔法终章',
    hint: '弹垫、糖泡、星门与移动尖刺一起上：先断侧绳，卡准两次时机。',
    hintGuide: [
      { kind: 'cut', x1: 532, y1: 480, x2: 588, y2: 480, ropes: [1] },
      { kind: 'cut', x1: 132, y1: 480, x2: 188, y2: 480, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
      { kind: 'pop', x: 615, y: 96 },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 560, ay: 480, slack: 1 },
      { ax: 160, ay: 480, slack: 1.2 },
    ],
    stars: [
      { x: 375, y: 530 },
      { x: 561, y: 278 },
      { x: 648, y: 880 },
    ],
    mouth: { x: 655, y: 1095 },
    spikes: [
      { x1: 0, y1: 1120, x2: 520, y2: 1120 },
      { x1: 700, y1: 1120, x2: 720, y2: 1120 },
      { x1: 450, y1: 450, x2: 490, y2: 450, move: { dx: 30, dy: 0, period: 3.2, phase: 0.5688 } },
      { x1: 630, y1: 700, x2: 670, y2: 700, move: { dx: 70, dy: 0, period: 3.2, phase: 0.8125 } },
      { x1: 625, y1: 930, x2: 665, y2: 930, move: { dx: -160, dy: 0, period: 3.2, phase: 0.275 } },
    ],
    wind: { x1: 0, y1: 430, x2: 720, y2: 900, ax: 180, ay: 0 },
    bubbles: [{ x: 455, y: 520 }],
    portals: [{ ax: 480, ay: 270, bx: 540, by: 340 }],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    par: '3 切 + 1 点破 / 5 s',
    // R19：先切右侧 B、再切左侧松绳 C，趁尖刺让开切 A；弹垫弹入糖泡穿星门上浮悬停，等移动尖刺门让开点破下落收星3入嘴。嘴位保留 y=1095 避开 y=880 星与 y=930 尖刺扫掠；星门出口与尖刺带、星位与糖泡均已错开。
  },

];

/** 每个关卡包含的场景数（关卡 k 场景 s = 原场景 id (k-1)*3+s） */
export const SCENES_PER_LEVEL = 3;

/** 全部场景数（5 章 × 6 场景 = 30；旧 levelById(1..30) 仍按场景 id 取） */
export const TOTAL_LEVELS = LEVELS.length;

/** 关卡总数（10 关 × 3 场景 = 30 个场景） */
export const LEVEL_COUNT = Math.ceil(TOTAL_LEVELS / SCENES_PER_LEVEL);

/** 每章关卡数（5 章 × 每章 2 关） */
export const LEVELS_PER_CHAPTER = 2;

/** 10 个关卡名（关卡 k 对应原场景 (k-1)*3+1 .. k*3） */
export const LEVEL_NAMES: readonly string[] = [
  '初尝甜味', // 关卡 1 = 原场景 1,2,3
  '钟摆入门', // 关卡 2 = 原场景 4,5,6
  '糖钉迷阵', // 关卡 3 = 原场景 7,8,9
  '长摆收锋', // 关卡 4 = 原场景 10,11,12
  '尖刺夜风', // 关卡 5 = 原场景 13,14,15
  '逆风取星', // 关卡 6 = 原场景 16,17,18
  '糖泡初升', // 关卡 7 = 原场景 19,20,21
  '双门连星', // 关卡 8 = 原场景 22,23,24
  '果冻弹垫', // 关卡 9 = 原场景 25,26,27
  '魔法终章', // 关卡 10 = 原场景 28,29,30
];

export function levelById(id: number): LevelDef {
  return LEVELS.find((level) => level.id === id) ?? LEVELS[0];
}

function clampIndex(value: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

/** (关卡 1..10, 场景 1..3) → 原场景 id 1..30 */
export function levelIdOf(levelIndex: number, sceneIndex: number): number {
  const level = clampIndex(levelIndex, LEVEL_COUNT);
  const scene = clampIndex(sceneIndex, SCENES_PER_LEVEL);
  return (level - 1) * SCENES_PER_LEVEL + scene;
}

/** 原场景 id 1..30 → 所属关卡 1..10 */
export function levelIndexOf(sceneId: number): number {
  const id = clampIndex(sceneId, TOTAL_LEVELS);
  return Math.floor((id - 1) / SCENES_PER_LEVEL) + 1;
}

/** 原场景 id 1..30 → 关内场景序号 1..3 */
export function sceneIndexOf(sceneId: number): number {
  const id = clampIndex(sceneId, TOTAL_LEVELS);
  return ((id - 1) % SCENES_PER_LEVEL) + 1;
}
