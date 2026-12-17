# 从原版分析到上线：GameSet 新游戏开发流程

本文是 GameSet 的标准化开发流程（SOP），适用于每一款新游戏，也适用于接手项目的同学或 AI 代理。

> **手机是硬要求。** 每款游戏必须同时支持桌面（键鼠）和手机（触屏）；手机不能玩，就不算完成，不能发布。
>
> **对外分享的是游戏链接。** 目标是让别人打开链接就能玩。当前仓库是公开仓库（方式 A），源码会随仓库公开；要源码私有，按第 10 节 B/C 迁移。

原版来源有两类，流程只在第 6 节分叉：

| 来源类型 | 典型样子 | 分析手段 |
| --- | --- | --- |
| 网页游戏 | 有 `https://` 链接，浏览器直接能打开 | craft-anything 抓页面 + 手动试玩 |
| 微信小游戏 | 只能在微信里搜索 / 分享卡片打开，没有网页 URL | 微信窗口截图 + 手动试玩（[说明](tools/wechat-minigame.md)） |

一句话流程：

```
分析原版（网页抓取 / 小游戏截图 + 试玩）→ 写策划实施方案 → Forma / Earshot / three.js 制作
→ 验证（桌面 + 手机）→ 构建并发布可玩版本到 GitHub Pages
```

---

## 怎么用这篇文档

| 你的情况 | 先读 |
| --- | --- |
| 新游戏从零开始 | 0 → 1 → 2 → 3 → 6 → 7 → 8 → 9 → 10 |
| 原版是网上的游戏，有链接 | 6.2 |
| 原版是微信小游戏，没有链接 | 6.1 → 6.3 |
| 接手一个做了一半的游戏 | 5（先读 SESSION.md）→ 11 → 6 / 7 → 8 → 9 |
| 用 WorkBuddy 免费额度模型开发 | 8.8 + 5 |
| 只想发布 | 10 → 9 |
| 只想做模型 / 音效 | 8.4 / 8.5 |
| 只想检查 / 发布 | 2.1 → 9 → 10 |
| 多会话并行 | 4 + 5 |
| AI 代理接手 | 14 + 对应阶段 |

专用文档：

- [分析模板](templates/ANALYSIS.md)
- [设计模板](templates/DESIGN.md)
- [复核包模板](templates/REVIEW.md)
- [会话交接模板](templates/SESSION.md)
- [craft-anything 详细用法](tools/craft-anything.md)（网页原版）
- [微信小游戏分析](tools/wechat-minigame.md)（没有链接的原版）
- [Forma 详细用法](tools/forma.md)
- [Earshot 详细用法](tools/earshot.md)
- [自动化检查与脚本](tools/checks.md)
- [项目状态板](ROADMAP.md)

---

## 0. 一分钟版

1. 定游戏 `id`，建 `games/<id>/`，开分支 / worktree；多会话先读第 4 节。**开工前先跑 `npm run handoff -- <id>`，把本次目标、工作计划、恢复入口写进 `games/<id>/analysis/SESSION.md`；每完成一步就更新进度与结果。**
2. 先定原版来源类型（网页 / 微信小游戏），再净室分析：**先实机试玩 + 截图，再写文档**——网页用 craft-anything 抓页面，小游戏用截图 + 试玩；保留链接或名称/入口、日期和截图，写 `ANALYSIS.md` 和 `REVIEW.md`。报道 / 攻略只能当假设。
3. 写 `DESIGN.md`：规则、数值、**手机操作**、资产、验收标准；用户复核后再写代码。
4. 复制 `games/dodge/` 做垂直切片：先跑通「开始 → 一局 → 结算 → 重开」。游戏实现必须由 WorkBuddy 免费模型完成：开工先按第 8.8 节登记任务到 WorkbuddyUse，再用 `workbuddy.mjs run` 派发；调度者只负责发布任务、验收和发布（只允许 `deepseek-v4.1-flash`）。
5. 3D 用 Forma，音效用 Earshot；成品提交，运行时不依赖工具。
6. 验证：先 `npm run typecheck`，再 `SITE_REPO=<仓库名> npm run build`，然后 `SITE_REPO=<仓库名> npm run smoke -- <id> --build`、`npm run check:game -- <id> --gate G5 --local`、`SITE_REPO=<仓库名> npm run check:dist`；最后人工确认桌面、手机竖屏/横屏、Safari 音频、性能。
7. 每完成一版可玩游戏就发布：提交并合并/推送到 `main`，Actions 自动构建并部署 Pages，不需要手动上传 `dist/`。当前仓库是公开仓库（方式 A），源码会随仓库公开；要源码私有，按方式 B/C 迁移后再发布。
8. 发布后用无痕窗口复验具体游戏链接，更新 README / `ROADMAP.md` 的线上链接和提交号，把 `.../games/<id>/` 发给别人。
9. 上下文到约 50% 写 handoff 再压缩；额度将耗尽时立即把当前步骤、已改文件和恢复入口写清楚。

---

## 1. 术语与目标

| 词 | 含义 |
| --- | --- |
| 提交 / `git commit` | 源码进本地 Git，用于版本管理 |
| 推送 / `git push` | 源码进 remote（可以是私有仓库） |
| 发布 | 把 `dist/` 放到 Pages，别人打开链接能玩 |
| 源码仓库 | 开发仓库，可以私有；`games/`、`tools/`、`analysis/` 在这里 |
| 部署仓库 | 只放构建产物 `dist/` 的公开仓库（可选） |
| `dist/` | `npm run build` 生成的静态网站，真正对外的东西 |
| 原版来源 | 被分析的那款游戏：网页 URL，或只能通过微信打开的微信小游戏 |
| 微信小游戏 | 跑在微信里的游戏包，没有可抓取的网页；分析靠窗口截图和试玩，见 [说明](tools/wechat-minigame.md) |
| 复核包 | `games/<id>/REVIEW.md`：原版链接或小游戏名称/入口、截图索引、关键结论 |
| 门禁 | 阶段结束的硬性检查，见第 2 节 |

三条底线：

- **手机可玩是发布门槛。** 不是「有空再适配」。
- **只借鉴玩法机制。** 不复制原版代码、美术、音频、文案、Logo、关卡数据。
- **发布的是游戏。** `git push` 成功不等于发布完成；线上链接能玩才算。

---

## 2. 阶段门禁

| 门禁 | 产物 | 通过条件 | 谁确认 |
| --- | --- | --- | --- |
| G0 准备 | id、目录、分支/worktree、order | 归属和地址确定；`id` 发布后不改 | 发起人 |
| G1 分析 | `ANALYSIS.md`、`REVIEW.md`、截图 | 原版来源（链接，或小游戏名称 + 入口）/日期、核心循环、操作、数值、未决问题齐全 | 用户复核 |
| G2 策划 | `DESIGN.md` | 规则、数值、资产、手机操作、验收标准可执行 | 用户确认 |
| G3 垂直切片 | 可跑通一局 | 开始 → 游戏 → 结算 → 重开；桌面可玩 | 开发者 |
| G4 内容完成 | 模型、音效、关卡、难度 | 桌面 + 手机完整试玩；暂停/重开/最高分正常 | 开发者 |
| G5 发布 | `dist/`、Pages | 无痕窗口 + 另一台手机/他人可玩；源码公开范围符合预期 | 发布负责人 |

**不要跳过 G1/G2 直接大规模写代码。** 分析和方案可以短，但必须存在。

### 2.1 自动化门禁

机械检查不要靠人记，先跑命令：

