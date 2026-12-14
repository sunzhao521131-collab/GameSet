# GameSet 开发状态板

> 只由**发布负责人 / 整合会话**更新；其他会话只改自己的 `games/<id>/`。
> 每次阶段门禁（G0–G5）变化时更新一次，不要每个小改动都改。
> 人工列（阶段、负责人、分支、线上、备注）手写；自动列由 `npm run status -- --write` 生成。
> 线上写已部署的游戏链接；工作区未提交的改动不会自动上线。
> 最后更新：2026-12-10

## 人工状态

| id | 阶段 / 门禁 | 负责人 / 会话 | 分支 / worktree | 线上 | 备注 |
| --- | --- | --- | --- | --- | --- |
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
| `arrow-out` | G5 已发布（真机待测） | — | `main`（`PENDING`） | <https://sunzhao521131-collab.github.io/GameSet/games/arrow-out/> | 箭阵开路：箭头解谜复刻（满盘盘绕箭头，点「头部正前方到边界没有别的箭头」的那支让它滑出（只看头部 lane，不看身体平移会不会撞），清空过关）；程序生成关卡（反向放置保证有解，长度 5–7 格、开局可动 4–8 支，1–200 关离线抽查全部有解）、5 心 / 每关倒计时 / 连击计分（不在盘面飘分数字，分数只在结算面板给）、悬停白色高亮、悬停到走不动的箭头时整支抖一下提示被挡（不画引导虚线也不画红圈，别送答案）；点错的箭头整支变灰、不加红色光晕，灰只留最近点错的那一支（再点错别的前一支立刻恢复本色）；音效由 earshot 文字生成（滑出 3 take 轮换升调、点错、悬停被挡的闷响、连击、过关、最后 10 秒滴答、失败）；箭头为细杆 + 大三角头；滑出为蛇形：整支沿「身体折线 + 头部之后的直线延长」等弧长整体前进、长度恒定不变长（轨道就是格心折线、拐角不倒圆，身体按 0.2 格细分取点、只在两个采样点之间插拐点，过弯严格贴格心、不斜切也不内偏），拖影连成一条收窄的尾巴（t^0.9、0.25 秒、出盘后只多走 0.9 格就收工、箭头不带任何外发光（只有深色描边 + 纯色本体，静止与滑出一致）、滑出只画本体一支不叠拖影（每帧只有一个干净箭头）、棋盘矩形裁剪出盘即切掉）；「再来一局」从当前关重来（分数归零、心与倒计时回满）；三视口 smoke、G5、check:dist 通过；真机触控 / Safari 音频 / 低端机帧率待测 |

## 自动事实

<!-- AUTO:START -->
<!-- 由 npm run status --write 生成，请不要手改这一段 -->

最后更新：2026-12-10

| id | 门禁 | DESIGN | REVIEW | 手机 | controls | 缩略图 | smoke | 失败 | 警告 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| arrow-out | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| boxhead | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| burrow-blast | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| dodge | G0 | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | 2 | 3 |
| grave-trials | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| gt-fortune | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| hole-feast | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| merge-snake | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| neon-rush | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| snake-guard | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| waterslide | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| wuling-tower | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |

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
