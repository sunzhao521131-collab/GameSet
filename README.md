# GameSet

基于 three.js 的浏览器小游戏合集，发布在 GitHub Pages，打开就能玩。

发布门槛：每款游戏必须同时支持桌面（键鼠）和**手机（触屏）**；手机不能玩，就不算完成、不能发布。未达标的现有游戏见 [开发状态板](docs/ROADMAP.md)。

## 本地开发

需要 Node.js 20.19 及以上的 20.x，或者 22.12 及以上的版本（这是 Vite 8 的要求）。

```bash
npm install
npm run dev
```

启动后终端会打印地址，默认是 <http://localhost:5173/>。同一个项目根目录已有 dev server 时，Vite 8 会拒绝再开一个；请共用已有地址，或给新会话用独立 worktree。

- 首页：`/`
- 某个游戏：`/games/<id>/`

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发服务器，改完代码自动刷新 |
| `npm run typecheck` | 只做类型检查 |
| `npm run build` | 类型检查，然后构建到 `dist/` |
| `npm run preview` | 在本地预览 `dist/` 里的构建结果 |
| `npm run check` | 仓库级检查 + 文档链接/模板检查 |
| `npm run check:game -- <id>` | 单款游戏 G0–G4 门禁 |
| `npm run check:game -- <id> --gate G5 --local` | 发布门禁：构建产物 + 本地分析 + smoke 报告（报告缺失只警告） |
| `npm run check:dist` | 审计 `dist/`：路由、资源引用、源码/密钥泄漏 |
| `npm run smoke -- <id> --build` | 重新构建后跑桌面 + 手机竖屏/横屏 smoke 截图 |
| `npm run new:game -- <id> "中文名"` | 从 `dodge` 生成新游戏骨架和文档模板 |
| `npm run analyze -- <id> <URL>` | 建分析目录、craft-anything 调用和复核包骨架 |
| `npm run analyze -- <id> --mini-game "名称"` | 微信小游戏：只建分析目录和文档骨架（截图 + 试玩） |
| `npm run handoff -- <id>` | 写会话交接 `analysis/SESSION.md` |
| `npm run release -- --site-repo <仓库名> <id>` | 按子路径构建 + 审计产物，不 push |
| `npm run status` | 查看所有游戏的门禁和状态；`--write` 更新状态板 |

## 目录结构

```
├── index.html              首页入口
├── hub/                    首页的逻辑和样式
├── shared/                 所有游戏共用的外壳
│   ├── mountGame.ts        渲染器、主循环、开始 / 暂停 / 结束、重开、最高分
│   ├── Input.ts            键盘 + 指针（鼠标和触摸）
│   ├── Overlay.ts          面板和 HUD
│   ├── meta.ts             game.json 的类型
│   ├── strings.ts          外壳的全部文案
│   └── *.css               配色变量和外壳样式
├── games/
│   ├── boxhead/            BoxHead 僵尸生存：俯视角射击，支持单人和本地双人
│   ├── dodge/              示例游戏「方块躲避」，也是新游戏的模板
│   ├── gt-fortune/         超跑发财记：赛博霓虹公路算术门跑酷 + 超跑车库收藏
│   ├── hole-feast/         黑洞吞城：操控黑洞吞噬海岛小城
│   ├── merge-snake/        翻倍贪吃蛇：数字方块合成，无尽 / 熔岩 / 迷宫三模式
│   ├── neon-rush/          霓虹狂飙：赛博朋克都市竞速
│   ├── snake-guard/       巨蛇来袭：圆台守门射击，技能三选一
│   └── waterslide/         水滑道竞速：四种动物骑手在天空滑道上竞速
├── docs/                   开发流程、模板、工具说明与状态板
├── public/                 网站图标和 .nojekyll
├── .github/workflows/      发布流程
└── tools/                  本地工具链：除 tools/scripts/ 外不进仓库，也不进网站
```

## 新增一个游戏

