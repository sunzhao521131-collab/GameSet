/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则（最后一处锁扣才转得开、环落扣松、连环脱落，对齐原版“多卡扣锁定”）：
 * 1. 普通玉环有一个 90° 缺口，每次顺时针或逆时针转 90° 记 1 步（缺口方向 0 北 1 东 2 南 3 西）；
 *    界面上按住玉环拖动，松手吸附到最近的 90°，拖动方向决定转向。
 * 2. 银色双锁扣夹在相邻两枚玉环的环身上。一枚玉环只有在自己身上“只剩最后一处未松开的锁扣”时，
 *    才能把缺口转到它的方向、把这一处转开（`released[i][k] = true`）；被两处以上锁扣同时夹住的玉环
 *    无论怎么转都松不开，必须先解开旁边的玉环，让它身上的锁扣少到一处。
 *    - 玉环一脱落，夹在邻环身上的那一端随之松开（邻环身上的卡扣数减一，可能因此连锁脱落）；
 *      这处锁扣两端都不再夹着玉环，随即消失（见 `lockGone`）。通道/轴模式的双通道锁两端各自独立，
 *      一端脱落不松开另一端（见 `unlockAtGap` / `detachRing`）；「消除」拿走玉环时双通道锁整锁完整留盘，
 *      但对存活邻环仍按当前缺口结算 latch（见 `hammer` / `detachRing`）。
 *    - 开局缺口就已经朝向“最后一处锁扣” / 玉簪的，开局即算松开（`createState` 先按初始缺口结算一遍）。
 * 3. 玉簪按在某一枚玉环的某个方向：缺口转到簪头方向，玉簪即松开、消失。
 * 4. 一枚普通玉环要把自己身上的每一处锁扣都松开（玉簪也松开）才会脱落；锁扣可以由邻环脱落时
 *    顺势松开。邻环若因此只剩最后一处锁扣、而缺口正好对着它，会立刻连锁脱落。
 *    已松开的一端不再束缚玉环；锁扣只要还夹着一端玉环就留在盘上，一端都不夹了才消失。
 * 5. 红色主环没有缺口、不能转动（连向主环的锁扣只能由玉环这一端把缺口转过去松开；
 *    主环那一端在存活期间始终夹着，连主环的锁扣要等主环结算时才消失）；所有普通玉环清空后，主环自动解开。
 */

export const N = 0;
export const E = 1;
export const S = 2;
export const W = 3;
export const DIR_VEC: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const RING_JADE = 0;
export const RING_MAIN = 1;

export interface LevelRing {
  r: number;
  c: number;
  type: number;
  gap: number;
  pin: number;
  color: number;
  /** 玉簪 / 杆件造型：缺省沿用旧关卡的短簪 / L 形簪 */
  pinStyle?: string;
  /** 玉簪 / 杆件配色下标（PIN_COLORS）；缺省按 (环下标 + 方向) % 4 */
  pinColor?: number;
  /** 玉簪 / 杆件绕环心额外旋转角度（度，顺时针为正）；缺省 0 */
  pinTilt?: number;
  /** 闭合元素造型：值为 "diamond" 时绘制空心菱形框（type 1 闭合不可转） */
  shape?: string;
  /** 自由布局：棋盘内归一化坐标（0..1，按棋盘内区 pad 后的区域映射）；缺省按 r,c 网格居中 */
  x?: number;
  y?: number;
  /** 缺口视觉偏移（度，顺时针为正，叠加在逻辑缺口方向 gap 上） */
  gapOffset?: number;
  /** 杆件沿本地 +y 的垂直偏移（单位：环半径 R 的倍数，正为本地 +y 方向）；缺省 0 */
  pinOffset?: number;
  /** 杆件外端长度（单位：环半径 R 的倍数） */
  pinLen?: number;
  /** 杆件内端起点（R 倍数） */
  pinInner?: number;
  /** 银箍位置（R 倍数） */
  pinCollar?: number;
  /** L 形弯折长度（R 倍数） */
  pinBend?: number;
  /** false 时不画银箍 */
  pinCuff?: boolean;
}

/** 游离装饰杆（不与任何玉环相连，仅用于绘制） */
export interface LevelLooseRodDef {
  x: number;
  y: number;
  radius?: number;
  start?: number;
  end?: number;
  cuffAngle?: number;
  color?: number;
  style?: string;
}

/** 通道/轴锁型（仅 lockMode = "channelAxis" 的关卡使用） */
export type ChannelLockKind = 'channelAxis' | 'channelAxisChannel' | 'channel';

export interface LevelLockDef {
  /** 第一端玉环下标 */
  a: number;
  /** 第二端玉环下标；通道单锁省略 / -1 */
  b?: number;
  kind: ChannelLockKind;
  /** kind = channelAxis 时，哪一端是通道：0 = a，1 = b；缺省 0 = a */
  channel?: 0 | 1;
  /** kind = channel 时，通道单锁从 a 环指向的方向（0 北 1 东 2 南 3 西） */
  dir?: number;
  /** kind = channel 时，通道单杆配色下标（PIN_COLORS）；缺省为原橙色 */
  color?: number;
  /** 显式指定 a / b 端的逻辑缺口方向（0 北 1 东 2 南 3 西）；给出时不再要求 a、b 在 r/c 网格相邻 */
  dirA?: number;
  dirB?: number;
}

export interface LevelDef {
  id: number;
  chapter: number;
  rows: number;
  cols: number;
  par: number;
  tipKey: string;
  rings: LevelRing[];
  edges: number[][];
  /** 缺省 legacy（最后一处锁扣才转得开）；"channelAxis" 使用通道/轴锁语义 */
  lockMode?: string;
  /** lockMode = "channelAxis" 时使用的锁扣表 */
  locks?: LevelLockDef[];
  /** 游离装饰杆 */
  looseRods?: LevelLooseRodDef[];
}

export interface ChapterDef {
  index: number;
  name: string;
  desc: string;
  from: number;
  to: number;
}

export interface LevelPack {
  version: number;
  chapters: ChapterDef[];
  levels: LevelDef[];
}

export interface PreparedRing {
  r: number;
  c: number;
  type: number;
  gap: number;
  pin: number;
  color: number;
  pinStyle?: string;
  pinColor?: number;
  pinTilt?: number;
  shape?: string;
  x?: number;
  y?: number;
  gapOffset?: number;
  pinOffset?: number;
  pinLen?: number;
  pinInner?: number;
  pinCollar?: number;
  pinBend?: number;
  pinCuff?: boolean;
}

export type LockMode = 'legacy' | 'channelAxis';
export type AdjLockKind = 'legacy' | ChannelLockKind;

export interface AdjEdge {
  /** 邻环下标；通道单锁为 -1 */
  j: number;
  dir: number;
  kind: AdjLockKind;
  /** 这一端是否是通道（channelAxis 的轴端为 false；旧锁扣与其它锁型恒为 true） */
  isChannel: boolean;
  /** 通道单杆配色下标（PIN_COLORS）；缺省为原橙色 */
  color?: number;
}

export interface Prepared {
  id: number;
  rows: number;
  cols: number;
  par: number;
  tipKey: string;
  chapter: number;
  lockMode: LockMode;
  rings: PreparedRing[];
  adj: AdjEdge[][];
  jadeIds: number[];
  mainIds: number[];
  looseRods: LevelLooseRodDef[];
}

export interface GameState {
  gaps: number[];
  alive: boolean[];
  /** released[i][k]：第 i 枚玉环在 adj[i][k] 这处锁扣的这一端是否已松开（缺口转到该方向松开，或相连玉环脱落时顺势松开；双通道锁两端各自独立松开） */
  released: boolean[][];
  /** pinReleased[i]：第 i 枚玉环上的玉簪是否已松开（没有玉簪时恒为 true） */
  pinReleased: boolean[];
  moves: number;
  boosterUsed: number;
}

