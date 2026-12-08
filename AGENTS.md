# GameSet 开发约定（AI 代理先读这里）

这是 three.js 浏览器小游戏合集，发布在 GitHub Pages。新游戏从原版分析开始，经过策划、制作、验证，最后发布**可玩版本**。

原版来源有两类：**网页游戏**（有 URL，用 craft-anything 抓页面）和**微信小游戏**（只能在微信里搜索打开，没有网页链接，用截图 + 试玩）。流程只在 G1 分析阶段分叉，制作、验证、发布完全一样。

完整流程：[`docs/game-development-workflow.md`](docs/game-development-workflow.md)。检查命令的完整说明见 [`docs/tools/checks.md`](docs/tools/checks.md)。本文件只放不能违反的规则、架构边界和常用命令。

## 仓库结构

- `shared/`：游戏外壳（`mountGame`、`Input`、`Overlay`、`strings`、CSS）。改它会影响所有游戏。
- `hub/`：首页；自动读取 `games/*/game.json`，按 `order` 排序。
- `games/<id>/`：一款游戏一个目录；`index.html` 自动成为路由，不需要改 Vite 配置。
- `docs/`：流程、模板、工具说明、`ROADMAP.md`。
- `tools/`：本地工具链，体积大，默认不入库；只有 `tools/scripts/` 例外。
- `public/`、根 `index.html`、`vite.config.ts`：站点入口与构建配置。

## 架构边界

- 游戏实现 `GameModule`（见 `shared/mountGame.ts`）：`scene`、`camera`、`update(dt, time)`，可选 `onStart/onPause/onResume/onEnd/dispose/outro`。
- 开始/暂停/结束/重开面板、HUD 容器、最高分、画布尺寸自适应都由外壳处理；不要自己再实现一套。
- 例外：`game.json` 写 `"shell": "custom"` 的游戏（如 `boxhead`）可以自管面板/HUD/最高分；`check:game` 会跳过 `mountGame` / `onStart` 检查，但 G1/G2/G4/G5 仍要过，smoke 用 `game.json` 的 `smoke.startSelector` / `smoke.startSteps` 进入游戏。
- 资源用 `new URL('./x.glb', import.meta.url).href`；Vite 会自动处理 hash 和子路径。
- 路径别名 `@/` 指向 `shared/`（`tsconfig.json` 和 `vite.config.ts` 都配了）。
- `games/<id>/index.html` 是入口；Vite 自动发现，新增游戏不需要改配置。
- `base` 由 `SITE_REPO` 推导；线上挂在 `/<仓库名>/` 下，不要写死 `/`。

## 每个会话开始

1. 读 [`docs/ROADMAP.md`](docs/ROADMAP.md)，确认自己负责的游戏、分支/ worktree 和当前门禁。
2. 只写自己的 `games/<id>/`；共享文件只读，除非用户明确让你改。
3. 跑一次 `npm run check:game -- <id>`，先看当前门禁和失败项。
4. 上下文到约 50% 时先写交接（`npm run handoff -- <id>`），再压缩。

## 硬规则