| 命令 | 覆盖 | 什么时候跑 |
| --- | --- | --- |
| `npm run typecheck` | 全仓 TypeScript | 每次改完、`build` 前 |
| `npm run check:game -- <id>` | G0–G4：meta、入口、DESIGN/REVIEW、手机、音频、模型、路径 | 每个阶段结束 |
| `npm run check:game -- <id> --gate G5 --local` | 加上 `dist/` 路由、本地 `ANALYSIS.md` 和 smoke 报告 | 发布前 |
| `npm run smoke -- <id> --build` | 重新构建后跑桌面 1280×720、手机 390×844 / 844×390 加载并点开始 | G4/G5 |
| `npm run check` | 仓库级不变量 + 文档链接/模板 | 提交前、CI |
| `npm run check:dist` | 公开产物：路由、资源引用、源码/密钥泄漏 | `build` 之后 |
| `npm run release -- --site-repo GameSet <id>` | 子路径构建 + 产物审计 | 发布前 |

- 发布顺序：`typecheck` → `build` → `smoke --build` → `check:game --gate G5 --local` → `check:dist` → `check`。`check:game G5` 需要先有 `dist/`；smoke 报告缺失目前只是警告，不能省。
- 自动化全绿后，提交并合并/推送到 `main`；Actions 自动构建并部署 Pages，再按第 10.6 节复验线上链接。
- `check:game` 默认按发布候选 G4 检查；WIP 可以用 `--gate G2` / `G3`。
- `check:repo` 默认只对结构性问题返回非零，避免 WIP 游戏把 CI 弄红；发布前用 `--strict`。
- 命令覆盖不了手感、画面、原创性、真机音频和“别人能玩”，这些仍然按下面的门禁人工确认。
- 完整说明和已知限制见 [自动化检查](tools/checks.md)。

### Definition of Ready

开始写代码前，确认：

- [ ] `id`、中文名、`order` 已定
- [ ] 原版来源类型已定（网页 URL / 微信小游戏）；链接或小游戏名称 + 搜索入口、访问日期、截图已保留
- [ ] `REVIEW.md` 已建
- [ ] `DESIGN.md` 已写，手机操作已写清
- [ ] 分支 / worktree 已确定
- [ ] 源码可见性 / 发布方式已选（A/B/C，见第 10 节）
- [ ] 验收标准可测试
- [ ] 用户已复核分析和方案

---

## 3. 手机是硬要求

每款游戏发布前必须满足：

### 输入

- 支持触屏：点按、拖动、按住，至少覆盖核心操作。
- 不依赖 hover、右键、键盘快捷键才能玩。
- `game.json` 的 `controls` 必须写手机操作，例如「手机按住屏幕左右拖动转向，点屏幕上半部分跳跃」。
- 触控目标建议 ≥ 44×44 CSS px；HUD 里可点的按钮单独设 `pointer-events: auto`。

### 布局

- 竖屏 390×844 和横屏 844×390 都要完整可玩，不破版。
- HUD 不挡核心视野；窄屏缩小数值字号或改布局。
- `index.html` 使用 `viewport-fit=cover`，CSS 处理 `env(safe-area-inset-*)`。
- 触屏设备上不显示「按 P / Esc 暂停」这类键盘提示；暂停用屏幕按钮。

### 音频与性能

- 音频在用户首次点击/触摸后启动，不能在加载时自动播放。
- 循环音在暂停、结束、切后台时停止；Safari/WebKit 要有非 Ogg 兜底。
- 手机像素比外壳已限制在 2；仍要控制阴影、粒子、透明材质和 draw call。
- 目标：中端手机稳定 30fps 以上；桌面 60fps。

### 验收

- 用 Chrome DevTools 设备模拟至少跑一遍 390×844 和 844×390。
- 条件允许时用真实手机跑一遍；模拟器不能代替真实触控和音频测试。
- 手机不能玩，就不能发布。

---

## 4. 并行开发：多个会话同时做不同游戏

> 只开一个会话可以跳过；同时开两个以上，先读这一节。

### 总原则

**一个游戏 = 一个 `id` = 一个分支 = 一个可写工作区。**

每个会话只写自己的 `games/<id>/`；共享文件只读，或者由发布负责人统一改。

`package.json` / `package-lock.json`、`shared/`、`hub/`、根配置、`.github/`、`README.md`、`docs/` 是仓库级共享文件；并行时不要各自改，需要时单独开一个基础设施 PR。

### 推荐：每个游戏一个 git worktree

```bash
git fetch origin
git worktree add ../GameSet-<id> -b feat/<id> origin/main
cd ../GameSet-<id>
npm ci
```

没有 remote 时把 `origin/main` 换成 `main`。先把流程文档等基础设施提交到 `main`，再开 worktree；新 worktree 只包含已提交内容。

- 每个 worktree 有自己的工作文件、git 索引、`dist/`、`node_modules`，不会抢 `index.lock`。
- 每个 worktree 都用自己已提交的 `tools/scripts/` 跑 `npm run check:*`、`smoke`、`status`；脚本按自身位置推导仓库根目录，用主 worktree 的绝对路径跑检查的是主 worktree，不是当前 worktree。
- 重型工具链（`tools/craft-anything`、`tools/earshot`、`tools/_toolchain`）不必复制；需要时用目录联接共享，输出参数指向当前 worktree。
- 不要把主 worktree 的 `tools/scripts` 传给别的 worktree，也不要整个 `tools` 联过去——worktree 里已有自己的一份 `tools/scripts`。
- Forma 是全局 npm 包，各 worktree 都能用；模型只写自己的 `out/`。
- 合并后清理：`git worktree remove ../GameSet-<id>`。

`npm ci` 会各装一份 `node_modules`（约几百 MB）。磁盘紧张时至少给同时开发的两个游戏各留一份；不要让多个 worktree 共用同一个 `node_modules` 软链接。

### 只能在同一个工作目录开多个会话

- **只写自己的游戏目录**：`games/<id>/`（含 `analysis/`、`models/`、`audio/`、`DESIGN.md`）。
- **不要切换分支**：`git switch` / `git checkout` 会影响所有会话；需要不同分支就用 worktree。
- **不要 `git add -A` / `git add .` / `git commit -a`**：会把别的会话的改动一起提交。只 `git add games/<id>`。
- **不要 `git stash` / `git reset` / `git clean`**：这些是工作区级别的，会动到别人的文件。
- **git 写操作串行**：`add` / `commit` / `rebase` / `merge` 一次只让一个会话做；遇到 `index.lock` 先确认没有 git 进程。
- **不要改共享文件**：`shared/`、`hub/`、`docs/`、根配置、`.github/`、`tools/scripts/`、`README.md`。
- **不要同时 `npm install` / 改 `package.json` / `package-lock.json`**：会互相覆盖依赖树。
- **不要同时 `npm run build`**：都会写 `dist/`。`npm run typecheck`、`check:game`、`check:repo`、`check:docs` 是只读的，可以并行。
- **`smoke` 会起 preview 和 Chrome，串行跑**；Vite 的 command lock 也意味着同一个项目根目录同时只能有一个 preview。
- **同一个项目根目录只跑一个 dev server。** Vite 8 有 command lock，第二个 `npm run dev` 会直接拒绝（不是自动换端口）。要各自独立，就用 worktree；同一个工作区就共用终端打印的地址。
- **串行使用重工具**：craft-anything 浏览器抓取、Earshot 生成、Forma 全量构建都会抢 CPU/缓存/浏览器配置。
- **临时文件带游戏 id**：`.zcode/plans/plan-<id>.md`、`.zcode/tmp/<id>-*.png`。
- **`order` 先约定区间**：例如 A 会话 100–199，B 会话 200–299。
- **README / ROADMAP 只由发布负责人改**：避免同一段冲突。
- **看到不属于自己的改动，不要回滚**：`git status` 里别的游戏的文件，忽略它们。

