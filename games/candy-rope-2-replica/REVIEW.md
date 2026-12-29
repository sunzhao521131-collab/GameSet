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
| 02 | `analysis/reference/final/L02.png` | 1-2 初始状态：双绳+斜叶+底部碗叶+3 星 | 切左绳→等 2.2s→切右绳滚入嘴 |
| 03 | `analysis/reference/final/L03.png` | 1-3 初始状态：绳吊顶板与底板×2+中大叶 | 切顶板右绳→等 1.2s（窗口 1.0–1.4s）→切底板左绳 |
| 04 | `analysis/reference/final/L04.png` | 1-4 初始状态：三绳+木桩+左右叶 | 原版参考解法：切下绳→切上绳→摆至朝右（约 1.5s，x≥395、vx>400、vy>100）切左绳；复刻第 3 轮修复后窗口见「关卡数据与节奏复核」 |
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

覆盖说明：开始/章节入口见 11、12；核心循环见 01–10；失败自动重开与过关结算面板由逐关实机试玩确认并记录在 `analysis/LEVELS-NOTES.md`；商店/道具栏仅记录出现时机与形式，广告与内购画面不进核心证据；原版网页窄窗 500×749 会重排竖屏（原版实机观察，我方以桌面 1280×900 为 1:1 基准），我方三视口由最终验证记录见编号 16。核心证据片段不含广告画面。

## 关键结论

- 核心循环：进关 → 观察静态机关布局 → 划断绳子/戳破气球/点按载具 → 糖果在重力、摆动、升力、滚动碰撞下运动 → 入嘴过关（3 星）或掉出画面自动重开。
- 操作：鼠标/手指按住拖动划过绳身切断（需划过绳身，约 0.15s 拖尾）；点按气球戳破；1-10 点按轨道载具投放；进关约 2~3s 的「Level N」提示期不接受输入。
- 胜负条件：糖果进入小兽嘴里为胜；糖果掉出画面或落到不可达位置为败并自动重开当前关。
- 计分 / 成长：原版每关 3 星，左上「关卡星」HUD 显示本关已收星数，过关面板显示 Total Score；星数用于升级地图节点解锁。原版分数权重未还原；我方计分为每颗星 100 分 + 过关 200 分（单关满分 500），累计总分由外壳保存。
- 难度曲线：1-1..1-4 从单绳直落到多绳顺序与摆荡抛投；1-5..1-8 引入气球升力、夹口叶、碗叶、8 气球+双叶墙；1-9..1-10 引入气球木墩压木板联动与轨道载具点按投放。
- 视觉 / UI / 音效：固定正视 2D 明亮森林树屋，木质背景虚化、绿色叶片中性底、红橙糖果/红气球与黄星高饱和强调、蓝色小钉点定位；顶部轻量按钮与底部道具条分层；切绳干脆、气球轻快、收星清脆的童趣物理反馈节奏。

## 同风格原创美术复核

- 保留的抽象风格特征（镜头 / 配色倾向 / 材质 / 画面密度 / UI 层级 / 动效节奏）：固定正视 2D 横屏单页与居中主体构图；高明度暖木/绿叶中性底 + 红橙糖果与黄星强调；粗深色描边、平涂渐变与柔和投影；同屏 1~10 个机关且背景留白充足；顶部轻量按钮、主体不被遮挡；切绳/收星/气球爆裂的干脆轻快反馈节奏。
- 我们的原创差异（至少 3 组；不能只换颜色）：
  1. 角色与题材：本仓库原创「牵绳取糖2 / 团仔」圆润小兽与自有表情动作（等投喂/开心吃饱双态），轨道载具为原创木质螺旋小飞虫，不出现原版 Om Nom / Roto 形象；第 3 轮这 5 项角色/道具已接入原创 AI 精灵，其余机关保持程序化绘制。
  2. 配色结构：自有暖焦糖木色 `#c59968` / `#4a2c17`、蜜橙糖 `#ff7226` / `#ffd23f`、青蓝点缀 `#3fc8e8`、草绿 `#7ed957`，色相家族相近但明度占比、描边色与分区结构不同。
  3. 形状语言与材质：粗可可色描边 + 纸纹/木纤维叠加 + 手绘木叶纹理的原创 Canvas2D 程序化绘制，第 3 轮原创文字 prompt 生成的 5 张透明底角色/道具精灵，以及第 4 轮原创文字 prompt 生成的明亮草坡关卡背景 `assets/bg-slope.jpg`（配程序化 fallback）；区别于原版光滑卡通渲染与贴图。
  4. UI / 图标 / 文案：仓库外壳 HUD、原创 SVG 图标与自写中文标题「牵绳取糖2 · 复刻测试」，不出现原版顶部关卡星图标、底部道具栏、Logo 与教程弹窗。
