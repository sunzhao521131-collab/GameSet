# 牵绳取糖2 · 复刻测试（candy-rope-2-replica）策划实施方案

> 这个文件提交进仓库，是开发合同。
> 原版链接、截图索引等复核材料放在同目录的 `REVIEW.md`；原始截图只留在 `analysis/`。

## 1. 背景与目标

- 参考的原版：《割绳子2》（Cut the Rope 2）miniplay / Famobi 官方 HTML5 版第 1 章 1-1..1-15（前 10 关 1-1..1-10 + 第 1 章剩余关批次 1 的 1-11..1-15），并以 Google Play 版当前画面作辅助对照。
- 原版来源（链接 / 包名 / 本机窗口）与访问日期：
  - 网页入口 `https://www.miniplay.com/game/cut-the-rope-2` → 嵌入 `https://www.miniplay.com/embed/cut-the-rope-2` → Famobi `https://play.famobi.com/cut-the-rope-2/A-MINIJUEGOS` → 游戏本体 `https://games.cdn.famobi.com/html5games/c/cut-the-rope-2/v020/`；
  - Google Play 商店页 `https://play.google.com/store/apps/details?id=com.zeptolab.ctr2.f2p.google`（包名 `com.zeptolab.ctr2.f2p.google`）；本机 Google Play 游戏 PC 端窗口 `Cut the Rope 2 (割绳子 2) - PresentCupboard158`（进程 `crosvm`，831×1400）；
  - 参考录屏 `https://www.bilibili.com/video/BV14zeUzSEkc/`（旧 UI 手机版，仅辅助）；
  - 访问日期：2026-12-27 ～ 2026-12-28（原版实机采集）；2026-12-29（1-1..1-10 1:1 对比与最终通关复验）；2026-12-30（1-11..1-15 实机规格提取与复刻校准）。
- 复核包：`REVIEW.md`；本地分析：`analysis/ANALYSIS.md`、`analysis/LEVELS-NOTES.md`、`analysis/reference/features.json`、`analysis/reference/final/L01.png`..`L15.png`；1-1..1-10 对比：`analysis/verify/compare/COMPARISON.md` 与 40 张对比图；1-11..1-15 规格与实机：`analysis/reference/ch1b/levels-1-11..24-spec.json`、`levels-1-11..15-spec.json`、`VERIFIED-SOLUTIONS.md`、`analysis/reference/final/L11.png`..`L15.png`，复刻验证 `analysis/verify/ch1b-1/`。
- 我们要保留的体验：划过绳身割绳、摆荡抛投、气球升力与戳破、木板/斜叶滚动、C 形碗叶与吊床承接、轨道载具点按投放、每关 3 星与失败自动重开。按用户要求 1:1 复刻关卡布局、坐标、机关组合与数值，方便逐关核对测试。
- 差异化：引擎、程序化机关绘制、文案、音效、UI 沿用本仓库《牵绳取糖》自有原创（从 `games/candy-rope-replica` 复制改造），第 3 轮新增 5 张 WorkbuddyUse 原创文字 prompt 生成的角色/道具精灵（见 §7/§9），第 4 轮新增 1 张 WorkbuddyUse 原创文字 prompt 生成的明亮草坡关卡背景 `assets/bg-slope.jpg`（程序化背景保留为 fallback），第 5 轮新增 4 张以自有 `mascot-idle.png` 为参考图生成的团仔表情精灵、绳子统一单色棕色与原创提示视觉划线引导；不做原版商店/广告/内购/教程弹窗（我方提示按钮的原创视觉引导为自有实现，见 §4/§7）；标题「牵绳取糖2 · 复刻测试」，独立测试路由标注「复刻测试」。
- 目标单局时长：约 5~25 秒/关（15 关合计约 5~8 分钟）。
- 目标平台：**桌面 + 手机触屏**（手机是发布门槛，不是可选项）。
- 源码可见性：公开（当前仓库为公开仓库，方式 A）。
- 发布方式：A 同仓库 GitHub Pages，`/games/candy-rope-2-replica/` 子路径。

## 2. 范围与非目标

- 本次做什么：
  - 逻辑舞台 1280×900 等比缩放居中，1:1 还原 1-1..1-15 的糖果/星/小兽/钉点/绳/气球/木板/木桩/圆盘木靶/叶平台/碗叶/吊床/轨道载具坐标与机关；
  - 桌面键鼠与手机触屏均可完成全部 15 关，每关 3 星，可收集、计分、重开、暂停、选关与进度保存；
  - 同风格原创美术与音效，外壳统一管理开始/暂停/结束/重开面板、HUD 与最高分。
- 明确不做什么（非目标）：商店、广告、激励视频、内购、付费道具、原版底部道具栏、原版教程弹窗与教程手指引导、联网、云存档、账号、排行榜、原版名称/Logo/角色/UI/文案/音频/代码。第 5 轮新增的提示视觉划线引导是玩家主动点按提示按钮后显示的自有原创引导（暖金发光绳描边 + 流动虚线 + 原创白色卡通手指指针），非原版教程层。

## 3. 核心循环与规则

- 一局怎么开始、进行、结束：选择关卡或 `?level=1-1` 进入 → 短暂进关提示（约 2~3s 不接收输入，我方取 1.2s 并允许提前操作）→ 玩家用拖动切绳 / 点按气球 / 点按轨道载具 / 1-7 点 HUD 按钮或点糖果挂备用气球改变糖果轨迹 → 糖果收集 0~3 颗星并进入团仔嘴即过关结算；糖果掉出舞台或落到不可达位置即失败并自动重开当前关。
- 胜负条件：胜利＝糖果与团仔嘴碰撞；失败＝糖果越过舞台边界或静止在不可达区域。
- 状态机：`menu` → `playing` → `won`（结算+下一关/重玩）或 `lost`（自动重开当前关）；`paused` 冻结物理与音效；`onStart()` 重置全部关卡状态、星数、分数与计时器，`ctx.end()` 每局只调用一次，`ctx.setScore()` 仅在 playing/ending 有效。
- 计分公式：每颗星 100 分 + 过关 200 分（单关满分 500）；累计总分作为最高分由外壳保存；每关独立记录已收星数与星级进度。
- 难度曲线：与 1-1..1-15 原版一致，按 §5 关卡清单逐级引入新机关（1-12 起新增静态圆盘木靶、1-13 双绳悬吊斜板摆开通道、1-14 双气球沿长斜轨、1-15 气球+横板中心弹性绳）。
- 关键数值表（最终实现值）：

| 参数 | 数值 | 来源 / 说明 |
| --- | --- | --- |
| 逻辑舞台 | 1280×900（横屏） | 与原版实机截图 1:1 对应，等比缩放居中 |
| 固定物理步长 | 1/120s，每帧最多 4 子步 | 沿用自有引擎，保证摆动/抛投稳定 |
| 重力 / 默认空气阻尼 / 速度上限 | 1900 px/s² / 0.08 / 1600 px/s | 自有引擎基线；1-7 `airDamping=1.2`；1-4 第 3 轮的 `gravityScale=0.6`/`airDamping=0.35` 已在第 5 轮移除，恢复基线 |
| 糖果半径 / 嘴命中半径 | 27 px / 默认 54 px（按关 48–72 px） | `LEVELS-NOTES.md` 实机量级 + 逐关嘴位对齐修正；1-4 `mouthRadius=58` 保持不变 |
| 星半径 / 收集半径 | 视觉约 15 px（新素材 64×64）；基础拾取 46 px，按关 46–105 px | 1-6 `starRadius=68`（第 24 轮按原版录屏由 105 下调）、1-9 `76`、1-5 `80`、1-4 `86`（第 5 轮由 72 上调，覆盖摆弧上 535,428 约 79px）、1-3 `68`；第 10 轮热修后 1-11 `105`、1-12 `95`、1-13 `105`、1-14 `105`、1-15 `95`（空载 5s 全部 0/3、score 0，不自动吃星） |
| 1-4 木板撞倒 / 下绳刚性 / 刚性绳阻尼 | 木板几何 `x1/x2=536, y1=481, y2=739, thickness=32`（按原版截图实测）；`knockdown: { minSpeed: 180, maxAngle: 1.69(≈96.8°), pivotEnd: 2, kick: 1.1 }`；下绳 `rigid: true`；撞倒停稳后刚性绳摩擦阻尼 3.5 | 第 5 轮取代第 3 轮 fix14 抛投捷径；糖果绕 (613,403) 沿刚性圆弧摆下撞倒木板，木板绕底端 (536,739) 顺时针倾倒至自由端约 (792,770) 搭右叶成桥，切下绳后糖果沿木板滚进团仔嘴；第 3 轮 `releaseAim`/`rightLeafAssist`/`gravityScale`/`airDamping` 已全部移除 |
| 提示视觉引导（第 5 轮） | 显示 6s；`hintStepIndex` 按 `LEVEL_SOLUTIONS` 与实时状态逐帧推进；`wait`/`waitFor` 呼吸高亮，就绪后转主动引导 | 仅视觉覆盖不介入切绳/碰撞判定；暂停/菜单/结束/6s 到期隐藏；目标缺失或索引越界安全退回文字提示 |
| 演示按钮（第 8 轮） | 待机「演示」→ 演示中「停止演示」；`aria-pressed` 同步；`demoStepIndex` 按 `LEVEL_SOLUTIONS` 逐帧执行；动作后留白 0.05s，动作后引导残影 0.38s | 复用真实 `PointerEvent` 经 `onPointerDown/onPointerMove` 与 HUD 按钮点击执行；无独立定时器；暂停/菜单/重开/切关/结算/失焦/visibilitychange 明确停止 |
| 钉点半径 | 10 px（蓝色标记约 19×19px） | `features.json` blue 连通域 |
| 气球半径 / 升力 | 40 px / `balloonLift=7600`（1-7 为 8500，向上） | 实机连通域约 78×79px；气球质量 0.3、上限 1900 px/s |
| 切绳判定 | 按住拖动轨迹与绳段相交，容差 14 px，最小划动 8 px（CSS ≥6 px） | 需划过绳身，不能只点端点；拖尾 0.18s |
| 绳吊木板角加速度 | `PLANK_ACCEL=240`（原 340） | 1-3 切板时机窗口由 ~0.07s 拓宽至 ~0.4s |
| 摩擦系数（木板 / 叶 / 1-8 叶） | 1.5 / 0.4 / 0.12 | 自有引擎基线，按 1-2/1-3/1-7/1-8 滚动调校 |
| 碰撞弹性（木板 / 叶 / 锚定气球） | 0.06 / 0.05 / 0.82（1-8 右侧气球 1.8，1-8 `anchorRest=2.0`） | 保证 1-8 气球柱间三段弹跳收 3 星 |
| 轨道载具（1-10） | 虚线 y=520，x=445..795，startX=668，速度 130 px/s，往返约 5.4s | 实机轨道位置；点按后投放团仔（Roto x≥747） |
| 静态圆盘木靶 `DiscDef`（1-12 首现，1-13/1-14 复用） | `{x,y,r,restitution?,friction?}`，r=40–44，默认弹性 0.35 / 切向摩擦 0.35（逐盘可覆盖 0~0.8） | 不可点、不可切、不吃绳；仅参与糖果圆碰撞、位置修正、法向反弹与切向摩擦；原创木质同心圆绘制（`render.ts drawDiscs`） |
| 绳吊木板角加速度倍率 `plankAccelScale`（1-13） | 4（默认 1） | 切右侧悬吊绳后让斜木板更快摆开让出三星通道，几何按 1:1 不变 |
| 1-14 双气球 / 1-15 气球校准 | 1-14 `balloonLift=6000`、`balloonMass=0.3`、`leafFriction=0.35`、`airDamping=0.08`；1-15 `balloonLift=12000`、`balloonMass=0.5`、`ropeStiffness=0.5`、`ropeStretch=1.5`、`airDamping=0.08` | 1:1 布局不变，按 3 星轨迹校准升力与弹性绳；1-14 第二圆盘维持 `(767,530,r40,restitution=0.15,friction=0.8)`（曾试 `(759,530,0.35)` 导致反弹右偏漏星，已回退），解法 `cut rope0 → waitFor s.candy.y<=305 → pop0 → wait 0.4 → pop1 → wait 3`；1-15 气球改 `(820,622,r40,rope140)` 并加刚性限位绳 `(851,843,slack=1,rigid=true)` + `releaseRopesOnPlankCut([{plank:0,side:'right',ropes:[1]}])` 使空载静止 |
| 气球碰撞通道 / 锚定气球动态化（第 13 轮，ZCode 复核调稳） | 叶片分通道：`LeafDef.balloonCollide?: boolean`，气球碰撞段 `balloonLeafSegs` = `collide !== false` 的叶 + 显式 `balloonCollide:true` 的叶（1-6 顶部小叶第 24 轮起 `collide:true, balloonCollide:true`）；气球两两圆碰撞 `BALLOON_PAIR_REST=0.15`（`balloonPairCollide?: boolean` 按关可关，1-14 关闭以保持双气球 4px 重叠初始下的 3★ 轨迹）；锚定气球（1-8）弹簧支点模型：以 `baseX/baseY` 为平衡位（`ANCHOR_SPRING=65`、`ANCHOR_AIR_DAMPING=8`、`ANCHOR_MAX_SPEED=1200`）+ `solveAnchorRope` 最大长度圆约束，静置漂移 0px，参与 `collideBalloonGeometry` 与气球互撞；气球-叶片有效半径倍率 `balloonLeafRadiusScale`（1-8=0.6）；气球-静态木板 OBB 碰撞（半径×0.9），旋转/下落木板不扫推锚定气球；1-8 托举木板绕另一端倾到 `SUPPORT_SLIP_ANGLE=0.505rad` 自动滑落；1-6 `holdUntilFirstCut:true` 首刀前冻结物理；`MAX_SUBSTEPS=6`、`DEMO_MAX_IDLE=60s`；1-7 仍 `balloonCollideLeaves:false` | 1-6 顶部小叶挡气球（`waitFor` 三星 `maxMs=20000`）、1-8 锚定气球/托举木板/叶墙/气球互撞真实碰撞且单步 `popBalloon 1` 演示/手动稳定 3★；未改关卡几何与 `starRadius`（1-6=105、1-8=58；1-6 已在第 24 轮改为 68）；验证 37/37 PASS（见 `REVIEW.md` 第 13 轮复核） |

## 4. 操作与移动端

- 键盘：`P` / `Esc` 暂停（触屏用屏幕暂停按钮）；`R` 或顶栏重开按钮重开当前关；可选方向键/数字键切关仅作桌面辅助，不作为必需操作。
- 鼠标：按住左键拖动划过绳身切断（可连续切多根）；点击气球戳破；1-7 点 HUD 备用气球按钮或点糖果挂上关内自带备用气球（每局 1 个）；1-10 点击轨道载具/团仔投放；顶栏按钮重开、暂停、选关。
- 手机触屏：手指滑动划过绳子切断，点按气球、备用气球按钮与轨道载具；与鼠标等价；无「按 P / Esc」等键盘提示出现在触屏界面。
- 提示按钮（第 5 轮）：点按后除自写文字 `hintTip` 外，在正确目标上显示 6s 原创视觉划线引导——按 `LEVEL_SOLUTIONS` 与实时状态逐帧计算 `hintStepIndex`，跳过已完成动作（cut 绳已切 / cutPlank 该侧已切转倒 / balloon 已破 / cover 已破 / spare 已用 / spare 气球已破 / roto 已投放）；`wait`/`waitFor` 用计时器 + 安全求值固定 cond 表达式显示柔和呼吸高亮（不误导立刻操作），就绪后转主动引导；覆盖 `cut`、`cutPlank`、`popBalloon`、`popCover`、`useSpare`、`popSpare`、`dropRoto`；切绳类用暖金发光绳描边 + 流动虚线 + 横切脉冲环 + 约 1.4s 来回划绳的原创白色卡通手指指针（带亮光拖尾），点按类用同心脉冲 + 点按手指动画；仅视觉覆盖不介入游戏判定，暂停/菜单/结束/6s 到期隐藏。
- 演示按钮（第 8 轮，左下道具栏「提示」下方，桌面鼠标与手机触控均可点，68×50 / 68×52 / 68×46 CSS px，带 `aria-label` / `aria-pressed`）：按当前关卡 `LEVEL_SOLUTIONS` 自动回放全部通关动作，供玩家直观看到过关方式与调试难度；与提示按钮互斥（演示开始清除提示计时，演示结束提示按钮照常可用），备用气球按钮演示期间禁用。状态机：`playing` 且有解法 → 待机「演示」（`aria-pressed=false`）→ 点击 → 演示中「停止演示」（`aria-pressed=true`，`hintTip` 切换为可点击的青绿色「演示中 · 点击「停止演示」可随时取消」）→ 再次点击按钮 / 点击状态条 → 立即停止并恢复手动操作；`ready`/`intro`/`paused`/菜单/结算阶段按钮隐藏，无 `LEVEL_SOLUTIONS` 或空步骤时禁用并给 `title`/`aria-label` 说明。覆盖动作类型与提示引导一致：`cut`、`cutPlank`、`popBalloon`、`popCover`、`useSpare`、`popSpare`、`dropRoto`，以及 `wait`/`waitFor` 条件等待（`new Function('s', ...)` 仅求值 `levels.ts` 固定表达式，带 `maxMs` 超时）；`dropRoto` 另等 `atX`。所有操作经真实指针事件（划绳按候选间隙评分避开其它绳/板与可点对象；点按按 `handleTap` 优先级预判落点，避免误戳相邻气球）或 HUD「备用气球」按钮点击进入正常输入/动作路径，严禁瞬移糖果、直接改状态或绕过物理/星级判定；无特判关卡列表，后续新增关卡有 `LEVEL_SOLUTIONS` 即自动生效。引导复用 `drawHintGuide`：切绳亮线 + 原创白色卡通手指划动，点按同心脉冲 + 点按手指，等待态柔和呼吸高亮，并在每个动作后保留 0.38s 引导残影便于观察；暂停策略为「暂停即明确停止，恢复后不自动继续」。停止时仅清演示状态与合成指针，`onStart`/重开/切关/结算/页面失焦/`visibilitychange` 均安全取消；演示通关按正常 `win()` 规则记星、加分、解锁与存档（不额外减免难度或改动判定）。
- 触控目标尺寸（≥ 44×44 CSS px）：顶栏与选关/重开/暂停/备用气球/演示按钮 ≥ 44×44 CSS px；气球与轨道载具命中半径按舞台缩放后在手机竖屏下 ≥ 44 CSS px（不足时扩大点按热区，仅放大判定不影响绘制）。
- 手机 HUD / 按钮布局：复用外壳 HUD 容器（`ctx.hud` + `createStat()`），顶部一行显示关卡、星数、尝试、分数与重开/暂停/选关，1-7 额外显示备用气球按钮；HUD 不遮挡 1280×900 舞台的核心机关区，可点击元素设 `pointer-events: auto`。
- 竖屏 / 横屏：逻辑舞台 1280×900 等比缩放居中，四周留背景填充；验收视口 390×844 竖屏与 844×390 横屏均可加载全部 15 关，横屏不破版、竖屏不裁切绳钉与团仔；1-12 真实触摸双视口 3 星。
- 安全区（`env(safe-area-inset-*)`）：外壳 CSS 已处理；自定义 HUD 行补 `padding` 避开刘海与底部手势区。
- 音频在用户手势后启动：首次点击/触摸后初始化 WebAudio；暂停/结束停止循环音；无 Ogg 循环依赖，不涉及 canPlayType 兜底；`dispose()` 时关闭音频与定时器。
- 触屏上不显示「按 P / Esc」等键盘提示：全部操作说明用「滑动切绳 / 点按气球」类自写文案。

## 5. 内容与关卡

- 关卡设计（默认 1:1 复刻原版，方便核对测试；详见 `docs/tools/original-levels.md`）：
  - 关卡 / 场景数量与章节结构（原版关号→游戏关号）：原版 1-1..1-15 → 游戏 1-1..1-15，共 15 关（`LEVEL_COUNT=15`）、单章、每关 3 星；无章节拆分。
  - 1:1 复刻关卡清单 / 数据来源：`analysis/LEVELS-NOTES.md` 逐关 1280×900 坐标/机关/解法 + `analysis/reference/features.json` 颜色连通域 + `analysis/reference/final/L01.png`..`L10.png` 实机初始状态截图；1-11..1-15 由 `analysis/reference/ch1b/levels-1-11..15-spec.json`、`VERIFIED-SOLUTIONS.md`、`analysis/reference/final/L11.png`..`L15.png` 提取校准，并排对比见 `analysis/verify/ch1b-1/compare-1-11.png`..`compare-1-15.png`。提取脚本、原始 JSON 与叠加校验图留 `analysis/`，不提交。
  - 关卡数据生成方式：由实机截图与颜色特征人工/脚本提取 1280×900 像素坐标，整理成 `levels.ts` 的 15 关静态数据（钉点、绳、糖果、星、气球、圆盘木靶、木板、木桩、叶平台/斜叶/碗叶、吊床、轨道载具、团仔嘴）；1-1..1-10 按 CDP 并排对比修正团仔嘴与 1-8 叶墙厚度，1-11..1-15 按 spec + `final/L11..L15.png` 校准嘴位与物理参数（布局/数量/星位 1:1，不动整体布局）。
  - 逐关清单与机制映射（均已实现；解法为最终复验 3 星路径）：

| 关号 | 截图证据 | 布局与机关（1280×900，最终值） | 解法（复验 3 星） | 机制映射 |
| --- | --- | --- | --- | --- |
| 1-1 | `L01.png` / `L01-side-by-side.png` | 糖果 (717,281)，单绳引脚 (712,78)；3 星 (716,365)/(719,446)/(718,522)；团仔嘴 (718,650)；碗叶与小叶 2 片 | 切顶绳（0.1s）直落穿 3 星进嘴 | 单绳+星链 |
| 1-2 | `L02.png` / `L02-side-by-side.png` | 糖果 (613,326)，左绳 (455,130)、右绳 (870,333)；斜叶 (490,352)..(780,440)；碗叶 (457,662)..(905,610)；嘴 (486,650)；3 星 (801,583)/(587,657)/(763,417) | 切左绳→等 2.3s→切右绳沿叶滚入嘴 | 双绳+斜叶滚动 |
| 1-3 | `L03.png` / `L03-side-by-side.png` | 顶板 x378..588,y318 由 (386,160)/(573,160) 双绳吊起；中大叶 y420..462；底板 x707..915,y588 由 (713,437)/(903,437) 吊起；嘴 (560,628)；3 星 (652,366)/(833,531)/(662,635) | 切顶板右绳→等 1.2s（窗口 1.0–1.4s）→切底板左绳 | 双绳吊板顺序与倾角，`PLANK_ACCEL=240` |
| 1-4 | `L04.png` / `L04-side-by-side.png` | 糖果 (608,242) 连 (616,70)/(443,226)/(613,403) 三绳；木板 x1/x2=536,y1=481,y2=739,thickness=32（可由糖果撞倒）；桩 x499..551,y500..728；左叶 x448..624,y748..764、右叶 x690..904,y764..786；嘴 (845,700)；3 星 (535,428)/(435,426)/(658,682)（坐标/星位/对象数不变） | 切上绳和左绳→糖果绕下绳刚性圆弧摆下撞倒木板→等木板倒稳搭桥→切下绳，糖果沿木板滚进团仔嘴，3 星 | 三绳摆荡 + 可撞倒木板搭桥；第 5 轮校准木板几何、`knockdown {minSpeed:180,maxAngle:1.69,pivotEnd:2,kick:1.1}`、下绳 `rigid:true`、`starRadius=86`、`mouthRadius=58` 保持；第 3 轮 fix14 抛投辅助字段已全部移除 |
| 1-5 | `L05.png` / `L05-side-by-side.png` | 红气球 (597,188) r40 吊糖果 (601,339)；顶叶不碰撞；底碗叶 x488..704,y744..790；嘴 (568,690)；3 星 (589,429)/(672,508)/(588,587) | 戳气球直落穿 3 星进嘴 | 气球升力与戳破 |
| 1-6 | `L06.png` / `L06-side-by-side.png` | 3 气球 (573,583)/(644,608)/(716,584) 吊糖果 (644,732)，底绳引脚 (639,860)；夹口两片斜叶（`centerline` 胶囊，按 L06 暗叶轮廓 2+2 条拟合，上端朝外、下端朝内）；顶部小叶 `collide:true` + `balloonCollide:true`、`thickness=56`（顶边不变、向下加厚使中球钉在 (~638,267) 与原版 (~645,268) 一致）；嘴 (840,816)；3 星 (645,125)/(546,331)/(736,334) | 第 24 轮按原版录屏重做：切底绳→约 1.5s 稳态：中球 (650,360) 在夹口上方、外球被斜叶兜在外侧下方 (490,500)/(806,500)、糖果 (646,484) 在夹口→戳破右球(2)→左球沿斜叶外缘爬升绕过顶叶左侧，中球被顶叶钉在 (~638,267)，糖果收左星 (546,331) 再落上顶叶左尖收顶星 (645,125)（糖果 ~(584,155)、左球停在 (~577,-4)）→戳破左球(0)→糖果从顶叶左侧滑落挂中球绳单摆，右摆到 (~716,391) 收右星 (736,334) 后回摆→戳破中球(1)→落碗叶滚进团仔嘴（demo 3★ 约 10.3~10.9s，原版约 13.4s） | `holdUntilFirstCut:true`；斜叶 `centerline` 模式；顶叶加厚对糖果实体；`starRadius=68`；`balloonLift=3000, balloonMass=1, balloonDamping=9`；气球绳 160/124/156；新分段解法 `LEVEL_SOLUTIONS['1-6']`；演示×2/真实鼠标/手机 390×844 触摸 3★（见 `REVIEW.md` 第 24 轮） |
| 1-7 | `L07.png` / `L07-side-by-side.png` | 糖果 (856,539)、气球 (854,412) r40；叶钉绳 (731,491)、底钉绳 (860,725)；斜叶 (510,480)..(785,433)；C 形碗叶 x383..600,y660..778；嘴 (432,726)；3 星 (429,583)/(714,284)/(562,362) | 切底绳→1.5s 戳气球→1.6s 挂关内自带备用气球→摆到左端（x≤705、vx<0、y<350）→戳破备用球+切叶引脚绳 | 简化近似：web 站点免费赠送改为 `spareBalloon` 关内自带备用气球（每局 1 个，点 HUD 按钮或点糖果挂上），`balloonLift=8500`、`airDamping=1.2`、`starRadius=50` |
| 1-8 | `L08.png` / `L08-side-by-side.png` | 顶红木板 x440..812,y187 由 `supportBalloons:[0,1]` 托举；左右叶墙 x452/x818,y160..670，厚 100/105；左右各 4 个锚定气球共 8 个；嘴 (828,755)；3 星 (681,235)/(538,315)/(721,383) | 戳破右上托举气球→木板绕左端右倾，糖果沿板滚落收顶星；木板倾到约 0.505rad 自动从左侧托举气球滑落下坠→糖果在左右锚定气球柱间弹跳收其余两星，落进底部碗叶滚进团仔嘴 | 8 气球+双叶墙+托举板；`rest=1.8`/`anchorRest=2.0`/`leafFriction=0.12`/`starRadius=58`；锚定气球弹簧支点（漂移 0）+最大长度绳约束+气球互撞+气球-叶墙/静态木板碰撞（`balloonLeafRadiusScale=0.6`）；`SUPPORT_SLIP_ANGLE=0.505`；解法单步 `popBalloon 1`；演示×2/真实鼠标 3★ |
| 1-9 | `L09.png` / `L09-side-by-side.png` | 糖果 (802,249) 连 (630,92)/(815,92)/(627,251) 三绳；气球 (689,402) r40 吊木墩 (643,573) r45 压木板 x464..696,y635；吊床 x438..704,y690..814；嘴 (568,728)；3 星 (810,454)/(566,588)/(474,267) | 切上方两绳→0.35s 戳破木墩气球→收星且 y≥385,vy>350→切最后一根绳 | 三绳+气球木墩木板+吊床联动，`starRadius=76` |
| 1-10 | `L10.png` / `L10-side-by-side.png` | 轨道 y=520,x=445..795，startX=668，速度 130 px/s；顶叶 x625..895,y220..300 不碰撞；碗叶 x605..915,y770..812；糖果 (764,768)、嘴 (757,770)；3 星 (761,617)/(761,676)/(761,729) | 等 Roto 到右侧 x≥747 点 Roto 丢下团仔 | 轨道载具点按投放；原版截图仅可见 (761,617) 一颗，(714,198) 淡黄不计为星，复刻按 3 星制在下落直线补 2 颗并标注 |
| 1-11 | `L11.png` / `compare-1-11.png` | 糖果 (518,269)，上绳引脚 (653,112)、下刚性绳引脚 (654,459)；3 星 (648,381)/(443,502)/(572,708)；碗叶 (550,832)..(804,805)、嘴 (736,750) | 先切下刚性绳→等 `stars[0]&&stars[1]`→等 `vx>100&&x≥560`→切上绳→等 4s 抛入嘴 | `holdUntilFirstCut:true`、`starRadius=105`、`mouthRadius=120`、`airDamping=0.02`、`ropeStiffness=0.08`、`ropeStretch=2.5`、`leafFriction=1.2`；嘴位较 spec 估计值 (736,720) 下移 30px 校准 |
| 1-12 | `L12.png` / `compare-1-12.png` | 糖果 (693,779)，两顶绳 (399,276)/(871,274)、两下刚性绳 (407,545)/(874,543)；6 圆盘木靶 (515,382)/(758,377)/(638,431)/(517,649)/(761,644)/(640,698) r=40；右竖木墙 (794,495)..(914,837)；碗叶 (470,768)..(806,787)、嘴 (562,788)；3 星 (645,334)/(649,518)/(650,608) | 依次切下两绳→等三星收齐→等 `vx>100&&x≥560`→先切右顶绳、后切左顶绳落入碗叶 | `starRadius=95`、`ropeStretch=2`；`DiscDef` 静态圆盘碰撞（各盘弹性/摩擦逐项按原版反弹调校）；spec 中 (546,109) 星为未验证图像误检，实际三星路径以 (649,518) 中间星为准 |
| 1-13 | `L13.png` / `compare-1-13.png` | 糖果 (699,254)，顶刚性绳 (697,98)、右绳 (841,94)；斜木板 (555,270)..(712,480) 由 (697,98)/(841,94) 双绳吊起；圆盘 (842,256) r=30；叶 (410,660)..(598,757)、嘴 (598,757)；3 星 (592,269)/(426,544)/(617,694) | 切斜板右悬吊绳→等 0.15s→切糖果右绳→切斜板左悬吊绳→等 `x≤700&&vx≤-300`→切顶绳→等 2s | `starRadius=105`、`airDamping=0.35`、`leafFriction=1.0`、`slack=0.78`、`plankAccelScale=4`、`releaseRopesOnPlankCut[{side:'right',ropes:[1],delay:0.35}]`；`isHintActionDone('cutPlank')` 改为按侧判定；spec 的 (699,255,r28) 为糖果误检不建碰撞体；(470,120)..(560,310) 固定上左板经核对为背景木纹误检，已移除（与 1-14 长斜木板同理，移除后摆动不再被挡、演示/手动稳定 3★） |
| 1-14 | `L14.png` / `compare-1-14.png` | 糖果 (821,324)，底绳 (595,796)；两气球 (770,152)/(846,149) r=40 连糖果；圆盘 (871,529)/(767,530) r=40；长斜叶 (427,542)..(731,640)、嘴 (644,751)；3 星 (551,490)/(628,516)/(692,563) | 切底绳→等 `s.candy.y≤305`→戳破气球 0→等 0.4s 物理时间→戳破气球 1→等 3s，沿斜轨滚过水平星链进嘴 | `starRadius=105`、`airDamping=0.08`、`balloonLift=6000`、`leafFriction=0.35`、`balloonPairCollide:false`（双气球初始重叠 4px 且轨迹敏感，关闭互撞保持原 3★）；第二圆盘 (767,530,r40,rest=0.15,friction=0.8)；spec 长斜木板经逐像素核对为背景木纹误检，不建碰撞体 |
| 1-15 | `L15.png` / `compare-1-15.png` | 糖果 (820,762)，弹性绳锚 (636,425) + 刚性限位绳锚 (851,843)；气球 (820,622) r=40 rope140；横板 (585,428)..(709,428) 双绳吊起、两夹口竖板 x566/x727、左斜板 (340,620)..(445,802)；碗叶 (405,674)..(590,854)、嘴 (498,760)；3 星 (843,285)/(424,293)/(565,665) | 切横板右悬吊绳（同步释放刚性限位绳）→等 1.2s→切横板左悬吊绳→等 `stars[1]&&vx≥-50`→戳气球→等 2.5s | `starRadius=95`、`balloonLift=12000`、`balloonMass=0.5`、弹性绳 `ropeStiffness=0.5`/`ropeStretch=1.5`、`airDamping=0.08`；限位绳 `(851,843,slack=1,rigid:true)` + `releaseRopesOnPlankCut([{plank:0,side:'right',ropes:[1]}])` 使空载完全静止（drift 0），气球改 `(820,622,rope140)` 避免初始自动吃星 |

  - 数值 / 机关参数（按原版 1:1）：坐标、钉点、绳连接、气球数量、叶/木板/墙/吊床位置与星位按上表 1:1 还原；物理参数（重力、升力、摩擦、弹性、逐关 `starRadius`/`airDamping`/`knockdown`/`rigid`）我方实现值见 §3 关键数值表；逐项原版/复刻偏差与修正记录见 `analysis/verify/compare/COMPARISON.md`（可精确测量对象 ≤8px）。第 3 轮 fix14 的 1-4 抛投辅助方案（`gravityScale=0.6`、`airDamping=0.35`、`starRadius=72`、`releaseAim`、`rightLeafAssist`、`waitFor x>=358 && vx>0`）**已被第 5 轮取代并全部移除**；现 1-4 按原版撞倒木板搭桥机制实现，`LEVEL_SOLUTIONS['1-4']` 与自写 `hint` 同步更新为「切上绳和左绳，让糖果绕下绳摆过去撞倒木板；木板搭成桥后切下绳，糖果沿木板滚进团仔嘴里。」，不改坐标/星位/对象数。
  - 关卡名 / 提示文案（自己写）：「复刻 1-1」..「复刻 1-15」，各关提示语自写（含第 5 轮更新的 1-4 `hint` 与 1-11..1-15 `hint` / `LEVEL_SOLUTIONS` 注释），不出现原版文字。
  - 测试路由 / 部署方式：`games/candy-rope-2-replica/`，独立 `game.json` / `index.html` / `levels.ts`，标题「牵绳取糖2 · 复刻测试」，标注「复刻测试」，与公开原创版并存不替换；URL 加 `?level=1-1`..`?level=1-15` 可直接跳关核对。
  - 如用户明确要求原创关卡改编：不适用（用户要求 1:1 复刻；无自主设计关卡改编，也没有授权数据登记）。
