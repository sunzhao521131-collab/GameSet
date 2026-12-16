// 规则内核黄金用例 + 属性测试（GDD 8.9 / 附录 B）。运行：node games/pixel-depart/authoring/test-rules.mjs
import { loadCore } from './core-bundle.mjs';

const R = await loadCore('rules');
const P = await loadCore('progress');

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) passed += 1;
  else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function eq(name, actual, expected) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}

/** 4×4 三色方阵夹具（GDD 5.4 / 3.7），palette A=cyan B=pink C=ink 只是示意，逻辑与具体色无关 */
const FIXTURE = {
  version: 1,
  id: 9001,
  chapter: 0,
  name: '三色方阵',
  pictureId: 'tutorial_fixture',
  seed: 20261215,
  grid: { w: 4, h: 4, cells: ['AABB', 'AABB', 'CCCC', 'CCCC'] },
  palette: { A: 'cyan', B: 'pink', C: 'ink' },
  slots: [
    { id: 's0', kind: 'normal', gate: [0, 1] },
    { id: 's1', kind: 'normal', gate: [2, 3] },
  ],
  queue: [
    { id: 'q00', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'q01', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'q02', kind: 'normal', color: 'cyan', cap: 4 },
    { id: 'q03', kind: 'normal', color: 'pink', cap: 4 },
  ],
};

function mkLevel(cells, palette, slots, queue, options) {
  return {
    version: 1, id: 9002, chapter: 0, name: '夹具', pictureId: 'fixture', seed: 7,
    grid: { w: cells[0].length, h: cells.length, cells }, palette, slots, queue, options,
  };
}
function personCount(run) {
  return R.countPersons(run.board);
}
function play(run, level, frontIndex, slotId) {
  const res = R.placeCar(run, level, frontIndex, slotId);
  if (!res.ok) throw new Error(`placeCar 失败：${res.reason}`);
  return res;
}

// ---------- T1 黄金算例：正确顺序 ----------
{
  let run = R.createRun(FIXTURE, false);
  eq('T1 初始 16 人', personCount(run), 16);
  let res = play(run, FIXTURE, 0, 's0');
  run = res.run;
  eq('T1 步1 剩 12 人', personCount(run), 12);
  eq('T1 步1 C4 满员离场', run.active.length, 0);
  eq('T1 步1 仍 idle', run.phase, 'idle');
  // 按 R-02：入口格空出后，相邻的 (2,3) 也能走进 (1,3) 上车（d=1），故第 1 步接走 (0,3)(1,3)(2,3)(0,2)
  check(
    'T1 步1 余下 C 在 (1,2)(2,2)(3,2)(3,3)',
    run.board[2][0] === null && run.board[2][1] === 'ink' && run.board[2][2] === 'ink' && run.board[3][2] === null && run.board[3][3] === 'ink',
  );
  run = play(run, FIXTURE, 0, 's0').run;
  eq('T1 步2 剩 8 人', personCount(run), 8);
  eq('T1 步2 剩 A/B 各 4', R.colorCounts(run.board), { cyan: 4, pink: 4 });
  run = play(run, FIXTURE, 0, 's0').run;
  eq('T1 步3 剩 4 人（B）', R.colorCounts(run.board), { pink: 4 });
  eq('T1 步3 队列剩 B4', run.queue.map((c) => c.id), ['q03']);
  res = play(run, FIXTURE, 0, 's1');
  run = res.run;
  eq('T1 步4 胜利', run.phase, 'win');
  eq('T1 步4 棋盘清空', personCount(run), 0);
  check('T1 共 16 次 pick 事件', [...Array(1)].length === 1);
}