### 状态板与发布负责人

- `docs/ROADMAP.md` 记录每个游戏的状态、负责人、分支/worktree、设计/复核/线上情况；只在门禁处更新。
- 指定一个「发布负责人」会话：负责 README、ROADMAP、合并顺序、Pages 发布。
- 合并 PR 一个一个来；`.github/workflows/deploy.yml` 的 `concurrency: pages` 会取消旧部署，等 deploy 完成再合下一个。

---

## 5. 工作计划与上下文管理：开工先落盘，边做边更新

模型额度可能随时耗尽，对话上下文也可能在中断后丢失；**磁盘上的文档才是其他模型/会话接手的唯一可靠依据**。所以不能只在快压缩时才写交接，而是每次开工先写计划，过程中实时更新进度。

### 文件放哪

- **游戏任务**：`games/<id>/analysis/SESSION.md`（本地文件，`analysis/` 不进仓库，不提交）。
- **跨游戏 / 基础设施 / 文档任务**：`.zcode/plans/plan-<任务名>.md`（本地文件，已被 gitignore）。
- 文件已存在就先读再改，保留之前的目标、决策和进度日志，不要整份覆盖。
- 计划、进度、命令结果不要只留在对话里；要写到磁盘上。

### 开工前：先写工作计划

在写代码、改共享文件、抓原版或跑构建之前，先花 30 秒更新 `SESSION.md`（游戏任务先跑 `npm run handoff -- <id>` 生成事实部分），至少写清：

- **本次目标**：这一轮要完成什么、对应哪个门禁/模块。
- **工作计划**：拆成 3–7 个可验证的小步骤，用 `- [ ]` 列表；每步写清要改的文件或要跑的命令。
- **当前正在做**：第一步是什么，第一条命令是什么。
- **恢复入口**：如果此刻中断，下一个模型第一条命令该跑什么、先看哪个文件。
- **已知约束**：分支/worktree、不能动的文件、用户已经确认的决策。

状态标记统一用：`[ ]` 未开始，`[~]` 进行中，`[x]` 已完成，`[!]` 阻塞或失败。

### 过程中：实时更新进度

每完成一步、每换一个模块、每次跑长命令前后，都要更新同一份 `SESSION.md`：

- 开始一步：把该步改成 `[~]`，更新「当前正在做」和「更新时间」。
- 完成一步：改成 `[x]`，记录改动了哪些文件、跑了什么命令、结果是什么（通过/失败、关键数字），以及下一步。
- 失败/阻塞：记录报错摘要、原因假设和下一次尝试命令，不要只写「失败了」。
- 跑构建、smoke、craft-anything、Earshot、Forma 等长任务前：把命令和预期验证点写进去；跑完立即回填结果。
- 每隔约 10–15 分钟或每完成一个可验证的小目标更新一次，**不要等上下文到 50%**。

示例格式：

```markdown
## 工作计划
- [x] 1. 复现问题并记录现象
- [~] 2. 修改 rules.ts 并补回归用例
- [ ] 3. 跑 typecheck、check:game 和 smoke

## 当前正在做
- 当前步骤：2 / 3
- 已改文件：games/demo/src/core/rules.ts
- 刚跑过的命令与结果：npm run typecheck 通过
- 恢复入口：继续改 games/demo/src/core/rules.ts 的 endTurn()，然后跑 typecheck
- 阻塞 / 未决问题：无

## 进度日志
- 14:20 步骤 1 [x]：复现成功，录屏见 analysis/playtest/03-bug.png
- 14:25 步骤 2 [~]：已改权重计算，待补测试
```

### 额度耗尽 / 上下文压缩前

不要停在「文件改了一半、下一步只在对话里」的状态。发现额度将尽或上下文接近上限时：

- 立即停止开新模块，先把当前小步骤收尾到能编译/能运行，或精确记录停在哪一行、哪个函数。
- 跑一次 `npm run typecheck`（以及当前阶段需要的检查），把结果写进 `SESSION.md`。
- 跑 `npm run handoff -- <id>` 更新分支、已改文件、最近提交和门禁；保留手写的计划与进度。
- 在 `SESSION.md` 写清：当前步骤、已改文件、最后一条成功/失败命令、下一条要跑的命令、未决问题。这就是其他模型的「恢复入口」。
- 已确认的规则/数值同步写进 `DESIGN.md`，不要只留在 SESSION.md 或对话里。
- 如果项目允许，在功能分支做 WIP 提交；不要提交 `analysis/`、`dist/`、工具链。

### 另一个模型接手：先恢复，再继续

1. 先找并读 `SESSION.md`（原工作目录或原 worktree 的 `games/<id>/analysis/SESSION.md`；跨机器接手需要上一会话把该文件带过来）。
2. 读 `DESIGN.md` / 相关文档里「关键决策」对应的章节。
3. 看「当前正在做」「进度日志」「恢复入口」和「未决问题」。
4. 跑 `git status --short`、`git diff --stat`，核对实际文件与 SESSION.md 记录是否一致；不一致时以工作区证据为准，并立刻修正文档。
5. 跑 `npm run typecheck` 和当前阶段需要的 `check:game` 复核，再从 `[~]` 或下一个 `[ ]` 步骤继续；已完成且有证据的步骤不要从头重做。

### 50 / 70 / 85 三档

- **50%**：更新完整 handoff（含恢复入口），准备压缩；完成当前小阶段。
- **70%**：不再开新模块，只收尾当前垂直切片。
- **85%**：停止开发，提交/备份，确保 `SESSION.md` 能独立指导接手，压缩后再继续。

判断方式：看客户端显示的上下文占用；没有显示时，按已产生的大截图、日志、代码和工具输出估算，宁可早一点。额度耗尽没有预警，所以平时就要保持 `SESSION.md` 最新。

---

## 6. 阶段 1：分析原版

目标：弄清原版「长什么样、怎么玩、为什么好玩」，形成可复核的行为规格。

先判断来源类型，再选采集方式：

| 来源类型 | 怎么判断 | 采集方式 | 详细步骤 |
| --- | --- | --- | --- |
| 网页游戏 | 有 `https://` 链接，浏览器能直接打开 | craft-anything 抓页面（1440 / 390）+ 截图 + 手动试玩 | [craft-anything](tools/craft-anything.md)，见 6.2 |
| 微信小游戏 | 只能在微信里搜索、分享卡片打开，没有网页 URL | 微信窗口截图（PC 看结构、手机看触控）+ 手动试玩 | [微信小游戏分析](tools/wechat-minigame.md)，见 6.3 |

模板：[ANALYSIS](templates/ANALYSIS.md) 和 [REVIEW](templates/REVIEW.md)。证据的形式不同，结论的要求一样。

> **硬要求：结论必须来自实机试玩和真实游戏画面。** 写 `ANALYSIS.md` / `DESIGN.md` 之前先玩起来：至少完整体验一遍核心循环（开局 → 操作 → 失败或胜利 → 结算 → 重开），并按编号截图。报道、攻略、拆解、回忆只能用来补充背景或提出假设；凡未经实机确认的结论一律标【待验证】，且必须在进入 G2 之前补齐关键截图、更新文档。零实机截图的 G1 不算通过。

### 6.1 净室规则（两类来源都适用）