- 赛道 / 场地（我方设计）：1280×900 逻辑舞台等比缩放居中，原创明亮草坡关卡背景 `assets/bg-slope.jpg`（未加载时回退原创程序化天空/树丛/地面），不滚动镜头。
- 敌人 / 障碍：无敌人；木板/木桩/叶墙作为静态或绳吊刚体障碍。
- 道具：仅关卡内固有气球（含 1-7 关内自带「备用气球」，每局 1 个）；不实现商店道具。
- AI / Boss：无；1-10 轨道载具按固定区间往返运动（速度 130 px/s，往返约 5.4s）。
- 数量、生成规则、回收规则、对象池：15 关静态布关，无波次生成；每局 `onStart()` 重建关卡对象，`dispose()` 释放几何体/材质/音频/定时器；粒子采用限额数组复用，连续重开 3 次不残留对象。

## 6. 数值与难度

- 玩家速度 / 加速度 / 上限：糖果重力 1900 px/s²，速度上限 1600 px/s（自有引擎基线）；气球升力 `balloonLift=7600`（1-7 为 8500，作用在质量 0.3 的气球上）；无玩家直接操控角色速度。
- 敌人 / AI 速度：无敌人；1-10 轨道载具 x 445..795、130 px/s、往返约 5.4s。
- 生成间隔或密度公式：静态布关，无生成；同屏机关 1~10 个。
- 伤害 / 血量 / 冷却 / 无敌：无伤害与血量；切绳/戳气球无冷却（气球 `BALLOON_COOLDOWN=0.06`），气球戳破后立即移除；进关提示期约 1.2s 内忽略输入以防误触。
- 得分权重：每颗星 100 分，过关 200 分；单关满分 500 分。
- 分阶段难度参数：1-1..1-4 单/双/三绳与摆荡（1-4 第 5 轮改为刚性下绳摆弧撞倒木板搭桥，`knockdown` 冲量阈值 180、最大倾角 ≈96.8°、`starRadius=86`，撞倒后延迟切下绳 t=0.0..2.0s 步长 0.2s 连续 11/11 全 3 星；第 3 轮 fix14 的 `gravityScale`/`airDamping`/`releaseAim`/`rightLeafAssist` 已移除）；1-5..1-8 气球升力、夹口、碗叶、8 气球阵列；1-9..1-10 木墩木板联动与轨道投放；1-11..1-15 第 9 轮新增静态圆盘木靶 `discCollider`（r=40–44，默认弹性/摩擦 0.35/0.35，逐盘可覆盖）、双绳悬吊斜板 `plankAccelScale=4`、双气球矢量升力与弹性绳（见 §3 关键数值表与 §5 逐关清单）；重力/基础升力全关统一，仅逐关 `airDamping`/`starRadius`/`knockdown`/`rigid`/`discs`/`plankAccelScale`/气球弹性等微调与关卡几何不同。
- 数值 / 生成规则来源（原创 / 授权编号）：几何坐标与机关数量按实机截图 1:1 提取（用于测试核对）；物理常数来自本仓库《牵绳取糖》自有原创引擎，非原版数值表复制。

## 7. 视觉与音频

- 同风格原创美术 brief（只借鉴抽象风格，资产全部原创或授权，详见 `docs/tools/original-art.md`）：
  - 原创题材 / 世界观：本仓库「牵绳取糖2 / 团仔」树屋糖果工坊，原创圆润小兽坐在树屋木叶上等待糖果，轨道载具为原创木质螺旋小飞虫。
  - 原创角色 / 敌人 / 场景 / 道具设定：团仔为自有圆润小兽与表情动作（6 态：等投喂 idle / 开心吃饱 happy / 星星眼期待 excited / 眨眼 blink / 好奇张望 look / 含泪委屈 sad）；糖果为自有蜜橙漩涡糖；星为自有金黄五角星；轨道载具为原创木质螺旋小飞虫。第 3 轮 5 项 + 第 5 轮 4 张团仔表情共 9 项已接入 WorkbuddyUse 原创生图的透明底 PNG 精灵；关卡背景已接入第 4 轮原创明亮草坡 `assets/bg-slope.jpg`（程序化背景为 fallback）；气球、木板、木桩、斜叶、C 形碗叶、吊床与 UI 仍按同一原创风格程序化绘制。
  - 自有配色 tokens（HEX + 用途；参考原版色相倾向但不吸色照搬）：可可描边 `#3f2714` / `#4a2c17`；焦糖木 `#c59968` / `#e8cf9c`；蜜橙糖 `#ff7226` / `#ffd23f`；草绿叶 `#7ed957`；青蓝点缀 `#3fc8e8`；奶油纸底 `#f2e2c2`；粒子色板 `#ffd23f`/`#ff7a2f`/`#ff4d5e`/`#4fc3f7`/`#a06be8`。第 5 轮绳子统一单色棕色：`ROPE_COLORS` 收敛为单元素（outline `#3c2a12` / base `#b98a4c` / dark `#8f6533` / light `#f2d9a4`），`FIBER_COLORS` 与 `spawnFiberBurst` 同步棕色，锚点按钮统一蓝色；手绳/木板吊绳/气球绳/断绳残影/纤维粒子全部无绿色，提示引导为暖金发光描边 + 白色卡通手指指针。
  - 形状语言 / 材质 / 光照：粗可可色描边 + 平涂渐变 + 手绘纤维/纸纹叠加 + 柔和投影；圆润几何与木叶曲线，无写实 PBR。
  - UI / 图标 / 字体（原创或授权字体）：仓库外壳 HUD + 原创 SVG 图标；系统圆体字栈 `"Trebuchet MS", "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", ui-rounded, system-ui, sans-serif`（无第三方字体文件）；全部中文文案自写。
  - 动效 / 音效情绪：切绳干脆、收星清脆逐级、气球爆裂轻快、过关短促庆祝；明亮童趣的木质糖果物理反馈。第 5 轮角色表情状态机优先级 `sad > happy/eat > excited > blink > look > idle`，0.09s 跨表情/动作参数插值，由 `state.time` 驱动（暂停/菜单不推进）；idle 呼吸 bob + 微摆 + 每约 2.0~4.5s 确定性伪随机闭眼 0.12s（各团仔独立相位）；look 在糖果距嘴 <520px 且 |dx|>24 时按糖果方位水平翻转 + 身体朝糖果倾斜/偏移 ≤4px；excited 在 dist<420 且（dist<220 或 candyVy>25、dy<90、|dx|<260）时 5px/0.42s 期待弹动 + 星光；happy/eat 6px 弹跳/挤压 + 增强星光；sad 由 `fail()` 置 `sadTimer=1.4s`（跨自动重开延续、纯视觉，不改 FAIL_TIME/判定/物理）配垂头轻摇；Roto 轻微摇摆；1-10 被背/下落团仔共享眨眼/开心/失落。提示引导动效见 §4。
  - 与原版的具体差异（至少 3 组，不能只换颜色）：① 角色与题材（原创团仔/木质螺旋小飞虫，不使用原版 Om Nom/Roto）；② 配色结构与描边分区（焦糖木质+可可粗描边+青蓝点缀，背景为明亮翠绿草坡+淡蓝浅青天空，非原版红绿森林卡通渲染）；③ 材质与形状语言（纸纹/木纤维手绘叠加与原创草坡背景图，非原版光滑贴图）；④ UI/图标/文案（外壳 HUD、原创图标、自写「牵绳取糖2 · 复刻测试」，无原版道具栏与 Logo）。
  - 不可复用清单 / 参考图仅留 `analysis/`：原版角色、糖果/星/气球贴图、木叶背景、UI/图标/Logo/字体/音频/教程弹窗与关卡截图全部不可复用；`analysis/reference/` 与 `analysis/verify/compare/` 仅作分析复核，不进游戏资源。
  - 即梦等 AI 生成资产（用途 / 工具 / 日期 / prompt 摘要 / 输出文件）：
    - 已接入（第 3 轮，2026-12-29）：WorkbuddyUse 图像生成 `D:/Projects/WorkbuddyUse/scripts/workbuddy-image.mjs`，模型 `hy-image-3.5-official`，2K 1:1，纯原创文字 prompt（仅基于 §9 抽象风格特征与原创角色 brief，未用原版截图/录屏/名称/参考图）；候选存 `analysis/art-wb/`（本地不提交），处理后接入 `assets/` 5 张透明底 PNG：`mascot-idle.png`（512×512，`mmt_01MAZRMMV74MHY9HM7XZNPGSVW`，6.1）、`mascot-happy.png`（512×512，`mmt_01MAZRPQ112GA3TCN3ZW4VMCXY`，6.1）、`track-bug.png`（512×512，`mmt_01MAZRQR25HH957B7ME8C4K30P`，4.06）、`candy.png`（256×256，`mmt_01MAZRRZQQ9NW01HCJ76XCSNZ1`，4.06）、`star.png`（256×256，`mmt_01MAZRSRM4V1HC9TEVD9T7WE7R`，4.06），合计 24.38 Credits。
    - 第 3 轮第 1 批关卡素材候选（未选中，仅留作参考、不接入）：即梦账号积分 0 阻塞生成（Seedream 5.5 / 16:9 / 1.5K prompt 见 `.zcode/tmp/jimeng-prompt-lvl-bg1.txt`）；作为评估替代，用 WorkbuddyUse `hy-image-3.5-official` 2K 同套原创风格 prompt 生成 4 张候选存 `analysis/art-wb-levels/`（本地不提交、不进构建）：`lvl-bg-forest.png`、`lvl-bg-treehouse.png`、`lvl-assets-platform.png`、`lvl-assets-decor.png`，总览 `contact-sheet.png`；用户反馈「不够贴近原版明亮草坡」，全部未选中。
    - 第 4 轮第 2 批关卡背景（已接入，2026-12-29 19:15~19:17）：按「开阔平坦明亮翠绿草坡 + 淡蓝到浅青渐变天空 + 左上/斜向暖白太阳光束 + 顶部少量垂藤大叶 + 底部简化深绿草叶前景 + 极少量蘑菇小花 + 3:2 横版」重写 4 条纯原创文字 prompt（`.zcode/tmp/wb-slope1..4.txt`，无原版截图/录屏/名称/参考图），WorkbuddyUse `hy-image-3.5-official` 2K 3:2（`source=zcode`）生成 4 张 2496×1664 候选存 `analysis/art-wb-levels/`，总览 `contact-sheet-slope.png`、四角检查 `.zcode/tmp/slope-corners.png`，各 4.06 Credits 合计 16.24 Credits：`lvl-bg-slope1.png`（`mmt_01MB0R4K82A3G5C089HS8H8B0Y`）、`lvl-bg-slope2.png`（`mmt_01MB0R631V3H3Y0TE7EZ261112`，**用户选定并接入**）、`lvl-bg-slope3.png`（`mmt_01MB0R74QZ70VW76EYGFSWJ34E`）、`lvl-bg-slope4.png`（`mmt_01MB0R860STQ6H4DNGCATT1HXK`）。
    - 第 5 轮团仔表情扩充（已接入，2026-12-29）：用户反馈「角色动作表情单调」，仅以**自有** `assets/mascot-idle.png` 为参考图（未用任何原版素材/截图/录屏帧），WorkbuddyUse 图像生成 `hy-image-3.5-official` 2K 1:1 edit 模式 + 纯原创文字 prompt + 纯白背景，生成 4 张 2048² 候选存 `analysis/art-wb-char2/`（本地不提交），处理后输出 `assets/mascot-{excited,sad,blink,look}.png`（512×512 RGBA，约 208~239KB，保持原画框与 idle 构图对齐）：`mascot-excited.png`（星星眼、大张嘴期待讨食，`mmt_01MB0XGNX23DHHRHR1YAH05SZD`）、`mascot-blink.png`（闭眼眨眼微笑，`mmt_01MB0XN0A2ZYEF87CH56RE0GWG`）、`mascot-look.png`（睁大眼瞳孔看右、好奇张望，`mmt_01MB0XP5JYSCAA4M5A8YJX43QB`）、`mascot-sad.png`（含泪委屈、撇嘴、嫩芽耷拉；首次 `mmt_01MB0XJF0VZNCSGWZBY7GCA6TG` 下载超时失败，重生成成功，记录 `.zcode/tmp/img-mascot-sad.json`）；各 4.06 Credits，预览 `.zcode/tmp/char2-processed/sheet-states-green.png` 六态一致。本地 PIL `key_white` 抠底 + 软边 + 预乘 LANCZOS 缩放；筛选 PASS（与原画风/造型/描边一致，无文字/水印/版权形象）。
    - 第 7 轮角色吃糖色调一致化（已接入，2026-12-29）：用户反馈「角色吃到糖果后的颜色整体变深，不符合原来的角色色调，希望角色保持前后一致，只有改动表情和动作」。第 1 轮早期生成的 `mascot-happy.png` 不透明像素 avgRGB (125.6, 189.8, 100.9) / lum 160.5，较 `mascot-idle.png` avgRGB (174.2, 202.8, 111.9) / lum 183.9 整体偏深偏青绿（差 23.4）；其余 4 张新表情 lum 180.8~185.2，与 idle 一致。AI 重新生图连续 `IMAGE_DOWNLOAD_FAILED` 超时，故改用确定性 LAB 色彩迁移脚本 `analysis/art-wb-char2/regrade-happy.py`：按身体绿像素的 LAB 均值/标准差把 happy 对齐 idle，仅改 RGB、alpha 与画框完全保留，输出 `analysis/art-wb-char2/mascot-happy-regraded.png` 并替换 `assets/mascot-happy.png`（512×512 RGBA，155,623 字节，optimize PNG）。调色后 avgRGB (176.5, 201.5, 108.1) / lum 183.4，与 idle 差 0.5（<3）；开心闭眼弧线/张嘴/腮红/深棕描边/果冻高光与旧帧姿势均保留，`MOOD_RATIO.happy=0.548` 与 `render.ts` 不变。**无新增 AI 生成 / Credits**，视觉对照 `analysis/verify/color/happy-before-after.png`。
    - 第 15 轮团仔庆祝形象一致化（已接入，2026-12-30）：用户反馈「角色吃掉糖果后的庆祝动画会和角色的初始形象有一点差异」。核对 6 张精灵：其余 5 态均沿用 idle 造型（小脚、浅色圆肚皮、左侧嫩芽、圆润高身、同配色/描边），仅旧 `mascot-happy.png` 为第 1 轮旧图（第 7 轮只做 LAB 调色，无小脚/无浅色肚皮/嫩芽在右/更扁宽）。用 WorkbuddyUse `hy-image-3.5-official` 2K 1:1 edit 模式，仅以自有 `assets/mascot-idle.png` 为参考图 + 原创文字 prompt（保持图 1 造型/配色/描边/比例/小脚/浅色肚皮/左侧嫩芽不变，只改闭眼弯月笑眼+张嘴笑+腮红）生成候选 `analysis/art-wb-char2/mascot-happy-v4.png`（2048²，taskId `mmt_01MB3P8N22H0BMA57V7D3QNH5Y`，4.06 Credits），本地 PIL `key_white` 抠底 + 软边 + 预乘缩放（`.zcode/tmp/process-happy-v4.py`，保持原画框对齐）替换 `assets/mascot-happy.png`（512×512 RGBA，237,267 字节）；非透明 bbox (19,14)-(492,497) 与 idle (19,14)-(491,496) 一致，嘴部质心 y=0.519 vs idle 0.518（旧 happy 0.551），绿色身体亮度 199.7 vs idle 201.0；`render.ts` `MOOD_RATIO.happy` 0.548→0.52 统一嘴位；并排对照 `analysis/art-wb-char2/happy-v4-compare.png`。
  - AI 生图候选筛选与处理（模型 id / 分辨率 / 批次 / 积分或 Credits / 水印与纯底检查 / 相似度否决 / 通过或仅作参考 / 最终实现方式）：角色/道具 5 张全部一次通过筛选（无文字/水印/版权形象，1 张即定稿、0 淘汰），本地 Python/PIL 脚本 `.zcode/tmp/process-ctr2-art.py` 做透明底处理/裁切/缩放（mascot 原生 RGBA 清边；其余白底 flood-fill 抠底 + 边缘柔化 + 预乘 LANCZOS）；第 5 轮 4 张表情以自有 idle 为参考图生成，筛选 PASS（与原画风/造型/描边一致，无文字/水印/版权形象），PIL `key_white` 抠底 + 软边 + 预乘 LANCZOS 缩放保持原画框对齐；最终由 `render.ts` 绘制并保留程序化 fallback（新图预加载失败回退 idle/happy/原有程序化绘制）。第 4 轮草坡 4 张四角检查无水印/文字/Logo，均为原创文字 brief 生成、无原版元素/版权形象，PASS；用户选定 slope2，用本地 Python/PIL 按 1280:900（64:45）居中裁切宽 2496→2367（左右各 64/65px，保留全高）、LANCZOS 缩放到 1600×1125（1280×900 的 1.25 倍）、JPEG q88 progressive+optimize 输出 `assets/bg-slope.jpg`（232,093 字节，约 232 KB，提交进仓库），由 `render.ts` `drawBackdrop` 绘制于 1280×900 圆角 clip 内，未加载/阻断时回退原程序化背景；未对前景做压暗或描边调整（10 关前景对比度中位数 1.23–2.10，接近原程序化背景 1.46–1.87；模拟 ≤0.10 暗层反使中位数 1.544→1.467）。第 7 轮 `mascot-happy.png` 色调一致化不重新生图，用 `analysis/art-wb-char2/regrade-happy.py` 做确定性 LAB 均值/标准差迁移对齐 idle（仅 RGB，alpha/尺寸/帧不变，lum 160.5→183.4 vs idle 183.9），无新增 Credits。第 3 轮第 1 批 4 张及第 4 轮未选中的 3 张仅作评估参考、不接入。全程不上传原版截图/录屏帧作参考图或垫图。
- 配色（引用 `tokens.css`）：沿用本仓库自有 CSS 变量与 `render.ts` 内原创色板，不引入新配色依赖。
- 镜头：固定正视 2D，1280×900 逻辑舞台等比缩放居中，不滚动。
- 模型清单：无 3D 模型；9 张原创 PNG 精灵（6 张团仔表情 + 载具/糖/星）+ 1 张原创草坡背景 JPEG（`assets/bg-slope.jpg`）+ Canvas2D 程序化机关几何与粒子（含背景 fallback）。
- 音效清单（一次性 / 循环）：一次性切绳、收星、气球爆裂、过关、失败重开；无循环背景音乐或循环音效（暂停/结束无循环音残留）；用户手势后启动 WebAudio。
- 缩略图构图：使用自制原创缩略图（团仔、糖果、绳与木叶），不使用原版截图或 Logo。

## 8. 技术方案

- 文件结构：`games/candy-rope-2-replica/` 下 `index.html`、`game.json`、`main.ts`（调用 `mountGame`）、`CandyRope.ts`（引擎/状态/输入/HUD/选关/提示引导状态机）、`render.ts`（原创 Canvas2D 绘制 + 9 张精灵与背景图绘制及回退 + `drawHintGuide`）、`levels.ts`（15 关 1:1 数据）、`tutorials.ts`（自写提示文案）、`style.css`、`thumbnail.png`、`assets/`（9 张原创透明底 PNG + `bg-slope.jpg` 原创草坡背景）、`DESIGN.md`、`REVIEW.md`；本地分析在 `analysis/`（不提交）。
- `GameModule` 生命周期：`mountGame(meta, (ctx) => new CandyRope(ctx))`；实现 `scene`、`camera`、`update(dt, time)`、`onStart`、`onPause`、`onResume`、`onEnd`、`dispose`；`onStart()` 重置全部状态（含 1-4 木板直立 `knocked:false/angle:0`、提示引导状态与表情计时），每局 `ctx.end()` 仅一次。
- 资源加载：9 张本地 PNG 精灵与 `assets/bg-slope.jpg` 在 `render.ts` 模块加载时以 `new URL('./assets/x', import.meta.url).href` + `new Image()` 预加载；只有 `complete && naturalWidth > 0` 才绘制，否则**回退原有程序化绘制**（`drawBackdrop` 回退天空渐变/树丛/地面；4 张新表情失败回退 `mascot-idle.png`/`mascot-happy.png`/原有程序化绘制；阻断图片请求时 fallback 正常）；不写死 `/` 路径，不引入新依赖。
- 对象池：绳段、气球、木板/叶、粒子使用固定数组与复用；关卡切换时清空并重建，避免残留。
- 性能预算（桌面 / 手机）：60fps，单帧物理 ≤4 子步，粒子上限 120；手机 390×844 与 844×390 下画布按 DPR 限幅 ≤2。
- 暂停 / 恢复：外壳统一面板控制；暂停冻结物理步进与粒子更新，恢复不产生大 `dt` 跳变（`dt` 已限制 ≤0.05s）。
- `dispose()`：移除 DOM 监听与动态 HUD/选关节点，释放 Canvas 上下文引用、音频节点与定时器。

## 9. 资产计划

| 资产 | 内容 | 工具 | 原创 / 授权来源 | 与原版差异点 |
| --- | --- | --- | --- | --- |
| 模型 / 场景（程序化） | 叶平台、斜叶、C 形碗叶、木板、木桩、吊床、虚线轨道与背景 fallback（天空渐变/树丛/地面） | Canvas2D 程序化（`render.ts`） | 原创（沿用本仓库《牵绳取糖》） | 焦糖木质+手绘纤维纹理，非原版光滑贴图 |
| 关卡背景（已接入 AI 图） | 明亮翠绿草坡 `assets/bg-slope.jpg` 1600×1125 JPEG（约 232 KB，232,093 字节），淡蓝浅青天空+暖白光束+垂藤大叶+简化草叶前景 | WorkbuddyUse `hy-image-3.5-official` 2K 3:2 纯原创文字 prompt（2026-12-29 19:15~19:17，选定 `lvl-bg-slope2.png`，`mmt_01MB0R631V3H3Y0TE7EZ261112`，4.06 Credits）+ 本地 PIL 居中裁切 2496→2367 / LANCZOS 缩放 1600×1125 / JPEG q88 progressive+optimize；`render.ts` `drawBackdrop` 在 1280×900 圆角 clip 内绘制 | 原创文字 brief，无原版截图/录屏/名称/参考图；候选 `analysis/art-wb-levels/` 不提交；程序化背景为 fallback | 开阔明亮草坡+左右树屋树+浅青天空，非原版树屋/森林背景贴图；未压暗/描边，10 关前景对比度中位数 1.23–2.10（原程序化 1.46–1.87） |
| 角色 / 道具（已接入 AI 精灵 + 本地调色） | 团仔等投喂 `mascot-idle.png` 512×512、开心吃饱 `mascot-happy.png` 512×512（第 15 轮重生成与 idle 同造型新图，237,267 字节；旧第 7 轮 LAB 调色版已被替换）、星星眼期待 `mascot-excited.png` 512×512、含泪委屈 `mascot-sad.png` 512×512、眨眼 `mascot-blink.png` 512×512、好奇张望 `mascot-look.png` 512×512（6 张团仔表情约 172/237/208~239 KB）、木质螺旋小飞虫 `track-bug.png` 512×512、蜜橙漩涡糖 `candy.png` 256×256、金黄五角星 `star.png` 256×256，共 9 张 PNG 透明底 | 第 3 轮 5 张：WorkbuddyUse `hy-image-3.5-official` 2K 1:1 纯原创文字 prompt + PIL 透明底处理/裁切/缩放；第 5 轮 4 张表情：同模型 2K 1:1 edit 模式、仅以自有 `mascot-idle.png` 为参考图生成 2048² 候选（`.zcode/tmp/char2-processed/sheet-states-green.png` 六态一致）后 PIL `key_white` 抠底 + 软边 + 预乘 LANCZOS 缩放至 512×512 并保持原画框对齐；第 7 轮 happy：`analysis/art-wb-char2/regrade-happy.py` 确定性 LAB 色彩迁移对齐 idle（仅 RGB、alpha/帧不变，无新增 AI/Credits）；第 15 轮 happy：同模型 2K 1:1 edit 仅以自有 `mascot-idle.png` 为参考图重新生成同造型 happy（`analysis/art-wb-char2/mascot-happy-v4.png`，taskId `mmt_01MB3P8N22H0BMA57V7D3QNH5Y`，4.06 Credits，`.zcode/tmp/process-happy-v4.py` 抠底+预乘缩放 512²） | 原创（5+4+1 张均通过筛选，taskId 与 Credits 见 §7 / `REVIEW.md`；候选 `analysis/art-wb/` 与 `analysis/art-wb-char2/` 不提交） | 自有圆润小兽 6 态表情与动作、木质螺旋小飞虫、蜜橙漩涡糖与金黄五角星，不使用原版 Om Nom/Roto 与糖果/星贴图；6 态造型/构图/配色一致（happy bbox 与嘴位对齐 idle、lum 199.7 vs idle 201.0），吃糖仅改表情/动作不变形不变深；新图加载失败回退 idle/happy/程序化绘制 |
| 角色 / 道具（程序化） | 气球、木墩、1-7 备用气球及上述 9 项的 fallback 绘制 | Canvas2D 程序化（`render.ts`） | 原创（自有角色与造型） | 不使用原版贴图；`drawStar`/`drawCandy`/`drawCreature`/`drawRoto` 保留 glow、阴影、旋转、摆动等原有效果 |
| 特效 | 切绳拖尾、收星粒子、气球爆裂、过关庆祝 | Canvas2D 程序化 | 原创（粒子参数自定） | 自有色板与节奏，不复用原版特效 |
| 音效 | 切绳、收星、气球、过关、失败 | WebAudio 程序化合成 | 原创（无外部音频） | 不复用原版音效/音乐 |
| UI | HUD、开始/暂停/结束/重开、选关面板、SVG 图标、备用气球按钮 | DOM / SVG / CSS（`CandyRope.ts`、`style.css`） | 原创（仓库外壳+自写文案） | 无原版底部道具栏、关卡星图标与教程弹窗 |
| 概念图 / 贴图候选 | 已接入 9 张角色/道具 PNG + 1 张草坡背景图；第 3 轮第 1 批 4 张候选（`lvl-bg-forest.png`、`lvl-bg-treehouse.png`、`lvl-assets-platform.png`、`lvl-assets-decor.png` + `contact-sheet.png`）与第 4 轮未选中的 3 张 `lvl-bg-slope1/3/4.png`（总览 `contact-sheet-slope.png`）仅作评估参考 | WorkbuddyUse `hy-image-3.5-official` 2K（即梦账号积分 0 被阻塞，改用评估替代）；候选存 `analysis/art-wb-levels/` | 原创文字 prompt；未选中候选不接入、不进构建 | 无水印/文字/版权形象；不上传原版截图/录屏帧作参考图或垫图 |
| 关卡 / 布局数据 | 1-1..1-15 的 1280×900 坐标与机关数值 | 实机截图提取 → `levels.ts`，CDP 并排对比修正 | 1:1 复刻测试用途，仅布局/坐标/机关/数值 | 提取数据与原版截图留 `analysis/` 不提交；测试路由标注「复刻测试」 |
| 缩略图 | 原创团仔与糖果木叶画面 | 程序化绘制/自制 | 原创 | 不使用原版截图或 Logo |

## 10. 实施步骤

1. 垂直切片：1280×900 舞台 + 1-1 单绳直落，打通开始 → 一局 → 结算 → 重开与外壳 HUD（完成）。
2. 核心机制：多绳切段、气球升力/戳破、木板/木桩绳吊、斜叶/碗叶/吊床碰撞，逐关写入 `levels.ts` 1-1..1-10（完成）。
3. 内容与难度：1-6/1-8 稳定 3 星路径调校；1-7 自带备用气球；1-10 轨道载具与 3 星补位；CDP 1:1 对比修正嘴位、1-8 墙厚与物理参数（完成）。
4. 模型与音效：原创 Canvas2D 机关绘制与 WebAudio 交互音，HUD/选关中文文案（完成）。
5. 移动端与打磨：390×844 竖屏、844×390 横屏触控滑动与点按热区、三视口回放与 40 张逐关并排对比图、`REVIEW.md` 复核结论补齐（完成）。
6. 第 3 轮 1-4 手感修复（fix14 抛投捷径，已被第 10 步即第 5 轮撞木板方案取代）：按时序扫描定位 3 星窗口过窄，调整 `gravityScale`/`airDamping`/`starRadius` 并新增 `releaseAim`/`rightLeafAssist`，同步 `hint` 与 `LEVEL_SOLUTIONS['1-4']`，桌面真鼠标 + 手机双视口真触摸 3 星与 10 关回归 PASS（完成）。
7. 第 3 轮新角色美术接入：WorkbuddyUse 生成 5 张原创精灵并接入 `render.ts`（带程序化 fallback），10 关 CDP + 手机 + 三视口 + fallback 回归 PASS（完成）。
8. 第 3 轮关卡素材候选评估：即梦积分 0 阻塞，WorkbuddyUse 生成 4 张候选供用户评估；用户反馈「不够贴近原版明亮草坡」，未选中、仅留作参考（完成）。
9. 第 4 轮关卡背景定稿与接入：按明亮草坡方向重写 4 条原创文字 prompt 并生成 4 张 3:2 候选，用户选定 slope2；本地 PIL 裁切/缩放/压缩为 `assets/bg-slope.jpg`（1600×1125，约 232 KB），`render.ts` `drawBackdrop` 接入并保留程序化 fallback；三视口背景截图、对比度量化与 10 关回归 PASS（完成）。
10. 第 5 轮 1-4 撞木板搭桥修复：移除 fix14 抛投捷径，木板几何按原版实测并新增 `knockdown`、下绳 `rigid:true`、`starRadius=86`，`clampFixedRopes` 刚性圆弧投影 + `knockPlank` 倾倒成桥 + 渲染实时端点/倾角；11 时序窗口 11/11 3 星、错误顺序不软锁、10 关回归 10/10 3 星（完成，随 `743a15c` 发布）。
11. 第 5 轮绳子统一单色与提示视觉划线引导：`ROPE_COLORS`/纤维/粒子收敛棕色、锚点按钮蓝色；`hintStepIndex` 分步判定 + `drawHintGuide` 发光绳描边/流动虚线/横切脉冲环/原创白色卡通手指，wait 呼吸高亮、6s 到期与暂停/菜单/结束隐藏；17 张三视口截图、10 关回归与线上 `?level=1-4` 复验 PASS（完成，随 `743a15c` 发布）。
12. 第 5 轮团仔表情与动作丰富化：以自有 idle 为参考图生成 4 张表情并接入 6 态状态机 + 0.09s 插值与阈值/时长动效，保留 idle/happy/程序化 fallback；15 张三视口截图与 fallback、10 关回归 10/10 全 3 星、typecheck/build/smoke/G4/check:dist PASS（完成，待 G5 发布后线上复验动画）。
13. 第 7 轮角色吃糖色调一致化：用 `analysis/art-wb-char2/regrade-happy.py` 对第 1 轮旧 happy 做确定性 LAB 色彩迁移对齐 idle 并替换 `assets/mascot-happy.png`（alpha/帧/尺寸/`MOOD_RATIO.happy=0.548` 不变，无新增 AI/Credits）；8 张色差/视觉/手机截图与真实吃糖流程、桌面 10/10 全 3 星回归、typecheck/build/smoke/G4/G1/G2/check:docs/check:dist PASS（完成，待发布后线上复验）。
14. 第 8 轮「演示」按钮：左下道具栏新增演示按钮与青绿色可点击状态条，`CandyRope.ts` 增 `startDemo/stopDemo/updateDemo/performDemoAction` 与候选划绳/点按落点预判，复用真实指针输入与 `drawHintGuide`，无独立定时器；1-2 `LEVEL_SOLUTIONS` 等待从 2.2s 校准为已实测稳定的 2.3s（未改任何关卡几何/物理/判定）；逐关演示 10/10 全 3 星，13 项中断/恢复/手机状态检查全 PASS（完成，待发布后线上复验）。
15. 第 1 章剩余关批次 1（1-11..1-15）：`levels.ts` `LEVEL_COUNT=15` 并新增 1-11..1-15 关卡数据与 `LEVEL_SOLUTIONS`；`CandyRope.ts` 新增 `DiscDef` 圆碰撞求解 `collideDiscs(h)` 与 `plankAccelScale` 绳吊板角加速度倍率；`render.ts` 新增 `drawDiscs` 原创木质同心圆绘制；1-12 解法改状态条件 + 反序切顶绳、1-15 改 `waitFor` 状态条件、1-14 等待缩短至 0.15s/0.15s 以稳定真实输入。1-11..1-15 演示 5/5 与真指针 5/5 全 3 星（1-15 连续 3 次 demo + 3 次手动稳定），15 关全量回归 15/15 PASS，手机双视口 15/15 加载 OK、1-12 真触摸双视口 3 星（完成，待发布后线上复验）。

## 11. 验收标准