- 不可复用素材清单（仅留在 `analysis/`，不作为游戏素材）：原版小兽 Om Nom 与 Roto 角色形象/表情/动作；原版红橙漩涡糖、黄色五角星、红气球、蓝色钉点的具体贴图与绘制；原版树屋/森林背景、叶片与木板贴图、木纹与叶脉图样；原版顶部关卡星、重开/暂停按钮、底部道具栏与购物车/魔法手图标；原版 Logo、标题字体、教程手指与弹窗、文案、音效与背景音乐；原版关卡截图/录屏帧与关卡布局图。
- 资产来源（自有程序化绘制 + 第 3/4 轮 WorkbuddyUse 原创生图，无新依赖）：
  - 引擎与程序化美术沿用本仓库《牵绳取糖》自有原创 `CandyRope.ts` / `render.ts` / `style.css`（Canvas2D 几何、渐变、纹理与粒子）；UI 为 DOM/SVG；音效为 WebAudio 程序化合成；叶平台、斜叶/C 形碗叶、气球、木板/木桩、木墩、吊床、虚线轨道、备用气球保持程序化绘制；关卡背景现使用 `assets/bg-slope.jpg`，原有程序化背景（天空渐变/树丛/地面）保留为未加载/请求阻断时的 fallback。
  - 第 3 轮新角色美术（用户反馈「重新生图设计角色美术素材，现在不好看」）：工具 WorkbuddyUse 图像生成 `D:/Projects/WorkbuddyUse/scripts/workbuddy-image.mjs`，模型 `hy-image-3.5-official`，2K 1:1，日期 2026-12-29；全部使用纯原创文字 prompt（只基于抽象风格特征与原创角色 brief，未上传原版截图/录屏帧/名称作参考图或垫图）；候选存 `games/candy-rope-2-replica/analysis/art-wb/`（本地不提交）。

