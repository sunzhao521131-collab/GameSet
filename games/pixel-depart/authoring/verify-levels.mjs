// 关卡校验：V-01..V-12 + 求解 + 难度原始分（Raw）表。
// 运行：node games/pixel-depart/authoring/verify-levels.mjs [--fast] [--quiet]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCore } from './core-bundle.mjs';
import { solveLevel } from './solver.mjs';
import { PLAN, bubbleSim } from './gen-levels.mjs';

const R = await loadCore('rules');
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..');
const fast = process.argv.includes('--fast');
const quiet = process.argv.includes('--quiet');
// PLAN 里的 trap 标记：0 友好关（看气泡贪心可直接通关）/ 1 陷阱关（看气泡贪心会堵死，但存在零道具解）
const planById = new Map(PLAN.map((p) => [p[0], { target: p[4], trap: p[8] }]));

const COLOR_IDS = ['red', 'orange', 'yellow', 'green', 'cyan', 'pink', 'white', 'ink'];
const picsDir = join(gameDir, 'data', 'pictures');
const pictures = {};
for (const file of readdirSync(picsDir)) {
  if (!file.endsWith('.json')) continue;
  const pic = JSON.parse(readFileSync(join(picsDir, file), 'utf8'));
  pictures[pic.id] = pic;
}

const levels = [];
for (const ch of [1, 2, 3]) {
  const file = join(gameDir, 'data', 'levels', `ch${ch}.json`);
  if (!existsSync(file)) {
    console.error(`缺少 ${file}`);
    process.exit(1);
  }
  const arr = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(arr)) {
    console.error(`${file} 不是数组`);
    process.exit(1);
  }
  for (const level of arr) levels.push(level);
}

const errors = [];
const warns = [];
const fail = (id, code, msg) => errors.push(`第 ${id} 关 [${code}] ${msg}`);
const warn = (id, code, msg) => warns.push(`第 ${id} 关 [${code}] ${msg}`);

