import * as THREE from 'three';
import { useCellUv } from './Blocks';
import { ATLAS_COLUMNS } from './Rules';

/** 画面里最多有几条蛇 */
const MAX_SNAKES = 16;
/** 名字图集一格多大（像素），4 列 × 4 行 */
const LABEL_WIDTH = 320;
const LABEL_HEIGHT = 80;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/**
 * 叠在方块上面的几样小东西，各用一个大 InstancedMesh 画：
 * 机器人蛇头上的两只眼睛和腮红、能吃掉玩家的蛇脚下的红环、机器人头顶的名字。
 * 用法和 Blocks 一样：begin() → add…() → end()。
 */
export class Overlays {
  readonly group = new THREE.Group();

  private readonly whites: THREE.InstancedMesh;
  private readonly pupils: THREE.InstancedMesh;
  /** 眼珠上的高光：一小点白，眼睛才有神 */
  private readonly glints: THREE.InstancedMesh;
  /** 脸上的两团腮红 */
  private readonly blushes: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly labels: THREE.InstancedMesh;
  private readonly labelCells: THREE.InstancedBufferAttribute;
  private readonly labelCanvas: HTMLCanvasElement;
  private readonly labelTexture: THREE.CanvasTexture;
  private eyes = 0;
  private ringCount = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -Math.PI / 2);
  private readonly facing = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion();
  private readonly labelSlots: number[] = [];

  constructor() {
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: 0x1b2a3a, toneMapped: false });
    // 眼珠占眼白的六成，再加上一点高光：眼珠大显得小、显得乖
    this.whites = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), eyeMaterial, MAX_SNAKES * 2);
    this.pupils = new THREE.InstancedMesh(new THREE.SphereGeometry(0.058, 8, 6), pupilMaterial, MAX_SNAKES * 2);
    this.glints = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 6, 5), eyeMaterial, MAX_SNAKES * 2);
    const blushMaterial = new THREE.MeshBasicMaterial({ color: 0xff8aa0, toneMapped: false });
    this.blushes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), blushMaterial, MAX_SNAKES * 2);

    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xff4d5e, toneMapped: false, depthWrite: false });
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.9, 1.08, 36), ringMaterial, MAX_SNAKES);

    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = ATLAS_COLUMNS * LABEL_WIDTH;
    this.labelCanvas.height = ATLAS_COLUMNS * LABEL_HEIGHT;
    this.labelTexture = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTexture.colorSpace = THREE.SRGBColorSpace;
    this.labelTexture.anisotropy = 4;
    const labelGeometry = new THREE.PlaneGeometry(1, LABEL_HEIGHT / LABEL_WIDTH);
    this.labelCells = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SNAKES), 1);
    labelGeometry.setAttribute('aCell', this.labelCells);
    const labelMaterial = new THREE.MeshBasicMaterial({
      map: this.labelTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    useCellUv(labelMaterial);
    this.labels = new THREE.InstancedMesh(labelGeometry, labelMaterial, MAX_SNAKES);

    for (const mesh of [this.whites, this.pupils, this.glints, this.blushes, this.rings, this.labels]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.group.add(mesh);
    }
  }

  /** 重新画名字图集：names[i] 画进第 i 格 */
  setNames(names: readonly string[]): void {
    const context = this.labelCanvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, this.labelCanvas.width, this.labelCanvas.height);
    context.font = `700 46px "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = 9;
    context.strokeStyle = 'rgba(20, 44, 62, 0.9)';
    context.fillStyle = '#ffffff';
    names.forEach((name, index) => {
      const x = (index % ATLAS_COLUMNS + 0.5) * LABEL_WIDTH;
      const y = (Math.floor(index / ATLAS_COLUMNS) + 0.5) * LABEL_HEIGHT;
      context.strokeText(name, x, y);
      context.fillText(name, x, y);
    });
    this.labelTexture.needsUpdate = true;
  }

  begin(): void {
    this.eyes = 0;
    this.ringCount = 0;
    this.labelSlots.length = 0;
  }

  /**
   * 机器人蛇头的脸：两只眼睛贴在顶面靠前的两边，两团腮红贴在正面下半。
   * 方块本体走 Blocks；这里只知道蛇头的位置、边长、朝向，和这一刻往上拱了多高（lift）。
   * 眼睛贴着前缘放：再靠中间的话会压到头顶的数字上（数字大的蛇尤甚）。
   */
  addEyes(x: number, z: number, side: number, angle: number, lift: number): void {
    if (this.eyes >= MAX_SNAKES) return;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // 本地坐标：脸朝 +Z，两只眼睛一左一右靠前
    for (const offset of [-0.3, 0.3]) {
      const localX = offset * side;
      const localZ = 0.36 * side;
      const worldX = x + localX * cos + localZ * sin;
      const worldZ = z - localX * sin + localZ * cos;
      this.scale.setScalar(side);
      this.position.set(worldX, side + lift + 0.01, worldZ);
      this.matrix.compose(this.position, this.flat, this.scale);
      this.whites.setMatrixAt(this.eyes, this.matrix);
      this.position.y = side + lift + 0.07 * side;
      this.matrix.compose(this.position, this.flat, this.scale);
      this.pupils.setMatrixAt(this.eyes, this.matrix);
      // 高光：眼珠上偏向画面左上（太阳那一边）的一点
      this.position.x -= 0.022 * side;
      this.position.y += 0.04 * side;
      this.position.z -= 0.022 * side;
      this.matrix.compose(this.position, this.flat, this.scale);
      this.glints.setMatrixAt(this.eyes, this.matrix);

      // 腮红：贴在正面（+Z 那一面）靠下的两片薄椭圆
      const blushX = offset * 0.92 * side;
      const blushZ = 0.5 * side;
      this.facing.setFromAxisAngle(AXIS_Y, angle);
      this.scale.set(0.1 * side, 0.062 * side, 0.016 * side);
      this.position.set(x + blushX * cos + blushZ * sin, side * 0.4 + lift, z - blushX * sin + blushZ * cos);
      this.matrix.compose(this.position, this.facing, this.scale);
      this.blushes.setMatrixAt(this.eyes, this.matrix);
      this.eyes++;
    }
  }

  /** 脚下的红环：这条蛇能吃掉玩家 */
  addRing(x: number, z: number, side: number): void {
    if (this.ringCount >= MAX_SNAKES) return;
    this.position.set(x, 0.05, z);
    this.scale.setScalar(side * 0.98);
    this.matrix.compose(this.position, this.flat, this.scale);
    this.rings.setMatrixAt(this.ringCount++, this.matrix);
  }

  /** 头顶的名字，先记下位置，end() 里一起摆 */
  addLabel(x: number, y: number, z: number, index: number): void {
    if (this.labelSlots.length >= MAX_SNAKES * 4) return;
    this.labelSlots.push(x, y, z, index);
  }

  /** @param pitch 镜头俯角（弧度），名字要正对着镜头；labelScale 让名字在屏幕上保持差不多大；yaw 镜头的方位角 */
  end(pitch: number, labelScale: number, yaw: number): void {
    this.whites.count = this.pupils.count = this.glints.count = this.blushes.count = this.eyes;
    this.rings.count = this.ringCount;

    // 平面默认竖着朝 +Z：先绕 X 转下去一点正对镜头，再绕 Y 转到镜头的方位上
    this.tilt.setFromAxisAngle(AXIS_X, -(Math.PI / 2 - pitch));
    this.facing.setFromAxisAngle(AXIS_Y, yaw + Math.PI).multiply(this.tilt);
    this.scale.setScalar(3.4 * labelScale);
    for (let i = 0; i < this.labelSlots.length; i += 4) {
      const slot = i / 4;
      this.position.set(this.labelSlots[i], this.labelSlots[i + 1], this.labelSlots[i + 2]);
      this.matrix.compose(this.position, this.facing, this.scale);
      this.labels.setMatrixAt(slot, this.matrix);
      this.labelCells.setX(slot, this.labelSlots[i + 3]);
    }
    this.labels.count = this.labelSlots.length / 4;

    for (const mesh of [this.whites, this.pupils, this.glints, this.blushes, this.rings, this.labels]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.labelCells.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.whites, this.pupils, this.glints, this.blushes, this.rings, this.labels]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.labelTexture.dispose();
    this.labelCells.dispose();
  }
}