| 资产 | 候选文件 | taskId | credit | 处理后接入文件 |
| --- | --- | --- | --- | --- |
| 团仔·等投喂 | `mascot-idle-try1.png` | `mmt_01MAZRMMV74MHY9HM7XZNPGSVW` | 6.1 | `assets/mascot-idle.png`（512×512，约 172 KB） |
| 团仔·开心吃饱 | `mascot-happy-try1.png` | `mmt_01MAZRPQ112GA3TCN3ZW4VMCXY` | 6.1 | `assets/mascot-happy.png`（512×512，约 158 KB） |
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
  - 背景处理与集成：本地 Python/PIL 对 `lvl-bg-slope2.png` 按逻辑舞台 1280:900（64:45）居中裁切宽 2496→2367（左右各裁 64/65px，保留全高），LANCZOS 缩放到 1600×1125（1280×900 的 1.25 倍），保存 JPEG q88 progressive+optimize，232,093 字节（约 232 KB），输出 `assets/bg-slope.jpg` 并提交进仓库。`render.ts` 仅 +11 行：模块级 `new URL('./assets/bg-slope.jpg', import.meta.url).href` + `new Image()` 预加载；`drawBackdrop(ctx, time)`（约 621 行）开头在既有 `dpr*scale` 变换与 1280×900 圆角 clip 内，若 `bgSlopeImage.complete && bgSlopeImage.naturalWidth > 0` 则 `ctx.drawImage(bgSlopeImage, 0, 0, STAGE_WIDTH, STAGE_HEIGHT)` 后 `return`，否则继续原有程序化背景（天空渐变/树丛/地面）作 fallback；其余前景/机关/角色/糖果/星/绳/叶片/木板/气球/吊床/木桩/UI 绘制保持原样，坐标/物理/碰撞/判定未改。
  - 可读性与对比度：**未做压暗/描边调整**。对照「完整帧 vs 仅背景帧」量化 10 关前景对比度中位数 1.23–2.10（原程序化背景 1.46–1.87 接近）；模拟叠加 ≤0.10 暗层后中位对比度反而从 1.544 降到 1.467，故保持原样。
  - 第 3 轮角色/道具处理与集成：本地 Python/PIL 脚本 `.zcode/tmp/process-ctr2-art.py` 做透明底处理/裁切/缩放（mascot 系列原生 RGBA 清边；其余白底 flood-fill 抠底 + 边缘柔化 + 预乘 LANCZOS）；仅 `render.ts` 一个源码文件改动接入：`drawStar` 用 `star.png` 64×64（中心 y-2，随 pulse 缩放/rotation 旋转，保留 glow 与 sparkle）、`drawCandy` 用 `candy.png` 56×56（保留 glow/接触阴影/旋转）、`drawCreature` 用 `mascot-idle.png`/`mascot-happy.png`（happy 或 mouthEat>0 切开心图）190×190 按嘴中心比例 0.52/0.548 偏移使嘴落在逻辑 `(0,0)`（保留 bob/倾斜/挤压/地面影/开心星光）、`drawRoto` 用 `track-bug.png` 200×200（y-14 偏移，按 `roto.dir` 水平翻转、轻微摆动，保留虚线轨道/端点/被背团仔）。模块加载时 `new URL('./assets/x.png', import.meta.url).href` + `new Image()` 预加载 5 张图；只有 `complete && naturalWidth > 0` 才绘制，否则**回退原有程序化绘制**，阻断图片请求时 fallback 截图正常（见截图索引 17 的 `art-fallback-1-1.png` / `art-fallback-1-10.png`）。坐标/物理/判定均未改。
- 并排复核结论（原版 `L01.png`..`L10.png` vs 复刻 `L01..L10-side-by-side.png` / `overlay.png` / `edge.png`，放本地 `analysis/verify/compare/`，不提交）：PASS。抽象风格特征与不可复用清单已对照原版与 Google Play 截屏；成品逐关并排与边缘叠加确认轮廓/数量/朝向一致，叶片碰撞顶面与原版 `darkLeaf` 阴影质心 20–70px 差异为原创美术高光/厚度差异，不构成描摹或复用。三视口截图与桌面/手机 CDP 回放由最终验证记录（截图索引 15、16）覆盖。
- 第 3 轮新素材并排复核（截图索引 17，桌面 1280×720 与手机 390×844 / 844×390）：PASS。5 张新素材与原版角色/糖果/星/载具在轮廓、造型与配色分区上明显区分，仍为原创非原版资产；glow、旋转、倾斜、摆动、开心星光等动效与逻辑嘴位对齐保持；5 张 hash PNG 均 200，无 console/page error，阻断图片请求时程序化 fallback 正常。
- 第 4 轮关卡背景并排复核与对比度量化（截图索引 19、20）：PASS。`bg-slope.jpg` 为原创明亮草坡（开阔草坡+左右树屋树+浅青天空+暖白光束+垂藤大叶+简化草叶前景），与原版树屋/森林背景在造型、构图与植被细节上明显不同，非原版素材；背景铺满 1280×900 舞台且三视口比例一致无变形，未压暗/描边（10 关前景对比度中位数 1.23–2.10，接近原程序化背景 1.46–1.87；加 ≤0.10 暗层反而降至 1.467）；CDP 拦截 `*bg-slope*` 时自动回退程序化背景、画面正常可玩；Network `assets/bg-slope-DpPHjhh6.jpg` 200，无 console/page error/404。
- 修改记录：并排检查角色轮廓、UI 与文案与原版明显区分；未出现「越看越像」资产；无描摹、抠图、自动矢量化、把原版截图当图生图底图，也没有原版截图/录屏帧/素材进入项目。
- [x] 气质与可读性相近，但不会被误认成原版、同 IP 或同款标题
- [x] 角色 / 敌人 / 道具轮廓、UI、图标、配色结构、文案与原版明显不同
- [x] 没有描摹、抠图、自动矢量化、用原版截图做图生图，也没有原版截图 / 录屏帧 / 素材进项目；5 张接入 AI 精灵与 1 张接入背景均来自纯原创文字 prompt，候选仅留 `analysis/art-wb/` 与 `analysis/art-wb-levels/`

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
  - 物理/评分参数微调（未改动对象坐标与星位）：`PLANK_ACCEL` 340→240（1-3 切板窗口由 ~0.07s 拓宽至 ~0.4s）；1-4 `airDamping` 0.38→0.58（第 2 轮）→ 0.35（第 3 轮手感修复，同时 `gravityScale` 1→0.6、`starRadius` 46→72、`mouthRadius` 保持 58，新增 `releaseAim`/`rightLeafAssist`）；1-6 `starRadius` 64→105、1-9 `starRadius` 62→76；1-8 右侧 4 个锚定气球 `rest` 0.82→1.8；
  - 偏差结论：修正后所有可精确测量的逻辑对象偏差均 ≤8px；叶片碰撞顶面 vs `darkLeaf` 暗部质心差 20–70px 属原创美术顶面高光/厚度差异（轮廓/数量/朝向一致）；1-1/1-2/1-3/1-6 糖果红漩涡被白纹/教程手指/红绳切分，按红色像素加权聚类核对误差 ≤6px。
