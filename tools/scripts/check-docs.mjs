#!/usr/bin/env node
// 文档自检：相对链接能解析、代码围栏成对、模板和命令索引没有漏。
//
// 用法：
//   node tools/scripts/check-docs.mjs
//   npm run check:docs

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { REPO_ROOT, isFile, isMain, rel, walkFiles } from './lib/util.mjs';

const REQUIRED_FILES = [
  'README.md',
  'AGENTS.md',
  'docs/game-development-workflow.md',
  'docs/templates/ANALYSIS.md',
  'docs/templates/DESIGN.md',
  'docs/templates/REVIEW.md',
  'docs/templates/SESSION.md',
  'docs/tools/craft-anything.md',
  'docs/tools/forma.md',
  'docs/tools/earshot.md',
  'docs/tools/checks.md',
  'docs/ROADMAP.md',
];

const REQUIRED_IN_WORKFLOW = [
  'check:game',
  'check:repo',
  'check:dist',
  'smoke',
  'AGENTS.md',
];

const TEMPLATE_KEYWORDS = {
  'docs/templates/DESIGN.md': ['手机', '验收标准', '资产', '非目标'],
  'docs/templates/REVIEW.md': ['原版链接', '截图索引', '访问日期'],
  'docs/templates/ANALYSIS.md': ['核心循环', '操作', '未验证'],
  'docs/templates/SESSION.md': ['下一步', '已改文件'],
};

function check(root = REPO_ROOT) {
  const results = [];
  const fail = (message, detail) => results.push({ level: 'fail', message, ...(detail ? { detail } : {}) });
  const warn = (message, detail) => results.push({ level: 'warn', message, ...(detail ? { detail } : {}) });
  const pass = (message) => results.push({ level: 'pass', message });

  for (const file of REQUIRED_FILES) {
    if (isFile(join(root, file))) pass(`存在：${file}`);
    else fail(`缺少必需文档：${file}`);
  }

  const docs = [
    join(root, 'README.md'),
    join(root, 'AGENTS.md'),
    ...walkFiles(join(root, 'docs'), {
      skip: ['node_modules', '.git', 'dist', 'analysis'],
      filter: (file) => file.endsWith('.md'),
    }),
  ].filter((file) => isFile(file));

  let links = 0;
  for (const file of docs) {
    const text = readFileSync(file, 'utf8');
    const fences = text.split(/\r?\n/).filter((line) => /^\s*```/.test(line)).length;
    if (fences % 2 !== 0) fail(`${rel(root, file)} 的代码围栏没有闭合`);

    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      let target = match[1].trim();
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      target = target.split(/\s+["']/)[0];
      if (!target || /^(https?:|mailto:|tel:|data:|#)/.test(target)) continue;
      const [pathPart] = target.split('#');
      if (!pathPart) continue;
      let decoded = pathPart;
      try {
        decoded = decodeURIComponent(pathPart);
      } catch {
        // 保持原样
      }
      const resolved = decoded.startsWith('/') ? join(root, decoded) : resolve(dirname(file), decoded);
      links += 1;
      if (!existsSync(resolved)) {
        fail(`${rel(root, file)} 的链接不存在：${target}`);
      }
    }
  }
  pass(`检查了 ${links} 个相对链接`);

  const workflow = join(root, 'docs/game-development-workflow.md');
  if (isFile(workflow)) {
    const text = readFileSync(workflow, 'utf8');
    for (const keyword of REQUIRED_IN_WORKFLOW) {
      if (text.includes(keyword)) pass(`工作流文档提到 ${keyword}`);
      else fail(`工作流文档没有提到 ${keyword}（命令和文档脱节了）`);
    }
  }

  for (const [file, keywords] of Object.entries(TEMPLATE_KEYWORDS)) {
    const full = join(root, file);
    if (!isFile(full)) continue;
    const text = readFileSync(full, 'utf8');
    for (const keyword of keywords) {
      if (!text.includes(keyword)) fail(`${file} 缺少模板项：${keyword}`);
    }
  }

  return { results, ok: !results.some((result) => result.level === 'fail') };
}

function print(report) {
  console.log('GameSet 文档检查\n');
  let failures = 0;
  let warnings = 0;
  for (const item of report.results) {
    if (item.level === 'pass') continue;
    const mark = item.level === 'fail' ? '✗' : '!';
    console.log(`  ${mark} ${item.message}${item.detail ? `（${item.detail}）` : ''}`);
    if (item.level === 'fail') failures += 1;
    else warnings += 1;
  }
  if (!failures && !warnings) console.log('  ✓ 链接、围栏和模板都正常。');
  console.log(`\n结果：${failures} 项失败，${warnings} 项警告。`);
}

function main() {
  const report = check();
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else print(report);
  process.exit(report.ok ? 0 : 1);
}

if (isMain(import.meta.url)) main();
