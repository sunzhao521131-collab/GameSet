# GameSet 开发状态板

> 只由**发布负责人 / 整合会话**更新；其他会话只改自己的 `games/<id>/`。
> 每次阶段门禁（G0–G5）变化时更新一次，不要每个小改动都改。
> 人工列（阶段、负责人、分支、线上、备注）手写；自动列由 `npm run status -- --write` 生成。
> 线上写已部署的游戏链接；工作区未提交的改动不会自动上线。
> 最后更新：2026-12-07

## 人工状态

| id | 阶段 / 门禁 | 负责人 / 会话 | 分支 / worktree | 线上 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `dodge` | 模板 / G0 | — | `main` | <https://sunzhao521131-collab.github.io/GameSet/games/dodge/> | 新游戏模板；不要求 DESIGN/REVIEW；safe-area 待补；smoke 2026-12-07 通过 |
| `waterslide` | G5 已发布 | — | `main`（`7cb31aa`） | <https://sunzhao521131-collab.github.io/GameSet/games/waterslide/> | 1191 m 滑道 + 空中救回；2026-12-07 smoke 三视口通过；真机/Safari 音频待测 |
| `neon-rush` | G5 已发布（真机待测） | — | `main`（`e51b8ca`） | <https://sunzhao521131-collab.github.io/GameSet/games/neon-rush/> | DESIGN/REVIEW 已补；Safari 引擎声 FLAC 兜底；order 25；2026-12-07 smoke 通过；真机/Safari 待测 |
| `snakeVsHuman` | G5 已发布（id 大小写警告） | — | `main`（`9e377bb`） | <https://sunzhao521131-collab.github.io/GameSet/games/snakeVsHuman/> | 2026-12-07 smoke 通过；手机完整一局、真机未验；id 含大写，发布前未改，后续改名需保留旧链接 |
| `boxhead` | G2/G3 WIP（合规待整改） | 另一个会话 | `main`（`cccb9f6`） | <https://sunzhao521131-collab.github.io/GameSet/games/boxhead/> | 分析文档含反编译来源和本地路径、标题使用原作品牌；`main.ts` 未走 `mountGame`；缺根 DESIGN/REVIEW、`controls`、safe-area、smoke；线上为旧构建 |
| `merge-snake` | G5 已发布（新模式待实玩验收） | — | `main`（`d910a02`） | <https://sunzhao521131-collab.github.io/GameSet/games/merge-snake/> | 三模式已接线；2026-12-07 smoke 通过；三模式均可启动、无报错；第 11 节 8 组新模式验收未勾选 |
| `hole-feast` | G5 已发布（完整验收待补） | — | `main`（`2139def`） | <https://sunzhao521131-collab.github.io/GameSet/games/hole-feast/> | 缩略图已补；2026-12-07 smoke 通过；开局 HUD/计时/7 个 AI 正常；第 11 节完整一局/等级/AI/音频验收未勾选 |

## 自动事实

<!-- AUTO:START -->
<!-- 由 npm run status --write 生成，请不要手改这一段 -->

最后更新：2026-12-07

| id | 门禁 | DESIGN | REVIEW | 手机 | controls | 缩略图 | smoke | 失败 | 警告 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| boxhead | — | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | 5 | 3 |
| dodge | G0 | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | 2 | 2 |
| hole-feast | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| merge-snake | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| neon-rush | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |
| snakeVsHuman | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 1 |
| waterslide | G5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 0 | 0 |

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

1. 提交自动化层：`AGENTS.md`、`docs/`、`tools/scripts/`、`package.json`、`.github/workflows/deploy.yml`；提交前先跑 `npm run check`。
2. 提交 `neon-rush` 的 3 个文件与 DESIGN/REVIEW；`waterslide` 已提交，补一次线上复验。
3. `snakeVsHuman`：先决定 id 是否改全小写，再提交；发布前补手机竖屏完整一局。
4. `merge-snake` / `hole-feast`：实玩新模式/完整一局并勾选第 11 节验收，再提交发布；smoke 只证明能加载。
5. 修 `boxhead`：先处理反编译来源/本地路径/原作品牌，再补根 DESIGN/REVIEW、`controls`、safe-area、smoke，并决定 `mountGame` 适配或例外。
6. 真机验证：iOS Safari + Android Chrome，重点触控、音频策略、循环音残留、帧率。
7. 源码可见性已统一为公开方式 A；要私有源码再迁移 B/C 并同步文档。