- 只看访客可见信息：截图、可见文本、布局、颜色、字体、交互流程。
- 不登录、不提交表单、不点广告、不绕过付费墙，不下载原版游戏包。
- **不复制**原版代码、美术、模型、音频、Logo、名称、文案、关卡数据。
- `analysis/` 里的原版截图只作分析复核，不能作为游戏素材。
- 微信小游戏额外三条：**不解包 `.wxapkg`、不抓包、不反编译**；不绕过广告、授权和内购；不用原版名称 / Logo / 角色做我们的标题、缩略图和文案。

### 6.2 网页原版：用 craft-anything

1. 建 `games/<id>/analysis/`，保存原版链接、访问日期、截图。先跑 `npm run analyze -- <id> <URL>` 生成目录、调用 JSON 和复核包骨架。
2. craft-anything 抓页面（1440 / 390 两种宽度）。
3. 手动试玩：核心循环、操作、失败/胜利、成长、手机视口。
4. 记录数字：速度、血量、伤害、冷却、价格、波次间隔、关卡长度；读不到标【待验证】。
5. 写 `ANALYSIS.md`。
6. 写 `games/<id>/REVIEW.md`：链接、访问日期、截图索引、关键结论、待复核。
7. 原始截图留在 `analysis/reference/`、`analysis/capture/`、`analysis/playtest/`；**不要删除**，直到用户复核完成。

### 6.3 微信小游戏：截图 + 试玩

小游戏没有网页 URL，craft-anything 打不开；**证据从「页面快照」换成「截图 + 试玩笔记」**。完整清单见 [微信小游戏分析](tools/wechat-minigame.md)，最短路径是：

1. `npm run analyze -- <id> --mini-game "小游戏名称"`，建目录和 `ANALYSIS.md` / `REVIEW.md` 骨架（不生成 craft-anything 调用）。
2. PC 端微信打开：记首次加载耗时，用 `tools/scripts/win-shot.ps1` 按窗口截加载、开始、教学、核心玩法、失败、结算、成长/设置（命令见 [微信小游戏分析](tools/wechat-minigame.md)）。
3. 手机端微信再玩一局：只用手指，截竖屏整体、操作区、HUD 安全区、横屏（如支持）。手机端的触控证据比 PC 端更重要，因为发布目标是手机浏览器。
4. 记录来源标识：原名、搜索关键词 / 入口路径、开发者/主体、版本号（可见时）、访问日期。**只记录，不点授权**。
5. 数值只能靠可见 UI 和计时，读不到标【待验证】；微信登录、好友排行、分享、激励广告、内购只记录不复刻。
6. 截图按 `01-start.png`、`02-tutorial.png`……编号放 `analysis/playtest/`，原图不覆盖。
7. 写 `REVIEW.md` 时把「原版链接」写成小游戏名称 + 搜索入口，保证别人能搜到同一款。

### 6.4 退出条件（G1）

- 一句话能说清核心循环。
- 能说清操作、胜负、计分、难度、成长。
- 至少 3 个数值锚点和 3 个视觉锚点。
- 手机操作方式有记录。
- 未确认的问题有验证方法。
- **来源可复核**：网页写链接 + 日期；小游戏写原名 + 搜索入口 + 日期（能看到版本号就一起写），用户照着重开同一款就能核对。
- **关键结论有实机截图对应**：核心循环、操作、失败/胜利、结算各至少 1 张真实画面截图，并在 `REVIEW.md` 索引中标出对应结论；只有二手资料、零实机截图不算过 G1。
- 来源记录、访问日期、截图索引齐全；用户能复核。
- 没有把原版素材复制进项目资源；没有抓包 / 解包 / 逆向产物。

---

## 7. 阶段 2：写策划实施方案

方案写在 `games/<id>/DESIGN.md`，提交进仓库。模板：[DESIGN](templates/DESIGN.md)。

### 必须冻结的决策

| 决策 | 示例 | 为什么现在定 |
| --- | --- | --- |
| `id` | `neon-rush` | 文件夹、URL、最高分 key，发布后不能改 |
| 中文名 | 霓虹狂飙 | 首页卡片、标题、开始面板 |
| 单局时长 | 60–90 秒 | 决定赛道长度、数值和节奏 |
| 视角 | 第三人称追尾 / 俯视 / 侧视 | 决定模型、镜头、操作 |
| 核心操作 | 左右 + 油门 + 氮气 | 决定输入映射和手机布局 |
| 手机操作 | 按住拖动 / 点按 / 屏幕按钮 | 手机是发布门槛 |
| 计分公式 | 里程 + 道具 + 超车 + 名次 | 决定 HUD 和结算 |
| 资产范围 | 3 个 GLB + 8 个音效 | 防止范围膨胀 |
| 发布方式 | A / B / C | 决定源码是否公开、Pages 在哪 |
| 非目标 | 不做联机、不做车库 | 防止中途加需求 |

### 必须写清

- 原版来源（网页链接，或小游戏名称 + 搜索入口）与访问日期、`REVIEW.md` 位置。
- **依据标注**：`DESIGN.md` 里的玩法 / 数值结论要能对应到 `REVIEW.md` 的截图索引；二手资料推出的假设标【待验证】并写明回退方案。
- 规则、状态机、胜负、计分公式。
- 数值表：速度、生成间隔、伤害、冷却、得分权重、分阶段难度。
- 手机操作、HUD 布局、竖屏/横屏、安全区。
- 资产清单：模型、音效、UI、缩略图，全部原创或有授权。
- 验收标准：桌面 + 手机都能测。
- 非目标。

### 退出条件（G2）

- 另一个开发者/AI 只看 `DESIGN.md` 就能实现。
- 每条验收标准能实际测试。
- 手机操作和布局明确。
- 资产清单完整、原创。
- 用户已复核原版来源（链接或小游戏）、截图和方案。
- 关键玩法结论都有实机截图支撑；无法实机验证的部分已列入待复核并给出回退方案。

---

## 8. 阶段 3：制作

### 8.1 先做垂直切片

1. 页面能打开，开始面板出现，`update` 在跑。
2. 一个场景 + 一个相机 + 一个核心操作 + 计分 + 结束 + 重开。
3. 核心机制：障碍/敌人/道具/AI/Boss。
4. 内容与难度：分阶段、生成规则、对象池。
5. 模型与音效：Forma + Earshot。
6. 打磨：镜头、特效、HUD、手机、缩略图。

每一步跑 `npm run typecheck`，阶段结束跑 `npm run check:game -- <id> --gate G3/G4`。

### 8.2 游戏骨架

复制 `games/dodge/`：

```bash
npm run new:game -- <id> "中文名"
```

它会生成可跑的骨架、`game.json`、`DESIGN.md`、`REVIEW.md`；先 `--dry-run` 可以只看要创建哪些文件。

- 删除 `Dodge.ts`，新建 `<Game>.ts`。
- 改 `main.ts`、`game.json`、`index.html`。
- 保留 `lang="zh-CN"`、`#app`、`./main.ts`。
- `game.json` 的 `controls` 必须包含手机操作。
- `thumbnail` 必须和真实文件同名；拿不到就先删掉字段。
- 不需要改 `vite.config.ts`；`games/<id>/index.html` 会自动成为入口。

### 8.3 外壳契约

`shared/mountGame.ts` 已经处理画布、渲染循环、尺寸自适应、开始/暂停/结束面板、重开和最高分。详细 API 见 `README.md` 和源码；这里只列必须遵守的：

