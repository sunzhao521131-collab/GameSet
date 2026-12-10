/**
 * 棋盘数据与生成算法（纯逻辑，不碰 DOM）。
 *
 * 棋盘是一张 cols × rows 的格子网，每支「箭头」占据一串正交相连的格子：
 * 最后一个格子是头部，`dir` 是它要去的方向。整支箭头是刚性平移的，
 * 所以判定规则是：**这支箭头的每一个格子，沿 dir 到边界的那条直线都不能有别的箭头**。
 * 头在最前面，所以实际看的是「整支箭头的行进通道」。
 *
 * 生成用「反向放置」保证有解：
 * 依次放置第 1、2、…、N 支，放第 i 支时棋盘上只有 1…i-1 支，而它自己的通道必须畅通。
 * 于是移除顺序 N→1 恒成立：第 i 支被移除时，当初挡住它的那些（1…i-1）已经先走了。
 */

/** 0 上、1 右、2 下、3 左 */
export type Dir = 0 | 1 | 2 | 3;

/** 每个方向在格子坐标里的增量 */
export const DIR_VECTORS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export interface Piece {
  readonly id: number;
  /** 格子下标，头部在最后 */
  readonly cells: number[];
  readonly dir: Dir;
  /** 调色板下标 */
  readonly color: number;
  /** 被点错标成「卡住」 */
  blocked: boolean;
}

export interface Board {
  readonly cols: number;
  readonly rows: number;
  pieces: Piece[];
  /** 每格属于哪支箭头（pieces 的下标），-1 表示空 */
  readonly occupied: Int16Array;
}

export interface LevelSpec {
  readonly cols: number;
  readonly rows: number;
  readonly pieceCount: number;
  readonly maxLength: number;
  /** 秒 */
  readonly timeLimit: number;
}

/** 关卡参数曲线：列 / 行 / 箭头数 / 单支长度随关卡增长，倒计时按箭头数给足 */
export function levelSpec(level: number): LevelSpec {
  const cols = Math.min(10, 7 + Math.floor(level / 4));
  const rows = Math.min(16, 11 + Math.floor(level / 3));
  // 生成器放不下这么多时会更早停手，这里只是上限
  const pieceCount = Math.max(14, Math.min(14 + level * 2, Math.floor((cols * rows) / 2.4)));
  const maxLength = Math.min(6, 4 + Math.floor(level / 6));
  const timeLimit = 0;
  return { cols, rows, pieceCount, maxLength, timeLimit };
}

/** 同一关号永远同一盘：用关卡号算出种子 */
export function levelSeed(level: number): number {
  let hash = 0x9e3779b9 ^ (level * 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2545f491);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** 32 位种子随机数（mulberry32），同种子结果完全一致 */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 每关倒计时：按实际箭头数给，够用又不至于无限磨 */
export function timeLimitFor(board: Board): number {
  return Math.max(150, board.pieces.length * 8);
}

export function generateBoard(level: number): Board {
  const spec = levelSpec(level);
  const seed = levelSeed(level);
  // 前几关要「随时有好几支能动」，否则新手一上来就卡住
  const wantEasy = level <= 4;
  let best: Board | null = null;
  let bestScore = -1;
  for (let attempt = 0; attempt < 8; attempt++) {
    const board = buildBoard(spec, seed + attempt * 7919);
    const profile = peelProfile(board);
    if (!profile.solvable) continue;
    const opening = countRemovable(board);
    const score = Math.min(opening, 6) * 10 + Math.min(profile.minRemovable, 4);
    if (score > bestScore) {
      bestScore = score;
      best = board;
    }
    if (wantEasy ? opening >= 4 && profile.minRemovable >= 2 : opening >= 3) return board;
  }
  return best ?? buildBoard(spec, seed);
}

function buildBoard(spec: LevelSpec, seed: number): Board {
  const { cols, rows } = spec;
  const random = createRandom(seed);
  const occupied = new Int16Array(cols * rows).fill(-1);
  const pieces: Piece[] = [];
  const minLength = 2;

  for (let placed = 0; placed < spec.pieceCount; placed++) {
    let best: number[] | null = null;
    let bestDir: Dir = 0;
    for (let attempt = 0; attempt < 160; attempt++) {
      const dir = Math.floor(random() * 4) as Dir;
      const heads = collectHeads(occupied, cols, rows, dir);
      if (heads.length === 0) continue;
      // 偏向前半段：让靠外的格子先被用掉，盘面更均匀
      const head = heads[Math.floor(random() * heads.length)];
      const cells = growBody(occupied, cols, rows, head, dir, spec.maxLength, random);
      if (cells.length < minLength) continue;
      if (!tubeClear(occupied, cols, rows, cells, dir)) continue;
      if (!best || cells.length > best.length) {
        best = cells;
        bestDir = dir;
      }
      if (cells.length >= spec.maxLength) break;
    }
    if (!best) break;

    const piece: Piece = {
      id: pieces.length,
      cells: best,
      dir: bestDir,
      color: pieces.length % 8,
      blocked: false,
    };
    for (const cell of piece.cells) occupied[cell] = pieces.length;
    pieces.push(piece);
  }

  return { cols, rows, pieces, occupied };
}

/** 所有「自己空着、且头部正前方全空」的格子，可以作为候选头部 */
function collectHeads(occupied: Int16Array, cols: number, rows: number, dir: Dir): number[] {
  const heads: number[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = y * cols + x;
      if (occupied[cell] >= 0) continue;
      if (laneClear(occupied, cols, rows, x, y, dir)) heads.push(cell);
    }
  }
  return heads;
}