- **方案必须基于实机画面。** 写 `ANALYSIS.md` / `DESIGN.md` 之前先主动试玩原版并截图（网页用 craft-anything 抓页面，微信小游戏用 `win-shot.ps1` + 手机截图），文档结论要能对应到截图索引；报道 / 攻略 / 回忆只能当假设，未实机验证的结论标【待验证】并在 G1 退出前补齐关键截图。
- **手机是硬要求。** 每款游戏必须同时支持桌面键鼠和手机触屏；手机不能玩就不算完成、不能发布。验收视口是 390×844 和 844×390。
- **净室。** 只借鉴玩法机制和访客可见信息；不复制原版代码、美术、音频、文案、Logo、关卡数据。原版截图只留在 `games/<id>/analysis/`，不能当游戏素材。微信小游戏还要多守三条：不抓包、不解包 `.wxapkg`、不反编译；不用原版名称、Logo、角色做我们的标题、缩略图和文案。
- **对外分享的是游戏，不是仓库主页。** 分享具体游戏链接 `.../games/<id>/`。源码是否公开由发布方式决定（A 公开仓库 / B 私有仓库 Pages / C 私有源码 + 公开部署仓库）。当前仓库是公开仓库，按方式 A 运行时源码也会公开；要源码私有，先切 B/C 并同步文档，不要把密钥、`.env` 或分析产物放进公开仓库。
- **不要改共享文件。** `shared/`、`hub/`、根配置、`.github/`、`README.md`、`docs/`、`package.json` 由用户或发布负责人统一改；需要改先说明理由。
- **不要 `git add -A` / `git add .` / `git commit -a`。** 只 add 自己的 `games/<id>/`；看到不属于自己的改动不要回滚。
- **同一个项目根目录只开一个 dev server。** Vite 8 有 command lock，第二个 `npm run dev` 会直接拒绝。
- **build / smoke / craft-anything / Earshot / Forma 串行执行**，避免抢 `dist/`、CPU 和缓存。
- **不引入新依赖**，除非先说明理由并得到确认。
- **资源路径不要以 `/` 开头**，用 `new URL('./x.glb', import.meta.url).href`。

## 编码约定