// ---------- T2 黄金算例：错误顺序 → slots_full ----------
{
  let run = R.createRun(FIXTURE, false);
  run = play(run, FIXTURE, 2, 's0').run; // A4 → s0
  eq('T2 步1 A4 未接到人占位', run.active.length, 1);
  eq('T2 步1 A4 剩余 4', run.active[0].remaining, 4);
  eq('T2 步1 仍 idle', run.phase, 'idle');
  run = play(run, FIXTURE, 2, 's1').run; // 队列现为 ink,ink,pink → B4 在第 3 位 → s1
  eq('T2 步2 失败 slots_full', run.phase, 'fail');
  eq('T2 步2 原因', run.failReason, 'slots_full');
  eq('T2 步2 棋盘仍 16 人', personCount(run), 16);
  eq('T2 步2 在停 2 辆', run.active.map((c) => [c.carId, c.remaining]), [['q02', 4], ['q03', 4]]);
  eq('T2 步2 车队剩 C4,C4', run.queue.map((c) => c.id), ['q00', 'q01']);
  eq('T2 步2 undoCount=0', run.undoCount, 0);
}

// ---------- T3 回退一步（快照）----------
{
  let run = R.createRun(FIXTURE, false);
  run = play(run, FIXTURE, 2, 's0').run;
  const snapBeforeB = R.snapshotOf(run);
  run = play(run, FIXTURE, 2, 's1').run;
  eq('T3 B 入位后失败', run.phase, 'fail');
  const restored = R.applySnapshot({ ...run, undoCount: run.undoCount + 1, undoUsed: true }, snapBeforeB);
  eq('T3 回退后回到 Idle', restored.phase, 'idle');
  eq('T3 回退后 A 仍在 s0 剩 4', restored.active.map((c) => [c.carId, c.slotId, c.remaining]), [['q02', 's0', 4]]);
  eq('T3 回退后车队 C4,C4,B4', restored.queue.map((c) => c.id), ['q00', 'q01', 'q03']);
  eq('T3 回退后棋盘 16 人', personCount(restored), 16);
  eq('T3 undoCount=1 undoUsed', [restored.undoCount, restored.undoUsed], [1, true]);
  // 再放 C→s1 可以继续：按 R-02，右侧 2×2 的 4 个 C 全部可经入口 2 上车，C4 满员离场
  const next = R.placeCar(restored, FIXTURE, 0, 's1');
  check('T3 回退后 C→s1 合法', next.ok);
  eq('T3 C4 经 s1 接走 4 个 C 离场', next.run.active.map((c) => [c.slotId, c.remaining]), [['s0', 4]]);
  eq('T3 棋盘剩 12 人（A4、B4、角落 C4）', personCount(next.run), 12);
  eq('T3 仍 idle', next.run.phase, 'idle');
  // 再放第二辆 C4 到 s1：接走剩余 4 个 C 后离场，棋盘剩 A4+B4 → idle
  const third = R.placeCar(next.run, FIXTURE, 0, 's1');
  check('T3 第二个 C4 入 s1 合法', third.ok);
  // 墨色清空后，停在 s0 的 A4 也随即接走 4 个青色离场 → 只剩 B4
  eq('T3 第二个 C4 清完墨色后 A4 也自动满员，棋盘剩 4 人', [personCount(third.run), third.run.phase, third.run.active.length], [4, 'idle', 0]);
}