export interface Wave {
  rings: number[];
  reason: 'free' | 'hammer' | 'main';
}

export type RotateResult =
  | { ok: true; index: number; from: number; to: number; waves: Wave[] }
  | { ok: false; reason: 'invalid' | 'main' | 'gone' | 'blocked' };

/** `turn` 一次拖拽可能连续转过多个 90°（正数为顺时针、负数为逆时针） */
export type TurnResult =
  | { ok: true; index: number; from: number; to: number; steps: number; dir: 1 | -1; waves: Wave[] }
  | { ok: false; reason: 'invalid' | 'main' | 'gone' | 'blocked' };

export type HammerResult =
  | { ok: true; index: number; waves: Wave[] }
  | { ok: false; reason: 'invalid' | 'main' | 'gone' };

export interface SolvePlan {
  ok: boolean;
  cost: number;
  order: number[];
  targets: number[];
  error?: 'cycle' | 'multi-main' | 'blocked';
}

export interface Hint {
  index: number;
  targetGap: number;
  taps: number;
  /** 转动方向：1 顺时针、-1 逆时针（转 taps 格后到达 targetGap） */
  dir: 1 | -1;
  remainingCost: number;
  order: number[];
}

/** 一枚玉环在最优方案里还要转几次（已脱落或不需要再转时为 null） */
export interface RingNeed {
  index: number;
  taps: number;
  dirs: number[];
  lastDir: number;
}

interface Plan {
  ok: boolean;
  cost: number;
  taps: number[];
  targets: number[];
  order: number[];
  /** routes[i]：第 i 环在最优方案里的转动序列（+1 顺时针、-1 逆时针） */
  routes: number[][];
}

/** 一枚玉环在环上的一条转动路线：mask 为途经方向（4 位），cost 为步数 */
interface RingRoute {
  mask: number;
  cost: number;
  endGap: number;
  moves: number[];
}

/** 一枚玉环在最优方案里的选择：自己转开哪一处锁扣（edge 为 adj 下标，-1 表示不自转锁扣、只等邻环），以及覆盖它（和玉簪）的最少步路线 */
interface PlanOption {
  edge: number;
  mask: number;
  cost: number;
  endGap: number;
  moves: number[];
}

export function dirBetween(levelRings: ReadonlyArray<{ r: number; c: number }>, a: number, b: number): number {
  const ringA = levelRings[a];
  const ringB = levelRings[b];
  const dr = ringB.r - ringA.r;
  const dc = ringB.c - ringA.c;
  for (let d = 0; d < 4; d += 1) {
    if (DIR_VEC[d][0] === dr && DIR_VEC[d][1] === dc) return d;
  }
  return -1;
}

export function prepare(level: LevelDef): Prepared {
  const rings: PreparedRing[] = level.rings.map((ring) => ({
    r: ring.r,
    c: ring.c,
    type: ring.type === RING_MAIN ? RING_MAIN : RING_JADE,
    gap: typeof ring.gap === 'number' ? ring.gap : 0,
    pin: typeof ring.pin === 'number' ? ring.pin : -1,
    color: typeof ring.color === 'number' ? ring.color : 1,
    pinStyle: typeof ring.pinStyle === 'string' ? ring.pinStyle : undefined,
    pinColor: typeof ring.pinColor === 'number' ? ring.pinColor : undefined,
    pinTilt: typeof ring.pinTilt === 'number' ? ring.pinTilt : undefined,
    shape: typeof ring.shape === 'string' ? ring.shape : undefined,
    x: typeof ring.x === 'number' ? ring.x : undefined,
    y: typeof ring.y === 'number' ? ring.y : undefined,
    gapOffset: typeof ring.gapOffset === 'number' ? ring.gapOffset : undefined,
    pinOffset: typeof ring.pinOffset === 'number' ? ring.pinOffset : undefined,
    pinLen: typeof ring.pinLen === 'number' ? ring.pinLen : undefined,
    pinInner: typeof ring.pinInner === 'number' ? ring.pinInner : undefined,
    pinCollar: typeof ring.pinCollar === 'number' ? ring.pinCollar : undefined,
    pinBend: typeof ring.pinBend === 'number' ? ring.pinBend : undefined,
    pinCuff: typeof ring.pinCuff === 'boolean' ? ring.pinCuff : undefined,
  }));
  const adj: AdjEdge[][] = rings.map(() => []);
  const lockMode: LockMode = level.lockMode === 'channelAxis' ? 'channelAxis' : 'legacy';
  if (lockMode === 'channelAxis' && Array.isArray(level.locks)) {
    level.locks.forEach((lock) => {
      const a = lock.a;
      if (!rings[a]) return;
      if (lock.kind === 'channel') {
        const dir = typeof lock.dir === 'number' ? lock.dir : -1;
        if (dir < 0 || dir > 3) return;
        adj[a].push({
          j: -1,
          dir,
          kind: 'channel',
          isChannel: true,
          color: typeof lock.color === 'number' ? lock.color : undefined,
        });
        return;
      }
      const b = typeof lock.b === 'number' ? lock.b : -1;
      if (!rings[b] || b === a) return;
      const explicitA = typeof lock.dirA === 'number' && Number.isInteger(lock.dirA) && lock.dirA >= 0 && lock.dirA <= 3;
      const explicitB = typeof lock.dirB === 'number' && Number.isInteger(lock.dirB) && lock.dirB >= 0 && lock.dirB <= 3;
      const ab = explicitA ? (lock.dirA as number) : dirBetween(rings, a, b);
      const ba = explicitB ? (lock.dirB as number) : dirBetween(rings, b, a);
      if (ab < 0 || ba < 0) return;
      if (lock.kind === 'channelAxisChannel') {
        adj[a].push({ j: b, dir: ab, kind: 'channelAxisChannel', isChannel: true });
        adj[b].push({ j: a, dir: ba, kind: 'channelAxisChannel', isChannel: true });
      } else {
        const channelA = lock.channel !== 1;
        adj[a].push({ j: b, dir: ab, kind: 'channelAxis', isChannel: channelA });
        adj[b].push({ j: a, dir: ba, kind: 'channelAxis', isChannel: !channelA });
      }
    });
  } else {
    (level.edges || []).forEach((edge) => {
      const a = edge[0];
      const b = edge[1];
      if (!rings[a] || !rings[b]) return;
      const ab = dirBetween(rings, a, b);
      const ba = dirBetween(rings, b, a);
      if (ab < 0 || ba < 0) return;
      adj[a].push({ j: b, dir: ab, kind: 'legacy', isChannel: true });
      adj[b].push({ j: a, dir: ba, kind: 'legacy', isChannel: true });
    });
  }
  const looseRods: LevelLooseRodDef[] = [];
  if (Array.isArray(level.looseRods)) {
    level.looseRods.forEach((rod) => {
      if (!rod || typeof rod.x !== 'number' || typeof rod.y !== 'number') return;
      if (!Number.isFinite(rod.x) || !Number.isFinite(rod.y)) return;
      looseRods.push({
        x: rod.x,
        y: rod.y,
        radius: typeof rod.radius === 'number' && Number.isFinite(rod.radius) ? rod.radius : undefined,
        start: typeof rod.start === 'number' && Number.isFinite(rod.start) ? rod.start : undefined,
        end: typeof rod.end === 'number' && Number.isFinite(rod.end) ? rod.end : undefined,
        cuffAngle: typeof rod.cuffAngle === 'number' && Number.isFinite(rod.cuffAngle) ? rod.cuffAngle : undefined,
        color: typeof rod.color === 'number' && Number.isFinite(rod.color) ? rod.color : undefined,
        style: typeof rod.style === 'string' ? rod.style : undefined,
      });
    });
  }
  return {
    id: level.id,
    rows: level.rows,
    cols: level.cols,
    par: level.par,
    tipKey: level.tipKey || 'buckle',
    chapter: level.chapter || 0,
    lockMode,
    rings,
    adj,
    jadeIds: rings.map((ring, i) => (ring.type === RING_JADE ? i : -1)).filter((i) => i >= 0),
    mainIds: rings.map((ring, i) => (ring.type === RING_MAIN ? i : -1)).filter((i) => i >= 0),
    looseRods,
  };
}

