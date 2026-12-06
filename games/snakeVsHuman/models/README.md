# snakeVsHuman / models — 3D 模型

第一款游戏 *巨蛇来袭*（`games/snakeVsHuman`）的全部 3D 模型，用 [Forma](https://github.com/wrong-nebula/forma)（npm 包 `forma-3d`）的建模语言写成参数化脚本，编译成 three.js 能直接加载的 `.glb`。

![预览页里的场景](screenshots/stage.jpg)

几何全部原创；配色和原版是同一个路子（紫蛇、黄赛道、绿草地），想换肤改源文件里的 `hex("#RRGGBB")` 再重新 build 就行。原版的分析在 [../analysis/ANALYSIS.md](../analysis/ANALYSIS.md)，游戏本身的说明在 [../README.md](../README.md)。

## 目录

| 路径 | 内容 |
|---|---|
| `src/*.forma` | 模型源码，一个文件一个模型。**改模型改这里** |
| `shapes.mjs` | 算出来的轮廓：草地、河和河岸；另外给蛇的配色 |
| `build.mjs` | 编译脚本：源码 → `out/*.glb` + 四视图预览 |
| `out/*.glb` | 编译产物，游戏加载的就是它们 |
| `out/preview/*.png` | 每个模型的四视图（正视 / 侧视 / 俯视 / 轴测），Forma 自己渲染的 |
| `viewer/` | three.js 预览页（开发用，不进构建） |
| `screenshots/` | 预览页的截图 |

**赛道不在这里。** 每一关的赛道形状不同，游戏按中心线在运行时把它铺成一条带子（[`../Track.ts`](../Track.ts)），所以场地模型只有草地、河和圆台。

## 怎么用

```sh
# 1) 改完 src/*.forma 或 shapes.mjs 之后重新编译（需要 Forma：npm i -g forma-3d，实测 0.4.4）
node games/snakeVsHuman/models/build.mjs              # 全部
node games/snakeVsHuman/models/build.mjs --only tree  # 只编译一个

# 2) 在 three.js 里看实际效果
npm run dev
# 打开 /games/snakeVsHuman/models/viewer/
```

预览页有两个标签：「场景」按游戏机位摆了场地和第一种赛道，「素材」把模型摆成两排。鼠标左键拖动旋转、滚轮缩放、右键平移。地址里可以用 `?cam=x,y,z&look=x,y,z&fov=50` 指定「场景」的初始机位。

游戏运行时只需要 `out/`，不需要 Forma。

## 约定

- **单位是米**，场地、蛇、玩家都按同一套尺寸建模：圆台半径 2.9（底下一圈台阶 3.35），赛道带宽 2.0，一节蛇身宽 3.5，玩家身高 2.1。
- **导出后 y 朝上**。Forma 脚本里是 z 朝上，导出时自动转换，写脚本时不用管。
- **原点在底面中心**，模型直接放在地面上。
- **角色的正面是 +z**。`object.lookAt(目标)` 会让 +z 指向目标，所以玩家和蛇的每一节都可以直接 `lookAt` 前方。
- **每个命名部件是一个节点、一种材质**，名字就是脚本里 `name = …` 和 `mat("…")` 写的名字，`gltf.scene.getObjectByName('部件名')` 能取到。
- 高度：草地表面 0，赛道路面 0.12，圆台石面 0.55。蛇放在赛道上就是 `y = 0.12`，玩家站在 `y = 0.55`。
- 玩家的枪口在模型坐标 `(0, 1.16, 1.14)`。

在游戏代码里加载（路径写法遵循仓库的约定，不用以 `/` 开头的路径）：

```ts
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildTrack, layoutById } from './Track';

const { scene: arena } = await new GLTFLoader().loadAsync(
  new URL('./models/out/arena.glb', import.meta.url).href,
);
// 赛道带：传一种布局的中心线和配色，得到一个 THREE.Group（用完要 dispose）
scene.add(arena, buildTrack(layoutById('spiral').points, { top: 0xf6e27a, edge: 0xd9ae3c }));
```

## 模型清单

尺寸是导出后的包围盒（宽 × 高 × 长，米）。合计 12 个模型、44 个部件、7,338 个三角面、约 502 KB，其中场地占 154 KB。

| 模型 | 内容 | 尺寸 | 部件 | 三角面 |
|---|---|---|---|---|
| `arena` | 场地：草地（挖了一条河）、河岸、河面、圆台和它底下的台阶、石面里的一圈镶嵌 | 136 × 2.0 × 116 | 6 | 2,772 |
| `player` | 玩家：戴兜帽的小枪手，背着能量罐 | 0.9 × 2.1 × 1.7 | 10 | 872 |
| `snake-head` | 蛇头：眼睛、眉骨、分叉的舌头 | 4.3 × 1.9 × 6.3 | 7 | 964 |
| `snake-segment` | 一节蛇身，顶面留了放血量数字的平面 | 3.5 × 1.0 × 2.7 | 3 | 116 |
| `snake-tail` | 尾尖 | 3.5 × 1.0 × 5.1 | 3 | 80 |
| `mystery-box` | 蛇身里的"？"宝箱 | 3.4 × 1.6 × 2.7 | 4 | 1,216 |
| `tree` | 树 | 4.0 × 5.7 × 4.1 | 3 | 306 |
| `bush` | 灌木 | 3.0 × 2.0 × 2.6 | 2 | 286 |
| `rock` | 石头 | 1.8 × 1.4 × 2.4 | 1 | 98 |
| `crate` | 木箱 | 1.9 × 1.9 × 1.9 | 2 | 236 |
| `crystal` | 蓝色水晶（掉落物） | 1.0 × 1.7 × 0.9 | 1 | 24 |
| `orb` | 能量球（掉落物） | 1.4 × 1.0 × 1.4 | 2 | 368 |

蛇身用同一个模型沿赛道复制：游戏里是三个 `InstancedMesh`（底板、鳞片、顶盖各一个），颜色走 `instanceColor`，被打中的节段变红只改那一个实例。相邻两节中心间距 2.6，蛇头中心到它后面第一节 3.4，尾尖到最后一节 2.8。血量数字不在模型里，由游戏画在叠加画布上，贴在离路面 1.03 高的位置。

树、石头、灌木在开局时按固定的随机种子撒在草地上，避开每一种赛道和河，再按材质合并成几个网格。

## 赛道

赛道的形状写在 [`../Track.ts`](../Track.ts)：每一种布局是一串中心线上的采样点（`{ x, z }`，**从入口排到圆台旁**，也就是蛇前进的方向），蛇沿着它爬，`buildTrack()` 照它铺出一条带底、带侧壁、两头圆头的带子。两者用的是同一串点，所以永远对得上。

| 布局 | 入口 | 形状 |
|---|---|---|
| `spiral` 螺旋 | 左上，从画面外进来 | 圆角方形的螺旋，顺时针转两圈，最后一段弯钩绕到圆台右上 |
| `loop` 回环 | 左下 | 贴着圆角方形逆时针绕大半圈，拐进去掉个头，再贴着圆台绕四分之三圈 |
| `mirror` 倒螺旋 | 左下 | 螺旋上下翻转 |

带子半宽 1，连描边 2.44；相邻两条带子的中心线隔 3.2，中间露出 0.76 米草地。想加一种布局，在 `Track.ts` 里用 `line()` 和 `arc()` 拼出一串点，再加进 `LAYOUTS` 就行，场地和蛇都不用动。

## 写 Forma 脚本时要知道的

`.forma` 文件用的是 Forma 的 Forma-Pipe 语言，另外有三种写法是 `build.mjs` 预处理时替换掉的：

| 写法 | 含义 |
|---|---|
| `# …` | 注释（这是 Forma 自带的语法，到行尾为止） |
| `hex("#7ACB33")` | 设计稿上的 sRGB 颜色。glTF 的颜色是线性值，直接填 sRGB 会偏亮，所以由 build 换算 |
| `{{名字}}` | `shapes.mjs` 里同名函数返回的内容：`groundOutline`、`riverBank`、`riverWater` 是点列，`snakePalette` 是蛇的几个颜色和缩放 |

踩过的坑：

- Forma 命令行的 `--render` 只渲染最后一个部件。多部件的预览要用库的 `exportScenePngBytes()`，`build.mjs` 是这么做的。
- Forma 自己渲染的预览图颜色偏深，因为它把线性值直接当显示色画了。以 three.js 里的效果为准。
- `cut()` 去切顶点很多的多边形（上百个点）会得到非水密的网格，报 `non-manifold` 或 `self-intersecting`。要挖贯通的洞，用 `extrude2d(轮廓, z0, z1, holes=[洞])`，场地上的河就是这么挖的。
- `a | add(b, at=[…])` 里 `a` 本体会留在原地，只适合拿"本来就在那个位置"的体当起点。
- `inset(top, 宽度, depth=正值)` 是往外凸，负值或省略才是往里凹。
- `text3d()` 不支持问号（只有 A–Z、0–9 和 `- . _ :`），宝箱上的"？"是用 `tube()` 沿样条画的。
- 每个部件都必须是水密的实体，`build.mjs` 会检查，不合格就不导出。

## 相关脚本

| 脚本 | 用途 |
|---|---|
| `models/build.mjs` | 编译模型，见上 |
| `tools/scripts/sheet.ps1` | 把几张四视图预览的同一个视图拼成一张图，省得一张张翻 |
| `tools/scripts/browser-shot.mjs` | 用独立的临时无头 Chrome 打开网页、操作、截图，并收集控制台报错；不占用 ZCode 自带的自动化浏览器 |

```sh
# 把蛇的三个模型的轴测图拼成一张
powershell -File tools/scripts/sheet.ps1 -Out sheet.png -View iso \
  -Inputs "games/snakeVsHuman/models/out/preview/snake-head.png;games/snakeVsHuman/models/out/preview/snake-segment.png"

# 给预览页截图（开发服务器要先跑起来）
node tools/scripts/browser-shot.mjs --url http://localhost:5173/games/snakeVsHuman/models/viewer/ \
  --out shots --step "shot:stage" --step "click:[data-mode=shelf]" --step "shot:shelf"
```

![素材架](screenshots/shelf.jpg)