- 不要自己实现开始、暂停、结束、重开面板。
- `onStart()` 在每局开始（含重开）调用，重置全部状态。
- `update(dt, time)` 的 `dt` 已限制 ≤ 0.05s。
- `ctx.setScore()` 只在 playing/ending 有效；`ctx.end()` 一局只调用一次。
- `dispose()` 只在页面销毁时调用；重开不会调用。
- 需要死亡动画时设置 `outro`；`onEnd()` 在 `ctx.end()` 后调用。
- 不要自己写「暂停」「再来一局」文案，用 `shared/strings.ts`。
- HUD 用 `createStat()`；需要点击的按钮单独设 `pointer-events: auto`。
- 资源路径一律 `new URL('./...', import.meta.url).href`，不要以 `/` 开头。

### 8.4 Forma 模型

详细用法：[Forma](tools/forma.md)。

```bash
npm i -g forma-3d
node games/<id>/models/build.mjs
node games/<id>/models/build.mjs --only car
```

- 源码 `models/src/*.forma`，产物 `models/out/*.glb` + 预览。
- 模型自包含；单位米、Y 朝上、原点在底面中心、正面 +Z。
- 水密实体；`cut()` 高顶点多边形容易出非流形网格，挖洞用 `extrude2d`。
- 预览颜色偏深，以 three.js 为准。
- 单个 GLB 尽量 < 1 MB；手机性能优先。
- 提交 `src/`、`build.mjs`、`out/*.glb`、预览；游戏运行不依赖 Forma。

### 8.5 Earshot 音效

详细用法：[Earshot](tools/earshot.md)。

```bash
tools/scripts/earshot-run.sh sounds --search splash
tools/scripts/earshot-run.sh make --spec games/<id>/audio/sounds.json -o games/<id>/audio
```

- 所有音效一次 `--spec` 生成，保证音量平衡。
- 循环音用 ogg/webm/wav/flac；不要用 mp3，接缝会停顿。
- 看到 `earshot makes no X` 就是替身，换措辞或指定 `sound`。
- Safari/WebKit 要有非 Ogg 兜底。
- 音频在用户手势后启动；暂停/结束停循环音。
- 成品提交；运行时不依赖 Earshot。

### 8.6 手机适配与打磨

- 触屏输入：点按、拖动、按住；不要依赖 hover。
- HUD 按钮 ≥ 44×44 CSS px；`pointer-events: auto`。
- 竖屏/横屏都检查；窄屏缩小字号或改布局。
- `viewport-fit=cover` + `env(safe-area-inset-*)`。
- 触屏不显示键盘提示；暂停用屏幕按钮。
- 手机像素比 ≤ 2；减少阴影、粒子、透明材质。
- 连续重开 3 次，检查残留对象/计时器/音效/分数。
- 缩略图 16:9、宽约 960，用实机截图裁切。

### 8.7 阶段检查点提交

每个阶段结束都在功能分支提交，不要等全部做完：

```bash
git add games/<id>
git commit -m "feat(<id>): ..."
```

不要 `git add -A`；不要提交 `analysis/`、`dist/`、工具链。

### 8.8 WorkBuddy 免费额度模型（默认开发模型）

后续游戏开发调用模型**必须使用 WorkBuddy AI 的免费模型 `deepseek-v4.1-flash`**（x0.00 credits）。本机 `D:\Projects\WorkbuddyUse` 是账号切换与额度调度器（默认 `http://127.0.0.1:37621`）：它保存多个 WorkBuddy 账号快照，读取免费额度用尽状态，在额度用尽时保存任务进度并自动切换到下一个可用账号，全部用尽时返回 HTTP 409。

**模型锁定：** 只允许 `deepseek-v4.1-flash`；付费变体 `deepseek-v4.1-flash-sg` 和其他模型一律禁用。切换器接口和 `workbuddy.mjs` 都会拒绝其他模型。

#### 角色分工与任务登记（强制）

- **调度者（ZCode 等编排模型）只做**：拆任务、写 `SESSION.md` 计划、把任务登记进 WorkbuddyUse 任务清单、用 `workbuddy.mjs run` 派发实现任务、验收检查（`typecheck` / 规则测试 / `build` / `smoke`）、发布与线上复验。
- **具体游戏工作必须由 WorkBuddy 免费模型完成**：分析原版、写策划、改代码/样式/文案、调试、补文档，都通过 `workbuddy.mjs run` 派发给 WorkBuddy 自带 CodeBuddy CLI；调度者不得绕过模型自己直接实现游戏功能。**唯一例外**：按下面「10 分钟无活动检查与降级」确认所有 WorkBuddy 账号都不能正常调用模型后，调度者可依据该流程直接接手完成全部任务，不再调度 WorkbuddyUse。
- **开工前先登记任务**，否则不算开工；任务清单必须能在 WorkbuddyUse 页面或接口里看到：

```bash
# 每个游戏任务第一步：登记到 WorkbuddyUse 任务清单
node tools/scripts/workbuddy.mjs progress --key <id> \
  --title "游戏名" --goal "本次任务目标" --summary "准备开始" --next "第一步" --percent 0

# 核对任务清单与当前任务（GET 无需令牌）
curl "http://127.0.0.1:37621/api/tasks?limit=20"
curl "http://127.0.0.1:37621/api/tasks/active"
```

- 派发给 WorkBuddy 的提示词要自包含：任务目标、涉及文件/模块、约束（手机、净室、不能改共享文件等）、验收命令和完成标准；派发前把当前进度/下一步通过 `--summary/--next/--percent` 一并传入。
- 每个关键步骤都用 `workbuddy.mjs progress` 更新进度、下一步和 `percent`；完成时加 `--complete`。页面任务清单和 `/api/tasks/active` 要能实时看到当前任务。

#### 前置检查

1. WorkBuddy AI 桌面端已安装并登录；`WorkbuddyUse` 中已保存可用账号快照（配置方法见 `D:\Projects\WorkbuddyUse\README.md`）。
2. 切换器在运行：`cd D:\Projects\WorkbuddyUse && node server.mjs`（默认从 37621 起找端口；已在运行就不要重复启动）。
3. 在游戏仓库根目录检查环境和当前账号：

```bash
node tools/scripts/workbuddy.mjs check
```

输出会显示切换器地址、允许的模型、当前账号免费额度、账号列表、`modelGuard` 和 WorkBuddy 自带 CodeBuddy CLI 路径；检查时传 `allowSwitch:false`，不会切换账号。若 `modelGuard` 提醒最近会话用了其他模型，先在 WorkBuddy AI 模型菜单切回 Deepseek-V4.1-Flash。

#### 标准调用流程

每次调用模型前，先按第 5 节更新 `games/<id>/analysis/SESSION.md`（目标 / 工作计划 / 当前步骤 / 恢复入口），再用统一脚本把同一份进度同步给 WorkbuddyUse：

```bash
# 1) 更新任务进度（开工前登记、步骤之间随时调用；不触发模型请求）
node tools/scripts/workbuddy.mjs progress --key <id> \
  --title "游戏名" --summary "已完成第 2 步" --next "下一步做第 3 步" --percent 40

# 2) 调用免费模型：脚本先 POST /api/auto/ensure 保存本次进度并确认账号，
#    必要时自动切换账号，然后读取切换后的当前登录态调用 WorkBuddy 自带 CodeBuddy CLI
node tools/scripts/workbuddy.mjs run --key <id> \
  --title "游戏名" --summary "开始第 3 步" --next "完成第 3 步" --percent 45 \
  -- -p "<任务提示词>" --permission-mode acceptEdits

# 3) 任务完成
node tools/scripts/workbuddy.mjs progress --key <id> --summary "已完成" --percent 100 --complete
```