/** 从 (x, y) 沿 dir 到边界是否全空（不含起点） */
function laneClear(occupied: Int16Array, cols: number, rows: number, x: number, y: number, dir: Dir): boolean {
  const [dx, dy] = DIR_VECTORS[dir];
  for (let cx = x + dx, cy = y + dy; cx >= 0 && cx < cols && cy >= 0 && cy < rows; cx += dx, cy += dy) {
    if (occupied[cy * cols + cx] >= 0) return false;
  }
  return true;
}

/** 整支箭头沿 dir 扫过去，通道里不能有别的箭头（放置前调用，own 还没写进 occupied） */
function tubeClear(occupied: Int16Array, cols: number, rows: number, cells: number[], dir: Dir): boolean {
  const [dx, dy] = DIR_VECTORS[dir];
  for (const cell of cells) {
    let x = (cell % cols) + dx;
    let y = Math.floor(cell / cols) + dy;
    while (x >= 0 && x < cols && y >= 0 && y < rows) {
      if (occupied[y * cols + x] >= 0) return false;
      x += dx;
      y += dy;
    }
  }
  return true;
}

/** 从头部往回长身体：只能走空格，且投影不能超过头部（保证头在正前方） */
function growBody(
  occupied: Int16Array,
  cols: number,
  rows: number,
  head: number,
  dir: Dir,
  maxLength: number,
  random: () => number,
): number[] {
  const [dx, dy] = DIR_VECTORS[dir];
  const hx = head % cols;
  const hy = Math.floor(head / cols);
  const headProjection = hx * dx + hy * dy;
  const cells = [head];
  const used = new Set<number>([head]);
  let cx = hx;
  let cy = hy;
  let lastDir = -1;

  const target = 2 + Math.floor(random() * Math.max(1, maxLength - 1));
  while (cells.length < target) {
    const options: { cell: number; dir: number; weight: number }[] = [];
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIR_VECTORS[d][0];
      const ny = cy + DIR_VECTORS[d][1];
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const cell = ny * cols + nx;
      if (occupied[cell] >= 0 || used.has(cell)) continue;
      // 身体必须严格落在头部后方（同一行/列也不行），头才会凸出来，方向一眼可辨
      if (nx * dx + ny * dy >= headProjection) continue;
      // 直行偏好：让箭头多出长直线，少出锯齿
      options.push({ cell, dir: d, weight: d === lastDir ? 4 : 1 });
    }
    if (options.length === 0) break;
    const total = options.reduce((sum, item) => sum + item.weight, 0);
    let roll = random() * total;
    let picked = options[0];
    for (const option of options) {
      roll -= option.weight;
      if (roll <= 0) {
        picked = option;
        break;
      }
    }
    cells.push(picked.cell);
    used.add(picked.cell);
    lastDir = picked.dir;
    cx = picked.cell % cols;
    cy = Math.floor(picked.cell / cols);
    if (random() < 0.12) break;
  }
  // 生成时是从头往尾长的，返回前倒过来：约定「头部在最后」，
  // 画箭头、飘分、拖影都按这个约定取 cells[length - 1]
  return cells.reverse();
}

