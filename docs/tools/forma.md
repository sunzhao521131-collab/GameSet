# Forma：3D 模型

Forma 是本地 3D 建模引擎，用声明式语言写模型，导出 glTF/GLB。**游戏运行时只读 `.glb`，不依赖 Forma。**

- npm 包：`forma-3d`
- 上游：<https://github.com/wrong-nebula/forma>
- 每个游戏的模型目录：`games/<id>/models/`

## 1. 安装与目录

```bash
npm i -g forma-3d
npm ls -g --depth=0 forma-3d
```

```
games/<id>/models/
├── build.mjs          编译脚本，从 waterslide / neon-rush 复制
├── src/*.forma        一个文件一个模型
└── out/
    ├── *.glb          游戏加载的模型
    └── preview/*.png  四视图预览
```

## 2. 编译

```bash
node games/<id>/models/build.mjs
node games/<id>/models/build.mjs --only car
```

构建脚本会：

- 把 `hex("#RRGGBB")` 换成 glTF 需要的线性颜色。
- 导出 `.glb` 和四视图预览。
- 检查每个部件是否水密（watertight）且没有非流形边；不合格直接报错。
- 打印部件数、三角面数和文件大小。

## 3. 写法示例

```forma
# 游泳圈小人。hex("#...") 由 build.mjs 换算成线性颜色。
float = torus(0.62, 0.20)
  | mat("float", color=hex("#3d6cff"), roughness=0.32, metallic=0.0)

body = sphere(0.30)
  | move(0, 0, 0.22)
  | mat("shirt", color=hex("#ff6b4a"), roughness=0.65, metallic=0.0)
```

## 4. 约定

- 本项目的模型约定：单位是米；导出后 Y 朝上，原点在底面中心，角色正面是 +Z。
- 每个命名部件是一个节点、一种材质，运行时可以用 `getObjectByName('部件名')` 取到。
- 模型必须自包含：贴图和缓冲区都嵌在 `.glb` 里，不要引用外部文件。
- 每个部件都必须是水密实体；`cut()` 切高顶点多边形容易产生非流形网格，挖洞用 `extrude2d(..., holes=[...])`。
- `text3d()` 只支持 A–Z、0–9 和 `- . _ :`；问号之类用 `tube()` 沿样条画。
- Forma 自己的预览图颜色偏深（它把线性值当显示色画），以 three.js 里的实际效果为准。
- 控制三角面预算：单个道具 < 2,000，主角 < 8,000，场景 < 20,000；单个 GLB 尽量 < 1 MB。需要更低时减少采样点或合并静态几何体。
- 手机性能优先：少用高面数模型、透明材质和实时阴影；能合并的静态几何体就合并。

## 5. 在游戏里加载

```ts
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const { scene } = await new GLTFLoader().loadAsync(
  new URL('./models/out/car.glb', import.meta.url).href,
);
```

- 静态模型用 `scene.clone(true)` 复制；骨骼模型用 `SkeletonUtils.clone`。
- 多个实例共享几何体和材质；需要换色时 clone 材质，不要改共享材质。
- 路径一律用 `new URL('./models/out/xxx.glb', import.meta.url).href`，**不要写以 `/` 开头的路径**。
- `dispose()` 里释放自己创建的几何体、材质和纹理；从 GLB 加载的资源也要遍历释放。

## 6. 提交

`models/src/`、`build.mjs`、`out/*.glb`、`out/preview/*.png` 都提交。预览图方便 review 和以后对比；游戏运行不需要 Forma。

## 7. 常见问题

- Forma 预览图颜色偏深，以 three.js 实际渲染为准。
- 每个部件必须水密；`cut()` 切高顶点多边形容易产生非流形网格，挖洞用 `extrude2d`。
- `text3d()` 字符集有限，问号等符号用 `tube()` 画。
- `a | add(b, at=[...])` 里 `a` 本体会留在原地，别把已经在目标位置的体当起点。
- `inset(top, 宽度, depth=正值)` 是往外凸，负值才是往里凹。
- 单个 GLB 太大时，先减少赛道/轮廓采样点，再考虑合并几何体。
- 未被游戏引用的 GLB 不要提交；定期检查 `models/out/` 和代码里的加载列表。
