# craft-anything：原版游戏分析

craft-anything 用于在**净室模式**下看原版「访客能看到什么」：页面结构、可见文本、布局、截图、页面状态。它不读取原版游戏内部代码和资源，也不能替代手动试玩。

> **只适用于有网页链接的原版。** 微信小游戏没有 URL，craft-anything 打不开，改用 [微信小游戏分析](wechat-minigame.md)：微信窗口截图 + 手机真机试玩。它的 `native_window_capture` 只能自己启动一个程序、截一张再关掉，接管不了已经在运行的微信小游戏窗口；窗口截图用 `tools/scripts/win-shot.ps1`（Windows）。

- 上游：<https://github.com/storytold/craft-anything>
- 本地 CLI：`tools/craft-anything-cli/craft-anything-cli.exe`
- 驱动脚本：`tools/scripts/ca-mcp-run.mjs`
- 分析产物：`games/<id>/analysis/`（被 `.gitignore` 忽略，不提交）

> 快速开始：`npm run analyze -- <id> <原版URL>` 会自动建目录、生成下面的 01/02/03 调用、填好 `ANALYSIS.md` / `REVIEW.md` 骨架；加 `--run` 可以直接抓页面并导出截图。本页余下部分是手工细调时的完整说明。
>
> 净室规则：只用截图、可见文本、布局、颜色、字体、交互流程；不登录、不提交表单、不点广告、不绕过付费墙，不下载原版游戏包。**不要复制原版代码、美术、音频、文案、Logo。**

## 1. 首次安装

```bash
# 上游源码（只在本地，tools/ 被忽略）
git clone https://github.com/storytold/craft-anything tools/craft-anything

# 构建 CLI / MCP 版本（首次约 20 分钟，需要 Rust 和 VS CMake/Ninja）
bash tools/scripts/build-craft-anything-cli.sh
tools/craft-anything-cli/craft-anything-cli.exe doctor
```

`doctor` 至少应显示 `binary` 和 `engine:chromium` 正常。`Ghidra`、`adb` 等是可选的，净室页面分析不需要。

## 2. 分析目录

```bash
A=games/<id>/analysis
mkdir -p $A/craft/calls $A/craft/runs
mkdir -p $A/capture
mkdir -p $A/reference $A/playtest
```

最终结构：

```
games/<id>/
├── REVIEW.md                 # 可提交的文字复核包（模板见 docs/templates/REVIEW.md）
└── analysis/
    ├── ANALYSIS.md
    ├── craft/calls/*.json    # 可重放的 MCP 调用
    ├── craft/runs/           # 每次会话结果与日志
    ├── capture/              # craft-anything 截图 / 布局
    ├── reference/            # 原版参考截图（不提交）
    └── playtest/             # 手动试玩截图（不提交）
```

## 3. 先查工具参数

工具 schema 会随版本变化。每次开始新游戏，先跑 schema 会话：

`01-schema.json`：

```json
[
  { "toolsets": true },
  { "enable": "all" },
  { "list_tools": true },
  { "call": "core_session_show", "arguments": {} }
]
```

```bash
node tools/scripts/ca-mcp-run.mjs tools/craft-anything-cli/craft-anything-cli.exe \
  $A/craft/calls/01-schema.json --out $A/craft/runs/01-schema \
  -- --project $A/<id>.cany
```

查看具体工具参数：

```bash
node tools/scripts/ca-print-schemas.mjs $A/craft/runs/01-schema \
  web_site_open web_page_screenshot_take web_site_capture \
  web_page_states_capture core_finding_record core_unknown_add
```

## 4. 抓取页面

`02-capture.json` 的步骤顺序：

1. `core_brief_write`：问题、目的、目标 URL、净室约束、完成标准。
2. `core_plan_update`：抓取步骤。
3. `web_site_open`：打开页面，`settle_ms` 给足。
4. `pause_ms`：等游戏加载；跨域 iframe / Unity WebGL 可能很慢。
5. `web_page_screenshot_take`：截当前画面，可以截两张对比加载前后。
6. `web_site_capture`：1440 / 390 两种宽度抓整页截图、文本、布局、设计令牌。
7. `web_page_states_capture`：菜单、弹窗、标签页；没有就返回 0。
8. `core_evidence_show` / `core_session_show`：查看证据和会话。
9. `web_site_close`：关闭浏览器。

最小示例（绝对路径换成你的仓库；JSON 里不能用 shell 变量）：

```json
[
  {
    "call": "core_brief_write",
    "arguments": {
      "question": "How does the web game '<原版名>' present and structure itself, so that an original game in the same genre can be designed from what a visitor sees?",
      "purpose": "Learning how the game is put together before designing and building an original game of the same genre.",
      "targets": ["<原版页面 URL>"],
      "constraints": [
        "Clean room: only what a visitor sees (screenshots, visible text, measured layout); nothing inside the original is read",
        "No sign-in, no form submission, no ad clicks"
      ],
      "done_when": "Page captured at desktop and phone widths, visible text and layout recorded, page states captured, open gameplay questions listed."
    }
  },
  {
    "call": "core_plan_update",
    "arguments": {
      "steps": [
        { "title": "Open the game page in the private browser", "status": "doing" },
        { "title": "Screenshot the game canvas once the build has loaded", "status": "todo" },
        { "title": "Capture the page at 1440 and 390 CSS px", "status": "todo" },
        { "title": "Record findings, open questions and handoff", "status": "todo" }
      ]
    }
  },
  {
    "call": "web_site_open",
    "arguments": { "url": "<原版页面 URL>", "width": 1440, "height": 900, "settle_ms": 6000, "headless": true, "timeout_secs": 150 },
    "timeout_secs": 240
  },
  { "pause_ms": 70000 },
  { "call": "web_page_screenshot_take", "arguments": {}, "timeout_secs": 120 },
  { "pause_ms": 80000 },
  { "call": "web_page_screenshot_take", "arguments": {}, "timeout_secs": 120 },
  {
    "call": "web_site_capture",
    "arguments": {
      "output_directory": "<仓库绝对路径>/games/<id>/analysis/capture/site",
      "widths": [1440, 390],
      "max_height": 12000,
      "include_html": true,
      "noise_pass": true,
      "timeout_secs": 240
    },
    "timeout_secs": 400
  },
  {
    "call": "web_page_states_capture",
    "arguments": {
      "output_directory": "<仓库绝对路径>/games/<id>/analysis/capture/states",
      "max_states": 6,
      "width": 1440,
      "timeout_secs": 150
    },
    "timeout_secs": 300
  },
  { "call": "core_evidence_show", "arguments": { "detail": "summary" } },
  { "call": "core_session_show", "arguments": {} },
  { "call": "web_site_close", "arguments": {} }
]
```

