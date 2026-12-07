#!/usr/bin/env node
// 发布前构建：用 SITE_REPO 构建子路径，然后审计 dist/。
// 只做本地构建和检查；不会 push，也不会改线上。
//
// 用法：
//   node tools/scripts/release.mjs [--site-repo GameSet] [<id>]
//   npm run release -- --site-repo GameSet neon-rush

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { REPO_ROOT, isMain } from './lib/util.mjs';

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：node tools/scripts/release.mjs [--site-repo GameSet] [<id>]');
    console.log('  --site-repo  部署仓库名，决定 /<仓库名>/ 子路径；默认取目录名');
    return;
  }
  const index = args.indexOf('--site-repo');
  const siteRepo = (index >= 0 ? args[index + 1] : process.env.SITE_REPO) || basename(REPO_ROOT);
  const id = args.find((arg) => !arg.startsWith('-') && arg !== siteRepo);
  const env = { ...process.env, SITE_REPO: siteRepo };

  console.log(`构建（SITE_REPO=${siteRepo}）…`);
  const tscBin = join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  const viteBin = join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  for (const bin of [tscBin, viteBin]) {
    if (!existsSync(bin)) {
      console.error(`找不到 ${bin}，先跑 npm install`);
      process.exit(2);
    }
  }
  // 和 npm run build 等价：先类型检查，再 Vite 构建；不经过 shell，Windows 也不会有转义警告
  const typecheck = spawnSync(process.execPath, [tscBin, '--noEmit'], { cwd: REPO_ROOT, stdio: 'inherit', env });
  if (typecheck.status !== 0) process.exit(typecheck.status ?? 1);
  const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: REPO_ROOT, stdio: 'inherit', env });
  if (build.status !== 0) process.exit(build.status ?? 1);

  console.log('\n审计 dist/…');
  const check = spawnSync(process.execPath, [join(REPO_ROOT, 'tools', 'scripts', 'check-dist.mjs'), '--base', `/${siteRepo}/`], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env,
  });
  if (check.status !== 0) process.exit(check.status ?? 1);

  const base = `https://<用户名>.github.io/${siteRepo}/`;
  console.log(`\n本地构建通过。线上地址形如：${base}${id ? `games/${id}/` : ''}`);
  console.log('下一步：git status --short → 只 add 预期文件 → commit → push main → 等 Pages deploy。');
}

if (isMain(import.meta.url)) main();