- TypeScript 是 strict，并开了 `noUnusedLocals` / `noUnusedParameters`；不要用 `any` 绕过类型。
- 每局开始（含重开）在 `onStart()` 重置全部状态；`dispose()` 只在页面销毁时调用。
- `update` 的 `dt` 已限制 ≤ 0.05 秒；`ctx.setScore()` 只在 playing/ending 有效，`ctx.end()` 每局只调用一次。
- HUD 用 `ctx.hud` + `createStat()`；可点击元素设 `pointer-events: auto`，触控目标 ≥ 44×44 CSS px。
- 文案放 `shared/strings.ts`，不要硬编码“暂停 / 再来一局”。
- 手机：用户手势后启动音频；暂停/结束停循环音；Ogg 循环要有 `canPlayType` 兜底；不要只做键盘操作。
- 释放几何体、材质、音频和定时器；连续重开 3 次不应残留对象。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run new:game -- <id> "中文名"` | 从 `dodge` 生成可跑的新游戏骨架、DESIGN/REVIEW 模板 |
| `npm run analyze -- <id> <URL>` | 建 `analysis/`，生成 craft-anything 调用和复核包骨架；加 `--run` 直接抓页面 |
| `npm run analyze -- <id> --mini-game "名称"` | 微信小游戏：只建目录和 ANALYSIS/REVIEW 骨架，采集靠截图 + 试玩 |
| `powershell -File tools/scripts/win-shot.ps1 -List` | 列出可截图窗口；加 `-Title`/`-Process` 和 `-Out` 截微信小游戏窗口 |
| `npm run check:game -- <id>` | 单款游戏 G0–G4 检查，默认按发布候选标准 |
| `npm run check:game -- <id> --gate G5 --local` | 加上构建产物、本地分析和 smoke 报告检查 |
| `npm run smoke -- <id> --build` | 重新构建后跑桌面 1280×720、手机竖屏 390×844、横屏 844×390 并截图 |
| `npm run check` | 仓库级检查 + 文档链接/模板检查（CI 用） |
| `npm run check:dist` | 审计 `dist/`：路由、资源引用、源码/密钥泄漏 |
| `npm run release -- --site-repo GameSet <id>` | 按子路径构建 + 审计产物，不 push |
| `npm run handoff -- <id>` | 把分支、改动、最近提交、门禁写进 `analysis/SESSION.md` |
| `npm run status` | 打印所有游戏的状态；`--write` 更新 ROADMAP 自动区块 |

## 阶段门禁

| 门禁 | 产物 | 自动化 |
| --- | --- | --- |
| G0 准备 | id、目录、`game.json`、入口、缩略图 | `check:game --gate G0` |
| G1 分析 | `ANALYSIS.md`、`REVIEW.md`、截图索引 | `check:game --gate G1 --local` |
| G2 策划 | `DESIGN.md`（规则、数值、手机操作、验收） | `check:game --gate G2` |
| G3 切片 | 开始 → 一局 → 结算 → 重开 | `check:game --gate G3` + 人工试玩 |
| G4 内容 | 模型、音效、手机、HUD | `check:game --gate G4` + `smoke` |
| G5 发布 | `dist/`、Pages | `check:game --gate G5 --local` + 线上复验 |

**不要跳过 G1/G2 直接大规模写代码。** 分析可以短，但必须存在；手机操作没写清不能进 G2。

## 已知坑

- Vite 8 对 dev/preview/build 有项目级 command lock；同一个根目录不要并行开 dev 或 preview。
- `npm run build` 会写 `dist/`，多个会话必须串行；`typecheck` / `check:*` 只读，可以并行。
- `games/*/analysis/` 被 gitignore，也不参与构建；CI 里没有截图和 smoke 报告，G1/G5 的本地项只警告。
- `tools/` 默认全部忽略，只有 `tools/scripts/` 能提交；CI 依赖这些脚本，漏提交会让 `npm run check` 失败。
- `game.json` 的 `thumbnail` 写了就必须有文件，否则首页静默退回渐变；`order` 重复排序不稳定。
- 没有 lint / 单元测试脚本；最低验证是 `npm run typecheck`，发布验证是 `check:game --gate G5 --local` + `smoke --build`。
- `smoke` 默认复用已有 `dist/`；改完代码必须加 `--build`，而且 `--build` 内部只调 Vite，不做类型检查。
- `check:game --gate G5` 需要先有 `dist/`；smoke 报告缺失只是 warning，报告只校验日期，不保证对应最新代码。
- `smoke` 是无头 Chrome 的视口/触摸模拟，不覆盖真机触控、音频策略和性能。

## 提交与发布

- **每完成一版可玩游戏就自动发布，不用再等用户确认。** 一版 = 通过 G4/G5、桌面和手机都能玩的增量版本，不是每次保存或每个小 commit。
- 发布流程：`npm run typecheck` → `SITE_REPO=<仓库名> npm run build` → `npm run smoke -- <id> --build` → `npm run check:game -- <id> --gate G5 --local` → `SITE_REPO=<仓库名> npm run check:dist`。只提交 `games/<id>/` 和必要文档；推功能分支由发布负责人合并 `main`，单人开发可直接推 `main`。合并/推送后 Actions 自动构建并部署 Pages，不需要手动上传 `dist/`。
- 发布后：用无痕窗口打开 `.../games/<id>/` 复验，更新 `docs/ROADMAP.md` 的线上链接和提交号；线上坏了先 `git revert`，让 Actions 重新部署。
- 并行时发布串行：一次只合并/推送一个版本；WIP 游戏留在分支，不要让半成品把全仓 `build` 弄失败。
- 提交前：`npm run check:game -- <id> --gate G4`、`npm run typecheck`，需要时 `npm run build`。
- 只提交预期文件：游戏源码、`game.json`、`index.html`、`DESIGN.md`、`REVIEW.md`、模型源/产物、音频成品。
- 不提交：`analysis/`、`dist/`、`tools/`（`tools/scripts/` 除外）、`.env`、密钥、sourcemap。
- `git push` 成功不等于发布完成；Pages deploy 成功、线上链接别人能打开才算。
- 发布方式 A/B/C 见工作流第 10 节；当前仓库是公开仓库（方式 A），源码会随仓库公开，自动发布也会公开源码；只想分享游戏时优先 B/C，需要先迁移仓库。

## 先读文档

- `docs/game-development-workflow.md`：完整 SOP 和 G0–G5 门禁。
- `docs/tools/checks.md`：每个检查命令覆盖什么、已知限制。
- `docs/ROADMAP.md`：当前游戏状态、负责人和发布优先级。
- `docs/templates/DESIGN.md`、`REVIEW.md`、`SESSION.md`：方案、复核包、交接。
- `shared/mountGame.ts`：外壳契约的最终来源。

## 报告格式

做完一件事，写清楚：**做了什么、跑了哪些检查、哪些没验证、还有什么未决问题**。不要把“类型检查通过”说成“手机能玩”；没跑真机就明确说没跑。
