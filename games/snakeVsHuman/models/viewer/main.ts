import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildTrack, layoutById, TrackPath, type Layout } from '../../Track';

/**
 * 模型预览页（开发用：不算一个游戏，也不进构建）。
 *
 * 把 out/ 里由 Forma 导出的模型在 three.js 里摆出来，看它们在游戏引擎里的实际效果：
 * 「场景」按游戏机位摆一个第一关的场地，「素材」把模型排成一排，随便转着看。
 *
 * 启动：npm run dev，然后打开 /games/snakeVsHuman/models/viewer/
 * 改了 src/*.forma 之后先 node games/snakeVsHuman/models/build.mjs，再刷新这个页面。
 */

/** out/ 里的模型，和 src/*.forma 一一对应 */
const MODEL_NAMES = [
  'arena',
  'player',
  'snake-head',
  'snake-segment',
  'snake-tail',
  'mystery-box',
  'tree',
  'bush',
  'rock',
  'crate',
  'crystal',
  'orb',
] as const;

type ModelName = (typeof MODEL_NAMES)[number];
type Models = Record<ModelName, THREE.Group>;

/** 「素材」里单独摆出来的模型。场地太大，只在「场景」里看 */
const SHELF_ITEMS: readonly ModelName[] = [
  'player',
  'snake-head',
  'snake-segment',
  'snake-tail',
  'mystery-box',
  'crate',
  'tree',
  'bush',
  'rock',
  'crystal',
  'orb',
];

/** 一组机位：相机位置、看向的点、竖直方向的视场角 */
interface Shot {
  readonly position: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly fov: number;
}

/** 游戏机位：视场角 50°，俯角约 72°。圆台在画面正中，上下各能看到二十米的地面 */
const GAME_SHOT: Shot = {
  position: new THREE.Vector3(0, 46, 15),
  target: new THREE.Vector3(0, 0, 0.5),
  fov: 50,
};

const SHELF_SHOT: Shot = {
  position: new THREE.Vector3(0, 17, 27),
  target: new THREE.Vector3(0, 0.8, -2.5),
  fov: 45,
};

/** 地址栏里可以用 ?cam=x,y,z&look=x,y,z&fov=50 指定「场景」的初始机位，方便把某个细节的链接发给别人 */
function shotFromSearch(fallback: Shot): Shot {
  const search = new URLSearchParams(location.search);
  if (!search.has('cam')) return fallback;
  return {
    position: new THREE.Vector3(...search.get('cam')!.split(',').map(Number)),
    target: new THREE.Vector3(...(search.get('look') ?? '0,0,0').split(',').map(Number)),
    fov: Number(search.get('fov') ?? fallback.fov),
  };
}

/** 赛道路面的高度（草地表面是 0） */
const TRACK_TOP = 0.12;
/** 圆台石面的高度 */
const PLATFORM_TOP = 0.55;
/** 相邻两节蛇身中心的间距：节长 2.4 加一条 0.2 的缝 */
const SEGMENT_PITCH = 2.6;
/** 蛇头中心到它后面第一节中心的距离：蛇头半个身长加一节半个身长 */
const HEAD_LENGTH = 3.4;
/** 蛇身顶面（放数字的那块平面）离蛇身底面的高度 */
const SEGMENT_TOP = 1.032;
/** 蛇的整体缩放（和 src/*.forma 里的 kBody 一致）：宽度乘以它 */
const BODY_SCALE = 1.25;
/** 蛇身各节的血量样本，只是用来看数字在顶面上长什么样 */
const SAMPLE_HP = [512, 388, 256, 190, 164, 132, 118, 96, 84, 72, 64, 58, 52, 48, 44, 40, 36, 34, 30, 28];

/** 可复现的伪随机数：同一个种子每次摆出一样的场景，方便前后对比 */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    MODEL_NAMES.map(async (name) => {
      const url = new URL(`../out/${name}.glb`, import.meta.url).href;
      const { scene } = await loader.loadAsync(url);
      scene.traverse((object: THREE.Object3D) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      return [name, scene] as const;
    }),
  );
  return Object.fromEntries(entries) as Models;
}

/** 数一个模型（或一组模型）里一共有多少个三角面 */
function countTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((object: THREE.Object3D) => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry;
    total += Math.floor((geometry.index?.count ?? geometry.attributes.position.count) / 3);
  });
  return total;
}

