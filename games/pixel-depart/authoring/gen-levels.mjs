// 生成 60 关（3 章 × 20 关）：按图案颜色计数精确分配车容量，并构造一条
// 只用普通车位、零道具、零回退的通关解（满足 V-05 精确覆盖与 V-07 可解）。
// v2.7：新增「看气泡贪心玩家」模拟（bubbleSim）与「只点列首 + 自动选位」可解校验（autoCanSolve）——
// 关卡按 PLAN 的 trap 标记筛选：
//   trap=0 友好关：用贪心顺序，看气泡挑“可上 N 人”最多的列就能通关；
//   trap=1 陷阱关：把车队随机洗牌后筛选，看气泡贪心会在走过 ≥30% 车队后堵死，
//                  但存在零道具通关解（必须看后几步 / 先喂在停车 / 留空位）；
//   trap=2 不限。
// 运行：node games/pixel-depart/authoring/gen-levels.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCore } from './core-bundle.mjs';

const R = await loadCore('rules');
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..');
const picDir = join(gameDir, 'data', 'pictures');
const outDir = join(gameDir, 'data', 'levels');

// [关卡, 图案, 普通车位, 奖励车位, 车队目标数, 双色车数, 大巴数, 关卡名, trap]
// v2.7：图案放大到 22×24–34×36、每幅 5–8 色后，每幅图的人数从 250–450 升到 350–815，
// 车队目标数随图案体量上调（第 1 章 12–22 辆 / 第 2 章 20–26 辆 / 第 3 章 26–31 辆）。
export const PLAN = [
  // 第 1 章 暖车出发：暮光车库（E：22×24–26×28，5–7 色）
  [1, 'rice_ball', 3, false, 12, 0, 0, '第一辆车', 0],
  [2, 'rice_ball', 4, true, 13, 0, 0, '第一张图鉴', 0],
  [3, 'sprout', 4, false, 14, 0, 0, '选对入口', 0],
  [4, 'sprout', 4, false, 15, 0, 0, '等一等再发车', 0],
  [5, 'rocket', 4, false, 18, 0, 0, '消除笔', 0],
  [6, 'rocket', 4, false, 19, 0, 0, '换一换顺序', 0],
  [7, 'rice_ball', 3, false, 18, 0, 0, '第一个陷阱', 1],
  [8, 'cat_face', 4, false, 18, 0, 0, '先开哪把锁', 1],
  [9, 'sprout', 4, false, 16, 0, 0, '留一个空位', 0],
  [10, 'cat_face', 4, true, 19, 0, 0, '第一章小考', 1],
  [11, 'rocket', 4, false, 20, 0, 0, '弯弯的小路', 0],
  [12, 'rice_ball', 4, false, 15, 0, 0, '排队上车', 0],
  [13, 'sprout', 4, false, 17, 0, 0, '两个入口', 0],
  [14, 'cat_face', 4, false, 20, 0, 0, '花猫出场', 1],
  [15, 'rocket', 4, true, 21, 0, 0, '像素小站', 0],
  [16, 'rice_ball', 4, false, 16, 0, 0, '稳稳发车', 0],
  [17, 'cat_face', 4, false, 21, 0, 0, '墨色海洋', 1],
  [18, 'sprout', 4, false, 18, 0, 0, '火苗跳动', 0],
  [19, 'rocket', 4, false, 21, 0, 0, '留后路', 0],
  [20, 'cat_face', 4, true, 22, 0, 0, '暖车出发', 1],
  // 第 2 章 并线停车：糖果车站（M：28×30–30×32，6 色）
  [21, 'lighthouse', 4, true, 21, 0, 0, '灯塔亮起', 0],
  [22, 'lighthouse', 4, true, 22, 1, 0, '双色接驳', 0],
  [23, 'lighthouse', 4, true, 22, 1, 0, '中间那条线', 1],
  [24, 'tram', 4, true, 23, 1, 0, '海浪与汽笛', 0],
  [25, 'tram', 4, true, 24, 1, 0, '叮当进站', 0],
  [26, 'lighthouse', 4, true, 23, 2, 0, '窗里的光', 1],
  [27, 'tram', 4, true, 24, 2, 0, '糖果站台', 0],
  [28, 'tram', 3, true, 23, 1, 0, '半满的等待', 1],
  [29, 'penguin', 3, true, 21, 1, 0, '企鹅排队', 1],
  [30, 'penguin', 4, true, 22, 1, 0, '双色小考', 1],
  [31, 'penguin', 4, true, 22, 1, 1, '大车来了', 0],
  [32, 'penguin', 4, true, 23, 1, 1, '企鹅的背心', 1],
  [33, 'cake', 3, true, 22, 1, 1, '两层奶油', 1],
  [34, 'cake', 4, true, 22, 1, 1, '奶油夹心', 0],
  [35, 'penguin', 4, true, 23, 2, 1, '大车小车', 1],
  [36, 'cake', 4, true, 23, 1, 1, '草莓点缀', 0],
  [37, 'tram', 4, true, 25, 2, 1, '双色混编', 1],
  [38, 'cake', 4, true, 24, 1, 2, '站台高峰', 1],
  [39, 'cake', 4, true, 24, 2, 2, '先红后青', 1],
  [40, 'cake', 4, true, 25, 2, 2, '并线停车', 1],
  // 第 3 章 霓虹夜行：霓虹夜市（H：32×34–34×36，7–8 色）
  [41, 'fox', 4, true, 27, 1, 1, '狐狸围巾', 0],
  [42, 'fox', 4, true, 28, 1, 2, '尾巴打结', 1],
  [43, 'fox', 4, true, 28, 2, 1, '霓虹起步', 0],
  [44, 'fox', 4, true, 29, 2, 2, '夜市的灯', 1],
  [45, 'fox', 4, true, 30, 2, 2, '先开路再发车', 1],
  [46, 'submarine', 4, true, 29, 1, 2, '潜望镜', 0],
  [47, 'submarine', 4, true, 31, 2, 2, '深海舷窗', 1],
  [48, 'submarine', 4, true, 30, 2, 2, '海面气泡', 1],
  [49, 'whale', 4, true, 28, 1, 2, '黄色潜艇', 1],
  [50, 'whale', 4, true, 27, 2, 2, '海底隧道', 1],
  [51, 'whale', 4, true, 28, 2, 2, '鲸鱼喷水', 1],
  [52, 'whale', 4, true, 30, 3, 2, '蓝色浪花', 0],
  [53, 'submarine', 4, true, 31, 2, 3, '一车接一车', 1],
  [54, 'whale', 4, true, 30, 3, 2, '夜航信号', 1],
  [55, 'fox', 4, true, 30, 2, 2, '花灯初上', 1],
  [56, 'lantern', 4, true, 27, 1, 2, '流苏与花结', 0],
  [57, 'lantern', 4, true, 28, 2, 2, '灯下长队', 1],
  [58, 'lantern', 4, true, 30, 2, 3, '霓虹混编', 1],
  [59, 'lantern', 4, true, 28, 2, 2, '深夜收车', 1],
  [60, 'lantern', 4, true, 29, 3, 3, '霓虹夜行', 1],
];

