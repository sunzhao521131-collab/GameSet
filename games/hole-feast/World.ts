import * as THREE from 'three';
import { CORE, SHORE, shoreDistance } from './City';
import { createGroundMaterial, createHoleUniforms, createSkyMaterial, createWaterMaterial, type HoleUniforms, type WaterUniforms } from './Materials';

/**
 * 天地环境：天空穹顶（顺便烘成环境贴图给所有材质做反射和补光）、阳光和阴影、
 * 雾、海面和岸线、岛边的沙滩斜坡。地面网格由 City 生成，这里只负责把它挂上来。
 */

/** 太阳在西南边、约 45° 高：朝镜头的这一面的楼是亮的，影子往东北拉长 */
const SUN_DIRECTION = new THREE.Vector3(-0.6, 0.72, 0.46).normalize();

export const SKY = {
  top: new THREE.Color('#3f7fd6'),
  horizon: new THREE.Color('#ffd9a8'),
  /** 天穹下半球的颜色：烘环境贴图时充当地面反光 */
  ground: new THREE.Color('#c9b79c'),
  sun: new THREE.Color('#fff3d2'),
};

/** 岸线贴图：边长 512 米，中心对准岛心 */
const SHORE_MAP_MIN = -256;
const SHORE_MAP_SIZE = 512;
const SHORE_MAP_PIXELS = 256;

/** 岛边的八边形轮廓，和 City.isLand 一致 */
const COAST: ReadonlyArray<readonly [number, number]> = [
  [-CORE, -SHORE],
  [CORE, -SHORE],
  [SHORE, -CORE],
  [SHORE, CORE],
  [CORE, SHORE],
  [-CORE, SHORE],
  [-SHORE, CORE],
  [-SHORE, -CORE],
];

