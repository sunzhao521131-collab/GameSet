#!/usr/bin/env node
// 仓库级检查：所有游戏的公共不变量 + 状态总览。
// 默认只对“结构性问题”返回非零，WIP 游戏的 G2/G4 缺项只报告，方便 CI 在开发期保持绿色。
// 发布前请对单个游戏跑 check-game.mjs --gate G5。
//
// 用法：
//   node tools/scripts/check-repo.mjs [--strict] [--json]
//   npm run check:repo

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkGame } from './check-game.mjs';
import { REPO_ROOT, isFile, isMain, readJson, rel } from './lib/util.mjs';

const HARD_FAILS = [
  /^找不到 games\//,
  /game\.json 不存在或不是合法 JSON/,
  /game\.json 缺少 (title|description)/,
  /^缺少 index\.html$/,
  /^缺少 main\.ts$/,
  /^index\.html 缺少 <div id="app">$/,
  /^index\.html 缺少 lang="zh-CN"$/,
  /^index\.html 没有引用 \.\/main\.ts$/,
];

function isHardFail(item) {
  return item.level === 'fail' && HARD_FAILS.some((pattern) => pattern.test(item.message));
}

function collect(root = REPO_ROOT) {
  const gamesDir = join(root, 'games');
  const ids = existsSync(gamesDir)
    ? readdirSync(gamesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

  const games = [];
  const problems = [];
  for (const id of ids) {
    const dir = join(gamesDir, id);
    const hasEntry = isFile(join(dir, 'index.html'));
    const hasMeta = isFile(join(dir, 'game.json'));
    if (!hasEntry && !hasMeta) {
      problems.push({ level: 'warn', id, message: '只有分析产物，没有游戏入口', detail: rel(root, dir) });
      continue;
    }
    if (hasEntry && !hasMeta) {
      problems.push({ level: 'fail', id, message: '有 index.html 但没有 game.json，首页不会出现这张卡片' });
    }

    const report = checkGame(id, { gate: 'G5', root });
    const meta = hasMeta ? readJson(join(dir, 'game.json')).value ?? {} : {};
    const controls = typeof meta.controls === 'string' ? meta.controls.trim() : '';
    const thumb = typeof meta.thumbnail === 'string' ? join(dir, meta.thumbnail) : '';
    const design = isFile(join(dir, 'DESIGN.md'));
    const review = isFile(join(dir, 'REVIEW.md'));
    const smoke = readJson(join(dir, 'analysis', 'smoke', 'report.json')).value;
    const hardFails = report.fails.filter(isHardFail);

    games.push({
      id,
      title: typeof meta.title === 'string' ? meta.title : '',
      gate: report.passedGate ?? '—',
      design,
      review,
      mobile: /手机|触屏|触摸|按住|拖动|点按|滑动|屏幕/.test(controls),
      controls: Boolean(controls),
      thumbnail: Boolean(thumb) && isFile(thumb),
      smoke: smoke?.ok === true,
      fails: report.fails.length,
      warns: report.warns.length,
      hardFails: hardFails.map((item) => item.message),
    });

    for (const item of hardFails) problems.push({ level: 'fail', id, message: item.message });
  }

  // order 冲突只提示一次，避免每个游戏重复报
  const byOrder = new Map();
  for (const game of games) {
    const meta = readJson(join(gamesDir, game.id, 'game.json')).value;
    if (typeof meta?.order !== 'number') continue;
    const list = byOrder.get(meta.order) ?? [];
    list.push(game.id);
    byOrder.set(meta.order, list);
  }
  for (const [order, list] of byOrder) {
    if (list.length > 1) {
      problems.push({ level: 'warn', id: list.join(' / '), message: `order ${order} 重复`, detail: '首页排序可能不稳定' });
    }
  }

  return { games, problems };
}

function mark(value) {
  return value ? '✓' : '✗';
}

function print(result) {
  console.log('GameSet 仓库检查\n');
  const header = ['id', '门禁', 'DESIGN', 'REVIEW', '手机', 'controls', '缩略图', 'smoke', '失败', '警告'];
  const rows = result.games.map((game) => [
    game.id,
    game.gate,
    mark(game.design),
    mark(game.review),
    mark(game.mobile),
    mark(game.controls),
    mark(game.thumbnail),
    mark(game.smoke),
    String(game.fails),
    String(game.warns),
  ]);
  const widths = header.map((title, index) => Math.max(title.length, ...rows.map((row) => row[index].length)));
  const line = (row) => row.map((cell, index) => cell.padEnd(widths[index])).join('  ');
  console.log(line(header));
  console.log(widths.map((width) => '-'.repeat(width)).join('  '));
  for (const row of rows) console.log(line(row));
  console.log('');

  if (result.problems.length) {
    console.log('需要处理：');
    for (const problem of result.problems) {
      const mark = problem.level === 'fail' ? '✗' : '!';
      console.log(`  ${mark} ${problem.id}: ${problem.message}${problem.detail ? `（${problem.detail}）` : ''}`);
    }
  } else {
    console.log('没有结构性问题。');
  }
  const hard = result.problems.filter((problem) => problem.level === 'fail').length;
  console.log(`\n结构性问题 ${hard} 项；单款游戏的发布门禁请跑 npm run check:game -- <id> --gate G5。`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：node tools/scripts/check-repo.mjs [--strict] [--json]');
    console.log('  --strict  任何游戏的任何失败都返回非零（WIP 游戏会红）');
    console.log('  --json    输出机器可读结果');
    return;
  }
  const result = collect();
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else print(result);

  const hard = result.problems.filter((problem) => problem.level === 'fail').length;
  const anyFail = result.games.some((game) => game.fails > 0);
  const strict = args.includes('--strict');
  process.exit(hard > 0 || (strict && anyFail) ? 1 : 0);
}

if (isMain(import.meta.url)) main();