export function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function loadPicture(id) {
  return JSON.parse(readFileSync(join(picDir, `${id}.json`), 'utf8'));
}

function pictureCounts(pic) {
  const counts = {};
  for (const row of pic.cells) for (const ch of row) if (ch !== '.') counts[ch] = (counts[ch] ?? 0) + 1;
  return counts;
}

/** 从底行敞口推导可选入口（相邻 2 列、至少覆盖 1 个初始非墨底行格），返回全部互不重叠的组合 */
export function gateCombos(pic, need) {
  const opens = new Set();
  const bottom = pic.cells[pic.h - 1];
  for (let x = 0; x < pic.w; x += 1) {
    const ch = bottom[x];
    if (ch !== '.' && ch !== 'K' && pic.palette[ch] && pic.palette[ch] !== 'ink') opens.add(x);
  }
  const cand = [];
  for (let c = 0; c < pic.w - 1; c += 1) if (opens.has(c) || opens.has(c + 1)) cand.push(c);
  const combos = [];
  const rec = (i, chosen) => {
    if (chosen.length === need) {
      combos.push(chosen.slice());
      return;
    }
    if (i >= cand.length) return;
    rec(i + 1, chosen);
    const c = cand[i];
    if (chosen.every((a) => c + 1 < a || c > a + 1)) {
      chosen.push(c);
      rec(i + 1, chosen);
      chosen.pop();
    }
  };
  rec(0, []);
  return combos;
}