完整的「分析原版（网页抓取 / 微信小游戏截图 + 试玩）→ 写策划实施方案 → 用 Forma / Earshot 制作 → 验证 → 发布可玩版本」流程见 [docs/game-development-workflow.md](docs/game-development-workflow.md)。下面只是最少的接入步骤。

同时开多个会话开发不同游戏时，按文档里的「并行开发」一节隔离工作区，避免互相覆盖。

分析阶段会把原版游戏链接和截图保留在 `games/<id>/analysis/`（本地，不提交），并按 `REVIEW.md` 建索引，方便复核。

1. 跑 `npm run new:game -- <id> "中文名"` 生成骨架（它会复制 `dodge` 并生成 `DESIGN.md` / `REVIEW.md` 模板）；也可以手动复制 `games/dodge/`。id 只用小写字母、数字和连字符，它就是发布后的地址，定了以后不要改。
2. 修改 `game.json`；`controls` 必须写手机触屏操作。
3. 修改 `main.ts`，把 `Dodge` 换成你自己的游戏类。
4. 把 `thumbnail.webp` 换成你自己游戏的截图：16:9，宽度 960 左右。
5. 在 390×844 和 844×390 视口各玩一局；手机不能玩就不发布。

不需要改任何配置。`games/<id>/index.html` 会自动成为页面入口，首页会自动出现这张卡片。

### 现有游戏

线上站点：<https://sunzhao521131-collab.github.io/GameSet/>。`dodge`、`waterslide`、`neon-rush`、`boxhead`、`snake-guard`、`merge-snake`、`hole-feast`、`gt-fortune` 均已发布。线上是已部署版本，不一定包含当前工作区的改动。旧链接 `/games/snakeVsHuman/` 会自动跳转到 `/games/snake-guard/`。

- **方块躲避**：左右移动躲开迎面滚来的方块，坚持越久分越高。
- **超跑发财记**：赛博黄昏的霓虹公路上冲过 +/−/×/÷ 门，把身价一路滚大；终点卖车换现金或收藏超跑，8 辆原创超跑等你集齐。手机点屏幕左右两半换道，按住持续转向，也可以拖动。
- **水滑道竞速**：奶牛、小猪、兔子、小狗四种动物骑手坐在浮圈里，从天空中的蓝白半管滑道一路冲下。← → / A D 转向，空格跳跃抄近路；撞到一起会把对方挤下滑道，贴着墙沿滑太久还会翻出去。手机版按住屏幕左右拖动转向，点屏幕上半部分跳跃。名次、用时、速度和 KO 数都会显示在 HUD 上。
- **霓虹狂飙**：赛博朋克都市竞速，闪避铁锤、尖刺和涡轮，踩加速带抢名次，放氮气冲刺挑战终点 Boss。手机按住屏幕拖动转向、按住加速，点 HUD 上的氮气按钮。
- **BoxHead 僵尸生存**：俯视角僵尸生存射击，捡起场地里的十种武器，顶住一波波僵尸，支持单人和本地双人。
- **巨蛇来袭**：站在圆台上朝巨蛇自动开火，把蛇身上的数字一个个打到零；捡技能卡滚火力，放冲击波清场。手机按住屏幕拖动瞄准。
- **翻倍贪吃蛇**：吃数字方块让贪吃蛇翻倍长大，相同数字两两合成；无尽、熔岩、迷宫三种模式。手机按住屏幕拖动转向，按住左下角冲刺。
- **黑洞吞城**：操控黑洞吞掉整座海岛小城，从行人、汽车一路吞到摩天楼；两分钟里和七个对手比谁吞得多。手机按住屏幕拖动。

### game.json

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 游戏名 |
| `description` | 是 | 一两句话介绍玩法，显示在首页卡片上 |
| `thumbnail` | 否 | 缩略图的文件名，相对游戏文件夹。不写时首页用渐变色占位 |
| `tags` | 否 | 标签数组 |
| `order` | 否 | 首页排序，数字小的排在前面。不写时按标题排序 |
| `controls` | 发布必填 | 操作说明，显示在开始面板上；**必须包含手机触屏操作** |

