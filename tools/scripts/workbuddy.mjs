#!/usr/bin/env node
// 通过 WorkbuddyUse 调度 WorkBuddy 免费额度模型（deepseek-v4.1-flash）。
// - check：查看切换器、当前账号额度、模型守卫和调用环境
// - progress：把任务进度同步到 WorkbuddyUse（可同时标记完成）
// - run：先 /api/auto/ensure 保存进度并确认账号可用，再用当前账号 token 调用 WorkBuddy 自带 CodeBuddy CLI
//
// 只使用免费模型 deepseek-v4.1-flash；token 只在内存里使用，不打印、不写文件、不入库。
//
// 用法：
//   node tools/scripts/workbuddy.mjs check
//   node tools/scripts/workbuddy.mjs progress --key <任务key> --summary "..." --next "..." --percent 40
//   node tools/scripts/workbuddy.mjs run --key <任务key> -- -p "..." --tools "" --no-session-persistence

import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT, isMain } from './lib/util.mjs';

const ALLOWED_MODEL = 'deepseek-v4.1-flash';
const PAID_VARIANT = 'deepseek-v4.1-flash-sg';
const HOME = os.homedir();
const LOCALAPPDATA = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
const AUTH_FILE =
  process.env.WORKBUDDY_AUTH_FILE ||
  path.join(LOCALAPPDATA, 'CodeBuddyExtension', 'Data', 'Public', 'auth', 'workbuddy-desktop-ai.info');
const KEY_HELPER_CODE =
  "const b=process._linkedBinding('electron_browser_workbuddy_storage');process.stdout.write(b.loggerGet())";

function usage() {
  console.log(`用法：
  node tools/scripts/workbuddy.mjs check
  node tools/scripts/workbuddy.mjs progress --key <任务key> [--title 标题] [--summary 摘要] [--next 下一步] [--percent 0-100] [--complete]
  node tools/scripts/workbuddy.mjs run --key <任务key> [--title 标题] [--summary 摘要] [--next 下一步] [--percent 0-100] [--cwd 目录] -- <codebuddy 参数...>

环境变量：
  WORKBUDDY_USE_DIR        WorkbuddyUse 目录（默认 ../WorkbuddyUse，其次 D:\\Projects\\WorkbuddyUse）
  WORKBUDDY_SWITCHER_URL   切换器地址（默认探测 127.0.0.1:37621-37640）
  SWITCHER_API_TOKEN       覆盖 data/api-token.txt

说明：
  - 模型锁定为免费的 ${ALLOWED_MODEL}；run 会自动注入 --model，禁止 --model / --fallback-model 与付费变体。
  - run 每次先调 /api/auto/ensure；自动切换账号后重新读取当前登录态，再调用 WorkBuddy 自带 CLI。
  - 所有账号都用尽（HTTP 409 ALL_ACCOUNTS_EXHAUSTED）时停止并返回退出码 3，请让用户登录/提供新的可用账号。
  - 每次调用前后仍需更新 games/<id>/analysis/SESSION.md 的工作计划与进度。`);
}

function parseArgs(argv) {
  const [command = '', ...rest] = argv;
  const options = {};
  const passthrough = [];
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--') {
      passthrough.push(...rest.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > 0) {
        options[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = rest[i + 1];
        if (next === undefined || next.startsWith('--')) {
          options[key] = true;
        } else {
          options[key] = next;
          i += 1;
        }
      }
    } else {
      passthrough.push(arg);
    }
  }
  return { command, options, passthrough };
}

function isDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function findUseDir() {
  const candidates = [
    process.env.WORKBUDDY_USE_DIR,
    path.resolve(REPO_ROOT, '..', 'WorkbuddyUse'),
    'D:\\Projects\\WorkbuddyUse',
  ].filter(Boolean);
  for (const dir of candidates) {
    if (isFile(path.join(dir, 'server.mjs')) && isDir(path.join(dir, 'data'))) {
      return path.resolve(dir);
    }
  }
  throw new Error(`找不到 WorkbuddyUse 目录，请设置 WORKBUDDY_USE_DIR（试过：${candidates.join('、')}）`);
}