export function createState(prepared: Prepared): GameState {
  const state: GameState = {
    gaps: prepared.rings.map((ring) => (ring.type === RING_JADE ? ring.gap : -1)),
    alive: prepared.rings.map(() => true),
    released: prepared.adj.map((list) => list.map(() => false)),
    pinReleased: prepared.rings.map((ring) => ring.pin < 0),
    moves: 0,
    boosterUsed: 0,
  };
  // 开局缺口就已经朝向某处锁扣 / 玉簪的，这一端开局即算松开
  prepared.jadeIds.forEach((i) => unlockAtGap(prepared, state, i));
  return state;
}

export function cloneState(state: GameState): GameState {
  return {
    gaps: state.gaps.slice(),
    alive: state.alive.slice(),
    released: state.released.map((row) => row.slice()),
    pinReleased: state.pinReleased.slice(),
    moves: state.moves,
    boosterUsed: state.boosterUsed,
  };
}

export function aliveCount(prepared: Prepared, state: GameState): number {
  let count = 0;
  for (let i = 0; i < prepared.rings.length; i += 1) {
    if (state.alive[i]) count += 1;
  }
  return count;
}

/** 第 j 枚玉环的邻接表里，指向第 i 枚玉环的那一项下标 */
function backIndex(prepared: Prepared, j: number, i: number): number {
  const list = prepared.adj[j];
  for (let t = 0; t < list.length; t += 1) {
    if (list[t].j === i) return t;
  }
  return -1;
}

/** R64/R65/R67：通道侧普通玉环是否仍被多把存活轴侧锁（至少一把在存活闭合环/菱形框轴上）抱住 */
export function channelAxisHeldByMain(prepared: Prepared, state: GameState, i: number): boolean {
  if (prepared.lockMode !== 'channelAxis') return false;
  const ring = prepared.rings[i];
  if (!ring || ring.type !== RING_JADE || !state.alive[i]) return false;
  const list = prepared.adj[i];
  // R64/R67：只有仍被 >=2 把存活轴侧锁扣抱住（含至少一把存活闭合环/菱形框轴上的通道侧锁）的多锁通道环才等待闭合环；
  // 另一把锁的轴侧环已消除（只剩闭合环这一把活锁）时按单锁通道环正常转开脱落（如 #20 转开 20-26 即消）。
  let liveLocks = 0;
  let heldByMain = false;
  for (let k = 0; k < list.length; k += 1) {
    const edge = list[k];
    if (edge.j < 0 || !state.alive[edge.j]) continue;
    liveLocks += 1;
    if (edge.kind === 'channelAxis' && edge.isChannel && prepared.rings[edge.j].type === RING_MAIN) heldByMain = true;
  }
  return liveLocks >= 2 && heldByMain;
}

/** R68：通道侧玉环 i 的第 k 处通道+轴锁是否在存活闭合环/菱形轴抱住期间保持锁闭
 *  （轴侧必须是自身还挂有通道锁端的活跃玉环，如 #33 的 33-34；被动叶环 #19 无通道锁不受影响） */
export function channelAxisGatedByMain(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  if (prepared.lockMode !== 'channelAxis') return false;
  const list = prepared.adj[i];
  const edge = list && list[k];
  if (!edge || edge.kind !== 'channelAxis' || !edge.isChannel) return false;
  const j = edge.j;
  if (j < 0 || prepared.rings[j].type !== RING_JADE) return false;
  if (!prepared.adj[j].some((e) => e.isChannel)) return false;
  return channelAxisHeldByMain(prepared, state, i);
}

/** 通道/轴模式下：第 i 枚玉环是否被某处仍生效的锁扣固定在轴侧（不能拖动旋转） */
export function isRingBlocked(prepared: Prepared, state: GameState, i: number): boolean {
  if (prepared.lockMode !== 'channelAxis') return false;
  const ring = prepared.rings[i];
  if (!ring || !state.alive[i]) return false;
  if (ring.type === RING_MAIN) return true;
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    const edge = list[k];
    if (edge.kind !== 'channelAxis' || edge.isChannel) continue;
    if (!state.released[i][k]) return true;
    // R65：轴侧锁扣的通道端虽已松开，但通道侧伙伴仍被存活闭合环 / 菱形框抱住（R64 条件）时，
    // 轴侧玉环继续被该锁固定、不可转动（例如第 3 关 #33 在 #26 未消除前不能转动）。
    if (edge.j >= 0 && state.alive[edge.j] && channelAxisHeldByMain(prepared, state, edge.j)) return true;
  }
  return false;
}

/**
 * 第 i 枚玉环身上还有几处未松开的锁扣
 */
export function openClipCount(prepared: Prepared, state: GameState, i: number): number {
  const rel = state.released[i] || [];
  let count = 0;
  for (let k = 0; k < prepared.adj[i].length; k += 1) {
    if (!rel[k]) count += 1;
  }
  return count;
}

/**
 * A2 顺序规则：第 i 枚玉环若仍有未松开的「通道+轴+通道」锁端，本环的「通道+轴」通道侧锁
 * 就不能先松开（必须先松开双通道锁、再松开通道+轴锁，否则下锁先松会让环提前脱落）。
 * 供 unlockAtGap 与 JadeRings 的瞄准 / 吸附候选共用。
 */
export function channelAxisBlockedByDoubleChannel(prepared: Prepared, state: GameState, i: number): boolean {
  const list = prepared.adj[i];
  for (let t = 0; t < list.length; t += 1) {
    if (list[t].kind === 'channelAxisChannel' && !state.released[i][t]) return true;
  }
  return false;
}

/**
 * 结算第 i 枚玉环的缺口：玉环只有在身上只剩最后一处未松开的锁扣时，缺口转到它的方向才能把这一处转开
 * （被两处以上锁扣夹住的玉环怎么转都松不开）；玉簪在缺口转到簪头方向时松开。
 */