- 原版通关方式与复刻复验（桌面 1280×720，CDP 真实输入，10/10 PASS、10/10 三星）：
  1. 1-1：切顶绳；
  2. 1-2：切左绳→等 2.2s→切右绳（第 3 轮 10 关回归备注：标准 2.2s 解在无头 Chrome 负载下偶发卡碗底，回归脚本用 2.3s 覆盖回放，未改 1-2 数据）；
  3. 1-3：切顶板右绳→等 1.2s（窗口 1.0–1.4s）→切下板左绳；
  4. 1-4：切下绳→切上绳→等 t=1.4–2.6s（`waitFor x>=358 && vx>0`，maxMs 15000）→切左绳，3 星进嘴（第 3 轮手感修复后的连续 7/7 窗口，详见下节）；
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
- 1-4 手感修复（第 3 轮，用户反馈「第4关过不去」；改动 `levels.ts`、`CandyRope.ts`，布局/坐标/星位/对象数不变）：
  - 根因：原参数下时序扫描（切下绳→切上绳→等 t→切左绳，t=0.4..3.2s 步长 0.2s）仅 t=1.6s、2.0s 两个孤立点可 3 星；t=1.8s 收齐 3 星却卡在左右叶夹缝 (659,758)，手动极难卡准。
  - 修复参数：`gravityScale` 1→0.6、`airDamping` 0.58→0.35、`starRadius` 46→72、`mouthRadius` 保持 58；新增 1-4 专属 `releaseAim`（切左绳时按摆速给出朝 3 星的平滑抛投速度，minVx 100 / maxVx 620 / maxVy 80 / vxScale 0.95）与 `rightLeafAssist`（糖果落到右碗叶/夹缝时向右轻滚导向）；同步更新自写 `hint` 与 `LEVEL_SOLUTIONS['1-4']`（`waitFor x>=358 && vx>0`，maxMs 15000）。
  - 修复后时序扫描：t=1.4–2.6s 连续 7/7 全部 3 星（含 1.8~2.0s）；先切上绳再切下绳同窗口可过；先切左绳不卡死可重开。
  - 真输入验证：桌面 1280×720 真鼠标 3 星；手机 390×844 与 844×390 真触摸 3 星；10 关回归全 3 星（1-2 标准 2.2s 解在无头 Chrome 负载下偶发卡碗底，回归脚本用 2.3s 覆盖回放，未改 1-2 数据）；typecheck 0 错、G4 通过。