function checkLevel(level) {
  const id = level.id;
  // V-01 行列、字符、palette、与图案一致
  const g = level.grid;
  if (level.version !== 1) fail(id, 'V-01', `version=${level.version}`);
  if (!g || !Number.isInteger(g.w) || !Number.isInteger(g.h)) {
    fail(id, 'V-01', 'grid.w/h 非法');
    return false;
  }
  if (g.w < 22 || g.w > 34 || g.h < 24 || g.h > 36) fail(id, 'V-01', `尺寸 ${g.w}×${g.h} 超出 22×24–34×36`);
  if (!Array.isArray(g.cells) || g.cells.length !== g.h) {
    fail(id, 'V-01', `cells 行数 ${g.cells?.length} ≠ ${g.h}`);
    return false;
  }
  const palette = level.palette ?? {};
  const keys = Object.keys(palette);
  const usedValues = new Set();
  for (const key of keys) {
    if (key.length !== 1) fail(id, 'V-01', `palette 键 "${key}" 不是单字符`);
    if (!COLOR_IDS.includes(palette[key])) fail(id, 'V-01', `palette["${key}"]=${palette[key]} 不是功能色`);
    if (usedValues.has(palette[key])) fail(id, 'V-01', `功能色 ${palette[key]} 映射到多个字符`);
    usedValues.add(palette[key]);
  }
  const usedChars = new Set();
  for (let y = 0; y < g.h; y += 1) {
    const row = g.cells[y];
    if (typeof row !== 'string' || row.length !== g.w) {
      fail(id, 'V-01', `第 ${y} 行长度 ${row?.length} ≠ ${g.w}`);
      return false;
    }
    for (const ch of row) {
      if (ch === '.' || ch === '#') continue;
      if (!palette[ch]) fail(id, 'V-01', `字符 "${ch}" 不在 palette 中`);
      usedChars.add(ch);
    }
  }
  for (const key of keys) if (!usedChars.has(key)) fail(id, 'V-01', `palette 键 "${key}" 未在网格中出现`);
  const pic = pictures[level.pictureId];
  if (!pic) fail(id, 'V-11', `图案 ${level.pictureId} 不存在`);
  else {
    if (pic.w !== g.w || pic.h !== g.h) fail(id, 'V-01', `图案尺寸 ${pic.w}×${pic.h} ≠ 关卡 ${g.w}×${g.h}`);
    if (JSON.stringify(pic.cells) !== JSON.stringify(g.cells)) fail(id, 'V-01', '关卡网格与图案 JSON 不一致');
    if (JSON.stringify(pic.palette) !== JSON.stringify(palette)) fail(id, 'V-01', '关卡 palette 与图案 JSON 不一致');
  }
  if (g.w !== pic?.w && pic) fail(id, 'V-01', '尺寸不一致');

  // V-02 颜色数 2–8（含墨描边），每种 ≥4
  const counts = {};
  for (let y = 0; y < g.h; y += 1) for (const ch of g.cells[y]) if (ch !== '.' && ch !== '#') counts[ch] = (counts[ch] ?? 0) + 1;
  const colorNum = Object.keys(counts).length;
  if (colorNum < 2 || colorNum > 8) fail(id, 'V-02', `颜色数 ${colorNum} 不在 2–8`);
  for (const [ch, n] of Object.entries(counts)) if (n < 4) fail(id, 'V-02', `颜色 ${palette[ch]}(${ch}) 仅 ${n} 人（<4）`);

  // V-03 车位
  const slots = level.slots ?? [];
  const normal = slots.filter((s) => s.kind === 'normal');
  const bonus = slots.filter((s) => s.kind === 'bonus');
  if (slots.length !== normal.length + bonus.length) fail(id, 'V-03', 'slots.kind 非法');
  if (normal.length < 2 || normal.length > 4) fail(id, 'V-03', `普通车位 ${normal.length} 个（应 2–4）`);
  if (bonus.length > 1) fail(id, 'V-03', `奖励车位 ${bonus.length} 个（应 ≤1）`);
  if (slots.length > 5) fail(id, 'V-03', `车位总数 ${slots.length}（应 ≤5）`);
  const usedCols = new Map();
  const bottomRow = g.cells[g.h - 1];
  for (const slot of slots) {
    if (!Array.isArray(slot.gate) || slot.gate.length < 1 || slot.gate.length > 3) {
      fail(id, 'V-03', `车位 ${slot.id} 入口长度非法`);
      continue;
    }
    for (const c of slot.gate) {
      if (!Number.isInteger(c) || c < 0 || c >= g.w) fail(id, 'V-03', `车位 ${slot.id} 入口列 ${c} 越界`);
      if (usedCols.has(c)) fail(id, 'V-03', `入口列 ${c} 被 ${usedCols.get(c)} 与 ${slot.id} 重复占用`);
      usedCols.set(c, slot.id);
    }
    const hasOpen = slot.gate.some((c) => {
      const ch = bottomRow[c];
      return ch && ch !== '.' && ch !== '#' && palette[ch] && palette[ch] !== 'ink';
    });
    if (!hasOpen) fail(id, 'V-03', `车位 ${slot.id} 入口没有覆盖底行非墨格`);
  }
  const slotIds = new Set(slots.map((s) => s.id));
  if (slotIds.size !== slots.length) fail(id, 'V-03', '车位 id 重复');

  // V-06 车辆
  const queue = level.queue ?? [];
  for (const car of queue) {
    if (car.kind === 'double') {
      if (!Array.isArray(car.segments) || car.segments.length !== 2) {
        fail(id, 'V-06', `双色车 ${car.id} 需要 2 段`);
        continue;
      }
      const [a, b] = car.segments;
      if (a.color === b.color) fail(id, 'V-06', `双色车 ${car.id} 两段同色`);
      for (const seg of [a, b]) {
        if (!COLOR_IDS.includes(seg.color)) fail(id, 'V-06', `双色车 ${car.id} 颜色非法`);
        if (!Number.isInteger(seg.cap) || seg.cap < 4 || seg.cap > 15) fail(id, 'V-06', `双色车 ${car.id} 分段容量 ${seg.cap}（应 4–15）`);
      }
      if (car.color !== undefined || car.cap !== undefined) fail(id, 'V-06', `双色车 ${car.id} 不应同时写 color/cap`);
    } else if (car.kind === 'normal' || car.kind === 'big') {
      if (!COLOR_IDS.includes(car.color)) fail(id, 'V-06', `车 ${car.id} 颜色非法`);
      if (!Number.isInteger(car.cap)) fail(id, 'V-06', `车 ${car.id} 容量非法`);
      const lo = car.kind === 'big' ? 25 : 4;
      if (car.cap < lo || car.cap > 36) fail(id, 'V-06', `${car.kind} 车 ${car.id} 容量 ${car.cap}（应 ${lo}–36）`);
      if (car.segments !== undefined) fail(id, 'V-06', `车 ${car.id} 普通车不应带 segments`);
    } else fail(id, 'V-06', `车 ${car.id} kind=${car.kind} 非法`);
  }
  const carIds = new Set(queue.map((c) => c.id));
  if (carIds.size !== queue.length) fail(id, 'V-06', '车辆 id 重复');

  // V-04 车辆数
  if (queue.length < 10 || queue.length > 34) fail(id, 'V-04', `车辆总数 ${queue.length}（正式关应 10–34）`);
  const columns = R.selectableIndices(queue, R.frontSize(level)).length;
  if (columns < 4) fail(id, 'V-04', `可选列数 ${columns}（应 ≥4，对应前台车位数 ${R.frontSize(level)}）`);
  else if (R.frontSize(level) !== 4) warn(id, 'V-04', `frontSize=${R.frontSize(level)}（非默认 4 列）`);

  // V-05 精确覆盖
  const covered = {};
  for (const car of queue) {
    if (car.kind === 'double' && car.segments) {
      for (const seg of car.segments) covered[seg.color] = (covered[seg.color] ?? 0) + seg.cap;
    } else if (car.color) covered[car.color] = (covered[car.color] ?? 0) + (car.cap ?? 0);
  }
  for (const ch of Object.keys(counts)) {
    const color = palette[ch];
    if ((covered[color] ?? 0) !== counts[ch]) fail(id, 'V-05', `颜色 ${color} 棋盘 ${counts[ch]} 人 ≠ 车队容量 ${covered[color] ?? 0}`);
  }
  for (const color of Object.keys(covered)) {
    if (!counts[Object.keys(palette).find((k) => palette[k] === color)] && covered[color] > 0) {
      fail(id, 'V-05', `车队含颜色 ${color} 但棋盘没有该颜色`);
    }
  }

  // V-07 求解（仅普通车位、零道具、零回退）
  const solveOpts = { allowBonus: false, timeLimitMs: fast ? 4000 : 15000, nodeLimit: fast ? 60000 : 400000 };
  let solve = null;
  if (R.frontSize(level) >= 1 && queue.length > 0 && normal.length >= 2) {
    try {
      solve = solveLevel(level, solveOpts);
    } catch (e) {
      fail(id, 'V-07', `求解器异常：${e.message}`);
    }
  }
  if (solve) {
    if (!solve.solvable) fail(id, 'V-07', `无解或超时（nodes=${solve.nodes}, ${solve.ms}ms, aborted=${solve.aborted}）`);
    else {
      // 复现解，确认解确实通关
      const replayResult = replaySolution(level, solve.solution);
      if (replayResult.phase !== 'win' || replayResult.remaining !== 0) fail(id, 'V-07', `示例解重放失败：${replayResult.phase} 剩 ${replayResult.remaining}`);
    }
    if (!solve.aborted && solve.safeFirstSteps.length === 0) fail(id, 'V-09', '没有安全首步');
  }

  // V-08（v2.7）看气泡贪心：友好关必须能直接通关；陷阱关必须在走过 ≥30% 车队后才堵死
  const bubble = bubbleSim(level);
  const plan = planById.get(id);
  if (plan) {
    if (plan.trap === 0 && !bubble.win) fail(id, 'V-08', `友好关但看气泡贪心会堵死（${bubble.steps} 步）`);
    if (plan.trap === 1) {
      const minTrapSteps = Math.max(5, Math.floor(plan.target * 0.3));
      if (bubble.win) fail(id, 'V-08', '陷阱关但看气泡贪心可直接通关');
      else if (bubble.steps < minTrapSteps) fail(id, 'V-08', `陷阱关看气泡贪心 ${bubble.steps} 步就堵死（应 ≥${minTrapSteps} 步）`);
    }
  }

  // V-08 教学约束
  if (id === 1) {
    if (!bubble.win) fail(id, 'V-08', '第 1 关看气泡贪心不能通关');
    if (queue.length !== 12) fail(id, 'V-08', `第 1 关车辆数 ${queue.length}（应固定 12 辆）`);
    if (solve) {
      const legalFirst = solve.firstMoves;
      const unsafe = legalFirst.filter((m) => !solve.safeFirstSteps.includes(m.split('>')[0]));
      // 同一辆车放到不同车位可能一个安全一个不安全：需要按动作判断而不是按车
      // 这里给出保守提示：任何首步动作都不能直接判负
      const initMoves = firstStepMoves(level);
      let directFail = 0;
      for (const mv of initMoves) {
        if (mv.phase === 'fail') directFail += 1;
      }
      if (directFail > 0) fail(id, 'V-08', `第 1 关存在 ${directFail} 个直接失败的首步`);
      if (solve.safeFirstSteps.length < legalFirst.length && unsafe.length > 0) {
        warn(id, 'V-08', `第 1 关存在不安全首步（安全 ${solve.safeFirstSteps.length}/${legalFirst.length}）`);
      }
    }
  }
  if (id >= 1 && id <= 6 && solve && !solve.solvable) fail(id, 'V-08', '第 1–6 关必须零道具可解');
  if (id === 7) {
    // 第 7 关：允许存在堵死走法，但必须有回退可继续的余地（由可解性 + 安全首步保证）；仅记录提示
    if (solve && solve.safeFirstSteps.length === 0) fail(id, 'V-08', '第 7 关没有任何安全首步');
  }

  // V-10 刷新只改顺序
  if (queue.length >= 2) {
    for (const lv of [1, 2, 3]) {
      const run = R.createRun(level, false);
      const out = R.refreshQueue(run, level, lv);
      const a = out.run.queue.map((c) => c.id).sort().join(',');
      const b = run.queue.map((c) => c.id).sort().join(',');
      if (a !== b) fail(id, 'V-10', `刷新 Lv${lv} 改变了车辆集合`);
    }
  }

  // 难度原始分（结构项；求解统计项在快照可得时补齐）
  const K = colorNum;
  const N = queue.length;
  const S = normal.length;
  const Dbl = queue.filter((c) => c.kind === 'double').length;
  const Big = queue.filter((c) => c.kind === 'big').length;
  let gateCells = 0;
  let blocked = 0;
  for (const slot of normal) {
    for (const c of slot.gate) {
      gateCells += 1;
      const ch = bottomRow[c];
      if (ch && ch !== '.' && ch !== '#' && palette[ch]) blocked += 1;
    }
  }
  const Block = gateCells ? blocked / gateCells : 0;
  const sr = solve && solve.legalFirstMoves ? solve.safeFirstSteps.length / solve.legalFirstMoves : 0;
  const raw = 8 * (K - 2) + 1.8 * N + 8 * Dbl + 4 * Big + 14 * (5 - S) + 35 * (1 - sr) + 6 * Block - 14;

  return {
    id,
    name: level.name,
    chapter: level.chapter,
    pic: level.pictureId,
    K,
    N,
    S,
    bonus: bonus.length,
    Dbl,
    Big,
    Block,
    sr,
    safe: solve?.safeFirstSteps.length ?? 0,
    legal: solve?.legalFirstMoves ?? 0,
    nodes: solve?.nodes ?? 0,
    ms: solve?.ms ?? 0,
    solvable: Boolean(solve?.solvable),
    raw,
  };
}

