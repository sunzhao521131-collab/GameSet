#!/usr/bin/env node
// 构建产物审计：每条游戏路由都在、页面引用的资源都存在、没有源码/密钥/分析产物混进 dist/。
//
// 用法：
//   node tools/scripts/check-dist.mjs [--base /GameSet/] [--json]
//   SITE_REPO=GameSet npm run check:dist
//
// 注意：dist/ 是用哪个 base 构建的，检查时就要用同一个 SITE_REPO，否则子路径检查不准。

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { REPO_ROOT, formatBytes, isDir, isFile, isMain, walkFiles } from './lib/util.mjs';

const FORBIDDEN_NAMES = new Set([
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  '.env',
  '.env.local',
  '.env.production',
  'vite.config.ts',
  'tsconfig.json',
]);

const FORBIDDEN_EXT = new Set(['.map', '.ts', '.tsx', '.ps1', '.sh']);

function baseFromEnv() {
  const repo = (process.env.SITE_REPO ?? '').split(/[/\\]+/).filter(Boolean).at(-1);
  if (!repo || repo.endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

function forbiddenReason(file) {
  const name = file.split(/[/\\]/).at(-1);
  const lower = name.toLowerCase();
  if (FORBIDDEN_NAMES.has(lower)) return '源码/环境文件';
  if (lower.startsWith('.env')) return '环境文件';
  if (lower.endsWith('.pem') || lower.endsWith('.key') || lower === 'id_rsa') return '密钥文件';
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.')) : '';
  if (FORBIDDEN_EXT.has(ext)) return '源码或 sourcemap';
  const path = file.replace(/\\/g, '/');
  if (path.includes('/analysis/') || path.includes('/tools/')) return '开发分析/工具链';
  return '';
}

function check(root = REPO_ROOT, base = baseFromEnv()) {
  const dist = join(root, 'dist');
  const results = [];
  const fail = (message, detail) => results.push({ level: 'fail', message, ...(detail ? { detail } : {}) });
  const warn = (message, detail) => results.push({ level: 'warn', message, ...(detail ? { detail } : {}) });
  const pass = (message, detail) => results.push({ level: 'pass', message, ...(detail ? { detail } : {}) });

  if (!isDir(dist)) {
    fail('dist/ 不存在，先跑 npm run build');
    return { base, results, ok: false };
  }

  // 每条游戏路由
  const gamesDir = join(root, 'games');
  const gameIds = existsSync(gamesDir)
    ? walkDirs(gamesDir).filter((id) => isFile(join(gamesDir, id, 'index.html')))
    : [];
  for (const id of gameIds) {
    const built = join(dist, 'games', id, 'index.html');
    if (isFile(built)) pass(`路由存在：/games/${id}/`);
    else fail(`缺少构建路由：dist/games/${id}/index.html`);
  }

  // 禁止出现的东西
  const files = walkFiles(dist, { skip: [], filter: () => true });
  for (const file of files) {
    const reason = forbiddenReason(file);
    if (reason) fail(`dist/ 里不应出现${reason}：${relative(dist, file)}`);
  }

  // HTML 引用
  const htmlFiles = files.filter((file) => file.endsWith('.html'));
  let checkedRefs = 0;
  for (const htmlFile of htmlFiles) {
    const html = readFileSync(htmlFile, 'utf8');
    if (html.includes('/src/')) fail(`${relative(dist, htmlFile)} 引用了开发路径 /src/`);
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (/^(https?:)?\/\//.test(ref) || ref.startsWith('data:') || ref.startsWith('#') || ref.startsWith('mailto:')) {
        continue;
      }
      checkedRefs += 1;
      let path = ref;
      if (path.startsWith(base)) path = path.slice(base.length);
      else if (path.startsWith('/')) path = path.slice(1);
      path = path.split(/[?#]/)[0];
      if (!path) continue;
      if (!isFile(join(dist, path))) {
        fail(`${relative(dist, htmlFile)} 引用的文件不存在：${ref}`);
      }
    }
  }
  pass(`检查了 ${checkedRefs} 个 HTML 资源引用`);

  // 构建 base 一致性：用 SITE_REPO 检查时，资源应该带同样的前缀
  if (base !== '/') {
    const first = htmlFiles.find((file) => file.endsWith('index.html'));
    if (first) {
      const html = readFileSync(first, 'utf8');
      const asset = html.match(/(?:src|href)="(\/assets\/[^"]+)"/);
      if (asset) {
        warn(`dist/ 像是用 base "/" 构建的，但检查用的是 "${base}"`, '用同一个 SITE_REPO 重新 build 再检查');
      }
    }
  }

  // 体积
  let total = 0;
  const sizes = [];
  for (const file of files) {
    const size = statSync(file).size;
    total += size;
    sizes.push({ file, size });
  }
  sizes.sort((a, b) => b.size - a.size);
  for (const item of sizes.slice(0, 5)) {
    const label = relative(dist, item.file);
    if (item.size > 5 * 1024 * 1024) warn(`大文件：${label} ${formatBytes(item.size)}`);
    else pass(`最大文件：${label} ${formatBytes(item.size)}`);
  }
  console.log(`dist/ 共 ${files.length} 个文件，${formatBytes(total)}`);

  return { base, results, ok: !results.some((result) => result.level === 'fail') };
}

function walkDirs(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(entry.name);
  }
  return out;
}

function print(report) {
  console.log(`GameSet dist 检查（base ${report.base}）\n`);
  for (const item of report.results) {
    const mark = item.level === 'fail' ? '✗' : item.level === 'warn' ? '!' : '✓';
    console.log(`  ${mark} ${item.message}${item.detail ? `（${item.detail}）` : ''}`);
  }
  console.log('');
  console.log(report.ok ? '结果：通过。' : '结果：失败。');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：node tools/scripts/check-dist.mjs [--base /GameSet/] [--json]');
    console.log('  --base  站点子路径，默认从 SITE_REPO 推导');
    console.log('  --json  输出机器可读结果');
    return;
  }
  const baseIndex = args.indexOf('--base');
  const base = baseIndex >= 0 ? args[baseIndex + 1] : baseFromEnv();
  const report = check(REPO_ROOT, base);
  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else print(report);
  process.exit(report.ok ? 0 : 1);
}

if (isMain(import.meta.url)) main();