```bash
node tools/scripts/ca-mcp-run.mjs tools/craft-anything-cli/craft-anything-cli.exe \
  $A/craft/calls/02-capture.json --out $A/craft/runs/02-capture \
  -- --project $A/<id>.cany --allow-run
```

注意：

- `--allow-run` 允许工具运行浏览器等外部程序，只在抓取会话里用。
- `web_site_capture` 要求输出目录**不存在**；重抓前先删旧目录。
- `include_html` 记录的是渲染后的页面外壳结构，不是游戏包内部代码；不要把抓到的 HTML 当模板复制。
- 截图是内联 base64，用脚本导出并校验：

```bash
node tools/scripts/ca-extract-screenshots.mjs \
  $A/craft/runs/02-capture $A/capture/screenshots
```

- 游戏在跨域 canvas 里（Unity WebGL、Poki 等）时，页面级工具只能看到外壳和加载页；玩法必须手动试玩。

## 5. 记录发现、假设、未解问题

`03-record.json`：

```json
[
  { "call": "core_investigation_show", "arguments": {} },
  {
    "call": "core_finding_record",
    "arguments": {
      "confidence": "observed",
      "evidence_ids": ["ev_<真实证据 ID>"],
      "statement": "<观察到的事实>"
    }
  },
  {
    "call": "core_hypothesis_record",
    "arguments": {
      "claim": "<推断>",
      "prediction": "<可验证的预测>"
    }
  },
  {
    "call": "core_unknown_add",
    "arguments": {
      "question": "<未确认的问题>",
      "severity": "high",
      "domain": "gameplay",
      "probes": ["<怎么验证>"]
    }
  },
  {
    "call": "core_handoff_write",
    "arguments": { "text": "Page capture is complete. Gameplay was observed by hand; see analysis/ANALYSIS.md." }
  },
  {
    "call": "core_evidence_export",
    "arguments": { "path": "<仓库绝对路径>/games/<id>/analysis/craft/evidence-bundle.json" }
  },
  {
    "call": "core_report_write",
    "arguments": {
      "format": "markdown",
      "include_evidence": true,
      "path": "<仓库绝对路径>/games/<id>/analysis/craft-report.md"
    }
  }
]
```

```bash
node tools/scripts/ca-mcp-run.mjs tools/craft-anything-cli/craft-anything-cli.exe \
  $A/craft/calls/03-record.json --out $A/craft/runs/03-record \
  -- --project $A/<id>.cany
```

- `evidence_ids` 必须是证据账本里的真实 ID。
- 路径写绝对路径；JSON 里不能用 shell 变量。
- 先记录 observation，再记录 hypothesis；不要把推断写成 observed。

## 6. 手动试玩

页面抓取只覆盖外壳，玩法必须自己玩：

- 第一次进入：加载、开始画面、操作提示。
- 完整玩一局：核心循环、操作手感、失败/胜利、结算。
- 失败一局：失败条件、复活/重试、结算。
- 成长 / 升级 / 商店（如有）。
- **手机视口**：按钮位置、触控方式、HUD 是否挡视线。
- 记录数字：速度、血量、伤害、冷却、价格、波次间隔、关卡长度；读不到就标【待验证】。

截图放 `analysis/playtest/`，按 `01`、`02`……编号；原图不要覆盖，裁切/标注另存。文件名用英文/数字/连字符。

可以配合：

```bash
# 独立无头 Chrome 打开页面、操作、截图，并收集控制台报错
node tools/scripts/browser-shot.mjs --url <URL> --out <目录> --step "shot:start"

# 放大截图读数字
powershell -File tools/scripts/zoom.ps1 ...

# 沿一行/一列找色块起止，量赛道宽度/间距
powershell -File tools/scripts/scan.ps1 ...
```

## 7. 写分析和复核包

- 按 [`docs/templates/ANALYSIS.md`](../templates/ANALYSIS.md) 写 `analysis/ANALYSIS.md`。
- 按 [`docs/templates/REVIEW.md`](../templates/REVIEW.md) 写 `games/<id>/REVIEW.md`（提交）。
- 原始截图放 `analysis/reference/`、`analysis/capture/`、`analysis/playtest/`（不提交）。
- **不要删除 `analysis/`**，直到用户复核完成。

## 8. 常见问题

- 输出目录已存在：先删旧目录再跑 `web_site_capture`。
- 打开后立刻截图只有加载页：加大 `settle_ms` 和 `pause_ms`。
- 页面状态抓取返回 0：这个页面没有可展开的菜单，不是失败。
- 找不到证据 ID：先 `core_evidence_show`，再记录。
- 跨域 canvas 看不到玩法：手动试玩，不要在页面工具上耗时间。