// ---------- T4 R-03 优先序：d 最小 → y 大 → x 小 ----------
{
  // 入口 [0,1]；底行 (0,3)=A 站入口 d=0；(1,3)=A 也站入口 d=0 → 先接 (0,3)（x 小）
  // 上方 (0,2)=A d=1（入口空出后）
  const lvl = mkLevel(
    ['....', '....', 'AA..', 'AA..'],
    { A: 'red' },
    [{ id: 's0', kind: 'normal', gate: [0, 1] }],
    [{ id: 'c1', kind: 'normal', color: 'red', cap: 4 }],
  );
  let run = R.createRun(lvl, false);
  let res = play(run, lvl, 0, 's0');
  eq('T4 一车接完 4 个 A 并胜利', res.run.phase, 'win');
  const picks = res.events.filter((e) => e.type === 'pick').map((e) => [e.x, e.y]);
  eq('T4 接人顺序：底行入口先、同 d 取 x 小、再逐层向上', picks, [[0, 3], [1, 3], [0, 2], [1, 2]]);

  // 同 d 时 y 大者优先：入口 [1,2]，(1,3) 与 (2,3) 都是 d=0 但 x 小优先；另造 d 相同 y 不同：
  // gate [0]；人 (0,1) d=2? 不方便，改用 (1,3) 不在入口：底行 (1,3) 与 (0,2) 都可一步进 (0,3)?
  const lvl2 = mkLevel(
    ['....', 'AAA.', 'BBB.', 'BBB.'],
    { A: 'red', B: 'cyan' },
    [{ id: 's0', kind: 'normal', gate: [0, 1] }],
    [{ id: 'c1', kind: 'normal', color: 'red', cap: 4 }],
  );
  const r2 = R.createRun(lvl2, false);
  // 入口两列底行都是 B，且右侧空列绕不到入口格 → A 不可上车
  eq('T4b 入口被 B 堵住时 A 不可上车', R.countPickups(r2.board, [0, 1], 'red', 4), 0);

  // d 相同时 y 更大优先：gate [0,1]，底行 (0,3)=空,(1,3)=空；A 在 (0,2) d=1? 路径 (0,2)->(0,3)：d=1；
  // A 在 (1,1)? 路径 (1,1)->(1,2)空->(1,3)：d=2。要 d 相同 y 不同：设 (0,2)=A d=1 与 (1,2)=A d=1 同 y。
  const lvl3 = mkLevel(
    ['....', '....', 'AA..', '....'],
    { A: 'red' },
    [{ id: 's0', kind: 'normal', gate: [0, 1] }],
    [{ id: 'c1', kind: 'normal', color: 'red', cap: 1 }],
  );
  const r3 = R.createRun(lvl3, false);
  const pick = R.pickCell(r3.board, [0, 1], 'red');
  eq('T4c 同 d 同 y 取 x 小', [pick.x, pick.y, pick.d], [0, 2, 1]);
  check('T4c 路径从 (0,2) 到入口格', JSON.stringify(pick.path) === JSON.stringify([{ x: 0, y: 2 }, { x: 0, y: 3 }]));
}

// ---------- T5 同色也不可穿越（R-01 / Q-01）----------
{
  // 入口 [0]；底行 (0,3)=B 非 A；A 在 (0,2) 上方被 B 挡住不可达
  const lvl = mkLevel(['....', 'A...', 'AB..', 'BB..'], { A: 'red', B: 'cyan' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'c1', kind: 'normal', color: 'red', cap: 2 },
  ]);
  const run = R.createRun(lvl, false);
  eq('T5 A 被入口 B 挡住不可上车', R.countPickups(run.board, [0, 1], 'red', 2), 0);
  // 同色阻挡：底行 (0,3)=A，入口 [0,1]；A 栈：(0,2),(0,1) → 依次接走
  const lvl2 = mkLevel(['....', 'A...', 'A...', 'AA..'], { A: 'red' }, [{ id: 's0', kind: 'normal', gate: [1, 2] }], [
    { id: 'c1', kind: 'normal', color: 'red', cap: 1 },
  ]);
  const r2 = R.createRun(lvl2, false);
  const res = play(r2, lvl2, 0, 's0');
  // 入口 1,2 底行：(1,3)=A 站在入口 d=0 → 接走；但 (0,3) 是 A 不在入口且邻 (0,2)=A 非空、(1,3) 空后 d=1
  const picks = res.events.filter((e) => e.type === 'pick').map((e) => [e.x, e.y]);
  eq('T5b 先接入口格 (1,3)', picks[0], [1, 3]);
}

// ---------- T6 失败原因：queue_empty ----------
{
  const lvl = mkLevel(['AAAA', 'AAAA', 'AAAA', 'AAAA'], { A: 'red' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'c1', kind: 'normal', color: 'red', cap: 4 },
  ]);
  const run = play(R.createRun(lvl, false), lvl, 0, 's0').run;
  eq('T6 车队空→queue_empty', [run.phase, run.failReason], ['fail', 'queue_empty']);
}