function unlockAtGap(prepared: Prepared, state: GameState, i: number): void {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE || !state.alive[i]) return;
  const gap = state.gaps[i];
  const list = prepared.adj[i];
  if (prepared.lockMode === 'channelAxis') {
    // 通道/轴：通道端缺口转到锁扣方向即从这处锁扣脱离；
    // 通道+轴的通道侧脱离后，轴侧同时解锁（不再夹着轴侧玉环）。
    //   A2 顺序：本环还有未松开的双通道锁端时，通道侧不能先松（要先上后下，否则环提前脱落）；
    //   双通道锁未松时通道侧缺口对准不改变任何状态（不置位、不解锁轴侧、不递归、不锁存）。
    // 通道+轴+通道（双通道）：两端是各自独立的通道箍——
    //   两环缺口同时对着锁扣（各自方向）时两端一起松开并递归结算另一端；
    //   仅本端对准时：若另一端仍存活且是可对准的开口普通环，本环须等其余锁端与玉簪都已松开（本环只剩这一处）才让本端脱离，
    //   否则不改变任何状态（不锁存、无残余），锁外观仍完整实色；
    //   若另一端已脱落 / 是闭合环 / 主环（不能参与双端同时对准），本环缺口转到本端方向即松开本端并锁存（本环可能仍被其它锁夹住，
    //   但这一端已松开，后续其它锁松开时可正常脱落，锁在两端都不再夹着时消失）。
    for (let k = 0; k < list.length; k += 1) {
      const edge = list[k];
      if (!edge.isChannel || state.released[i][k] || edge.dir !== gap) continue;
      if (edge.kind === 'channelAxisChannel') {
        const j = edge.j;
        const back = j >= 0 ? backIndex(prepared, j, i) : -1;
        // 两端同时对准：两端一起松开
        if (
          j >= 0 &&
          back >= 0 &&
          state.alive[j] &&
          prepared.adj[j][back].kind === 'channelAxisChannel' &&
          state.gaps[j] === prepared.adj[j][back].dir
        ) {
          state.released[i][k] = true;
          state.released[j][back] = true;
          unlockAtGap(prepared, state, j);
          continue;
        }
        // 仅本端对准：另一端可参与双端对准时须等本环其余锁端与玉簪都已松开；
        // 另一端已脱落/是闭合环/主环时本端对准即可松开本端
        const partnerCanAlign =
          j >= 0 &&
          back >= 0 &&
          state.alive[j] &&
          prepared.adj[j][back].kind === 'channelAxisChannel' &&
          prepared.rings[j].type === RING_JADE &&
          prepared.rings[j].gap >= 0;
        let othersClear = ring.pin < 0 || state.pinReleased[i];
        for (let t = 0; t < list.length; t += 1) {
          if (t !== k && !state.released[i][t]) {
            othersClear = false;
            break;
          }
        }
        if (othersClear || !partnerCanAlign) state.released[i][k] = true;
        continue;
      }
      // A2：本环仍有未松的双通道锁端时，「通道+轴」通道侧缺口对准也不松（下锁须等上锁先松）；
      // 单通道锁（channel）不受此限制，照旧无条件释放。
      if (edge.kind === 'channelAxis' && channelAxisBlockedByDoubleChannel(prepared, state, i)) continue;
      // R68：闭合环/菱形轴存活期间，通往活跃轴侧玉环的通道端保持锁闭（不置 released、不递归松轴侧）
      if (channelAxisGatedByMain(prepared, state, i, k)) continue;
      state.released[i][k] = true;
      if (edge.kind === 'channelAxis' && edge.j >= 0) {
        const back = backIndex(prepared, edge.j, i);
        if (back >= 0) {
          state.released[edge.j][back] = true;
          if (state.alive[edge.j]) unlockAtGap(prepared, state, edge.j);
        }
      }
    }
    if (ring.pin >= 0 && ring.pin === gap) state.pinReleased[i] = true;
    return;
  }
  let last = -1;
  let unopened = 0;
  for (let k = 0; k < list.length; k += 1) {
    if (!state.released[i][k]) {
      unopened += 1;
      last = k;
    }
  }
  if (unopened === 1 && list[last].dir === gap) state.released[i][last] = true;
  if (ring.pin >= 0 && ring.pin === gap) state.pinReleased[i] = true;
}

/**
 * 第 i 枚玉环在 adj[i][k] 这处锁扣上的那一端是否还被夹着：玉环存活，并且这一端没有松开。
 * 红色主环不能转动，只要还在盘上就一直被夹着（连主环的锁扣要等主环结算时才消失）。
 */
export function endGrips(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  if (!state.alive[i]) return false;
  if (prepared.rings[i].type === RING_MAIN) return true;
  return !state.released[i][k];
}

/**
 * 第 i 枚玉环第 k 处锁扣是否已经消失：卡扣没有独立生命周期，只要还夹着一端玉环就留在盘上
 * （那一端银箍实色，已松开的另一端银箍变淡）；两端都不再夹着玉环时立即消失——
 * 相连玉环脱落时另一端会顺势松开，所以玉环一脱落，与它相连的锁扣（连主环的、以及双通道锁除外）随之消失；
 * 双通道锁（channelAxisChannel）两端各自独立，一端脱落后锁仍夹在另一端环上，直到另一端也松开/脱落才消失；
 * 两端都靠转动松开（玉环因玉簪未松开而留在盘上）时锁扣同样消失。
 */
export function lockGone(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  if (endGrips(prepared, state, i, k)) return false;
  const j = prepared.adj[i][k].j;
  if (j < 0) return true;
  const back = backIndex(prepared, j, i);
  return back < 0 || !endGrips(prepared, state, j, back);
}

/**
 * 一枚玉环脱落时：夹在它身上的各处锁扣都松开它这一端；除双通道锁（channelAxisChannel）外，
 * 夹在邻环身上的那一端也顺势松开（邻环的卡扣数减一；这处锁扣两端都不再夹着玉环，随即消失）。
 * 双通道锁两端是各自独立的通道箍：环脱落后锁仍留在邻环身上（邻环那一端保持未松开），
 * 要等邻环自己把缺口对准本端方向、脱落或被消除时才松开。无论哪种锁型，邻环若因此只剩最后一处锁扣
 * 且缺口正对着它，立即结算连锁脱落；消除双通道锁时仍按存活邻环当前缺口结算（已对准则按 latch 松开邻端）。
 * byHammer = true（“消除”道具拿走玉环）时，双通道锁（channelAxisChannel）完整留在盘上：
 * 不把被消除这一端标成已松开、不松开邻端、不改写被消除端状态；但对存活邻环仍调用 unlockAtGap
 * 按当前缺口结算——邻环缺口已正对本端方向时按 latch 松开邻环这一端（此时本环已死，partnerCanAlign=false），
 * 后续由 hammer 的 resolve 决定是否连锁/脱落；其余锁型（channelAxis / channel / legacy）
 * 仍按自然脱落的规则松开两端并结算邻环。
 */
function detachRing(prepared: Prepared, state: GameState, i: number, byHammer = false): void {
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    const edge = list[k];
    if (byHammer && edge.kind === 'channelAxisChannel') {
      // 双通道锁整锁留盘：不置 released[i][k] / 邻端 released[j][back]，但存活邻环仍按当前缺口结算 latch
      if (edge.j >= 0 && state.alive[edge.j]) unlockAtGap(prepared, state, edge.j);
      continue;
    }
    state.released[i][k] = true;
    const j = edge.j;
    if (j < 0) continue;
    const back = backIndex(prepared, j, i);
    if (back >= 0 && edge.kind !== 'channelAxisChannel') state.released[j][back] = true;
    if (state.alive[j]) unlockAtGap(prepared, state, j);
  }
  state.pinReleased[i] = true;
}

/**
 * R76：legacy 主环 i 的所有相邻环是否都已死亡 / 消失（adj 非空且不含 j<0 的通道单锁）。
 * 供 resolve 的孤立主环消除与 JadeRings.loadSession 的存档校验共用同一口径。
 */
export function legacyMainNeighborsGone(prepared: Prepared, state: GameState, i: number): boolean {
  if (prepared.lockMode === 'channelAxis') return false;
  const ring = prepared.rings[i];
  if (!ring || ring.type !== RING_MAIN) return false;
  const list = prepared.adj[i];
  if (!list || list.length === 0) return false;
  for (let k = 0; k < list.length; k += 1) {
    const j = list[k].j;
    if (j < 0 || state.alive[j]) return false;
  }
  return true;
}

/** R76：legacy 存活主环是否已孤立（相邻环全消失），可随残锁自行消除 */
export function isLegacyMainIsolated(prepared: Prepared, state: GameState, i: number): boolean {
  return state.alive[i] && legacyMainNeighborsGone(prepared, state, i);
}

/** R76：定向清除 legacy 孤立主环，返回被清除的主环索引；供 resolve 与 loadSession 共用，不触碰普通玉环 */
export function clearIsolatedLegacyMains(prepared: Prepared, state: GameState): number[] {
  if (prepared.lockMode === 'channelAxis') return [];
  const cleared = prepared.mainIds.filter((i) => isLegacyMainIsolated(prepared, state, i));
  cleared.forEach((i) => {
    state.alive[i] = false;
    detachRing(prepared, state, i);
  });
  return cleared;
}

/** 第 i 枚玉环是否已经把自己这一侧所有锁扣端都松开、玉簪也松开（可以脱落）。
 *  channelAxis 关卡里的闭合环 / 菱形框（type === RING_MAIN）自己这一侧锁扣端全部松开时也可自动脱落；
 *  旧关卡（legacy）的主环保持不能自动脱落，要等普通玉环清空后统一解开（R76 起孤立主环由 resolve 单独结算）。 */
