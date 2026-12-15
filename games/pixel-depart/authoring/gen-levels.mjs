// 生成 60 关（3 章 × 20 关）：按图案颜色计数精确分配车容量，并用规则内核贪心构造一条
// 只用普通车位、零道具、零回退的通关解（满足 V-05 精确覆盖与 V-07 可解）。
// 运行：node games/pixel-depart/authoring/gen-levels.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCore } from './core-bundle.mjs';

const R = await loadCore('rules');
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..');
const picDir = join(gameDir, 'data', 'pictures');
const outDir = join(gameDir, 'data', 'levels');

const PICTURES = {
  rice_ball: ['三角饭团', 'E'],
  sprout: ['小芽苗', 'E'],
  rocket: ['小火箭', 'E'],
  cat_face: ['橘猫脸', 'E'],
  lighthouse: ['灯塔', 'M'],
  tram: ['叮当电车', 'M'],
  penguin: ['企鹅', 'M'],
  cake: ['草莓蛋糕', 'M'],
  fox: ['小狐狸', 'H'],
  submarine: ['潜水艇', 'H'],
  whale: ['蓝鲸', 'H'],
  lantern: ['花灯', 'H'],
};

const PLAN = [
  // 第 1 章 暖车出发：暮光车库
  [1, 'rice_ball', 3, false, 6, 0, 0, '第一辆车'],
  [2, 'rice_ball', 4, true, 8, 0, 0, '第一张图鉴'],
  [3, 'sprout', 4, false, 8, 0, 0, '选对入口'],
  [4, 'sprout', 4, false, 9, 0, 0, '等一等再发车'],
  [5, 'rocket', 4, false, 10, 0, 0, '消除笔'],
  [6, 'rocket', 4, false, 11, 0, 0, '换一换顺序'],
  [7, 'rice_ball', 4, false, 8, 0, 0, '第一个陷阱'],
  [8, 'cat_face', 4, false, 11, 0, 0, '先开哪把锁'],
  [9, 'sprout', 4, false, 9, 0, 0, '留一个空位'],
  [10, 'cat_face', 4, true, 12, 0, 0, '第一章小考'],
  [11, 'rocket', 4, false, 12, 0, 0, '弯弯的小路'],
  [12, 'rice_ball', 4, false, 9, 0, 0, '排队上车'],
  [13, 'sprout', 4, false, 10, 0, 0, '两个入口'],
  [14, 'cat_face', 4, false, 12, 0, 0, '花猫出场'],
  [15, 'rocket', 4, true, 13, 0, 0, '像素小站'],
  [16, 'rice_ball', 4, false, 10, 0, 0, '稳稳发车'],
  [17, 'cat_face', 4, false, 13, 0, 0, '墨色海洋'],
  [18, 'sprout', 4, false, 10, 0, 0, '火苗跳动'],
  [19, 'rocket', 4, false, 13, 0, 0, '留后路'],
  [20, 'cat_face', 4, true, 14, 0, 0, '暖车出发'],
  // 第 2 章 并线停车：糖果车站
  [21, 'lighthouse', 4, true, 12, 0, 0, '灯塔亮起'],
  [22, 'lighthouse', 4, true, 13, 1, 0, '双色接驳'],
  [23, 'lighthouse', 4, true, 13, 1, 0, '中间那条线'],
  [24, 'tram', 4, true, 15, 1, 0, '海浪与汽笛'],
  [25, 'tram', 4, true, 16, 1, 0, '叮当进站'],
  [26, 'lighthouse', 4, true, 13, 2, 0, '窗里的光'],
  [27, 'tram', 4, true, 16, 2, 0, '糖果站台'],
  [28, 'tram', 3, true, 15, 1, 0, '半满的等待'],
  [29, 'penguin', 3, true, 14, 1, 0, '企鹅排队'],
  [30, 'penguin', 4, true, 14, 1, 0, '双色小考'],
  [31, 'penguin', 4, true, 14, 1, 1, '大车来了'],
  [32, 'penguin', 4, true, 15, 1, 1, '企鹅的背心'],
  [33, 'cake', 3, true, 13, 1, 1, '两层奶油'],
  [34, 'cake', 4, true, 13, 1, 1, '奶油夹心'],
  [35, 'penguin', 4, true, 15, 2, 1, '大车小车'],
  [36, 'cake', 4, true, 14, 1, 1, '草莓点缀'],
  [37, 'tram', 4, true, 16, 2, 1, '双色混编'],
  [38, 'cake', 4, true, 14, 1, 2, '站台高峰'],
  [39, 'cake', 4, true, 15, 2, 2, '先红后青'],
  [40, 'cake', 4, true, 15, 2, 2, '并线停车'],
  // 第 3 章 霓虹夜行：霓虹夜市
  [41, 'fox', 4, true, 15, 1, 1, '狐狸围巾'],
  [42, 'fox', 4, true, 16, 1, 2, '尾巴打结'],
  [43, 'fox', 4, true, 15, 2, 1, '霓虹起步'],
  [44, 'fox', 4, true, 16, 2, 2, '夜市的灯'],
  [45, 'fox', 4, true, 17, 2, 2, '先开路再发车'],
  [46, 'submarine', 4, true, 17, 1, 2, '潜望镜'],
  [47, 'submarine', 4, true, 18, 2, 2, '深海舷窗'],
  [48, 'submarine', 4, true, 17, 2, 2, '海面气泡'],
  [49, 'whale', 4, true, 17, 1, 2, '黄色潜艇'],
  [50, 'whale', 4, true, 16, 2, 2, '海底隧道'],
  [51, 'whale', 4, true, 17, 2, 2, '鲸鱼喷水'],
  [52, 'whale', 4, true, 18, 3, 2, '蓝色浪花'],
  [53, 'submarine', 4, true, 18, 2, 3, '一车接一车'],
  [54, 'whale', 4, true, 18, 3, 2, '夜航信号'],
  [55, 'fox', 4, true, 17, 2, 2, '花灯初上'],
  [56, 'lantern', 4, true, 17, 1, 2, '流苏与花结'],
  [57, 'lantern', 4, true, 18, 2, 2, '灯下长队'],
  [58, 'lantern', 4, true, 19, 2, 3, '霓虹混编'],
  [59, 'lantern', 4, true, 17, 2, 2, '深夜收车'],
  [60, 'lantern', 4, true, 17, 3, 3, '霓虹夜行'],
];

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadPicture(id) {
  return JSON.parse(readFileSync(join(picDir, `${id}.json`), 'utf8'));
}