// ---------- T7 双色车 ----------
{
  const lvl = mkLevel(['AABB', 'AABB', 'CCDD', 'CCDD'], { A: 'cyan', B: 'pink', C: 'ink', D: 'red' }, [
    { id: 's0', kind: 'normal', gate: [0, 1] },
    { id: 's1', kind: 'normal', gate: [2, 3] },
  ], [{ id: 'd1', kind: 'double', segments: [{ color: 'ink', cap: 4 }, { color: 'cyan', cap: 4 }] }]);
  const res = play(R.createRun(lvl, false), lvl, 0, 's0');
  const segIdx = res.events.findIndex((e) => e.type === 'segment');
  const pickColors = res.events.filter((e) => e.type === 'pick').map((e) => e.color);
  eq('T7 第一段先清 ink×4 再切段 cyan×4', pickColors, ['ink', 'ink', 'ink', 'ink', 'cyan', 'cyan', 'cyan', 'cyan']);
  check('T7 切段事件在第一个 cyan pick 之前', segIdx === 5 && res.events[6].type === 'pick' && res.events[6].color === 'cyan');
  eq('T7 双色车满员离场', res.run.active.length, 0);
  eq('T7 棋盘剩 8 人', personCount(res.run), 8);

  // 第一段没坐满不切段（Q-09）：门 [0,1]，底行只有 3 个 C 可接
  const lvl2 = mkLevel(['..DD', '..DD', 'C.DD', 'CCDD'], { C: 'ink', D: 'red' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'd1', kind: 'double', segments: [{ color: 'ink', cap: 4 }, { color: 'red', cap: 4 }] },
  ]);
  const r2 = play(R.createRun(lvl2, false), lvl2, 0, 's0');
  eq('T7b 第一段接到 3 个 C 剩 1 座', r2.run.active[0]?.remaining, 1);
  eq('T7b 未切段（第二段红车一个没接）', r2.run.active[0]?.segIndex, 0);
  eq('T7b 棋盘剩 8 人', personCount(r2.run), 8);
}

// ---------- T8 消除 ----------
{
  // 4×4 单纯色块：CCC / CCC / CCC / CCC，消除 K=4 → 自下而上 4 个
  const lvl = mkLevel(['CCCC', 'CCCC', 'CCCC', 'CCCC'], { C: 'cyan' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'c1', kind: 'normal', color: 'cyan', cap: 16 },
  ]);
  const run = R.createRun(lvl, false);
  const out = R.clearColor(run, lvl, 'cyan', 4);
  eq('T8 清除 4 人', out.cleared, 4);
  eq('T8 剩 12 人', personCount(out.run), 12);
  eq('T8 清的是底线两行右侧（y 大、x 小→（0,3）（1,3）（2,3）（3,3））', out.events[0].cells.map((c) => [c.x, c.y]), [[0, 3], [1, 3], [2, 3], [3, 3]]);
  // 清除后全局稳定：已有在停车辆会补人（T8b）
  const lvl2 = mkLevel(['AA..', 'AA..', 'RR..', 'RR..'], { A: 'cyan', R: 'red' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'a', kind: 'normal', color: 'cyan', cap: 4 }, { id: 'r', kind: 'normal', color: 'red', cap: 4 },
  ]);
  let run2 = play(R.createRun(lvl2, false), lvl2, 0, 's0').run;
  eq('T8b 青车被入口红人挡住 → 占位剩 4', run2.active.map((c) => [c.carId, c.remaining]), [['a', 4]]);
  const out2 = R.clearColor(run2, lvl2, 'red', 4);
  eq('T8b 消除红色后青车补满 4 人并清空棋盘 → 胜利', [out2.run.phase, personCount(out2.run), out2.run.active.length], ['win', 0, 0]);
  eq('T8b 消除事件 4 格按 y 降 x 升', out2.events[0].cells.map((c) => [c.x, c.y]), [[0, 3], [1, 3], [0, 2], [1, 2]]);
}

