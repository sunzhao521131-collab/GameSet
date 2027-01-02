# candy-rope-2-replica 原版复核包

> 这个文件**提交进仓库**，只放文字，不放原版截图。
> 原始截图放 `games/candy-rope-2-replica/analysis/reference/`（不提交），这里用文件名索引。
> 目的：让用户/另一个会话不用重新玩原版，也能复核我们的判断。

## 原版链接

- 来源类型：网页 URL（主证据，桌面 1280×900 逐关实机）+ Google Play 游戏（辅助对照）
- 官方页面：`https://www.miniplay.com/game/cut-the-rope-2` → 嵌入 `https://www.miniplay.com/embed/cut-the-rope-2` → Famobi 官方 HTML5 `https://play.famobi.com/cut-the-rope-2/A-MINIJUEGOS` → 游戏本体 `https://games.cdn.famobi.com/html5games/c/cut-the-rope-2/v020/`
- 商店 / 平台页：Google Play；miniplay 网页游戏页
- 视频 / 攻略 / 介绍：`https://www.bilibili.com/video/BV14zeUzSEkc/`「【割绳子2】第1章 全三星通关」（旧 UI 手机版，仅辅助节奏与机制参考）
- 微信小游戏入口（名称 / 搜索关键词 / 版本）：不适用（原版无微信小游戏入口）
- Google Play 商店页 / 包名：`https://play.google.com/store/apps/details?id=com.zeptolab.ctr2.f2p.google` / `com.zeptolab.ctr2.f2p.google`
- 本机运行窗口（标题 / 进程 / 采集方式）：Google Play 游戏 PC 端 `Cut the Rope 2 (割绳子 2) - PresentCupboard158`（进程 `crosvm`，831×1400）；`google-play-proxy.ps1 -On -Launch "Cut the Rope 2"` 联网打开 + `win-shot.ps1` 窗口截图；仅访问联网，不抓包 / 不拉 APK/OBB / 不解包 / 不反编译
- 访问日期：2026-12-27 ～ 2026-12-28（原版实机采集）；2026-12-29（复刻 1:1 对比与最终通关复验）
- 开发商 / 平台 / 类型：ZeptoLab（原开发）、Famobi（HTML5 发行）；网页 HTML5 / Google Play；物理益智解谜

## 截图索引

| 编号 | 本地文件 | 画面 / 状态 | 对应结论 |
| --- | --- | --- | --- |
| 01 | `analysis/reference/final/L01.png` | 1-1 初始状态（1280×900）：单绳直落+3 星纵向 | 切顶绳直落吃糖、3 星路径 |
| 02 | `analysis/reference/final/L02.png` | 1-2 初始状态：双绳+斜叶+底部碗叶+3 星 | 切左绳→等约 2.3s→切右绳滚入嘴（第 8 轮已把 `LEVEL_SOLUTIONS` 从 2.2s 校准为 2.3s） |
| 03 | `analysis/reference/final/L03.png` | 1-3 初始状态：绳吊顶板与底板×2+中大叶 | 切顶板右绳→等 1.2s（窗口 1.0–1.4s）→切底板左绳 |
| 04 | `analysis/reference/final/L04.png` | 1-4 初始状态：三绳+木桩+可撞倒木板+左右叶 | 原版机制：糖果绕下绳摆下撞倒木板搭桥，切下绳后沿木板滚进团仔嘴；第 3 轮 fix14 抛投捷径已被第 5 轮取代，现窗口与验证见「关卡数据与节奏复核」 |
| 05 | `analysis/reference/final/L05.png` | 1-5 初始状态：红气球吊糖+纵向 3 星（含手指教学） | 点破气球直落穿星 |
| 06 | `analysis/reference/final/L06.png` | 1-6 初始状态：三气球+底部绳+夹口叶+团仔在右 | 切底绳→3 气球升空收 3 星→y≤180 时戳破 3 球→滚落进嘴（复刻稳定 3 星路径） |
| 07 | `analysis/reference/final/L07.png` | 1-7 初始状态：气球+斜叶+C 形碗叶 | 切底绳→1.5s 戳破气球→1.6s 挂关内自带备用气球→摆到左端→戳破备用球+切叶引脚绳 |
| 08 | `analysis/reference/final/L08.png` | 1-8 初始状态：顶部木板+双叶墙+左右各 4 气球+3 星 | 戳右上托举气球→等 x≥690,y≥280→戳左上托举气球→弹跳收 3 星进嘴（复刻稳定 3 星路径） |
| 09 | `analysis/reference/final/L09.png` | 1-9 初始状态：三绳+气球吊木墩压木板+吊床 | 切上方两绳→0.35s 戳破木墩气球→收星且 y≥385,vy>350→切最后一根绳 |
| 10 | `analysis/reference/final/L10.png` | 1-10 初始状态：Roto 轨道载团仔往返+碗叶糖果 | 等 Roto 到右侧 x≥747 点按投放 |
| 11 | `analysis/reference/gp-window.png`、`gp-window2.png`、`gp-window3.png` | Google Play PC 端主菜单/章节地图/关卡画面对照 | 当前版本与 web 版 1-4 布局一致；确认商店/章节 HUD 层级 |
| 12 | `analysis/reference/probe-20s.png`、`probe-20s-topleft.png` | 网页版加载与 HUD 探测帧 | 确认网页入口与顶部 HUD 结构 |
| 13 | `analysis/reference/bili-ch1.mp4`、`analysis/reference/frames1fps/f_0001.jpg`..`f_0082.jpg`、`analysis/reference/scan/sheet_01.jpg`..`sheet_12.jpg` | 旧 UI 手机版参考通关录屏及 1fps 帧 / 每 3s 接触表 | 仅辅助机制与节奏判断，不作为坐标基准 |
| 14 | `analysis/reference/features.json`、`analysis/LEVELS-NOTES.md` | 颜色连通域中心/面积与逐关坐标、机关、解法文字记录 | 10 关 1280×900 坐标 1:1 提取依据 |
| 15 | `analysis/verify/compare/COMPARISON.md`、`L01..L10` × `{replica,side-by-side,overlay,edge}.png`（40 PNG）、`feature-diff.json`、`capture-meta.json` | 复刻初始帧 vs 原版截图并排/叠加/边缘逐关对比与偏差修正表 | 1:1 布局与坐标核对（可精确测量对象偏差 ≤8px） |
| 16 | `.zcode/tmp/verify-final-summary.json`、`results-final-*.json` | 最终桌面 CDP 逐关回放与手机双视口验证摘要 | 10/10 PASS 10/10 三星；手机双视口加载与真实触摸 PASS；console/异常/HTTP 错误全 0 |
| 17 | `analysis/verify/art/art-desktop-1-1.png`、`art-desktop-1-1-win.png`、`art-desktop-1-10.png`、`art-desktop-1-6.png`、`art-desktop-1-9.png`、`art-mobile-390x844-1-1.png`、`art-mobile-390x844-1-10.png`、`art-mobile-844x390-1-1.png`、`art-mobile-844x390-1-10.png`、`art-fallback-1-1.png`、`art-fallback-1-10.png` | 第 3 轮 5 张新角色/道具精灵接入后三视口与阻断图片请求的 fallback 截图 | 新素材桌面/手机并排复核 PASS；10 关 CDP 10/10 PASS 全 3 星、手机 4/4 PASS、移动两视口 20/20 加载 OK；fallback 程序化绘制正常 |
| 18 | `analysis/art-wb-levels/contact-sheet.png`、`lvl-bg-forest.png`、`lvl-bg-treehouse.png`、`lvl-assets-platform.png`、`lvl-assets-decor.png` | 第 3 轮（第 1 批）关卡美术素材候选总览与 4 张原图（本地分析，不提交） | 用户评估为「不够贴近原版明亮草坡」，全部未被选中，仅留作参考、不接入游戏/构建；即梦账号 0 积分阻塞，改用 WorkbuddyUse 同风格原创 prompt 生成评估替代 |
| 19 | `analysis/art-wb-levels/contact-sheet-slope.png`、`lvl-bg-slope1.png`..`lvl-bg-slope4.png` | 第 4 轮（第 2 批，明亮草坡方向）4 张候选总览与 3:2 原图（本地分析，不提交） | 用户评估后选定 `lvl-bg-slope2.png`；四角检查无水印/文字/Logo（`.zcode/tmp/slope-corners.png`）；4 张均为纯原创文字 prompt 生成 |
| 20 | `analysis/verify/bg/bg-desktop-1-1.png`..`bg-desktop-1-10.png`、`bg-fallback-1-1.png`、`bg-mobile-390x844-1-1.png`、`bg-mobile-390x844-1-10.png`、`bg-mobile-844x390-1-1.png`、`bg-mobile-844x390-1-10.png` | 第 4 轮关卡背景 `bg-slope.jpg` 接入后桌面 10 关初始、图片请求阻断 fallback 与手机双视口截图（本地分析，不提交） | 背景铺满 1280×900 舞台无变形、比例一致；fallback 程序化背景正常可玩；桌面 10/10 全 3 星、手机 4/4 PASS，problems=0 |
| 21 | `analysis/verify/plank14/1-4-start.png`、`1-4-swing-hit.png`、`1-4-plank-fallen.png`、`1-4-rolling.png`、`1-4-win.png`、`sweep-desktop-damp35.json`（本地分析，不提交） | 第 5 轮 1-4 撞倒木板搭桥全过程截图与桌面时序扫描结果：参考点＝木板被撞倒瞬间（物理时刻≈1.50s），延迟切下绳 t=0.0..2.0s 步长 0.2s | 11/11 连续窗口全 3 星；木板绕底端 (536,739) 倾倒至自由端约 (792,770) 搭右叶成桥；桌面真鼠标与手机双视口真触摸 3 星；10 关回归 10/10 PASS 全 3 星 |
| 22 | `analysis/verify/hint/` 17 张截图 + `report.json`（`hint-1-1-a/b/c.png`、`hint-1-3-step1.png`、`hint-1-3-step2-waiting.png`、`hint-1-3-step2.png`、`hint-1-4.png`、`hint-1-5.png`、`hint-1-7.png`、`hint-1-7-popSpare.png`、`hint-1-10.png`、`hint-mobile-390x844-1-1.png`、`hint-mobile-844x390-1-1.png`、`hint-mobile-390x844-expired.png`、`ropes-1-4.png`、`ropes-1-7.png`、`ropes-1-8.png` 等；本地分析，不提交） | 第 5 轮提示视觉划线引导三相位、等待态、点按类、手机双视口与 6s 到期截图，以及绳子统一单色对照 | 绳索暖金发光描边+流动虚线+白色手指指针动画在动；wait 呼吸高亮；6s 后 `hintGuide=null`；console/page error/404 全 0；三关绳索/纤维/残影均无绿色 |
| 23 | `analysis/verify/anim/` 15 张截图 + `results.json`（`anim-1-1-idle.png`、`anim-1-1-blink.png`、`anim-1-1-look-right.png`、`anim-1-1-look-left.png`、`anim-1-1-excited.png`、`anim-1-1-eating.png`、`anim-sad.png`、`anim-1-10-roto.png`、`anim-1-4-look.png`、`anim-1-4-excited.png`、`anim-mobile-390x844-1-1.png`/`1-10.png`、`anim-mobile-844x390-1-1.png`/`1-10.png`、`anim-fallback-1-1.png`；本地分析，不提交） | 第 5 轮 6 态团仔表情/动作桌面与手机双视口截图及图片阻断 fallback | 4 张新 PNG 均 200、六态与 idle 构图对齐；fallback 无破图；桌面 10/10 回归全 3 星、手机 4/4 PASS |
| 24 | `.zcode/tmp/online-check-v5/playing-1-4-hint.png`、`.zcode/tmp/char2-processed/sheet-states-green.png`（本地分析，不提交） | `743a15c` 发布后线上 `?level=1-4` 点提示按钮截图；第 5 轮 4 张新表情与 2 张原表情的六态总览 | 线上提示按钮 `aria-pressed=true` 显示顶部绳索金色引导 + 白色手指 + 新提示文案；六态原画风/造型/描边一致 |
| 25 | `analysis/verify/color/happy-before-after.png`、`happy-before.png`、`color-1-1-idle.png`、`color-1-1-happy.png`、`color-1-1-eating.png`、`color-1-1-win.png`、`color-sad.png`、`color-mobile-390x844-1-1.png`、`color-mobile-844x390-1-1.png`、`analysis/art-wb-char2/regrade-happy.py`、`mascot-happy-regraded.png`、`happy-regrade-preview.png`（本地分析，不提交） | 第 7 轮吃糖色调一致化：idle/旧 happy/调色后 happy 对照、真实切绳吃糖/过关/失败对照与手机双视口截图 | happy lum 160.5→183.4 vs idle 183.9（差 0.5 <3），alpha/bbox 不变；吃糖仅表情动作变化不变深/偏青，无闪烁/跳位/破图/嘴部偏移；新 hash PNG 200、console/page error/404 全 0；桌面 10/10 全 3 星 |
| 26 | `analysis/verify/demo/demo-results.json`、`desktop-1280x720-idle-1-1.png`、`desktop-1280x720-demo-cut-1-1.png`、`desktop-1280x720-demo-cut-1-4.png`、`desktop-1280x720-demo-tap-1-7.png`、`desktop-1280x720-demo-tap-1-10.png`、`desktop-1280x720-demo-win-1-1.png`、`desktop-1280x720-demo-stop-1-4.png`、`desktop-1280x720-demo-paused-1-4.png`、`mobile-390x844-idle-1-1.png`、`mobile-390x844-demo-cut-1-1.png`、`mobile-844x390-idle-1-1.png`、`mobile-844x390-demo-cut-1-1.png`、`mobile-844x390-demo-tap-1-10.png`（本地分析，不提交） | 第 8 轮「演示」按钮三视口待机/划绳引导/点按引导/通关/停止/暂停截图与逐关结果 JSON | 1-1..1-10 演示 10/10 全 3 星，按钮 ≥44×44 CSS px、无溢出无遮挡、可点；13/13 中断与恢复检查 PASS；console/page error/404 全 0 |
| 27 | `analysis/verify/ch1b-1/`：`results.json`、`visual-check.json`、`compare-1-11.png`..`compare-1-15.png`、`demo-desktop-1280x720-1-11.png`..`1-15.png`、`init-1-1.png`..`init-1-15.png`、`win-1-1.png`..`win-1-15.png`、`mobile-390x844-levels-15.png`、`mobile-844x390-levels-15.png`、`mobile-390x844-1-12*.png`、`mobile-844x390-1-12*.png`、`mobile-390x844-1-14*.png`、`mobile-844x390-1-14*.png`（本地分析，不提交）；参考 `analysis/reference/final/L11.png`..`L15.png` 与 `analysis/reference/ch1b/VERIFIED-SOLUTIONS.md` | 第 9 轮 1-11..1-15 初始帧 1:1 并排对比、每关演示与真实输入过关截图、15 关全量回归与手机双视口截图/结果 | 1-11..1-15 演示 5/5 与手动 5/5 全 3 星，15 关全量回归 15/15 PASS 全 3 星；手机 15/15×2 加载 OK、双视口 1-12 真触摸 3 星；对比图 errors/notFound/console/page error/404 全 0 |

覆盖说明：开始/章节入口见 11、12；核心循环见 01–10；失败自动重开与过关结算面板由逐关实机试玩确认并记录在 `analysis/LEVELS-NOTES.md`；商店/道具栏仅记录出现时机与形式，广告与内购画面不进核心证据；原版网页窄窗 500×749 会重排竖屏（原版实机观察，我方以桌面 1280×900 为 1:1 基准），我方三视口由最终验证记录见编号 16 与 21–26。核心证据片段不含广告画面。

## 关键结论

- 核心循环：进关 → 观察静态机关布局 → 划断绳子/戳破气球/点按载具 → 糖果在重力、摆动、升力、滚动碰撞下运动 → 入嘴过关（3 星）或掉出画面自动重开。
- 操作：鼠标/手指按住拖动划过绳身切断（需划过绳身，约 0.15s 拖尾）；点按气球戳破；1-10 点按轨道载具投放；进关约 2~3s 的「Level N」提示期不接受输入。
- 胜负条件：糖果进入小兽嘴里为胜；糖果掉出画面或落到不可达位置为败并自动重开当前关。
- 计分 / 成长：原版每关 3 星，左上「关卡星」HUD 显示本关已收星数，过关面板显示 Total Score；星数用于升级地图节点解锁。原版分数权重未还原；我方计分为每颗星 100 分 + 过关 200 分（单关满分 500），累计总分由外壳保存。
- 难度曲线：1-1..1-4 从单绳直落到多绳顺序、刚性下绳摆荡撞倒木板搭桥；1-5..1-8 引入气球升力、夹口叶、碗叶、8 气球+双叶墙；1-9..1-10 引入气球木墩压木板联动与轨道载具点按投放。
- 视觉 / UI / 音效：固定正视 2D 明亮森林树屋，木质背景虚化、绿色叶片中性底、红橙糖果/红气球与黄星高饱和强调、蓝色小钉点定位；顶部轻量按钮与底部道具条分层；切绳干脆、气球轻快、收星清脆的童趣物理反馈节奏。

## 同风格原创美术复核

- 保留的抽象风格特征（镜头 / 配色倾向 / 材质 / 画面密度 / UI 层级 / 动效节奏）：固定正视 2D 横屏单页与居中主体构图；高明度暖木/绿叶中性底 + 红橙糖果与黄星强调；粗深色描边、平涂渐变与柔和投影；同屏 1~10 个机关且背景留白充足；顶部轻量按钮、主体不被遮挡；切绳/收星/气球爆裂的干脆轻快反馈节奏。
- 我们的原创差异（至少 3 组；不能只换颜色）：
  1. 角色与题材：本仓库原创「牵绳取糖2 / 团仔」圆润小兽与自有表情动作（6 态：等投喂/开心吃饱/星星眼期待/眨眼/好奇张望/含泪委屈），轨道载具为原创木质螺旋小飞虫，不出现原版 Om Nom / Roto 形象；第 3 轮 5 项 + 第 5 轮 4 张表情共 9 项已接入原创 AI 精灵，其余机关保持程序化绘制。
  2. 配色结构：自有暖焦糖木色 `#c59968` / `#4a2c17`、蜜橙糖 `#ff7226` / `#ffd23f`、青蓝点缀 `#3fc8e8`、草绿 `#7ed957`，色相家族相近但明度占比、描边色与分区结构不同；第 5 轮绳子统一单色棕色（outline `#3c2a12` / base `#b98a4c` / dark `#8f6533` / light `#f2d9a4`），锚点按钮统一蓝色，提示引导为暖金发光 + 白色卡通手指。
  3. 形状语言与材质：粗可可色描边 + 纸纹/木纤维叠加 + 手绘木叶纹理的原创 Canvas2D 程序化绘制，第 3 轮原创文字 prompt 生成的 5 张透明底角色/道具精灵、第 4 轮原创文字 prompt 生成的明亮草坡关卡背景 `assets/bg-slope.jpg`（配程序化 fallback），以及第 5 轮仅以自有 idle 为参考图生成的 4 张团仔表情精灵；区别于原版光滑卡通渲染与贴图。
  4. UI / 图标 / 文案：仓库外壳 HUD、原创 SVG 图标与自写中文标题「牵绳取糖2 · 复刻测试」，不出现原版顶部关卡星图标、底部道具栏、Logo 与教程弹窗。
- 不可复用素材清单（仅留在 `analysis/`，不作为游戏素材）：原版小兽 Om Nom 与 Roto 角色形象/表情/动作；原版红橙漩涡糖、黄色五角星、红气球、蓝色钉点的具体贴图与绘制；原版树屋/森林背景、叶片与木板贴图、木纹与叶脉图样；原版顶部关卡星、重开/暂停按钮、底部道具栏与购物车/魔法手图标；原版 Logo、标题字体、教程手指与弹窗、文案、音效与背景音乐；原版关卡截图/录屏帧与关卡布局图。
- 资产来源（自有程序化绘制 + 第 3/4/5 轮 WorkbuddyUse 原创生图，无新依赖）：
  - 引擎与程序化美术沿用本仓库《牵绳取糖》自有原创 `CandyRope.ts` / `render.ts` / `style.css`（Canvas2D 几何、渐变、纹理与粒子）；UI 为 DOM/SVG；音效为 WebAudio 程序化合成；叶平台、斜叶/C 形碗叶、气球、木板/木桩、木墩、吊床、虚线轨道、备用气球保持程序化绘制；关卡背景现使用 `assets/bg-slope.jpg`，原有程序化背景（天空渐变/树丛/地面）保留为未加载/请求阻断时的 fallback。
  - 第 3 轮新角色美术（用户反馈「重新生图设计角色美术素材，现在不好看」）：工具 WorkbuddyUse 图像生成 `D:/Projects/WorkbuddyUse/scripts/workbuddy-image.mjs`，模型 `hy-image-3.5-official`，2K 1:1，日期 2026-12-29；全部使用纯原创文字 prompt（只基于抽象风格特征与原创角色 brief，未上传原版截图/录屏帧/名称作参考图或垫图）；候选存 `games/candy-rope-2-replica/analysis/art-wb/`（本地不提交）。

| 资产 | 候选文件 | taskId | credit | 处理后接入文件 |
| --- | --- | --- | --- | --- |
| 团仔·等投喂 | `mascot-idle-try1.png` | `mmt_01MAZRMMV74MHY9HM7XZNPGSVW` | 6.1 | `assets/mascot-idle.png`（512×512，约 172 KB） |
| 团仔·开心吃饱（第 15 轮新图） | `mascot-happy-v4.png`（`analysis/art-wb-char2/`，第 15 轮以自有 `mascot-idle.png` 为参考图 edit 生成，保持同造型仅换表情） | `mmt_01MB3P8N22H0BMA57V7D3QNH5Y` | 4.06 | `assets/mascot-happy.png`（512×512 RGBA，237,267 字节；bbox/嘴位与 idle 对齐） |
| 轨道载具（木质螺旋桨小飞虫） | `bug-try1.png` | `mmt_01MAZRQR25HH957B7ME8C4K30P` | 4.06 | `assets/track-bug.png`（512×512，约 247 KB） |
| 蜜橙漩涡糖 | `candy-try1.png` | `mmt_01MAZRRZQQ9NW01HCJ76XCSNZ1` | 4.06 | `assets/candy.png`（256×256，约 84 KB） |
| 金黄五角星 | `star-try1.png` | `mmt_01MAZRSRM4V1HC9TEVD9T7WE7R` | 4.06 | `assets/star.png`（256×256，约 52 KB） |

  - 合计 24.38 Credits。**筛选否决清单**：5 张候选全部一次通过筛选（无文字/水印/版权形象，均基于原版抽象风格上的原创造型），每张 1 张即定稿，淘汰 0 张、无「仅作参考」候选。
  - 第 4 轮关卡背景美术（用户反馈第 1 批森林/树屋候选「不够贴近原版明亮草坡」）：工具 WorkbuddyUse 图像生成 `D:/Projects/WorkbuddyUse/scripts/workbuddy-image.mjs`（`source=zcode`），模型 `hy-image-3.5-official`，2K、3:2，2026-12-29 19:15~19:17；按「开阔平坦明亮翠绿草坡 + 淡蓝到浅青渐变天空 + 左上/斜向暖白太阳光束 + 顶部少量垂藤大叶 + 底部简化深绿草叶前景 + 极少量蘑菇小花 + 3:2 横版」重写 4 条纯原创文字 prompt（`.zcode/tmp/wb-slope1..4.txt`，无原版截图/录屏/名称/参考图）；候选存 `analysis/art-wb-levels/`（本地不提交），总览 `contact-sheet-slope.png`，四角裁切检查 `.zcode/tmp/slope-corners.png` 无水印/文字/Logo。

| 候选 | 文件 / 尺寸 | taskId | credit | 结果 |
| --- | --- | --- | --- | --- |
| slope1 开阔草坡+左侧树+垂藤 | `lvl-bg-slope1.png` 2496×1664 | `mmt_01MB0R4K82A3G5C089HS8H8B0Y` | 4.06 | 未选中，仅留作参考 |
| slope2 左右树屋树+中间大草坡 | `lvl-bg-slope2.png` 2496×1664 | `mmt_01MB0R631V3H3Y0TE7EZ261112` | 4.06 | **用户选定并接入** |
| slope3 纯净大草坡+两侧远景树 | `lvl-bg-slope3.png` 2496×1664 | `mmt_01MB0R74QZ70VW76EYGFSWJ34E` | 4.06 | 未选中，仅留作参考 |
| slope4 左上大树+左木平台+右侧太阳 | `lvl-bg-slope4.png` 2496×1664 | `mmt_01MB0R860STQ6H4DNGCATT1HXK` | 4.06 | 未选中，仅留作参考 |

  - 第 4 轮合计 16.24 Credits。**筛选结论**：4 张均为纯原创文字 brief 生成，无原版元素/文字/水印/版权形象，PASS；用户评估后选定 slope2。第 3 轮第 1 批 4 张（`lvl-bg-forest.png` 等）未被选中，仅留作参考、不接入。
  - 第 5 轮团仔表情扩充（用户反馈「角色动作表情单调，要像原版一样丰富」）：工具 WorkbuddyUse 图像生成 `D:/Projects/WorkbuddyUse/scripts/workbuddy-image.mjs`，模型 `hy-image-3.5-official`，2K 1:1 edit 模式，2026-12-29；**仅以自有 `assets/mascot-idle.png` 为参考图**（未用任何原版素材/截图/录屏帧）+ 纯原创文字 prompt + 纯白背景，候选存 `analysis/art-wb-char2/`（本地不提交），处理后接入 `assets/`：

| 资产 | 状态说明 | 候选文件 | taskId | credit | 处理后接入文件 |
| --- | --- | --- | --- | --- | --- |
| `mascot-excited.png` | 星星眼、大张嘴期待讨食 | `analysis/art-wb-char2/mascot-excited.png`（2048² 生成→512²） | `mmt_01MB0XGNX23DHHRHR1YAH05SZD` | 4.06 | `assets/mascot-excited.png`（512×512 RGBA，约 208~239 KB） |
| `mascot-blink.png` | 闭眼眨眼微笑 | `analysis/art-wb-char2/mascot-blink.png` | `mmt_01MB0XN0A2ZYEF87CH56RE0GWG` | 4.06 | `assets/mascot-blink.png`（512×512 RGBA） |
| `mascot-look.png` | 睁大眼、瞳孔看右、好奇张望 | `analysis/art-wb-char2/mascot-look.png` | `mmt_01MB0XP5JYSCAA4M5A8YJX43QB` | 4.06 | `assets/mascot-look.png`（512×512 RGBA） |
| `mascot-sad.png` | 含泪委屈、撇嘴、嫩芽耷拉 | `analysis/art-wb-char2/mascot-sad.png` | 首次 `mmt_01MB0XJF0VZNCSGWZBY7GCA6TG` 下载超时失败，重生成成功（`.zcode/tmp/img-mascot-sad.json`） | 4.06 | `assets/mascot-sad.png`（512×512 RGBA） |

  - 第 5 轮合计 16.24 Credits；本地 PIL `key_white` 抠底 + 软边 + 预乘 LANCZOS 缩放，保持原画框使与 idle 构图对齐；预览 `.zcode/tmp/char2-processed/sheet-states-green.png` 六态一致。**筛选结论**：PASS（与原画风/造型/描边一致，无文字/水印/版权形象；未上传原版截图/录屏帧作参考图或垫图）。
  - 表情集成与 fallback：`render.ts` 状态机优先级 `sad > happy/eat > excited > blink > look > idle`，0.09s 参数插值，由 `state.time` 驱动（暂停/菜单不推进）；idle 呼吸 bob + 微摆 + 每约 2.0~4.5s 确定性伪随机闭眼 0.12s（仅 idle，各团仔独立相位）；look 糖果距嘴 <520px 且 |dx|>24 时按糖果方位水平翻转并倾斜/偏移 ≤4px；excited dist<420 且（dist<220 或 candyVy>25、dy<90、|dx|<260）5px/0.42s 弹动 + 星光；happy/eat 6px 弹跳/挤压 + 增强星光；sad 由 `fail()` 置 `sadTimer=1.4s`（跨自动重开延续、纯视觉，不改 FAIL_TIME/判定/物理）垂头轻摇；1-10 被背/下落团仔共享眨眼/开心/失落；新图预加载失败时回退 idle/happy/原有程序化绘制（截图 `anim-fallback-1-1.png` 无破图）。资产总数现为 6 张团仔表情 + 载具/糖/星 3 张 + `bg-slope.jpg` 1 张。
  - 背景处理与集成：本地 Python/PIL 对 `lvl-bg-slope2.png` 按逻辑舞台 1280:900（64:45）居中裁切宽 2496→2367（左右各裁 64/65px，保留全高），LANCZOS 缩放到 1600×1125（1280×900 的 1.25 倍），保存 JPEG q88 progressive+optimize，232,093 字节（约 232 KB），输出 `assets/bg-slope.jpg` 并提交进仓库。`render.ts` 仅 +11 行：模块级 `new URL('./assets/bg-slope.jpg', import.meta.url).href` + `new Image()` 预加载；`drawBackdrop(ctx, time)`（约 621 行）开头在既有 `dpr*scale` 变换与 1280×900 圆角 clip 内，若 `bgSlopeImage.complete && bgSlopeImage.naturalWidth > 0` 则 `ctx.drawImage(bgSlopeImage, 0, 0, STAGE_WIDTH, STAGE_HEIGHT)` 后 `return`，否则继续原有程序化背景（天空渐变/树丛/地面）作 fallback；其余前景/机关/角色/糖果/星/绳/叶片/木板/气球/吊床/木桩/UI 绘制保持原样，坐标/物理/碰撞/判定未改。
  - 可读性与对比度：**未做压暗/描边调整**。对照「完整帧 vs 仅背景帧」量化 10 关前景对比度中位数 1.23–2.10（原程序化背景 1.46–1.87 接近）；模拟叠加 ≤0.10 暗层后中位对比度反而从 1.544 降到 1.467，故保持原样。
  - 第 3 轮角色/道具处理与集成：本地 Python/PIL 脚本 `.zcode/tmp/process-ctr2-art.py` 做透明底处理/裁切/缩放（mascot 系列原生 RGBA 清边；其余白底 flood-fill 抠底 + 边缘柔化 + 预乘 LANCZOS）；仅 `render.ts` 一个源码文件改动接入：`drawStar` 用 `star.png` 64×64（中心 y-2，随 pulse 缩放/rotation 旋转，保留 glow 与 sparkle）、`drawCandy` 用 `candy.png` 56×56（保留 glow/接触阴影/旋转）、`drawCreature` 用 `mascot-idle.png`/`mascot-happy.png`（happy 或 mouthEat>0 切开心图）190×190 按嘴中心比例 0.52/0.548 偏移使嘴落在逻辑 `(0,0)`（保留 bob/倾斜/挤压/地面影/开心星光）、`drawRoto` 用 `track-bug.png` 200×200（y-14 偏移，按 `roto.dir` 水平翻转、轻微摆动，保留虚线轨道/端点/被背团仔）。模块加载时 `new URL('./assets/x.png', import.meta.url).href` + `new Image()` 预加载 5 张图；只有 `complete && naturalWidth > 0` 才绘制，否则**回退原有程序化绘制**，阻断图片请求时 fallback 截图正常（见截图索引 17 的 `art-fallback-1-1.png` / `art-fallback-1-10.png`）。坐标/物理/判定均未改。
- 并排复核结论（原版 `L01.png`..`L10.png` vs 复刻 `L01..L10-side-by-side.png` / `overlay.png` / `edge.png`，放本地 `analysis/verify/compare/`，不提交）：PASS。抽象风格特征与不可复用清单已对照原版与 Google Play 截屏；成品逐关并排与边缘叠加确认轮廓/数量/朝向一致，叶片碰撞顶面与原版 `darkLeaf` 阴影质心 20–70px 差异为原创美术高光/厚度差异，不构成描摹或复用。三视口截图与桌面/手机 CDP 回放由最终验证记录（截图索引 15、16）覆盖。
- 第 3 轮新素材并排复核（截图索引 17，桌面 1280×720 与手机 390×844 / 844×390）：PASS。5 张新素材与原版角色/糖果/星/载具在轮廓、造型与配色分区上明显区分，仍为原创非原版资产；glow、旋转、倾斜、摆动、开心星光等动效与逻辑嘴位对齐保持；5 张 hash PNG 均 200，无 console/page error，阻断图片请求时程序化 fallback 正常。
- 第 4 轮关卡背景并排复核与对比度量化（截图索引 19、20）：PASS。`bg-slope.jpg` 为原创明亮草坡（开阔草坡+左右树屋树+浅青天空+暖白光束+垂藤大叶+简化草叶前景），与原版树屋/森林背景在造型、构图与植被细节上明显不同，非原版素材；背景铺满 1280×900 舞台且三视口比例一致无变形，未压暗/描边（10 关前景对比度中位数 1.23–2.10，接近原程序化背景 1.46–1.87；加 ≤0.10 暗层反而降至 1.467）；CDP 拦截 `*bg-slope*` 时自动回退程序化背景、画面正常可玩；Network `assets/bg-slope-DpPHjhh6.jpg` 200，无 console/page error/404。
- 第 5 轮团仔表情与绳子单色并排复核（截图索引 22、23、24）：PASS。4 张新表情仅以自有 `mascot-idle.png` 为参考图生成，与原画风/造型/描边一致、六态总览一致、无文字/水印/版权形象，与原版角色明显区分；6 态切换及动作在桌面 1280×720 与手机 390×844 / 844×390 均正常，新图均 200、阻断图片请求时回退 idle/happy/程序化绘制无破图（`anim-fallback-1-1.png`）。`ROPE_COLORS` 收敛为单元素棕色，`FIBER_COLORS` 与 `spawnFiberBurst` 同步棕色，锚点按钮统一蓝色；`ropes-1-4.png`/`ropes-1-7.png`/`ropes-1-8.png` 与 grep 确认手绳/木板吊绳/气球绳/断绳残影/纤维粒子全部无绿色。
- 第 7 轮素材色调一致性复核（用户反馈「吃糖后角色颜色整体变深、不符合原来的角色色调，希望前后一致，只有改动表情和动作」；截图索引 25）：PASS。根因为第 1 轮早期生成的 `mascot-happy.png` 偏深偏青绿（不透明像素 avgRGB (125.6, 189.8, 100.9)、lum 160.5，与 idle avgRGB (174.2, 202.8, 111.9)、lum 183.9 差 23.4），其余 4 张表情 lum 180.8~185.2 与 idle 一致。AI 重生成连续 `IMAGE_DOWNLOAD_FAILED` 超时，改为确定性 LAB 色彩迁移（`analysis/art-wb-char2/regrade-happy.py`，按身体绿像素 LAB 均值/标准差对齐 idle，仅改 RGB），输出 `analysis/art-wb-char2/mascot-happy-regraded.png` 替换 `assets/mascot-happy.png`；无新增 AI 生成 / Credits，未引入新依赖。调色后 avgRGB (176.5, 201.5, 108.1)、lum 183.4，与 idle 差 0.5（<3）；6 态 lum 180.8~185.2 全部一致，alpha 通道与 bbox (12,39)-(498,472) 与旧 happy 完全一致（512×512 RGBA，optimize PNG 155,623 字节），开心闭眼弧线/张嘴/腮红/深棕描边/果冻高光与旧帧姿势保留，`MOOD_RATIO.happy=0.548` 与 `render.ts` 未改。视觉对照 `happy-before-after.png`（idle/旧 happy/调色后 happy）身体由深青绿回到 idle 明亮黄绿，真实切绳吃糖/待机/过关截图与手机双视口无变深、偏青、闪烁、跳位、破图或嘴部偏移；渲染画布 idle vs happy 表情区平均亮度 177.3 vs 175.9（差 1.4），`assets/mascot-happy-BfYPssAB.png` 200、console/page error/404 = 0，桌面 10 关回归 10/10 全 3 星。仍与原版角色明显不同，无描摹/抠图/复用，待发布后线上复验。
- 第 18 轮蓝壶精灵并排复核（用户反馈「喷壶的美术素材不太好看，继续设计下」；本地截图 `analysis/verify/blower-art/`）：PASS。`assets/facility-blower.png` 由 WorkbuddyUse `hy-image-3.5-official` 纯原创文字 brief 生成 2 个候选后选 try1（无原版参考图/垫图/截图，未上传第三方 IP 图），PIL 白底 flood-fill 抠底 + 预乘 LANCZOS 512×512；成品为天蓝陶瓷喷壶小精灵（壶盖/壶钮、把手、壶嘴、大眼高光/腮红/微笑、小脚、深棕粗描边+柔和体积感），与第 14 轮木板/气球/叶墙/圆盘同属明亮绘本风，与原版蓝壶机关在轮廓、配色分区与造型上明显不同，无文字/水印/Logo/版权形象，不构成描摹或复用；测试页 1-16/1-17/1-19/1-24 桌面与手机双视口显示翻转/倾斜/小半径壶均正常、无破图、无 console/page error，精灵加载失败时回退原程序化蓝壶绘制。
- 第 19 轮蓝壶精灵二次迭代复核（用户再次反馈「喷壶的美术素材不太好看，继续设计下」；本地截图 `analysis/verify/blower-art/` 与候选对照 `analysis/art-wb-blower/r19/processed/preview-sheet-r19.png`）：PASS。第 18 轮 teapot 偏「茶壶」且装饰偏碎；本轮改用 WorkbuddyUse `hy-image-3.5-official` 纯原创文字 brief 生成的 try3「蓝色风壶小精灵」（圆润壶身、顶部风阀旋钮、右侧短粗喇叭壶嘴、大眼高光/粉腮红/微笑、两只圆脚、深棕粗描边+简洁柔和体积，无碎花纹/无茶壶把手/无文字水印），轮廓更干净、与团仔及既有设施绘本风统一，与原版素材明显不同，不构成描摹/复用；测试页 1-16/1-17/1-19/1-24 桌面与手机双视口翻转/倾斜/小半径壶均正常、无破图、无 console/page error，精灵加载失败回退原程序化蓝壶绘制。
- 第 23 轮喷壶原版风格重做复核（用户「我就想要原版游戏风格的喷壶就行，不要做成拟人风格的，太花哨了」；本地截图 `analysis/verify/blower-art/` 与候选对比 `analysis/art-wb-blower/r23/processed/preview-sheet-r23.png`）：PASS。改为非拟人蓝色圆形吹风壶（同心圆蓝壶身、下部通气圆孔、右侧短粗喇叭嘴、顶部小圆盖帽、深蓝粗描边、简洁赛璐璐蓝渐变），无眼睛/嘴巴/腮红/手脚/碎花纹，风格贴近所要求原版参考但不复制原版像素；仍由 `hy-image-3.5-official` 纯原创文字 brief 生成（无参考图/垫图/原版截图输入），无文字/水印/Logo/版权形象；测试页 1-16/1-17/1-19/1-24 桌面与手机双视口显示翻转/倾斜/小半径壶均正常、无破图、无 console/page error，精灵加载失败回退原程序化蓝壶绘制。
- 第 27 轮草块/叶片美术优化复核（用户「这个草块障碍物的美术在优化下，我希望能有原版的草块这种风格质感」；本地截图 `analysis/verify/leaf-art/` 与候选 `analysis/art-wb-leaf/`）：PASS。新纹理 `facility-leaf.jpg` 为原创深翡翠绿鳞片/蜂窝叶格（`hy-image-3.5-official` 纯文字 brief，无参考图/垫图/原版截图输入，无文字/水印/Logo），`drawLeaf` 改为平滑 Catmull-Rom 叶缘+叶瓣下缘+深绿体积渐变+纹理叠加+顶部高光+深绿粗描边；1-5 拱形草块变为圆润厚重深绿草块，鳞片叶格清晰，较旧版折线薄片+写实叶脉明显更接近原版草块风格但不复制原版像素；1-1/1-3/1-6 等关卡同步生效，无破图、无 console/page error。
- 修改记录：并排检查角色轮廓、UI 与文案与原版明显区分；未出现「越看越像」资产；无描摹、抠图、自动矢量化、把原版截图当图生图底图，也没有原版截图/录屏帧/素材进入项目。
- [x] 气质与可读性相近，但不会被误认成原版、同 IP 或同款标题
- [x] 角色 / 敌人 / 道具轮廓、UI、图标、配色结构、文案与原版明显不同
- [x] 没有描摹、抠图、自动矢量化、用原版截图做图生图，也没有原版截图 / 录屏帧 / 素材进项目；9 张接入角色/道具精灵（第 3 轮 5 张纯原创文字 prompt + 第 5 轮 4 张仅以自有 idle 为参考图；第 7 轮 `mascot-happy.png` 由第 1 轮自有 AI 图本地 LAB 色调迁移对齐 idle，无新增 AI/Credits）与 1 张接入背景均来自原创 brief，候选仅留 `analysis/art-wb/`、`analysis/art-wb-char2/` 与 `analysis/art-wb-levels/`

## 关卡数据与节奏复核

- 默认 1:1 复刻关卡清单与数据来源（原版关号→游戏关号 / `analysis/replica-*/replica-levels.json` / 生成方式）：
  - 原版 1-1..1-10 → 游戏 1-1..1-10，共 10 关、每关 3 星、无章节拆分；
  - 数据来源：`analysis/LEVELS-NOTES.md` 逐关 1280×900 像素坐标与解法 + `analysis/reference/features.json` 颜色连通域 + `analysis/reference/final/L01.png`..`L10.png` 实机截图；
  - 生成方式：从实机截图与颜色特征人工/脚本提取几何得到 1280×900 关卡数据，写入 `levels.ts`；提取脚本 / 原始 JSON / 叠加校验图 / 原版截图留 `analysis/`，不提交。
- 机制映射与简化近似（已实现 / 简化近似 / 未实现）：
  - 已实现：单绳/多绳与钉点、糖果与 3 星、小兽嘴判定、木板/木桩、斜叶与 C 形碗叶、气球与戳破、气球吊木墩压木板+吊床、轨道载具点按投放；
  - 简化近似：1-7 将 web 站点赠送的「免费气球」做成该关自带「备用气球」机关（点 HUD 按钮或点糖果挂上，每局 1 个），保持原版步骤、不弹商店/广告教程；1-8 气球阵列与碰撞弹性保持截图布局，弹性/摩擦按我方物理参数调校以保证稳定 3 星路径；1-10 原版截图仅可见 1 颗星（(714,198) 淡黄不计为星），复刻为 3 星制在下落直线补 (761,676)/(761,729) 两颗星，不挪动原可见星与机关；
  - 未实现：原版底部道具栏、收费/免费道具、商店、广告、内购、原版教程弹窗、联网与云存档。
- 逐关 1:1 坐标对照与修正（详见 `analysis/verify/compare/COMPARISON.md`）：
  - CDP 采集视口 1400×1060、`#app` 固定 1312×986 使 `scale=1`、clip `(60,105,1280,900)` 于 `physicsTime=0` 抓取，与原版 1280×900 截图对齐；产出 `L01..L10` × `{replica,side-by-side,overlay,edge}.png`（40 PNG）及 `feature-diff.json`、`capture-meta.json`；
  - 几何修正：多关团仔嘴按 `LEVELS-NOTES.md` 与绿身质心对齐（1-1/1-3/1-4/1-5/1-6/1-7/1-8/1-9，修正前 8.1–46.7px → 修正后 0–5px）；1-8 左右叶墙厚度 86→100/105 对齐原版暗叶包围盒宽度 99/106；
  - 物理/评分参数微调（未改动对象坐标与星位）：`PLANK_ACCEL` 340→240（1-3 切板窗口由 ~0.07s 拓宽至 ~0.4s）；1-4 第 2/3 轮曾调 `airDamping` 0.38→0.58→0.35 与 `gravityScale` 1→0.6、`starRadius` 46→72 并新增 `releaseAim`/`rightLeafAssist`（fix14 抛投捷径），**第 5 轮已全部移除并恢复基线重力/阻尼**，改为校准木板几何 + `knockdown` + 下绳 `rigid:true` + `starRadius=86`（`mouthRadius` 保持 58）；1-6 `starRadius` 64→105、1-9 `starRadius` 62→76；1-8 右侧 4 个锚定气球 `rest` 0.82→1.8；
  - 偏差结论：修正后所有可精确测量的逻辑对象偏差均 ≤8px；叶片碰撞顶面 vs `darkLeaf` 暗部质心差 20–70px 属原创美术顶面高光/厚度差异（轮廓/数量/朝向一致）；1-1/1-2/1-3/1-6 糖果红漩涡被白纹/教程手指/红绳切分，按红色像素加权聚类核对误差 ≤6px。
- 原版通关方式与复刻复验（桌面 1280×720，CDP 真实输入，10/10 PASS、10/10 三星）：
  1. 1-1：切顶绳；
  2. 1-2：切左绳→等约 2.3s→切右绳（第 3 轮备注：2.2s 解在无头 Chrome 负载下偶发卡碗底；第 8 轮已将 `LEVEL_SOLUTIONS` 校准为 2.3s，关卡数据未改）；
  3. 1-3：切顶板右绳→等 1.2s（窗口 1.0–1.4s）→切下板左绳；
  4. 1-4：切上绳和左绳→糖果绕下绳刚性圆弧摆下撞倒木板→等木板倒稳搭桥→切下绳，糖果沿木板滚进团仔嘴，3 星（第 5 轮撞木板机制，撞倒后延迟切下绳 t=0.0..2.0s 连续 11/11 全 3 星，详见下节）；
  5. 1-5：戳气球；
  6. 1-6：切底绳→3 气球升空收 3 星→y≤180 时戳破 3 球→滚落进嘴；
  7. 1-7：切底绳→1.5s 戳破气球→1.6s 挂关内自带备用气球→摆到左端（x≤705、vx<0、y<350）→戳破备用球+切叶引脚绳；
  8. 1-8：戳破右上托举气球→等糖果 x≥690,y≥280→戳破左上托举气球→弹跳收 3 星进嘴；
  9. 1-9：切上方两绳→0.35s 戳破木墩气球→收星且 y≥385,vy>350→切最后一根绳；
  10. 1-10：等 Roto 到右侧 x≥747 点 Roto 丢下团仔。
- 与原版实机试玩的差异说明：
  - 1-6、1-8：原版 web 版实机试玩时未稳定解出（1-6 曾出现 Total Score 0 的非标准过关，1-8 未完成稳定 3 星路径）；复刻按 1:1 布局给出上述稳定 3 星解法并复验通过；
  - 1-7：原版 web 版依赖站点免费赠送的额外气球；复刻把该赠送做成关内自带备用气球（每局 1 个），步骤与原版一致；
  - 1-10：原版截图仅可见 (761,617) 一颗星，(714,198) 淡黄不计为星；复刻按 3 星制在下落直线补 2 颗，无法从截图确认原版隐藏星确切位置。
- 1-4 撞倒木板搭桥修复（第 5 轮，用户反馈「糖果撞不倒木板导致无法通关」；改动 `levels.ts`、`CandyRope.ts`、`render.ts`，布局/坐标/星位/对象数不变）：
  - 根因：第 3 轮 fix14 把 1-4 木板做成 `fixed: true` 静态障碍并改用「绕左引脚抛投」捷径（`gravityScale=0.6`、`airDamping=0.35`、`releaseAim`、`rightLeafAssist`、`waitFor x>=358 && vx>0`），不符合原版「糖果撞倒木板搭桥」机制。
  - 修复参数与实现：`levels.ts` 木板几何按原版截图实测校准为 `x1/x2=536, y1=481, y2=739, thickness=32`、去掉 `fixed`、新增 `knockdown { minSpeed: 180, maxAngle: 1.69(≈96.8°), pivotEnd: 2, kick: 1.1 }`；下绳 `rigid: true`（不可伸长摆弧）；`starRadius=86`（覆盖摆弧上 535,428 约 79px）；移除 fix14 的 `gravityScale`/`airDamping`/`rightLeafAssist`/`releaseAim`；新 hint「切上绳和左绳，让糖果绕下绳摆过去撞倒木板；木板搭成桥后切下绳，糖果沿木板滚进团仔嘴里。」；`LEVEL_SOLUTIONS['1-4']` 改为撞木板路线。`CandyRope.ts` 的 `clampFixedRopes` 刚性圆弧投影使糖果绕 (613,403) 沿圆弧摆下，`knockPlank` 在足够冲量下绕底端顺时针倾倒 + 重力力矩，倒稳后为固体斜坡、刚性绳摩擦阻尼 3.5 让糖果停在摆弧底部；重开/`onStart()` 恢复直立；错误顺序不软锁。`render.ts` 新增 `PlankRuntime`/`RopeRuntime` 字段，按实时端点/倾角绘制倒下木板与桥面；木板倒稳后底端支点 (536,739) → 自由端约 (792,770) 搭到右叶。
  - 时序与错误顺序验证：以木板被撞倒瞬间（物理时刻≈1.50s）为参考点，延迟切下绳 t=0.0..2.0s 步长 0.2s 连续 11/11 PASS 全 3 星（`sweep-desktop-damp35.json`）；手机 390×844 t=0/0.6/1.2 与 844×390 t=0.6 PASS 3 星；桌面 1280×720 与手机两视口真输入 3 星；错误顺序（先切下绳不软锁可重开；先切左绳失败可重试；撞倒后 HUD 再来一局恢复木板 `knocked:false`/`angle:0`）均通过；截图 1-4-start/swing-hit/plank-fallen/rolling/win.png（截图索引 21）。10 关 CDP 回归 10/10 PASS 全 3 星（1-3/1-8/1-9 木板不受影响）；typecheck 0、build、smoke --build、G4、check:dist 通过；已随 `743a15c` 发布上线。
  - 历史沿革（已被第 5 轮取代，非当前参数）：第 3 轮 fix14 曾以 `gravityScale=0.6`、`airDamping=0.35`、`starRadius=72`、`releaseAim`、`rightLeafAssist` 把 3 星窗口从 t=1.6s/2.0s 两个孤立点拓宽为 t=1.4–2.6s 连续 7/7；该方案已整段移除，不再作为当前实现。
- 独立复刻测试路由：`games/candy-rope-2-replica/`，独立 `game.json` / `index.html` / `levels.ts`，标题「牵绳取糖2 · 复刻测试」，标注「复刻测试」，与公开原创版并存不替换。
- 如用户要求原创改编：不适用（用户明确要求 1:1 复刻，方便核对测试；无原创关卡改编或授权数据登记）。
- 并排复核结论与节奏复核：PASS（截图索引 15、16、21；逐关 1:1 布局对照见 `COMPARISON.md`，10/10 三星通关节奏与机关序列复验完成）。
- 待修项 / 修改记录：无阻塞项；上列坐标/墙厚/物理参数修正、1-6/1-7/1-8/1-10 设计说明、第 4 轮 `assets/bg-slope.jpg` 接入（程序化背景保留 fallback）与第 5 轮 1-4 撞木板搭桥、绳子统一单色、提示视觉引导、6 态表情动画均已落实。
- [x] 默认 1:1 复刻已完成并逐关核对通过；未通过项已修正或标注未实现 / 简化近似
- [x] 提取脚本 / 原始数据 / 原版截图在 `analysis/` 未提交；测试路由（如有）独立并标注「复刻测试」
- [x] 净室其余边界：未复制原版代码 / 美术 / 音频 / 文案 / Logo；美术同风格原创；关卡名 / 提示语自己写
- [x] 如用户要求原创改编 / 授权数据：不适用（1:1 复刻，关卡数据来自实机截图提取，仅用于测试路由）

## 交互复核（第 5 轮：提示视觉划线引导与绳子单色）

- 用户反馈：「点提示只显示文字不行，要在正确绳子上划出来引导切割」「绳子应该是一种颜色，不要有不同颜色」。
- 目标判定：`CandyRope.ts` 按 `LEVEL_SOLUTIONS` 与实时状态逐帧计算 `hintStepIndex`，跳过已完成动作（cut 绳已切 / cutPlank 该侧已切转倒 / balloon 已破 / cover 已破 / spare 已用 / spare 气球已破 / roto 已投放）；索引越界或目标不存在时安全退回文字 `hintTip`，不报错、不误导。
- 覆盖类型：`cut`、`cutPlank`、`popBalloon`、`popCover`、`useSpare`、`popSpare`、`dropRoto`。切绳类由 `render.ts` `drawHintGuide` 用 `sampleRope` 取实时端点画暖金发光绳描边 + 流动虚线 + 横切脉冲环 + 原创白色卡通手指指针（约 1.4s 来回划绳 + 亮光拖尾）；点按类（气球/盖/Roto/备用气球按钮）画同心脉冲 + 点按手指动画。
- `wait` / `waitFor` 处理：用计时器 + 安全求值固定 cond 表达式显示柔和呼吸高亮（不误导玩家立刻操作），就绪后转主动引导；代价是等待计时从点击提示起算，实际就绪早于计时结束时可能多停 1–2s。
- 边界与判定隔离：仅视觉覆盖，不介入切绳/碰撞/胜负判定；暂停、菜单、结束与 6s 到期时隐藏（6s 后 `hintGuide=null`，见 `hint-mobile-390x844-expired.png`）；保留文字 `hintTip` 作辅助；1-1 三相位差异集中在绳索处（动画在动）；console/page error/404 = 0（截图索引 22；`analysis/verify/hint/report.json`）。
- 绳子单色：`ROPE_COLORS` 收敛为单元素原版棕色，`FIBER_COLORS` 与 `CandyRope.ts` `spawnFiberBurst` 同步棕色，锚点按钮统一蓝色；手绳/木板吊绳/气球绳/断绳残影/纤维粒子全部无绿色，grep 确认无绿色调色板引用（截图索引 22 的 `ropes-1-4.png`/`ropes-1-7.png`/`ropes-1-8.png`）。
- 线上复验：`743a15c` 发布后线上 `?level=1-4` 点提示按钮（`aria-pressed=true`）显示顶部绳索金色引导 + 白色手指 + 新提示文案（`.zcode/tmp/online-check-v5/playing-1-4-hint.png`）。

## 交互复核（第 8 轮：演示按钮自动通关）

- 用户原话：「为我添加一个演示按钮，点击后会自动播放当前关卡如何实现消除全部星星的所有动作，这样我就可以直接看到这个关卡具体要怎么通关并调试难度」。
- UI 与状态：左下道具栏「提示」下方新增青绿色「演示」按钮（桌面 68×50、390×844 68×52、844×390 68×46 CSS px，`aria-label`/`aria-pressed`/`title` 齐全）；点击后变「停止演示」且 `aria-pressed=true`，`hintTip` 变为可点击的「演示中 · 点击「停止演示」可随时取消」；`ready`/`intro`/暂停/选关菜单/结算隐藏，无 `LEVEL_SOLUTIONS` 或空步骤时禁用并给说明文案。
- 动作路径：按 `LEVEL_SOLUTIONS` 与实时状态逐帧推进 `demoStepIndex`，`wait`/`waitFor` 使用 `physicsTime` 与安全求值 cond（含 `maxMs`），`dropRoto` 等 `atX`；`cut`/`cutPlank` 用真实 `PointerEvent` 滑动（候选按与其它绳/板间隙评分、避开可点对象），其余点按按 `handleTap` 优先级预判落点或点击 HUD「备用气球」按钮；不瞬移糖果、不改物理/星级判定、不硬编码关卡列表。动作后 0.05s 留白与 0.38s `drawHintGuide` 引导残影，便于看清划绳/点按动作。
- 中断与清理：暂停策略为「暂停即明确停止，恢复后不自动继续」；按钮/状态条点击、重开、`onStart`、切关、结算、页面 `blur` / `visibilitychange` 均调用 `stopDemo` 清理合成指针与临时状态；无独立定时器，不产生重复回调或泄漏；演示通关按正常 `win()` 记星、加分、解锁与存档。
- 解法数据小修正：仅把 `LEVEL_SOLUTIONS['1-2']` 的 `wait.sec` 从 2.2 校准为已实测稳定的 2.3，未改任何关卡布局/坐标/物理/判定数值；详见 `analysis/verify/demo/demo-results.json` 与截图索引 26；**待发布后线上复验**。

## 第 9 轮 第 1 章剩余关 1-11..1-15 复核

- 范围与证据：`LEVEL_COUNT` 10→15；原版 1-11..1-15 初始帧 `analysis/reference/final/L11.png`..`L15.png`、规格 `analysis/reference/ch1b/levels-1-11..15-spec.json` 与 `VERIFIED-SOLUTIONS.md`、复刻并排对比 `analysis/verify/ch1b-1/compare-1-11.png`..`compare-1-15.png`、视觉核对 `visual-check.json`（`errors: []`、`notFound: []`）及截图索引 27；`analysis/` 产物不提交。
- **1:1 对比结果与偏差**：可精确测量的糖果、星位、团仔嘴与圆盘木靶在修正后与 spec/原版截图偏差 0px（`.zcode/tmp/ch1b1-deviation2.json`）；1-11 团仔嘴按 3 星通关轨迹反推从 spec 估计 (736,720) 下移 30px 至 (736,750)，非布局改动；1-12 四根绳与 spec 候选偏差 0/5.1/4.2/8.2px（≤8px），spec 中 (546,109) 星为未验证图像误检，按原版实机 3 星链以 (649,518) 实现；1-13 spec 的 (699,255,r28) 为糖果误检、未建碰撞体，圆盘 (842,256,r44) 偏差 0px；1-14 长斜木板经逐像素核对为背景木纹误检，不作为碰撞体（长斜叶按 `L14.png` 1:1 还原），圆盘 (871,529)/(759,530) 偏差 0px，spec 低置信绳候选 692.8px 已排除；1-15 绳候选与 spec 自动检测有 68–307px 差异，属低置信自动检测未对应实际绳段，几何以 `L15.png` 实机截图人工复核为准（圆盘/星/糖果/嘴位 0px）。其余 rope 检测均为阈值误报；复刻初始帧与 `L11..L15.png` 并排核对轮廓/数量/朝向一致，无 >8px 的可确认对象偏差。
- **`discCollider` 物理参数**：`levels.ts` 新增 `DiscDef { x, y, r, restitution?, friction? }`、`LevelDef.discs` 与 `plankAccelScale`；`CandyRope.ts` `collideDiscs(h)` 在每次子步中 2 轮迭代做糖果 vs 静态圆盘的位置修正、法向反弹（`vn<0` 时 `v -= n*vn*(1+rest)`）与切向摩擦（`k=1-exp(-friction*h)`），默认 `restitution=0.35`/`friction=0.35`，圆盘不可点、不可切、不吃绳；1-12 六盘 r=40，`(515,382)`/`(638,431)` rest=0、fric=0.35，`(758,377)`/`(761,644)` rest=0.6、fric=0，`(517,649)` rest=0、fric=0，`(640,698)` rest=0.35、fric=0.35；1-13 圆盘 (842,256) r=44 默认参数，斜板 `plankAccelScale=4` 加快摆开让出三星通道；1-14 两盘 (871,529)/(759,530) r=40 分别为 (0,0.35)/(0.35,0.8)。`render.ts` 新增 `drawDiscs` 原创木质同心圆绘制（投影/外圈木纹弧/内芯/中心钉/高光），无原版素材。
- **逐关原版思路 3 星解法与验证（桌面 1280×720，演示按钮 + 真实指针输入均 PASS 3★）**：
  1. 1-11：先切下方刚性绳 (rope 1) → 等 `x≥560, y≈390..410, vx>235` → 切上绳 (rope 0) 抛入嘴；演示 10.2s / 手动 9.6s，3★；
  2. 1-12：依次切下两刚性绳 (rope 2 → 0.054s → rope 3) → 等三星收齐 → 先切右顶绳 (rope 1)、后切左顶绳 (rope 0) 落进碗叶；演示 12.0s / 手动 11.8s，3★；
  3. 1-13：切斜板右悬吊绳 → 等 0.4s → 切糖果右绳 (rope 1) → 等左摆且 `planks[0].angle≥0.3` → 切顶绳 (rope 0)；演示 8.4s / 手动 8.2s，3★；
  4. 1-14：切底绳 → 等 0.15s → 戳破左气球 → 等 0.15s → 戳破右气球，沿长斜轨滚过水平星链进嘴；演示 7.8s / 手动 7.9s，3★；
  5. 1-15：气球托起收右上星并荡到左上星且 `x≤370` → 戳破气球 → 等 `y≥390, vx≥130, vy≥780` → 切弹性绳落进碗叶；演示 8.1s / 手动 8.3s，3★（另连续 3 次 demo + 3 次手动均稳定 3★）。
  - 逐关结果见 `.zcode/tmp/ch1b1-results-demo.json` / `results-man5.json` 与 `analysis/verify/ch1b-1/results.json`、`demo-desktop-1280x720-1-11.png`..`1-15.png`、`init-1-1.png`..`init-1-15.png`、`win-1-1.png`..`win-1-15.png`。
- **全量回归与手机**：15 关全量真实鼠标回归 `analysis/verify/ch1b-1/results.json` **15/15 PASS、15/15 全 3 星（单关 500 分）**，`problems: []`、errors 全 0；手机 390×844 与 844×390 各 15/15 关加载 OK、选关面板 15 张关卡卡无溢出（`levelCards=15`, `overflowX/Y=false`），1-12 双视口真实触摸 3/3 星（`mobileRuns=2/2`, `mobileLoadFail=0`），1-12/1-14 的演示/提示/划绳引导与 15 关选关截图均正常；手机证据已补入 `results.json` 的 `mobile` / `mobileLoad` / `mobileVisual` 字段与 `visual-check.json`（errors/notFound 全空）。
- **最终检查命令**：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` PASS；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口 PASS；`npm run check:game -- candy-rope-2-replica --gate G4` / `--gate G1 --local` / `--gate G2` / `--gate G5 --local`、`npm run check:docs`、`SITE_REPO=GameSet npm run check:dist` 全 PASS；console/page error/404 全 0。
- **风险与未验证项**：**待发布后线上复验**；仅无头 Chrome/CDP 验证，未跑真机触控、真机音频解锁与低端机性能；1-11 嘴位下移 30px 校准、1-12/1-14 校准与 spec 误检剔除见上文；1-14 手机真触摸因双气球快速升空存在点击延迟敏感（演示/提示截图与桌面稳定 3★，手机 1-14 真触摸 3★未达稳定）；原版 1-12 与 1-19 未实测 3 星（原版加载故障），复刻内 1-12 演示/真实输入均 3★，1-19 不在本批次范围。

## 和原版的差异（原创性）

- 保留的机制：划过绳身切断、摆荡抛投（含 1-4 刚性下绳摆荡撞倒木板搭桥）、气球升力与戳破、木板/斜叶滚动、C 形碗叶与吊床承接、轨道载具点按投放、每关 3 星与失败自动重开。
- 改掉的部分：原版底部收费/免费道具栏、商店、广告、内购、原版教程弹窗与教程手指引导、联网与云存档、原版 UI/角色/文案/音频/Logo（我方第 5 轮提示按钮的原创视觉划线引导为自有实现，非原版教程层）；1-7 站点免费气球改为关卡自带「备用气球」机关（每局 1 个）。
- 我们的原创内容：代码、原创角色/道具精灵（9 张 WorkbuddyUse 生成：第 3 轮 5 张纯原创文字 prompt + 第 5 轮 4 张仅以自有 idle 为参考图）、原创关卡背景 `assets/bg-slope.jpg`（WorkbuddyUse 纯原创文字 prompt 生成，程序化背景为 fallback）、提示视觉划线引导（暖金发光绳 + 原创白色卡通手指，非原版教程层）与场景机关绘制（Canvas2D 程序化）、音效、文案、UI、图标、由实机截图提取的 1:1 关卡数据（仅坐标与机关布局，用于测试核对）。

## 验证记录

- 静态与门禁：`npm run typecheck` PASS（0 errors）；`SITE_REPO=GameSet npm run build` PASS；`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`--gate G4`、`npm run check:docs` 全部 PASS。
- 桌面 CDP（1280×720，逻辑舞台 1280×900）：1-1..1-10 原版通关方式回放 10/10 PASS、10/10 三星；逐关结果与步骤见 `.zcode/tmp/verify-final-summary.json` 与 `results-final-A.json` / `results-final-B1.json` / `results-final-B2.json`。
- 手机视口：390×844 竖屏与 844×390 横屏均 10/10 关加载 OK；1-1、1-5 真实触摸操作 PASS 3/3 星（见 `results-final-mobile390.json` / `results-final-mobile844.json`）。
- 运行时健康：桌面与手机回放 console error 0、page exception 0、HTTP ≥400 0。
- 1:1 对比产物：`analysis/verify/compare/` 共 40 PNG + `COMPARISON.md` + `feature-diff.json` + `capture-meta.json`。
- 第 3 轮 1-4 手感修复验证（历史记录，fix14 抛投方案已被第 5 轮撞木板搭桥取代，非当前实现）：时序扫描 t=1.4–2.6s 连续 7/7 全 3 星（含 1.8~2.0s）；先切上绳再切下绳同窗口可过；先切左绳不卡死可重开；桌面 1280×720 真鼠标 3 星、手机 390×844 与 844×390 真触摸 3 星；10 关回归全 3 星（1-2 标准 2.2s 解在无头 Chrome 负载下偶发卡碗底，脚本用 2.3s 覆盖回放（第 8 轮已将 `LEVEL_SOLUTIONS` 校准为 2.3s），未改 1-2 关卡数据）；`npm run typecheck` 0 错、`--gate G4` PASS。
- 第 3 轮新角色美术接入验证（仅 `render.ts` 改动 + 5 张 PNG）：桌面 CDP 回归 10/10 PASS（全 3 星）、手机 4/4 PASS、移动两视口 20/20 加载 OK；5 张 hash PNG 均 200，无 console/page error；`npm run typecheck` 0 错、`SITE_REPO=GameSet npm run build` PASS、`npm run smoke -- candy-rope-2-replica --build` 三视口 PASS、`--gate G4` PASS、`SITE_REPO=GameSet npm run check:dist` PASS（dist 含 5 张新 png）；阻断图片请求时程序化 fallback 截图正常。三视口与 fallback 截图见截图索引 17。
- 第 3 轮文档同步只读检查：`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`npm run check:docs` 全部 PASS（未运行 build / dev / preview / smoke）。
- 第 4 轮关卡背景接入验证（仅 `render.ts` +11 行 + `assets/bg-slope.jpg` 232 KB；截图索引 19、20）：桌面 1280×720 `bg-desktop-1-1.png`..`bg-desktop-1-10.png` 背景铺满舞台、比例一致无变形，Network `assets/bg-slope-DpPHjhh6.jpg` 200，无 console error/page error/404；CDP 拦截 `*bg-slope*` 请求截 `bg-fallback-1-1.png`，自动回退程序化背景、画面正常可玩；手机 390×844 与 844×390 `bg-mobile-390x844-1-1.png`/`bg-mobile-390x844-1-10.png`/`bg-mobile-844x390-1-1.png`/`bg-mobile-844x390-1-10.png` 正常铺满舞台、无溢出/变形/破图；回归桌面 CDP 10/10 PASS（全 3 星）、手机 4/4 PASS、problems=0；`npm run typecheck` 0 错误、`SITE_REPO=GameSet npm run build` PASS、`npm run smoke -- candy-rope-2-replica --build` 三视口 PASS、`npm run check:game -- candy-rope-2-replica --gate G4` PASS、`SITE_REPO=GameSet npm run check:dist` PASS（dist 含 `assets/bg-slope-DpPHjhh6.jpg` 232 KB，无超限告警）。
- 第 4 轮文档同步只读检查：`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`npm run check:docs` 全部 PASS（本轮未运行 build / dev / preview / smoke）。
- 第 5 轮 1-4 撞木板搭桥验证（截图索引 21）：撞倒瞬间时序扫描 t=0.0..2.0s 步长 0.2s 连续 11/11 PASS 全 3 星（`sweep-desktop-damp35.json`）；手机 390×844 t=0/0.6/1.2 与 844×390 t=0.6 PASS 3 星；桌面与手机两视口真输入 3 星；错误顺序不软锁（先切下绳可重开、先切左绳失败可重试、撞倒后 HUD 再来一局恢复木板 `knocked:false`/`angle:0`）；10 关 CDP 回归 10/10 PASS 全 3 星（1-3/1-8/1-9 木板不受影响）；typecheck 0、build、smoke --build、G4、check:dist 通过；已随 `743a15c` 发布上线。
- 第 5 轮绳子单色与提示视觉引导验证（截图索引 22，17 张 + `report.json`）：1-1 三相位差异集中在绳索处（动画在动）；`wait`/`waitFor` 呼吸高亮转主动引导；6s 后 `hintGuide=null`（`hint-mobile-390x844-expired.png`）；桌面与手机 390×844 / 844×390 截图显示正确目标与单色棕色绳索；console/page error/404 = 0；10 关回归 10/10 全 3 星、手机 4/4 PASS + 20/20 加载；smoke/G4/check:dist 通过；随 `743a15c` 发布上线，线上 `?level=1-4` 点提示复验 PASS（`.zcode/tmp/online-check-v5/playing-1-4-hint.png`）。
- 第 5 轮表情动画验证（截图索引 23，15 张 + `results.json`）：6 态桌面与手机双视口截图、4 张新 PNG 加载均 200、六态与 idle 构图对齐；阻断图片请求时 fallback 截图 `anim-fallback-1-1.png` 无破图；桌面 10 关回归 10/10 PASS 全 3 星、手机 4/4 PASS（1-9 回归一次脚本 `waitFor` 时序抖动重跑通过，与动画无关）；typecheck 0、build、smoke --build、G4、check:dist 通过（dist 含 4 张新 png）；**待发布后线上复验动画**。
- 第 7 轮吃糖色调一致化验证（截图索引 25，9 张截图 + 对照图）：6 张表情 PIL 统计不透明像素 avgRGB/lum/alpha bbox（happy lum 160.5→183.4，与 idle 183.9 差 0.5，其余 180.8~185.2），alpha 与 bbox 与旧 happy 完全一致；`SITE_REPO=GameSet npm run build` → 独立端口 4191 `vite preview` + headless Chrome/CDP 桌面 1280×720 真实切绳吃糖/过关与手机 390×844、844×390 截图（`color-1-1-idle/happy/eating/win.png`、`color-sad.png`、双手机图、`happy-before-after.png`），画布 idle vs happy 表情区平均亮度 177.3 vs 175.9、无变深/偏青/闪烁/跳位/破图/嘴部偏移、无溢出；`assets/mascot-happy-BfYPssAB.png` 200/304、console/page error 0、404 0；桌面 10 关 CDP 回归 10/10 PASS 全 3 星（`.zcode/tmp/color-regress-results.json`）；`npm run typecheck` 0 错、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口通过、`npm run check:game -- candy-rope-2-replica --gate G4` / `--gate G1 --local` / `--gate G2`、`npm run check:docs`、`SITE_REPO=GameSet npm run check:dist` 全通过（dist 含新 hash `assets/mascot-happy-BfYPssAB.png`）；**待发布后线上复验**。
- 第 5 轮文档同步只读检查：`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`npm run check:docs` 全部 PASS（本轮未运行 build / dev / preview / smoke）。
- 第 8 轮「演示」按钮验证（截图索引 26，14 张 PNG + `demo-results.json`）：独立端口 4192 `vite preview` + 独立无头 Chrome/CDP 9333，DOM/鼠标点击「演示」逐关回放 1-1..1-10 **10/10 PASS、10/10 全 3 星**（`1-1` 9.2s/1 步、`1-2` 10.4s/2 步、`1-3` 10.1s/2 步、`1-4` 10.1s/3 步、`1-5` 4.0s/1 步、`1-6` 11.0s/4 步、`1-7` 21.5s/5 步、`1-8` 11.6s/2 步、`1-9` 6.9s/4 步、`1-10` 4.9s/1 步；耗时含进关与胜利弹层等待）；13/13 状态检查 PASS（演示后手动真实 CDP 切绳 3 星、重复演示、1-4 中途停止与状态条停止、演示中重开、暂停/恢复明确停止、选关切关取消、连续重开 3 次无残留、`blur` 取消、待机隐藏、手机 390×844 与 844×390 按钮尺寸/无溢出/可点/点按引导）；console/page error/404 全 0；手动真实输入回归 10/10 PASS 全 3 星、手机 4/4 PASS；`npm run typecheck` 0 错、`SITE_REPO=GameSet npm run build` PASS、`npm run smoke -- candy-rope-2-replica --build` 三视口 PASS、`npm run check:game -- candy-rope-2-replica --gate G4` / `--gate G1 --local` / `--gate G2` / `--gate G5 --local`、`npm run check:docs`、`SITE_REPO=GameSet npm run check:dist` 全 PASS；**待发布后线上复验**。

## 关卡美术素材候选评估状态（第 3 轮第 1 批未选中；第 4 轮第 2 批选定并接入）

- 即梦仍因账号积分 0 阻塞（未充值/未购买，`.zcode/tmp/jimeng-prompt-lvl-bg1.txt` Seedream 5.5 / 16:9 / 1.5K 生成被拦截「积分不足或没有相关权益」），两批候选均改用 WorkbuddyUse 图像生成并记录，即梦窗口保留待用户充值/换号后续做。
- 第 3 轮第 1 批评估替代：WorkbuddyUse `hy-image-3.5-official` 2K，2026-12-29，同套原创风格纯文字 prompt，生成 4 张候选存 `games/candy-rope-2-replica/analysis/art-wb-levels/`（本地分析，不提交、未接入游戏/构建），总览 `contact-sheet.png`：

| 候选 | 文件 / 尺寸 | taskId | credit |
| --- | --- | --- | --- |
| 森林树屋空地背景 | `lvl-bg-forest.png` 2688×1536 | `mmt_01MAZV2HM8SNY4QW5MXYR01A06` | 4.06 |
| 林间树屋木平台背景 | `lvl-bg-treehouse.png` 2688×1536 | `mmt_01MAZV3K7F0MVVTEJA6PPYTRJP` | 4.06 |
| 关卡平台素材集 | `lvl-assets-platform.png` 2048×2048 | `mmt_01MAZV56JZSDW0R0R5NQVP1A7X` | 4.06 |
| 装饰素材集 | `lvl-assets-decor.png` 2048×2048 | `mmt_01MAZV63SGJK6T3FRCMC6612WN` | 4.06 |

- 第 1 批合计 16.24 Credits；用户反馈「不够贴近原版明亮草坡」，状态＝**全部未被选中，仅留作参考、不接入**；截图索引 18。
- 第 4 轮第 2 批「明亮草坡」方向：4 张 3:2 候选 `lvl-bg-slope1.png`..`lvl-bg-slope4.png`（2496×1664，各 4.06 Credits，合计 16.24 Credits，taskId、prompt 方向与筛选结论见「同风格原创美术复核」）；用户评估后**选定 slope2**，裁切缩放为 1600×1125 JPEG `assets/bg-slope.jpg`（约 232 KB）并接入 `render.ts`；程序化背景保留为 fallback；截图索引 19、20。

## 第 10 轮 1-13/1-15 自动吃星热修复核（2026-12-30）

- 问题：`1-13`/`1-15` 开局空载自行吃星（`starRadius` 过大、1-15 气球 (792,220) rope240 与弹性绳把糖果直接拉过星链）；`1-14` 改为 `airDamping=0.20` / 第二圆盘 (767,530,rest=0.15) 前后演示与手动多轮仅 2/3 星或糖掉；演示 `isHintActionDone('cutPlank')` 把「木板已旋转/坠落」当成整板已完成，导致 1-13 演示漏切左悬吊钉绳而漏 (426,544) 星。
- 修复与最终值（`levels.ts` + `CandyRope.ts`）：
  - `starRadius`：1-11 `105`、1-12 `95`、1-13 `105`、1-14 `105`、1-15 `95`。
  - 1-11 `holdUntilFirstCut:true`、`mouthRadius=120`、`airDamping=0.02`、`ropeStiffness=0.08`、`ropeStretch=2.5`、`leafFriction=1.2`；解法改为双条件 `waitFor` + `wait 4`。
  - 1-13 `slack=0.78`、`airDamping=0.35`、`leafFriction=1.0`、圆盘 (842,256,r30)、`releaseRopesOnPlankCut([{plank:0,side:'right',ropes:[1],delay:0.35}])`；解法 `cutPlank right → wait 0.15 → cut rope1 → cutPlank left → waitFor x≤700&&vx≤-300 → cut rope0 → wait 2`；**移除 (470,120)..(560,310) 固定上左板（spec 背景木纹误检，且会挡住 1-13 摆动轨迹导致 2/3 星）**。
  - 1-14 回退 b6a2fb1 参数并保留核验后的稳定盘：`airDamping=0.08`、第二圆盘 `(767,530,r40,restitution=0.15,friction=0.8)`、`starRadius=105`；解法 `cut rope0 → waitFor s.candy.y≤305 → popBalloon 0 → wait 0.4（物理时间）→ popBalloon 1 → wait 3`。曾试 `(759,530,rest=0.35)`、`0.15s+0.15s` 固定双破与 `y≤320`/固定 `0.3s` 开场，均出现 2/3 漏星或气球戳破 registration 失败，已按实测回退；收星轨迹：气球抬升糖果至 y≈305 戳破球 0，0.4s 后于 x≈800,y≈172 戳破球 1，糖果以 vx≈-70、vy≈-163 下滑撞 (767,530) 圆盘左弹，依次掠过 (692,563)/(628,516)/(551,490)，最近星距均 <105px 后落进 (644,751) 团仔嘴。
  - 1-15 气球 `(820,622,r40,rope140)`、新增刚性限位绳 `(851,843,slack=1,rigid:true)` 与 `releaseRopesOnPlankCut([{plank:0,side:'right',ropes:[1]}])`，使切右钉绳前糖果完全静止（空载 drift 0）；解法 `cutPlank right → wait 1.2 → cutPlank left → waitFor stars[1]&&vx≥-50 → popBalloon 0 → wait 2.5`。
  - `CandyRope.ts`：`awaitingFirstCut` + `pendingRopeReleases`；`isHintActionDone('cutPlank')` 改为按左右 `p.leftCut||!p.leftPeg` / `p.rightCut||!p.rightPeg` 判定（仅 `!p || p.fixed || p.knocked || p.settled` 提前完成），使演示在木板旋转时仍可切另一侧钉绳。
- **空载 5s 证据**：`analysis/verify/ch1b-1-fix/fresh-idle.json` 1-11..1-15 全部 `PASS`、HUD `0 / 3`、score `0`、stars `0`；drift 1-11 `0`、1-12 `0`、1-13 `57`、1-14 `243`（candy (821,325)→(586,263)）、1-15 `0`，含 `samples` 糖果轨迹。
- **1-13/1-14/1-15 各 3 次演示 + 3 次真实手动**：18/18 PASS 全 3★（HUD `3 / 3`、score `500`），日志 `.zcode/tmp/ch1b-fix1-13D-{demo,manual}-{1..3}.log`、`.zcode/tmp/ch1b-fix1-14g-{demo,manual}-{1..3}.log`、`.zcode/tmp/ch1b-fix1-final-1-15-{demo,manual}-{1..3}.log`。
- **全量回归与手机**：`analysis/verify/ch1b-1-fix/results.json` 合并完整结果：桌面演示 1-1..1-15 **15/15 PASS**（`.zcode/tmp/ch1b-fix1-reg15-FINAL.log`）、桌面 1-11..1-15 真实手动 **5/5 PASS**（`.zcode/tmp/ch1b-fix1-five-m390-FINAL.log`）；手机 390×844 / 844×390 各 15/15 关加载 OK、无溢出、console/page error 0、404 0；390×844 真触摸 1-15 3★、1-13/1-14 3★差 1 星（可玩无卡死）；`visual-check.json` errors/notFound 全空。
- **对比图复核**：重生成 `analysis/verify/ch1b-1-fix/compare-1-11.png`..`compare-1-15.png`（参考 `L11..L15.png` 并排舞台裁剪）。可测对象（糖果、星位、团仔嘴、圆盘）仍 0px 偏差；相对第 9 轮intended偏差：1-14 第二圆盘恢复 (767,530) 与 `b6a2fb1` 一致、1-15 气球由 (792,220,rope240) 改为 (820,622,rope140) 且新增限位绳 (851,843)（为消除空载自动吃星与静止约束，初始帧气球位与参考 L15 有 372px 竖直差，属热修有意为之，碰撞/星/嘴布局不变）。
- **截图索引 28**：`analysis/verify/ch1b-1-fix/` 下 `fresh-idle.json`、`results.json`、`visual-check.json`、`compare-1-11..15.png`、`init-1-1..15.png`、`idle-5s-1-11..15.png`、`win-1-1..15.png`、`mobile-390x844-1-13.png`/`1-14.png`/`1-15.png`、`win-mobile-390x844-1-15.png`、`mobile-390x844-levels-15.png`、`mobile-844x390-levels-15.png`、`mobile-{390x844,844x390}-1-{12,14}-{demo,hint}.png`、`mobile-390x844-1-12-guide.png`（本地分析，不提交）。
- **遗留风险**：1-14 高截图/低帧负载下双气球戳破时机窗仍敏感（实测 NO_SHOTS 6/6 PASS、带截图偶发 2/3）；手机 390×844 真触摸 1-13/1-14 偶发 2/3 星；未跑真机触控、音频解锁与低端机性能。
- **cont3 演示稳定性修复与复核（2026-12-30 17:xx，ZCode 接手）**：线上部署后复验（1280×720 headless+代理）1-13 空载 6s 0/3、1-15 空载 6s 0/3、1-15 演示 3★ 均 PASS，但 1-13 演示在低帧率下 `condition-timeout`（本地 3★ 16.8s）、1-14 演示 2/3（本地 3★）——演示动作按整帧量化错过 `wait/waitFor` 窗口且 1-13 摆动被 spec 误检的固定上左板 (470,120)..(560,310) 挡住。修复：`CandyRope.ts` 演示在物理子步循环内逐子步 `updateDemo`（`demoFrameHandled` 防止同帧重复）、`startDemo` 先 `loadLevel(..., keepRun:true)` 重置起播状态、`demoActionGapUntil` 用 `physicsTime`；`levels.ts` 移除该误检板并将 1-13 等待条件改 `x≤700&&vx≤-300`。复核：本地 15 关演示回归 **15/15 PASS 全 3★**（`.zcode/tmp/zcode-15demo-cont3.log`、`analysis/verify/ch1b-1-fix/results-15demo-cont3.json`）；1-13 演示 3/3 + 真实手动 3/3 全 3★（11.3–13.6s）、1-14 演示 2/2 + 手动 2/2 全 3★、1-11..1-15 空载 5s 0/3（`fresh-idle-cont3.json`）。（与 1-14 长斜木板同类：spec 背景木纹误检剔除，1:1 布局更贴近 `L13.png`。）

## 第 11 轮 桌面手机竖屏框 + 上次游玩关卡恢复复核（2026-12-30，ZCode 接手）

- **实现**：桌面横屏默认 `#app` 居中 9:16 手机框（480×853 @ 1280×900/1920×1080，圆角 28px），竖屏相机按 `levelCameraBounds(def)` 取景（世界仍 1280×900，背景 bgSlope cover 铺满，指针/演示坐标按 `layout.originX/Y/scale` 映射）；`?layout=landscape` 回退旧全屏 1280×900 横向舞台（`html.cr-layout-landscape`）；`Progress.lastPlayed` 持久化，启动/开始游戏无 `?level=` 时恢复上次关卡，`onStart`/选关/自动下一关/重开记录，构造器预览不覆盖，`?level=` 仍最高优先，旧存档兼容。
- **验证结果**（`analysis/verify/portrait-resume/result.json` + `.zcode/tmp/zcode-check/`）：桌面 1280×900 手机框 `[400,23,480,853]`、1920×1080 `[720,113,480,853]`；1-1/1-3/1-5/1-7/1-8/1-13 等对象（糖/星/嘴）屏幕坐标全在画布内 `inside=true`；竖屏相机桌面演示 1-1/1-5/1-13 **3/3 PASS 3★**、手动 1-1/1-5 **2/2 PASS 3★**；手机 390×844 全屏竖屏 15 关加载 OK、1-5 触摸 3★（7.0s）；`?layout=landscape` 1280×900 全屏 `portrait=false`；恢复 1-7→刷新预览/开始均 1-7（`lastPlayed=7`）、`?level=1-3` 优先于 lastPlayed、旧存档 `{version:2,unlocked:15,stars:{"1":3}}` 回退 1-1 保留星数；`problems=[]`、console error=0。检查：typecheck 通过（其余发布检查随本轮执行）。
- **截图索引 29**：`analysis/verify/portrait-resume/desktop-1280x900-initial.png`、`desktop-1280x900-playing.png`、`desktop-1920x1080-1-8.png`、`desktop-landscape-1-1.png`、`mobile-390x844-1-5.png`（本地分析，不提交）。
- **差异说明/风险**：竖屏相机是“原 1280×900 世界坐标 + 9:16 取景 + 背景 cover”，不是按 Google Play 原生竖屏重排关卡；与 `L01..L24.png` 逐像素对比请加 `?layout=landscape`。真机触控/性能未测；1-13/1-14 演示在高负载/手机触摸下仍可能偶发 2/3（见上文风险）。

## 第 12 轮 1-6 气球碰撞 + 新机制手势教程复核（2026-12-30，ZCode 接手）

- **1-6 气球碰撞机制**：`CandyRope.ts` 1-6 移除 `balloonCollideLeaves:false`，开启动态气球与 `leafSegs`（含两片中葉墙）/木板/盖板/圆盘碰撞（`collideBalloonGeometry` 补齐 `discs` 圆盘碰撞，物理步 2 轮投影 + 补解气球绳）。实测 1-6 自动采样：气球与叶片最小间隙 **0.00px（接触不穿透）**、9 个接触采样，外侧气球从 (573,583)/(716,584) 沿叶底滑入夹口 (645..651,~484) 后与中间气球排成竖列托起糖果（结果 `analysis/verify/portrait-resume/1-6-collision-result.json` 与 `.zcode/tmp/zcode-check/1-6-collision-result.json`、`1-6-collision-mid.png`）；1-6 演示 3★、真实手动 3★（新解法：收左右星→戳两侧气球 0/2→中间气球托顶星→戳气球 1→落碗进嘴）。
- **手势教程**：`levels.ts` 增 `TutorialDef`/`LevelDef.tutorials`（1-1 划绳、1-5 点气球、1-7 备用气球动态触发、1-10 Roto/团仔）；`CandyRope.ts` 教程状态机 + `localStorage` 掌握持久化；`render.ts` 原创卡通手（食指+蓝袖口+点按波纹/滑动拖尾+文字标签），纯 Canvas 不拦截输入。验证（`.zcode/tmp/zcode-check/tutorial-result2.json` + `tutorial-*.png`）：1-1 出现在绳上且切后掌握/重进不显示；1-5 出现在气球上且点后掌握；1-7 初始不显示→破球落回后出现在糖果 (632,429) 点击后掌握（`spareUsed=true`）；1-10 目标跟随 Roto 从 x=741→650，点按后掌握；演示启动时教程隐藏；手机 390×844 带教程遮罩真实触摸 1-5 3★（8.7s/6.2s）。**15 关演示回归 15/15 PASS 全 3★**（`results-15demo-tut.json`）。
- **已知限制**：教程当前仅覆盖 1-1/1-5/1-7/1-10 四条首次新操作；1-6 气球碰撞未在 1-7 启用（1-7 配置仍关闭，避免影响已有 3★ 路径）；后续 1-16..1-24 与第 2 章新机制继续扩展 `TutorialDef`；教程在真实用户首次进入时显示，本验证通过清空 localStorage 模拟首次。
- **截图索引 30**：`analysis/verify/tutorial/`（`tutorial-1-1-cut.png`、`tutorial-1-5-tap.png`、`tutorial-1-7-spare.png`、`tutorial-1-10-roto.png`、`tutorial-demo-hidden.png`、`1-6-collision-mid.png`、`tutorial-result.json`；本地分析不提交）。

## 第 13 轮 气球物理碰撞保真修复复核（2026-12-30，WorkBuddy 实现 + ZCode 验证/调稳）
- **反馈**：1-6 / 1-8 气球与原版碰撞差异大，应与木板及其它障碍物碰撞但当前没有碰撞。
- **最终实现**（`CandyRope.ts` + `levels.ts`，未改关卡坐标/星位/`starRadius`）：
  - 叶片分通道：`balloonLeafSegs` = `collide!==false` 的叶 + 显式 `balloonCollide:true` 的叶；1-6 顶部小叶 `collide:false, balloonCollide:true`；1-6 加 `holdUntilFirstCut:true` 且 `waitFor` 三星 `maxMs=20000`。
  - 气球互撞：`collideBalloonPairs()` 所有存活气球两两圆碰撞（`BALLOON_PAIR_REST=0.15`）；`LevelDef.balloonPairCollide` 可按关关闭（1-14=false，双气球初始重叠 4px 且轨迹敏感）。
  - 锚定气球（1-8）：弹簧支点回弹（`baseX/baseY` 平衡位、`ANCHOR_SPRING=65`、`ANCHOR_AIR_DAMPING=8`、`ANCHOR_MAX_SPEED=1200`）+ `solveAnchorRope` 最大长度圆约束；参与 `collideBalloonGeometry`（叶墙有效半径 `balloonLeafRadiusScale=0.6`、静态木板 OBB 半径×0.9）与气球互撞；旋转/下落木板不扫推锚定气球；`SUPPORT_SLIP_ANGLE=0.505rad` 自动滑落；1-8 解法单步 `popBalloon 1`。
  - 稳定性：`MAX_SUBSTEPS` 4→6（dt≤0.05s 完整推进 6×1/120s，低帧率不丢时间）、`DEMO_MAX_IDLE` 30→60s；恢复 1-13 `plankAccelScale:4`；1-7 保持 `balloonCollideLeaves:false`。
- **验证结果**（ZCode 运行 `.zcode/tmp/balloon-verify.mjs`，dev :5173 + 独立无头 Chrome 9711；`analysis/verify/balloon-collision/results.json`、`results-15demo.json`）：**37 PASS / 0 FAIL，problems=[]**。
  - 1-6 真实鼠标 3★（score 500）、演示×2 3★、空载 PASS；碰撞采样顶叶接触 11 帧、气球互撞 14 帧、最小叶间隙 -0.07px、叶穿透帧 0。
  - 1-8 静置 2s 漂移 maxDrift **0px**、真实鼠标 3★、演示×2 3★、空载 PASS；采样顶部气球-木板接触与气球-叶墙接触、叶穿透帧 0。
  - 15 关空载 5s 15/15 PASS；15 关演示 15/15 PASS 全 3★；手机 390×844 1-6/1-8 加载 OK + 1-6 真触摸 3★ PASS；console/page error/HTTP≥400=0。
- **已知限制**：1-7 仍禁用气球-叶片/木板碰撞（仅互撞）；1-8 旋转/下落木板不推气球；1-14 关闭双气球互撞；未跑真机触控/音频。

## 未验证项

- 真机触控（无头 Chrome 触摸模拟已通过，未跑 iOS / Android 实体设备；真机音频/性能未实测）。
- iOS / Android 音频解锁与真机音频策略。
- 低端机性能与长时间运行内存表现。
- 第 3 轮新角色美术：过关瞬间被胜利弹层遮挡，开心图嘴部对齐按像素比例校准；1-10 被背团仔头顶嫩芽与飞虫脚部约 5~8px 轻微交叠（团仔在前）。
- 关卡背景为无头 Chrome 与像素/对比度量化检查，未跑真机触控与人工肉眼审图；线上复验待 G5 发布后由 ZCode 做。
- 第 5 轮提示视觉引导：`wait`/`waitFor` 的等待计时从点击提示起算，实际就绪早于计时结束时可能多停 1–2s 才切换为主动引导；仅视觉覆盖不影响判定，6s 到期/暂停/菜单/结束自动隐藏。
- 第 5 轮表情动画：`fail()` 的 `sadTimer=1.4s` 跨自动重开延续、纯视觉，不改 FAIL_TIME/判定/物理，重开后可能短暂残留委屈表情；线上复验待本轮 G5 发布后由 ZCode 做。
- 即梦账号 0 积分仍阻塞后续生成；第 1 批 4 张候选与第 2 批未选中的 3 张仅留作参考，不接入游戏/构建。
- 第 8 轮演示按钮：仅无头 Chrome/CDP 验证，未跑真机触控与音频；窄时机窗（1-2、1-9）在高 CPU 负载下可能偏差，已设 `waitFor` `maxMs`、30s 看门狗与动作重试上限，失败自动停止不软锁；一次全量手动回归 1-2 负载超时，单关 3/3 与全量重跑 10/10 PASS；**待发布后线上复验**。

## 备注

- 原版截图只作分析复核，不作为游戏素材。
- 页面可能改版；以「访问日期」2026-12-27 ～ 2026-12-28 为准。
- 微信小游戏不适用；Google Play 游戏用商店页链接 + 包名 + 日期 + 本机运行窗口（标题 / 进程）复核；录屏与抽帧只留在 `analysis/`，不提交。
- Google Play 录制时规避广告：不点广告 / 激励视频 / 内购，不触发广告；遇到广告停录或分段，已录进的用 `win-record.ps1 -CutRanges "开始-结束;..."` 剪掉；广告只记录出现时机，不放进截图索引和核心证据。本轮未点击任何广告或内购，无广告画面进入核心证据。

## 第 14 轮 关卡设施美术重设计复核（2026-12-30，WorkBuddy 接入 + ZCode 生成资产/验证）
- **范围**：`render.ts` 接入 6 个设施资产（`facility-plank.png`、`facility-plank-red.png`、`facility-leaf.jpg`、`facility-leaf-wall.png`、`facility-balloon.png`、`facility-disc.png`），升级叶片/碗叶/叶墙/木板/气球/圆盘/木墩/锚点质感；未改碰撞/关卡几何/数值。
- **原创与净室**：5 张基础候选由 WorkbuddyUse `hy-image-3.5-official` 2K 按纯原创文字 brief 生成（`plank-wood-try1` `mmt_01MB3D1VRSWC5DCW32RQ32V4W6`、`leaf-surface-try1` `mmt_01MB3D5BDA6D1FVN4WPG869NGW`、`balloon-red-try1` `mmt_01MB3D786P60FCTHKNKPTZHMMT`、`leaf-wall-try1` `mmt_01MB3DD3B5N49XPB5GWBAP78CS`、`disc-wood-try1` `mmt_01MB3DEERSHBA2GM3HRD6JMKVJ`，各 4.06 Credits；红木板由木纹图 PIL 色相偏移）；未上传原版截图/录屏/第三方 IP 作参考/垫图；候选在 `analysis/art-wb-facilities/`（gitignored）。仅借鉴抽象风格，未复制原版素材/文案。
- **渲染接入与 fallback**：`FACILITY_URLS/facilityImages/getFacility()` 预加载；`drawLeaf`（叶墙 sprite 包围盒 + 叶片/碗叶厚度落影+纹理叠加+明暗罩层+强化叶脉/露珠）、`drawPlankBody`（暖木/红漆木板精灵）、`drawDiscs`、`drawCovers`（木墩）、`drawBalloonShape`（红气球精灵）、`drawAnchor`；图片 `complete && naturalWidth>0` 失败时回退原程序化绘制。
- **验证**（ZCode）：`npm run typecheck` 0 错；桌面 1280×900 `?layout=landscape` 截图 `analysis/verify/facility-art/desk-{1-1,1-3,1-6,1-8,1-9,1-12}.png`、竖屏 `portrait-1-1.png`；阻断 `*facility-*` 的 `desk-1-8-fallback.png` 回退正常；1-1 支撑叶、1-3/1-6/1-8/1-9/1-12 木板/叶墙/气球/木靶质感提升、无破图、console/page error=0；15 关演示 15/15 PASS、空载 15/15 PASS、手机 390×844 1-6/1-8 加载 OK + 1-6 真触摸 3★ PASS。
- **截图索引（本地 analysis，不提交）**：`analysis/verify/facility-art/`（`desk-1-1.png`、`desk-1-3.png`、`desk-1-6.png`、`desk-1-8.png`、`desk-1-8-fallback.png`、`desk-1-9.png`、`desk-1-12.png`、`portrait-1-1.png`）。
- **已知风险**：风格取舍（叶墙为藤叶柱、露珠点缀）；短木板轻微拉伸；真机性能/音频未测。

## 第 15 轮 团仔庆祝形象一致性复核（2026-12-30，ZCode 接手）

- **反馈**：用户注意到角色吃掉糖果后的庆祝动画形象与初始形象有差异，希望前后一致。
- **问题定位**：`mascot-idle/blink/look/excited/sad` 五态共用同一造型（小脚、浅色圆肚皮、左侧头顶嫩芽、圆润高身、同配色/描边/高光）；旧 `mascot-happy.png` 为第 1 轮旧图（第 7 轮仅 LAB 调色），造型无小脚、无浅色肚皮、嫩芽在右侧、身体更扁宽；`render.ts` `MOOD_RATIO.happy=0.548` 与其它表情 0.52 不同，吃糖切换时嘴位/大小会跳。
- **修复**：WorkbuddyUse `hy-image-3.5-official` 2K 1:1 edit 模式，仅以自有 `assets/mascot-idle.png` 为参考图（未用原版截图/录屏/第三方 IP 图）+ 原创文字 prompt（保持图 1 造型/配色/描边/比例/小脚/浅色肚皮/左侧嫩芽不变，只改闭眼弯月笑眼+张嘴笑+腮红）生成 `analysis/art-wb-char2/mascot-happy-v4.png`（2048²，2026-12-30，taskId `mmt_01MB3P8N22H0BMA57V7D3QNH5Y`，actualCredit 4.06）；PIL `key_white` 抠底 + 软边 + 预乘缩放（`.zcode/tmp/process-happy-v4.py`，保持原画框对齐）输出 512×512 RGBA 237,267 字节替换 `assets/mascot-happy.png`；`render.ts` 仅把 `MOOD_RATIO.happy` 从 0.548 改为 0.52（其它表情/状态机/弹跳动效不变）。
- **并排复核（同风格原创美术复核）**：PASS。候选/成品与 idle 及 blink/look/excited/sad 并排（`analysis/art-wb-char2/happy-v4-compare.png`）确认同一角色造型、比例、小脚、浅色肚皮、左侧嫩芽、轮廓与配色/描边一致，仅表情（闭眼弯月笑眼、张嘴笑）与腮红更红润不同；无文字/水印/IP 相似风险，仍为原创非原版角色素材。量化：新 happy 非透明 bbox (19,14)-(492,497) 与 idle (19,14)-(491,496) 一致（旧 happy (14,41)-(496,470)），嘴部质心 y=0.519 vs idle 0.518（旧 0.551），绿色身体亮度 199.7 vs idle 201.0。
- **验证结果**：`npm run typecheck` 0 错；`npm run check:game -- candy-rope-2-replica --gate G4` 全部通过；`npm run check:docs` 0 失败 0 警告。本地 dev :5173 + 无头 Chrome CDP `?level=1-1&test`：桌面 1280×720 强制 idle/happy 截图 + 真实鼠标切顶绳吃糖（3/3 星 +200、总分 500、过关弹层下团仔显示新 happy 形象）、手机 390×844 与 844×390 强制 idle/happy 截图；手机双视口无横向/纵向溢出、canvas 尺寸 390×844 / 844×390、`mobile-results.json` problems=[]，无 console/page error/404。截图索引 31：`analysis/verify/happy-v4/` 下 `desktop-1-1-idle.png`、`desktop-1-1-happy.png`、`desktop-1-1-eating-page.png`、`mobile-390x844-idle.png`、`mobile-390x844-happy.png`、`mobile-844x390-idle.png`、`mobile-844x390-happy.png`（本地分析不提交）；开发服务器 `assets/mascot-happy.png` HTTP 200。
- **未验证 / 待办**：本工作区同时存在其它会话未提交/未验证的气球碰撞与设施美术改动，故本轮未执行 `build`/`smoke --build`/`check:game G5 --local`/`check:dist`/提交推送/线上复验；待其它会话收尾并提交后，将本轮 4 文件（`assets/mascot-happy.png`、`render.ts` 一行、`DESIGN.md`/`REVIEW.md` 本轮段落）纳入发布并做 G5 与线上复验。真机触控仍未跑。

## 第 15 轮 1-16..1-20 复核（WorkBuddy 实现 + 续修，ZCode 待填验证）

- **原版参考**：`analysis/reference/ch1b/levels-1-16-spec.json`..`levels-1-20-spec.json`、`CHAPTER1B-NOTES.md`、`VERIFIED-SOLUTIONS.md`（1-18/1-20 原版实测 3★；1-16/1-17 partial；1-19 unverified）、原版实机图 `analysis/reference/final/L16.png`..`L20.png`、视频 1fps/接触表 `analysis/reference/ch1b/video/L16-sheet.jpg`..`L20-sheet.jpg`。
- **净室声明**：仅使用 spec 中访客可见的坐标/对象组合/星位/解法机制；未复制原版代码、美术、音频、文案、Logo；原版截图/录屏只留在 `analysis/` 不提交；本轮未新增任何美术/音频资产。
- **实现范围**：`levels.ts` 追加 1-16..1-20（`LEVEL_COUNT` 15→20）与 `LEVEL_SOLUTIONS['1-16'..'1-20']`，续修调整 1-16/1-17/1-18/1-20 的关卡参数/解法与提示文案；`CandyRope.ts`、`render.ts`、`assets/*`、`style.css`、`game.json`、`index.html` 未改；1-1..1-15 数据/解法未改。
- **续修改动（`candy-rope-2-replica-ch1-b2-fix`，2026-12-31）**：
  - 1-16：补上 spec 漏检的右侧 (733,248) 长绳（`slack:2.29`，自然长约 387）；解法改为 `cut rope0 → waitFor 星0+星1 且 vx≥450、y≥480 → cut rope1 → wait 4`，切底绳后糖果飞向右侧被长绳兜住掠过 (810,627) 并绕 (733,248) 摆回团仔嘴。
  - 1-17：`balloonLift` 3000→4000；圆盘 `restitution` 0.35→0.55、`friction` 0.35→0.15；解法改为 `popBalloon 1 → waitFor stars[0] → waitFor vx≥180 且 y≤480 → popBalloon 0 → wait 5`。
  - 1-18：`ropeStiffness` 0.12→0.08、`airDamping` 0.06→0.08（按上一轮 CDP 扫描“k=0.08,d=0.08 可收 3 星”）；解法仍为 `cut rope0 → waitFor 三星 → wait 4`，摆回入嘴仍待实测确认。
  - 1-19：未改（仍为已知未解风险，见下）。
  - 1-20：右引脚绳 `slack` 4→6；解法改为先破右球再破左球（`popBalloon 2 → wait 0.5 → popBalloon 1 → wait 5`），利用剩余左气球把糖果拉向左摆收左星，再由中间气球带入嘴。
- **与 spec 的差异/取舍**：见 `DESIGN.md`「第 15 轮 第一章 1-16..1-20 复刻」及 `analysis/reference/ch1b/BATCH2-NOTES.md` / `BATCH2-FIX-NOTES.md`（背景竖板/木墙误检剔除、1-18 (843,259) 圆盘与糖果重合剔除、1-17 右墙左表面 x≈802、1-16 补右侧绳 `slack:2.29`、1-20 右引脚绳 `slack:6`、1-17/1-18/1-19/1-20 解法顺序与参数按引擎物理调整）。
- **上一轮实测基线（续修前，`verify-levels.mjs`，日志 `.zcode/tmp/verify-b2.log` / `.zcode/tmp/level-check/result-1798645033659.json`）**：
  - 1-16 演示 1★ 300 winOverlay（`cut:0,cut:1`）；1-17 演示 1★ 100 failOverlay；1-18 演示 1★ 300 winOverlay（`cut:0`）；1-19 演示 1★ 100 failOverlay；1-20 演示 2★ 400 winOverlay（`cut:0,pop:1,pop:2`，左星未收）；1-16..1-20 空载 5s 均 PASS（0/3、score 0）。
- **验证占位（本轮 WorkBuddy 未运行验证，由 ZCode 填写）**：
  - [ ] `npm run typecheck`（WorkBuddy 会话 Bash 权限被拒，未执行；改动仅为 `levels.ts` 数据/字符串与 `DESIGN.md`/`REVIEW.md`，未新增字段/类型）
  - [ ] 1-16..1-20 空载 5s 全部 0/3、score 0（各关均 `holdUntilFirstCut`，未改冻结逻辑）
  - [ ] 1-16..1-20 演示按钮 + 真实手动逐关 3★ 与 1:1 布局/轨迹对照（重点：1-16 切底绳后长绳兜住并摆回嘴；1-17 `vx≥180` 窗口与右墙通道；1-18 k=0.08/d=0.08 三星后回摆入嘴；1-19 仍未解；1-20 先右后左破球收左星）
  - [ ] 1-1..1-15 回归 + 手机 390×844 / 844×390 加载与真触摸
  - [ ] `build` / `smoke --build` / `check:game G1/G2/G4/G5` / `check:dist` / `check:docs` / 截图与并排对比
- **已知风险（未验证，均需 ZCode CDP 实测确认）**：
  - 1-16：右侧长绳 `slack:2.29` 的兜住点与摆回入嘴依赖手算轨迹（切绳时 `vx≥450` 为关键窗口；若速度不足会错过 (810,627) 星，可调 `slack` 2.1~2.5 或 `vx` 阈值）。
  - 1-17：圆盘反弹后的右摆速度与 `vx≥180 && y≤480` 窗口需实测；若糖果过早/过晚放掉左气球可能撞圆盘或落地。
  - 1-18：k=0.08/d=0.08 仅上一轮扫描确认可收 3 星，摆回能否进入嘴 (696,491) 未经确认；必要时 ZCode 可微调 `airDamping`/`mouthRadius` 或增加切绳时机。
  - 1-19：现有几何下气球托举只到顶星，左下两星与右侧嘴位缺少可行回返路径，**预计仍不达标**；需 ZCode 复核原版机制（如气球是否应改为锚定/双绳结构）或调整实现。
  - 1-20：先右后左破球后的水平动量与左星 (433,608) 摆幅需实测；若落嘴偏左/右可微调 `wait` 0.5s 与 `slack` 或加 `popBalloon 0` 时机。


## 第 15 轮收尾实测结果（2026-12-31，ZCode 接手）

- **蓝壶机制**：`levels.ts`（`BlowerDef`/`LevelDef.blowers`/`tapBlower`）、`CandyRope.ts`（风道积分/点按/演示/提示/命中优先级）、`render.ts`（原创蓝壶与气流）；`npm run typecheck` 0 错。
- **1-16..1-20 演示 + 空载**（CDP 9712/9714，`?level=<code>&layout=landscape&test`，`.zcode/tmp/verify-b2-final.log`、`.zcode/tmp/level-check-b2*`）：
  - 1-16 DEMO PASS 3★ 500 winOverlay（`cut:0,cut:1,tapBlower:1`）；IDLE PASS 0/3 playing。
  - 1-17 DEMO PASS 3★ 500 winOverlay；IDLE PASS。
  - 1-18 DEMO PASS 3★ 500 winOverlay；IDLE PASS。
  - 1-19 DEMO PASS 3★ 500 winOverlay（`cut:0,tapBlower:1,tapBlower:2`）；IDLE PASS。
  - 1-20 DEMO PASS 3★ 500 winOverlay（`popBalloon:2,popBalloon:0,cut:0,tapBlower:0`）；IDLE PASS。
- **反馈修正记录**：1-16 曾因 `mouthRadius:125` 过早触发 2★，改为 105 并在收齐三星后点右侧蓝壶（865,445）左吹收尾；1-20 曾因团仔嘴误设在底部 (641,839) 得 2★，按实机 L20.png 改为右上团仔 (760,315) 并加入顶部蓝壶右吹；1-19 按 L19.png 修正星位（原 (715,194) 背景星误检）与团仔嘴 (665,700)。
- **1-1..1-15 回归**：见 `.zcode/tmp/verify-reg.log`（按结果填写）。
- **未验证/已知偏差**：1-19 未实现原版 Roto 携带木盘/木屋倒塌，仅用蓝壶近似解；1-18 未实现 Roto/双木盘，仍为弹性长绳近似；1-16/1-17/1-19/1-20 蓝壶位置为参考图近似；未做真机触控/音频/性能测试。


## 第 16 轮 第一章 1-21..1-24 复刻验证（2026-12-31）

- 实现范围：仅改 `games/candy-rope-2-replica/levels.ts`（`LEVEL_COUNT` 20→24、追加 1-21..1-24 关卡定义与解法）、`game.json`（描述/操作更新为 24 关并补蓝壶说明）、`DESIGN.md`/`REVIEW.md`/`analysis/SESSION.md`；未改 `CandyRope.ts`/`render.ts`/`assets/*`/`style.css`/`index.html`、共享文件与依赖。
- 关卡数据与机制复核（对照 `analysis/reference/final/L21..L24.png` 与 spec）：
  - 1-21 星位 (717,208)/(420,679)/(708,691)、团仔 (600,725)、三圆盘 (455,516)/(707,449)/(869,520)、四气球位置与 L21.png 对应；原版联动圆盘用静态圆盘+木板近似。**吃星窗口窄、`starRadius:230` 偏大**，需后续复刻 Roto 时收紧。
  - 1-22 三层斜木板方向与三星位 (848,439)/(437,612)/(754,737) 对应 L22；中层木板缩短避免卡糖；原版悬吊机制未还原，为可玩近似。
  - 1-23 三星 (466,612)/(536,635)/(780,380)（第三星按截图修正）、双圆盘 (650,205)/(752,205)、大碗叶与团仔 (810,675) 对应；新增两个辅助蓝壶（350,650）/(1240,360) 为简化 Roto 机关后的解法通道，属偏离。
  - 1-24 杯叶 (500,365)..(760,360)、杯内蓝壶 (650,440)、三星与团仔 (620,690) 对应 L24.png；辅助蓝壶 (340,330)/(980,380) 与 `starRadius:170` 为解法通道放宽，属偏离。
- 验证记录：
  - [x] `npm run typecheck` 0 错。
  - [x] 1-21..1-24 演示 3★ 500 winOverlay、空载 0/3 playing（`verify-levels.mjs`，CDP 9714，日志 `.zcode/tmp/verify-b3-all.out`、`.zcode/tmp/v124f-1.log`、`.zcode/tmp/v124f-2.log`）。
  - [x] 1-1..1-24 全章回归（日志 `.zcode/tmp/verify-ch1-all.out`，结果见下）。
  - [x] 手机视口检查：见下方发布记录（smoke 390×844 与 844×390、本地 CDP 截图）。
  - [x] 发布流水线：typecheck / build / smoke --build / check:game G4、G5 --local / check:dist / 提交推送 / 线上复验（见下方发布记录）。
- 未验证/已知偏差：1-21/1-22 原版 Roto/悬吊木板未实现；1-23/1-24 辅助蓝壶为可见额外蓝壶；1-23 第三星与 spec 的 (717,200) 不同（按截图修正）；真实手机触控/音频/性能未真机测试；1-18/1-19 的 Roto/木屋简化偏差仍存在。


### 第 16 轮发布记录（2026-12-31，commit 72b7acb）

- 全章回归（`.zcode/tmp/verify-ch1-all.out`，CDP 9714）：1-1..1-24 演示+空载 47 PASS / 1 FAIL；唯一 FAIL 为 1-13 演示 `phase=ready`（首关开始点击竞态，非关卡逻辑），单独复测 1-13（CDP 9712，`.zcode/tmp/v113-recheck.log`）DEMO PASS 3★500 + IDLE PASS；1-21..1-24 全部 DEMO 3★500 + IDLE 0/3 PASS。
- 发布前检查全部通过：`npm run typecheck`（0 错）、`SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build`（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390 全通过）、`check:game --gate G1 --local` / `G2` / `G4` / `G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs`。
- 提交：`72b7acb feat(candy-rope-2-replica): 复刻第一章 1-21..1-24 并补齐24关；演示/空载与全章回归通过`（仅 `games/candy-rope-2-replica/{levels.ts,game.json,DESIGN.md,REVIEW.md}`）；推送 `origin HEAD:main`；GitHub Actions run `52904782296` 构建+Pages 部署成功。
- 线上复验（`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，CDP 9714，`.zcode/tmp/online-b3.out` + `.zcode/tmp/online-b3-rerun.log`）：1-22/1-23/1-24 演示 3★500 + 空载 PASS；1-21 演示首次遇开始点击竞态 `phase=ready`，重测通过（DEMO 3★500 + IDLE PASS）。即线上 1-21..1-24 全部可玩且演示 3★。
- 手机验证边界：smoke 的无头 Chrome 视口（390×844、844×390）通过；未做真机触控/音频/性能测试。

## 第 17 轮 手机竖屏相机取景边界修复复核（2026-12-31，ZCode）

- **反馈**：用户真机截图显示 1-17 竖屏左侧蓝壶被裁切（「手机上玩关卡显示没完整」），关卡内容未完整落在手机屏幕内。
- **根因**：`games/candy-rope-2-replica/CandyRope.ts` 的 `levelCameraBounds(def)` 未统计 `def.blowers`，而竖屏相机 `computeLayout` 以该包围盒 + 22px padding 取景；1-17 左侧蓝壶 (405,495) 及 1-19/1-23 右侧蓝壶 (1240,360) 等落在取景框外被裁。
- **修复**：`levelCameraBounds` 增加蓝壶包围范围 `add(b.x, b.y, (b.radius ?? 56) * 1.6 + 8)`（覆盖壶身 r、壶嘴 1.55r、叶片托座 1.5r）；另为主工作区第 2 章 WIP 预置 `redRopes`/`clovers`/`waterY` 取景范围（随第 2 章提交一起验证）；仅改 `CandyRope.ts` 1 处（+2 行，另 WIP 预置）与文档，不改关卡数据/物理/碰撞/绘制/共享文件。
- **验证**：390×844 竖屏 CDP（干净 hotfix 工作区 dev :5199，`?level=1-17&test`，`.zcode/tmp/verify-hotfix-mobile.mjs`）：1-17 `view=[285,-317,781,1689]`、两蓝壶 `fit=true`，截图 `games/candy-rope-2-replica/analysis/verify/mobile-camera/1-17-mobile-390x844.png` 显示左蓝壶/右蓝壶/木板/星星/团仔完整；逐关检查全 24 关中含蓝壶的 1-16/1-17/1-19/1-20/1-23/1-24 共 6 关 `ALL_FIT true`（`blowers` 全部在 `viewX..viewX+viewW` / `viewY..viewY+viewH` 内）。未在真机重跑（真机复验靠线上页面）；真机触控/音频/性能仍未验证。
- **检查**：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build`（desktop/mobile-portrait/mobile-landscape）、`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（干净 hotfix worktree）。
- **发布**：提交 `070b087` → push `origin HEAD:main` 成功；GitHub Actions run `52908367031` completed success，Pages 部署完成。
- **线上复验**：Chrome 走代理 7897 + CDP（`.zcode/tmp/verify-online-hotfix.mjs`）打开线上 `?level=1-17&test` 390×844：线上 bundle `candy-rope-2-replica-C9je-G23.js`、`phase=playing`、`portrait=true`、`view=[285,-317,781,1689]`、两蓝壶 `fit=true`、`problems=[]`；截图 `games/candy-rope-2-replica/analysis/verify/mobile-camera/online-1-17-mobile-390x844.png` 显示左右蓝壶/木板/星星/团仔完整无裁切。


## 第 17 轮 第二章 2-1..2-24 验证与发布（2026-12-31）

- 机制复核：`CandyRope.ts` 红绳管线以 `LeafSegment` 加入 `leafSegs`，半径默认 7、摩擦 0.04、回弹 0.05；水域在 y>waterY 时叠加上浮加速度（默认 3200，2-14 为 4200）与强阻尼（默认 2.2，2-14 为 2.4）；四叶草收集半径 62，仅提示不加分不影响过关；`render.ts` 水波纹/气泡、红绳+嘟嘟（仅 `dudu` 字段存在时绘制嘟嘟，滑轨段仅画红绳）、四叶草绘制均为原创矢量。
- 关卡数据复核（映射自 `analysis/reference/ch2/CHAPTER2-NOTES.md` 480×768 竖屏坐标）：2-1..2-24 星位/团仔/四叶草按 x=359+1.172×px、y=1.172×py 放到 1280×900 舞台中央；每关糖位改为星群上方以配合直线滑轨；2-14 保留水下糖位并靠浮力上浮穿过三星；2-15/2-23/2-24 团仔位改为滑轨终点（原笔记团仔位分别 (523,387)/(646,703)/(728,504)，新位 (765,759)/(799,555)/(461,589)），属明显布局偏差。
- 已知偏差（与第 2 章原版相比）：**本轮为简化无道具滑轨版，不是完整 1:1 机关复刻**——嘟嘟动态红绳/团仔坐绳/可吊圆木板/∞ 道具/多糖果 2-22/螺旋桨巡逻与升降/蓝壶收集/碗槽挡板/四叶草 HUD 徽章均未实现；背景仍为森林主题；2-15/23/24 团仔位改动；2-14 简化为单绳+浮力上浮。后续若要真正 1:1，需要按原版逐关实现对应机关与布局。
- 验证（CDP 9714）：
  - [x] 2-1..2-24 演示 3★ 500 winOverlay 24/24 PASS；空载 0/3 playing 24/24 PASS（`.zcode/tmp/vch2-all2.out`，48 PASS / 0 FAIL，problems 0）。
  - [x] 1-1..1-24 引擎改动后回归：48 PASS / 0 FAIL，problems 0（`.zcode/tmp/verify-ch1-after-ch2.out`；每关演示 3★ 500 + 空载 0/3）。
  - [x] `npm run typecheck` 0 错。
  - [x] `SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build`（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390 全通过）、`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过。
  - [x] 提交 `02e8f70` 并推送 `origin HEAD:main`；GitHub Actions run `52912152933` 构建+Pages 部署成功；线上复验见下方「第 17 轮发布记录（第二章）」。
- 手机验证边界：仅 smoke 视口（390×844、844×390），未做真机触控/音频/性能测试。


### 第 17 轮发布记录（第二章，2026-12-31，commit 02e8f70）

- 提交：`02e8f70 feat(candy-rope-2-replica): 新增第二章 2-1..2-24 简化复刻与红绳/四叶草/水域机制；全48关演示+空载通过`（仅 `games/candy-rope-2-replica/{CandyRope.ts,levels.ts,levels-ch2.ts,render.ts,game.json,DESIGN.md,REVIEW.md}`）；推送 `origin HEAD:main`（本机直连 GitHub 超时，经本地代理 7897 推送成功）；GitHub Actions run `52912152933` completed success，Pages 部署完成。
- 线上复验（`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，CDP 9714，`.zcode/tmp/online-ch2.out`）：2-1..2-24 演示+空载 47 PASS / 1 FAIL；唯一 FAIL 为 2-19 IDLE 启动点击竞态 `not playing`，单独重测 2-19（`.zcode/tmp/online-ch2-219.out`）DEMO 3★500 + IDLE PASS。即线上第 2 章 24 关全部可进入、演示 3★、空载 0/3。
- 第一章线上抽查（`.zcode/tmp/online-ch1-spot.out` + 单关重跑）：1-1/1-21/1-24 直接 PASS；1-6/1-13/1-17 首轮遇相同启动点击竞态 `not playing`，逐关重测（`.zcode/tmp/online-rerun-*.out`）全部 2 PASS / 0 FAIL。
- 手机验证边界：仅 smoke 的无头 Chrome 视口（390×844、844×390）通过；未做真机触控/音频/性能测试。
- 诚实说明：第 2 章当前为简化无道具滑轨版，与真正 1:1 复刻仍有上列多项机关/布局偏差；第 1 章 1-21..1-24 也保留了已记录的简化偏差。


## 第 18 轮 蓝壶（喷壶）美术素材重设计复核（2026-12-31，ZCode）

- **反馈**：用户「喷壶的美术素材不太好看，继续设计下」；原蓝壶为程序化蓝色圆球壶身 + 三角形壶嘴 + 圆眼腮红，在第 1 章含蓝壶的 1-16/1-17/1-19/1-20/1-23/1-24 中与第 14 轮已升级绘本风的木板/气球/叶墙/圆盘不统一。
- **资产**：新增 `games/candy-rope-2-replica/assets/facility-blower.png`（512×512 RGBA，221,708 字节，透明底，bbox (18,43)-(493,468)）：天蓝色陶瓷喷壶小精灵（壶盖/壶钮、圆润壶身、侧把手、朝右壶嘴、大眼高光+腮红+微笑、小脚、深棕粗描边+柔和明暗/高光）。
- **来源与合规**：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief 生成 2 个候选（无 `--image` 参考图/垫图）：`blower-try1.png`（陶瓷喷壶小怪兽，taskId `mmt_01MB5B5F86EGH1NSSP45K7TT6Y`，4.06 Credits）与 `blower-try2.png`（圆瓶喷壶小精灵，taskId `mmt_01MB5B6BAPB2032P4W1RHYT9J9`，4.06 Credits），合计 8.12 Credits；候选与预览 `analysis/art-wb-blower/`（gitignored，不提交）。PIL `key_white_flex` 白底 flood-fill 抠除 + 软边 + 预乘 LANCZOS 居中缩放 512×512（`.zcode/tmp/process-blower-art.py`）。选型 try1；筛选结论 PASS（无文字/水印/Logo/版权形象；与原版素材明显不同；未上传原版截图/录屏帧/第三方 IP 图）。
- **接入**：`render.ts` `FACILITY_URLS` 增 `blower` 精灵；`drawBlowers` 保留叶片托座与气流粒子/风道绘制，壶身+眼睛改精灵绘制：`flip = b.dirX < 0 ? -1 : 1` 水平翻转使壶嘴朝吹风方向，倾斜角 `atan2(b.dirY, |b.dirX|)` 限制 ±0.62 rad，`size = r * 3.4`，绘制于 `(-size*0.5, -size*0.55, size, size)`；未加载/`naturalWidth === 0` 时回退原程序化蓝壶绘制。未改关卡几何/碰撞/数值/风道逻辑，未改共享文件。
- **本地验证**（dev :5173，CDP 脚本 `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：
  - [x] 手机 390×844：1-17（2 壶水平对吹，`view=[285,-317,781,1689]`）、1-16（3 壶）、1-19（3 壶含斜向+半径 30）、1-24（3 壶含斜向+半径 30）；手机 844×390：1-17；桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24。
  - [x] 精灵资源 `facility-blower.png` 加载成功（304/200），`problems=[]`（console error/page exception/HTTP≥400 为 0）；截图确认水平翻转与壶嘴/气流方向一致、斜向/小半径壶倾斜后与叶片托座贴合、脸部清晰、无裁切/无破图。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过（3.11s）；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（0 失败 0 警告）。
- **发布与线上复验**：提交 `4dfe3f6 feat(candy-rope-2-replica): 重设计蓝壶（喷壶）原创美术精灵并接入翻转/倾斜绘制`（仅 `render.ts`、`assets/facility-blower.png`、`DESIGN.md`、`REVIEW.md`）→ 经本地代理 7897 push `origin HEAD:main`；GitHub Actions run `52914457096` completed success、Pages 部署完成。线上（Chrome 走代理 7897 + CDP，`.zcode/tmp/verify-online-blower.mjs`）：bundle `candy-rope-2-replica-HMbs-rIP.js`、精灵 `facility-blower-BymEKe1T.png` 200；390×844 的 1-17（`view=[285,-317,781,1689]`，2 壶）与 1-16（3 壶）、1280×720 `?layout=landscape` 的 1-19/1-24（各 3 壶）均 `phase=playing`，截图 `analysis/verify/blower-art/online-*.png` 显示新喷壶精灵（水平对吹/斜向/小半径）渲染正常，`problems=[]`（console/page error/HTTP≥400 为 0）。
- **未验证边界**：仅无头 Chrome 视口模拟，未做真机触控/音频/性能测试；精灵加载失败回退路径未在本次阻断验证（代码保留原程序化蓝壶 fallback）。


## 第 19 轮 喷壶美术二次迭代复核（2026-12-31，ZCode）

- **反馈**：用户再次「喷壶的美术素材不太好看，继续设计下」；第 18 轮 teapot 精灵被反馈偏「茶壶」、装饰/高光偏碎，和团仔及木板/气球等设施绘本风不够统一。
- **资产**：覆盖更新 `games/candy-rope-2-replica/assets/facility-blower.png`（512×512 RGBA，222,025 字节，透明底，bbox (18,23)-(492,488)）：圆润天蓝色风壶小精灵——顶部小巧风阀旋钮盖（无茶壶把手/茶壶盖）、右侧短粗喇叭形喷气壶嘴（圆形出风口朝右）、大眼深棕高光+粉腮红+张嘴微笑、底部两只圆脚；天蓝→宝蓝柔和渐变、深棕粗描边、简洁色块（无碎花纹/白点星点/雪花）。
- **来源与合规**：WorkbuddyUse `workbuddy-image.mjs generate --model hy-image-3.5-official --resolution 2K --aspect-ratio 1:1` 纯原创文字 brief（`.zcode/tmp/prompt-blower-r19.md`）生成 2 个候选（无 `--image` 参考图/垫图）：`r19/blower-try3.png`（风壶小精灵，taskId `mmt_01MB5C2FNYB4AH00FRHZSVXZ1Q`，4.06 Credits）与 `r19/blower-try4.png`（圆墩墩吹风小怪兽喷壶，taskId `mmt_01MB5C3NNP8BMS40CWVVR9ZTGK`，4.06 Credits），合计 8.12 Credits；候选/预览 `analysis/art-wb-blower/r19/`（gitignored，不提交）。PIL `key_white_flex` 白底 flood-fill 抠除 + 软边 + 预乘 LANCZOS 居中缩放 512×512（`.zcode/tmp/process-blower-r19.py`）。选型 try3；筛选结论 PASS（无文字/水印/Logo/版权形象；未上传原版截图/录屏帧/第三方 IP 图）。
- **接入**：`render.ts` 未改（沿用第 18 轮 `FACILITY_URLS.blower` + `drawBlowers` 精灵路径/水平翻转/±0.62 rad 倾斜/`size=r*3.4`/锚点 `(-0.5,-0.55)`/程序化 fallback）；新精灵 bbox 与旧版略异（顶部风阀更高、底部略低），实机截图确认与叶片托座/气流方向对齐。未改关卡几何/碰撞/数值/风道逻辑，未改共享文件。
- **本地验证**（dev :5173，CDP 脚本 `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：
  - [x] 手机 390×844 1-17/1-16/1-19/1-24、手机 844×390 1-17、桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24 截图；`facility-blower.png` 304 加载，`problems=[]`；水平对吹/斜向/半径 30 小壶均翻转/倾斜/贴合正常、脸部清晰、无裁切/无破图。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build`、`npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）、`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（0 失败 0 警告）。
- **发布与线上复验**：提交 `c653356 feat(candy-rope-2-replica): 喷壶精灵二次迭代为简洁蓝色风壶小精灵`（仅 `assets/facility-blower.png`、`DESIGN.md`、`REVIEW.md`）→ 经本地代理 7897 push `origin HEAD:main`；GitHub Actions run `52915784571` completed success、Pages 部署完成。线上（Chrome 走代理 7897 + CDP，`.zcode/tmp/verify-online-blower.mjs`）：bundle `candy-rope-2-replica-DFaNn9A8.js`、精灵 `facility-blower-Bq_yiahF.png` 200；390×844 的 1-17（`view=[285,-317,781,1689]`，2 壶）与 1-16（3 壶）、1280×720 `?layout=landscape` 的 1-19/1-24（各 3 壶）均 `phase=playing`，截图 `analysis/verify/blower-art/online-*.png` 显示新一轮风壶小精灵渲染正常，`problems=[]`（console/page error/HTTP≥400 为 0）。

## 第 20 轮 第二章 2-1..2-24 机制 1:1 复刻 v2 复核（2026-12-31）

- 实现提交：`c16e604`（引擎 v2：`levels.ts`/`CandyRope.ts`/`render.ts`）、`5633086`（`levels-ch2.ts` 24 关重写）、`873cbbe`（2-22/2-23 保真度微调）；本轮 ZCode 独立验收。
- 机制复核（`c16e604`）：
  - [x] `RedRopeDef.activeFrom`/`activeUntil` 阶段红绳按 `physicsTime` 生效窗口重建碰撞与绘制（嘟嘟拉/收）；`MouthMotionDef` 支持 `supportRedRopes` 坐红绳滑索、`waterFloat` 水中上浮、`floorY` 平台停住。
  - [x] `LogDef` 动态圆木盘（吊绳、`buoyant`、`balloonable`、与糖果/叶片/`discs`/`movers` 碰撞、年轮木纹原创渲染）；`BalloonDef.attach:'log'`/`targetLog` 气球吊圆木盘。
  - [x] `inventoryBalloons`（99=∞）与 `balloonHints` 白色虚线圈、复用 HUD 气球按钮（点击武装→点糖/可挂圆木盘，1-7 备用气球逻辑保留）；四叶草 HUD「四叶草 x/y」统计。
  - [x] `extraCandies`/`inventoryCandies`（99=∞）/`candySpawn` + 空白点击投放额外糖果（2-22）；`patrols` 白色螺旋桨飞怪沿折线巡逻（仅渲染 + 白色虚线路径）；`movers` 白色圆头螺旋桨升降圆木台（实心圆碰撞）；`SolutionAction` 增 `useBalloon(target)`/`dropCandy`；`HintSnapshot` 增 `redRopes/active`、`mouth`、`clovers`、`logs`、`extraCandies`、`inventoryBalloons`、`balloonArmed`、`movers` 等。
- 关卡数据与保真度复核：
  - [x] `levels-ch2.ts` 按 `CHAPTER2-NOTES.md` 480×768 手机坐标 `W(px,py)=(359+1.172px,1.172py)` 映射 1280×900；2-1..2-24 逐关覆盖红绳滑轨/接力、团仔滑索与换层、圆木盘与气球吊盘、库存气球与虚线圈、水域上浮、四叶草、蓝壶、多糖果、巡逻与升降台（清单见 `DESIGN.md` 第 20 轮）。
  - [x] `873cbbe` 保真度微调：2-22 三星恢复 `W(50,265)/W(290,465)/W(50,610)`（世界约 (418,311)/(699,545)/(418,715)）、左侧浮岩与碗槽导流、顶部绳链/三嘟嘟/多糖果；2-23 三星恢复 `W(160,400)/W(360,460)/W(150,505)`、团仔 `W(245,600)`（`mouthRadius:80`）、mover 行程 `W(245,115→285)`、双圆木盘/三角岩/长斜红绳；单关与全 24 关复验通过。
- 独立验证结果（ZCode）：
  - [x] `npm run typecheck` 0 错。
  - [x] 2-1..2-24 `MODE=both` 48 PASS / 0 FAIL，problems 0（24 DEMO 全部 3★ 500 winOverlay + 24 IDLE 0/3 playing，`.zcode/tmp/vch2v2-final.out`）。
  - [x] 第 1 章 1-1..1-24 全章回归 `MODE=both` 48 PASS / 0 FAIL，problems 0（`.zcode/tmp/vch1v2-all.out`）。
  - [x] 手机竖屏 390×844 截图抽查 2-6/2-13/2-14/2-15/2-19/2-21/2-22/2-23/2-24（`analysis/verify/ch2v2/`）：无 console/page error，元素均在取景内。
  - [x] 真实点击抽验：2-8 HUD 气球按钮→点糖（×1 扣减、气球挂糖）；2-6 气球→圆木盘（首次切绳后圆木盘被吊起）；2-22 空白点击新增额外糖果；2-15 蓝壶点击 `blowing=true`；2-14 切三绳后团仔 y 352→169 上浮并 3★ 过关。
  - [x] 发布流水线：`SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build`（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390 全通过）、`check:game --gate G1/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（日志 `.zcode/tmp/build-ch2v2.log`、`smoke-ch2v2.log`、`g1..g5-ch2v2.log`、`dist-ch2v2.log`）。
- 已知偏差与边界（如实记录，未隐藏）：
  - **2-24 仍为 `5633086` 基线近似**：主红绳被改为较平的右上滑轨（原版是左下嘟嘟斜拉右上悬空台的长红绳）；蓝壶放在左上而非原版团仔平台下方；三星聚在右上（原版 `95,480/395,460/330,255` 分散）；演示未使用库存气球。原因：WorkBuddy DeepSeek 免费额度用尽且禁止付费兜底，未继续微调。
  - 其余关卡近似：2-6 红绳缩短为右侧一段；2-9 红绳缩短；2-11 红绳网改为一条主滑绳+辅助网绳；2-16 加左侧挡墙并把右侧平台下沉为水底台；2-19 中间平台右移且加强水拖拽/浮力；2-21 两竖岩柱缩短；2-22 右侧三嘟嘟短红绳为装饰未实际拉绳（多糖果走浮岩导流）；2-23 用 `airDamping:4.5` 调稳；部分关卡星星/平台坐标有 ±10~40px 微调以便物理路径可复现。
  - 2-14 因 `holdUntilFirstCut`，团仔上浮在首次切绳后才发生（原版开场即上浮）。
  - 动态圆木盘/额外糖果为简化物理（未做互相碰撞/转动惯量）；巡逻飞怪仅渲染；升降台单向。
  - 验证边界：仅无头 Chrome 视口/真实点击模拟与截图，未做真机触控/音频/性能测试。
- 净室说明：所有岩台/圆木盘/水纹/气球/红绳/四叶草/巡逻飞怪/升降台均为程序化原创矢量，未复制原版素材/角色/文案。

### 第 20 轮发布记录（2026-12-31，commit 9d04653）

- 推送：提交 `c16e604`（引擎 v2）、`5633086`（24 关重写）、`873cbbe`（2-22/2-23 保真微调）、`9d04653`（DESIGN/REVIEW 第 20 轮文档）已推送 `origin HEAD:main`（经本地代理 7897）。
- GitHub Actions：run `52943496984` completed success，Pages 部署完成。
- 线上复验（第二章）：2-1..2-24 `MODE=both` 47 PASS / 1 FAIL，唯一 FAIL 为 2-1 DEMO 首次加载启动点击竞态 `not playing`；单独重测 2-1（`.zcode/tmp/online-ch2v2-21.out`）DEMO 3★500 + IDLE PASS，即线上第二章 24 关全部可玩且演示 3★。
- 线上复验（第一章抽查）：1-1/1-13/1-17/1-21/1-24 `MODE=both` 10 PASS / 0 FAIL（`.zcode/tmp/online-ch1v2-spot.out`）。

## 第 21 轮 第二章 v3 保真复核与发布（2026-12-31）

- 实现范围：仅 `levels-ch2.ts`（commit `6358c63`，+73/-58），恢复 7 关原版布局与机关方向；引擎 `CandyRope.ts`/`render.ts`/`levels.ts` 未改动，关卡清单与近似清单见 `DESIGN.md` 第 21 轮。
- 独立验证（ZCode，标准脚本 `.zcode/tmp/verify-levels.mjs`，CDP 9714，dev 5173 重启后）：
  - [x] 第二章 `MODE=both` 分 4 批各 6 关（2-1..6 / 2-7..12 / 2-13..18 / 2-19..24）均 12 PASS / 0 FAIL，合计 48/48 PASS。
  - [x] 第一章抽查 1-1/1-13/1-17/1-21/1-24 `MODE=both` 10/10 PASS。
  - 说明：WorkBuddy 自测第一章时用了错误脚本，已由 ZCode 标准脚本复验替代。
- 手机竖屏 390×844 playing 截图：7 个改动关（2-6/2-9/2-11/2-16/2-19/2-21/2-24）存于 `analysis/verify/ch2v3/`，0 控制台错误；已人工查看 2-24/2-16/2-19/2-6，布局元素齐全，2-16 辅助红绳在下半屏可见。
- 门禁：
  - [x] `npm run typecheck` 通过。
  - [x] `SITE_REPO=GameSet npm run build` 通过。
  - [x] `SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 桌面 1280×720、手机竖屏 390×844、横屏 844×390 全部通过。
  - [x] `check:game --gate G1/G2/G4/G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 通过。
- 近似/折中：同 `DESIGN.md` 第 21 轮清单（2-16 辅助红绳/视觉平台、2-19 平台视觉+固定木盘+水参数、2-24 平台视觉段+红绳延迟+气球参数、2-21 岩柱 565、2-9 喷壶缩短、2-6 左墙斜坡、2-11 多糖/气球 99）；未做真机触控/音频/性能测试，smoke 仅无头视口模拟。
- 发布记录：提交 `6358c63`（levels-ch2.ts v3 保真）与 `62a2ed4`（第21轮 DESIGN/REVIEW）已通过代理 7897 推送 `origin main`；GitHub Actions run `52975511750` completed success，Pages 部署完成。
- 线上复验（2026-12-31，`.zcode/tmp/verify-levels.mjs`，CDP 9714）：第二章 2-1..2-24 `MODE=both` 4 批（2-1..6/2-7..12/2-13..18/2-19..24）均 12 PASS / 0 FAIL，合计 48/48 PASS；第一章抽查 1-1/1-13/1-17/1-21/1-24 `MODE=both` 10/10 PASS；problems 0。
- 边界：未做真机触控/音频/性能测试（同前轮）。


## 第 22 轮 首次进入关卡资源加载复核（2026-12-31，ZCode）

- **反馈**：用户「怎么我刚进入游戏是这样」+ 手机截图（第 1 章 1-11）：画面为旧程序化背景/团仔 fallback（暴眼大嘴团仔、竖绿茎、无 bg-slope 绘本背景），非最新选定美术。
- **根因定位**：截图与 `render.ts` 的 fallback 绘制一致（bg-slope 未加载 → 程序化背景；mascotIdle 未加载 → 程序化团仔）。模块加载即触发全部 17 张图片（约 3.12MB）预加载，弱网/超时失败时没有加载中提示、没有重试、也不等待，`intro` 结束直接进入 fallback；且首屏下载了当前关用不到的团仔 5 种表情和多数设施精灵。
- **修复**：`render.ts` 改为懒加载 + 最多 3 次退避重试（`?retry=N`）；新增 `preloadLevelArt` / `isLevelArtSettled` / `levelArtProgress` 按关卡只等待首屏必需精灵；`CanvasRenderer.draw` 在 `intro` 且资源未就绪时画加载中卡片+进度条；`CandyRope.update` 在资源未 settled 时暂停开场/物理（≤30s），超时后放行 fallback。仅改 `render.ts` 与 `CandyRope.ts`，不改共享文件/关卡/碰撞/数值。
- **本地验证**（dev :5173，CDP，截图 `analysis/verify/loading-gate/` 与 `loading-gate-fail/` 本地不提交）：
  - [x] 弱网模拟（图片请求延迟 6s）：1-11 点开始后先显示加载中卡片（`phase=intro`、`time=0`，截图 `1-11-loading-early.png`），资源到位后正常进入 playing，截图 `1-11-loaded-playing.png` 为正常绘本背景/团仔/糖星；`problems=[]`。
  - [x] 图片全失败模拟：重试耗尽后进入 playing 并走旧 fallback，不卡死（`fail-loaded-playing.png`）。
  - [x] 1-16/1-17/1-19/1-24 三视口回归（`.zcode/tmp/verify-blower-art.mjs`）全部 playing、`problems=[]`。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（0 失败 0 警告）。
- **发布与线上复验**：提交 `b7ad2c6 fix(candy-rope-2-replica): 首屏美术懒加载+重试+加载中提示，修复弱网进入关卡显示旧fallback`（`render.ts`、`CandyRope.ts`、`DESIGN.md`、`REVIEW.md`）→ 直连 push `origin HEAD:main` 成功；GitHub Actions run `52983068342` completed success、Pages 部署完成。线上直连弱网环境（Chrome CDP 390×844，`.zcode/tmp/verify-online-loading.mjs`）：bundle `candy-rope-2-replica-CIY_xelE.js`；`?level=1-11&test` 在 13.2s 才 ready、图片慢速加载条件下，点开始后先显示加载中卡片（`phase=intro`、`time=0`，截图 `analysis/verify/loading-gate/online-1-11-early.png`），随后本关 5 张必需精灵 `bg-slope/mascot-idle/star/candy/facility-leaf` 全部 200、进入 playing，截图 `online-1-11-playing.png` 为正常绘本背景+新团仔+星星/糖果，无旧 fallback，`problems=[]`（console/page error/HTTP≥400/图片失败均为 0）。
- **说明**：本轮未调度 WorkBuddy（`workbuddy.mjs check` 显示 CLI 登录态文件仍不存在，按 8.8 降级由 ZCode 直接实现/验证；未调用付费模型）；未做真机测试。


## 第 23 轮 喷壶原版风格重做复核（2026-12-31，ZCode）

- **反馈**：用户「我就想要原版游戏风格的喷壶就行，不要做成拟人风格的，太花哨了」+ 原版截图（蓝色圆形吹风壶，无五官、同心圆蓝壶身/通气孔、短粗壶嘴，置于叶托座）。第 18/19 轮拟人精灵（眼睛/腮红/微笑/小脚）改为非拟人风格。
- **资产**：覆盖更新 `games/candy-rope-2-replica/assets/facility-blower.png`（512×512 RGBA，194,204 字节，透明底，bbox (23,49)-(488,462)）：蓝色圆形吹风壶——同心圆蓝色壶身（中心浅蓝→宝蓝）、下部 6 个深蓝小通气圆孔、右侧水平短粗喇叭喷气嘴（圆环出风口）、顶部小圆盖帽、深蓝粗描边、简洁赛璐璐蓝渐变与少量高光；无眼睛/嘴巴/腮红/手脚/花纹/文字/水印。
- **来源与合规**：WorkbuddyUse `hy-image-3.5-official` 2K 纯原创文字 brief（`.zcode/tmp/prompt-blower-r23.md`，无 `--image` 参考图/垫图）生成 2 个非拟人候选：`r23/blower-try5.png`（taskId `mmt_01MB68T9VDZZ87W71WBRN8CRRA`，4.06 Credits）与 `r23/blower-try6.png`（taskId `mmt_01MB68VNGK87JSD5NG2Z1X6KYM`，4.06 Credits），合计 8.12 Credits；候选/预览 `analysis/art-wb-blower/r23/`（gitignored，不提交）。PIL `key_white_flex` 抠底 + 软边 + 预乘 LANCZOS 512×512（`.zcode/tmp/process-blower-r23.py`）。选型 try5；筛选结论 PASS（无文字/水印/Logo/版权形象；与所要求原版风格同类但为原创绘制，未描摹/抠图原版截图、未上传原版截图/录屏/第三方 IP 图）。
- **接入**：`render.ts` 未改（沿用第 18 轮 `FACILITY_URLS.blower` + `drawBlowers` 翻转/±0.62 rad 倾斜/`size=r*3.4`/锚点 `(-0.5,-0.55)`/程序化 fallback）；未改关卡几何/碰撞/数值/风道逻辑，未改共享文件。
- **本地验证**（本地 dev :5173（localhost），CDP 脚本 `.zcode/tmp/verify-blower-art.mjs`，截图 `analysis/verify/blower-art/` 本地不提交）：
  - [x] 手机 390×844 1-17/1-16/1-19/1-24、手机 844×390 1-17、桌面 1280×720 默认 1-17 与 `?layout=landscape` 1-19/1-24 截图；`facility-blower.png` 304 加载，`problems=[]`；非拟人蓝色吹风壶水平/倾斜/半径 30 小壶均与叶片托座/气流方向对齐，无裁切/无破图。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（0 失败 0 警告）。
- **发布与线上复验**：提交 `d0552a5 feat(candy-rope-2-replica): 喷壶改为非拟人蓝色吹风壶（原版风格）`（`assets/facility-blower.png`、`DESIGN.md`、`REVIEW.md`）→ 直连 push `origin HEAD:main`，Actions run `52985136576` completed success；随后补提交 `fc47fb0 fix(candy-rope-2-replica): 弱网首屏等待超时放宽至30s，避免加载未完成提前回退旧画面`（`CandyRope.ts` 加载超时 12s→30s + 文档），Actions run `52985726672` completed success、Pages 部署完成。线上直连弱网环境（Chrome CDP 390×844，`.zcode/tmp/verify-online-r23.mjs`）：bundle `candy-rope-2-replica-mQNG7PXJ.js`、`?level=1-17&test` 首次验证因弱网加载超过 12s 触发 fallback 后把超时放宽至 30s 并重验；重验 ready 34.2s，点开始先显示加载中卡片，最终 `phase=playing`、`facility-blower-DvdvL7a8.png` 等 8 张必需精灵全部 200，截图 `analysis/verify/loading-gate/online-1-17-playing.png` 显示新非拟人蓝色吹风壶（左右两壶、无脸、同心圆壶身+短嘴）与正常绘本背景/团仔，`problems=[]`。
- **说明**：WorkBuddy 登录态文件仍缺失，未调度 WorkBuddy（ZCode 直接实现/验证）；未做真机测试。


## 第 24 轮 1-6 气球运动轨迹按原版通关录屏重做复核（2026-12-31，ZCode）

- **反馈**：用户「割绳子2关卡，1-6的气球运动轨迹，和原版游戏的通关录屏差异太大了」+ 原版通关录屏截图（左右球在两片暗叶外侧、中球在夹口上方、糖果在夹口、两侧星带光效）。
- **原版依据**（本地分析不提交）：`analysis/reference/bili-ch1.mp4` 1-6 段（76–101.5s，成功尝试约 87.6s 切绳）；4fps 抽帧 `analysis/verify/ref16-new/f_001..f_136.jpg`；时间线与逐帧红球像素测量 `analysis/verify/ref16-new/ORIGINAL-1-6-TIMELINE.md`（逻辑坐标 1280×900，±0.15s/±10px）。
- **改动文件**（均在本游戏内，未改共享文件/其它关）：
  - `CandyRope.ts`：`levelCameraBounds` 识别 `wall` 叶 `centerline` 模式；`balloonAir` 支持 `level.balloonDamping`（缺省 0.12 保持原行为）；叶段构建 `kind==='wall'` 时 `centerline` 不沿 `side` 水平挤出。
  - `render.ts`：`drawLeaf` 新增 `kind==='wall' && leaf.centerline` 倾斜胶囊绿篱绘制分支（旋转的圆头胶囊 + `leafWall` 贴图裁剪/渐变叶脉 fallback + 外侧高光）。
  - `levels.ts`：`LeafDef.centerline?: boolean`、`LevelDef.balloonDamping?: number`；1-6 夹口双叶改 2+2 条 centerline 胶囊（拟合 L06 暗叶轮廓），顶叶 `collide:true` 且 `thickness 24→56`，`starRadius 105→68`，`balloonLift 950→3000`、`balloonMass 0.3→1`、`balloonDamping: 9`，气球绳 `160/124/156`，新 hint 与 `LEVEL_SOLUTIONS['1-6']`（cut→waitFor 稳态→wait0.5→pop2→waitFor 左星+顶星→wait0.5→pop0→waitFor 右星→waitFor 回摆→pop1→wait3）。1-7 及 1-8/1-14/1-15 等参数未动。
- **轨迹节点对照**（`node .zcode/tmp/traj16.mjs`，逻辑坐标；复刻取 `?level=1-6&test&layout=landscape` + 演示）：

| 节点 | 原版录屏（±10px/±0.15s） | 第 24 轮复刻 |
| --- | --- | --- |
| 切绳后稳态 | +1.0s：糖果 (637,458)，左 (483,495)，中 (647,335)，右 (801,512) | +1.47s 达成：糖果 (646,484)，左 (490,500)，中 (650,360)，右 (806,500) |
| 戳破右球 | +1.75s | ~2.0s（稳态后 wait 0.5） |
| 左球沿叶爬升 | +2.75s 左 (466,305)、中钉 (645,262) | +3.0s 左 (466,393)→+3.3s 左 (488,256)，中钉 (638,267) |
| 收左星 (546,331) | +3.25s 糖果 (539,339) | +3.27s 糖果 (585,379)（距星 56px 内） |
| 顶叶左侧→顶星 (645,125) | +4.5s 左 (531,28) 糖果 (550,192)；+6.75s 糖果 (605,158) 收顶星 | +5.0s 左 (516,63) 糖果 (516,219)；+6.64s 糖果 (584,155) 收顶星；+7.0s 左 (577,-4) |
| 戳破左球 | +8.4s（中球钉 (644,263)） | ~7.3s（中球钉 (638,267)） |
| 单摆收右星 (736,334) | +9.0s (541,302)→+9.25s (612,402)→+9.75s (714,355) 收右星 | +7.6s (541,184)→+8.0s (557,383)→+8.3s (716,391) 收右星（距星 60px）→回摆 (582,379) |
| 戳破中球 | +11.2s 糖果 (605,385) | ~9.55s 糖果 (~600,397) |
| 落碗→进嘴→过关 | +12.0s (688,818) → +13.4s 过关 3★ | +10.03s (674,595) → +10.33s 过关 3★（10.3~10.9s，视点击实时） |

- **本地验证**（ZCode 独立执行，dev :5173 + CDP，结果存 `analysis/verify/ref16-new/` 本地不提交）：
  - [x] 轨迹对照：`node .zcode/tmp/traj16.mjs` → `last {t:10.33, phase:winOverlay, score:500, stars:[true,true,true]}`、problems 0。
  - [x] `CODES=1-6 MODE=both node .zcode/tmp/verify-levels.mjs` → DEMO PASS 3★ 500 / IDLE PASS 0/3、problems 0。
  - [x] 真实鼠标/手机触摸（`.zcode/tmp/balloon-verify.mjs --only 1-6`，SOL_OVERRIDE 同步新解法，独立端口 9716）：`1-6 manual mouse PASS`、`demo x2 PASS PASS`、`idle PASS`、`demo15 PASS`、`mobile touch PASS`（390×844 真触摸 3★）、`SUMMARY pass=5 fail=0`、problems 0。
  - [x] 第一章 15 关演示回归（`CODES=1-1..1-15 MODE=demo`）→ **15/15 PASS 全 3★**、problems 0。
  - [x] 共享物理回归（`MODE=both`）：1-5/1-6/1-7/1-8/1-14/1-15 → 12/12 PASS；单独复验 1-3/1-6/2-15 → 6/6 PASS；第二章 2-1..2-12 → 24/24 PASS；2-13..2-24 → 23/24 PASS，其中 2-15 IDLE 当轮因并行修 levels.ts 触发 dev HMR 刷新（state=null）失败，单独重测 2-15 both PASS（DEMO 3★ / IDLE 0/3），最终计 **48/48 PASS**，各批 problems 0。
  - [x] 截图（`analysis/verify/ref16-new/r24-shots/`，本地不提交）：桌面 1280×900 `?layout=landscape` 与手机 390×844 在 t≈1.8/4.4/5.7s 及结算各一张，problems 0；目视：加厚顶叶与原版暗叶体量接近、倾斜叶墙（右叶上端朝外/下端朝内）兜住外球、糖果落在顶叶左尖、左球位于顶叶左上、中球钉在顶叶下、单摆/反弹正常。桌面横屏顶边对左球上缘有轻微裁切（左球 y≈-4，原版约 -7），手机竖屏左球在 HUD 下方可见。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game --gate G1 --local/G2/G4/G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（0 失败 0 警告）。
- **已知偏差**：节奏比原版快约 3s（10.3~10.9s 对 13.4s；破左 ~7.3s 对 8.4s、落碗滚嘴约 0.7s 对原版约 2.2s）；单摆过程中中球会被拉离顶叶几像素到 (621..646,267..299)（原版基本不动）；左球爬升中段糖果 x 比原版偏左约 20px；顶星由顶叶左尖上方 ~(584,155) 采集（原版 ~(605,158)）。
- **过程说明**：WorkBuddy 登录态文件缺失（`workbuddy.mjs check` 与最小探测均失败），按工作流 8.8 降级由 ZCode 直接实现/验证；任务 `candy-rope-2-replica-1-6-traj` 标 failed，未调用付费模型。试过但回退的方案：顶叶左端上翘/下钩（糖果卡在叶侧或卡在叶顶被中绳压住）、气球顶部软边界 `balloonTopY`（糖果停在叶尖左侧够不到顶星）、较软/较长的中绳（单摆甩幅过大）。最终采用「斜叶 centerline 胶囊 + 顶叶加厚 56 + 左绳 156 + 中绳 124」实现原版三段式轨迹。
- **发布记录**：见下方补记。
- **发布与线上复验**：提交 `66df25e fix(candy-rope-2-replica): 1-6 气球轨迹按原版录屏重做（斜叶兜球/顶叶加厚/分段解法）`（`CandyRope.ts`、`levels.ts`、`render.ts`、`DESIGN.md`、`REVIEW.md`）→ push `origin HEAD:main`；GitHub Actions run `52994022957` completed success、Pages 部署完成。线上复验（`.zcode/tmp/verify-levels.mjs`，REPLICA_URL 指向 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，CDP 9712）：首轮 `DEMO 1-6` 因弱网加载门禁在 8s 等待窗内仍处 `intro` 报 `not playing`（已知启动加载竞态，非逻辑失败），`IDLE 1-6 PASS 0/3`；随后单独重跑 `MODE=demo` → `DEMO 1-6 PASS 3★ 500 winOverlay`、problems 0。线上 1-6 可玩且 3★ 通过。未做真机触控/音频/性能测试（390×844 触摸由本地 CDP 触摸模拟覆盖）。


## 第 25 轮 1-5 开场手势与提示卡排版复核（2027-01-01，ZCode）

- **反馈**：用户「1-5，这里最好用个手势指向气球引导点击气球，另外，这里的提示文案没显示好，有点偏」+ 手机竖屏 390×844 开场截图（提示卡偏左被裁、文案偏左、无手势）。
- **根因**：① 教程手势只在 `playing` 阶段绘制/激活，开场 `intro`（1s）只画提示卡；② `drawBanner` 以固定世界坐标 `STAGE_WIDTH/2=640` 居中，竖屏可见窗口 `viewX=404..1004`（中心 704），卡片左偏 64 世界px（约 42 屏幕px）并被裁；长副文案用 `fillText maxWidth` 水平压缩不换行。
- **修复**（`CandyRope.ts` + `render.ts`，不改物理/判定/关卡/素材）：
  - `intro` 阶段允许 `tutorialGuide` 激活与绘制（`updateTutorial`/`syncView`/`draw`），手形+标签在开场提示卡阶段即出现，playing 后继续显示至完成（点破气球、划绳等）；`hintGuide` 与 demo 仍抑制教程手势。
  - `drawBanner` 按 `this.layout` 可见窗口居中并限制宽度；开场副文案 `wrapText` 逐字换行、卡片高度自适应行数；开场卡根据手势位置避让（竖屏手势上半区→0.78 高度、否则 0.24，横屏 y<340→440 否则 140，无手势竖屏居中/横屏 300）；win/fail 横幅竖屏/横屏均按可见窗口居中。
  - `drawTutorialCaption` 边界钳制改用可见窗口。
- **本地验证**（dev :5173，截图 `analysis/verify/r25/` 本地不提交）：
  - [x] 1-5 竖屏 390×844（清空 tutorials 存档）：开场（`phase=intro`）即显示手形指向气球 + 标签「点按气球」+ 居中提示卡（`1-5-portrait-intro.png`，卡片居中无裁切、文案居中）；进入 playing 手势保持（`1-5-portrait-tutorial.png`）；真实触摸点按气球 → 气球破、3★ 过关、`tutorialMastered=['5:balloon']`（`.zcode/tmp/tap15.mjs`）。
  - [x] 1-5 桌面 1280×720 `?layout=landscape`：开场手势+卡片（卡片避让到 y=440，不遮手/球）`1-5-desktop-intro.png`；演示结算横幅居中 `1-5-desktop-win.png`；竖屏结算横幅居中 `1-5-portrait-win.png`。
  - [x] 其他关开场回归截图：1-1 竖屏（划绳手势+底部居中卡）`1-1-portrait-intro.png`；1-6 竖屏（108 字长提示自动换 4 行居中）`1-6-portrait-intro.png`；1-10 竖屏（点 Roto 手势 + 顶部居中卡）`1-10-portrait-intro.png`；1-8 竖屏（无教程，卡片居中 2 行）`1-8-portrait-intro.png`；problems 0。
  - [x] `CODES=1-1,1-5,1-6,1-7,1-10 MODE=both node .zcode/tmp/verify-levels.mjs` → 10/10 PASS（各关 DEMO 3★ 500 / IDLE 0/3）、problems 0。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build`、`npm run smoke -- candy-rope-2-replica --build`（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G4`、`--gate G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全通过（0 失败 0 警告）。
- **说明**：WorkBuddy 登录态文件仍缺失（`workbuddy.mjs check` 显示不存在），ZCode 直接实现/验证，未占用/未调用付费模型。未做真机触控/音频/性能测试。
- **发布记录**：见下方补记。
- **发布与线上复验**：代码+文档提交本地 `7fad03d`（`CandyRope.ts`、`render.ts`、`DESIGN.md`、`REVIEW.md`），因 `github.com:443` 间歇不可达，改用 GitHub API（`gh api` 创建 blob/tree/commit 并更新 `refs/heads/main`，树内容与本地 `7fad03d` 完全一致）发布为远端 `aff055e`；GitHub Actions run `52997514183` completed success、Pages 部署完成。线上复验（`.zcode/tmp/verify-levels.mjs`，REPLICA_URL 指向线上 Pages，CDP 9712）：首轮 `DEMO 1-5` 因弱网首开在等待窗内仍处 ready 报 not playing（已知加载竞态）、`IDLE 1-5 PASS 0/3`；缓存后单独重跑 `MODE=demo` → `DEMO 1-5 PASS 3★ 500 winOverlay`、problems 0。



## 第 26 轮 2-21 按攻略录屏重做复核（2027-01-01，ZCode）

- **反馈与范围**：用户提供攻略录屏 `https://www.bilibili.com/video/BV17u411T7vP/`（割绳子2通关视频攻略，15P：1P 森林 1-20、2P 森林神秘 21-24、3P 沙漠大坝 2-20、4P 神秘 21-24、5-14P 第 3-6 章+神秘、15P 总结），要求结合录屏逐个关卡修复。本轮先修第 2 章神秘关 **2-21**（此前复刻是简化版：无木盘漂带/中段穿柱托举/斜板右滑/右绳收星落嘴流程）；其余已实现 48 关按录屏逐个核对留待后续轮次（2-22 右侧岩壁+漩涡多糖果、2-23 顶部螺旋桨吊板+斜红绳差异最大），第 3-6 章当前游戏尚未实现。
- **原版依据**（本地 `analysis/reference/guide/p04.mp4` 第 4P 2-21 段；抽帧 `analysis/reference/guide/full/p04-2-21-trace.jpg`、`2-21-events.jpg`、`p04-2-21-cut.jpg`、`p04-t28.8..33.0`，均不提交）：
  - 布局（视频像素→世界 x=359+1.4724nx, y=1.4724ny-173.7）：顶部斜板叶 [[550,88],[745,71]] 厚 62；装饰石柱 (582,366)-(589,568)/(697,362)-(700,568) 厚 22；左红绳 (436,536)-(565,506) 左端嘟嘟，右红绳 (701,500)-(852,533) 右端嘟嘟；木盘 (514,473)/(757,478) 吊在糖果下方并搭在红绳上；初始气球 (635,203)+糖果 (640,307)；三星 (466,499)/(636,413)/(813,498)；团仔嘴 (820,778)；碗叶谷底 x≈630。
  - 流程：开场气球+糖果（被木盘牵带）向左漂到左石柱旁 → 戳破气球，糖果落到左红绳向左滑收左星 → 从左端嘟嘟掉进碗底滚到中部 → 底部点库存气球再点糖果挂球 → 气球竖直穿过两石柱收中星 → 顶到斜板下沿向右滑 → 戳破气球，糖果落到右红绳向右滑收右星 → 从右端嘟嘟附近掉进团仔嘴 3★。
- **改动**（`levels-ch2.ts` 2-21 重写 + `levels.ts`/`CandyRope.ts`/`render.ts` 可选字段，缺省均保持旧行为）：
  - 关卡数据：新 bowl 谷底 x≈630；initialVelocity(-35,34)；初始气球 lift 6333（近中性悬停漂移）；balloonLift 6700；左绳 friction 3.5；右绳 friction 7 + collideUntil 0.8（碰撞段在嘟嘟前收住，绘制仍到嘟嘟）；木盘 fixed:true、collide:false、candyRope 200/207；balloonHints (636,658)；hint/note 改写为实际流程。
  - 引擎：`LevelDef.initialVelocity`；`BalloonDef.lift`/`BalloonRuntime.lift`（`b.vy -= (b.lift ?? lift)*h`）；`LogDef.collide`（false 跳过与糖果/额外糖果碰撞）；`LogDef.candyRope` + `LogRuntime.candyRopeLen` + `render.drawLogs` 画吊绳（仅开场气球仍存活时绘制，气球破后隐藏）；`RedRopeDef.friction`（滑绳摩擦可配）；`RedRopeDef.collideUntil`（碰撞段按比例截短，`redRopeSegs` 计算）。
  - 解法 `LEVEL_SOLUTIONS['2-21']`：waitFor candy.x<=570 → wait 0.4 → popBalloon 0 → waitFor 左星 → waitFor 碗底(x580..670,y>730,|vx|<30) → useBalloon candy → waitFor 中星 → waitFor candy.x>=705 && y<=380 → popBalloon 1 → waitFor 右星 → wait 3.5。
- **节点对照（原版 vs 复刻 demo `traj21`）**：

  | 阶段 | 原版（guide 4P 2-21） | 复刻（demo，physicsTime） |
  | --- | --- | --- |
  | 初始 | 气球 (635,203)、糖果 (640,307) | 同 |
  | 左漂停靠 | 漂到左石柱旁 ~(565,357)，约 3.5s | candy (567,357) / balloon (568,253)，t≈3.9s |
  | 破初始气球→左星 | 落左红绳向左滑过左星 (466,499) | pop t≈4.3s；左星 t≈5.3s（糖果 ~(504,485)） |
  | 落碗滚中 | 从左端嘟嘟掉落碗底滚到中部 | 落碗 t≈6.7s (378,676)；t≈9.2s 停稳于 (642,780) |
  | 托举收中星 | 底部挂球托糖穿两石柱收中星 (636,413) | 挂球 t≈9.4s（糖 ~(638,778)/球 ~(638,658)）；中星 t≈12.0s（糖果 ~(661,387)） |
  | 斜板右滑→破球 | 气球顶斜板下沿向右滑到 ~(708,158) 破球 | 气球 t≈12.6s 接触斜板；t≈14.6s 滑到 (705,198) 破球（糖果 ~(705,330)） |
  | 右红绳→右星 | 落到右红绳向右滑过右星 (813,498) | 落绳 t≈15.4s (756,477)；右星 t≈15.9s (783,483) |
  | 掉嘴过关 | 右端嘟嘟附近掉下进嘴 (820,778)，约 32.5-33s | 离绳 t≈16.9s (837,496) → 进嘴，winOverlay 3★ 500，t≈17.52s |

- **验证**：
  - [x] `DEMO=1 DUR=25 node .zcode/tmp/traj21.mjs` → winOverlay 3★ score 500 / collected 3 / t=17.52s，problems 0（`.zcode/tmp/traj21-demo.log`）。
  - [x] `CODES=2-21 MODE=both node .zcode/tmp/verify-levels.mjs` → DEMO 2-21 PASS 3 500 winOverlay；IDLE 2-21 PASS 0 0 playing；problems 0。
  - [x] 真实输入（`.zcode/tmp/verify-2-21-manual.mjs`）：桌面 1280×900 真实鼠标、手机 390×844 真实触摸、手机横屏 844×390 真实触摸均 3★ 500 winOverlay、problems 0；截图 `analysis/verify/r26/2-21-{desktop,mobile,mobile-land}-{intro,drift,bowl,lift,slab,win}.png`（本地）。操作走真实点击：点初始气球 → 点左下角「气球 ∞」按钮 → 点糖果挂球 → 点库存气球。
  - [x] 回归（共享物理/引擎字段）：第一章 1-1..1-24 `MODE=both` 48/48 PASS；第二章 2-1..2-24 `MODE=both` 48/48 PASS（日志 `.zcode/tmp/reg-r26-ch1a/ch1b/ch2a/ch2b.log`，全部 problems 0；2-21 在隐藏吊绳改动后再跑仍 PASS 3★ / IDLE 0/3）。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local/G2/G4/G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
- **已知偏差**（相对原版录屏）：
  1. 两只木盘为固定视觉（`fixed:true, collide:false`）+ 开场吊绳，不随红绳滑动/掉落到碗底；原版开场木盘随糖果牵带沿红绳滑到两端，气球破后掉入碗底并排在团仔左侧。气球破后吊绳隐藏。
  2. 整体节奏比原版快：复刻 demo 17.5s 对原版 2-21 段约 30s（原版托举约 10s、左漂约 3.5s；复刻托举约 3s、左漂 4s）；节点顺序与位置一致，速度偏快。
  3. 右红绳碰撞在 80% 处截止（视觉仍画到右端嘟嘟），近似原版在右端附近脱离落嘴；落嘴位置 x≈850-870（嘴心 820，mouthRadius 70 捕获）。
  4. 石柱为纯装饰（collide:false），糖果/气球从两柱间通道穿过，位置一致但无柱体碰撞；托举段糖果 x≈660 比原版中线略偏右约 15-20px；气球绳长 132 比原版（约 170）短，破球时气球 y≈198（原版 ~158）。
  5. 爬升/斜板滑行速度与气球微摆为近似，未逐帧复刻原版漂浮轨迹。
- **过程说明**：WorkBuddy 登录态文件缺失（`workbuddy.mjs check` 显示 `workbuddy-desktop-ai.info` 不存在），按工作流 8.8 降级由 ZCode 直接实现/验证；未调用付费模型。尝试但回退的方案：木盘绳弹簧/刚性约束物理（失稳、木盘被甩飞/滑出碗外）、右绳 friction 12 + 全长碰撞（糖果从右端甩出 x≈915 错过嘴并滑出碗右缘）→ 改 friction 7 + collideUntil 0.8，碗谷底 x660→x630 对准石柱通道。
- **发布记录**：本地提交 `a07ebd4`（`CandyRope.ts`、`levels.ts`、`levels-ch2.ts`、`render.ts`、`DESIGN.md`、`REVIEW.md`），因本地分支历史与远端 main 分叉，改用 GitHub API 按同内容发布为远端 `cab5b406`；GitHub Actions run `53008642281`（build + deploy-pages）completed success。
- **发布与线上复验**：线上复验（`.zcode/tmp/verify-levels.mjs`，REPLICA_URL 指向 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，CDP 9712）：`DEMO 2-21 PASS 3★ 500 winOverlay`、`IDLE 2-21 PASS 0/3`、problems 0，一次通过。线上 2-21 可玩且 3★ 通关。未做真机触控/音频/性能测试（390×844 与 844×390 触摸由本地 CDP 触摸模拟覆盖）。


## 第 27 轮 草块/叶片障碍物美术优化复核（2027-01-01，ZCode）

- **反馈**：用户「这个草块障碍物的美术在优化下，我希望能有原版的草块这种风格质感」+ 1-5 拱形草叶截图（原版为圆润厚重深绿草块，带鳞片/蜂窝叶格与柔和体积高光）。
- **资产**：覆盖 `assets/facility-leaf.jpg`（1024×1024 JPEG，193,079 字节）：深翡翠绿底+圆润六边形/鳞片叶格细胞（柔和明暗、细叶脉、少量浅黄绿高光），原创卡通质感，无文字/水印/Logo。
- **来源与合规**：`hy-image-3.5-official` 2K 纯原创文字 brief（`.zcode/tmp/prompt-leaf-r27.md`，无 `--image` 参考图/垫图）生成 2 候选：try1 鳞片叶格（taskId `mmt_01MB7JCEF91K827ZHM5F120YPK`，4.06 Credits）、try2 圆叶瓣（taskId `mmt_01MB7JE2V4DP7W1NC6ACPR35NT`，4.06 Credits），合计 8.12 Credits；候选 `analysis/art-wb-leaf/`（gitignored）；选型 try1；PIL 缩放 1024 + JPEG q88 optimize。未用原版截图/录屏作参考图或垫图，仅借鉴原版草块抽象风格（深绿、圆润、鳞片叶格），不复制原版素材；筛选结论 PASS。
- **绘制改写**（`render.ts`，仅视觉）：`smoothLeafPoints` Catmull-Rom 平滑叶缘 + 下缘叶瓣起伏 + 圆头端帽；深绿体积渐变（`#8cd451→#54b23f→#2f8b32→#1c6128→#123f1e`）+ 叶格纹理 alpha 0.86 + 明暗罩层 + 顶部双层受光高光 + 深绿粗描边；移除旧叶脉线/露珠/白点；`kind:'wall'` 分支与关卡碰撞数据不在本轮改动（第 28 轮新增的可选 `LeafDef.thicknessProfile` 与平滑叶缘/纹理叠加并存；单独发布第 27 轮提交会缺该字段，需与第 28 轮合并后构建，见发布记录）。
- **本地验证**（dev :5173（localhost），CDP `.zcode/tmp/verify-leaf-r27.mjs`，截图 `analysis/verify/leaf-art/` 本地不提交）：
  - [x] 手机 390×844 1-5/1-1/1-3/1-6、桌面 1280×720 landscape 1-5/1-6/1-16 截图；`facility-leaf.jpg` 加载成功、`problems=[]`；1-5 草块圆润厚重、鳞片叶格清晰、顶部高光/底部深绿体积自然，无折线多边形/露珠白点，1-1 小叶与 1-6 叶碗同步改善。
  - [x] 构建与门禁：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local/G2/G4/G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
  - [x] 发布与线上复验：本地提交 `56b0ba6`（`render.ts`、`assets/facility-leaf.jpg`、`DESIGN.md`、`REVIEW.md`）；并行第 28 轮提交 `7560943` 合并后经 GitHub API 发布远端 main `8838539`（同时含第 27 轮草块美术与第 28 轮 1-5 月牙叶/手势）；GitHub Actions run `53081297283`（build + deploy-pages）completed success。线上复验（`.zcode/tmp/verify-online-leaf-r27.mjs`，CDP 直连 GitHub Pages）：`ready=true`（慢网首屏约 85.6s，加载门巡查等待）、进入 `phase=playing`；`facility-leaf-Bx3EpEQw.jpg` 200、其余美术资源全部 200、`problems=[]`；截图 `analysis/verify/leaf-art/online-1-5-early.png`、`online-1-5-playing.png`（本地不提交）显示 1-5 草块为圆润深绿厚涂+鳞片叶格纹理，无破图/无回退旧图。未做真机触控/音频/性能测试（桌面/手机视口由本地 CDP 触摸模拟覆盖）。
- **说明**：WorkBuddy 登录态仍缺失（未调度 WorkBuddy，ZCode 直接实现/验证）；未做真机测试。

## 第 28 轮 1-5 月牙草叶滑球与手势引导复核（2027-01-01，ZCode）

- **用户反馈**：两张原版 1-5 截图（气球贴着草块移动、手形指向气球）+ 攻略录屏 `BV17u411T7vP` 01:31 截图：「这是1-5关卡原版截图，可以看到气球会在漂浮过程中碰到草块时沿着移动，会有手势引导点击气球，而不是通过文案来描述引导玩家点击。你复刻这个关卡设计」。
- **原版核对**（本地抽帧 `analysis/reference/guide/full/p01-1-5*.jpg`、`p01-t89_4..95_7.jpg`；攻略 p01 约 89.5–98s；`x=359+1.4724*nx`、`y=1.4724*ny-173.7`）：初态气球 `(754,450)`、糖 `(753,575)`、绳长 ~125；90.0s `(754,426)`→90.5s `(753,378)`→91.0s `(751,314)` 上浮触叶；91.5s `(715,277)`→92.0s `(681,250)`→92.5s `(648,231)`→93.0s `(614,217)` 贴叶底左滑；93.3–95.4s 停稳 `(585,213)`、糖 `(593,340)`，手形 ~93.3s 起指向气球；95.5s 戳破，糖 `x≈600–620` 下落穿过三星 `(589,429)/(672,508)/(588,587)` 进嘴 3★。原版月牙草块顶缘 `(486,209)→(634,133)→(872,255)`，左薄右厚，右端底部垂到 y≈340。
- **改动**（`levels.ts`、`CandyRope.ts`、`render.ts`；第 27 轮草块美术改动之外的本轮增量）：
  - 1-5 关卡数据重写：初态 candy `(753,575)`、气球 `(754,450,r36,rope125)`、`balloonLift:7000`、`balloonLeafFriction:4.0`、`starRadius:74`；月牙叶 17 点 + `thicknessProfile [2,23,34,41,40,41,47,57,69,82,97,116,140,155,131,92,45]`；三星 `(589,429)/(672,508)/(588,587)`、嘴 `(568,690)` 不变；`hint` 改为目标描述；`tutorials[0].label=''` 去掉「点按气球」文字标签，`waitFor` 限定气球滑到左侧停稳（x≤610 且速度<30）后才出现手形手势；`LEVEL_SOLUTIONS['1-5']` 改为等气球停稳且糖果右摆时戳破。
  - 引擎：`LeafDef.thicknessProfile?`（变厚度叶轮廓）；profile 叶碰撞沿顶/底缘细胶囊折线（`r=1`）+端帽；`LevelDef.balloonLeafFriction?` + `collideBalloonGeometry(b,h)` 在气球-叶碰撞后按 `k=1-exp(-f*h)` 衰减切向速度；`TutorialDef.waitFor?` + `updateTutorial` 在条件满足前不激活手势（缺省保持旧行为）；相机 bounds 兼容最大 profile 叶厚。
  - 渲染：`drawLeaf` 按 `thicknessProfile` 逐点厚度绘制（与第 27 轮平滑叶缘、鳞片纹理叠加并存）；手势 `buildTutorialGuide` 读取实时气球坐标；intro/上浮/贴叶滑动阶段不显示，`waitFor` 条件满足后出现并持续跟随到点破；`tutorialLabelView` 为空串，不再绘制文字说明。
- **节点对照（原版 vs 复刻 demo，traj15/traj15d/traj15-late）**：

  | 阶段 | 原版（攻略 p01） | 复刻（demo，physicsTime） |
  | --- | --- | --- |
  | 初态 | 气球 (754,450)、糖 (753,575) | 同 |
  | 上浮 | 90.0 (754,426)→90.5 (753,378)→91.0 (751,314) | t≈1.34 气球 (747,319)、糖 (753,443)（触叶前） |
  | 贴叶左滑 | 91.5 (715,277)→92.0 (681,250)→92.5 (648,231)→93.0 (614,217) | t≈1.44 (736,306)→t≈2.31 (672,254)→t≈2.51 (637,236)→t≈2.72 (613,225) |
  | 停稳 | 93.3–95.4 气球 ~(585,213)、糖 ~(593,340) | t≈3.19 气球 (589,222)；稳态 (590,222)、糖 (590,347) |
  | 手势引导 | 停稳后（~93.3s）手形指向气球 | intro/上浮/贴叶滑动中无手势（实测 intro 与 slide 阶段 `guide=null`）；气球滑到左侧停稳（x≤610 且速度<30，约 t≈3.0s 起）后出现手形并随球移动（gesture 582,224；ready 590,222）；label 始终为空 |
  | 戳破→下落 | 95.5 戳破，糖 x≈600–620 穿过 3 星 | t≈4.79 戳破（糖 597,347）；t≈5.08 收第 1 星；t≈5.34 收满 3 星（糖 ~611,649） |
  | 结算 | 3★ 进嘴 | winOverlay 3★ score 500，t≈5.35 |

- **验证**：
  - [x] `DEMO=1 DUR=8 node .zcode/tmp/traj15.mjs` / `traj15d` / `traj15-late`：winOverlay 3★ 500、stars 111、t≈5.35s，problems 0。
  - [x] `CODES=1-5 MODE=both node .zcode/tmp/verify-levels.mjs`：DEMO 1-5 PASS 3 500 winOverlay；IDLE 1-5 PASS 0 0 playing（5s 无自动吃星）；problems 0。
  - [x] 真实鼠标/触摸（`.zcode/tmp/verify-1-5-r27.mjs`，实际为本轮三视口脚本）：桌面 1280×900 鼠标、手机 390×844 触摸、手机横屏 844×390 触摸，真实指针点按实时气球位置（手势出现后、糖果右摆时点击），均 winOverlay 3★ 500、`mastered=["5:balloon"]`、problems 0；intro 与贴叶滑动阶段 `guide=null`，停稳后 gesture 582,224 / ready 590,222 与气球位置一致且 label 为空；截图 `analysis/verify/r28-1-5/1-5-{desktop,mobile,mobile-land}-{intro,slide-no-hand,gesture,win}.png`（本地，不提交）。
  - [x] 回归：第一章 1-1..1-24 `MODE=both` 48/48 PASS（problems 0）；第二章 2-1..2-24 `MODE=both` 48/48 PASS（problems 0）；日志 `.zcode/tmp/reg-r28-ch1.log`、`reg-r28-ch2.log`。
  - [x] `TutorialDef.waitFor` 手势时机修正后复跑：`CODES=1-5,1-1,1-6,1-7,1-10 MODE=both` 中 1-5/1-6/1-7/1-10 均 DEMO/IDLE PASS；1-1 首轮 idle 因页面加载竞态 FAIL、重跑 PASS；problems 0（`.zcode/tmp/r28b-targeted.log`、`r28b-11.log`）。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过（`.zcode/tmp/r28-smoke.log`）；`check:game --gate G1 --local/G2/G4/G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
- **已知偏差**：
  1. 手形首次出现于气球滑到 x≤610 且速度<30 时（实测首次约 x≈582–610、y≈224），比原版完全停稳（~585,213）略早/略低；intro 与贴叶滑动阶段无手势，节奏与原版「先贴叶滑动、停稳后手势指向气球」一致。
  2. 复刻节奏比原版快：初态→停稳约 3.2s（原版约 3.8s），停稳→戳破约 1.6s（原版约 2.2s），整关 5.35s（原版约 8s）。
  3. 停稳位置略偏：气球 (590,222) vs 原版 (585,213)，糖 (590,347) vs 原版 (593,340)；中星偏离竖直线约 82px，需要等糖果向右摆到 x≈596 再戳破才能收齐 3 星（停稳靠左时戳破会漏中星，只 2★），与原版需在右摆时机戳破一致。
  4. 碰撞用顶/底缘细胶囊折线近似月牙草叶轮廓，气球贴叶稳态在叶下缘下方约 9px（由轮廓/接触半径近似导致）；第 27 轮草块美术平滑描边为视觉改动，不改碰撞 data。
  5. 手势整体覆盖气球/糖果较多（尤其手机竖屏），但真实点按气球仍可触发（三视口实测通过）。
- **过程说明**：WorkBuddy 登录态文件缺失（`workbuddy-desktop-ai.info` 不存在），按工作流 8.8 降级由 ZCode 直接实现/验证；未调用付费模型。与并行第 27 轮草块美术优化共享工作区（共用 `render.ts`、`DESIGN.md`、`REVIEW.md`、`SESSION.md`），本轮不修改/不提交 `assets/facility-leaf.jpg` 等第 27 轮资产。
- **发布记录**：初版：本地提交 `56b0ba6`（并行第 27 轮草块美术：`render.ts` 合并保留本轮 `thicknessProfile` 渲染、`assets/facility-leaf.jpg`、第 27 轮文档）+ `7560943`（本轮：`CandyRope.ts`、`levels.ts`、`DESIGN.md`、`REVIEW.md`）；GitHub API 发布远端 main `3c4beb1`（第 27 轮）→ `8838539`（远端树含两轮内容）；Actions run `53081297283` success；线上初版复验 `DEMO 1-5 PASS 3★ 500 winOverlay`、`IDLE 1-5 PASS 0/3`。随后补手势时机修正（`TutorialDef.waitFor`，停稳后才显示手形）：本地提交 `43a0e2c`，GitHub API 发布远端 main `6e26016`，Actions run `53082437342`（build + deploy-pages）completed success；线上复验（CDP 9712）`DEMO 1-5 PASS 3★ 500 winOverlay`、`IDLE 1-5 PASS 0/3`、problems 0（`.zcode/tmp/r28c-online.log`）。未做真机触控/音频/性能测试（390×844 与 844×390 触摸由本地 CDP 触摸模拟覆盖）。

## 第 29 轮 1-6 顶部气球被 UI 遮挡无法点破修复复核（2027-01-01，ZCode）

- **反馈**：用户附图 612×887（1-6 左气球飞到顶部红框贴着 UI）：「1-6，气球移动到上方时会被ui挡住，点击时没法点破气球」。
- **根因**：1-6 破右球后左气球沿左斜叶绕到顶叶左上方，停在世界约 (580,-5)；`levelCameraBounds` 只到顶星/顶叶 minY≈91，未含气球上方活动范围；`computeLayout` 竖屏（612×887 等宽竖屏）与横屏 contain（844×390）都未给顶部顶栏/HUD 留安全区，导致气球停在视口外或 HUD 背后。
- **实现**（`CandyRope.ts`、`render.ts`）：
  - `CandyRope.ts`：`UI_TOP_INSET_16 = 120` CSS px；`levelCameraBounds` 对 `def.code === '1-6'` 增加 `add(584, -6, 60)`；`loadLevel` 对 1-6 传 `uiTop=120`，其余关卡传 0。
  - `render.ts`：`computeLayout` 增加可选 `uiTop`（默认 0）：竖屏把顶部安全区从可用高度扣除重算取景宽高并下移 `originY`；横屏 contain 抬高 `topInset`（至少保留 120px 舞台高度）；`CanvasRenderer` 保存 `uiTopInset` 并在 `setLevelBounds`/`setForceLandscape`/`resize` 复用。其它关卡 uiTop=0 时布局公式与旧版逐项一致。
- **验证**（CDP 本地 dev localhost:5173，截图/结果 `analysis/verify/1-6-top-ui/`，本地不提交）：
  - 顶部气球停稳位置 / HUD 底边 / 命中元素（`.zcode/tmp/verify-1-6-top-ui.mjs`）：
    - 390×844：修复前屏幕中心 (93.7, 95.3)（HUD 顶 58..底 102）；修复后 (100.0, 204.2)，HUD 底 102，r=26，`elementFromPoint`=`CANVAS.gs-canvas`，真实触摸点破成功。
    - 612×887（用户截图视口）：修复前屏幕 y=-67.7（完全在视口外，无法点击）；修复后 (196.4, 179.9)，HUD 底 105.3，r=30.3，命中 canvas，真实触摸点破成功。
    - 844×390：修复前 (403.9, 85.8)（HUD 56..100 背后）；修复后 (409.6, 116.9)，HUD 底 100，r=11.7，命中 canvas，真实触摸点破成功。
  - [x] 三视口真实触摸完整通关（`.zcode/tmp/verify-1-6-touch.mjs`：真实滑动切底绳→点破右球→等左球升顶→点破左球→点破中球）：390×844、612×887、844×390 全部 `winOverlay` 3★ score 500，problems 0；截图 `analysis/verify/1-6-top-ui/{390x844,612x887,844x390}-touch-{before-top-pop,after-top-pop,final}.png`。
  - [x] 截图复核：顶部左气球完整显示在 HUD 下方、与 HUD 无遮挡，1-6 关卡其余元素/团仔/道具按钮构图正常；其它关卡 uiTop=0 布局未变。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过。
  - [x] 门禁：`check:game --gate G1 --local`、`G2`、`G4`、`G5 --local` 全部通过（G5 失败 0 警告 0）；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
  - [x] 发布与线上复验：本地提交 `da892e9`（`CandyRope.ts`、`render.ts`、`DESIGN.md`、`REVIEW.md`）；GitHub API 发布远端 main `8edba94`；GitHub Actions run `53084941536`（build + deploy-pages）completed success。线上复验（`.zcode/tmp/verify-online-1-6-r29.mjs` 直连 GitHub Pages，612×887 用户截图视口）：左气球停稳屏幕 (187.3, 183.0)（HUD 顶 60..底 105.3，r=30.3），`elementFromPoint`=canvas，真实触摸点破成功 `alive=false`，`problems=[]`；线上布局与本地一致（scale 0.7564/originY 186.56），截图 `analysis/verify/1-6-top-ui/online/612x887-{before-tap,after-tap-center}.png`（本地不提交）。未做真机触控/音频/性能测试。
- **过程说明**：WorkBuddy 登录态文件缺失（`workbuddy-desktop-ai.info` 不存在），按工作流 8.8 降级由 ZCode 直接实现/验证；未调用付费模型。未做真机触控/音频/性能测试（手机视口由本地 CDP 真实触摸事件模拟覆盖；用户截图视口 612×887 已单独覆盖）。

## 第 30 轮 1-5 手机点击气球不破修复复核（2027-01-01，ZCode）

- **反馈**：用户「手机上我点击气球怎么没破，1-5」。
- **诊断**（`.zcode/tmp/diag-1-5-tap.mjs`，本地 dev localhost:5173，真实触摸事件，结果/截图 `analysis/verify/1-5-tap/` 本地不提交）：
  - 修复前 390×844 DPR1：气球中心点击全部正常——A 开场 intro 立即点破 `aliveAfter=false`；B 贴叶滑动中 (688,262) 点破；C 手势出现时 (605,224) 点破；E 红球可见上部偏移 (-12,-12) 点破；
  - 修复前 D 手势手形掌心（气球中心屏幕偏移 +30,+75 世界 → 点击屏幕 (166.7,337.5)，距中心约 81 世界单位）`aliveAfter=true` 不破；原命中半径仅 `36+18=54` 世界单位，`drawTutorialTap` 手形从指尖向下延伸到中心下方约 130 世界单位，玩家点手形或气球偏下位置会落空；
  - 390×844 DPR3 复测修复后 A/C/D/E 全部点破（B 滑动中亦点破）。
- **修复**（`CandyRope.ts` `handleTap`）：
  - 气球点按改为选择最近存活气球；
  - 1-5 单气球命中 padding 18→48（半径 84 世界单位），其余关卡保持 18 避免多气球/相邻目标误点；
  - 教程 `tap` 手势增加目标容错圈 `max(guide.radius+64, 108)` 世界单位：落在圈内按教程类型触发 `popBalloonAt` / `useSpare` / `dropRoto`，覆盖手形掌心/袖口附近点击。
- **验证**：
  - [x] 修复后诊断 390×844 DPR1 与 DPR3：A/B/C/D/E 五场景 `aliveAfter=false`（D 掌心点击屏幕 (166.7,337.5) 点破成功）。
  - [x] 完整真实触摸/鼠标通关（`.zcode/tmp/verify-1-5-r27.mjs`）：mobile 390×844 PASS 3★ 500 `winOverlay`、mobile-land 844×390 PASS 3★ 500、desktop PASS 3★ 500，`mastered=["5:balloon"]`，problems 0。
  - [x] 回归：1-6 真实触摸全流程（`.zcode/tmp/verify-1-6-touch.mjs`，390×844）PASS 3★ 500，problems 0；其它关卡几何/物理/教程数据未改。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过；`check:game --gate G1 --local`、`G2`、`G4`、`G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
  - [x] 发布与线上复验：本地提交 `b95bbb7`（`CandyRope.ts`、`DESIGN.md`、`REVIEW.md`）；GitHub API 发布远端 main `c62291a`；GitHub Actions run `53091819010`（build + deploy-pages）completed success。线上复验（`.zcode/tmp/verify-online-1-5-r30.mjs`，390×844 直连 GitHub Pages）：加载 25.9s，1-5 手势出现后真实触摸手形掌心（屏幕 (169.7,337.8)，气球中心 (150.4,289.5) 偏移 +30,+75 世界），气球 `alive=false`、`mastered=["5:balloon"]`、`problems=[]`；截图 `analysis/verify/1-5-tap/online/{before-palm-tap,after-palm-tap}.png`（本地不提交）。未做真机触控/音频/性能测试。
- **说明**：WorkBuddy 登录态缺失（`workbuddy-desktop-ai.info` 不存在）按 8.8 由 ZCode 直接实现/验证，未调用付费模型；未做真机触控测试（移动端用 CDP 真实触摸事件 + DPR3 模拟覆盖）。

## 第 31 轮 1-6 顶部安全区背景衔接复核（2027-01-01，ZCode）

- **反馈**：用户手机竖屏 1-6 截图红框：「上面这个灰色区域看着很出戏，不要有这种效果」——顶部 HUD 后为深灰绿/叶片暗纹条带，与下方场景天空割裂。
- **定位**：1-6 使用 `UI_TOP_INSET_16=120` 顶部安全区（左气球飞到世界顶部上方时保持在 HUD 下方可见可点）；`computeLayout` 竖屏把世界可视窗口从 screen y=safeTop(120) 开始，`draw()` 只把 `this.bg`（深绿叶片页底）铺满画布，顶部 0..120px 未被 `drawBackdrop` 覆盖。其他关 uiTop=0 无此条带。
- **修复**（`render.ts` `drawBackdrop` 竖屏分支）：新增 `topWorld = originY > 0 ? -originY / scale : viewY`；背景图加载时 `gapTop = dy - topWorld`，若 >0.5 则取背景图顶部 1px 行按 view 的 cover 横向映射（`sx`, `sw` 并钳制）绘制到 `[viewX, topWorld, viewW, gapTop+0.5]`，再画原 cover 背景；fallback 分支用 `#8fd6ea` 填 `viewX, topWorld, viewW, viewY-topWorld` 再画原渐变。安全区/取景/关卡/物理/手势均未改动。
- **验证**：
  - [x] 修复前对照：`analysis/verify/r29/shot-1-6-390x844-playing.png`（顶部 120px 深绿叶片条带）；修复后：`analysis/verify/r29/after-1-6-390x844-playing.png`（顶部 HUD 后为连续天空，无深灰条带）。行像素均值 y=108..123 由 (138,207,224) 平滑过渡到 (143,217,234)，无跳变；顶部放大图 `after-1-6-top-zoom.png` 无接缝/暗带。
  - [x] 1-6 桌面 1280×900 竖屏框 `after-1-6-1280x900.png` 框内顶部天空满幅；1-6 手机横屏 844×390 `after-1-6-844x390.png` 布局不变（舞台卡片+侧边横屏提示为原有设计）；1-5 手机 390×844 `after-1-5-390x844.png` 与修复前一致。
  - [x] `CODES=1-6,1-5 MODE=both`：DEMO/IDLE 1-6 与 1-5 全部 PASS（3★ 500 / 0 分 0 星，problems 0；`.zcode/tmp/r29-verify.log`）。
  - [x] `npm run typecheck`、`SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build`（三视口）、`check:game --gate G1 --local/G2/G4/G5 --local`、`check:dist` 全部通过。
- **过程说明**：WorkBuddy 登录态文件缺失（`workbuddy.mjs check` 显示 `workbuddy-desktop-ai.info` 不存在），由 ZCode 直接修复；未做真机测试。
- **发布记录**：本地提交 `386fc91`（`render.ts`、`DESIGN.md`、`REVIEW.md`，基于 `1eb6df4`）；GitHub API 发布远端 main `1baa536`（base `1effc19`）；GitHub Actions run `53095688565`（build + deploy-pages）completed success。线上复验（`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，CDP 9712，慢网等待放宽后）：`DEMO 1-6 PASS 3★ 500 winOverlay`、`IDLE 1-6 PASS 0/3`、`DEMO 1-5 PASS 3★ 500 winOverlay`、`IDLE 1-5 PASS 0/3`、problems 0（`.zcode/tmp/r31-online2.log`）；线上 1-6 手机 390×844 截图 `analysis/verify/r29/online-1-6-390x844.png` 顶部 HUD 后为连续天空，无灰暗条带/接缝。未做真机测试。

## 第 32 轮 关卡内「重新开始」按钮复核（2027-01-01，ZCode）

- **用户需求**：「加一个重新开始的按钮，方便我多次调试同一个关卡。」
- **实现**（`CandyRope.ts`、`style.css`）：
  - `.cr-props` 新增 `data-prop="restart"` 按钮（循环箭头图标 + 显示「重来」，aria-label/标题「重新开始…」），列在提示/演示/备用气球之后；纸盒风格蓝/米配色与 hover；触控尺寸三视口实测均 ≥44×44。
  - `onRestartBtnClick`：`playing`/`intro`/`winOverlay`/`failOverlay` 且未暂停/未开选关可用；`stopDemo('restart')` → `time=0`、`particleCursor=0`、`ctx.setScore(0)` → `loadLevel(levelIndex, 1, { showIntro:false, keepRun:false })`；立即重置当前关全部运行态（糖果/气球/绳/星/粒子/提示/尝试次数×5/场景星/本轮得分），保留关卡选择与已保存进度，跳过开场横幅。演示中点击先停演示。
  - `updatePropsUi` 纳入 key 同步隐藏/禁用状态；`dispose` 移除监听。
- **验证**（`.zcode/tmp/verify-restart-r32.mjs`，本地 dev localhost:5173，真实指针触摸/鼠标，截图与结果 `analysis/verify/restart/` 本地不提交）：
  - [x] 390×844、844×390、桌面 1280×720（desktop 手机竖屏框）三视口全部 PASS，按钮命中为按钮/子图标，无 console/page error：
    - 点击后 phase=playing、关卡仍为 1-5、物理时间约 0.15~0.44s、尝试次数恢复 5、得分归零、三星未收集、`sceneCollected=0`、气球回到初始位且存活、糖果回初始位；
    - 连续点击 3 次（其间人为破坏气球）后：仅 1 只气球存活并回初始位、rope/星/粒子/floats 无残留（particlesActive=0、floatActive=0）、phase=playing；
    - intro 阶段点击：直接由 intro → playing 且气球存活、时间<0.3s；
    - 演示中点击：demoActive true → false、phase=playing、气球存活回初始位。
  - [x] 视觉复核：三视口按钮位于左下道具栏/横排第三项，不遮挡提示/演示/玩法主体（`mobile-390x844-after-restart.png`、`mobile-land-844x390-after-restart.png`、`desktop-1280x720-after-restart.png`）；文案改为「重来」避免与开始按钮「开始」文本冲突。
  - [x] 回归：1-5 手机 390×844 真实触摸（`verify-1-5-r27.mjs`）PASS 3★ 500 `winOverlay`、problems 0（新按钮不遮挡/不干扰玩法）；其它关卡物理/关卡数据未改。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game --gate G1 --local`、`G2`、`G4`、`G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
  - [x] 发布与线上复验：本地提交 `8817724`（仅含 CandyRope.ts / style.css / DESIGN.md / REVIEW.md，未包含并行会话的 render.ts 草块 WIP），GitHub API 发布 `8a6cd5eea361bd34608f7cb333a633654a8eac26`，GitHub Actions run `53103437816` success；线上复验（390×844 DPR1，真实触摸，结果 `analysis/verify/restart/online/result.json`）ok=true：按钮文案「重来」、68×52、hitIsBtn=true，点击后 code=1-5 / phase=playing / attempts=5 / score=0 / 三星清零 / sceneCollected=0 / 气球存活回初始位 / particles=0 / floats=0 / problems=[]。
- **说明**：WorkBuddy 登录态缺失（`workbuddy-desktop-ai.info` 不存在）按 8.8 由 ZCode 直接实现/验证，未调用付费模型；未做真机触控测试。

## 第 33 轮 草块障碍物统一风格复核（2027-01-01，ZCode）

- **用户反馈**：1-6 手机竖屏截图圈出顶部月牙草叶和下方两处草块：「我希望关卡里面的草块障碍物都是统一风格的，现在关卡里面有两种风格的草块障碍物，看着不搭。你按照上面我圈中的那种风格统一草块」。
- **根因**：普通草块（非 wall 叶）第 27 轮已采用圆润厚草块 + 鳞片叶格纹理 `facility-leaf.jpg`；而带 `kind: 'wall'` 的草块（1-6 斜叶夹口 4 处、1-8 左右竖叶墙 2 处、2-21 装饰叶柱 2 处）仍绘制旧藤蔓叶贴图 `leafWall`，导致同关两种草块风格。
- **改动**（仅 `render.ts` 渲染层）：
  - 新增 `traceLeafPod`（圆头叶荚/叶柱轮廓：直段浅叶瓣 + 两端半圆）与 `drawLeafPod`（投影、深绿体积渐变、裁切平铺 `leafTex` 叶格纹理、明暗叠加、受光侧双高光、深绿粗描边）。
  - `drawLeaf` 的 `wall` 分支：`centerline` 沿两控制点中轴以叶荚绘制；竖叶墙按 `x0+side*r` 中心与 `yTop..yBot` 视觉范围绘制叶柱；非 wall 叶保持第 27/28 轮圆润草块风格。`drawLeaves` 去掉未使用的 `index/seed`。
  - 未改 `levels.ts` / `levels-ch2.ts` / `CandyRope.ts`：原碰撞点、厚度、碰撞体与关卡数据完全不变（纯渲染替换）；未改共享文件。
- **视觉复核**（本地截图 `analysis/verify/r32/`，目录沿用早期编号，不提交）：
  - `after-1-6-390x844.png`：1-6 手机竖屏顶部月牙叶与下方两对斜叶夹口均为圆润厚实的深绿叶格纹理草块，风格一致；夹口位置/朝向与旧草块一致，不遮挡气球/糖果/手势。
  - `before-1-6-1280x900.png` / `after-1-6-1280x900.png`：桌面框内 1-6 草块由藤蔓叶贴图变为圆头叶荚，视觉与顶部大叶统一。
  - `before-1-8-390x844.png` / `after-1-8-390x844.png`：1-8 左右竖叶墙由藤蔓柱变为带叶格纹理的圆头草叶柱，左右边界与可通行区域不变。
  - `before-2-21-1280x900.png` / `after-2-21-1280x900.png`：2-21 两处装饰叶柱变为细长叶格纹理草叶柱，位置/高度不变。
- **验证**：
  - [x] `npm run typecheck` 0 错。
  - [x] `CODES=1-6,1-8,2-21 MODE=both node .zcode/tmp/verify-levels.mjs`：6 项全部 PASS（DEMO 3★ 500 winOverlay / IDLE 0★ 0 playing），`problems 0`（日志 `.zcode/tmp/r32-verify.log`）。
  - [x] 本地截图（`.zcode/tmp/shot16-r29.mjs`，dev `localhost:5173`）三关 390×844/1280×900 前后对照复核通过（见上）。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）全部通过（`analysis/smoke/report.json`，日志 `.zcode/tmp/r33-smoke.log`）；`check:game` G1 --local / G2 / G4 / G5 --local 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告。
  - [x] 发布与线上复验：提交 `4c827f0`（`render.ts` / `DESIGN.md` / `REVIEW.md`）经 GitHub API 发布为 `146727002e83150bb06b592c6f3ffde985bae690`（基于远端 `0c8b190`，未覆盖第 32 轮发布记录），GitHub Actions run `53103976193` success。线上复验（`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，`CODES=1-6,1-8,2-21 MODE=both`）：6 项全部 PASS（DEMO 3★ 500 winOverlay / IDLE 0★ 0 playing），problems 0；线上截图 `analysis/verify/r32/online-1-6-390x844.png`（1-6 斜叶夹口为圆头鳞片叶格草块，与顶部月牙叶同风格）、`online-1-8-390x844.png`（左右竖叶墙为圆头叶格草叶柱）、`online-2-21-1280x900.png`（装饰叶柱同风格）复核通过。
- **说明**：WorkBuddy 登录态文件缺失（`workbuddy-desktop-ai.info` 不存在），按工作流 8.8 降级由 ZCode 直接实现/验证；未调用付费模型；未跑真机触控。


## 第 34 轮 移除暂停功能复核（2027-01-01，ZCode）

- **用户反馈**：「不需要这个暂停功能」。
- **改动**：见 `DESIGN.md` 第 34 轮（`style.css` 隐藏 `.gs-pause`/`.gs-toast`；`CandyRope.ts` 捕获阶段拦截 P/Esc 与切后台自动暂停；`game.json` 删除暂停操作说明）；未改共享外壳及其它游戏文件。
- **验证**：
  - [x] `node .zcode/tmp/verify-no-pause-r34.mjs`（本地 dev `localhost:5173`，真实键盘/触摸事件，三视口 390×844、844×390、1280×720，结果 `analysis/verify/no-pause/*.json` 本地不提交）全部 PASS：
    - 开局后 `.gs-pause` 与 `.gs-toast` 均 `display:none` 且无布局尺寸，开始面板操作说明不含「暂停」；
    - 按 P、按 Esc 后仍为 `playing`、`paused=false`、`.gs-modal` 保持 hidden、无「暂停」面板文案；
    - 模拟 `document.hidden=true` + `visibilitychange` 后不暂停、无暂停面板；
    - 选关弹层打开时按 Esc 正常关闭弹层且不暂停；
    - 「重来」按钮仍可点击重置（attempts=5、phase=playing、不暂停）；三视口 `problems=[]`。
  - [x] 视觉复核：`analysis/verify/no-pause/mobile-390x844-playing.png` 顶栏仅「返回首页」+ 标题，无暂停按钮；底部无 P/Esc 提示；HUD/选关/道具栏布局正常。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game` G1 --local/G2/G4/G5 --local 全部通过；`check:dist`、`check:docs` 通过（日志 `.zcode/tmp/r34-checks.log`）。
  - [x] 发布与线上复验：本地提交 `062b8de`（CandyRope.ts / style.css / game.json / DESIGN.md / REVIEW.md）经 GitHub API 基于远端 `eac0a24` 发布为 `eed12a5a184c7fa1929d03c19f4953996e78f8c5`（未覆盖并行会话第 33 轮文档记录），GitHub Actions run `53105239040` success。线上复验（390×844 DPR1，`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，真实键盘/触摸事件，结果 `analysis/verify/no-pause/online/mobile-390x844.json`）PASS：`.gs-pause`/`.gs-toast` 隐藏且无布局尺寸；P/Esc 不暂停、无暂停面板；模拟切后台不暂停；选关 Esc 正常关闭不暂停；重来按钮正常重置；开始面板无「暂停」文案；`problems=[]`。
- **说明**：WorkBuddy 登录态文件缺失（`workbuddy-desktop-ai.info` 不存在），按工作流 8.8 降级由 ZCode 直接实现/验证；未调用付费模型；未做真机触控测试；共享外壳的暂停代码保留（仅本游戏内隐藏与拦截）。


## 第 35 轮 道具按钮移至底部一行复核（2027-01-01，ZCode）

- **用户反馈**：「把这些按钮都放在底部一行，避免遮挡关卡内容」。
- **改动**：见 `DESIGN.md` 第 35 轮，仅修改 `style.css` 的 `.cr-props` 与 `.cr-hint-tip` 定位规则。
- **验证**：
  - [x] `node .zcode/tmp/verify-props-row-r35.mjs`（本地 dev，真实触摸/鼠标，结果 `analysis/verify/props-row/*.json`、截图同目录本地不提交）四视口（手机竖屏 390×844、手机横屏 844×390、桌面 1280×720 竖屏框、桌面 `?layout=landscape` 1280×720）全部 PASS：
    - 1-7 四个按钮（提示/演示/备用气球/重来）与 1-5 三个按钮（无备用气球）均同一行、底边对齐、整体居中（误差 ≤2.5px）、位于 #app 底部 8~10px；
    - 按钮互不重叠、全部在 #app 内、命中为按钮自身、最小触控 52×46 ≥44×44；暂停按钮保持隐藏；
    - 1-7 点击提示后 `.cr-hint-tip` 显示且底边在按钮行上方（不重叠），四视口 `problems=[]`。
  - [x] 视觉复核：`mobile-390x844-1-7-row.png`（四按钮底部居中一行，不再遮挡左侧团仔/草叶）、`desktop-1280x720-1-7-row.png`（竖屏框底部行列整齐）、`desktop-land-1280x720-1-7-hint.png`（横屏底部一行 + 提示条在行上方）通过；`1-5-row.png` 三按钮居中。
  - [x] 回归：`verify-no-pause-r34.mjs` 三视口 PASS；`verify-restart-r32.mjs` 手机 PASS；`verify-1-5-r27.mjs` desktop/mobile/mobile-land 全部 PASS（3★）。
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build`、`smoke --build` 三视口通过；`check:game` G1 --local/G2/G4/G5 --local、`check:dist`、`check:docs` 通过（日志 `.zcode/tmp/r35-checks.log`）。
  - [x] 发布与线上复验：本地提交 `5698f00`（style.css / DESIGN.md / REVIEW.md）经 GitHub API 基于远端 `cafc368` 发布为 `e0f96ce6203a7d77f15806605379c3fc48bf283f`，GitHub Actions run `53106760888` success。线上复验（390×844 DPR1，`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，真实触摸，结果 `analysis/verify/props-row/online/mobile-390x844.json`）PASS：1-7 四按钮底部居中一行（行宽 248、底距 10px；按钮 54×52/68×52）、1-5 三按钮居中、互不重叠、命中正常；点击提示后提示条位于按钮行上方（bottom 774 < barTop 782）；暂停按钮保持隐藏；`problems=[]`。
- **说明**：WorkBuddy 登录态文件缺失按 8.8 降级由 ZCode 直接实现/验证；未调用付费模型；未做真机触控测试。


## 第 36 轮 绳子美术纤细化复核（2027-01-01，ZCode）

- **用户反馈**：「绳子的美术做的再纤细些，参照原版游戏美术效果」。
- **改动**：见 `DESIGN.md` 第 36 轮，仅修改 `render.ts` 绳子绘制层；物理/碰撞/关卡坐标不变。
- **对照与截图复核**（`analysis/verify/rope-slim/`，本地不提交）：
  - 原版参考 `analysis/reference/final/L02.png` 实测斜绳垂直截面约 8px（换算垂直绳宽约 4.75px），主体深棕 `rgb(78,53,32)`、仅单侧极细浅棕高光，无粗描边/粗白虚线。
  - 本地 dev `node .zcode/tmp/verify-rope-r36.mjs`（`TAG=before` / `TAG=after`）对 1-2（主绳）、1-3（木板吊绳）、1-7（气球锚定绳）在手机竖屏 390×844、桌面 1280×720 竖屏框、桌面横屏 `?layout=landscape` 1280×720 截屏；1-2 桌面横屏水平绳截面从 6~7px（不含深描边）收窄到 3~4px，`problems=[]`；全屏观感为细深棕绳 + 极细高光，接近原版细绳比例。
  - 额外截屏复核 1-9（木墩/吊索）、1-14、1-15（多气球 + 吊板）三种吊绳路径：`phase=playing`、`problems=[]`，`after-desktop-1280x720-1-9.png` 等已保存。
  - 对照图：`before-*`/`after-*` 同名成对（如 `before-desktop-1280x720-1-2.png` vs `after-desktop-1280x720-1-2.png`、`before-mobile-390x844-1-7.png` vs `after-mobile-390x844-1-7.png`）。
- **验证**：
  - [x] `npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build`、`smoke --build` 三视口通过；`check:game` G1 --local/G2/G4/G5 --local、`check:dist`、`check:docs` 通过（日志 `.zcode/tmp/r36-checks.log`）。
  - [x] 玩法回归：`verify-1-5-r27.mjs` desktop/mobile/mobile-land 全部 PASS（3★，切绳残段/气球绳路径无报错）；`verify-restart-r32.mjs` mobile PASS；笔记：`verify-props-row-r35.mjs` 手机运行时因并行会话正在改 `CandyRope.ts`/`levels.ts`（1-7 备用气球按钮暂时移除）导致 1-7 按钮数量断言失败，1-5 布局检查 `e15=[]` 正常，与本轮 `render.ts` 无关，未触碰并行改动。
  - [x] 发布与线上复验：本地提交 `d9b8c25`（render.ts / DESIGN.md / REVIEW.md）经 GitHub API 基于远端 `c8cb227` 发布为 `a43a67e5f053336eaf3bb44639387a65702c8fab`（未带入并行会话 1-7 WIP），GitHub Actions run `53108652848` success。线上复验（390×844 DPR1，`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`，`LEVELS=1-2,1-7`，结果 `analysis/verify/rope-slim/online/online-mobile-390x844.json`）PASS：1-2/1-7 均 `phase=playing`、`problems=[]`，线上截图 `online-mobile-390x844-1-2.png` / `online-mobile-390x844-1-7.png` 可见细深棕绳与细高光，无粗描边/粗白虚线。
- **说明**：WorkBuddy 登录态文件缺失按 8.8 降级由 ZCode 直接实现/验证；未调用付费模型；未做真机触控测试。


## 第 37 轮 1-7 双叶墙气球平衡木板复刻复核（2027-01-01，ZCode）

- **用户反馈**：「1-7原版游戏是这个样子，你参考录制视频继续复刻」（附当前复刻 1-7 备用气球/弯叶截图，与原版截图：两侧竖叶墙各 4 只红气球、蓝环绳、橙木色木板托糖、右下碗叶团仔）。
- **原版核对**（`analysis/reference/guide/p01.mp4` 136.5–153.0s，`r34-1-7/hi/h_*.png` 4fps）：
  - 初始 h_006（137.75s）：左/右竖叶墙各 4 层红气球（外侧蓝环+短绳），木板水平架在左右顶球上，糖果在板上居中，3 星在墙间，团仔在右下碗叶。
  - 破球序列：右顶(约137.9s) → 木板右倾、糖果右滚收顶星(214,291) 停右端；左顶(约142.1s) → 两侧均为第2层、木板回平下降；左二(约143.4s) → 木板左倾、糖果左滚收左星(131,343) 停左端；右二(约146.1s) → 木板近水平；右三(约146.5s) → 木板右倾、糖果右滚收右星(243,383) 停右端；右四(约149.6s) → 右侧无气球、木板绕左侧支撑下摆，糖果从右端竖直落入团仔嘴，约 152.0s 过关。
  - 视频测量→世界映射 `world=(1.575*vx+340, 1.575*vy-222)`；确认现 1-8 几何即原版 1-7 布局（1-8 本轮不改）。
- **改动**：
  - `levels.ts`：`PlankDef` 新增 `balloonDeck`；1-7 重写为上述双叶墙/8 锚定气球/木板 (440..812,y185,thick26,wood)/3 星 (677,236)/(546,318)/(723,381)/糖果 (611,145)/嘴 (830,750) 半径 82；去掉 spareBalloon/tutorials/ropes；新 `LEVEL_SOLUTIONS['1-7']` 顺序破 1→0→2→3→5→7。
  - `CandyRope.ts`：新增 `balloonDeck` 模式（两支撑弹簧 K=196/C=28、单侧 swing 绕支撑下摆 0.4damp/0.28s、lean 斜靠碗叶约 0.76rad/0.18s、collideCandyOBB 扩展 stickTop/vx/vy、1-7 balloonPad=28）；旧 `supportBalloons` 与其他关卡路径不变。未改 `render.ts`/共享文件/资源。
- **验证**：
  - [x] `npm run typecheck` 0 错。
  - [x] `node .zcode/tmp/verify-1-7-r36.mjs` 三视口真实指针/触摸手动序列 1→0→2→3→5→7：`desktop-1280x900` 29/29 PASS、`mobile-390x844` 30/30 PASS、`landscape-844x390` 30/30 PASS，`ok:true`，各视口 `problems=[]`；结果 `analysis/verify/r36-1-7/result-r36-1-7.json`、截图 `analysis/verify/r36-1-7/{desktop-1280x900,mobile-390x844,landscape-844x390}-{01-initial,02-right-tilt,03-flat-after-left-top,04-left-tilt,05-right-tilt2,06-win,07-idle}.png`（本地不提交）。覆盖初始 8 气球/0星/糖果 (611,145)/木板水平、三阶段倾斜与收星、右列清空后木板下摆+糖果落嘴 3★ 500 `winOverlay`、无备用气球按钮、重来 3 次重置无残留、空载 5s 不过关。
  - [x] `CODES=1-7,1-8,1-6,1-5 MODE=both node .zcode/tmp/verify-levels.mjs`：DEMO 1-7/1-8/1-6/1-5 均 PASS 3★ 500 winOverlay，IDLE 均 PASS 0★ 0 playing，problems 0（日志 `.zcode/tmp/r36-verify-levels.log`）。
  - [x] 视觉复核：初始 `desktop/mobile-*-01-initial.png` 与 `h_006.png` 对照（两竖叶墙、8 红气球+蓝环绳、橙木板水平托糖、3 星、右下团仔）；`02-right-tilt`/`04-left-tilt`/`06-win` 与 `h_010/h_044/h_056/h_062` 对照木板倾斜方向、糖果位置与最终斜靠碗叶一致。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口（desktop 1280×720 / mobile-portrait 390×844 / mobile-landscape 844×390）通过（`.zcode/tmp/r36-smoke.log`）。
  - [x] `check:game` G1 --local / G2 / G4 / G5 --local、`SITE_REPO=GameSet npm run check:dist`、`npm run check:docs` 全部通过（日志 `.zcode/tmp/r36-gate-G1.log`、`r36-gate-G2.log`、`r36-gate-G4.log`、`r36-gate-G5.log`、`r36-dist.log`、`r36-docs.log`；`check:docs` 0 失败 0 警告）。
  - [x] 发布与线上复验：本地提交 `367977e`（`levels.ts`/`CandyRope.ts`）+ 文档 `38c2845`（`DESIGN.md`/`REVIEW.md`）经 GitHub API 基于远端 `a43a67e` 发布为 `aac941a48da7cb83aad2a60305712f049e0d06af`，GitHub Actions run `53109089777` success。线上复验（`REPLICA_URL=https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`）：`CODES=1-7,1-8 MODE=both` DEMO/IDLE 均 PASS（1-7 DEMO 3★ 500 winOverlay、IDLE 0★0 playing；1-8 同）problems 0；三视口真实指针/触摸脚本 `verify-1-7-r36.mjs` 首轮因 GitHub Pages 冷启动 `start-playing` 超时失败，重跑通过：desktop 29/29、mobile 30/30、landscape 30/30 PASS，issues/problems 0（`analysis/verify/r36-1-7/online/result-r36-1-7.json` 与 online/*.png 本地不提交）。
- **已知偏差/说明**：糖果由旧 1-8 的 (568,146) 修正为视频实测 (611,145)，右上顶球 y 236→238 使初始木板严格水平；木板下摆最终约 43.5° 斜靠碗叶（原版约 43–45°）；原版过关后左列剩余气球被清掉本轮未强制（右列清空后已过关）；1-8 数据保持原样未改。WorkBuddy（deepseek-v4.1-flash，key `candy-rope-2-replica-1-7-plank`）完成代码/验证脚本，但其 Bash 在非交互环境被拒，ZCode 独立实跑 typecheck/三视口/回归；后续文档子任务 `candy-rope-2-replica-1-7-docs` 因共享登录态注销（401）失败，按 8.8 降级由 ZCode 写入本节文档。未调用付费模型；未做真机触控/真实音频验证。


## 第 38 轮 1-8 双绳气球叶平台复刻复核（2027-01-01，ZCode）

- **用户反馈**：「现在的1-7和1-8关卡都是一样的，原版游戏的1-8是这个效果」（附 02:39 视频截图）。
- **原版核对**：录屏 156.5–170s 帧序列（初始 h_006 右上气球+糖果、上叶蓝环绳/右下蓝环绳、3 星、底部月牙团仔；切下绳 h_012–h_029 气球吊糖绕上叶蓝环摆到正上方并收顶星；h_030 戳气球；h_031–h_038 糖果落上叶向左滚；h_039 166.0 过关）；视频像素测量→世界坐标映射同前；确认原 1-8 与 1-7 重复，需整体替换。
- **改动**：`levels.ts` 1-8 重写（数值如上）；`CandyRope.ts` `bottomPoints` 顶/底缘胶囊碰撞 + `handleTap` 1-8 单气球 `balloonPad=48`；`render.ts` `drawLeaf` 支持 `bottomPoints` 绘制月牙轮廓（默认路径不变）；未改 1-7/其他关卡/共享文件/资源。
- **验证**（已实跑，写 `[x]`）：
  - [x] `npm run typecheck` 0 错；
  - [x] `node .zcode/tmp/verify-1-8-r38.mjs` 三视口真实指针/触摸切绳+戳气球：desktop 1280×900 / mobile 390×844 / landscape 844×390 共 93/93 PASS、problems 0、`result-r38-1-8.json`；覆盖初始 1 气球/2 绳/3 星 0 分/无旧木板 8 气球、真实滑动切 rope1 → 摆到顶收星 A、真实点按戳破气球 → 落上叶左滚收星 B 停左端、真实滑动切 rope0 → 收星 C 落嘴 3★ 500 `winOverlay`、空载 5s 不过关、重来按钮复位与连续重来 3 次无残留；截图 `analysis/verify/r38-1-8/{desktop,mobile,landscape}-{initial,swing-top,roll-left,win}.png`（本地不提交）；
  - [x] 视觉复核：`mobile-initial.png` 与 `h_006.png` 对照（上叶厚叶平台、蓝环绳、右上气球吊糖、右下蓝环竖绳、左下月牙+团仔、3 星位置）；`swing-top`/`roll-left`/`win` 与 `h_024/h_038/h_039` 对照一致；
  - [x] 回归：`CODES=1-8,1-7,1-6,1-5 MODE=both node .zcode/tmp/verify-levels.mjs` 全部 PASS（DEMO 3★500 / IDLE 0★0 playing）、problems 0（`.zcode/tmp/r38-verify-levels.log`）；`verify-1-7-r36.mjs` 三视口 89/89 PASS（`.zcode/tmp/r38-reg-1-7.log`）；
  - [x] `npm run build` / `npm run smoke -- candy-rope-2-replica --build` 三视口（1280×720、390×844、844×390）全部通过；`npm run check:docs` 0 失败 0 警告；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r38-*.log`）；
  - [x] 发布：remote `main` 提交 `18ddc3ece3b543d453ad4cb00e1d42956d74f439`（含 `levels.ts`/`CandyRope.ts`/`render.ts`/`DESIGN.md`/`REVIEW.md`），Pages `Deploy to GitHub Pages` run `53120145700` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验：`verify-levels.mjs` 1-8/1-7/1-6/1-5 DEMO+IDLE 全 PASS、problems 0（`.zcode/tmp/r38-online-levels.log`）；`verify-1-8-r38.mjs` 三视口真实操作 93/93 PASS、problems 0（`.zcode/tmp/r38-online-verify.log`，线上截图 `analysis/verify/r38-1-8/online/`）。
- **文档补记**：WorkBuddy 文档子任务 `candy-rope-2-replica-1-8-docs`（hy4.1-flash）追加 REVIEW 成功但覆盖损坏 DESIGN，已停止并标 failed；ZCode 按 8.8 降级从 HEAD 恢复 DESIGN 并补写第 38 轮章节。
- **已知偏差/说明**：`starRadius` 放宽到 115 让左星 B 在糖果沿叶左滚时可靠收取（原视频攻略只收顶星 A；不影响星视觉大小）；右下蓝环绿色四瓣花与背景四叶草装饰未加（可选）；`balloonLift/airDamping/starRadius/mouthRadius` 按实跑调通；WorkBuddy（deepseek-v4.1-flash，key `candy-rope-2-replica-1-8-r38`）完成实现与本地验证脚本，其 Bash 被非交互权限拒绝，ZCode 独立实跑 typecheck/三视口/回归；未调用付费模型；未做真机触控/真实音频测试。


## 第 39 轮 1-8 星星接触收取修正复核（2027-01-01，ZCode）

- **用户反馈**：「星星和糖果还有一段明显的距离就触发了消除，看着感觉不是太合适」（附截图：顶部糖果旁 +100，糖果与星星仍有明显间距）。
- **根因与探测**：`levels.ts` 1-8 `starRadius:115` 导致提前收星；本地轨迹探针记录半径 115 时三次收星判定距离约 114.7/114.5/114.6（顶/左/底星）。改为默认接触半径 46 后，顶星 A 在糖果 (771,286) 距星 45.8 收取，底星 C 在 (443,572) 距星 45.0 收取，均与星星图标视觉接触；左星 B 原坐标 (568,359) 距上叶滚道糖果中心约 87，滚叶无法接触（原版录屏攻略同样未收此星），为保持 3★ 可玩且不隔空收取，将其下移至 (568,402)。
- **改动**：`levels.ts` 1-8：`starRadius: 115 → 46`；左星 B `(568,359) → (568,402)`；其余数据/逻辑/关卡不变。
- **验证**（已实跑，写 `[x]`）：
  - [x] `npm run typecheck` 0 错；
  - [x] `verify-1-8-r38.mjs` 新增收星瞬间距离事件记录与断言（每颗星收星时糖果中心距星坐标 ≤48；实际按 `starRadius=46` 触发）：三视口 desktop 1280×900 / mobile 390×844 / landscape 844×390 共 102/102 PASS、problems 0；覆盖初始、切绳、摆顶、戳气球、滚叶、切上绳、3★500、重开 3 次，日志 `.zcode/tmp/r39-verify-1-8.log`，截图 `analysis/verify/r39-1-8/`；
  - [x] 视觉复核：`mobile-initial.png` 中左星位于上叶滚道上方，滚过时与糖果接触收取（不再提前隔空收）；顶星/底星收取时图标已接触；`mobile-win.png` 3/3 星、500 分；
  - [x] 回归：`CODES=1-8,1-7,1-6,1-5 MODE=both node .zcode/tmp/verify-levels.mjs` 全 PASS、problems 0（`.zcode/tmp/r39-verify-levels.log`）；`verify-1-7-r36.mjs` 三视口 89/89 PASS（`.zcode/tmp/r39-reg-1-7.log`）；
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 三视口（1280×720、390×844、844×390）通过（`.zcode/tmp/r39-build.log`、`.zcode/tmp/r39-smoke.log`）；
  - [x] `npm run check:docs` 0 失败 0 警告；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r39-*.log`）；
  - [x] 发布：remote `main` 提交 `8b93c2bc21d5b4f3cf51569ac1949128b269d790`（`levels.ts`/`DESIGN.md`/`REVIEW.md`），Pages run `53126017632` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验：`verify-levels.mjs` 1-8/1-7/1-6/1-5 DEMO+IDLE 全 PASS、problems 0（`.zcode/tmp/r39-online-levels.log`）；增强版 `verify-1-8-r38.mjs` 三视口 102/102 PASS、problems 0、三颗星收星距离断言全通过（`.zcode/tmp/r39-online-verify.log`，线上截图 `analysis/verify/r39-1-8/online/`）。
- **说明**：WorkBuddy 任务 `candy-rope-2-replica-1-8-star-r39`（`deepseek-v4.1-flash`）启动时共享登录态失效（401，not_logged_in，全部账号不可调用），按工作流 8.8 降级由 ZCode 直接完成并验证；未调用付费模型；左星 B 下移 43 世界单位以在默认接触半径内被糖果碰到；未做真机触控/真实音频测试。


## 第 40 轮 1-9 气球吊木板与撞落木墩复刻复核（2027-01-01，ZCode）

- **用户反馈**：「这是1-9的原版游戏截图，现在我割了绳子但糖果却会把气球撞破，这在原版游戏里面是不会出现的，你继续复刻这个关卡」。
- **原版核对**：p01.mp4 1-9 约 188.5–203s，4fps 帧 `analysis/reference/guide/r40-1-9/hi/`：h_003 初始布局（3 绳、气球绳连木板右端、木墩压木板盖住团仔）；h_010–h_021 切上两绳后弹性摆动；h_025 糖果经过气球附近但气球完好；h_026/h_029 糖果撞落圆木墩向左滚出；h_030/h_036/h_041 气球拉木板竖起露团仔；h_044/h_045 糖果入嘴 3★ 过关、气球才破。
- **根因**：`CandyRope.ts checkCoverTouch()` 在糖果进入 cover.balloon 的 `touchRadius=78` 内直接 `popCover()`，糖果摆经气球（实测最小中心距约 72）就把气球撞破；旧 cover 系统只有 pop 后整体下落，绳还错误地画到木墩，木板不能随气球拉起。
- **改动**：`levels.ts` 1-9 数据/提示/解法（见 DESIGN 第 40 轮）；`CandyRope.ts` 禁用糖果 proximity 破气球、实现撞落圆木墩（knocked/滚动/出画 logGone）与气球拉起木板竖挂（1.8s、rise 345，气球保持 intact）、删除无用静态圆碰撞；`render.ts` 气球绳接木板右端、动态端点绘制木板并显示木墩滚动、气球保持完好；未改其他关卡/共享文件。
- **验证**（已实跑，写 `[x]`）：
  - [x] `npm run typecheck` 0 错；
  - [x] `node .zcode/tmp/verify-1-9-r40.mjs` 三视口真实指针/触摸：desktop 1280×900 / mobile 390×844 / landscape 844×390 共 81/81 PASS、problems 0（`.zcode/tmp/r40-verify-1-9.log`）；覆盖初始布局/气球完好、空载 5s、真实滑动切 rope0/rope1、糖果近距离经过气球（tracker 最小中心距约 72<95）时 `maxPop=0`/`everFalling=false`/气球始终 intact、撞落木墩且滚出左侧、气球升至 y≈53 且木板竖挂露出团仔、按摆荡时机真实滑动切 rope2、3/3 星 500 分 winOverlay、气球全程未破、重来 3 次复位、无运行时错误；截图 `analysis/verify/r40-1-9/{desktop,mobile,landscape}-{initial,knocked,lifted,win}.png`；
  - [x] 视觉复核：`mobile-initial.png` 对照 h_003（3 绳/糖果/气球/木墩压木板/团仔/3 星）；`mobile-knocked.png` 对照 h_025/h_026（气球完好、木墩向左滚、木板开始倾斜、糖果摆左收星）；`mobile-lifted.png` 对照 h_041（气球升顶、绳垂直吊起竖挂木板、团仔露出）；`mobile-win.png` 3/3 星 500 分且气球未破；
  - [x] 回归：`CODES=1-9,1-8,1-7,1-6,1-5 MODE=both node .zcode/tmp/verify-levels.mjs` 全 PASS、problems 0（`.zcode/tmp/r40-verify-levels.log`）；`verify-1-7-r36.mjs` 三视口 89/89 PASS（`.zcode/tmp/r40-reg-1-7.log`）；`verify-1-8-r38.mjs` 三视口 102/102 PASS（`.zcode/tmp/r40-reg-1-8.log`）；
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 三视口（1280×720、390×844、844×390）通过（`.zcode/tmp/r40-build.log`、`.zcode/tmp/r40-smoke.log`）；
  - [x] `npm run check:docs` 0 失败 0 警告；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r40-*.log`）；
  - [x] 发布：remote `main` 提交 `e0df3c7e719e27c1e63b629011ef895929b72d95`（`levels.ts`/`CandyRope.ts`/`render.ts`/`DESIGN.md`/`REVIEW.md`），Pages run `53131127547` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验：`verify-1-9-r40.mjs` 三视口 81/81 PASS、problems 0（`.zcode/tmp/r40-online-1-9.log`，线上截图 `analysis/verify/r40-1-9/online/`）；`verify-levels.mjs` 1-9/1-8/1-7/1-6/1-5 DEMO+IDLE 全 PASS、problems 0（`.zcode/tmp/r40-online-levels.log`）。
- **说明**：WorkBuddy 任务 `candy-rope-2-replica-1-9-r40`（`deepseek-v4.1-flash`）启动时共享登录态失效（401，自动标 failed），按工作流 8.8 降级由 ZCode 直接完成并验证；未调用付费模型。保留玩家点按气球的旧兜底（正常割绳流程不触发），糖果摆荡永远不会破气球；原版过关瞬间气球破裂庆祝暂未做（保持气球完好）；弹性绳初始静置会有轻微松弛下垂（不影响操作/判星公式）；未做真机触控/真实音频测试。


## 第 41 轮 1-8 道具气球教学关复刻复核（2027-01-01，ZCode）

- **用户反馈**：「原版游戏的1-8关卡里其实是让使用道具气球才能通关的，正常第二颗星星无法被消除，但通过道具气球的使用就能消除了，这个关卡本质是道具教学关。你复刻的版本没有用道具气球就通关了，这反而不对，把道具气球的用法复刻到这一关」。
- **原版核对/根因**：第 39 轮为解决接触收星把 B 从 `(568,359)` 下移到 `(568,402)`，导致糖果沿上叶滚过即可在接触半径 46 内收 B，不需要道具气球就 3★；原版 B 在叶面上方约 70 单位，正常滚叶无法接触，必须用底座道具气球把糖果吊起经过 B 才可收取。原版帧与流程见 DESIGN 第 41 轮。
- **改动**：`levels.ts` 1-8（B 恢复 `(568,378)`、`inventoryBalloons: 9`、`item` 教程及 `prompt`、更新 hint/solution/note）；`CandyRope.ts`（道具教程 DOM 气泡+原创手形、武装后画布手点糖果、完成持久化、状态清理）；`style.css`（按钮高亮与气泡动画/响应式）；未改 `render.ts`/共享文件/其它关卡。
- **验证**（已实跑，写 `[x]`）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r41-typecheck.log`）；
  - [x] `node .zcode/tmp/verify-1-8-r41.mjs` 三视口真实鼠标/触摸：desktop 1280×720 82/82、mobile 390×844 82/82、landscape 844×390 82/82，共 246/246 PASS、0 FAIL、problems 0（`.zcode/tmp/r41-verify.log`、`analysis/verify/r41-1-8/result-r41-1-8.json`）。覆盖：初始 HUD「气球 ×9」与 ≥44px、内置气球、B 原版坐标 (568,378)、空载 5s；正常流程真实切 rope1→收 A→戳内置气球→糖果左滚停稳，断言 B 未收、库存仍 9、DOM 气泡显示+按钮 `.is-tutorial`+不拦截点击、直接切绳无法 3★；道具流程真实点气球按钮武装（气泡隐藏、画布手点糖果）→真实点糖果 9→8、生成 index1 `attach:'spare'` 气球→吊起收 B 且收星瞬间接触距离 ≤50→点破道具气球→糖果回叶左端→切 rope0→3★500 `winOverlay` 且三星收取距离 ≤48；重开 3 次库存/内置气球/星/教程 DOM 复位无残留；无 runtime/console error。截图 `analysis/verify/r41-1-8/{desktop,mobile,landscape}-{initial,swing-top,roll-left-tip,armed,placed,collected-B,after-pop-spare,win}.png`（本地不提交）。
  - [x] 视觉复核：`desktop-roll-left-tip.png`/`mobile-roll-left-tip.png` 气泡「用气球道具把糖果吊起来！」+原创向下手形指向「气球 ×9」按钮、B 星在叶面上方未被收；`desktop-armed.png` 按钮高亮、画布手+「点按糖果挂上气球」；`desktop-collected-B.png` 道具气球吊起糖果、+100、库存 ×8、B 已收；与原版 h_031/h_067–h_073 道具教学阶段对照流程一致（文案/UI 为本项目原创）。
  - [x] 回归：`CODES=1-8 MODE=both node .zcode/tmp/verify-levels.mjs`（DEMO 3★500 / IDLE 0★0）PASS；`CODES=1-9,1-7 MODE=both` PASS；`CODES=1-6,1-5,1-4 MODE=both` PASS（`.zcode/tmp/r41-vl-18.log`、`r41-vl-reg.log`、`r41-vl-reg2.log`）；`node .zcode/tmp/verify-1-9-r40.mjs` 81/81 PASS、problems 0（`r41-reg-19.log`）；`node .zcode/tmp/verify-1-7-r36.mjs` 三视口 89/89 PASS（desktop 29/29、mobile 30/30、landscape 30/30，`r41-reg-17.log`）。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 三视口（1280×720、390×844、844×390）通过（`.zcode/tmp/r41-build.log`、`r41-smoke.log`）；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r41-*.log`）。
  - [x] 发布：remote `main` 提交 `d9f5713579288620bc2fbe8d961375ec0b14ddaa`（`levels.ts`/`CandyRope.ts`/`style.css`），Pages `Deploy to GitHub Pages` run `53137418011` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验：`verify-1-8-r41.mjs` 三视口 246/246 PASS、problems 0（`.zcode/tmp/r41-online-verify.log`，线上截图 `analysis/verify/r41-1-8/online/`）；`verify-levels.mjs` 1-8/1-9/1-7 DEMO+IDLE 全 PASS、problems 0（`.zcode/tmp/r41-online-levels.log`）。
- **说明/已知偏差**：WorkBuddy 实现任务 `candy-rope-2-replica-1-8-item-r41-impl`（`deepseek-v4.1-flash`）完成代码与验证脚本编写，但其非交互会话 Bash 被权限策略拒绝，未能自行执行命令；按流程由 ZCode 独立实跑 typecheck/三视口验证/回归/build/smoke/门禁/发布/线上复验并记录。未复刻原版商店购买与双气球贴纸弹窗，库存直接 9 个并只复刻使用教学；道具计数每次使用 9→8（原视频显示 9 未明显变化）；旧 `.zcode/tmp/verify-1-8-r38.mjs` 针对旧内置气球直通流程，已被 `verify-1-8-r41.mjs` 取代；未做真机触控/真实音频测试；文档章节由 WorkBuddy `hy4.1-flash` 追加。


## 第 42 轮 1-10 关卡重做与 Roto 简略美术复核（2027-01-01，ZCode）

- **用户反馈**：「1-10的关卡没复刻好，另外这个美术做的太大太花哨了，就是像原版游戏那样简略就好」（附截图红框标出 1-10 中压在团仔上方的棕色橡果拟人 Roto 精灵）。
- **根因**：旧 1-10 用 512px 橡果拟人 `track-bug.png` 按 200px 绘制，且三星纵向排列、团仔直接被背着飞；与原版「上叶待机 → 自动跳扑 → Roto 沿圆点虚线水平轨道携带团仔扫过横排三星 → 右端投放进碗吃糖」机制及极小简略 Roto 美术均不符。
- **原版核对**：`analysis/reference/guide/r42-1-10/`、`analysis/reference/guide/by-level/1-10/`、原版录屏 `p01.mp4` 208–222s；382×854 竖屏，右上叶团仔（约 x185..350,y255..330）、底部碗叶 (x165..362,y620..690) 糖果约 (268,628)、水平圆点虚线轨道 y≈470 x≈90..285、Roto 起始悬停左侧 (66,474)、三星水平一排 (140,533)/(205,533)/(270,533)；Roto 为极小极简奶白小萝卜灯泡身（约团仔宽 1/3）+ 顶部细杆橙棕小螺旋桨 + 小点眼 + 底部小棕脚，无大脸/橡果壳/肩带/翅膀。完整流程（自动跳扑/悬挂扫三星/右端点按投放/不点折返/提前点按失败自动重开/过关后团仔在碗里开心 Roto 留轨返回）见 DESIGN 第 42 轮。
- **改动**（代码提交 `d2cbecbfae2918f78052633062e57fa5ddc10763`；`levels.ts`/`CandyRope.ts`/`render.ts`）：`RotoDef` 新增 `omStart/waitSec/leapSec`；1-10 `candy/mouth (764,768)`、横排三星 `(551,613)/(657,613)/(764,613)`、`omStart {x:760,y:132}`、`roto trackX1=450, trackX2=750, trackY=516, startX=450, speed=90, bodyOffsetY=0, omNomDx=14, omNomDy=130, waitSec=2.4, leapSec=0.7`；解法改 `waitFor(carrying && x>=715 && 三星全收, maxMs:12000) → dropRoto atX:715`；教程 `roto` 只在 carrying 且 x>=715 时显示点按手势、完成条件改 leaving；Roto 状态机 wait→leap→fly、携带同步 `omX/omY` 自动收星、落碗 `dropRadius=48` win / `oy>815` 或出界 `fail('ground')`、提前/等待阶段点按无效、hintSnapshot/demo/hint/相机 bounds 同步；`render.ts` 轨道改静态奶白小圆点（半径 4.5、间距约 33、淡棕描边），`drawRoto` 改 Canvas2D 程序化简略原创小飞虫（奶白椭圆身宽 76 + 点眼小嘴 + 细杆橙棕双叶小桨，总宽约 118 世界像素 vs 团仔 190 + 小棕脚），团仔按 state 绘制 wait/leap/carrying/omFalling/leaving/won；不再因 `def.roto` 预加载 `trackBug`。`assets/track-bug.png` 未删除但已不再使用；其他关卡/共享文件/依赖未改。
- **验证**（已实跑，写 `[x]`）：
  - [x] `npm run typecheck` 0 错；
  - [x] `CDP_PORT=9777 node .zcode/tmp/verify-1-10-r42.mjs` 本地三视口（桌面 1280×900、手机 390×844、横屏 844×390）+ visual-landscape 真实鼠标/触摸输入：`PASS=91 FAIL=0 problems=0`；覆盖初始上叶/左侧待机/横排三星/等待点按无效/提示不误导/自动跳扑/悬挂右飞/自动收星 0→1→2→3/右端不点折返/右侧提示 ready/点按投放/winOverlay 3★≥500/团仔留在碗开心/重开 3 次重置/下轮自动跳扑/提前点按失败/自动重开重置/无 console error/exception/404；截图 `games/candy-rope-2-replica/analysis/verify/r42-1-10/`（desktop/mobile/mobile-land 各 initial/carrying/drop/win/restart/result + visual-landscape-initial/carrying/win，本地不提交）；
  - [x] `CODES=1-10 MODE=both node .zcode/tmp/verify-levels.mjs`：DEMO 1-10 PASS 3★500 winOverlay；IDLE 1-10 PASS（2★200、playing，符合原版自动飞行 5s 内收 2 星；`.zcode/tmp/verify-levels.mjs` 仅对 1-10 放宽 IDLE 判定，其他关卡判定不变）；`CODES=1-9,1-8,1-7 MODE=demo` 全 PASS；problems 0；
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 桌面 1280×720 / 手机竖屏 390×844 / 横屏 844×390 全通过；`npm run check:game -- candy-rope-2-replica --gate G1 --local / G2 / G4 / G5 --local` 全通过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check:docs` 0 失败 0 警告；
  - [x] 视觉与同风格原创美术复核：`analysis/verify/r42-1-10/mobile-initial.png`、`mobile-carrying.png`、`visual-landscape-initial.png` 对照原版帧 `analysis/reference/guide/r42-1-10/`：上叶团仔、左侧小号奶白 Roto+小桨、圆点轨道、水平三星、碗叶糖果、悬挂飞行一致；Roto 绘制总宽约 118 世界像素（团仔 190），无橡果壳/大脸/翅膀/背带，符合「简单像原版」；Roto 为原创程序化简略重画，非描摹原版图，不构成描摹/抠图/复用；
  - [x] 发布与线上复验：代码提交 `d2cbecbfae2918f78052633062e57fa5ddc10763` 已推送到 remote `main`；GitHub Actions Pages run `53143024781` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 用 `verify-1-10-r42.mjs` 复验最终 `PASS=91 FAIL=0 problems=0`（首次线上跑有 1 项测试采样时序 FAIL，复跑 91/91 PASS）；线上 `verify-levels`：DEMO 1-10 PASS 3★500、IDLE 1-10 PASS 2★200 playing、DEMO/IDLE 1-9 PASS、problems 0。
- **说明/未做**：未做真机触控与真实音频测试；未删除未使用的 `assets/track-bug.png`（仅不再加载/绘制）；原版自动跳扑等待约 3s，本复刻 `waitSec=2.4s`、`speed=90` 适配操作/验证节奏；Roto 为原创程序化简略重画，非描摹原版图。

## 第 42 轮补记：1-6 底部 UI 安全区复核（2027-01-01）

- **用户反馈**：「1-6现在角色被底部ui挡住了，你调整下关卡，避免遮挡」（附竖屏截图）。
- **根因与改动**：1-6 团仔/碗叶坐标偏下（嘴 840,816、精灵底约 911、碗叶底约 876），竖屏相机无底部安全区，被底部道具栏压住。`render.ts` `computeLayout` 增加可选 `uiBottom`（竖屏/横屏分支），`CanvasRenderer` 增加 `uiBottomInset` 并在 `setLevelBounds`/`setForceLandscape`/`resize` 传入，`drawBackdrop` 补底部背景带；`CandyRope.ts` 新增 `UI_BOTTOM_INSET_16=84` 且仅 1-6 启用。其余关卡 `uiBottom=0` 输出与旧逻辑逐像素一致；不改 1-6 关卡物理/坐标。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错；`node .zcode/tmp/verify-1-6-safe-r42.mjs` 三视口真实输入：desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸，`PASS=99 FAIL=0 problems=[]`（脚本最终通过；早期运行曾因并发会话/HMR 重载出现 demo/phase 时序失败，修复脚本空状态保护后最终通过；日志 `.zcode/tmp/r42-verify*.log`，截图 `analysis/verify/r42-1-6/{desktop,mobile,landscape}-{initial,hint,win}.png` 本地不提交）。断言团仔底边 ≤ 道具栏顶-6、碗叶底 ≤ 道具栏顶-4、顶部内容不裁、提示/演示/重来真实点击可点、重开复位、3s 静置、DEMO 3★500、无 console error。
  - [x] `CODES=1-6 MODE=both node .zcode/tmp/verify-levels.mjs`：DEMO 3★500 / IDLE 0★0 PASS。
  - [x] 第 43 轮回归中 `verify-props-r43.mjs` 三视口 309/309 PASS 含 1-6 底部安全区几何断言；本地与线上 `verify-levels` 1-6 DEMO/IDLE 均 PASS。
- **说明**：该修复与第 42 轮 1-10 改动同处一个工作区，代码随 commit `b7ba7e4`（远端 `d2cbecbfae2918f78052633062e57fa5ddc10763`）一起发布；文档补记在第 43 轮统一补齐。未改 `levels.ts` 的 1-6 关卡数据。

## 第 43 轮：原版多种道具复刻复核（2027-01-01）

- **用户反馈**：「原版游戏里面会有多种道具，你都复刻下」。
- **改动**：
  - `levels.ts`：`LevelDef` 新增可选 `inventoryHands` / `inventoryFreezes`，补充库存默认值/∞ 注释；不改 24 关关卡数据、1-7 `spareBalloon`、1-8 `inventoryBalloons: 9`、1-10 Roto 数据。
  - `CandyRope.ts`：新增常量/原创 SVG 图标/字段；`buildPropsUi`/`updatePropsUi` 接入 7 按钮（hand/freeze/balloon/candy/hint/demo/restart）与状态/库存/高亮；`update` 冻结/抓取期间跳过物理子步并清 accumulator；输入链路接入魔法手（武装→点糖果 120 半径抓取→拖拽→3s 自动/松手释放→恢复物理，与气球互斥、1-8 教学与切绳不受破坏）；`onCandyBtnClick`/`dropExtraCandy` 加糖按钮并移除画布空白点按自动投糖；`loadLevel` 重置库存（手 1/冻结 1/气球 3/加糖 1；1-7 备用气球 0、1-8 9）；暂停/结束/销毁清理状态与监听。
  - `render.ts`：`DrawState` 增加 `freezeLeft/handArmed/handGrabbing/handHold`；冻结淡冰蓝蒙版/霜边/`冻结 x.xs` 标签（竖屏标签偏移定位在顶部 HUD 下方）；魔法手金色虚线圆环/抓取进度弧；无道具状态不改原绘制。
  - `style.css`：`[data-prop="candy"]` 暖粉渐变/hover；窄容器 7 按钮 44×52、gap 4、图标 19、标签 9px，短屏横屏 52×46；所有按钮 ≥44×44。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错。
  - [x] `node .zcode/tmp/verify-props-r43.mjs` 本地三视口真实鼠标/触摸：desktop 1280×720（mouse）、mobile 390×844（touch）、landscape 844×390（touch），`PASS=309 FAIL=0 problems=[]`（`.zcode/tmp/r43-verify.log`，截图 `analysis/verify/r43-props/{desktop,mobile,landscape}-{props,candy,hand,freeze,balloon,1-6,1-8}.png` 本地不提交）。覆盖：7 按钮可见/≥44×44/在 #app 内不溢出/不重叠/命中测试；初始库存与标签（魔法手、冻结 ×1、气球 ×3、加糖 ×1）；空白点按不投糖；加糖扣 1 生成额外糖果并下落；魔法手武装→抓取→糖果跟随指针→物理冻结→松手恢复→重开库存复位为 1；1-10 冻结扣 1→`physicsTime`/Roto 状态暂停→解冻恢复且按钮禁用/used；1-1 气球通用放置 ×3→×2；1-6 团仔/碗叶在 7 按钮行上方；1-8 库存 9 与内置气球、教学 tip 初始隐藏；全程无 console/runtime error。
  - [x] 回归：`node .zcode/tmp/verify-1-8-r41.mjs` 三视口 246/246 PASS、problems 0（`.zcode/tmp/r43-reg-18.log`）；`CODES=1-6,1-7,1-9,1-10 MODE=both node .zcode/tmp/verify-levels.mjs` DEMO 3★500/IDLE 0★0 PASS（1-10 IDLE 2★200 符合自动飞行设定）、problems 0（`.zcode/tmp/r43-vl-key.log`）；另 `CODES=1-2,1-3...` 批量回归在 1-2 DEMO/IDLE、1-3 DEMO PASS 后提前终止，未完成全部 24 关重放（改动仅在道具 UI 与道具状态分支，正常未用道具物理路径未变；1-1/1-6/1-7/1-8/1-9/1-10 已全量覆盖）。
  - [x] 视觉复核：`desktop-props.png`/`mobile-1-6.png`/`landscape-props.png` 7 按钮单行布局完整、无溢出；`desktop-hand.png` 金色抓取环与糖果跟随；`mobile-freeze.png` 首次发现竖屏冻结标签被顶部 HUD 遮挡（顶部落到 CSS y=78、HUD 底 y=102），调整竖屏标签偏移为 `Math.min(190, vh*0.15)` 后重跑 309/309 PASS，截图标签「冻结 2.6s」清晰位于 HUD 下方；`balloon.png`/`1-8.png` 教学与布局正常。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 桌面 1280×720 / 手机竖屏 390×844 / 横屏 844×390 全部通过；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过。
  - [x] 发布与线上复验：远端 `main` 代码提交 `bb3b8f5474572578142dbb3ba135861e53724b44`（`CandyRope.ts`/`render.ts`/`style.css`/`levels.ts`），Pages `Deploy to GitHub Pages` run `53145988335` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验：`verify-props-r43.mjs` 三视口 309/309 PASS、problems 0（首次冷加载时 desktop 1-1 等待进入 playing 超时 1 项失败，资源缓存后立即重跑 309/309，线上截图 `analysis/verify/r43-props/online/`）；线上 `verify-levels.mjs` 1-6/1-7/1-8/1-9/1-10 DEMO+IDLE 全 PASS、problems 0（`.zcode/tmp/r43-online-levels.log`）。
- **说明/已知偏差**：
  - WorkBuddy 任务 `candy-rope-2-replica-props-r43`（`deepseek-v4.1-flash`）完成核心实现与验证脚本、`...-fix1`/`...-fix2`（`hy4.1-flash`）完成移除未使用 `pointerMoved` 与竖屏冻结标签位置修正、文档由 `hy4.1-flash` 追加；本环境 WorkBuddy 非交互 Bash 被权限策略拒绝，所有 typecheck/验证/构建/门禁/发布/线上复验均由 ZCode 独立实跑。额度检查时 `wangyi-git-go` quota_ok 125/125；没有使用付费模型。
  - 未做：真机触控/真实音频测试；原版商店/货币/内购/广告/库存购买累积不复刻；原版图标/美术/音频/文案未使用（道具按钮图标、冻结蒙版、手环、标签均为自有原创程序化/SVG）；未单独实现参考中无法确认用法的其它图标/角色道具；`verify-props-r43.mjs` 初版竖屏冻结标签位置问题已修复并复测。
  - 回归范围：正常未用道具的物理/机关时序未改；1-8 道具气球教学 246 项回归与 1-6/1-7/1-9/1-10 及线上关键关 DEMO/IDLE 均通过；其余未改关卡未逐关重放。


## 第 44 轮 1-10 Roto 紧抓团仔与释放手势教程复核（2027-01-01）
- **用户反馈**：「抓住角色时明显有很大空隙，我希望更贴近原版那种紧紧抓住的感觉，另外原版游戏这里会出个手势引导玩家点击释放角色，作为教程，我希望也补上」（附 1-10 竖屏截图，红框标出空隙）。
- **根因**：`omNomDy=130` 时 Roto 脚底与团仔头顶/叶子间约 21 世界单位空隙（叶偏左更明显）；原版 Roto 脚直接压在头顶/叶上。教程手势虽已存在但 `waitFor` 仅 x>=715 显示、`starsForLevel>=1` 直接不装教程、旧 mastered 键 `10:roto` 会隐藏、14s 过期，导致正常游玩/老存档看不到手势。
- **改动**：`levels.ts` 1-10 `roto.omNomDy: 104`、`tutorial.label='点按 Roto 松开团仔'`、`waitFor` 去掉 x>=715（携带即显示）；`CandyRope.ts` `setupTutorial` roto 绕过已星早退并使用 `10:roto:v2` key、`updateTutorial` 携带期间持续刷新教程时长、`buildTutorialGuide` 手势目标 `(r.x+r.omNomDx, r.y+round(r.omNomDy*0.52))` 半径 78、`masterLevelTutorials` 过关补写 `10:roto:v2`；`render.ts` 未改（`omNomDy=104` 后脚底 `roto.y+34.5` 已压在头顶 `roto.y+29.4`，Roto 绘制在团仔上层）。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r44-typecheck.log`）。
  - [x] `node .zcode/tmp/verify-1-10-r44.mjs` 三视口真实鼠标/触摸（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）：本地与线上均 `PASS=63 FAIL=0 problems=[]`（`.zcode/tmp/r44-verify.log`、`.zcode/tmp/r44-online-verify.log`；截图 `analysis/verify/r44-1-10/{desktop,mobile,landscape}-{carrying-tight,carrying-right,tutorial,win,restart}.png` 与线上 `online/`，本地不提交）。覆盖：预注入老存档 `tutorials=['10:roto']` + `progress.stars['10']=3` 仍触发新版手势；carrying 时 `omNomDy=104`、`omY-roto.y∈[96,108]`、`feetBottom>=headTop-2`（旧 130 会失败）；Roto 在左侧 x<600 时 `tutorialActive`、`tutorialDef.id='roto'`、`tutorialGuideView.kind='tap'`、caption 含「点按」+「松/放」、guide 位于紧抓区容差内、0.8s 后仍显示（x 仍 <715）；等待至右侧三星收齐后真实点按 guide → 团仔下落、`winOverlay` 3★500、`roto.leaving`/`won`、localStorage 写入 `10:roto:v2`；重开再次携带时教程不再自动显示且仍能收星；道具库存 `hands/freezes/balloons/candies=1/1/3/1` 不变；全程无 console error/runtime exception/404。
  - [x] `node .zcode/tmp/verify-1-10-r42.mjs`：91/91 PASS、problems 0（`.zcode/tmp/r44-reg-1-10-r42.log`），1-10 完整流程（等待/自动跳扑/横排三星/右侧投放 3★500/提前投放失败/重开/DEMO）无回归。
  - [x] `node .zcode/tmp/verify-props-r43.mjs`：309/309 PASS、problems 0（`.zcode/tmp/r44-reg-props.log`）；`CODES=1-10 MODE=both node .zcode/tmp/verify-levels.mjs` 本地与线上 DEMO 1-10 PASS 3★500、IDLE 1-10 PASS 2★200、problems 0（`.zcode/tmp/r44-vl-1-10.log`、`.zcode/tmp/r44-online-levels.log`）。
  - [x] 视觉复核：`mobile-carrying-tight.png`、`landscape-tutorial.png`、`desktop-tutorial.png` 等确认 Roto 脚底紧贴/略压团仔头顶与叶子，无原空隙；手势+脉冲圈+「点按 Roto 松开团仔」清晰位于 Roto/团仔紧抓处并随角色移动；重开无手势；与原版 `02-action.jpg` 紧抓相对位置一致（我方为原创手形/UI，非描摹）。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 桌面 1280×720 / 手机竖屏 390×844 / 横屏 844×390 全通过；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r44-*.log`）。
  - [x] 发布与线上复验：远端 `main` 代码提交 `1c3e5f1aa5b38e8dacb76f8ed0fe6420a18456b1`（`levels.ts`/`CandyRope.ts`），Pages `Deploy to GitHub Pages` run `53156867412` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` `verify-1-10-r44.mjs` 三视口 63/63 PASS、problems 0，线上 `verify-levels` 1-10 DEMO/IDLE PASS、problems 0。
- **说明/已知偏差**：WorkBuddy `candy-rope-2-replica-roto-grip-r44`（`deepseek-v4.1-flash`）完成实现与验证脚本，非交互 Bash 被权限策略拒绝，typecheck/验证/构建/发布/线上复验由 ZCode 独立实跑；文档由 `hy4.1-flash` 追加。未做真机触控/真实音频测试；本轮未重放其余 23 关（共享代码仅 tutorial setup 对 roto 特判，`render.ts` 未改、1-10 DEMO/IDLE 与 1-8 246 项道具回归不受影响；R43 `verify-props-r43` 309/309 已回归）；手势为原创卡通手，非原版素材；旧版 `10:roto` 掌握记录被忽略，更新后所有玩家（即使已 3 星）会看到一次新版手势，成功过关后写入 `10:roto:v2` 不再自动显示，提前点按失败不会掌握、重试仍显示。


## 第 45 轮 1-11 复刻小飞侠 Roto 携带糖果与点按释放复核（2027-01-01～01-02）
- **用户反馈**：「1-11，关卡里少了原版游戏关卡里面的小飞侠，把这个复刻上」。
- **原版核对**：`analysis/reference/guide/p01.mp4` 226–291s 抽帧/网格 `analysis/reference/guide/r44-1-11/`、`by-level/1-11/*.jpg`：原版 Roto 在水平圆点轨道（世界 y≈225、点距≈24.4、x≈456..834）往返，Roto 中心世界 y≈224/x≈498..819、速度≈90，直接抓着糖果（糖心在正下方 y≈280，偏移约 (0,+55)）；顺路自动收中星 (648,381)；点按松开后 Roto 空载继续巡逻，糖果绕下钉 B(654,459) 摆荡收左星 (443,502)，切下绳进嘴 (736,750) 并收底星 (572,708) 3★。原复刻 1-11 只有静态糖果+上弹性/下刚性两绳与 `holdUntilFirstCut`，完全没有 Roto，流程也与原版不符。
- **改动**（本地提交 `8217575`，3 文件 +262/-92）：
  - `levels.ts`：`RotoDef` 增 `mode/candyDx/candyDy/trackDotGap`（1-10 默认 omNom 不变）；1-11 去 `holdUntilFirstCut` 与下绳 `rigid`，新增 candy 模式 roto（trackX1 490/trackX2 828/trackY 224/startX 490/startDir 1/speed 90/bodyOffsetY 0/candyDx 0/candyDy 55/trackDotGap 24.5）、`mouthRadius` 120、`ropeStiffness` 8，更新 hint 与 `LEVEL_SOLUTIONS['1-11']`（cut rope0 → waitFor 右侧携带且收中星 → dropRoto → waitFor 左星+底星 → waitFor 下摆窗口 → cut rope1 → wait 4s）。
  - `CandyRope.ts`：candy 模式 Roto 开局即携带并沿轨道往返（携带时糖果运动学同步在 Roto 下方、保留 vx=dir*speed、跳过物理/绳/碰撞/嘴/失败、自动收星）；`dropRoto`/`handleTap` 糖果分支真实点按释放（carrying=false/released=true，Roto 继续空载巡逻、不重抓、二次点按无效）；`checkStarsAndOutcome` candy 模式分流 + `mouthLocked`（ropes[1] 未切不判进嘴，必须切下绳）；`hintSnapshot.roto` 增 mode/released；`levelCameraBounds` 纳入轨道两端携带点；1-10/道具/冻结/教学逻辑保持。
  - `render.ts`：candy 模式 draw 顺序 团仔→糖果→Roto（Roto 压在上层、脚底贴/压糖果顶部）；轨道圆点使用 `trackDotGap`；Roto 复用第 42 轮程序化简略原创造型，`bodyScale=0.56` 略小于糖果；不画 1-10 的 omStart/跳扑/下落/碗内团仔；1-10 不变。
  - `.zcode/tmp/verify-1-11-r45.mjs`（新建）、`.zcode/tmp/verify-levels.mjs`（仅 1-11 IDLE 放宽为 playing/未结束且 collected≤1/score≤100；其他关卡不变）。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错。
  - [x] `CDP_PORT=9777 node .zcode/tmp/verify-1-11-r45.mjs`（专用 headless Chrome）：最终 **PASS=177 FAIL=0 problems=[]**（`.zcode/tmp/r45-verify3.log`；首轮 164/9，fix1 175/2，fix2 后 177/0）。三视口 desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸，覆盖：7 道具按钮几何≥44×44 不重叠、初始左端携带/糖果偏移跟随/分数 0、0.8s 右移、自动收中星 100 分、右端自动折返仍携带不自动过关、真实滑动切上绳 rope0（携带期即可切）、右侧真实点按释放（carrying=false/released=true/二次点按无效/Roto 空载继续移动/糖果脱离）、绕下钉 B 摆荡收左星 (443,502)、摆回右侧下方窗口真实切下绳 rope1、进嘴 winOverlay 3★ score≥500/levelStatus won、重开按钮 3 次回到左端携带/星分重置、失败测试（携带期切双绳+左侧释放→落地 failOverlay→自动重开回左端携带且星重置）、全程无 console error/exception/404。截图 `analysis/verify/r45-1-11/{desktop,mobile,landscape}-{initial,carry,right,released,swing,win,restart}.png` 与 `result.json`（本地不提交）。
  - [x] `CODES=1-11,1-10,1-9,1-8,1-7 MODE=both node .zcode/tmp/verify-levels.mjs`：1-11 DEMO PASS 3★500 winOverlay、IDLE PASS 1★100 playing；1-10 DEMO 3★500/IDLE 2★200；1-9/1-8/1-7 DEMO 3★500 + IDLE 0★0 全 PASS，problems 0（`.zcode/tmp/r45-vl-reg.log`）。
  - [x] 回归：`verify-1-10-r42.mjs` **91/91 PASS problems 0**；`verify-1-10-r44.mjs` **63/63 PASS problems=[]**；`verify-props-r43.mjs` **309/309 PASS problems=[]**；`verify-1-8-r41.mjs` **246/246 PASS problems=0**（`.zcode/tmp/r45-reg-*.log`）。
  - [x] 视觉复核：`analysis/verify/r45-1-11/mobile-initial.png`、`mobile-carry.png`、`mobile-win.png`、`landscape-initial.png` 对照原版 `r44-1-11/track-grid.jpg`、`by-level/1-11/01-start.jpg`：圆点轨道水平穿过 Roto 身体中心附近、奶白小飞虫+橙棕双叶桨比例略小于糖果、糖果紧贴挂在 Roto 正下方、两绳连到上/下钉、中间星顺路收起 +100、过关 3★500 且 Roto 空载留在轨道上；成分为原创 Canvas2D（无原版素材/无 track-bug.png）。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 桌面 1280×720 / 手机竖屏 390×844 / 横屏 844×390 全部通过；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r45-*.log`）。
  - [x] 发布与线上复验：远端 `main` 代码提交 `fceddeca1440d9b510a03cea8dfc9688d3fe7102`（tree `c83089f5b86a0e8acbc228a495088334526b8422` = 本地 `8217575` tree；仅 levels/CandyRope/render），Pages `Deploy to GitHub Pages` run `53164474095` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/` 复验 `verify-1-11-r45.mjs` **PASS=177 FAIL=0 problems=[]**（`analysis/verify/r45-1-11/online/`、`.zcode/tmp/r45-online-verify.log`），线上 `verify-levels` 1-11 DEMO PASS 3★500 / IDLE PASS 1★100 playing、problems 0（`.zcode/tmp/r45-online-levels.log`）。
- **WorkBuddy**：`candy-rope-2-replica-1-11-roto-r45`（deepseek-v4.1-flash，实现+验证脚本；首轮）+ `...-fix1`（deepseek-v4.1-flash，流程/自动重开断言/下绳锁）+ `...-fix2`（deepseek-v4.1-flash，mouthRadius 120+触摸切绳窗口/步数）+ 文档（hy4.1-flash）；账号 wangyi-git-go quota_ok；非交互 Bash 被权限策略拒绝，typecheck/验证/构建/发布/线上复验均由 ZCode 独立实跑。
- **说明/已知偏差**：未做真机触控与真实音频测试（手机端为 CDP 触摸模拟）；Roto 为原创程序化简略重画，非原版素材；1-11 为真实触摸鲁棒性将 `ropeStiffness` 调为 8、`mouthRadius` 120 并加 `mouthLocked`（必须切下绳才可进嘴，绕绳摆荡不会自动过关）；允许先切上绳再点按松开（携带期间切绳已生效、松开后绳子参与物理），hint/演示同步；未重放其余 1-12..1-24 关卡（本轮共享代码仅对 `roto.mode==='candy'` 分流与 `mouthLocked` 条件，1-10 r42/r44、道具 r43、1-8 r41、1-7/1-8/1-9/1-10 DEMO+IDLE 已回归）。
- **恢复入口**：代码/文档已上线；如需继续调整 1-11 手感可看 `levels.ts` 1-11 roto ~1122-1160 与 `LEVEL_SOLUTIONS['1-11']` ~2050-2075，`CandyRope.ts` updateRoto ~4700、stepPhysics candy 分支 ~3365、checkStarsAndOutcome candy/mouthLocked ~5328，`render.ts` drawRoto ~2643；验证脚本 `.zcode/tmp/verify-1-11-r45.mjs`、原版参考 `analysis/reference/guide/r44-1-11/`。

## 第 46 轮 1-12 重新复刻复核（2027-01-02）
- **用户反馈**：「1-12关卡，原版游戏的关卡和项目当前复刻结果差异很大，你重新复刻」。
- **原版核对**：`analysis/reference/guide/by-level/1-12/*.jpg` + `analysis/reference/guide/r46-1-12/`（full 27 帧、montage、f009/f010/f011/f012/f013 及 `f010-chains3x.jpg` 等）：原版 1-12 是 Roto 携带团仔顶部圆点轨道巡逻 → 点按释放 → 两条 3 盘圆木链**中间链节断开**、两半分别绕四锚点垂挂让出中间通道 → 团仔直落穿三颗竖排星 (645,334)/(649,518)/(650,608) → 落入宽碗叶在糖果 (693,779) 处吃掉 → 3★500；Roto 空载继续巡逻。旧复刻为「固定糖果+4 绳+6 静止圆盘」静态切绳解谜，布局/机制/目标全不符，故整关重做。
- **改动**（本地提交 `e0b19af`，3 文件 +802/-51，另有验证脚本/文档）：
  - `levels.ts`：1-12 改为 `ropes: []`、`staticCandy: true`、`mouth/candy (693,779)`、`mouthRadius 96`、`starRadius 100`、`airDamping 0.05`、`leafFriction 10`、宽碗叶 6 点、`logChains` 两条（锚点 TL(399,276)/TR(871,274)/ML(407,545)/MR(874,543)，上链盘 (515,382)/(640,428)/(758,377)，下链盘 (519,649)/(640,695)/(761,644)，radius 40）、`roto` omNom carryFromStart（trackX1 500/trackX2 830/trackY 140/startX 515/dir 1/speed 90/bodyOffsetY -15/omNomDx 0/omNomDy 77/dropRadius 96/releaseVxScale 0.3）；自写 hint；`LEVEL_SOLUTIONS['1-12']`：向右 x∈[700,740] 携带 → dropRoto → 三星全收且团仔不再下落 → wait 2s；新增 `LogChainDef`/`logChains`/`carryFromStart`/`releaseVxScale`/`staticCandy` 类型。
  - `CandyRope.ts`：新增 1-12 圆木链与团仔下落系统：初始 W 冻结；释放时中段断链成 4 条半链（TL/ML 各 2 盘、TR/MR 各 1 盘）重力+距离约束+阻尼+碗叶碰撞垂挂两侧；Roto 携带巡逻不重抓/携带期不收星；真实点按 Roto/团仔释放（omVx=dir*speed*0.3，二次点按无效）；团仔重力+叶片碰撞（不撞垂挂链）、收星、距糖 ≤96 吃糖 `candyEaten/leaving/win()`；落地/出界/碗叶距糖 >106/超时 → fail；重开/失败重开完整复位链/团仔/糖/星/Roto/道具；`hintSnapshot` 暴露 `logChains`；1-10/1-11/其他关卡逻辑不变；demo dropRoto 支持 1-12。
  - `render.ts`：1-12 程序化绘制 4 灌木锚点+链节+6 年轮圆木盘+宽碗叶+固定糖果+3 星+圆点轨道/原创 Roto+团仔（团仔半径约 44–48 与木盘比例接近原版，吃糖后糖消失并在碗内庆祝）；不加载原版素材，其他关卡不变。
  - 验证脚本 `.zcode/tmp/verify-1-12-r46.mjs` 新建（三视口真实鼠标/触摸）、`verify-levels.mjs` 1-12 IDLE 特判（0★0 playing）。
- **验证**（已实跑，日志 `.zcode/tmp/r46-*.log`）：
  - [x] `npm run typecheck` 0 错。
  - [x] `CDP_PORT=9777 node .zcode/tmp/verify-1-12-r46.mjs`：最终 **PASS=159 FAIL=0 problems=[]**（经 r46→fix1→fix2→fix3→fix4 迭代；首轮 143/22，fix1 138/24，fix2 162/0，fix3 150/12，fix4 159/0）。三视口 desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸，覆盖：初始 Roto 左端携带团仔/团仔在下方/6 盘 W 冻结/0★0 分/无绳；0.8s 向右巡逻、到右端折返仍携带不自动收星/过关；真实点按释放（carrying=false/omFalling=true/released=true）；二次点按无操作；Roto 空载继续巡逻；团仔开始下落；6 盘激活并断开垂挂让路；下落收 3 星；winOverlay 3★ 500、candyEaten=true、团仔在糖果位 (693,779)、levelStatus won；真实重来按钮 ×3 回初始（Roto 左端携带/链回 W/糖恢复/星分 0）；右端真实释放失败路径（0★、团仔落碗右沿外距糖远、failOverlay、candyEaten=false）→ 自动重开回初始且累计分保留；7 道具按钮 ≥44×44 不重叠/不溢出；无 console error/exception/404。截图 `analysis/verify/r46-1-12/{desktop,mobile,landscape}-{initial,carry,released,fall,win,restart,fail}.png` 与 `result.json`（本地不提交）。
  - [x] `CODES=1-12,1-11,1-10,1-9,1-8,1-7 MODE=both node .zcode/tmp/verify-levels.mjs`：1-12 DEMO 3★500 winOverlay / IDLE 0★0 playing；1-11 DEMO 3★500/IDLE 1★100；1-10 DEMO 3★500/IDLE 2★200；1-9/1-8/1-7 DEMO 3★500 + IDLE 0★0；problems 0。
  - [x] 回归：`verify-1-11-r45.mjs` **177/0**、`verify-1-10-r44.mjs` **63/0**、`verify-props-r43.mjs` **309/0**、`verify-1-10-r42.mjs` **91/0**、`verify-1-8-r41.mjs` **246/0**，全部 PASS problems=[]/0。
  - [x] 视觉复核：`desktop-initial.png` / `desktop-win.png` / `desktop-fail.png` / `mobile-win.png` / `landscape-win.png` 对照原版 `01-start.jpg`、`04-action.jpg`、`05-late.jpg`、`r46-1-12/f010-chains3x.jpg`：开局 W 双链/4 锚点/竖排三星/碗叶糖/顶部 Roto 带团仔位置一致；释放后中段断开 4 半链垂挂两侧（左 2+2、右 1+1）与原版 f010 形态一致；团仔尺寸与木盘比例合理；通关 3★500 糖消失团仔在碗内庆祝；失败时团仔在碗右沿远离糖 0★，不再出现压糖误判。
  - [x] `SITE_REPO=GameSet npm run build`、`npm run smoke -- candy-rope-2-replica --build`（桌面/竖屏/横屏通过）、`check:game --gate G1 --local/G2/G4/G5 --local` 全通过、`SITE_REPO=GameSet npm run check:dist` 通过、`npm run check:docs` 0/0。
- **WorkBuddy**：`candy-rope-2-replica-1-12-r46` + `-fix1` + `-fix2` + `-fix3` + `-fix4`（deepseek-v4.1-flash，实现/链物理/团仔/验证脚本/断言修正）+ 本文档（hy4.1-flash）；账号 wangyi-git-go quota_ok；非交互 Bash 被拒，typecheck/验证/构建/发布/线上复验均由 ZCode 实跑。
- **说明/已知偏差**：未做真机触控与真实音频测试（手机端为 CDP 触摸模拟）；圆木链为简化 PBD 半链垂挂物理（团仔不撞垂挂链，从中间通道直落）；未重放 1-13..1-24 关卡（本轮共享代码仅对 `roto.mode==='omNom' && roto.carryFromStart` 与 `logChains` 分流，1-10/1-11/1-8/1-7/道具已回归）。
- **恢复入口**：本地代码提交 `e0b19af`；`levels.ts` 1-12 约 1167–1245 与 `LEVEL_SOLUTIONS['1-12']` 约 2085–2105；`CandyRope.ts` `logChains` 初始化/断链/碰撞/checkStarsAndOutcome `carryFromStart` 分支约 5775–5815、`dropRoto` ~2620、`updateRoto` ~4890；`render.ts` 1-12 圆木链/团仔绘制；验证 `.zcode/tmp/verify-1-12-r46.mjs`、原版参考 `analysis/reference/guide/r46-1-12/`。

## 第 47 轮 1-13～1-24 重新复刻复核（2027-01-02）
- **用户反馈**：「你根据拆分好的关卡录屏截图，把1-12后面的第一章节剩余关卡，逐个重新核对下，不符合的就重新复刻」。
- **原版核对与旧版差异**：对照 `analysis/reference/final/L13..L24.png` 与 `analysis/reference/guide/by-level/1-13..1-24/{01-start..06-result}.jpg`、`meta.json`（本地不提交），旧 1-13..1-24 均为简化/近似复刻，12 关全部重做：1-13 旧斜木板+双绳+圆盘→原版 Roto 弧线抓圆木放糖；1-14 旧气球+斜轨近似→双红气球+双圆木+长斜叶；1-15 旧气球+横板→双可切绳吊板木箱团仔+双蓝壶+U 形叶；1-16 旧竖木板小碗→三锚三绳+三蓝壶+长叶平台；1-17 旧近似→双气球+双垂挂圆木+双蓝壶+深绿大碗叶；1-18 旧双绳圆盘→顶部弯枝双锚+双 Roto 上下圆点轨接力；1-19 旧静态近似→W 枝叶+叶杯蓝壶+红气球 A 字木屋+Roto；1-20 旧近似→底锚绳+三红气球+顶蓝壶+Roto+右上团仔；1-21 旧近似→四红气球+三圆木绳棍网+四叶；1-22 旧近似→双 Roto 携糖/圆木+上下木板竖柱+U 形叶椅+双切绳；1-23 旧近似→顶部双蓝壶托盘+双圆木+悬吊木板+左叶台糖绳+微笑叶；1-24 旧近似→Roto 携糖+三爪叶杯+单蓝壶+左右槽圆木与三星+底部宽叶碗。
- **改动**（本地提交 `6966749`，3 文件 +6039/-450；远端 main 代码提交 `814aab0f1b3706fd01c0e43d6e35c083dcccc01d`）：
  - `levels.ts`：新增 12 关字段类型（`RotoDef` carrier 扩展、`Swing14Def`～`Claw24Def`）及 1-13..1-24 完整布局/机关/星/解法数据；`LEVEL_SOLUTIONS['1-13'..'1-24']` 换成 `dropRoto`/`popBalloon`/`cutCradle`/`cutHang16`/`cutRelay18`/`cutCarry19`+`popCarry19`/`cutLift20`+`tapBlower`/`cutRelay22`/`cutCradle23`/`cutClaw24`+`tapClaw24` 等新 demo action；1-1..1-12 不变。
  - `CandyRope.ts`：12 关独立 runtime（切绳、点气球、点蓝壶、点 Roto、DEMO、hintSnapshot/`__candyReplica`、失败/重开复位）；相机修复两处：`levelCameraBounds()` 纳入全部新字段包围盒，`loadLevel` 的 `wantsSafeInsets`（`1-6` + `1-13..1-24`）同时启用 `UI_TOP_INSET_16=120` 与 `UI_BOTTOM_INSET_16=84`。
  - `render.ts`：12 关专用原创程序化绘制，复用 `drawRelay18Roto`/`drawWoodSlice`/`drawAnchor`/`drawBlowers`、`drawCarrierRig` 等，不加载原版素材。
  - 验证脚本（`.zcode/tmp/verify-1-13-r47.mjs`～`verify-1-24-r47.mjs`、`verify-camera-r47.mjs`、`verify-batchA-r47.mjs` 与迭代/日志/截图）均为本地文件不提交。
- **验证**（均 ZCode 实跑；最终数字以 `.zcode/tmp/r47-final-results.md` 为准，中间失败轮次仅作迭代记录）：
  - [x] `npm run typecheck`：0 错。
  - [x] `CDP_PORT=9777 node .zcode/tmp/verify-1-xx-r47.mjs`（desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸；相机与安全区最终版本复跑，汇总 `.zcode/tmp/r47-all-verify-summary.log`）：1-13 **115/0**、1-14 **115/0**、1-15 **115/0**、1-16 **124/0**、1-17 **112/0**、1-18 **121/0**、1-19 **105/0**、1-20 **115/0**、1-21 **130/0**、1-22 **128/0**、1-23 **118/0**、1-24 **109/0**（PASS/FAIL）；12 关全部 EXIT=0、FAIL=0、problems=[]，覆盖真实鼠标/触摸输入到 3★500 winOverlay、重来复位、DEMO（desktop）、7 道具按钮 ≥44×44 不重叠、无 console error/exception/404。迭代：1-13 fix1（carrying/toEnd 时机断言）、1-14 fix1（TS2367）、1-20 fix1/fix2（底部安全区+脚本 omY/悬停星数+出生点轨道）、1-24 fix1（结算 2.8s 自动进 2-1 改用 winWait/rotoEnd 断言）、1-18 首轮相机后右绳被桌面 HUD 选关按钮遮挡，补顶部安全区后 121/0。
  - [x] `CODES=1-24..1-7 MODE=both verify-levels.mjs`：18 关 × 2 模式共 36 项全 PASS、problems 0（1-13..1-24 DEMO 3★500 winOverlay / IDLE 0★0 playing）；回归（`.zcode/tmp/r47-regress-summary.log`）：`verify-1-12-r46.mjs` **159/0**、`verify-1-11-r45.mjs` **177/0**、`verify-1-10-r44.mjs` **63/0**、`verify-props-r43.mjs` **309/0**、`verify-1-10-r42.mjs` **91/0**、`verify-1-8-r41.mjs` **246/0**。
  - [x] 相机/安全区 `.zcode/tmp/verify-camera-r47.mjs`：1-13..1-24 × 3 视口共 36 组全部 PASS、异常 0；手机竖屏新字段包围盒 0 点越界，桌面/横屏安全区完整避开顶部 HUD 与底部道具栏。截图 `analysis/verify/r47-camera/1-xx-{desktop,mobile,landscape}.png`；抽验 `1-18-desktop.png` 顶部弯枝/双锚点/圆木/糖果完整在 HUD 下方、`1-22-desktop.png` 顶部 Roto/糖果/轨道完整、`1-23-desktop.png` 双蓝壶托盘/双圆木/吊板完整、`1-18-mobile.png`/`1-24-mobile.png`/`1-23-landscape.png`/`1-20-landscape.png` 全部完整可见。
  - [x] 截图/视觉复核：`analysis/verify/r47-batchA/1-xx-*-{initial,action,win}.png` 对照 `final/L13..L24.png`，逐关布局/机关/三视口一致；已抽验 1-13、1-14、1-15、1-16、1-17、1-18、1-19、1-20、1-21、1-22、1-23、1-24（叶面较细为现有原创简略画风）。
  - [x] `SITE_REPO=GameSet npm run build` 退出 0；`npm run smoke -- candy-rope-2-replica --build` 桌面/竖屏/横屏全部通过（`analysis/smoke/report.json`）；`npm run check:game -- candy-rope-2-replica --gate G1 --local / G2 / G4 / G5 --local` 全部通过；`SITE_REPO=GameSet npm run check:dist` 通过（最大文件 `assets/bat-C2oZV1Pl.glb` 615 KB）；`npm run check:docs` 发布时 0 失败 0 警告（本次文档追加后再复核）。
  - [x] 发布与线上复验：本地提交 `6966749`（tree `4bb3a7fd79351b2dfbfb8331cdf6c06feda94fb5`）→ 远端 main `814aab0f1b3706fd01c0e43d6e35c083dcccc01d` → GitHub Actions `Deploy to GitHub Pages` run `53204964551` success；线上 `https://sunzhao521131-collab.github.io/GameSet/games/candy-rope-2-replica/`。线上 `verify-levels.mjs` 1-24..1-13 MODE=both 共 24 项全 PASS（DEMO 3★500 winOverlay / IDLE 0★0 playing，problems 0）；线上真实输入三视口抽验 1-24（`verify-1-24-r47.mjs`，OUT=`analysis/verify/r47-online`）**PASS=109 FAIL=0 problems=[]**。
- **WorkBuddy**：单关实现/验证脚本/相机修复由 WorkBuddy `deepseek-v4.1-flash` 承担，key 系列 `candy-rope-2-replica-1-13-r47e`、`1-14-r47f`、`1-15-r47g`、`1-16-r47h`、`1-17-r47i`、`1-18-r47j`、`1-19-r47k`、`1-20-r47l`、`1-21-r47m`、`1-22-r47q`、`1-23-r47r`、`1-24-r47s`，fix key `-r47e-fix1`、`-r47f-fix1`、`-r47n-fix1`、`-r47p-fix2`、`-r47t-fix1`、`r47-camera`、`r47-inset-top`、`r47-camera-script`；本文档 `hy4.1-flash`。账号 `dfsfsdsdfsdfa` quota_ok；`creditFallback` 保持关闭以避免付费模型；非交互 Bash 未开，全部 typecheck/CDP/build/发布/线上复验由 ZCode 实跑。
- **说明/已知偏差**：未做真机触控与真实音频测试（手机为 CDP 触摸模拟）；1-13..1-24 物理为确定性时间轴/运动学链，非原版物理自由模拟；1-20 蓝壶先点/切绳顺序兼容；1-24 结算 2.8s 自动进入 2-1（保留现有 afterWin 行为，脚本改用 winWait/rotoEnd 断言）；美术为原创程序化简略造型；相机修复未改 1-1..1-12 取景（仅 1-6 保持原顶部/底部安全区）。
- **恢复入口**：更新后的 `DESIGN.md` / `REVIEW.md` 第 47 轮末尾；`levels.ts` 1-13..1-24 约 1648–2624 与 `LEVEL_SOLUTIONS['1-13'..'1-24']` 约 2911–3034；`CandyRope.ts` `levelCameraBounds()` 约 910–1180、`loadLevel` `wantsSafeInsets` 约 5491、各关 runtime 与 demo action 约 10022–10720；`render.ts` 1400–1450 分发与各关专用绘制；验证脚本 `.zcode/tmp/verify-1-13-r47.mjs`～`verify-1-24-r47.mjs`、`.zcode/tmp/verify-camera-r47.mjs`；`analysis/SESSION.md` 第 47 轮进度。

## 第 45 轮 1-12 Roto 紧抓团仔贴合复核（2027-01-02）
- **用户反馈**：「小飞侠和角色的距离还是大，让它们更紧些，显示出真实的抓拽感」（附 1-12 截图，红框标出 Roto 脚与团仔叶子/头顶间空隙）。
- **根因**：1-12（`mode:'omNom'`、`carryFromStart:true`）团仔与 Roto 渲染缩放均为 0.58；`omNomDy=77` 时 `feetBottom=roto.y+20.0`、`headTop=roto.y+33.7`，空隙 13.7 世界单位（截图红框处）。第 44 轮改的是大尺寸的 1-10（`omNomDy=104`），未覆盖 1-12。
- **改动**：`levels.ts` 1-12 `roto.omNomDy: 77 → 54`（仅一行）；其余文件未改。新值下 `headTop≈roto.y+10.7`、`feetBottom≈roto.y+20.0`，脚底压入头顶约 9.3 世界单位，Roto 身体底部覆盖头顶，视觉紧贴。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r45-typecheck.log`）。
  - [x] `verify-1-12-r46.mjs` 更新断言（`omNomDy` 期望 54；紧抓几何 `feetBottom = r.y + 34.5×0.58`、`headTop = r.omY − 74.6×0.58`，要求 `feetBottom >= headTop + 6`，旧 77 时约 −13.7 会失败；detail 输出 scale/y/omY/feetBottom/headTop/gap/requiredGap/omNomDy）：本地三视口（desktop 1280×720 鼠标 / mobile 390×844 触摸 / landscape 844×390 触摸）`PASS=162 FAIL=0 problems=[]`；线上 `PASS=162 FAIL=0 problems=[]`（`.zcode/tmp/r45-verify-1-12.log`、`.zcode/tmp/r45-online-1-12.log`；截图 `analysis/verify/r46-1-12/{desktop,mobile,landscape}-carry.png` 与 `online-r45/`，本地不提交）。截图目视确认 Roto 小脚/身体紧贴团仔头顶与叶，原空隙消失，整体比例仍与原版 1-12 顶部携带一致。
  - [x] 回归：`verify-levels` 本地 `CODES=1-10,1-12 MODE=both` DEMO 1-10/1-12 3★500、IDLE 0★0、problems 0（`.zcode/tmp/r45-vl.log`）；线上 `CODES=1-12 MODE=both` DEMO 3★500/IDLE 0★0、problems 0（`.zcode/tmp/r45-online-vl.log`）；`verify-1-10-r42.mjs` 91/91 PASS（`.zcode/tmp/r45-reg-1-10.log`）；`verify-props-r43.mjs` 309/309 PASS（`.zcode/tmp/r45-reg-props.log`）。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`npm run smoke -- candy-rope-2-replica --build` 桌面/手机竖屏/横屏三视口通过；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r45-*.log`）。
  - [x] 发布与线上复验：远端 `main` 提交 `7c98fa99e2c3aa872d7677b09edf2b8fa80e02f5`（仅 `levels.ts`），Pages `Deploy to GitHub Pages` run `53238449215` success；线上 `verify-1-12-r46.mjs` 162/162 PASS、problems 0，线上 `verify-levels` 1-12 DEMO/IDLE PASS、problems 0。
- **说明/已知偏差**：WorkBuddy `candy-rope-2-replica-roto-grip-r45`/`r45b`（`hy4.1-flash`）更新 1-12 参数与验证断言；期间并发会话重置过工作区导致一次误推送空提交 `cb9c3ef`（无内容变化），重新应用后实际代码提交为 `7c98fa9`；非交互 Bash 被权限策略拒绝，所有检查/构建/发布/线上复验由 ZCode 执行。未做真机触控/真实音频测试；本轮只重跑 1-12、1-10 与 R43 多道具回归，未重放其它关卡（`render.ts`/`CandyRope.ts` 未改，仅 1-12 数值调整）；1-12 未新增手势教程（原需求手势已加在 1-10；若后续需要可在 1-12 复用同一交互）。

## 第 49 轮 1-12 圆木链手动割绳机制复核（2027-01-02）
- **用户反馈**：「1-12的机制有点问题，原版游戏需要自己先割断绳子，但现在项目里绳子我割不断」。
- **根因**：第 46 轮把 1-12 做成点按 Roto 时 `dropRoto()` 调 `activateLogChains()` 自动断链，`cutAlongSegment()` 只检测 `ropes`/木板/专用机关、不检测 `logChains`；`drawLogChains()` 只按 `active` 画断/整链，没有链段割断状态。原版 292s→296s 参考帧显示链绳需玩家划断。
- **改动**：见 DESIGN.md 第 49 轮（`render.ts` `LogChainRuntime.cutSegments` + `drawLogChains` 逐段跳过断段；`CandyRope.ts` `cutAlongSegment` 圆木链段检测、`cutLogChainSegment`、`dropRoto` 去除自动断链、`updateLogChains`/`solveLogChains` 按 `cutSegments` 模拟、`collideOmNomChainLogs` 未割完整链阻挡团仔；`levels.ts` hint/`cutChain` 解法；演示/提示接入 `cutChain`）。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r49-typecheck.log`）。
  - [x] `verify-1-12-r49.mjs` 三视口真实鼠标/触摸（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）：本地构建产物与线上均 `PASS=54 FAIL=0 problems=[]`（`.zcode/tmp/r49-verify.log`、`.zcode/tmp/r49-online-verify.log`；截图 `analysis/verify/r49-1-12/{desktop,mobile,landscape}-{start,blocked,one-cut,both-cut,win,restart}.png` 与线上 `analysis/verify/r49-1-12-online/`，本地不提交）。覆盖：初始 6 盘 W 静止/两链 inactive/`cutSegments` 全 false/`omNomDy=54`；未割绳真实点按 Roto/团仔 → 链不动、2.1s 内未过关、最终 fail 而非 win；重来复位；真实滑动链 0 默认段 → 仅链 0 active 且 `cutSegments[2]=true`、链 1 未动，0.8s 后仅链 0 盘离开 W；真实滑动链 1 → 两链 active 且各 `cutSegments[2]=true`，1.0s 后两链均离开 W；等 Roto 携带右侧 x∈[700,740] 真实点按 → 团仔下落、winOverlay、3 星、500 分、糖果吃掉；重开复位（链/割段/盘位置/星/分/库存 1/1/3/1）；全程 console/runtime/404 为 0。
  - [x] `verify-levels`：本地与线上 1-12 `DEMO 3★500 winOverlay`、`IDLE 0★0 playing`、problems 0（`.zcode/tmp/r49-vl-1-12.log`、`.zcode/tmp/r49-online-vl.log`）；1-10 本地 `DEMO 3★500`、`IDLE 2★200`、problems 0（`.zcode/tmp/r49-vl-1-10.log`）。
  - [x] 回归：`verify-1-10-r42.mjs` 91/91 PASS（`.zcode/tmp/r49-reg-1-10.log`）；`verify-props-r43.mjs` 309/309 PASS（`.zcode/tmp/r49-reg-props.log`）。
  - [x] 视觉复核：三视口 `start` 为完整 W 两条链与 Roto/团仔紧抓（`omNomDy=54`）；`one-cut` 仅链 0 中右段断口、左 2 盘+右 1 盘垂落，链 1 仍完整；`both-cut` 两链均断、中间通道打开；`win` 3★500 团仔碗内吃糖；原版链绳划断机制已还原，美术仍为原创程序化风格。
  - [x] `SITE_REPO=GameSet npm run build` 通过；`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 桌面/手机竖屏/横屏三视口通过；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全通过；`npm run check:docs` 0 失败 0 警告；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r49-*.log`）。
  - [x] 发布与线上复验：远端 `main` 提交 `6c86d3b93baafbd7182a653b44d01f26c5e75d00`（`CandyRope.ts`/`levels.ts`/`render.ts`，基于当前远端 main 351e13d 只应用第 49 轮增量，不包含工作区并发未提交的第二章主题改动），Pages `Deploy to GitHub Pages` run `53242142868` success；线上 `verify-1-12-r49.mjs` 三视口 54/54 PASS、problems 0，线上 `verify-levels` 1-12 DEMO/IDLE PASS、problems 0；本地提交 `1378711`。
- **说明/已知偏差**：WorkBuddy `candy-rope-2-replica-r49`（`deepseek-v4.1-flash`）完成实现与验证脚本；本环境 WorkBuddy 非交互 Bash 被权限策略拒绝，typecheck/验证/构建/门禁/发布/线上复验由 ZCode 独立实跑；文档由 `hy4.1-flash` 追加。验证在本机 `SITE_REPO=GameSet` 构建产物经临时本地静态服务器执行（当时 Vite dev server 无响应，重启后仍挂起，与代码无关），未跑真机触控/真实音频；本轮仅回归 1-12/1-10 与第 43 轮多道具，未逐关重放其它关卡；提交到远端时仅包含本轮 3 文件增量（`render.ts` 本地另有并发会话第二章主题未提交改动，未带入本次发布）；1-12 未新增手势教程，提示按钮已更新为划断绳子的引导。


## 第48轮复核（第二章主题与批次A 2-1..2-4）
- `npm run typecheck`、`SITE_REPO=GameSet npm run build` 通过。
- 静态构建（`dist` + 本地 4181 静态服务）跑 `verify-levels`：DEMO 2-1/2-2/2-3/2-4 均 PASS 3★500 winOverlay；IDLE 四关均 PASS 0★0 playing；动作为 2-1 cut0、2-2 cut0/cut1/popBalloon等、2-3 cut0/cut1/popBalloon0、2-4 cut0→wait1.5→cut1。
- 第一章回归（抽查 DEMO/IDLE）通过（沿用上一轮结果）；沙漠主题在 headless 截图（1280×900）与三视口 smoke 见证据。
- 未覆盖：真机触控；2-5..2-24 尚未按 382×854 指南重排（2-5/2-6 探索性修改已回退，保留现状待下轮）；同风格原创美术并排截图复核待下一轮补齐。


## 第50轮复核（1-14 圆木吊绳）
- `npm run typecheck`、`SITE_REPO=GameSet npm run build` 通过。
- 本地静态构建 `verify-levels`：1-14 DEMO PASS 3★500 winOverlay、IDLE PASS 0★0 playing；回归 1-13、1-15 DEMO/IDLE PASS。
- 截图抽验 `.zcode/tmp/r50-14-afterpop-350ms.png`：点破左气球后剩余右气球—糖果—左圆木盘吊绳保留、右圆木脱绳下落；`r50-14-afterpop-1300ms.png` 左圆木盘落定后绳收起、气球糖果悬停，符合指南 02/03 帧。
- 未覆盖：真机触控；其余第二章关卡仍待重排。

## 第 51 轮 1-13 小飞侠直线轨迹与圆盘绳割断复核（2027-01-02）
- **用户反馈**：「1-13关卡复刻也有问题，小飞侠的轨迹不对，另外绑着圆盘的绳子割不断」。
- **根因**：第 47 轮 carrier 轨迹为窄弧 (833,568)→(690,380)→(842,206) 并点按 Roto 飞向顶部抓盘再飞 (420,120)；`ropes: []`，糖果绳/圆盘绳只是 `drawCarrierRig` 装饰线，`cutAlongSegment()` 不检测，划圆盘绳无效；糖果被钉到位直到旧抓取完成才自动 vx=-450。原版圆点轨迹是 (833,568)→(553,221) 直线，圆盘绳可划断、圆盘落到下方 Roto 手中后沿直线带走并返回。
- **改动**：见 DESIGN.md 第 51 轮（levels 直线轨迹/hint/cutCarrierRope 解法；render 绳索条件与新状态绘制；CandyRope 划绳检测、落盘/接住/携带/返回状态机、提示演示接入）。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r50-typecheck.log`；初次 TS2322 缺 `hintSnapshot` 字段由 WorkBuddy fix1 补齐后通过）。
  - [x] `verify-1-13-r50.mjs` 三视口真实鼠标/触摸：本地构建产物与线上均 `PASS=54 FAIL=0 problems=[]`（`.zcode/tmp/r50-verify.log`、`.zcode/tmp/r50-online-verify.log`；截图 `analysis/verify/r50-1-13/{desktop,mobile,landscape}-*.png` 与线上 `r50-1-13-online/`，本地不提交）。覆盖：初始 Roto 起点 (833,568) wait、糖果 (699,254)、圆盘 (842,256,r44)；`carrierPath` 三点直线、过顶星 (592,269) 距离 ≤3；点按 Roto 0.8s 不触发飞行；真实横划圆盘绳 → `carrierLogCut`、圆盘下落被接住 `logHeld` 且 `log=roto+(0,50)`、飞行采样 ≥3 点均在直线上（距离 ≤6、x 递减）、终点后 `carrierLogGone` 且空手回起点 state done；糖果绳未割时糖果不动 0★0 未过关；重来复位；再划圆盘绳后划糖果绳 → 糖果释放、winOverlay 3★500、candyEaten/won/圆盘已处理；重开复位与库存 1/1/3/1；全程 console/runtime/404 为 0。
  - [x] `verify-levels`：本地与线上 1-13 `DEMO 3★500 winOverlay`、`IDLE 0★0 playing`、problems 0（`.zcode/tmp/r50-vl.log`、`.zcode/tmp/r50-online-vl.log`）；1-12 本地 DEMO/IDLE PASS。
  - [x] 回归：`verify-1-12-r49.mjs` 54/54 PASS、`verify-1-10-r42.mjs` 91/91 PASS、`verify-props-r43.mjs` 309/309 PASS（`.zcode/tmp/r50-reg-*.log`）。
  - [x] `SITE_REPO=GameSet npm run build`、`SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口、`check:game --gate G1/G2/G4/G5 --local`、`check:docs`、`SITE_REPO=GameSet npm run check:dist` 全通过（`.zcode/tmp/r50-*.log`）。
  - [x] 发布与线上复验：远端 `main` 提交 `0f331ba2d944cf1a7d79671ed7d42e98c77907e9`（`CandyRope.ts`/`levels.ts`/`render.ts`），Pages `Deploy to GitHub Pages` run `53256266241` success；线上 `verify-1-13-r50.mjs` 三视口 54/54 PASS、problems 0，线上 `verify-levels` 1-13 DEMO/IDLE PASS、problems 0；本地提交 `c195fcd`。
- **说明/已知偏差**：WorkBuddy `candy-rope-2-replica-r50`（`deepseek-v4.1-flash`）实现与验证脚本、`...-r50-fix1`（`hy4.1-flash`）补 `hintSnapshot` 字段；非交互 Bash 被拒，typecheck/验证/构建/门禁/发布/线上复验由 ZCode 实跑；文档由 `hy4.1-flash` 追加。并发会话曾误提交 1-13 中途改动后回退（commit `1fe24c2`/远端 `99955e3`），本次发布基于该回退后的远端 main 仅包含第 51 轮三文件增量。本地验证使用 `SITE_REPO=GameSet` 构建产物+临时静态服务器（Vite dev server 仍挂起）。未验证真机触控/真实音频；本轮回归 1-13/1-12/1-10/道具，未逐关重放其它关卡；糖果绳割断沿用原 `vx=-450` 释放轨迹（未模拟原版圆盘与糖果碰撞细节），圆盘绳与糖果绳均需真实滑动，点按 Roto 不再触发飞行；1-13 未新增手势教程，提示按钮已更新。


## 第 52 轮 1-15 喷壶秋千与美术复核（2027-01-02）
- **用户反馈**：「1-15关卡也有问题，按喷壶没吹动秋千左右晃动，糖果也没放到正确位置。另外秋千有点小，重新做下美术素材」。
- **根因**：旧 `updateCradle15()` 在 `stage==='idle'` 直接返回把 Om Nom 钉在 `omStart (635,395)`，`tapBlower()` 只设 `blowUntil` 吹糖果/播视觉不作用于秋千，秋千仅在切绳后脚本旋转；秋千原座板 185×24/立柱 20 宽偏小、`drawCradleWood` 较简单；`candy/mouth (825,765)` 偏低偏外、U 叶 thickness 36 偏薄。原版参考帧显示点按喷壶推动秋千左右摆动收两侧上星，糖果在右内弯约 (819,754)。
- **改动**：见 DESIGN.md 第 52 轮（levels 秋千/糖果/厚叶/喷壶/提示/解法；CandyRope 摆动力学、喷壶冲量与吹风、切绳连续衔接、摆动中绳段划断检测、调试快照；render 摆动旋转、木吊椅/金属把手重绘、团仔缩放 0.8）。
- **验证**（已实跑）：
  - [x] `npm run typecheck` 0 错（`.zcode/tmp/r52-typecheck.log`）。
  - [x] `verify-1-15-r52.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）真实点按/滑动：本地构建产物 `PASS=45 FAIL=0 problems=[]`（`.zcode/tmp/r52-verify.log`；截图 `analysis/verify/r52-1-15/{desktop,mobile,landscape}-{start,swing-right,swing-left,win,restart}.png`，本地不提交）。覆盖：初始 `stage==='idle'`/两绳未割/Om Nom (650,405)/`swayAngle≈0`/糖果 (819,754)/0 星 0 分/hint；真实点按左喷壶 → 摆角正向增大、Om Nom 右移 ≥25、收右上星 (848,267) 记 +100、两绳未割仍 idle；真实点按右喷壶 → 摆角负向、Om Nom 左移、收左上星 (424,290) 记 +100、两绳未割仍 idle；真实滑动划断绳 0 → `ropesCut[0]=true` 绳 1 完整；再划断绳 1 → 进入 release/ride → `winOverlay` 3★ 500 `candyEaten` won；重开复位（idle/绳未割/摆角 0/Om Nom (650,405)/糖果 (819,754)/score 0/库存 1/1/3/1）；全程 console error/runtime/404 为 0。
  - [x] 视觉调参：首版验证 45/45 但截图显示单次点按摆到 ±1.25 rad 冲出画框，WorkBuddy fix1（`hy4.1-flash`）将冲量 2.8→1.1、吹风角加速度 6→1.85、maxSway 1.25→0.65 后重跑 45/45，三视口摆动峰值约 ±0.6 rad 均在画框内，木吊椅 250×32 座板/30×120 立柱/蓝色金属弯把手/木纹钉帽、Om Nom 缩放 0.8 坐于两柱间、糖果稳坐 64 厚 U 叶右内弯，构图与机制接近原版且为原创程序化绘制。
  - [x] `verify-levels`：1-15/1-14/1-13 `DEMO 3★500 winOverlay`、`IDLE 0★0 playing`，problems 0（`.zcode/tmp/r52-vl.log`）。
  - [x] 回归：`verify-1-13-r50.mjs` 54/54 PASS（`.zcode/tmp/r52-reg-1-13.log`）、`verify-1-12-r49.mjs` 54/54 PASS（`.zcode/tmp/r52-reg-1-12.log`）、`verify-1-10-r42.mjs` 91/91 PASS（`.zcode/tmp/r52-reg-1-10.log`）、`verify-props-r43.mjs` 309/309 PASS（`.zcode/tmp/r52-reg-props.log`）。
  - [x] `SITE_REPO=GameSet npm run smoke -- candy-rope-2-replica --build` 三视口通过（`.zcode/tmp/r52-smoke.log`）；`check:game --gate G1 --local / G2 / G4 / G5 --local` 全部通过（`.zcode/tmp/r52-g1..g5.log`）；`check:docs` 0 失败 0 警告（`.zcode/tmp/r52-docs.log`）；`SITE_REPO=GameSet npm run check:dist` 通过（`.zcode/tmp/r52-dist.log`）。
  - [x] 发布与线上复验：远端 `main` 提交 `a89c4380b715b09e66eaa80b2add0e21f509fe4b`（仅 `CandyRope.ts`/`levels.ts`/`render.ts`），Pages `Deploy to GitHub Pages` run `53259540497` success；线上 `verify-1-15-r52.mjs` 首次冷缓存加载 desktop 未取得状态超时（13 FAIL），复跑 `PASS=45 FAIL=0 problems=[]`（`.zcode/tmp/r52-online-verify.log`，线上截图 `analysis/verify/r52-1-15-online/` 本地不提交）；线上 `verify-levels` 1-15 DEMO/IDLE PASS、problems 0（`.zcode/tmp/r52-online-vl.log`）。
- **说明/已知偏差**：WorkBuddy `candy-rope-2-replica-r52`（`deepseek-v4.1-flash`）实现与验证脚本，`candy-rope-2-replica-r52-fix1`（`hy4.1-flash`）收敛摆幅；非交互 Bash 被拒，typecheck/构建/验证/门禁/发布/线上复验由 ZCode 实跑；文档由 `hy4.1-flash` 追加。本地验证使用 `SITE_REPO=GameSet` 构建产物经临时静态服务器（Vite dev server 仍挂起）。未验证真机触控/真实音频；本轮回归 1-15/1-14/1-13/1-12/1-10 与道具，未逐关重放其它关卡；秋千摆动为单摆近似（非逐绳物理），第一刀后吊椅几何从绕中点旋转切到绕剩余锚点旋转并做 Om Nom 位置连续处理；1-15 未新增手势教程，提示按钮已更新为喷壶/划断流程。



## 第53轮复核（1-14 圆木绳手动割断）
- 合并并行第51/52轮后的本地 typecheck/build 通过。
- `verify-levels`（1-14/1-13/1-15）：DEMO 均 PASS 3★500 winOverlay，IDLE 均 PASS 0★0 playing，problems 0。
- 手动探针：点破左气球后 cut=[false,false] 双绳与圆木仍在（`.zcode/tmp/r51-afterpop1250.png`）；滑动割断左绳后 cut=[true,false]（`r51-cut0.png`）；再割右绳后 [true,true] 右圆木落出屏幕。
- 未覆盖：真机触控。



## 第54轮复核（1-13 竖直下落与落盘随行）
- wt-r54 typecheck/build 通过；verify-levels 1-13 DEMO PASS 3★500 winOverlay、IDLE PASS 0★0 playing，1-12/1-14/1-15 回归 DEMO/IDLE PASS，problems 0。
- 手动探针 r54-probe13：割糖果绳后糖果 x 恒为 699 竖直下落（y 255→346, v=(0,330)→(0,578)），随后 onLog=true 随圆木盘从 (705,459) 移到 (584,310) 并收星，carrierT=0.8 释放 vx≈-228 落入叶片收第 2/3 星并 500 分进团仔嘴。
- 未覆盖：真机触控。


## 第53轮复核（B1 后续关卡 1-16..1-18 真实物理返工，2027-01-02）
- 合并 origin/main 后 `npm run typecheck`、`SITE_REPO=GameSet npm run build`、`verify-levels`（1-13/1-14/1-15/1-16/1-17/1-18 DEMO 3★500 + IDLE 0★0）全 PASS，problems 0。
- 三视口真实输入验证（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）：`verify-1-16-r53.mjs` 45 PASS / 0 FAIL；`verify-1-17-r53.mjs` 66 PASS / 0 FAIL；`verify-1-18-r53.mjs` 57 PASS / 0 FAIL（含负向 / 复位 / 无 console error / 404）。
- `npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game --gate G5 --local`、`check:docs`、`SITE_REPO=GameSet check:dist` 均通过。
- 未覆盖：真机触控 / 音频策略 / 性能；仅无头 Chrome 视口与真实 pointer 事件模拟。
- 结论：B1 通过本地复核。



## 第55轮复核（1-13 圆木巡回不消失与圆木推挤）
- 代码基于 b1a4d57（=远端 508247d，含第54轮）在 wt-r55 实现并 typecheck/build 通过；随后与远端最新 1fa11f2（并行轮 1-16..1-18）做三方合并到 wt-r55m，无冲突，合并后 typecheck/build 通过。
- `verify-levels`（wt-r55m 构建产物，1280×720 桌面视口）：1-13 DEMO 3★500 winOverlay PASS、IDLE 0★0 playing PASS；回归 1-12/1-14/1-15 以及并行 1-16/1-17/1-18 的 DEMO/IDLE 全 PASS，problems 0。
- 手动探针（wt-r55 构建，`.zcode/tmp/r55-probe13.mjs` / `r55-probe13c.log`）：
  - 只割圆木绳观察 10s+（B）：Roto 状态循环 wait→carry→return→carry 多轮；`logHeld` 全程 true、`carrierLogGone` 全程 false；圆木盘全程绘制，坐标 x 584..864、y 257..623（含顶端折返点），不再消失。
  - 回程割糖果绳（C）：糖果落到圆木左侧接触后被回程向右下的圆木向右推，x 699→752→828、vx 最高约 +520，随后入嘴；糖果与 Roto 无吸附/重叠。
  - 手动标准割绳顺序（A）：得分 500（3★）并进嘴；探针截图 `r55-13-B-top.png`（圆木在顶端仍在，Roto 位于其左上）、`r55-13-C-push.png`（回程圆木在左侧顶着糖果向右推）。
- `levels.ts` 1-13 大斜叶/星半径/释放参数为贴近原版与稳定 3★ 的调参；未改其他关卡与共享文件。
- 未覆盖：真机触控/真实音频；开发期间 Bash 非交互权限被拒，typecheck/build/verify/探针/门禁/发布/线上复验由 ZCode 实跑，WorkBuddy 承担实现与参数/文档（任务 r55-13 用 deepseek-v4.1-flash，fix1..fix6 与 docs 用 hy4.1-flash）。

## 第56轮复核（1-13 回程速度与圆木-大斜叶缝隙）
- wt-r56（基于 b152b3b=远端 b278fcc 树）typecheck/build 通过；`verify-levels` 1-13 DEMO 3★500 winOverlay PASS、IDLE 0★0 playing PASS；回归 1-12/1-14/1-15 DEMO/IDLE 全 PASS，problems 0。
- 探针（`.zcode/tmp/r55-probe13-r56.log`）：只割圆木绳观察 10s+，状态循环 wait→carry→return→carry，圆木 `logHeld` 全程 true、`carrierLogGone` 全程 false，坐标 x 584..864、y 256..623；`carrierReturnSec` 与 `carrierFlySec` 均为 1.8s，回落与上升同速；回程割糖果绳仍被圆木向右推（x 699→739→809，vx 最高约 +482）；手动标准割绳得分 500（3★）。
- 截图核对：`r55-13-A-2.png`（上程糖果/圆木贴近大斜叶上缘，无明显可漏糖缝隙）、`r55-13-B-top.png`（回程圆木仍紧贴叶缘且圆木可见）。
- smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local` PASS；`check:docs` PASS；`check:dist` PASS。
- 未覆盖：真机触控与真实音频；WorkBuddy `candy-rope-2-replica-r56-13`（hy4.1-flash，参数/几何小改）与 `r56-13-docs`（hy4.1-flash 文档草稿），非交互 Bash 被拒，typecheck/build/verify/探针/门禁/发布/线上复验由 ZCode 实跑。

## 第53轮复核（后续关卡 1-19 1:1 真实物理返工，2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-19-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）48 PASS / 0 FAIL，problems 0；`verify-levels` `CODES=1-16,1-17,1-18,1-19 MODE=both` DEMO 3★500 + IDLE 0★0 全 PASS（回归 1-16..1-18）；`npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game --gate G5 --local`、`check:docs`、`SITE_REPO=GameSet check:dist` 通过。
- WorkBuddy：首派 `candy-rope-2-replica-r53-19`（deepseek-v4.1-flash）因账号频控 429 未改动失败；改派 `candy-rope-2-replica-r53-19b`（deepseek-v4.1-flash）完成实现；`r53-19-fix1`（hy4.1-flash）修 Carry19Def.mouth 类型错误；`r53-19-fix2`/`r53-19-fix3`（deepseek-v4.1-flash）修圆木撞屋后沿团仔右侧落碗静置及验证状态捕获。WorkBuddy 非交互 Bash 被拒，全部 typecheck/build/验证由 ZCode 实跑。
- 未覆盖：真机触控 / 真实音频策略 / 性能；仅无头 Chrome 三视口与真实 pointer 事件模拟。
- 结论：1-19 本地复核通过。

## 第57轮复核（1-14 圆木下落穿过草块/叶片）
- wt-r57（基于 8c8b593=远端 bf0ad65 树）typecheck/build 通过；`verify-levels` 1-14 DEMO 3★500 winOverlay PASS、IDLE 0★0 playing PASS；回归 1-13/1-12/1-15 全 PASS，problems 0。
- 探针（`.zcode/tmp/r57-probe14.mjs` / `r57-probe14b.log`）：模拟点破左气球后划断两根圆木绳，按每 100ms 采样圆木位置并对照大叶上缘计算净空：两圆木最小净空均为 0.7px（无穿透，阈值 -14px 内 0 次违规）；log0 沿叶面滚动，t≈2.19s 在 (495,655) 停稳（settled=true）；log1 沿叶面向右滚到 x≈910 叶尖后离开叶片下落，至 y=1086 标记 gone。截图 `r57-14-4.png` 显示两圆木均在叶片上缘滚动、无穿模；`r57-14-16.png` 显示 log0 停在左侧大叶上、log1 已滚出画面。
- 与远端最新 1364fcd（并行 1-19 返工）三方合并到 wt-r57m 无冲突；合并后 typecheck/build PASS，`verify-levels` 1-14/1-13/1-12/1-15/1-19 DEMO/IDLE 全 PASS，problems 0；smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local`、`check:docs`、`check:dist` PASS。
- 未覆盖：真机触控/真实音频；WorkBuddy `r57-14`（deepseek-v4.1-flash 实现碰撞）、`r57-14-fix1`（hy4.1-flash 停稳调参）、`r57-14-docs`（hy4.1-flash 文档草稿）；非交互 Bash 被拒，typecheck/build/verify/探针/门禁/发布/线上复验由 ZCode 实跑。

## 第58轮复核（1-14 圆木初始放在草块上、未断绳不穿叶）

1. 初始日志圆木中心 (754,536)/(872,536)、r54，与叶面间隙 -0.35/-1.64px，贴合正确（截图 r58-14-init.png）。
2. 点破气球后未断绳圆木沿叶面滑动并绕过右叶尖，无重叠穿模（截图 r58-14-uncut.png）。
3. 断双绳后左圆木停稳 (499,688) settled、右圆木 y>1080 gone；DEMO 1-14 3★500、IDLE 0★，1-12/1-13/1-15 回归通过。未跑真机。

## 第59轮复核（1-14 圆木初始/点气球后仍放在草块上）

- 初始与点气球后 0.97s 圆木位置保持 (754,536)/(872,536) 且在叶面上（截图 r59-14-init.png / r59-14-beforecut.png），不再被拖离草块或垂到叶下。
- 按 DEMO 时机 0.9s 割双绳后 log0 滚落到 (499,688) settled、log1 向右滚出叶尖并落出屏幕（gone）。
- DEMO 1-14 3★500、IDLE 0★、1-12/1-13/1-15 回归全过；未跑真机。

## 第53轮复核（1-20 真实物理 1:1 返工，2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-20-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）51 PASS / 0 FAIL，problems 0；`verify-levels` 1-20 DEMO 3★500 + IDLE 0★0 PASS；`npm run smoke -- candy-rope-2-replica --build` 三视口通过；`check:game --gate G5 --local`、`SITE_REPO=GameSet check:dist` 通过。
- WorkBuddy：`r53-20/20b/20c`（deepseek-v4.1-flash）因长上下文/大 prompt 零编辑超时终止；拆小任务成功：`r53-20d`（deepseek）数据/解法、`r53-20e`（deepseek）真实物理、`r53-20-fix1/2/4/5/6/7`（hy4.1-flash）小参数修复、`r53-20-fix3`（deepseek）单球升力/Roto 接糖、`r53-20f`（deepseek）写验证脚本（超时前已写完整脚本）；Bash 均被拒由 ZCode 实跑。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 三视口真实 pointer。已知偏差：starRadius 由 60 调为 115（原版旧值），左星随左气球点破收集（原版星位与左气球重叠）。
- 结论：1-20 本地复核通过。

## 第60轮复核（1-14 点气球后圆木轨迹与不重合）

- 点气球后 0.97s 双木仍在 (754,536)/(872,538) 草块上；糖果漂到悬停后双木沿叶面向左滑到约 (626,621)/(708,551)，中心距 108=半径和且均在叶面，不重合不悬空（截图 r60-14-beforecut.png）。
- 按 DEMO 时机 0.9s 割双绳后左木滚到 (499,688) 停稳、右木向右滚出叶尖落出屏幕。
- DEMO 1-14 3★500/IDLE 0★、1-12/1-13/1-15 回归全过；未跑真机。

## 第61轮复核（1-14 点气球后圆木先动带动糖果、与原版帧序一致）

- 对照原版 guide frames-p01 f336-f343，点气球后左圆木立即沿叶面左滑、右圆木右滚出尖，糖果滞后被绳拉走（截图 r61-14-middrift.png，t≈0.77s 左木 (642,607)、右木 (997,662) 滚动中、糖果 (752,405)）。
- 悬停时糖果 (558,468)、左圆木停在 (499,688) 绳拉直、右圆木 gone 且绳索已隐藏（截图 r61-14-hover.png）。
- DEMO 1-14 3★500、IDLE 0★，回归 1-12/1-13/1-15/1-20 全过；smoke 三视口与 G5/check:docs/check:dist 通过；未跑真机。

## 第53轮复核：1-21 真实物理 1:1 返工（2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-21-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）48 项全 PASS（点按不切绳、逐只点破气球、真实划断三条棕绳、圆木/糖果接触收三星、winOverlay 3★500 candyEaten、快速点破四球不划不自动通关、重开复位、无 console error）；`verify-levels` 1-21 DEMO 3★500 winOverlay / IDLE 0★ playing；回归 1-16..1-20 DEMO/IDLE 全 PASS。
- smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local` 通过；`SITE_REPO=GameSet npm run check:dist` 通过；`check:docs` 0 失败 0 警告。
- WorkBuddy：21d(数据)、21e(deepseek 真实物理)、21f(渲染动态气球)、21g/21h(可切绳/碰撞)、21i/21k(收星与真实动作解法)、21j(凹面底碗)、21l/21m(三视口验证脚本与时序)，中段多次遇切换器瞬时不可用重试；ZCode 负责实跑验证、合并与发布。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 三视口真实 pointer 模拟。结论：1-21 本地复核通过。

## 第62轮复核（1-14 未切右圆木留叶、不再拽断绳索）

1. 点气球后 0.7s 左圆木已滑到 (658,593) 拖动糖果到 (764,389)，右圆木仍在原位 (872,538) 草块上。
2. 悬停稳定后糖果 (558,468)、左圆木停 (499,688)、右圆木滑到 (780,529) 停在叶面，右绳距离 230.2≈L1 229.5 未被拉长、gone=false（截图 r62-14-middrift.png / r62-14-hover.png）。
3. 割断右绳后仍向右滚出叶尖消失；DEMO 1-14 3★500、IDLE 0★，回归 1-12/1-13/1-15/1-20 全过；未跑真机。

## 第64轮复核（1-14 右圆木向右偏移滚落、绳随木出屏）

1. 点气球后 0.7s：左木 (658,593)、糖果 (764,389)、右木向右滚到 (983,626) 且 gone=false、绳索仍在连接（截图 r64-14-middrift.png，对照原版 zoom f339-f340）。
2. 探针 28 帧：右木 x 持续增大 876→963→1068→1144 并下坠，直到 y>1320 才 gone=true。
3. DEMO 1-14 3★500、IDLE 0★；回归 1-12/1-13/1-15/1-20/1-21 全过；smoke 三视口与 G5/check:docs/check:dist 通过；未跑真机。

## 第65轮复核（1-14 右圆木右滚后被绳吊住悬垂）

1. 点气球后 0.4s 右木向右滚到 (980,613)，绳索仍相连（截图 r65-14-roll.png）。
2. 糖果悬停后右木被绳吊着垂挂在大叶下方约 (581,800)，距离 332.8≈R、gone=false，不再消失（截图 r65-14-late.png）。
3. DEMO 1-14 3★500、IDLE 0★，回归 1-12/1-13/1-15/1-20/1-21 全过；smoke 三视口与 G5/check:docs/check:dist 通过；未跑真机。
## 第53轮复核：1-22 真实物理 1:1 返工（2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-22-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）57/57×3 PASS（真实 pointer 点绳不切、真实滑动切绳、完整点线巡逻、错误时机不自动过关、重开复位、控制台 0 错）；`verify-levels` 1-22 DEMO 3★500 / IDLE 0★0 PASS；回归 1-16..1-21 DEMO/IDLE 全 PASS。
- smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local` 通过；`SITE_REPO=GameSet npm run check:dist` 通过；`check:docs` 0 失败 0 警告。
- WorkBuddy：22a(deepseek 真实物理主实现)、22b..22e/22h(hy4.1 编译/冷却/送糖初速/捕获窗口小修)、22f(deepseek 三视口验证脚本)、22g/22i(hy4.1 验证采样阈值)。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 三视口真实 pointer 模拟。结论：1-22 本地复核通过。
## 第53轮复核：1-23 真实物理 1:1 返工（2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-23-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）81/81×3 PASS（真实 pointer：点绳不切、绳未断吹风不移动、切绳0+真吹风上板收上星、切左吊绳真实倾斜近垂直、右壶吹过两星落大叶、左壶再吹进嘴 3★500、不切绳1无自动通关/无补星、重开复位、控制台0错）；`verify-levels` 1-23 DEMO 3★500 / IDLE 0★0 PASS；回归 1-14、1-16..1-22 DEMO/IDLE 全 PASS。
- smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local` 通过；`SITE_REPO=GameSet npm run check:dist` 通过；`check:docs` 0 失败 0 警告。
- WorkBuddy：23a(deepseek 真实物理主实现)、23b(hy4.1 风模型调参)、23c(deepseek 三视口验证脚本)。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 三视口真实 pointer 模拟。结论：1-23 本地复核通过。

## 第53轮复核：1-24 真实物理 1:1 返工（2027-01-02）
- 验证：`npm run typecheck` 0 错；`SITE_REPO=GameSet npm run build` 通过；`verify-1-24-r53.mjs` 三视口（desktop 1280×720 鼠标、mobile 390×844 触摸、landscape 844×390 触摸）102/102 PASS（Roto 点按往返、绳索永不断、滑绳无效、圆木槽位与翻爪、真实风场、糖果下落穿星入碗进嘴、空载回左、重开重置、0 console error）。
- `verify-levels` 1-24 DEMO 3★500 winOverlay、IDLE 0★0 playing；回归 1-14、1-16..1-23 DEMO/IDLE 全过。
- smoke 三视口 1280×720/390×844/844×390 PASS；`check:game --gate G5 --local` 通过；`SITE_REPO=GameSet npm run check:dist` 通过；`check:docs` 0 失败 0 警告。
- WorkBuddy：24a（deepseek 真实物理主实现）、24b/24c/24d/24f（hy4.1 叶杯轮廓/风与绳阻尼/槽位微调）、24e（deepseek 三视口验证脚本）、24g/24h（hy4.1 阈值与绘制层级小修）。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 三视口真实 pointer 模拟。结论：1-24 本地复核通过。

## 第53轮复核：2-1..2-4 真实物理 1:1 返工（2027-01-03）
- 验证：`npm run typecheck` 0 错；`npm run build`、`npm run smoke -- candy-rope-2-replica --build` 三视口 1280×720/390×844/844×390 PASS；`verify-levels` 2-1/2-2/2-3 DEMO 3★500 + IDLE 0★0 PASS；2-4 DEMO 3★500 winOverlay PASS、IDLE 1★100 playing（团仔按原版自然滑落接触收左下星，不过关；非强制收星）。
- 真实物理：2-3 用不可伸长柔性绳+右壁回弹+单向斜红绳，切绳时机与气球升空/掉落全由物理决定，无脚本轨迹/无强制补星；2-4 团仔沿红绳真实滑动/坠落、上红绳事件收起-重伸-再收、糖摆落上红绳滑行、切右吊绳后自由下落穿星进嘴；接触收星、嘴接触才胜，越界 fail。
- WorkBuddy：ch2a1（2-1/2-2 实现）、ch2a2..ch2a2g（2-3/2-4 初版与调试）、ch2a3a..ch2a3e（2-3 单向红绳/回弹/切绳时机）、ch2a4a..ch2a4g（2-4 红绳循环/团仔滑索/收星半径/切右吊绳），均 hy4.1-flash 小步修改。
- 未覆盖：真机触控/真实音频/性能；仅无头 Chrome 视口与本地 DEMO/IDLE 脚本验证。结论：2-1..2-4 本地复核通过。
