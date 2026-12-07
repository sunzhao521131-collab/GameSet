#!/usr/bin/env node
// 双端 smoke：构建 → 起 vite preview → 用无头 Chrome 在桌面、手机竖屏、手机横屏各跑一遍。
// 检查页面能加载、开始按钮能点、没有控制台报错/404；截图存到 games/<id>/analysis/smoke/。
// 它不能替代真机触控和音频测试，只能证明“能打开、能开始、没报错”。
//
// 用法：
//   node tools/scripts/smoke-game.mjs <id> [--build] [--site-repo GameSet]
//        [--viewports desktop,mobile-portrait,mobile-landscape] [--angle d3d11]
//   npm run smoke -- dodge

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { REPO_ROOT, isDir, isFile, isMain, slash, today } from './lib/util.mjs';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 720, mobile: false },
  { name: 'mobile-portrait', width: 390, height: 844, mobile: true },
  { name: 'mobile-landscape', width: 844, height: 390, mobile: true },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function baseFrom(siteRepo) {
  const repo = (siteRepo ?? '').split(/[/\\]+/).filter(Boolean).at(-1);
  if (!repo || repo.endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

/** 从已构建的 HTML 里推断 base，避免 dist 是用 SITE_REPO 构建、preview 却按根路径启动 */
function detectBase(distRoute) {
  if (!isFile(distRoute)) return '/';
  const html = readFileSync(distRoute, 'utf8');
  const match = html.match(/(?:src|href)="(\/[^"]*?\/)?assets\//);
  return match?.[1] ?? '/';
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: 'manual' });
      if (response.status >= 200 && response.status < 400) return true;
    } catch {
      // 还没起来
    }
    await sleep(250);
  }
  return false;
}

