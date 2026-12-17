#!/usr/bin/env node
// 生成会话交接的事实部分：分支、worktree、改动文件、最近提交、当前门禁。
// 写到 games/<id>/analysis/SESSION.md；已有的手写部分（目标、计划、进度日志等）会保留。
// 每次开工先跑一次并写工作计划，过程中直接编辑 SESSION.md 更新进度；中断后其他模型从它接手。
//
// 用法：
//   node tools/scripts/handoff.mjs <id> [--stdout]
//   npm run handoff -- neon-rush

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkGame } from './check-game.mjs';
import { REPO_ROOT, git, isFile, isMain, slash, today } from './lib/util.mjs';

const START = '<!-- AUTO:START -->';
const END = '<!-- AUTO:END -->';

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h') || !args.length) {
    console.log('用法：node tools/scripts/handoff.mjs <id> [--stdout]');
    console.log('  --stdout  只打印，不写文件');
    process.exit(args.length ? 0 : 2);
  }
  const id = args.find((arg) => !arg.startsWith('-'));
  const toStdout = args.includes('--stdout');
  const gameDir = join(REPO_ROOT, 'games', id);
  if (!existsSync(gameDir)) {
    console.error(`找不到 games/${id}/`);
    process.exit(2);
  }

  const report = checkGame(id, { gate: 'G5' });
  const branch = git(['branch', '--show-current']) || '(detached)';
  const worktree = git(['rev-parse', '--show-toplevel']) || REPO_ROOT;
  const status = git(['status', '--short', '--', `games/${id}`]) || '(没有未提交改动)';
  const stat = git(['diff', '--stat', '--', `games/${id}`]) || '(没有未暂存改动)';
  const log = git(['log', '-5', '--oneline', '--', `games/${id}`]) || '(还没有提交)';

  const failed = report.fails.slice(0, 10).map((item) => `${item.gate} ${item.message}`);
  const auto = `${START}
- 生成时间：${today()}
- 游戏：${id}
- 分支 / worktree：${branch} @ ${slash(worktree)}
- 当前阶段 / 门禁：${report.passedGate ?? '—'}（自动推断，连续通过的最高门禁）
- 检查摘要：${report.fails.length} 项失败，${report.warns.length} 项警告（目标 G5）
${failed.length ? failed.map((item) => `- 失败：${item}`).join('\n') : '- 失败：无'}
- 已改文件（相对仓库）：
\`\`\`
${status}
\`\`\`
- 未暂存改动：
\`\`\`
${stat}
\`\`\`
- 最近提交：
\`\`\`
${log}
\`\`\`
${END}`;

  const file = join(gameDir, 'analysis', 'SESSION.md');
  let tail = '';
  if (isFile(file)) {
    const old = readFileSync(file, 'utf8');
    const startIndex = old.indexOf(START);
    const endIndex = old.indexOf(END);
    if (startIndex >= 0 && endIndex > startIndex) {
      tail = old.slice(endIndex + END.length).trim();
    } else {
      tail = old.trim();
    }
  }
  if (!tail) {
    tail = `## 本次目标
- 这一轮要完成什么、对应哪个门禁 / 模块：

## 工作计划
状态：\`[ ]\` 未开始，\`[~]\` 进行中，\`[x]\` 已完成，\`[!]\` 阻塞 / 失败
- [ ] 1. ...
- [ ] 2. ...
- [ ] 3. ...

## 当前正在做
- 当前步骤：
- 已改文件：
- 刚跑过的命令与结果：
- 恢复入口（下一条命令 / 下一个文件）：
- 阻塞 / 未决问题：

## 进度日志
- HH:MM 步骤 N \`[~]\`：开始 ...
- HH:MM 步骤 N \`[x]\`：完成；改动 ...；验证 ...

## 关键决策 / 数值 / API
- ...

## 未决问题 / 等用户确认
- ...

## 下一步 1–3 件事
1. ...
2. ...
3. ...`;
  }

  const content = `# ${id} 会话交接\n\n${auto}\n\n${tail}\n`;
  if (toStdout) {
    console.log(content);
    return;
  }
  mkdirSync(join(gameDir, 'analysis'), { recursive: true });
  writeFileSync(file, content, 'utf8');
  console.log(`已更新 ${slash(file)}`);
  console.log(`门禁：${report.passedGate ?? '—'}；失败 ${report.fails.length} 项，警告 ${report.warns.length} 项。`);
}

if (isMain(import.meta.url)) main();
