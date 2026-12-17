# 自动化检查与脚本

这些脚本只用 Node 内置模块，不需要新依赖。目标是先把**机械检查**跑完，人只判断手感、原创性和最终发布。

## 一条命令看当前状态

```bash
npm run status
npm run check:game -- <id> --gate G5 --local
npm run smoke -- <id> --build
```

`status` 是总览；`check:game` 是单款游戏的发布门禁；`smoke` 是桌面 + 手机视口的实际加载测试。

## 命令表

| 命令 | 作用 | 会不会失败 |
| --- | --- | --- |
| `npm run check:game -- <id>` | 单款游戏 G0–G4 | 有失败项时退出 1 |
| `npm run check:game -- <id> --gate G0..G5` | 只查到指定门禁 | 同上 |
| `npm run check:game -- <id> --local` | 额外要求本地 `analysis/ANALYSIS.md` | 同上 |
| `npm run check:repo` | 所有游戏的公共不变量 + 状态表 | 只有结构性问题退出 1；WIP 缺项只报告 |
| `npm run check:repo -- --strict` | 任何游戏的任何失败都退出 1 | 发布前用 |
| `npm run check:dist` | 审计 `dist/` | 路由/引用/泄漏问题退出 1 |
| `npm run check:docs` | 文档相对链接、代码围栏、模板项 | 有问题退出 1 |
| `npm run check` | `check:repo` + `check:docs`（CI 用） | 同上 |
| `npm run smoke -- <id> [--build]` | 构建（缺失或 `--build`）+ preview + 三个视口截图 | 任一视口失败退出 1 |
| `npm run release -- --site-repo GameSet <id>` | 子路径构建 + `check:dist` | 构建或审计失败退出 1 |

## check:game 查什么

| 门禁 | 自动检查 |
| --- | --- |
| G0 准备 | 目录、`game.json` 可解析、`title`/`description`、`id` 命名、`order` 冲突、`index.html` 的 `#app`/`lang`/`./main.ts`、`main.ts` 调用 `mountGame`（或 `game.json` 声明 `shell: "custom"`）、缩略图存在且接近 16:9 |
| G1 分析 | `REVIEW.md` 有原版来源（网页链接，或「微信小游戏」+ 名称/搜索入口）、访问日期、截图索引；`--local` 时还要求 `analysis/ANALYSIS.md` 有来源和日期 |
| G2 策划 | `DESIGN.md` 有原版、核心循环/规则、手机、验收、资产、非目标、数值；没有模板占位符 |
| G3 切片 | 游戏代码有 `update()`；有 `onStart()` 只警告；自定义外壳则检查 `startGame()` / `new Game()` 重置入口 |
| G4 内容 | `controls` 含手机操作、`viewport-fit=cover`、触屏/指针输入、safe-area、音频文件存在、循环音格式与 Safari 兜底、GLB 合法且不过大、资源路径不以 `/` 开头 |
| G5 发布 | `dist/games/<id>/index.html` 存在；smoke 报告存在且通过（缺失只 warning；报告只校验日期，不校验是否对应最新代码） |

**不查**：玩法是否好玩、画面是否好看、原创性判断、真机触控延迟、真实手机音频、G5 的“另一个人能玩”。这些仍然人工确认。

输出示例：

```text
GameSet check · neon-rush · 目标 G4

G4 内容  ✗
  ✗ 循环音用了 Ogg，但没有 canPlayType 兜底（Safari/WebKit 可能没有声音）

结果：3 项失败，3 项警告。
连续通过门禁：G0
```

`--json` 输出机器可读结果，字段包括 `results`、`fails`、`warns`、`passedGate`。

### 为什么默认是 G4

G4 是“内容完成、可以进发布验证”的档位。日常开发可以先用 `--gate G2` 或 `G3`，不要一上来就要求 G5。

### 已知限制

- 缩略图只检查格式、比例和大致宽度，不检查内容。
- 触屏检查是静态搜索（`input.pointer` / `pointerdown` / `touchstart`），不能证明操作手感。
- 音频文件检查只识别 `new URL('./audio/...')` 这种写法；数组、字符串拼接或 Web Audio 加载的音频不会被发现。
- 循环音检查只看 `.loop = true`；Web Audio 循环不会被识别。兜底按代码模式判断，可能误报。
- safe-area 目前只检查 `safe-area-inset` 是否出现；外壳没有处理时会给警告。
- `analysis/` 被 `.gitignore` 忽略，CI 里没有 `ANALYSIS.md` 和 smoke 报告；所以 G1 的本地分析、G5 的 smoke 在 CI 只警告，本地发布前必须过。
- G5 的 smoke 报告缺失只是 warning，日期相同就通过；改完代码要重跑 `npm run smoke -- <id> --build`。