function partition(n, k, rand) {
  // n 拆成 k 个 [4,36] 整数
  const parts = Array(k).fill(4);
  let rem = n - 4 * k;
  if (rem < 0) return null;
  let guard = 0;
  while (rem > 0 && guard < 100000) {
    guard += 1;
    const idx = Math.floor(rand() * k);
    if (parts[idx] >= 36) continue;
    const add = Math.min(rem, 36 - parts[idx], 1 + Math.floor(rand() * 10));
    parts[idx] += add;
    rem -= add;
  }
  return rem === 0 ? parts : null;
}

export function makeCars(pic, target, doubles, big, rand) {
  const counts = pictureCounts(pic);
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const minK = entries.map(([, n]) => Math.ceil(n / 36));
  const maxK = entries.map(([, n]) => Math.floor(n / 4));
  const minCars = minK.reduce((a, b) => a + b, 0);
  const maxCars = maxK.reduce((a, b) => a + b, 0);
  let want = Math.max(minCars, Math.min(maxCars, target));
  const ks = minK.slice();
  const total = () => ks.reduce((a, b) => a + b, 0);
  // 把剩余名额随机分给还能再拆的颜色
  while (total() < want) {
    const options = [];
    for (let i = 0; i < ks.length; i += 1) if (ks[i] < maxK[i]) options.push(i);
    if (!options.length) break;
    ks[options[Math.floor(rand() * options.length)]] += 1;
  }
  want = total();
  const cars = [];
  entries.forEach(([ch, n], i) => {
    const parts = partition(n, ks[i], rand);
    if (!parts) throw new Error('partition failed');
    for (const cap of parts) cars.push({ ch, cap });
  });
  // 打乱顺序，后面贪心会重排
  for (let i = cars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [cars[i], cars[j]] = [cars[j], cars[i]];
  }
  // 双色车：把两种不同颜色、容量 4–15 的车合并
  let merged = 0;
  for (let d = 0; d < doubles; d += 1) {
    const small = cars.map((c, i) => ({ c, i })).filter(({ c }) => c.cap >= 4 && c.cap <= 15 && !c.merged && !c.removed);
    let done = false;
    for (let a = 0; a < small.length && !done; a += 1) {
      for (let b = a + 1; b < small.length && !done; b += 1) {
        const ca = small[a].c;
        const cb = small[b].c;
        if (ca.ch === cb.ch) continue;
        ca.merged = { with: cb };
        cb.removed = true;
        done = true;
        merged += 1;
      }
    }
  }
  const out = [];
  let qi = 0;
  let bigLeft = big;
  for (const c of cars) {
    if (c.removed) continue;
    if (c.merged) {
      out.push({
        id: `q${String(qi++).padStart(2, '0')}`,
        kind: 'double',
        segments: [
          { color: pic.palette[c.ch], cap: c.cap },
          { color: pic.palette[c.merged.with.ch], cap: c.merged.with.cap },
        ],
      });
    } else {
      const kind = c.cap >= 25 && bigLeft > 0 && rand() < 0.6 ? 'big' : 'normal';
      if (kind === 'big') bigLeft -= 1;
      out.push({ id: `q${String(qi++).padStart(2, '0')}`, kind, color: pic.palette[c.ch], cap: c.cap });
    }
  }
  return out;
}

/** 从候选入口组合里挑一个尽量分散的：相邻入口间距的最小值越大越好，其次总跨度越大越好 */
export function pickCombo(combos, id) {
  const scored = combos
    .map((combo) => {
      let minGap = Infinity;
      for (let i = 1; i < combo.length; i += 1) minGap = Math.min(minGap, combo[i] - combo[i - 1]);
      const span = combo[combo.length - 1] - combo[0];
      return { combo, score: minGap * 100 + span };
    })
    .sort((a, b) => b.score - a.score);
  const top = scored.slice(0, Math.min(8, scored.length));
  return top[(id * 7 + 3) % top.length].combo;
}