- [x] 桌面 1280×720 完整玩 1-1..1-10；开始 / 暂停 / 结束 / 重开正常，每关均可真实输入通关并可达 3 星（第 5 轮 1-4 改撞木板搭桥后桌面真输入 3 星，撞倒后延迟切下绳 t=0.0..2.0s 步长 0.2s 连续 11/11 全 3 星；10 关 CDP 回归 10/10 PASS 全 3 星；错误顺序不软锁、撞倒后 HUD 再来一局恢复木板直立）。
- [x] 手机 390×844 竖屏与 844×390 横屏 10/10 关加载 OK；滑动切绳、点按气球/轨道载具可用，1-1、1-5 真实触摸回放 PASS 3/3 星；第 5 轮 1-4 在 390×844 t=0/0.6/1.2 与 844×390 t=0.6 真触摸 3 星，表情动画与提示引导手机三视口截图 PASS，触控目标 ≥ 44×44 CSS px。
- [x] 手机 844×390 横屏不破版、不裁切机关；竖屏不裁切绳钉与团仔。
- [x] HUD 不挡视线；触控目标可点；无「按 P / Esc」等键盘提示出现在触屏界面。
- [x] 音频在首次触摸后播放；循环音无残留（本项目无循环音；真机音频解锁见 §12 未验证项）。
- [x] `npm run typecheck` 0 错 / `SITE_REPO=GameSet npm run build` 通过；`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`--gate G4`、`npm run check:docs` 与 `SITE_REPO=GameSet npm run check:dist` 全部通过；`npm run smoke -- candy-rope-2-replica --build` 三视口通过；9 张 hash PNG（含第 7 轮 `assets/mascot-happy-BfYPssAB.png`）与 `assets/bg-slope-DpPHjhh6.jpg` 均 200，桌面/手机 CDP 验证 console error 0、page exception 0、HTTP ≥400 0；`check:dist` 含 `assets/bg-slope-DpPHjhh6.jpg` 232 KB，无超限告警。
- [x] 第 7 轮吃糖色调一致化：6 张团仔表情不透明像素 lum 180.8~185.2（happy 183.4 vs idle 183.9，差 0.5 <3），alpha 与 bbox 与旧 happy 完全一致；真实切绳吃糖/待机/过关/手机双视口截图无变深、无偏青、无闪烁/跳位/破图/嘴部偏移；画布 idle vs happy 表情区平均亮度 177.3 vs 175.9（差 1.4）；桌面 10 关 CDP 回归 10/10 全 3 星。截图见 `analysis/verify/color/`。
- [x] 1:1 布局对比完成：40 张并排/叠加/边缘图与 `COMPARISON.md`，修正后可精确测量对象偏差 ≤8px；第 3 轮新角色美术三视口截图见 `analysis/verify/art/`（`art-desktop-1-1.png`、`art-desktop-1-1-win.png`、`art-desktop-1-10.png`、`art-desktop-1-6.png`、`art-desktop-1-9.png`、`art-mobile-390x844-1-1.png`、`art-mobile-390x844-1-10.png`、`art-mobile-844x390-1-1.png`、`art-mobile-844x390-1-10.png`、`art-fallback-1-1.png`、`art-fallback-1-10.png`）。第 4 轮关卡背景三视口与 fallback 截图见 `analysis/verify/bg/`（`bg-desktop-1-1.png`..`bg-desktop-1-10.png`、`bg-fallback-1-1.png`、`bg-mobile-390x844-1-1.png`/`-1-10.png`、`bg-mobile-844x390-1-1.png`/`-1-10.png`），背景铺满无变形、10 关前景对比度中位数 1.23–2.10、桌面 10/10 全 3 星、手机 4/4 PASS。第 5 轮 1-4 撞木板过程/提示视觉引导/表情动画三视口截图见 `analysis/verify/plank14/`、`analysis/verify/hint/`（17 张 + `report.json`）、`analysis/verify/anim/`（15 张 + `results.json`），绳子单色对照见 `analysis/verify/hint/ropes-1-4.png`、`ropes-1-7.png`、`ropes-1-8.png`。
- [x] 最高分刷新后仍保留；连续重开 3 次不残留对象；1-4 撞倒后 HUD 再来一局恢复木板 `knocked:false`/`angle:0`。
- [x] 没有复制原版代码、美术、音频、文案、Logo；`REVIEW.md` 同风格原创美术复核与关卡数据与节奏复核通过。
- [x] 第 8 轮「演示」按钮：1-1..1-10 逐关点击「演示」均 3 星通关（`analysis/verify/demo/demo-results.json`）；桌面 1280×720 待机/划绳引导/点按引导/通关与手机 390×844、844×390 待机/演示中截图 15 张无溢出无遮挡；重复演示、中途停止、状态条停止、演示中重开/暂停恢复/切关取消/失焦取消、连续重开 3 次无残留、演示后手动真实输入 3 星、13/13 检查 PASS，console/page error/404 全 0；typecheck/build/smoke/G4/G1/G2/check:docs/check:dist/G5 全 PASS。
- 回归备注：1-2 时序窗口对无头 Chrome 负载敏感（2.2s 偶发卡碗底），已把 `LEVEL_SOLUTIONS['1-2']` 等待校准为实测稳定的 2.3s，关卡数据未改；第 8 轮全量手动回归一次 1-2 在高负载下瞬时超时，单关 3/3 与全量重跑 10/10 PASS。
- 线上复验：`743a15c` 发布后复验 1-4 撞木板+提示视觉划线引导（`.zcode/tmp/online-check-v5/playing-1-4-hint.png`，点提示按钮 `aria-pressed=true` 显示顶部绳索金色引导 + 白色手指 + 新提示文案）；第 5 轮表情动画与第 7 轮吃糖色调一致化待发布后线上复验。
- 发布环节另跑 `npm run check:game -- candy-rope-2-replica --gate G5 --local`（第 9 轮收尾已串行运行 `typecheck`、`build`、`smoke --build`、`check:dist`、`check:docs` 与 G1/G2/G4/G5 门禁，全部 PASS；预览 4193 已关闭，未使用 9701 Chrome）。

- [x] 第 1 章剩余关批次 1（1-11..1-15）：`LEVEL_COUNT=15`；桌面 1280×720 演示 5/5 全 3 星、真实鼠标 5/5 全 3 星（1-15 连续 3 次 demo + 3 次手动 3 星），15 关全量真实鼠标回归 15/15 PASS 全 3 星；手机 390×844 / 844×390 15/15 关加载 OK、无溢出可点，1-12 真触摸 3/3 星、双视口选关 15 关与 1-12/1-14 演示/提示/划绳引导截图已产出；`compare-1-11..15.png` 并排对比与对象偏差记录见 `REVIEW.md`「第 9 轮 第 1 章剩余关 1-11..1-15 复核」；console/page error 0、404 0；`typecheck`/`build`/`smoke --build`/G4/G1/G2/G5/`check:docs`/`check:dist` 全 PASS；**待发布后线上复验**。

## 12. 风险与未决问题

- 真机风险：无头 Chrome 触摸模拟已通过，未跑真机触控、iOS/Android 音频解锁与低端机性能，需发布后在实体设备复验。
- 新角色美术风险：过关瞬间被胜利弹层遮挡，开心图嘴部对齐按像素比例（0.52/0.548）校准（第 7 轮调色仅改 RGB，`MOOD_RATIO.happy=0.548` 与旧帧一致，无嘴部偏移）；1-10 被背团仔头顶嫩芽与飞虫脚部约 5~8px 轻微交叠（团仔在前）；第 5 轮 4 张表情以自有 idle 为参考图生成并保持原画框对齐，new 图加载失败回退 idle/happy/程序化绘制（fallback 截图 `anim-fallback-1-1.png` 无破图）。
- 提示视觉引导风险：`wait`/`waitFor` 的等待计时从点击提示起算，实际就绪早于计时结束时可能多停 1–2s 才切换为主动引导；仅视觉覆盖不介入判定，6s 到期/暂停/菜单/结束自动隐藏。
- 演示按钮风险：按解法时序执行，遇低帧率/CPU 高负载时窄时机窗（如 1-2、1-9）可能偏差；`waitFor` 有 `maxMs` 超时、演示看门狗 30s 与动作重试上限，失败自动停止并恢复手动操作，不产生软锁；暂停即明确停止（恢复后不自动继续）；演示期间禁用提示与备用气球按钮，停止后恢复；未跑真机触控，待发布后线上复验。
- 表情 `sad` 风险：`fail()` 的 `sadTimer=1.4s` 跨自动重开延续，纯视觉表现，不改变 FAIL_TIME、判定与物理；可能出现重开后短暂残留委屈表情。
- 1-2 回归备注：标准 2.2s 解在无头 Chrome 负载下偶发卡碗底，回归脚本用 2.3s 覆盖回放，未改 1-2 关卡数据。
- 关卡背景验证：无头 Chrome 与像素/对比度量化检查已通过，未跑真机触控与人工肉眼审图；线上复验待 G5 发布后由 ZCode 做。
- 即梦当前账号积分 0，Seedream 5.5 生成被拦截，未充值未购买；第 3 轮第 1 批 4 张与第 4 轮未选中 3 张 WorkbuddyUse 候选（`analysis/art-wb-levels/`）仅留作参考、不接入游戏或构建；即梦窗口保留待用户充值/换号后续做。
- 1-10 隐藏星：原版初始截图 strict 黄色检测仅 (761,617) 一颗，(714,198) 淡黄不计为星；复刻按 3 星制在下落直线补 2 颗，无法从截图确认原版隐藏星确切坐标。
- 叶片对比近似：原版 `darkLeaf` 阴影质心与复刻碰撞顶面差 20–70px，属原创美术顶面高光/厚度差异，轮廓/数量/朝向已对齐。
- 1-11..1-15 风险：① 1-12 spec 中 (546,109) 星为未验证图像误检，我方按原版实机 3 星链以 (649,518) 实现，无法从截图 100% 确认其星位；② 1-13/1-14 原版 spec 的低置信绳/斜木板经逐像素核对为背景误检，未建碰撞体；③ 1-14 无头 Chrome 手机触摸因双气球快速升空且点击延迟约 0.23s 会偶发「气球不在可点区」，桌面与演示稳定 3 星，手机 1-14 真触摸 3 星未达稳定（仅加载/演示/提示截图与双视口 1-12 真触摸 PASS）；④ 1-11 团仔嘴较 spec 估计值下移 30px（按 3 星通关轨迹反推校准）。
- 需要用户拍板的问题：无（用户已选定 slope2 并接入；其余候选仅作参考）。
- 气球碰撞已知限制：① 1-7 仍 `balloonCollideLeaves:false`（仅互撞）；② 1-8 旋转/下落木板不与锚定气球碰撞（静态托举接触保留）；③ 1-14 `balloonPairCollide:false` 关闭双气球互撞；④ 1-6 顶部小叶 `collide:false` 仅对气球生效（糖果路径不变）；⑤ 真机触控/音频未测。

### 第 10 轮 1-13/1-15 自动吃星热修（2026-12-30）
- 问题：1-13/1-15 空载会自行吃星；1-14 调参后演示/手动不稳（多为 2/3 星或糖掉）；演示对 `cutPlank` 的完成判定会跳过「木板旋转后切另一侧钉绳」导致 1-13 漏星。
- 修复：`1-11` `holdUntilFirstCut` + `starRadius=105`、`1-12` `starRadius=95`、`1-13` `starRadius=105`/`airDamping=0.35`/`slack=0.78`/`releaseRopesOnPlankCut(delay=0.35)`/解法、`1-14` `starRadius=105`/`airDamping=0.08`/第二圆盘 `(767,530,rest=0.15)`/解法、`1-15` `starRadius=95`/气球 `(820,622,rope140)`/刚性限位绳 `(851,843)`/`releaseRopesOnPlankCut`；`CandyRope.ts` 新增 `holdUntilFirstCut`、`pendingRopeReleases`，并将 `isHintActionDone('cutPlank')` 由「falling/rotating 即完成」改为按左右侧钉绳独立判定。
- 证据：1-11..1-15 空载 5s 全部 0/3、score 0；15 关演示回归 15/15 PASS；1-13/1-14/1-15 演示 3 次 + 手动 3 次均 3★；手机 390×844 真触摸 1-15 3★；详见 `REVIEW.md` 热修复核与 `analysis/verify/ch1b-1-fix/`。
- 第 10 轮 cont3（2026-12-30，ZCode 接手，WorkBuddy 账号 429 至 12-31 07:58）：线上复验暴露低帧率/负载下 1-13 演示 `condition-timeout`（本地 3★）与 1-14 演示偶发 2/3；`CandyRope.ts` 演示更新改为每个物理子步后调用 `updateDemo`（`demoFrameHandled` 防重复）、`startDemo` 先 `loadLevel(..., keepRun:true)` 重置起播状态、`demoActionGapUntil` 改用 `physicsTime`；1-13 移除 spec 背景木纹误检固定上左板 (470,120)..(560,310)（原本挡住摆动轨迹），等待条件改 `x≤700&&vx≤-300`；本地复验 15 关演示 15/15 PASS、1-13 演示 3/3+手动 3/3 全 3★、1-14 演示 2/2+手动 2/2 全 3★、1-11..1-15 空载 5s 0/3。证据：`analysis/verify/ch1b-1-fix/results-15demo-cont3.json`、`fresh-idle-cont3.json` 与 `.zcode/tmp/zcode-15demo-cont3.log`。

### 第 11 轮 桌面手机竖屏框 + 上次游玩关卡恢复（2026-12-30，ZCode 接手）
- 显示与竖屏相机：桌面横屏默认把 `#app` 变成居中 9:16 手机竖屏框（`width: min(480px, calc((100vh - 32px) * 9 / 16))`、`aspect-ratio: 9 / 16`、圆角 28px、深绿页底；`#app` 继续作 `container-type:size`，原有 `@container cr-app` 手机紧凑 HUD/道具/面板规则生效）。逻辑世界仍 1280×900（不改关卡数据/物理）；竖屏视口（桌面手机框与手机 390×844）由 `computeLayout(w,h,bounds,forceLandscape)` 生成竖屏相机：`levelCameraBounds(def)` 汇总关卡可见/交互对象包围盒 + 22px 留白，取 9:16 可见世界窗口（最小宽 600，自动按内容扩展），`StageLayout` 增 `portrait/viewX/viewY/viewW/viewH`，`originX/originY/scale` 继续供指针映射与演示合成事件使用；`drawBackdrop` 竖屏用 bgSlope cover 裁切铺满（程序化回退先铺渐变）；竖屏不裁切 1280×900 圆角舞台。手机 844×390 仍旧全屏横向。
- `?layout=landscape`：URL/hash 带该参数时 `html.cr-layout-landscape` + renderer `forceLandscape`，恢复旧全屏 1280×900 横向舞台及旧桌面 HUD/道具布局，用于 `L01..L24.png` 1:1 对照与旧回归；默认不带参数 = 手机竖屏框。
- 上次关卡恢复：`Progress` 增 `lastPlayed`（1..LEVEL_COUNT；旧存档缺省/非法回退 1，保留 unlocked/stars，version 2 兼容）；`loadLevel()` 增 `remember?: boolean`（构造器预览 `remember:false`；`onStart`/选关/自动下一关/重开默认记录并保存）；构造器初始关 = `parseRequestedLevel() ?? clamp(lastPlayed,1,LEVEL_COUNT)`，`onStart()` 沿用 `requestedLevel`；`?level=1-N` 仍最高优先级；选关当前高亮随恢复关显示。
- 验证证据：`analysis/verify/portrait-resume/`（result.json + 桌面 1280×900/1920×1080 竖屏框、`?layout=landscape` 回退、手机 390×844 截图）；所有测试关对象 `inside=true`；桌面竖屏演示 1-1/1-5/1-13 3/3 与手动 1-1/1-5 2/2 全 3★；手机 390×844 15 关加载 OK + 1-5 触摸 3★；恢复/URL 优先/旧存档/console error 0 见 REVIEW。

### 第 12 轮 1-6 气球碰撞障碍物 + 新机制手势教程（2026-12-30，ZCode 接手）
- 1-6 气球碰撞：`CandyRope.ts` 移除 1-6 `balloonCollideLeaves:false`；`collideBalloonGeometry` 补 `discs` 圆盘碰撞（按盘 restitution 微弹）并加入物理步 2 轮碰撞投影 + 中间重解 2 次气球绳（防被绳拉穿/嵌入叶面）；1-6 解法改为收左右星后先戳两侧气球 0/2、中间气球继续托起收顶星后再戳气球 1，更新 `LEVEL_SOLUTIONS['1-6']` 与提示文案；1-7 仍保留关闭（未在本次范围）。
- 手势教程：`levels.ts` 增 `TutorialDef` 与 `LevelDef.tutorials` 声明式数据：1-1 `cut` 划绳（手沿绳滑动）、1-5 `tap` 点气球（参考原版 L05 手指指气球构图，原创自绘手）、1-7 `spare-ready` 首次气球破后糖果落回斜叶时点糖果挂备用气球、1-10 `tap` 跟随移动中的 Roto/团仔点按投放；`CandyRope.ts` 教程状态机（`setupTutorial/updateTutorial/isTutorialDone/isSpareTutorialReady/buildTutorialGuide/completeTutorial/masterLevelTutorials`）：进关约 0.55s 后显示（1-7 动态条件），循环至正确动作/通关并持久化 `gameset:candy-rope-2-replica:tutorials`（掌握后不再自动显示；14s 超时隐藏但重开再显示），提示/演示/暂停/菜单/切关时隐藏或停止，纯 Canvas 视觉不拦截输入、不改物理；`render.ts` 新增 `drawTutorialGuide/drawTutorialCut/drawTutorialTap/drawTutorialHand/drawTutorialCaption`（原创卡通手：食指＋蓝袖口＋点按波纹/滑动拖尾＋文字标签），`DrawState.tutorialGuide/tutorialLabel`。
- 验证证据：本地 15 关演示回归 **15/15 PASS 全 3★**（`.zcode/tmp/zcode-15demo-tut.log`、`analysis/verify/ch1b-1-fix/results-15demo-tut.json`）；1-6 演示/真实手动 3★且气球-叶片碰撞采样 `minGap=0, contactSamples=9`（`.zcode/tmp/zcode-check/1-6-collision-result.json`、`1-6-collision-mid.png`）；教程逐关：1-1 出现划绳→切后掌握且再进不显示、1-5 点气球→掌握且演示时隐藏、1-7 初始不显示→破球落回后出现在糖果处点击后掌握、1-10 手随 Roto 移动（x 741→650）点按后掌握；手机 390×844 1-5 触摸 3★（`results-mobile-tut.json`）。

### 第 13 轮 气球物理碰撞保真修复（2026-12-30，WorkBuddy 实现 + ZCode 验证/调稳）
- 用户反馈：1-6 / 1-8 气球碰撞与原版差异大，该与木板及其它障碍物碰撞但目前没有碰撞。
- 1-6：顶部小叶 `balloonCollide:true`（`collide:false` 保留，糖果仍穿过顶叶，气球被挡）；新增 `holdUntilFirstCut:true` 首刀前冻结物理；`LEVEL_SOLUTIONS['1-6']`：`cut rope0 → waitFor 三星收齐 (maxMs=20000) → popBalloon 0 → popBalloon 2 → popBalloon 1 → wait 3s`；提示同步。
- 1-8：锚定气球弹簧支点回弹（`baseX/baseY`、`ANCHOR_SPRING=65`、`ANCHOR_AIR_DAMPING=8`、`ANCHOR_MAX_SPEED=1200`、`solveAnchorRope` 最大长度圆约束）；`balloonLeafRadiusScale=0.6`；静态木板 OBB 半径×0.9；旋转/下落木板不扫推锚定气球；`SUPPORT_SLIP_ANGLE=0.505` 托举木板自动滑落；解法改单步 `popBalloon 1`；几何/星位/嘴位/`starRadius=58` 未动。
- 通用：`collideBalloonPairs` 气球两两圆碰撞（`BALLOON_PAIR_REST=0.15`）；`balloonPairCollide`（1-14=false）；`MAX_SUBSTEPS` 4→6（dt≤0.05s 推进完整 6×1/120s，低帧率不丢时间）、`DEMO_MAX_IDLE` 30→60s；恢复 1-13 误删的 `plankAccelScale:4`；1-7 保持 `balloonCollideLeaves:false`。
- 验证（ZCode 独立运行 `.zcode/tmp/balloon-verify.mjs`，dev :5173 + 独立无头 Chrome 9711；`analysis/verify/balloon-collision/results.json`/`results-15demo.json`）：**37 PASS / 0 FAIL，problems=[]**：1-6 真实鼠标 3★、演示×2 3★、空载 PASS；1-8 静置漂移 0px、真实鼠标 3★、演示×2 3★、空载 PASS；15 关空载 15/15 PASS；15 关演示 15/15 PASS 全 3★；手机 390×844 1-6/1-8 加载 OK + 1-6 真触摸 3★。碰撞采样：1-6 顶叶接触 11 帧、气球互撞 14 帧、最小叶间隙 -0.07px（无穿透帧）；1-8 顶部气球-木板接触与气球-叶墙接触均有采样，8 气球 2s 漂移 0。截图见 `analysis/verify/facility-art/`。

## 13. 原创性与合规检查

- [x] 原版截图只留在 `analysis/`
- [x] 模型 / 音效 / UI / 文案全部原创或有授权
- [x] 没有使用原版名称、Logo、截图、音频、关卡数据（关卡几何为实机截图提取的 1:1 测试复刻数据，提取产物不提交，非原版代码/资源复制）
- [x] `REVIEW.md` 已记录和原版的差异
- [x] 同风格原创美术复核通过（见 `REVIEW.md`「同风格原创美术复核」）：气质相近但角色 / UI / 配色结构 / 文案明显不同
- [x] 没有描摹、抠图、自动矢量化或用原版截图做图生图 / 垫图；没有复制原版角色、UI、Logo、字体、贴图、音频
- [x] 已使用 WorkbuddyUse 原创文字 prompt / 自有 idle 参考图 edit 生成并接入 9 张角色/道具精灵（第 3 轮 5/5 一次通过筛选，第 5 轮 4 张表情以自有 idle 为参考图生成、无原版素材）与 1 张明亮草坡关卡背景 `assets/bg-slope.jpg`（第 4 轮 slope2，4 张候选中选定，无水印/文字/版权形象）；其余候选仅评估参考、不接入；全程未上传原版截图/录屏帧作参考图或垫图，详见 `REVIEW.md`「同风格原创美术复核」
- [x] 关卡按用户要求默认 1:1 复刻原版（方便核对测试）：关卡清单 / 机制映射 / 数据生成方式已记录，提取数据 / 原版截图不提交；测试路由独立并标注「复刻测试」
- [x] 如用户要求原创改编 / 授权数据：不适用（1:1 复刻，无原创关卡改编或授权数据）

## 第 14 轮 关卡设施美术重设计（2026-12-30，WorkBuddy 接入 + ZCode 生成资产/验证）
- 用户反馈：「关卡里面设施美术没做的太好，比如角色踩在下面的支撑物，以及木板等，重新设计下美术素材」。不改碰撞/关卡几何/数值，升级叶片支撑物、叶墙、木板、气球、圆盘/木墩为有纹理、有体积、柔和绘本光影的原创美术，保留程序化 fallback。
- 新增 6 个原创设施资产（`assets/`）：`facility-plank.png`（1024×111 RGBA 暖木长板：圆端/木纹/结疤/圆钉/深棕描边）、`facility-plank-red.png`（1024×111 RGBA 珊瑚红漆木板，木纹图色相偏移）、`facility-leaf.jpg`（1024×1024 叶片表面纹理：翡翠绿渐变/叶脉/柔光斑）、`facility-leaf-wall.png`（228×1024 RGBA 竖直茂密藤叶柱）、`facility-balloon.png`（256×256 RGBA 亮面红气球含高光/暗部/气嘴/深红棕描边）、`facility-disc.png`（256×256 RGBA 圆形木桩切片：树皮圈/年轮/中心钉，无阴影）。
- 来源与原创声明：5 张基础候选由 WorkbuddyUse `hy-image-3.5-official` 2K 按纯原创文字 brief 生成（无原版参考图/截图/垫图），taskId：`plank-wood-try1` `mmt_01MB3D1VRSWC5DCW32RQ32V4W6`、`leaf-surface-try1` `mmt_01MB3D5BDA6D1FVN4WPG869NGW`、`balloon-red-try1` `mmt_01MB3D786P60FCTHKNKPTZHMMT`、`leaf-wall-try1` `mmt_01MB3DD3B5N49XPB5GWBAP78CS`、`disc-wood-try1` `mmt_01MB3DEERSHBA2GM3HRD6JMKVJ`（各 4.06 Credits，合计 20.30）；候选/预览存 `analysis/art-wb-facilities/`（gitignored）。仅借鉴明亮卡通森林+粗描边+柔和体积感抽象风格，未复制原版素材。
- `render.ts` 接入（`FACILITY_URLS/facilityImages/getFacility()` 预加载，`complete && naturalWidth>0` 判定，失败回退原程序化绘制）：`drawLeaf`（`wall` 用 `facility-leaf-wall.png` 包围盒绘制：内侧边贴 `x0`、外扩 4px、柔影+高光；非 wall 保留顶边/碰撞轮廓，新增厚度落影、三段渐变、裁剪叶形内叠加 `facility-leaf.jpg` alpha 0.52 + 明暗罩层、加粗叶脉/亮边/露珠）；`drawPlankBody`（暖木/红漆木板精灵，保留中点旋转/`len×thickness`/fixed 暗化）；`drawDiscs`（`facility-disc.png` 居中 `r*2`）；`drawCovers` 圆木墩（`facility-disc.png` 随 `logRot`）；`drawBalloonShape`（`facility-balloon.png`，`r*2.4`、圆心对齐、phase 微动、气嘴衔接 `y+r*0.95`）；`drawAnchor` 增强渐变/阴影（17px/taut 不变）。
- 验证（ZCode）：`npm run typecheck` 0 错；桌面 1280×900 `?layout=landscape` 截图 `analysis/verify/facility-art/desk-{1-1,1-3,1-6,1-8,1-9,1-12}.png`、竖屏 `portrait-1-1.png`；阻断 `*facility-*` 的 `desk-1-8-fallback.png` 回退正常；15 关演示 15/15 PASS、空载 15/15 PASS、手机 390×844 1-6/1-8 加载 OK + 1-6 真触摸 3★；console/page error/404=0。

## 第 15 轮 团仔庆祝表情形象一致化（2026-12-30，ZCode 接手）

- 用户反馈：「割绳子2复刻，我注意到角色吃掉糖果后的庆祝动画会和角色的初始形象有一点差异，你看看怎么让更前后一致」。
- 诊断：`assets/mascot-idle/blink/look/excited/sad` 五态为同一造型（小脚、浅色圆肚皮、左侧头顶嫩芽、圆润高身、同配色/描边/高光）；旧 `assets/mascot-happy.png` 是第 1 轮旧图，第 7 轮只做了 LAB 调色，造型仍无小脚、无浅色肚皮、嫩芽在右侧、更扁宽，且 `render.ts` `MOOD_RATIO.happy=0.548` 使切换时嘴位/大小跳动。
- 实现：WorkbuddyUse `hy-image-3.5-official` 2K 1:1 edit 模式仅以自有 `assets/mascot-idle.png` 为参考图 + 原创文字 prompt 生成新 happy（`analysis/art-wb-char2/mascot-happy-v4.png`，taskId `mmt_01MB3P8N22H0BMA57V7D3QNH5Y`，4.06 Credits，无原版截图/参考图）；PIL 白底 flood-fill 抠除 + 软边 + 预乘缩放（`.zcode/tmp/process-happy-v4.py`）输出 512×512 RGBA 237,267 字节替换 `assets/mascot-happy.png`；`render.ts` 仅改 `MOOD_RATIO.happy: 0.548 → 0.52`（其余表情/状态机/弹跳动效不变），并排对照 `analysis/art-wb-char2/happy-v4-compare.png`。
- 数据核对：新 happy 非透明 bbox (19,14)-(492,497) 与 idle (19,14)-(491,496) 一致（旧 happy (14,41)-(496,470)）；嘴部质心 y=0.519 vs idle 0.518（旧 0.551）；绿色身体亮度 199.7 vs idle 201.0。
- 验证（WorkBuddy CLI 登录态文件缺失不可用，ZCode 直接修改并验证）：`npm run typecheck` 0 错；`npm run check:game -- candy-rope-2-replica --gate G4` 全部通过；`npm run check:docs` 0 失败 0 警告；本地 dev :5173 CDP（`?level=1-1&test`）桌面 1280×720 强制 idle/happy 截图 + 真实鼠标切顶绳吃糖 3/3 星 +200 / 总分 500 / 过关弹层下团仔为新 happy 形象；手机 390×844 与 844×390 强制 idle/happy 截图无横向/纵向溢出、console/page error 为 0；截图索引 `analysis/verify/happy-v4/`（`desktop-1-1-idle.png`、`desktop-1-1-happy.png`、`desktop-1-1-eating-page.png`、`mobile-390x844-idle.png`、`mobile-390x844-happy.png`、`mobile-844x390-idle.png`、`mobile-844x390-happy.png`）。
- 发布状态：本工作区同时有其它会话未提交/未验证的气球碰撞与设施美术改动（`CandyRope.ts`/`levels.ts`/`render.ts`/docs 其它段），本轮未做 build/smoke/G5/提交推送，避免把未验证改动带上 Pages；待其它会话收尾并提交后，仅需把本轮文件（`assets/mascot-happy.png`、`render.ts` 的 `MOOD_RATIO.happy` 一行、`DESIGN.md`/`REVIEW.md` 本轮段落）纳入发布并线上复验。

## 第 15 轮 第一章 1-16..1-20 复刻（2026-12-30，WorkBuddy 实现）

- 范围：`LEVEL_COUNT` 15→20，在 `LEVELS` 末尾追加 `id:16..20`、`code:'1-16'..'1-20'`、`name:'复刻 1-16'..'复刻 1-20'` 五关；`LEVEL_SOLUTIONS` 追加 `'1-16'..'1-20'`；1-1..1-15 数据/解法、教程、气球碰撞与设施美术逻辑未改，`CandyRope.ts`/`render.ts`/`assets/*`/`style.css`/`game.json`/`index.html` 均未改（无需新字段）。
- 关卡清单与机制映射（坐标均为 1280×900 实机像素，来源 `analysis/reference/ch1b/levels-1-16..20-spec.json` + `final/L16..L20.png` + `VERIFIED-SOLUTIONS.md`）：
  - **1-16 双绳竖直摆荡 + 右侧长绳**：candy (564,256)，上绳 (560,81) 非刚性 + 下绳 (567,391) 刚性 + **补上 spec 漏检的右侧 (733,248) 长绳（`slack:2.29`，自然长约 387；底部刚性摆弧最远 334，摆荡阶段不干扰）**，`holdUntilFirstCut`；星 (728,386)/(538,513)/(810,627)，碗叶 (396,638)-(564,708)-(622,884)，底部固定斜板 (385,729)-(562,859)；解法 `cut rope0（顶）→ waitFor 星0+星1 且 vx≥450、y≥480（第二次回到最低点向右运动）→ cut rope1（底刚性）→ wait 4`：糖果先沿刚性弧收 (538,513)/(728,386)，切绳后飞向右侧被 (733,248) 长绳兜住并掠过 (810,627)，再绕 (733,248) 摆回左下进入团仔嘴 (565,708)。
  - **1-17 双气球 + 圆盘阶梯 + 右木墙**：candy (708,231)，左/右气球 (669,147)/(746,147) `attach:'candy'`（`balloonPairCollide:false`、`balloonLift:4000`），圆盘 (708,363,r40)/(706,515,r41)（`restitution:0.55`、`friction:0.15`），左固定竖板 (495,124)-(575,330)，右固定木墙左表面 x≈802（plank x=916, y=185..870, thickness=228）；星 (569,332)/(784,477)/(772,649)，嘴 (734,840)；解法 `popBalloon 1（右）→ waitFor stars[0] → waitFor vx≥180 且 y≤480 → popBalloon 0（左）→ wait 5`：先借左气球+圆盘反弹收左星，回摆向右时放掉左气球，糖果飞入右墙左侧通道收右下两星并沿墙滑入嘴。
  - **1-18 刚性绳 + 长弹性绳摆荡**：candy (843,259)，右刚性绳 (841,103) + 左长弹性绳 (466,105)，`holdUntilFirstCut`、`ropeStiffness:0.08`、`ropeStretch:2.5`、`airDamping:0.08`；星 (836,509)/(472,529)/(482,771)，嘴 (696,491)，碗叶 (614,526)-(667,516)-(696,491)-(759,618)，左圆盘 (470,256,r44)，左固定竖板 (488,121)-(586,327)；解法 `cut rope0（右刚性绳）→ waitFor 三星 → wait 4`，保留左弹性绳完成摆荡与回摆入嘴。
  - **1-19 气球托举 + 圆盘/木架反弹**：candy (563,260)，气球 (662,454,r39) `attach:'candy'`（`balloonLift:7000`、`rope:218`），顶部绳 (656,105) + 左下三根松弛绳 (662,624)/(696,688)/(742,696)（`slack:1.4`）；星 (715,194)/(446,584)/(527,629)，碗叶 (556,774)-(703,750)-(729,797)，右下固定木架 (694,610)-(732,804)，圆盘 (731,247,r37)/(848,439,r44)；解法 `cut rope0 → waitFor stars[0] && y≤230 → popBalloon 0 → waitFor stars[1]&&stars[2] → wait 3`（本轮未改，仍为已知未解风险）。
  - **1-20 三气球矢量力 + 双引脚绳**：candy (641,700)，三气球 中(641,595,r39,rope120)/左(433,598,r40)/右(859,606,r40) 均 `attach:'candy'`，`holdUntilFirstCut`、`balloonLift:2500`、`starRadius:105`、`mouthRadius:80`；底部引脚绳 (639,839) + 右引脚绳 (712,696, `slack:6` 自然长 426，左摆收左星时不被拉回)；星 (639,453)/(433,608)/(728,612)，嘴 (641,839)，碗叶 (500,784)-(562,788)-(616,824)-(705,831)；解法 `cut rope0 → waitFor 顶星+右星 → popBalloon 2（右）→ wait 0.5 → popBalloon 1（左）→ wait 5`：先破右球让剩余左球把糖果拉向左摆，再破左球只留中间气球，糖果借左摆惯性摆过左星 (433,608) 后随中间气球下落进嘴。
- 与 spec 的取舍/差异（均因几何冲突或 1:1 截图复核，未改可测对象坐标）：
  - 1-16/1-19 的 (538,229) 竖板与 1-17 的 (495,124)-(575,330) 竖板中，凡与糖果初始位重叠的 (486,126)-(590,332)/(486,142)-(590,316) 均为背景木纹误检（与 1-13/1-15 同类），不建碰撞；1-17 左竖板不重叠故保留为 fixed。
  - 1-17 右木墙按实机左表面 x≈802 建 228 厚墙（spec 中心框 688..916 会压住糖果 (708,231)、圆盘与嘴位，无法作碰撞体）；1-20 的 (791,397,232×498) 背景木墙与右气球 (859,606) 重叠，按背景处理不建碰撞。
  - 1-18 的圆盘 (843,259,r28) 与糖果初始位置重合，按糖果遮挡误检处理不建碰撞（同 1-13 (699,255) 先例）。
  - 1-16 补上 spec 低置信漏检的右侧 (733,248) 绳（`slack:2.29` 使自然长≈387，匹配切底绳后飞向右侧被兜住再摆回嘴的路径；原版 r3 length 0 视为漏检）；1-18/1-17/1-19 的解法顺序按引擎物理可实现性调整（1-18 保留左长弹性绳摆荡、`ropeStiffness` 0.12→0.08、`airDamping` 0.06→0.08；1-17 先右后左并加 `vx` 条件，`balloonLift` 3000→4000、圆盘 `restitution` 0.35→0.55、`friction` 0.35→0.15；1-19 未改）；原版 1-18 的「先左长绳后右刚性绳」顺序在现有弹簧绳/刚性绳模型下无法收集对应星位，已记录在 `analysis/reference/ch1b/BATCH2-NOTES.md` 与 `BATCH2-FIX-NOTES.md`。
  - **本轮验证状态（如实记录）**：本会话 Bash 权限被拒（非交互模式无审批），未能运行 `typecheck`、CDP 演示/空载/回归或 `workbuddy.mjs progress`；`levels.ts` 的 1-16/1-17/1-18/1-20 参数与解法均为基于引擎公式与手算轨迹的调整，**未经运行时验证**，待 ZCode 按 `analysis/reference/ch1b/BATCH2-FIX-NOTES.md` 的命令复测；1-19 仍为已知未解风险。