export function isRingClear(prepared: Prepared, state: GameState, i: number): boolean {
  const ring = prepared.rings[i];
  if (!state.alive[i]) return false;
  if (ring.type !== RING_JADE) {
    if (prepared.lockMode !== 'channelAxis' || ring.type !== RING_MAIN) return false;
  }
  const rel = state.released[i];
  for (let k = 0; k < rel.length; k += 1) {
    if (!rel[k]) return false;
  }
  if (ring.pin >= 0 && !state.pinReleased[i]) return false;
  // R64：多锁通道侧玉环若还有 channelAxis 锁挂在仍存活的闭合环 / 菱形框（RING_MAIN）轴上，
  // 即使自身 released 已全真也先不脱落，等闭合环先消除（resolve 下一波再让它脱落）；
  // 单锁通道环（如 #24）保持转开即消除；闭合环 / 菱形框自身规则不变。
  if (ring.type === RING_JADE && channelAxisHeldByMain(prepared, state, i)) return false;
  // R65/R66：轴侧普通玉环若仍被一条通道端已松开、但通道侧伙伴被存活闭合环抱住的 channelAxis 锁固定，
  // 且本环自身还挂有通道锁端（如 #33 的 33-34，可主动转动释放其它环）时，继续固定且不能提前脱落；
  // 无自身通道锁端的被动轴侧叶环（如 #19）在锁扣松开后正常消除（R66 回归修复）。
  if (
    ring.type === RING_JADE &&
    isRingBlocked(prepared, state, i) &&
    prepared.adj[i].some((edge) => edge.isChannel)
  ) {
    return false;
  }
  return true;
}

/**
 * 结算自动脱落：凡是自己这一侧锁扣端全部松开、玉簪已松开的普通玉环立即脱落；
 * channelAxis 关卡的闭合环 / 菱形框满足同样条件时也一并脱落（reason: 'free'）。
 * 玉环脱落后松开夹在邻环身上的锁扣端（不再夹着任何玉环的锁扣随之消失），邻环可能因此连锁脱落；
 * 普通玉环清空后主环自动解开（旧关卡的主环逻辑不变；channelAxis 里仍被锁住的闭合元素也走此兜底）。
 * R76：legacy 主环若自己的所有相邻环都已消失，则无需等整盘普通玉环清空，先作为 reason:'main' 波次自行消除。
 */
export function resolve(prepared: Prepared, state: GameState): Wave[] {
  const waves: Wave[] = [];
  let guard = 0;
  while (guard < 64) {
    guard += 1;
    const free: number[] = [];
    for (let k = 0; k < prepared.jadeIds.length; k += 1) {
      const i = prepared.jadeIds[k];
      if (isRingClear(prepared, state, i)) free.push(i);
    }
    if (prepared.lockMode === 'channelAxis') {
      for (let k = 0; k < prepared.mainIds.length; k += 1) {
        const i = prepared.mainIds[k];
        if (isRingClear(prepared, state, i)) free.push(i);
      }
    }
    if (free.length) {
      free.forEach((i) => {
        state.alive[i] = false;
        detachRing(prepared, state, i);
      });
      waves.push({ rings: free, reason: 'free' });
      continue;
    }
    let anyJade = false;
    for (let k = 0; k < prepared.jadeIds.length; k += 1) {
      if (state.alive[prepared.jadeIds[k]]) {
        anyJade = true;
        break;
      }
    }
    if (!anyJade) {
      const mains = prepared.mainIds.filter((i) => state.alive[i]);
      if (mains.length) {
        mains.forEach((i) => {
          state.alive[i] = false;
        });
        waves.push({ rings: mains, reason: 'main' });
      }
    } else {
      // R76：legacy 主环的所有相邻环都已消失时，自身连同残锁一起消除，不再孤零零留在盘上
      const isolatedMains = clearIsolatedLegacyMains(prepared, state);
      if (isolatedMains.length) {
        waves.push({ rings: isolatedMains, reason: 'main' });
        continue;
      }
    }
    break;
  }
  return waves;
}

/**
 * 旧档归一（仅 channelAxis）：把 R43–R46 旧档里「通道+轴通道侧先松、双通道锁未松」的提前状态
 * 恢复成 A2 顺序，再按当前缺口重跑一次结算。返回是否发生了任何状态改变（供调用方回写存档）。
 * 1. 本环仍有未松双通道锁端时，把已提前松开的「通道+轴」通道侧两端一起重置为未松
 *    （轴侧重新被夹住，等待玩家先松上锁、后松下锁）；对端已死 / back 无效的不改，避免锁消失或索引错误。
 * 2. 对所有存活普通环按当前缺口重跑 unlockAtGap（最多两轮，兼容递归副作用）并 resolve 结算脱落；
 *    不改 moves / boosterUsed，released 行结构不变。
 */
export function normalizeChannelState(prepared: Prepared, state: GameState): boolean {
  if (prepared.lockMode !== 'channelAxis') return false;
  let changed = false;
  // 1. A2 顺序迁移：撤销提前松开的通道+轴通道侧
  for (const i of prepared.jadeIds) {
    if (!state.alive[i]) continue;
    const list = prepared.adj[i];
    let hasUnreleasedCac = false;
    for (let t = 0; t < list.length; t += 1) {
      if (list[t].kind === 'channelAxisChannel' && !state.released[i][t]) {
        hasUnreleasedCac = true;
        break;
      }
    }
    if (!hasUnreleasedCac) continue;
    for (let k = 0; k < list.length; k += 1) {
      const edge = list[k];
      if (edge.kind !== 'channelAxis' || !edge.isChannel || !state.released[i][k]) continue;
      const j = edge.j;
      const back = j >= 0 ? backIndex(prepared, j, i) : -1;
      if (j >= 0 && back >= 0 && state.alive[j] && state.released[j][back]) {
        state.released[i][k] = false;
        state.released[j][back] = false;
        changed = true;
      }
    }
  }
  // 1b. R68：闭合环/菱形轴存活时，通道环通往活跃轴侧玉环的通道锁端不得提前松开；旧档已提前置真的两端复位
  for (const i of prepared.jadeIds) {
    if (!state.alive[i] || !channelAxisHeldByMain(prepared, state, i)) continue;
    const list = prepared.adj[i];
    for (let k = 0; k < list.length; k += 1) {
      if (!channelAxisGatedByMain(prepared, state, i, k) || !state.released[i][k]) continue;
      const j = list[k].j;
      const back = j >= 0 ? backIndex(prepared, j, i) : -1;
      state.released[i][k] = false;
      if (j >= 0 && back >= 0 && state.released[j][back]) state.released[j][back] = false;
      changed = true;
    }
  }
  // 2. 按当前缺口重新归一（最多两轮）
  for (let round = 0; round < 2; round += 1) {
    let roundChanged = false;
    for (const i of prepared.jadeIds) {
      if (!state.alive[i]) continue;
      const before = state.released[i].slice();
      const beforePin = state.pinReleased[i];
      unlockAtGap(prepared, state, i);
      if (beforePin !== state.pinReleased[i] || before.some((v, k) => v !== state.released[i][k])) {
        roundChanged = true;
      }
    }
    if (!roundChanged) break;
    changed = true;
  }
  // 3. 结算已满足脱落条件的环
  if (resolve(prepared, state).length) changed = true;
  return changed;
}

/**
 * 转动第 i 枚玉环若干格（steps 正数为顺时针、负数为逆时针，最多实际转 3 格）：
 * 一次拖动只在最终落点结算一次缺口对准（最后一处锁扣转开 / 松开玉簪，中间经过的 90° 不结算）；
 * 本环满足脱落条件时由 resolve 结算脱落波次（含连锁）。拖动一格就是 steps = ±1。
 */
