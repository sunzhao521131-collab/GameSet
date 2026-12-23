/**
 * 棋盘数据与生成算法（纯逻辑，不碰 DOM）。
 *
 * 棋盘是一张 cols × rows 的格子网，每支「箭头」占据一串正交相连的格子：
 * 最后一个格子是头部，`dir` 是它要去的方向。
 *
 * 判定规则只有一条：**头部正前方沿 `dir` 到边界的那条线（lane）上没有别的箭头**。
 * 这是玩家唯一能读出来的信息——头朝哪、头前面通不通。
 * 身体不用管：滑出时身体会沿自己原来的轨道被一节节拖出去（蛇形），
 * 只会走到自己刚离开的格子，不会去撞旁边的箭头；所以「身体平移会撞」不该算阻挡。
 * 之前按刚性平移判定，会出现「头部前方明明空着、却因为尾巴翘出去撞到旁边那支而判错」，
 * 玩家看不出来，只觉得自己点对了却被扣心。
 *
 * 生成用「反向放置」保证有解：
 * 依次放置第 1、2、…、N 支，放第 i 支时棋盘上只有 1…i-1 支，而它自己的 lane 必须畅通。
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

/**
 * 关卡参数曲线：第 1 关是「新手关」，第 2 关起难度跳档，第 3 关起越往后箭头越密。
 *
 * 第 1 关：13×17、约 36 支短箭头（最长 4 格），开局约 2/3 的箭头都能直接走，
 * 依赖链只有两三层——不用细想、随手点也不容易卡住，先把「头朝哪、前面通不通」教会。
 * 第 2 关：一步上到 17×24 的满盘，约 42 支、单支最长 7 格，开局只有约 1/3 能动、
 * 依赖链 4–5 层，需要顺着「谁挡谁」往回推。
 * 第 3 关起：沿用 17×24 满盘，但把箭头做短以塞进更多支（参考原版越往后越密）：
 * 第 3–4 关单支最长 5 格，第 5 关起 4 格，实际约 60–80 支（多数 65–75）；
 * 选盘保证中途最少可动 ≥2、开局可动占比 ≤50%、依赖链 ≥3 层。
 * 生成器放不下这么多时会更早停手，pieceCount 只是上限。
 */
export function levelSpec(level: number): LevelSpec {
  if (level <= 1) {
    return { cols: 13, rows: 17, pieceCount: 36, maxLength: 4, timeLimit: 0 };
  }
  if (level === 2) {
    return { cols: 17, rows: 24, pieceCount: 92, maxLength: 7, timeLimit: 0 };
  }
  // 第 3 关起箭头更短、同盘容纳更多支（密度曲线，参考原版越往后越密）：
  // 第 3–4 关单支最长 5 格、第 5 关起 4 格，408 格盘面从约 60 支铺到约 70 支。
  const maxLength = level <= 4 ? 5 : 4;
  return { cols: 17, rows: 24, pieceCount: 92, maxLength, timeLimit: 0 };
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

/**
 * 依赖链深度：沿着「挡住我的那支」一直往上追，最多追几层。
 * 开局就能走的箭头深度为 0；深度越大，玩家越需要顺着「谁挡谁」往回推。
 * 可解盘的依赖关系不可能成环，guard 只是防御异常输入。
 */
export function dependencyDepth(board: Board): number {
  const count = board.pieces.length;
  const memo = new Int16Array(count).fill(-1);
  const depthOf = (index: number, guard: number): number => {
    if (memo[index] >= 0) return memo[index];
    if (guard > count) return 0;
    const cell = blockingCell(board, board.pieces[index]);
    const next = cell < 0 ? -1 : board.occupied[cell];
    const depth = next < 0 || next === index ? 0 : 1 + depthOf(next, guard + 1);
    memo[index] = depth;
    return depth;
  };
  let max = 0;
  for (let index = 0; index < count; index++) max = Math.max(max, depthOf(index, 0));
  return max;
}

export function generateBoard(level: number): Board {
  const spec = levelSpec(level);
  const seed = levelSeed(level);
  return level <= 1 ? generateEasyBoard(spec, seed) : generateHardBoard(level, spec, seed);
}

/**
 * 第 1 关：从候选盘里挑「开局可动占比最高、依赖链浅、且过程中不会只剩一条路」的盘。
 * 目标约 60% 以上开局可动、依赖深度 ≤ 3、最少同时可动 ≥ 2。
 */
function generateEasyBoard(spec: LevelSpec, seed: number): Board {
  let best: Board | null = null;
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 24; attempt++) {
    const board = buildBoard(spec, seed + attempt * 7919);
    const profile = peelProfile(board);
    if (!profile.solvable) continue;
    const opening = countRemovable(board);
    const ratio = opening / Math.max(1, board.pieces.length);
    const depth = dependencyDepth(board);
    if (board.pieces.length >= spec.pieceCount - 2 && ratio >= 0.6 && depth <= 3 && profile.minRemovable >= 2) {
      return board;
    }
    // 兜底：可动占比越高越好；其次支数够、依赖浅、中途不卡死
    const score =
      ratio * 100 +
      Math.min(board.pieces.length, spec.pieceCount) * 0.3 -
      depth * 1.2 +
      Math.min(profile.minRemovable, 4) * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = board;
    }
  }
  return best ?? buildBoard(spec, seed);
}