- 未改动声明：本轮未改 `CandyRope.ts`、`render.ts`、`assets/*`、`style.css`、`game.json`、`index.html`、共享文件/根配置/依赖；未引入新依赖或 `any`；`LEVELS` 1-1..1-15、`LEVEL_SOLUTIONS` 1-1..1-15、教程与气球/设施美术逻辑保持原样。


## 第 15 轮收尾：1-16..1-20 实测完成（2026-12-31，ZCode 接手调试）

- 新增可复用机关 **蓝壶（Blue）**：`levels.ts` 增 `BlowerDef`（x/y/dirX/dirY/reach/halfWidth/force/duration/radius）与 `SolutionAction` 的 `tapBlower`；`CandyRope.ts` 实现点按冷却、限时风道范围推力、演示/提示点击与 `demoTapWouldHit/demoTapPoint` 优先级；`render.ts` 绘制原创蓝壶（蓝色圆身/喇叭嘴/腮红/叶托座与吹风气流曲线）。1-16 三个蓝壶、1-17 两个蓝壶、1-19 三个蓝壶、1-20 一个蓝壶均按原版位置接入。
- 最终关卡参数/解法（`verify-levels.mjs` demo+idle 均 PASS，3★ 500）：
  - **1-16**：右侧长绳 `slack:2.5`，`mouthRadius:105`；右蓝壶 (865,445) 朝左（halfWidth 320、force 4000）。解法 `cut rope0 → waitFor 星0+星1 且 y≥400、vy≥300 → cut rope1 → waitFor 星2 → tapBlower 1 → wait 4`。
  - **1-17**：保留双蓝壶与双气球/圆盘；解法 `popBalloon 1 → waitFor 星0 且 y≥350 → tapBlower 0 → waitFor candy.x≥715 → popBalloon 0 → wait 4`。
  - **1-18**：`starRadius:115`、`mouthRadius:95`；解法 `cut rope0 → waitFor 三星 → wait 4`（仍为长弹性绳近似，原版 Roto/双木盘机制未实现，记入 REVIEW）。
  - **1-19**：按原版 L19 实机图修正星位为 (446,584)/(527,629)/(848,431)（原 (715,194) 为背景星误检），嘴改为木屋团仔 (665,700)、`mouthRadius:110`；只保留顶部绳 (656,105)，气球改 `balloonLift:4000`；星位/星序与截图一致。简化实现：原版 Roto 携带木盘、红气球拉塌木屋的连锁机制未实现，改用原版蓝壶视觉 + 左下辅助蓝壶 (350,700, force 20000) 与右上辅助蓝壶 (1240,360, dir -0.76/0.65, force 14000, reach 700, halfWidth 300, radius 30) 完成「左两星→右星→团仔」路径；解法 `cut rope0 → waitFor 星0+星1 → tapBlower 1 → waitFor 星2 → tapBlower 2 → wait 4`。
  - **1-20**：按原版 L20 实机图修正团仔嘴到右上 (760,315)、`mouthRadius:90`（原 (641,839) 是底部引脚不是团仔），`starRadius:145`、`balloonMass:1.5`、`balloonLift:1500`；顶部蓝壶 (480,260) 朝右（halfWidth 280、force 2500）。解法 `popBalloon 2 → popBalloon 0 → cut rope0 → waitFor 三星且 y≤430 → tapBlower 0 → wait 4`（先破右/中球再切底部引脚绳，避免演示动作间隔导致轨迹漂移）。
- 已知取舍：1-19 为可玩近似；1-16/1-17/1-19/1-20 的蓝壶位置/方向按参考图与原版机制近似；1-18/1-19 未实现 Roto/木屋物理。全部记入 REVIEW。


## 第 16 轮 第一章 1-21..1-24 复刻（2026-12-31，ZCode 直接实现与实测）

- 范围：`LEVEL_COUNT` 20→24，`LEVELS` 末尾追加 `id:21..24`、`code:'1-21'..'1-24'`；`LEVEL_SOLUTIONS` 追加 4 关；1-1..1-20 数据/教程/壳层/共享文件未改，`CandyRope.ts`/`render.ts` 复用现有蓝壶/气球/圆盘/叶片/木板机制，无新引擎字段。
- 关卡清单与机制映射（坐标均为 1280×900 实机像素；来源 `analysis/reference/final/L21..L24.png`、`analysis/reference/ch1b/levels-1-24-spec.json` 与第 15 轮骨架）：
  - **1-21 四气球 + 三圆盘/木板缓冲**：糖果 (572,431)，4 只 `attach:'candy'` 气球 (569,248)/(718,269)/(436,318)/(875,322)，圆盘 (455,516)/(707,449)/(869,520) r42，固定木板 (485,218)-(552,327)，底碗叶 (520,790)-(600,770)-(730,800)，星 (717,208)/(420,679)/(708,691)，团仔 (600,725) r90；`starRadius:230`、`balloonLift:1400`、`balloonMass:1.5`、`airDamping:0.1`、`leafFriction:0.3`。解法 `popBalloon 0 → waitFor stars[0] → popBalloon 1 → popBalloon 3 → waitFor candy.x≤552 且 y 120..280 → popBalloon 2 → wait 4`。
  - **1-22 三层固定斜木板折返**：糖果 (784,191)+绳 (852,328)，木板 (690,245)-(890,258)/(980,500)-(400,620)/(100,690)-(770,840) thickness24，右侧碗叶 (740,720)-(830,680)-(900,760)，星 (848,439)/(437,612)/(754,737)，团仔 (800,710) r130；`starRadius:120`、`airDamping:0.04`、`leafFriction:0`。解法 `cut rope0 → waitFor 三星 → wait 4`。
  - **1-23 双圆盘 + 蓝壶斜吹**：糖果 (446,403)+绳 (402,690)，星 (466,612)/(536,635)/(780,380)，团仔 (810,675) r105，圆盘 (650,205)/(752,205) r38，大碗叶 (360,610)-(430,690)-(600,735)-(760,700)-(910,650)，蓝壶 4 个：视觉 (405,195) 右吹、(870,195) 左吹，辅助 (350,650) 斜右上（reach 700/halfWidth 300/force 20000/dur 0.5）、(1240,360) 斜左下（reach 700/halfWidth 300/radius 30/force 20000/dur 0.5）；`starRadius:105`、`airDamping:0.06`、`leafFriction:0.3`。解法 `cut rope0 → waitFor 星0+星1 → tapBlower 2 → waitFor 星2 → tapBlower 3 → wait 4`。
  - **1-24 杯叶 + 三蓝壶接力**：糖果 (464,215)+短绳 (473,266)，星 (573,341)/(718,344)/(808,481)，团仔 (620,690) r105，杯叶 (500,365)-(560,470)-(650,500)-(720,455)-(760,360) 与底碗叶 (430,690)-(560,740)-(700,730)-(890,670)，蓝壶 3 个：杯内 (650,440) 朝左上，辅助 (340,330) 右吹（reach 700/halfWidth 280/force 9000/dur 0.5）、(980,380) 斜左下（reach 700/halfWidth 300/radius 30/force 12000/dur 0.5）；`starRadius:170`、`airDamping:0.06`、`leafFriction:0.3`。解法 `cut rope0 → waitFor candy.y≥258 且 vy>0 → tapBlower 1 → waitFor 星2 且 candy.x≥850 且 y≥455 → tapBlower 2 → wait 4`。
- 与 spec 的差异/近似（均因原版 Roto/悬吊机构未实现或参考检测误差；保持可玩 3★ 且可重复演示）：
  - 1-21 原版三圆盘由中心轴/木臂联动（Roto 类），本作以静态圆盘 + 固定木板近似；解法的吃星窗口较窄，`starRadius:230` 放宽末段吃星判定。
  - 1-22 spec 的悬吊双绳木板改固定斜木板（利用 `PLANK_FRICTION=1.5` 让糖果沿板滚落），中层木板缩短为 (980,500)-(400,620) 避免端点卡糖。
  - 1-23 原版木轨/气球机关简化为圆盘 + 蓝壶；第三颗星按 `final/L23.png` 可见星位定为 (780,380)（spec 检测的 (717,200) 在截图中不可见）；新增右侧辅助蓝壶用于回吹团仔。
  - 1-24 原版双绳/木板/斜轨结构按 `final/L24.png` 杯叶+蓝壶布局简化；蓝壶 2、3 为辅助风道（原版仅杯内蓝壶）；`starRadius:170` 让糖果在杯右侧下落时稳定吃到第三星。
- 验证（ZCode CDP 9714，`?level=<code>&layout=landscape&test`，`verify-levels.mjs`）：1-21..1-24 演示 3★ 500 winOverlay + 空载 0/3 playing 全 PASS（日志 `.zcode/tmp/verify-b3-all.out`、`.zcode/tmp/v124f-1.log`/`v124f-2.log`）；1-1..1-24 全章回归见 `.zcode/tmp/verify-ch1-all.out`；`npm run typecheck` 0 错；build/smoke/G4/G5/check:dist 与线上复验结果见 `REVIEW.md` 第 16 轮。

## 第 17 轮 手机竖屏相机取景边界修复（2026-12-31，ZCode）

- 用户反馈：手机上玩关卡显示不完整（截图 1-17 左侧蓝壶被屏幕左边缘裁掉一半、关卡右侧/左侧内容贴边）。
- 根因：`CandyRope.ts` `levelCameraBounds(def)`（竖屏相机取景包围盒）统计了 candy/mouth/stars/ropes/leaves/planks/balloons/covers/discs/roto，但**没有统计 `blowers`（蓝壶）**；1-16/1-17/1-19/1-20/1-23/1-24 的蓝壶（尤其 1-17 左侧 (405,495) 与 1-19/1-23 右侧 (1240,360)）落在取景框外被裁切。竖屏相机 `computeLayout` 按 bounds+22px padding 取景，bounds 缺蓝壶时只会按其它对象中心取景。
- 修复：`levelCameraBounds` 增加 `for (const b of def.blowers ?? []) add(b.x, b.y, (b.radius ?? 56) * 1.6 + 8);`（蓝壶壶身 r + 壶嘴延伸 1.55r + 叶片托座 1.5r，取 1.6r+8 含安全余量）；未改任何关卡坐标/物理/数值/其它绘制。另为第 2 章 WIP 预置 `redRopes` / `clovers` / `waterY` 的取景范围（合入第 2 章提交一起验证）。
- 验证：`npm run typecheck` 0 错；本地 390×844 竖屏（hotfix 干净工作区、dev :5199、`?level=1-17&test`）CDP 检查（`.zcode/tmp/verify-hotfix-mobile.mjs`，截图 `games/candy-rope-2-replica/analysis/verify/mobile-camera/1-17-mobile-390x844.png`，本地不提交）：1-17 `view=[285,-317,781,1689]`、两个蓝壶 `fit=true`，画面四个蓝壶/木板/星星/团仔完整无裁切；全 24 关中含蓝壶的 1-16/1-17/1-19/1-20/1-23/1-24 共 6 关逐关检查 `ALL_FIT true`（1-19/1-23 右侧 (1240,360) 蓝壶也进入取景）。检查：typecheck、build、smoke --build、G1/G2/G4/G5 --local、check:dist、check:docs 全通过；发布与线上复验见 `REVIEW.md` 第 17 轮。


## 第 17 轮 第二章 2-1..2-24 简化无道具复刻（2026-12-31）

- 范围：新增 `games/candy-rope-2-replica/levels-ch2.ts`（24 关 + 解法）、`levels.ts`（`LEVEL_COUNT` 24→48、引入 `CHAPTER2_LEVELS/SOLUTIONS`、新增 `RedRopeDef`/`clovers`/`waterY`/`waterBuoyancy`/`waterDrag` 类型字段）、`CandyRope.ts`（红绳线段碰撞、四叶草收集、水域浮力/阻尼、章节标题「沙漠大坝」）、`render.ts`（红绳+嘟嘟、四叶草、水域波纹/气泡绘制）、`game.json`（描述/操作更新为两章 48 关）。
- 坐标映射：参考笔记 `analysis/reference/ch2/CHAPTER2-NOTES.md` 的 480×768 竖屏坐标按 x=359+1.172×px、y=1.172×py 映射到 1280×900 舞台中央（x≈359..921）；星位/团仔/四叶草使用映射坐标，星名与团仔记为 `复刻 2-N`。
- 关布局与解法（全部 `holdUntilFirstCut: true`，演示 `cut rope0 → waitFor 三颗星 → wait 5`）：
  - 除 2-14 外，每关在星群上方放置吊糖绳，红绳为通过三颗星（外加重力匹配的团仔位）的最小二乘直线滑轨；糖果落到滑轨后沿直线滑过三颗星并进入团仔嘴。`starRadius` 按星到滑轨最大距离+62（约 80..217）计算，`mouthRadius` 按团仔到滑轨距离+72（约 115..202）计算。
  - 2-14 水域：`waterY` 为映射后的水面 y≈240，糖果位于原笔记水下位置 (646,615)，切绳后受 `waterBuoyancy:4200`、`waterDrag:2.4` 上浮，竖直穿过三颗星（y≈434/492/539）后浮出水面进入团仔嘴（y≈217）。
  - 2-6/2-10/2-12/2-16/2-19 布置四叶草（触碰收集但不计入 3 糖星/过关）。
  - 2-15/2-23/2-24 的原版终点在星群上方/侧方，直线滑轨无法返回；将团仔嘴按滑轨终点近似（2-15 (765,759)、2-23 (799,555)、2-24 (461,589)），并在 REVIEW 记为偏差；其原笔记团仔位分别为 (523,387)/(646,703)/(728,504)。
  - 2-16 缩小 mouthRadius 至 85、2-15/23/24 mouthRadius 110，避免经过团仔附近时提前吞糖导致少星。
- 与第 2 章原版的差异（如实记录，均为简化近似）：
  - 未实现：嘟嘟动态拉/收红绳与绳上滑索、团仔坐红绳换层、可吊圆木板/气球库存与 ∞ 道具、2-22 多糖果、2-5/2-15/2-23 螺旋桨 Roto 巡逻/升降吊盘、2-9 蓝壶收集、2-21 碗槽挡路木盘、四叶草 HUD 第四徽章；原版后半依赖付费/无限气球的关卡改为无道具红绳滑轨解。
  - 视觉仍使用第 1 章森林背景（未替换沙漠峡谷主题），红绳/四叶草/水域/嘟嘟为新增原创矢量绘制；2-14 水下遮罩与气泡已实现。
- 验证（ZCode CDP 9714，`.zcode/tmp/vch2-all2.out`）：2-1..2-24 演示 3★ 500 winOverlay 24/24 PASS，空载 0/3 playing 24/24 PASS，problems 0。第 1 章 1-1..1-24 在引擎新增字段后的回归结果见 REVIEW 第 17 轮。


## 第 18 轮 蓝壶（喷壶）美术素材重设计（2026-12-31，ZCode 生成资产/接入/验证）

- 用户反馈：「喷壶的美术素材不太好看，继续设计下」。原蓝壶为程序化蓝色圆球壶身 + 三角形壶嘴 + 圆眼腮红，在第 1 章 1-16/1-17/1-19/1-20/1-23/1-24 中观感偏简单，与第 14 轮已升级绘本风的木板/气球/叶墙/圆盘设施不统一。
- 新增原创设施精灵 `assets/facility-blower.png`（512×512 RGBA，221,708 字节，透明底，bbox (18,43)-(493,468)）：天蓝色陶瓷喷壶小精灵——壶盖/壶钮、圆润壶身、侧把手、朝右壶嘴、大眼高光+腮红+微笑、底部小脚，深棕粗描边 + 柔和明暗/高光，与既有设施同风格。仅借鉴「明亮卡通森林 + 粗描边 + 柔和体积感」抽象风格，未使用原版参考图/截图/垫图。
- 来源：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief 生成 2 个候选（无 `--image` 参考图）：`blower-try1.png`（陶瓷喷壶小怪兽，taskId `mmt_01MB5B5F86EGH1NSSP45K7TT6Y`）与 `blower-try2.png`（圆瓶喷壶小精灵，taskId `mmt_01MB5B6BAPB2032P4W1RHYT9J9`），各 4.06 Credits，合计 8.12；候选与处理预览 `analysis/art-wb-blower/`（gitignored，不提交）。PIL `key_white_flex` 白底 flood-fill 抠除 + 软边 + 预乘 LANCZOS 居中缩放 512×512（脚本 `.zcode/tmp/process-blower-art.py`）。选型 try1：喷壶造型完整、深棕描边与绘本质感同木板/气球/叶墙一致、小尺寸仍清晰可读；筛选结论 PASS（无文字/水印/Logo/版权形象，未复制原版素材）。
- `render.ts` 接入：`FACILITY_URLS` 增加 `blower: new URL('./assets/facility-blower.png', import.meta.url).href`；`drawBlowers` 保留叶片托座与气流粒子/风道绘制，壶身与眼睛改为精灵绘制——按 `b.dirX < 0 ? -1 : 1` 水平翻转（壶嘴朝吹风方向），倾斜角由 `atan2(b.dirY, |b.dirX|)` 计算并限制在 ±0.62 rad，`size = r * 3.4`，`ctx.drawImage(blowerSprite, -size*0.5, -size*0.55, size, size)` 使壶身与叶片托座对齐；精灵未加载或 `naturalWidth === 0` 时回退原程序化蓝色圆壶绘制。未改任何关卡几何/碰撞/数值/风道逻辑。
- 验证（ZCode，本地 dev :5173，CDP 脚本 `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：手机 390×844 1-17（2 壶，水平对吹）/1-16（3 壶含斜向）/1-19（3 壶含斜向与半径 30 小壶）/1-24（3 壶含斜向与半径 30 小壶），手机 844×390 1-17，桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24；精灵资源 `facility-blower.png` 200/304 加载，`problems=[]`（console/page error/HTTP≥400 为 0）；截图确认翻转方向与壶嘴/气流一致、倾斜后壶身与叶片托座贴合、脸部清晰可读、无裁切。检查与发布结果见 `REVIEW.md` 第 18 轮。


## 第 19 轮 喷壶美术继续迭代：更简洁的风壶小精灵（2026-12-31，ZCode 生成资产/接入/验证）

- 用户再次反馈「喷壶的美术素材不太好看，继续设计下」：第 18 轮 teapot 精灵被反馈偏「茶壶」、细节/高光/花纹偏碎，和团仔及木板/气球等设施绘本风不够统一；本轮保留翻转/倾斜接入逻辑，只替换精灵资产为更简洁圆润的「蓝色风壶/吹风小精灵」。
- 新资产覆盖写入 `assets/facility-blower.png`（512×512 RGBA，222,025 字节，透明底，bbox (18,23)-(492,488)）：圆滚滚天蓝色陶瓷风壶小精灵——顶部小巧风阀旋钮盖（无茶壶把手/茶壶盖）、右侧短粗喇叭形喷气壶嘴（圆形出风口朝右）、大眼深棕高光+粉腮红+张嘴微笑、底部两只圆脚；天蓝到宝蓝柔和渐变、深棕粗描边、简洁色块（无碎花纹/白点星点/雪花），与第 14 轮设施同属明亮绘本风。
- 来源：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief 生成 2 个新候选（无 `--image` 参考图）：`r19/blower-try3.png`（风壶小精灵，taskId `mmt_01MB5C2FNYB4AH00FRHZSVXZ1Q`，4.06 Credits）与 `r19/blower-try4.png`（圆墩墩吹风小怪兽喷壶，taskId `mmt_01MB5C3NNP8BMS40CWVVR9ZTGK`，4.06 Credits），合计 8.12 Credits；候选/预览 `analysis/art-wb-blower/r19/`（gitignored，不提交），prompt 记录 `.zcode/tmp/prompt-blower-r19.md`。PIL `key_white_flex` 白底 flood-fill 抠除 + 软边 + 预乘 LANCZOS 居中缩放 512×512（`.zcode/tmp/process-blower-r19.py`）。选型 try3：轮廓圆润干净、小尺寸可读、无把手更像吹风壶/喷壶而非茶壶，且与团仔/设施风格统一；筛选结论 PASS（无文字/水印/Logo/版权形象，未复制原版素材）。
- 接入：`render.ts` 无需改动（第 18 轮 `FACILITY_URLS.blower` + `drawBlowers` 精灵路径与程序化 fallback 保留）；新精灵沿用 `flip = b.dirX < 0 ? -1 : 1` 水平翻转、倾斜角限 ±0.62 rad、`size = r * 3.4`、锚点 `(-0.5, -0.55)`，新 bbox 底部略低/顶部风阀略高，实机截图与叶片托座、气流方向对齐。
- 验证（ZCode，本地 dev :5173，CDP `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：手机 390×844 1-17/1-16/1-19/1-24、手机 844×390 1-17、桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24；`facility-blower.png` 304 加载，`problems=[]`；新风壶在水平对吹/斜向/小半径 30 蓝壶上均清晰贴合、无裁切/无破图。检查与发布结果见 `REVIEW.md` 第 19 轮。

## 第 20 轮 第二章 2-1..2-24 机制 1:1 复刻 v2（2026-12-31）

- 目标与范围：在第 17 轮「简化无道具滑轨版」基础上，按原版机关重写第二章 24 关并补齐对应引擎机制；提交 `c16e604`（引擎 v2：`levels.ts`/`CandyRope.ts`/`render.ts`）、`5633086`（关卡数据：`levels-ch2.ts`）、`873cbbe`（2-22/2-23 保真度微调）。未改共享文件与依赖。
- 引擎 v2 新增机制（`c16e604`）：
  - `RedRopeDef` 增 `activeFrom`/`activeUntil` 阶段红绳（嘟嘟拉/收，按 `physicsTime` 生效窗口重建碰撞与绘制）。
  - `MouthMotionDef`：`supportRedRopes` 团仔坐红绳滑索、`waterFloat` 水中上浮、`floorY` 平台停住。
  - `LogDef` 动态圆木盘：吊绳、浮水 `buoyant`、`balloonable`、与糖果/叶片/`discs`/`movers` 碰撞、年轮木纹原创渲染；`BalloonDef` 增 `attach:'log'`/`targetLog` 实现气球吊圆木盘。
  - `LevelDef.inventoryBalloons`（99=∞）与 `balloonHints` 白色虚线圈，复用 HUD 气球按钮（点击武装→点糖/可挂圆木盘，1-7 备用气球逻辑保留）；四叶草 HUD 统计「四叶草 x/y」。
  - `extraCandies`/`inventoryCandies`（99=∞）/`candySpawn` + 空白点击投放额外糖果（2-22）；`patrols` 白色螺旋桨飞怪沿折线巡逻（仅渲染 + 白色虚线路径）；`movers` 白色圆头螺旋桨升降圆木台（实心圆碰撞）。
  - `SolutionAction` 增 `useBalloon(target)`/`dropCandy`；`HintSnapshot` 增 `redRopes/active`、`mouth`、`clovers`、`logs`、`extraCandies`、`inventoryBalloons`、`balloonArmed`、`movers` 等。
- 坐标映射：`levels-ch2.ts` 按 `analysis/reference/ch2/CHAPTER2-NOTES.md` 480×768 手机坐标 `W(px,py)=(359+1.172px, 1.172py)` 映射到 1280×900 舞台；逐关加入原版岩台/红绳+嘟嘟/圆木盘/气球/水域/四叶草/蓝壶/升降台/多糖果。
- 关卡清单与玩法覆盖：
  - 2-1 红绳滑轨；2-2 上下红绳接力；2-3 自带红气球+斜红绳；2-4 团仔坐红绳换层；2-5 团仔滑索+Roto 巡逻；2-6 圆木盘+库存气球+蓝壶+四叶草+红绳；2-7 双蓝壶+红气球+库存气球；2-8 双钉双绳+气球+虚线圈。
  - 2-9 浮台+蓝壶+气球+虚线圈；2-10 团仔滑索+四叶草+虚线圈；2-11 三嘟嘟红绳网；2-12 自带气球+四斜坡+四叶草+4 虚线圈；2-13 双圆木盘各挂气球+双竖红绳；2-14 水域+团仔水浮+三底绳；2-15 水域+双蓝壶+浮水+Roto 巡逻+气球；2-16 水域+三绳+蓝壶+水下四叶草。
  - 2-17 圆木盘+V 形红绳+弧岩；2-18 斜红绳+气球；2-19 水域+4 个浮水圆木盘+红绳+四叶草+团仔水浮；2-20 3 个气球吊糖+V 双红绳；2-21 自带气球+两圆木盘+竖岩柱+碗槽+两侧红绳+库存气球；2-22 多糖果投放+左侧浮岩+顶部绳链+右壁三嘟嘟；2-23 升降吊台+双圆木盘+三角岩+斜红绳+气球；2-24 长红绳近似+蓝壶+虚线圈+库存气球。
- 保真度微调（`873cbbe`）：2-22 三星恢复原版 `W(50,265)/W(290,465)/W(50,610)`（世界约 (418,311)/(699,545)/(418,715)），补左侧浮岩与碗槽导流、顶部绳链/三嘟嘟/多糖果；2-23 三星恢复原版 `W(160,400)/W(360,460)/W(150,505)`、团仔 `W(245,600)`（`mouthRadius:80`）、mover 行程 `W(245,115→285)`，补双圆木盘/三角岩/长斜红绳；2-22/2-23 单关与全 24 关复验通过。
- 净室说明：所有岩台、圆木盘、水纹、气球、红绳、四叶草、巡逻飞怪、升降台均为程序化原创矢量，未复制原版素材、角色或文案。
- 验证结果、已知偏差与发布记录见 `REVIEW.md` 第 20 轮。

## 第 21 轮 第二章 v3 保真收尾（2026-12-31，WorkBuddy 实现 / ZCode 独立验收）

- 范围：在 v2 机制引擎（未改动 `CandyRope.ts`/`render.ts`/`levels.ts`）基础上，仅改 `levels-ch2.ts`（commit `6358c63`，+73/-58），恢复 7 关原版布局与机关方向：
  - **2-24**：左上木桩 `W(175,105)` 挂糖 `W(175,220)`；右上浮岩 `W(430,120)`；左下岩石 `W(95,600)` 与两个 Dudu `W(80,575)`/`W(140,640)`；主长斜红绳 `W(110,615)→W(430,120)`（`activeFrom 0.9`）及底部短装饰绳；团仔 `W(335,440)` 位于右平台 `W(290,470)-(440,470)`；喷壶 `W(340,550)`，`dir≈(-0.25,-0.97)`；原版三星 `W(95,480)/W(395,460)/W(330,255)`；气球提示 `W(220,625)`，`inventoryBalloons 99`。
  - **2-6**：红绳 `W(30,300)→W(415,455)`，Dudu `W(415,465)`；原木盘 `(65,175)/(77,283)` 吊在 `W(65,65)`；右侧喷壶 `(420,375)`；四叶草 `(420,240)`；`inventoryBalloons 2`；团仔 `(165,505)`。
  - **2-9**：右上 Dudu `W(350,120)`→左下 `W(130,360)` 红绳；4 块斜岩石；中央平台+喷壶 `W(250,345)`；糖 `W(245,265)` 挂在 `W(245,125)`；原版三星 `(160,270)/(325,265)/(245,420)`；团仔 `(235,640)`；气球提示 `(215,530)/(280,530)`；`inventoryBalloons 1`。
  - **2-16**：移除 v2 新增左墙；水面 `y≈525`；完整红绳 `W(55,330)→W(400,290)`；糖 `W(240,275)` 三绳挂 `(345,140)/(185,380)/(355,370)`；团仔右平台 `(420,430)`；水下四叶草 `(155,655)`、喷壶 `(280,620)`、水下星 `(400,580)`；空气星 `(120,285)/(55,480)`。
  - **2-19**：恢复中层平台木桩 `(215,362)/(320,362)`；4 个原木盘 `(195,225)/(285,265)` 吊顶桩 `(200,100)/(290,95)`，`(210,455)/(300,455)` 吊中桩；糖 `(250,320)` 挂自 `(290,95)`；左侧 Dudu 红绳 `(50,480)→(450,455)`；四叶草 `(395,230)`；原版三星 `(200,310)/(245,520)/(310,600)`；团仔 `(175,600)` `waterFloat`；水面 `y≈635`；`inventoryBalloons 99`。
  - **2-11**：三个 Dudu + 两木桩；三条原版方向红绳（左 Dudu—顶桩、右 Dudu—顶桩、下 Dudu—顶桩）；多糖果绳；`inventoryBalloons 99`；演示沿下 Dudu→顶桩红绳滑下收 3 星。
  - **2-21**：两列竖直岩柱 `W(195,390)→(195,565)` 与 `W(282,395)→(282,565)`；保留木盘、顶部气球糖、侧红绳、碗、提示圈、`inventoryBalloons 99`。
- 近似/折中清单（与 v2 不同处，诚实记录）：
  - 2-16 保留辅助下层红绳并延伸到屏幕外 `W(-120,485)→W(420,560)`，右下平台视觉段 `collide:false`，喷壶 `5200×0.7s`；画面会多一条横穿下半屏的红线（手机竖屏截图可见）。
  - 2-19 中层平台 `collide:false`，左下木盘固定 `r19`，`waterDrag 3`、`waterBuoyancy 3800`。
  - 2-24 右平台左段仅视觉；长斜红绳 `activeFrom 0.9`；`airDamping 0.05`、`balloonLift 20000`；喷壶方向 `(-0.25,-0.97)` 为近似；演示顺序 `cut→useBalloon→长红绳生效→blower→mouth`。
  - 2-21 岩柱止于 `y≈565` 而非 `~590`，因为 590 会在碗口夹住糖果。
  - 2-9 喷壶缩短为 `0.12s×2200`，演示气球沿斜红绳，`x>683` 时破掉让糖果落下收底星。
  - 2-6 左墙 `-10→-30`、斜坡 `[[-50,322],[170,530]]` 以避免绳端 V 形夹住糖果。
- 其余未改关卡沿用第 20 轮偏差说明；v3 未改引擎。验证与发布记录见 `REVIEW.md` 第 21 轮。


## 第 22 轮 首次进入关卡美术资源加载与弱网 fallback 修复（2026-12-31，ZCode）

- 用户反馈「怎么我刚进入游戏是这样」并附手机截图：第 1 章 1-11 显示旧程序化背景（无 bg-slope 的云朵草坡树屋）与旧程序化团仔（暴眼大嘴青蛙脸）、绿色竖茎等 fallback，而不是已选定的绘本风美术。说明进入关卡时图片资源尚未加载完成或请求失败，渲染回退到程序化绘制且没有加载中提示。
- 根因：`render.ts` 模块加载时无条件 `new Image()` 并设 `src` 预加载全部 17 张图片（约 3.12MB：bg 232KB + 6 张团仔表情约 1.3MB + 7 张设施约 1.35MB + 星/糖/轨道虫），弱网/中国移动网络访问 GitHub Pages 时图片晚到或超时失败；同时游戏在开场 `intro` 阶段不等待资源、也无失败重试和加载中界面，用户点开始后会直接看到旧程序化 fallback。另外 `src` 一次性触发全部下载，首屏无关素材挤占带宽。
- 修复（仅 `render.ts` + `CandyRope.ts`，未改共享文件/关卡/物理/关卡数值）：
  - `render.ts` 增加懒加载 + 失败重试：`LazyImage` 记录 `started/retries/failed`，首次需要时才发起请求，`onerror` 最多重试 3 次（350/700/1050ms 退避，并加 `?retry=N` 避免命中坏缓存）；`getArt`/`getFacility` 按需触发。
  - 每关只预加载必需资源：`preloadLevelArt(def)` / `isLevelArtSettled(def)` / `levelArtProgress(def)` 依据关卡 def 计算（背景、mascotIdle、星、糖，加上本关实际用到的 leafTex/leafWall、plank/plankRed、balloon、disc、blower、trackBug）；1-11 首屏从 17 张 3.12MB 降到 5 张约 0.77MB。其余表情/设施在首次绘制时懒加载，未到位时仍按原有逻辑回退到已加载的表情或程序化绘制。
  - `CanvasRenderer.draw` 增加加载中画面 `drawLoadingScreen(progress)`（天空/草坡渐变 + 圆角卡片 + 旋转圆环 + 进度条 + “美术资源加载中…”），当 `phase === 'intro'` 且本关资源未 settled 且未超时时只画加载画面。
  - `CandyRope` 在 `loadLevel` 调 `preloadLevelArt(def)` 并重置加载计时；`update` 在 `intro` 且资源未 settled 时暂停开场倒计时与物理（`loadingWait < 30s`），保持加载画面并返回；超过 30s 置 `loadingTimedOut` 放行旧 fallback，保证离线也能玩；`DrawState` 增 `loadingTimedOut` 并在 `syncView` 同步。
- 验证（ZCode，本地 dev :5173，CDP；截图存 `analysis/verify/loading-gate*/`，本地不提交）：
  - [x] 弱网模拟（`.zcode/tmp/verify-loading-gate.mjs`，CDP Fetch 拦截图片请求延迟 6s）：第 1 章 1-11 在资源未到位时点开始，500ms 截图 `1-11-loading-early.png` 为加载中卡片（`phase=intro`、`time=0`，无旧 fallback），资源到达后 intro 结束进入 playing，截图 `1-11-loaded-playing.png` 为正常 bg-slope 草坡 + 新团仔 + 星星/糖果；`problems=[]`。
  - [x] 全部图片失败模拟（`.zcode/tmp/verify-loading-fail.mjs`，Fetch.failRequest）：重试耗尽后不卡死，进入 playing 并走旧 fallback（截图 `fail-loaded-playing.png`）。
  - [x] 既有 1-16/1-17/1-19/1-24 三视口验证（`.zcode/tmp/verify-blower-art.mjs`）仍全部 playing、`problems=[]`，懒加载未破坏原有表现。
  - [x] 构建与门禁：见 `REVIEW.md` 第 22 轮。