export function turn(prepared: Prepared, state: GameState, i: number, steps: number): TurnResult {
  const ring = prepared.rings[i];
  if (!ring || ring.type !== RING_JADE) {
    return { ok: false, reason: ring && ring.type === RING_MAIN ? 'main' : 'invalid' };
  }
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  if (isRingBlocked(prepared, state, i)) return { ok: false, reason: 'blocked' };
  const dir: 1 | -1 = steps < 0 ? -1 : 1;
  const count = Math.min(3, Math.abs(Math.trunc(steps)));
  const from = state.gaps[i];
  let pos = from;
  let actual = 0;
  for (let s = 0; s < count; s += 1) {
    pos = (pos + dir + 4) % 4;
    state.gaps[i] = pos;
    state.moves += 1;
    actual += 1;
  }
  if (actual > 0) unlockAtGap(prepared, state, i);
  const waves = actual > 0 ? resolve(prepared, state) : [];
  return { ok: true, index: i, from, to: pos, steps: actual, dir, waves };
}

/** 转一格（默认顺时针，dir = -1 为逆时针） */
export function rotate(prepared: Prepared, state: GameState, i: number, dir: 1 | -1 = 1): RotateResult {
  const res = turn(prepared, state, i, dir);
  if (!res.ok) return res;
  return { ok: true, index: i, from: res.from, to: res.to, waves: res.waves };
}

/**
 * “消除”道具：直接拿走一枚普通玉环（不增加步数，但会记入已用道具）。
 * 除双通道锁（channelAxisChannel）外，与它相连的锁扣松开夹在邻环身上的那一端
 * （不再夹着任何玉环的锁扣随之消失，连主环的等主环结算时消失），
 * 邻环可能因此连锁脱落（锁扣少到一处的可以接着转开）。
 * 双通道锁（channelAxisChannel）完整留在盘上（两端银箍 + 锁芯）：被消除的一端保持未松开
 * （不置 released、不松开邻端、不改写被消除端状态）；但若存活邻环的缺口本来就对准本端方向，
 * 会按 latch 松开邻环这一端（本环已死，partnerCanAlign=false），后续 resolve 可能连锁/脱落；
 * 其余情况下幸存环仍被这处锁夹住，直到它把缺口转到
 * 本锁方向松开本端（另一端已死时 latch 松开）、自然脱落或被消除，两端都不再夹着玉环时整锁淡出。
 * 消除只会减少锁扣约束，剩下的局面必然仍有解
 * （每个存活叶子玉环至多只剩一处未松开锁扣，转过去就能脱落），不会造成死局。
 */
export function hammer(prepared: Prepared, state: GameState, i: number): HammerResult {
  const ring = prepared.rings[i];
  if (!ring) return { ok: false, reason: 'invalid' };
  if (ring.type === RING_MAIN) return { ok: false, reason: 'main' };
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  state.alive[i] = false;
  state.boosterUsed += 1;
  detachRing(prepared, state, i, true);
  const waves: Wave[] = [{ rings: [i], reason: 'hammer' }];
  waves.push(...resolve(prepared, state));
  return { ok: true, index: i, waves };
}

/* ==================== 最优步数求解（森林树形 DP：每处锁扣由一端玉环自己转开，每环至多自转一处） ==================== */

/**
 * 一枚玉环从当前缺口出发、最多转 3 个 90°（正为顺时针、负为逆时针）能到达的方向访问集。
 * 方向访问集用 4 位掩码表示；保留所有不被支配的选项（步数更少且访问集更大的选项支配它）。
 */
function ringOptions(gap: number): RingRoute[] {
  const best = new Map<number, RingRoute>();
  const walk = (pos: number, mask: number, moves: number[]): void => {
    const cost = moves.length;
    const prev = best.get(mask);
    if (!prev || cost < prev.cost) {
      best.set(mask, { mask, cost, endGap: pos, moves: moves.slice() });
    }
    if (cost >= 3) return;
    for (const d of [1, -1]) {
      const next = (pos + d + 4) % 4;
      moves.push(d);
      walk(next, mask | (1 << next), moves);
      moves.pop();
    }
  };
  walk(gap, 1 << gap, []);
  const all = Array.from(best.values());
  return all
    .filter((o) => !all.some((p) => p !== o && p.cost <= o.cost && (p.mask & o.mask) === o.mask))
    .sort((a, b) => a.cost - b.cost || a.mask - b.mask);
}

/** 覆盖 mask（4 位方向）的最少步路线；最多 3 格必能到任一方向 */
function minRoute(list: RingRoute[], mask: number): RingRoute | null {
  for (let t = 0; t < list.length; t += 1) {
    if ((list[t].mask & mask) === mask) return list[t];
  }
  return null;
}

interface OrderedNode {
  pos: number;
  c: number;
  l: number;
  g: number;
  p: number;
  mask: number;
  moves: number[];
}

/**
 * A2 有序最短路线：先访问全部未松的双通道锁（C）方向，再访问未松的「通道+轴」通道侧（L）方向；
 * 玉簪 / 单通道锁（P）方向可在任意时刻覆盖。普通 minRoute（≤3 步）把 C、L 一视同仁，
 * 在 A2 下不再保证可行（需要先上后下、最坏 >3 步），故在 4 向环上做 BFS（最多 8 步）。
 */
function orderedChannelRoute(start: number, cMask: number, lMask: number, pMask: number, gMask = 0): RingRoute | null {
  const key = (pos: number, c: number, l: number, g: number, p: number): string => `${pos},${c},${l},${g},${p}`;
  const initial: OrderedNode = {
    pos: start,
    c: cMask & (1 << start),
    l: cMask === 0 ? lMask & (1 << start) : 0,
    g: 0,
    p: pMask & (1 << start),
    mask: 1 << start,
    moves: [],
  };
  const seen = new Set<string>([key(initial.pos, initial.c, initial.l, initial.g, initial.p)]);
  const queue: OrderedNode[] = [initial];
  let guard = 0;
  while (queue.length && guard < 4096) {
    guard += 1;
    const cur = queue.shift() as OrderedNode;
    if (cur.c === cMask && cur.l === lMask && cur.g === gMask && cur.p === pMask) {
      return { mask: cur.mask, cost: cur.moves.length, endGap: cur.pos, moves: cur.moves.slice() };
    }
    if (cur.moves.length >= 8) continue;
    for (const d of [1, -1]) {
      const pos = (cur.pos + d + 4) % 4;
      const c = cur.c | (cMask & (1 << pos));
      const p = cur.p | (pMask & (1 << pos));
      // 只有本环双通道锁全部访问到之后，才允许释放并计入通道+轴的通道侧方向
      const l = c === cMask ? cur.l | (lMask & (1 << pos)) : cur.l;
      // R68：闭合环/菱形轴存活期间保持锁闭的通道+轴方向，须在 c 与 l 都覆盖之后才计入
      const g = c === cMask && l === lMask ? cur.g | (gMask & (1 << pos)) : cur.g;
      const k = key(pos, c, l, g, p);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ pos, c, l, g, p, mask: cur.mask | (1 << pos), moves: [...cur.moves, d] });
    }
  }
  return null;
}

/**
 * 通道/轴模式的最优方案：
 * - 轴侧玉环被仍生效的「通道+轴」锁扣固定，不能转，但轴端本身不要求缺口对准；
 *   通道侧玉环必须把缺口转到该锁扣方向才能脱离，脱离后轴侧同时解锁。
 * - 「通道」单锁只要求对应玉环把缺口转到通道方向；不影响其它环。
 * - 「通道+轴+通道」两端都是通道，两端各自可独立脱离：两端都存活时两枚环的路线都要覆盖各自锁扣方向
 *   （任一端先对准后，只要其余锁扣/玉簪已松开即可先脱落，锁仍留在另一端环上；另一端之后仍需覆盖本端方向
 *   或脱落/被消除才能让锁消失；两端同时对准则两端一起松开）。若另一端已脱落 / 是闭合环 / 主环，
 *   本端缺口对准即松开本端（锁存，本环仍可能被其它锁夹住），求解器把该方向作为普通过需覆盖方向即可，不再视为无解。
 * - 玉簪 / 杆件照旧要求对应玉环把缺口转到簪头方向。
 * - 每个开口玉环的代价 = 从当前缺口出发覆盖上述必须方向的最少步路线（4 方向 4 位掩码，最多 3 步）。
 * - A2 顺序：同一环同时有未松的双通道锁（C）与「通道+轴」通道侧锁（L）时，必须先覆盖全部 C 方向、
 *   再覆盖 L 方向（下锁不能先于上锁松开，否则环提前脱落）；这类环改用有序 BFS 路线（最多 8 步），
 *   其余环继续走 minRoute（≤3 步）不变。
 */