/** 蛇身顶面上的血量数字：画在一块小画布上，贴成一张平放在顶面上的薄片 */
function createNumberLabel(text: string): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器不支持 2D 画布');

  context.font = '900 200px "Arial Rounded MT Bold", "Segoe UI", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 36;
  context.strokeStyle = '#2a1540';
  context.strokeText(text, 256, 168);
  context.fillStyle = '#ffffff';
  context.fillText(text, 256, 168);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // 薄片平放之后，贴图的"上"指向模型的正面（+z），和俯视镜头看到的"上"一致，数字才是正的
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9 * BODY_SCALE, 1.19 * BODY_SCALE),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  label.rotation.x = -Math.PI / 2;
  label.position.y = SEGMENT_TOP + 0.02;
  label.renderOrder = 1;
  return label;
}

/** 一块地面上可以放东西的区域：x、z 各自的范围 */
interface Zone {
  readonly x: readonly [number, number];
  readonly z: readonly [number, number];
}

/** 在区域里随机摆 count 个模型。accept 用来避开赛道这类不能压的地方 */
function scatter(
  parent: THREE.Object3D,
  model: THREE.Object3D,
  count: number,
  zone: Zone,
  scale: readonly [number, number],
  random: () => number,
  accept?: (x: number, z: number) => boolean,
): void {
  for (let placed = 0, tries = 0; placed < count && tries < count * 40; tries++) {
    const x = THREE.MathUtils.lerp(zone.x[0], zone.x[1], random());
    const z = THREE.MathUtils.lerp(zone.z[0], zone.z[1], random());
    if (accept && !accept(x, z)) continue;

    const item = model.clone();
    const size = THREE.MathUtils.lerp(scale[0], scale[1], random());
    item.position.set(x, 0, z);
    item.rotation.y = random() * Math.PI * 2;
    item.scale.setScalar(size);
    parent.add(item);
    placed++;
  }
}

/** 河在游戏坐标里大致是从 (43, -4) 流到 (10, 22) 的一条斜线。返回一点到这条线的横向距离 */
function distanceToRiver(x: number, z: number): number {
  return Math.abs(x - (43 - (z + 4) * 1.269));
}

/** 赛道带的配色：路面和底下那圈描边，和游戏第一关的主题一致 */
const TRACK_COLOURS = { top: 0xf6e27a, edge: 0xd9ae3c };

/** 第一关场地的样子：场地、赛道、蛇、玩家，四周的树、灌木和石头 */
function buildStage(models: Models, path: TrackPath, layout: Layout): THREE.Group {
  const stage = new THREE.Group();
  const random = createRandom(20261206);
  // 赛道带和蛇走的是同一条中心线
  stage.add(models.arena, buildTrack(layout.points, TRACK_COLOURS));

  // 玩家站在圆台正中，面朝蛇头
  const player = models.player.clone();
  player.position.set(0, PLATFORM_TOP, 0);
  stage.add(player);

  // 蛇：头在最前，后面依次是蛇身、一个宝箱、蛇尾。piece 的 +z 是正面，lookAt 下一节所在的位置即可
  const position = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const place = (piece: THREE.Object3D, distance: number, parent: THREE.Object3D) => {
    path.frame(distance, TRACK_TOP, position, direction);
    piece.position.copy(position);
    piece.lookAt(position.clone().add(direction));
    parent.add(piece);
  };

  // 蛇头放在最外一圈的右侧，蛇身顺着直道往左排出去
  const headDistance = path.firstInside({ top: 0, bottom: 4, nearHalf: 12, farHalf: 12 }) || path.length * 0.2;
  const snake = new THREE.Group();
  place(models['snake-head'].clone(), headDistance, snake);
  const mysteryIndex = 5;
  SAMPLE_HP.forEach((hp, index) => {
    const distance = headDistance - HEAD_LENGTH - index * SEGMENT_PITCH;
    if (index === mysteryIndex) {
      place(models['mystery-box'].clone(), distance, snake);
      return;
    }
    const segment = models['snake-segment'].clone();
    segment.add(createNumberLabel(String(hp)));
    place(segment, distance, snake);
  });
  place(models['snake-tail'].clone(), headDistance - HEAD_LENGTH - SAMPLE_HP.length * SEGMENT_PITCH, snake);
  stage.add(snake);

  path.frame(headDistance, TRACK_TOP, position, direction);
  player.lookAt(position);

  // 不压在赛道上、也不泡在河里的位置才放东西
  const onGrass = (x: number, z: number) => path.distanceTo(x, z) > 3.4 && distanceToRiver(x, z) > 4.6;
  const awayFromPlatform = (x: number, z: number) => Math.hypot(x, z) > 5.2;

  scatter(stage, models.tree, 30, { x: [-46, 46], z: [-31, -20] }, [0.85, 1.5], random);
  scatter(stage, models.tree, 9, { x: [-49, -27], z: [-19, 13] }, [0.8, 1.35], random);
  scatter(stage, models.tree, 6, { x: [25, 47], z: [-19, -8] }, [0.8, 1.3], random);
  scatter(stage, models.bush, 7, { x: [-45, -23], z: [14, 22] }, [0.9, 1.5], random);
  scatter(stage, models.bush, 6, { x: [27, 42], z: [12, 20] }, [0.9, 1.5], random);
  scatter(stage, models.rock, 16, { x: [-40, 40], z: [-26, 20] }, [0.35, 1.0], random, (x, z) => onGrass(x, z) && awayFromPlatform(x, z));
  scatter(stage, models.crate, 3, { x: [-18, 18], z: [-16, 16] }, [1, 1], random, (x, z) => onGrass(x, z) && awayFromPlatform(x, z));
  scatter(stage, models.crystal, 4, { x: [-14, 14], z: [-14, 14] }, [0.9, 1.2], random, (x, z) => onGrass(x, z) && awayFromPlatform(x, z));
  scatter(stage, models.orb, 3, { x: [-14, 14], z: [-14, 14] }, [0.9, 1.2], random, (x, z) => onGrass(x, z) && awayFromPlatform(x, z));

  return stage;
}