- `run` 会自动注入 `--model deepseek-v4.1-flash` 并设置 WorkBuddy CLI 所需的运行环境；**不要在 `--` 后传 `--model`、`--fallback-model` 或任何付费变体**，脚本会直接报错。
- `--` 后的参数原样传给 CodeBuddy CLI。需要自动读写/跑命令时按需加 `--permission-mode acceptEdits`、`--allowedTools` 或 `-y` 等；只做只读分析可限制工具（如 `--tools "Read,Glob,Grep"`）。同一工作区同一时间只跑一个会改文件的模型会话；`build` / `smoke` / 原版抓取等长任务仍按硬规则串行。
- `--key` 用游戏 `id`（或跨游戏任务名）保持稳定，切换账号时 `handoff.progress` 和 `task.progress` 靠它恢复上下文。
- 调用前后都要更新 `SESSION.md`：WorkbuddyUse 的进度用于**额度耗尽换账号**，`SESSION.md` 用于**上下文中断/换模型**，两边都要写。

#### 10 分钟无活动检查与降级（5 分钟检查点，强制）

`workbuddy.mjs run` 启动后，调度者要盯着模型输出、目标文件变化和子进程活动；**不能只凭“没有 stdout 输出”判断模型中断**：无头 `--output-format text` 可能只在任务结束时一次性输出，正常工作的模型也可能几分钟没有终端输出。判定标准是**连续 10 分钟没有任何活动**，即同时满足：
- stdout / stderr 没有新增输出（或改用 `--output-format stream-json --include-partial-messages` 后仍无新事件）；
- `games/<id>/` 没有文件改动（`git status` 或文件 mtime 无变化）；
- 子进程没有 CPU / 网络活动或工具执行迹象。

**5 分钟只是检查点**：到 5 分钟先看一次输出、文件变化和进程状态；只要有一项仍在活动就继续等待，并在 `SESSION.md` 记录检查结果。连续 10 分钟仍无任何活动，才判定模型中断/卡死，按下面流程处理：

1. **立即终止本次调用**（停掉后台 task 及残留 `codebuddy` 进程），不要把同一个卡死会话继续挂着等。
2. **检查当前账号是否还能正常使用模型**：
   - 跑 `node tools/scripts/workbuddy.mjs check`，确认切换器在线、当前账号免费额度未用尽、`modelGuard` 正常、登录态文件存在。
   - 再发一次最小健康探测（限时 90–150 秒）：
     ```bash
     node tools/scripts/workbuddy.mjs run --key <id> -- --no-session-persistence -p "只回复 OK" --tools ""
     ```
   - 探测返回 `OK`：账号可用，改用 `--no-session-persistence`、把任务拆小后重试一次（避免会话损坏/提示词过长）；同一账号最多重试一次。
   - 探测超时、TLS 502/网络报错、非 `OK` 或非零退出：判定**当前账号不能正常使用模型工作**，进第 3 步。
3. **自动切换到其他可用账号**：
   - 先 `POST /api/quotas/refresh` 刷新额度；令牌从 `D:\Projects\WorkbuddyUse\data\api-token.txt` 读取，**不要打印、复制或提交令牌**。
   - 用 `GET /api/quota` 找下一个「免费额度未用尽且未到重置时间」的账号 uid，调 `POST /api/accounts/<uid>/switch` 切换（或重新 `workbuddy.mjs run` 让 `/api/auto/ensure` 自动切）。不得改付费变体或其他模型。
   - 切完先重新 `check` + 最小探测确认新账号正常，再登记进度、重试原任务；新账号仍连续 10 分钟无活动（5 分钟检查点）/探测失败就继续换下一个。
4. **所有账号都不能正常工作**（所有可用账号探测均失败，或切换器返回 409 / 全部额度用尽且未到重置时间）：**调度者不再调度 WorkbuddyUse，由 ZCode 直接完成剩余全部任务**（分析、改代码/样式/文案、调试、文档、验收、发布都自己做；仍禁止付费模型）。把判定依据、尝试过的账号与时间、降级时间点写进 `SESSION.md` 进度日志和 WorkbuddyUse 任务进度（`progress --status blocked` 或摘要写明），并在最终汇报中说明「WorkBuddy 全部账号不可用，已由调度者直接完成」。
5. 每次卡死、终止、切换、重试、降级都要在 `SESSION.md` 记一笔（时间、账号、探测结果、后续动作）；不要无限重试同一会话。

#### 返回值与异常处理

- 正常：打印 `WorkBuddy 账号可用：...（quota_ok）`，模型输出直接流到终端。
- 自动切换：打印 `已自动切换 WorkBuddy 账号：旧账号 → 新账号`，脚本会等登录态文件同步到新账号后再读取 token；把输出里的交接摘要/下一步与 `SESSION.md` 对齐后继续。
- **所有账号免费额度用尽且未到重置时间**：脚本打印 `ALL_ACCOUNTS_EXHAUSTED`、最早重置时间和各账号状态，**退出码 3**，不会调用模型。此时先按上面「10 分钟无活动检查与降级」第 2–3 步确认是否还有可正常工作的账号（最小健康探测 + `/api/quotas/refresh`）；若所有账号都不能正常工作，调度者直接接手完成全部任务，不再调度 WorkbuddyUse，把重置时间、判定依据和降级决定写进 `SESSION.md` 与未决问题，并在汇报中告知用户；不要改用付费模型。
- 其他非零退出码：先跑 `node tools/scripts/workbuddy.mjs check` 看切换器、账号、模型守卫和 CLI；不要把错误重试成付费模型。
- 如果脚本提示找不到切换器，按前置检查启动 `node server.mjs`；WorkbuddyUse 不在默认位置时用 `WORKBUDDY_USE_DIR` 指定，切换器用非默认端口时用 `WORKBUDDY_SWITCHER_URL` 指定。

#### 凭据与安全

- 切换器写接口令牌在 `D:\Projects\WorkbuddyUse\data\api-token.txt`；WorkBuddy CLI token 由脚本在内存中从当前登录态文件 `%LOCALAPPDATA%\CodeBuddyExtension\Data\Public\auth\workbuddy-desktop-ai.info` 解密得到。
- **不要打印、复制、提交任何 token、登录态快照或 `data/snapshots/`**；不要把 `WorkbuddyUse` 的数据目录放进仓库或分享给他人。`tools/scripts/workbuddy.mjs` 只使用 Node 内置模块，不引入依赖。
- WorkbuddyUse 只负责账号调度、额度判断、任务进度和交接，不代理模型推理；模型推理由 `run` 调用的 WorkBuddy 自带 CodeBuddy CLI 完成。

---

## 9. 阶段 4：验证（桌面 + 手机）

先跑自动化：

```bash
npm run typecheck
SITE_REPO=<仓库名> npm run build
SITE_REPO=<仓库名> npm run smoke -- <id> --build
npm run check:game -- <id> --gate G5 --local
SITE_REPO=<仓库名> npm run check:dist
```

- `typecheck`：单独跑；`smoke --build` 内部只调 Vite，不做类型检查。
- `build`：类型检查 + 构建 `dist/`；必须在 smoke 和 G5 之前。
- `smoke`：必须加 `--build`，否则会复用旧 `dist/`；报告只证明那次构建，不证明当前代码。
- `check:game`：meta、DESIGN/REVIEW、手机字段、音频、模型、资源路径、本地分析、smoke 报告。G5 需要先有 `dist/`；报告缺失目前只是警告，发布前要自己确认存在且是本次构建。
- `check:dist`：子路径路由、资源引用、源码/密钥/分析产物泄漏。
- 首页卡片和 `order` 由 `npm run check:repo` 检查。
- 自动化全绿后，提交并合并/推送到 `main`；Actions 会自动构建并部署 Pages。发布后按第 10.6 节复验线上链接。