function computeChannelPlan(prepared: Prepared, state: GameState): Plan {
  const rings = prepared.rings;
  const n = rings.length;
  const taps = new Array<number>(n).fill(0);
  const targets = new Array<number>(n).fill(-1);
  const routes: number[][] = rings.map(() => []);
  const aliveJade = prepared.jadeIds.filter((i) => state.alive[i]);
  if (!aliveJade.length) return { ok: true, cost: 0, taps, targets, order: [], routes };
  const fail = (): Plan => ({ ok: false, cost: Infinity, taps, targets, order: [], routes });

  const baseMask = new Array<number>(n).fill(0);
  const cMasks = new Array<number>(n).fill(0);
  const lMasks = new Array<number>(n).fill(0);
  const gMasks = new Array<number>(n).fill(0);
  const freeMasks = new Array<number>(n).fill(0);
  const costTables: RingRoute[][] = rings.map(() => []);
  for (const i of aliveJade) {
    const ring = rings[i];
    if (ring.pin >= 0 && !state.pinReleased[i]) {
      baseMask[i] |= 1 << ring.pin;
      freeMasks[i] |= 1 << ring.pin;
    }
    costTables[i] = ringOptions(state.gaps[i]);
  }
  for (const i of prepared.mainIds) {
    if (!state.alive[i]) continue;
    const ring = rings[i];
    if (ring.pin >= 0 && !state.pinReleased[i]) return fail();
    const list = prepared.adj[i];
    for (let k = 0; k < list.length; k += 1) {
      if (state.released[i][k]) continue;
      const edge = list[k];
      if (edge.kind === 'channelAxis' && edge.isChannel) return fail();
      if (edge.kind === 'channel') return fail();
      // 双通道锁连主环/闭合环的一端不要求主环转动：相连开口环自己覆盖方向后可脱离，锁留在闭合环上
    }
  }
  for (const i of aliveJade) {
    const list = prepared.adj[i];
    for (let k = 0; k < list.length; k += 1) {
      if (state.released[i][k]) continue;
      const edge = list[k];
      if (edge.kind === 'channelAxis') {
        if (edge.isChannel) {
          baseMask[i] |= 1 << edge.dir;
          if (channelAxisGatedByMain(prepared, state, i, k)) gMasks[i] |= 1 << edge.dir;
          else lMasks[i] |= 1 << edge.dir;
        }
      } else if (edge.kind === 'channel') {
        baseMask[i] |= 1 << edge.dir;
        freeMasks[i] |= 1 << edge.dir;
      } else if (edge.kind === 'channelAxisChannel') {
        baseMask[i] |= 1 << edge.dir;
        cMasks[i] |= 1 << edge.dir;
      }
    }
  }

  let total = 0;
  const chosen: Array<RingRoute | null> = new Array<RingRoute | null>(n).fill(null);
  for (const i of aliveJade) {
    const route =
      (cMasks[i] && lMasks[i]) || gMasks[i]
        ? orderedChannelRoute(state.gaps[i], cMasks[i], lMasks[i], freeMasks[i], gMasks[i])
        : minRoute(costTables[i], baseMask[i]);
    if (!route) return fail();
    total += route.cost;
    chosen[i] = route;
  }

  for (const i of aliveJade) {
    const route = chosen[i] as RingRoute;
    taps[i] = route.cost;
    if (route.cost > 0) {
      targets[i] = route.endGap;
      routes[i] = route.moves.slice();
    } else {
      targets[i] = state.gaps[i];
      routes[i] = [];
    }
  }
  const order = aliveJade.filter((i) => taps[i] > 0).sort((a, b) => taps[a] - taps[b] || a - b);
  return { ok: true, cost: total, taps, targets, order, routes };
}

/**
 * 当前局面的最优方案：
 * - 一枚玉环只能自己转开它身上“最后一处”锁扣（被两处以上锁扣夹住时怎么转都松不开），
 *   所以每处仍然两端都活着的锁扣，必须由其中一端玉环自己转开；每枚玉环至多自转一处；
 * - 其余锁扣靠邻环脱落时顺势松开（任一端脱落即松开）；
 * - 一枚玉环的代价 = 覆盖“它自转的那处锁扣方向 + 尚未松开的玉簪方向”的最少步路线；
 *   不自转锁扣的普通玉环代价 = 只转到玉簪方向（没有玉簪则为 0，等邻环都脱落时自己脱落）；
 * - 主环不能转动，只能由邻环转开连向它的锁扣；
 * - 关卡连线图是森林，用树形 DP 为每条边选自转的一端（两端都行时取总代价小者），精确求最少总步数。
 */