export function makeLevelShell(id, chapter, name, pic, gates, normalSlots, bonus) {
  const slots = [];
  for (let i = 0; i < normalSlots; i += 1) slots.push({ id: `s${i}`, kind: 'normal', gate: [gates[i], gates[i] + 1] });
  if (bonus) {
    const g = gates[normalSlots];
    slots.push({ id: `s${normalSlots}`, kind: 'bonus', gate: [g, g + 1] });
  }
  return {
    version: 1,
    id,
    chapter,
    name,
    pictureId: pic.id,
    seed: (id * 7919 + 20261215) >>> 0,
    grid: { w: pic.w, h: pic.h, cells: pic.cells.slice() },
    palette: { ...pic.palette },
    slots,
    queue: [],
    options: { gateMode: 'per_slot', frontSize: 4, refreshMode: 'auto' },
  };
}

/**
 * 贪心构造通关顺序；成功返回排好序的车队。
 * bias>0 时以该概率改选“气泡不是最大”的走法（喂在停车 / 先放半满车），用来构造需要看后几步的陷阱关。
 */
export function greedyOrder(level, cars, rand, opts = {}) {
  const bias = opts.bias ?? 0;
  let run = R.createRun(level, false);
  run.queue = cars.map((c) => ({ ...c }));
  const order = [];
  let guard = 0;
  while (run.queue.length > 0 && guard < 80) {
    guard += 1;
    const before = R.countPersons(run.board);
    const moves = [];
    for (let i = 0; i < run.queue.length; i += 1) {
      const car = run.queue[i];
      const rest = run.queue.filter((_, j) => j !== i);
      for (const slot of level.slots) {
        if (slot.kind !== 'normal') continue;
        const trial = { ...run, queue: [car, ...rest], phase: 'idle', failReason: null };
        const res = R.placeCar(trial, level, 0, slot.id);
        if (!res.ok) continue;
        const removed = before - R.countPersons(res.run.board);
        if (removed <= 0) continue;
        const own = res.events.filter((ev) => ev.type === 'pick' && ev.carId === car.id && ev.segIndex === 0).length;
        moves.push({ i, car, removed, own, run: res.run });
      }
    }
    if (!moves.length) return null;
    let pick = null;
    if (bias > 0 && rand() < bias) {
      // 气泡贪心会选的走法：自己当前段可上人数最多
      let bubble = moves[0];
      for (const m of moves) {
        if (m.own > bubble.own || (m.own === bubble.own && m.removed > bubble.removed)) bubble = m;
      }
      const non = moves.filter((m) => m.own < bubble.own);
      if (non.length) {
        non.sort((a, b) => b.removed - a.removed);
        const pool = non.slice(0, Math.min(3, non.length));
        pick = pool[Math.floor(rand() * pool.length)];
      }
    }
    if (!pick) {
      moves.sort((a, b) => b.removed - a.removed);
      const top = moves.filter((m) => m.removed === moves[0].removed);
      const pool = rand() < 0.72 ? top : moves.slice(0, Math.min(moves.length, 3));
      pick = pool[Math.floor(rand() * pool.length)];
    }
    run = pick.run;
    order.push(pick.car);
  }
  if (run.phase !== 'win') return null;
  // 重新编号 q00..，保证车队 id 连续
  return order.map((car, idx) => ({ ...car, id: `q${String(idx).padStart(2, '0')}` }));
}

/** 模拟“看气泡”的玩家：每步选可上人数气泡最大的列首，车位由 bestSlotFor 自动选 */
export function bubbleSim(level) {
  let run = R.createRun(level, false);
  let steps = 0;
  while (run.phase === 'idle' && steps < 120) {
    const fronts = R.selectableIndices(run.queue, R.frontSize(level));
    if (!fronts.length) break;
    let best = null;
    for (const f of fronts) {
      const t = R.bestSlotFor(run, level, f);
      if (!t) continue;
      if (
        !best
        || t.ownPickups > best.t.ownPickups
        || (t.ownPickups === best.t.ownPickups && t.pickups > best.t.pickups)
        || (t.ownPickups === best.t.ownPickups && t.pickups === best.t.pickups && t.full && !best.t.full)
      ) best = { f, t };
    }
    if (!best) break;
    const res = R.placeCar(run, level, best.f, best.t.slotId);
    if (!res.ok) break;
    run = res.run;
    steps += 1;
  }
  return { win: run.phase === 'win', phase: run.phase, steps, left: R.countPersons(run.board) };
}