## 第 23 轮 喷壶按原版风格重做：非拟人蓝色吹风壶（2026-12-31，ZCode 生成资产/接入/验证）

- 用户反馈：「我就想要原版游戏风格的喷壶就行，不要做成拟人风格的，太花哨了」并附原版截图（蓝色圆形吹风壶：无五官、同心圆壶身/通气孔、短粗壶嘴、深蓝粗描边，置于深绿叶托座上）。第 18/19 轮带眼睛/腮红/微笑/小脚的拟人精灵作废。
- 新资产覆盖 `assets/facility-blower.png`（512×512 RGBA，194,204 字节，透明底，bbox (23,49)-(488,462)）：非拟人蓝色吹风壶——圆滚滚蓝色壶身（中心浅蓝→外圈宝蓝的同心圆层次）、下部一圈 6 个深蓝小通气圆孔、右侧水平短粗喇叭形喷气嘴（加厚圆环出风口）、顶部小圆形凸起盖帽；深蓝粗描边、简洁赛璐璐蓝渐变与少量高光，无眼睛/嘴巴/腮红/手脚/花纹/文字/水印。
- 来源：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief（`.zcode/tmp/prompt-blower-r23.md`）生成 2 个非拟人候选（无 `--image` 参考图；未用原版截图垫图/描摹）：`r23/blower-try5.png`（风囊喷壶，taskId `mmt_01MB68T9VDZZ87W71WBRN8CRRA`，4.06 Credits）与 `r23/blower-try6.png`（圆球喷壶，taskId `mmt_01MB68VNGK87JSD5NG2Z1X6KYM`，4.06 Credits），合计 8.12 Credits；候选/预览 `analysis/art-wb-blower/r23/`（gitignored，不提交）。PIL `key_white_flex` 白底 flood-fill 抠除 + 软边 + 预乘 LANCZOS 居中缩放 512×512（`.zcode/tmp/process-blower-r23.py`）。选型 try5：同心圆壶身+通气孔+水平短嘴与所要求原版风格一致、无拟人五官、轮廓干净；筛选结论 PASS（无文字/水印/Logo/版权形象，未复制原版素材）。
- 接入：沿用 `render.ts` 第 18 轮 `FACILITY_URLS.blower` + `drawBlowers` 精灵路径（`flip = b.dirX < 0 ? -1 : 1`、倾斜限 ±0.62 rad、`size = r * 3.4`、锚点 `(-0.5, -0.55)`、程序化 fallback）；无代码改动，未改关卡几何/碰撞/数值/风道逻辑。
- 验证（ZCode，本地 dev :5173（经 localhost 访问），CDP `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：手机 390×844 1-17/1-16/1-19/1-24、手机 844×390 1-17、桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24；`facility-blower.png` 304 加载，`problems=[]`；非拟人新壶在水平对吹/斜向/半径 30 小壶上均与叶片托座、气流方向一致，无裁切/无破图。检查与发布结果见 `REVIEW.md` 第 23 轮。


## 第 24 轮 1-6 气球运动轨迹按原版通关录屏重做（2026-12-31，ZCode）

- 用户反馈：「割绳子2关卡，1-6的气球运动轨迹，和原版游戏的通关录屏差异太大了」并附原版通关录屏截图（左/右气球在两片暗叶外侧、中气球在夹口上方、糖果在夹口、两侧星带光效）。
- 原版实测（`analysis/reference/bili-ch1.mp4` 1-6 段 76–101.5s，成功尝试约 87.6s 切绳；抽帧 `analysis/verify/ref16-new/f_001..f_136.jpg`、时间线 `analysis/verify/ref16-new/ORIGINAL-1-6-TIMELINE.md`、红球逐帧像素测量，本地分析不提交）：切绳 ~1.0s 稳态（中球 ~(647,335) 悬夹口上方、外球被墙叶兜在叶外侧下方 (483,495)/(801,512)、糖果 (637,458)）；+1.75s 戳破右球后左球沿左墙叶外缘→顶叶左侧爬升（约 2.5s 到左上 (531,42)→(585,-7)），中球被顶叶下沿钉在 (~645,268)，糖果被左绳拉过左墙叶顶收左星 (546,331)（+3.25s）再沿顶叶左侧落到顶叶左尖收顶星 (645,125)（+6.75s，糖果约 (605,158)，采样距星 ~52px）；+8.4s 戳破左球后糖果挂在被顶叶钉住的中球绳上做单摆（左摆 (541,302)→下摆 (612,402)→右摆 (714,355) 收右星 (736,334)，+9.75s）；+11.2s 戳破中球后从 (~605,385) 落碗叶 (688,818) 弹滚进嘴 (840,816)，+13.4s 过关 3★。
- 机制/引擎改动（`CandyRope.ts`，默认值保持旧行为，不影响其它关）：
  - `LeafDef.centerline?: boolean`：`wall` 叶可把 `points` 作为胶囊中轴线两端点、`thickness` 为直径（不再沿 `side` 水平挤出）；`levelCameraBounds` 同步跳过 centerline 的水平偏移；`render.ts` `drawLeaf` 新增 `kind==='wall' && centerline` 分支，按中轴线旋转绘制圆头藤叶柱（`leafWall` 精灵 / 渐变+叶脉 fallback，外侧叶缘高光）。
  - `LevelDef.balloonDamping?: number`：动态气球空气阻尼（1/s，默认 0.12 与原常量一致；1-6 用于放慢爬叶/单摆速度）。
- 1-6 关卡数据（`levels.ts`）：
  - 初始 3 气球/糖果/底绳/星/嘴坐标与 1:1 布局不变；气球绳 165/124/165 → 160/124/156（左球绳变短使左球在顶叶左上停在画内 (~577,-4)，与原版 (~585,-7) 一致）。
  - 夹口两片暗叶由旧竖直 `wall`（侧向挤出）改为 2+2 条 `centerline` 胶囊以拟合 L06 暗叶轮廓（上端朝外、下端朝内）：左 `(534,436)-(582,495) r 29.5` + `(561,452)-(564,467) r 41`；右 `(768,437)-(738,486) r 25.5` + `(726,445)-(713,508) r 22.5`；外球因此被兜在叶外侧下方而不会越顶。
  - 顶叶 `collide:false → true`（对糖果与气球均实体，糖果经左尖端落上叶面）；同时 `thickness: 24 → 56`（顶边保持 L06 1:1，仅向下加厚——L06 原图暗叶视觉厚度约 50px）：中球被顶叶下沿钉在 (~638,267)（原版 ~(645,268)），也为糖果在叶顶/左尖提供支撑。
  - 气球参数：`balloonLift: 950 → 3000`、`balloonMass: 0.3 → 1`、新增 `balloonDamping: 9`；`starRadius: 105 → 68`（原版拾取半径量级，空载 5s 仍 0/3，不自动吃星）。
  - 提示文案改为新分段解法；`LEVEL_SOLUTIONS['1-6']` 重写：`cut rope0 → waitFor 稳态(balloons[1].y<=365 && balloons[0].x<=505 && balloons[2].x>=790 && candy.y<=510) → wait 0.5 → popBalloon 2 → waitFor 右星[1]+顶星[0] 已收 → wait 0.5 → popBalloon 0 → waitFor 右星[2] 已收 → waitFor 回摆(右星已收 && candy.x∈[560,660] && vx>=0 && y>=300) → popBalloon 1 → wait 3`。
- 1-7 未改（仍走旧 `wall` 竖直挤出与 `balloonCollideLeaves:false`）；1-8/1-14/1-15 等其它气球关参数不变。
- 已知偏差：节奏比原版快约 3s（10.3~10.9s 对 13.4s：破左提前到 ~7.3s、落碗滚嘴 ~0.7s 对原版 ~2.2s）；单摆中中球会被拉离顶叶几像素到 (621..646,267..299)（原版基本不动）；左球爬升中段糖果 x 比原版偏左 ~20px；左球停在 y≈-4 时桌面横屏顶边轻微裁到气球上缘、手机竖屏在 HUD 下方可见。详见 `REVIEW.md` 第 24 轮。


## 第 25 轮 1-5 开场手势引导与提示卡排版修复（2027-01-01，ZCode）

- 用户反馈：「1-5，这里最好用个手势指向气球引导点击气球，另外，这里的提示文案没显示好，有点偏」+ 手机竖屏 390×844 开场截图（复刻 1-5 卡片被左裁、文案偏左、无手势）。
- 问题定位：
  1. 手势引导只在 `playing` 阶段显示（`updateTutorial`/`syncView`/`draw` 均限定 phase==='playing'），开场 `intro`（1s）只显示提示卡，玩家点开始后在提示卡阶段看不到指向目标的手势。
  2. `render.ts` `drawBanner` 固定以世界坐标 `STAGE_WIDTH/2 = 640` 居中：竖屏可见窗口 `viewX..viewX+viewW`（如 1-5 为 404..1004，中心 704）时开场卡整体左偏 64 世界px，左侧被裁、文案显得偏；长提示用 `fillText(..., maxWidth)` 横向压缩，错过换行。
- 改动（`CandyRope.ts`、`render.ts`，仅渲染/引导层，不改物理/判定/关卡数据）：
  - `CandyRope.ts`：`updateTutorial` 允许 `phase==='intro'` 激活并生成引导（`playing` 仍按 `tutorialStartAt/tutorialUntil`）；`syncView` 的 `tutorialVisible` 允许 `intro` 显示 `tutorialGuide/tutorialLabel`。
  - `render.ts`：`draw()` 在 `intro` 也绘制 `tutorialGuide`（提示卡阶段即显示手形/划绳引导 + 标签；演示/提示按钮模式下仍隐藏）；`drawTutorialCaption` 钳制改用 `layout` 可见窗口；`drawBanner` 按 `layout` 可见窗口水平居中（`viewX + viewW/2`），开场副文案新增 `wrapText` 逐字自动换行并按行数自适应卡片高度；开场卡根据手势位置避让（竖屏：手势在上半区→卡片放 0.78 高度、否则 0.24；横屏：手势 y<340→440、否则 140；无手势时竖屏居中/横屏 300）；win/fail 横幅同步按可见窗口居中（竖屏 `viewY + viewH/2`，横屏 y=500），宽度受可见宽度约束。
- 覆盖效果：1-5 竖屏开场提示卡居中、单行文案居中完整显示，手势在气球的指引在开场即出现（标签「点按气球」）；进入 playing 后手势持续到点破气球；1-1（划绳）、1-10（点 Roto）开场也带手势；1-6 长提示自动换行为 4 行居中；1-7（备用气球未就绪）/1-8（无教程）开场卡居中无手势；win 横幅竖屏居中。



## 第 26 轮 2-21 按攻略录屏重做（2027-01-01，ZCode）

- 依据：用户提供攻略录屏 `BV17u411T7vP` 第 4P（第 2 章神秘关）2-21 段；抽帧分析见 `analysis/reference/guide/full/p04-2-21-trace.jpg`、`2-21-events.jpg`、`p04-t28.8..33.0`（本地分析产物，不提交）。原版机制：初始气球+糖果总成被木盘牵带向左漂到左壁旁 → 戳破初始气球，糖果落到左红绳向左滑收左星、从左端嘟嘟掉入碗底滚到中部 → 在底部用库存气球挂糖，竖直穿过两根石柱收中星 → 气球顶到上方斜板下沿向右滑 → 戳破气球，糖果落到右红绳向右滑收右星、从右端掉进团仔嘴。
- 关卡数据（`levels-ch2.ts` 2-21）：重写 candy(640,307)、初始气球(635,203,lift 6333)、三星 (466,499)/(636,413)/(813,498)、嘴(820,778,r70)、starRadius 52、airDamping 0.45、leafFriction 5.0、balloonLift 6700、initialVelocity(-35,34)、inventoryBalloons 99、balloonHints(636,658)；顶部斜板叶 [[550,88],[745,71]] 厚 62；两根装饰石柱 (582,366)-(589,568)/(697,362)-(700,568) 厚 22（collide:false）；碗叶谷底移到 x≈630；左红绳 (436,536)-(565,506) friction 3.5，右红绳 (701,500)-(852,533) friction 7 + collideUntil 0.8；木盘改固定视觉 (514,473)/(757,478) r40，candyRope 200/207。
- 引擎最小扩展（全部可选，缺省保持旧行为）：`LevelDef.initialVelocity`（载入时给糖果与非锚定气球初速度）；`BalloonDef.lift`（单球升力覆盖 `BalloonRuntime.lift`）；`LogDef.collide`（false 时跳过与糖果/额外糖果碰撞）；`LogDef.candyRope`（渲染糖果-木盘吊绳）；`RedRopeDef.friction`（替代原固定 0.04 滑绳摩擦）；`RedRopeDef.collideUntil`（碰撞段按比例截短，绘制仍画整条）；`render.ts` `LogRuntime.candyRopeLen` + `drawLogs` 画吊绳。
- 解法 `LEVEL_SOLUTIONS['2-21']`：waitFor candy.x<=570 → wait 0.4 → popBalloon 0 → waitFor 左星 → waitFor 碗底 (x 580..670,y>730,|vx|<30) → useBalloon candy → waitFor 中星 → waitFor candy.x>=705 && y<=380 → popBalloon 1 → waitFor 右星 → wait 3.5；hint/note 同步为实际流程。
- 吊绳绘制由 `render.ts` 控制：仅当开场气球（balloons[0]）仍存活时在木盘与糖果间画吊绳，气球破后隐藏，避免糖果落碗/托举阶段拖出跨屏长线。
- 验证与已知偏差见 `REVIEW.md` 第 26 轮。


## 第 27 轮 草块/叶片障碍物美术优化（2027-01-01，ZCode 生成资产/绘制改写/验证）

- 用户反馈：「这个草块障碍物的美术在优化下，我希望能有原版的草块这种风格质感」（附 1-5 拱形草叶截图；原版草块为圆润厚重深绿色、带鳞片/蜂窝叶格与柔和体积高光的叶块）。原绘制为折线多边形薄片 + 写实水彩叶脉贴图 + 白色露珠/光点，观感偏硬偏花。
- 新纹理资产覆盖 `assets/facility-leaf.jpg`（1024×1024 JPEG，193,079 字节）：深翡翠绿底 + 圆润六边形/鳞片状叶格细胞（每格带柔和明暗、细叶脉与少量浅黄绿高光），手绘/卡通游戏质感，无文字/水印/Logo。
- 来源：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief（`.zcode/tmp/prompt-leaf-r27.md`，无 `--image` 参考图/垫图）生成 2 个候选：`leaf-tex-try1.png`（鳞片/蜂窝叶格，taskId `mmt_01MB7JCEF91K827ZHM5F120YPK`，4.06 Credits）与 `leaf-tex-try2.png`（圆叶瓣，taskId `mmt_01MB7JE2V4DP7W1NC6ACPR35NT`，4.06 Credits），合计 8.12 Credits；候选 `analysis/art-wb-leaf/`（gitignored，不提交）。PIL LANCZOS 缩放 1024 + JPEG q88 optimize（与旧纹理同规格）。选型 try1（更接近草块鳞片叶格质感）；筛选结论 PASS。
- `render.ts` 改写（仅视觉，不改碰撞 points/thicknessProfile/关卡判定）：
  - 新增 `smoothLeafPoints()`（Catmull-Rom 采样）平滑叶缘，去除 1-5 等长叶的折线折角；
  - `drawLeaf` 非 wall 分支重写：平滑上下叶缘 + 圆头端帽 + 下缘扇贝/叶瓣起伏；深绿体积渐变（顶部嫩绿受光→翡翠→深绿）；裁剪叠加鳞片叶格纹理（alpha 0.86）+ 明暗罩层；顶部圆润双层受光高光；深绿粗描边；移除旧叶脉线/露珠/白点/高光小点；旧纹理未加载时保持平滑渐变 fallback；
  - `kind: 'wall'`（竖直/斜叶墙）保持原精灵绘制未改。
- 验证（本地 dev :5173（localhost），CDP `.zcode/tmp/verify-leaf-r27.mjs`，截图 `analysis/verify/leaf-art/` 本地不提交）：手机 390×844 1-5/1-1/1-3/1-6、桌面 1280×720 landscape 1-5/1-6/1-16；`facility-leaf.jpg` 加载成功、`problems=[]`；1-5 拱形草块变为圆润厚重深绿草块，鳞片叶格纹理清晰、顶部高光/底部深绿体积自然，小叶片（1-1）与 1-6 叶碗同步生效；检查与发布结果见 `REVIEW.md` 第 27 轮。


## 第 28 轮 1-5 原版月牙草叶滑球与手势引导复刻（2027-01-01，ZCode）

- 依据：用户提供原版 1-5 两张实机截图 + 攻略录屏 `BV17u411T7vP` 01:31 画面，要求「气球会在漂浮过程中碰到草块时沿着移动，会有手势引导点击气球，而不是通过文案来描述引导玩家点击」。本地测量帧 `analysis/reference/guide/full/p01-1-5*.jpg`（攻略 p01 约 89.5–98s；坐标映射 `x=359+1.4724*nx`、`y=1.4724*ny-173.7`；分析产物 gitignored，不提交）。
- 原版机制摘要：初态气球 `(754,450)` 吊糖 `(753,575)`、绳长约 125；气球上浮触到月牙草叶底缘后贴着叶底向左上滑动 `(715,277)→(681,250)→(648,231)→(614,217)`，停稳在拱顶左侧约 `(585,213)`、糖约 `(593,340)`；手形光标在停稳后指向气球引导点破；戳破后糖下落 `x≈600–620` 依次穿过三星 `(589,429)/(672,508)/(588,587)` 进团仔嘴 3★。
- 关卡数据（`levels.ts` 1-5）：
  - `candy (753,575)`、`balloons[{x:754,y:450,radius:36,attach:'candy',rope:125}]`、`balloonLift:7000`、`balloonLeafFriction:4.0`、`starRadius:74`；
  - 月牙草叶 17 点顶缘 `(486,209)→(517,177)→(546,159)→(575,147)→(590,143)→(605,140)→(634,133)→(693,137)→(752,152)→(811,181)→(840,208)→(872,255)`，`thicknessProfile [2,23,34,41,40,41,47,57,69,82,97,116,140,155,131,92,45]`（左薄右厚）；下方碗叶保持原样；
  - `tutorials: [{ id:'balloon', kind:'tap', balloon:0, label:'', waitFor: 气球 x≤610 且 |vx|<30、|vy|<30 }]`：开场/上浮/贴叶滑动阶段不显示手势，气球滑到左侧拱顶停稳后才出现指向气球的手形引导并随球移动；移除第 25 轮的「点按气球」文字标签；
  - `hint` 改为不描述点击方式的关卡目标提示；`LEVEL_SOLUTIONS['1-5']` 改为等气球贴叶滑到左侧停稳、糖果右摆时再 `popBalloon 0`。
- 引擎最小扩展（全部可选，缺省保持旧行为）：
  - `LeafDef.thicknessProfile?`（逐顶点实际叶厚，与 `points` 等长）；
  - `LevelDef.balloonLeafFriction?`（气球贴草叶时的切向速度阻尼 `k=1-exp(-f*h)`）；
  - `TutorialDef.waitFor?`（可选 hint 条件表达式；`CandyRope.ts updateTutorial` 仅在该条件满足后激活手势，缺省行为不变）；
  - `CandyRope.ts`：profile 草叶碰撞用沿顶缘/底缘折线的细胶囊（`r=1`）+ 端帽近似真实轮廓，避免大半径胶囊在斜边外鼓；`collideBalloonGeometry(b,h)` 增加步长参数供切向摩擦使用；相机 bounds 取 `max(thickness, max(thicknessProfile))`；
  - `render.ts`：`drawLeaf` 支持按 `thicknessProfile` 变厚度绘制月牙叶（与并行第 27 轮草块美术优化的平滑叶缘/鳞片纹理渲染合并，碰撞 points 不变）。
- 验证结果、已知偏差与发布记录见 `REVIEW.md` 第 28 轮。

## 第 29 轮 1-6 顶部气球被 UI 遮挡无法点破修复（2027-01-01，ZCode）

- 反馈与复现：用户附图 612×887（1-6 左气球飞到顶部红框贴着 UI）反馈「1-6，气球移动到上方时会被ui挡住，点击时没法点破气球」。CDP 实测 1-6 破右球后左气球停在世界约 (580,-5)：390×844 屏幕 (93.7,95.3) 被 HUD(58..102) 遮上半；612×887 屏幕 y=-67.7 完全在视口上方无法点击；844×390 屏幕 (403.9,85.8) 位于 HUD(56..100) 背后。根因：`levelCameraBounds` 只取到顶星/顶叶 minY≈91，未含左气球飞到世界顶部上方的活动范围；`computeLayout` 竖屏/横屏均未给顶部 HUD+顶栏预留安全区。
- 实现（仅 `CandyRope.ts`、`render.ts`，不改关卡数据/物理/碰撞/绘制/音频/共享文件）：
  - `CandyRope.ts`：新增 `UI_TOP_INSET_16 = 120` CSS px；`levelCameraBounds` 对 1-6 额外 `add(584,-6,60)` 纳入左气球顶部停留范围；`loadLevel` 调用 `renderer.setLevelBounds(levelCameraBounds(def), def.code === '1-6' ? UI_TOP_INSET_16 : 0)`。
  - `render.ts`：`computeLayout(width,height,bounds?,forceLandscape=false,uiTop=0)` 新增可选顶部安全区（默认 0，其它关卡布局完全不变）。竖屏：`safeTop=clamp(uiTop,0,height*0.45)`、`availH=height-safeTop`、按 `aspect=width/availH` 重新取景，`originY=safeTop+(availH-viewH*scale)/2-viewY*scale`；横屏 contain：`topInset=max(topInset, min(uiTop, height-bottomInset-120))`。`CanvasRenderer` 保存 `uiTopInset` 并在 `setLevelBounds`/`setForceLandscape`/`resize` 复用。
- 验证：真实触摸全流程（切底绳→点破右球→等左球升顶→点破左球→点破中球）在 390×844、612×887、844×390 三视口均 3★ 500 winOverlay，顶部左球位置均在 HUD 下方且直接命中 canvas；截图/日志在 `analysis/verify/1-6-top-ui/`（本地不提交）。检查与发布记录见 `REVIEW.md` 第 29 轮。

## 第 30 轮 1-5 手机点击气球不破修复（2027-01-01，ZCode）

- 反馈与诊断：用户「手机上我点击气球怎么没破，1-5」。CDP 诊断（`.zcode/tmp/diag-1-5-tap.mjs`，390×844 DPR1/DPR3）发现：点在气球中心时，intro 开场、贴叶滑动中、停稳后带手势、DPR3 场景均能正常点破；但点在教程引导手形的掌心（气球中心下方约 (+30,+75) 世界单位，距中心约 81）时 `aliveAfter=true` 点不破——`handleTap` 气球命中半径只有 `radius+18 = 54` 世界单位，而 `drawTutorialTap` 手形从指尖向下覆盖到气球中心下方约 130 世界单位（掌心中心约 +65~80），玩家点手形/气球偏下区域会落空。
- 实现（仅 `CandyRope.ts` handleTap，不改关卡数据/物理/碰撞/绘制）：
  - 气球命中从倒序取第一个改为**取最近存活气球**；
  - 1-5 单气球关卡命中 padding 由 18 提高到 48（`radius+48 = 84` 世界单位，覆盖手形掌心约 69~81 的距离，且手机手指略偏也能点破）；其它关卡保持 18，避免多气球/相邻目标误点；
  - 教程 `tap` 手势额外容错：`tutorialGuideView.kind === 'tap'` 且 `tutorialDef` 存在时，点在目标中心 `max(radius+64, 108)` 世界单位内即触发对应教程操作（`balloon` → 点破对应气球、`spare` → 挂备用气球、`roto` → 放下团仔），覆盖整个手形/目标圈。
- 验证与发布记录见 `REVIEW.md` 第 30 轮。

## 第 31 轮 1-6 顶部安全区背景无缝延伸（2027-01-01，ZCode）

- 用户反馈：手机竖屏 1-6 顶部 HUD 后方出现深灰绿色/叶片暗纹条带（红框标出），「上面这个灰色区域看着很出戏，不要有这种效果」。
- 原因：`UI_TOP_INSET_16=120` 为 1-6 左气球飞到世界顶部上方（约 y≈-6）时保留 HUD 下方可见/可点安全区，`computeLayout` 竖屏取景窗口从 screen y=120 开始（1-6 布局 viewY=-137.9、originY=209.6、scale=0.65，屏幕顶部 120px 无场景背景），该区域只显示 `paintBackground()` 的深绿叶片页底。
- 改动（`render.ts` `drawBackdrop` 竖屏分支，仅视觉，不改布局/安全区/关卡/物理/手势）：
  - 图片分支：计算画布顶端对应世界 y `topWorld = originY>0 ? -originY/scale : viewY`；背景图顶部对齐可见窗口时 `gapTop = dy - topWorld > 0.5`，取 `bgSlopeImage` 顶部 1px 边缘行按当前 cover 横向映射（`sx/sw`）向上拉伸铺满 `[viewX, topWorld, viewW, gapTop+0.5]`，再按原 cover 绘制主背景；天空/光晕连续延伸到 HUD 后方。
  - 图片未加载 fallback：先用渐变色顶部同色 `#8fd6ea` 补齐 `[viewX, topWorld, viewW, viewY-topWorld]`，再画原竖屏渐变。
- 验证与发布记录见 `REVIEW.md` 第 31 轮。

## 第 32 轮 关卡内「重新开始」按钮（2027-01-01，ZCode）

- 用户需求：「加一个重新开始的按钮，方便我多次调试同一个关卡。」
- 实现（`CandyRope.ts`、`style.css`，不改关卡数据/物理/共享文件）：
  - 左下 `.cr-props` 道具栏新增常驻按钮 `data-prop="restart"`：循环箭头图标 + 显示文案「重来」（aria-label/标题为「重新开始…」），与提示/演示/备用气球同款纸盒按钮风格（蓝/米色），移动端 ≥44×44 触控目标（实测 390×844 为 68×52，844×390 横排为 52.4×46）。
  - 点击处理 `onRestartBtnClick`：允许于 `playing` / `intro` / `winOverlay` / `failOverlay`（未暂停、未开选关）；调用 `stopDemo` → 重置 `time`/`particleCursor` → `ctx.setScore(0)` → `loadLevel(levelIndex, 1, { showIntro:false, keepRun:false })`：立即回到当前关初始状态（糖果/气球/绳/星/粒子/提示/尝试次数×5/场景收集/本轮得分全部重置，保留关卡选择与已保存的进度星数/最高分），跳过开场横幅，方便连续重试调试；演示中点按会先停止演示再重置。
  - `updatePropsUi` 按键管理按钮显示/禁用（ready/ended 隐藏，暂停/选关禁用），`dispose` 移除按钮监听。
- 验证与发布记录见 `REVIEW.md` 第 32 轮。

## 第 33 轮 统一关卡草块障碍物风格（2027-01-01，ZCode）

- 用户反馈（1-6 手机竖屏截图红框圈出顶部月牙草叶与下方两处草块）：「我希望关卡里面的草块障碍物都是统一风格的，现在关卡里面有两种风格的草块障碍物，看着不搭。你按照上面我圈中的那种风格统一草块」。
- 原因：第 27 轮把普通草块叶改为圆润厚实 + 鳞片叶格纹理（`facility-leaf.jpg`），但 `kind: 'wall'` 的草块（含 1-6 斜叶夹口 centerline、1-8 左右竖叶墙、2-21 装饰叶柱）仍走旧藤蔓贴图 `leafWall`（`facility-leaf-wall.png`），同屏出现两种草块画风。
- 实现（仅 `render.ts` 渲染层；不改关卡数据、碰撞点/厚度、物理、HUD）：
  - 新增 `traceLeafPod(ctx, straightHalf, r, lobes)`：圆头叶荚/叶柱轮廓，直段两侧带浅叶瓣起伏，两端半圆封口。
  - 新增 `drawLeafPod(ctx, cx, cy, angle, straightHalf, r, alpha, highlightSign)`：底部偏移投影 → 深绿体积渐变（`#8cd451→#54b23f→#2f8b32→#1c6128→#123f1e`）→ 裁切后平铺 `leafTex` 叶格纹理（alpha 0.86，瓦片宽 `max(48, r*1.9)`）→ 明暗渐变叠加 → 受光侧双高光 → `#184820` 5px 圆角粗描边。
  - `drawLeaf`：`kind==='wall'` 且 `centerline`（1-6 斜叶夹口、2-21 装饰叶柱）沿胶囊中轴线 `(p0+p1)/2`、`atan2(dy,dx)` 绘制叶荚，`straightHalf=len/2`、`r=thickness/2`；`kind==='wall'` 竖叶墙（1-8）以 `(x0+side*r, (yTop+yBot)/2)` 为中心、`Math.PI/2` 朝向、`straightHalf=max(0,(yBot-yTop)/2-r)` 绘制叶柱，保持原 `x0..x0+thickness`、`yTop..yBot` 视觉范围；非 wall 叶沿用第 27 轮/第 28 轮圆润厚草块绘制。
  - `drawLeaves` 调用简化为 `drawLeaf(ctx, leaves[i])`，移除未使用的 `index`/`seed`（strict `noUnusedParameters`）。
  - 碰撞与关卡数据不变：1-6 四处斜叶夹口、1-8 两处竖叶墙、2-21 两处装饰叶柱的 points/thickness/厚度配置原样保留，玩家碰撞/通关手感不受影响；`leafWall` 资源仍按 prereq 加载但不再绘制。
- 验证与发布记录见 `REVIEW.md` 第 33 轮。


## 第 34 轮 移除暂停功能（2027-01-01，ZCode）

- **用户反馈**：「不需要这个暂停功能」（暂停中面板 / 按 P 或 Esc 暂停 / 继续 / 再来一局）。
- **方案**（仅游戏目录内处理，不改共享外壳）：外壳的暂停入口统一隐藏并拦截触发，避免出现暂停面板：
  - `style.css`：`#app .gs-pause`（顶栏暂停按钮）与 `#app .gs-toast`（底部 P/Esc 提示）设为 `display: none !important`。
  - `CandyRope.ts`：构造时在 `window` 注册捕获阶段 `keydown`，非选关弹层打开时拦截 `KeyP` / `Escape` 并 `preventDefault + stopImmediatePropagation`；选关弹层打开时放行给 `onLevelsKeyDown` 正常关闭弹层。构造时在 `document` 注册捕获阶段 `visibilitychange`，`document.hidden` 时仍停止演示并阻止事件继续传播到外壳的自动暂停监听；`dispose()` 同步解绑。
  - `game.json`：`controls` 删除「P / Esc 暂停（触屏用屏幕暂停按钮）」。
  - 游戏内 `onPause/onResume` 保留为外壳接口兼容，但已无用户可达触发路径；不涉及关卡/物理数据。
- 验证与发布记录见 `REVIEW.md` 第 34 轮。


## 第 35 轮 道具按钮移至底部一行（2027-01-01，ZCode）

- **用户反馈**：「把这些按钮都放在底部一行，避免遮挡关卡内容」。
- **布局调整**（仅 `style.css`）：
  - `.cr-props` 由左下角竖排改为底部居中横排：`left: 50%` + `transform: translateX(-50%)`、`flex-direction: row`、`align-items: flex-end`、`justify-content: center`、`bottom: 10px`、`gap: 8px`、`max-width: calc(100cqw - 16px)`；基础、≤640 竖屏、短屏横屏（≤460 高且宽>461）、`?layout=landscape` 四套规则统一为底部居中一行（横屏保持紧凑 46/50px 高）。
  - 提示条 `.cr-hint-tip` 改为位于按钮行上方居中/各模式相应底部偏移（基础 76px、≤640 70px、短屏横屏 60px、layout=landscape 68px），避免与底部按钮重叠。
  - 按钮触控尺寸保持 ≥44×44（实测最小 52×46 / 54×52 / 58×50）；未改按钮文案、图标、功能与关卡/物理。
- 验证与发布记录见 `REVIEW.md` 第 35 轮。


## 第 36 轮 绳子美术纤细化（2027-01-01，ZCode）

- **用户反馈**：「绳子的美术做的再纤细些，参照原版游戏美术效果」。
- **原版实机参考**：`analysis/reference/final/L02.png`（1280×900）与 `analysis/reference/guide/r34-1-7/zoom-left.png`：原版绳是约 5px 视觉宽度的细棕绳（主体深棕、单侧极细浅棕高光、无粗描边和粗白虚线，绳结很小）；我方第 35 轮主绳 `width=8.5` + 描边 `+3.5`（视觉总宽约 12px）偏粗。
- **改动**（仅 `render.ts` 绘制层，未改 `CandyRope.ts` / `levels.ts` 或任何物理/碰撞/关卡数据）：
  - `ROPE_COLORS` 由 `#3c2a12/#b98a4c/#8f6533/#f2d9a4` 调整为更贴近原版细棕绳的暖棕 `#2f2010/#6b4a2a/#4e3520/#b78b52`；
  - `drawRopes`：主绳 `width = 4.2 - 1.2 * stretch`（原 `8.5 - 2.4 * stretch`），描边 `+1.5`（原 `+3.5`，视觉总宽约 5.7px），拉伸光晕收窄为 `width+4`；取消原移动深色虚线，保留单侧细暗部 `width*0.32` 与细高光 `width*0.26`；锚点侧绳结半径 `5.2/3.3/1.2 → 3.6/2.4/0.85`，`knotD` 上限 `20 → 14`；
  - `drawSimpleRope`（木板吊绳、锚定气球、木墩/糖果吊绳）：描边/主体 `10/6.5 → 5.6/4.1`，2px 粗白虚线改为 1.1px 单侧柔和高光；气球连木墩/糖果的自定义 `7/4` 粗线统一改走 `drawSimpleRope`；
  - `drawRemnants`：残段描边/主体 `13.5/9.5 → 5.8/4.1`，高光 `3 → 1.1`，断口绳结 `6.2 → 4.2`；
  - `drawRedRopes`（第 2 章红绳）：阴影/主体/高光 `13/9/3 → 7.4/5.4/1.7`。
- 验证与发布记录见 `REVIEW.md` 第 36 轮。


## 第 37 轮 1-7 原版复刻：双叶墙 + 8 气球 + 平衡木板（2027-01-01，ZCode）