function pictureCounts(pic) {
  const counts = {};
  for (const row of pic.cells) for (const ch of row) if (ch !== '.') counts[ch] = (counts[ch] ?? 0) + 1;
  return counts;
}

/** 从底行敞口推导可选入口（相邻 2 列、至少覆盖 1 个初始非墨底行格），返回全部互不重叠的组合 */
function gateCombos(pic, need) {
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

function makeCars(pic, target, doubles, big, rand) {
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
      const kind = c.cap >= 25 && big > 0 && rand() < 0.55 ? 'big' : 'normal';
      out.push({ id: `q${String(qi++).padStart(2, '0')}`, kind, color: pic.palette[c.ch], cap: c.cap });
    }
  }
  return out;
}

function makeLevelShell(id, chapter, name, pic, gates, normalSlots, bonus) {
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

/** 贪心构造通关顺序；成功返回排好序的车队 */
function greedyOrder(level, cars, rand) {
  let run = R.createRun(level, false);
  run.queue = cars.map((c) => ({ ...c }));
  const order = [];
  let guard = 0;
  while (run.queue.length > 0 && guard < 60) {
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
        if (removed > 0) moves.push({ i, car, removed, run: res.run });
      }
    }
    if (!moves.length) return null;
    moves.sort((a, b) => b.removed - a.removed);
    const top = moves.filter((m) => m.removed === moves[0].removed);
    const pool = rand() < 0.72 ? top : moves.slice(0, Math.min(moves.length, 3));
    const pick = pool[Math.floor(rand() * pool.length)];
    run = pick.run;
    order.push(pick.car);
  }
  if (run.phase !== 'win') return null;
  // 重新编号 q00..，保证车队 id 连续
  return order.map((car, idx) => ({ ...car, id: `q${String(idx).padStart(2, '0')}` }));
}

mkdirSync(outDir, { recursive: true });
const chapters = { 1: [], 2: [], 3: [] };
const report = [];

for (const [id, picId, normalSlots, bonus, target, doubles, big, name] of PLAN) {
  const chapter = Math.ceil(id / 20);
  const pic = loadPicture(picId);
  const need = normalSlots + (bonus ? 1 : 0);
  const combos = gateCombos(pic, need);
  if (!combos.length) throw new Error(`${picId} 没有 ${need} 个互不重叠的敞口入口`);
  const combo = combos[(id * 31 + 7) % combos.length];
  const level = makeLevelShell(id, chapter, name, pic, combo, normalSlots, bonus);

  let solved = null;
  for (let attempt = 0; attempt < 400 && !solved; attempt += 1) {
    const rand = mulberry((level.seed + attempt * 2654435761) >>> 0);
    const cars = makeCars(pic, target + doubles, doubles, big, rand);
    if (cars.length > 30) continue;
    const order = greedyOrder(level, cars, rand);
    if (order) solved = order;
  }
  if (!solved) throw new Error(`第 ${id} 关（${picId}）没能构造出可解顺序`);
  level.queue = solved;
  chapters[chapter].push(level);
  report.push({ id, picId, name, gates: level.slots.map((s) => s.gate.join('')), cars: solved.length, doubles: solved.filter((c) => c.kind === 'double').length, big: solved.filter((c) => c.kind === 'big').length });
}

for (const chapter of [1, 2, 3]) {
  writeFileSync(join(outDir, `ch${chapter}.json`), JSON.stringify(chapters[chapter], null, 1) + '\n', 'utf8');
}
for (const r of report) console.log(`${String(r.id).padStart(2)} ${r.picId.padEnd(11)} ${r.name.padEnd(8, '　')} gates ${r.gates.join('/').padEnd(14)} cars ${String(r.cars).padStart(2)} dbl ${r.doubles} big ${r.big}`);