/**
 * 线上真实玩法口径的有界 DFS：玩家只能点列首、车位由 bestSlotFor 自动选，
 * 确认存在“只点列首”的零道具通关序列（比 V-07 的 车×位 搜索更严格，可解则 V-07 必然可解）。
 */
export function autoCanSolve(level, budget = 8000) {
  const dead = new Set();
  let nodes = 0;
  const keyOf = (run) => `${run.board.map((row) => row.map((c) => (c === null ? '.' : c[0])).join('')).join('/')}|${run.active.map((c) => `${c.carId}@${c.slotId}:${c.segIndex}:${c.remaining}`).join(',')}|${run.queue.map((c) => c.id).join(',')}`;
  const walk = (run) => {
    if (run.phase === 'win') return true;
    if (run.phase === 'fail') return false;
    const k = keyOf(run);
    if (dead.has(k)) return false;
    nodes += 1;
    if (nodes > budget) return false;
    const moves = [];
    for (const f of R.selectableIndices(run.queue, R.frontSize(level))) {
      const t = R.bestSlotFor(run, level, f);
      if (!t) continue;
      const res = R.placeCar(run, level, f, t.slotId);
      if (!res.ok) continue;
      moves.push({ res, picks: t.ownPickups });
    }
    moves.sort((a, b) => b.picks - a.picks);
    for (const m of moves) {
      if (m.res.run.phase === 'win') return true;
      if (m.res.run.phase === 'fail') continue;
      if (walk(m.res.run)) return true;
      if (nodes > budget) return false;
    }
    dead.add(k);
    return false;
  };
  const solvable = walk(R.createRun(level, false));
  return { solvable, nodes };
}

/** 真实规则下的有界 DFS（车 × 位，与 V-07 同口径）：确认关卡只用普通车位、零道具可解 */
export function canSolve(level, budget = 8000) {
  const dead = new Set();
  let nodes = 0;
  const keyOf = (run) => `${run.board.map((row) => row.map((c) => (c === null ? '.' : c[0])).join('')).join('/')}|${run.active.map((c) => `${c.carId}@${c.slotId}:${c.segIndex}:${c.remaining}`).join(',')}|${run.queue.map((c) => c.id).join(',')}`;
  const walk = (run) => {
    if (run.phase === 'win') return true;
    if (run.phase === 'fail') return false;
    const k = keyOf(run);
    if (dead.has(k)) return false;
    nodes += 1;
    if (nodes > budget) return false;
    const moves = [];
    for (const f of R.selectableIndices(run.queue, R.frontSize(level))) {
      for (const slot of R.emptySlots(run, level)) {
        const res = R.placeCar(run, level, f, slot.id);
        if (!res.ok) continue;
        const picks = res.events.filter((ev) => ev.type === 'pick').length;
        moves.push({ res, picks });
      }
    }
    moves.sort((a, b) => b.picks - a.picks);
    for (const m of moves) {
      if (m.res.run.phase === 'win') return true;
      if (m.res.run.phase === 'fail') continue;
      if (walk(m.res.run)) return true;
      if (nodes > budget) return false;
    }
    dead.add(k);
    return false;
  };
  const solvable = walk(R.createRun(level, false));
  return { solvable, nodes };
}

function shuffleCars(cars, rand) {
  const q = cars.slice();
  for (let i = q.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [q[i], q[j]] = [q[j], q[i]];
  }
  return q.map((c, idx) => ({ ...c, id: `q${String(idx).padStart(2, '0')}` }));
}

