import * as THREE from 'three';
import { shiftHue } from './Arena';
import { BASE, boxHp, segmentHp, type StageConfig } from './Rules';
import { onStage, type StageView, type TrackPath } from './Track';

/**
 * 蛇：蛇头、一串带数字的节段（中间夹着宝箱）、尾尖。
 *
 * 每一节记的是"沿赛道离入口多远"，世界坐标每帧从赛道上量出来。
 * 蛇身节段用三个 InstancedMesh 画（底板、鳞片、顶盖），几十节也只画三次。
 */

/** 节段的种类：带数字的蛇身，或者宝箱 */
export type PieceKind = 'segment' | 'box';

/** 子弹碰到节段的判定半径 */
export const PIECE_RADIUS: Record<PieceKind, number> = { segment: 1.5, box: 1.7 };

/** 蛇身里能被打的一节 */
export interface Piece {
  readonly kind: PieceKind;
  hp: number;
  readonly maxHp: number;
  /** 子弹的判定半径 */
  readonly radius: number;
  /** 离赛道入口多远（沿中心线量）。负数表示还在画面外面 */
  at: number;
  /** 排在蛇身的第几位（从 0 数）。飘出来的伤害数字按它的奇偶错开两行，免得叠在一起 */
  readonly order: number;
  alive: boolean;
  /** 在不在画面里。画面外的节段打不到 */
  onScreen: boolean;
  /** 刚被打中，红一下。从 1 衰减到 0 */
  flash: number;
  /** 打碎以后缩小消失的剩余时间；活着的时候是 0 */
  dying: number;
  x: number;
  z: number;
  /** 朝向（弧度），和 Object3D.rotation.y 一个意思 */
  heading: number;
  /** 挤在一起时抬高一点，免得几节的顶面闪成一片 */
  lift: number;
  /** 攒着还没飘出来的伤害：过一小会儿合成一个数字 */
  pending: number;
  pendingCrit: boolean;
  pendingTimer: number;
  /** 最近一次扫过它的冲击波是第几波 */
  wave: number;
}

/** 赛道路面的高度 */
const TRACK_TOP = 0.12;
/** 相邻两节蛇身中心的间距：节长 2.4 加一条 0.2 的缝 */
const SEGMENT_PITCH = 2.6;
/** 宝箱比蛇身长一点 */
const BOX_PITCH = 3.0;
/** 蛇头中心到它后面第一节中心的距离 */
const HEAD_LENGTH = 3.4;
/** 尾尖中心到最后一节中心的距离 */
const TAIL_GAP = 2.8;
/** 最多同时画多少节蛇身 */
const MAX_SEGMENTS = 64;
/** 还没告诉它画面范围时的默认值：整条赛道都算在画面里 */
const EVERYWHERE: StageView = { top: -1e4, bottom: 1e4, nearHalf: 1e4, farHalf: 1e4 };
/** 打碎以后缩小消失用的时间 */
const DIE_TIME = 0.2;
/** 蛇头咬一口的动作多长，咬到是在动作的一半 */
const BITE_ANIM = 0.45;

const UP = new THREE.Vector3(0, 1, 0);
const HIT_COLOUR = new THREE.Color(1, 0.12, 0.08);

/** 复制一个模型，并给每个部件一份自己的材质，这样这条蛇换色、变红都不会连带别的 */
function ownMaterials(model: THREE.Object3D): THREE.Object3D {
  const clone = model.clone(true);
  clone.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    const source = object.material;
    if (!(source instanceof THREE.MeshStandardMaterial)) return;
    if (!source.userData.base) source.userData.base = source.color.clone();
    object.material = source.clone();
    object.material.userData.base = source.userData.base;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  return clone;
}

/** 收集一组模型里所有 MeshStandardMaterial（记下了原色的那些） */
function paintable(group: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    const material = object.material;
    if (material instanceof THREE.MeshStandardMaterial && !found.includes(material)) found.push(material);
  });
  return found;
}

/** 蛇身上按材质合并的三个部件 */
interface Part {
  readonly mesh: THREE.InstancedMesh;
  /** 模型原本的颜色 */
  readonly original: THREE.Color;
  /** 换过色之后现在的颜色 */
  readonly base: THREE.Color;
}

export class Snake {
  readonly group = new THREE.Group();
  readonly pieces: Piece[] = [];
  readonly head: THREE.Object3D;
  /** 镜头看得到的地面范围。范围外的节段打不到，见 Track.ts 的 StageView */
  view: StageView = EVERYWHERE;