## check:repo 查什么

- 每个有 `game.json` 的目录都有 `index.html` / `main.ts`；`main.ts` 没调用 `mountGame` 只在失败计数和 `--strict` 中体现，日常输出不单独列这条。
- `game.json` 可解析，有 `title` / `description`。
- `order` 重复只警告（发布负责人统一分配区间）。
- 没有游戏入口的目录只警告（可能只有分析产物，也可能是还没接入的游戏代码）。
- 打印每款游戏的连续通过门禁、DESIGN/REVIEW/手机/controls/缩略图/smoke 状态。

默认只对**结构性问题**退出 1，避免 WIP 游戏把 CI 一直弄红；发布前用 `--strict` 或 `check:game --gate G5 --local`。

## check:dist 查什么

- 每个 `games/<id>/index.html` 都有 `dist/games/<id>/index.html`。
- HTML 里的 `src` / `href` 本地引用都存在。
- 没有 `.map`、`.ts`、`package.json`、`.env`、`.pem`、`.key`、`analysis/`、`tools/`。
- 没有 `/src/` 开发路径。
- 打印 `dist/` 文件数、总体积、最大的几个文件。
- 用 `SITE_REPO` 构建时，检查时要用同一个 `SITE_REPO`；否则会提示 base 不一致。

## smoke 怎么做

```bash
npm run smoke -- dodge --build
npm run smoke -- neon-rush --build
SITE_REPO=GameSet npm run smoke -- dodge --build --site-repo GameSet
```

流程：

1. 如果 `dist/games/<id>/index.html` 不存在（或加了 `--build`），先用 Vite 构建。这里只跑 `vite build`，不做 `tsc`；改完代码先 `npm run typecheck`，并用 `--build` 避免测旧包。
2. 起一个临时 `vite preview`（随机端口，`--bypass-lock`，不抢已有的 preview）。
3. 用 `tools/scripts/browser-shot.mjs` 启动独立的临时无头 Chrome。
4. 每个视口：等开始按钮出现 → 等它可点 → 截图 `start.jpg` → 点开始 → 等 2.5 秒 → 截图 `playing.jpg`。
5. 收集 console 报错、未捕获异常、HTTP ≥ 400、加载失败。
6. 报告写到 `games/<id>/analysis/smoke/report.json`，截图在同目录。报告只证明这次构建；代码改动后旧报告不能复用。

自定义外壳：`game.json` 写 `"shell": "custom"` 后，G0 不再要求 `mountGame`；smoke 默认仍找 `.gs-primary`，自定义外壳可以在 `game.json` 里加：

```json
"smoke": {
  "startSelector": ".button--primary",
  "startSteps": ["click:.level-card", "wait:300", "click:[data-action=\"start-tutorial\"]"]
}
```

`startSelector` 是开始按钮，`startSteps` 是点开始后的额外步骤（`click:` / `wait:` 等，语法同 `browser-shot.mjs`）。`boxhead` 是当前唯一的自定义外壳示例。

视口：

| 名称 | 尺寸 |
| --- | --- |
| `desktop` | 1280×720 |
| `mobile-portrait` | 390×844（触摸模拟） |
| `mobile-landscape` | 844×390（触摸模拟） |

限制：

- 无头 Chrome 的触摸是模拟，不覆盖真机手势、滚动、音频策略和性能。
- 只证明“能加载、能开始、没报错”，不证明玩法正确。
- 3D 游戏用默认 SwiftShader 可能很慢；要看帧率用 `--angle d3d11`（Windows 有显卡时）。
- 个别机器上 Chrome 临时目录删不掉，会打印 EPERM 提示，不影响截图和报告。

## 脚手架与分析

```bash
npm run new:game -- <id> "中文名" --dry-run
npm run new:game -- <id> "中文名"
npm run analyze -- <id> "https://原版页面"
npm run analyze -- <id> "https://原版页面" --run
npm run analyze -- <id> --mini-game "小游戏名称"
```