function readApiToken(useDir) {
  if (process.env.SWITCHER_API_TOKEN && process.env.SWITCHER_API_TOKEN.trim()) {
    return process.env.SWITCHER_API_TOKEN.trim();
  }
  const file = path.join(useDir, 'data', 'api-token.txt');
  if (!isFile(file)) throw new Error(`找不到切换器令牌：${file}`);
  const token = fs.readFileSync(file, 'utf8').trim();
  if (!token) throw new Error(`切换器令牌为空：${file}`);
  return token;
}

async function resolveSwitcherUrl(useDir) {
  const configured = process.env.WORKBUDDY_SWITCHER_URL;
  if (configured && configured.trim()) return configured.trim().replace(/\/+$/, '');
  for (let port = 37621; port <= 37640; port += 1) {
    const base = `http://127.0.0.1:${port}`;
    try {
      const res = await fetch(`${base}/api/ping`, { signal: AbortSignal.timeout(700) });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.ok === true && json.app === 'workbuddy-switcher') return base;
    } catch {
      // 继续试下一个端口
    }
  }
  throw new Error(`切换器没有运行。请先在 ${useDir} 执行：node server.mjs（默认端口 37621）`);
}

async function api(base, token, method, pathname, body) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  let json = null;
  let text = '';
  try {
    text = await res.text();
    json = JSON.parse(text);
  } catch {
    // 保留 text 用于报错
  }
  return { status: res.status, json, text };
}

function switcherErrorMessage(result) {
  const err = result.json?.error;
  if (err) {
    const details = err.details || {};
    const extra = [];
    if (details.nextResetText) extra.push(`最早重置：${details.nextResetText}`);
    if (Array.isArray(details.accounts)) {
      const lines = details.accounts.map(
        (a) => `${a.displayName || String(a.uid || '').slice(0, 8)}: ${a.modelCap?.capped ? `未重置（${a.modelCap.resetText || '未知'}）` : '可用'}`
      );
      if (lines.length) extra.push(`账号：${lines.join('；')}`);
    }
    return `${err.code || 'ERROR'}：${err.message}${extra.length ? `（${extra.join('；')}）` : ''}`;
  }
  return result.text.slice(0, 500) || `HTTP ${result.status}`;
}

function buildTaskBody(options, { forEnsure = false } = {}) {
  const body = { model: ALLOWED_MODEL };
  if (forEnsure) body.source = 'zcode-workbuddy';
  const key = options.key ?? options['task-key'];
  if (typeof key === 'string' && key.trim()) body.key = key.trim();
  if (typeof options.taskId === 'string' && options.taskId.trim()) body.taskId = options.taskId.trim();
  if (typeof options.title === 'string' && options.title.trim()) body.title = options.title.trim();
  if (typeof options.goal === 'string' && options.goal.trim()) body.goal = options.goal.trim();
  if (typeof options.status === 'string' && options.status.trim()) body.status = options.status.trim();
  const progress = {};
  if (typeof options.summary === 'string') progress.summary = options.summary;
  if (typeof options.next === 'string') progress.nextStep = options.next;
  if (typeof options.note === 'string') progress.note = options.note;
  if (options.percent !== undefined) {
    if (options.percent === true) throw new Error('--percent 需要一个 0-100 的数字');
    const percent = Number(options.percent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      throw new Error(`--percent 必须是 0-100 的数字，收到：${options.percent}`);
    }
    progress.percent = percent;
  }
  if (Object.keys(progress).length) body.progress = progress;
  return body;
}

function accountLine(account) {
  if (!account) return '（无）';
  const name = account.displayName || String(account.uid || '').slice(0, 8);
  const credits =
    account.creditsLeft == null
      ? 'credits ?'
      : `${account.creditsLeft}/${account.creditsTotal ?? '?'}`;
  const cap = account.modelCap || {};
  const capText = cap.capped ? `额度用尽，${cap.resetText || '未知'} 重置` : '免费额度未用尽';
  return `${name}（${credits}，${capText}${account.quotaError ? `，错误：${account.quotaError}` : ''}）`;
}

