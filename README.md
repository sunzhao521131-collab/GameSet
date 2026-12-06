# GameSet

基于 three.js 的浏览器小游戏合集，发布在 GitHub Pages，打开就能玩。

## 本地开发

需要 Node.js 20.19 及以上的 20.x，或者 22.12 及以上的版本（这是 Vite 8 的要求）。

```bash
npm install
npm run dev
```

启动后终端会打印地址，默认是 <http://localhost:5173/>（端口被占用时会自动换一个）：

- 首页：`/`
- 某个游戏：`/games/<id>/`

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发服务器，改完代码自动刷新 |
| `npm run typecheck` | 只做类型检查 |
| `npm run build` | 类型检查，然后构建到 `dist/` |
| `npm run preview` | 在本地预览 `dist/` 里的构建结果 |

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
│   └── dodge/              示例游戏「方块躲避」，也是新游戏的模板
├── public/                 网站图标和 .nojekyll
├── .github/workflows/      发布流程
└── tools/                  本地工具链：不进仓库，也不进网站
```

## 新增一个游戏

1. 复制 `games/dodge/`，把文件夹名改成游戏的 id。id 建议只用小写字母、数字和连字符。它就是发布后的地址，定了以后不要改。
2. 修改 `game.json`。
3. 修改 `main.ts`，把 `Dodge` 换成你自己的游戏类。
4. 把 `thumbnail.webp` 换成你自己游戏的截图：16:9，宽度 960 左右。

不需要改任何配置。`games/<id>/index.html` 会自动成为页面入口，首页会自动出现这张卡片。

### game.json

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 游戏名 |
| `description` | 是 | 一两句话介绍玩法，显示在首页卡片上 |
| `thumbnail` | 否 | 缩略图的文件名，相对游戏文件夹。不写时首页用渐变色占位 |
| `tags` | 否 | 标签数组 |
| `order` | 否 | 首页排序，数字小的排在前面。不写时按标题排序 |
| `controls` | 否 | 操作说明，显示在开始面板上 |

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

- **不要写以 `/` 开头的路径。** 站点挂在 `https://<用户名>.github.io/<仓库名>/` 下，不在根路径上。加载模型、贴图、音频时写成 `new URL('./coin.glb', import.meta.url).href`。
- 模型请用自包含的 `.glb`，贴图和缓冲区都嵌在文件里。
- 开发过程中的分析产物可以放在 `games/<id>/analysis/`。这个目录既不进仓库，也不会被构建。

## 发布

推送到 `main` 分支后，GitHub Actions 会自动做类型检查、构建，然后发布到 GitHub Pages。Pull Request 只构建，不发布。

首次使用时需要开启 Pages：发布流程会尝试自动开启。如果第一次部署时报 Pages 未启用，请到仓库的 Settings → Pages，把 Source 设为 **GitHub Actions**。

线上地址是 `https://<用户名>.github.io/<仓库名>/`。本地想模拟这个子路径时：

```bash
SITE_REPO=<仓库名> npm run build
SITE_REPO=<仓库名> npm run preview
```

## tools/

`tools/` 存放本地的开发工具链（比如 `craft-anything`、`earshot`）。它体积很大，而且里面的工具各有自己的 git 仓库。

`.gitignore` 默认忽略 `tools/` 下除 `tools/scripts/` 以外的所有内容，网站构建也不会读取这个目录。