- 依据：用户附当前复刻 1-7（备用气球/弯叶）与原版截图（两侧竖叶墙各 4 只红气球、橙木色平衡木板托糖、底部碗叶+团仔）反馈「1-7原版游戏是这个样子，你参考录制视频继续复刻」。原版攻略录屏 `analysis/reference/guide/p01.mp4` 136.5–153.0s（4fps 帧 `analysis/reference/guide/r34-1-7/hi/h_001..068.png`，`t=136.5+(i-1)/4`；初始 h_006 137.75s，破右上 h_007 138.0s，破左上 h_024 142.25s，破左二 h_029 143.5s，破右二 h_040 146.25s，破右三 h_042 146.75s，破右四 h_054 149.75s，木板下摆/糖果下落 h_056 150.25s、h_058 150.75s、h_062 151.75s，约 152.0s 过关；1-8 从 157.5s 开始）。分析产物在 `analysis/` 本地不提交。
- 坐标映射（原版录屏像素→游戏世界）：`world_x=1.575*vx+340`，`world_y=1.575*vy-222`。视频实测：木板像素 x≈63..298、y≈252..269（厚≈17）→世界 x≈440..812、y≈187、厚≈26；糖果像素 (171,233)→世界约 (611,145)；3 星像素 (214,291)/(131,343)/(243,383)→世界约 (677,236)/(546,318)/(723,381)；左侧蓝环 y≈371/433/496/548→世界 y≈362/460/559/641；右侧蓝环 y≈372/424/489/532→世界 y≈364/446/548/616。
- 关卡数据（`levels.ts` 1-7；现 1-8 数据/行为保持不动）：
  - 双竖叶墙：`x=452,y=160..670,thickness=100,kind:'wall',side:-1` 与 `x=818,y=160..670,thickness=105,kind:'wall',side:1`；底部碗叶沿用现有坐标；
  - 8 只 `attach:'anchor'` 红气球（左列索引 0/2/4/6 位于 (477,238),(477,328),(482,422),(491,521)，右列 1/3/5/7 位于 (788,238),(788,326),(787,410),(783,498)，半径 40；蓝环锚点在外侧叶墙；右上顶球 y 由 236 调 238 使初始木板水平）；
  - 木板 `x1=440,y1=185,x2=812,y2=185,thickness=26,color:'wood'` + 新增 `balloonDeck:{left:[0,2,4,6],right:[1,3,5,7]}`；
  - 3 星 `(677,236)/(546,318)/(723,381)`，`starRadius:58`；糖果 `(611,145)`；团仔嘴 `(830,750)`，`mouthRadius:82`；`leafFriction:0.12`；`balloonLeafRadiusScale:0.6`；
  - 移除旧 `spareBalloon`/`tutorials`/`ropes`/`balloonCollideLeaves:false`；1-7 不再显示“备用气球”按钮（底部道具栏为 提示/演示/重来）；`hint` 改为戳破气球倾斜木板、引导糖果滚过星星落入团仔嘴。
- 引擎（`CandyRope.ts`；新增逻辑仅 `PlankDef.balloonDeck` 开启时生效，1-8 的 `supportBalloons` 旧路径不变）：
  - 左/右支撑 = 对应列当前存活且最上层的气球；两侧都有时木板目标位姿由两支撑球心 + 法向偏移（气球半径 + 半厚）决定，加 `DECK_ALONG_OFFSET=-6.5`，临界阻尼弹簧 `DECK_SPRING_K=196`、`DECK_SPRING_C=28` 快速跟随（约 0.2s）；
  - 单侧无气球时进入 `swing`：绕剩余支撑球顶接触点按重力力矩刚体下摆（`DECK_SWING_DAMP=0.4`、`DECK_SWING_MAX_TIME=0.28s`，摆到 `DECK_REST_ANGLE-DECK_SWING_STOP_MARGIN=0.64rad` 附近离板），随后 `lean`：扫描碗叶顶面与剩余最低气球求斜靠静置位姿，`smoothstep 0.18s` 落到 `DECK_REST_ANGLE=0.76rad`（约 43.5°）；两侧全无则自由落体；`winOverlay` 期间继续推进下摆；
  - 糖果：`collidePlanks` 仅对 `two` 模式 deck 木板传入平台速度/角速度，`collideCandyOBB` 扩展可选 `vx,vy,stickTop`；顶面低冲击弹性 0、`DECK_STICK_GAP=6px` 内吸附跟随木板并取消分离法向速度；木板倾斜时糖果沿板滚到低端被叶墙挡住，右列清空后失去支撑竖直落入团仔嘴；非 deck 木板行为不变；
  - 点按：1-7 `balloonPad=28`（世界触控半径约 68px；竖屏 390×844 约 79 CSS px、横屏约 44.7px，≥44）；沿用原爆裂/绳消失/音效流程。
- 演示解法（`LEVEL_SOLUTIONS['1-7']`）：破气球顺序 1(右顶)→0(左顶)→2(左二)→3(右二)→5(右三)→7(右四)；每步用 `waitFor` 等目标星收集且糖果滚到板端/速度稳定，再 `wait` 后破下一个，右列清空后 `wait 2.5s`。DEMO 稳定 3★ 500 `winOverlay`。
- 原版节奏对应：初始水平托糖 → 破右顶右倾收顶星 (214,291) → 破左顶回平下降 → 破左二左倾收左星 (131,343) → 破右二近水平 → 破右三右倾收右星 (243,383) → 破右四木板下摆、糖果竖直落入团仔嘴。
- 美术/资产：无新增依赖/外部素材；沿用现有叶墙/气球/蓝环/木纹/糖果/星星/团仔/碗叶绘制；木板使用现有 `wood` 木纹资源；本轮未改 `render.ts`。验证/发布记录见 `REVIEW.md` 第 37 轮。

## 第 38 轮 1-8 原版复刻：气球双绳叶平台（2027-01-01，ZCode）

- 依据：用户反馈「现在的1-7和1-8关卡都是一样的，原版游戏的1-8是这个效果」+ 攻略录屏截图（02:39）。原版录屏 `analysis/reference/guide/p01.mp4` 156.5–170s（4fps 帧 `analysis/reference/guide/r38-1-8/hi/h_001..056.png`，`t=156.5+(i-1)/4`；157.75 初始 h_006、切下绳后上升摆弧 h_012–h_029、163.75 戳气球 h_030、164.0–165.75 糖果沿上叶左滚 h_031–h_038、166.0 过关 h_039；1-8 前 1-7 已按第 37 轮复刻）。映射 `world=(1.575*vx+340, 1.575*vy-222)`。
- 原版机制/布局摘要：右上红气球（世界 (855,413) 半径 38，attach candy，绳 120）吊着糖果（世界 (850,532)）；糖果另有两根可切绳：rope0 接上叶平台蓝环 (738,490)（自然长≈210，初始松弛），rope1 接右下蓝环 (849,723)（自然长≈191，初始竖直拉直）；上叶平台为左低右高约 12° 的厚叶（16 个顶边点 + `thicknessProfile [6,36,55,71,85,94,107,113,117,118,117,110,104,79,39,5]`，中右厚约 118、两端薄，世界点 (499,490)..(822,435)）；底部月牙叶托团仔（内弧 9 点 + `bottomPoints` 13 点，整体右移 14 便于落糖滑入凹窝），团仔嘴 (422,745)、mouthRadius 80；3 星 (726,277)/(568,359)/(435,616)，`starRadius:115`（放宽拾取让左滚收左星，不影响星视觉大小）；`balloonLift:8000`、`airDamping:1.4`、`balloonDamping:1.4`、`balloonLeafRadiusScale:0.8`、`leafFriction:0.4`。
- 原版流程：① 切右下绳 rope1 → 气球带糖果上升、被上叶蓝环绳 rope0 兜住绕环摆到正上方（糖果≈(738,277)、气球上方），途中收顶星 A (726,277)；② 点按戳破红气球 → 糖果落在上叶并沿 12° 斜面向左滚，收左星 B (568,359)，滚到左端被 rope0 拉住；③ 切上绳 rope0 → 糖果下落掠过底星 C (435,616) 滑入月牙凹窝落进团仔嘴，3★ 500 过关（原视频约 158.6 切下绳→163.7 破球→164–165.7 左滚→165.8 切上绳→166.0 过关）。
- 引擎/渲染改动（`levels.ts`、`CandyRope.ts`、`render.ts`）：
  - 1-8 数据整体替换（删除旧双叶墙/8 anchor 气球/木板/supportBalloons 重复 1-7 的数据）；新 `LEVEL_SOLUTIONS['1-8']`：cut rope1 → waitFor（星 A+糖果到顶稳定）→ popBalloon 0 → waitFor（星 B+糖果左端稳定）→ cut rope0 → wait 3s；DEMO 3★ 500；`hint` 改原版机制描述；1-7/其他关卡数据不变。
  - `LeafDef.bottomPoints?`：自定义底缘（月牙叶）供 `render.ts drawLeaf` 按顶缘/底缘平滑轮廓绘制；`CandyRope.ts loadLevel` 当叶带 `bottomPoints` 时按顶缘/底缘折线各建半径 1 的小胶囊碰撞体（其余叶渲染/碰撞原逻辑不变）。
  - `handleTap`：单气球且 1-5/1-8 时 `balloonPad=48`（1-8 手机/横屏触控足够点中气球；1-5/1-7 原逻辑不变）。
  - 无新增依赖/外部素材；右下蓝环绿色四瓣花/背景四叶草装饰本轮未加（可选装饰，不影响玩法）；沿用现有原创美术风格。
- 验证/发布记录见 REVIEW.md 第 38 轮。


## 第 39 轮 1-8 星星收取距离修正（2027-01-01，ZCode）

- 依据：用户实测反馈「星星和糖果还有一段明显的距离就触发了消除，看着感觉不是太合适」（附气球摆顶后糖果旁 +100 的截图）。
- 原因：第 38 轮为让 1-8 在摆弧/滚叶路径上 3★，将 `starRadius` 设为 115（默认 `STAR_PICK_RADIUS=46`），实际在距星星约 114~115 世界单位就提前收星；顶星 A 在摆到顶前、左星 B 在叶面上方约 87 处即被隔空收取。轨迹探测（半径 46）：顶星 A 在 (771,286) 距星 45.8 时触及；底星 C 在 (443,572) 距星 45.0 时触及；左星 B 原坐标 (568,359) 离上叶滚道（x≈568 处糖果中心 y≈446）约 87，滚叶时完全无法接触。
- 改动（`levels.ts` 1-8）：
  - `starRadius: 115` → `46`（恢复默认接触半径；星星与糖果贴住/轻微重叠时才收取，不影响星视觉大小）。
  - 左星 B `(568,359)` → `(568,402)`：下移 43 世界单位到上叶滚道上方，糖果沿叶滚过其正下方时以 ≤46 距离接触收取；顶星 A `(726,277)`、底星 C `(435,616)`、团仔嘴 (422,745)、绳索/气球/叶片/物理参数与 `LEVEL_SOLUTIONS['1-8']` 均保持不变。
  - 其他关卡、共享文件、`render.ts`/`CandyRope.ts` 未改动。
- 验证/发布记录见 REVIEW.md 第 39 轮。


## 第 40 轮 1-9 原版复刻：气球吊木板与撞落木墩（2027-01-01，ZCode）

- 依据：用户反馈「这是1-9的原版游戏截图，现在我割了绳子但糖果却会把气球撞破，这在原版游戏里面是不会出现的，你继续复刻这个关卡」+ 原版截图。
- 原版录屏核对（`analysis/reference/guide/p01.mp4` 1-9 约 188.5–203s；4fps 帧 `analysis/reference/guide/r40-1-9/hi/h_001..084.png`，初始 h_003、网格 `grid_h_003/h_026/h_029.png`、局部 `zoom_seq.jpg`）：
  - 初始：糖果 (≈797,250) 由 3 根绳连到上左/上右/左中三个蓝环；气球 (≈690,397) 的绳连到木板右端（不是木墩），圆木墩 (≈660,554, r≈56) 压在横木板 (≈483..691, y≈638) 上盖住碗里的团仔。
  - 流程：切掉上方两根绳（保留左中弹性绳 rope2）→ 糖果先向右下收右星 (810,454)，再绕左中蓝环向左摆收顶星 (474,267) 并经过/贴近气球（h_025 194.5 气球完好）→ 糖果从右侧撞到圆木墩，把木墩向左撞落（h_026/h_029）→ 气球拉木板右端翘起并升到上方，木板竖挂在气球下（h_030/h_036/h_041）露出团仔 → 切左中绳 rope2，糖果下落穿过下方星 (566,588) 进入团仔嘴 (568,728)，3★ 过关（原版 h_045 199.5 气球才破裂庆祝）。
- 本轮改动：
  - `levels.ts` 1-9：hint 改为原版机制；cover 数据对齐原版帧（board 483..691 y638 thickness24；log 660,554 r56；balloon 690,398 r40；rope 190）；`LEVEL_SOLUTIONS['1-9']` 删除 `popCover`，改为切 rope0/rope1 → waitFor（顶星已收、cover 已撞墩、liftT≥0.80、糖果在左侧上方且 vx≥0）→ 切 rope2 → wait 1.6s；DEMO 3★ 500。
  - `CandyRope.ts`：移除糖果靠近气球自动 `popCover` 的判定（`checkCoverTouch` 不再触发破气球；保留玩家点按气球的旧兜底）；`collideCovers` 在糖果碰到圆木墩时触发 `knocked`，木墩以 (-460,-40) 初速度+重力 1500 向左滚落并旋转、出画面后 `logGone`，木板不再阻挡糖果；`updateCovers` 在 `knocked` 后 1.8s 内将气球上升 345（保持完整不破）、木板绕右端从水平转至竖直挂在气球绳下（`boardLeft/Right` 运行时端点）；debug state 的 covers 扩展 knocked/liftT/logGone/balloon/log/board 字段；删除不再使用的 `collideCandyStaticCircle`。
  - `render.ts`：`CoverRuntime` 新增 knocked/liftT/logVx/logVy/logSpin/logGone/balloonHome/board 端点字段；`drawCovers` 将气球绳画到木板右端（不再连木墩），木板按动态左右端点绘制并随气球抬起竖挂，木墩滚落（logGone 后隐藏），气球全程保持完好；旧 pop 掉落渲染仅作为点按气球时的兜底保留。
  - 不改其他关卡/共享文件/依赖；星星与团仔/碗叶坐标、物理绳索参数保持不变。
- 验证/发布记录见 REVIEW.md 第 40 轮。


## 第 41 轮 1-8 道具气球教学关复刻（2027-01-01，ZCode）

- 依据：用户反馈「原版游戏的1-8关卡里其实是让使用道具气球才能通关的，正常第二颗星星无法被消除，但通过道具气球的使用就能消除了，这个关卡本质是道具教学关。你复刻的版本没有用道具气球就通关了，这反而不对，把道具气球的用法复刻到这一关」。
- 原版录屏核对（`analysis/reference/guide/p01.mp4` 1-8 约 157–185s；4fps 帧 `analysis/reference/guide/r41-1-8/hi/h_001..116.png`，另 `sheet-1fps.jpg`、`hud-crop.png`）：
  - 初始（h_003）：右上内置红气球吊糖果、两绳分别连上叶蓝环与右下蓝环、三颗星 A(视频255,296)/B(148,381)/C(62,527)。
  - 正常流程：切右下绳 → 内置气球吊起收 A → 戳破内置气球 → 糖果落到上叶向左滚到左端，B 在滚道上方够不到。
  - 道具教学：拖到叶左端后原版出现道具教学（「让我们使糖果飞起来！」提示+引导按钮/商店，视频里购买后底部红气球道具数 9）；点击底部道具按钮并点糖果（h_067–h_073）→ 糖果上方挂新红气球吊起、沿连叶环的绳弧经过 B 收星；戳破道具气球（h_076–h_078）→ 糖果落回上叶滚到左端；切叶环绳（h_086–h_096）→ 糖果落入团仔嘴收 C，3★ 过关。
- 本轮改动（`levels.ts`/`CandyRope.ts`/`style.css`；未改 `render.ts`）：
  - `levels.ts`：`TutorialDef.id` 增加 `'item'` 与可选 `prompt`；1-8 `inventoryBalloons: 9`；中左星 B `(568,402) → (568,378)` 恢复原版位置（厚叶滚道上方约 70 世界单位，正常滚叶收不到；`starRadius` 保持 46 接触判定）；新增 `id:'item'` 教程（`waitFor`: B 未收、库存>0、内置 `attach='candy'` 气球不存活、无存活 spare、糖果在叶左侧 x≤640/y 400..500 且基本停稳；`prompt:'用气球道具把糖果吊起来！'`、`label:'点按糖果挂上气球'`）；`hint` 改为原创道具流程说明；`LEVEL_SOLUTIONS['1-8']` 改为：切 rope1 → waitFor 收 A 糖果到顶停稳 → `popBalloon 0` → waitFor 糖果滚到左端停稳 → `useBalloon target:'candy'` → waitFor `stars[1].collected && balloons[1].alive` → `popBalloon 1` → waitFor 糖果回叶左端停稳 → 切 rope0 → wait 3s；DEMO 走真实按钮点击+糖果点击 3★500。
  - `CandyRope.ts`：新增原创向下手形 `ITEM_TIP_HAND_SVG` 与 `.cr-item-tip` DOM 气泡，未武装时显示在底部 `.cr-prop-btn[data-prop="balloon"]` 上方并给按钮加 `.is-tutorial` 高亮；`updateTutorial/buildTutorialGuide/isTutorialDone/handleTap/placeInventoryBalloon/syncView` 支持 `item` 教程：未武装显示 DOM 气泡+按钮高亮，点击道具按钮武装后隐藏气泡、改用画布手+文案点糖果，成功放置后 `completeTutorial()` 并持久化（`localStorage`）；暂停/结束/演示/选关/重开/销毁/提示激活时统一隐藏并清 class；不拦截输入（`pointer-events:none`）；`inventoryBalloons 9→8`，生成 `attach:'spare'` 的道具气球。
  - `style.css`：`.cr-prop-btn[data-prop="balloon"].is-tutorial` 呼吸光圈；`.cr-item-tip` 气泡+手形动画，窄屏/横屏尺寸约束与 `prefers-reduced-motion` 关闭动画。
- 手机操作：底部道具栏新增可见「气球 ×9」按钮（≥44×44 CSS px）；第一步点按钮进入 `is-armed` 待放置，第二步点糖果挂上气球，戳破气球用真实点按；三视口（1280×720、390×844、844×390）均通过真实鼠标/触摸验证。
- 与原版差异/未做：未复刻原版商店/付费/购买流程与「双气球」贴纸弹窗（本复刻库存直接给 9 个并只做使用教学）；原版视频中道具数显示 9 未明显扣减，本复刻每次使用扣 1（9→8）；其余关卡/共享文件/依赖未改。
- 验证/发布记录见 REVIEW.md 第 41 轮。

## 第 42 轮 1-10 关卡重做与 Roto 简略美术（2027-01-01，ZCode）

- 依据/用户反馈：「1-10的关卡没复刻好，另外这个美术做的太大太花哨了，就是像原版游戏那样简略就好」（附截图红框标出 1-10 中压在团仔上方的棕色橡果拟人 Roto 精灵）。
- 原版核对（`analysis/reference/guide/r42-1-10/`、`analysis/reference/guide/by-level/1-10/`、原版录屏 `p01.mp4` 208–222s）：
  - 原版为 382×854 竖屏：右上叶平台站着团仔（约 x185..350,y255..330）；底部碗叶 (x165..362,y620..690) 里糖果约 (268,628)；Roto 沿水平圆点虚线轨道 y≈470、x≈90..285 飞行，起始悬停左侧 (66,474)；三颗星在轨道下方**水平一排** (140,533)/(205,533)/(270,533)。
  - 原版流程：开局团仔在上叶、Roto 左端待机 → 团仔自动跳扑到 Roto 下方被携带 → Roto 沿轨道向右飞，悬挂的团仔依次自动扫过三颗横排星 → 到右侧碗叶上方点按 Roto/团仔 → 团仔松手下落进碗吃糖 3★ 过关；不点则右端折返巡逻；提前点按则掉出碗外失败自动重开；过关后团仔在碗里开心、Roto 留轨/返回。
  - Roto 原版美术：极小极简奶白小萝卜灯泡身（约团仔宽度 1/3）+ 顶部细杆橙棕小螺旋桨 + 小点眼 + 底部小棕脚，无大脸/橡果壳/肩带/翅膀；原复刻的 512px 橡果拟人精灵 `track-bug.png` 按 200px 绘制过大过花哨，本轮改为程序化简略原创重画。
- 本轮实现（代码提交 `d2cbecbfae2918f78052633062e57fa5ddc10763`；涉及 `levels.ts`、`CandyRope.ts`、`render.ts`）：
  - `levels.ts`：`RotoDef` 新增 `omStart/waitSec/leapSec`；1-10 数据改为 `candy (764,768)`、`mouth (764,768)`、三星横排 `(551,613)/(657,613)/(764,613)`；上叶/碗叶沿用并纳入 `omStart {x:760,y:132}`；`roto trackX1=450, trackX2=750, trackY=516, startX=450, speed=90, bodyOffsetY=0, omNomDx=14, omNomDy=130, waitSec=2.4, leapSec=0.7`；`LEVEL_SOLUTIONS['1-10']` 改为 `waitFor(carrying && x>=715 && 三星全收, maxMs:12000) → dropRoto atX:715`；教程 `roto` 加 `waitFor` 仅携带且 x>=715 时显示点按手势。
  - `CandyRope.ts`：Roto 状态机 wait（团仔站上叶等待，Roto 左端待机）→ leap（团仔沿弧线跳扑 0.7s）→ fly（悬挂 carrying 向右飞，到右端折返往返；投放后 Roto 继续巡逻）；携带时同步 `omX/omY` 并在 `checkStarsAndOutcome` 自动收星（下落时继续收剩余星）；落进碗（`dropRadius=48`）win、`oy>815` 或出界 `fail('ground')`；等待/提前阶段点按无效；`hintSnapshot` 扩充 roto 字段；hint/demo 的 `dropRoto` 仅在 carrying 且未下落时生效；教程 `roto` 完成条件改为 leaving（过关），引导只在 carrying 时显示；相机 `levelCameraBounds` 纳入 `omStart`。
  - `render.ts`：`RotoRuntime` 新增 `state/waitT/waitSec/leapT/leapSec/omStartX/omStartY`；`drawRoto` 重写：轨道改为一排奶白小圆点（半径 4.5、间距约 33、淡棕描边、静态），不再使用 `trackBug` 精灵；Roto 改 Canvas2D 程序化简略原创小飞虫——奶白椭圆身体宽 76 + 点眼小嘴 + 顶部细杆 + 橙棕双叶小桨（总宽约 118 世界像素，团仔精灵宽 190）+ 底部两只小棕脚，保留轻微浮动与桨旋转；团仔按 state 绘制：wait 站上叶 `omStart`、leap 沿弧线跳扑、carrying 悬挂 Roto 下方、omFalling 下落、leaving/won 在碗里 happy；`preloadLevelArt` 不再因 `def.roto` 预加载 `trackBug`；`assets/track-bug.png` 未删除但已不再使用。
  - 验证脚本：`.zcode/tmp/verify-levels.mjs` 仅对 1-10 放宽 IDLE 判定（原版自动飞行 5s 内会收 2 星，5s 后仍 playing 即 PASS），其他关卡判定不变；新建 `.zcode/tmp/verify-1-10-r42.mjs` 三视口真实输入验证（桌面 1280×900、手机 390×844、横屏 844×390；真实鼠标/触摸事件）。
- 验证/发布记录见 REVIEW.md 第 42 轮。


## 第 42 轮补记：1-6 底部 UI 安全区（2027-01-01）

- 用户反馈：「1-6现在角色被底部ui挡住了，你调整下关卡，避免遮挡」（附 1-6 竖屏截图）。
- 根因：1-6 团仔嘴 (840,816)、碗叶 y≈800..848、团仔精灵外接框底部约世界 y≈911；原 `computeLayout` 竖屏把内容铺到底部，底部 `.cr-props` 道具按钮行（高约 52~66px）压住团仔/碗叶。
- 改动：
  - `render.ts`：`computeLayout(width, height, bounds, forceLandscape, uiTop=0, uiBottom=0)` 新增可选底部安全区参数；竖屏 `safeBottom = clamp(uiBottom, 0, height-safeTop-120)`，`availH = max(1, height-safeTop-safeBottom)`，`originY = safeTop + (availH - viewH*scale)/2 - viewY*scale`；横屏/contain 分支 `safeBottom = uiBottom>0 ? clamp(uiBottom,0,height-topInset-120) : 0`，`effectiveBottom = max(bottomInset, safeBottom)`；`CanvasRenderer` 新增 `uiBottomInset`、`setLevelBounds(bounds, uiTop=0, uiBottom=0)` 并把 `uiTopInset/uiBottomInset` 传入三处 `computeLayout`；`drawBackdrop` 在竖屏底部出现空隙时用背景底边拉伸/程序化草色补齐，避免露暗底。`uiBottom=0` 时与旧布局逐像素一致，其他关卡不变。
  - `CandyRope.ts`：新增 `UI_BOTTOM_INSET_16 = 84`；1-6 调用 `setLevelBounds(levelCameraBounds(def), UI_TOP_INSET_16, UI_BOTTOM_INSET_16)`；其他关卡仍只传顶部安全区。
- 三视口结果：桌面 1280×720、手机竖屏 390×844、横屏 844×390 中团仔底边与碗叶底缘均在底部道具按钮行上方（团仔 ≤ propsTop-6、碗叶 ≤ propsTop-4），按钮不被遮挡可点；1-6 DEMO 3★500 / IDLE 0★0 通过；截图 `analysis/verify/r42-1-6/{desktop,mobile,landscape}-{initial,hint,win}.png`（本地不提交）。该改动与第 42 轮 1-10 重做同批进入 commit `b7ba7e4`（远端代码提交 `d2cbecbfae2918f78052633062e57fa5ddc10763`），详细复核见 REVIEW.md 第 42 轮补记。

## 第 43 轮：复刻原版多种道具（2027-01-01）

- 依据：用户反馈「原版游戏里面会有多种道具，你都复刻下」。参考原版底部道具栏/商店可见信息与 `ANALYSIS.md` 记录的原版道具（魔法手、时间冻结、气球、额外糖果/漩涡糖、提示），在自研 2D 物理引擎上做原创实现；商店/货币/内购/广告与购买流程不复刻。
- 道具与规则（默认库存每次尝试重置，关卡可用 `inventoryHands/inventoryFreezes/inventoryBalloons/inventoryCandies` 覆盖，99=∞）：
  1. **魔法手**：每局默认 1 个；点底部「魔法手」按钮武装（与气球武装互斥），在糖果 120 世界半径内按住/触摸拖动糖果，抓取期间物理冻结、糖果跟随指针（clamp 在 1280×1130 舞台内）、最多 3 秒自动松手；松手后恢复物理，可继续切绳/收星/进嘴；点空白取消武装不消耗。按钮/画布有原创金色圆环与剩余时间进度弧反馈。
  2. **时间冻结**：每局默认 1 个；点「冻结」按钮立即冻结全部物理与机关（Roto、巡逻、移动台、木板、吊盖、绳索/糖果等）4 秒，期间切绳/点按等输入仍可用；按钮冰蓝高亮 + 画布淡冰蓝蒙版/霜边 + 「冻结 x.xs」标签（竖屏标签位于顶部 HUD 下方不遮挡）；解冻后按原节奏恢复，不产生时间突进。
  3. **气球**：通用库存道具，未配置关卡默认每局 3 个；保留 1-7 备用气球（每局 1 个，原 `spareBalloon` 模式）与 1-8 道具气球教学关库存 9 个；点击按钮武装后再点糖果/可挂圆木盘放置气球（1-8 教程流程与原版复刻不变）。
  4. **额外糖果（漩涡糖/加糖）**：每局默认 1 个；点底部「加糖」按钮在 `candySpawn`（默认 640,90）投放一颗额外糖果，可收集糖星/四叶草并可在进嘴时过关；取消原本「点画布空白自动投糖」的误触路径，只保留道具按钮与 solution `dropCandy` 演示步骤。
  5. **提示**：保留现有提示按钮与步骤引导（原有复刻）。
- 道具栏 UI：7 个按钮横排（魔法手 / 冻结 ×N / 气球 ×N 或备用气球 / 加糖 ×N / 提示 / 演示 / 重来），原创 22px SVG 图标与暖色按钮（加糖为暖粉渐变）；窄容器（≤640px）按钮最小 44×52px、间距 4px、图标 19px、9px 标签，手机 390×844 与桌面 1280×720 居中竖屏均单行不溢出；横屏 844×390 按钮 52×46px 单行；所有触控目标 ≥44×44 CSS px。暂停/结束/销毁释放抓取，重开/切关重置库存、冻结与手状态。
- 默认库存为复刻测试给予的每次尝试试用数量，不接原版商店/付费/激励视频；1-8 教学关 `inventoryBalloons: 9` 与 1-7 `spareBalloon` 保持原设定。
- 与原版差异/未做：不复刻原版商店、货币、IAP、广告与购买库存累积；不使用原版道具图标/美术/音效/文案（按钮图标、冻结蒙版、手环均为本项目原创程序化/SVG 绘制）；不实现原版全部角色/未在参考中确认用法的图标，仅复刻上述 5 类核心道具；验证与发布记录见 REVIEW.md 第 43 轮。


## 第 44 轮 1-10 Roto 紧抓团仔与释放手势教程（2027-01-01）
- 依据：用户反馈「抓住角色时明显有很大空隙，我希望更贴近原版那种紧紧抓住的感觉，另外原版游戏这里会出个手势引导玩家点击释放角色，作为教程，我希望也补上」（附 1-10 竖屏截图，红框标出 Roto 脚底与团仔叶子/头顶之间的空隙）。
- 原版对照：`analysis/reference/guide/by-level/1-10/02-action.jpg`（原版手机竖屏 t≈213s）Roto 小脚直接压在团仔头顶/叶子上、身体略压住团仔头顶，是紧抓悬吊观感；原版教学阶段在团仔被抓住后会用点按手势提示玩家点击 Roto/团仔释放。我方此前 `omNomDy=130` 时 Roto 脚底 `y+34.5`、团仔绿色头顶约 `y+55.4`，有明显空隙；`roto` 教程手势 `waitFor` 限定 `s.roto.x>=715`（只在右侧碗上方出现），且 `setupTutorial` 在 `starsForLevel>=1` 时直接 return、旧存档 `10:roto` 已掌握也会隐藏，激活 14s 后还会过期，玩家容易看不到。
- 改动（`levels.ts`/`CandyRope.ts`；`render.ts` 未改）：
  - `levels.ts` 1-10：`roto.omNomDy: 130 → 104`。Roto 脚底 `roto.y+34.5` 压住团仔头顶（约 `roto.y+29.4`，略重叠约 5 世界单位），Roto 后绘制覆盖在团仔上方形成紧抓；团仔嘴 `roto.y+104=620`（三星 y=613 仍在收取范围内），落碗 768 / 3★ 路径不变；`LEVEL_SOLUTIONS` 与 hint 未改。
  - `levels.ts` 1-10 `tutorials[0]`：`label` 改为「点按 Roto 松开团仔」；`waitFor` 去掉 `&& s.roto.x >= 715`，改为 `'s.roto && s.roto.carrying && !s.roto.omFalling'`（团仔被抓住即显示，随 Roto 移动）。
  - `CandyRope.ts`：`setupTutorial` 对含 `roto` 教程的关卡跳过 `starsForLevel>=1` 早退，并把教程 mastered key 改为 `${levelIndex}:roto:v2`（旧 `10:roto` 不再阻挡，已通关/旧存档玩家更新后也能再看到一次新版手势；成功后持久化 `10:roto:v2` 不再自动显示）；`updateTutorial` 在 `roto` 携带且未下落期间每帧刷新 `tutorialUntil = physicsTime + 14`，等待玩家点击/往返期间手势不过期；`buildTutorialGuide('roto')` 目标改为 `{kind:'tap', ready:true, x:r.x+r.omNomDx, y:r.y+Math.round(r.omNomDy*0.52), radius:78}`，落在 Roto 脚与团仔头顶/叶子的紧抓接触区（该中心距 Roto 中心约 54 世界单位，在点击 Roto 62 命中半径与教程容错 142 内，点按仍触发 `dropRoto()`）；`masterLevelTutorials` 同步在过关时补写 `10:roto:v2`（避免 win() 清空教程状态导致无法持久化）。`isTutorialDone('roto')` 仍为 `roto.leaving`（提前点按失败不掌握，重试仍显示；成功过关才掌握）。
  - 手势外观复用既有原创卡通手/脉冲圈/caption 绘制（`render.ts` `drawTutorialTap`），未使用原版手指/图标素材；不改变 `dropRoto`/结算/物理判定逻辑，不影响 1-10 DEMO、道具（R43）与其他关卡。
- 手机操作：团仔被 Roto 抓住后屏幕在手势目标处显示原创点按手势+「点按 Roto 松开团仔」；点击 Roto/团仔/手势目标圈即可松开团仔（支持鼠标点击与触摸点按）；成功后本机持久化 v2 掌握状态不再自动显示。
- 验证/发布记录见 REVIEW.md 第 44 轮。


## 第 45 轮 1-11 复刻小飞侠 Roto 携带糖果与点按释放（2027-01-01～01-02）
- 用户反馈：「1-11，关卡里少了原版游戏关卡里面的小飞侠，把这个复刻上」。
- 原版依据：攻略录屏 `analysis/reference/guide/p01.mp4` 226–291s；抽帧/网格 `analysis/reference/guide/r44-1-11/`（`montage-top.jpg`、`start-zoom.jpg`、`zoom-rope.jpg`、`track-grid.jpg`、`track-left.jpg`、`track-right.jpg`、`full/` 258..291 帧）与 `analysis/reference/guide/by-level/1-11/01-start.jpg..06-result.jpg`；本地分析产物不提交。
  - 原版 382×854 竖屏到世界坐标换算 `world_x = 337.6 + 1.577 * video_x`、`world_y = 1.577 * video_y - 219.2`。
  - 1-11 的「小飞侠」就是 1-10 同款白色小飞虫 Roto（奶白身体 + 橙色双叶小螺旋桨）：在水平圆点虚线轨道上来回飞行；轨道视频 y≈282（世界 y≈225）、点间距≈15.5 视频 px（≈24.4 世界 px）、视频 x≈75..315（世界 x≈456..834）；Roto 身体中心视频 y≈280（世界 y≈224）、视频 x≈102..305（世界 x≈498..819），开局在左端向右飞，速度约视频 58px/s = 世界 90 px/s，单程约 3.5s。
  - Roto 直接抓着/托着糖果沿轨道往返：糖果在 Roto 正下方约 35 视频 px（世界 y≈280，偏移约 (0,+55)），随 Roto 左右移动；两根绳仍由糖果连到上钉 A 世界 `(653,112)` 与下钉 B 世界 `(654,459)`，随移动松弛/拉伸；穿过中间星 `(648,381)` 时由携带的糖果自动收取（原版 02-action t244 中星已收，左星/底星仍在）。
  - 点按 Roto/糖果 → 松开糖果：Roto 继续沿轨道空载巡逻；释放后的糖果受重力+两绳约束，绕下钉 B 摆荡（原版 04/05 帧：切上绳后只连下钉 B 摆到左侧收左星 `(443,502)`，随后切下绳落入团仔嘴 `(736,750)` 并收底星 `(572,708)`，3★ 过关）。
  - 原版通关流程：Roto 带糖向右飞顺路收中星 → 在右侧点按松开 → 切上绳绕下钉摆荡收左星 → 切下绳进嘴收底星 3★。