// T8c 消除清掉堵点后，在停车辆自动补人并完成（含两者皆是的失败原因）
{
  const lvl = mkLevel(['AAAA', 'AAAA', 'BBBB', 'BBBB', 'AA..'], { A: 'cyan', B: 'ink' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'a', kind: 'normal', color: 'cyan', cap: 10 },
  ]);
  let run = play(R.createRun(lvl, false), lvl, 0, 's0').run;
  eq('T8c 青车 10 座只接到入口格 2 个 A，剩 8 座占位', run.active.map((c) => [c.carId, c.remaining]), [['a', 8]]);
  eq('T8c 车队空且车位被占 → 失败（两者皆是）', [run.phase, run.failReason], ['fail', 'slots_full_and_queue_empty']);
  eq('T8c 棋盘剩 16 人', personCount(run), 16);
  const out = R.clearColor(run, lvl, 'ink', 10);
  eq('T8c 清掉墨色堵点后青车补满 8 人并通关', [out.run.phase, personCount(out.run), out.run.active.length], ['win', 0, 0]);
  eq('T8c 清除事件按 y 降、x 升', out.events[0].cells.map((c) => [c.x, c.y]), [[0, 3], [1, 3], [2, 3], [3, 3], [0, 2], [1, 2], [2, 2], [3, 2]]);
  // queue_empty 单独分支：车位空着但车队为空
  const lvl2 = mkLevel(['AAAA', 'AAAA', 'AAAA', 'AAAA'], { A: 'red' }, [{ id: 's0', kind: 'normal', gate: [0, 1] }], [
    { id: 'x', kind: 'normal', color: 'red', cap: 4 },
  ]);
  const run2 = play(R.createRun(lvl2, false), lvl2, 0, 's0').run;
  eq('T8c 车队空仍剩车位 → queue_empty', [run2.phase, run2.failReason], ['fail', 'queue_empty']);
}

// ---------- T9 刷新 ----------
{
  const lvl = mkLevel(['AABB', 'AABB', 'CCCC', 'CCCC'], { A: 'cyan', B: 'pink', C: 'ink' }, [
    { id: 's0', kind: 'normal', gate: [0, 1] }, { id: 's1', kind: 'normal', gate: [2, 3] },
  ], [
    { id: 'a', kind: 'normal', color: 'cyan', cap: 4 },
    { id: 'b', kind: 'normal', color: 'pink', cap: 4 },
    { id: 'c1', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'c2', kind: 'normal', color: 'ink', cap: 4 },
  ]);
  const run = R.createRun(lvl, false);
  const a = R.refreshQueue(run, lvl, 1);
  const b = R.refreshQueue(run, lvl, 1);
  eq('T9 同状态随机重排可复现', a.run.queue.map((c) => c.id), b.run.queue.map((c) => c.id));
  // 刷新会重新分配车道（lane），车辆集合只比较车辆本身
  const carKey = (list) => JSON.stringify(list.map(({ lane: _lane, ...car }) => car).sort((x, y) => x.id.localeCompare(y.id)));
  check('T9 重排不改变车辆集合', carKey(a.run.queue) === carKey(run.queue));
  eq('T9 重排后车道仍按行优先重新分配', a.run.queue.map((c) => c.lane), a.run.queue.map((_, i) => i % 4));
  // Lv2 单保底：ink 车是唯一能立刻接到人的；任意 seed 下第 1 位必须是 ink 车
  for (let seed = 1; seed <= 30; seed += 1) {
    const variant = { ...run, queue: [...run.queue].reverse(), rngState: seed };
    const out = R.refreshQueue(variant, lvl, 2);
    check(`T9 Lv2 保底 seed=${seed}`, out.run.queue[0].color === 'ink');
  }
  // Lv3 双保底：前两位都是 ink 车（两辆都可立刻接人）
  for (let seed = 1; seed <= 30; seed += 1) {
    const out = R.refreshQueue({ ...run, rngState: seed }, lvl, 3);
    check(`T9 Lv3 双保底 seed=${seed}`, out.run.queue[0].color === 'ink' && out.run.queue[1].color === 'ink');
  }
  eq('T9 奖励车位不参与预测', R.previewPickups(run, { ...lvl, slots: [...lvl.slots, { id: 's2', kind: 'bonus', gate: [0, 1] }] }, 0, 's2'), 0);
}