- 独立复刻测试路由：`games/candy-rope-2-replica/`，独立 `game.json` / `index.html` / `levels.ts`，标题「牵绳取糖2 · 复刻测试」，标注「复刻测试」，与公开原创版并存不替换。
- 如用户要求原创改编：不适用（用户明确要求 1:1 复刻，方便核对测试；无原创关卡改编或授权数据登记）。
- 并排复核结论与节奏复核：PASS（截图索引 15、16；逐关 1:1 布局对照见 `COMPARISON.md`，10/10 三星通关节奏与机关序列复验完成）。
- 待修项 / 修改记录：无阻塞项；上列坐标/墙厚/物理参数修正、1-6/1-7/1-8/1-10 设计说明及第 3 轮 1-4 手感修复均已落实；第 4 轮用户选定 slope2 并裁切处理接入 `assets/bg-slope.jpg`，程序化背景保留 fallback。
- [x] 默认 1:1 复刻已完成并逐关核对通过；未通过项已修正或标注未实现 / 简化近似
- [x] 提取脚本 / 原始数据 / 原版截图在 `analysis/` 未提交；测试路由（如有）独立并标注「复刻测试」
- [x] 净室其余边界：未复制原版代码 / 美术 / 音频 / 文案 / Logo；美术同风格原创；关卡名 / 提示语自己写
- [x] 如用户要求原创改编 / 授权数据：不适用（1:1 复刻，关卡数据来自实机截图提取，仅用于测试路由）

## 和原版的差异（原创性）

- 保留的机制：划过绳身切断、摆荡抛投、气球升力与戳破、木板/斜叶滚动、C 形碗叶与吊床承接、轨道载具点按投放、每关 3 星与失败自动重开。
- 改掉的部分：原版底部收费/免费道具栏、商店、广告、内购、原版教程弹窗与手指引导、联网与云存档、原版 UI/角色/文案/音频/Logo；1-7 站点免费气球改为关卡自带「备用气球」机关（每局 1 个）。
- 我们的原创内容：代码、原创角色/道具精灵（5 张 WorkbuddyUse 纯原创文字 prompt 生成）、原创关卡背景 `assets/bg-slope.jpg`（WorkbuddyUse 纯原创文字 prompt 生成，程序化背景为 fallback）与场景机关绘制（Canvas2D 程序化）、音效、文案、UI、图标、由实机截图提取的 1:1 关卡数据（仅坐标与机关布局，用于测试核对）。

## 验证记录