export function generateAll({ only = null, maxAttempts = 80, log = console.log } = {}) {
  mkdirSync(outDir, { recursive: true });
  const chapters = { 1: [], 2: [], 3: [] };
  const report = [];
  for (const [id, picId, normalSlots, bonus, target, doubles, big, name, trap] of PLAN) {
    if (only && !only.includes(id)) continue;
    const t0 = Date.now();
    const chapter = Math.ceil(id / 20);
    const pic = loadPicture(picId);
    const need = normalSlots + (bonus ? 1 : 0);
    const combos = gateCombos(pic, need);
    if (!combos.length) throw new Error(`${picId} 没有 ${need} 个互不重叠的敞口入口`);
    const combo = pickCombo(combos, id);
    const level = makeLevelShell(id, chapter, name, pic, combo, normalSlots, bonus);
    // 陷阱关希望“看气泡贪心”在至少走过 30% 车队后才堵死，避免开局两三步就必败的粗暴陷阱
    const minTrapSteps = Math.max(5, Math.floor(target * 0.3));

    let chosen = null;
    let fallbackFail = null;
    let fallbackAny = null;
    let attempts = 0;
    for (let attempt = 0; attempt < maxAttempts && !chosen; attempt += 1) {
      attempts = attempt + 1;
      const rand = mulberry((level.seed + attempt * 2654435761) >>> 0);
      const cars = makeCars(pic, target + doubles, doubles, big, rand);
      if (cars.length > 34) continue;
      // 陷阱关：把车随机洗牌（顺序不再顺着贪心解，气泡贪心会踩坑）；友好关：用贪心顺序
      const order = trap === 1 ? shuffleCars(cars, rand) : greedyOrder(level, cars, rand, { bias: 0 });
      if (!order) continue;
      const cand = { ...level, queue: order };
      const bubble = bubbleSim(cand);
      const qualifies = trap === 1 ? !bubble.win && bubble.steps >= minTrapSteps : trap === 0 ? bubble.win : true;
      if (qualifies) {
        const sol = autoCanSolve(cand, 8000);
        if (sol.solvable) {
          chosen = { queue: order, bubble, attempt: attempts, nodes: sol.nodes };
          break;
        }
        continue;
      }
      // 回退候选：陷阱关优先保留“看气泡贪心撑得最久才堵死”的队列（步数最多），避免退回到开局几步就死的粗暴陷阱
      if (!bubble.win && (!fallbackFail || bubble.steps > fallbackFail.bubble.steps)) fallbackFail = { queue: order, bubble, attempt: attempts };
      if (!fallbackAny) fallbackAny = { queue: order, bubble, attempt: attempts };
    }
    if (!chosen) {
      // 实在找不到满足 trap 标记的候选：优先退回“气泡会堵死但步数较短”的，再退回任意可解候选
      const fb = trap === 1 ? (fallbackFail ?? fallbackAny) : (fallbackAny ?? fallbackFail);
      if (fb) {
        const cand = { ...level, queue: fb.queue };
        const sol = autoCanSolve(cand, 40000);
        if (sol.solvable) chosen = { ...fb, nodes: sol.nodes, fellBack: true };
      }
    }
    if (!chosen) throw new Error(`第 ${id} 关（${picId}）没能构造出可解顺序`);
    level.queue = chosen.queue;
    chapters[chapter].push(level);
    report.push({
      id,
      picId,
      name,
      trap,
      gates: level.slots.map((s) => s.gate.join('')).join('/'),
      cars: chosen.queue.length,
      doubles: chosen.queue.filter((c) => c.kind === 'double').length,
      big: chosen.queue.filter((c) => c.kind === 'big').length,
      attempts,
      bubbleWin: chosen.bubble.win,
      bubbleSteps: chosen.bubble.steps,
      nodes: chosen.nodes,
      fellBack: Boolean(chosen.fellBack),
      ms: Date.now() - t0,
    });
    const r = report[report.length - 1];
    log(
      `${String(r.id).padStart(2)} ${r.picId.padEnd(11)} trap=${r.trap} bubble=${r.bubbleWin ? 'win ' : 'FAIL'}(${String(r.bubbleSteps).padStart(2)}步) cars=${String(r.cars).padStart(2)} dbl=${r.doubles} big=${r.big} try=${String(r.attempts).padStart(2)} nodes=${r.nodes} ${(r.ms / 1000).toFixed(1)}s${r.fellBack ? ' [FALLBACK]' : ''}`,
    );
  }
  return { chapters, report };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { chapters, report } = generateAll();
  for (const chapter of [1, 2, 3]) {
    writeFileSync(join(outDir, `ch${chapter}.json`), JSON.stringify(chapters[chapter], null, 1) + '\n', 'utf8');
  }
  const traps = report.filter((r) => r.trap === 1);
  const hit = traps.filter((r) => !r.bubbleWin).length;
  console.log(`\n完成 ${report.length} 关；陷阱关 ${hit}/${traps.length} 让看气泡贪心堵死；回退 ${report.filter((r) => r.fellBack).length} 关`);
}