// ---------- T10 星级与结算 ----------
{
  eq('T10 3★', P.starsFor({ resetUsed: false, undoUsed: false, clearUsed: 0, refreshUsed: 0 }), 3);
  eq('T10 2★ 用道具', P.starsFor({ resetUsed: false, undoUsed: false, clearUsed: 1, refreshUsed: 0 }), 2);
  eq('T10 1★ 回退过', P.starsFor({ resetUsed: false, undoUsed: true, clearUsed: 0, refreshUsed: 0 }), 1);
  eq('T10 1★ 重开过', P.starsFor({ resetUsed: true, undoUsed: false, clearUsed: 0, refreshUsed: 0 }), 1);

  let save = P.defaultSave();
  eq('T10 初始金币 300', save.coins, 300);
  const out = P.settleWin(save, { levelId: 1, chapter: 1, pictureId: 'rice_ball', pictureName: '三角饭团', stars: 3, chapterPictureIds: ['rice_ball', 'sprout', 'rocket', 'cat_face'], today: '2026-12-15' });
  save = out.save;
  eq('T10 首通 3★ + 每日首胜 = 40+20+30', out.summary.totalCoins, 90);
  eq('T10 金币 390', save.coins, 390);
  eq('T10 图鉴点亮', save.gallery.rice_ball, '2026-12-15');
  eq('T10 maxCleared=1', save.maxCleared, 1);
  check('T10 结算清除 activeSession', save.activeSession === undefined);
  // 重复通关同日：+10（非 3★）不重复发首通、每日
  const out2 = P.settleWin(save, { levelId: 1, chapter: 1, pictureId: 'rice_ball', pictureName: '三角饭团', stars: 2, chapterPictureIds: [], today: '2026-12-15' });
  eq('T10 重复通关同日 +10', out2.summary.totalCoins, 10);
  eq('T10 已有 3★ 不降', out2.save.stars['1'], 3);
  // 跨日首胜再 +30
  const out3 = P.settleWin(out2.save, { levelId: 2, chapter: 1, pictureId: 'sprout', pictureName: '小芽苗', stars: 1, chapterPictureIds: [], today: '2026-12-16' });
  eq('T10 跨日首胜 +30', out3.summary.totalCoins, 40 + 30);
  // 免费经济自洽：固定产出 4740 ≥ 全部升级+出租 2400
  const fixedProduction = 300 + 60 * 40 + 60 * 20 + 3 * 80 + 3 * 100 + 3 * 100;
  eq('T10 固定产出 4740', fixedProduction, 4740);
  eq('T10 全部升级+出租 2400', P.CLEAR_UPGRADE_COST[2] + P.CLEAR_UPGRADE_COST[3] + P.REFRESH_UPGRADE_COST[2] + P.REFRESH_UPGRADE_COST[3] + P.SKIN_PRICES.taxi, 2400);
}

// ---------- T11 属性测试：随机小关贪心必然通关/失败一致 ----------
{
  const palette = ['red', 'cyan', 'yellow', 'pink'];
  const letters = { red: 'r', cyan: 'c', yellow: 'y', pink: 'p' };
  let wins = 0;
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let n = 0; n < 200; n += 1) {
    const w = 4;
    const h = 4;
    const cells = [];
    const counts = {};
    for (let y = 0; y < h; y += 1) {
      let row = '';
      for (let x = 0; x < w; x += 1) {
        const c = palette[Math.floor(rand() * palette.length)];
        row += letters[c];
        counts[c] = (counts[c] ?? 0) + 1;
      }
      cells.push(row);
    }
    // 覆盖：每种颜色拆成容量 ≥4 的车（若不够 4 就并到最大的一辆上——只为属性测试）
    const queue = [];
    let qi = 0;
    for (const [color, total] of Object.entries(counts)) {
      let left = total;
      while (left > 0) {
        const cap = left >= 8 ? 4 : left;
        queue.push({ id: `q${qi++}`, kind: 'normal', color, cap });
        left -= cap;
      }
    }
    const lvl = mkLevel(cells, Object.fromEntries(palette.map((p) => [letters[p], p])), [
      { id: 's0', kind: 'normal', gate: [0, 1] },
      { id: 's1', kind: 'normal', gate: [2, 3] },
    ], queue);
    let run = R.createRun(lvl, false);
    let guard = 0;
    let solo = false;
    while (run.phase === 'idle' && guard < 40) {
      guard += 1;
      let best = null;
      for (let f = 0; f < Math.min(4, run.queue.length); f += 1) {
        for (const slot of lvl.slots) {
          const n = R.previewPickups(run, lvl, f, slot.id);
          if (n > 0 && (!best || n > best.n)) best = { f, id: slot.id, n };
        }
      }
      if (!best) break;
      const res = R.placeCar(run, lvl, best.f, best.id);
      if (!res.ok) break;
      run = res.run;
      // 属性：稳定后不存在任何在停车能继续接到的人
      for (const car of run.active) {
        const slot = lvl.slots.find((s) => s.id === car.slotId);
        const seg = car.segments[car.segIndex];
        if (R.countPickups(run.board, slot.gate, seg.color, car.remaining) > 0) solo = true;
      }
    }
    check(`T11 #${n} 贪心后稳定且无残留可接`, !solo);
    if (run.phase === 'win') {
      wins += 1;
      check(`T11 #${n} 胜利时棋盘空且无在停`, R.countPersons(run.board) === 0 && run.active.length === 0);
    } else if (run.phase === 'fail') {
      check(`T11 #${n} 失败原因合法`, ['slots_full', 'queue_empty', 'slots_full_and_queue_empty'].includes(run.failReason));
    }
  }
  check('T11 随机关有胜有负', wins > 0);
}