下面这些命令覆盖不了，必须人工确认：

| # | 检查 | 通过标准 |
| --- | --- | --- |
| 1 | 桌面完整玩一局 | 操作、胜负、计分、结算符合 `DESIGN.md` |
| 2 | 手机竖屏 390×844 | 只用触摸能完成一局；HUD 不挡视线 |
| 3 | 手机横屏 844×390 | 不破版；按钮可点 |
| 4 | 暂停 / 重开 | 屏幕按钮、P/Esc、切标签页都正常 |
| 5 | 最高分 | 超过历史最高分后刷新仍保留 |
| 6 | 音频 | 首次触摸后播放；循环音无残留；Safari 有兜底 |
| 7 | 性能 | 中端手机 30fps 以上；玩 2 分钟内存无明显增长 |
| 8 | 视觉 / HUD | 不挡核心视野；触控目标 ≥ 44×44 CSS px |
| 9 | 原创性 | 对照原版，没有复制代码/美术/音频/文案/Logo；小游戏没有抓包/解包/逆向产物 |
| 10 | 真机 | 条件允许时用真实手机；模拟器不能代替触控和音频 |

子路径验证：

```bash
SITE_REPO=<仓库名> npm run build
SITE_REPO=<仓库名> npm run preview
```

`npm run preview` 默认端口 4173，以终端输出为准。PowerShell：

```powershell
$env:SITE_REPO="GameSet"; npm run build
$env:SITE_REPO="GameSet"; npm run preview
```

**手机不能玩，就不能进入发布。**

---

## 10. 阶段 5：发布游戏（不是公开源码）

### 10.1 发布对象

发布对象是 `dist/` 里的静态文件（HTML/CSS/JS/GLB/音频），不是 `games/` 源码、`tools/`、`analysis/`、`docs/`。

`.github/workflows/deploy.yml` 在源码仓库构建，把 `dist/` 作为 Pages artifact 上传。它不会把源码当页面发布；但如果源码仓库是公开的，源码本身仍然可见。

### 10.2 选择发布方式

| 方式 | 源码仓库 | 公开内容 | 适合 |
| --- | --- | --- | --- |
| A. 同仓库 Pages | 公开 | 源码 + Pages 上的 `dist/` | 不介意开源，最省事 |
| B. 私有仓库 Pages | 私有 | 只有 Pages 上的 `dist/`（取决于 GitHub 计划） | 源码私有，链接公开 |
| C. 私有源码 + 公开部署仓库 | 私有 | 公开仓库里的 `dist/` 和 Pages | 源码完全私有，发布可控 |

当前仓库 `sunzhao521131-collab/GameSet` 是公开仓库，Pages 已有线上构建，实际按方式 A 运行；源码会随仓库公开。要改成 B/C，先把源码仓库转为私有、再准备公开部署仓库，并同步 README / AGENTS / DESIGN 的可见性。

- 只想分享游戏：优先 B 或 C。
- 选 C：私有仓库 Actions 构建 `dist/`，用 deploy key / 最小权限 PAT 推到公开部署仓库（如 `GameSet-play`），在部署仓库开启 Pages；token 不进仓库。
- 当前 `deploy.yml` 属于 A/B；C 需要单独的发布流程。
- 不要把 `dist/` 提交回源码仓库。
- 发布前检查 `dist/` 没有 `.map`、`.env`、密钥、`analysis/`、`tools/`。

### 10.3 源码提交与推送

这一节只把源码交给 CI，不等于发布。发布前先跑：

```bash
npm run release -- --site-repo <仓库名> <id>
```

它会按子路径构建并审计 `dist/`（路由、资源引用、源码/密钥泄漏）。

`release` 只验证构建产物，不替代单款游戏的 G5；合并前对每个改动的游戏跑 `check:game --gate G5 --local` 和 `smoke --build`。CI 的 `npm run check` 是非 strict 的仓库检查，不能代替这一步。

```bash
git status --short
git add games/<id>
git commit -m "feat(<id>): ..."
git push origin <分支>
```

并行会话只 add 自己的目录；README/ROADMAP 由发布负责人统一更新。

### 10.4 Pages 发布与公开产物审计

1. push 到 `main` 触发 Actions：仓库/文档检查 → 类型检查 → 构建 → 产物审计 → 上传 `dist/` → 部署。
2. PR 只构建，不部署；合并后等 deploy 完成。
3. 首次使用在 Settings → Pages 把 Source 设为 **GitHub Actions**。
4. 选 C 时，在公开部署仓库开启 Pages；线上地址里的 `<仓库名>` 换成部署仓库名。
5. 审计公开仓库/部署产物：只能有 `dist/` 内容，没有源码、工具、分析、sourcemap、密钥。

线上地址：

```
https://<用户名>.github.io/<仓库名>/games/<id>/
```

### 10.5 线上复验与分享

用无痕窗口打开线上地址，并把它发给另一个人/另一台手机：

- 首页游戏卡片正常，缩略图正常。
- 具体游戏能加载，模型/音效无 404。
- 桌面和手机都能完整玩一局。
- 开始、暂停、结束、重开正常。
- 最高分能保存。
- 控制台无报错。
- 对方不需要仓库权限、不需要安装 Node。

分享的是**具体游戏链接** `.../games/<id>/`，不是 GitHub 仓库主页。

### 10.6 每版自动发布（约定）

**每完成一版可玩游戏就自动发布，不用再等用户确认。** 一版指通过 G4/G5、桌面和手机都能玩的增量版本，不是每次保存或每个小 commit。

1. 前置：`typecheck`、`build`、`smoke --build`、`check:game --gate G5 --local`、`check:dist` 全过；手机不能玩不发。
2. 提交：只提交 `games/<id>/` 和必要文档；不要带 `analysis/`、`dist/`、密钥或别的会话的改动。
3. 推送：推功能分支，由发布负责人合并 `main`；单人开发可以直接推 `main`。合并/推送后 Actions 自动构建 `dist/` 并部署 Pages，不需要手动上传。
4. 复验：用无痕窗口打开 `.../games/<id>/`，确认模型/音频无 404、开始/暂停/结束/重开正常；更新 `ROADMAP.md` 的线上链接和提交号，并在 `DESIGN.md` 的验证记录里记一条。
5. 并行：发布串行，一次只合并/推送一个版本；WIP 游戏留在分支，避免半成品让全仓 `build` 失败。
6. 回滚：线上坏了先 `git revert`，推 `main` 让 Actions 重新部署；不要直接改 `dist/`，不要 force-push `main`。
7. 源码可见性：当前仓库是公开仓库（方式 A），自动发布也会公开源码；要源码私有，先按 B/C 迁移，再让自动发布指向部署仓库。

### 10.7 回滚与更新

- 线上有问题：`git revert` 反向提交，推 `main`，让 Actions 重新部署。
- 不要直接改 `dist/`，不要 force-push `main`。
- 发布后更新 `README.md` 的「现有游戏」和 `docs/ROADMAP.md`，写清线上链接和手机状态。

---

## 11. 存量游戏补流程

`waterslide`、`neon-rush` 等是在流程完善前做的，至少补：

