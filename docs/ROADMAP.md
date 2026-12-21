# GameSet 开发状态板

> 只由**发布负责人 / 整合会话**更新；其他会话只改自己的 `games/<id>/`。
> 每次阶段门禁（G0–G5）变化时更新一次，不要每个小改动都改。
> 人工列（阶段、负责人、分支、线上、备注）手写；自动列由 `npm run status -- --write` 生成。
> 线上写已部署的游戏链接；工作区未提交的改动不会自动上线。
> 最后更新：2026-12-21

## 人工状态

| id | 阶段 / 门禁 | 负责人 / 会话 | 分支 / worktree | 线上 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `jade-rings` | G5 已发布 | — | `main`（`0dcf8c9`） | <https://sunzhao521131-collab.github.io/GameSet/games/jade-rings/> | 玲珑解环：国风玉环解扣（60 关 6 章；本版（第六十一轮（2026-12-21），提交 `0dcf8c9`（含 `3cb5cc2` 与第六十轮 `d6a4322`），线上 JS `assets/games/jade-rings-B6Pq8BiT.js`）：第 3 关 `channelAxis` 拖动中不再「扫过即结算」——`LIVE_SETTLE_HOLD_MS=120` 原地停顿才实时解锁（`processDragFrame()` 仅记录对准候选 `holdAligned`，`checkDragHoldSettle()` 在无新指针输入 ≥120ms 时调 `settleDragLive`；指针移动即重置计时），扫过右锁 `29-33` 不误开、对准北锁 `26-29` 停顿即只松上锁；旧 59 关保持立即实时结算、松手 15° 吸附不变；`JadeRings.ts` +80/−28（未改 render/engine/levels）；`test-r61` 23/23 本地与线上 PASS、0 console error，`test-r54` 29/29、`test-r52` 33/33、`test-r59` 20/21（C1d 采样时序既有）、smoke/G4/G5/check:dist/check 全过；sha256 `cac76aee24957e58579a0afc33aad6d39841b81800cbd5732a52f47bdaa3d667`（227501 bytes），Pages run `50814606905` success；未验证真机触控 / Safari 音频 / 低端机帧率、完整 53 步未逐条重放；此前第六十轮 R60（2026-12-21，L 形长杆完全离箍才消除，提交 `d6a4322`，已含于当前 R61 线上构建）：第 3 关 3 根 `lLong` 长杆按 render.ts drawPin 几何算轴向间隙，正向阈值 #9 2.22R / #27 2.97R / #39 2.99R、反向 1.40/1.53/1.44R（直杆 `rod`/`redRod` 保持 `max(22,1.1R)`、粉弧不变），必须内尾端 / 弯脚端完全越过银箍才自动消除；`rodPulledOut()` 按 `slide` 符号取起点侧阈值、正反不混算，保留 R54 B1 / R55 实时消除语义；旧档迁移 `max(1.84, gapUnits(sign)+0.02)` 符号感知（直杆 #14 `-2.33R` 仍迁移、L 杆合法部分滑动不误删）；帮助「叁③」补充完全离箍说明；仅 `JadeRings.ts` +62/−18（未改 render/engine/levels）；`.zcode/tmp/test-r60.mjs` 本地与线上（R61 构建，含 R60）均 **40/40 PASS、0 console error**（前置会话注入只清挡环不改阈值）；独立 R60 bundle `assets/games/jade-rings-BymNd4U7.js` sha256 `694b2c81248b046e0befbc4ee9a4327329465735643e1c1df380b3022822f8b9`（226,745 bytes）、Pages run `50811824081` success；现线上 `B6Pq8BiT.js` sha256 `cac76aee24957e58579a0afc33aad6d39841b81800cbd5732a52f47bdaa3d667` 含 R60 帮助文案；回归 `test-r55` 20/20、`test-r54pin` 16/16、`test-r59` 21/21、`test-r54` 29/29、`test-r57` 24/24 全 PASS；typecheck / G4 / G5 --local / smoke 三视口 / check:dist / check 全过；`jade-rings-r60-review`（hy4flash-free）只读通过无阻塞；WorkBuddy 全免费 `hy4flash-free`；未验证真机触控 / Safari 音频 / 低端机帧率、完整 53 步未逐条重放、A9/D/F 需注入清不可消除环（真实玩法按锁规则自然解锁）；此前第五十八轮 R58（2026-12-21，手机转动手感优化 + 渲染精灵缓存，提交 `b4cedcb`，同发布含第五十九轮 R59 `f3f2b0b`）：用户反馈「手机上转动环有延迟，按住没马上跟着转、松开没马上停止」，对比原版手感后按阶段 A+B 实施（阶段 C 按真机数据再定，未改 `shared/`）；输入热路径改 `getCoalescedEvents()` 逐样本累计 + rAF `processDragFrame()` 统一做碰撞钳制 / 预览 / 实时结算，松手即停、删除 140 ms `rotateAnim`/`snapBack`（无回弹动画，被挡 / 取消当帧复位，普通松手保持浮点角不跳回整数角），保留 R45 实时结算与 R59 ±8° 收紧；`Sfx.ts` 改 WebAudio（手势内创建/resume `AudioContext` + 异步解码 7 个 wav、`AudioBufferSourceNode→GainNode` 播放并记录活跃 voice，HTMLAudio 回退）；`render.ts` 玉环静态层改每环精灵缓存（`CachedSprite`/`renderSprite()` 按 dpr 光栅化、设备像素对齐），`ringsLayer` key 只含 alive+gaps、拖动环单独逐帧绘，预览高亮改缓存前后动态叠加（`drawPreviewHighlights`）、`channelAxis` 残留锁单独锁精灵 + 局部矢量绘制，保持 R50/R52/R53/R57 语义与 R59 `smoothFade` 兼容；性能（390×844 DPR2 touch headless）未节流拖动平均 17.9ms / p95 18.1ms、CPU 4× 拖动平均 17.9ms / max 18.2ms / 0 longtask（R56 基线 4× 拖动平均 20.71ms、单帧最大 249.9ms 起拖尖峰消除），第 3 关密集盘面平均 17.9ms；线上 JS `assets/games/jade-rings-YI_asIGs.js` sha256 `c312a983c0bb988ec3e02875eac1cbac5ad64b0321f5b9c9907d178bc0ac2a3b`、Pages run `50797583386` success（本地 dist 与线上一致）；测试 `test-r58` 17/17、`test-r59` 21/21、`test-r54` 29/29、`test-r55` 20/20、`test-r56` 33/33、`test-r57` 24/24、`test-r52` 33/33 PASS、0 console error（线上 `test-r58` 17/17、`test-r59` 21/21），`test-r53` 11/14 为 R57 通道端 0.3 既有阈值问题；未验证真机触控延迟 / 手感、iOS Safari WebAudio/HTMLAudio 策略、低端机帧率、优化前同机 before 对比与原版逐帧录屏；此前第五十九轮（2026-12-21），提交 `f3f2b0b`：拖动中圆环转到锁 / 玉簪方向 ±8° 内才实时消除（`LIVE_SETTLE_DEG=8`；26° 仅拖动预览高亮、松手 15° 吸附不变；脱落角按与 `state.gaps` 同余 mod 4 的浮点锁方向对齐、不再停在擦边角），环与锁统一 `smoothFade` 平滑渐隐（环 `scale=1`、无放大 / 光环 / 粒子、legacy 锁同步渐隐，`LOCK_OPEN_MS=220` 不变）；本地与线上 `test-r59` 均 21/21 PASS、0 console error，bundle `assets/games/jade-rings-BQZUw07m.js` sha256 `a965ed3b…`，Pages run `50794424812` success；R48/R50/R53 旧断言（blue ratio 0.729 系 R57 通道端 0.3、r48 A4/E3 依赖旧 26° 提前实时结算）为既有 / 预期变更；此前第五十七轮（2026-12-21），提交 `d1f7f7c`（含第五十六轮 `7503948` 与文档 `d31c08c`）；第五十七轮修复「已松开的通道+轴锁扣通道端银箍 + 银条 alpha 0.3 淡化、轴端花芯实色」（仅 `render.ts` +4/−1，解决「环已消除但两把已松锁看起来还在」；`test-r57` 24/24 本地与线上、`test-r54` 29/29、`test-r52` 33/33，Pages run `50785351216`（`d31c08c`，含 `d1f7f7c`）success，线上 JS `assets/games/jade-rings-oa3zVBc8.js` sha256 `7db8f9dc…`；同发布含此前第五十六轮（2026-12-21），提交 `7503948`，含 `JadeRings.ts`+`render.ts`+`style.css`；同发布含第五十五轮（长杆件拖出银箍即时自动消除、无需松手；拖动中 `rodPulledOut` 共用判定 + `onPointerMove` 实时 `applyRodRemove`、松手兜底，存活宿主仅正向外拉 / 向内不消除，loose 粉弧改绝对位置 + crossed 保护，帮助「叁③」终稿；代码 `509512b` + loose/help 终稿随 `7503948` 合入；本地 / 线上 CDP `test-r55` 20/20 PASS、0 console error，Pages run `50784432407` success，线上 JS sha256 `7db8f9dc…`）、第五十七轮已松开通道+轴锁扣通道端淡化；线上 JS `assets/games/jade-rings-oa3zVBc8.js`）：用户反馈「我在手机玩感觉点击时环的响应有点卡顿，帮我查下原因，顺便加上显示帧率的功能」。根因：拖动时每帧 `paint()` 全量重绘棋盘底板（圆角裁剪 / 渐变 / `shadowBlur=16`）+ 全部玉环（每枚 `shadowBlur=R*0.2` / 渐变）+ 锁扣 / 杆件，手机 DPR2 下 390×844 → 780×1688 画布像素量约 1.32M；输入热路径每帧重复 `dragPreview()` 与 `getBoundingClientRect()`，`onPointerDown` 同步音频播放；外壳每帧清 WebGL 合成属共享层不可改。优化：`render.ts` 三层离屏缓存（静态底板只画一次、静止玉环 / 锁扣玉簪弧杆缓存、拖动环单独逐帧绘制；死亡 / 淡出 / 杆件拖动 / 随环旋转残留锁绕过缓存）；触屏 DPR 上限 1.5（画布 585×1266，像素约降 44%）、缓存画布坐标、拖动预览缓存；玩法 / 规则 / 画面观感不变。帧率显示：顶栏 `.jr-fps` 徽标用 `performance.now()` 真实 rAF 帧间隔约 500ms 窗口取整显示 `N FPS`，卷轴面板「帧率 · 开/关」按钮切换并持久化到 `Progress.showFps`（旧档缺省默认开）。验证：`npm run typecheck`、`check:game --gate G4/G5 --local`、`SITE_REPO=GameSet npm run build`、三视口 smoke、`SITE_REPO=GameSet npm run check:dist` 通过；本地 / 线上 CDP `test-r54` 29/29、`test-r55` 20/20、新增 `test-r56` 33/33 PASS、0 console error；线上 JS sha256 与本地一致 `7db8f9dc…`；390×844 headless 未节流 idle / 拖动平均 16.67ms（60fps），CPU 节流 4× 拖动均值约 48fps（单帧峰值 249.9ms 为首次建层瞬态，需真机复核）。未验证：真机触控延迟 / iOS 音频策略 / 低端机帧率 / 优化前同机对比 / 像素级逐像素回归；此前基础（60 关 6 章；按住玉环拖动转缺口，旧式锁扣「最后一处才转得开 + 环脱扣消 + 连锁脱落」、拖动预览、提示写明方向与格数、消除 / 撤回 / 提示 + 玉星与灵石 + 本机存档 + 合成音效；par 5–35，第 3 关复刻后 56、全 60 关总和 1740；第 1 关 3×2，其余旧关 4 列 × 5/6/7 行；`804f911` 起开始面板精简、结算卡章节缎带与说明、手机竖屏气泡边界修复） |
| `grave-trials` | G5 已发布 | — | `main`（`16d0d01`） | <https://sunzhao521131-collab.github.io/GameSet/games/grave-trials/> | 荒冢试炼：晨雾墓园探索 + 3 人小队 + 3 腐化巢穴 + 5 区域首领 + 采集养成与存档；怪物建模版（`dbbaabe`）：新建 `Beasts.ts` 程序化重做 3 类小怪与 5 个首领，首领不再共用机甲躯壳（腐木巨像 / 裂木守卫 / 石脊兽 / 霜壳巨像 / 熔烬领主各有独立生物轮廓），新增头 / 破翼 / 尾动画，血条按模板实测高度定位；采集 + 营地版（`c1fa7c7`）：站定 2.1 m 内自动采集、脚下高亮环 / 碎屑 / 材料飞入角色、采空留残桩 30 s 长回，出生点营地篝火可用木头石块升 5 级（每级全队 +16 HP / +1 ATK / +1 DEF，存档新增 `campLevel`）；本版（怪物技能特效）：预告（首领红色危险圈 / 掷骨者瞄准线 + 目标小圈）→ 命中（白热粗环 + 实色冲击环 + 八块碎石 + 双组火星，按首领材质换色）→ 余韵（地裂环 / 霜雾 / 熔池 / 扬尘 / 苔光），小怪近战按类型分化，施法与半血召唤仪式加了吸能与 0.75 s 延时出场；G4 / G5 / smoke 三视口 / check:dist / 线上开局复验通过；真机触控与低端机帧率待测 |
| `wuling-tower` | G5 已发布 | — | `main`（`b30a005`） | <https://sunzhao521131-collab.github.io/GameSet/games/wuling-tower/> | 五灵守塔：站桩塔防复刻（布阵 5 格 + 高频三选一构筑 + 波次推图 + 4 BOSS + 防线 HP 结算）；v1.2 怪群密度与 2 draw call/只、v1.3 射程与攻击动作、v1.4 光晕拖尾特效与连锁死亡炸栈修复；本版（难度与特效）：三选一卡池向落后英雄加权 + 自动补弱代选、HP 波次成长 1.10→1.06、经验成长 1.35→1.22、击杀经验 5→6、防线 HP 100→150、第一章怪池只出直走怪（自爆菇/藤甲兵第二章引入）、怪量上限 44→40（仍为旧版 2.5 倍）、第一章 BOSS 系数 2.2→1.6；特效：弹道光晕 / 命中光柱 / 落雷白闪金环 / 雷链电弧 / BOSS 死亡双层冲击环 / 升级脚下光环爆发；无头实测 2/2 通关第一关（余 100–140/150）并推进至第三关；smoke 三视口 / G5 / check:dist 通过；真机触控 / Safari 音频 / 低端机帧率待测；缩略图未配（首页渐变占位） |
| `dodge` | 模板 / G0 | — | `main` | <https://sunzhao521131-collab.github.io/GameSet/games/dodge/> | 新游戏模板；不要求 DESIGN/REVIEW；safe-area 待补；smoke 2026-12-07 通过 |
| `waterslide` | G5 已发布 | — | `main`（`07113b4`） | <https://sunzhao521131-collab.github.io/GameSet/games/waterslide/> | 1494 m 锥形螺旋（40 m 直道 + 2.75 圈绕岛心）+ 冲出外沿后落回本圈/下一圈 + 5 段抄近道区 + 海岛终点；2026-12-08 拖动满舵 46 px / 空中 37°/s / 擦沿 1 m / 箭头方向修正，release / smoke 三视口 / G5 / 线上复验通过；真机/Safari 音频待测 |
| `neon-rush` | G5 已发布（真机待测） | — | `main`（`e51b8ca`） | <https://sunzhao521131-collab.github.io/GameSet/games/neon-rush/> | DESIGN/REVIEW 已补；Safari 引擎声 FLAC 兜底；order 25；2026-12-07 smoke 通过；真机/Safari 待测 |
| `snake-guard` | G5 已发布 | — | `main`（`fded56e`） | <https://sunzhao521131-collab.github.io/GameSet/games/snake-guard/> | id 已改全小写；旧链接 `/games/snakeVsHuman/` 跳转到新地址；2026-12-07 smoke 通过；手机完整一局、真机未验 |
| `boxhead` | G5 已发布（自定义外壳，合规保持现状） | — | `main`（`821895e`） | <https://sunzhao521131-collab.github.io/GameSet/games/boxhead/> | 根 DESIGN/REVIEW、`controls`、safe-area、smoke 已补；`shell: custom` 跳过 mountGame；三视口 smoke + 线上开火/暂停/重开通过；真机未验 |
| `merge-snake` | G5 已发布（新模式待实玩验收） | — | `main`（`d910a02`） | <https://sunzhao521131-collab.github.io/GameSet/games/merge-snake/> | 三模式已接线；2026-12-07 smoke 通过；三模式均可启动、无报错；第 11 节 8 组新模式验收未勾选 |
| `hole-feast` | G5 已发布（完整验收待补） | — | `main`（`42c374f`） | <https://sunzhao521131-collab.github.io/GameSet/games/hole-feast/> | 缩略图已补；已修结算扣分与横幅/倒计时重叠（`ff5243e`、`42c374f`）；线上三视口开局 0 报错；第 11 节完整一局/等级/AI/音频验收未勾选 |
| `gt-fortune` | G5 已发布 | — | `main`（`698b270`） | <https://sunzhao521131-collab.github.io/GameSet/games/gt-fortune/> | 超跑发财记：1500 米算术门跑酷 + 8 辆超跑车库；2026-12-07 赛博霓虹场景 + 载具灯效（`9374f78`）；2026-12-07 修复手机点击不转向：轻点左右半屏换道、按住持续转向、拖动跟手，停在护栏边不再反复刮蹭（`698b270`）；三视口 smoke、G5、线上复验 0 报错；真机触控 / Safari 音频 / 低端机帧率待测 |
| `arrow-out` | G5 已发布（真机待测） | — | `main`（`3cdce06`） | <https://sunzhao521131-collab.github.io/GameSet/games/arrow-out/> | 箭阵开路：箭头解谜复刻（满盘盘绕箭头，点「头部正前方到边界没有别的箭头」的那支让它滑出（只看头部 lane，不看身体平移会不会撞），清空过关）；程序生成关卡（反向放置保证有解；难度曲线：第 1 关新手关 13×17 / 36 支 4 格短箭头 / 64% 开局可动 / 依赖深 3 层，第 2 关起直接跳档到 17×24 满盘 / 38–52 支长蛇（最长 7 格，均值约 6.5 格）/ 开局可动约 26%–50%（第 2 关 33%）/ 依赖深 3–7 层，按「公平盘 + 可动占比低 + 依赖深」选盘、1–200 关离线抽查全部有解且中途最少可动 ≥2）、HUD 收拢居中一行「关卡 · 上一关 · 计时牌 · 下一关 · 爱心」（三列网格对齐视口 / 棋盘中线，不再被宽屏拉到两端；跳关按钮 44×44，宽屏带文字、≤560 宽只留箭头图标，第 1 关禁用上一关，跳关重置换关计时 / 爱心 / 连击、分数继续累计且不拿过关奖励） / 5 心 / 每关倒计时（盘面上方正中一块大号计时牌：44px 半透明胶囊底、窄屏 30px / 超窄 26px / 横屏矮屏 23px，15 秒转红、10 秒起更亮并每秒弹一下，与滴答声同步） / 连击计分（不在盘面飘分数字，分数只在结算面板给）、悬停不改盘面一个像素（不加白描边、不抖、不画引导虚线，别送答案；只有悬停到走不动的箭头时一记闷响）；点错时该支闪一下鲜红（`#ff3b30`，0.22 秒）随即褪回本色、盘面不留任何标记（不套光晕；同一支连点只扣一颗心）；音效由 earshot 文字生成（滑出 3 take 轮换升调、点错、悬停被挡的闷响、连击、过关、最后 10 秒滴答、失败）；箭头为细杆 + 大三角头；滑出为蛇形：整支沿「身体折线 + 头部之后的直线延长」等弧长整体前进、长度恒定不变长（轨道就是格心折线、拐角不倒圆，身体按 0.2 格细分取点、只在两个采样点之间插拐点，过弯严格贴格心、不斜切也不内偏），滑出为纯线性匀速且**像素速度恒定**（720 px/s → 60 fps 单帧 12 px，与原版 10–17 px 同量级；每格用时 = 格子像素 / 720（格子 28 px → 39 ms/格、23 px → 32 ms/格），出盘后只多走 0.9 格就收工、箭头不带任何外发光（只有深色描边 + 纯色本体，静止与滑出一致）、滑出只画本体一支不叠拖影（每帧只有一个干净箭头）、棋盘矩形裁剪出盘即切掉）；盘面为叠在 WebGL 画布上的原生 2D canvas 三层（全屏背景 `.ao-bg` 只画一次、棋盘局部盘面 `.ao-stage` 仅重绘变化区、横幅 `.ao-banner` 按需显示；格子封顶 50 px 且贴在 HUD 下方，不走每帧纹理上传与整屏重绘，滑动全程无长帧）；「再来一局」从当前关重来（分数归零、心与倒计时回满）；三视口 smoke、G5、check:dist 通过；真机触控 / Safari 音频 / 低端机帧率待测 |
| `pixel-depart` | G5 已发布 | — | `main`（`698d4cd`） | <https://sunzhao521131-collab.github.io/GameSet/games/pixel-depart/> | 拼拼发车：像素停车解谜复刻（竖屏游戏：竖屏 390×844 满屏，桌面宽屏居中 480px 竖屏舞台 + 两侧压暗，手机横持提示竖屏；3 章 60 关 / 鲜艳三段渐变三主题 + 12 图鉴 + 车库 / 商店 / 升级 / 回退 / 调色盘 + 教学引导 + 本机存档）；本版（v2.9，`698d4cd`）：WorkBuddy 免费模型实现——入位车辆全程固定尺寸不缩放；列首/候车统一高度与画布尺寸（与车位内车高对齐）、FLIP 只位移；车队卡片去背景/边框/阴影、已占车位去实线方框/底板，保留空位虚线 P 框与编号徽章；收紧竖屏间距与棋盘留白让乘客像素图案更大；typecheck、test-rules 569、build、smoke 三视口、G5、check:dist/repo/docs 全过；Pages 部署成功，线上 JS hash 与本地构建一致；真机触控 / Safari 音频待测。此前 v2.8，`dec1349`：按玩家截图移除棋盘底部入口编号胶囊与白色引脚（恢复底板常规留白，教学 3/4 恢复不依赖入口标签；车位卡片编号徽章保留；规则/关卡数据未变）；typecheck、规则测试 569 项、verify-levels 60/60 可解 + V-01..V-12、build、三视口 smoke、G5、check:dist/repo/docs 全过；无头截图确认入口标签已移除；Pages 部署成功，线上 JS hash 与本地构建一致；真机触控 / Safari 音频待测。此前 v2.7：12 幅图案放大加彩到 22×24–34×36、每幅 5–8 色（非空人数 348–874，此前 120–450 / 2–5 色），60 关重做（第 1 章 12–22 辆 / 第 2 章 21–25 辆 / 第 3 章 27–31 辆）；新增「看气泡贪心」模拟与「只点列首 + 自动选位」可解校验：60 关里 33 关为陷阱关（看气泡贪心会在走过 ≥30% 车队后堵死、但零道具可解：第 1 章 6 / 第 2 章 12 / 第 3 章 15）、27 关友好关看气泡可直接通关，校验器 V-08 全量校验并重生成第 8/17/42/44/49 关使全部陷阱关达标；车位卡片编号徽章与棋盘底部同号入口胶囊一一对应（空位中性 / 驶入中白底脉冲 / 未满等客时车身色 + 脉冲环），列首「可上 N 人」气泡只报本车当前段实际接走人数（ownPickups）；此前 v2.6.x：同列连点 pointerup 立即发车、候车 FLIP 驶入列首、乘客清格与动画步骤按时间同步；typecheck、规则测试 569 项、verify-levels 60/60 可解 + V-01..V-12（含气泡贪心与陷阱关数 6/12/15）、三视口 smoke、G5、check:dist / repo / docs 全过；无头布局验收（桌面 1280×720 / 竖屏 390×844，第 1 / 8 / 60 关）入口胶囊数 = 车位数、编号一致、无重叠不出框、无横向溢出；无头完整通关第 1 关 12 辆到「完美发车」结算、0 报错；线上 `9a986a5` 无痕复验通过（第 1 / 8 / 60 关入口胶囊、气泡、点车入位，0 报错）；真机触控 / Safari 音频 / 低端机帧率待测（已知：图案放大后单格变小，×1 速度下 36 座车约 7–10 秒接完） |