/**
 * 第 2 关起：从候选盘里挑「开局可动占比低、依赖链深、支数足、中途不会只剩一条路」的盘。
 * 候选 32 个；硬指标里可动占比权重最高，其次才是依赖深度与支数，
 * 所以每一关都会尽量拿到这一关规格下最难的盘面。
 */
function generateHardBoard(level: number, spec: LevelSpec, seed: number): Board {
  if (level === 2) {
    // 第 2 关：保留「难度跳档」的原版手感（17×24 满盘、7 格长蛇、开局约 1/3 可动）。
    const depthWant = 4;
    let bestFair: Board | null = null;
    let bestFairScore = -Infinity;
    let bestAny: Board | null = null;
    let bestAnyScore = -Infinity;
    for (let attempt = 0; attempt < 32; attempt++) {
      const board = buildBoard(spec, seed + attempt * 7919);
      const profile = peelProfile(board);
      if (!profile.solvable) continue;
      const opening = countRemovable(board);
      const ratio = opening / Math.max(1, board.pieces.length);
      const depth = dependencyDepth(board);
      const fair = profile.minRemovable >= 2 && board.pieces.length >= 38;
      if (fair && board.pieces.length >= 40 && ratio <= 0.38 && depth >= depthWant) return board;
      const score = -ratio * 200 + Math.min(depth, 8) * 1.0 + Math.min(board.pieces.length, 46) * 0.25;
      if (fair && score > bestFairScore) {
        bestFairScore = score;
        bestFair = board;
      }
      if (score > bestAnyScore) {
        bestAnyScore = score;
        bestAny = board;
      }
    }
    return bestFair ?? bestAny ?? buildBoard(spec, seed);
  }

  // 第 3 关起：在 17×24 盘上塞进更多支（单支更短），从 32 个候选里挑
  // 「支数多、铺得满、开局可动占比不过半、依赖链不浅、中途不会只剩一条路」的盘。
  // 支数是主目标（密度曲线）；副目标依次是填充率，并对可动占比设上限避免太送。
  let bestFair: Board | null = null;
  let bestFairScore = -Infinity;
  let bestAny: Board | null = null;
  let bestAnyScore = -Infinity;
  for (let attempt = 0; attempt < 32; attempt++) {
    const board = buildBoard(spec, seed + attempt * 7919);
    const profile = peelProfile(board);
    if (!profile.solvable) continue;
    const count = board.pieces.length;
    let cells = 0;
    for (const piece of board.pieces) cells += piece.cells.length;
    const fill = cells / (board.cols * board.rows);
    const ratio = countRemovable(board) / Math.max(1, count);
    const depth = dependencyDepth(board);
    const safe = profile.minRemovable >= 2;
    const fair = safe && ratio <= 0.5 && depth >= 3;
    const score =
      Math.min(count, 90) +
      fill * 30 -
      ratio * 40 +
      Math.min(depth, 6) * 0.8;
    if (fair && score > bestFairScore) {
      bestFairScore = score;
      bestFair = board;
    }
    if (safe && score > bestAnyScore) {
      bestAnyScore = score;
      bestAny = board;
    }
  }
  // 32 个候选里没有「全程可动 ≥2」的公平盘时，多找几轮兜底，别退回可能只剩一条路的盘
  if (!bestFair) {
    for (let attempt = 32; attempt < 96; attempt++) {
      const board = buildBoard(spec, seed + attempt * 7919);
      const profile = peelProfile(board);
      if (!profile.solvable || profile.minRemovable < 2) continue;
      const count = board.pieces.length;
      let cells = 0;
      for (const piece of board.pieces) cells += piece.cells.length;
      const ratio = countRemovable(board) / Math.max(1, count);
      const score =
        Math.min(count, 90) +
        (cells / (board.cols * board.rows)) * 30 -
        ratio * 40 +
        Math.min(dependencyDepth(board), 6) * 0.8;
      if (score > bestAnyScore) {
        bestAnyScore = score;
        bestAny = board;
      }
    }
  }
  return bestFair ?? bestAny ?? buildBoard(spec, seed);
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
    // 放这一支的过程中棋盘不变，四个方向的候选头部算一次就够（之前每次尝试都重算，慢 10 倍）
    const headsByDir: number[][] = [0, 1, 2, 3].map((dir) => collectHeads(occupied, cols, rows, dir as Dir));
    for (let attempt = 0; attempt < 160; attempt++) {
      const dir = Math.floor(random() * 4) as Dir;
      const heads = headsByDir[dir];
      if (heads.length === 0) continue;
      // 偏向前半段：让靠外的格子先被用掉，盘面更均匀
      const head = heads[Math.floor(random() * heads.length)];
      const cells = growBody(occupied, cols, rows, head, dir, spec.maxLength, random);
      if (cells.length < minLength) continue;
      // 身体的格子全部落在头部后方（growBody 保证），所以放下去之后这条 lane 仍然是空的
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

/** 挡住这支箭头的格子（没有则返回 -1）：只看头部正前方那条 lane 上第一个别人的格子 */
export function blockingCell(board: Board, piece: Piece): number {
  const [dx, dy] = DIR_VECTORS[piece.dir];
  let x = (piece.cells[piece.cells.length - 1] % board.cols) + dx;
  let y = Math.floor(piece.cells[piece.cells.length - 1] / board.cols) + dy;
  while (x >= 0 && x < board.cols && y >= 0 && y < board.rows) {
    const index = y * board.cols + x;
    const owner = board.occupied[index];
    if (owner >= 0 && board.pieces[owner] !== piece) return index;
    x += dx;
    y += dy;
  }
  return -1;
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