- [ ] 一页 `DESIGN.md`：原版来源（链接或小游戏名称/入口）/日期、核心循环、操作（含手机）、计分、资产、验收。
- [ ] 一个 `REVIEW.md`：链接、截图索引、关键结论、待复核。
- [ ] `ROADMAP.md` 更新状态、负责人、线上链接。
- [ ] README 更新「现有游戏」。
- [ ] 确认手机能玩；不能就补，不能补就标为「未完成」。
- [ ] 决定继续 / 暂停 / 归档；暂停的代码放 WIP 分支，不要留在主工作区当半成品。

---

## 12. 常见坑

### 原版分析

- 只看报道 / 攻略就写 ANALYSIS 和 DESIGN：攻略常和当前版本对不上，数值更是经常缺失或过时。先实机试玩 + 截图，再写文档；二手资料只能当假设来源并标【待验证】。
- 微信小游戏当网页抓：没有 URL，craft-anything 打不开；走 [微信小游戏分析](tools/wechat-minigame.md)。
- 为了“确认数值”去抓包 / 解包 `.wxapkg`：越过净室红线，产物也不能作为独立创作的依据。
- `REVIEW.md` 只写“微信小游戏”不写名称和搜索词：用户复核不了，G1 不算过。
- 只截 PC 窗口，没在手机上玩：触控方式、HUD 安全区、真实帧率全部缺失，G2 写不出可靠的手机操作。
- 截图全黑或截到聊天列表：窗口没还原、用了 `-PrintWindow`，或者匹配到了微信主窗口；先跑 `win-shot.ps1 -List`，用 `-Title "微信小游戏"` 或 `-Process WeChatAppEx` 选对窗口。
- 把原版名称、Logo、角色形象用在标题或缩略图上：容易被判混淆，也违反净室。
- 小游戏会更新或下架：写清访问日期和版本号，否则截图和结论对不上。

### 游戏骨架

- `game.json` 缺 `title` / `description`，首页卡片会被静默丢弃。
- `thumbnail` 写了文件名但文件不存在，首页退回渐变占位；宁可不写，不要写错。
- JS 里用 `/assets/...` 绝对路径，部署到子路径会 404；用 `new URL('./...', import.meta.url).href`。
- `ctx.setScore()` 只在 playing/ending 有效；`ctx.end()` 一局只调用一次。
- `onStart()` 重开也会调用，必须重置所有状态；`dispose()` 重开不调用。
- `order` 冲突导致排序不稳定；用 10、20、30 或约定区间。
- 改 `id` 会改 URL 和最高分 key；发布后不要改。

### 手机

- 只做键盘操作，手机不能玩；这是发布阻塞项。
- 触控目标太小、HUD 挡住画面、横屏破版。
- 触屏上显示「按 P / Esc」；键盘提示要按设备隐藏。
- 音频没在用户手势后启动，手机没声音。
- 循环音只有 Ogg，Safari 没声音。

### Forma / Earshot

- Forma 预览颜色偏深，以 three.js 为准；部件必须水密。
- `text3d()` 字符集有限；问号等用 `tube()`。
- Earshot 一条一条生成会音量不平衡；用一次 `--spec`。
- `earshot makes no X` 是替身；换措辞或指定 `sound`。
- 循环音用 mp3 会停顿；循环用 ogg/webm/wav/flac。

### 并行与发布

- 同一个项目根目录开两个 `npm run dev` 会被 Vite 8 command lock 拒绝；用 worktree 或共用一个 dev server。
- 两个会话同时 `npm run build` 会抢 `dist/`；串行或 worktree。
- `git add -A` 会提交别的会话的文件；只 add 自己的目录。
- `git push` 成功不等于发布；看 Pages deploy 和线上链接。
- 源码仓库公开 = 源码公开；只想分享游戏用 B/C。
- 公开部署仓库里只放 `dist/`；不要放源码/工具/分析。

---

## 13. Definition of Done

先让自动化全绿：

- [ ] `npm run typecheck` 通过。
- [ ] `SITE_REPO=<仓库名> npm run build` 通过；`build` 已包含 typecheck。
- [ ] `SITE_REPO=<仓库名> npm run smoke -- <id> --build` 三个视口都通过。
- [ ] `npm run check:game -- <id> --gate G5 --local` 通过，smoke 报告是本次构建的。
- [ ] `SITE_REPO=<仓库名> npm run check:dist` 通过。
- [ ] `npm run check` 通过。
- [ ] 已合并/推送到 `main`，Actions 自动部署成功；线上具体游戏链接已复验。

再人工确认命令覆盖不了的部分：

- [ ] 桌面完整玩一局；暂停、重开、最高分正常。
- [ ] **手机 390×844 和 844×390 都能完整玩一局。**
- [ ] 手机触控目标、HUD、横竖屏、安全区都检查过。
- [ ] 真机或至少设备模拟下音频正常；Safari 循环音有兜底。
- [ ] 没有复制原版代码/美术/音频/文案/Logo；没有抓包、解包或逆向原版小游戏；`analysis/` 没有提交。
- [ ] 暂存区只有预期文件；没有密钥、`dist/`、`analysis/`、工具链。
- [ ] 源码公开范围符合预期；公开部署仓库/产物只有 `dist/`。
- [ ] CI 绿色，线上链接别人打开就能玩。
- [ ] README 和 `ROADMAP.md` 已更新。

---

## 14. 给 AI 代理的启动提示

仓库根目录的 [`AGENTS.md`](../AGENTS.md) 会被 AI 客户端自动读取。**优先维护那一份**，不要把长提示词复制到每个会话。

如果客户端不支持自动读取，把 `AGENTS.md` 的内容贴进去，再补一句：

```text
你在 GameSet 开发游戏 <id>，参考原版 <URL 或微信小游戏名称>。先读 AGENTS.md、docs/game-development-workflow.md、docs/ROADMAP.md；跑 npm run handoff -- <id> 并读/写 games/<id>/analysis/SESSION.md（本次目标、工作计划、恢复入口），之后每完成一步就更新进度；跑 npm run check:game -- <id> 看当前门禁；调用模型开发走工作流 8.8：node tools/scripts/workbuddy.mjs check，并用 progress/run --key <id> 同步进度和调用免费模型 deepseek-v4.1-flash（禁止付费模型；409 所有账号用尽时停止并告知用户）；按 G1 → G2 → G3 → G4 → G5 推进，手机不能玩不算完成。原版是微信小游戏时走 docs/tools/wechat-minigame.md，只截图和试玩，不抓包、不解包。
```

---

## 15. 参考

项目内：

- `AGENTS.md`：AI 代理的硬规则和常用命令（客户端会自动读取）。
- `README.md`：本地开发、目录结构、`game.json`、外壳 API、发布说明。
- `shared/mountGame.ts`：GameContext / GameModule 的完整契约。
- `games/dodge/`：最小游戏模板。
- `games/waterslide/`：Forma + Earshot + 异步加载示例。
- `games/neon-rush/`：Forma + Earshot + 异步加载示例。
- `games/snake-guard/analysis/README.md`：craft-anything 用法（本机资料，不提交）。
- `docs/tools/checks.md`：检查命令、自动/人工边界、已知限制。
- `docs/tools/craft-anything.md`：网页原版的抓取流程；`docs/tools/wechat-minigame.md`：没有链接的小游戏怎么分析。
- `tools/scripts/*`：检查、脚手架、smoke、交接和窗口截图（`win-shot.ps1`）脚本。
- `.github/workflows/deploy.yml`：Pages 发布流程。

工具上游：

- craft-anything：<https://github.com/storytold/craft-anything>
- Forma：<https://github.com/wrong-nebula/forma>（npm `forma-3d`）
- Earshot：<https://github.com/Leonxlnx/earshot>
- three.js：<https://threejs.org/>