- `new:game` 从 `games/dodge` 复制一个可跑骨架，生成 `game.json`、`DESIGN.md`、`REVIEW.md`；不覆盖已有目录。
- `analyze` 建 `analysis/` 目录和 01/02/03 调用 JSON，填好 `ANALYSIS.md` / `REVIEW.md` 的链接和日期。
- `--run` 需要 `tools/craft-anything-cli/craft-anything-cli.exe`，会直接跑抓取并导出截图；输出目录已存在时会拒绝，先删旧目录。
- `--mini-game` 用于微信小游戏：只建目录和 `ANALYSIS.md` / `REVIEW.md` 骨架，填来源类型、名称和日期，不生成 craft-anything 调用，也不能和 `--run` 一起用。`REVIEW.md` 已存在时保留原文件，要重新生成加 `--force`。采集方式见 [微信小游戏分析](wechat-minigame.md)。
- 分析产物在 `games/<id>/analysis/`，不进仓库、不进构建。

微信小游戏没有网页，截图用 `tools/scripts/win-shot.ps1`（Windows，需要已登录的桌面会话）：

```powershell
# 看有哪些窗口可截（进程名 + 标题 + 尺寸）
powershell -NoProfile -File tools/scripts/win-shot.ps1 -List

# 按标题或进程截一张，父目录不存在会自动建
powershell -NoProfile -File tools/scripts/win-shot.ps1 -Title "微信小游戏" -Out games/<id>/analysis/playtest/01-start.png
powershell -NoProfile -File tools/scripts/win-shot.ps1 -Process WeChatAppEx -Out games/<id>/analysis/playtest/02-play.png
```

- 默认把窗口提到前台再截屏；`-PrintWindow` 不抢焦点，但 GPU 窗口可能全黑；`-FullScreen` 截整块屏幕。
- 脚本只负责截当前画面，不会操作游戏；开始/失败/结算这些状态要自己玩到再截。
- craft-anything 的 `native_window_capture` 会自己启动程序再截图，接管不了已运行的微信小游戏窗口，所以不用于这条线。

## 交接与状态

```bash
npm run handoff -- <id>
npm run status
npm run status -- --write
```

- `handoff` 把分支、worktree、已改文件、未暂存改动、最近提交、自动推断的门禁写进 `games/<id>/analysis/SESSION.md`；已有的手写部分（本次目标、工作计划、当前进度、进度日志等）保留。每次开工先跑一次并把计划写进 `SESSION.md`，过程中直接编辑它实时更新进度、命令结果和恢复入口，不要只在快压缩或额度耗尽时才写；其他模型接手先读它再继续。
- `status` 打印总览；`--write` 只替换 `docs/ROADMAP.md` 里 `<!-- AUTO:START -->` 和 `<!-- AUTO:END -->` 之间的内容，人工列不动。

## CI

`.github/workflows/deploy.yml` 在 `npm ci` 后跑：

```bash
npm run check
npm run build        # SITE_REPO=仓库名
npm run check:dist   # SITE_REPO=仓库名
```

PR 只构建和检查，不部署；`main` 合并后才部署 Pages。**每完成一版可玩游戏就自动发布**：通过门禁后提交并合并/推送到 `main`，Actions 自动构建并部署，不需要手动上传 `dist/`；发布后复验具体游戏链接并更新 `ROADMAP.md`。CI 里没有 `analysis/`，所以依赖本地截图的 G1/G5 项只警告；发布前在本机跑 `check:game --gate G5 --local` 和 `smoke --build`。CI 的 `npm run check` 是非 strict 仓库检查，G4 未达标的游戏不会挡住 `main` 部署。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| `Found another Vite preview process` | smoke 已加 `--bypass-lock`；手动 preview 时先关掉旧进程 |
| `preview 没有起来` | 看脚本打印的 stderr；Vite 默认绑 `localhost`（可能是 `::1`），脚本已用 localhost |
| `找不到 Chrome` | 用 `--chrome <路径>` 或设 `CHROME_PATH` |
| `dist/ 像是用 base "/" 构建的` | 用同一个 `SITE_REPO` 重新 `npm run build` 再检查 |
| 分析截图在 CI 里没有 | 正常；`analysis/` 不提交，CI 只做静态检查 |

## 自动化的边界

以下必须人做，脚本只提供证据：

- 玩法是否好玩、难度曲线是否合理。
- 画面、镜头、动效、HUD 是否挡视线。
- 原版与我们的差异是否足够原创。
- 真机触控手感、真实手机音频、Safari 兼容。
- G1/G2 的方案确认和 G5 的“另一个人打开链接能玩”。