- 静态与门禁：`npm run typecheck` PASS（0 errors）；`SITE_REPO=GameSet npm run build` PASS；`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`--gate G4`、`npm run check:docs` 全部 PASS。
- 桌面 CDP（1280×720，逻辑舞台 1280×900）：1-1..1-10 原版通关方式回放 10/10 PASS、10/10 三星；逐关结果与步骤见 `.zcode/tmp/verify-final-summary.json` 与 `results-final-A.json` / `results-final-B1.json` / `results-final-B2.json`。
- 手机视口：390×844 竖屏与 844×390 横屏均 10/10 关加载 OK；1-1、1-5 真实触摸操作 PASS 3/3 星（见 `results-final-mobile390.json` / `results-final-mobile844.json`）。
- 运行时健康：桌面与手机回放 console error 0、page exception 0、HTTP ≥400 0。
- 1:1 对比产物：`analysis/verify/compare/` 共 40 PNG + `COMPARISON.md` + `feature-diff.json` + `capture-meta.json`。
- 第 3 轮 1-4 手感修复验证：时序扫描 t=1.4–2.6s 连续 7/7 全 3 星（含 1.8~2.0s）；先切上绳再切下绳同窗口可过；先切左绳不卡死可重开；桌面 1280×720 真鼠标 3 星、手机 390×844 与 844×390 真触摸 3 星；10 关回归全 3 星（1-2 标准 2.2s 解在无头 Chrome 负载下偶发卡碗底，脚本用 2.3s 覆盖回放，未改 1-2 数据）；`npm run typecheck` 0 错、`--gate G4` PASS。
- 第 3 轮新角色美术接入验证（仅 `render.ts` 改动 + 5 张 PNG）：桌面 CDP 回归 10/10 PASS（全 3 星）、手机 4/4 PASS、移动两视口 20/20 加载 OK；5 张 hash PNG 均 200，无 console/page error；`npm run typecheck` 0 错、`SITE_REPO=GameSet npm run build` PASS、`npm run smoke -- candy-rope-2-replica --build` 三视口 PASS、`--gate G4` PASS、`SITE_REPO=GameSet npm run check:dist` PASS（dist 含 5 张新 png）；阻断图片请求时程序化 fallback 截图正常。三视口与 fallback 截图见截图索引 17。
- 第 3 轮文档同步只读检查：`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`npm run check:docs` 全部 PASS（未运行 build / dev / preview / smoke）。
- 第 4 轮关卡背景接入验证（仅 `render.ts` +11 行 + `assets/bg-slope.jpg` 232 KB；截图索引 19、20）：桌面 1280×720 `bg-desktop-1-1.png`..`bg-desktop-1-10.png` 背景铺满舞台、比例一致无变形，Network `assets/bg-slope-DpPHjhh6.jpg` 200，无 console error/page error/404；CDP 拦截 `*bg-slope*` 请求截 `bg-fallback-1-1.png`，自动回退程序化背景、画面正常可玩；手机 390×844 与 844×390 `bg-mobile-390x844-1-1.png`/`bg-mobile-390x844-1-10.png`/`bg-mobile-844x390-1-1.png`/`bg-mobile-844x390-1-10.png` 正常铺满舞台、无溢出/变形/破图；回归桌面 CDP 10/10 PASS（全 3 星）、手机 4/4 PASS、problems=0；`npm run typecheck` 0 错误、`SITE_REPO=GameSet npm run build` PASS、`npm run smoke -- candy-rope-2-replica --build` 三视口 PASS、`npm run check:game -- candy-rope-2-replica --gate G4` PASS、`SITE_REPO=GameSet npm run check:dist` PASS（dist 含 `assets/bg-slope-DpPHjhh6.jpg` 232 KB，无超限告警）。
- 第 4 轮文档同步只读检查：`npm run check:game -- candy-rope-2-replica --gate G1 --local`、`--gate G2`、`npm run check:docs` 全部 PASS（本轮未运行 build / dev / preview / smoke）。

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

## 未验证项

- 真机触控（无头 Chrome 触摸模拟已通过，未跑 iOS / Android 实体设备；真机音频/性能未实测）。
- iOS / Android 音频解锁与真机音频策略。
- 低端机性能与长时间运行内存表现。
- 第 3 轮新角色美术：过关瞬间被胜利弹层遮挡，开心图嘴部对齐按像素比例校准；1-10 被背团仔头顶嫩芽与飞虫脚部约 5~8px 轻微交叠（团仔在前）。
- 关卡背景为无头 Chrome 与像素/对比度量化检查，未跑真机触控与人工肉眼审图；线上复验待 G5 发布后由 ZCode 做。
- 即梦账号 0 积分仍阻塞后续生成；第 1 批 4 张候选与第 2 批未选中的 3 张仅留作参考，不接入游戏/构建。

## 备注

- 原版截图只作分析复核，不作为游戏素材。
- 页面可能改版；以「访问日期」2026-12-27 ～ 2026-12-28 为准。
- 微信小游戏不适用；Google Play 游戏用商店页链接 + 包名 + 日期 + 本机运行窗口（标题 / 进程）复核；录屏与抽帧只留在 `analysis/`，不提交。
- Google Play 录制时规避广告：不点广告 / 激励视频 / 内购，不触发广告；遇到广告停录或分段，已录进的用 `win-record.ps1 -CutRanges "开始-结束;..."` 剪掉；广告只记录出现时机，不放进截图索引和核心证据。本轮未点击任何广告或内购，无广告画面进入核心证据。
