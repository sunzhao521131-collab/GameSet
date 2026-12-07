#!/usr/bin/env node
// 原版分析脚手架：建 analysis/ 目录，生成 craft-anything 的 01/02/03 调用、
// ANALYSIS.md 和 REVIEW.md 骨架。加 --run 会直接跑页面抓取并导出截图。
//
// 用法：
//   node tools/scripts/analyze-game.mjs <id> <原版URL> [--run] [--force]
//   npm run analyze -- merge-snake "https://example.com/game"
//
// 净室提醒：只抓访客可见信息；不登录、不提交表单、不下载原版游戏包。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, isFile, isMain, slash, today } from './lib/util.mjs';

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h') || args.length < 2) {
    console.log('用法：node tools/scripts/analyze-game.mjs <id> <原版URL> [--run] [--force]');
    console.log('  --run    直接跑 craft-anything 抓取并导出截图（需要已安装 CLI）');
    console.log('  --force  覆盖已存在的 REVIEW.md / ANALYSIS.md / 调用 JSON');
    process.exit(args.length ? 0 : 2);
  }
  const id = args[0];
  const url = args[1];
  const run = args.includes('--run');
  const force = args.includes('--force');

  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    console.error(`id "${id}" 不合格：只能用小写字母、数字和连字符。`);
    process.exit(2);
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    console.error(`URL 不合法：${url}`);
    process.exit(2);
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    console.error('只支持 http/https 页面');
    process.exit(2);
  }

  const root = slash(REPO_ROOT);
  const gameDir = join(REPO_ROOT, 'games', id);
  const analysis = join(gameDir, 'analysis');
  const paths = {
    schema: join(analysis, 'craft', 'calls', '01-schema.json'),
    capture: join(analysis, 'craft', 'calls', '02-capture.json'),
    record: join(analysis, 'craft', 'calls', '03-record.json'),
    cany: join(analysis, `${id}.cany`),
    site: join(analysis, 'capture', 'site'),
    states: join(analysis, 'capture', 'states'),
    screenshots: join(analysis, 'capture', 'screenshots'),
    runs: join(analysis, 'craft', 'runs'),
  };
  for (const dir of [
    join(analysis, 'craft', 'calls'),
    paths.runs,
    join(analysis, 'capture'),
    join(analysis, 'reference'),
    join(analysis, 'playtest'),
  ]) {
    mkdirSync(dir, { recursive: true });
  }

  const writeIfNeeded = (file, content) => {
    if (existsSync(file) && !force) {
      console.log(`保留已有文件：${slash(file)}（--force 可覆盖）`);
      return false;
    }
    writeFileSync(file, content, 'utf8');
    console.log(`写入：${slash(file)}`);
    return true;
  };

  writeIfNeeded(paths.schema, `${JSON.stringify([{ toolsets: true }, { enable: 'all' }, { list_tools: true }], null, 2)}\n`);

  const captureCalls = [
    {
      call: 'core_brief_write',
      arguments: {
        question: `How does the web game "${id}" present and structure itself, so that an original game in the same genre can be designed from what a visitor sees?`,
        purpose: 'Learning how the game is put together before designing and building an original game of the same genre.',
        targets: [url],
        constraints: [
          'Clean room: only what a visitor sees (screenshots, visible text, measured layout); nothing inside the original is read',
          'No sign-in, no form submission, no ad clicks',
        ],
        done_when:
          'Page captured at desktop and phone widths, visible text and layout recorded, page states captured, open gameplay questions listed.',
      },
    },
    {
      call: 'core_plan_update',
      arguments: {
        steps: [
          { title: 'Open the game page in the private browser', status: 'doing' },
          { title: 'Screenshot the game canvas once the build has loaded', status: 'todo' },
          { title: 'Capture the page at 1440 and 390 CSS px', status: 'todo' },
          { title: 'Record findings, open questions and handoff', status: 'todo' },
        ],
      },
    },
    {
      call: 'web_site_open',
      arguments: { url, width: 1440, height: 900, settle_ms: 6000, headless: true, timeout_secs: 150 },
      timeout_secs: 240,
    },
    { pause_ms: 45000 },
    { call: 'web_page_screenshot_take', arguments: {}, timeout_secs: 120 },
    { pause_ms: 45000 },
    { call: 'web_page_screenshot_take', arguments: {}, timeout_secs: 120 },
    {
      call: 'web_site_capture',
      arguments: {
        output_directory: paths.site.replace(/\\/g, '/'),
        widths: [1440, 390],
        max_height: 12000,
        include_html: true,
        noise_pass: true,
        timeout_secs: 240,
      },
      timeout_secs: 400,
    },
    {
      call: 'web_page_states_capture',
      arguments: {
        output_directory: paths.states.replace(/\\/g, '/'),
        max_states: 6,
        width: 1440,
        timeout_secs: 150,
      },
      timeout_secs: 300,
    },
    { call: 'core_evidence_show', arguments: { detail: 'summary' } },
    { call: 'core_session_show', arguments: {} },
    { call: 'web_site_close', arguments: {} },
  ];
  writeIfNeeded(paths.capture, `${JSON.stringify(captureCalls, null, 2)}\n`);

  const recordCalls = [
    { call: 'core_investigation_show', arguments: {} },
    {
      call: 'core_finding_record',
      arguments: {
        confidence: 'observed',
        evidence_ids: ['ev_REPLACE_ME'],
        statement: '（填一条只靠截图/可见文本能确认的事实）',
      },
    },
    {
      call: 'core_hypothesis_record',
      arguments: { claim: '（填推断）', prediction: '（填可验证的预测）' },
    },
    {
      call: 'core_unknown_add',
      arguments: {
        question: '（填未确认的问题）',
        severity: 'high',
        domain: 'gameplay',
        probes: ['（怎么验证）'],
      },
    },
    {
      call: 'core_handoff_write',
      arguments: { text: 'Page capture is complete. Gameplay was observed by hand; see analysis/ANALYSIS.md.' },
    },
    { call: 'core_evidence_export', arguments: { path: `${root}/games/${id}/analysis/craft/evidence-bundle.json` } },
    {
      call: 'core_report_write',
      arguments: {
        format: 'markdown',
        include_evidence: true,
        path: `${root}/games/${id}/analysis/craft-report.md`,
      },
    },
  ];
  writeIfNeeded(paths.record, `${JSON.stringify(recordCalls, null, 2)}\n`);

  const date = today();
  const analysisTemplate = readFileSync(join(REPO_ROOT, 'docs', 'templates', 'ANALYSIS.md'), 'utf8')
    .replaceAll('<原版名>', id)
    .replaceAll('<id>', id)
    .replace('- 原版链接（官方页面 / 商店页 / 视频）：', `- 原版链接（官方页面 / 商店页 / 视频）：${url}`)
    .replace('- 访问日期：', `- 访问日期：${date}`)
    .replace(
      '- 复核包：`games/<id>/REVIEW.md`',
      `- 复核包：\`games/${id}/REVIEW.md\``,
    );
  writeIfNeeded(join(analysis, 'ANALYSIS.md'), analysisTemplate);

  const reviewFile = join(gameDir, 'REVIEW.md');
  if (!isFile(reviewFile) || force) {
    const reviewTemplate = readFileSync(join(REPO_ROOT, 'docs', 'templates', 'REVIEW.md'), 'utf8')
      .replaceAll('<id>', id)
      .replace('- 官方页面：', `- 官方页面：${url}`)
      .replace('- 访问日期：', `- 访问日期：${date}`);
    writeFileSync(reviewFile, reviewTemplate, 'utf8');
    console.log(`写入：${slash(reviewFile)}`);
  } else {
    console.log(`保留已有文件：${slash(reviewFile)}（--force 可覆盖）`);
  }

  if (!run) {
    console.log(`
下一步：
1. 先跑 schema 会话，确认工具参数：
   node tools/scripts/ca-mcp-run.mjs tools/craft-anything-cli/craft-anything-cli.exe \\
     games/${id}/analysis/craft/calls/01-schema.json --out games/${id}/analysis/craft/runs/01-schema \\
     -- --project games/${id}/analysis/${id}.cany
2. 抓页面（需要浏览器）：
   node tools/scripts/ca-mcp-run.mjs tools/craft-anything-cli/craft-anything-cli.exe \\
     games/${id}/analysis/craft/calls/02-capture.json --out games/${id}/analysis/craft/runs/02-capture \\
     -- --project games/${id}/analysis/${id}.cany --allow-run
3. 导出截图：
   node tools/scripts/ca-extract-screenshots.mjs games/${id}/analysis/craft/runs/02-capture \\
     games/${id}/analysis/capture/screenshots
4. 手动试玩，填 ANALYSIS.md / REVIEW.md 的截图索引。`);
    return;
  }

  const cli = join(REPO_ROOT, 'tools', 'craft-anything-cli', 'craft-anything-cli.exe');
  if (!isFile(cli)) {
    console.error('找不到 tools/craft-anything-cli/craft-anything-cli.exe，先按 docs/tools/craft-anything.md 安装。');
    process.exit(2);
  }
  if (existsSync(paths.site) || existsSync(paths.states)) {
    console.error('capture/site 或 capture/states 已存在；craft-anything 要求输出目录不存在。删掉旧目录再跑。');
    process.exit(2);
  }

  const runCapture = spawnSync(
    process.execPath,
    [
      join(REPO_ROOT, 'tools', 'scripts', 'ca-mcp-run.mjs'),
      cli,
      paths.capture,
      '--out',
      join(paths.runs, '02-capture'),
      '--',
      '--project',
      paths.cany,
      '--allow-run',
    ],
    { cwd: REPO_ROOT, stdio: 'inherit' },
  );
  if (runCapture.status !== 0) process.exit(runCapture.status ?? 1);

  const extract = spawnSync(
    process.execPath,
    [
      join(REPO_ROOT, 'tools', 'scripts', 'ca-extract-screenshots.mjs'),
      join(paths.runs, '02-capture'),
      paths.screenshots,
    ],
    { cwd: REPO_ROOT, stdio: 'inherit' },
  );
  process.exit(extract.status ?? 0);
}

if (isMain(import.meta.url)) main();