### 游戏怎么写

```ts
// games/<id>/main.ts
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { MyGame } from './MyGame';

mountGame(meta, (ctx) => new MyGame(ctx));
```

`mountGame` 负责画布、渲染循环、尺寸自适应、开始 / 暂停 / 结束面板和最高分。游戏只需要提供一个场景、一个相机和一个 `update`：

```ts
import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';

export class MyGame implements GameModule {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);

  constructor(private readonly ctx: GameContext) {}

  onStart() {
    // 每局开始时调用（包括重开），在这里把场景恢复到初始状态
  }

  update(dt: number, time: number) {
    // 每帧调用：dt 是距上一帧的秒数（最长 0.05），time 是本局已经进行的秒数
    const { input } = this.ctx;
    input.down('ArrowLeft'); // 此刻是否按着
    input.pressed('Space'); // 这一帧是否刚按下
    input.axisX(); // 左右方向：-1、0、1
    input.pointer; // 指针位置和是否按着

    this.ctx.setScore(123); // 更新分数
    this.ctx.end(); // 结束本局
  }

  dispose() {
    // 释放几何体和材质
  }
}
```

外壳已经处理好的事情：

- 按 `P` 或 `Esc` 暂停，切到别的标签页时自动暂停。面板上有"继续"和"再来一局"。
- 最高分按游戏保存在浏览器的 localStorage 里，通过 `ctx.best` 读取。
- HUD 的内容放进 `ctx.hud`。用 `createStat('得分')` 可以创建一项带标题的数值。
- 画布尺寸变化时自动更新相机的宽高比。需要重新取景时写 `ctx.on('resize', () => { … })`。
- `ctx.end()` 之后默认再播放 0.6 秒收尾画面，然后才显示结束面板。在游戏类上设置 `outro` 可以调整这个时长。

### 约定

- **每款游戏必须同时支持桌面和手机触屏。** 发布前在 390×844 和 844×390 视口各玩一局；手机不能玩就不发布。
- **不要写以 `/` 开头的路径。** 站点挂在 `https://<用户名>.github.io/<仓库名>/` 下，不在根路径上。加载模型、贴图、音频时写成 `new URL('./coin.glb', import.meta.url).href`。
- 模型请用自包含的 `.glb`，贴图和缓冲区都嵌在文件里。
- 开发过程中的分析产物可以放在 `games/<id>/analysis/`。这个目录既不进仓库，也不会被构建；原版链接和截图按 `REVIEW.md` 建索引，方便复核。

## 开发文档

- [AI 代理约定](AGENTS.md)
- [完整开发流程](docs/game-development-workflow.md)
- [分析模板](docs/templates/ANALYSIS.md) / [设计模板](docs/templates/DESIGN.md) / [复核包模板](docs/templates/REVIEW.md) / [会话交接模板](docs/templates/SESSION.md)
- [craft-anything](docs/tools/craft-anything.md) / [Forma](docs/tools/forma.md) / [Earshot](docs/tools/earshot.md)
- [自动化检查与脚本](docs/tools/checks.md)
- [开发状态板](docs/ROADMAP.md)

## 素材生成

`waterslide`、`neon-rush` 和 `gt-fortune` 的模型和音效都是本地生成的，产物已经提交进仓库，**玩游戏和构建时不需要这些工具**。

### Forma（3D 模型）

Forma 是一个本地的 3D 建模引擎，用声明式语言写模型，导出 glTF/GLB。示例源文件在 `games/waterslide/models/src/`、`games/neon-rush/models/src/` 和 `games/gt-fortune/models/src/`，编译产物在各自的 `models/out/`。滑道上的四位骑手是四份独立的模型：`racer_cow`、`racer_pig`、`racer_rabbit`、`racer_dog`，另外还有 `palm` 和 `finish_arch`。

