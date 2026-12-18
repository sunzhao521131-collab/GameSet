# GameSet 开发状态板

> 只由**发布负责人 / 整合会话**更新；其他会话只改自己的 `games/<id>/`。
> 每次阶段门禁（G0–G5）变化时更新一次，不要每个小改动都改。
> 人工列（阶段、负责人、分支、线上、备注）手写；自动列由 `npm run status -- --write` 生成。
> 线上写已部署的游戏链接；工作区未提交的改动不会自动上线。
> 最后更新：2026-12-16

## 人工状态

| id | 阶段 / 门禁 | 负责人 / 会话 | 分支 / worktree | 线上 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `jade-rings` | G5 已发布 | — | `main`（`28696be`） | <https://sunzhao521131-collab.github.io/GameSet/games/jade-rings/> | 玲珑解环：国风玉环解扣（60 关 6 章；本版（第二十轮，长条滑动碰到其它环停住不穿透，`28696be`）：`JadeRings.ts` 新增 `rodBlockLimit` / `rodCollidesAt` / `clampRodSlide`：普通环障碍半径 `(1.23+0.20)R`、菱形 `(1.40+0.20)R`，按 `eff=min(limit,d0)` 容忍初始贴靠；从 `slide=0` 按 `max(1,0.06R)` 步进 + 10 次二分求首次接触点；pin 对主杆/L 弯臂/T 头线段求距、粉弧对弧段求距，跳过自身环与已脱落环；`onPointerMove` 投影后先 clamp 再写位移/旋转，撞环停在接触处不穿透，挡路环解开/消除后可继续拖出；本地 DPR2：绿杆右拖 60px 被橙环 #0 挡住未消除（`r20-green-blocked.png`），消掉 #0 后右拖 40px → `removedPins[1]=true`（`r20-green-out.png`），粉弧切向拖 40px 被邻环挡住（`r20-pink-blocked.png`）；typecheck / 60 关 par 0 失配 / 第 3 关 41 步 hint / 三视口 smoke --build / G5 --local / check:dist / check 全过；Pages 部署 run 50224902458 成功，线上 JS `assets/games/jade-rings-Ct-ghMiT.js` 0 报错，线上绿杆右拖 60px 被挡、消除 #0 后拖出 `removedPins[1]`；R20-A WorkBuddy 微任务实现，调度者验收发布）；此前（第十九轮，长条只能沿通道固定方向滑动，`d3627bf`）：`JadeRings.ts` 的 `RodDragState` 新增 `ux/uy/slide/rot`，拖动位移投影到通道轴（pin 沿 `pinDir+pinTilt` 杆轴 `u=(cosθ,sinθ)`，粉弧沿 `cuffAngle` 切向 `(-sin ca,cos ca)` 绕弧心旋转并限制在弧段覆盖银箍范围），`moved=|slide|`，垂直拖拽不位移、不因垂直位移移除，轴向 `|slide|≥max(24,1.1R)` 松手才移除；`render.ts` 的 `drawLooseRods` 弧身绕弧心旋转、银箍固定原弧位（`looseDrag` 传 `{i,rot}`）；本地 DPR2 实拖：绿杆垂直 42px 不动不消除、斜拖 18px 仅水平移并回弹、轴向 36px 消除；粉弧垂直不转、切向 18px 绕心约 63°、30px 消除；T30 垂直不动、轴向消除；撤回恢复；typecheck / 60 关 par 0 失配 / 第 3 关 41 步 hint / 三视口 smoke --build / G5 --local / check:dist / check 全过；Pages 部署 run 50221127388 成功，线上 JS `assets/games/jade-rings-B4K_zY9D.js` 0 报错，线上垂直拖不移除、斜向 (+36,+24) 轴分量达标写 `removedPins[1]`；R19-A WorkBuddy 微任务实现，调度者验收发布）；此前（第十八轮，拖杆时只移动杆身、银箍锁扣留在原处，`0b8d88c`）：`render.ts` 的 `drawPin` 新增 `dragDx/dragDy`，以旋转后局部反向位移 `dlx=dragDx·cosθ+dragDy·sinθ`、`dly=-dragDx·sinθ+dragDy·cosθ` 把银箍画在 `(fx-dlx,-dly)` 固定原环位，杆身/L 弯臂/T 头随指针移动；`drawLooseRods` 粉弧中心加偏移而银箍画在 `(cos ca·rad-dragX, sin ca·rad-dragY)` 留原弧位置；松手未达阈值回弹（不写存档），达阈值后杆与银箍一并消除，沿用撤回/续玩（`removedPins/removedLoose`）；旧 59 关不变；本地 DPR2 中段截图 `r18-mid-green.png` / `r18-mid-pink.png` 与线上 `online-r18-mid-green.png` 确认杆动锁不动、`removedPins[1]`/`removedLoose[0]`/撤回恢复、60 关 par 0 失配、第 3 关 41 步 hint、typecheck / 三视口 smoke --build / G5 --local / check:dist / check 全过；Pages 部署 run 50206695284 成功，线上 JS `assets/games/jade-rings-DYrD1s7E.js` 0 报错；R18-A WorkBuddy 微任务实现，调度者验收发布）；此前（第十七轮，长条杆件/钉/粉弧拖出消除 + 现代视觉继续贴近原版，`f6a66da`）：① 第 3 关（仅 `channelAxis`）新增杆件拖出消除：`JadeRings.ts` 的 `hitRod` 按 pin 折线/T 头/弧线命中（宽 `max(14,0.7R)`，环心 0.85R 内优先转环）、拖动跟随、位移 ≥ `max(24,1.1R)` 移除（不耗灵石、不计步数、par 仍 41），落点粒子 + unlock 音效；`removedPins/removedLoose` 写入撤回快照与续玩存档，旧 59 关不可拖出；② `render.ts` modern 精修：`MODERN_JADE` 配色 + JADE 7/8/9 调色；锁扣 0.24R×0.31R + 小四瓣花芯 0.24R；杆件 0.38R + 银箍 0.56R×0.57R；T 钉穿过十字外伸 0.28R、头 0.50R；粉弧 0.36R + 银箍 0.26R×0.33R；环高光/外轮廓、菱形 0.39R；③ TIPS/玩法说明/game.json 增加杆件拖出提示；④ 验证：typecheck、60 关 par 0 失配、第 3 关 hint 41 步、CDP 实拖绿杆/T30/粉弧、撤回、刷新续玩（已移除杆件保留 + 已解 1/40）、轴侧拦截/通道侧 1 步脱落 0 报错、三视口 smoke --build / G5 --local / check:dist / check 全过；Pages 部署成功（run 50103436470），线上 JS `assets/games/jade-rings-DFbW908d.js` 40 环/最优 41、实拖绿杆写入 `removedPins [1]` 且 0 报错；仍存：手绘质感为代码原创重绘、锁扣通道端按银箍/花形判断、杆件长度为比例近似，真机待测；WorkBuddy 微任务 R17-A/B/C/D，调度者验收发布）；此前（第十六轮，按原版高清图逐件复刻第 3 关，`eb88395`）：① 第 3 关改为 `rows:7, cols:5`（原版宽高比 0.74）自由错落布局：`LevelRing` 新增可选 `x/y`、`gapOffset`、`pinLen/pinInner/pinCollar/pinBend/pinCuff`，`LevelLockDef` 新增 `dirA/dirB`，新增 `looseRods` 游离装饰杆；40 元素（34 开口环 + 5 闭合环 + 1 浅蓝菱形框）、36 锁（34 通道+轴 + 2 通道+轴+通道）、11 杆件/钉 + 1 根粉色游离弧杆，颜色/缺口视觉角度/连接关系按原版逐件对齐；② 渲染（仅 `channelAxis` 生效，旧 59 关不变）：free 布局 `R=min(cellW,cellH)×0.34`、hitTest 1.35R、`gapOffset` 叠加、`drawPin` 新字段与青绿 T 钉（无银箍）、通道/轴模式 pin 常驻、`drawLooseRods` 粉色弧杆、`PIN_COLORS[7]` 青绿；环宽 0.46R、开口半角 24°、闭合环去内芯/金点、锁扣 ×1.15、杆件 0.30R、T 头 0.46R；③ 第 3 关 `par` 56→41（全 60 关总和 1725、平均 28.75；旧 59 关数据逐字段不变）；④ `verify-r16.mjs`：60 关 parMoves==par==solve.cost 0 失配、第 3 关 getHint 41 步清盘、其它 59 关与 HEAD 语义一致；无头实玩轴侧环被拦 + toast、通道侧橙环 1 步脱落计步，三视口与 `r16b-compare.png` 对照原版接近；typecheck / 三视口 smoke --build / G5 --local / check:dist / check 全过；Pages 部署成功（run 50086451756），线上入口 JS `assets/games/jade-rings-NajCprWW.js` 40 环 / 最优 41 / 0 报错；仍存：手绘质感为代码原创重绘、锁扣通道端按银箍/花形位置判断、杆件长度为比例近似，真机触控等仍待测；本轮 WorkBuddy 按 R16-A/B/C/D 微任务在 Apple 主号完成，调度者独立验收发布）；此前（第十五轮，按原版高清图继续复刻第 3 关，`d98c355`）：① 新增蓝色菱形框：`LevelRing.shape?: "diamond"`、`drawDiamondFrame`（JADE 5 号蓝空心菱形、不可转、无缺口），位于 `(3,3)`，两处 `channelAxis`（channel 0）锁接 `(2,3)` 与 `(3,2)`；删除原该格蓝环、首行恢复 `(0,1)` 蓝 / `(0,3)` 橙 / `(0,4)` 黄绿+绿 T；② 补齐杆件/钉：`pinTilt` 角度、`pinStyle` 新增 `arc` / `lLong`、单通道杆 `color`；新增 `(3,2)` 西向红横杆、`(5,1)` 北向 45° 红斜杆、`(5,2)` 东向粉弯杆 `arc`、`(6,4)` 南向绿长 L、`(7,3)` 西向紫长 L `lLong`；单通道杆 `(0,1)` 绿、`(2,0)`/`(3,4)` 橙；第 3 关现 38 元素（31 开口 + 6 闭合 + 1 菱形）、44 锁、11 杆件，`par` 54→56；③ 视觉比例：`padX/padY` 收紧、环半径系数 0.37→0.42、环宽 0.38/主环 0.40、闭合环淡色内芯、`hitTest` 按格、`l` 杆长度收敛、单通道杆端点按棋盘收束；④ 60 关回归 `parMoves == par == solve.cost` 0 失配、第 3 关 hint 56 步清盘；typecheck / build / 三视口 smoke / G5 --local / check:dist / check 全过；Pages 部署成功（run 50063901738），线上入口 JS `assets/games/jade-rings-hvpv1SP9.js` 第 3 关 38 元素 / 最优 56 / 0 报错；仍存差异：环锁精确位置与锁扣左右端（通道/轴）朝向为 5×8 网格近似、手绘质感与杆件长度为代码近似；真机触控 / Safari 音频 / 低端机帧率待测；本轮 WorkBuddy 先出现 502/长时间无活动与图像分析循环，按工作流 8.8 切到 Apple 主号后拆成 C1–C5 微任务完成（SESSION.md 有完整记录））；此前（第十四轮，通道/轴锁与第 3 关初版复刻，`b36430b`）：① 新增 `lockMode: "channelAxis"` 仅第 3 关启用，支持原版三种锁型——通道+轴（通道侧环可转、轴侧环固定不可拖）、通道+轴+通道（两侧通道环都可转）、单通道（对应环可直接转）；通道侧缺口转到锁扣即脱离、轴侧同时解锁；轴侧环拖动被拦 toast「这枚玉环被轴固定住了——先把通道侧玉环的缺口转到锁扣」；② 第 3 关改为原版第 3 关复刻盘面 5×8 网格：38 环（32 开口 C 环 + 6 枚不同颜色闭合环：明黄/青/橙/靛蓝/青/翠）+ 44 锁（37 通道+轴 / 4 通道+轴+通道 / 3 单通道）+ 8 杆件/钉，`tipKey: "channel"`、`par: 54`；③ 渲染新增 JADE 7 明黄/8 橙/9 靛蓝、杆件样式 `rod`/`redRod`/`t`/`redT` 与通道/轴三种锁绘制；玩法说明新增通道/轴条目、`game.json` controls/description 同步；④ 60 关回归 0 失配、第 3 关提示流 54 步清盘；无头实玩轴侧环被拦 + 通道侧环可转计步、三视口无溢出；typecheck / build / 三视口 smoke / G5 --local / check:dist / check 全过；Pages 部署成功（run 50027001223），线上 JS `assets/games/jade-rings-reZgQ6SO.js` 0 报错；WorkBuddy 中途 502/5 分钟无输出，按工作流 8.8 降级由 ZCode 直接合并第 3 关数据与验收发布）；此前基础（60 关 6 章；按住玉环拖动转缺口，旧式锁扣「最后一处才转得开 + 环脱扣消 + 连锁脱落」、拖动预览、提示写明方向与格数、消除 / 撤回 / 提示 + 玉星与灵石 + 本机存档 + 合成音效；par 5–35，第 3 关复刻后 56、全 60 关总和 1740；第 1 关 3×2，其余旧关 4 列 × 5/6/7 行；`804f911` 起开始面板精简、结算卡章节缎带与说明、手机竖屏气泡边界修复） |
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
