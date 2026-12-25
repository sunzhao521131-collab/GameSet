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
  // ---------------- 第 1 章「初尝甜味」1–6：绳索 / 摆动 / 选绳 / 切序（2–3 绳，松绳兜网与切序陷阱） ----------------
  {
    id: 1,
    name: '第一颗星',
    hint: '别把绳子一次剪光，想清楚哪根要留。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 180, x2: 388, y2: 180, ropes: [0] },
      { kind: 'cut', x1: 172, y1: 180, x2: 228, y2: 180, ropes: [2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 180, slack: 1 },
      { ax: 520, ay: 180, slack: 1.6 },
      { ax: 200, ay: 180, slack: 1.4 },
    ],
    stars: [
      { x: 360, y: 520 },
      { x: 460, y: 615 },
      { x: 545, y: 628 },
    ],
    mouth: { x: 640, y: 648 },
    // R10 解法：切直绳 A 释放，0.95s 内切掉左边松绳 C；糖被右边松绳 B 兜住向右摆收 3 星入嘴。只切 A / A+B 漏星，全切掉地。
  },
  {
    id: 2,
    name: '荡一荡',
    hint: '留哪根绳当轴，决定你荡向哪边。',
    hintGuide: [
      { kind: 'cut', x1: 112, y1: 240, x2: 168, y2: 240, ropes: [0] },
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [1] },
    ],
    candy: { x: 320, y: 400 },
    ropes: [
      { ax: 140, ay: 240, slack: 1 },
      { ax: 360, ay: 120, slack: 1 },
      { ax: 500, ay: 220, slack: 1 },
    ],
    stars: [
      { x: 350, y: 440 },
      { x: 460, y: 488 },
      { x: 565, y: 485 },
    ],
    mouth: { x: 640, y: 500 },
    // R10 解法：三根 taut 绳只留 C 当轴：切 A 与 B（顺序随意）；糖绕 C 向右摆收 3 星入嘴。留 A 或留 B 荡向错误方向。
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
      { ax: 220, ay: 180, slack: 1 },
      { ax: 540, ay: 200, slack: 1 },
      { ax: 560, ay: 320, slack: 2 },
    ],
    stars: [
      { x: 250, y: 450 },
      { x: 310, y: 690 },
      { x: 410, y: 745 },
    ],
    mouth: { x: 520, y: 800 },
    // R10 解法：先切 B 让糖绕 A 向左摆，0.35–1.5s 间切 A 释放，落到 C 的松绳上向右下摆收 3 星入嘴；同时切 A、B 只收 1 星。
  },
  {
    id: 4,
    name: '高吊低接',
    hint: '两根绳一起松才会摆，摆到位置再松最后一根。',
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
    ],
    stars: [
      { x: 431, y: 457 },
      { x: 566, y: 473 },
      { x: 661, y: 428 },
    ],
    mouth: { x: 680, y: 560 },
    // R10 解法：切 A、B 留 C 当摆轴（切 C 窗口 1.06–1.38s，B 松开后 0.96–1.28s）切 C 释放，糖落入右下方嘴心；0.7s 前松手漏第 3 星，太晚掉地。
    // R12：团仔由 (680,490) 下移到 (680,560)，避免摆动中糖线扫过团仔遮挡框。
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
      { x: 590, y: 457 },
      { x: 605, y: 625 },
      { x: 510, y: 660 },
    ],
    mouth: { x: 465, y: 700 },
    // R10 解法：先切 A 让糖绕 B 向右摆，0.65–1.5s 间切 B 释放，被 C 的松绳接住摆回左下方收 3 星入嘴；A、B 同切撞脸。
  },
  {
    id: 6,
    name: '钟摆终章',
    hint: '留下右边的绳当钟摆，摆到合适的位置再松手。',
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
    ],
    stars: [
      { x: 410, y: 440 },
      { x: 520, y: 458 },
      { x: 604, y: 434 },
    ],
    mouth: { x: 640, y: 550 },
    // R10 解法：切 C、A 留 B 当钟摆，1.01–1.39s 间切 B 释放，糖荡到高点落入嘴心；切 A、B 留 C 会甩出左侧，不松 B 永远漏嘴。
    // R12：团仔由 (640,480) 下移到 (640,550)，避免摆动中糖线扫过团仔遮挡框。
  },

  // ---------------- 第 2 章「弹弹糖星」7–12：糖钉（静态 + 移动）必经路径、移动尖刺门与选绳时机 ----------------
  {
    id: 7,
    name: '糖钉夹道',
    hint: '糖钉会把你弹向左边，右边的松网要留住。',
    hintGuide: [
      { kind: 'cut', x1: 152, y1: 200, x2: 208, y2: 200, ropes: [1] },
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 180, ay: 200, slack: 1.35 },
      { ax: 600, ay: 651, slack: 1.2 },
    ],
    stars: [
      { x: 360, y: 560 },
      { x: 184, y: 596 },
      { x: 205, y: 745 },
    ],
    mouth: { x: 235, y: 850 },
    pegs: [
      { x: 380, y: 700 },
    ],
    // R10 解法：先切左边松绳 C，再切直绳 A（A 后 0.35s 内切 C 也可）；糖直落撞糖钉弹向左，被右边松绳 D 兜住摆向右下收 3 星入嘴。D 必须留，全切会飞出左侧。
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
      { x: 300, y: 620 },
      { x: 205, y: 597 },
      { x: 135, y: 612 },
    ],
    mouth: { x: 90, y: 690 },
    pegs: [
      { x: 380, y: 700, move: { dx: 0, dy: 80, period: 4, phase: 0.7 } },
    ],
    // R10 解法：切 A 留 B，等移动糖钉升到位，0.45–0.95s 间切 B 释放；糖撞钉弹向左收 3 星入嘴。B 切太早撞钉角度不对，太晚撞脸/掉地。
  },
  {
    id: 9,
    name: '钉影秋千',
    hint: '两颗糖钉会接力弹你，右边的松绳要剪掉，兜网要留住。',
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
      { x: 360, y: 560 },
      { x: 245, y: 598 },
      { x: 214, y: 701 },
    ],
    mouth: { x: 300, y: 870 },
    pegs: [
      { x: 380, y: 700 },
      { x: 150, y: 640 },
    ],
    // R10 解法：切直绳 A，0.4s 内切右边松绳 C；糖先撞第一颗钉反弹、再被第二颗钉接力弹向左上，被下方松绳 D 兜住摆向右下收 3 星入嘴。D 必须留。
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
      { x: 360, y: 500, move: { dx: 100, dy: 0, period: 4, phase: 0.4 } },
      { x: 380, y: 700 },
    ],
    // R10 解法：切 A 留 B，等横向移动糖钉让开缺口，0.5–1.7s 间切 B 释放；糖穿过缺口撞下方糖钉弹向左收 3 星入嘴。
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
      { x1: 330, y1: 500, x2: 390, y2: 500, move: { dx: 90, dy: 0, period: 3.6, phase: 0.41 } },
    ],
    // R10 解法：切 A、C 后留 B，等移动尖刺门让开，0.45–1.35s 间切 B 释放；糖过门撞钉弹向左收 3 星入嘴。留 C 会被松绳带偏出界。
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
      { x: 380, y: 700, move: { dx: 0, dy: 70, period: 4.2, phase: 0.16 } },
    ],
    spikes: [
      { x1: 330, y1: 500, x2: 390, y2: 500, move: { dx: 90, dy: 0, period: 3.6, phase: 0.41 } },
    ],
    // R10 解法：切 A、C 后留 B，0.5–1.35s 间切 B 释放，同时避开移动尖刺门与移动糖钉相位；糖过门撞钉弹向左收 3 星入嘴。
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
      { x1: 350, y1: 620, x2: 390, y2: 620, move: { dx: 100, dy: 0, period: 3.6, phase: 0.3694 } },
      { x1: 0, y1: 1130, x2: 230, y2: 1130 },
      { x1: 620, y1: 1130, x2: 720, y2: 1130 },
    ],
    wind: { x1: 0, y1: 520, x2: 720, y2: 1040, ax: 520, ay: 0 },
    // R10 解法：切 A 留 B，等移动尖刺门让开，0.35–1.45s 间切 B 释放；糖穿门后落入风区，被右风吹偏到 x≈426 收 3 星入嘴（风区 y=520–1040）。
  },
  {
    id: 14,
    name: '绕开刺台',
    hint: '两根侧绳一起剪断才会下落，风会把你吹过尖刺门。',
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
      { x: 374, y: 520 },
      { x: 280, y: 625 },
      { x: 145, y: 760 },
    ],
    mouth: { x: 108, y: 1025 },
    pegs: [
      { x: 450, y: 740 },
    ],
    spikes: [
      { x1: 345, y1: 480, x2: 385, y2: 480, move: { dx: 100, dy: 0, period: 3.6, phase: 0.3944 } },
      { x1: 470, y1: 1080, x2: 700, y2: 1080 },
    ],
    wind: { x1: 0, y1: 420, x2: 720, y2: 900, ax: 700, ay: 0 },
    // R10 解法：切 A 后 B、C 两根 taut 绳对称拉住糖；0.45–1.6s 间一划同切 B、C 释放，借强右风穿过移动尖刺门、撞糖钉反弹、再被风吹向左下收 3 星入嘴。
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
      { x1: 273, y1: 840, x2: 313, y2: 840, move: { dx: 80, dy: 0, period: 3, phase: 0.9333 } },
      { x1: 470, y1: 1080, x2: 700, y2: 1080 },
    ],
    wind: { x1: 0, y1: 440, x2: 720, y2: 920, ax: 650, ay: 0 },
    // R10 解法：切 A 后 0.6–1.4s 间一划同切 B、C 释放；糖借风穿过第一道移动尖刺门、撞糖钉反弹穿过第二道门，再被夜风吹回嘴心收 3 星。
  },
  {
    id: 16,
    name: '逆风取星',
    hint: '先看清哪根绳在拖后腿，再趁尖刺门让开时松手。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 660, x2: 588, y2: 660, ropes: [3] },
      { kind: 'cut', x1: 230, y1: 160, x2: 490, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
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
    wind: { x1: 0, y1: 460, x2: 720, y2: 1080, ax: -800, ay: 0 },
    spikes: [
      { x1: 350, y1: 540, x2: 390, y2: 540, move: { dx: 110, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 280, y1: 860, x2: 320, y2: 860, move: { dx: -100, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 320, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A、D（右下松绳 D 是兜网陷阱，留着会被甩出右界），0.78–1.54s 间一划同切 B、C 释放；
    // 糖借左风(ax=-800)穿过两道移动尖刺门，收 3 星入嘴 (190,1115)。早切/全切@0 撞门，D 不切出界。
  },
  {
    id: 17,
    name: '风钉双关',
    hint: '松绳会碍事，右风会把你送向糖钉与尖刺之间。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 640, x2: 588, y2: 640, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 560, ay: 640, slack: 1.05 },
    ],
    stars: [
      { x: 368, y: 520 },
      { x: 315, y: 790 },
      { x: 240, y: 942 },
    ],
    mouth: { x: 166, y: 1108 },
    pegs: [{ x: 440, y: 700 }],
    wind: { x1: 0, y1: 460, x2: 720, y2: 860, ax: 700, ay: 0 },
    spikes: [
      { x1: 360, y1: 540, x2: 400, y2: 540, move: { dx: 110, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 260, y1: 860, x2: 300, y2: 860, move: { dx: -100, dy: 0, period: 3.2, phase: 0.25 } },
      { x1: 260, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A、D（右下松绳 D 留着会被甩出右界），0.76–1.38s 间一划同切 B、C 释放；
    // 右风(ax=700)把糖送向糖钉 (440,700) 反弹，随后穿过两道移动尖刺门收 3 星入嘴 (166,1108)。
  },
  {
    id: 18,
    name: '星夜终甜',
    hint: '三根绳、一颗糖钉、三道门：晚一点松手，夜风会带你绕过去。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 132, y1: 620, x2: 188, y2: 620, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 160, ay: 620, slack: 1.0 },
    ],
    stars: [
      { x: 352, y: 530 },
      { x: 385, y: 842 },
      { x: 452, y: 1016 },
    ],
    mouth: { x: 480, y: 1105 },
    pegs: [{ x: 270, y: 740 }],
    wind: { x1: 0, y1: 450, x2: 720, y2: 900, ax: -600, ay: 0 },
    spikes: [
      { x1: 340, y1: 560, x2: 380, y2: 560, move: { dx: 110, dy: 0, period: 3.6, phase: 0.3472 } },
      { x1: 380, y1: 820, x2: 420, y2: 820, move: { dx: -110, dy: 0, period: 3.6, phase: 0.7778 } },
      { x1: 450, y1: 980, x2: 490, y2: 980, move: { dx: 100, dy: 0, period: 3.6, phase: 0.2361 } },
      { x1: 0, y1: 1120, x2: 240, y2: 1120 },
    ],
    // R10 解法：切 A、D（左下松绳 D 留着会兜住糖），0.76–1.34s 间一划同切 B、C 释放；
    // 左风(ax=-600)送糖撞糖钉 (270,740) 弹向右下，连过三道移动尖刺门收 3 星入嘴 (480,1105)。
  },
  {
    id: 19,
    name: '糖泡初升',
    hint: '糖泡会托着你往上飘，点破的时机决定能不能落进嘴里。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'pop', x: 360, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [{ ax: 360, ay: 160, slack: 1 }],
    bubbles: [{ x: 360, y: 620 }],
    stars: [
      { x: 360, y: 470 },
      { x: 360, y: 280 },
      { x: 360, y: 980 },
    ],
    mouth: { x: 360, y: 1100 },
    spikes: [
      { x1: 340, y1: 800, x2: 380, y2: 800, move: { dx: 110, dy: 0, period: 3.2, phase: 0 } },
      { x1: 0, y1: 1120, x2: 260, y2: 1120 },
      { x1: 460, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A → 下落收星1 → 被糖泡(360,620)接住上浮收星2 → 悬停 y=96；
    // 等 y=800 移动尖刺门让开，4.18–5.28s 间点破糖泡，下落穿门收星3入嘴 (360,1100)。
    // 不点破会一直悬停超时；点太早/门未让开会撞刺或落空。
  },
  {
    id: 20,
    name: '糖泡秋千',
    hint: '多出来的松绳会把你带偏；升到最高再点破，等尖刺门让开。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 160, x2: 388, y2: 160, ropes: [0] },
      { kind: 'cut', x1: 132, y1: 260, x2: 188, y2: 260, ropes: [1] },
      { kind: 'pop', x: 360, y: 96 },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 160, slack: 1 },
      { ax: 160, ay: 260, slack: 1.5 },
    ],
    bubbles: [{ x: 360, y: 620 }],
    stars: [
      { x: 360, y: 470 },
      { x: 360, y: 280 },
      { x: 360, y: 980 },
    ],
    mouth: { x: 360, y: 1110 },
    spikes: [
      { x1: 340, y1: 720, x2: 380, y2: 720, move: { dx: 110, dy: 0, period: 3.2, phase: 0.45 } },
      { x1: 340, y1: 860, x2: 380, y2: 860, move: { dx: -110, dy: 0, period: 3.2, phase: 0.45 } },
      { x1: 0, y1: 1120, x2: 250, y2: 1120 },
      { x1: 470, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A，0.1s 内切掉左侧松绳 B（B 留着会荡偏/出界）；糖入糖泡上浮收星1/星2 →
    // 等两道移动尖刺门(y=720/860)让开，4.40–5.40s 间点破，下落穿门收星3入嘴 (360,1110)。
  },
  {
    id: 21,
    name: '星门初开',
    hint: '星门会把你送到另一侧，出口下方的尖刺门需要耐心。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 292, y1: 620, x2: 348, y2: 620, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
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
    portals: [{ ax: 360, ay: 580, bx: 150, by: 760 }],
    spikes: [
      { x1: 140, y1: 900, x2: 180, y2: 900, move: { dx: 100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 300, y1: 1120, x2: 720, y2: 1120 },
      { x1: 0, y1: 1120, x2: 60, y2: 1120 },
    ],
    // R10 解法：切 A、D（D 是拦路松绳，留着会撞刺/漏星），0.44–1.34s 间一划同切 B、C 释放；
    // 糖下落进星门 A(360,580)→B(150,760)，避开出口下方 y=900 移动尖刺门，收 3 星入嘴 (150,1090)。
  },
  {
    id: 22,
    name: '双门连星',
    hint: '两对星门接力传送，先想好释放时机，再让糖自己找路。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 120, x2: 388, y2: 120, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 650, x2: 588, y2: 650, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 160, x2: 470, y2: 160, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 120, slack: 1 },
      { ax: 280, ay: 160, slack: 1 },
      { ax: 440, ay: 160, slack: 1 },
      { ax: 560, ay: 650, slack: 1.0 },
    ],
    stars: [
      { x: 360, y: 480 },
      { x: 145, y: 555 },
      { x: 518, y: 820 },
    ],
    mouth: { x: 520, y: 1090 },
    portals: [
      { ax: 360, ay: 560, bx: 140, by: 340 },
      { ax: 140, ay: 760, bx: 520, by: 420 },
    ],
    spikes: [
      { x1: 130, y1: 560, x2: 170, y2: 560, move: { dx: 100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 510, y1: 780, x2: 550, y2: 780, move: { dx: -100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 420, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A、D（D 是右下兜网陷阱），0.38–1.04s 间一划同切 B、C 释放；
    // 糖经两对星门接力（360,560→140,340→140,760→520,420），避开 y=560/780 两道移动尖刺门，收 3 星入嘴 (520,1090)。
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
    bubbles: [{ x: 360, y: 620 }],
    portals: [{ ax: 360, ay: 300, bx: 520, by: 340 }],
    stars: [
      { x: 360, y: 470 },
      { x: 520, y: 230 },
      { x: 360, y: 900 },
    ],
    mouth: { x: 360, y: 1100 },
    spikes: [
      { x1: 340, y1: 820, x2: 380, y2: 820, move: { dx: 110, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 340, y1: 980, x2: 380, y2: 980, move: { dx: -110, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 250, y2: 1120 },
      { x1: 470, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A，0.1s 内切右侧松绳 B（B 留着会把糖荡出界）；糖入糖泡上浮穿星门 A(360,300)→B(520,340)
    // 收星2并悬停在 (520,96)；等 y=820/980 两道移动尖刺门让开，4.82–5.80s 间点破，糖下落回穿 B→A 回到 x=360，
    // 穿门收星3入嘴 (360,1100)。
  },
  {
    id: 24,
    name: '甜夜终章',
    hint: '先让糖泡把你送进星门，再从高处点破，让糖连续穿过两对门。',
    hintGuide: [
      { kind: 'cut', x1: 392, y1: 140, x2: 448, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 300, x2: 588, y2: 300, ropes: [3] },
      { kind: 'cut', x1: 310, y1: 180, x2: 530, y2: 180, ropes: [1, 2] },
      { kind: 'pop', x: 570, y: 96 },
    ],
    candy: { x: 420, y: 380 },
    ropes: [
      { ax: 420, ay: 140, slack: 1 },
      { ax: 340, ay: 180, slack: 1 },
      { ax: 500, ay: 180, slack: 1 },
      { ax: 560, ay: 300, slack: 1.6 },
    ],
    bubbles: [{ x: 420, y: 620 }],
    portals: [
      { ax: 420, ay: 300, bx: 560, by: 340 },
      { ax: 420, ay: 820, bx: 160, by: 760 },
    ],
    stars: [
      { x: 420, y: 480 },
      { x: 560, y: 230 },
      { x: 160, y: 980 },
    ],
    mouth: { x: 160, y: 1100 },
    spikes: [
      { x1: 140, y1: 920, x2: 180, y2: 920, move: { dx: 100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 140, y1: 1040, x2: 180, y2: 1040, move: { dx: -100, dy: 0, period: 3.2, phase: 0.3 } },
      { x1: 0, y1: 1120, x2: 60, y2: 1120 },
      { x1: 260, y1: 1120, x2: 720, y2: 1120 },
    ],
    // R10 解法：切 A、D（右上松绳 D 留着会把糖甩出右界），1.0s 左右一划同切 B、C 释放；
    // 糖入糖泡上浮穿星门0 A(420,300)→B(560,340) 收星2并悬停 (560,96)；等 y=920/1040 两道移动尖刺门让开，
    // 4.76–5.72s 间点破，糖下落回穿 0 号门回到 x=420，再穿 1 号门 A(420,820)→B(160,760)，收星3入嘴 (160,1100)。
  },
  {
    id: 25,
    name: '果冻弹垫',
    hint: '松手太早会撞上移动尖刺，弹垫只认准时机。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 532, y1: 520, x2: 588, y2: 520, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 180, x2: 470, y2: 180, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 280, ay: 180, slack: 1 },
      { ax: 440, ay: 180, slack: 1 },
      { ax: 560, ay: 520, slack: 1.0 },
    ],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    wind: { x1: 0, y1: 250, x2: 720, y2: 850, ax: 260, ay: 0 },
    stars: [
      { x: 380, y: 460 },
      { x: 480, y: 505 },
      { x: 616, y: 655 },
    ],
    mouth: { x: 695, y: 900 },
    spikes: [
      { x1: 620, y1: 760, x2: 660, y2: 760, move: { dx: 110, dy: 0, period: 3.0, phase: 0.88 } },
      { x1: 0, y1: 1120, x2: 500, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    par: '2 切 / 5 s',
    // R10 解法：切 A、D（D 是兜网陷阱，留着会撞刺/出界），0.60–1.62s 间一划同切 B、C 释放；
    // 糖落弹跳垫(350,720)弹起，借右风(ax=260)收 3 星，避开 y=760 移动尖刺门（周期 3.0s）落进嘴 (695,900)。
    // 全切@0 或早切/窗口外释放会撞门。
  },
  {
    id: 26,
    name: '逆风弹垫',
    hint: '弹垫把你弹向糖钉，再借风拐进嘴里；释放时机要跟着尖刺走。',
    hintGuide: [
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
      { kind: 'cut', x1: 512, y1: 460, x2: 568, y2: 460, ropes: [3] },
      { kind: 'cut', x1: 250, y1: 180, x2: 470, y2: 180, ropes: [1, 2] },
    ],
    candy: { x: 360, y: 380 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 280, ay: 180, slack: 1 },
      { ax: 440, ay: 180, slack: 1 },
      { ax: 540, ay: 460, slack: 1.1 },
    ],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    wind: { x1: 0, y1: 250, x2: 720, y2: 850, ax: 260, ay: 0 },
    pegs: [{ x: 550, y: 500 }],
    stars: [
      { x: 383, y: 457 },
      { x: 485, y: 500 },
      { x: 430, y: 860 },
    ],
    mouth: { x: 427, y: 960 },
    spikes: [
      { x1: 410, y1: 800, x2: 450, y2: 800, move: { dx: 110, dy: 0, period: 2.0, phase: 0.24 } },
      { x1: 0, y1: 1120, x2: 300, y2: 1120 },
      { x1: 560, y1: 1120, x2: 720, y2: 1120 },
    ],
    par: '2 切 / 5 s',
    // R10 解法：切 A、D（D 是兜网陷阱，留着会挂住糖），1.06–1.74s 间一划同切 B、C 释放；
    // 糖落弹跳垫(350,720)弹起，借右风撞糖钉(550,500)反弹，穿过 y=800 移动尖刺门（周期 2.0s）收 3 星入嘴 (427,960)。
    // 全切@0/早切会撞刺，窗口外释放会撞门。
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
    bouncers: [{ x: 350, y: 720, w: 140 }],
    bubbles: [{ x: 455, y: 520 }],
    wind: { x1: 0, y1: 400, x2: 720, y2: 900, ax: 180, ay: 0 },
    stars: [
      { x: 363, y: 443 },
      { x: 390, y: 585 },
      { x: 605, y: 950 },
    ],
    mouth: { x: 618, y: 1060 },
    spikes: [
      { x1: 578, y1: 700, x2: 618, y2: 700, move: { dx: 100, dy: 0, period: 3.2, phase: 0.1 } },
      { x1: 582, y1: 850, x2: 622, y2: 850, move: { dx: -100, dy: 0, period: 3.2, phase: 0.1 } },
      { x1: 0, y1: 1120, x2: 360, y2: 1120 },
      { x1: 620, y1: 1120, x2: 720, y2: 1120 },
    ],
    par: '2 切 + 1 点破 / 6 s',
    // R10 解法：切 A，0.1s 内切右侧松绳 D（D 留着会把糖荡出界）；糖落弹跳垫(350,720)弹起，在 (398,543) 被糖泡(455,520)
    // 接住，借右风(ax=180)悬停向右漂到 x≈563；等 y=700/850 两道移动尖刺门让开，2.30–3.30s 间点破，
    // 下落穿门收星3入嘴 (618,1060)。不点破会悬停超时。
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
      { ax: 560, ay: 480, slack: 1.0 },
      { ax: 160, ay: 480, slack: 1.2 },
    ],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    wind: { x1: 0, y1: 450, x2: 720, y2: 900, ax: 200, ay: 0 },
    portals: [{ ax: 420, ay: 500, bx: 160, by: 420 }],
    stars: [
      { x: 362, y: 447 },
      { x: 259, y: 700 },
      { x: 300, y: 950 },
    ],
    mouth: { x: 314, y: 1050 },
    spikes: [
      { x1: 250, y1: 750, x2: 290, y2: 750, move: { dx: 100, dy: 0, period: 2.1, phase: 0.8 } },
      { x1: 0, y1: 1120, x2: 220, y2: 1120 },
      { x1: 420, y1: 1120, x2: 720, y2: 1120 },
    ],
    par: '3 切 / 5 s',
    // R10 解法：先切右侧 B、再切左侧松绳 C（B/C 留着都会把糖甩偏/撞刺），1.06–1.78s 间切 A 释放；
    // 糖落弹跳垫(350,720)弹起，借右风(ax=200)进星门 A(420,500)→B(160,420)，避开 y=750 移动尖刺门（周期 2.1s）
    // 收 3 星入嘴 (314,1050)。全切@0/早切/窗口外释放会撞刺或落空。
  },
  {
    id: 29,
    name: '弹垫接力',
    hint: '两颗弹垫接力把你送进星门，落点要避开巡逻尖刺。',
    hintGuide: [
      { kind: 'cut', x1: 532, y1: 480, x2: 588, y2: 480, ropes: [1] },
      { kind: 'cut', x1: 72, y1: 430, x2: 128, y2: 430, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 560, ay: 480, slack: 1.0 },
      { ax: 100, ay: 430, slack: 1.2 },
    ],
    bouncers: [
      { x: 350, y: 720, w: 140 },
      { x: 520, y: 800, w: 140 },
    ],
    wind: { x1: 0, y1: 430, x2: 720, y2: 900, ax: 180, ay: 0 },
    portals: [{ ax: 560, ay: 660, bx: 120, by: 500 }],
    stars: [
      { x: 362, y: 455 },
      { x: 430, y: 505 },
      { x: 202, y: 388 },
    ],
    mouth: { x: 270, y: 565 },
    spikes: [
      { x1: 140, y1: 400, x2: 180, y2: 400, move: { dx: 90, dy: 0, period: 3.0, phase: 0.73 } },
      { x1: 0, y1: 1120, x2: 400, y2: 1120 },
      { x1: 600, y1: 1120, x2: 720, y2: 1120 },
    ],
    par: '3 切 / 5 s',
    // R10 解法：先切右侧 B、再切左侧松绳 C，0.75–1.72s 间切 A 释放；糖两次踩弹垫(350,720)/(520,800)接力弹起，
    // 进星门 A(560,660)→B(120,500)，沿出口弧线避开 y=400 移动尖刺门（周期 3.0s）收 3 星入嘴 (270,565)。
    // 全切@0/早切/窗口外释放会撞刺或漏星。
    // R12：团仔由 (265,450) 移到 (270,565)（避开糖线/锚点遮挡），左侧松绳 C 锚点由 (160,480) 移到 (100,430)。
  },
  {
    id: 30,
    name: '魔法终章',
    hint: '弹垫、糖泡、星门与三道移动尖刺一起上：先断侧绳，卡准两次时机。',
    hintGuide: [
      { kind: 'cut', x1: 532, y1: 480, x2: 588, y2: 480, ropes: [1] },
      { kind: 'cut', x1: 132, y1: 480, x2: 188, y2: 480, ropes: [2] },
      { kind: 'cut', x1: 332, y1: 140, x2: 388, y2: 140, ropes: [0] },
      { kind: 'pop', x: 615, y: 96 },
    ],
    candy: { x: 360, y: 400 },
    ropes: [
      { ax: 360, ay: 140, slack: 1 },
      { ax: 560, ay: 480, slack: 1.0 },
      { ax: 160, ay: 480, slack: 1.2 },
    ],
    bouncers: [{ x: 350, y: 720, w: 140 }],
    wind: { x1: 0, y1: 430, x2: 720, y2: 900, ax: 180, ay: 0 },
    bubbles: [{ x: 455, y: 520 }],
    portals: [{ ax: 480, ay: 270, bx: 540, by: 360 }],
    stars: [
      { x: 400, y: 530 },
      { x: 561, y: 278 },
      { x: 648, y: 880 },
    ],
    mouth: { x: 655, y: 1095 },
    spikes: [
      { x1: 0, y1: 1120, x2: 520, y2: 1120 },
      { x1: 700, y1: 1120, x2: 720, y2: 1120 },
      { x1: 450, y1: 400, x2: 490, y2: 400, move: { dx: 30, dy: 0, period: 3.2, phase: 0.56875 } },
      { x1: 630, y1: 700, x2: 670, y2: 700, move: { dx: 70, dy: 0, period: 3.2, phase: 0.8125 } },
      { x1: 625, y1: 880, x2: 665, y2: 880, move: { dx: -70, dy: 0, period: 3.2, phase: 0.275 } },
    ],
    par: '3 切 + 1 点破 / 8 s',
    // R10 解法：先切右侧 B、再切左侧松绳 C，0.68–1.30s 间切 A 释放；糖落弹跳垫(350,720)弹起，在 (396,539) 被糖泡(455,520)
    // 接住，上浮避开 y=400 移动尖刺门（周期 3.2s）并穿星门 A(480,270)→B(540,360)，悬停向右漂到 x≈614；
    // 等 y=700/880 两道移动尖刺门让开，3.44–4.12s 间点破，下落穿门收星3入嘴 (655,1095)。
    // 全切@0/早切/窗口外释放/不点破都会失败。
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