/** 挡住这支箭头的格子（没有则返回 -1）：整支箭头沿 dir 的通道里第一个别人的格子 */
export function blockingCell(board: Board, piece: Piece): number {
  const [dx, dy] = DIR_VECTORS[piece.dir];
  let first = -1;
  for (const cell of piece.cells) {
    let x = (cell % board.cols) + dx;
    let y = Math.floor(cell / board.cols) + dy;
    while (x >= 0 && x < board.cols && y >= 0 && y < board.rows) {
      const index = y * board.cols + x;
      const owner = board.occupied[index];
      if (owner >= 0 && board.pieces[owner] !== piece) {
        if (first < 0 || index < first) first = index;
      }
      x += dx;
      y += dy;
    }
  }
  return first;
}

/** 这支箭头现在能不能移出 */
export function isRemovable(board: Board, piece: Piece): boolean {
  return blockingCell(board, piece) < 0;
}

export function countRemovable(board: Board): number {
  let count = 0;
  for (const piece of board.pieces) if (isRemovable(board, piece)) count += 1;
  return count;
}

/** 滑出棋盘要走多少格（用于动画时长与距离） */
export function exitSteps(board: Board, piece: Piece): number {
  const [dx, dy] = DIR_VECTORS[piece.dir];
  let steps = 0;
  const limit = board.cols + board.rows + 8;
  while (steps < limit) {
    let inside = false;
    for (const cell of piece.cells) {
      const x = (cell % board.cols) + dx * (steps + 1);
      const y = Math.floor(cell / board.cols) + dy * (steps + 1);
      if (x >= 0 && x < board.cols && y >= 0 && y < board.rows) {
        inside = true;
        break;
      }
    }
    steps += 1;
    if (!inside) break;
  }
  return steps;
}

/** 从棋盘上移除一支箭头；occupied 里存的是下标，删完要重新编号 */
export function removePiece(board: Board, piece: Piece): void {
  for (const cell of piece.cells) {
    if (board.occupied[cell] >= 0 && board.pieces[board.occupied[cell]] === piece) board.occupied[cell] = -1;
  }
  board.pieces = board.pieces.filter((item) => item !== piece);
  for (let index = 0; index < board.pieces.length; index++) {
    for (const cell of board.pieces[index].cells) board.occupied[cell] = index;
  }
}

/** 命中测试：先看格子，再给半格容错，手指不用点得很准 */
export function pieceAt(board: Board, x: number, y: number, tolerance: number): Piece | null {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx >= 0 && cx < board.cols && cy >= 0 && cy < board.rows) {
    const owner = board.occupied[cy * board.cols + cx];
    if (owner >= 0) return board.pieces[owner] ?? null;
  }
  let best: Piece | null = null;
  let bestDistance = tolerance;
  for (const piece of board.pieces) {
    for (const cell of piece.cells) {
      const px = (cell % board.cols) + 0.5;
      const py = Math.floor(cell / board.cols) + 0.5;
      const distance = Math.hypot(px - x, py - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = piece;
      }
    }
  }
  return best;
}

/** 铺完一盘后清掉「卡住」标记：能动了就恢复本色 */
export function refreshBlocked(board: Board): void {
  for (const piece of board.pieces) {
    if (piece.blocked && isRemovable(board, piece)) piece.blocked = false;
  }
}

/** 贪心剥离的过程指标：是否可解、过程中最少同时有几支能动 */
export function peelProfile(board: Board): { solvable: boolean; minRemovable: number } {
  const clone: Board = {
    cols: board.cols,
    rows: board.rows,
    pieces: board.pieces.map((piece) => ({ ...piece, cells: [...piece.cells] })),
    occupied: Int16Array.from(board.occupied),
  };
  let guard = clone.pieces.length + 1;
  let minRemovable = clone.pieces.length;
  while (clone.pieces.length > 0 && guard-- > 0) {
    if (clone.pieces.length > 1) minRemovable = Math.min(minRemovable, countRemovable(clone));
    const next = clone.pieces.find((piece) => isRemovable(clone, piece));
    if (!next) return { solvable: false, minRemovable: 0 };
    removePiece(clone, next);
  }
  return { solvable: clone.pieces.length === 0, minRemovable };
}

/** 自检用：能把整盘清空才算有解 */
export function isSolvable(board: Board): boolean {
  return peelProfile(board).solvable;
}