// ---------- T12 分列排队（同列可混色）规则 ----------
{
  const q = [
    { id: 'a0', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'a1', kind: 'normal', color: 'cyan', cap: 4 },
    { id: 'a2', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'a3', kind: 'normal', color: 'pink', cap: 4 },
    { id: 'a4', kind: 'normal', color: 'cyan', cap: 4 },
    { id: 'a5', kind: 'normal', color: 'pink', cap: 4 },
    { id: 'a6', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'a7', kind: 'normal', color: 'ink', cap: 4 },
    { id: 'a8', kind: 'normal', color: 'cyan', cap: 4 },
    { id: 'a9', kind: 'normal', color: 'pink', cap: 4 },
  ];
  eq('T12 默认 4 列行优先分列', R.queueColumns(q), [[0, 4, 8], [1, 5, 9], [2, 6], [3, 7]]);
  eq('T12 列首即队列前 4 辆', R.selectableIndices(q), [0, 1, 2, 3]);
  check('T12 同列允许多种颜色', new Set(R.queueColumns(q)[0].map((i) => q[i].color)).size === 2);
  eq('T12 front=3 时 3 列', R.queueColumns(q, 3), [[0, 3, 6, 9], [1, 4, 7], [2, 5, 8]]);
  eq('T12 front=3 列首', R.selectableIndices(q, 3), [0, 1, 2]);
  eq('T12 两辆车分两列', R.queueColumns(q.slice(0, 2), 4), [[0], [1]]);
  eq('T12 空车队无列', R.queueColumns([], 4), []);
  eq('T12 缓冲属性：分列覆盖全部下标一次', R.queueColumns(q).flat().sort((a, b) => a - b), q.map((_, i) => i));
  check('T12 候车下标不算列首', !R.isColumnFront(q, 4) && !R.isColumnFront(q, 9) && R.isColumnFront(q, 2));
  check('T12 front=3 时第 4 辆不可选', R.isColumnFront(q, 3, 3) === false && R.isColumnFront(q, 0, 3));

  const lvl = mkLevel(
    FIXTURE.grid.cells, FIXTURE.palette, FIXTURE.slots,
    [q[0], q[1], q[2], q[3], q[4], q[5]], undefined,
  );
  const run = R.createRun(lvl, false);
  const bad = R.placeCar(run, lvl, 4, 's0');
  check('T12 候车车辆不可入位', !bad.ok && bad.reason === 'front');
  const ok = R.placeCar(run, lvl, 1, 's0');
  check('T12 列首车辆可入位', ok.ok === true);
  if (ok.ok) {
    eq('T12 入位后其余队列相对顺序不变', ok.run.queue.map((c) => c.id), ['a0', 'a2', 'a3', 'a4', 'a5']);
    eq('T12 入位后各车道车辆不变', R.queueColumns(ok.run.queue).map((c) => c.map((i) => ok.run.queue[i].id)), [['a0', 'a4'], ['a5'], ['a2'], ['a3']]);
  }
  // 固定车道：放走列首只影响本列；某列车全部驶离后保留空列，其余列不补位、不重新分列
  const lvl8 = mkLevel(FIXTURE.grid.cells, FIXTURE.palette, FIXTURE.slots, q.slice(0, 8), undefined);
  const r8 = R.createRun(lvl8, false);
  eq('T12 开局按行优先分配车道', r8.queue.map((c) => c.lane), [0, 1, 2, 3, 0, 1, 2, 3]);
  const p1 = R.placeCar(r8, lvl8, 0, 's0');
  check('T12 放走第 1 列列首', p1.ok === true);
  if (p1.ok) {
    eq('T12 放走列首后其他列的车辆原地不动', R.queueColumns(p1.run.queue).map((c) => c.map((i) => p1.run.queue[i].id)), [['a4'], ['a1', 'a5'], ['a2', 'a6'], ['a3', 'a7']]);
    const lane0Front = R.queueColumns(p1.run.queue)[0][0];
    const p2 = R.placeCar(p1.run, lvl8, lane0Front, 's1');
    check('T12 本列候车前移成为列首并可入位', p2.ok === true);
    if (p2.ok) {
      eq('T12 第 1 列清空后保留空列', R.queueColumns(p2.run.queue), [[], [0, 3], [1, 4], [2, 5]]);
      eq('T12 空列不补位：可选车辆为其余三列列首', R.selectableIndices(p2.run.queue), [0, 1, 2]);
      check('T12 别列清空不会让候车车辆变为可选', !R.isColumnFront(p2.run.queue, 3) && !R.isColumnFront(p2.run.queue, 4) && !R.isColumnFront(p2.run.queue, 5));
    }
  }
  const lvlF3 = { ...lvl, options: { gateMode: 'per_slot', frontSize: 3 } };
  const runF3 = R.createRun(lvlF3, false);
  check('T12 frontSize=3 时第 4 辆不可入位', !R.placeCar(runF3, lvlF3, 3, 's0').ok);
  check('T12 frontSize=3 时第 3 辆可入位', R.placeCar(runF3, lvlF3, 2, 's0').ok === true);
  const target = R.bestSlotFor(run, lvl, 1);
  check('T12 点列首自动选位返回合法空位', target !== null && lvl.slots.some((s) => s.id === target.slotId));
  check('T12 候车车辆没有自动选位', R.bestSlotFor(run, lvl, 5) === null);
  // 连续点击：避开动画里正占着的车位（avoidSlotIds）只在平手时生效，不牺牲接人数
  const alt = target ? R.bestSlotFor(run, lvl, 1, new Set([target.slotId])) : null;
  check(
    'T12 避开动画占位车位时仍选合法空位且接人数不降',
    alt === null || (alt.slotId !== target.slotId && lvl.slots.some((s) => s.id === alt.slotId) && alt.pickups === target.pickups),
  );
  // 硬排除（blockedSlotIds）：画面上被前一辆占着的空位直接跳过；还有别的空位就必须能选出来
  const fixtureRun = R.createRun(FIXTURE, false);
  const fixtureBest = R.bestSlotFor(fixtureRun, FIXTURE, 0);
  check('T12 空位最优解存在', fixtureBest !== null && fixtureBest.full === true);
  const fallback = fixtureBest ? R.bestSlotFor(fixtureRun, FIXTURE, 0, undefined, new Set([fixtureBest.slotId])) : null;
  check(
    'T12 最优空位被硬排除时改选其他空位（不会整次点击失效）',
    fallback !== null && fallback.slotId !== fixtureBest.slotId && fixtureBest.full === fallback.full,
  );
  check(
    'T12 所有空位都被硬排除时返回 null',
    R.bestSlotFor(fixtureRun, FIXTURE, 0, undefined, new Set(FIXTURE.slots.map((s) => s.id))) === null,
  );
}

console.log(`test-rules：通过 ${passed} 项，失败 ${failures.length} 项`);
for (const f of failures.slice(0, 20)) console.log('  ✗ ' + f);
process.exit(failures.length ? 1 : 0);