function computePlan(prepared: Prepared, state: GameState): Plan {
  if (prepared.lockMode === 'channelAxis') return computeChannelPlan(prepared, state);
  const rings = prepared.rings;
  const n = rings.length;
  const taps = new Array<number>(n).fill(0);
  const targets = new Array<number>(n).fill(-1);
  const routes: number[][] = rings.map(() => []);
  const aliveJade = prepared.jadeIds.filter((i) => state.alive[i]);
  if (!aliveJade.length) return { ok: true, cost: 0, taps, targets, order: [], routes };
  const fail = (): Plan => ({ ok: false, cost: Infinity, taps, targets, order: [], routes });

  // 每个存活节点（普通玉环 / 主环）的可选方案：不自转锁扣，或自转某一处未松开的锁扣
  const opts: PlanOption[][] = rings.map(() => []);
  for (const i of aliveJade) {
    const ring = rings[i];
    const list = ringOptions(state.gaps[i]);
    const pinMask = ring.pin >= 0 && !state.pinReleased[i] ? 1 << ring.pin : 0;
    const own: PlanOption[] = [];
    const none = minRoute(list, pinMask);
    if (!none) return fail();
    own.push({ edge: -1, mask: pinMask, cost: none.cost, endGap: none.endGap, moves: none.moves });
    for (let k = 0; k < prepared.adj[i].length; k += 1) {
      if (state.released[i][k]) continue;
      const mask = pinMask | (1 << prepared.adj[i][k].dir);
      const opt = minRoute(list, mask);
      if (!opt) return fail();
      own.push({ edge: k, mask, cost: opt.cost, endGap: opt.endGap, moves: opt.moves });
    }
    opts[i] = own;
  }
  for (const i of prepared.mainIds) {
    if (state.alive[i]) opts[i] = [{ edge: -1, mask: 0, cost: 0, endGap: -1, moves: [] }];
  }

  const visited = new Array<boolean>(n).fill(false);
  const chosen: Array<PlanOption | null> = new Array<PlanOption | null>(n).fill(null);
  let total = 0;

  for (let s = 0; s < n; s += 1) {
    if (!state.alive[s] || visited[s]) continue;
    // 取一棵存活树（关卡连线图是森林，去掉脱落节点后仍是森林）
    const order: number[] = [];
    const parent = new Map<number, number>();
    const stack: number[] = [s];
    visited[s] = true;
    parent.set(s, -1);
    while (stack.length) {
      const u = stack.pop() as number;
      order.push(u);
      const list = prepared.adj[u];
      for (let k = 0; k < list.length; k += 1) {
        const v = list[k].j;
        if (!state.alive[v] || visited[v]) continue;
        visited[v] = true;
        parent.set(v, u);
        stack.push(v);
      }
    }
    const children = new Map<number, number[]>();
    order.forEach((u) => children.set(u, []));
    order.forEach((u) => {
      const p = parent.get(u) as number;
      if (p >= 0) (children.get(p) as number[]).push(u);
    });
    const covers = (u: number, opt: PlanOption, k: number): boolean =>
      !!state.released[u][k] || opt.edge === k;
    const dp = new Map<number, number[]>();
    for (let idx = order.length - 1; idx >= 0; idx -= 1) {
      const u = order[idx];
      const listU = opts[u];
      const costs = new Array<number>(listU.length).fill(0);
      const uAdj = prepared.adj[u];
      const kids = children.get(u) as number[];
      for (let oi = 0; oi < listU.length; oi += 1) {
        let sum = listU[oi].cost;
        for (let c = 0; c < kids.length; c += 1) {
          const v = kids[c];
          const ku = uAdj.findIndex((e) => e.j === v);
          const kv = prepared.adj[v].findIndex((e) => e.j === u);
          const listV = opts[v];
          const dpV = dp.get(v) as number[];
          const covU = covers(u, listU[oi], ku);
          let best = Infinity;
          for (let vi = 0; vi < listV.length; vi += 1) {
            const covV = covers(v, listV[vi], kv);
            if ((covU || covV) && dpV[vi] < best) best = dpV[vi];
          }
          sum += best;
        }
        costs[oi] = sum;
      }
      dp.set(u, costs);
    }
    const dpRoot = dp.get(s) as number[];
    let rootBest = 0;
    for (let oi = 1; oi < dpRoot.length; oi += 1) {
      if (dpRoot[oi] < dpRoot[rootBest]) rootBest = oi;
    }
    if (!Number.isFinite(dpRoot[rootBest])) return fail();
    chosen[s] = opts[s][rootBest];
    total += opts[s][rootBest].cost;
    const queue: number[] = [s];
    for (let qi = 0; qi < queue.length; qi += 1) {
      const u = queue[qi];
      const ou = chosen[u] as PlanOption;
      const kids = children.get(u) as number[];
      const uAdj = prepared.adj[u];
      for (let c = 0; c < kids.length; c += 1) {
        const v = kids[c];
        const ku = uAdj.findIndex((e) => e.j === v);
        const kv = prepared.adj[v].findIndex((e) => e.j === u);
        const listV = opts[v];
        const dpV = dp.get(v) as number[];
        const covU = covers(u, ou, ku);
        let best = -1;
        for (let vi = 0; vi < listV.length; vi += 1) {
          const covV = covers(v, listV[vi], kv);
          if (!covU && !covV) continue;
          if (best < 0 || dpV[vi] < dpV[best]) best = vi;
        }
        if (best < 0 || !Number.isFinite(dpV[best])) return fail();
        chosen[v] = listV[best];
        total += listV[best].cost;
        queue.push(v);
      }
    }
  }

  for (const i of aliveJade) {
    const opt = chosen[i];
    if (!opt) return fail();
    taps[i] = opt.cost;
    if (opt.cost > 0) {
      targets[i] = opt.endGap;
      routes[i] = opt.moves.slice();
    } else {
      targets[i] = state.gaps[i];
      routes[i] = [];
    }
  }
  const order = aliveJade.filter((i) => taps[i] > 0).sort((a, b) => taps[a] - taps[b] || a - b);
  return { ok: true, cost: total, taps, targets, order, routes };
}

/** 当前局面离通关最少还差多少步 */
export function remainingCost(prepared: Prepared, state: GameState): number {
  return computePlan(prepared, state).cost;
}

/** 求解当前局面：返回最少步数与最优方案里每枚玉环的转动次数 */
export function solve(prepared: Prepared, state: GameState): SolvePlan {
  const plan = computePlan(prepared, state);
  return { ok: plan.ok, cost: plan.cost, order: plan.order, targets: plan.targets };
}

/** 第 i 枚玉环在最优方案里还要转几次（不需要转或已脱落时返回 null） */
export function ringNeed(prepared: Prepared, state: GameState, i: number): RingNeed | null {
  if (prepared.rings[i].type !== RING_JADE || !state.alive[i]) return null;
  const plan = computePlan(prepared, state);
  const t = plan.taps[i] || 0;
  if (!t) return null;
  const target = plan.targets[i];
  return { index: i, taps: t, dirs: [], lastDir: target >= 0 ? target : (state.gaps[i] + t) % 4 };
}

/**
 * 下一步提示：被两处以上锁扣夹住的玉环现在怎么转都没反应，所以只从“现在就能转开”的走法里挑——
 * 枚举每枚存活玉环顺 / 逆时针转 1–3 格，模拟之后重算剩余最少步数，
 * 取「本次步数 + 之后剩余」等于当前最优步数（走在最优路上）的走法里步数最少的
 * （同为最优时优先转完这枚玉环就脱落的走法），告诉玩家转哪枚、往哪转几下。
 * 可选 accept 回调（index, dir, steps）：返回 false 的候选走法会被跳过（如旋转路径被锁扣碰撞挡住）。
 * 不传 accept 时行为与旧版完全一致。
 */
export function getHint(
  prepared: Prepared,
  state: GameState,
  accept?: (index: number, dir: 1 | -1, steps: number) => boolean,
): Hint | null {
  const before = computePlan(prepared, state);
  if (!before.ok || before.cost <= 0) return null;
  let best: { index: number; dir: 1 | -1; steps: number; target: number; selfFree: number } | null = null;
  for (const i of prepared.jadeIds) {
    if (!state.alive[i]) continue;
    for (const dir of [1, -1] as const) {
      for (let mag = 1; mag <= 3; mag += 1) {
        const test = cloneState(state);
        const res = turn(prepared, test, i, dir * mag);
        if (!res.ok || res.steps === 0) continue;
        const total = res.steps + remainingCost(prepared, test);
        if (total !== before.cost) continue;
        if (accept && !accept(i, dir, res.steps)) continue;
        // 同为最优时，优先“转完这枚玉环就脱落”的走法（玩家照做马上见效），再比步数
        const selfFree = res.waves.some((w) => w.rings.includes(i)) ? 0 : 100;
        const score = selfFree + res.steps;
        const target = test.gaps[i];
        const bestScore = best ? best.selfFree + best.steps : Infinity;
        const isG = prepared.rings[i].shape === 'g' ? 1 : 0;
        const bestIsG = best ? (prepared.rings[best.index].shape === 'g' ? 1 : 0) : 0;
        if (
          !best ||
          score < bestScore ||
          (score === bestScore && (isG < bestIsG || (isG === bestIsG && i < best.index)))
        ) {
          best = { index: i, dir, steps: res.steps, target, selfFree };
        }
        break; // 同方向只保留最短的最优转动
      }
    }
  }
  if (!best) return null;
  return {
    index: best.index,
    targetGap: best.target,
    taps: best.steps,
    dir: best.dir,
    remainingCost: before.cost,
    order: before.order,
  };
}

/** 本关开局的最优步数 */
export function parMoves(prepared: Prepared): number {
  const state = createState(prepared);
  resolve(prepared, state);
  return computePlan(prepared, state).cost;
}

export function isSolved(prepared: Prepared, state: GameState): boolean {
  for (let i = 0; i < prepared.rings.length; i += 1) {
    if (state.alive[i]) return false;
  }
  return true;
}

export function twoStarLimit(prepared: Prepared, par: number): number {
  return par + Math.max(2, Math.ceil(prepared.rings.length * 0.25));
}

export function computeStars(prepared: Prepared, state: GameState, par: number): number {
  if (state.moves <= par && state.boosterUsed === 0) return 3;
  if (state.moves <= twoStarLimit(prepared, par)) return 2;
  return 1;
}