function firstStepMoves(level) {
  const run = R.createRun(level, false);
  const out = [];
  for (const i of R.selectableIndices(run.queue, R.frontSize(level))) {
    for (const slot of R.emptySlots(run, level)) {
      const res = R.placeCar(run, level, i, slot.id);
      if (res.ok) out.push({ car: run.queue[i].id, slot: slot.id, phase: res.run.phase });
    }
  }
  return out;
}

function replaySolution(level, solution) {
  let run = R.createRun(level, false);
  for (const step of solution) {
    const [carId, rest] = step.split('>');
    const slotId = rest.split(':')[0];
    const idx = run.queue.findIndex((c) => c.id === carId);
    if (idx < 0) return { phase: 'fail', remaining: -1 };
    const res = R.placeCar({ ...run, phase: 'idle' }, level, idx, slotId);
    if (!res.ok) return { phase: 'fail', remaining: -2 };
    run = res.run;
  }
  return { phase: run.phase, remaining: R.countPersons(run.board) };
}

// V-11 / V-12 全局
const ids = levels.map((l) => l.id);
for (let n = 1; n <= 60; n += 1) {
  const occurrences = ids.filter((x) => x === n).length;
  if (occurrences !== 1) errors.push(`全局 [V-12] 关卡 ${n} 出现 ${occurrences} 次（应恰好 1 次）`);
}
for (const id of ids) if (id < 1 || id > 60 || !Number.isInteger(id)) errors.push(`全局 [V-12] 非法关卡 id ${id}`);
for (const ch of [1, 2, 3]) {
  const arr = levels.filter((l) => l.chapter === ch);
  if (arr.length !== 20) errors.push(`全局 [V-12] 第 ${ch} 章关卡数 ${arr.length}（应 20）`);
  const names = arr.map((l) => l.name);
  if (new Set(names).size !== names.length) errors.push(`全局 [V-12] 第 ${ch} 章关卡名重复`);
}
for (const l of levels) {
  if (![1, 2, 3].includes(l.chapter)) errors.push(`第 ${l.id} 关 [V-12] chapter=${l.chapter} 非法`);
  if (l.chapter !== Math.ceil(l.id / 20)) errors.push(`第 ${l.id} 关 [V-12] chapter=${l.chapter} 与关卡号不符`);
  if (typeof l.name !== 'string' || [...l.name].length > 8) console.log(`提示：第 ${l.id} 关名称超过 8 字`);
}
const usedPics = new Set(levels.map((l) => l.pictureId));
for (const picId of Object.keys(pictures)) if (!usedPics.has(picId)) errors.push(`全局 [V-11] 图案 ${picId} 未被任何关卡使用`);