  private readonly tail: THREE.Object3D;
  private readonly boxes: THREE.Object3D[] = [];
  private readonly boxPaint: THREE.MeshStandardMaterial[][] = [];
  private readonly parts: Part[] = [];
  private readonly paint: THREE.MeshStandardMaterial[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly colour = new THREE.Color();

  private headAt = 0;
  private tailAt = 0;
  private arrived = false;
  /** 蛇头到了以后过了几秒：越久后面的节段挤得越密 */
  private crowd = 0;
  private biteTimer = 0;
  private biteAnim = BITE_ANIM + 1;
  private bit = true;
  /** 0 是活的，1 是倒下变暗（过关时） */
  private dark = 0;
  private alive = 0;

  constructor(segmentModel: THREE.Object3D, headModel: THREE.Object3D, tailModel: THREE.Object3D, boxModel: THREE.Object3D) {
    this.head = ownMaterials(headModel);
    this.tail = ownMaterials(tailModel);
    // 蛇头先转头、再往一边倒，所以转动的顺序是 Y 在 Z 前面
    this.head.rotation.order = 'YXZ';
    this.paint.push(...paintable(this.head), ...paintable(this.tail));
    this.group.add(this.head, this.tail);

    for (let index = 0; index < 2; index++) {
      const box = ownMaterials(boxModel);
      box.visible = false;
      this.boxes.push(box);
      this.boxPaint.push(paintable(box));
      this.group.add(box);
    }

    // 蛇身：每个部件一个 InstancedMesh，颜色走 instanceColor，所以材质本身是白的
    for (const name of ['belly', 'plate', 'crown']) {
      const mesh = segmentModel.getObjectByName(name);
      if (!(mesh instanceof THREE.Mesh) || Array.isArray(mesh.material)) {
        throw new Error(`蛇身模型里找不到部件 ${name}`);
      }
      const source = mesh.material;
      const base = (source.userData.base as THREE.Color | undefined) ?? source.color.clone();
      const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: source.roughness,
        metalness: source.metalness,
      });
      const instances = new THREE.InstancedMesh(mesh.geometry, material, MAX_SEGMENTS);
      instances.castShadow = true;
      instances.receiveShadow = true;
      // 实例每帧都在动，包围球不会自己跟着算，干脆不剔除
      instances.frustumCulled = false;
      instances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parts.push({ mesh: instances, original: base.clone(), base: base.clone() });
      this.group.add(instances);
    }
  }

  /** 还活着的节数 */
  get aliveCount(): number {
    return this.alive;
  }

  /** 蛇头有没有爬到赛道尽头 */
  get isArrived(): boolean {
    return this.arrived;
  }

  /** 蛇头在地面上的位置 */
  get headX(): number {
    return this.head.position.x;
  }

  get headZ(): number {
    return this.head.position.z;
  }

  /** 按这一关的设置重新排一条蛇。startAt 是蛇头出发的地方 */
  build(config: StageConfig, startAt: number): void {
    this.pieces.length = 0;
    this.headAt = startAt;
    this.tailAt = startAt - HEAD_LENGTH;
    this.arrived = false;
    this.crowd = 0;
    this.biteTimer = BASE.biteInterval * 0.6;
    this.biteAnim = BITE_ANIM + 1;
    this.bit = true;
    this.dark = 0;

    // 宝箱夹在蛇身中间：一个放在三分之一处，两个放在三分之一和三分之二处
    const boxes = config.boxes === 1 ? [Math.floor(config.segments / 3)] : [Math.floor(config.segments / 3), Math.floor((config.segments * 2) / 3)];
    let offset = HEAD_LENGTH;
    for (let index = 0; index < config.segments; index++) {
      if (boxes.includes(index)) {
        this.pieces.push(this.makePiece('box', boxHp(config), startAt - offset));
        offset += BOX_PITCH;
      }
      this.pieces.push(this.makePiece('segment', segmentHp(config, index, config.segments), startAt - offset));
      offset += SEGMENT_PITCH;
    }
    this.alive = this.pieces.length;
  }

  /**
   * 往前爬 dt 秒。返回这一帧咬中了几口（0 或 1）。
   * 蛇头爬到尽头就停下开咬，后面的节段继续往前挤。
   */
  advance(dt: number, speed: number, path: TrackPath): number {
    const move = speed * dt;
    this.headAt = Math.min(this.headAt + move, path.length);
    this.arrived ||= this.headAt >= path.length - 1e-6;

    if (this.arrived) {
      this.crowd += dt;
      this.biteTimer -= dt;
      if (this.biteTimer <= 0) {
        this.biteTimer = BASE.biteInterval;
        this.biteAnim = 0;
        this.bit = false;
      }
    }
    let bites = 0;
    if (this.biteAnim <= BITE_ANIM) {
      this.biteAnim += dt;
      // 扑到一半的时候才算咬到
      if (!this.bit && this.biteAnim >= BITE_ANIM / 2) {
        this.bit = true;
        bites = 1;
      }
    }

    // 每一节最多追到前一节身后一个间距的地方。被打掉的节段不再占位置，后面的会补上来
    const squeeze = this.arrived ? 1 - 0.65 * Math.min(1, this.crowd / 6) : 1;
    let front = this.headAt;
    let order = 0;
    for (const piece of this.pieces) {
      if (!piece.alive) continue;
      const gap = order === 0 ? HEAD_LENGTH : SEGMENT_PITCH * squeeze;
      piece.at = Math.min(piece.at + move, front - gap);
      front = piece.at;
      // 挤起来以后每三节一个高度，顶面互相错开
      piece.lift = order === 0 || squeeze >= 0.98 ? 0 : ((order % 3) * 0.07 * (1 - squeeze)) / 0.65;
      order++;
    }
    this.tailAt = Math.min(this.tailAt + move, front - TAIL_GAP);
    return bites;
  }

  /** 被打中的红、打碎后的缩小这些小动画往前走 dt 秒 */
  update(dt: number): void {
    for (const piece of this.pieces) {
      if (piece.flash > 0) piece.flash = Math.max(0, piece.flash - dt * 7);
      if (!piece.alive && piece.dying > 0) piece.dying = Math.max(0, piece.dying - dt);
    }
  }

  /** 把每一节摆到它此刻该在的位置上。time 用来让蛇头轻轻起伏 */
  sync(path: TrackPath, time: number): void {
    // 蛇头：平时轻轻起伏，咬人的时候朝着面前扑出去
    path.frame(this.headAt, TRACK_TOP, this.position, this.direction);
    const biting = this.biteAnim <= BITE_ANIM;
    const lunge = biting ? Math.sin((this.biteAnim / BITE_ANIM) * Math.PI) * 1.7 : 0;
    // 扑出去的时候蛇头会探到圆台上方，跟着抬高一点，鼻子才不会插进石头里
    this.head.position.set(
      this.position.x + this.direction.x * lunge,
      TRACK_TOP + lunge * 0.4 + Math.sin(time * 7) * 0.04 - this.dark * 0.3,
      this.position.z + this.direction.z * lunge,
    );
    this.head.rotation.set(0, Math.atan2(this.direction.x, this.direction.z), this.dark * 0.55);

    let slot = 0;
    let boxIndex = 0;
    for (const piece of this.pieces) {
      const dying = !piece.alive;
      if (dying && piece.dying <= 0) continue;
      if (!dying) {
        path.frame(piece.at, TRACK_TOP, this.position, this.direction);
        piece.x = this.position.x;
        piece.z = this.position.z;
        piece.heading = Math.atan2(this.direction.x, this.direction.z);
        piece.onScreen = onStage(piece.x, piece.z, this.view);
      }
      const size = dying ? piece.dying / DIE_TIME : 1 + 0.12 * piece.flash;
      this.position.set(piece.x, TRACK_TOP + piece.lift, piece.z);
      this.matrix.compose(
        this.position,
        this.quaternion.setFromAxisAngle(UP, piece.heading),
        this.scale.setScalar(size),
      );
      if (piece.kind === 'segment') {
        // 被打中时从本色往红过渡
        for (const part of this.parts) {
          part.mesh.setMatrixAt(slot, this.matrix);
          part.mesh.setColorAt(slot, this.colour.copy(part.base).lerp(HIT_COLOUR, piece.flash));
        }
        slot++;
      } else {
        const box = this.boxes[boxIndex];
        boxIndex++;
        box.visible = true;
        box.position.copy(this.position);
        box.rotation.set(0, piece.heading, 0);
        box.scale.setScalar(size);
        for (const material of this.boxPaint[boxIndex - 1]) {
          material.emissive.setRGB(piece.flash, piece.flash * 0.1, 0);
        }
      }
    }
    for (const part of this.parts) {
      part.mesh.count = slot;
      part.mesh.instanceMatrix.needsUpdate = true;
      if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
    for (; boxIndex < this.boxes.length; boxIndex++) this.boxes[boxIndex].visible = false;

    // 尾尖跟着最后一节。全打光了就不用画了
    this.tail.visible = this.alive > 0;
    if (this.tail.visible) {
      path.frame(this.tailAt, TRACK_TOP, this.position, this.direction);
      this.tail.position.copy(this.position);
      this.tail.rotation.set(0, Math.atan2(this.direction.x, this.direction.z), 0);
    }
  }

  /** 打掉一节：它开始缩小消失，后面的节段会往前补 */
  kill(piece: Piece): void {
    piece.alive = false;
    piece.dying = DIE_TIME;
    piece.flash = 0;
    this.alive--;
  }

  /** 换配色：hue 是色相转多少圈；dark 从 0 到 1，蛇头倒向一边并变暗 */
  setLook(hue: number, dark: number): void {
    this.dark = dark;
    for (const material of this.paint) {
      shiftHue(material.userData.base as THREE.Color, hue, material.color).multiplyScalar(1 - 0.65 * dark);
    }
    for (const materials of this.boxPaint) {
      for (const material of materials) shiftHue(material.userData.base as THREE.Color, hue, material.color);
    }
    for (const part of this.parts) shiftHue(part.original, hue, part.base);
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const material = object.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
  }

  private makePiece(kind: PieceKind, hp: number, at: number): Piece {
    return {
      kind,
      order: this.pieces.length,
      hp,
      maxHp: hp,
      radius: PIECE_RADIUS[kind],
      at,
      alive: true,
      onScreen: false,
      flash: 0,
      dying: 0,
      x: 0,
      z: 0,
      heading: 0,
      lift: 0,
      pending: 0,
      pendingCrit: false,
      pendingTimer: 0,
      wave: -1,
    };
  }
}