/** 岛边一圈从沙滩斜着伸进海里的坡，免得岛看起来像一张纸 */
function skirtGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const drop = 1.6;
  const outset = 9;
  for (let i = 0; i < COAST.length; i++) {
    const [ax, az] = COAST[i];
    const [bx, bz] = COAST[(i + 1) % COAST.length];
    // 外法线：边向量转 90°
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    const nx = dz / length;
    const nz = -dx / length;
    const a = [ax, 0.04, az];
    const b = [bx, 0.04, bz];
    const c = [bx + nx * outset, -drop, bz + nz * outset];
    const d = [ax + nx * outset, -drop, az + nz * outset];
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** 海面：一大块平面，中间按岛的海岸线挖掉一个洞（不然会从黑洞里看见岛底下的海水） */
function waterGeometry(): THREE.BufferGeometry {
  const half = 2000;
  const shape = new THREE.Shape();
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();
  // ShapeGeometry 在 x-y 平面上，rotateX(-90°) 之后 y 变成 -z，所以这里用 -z
  const coast = new THREE.Path();
  COAST.forEach(([x, z], index) => {
    if (index === 0) coast.moveTo(x, -z);
    else coast.lineTo(x, -z);
  });
  coast.closePath();
  shape.holes.push(coast);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export class World {
  readonly sun: THREE.DirectionalLight;
  /** 地面挖洞用的参数，每帧把所有黑洞写进去 */
  readonly holes: HoleUniforms;

  private readonly scene: THREE.Scene;
  private readonly ground: THREE.Mesh;
  private readonly sky: THREE.Mesh;
  private readonly water: THREE.Mesh;
  private readonly skirt: THREE.Mesh;
  private readonly waterUniforms: WaterUniforms;
  private readonly shore: THREE.DataTexture;
  private readonly environment: THREE.WebGLRenderTarget;
  private readonly fog: THREE.Fog;
  private readonly shadowCamera: THREE.OrthographicCamera;
  private readonly shadowSize: number;
  private shadowHalf = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, groundGeometry: THREE.BufferGeometry, shadowMapSize: number) {
    this.scene = scene;
    this.shadowSize = shadowMapSize;

    // 地面
    this.holes = createHoleUniforms();
    const groundMaterial = createGroundMaterial(this.holes);
    // 地面占画面大头：环境贴图给它的补光要压低，不然阴影里发灰、整个画面发白
    groundMaterial.envMapIntensity = 0.15;
    this.ground = new THREE.Mesh(groundGeometry, groundMaterial);
    this.ground.receiveShadow = true;
    scene.add(this.ground);

    // 天空：先画一个只装着天穹的小场景，烘成环境贴图
    const skyMaterial = createSkyMaterial({
      top: SKY.top,
      horizon: SKY.horizon,
      ground: SKY.ground,
      sunColor: SKY.sun,
      sunDirection: SUN_DIRECTION,
    });
    const skyGeometry = new THREE.SphereGeometry(1400, 32, 16);
    this.sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    scene.background = SKY.horizon.clone();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial);
    envScene.add(envSky);
    this.environment = pmrem.fromScene(envScene, 0.04, 1, 400);
    envSky.geometry.dispose();
    pmrem.dispose();
    scene.environment = this.environment.texture;

    // 光：暖得发金的阳光 + 偏蓝的天光，亮部和阴影的颜色拉开，画面才不灰。环境贴图只补一点点死角
    this.sun = new THREE.DirectionalLight('#ffd48a', 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.5;
    this.shadowCamera = this.sun.shadow.camera;
    this.shadowCamera.near = 10;
    this.shadowCamera.far = 560;
    scene.add(this.sun, this.sun.target);
    scene.add(new THREE.HemisphereLight('#7fb0ff', '#c98d5e', 0.5));
    scene.environmentIntensity = 0.5;

    // 雾：颜色和地平线一样，远处的东西融进天色里
    this.fog = new THREE.Fog(SKY.horizon.clone(), 120, 520);
    scene.fog = this.fog;

    // 岸线贴图：红通道存离岸距离
    const pixels = SHORE_MAP_PIXELS * SHORE_MAP_PIXELS;
    const data = new Uint8Array(pixels);
    const step = SHORE_MAP_SIZE / SHORE_MAP_PIXELS;
    for (let row = 0; row < SHORE_MAP_PIXELS; row++) {
      const z = SHORE_MAP_MIN + (row + 0.5) * step;
      for (let column = 0; column < SHORE_MAP_PIXELS; column++) {
        const x = SHORE_MAP_MIN + (column + 0.5) * step;
        data[row * SHORE_MAP_PIXELS + column] = Math.max(0, Math.min(1, shoreDistance(x, z) / 60)) * 255;
      }
    }
    this.shore = new THREE.DataTexture(data, SHORE_MAP_PIXELS, SHORE_MAP_PIXELS, THREE.RedFormat, THREE.UnsignedByteType);
    this.shore.minFilter = THREE.LinearFilter;
    this.shore.magFilter = THREE.LinearFilter;
    this.shore.needsUpdate = true;

    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION },
      uShallow: { value: new THREE.Color('#58d6d0') },
      uDeep: { value: new THREE.Color('#1f8fc7') },
      uSky: { value: SKY.top },
      uHorizon: { value: SKY.horizon },
      uShore: { value: this.shore },
      uMapMin: { value: new THREE.Vector2(SHORE_MAP_MIN, SHORE_MAP_MIN) },
      uMapSize: { value: SHORE_MAP_SIZE },
    };
    const waterMaterial = createWaterMaterial(this.waterUniforms);
    this.water = new THREE.Mesh(waterGeometry(), waterMaterial);
    this.water.position.y = -0.15;
    this.water.frustumCulled = false;
    scene.add(this.water);

    const skirtGeometryBuilt = skirtGeometry();
    const skirtMaterial = new THREE.MeshStandardMaterial({ color: '#e3cf9f', roughness: 1, metalness: 0 });
    this.skirt = new THREE.Mesh(skirtGeometryBuilt, skirtMaterial);
    this.skirt.receiveShadow = true;
    scene.add(this.skirt);

    // 阴影相机跟着玩家走，覆盖范围随镜头距离变
    this.shadowCamera.left = -60;
    this.shadowCamera.right = 60;
    this.shadowCamera.top = 60;
    this.shadowCamera.bottom = -60;
    this.shadowCamera.updateProjectionMatrix();
    this.shadowHalf = 60;
  }

  /**
   * @param distance 镜头到玩家的水平距离，决定阴影范围和雾的远近
   */
  update(time: number, camera: THREE.Camera, focusX: number, focusZ: number, distance: number): void {
    this.holes.uTime.value = time;
    this.waterUniforms.uTime.value = time;
    this.sky.position.copy(camera.position);

    // 阴影范围：镜头看得越远，阴影铺得越开
    const half = THREE.MathUtils.clamp(distance * 1.25 + 20, 56, 170);
    if (Math.abs(half - this.shadowHalf) > 2) {
      this.shadowHalf = half;
      this.shadowCamera.left = -half;
      this.shadowCamera.right = half;
      this.shadowCamera.top = half;
      this.shadowCamera.bottom = -half;
      this.shadowCamera.updateProjectionMatrix();
    }
    // 把阴影相机对齐到贴图像素网格上，玩家移动时影子边缘不会闪
    const texel = (half * 2) / this.shadowSize;
    const snapX = Math.round(focusX / texel) * texel;
    const snapZ = Math.round(focusZ / texel) * texel;
    this.sun.target.position.set(snapX, 0, snapZ);
    this.sun.position.set(snapX + SUN_DIRECTION.x * 240, SUN_DIRECTION.y * 240, snapZ + SUN_DIRECTION.z * 240);
    this.sun.target.updateMatrixWorld();

    this.fog.near = 110 + distance * 1.5;
    this.fog.far = 520 + distance * 1.1;
  }

  dispose(): void {
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.sky.geometry.dispose();
    (this.sky.material as THREE.Material).dispose();
    this.water.geometry.dispose();
    (this.water.material as THREE.Material).dispose();
    this.skirt.geometry.dispose();
    (this.skirt.material as THREE.Material).dispose();
    this.shore.dispose();
    this.environment.dispose();
    this.scene.environment = null;
  }
}