const rows = [];
for (const level of levels) {
  const row = checkLevel(level);
  if (row) rows.push(row);
}

if (!quiet) {
  console.log('id  章 图案         车 位 双 巴 人数 领/合  SR     Raw   节点   耗时');
  for (const r of rows) {
    console.log(
      `${String(r.id).padStart(2)}  ${r.chapter}  ${r.pic.padEnd(11)} ${String(r.N).padStart(2)} ${r.S}+${r.bonus}  ${r.Dbl}  ${String(r.Big).padStart(2)}  ${String(r.K).padStart(2)}色  ${r.safe}/${r.legal}`.padEnd(56) +
        ` ${r.sr.toFixed(2)}  ${r.raw.toFixed(1).padStart(6)} ${String(r.nodes).padStart(6)} ${String(r.ms).padStart(5)}ms`,
    );
  }
}
console.log(`\n关卡 ${rows.length}/60，可解 ${rows.filter((r) => r.solvable).length}/60`);
const trapStats = [1, 2, 3].map((ch) => {
  const ids = levels.filter((l) => l.chapter === ch && planById.get(l.id)?.trap === 1).map((l) => l.id);
  return { ch, count: ids.length, ids };
});
console.log(`陷阱关（看气泡贪心会堵死）：${trapStats.map((t) => `第 ${t.ch} 章 ${t.count} 关`).join(' / ')}，共 ${trapStats.reduce((a, t) => a + t.count, 0)} / 60`);
for (const t of trapStats) {
  const want = t.ch === 1 ? 6 : t.ch === 2 ? 12 : 15;
  if (t.count !== want) errors.push(`全局 [V-08] 第 ${t.ch} 章陷阱关 ${t.count} 关（GDD 5.1 写 ${want} 关）`);
}
if (warns.length) {
  console.log(`\n警告 ${warns.length} 条：`);
  for (const w of warns) console.log('  ! ' + w);
}
if (errors.length) {
  console.log(`\n失败 ${errors.length} 条：`);
  for (const e of errors) console.log('  ✗ ' + e);
  process.exit(1);
}
console.log('V-01..V-12 全部通过。');