- 实现（`levels.ts` / `CandyRope.ts` / `render.ts`；本地提交 `8217575`）：
  - `levels.ts`：`RotoDef` 新增可选 `mode?: 'omNom' | 'candy'`（默认 `omNom`，1-10 行为不变）、新增 `candyDx?`/`candyDy?`/`trackDotGap?`，`omNomDx/omNomDy/omStart/candy` 改为可选（omNom 模式仍必填）；1-11 移除 `holdUntilFirstCut: true` 与下绳 `rigid: true`，新增 `roto: { mode:'candy', trackX1:490, trackX2:828, trackY:224, startX:490, startDir:1, speed:90, bodyOffsetY:0, candyDx:0, candyDy:55, trackDotGap:24.5 }`；保留 `ropeStretch:2.5`、`airDamping:0.02`、`starRadius:105`、`leafFriction:1.2`，`mouthRadius` 120（`mouthLocked` 保证下绳未切不判进嘴）、`ropeStiffness` 调为 8（让绕下钉摆荡在真实输入下稳定）；`hint` 改为原版机制自写中文提示；`LEVEL_SOLUTIONS['1-11']` 改为 `cut rope0` → `waitFor s.roto && s.roto.carrying && s.roto.dir === 1 && s.roto.x >= 750 && s.stars[0].collected (maxMs 12000)` → `dropRoto` → `waitFor s.stars[1].collected && s.stars[2].collected (maxMs 8000)` → `waitFor s.candy.vx > 150 && s.candy.x >= 560 && s.candy.y >= 640 (maxMs 8000)` → `cut rope1` → `wait 4`，注释同步。
  - `CandyRope.ts`：candy 模式下 `loadLevel` 即 `carrying=true / released=false / state='fly'`，糖果置于 `(startX+candyDx, trackY+bodyOffsetY+candyDy)` 且 `vx=dir*speed/vy=0`；`updateRoto` 携带与空载都沿 `trackX1..trackX2` 往返、端点折返、永不重新抓取；`stepPhysics` 携带时把糖果运动学同步到 Roto 下方（vx=dir*speed、vy=0），只收星/四叶草并跳过重力/绳弹簧/积分/碰撞/嘴/失败判定；`dropRoto` 糖果分支释放（`carrying=false, released=true`，不产生 omFalling/leaving，糖果保留水平速度，二次调用无效）；`handleTap` 命中 Roto 或携带糖果即释放，松开后点 Roto 无效；切绳在携带期间正常生效（标记 cut、绘制消失，但糖果仍由 Roto 携带，松开后绳子才参与物理）；`checkStarsAndOutcome` 对 candy 模式分流：携带时只收星并返回，释放后走正常糖果收星/碰撞/嘴/失败流程，并新增 `mouthLocked`（`roto.mode === 'candy'` 且 `ropes[1]` 未切时不判进嘴，避免放宽后的 mouthRadius=120 让绕绳摆荡自动过关，必须切下绳才允许进嘴）；`hintSnapshot.roto` 增加 `mode/released`（保留 1-10 字段）；`levelCameraBounds` 纳入轨道两端携带点；1-10 的 omNom 分支、tutorial v2 手势、第 43 轮道具/冻结逻辑不受影响。
  - `render.ts`：`RotoRuntime` 增加 `mode/released/candyDx/candyDy/trackDotGap`；candy 模式绘制顺序改为 团仔在嘴 → 糖果 → Roto（Roto 压在最上层，脚底 `y+27.5` 压住糖果顶部 y+28，紧抓感）；`drawRoto` 圆点间距使用 `trackDotGap`，candy 模式只画圆点轨道 + 原创程序化简略 Roto 本体（`bodyScale=0.56`，身体略小于糖果，点眼小嘴+细杆橙棕双叶桨+小棕脚），不画 1-10 的 omStart/跳扑/下落/碗内团仔；1-10 绘制与紧抓教程完全不变。
  - `.zcode/tmp/verify-1-11-r45.mjs`（新建，本地不提交）：三视口真实鼠标/触摸验证（桌面 1280×720 鼠标、手机 390×844 触摸、横屏 844×390 触摸），真实导航 `?level=1-11&test`、真实点开始/重来、真实指针/触摸划绳与点按；覆盖 7 道具按钮几何、初始左端携带/糖果偏移/分数 0、0.8s 右移、自动收中星 100 分、到右端自动折返仍携带且不自动过关、真实滑动切上绳 rope0、右侧真实点按释放（carrying=false/released=true、二次点按无效、Roto 空载继续移动、糖果脱离下落）、绕下钉 B 摆荡收左星、摆回右侧下方窗口真实切下绳 rope1、进嘴 winOverlay 3★500、真实重开 3 次复位、失败自动重开回左端携带、无 console error/exception/404。
  - `.zcode/tmp/verify-levels.mjs`：仅放宽 1-11 IDLE 判定（5s 后仍 playing/未 win/fail/ended，collected≤1、score≤100；允许携带自动收中星）；1-10 特例与其他关卡判定不变。
- 手机操作：三视口均支持真实触摸/鼠标；1-11 底部 7 个道具按钮仍在（魔法手/冻结/气球/加糖/提示/演示/重来）且 ≥44×44、不重叠；点按 Roto/糖果与拖动划绳均验证通过。
- 与原版差异/说明：Roto 为第 42 轮原创程序化简略重画（非描摹/不加载原版素材），1-11 身体缩放 0.56 使其略小于糖果且不花哨；轨道/速度/携带偏移按原版 382×854 视频换算；为真实触摸鲁棒性将 `ropeStiffness` 设为 8、`mouthRadius` 120 + `mouthLocked`（必须先切下绳）；未新增额外教程气泡（1-10 已教过 Roto，1-11 以 hint 文案指引）；未做真机触控/真实音频测试。

## 第 46 轮 1-12 重新复刻：Roto 携带团仔 + 两条动态圆木链 + 团仔落碗吃糖（2027-01-02）
- 用户反馈：「1-12关卡，原版游戏的关卡和项目当前复刻结果差异很大，你重新复刻」。
- 旧版问题：原复刻把 1-12 做成「固定糖果 + 4 根绳 + 6 个静止圆木盘」的静态切绳解谜，与原版玩法完全不同；整关重做。
- 原版依据：`analysis/reference/guide/by-level/1-12/{01-start..06-result}.jpg`、`meta.json`（p01 292–307s）与新增逐帧 `analysis/reference/guide/r46-1-12/`（`full/f001..f027.jpg` 299s 起 3fps、`montage-299-307.jpg`、`start-chain2x.jpg`、`f009/f010/f011/f012/f013` 及 `f010-chains3x.jpg`、`f010-chains3x.jpg` 等局部放大）；本地分析产物不提交。换算同前 `world_x = 337.6 + 1.577 * video_x`、`world_y = 1.577 * video_y - 219.2`。
  - 原版开局：顶部水平圆点轨道（世界 y≈140、x≈500..830）上白色螺旋桨小飞虫 Roto 下方抓着绿色团仔，从左端（x≈515）向右往返巡逻；两条圆木链（4 灌木锚点 TL(399,276)/TR(871,274)/ML(407,545)/MR(874,543)，每条链 3 个半径 40 圆木盘：上链 (515,382)/(640,428)/(758,377)，下链 (519,649)/(640,695)/(761,644)）保持完整 W 形静止；三颗星竖排 (645,334)/(649,518)/(650,608)；底部宽碗叶（x 452..872、y 750..826）上固定一颗红白糖果 (693,779)。
  - 原版机制（逐帧 f009–f016 确认）：Roto 携带团仔期间轨道往返、不自动收星/过关；点按 Roto/团仔 → 松开团仔并保留少量水平初速；两条圆木链的**中间链节断开**，左右两半各自绕锚点垂落（左上半链 2 盘挂 TL、左下半链 2 盘挂 ML 略弯向碗叶、右上半链 1 盘挂 TR、右下半链 1 盘挂 MR），让出中间竖直通道；团仔直落依次穿过三颗星，落入碗叶糖果处吃掉（糖消失、团仔在碗内咀嚼/庆祝），3★ 500 过关；Roto 空载继续沿轨道巡逻、不重抓。
- 实现（`levels.ts` / `CandyRope.ts` / `render.ts`；本地提交 `e0b19af`，3 文件 +802/-51）：
  - `levels.ts`：1-12 整关替换为 `ropes: []`、`candy/mouth (693,779)`、`staticCandy: true`、`mouthRadius: 96`、`starRadius: 100`、`airDamping: 0.05`、`leafFriction: 10`、`stars` 三颗 (645,334)/(649,518)/(650,608)、`leaves` 宽碗叶 6 点 `(452,756)/(520,800)/(612,826)/(700,822)/(806,788)/(872,750)` thickness 30 bowl、`logChains` 两条（各 `anchors` + 3 盘 + `radius: 40`）、`roto: { mode:'omNom', carryFromStart:true, trackX1:500, trackX2:830, trackY:140, startX:515, startDir:1, speed:90, bodyOffsetY:-15, omNomDx:0, omNomDy:77, candy:(693,779), dropRadius:96, releaseVxScale:0.3 }`；新增 `LogChainDef`/`LevelDef.logChains`、`RotoDef.carryFromStart/releaseVxScale`、`LevelDef.staticCandy`；`hint` 自写中文提示；`LEVEL_SOLUTIONS['1-12']`：`waitFor` 携带向右 x∈[700,740] → `dropRoto` → `waitFor` 三星全收且 `!s.roto.omFalling` → `wait 2`；注释同步。
  - `CandyRope.ts`：新增 1-12 圆木链运行时（6 盘初始 W 冻结静止；`dropRoto` 时激活并断开每条链中间链节，拆成 4 条半链 TL 2 盘 / ML 2 盘 / TR 1 盘 / MR 1 盘，重力+链节距离约束+阻尼+碗叶碰撞自然垂挂到两侧；双链/半链激活可被道具冻结暂停）；Roto `carryFromStart` 模式开局左端携带团仔沿 `trackX1..trackX2` 往返（不重抓、携带期不收星）；点按 Roto/团仔命中即 `dropRoto`：松手、保留 `omVx = dir*speed*0.3`、`omVy=0`、激活断链，二次点按无效；团仔下落物理（重力、与碗叶碰撞；不撞垂挂木链以保证从中间通道直落）、按位置收三颗星、与糖果距离 ≤ `dropRadius` 96 即吃糖（`candyEaten=true`、吸到糖果位置、`leaving=true`、`win()`）；失败：掉出舞台/落地、落上碗叶但距糖果 > 106、settle/超时兜底 → `fail('ground'|'out')`；失败自动重开与重来按钮重置 Roto/团仔/链条 W 位/糖果/星星/道具；`hintSnapshot` 与 `window.__candyReplica` 暴露 `logChains`/盘坐标与 `roto` 状态；1-10 的 omNom（等待/跳扑）、1-11 candy 模式、其他关卡与道具逻辑不变；demo `dropRoto` 支持 1-12。
  - `render.ts`：1-12 绘制四个原创灌木蓝心锚点、棕色链节 + 6 个原创年轮圆木盘、宽碗叶、固定糖果、三颗星、顶部圆点轨道 + 原创 Roto，团仔悬挂/下落/落碗渲染缩至半径约 44–48（直径约 90，与圆木盘比例接近原版），吃糖后糖消失、团仔在碗内庆祝；不加载原版素材，1-10/1-11 及其他关卡渲染不变。
  - `.zcode/tmp/verify-1-12-r46.mjs`（新建，本地不提交）：三视口真实鼠标/触摸验证脚本；`.zcode/tmp/verify-levels.mjs` 仅加 1-12 特判（IDLE 0★0 playing，其余关卡不变）。
- 手机操作：三视口均支持真实点按 Roto/团仔释放（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）；底部 7 道具按钮仍在且 ≥44×44 不重叠；点按与重来/失败重开均验证。
- 与原版差异/说明：圆木链物理为简化 PBD 半链垂挂（链节长度约束+阻尼，盘不撞团仔，团仔穿中间通道直落）；DEMO 释放窗口为向右 x∈[700,740]；右端释放（x≥775 向右）团仔落碗右沿外距糖远会失败；未做真机触控/真实音频测试。

## 第 47 轮 1-13～1-24 重新复刻：按原版拆关截图逐关重做（2027-01-02）
- 用户反馈：「你根据拆分好的关卡录屏截图，把1-12后面的第一章节剩余关卡，逐个重新核对下，不符合的就重新复刻」。
- 原版依据：`analysis/reference/final/L13..L24.png`（原版 web 1280×900 初始布局）与 `analysis/reference/guide/by-level/1-13..1-24/{01-start..06-result}.jpg`、`meta.json`（本地分析产物不提交）。核对结论：旧 1-13..1-24 均为简化/近似复刻（缺 Roto 弧线搬圆木、双红气球、吊板木箱与双蓝壶、三绳三壶、双 Roto 接力、木屋团仔、气球绳网、双 Roto 木板、三爪叶杯与单蓝壶等），12 关全部按 final 布局 + 拆关帧重做。
- 逐关设计（以下坐标/字段均以 `levels.ts` 当前数据为准）：
  - **1-13 `carrier`**：糖果 (699,254) 悬吊于双锚 (697,98)/(841,94)，圆木盘 (842,256 r44)，三星 (592,269)/(426,544)/(617,694)，4 片叶（中央大斜叶/左下小叶/底部小叶/右下碗叶），团仔嘴 (850,790)。真实点按右下 Roto → 沿弧形圆点轨迹 (833,568)→(690,380)→(842,206) 抓走圆木飞向 (420,120) 并释放（`carrierReleaseVx:-450`），糖果甩出依次收三星滚入碗叶吃糖 3★500。新字段：`RotoDef.mode:'carrier'` + `carrierPath/carrierGrab/carrierEnd/carrierEndCtrl/carrierFlySec/carrierReturnSec/carrierLogRadius/carrierLogCarryDy/carrierCandyAnchor/carrierLogAnchor/carrierReleaseVx/carrierReleaseVy/carrierDotGap`；DEMO `dropRoto`。
  - **1-14 `swing14`**：双红气球 (765,139)/(845,139 r40) 吊糖 (810,315)，双圆木盘 (755,515)/(865,515 r42)，三叶（顶部弧叶/左平台/底部大波浪叶），团仔嘴 (440,490)，三星 (552,420)/(632,520)/(692,562)。点破右气球→糖与余球沿 `path` (810,315)→(760,500)→(692,562)→(632,520)→(552,420)→(470,455) 荡收三星悬停；再点破左气球吸向嘴 3★500。新字段 `swing14(candyStart/hover/path/balloonOffset/pathSec/logs)`；DEMO `popBalloon 1` + `popBalloon 0`。
  - **1-15 `cradle15`**：双锚 (537,136)/(740,136) 双可切绳吊板木箱 (560..745,455) 装着团仔 (635,395)，双蓝壶 (415,525)/(850,525)，U 形大叶，右端糖果 (825,765)，三星 (424,290)/(848,267)/(600,655)。先切左绳摆动收右上星，再切右绳解体补收左上/中下星落 U 叶，双壶吹到右端吃糖 3★500。新字段 `cradle15(anchors/ropeEnds/omStart/board/columns/starsForCut/midStar/swingSec/releaseSec/rideSec/releasePath/ridePath/debrisRest)`；DEMO `cutCradle 0/1`。
  - **1-16 `hang16`**：三锚 (560,80)/(563,390)/(735,248) 三可切绳吊糖 (562,258)，三蓝壶 (420,240)/(855,445)/(405,650)，长叶平台，团仔由 (545,690) 吹到 (790,735)，三星 (728,386)/(538,513)/(810,627)。依次切三绳后左下壶吹团仔沿叶到右端，糖果沿弧线收三星进嘴 3★500。新字段 `hang16(anchors/ropeEnds/candyStart/omStart/omEnd/omPath/candyPath/bowControl/blowSec/flySec/blowerIndex)`；DEMO `cutHang16 0/1/2`。
  - **1-17 `blow17`**：双红气球 (669,147)/(746,147)、糖 (708,231)、双垂挂圆木 (708,363 r46)/(705,515 r54)、双蓝壶 (445,462)/(850,231)、深绿大碗叶 (760,800 r140) 团仔 (760,700)，三星 (569,332)/(783,476)/(772,649)。点破右气球→下圆木坠落，余球带糖先左摆收左星、再借左壶右摆收中/右下星落碗吃糖 3★500。新字段 `blow17(balloons/upperLog/lowerLog/path/swingSec/blowBlowerIndex/bowl/omStart)`；DEMO `popBalloon 1`。
  - **1-18 `relay18`**：顶部弯枝双锚 (466,105)/(841,103)，左绳圆木 (470,256 r44)、右绳糖 (843,259)，中间叶台团仔 (670,455)，左下碗叶 (490,790)，双 Roto 上/下圆点轨道，三星 (472,529)/(836,509)/(482,771)。切两绳→下轨 Roto B 接糖沿下轨左飞，上轨 Roto A 接团仔沿上弧左飞，碗叶汇合吃糖 3★500。新字段 `relay18(anchors/log/omStart/platform/bowl/upperTrack/lowerTrack/rotoA/rotoB/candyPath/candySpeed/omPath/omSpeed/relayTimeoutSec)`；DEMO `cutRelay18 0/1`。
  - **1-19 `carry19`**：W 弯枝叶+顶锚 (655,98) 绳吊糖 (566,253)，菱形叶杯 (650,345) 内嵌蓝壶 (650,340)，圆木 (733,244)，红气球 (658,455) 吊 A 字木屋（顶 658,600、脚 570/758,700），碗叶团仔 (660,700)，右上 Roto 圆点弧轨，三星 (848,431)/(450,580)/(527,630)。切顶绳接糖入杯、点破气球→木屋解体、圆木落 (733,700)、蓝壶吹气、Roto 携糖过三星进嘴 3★500。新字段 `carry19(anchor/candyStart/candyHold/cup/blower/log/logEnd/balloon/balloonRopeEnd/frame/bowl/rotoStart/track/patrolSpeed/carryPath/catchSec/flySpeed/frameFallSec/logFallSec)`；DEMO `cutCarry19 0` + `popCarry19 0`。
  - **1-20 `lift20`**：底锚 (643,840) 绳吊糖 (641,705)+三红气球 (641,585)/(430,600)/(860,600)，左上蓝壶 (475,270)，Roto 圆点轨（出生点 635,300），右上团仔 (770,310)/(嘴 770,315)，四叶臂，三星 (639,453)/(433,608)/(728,612)。切底绳→三气球托糖上升收顶星，点蓝壶→吹运收左/右星进嘴 3★500。新字段 `lift20(anchor/ropeMid/candyStart/riseEnd/riseSec/balloons/blower/omStart/rotoStart/track/patrolSpeed/carryPath/carrySec/leafArms)`；DEMO `cutLift20 0` + `tapBlower 0`。
  - **1-21 `net21`**：四红气球 (424,301)/(566,240)/(708,254)/(866,309)，三圆木 (448,506)/(697,427)/(866,506 r55) 与糖 (565,425) 由木棍/绳网相连，顶/中/船/碗四叶，团仔 (600,730)，三星 (735,335)/(420,675)/(708,691)。依次点破左、右、上右、上左四球→圆木坠落带左右星，糖果弧线收右上星荡进嘴 3★500。新字段 `net21(balloons/logs/candyStart/omStart/ropeTargets/sticks/carryPath/carrySec/leaves)`；DEMO `popBalloon 0/3/2/1`。
  - **1-22 `relay22`**：双 Roto 携糖 (776,190)/圆木 (477,562 r46) 沿圆点轨道，上下木板 (680..886,258..282 / 398..604,660..684)、两竖柱 (908,275)/(356,690)、U 形叶椅团仔 (812,780)，两条可切绳锚 (722,262)/(572,660)，三星 (848,439)/(437,612)/(754,737)。切两绳→圆木落左下收星、糖上板滚落收右上星，Roto B 在 (840,530) 接糖绕右下星进嘴 3★500。新字段 `relay22(candyStart/logStart/logR/rotoAStart/rotoAPatrol/rotoBStart/rotoBTrack/ropeAnchors/logRest/topPlank/bottomPlank/leafBeds/pillars/uChair/...)`；DEMO `cutRelay22 0/1`。
  - **1-23 `cradle23`**：顶部弯叶托盘 (335..955,150..282) 内双蓝壶 (400,195)/(870,200)+双圆木 (653,203)/(772,202 r39)，悬吊木板 (637..803,465) 绕右绳 (790,452) 倾斜，左叶台糖果 (446,403) 绳连蓝环锚 (404,690)，底部微笑叶团仔 (798,672)，三星 (780,385)/(465,612)/(534,635)。切糖下绳与木板左绳→左壶吹糖上板收顶星、木板倾斜成滑道，糖果滑落绕弧收两星进嘴 3★500。新字段 `cradle23(candyStart/omStart/tray/blowers/logs/logBar/rope0Top/rope0Bottom/rope1Top/rope1Bottom/ropeFixedTop/ropeFixedBottom/plank/smallLeaf/bigLeaf/anchorRing/flyPath/slidePath/swingPath/...)`；DEMO `cutCradle23 0/1`。
  - **1-24 `claw24`**：Roto 携糖 (447,168)/(465,222) 沿圆点轨 (440..835,180)，三爪深绿叶杯+单蓝壶 (655,445)，左槽圆木 (568,338 r42)→右槽 (725,345)，底部宽叶碗团仔 (648,655)，三星 (573,342)/(718,344)/(808,481)。切糖与圆木间绳、点蓝壶→圆木被吹到右槽收双星，糖果弧线收右下星落碗吃糖 3★500。新字段 `claw24(track/rotoStart/rotoEnd/rotoSec/candyStart/omStart/rope0/claw/blower/logStart/logEnd/logR/logPath/candyPath/candyToMouthPath/bowl/bowlThickness)`；DEMO `cutClaw24 0` + `tapClaw24 0`。
- 实现总览（`levels.ts` / `CandyRope.ts` / `render.ts`）：
  - `levels.ts`：`RotoDef` 扩展 `mode:'carrier'` 与 `carrier*`，新增 `Swing14Def`、`Cradle15Def`、`Hang16Def`、`Blow17Def`、`Relay18Def`、`Carry19Def`、`Lift20Def`、`Net21Def`、`Relay22Def`、`Cradle23Def`、`Claw24Def` 及 12 关完整数据；`LEVEL_SOLUTIONS['1-13'..'1-24']` 改为 `dropRoto`/`popBalloon`/`cutCradle`/`cutHang16`/`cutRelay18`/`cutCarry19`+`popCarry19`/`cutLift20`+`tapBlower`/`popBalloon`(net21)/`cutRelay22`/`cutCradle23`/`cutClaw24`+`tapClaw24` 等新 demo action；自写中文 hint。
  - `CandyRope.ts`：12 关各自独立 runtime 状态机（`loadLevel` 完整复位、真实 pointer 命中点气球/点蓝壶/切绳滑动/点 Roto、DEMO 动作、`hintSnapshot` 与 `window.__candyReplica` 状态暴露、失败自动重开与重来复位），不影响 1-1..1-12 既有行为。
  - `render.ts`：12 关专用原创程序化绘制（复用 `drawRelay18Roto`/`drawWoodSlice`/`drawAnchor`/`drawBlowers`、`drawCarrierRig` 等），不加载原版素材。
  - 相机修复：`levelCameraBounds()` 纳入 1-13..1-24 全部新字段（轨道/路径/托盘/木板/叶碗/蓝壶等）包围盒；`loadLevel` 的 `wantsSafeInsets` 扩到 `1-6` + `1-13..1-24`，同时启用 `UI_TOP_INSET_16=120` 与 `UI_BOTTOM_INSET_16=84`，横屏底部不被道具栏遮挡、竖屏顶部不被 HUD 遮挡（1-1..1-12 取景未改）。
- 手机操作：三视口 desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸；每关真实鼠标/触摸输入均可 3★500；底部 7 道具按钮 ≥44×44 不重叠；未做真机触控/真实音频测试（CDP 触摸模拟）。
- 与原版差异/说明：全部为同风格原创程序化简略造型（非描摹、非原版素材）；单关以确定性时间轴/运动学链代替原版物理自由模拟，但布局、机关元素、真实交互与拆关帧一致；蓝色吹风壶/气球/圆木/星/团仔坐标按原版 382×854 视频换算到 1280×900 世界坐标。

## 第 45 轮 1-12 Roto 紧抓团仔贴合（2027-01-02）
- 依据：用户反馈「小飞侠和角色的距离还是大，让它们更紧些，显示出真实的抓拽感」，附截图：顶部圆点轨道上的 Roto 与下方团仔之间红框标出空隙；背景下方有两条圆木链与碗叶，对应第 1 章 1-12（Roto `mode:'omNom'`、`carryFromStart:true`）。
- 根因：1-12 为配合圆木盘尺寸，团仔与 Roto 绘制都按 0.58 缩放（`render.ts` `omScale=0.58` / `bodyScale=0.58`）；原 `roto.omNomDy=77` 时 Roto 脚底 `roto.y + 34.5×0.58 = roto.y+20.0`，团仔头顶约 `roto.y + 77 − 74.6×0.58 = roto.y+33.7`，仍有约 13.7 世界单位空隙。
- 改动（仅 `levels.ts` 一行；`render.ts`/`CandyRope.ts` 未改）：1-12 `roto.omNomDy: 77 → 54`。此时团仔嘴 `roto.y+54`，头顶约 `roto.y+10.7`，Roto 脚底 `+20.0` 压入头顶约 9.3 世界单位（身体底部亦覆盖头顶），形成紧抓悬吊感；团仔嘴/下落起点 y=179（较原 202 高 23），三星 (645,334)/(649,518)/(650,608)、落碗 779、圆木链释放/失败/重开流程与 DEMO 3★500 均保持通过；1-10 `omNomDy` 维持第 44 轮的 104 不变。
- 手机/桌面操作：未改操作与教程；Roto 携带团仔时点按 Roto/团仔释放，鼠标/触摸三视口一致。
- 验证/发布记录见 REVIEW.md 第 45 轮。

## 第 49 轮 1-12 圆木链手动割绳机制修复（2027-01-02）
- 依据：用户反馈「1-12的机制有点问题，原版游戏需要自己先割断绳子，但现在项目里绳子我割不断」；对照原版逐帧 `analysis/reference/guide/by-level/1-12/{01-start,02-action}.jpg`、`sheet.jpg`（292s 完整 W 两条圆木链 → 296s 链已断成左 2 盘 + 右 1 盘并向两侧垂落），确认原版需玩家先划过链绳割断（随后/同时点按 Roto 放开团仔），而第 46 轮实现为 `dropRoto()` 自动断链、`cutAlongSegment()` 不检测圆木链，导致玩家划绳无效。
- 改动（`levels.ts` / `CandyRope.ts` / `render.ts`；第 45 轮 `omNomDy: 54` 紧抓贴合与 1-10 行为不变）：
  - `render.ts`：`LogChainRuntime` 新增 `cutSegments: boolean[]`（长度 = 圆木盘数 + 1，对应 `anchor0→logs[0]→…→logs[n-1]→anchor1` 各段，与 `linkLen` 同序）；`drawLogChains()` 不再按 `active` 固定左/右切片，而是统一遍历全部节点逐段绘制，`cutSegments[s]===true` 的段跳过留出断口；全部未割时与旧画面一致。
  - `CandyRope.ts`：`loadLevel()` 初始化 `cutSegments` 全 false；`cutAlongSegment()` 新增圆木链各段线段检测（与普通绳相同 `cutTolerance`，用当前节点坐标，命中可同时割断多条链/多段，不提前 return）；新增 `chainCutSegment()`（默认断段 = `min(n, max(1, ceil(n/2)))`，1-12 两条 3 盘链均为段 2，即中盘→右盘）、`logChainSegmentEndpoints()`、`cutLogChainSegment()`：标记该段 `cutSegments[s]=true`，首次割断时激活该链（`active=true`、`chainsActive=true`）并按断段给左侧圆木盘 `vx=-CHAIN_RELEASE_PUSH`、右侧 `vx=+CHAIN_RELEASE_PUSH`（vy=0，沿用 260 初速）；播放纤维粒子与 `cut` 音效、`endIntro()`。
  - `dropRoto()` 移除自动调用 `activateLogChains()`（旧方法删除）；点按 Roto/团仔只松开团仔并记录释放时间/落碗标志，不再改变链或 `cutSegments`。玩家可在 Roto 携带期间先割绳，链会开始垂落。
  - 物理：`solveLogChains()` 去掉固定 `split` 跳过，改为仅跳过 `cutSegments[s]` 为 true 的段，其余段保持原 PBD 链节约束；`updateLogChains()` 携带时仍同步团仔位置，但只有「未激活任何链且仍携带」才提前 return，所以携带期间割绳会模拟链垂落，未割绳直接放团仔时也继续积分下落；`collideOmNomChainLogs()` 移除 1-12 直落豁免，未激活完整 W 的圆木盘按 `invLog=0` 不可推动静态圆阻挡团仔（推出并反射团仔速度），已激活链保留原双体碰撞。未割绳直接点 Roto 放团仔会被完整圆木链挡住并按 6s 超时/落地规则失败，无法跳过割绳过关。
  - `levels.ts`：1-12 `hint` 改为原创中文「先划断两条圆木链中间的绳子，让圆木盘向两侧垂落让出通道；再点按小飞侠松开团仔，团仔穿过三颗星落进碗里吃糖。」；`SolutionAction` 新增 `{ kind:'cutChain'; chain:number; segment?:number }`；`LEVEL_SOLUTIONS['1-12']` 改为先 `cutChain` 两条链（间隔 0.35s）→ 等 Roto 携带且 `dir===1`、`x∈[700,740]` → `dropRoto` → 等三星收齐且团仔停落 → wait 2s；`CandyRope.ts` 的 `isHintActionDone`/`guideForHintAction`/`performDemoAction`/`demoActionLog` 接入 `cutChain`（提示显示沿目标链段划动引导；演示用真实 `demoDispatchSwipe` 划断）；`HintSnapshot`/`hintSnapshot()` 新增 `chainStates: [{ active, cutSegments }]` 保留原 `chains` 字段。
- 手机/桌面操作：三视口均支持真实滑动划断链绳（desktop 鼠标、mobile 390×844 / landscape 844×390 触摸）；未割绳时点 Roto/团仔会被完整圆木挡住失败；先划断两链后点 Roto 释放，团仔穿过三星落碗吃糖，3★500。
- 验证/发布记录见 REVIEW.md 第 49 轮。


## 第48轮：第二章沙漠主题与 2-1..2-4 1:1 重排
- 原创程序化沙漠峡谷/岩台主题：`render.ts`（`DrawState.chapter`、`drawDesertBackdrop`、`drawRockLeaf`、`drawWater` 第二章色调）与 `CandyRope.ts` 同步 `view.chapter`（提交 24e2bcd）；纯程序绘制，不使用原版素材。
- 关卡坐标改用指南 382×854 帧映射 `G(px,py)=(round(1.575*px+340), round(1.575*py-222))` 与 `gleaf`；垂直岩柱用 `kind:'wall', centerline:true`，避免超大 thickness 水平胶囊。
- 2-1..2-4 重排要点：2-1 单绳摆落、双岩台；2-2 上/下红绳分时生效 + 左岩柱与右平台；2-3 气球升空 + 右侧岩壁/红绳（starRadius 195）；2-4 上/下红绳、团仔左下红绳起点（mouth G(70,562)）与切绳解法（切绳0→1.5s→切绳1）。
- 2-5..2-24 仍待按指南继续重排（下一轮）。


## 第50轮：1-14 点破气球后圆木吊绳修复
- 问题：`render.ts` 的 `drawSwing14Ropes` 在 `alive < 2` 时直接 return，点破一只气球后糖果与双圆木盘之间的吊绳立即消失，与指南 02-action 不符。
- 修复：`alive === 2` 保持 X 菱形双圆木绳；`alive === 1` 按 `attachedIdx = 1 - remIdx` 只画剩余气球经糖果对应圆木盘的绳，并在该圆木盘未到 `rest`（距离 > 6）时保留，落定后收起；被释放圆木无绳。DEMO 改为先点破左侧气球（`popBalloon` 0）再点破右侧（1），与原版 01-start→02-action→03-mid 流程一致。

