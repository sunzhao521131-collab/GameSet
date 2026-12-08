import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ATLAS_COLUMNS, atlasCell } from './Rules';
import { addGloss } from './Gloss';

/** 一帧里最多要画多少个方块：地面方块 + 所有蛇身，留了余量 */
const MAX_BLOCKS = 560;

/**
 * 画数字的图集：4×4 格，一格一个数值（2、4、8 … 2048）。
 * 运行时用离屏 canvas 画，不需要图片文件。
 */
export function createNumberAtlas(values: readonly number[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const columns = ATLAS_COLUMNS;
  // 画满 4 行（用不完的格子空着），每个方向都是 4 格，取格子的换算才简单
  const cell = 256;
  canvas.width = columns * cell;
  canvas.height = columns * cell;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('画不了数字图集：拿不到 2D 上下文');

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.strokeStyle = '#16324a';
  context.fillStyle = '#ffffff';
  values.forEach((value, index) => {
    const digits = String(value).length;
    // 位数越多字越小，保证都塞在格子中间那一片里，远处缩小采样时不会串到旁边的格子
    context.font = `900 ${digits >= 4 ? 104 : digits === 3 ? 124 : 150}px ${FONT_STACK}`;
    context.lineWidth = 22;
    const x = (index % columns) * cell + cell / 2;
    const y = Math.floor(index / columns) * cell + cell / 2;
    context.strokeText(String(value), x, y);
    context.fillText(String(value), x, y);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

const FONT_STACK = '"Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const IDENTITY = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
/** 描边取方块颜色压暗这么多：比纯黑的边柔和，像原版那种黏土玩具的边 */
const OUTLINE_DARKEN = 0.55;
/** 描线比本体放大多少倍 */
const OUTLINE_SCALE = 1.085;

/**
 * 让一个用图集的材质按每个实例自己的 aCell（格子编号）去图集里取那一格，
 * 而不是把整张图集铺到面上。几何体上要有一个叫 aCell 的 InstancedBufferAttribute。
 * 图集是 4×4，第 n 格在第 n % 4 列、第 n / 4 行；canvas 画的图贴上去是上下翻过来的
 * （第 0 行在最上面，对应 v 最高的那一格），所以行号要倒着数。
 */
export function useCellUv(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float aCell;\n${shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#ifdef USE_MAP\n vMapUv = ( uv + vec2( mod( aCell, ${ATLAS_COLUMNS}.0 ), ${
        ATLAS_COLUMNS - 1
      }.0 - floor( aCell / ${ATLAS_COLUMNS}.0 ) ) ) / ${ATLAS_COLUMNS}.0;\n#endif`,
    )}`;
  };
}

/**
 * 所有方块（地面上的和蛇身上的）都画在同一组 InstancedMesh 里：
 * 圆角方块本体、一圈描线、顶面的数字、地上的假阴影，各一个。
 * 方块本体的"糖果"质感见 Gloss.addGloss（底下压暗、顶面提亮、天光和太阳的反光）。
 * 每帧 begin() → 一路 add() → end()。
 */
export class Blocks {
  readonly group = new THREE.Group();

  private readonly cubes: THREE.InstancedMesh;
  private readonly outlines: THREE.InstancedMesh;
  private readonly numbers: THREE.InstancedMesh;
  private readonly shadows: THREE.InstancedMesh;
  private readonly cells: THREE.InstancedBufferAttribute;
  private readonly atlasTexture: THREE.Texture;
  private count = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  /** 顶面数字和假阴影都是躺平的：法线朝上，文字的上边朝北（画面上方） */
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly yaw = new THREE.Quaternion();
  private readonly turned = new THREE.Quaternion();
  private readonly outlineColor = new THREE.Color();

  constructor(atlas: THREE.Texture) {
    this.atlasTexture = atlas;
    const cubeGeometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.16);
    // 粗糙度低，太阳的亮斑和天光的反光才清楚（反光见 Gloss.addGloss）
    const cubeMaterial = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0 });
    addGloss(cubeMaterial, { candy: 'position' });
    this.cubes = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, MAX_BLOCKS);
    this.cubes.castShadow = true;

    // 描线：同一个几何体稍微放大一点，只画背面，露出来的就是方块四周一圈深色的边。
    // 颜色按实例取本体颜色压暗（见 add），边就是方块自己的深色，不是一圈黑框
    const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
    this.outlines = new THREE.InstancedMesh(cubeGeometry, outlineMaterial, MAX_BLOCKS);

    // 顶面数字：一张四边形，按每个实例自己的格子编号去图集里取
    const numberGeometry = new THREE.PlaneGeometry(0.82, 0.82);
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS), 1);
    numberGeometry.setAttribute('aCell', this.cells);
    const numberMaterial = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, toneMapped: false });
    useCellUv(numberMaterial);
    this.numbers = new THREE.InstancedMesh(numberGeometry, numberMaterial, MAX_BLOCKS);

    // 地上的一圈暗影：真影子之外再压一点，方块像是坐在地上
    const shadowGeometry = new THREE.CircleGeometry(0.62, 18);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x0b3b2e,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.shadows = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, MAX_BLOCKS);

    for (const mesh of [this.cubes, this.numbers, this.shadows, this.outlines]) {
      // 实例散在场地上，按原点的包围球剔除会把整批一起剔掉
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.shadows.renderOrder = 0;
    this.outlines.renderOrder = 1;
    this.cubes.renderOrder = 2;
    this.numbers.renderOrder = 3;
  }

  begin(): void {
    this.count = 0;
  }

  /** 数字图集，别的地方要贴数字时复用 */
  get atlas(): THREE.Texture {
    return this.atlasTexture;
  }

  /**
   * 加一个方块。lift 是离地多高（地面方块会轻轻浮起来），yaw 是绕竖轴转了多少弧度。
   * 地面方块、蛇身、机器人的蛇头都走这里。
   */
  add(x: number, z: number, size: number, color: THREE.Color, value: number, lift = 0, yaw = 0): void {
    if (this.count >= MAX_BLOCKS) return;
    const index = this.count++;
    this.scale.setScalar(size);
    if (yaw !== 0) this.yaw.setFromAxisAngle(UP, yaw);
    else this.yaw.copy(IDENTITY);

    this.position.set(x, size / 2 + lift, z);
    this.matrix.compose(this.position, this.yaw, this.scale);
    this.cubes.setMatrixAt(index, this.matrix);
    this.cubes.setColorAt(index, color);

    this.scale.setScalar(size * OUTLINE_SCALE);
    this.matrix.compose(this.position, this.yaw, this.scale);
    this.outlines.setMatrixAt(index, this.matrix);
    this.outlineColor.copy(color).multiplyScalar(OUTLINE_DARKEN);
    this.outlines.setColorAt(index, this.outlineColor);

    // 顶面的数字跟着方块转，再躺平
    this.turned.copy(this.yaw).multiply(this.flat);
    this.scale.setScalar(size);
    this.position.set(x, size + 0.02 + lift, z);
    this.matrix.compose(this.position, this.turned, this.scale);
    this.numbers.setMatrixAt(index, this.matrix);
    this.cells.setX(index, atlasCell(value));

    this.position.set(x, 0.03, z);
    this.matrix.compose(this.position, this.flat, this.scale);
    this.shadows.setMatrixAt(index, this.matrix);
  }

  end(): void {
    this.cubes.count = this.numbers.count = this.shadows.count = this.outlines.count = this.count;
    this.cubes.instanceMatrix.needsUpdate = true;
    const colors = this.cubes.instanceColor;
    if (colors) colors.needsUpdate = true;
    this.outlines.instanceMatrix.needsUpdate = true;
    const outlineColors = this.outlines.instanceColor;
    if (outlineColors) outlineColors.needsUpdate = true;
    this.numbers.instanceMatrix.needsUpdate = true;
    this.cells.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.cubes, this.outlines, this.numbers, this.shadows]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.cells.dispose();
  }
}
