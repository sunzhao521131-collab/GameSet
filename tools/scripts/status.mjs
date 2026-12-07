#!/usr/bin/env node
// 状态快照：扫描所有游戏，打印门禁和关键事实；--write 时只更新 ROADMAP 的自动区块。
// 人工列（负责人、分支、备注）仍然手写，脚本不会碰。
//
// 用法：
//   node tools/scripts/status.mjs [--write] [--json]
//   npm run status

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkGame } from './check-game.mjs';
import { REPO_ROOT, isFile, isMain, readJson, rel, today } from './lib/util.mjs';

const START = '<!-- AUTO:START -->';
const END = '<!-- AUTO:END -->';

function collect(root = REPO_ROOT) {
  const gamesDir = join(root, 'games');
  if (!existsSync(gamesDir)) return [];
  const games = [];
  for (const entry of readdirSync(gamesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const id = entry.name;
    const dir = join(gamesDir, id);
    const metaFile = join(dir, 'game.json');
    if (!isFile(metaFile)) continue;
    const meta = readJson(metaFile).value ?? {};
    const report = checkGame(id, { gate: 'G5', root });
    const controls = typeof meta.controls === 'string' ? meta.controls.trim() : '';
    const smoke = readJson(join(dir, 'analysis', 'smoke', 'report.json')).value;
    games.push({
      id,
      title: typeof meta.title === 'string' ? meta.title : '',
      gate: report.passedGate ?? '—',
      design: isFile(join(dir, 'DESIGN.md')),
      review: isFile(join(dir, 'REVIEW.md')),
      mobile: /手机|触屏|触摸|按住|拖动|点按|滑动|屏幕/.test(controls),
      controls: Boolean(controls),
      thumbnail: typeof meta.thumbnail === 'string' && isFile(join(dir, meta.thumbnail)),
      smoke: smoke?.ok === true,
      fails: report.fails.length,
      warns: report.warns.length,
    });
  }
  return games.sort((a, b) => a.id.localeCompare(b.id));
}

function mark(value) {
  return value ? '✓' : '✗';
}

function table(games) {
  const header = ['id', '门禁', 'DESIGN', 'REVIEW', '手机', 'controls', '缩略图', 'smoke', '失败', '警告'];
  const rows = games.map((game) => [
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
  return [line(header), widths.map((width) => '-'.repeat(width)).join('  '), ...rows.map(line)].join('\n');
}

function markdownTable(games) {
  const header = ['id', '门禁', 'DESIGN', 'REVIEW', '手机', 'controls', '缩略图', 'smoke', '失败', '警告'];
  const rows = games.map((game) => [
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
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function autoBlock(games) {
  return `${START}
<!-- 由 npm run status --write 生成，请不要手改这一段 -->

最后更新：${today()}

${markdownTable(games)}

${END}`;
}

function writeRoadmap(games) {
  const file = join(REPO_ROOT, 'docs', 'ROADMAP.md');
  const old = isFile(file) ? readFileSync(file, 'utf8') : '# GameSet 开发状态板\n';
  const startIndex = old.indexOf(START);
  const endIndex = old.indexOf(END);
  let next;
  if (startIndex >= 0 && endIndex > startIndex) {
    next = old.slice(0, startIndex) + autoBlock(games) + old.slice(endIndex + END.length);
  } else {
    next = `${old.trimEnd()}\n\n## 自动事实（status 生成）\n\n${autoBlock(games)}\n`;
  }
  writeFileSync(file, next, 'utf8');
  console.log(`已更新 ${rel(REPO_ROOT, file)} 的自动区块。`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：node tools/scripts/status.mjs [--write] [--json]');
    console.log('  --write  更新 docs/ROADMAP.md 的 <!-- AUTO --> 区块');
    console.log('  --json   输出机器可读结果');
    return;
  }
  const games = collect();
  if (args.includes('--json')) console.log(JSON.stringify(games, null, 2));
  else console.log(table(games));
  if (args.includes('--write')) writeRoadmap(games);
}

if (isMain(import.meta.url)) main();