## 第 51 轮 1-13 小飞侠直线轨迹与圆盘绳割断修复（2027-01-02）
- 依据：用户反馈「1-13关卡复刻也有问题，小飞侠的轨迹不对，另外绑着圆盘的绳子割不断」；对照原版 `analysis/reference/guide/by-level/1-13/{01-start..05-late}.jpg`、`final/L13.png`：圆点轨迹为 (833,568)→(553,221) 的直线（拟合 x=0.826y+371，穿过顶星 (592,269)）；玩家划断右侧圆盘绳后圆盘竖直落到下方等待的 Roto 手中，Roto 沿直线点线携带圆盘飞到左上端放下（圆盘消失）后空手返回起点；划断左侧糖果绳后糖果向左穿三星滚入右下碗叶 3★500。
- 改动（`levels.ts`/`CandyRope.ts`/`render.ts`）：
  - `levels.ts`：1-13 `roto.carrierPath` 改为 `[ (833,568), (693,394.5), (553,221) ]`（控制点取中点=直线），`carrierEnd` `(553,221)`、`carrierEndCtrl (693,394.5)`、`carrierFlySec: 1.8`、`carrierReturnSec: 0.8`，`carrierGrab (842,256)`/锚点/`carrierReleaseVx -450` 保持；`hint` 改为自写中文「先划断右边绑着圆木盘的绳子，让小飞侠接住圆木盘带走；再划断糖果绳，糖果会穿过三颗星滚进团仔嘴里。」；`SolutionAction` 新增 `cutCarrierRope`（0=糖果绳，1=圆盘绳）；`LEVEL_SOLUTIONS['1-13']` 改为 `cutCarrierRope 1 → wait 0.9 → cutCarrierRope 0 → wait 4.5` 并更新 note。
  - `render.ts`：`RotoRuntime` 新增 `carrierCandyRopeCut/carrierLogCut/carrierLogFalling/carrierLogVy/carrierLogGone`，carrier 状态改为 `wait/carry/return/done`；`drawCarrierRig()` 圆点仍按 `carrierPath` 三点采样（现为原版直线点线），糖果绳仅 `!carrierCandyRopeCut` 绘制、圆盘绳仅 `!carrierLogCut && !logHeld` 绘制、圆盘在 `carrierLogGone` 后不绘制；锚点/圆木盘/碗叶团仔原创绘制不变。
  - `CandyRope.ts`：`cutAlongSegment()` 新增 1-13 绳索检测（同普通绳容差），`cutCarrierRope()` 处理两条绳：糖果绳（锚 (697,98)+14 → 糖果 (699,254)-24）命中置 `carrierCandyRopeCut/released` 并给糖果 `vx=carrierReleaseVx -450, vy=0`（之后走正常重力/叶片/收星/进碗）；圆盘绳（锚 (841,94)+14 → 圆盘顶）命中置 `carrierLogCut/carrierLogFalling/logVy=0`；均粒子/音效/endIntro。`updateRoto()` carrier：`wait` 停在起点，圆盘受重力下落并 x 对齐 Roto，到 `y>=roto.y+50` 接住进入 `carry`；`carry` 1.8s 沿 `carrierPath` 直线携带圆盘（`logY=roto.y+50`）飞行，到终点置 `carrierLogGone=true` 进入 `return`；`return` 0.8s 空手沿直线返回起点进入 `done`。`update()` 1-13 钉住糖果条件改为 `!carrierCandyRopeCut`；`handleTap()`/`dropRoto()` 禁用旧点按 Roto 飞向顶部圆盘；提示/演示 `isHintActionDone`/`guideForHintAction`/`performDemoAction`/`demoActionLog` 接入 `cutCarrierRope`（真实 swipe 划绳）；`HintSnapshot.roto` 暴露 carrier 新字段。
- 手机/桌面操作：三视口均支持真实滑动划断圆盘绳/糖果绳（desktop 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）；点按 Roto 不再触发旧飞行；先划圆盘绳→落手→沿直线携带→返回，再划糖果绳→3★500；未割圆盘绳只划糖果绳时糖果仍可通关但不演示完整机制；重开复位。
- 验证/发布记录见 REVIEW.md 第 51 轮。


## 第 52 轮 1-15 喷壶吹动秋千、糖果位置与秋千美术重做（2027-01-02）
- 依据：用户反馈「1-15关卡也有问题，按喷壶没吹动秋千左右晃动，糖果也没放到正确位置。另外秋千有点小，重新做下美术素材」；对照原版 `analysis/reference/final/L15.png` 与 `analysis/reference/guide/by-level/1-15/{01-start..05-late}.jpg`：双锚点 (537,136)/(740,136) 悬吊木吊椅，点按左右蓝色喷壶吹风推动秋千左右摆动（左壶向右、右壶向左）经过左右上星收星；划断吊绳后团仔落 U 形厚叶，由喷壶沿叶送到右内弯糖果（中心约 819,754）；原版吊椅座板宽厚、两侧高立柱带蓝色金属弯把手、团仔视觉明显小于座板。
- 改动（`levels.ts` / `CandyRope.ts` / `render.ts`）：
  - `levels.ts`：1-15 秋千放大居中——`board {x1:525,y1:468,x2:775,y2:468,thickness:32}`（宽 250）、`columns [{x:545,y1:348,y2:468,width:30},{x:755,y1:348,y2:468,width:30}]`、`ropeEnds (545,350)/(755,350)`、`omStart (650,405)`；`candy/mouth (819,754)`；`leaves[0].thickness` 36→64 并微调右内弯点 `(815,760)/(842,690)/(860,560)` 托住糖果；`blowers (420,530)/(855,530)` 方向 `(1,-0.28)/(-1,-0.28)`；`hint` 改为自写中文「点按左右蓝色喷壶把木秋千吹得左右摆动，收两侧星星；再划断吊绳让团仔落到大叶上，喷壶会把它送到右端吃糖。」；`LEVEL_SOLUTIONS['1-15']` 改为 `tapBlower 0 → waitFor stars[1].collected → tapBlower 1 → waitFor stars[0].collected → cutCradle 0 → wait 0.45 → cutCradle 1 → wait 4.5` 并更新 note（3★500）。
  - `CandyRope.ts`：`Cradle15Runtime` 新增 `swayAngle/swayVel/swingBaseX/swingBaseY`；`tapBlower()` 对 1-15 吹风时长下限 0.75s，`stage==='idle'` 时按 `dirX` 给 `swayVel += sign * 1.1` 冲量；`updateCradle15()` idle 改为阻尼摆 `swayVel += (-(GRAVITY/R) sin(swayAngle) - 0.85 swayVel + windAcc) * h`（R≈269.3、g/R≈7.06、吹风 `windAcc = sign * 1.85`、`maxSway=0.65`），同步 `mouth`、`delta=-swayAngle`、`collectStars(omX,omY)`（1-15 `starRadius:115`，左右上星在摆过约 ±0.52~0.58 rad 时收集），未断绳时 `ropesCut` 保持 false、`stage` 仍 idle；第一刀 `cutCradle15` 从当前摆动位置相对剩余锚点计算 `swingFrom` 并用 `swingBase` 连续过渡不瞬移（目标星已收时不强行甩动），第二刀沿用 release→ride→win；`cradle15RopeSegment()` idle 按 `-swayAngle` 旋转绳端点，真实滑动可切摆动中的绳；新增只读调试 `cradle15State`（`stage/ropesCut/omX/omY/swayAngle/swayVel/ropeSegs/blowers/stars` 等）与 `hintSnapshot.cradle` 暴露摆角。
  - `render.ts`：`Cradle15Draw` 增加 `swayAngle/swayVel`；`drawCradle15` 未 broken/idle 时整体绕双锚点中点 `(638.5,136)` 按 `rot=-swayAngle` 旋转绳、立柱、座板、把手与团仔；重写 `drawCradleWood`（圆角暖橙木料渐变、多层木纹曲线、木节、钉帽、双线描边、底影、浅色中央板面，250×32）与 `drawCradleHinge`（浅蓝金属渐变弯曲把手+高光+描边+铆钉），补绳结/缠绕细节；1-15 团仔视觉缩放 0.8；`drawBlowers` 沿用 def 方向；其它关卡绘制不变。
- 手机/桌面操作：桌面鼠标与手机竖屏 390×844 / 横屏 844×390 触摸均可真实点按左右喷壶使秋千左右摆动收两侧星、真实滑动划断两根吊绳落到厚叶并通关 3★500；重开复位。
- 验证/发布记录见 REVIEW.md 第 52 轮。



## 第53轮：1-14 圆木盘吊绳必须手动划断修正
- 纠正第50轮误解：原版视频 4fps 帧显示点破气球后两根圆木绳仍保留、圆木盘随糖果摆动；约 340.25s 玩家白色斜线滑过两根绳才同时割断，左圆木盘落到底部大叶、右圆木盘坠出屏幕下方。
- 实现：`CandyRope.ts` Swing14Runtime 增加 cut/vx/vy/gone 与吊摆角；未割断圆木用固定绳长随糖果摆动，划断后自由落体/落下；`cutAlongSegment` 对 1-14 检测 candy→log 绳段（一次滑动可断两根）；新增 `cutSwingLog` SolutionAction（isHintActionDone/guideForHintAction/performDemoAction 全分支）；`render.ts` `drawSwing14Ropes` 按每个 log 的 cut 状态画绳、不再看气球存活数；`levels.ts` 1-14 hint/solution 改为 popBalloon0→wait0.9→cutSwingLog0/1→waitFor三星+悬停→popBalloon1。



## 第54轮：1-13 糖果割绳竖直下落并落到圆木盘随行
- 根因：cutCarrierRope(0) 把糖果 vx 强制设为 carrierReleaseVx=-450，导致割绳后向左飞；原版 313.0s 割绳后糖果竖直下落，314.0-315.0s 落到 Roto 举起并沿直线轨迹上移的圆木盘顶上，随后从盘左滚落。
- 实现：cutCarrierRope(0) 改为 candy.vx=0, candy.vy=0；RotoRuntime 增加 carrierCandyOnLog/carrierCandyDropped；carrier 携带圆木盘时检测竖直下落的糖果落到盘顶并吸附随行（stepPhysics 跳过重力/碰撞并同步位置收星）；carrierT>=carrierDropT 或路径终点前释放（carrierDropVx/Vy）；RotoDef 新增可选 carrierDropT/carrierDropVx/carrierDropVy/carrierCatchTol，1-13 取 0.8/-230/-20/0；solution 改为 cutCarrierRope1 → wait1.15 → cutCarrierRope0 → waitFor 三星+candyEaten → wait2.5，hint/note 更新。


## 第53轮（B1 后续关卡 1-16..1-18 真实物理返工）
- 范围：后续关卡逐关 1:1 复查并重做 B1 的 1-16、1-17、1-18，均为真实物理 / 真实交互（非脚本补间）；1-13/1-14 并行轮次改动已合入同一构建，保留原 1-13 竖直下落落盘随行与 1-14 圆木绳手动割断。
- 1-16：三锚点三吊绳（顶 (560,80)、右 (735,248)、下 (563,390)），糖 (562,258)，三蓝壶 (420,240)/(855,445)/(405,650)，星 (728,386)/(538,513)/(810,627)，团仔沿长叶 path 起点 (545,690) 终点 (790,735)，嘴半径 90、starRadius 115；绳约束改为能量守恒最大长度投影（消除弹簧+投影注入能量），仅真实滑动切绳（点按不切）。三视口真实指针 3★ 流程：切顶绳→右摆收右上星→切右绳→左摆收左星→点左下蓝壶送团仔到右端→切底绳/风送糖收右下星进嘴；DEMO 3★500。
- 1-17：双红气球 (668,143)/(744,143) r40 可逐颗点破，糖 (710,242)、上圆木 (705,357,r45)、下圆木 (700,513,r57) 串链；蓝壶左 (450,470) 朝右上、右 (845,235) 朝左下；叶碗改中心 (785,895,r105) 不再遮第 3 星，团仔 (770,725)、嘴半径 72、starRadius 80；气球队列按质量配平升力（每球 6080 力 / 气球加速度 12160）实现双球及破一球后中性浮力，真实风场推动链、首次破球下木脱开坠落。真实 3★ 流程：破右球→右壶吹向左下收左星→左壶吹向右上到嘴上方→破左球竖直落收右星/底星进嘴。
- 1-18：左右钉 (466,105)/(841,103) 双绳可分别滑动切，左圆木 (470,256,r44)、右糖 (843,259,r31)；中叶台团仔 (650,412)、左下碗 (490,815)/嘴 (490,825)；Roto A/B 沿上/下点线真实往返与抓取/携带/释放（上轨 (430,385)→…→(845,520)，下轨 (835,595)→…→(495,605)，紧贴偏移 20/30）；圆木撞落团仔→Roto B 接住送碗；切右绳糖落 Roto A 带回左端释放，竖直穿左星 (472,529)/底星 (482,771) 进嘴；增加圆木松手区防重抓与糖果释放冷却/接糖区防循环；负向只切右绳不通关。
- 操作与验证：桌面鼠标与手机竖屏 390×844 / 横屏 844×390 触摸均使用真实指针事件完成三关；复核记录见 REVIEW.md 第53轮（B1 1-16..1-18）。



## 第55轮：1-13 小飞侠带圆木循环巡回与圆木推挤（糖果不再吸附）
- 根因：第54轮把糖果吸附到圆木盘顶并随 Roto 上移（渲染与 Roto 重叠，看起来“跑到小飞侠那”）；且 `carrierT>=1` 时置 `carrierLogGone=true`、`logHeld=false`、Roto 空手 `return→done`，圆木在顶端消失且不巡回。对照原版 1-13 视频 312.0-320.0：划断右圆木绳→圆木掉到 Roto 下方；Roto 带圆木沿点线轨道左上→顶端稍停折返→带圆木右下返回并循环；圆木全程可见；回程向右下移动时圆木可把左侧糖果向右推；糖果保持独立物理，不被吸附/瞬移到 Roto 或圆木中心。
- 实现（`CandyRope.ts`）：`updateRoto` carrier 状态机改为 `wait`（右绳断、圆木落到 Roto+(dx,dy) 被接住）→`carry`（p0→p2，carrierFlySec 1.8s）→顶端停 0.2s→`return`（p2→p0，carrierReturnSec 0.8s）→底端停 0.2s→`carry` 无限循环；`logHeld` 全程 true、`carrierLogGone` 始终 false；新增 `logCarryDx/logVx/logVy/carrierPauseT/carrierCandyRollOffT` 字段。删除 `carrierCandyOnLog` 吸附、`releaseCarrierCandy` 与 stepPhysics 骑盘同步返回；新增 `pushCarrierCandyByLog()` 运动学圆形推挤：接触半径 `logR+12`，重叠沿法向推出，圆木法向压入时加法向冲量，切向按 0.25 速度差拖拽；`carrierCandyDropped` 后跳过推挤。上程圆木从右下顶糖沿大斜叶向左上，回程向右下把左侧糖果向右推；糖果独立重力/叶片/收星/嘴判定，不吸附不瞬移。顶端滚落：`state==='carry' && carrierT>=carrierDropT` 且糖果在圆木附近（≤ `logR+CANDY_RADIUS+60`）时触发一次轻推 `vx=carrierDropVx, vy=carrierDropVy` 并置 `carrierCandyDropped=true`、`carrierCandyRollOffT=0.35`；`collideLeaves` 在该 0.35s 内跳过糖果叶片碰撞，让糖果越过叶尖从左侧脱离，随后恢复正常物理。
- 实现（`levels.ts` 1-13）：`RotoDef` 新增可选 `carrierLogCarryDx`；1-13 取 `carrierLogCarryDx: 31`、`carrierLogCarryDy: 55`（圆木位于 Roto 右下，糖果位于圆木左上/左侧，避免与 Roto 重叠）；大斜叶 points 改为 (505,290)/(616,447)/(734,613)、thickness 44（更贴近原版布局并让圆木沿叶缘顶糖）；`starRadius: 100`（开局距顶星 108 不误收，途中经过再收）；`leafFriction: 0.6`；`carrierDropT: 0.7`、`carrierDropVx: -360`、`carrierDropVy: -180`；hint 与 `LEVEL_SOLUTIONS['1-13'].note` 更新说明巡回、圆木推挤、回程向右推与顶端左滚；solution 保持 cutCarrierRope 1 → wait 0.9 → cutCarrierRope 0 → waitFor(三星+candyEaten, maxMs 9000) → wait 2.5。
- 实现（`render.ts`）：`RotoRuntime` 新增 `carrierCandyRollOffT`（接口与 view 同步）；圆木盘在 `!roto.carrierLogGone` 时全程绘制（carrier 循环中恒 true，不再消失）；未新增美术/音频/依赖。
- 桌面/手机：桌面键鼠/触控、手机竖屏 390×844 与横屏 844×390 使用同一套真实划绳与物理逻辑；smoke 结果见 REVIEW 与发布记录；重开状态复位。

## 第56轮：1-13 圆木回落与上升同速、大斜叶贴近圆木路径消除漏糖缝隙
- 根因：1-13 `carrierReturnSec: 0.8` 远小于上升 `carrierFlySec: 1.8`，圆木回落明显快于上升；大斜叶 points (505,290)/(616,447)/(734,613) 的碰撞顶缘（points 即上缘）距圆木巡回路径约 90~100 世界像素，超过糖果直径（约 52），圆木与大斜叶之间形成大缝隙，糖果在顶推途中可从缝隙漏出。原版圆木沿大斜叶上缘滚动，两者间隙很小。
- 实现（`levels.ts` 1-13，其余逻辑/参数/解法保持不变）：`carrierReturnSec: 0.8 → 1.8`，使回落与上升同速（两端停顿仍各 0.2s）；大斜叶 points 改为 (544,309)/(660,452)/(824,656)，`thickness: 44` 不变，上缘贴近圆木巡回路径下方、缝隙远小于糖果直径，同时保持圆木盘在叶缘上方滚动的视觉关系。
- 验证：1-13 DEMO 3★500、IDLE 0★0 通过；回归 1-12/1-14/1-15 通过；探针确认回程耗时与上升一致、圆木全程可见、回程仍可将糖果向右推（x 699→739→809，vx 最高约 +482），上程糖果不再从圆木与大斜叶缝隙漏出并收齐三星；截图 `r55-13-A-2.png`、`r55-13-B-top.png` 显示圆木紧贴大斜叶上缘、间隙明显缩小。

## 第53轮（后续关卡 1-19 1:1 真实物理返工）
- 1-19 按原版画面/坐标重排并改为真实物理与真实交互（非脚本补间）：顶部吊绳划动切绳；糖果落上叶杯；点按 Roto 沿点线弧飞行真实抓取；Roto 携带圆木撞木屋，木屋刚体散架；圆木沿团仔右侧滑落并在底部碗叶右侧 `(733±60,755±45)` 内 resting；红气球脱离后真实浮力上浮；Roto 携带糖果沿 carryPath 经真实接触收齐 3 星并送到团仔嘴 `(680,744)`，3★500 过关；失败/重开复位完整。
- 主要改动：`levels.ts` 1-19 坐标/数据/解法（tapRoto19 + cutCarry19，删除 popCarry19）；`CandyRope.ts` `updateCarry19`/`tapRoto19` 等真实物理（顶绳、叶杯、圆木、木屋碎块、气球、Roto 轨迹抓取搬运、圆木-团仔-碗碰撞静置）；`render.ts` 1-19 动态绘制；本地验证脚本 `.zcode/tmp/verify-1-19-r53.mjs`（不提交）。
- 操作与验证：桌面鼠标与手机竖屏 390×844 / 横屏 844×390 触摸均使用真实指针事件；复核记录见 REVIEW.md 第53轮复核（后续关卡 1-19 1:1 真实物理返工）。

## 第57轮：1-14 断绳圆木下落增加草块/叶片碰撞（不再穿模）
- 根因：1-14 `updateSwing14` 断绳圆木分支没有任何叶片碰撞。log0 仅靠 `y>=560` 弹簧拉向 rest(495,655) 并在 `y>=ry` 硬吸附；log1 从 (865,515) 直接自由落体到 `y>1080` 消失，会竖直穿过大叶片/草块（leaf3 上缘约 x700..910,y620..650）。原版视频 336-340s：断绳后左圆木沿大叶上缘滚到左侧停稳，右圆木沿叶面向右滚出叶尖再落出屏幕。
- 实现（`CandyRope.ts` `updateSwing14` 断绳圆木分支）：积分后对 `this.leafSegs` 做圆（半径 `rt.r`）vs 胶囊（中心线 points+thickness/2、半径 thickness/2）碰撞：计算最近点并沿法向推出，法向速度反弹系数 0.15（`1.15`），切向速度按 `1-exp(-3h)` 摩擦衰减，`rt.rot += vt*h*0.02` 滚动；记录 `touched`。log0 仅在真实接触叶片时施加归位弹簧 `rt.vx += ((lg.rx - rt.x) * 7.0 - rt.vx * 4.5) * h`，当 `|x-rx|<10 && |y-ry|<18 && speed<180` 时停稳吸附到 (495,655)；删除旧的 `y>=560` 弹簧与 `y>=lg.ry` 硬吸附。log1 接触叶片时加轻微向右滚动助力 `rt.vx += 55*h`，顺叶面滚出右端叶尖后继续下落，`y>1080` 标记 gone/settled。其余 1-14 糖果/气球/星星/DEMO 逻辑及其他关卡不变。
- 验证：断绳后两圆木均与叶面碰撞（探针对叶片上缘最小净空 0.7px、从未穿入），左圆木沿叶滚动到 (495,655) 停稳，右圆木沿叶滚到右端叶尖后落出屏幕；1-14 DEMO 3★500、IDLE 通过，回归 1-12/1-13/1-15 与并行 1-19 通过。

## 第58轮：1-14 圆木初始放在大叶草块上（几何/半径/位置+未断绳圆木叶片碰撞）

1-14 的大叶（seed:143）points 改为 7 点 (360,750)(485,748)(592,704)(710,603)(790,580)(852,577)(908,618)，thickness 32，草块轮廓更平缓；swing14.logs 改为 {754,536,r54,rest:499,688} 与 {872,536,r54,rest:1130,900}，两根初始圆木底部贴合叶面，确保开局视觉与物理一致。未断绳圆木随糖果摆动时按顺序分段（≤8px/段）对 leafSegs 胶囊做推出，避免单帧直接穿过叶片；左圆木断绳后以弹簧 60、阻尼 12 平滑吸附到 rest 停稳，右圆木加助力 140 滚出叶尖后消失。

## 第59轮：1-14 未断绳圆木留在草块上（松弛绳约束）

未断绳圆木不再按固定绳长硬挂在糖果上摆动；改为停在叶面原位，仅当圆木到糖果距离超过初始绳长 L 时才沿绳方向被拉到半径 L 并沿 leafSegs 顺序分段推出（≤8px/段），绳松时保持原位不穿叶；点破气球后圆木仍留在草块上，割双绳后左木沿叶滚到 (499,688) 停稳、右木滚出右叶尖消失。

## 第53轮（1-20 真实物理 1:1 返工）
- 1-20 按原版布局/坐标重排：底钉 (640,839)、糖 (641,700)、三红气球左 (433,598)/中 (641,595)/右 (859,606) r40、蓝壶 (480,260)、Roto (637,295) 沿点线右上、团仔/嘴 (780,315) r78、星 (639,453)/(433,608)/(728,612)、叶臂四条。
- 真实交互/物理：底绳仅真实滑动切（点按不切）；三气球可逐一点破，独立提供净升力 1700、真实绳约束 + 二次空气阻力；未切底绳糖果限制初始位；切绳后三球上升，逐球破改变升力/漂移轨迹；蓝壶真实点按产生右下风场（非通关开关）；真实碰撞并按真实距离收星（starRadius 115）；左星位于左气球处，点破左气球时收集隐藏星（初始间距 10≤45 真实事件），顶/右星由糖果真实路径收集；Roto 沿点线慢速巡逻，必须等糖果真实收齐 3 星（sceneCollected≥3）才真实抓取并沿点线搬运到嘴，3★500 过关；不强制补星/不强制过关；重开完整复位。
- 改动：`levels.ts` 1-20 数据/hint/真实动作解法；`CandyRope.ts` `updateLift20`/`tryTapLift20`/`lift20CutAlong`/debug getter 真实物理与 Roto 搬运；`render.ts` 未改（沿用现有动态字段）；`.zcode/tmp/verify-1-20-r53.mjs` 本地验证脚本不提交。
- 操作与验证：桌面鼠标与手机 390×844 / 844×390 触摸真实指针；复核记录见 REVIEW.md 第53轮复核（1-20 真实物理 1:1 返工，2027-01-02）。

## 第60轮：1-14 点气球后圆木沿大叶滑动不重合

未断绳圆木改按大叶上缘高度场（7 点折线）逐帧滑动：绳松（距糖果 ≤ L+0.8）时冻结并贴在叶面 restY=topY-r；绳紧时沿绳方向以弹簧拉 x、限速 500，y 始终贴叶面，不再悬空。新增双圆木圆-圆碰撞，最小中心距 r0+r1=108，已 settled 只推另一根，并沿法向消去接近速度。点气球后两木沿叶面左滑、相邻而不重合。

## 第61轮：1-14 点气球后圆木偏移带动糖果（物理摆，取消糖果先左移脚本路径）

点破第一颗气球后不再让糖果按 path 先左移。左圆木未切时 1.8s smoothstep 沿大叶上缘滑到 rest 位，右圆木未切也按断绳滚动逻辑沿叶右滚出叶尖落下（gone）；两根绳索在未切断前保持显示、圆木 gone 后才隐藏。糖果改为绳长约束物理摆（浮力 200、阻尼 1.0，锚点未切左圆木），被拉紧沿弧线荡过三星并悬停 hover (558,468)；再点破第二颗气球糖果落入团仔嘴。1-14 解法改为只点两颗气球，不再需要割绳。

## 第53轮：1-21 真实物理 1:1 返工
- 1-21 按原版布局：四红气球 (436,318)/(569,248)/(718,269)/(875,322) r40；三圆木左 (455,516,r44)/中 (707,449,r41)/右 (869,520,r41)；糖果 (572,431)；三条棕色连接绳 log0-candy、candy-log1、log1-log2 可真实划断（单点不切）；四气球独立点破；顶叶 (585,135,r108)、中叶 (590,575,r78)、船形叶 (855,655,rx85,ry38)、浅凹底碗 x515..735 top790 bottom880；三颗星 (728,333)/(420,679)/(708,691) 仅真实接触收（圆木同样接触收星）；团仔嘴 (592,750) r82。
- 真实物理：PBD 4 子步、重力 1100、气球净升力 1400/质量 0.25、气球绳最大长度约束、棕绳约束可断、圆/椭圆叶片碰撞、底碗浅凹面法向反弹+切向滚动；圆木出屏标记 gone 并解除约束；失败条件保留（糖果出界等）。
- 操作与验证：DEMO 真实顺序 pop0(左)→5s 切绳0→1.5s pop3(右)→4s 切绳2→2s pop1(糖气球)→3.5s 切绳1→4s，3★500；IDLE 0★；桌面键鼠与手机竖/横屏共用同一套真实 pointer 逻辑。

## 第62轮：1-14 未切右圆木不自动下坠（绳长约束沿叶面跟随）

点破气球后，未割绳的右圆木不再自动滚出叶尖下坠，绳索也不再被拉长后随 gone 消失。改为按初始绳长 L1≈229.5 约束：绳紧时沿大叶上缘高度场向左滑跟随糖果，绳松则贴叶面停住；绳索全程保留，长度不超过 L1+0.8。只有玩家手动割断右绳，才走断绳分支向右滚出叶尖、落出屏幕并隐藏绳索。

## 第64轮：1-14 未切右圆木向右滚落（绳索随木直到落出屏幕）

点击气球后左圆木沿大叶左滑拉糖果荡三星；未割绳的右圆木按原版向右偏移，沿大叶右半滚出叶尖后受重力下坠，绳索保持连接并随木落出可视区。gone 阈值由 y>1080 提高至 y>1320（画布可视底部以下），不再在屏幕内突然断绳或消失；玩家主动割断右绳时仍走断绳分支，右滚消失。

## 第65轮：1-14 右圆木被绳吊住悬垂（不拽断、不消失）

未切右圆木仍沿大叶向右滚出右叶尖（重力+leafSegs碰撞+右推140），去掉y>1320 gone；新增悬垂绳长约束R=1.45×L1≈333：距糖果超R时投影回半径R圆并消去外向法向速度，摆荡后垂挂大叶下方约(581,800)，绳索始终保留、长度恒定，不再自由下落拉长绳后消失；左木滑移拖糖果物理摆不变。
## 第53轮：1-22 真实物理 1:1 返工
- 布局与数据：按原版 1280×900 最终画面复核保留双 Roto 完整点线 `topTrack`（含左端 424,182）/`midTrack`（含右下 832,600）、上木板与右叶柱、下木板修正近水平 `(398,660)-(604,664)`、双叶台/双柱、U 形椅与团仔嘴 (812,780)；星级拾取半径 115→78。
- 物理：`stage idle→active→won/failed`；开局两绳完好，糖果由 Roto A、圆木由 Roto B 携带沿完整点线自动乒乓巡逻（携物不接触收星）；划动切绳（点按不切）释放为自由刚体，PBD 4 子步、G=1900、圆-粗线段胶囊碰撞（两木板/叶台/U 椅）、上层木板滚动摩阻让糖果落到板上缓滚向右端、下层圆木高摩阻停在左侧；圆-圆碰撞支持糖果与圆木堆叠（Roto B 携糖绕左端时叠在圆木上）；仅自由体接触收星、无强制补星/无脚本时间轴/无自动过关。
- Roto B 接糖送糖：右侧轨道（trackS≥0.66L）捕获半径 160 接住自由糖果，继续沿完整 midTrack 绕左端一圈，再回右下松爪（vx=-110,vy=30），糖果自由下落穿过右下星 (754,737) 落进团仔嘴 (812,780) → 3★500；错误时机糖果/圆木按真实物理掉落（越界 fail/gone）。
- 操作与 DEMO：`cutRelay22 rope1` → 0.15s → `cutRelay22 rope0` → 等待；圆木落左下木板收左星，糖果滚落被 B 接住绕左叠木再回右下送糖，约 18.7s 3★500；IDLE 5s 保持 0★0。
## 第53轮：1-23 真实物理 1:1 返工
- 布局与数据：按原版 final/L23.png 与 1fps 参考帧复核顶弯叶托盘双蓝壶 (412,210)/(870,206) r48、双圆木 (653,203)/(772,202)、吊板 (637,465)-(803,465) 绕右端 pivot(790,452)、糖绳锚 (404,688)、嘴 (798,672)、星 (780,385)/(465,612)/(534,635)；星级半径 115→78。
- 物理：`stage idle→active→won/failed`；划动切绳（点按蓝壶只吹风、点绳不切）；绳0 未断糖系在起点小左叶，切断后自由刚体；左/右蓝壶真实点吹风：速度目标风模型（目标 ±520px/s、跟随增益 7、空气阻力 12/s、风举抵消重力 0.6s），把糖从小左叶吹上水平吊板右中（接触收右上星）；划断左吊绳 rope1 后吊板绕右端 pivot 真实重力转动（质心70、阻尼2.2，自然倾斜近垂直），倾斜板胶囊碰撞以板面点速度+低摩擦推动糖滑落；右壶向左把糖吹过左下两星，左壶再向右吹进团仔嘴；自由糖接触收星、嘴接触才胜利、无 flyPath/时间轴/强制补星；越界 fail。
- 操作与 DEMO：cut rope0 → 0.35s → 左壶 → 1.5s → cut rope1 → 0.55s → 右壶 → 1.2s → 左壶 → 等待；约 4.5s 3★500；IDLE 保持 0★0。

## 第53轮：1-24 真实物理 1:1 返工
- 布局与数据：按参考 final/L24.png 与 guide 帧修正叶杯轮廓为 30 点多边形（左/右槽底 y≈388~392、中心爪尖 (650,278)、杯底 y516、外沿 x494~805）；蓝壶方向修正为 (+0.55,-0.85)、r50 并在叶杯之上绘制；圆木 r38；点线 y180 x440..835，Roto 左端 (447,168)↔右端 (825,168)；星半径 78；底部叶碗中心线 (400,700)..(900,698) 厚 60；移除旧脚本 logPath/candyPath/秒表字段。
- 物理：`stage idle→active→won/failed`；Roto 可点按真实往返（速度 460、携带糖果 offset (+18,+54)）；糖果与圆木间绳长 190 永不断开（无切绳交互、滑绳无效），PBD 拖拽圆木在叶杯多边形凹槽与三爪峰间真实碰撞换位（圆木左槽约 (580,339)，右槽约 (716,351)）；圆木位移 >95 才解锁接触收星；蓝壶可重复点按真实风场（沿 (+0.55,-0.85) 加速度 2100，冷却，x<660 前吹动圆木避免吹出右沿），风吹圆木翻过中爪入右槽；Roto 到右端且吹风时松开糖果，糖果从 (843,222) 自由落体穿过星 3 (808,481) 落入叶碗，沿碗面滚到嘴边半径 90 被吃；Roto 空载自动回左；越界 fail('ground')；无强制收星/无自动 win/无超时脚本。
- 操作与 DEMO：`tapClaw24Roto` 右→左→右，再 `tapClaw24` 蓝壶；约 5.2s 3★500（星 2 右槽、星 1 左槽、星 3 下落，圆木终停右槽，Roto 空载回左）；IDLE 保持 0★0 playing；重开清零。

## 第53轮：2-1..2-4 真实物理 1:1 返工
- 2-1/2-2：补 `inventoryBalloons:5`；2-1 红绳改为 G(128,595)→G(280,521)、嘟嘟 G(305,515)，右岩台 [[272,522],[382,506]]；2-2 上红绳在糖果滑到 a 端且下红绳已出时收起，下红绳改为首切后 2.0s 相对计时出现。
- 2-3：布局与星级修正为 G(102,333)/G(182,455)/G(277,502)，糖 G(185,565)、气球 G(160,445) 挂糖；两条底绳改不可伸长柔性绳（非刚性杆）；右岩壁右移到 G(364,417)-(364,650) 并加 `restitution:0.9` 让气球带糖右摆撞壁回弹；斜红绳 G(85,358)→G(322,415) 在双底绳切断后出现并设 `oneWayTop`（上升穿过、下落才承接），嘟嘟未激活隐藏；解法切左底绳→右摆收右星→回摆左移（vx<0 且 x≤740）切右底绳→气球带糖左上升收中星/左上星→戳气球→糖落斜红绳滑入团仔嘴，约 4.7s 3★500；IDLE 0★0。
- 2-4：团仔初始 G(196,357) 坐在上红绳，`mouthMotion` 加 `movesDuringHold`/`collectStars`/`minX:G(70,562).x`：开局保持期间沿上红绳滑到左端（G70）、上红绳收起落到下红绳左下，接触收左下星；切左吊绳后上红绳重新伸出一次（`reappearWhenRopesCut:[0]`）承接摆落的糖，糖沿上红绳滑右收右上星，切右吊绳后上红绳在 `retractWhenStarCollected:0` 且 `candy.x≤G(130).x` 时收起，糖自由下落穿中星落向下红绳滑进团仔嘴，约 9.1s 3★500；IDLE 团仔自然滑落收左下星 1★100 且不过关（与原版 03-mid 画面/星数一致）。
- 通用运行时：`RedRopeDef` 新增 `oneWayTop`/`reappearWhenRopesCut`/`retractWhenMouthXAtMost`/`retractWhenStarCollected`/`retractWhenCandyXAtMost`/`retractRequiresMouthOnRedRope`；`LeafDef.restitution` 透传；`collideLeaves`/`collideBalloonGeometry` 支持单向红绳；`clampFixedRopes` 支持 `inextensible`（按 l0 上限、可松弛）；`MouthMotionDef` 新增 `movesDuringHold`/`collectStars`/`minX`；团仔接触收星用独立半径 `mouth.r+20`。