function findWorkBuddyInstall() {
  const versionsDir = path.join(LOCALAPPDATA, 'Programs', 'WorkBuddyAI', 'versions');
  const candidateDirs = [];
  if (isDir(versionsDir)) {
    const versions = fs
      .readdirSync(versionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(versionsDir, entry.name));
    versions.sort((a, b) => {
      const pa = path.basename(a).split('.').map(Number);
      const pb = path.basename(b).split('.').map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff) return diff;
      }
      return a.localeCompare(b);
    });
    candidateDirs.push(...versions.reverse());
  }
  candidateDirs.push(path.join(LOCALAPPDATA, 'Programs', 'WorkBuddyAI'));
  for (const dir of candidateDirs) {
    const exe = path.join(dir, 'WorkBuddyAI-app.exe');
    const cli = path.join(dir, 'resources', 'app.asar.unpacked', 'cli', 'bin', 'codebuddy');
    if (isFile(exe) && isFile(cli)) return { exe, cli };
  }
  throw new Error('找不到 WorkBuddyAI-app.exe 或自带 CodeBuddy CLI，请确认已安装 WorkBuddy AI 桌面端');
}

function lengthPrefixed(str) {
  const b = Buffer.from(String(str), 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(b.length, 0);
  return Buffer.concat([len, b]);
}

function decryptActiveAuth(expectedUid, timeoutMs = 15000) {
  const { exe } = findWorkBuddyInstall();
  const stdout = execFileSync(exe, ['-e', KEY_HELPER_CODE], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    timeout: 25000,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  }).toString('utf8');
  const start = stdout.indexOf('{');
  const end = stdout.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('读取 WorkBuddy 凭据密钥失败');
  const payload = JSON.parse(stdout.slice(start, end + 1));
  if (!payload.atRestSecretKey) throw new Error('WorkBuddy 凭据密钥缺失');
  const key = crypto.createHash('sha256').update(String(payload.atRestSecretKey), 'utf8').digest();
  const keyId = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
  const suite = Buffer.alloc(4);
  suite.writeUInt32BE(1, 0);
  const aad = Buffer.concat([
    Buffer.from('WB-AAD\0', 'ascii'),
    Buffer.from([1]),
    lengthPrefixed('WBEV1'),
    lengthPrefixed('sym-v1'),
    suite,
    lengthPrefixed(keyId),
    Buffer.from([2]),
    Buffer.from([0]),
    Buffer.from([0]),
  ]);

  const decryptField = (value) => {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object' || value.$wbEncrypted !== 1 || typeof value.envelope !== 'string') {
      return value;
    }
    const env = JSON.parse(Buffer.from(value.envelope, 'base64').toString('utf8'));
    if (env.keyId !== keyId) throw new Error('WorkBuddy 凭据密钥不匹配');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.nonce, 'base64'), {
      authTagLength: 16,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(Buffer.from(env.authTag, 'base64'));
    const text = Buffer.concat([
      decipher.update(Buffer.from(env.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };

  const deadline = Date.now() + timeoutMs;
  let lastReason = '';
  while (Date.now() < deadline) {
    try {
      if (isFile(AUTH_FILE)) {
        const authJson = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
        const uid = String(authJson.account?.uid || '');
        if (uid && (!expectedUid || uid === expectedUid)) {
          const token = decryptField(authJson.auth?.accessToken);
          if (typeof token === 'string' && token) return { uid, token };
          lastReason = '当前登录态缺少 accessToken';
        } else if (uid && expectedUid) {
          lastReason = '切换器返回的账号与当前登录态尚未同步';
        }
      } else {
        lastReason = `找不到登录态文件 ${AUTH_FILE}`;
      }
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
  }
  throw new Error(`读取当前 WorkBuddy 登录态失败：${lastReason || '超时'}`);
}

async function cmdCheck(options) {
  const useDir = findUseDir();
  const base = await resolveSwitcherUrl(useDir);
  const token = readApiToken(useDir);
  const [meta, models, quota, state] = await Promise.all([
    api(base, token, 'GET', '/api/meta'),
    api(base, token, 'GET', '/api/models'),
    api(base, token, 'GET', '/api/quota'),
    api(base, token, 'GET', '/api/state'),
  ]);
  if (!meta.json?.ok || !quota.json?.ok) {
    throw new Error(`切换器接口异常：${switcherErrorMessage(meta)}`);
  }
  const q = quota.json;
  console.log(`切换器：${base}（v${meta.json.version || '?'}，WorkbuddyUse：${useDir}）`);
  console.log(`模型：${models.json?.displayName || ALLOWED_MODEL}（${ALLOWED_MODEL}，${models.json?.free ? '免费' : '未知'}，付费变体禁用=${models.json?.allowPaidVariant === false}）`);
  console.log(`当前账号：${accountLine(q.activeAccount)}`);
  const guard = state.json?.state?.modelGuard;
  if (guard) {
    console.log(
      `模型守卫：最近会话 ${guard.activeSessionModel || '未知'}，符合要求=${guard.usesExpectedModel !== false}${guard.warning ? `，提醒：${guard.warning}` : ''}`
    );
  }
  console.log('账号列表：');
  for (const account of q.accounts || []) console.log(`  - ${accountLine(account)}`);

  const install = findWorkBuddyInstall();
  console.log(`WorkBuddy CLI：${install.cli}`);
  console.log(`登录态文件：${AUTH_FILE}（${isFile(AUTH_FILE) ? '存在' : '不存在'}）`);

  const ensure = await api(base, token, 'POST', '/api/auto/ensure', {
    model: ALLOWED_MODEL,
    allowSwitch: false,
    source: 'zcode-workbuddy-check',
  });
  if (ensure.status === 200 && ensure.json?.ok && !ensure.json.exhausted) {
    console.log(`可用性：${ensure.json.reason || 'quota_ok'}（检查时不自动切换）`);
    return 0;
  }
  const reason = ensure.json?.exhaustedReason || ensure.json?.reason || 'unavailable';
  console.error(`可用性：不可用（${reason}）`);
  if (ensure.json?.message) console.error(ensure.json.message);
  if (ensure.json?.nextResetText) console.error(`最早重置：${ensure.json.nextResetText}`);
  if (ensure.status === 409) console.error(switcherErrorMessage(ensure));
  return 1;
}

async function cmdProgress(options) {
  if (!options.key && !options.taskId) throw new Error('progress 需要 --key 或 --taskId');
  const useDir = findUseDir();
  const base = await resolveSwitcherUrl(useDir);
  const token = readApiToken(useDir);
  const body = buildTaskBody(options);
  if (!body.progress && !body.title && !body.goal && !body.status && !options.complete) {
    throw new Error('progress 至少需要一个更新字段：--title / --goal / --summary / --next / --percent / --status');
  }
  const saved = await api(base, token, 'POST', '/api/tasks/progress', body);
  if (saved.status !== 200 || !saved.json?.ok) {
    throw new Error(`保存进度失败：${switcherErrorMessage(saved)}`);
  }
  const task = saved.json.task;
  console.log(
    `进度已保存：${task.id}${task.key ? `（${task.key}）` : ''}，status=${task.status}，revision=${task.progress?.revision ?? '?'}`
  );
  if (task.progress?.summary) console.log(`摘要：${task.progress.summary}`);
  if (task.progress?.nextStep) console.log(`下一步：${task.progress.nextStep}`);
  if (task.progress?.percent != null) console.log(`进度：${task.progress.percent}%`);
  if (options.complete) {
    const done = await api(base, token, 'POST', `/api/tasks/${encodeURIComponent(task.id)}/complete`, {});
    if (done.status !== 200 || !done.json?.ok) {
      throw new Error(`标记完成失败：${switcherErrorMessage(done)}`);
    }
    console.log(`已标记完成：${task.id}`);
  }
  return 0;
}

async function cmdRun(options, passthrough) {
  if (!options.key && !options.taskId) throw new Error('run 需要 --key 或 --taskId（用于保存任务进度和交接）');
  if (!passthrough.length) throw new Error('run 需要在 -- 后面传 CodeBuddy CLI 参数，例如：-- -p "只回复 OK" --tools ""');
  for (const arg of passthrough) {
    if (
      arg === '--model' ||
      arg.startsWith('--model=') ||
      arg === '--fallback-model' ||
      arg.startsWith('--fallback-model=') ||
      arg.includes(PAID_VARIANT)
    ) {
      throw new Error(`模型已锁定为免费的 ${ALLOWED_MODEL}，不要在 -- 后传 --model / --fallback-model 或付费变体`);
    }
  }

  const useDir = findUseDir();
  const base = await resolveSwitcherUrl(useDir);
  const token = readApiToken(useDir);
  const ensureBody = buildTaskBody(options, { forEnsure: true });
  const ensured = await api(base, token, 'POST', '/api/auto/ensure', ensureBody);
  if (ensured.status === 409) {
    console.error(`WorkBuddy 免费额度不可用：${switcherErrorMessage(ensured)}`);
    console.error('已停止本次模型调用；请让用户登录/提供新的可用账号，或等到重置时间后再试。');
    return 3;
  }
  if (ensured.status !== 200 || !ensured.json?.ok) {
    console.error(`调用 /api/auto/ensure 失败：${switcherErrorMessage(ensured)}`);
    return 2;
  }
  const ensuredJson = ensured.json;
  if (ensuredJson.exhausted) {
    console.error(
      `WorkBuddy 免费额度不可用（${ensuredJson.exhaustedReason || ensuredJson.reason || 'exhausted'}）：${ensuredJson.message || ''}`
    );
    return 3;
  }
  const active = ensuredJson.activeAccount || {};
  if (ensuredJson.switched) {
    const from = ensuredJson.fromAccount?.displayName || ensuredJson.fromAccount?.uid?.slice(0, 8) || '旧账号';
    const to = active.displayName || active.uid?.slice(0, 8) || '新账号';
    console.log(`已自动切换 WorkBuddy 账号：${from} → ${to}（${ensuredJson.reason || 'switched'}）`);
    const handoff = ensuredJson.handoff?.progress || ensuredJson.task?.progress;
    if (handoff?.summary) console.log(`交接进度：${handoff.summary}`);
    if (handoff?.nextStep) console.log(`下一步：${handoff.nextStep}`);
  } else {
    console.log(`WorkBuddy 账号可用：${active.displayName || String(active.uid || '').slice(0, 8)}（${ensuredJson.reason || 'quota_ok'}）`);
  }

  const current = decryptActiveAuth(active.uid);
  const install = findWorkBuddyInstall();
  const cwd = options.cwd ? path.resolve(String(options.cwd)) : REPO_ROOT;
  if (!isDir(cwd)) throw new Error(`--cwd 目录不存在：${cwd}`);

  const args = [install.cli, '--model', ALLOWED_MODEL, ...passthrough];
  const env = {
    ...process.env,
    CODEBUDDY_FORCE_LITE_WB_BUNDLE: '1',
    CODEBUDDY_AUTH_TOKEN: current.token,
  };
  delete env.ELECTRON_RUN_AS_NODE;

  return await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) resolve(1);
      else resolve(typeof code === 'number' ? code : 1);
    });
  });
}

async function main() {
  const { command, options, passthrough } = parseArgs(process.argv.slice(2));
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    usage();
    process.exitCode = command ? 0 : 2;
    return;
  }
  if (command === 'check') process.exitCode = await cmdCheck(options);
  else if (command === 'progress') process.exitCode = await cmdProgress(options);
  else if (command === 'run') process.exitCode = await cmdRun(options, passthrough);
  else {
    usage();
    throw new Error(`未知命令：${command}`);
  }
}

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(`错误：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