function runBrowserShot({ root, url, outDir, viewport, angle, chrome, timeout, gameDir }) {
  mkdirSync(outDir, { recursive: true });
  const reportFile = join(outDir, 'browser.json');
  // 自定义外壳（game.json 的 shell: "custom"）可以指定开始按钮和点击后的步骤；
  // 默认仍然等共享外壳的 .gs-primary。
  let smokeConfig = {};
  try {
    const meta = JSON.parse(readFileSync(join(gameDir, 'game.json'), 'utf8'));
    smokeConfig = meta?.smoke ?? {};
  } catch {
    smokeConfig = {};
  }
  const startSelector = typeof smokeConfig.startSelector === 'string' ? smokeConfig.startSelector : '.gs-primary';
  const startSteps = Array.isArray(smokeConfig.startSteps)
    ? smokeConfig.startSteps.filter((step) => typeof step === 'string')
    : [];
  const args = [
    join(root, 'tools', 'scripts', 'browser-shot.mjs'),
    '--url',
    url,
    '--out',
    outDir,
    '--size',
    `${viewport.width}x${viewport.height}`,
    '--settle',
    '600',
    '--report',
    reportFile,
    // 先等开始按钮出现（异步加载的游戏可能晚一点），再等它变成可点
    '--wait',
    `document.querySelector(${JSON.stringify(startSelector)}) !== null`,
    '--step',
    `waitfor:document.querySelector(${JSON.stringify(startSelector)}) && !document.querySelector(${JSON.stringify(startSelector)}).disabled`,
    '--step',
    'shot:start',
    '--step',
    `click:${startSelector}`,
    ...startSteps.flatMap((step) => ['--step', step]),
    '--step',
    'wait:2500',
    '--step',
    'shot:playing',
  ];
  if (viewport.mobile) args.push('--mobile');
  if (angle) args.push('--angle', angle);
  if (chrome) args.push('--chrome', chrome);

  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    timeout,
    maxBuffer: 8 * 1024 * 1024,
  });
  const stdout = result.stdout ?? '';
  const stderr = result.stderr ?? '';
  let browserReport = null;
  if (isFile(reportFile)) {
    try {
      browserReport = JSON.parse(readFileSync(reportFile, 'utf8'));
    } catch {
      browserReport = null;
    }
  }
  const problems = browserReport?.problems ?? [];
  const timedOut = result.error?.code === 'ETIMEDOUT' || result.signal === 'SIGTERM';
  const ok = result.status === 0 && problems.length === 0 && !timedOut;
  return {
    name: viewport.name,
    width: viewport.width,
    height: viewport.height,
    mobile: viewport.mobile,
    ok,
    exitCode: result.status,
    timedOut,
    screenshots: browserReport?.screenshots ?? [],
    problems,
    stderr: stderr.trim(),
    stdout: stdout.trim(),
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h') || !args.length) {
    console.log('用法：node tools/scripts/smoke-game.mjs <id> [--build] [--site-repo GameSet]');
    console.log('      [--viewports desktop,mobile-portrait,mobile-landscape] [--angle d3d11]');
    process.exit(args.length ? 0 : 2);
  }
  const id = args.find((arg) => !arg.startsWith('-'));
  const root = REPO_ROOT;
  const gameDir = join(root, 'games', id);
  if (!isDir(gameDir) || !isFile(join(gameDir, 'index.html'))) {
    console.error(`找不到 games/${id}/index.html`);
    process.exit(2);
  }

  const siteRepoArg = flagValue(args, '--site-repo');
  const distRoute = join(root, 'dist', 'games', id, 'index.html');
  let base = siteRepoArg || process.env.SITE_REPO ? baseFrom(siteRepoArg ?? process.env.SITE_REPO) : detectBase(distRoute);
  let siteRepo = siteRepoArg ?? process.env.SITE_REPO ?? '';
  if (!siteRepo && base !== '/') siteRepo = base.split('/').filter(Boolean).at(-1) ?? '';
  const chosen = (flagValue(args, '--viewports') ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const viewports = chosen.length ? VIEWPORTS.filter((item) => chosen.includes(item.name)) : VIEWPORTS;
  if (!viewports.length) {
    console.error(`--viewports 没有匹配项，可用：${VIEWPORTS.map((item) => item.name).join(',')}`);
    process.exit(2);
  }

  const forceBuild = args.includes('--build');
  if (forceBuild || !isFile(distRoute)) {
    console.log(`构建 ${id}${siteRepo ? `（SITE_REPO=${siteRepo}）` : ''}…`);
    const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
    if (!isFile(viteBin)) {
      console.error('找不到 vite，先跑 npm install');
      process.exit(2);
    }
    const build = spawnSync(process.execPath, [viteBin, 'build'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, ...(siteRepo ? { SITE_REPO: siteRepo } : {}) },
    });
    if (build.status !== 0) {
      console.error(build.stdout);
      console.error(build.stderr);
      process.exit(build.status ?? 1);
    }
  }

  const port = Number(flagValue(args, '--port') ?? (await freePort()));
  const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const previewEnv = { ...process.env };
  if (siteRepo) previewEnv.SITE_REPO = siteRepo;
  else delete previewEnv.SITE_REPO;
  const preview = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(port), '--strictPort', '--bypass-lock'],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: previewEnv,
    },
  );
  let previewError = '';
  preview.stderr.on('data', (chunk) => {
    previewError += String(chunk);
  });

  const url = `http://localhost:${port}${base}games/${id}/`;
  const outRoot = join(gameDir, 'analysis', 'smoke');
  mkdirSync(outRoot, { recursive: true });

  try {
    if (!(await waitForServer(`http://localhost:${port}${base}`))) {
      throw new Error(`preview 没有起来：${previewError.trim() || url}`);
    }
    console.log(`smoke ${id}：${url}\n`);

    const reports = [];
    for (const viewport of viewports) {
      process.stdout.write(`- ${viewport.name} ${viewport.width}x${viewport.height} … `);
      const outDir = join(outRoot, viewport.name);
      rmSync(outDir, { recursive: true, force: true });
      const report = runBrowserShot({
        root,
        url,
        outDir,
        viewport,
        angle: flagValue(args, '--angle'),
        chrome: flagValue(args, '--chrome'),
        timeout: Number(flagValue(args, '--timeout') ?? 180000),
        gameDir,
      });
      reports.push(report);
      console.log(report.ok ? '通过' : `失败${report.timedOut ? '（超时）' : ''}`);
      for (const problem of report.problems.slice(0, 6)) console.log(`    ${problem}`);
    }

    const date = today();
    const summary = {
      id,
      date,
      url,
      base,
      viewports: reports,
      ok: reports.every((report) => report.ok),
    };
    writeFileSync(join(outRoot, 'report.json'), JSON.stringify(summary, null, 2));
    writeFileSync(
      join(outRoot, 'report.txt'),
      reports
        .map(
          (report) =>
            `## ${report.name} ${report.width}x${report.height}\n` +
            `ok: ${report.ok}\nexit: ${report.exitCode}\n` +
            `screenshots: ${report.screenshots.map((file) => slash(file)).join(', ')}\n` +
            (report.problems.length ? `problems:\n${report.problems.map((item) => `- ${item}`).join('\n')}\n` : '') +
            (report.stderr ? `stderr:\n${report.stderr}\n` : ''),
        )
        .join('\n'),
    );

    console.log(`\n报告：${slash(join(outRoot, 'report.json'))}`);
    if (!summary.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    preview.kill();
    await sleep(400);
    if (preview.exitCode === null && process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(preview.pid), '/T', '/F'], { stdio: 'ignore' });
    }
  }
}

function flagValue(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

if (isMain(import.meta.url)) main();