```bash
npm i -g forma-3d                              # 只需要装一次
node games/waterslide/models/build.mjs          # 编译全部模型
node games/waterslide/models/build.mjs --only palm   # 只编译一个
```

四视图预览图会写到 `models/out/preview/`。源文件里可以用 `hex("#RRGGBB")` 写设计稿上的颜色，构建脚本会换成 glTF 需要的线性值。

### Earshot（音效）

音效由 `tools/earshot` 生成，输出到各游戏的 `audio/` 目录（如 `games/waterslide/audio/`、`games/neon-rush/audio/`、`games/gt-fortune/audio/`）。仓库里已经有 mp3/ogg/flac 成品，不需要重新生成；想换音色时可以这样：

```bash
tools/scripts/earshot-run.sh sounds --search splash
tools/scripts/earshot-run.sh make "water splash" --sound splash/big -o games/waterslide/audio/splash.mp3
```

游戏代码通过 `new URL('./audio/splash.mp3', import.meta.url).href` 引用，Vite 会把它们打包到 `dist/assets/`。

### Craft Anything

`tools/craft-anything` 也能用文字生成 GLB（走 fal.ai 的 Tripo，需要 API key 和额度）。它的 CLI 在 `tools/craft-anything-cli/craft-anything-cli.exe`，调用前需要设置 `FAL_KEY`，并且项目要允许生成素材。本机没有配置这个 key，所以这次没有用它生成模型；它主要用来打开原版页面、确认素材生成能力，角色和滑道最终用 Forma 重建。

## 视觉参考

`waterslide` 的滑道和角色参考了 Poki 上的 Aquapark.io：宽大的半管滑道、蓝白波浪纹、漂浮在天空中的沙岛和动物浮圈。`gt-fortune` 的公路和车库机制参考了 Poki 上的 Supercar Legends（算术门、卖车/收藏），主题、模型、界面和数值都是原创的。实现时没有复制原版素材，模型、贴图和缩略图都是本地生成的。

## 发布

发布对象是**构建后的可玩版本**，不是仓库主页。**每完成一版可玩游戏就自动发布**：通过门禁后提交并合并/推送到 `main`，GitHub Actions 自动构建 `dist/` 并部署到 Pages，不需要手动上传。

发布后要用无痕窗口打开具体游戏链接复验，并更新 `docs/ROADMAP.md` 的线上链接和提交号。

当前仓库是公开仓库，按方式 A 运行，源码会随仓库公开；线上已有 `dodge`、`waterslide`、`neon-rush`、`boxhead`、`snake-guard`、`merge-snake`、`hole-feast`、`gt-fortune` 的构建。只想公开游戏、不公开源码时，按方式 B/C 迁移：

- 源码放私有仓库，用私有仓库的 Pages（是否可用取决于 GitHub 计划）；或
- 私有仓库构建后，只把 `dist/` 发布到一个公开的部署仓库（如 `GameSet-play`），源码保持私有。

发布完成的标准是别人打开具体游戏链接能玩，不是 `git push` 成功。分享时给 `.../games/<id>/` 即可。

首次使用时需要开启 Pages：发布流程会尝试自动开启。如果第一次部署时报 Pages 未启用，请到仓库的 Settings → Pages，把 Source 设为 **GitHub Actions**。

线上地址是 `https://<用户名>.github.io/<仓库名>/`。如果源码私有、用公开部署仓库发布，把 `<仓库名>` 换成部署仓库名。本地想模拟这个子路径时：

```bash
SITE_REPO=<仓库名> npm run build
SITE_REPO=<仓库名> npm run preview
```

## tools/

`tools/` 存放本地的开发工具链（比如 `craft-anything`、`earshot`）。它体积很大，而且里面的工具各有自己的 git 仓库。

`.gitignore` 默认忽略 `tools/` 下除 `tools/scripts/` 以外的所有内容，网站构建也不会读取这个目录。
