#!/usr/bin/env node
// 新游戏脚手架：从 games/dodge 复制一个能跑的垂直切片，并生成 DESIGN / REVIEW 骨架。
// 只创建文件，不覆盖已有目录，不改 package.json / vite.config。
//
// 用法：
//   node tools/scripts/new-game.mjs <id> [中文名] [--order 40] [--dry-run]
//   npm run new:game -- neon-rush "霓虹狂飙"

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, isDir, isMain, slash, today } from './lib/util.mjs';

function pascal(id) {
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
}

function nextOrder(gamesDir) {
  let max = 0;
  if (!existsSync(gamesDir)) return 10;
  for (const entry of readdirSync(gamesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(gamesDir, entry.name, 'game.json');
    if (!existsSync(file)) continue;
    try {
      const meta = JSON.parse(readFileSync(file, 'utf8'));
      if (typeof meta.order === 'number') max = Math.max(max, meta.order);
    } catch {
      // 坏掉的 game.json 不参与排序
    }
  }
  return max + 10;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h') || !args.length) {
    console.log('用法：node tools/scripts/new-game.mjs <id> [中文名] [--order 40] [--dry-run]');
    console.log('  id 只能用小写字母、数字和连字符，例如 neon-rush');
    process.exit(args.length ? 0 : 2);
  }
  const positional = args.filter((arg) => !arg.startsWith('-'));
  const id = positional[0];
  const name = positional[1] ?? id;
  const orderIndex = args.indexOf('--order');
  const dryRun = args.includes('--dry-run');

  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    console.error(`id "${id}" 不合格：只能用小写字母、数字和连字符，且不能以连字符开头。`);
    process.exit(2);
  }
  const gamesDir = join(REPO_ROOT, 'games');
  const target = join(gamesDir, id);
  if (existsSync(target)) {
    console.error(`games/${id} 已经存在，不覆盖。`);
    process.exit(2);
  }
  const template = join(gamesDir, 'dodge');
  if (!isDir(template)) {
    console.error('找不到模板 games/dodge/');
    process.exit(2);
  }

  const className = pascal(id);
  if (!className) {
    console.error(`无法从 id "${id}" 生成类名`);
    process.exit(2);
  }
  const order = orderIndex >= 0 ? Number(args[orderIndex + 1]) : nextOrder(gamesDir);
  if (!Number.isFinite(order)) {
    console.error('--order 必须是数字');
    process.exit(2);
  }

  const files = [];
  const add = (path, content) => files.push({ path, content });

  // 入口页：只改标题
  const index = readFileSync(join(template, 'index.html'), 'utf8').replace('方块躲避', name);
  add(join(target, 'index.html'), index);

  // 游戏类：从 Dodge 复制并改类名/文件名
  const gameSource = readFileSync(join(template, 'Dodge.ts'), 'utf8').replace(/\bDodge\b/g, className);
  add(join(target, `${className}.ts`), gameSource);

  const mainSource = readFileSync(join(template, 'main.ts'), 'utf8').replace(/\bDodge\b/g, className);
  add(join(target, 'main.ts'), mainSource);

  const meta = {
    title: name,
    description: `一句话介绍 ${name} 的玩法。`,
    tags: [],
    order,
    controls: '← → 或 A D 左右移动；手机按住屏幕，朝手指的方向拖动。',
  };
  add(join(target, 'game.json'), `${JSON.stringify(meta, null, 2)}\n`);

  const designTemplate = readFileSync(join(REPO_ROOT, 'docs', 'templates', 'DESIGN.md'), 'utf8')
    .replaceAll('<游戏中文名>', name)
    .replaceAll('<id>', id)
    .replace('- 参考的原版：', '- 参考的原版：（待填）')
    .replace('- 原版来源（链接，或小游戏名称 + 搜索入口）与访问日期：', `- 原版来源（链接，或小游戏名称 + 搜索入口）与访问日期：（待填，访问日期 ${today()}）`);
  add(join(target, 'DESIGN.md'), designTemplate);

  const reviewTemplate = readFileSync(join(REPO_ROOT, 'docs', 'templates', 'REVIEW.md'), 'utf8')
    .replaceAll('<id>', id)
    .replace('- 官方页面：', `- 官方页面：（待填，访问日期 ${today()}）`);
  add(join(target, 'REVIEW.md'), reviewTemplate);

  if (dryRun) {
    console.log(`将创建 games/${id}/（类名 ${className}，order ${order}）：`);
    for (const file of files) console.log(`  ${slash(file.path)}`);
    return;
  }

  mkdirSync(target, { recursive: true });
  for (const file of files) writeFileSync(file.path, file.content, 'utf8');

  console.log(`已创建 games/${id}/：`);
  for (const file of files) console.log(`  ${slash(file.path)}`);
  console.log(`
下一步：
1. 填 DESIGN.md 和 REVIEW.md，把原版来源（链接，或小游戏名称 + 搜索入口）、访问日期、截图索引补齐；
2. npm run check:game -- ${id} --gate G2
3. npm run dev，打开 /games/${id}/ 跑通开始 → 一局 → 结算 → 重开；
4. npm run smoke -- ${id}，桌面和手机截图会写到 games/${id}/analysis/smoke/。`);
}

if (isMain(import.meta.url)) main();