## 自动事实

<!-- AUTO:START -->
<!-- 由 npm run status --write 生成，请不要手改这一段 -->

最后更新：2026-12-16

| id | 门禁 | DESIGN | REVIEW | 手机 | controls | 缩略图 | smoke | 失败 | 警告 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| arrow-out | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| boxhead | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| burrow-blast | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| dodge | G0 | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | 2 | 3 |
| grave-trials | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| gt-fortune | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| hole-feast | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| jade-rings | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| merge-snake | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| neon-rush | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| pixel-depart | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| snake-guard | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| waterslide | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| wuling-tower | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |

<!-- AUTO:END -->

## 更新规则

1. 阶段变化才更新：G0 → G1 → G2 → G3 → G4 → G5。
2. 人工列只写阶段、负责人、分支、线上、备注；DESIGN/REVIEW/手机等以自动区块为准。
3. `线上` 写具体游戏链接，不写仓库主页。
4. 并行会话不要直接改这张表；把状态发给发布负责人。
5. 未完成/暂停的游戏标清分支或归档位置，避免占着主工作区。
6. 工作区里可能出现未提交的新游戏；以该会话的 SESSION/分支和发布负责人确认为准。
7. 自动区块只通过 `npm run status -- --write` 更新，不要手改。
8. 每完成一版并自动部署后，更新 `线上` 的链接和提交号；线上已可访问就不要写“未发布”。

## 当前优先级建议

1. 自动化层、`neon-rush`、`waterslide`、`merge-snake`、`hole-feast`、`snake-guard`、`boxhead` 已入库；本次推送后复验线上新旧地址。
2. `snake-guard`：id 已改全小写，旧链接跳转已验证；提交后复验线上新旧地址。
3. `boxhead`：门禁已补齐（自定义外壳、controls、safe-area、根文档、smoke）；合规按用户决定保持现状。
4. `merge-snake` / `hole-feast`：实玩新模式/完整一局并勾选第 11 节验收；smoke 只证明能加载。
5. 真机验证：iOS Safari + Android Chrome，重点触控、音频策略、循环音残留、帧率。
6. 源码可见性已统一为公开方式 A；要私有源码再迁移 B/C 并同步文档。
7. `gt-fortune`：触屏改为轻点换道 / 按住转向 / 拖动并上线复验（无头浏览器模拟触摸）；真机触控手感、Safari 音频和低端机帧率待补。
