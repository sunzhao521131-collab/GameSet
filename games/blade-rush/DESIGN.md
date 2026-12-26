# 双刃冲锋（blade-rush）策划实施方案

> 这个文件提交进仓库，是开发合同；数值与规则以已验收实现的 `core.ts` / `BladeRush.ts` / `world.ts` / `Sfx.ts` / `style.css` 为唯一事实。
> 原版链接、截图索引等复核材料放在同目录的 `REVIEW.md`；原始截图/录屏只留在 `analysis/`（ignored，不提交）。
>
> **第 24 轮当前状态覆盖（2026-12-26，现行实现；修复「玩完第二关又跳回第一关」+ 选关 UI + 20 个完整关卡）**：用户反馈「我在玩完第二关后发现又跳回了第一关，这是怎么回事？做个选择关卡的 ui 方便我测试不同关卡，另外我希望参考原版游戏关卡设计二十个关卡」。本轮改动 `core.ts` / `BladeRush.ts` / `style.css`（`world.ts` / `Sfx.ts` 未改）；与现行实现冲突处以本段、第 3.1 / 3.3 / 3.5 / 3.6 / 3.9 / 4 / 5.0 / 6 / 8 / 9 / 11 / 12 / 13 节为准，第 23 轮及更早的宝石外观与流程 / 数值描述保留作演进记录。
> - **「回第 1 关」根因与修复**：① 旧 `onStart()` 永远 `createRun()` 从第 1 关开始，存档无关卡进度，失败/死亡后外壳「再来一局」或刷新页面都会回第 1 关；② 旧难度指数 `STAGE_SCALE_BASE = 2.4` 使第 2 关 Boss 达 2160（起手阶段 1 重置为 0 级 + 起始升级偏移），普通玩家易在 Boss 失败→重开回第 1 关；③ 第 2 关 Boss 通关流程本身并无跳回 1 的代码缺陷（ZCode 实机跑完第 2 关 5 阶段 + Boss，90.4 s 后进入第 3 关）。修复：`SaveData` 新增 `selectedLevel: number`（默认 1，`loadSave` 夹到 1..LEVEL_COUNT，旧存档缺字段自动 1）；`onStart()` 用 `createRunAtLevel(this.save.selectedLevel, startLevelBonus())` 恢复；Boss 通关 `nextStageFromSkin()` 在 `enterNextStage` 后写 `save.selectedLevel = run.stage` 并 `saveNow()`（阶段检查点不改 `selectedLevel`）；选关成功写 `selectedLevel` 并保存。因此通关第 2 关→进入第 3 关并记住第 3 关，之后刷新 / 重开从第 3 关恢复；第 20 关 Boss 通过后循环回第 1 关（`createRunAtLevel(1, bonus)`、`selectedLevel = 1`）并在 `enterReady` 后显示横幅 `全部 20 关通过!`。
> - **20 个完整关卡（每关 5 个普通阶段 + Boss）**：`LEVEL_COUNT = 20`、`LEVEL_NAMES`（20 关名：启程, 长蛇, 星刺, 飞跃, 港区试炼, 冰海初探, 双毯, 刺影长廊, 等级试炼, 冰海终场, 赤霞起步, 双跳毯, 长链, 角魔阵, 赤霞终场, 碧晶起步, 双壁, 刺毯迷宫, 魔潮, 终局试炼）。第 N 关第 k 阶段（roundIndex 0..4）使用 `LEVEL_PROGRESSION[(N-1+k) % 20]` 滑动窗口：第 1 阶段用第 N 个同名原创配方，后续 4 阶段顺延下一关配方；20 关 5 阶段事件签名组合全部 unique（第 21 关起同理循环）。`魔潮` 配方 `spike-stagger` 由 `rows:4 path:[1,2,0,1]` 调为 `rows:3 path:[1,2,0]`（否则新窗口下 L19 R1 散刺回廊排数 5 不合法）。难度改为线性 `STAGE_SCALE_STEP = 0.35`、`stageScaleFor(stage) = min(1e12, 1 + max(0, floor(stage)-1) × 0.35)`，Boss 等级第 1/2/5/10/20 关为 900 / 1215 / 2160 / 3735 / 6885；速度仍 15→23 封顶，敌人 / 门 / 评分公式沿用。新增 `createRunAtLevel(stage, startLevelOffset = 0)`（夹 1..20，第 1 阶段 / 0 分 / 满血 / 等级 = `stageStartLevel(stage) + offset`），`createRun` 改为调用它。
> - **选关 UI**：顶部左侧 `.br-actions` 新增圆形 `选关` 按钮（`.br-round-btn.br-levels-btn`，aria-label / title「选择关卡」，桌面 54px / 竖屏 48px / 横屏 44px）；点击打开 `.br-levels` 弹窗（`role="dialog" aria-modal aria-label="选择关卡"`，z-index 32，遮罩 + 居中卡片，点遮罩或右上 44×44 `×` 关闭，打开时 `levelsOpen = true` 冻结游戏，关闭不选关继续原局），标题「选择关卡」、副标题「选择关卡直接测试 · 每关 5 个阶段 + Boss」，20 个 `.br-level-btn`（`第 N 关` + 关卡名，全部可点击不锁定，当前关金色 `.is-current` + `aria-current`）。`selectLevel(stage)` 夹 1..20、关弹窗、写 `selectedLevel` 并保存、`ended = false`、`run = createRunAtLevel(stage, startLevelBonus())`、`ctx.setScore(0)`、`enterReady()`（所选关准备态：第 N 关 / 阶段 1 / 0 分 / 3 血 / 等级 = `stageStartLevel(N) + 起始升级偏移`；保留宝石 / 皮肤 / 武器 / 主题 / 升级 / 解锁存档）。`levelsOpen` 守卫覆盖 `update` / `handleReadyInput` / `beginRun` / `openShop` / `buyUpgrade` / `syncFreeBoost` / `claimFreeBoost` / `handleInput` / `shiftLane` / `flushQueuedShifts`；`onPause` / `onEnd` / `dispose` 关弹窗。样式桌面 5 列×4 行（max-width 640px）、≤600px 竖屏 4 列×5 行、≤360px 再收紧、max-height 480px 横屏 5 列可滚动、触控目标 ≥44×44，`prefers-reduced-motion` 禁用动画。
> - **验证与未验证边界**：`npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-5co_TleR.js` 215,607 B，sha256 `67478006e4e5a07c496ea0531437b2038dc3ea1373b47b0edf6a34c4c6e4213f`）；`npm run smoke -- blade-rush` 三视口通过；`check:game --gate G5 --local` / `check:dist` / `check` / `check:docs` 全过；core 校验 `LEVEL_COUNT=20`、`LEVEL_NAMES=20`、`validateStage(1..20)` 0 invalid、20 关 5 阶段序列 unique=20、Boss 1215/6885、`createRunAtLevel` 与 `selectedLevel` 夹取 / 旧存档兼容全过；浏览器 E2E #1（选关弹窗 / 刷新恢复 / 运行中切关 / 三视口尺寸，console 0）与 E2E #2（用户报告场景：第 2 关 5 阶段 + Boss 完整通关 90.4 s → 第 3 关、`selectedLevel=3`、横幅精确，console 0）通过；截图本地 ignored `games/blade-rush/analysis/round24/`。未验证边界见第 11 / 12 节。

> **第 23 轮当前状态覆盖（2026-12-26，已被第 24 轮 20 关 / 线性难度 / 选关恢复覆盖；仅共享宝石 / 钻石去光晕并改纯色仍现行）**：用户反馈「现在宝石有点偏暗，把光圈去掉，把宝石做成纯色的」。**仅 `games/blade-rush/world.ts` 改动**（11 行增 / 130 行删；`core.ts` / `BladeRush.ts` / `Sfx.ts` / `style.css` 与其它文件未改）；与现行实现冲突处以本段、第 7.0 / 9 / 11 / 12 / 13 节为准，第 22 轮及更早的宝石描述（彩色渐变 + 有色光晕、粉彩灰白）保留作演进记录。
> - **改动**：完全移除宝石光圈——删除 `createGemAuraTexture()` 函数（原 256×256 洋红→紫光晕 + 星芒贴图）、字段 `gemAuraTexture` 与构造函数 `this.track(createGemAuraTexture())`、字段 `gemHaloMat` 与 SpriteMaterial；`buildGemPool()`（赛道宝石）与 `buildJumpPool()`（跳台弧线宝石）删除 `const halo = new THREE.Sprite(this.gemHaloMat)` 及缩放 / `renderOrder` / `add`，赛道 / 跳台 / 终点宝石均不再有任何 sprite / 光圈；`flashTexture`、`starTexture`、终点星徽 `haloStars`（约原 5173 行，与宝石无关）和其它特效不变。删除 `applyPrismGemGradient`（顶点色五段渐变）及调用；`gemOuterGeo` 改回普通 `new THREE.OctahedronGeometry(0.46, 0)`（无顶点色），`gemInnerGeo` 仍 `OctahedronGeometry(0.27, 0)`。
> - **现行宝石外观（详见第 7.0 节）**：明亮纯色玫粉切面水晶——`gemOuterMat` 为 `MeshPhysicalMaterial` 纯色 `color: 0xff5ad2`（亮玫粉）、`emissive: 0xff2fbc`、`emissiveIntensity: 0.42`、`roughness: 0.23`、`metalness: 0.06`、`clearcoat: 0.82`、`clearcoatRoughness: 0.1`、`flatShading: true`（默认 `toneMapped` 保留；无 `vertexColors`）；`gemInnerMat` 为 `MeshBasicMaterial color: 0xff7ae0`、`toneMapped = false`（内核被不透明外层包裹，主要表现来自外层）；纯色切面依靠 `flatShading` 产生自然明暗；保持几何缩放与所有 group 尺寸 / 位置 / 浮动旋转 / 拾取动画 / 池容量（96/8）/ 终点宝石结构不变；无新增依赖 / 每帧分配；`World.dispose` 跟踪保持一致（`gemAuraTexture` 已删除）；注释更新为「无光晕的明亮纯色粉切面水晶」「5 颗明亮纯色粉大宝石（无光晕）」。
> - **验证**：`npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-BDxNiwWP.js` 212,038 B，sha256 `e17ed3ef6418b6ef38352c4ed4f97219c047343a6cf5fbc2d091325d284094ac`）；`npm run smoke -- blade-rush` 三视口通过；`check:game --gate G5 --local`、`check:dist`、`npm run check`、`npm run check:docs` 全过；`grep gemHalo|gemAura|applyPrismGemGradient|createGemAuraTexture` 在 `world.ts` 0 命中。1280×720 实机截图（`analysis/round23/` 本地 ignored，种子 `startLevel=999` 仅跑图）确认宝石为明亮纯色玫粉切面、无光晕光雾，晴空 / 赤霞 / 碧晶三主题 + 390×844 竖屏均正常，跑图 2.8 s HUD 宝石 `0→6` 拾取正常，三主题 + 手机截图 console error 0 / warning 0；未验证边界见第 11 / 12 节。

> **第 22 轮状态覆盖（2026-12-26，已被第 23 轮纯色去光圈覆盖；彩色渐变 + 有色光晕记为历史）**：用户反馈「现在钻石加上光圈后颜色看起来不好看，有灰白感，重做下美术」。**仅 `games/blade-rush/world.ts` 改动**（97 行增 / 26 行删；`core.ts` / `BladeRush.ts` / `Sfx.ts` / `style.css` 与其它文件未改）；与现行实现冲突处以本段、第 7.0 / 9 / 11 / 12 / 13 节为准，第 21 轮及更早的流程 / 数值 / 编号语义 / 界面 / 环境色板描述保留作演进记录。
> - **根因（改造前 `analysis/round22/before-skyport-b.png` / `before-skyport-c.png` 可见淡紫白切面与白色光雾）**：`applyPrismGemGradient` 用淡青 `0x5cf2e0` → 淡紫 `0xc9b8ff` → 粉 `0xff7ac8` 粉彩渐变；`gemOuterMat` 白色基底 + 粉彩顶点色 + `clearcoat = 1` + 明亮环境光 / 雾 → 泛白；`gemInnerMat` 为近白 `PRISM.pearl` (`0xf7f4ff`) 且 `toneMapped = false`；`gemHaloMat` 用白色星爆 `flashTexture` + `AdditiveBlending` + `opacity 0.85` + sprite `2.0`（跳台 `1.8`），在晴空港亮背景加色后成灰白雾 / 白光圈。
> - **现行宝石外观（详见第 7.0 节）**：`applyPrismGemGradient` 改 5 段高饱和渐变（顶部极光青 `0x35f2ff` → 蓝紫 `0x6f7dff` → 紫 `0xb44dff` → 洋红 `0xf24dff` → 底部热粉 `0xff2e96`），兼容 indexed（toNonIndexed 并 dispose 原几何、返回结果由调用处 track），按三角面质心 / 面索引做确定性明度 ±10% 与左右 / 前后冷暖微差（±12% cool `0x28e6ff` / warm `0xff2fa8`）强化棱镜切面感；顶点顺序 / 几何缩放 / 坐标不变。`gemOuterMat` 保留 `MeshPhysicalMaterial` 白色基底 + `vertexColors` + `clearcoat 1` / `clearcoatRoughness 0.08` / `roughness 0.19` / `metalness 0.12` / `flatShading true`，新增 `emissive 0xc21cff @ 0.3`、默认 `toneMapped`；`gemInnerMat` 改饱和洋红 `MeshBasicMaterial 0xff36c4`、`toneMapped = false`（移除 `PRISM.pearl` 近白内核，外层不透明包裹内核）；新增 `createGemAuraTexture()`（约 924 行，256×256，洋红→紫径向渐变 alpha `rgba(255,110,225,0.90)` → `0.38 rgba(198,62,255,0.52)` → `0.72 rgba(108,62,255,0.20)` → 边透明 + 右上 / 左下两处 1.6px 细线四角星芒），字段 `gemAuraTexture` 由构造函数 `this.track(createGemAuraTexture())` 跟踪并在 `World.dispose` 释放；`gemHaloMat` 改用 `gemAuraTexture` + `NormalBlending` + `opacity 0.88` + `transparent` + `depthWrite false` + `toneMapped = false` + `fog = false`；halo 尺寸赛道宝石 `2.0→1.65`、跳台弧线宝石 `1.8→1.48`；`renderOrder = 4`、96/8 池、共享几何 / 材质、拾取动画 / 位置 / 浮动 / 旋转均未改；终点宝石仍无 halo 并共享新外 / 内核材质；gate 门板 2D 宝石图标、HUD 宝石 SVG 与其它 VFX 未改，原 `flashTexture` / `starTexture` 保留给其它 VFX。
> - **兼容 / 性能与验证**：无新依赖、无每帧分配（材质 / 几何 / 贴图一次性共享），`World.dispose` 通过 `track` 释放 `gemAuraTexture`。`npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-DsAFlv98.js` 214,196 B，sha256 `ef38b36f807bada0a675f3ad6923792b9f1313c63c770b1b2777d4f0a409fcbc`）；`npm run smoke -- blade-rush` 三视口通过；`check:game --gate G5 --local`、`check:dist`、`npm run check`、`npm run check:docs` 全过。1280×720 实机截图（`analysis/round22/` 本地 ignored）确认改造前灰白团消除，改造后晴空 / 赤霞 / 碧晶三主题与 390×844 竖屏均呈饱和洋红 / 紫 / 蓝紫切面 + 有色光晕与小星芒，跑图 2.8 s HUD 宝石 `0→6` 证明拾取 / 计分正常，三主题 + 手机 console error 0 / warning 0；未验证边界见第 11 / 12 节。

> **第 21 轮状态覆盖（2026-12-26，已被第 22 轮共享宝石美术重做更新；其余现行）**：用户反馈「一个关卡可以有多个阶段，但现在我看到的是每过一个阶段就关卡+1。我希望所有阶段过完，到打boss时才是真正完整的关卡+1」（附 HUD「第 7 关 + 5 阶段圆点 + Boss 图标」截图）。**仅 `BladeRush.ts` 改动**（`core.ts` / `world.ts` / `style.css` 未改）；与现行实现冲突处以本段、第 3.8 / 5.0 / 11 / 12 / 13 节与第 11 节「第 21 轮验收清单」为准，第 20 轮及更早的流程 / 数值 / 界面 / 美术描述保留作演进记录。
> - **根因**：旧 `refreshHud()` 的 `displayStage = (this.run.stage - 1) * BOSS_SEGMENT_ROUND + this.run.round`、`completeCheckpointSegment()` 的 `completedDisplay = (stage - 1) * 6 + round` 按「每 6 段一关」换算显示，导致每个普通阶段（round 1→5）检查点与 Boss 段都让 HUD / 横幅「第 N 关」+1（如 Stage2 第 1 阶段显示第 7 关）；实际一大关由 `run.stage` 计（5 个普通阶段 + Boss），仅 Boss 击败结算 → 奖励面板 → 皮肤面板「下一阶段」→ `enterNextStage()` 才 `stage += 1; round = 1`。
> - **现行可见编号（详见第 3.8 节）**：HUD `displayStage = this.run.stage`，同一大关的 5 个普通阶段 + Boss 段全程「第 N 关」，5 个阶段圆点 + Boss 图标 `updateStageNodes()` 高亮不变、继续表示阶段进度；检查点横幅改紧凑 `阶段 ${round}/${ROUNDS_PER_STAGE} 完成! +${formatScore(baseReward)}`（如 `阶段 1/5 完成! +500`、`阶段 5/5 完成! +600`）；Boss 击败横幅保持 `第 ${cleared} 关 通过!`（`cleared = run.stage`）；奖励面板标题由固定「关卡完成！」改为动态 `第 ${this.run.stage} 关 完成！`（新增 `rewardTitleEl`，`showReward()` 更新）；商店提示改 `新角色解锁：完成任意阶段推进进度（当前 x/y）`，内部注释「小关」对齐为「阶段 / Boss 整关」。
> - **命名映射**：旧文档「前 20 关（L1–L20）/ 20 关递进表」对应 **20 个普通阶段**（4 大关 × 5 阶段）；HUD 现按大关显示第 1–4 关（每关 5 阶段 + Boss，第 2 大关对应 L6–L10）。`LEVEL_PROGRESSION` / `validateStage` 内部仍用 levelIndex / 段命名，不影响玩家可见显示与生成。
> - **不变项与验证**：奖励 / 分数公式、`recordStageClear`、`advanceSegment`、Boss 判定 / 失败、生成器 / 数值 / 流程 / 解锁均未改；第 21 轮**无美术 / 主题 / 资产变更**（第 7 / 9 节沿用现行版本）。`npm run typecheck` 0、`SITE_REPO=GameSet npm run build` 成功（`blade-rush-BuGB_aLD.js` 212,778 B，sha256 `17ecb1e70cd2866e4ebd80f144b6247affbdf07d7aa31c87d39c5b2b6d20e22b`）、`npm run smoke -- blade-rush` 三视口通过、`check:game --gate G5 --local` / `check:dist` / `check` / `check:docs` 全过；1280×720 实机 E2E 95.2 s 与 390×844 横幅宽度实测见第 11 节「第 21 轮验收清单」，未验证边界见第 11 / 12 节。

> **第 20 轮状态覆盖（2026-12-26，已被第 21 轮可见编号语义修正覆盖；其余现行）**：以下第 1–19 轮的流程 / 数值 / 界面 / 美术描述保留作演进记录；与现行实现冲突处以第 21 轮状态覆盖、第 3.2 / 3.4 / 3.5 / 3.6 / 3.7 / 3.8 / 6 / 11 / 13 节与第 11 节「第 20 轮验收清单」为准。
> - **角魔碰撞改为「扣血 + 掉级 + 停顿飘字」（`core.ts` + `BladeRush.ts`；`world.ts` 未改）**：`slot.kind === 'enemy'` 且 `run.level < slot.level` 不再 `fail()`，改走 `takeEnemyHit(slot.level)`：`damageRun(run, 1)` 扣 1 血（refreshHud / pulseHp），`hp` 归零仍走既有 `fail()`；未死亡则 `run.level = max(1, run.level - enemyHitLevelLoss(slot.level))`、`world.setLevel()`、`staggerTimer = HIT_STAGGER_TIME (0.45 s)`、`chainTimer = 0`、`queuedShift = 0`、`clearCombo()`、`world.onPlayerHurt(this.lane)`、`addShake(0.55)`、`kickFov(-2.8)`、`flash('hit', 0.6)`、`sfx.hurt()`，并显示 0.8 s 红色 `-${loss} lv` 飘字（单个池化 DOM `levelLossEl` + Web Animations API，不阻挡输入，与 Boss「等级不足!」横幅独立）。掉级公式 `enemyHitLevelLoss(enemyLevel) = max(10, round(enemyLevel × 0.5))`（导出常量 `ENEMY_HIT_MIN_LEVEL_LOSS = 10`、`ENEMY_HIT_LEVEL_LOSS_RATIO = 0.5`；Lv10→10、Lv30→15、Lv60→30、Lv90→45、Lv5→10）。`jumpTimer > 0` 仍无视整排高等级敌群；陷阱 `takeTrapHit`、Boss 判定/失败、宝石/门/跳台、关卡表 / 主题 / 美术全部不变。
> - **与 `level-wall` 协同**：三路等级墙走错强道且等级不足不再「秒败」，改为扣 1 血 + 掉级 + 停顿飘字，仍有补救空间；墙前 ≥9 m 换道窗口与补救手感未长期手玩调平（见第 12 节）。
> - **第 20 轮无美术 / 主题 / 资产变更**（第 7 / 9 节沿用现行版本）；生成器 / `validateStage` / `THEMES` / `SKINS` / `WEAPONS` / 现有导出均未改，仅新增 2 个常量与 1 个纯函数。
> - **第 20 轮原版补充来源（2026-12-26，第三方转载录屏）**：YouTube 直连被阻断、本机 Clash 7897 节点失效，360 搜索与 Bilibili 直连可用；在 Bilibili 找到原版通关录屏 `BV16g41197Zs`「Solo Leveling: Hit & Run」（UP：每日休闲小游戏，2022-06-13 发布，6:10 / 370s，360×640），仅下载到本地 `analysis/recordings/thirdparty_bili_BV16g41197Zs.mp4`（ignored）与 `analysis/round20/` 分析拼图，**第三方转载录屏，仅作抽象机制 / 节奏分析，不提交、不入库、不作为游戏素材、不等同于直接实机捕获原版**；观察摘要见第 3.7 / 13 节与 `REVIEW.md` / `analysis/ANALYSIS.md`。

> **第 19 轮当前状态覆盖（2026-12-26，已被第 20 轮角魔碰撞规则覆盖；其余现行）**：以下第 1–18 轮的流程 / 数值 / 界面 / 美术描述保留作演进记录；与现行实现冲突处以第 20 轮状态覆盖、第 3.5 / 3.6 / 5.0 / 6 / 11 / 13 节与第 11 节「第 19 轮验收清单」为准。
> - **前 20 个普通段显式递进表（第 19 轮，与 `core.ts` 一致）**：`LEVEL_PROGRESSION` 为新设的 20 关显式表，按 `levelIndex = (stage - 1) * 5 + roundIndex` 索引（stage 1..4 × round 1..5），每关独立名称与母题序列（8 个母题：`gate-run` / `gem-slalom` / `serpentine-chain` / `spike-stagger` / `spike-carpet` / `level-check` / `jump-carpet` / `level-wall`），前松后紧；共 12 关含 `level-wall`（L5/7/9/10/12/14/15/16/17/18/19/20）、16 关含 `level-check`、12 关含 `jump-carpet`；段长沿用 `roundLengthFor` 基准 `[244,256,268,252,276]` ±4 m（clamp 232–280；Stage1 240/252/264/248/272）；Boss 段 60 m / Boss d=54 / 3 门 + 3 宝石 + 1 障碍 + Boss 不变。`stage ≥ 5` 按 `(stage - 5) * 5 + roundIndex` 在后 10 关确定性轮换，并叠加 `enemyBoostFor(stage)`（≤1.25×）与 `stageScaleFor`，slalom / 蛇列密度提升。
> - **`level-wall` 新母题与风险**：单 hazard 行三条 lane 全为 enemy（每道 count 1–2），一条弱道 `level = max(1, round(baseEnemy × 0.9–1.15))` 且封顶为到达墙前贪心可达等级 ×0.9（确保可斩），另外两道强道 `level ≥ max(weak+1, ceil(weak×1.4), round(baseEnemy×1.7–2.3×boost))`；弱道由种子确定性选择，墙前弱道放 2 颗引导宝石，墙前 ≥9 m 必有成长门；`validateStage` 校验弱道 ≤ 可达×0.9、强道 ≥ ceil(weak×1.4)、组间距 ≥8 m、3 道合法、聚类为独立 hazard 组。走错强道且等级不足在第 19 轮为本局失败，**第 20 轮起改为扣 1 血 + 掉级 + 停顿飘字（HP 归零才失败，见第 20 轮状态覆盖与第 3.7 节）**。
> - **`validateStage` / `world.ts`**：`validateStage` 更新可通过性（空 lane / 可斩 enemy / 3 道全 trap 需 jump 覆盖；level-wall 行要求弱道 ≤ 可达×0.9 且前有成长门）、聚类支持 level-wall 独立组，每段门 2–4 / hazard 8–26 / jump 0–2 / ≥3 组 / ≥4 签名 / 相邻不同 / Boss 可达；`world.ts` 仅池微调（以最终代码为准），`BladeRush.ts` 未改；**美术 / 主题 / 资产无变更**（第 16 / 17 / 18 轮美术与色调回旧仍为现行）。
> - **原版采集二次阻塞（2026-12-26）**：`google-play-proxy.ps1 -On` 开启（Clash 7897，play.google.com 经代理可达）、Play Games PC 原版成功启动（crosvm 831×1400），但仍被「当你不在时 120 双倍」离线奖励弹窗 + 顶部 AdMob 广告（Peppa Learning / Reddit 等轮播）遮挡，仅可见「双倍」激励视频按钮；Play Games ADB（`adbproxy.exe listen 6520 38068`）连接均 `offline`，`SendInput` 点击与 VK_BROWSER_BACK / ESC / BACKSPACE 无效；MuMu VM0 冷启仍 PairIP `libpairipcore.so SIGSEGV`。按净室**未点广告 / 激励视频、未拦截广告、未绕过登录 / 广告**，已 Alt+F4 关游戏、`proxy -Off` 恢复、adb kill-server。仍仅用已录 `original_stage1_2026-12-25.mp4`（165s）/ `original_stage2_2026-12-25.mp4`（82.5s）与 12 张 Google Play 商店实机截图 `analysis/reference/gp-01..12.jpg` 做抽象分析；**原版第 3 关以后实机仍未采集到，本轮「前二十关」为基于原版抽象机制 / 节奏 / 难度曲线的我方原创递进设计，不是原版关卡数据复刻**（详见第 13 节）。
> - **净室**：20 关布局 / 组合 / 顺序 / 数值表全部自有原创，无授权使用数据，无原版素材。

> **第 16 / 17 / 18 轮当前状态覆盖（2026-12-25，已被第 19 轮前 20 关递进表覆盖；美术 / 色调部分仍现行）**：以下第 1–15 轮的流程 / 数值 / 界面 / 美术描述保留作演进记录，与现行实现冲突处以第 19 轮状态覆盖、第 3.5 / 3.6 / 5 / 6 / 7 / 9 节与第 11 节「第 19 轮验收清单」为准。
> - 去龙：`world.ts` 完全删除终点飞龙（`createDragonBodyGeometry` / `createDragonWingGeometry`、`FINISH_DRAGON_*`、`FinishSlot` 龙/翼、`updateFinish` 龙动画及 `clearTrack` / `releaseBindings` / `resetRun` 引用）；保留黑白格踏板 + 上行 7 级 / 星徽白平台 / 下行 7 级彩虹阶梯（第 18 轮阶梯改回旧版饱和彩虹 `[ff4b3e,ff9a2e,ffe04a,4fe06a,35d6e8,4f8cff,b06bff]`）、标签与宝石，平台装饰仅金色星徽 / 星环纹（无生物）。
> - 原创美术「棱镜星旅 / Prism Star Odyssey」（第 16 轮造型 / 角色来源，第 18 轮环境色调回旧）：珍珠白 / 淡紫陶瓷 + 深靛软胶 + 半透明树脂 / 果冻 + 极光青 / 蜜桃珊瑚 / 暖金点缀保留于主角「棱晶游侠」、普通怪「软糖星兽」、精英「暮星甲兽」、Boss「星核巨像」与皮肤 / 武器配色；三主题恢复第 16 轮前名称与色板，保留 `ThemeId`（`skyport`「晴空港」亮青蓝 / `sunset`「赤霞谷」桃橙 / `jade`「碧晶涧」靛蓝→薄荷），去掉粉色 / 蜜桃 pastel 主导环境；6 皮肤 / 3 武器 id / price / unlockOnly / shape 与动画 rig 契约不变；AI 概念参考 4 张仅留 `analysis/art-wb/`，不提交、不作游戏资产，最终全部 three.js / Canvas 程序化原创重绘。
> - 原创关卡第二版（第 18 轮，覆盖第 17 轮）：`roundLengthFor(stage, round)` 基准 `[244,256,268,252,276]`（clamp 232–280 m；Stage1 240/252/264/248/272），`ROUND_LENGTH = 240` 仅兼容；7 母题改为 `serpentine-chain` / `spike-carpet` / `level-check` / `gem-slalom` / `spike-stagger` / `jump-carpet` / `gate-run` + R1–R5 新配方 + 确定性种子 `hashSeed(stage*97+13, round*131+7)` + `mulberry32`；Boss 段 60 m（门 d=6/18/30、宝石线 d=33/35.8/38.6、hazard d=42、Boss d=54）不变；`validateStage` 重写（新间距 / 母题组聚类校验）；`world.ts` 仅扩容池（门 32→40 / 敌牌 16→32 / 敌单体 120→180 / 陷阱 24→72 / 宝石 40→96 / 跳台 4→8），回收 / 复位 / dispose / public 签名不变；`BladeRush.ts` 未改。
> - 原版多关观察与阻塞：2026-12-25 开启 `google-play-proxy.ps1 -On` 深入分析，MuMu VM0 `io.supercent.hitrun` 10.10.0 因 PairIP `libpairipcore.so SIGSEGV` 启动即崩溃，Google Play 游戏 PC 进入游戏后被离线奖励弹窗 + 顶部 AdMob 广告遮挡且遵循净室未点广告 / 未拦截广告，未录到新关卡；改用已录 `original_stage1_2026-12-25.mp4`（165s）与 `original_stage2_2026-12-25.mp4`（82.5s）逐帧抽象分析（见 `analysis/round18/s1m1..s2m2.jpg`），proxy 已 `-Off` 恢复，原版第 3 关及 Boss 关仍未录屏【待验证】。
> - 净室：AI 概念参考为纯原创文字 prompt 文生图（`referenceCount = 0`，无原版截图 / 录屏帧 / 第三方 IP 输入），全部游戏内几何 / 纹理 / UI / 音效仍为原创程序化 three.js / Canvas / CSS / WebAudio；关卡布局 / 组合 / 顺序 / 数值表均为我方原创，无授权数据，无原版素材。

> **第 12 轮历史状态覆盖（2026-12-25，按原版录屏复刻；已被第 16 / 17 / 18 轮覆盖）**：第 1–11 轮的流程/数值/界面描述保留作演进记录，现行实现冲突处以第 16 / 17 / 18 轮状态覆盖与第 3.5 / 3.6 / 5 / 6 / 7 / 9 节为准。
> - 数值：`ROUND_LENGTH = 240`、`JUMP_PAD_D = 93`、`BASE_ENEMY_LEVELS = [10,30,70,120,180]`、`ELITE_ENEMY_LEVEL = 30`、`BASE_GATE_ADD = [20,40,80,150,240]`、`UNLOCK_STAGES_PER_CHARACTER = 5`；每进入新小关等级按 `stageStartLevel(stage) + 初始等级升级加成` 重置。
> - 状态机：`ready / run / boss / dead / reward / skin`；删除旧 `.br-unlock` 解锁面板，改为每关 `ready` 准备态（「滑动奔跑!」教学 + 3 张升级卡）、每小关完成 `reward`「关卡完成！」浮层与 `skin`「新皮肤！！！」进度浮层。
> - HUD / 内容：隐藏 `.br-score` 得分卡与爱心（保留内部 3 血扣血停顿与最高分上报），新增左上齿轮与 AD 圆钮、右侧第三按钮改「皮肤颜色」、跑动浮标「▶ +999 LEVEL UP FREE!」与离线宝石奖励；敌人两档（<30 橙果冻 / ≥30 红骷髅角魔）、红/珊瑚粉 `LvN` 牌、深灰黑 3 排地毯尖刺、普通段终点黑白格踏板 + 彩虹阶梯 + 沿坡粉色宝石串 + 原创红橙飞龙。
> - 净室：流程/数值结构/界面布局按 `analysis/recordings/` 还原，模型/贴图/音效/字体/SVG 仍为我方原创程序化/CSS/SVG/WebAudio 资源，不复制原版素材文件；「看视频」按钮为直接发奖模拟，未接原版广告/内购。

## 1. 背景与目标

- 参考的原版：Supercent《Hit & Run: Solo Leveling》（Google Play 中文名「碰撞与逃跑：独行」，包名 `io.supercent.hitrun`）。
- 原版来源（链接，或小游戏名称 + 搜索入口）与访问日期：<https://play.google.com/store/apps/details?id=io.supercent.hitrun> ，首次访问 2026-12-23，2026-12-25 第 18 轮开启代理再深入分析原版多关，2026-12-26 第 19 轮二次尝试开代理 + Play Games PC / ADB 采集仍阻塞（两次采集阻塞详见第 13 节与 `REVIEW.md` / `analysis/ANALYSIS.md`）；证据为商店页文字、12 张商店实机截图组（`gp-01` ~ `gp-12`）、用户实机截图（`user-screenshot.png`）与已录原版 `original_stage1_2026-12-25.mp4`（165s）/ `original_stage2_2026-12-25.mp4`（82.5s）逐帧抽象分析（`analysis/round18/s1m1..s2m2.jpg`）；未实机验证项已在 `REVIEW.md` 与 `analysis/ANALYSIS.md` 标【待验证】。
- 复核包：`REVIEW.md`
- 我们要保留的体验：自动向前奔跑 + 换道择路；等级门（`+N` / `×2` / `×3` / `+N 宝石`）驱动雪球成长；按等级压制敌群、等级不足则死；躲陷阱；关底巨型 Boss 检验成长；宝石与外观收集。
- 差异化：净室原创角色「棱晶游侠」、敌群「软糖星兽」/ 精英「暮星甲兽」、Boss「星核巨像」（第 16 轮「棱镜星旅」造型 / 角色来源，保留 `ThemeId` 与全部动画/商店契约），环境三主题于第 18 轮恢复第 16 轮前名称与旧色板「晴空港 / 赤霞谷 / 碧晶涧」（去粉 / 蜜桃 pastel 主导）；第 1–15 轮曾使用「蓝晶刃行者 / 琥珀小怪 / 熔核巨像」造型，保留作演进记录；全部 three.js 程序化几何 + CanvasTexture + 手绘 SVG 与 WebAudio 合成音效，不使用原版截图/贴图/模型/Logo/文案；桌面键鼠完整支持与手机触屏优先；第 18 轮第二版 7 母题（`serpentine-chain` / `spike-carpet` / `level-check` / `gem-slalom` / `spike-stagger` / `jump-carpet` / `gate-run`）+ R1–R5 配方的原创确定性关卡生成器与离线公平性校验；无广告 / 无内购 / 无账号 / 无排行 / 无联机。
- 目标单局时长：第 1 关普通段 240/252/264/248/272 m + Boss 段 60 m（Boss 触发 d=54）共约 1330 m ÷ 15 m/s + 2.35 s Boss 演出 ≈ 91 s 至结算（第 18 轮实测胜利 92.39 s 横幅 / 93.49 s 结算）；第 9 关起速度封顶 23 m/s 更短；Boss 击败后按现行检查点/结算流程推进，一局可连续打多关，失败才结算，典型一局 2–5 分钟。
- 目标平台：**桌面 + 手机触屏**（手机是发布门槛，不是可选项）；验收视口 390×844 与 844×390。
- 源码可见性：公开（与仓库一致）。
- 发布方式：A 同仓库 Pages（`games/blade-rush/` 子路径自动可用）。

## 2. 范围与非目标

- 本次做什么：完整可玩的单机 3D 跑酷，含自动前进与 3 道换道、确定性关卡生成、等级门、敌群、陷阱、跳台弹跳飞行弧线与空中宝石串、宝石、关底 Boss、通关后新角色解锁进度面板与无尽关卡推进、得分与最高分、外观商店与持久存档、WebAudio 合成音效、桌面键盘与手机触屏、外壳开始/暂停/结算/重开面板。
- 明确不做什么（非目标）：联机、排行榜、账号登录、内购、广告、复活续命、完整车库/数值养成、原版剧情与「救村庄」叙事、外部模型/贴图/音频文件、循环 BGM、自实现开始/暂停/结束面板。

## 3. 核心循环与规则

### 3.1 一局怎么开始、进行、结束

1. 外壳显示开始面板；玩家点击开始 → `onStart()` 按存档 `selectedLevel`（默认 1，第 24 轮起）调用 `createRunAtLevel(this.save.selectedLevel, startLevelBonus())` 重置全部本局状态：关卡 `stage = save.selectedLevel`（1..20）、段 `round = 1`、玩家等级 `level = stageStartLevel(stage) + startLevelBonus()`（第 1 关开局 1 级 + 起始升级偏移，与用户原版截图「1 level」一致；第 2 关起 `stageStartLevel = 0`）、生命 `hp = MAX_HP = 3`、得分 `0`、段内进度 `progress = 0`、当前道 `lane = 1`（中央）、`mode = 'run'`、`ended = false`、`shopOpen = false`、`levelsOpen = false`、Boss 演出计时与受击停顿 `staggerTimer` 清零、输入手势状态与 HUD 受击动画清零；按存档装备主题与外观，`world.resetRun()` 后加载 `generateSegment(stage, 1)`，`ctx.setScore(0)`，横幅显示「第 ${stage} 段」；若 `save.tutorialSeen === false` 显示底部教学条。
2. 玩家以 `v(stage) = min(23, 15 + (stage - 1))` m/s 自动向前奔跑；赛道按 `d` 排出现事件，玩家通过键盘或触屏在 3 条道（0/1/2，中心 x = -2.3 / 0 / +2.3）间换道。
3. 穿过等级门立即生效（`+N` 加等级，`×2` / `×3` 乘等级并四舍五入，`+N 宝石` 加宝石余额与得分）；拾取宝石点 / 宝石线增加宝石余额与得分；踩上跳台（第 18 轮 `jump-carpet` 母题：跳台前 3 颗引导宝石，跳台后 `5.0–9.4` m 内 1–3 排 3 道全 trap 刺毯、行距 `1.9–2.2` m，均在 14 m 飞行窗口内）立即 `+5` 宝石 / `+10` 分并进入约 14 m 的弹跳飞行弧线（峰值 `JUMP_HEIGHT = 3.2` m，全程腾空无平台）奔跑，期间无视该排陷阱与敌群（含高等级敌群），未踩到无惩罚；撞敌群按等级判定（`level >= slot.level` 则触发**连斩**：首次接触一次性结算得分/升级并逐个击飞整列敌人；`level < slot.level` 在第 20 轮起走 `takeEnemyHit()`：扣 1 血 + 掉级 + `HIT_STAGGER_TIME = 0.45` s 停顿 + 红色 `-N lv` 飘字，`hp` 归零才失败，见第 3.7 节）；撞陷阱（尖刺/路障）则扣 1 点血并停顿 `HIT_STAGGER_TIME = 0.45` s，撞碎隐藏该陷阱，`hp` 归零才失败。
4. 普通段长度由 `roundLengthFor(stage, round)` 给出（第 18 轮基准 `[244,256,268,252,276]`、clamp 232–280 m，Stage1 为 240/252/264/248/272 m），由第 18 轮第二版 7 母题与 R1–R5 配方生成第 1–5 段；每段末尾为黑白格 + 上行 7 级 / 星徽白平台 / 下行 7 级旧版饱和彩虹阶梯（**无终点飞龙**）。`progress >= segment.length` 时 `completeCheckpointSegment()` 自动单倍发奖（`500 + (stage-1)*100 + (round-1)*25`、推进皮肤进度与横幅「第 X 关 完成! +N」；**第 21 轮起横幅改为 `阶段 ${round}/5 完成! +N`，见第 3.8 节**），`advanceSegment()` 跨段继承等级/得分/宝石/生命并无缝进入下一段，**不中断为 reward/skin/ready**；5 段完成后进入第 6 段（Boss 段 60 m，Boss 位于 `BOSS_TRIGGER_D = 54` m，前有门 d=6/18/30、宝石线 d=33/35.8/38.6、hazard d=42）；Stage1 到 Boss 触发共约 1330 m。
5. 到达 Boss：无论等级是否足够都进入 `mode = 'boss'` 播放战斗演出。有效等级足够时 5 连击（`0.15 / 0.38 / 0.61 / 0.84 / 1.07` s）、`1.25` s 击败（`+500 × stage`、推进 `unlockProgress`、横幅「第 N 关 通过!」）、`BOSS_END_TIME = 2.35` s 进入 `reward`「关卡完成！」（含 x2 模拟；**第 21 轮起标题为动态 `第 ${this.run.stage} 关 完成！`，见第 3.8 节**）→ `skin`「新皮肤！！！」→「下一阶段」`enterNextStage()`（`stage += 1`、等级按 `stageStartLevel(stage) + 升级加成` 重置、保留得分/宝石/生命，主题仍由商店装备决定）；有效等级不足时四阶段 `BOSS_LOSE`（0.22/0.62 两次斩击 → 0.98 蓄力 → 1.38 砸击反击「等级不足!」→ 2.9 s `fail(true)` 保留 Boss 与玩家死亡姿态）。
6. 失败时 `fail(keepBossPose)` 受 `ended` 保护，`ctx.end()` **只调用一次**，播放 `outro = 1.1` 秒受击/倒地动画后由外壳显示结算面板（最高分由外壳保存）。**第 24 轮起重开回到 `save.selectedLevel` 所选关准备态**（`createRunAtLevel(save.selectedLevel, startLevelBonus())`，不再固定回第 1 关）、等级 `stageStartLevel(selectedLevel) + 起始升级偏移`、生命 3、得分 0；持久宝石余额、已解锁/已装备外观、升级项、`unlockProgress`、教学已看标记、静音设置与 `selectedLevel` 均保留（详见第 3.9 节）。

> 历史版本说明（第 1–11 轮）：旧版为固定 `ROUND_LENGTH = 120` m、每段 9 事件（4 门 + 2 hazard + 1 jump + 2 gem）、按 10 m 间距与排数校验，段尾进 `reward`/`skin` 并出现 `.br-unlock` 面板、`outro = 0.65`；此后第 12 轮改准备态/升级卡/240 m、第 15 轮改连续检查点、第 17 轮改 7 母题变长关卡、第 18 轮改 7 母题第二版与新段长，旧流程已由本节上述现行描述取代。

### 3.2 胜负条件

- 失败条件（两项即结算，第 20 轮现行）：撞陷阱（尖刺/路障）或撞高等级角魔（`敌群 Lv > 玩家等级`）令 `hp` 归 0（跳跃飞行期间除外）；Boss 处 `玩家等级 < Boss 等级`（Boss 判定不变，仍为一次判定定生死）。撞高等级角魔未耗尽 `hp` 时不再立即失败，而是扣 1 血 + 掉级 + 停顿 + 红色 `-N lv` 飘字（第 3.7 节）。
- 过关条件：按等级斩杀沿途敌群并抵达 Boss 且 `玩家等级 >= Boss 等级`；击败 Boss 后必须先在新角色解锁进度面板确认「继续下一关」才推进下一关，进入新关卡时按 `stageStartLevel(stage) = stage <= 1 ? 1 : 0` 重置等级（首关开局 1 级，第 2 关起归 0，玩家头顶显示「0 level」）。
- 生命与受击常量 / 公式：
  - `MAX_HP = 3`：每局初始 / 最大生命值，仅 `createRun()`（开始 / 重开）回满 3；`enterNextSegment()`（跨小关、Boss 段）与 `enterNextStage()`（下一关）**保留 hp，不回血**。
  - `HIT_STAGGER_TIME = 0.45` s（真实时间）：撞陷阱 / 撞高等级角魔后的停顿时长。
  - 纯函数 `damageRun(run, amount = 1)`：`run.hp = max(0, run.hp - amount)`，返回 `run.hp <= 0`（是否死亡）。
  - 纯函数 `enemyHitLevelLoss(enemyLevel) = Math.max(ENEMY_HIT_MIN_LEVEL_LOSS, Math.round(enemyLevel * ENEMY_HIT_LEVEL_LOSS_RATIO))`（`ENEMY_HIT_MIN_LEVEL_LOSS = 10`、`ENEMY_HIT_LEVEL_LOSS_RATIO = 0.5`）；掉级后 `run.level = max(1, run.level - loss)`，等级不低于 1。
  - 无无敌帧、无敌时间或回血道具；陷阱撞击时事件先 `resolved = true`、当前段陷阱槽位隐藏，故不会穿模或重复扣血；高等级角魔碰撞单次结算并停顿，避免同排重复触发。
  - 第 20 轮起仅 Boss 等级不足沿用「一次判定定生死」；高等级敌群（含 `level-wall` 强道）与障碍物（尖刺/路障）均改为扣血 + 停顿，高等级敌群额外掉级并显示飘字（第 3.7 节）。

### 3.3 状态机

实现内 `Mode = 'run' | 'boss' | 'clear' | 'dead'`，另有三个布尔量 `shopOpen`（商店打开冻结）、`levelsOpen`（第 24 轮选关弹窗打开冻结）与 `ended`（本局已结算），以及 `staggerTimer > 0`（撞陷阱停顿）、`jumpTimer > 0`（踩跳台后的空中弹跳飞行时间）；外壳负责 `idle` / `paused` / `over` 面板与暂停、重开。

| 状态 / 标志 | 说明 |
| --- | --- |
| `run` | 正常自动前进 + 输入 + 事件判定 + 得分上报；`playing = mode === 'run' && !shopOpen && !ended && staggerTimer <= 0`，`canControl = playing && chainTimer <= 0 && jumpTimer <= 0`；连斩期间（`chainTimer > 0`）进度与 World 更新按 `CHAIN_SLOW = 0.62` 慢动作推进、换道输入进入 2 格缓冲 `queuedShift`，连斩结束立即执行缓冲换道 |
| `jumpTimer > 0` | 踩跳台后的弹跳飞行状态（14 m 抛物线弧线，峰值 `JUMP_HEIGHT = 3.2` m，全程无平台）（`duration = JUMP_DISTANCE / max(1, run.speed)`，与进度同基 `simDt` 递减）；`canControl` 排除 jump、`shiftLane` 守卫拦截，键盘/滑动换道仍进入 `queuedShift`（上限 ±2；轻点半屏换道已于第 11 轮移除），落地且 `chainTimer <= 0` 时 `flushQueuedShifts()` 立即执行；`handleHazard()` 在 `event.resolved = true` 后若 `jumpTimer > 0` 直接 return，无视该排陷阱与敌群（含高等级敌群），不扣血、不连斩、不失败；`onStart()` / `fail()` / `continueAfterClear()` 清零 |
| `staggerTimer > 0` | 撞陷阱但未死亡后的停顿（`HIT_STAGGER_TIME = 0.45` s，真实时间）；`update()` 走 `updateStaggerFrame()`：`run.progress` 不推进，`world.update` 传 `progress` 不变、`scrollDelta = 0`、`speed = 0`（路面/道具/立柱/预载事件/陷阱全部静止），但仍传 `dt` 让受击姿态、粒子、闪屏、环、震屏与 FOV 正常衰减；`handleInput(dt)` 仍调用以复位指针手势状态，但 `playing`/`canControl` 排除 stagger 且 `shiftLane` 守卫拦截，换道全部无效、不排队；0.45 s 后自动恢复跑动与输入 |
| `boss` | 到达可击败 Boss 后的连斩演出（`BOSS_DEFEAT_TIME = 1.25` s 结算、解锁进度 +1，`BOSS_END_TIME = 2.05` s 进入 `clear`）；冻结前进与输入，`world.update` 仍渲染特效 |
| `clear` | 关卡通过 / 新角色解锁进度面板（`mode = 'clear'`）：`updateClearFrame()` 保持 `world.update` 的 `progress` 不变、`scrollDelta = 0`、`speed = 0`，场景与角色静止，仅粒子/闪光/震屏衰减；`unlockReadyTimer = UNLOCK_READY_DELAY = 0.45` s 内按钮 `.is-waiting` 禁用且忽略继续输入防误触，倒计时结束可通过 `.br-unlock-continue` 点击或 Enter / 空格调用 `continueAfterClear()` → `enterNextStage()` 进入下一关（`level = stageStartLevel(stage)` 归 0，得分/宝石/生命值保留）；`openShop()` 仅 `mode === 'run'` 可用，暂停/返回首页仍由外壳处理 |
| `shopOpen = true` | 游戏内「外观工坊」面板打开，`update()` 首行直接 return 冻结全部玩法推进，也不接受换道；仅 `mode === 'run' && !ended && !levelsOpen` 时允许打开，关闭后回到原状态 |
| `levelsOpen = true`（第 24 轮） | 游戏内「选择关卡」弹窗（`.br-levels`，`role="dialog" aria-modal`）打开，`update()` 开头 `shopOpen || levelsOpen` early return 冻结全部玩法推进；`handleReadyInput` / `beginRun` / `openShop` / `buyUpgrade` / `syncFreeBoost` / `claimFreeBoost` / `handleInput` / `shiftLane` / `flushQueuedShifts` 均加入 `levelsOpen` 守卫，不接受换道或起跑；点遮罩 / 右上 44×44 `×` 关闭且不选关则继续原局；点击任一 `.br-level-btn` 走 `selectLevel(stage)` 重置到所选关准备态；`onPause()` / `onEnd()` / `dispose()` 调 `closeLevels(false)` |
| `paused` / `over` | 完全由外壳负责（P/Esc、切后台、结算与重开）；`onPause()` 先 `closeShop(false)`、`closeLevels(false)`、清手势残留并 `writeSave()`，`onResume()` 清手势残留并 `sfx.unlock()`，`onEnd()` 置 `ended`、关商店与选关弹窗并 `writeSave()` |

`ctx.setScore(Math.floor(score))` 在 `update()` 的事件与演出分支中上报；`ctx.end()` 每局只调一次；`update` 的 `dt` 已由外壳限制 ≤ 0.05 s。

### 3.4 计分公式（与 `core.ts` / `BladeRush.ts` 一致）

| 事件 | 得分 | 其它效果 |
| --- | --- | --- |
| 穿过 `+N` 门 | `+5` | `level = min(MAX_LEVEL, level + N)` |
| 穿过 `×2` / `×3` 门 | `+10` | `level = min(MAX_LEVEL, round(level × factor))` |
| 穿过 `+N 宝石` 门 | `+N × 2` | 持久宝石余额 `+= N` |
| 击杀敌群 | `敌等级 × 2 + 20`（整组计一次，按头顶 `Lv N`） | `level += max(1, round(敌等级 × 0.15))`（上限 `MAX_LEVEL = 9_999_999_999_999`） |
| 拾取宝石点（每点 `GEM_PICKUP = 5` 颗） | `+GEM_SCORE = +10`（固定值） | 持久宝石余额 `+= 5` |
| 踩跳台（`JUMP_GEM_REWARD = GEM_PICKUP = 5` 颗，仅限所在道） | `+GEM_SCORE = +10`（固定值） | 持久宝石余额 `+= 5`，进入 14 m 弹跳飞行弧线（峰值 3.2 m）并免疫该排 hazard；未踩到无惩罚 |
| 通过小关 | `+0`（无小关过关加分，仅切换段与显示横幅） | `round += 1` |
| 击败 Boss | `+500 × stage`（`BOSS_DEFEAT_TIME = 1.25` s 时一次性） | `recordStageClear(save)` 推进解锁进度并写存档；`BOSS_END_TIME = 2.05` s 展示解锁面板，玩家确认后 `enterNextStage()`：`stage += 1` 且 `level = stageStartLevel(stage)`（第 2 关起归 0，首关开局 1 级），保留宝石/得分/生命值 |

撞陷阱（尖刺/路障）不加分，扣 `1` 点生命并停顿 `0.45` s，陷阱撞碎隐藏；撞高等级角魔（第 20 轮）同样不加分、扣 `1` 点生命并停顿 `0.45` s，另掉 `enemyHitLevelLoss(slot.level)` 级并显示红色 `-N lv` 飘字，`hp` 归零才进入结算（第 3.7 节）；跳跃飞行期间直接跳过该排 hazard，不扣血、不扣级、不加分。`ctx.setScore()` 在得分变化后立即上报；最高分由外壳 `localStorage` 保存。

### 3.5 难度曲线与关卡生成（冻结合同）

`core.ts` 只含纯规则与确定性生成，不引用原版任何数据。

- **关卡指数（第 24 轮现行线性曲线；旧 `2.4^(stage-1)` 指数记为历史）**：`STAGE_SCALE_STEP = 0.35`、`S(stage) = stageScaleFor(stage) = min(1e12, 1 + max(0, floor(stage) - 1) × 0.35)`；Boss 等级 = `BOSS_BASE_LEVEL (900) × S(stage)`，第 1/2/5/10/20 关为 900 / 1215 / 2160 / 3735 / 6885（旧指数下第 2 关 2160、第 20 关远高于 6885，是普通玩家在第 2 关 Boss 失败后重开回第 1 关的诱因之一）；上限等级 `MAX_LEVEL = 9_999_999_999_999`。
- 新关卡起始等级（第 8 轮，第 24 轮兼容）：纯函数 `stageStartLevel(stage) = stage <= 1 ? 1 : 0`；新增 `createRunAtLevel(stage, startLevelOffset = 0)`（夹到 1..LEVEL_COUNT，第 1 阶段 / 0 分 / 满血 / 等级 = `stageStartLevel(stage) + offset`），`createRun()` 改为调用 `createRunAtLevel(1, startLevelBonus())`，`onStart()` 用 `createRunAtLevel(this.save.selectedLevel, startLevelBonus())`；`enterNextStage(run)` 在 `stage += 1` 后设置 `run.level = stageStartLevel(run.stage)`（第 2 关起归 0），得分/宝石/生命值原样保留。
- 速度：`speedForStage(stage) = min(23, 15 + max(0, stage - 1) × 1)` m/s（第 1 关 15，第 9 关起 23）。
- 一大关 = 5 个变长普通段 + Boss 段（长 `BOSS_LENGTH = 60` m，Boss 位于 `BOSS_TRIGGER_D = 54` m）；普通段长度 `roundLengthFor(stage, round)` 基准 `[244, 256, 268, 252, 276]`（clamp 232–280 m；Stage1 为 `240 / 252 / 264 / 248 / 272` m），`ROUND_LENGTH = 240` 仅作兼容常量；普通段事件域 `d ∈ [12, length - 30]`，终点彩虹阶梯仍占末尾 24 m。Stage1 到 Boss 触发共约 1330 m，15 m/s 下约 88.7 s + 2.35 s Boss 演出 ≈ 91 s（第 18 轮实测胜利 92.39 s 横幅 / 93.49 s 结算）。
- **第 24 轮现行生成器「20 个完整关卡 × 滑动窗口」（与 `core.ts` 一致，仅复用 `TrackEvent` 的 `gate/hazard/gem/jump/boss`；母题库沿用第 18 轮第二版 7 母题 + 第 19 轮 `level-wall`，20 个原创配方见 `LEVEL_PROGRESSION`）**：
  - **`LEVEL_COUNT = 20` 与 `LEVEL_NAMES`**：20 个完整关卡（每关 5 个普通阶段 + Boss），名称依次为启程 / 长蛇 / 星刺 / 飞跃 / 港区试炼 / 冰海初探 / 双毯 / 刺影长廊 / 等级试炼 / 冰海终场 / 赤霞起步 / 双跳毯 / 长链 / 角魔阵 / 赤霞终场 / 碧晶起步 / 双壁 / 刺毯迷宫 / 魔潮 / 终局试炼。第 N 关第 k 阶段（`roundIndex = 0..4`）使用 `LEVEL_PROGRESSION[(N - 1 + k) % 20]`：第 1 阶段用第 N 个同名原创配方，后续 4 阶段顺延下一关配方；第 21 关起同理循环。20 关的 5 阶段事件签名组合全部 unique。`魔潮` 配方的 `spike-stagger` 由 `rows:4 path:[1,2,0,1]` 调为 `rows:3 path:[1,2,0]`（否则新窗口下 L19 R1 散刺回廊排数 5 不合法）。`validateStage(1..20)` 全 ok（0 invalid）。
  - **历史语义（第 19 轮「前 20 关显式递进表」）**：旧 `levelIndex = (stage - 1) * 5 + roundIndex`（stage 1..4 × round 1..5）对应 20 个**普通阶段配方**；第 24 轮将其升格为 20 个完整关卡的滑动窗口配方池，第 3.6 节逐关统计仍为配方基准（第 N 关第 1 阶段与配方 L_N 同名同统计，第 2–5 阶段顺延 L_(N+1)..L_(N+4) 并对 20 取模）。
  - 随机源仍为 `mulberry32(hashSeed(stage × 97 + 13, round × 131 + 7))`；新增第 8 个母题 `level-wall`，母题库共 8 个（`gate-run` / `gem-slalom` / `serpentine-chain` / `spike-stagger` / `spike-carpet` / `level-check` / `jump-carpet` / `level-wall`）。
  - **`level-wall` 三路等级墙（原创母题）**：单 hazard 行三条 lane 全为 enemy（每道 count 1–2）；一条弱道 `level = max(1, round(baseEnemy × 0.9–1.15))`，封顶为「到达墙前贪心可达等级 ×0.9」确保可斩；另外两道强道 `level ≥ max(weak + 1, ceil(weak × 1.4), round(baseEnemy × 1.7–2.3 × boost))`；弱道由种子确定性选择，墙前弱道放 2 颗引导宝石，墙前 ≥9 m 必有成长门。`validateStage` 校验：弱道 ≤ 可达×0.9、强道 ≥ ceil(weak×1.4)、组间距 ≥8 m、3 道合法、聚类为独立 hazard 组。**风险**：走错强道且等级不足在第 19 轮直接本局失败，**第 20 轮起改为扣 1 血 + 掉级 + 停顿飘字（HP 归零才失败）**，墙前 9 m 换道窗口与补救手感偏紧（见第 3.7 / 12 节）。
  - **`LEVEL_PROGRESSION` 20 关显式表**：`levelIndex = (stage - 1) * 5 + roundIndex`（stage 1..4 × round 1..5），每关独立 name / 母题序列 / 参数（rows / lanes / path / trail / carpetRows 等），前松后紧；12 关含 `level-wall`（L5/7/9/10/12/14/15/16/17/18/19/20），16 关含 `level-check`，12 关含 `jump-carpet`。逐关统计见第 3.6 节。
  - **`stage ≥ 5` 轮换规则（第 19 轮历史，已被第 24 轮滑动窗口取代）**：旧按 `(stage - 5) * 5 + roundIndex` 在后 10 关轮换并叠加 `enemyBoostFor(stage)`（≤1.25×）与 `stageScaleFor`；第 24 轮改为上述 `LEVEL_PROGRESSION[(N-1+k) % 20]` 滑动窗口，关卡递进不再只有 4 大关，20 关可完整逐关游玩并循环。相邻段不同、不同大关同段不同与 Boss 段 60 m / Boss d=54 / 3 门 + 3 宝石 + 1 障碍 + Boss 不变。
  - **`validateStage`（第 19 轮更新，第 24 轮全量复验）**：可通过性（空 lane / 可斩 enemy / 3 道全 trap 需 jump 覆盖；level-wall 行要求弱道 ≤ 可达×0.9 且前有成长门）；聚类支持 level-wall 独立组；每段门 2–4、hazard 8–26、jump 0–2、≥3 组、≥4 签名、相邻不同、Boss 可达。`validateStage(1..20)` 全 ok（0 invalid）、20 关 5 阶段序列 unique=20（旧 `validateStage(1..10)` 全 true 为历史范围）。
  - **`world.ts` 仅池微调**（以最终代码为准），回收 / 复位 / `dispose()` / public 签名不变；`BladeRush.ts` 未改；美术 / 主题 / 资产无变更。
- **第 18 轮生成器「关卡第二版」（历史母题库来源，与 `core.ts` 一致，仅复用 `TrackEvent` 的 `gate/hazard/gem/jump/boss`）**：
  - 随机源 `mulberry32(hashSeed(stage × 97 + 13, round × 131 + 7))`；`stage ≥ 2` 确定性轮换中间母题、奇偶翻转车道与密度小幅上升，保证相邻段不同、不同大关同段不同；全部布局 / 组合 / 顺序 / 数值表为原创确定性设计，不引用原版数据。
  - **7 个原创母题（第二版）**（同一母题内车道洗牌与数值按本轮规则生成）：

    | 母题 | 事件构成（原创） | 数值 / 节奏 |
    | --- | --- | --- |
    | `serpentine-chain` | 4–5 个单道 `enemy-only` hazard，间距 4.4–6.0 m，±1 车道 / 重复蛇形；队首 1 只 ×1.45–1.60 高等级角魔，其余 3–5 只/组，总计 12–20 只 | 配 2–3 颗安全道引导宝石；连斩与击飞契约不变 |
    | `spike-carpet` | 5–8 排同 1–2 道 `trap-only`，间距 1.85–2.10 m，留 ≥1 空道 | 安全道 4–6 颗斜线 / 之字宝石引导 |
    | `level-check` | 1–3 只单道角魔 blocker（`count 1–2`），间距 9.5–12.0 m，留 ≥2 空道 | `level = max(ELITE×scale×1.15–1.60, baseEnemy×1.15–1.80)` 且 ≥30；替代第 17 轮 7–10 只精英长队 |
    | `gem-slalom` | 5–8 颗斜向 / 之字宝石线，间距 1.9–2.3 m | 每颗 3–7 宝石，每 1–2 颗换相邻车道 |
    | `spike-stagger` | 2–4 排单道 `trap-only`，间距 8.5–11.0 m，错落换道，留 2 空道 | 走位型散刺 |
    | `jump-carpet` | 跳台前 3 颗引导宝石 + 跳台后 `5.0–9.4` m 内 1–3 排 3 道全 trap，行距 1.9–2.2 m | 均在 14 m 飞行窗口内；三路全 trap 必须跳台覆盖 |
    | `gate-run` | 1–2 排三选一 `add/mult/gems` 成长门，每排洗牌 | `add = 0.8 / 1.5 / 2.4 × BASE_GATE_ADD[round] × stageScaleFor`，`mult 2 / 3`，`gems 5–14` |
  - **R1–R5 配方（Stage1 基准，stage≥2 确定性轮换 / 加密）**：R1 暖身长蛇 `gate-run / gem-slalom / serpentine-chain / spike-stagger ×3 / gate-run`；R2 冰海刺毯 `gate-run / serpentine-chain / spike-carpet + diagonal gem / slalom ×2 / level-check ×2`；R3 刺毯飞跃 `gate-run / spike-carpet / jump-carpet / serpentine-chain 长 / level-check ×2 / gem-slalom ×2 / gate-run`；R4 角魔试炼 `gate-run / serpentine-chain / level-check ×3 / spike-carpet + gem / spike-stagger / gem-slalom / gate-run`；R5 终局冲刺 `gate-run / serpentine-chain 长 / spike-carpet + gem / jump-carpet / level-check ×2–3 / spike-stagger / gem-slalom / gate-run`。每普通段 2–4 门、8–24 hazard、0–2 跳台、≥3 母题组、≥4 种事件签名、≥1 条 ≥4 颗宝石线，相邻段不同、不同大关同段不同。
  - **Boss 段 `bossSegment(stage)`（60 m，8 事件）**：成长门 `d = 6 / 18 / 30`（三选一洗牌）；宝石线 `d = 33 / 35.8 / 38.6`（安全道 ×4）；hazard `d = 42`（奇数关单道敌群、偶数关双道陷阱，留安全道）；Boss `d = 54`，等级 `BOSS_BASE_LEVEL × stageScaleFor(stage)`，`BOSS_BASE_LEVEL = 900`（不变）。
  - **离线公平性校验 `validateStage(stage)`（第二版重写）**：累计等级贪心、事件范围与严格递增；按类型间距（蛇列 4.0–6.8 m、刺毯 / 跳毯连续 trap 行 1.6–4.2 m、散刺 7.5–12.5 m、跳台覆盖 4–12 m、其余结构 ≥8 m、宝石 ≥1.6 m、跳台间 ≥22 m）；母题组聚类校验（链长 / 总怪数、刺毯行数与同车道、散刺、等级墙空道、跳毯行数 / 跨度 / 窗口）；每段门 / hazard / jump / gem / 组 / 签名最低量；hazard 可通过性（空道 / 可斩 / 跳台覆盖）与 Boss 可达。`validateStage(1..10)` 全 true，确定性 true。
- **历史版本说明（第 1–17 轮，简明）**：第 1–11 轮为固定 `ROUND_LENGTH = 120` m、9 事件（4 门 / 2 hazard / 1 jump / 2 gem）、`ENEMY_COUNT_MIN/MAX = 8/9`、10 m 间距；第 12–15 轮改 `ROUND_LENGTH = 240` m、`JUMP_PAD_D = 93`、`BASE_ENEMY_LEVELS = [10,30,70,120,180]`、`ELITE_ENEMY_LEVEL = 30`、`BASE_GATE_ADD = [20,40,80,150,240]`、`paired/solo` 跳台与固定事件位 `16/44/72/93/100/128/156/184/212`；第 17 轮改基准 `[236,252,264,244,272]` ±4 m 与第一版 7 母题（`gate-run / gem-weave / enemy-single / enemy-gauntlet / slalom-spikes / jump-carpet / elite-check`，`ENEMY_COUNT_MIN/MAX = 6/10`），已由第 18 轮第二版取代；`BASE_GATE_ADD` / `BASE_ENEMY_LEVELS` / `ELITE_ENEMY_LEVEL` 与 `S(stage)` 指数成长仍沿用。
- 由于 `×2` / `×3` 门与击杀等级增益叠加，等级呈指数雪球并远超 Boss 900（具体取决于种子）；只选宝石门、放弃等级门则可能落后而失败，这是预期风险 / 收益抉择。
- 大数字显示由 `formatCompact` 压缩为 `K` / `M` / `B` / `T`（如 `12.3K`），`score` 由 `formatScore` 用 `toLocaleString('zh-CN')` 格式化；判定仍使用完整数值。

### 3.6 关键数值表

**第 24 轮现行：20 个完整关卡配方 `LEVEL_PROGRESSION` 显式递进表（与 `core.ts` 一致；第 19 轮为 20 个普通阶段配方）**

事件位置由逐关母题序列 + 种子确定性生成，不固定门 / 障碍坐标；第 24 轮第 N 关第 k 阶段使用 `LEVEL_PROGRESSION[(N-1+k) % 20]`（N=1..20，k=0..4）。下表给出每个配方 name / 主母题与 `level-wall`·`jump-carpet` 标记 / 段长 / 实测事件统计（第 24 轮 `validateStage(1..20)` 全 ok / 0 invalid、20 关 5 阶段序列 unique=20；**`LEVEL_PROGRESSION` 共 20 项，对应 20 关第 1 阶段同名配方**；另 16 项含 `level-check`，逐关组合见 `core.ts`）。各关完整有序母题序列与 `rows / lanes / path / trail / carpetRows` 等参数以 `core.ts` `LEVEL_PROGRESSION` 为唯一事实，`魔潮` 配方的 `spike-stagger` 为 `rows:3 path:[1,2,0]`；本表不抄录原版任何关卡布局 / 坐标 / 组合 / 序列 / 数值表。

| 关序 | 名称（stage/round） | 主母题与 wall / jump 标记 | 段长 (m) | 事件总数 n | 门 g / hazard h / 跳台 j / 宝石点 gem | 关键内容 |
| --- | --- | --- | --- | --- | --- | --- |
| L1 | 启程（s1r1） | `gate-run` / `gem-slalom` / `serpentine-chain` / `spike-stagger`（无 wall / 无 jump） | 240 | 24 | 2 / 8 / 0 / 14 | 前松暖身，成长门与安全道宝石引导 |
| L2 | 长蛇（s1r2） | `serpentine-chain` 主（无 wall / 无 jump） | 252 | 30 | 2 / 9 / 0 / 19 | 蛇形敌链密度提升 |
| L3 | 星刺（s1r3） | `spike-stagger` / `gem-slalom` 主（无 wall / 无 jump） | 264 | 26 | 2 / 9 / 0 / 15 | 错落散刺 + 斜向宝石走位 |
| L4 | 飞跃（s1r4） | 含 `jump-carpet`（无 wall） | 248 | 31 | 2 / 11 / 1 / 17 | 首次跳台飞越 |
| L5 | 港区试炼（s1r5） | **含 `level-wall`**（无 jump） | 272 | 34 | 3 / 13 / 0 / 18 | `level-wall` d=165，lanes `E2@Lv402 / E2@Lv402 / E2@Lv165`（弱道 lane2） |
| L6 | 冰海初探（s2r1） | 刺毯主（无 wall / 无 jump） | 244 | 29 | 3 / 11 / 0 / 15 | 第二主题段起步，成长门增至 3 |
| L7 | 双毯（s2r2） | **含 `level-wall`** / `jump-carpet` | 256 | 29 | 2 / 13 / 1 / 13 | 双刺毯 + 跳台 + 三路等级墙 |
| L8 | 刺影长廊（s2r3） | `spike-carpet` 主（无 wall / 无 jump） | 268 | 35 | 3 / 18 / 0 / 14 | 高密度刺毯走廊 |
| L9 | 等级试炼（s2r4） | **含 `level-wall`** / `jump-carpet` | 252 | 31 | 3 / 10 / 1 / 17 | 等级墙 + 跳台 |
| L10 | 冰海终场（s2r5） | **含 `level-wall`**（无 jump） | 276 | 36 | 3 / 16 / 0 / 17 | 第二主题收尾，hazard 升至 16 |
| L11 | 赤霞起步（s3r1） | 含 `jump-carpet`（无 wall） | 248 | 35 | 2 / 13 / 1 / 19 | 第三主题段起步，事件量上调 |
| L12 | 双跳毯（s3r2） | **含 `level-wall`** / `jump-carpet` | 260 | 42 | 3 / 17 / 1 / 21 | 双跳毯 + 等级墙高密度 |
| L13 | 长链（s3r3） | `serpentine-chain` 长 / `jump-carpet`（无 wall） | 272 | 38 | 2 / 17 / 1 / 18 | 长蛇链与跳台交错 |
| L14 | 角魔阵（s3r4） | **含 `level-wall`**（无 jump） | 256 | 36 | 3 / 18 / 0 / 15 | 角魔等级墙阵与刺毯 |
| L15 | 赤霞终场（s3r5） | **含 `level-wall`** / `jump-carpet` | 280 | 43 | 3 / 17 / 1 / 22 | 第三主题收尾，长段高密度 |
| L16 | 碧晶起步（s4r1） | **含 `level-wall`** / `jump-carpet` | 240 | 35 | 2 / 14 / 1 / 18 | 第四主题段起步即含等级墙 |
| L17 | 双壁（s4r2） | **含 `level-wall`**（双壁）/ `jump-carpet` | 252 | 38 | 3 / 18 / 1 / 16 | 双三路等级墙 |
| L18 | 刺毯迷宫（s4r3） | **含 `level-wall`** / `jump-carpet` / `spike-carpet` | 264 | 46 | 2 / 20 / 1 / 23 | 高密度刺毯迷宫 |
| L19 | 魔潮（s4r4） | **含 `level-wall`** / `jump-carpet` | 248 | 44 | 3 / 22 / 1 / 18 | 敌群与陷阱总量上升 |
| L20 | 终局试炼（s4r5） | **含 `level-wall`** / `jump-carpet` | 272 | 54 | 4 / 23 / 1 / 26 | 20 关峰值：4 门 / 23 hazard / 54 事件 |
| Boss 段 | 每关第 6 段 | 3 门 + 3 宝石 + 1 障碍 + Boss d=54 | 60 | 8 | 3 / 1 / 0 / 3 + Boss | 不变：Boss `BOSS_BASE_LEVEL × S(stage)` |

> 汇总：20 个配方中 **12 关含 `level-wall`**（L5/7/9/10/12/14/15/16/17/18/19/20）、**16 关含 `level-check`**、**12 关含 `jump-carpet`**；段长沿用 `roundLengthFor` 基准 `[244,256,268,252,276]` ±4 m（clamp 232–280；Stage1 240/252/264/248/272）。表中逐关事件统计为第 19 轮基准，第 24 轮 `魔潮` 配方 `spike-stagger` rows 4→3 微调后的精确事件数以 `core.ts` 为唯一事实。第 18 轮 Stage1 配方统计（R1 2/8/0/19/29、R2 3/14/0/19/36、R3 3/13/1/17/34、R4 3/14/0/17/34、R5 3/19/1/20/43）保留作历史对照，见 `REVIEW.md`「关卡数据与节奏复核」。
>
> 历史数值表（第 1–15 轮）：旧版固定 120 m / 240 m 与 `8/22/36/43/50/64/78/92/106` 或 `16/44/72/93/100/128/156/184/212` 事件位已由变长配方取代；门加值 / 敌等级 / Boss 等级沿用 `BASE_GATE_ADD = [20,40,80,150,240]`、`BASE_ENEMY_LEVELS = [10,30,70,120,180]`、`ELITE_ENEMY_LEVEL = 30`、`BOSS_BASE_LEVEL = 900` 乘 `S(stage)`。

**第 24 轮分关卡曲线（现行线性难度；旧 `S = 2.4^(stage-1)` 指数曲线记为历史）**

| 关数 | `S = 1 + 0.35 × (stage - 1)` | 进入起始等级 `stageStartLevel` | 速度 (m/s) | 普通段长度 (m) | 至 Boss 触发 (m) | Boss 等级 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1.00 | 1 | 15 | 240 / 252 / 264 / 248 / 272 | 1330 | 900 |
| 2 | 1.35 | 0 | 16 | 基准 `[244,256,268,252,276]` ±4（clamp 232–280，滑动窗口） | 约 1330 | 1215 |
| 5 | 2.40 | 0 | 19 | 同上（第 5 关滑动窗口配方） | 约 1330 | 2160 |
| 10 | 4.15 | 0 | 23 | 同上（第 10 关滑动窗口配方） | 约 1330 | 3735 |
| 20 | 7.65 | 0 | 23 | 同上（第 20 关滑动窗口配方） | 约 1330 | 6885 |

> 历史指数曲线（第 19–23 轮）：`S = 2.4^(stage-1)`，第 1/2/3/4/5 关 S = 1.0000 / 2.4000 / 5.7600 / 13.8240 / 33.1776，Boss = 900 / 2160 / 5184 / 12442 / 29860；第 2 关 Boss 2160 过高是用户「玩完第二关又跳回第一关」的诱因之一，第 24 轮改线性 `STAGE_SCALE_STEP = 0.35`。

第 1 关至 Boss 触发约 `1330 / 15 ≈ 88.7 s`（第 19 轮实测检查点 16.27 / 33.43 / 51.37 / 68.48 / 87.30 s，Boss 胜利 92.17 s / 结算 93.28 s；第 18 轮 16.4 / 33.65 / 51.88 / 68.89 / 87.55 s，92.39 / 93.49 s）；第 24 轮第 2 关实测完整通关 90.4 s → 第 3 关。第 9 关起速度封顶 23 m/s（约 57.8 s 至 Boss 触发）；门加值、敌群基准与 Boss 等级按线性 `S` 增长，直到 `MAX_LEVEL` / `S` 上限（1e12）。第 2 关起进入新关卡等级归 0，故首关贪心路线表（从 1 级起）只适用于首关。

**第 20 轮角魔撞击掉级数值表（自有原创公式，与 `core.ts` 一致）**

| 常量 / 公式 | 取值 | 说明 |
| --- | --- | --- |
| `ENEMY_HIT_MIN_LEVEL_LOSS` | `10` | 单次掉级下限，保证低等级角魔撞击也有可见惩罚 |
| `ENEMY_HIT_LEVEL_LOSS_RATIO` | `0.5` | 按敌等级比例掉级 |
| `enemyHitLevelLoss(enemyLevel)` | `Math.max(10, Math.round(enemyLevel × 0.5))` | 纯函数，仅用于 `run.level < slot.level` 分支；最终等级 `max(1, run.level - loss)` 不低于 1 |
| `HIT_STAGGER_TIME` | `0.45` s | 撞陷阱 / 撞高等级角魔共用停顿时长 |
| `MAX_HP` / 单次撞击扣血 | `3` / `1` | 与陷阱共用 `damageRun(run, 1)`；`hp = 0` 才 `fail()` |

| 角魔等级 `slot.level` | Lv5 | Lv10 | Lv30 | Lv60 | Lv90 |
| --- | --- | --- | --- | --- | --- |
| 掉级 `enemyHitLevelLoss` | 10 | 10 | 15 | 30 | 45 |

> 说明：玩家已 1 级时仍显示名义 `-10 lv`（实际钳制到 1，与原版弹字表现一致）；上表为公式示例值，不是原版数值表搬用。

### 3.7 第 20 轮角魔碰撞机制（现行，据第三方通关录屏抽象观察改进）

- **触发与分支**：`BladeRush.ts` `handleHazard` 处理 `slot.kind === 'enemy'`，仅在 `jumpTimer <= 0` 时判定；`run.level >= slot.level` 走既有连斩击杀分支不变，`run.level < slot.level` 改走 `takeEnemyHit(slot.level)` 而不再 `fail()`。
- **扣血 / 掉级 / 反馈序列**：`damageRun(run, 1)` + `refreshHud()` / `pulseHp()`；若 `hp === 0` 走既有 `fail()`；否则 `run.level = Math.max(1, run.level - enemyHitLevelLoss(slot.level))`、`world.setLevel()`、`staggerTimer = HIT_STAGGER_TIME`、`chainTimer = 0`、`queuedShift = 0`、`clearCombo()`、`world.onPlayerHurt(this.lane)`、`addShake(0.55)`、`kickFov(-2.8)`、`flash('hit', 0.6)`、`sfx.hurt()`，并播放红色飘字 `-${loss} lv`（单个池化 DOM `levelLossEl` + Web Animations API，0.8 s；`hideLevelLoss()` 在连续触发 / `enterReady` / `enterReward` / checkpoint / `completeCheckpointSegment` / `fail` / `dispose` 时清理；不阻挡输入，与 Boss「等级不足!」横幅独立）。
- **边界与协同**：`jumpTimer > 0` 仍忽略整排高等级敌群；三路等级墙走错强道现在扣 1 血 + 掉级 + 停顿（不再秒败），弱道引导与 `validateStage` 校验不变；陷阱 `takeTrapHit`、Boss 判定 / 失败、宝石 / 门 / 跳台、关卡表 / 主题 / 美术全部不变。
- **观察依据（抽象）**：2026-12-26 第三方 B 站通关录屏 `BV16g41197Zs` STAGE 13 紫夜段可见撞到更高等级红角魔时出现红色「-10 lv」飘字并继续游戏（掉等级 + 受伤停顿，不立即失败），我方据此把「撞强敌即失败」改为扣血 + 掉级 + 停顿飘字；掉级公式与 3 血 / 0.45 s 停顿均为我方自洽设计，不复制原版数值表或布局（来源与局限见第 13 节）。

### 3.8 可见关卡编号与阶段语义（第 21 轮现行）

> 用户反馈（2026-12-26）：「一个关卡可以有多个阶段，但现在我看到的是每过一个阶段就关卡+1。我希望所有阶段过完，到打boss时才是真正完整的关卡+1」，附 HUD「第 7 关 + 5 阶段圆点 + Boss 图标」截图。本轮仅修正玩家可见编号与文案语义，**不改关卡数据、生成、数值、奖励公式、流程、解锁、主题或美术**。

- **关卡组成与推进**：1 个完整关卡 = 5 个普通阶段（`round = 1..5`，对应内部 `LEVEL_PROGRESSION` 的 L1–L5 / L6–L10 / … / L16–L20）+ 1 个 Boss 段；HUD 关卡号 `displayStage = this.run.stage` 在同一大关内**全程不变**（普通阶段 1–5、Boss 战、Boss 击败横幅、奖励面板、皮肤面板均显示「第 N 关」）。只有 Boss 击败 → 奖励面板 → 皮肤面板「下一阶段」→ `enterNextStage()`（`stage += 1; round = 1`）进入下一大关并回到准备态后，HUD 才变为「第 N+1 关」。
- **阶段进度反馈**：5 个阶段圆点 + Boss 图标的 `updateStageNodes()` 高亮规则不变，继续表示「大关内第几个阶段 / Boss」；旧实现 `displayStage = (this.run.stage - 1) * BOSS_SEGMENT_ROUND + this.run.round` 与 `completedDisplay = (stage - 1) * 6 + round` 把每个普通阶段和 Boss 段都算作「关 +1」，现已移除。
- **文案对照（现行）**：

  | 位置 | 第 21 轮现行文案 | 旧文案（历史） |
  | --- | --- | --- |
  | HUD 关卡号 | `第 ${run.stage} 关`（同一大关全程不变） | `(stage-1)*6 + round`（Stage2 第 1 阶段显示第 7 关） |
  | 普通阶段检查点横幅 | `阶段 ${round}/${ROUNDS_PER_STAGE} 完成! +${formatScore(baseReward)}`（如 `阶段 1/5 完成! +500`、`阶段 5/5 完成! +600`） | `第 X 关 完成! +N` |
  | Boss 击败横幅 | `第 ${cleared} 关 通过!`（`cleared = run.stage`，与新编号一致；Boss 战期间 HUD 仍为「第 N 关」+ Boss 节点高亮） | 同文案（旧编号语义不同） |
  | Boss 结算奖励面板标题 | `第 ${this.run.stage} 关 完成！`（新增 `rewardTitleEl`，`showReward()` 更新） | 固定「关卡完成！」 |
  | 商店 `unlockOnly` 皮肤点击提示 | `新角色解锁：完成任意阶段推进进度（当前 x/y）` | `新角色解锁：通关任意关卡推进进度（当前 x/y）` |

- **命名映射与不变项**：旧文档中「前 20 关（L1–L20）/ 20 关递进表」实为 **20 个普通阶段**（4 大关 × 5 阶段），HUD 现按大关显示第 1–4 关（第 2 大关对应 L6–L10）；`LEVEL_PROGRESSION` / `validateStage` 内部仍用 `levelIndex` / 段命名，不影响玩家可见显示与生成。检查点奖励公式 `500 + (stage-1)*100 + (round-1)*25`、`formatScore`、`recordStageClear`、`advanceSegment`、Boss `+500 × stage`、解锁逻辑与 `need`、横幅与奖励面板流程全部未改；内部注释「小关」对齐为「阶段 / Boss 整关」。

### 3.9 关卡进度保存与选关恢复（第 24 轮现行）

- **根因复现**：用户反馈「我在玩完第二关后发现又跳回了第一关，这是怎么回事？」——① 旧 `onStart()` 永远 `createRun()` 从第 1 关开始，存档没有关卡进度，失败/死亡后外壳「再来一局」或刷新页面都会回第 1 关；② 旧 `STAGE_SCALE_BASE = 2.4` 指数曲线使第 2 关 Boss 达 2160（起手阶段 1 重置为 0 级 + 起始升级偏移），普通玩家易在 Boss 失败→重开回第 1 关；③ 第 2 关 Boss 正常通关流程本身没有跳回 1 的代码 bug（ZCode 实机跑完第 2 关 5 阶段 + Boss，90.4 s 后进入第 3 关）。
- **存档契约**：`SaveData` 新增 `selectedLevel: number`（默认 1，`loadSave()` 夹到 `1..LEVEL_COUNT (1..20)`；旧存档缺字段自动回退 1，不影响既有 `gems` / `skin` / `weapon` / `theme` / `owned` / `upgrades` / `unlockProgress` / `tutorialSeen` / `muted`）。
- **进度写入时机**：Boss 通关 `nextStageFromSkin()` 在 `enterNextStage()` 后写 `save.selectedLevel = run.stage` 并 `saveNow()`；选关成功 `selectLevel(stage)` 写 `selectedLevel` 并保存；**普通阶段检查点不改变 `selectedLevel`**（避免只打完阶段就改写整关进度）。
- **恢复与重开**：`onStart()` 用 `createRunAtLevel(this.save.selectedLevel, startLevelBonus())` 从存档关卡恢复（第 1 阶段 / 0 分 / 3 血 / 等级 = `stageStartLevel(selectedLevel) + 起始升级偏移`）；因此通关第 2 关→进入第 3 关并记住第 3 关，之后刷新或「再来一局」从第 3 关恢复，不再回第 1 关。
- **第 20 关循环**：第 20 关 Boss 通过后循环回第 1 关（`createRunAtLevel(1, bonus)`、`selectedLevel = 1`），并在 `enterReady` 后显示横幅 `全部 20 关通过!`。
- **选关重置边界**：`selectLevel(stage)` 夹取 1..20、关闭弹窗、写 `selectedLevel` 并保存、`ended = false`、`run = createRunAtLevel(stage, startLevelBonus())`、`ctx.setScore(0)`、`enterReady()`；**保留**持久宝石余额、已解锁/已装备皮肤 / 武器 / 主题、升级项与解锁进度，仅重置本局关卡 / 阶段 / 得分 / 生命 / 等级。

## 4. 操作与移动端

- 键盘：`←` / `→` 或 `A` / `D` 换道，**每次一格，边沿触发**（`input.pressed('ArrowLeft' | 'KeyA' | 'ArrowRight' | 'KeyD')`），不要求按住，长按不连续换道；`P` / `Esc` 暂停由外壳负责。按钮焦点会主动 `blur()`（打开商店时 `shopBtn.blur()`、静音切换时 `muteBtn.blur()`、关闭商店时清除商店内焦点），避免方向键被按钮吞掉。
- 鼠标：在画布上按下并左右拖动等同触屏滑动；HUD 按钮独立 `pointer-events: auto`，不触发画布换道。
- 手机触屏（第 11 轮：仅左右滑动，轻点半屏换道已移除）：`SWIPE_THRESHOLD = 28` CSS px；按下首帧跳过累计以消除上一次手势残留，此后累计 `pointer.dx`，每达到 28 px 向对应方向换一格（长滑动可在一次手势内连续换多格，最终由 `clampLane` 限制在 0–2）；轻点或位移不足 28 px 不换道，也不结束教学（`finishTutorial` 仅在 `shiftLane` 或计时到期时调用）。原「`tapTime < 0.28` s 且 `tapDist < 14` px 按画布左/右半屏换道」分支及 `tapTime` / `tapDist` 字段已于第 11 轮删除，与 Google Play 商店描述「只用 swipe 控制」及 U0 底部「滑动奔跑!」教学一致。商店打开、Boss 演出、受击停顿（`staggerTimer > 0`）、跳跃飞行（`jumpTimer > 0`）、解锁面板（`mode === 'clear'`）或死亡时忽略换道输入；停顿期间键盘/滑动均无效且不排队，恢复后手势状态已复位；跳跃飞行期间换道输入进入 `queuedShift`（上限 ±2），落地立即执行。
- 通关后继续：解锁面板按钮 `.br-unlock-continue`「继续下一关」在 `UNLOCK_READY_DELAY = 0.45` s 内禁用（`.is-waiting`、提示「准备中…」），倒计时结束后可点击或按 Enter / 空格继续；0.45 s 内忽略继续输入防误触。
- **选关 UI（第 24 轮）**：顶部左侧 `.br-actions` 圆形 `选关` 按钮（`.br-round-btn.br-levels-btn`，`aria-label` / `title` =「选择关卡」，与齿轮、AD 圆钮并列；桌面 54px / 竖屏 48px / 横屏 44px）。点击进入 `.br-levels` 弹窗（`role="dialog" aria-modal aria-label="选择关卡"`，`z-index: 32`，`position: fixed` 全屏遮罩 + 居中卡片，标题「选择关卡」、副标题「选择关卡直接测试 · 每关 5 个阶段 + Boss」），列出 20 个 `.br-level-btn`（`第 N 关` + `LEVEL_NAMES[N-1]`，全部可点击不锁定；当前关金色 `.is-current` + `aria-current`）。点击任一关调用 `selectLevel(stage)` 切到所选关准备态并写入 `selectedLevel`；点遮罩或右上 44×44 `×` 关闭弹窗且不选关则继续原局；打开期间 `levelsOpen = true` 冻结游戏并拦截换道 / 起跑 / 打开商店等输入，`onPause` / `onEnd` / `dispose` 均关闭弹窗。
- 触控目标尺寸：右侧竖排 3 个亮蓝立体大按钮 `.br-side-btn`（皮肤 / 武器 / 颜色，68×76 px，分别调用 `openShop('skins' / 'weapons' / 'themes')`）、HUD 静音按钮 `.br-mute-btn`、商店页签与商品按钮、商店关闭按钮、解锁面板「继续下一关」按钮、第 24 轮选关按钮与 20 个 `.br-level-btn` 及弹窗关闭 `×` 按钮均 ≥ 44×44 CSS px（`.br-tab` / `.br-shop-close` / `.br-item` / `.br-unlock-continue` / `.br-round-btn.br-levels-btn` / `.br-level-btn` / `.br-levels-close`）；原「外观」按钮 `.br-shop-btn` 保留 DOM 但 CSS 隐藏，避免与右侧三入口重复。
- 手机 HUD / 按钮布局（第 8 轮原版风）：`.br-top` 使用 CSS Grid，顶部距 `58px + env(safe-area-inset-top)`；竖屏（`max-width: 600px`）两行——第一行左「亮蓝/深蓝立体得分卡」（数字下方含 3 颗亮面红心内联 SVG `.br-hp`）右「深蓝宝石胶囊 + 大号粉红切面钻石 + 亮蓝立体静音按钮」（`.br-score` / `.br-tools`），第二行居中粗黑/白描边斜体「第 N 关」+ 白环亮蓝/钢蓝圆形关卡节点 1–5 + 深色角魔 Boss 徽章与红色「新!」角标（active 橙金 / 已完成蓝，`.br-stage` / `.br-nodes`）；右侧中部竖排 3 个亮蓝立体大按钮 `.br-side`（皮肤 / 武器 / 颜色，原创 SVG 图标 + 白字，点击直达对应商店页签）。窄屏（`max-width: 360px`）与矮屏（`max-height: 480px`）进一步压缩字号与内边距，仍保持 44 px 按钮。顶部渐变遮罩 `.br-scrim` 在外壳顶栏区域保持透明。生命爱心在竖屏 `max-width: 600px` 为 16px / gap 2px / margin-top 3px，横屏/矮屏 `max-height: 480px` 为 15px / gap 2px / margin-top 2px；三视口（1280×720 / 390×844 / 844×390）均不与得分或关卡节点重叠。
- 首次进入教学（第 8 轮原版风）：底部 `.br-tutorial` 显示「滑动奔跑!」白色粗黑描边斜体大标题 + 黄色左右双向箭头 + 原创卡通手指滑动图标 + 副标题「左右滑动 · 换道斩敌」，`pointer-events: none`，`TUTORIAL_SECONDS = 4` s 后或首次换道后消失并写 `tutorialSeen`；`prefers-reduced-motion` 下关闭浮动/箭头/手指动画；过程中 `.br-banner` 显示段/过关横幅，`.br-flash` 显示边缘闪光。
- 竖屏（390×844）：相机拉高拉远（FOV 62°，见第 7 节），确保 3 条道与前方赛道在画面内；HUD 位于顶部紧凑区域，右侧 3 个 `.br-side-btn` 与底部教学均不遮挡核心赛道。
- 横屏（844×390）：FOV 58°，相机适当靠近；HUD 压缩，商店卡片宽度放宽至 640 px、商品列表 `.br-shop-list` 可纵向滚动，解锁面板采用横向紧凑卡片（宽 `min(720px, 100vw - 24px)`、按钮 `min-width: 160px` / `min-height: 44px`），按钮仍 ≥ 44 px。
- **选关弹窗响应式（第 24 轮）**：桌面（1280×720）5 列×4 行、卡片 `max-width: 640px`；≤600px 竖屏（390×844）4 列×5 行、卡片 `calc(100% - 24px)`、按钮 `min-height: 54px` 并缩小字号；≤360px 再收紧；`max-height: 480px` 横屏（844×390）5 列、卡片 `max-height: calc(100% - 16px)`、按钮 `min-height: 46px` 且卡片内部可滚动；`prefers-reduced-motion` 下禁用动画。ZCode 实测三视口顶部 `.br-actions` / `.br-stage` / `.br-tools` 无重叠、按钮文字无溢出，弹窗卡片与关闭按钮均在视口内、触控目标 ≥ 44×44。
- 安全区（`env(safe-area-inset-*)`）：`.br-hud` 的 `--br-top/left/right/bottom`、`.br-shop` 四边 padding，以及 `#app .gs-topbar` / `.gs-toast` / `.gs-modal` 均使用安全区变量；`index.html` 已有 `viewport-fit=cover`。
- 音频在用户手势后启动：窗口 `keydown`、画布 `pointerdown`、`onStart()`、`onResume()` 与任一音效 `acquire()` 时创建或 `resume()` `AudioContext`（含 `webkitAudioContext` 兜底）；未解锁前不报错、不排队补播。
- 触屏上不显示「按 P / Esc」等键盘提示；外壳自带提示由外壳控制，本游戏不额外绘制键盘提示。

## 5. 内容与关卡

### 5.0 第 24 轮现行内容与关卡：20 个完整关卡（与 `core.ts` / `world.ts` 一致）

> **第 24 轮命名映射（2026-12-26，现行；覆盖第 21 轮「4 大关 × 5 阶段」映射）**：`LEVEL_COUNT = 20`，HUD 大关号 = `run.stage` 直接对应第 1–20 关，1 个完整关卡 = 5 个普通阶段 + Boss（沿用第 21 轮关卡语义）；第 N 关第 k 阶段（`roundIndex = 0..4`）使用 `LEVEL_PROGRESSION[(N-1+k) % 20]` 滑动窗口，第 1 阶段用第 N 个同名原创配方，后续 4 阶段顺延下一关配方，第 21 关起同理循环。20 关名 `LEVEL_NAMES`：启程, 长蛇, 星刺, 飞跃, 港区试炼, 冰海初探, 双毯, 刺影长廊, 等级试炼, 冰海终场, 赤霞起步, 双跳毯, 长链, 角魔阵, 赤霞终场, 碧晶起步, 双壁, 刺毯迷宫, 魔潮, 终局试炼。`魔潮` 配方 `spike-stagger` 由 `rows:4 path:[1,2,0,1]` 调为 `rows:3 path:[1,2,0]`；`validateStage(1..20)` 全 ok（0 invalid）、20 关 5 阶段事件签名组合 unique=20；线性难度 `STAGE_SCALE_STEP = 0.35`。选关弹窗 20 关全部可点击不锁定，方便直接测试任意关卡。详见第 3.5 / 3.6 / 3.9 节。
>
> **第 21 轮命名映射（历史，已被第 24 轮 20 个完整关卡覆盖）**：HUD 大关号 = `run.stage`（1 大关 = 5 普通阶段 + Boss，Boss 击败结算后才 `stage += 1`）；旧称「前 20 关（L1–L20）/ `LEVEL_PROGRESSION` 20 关显式递进表」对应 20 个普通阶段（`levelIndex = (stage - 1) * 5 + roundIndex`，即 4 大关 × 5 阶段），HUD 依次显示「第 1–4 关」；第 24 轮将 20 个配方以滑动窗口扩展为 20 个完整关卡。
>
> **第 19 轮增量（2026-12-26，仅 `core.ts` 关卡递进 + `world.ts` 池微调；`BladeRush.ts` 与全部美术 / 主题 / 资产不变）**：
> - **前 20 个普通段显式递进表 `LEVEL_PROGRESSION`**：`levelIndex = (stage - 1) * 5 + roundIndex`（stage 1..4 × round 1..5），每关独立 name（L1 启程、L2 长蛇、L3 星刺、L4 飞跃、L5 港区试炼、L6 冰海初探、L7 双毯、L8 刺影长廊、L9 等级试炼、L10 冰海终场、L11 赤霞起步、L12 双跳毯、L13 长链、L14 角魔阵、L15 赤霞终场、L16 碧晶起步、L17 双壁、L18 刺毯迷宫、L19 魔潮、L20 终局试炼）与独立母题序列（8 母题：`gate-run` / `gem-slalom` / `serpentine-chain` / `spike-stagger` / `spike-carpet` / `level-check` / `jump-carpet` / `level-wall`，带 rows / lanes / path / trail / carpetRows 等参数），前松后紧；逐关事件统计与长度见第 3.6 节。12 关含 `level-wall`（L5/7/9/10/12/14/15/16/17/18/19/20）、16 关含 `level-check`、12 关含 `jump-carpet`；Boss 段 60 m / Boss d=54 / 3 门 + 3 宝石 + 1 障碍 + Boss 不变。
> - **`level-wall` 三路等级墙规则与公平性**：单 hazard 行三条 lane 全为 enemy（每道 count 1–2），一条弱道 `level = max(1, round(baseEnemy × 0.9–1.15))` 且封顶「到达墙前贪心可达等级 ×0.9」确保可斩；另外两道强道 `level ≥ max(weak+1, ceil(weak×1.4), round(baseEnemy×1.7–2.3×boost))`；弱道由种子确定性选择，墙前弱道放 2 颗引导宝石，墙前 ≥9 m 必有成长门；`validateStage` 校验弱道 ≤ 可达×0.9、强道 ≥ ceil(weak×1.4)、组间距 ≥8 m、3 道合法、聚类为独立 hazard 组。已录原版第 2 关可见多只高等级角魔形成等级墙（抽象观察），我方 `level-wall` 仅借鉴「多道等级压制检验」这一抽象机制，其单排三路强度差 / 弱道封顶 / 引导宝石 / 校验公式全部自定。**失败风险**：走错强道且等级不足在第 19 轮会本局失败，**第 20 轮起改为扣 1 血 + 掉级 + 停顿飘字（HP 归零才失败）**；墙前 ≥9 m 换道窗口与补救手感偏紧，需真机 / 手玩调平（见第 3.7 / 12 节）。
> - **`stage ≥ 5` 轮换**：按 `(stage - 5) * 5 + roundIndex` 在后 10 关确定性轮换，并叠加 `enemyBoostFor(stage)`（≤1.25×）与 `stageScaleFor`，slalom / 蛇列密度提升；段长沿用 `roundLengthFor` 基准 `[244,256,268,252,276]` ±4 m（clamp 232–280）。
> - **`validateStage` 更新**：可通过性（空 lane / 可斩 enemy / 3 道全 trap 需 jump 覆盖；level-wall 行要求弱道 ≤ 可达×0.9 且前有成长门）；聚类支持 level-wall 独立组；每段门 2–4、hazard 8–26、jump 0–2、≥3 组、≥4 签名、相邻不同、Boss 可达。`validateStage(1..10)` 全 true、确定性 true。
> - **`world.ts` 池微调**（以最终代码为准），回收 / 复位 / `dispose()` / public 签名不变；美术 / 主题 / 资产无变更，第 7 / 9 节与第 9 节资产计划表均沿用第 16 / 17 / 18 轮现行版本。

- **赛道 / 场景（第 16 轮新几何 + 第 18 轮地图色调回旧）**：3 条平行道（`LANE_WIDTH = 2.3`、中心 x = -2.3 / 0 / +2.3）、12 m 贴图循环、两侧护栏与循环星灯柱 / 风铃，路边景物与远景按绝对赛道距离流式加载与雾外回收；主题仍由商店装备 `save.theme` 决定，**关卡推进不自动轮换**，`ThemeId` 与价格不变，名称与色板恢复第 16 轮前旧版（用户反馈「粉色的地图不好看，改回原来的色调」）：
  - `skyport`「晴空港」：亮青蓝天空 `1f8fff→67ccff→e8fbff→9fe6ff`、雾 `d9f5ff`、路 `f2fbff`、肩 `bfefff`、车道线 `7fd4f5`、箭头 `3cc9ff`、边线 `1fb8ff`、accent `24c8ff` / `ffe066`、地面 `7fd9f5`、剪影 `3f8fe0/59b6f0/2f73c8`、道具 `e6f8ff/9fe8ff/5fc8f5`、太阳 `fff6c8/ffe27a`、hemi `d8f4ff/4f8fb8`、sun `2.2`；`drawSky` 亮青蓝 + 白云 / 淡蓝城 + 行星 / 暖金太阳，`drawRoad` 奶白 / 淡青道 + 青蓝人字箭头与青蓝边线，`drawGround` 亮青蓝镜面海，保留第 16 轮浮空城 / 圆顶 / 糖塔造型；旧版 `THEME_LOOKS`（`fogNearAdd 6 / fogFarAdd 14`、hemi `1.95` / ambient `8fd8ff 0.55` / sun `2.8` / railTop `f2fdff` / pole `e8f8ff` / lamp `9ff2ff`）。
  - `sunset`「赤霞谷」：桃橙天空 `ff5f5a→ff9a5f→ffe0a6→ffb877`、雾 `ffd7a3`、路 `fff1d4`、肩 `ffc58a`、车道线 `ffb36b`、箭头 `ff7a3d`、边线 `ff5f3a`、accent `ff8a3d` / `ffe36e`、地面 `e98f58`、剪影 `c24f3a/e26a45/9c3c34`、道具 `ffd7a0/f28b52/c95a3c`、太阳 `fff4c2/ffb347`、hemi `ffe6cf/8a4030`、sun `2.3`；`drawSky` 桃橙晚霞 + 暖黄落日，`drawRoad` 奶油蜜桃路 + 橙 / 金纹与橙红箭头，`drawGround` 赤褐 / 沙金，保留第 16 轮圆润台地造型；旧版 `THEME_LOOKS`（hemi `1.9` / ambient `ffa878 0.5` / sun `2.9` / railTop `ffe6b8` / pole `8a4a2a` / lamp `ffd36e`）。
  - `jade`「碧晶涧」：靛蓝→薄荷暮色天空 `272c7e→4f58bd→a6f2e2→6bc9c4`、雾 `a2e6de`、路 `e4ddff`、肩 `bcb0f0`、车道线 `b7a6ff`、箭头 `7cf5df`、边线 `5ef2d6`、accent `5ef2d6` / `c9a8ff`、地面 `4652ac`、剪影 `303a8f/4a55b8/6d6fd6`、道具 `9ff7e4/c9b8ff/7f8fe8`、太阳 `f2ffe0/9ff7e4`、hemi `bff5ec/2a2f6a`、sun `1.9`；`drawSky` 靛蓝暮色 + 薄荷水晶峰，`drawRoad` 淡紫 / 薄荷路 + 青 / 紫纹与青绿箭头，`drawGround` 靛蓝 / 翡翠水面，保留第 16 轮水晶峰 / 星灯造型；旧版 `THEME_LOOKS`（hemi `1.95` / ambient `8ff2e0 0.55` / sun `2.7` / railTop `e8fff8` / pole `e0f4ee` / lamp `fff2a8`）。
  - 三套天空 / 地面 / 道路 CanvasTexture、雾、光照、props / far layers / cloud 均由 `drawSky` / `drawGround` / `drawRoad` 与程序化几何原创生成并 `this.track(...)` 释放；**只将环境去粉 / 去蜜桃 pastel，保留第 16 轮新几何造型与主角 / 怪物 / Boss / 皮肤武器配色**。
- **终点（第 16 轮去龙，第 18 轮阶梯回旧饱和彩虹）**：`world.ts` 完全删除终点飞龙（`createDragonBodyGeometry` / `createDragonWingGeometry`、`FINISH_DRAGON_*`、`FinishSlot` dragon / wing、`updateFinish` 龙动画及 `clearTrack` / `releaseBindings` / `resetRun` 引用）；保留黑白格踏板 + 上行 7 级 / 星徽白平台 / 下行 7 级彩虹阶梯 + 标签 / 沿坡宝石，平台装饰仅金色星徽 / 星环纹（无生物）；第 18 轮阶梯改回旧版饱和彩虹 `[ff4b3e,ff9a2e,ffe04a,4fe06a,35d6e8,4f8cff,b06bff]`，**终点仍无龙**。实机确认跨越终点无高度跳变、无龙（见 `analysis/round16-17/finish-ramp-up.jpg`、`finish-platform-no-dragon.jpg`、`jade-finish-ramp-no-dragon.jpg` 与 `analysis/round18/`）。
- **敌人 / 障碍**：普通怪「软糖星兽」——水滴形圆胖果冻 + 奶油亮肚高光 + 圆亮豆豆眼与白色眼神光 + 双圈螺旋腮红 + 发光星形天线 + 短圆手脚 + 糖珠 / 小星点，三色变体 `#ff9f8a` / `#ff7ac8` / `#c9b8ff`，单 mesh 顶点色合并，池 120→180（第 18 轮扩池）；精英怪「暮星甲兽」——深靛 / 暮紫软胶 + 珍珠白陶瓷肩 / 胸 / 膝 / 头甲 + 暖金细边 + 月牙冠角 + 胸口青色四角星裂纹发光 + 短粗圆拳 / 圆脚 / 小尾，`>= ELITE_ENEMY_LEVEL`、1.25× 体型，池 / 击飞不变；等级牌配方（普通釉青 / 淡紫底，精英暖金 / 洋红强调，深靛底金边白字）。第 18 轮敌群按母题排布：`serpentine-chain` 单道 4–5 个 `enemy-only` hazard（间距 4.4–6.0 m，±1 车道蛇形，队首 1 只 ×1.45–1.60 高等级角魔，其余 3–5 只/组，总计 12–20 只，配 2–3 颗安全道引导宝石）、`level-check` 1–3 只单道角魔 blocker（`count 1–2`、等级 ≥30，留 ≥2 空道，替代第 17 轮 7–10 只精英长队）；连斩 / 高抛 / 慢动作 / 2 格输入缓冲契约不变。陷阱每排支持 2–3 个 trap（`HazardBinding.trap → traps` 数组），第 18 轮 `spike-carpet` 为 5–8 排同 1–2 道 `trap-only`（间距 1.85–2.10 m、留 ≥1 空道）、`spike-stagger` 为 2–4 排单道错落散刺（间距 8.5–11.0 m、留 2 空道）、`jump-carpet` 为跳台后 1–3 排 3 道全 trap；陷阱外观改黑曜 / 深紫底 `1b1430/34246e` + 亮红 / 珊瑚尖刺 `ff4b3e/ffa06a`，撞上仍扣 1 血 + `0.45` s 停顿，3 血耗尽才失败。
- **道具（第 18 轮旧色系）**：门板白色 / 青蓝 / 深靛 + 青 / 金边（`GATE_TONE_COLORS = 24c8ff / ffb347 / d96bd8`，`add` 青蓝白 / `mult` 暖金橙 / `gems` 白→青蓝→深靛）；跳台深靛 / 蓝紫底 + 青环 + 白 / 金箭头；星晶宝石保留小面积青→淡紫→粉渐变（地面宝石线与空中宝石串）；跳台仍无高架平台、14 m 弹跳飞行弧线峰值 3.2 m，由 `jump-carpet` 母题配置。
- **外观商店**：6 皮肤「棱晶游侠」`azure` /「蜜桃星使」`coral` /「薄荷晶客」`mint` /「暮星领主」`royal` /「樱晶剑客」`sakura` /「极光星刃」`aurora` 与 3 武器「棱镜双刃」`twin` /「流光长刃」`long` /「星云晶刃」`nova`，**id / price / unlockOnly / shape 与全部动画 rig 契约不变**；主角「棱晶游侠」为珍珠白 / 淡紫陶瓷甲 + 深靛软胶内衬关节 + 流线圆头盔 + 极光青护目镜带 + 半透明玻璃鳍冠 + 胸口四角星徽 + 圆肩甲 / 护手 / 护膝 / 靴 + 短披肩与双飘带 + 双持月牙「棱镜双刃」（青→薄荷→粉渐变 + 暖金护手 / 柄尾 + 半透明淡紫外轮廓背衬 + 柔光），保留 `playerRoot` / `playerRig` / `armL` / `armR` / `legL` / `legR` / `capeGroup` / `scarfRing` / `scarfL` / `scarfR` / `blades` / `playerLabel` / `playerShadow`。
- **Boss「星核巨像」**：珍珠白 / 淡紫陶瓷装甲 + 深靛关节 + 暖金镶边 + 弯月王冠与星尖 + 背后星晕环 + 星芒吊饰 + 彗星披带 + 青绿→洋红多切面棱镜水晶巨拳 + 胸口发光星核 / 光晕 / 星芒；保留 `bossGroup` / `bossBody` / `bossArmL` / `bossArmR` / `bossCore` / `bossCoreGlow` / `bossRingA` / `bossRingB` / `bossShadow` / `bossLabel` / `bossParts` 与蓄力 / 反击 / 击飞死亡 / 碎裂 / 恢复 / `BOSS_SCALE = 1.2` / `BOSS_LABEL_Y = 8.15` 等契约，VFX 配色同步极光青 / 棱镜粉 / 暖金 / 白（见 `analysis/round16-17/boss-star-core-colossus.jpg`、`boss-victory.jpg`）。
- **对象池与流式加载增量（第 17 轮兼容扩容，第 18 轮仅扩池）**：第 17 轮门 28→32、敌等级牌 6→16、敌单体 48→120、陷阱 4→24、宝石 8→40、跳台 4 且支持每排 2–3 trap（`HazardBinding.trap → traps` 数组）；第 18 轮进一步门 32→40、敌等级牌 16→32、敌单体 120→180、陷阱 24→72、宝石 40→96、跳台 4→8（粒子 360 / 斩击弧光 12 / 扩散环 8 / 径向闪光 8 不变），回收 / 复位 / `dispose()` / public 签名不变，`BladeRush.ts` 未改；普通段切换 `base += roundLengthFor(stage, round)`，Boss 段仍在 `BOSS_TRIGGER_D = 54` 触发并 `base += 54`，保证 `progress 54 → 0` 世界坐标连续；id 冲突隔离语义不变。
- **原创关卡与授权登记（第 19 轮现行；第 18 轮第二版为母题库来源）**（依据 `docs/tools/original-levels.md`）：全部数据为自有原创，**无授权使用项**；原版观察（已录 stage1 / stage2 + 12 张商店实机截图 `gp-01..12.jpg`）仅作抽象机制 / 节奏 / 难度曲线参考，不搬运原版地图 / 坐标 / 障碍组合 / 关卡序列 / 数值表 / 生成表；原版第 3 关以后实机未采集到，本轮「前二十关」为基于原版抽象节奏的我方原创递进设计，不是原版关卡数据复刻。

  | 数据项（文件 / 关卡编号） | 来源 / 权利方 | 授权依据 | 授权范围 | 使用位置 | 修改说明 | 凭证索引 | 登记日期 |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | `roundLengthFor` 段长表与 ±4m 抖动 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 第 18 轮自主设定基准 `[244,256,268,252,276]`（clamp 232–280；Stage1 240/252/264/248/272）；不对应原版关卡长度 | 无（代码即来源） | 2026-12-25 |
  | 第二版 7 母题生成规则与 R1–R5 配方 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | `serpentine-chain`（4–5 单道 enemy-only hazard、间距 4.4–6.0m、±1 车道、队首 ×1.45–1.60、总计 12–20 只、2–3 安全道宝石）、`spike-carpet`（5–8 排同 1–2 道 trap-only、间距 1.85–2.10m、留 ≥1 空道、4–6 斜线 / 之字宝石）、`level-check`（1–3 只单道 blocker、count 1–2、间距 9.5–12.0m、等级 `max(ELITE×scale×1.15–1.60, baseEnemy×1.15–1.80)` 且 ≥30、留 ≥2 空道）、`gem-slalom`（5–8 颗、间距 1.9–2.3m、每颗 3–7 宝石、每 1–2 颗换道）、`spike-stagger`（2–4 排单道 trap-only、间距 8.5–11.0m、留 2 空道）、`jump-carpet`（跳台前 3 引导宝石 + 后 5.0–9.4m 内 1–3 排 3 道全 trap、行距 1.9–2.2m）、`gate-run`（1–2 排三选一，add `0.8/1.5/2.4×BASE_GATE_ADD×stageScaleFor`、mult 2/3、gems 5–14）；仅复用 `TrackEvent gate/hazard/gem/jump/boss`，种子 `hashSeed(stage*97+13, round*131+7)` + `mulberry32`；不搬原版布局 / 组合 / 序列 | 无（代码即来源） | 2026-12-25 |
  | 关卡数值与事件量级表 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 每普通段 2–4 门、8–24 hazard、0–2 跳台、≥3 母题组、≥4 种事件签名、≥1 条 ≥4 颗宝石线；`BASE_GATE_ADD`、`BASE_ENEMY_LEVELS`、`ELITE_ENEMY_LEVEL`、`BOSS_BASE_LEVEL=900` 与 `S(stage)` 自洽设定，不搬原版整表 | 无（代码即来源） | 2026-12-25 |
  | `validateStage` 公平性校验规则（第二版） | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 累计等级贪心、范围与严格递增、按类型间距（蛇列 4.0–6.8m、刺毯 / 跳毯连续 trap 行 1.6–4.2m、散刺 7.5–12.5m、跳台覆盖 4–12m、其余结构 ≥8m、gem ≥1.6m、跳台间 ≥22m）、母题组聚类校验、每段最低量、hazard 可通过性与 Boss 可达，全为自定规则 | 无（代码即来源） | 2026-12-25 |
  | Boss 段布局（门 / 宝石线 / hazard / Boss d=54） | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 自主设定 d=6/18/30、33/35.8/38.6、42、54（60 m、8 事件）；未使用原版 Boss 关数据 | 无（代码即来源） | 2026-12-25 |
  | `world.ts` 对象池扩容 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `world.ts` | 门 40 / 敌牌 32 / 敌单体 180 / 陷阱 72 / 宝石 96 / 跳台 8；仅容量改动，回收 / 复位 / `dispose()` / public 签名不变 | 无（代码即来源） | 2026-12-25 |
  | `LEVEL_PROGRESSION` 前 20 关显式递进表（第 19 轮） | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | `levelIndex = (stage-1)*5 + roundIndex`（stage 1..4 × round 1..5），L1 启程 ~ L20 终局试炼每关独立 name / 母题序列 / 参数（rows / lanes / path / trail / carpetRows 等），前松后紧；12 关含 `level-wall`、16 关含 `level-check`、12 关含 `jump-carpet`；段长沿用 `[244,256,268,252,276]` ±4 m（clamp 232–280），Boss 段 60 m / Boss d=54 不变；`stage ≥ 5` 按 `(stage-5)*5 + roundIndex` 在后 10 关确定性轮换并叠加 `enemyBoostFor(stage)`（≤1.25×）与 `stageScaleFor`、slalom / 蛇列密度提升；不是原版第 1–20 关数据复刻 | 无（代码即来源） | 2026-12-26 |
  | `level-wall` 三路等级墙母题（第 19 轮） | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 单 hazard 行三 lane 全 enemy（每道 count 1–2）；弱道 `max(1, round(baseEnemy×0.9–1.15))` 封顶到达墙前贪心可达×0.9；两强道 `≥ max(weak+1, ceil(weak×1.4), round(baseEnemy×1.7–2.3×boost))`；种子确定性选弱道，墙前弱道 2 引导宝石、≥9 m 必有成长门；仅抽象借鉴「多道等级压制检验」，不对应原版 Lv300/Lv300/Lv30 或 Lv150/Lv150 的具体排位 / 数值表 | 无（代码即来源） | 2026-12-26 |
  | `validateStage` 第 19 轮规则更新 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` | 可通过性增加 level-wall 弱道 ≤ 可达×0.9 与墙前成长门校验；聚类支持 level-wall 独立组；每段门 2–4 / hazard 8–26 / jump 0–2 / ≥3 组 / ≥4 签名 / 相邻不同 / 3 道全 trap 需 jump 覆盖 / Boss 可达；`validateStage(1..10)` 全 true、确定性 true | 无（代码即来源） | 2026-12-26 |
  | `world.ts` 第 19 轮对象池微调 | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `world.ts` | 仅池微调（以最终代码为准），配合 20 关递进的事件上限；回收 / 复位 / `dispose()` / public 签名不变，`BladeRush.ts` 未改 | 无（代码即来源） | 2026-12-26 |
  | `LEVEL_COUNT = 20` / `LEVEL_NAMES` / 滑动窗口 / 线性难度（第 24 轮） | 自有原创 | 不适用（自有） | 本作可修改 / 商用 / 再分发 | `core.ts` / `BladeRush.ts` | 20 个完整关卡（每关 5 阶段 + Boss），第 N 关第 k 阶段用 `LEVEL_PROGRESSION[(N-1+k) % 20]`；`魔潮` `spike-stagger` rows 4→3 / path `[1,2,0,1]→[1,2,0]`；`STAGE_SCALE_STEP = 0.35` 替代 `STAGE_SCALE_BASE = 2.4`；`createRunAtLevel` 与 `save.selectedLevel`；仅借鉴原版抽象机制 / 节奏 / 难度曲线，不复制原版关卡布局 / 坐标 / 组合 / 序列 / 数值表 | 无（代码即来源） | 2026-12-26 |

  **第 24 轮 20 完整关卡原创性声明**：20 关仅参考原版抽象机制与节奏（长蛇怪列、长刺毯、等级墙、跳台、成长门、多关卡递进），母题顺序 / 车道路径 / 行数 / 数值全部为我方原创；滑动窗口配方组合与线性难度曲线 `1 + 0.35 × (stage-1)` 为我方自洽设计，20 关 5 阶段事件签名组合 unique=20，无原版地图 / 坐标 / 障碍组合 / 关卡序列 / 数值表复制，无新美术 / AI / 授权数据，**授权使用关卡数据：无**。下表第 19 轮逐关差异点作为 20 个配方基准的历史记录保留。

  **第 19 轮 20 关相对原版的抽象差异点（每关 ≥2 点；仅借鉴原版抽象机制 / 节奏 / 难度曲线，布局 / 组合 / 顺序 / 数值全部原创，无授权数据）**：
  - 共同抽象边界：①② 只保留「自动前进 + 3 道换道 + 等级门成长 + 按等级压制敌群 + 陷阱 / 跳台 / 宝石 + 关底 Boss + 前松后紧」的品类节奏；我方 20 关的段长、母题有序序列、车道洗牌、等级公式、事件统计与生成种子均自主设定，**不复制原版地图 / 布局 / 坐标 / 障碍组合 / 关卡序列 / 整表数值 / 生成表，未用脚本批量迁移**；商店 12 张实机截图与已录 stage1 / stage2 仅用于抽象观察与不可复用清单核对。
  - L1 启程 ~ L4 飞跃：① 前 4 关采用 `gate-run` / `gem-slalom` / `serpentine-chain` / `spike-stagger` / `spike-carpet` 的缓坡递进（24→30→26→31 事件，240/252/264/248 m），不对应原版第 1–4 关具体排布；② L4 才首次引入 `jump-carpet`（j=1），弱道引导宝石与跳台覆盖约束为我方自定，非原版蓝箭头弹射板 / 棋盘格坡道序列。
  - L5 港区试炼 ~ L10 冰海终场：① 首次出现原创 `level-wall`（L5 d=165，lanes `E2@Lv402 / E2@Lv402 / E2@Lv165`，弱道 lane2 + 2 引导宝石 + ≥9 m 成长门），区别于原版商店截图可见的 Lv300/Lv300/Lv30、Lv150/Lv150 三路等级墙具体摆放与数值表；② 6 关中 4 关含 `level-wall`（L5/L7/L9/L10）、2 关含 `jump-carpet`（L7/L9），长度 244–276 m、事件 29–36，顺序与统计均为我方自定。
  - L11 赤霞起步 ~ L15 赤霞终场：① 中段密度抬升（L12 双跳毯 42 事件、L15 赤霞终场 43 事件 / 280 m），3 关含 `level-wall`（L12/L14/L15）与多组 `jump-carpet`，不逐关对应原版第 11–15 关；② `level-wall` 强度由 `baseEnemy` / `enemyBoostFor` 与我方弱道封顶公式生成，强道差 ≥ ceil(weak×1.4)，与原版巨型角魔墙的数值结构不同。
  - L16 碧晶起步 ~ L20 终局试炼：① 后 5 关全部含 `level-wall`（L17 双壁为双墙），事件数 35→38→46→44→54、hazard 14→23、L20 达 4 门 / 23 hazard / 1 跳台 / 26 宝石点，前松后紧曲线自定；② `stage ≥ 5` 确定性轮换与 ≤1.25× `enemyBoostFor` 叠加属我方无尽递进规则，非原版关卡序列或数值表。
  - Boss 段：① 3 门 + 3 宝石 + 1 障碍 + Boss d=54（60 m、8 事件）保持不变，不使用原版 START BOOST / 蓝箭头弹射板 / 棋盘格坡道 / 彩虹台阶 / 龙的连续序列；② Boss 等级 `BOSS_BASE_LEVEL × S(stage)`、胜负演出时序均为自定，原版 Boss 关未录屏【待验证】。

  **第 18 轮每轮相对原版的抽象差异点（历史记录，母题库来源；已录原版 stage1/stage2 仅作抽象观察）**：
  - R1 暖身长蛇：① 以 `gate-run` + `gem-slalom` + `serpentine-chain`（单道 4–5 只蛇形敌链、队首 ×1.45–1.60 高等级角魔）+ `spike-stagger ×3` 起步，不对应原版开场排布；② 240 m / 29 事件（2 门 / 8 hazard / 0 跳台 / 19 宝石）为我方确定性配方，不复制原版第 1 关坐标 / 顺序 / 数量表。
  - R2 冰海刺毯：① `spike-carpet`（5–8 排同 1–2 道 trap-only + 安全道 4–6 颗斜线 / 之字宝石）+ `level-check ×2` 为原创组合与等级墙结构（1–2 只 blocker、留 ≥2 空道，非原版多只巨型角魔连续墙）；② 252 m / 36 事件（3 门 / 14 hazard / 0 跳台 / 19 宝石）由我方母题规则生成，不做原版镜像 / 等比缩放。
  - R3 刺毯飞跃：① `spike-carpet` + `jump-carpet`（跳台后 5.0–9.4 m 内 1–3 排 3 道全 trap，均在 14 m 飞行窗口）+ `serpentine-chain 长` + `level-check ×2` 原创交错，车道按种子洗牌；② 264 m / 34 事件（3 门 / 13 hazard / 1 跳台 / 17 宝石），跳台覆盖约束与间距为自定校验规则。
  - R4 角魔试炼：① `level-check ×3`（≥30 级、留 ≥2 空道、间距 9.5–12.0 m）+ `serpentine-chain` + `spike-carpet + gem` 为原创强度阶梯，替代第 17 轮 7–10 只精英长队；② 248 m / 34 事件（3 门 / 14 hazard / 0 跳台 / 17 宝石），等级公式 `max(ELITE×scale×1.15–1.60, baseEnemy×1.15–1.80)` 自定。
  - R5 终局冲刺：① `serpentine-chain 长` + `spike-carpet + gem` + `jump-carpet` + `level-check ×2–3` + `spike-stagger` + `gem-slalom` 高密度混合，签名与相邻段不同；② 272 m / 43 事件（3 门 / 19 hazard / 1 跳台 / 20 宝石），stage≥2 确定性轮换中间母题、奇偶翻转车道、密度小幅上升，非原版关卡序列。
  - Boss 段：① 3 门 + 4 颗安全道宝石线 + 单排 hazard（奇数关敌群 / 偶数关陷阱）+ Boss d=54 为本方原创节奏，不使用原版 START BOOST / 蓝箭头弹射板 / 棋盘格坡道 / 彩虹台阶 / 龙的连续序列；② Boss 等级 `BOSS_BASE_LEVEL × S`、60 m 段长与胜负演出时序均为自定，原版 Boss 关未录屏【待验证】。

### 5.1 历史版本演进记录（第 1–15 轮；与 5.0 冲突处以 5.0 为准）

- 赛道 / 场地（第 8 轮原版风亮面高饱和重做）：3 条平行道（道宽 `LANE_WIDTH = 2.3` 世界单位，中心 x = -2.3 / 0 / +2.3，路面半宽 `ROAD_HALF_WIDTH = 4.2`），路面 264 m 长（中心 z = -102，覆盖 z ≈ +30 ~ -234）、12 m 贴图循环、两侧护栏与每侧 17 根循环灯柱（间距 12 m、回收跨度 `PYLON_SPAN = 204`，回收到 z ≈ -192）；地面 240×320（中心 z = -100），每主题 20 个路边景物（单侧 10 个、间距 22 m、回收跨度 `PROP_SPAN = 220`，回收到 z ≈ -206）；远景剪影推到 z ≈ -114 ~ -138（雾边缘），3 朵云在 z ≈ -120 ~ -148；所有回收点都落在雾外（`z ≤ -(fogFar + 相机 z + 10)`），不在可见范围内 teleport。主题由商店装备 `save.theme` 决定并设置一次，**关卡推进不自动轮换**。
  - 光照/雾（`THEME_LOOKS`）：`AmbientLight` + hemi/sun 提亮提饱和，雾距 `fogNear + 6` / `fogFar + 14`（`core.ts` 中 skyport `0xd9f5ff` near 56 / far 150、sunset `0xffd7a3` near 54 / far 146、jade `0xa2e6de` near 54 / far 148），前景通透不灰白，护栏/灯柱/灯源配色随主题切换。
  - 原创纹理辅助：`drawSky`（随主题切换的天空渐变 + 太阳/月牙/星点/云 + 地平线柔光）、`drawGround`（海面波纹 / 沙地波纹 / 潟湖焦散）、`drawRoad`（skyport 白蓝玻璃瓷砖、sunset 奶油木板 + 木纹钉子、jade 奶白浅青木板），全部 `this.track(...)` 释放。
  - 「晴空港」：亮青蓝天空 + 大太阳 + 奶白云 + 海面波纹 + 三层纸雕城市天际线（带发光窗）+ 蓝白玻璃塔楼/灯塔/悬浮青水晶光柱/深色广告屏/灯柱护栏。
  - 「赤霞谷」：珊瑚橙天空 + 低太阳/月牙/星点/暖云 + 层叠赤陶岩台/孤峰/棕榈剪影/仙人掌/路牌暖灯。
  - 「碧晶涧」：青绿天空 + 潟湖焦散 + 小岛棕榈/石柱水晶簇/木桩绳索围栏/贝壳/石拱门/绿丘瀑布远城。
  - 每套主题包含专属天空/路面/地面 CanvasTexture、雾、光照与 3 套主题 props / far layers / cloud 几何（共享合并几何，`this.track(...)` 统一释放）。
- 连续流式加载（第 3 轮修复远景突然出现）：
  - `World` 按“绝对赛道距离”管理事件：每个段绑定记录 `base`（段起点绝对距离），事件绑定记录 `absD = base + event.d`，每帧 `absProgress = currentBase + frame.progress`，`z = absProgress - absD`；`run.progress` 语义不变（段切换仍重置为 0）。
  - 预载时序：`onStart()` / 重开加载当前段并预载下一段；`nextSegment()` 进入下一段时 `loadSegment(该段)` 并预载其下一段（1→2→…→5→Boss）；Boss 段开始（`loadSegment(boss)`）时预载下一关 round 1；Boss 演出结束 `enterNextStage()` 后提升已预载的下一关 round 1 并预载其 round 2。Boss 在 round 5 就已预载在场景远端，随进度平滑驶近，`BOSS_TRIGGER_D = 54` 触发不变。
  - 基准推进：普通段切换时 `base += length(120)`；Boss 段在 `BOSS_TRIGGER_D = 54` 触发演出，切换下一关时 `base += 54`（不按 60），保证 `progress 54 → 0` 重置瞬间世界坐标 `base + progress` 连续、下一关事件无跳变；预载段 `base = 当前段 base + 当前段有效长度`。
  - 提升/释放：`loadSegment()` 若目标段与预载段 key 一致（`stage:round`）则直接提升预载绑定并释放旧当前段（含已通过事件与击杀计划）；否则释放旧当前段与预载段后重建。`clearTrack()` 在 `resetRun()` / `fail()` / `dispose()` 中清空当前段、预载段、base 与 Boss 状态，连续重开不残留。
  - id 冲突隔离：`core.ts` 每段 event.id 从 1 开始；`World` 把绑定分成 `currentBindings` 与 `preloadedBindings`，`onGatePassed` / `onEnemyKilled` / `onGemTaken` / `onJumpStart` / `onBossStart` / `onBossHit` / `onBossDefeated` 只查 `currentBindings`（Boss 回调同时校验绑定归属），预载段同 id 事件不会被误触发或误标记；`processEvents()` 只遍历 `run.segment.events`（当前段）。
  - 跳台绑定：`jumpEntries` 记录 `id / absD / lane / gems / slot`，与门/障碍一样按 `absProgress - absD` 定位并随预载段从雾中驶近，`z > 10` 隐藏；`releaseBindings()` / `clearTrack()` / `resetRun()` 正确回收跳台槽位与跳跃可视状态。
  - 标签可见性：`LabelSprite` 启用 `SpriteMaterial.fog = true` 并叠加按距离的平滑不透明度淡出（`labelFade`，在 `fogNear` 后段到 `fogFar` 外淡到 0），`LABEL_CULL_Z = -190` 放到雾外；玩家自身等级牌不参与淡出始终可见；门牌/敌牌/Boss 牌在预载与驶近过程中平滑淡入淡出，不突然出现/消失；标签开启深度测试，被前方 Boss/物体自然遮挡。
  - 对象池按“当前段 + 预载段”最大同屏量扩容：门 28（两段最多 24）、敌等级牌 6（最多 4）、敌单体 48（最多 36）、陷阱 4（最多 4）、宝石 8（最多 4）、跳台 4（当前段 + 预载段最多 2 个，留余量）；已通过/回收逻辑只释放当前段内已越过 `z > 10`（宝石 `z > 9`）的对象，不影响预载段。
- 敌人 / 障碍：
  - 敌群「琥珀小怪」：**8–9 只沿赛道排成一长列**（前后间距 `1.15` m、道内左右 ±0.28 m 蛇形错开、同一列同色，列间轮换三套暖橙色板）。第 8 轮按等级分三档外观（仅视觉分档，不影响数值与判定）：
    1. `level < 100`：橙色果冻软胶小人（`buildJellyEnemyGeometry`，大圆头约占身高 40%、圆豆身 + 浅色肚皮高光、短圆手脚、黑豆眼 + 微笑，三种饱和橙 + 近距离合并单 mesh）；
    2. `100 <= level < ELITE_ENEMY_LEVEL(280)`：银白珍珠果冻小人（同造型、冷白高光，`SILVER_ENEMY_LEVEL = 100`）；
    3. `level >= 280`：精英红色角魔（`buildEliteEnemyGeometry`，亮红肌肉身体/宽肩大拳/白弯角/白骨骷髅脸黑眼窝鼻孔锯齿牙）。
    几何体用 `mergeColoredGeos` 合并为单块带顶点色几何，材质为 `MeshPhysicalMaterial` high-gloss clearcoat，每个敌人 1 个 mesh、1 次 draw call，48 只同屏也流畅。
  - 等级牌：`LabelSprite` 胶囊牌样式（`PlateStyle`，Canvas 自绘圆角胶囊、深色描边、顶部柔亮高光）：普通与精英均为**亮绿色胶囊牌**（`NORMAL_BADGE_PLATE` / `ELITE_BADGE_PLATE` 精英略深绿）粗白字「Lv N」，画布 400×144、世界尺寸 2.55×0.92、字重 900；位于长列上方，预载/驶近时同样遵守雾与淡出规则，不与门牌重叠错位。
  - 连斩兼容：`slot.group` 的缩放/旋转/逐只击飞（`launchEnemy` 的 vx/vy/vz、spinX/spinZ、`baseScale`、`updateEnemyDeaths` 缩小消失、`onPlayerFail`）全部沿用；新模型脚底在 y = 0，`loadSegment` / `updateHazards` 的 y 基准改为 0.04 + 呼吸浮动；720° 旋斩、慢动作、刀光/粒子/闪光/`连斩 ×N`/2 格输入缓冲保持不变。玩家 `level >= Lv` 时触发**连斩**：玩家高速自转两圈（720°）双臂展开旋斩，按 `(count - 1) × 1.15 / speed + 0.12` s（限幅 0.32–0.85 s，World 内实际推进按 `CHAIN_SLOW = 0.62` 慢动作拉长约 1.6 倍）沿列逐个击飞敌人，每个敌人有双刀光弧、白色切片闪光、3 组火花粒子、击飞旋转与落地消隐；整列结束追加收尾金环/闪光/镜头震动；开局与连斩过程持续甩出刀光拖尾与火花粒子；`level < Lv` 时撞击失败。
  - 陷阱（`createTrapBaseGeometry` / `createTrapSpikeGeometry`）：深色金属底座 + 亮黄警示条 + 亮红金字塔尖刺（白高光尖、红 emissive），合并几何；任何等级撞上均扣 1 点血并停顿 `0.45` s（事件先 `resolved = true`、陷阱撞碎隐藏，不重复扣血），3 点血耗尽才失败；每排 hazard 最多 1 条敌道 + 1 条陷阱道且恒留空道。
- 道具（第 8 轮全部重做，移除旧彩虹拱门与白盒锥体道具）：
  - 等级门（移除彩虹拱门）：亮面圆角门板（`createGateBoardTexture(tone)`，256×232 CanvasTexture，白色粗描边 + 高光斜纹 + 底晕 + 类型图标）：`add` 亮蓝渐变 + 3 个白色粗上箭头、`mult` 紫/洋红渐变 + 金色星芒、`gems` 蓝青渐变 + 大号粉色切面钻石；保留 `LabelSprite` 文本（`+N` / `×2` / `×3` / `+N 宝石`）、通过/脉冲动画、车道位置、池 28 与 `GATE_TONE_COLORS` 事件绑定；穿过即生效。
  - 宝石：放大约 1.4×，亮面粉紫/洋红 `MeshPhysicalMaterial` 八面体外晶 + 发光内芯 + 粉色 additive 星芒 halo；每小关 64 m / 92 m 两个宝石点，各 5 颗，跳跃弧线宝石共用同视觉。
  - 跳台 / 弹跳飞行弧线 / 空中宝石串（第 5 轮加入，第 6 轮按用户反馈「跳台是让角色跳起一段飞行距离，而不是弄个桌子在上面跑」改为纯弹跳飞行，彻底删除高架平台）：
    - 触发：每个普通段 `d = JUMP_PAD_D = 43` 放置 1 个跳台，车道按第 3.5 节 `jumpLayoutFor(stage, round)` 决定：`paired` 为 `lane = trapLane`（`d = 50` 陷阱道前方 7 m），`solo` 从两条非敌群车道中确定性随机选取（不与障碍成对，飞行弧线内该道无陷阱/敌人）；玩家所在道 == `jump.lane` 且 `jumpTimer <= 0` 时触发，`duration = JUMP_DISTANCE / max(1, run.speed)`（速度 15–23 m/s → 约 0.93–0.61 s，恰好覆盖 14 m）；`+5` 宝石（`addGems(event.gems)`）+ `+10` 分（`GEM_SCORE`），调用 `world.onJumpStart(event.id, lane, duration)`、`sfx.jump()`、`world.addShake(0.18)`、`world.kickFov(2.4)`、`flash('gem', 0.22)`；未踩到（不同道）无惩罚、不触发。
    - 弹簧台视觉（无高架平台，第 8 轮重做）：亮蓝圆角台面（白粗描边 + 高光 + 3 个白/亮黄上箭头 CanvasTexture 牌面，`createJumpPadTexture`）+ 3 组×4 圈近黑线圈弹簧 + 深色底座 + 地面青色光环/柔光底晕（`jumpPadRingGeo` / `jumpPadGlowMat`，仅提升路面可见性）；`onJumpStart()` 触发约 `JUMP_PAD_ANIM = 0.3` s 台面压缩回弹、宝石串与飞行同步收集爆闪、蓝/金粒子与环。空中不再有任何平台/桌子/跑道模型；原平台 deck、边缘、斜坡、支撑柱、桁架及 `jumpPlatformMat` / `jumpPlatformEdgeMat` / `jumpSupportMat` 等全部删除。
    - 弹跳飞行弧线（`world.ts` `jumpHeightAt`）：`jumpHeightAt(t) = JUMP_HEIGHT * Math.sin(Math.PI * clamp(t, 0, 1))`，`t = 1 - jumpTimer / max(0.01, jumpDuration)`；`t = 0` 与 `t = 1` 为 0（起跳/落地贴地），`t = 0.5` 达到峰值 `JUMP_HEIGHT = 3.2` m（抛物线弧线峰值高度，不是平台高度），单一平滑上升/下降弧，原 18% / 82% 平台保持段已删除；`smoothstep01` 已清理。
    - 空中宝石串：5 颗亮面粉紫/洋红宝石沿飞行弧线排列（第 8 轮与地面宝石统一新视觉；局部 z 偏移 `[-4.7, -6.9, -9.1, -11.3, -13.1]`，距跳台 4.7–13.1 m，均在 14 m 飞行距离内）；基础高度 `baseY = jumpHeightAt(|z| / JUMP_DISTANCE) + JUMP_GEM_TORSO_Y (1.05)`，约 `3.83 / 4.25 / 3.90 / 2.87 / 1.69` m，呈先升后降弧线，角色飞行时躯干正好穿过宝石。未触发时绕 `baseY` 轻浮动 + 自转；`onJumpStart()` 按每颗宝石 `collectAt = (|z| / JUMP_DISTANCE) * duration` 记录收集时刻，`updateJumpSlots()` 在 `slot.collectTimer >= gem.collectAt - 0.01` 时收集（不再用固定 `i × 0.06` s），在该宝石当前高度爆闪光/粒子并 0.16 s 内放大上浮消失。
    - 玩家飞行姿态（`world.ts` `updatePlayer` `jumpTimer > 0` 分支）：`height = jumpHeightAt(t)`、`hNorm = clamp(height / JUMP_HEIGHT, 0, 1)`，`playerRoot.position.y = height`；阴影留在地面并按高度缩小变淡（scale `PLAYER_SHADOW_SCALE (0.68) × (1 - 0.45 × hNorm)`、opacity `0.26 × (1 - 0.55 × hNorm)`）；身体前倾（`rig.rotation.x → -0.42`）、双臂向后两侧展开、双腿一前一后收起（含 flutter 微动）、披风与围巾向上后方大幅飘起（cape `rotation.x ≈ -(1.3 + hNorm × 0.22)`、scarf `≈ -(1.28 + hNorm × 0.2)`），不再有平台奔跑步态。飞行速度线：`jumpTrailTimer` 每 `0.045` s 在角色身后/两侧（`y = height + 0.5~1.2`、`z = 0.4~0.8`）用 `emitParticle` 生成 1–2 个青/白色短寿命速度线粒子（life `0.16~0.26` s、size `0.09~0.15`、重力低），落地后不再生成；`handleJumpLanding()` 回到地面并生成落地小环/闪光/微震；与 `playerDead` / 受击踉跄互斥；`resetRun()` / `clearTrack()` / `onPlayerFail()` 清零 `jumpTrailTimer` 等状态。
- 外观商店（「外观工坊」弹窗，3 页签，仅改变视觉、不影响数值）：
  - 皮肤：晴空行者 0 / 赤霞游侠 80 / 碧晶剑客 150 / 星夜刃主 220 宝石；另有 2 个通关解锁原创角色（见下文「通关解锁与存档规则」，不可用宝石购买）。
  - 武器：双月弯刃 0 / 长虹双刃 100 / 星辉晶刃 180 宝石。
  - 配色（主题）：晴空港 0 / 赤霞谷 120 / 碧晶涧 200 宝石；装备后通过 `world.setTheme()` 立即生效，关卡推进不自动轮换。
  - 第 8 轮皮肤配件开关（`world.ts` `setLoadout()`）：默认 `azure` 为**纯蓝亮面人偶**（无五官、无深色短裤/腰带/靴子分色，隐藏披风/围巾/领圈），`coral` / `mint` 保留细围巾，`royal` / `sakura` / `aurora` 保留小披风 + 细围巾（配色仍取 `skin.*`）；武器三套切换 `twin`（暗钢弯月短刃 + 浅青亮刃线 + 金色护手/握柄/柄尾 + 轻微 additive 光晕）/ `long` 金色长刃 / `nova` 紫粉晶刃。
  - 未拥有的 `unlockOnly` 皮肤卡片显示「通关解锁 current/3」「未解锁」（`.is-unlock-locked`，虚线粉边、无宝石价格），点击只提示「新角色解锁：通关任意关卡推进进度（当前 X/3）」（**第 21 轮 `handleShopPick` 文案改为「新角色解锁：完成任意阶段推进进度（当前 x/y）」，解锁逻辑 / `recordStageClear` / `need` 不变，见第 3.8 节**）；`trySelectOrBuy` 返回 `{ result: 'locked', cost: 0, missing: 0 }`，不扣宝石、不改存档；解锁后正常显示「点击装备 / 已装备」并可立即装备。
- 通关解锁与存档规则（第 5 轮）：
  - 两位通关解锁原创皮肤（`unlockOnly: true`、`price: 0`）：`sakura`「绯樱剑客」（「通关解锁：亮面绯樱粉身躯与花瓣披风，刃光如落樱。」，body `0xff7fb2` / emissive `0xa82a64` / cape `0xffd0e4` / scarf `0xffe08a` / mask `0x5a1238` / trim `0xfff0f6`）；`aurora`「极光刃使」（「通关解锁：亮面极光青身躯与星辉披风。」，body `0x4fe0e8` / emissive `0x1a6f9a` / cape `0xa98cff` / scarf `0xff9ce0` / mask `0x101a54` / trim `0x8ff7ff`）。`SkinId` 增加两 id，`ShopEntry` 增加 `unlockOnly: boolean`。第 7 轮配合新亮面人偶造型同步更新 `SKINS` 全部 6 条 `desc` 文案（去掉「晶甲 / 护甲 / 重甲」，改为「亮面…身躯」等贴合新造型的描述）；id / name / price / unlockOnly 与全部颜色数值不变，商店与 `setLoadout()` 颜色映射全保留。
  - `UNLOCK_STAGES_PER_CHARACTER = 3`；`SaveData.unlockProgress` 默认 0，`loadSave()` 容错取整并夹在 `[0, 6]`（旧存档缺字段回退 0），`writeSave()` 持久化。
  - 纯函数 `StageUnlockResult` / `UnlockStatus`、`unlockStatusFor(save)`、`recordStageClear(save)`：每通关 +1（封顶 6），第 1–3 次推进 sakura（1/3、2/3、3/3 时加入 `owned.skins`），第 4–6 次推进 aurora 同理，第 7 次起 `progress = 6`、`allDone = true`、`unlockedNow = null`。
  - Boss 通过面板（`mode = 'clear'`，`.br-unlock` 覆盖层 / `.br-unlock-card` 第 8 轮改为亮蓝渐变 + 白边 + 顶部彩带/高光、金渐变标题/标签、更大更亮进度点、金色立体继续按钮；保留 `portrait` CSS 变量与 `is-waiting` / `disabled`）：`tag`「第 N 关 通过!」；`title` 按状态显示「新角色解锁进度 / 新角色解锁！/ 全部新角色已解锁！」；角色区 `.br-unlock-hero`（CSS/SVG 原创双刃角色立绘 `HERO_PORTRAIT_SVG`，由该角色 body/cape/scarf/mask/trim 配色驱动 + 名称 + 描述；第 7 轮重画为大圆头 + 极简双眼 + 圆润豆形身体/四肢/圆靴 + 小披风/细围巾 + 向两侧外展双刃，去掉方盒眼罩/尖角发冠/锯齿披风/尖角飘带，与新 3D 模型风格一致，保留全部 `.br-hero-*` 类名与 CSS 变量，6 皮肤自动换色）；进度区 `.br-unlock-progress` 3 个 `.br-unlock-pip`（已填充 `.is-filled`）+ 文本「解锁进度 X/3 / 已解锁 3/3」；徽章「已解锁！可在「外观」中装备」/「全部新角色已收集完成！」；`.br-unlock-continue`「继续下一关」（等待时 `.is-waiting` 禁用，0.45 s 后启用）；提示「点击或按 Enter / 空格继续」/等待「准备中…」。卡片淡入、进度点亮与解锁徽章动效遵循 `prefers-reduced-motion`。
  - 面板布局三视口：1280×720 卡片 `min(520px, 100vw - 32px)`；390×844 竖屏卡片约 `366×355`、按钮 `min(280px, 100%)` × 48；844×390 横屏两列紧凑卡片（宽 `min(720px, 100vw - 24px)`、按钮 `min-width: 160px` × 44），均完整显示不溢出。
- AI / Boss（第 8 轮 gp-08 风格重做）：「熔核巨像」巨型黑褐/炭黑角魔 Boss，占赛道中央（相对触发线再前进 `BOSS_OFFSET = 4.6` m）：厚重巨足/下腹/胸腔/暗色肩甲尖刺/粗壮双臂，双拳为多切面发光青色水晶晶簇拳套（`buildBossFistGeometry`，动画基准 `BOSS_ARM_Y = 1.72`），胸口/嘴部青色发光核心（`bossCore` / `bossCoreGlow`）+ 光晕 + 锯齿牙环（`buildBossTeethGeometry`），深色弯角带白色条纹（`buildBossHornGeometry`），额头紫色宝石 + 发光眼缝，双旋转青色光环（`bossRingA` / `bossRingB`）；放大整体/阴影/标签（`bossLabel` 512×192、世界尺寸 4.1×1.54）；保留 `bossGroup` / `bossBody` / `bossArmL` / `bossArmR` 与入场/受击/碎裂/光环动画。到达时登场震动与低吼，等级足够则 5 段连斩（0.15/0.38/0.61/0.84/1.07 s）、1.25 s 碎裂并加分过关，等级不足则被反击并进入失败 outro。
- 数量、生成规则、回收规则、对象池：每段按第 3.5 节一次性确定性生成事件并映射至固定上限对象池——门槽 28、敌等级牌 6、敌单体 48、陷阱 4、宝石 8、跳台 4、粒子 360（单个 `THREE.Points` + `ShaderMaterial`）、斩击弧光 12、扩散环 8、径向闪光 8；敌群一次连斩的击杀时间表 `EnemyKillPlan` 随 hazard 绑定存在、逐帧按 `elapsed` 触发并清空；门/敌/陷阱越过玩家后方 `z > 10` 隐藏回收，宝石 `z > 9` 回收，等级标签在 `z > -190`（`LABEL_CULL_Z`，雾外）剔除并随距离淡出；路边景物按 `PROP_SPAN = 220`（每主题 20 个）、灯柱按 `PYLON_SPAN = 204`（每侧 17 根）循环；切换段时提升预载段并释放旧段绑定/击杀计划，失败/重开/`dispose()` 调用 `clearTrack()` 清空当前段、预载段与绝对基准，`dispose()` 释放池内几何/材质/纹理。
- 受击与撞碎反馈（`world.ts`）：`onPlayerHurt(lane)` 设 `HURT_TIME = 0.5` s 受击踉跄姿态（后仰/侧倾/下沉、双臂张开、披风围巾甩动，按 `hurtSide` 区分左右道，与 `playerDead` 死亡姿态互斥）并生成红色受击粒子、闪光与地面环；`onTrapBroken(eventId, lane)` 只在 `currentBindings.hazards` 中查找当前段对应 event 的 trap，隐藏 slot 并生成红/橙/白碎片粒子、闪光与小环，不遮挡角色、不影响预载段与对象池回收；`onJumpStart()` 与 `handleJumpLanding()` 分别负责踩台压缩回弹/宝石串收集爆闪/蓝金粒子与环、落地小环/闪光/微震；`resetRun()` / `onPlayerFail()` / `clearTrack()` 清零 `hurtTimer` / `hurtSide` 与 `jumpTimer` / `jumpDuration` / `jumpLane` / `jumpTrailTimer`。

## 6. 数值与难度

- 玩家速度：`v(stage) = min(23, 15 + max(0, stage - 1))` m/s；自动匀速，无加速度，换道与旋斩不减速；第 1 关普通段 `240/252/264/248/272` m + Boss 段 60 m（Boss 触发 d=54）约 1328 m ÷ 15 ≈ 88.5 s + 2.35 s Boss 演出 ≈ 90.9 s（第 19 轮实测胜利 92.17 s 横幅 / 93.28 s 结算；第 18 轮 92.39 / 93.49 s），第 9 关起封顶 23 m/s（约 57.8 s 至 Boss 触发）。
- 敌人 / AI 速度：敌群、陷阱与 Boss 静止（仅有视觉呼吸/摆动，不参与碰撞位移）；碰撞仅按沿 z 轴到达事件线与所在道判定。
- 生成间隔或密度（第 24 轮现行）：普通段长度基准 `[244,256,268,252,276]`（clamp 232–280 m；Stage1 240/252/264/248/272），事件域 `d ∈ [12, length - 30]`，由 `LEVEL_PROGRESSION` 20 个原创配方 + 8 母题（含 `level-wall`）按第 N 关第 k 阶段 `(N-1+k) % 20` 滑动窗口确定性生成（配方基准统计见第 3.6 节；20 关事件总数 24–54、门 2–4、hazard 8–23、跳台 0–1、宝石点 13–26）；`validateStage(1..20)` 全 ok（0 invalid）、20 关 5 阶段序列 unique=20。`validateStage` 校验每段门 2–4 / hazard 8–26 / jump 0–2 / ≥3 组 / ≥4 签名 / 相邻不同、可通过性（空 lane / 可斩 enemy / 3 道全 trap 需 jump 覆盖；level-wall 弱道 ≤ 可达×0.9 且前有成长门）、母题组聚类（含 level-wall 独立组，组间距 ≥8 m）与 Boss 可达；第 18 轮按类型间距（蛇列 4.0–6.8 m、刺毯 / 跳毯连续 trap 行 1.6–4.2 m、散刺 7.5–12.5 m、跳台覆盖 4–12 m、其余结构 ≥8 m、宝石 ≥1.6 m、跳台间 ≥22 m）作为母题内部规则沿用。Boss 段 60 m：3 门 + 3 宝石 + 1 障碍 + Boss d=54 不变。历史固定间距 `10 m`、`8/22/…/106`、`16/44/…/212`、第 17 轮 12–23 事件规则与第 19 轮 `stage ≥ 5` 后 10 关轮换已由第 24 轮滑动窗口取代。
- 伤害 / 血量 / 冷却 / 无敌：每局 `MAX_HP = 3` 点生命（`createRun()` 回满，跨小关/Boss/下一关保留）；撞尖刺/路障 `damageRun(run, 1)` 扣 1 血，事件置 `resolved` 且陷阱撞碎隐藏（无重复扣血、无穿模），`hp > 0` 时停顿 `HIT_STAGGER_TIME = 0.45` s（真实时间；路面/道具/预载事件静止，仅受击姿态与特效衰减，输入无效不排队），`hp = 0` 才走 `fail()` 结算；第 20 轮起高等级敌群同样扣 1 血 + 掉级 `max(10, round(敌等级×0.5))`（等级不低于 1）+ `0.45` s 停顿 + 红色 `-N lv` 飘字，`hp = 0` 才 `fail()`，仅 Boss 等级不足仍直接 `fail()`（见第 3.7 节）。跳台触发后 `jumpTimer = JUMP_DISTANCE / max(1, run.speed)`（速度 15–23 m/s → 约 0.93–0.61 s），跳跃飞行期间无视整排陷阱与敌群、锁换道但缓冲输入（±2 格，落地立即执行）。无无敌帧、无回血道具；换道由 `damp(playerX, targetX, 15, dt)` 平滑（约 0.14–0.2 s 视觉过渡），逻辑换道即时，无额外冷却；普通旋斩/ Boss 命中视觉时长 0.36 s；敌列连斩时长 `clamp((count-1)×1.15/speed + 0.12, 0.32, 0.85)` s（模拟时间；`CHAIN_SLOW = 0.62` 慢动作下真实时长约 0.52–1.37 s），锁输入/慢动作比视觉收尾早 0.08 s 结束，期间缓冲最近 2 格输入并在结束时立即执行；Boss 连斩演出 `BOSS_END_TIME = 2.35` s（`1.25` s 结算并显示通过横幅，`2.35` s 进 `reward`；失败四阶段 `BOSS_LOSE` 至 2.9 s `fail(true)`），失败 outro `1.1` s，受击踉跄姿态 `HURT_TIME = 0.5` s。实测时序：撞陷阱后到下一个门得分间隔约 2.316 s，正常约 1.867 s，差值约 0.45 s（历史实测值，机制未变）。
- 得分权重：见第 3.4 节（门 `+5` / `+10` / `+宝石数×2`、击杀 `敌等级×2+20`（整列一次）、宝石点 `+10`、踩跳台 `+10`、普通段检查点 `+500+(stage-1)*100+(round-1)*25`、Boss `+500×关数`）。
- 分阶段难度参数（第 24 轮现行）：`STAGE_SCALE_STEP = 0.35`、`S = stageScaleFor(stage) = min(1e12, 1 + max(0, floor(stage) - 1) × 0.35)` 驱动 `BASE_GATE_ADD` 门加值、`BASE_ENEMY_LEVELS` 敌等级、`BOSS_BASE_LEVEL (900)` Boss 等级（第 1/2/5/10/20 关 Boss = 900/1215/2160/3735/6885；旧 `S = 2.4^(stage-1)` 指数曲线记为历史）；速度每关 +1 m/s 至 23 上限；主题只由商店装备决定，Boss 每关均为「星核巨像」（第 16 轮珍珠白 / 淡紫陶瓷甲 + 棱镜水晶巨拳造型）并随 `S` 提升等级；进入新关卡等级按 `stageStartLevel(stage)` 归 0（首关 1 级），`createRunAtLevel(stage, offset)` 与 `save.selectedLevel` 支撑选关与进度恢复。

## 7. 视觉与音频

### 7.0 同风格原创美术 Brief（第 16 轮「棱镜星旅 / Prism Star Odyssey」造型 / 角色来源 + 第 18 轮环境色调回旧 + 第 23 轮宝石纯色去光圈，现行）

> 依据 [`docs/tools/original-art.md`](../../docs/tools/original-art.md) 第 3 节：只借鉴原版抽象风格（追尾 3 道构图、明亮多主题、亮面玩具质感、清晰信息层级、短促明亮打击反馈），表达与资产全部自己重做。第 16 轮 brief 保留作造型 / 角色 / 道具来源；第 18 轮按用户反馈「粉色的地图不好看，改回原来的色调」只回退环境色板与对应 tokens；**第 23 轮按用户反馈「现在宝石有点偏暗，把光圈去掉，把宝石做成纯色的」移除宝石光晕并改为纯色玫粉外观**（仅 `world.ts`，详见下方「第 23 轮共享宝石 / 钻石现行外观」），第 22 轮彩色渐变 + 有色光晕与更早（第 16 / 18 / 21 轮）粉彩渐变灰白记为历史，不再用于宝石。**第 19 轮无美术 / 主题 / 资产变更**（仅 `core.ts` 前 20 关递进表与 `world.ts` 池微调），**第 20 轮同样无美术 / 主题 / 资产变更**（仅角魔碰撞扣血 / 掉级 / 红色 `-N lv` 飘字 DOM 反馈，`world.ts` 未改），**第 21 轮仍无美术 / 主题 / 资产变更**（仅 `BladeRush.ts` HUD 关卡号 / 检查点横幅 / 奖励面板标题 / 商店提示文案，`core.ts` / `world.ts` / `style.css` 未改），**第 22 轮重做共享宝石渐变 / 光晕**已由第 23 轮覆盖。

- **原创题材 / 世界观**：「棱镜星旅 / Prism Star Odyssey」——由星辉陶瓷、透光树脂与果冻星灵构成的光亮玩具幻想宇宙。玩家扮演穿梭于浮空星港、暮光峡谷与萤光翠涧的「棱晶游侠」，以双持月牙棱镜刃斩开成长之门、唤醒星核巨像；全程不使用原版名称、角色、Logo、叙事与「救村庄」文案。
- **自有配色 tokens（HEX + 用途比例）**：

  | Token | HEX | 用途 |
  | --- | --- | --- |
  | 珍珠白 | `#f7f4ff` | 主角 / Boss 陶瓷甲与奶白瓷赛道主色（约 30%） |
  | 淡紫 | `#c9b8ff` | 陶瓷阴影、半透明背衬、软糖星兽三色变体（约 15%） |
  | 瓷奶油 | `#fff2dd` | 赛道高光、平台、暖色基底（约 10%） |
  | 深空靛蓝 | `#1b2a6b` | 软胶内衬关节、夜空与主描边（约 12%） |
  | 午夜紫 | `#34246e` | 暮星甲兽装甲、深空层次（约 8%） |
  | 极光青 | `#5cf2e0` | 护目镜、四角星徽、VFX 主强调色（约 8%） |
  | 薄荷 | `#a8ffe8` | 刃光渐变、萤光翠涧水光（约 4%） |
  | 玻璃蓝 | `#8fd8ff` | 玻璃穹顶 / 鳍冠 / 门板辅色（约 4%） |
  | 棱镜粉 | `#ff7ac8` | 双刃渐变、星晶、软糖星兽三色变体（约 4%） |
  | 蜜桃珊瑚 | `#ff9f8a` | 软糖星兽主色、琥珀暮谷点缀（约 3%） |
  | 暖金 | `#ffd36e` | 镶边 / 护手 / 星徽 / 平台星环纹（约 2%） |
  | 黑曜靛 | `#231a3f` | 陷阱 / 警示与等级牌深底（约 0.5%） |

- **第 18 轮地图色调回旧（现行环境色板 / tokens，覆盖第 16 轮环境粉 / 蜜桃 pastel）**：三主题恢复第 16 轮前名称与旧色板，保留 `ThemeId` / 价格不变——`skyport`「晴空港」（亮青蓝天空 `1f8fff→67ccff→e8fbff→9fe6ff`、雾 `d9f5ff`、路 `f2fbff`、肩 `bfefff`、车道线 `7fd4f5`、箭头 `3cc9ff`、边线 `1fb8ff`、accent `24c8ff` / `ffe066`、地面 `7fd9f5`、剪影 `3f8fe0/59b6f0/2f73c8`、道具 `e6f8ff/9fe8ff/5fc8f5`、太阳 `fff6c8/ffe27a`、hemi `d8f4ff/4f8fb8`、sun `2.2`）、`sunset`「赤霞谷」（桃橙天空 `ff5f5a→ff9a5f→ffe0a6→ffb877`、雾 `ffd7a3`、路 `fff1d4`、肩 `ffc58a`、车道线 `ffb36b`、箭头 `ff7a3d`、边线 `ff5f3a`、accent `ff8a3d` / `ffe36e`、地面 `e98f58`、剪影 `c24f3a/e26a45/9c3c34`、道具 `ffd7a0/f28b52/c95a3c`、太阳 `fff4c2/ffb347`、hemi `ffe6cf/8a4030`、sun `2.3`）、`jade`「碧晶涧」（靛蓝→薄荷天空 `272c7e→4f58bd→a6f2e2→6bc9c4`、雾 `a2e6de`、路 `e4ddff`、肩 `bcb0f0`、车道线 `b7a6ff`、箭头 `7cf5df`、边线 `5ef2d6`、accent `5ef2d6` / `c9a8ff`、地面 `4652ac`、剪影 `303a8f/4a55b8/6d6fd6`、道具 `9ff7e4/c9b8ff/7f8fe8`、太阳 `f2ffe0/9ff7e4`、hemi `bff5ec/2a2f6a`、sun `1.9`）；`THEME_LOOKS` 恢复旧版（`fogNearAdd 6 / fogFarAdd 14`；skyport hemi `1.95` / ambient `8fd8ff 0.55` / sun `2.8` / railTop `f2fdff` / pole `e8f8ff` / lamp `9ff2ff`，sunset `1.9` / `ffa878 0.5` / `2.9` / `ffe6b8` / `8a4a2a` / `ffd36e`，jade `1.95` / `8ff2e0 0.55` / `2.7` / `e8fff8` / `e0f4ee` / `fff2a8`）。`drawSky` / `drawRoad` / `drawGround` 与远景道具按旧主题色板恢复（晴空港亮青蓝 + 白云 / 淡蓝城 / 行星 / 暖金太阳、奶白青蓝道与青蓝箭头、亮青蓝镜面海；赤霞谷桃橙晚霞 + 暖黄落日、奶油蜜桃路 + 橙 / 金纹与橙红箭头、赤褐 / 沙金；碧晶涧靛蓝暮色 + 薄荷水晶峰、淡紫 / 薄荷路 + 青 / 紫纹与青绿箭头、靛蓝 / 翡翠水面），**保留第 16 轮新几何造型（浮空城 / 圆顶 / 糖塔 / 台地 / 水晶峰 / 星灯等）与主角「棱晶游侠」/ 软糖星兽 / 暮星甲兽 / 星核巨像 / 皮肤武器配色，只把环境去粉 / 蜜桃 pastel**。门板白色 / 青蓝 / 深靛 + 青 / 金边（`GATE_TONE_COLORS = 24c8ff / ffb347 / d96bd8`）、跳台深靛 / 蓝紫底 + 青环 + 白 / 金箭头、陷阱黑曜 / 深紫底 `1b1430/34246e` + 亮红 / 珊瑚尖刺 `ff4b3e/ffa06a`、终点阶梯改回旧版饱和彩虹 `[ff4b3e,ff9a2e,ffe04a,4fe06a,35d6e8,4f8cff,b06bff]`（**终点仍无龙**）；宝石当时保留小面积青→淡紫→粉渐变（**历史色调：第 22 轮改为高饱和五段切面渐变 + 有色光晕，第 23 轮再改为纯色玫粉无光晕；现行见下方第 23 轮段落**）。
- **第 23 轮共享宝石 / 钻石现行外观（2026-12-26，仅 `world.ts`；覆盖第 22 轮彩色渐变 + 有色光晕与更早粉彩渐变灰白）**：
  - **纯色玫粉切面**：`gemOuterMat` 为 `MeshPhysicalMaterial` 纯色 `color: 0xff5ad2`（亮玫粉）、`emissive: 0xff2fbc`、`emissiveIntensity: 0.42`、`roughness: 0.23`、`metalness: 0.06`、`clearcoat: 0.82`、`clearcoatRoughness: 0.1`、`flatShading: true`（保留默认 `toneMapped`；无 `vertexColors`）；纯色切面依靠 `flatShading` 产生自然明暗，不再有顶点色渐变。
  - **内核与几何**：`gemInnerMat` 为 `MeshBasicMaterial color: 0xff7ae0`、`toneMapped = false`（内核被不透明外层包裹，主要表现来自外层）；删除 `applyPrismGemGradient` 及调用，`gemOuterGeo` 改回普通 `new THREE.OctahedronGeometry(0.46, 0)`（无顶点色），`gemInnerGeo` 仍 `OctahedronGeometry(0.27, 0)`。
  - **光晕完全移除**：删除 `createGemAuraTexture()`（原 256×256 洋红→紫光晕 + 星芒贴图）、字段 `gemAuraTexture` 与构造函数 `this.track(createGemAuraTexture())`、字段 `gemHaloMat` 与 SpriteMaterial；`buildGemPool()`（赛道宝石）与 `buildJumpPool()`（跳台弧线宝石）删除 `const halo = new THREE.Sprite(this.gemHaloMat)` 及缩放 / `renderOrder` / `add`；赛道 / 跳台 / 终点宝石均不再有任何 sprite / 光圈；`flashTexture`、`starTexture`、终点星徽 `haloStars`（约原 5173 行，与宝石无关）与其它特效不变。
  - **尺寸与复用边界**：保持几何缩放与所有 group 尺寸 / 位置 / 浮动旋转 / 拾取动画 / 池容量（96/8）/ 终点宝石结构不变；无新增依赖 / 每帧分配；`World.dispose` 跟踪保持一致（`gemAuraTexture` 已删除）；注释更新为「无光晕的明亮纯色粉切面水晶」「5 颗明亮纯色粉大宝石（无光晕）」；gate 门板 2D 宝石图标、HUD 宝石 SVG 与其它 VFX 未改；上述 token 表中极光青 / 棱镜粉仍用于角色与 VFX，宝石主色为亮玫粉 `0xff5ad2`。
- **第 22 轮共享宝石 / 钻石外观（历史，已被第 23 轮纯色去光圈覆盖）**：
  - **切面渐变与切面感**：`applyPrismGemGradient` 改 5 段高饱和渐变——顶部极光青 `0x35f2ff` → 蓝紫 `0x6f7dff` → 紫 `0xb44dff` → 洋红 `0xf24dff` → 底部热粉 `0xff2e96`；兼容 indexed（`toNonIndexed` 并 dispose 原几何，返回结果由调用处 `track`）；按三角面质心 / 面索引做确定性明度 ±10% 与左右 / 前后冷暖微差（±12% cool `0x28e6ff` / warm `0xff2fa8`），强化棱镜多切面读感；顶点顺序 / 几何缩放 / 坐标不变。
  - **材质分层**：外层 `gemOuterMat` 为 `MeshPhysicalMaterial` 白色基底 + `vertexColors`、`emissive 0xc21cff @ 0.3`、`roughness 0.19`、`metalness 0.12`、`clearcoat 1`、`clearcoatRoughness 0.08`、`flatShading true`（保留默认 `toneMapped`）；内核 `gemInnerMat` 由近白 `PRISM.pearl` (`0xf7f4ff`) 改为饱和洋红 `MeshBasicMaterial 0xff36c4`、`toneMapped = false`，外层不透明包裹内核，主体表现来自外层切面 + 有色光晕。原粉彩 / 白色泛白组合（第 16 / 18 / 21 轮）记为历史。
  - **光晕贴图与混合**：`createGemAuraTexture()`（约 924 行，256×256 CanvasTexture）——洋红→紫径向渐变 alpha（中心 `rgba(255,110,225,0.90)` → `0.38 rgba(198,62,255,0.52)` → `0.72 rgba(108,62,255,0.20)` → 边透明）+ 右上 / 左下两处克制的 1.6px 细线四角星芒；`this.track(createGemAuraTexture())` 在构造函数登记、`World.dispose` 释放；原 `flashTexture` / `starTexture` 保留给其它 VFX。`gemHaloMat` 改 `map = gemAuraTexture`、`color 0xffffff`、`NormalBlending`（取代 `AdditiveBlending`）、`opacity 0.88`、`transparent`、`depthWrite false`、`toneMapped = false`、`fog = false`，消除晴空亮背景加色后的灰白雾 / 白光圈。
  - **尺寸与复用边界**：赛道宝石 halo sprite `2.0→1.65`，跳台弧线宝石 `1.8→1.48`；`renderOrder = 4`、96/8 池、共享几何 / 材质、拾取动画 / 位置 / 浮动 / 旋转均未改；终点宝石仍无 halo 并共享新外 / 内核材质；gate 门板 2D 宝石图标、HUD 宝石 SVG 与其它 VFX 未改。以上光晕与渐变均已于第 23 轮删除。
- **形状语言 / 材质 / 光照**：圆润胶囊 + 水滴果冻 + 多切面水晶 + 四角星 / 月牙 / 星环纹；珍珠白陶瓷 `MeshPhysicalMaterial` clearcoat + 深靛软胶高光 + 半透明树脂背衬 + 顶点色合并单 mesh；柔和环境光 + 半球光 / 定向光，强调柔亮高光与星核 emissive，不用原版贴图或描边像素。
- **角色 / 怪物 / Boss / 场景 / 道具设定**：见第 5.0 节「棱晶游侠」「软糖星兽」「暮星甲兽」「星核巨像」、三主题「晴空港 / 赤霞谷 / 碧晶涧」（第 18 轮回旧色调）、圆润门板 / 星晶宝石 / 跳台 / 去龙星徽终点；6 皮肤与 3 武器 id / price / unlockOnly / shape 及全部动画 rig 契约不变。
- **UI / 图标 / 字体**：沿用自有 HUD 分区与 ≥ 44×44 CSS px 触控目标，配色改为星辉陶瓷 + 极光青 / 暖金描边；3 个原创 64×64 透明底 SVG 图标（`assets/icon-skin.svg` / `icon-weapon.svg` / `icon-color.svg`），HUD/商店/横幅/立绘内联 SVG 与 Canvas 文字全部自绘；字体仅用系统字体栈，无外部字体文件；文案为中文原创。
- **动效 / 音效情绪**：换道即时响应，旋斩 / 连斩 / 过门 / 拾取为短促明亮的星芒 + 光环 + 极光青 / 棱镜粉 / 暖金 / 白粒子；Boss 蓄力后仰与核心脉动、前冲砸击冲击波、玩家被击飞落地趴伏；WebAudio 合成一次性音效（含 `bossCharge` / `bossSlam`），无循环 BGM、无原版音频。
- **与原版的具体差异（5 组，非仅换色）**：
  1. **题材 / 世界观**：原版为火柴人战士 + 救村庄叙事；我方为「棱镜星旅」陶瓷 / 树脂 / 果冻星灵幻想宇宙，无原版叙事与名称。
  2. **主角造型**：原版为火柴人 / 亮面双刃人偶；我方「棱晶游侠」为陶瓷甲 + 玻璃鳍冠 + 极光青护目镜带 + 胸口四角星徽 + 短披肩飘带 + 青→薄荷→粉渐变月牙棱镜双刃。
  3. **怪物 / 精英 / Boss 结构**：原版果冻小人 / 红骷髅角魔 / 黑褐角魔 Boss；我方为水滴形「软糖星兽」（星形天线 + 螺旋腮红）、陶瓷甲片「暮星甲兽」（月牙冠角 + 青星裂纹）、「星核巨像」（弯月王冠 + 星晕环 + 棱镜水晶巨拳 + 发光星核）。
  4. **场景与终点**：原版青蓝水城 / 橙霞沙漠 / 终点飞龙；我方第 16 轮「棱镜星旅」三主题新几何并**删除终点飞龙**，第 18 轮环境色调回旧为晴空港（亮青蓝）/ 赤霞谷（桃橙）/ 碧晶涧（靛蓝→薄荷），仅保留黑白格 + 旧版饱和彩虹阶梯 + 星徽平台（无龙），无粉 / 蜜桃 pastel 主导。
  5. **UI / 配色结构**：原版亮蓝 / 深蓝高饱和卡通 UI 与原版等级牌；我方自有星辉陶瓷角色 tokens + 旧版主题环境色板、釉青 / 淡紫 / 暖金 / 洋红等级牌与自有图标 / 文案 / 系统字体。
- **不可复用清单 / 参考图边界**：原版名称 / Logo / 角色 / 怪物 / Boss / 图标 / UI / 字体 / 贴图 / 音频 / 关卡图全部不复用；原版截图 / 录屏只留 `analysis/reference/`、`analysis/recordings/` 作本地复核，不进构建、不作 AI 输入、不描摹 / 抠图 / 自动矢量化 / 图生图垫图。
- **AI 概念参考（仅只读参考，不入库、不作游戏资产）**：WorkbuddyUse 图像生成 `hy-image-3.5-official` 2K，2026-12-25，4 张共 16.24 Credits，账号 `wangyi-git-go`（641.88 → 629.70）；纯原创文字 prompt 文生图，`referenceCount = 0`（无原版截图 / 录屏帧 / 第三方 IP 输入），候选与筛选记录见本地 [`analysis/art-wb/CANDIDATES.md`](analysis/art-wb/CANDIDATES.md)：

  | 候选文件 | 用途 / 比例 | taskId | Credits |
  | --- | --- | --- | --- |
  | `hero-concept-01.png` | 主角「棱晶游侠」/ 1:1 | `mmt_01MAPBTNJ0JHF71X7SAD0AZCYT` | 4.06 |
  | `scene-concept-01.png` | 场景「极光云港」/ 16:9 | `mmt_01MAPBWYV05JPZVF59THY5PCPC` | 4.06 |
  | `monster-concept-01.png` | 「软糖星兽」+「暮星甲兽」/ 16:9 | `mmt_01MAPBXW6FCFEDEM8FK640K4F9` | 4.06 |
  | `boss-concept-01.png` | Boss「星核巨像」/ 1:1 | `mmt_01MAPBZABJ9KS5P21ANSREX196` | 4.06 |
  > 全部候选仅作只读概念参考并已并排复核；**任何 AI 图像 / 概念均未作为游戏资产提交或构建**，最终游戏内模型 / 材质 / 贴图 / UI 全部由 three.js / Canvas / CSS 原创程序化重绘。

### 7.1 历史版本演进记录（第 8 轮原版风亮面高饱和；与 7.0 冲突处以 7.0 为准）

- 配色与 UI 风格（第 8 轮全面改为原版风亮面高饱和卡通手游风格）：
  - 3 个原创 SVG 图标资产（透明底 64×64，`new URL('./assets/icon-*.svg', import.meta.url).href` 引入）：`assets/icon-skin.svg`（亮面盔甲人偶半身）、`assets/icon-weapon.svg`（交叉弯月双刃）、`assets/icon-color.svg`（亮面调色盘 + 颜料块），用于右侧 `.br-side-btn` 皮肤/武器/颜色按钮。
  - HUD：顶部亮蓝/深蓝立体得分卡 + 亮面红心（内联 SVG，`ICON_HEART`，保留 `.br-hp` / `.br-heart` / `.is-empty` / `.is-hit`）；顶部中央「第 N 关」粗黑/白描边斜体大字 + 白环亮蓝/钢蓝圆形关卡节点 1–5 + 深色角魔 Boss 徽章（`ICON_BOSS`）+ 红色「新!」角标（active 橙金 / 已完成蓝）；右上深蓝宝石胶囊 + 大号粉红切面钻石（HUD 与商店共用新 `ICON_GEM`）；静音按钮亮蓝立体（静音时青灰降饱和 + 斜线，`.br-mute-btn.is-muted`）；右侧竖排 3 个亮蓝立体大按钮 `.br-side-btn`（图标 + 白字，分别 `openShop('skins' / 'weapons' / 'themes')`；`openShop(tab?)` 支持传入 tab；原「外观」按钮 `.br-shop-btn` 保留 DOM 但 CSS 隐藏避免重复）。
  - 商店：亮蓝渐变厚白边弹窗 + 高光条 + 描边标题 + 亮蓝-金色圆角标签页 + 玻璃感商品卡 + 圆形亮面 swatch + 价格状态胶囊 + 锁定角色卡与「通关解锁 X/3」；保留全部交互选择器/字段与逻辑。
  - 解锁面板：亮蓝渐变 + 白边 + 顶部彩带/高光、金渐变标题/标签、更大更亮进度点、金色立体继续按钮；保留 portrait CSS 变量、`is-waiting` / `disabled`。
  - 外壳覆盖：`style.css` 在 `#app .gs-modal` / `.gs-panel` / `.gs-primary` / `.gs-secondary` / `.gs-topbar` / `.gs-back` / `.gs-title` / `.gs-pause` 作用域覆盖为亮蓝/深蓝圆角 + 白/青边 + 粗白描边标题 + 橙金立体主按钮；未改 `shared/` DOM/文件，smoke 可点击 `.gs-primary`。
  - 横幅/连斩 `.br-banner` / `.br-combo` 改白色/金色粗描边卡通大字 + 渐变发光；三视口（1280×720 / 390×844 / 844×390）布局与触控 ≥ 44 px；保留所有关键 class / ARIA / 选择器 / 逻辑。
  - 生命值 HUD 位于左上 `.br-score` 得分数字下方：`.br-hp`（`role="img"`、`aria-label="生命值 N/3"`）含 3 个亮面红心 `.br-heart`（内联 SVG，`aria-hidden="true"`）；失去的 `.br-heart.is-empty` 灰暗；扣血时 `pulseHp()` 重触发 `.br-hp.is-hit` 抖动（`br-hp-hit` 0.42 s）与失去那颗 `.br-heart.is-hit` 碎裂动画（`br-heart-lost` 0.42 s），460 ms 后移除 class；`refreshHud()` 按 `shownHp` 缓存，只在变化时更新；`prefers-reduced-motion` 下两类动画降到 `0.01ms`。`.br-hero-*` 立绘保留第 7 轮半透明白细描边/圆角与 `.br-hero-blade` 1.4 描边。
- 镜头：`new THREE.PerspectiveCamera(58, 1, 0.1, 320)`，`world.resize()` 按 `camera.aspect < 1` 切换：竖屏 FOV 62°，相机 `(0, 10.8, 15.8)` 看向 `(0, 1.25, -7.5)`；横屏 FOV 58°，相机 `(0, 6.2, 11.4)` 看向 `(0, 1.5, -9.5)`。换道时相机 x 跟随 `playerX × 0.14`、视点 x 跟随 `playerX × 0.07`；撞击/过门/Boss 命中叠加短促屏震与 `fovKick`（总 FOV 限幅 30–100°）。
- 模型清单（第 8 轮全部为原创程序化 three.js 几何 + CanvasTexture，无外部模型/贴图文件）：
  - 玩家「蓝晶刃行者」（第 8 轮升级为亮面软胶人偶，总高约 2.08、头半径 0.385 约 36%、无五官）：
    - 头与躯干：`SphereGeometry(0.385, 32, 24)` 光滑大圆头（`y = 1.7`），无眼睛/面罩；`LatheGeometry` 流线豆形躯干（`y 0.68–1.44`、宽约 0.56–0.6、z 压 0.78），纯 body 色无短裤/腰带分色。
    - 四肢：细长胶囊手臂（`r 0.095`）+ 同色圆手，胶囊腿（`r 0.1`）+ 蓝色软胶圆脚（脚底 y ≈ 0），移除旧深色靴子/手套/袖口分色；肩枢轴 `(±0.3, 1.32, 0)`、髋枢轴 `(±0.15, 0.72, 0)`。
    - 材质：`MeshPhysicalMaterial` clearcoat `1.0` / roughness `0.22` 亮面高饱和；`setLoadout()` 按皮肤切换配件显示——`azure` 隐藏披风/围巾/领圈（纯蓝亮面人偶），`coral` / `mint` 保留细围巾，`royal` / `sakura` / `aurora` 保留小披风（圆角梯形短披肩，上宽 0.2 / 下宽 0.15 / 长 0.42）+ 细围巾，颜色仍取 `skin.*`。
    - 双刃：`twin` = 暗钢弯月短刃 + 浅青亮刃线 + 金色护手/握柄/柄尾 + 轻微 additive 光晕；`long` 金色长刃、`nova` 紫粉晶刃；保留 `createBladeGeometry` + `WEAPONS` 三套切换与 `blades` 结构，刀身 1.12× 缩放 + 深色描边背衬 + 金色护手，刀组 `rotation.set(0.05, -0.45, -0.52)` 使刀尖不穿地、背面跑姿清晰可见。
    - 标签 / 阴影与姿态：`playerLabel` 改 768×256 画布、100px 粗体白字 + 厚黑描边/柔影，世界尺寸 3.35×1.12，悬浮头顶 + 轻微浮动（`setLevel` / `formatCompact` 仍更新「N level」）；`PLAYER_LABEL_Y = 2.86`、`PLAYER_SHADOW_SCALE = 0.64`（跳跃按高度缩小变淡）；跑/斩/连斩/跳/受击/死亡姿态按新体型调基准，刀尖不穿地；新建几何/材质/纹理全部 `this.track(...)` 释放。
  - 敌群「琥珀小怪」：8–9 只长列、三档外观——`<100` 橙色果冻软胶小人（大圆头约 40%、圆豆身 + 浅色肚皮、短圆手脚、黑豆眼微笑，三种饱和橙 + 近距离合并单 mesh）；`100 <= level < 280` 银白珍珠果冻（同造型、冷白高光）；`>= 280` 精英红色角魔（亮红肌肉身体/宽肩大拳/白弯角/白骨 skull 脸黑眼窝鼻孔牙齿）；同列同色、蛇形错位、逐只击飞；头顶亮绿色胶囊等级牌（普通/精英均亮绿，精英略深绿）粗白字「Lv N」。
  - 陷阱：深色金属底座 + 亮黄警示条 + 亮红金字塔尖刺（白高光尖、红 emissive）；撞上后隐藏槽位并爆出红/橙/白碎片粒子、闪光与小环。
  - 等级门：移除彩虹拱门，改为亮面圆角门板（白粗描边 + 高光斜纹 + 底晕 + 类型图标：`add` 3 白上箭头 / `mult` 金色星芒 / `gems` 大号粉色切面钻石）+ Canvas 文字标签 + 通过/脉冲动画。
  - 宝石：放大约 1.4×，亮面粉紫/洋红 `MeshPhysicalMaterial` 八面体 + 发光内芯 + 粉色 additive 星芒 halo；跳台前方空中另有 5 颗同视觉宝石串沿飞行弧线排列（自转浮动、与飞行同步逐个收集爆闪）。
  - 弹簧跳台：亮蓝圆角台面（白粗描边 + 高光 + 3 白/亮黄上箭头 CanvasTexture 牌面）+ 3 组×4 圈近黑线圈弹簧 + 地面青色光环/柔光底晕（`jumpPadRingGeo` / `jumpPadGlowMat`，仅提升路面可见性）；空中无任何平台/桌子/跑道模型。
  - Boss「熔核巨像」：巨型黑褐/炭黑角魔，厚重巨足/下腹/胸腔/暗色肩甲尖刺/粗壮双臂 + 多切面发光青色水晶晶簇拳套（`BOSS_ARM_Y = 1.72`）+ 胸口/嘴部青色发光核心与光晕 + 锯齿牙环 + 深色白纹弯角 + 额头紫色宝石与发光眼缝 + 双旋转青色光环 + 放大 `Lv N` 牌；碎裂时各部件按初速度抛飞。
  - VFX（第 8 轮增强）：斩击环加大加厚，连斩更大白/青多段弧光 + 星爆 + 星屑；新增四角星 `createStarTexture`，`spawnFlash` 支持星爆贴图用于击杀/宝石/受击/跳跃/Boss；宝石收集洋红/粉晶片粒子 + 白星爆 + 双光环；跳跃速度线更亮更大、落地星爆双环粒子；Boss 特效青/紫/白系。保留 12 个斩击弧光环片、8 个扩散环、8 个径向闪光 Sprite、360 个池化点粒子（ShaderMaterial 加法混合）、DOM 边缘闪光 `.br-flash` 与连斩浮字 `.br-combo`（「连斩 ×N」金白描边弹入上浮淡出）；受击红色粒子/闪光/地面环、陷阱红/橙/白碎片粒子均保留。
- 音效清单（`Sfx.ts`，WebAudio 合成，**全部一次性，无循环音**）：`unlock` / `setMuted` / `isMuted` / `whoosh`（换道）/ `slash`（旋斩）/ `levelUp`（倍率门）/ `gem`（宝石）/ `gate`（加值门与进入 Boss 段、解锁面板无新角色解锁时）/ `jump`（踩跳台：triangle 240→880 Hz + sine 480→1320 Hz + square 150→420 Hz + bandpass noise 700→1900 Hz，音高上扫 + 轻弹跳感）/ `hurt`（撞障碍扣血但未死亡：square 260→92 Hz + triangle 420→150 Hz + bandpass noise）/ `hit`（死亡/失败）/ `bossIntro` / `bossHit` / `bossDown` / `stageClear` / `click` / `buy`（解锁面板解锁新角色时）/ `error`（宝石不足）/ `dispose`。主音量 `MASTER_VOLUME = 0.5`，静音通过 master GainNode 切换；暂停/结束/切后台无循环音残留；不支持 WebAudio 时静默降级。
- 缩略图：`thumbnail.webp`（1280×720，16:9，由实机截图生成），已在 `game.json` 登记为 `thumbnail`。

## 8. 技术方案

- 文件结构：`main.ts`（入口，调用 `mountGame`）、`index.html`、`game.json`、`thumbnail.webp`、`BladeRush.ts`（主类 / 输入 / HUD / 商店 / 通关解锁面板 / 主循环）、`core.ts`（纯规则、确定性关卡生成、`stageStartLevel` / `enterNextStage` 等级重置、商店与存档、通关解锁纯函数，可单测）、`world.ts`（程序化场景/角色/敌群/弹簧跳台与弹跳飞行弧线/Boss/特效与对象池）、`Sfx.ts`（WebAudio 合成）、`style.css`（`.br-*` HUD/侧边按钮/商店/教学/解锁面板响应式与 safe-area + 外壳 `#app .gs-*` 作用域覆盖）、`assets/icon-skin.svg` / `icon-weapon.svg` / `icon-color.svg`（3 个原创 64×64 透明底 SVG 图标）。
- `GameModule` 生命周期：外壳 `shared/mountGame.ts` 自管开始/暂停/结束/重开/最高分；本游戏实现 `scene`、`camera`、`update(dt, time)`、`onStart()`、`onPause()`、`onResume()`、`onEnd()`、`outro = 0.65`、`dispose()`；不自行实现开始/暂停/结算面板。`onStart()` 重置全部本局状态；`ctx.setScore()` 只上报整数分；`ctx.end()` 每局只调一次；`update` 的 `dt` 已由外壳限制 ≤ 0.05 s。
- 资源加载：无 GLB / 外部贴图 / 音频文件，不写死 `/` 开头路径，不引入新依赖；3 个原创 SVG 图标以 `new URL('./assets/icon-*.svg', import.meta.url).href` 引入；天空/路面/地面/门板/跳台/等级与标签纹理全部运行时 Canvas 创建并复用，所有新建几何/材质/纹理均 `this.track(...)` 释放。
- 存档：`SAVE_KEY = 'gameset:blade-rush:save'`，`SaveData` 字段为 `gems`（持久宝石余额）、`skin` / `weapon` / `theme`（当前装备 id）、`owned`（`{ skins, weapons, themes }` 已解锁 id 列表）、`tutorialSeen`（教学已看）、`muted`（静音）、`unlockProgress`（通关解锁进度，默认 0，上限 6）、**`selectedLevel`（第 24 轮新增，默认 1，`loadSave()` 夹到 `1..LEVEL_COUNT (1..20)`，旧存档缺字段自动回退 1）**；`loadSave()` 在字段缺失/损坏或 `localStorage` 不可用时回退默认（`azure` / `twin` / `skyport`，旧存档 `unlockProgress` 回退 0），`writeSave()` 在宝石变化、教学结束、静音切换、商店购买/装备、**Boss 通关 `nextStageFromSkin()` 写入 `selectedLevel = run.stage`**、**选关 `selectLevel(stage)` 写入 `selectedLevel`**、解锁进度推进、暂停与结算时写入。
- 对象池：见第 5 节具体上限；共享几何体与材质，粒子用单个 `BufferGeometry` + `ShaderMaterial` 循环写入，避免每帧新建 Mesh/Material。
- 性能预算：中端手机 390×844 与 844×390 稳定 30 fps+；`renderer.setPixelRatio(Math.min(devicePixelRatio, 2))` 由外壳控制；共享几何与材质、标签纹理仅在文本变化时重绘。
- 暂停 / 恢复：`onPause()` 关闭商店、清手势残留并写存档；`onResume()` 清手势残留并解锁音频；切后台由外壳触发暂停。
- `dispose()`：取消 `resize` 订阅与窗口/画布事件监听，移除 HUD DOM，遍历释放 `world` 中登记的全部几何体、材质、Canvas 纹理、对象池与粒子系统，关闭 `AudioContext`；连续重开 3 次不残留对象或监听器。

## 9. 资产计划（第 16 / 17 / 18 / 23 轮现行；第 19 / 20 / 21 / 24 轮无美术 / 资产变更，第 22 轮宝石渐变 / 光晕已被第 23 轮覆盖）

> 全部游戏内几何 / 材质 / 贴图 / UI / 图标 / 音效为原创 three.js 程序化 / Canvas / CSS / WebAudio，无外部图片 / 字体 / 音频 URL，无原版素材；AI 概念图仅作只读参考，不作为游戏资产提交或构建。第 18 轮仅将环境色调回旧（见第 7.0 节）与关卡第二版母题更新，**第 19 轮无美术 / 主题 / 资产变更**（仅前 20 关递进表与池微调），**第 20 轮无美术 / 主题 / 资产变更**（仅角魔碰撞扣血 / 掉级 / 飘字 DOM 反馈，`world.ts` 未改），**第 21 轮无美术 / 主题 / 资产变更**（仅 `BladeRush.ts` 可见编号与文案语义修正，`core.ts` / `world.ts` / `style.css` 未改）；**第 22 轮为纯程序化美术重做**（仅 `world.ts` 顶点色渐变 + 256×256 `createGemAuraTexture()` CanvasTexture + 材质参数，无新图片 / AI 生成 / 外部贴图 / 音频 / 模型文件）；**第 23 轮为纯程序化美术调整**（仅 `world.ts` 删除宝石顶点色渐变与 `createGemAuraTexture()` 光晕贴图 / `gemHaloMat` / 宝石 sprite，改为纯色玫粉 `MeshPhysicalMaterial` + 纯 `OctahedronGeometry` 切面，**无新文件、无新图片、无 AI 生成、无外部贴图 / 音频 / 模型，AI 概念参考亦未新增或变更**）；**第 24 轮无 `world.ts` / 美术 / 音频 / 资产变更**（仅 `core.ts` / `BladeRush.ts` / `style.css` 的 20 关滑动窗口、线性难度、`selectedLevel` 存档与程序化 DOM/CSS 选关弹窗，无新图片 / AI / 授权数据），下表宝石行更新为第 23 轮现行（第 22 轮渐变 + 光晕记为历史），其余资产来源不变。

| 资产 | 内容 | 工具 | 原创 / 授权来源 | 与原版差异点 |
| --- | --- | --- | --- | --- |
| 模型 / 角色 | 主角「棱晶游侠」（珍珠白 / 淡紫陶瓷甲 + 深靛关节 + 玻璃鳍冠 + 极光青护目镜带 + 星徽 + 短披肩飘带 + 棱镜双刃）、6 皮肤与 3 武器 | three.js 程序化几何 + 顶点色（`world.ts`） | 原创（代码：`world.ts` / `core.ts`） | 陶瓷 + 玻璃 + 树脂形状语言，非原版火柴人 / 玩具人偶轮廓与配色块 |
| 模型 / 怪物与 Boss | 「软糖星兽」（水滴果冻 + 星形天线 + 螺旋腮红，三色变体）、精英「暮星甲兽」（月牙冠角 + 青星裂纹）、Boss「星核巨像」（陶瓷甲 + 星晕环 + 棱镜水晶巨拳 + 发光星核） | three.js 程序化几何 + `mergeColoredGeos` 单 mesh（`world.ts`） | 原创（代码：`world.ts`） | 独立造型语言与部位结构，不复制原版果冻小人 / 红骷髅角魔 / 黑褐角魔 Boss |
| 模型 / 场景与道具 | 三主题「晴空港 / 赤霞谷 / 碧晶涧」天空 / 地面 / 道路 / 景物 / 远景 / 云、圆润门板、星晶宝石、跳台、陷阱、黑白格 + 彩虹阶梯 + 星徽白平台（**无终点飞龙**） | three.js 程序化几何 + CanvasTexture（`world.ts`） | 原创（代码：`world.ts`） | 自有配色 tokens 与主题设定；去龙终点仅金色星徽 / 星环纹，不复用原版场景贴图或飞龙 |
| 宝石材质（第 23 轮现行） | 共享宝石明亮纯色玫粉切面：外层 `MeshPhysicalMaterial color 0xff5ad2` / `emissive 0xff2fbc @ 0.42` / `flatShading` 自然切面明暗，内核 `MeshBasicMaterial 0xff7ae0`，`gemOuterGeo` 纯 `OctahedronGeometry(0.46, 0)`；无渐变 / 顶点色、无光晕（`gemAuraTexture` / `gemHaloMat` / 宝石 sprite 全移除） | three.js 程序化几何 + `MeshPhysicalMaterial` / `MeshBasicMaterial`（`world.ts`） | 原创（代码：`world.ts`；第 23 轮纯程序化调整，**无新文件 / 新图片 / AI / 资产文件**；第 22 轮 `applyPrismGemGradient` 五段渐变 + `createGemAuraTexture()` 光晕与更早粉彩渐变记为历史） | 亮玫粉纯色切面 + `flatShading` 明暗，无光晕 / 无渐变，不复制原版宝石配色、贴图或发光参数 |
| VFX | 斩击弧光 / 星爆 / 扩散环 / 速度线 / 星核蓄力 / 砸击冲击波 / 粒子（360 池化点） | three.js `Points` + `ShaderMaterial` + Canvas 星芒纹理（`world.ts`） | 原创（代码：`world.ts`） | 极光青 / 棱镜粉 / 暖金 / 白配色与星芒形状语言，非原版特效贴图或参数 |
| 音效 | 换道 / 斩击 / 升级 / 宝石 / 过门 / 跳台 / 受击 / 失败 / Boss 低吼、命中、蓄力、砸击、击破 / 过关 / UI | WebAudio 合成（`Sfx.ts`） | 原创（代码：`Sfx.ts`） | 全部一次性、无循环音、无原版音频 |
| UI | HUD（关卡节点 / 宝石胶囊 / 静音 / 右侧三入口 / 第 24 轮选关圆钮）、准备态升级卡、检查点 / 奖励 / 新皮肤浮层、商店、教学条与第 24 轮 20 关选关弹窗 | DOM + CSS + 内联 SVG + Canvas 文字（`BladeRush.ts` / `style.css`） | 原创（代码：`BladeRush.ts` / `style.css`；第 24 轮仅新增程序化 DOM/CSS 选关弹窗，无新图片 / AI / 资产文件） | 自有星辉陶瓷配色与文案，触控目标 ≥ 44×44；外壳 `.gs-*` 作用域覆盖，不逐像素复制原版 UI |
| 图标 | `assets/icon-skin.svg` / `icon-weapon.svg` / `icon-color.svg` 与内联 HUD SVG | 手绘原创 SVG（64×64 透明底） | 原创（SVG 源文件在 `assets/`） | 自有图标形状，不使用原版图标；`new URL('./assets/icon-*.svg', import.meta.url).href` 引入 |
| 概念图 / 贴图参考 | `hero-concept-01.png` / `scene-concept-01.png` / `monster-concept-01.png` / `boss-concept-01.png`（**仅只读概念参考，不提交、不入库、不构建**） | WorkbuddyUse 图像生成 `hy-image-3.5-official` 2K（2026-12-25，4 张共 16.24 Credits） | 原创（纯原创文字 prompt 文生图，`referenceCount = 0`；记录见本地 `analysis/art-wb/CANDIDATES.md`） | 无原版截图 / 录屏帧 / 第三方 IP 输入；候选仅作风格 / 构图参考，最终全部程序化重绘 |
| 关卡 / 布局数据 | `roundLengthFor`、7 母题、R1–R5 配方、Boss 段、`validateStage` | 代码 / 生成器（`core.ts`） | 自有原创（详见第 5.0 节「原创关卡与授权登记」；**无授权使用数据**） | 布局 / 组合 / 顺序 / 数值表全部自定，每轮 ≥2 抽象差异点，不做 1:1 复刻或批量迁移 |
| 缩略图 | 实机截图 16:9 裁切 `thumbnail.webp` | 实机截图 | 原创（实机截图重生成） | 1280×720，已在 `game.json` 登记；不含原版素材 |

## 10. 实施步骤

1. 垂直切片：开始 → 一局 → 结算 → 重开，跑通 `mountGame` 与 `onStart()` 状态重置。
2. 核心机制：`core.ts` 确定性生成器与 `validateStage()`、3 道换道（键盘 + 触屏）、等级门、敌群、陷阱、宝石、得分与进度节点。
3. 内容与难度：Boss 段与过关推进、无尽关卡、商店主题装备、难度曲线与示例数值表核对。
4. 模型与音效：`world.ts` 程序化角色/场景/特效与 `Sfx.ts` WebAudio 合成音效。
5. 移动端与打磨：390×844 / 844×390 布局、外观商店与 `localStorage` 存档、首次手势音频、教学、对象池与 `dispose()`、typecheck / build / smoke / G4 / G5 验证。
6. 第 5 轮内容迭代：普通段加入跳台与空中宝石串（43m 触发、跨越 50m 陷阱排、跳跃期间锁换道并缓冲输入）；Boss 通关后改为新角色解锁进度面板 + 玩家确认继续；新增两位通关解锁原创角色与 `unlockProgress` 存档/商店锁定规则。
7. 第 6 轮修正：按用户反馈「跳台是让角色跳起一段飞行距离，而不是弄个桌子在上面跑」，删除全部高架平台模型（平台板/边缘/斜坡/支撑柱/桁架），把 `JUMP_PLATFORM_HEIGHT = 1.9` 改为 `JUMP_HEIGHT = 3.2` 弹跳飞行弧线峰值，补腾空飞行姿态、空中速度线、沿弧线排列且与飞行同步收集的宝石串，并加贴地青色光环提升弹簧台可见性。
8. 第 7 轮迭代：按用户反馈「跳台不要一直和障碍成对出现」「角色模型更接近原版风格」，`core.ts` 新增 `JumpLayout` / `jumpLayoutFor`，普通段改为 `paired` 与 `solo` 独立跳台交替（每关 round 1–4 恰好 2 solo + 2 paired，随关卡奇偶翻转）；`world.ts` 重做玩家为亮面光滑玩具人偶风（大圆头、豆形躯干、圆手套圆靴、小披风细围巾、带深色描边与金色护手的双刃），同步 `SKINS` 描述文案、`HERO_PORTRAIT_SVG` 与 `.br-hero-*` 描边样式。
9. 第 8 轮迭代：按用户反馈「进入新的关卡后，应该是level归0」「现在的美术风格仍不太好，希望完全仿照原版游戏，做好美术素材」，`core.ts` 新增 `stageStartLevel(stage)` 并让 `createRun()` / `enterNextStage()` / `validateStage()` 统一使用（首关 1 级、新关卡归 0）；`world.ts` 全面升级三主题环境/光照/地面/道路/道具/远景、亮面圆角门板、粉紫水晶、亮蓝弹簧台、暗钢金护手双刃纯蓝人偶、三档敌群、青色水晶巨拳 Boss 与星爆/光环 VFX；`BladeRush.ts` / `style.css` 与 `assets/icon-*.svg` 重做原版风 HUD/教学/商店/解锁面板与外壳覆盖。
10. 第 9 轮迭代：按用户反馈「怪物做的再精细些，另外怪物被击飞时像原版游戏那样向上方高高的飞起来」，`world.ts` 重做果冻与红色骷髅角魔精英几何（五官/手指/肌肉/弯角/顶点色合并单 mesh）、亮面 clearcoat 材质与待机挤压拉伸摆动，`launchEnemy` / `updateEnemyDeaths` 改为高抛重力与三轴翻滚、延长生命周期并加向上速度线/星屑拖尾；附带把门板通过后隐藏阈值由 `z > 10` 收至 `z > 0.6` 消除遮挡。

## 11. 验收标准

**已通过的自动化验证（2026-12-23，已验收实现）**

- [x] `npm run typecheck`（`tsc --noEmit`）通过。
- [x] `npm run build`（`SITE_REPO=GameSet` 子路径构建）通过。
- [x] `npm run smoke -- blade-rush --build` 三视口通过：desktop 1280×720、mobile-portrait 390×844、mobile-landscape 844×390，`report.json` `ok: true`、0 error / 0 problem。
- [x] `npm run check:game -- blade-rush --gate G4` 连续通过 G4；桌面/手机交互 QA 已通过。

**第 3 轮用户反馈迭代验收清单（连续流式加载 + 怪物造型重做）**

- [x] 连续流式加载：当前段 + 预载段按绝对赛道距离定位；普通段 `base += length`、Boss 段按 `BOSS_TRIGGER_D` 推进；round 5 预载 Boss、Boss 段预载下一关 round 1、`enterNextStage()` 后提升并预载 round 2；`run.progress` 语义与数值未改。
- [x] id 冲突隔离：事件回调只查 `currentBindings`，预载段同 id 事件不误触发/误标记；`processEvents()` 只处理当前段。
- [x] 池容量扩容：门 28、敌等级牌 6、敌单体 48、陷阱 4、宝石 8；`resetRun()` / `fail()` / `dispose()` 通过 `clearTrack()` 清空 base、当前段与预载段。
- [x] 雾与视距：三主题 `fogNear ≈ 54–56`、`fogFar ≈ 146–150`，雾色贴近地平线；路面/地面/护栏/远景剪影/云/灯柱/路边景物延伸或回收到雾外（`LABEL_CULL_Z = -190`、`PYLON_SPAN = 204`、`PROP_SPAN = 220`）。
- [x] 标签：`SpriteMaterial.fog = true` + 距离不透明度淡出；玩家等级牌始终可见；门牌/敌牌/Boss 牌预载与驶近平滑淡入淡出。
- [x] 新怪物：普通橙色果冻人形长列（三套暖橙顶点色、单 mesh、`MeshPhysicalMaterial` clearcoat）；`enemyLevel >= 280` 切换红色精英恶魔（米黄弯角 + 白色骷髅脸 + ×1.25 体型）；胶囊等级牌（普通绿底、精英红底）；连斩/击飞/缩放/慢动作逻辑保持兼容。
- [x] 设计文档（`DESIGN.md`）与复核包（`REVIEW.md`）已同步更新。
- [ ] `npm run typecheck`、`validateStage(1..10)`、`build` / `smoke` / 真机画面复核由主调度串行执行（本轮实现环境未执行命令）。

**第 4 轮用户反馈迭代验收清单（障碍撞击改为扣血 + 停顿）**

- [x] `core.ts` 新增 `MAX_HP = 3`、`HIT_STAGGER_TIME = 0.45`、`RunState.hp`、`damageRun(run, amount = 1)`；`createRun()` 初始化为 3，`enterNextSegment()` / `enterNextStage()` 保留 hp；关卡生成与 `validateStage` 未改。
- [x] `handleHazard()` → `takeTrapHit()`：事件先 `resolved = true` 防重复；`damageRun` 扣 1 血并刷新 HUD、`world.onTrapBroken()` 撞碎隐藏陷阱；hp 归 0 走 `fail()`，hp > 0 则 `staggerTimer = 0.45`、`chainTimer = 0`、`queuedShift = 0`、清连斩浮字、`world.onPlayerHurt(lane)`、`addShake(0.55)`、`kickFov(-2.8)`、`flash('hit', 0.6)`、`sfx.hurt()`，不结束游戏。
- [x] 停顿期间 `updateStaggerFrame()` 冻结 `run.progress` 与 `scrollDelta = 0` / `speed = 0`（路面/道具/立柱/预载事件/陷阱静止），仍传 `dt` 衰减受击姿态与特效；`handleInput(dt)` 仅复位手势，`playing`/`canControl` 与 `shiftLane` 守卫拦截键盘/滑动/轻点，不排队；0.45 s 后自动恢复；已撞碎陷阱隐藏、事件 resolved，不穿模、不重复扣血。
- [x] 高等级敌群与 Boss 等级不足仍直接 `fail()`；`fail()` 清 `staggerTimer`，`onStart()` 清 `staggerTimer` 与 `clearHpHit()`，`dispose()` 清 HUD 动画定时器。
- [x] `world.ts`：`HURT_TIME = 0.5`、`hurtTimer` / `hurtSide`、`onPlayerHurt()` 踉跄姿态与红色受击粒子/闪光/地面环（与 `playerDead` 互斥）；`onTrapBroken()` 仅查 `currentBindings.hazards` 当前段并隐藏 slot、生成红/橙/白碎片粒子/闪光/小环；`resetRun()` / `onPlayerFail()` / `clearTrack()` 清零。
- [x] HUD 与样式：左上 `.br-score` 得分下方 `.br-hp`（`role="img"`、`aria-label="生命值 N/3"`）+ 3 颗 `.br-heart`（♥、`aria-hidden="true"`）；满血 `#ff5f7a` 发光描边、`.br-heart.is-empty` 为 `rgba(255,255,255,0.28)`；扣血 `pulseHp()` 触发 0.42 s 抖动与碎裂动画、460 ms 后移除 class，`refreshHud()` 按 `shownHp` 缓存更新；三视口不重叠，`max-width: 600px` 16px/gap 2px/margin-top 3px，`max-height: 480px` 15px/gap 2px/margin-top 2px；`prefers-reduced-motion` 降到 0.01ms；3 颗爱心全失归 0 进入结算。
- [x] `Sfx.ts` 新增 `hurt()`（square 260→92 Hz + triangle 420→150 Hz + bandpass noise），扣血未死亡时调用；`fail()` 死亡仍用 `hit()`。
- [x] 自动化与浏览器实测：`npm run typecheck` 0 error；`validateStage(1..10)` 10/10；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-B7sk7Pgm.js` 93,138 B）；`smoke --angle d3d11` 三视口通过；浏览器 1280×720 与 390×844 模拟实测 3/3 → 撞陷阱 2/3 且停顿约 0.45 s → 继续 → 第二段 1/3 → 第三段 0/3 死亡结算；重开回 3/3、得分 0；0 console error/warn；三视口 smoke 截图确认爱心在左上得分框内布局正常；撞陷阱后到下一个门得分间隔约 2.316 s vs 正常 1.867 s（差约 0.45 s）。

**第 5 轮用户反馈迭代验收清单（跳台 / 通关后新角色解锁进度面板；跳台视觉于第 6 轮修正、跳台车道布局于第 7 轮多样化，见下方第 6 / 7 轮清单）**

- [x] 跳台事件：`core.ts` 新增 `JUMP_PAD_D = 43`、`JUMP_DISTANCE = 14`、`JUMP_GEM_REWARD = GEM_PICKUP = (5)`（原 `JUMP_PLATFORM_HEIGHT = 1.9` 已于第 6 轮重命名为弹跳弧线峰值 `JUMP_HEIGHT = 3.2`）与 `TrackEvent` 的 `'jump'` 分支（`id / d / lane / gems / resolved`）；`normalSegment()` 在 `d = 43` 生成 1 个 jump 事件，`lane = trapLane`（d=50 陷阱道）、`gems = 5`，普通段事件顺序/id 为 `gate 8 → hazard 22 → gate 36 → jump 43 → hazard 50 → gem 64 → gate 78 → gem 92 → gate 106`；Boss 段不变。
- [x] `validateStage()`：jump 事件不参与 10 m 间距与门/障碍排数统计（仍 4 门 + 2 障碍排、其他事件 14 m 间距），但校验 `d` 不超段尾、`lane ∈ {0,1,2}`、`gems > 0`；`validateStage(1..10)` 10/10。
- [x] 触发与规则（`BladeRush.ts` `handleJump`）：所在道 == `jump.lane` 且未在跳跃时触发；`duration = JUMP_DISTANCE / max(1, run.speed)`（速度 15–23 → 约 0.93–0.61 s，恰好覆盖 14 m）；`+5` 宝石与 `+10` 分；调用 `world.onJumpStart()`、`sfx.jump()`、`addShake(0.18)`、`kickFov(2.4)`、`flash('gem', 0.22)`；未踩到无惩罚。
- [x] 跳跃飞行期间输入与免伤：`handleInput(dt)` 仍运行以复位指针状态，`canControl` 排除 jump、`shiftLane` 守卫拦截，键盘/滑动/轻点进入 `queuedShift`（上限 ±2），落地且 `chainTimer <= 0` 时 `flushQueuedShifts()` 立即执行；`handleHazard()` 在 `event.resolved = true` 后若 `jumpTimer > 0` 直接 return（无视该排陷阱与敌群，含高等级敌群，不扣血、不连斩、不失败）；跳跃计时与进度同基 `simDt` 递减，`onStart()` / `fail()` / `continueAfterClear()` 清零。
- [x] `world.ts` 视觉与对象池：跳台对象池 4 个 slot（当前段 + 预载段最多 2 个），`jumpEntries` 绑定含 id/absD/lane/gems/slot，按 `absProgress - absD` 定位并随预载段从雾中驶近，`z > 10` 隐藏；`releaseBindings` / `clearTrack` / `resetRun` 正确回收。弹簧台（深色底座 + 3 根 3 圈线圈弹簧 + 蓝色台面/浅蓝描边/3 个黄色上箭头 CanvasTexture 牌面 + 贴地青色光环）、0.3 s 压缩回弹与宝石串同步收集爆闪/粒子/环；第 6 轮已删除全部高架平台（平台板/边缘/斜坡/支撑柱/桁架），5 颗紫色空中宝石改为沿 `JUMP_HEIGHT = 3.2` m 飞行弧线排列（局部 z `-4.7/-6.9/-9.1/-11.3/-13.1`），按 `collectAt` 同步收集。
- [x] 玩家跳跃姿态/高度曲线：`jumpHeightAt(t) = JUMP_HEIGHT × sin(π × clamp(t, 0, 1))`（第 6 轮修正；原 18% / 82% 平台保持段已删除）；`playerRoot` 随高度上升至峰值 3.2 m，腾空飞行姿态（前倾展臂、双腿收起、披风围巾上扬、空中速度线），阴影留在地面并缩小/变淡；落地小环/闪光/微震；与 `playerDead` / 受击踉跄互斥，`resetRun()` / `clearTrack()` / `onPlayerFail()` 清零。
- [x] `Sfx.ts` 新增 `jump()`：WebAudio 合成弹簧弹跳音效（音高上扫 + 轻弹跳感），踩台时调用。
- [x] 通关解锁角色与存档：`core.ts` 新增 `sakura`「绯樱剑客」与 `aurora`「极光刃使」两位原创解锁角色（`unlockOnly: true`、`price: 0`），`SkinId` 与 `ShopEntry.unlockOnly` 扩展；`UNLOCK_STAGES_PER_CHARACTER = 3`、`SaveData.unlockProgress`（默认 0，`loadSave()` 容错取整并夹在 `[0, 6]`，旧存档回退 0，`writeSave()` 持久化）；纯函数 `unlockStatusFor()` / `recordStageClear()` 每次通关 +1（封顶 6），第 1–3 关推进 sakura、第 4–6 关推进 aurora，第 7 关起 `progress = 6`、`allDone = true`、`unlockedNow = null`；`trySelectOrBuy` 对未拥有 unlockOnly 皮肤返回 `locked` 且不扣宝石不改存档，已拥有可正常装备。
- [x] Boss 通过面板与继续流程：`Mode` 增加 `'clear'`，`BOSS_DEFEAT_TIME = 1.25` s 时 `recordStageClear()` + `writeSave()` 并记录 `pendingUnlock` / `clearedStage`；`BOSS_END_TIME = 2.05` s 时不再自动 `enterNextStage()`，改为 `mode = 'clear'`、重置计时/输入/连斩/跳跃、`world.clearTrack()`、展示解锁面板并设 `unlockReadyTimer = 0.45`，解锁播 `sfx.buy()` 否则 `sfx.gate()`；`updateClearFrame()` 静止场景/角色（progress 不变、scrollDelta 0、speed 0）、衰减粒子/闪光，0.45 s 后按 Enter / 空格或点击 `.br-unlock-continue` 调 `continueAfterClear()`（stage+1、round=1，保留等级/得分/宝石/生命，world.resetRun + loadSegment + preloadSegment、lane=1、隐藏面板、横幅「第 1 段」）；面板期间 `openShop()` 不可用，暂停/返回首页由外壳处理；`onStart()` / `onEnd()` / `dispose()` 清理面板与监听。
- [x] 面板 DOM / CSS 与商店 UI：`.br-unlock` 覆盖层、`.br-unlock-card` 近不透明深色卡片、`tag`「第 N 关 通过!」、`title` 三态、`.br-unlock-hero`（CSS/SVG 原创双刃立绘，按角色配色 + 名称 + 描述）、`.br-unlock-progress` 3 个 `.br-unlock-pip`（`.is-filled`）+ 进度文本、徽章、`.br-unlock-continue`「继续下一关」（等待 `.is-waiting` 禁用 / 0.45 s 后启用）与提示文案；淡入/进度/解锁动效遵循 `prefers-reduced-motion`；1280×720 / 390×844（卡片约 366×355、按钮 280×48）/ 844×390（横向紧凑卡片 750×180、按钮 160×44）均完整显示不溢出。商店未解锁卡片显示「通关解锁 current/3」「未解锁」（`.is-unlock-locked`），无宝石价格且点击仅提示、不扣宝石。
- [x] 自动化验证：`npm run typecheck` 0 error；`validateStage(1..10)` 10/10；`recordStageClear` 连续 7 次为 `1/3 → 2/3 → 3/3 解锁 sakura → aurora 1/3 → 2/3 → 3/3 解锁 aurora（allDone）→ 第 7 次封顶 6 allDone`；`unlockStatusFor` 一致；`trySelectOrBuy` 对未解锁 unlockOnly 皮肤返回 locked 且不扣宝石；`smoke --angle d3d11` 三视口通过；`G5 --local` / `check:dist` / `check` 全过。
- [x] 浏览器实测（1280×720、390×844、844×390）：踩跳台 t≈3.2 s 时 +5 宝石、+10 分、血仍 3/3；d=50 陷阱被跳过未扣血；跳跃中按下的右方向键落地后生效（随后走 lane1 拿到 gem64）；（跳台视觉表现于第 6 轮修正，见下方第 6 轮实测）；连续通关后解锁面板依次显示 1/3、2/3、3/3「新角色解锁！绯樱剑客」、下一角色极光刃使 1/3；点击「继续下一关」与按 Enter 均进入下一关（第 2/3 关），得分/血量/等级保留，面板隐藏；localStorage `unlockProgress` 递增（1→2→3→4），3/3 时 `owned.skins` 加入 `sakura`；商店中极光刃使显示「通关解锁 1/3 未解锁」，点击只提示不扣宝石（宝石 130 不变），绯樱剑客点击装备后 `skin = sakura`；0 console error；面板在三视口均完整显示不溢出。

**第 6 轮用户反馈迭代验收清单（跳台改为纯弹跳飞行弧线，删除高架平台）**

- [x] 用户反馈与修正：第 6 轮用户反馈「跳台是让角色跳起一段飞行距离，而不是弄个桌子在上面跑」。第 5 轮误把跳台做成高架平台（角色站上去跑），第 6 轮改为纯弹跳飞行弧线，彻底删除平台，空中无任何平台/桌子/跑道模型。
- [x] `core.ts`：`JUMP_PLATFORM_HEIGHT = 1.9` 重命名为 `JUMP_HEIGHT = 3.2`（弹跳飞行抛物线弧线峰值高度，米；不是平台高度）；`JUMP_PAD_D = 43`、`JUMP_DISTANCE = 14`、`JUMP_GEM_REWARD = GEM_PICKUP = 5` 等不变；`TrackEvent` jump、`normalSegment` 事件、`validateStage`、奖励与输入缓冲逻辑完全不变。
- [x] `world.ts` 删除全部平台元素：常量 `JUMP_PLATFORM_START/END`、`JUMP_RISE_PORTION`、`JUMP_HOLD_END`；材质/字段 `jumpPlatformMat`、`jumpPlatformEdgeMat`、`jumpSupportMat`；`buildJumpPool()` 中的平台 deck、边缘、斜坡、支撑柱、桁架全部移除；`smoothstep01` 因无使用而清理。
- [x] 弹簧台优化：深色底座 + 3 根 3 圈深色线圈弹簧 + 蓝色台面（浅蓝描边、CanvasTexture 3 个黄色上箭头）+ 新增贴地青色光环 `jumpPadRingGeo` / `jumpPadGlowMat`（薄环 mesh，提升路面可见性）；`onJumpStart` 保留 0.3 s 台面压缩回弹、落点环/闪/粒子。
- [x] 弹跳飞行弧线：`jumpHeightAt(t) = JUMP_HEIGHT * sin(π * clamp(t, 0, 1))`，t=0 与 t=1 为 0（起跳/落地贴地），t=0.5 峰值 3.2 m，单一平滑上升/下降弧线；原 18% / 82% 平台保持段已删除。
- [x] 空中宝石串沿弧线排列：局部 z 偏移 `[-4.7, -6.9, -9.1, -11.3, -13.1]`（距跳台 4.7–13.1 m，均在 14 m 飞行距离内）；`baseY = jumpHeightAt(|z| / JUMP_DISTANCE) + JUMP_GEM_TORSO_Y (1.05)`，约 `3.83 / 4.25 / 3.90 / 2.87 / 1.69` m，角色飞行时躯干正好穿过宝石；未触发时绕 `baseY` 轻浮动 + 自转。
- [x] 宝石收集与飞行同步：`onJumpStart(eventId, lane, duration)` 按每颗宝石 `collectAt = (|z| / JUMP_DISTANCE) * duration` 记录；`updateJumpSlots` 在 `slot.collectTimer >= gem.collectAt - 0.01` 时收集（不再用固定 `i × 0.06` s），在该宝石当前高度爆闪光/粒子并 0.16 s 内放大上浮消失。
- [x] 玩家飞行姿态（`updatePlayer` `jumpTimer > 0`）：`t = 1 - jumpTimer / max(0.01, jumpDuration)`、`height = jumpHeightAt(t)`、`hNorm = clamp(height / JUMP_HEIGHT, 0, 1)`，`playerRoot.position.y = height`；阴影留在地面并按高度缩小变淡（scale `0.62 × (1 - 0.45 × hNorm)`、opacity `0.26 × (1 - 0.55 × hNorm)`）；身体前倾（rig.rotation.x → -0.42）、双臂向后两侧展开、双腿一前一后收起（含 flutter 微动）、披风与围巾向上后方大幅飘起（cape `≈ -(1.15 + hNorm × 0.22)`、围巾 `≈ -(1.5 + hNorm × 0.2)`）；不再有平台奔跑步态；落地后正常分支回正，`handleJumpLanding()` 回到地面并生成落地小环/闪光/微震（此处的阴影基准 0.62 与披风/围巾基准角于第 7 轮随新模型更新为 0.68 / −1.3 / −1.28，见第 7 轮清单）。
- [x] 飞行速度线：跳跃期间 `jumpTrailTimer` 每 `0.045` s 在角色身后/两侧（`y = height + 0.5~1.2`、`z = 0.4~0.8`）用 `emitParticle` 生成 1–2 个青/白色短寿命速度线粒子（life `0.16~0.26` s、size `0.09~0.15`、重力低），落地后不再生成；`resetRun()` / `clearTrack()` / `onPlayerFail()` 清零 `jumpTrailTimer` 等状态。
- [x] 玩法逻辑不变：跳台仍在 `d = 43`（车道于第 7 轮改为 `paired` / `solo` 交替，不再固定陷阱道，见下方第 7 轮清单）；踩中 `+5` 宝石 `+10` 分；`duration = 14 / max(1, speed)`（0.93–0.61 s）；期间 `handleHazard` 跳过整排陷阱/敌群；锁换道但缓冲输入（queuedShift，落地 flush）；预载/回收/池不变。
- [x] 自动化验证：`npm run typecheck` 0 error；`validateStage(1..10)` 10/10（`JUMP_HEIGHT = 3.2`）；`SITE_REPO=GameSet npm run build` 构建成功；`smoke --angle d3d11` 三视口通过；`G5 --local` / `check:dist` / `check` 全过。
- [x] 浏览器实测（chrome-devtools 1280×720，截图核对）：跳台前视图只有蓝色弹簧台（线圈 + 箭头 + 贴地青色光环）与空中弧线排列的紫色宝石串，**无任何高架平台/桌子**；踩台瞬间 score +10、gems +5、血仍 3/3；飞行中（触发后约 0.3 s）角色腾空约 2.7 m，前倾展臂飞行姿态，地面阴影缩小，下方红色尖刺陷阱直接从脚下越过未扣血；落回地面后继续奔跑，跳跃中按下的右方向键落地后生效（后续走 lane1 拿宝石/过门），全程血 3/3，0 console error/warn。
- [ ] 原版跳台精确飞行高度/弧度/滞空时间、是否可空中换道、奖励宝石数量与收集方式仍【待验证】；我方峰值 3.2 m / 14 m 飞行距离 / 5 宝石为自洽回退数值。原版其它机制（gp-06 分叉高台与钥匙、gp-07 圆形图标门等）、解锁界面/通关次数仍【待验证】；真机触控 / iOS Safari 音频 / 低端机帧率未验证。

**第 7 轮用户反馈迭代验收清单（跳台 solo/paired 布局多样化 + 玩家模型亮面玩具人偶风重做）**

- [x] 用户反馈与修正（2026-12-24）：「跳台不要一直和障碍成对出现，这样显得很单调，跳台本身可以单独出现。另外我希望角色模型更接近原版那种风格，现在的模型不太好看」。`core.ts` 新增 `JumpLayout = 'paired' | 'solo'` 与纯函数 `jumpLayoutFor(stage, round) = (Math.floor(stage) + Math.floor(round)) % 2 === 0 ? 'solo' : 'paired'`；每关 round 1–4 恰好 2 solo + 2 paired 交替并随关卡奇偶翻转（第 1 关 R1 solo / R2 paired / R3 solo / R4 paired，第 2 关翻转；Boss 段不使用）。
- [x] 布局差异：paired 保持原体验（`d = 50` 为敌群 + 陷阱，`trapLane ≠ h2EnemyLane`，`d = 43` 跳台 `lane = clampLane(trapLane)` 位于陷阱道前方 7 m）；solo 的 `d = 50` 为 `hazardRow(h2EnemyLane, h2Level, h2Count, null)`（仅 8–9 只敌群、无 trap slot、另两条道为空），`d = 43` 跳台从两条非敌群道确定性随机选取 `(h2EnemyLane + 1 + floor(rng() × 2)) % 3`，飞行弧线 `d = 43–57` 内跳台车道无陷阱/敌人，为独立奖励型跳台；奖励/飞行不变。额外 rng 调用放在 gem1/gem2 之后，不改变既有敌人等级/数量、门排与宝石车道序列；事件仍连续编号，普通段仍 9 事件（4 gate + 2 hazard + 1 jump + 2 gem），每普通段仍满足 `gateRows === 4 && hazardRows === 2`。
- [x] `validateStage` jump 分支校验 `d <= segment.length - 4`、`lane ∈ {0,1,2}`、`gems > 0`，不参与间距与门/障碍排数统计；`validateStage(1..10)` 10/10。布局校验脚本通过：每关 round 1–4 恰 2 solo + 2 paired 交替；solo 无 trap slot 且 jump lane ≠ 敌群道；paired 恰 1 trap 且 jump lane = trap lane（示例 stage1：R1 solo lane2/enemy1/no trap；R2 paired lane0/trap0/enemy1；R3 solo lane2/no trap/enemy0；R4 paired lane2/trap2/enemy1）。
- [x] 玩家模型重做（`world.ts`）：亮面光滑玩具人偶风——大圆头 `SphereGeometry(0.4, 32, 24)` 略扁蛋形 `y = 1.73`、总高约 2.12（头约 38%）+ 两只极简小椭圆眼睛；`LatheGeometry` 光滑豆形躯干（`y 0.46–1.52`、最大半径 0.39、z 压 0.8）+ mask 短裤分色 + trim 细腰带；body 胶囊臂 + mask 圆手套 + trim 袖口，body 胶囊腿 + mask 圆头大靴 + trim 鞋底（脚底 y≈0）；`playerBodyMat` / `playerMaskMat` 改 `MeshPhysicalMaterial`（clearcoat 0.9 / 0.78 等），披风/围巾去 `flatShading`；圆角梯形短披肩（上宽 0.44/下宽 0.34/长 0.46/圆角 0.075，仅领口一颗 trim 小扣）+ 领口 torus 与两条细短外张飘带；旧头带/尖角/方盒面罩/大平板披风/粗箱形围巾/细长深色腿全部移除。
- [x] 双刃与对比：`createBladeGeometry` + `WEAPONS` 3 套刀型（twin/long/nova）、`bladeMats` 与 `setLoadout()` 显隐切换保留；刀身放大 1.2，`blades` mesh 改 `THREE.Group`，每把刀由亮白发光刀身 + mask 色深色描边背衬（scale 1.03/1.14/0.55）+ mask 握柄 + 新增金色护手 `bladeGuardMat 0xffc94a`（已 track 释放）组成；刀组 `rotation.set(0.05, -0.35, -0.88)`，结合手臂 ±0.38 左右对称向两侧斜下外展约 29°，背面跑姿两把刀清晰可见。`PLAYER_LABEL_Y = 2.86`、`PLAYER_SHADOW_SCALE = 0.68`（跳跃 `0.68 × (1 - 0.45 × hNorm)`）；仅调整 `updatePlayer` 死亡/受击分支基准常量避免新体型穿地，状态机/玩法/解锁逻辑未改；新建几何体全部 `this.track(...)`。
- [x] 立绘与文案：`HERO_PORTRAIT_SVG` 重画为大圆头（r17）+ 极简双眼 + 圆润豆形身体/四肢/圆靴 + 向两侧外展双刃（深色护手/握柄）+ 小披风 + 围巾飘带，保留全部 `.br-hero-*` 类名与 CSS 变量（6 皮肤自动换色）；`style.css` 仅给 `.br-hero-body/cape/scarf/trim` 加半透明白细描边/圆角、`.br-hero-blade` 描边 1.2→1.4；`SKINS` 仅更新 6 条 `desc` 文案（去掉「晶甲/护甲/重甲」，改为「亮面…身躯」等），id/name/price/unlockOnly/所有颜色数值不变。
- [x] 自动化验证：`npm run typecheck` 0 error；`validateStage(1..10)` 10/10；`SITE_REPO=GameSet npm run build` 成功；`smoke --angle d3d11` 三视口（1280×720 / 390×844 / 844×390）通过；`check:game --gate G5 --local`、`check:dist`、`npm run check`、`check:docs` 全过。
- [x] 浏览器实测（chrome-devtools 1280×720 + 390×844 + 844×390）：新模型背面为亮面蓝色大圆头人偶 + 蓝色躯干/四肢 + 小披风 + 细围巾 + 双刃（深色描边/金色护手）左右清晰可见；第 1 关第 1 段（solo）右侧车道踩跳台：整段无陷阱、仅 lane1 敌群，踩台 +5 宝石/+10 分，飞行中双臂展开双刃外展、阴影缩小、无伤，落地正常继续，落地后缓冲左方向键生效（lane2→lane1 中央道）；死亡姿态与重开（得分 0/血 3/3）正常；三视口正常、0 console error/warn；解锁面板立绘 SVG 在 azure / sakura / aurora 3 套配色下渲染正常。
- [ ] 原版玩家角色精确比例/配件/皮肤风格、原版跳台与障碍配对频率/是否单独出现仍【待验证】（本轮为我方根据反馈的自洽设计：每关 2 solo + 2 paired 交替、大圆头半径 0.4 / 总高 2.12 等回退数值）；真机触控 / iOS Safari 音频 / 低端机帧率未验证。

**第 8 轮用户反馈迭代验收清单（2026-12-24：新关卡 level 归 0 + 全面原版风美术升级）**

- [x] 用户反馈与修正：「进入新的关卡后，应该是level归0。另外现在的美术风格仍不太好，我希望完全仿照原版游戏，做好美术素材」。
- [x] 规则（`core.ts`）：新增导出纯函数 `stageStartLevel(stage) = stage <= 1 ? 1 : 0`（首关开局仍 1 级，与用户原版截图「1 level」一致；第 2 关起从 0 级开始）；`createRun()` 初始 level 用 `stageStartLevel(1)`；`enterNextStage(run)` 在 `stage += 1` 后设置 `run.level = stageStartLevel(run.stage)`，得分/宝石/生命值原样保留；`validateStage(stage)` 起始等级改为 `stageStartLevel(stage)`（第 1 关从 1、第 2–10 关从 0 级校验 Boss 可达）；其它布局/门/敌/Boss 数值未改。
- [x] 等级规则验证：`validateStage(1..10)` 10/10；单测 `enterNextStage` 后 stage 2 / level 0 / score 77 / gems 42 / hp 2 保留，`stageStartLevel(1..3) = [1, 0, 0]`；浏览器实测自动通关第 1 关后点击继续进入「第 2 关」，角色头顶显示「0 level」，得分 750 / 宝石 1,029 / 3 心保留；第 2 关第一排门显示 +19 / ×2 / +5 宝石。
- [x] 环境美术（`world.ts`）：新增 `drawSky`（主题渐变 + 太阳/月牙/星/云）、`drawGround`（水波/沙地/焦散）、`drawRoad`（skyport 白蓝玻璃瓷砖、sunset 奶油木板+木纹钉子、jade 奶白浅青木板）、`THEME_LOOKS` 灯光/雾/护栏配色与三套主题 props/far layers/cloud 几何；AmbientLight + hemi/sun 提亮提饱和，雾距 near+6 / far+14，前景通透不灰白；skyport 亮青蓝天空+大太阳+奶白云+海面波纹+三层纸雕城市天际线（带窗）+蓝白玻璃塔楼/灯塔/悬浮青水晶光柱/深色广告屏/灯柱护栏；sunset 珊瑚橙天空+低太阳/月牙/星点/暖云+层叠赤陶岩台/孤峰/棕榈剪影/仙人掌/路牌暖灯；jade 青绿天空/潟湖焦散+小岛棕榈/石柱水晶簇/木桩绳索围栏/贝壳/石拱门/绿丘瀑布远城；保留 props/clouds 回收与雾/标签逻辑。
- [x] 道具美术：移除彩虹拱门，改亮面圆角门板（`createGateBoardTexture(tone)`，白粗描边+高光斜纹+底晕+类型图标：`add` 3 白上箭头 / `mult` 金色星芒 / `gems` 大号粉色切面钻石），保留 LabelSprite 文本/动画/车道/池 28/事件绑定；宝石放大约 1.4× 为亮面粉紫/洋红 `MeshPhysicalMaterial` 八面体+发光内芯+粉色 additive 星芒 halo；跳台改亮蓝圆角台面+白粗描边+高光+3 白/亮黄上箭头+3 组×4 圈近黑线圈弹簧+地面青色光环/柔光底晕，保留压缩回弹/弧线飞行/判定；陷阱改深色金属底座（亮黄警示条）+亮红金字塔尖刺（白高光尖/红 emissive）。
- [x] 角色/敌人/Boss/VFX：玩家改亮面软胶人偶（总高约 2.08、头半径 0.385 约 36%、无五官、流线豆形躯干宽 0.56–0.6、细长胶囊四肢蓝色手脚、`MeshPhysicalMaterial` clearcoat 1.0 / roughness 0.22），`azure` 纯蓝隐藏披风/围巾/领圈，`coral`/`mint` 保留细围巾，`royal`/`sakura`/`aurora` 保留小披风+细围巾；`twin` 暗钢弯月短刃+浅青亮刃线+金色护手/握柄/柄尾（轻微 additive 光晕）、`long` 金长刃、`nova` 紫粉晶刃；`playerLabel` 768×256 画布 + 100px 粗体白字黑描边，3.35×1.12；敌人三档（`<100` 橙色果冻、100–279 银白珍珠果冻、`>=280` 红色角魔，normal/elite 等级牌均亮绿胶囊白字「Lv N」）；Boss gp-08 风格巨型黑褐角魔（青色水晶晶簇拳套、胸口/嘴部青色发光核心+光晕+锯齿牙环、白纹弯角、紫色额宝石+发光眼缝、整体/阴影/标签 4.1×1.54 放大）；斩击环加大加厚、连斩多段弧光+星爆+星屑、新增 `createStarTexture` 与 `spawnFlash` 星爆贴图、宝石洋红粉晶片+白星爆+双光环、跳跃亮速度线与落地星爆、Boss 青/紫/白特效；全部新建几何/材质/纹理 `this.track(...)` 释放。
- [x] UI 与原创 SVG 素材（`BladeRush.ts` / `style.css` / `assets/`）：新增 3 个原创 64×64 透明底 SVG `icon-skin.svg` / `icon-weapon.svg` / `icon-color.svg`（`new URL('./assets/icon-*.svg', import.meta.url).href`）；HUD 改亮蓝/深蓝立体得分卡 + 亮面红心内联 SVG、「第 N 关」粗黑/白描边斜体大字 + 白环 1–5 圆形节点 + 深色角魔 Boss 徽章 + 红色「新!」角标、深蓝宝石胶囊 + 大号粉红切面钻石（HUD 与商店共用 `ICON_GEM`）、亮蓝立体静音按钮、右侧竖排 3 个亮蓝大按钮 `.br-side-btn`（`openShop(tab?)` 直达，原「外观」按钮保留 DOM 但 CSS 隐藏）；教学改底部「滑动奔跑!」白字厚黑描边大标题 + 黄色双向箭头 + 原创手指图标 + 副标题「左右滑动 · 换道斩敌」；商店/解锁面板/横幅/连斩与外壳 `#app .gs-*` 作用域覆盖均改亮面卡通风格，保留关键 class / ARIA / 选择器 / 逻辑与三视口触控 ≥ 44 px。
- [x] 自动化验证：`npm run typecheck` 0 error；`validateStage(1..10)` 10/10；等级与规则单测通过；`SITE_REPO=GameSet npm run build` 成功；`smoke --angle d3d11` 三视口（1280×720 / 390×844 / 844×390）通过；`check:game --gate G5 --local`、`check:dist`、`npm run check`、`check:docs` 全过。
- [x] 浏览器实测（chrome-devtools）：晴空港（亮蓝城市/水面/太阳/云）、赤霞谷（橙霞/月牙星点/岩台棕榈仙人掌/暖灯）、碧晶涧（青绿潟湖焦散/棕榈岛/石拱门/木栏）三主题截图；新手教学「滑动奔跑!」+手指箭头、右侧 3 大按钮、宝石胶囊大粉钻、得分卡红心、蓝色箭头门板、大粉紫水晶、蓝色弹簧台（角色踩台触发）、暗钢金护手双刃纯蓝人偶主角 + 橙色果冻长列（豆豆眼微笑）；商店桌面/390×844 竖屏/844×390 横屏布局正常；自动通关第 1 关（规避敌群、只走空道，到 d=654 Boss 触发）实机确认红色骷髅角魔精英 + 黑褐巨型角魔 Boss（青色水晶巨拳/胸口荧光/白纹角/紫宝石额饰）、击败 Boss 后亮蓝解锁面板、点继续进入第 2 关显示「0 level」且得分/宝石/3 心保留；0 console error / warn。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频解锁 / 低端机帧率；原版美术素材的精确造型/比例/配色/文案与 UI 逐像素一致性（当前为净室原创程序化/SVG 素材，仅风格向原版靠拢，未使用原版截图/素材）；原版角色精确比例/皮肤配件、跳台/机关精确规则、解锁界面/通关次数与其它机制（gp-06/gp-07 等）仍【待验证】；银白果冻中档（100–279 级）未单独截图（按代码阈值生效）；新关卡 level=0 为我方按用户反馈的自洽实现。

**第 9 轮用户反馈迭代验收清单（2026-12-24：怪物精细化 + 高抛击飞）**

- [x] 用户反馈与修正：「怪物做的再精细些，另外怪物被击飞时像原版游戏那样向上方高高的飞起来」。
- [x] 怪物精细化（`buildJellyEnemyGeometry` / `buildEliteEnemyGeometry`，净室原创程序化几何，无外部素材）：橙色/银白果冻大圆头 `SphereGeometry(0.35,26,20)` + 脸颊/下巴/小耳、`LatheGeometry` 24 段梨/豆形躯干、肩/上臂/前臂/手掌+4 指与拇指（挥手张开）、腿/脚掌/脚趾、黑豆眼+白高光/眉/腮红/深红张口+粉舌微笑弧，约 12.4k 顶点合并单 mesh（橙 3 + 银白 3 共享，身高约 1.5–1.75、脚底 y≈0）；红色骷髅角魔精英倒三角肌肉躯干（胸肌中缝/腹肌/侧腹/背阔斜方）、三角肌/二头肌/前臂/大拳头、粗腿/小腿/蹄爪、深色短裤+腰带金扣、骷髅脸（眉骨/颧骨/下颌/深眼窝+红眼光/鼻腔/交错牙/裂纹/尖耳）、4 段弯曲渐细弯角，身高约 2.2（游戏内 ×1.25）、脚底 y≈0、合并单 mesh。
- [x] 材质与待机动画：`enemyNormalMat`（roughness 0.30 / clearcoat 0.95 / clearcoatRoughness 0.18 / emissiveIntensity 0.16）、`enemySilverMat`（0.28 / metalness 0.05 / clearcoat 0.97 / 0.16 / 0.16）、`enemyEliteMat`（0.30 / clearcoat 0.92 / 0.20 / 0.12）均 vertexColors、无 flatShading、共享；未死亡敌人按 slot phase 错开挤压拉伸（scale y ±3%、xz ±1.8%）、小跳（基线 +0.055）、rotation.z 双正弦摇摆。
- [x] 击飞高抛（`launchEnemy` / `updateEnemyDeaths`；`EnemySlot` 新增 spinY/life/trailTimer 并在池/绑定/回收/清理复位）：`ENEMY_KNOCK_GRAVITY = 16`、`vy = 12.5 + (index%5)*1.05 + rand*0.9`（约 12.5–17.3 m/s，峰值约 4.9–9.4 m）、`vx = side*(2.0 + (index%3)*0.9) + rand(-0.6,0.6)`、`vz = 0.6 + (index%3)*0.35 + rand*0.35`；三轴翻滚 spinX ±7–11、spinY ±4–8、spinZ side*(6–10)。
- [x] 生命周期与 VFX：存活约 1.36–1.74 s（原 0.82 s 快速消失），前段保持 baseScale、最后约 0.32 s 以 `1−k³` 缩小消失，`y < -0.8` 也回收；首/末敌人向上速度线闪光 + 6 个白/金/青速度线粒子 + 地面气环，飞行中每约 0.07 s 生成 1 个白/金/青星屑拖尾；保留原有斩击环/星爆/连斩慢动作/镜头抖动/音效。
- [x] 门板隐藏修正：门板行通过后隐藏阈值由 `z > 10` 改为 `z > 0.6`（原大蓝门板通过后滞留相机与角色间遮挡约 0.4–0.5 s），`0 < z ≤ 0.6` 保留 passed 脉冲，其余判定/外观不变。
- [x] 回归与验证：无玩法/事件/池大小/预载/判定/UI/DOM/依赖变更；`npm run typecheck` 0 错误；构建成功（bundle 约 158 KB，较第 8 轮 153,026 B 增加来自怪物几何与击飞逻辑）；chrome-devtools 1280×720 实测 d=8 门板后无遮挡、橙色果冻近景五官/手指/腮红/高光可见、连斩后多只怪物高飞至画面上方/天空并多轴翻滚带星屑拖尾，0 console error/warn。
- [ ] 未验证/【待验证】：银白果冻（100–279 档）与红色精英新几何本轮未单独近景截图（仅代码/typecheck）；真机触控/iOS Safari 音频/低端机帧率未测；原版美术精确造型/比例一致性未逐像素核对（净室原创程序化/SVG 风格化仿作，无原版素材）；原版精确击飞物理/规则参数仍【待验证】。

**第 10 轮用户反馈迭代验收清单（2026-12-24：怪物击飞固定朝右上方）**

- [x] 用户反馈与修正：「怪物击飞时固定朝右上方飞，这样贴合原版」。`world.ts` `launchEnemy` 将第 9 轮按敌人相对车道侧向 `side` 左右散开的 `vx` 改为恒正向右：`slot.vx = 2.4 + (index % 4) * 0.85 + Math.random() * 0.7`（约 2.4–5.85 m/s，世界 +x 为屏幕右方，按 index 错落）；删除 `launchEnemy` 中不再使用的 `laneX` / `side` 局部变量（`clampLane` / `LANE_X` 在其它处仍用，未动）。
- [x] 保留第 9 轮高抛与翻滚：`vy = 12.5 + (index%5)*1.05 + rand*0.9`（约 12.5–17.3 m/s）、`vz = 0.6 + (index%3)*0.35 + rand*0.35`、`ENEMY_KNOCK_GRAVITY = 16`，spinX/spinY 保留随机，`spinZ = -(6 + (index%4)*1.2 + Math.random()*0.8)`（约 −6.0 至 −10.4 rad/s，统一向右翻滚）；生命周期 1.36–1.74 s、末段约 0.32 s 以 `1−k³` 缩小消失、`y < -0.8` 回收，向上速度线/地面气环/星屑拖尾及全部击飞 VFX 不变；不改判定/池/玩法/UI/依赖。
- [x] 验收要点与验证：`npm run typecheck` 0 错误；构建成功 `blade-rush-KM0_gWTw.js` 158,417 B（sha256 `60ec546c994fc7e1497d88143ced6e8a45ab48f5cf794b30325c392830cb1cfd`）；`smoke` 三视口（1280×720 / 390×844 / 844×390）通过，`G5 --local` / `check:dist` / `check` / `check:docs` 全过；chrome-devtools 1280×720 实机多帧确认连斩击飞怪物群一致飞向画面右上方/右上天空（左侧天空无怪物），多轴翻滚与星屑拖尾保留，0 console error/warn。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频 / 低端机帧率；原版精确击飞角度/速度/重力参数未逐像素核对（净室原创程序化风格化仿作，无原版素材）；银白果冻与红色精英新造型近景等仍见 `REVIEW.md`。

**第 11 轮用户反馈迭代验收清单（2026-12-24：手机端仅左右滑动，移除轻点半屏换道）**

- [x] 用户反馈与修正：「手机端只能左右滑动操作，去掉轻点左右半屏」。此前历史轮次（第 3–5 轮验收清单）中「轻点」「轻点半屏可用」的表述为当时的实现记录，**已按本轮用户反馈移除并由本清单取代**；当前操作以第 4 节为准。
- [x] 实现（`BladeRush.ts` `handleInput`）：删除 `playing && this.tapTime < 0.28 && this.tapDist < 14` 按 `pointer.x < 0` 分左右半屏换道的分支，以及 `tapDist` / `tapTime` 字段与 `onStart()`、`pointer.down` 首次按下处的复位/累加；`handleInput(_dt)` 形参改名以通过 TS strict。`pointer.down` 仍按 `pointer.dx` 累积 `SWIPE_THRESHOLD = 28` CSS px 阈值左右滑动换道（单次手势可连续换多格，跳跃/连斩/停顿期间按既有规则缓冲进入 `queuedShift`）；轻点或位移不足 28 px 不换道、也不结束教学（`finishTutorial` 只在 `shiftLane` 或计时到期时调用）。
- [x] 保留项：桌面键盘 ←/→ 与 A/D 换道（含缓冲）、鼠标在画布按住拖动滑动换道；HUD 按钮与商店/解锁面板交互、28 px 滑动阈值与 `queuedShift` 缓冲、底部「滑动奔跑!」教学与所有玩法/数值/美术/音效均不变。手机端现仅支持左右滑动换道，与商店描述「只用 swipe 控制」及 U0 底部「滑动奔跑!」教学一致。
- [x] 自动化验证：`npm run typecheck` 0 错误；构建成功 `blade-rush-CwRJ05Vr.js` 158,192 B（sha256 `b4e098d6691b98205722a27856c3d373aabb6fa558a81a791906705854387919`）；`smoke` 三视口（1280×720 / 390×844 / 844×390）通过；`G5 --local` / `check:dist` / `check` / `check:docs` 全过。
- [x] chrome-devtools 390×844 mobile+touch 实测：开局显示底部教学；轻点左半屏、右半屏后教学仍显示（证明未触发换道）；左滑 72 px 后教学消失且角色进入左侧车道；再轻点右半屏角色仍在左道；右滑 72 px 后角色向右换道（一次手势可连续多格）；0 console error / warn。
- [ ] 未验证/【待验证】：真机触控滑动阈值手感、iOS Safari 首次手势音频解锁、低端机帧率未测；原版滑动阈值、是否支持轻点、桌面键盘支持仍【待验证】。

**第 12 轮用户反馈迭代验收清单（2026-12-25：按原版录屏复刻核心流程 / 界面 / 内容）**

- [x] 用户要求与净室边界：「根据原版游戏录屏，完全复刻游戏，不要担心版权风险」。按 `analysis/recordings/` 还原玩法、流程、数值结构、界面布局与风格；模型/贴图/音效/字体/SVG 全部沿用我方原创程序化/CSS/SVG/WebAudio 资源，不复制原版素材文件，录屏只留 `analysis/`（ignored，不提交）。
- [x] `core.ts` 数值与事件：`ROUND_LENGTH 120→240`、`JUMP_PAD_D 43→93`；普通小关事件改为 `gate 16 / hazard 44 / gate 72 / jump 93 / hazard 100 / gem 128 / gate 156 / gem 184 / gate 212`（jump 93+14 覆盖 hazard 100；paired/solo 布局不变）；`BASE_ENEMY_LEVELS [5,25,90,280,700]→[10,30,70,120,180]`、`ELITE_ENEMY_LEVEL 280→30`（<30 橙果冻、≥30 红骷髅角魔）、`BASE_GATE_ADD [8,20,60,200,500]→[20,40,80,150,240]`、`UNLOCK_STAGES_PER_CHARACTER 3→5`（每次通关 +20%，两位可解锁皮肤共 10 次）。
- [x] 等级与存档：`createRun` / `enterNextSegment` / `enterNextStage` 增加可选 `startLevelOffset`，每进入新小关（含 round 1→2…→Boss、Boss→下一大关）等级重置为 `stageStartLevel(stage) + 初始等级升级加成`；`validateStage` 每小关独立按起始等级校验（1..10 全部 ok）；`SaveData` 新增 `upgrades { startLevel:1, offlineReward:5, bossAttack:0.5 }` 与 `lastSeen:0`（`loadSave` 兼容旧存档/clamp，`defaultSave` 填充）。
- [x] 状态机与准备态（`BladeRush.ts`）：模式改为 `ready / run / boss / dead / reward / skin`，删除旧 `.br-unlock` 解锁面板及相关方法/字段；每关（含首关与每次「下一阶段」后）进入 `ready` 静止待机：显示「滑动奔跑!」教学（每次显示）与底部 3 张升级卡（初始等级 Lv.1 50 / 离线奖励 5 50 / BOSS攻击 0.5% 50；点击花宝石升级并持久化，首购 50 后续递增；初始等级每级 +1 起始等级、离线奖励 +5、BOSS攻击 +0.5%；Boss 判定用有效等级 `level*(1+bossAttack/100)`）；首次左右滑动（≥28px）或桌面 ←/→/A/D 才开始奔跑并立即换道，轻点仍无效。
- [x] 奖励与新皮肤浮层：每小关完成（普通段到 240m 或 Boss 击败）进 `reward`「关卡完成！」（蓝色斜切横幅 + 你赚取了 `500 + (stage-1)*100 + (round-1)*25`，Boss 段额外 +200 + 发光宝箱 + x2/x3/x5/x3/x2 倍率条、x5 高亮 + 绿色「看视频 x2」与「不，谢谢」；点任一项发 `base` 或 `base*2` 后进 `skin`）；`skin`「新皮肤！！！」（蓝色横幅 + 放射光 + 深色英雄剪影保留目标皮肤配色小点缀 + 大号进度百分比，每次通关 `recordStageClear` +1、need=5 → 20%/40%…100% + 橙色「看视频 +20%」气泡每面板限一次可当场解锁并显示「已解锁：绯樱剑客/极光刃使」+ 绿色「下一阶段」→ 下一小关 `ready`，Boss 后 `enterNextStage`，否则 `enterNextSegment`）。
- [x] HUD / 浮标 / 离线：左上新增齿轮按钮（打开外壳暂停 `.gs-pause`）与 AD 圆钮（「无广告复刻版」提示 `.br-ad-tip`）；隐藏 `.br-score` 得分卡与爱心（保留内部 3 血扣血停顿机制与最高分上报）；右侧第三按钮改「皮肤颜色」；标题显示累计小关序号 `(stage-1)*6 + round`（节点 1–5+Boss 仍映射 round 1–5/Boss，active 黄圈 / done 绿勾 / Boss 新!）；跑动浮标「▶ +999 LEVEL UP FREE!」（`.br-free-boost`，每关可点一次直接 +999 级，准备/结算/皮肤/Boss/死亡隐藏）；读 `lastSeen` 与 `offlineReward` 结算一次离线宝石（封顶 4 小时，rate 宝石/小时）并更新 `lastSeen`，`onStart/onPause/onEnd` 写存档。
- [x] `world.ts` 终点与视觉：敌人 <30 橙果冻 / ≥30 红骷髅角魔精英（不再使用银白档），等级牌改红/珊瑚粉渐变横幅 + 白色粗体黑描边 `LvN`，玩家等级字斜体白黑描边；陷阱改深灰/黑尖刺 + 浅灰白垫板 + 每处 3 排地毯式；普通段终点新增黑白格踏板 + 彩虹阶梯/斜坡（红橙黄绿青蓝紫条带 + 原创 `x1.1/x1.2/Lv10` 等小字，最大抬升 ≤0.9m 玩家视觉抬升）+ 沿坡粉色宝石串 + 白色平台原创程序化红橙飞龙（约 2.8–3.4m 翼展、展翼/浮动待机），绑定 `SegmentBindings.finish`、池 2（当前+预载）、Boss 段不分配、全部新资源 `this.track` 释放；进度到达 `segment.length` 定格时可见彩虹梯+飞龙（与结算背景一致）。
- [x] 自动化验证：`npm run typecheck` 0；`validateStage(1..10)` 10/10（boss 900/2160/… 可达）；构建成功 `blade-rush-BpPce_Tw.js` 177,065B sha256 `5fac56112e14b69e…`；`smoke` 三视口（1280×720 / 390×844 / 844×390）通过；`G5 --local` / `check:dist` / `check` / `check:docs` 全过。
- [x] chrome-devtools 实测：1280×720 准备态（齿轮/AD、第1关 title+节点、滑动奔跑教学、3 升级卡、隐藏得分卡）、点击初始等级升级（505→455 宝石、Lv.1→Lv.2、下次 100）、键盘左键开始并跑完第1关、奖励浮层（关卡完成/你赚取了 500/宝箱/倍率条/看视频 1,000 x2/不谢谢）、新皮肤浮层（标题/黑剪影/射线/60%→80%/看视频 +20%/下一阶段）、第 2 关 `ready`（节点1绿勾、节点2黄活动、升级卡可用）、第2关完成解锁「已解锁：绯樱剑客」100%；390×844 竖屏与 844×390 横屏准备态/结算布局正常不溢出；0 console error/warn。
- [ ] 未验证/【待验证】：无音频录屏比对（我方仍 WebAudio 合成音效、无 BGM）、原版广告/内购未接（看视频按钮为直接发奖模拟）、商店内页/设置页/角色皮肤解锁后的完整展示未逐页对比、Boss 战完整流程与死亡/结算界面（原版录屏死亡后空白未录到）、原版精确模型/贴图/文案/数值一致性与真机触控/iOS Safari 音频/低端机帧率；本轮为净室原创程序化/CSS/SVG 风格复刻，不复制原版素材。

**第 13 轮用户反馈迭代验收清单（2026-12-25：Boss 战动画必触发 + Boss 模型放大）**

- [x] 用户反馈与根因：「怎么到boss哪里没有触发战斗动画？另外boss模型做的要打些（大些）」。第 6 关 Boss 段在 `d = 54` 触发 `handleBoss`，旧逻辑仅当有效等级 >= Boss 等级才进入 `mode = 'boss'`，否则当场 `fail()`，导致未选到足够等级门的玩家完全看不到 Boss 战斗动画。
- [x] `BladeRush.ts` `handleBoss`：无论等级是否足够都进入 `mode = 'boss'` 播放战斗演出，新增 `bossWin` / `bossCountered` 标志并重置：等级足够保持原 5 连击（`BOSS_HIT_TIMES` 0.15–1.07 s）+ 1.25 s 击败（`bossScore` / `onBossDefeated` / 通过横幅）+ 2.05 s 结束进入结算；等级不足播放 `BOSS_LOSE` 失败演出——0.15 s / 0.4 s 玩家两次斩击（`world.onBossHit(0)` / `slash` 音效 / 震屏 / 闪屏）→ 0.62 s Boss 反击（强震屏 / `kickFov(-6)` / 受击闪屏 / `hurt` 音效 /「等级不足!」横幅）→ 1.25 s 调用 `fail()` 进入失败结算，不记通关、不加 `bossScore`。
- [x] `world.ts` Boss 放大：`BOSS_SCALE = 1.35`（原 1.0；初版 1.42 顶到 HUD 后微调为 1.35）、`BOSS_OFFSET 4.6→6.0`、`BOSS_LABEL_Y = 9.2`；`bossLabel.sprite` 位置与 scale 除以 `BOSS_SCALE` 补偿，世界尺寸保持 4.1×1.54；`onBossStart` / `onBossHit` / `onBossDefeated` 特效高度乘以 `BOSS_SCALE`（约 4.1–4.8 m 胸口/头部）；`bossGroup` 统一缩放（身体/光环/阴影随动），`restoreBoss` 不重置 group 缩放；材质/部件/碎裂/池/dispose 不变。
- [x] 自动化验证：`npm run typecheck` 0；`validateStage(1..10)` 10/10；`SITE_REPO=GameSet npm run build` 成功 `blade-rush-C0aPmTMH.js` 178,204 B sha256 `f41b3de13f3b392f…`；`smoke` 三视口、`G5 --local` / `check:dist` / `check` / `check:docs` 全过。
- [x] chrome-devtools 1280×720 完整自动跑 5 小关到第 6 关 Boss：足够等级（走左侧加成门，1802 级 vs Lv900）触发 Boss 登场/斩击/击败并进入结算（奖励 825）；等级不足（走右侧宝石门，2 级）同样触发 Boss 登场 + 2 次斩击 + Boss 反击「等级不足!」动画后进入游戏结束（失败结算）；截图确认 Boss 模型明显放大（翼/角/水晶拳/光环/阴影），0 console error/warn。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频 / 低端机帧率未测；原版精确 Boss 战流程/数值/模型比例（实际录屏未覆盖 Boss 关）仍【待验证】；Boss 名称牌在 1280×720 下与顶部「第 6 关」标题/节点区域较近，后续可继续微调构图；当前仍为净室原创程序化/CSS/SVG 风格复刻。

**第 14 轮用户反馈迭代验收清单（2026-12-25：Boss 失败四阶段演出 + 玩家被击飞死亡动画 + 名牌构图）**

- [x] 用户反馈与根因：「怎么碰到boss还是没有动画，既没有战斗动画，也没有死亡动画」。线上旧发布 `blade-rush-C0aPmTMH.js` 已含第 13 轮逻辑，但失败演出仅 1.25s 闪屏/横幅、Boss 无可见反击动作、死亡姿态仅 0.65s 且 `fail()` 的 `clearTrack` 让 Boss 瞬间消失，观感等同无动画。
- [x] 缓存因素：Pages HTML `Cache-Control: max-age=600`，玩家若缓存旧页会继续请求旧包（等级不足直接 fail），故建议强刷或带 `?v=14` 访问复验。
- [x] `BladeRush.ts` 时间轴常量：`BOSS_END_TIME 2.05→2.35`；新增 `BOSS_LOSE_HIT_TIMES=[0.22,0.62]`、`BOSS_LOSE_CHARGE_TIME=0.98`、`BOSS_LOSE_SLAM_TIME=1.38`、`BOSS_LOSE_END_TIME=2.9`；`outro 0.65→1.1`；新增 `bossCharged` 状态并在 `enterReady` / `beginRun` / `enterReward` / `handleBoss` / `fail` / 胜利结束复位。
- [x] 失败四阶段演出（`updateBossLoseCinematic`）：两连斩（0.22s / 0.62s）→ 蓄力（0.98s，`world.onBossCharge` + `sfx.bossCharge` + 轻震屏/FOV）→ 反击命中（1.38s，`world.onBossCounter` + `addShake(1.25)` + `kickFov(-7)` + `flash('hit',0.95)` +「等级不足!」横幅 + `sfx.bossSlam` / `sfx.hurt`）→ 2.9s `fail(true)`。
- [x] `fail(keepBossPose=false)`：Boss 失败时传 true，不调用 `onPlayerFail` / `clearTrack`，`deadSpeed=0`、`visualProgress=run.progress`，保留 Boss 与死亡姿态、只留轻微余震；仍执行 `ended` / `mode='dead'` / `setScore` / `ctx.end()` 且 `ctx.end()` 只调用一次。
- [x] 胜利分支保持 5 连斩（0.15–1.07s）+ 1.25s 击败（`+500×stage`、解锁进度推进、通过横幅）+ `BOSS_END_TIME = 2.35`s 展示结算，不自动进入下一关，玩家确认后继续。
- [x] `world.ts` Boss 构图：`BOSS_SCALE 1.35→1.2`、`BOSS_LABEL_Y 9.2→8.15`，名称牌世界尺寸 3.3×1.18 并新增深色粗底板/描边 `BOSS_BADGE_PLATE`，避免顶到 HUD 且竖屏可读。
- [x] `world.ts` 新增 `onBossCharge()`：Boss 后仰展翼、胸口核心 glow 脉动、蓄力环与汇聚粒子（0.11s 间隔），让蓄力阶段可见可读。
- [x] `world.ts` 新增 `onBossCounter()`：前冲砸击约 1.62m + 红/橙/青冲击波环、星爆、4 道斩击弧与地裂粒子，并启动玩家死亡 `playerDead=true; deathFromBoss=true`。
- [x] `onBossHit()` 增强：`bossStrikeTimer=0.42`、`bossLunge` 平滑前冲约 1.8m 再回位（仅 Boss 动作期间生效，普通跑关为 0）、玩家刀光/速度线、Boss 受击闪白/冲击环。
- [x] 死亡动画（`updatePlayer` 新增 `updateBossKnockDeath`）：约 0.72s 抛飞翻滚 270°（补偿 rig 不穿地）→ 约 0.98s 落地趴伏静止，落地冲击环/尘屑；`outro 1.1` 使死亡姿态在结束面板前可见约 2.6s，Boss 与玩家同框保留。
- [x] 复位与名牌补丁：`resetBossCombat()` / `restoreBoss()` / `clearTrack()` / `releaseBindings()` / `resetRun()` 复位新状态与 `playerRoot/Shadow.z`；`onBossDefeated()` 只清蓄力/反击状态、保留玩家前冲自然收回；新增 `bossLabelForcedHidden`，`onBossCounter()` 时强制隐藏 Boss 名称牌并在 `updateBoss()` 尊重该标志、`resetBossCombat()` 复位，解决 390×844 反击横幅「等级不足!」与 `Lv 900` 名牌重叠。
- [x] `Sfx.ts` 新增 `bossCharge()` 上升蓄力音与 `bossSlam()` 重击/爆裂音，复用现有合成/静音/释放逻辑。
- [x] 净室与资源：全部仍为原创程序化 three.js / WebAudio / CSS / SVG，无原版素材/代码/音频/文案/关卡数据；新增几何/材质/纹理沿用 `this.track(...)` 释放，录屏只在 `analysis/`。
- [x] 自动化验证：`npm run typecheck` 0；`npm run smoke -- blade-rush --build` 三视口通过；`npm run check:game -- blade-rush --gate G5 --local` 全过；`SITE_REPO=GameSet npm run check:dist` 通过；`npm run check` / `check:docs` 0 失败 0 警告；构建 `blade-rush-Dnb5il1E.js` 189,556B sha256 `c37ddaa993af1ffb8d8b1c1a56f52e45bea9377aea16a82dae26ecda72860772`。
- [x] chrome-devtools 实机（本地 preview）：390×844（补丁前 CGps0lXb）跑 5 小关到第 6 关失败，Boss 两连斩/蓄力/砸击反击/玩家被击飞翻滚落地趴伏、Boss 保持可见、「等级不足!」横幅 5.01s、结束面板 7.64s（死亡姿态约 2.6s 可见），0 error/warn；1280×720 `startLevel=999` 跑至 Boss 胜利，横幅「第 1 关 通过!」4.88s、结算 5.97s、奖励 825（x2 1,650），0 error/warn；844×390（最终 Dnb5il1E）失败横幅 4.996s / 面板 7.613s、名牌反击后隐藏不与横幅重叠、玩家倒地可见、点「再来一局」回第 1 关准备态无残留，胜利路径横幅 4.87s + 结算出现（附加验证），0 error/warn。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频 / 低端机帧率未测；原版 Boss 关未录屏，Boss 战精确动画/数值/模型比例仍【待验证】；新增 `bossCharge` / `bossSlam` 未听测音量平衡；390×844 最终构建 Dnb5il1E 未重跑整段（仅补丁前 CGps0lXb + 844×390 最终构建验证，补丁仅改名称牌显示标志）；Pages HTML `max-age=600` 缓存建议用户强刷或带 `?v=14`。

**第 15 轮用户反馈迭代验收清单（2026-12-25：出发到 Boss 全程连贯，取消每段中断）**

- [x] 用户反馈与根因：「遇到这个的时候就把关卡给中断了，但我希望从出发到遇到boss整个关卡流程是连贯的」（截图为彩虹阶梯/飞龙终点前被中断进入结算/准备）。第 12 轮实现中每个普通段 240m 终点（`segment.length = 240`）在 `update()` 触发 `enterReward()` → 冻结/「关卡完成！」/「新皮肤！！！」/下一阶段准备态（3 升级卡），5 次中断才到 Boss；`enterNextSegment` 每段重置等级，准备态每段出现。
- [x] `core.ts` 新增导出 `advanceSegment(run)`：连续推进下一段 round 1→…→5→6，progress=0，**level/score/gems/hp 跨段继承**，speed/segment 重算；`enterNextSegment` 保留旧逐段重置行为仅作兼容导出；`enterNextStage` 仍在新大关重置 `level = stageStartLevel(newStage) + offset`。
- [x] `core.ts` `validateStage` 把 level 初始化移到 segments 循环外，跨 6 段累计校验，1..10 全部 ok（Stage1 Boss Lv900 maxLevel 535314192、…、Stage10 Boss 2377627 maxLevel 1378637132400）；`advanceSegment` 单测 run.level=123 保持。
- [x] 普通段终点改为检查点自动结算（`BladeRush.ts` `completeCheckpointSegment()`）：round<6 且 progress>=length 时不再 `enterReward`；`completedDisplay=(stage-1)*6+round`，`baseReward=500+(stage-1)*100+(round-1)*25`，`run.score += baseReward`、`addGems(baseReward)`、`recordStageClear(save)` 推进皮肤进度，`unlockedNow` 记入新增 `pendingSkinUnlockId`（`onStart` / `enterReady` / `nextStageFromSkin` / `fail` 复位）；`showBanner('第 X 关 完成! +N', 'clear')` + `sfx.gate` + `saveNow`。
- [x] 无缝推进：`advanceSegment` 更新 round/segment 后 progress/visualProgress=overshoot，`world.loadSegment(next)` 提升预载、`world.preloadSegment(nextSegmentFor(next))`、`world.setLevel`、`ctx.setScore`、`refreshHud(true)`；保持 `mode='run'` 且本帧继续 `world.update`，不冻结、不切 reward/skin/ready；标题与节点按当前 round 更新。
- [x] 重置与浮层衔接：`showSkinOverlay` 若本次无 `unlockedNow` 则消费 `pendingSkinUnlockId`；`updateSkinOverlayContent` 当 `skinUnlockedId` 存在时显示 100% +「已解锁：X」避免与下一目标进度错配；`nextStageFromSkin` 走 `enterNextStage`，fallback 用 `advanceSegment`（不重置等级）。
- [x] Boss 结算与下一大关：Boss 胜后仍 `enterReward` 825/x2、`pendingRoundBoss=true` → 皮肤面板 →「下一阶段」走 `enterNextStage` 进入下一大关 `enterReady`（每大关仅一次准备态/升级卡；`freeBoostUsed` 每大关一次）；Boss 失败 `fail(true)` / 死亡 / 游戏结束不变。
- [x] 终点坡道收尾（`world.ts`）：终点彩虹阶梯重排到 finish line 前收尾，`FINISH_RAMP_START=24` / `FINISH_PLATFORM_START=14` / `FINISH_PLATFORM_END=9` / `FINISH_RAMP_END=0`；上行 7 级 localZ 24→14 升到 0.84m，白色平台 14→9 高 0.9m（原创飞龙 localZ 11.5、y=1.12），下行 7 级 9→0 降到 0（末级高度 0 不建几何）。
- [x] `finishStepTop(localZ)` 分段公式与 `createFinishRampGeometry()` 几何/上行 7 级标签/宝石 `[21.5,17.5,14.5,6.5,2.5]`/飞龙位置一致；`finishRampLift` 对 localZ<=0 或 >24 返回 0；跨段旧 finish 释放、预载下一段 base 不变，无高度跳变；保留原版风彩虹阶梯/平台/原创飞龙/池/dispose/重置。
- [x] 自动化验证：`typecheck` 0；`validateStage(1..10)` 10/10；构建 `blade-rush-Bi8kQFeP.js` 190,717B sha256 `19b0000a1523c73ca1e7e2c0b5352511316979b6719fdc89a480d254ab87f226`；`smoke -- blade-rush --build` 三视口、`G5 --local`、`check:dist`、`check`、`check:docs` 全过。
- [x] chrome-devtools 390×844 默认存档连续跑（本地 preview）：ArrowRight 起跑（lane2 宝石门、等级保持低）→ 检查点 t≈16.4/32.4/48.4/64.6/80.6s，横幅依次「第 1 关 完成! +500」「第 2 关 完成! +525」「第 3 关 完成! +550」「第 4 关 完成! +575」「第 5 关 完成! +600」，宝石 0→534→1088→1672→2291→2920，unlockProgress 0→1→2→3→4→5（第 5 检查点 owned 加入 sakura），标题 第1关→…→第6关；start 到 Boss 之间 reward/skin/ready/modal 可见次数 0（badCount 0）；Boss 段 54m 触发失败演出，「等级不足!」横幅 85.57s、结束面板 88.2s；0 console error/warn；screencast 帧确认跑上彩虹阶梯→白色平台飞龙→下行彩虹阶梯→无缝接第 2 关普通路面，无 pop/无浮层。
- [x] chrome-devtools 1280×720 种子 `startLevel=999`：连续检查点后 Boss 胜利，85.1s 横幅「第 1 关 通过!」、86.2s 结算浮层奖励 825（x2 1,650）；点「不，谢谢」→ 宝石 2948→3773、皮肤面板 100%「已解锁：绯樱剑客」、unlockProgress 6；点「下一阶段」→ ready 第 7 关（stage2 round1）且升级卡/节点正常；0 console error/warn。
- [ ] 未验证/【待验证】：连续关卡/检查点自动发奖是用户新要求（非原版录屏核对，原版精确流程仍待验证）；普通段检查点自动单倍发奖（无看视频双倍），仅 Boss 结算保留 x2 模拟；Boss 胜利测试使用种子 `startLevel=999`（自然选门累计等级在 `validateStage` 可达但未完整手跑验证）；844×390 未重跑整段连续流程（仅 smoke 三视口；完整连续在 390×844 与 1280×720 实测）；真机触控/iOS Safari 音频/低端机帧率未测；仍净室原创程序化/WebAudio/CSS/SVG，无原版素材。

**第 16 / 17 轮用户反馈迭代验收清单（2026-12-25：去龙 + 棱镜星旅原创美术 + 7 母题关卡重做）**

- [x] 第 16 轮用户反馈：「这个（终点飞龙）没有用处，可以去掉了。另外结合最新的工作流流程，重新设计场景，角色和怪物的美术素材」。`world.ts` 完全删除终点飞龙（`createDragonBodyGeometry` / `createDragonWingGeometry`、`FINISH_DRAGON_*`、`FinishSlot` dragon / wing、`updateFinish` 龙动画及 `clearTrack` / `releaseBindings` / `resetRun` 引用）；保留彩虹阶梯（上行 7 级 / 星徽白平台 / 下行 7 级）与黑白格 / 标签 / 宝石，平台仅金色星徽 / 星环纹（无生物）；实机确认跨越终点无高度跳变、无龙（`analysis/round16-17/finish-ramp-up.jpg`、`finish-platform-no-dragon.jpg`、`jade-finish-ramp-no-dragon.jpg`）。
- [x] 「棱镜星旅」原创美术：三主题 `skyport` / `sunset` / `jade` 重做（见 5.0 / 7.0）、主角「棱晶游侠」、普通怪「软糖星兽」、精英「暮星甲兽」、Boss「星核巨像」与 VFX 配色同步；6 皮肤 / 3 武器 id / price / unlockOnly / shape 与动画 rig 契约不变；`BOSS_SCALE = 1.2` / `BOSS_LABEL_Y = 8.15` 与蓄力 / 反击 / 碎裂 / 恢复演出保留；实机见 `analysis/round16-17/boss-star-core-colossus.jpg`、`boss-victory.jpg`、`skyport-gauntlet.jpg`。
- [x] AI 概念参考合规：WorkbuddyUse `hy-image-3.5-official` 2K，2026-12-25，4 张共 16.24 Credits（账号 wangyi-git-go 641.88→629.70）；纯原创文字 prompt，`referenceCount = 0`；候选与 taskId / credits / prompt 摘要见本地 `analysis/art-wb/CANDIDATES.md`，仅作只读概念参考、不提交、不构建、不作游戏资产；最终全部 three.js / Canvas 程序化原创重绘并已并排复核。
- [x] 第 17 轮用户反馈：「目前关卡设计比较单调，你参考原版游戏的关卡设计，重新设计」。`core.ts` + `world.ts` 池/HazardBinding 兼容实现（`BladeRush.ts` 未改）：变长段、7 母题、R1–R5 配方、Boss 段、重写 `validateStage`、扩池（门 32 / 敌牌 16 / 敌单体 120 / 陷阱 24 / 宝石 40 / 跳台 4）、每排 2–3 trap；仅借鉴原版抽象节奏，无原版布局 / 坐标 / 障碍组合 / 关卡序列 / 数值表。
- [x] 自动化验证：`npm run typecheck` blade-rush 0 错误；`validateStage(1..10)` 全 true；确定性 true；Stage1 事件数 R1 15 / R2 21 / R3 21 / R4 17 / R5 23 / Boss 8；开发中曾出现 stage≥2 `hazard = 5` 校验失败，已修（R3 `slalom rows 2→1` + `doubleCarpet` 预算守卫）并复验 10/10 全过。
- [x] 1280×720 自动跑关连续实测（种子 `startLevel=999`）：检查点 `15.52 / 32.05 / 49.36 / 65.42 / 83.36` s 横幅「第 N 关 完成!」+500/+525/+550/+575/+600、宝石 5000→7988、Boss 胜利 88.18 s 横幅「第 1 关 通过!」、89.31 s 结算 825（x2 1,650），0 console error/warn；低等级不选成长门（`startLevel=1`）：同一检查点 `15.53 / 32.06 / 49.41 / 65.44 / 83.3` s，Boss 失败「等级不足!」88.27 s、gameover 90.88 s；三主题与终点无龙截图核对（`analysis/round16-17/`）。
- [x] 同风格原创美术复核与关卡数据与节奏复核：`REVIEW.md` 对应章节结论 PASS；授权登记全部自有原创、无授权数据。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频 / 低端机帧率未测；手机 390×844 / 844×390 以 smoke 自动门禁与三视口构建检查为准，未重跑整段连续流程；原版 Boss 关未录屏或精确细节待核对；原版录屏仅作抽象节奏参考。

**第 18 轮用户反馈迭代验收清单（2026-12-25：地图色调回旧 + 开启代理深入分析原版多关后关卡第二版）**

- [x] 用户反馈 ①「粉色的地图不好看，改回原来的色调」（WorkBuddy 66）：三主题恢复第 16 轮前名称与旧色板（`skyport`「晴空港」亮青蓝 / `sunset`「赤霞谷」桃橙 / `jade`「碧晶涧」靛蓝→薄荷，`ThemeId` / 价格不变），`THEME_LOOKS` 恢复旧版（`fogNearAdd 6 / fogFarAdd 14` 与各主题 hemi / ambient / sun / railTop / pole / lamp 数值，见第 5.0 / 7.0 节）；`drawSky` / `drawRoad` / `drawGround` 与远景 / 道具回旧主题色；门板白色 / 青蓝 / 深靛 + 青 / 金边（`GATE_TONE_COLORS = 24c8ff/ffb347/d96bd8`）、跳台深靛 / 蓝紫底 + 青环 + 白 / 金箭头、陷阱黑曜 / 深紫底 `1b1430/34246e` + 亮红 / 珊瑚尖刺 `ff4b3e/ffa06a`、阶梯回旧饱和彩虹 `[ff4b3e,ff9a2e,ffe04a,4fe06a,35d6e8,4f8cff,b06bff]`、宝石保留小面积青→淡紫→粉渐变；保留第 16 轮新几何造型与「棱晶游侠」/ 软糖星兽 / 暮星甲兽 / 星核巨像 / 皮肤武器配色，**终点仍无龙**，粉色主导已消除。
- [x] 色调回旧实机验证：`npm run typecheck` 0；构建 `blade-rush-DTAPDVGP.js`（与关卡第二版合并后 `smoke --build` 重建同内容）；1280×720 实机截图 `analysis/round18/theme-skyport.jpg`、`run-t23.jpg`、`run-t42.jpg`、`run-t59.jpg`、`r18-mosA.jpg`、`r18-mosB.jpg` 确认晴空港亮青蓝天空 / 奶白青蓝路 / 青蓝箭头 / 旧蓝青城市、赤霞谷桃橙天空 / 奶油路 / 赤褐台地、碧晶涧靛蓝→薄荷背景 / 翡翠水面。
- [x] 用户反馈 ②「开启代理深入分析原版多个关卡后重新设计关卡」（WorkBuddy 67，`core.ts` + `world.ts` 池；`BladeRush.ts` 未改）：第二版 7 母题 `serpentine-chain` / `spike-carpet` / `level-check` / `gem-slalom` / `spike-stagger` / `jump-carpet` / `gate-run`、R1–R5 新配方、段长基准 `[244,256,268,252,276]`（clamp 232–280；Stage1 240/252/264/248/272）、`validateStage` 新间距 / 母题组聚类校验、`world.ts` 仅扩容池（门 40 / 敌牌 32 / 敌单体 180 / 陷阱 72 / 宝石 96 / 跳台 8），回收 / 复位 / `dispose()` / public 签名不变；仅复用 `TrackEvent gate/hazard/gem/jump/boss`，全部原创确定性。
- [x] 关卡第二版验证：`validateStage(1..10)` 全 true、确定性 true；Stage1 统计 R1 len240 n29(gate2 haz8 jump0 gem19) / R2 len252 n36(gate3 haz14 jump0 gem19) / R3 len264 n34(gate3 haz13 jump1 gem17) / R4 len248 n34(gate3 haz14 jump0 gem17) / R5 len272 n43(gate3 haz19 jump1 gem20) / Boss len60 n8。1280×720 自动跑关胜利（`startLevel=999`，时间轴换道脚本 + screencast）：检查点 `16.4 / 33.65 / 51.88 / 68.89 / 87.55` s 横幅「第 1–5 关 完成!」+500/+525/+550/+575/+600，Boss 胜利 92.39 s 横幅「第 1 关 通过!」、93.49 s 结算 825（x2 1,650），0 console error / warn；低等级不选成长门失败（`startLevel=1`，仅 gems 门 + 避让所有怪 / 刺 / 跳毯）：检查点 `16.07 / 32.83 / 50.43 / 66.98 / 85.12` s，Boss 失败「等级不足!」90.13 s、gameover 92.73 s，0 console error / warn。
- [x] 自动化与三视口：`npm run smoke -- blade-rush --build` 三视口（1280×720 / 390×844 / 844×390）通过；`npm run typecheck` 全仓 0 错误、`npm run build` 成功（bundle `blade-rush-DTAPDVGP.js`）；`REVIEW.md`「同风格原创美术复核」「关卡数据与节奏复核」PASS。
- [x] 原版多关观察与代理采集记录（诚实记录，见第 13 节）：`google-play-proxy.ps1 -On` 开启（Clash 7897，play.google.com 经代理可达）；MuMu VM0 `io.supercent.hitrun` 10.10.0 因 `libpairipcore.so SIGSEGV` 启动即崩溃（未解包 / 未绕过）；Google Play 游戏 PC 进入游戏后被「当你不在时 +80 双倍」离线奖励弹窗 + 顶部 AdMob 广告覆盖，关闭 X 被广告遮挡 / 点击外部无效，遵循净室未点广告 / 激励视频、未拦截广告，未录到可用新关卡；已关闭游戏、`proxy -Off` 恢复系统代理、关闭 MuMu VM0，改用已录 `original_stage1_2026-12-25.mp4`（165s）/ `original_stage2_2026-12-25.mp4`（82.5s）逐帧抽象分析（`analysis/round18/s1m1/s1m2/s2m1/s2m2.jpg`）。
- [ ] 未验证/【待验证】：真机触控滑动阈值手感、iOS Safari 首次手势音频解锁、低端机帧率与内存稳定性未测；390×844 / 844×390 仅 smoke 自动门禁与三视口构建检查，未重跑整段连续关卡；Boss 胜 / 败路径以脚本 + `startLevel=999` / `startLevel=1` 实测，未长期手玩调平新密度难度；原版第 3 关及 Boss 关未录屏，精确布局 / 数值 / 演出仍【待验证】；本机 Play Games PC 广告遮挡下未获取新关卡，暂无更多原版多关证据。

**第 19 轮验收清单（2026-12-26：前 20 个普通段显式递进表 + `level-wall` + 代理采集二次阻塞）**

- [x] 前 20 关显式递进表：`LEVEL_PROGRESSION` 20 关（stage 1..4 × round 1..5，`levelIndex = (stage-1)*5+roundIndex`），每关独立 name / 母题序列 / 参数，前松后紧；12 关含 `level-wall`（L5/7/9/10/12/14/15/16/17/18/19/20）、16 关含 `level-check`、12 关含 `jump-carpet`；段长沿用 `[244,256,268,252,276]` ±4 m（clamp 232–280；Stage1 240/252/264/248/272）；Boss 段 60 m / Boss d=54 / 3 门 + 3 宝石 + 1 障碍 + Boss 不变；`stage ≥ 5` 按 `(stage-5)*5+roundIndex` 在后 10 关确定性轮换并叠加 `enemyBoostFor(stage)`（≤1.25×）与 `stageScaleFor`、slalom / 蛇列密度提升。
- [x] `level-wall` 规则与校验：单 hazard 行三路全 enemy（count 1–2），弱道 `max(1, round(baseEnemy×0.9–1.15))` 且封顶墙前贪心可达×0.9，两强道 `≥ max(weak+1, ceil(weak×1.4), round(baseEnemy×1.7–2.3×boost))`；种子确定性选弱道、弱道前 2 引导宝石、墙前 ≥9 m 成长门；`validateStage` 校验弱道 ≤ 可达×0.9、强道 ≥ ceil(weak×1.4)、组间距 ≥8 m、3 道合法、聚类独立组，并更新可通过性（空 lane / 可斩 enemy / 3 道全 trap 需 jump 覆盖）；每段门 2–4 / hazard 8–26 / jump 0–2 / ≥3 组 / ≥4 签名 / 相邻不同 / Boss 可达。
- [x] `world.ts` 仅池微调，`BladeRush.ts` 未改；美术 / 主题 / 资产无变更（第 7 / 9 节沿用现行版本）。
- [x] 自动化与三视口验证：`npm run typecheck` 全仓 0 错误；编译 core 验证 `validateStage(1..10)` 全 true（10/10）、确定性 true、`LEVEL_PROGRESSION` 20；`npm run build` 成功（bundle `blade-rush-BV8w0UJF.js`）；`npm run smoke -- blade-rush --build` 三视口（1280×720 / 390×844 / 844×390）通过。
- [x] 1280×720 实机自动跑关·胜利（`startLevel=999`，schedule 换道）：检查点 `16.27 / 33.43 / 51.37 / 68.48 / 87.30` s 横幅「第 1–5 关 完成!」+500/+525/+550/+575/+600；Boss 胜利 `92.17` s 横幅「第 1 关 通过!」、`93.28` s 结算 825（x2 1,650）；0 console error / warn；L5 `level-wall` 以高等级通过。
- [x] 1280×720 实机自动跑关·失败（`startLevel=1`，仅 gems 门 + 适度成长 + 避强敌；在 L5 wall 走弱道 lane2 斩 `E2@Lv165`）：检查点 `16.05 / 32.85 / 50.46 / 66.99 / 85.33` s；Boss 失败「等级不足!」`90.34` s、gameover `92.94` s；0 console error / warn；实机确认三路等级墙可走弱道通过，最终等级仍 <900 触发 Boss 失败。
- [x] 原创性与合规：20 关布局 / 组合 / 顺序 / 数值表全部自有原创，**无授权使用数据**；原版第 3 关以后实机未采集到，本轮「前二十关」为基于原版抽象机制 / 节奏 / 难度曲线的原创递进设计，不是原版关卡数据复刻；每关 ≥2 抽象差异点与逐项登记见第 5.0 节；原版代理采集二次阻塞见第 13 节。
- [ ] 未验证/【待验证】：真机触控 / iOS Safari 音频 / 低端机帧率未测；390×844 / 844×390 仅 smoke 三视口 + 截图；20 关仅 Stage1（L1–L5）实机跑通，L6–L20 仅 `validateStage` / 生成器静态验证；`level-wall` 走错强道在第 19 轮会直接失败（第 20 轮已改为扣血 + 掉级 + 停顿飘字），墙前 9 m 换道手感偏紧，需真机 / 手玩调平；Boss 胜 / 败为种子 + 脚本换道；原版第 3 关以后未录屏。

**第 20 轮验收清单（2026-12-26：第三方通关录屏观察 + 角魔碰撞扣血 / 掉级 / 停顿飘字）**

- [x] 代码（`core.ts` + `BladeRush.ts`；`world.ts` 未改）：新增导出常量 `ENEMY_HIT_MIN_LEVEL_LOSS = 10`、`ENEMY_HIT_LEVEL_LOSS_RATIO = 0.5` 与纯函数 `enemyHitLevelLoss(enemyLevel) = max(10, round(enemyLevel × 0.5))`（Lv10→10、Lv30→15、Lv60→30、Lv90→45、Lv5→10）；`handleHazard` 中 `run.level < slot.level` 改走 `takeEnemyHit(slot.level)`：扣 1 血 + 掉级（`max(1, run.level - loss)`）+ `staggerTimer = 0.45` s 停顿 + 红色 `-N lv` 飘字（0.8 s 池化 DOM + WAAPI，不阻挡输入）；HP 归零走既有 `fail()`；跳跃仍无视整排敌群；`level-wall` 强道协同生效；陷阱 / Boss / 宝石 / 门 / 跳台 / 关卡表 / 主题 / 美术不变；生成器 / `validateStage` / `THEMES` / `SKINS` / `WEAPONS` / 现有导出未改。
- [x] 自动化验证：`npm run typecheck` 全仓 0；编译 core 验证 `validateStage(1..10)` 全 true、`enemyHitLevelLoss` 10→10 / 30→15 / 60→30 / 90→45 / 5→10；`npm run build` 成功（`blade-rush-CYcY2NL7.js`，sha256 `12edd7d5d4095f94…`）；`npm run smoke -- blade-rush --build` 三视口（1280×720 / 390×844 / 844×390）通过。
- [x] 1280×720 实机撞强敌测试（fresh `startLevel=1`，ArrowRight→lane2 过 R1 gate ×2，20m 换 lane0 撞 81.1m E1@Lv16 / 86.5m E4@Lv8）：`t=5.43s` 检测到红色飘字「-10 lv」，未立即失败；继续前进后在 136.9m 尖刺处最后 HP 归零，gameover `t=11.15s`（旧逻辑会在 81.1m 撞敌立即 fail，约 6.6s gameover）；0 console error / warn。
- [x] 来源合规与抽象观察：2026-12-26 搜索原版通关录屏，YouTube 直连 000 / Clash 7897 节点失效（Bing 502、google/youtube 000）/ Bing·百度·搜狗无效，360 搜索与 Bilibili 可用；Bilibili `BV16g41197Zs`「Solo Leveling: Hit & Run」（UP：每日休闲小游戏，2022-06-13，6:10 / 370s，360×640）第三方转载录屏仅作抽象机制 / 节奏分析，本地 `analysis/recordings/thirdparty_bili_BV16g41197Zs.mp4` 与 `analysis/round20/`（ignored）不提交、不入库、不作游戏素材、不等同于直接实机捕获原版；STAGE 8–15 抽象观察见第 13 节与 `analysis/ANALYSIS.md` 第 13.7 / 14.2 节。
- [ ] 未验证 / 回归边界：Stage1 胜利 / 失败自动跑关与 `validateStage(1..10)` 已在改动前第 19 轮验证，本轮仅改 `run.level < slot.level` 分支且由实机撞强敌测试覆盖，**未重新跑整段 120s 胜利 / 失败脚本**；真机触控 / iOS Safari 音频 / 低端机帧率未测，390×844 / 844×390 仅 smoke 三视口 + 截图；`level-wall` 走错强道后的补救手感未长期手玩调平；第三方录屏非直接实机捕获，原版后续关卡手感 / 数值细节未逐项对齐。

**第 21 轮验收清单（2026-12-26：可见关卡编号与阶段语义修正，仅 `BladeRush.ts`）**

- [x] 用户反馈与根因：「一个关卡可以有多个阶段，但现在我看到的是每过一个阶段就关卡+1。我希望所有阶段过完，到打boss时才是真正完整的关卡+1」（附 HUD「第 7 关 + 5 阶段圆点 + Boss 图标」截图）。旧 `refreshHud()` `displayStage = (run.stage - 1) * BOSS_SEGMENT_ROUND + run.round`、`completeCheckpointSegment()` `completedDisplay = (stage - 1) * 6 + round` 使每普通阶段与 Boss 段都让 HUD / 横幅「第 N 关」+1；改为 1 完整关卡 = 5 普通阶段 + Boss、`displayStage = run.stage`，仅 Boss 结算后 `enterNextStage` 才 `stage += 1`。
- [x] HUD / 横幅 / 面板文案：`refreshHud()` 全程「第 N 关」，5 阶段圆点 + Boss 图标 `updateStageNodes()` 高亮不变；检查点横幅 `阶段 ${round}/${ROUNDS_PER_STAGE} 完成! +${formatScore(baseReward)}`（`阶段 1/5 完成! +500` … `阶段 5/5 完成! +600`）；Boss 击败横幅保持 `第 ${cleared} 关 通过!`；奖励面板动态标题 `第 ${this.run.stage} 关 完成！`（新增 `rewardTitleEl`，`showReward()` 更新）；商店提示 `新角色解锁：完成任意阶段推进进度（当前 x/y）`，内部注释「小关」对齐为「阶段 / Boss 整关」；奖励 / 分数公式、`recordStageClear`、`advanceSegment`、生成 / 数值 / 流程 / 解锁全未改。
- [x] 自动化验证：`npm run typecheck` 全仓 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-BuGB_aLD.js` 212,778 B，sha256 `17ecb1e70cd2866e4ebd80f144b6247affbdf07d7aa31c87d39c5b2b6d20e22b`）；`npm run smoke -- blade-rush` 三视口（1280×720 / 390×844 / 844×390）通过；`npm run check:game -- blade-rush --gate G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check`、`npm run check:docs` 全过。
- [x] 1280×720 实机 E2E（localhost:4173 预览，种子存档 `startLevel=999` 仅用于 Stage1 胜利，ArrowRight 起跑 + 时间轴换道脚本避陷阱、R4 踩 841.6 m 跳台越三排尖刺；总耗时 95.2 s）：DOM 记录检查点横幅精确为 `阶段 1/5 完成! +500`、`阶段 2/5 完成! +525`、`阶段 3/5 完成! +550`、`阶段 4/5 完成! +575`、`阶段 5/5 完成! +600`、`第 1 关 通过!`；HUD 关卡号轨迹 `1`（t=0.05 s）→ `2`（t=94.44 s，Boss 结算 / 皮肤面板「下一阶段」之后），中间 5 阶段、Boss、奖励、皮肤面板全程保持「1」；奖励面板标题实测 `第 1 关 完成！`；到达下一关准备态；console error 0 / warning 0；截图存本地 `games/blade-rush/analysis/round21/r21-ready1/cp1/cp5/boss/reward/skin/ready2.png`（ignored，不提交）。
- [x] 手机横幅宽度实测（390×844，启动后测 `.br-banner`）：初版集中文案 `第 1 关 · 阶段 1 完成! +500` `scrollWidth 411px > max-width 358px`（会溢出 / 裁切），按复测改为 `阶段 M/5 完成! +分数`；改后 `阶段 1/5 完成! +500` `scrollWidth 333px ≤ 358px`，最宽实测 `阶段 5/5 完成! +1,650` / `+1,500` `scrollWidth = 358px = clientWidth`（贴合不溢出）；`第 1 关 通过!` 220px、`第 10 关 通过!` 239px。
- [x] 净室与资产：仅 `BladeRush.ts` 可见编号与文案修正，无美术 / 主题 / 资产 / core / 生成 / 数值 / 流程变更，同风格原创美术复核与关卡数据与节奏复核均保持 PASS，无授权使用数据（见第 9 / 13 节与 `REVIEW.md`）。
- [ ] 未验证 / 回归边界：真机触控 / iOS Safari 音频 / 低端机帧率未测；390×844 / 844×390 仅 smoke 三视口 + 横幅宽度实测，未在手机视口整段跑完 5 阶段 + Boss；360px 宽屏未测（超大 `stage` 的 `+score` 位数增长后横幅可能接近 / 超出 358 px 上限）；Boss 胜利为 Stage1 种子 `startLevel=999` + 时间轴换道脚本，失败路径未重跑（本轮未改 Boss / 失败逻辑）；第 2 关以后（含 `stage ≥ 5` 轮换）关卡号仅由代码 / 静态逻辑确认，未逐关实机跑；第 20 轮列的未验证边界仍有效（WAAPI 无降级、`level=1` 名义 `-10 lv` 等）。

**第 22 轮验收清单（2026-12-26：共享钻石 / 宝石美术重做，仅 `world.ts`）**

- [x] 用户反馈与根因：「现在钻石加上光圈后颜色看起来不好看，有灰白感，重做下美术」。旧 `applyPrismGemGradient` 淡青 `0x5cf2e0` → 淡紫 `0xc9b8ff` → 粉 `0xff7ac8` 粉彩渐变 + `gemOuterMat` 白色基底 / `clearcoat 1` + 明亮环境光 / 雾 + 近白 `PRISM.pearl` (`0xf7f4ff`) 内核 `toneMapped=false` + 白色星爆 `flashTexture` / `AdditiveBlending` / `opacity 0.85` / sprite `2.0`（跳台 `1.8`），在晴空亮背景加色后成灰白雾 / 白光圈；改造前截图 `analysis/round22/before-skyport-b.png` / `before-skyport-c.png` 可见宝石淡紫白、切面灰白、白色光雾。
- [x] 代码改动（仅 `games/blade-rush/world.ts`，97 行增 / 26 行删；`core.ts` / `BladeRush.ts` / `Sfx.ts` / `style.css` 与其它文件未改）：5 段高饱和渐变 `0x35f2ff → 0x6f7dff → 0xb44dff → 0xf24dff → 0xff2e96`（兼容 indexed：`toNonIndexed` 并 dispose 原几何、结果由调用处 track），按三角面质心 / 面索引确定性明度 ±10% 与左右 / 前后冷暖微差（±12% cool `0x28e6ff` / warm `0xff2fa8`），顶点顺序 / 几何缩放 / 坐标不变；`gemOuterMat` 白色基底 + `vertexColors` + `emissive 0xc21cff @ 0.3` + `roughness 0.19` / `metalness 0.12` / `clearcoat 1` / `clearcoatRoughness 0.08` / `flatShading true`（默认 toneMapped）；`gemInnerMat` 改饱和洋红 `MeshBasicMaterial 0xff36c4`、`toneMapped=false`（移除 `PRISM.pearl`）；新增 `createGemAuraTexture()`（约 924 行，256×256 洋红→紫径向渐变 alpha + 右上 / 左下两处 1.6px 细线四角星芒），`gemAuraTexture` 由构造函数 `this.track(...)` 跟踪并在 `World.dispose` 释放；`gemHaloMat` 改 `gemAuraTexture` + `NormalBlending` + `opacity 0.88` + `transparent` + `depthWrite false` + `toneMapped=false` + `fog=false`；halo sprite 赛道 `2.0→1.65`、跳台弧线 `1.8→1.48`；`renderOrder=4`、96/8 池、共享几何 / 材质、拾取动画 / 位置 / 浮动 / 旋转均未改；终点宝石仍无 halo 且共享新外 / 内核材质；gate 门板 2D 宝石图标、HUD 宝石 SVG、其它 VFX 与原 `flashTexture` / `starTexture` 未改。无新依赖、无每帧分配。
- [x] 自动化验证：`npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-DsAFlv98.js` 214,196 B，sha256 `ef38b36f807bada0a675f3ad6923792b9f1313c63c770b1b2777d4f0a409fcbc`）；`npm run smoke -- blade-rush` 三视口（1280×720 / 390×844 / 844×390）通过；`npm run check:game -- blade-rush --gate G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check`、`npm run check:docs` 全过。
- [x] 实机截图对比（本地 ignored `games/blade-rush/analysis/round22/`，1280×720 截取 Stage1 前 2.6s 首组宝石；种子 `startLevel=999` 仅让跑图无阻，未改玩法）：改造前 `before-skyport-b.png` / `before-skyport-c.png` 为淡紫白 / 灰白切面 + 白色光雾；改造后 `after-skyport-b.png` / `after-skyport-c.png` 为饱和洋红 / 紫 / 蓝紫切面 + 洋红→紫有色光晕与小星芒、无灰白团；`after-sunset-b.png`（赤霞谷）、`after-jade-b.png`（碧晶涧）同套配色清晰饱和；`after-mobile-skyport-b.png`（390×844 竖屏）钻石与光晕正常、未遮挡 HUD；跑图 2.8 s 中 HUD 宝石 `0→6` 证明拾取 / 计分正常；三主题 + 手机截图均 console error 0 / warning 0。
- [x] 净室与资产：纯程序化原创顶点色渐变 + CanvasTexture 光晕，无新图片 / AI 图像 / 模型 / 音频 / 授权变更，无原版素材、无描摹；同风格原创美术复核 PASS，关卡数据与节奏复核结论不变（见 `REVIEW.md`）。
- [ ] 未验证 / 回归边界：真机触控 / iOS Safari 音频 / 低端机帧率未测；手机视口未整段跑；本轮只改共享宝石外观，未整段跑 Stage1 5 阶段 + Boss（第 21 轮 E2E 已覆盖流程逻辑）；跳台弧线宝石（共用外 / 内核材质、halo 共享材质 scale 1.48）与终点宝石（无 halo）未单独截图逐项核对；光照 / ACES 映射下所有主题峰值亮度未逐项量化、未做像素级色彩测量（仅实机目视对比）；第 20 / 21 轮既有未验证边界仍有效。

**第 23 轮验收清单（2026-12-26：共享宝石纯色去光圈，仅 `world.ts`）**

- [x] 用户反馈：第 22 轮宝石为彩色渐变 + 有色光晕，用户反馈偏暗，要求「把光圈去掉，把宝石做成纯色的」。
- [x] 代码改动（仅 `games/blade-rush/world.ts`，11 行增 / 130 行删；`core.ts` / `BladeRush.ts` / `Sfx.ts` / `style.css` 与其它文件未改）：完全移除宝石光圈——删除 `createGemAuraTexture()`（原 256×256 洋红→紫光晕 + 星芒贴图）、字段 `gemAuraTexture` 与构造函数 `this.track(createGemAuraTexture())`、字段 `gemHaloMat` 与 SpriteMaterial；`buildGemPool()`（赛道宝石）与 `buildJumpPool()`（跳台弧线宝石）删除 `const halo = new THREE.Sprite(this.gemHaloMat)` 及缩放 / `renderOrder` / `add`；赛道 / 跳台 / 终点宝石均不再有任何 sprite / 光圈；`flashTexture`、`starTexture`、终点星徽 `haloStars`（约原 5173 行，与宝石无关）和其它特效不变；删除 `applyPrismGemGradient`（顶点色五段渐变）及调用，`gemOuterGeo` 改回普通 `new THREE.OctahedronGeometry(0.46, 0)`（无顶点色），`gemInnerGeo` 仍 `OctahedronGeometry(0.27, 0)`；`gemOuterMat` 为 `MeshPhysicalMaterial color 0xff5ad2`（亮玫粉）、`emissive 0xff2fbc`、`emissiveIntensity 0.42`、`roughness 0.23`、`metalness 0.06`、`clearcoat 0.82`、`clearcoatRoughness 0.1`、`flatShading true`（默认 `toneMapped` 保留，无 `vertexColors`）；`gemInnerMat` 为 `MeshBasicMaterial color 0xff7ae0`、`toneMapped = false`（内核被不透明外层包裹，主要表现来自外层）；保持几何缩放与所有 group 尺寸 / 位置 / 浮动旋转 / 拾取动画 / 池容量（96/8）/ 终点宝石结构不变；纯色切面依靠 `flatShading` 产生自然明暗；无新增依赖 / 每帧分配；`World.dispose` 跟踪保持一致（`gemAuraTexture` 已删除）；注释更新为「无光晕的明亮纯色粉切面水晶」「5 颗明亮纯色粉大宝石（无光晕）」。
- [x] 自动化验证：`npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-BDxNiwWP.js` 212,038 B，sha256 `e17ed3ef6418b6ef38352c4ed4f97219c047343a6cf5fbc2d091325d284094ac`）；`npm run smoke -- blade-rush` 三视口（1280×720 / 390×844 / 844×390）通过；`npm run check:game -- blade-rush --gate G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check`、`npm run check:docs` 全过；`grep gemHalo|gemAura|applyPrismGemGradient|createGemAuraTexture` 在 `world.ts` 0 命中。
- [x] 实机截图对比（本地 ignored `games/blade-rush/analysis/round23/`，1280×720 截取 Stage1 前 2.6s 首组宝石；种子 `startLevel=999` 仅跑图，未改玩法）：`solid-skyport-b.png` / `solid-skyport-c.png` 宝石为明亮纯色玫粉切面、无光晕光雾；`solid-sunset-b.png`（赤霞谷）、`solid-jade-b.png`（碧晶涧）同样明亮纯粉、无光圈；`solid-mobile-skyport-b.png`（390×844 竖屏）正常；与第 22 轮 `analysis/round22/after-skyport-b/c.png` 的紫红渐变 + 光晕相比本轮更亮、纯色、无 halo；跑图 2.8 s HUD 宝石 `0→6` 拾取正常；三主题 + 手机截图 console error 0 / warning 0。
- [x] 净室与资产：仅 `world.ts` 删除渐变 / 光晕并改为纯色玫粉，纯程序化原创，无新文件 / 新图片 / AI 图像 / 模型 / 音频 / 授权变更，无原版素材、无描摹；同风格原创美术复核 PASS，关卡数据与节奏复核结论不变（见 `REVIEW.md`）。
- [ ] 未验证 / 回归边界：真机触控 / iOS Safari 音频 / 低端机帧率未测；390×844 / 844×390 仅 smoke 三视口 + 一张 390 竖屏截图，未手机视口整段跑；本轮未整段重跑 Stage1 5 阶段 + Boss（上轮 E2E 覆盖流程逻辑）；跳台弧线 / 终点宝石共享新纯色外 / 内核材质但未单独截图逐项核对；无光晕后远距离宝石可见性 / 三主题峰值亮度未量化，仅实机目视对比；第 20 / 21 / 22 轮既有未验证边界仍有效；本轮无新素材 / AI / 授权变更。

**第 24 轮验收清单（2026-12-26：修复回第 1 关 + 选关 UI + 20 个完整关卡）**

- [x] 用户反馈与根因：「我在玩完第二关后发现又跳回了第一关，这是怎么回事？做个选择关卡的 ui 方便我测试不同关卡，另外我希望参考原版游戏关卡设计二十个关卡」。① 旧 `onStart()` 永远 `createRun()` 从第 1 关开始、存档无关卡进度，失败/死亡后「再来一局」或刷新都会回第 1 关；② 旧 `STAGE_SCALE_BASE = 2.4` 使第 2 关 Boss 2160（起手阶段 1 重置为 0 级 + 起始升级偏移），普通玩家易在 Boss 失败→重开回第 1 关；③ 第 2 关 Boss 正常通关流程本身无跳回 1 的代码 bug（ZCode 实机跑完第 2 关 5 阶段 + Boss，90.4 s 后进入第 3 关）。
- [x] 关卡进度保存与恢复：`SaveData.selectedLevel`（默认 1，`loadSave` 夹 1..20、旧存档缺字段→1）；`onStart()` 用 `createRunAtLevel(this.save.selectedLevel, startLevelBonus())`；Boss 通关 `nextStageFromSkin()` 在 `enterNextStage` 后写 `save.selectedLevel = run.stage` 并 `saveNow()`（阶段检查点不改 `selectedLevel`）；选关成功写 `selectedLevel` 并保存；第 20 关 Boss 通过后循环回第 1 关（`createRunAtLevel(1, bonus)`、`selectedLevel = 1`）并在 `enterReady` 后显示横幅 `全部 20 关通过!`。
- [x] 20 个完整关卡（每关 5 阶段 + Boss）：`LEVEL_COUNT = 20`、`LEVEL_NAMES` 20 关名（启程…终局试炼）；第 N 关第 k 阶段用 `LEVEL_PROGRESSION[(N-1+k) % 20]` 滑动窗口，20 关 5 阶段事件签名组合 unique=20，`魔潮` `spike-stagger` rows 4→3 / path `[1,2,0,1]→[1,2,0]`；线性难度 `STAGE_SCALE_STEP = 0.35`（Boss 第 1/2/5/10/20 关 = 900/1215/2160/3735/6885，旧 2.4 指数记为历史）；新增 `createRunAtLevel(stage, startLevelOffset=0)`，`createRun` 改调用它；速度 15→23 封顶与其余敌人 / 门 / 评分公式沿用。
- [x] 选关 UI：顶部左侧 `.br-actions` 圆形 `选关` 按钮（桌面 54px / 竖屏 48px / 横屏 44px）+ `.br-levels` 弹窗（role=dialog aria-modal，z-index 32，20 关全可点击不锁定，当前关金色高亮 + aria-current，点遮罩 / 右上 44×44 `×` 关闭）；`selectLevel(stage)` 夹 1..20、关弹窗、写 `selectedLevel` 并保存、`ended=false`、`createRunAtLevel(stage, startLevelBonus())`、`ctx.setScore(0)`、`enterReady()`，保留宝石 / 皮肤 / 武器 / 主题 / 升级 / 解锁存档；`levelsOpen` 守卫与 `onPause` / `onEnd` / `dispose` 关弹窗；桌面 5×4 / 竖屏 4×5 / ≤360px 收紧 / 横屏 5 列可滚动，触控目标 ≥44×44，`prefers-reduced-motion` 禁动画。
- [x] 自动化验证：全仓 `npm run typecheck` 0；`SITE_REPO=GameSet npm run build` 成功（`blade-rush-5co_TleR.js` 215,607 B，sha256 `67478006e4e5a07c496ea0531437b2038dc3ea1373b47b0edf6a34c4c6e4213f`；早先一次 build 曾受其他会话 candy-rope 临时脏文件影响，后已恢复并最终通过）；`npm run smoke -- blade-rush` 三视口（1280×720 / 390×844 / 844×390）通过；`npm run check:game -- blade-rush --gate G5 --local`、`SITE_REPO=GameSet npm run check:dist`、`npm run check`、`npm run check:docs` 全过。
- [x] core 校验（Node 直接调 `core.ts`）：`LEVEL_COUNT=20`、`LEVEL_NAMES=20`、`validateStage(1..20)` 全 ok（0 invalid）、20 关 5 阶段序列 unique=20、stage2 Boss=1215 / stage20 Boss=6885、`createRunAtLevel(2,0)` stage2 round1 level0 / `(20,5)` / `createRun()` stage1 level1、`selectedLevel` 默认 1 / 旧存档缺失→1 / 写入读取 7 / 99→夹 20 / 0→夹 1 / 3.9→3 全通过。
- [x] 浏览器 E2E #1（选关 / 持久化 / 响应式，1280×720 + 390×844 + 844×390；截图本地 ignored `games/blade-rush/analysis/round24/`：`r24-levels-desktop.png`、`r24-levels-mobile.png`、`r24-levels-landscape.png`、`r24-level2-ready.png`、`r24-level20-ready.png`、`r24-level3-ready.png`、`r24-ready-mobile.png`、`r24-ready-landscape.png`）：旧存档无 `selectedLevel`→开始显示第 1 关并写 1；弹窗 20 关名称 / 编号正确、当前关高亮，三视口卡片与关闭按钮均在视口内、触控 ≥44、无重叠；选第 2 关→HUD 第 2 关 / 准备态 / `selectedLevel=2`，刷新页面仍第 2 关不回第 1 关；选第 20 关→HUD 第 20 关；运行中（第 2 关起跑 0.7s）打开选关→当前高亮第 2 关，选第 3 关→回到第 3 关准备态 / `selectedLevel=3`；全程 console error 0 / warning 0。
- [x] 浏览器 E2E #2（用户报告场景：第 2 关完整通关 → 第 3 关；1280×720，种子 `selectedLevel=2` + `startLevel=999` 仅用于通关，同步换道脚本避开陷阱并在 586.5 m 踩跳台越双排刺，90.4 s）：`startTitle=2`；横幅精确 `阶段 1/5 完成! +600`、`阶段 2/5 完成! +625`、`阶段 3/5 完成! +650`、`阶段 4/5 完成! +675`、`阶段 5/5 完成! +700`、`第 2 关 通过!`；奖励面板 `第 2 关 完成！`；HUD 第 2 关（t=0.09s）→ 第 3 关（t=89.63s，Boss 奖励 / 皮肤面板后）；存档 `selectedLevel=3`；console error/warning 0；截图 `r24-stage2-reward.png`、`r24-stage3-ready.png`。
- [x] 净室与资产：20 关只借鉴原版抽象机制与节奏，母题顺序 / 车道路径 / 行数 / 数值全部原创；无原版布局 / 坐标 / 组合 / 序列 / 数值表复制，无新素材 / AI / 授权数据；本轮无 `world.ts` / 美术 / 音频变更（同风格原创美术复核 PASS，见 `REVIEW.md`）。
- [ ] 未验证 / 回归边界：真机触控 / iOS Safari 音频 / 低端机帧率与内存未测；第 1..20 关未逐关实机跑通（只实机验证选关切换与第 2 关通关→第 3 关；其余依赖 `validateStage` 20/20 静态校验与生成器）；第 20 关 Boss 通过循环回第 1 关 + `全部 20 关通过!` 横幅仅代码走查未实机；390×844 / 844×390 只做选关弹窗与准备态截图 / 尺寸测量 + smoke，未在手机视口整段跑 5 阶段 + Boss；360px 宽屏未单独实测；第 2 关通关测试用种子 `startLevel=999` + 脚本换道，不代表默认存档难度的完整手感；线性曲线 `1 + 0.35 × (stage-1)` 未长期手玩调平；第 20 / 21 / 22 / 23 轮既有未验证边界仍有效。

**功能与内容验收**

- [x] 桌面完整玩一局；开始 / 暂停 / 结束 / 重开正常，`onStart()` 按 `save.selectedLevel` 恢复关卡与等级（第 24 轮起，不再固定第 1 关）。
- [x] 手机 390×844 竖屏完整玩一局；左右滑动换道生效（28 px 阈值），一次 28 px 换一格，连续滑动可换多格；轻点左右半屏不换道（第 11 轮已移除轻点半屏换道）。
- [x] 手机 844×390 横屏不破版，3 条道与 HUD 均可见，商店面板可滚动。
- [x] 键盘 ←/→、A/D 边沿触发换道，长按不连跳；P/Esc 暂停由外壳生效；按钮点击后主动失焦不吞方向键。
- [x] 等级门 `+N` / `×2` / `×3` / `+N 宝石` 穿过即生效并按 `gateScore` 加分；敌群按等级判定斩杀或失败；陷阱扣 1 血 + 0.45 s 停顿、3 血归零才失败；宝石点 +5 颗/+10 分入余额。
- [x] 敌群按 8–9 只长列排布（前后间距 1.15m、同列同色、蛇形错位）；等级足够时触发 720° 连斩慢动作、逐只击飞、双刀光/闪光/火花/收尾环与「连斩 ×N」浮字；连斩期间换道输入缓冲 2 格并在结束后立即执行。
- [x] 一关 5 小关 + Boss，Boss 前 3 排门；等级足够击败 Boss 并显示解锁进度面板，确认后进入下一关且等级按 `stageStartLevel` 归 0（首关开局 1 级），保留宝石/得分/生命；等级不足失败。
- [x] `validateStage` 检查间距 ≥ 10 m、4+2 排数、至少一条可通过道、Boss 不超过贪心可达等级；jump 事件例外（不参与间距与排数统计，单独校验段尾/车道/宝石数）。
- [x] 得分公式与 `ctx.setScore()` 实时一致；最高分刷新页面后仍保留。
- [x] 外观商店 3 页签（皮肤 0/80/150/220 + 2 位通关解锁角色、武器 0/100/180、配色 0/120/200）打开冻结游戏，购买/装备/宝石不足/通关解锁锁定提示正确并持久保存；主题仅由商店装备决定，不影响数值。
- [x] HUD 不挡视线；按钮与触控目标 ≥ 44×44 CSS px；safe-area 生效；不显示键盘提示。
- [x] 音频在首次用户手势后播放；静音开关生效；暂停/结束/切后台无循环音残留。
- [x] 无控制台报错 / 404（`smoke` 0 error）；连续重开 3 次无对象与监听器残留。
- [x] 没有复制原版代码、美术、音频、文案、Logo、关卡数据；原版截图只留在 `analysis/`。

**未验证项（需真机确认）**

- [ ] 真机触控：Android / iOS 实际滑动阈值手感（28 px 阈值，轻点半屏换道已于第 11 轮移除，不再评估其误触率；smoke 为无头 Chrome 触摸模拟，不覆盖真机）。
- [ ] iOS Safari 首次手势音频解锁策略与静音开关行为。
- [ ] 低端机实际帧率与长时间游玩内存稳定性（30 fps+ 为预算目标，未在真机实测）。
- [ ] 第 4 轮障碍扣血/停顿的真机手感（Android / iOS 实际停顿节奏、受击动画与爱心可读性、连续受击是否误判）；原版是否有血量、血量数量与停顿手感【待验证】，当前 `3` 血 / 每次 −1 / `0.45` s 停顿为我方自洽回退数值。
- [ ] 第 5 轮跳台与解锁面板、第 6 轮弹跳飞行弧线的真机手感（Android / iOS 踩台弹跳节奏、3.2 m 峰值腾空飞行与空中宝石串可读性、跳跃期间缓冲换道落地生效手感、面板按钮触控与低帧率下的 0.45 s 防误触体验）；原版跳台精确高度/弧度/滞空时间/是否空中换道与解锁进度界面样式【待验证】，当前数值为我方自洽回退。
- [ ] 第 7 轮 solo/paired 跳台布局与新亮面人偶模型的真机手感（Android / iOS 独立跳台节奏、双刃与披风围巾在真机亮度下的可读性、新体型死亡/受击姿态与立绘配色）；原版玩家角色精确比例/配件/皮肤风格、原版跳台与障碍配对频率/是否单独出现仍【待验证】，我方每关 2 solo + 2 paired 交替、大圆头半径 0.4 / 总高 2.12 等为自洽回退数值。
- [ ] 第 8 轮新关卡 level 归 0 与亮面高饱和全套美术的真机手感/性能（Android / iOS 三主题高亮材质与粒子在真机亮度下的可读性、右侧 3 个大按钮与底部教学的三视口误触率、低端机帧率与内存稳定性、iOS Safari 首次手势音频解锁）；原版素材精确造型/比例/配色/文案与 UI 逐像素一致性、新关卡起始等级是否确为 0 仍【待验证】，当前 level=0 与全套原创程序化/SVG 美术为我方按用户反馈的自洽实现。
- [ ] 第 9 轮精细化怪物与高抛击飞的真机手感/性能（Android / iOS 银白果冻 100–279 档与红色骷髅角魔精英新几何近景截图、约 12.4k 顶点 + clearcoat 材质在低端机帧率、1.36–1.74 s 高抛翻滚与星屑拖尾观感、门板 `z > 0.6` 隐藏后无遮挡，以及 iOS Safari 首次手势音频解锁）；原版怪物精确造型/比例与击飞物理规则仍【待验证】，当前几何与击飞参数为我方净室原创自洽回退实现。
- [ ] G5 线上 Pages 复验（`dist/` 已通过构建，线上链接待发布后复验）。
- [ ] 第 16 / 17 轮「棱镜星旅」美术与 7 母题关卡的真机手感 / 性能（Android / iOS 真机触控滑动阈值、iOS Safari 首次手势音频解锁、低端机在 clearcoat / 顶点色合并几何与 120 敌池下的帧率与内存稳定性）；390×844 / 844×390 仅 smoke 自动门禁与三视口构建复核，未重跑整段连续关卡；原版 Boss 关未录屏，精确动画 / 数值 / 模型比例仍【待验证】。
- [ ] 第 18 轮地图色调回旧与关卡第二版的真机手感 / 性能（Android / iOS 在 180 敌池 / 72 陷阱池 / 96 宝石池下的帧率与内存稳定性、旧色板三主题真机亮度可读性、新 7 母题密度与难度长期手玩调平）；390×844 / 844×390 仅 smoke 自动门禁与三视口构建复核，未重跑整段连续关卡；Boss 胜 / 败路径为脚本换道实测，原版第 3 关及 Boss 关与本机广告遮挡下的新关卡仍【待验证】。
- [ ] 第 19 轮前 20 关递进与 `level-wall` 的真机手感 / 性能（真机触控换道精度、iOS Safari 首次手势音频解锁、低端机帧率与内存稳定性；`level-wall` 走错强道直接失败、墙前 ≥9 m 换道窗口偏紧需手玩调平；20 关仅 Stage1 L1–L5 实机跑通，L6–L20 仅 `validateStage` / 生成器静态验证；390×844 / 844×390 仅 smoke 三视口 + 截图；Boss 胜 / 败为种子 + 脚本换道；原版第 3 关以后实机未采集到）。
- [ ] 第 21 轮可见关卡编号与手机横幅的真机复核（真机触控 / iOS Safari 音频 / 低端机帧率未测；390×844 / 844×390 仅 smoke 三视口 + 横幅宽度实测，未在手机视口整段跑完 5 阶段 + Boss；360px 宽屏与超大 `stage` 高位数 `+score` 的横幅宽度未测；Boss 失败路径未重跑，第 2 关以后含 `stage ≥ 5` 轮换未逐关实机跑）。
- [ ] 第 22 轮共享宝石 / 钻石重做的真机复核（真机触控 / iOS Safari 音频 / 低端机帧率与内存稳定性未测；手机视口仅 smoke 三视口 + 一张 390×844 竖屏截图，未整段跑；跳台弧线与终点宝石未单独截图核对；各主题光照 / ACES 映射下的峰值亮度与不同屏幕亮度观感未量化，仅实机目视对比；第 20 / 21 轮既有未验证边界仍有效）。
- [ ] 第 23 轮宝石纯色去光圈的复核（真机触控 / iOS Safari 音频 / 低端机帧率未测；无光晕后远距离宝石可见性 / 三主题峰值亮度未量化，仅实机目视对比；跳台弧线与终点宝石共享新纯色外 / 内核材质但未单独截图逐项核对；390×844 / 844×390 仅 smoke 三视口 + 一张 390 竖屏截图，未手机视口整段跑；本轮未整段重跑 Stage1 5 阶段 + Boss；第 20 / 21 / 22 轮既有未验证边界仍有效）。
- [ ] 第 24 轮 20 关 / 选关 UI / `selectedLevel` 恢复的真机复核（真机触控 / iOS Safari 音频 / 低端机帧率与内存未测；第 1..20 关未逐关实机跑通，仅实机验证选关切换与第 2 关通关→第 3 关，其余依赖 `validateStage(1..20)` 静态校验与生成器；第 20 关 Boss 通关循环回第 1 关 + `全部 20 关通过!` 横幅仅代码走查未实机；390×844 / 844×390 仅选关弹窗与准备态截图 / 尺寸测量 + smoke，未在手机视口整段跑 5 阶段 + Boss；360px 宽屏未单独实测；第 2 关通关测试用种子 `startLevel=999` + 脚本换道，不代表默认存档难度完整手感；线性曲线未长期手玩调平；第 20 / 21 / 22 / 23 轮既有未验证边界仍有效）。

## 12. 风险与未决问题

- 技术风险：高关数等级数字指数增长可能溢出展示 → 已由 `formatCompact`（K/M/B/T）与 `MAX_LEVEL` 缓解；竖屏 390×844 3 道可视范围与 HUD 冲突 → 通过动态 FOV/相机距离与紧凑顶部网格控制，已由 smoke 三视口截图核对；左上 `.br-score` 下方新增 3 颗爱心后与得分/关卡节点重叠 → 三视口（1280×720 / 390×844 / 844×390）smoke 截图确认不重叠，并按窄屏/矮屏压缩字号与间距。
- 玩法风险：×2 / ×3 门叠加击杀成长使等级雪球极快，第 1 关推荐等级远超 Boss 900 → 敌等级按 `BASE_ENEMY_LEVELS × S` 与 ±10% 浮动标定以维持关内相对难度；连斩慢动作（`CHAIN_SLOW = 0.62`）会增加约 0.38 s/次的真实时间但不改变 14m 事件间距与进度距离，输入缓冲 2 格吸收锁输入手感风险；需在真机试玩中校准节奏与「只看等级牌就能决策」的可读性。
- 玩法风险（第 4 轮）：按用户反馈「碰到障碍物应该是停顿，减少血量，而不是直接死亡」，把陷阱从「撞到即死」改为 `MAX_HP = 3` / 每次 −1 / `HIT_STAGGER_TIME = 0.45` s 停顿；原版精确血量机制【待验证】，3 血与 0.45 s 停顿是自洽回退数值，可能与原版不同；停顿期间完全冻结场景与输入、无无敌帧，需真机确认停顿手感与连续受击节奏（高等级敌群与 Boss 等级不足仍直接失败）。
- 玩法风险（第 5–6 轮）：按用户反馈「关卡结束后直接开始下一关不好，参考原版显示新角色解锁进度；关卡里复刻跳台等新机制」与第 6 轮「跳台是让角色跳起一段飞行距离，而不是弄个桌子在上面跑」，我方第 5 轮误做成高架平台，第 6 轮已删除全部平台模型、改为纯弹跳飞行弧线（峰值 `JUMP_HEIGHT = 3.2`）与空中宝石串，并实现通关解锁面板；原版跳台精确规则（触发方式、飞行高度/弧度/滞空时长、是否可空中换道、奖励宝石数量与收集方式）、原版解锁界面样式/所需通关次数/可解锁角色数量、原版其他新机制（gp-06 分叉高台与钥匙、gp-07 圆形图标门等）均未实机核对【待验证】；我方 `JUMP_PAD_D = 43 / JUMP_DISTANCE = 14 / JUMP_HEIGHT = 3.2 / 5 宝石 / 每 3 关解锁 1 个角色` 为自洽回退数值，可能与原版不同。跳跃期间锁换道但缓冲 ±2 格输入以吸收手感风险；面板 0.45 s 防误触延迟需真机确认。
- 玩法与美术风险（第 7 轮）：按用户反馈「跳台不要一直和障碍成对出现，这样显得很单调，跳台本身可以单独出现」与「角色模型更接近原版那种风格」，新增 `paired` / `solo` 交替布局并把玩家重做为亮面玩具人偶风（大圆头半径 0.4 / 总高 2.12、豆形躯干、圆手套圆靴、短披风细围巾、深色描边+金色护手双刃）；原版玩家角色精确比例/配件/皮肤风格与跳台配对频率/是否单独出现均未实机核对【待验证】，我方每关 round 1–4 恰 2 solo + 2 paired 交替及模型尺寸为自洽回退数值，可能与原版不同；新材质 `MeshPhysicalMaterial` clearcoat 与 `bladeGuardMat` 的开销需在低端机帧率复核。
- 玩法与美术风险（第 8 轮）：按用户反馈「进入新的关卡后，应该是level归0」「完全仿照原版游戏，做好美术素材」，我方实现 `stageStartLevel(stage)`（首关 1 级、第 2 关起归 0，得分/宝石/生命值保留）并把全部 3D 场景/角色/道具/敌人/Boss/VFX 与 HUD/教学/商店/解锁/外壳覆盖升级为原版风亮面高饱和卡通风格 + 3 个原创 SVG 图标；原版新关卡起始等级、美术素材精确造型/比例/配色/文案与 UI 逐像素一致性均未实机核对【待验证】，我方 level=0 与全套原创程序化/CanvasTexture/SVG 素材仅为净室风格模仿（不使用原版截图/贴图/模型/Logo/文案），可能与原版不同；银白果冻中档（100–279 级）按代码阈值生效但未单独截图；新增 `MeshPhysicalMaterial` clearcoat、星爆贴图与多套主题合并几何的开销需在低端机帧率复核。
- 玩法与美术风险（第 9 轮）：按用户反馈「怪物做的再精细些，另外怪物被击飞时像原版游戏那样向上方高高的飞起来」，重做净室原创果冻/红色骷髅角魔精英几何（约 12.4k 顶点/几何，6 份共享）与高抛击飞（`ENEMY_KNOCK_GRAVITY = 16`、`vy ≈ 12.5–17.3 m/s`、峰值约 4.9–9.4 m、1.36–1.74 s 生命周期）；原版怪物精确造型/比例与击飞精确物理/规则均未实机核对【待验证】，我方数值为自洽回退，可能与原版不同；银白果冻与红色精英本轮未单独近景截图；新增顶点数与 clearcoat 材质开销需在低端机帧率复核；门板隐藏阈值收至 `z > 0.6` 消除通过后的遮挡。
- 玩法风险（第 19 轮）：新增 `level-wall` 三路全 enemy 行中仅一条弱道可斩（弱道 ≤ 墙前贪心可达×0.9，另两强道 ≥ max(weak+1, ceil(weak×1.4), …)），第 19 轮走错强道且等级不足会本局直接失败；**第 20 轮起改为扣 1 血 + 掉级 + 停顿飘字（HP 归零才失败）**，墙前 ≥9 m 必有成长门且弱道前有 2 颗引导宝石，但换道窗口在 15–23 m/s 下偏紧，补救手感需真机 / 手玩调平。20 关仅 Stage1（L1–L5）实机跑通，L6–L20 依赖 `validateStage` 与生成器静态验证。
- 技术 / 玩法风险（第 20 轮）：① 飘字显示名义掉级 `enemyHitLevelLoss(slot.level)`，当玩家等级已为 1 时仍显示 `-10 lv` 但实际 `max(1, ...)` 钳制到 1（与原版弹字表现一致，属表现与数值的名义差）；② `-N lv` 飘字依赖 Web Animations API（Chrome / Safari / Firefox 现代版本支持，无降级实现），旧浏览器上飘字可能不显示但扣血 / 掉级 / 停顿逻辑不受影响；③ 三路等级墙走错强道现在可带伤通过，连吃多次强敌会快速耗尽 3 血，补救窗口与难度平衡未长期手玩调平；④ 未重新跑整段 120s 胜利 / 失败脚本（改动前第 19 轮已验证，新分支由实机撞强敌测试覆盖）。
- 技术 / 文案风险（第 21 轮）：① 检查点横幅 `阶段 M/5 完成! +score` 在 390×844 实测最宽 `358px = max-width 358px`（贴合不溢出），但 360px 宽屏未测，且超大 `stage` 时 `baseReward = 500 + (stage-1)*100 + (round-1)*25` 的 `formatScore` 位数增长可能使横幅接近 / 超出 358 px 上限（初版集中文案 `第 1 关 · 阶段 1 完成! +500` 曾实测 `scrollWidth 411px` 溢出，故改为紧凑阶段提示）；② Boss 胜利为 Stage1 种子 `startLevel=999` + 时间轴换道脚本，Boss 失败路径未重跑（本轮未改 Boss / 失败逻辑）；③ 第 2 关以后（含 `stage ≥ 5` 轮换）HUD 关卡号仅由代码 / 静态逻辑确认，未逐关实机跑；④ 文档术语风险：旧文档「前 20 关（L1–L20）/ 20 关递进表」指 20 个**普通阶段**（4 大关 × 5 阶段），与现行 HUD「第 N 关 = 一大关（5 阶段 + Boss）」语义不同，阅读历史轮次描述时以第 3.8 / 5.0 节命名映射为准，避免再把「阶段完成」误读为「关卡 +1」。
- 美术 / 渲染风险（第 22 轮）：① 共享宝石改为 5 段高饱和渐变 + `emissive 0xc21cff @ 0.3` + `NormalBlending` 有色光晕后，各主题光照（`skyport` sun 2.8 / `sunset` 2.9 / `jade` 2.7）与 ACES 映射下的峰值亮度未逐项量化，仅在 1280×720 与 390×844 实机目视确认无灰白团、色彩饱和；真机高亮度屏 / 低端机 GPU 下是否再次泛白或出现 `flatShading` 切面闪烁需复核；② 跳台弧线宝石与终点宝石共用外 / 内核材质（跳台 halo 共享材质 scale 1.48、终点无 halo），本轮仅截图赛道首组宝石，未单独逐项核对跳台 / 终点宝石的画面表现；③ 手机视口未整段跑，真机触控 / iOS Safari 音频 / 低端机帧率与内存稳定性未测；`createGemAuraTexture()` 256×256 CanvasTexture 由 `this.track` 释放，无每帧分配，但低端机 clearcoat + 透明光晕的填充开销仍需实测。
- 美术 / 渲染风险（第 23 轮）：① 移除宝石光晕后，远距离宝石在雾 / 三主题亮背景（`skyport` 亮青蓝、`sunset` 桃橙、`jade` 靛蓝→薄荷）与不同屏幕亮度下的可见性未量化，仅 1280×720 / 390×844 实机目视确认更亮、纯色、无光雾；纯色玫粉 `0xff5ad2` + `emissive 0xff2fbc @ 0.42` 在三主题光照 / ACES 映射下的峰值亮度未逐项量化，未做像素级色彩测量；② 跳台弧线宝石与终点宝石共享新纯色外 / 内核材质，但本轮仅截图赛道首组宝石，未单独截图逐项核对跳台 / 终点；③ 390×844 / 844×390 仅 smoke 三视口 + 一张 390 竖屏截图，未手机视口整段跑；本轮未整段重跑 Stage1 5 阶段 + Boss（上轮 E2E 覆盖流程逻辑）；真机触控 / iOS Safari 音频 / 低端机帧率未测；④ `flatShading` 纯色切面在低端机 GPU 上是否出现切面闪烁需复核；`gemAuraTexture` 已删除，纹理 / 材质跟踪保持 `this.track`，无每帧分配。
- 技术 / 玩法风险（第 24 轮）：① 20 关仅实机验证选关切换与第 2 关通关→第 3 关，第 1..20 关未逐关实机跑通，依赖 `validateStage(1..20)` 全 ok（0 invalid）、20 关 5 阶段序列 unique=20 与生成器确定性；② 第 20 关 Boss 通过循环回第 1 关（`selectedLevel=1`）+ `全部 20 关通过!` 横幅仅代码走查未实机；③ 390×844 / 844×390 只做选关弹窗与准备态截图 / 尺寸测量 + smoke，未在手机视口整段跑 5 阶段 + Boss，360px 宽屏未单独实测；④ 选关期间状态清理（`levelsOpen` 守卫覆盖 `update` / `handleReadyInput` / `beginRun` / `openShop` / `buyUpgrade` / `syncFreeBoost` / `claimFreeBoost` / `handleInput` / `shiftLane` / `flushQueuedShifts`，`onPause` / `onEnd` / `dispose` 调 `closeLevels(false)`）与老存档兼容（缺 `selectedLevel` 自动回退 1、`loadSave` 夹 1..20）需后续真机长时回归；⑤ 第 2 关通关 E2E 用种子 `selectedLevel=2` + `startLevel=999` 与脚本换道，不代表默认存档难度的完整手感，线性曲线 `1 + 0.35 × (stage-1)` 未长期手玩调平。
- 资产风险：纯程序化几何与 CanvasTexture 在低端机上的材质/纹理开销 → 共享几何与材质、Canvas 标签纹理仅在文本变化时重绘、对象池与 30 fps 预算验收；3 个原创 SVG 图标通过 `new URL('./assets/icon-*.svg', import.meta.url).href` 由 Vite 处理 hash 与子路径。
- 未决问题：是否需要新增第 4 套主题；是否需要调整商店外观价格；发布后的真机触控手感与音频策略复核；原版血量/停顿机制与实际手感复核；原版跳台精确飞行高度/弧度/滞空时间与解锁进度界面实机核对后是否调整回退数值与视觉细节；原版角色精确比例/配件/皮肤风格与原版跳台配对频率/是否单独出现实机核对后是否调整第 7 轮回退数值与模型细节；原版新关卡起始等级与美术素材精确风格/配色/文案实机核对后是否调整第 8 轮 level=0 与原创美术方案。
- 真机未决：iOS Safari 首次手势音频策略、Android 真机滑动阈值手感、低端机实际帧率（smoke 的无头触摸模拟不覆盖真机）。

## 13. 原创性与合规检查

- [x] 原版截图只留在 `analysis/`
- [x] 模型 / 音效 / UI / 文案全部原创或有授权
- [x] 没有使用原版名称、Logo、截图、音频、关卡数据
- [x] `REVIEW.md` 已记录和原版的差异
- [x] 第 4 轮 3 颗爱心生命 HUD、受击踉跄、陷阱撞碎粒子与 `hurt()` 音效均为我方原创实现；原版是否有血量及其数值仍属【待验证】
- [x] 第 5–6 轮弹簧跳台（含贴地青色光环）/上箭头牌面/弹跳飞行弧线/腾空飞行姿态与空中速度线/沿弧线同步收集的空中宝石串、通关解锁进度面板与 CSS/SVG 原创双刃角色立绘、两位通关解锁原创角色「绯樱剑客」「极光刃使」与 `jump()` 音效均为我方原创实现；不复制原版模型、贴图、界面、角色、文案或关卡数据，仅借鉴原版可见的跳台与通关解锁概念，原版跳台精确高度/弧度/时长与界面样式仍属【待验证】
- [x] 第 7 轮 `JumpLayout` / `jumpLayoutFor` 的 `paired` + `solo` 交替布局、亮面玩具人偶风玩家模型（大圆头/豆形躯干/圆手套圆靴/短披风细围巾/深色描边+金色护手双刃）、重画的 `HERO_PORTRAIT_SVG` 与 6 条皮肤 `desc` 文案均为我方净室原创实现；仅参考用户反馈的原版风格方向，不复制原版模型几何、贴图、配色数值、装扮配件或关卡配对数据；原版角色精确比例/配件/皮肤风格与跳台配对频率/是否单独出现仍【待验证】
- [x] 第 8 轮 `stageStartLevel` / `enterNextStage` 的新关卡 level 归 0 规则，以及三主题天空/地面/道路/道具/远景、亮面圆角门板、粉紫水晶、亮蓝弹簧台、纯蓝软胶人偶主角、三档敌群、青色水晶巨拳 Boss、星爆 VFX、原版风 HUD/教学/商店/解锁/外壳覆盖与 3 个原创 `assets/icon-*.svg` 均为我方净室原创实现；仅参考用户反馈的原版亮面高饱和风格方向，不复制原版截图、贴图、模型、Logo、配色数值、文案或 UI 逐像素布局；原版美术精确造型/比例/配色/文案与 UI 一致性、新关卡起始等级仍【待验证】
- [x] 第 9 轮精细化果冻/红色骷髅角魔精英几何（五官/手指/肌肉/弯角/顶点色合并单 mesh）、亮面 clearcoat 材质、待机挤压拉伸摆动与高抛三轴翻滚/星屑拖尾 VFX、门板隐藏阈值修正均为我方净室原创程序化实现；不使用原版模型、贴图、动作关键帧或击飞物理参数，仅参考用户反馈的精细度与「向上高高飞起」方向；原版怪物精确造型/比例与击飞物理规则仍【待验证】
- [x] 第 12 轮按原版录屏复刻流程/数值结构/界面布局，仅借鉴访客可见机制；黑白格踏板、彩虹阶梯、沿坡宝石串、红橙飞龙、英雄剪影、蓝色横幅/宝箱/倍率条与升级卡等全部为我方原创程序化几何/CanvasTexture/CSS/SVG，WebAudio 合成音效与「看视频」直接发奖模拟均不复制原版素材/广告/内购；原版录屏只留 `analysis/recordings/`（ignored，不提交）；第 16 轮已删除终点飞龙
- [x] 第 16 轮「棱镜星旅」原创美术：三主题 / 棱晶游侠 / 软糖星兽 / 暮星甲兽 / 星核巨像 / 道具 / VFX / UI 全部由 three.js / Canvas / CSS 原创程序化重绘，去龙终点仅星徽 / 星环纹；自有配色 tokens 与 ≥3 组差异见第 7.0 节；AI 概念参考 4 张（`hy-image-3.5-official`，2026-12-25，纯原创文字 prompt，`referenceCount = 0`，记录见本地 `analysis/art-wb/CANDIDATES.md`）仅作只读参考，未作为游戏资产提交或构建，未上传原版截图 / 录屏帧 / 第三方 IP 图；已按 `docs/tools/original-art.md` 完成并排复核（见 `REVIEW.md`「同风格原创美术复核」）
- [x] 第 17 轮 7 母题原创关卡：段长 / 布局 / 组合 / 顺序 / 数值表 / Boss 段 / `validateStage` 全部自有原创，无授权使用数据；每轮 ≥2 抽象差异点与逐项登记见第 5.0 节；`ANALYSIS.md` 只有抽象机制与节奏拆解，无原版地图 / 布局 / 序列 / 整表数据；未 1:1 复刻或脚本批量迁移原版关卡（见 `REVIEW.md`「关卡数据与节奏复核」）
- [x] 第 18 轮地图色调回旧：按用户反馈将三主题环境恢复晴空港 / 赤霞谷 / 碧晶涧旧色板与旧 `THEME_LOOKS`，保留第 16 轮新几何造型与「棱镜星旅」角色 / 怪物 / Boss / 皮肤武器配色及去龙星徽终点；门 / 跳台 / 陷阱 / 阶梯 / 宝石均按旧色系原创程序化调整，无原版贴图 / 素材 / 角色 / Logo，AI 概念参考仍仅本地只读 4 张未变（见 `REVIEW.md`「同风格原创美术复核」）
- [x] 第 18 轮关卡第二版：第二版 7 母题 / R1–R5 配方 / 段长 `[244,256,268,252,276]` / 新间距与 `validateStage` / 池扩容全部自有原创，仅复用 `TrackEvent` 事件类型；无授权使用数据，未复制原版布局 / 坐标 / 障碍组合 / 关卡序列 / 数值表，未脚本批量迁移；每轮 ≥2 抽象差异点与逐项登记见第 5.0 节（见 `REVIEW.md`「关卡数据与节奏复核」）
- [x] 第 18 轮原版分析阻塞记录（2026-12-25）：`google-play-proxy.ps1 -On` 开启仅用于联网访问（Clash 7897，play.google.com 经代理可达），不抓包 / 不拉 APK / 不解包 / 不反编译；MuMu VM0 `io.supercent.hitrun` 10.10.0 因 PairIP `libpairipcore.so SIGSEGV` 启动即崩溃，未解包 / 未绕过；改用 Google Play 游戏 PC 进入游戏后被离线奖励弹窗 + 顶部 AdMob 广告遮挡且关闭 X 被遮挡，遵循净室**未点广告 / 激励视频 / 内购、未用广告拦截或跳过**，未录到可用新关卡；已关闭游戏并 `proxy -Off` 恢复系统代理、关闭 MuMu VM0；分析与复核仅用已录 `original_stage1_2026-12-25.mp4` / `original_stage2_2026-12-25.mp4` 逐帧抽象观察（`analysis/round18/s1m1..s2m2.jpg`，本地 ignored），广告未进核心证据；原版第 3 关及 Boss 关仍未录屏【待验证】
- [x] 第 19 轮原版采集二次尝试与阻塞（2026-12-26）：`google-play-proxy.ps1 -On` 开启（Clash 7897，play.google.com 经代理可达），**代理仅用于联网访问，不抓包 / 流量分析、不拉 APK / OBB、不解包 / 反编译、不绕过区域 / 登录 / 广告 / 内购**；Play Games PC 原版（快捷方式「碰撞与逃跑：独行」，crosvm 831×1400）启动成功，但窗口仍被「当你不在时 120 双倍」离线奖励弹窗 + 顶部 AdMob 广告（Peppa Learning / Reddit 等轮播）遮挡，仅可见「双倍」激励视频按钮，关闭区被广告覆盖；额外排查 Play Games PC 自带 `current/emulator/adb.exe` 与 host `adbproxy.exe listen 6520 38068`，`adb connect localhost:6520` / `127.0.0.1:38068` 均 `offline`（重启 Google adb server 后仍 offline；guest 日志 adbproxy 服务周期退出重启），无法 `adb shell input/screencap`；`SendInput` 鼠标点击（宝石 / 时钟 / 弹窗外）与键盘 VK_BROWSER_BACK / ESC / BACKSPACE 对弹窗均无效；MuMu VM0 冷启原版 10.10.0 仍 PairIP `libpairipcore.so SIGSEGV`。**按净室未点广告 / 激励视频、未拦截广告、未绕过登录 / 广告**，已 Alt+F4 关游戏、`google-play-proxy.ps1 -Off` 恢复系统代理、`adb kill-server`；广告不进核心证据。可用原版素材仍为已录 `original_stage1_2026-12-25.mp4`（165s）/ `original_stage2_2026-12-25.mp4`（82.5s）与 12 张 Google Play 商店实机截图 `analysis/reference/gp-01..12.jpg`（仅抽象观察），**未提取原版坐标 / 关卡布局 / 组合 / 序列 / 数值表**；原版第 3 关以后实机未采集到，本轮「前二十关」全部为我方基于原版抽象机制 / 节奏 / 难度曲线的原创递进设计，无授权数据【待验证】
- [x] 第 19 轮前 20 关原创性与授权登记：`LEVEL_PROGRESSION` 20 关、`level-wall` 母题与公平性公式、`validateStage` 更新、`world.ts` 池微调全部自有原创，无授权使用数据；20 关每关 ≥2 抽象差异点、逐项登记见第 5.0 节；未 1:1 复刻原版关卡，未脚本批量迁移；`ANALYSIS.md` 仅抽象机制 / 节奏拆解与不可复用清单（见 `REVIEW.md`「关卡数据与节奏复核」）
- [x] 第 20 轮第三方通关录屏来源与合规（2026-12-26）：按用户要求自行搜索原版通关录屏（YouTube）。YouTube 直连被阻断（`www.youtube.com` 000），本机 Clash 7897 节点失效（代理访问 Bing 502、google/youtube 000），Bing / 百度 / 搜狗对游戏关键词返回无效结果；360 搜索与 Bilibili 直连可用。在 Bilibili 找到原版通关录屏 `BV16g41197Zs`「Solo Leveling: Hit & Run」（UP：每日休闲小游戏，2022-06-13 发布，时长 6:10 / 370s，360×640），仅下载到本地 `games/blade-rush/analysis/recordings/thirdparty_bili_BV16g41197Zs.mp4`（ignored）与 `analysis/round20/` 分析拼图 / 关键帧（`bili_sheet.jpg`、`bili_1fps_0..2.jpg`、`bili_mA/B/C.jpg`、`hud_all.jpg`、`source_bili_view.json`）。**该录屏为第三方转载，仅作抽象机制 / 节奏分析，不提交、不入库、不作为游戏素材、不等同于直接实机捕获原版**；未提取原版坐标 / 关卡布局 / 障碍组合 / 关卡序列 / 整表数值 / 生成表，不可复用清单不变（见第 13 节与 `analysis/ANALYSIS.md` 第 13.7 / 14.2 节）。
- [x] 第 20 轮抽象观察摘要与自研改进：STAGE 8–15 可见多生物群系（STAGE 8 青蓝冰城、13 紫夜、14 青蓝、15 橙桃峡谷）、同一 STAGE 内多次「Level Completed!」奖励弹窗（宝石 507/651/670/1953 + 倍率条 x2/x3/x5/x3/x2 + No Thanks）、进入下一 STAGE 等级重置（STAGE14 606 级 → STAGE15 82 级）；STAGE 13 紫夜见橙怪长链、红色角魔 Lv10/Lv30/Lv60/Lv90 单只 / 错落 / 并排、黑色多排长刺毯、蓝箭头弹射板、弹簧跳台（线圈底座）、斜向 / 弧线粉宝石、棋盘格 + 彩虹阶梯 + 龙终点，且**撞到更高等级角魔时出现红色「-10 lv」飘字并继续游戏（掉等级 + 受伤停顿，不立即失败）**；STAGE 14 见巨型红色角魔 Boss 级阻挡并触发 Level Completed；STAGE 15 见斜向宝石 / 散刺排 / 橙怪链 / 红角魔。我方据此在 `core.ts` / `BladeRush.ts` 实现角魔撞击扣 1 血 + 掉级 `max(10, round(敌等级×0.5))` + 0.45 s 停顿 + 红色 `-N lv` 飘字，公式与血量 / 停顿数值均为我方自洽设计，20 关正式表仍为原创递进，无授权使用数据、无美术 / 主题 / 资产变更（见第 3.7 节与 `REVIEW.md`「关卡数据与节奏复核」）。
- [x] 第 21 轮可见编号与文案语义修正（2026-12-26）：依据用户反馈仅改 `BladeRush.ts` 的 HUD 关卡号、检查点横幅、奖励面板标题与商店提示文案，使「第 N 关」与 5 阶段 + Boss 的完整关卡语义一致；**无新素材 / 授权 / 合规变更**，无新原版观察或关卡数据引用（非原版新观察，用户截图仅作反馈依据留本地 `analysis/`），关卡表 / 生成器 / 数值 / 流程 / 解锁 / 美术 / 主题 / 资产全不变，无授权使用数据（见第 3.8 / 9 节与 `REVIEW.md`「同风格原创美术复核」「关卡数据与节奏复核」）。
- [x] 第 22 轮共享钻石 / 宝石美术重做（2026-12-26）：依据用户反馈「现在钻石加上光圈后颜色看起来不好看，有灰白感，重做下美术」仅改 `world.ts` 宝石渐变顶点色（5 段高饱和 + 确定性明度 / 冷暖微差）、外 / 内核材质、新增 `createGemAuraTexture()` 洋红→紫光晕 + 细星芒、`NormalBlending` 与 halo 尺寸（1.65 / 1.48），全部为 three.js / Canvas 纯程序化原创；**无新图片 / AI 图像 / 模型 / 音频 / 资产文件、无授权变更、无合规变更**，非原版新观察（仅本地实机 before/after 截图对比，留 `analysis/round22/` 不提交），无原版素材、无描摹 / 抠图 / 图生图，未复制原版宝石配色或光晕参数；关卡数据 / 生成器 / 玩法 / 数值 / 流程 / 解锁 / 其它 VFX 全不变，无授权使用数据（见第 7.0 / 9 / 11 节与 `REVIEW.md`「同风格原创美术复核」「关卡数据与节奏复核」）。
- [x] 第 23 轮共享宝石纯色去光圈（2026-12-26）：依据用户反馈「现在宝石有点偏暗，把光圈去掉，把宝石做成纯色的」仅改 `world.ts`，删除 `createGemAuraTexture()` / `gemAuraTexture` / `gemHaloMat` / 宝石 halo sprite 与 `applyPrismGemGradient`，`gemOuterGeo` 改回纯 `OctahedronGeometry(0.46, 0)`，`gemOuterMat` 改纯色玫粉 `0xff5ad2` + `emissive 0xff2fbc @ 0.42` + `flatShading` 自然切面明暗，`gemInnerMat` `0xff7ae0`，全部为 three.js 纯程序化原创；**无新素材 / 新文件 / AI 图像 / 授权变更 / 合规变更**，非原版新观察（仅本地实机对比截图留 `analysis/round23/` 不提交），无原版素材、无描摹 / 抠图 / 图生图，未复制原版宝石配色或发光参数；关卡数据 / 生成器 / 玩法 / 数值 / 流程 / 解锁 / 其它 VFX 全不变，无授权使用数据（见第 7.0 / 9 / 11 节与 `REVIEW.md`「同风格原创美术复核」「关卡数据与节奏复核」）。
- [x] 第 24 轮 20 个完整关卡 / 进度保存 / 选关 UI（2026-12-26）：依据用户反馈「我在玩完第二关后发现又跳回了第一关，这是怎么回事？做个选择关卡的 ui 方便我测试不同关卡，另外我希望参考原版游戏关卡设计二十个关卡」，20 关只借鉴原版抽象机制与节奏（长蛇怪列、长刺毯、等级墙、跳台、成长门、多关卡递进），`LEVEL_NAMES` / 滑动窗口 `LEVEL_PROGRESSION[(N-1+k) % 20]` / `魔潮` 配方微调 / 线性难度 `STAGE_SCALE_STEP = 0.35` / `selectedLevel` 存档与选关弹窗全部为我方原创设计；**无原版地图 / 布局 / 坐标 / 障碍组合 / 关卡序列 / 数值表复制，无脚本批量迁移，无新素材 / 新文件 / AI 图像 / 授权变更 / 合规变更**，非原版新观察（仅本地实机截图留 `analysis/round24/` 不提交），无授权使用数据；本轮无 `world.ts` / 美术 / 音频变更，同风格原创美术复核 PASS、关卡数据与节奏复核 PASS（见第 3.9 / 5.0 / 9 / 11 节与 `REVIEW.md`）。