/** 把模型分两排摆在一块灰色地面上，前排从左到右、后排从左到右 */
function buildShelf(models: Models): THREE.Group {
  const shelf = new THREE.Group();

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(90, 64),
    new THREE.MeshStandardMaterial({ color: 0xd5d9e0, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  shelf.add(ground);

  const perRow = Math.ceil(SHELF_ITEMS.length / 2);
  const spacing = 6.4;
  SHELF_ITEMS.forEach((name, index) => {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    const count = Math.min(perRow, SHELF_ITEMS.length - row * perRow);
    const item = models[name];
    item.position.set((column - (count - 1) / 2) * spacing, 0, 3.2 - row * 7);
    shelf.add(item);
  });
  return shelf;
}

function applyShot(shot: Shot, camera: THREE.PerspectiveCamera, controls: OrbitControls): void {
  camera.position.copy(shot.position);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  controls.target.copy(shot.target);
  controls.update();
}

async function main(): Promise<void> {
  const root = document.getElementById('app');
  const status = document.getElementById('status');
  if (!root || !status) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  root.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  const camera = new THREE.PerspectiveCamera(GAME_SHOT.fov, 1, 0.5, 400);
  const controls = new OrbitControls(camera, renderer.domElement);

  // 和游戏外壳一样的打光：半球光打底，一盏带阴影的平行光
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7da55a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff3d8, 1.7);
  sun.position.set(-20, 44, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const models = await loadModels();
  const layout = layoutById('spiral');
  const path = new TrackPath(layout.points);
  const stage = buildStage(models, path, layout);
  const shelf = buildShelf(models);
  scene.add(stage, shelf);

  const meshCount = MODEL_NAMES.reduce((sum, name) => sum + models[name].children.length, 0);
  const triangles = MODEL_NAMES.reduce((sum, name) => sum + countTriangles(models[name]), 0);
  status.textContent = `${MODEL_NAMES.length} 个模型 · ${meshCount} 个网格 · ${triangles.toLocaleString('zh-CN')} 个三角面\n赛道全长 ${path.length.toFixed(1)} 米`;

  let mode: 'stage' | 'shelf' = 'stage';
  const gameShot = shotFromSearch(GAME_SHOT);
  const show = (next: 'stage' | 'shelf') => {
    mode = next;
    stage.visible = next === 'stage';
    shelf.visible = next === 'shelf';
    applyShot(next === 'stage' ? gameShot : SHELF_SHOT, camera, controls);
    for (const button of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-mode]')) {
      button.classList.toggle('active', button.dataset.mode === next);
    }
  };
  for (const button of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-mode]')) {
    button.addEventListener('click', () => show(button.dataset.mode === 'shelf' ? 'shelf' : 'stage'));
  }
  document.getElementById('reset')?.addEventListener('click', () => show(mode));

  const resize = () => {
    renderer.setSize(root.clientWidth, root.clientHeight);
    camera.aspect = root.clientWidth / root.clientHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  show('stage');

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.getElementById('status');
  if (status) status.textContent = `模型加载失败：${error instanceof Error ? error.message : String(error)}`;
});
