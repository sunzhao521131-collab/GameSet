import * as THREE from 'three';
import { shiftHue } from './Arena';
import { BASE, boxHp, segmentHp, type StageConfig } from './Rules';
import { onStage, type StageView, type TrackPath } from './Track';

/**
 * 蛇：蛇头、一串带数字的节段（中间夹着宝箱）、尾尖。
 *
 * 每一节记的是"沿赛道离入口多远"，世界坐标每帧从赛道上量出来，再叠上一道沿着蛇身传的波：
 * 整条蛇左右扭着爬，蛇头和尾尖摆得比蛇身更大。被打掉的节段缩没以后，它让出来的位置由它前面的一截
 * （连同蛇头）沿着赛道退回来补上，后面的身体只是照常往前爬，不会自己往前滑。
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
  /** 紧跟在它后面的那一节离它多远：蛇身后面是 SEGMENT_PITCH，宝箱后面是 BOX_PITCH。它缩没以后，前面的一截要退回这么长才接得上 */
  readonly trail: number;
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
  /** 绕着身体方向歪一点，跟着摆动的波一起晃 */
  roll: number;
  /** 这一帧一伸一缩了多少：正数是拉长，负数是缩短 */
  stretch: number;
  /** 刚被子弹顶了一下，偏离了多少（米）。会慢慢弹回赛道中心线上 */
  pushX: number;
  pushZ: number;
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
/** 蛇头到了以后，后面的节段最多挤掉多长的间距（0.65 就是剩 35%） */
const SQUEEZE_DOWN = 0.65;
/** 被打掉的节段缩没以后，它前面的一截（连同蛇头）往回退、去和后面的身体接上的最快速度（米 / 秒）。快接上时先慢下来 */
const CLOSE_SPEED = 12;
/** 一次空出好几节的时候，蛇头往回退的总速度最多这么快（米 / 秒），免得整条蛇猛地一颤 */
const RETREAT_CAP = 24;
/** 快接上时慢下来的比例：速度和空当剩下的距离成正比，每秒能走完剩下距离的 16 倍（所以最后 0.75 米以内开始减速） */
const EASE = 16;
/** 摆动的波长（几节一个来回）和频率（每秒几个来回） */
const WAVE_PITCHES = 5;
const WAVE_HZ = 0.9;
/** 蛇身、蛇头、尾尖左右摆动的幅度（米）。两条赛道中心只隔 3.2 米，摆出去也不能压到隔壁那条 */
const WAVE_BODY = 0.28;
const WAVE_HEAD = 0.3;
const WAVE_TAIL = 0.45;
/** 蛇头转头的幅度是蛇身斜率的多少倍。1 是刚好顺着蛇身，再大一点像在东张西望 */
const HEAD_TURN = 1.8;
/** 节段画成模型宽度的多少倍。模型一节宽 3.5 米，两条赛道中心才隔 3.2 米，不收窄的话一摆就压到隔壁 */
const SEGMENT_WIDTH = 0.71;
/** 节段跟着波一伸一缩的幅度 */
const STRETCH = 0.05;

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const HIT_COLOUR = new THREE.Color(1, 0.12, 0.08);

/** 蛇头往回退补空当的速度（米 / 秒）：空当大的时候最快 CLOSE_SPEED，快接上时和剩下的距离成正比地慢下来，不会撞上去 */
function closing(distance: number): number {
  return distance > 0 ? Math.min(CLOSE_SPEED, distance * EASE) : 0;
}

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
  private readonly twist = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly colour = new THREE.Color();

  private headAt = 0;
  private tailAt = 0;
  /** 蛇头这一关爬到过赛道尽头。爬到了就一直算：被空当顶回去一小段再爬回来，后面挤紧的节段不会又松开 */
  private arrived = false;
  /** 上一帧的间距挤到了多少：1 是平常，挤到最密是 0.35。量空当的时候要按它算 */
  private squeeze = 1;
  /** 现在还能摆多开：1 是平常，挤成一团时降到 0，免得节段叠在一起 */
  private calm = 1;
  /** 每一帧量出来的空当，按蛇身里的先后排：[0] 是蛇头后面那一节，最后一个留给尾尖 */
  private gaps: Float64Array = new Float64Array(1);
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

  /** 蛇头这一关爬到过赛道尽头（见 arrived） */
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
    this.squeeze = 1;
    this.calm = 1;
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
    // 每一节一个位置，再多一个给尾尖
    this.gaps = new Float64Array(this.pieces.length + 1);
  }

  /**
   * 往前爬 dt 秒。返回这一帧咬中了几口（0 或 1）。
   * 蛇头爬到尽头就停下开咬，后面的节段继续往前挤。
   * 被打掉的节段缩没以后空出来的位置，由它前面的一截（连同蛇头）沿着赛道退回来补上；后面的身体只是照常往前爬。
   */
  advance(dt: number, speed: number, path: TrackPath): number {
    const move = speed * dt;
    const end = path.length;

    // ① 先量空当：每一样东西离前面那样东西，比该留的间距多出来多少。间距按上一帧的挤紧程度算，
    //    所以这一帧挤紧缩短的那一点不算空当，它在 ③ 里照常补上，轮不到前面退回来。
    //    刚缩没的一节不再排在队伍里，它原来占的那一段就自动算成了它后面那一节前面的空当
    let count = 0;
    let front = this.headAt;
    let trail = HEAD_LENGTH;
    for (const piece of this.pieces) {
      if (!piece.alive && piece.dying <= 0) continue;
      this.gaps[count++] = front - trail * this.squeeze - piece.at;
      front = piece.at;
      trail = piece.trail;
    }
    // 尾尖排在队伍的最后
    this.gaps[count] = front - TAIL_GAP - this.tailAt;

    // ② 蛇头往前爬。爬到过尽头，这一关就算"到了"：被空当顶回去一小段再爬回来，后面挤紧的节段不会又松开
    const headOld = this.headAt;
    this.headAt = Math.min(this.headAt + move, end);
    this.arrived ||= this.headAt >= end - 1e-6;
    if (this.arrived) this.crowd += dt;
    // 蛇头到了以后，后面的节段越挤越密
    const squeezeOld = this.squeeze;
    this.squeeze = this.arrived ? 1 - SQUEEZE_DOWN * Math.min(1, this.crowd / 6) : 1;
    this.calm = this.squeeze >= 1 ? 1 : Math.max(0, (this.squeeze - (1 - SQUEEZE_DOWN)) / SQUEEZE_DOWN);

    // ③ 每一样东西跟着前面那样东西走：前面走了多少、这一对的间距又被挤紧了多少，它就走多少；
    //    只有前面比它还慢（比如蛇头停在尽头）的时候，才用得上自己往前爬的那一步 move，而且不会爬过该留的间距。
    //    这里不能"限速追赶"：追不上的那一点余量下一帧会被量成空当，让蛇头白白往回退。
    //    空当不算在 room 里：后面的身体不会为了填空当多往前走一步
    front = this.headAt;
    trail = HEAD_LENGTH;
    let frontStep = this.headAt - headOld;
    count = 0;
    let order = 0;
    for (const piece of this.pieces) {
      if (!piece.alive && piece.dying <= 0) continue;
      const room = front - trail * this.squeeze - this.gaps[count] - piece.at;
      const step = Math.min(room, Math.max(move, frontStep + trail * (squeezeOld - this.squeeze)));
      piece.at += step;
      if (piece.alive) {
        // 挤起来以后每三节一个高度，顶面互相错开
        piece.lift = order === 0 || this.squeeze >= 0.98 ? 0 : ((order % 3) * 0.07 * (1 - this.squeeze)) / SQUEEZE_DOWN;
        order++;
      }
      front = piece.at;
      frontStep = step;
      trail = piece.trail;
      count++;
    }
    // 尾尖同理，但它还有个老规矩：开局时它先停在赛道入口，等身体都爬过去、最后一节把它"让"出来以后才跟着走。
    // 所以只看它离"最后一节身后 TAIL_GAP"还差多少，差的是负数（还在前头）就原地不动
    const behind = front - TAIL_GAP - this.tailAt;
    this.tailAt += Math.max(0, Math.min(behind, Math.max(move, frontStep)));

    // ④ 合拢：空当由前面的那一截退回来补。先算每个空当这一帧合上多少（先快后慢）；
    //    一次空出很多节的时候蛇头会退得太快，按比例一起放慢，总速度不超过 RETREAT_CAP
    let wanted = 0;
    for (let index = 0; index <= count; index++) wanted += this.gaps[index] = closing(this.gaps[index]) * dt;
    const pace = wanted > RETREAT_CAP * dt ? (RETREAT_CAP * dt) / wanted : 1;
    // 从队尾往蛇头走：某样东西要退多远 = 它后面所有空当这一帧合上的长度之和。尾尖后面没有东西，它不用退
    let back = this.gaps[count] * pace;
    for (let index = this.pieces.length - 1; index >= 0; index--) {
      const piece = this.pieces[index];
      if (!piece.alive && piece.dying <= 0) continue;
      piece.at -= back;
      back += this.gaps[--count] * pace;
    }
    this.headAt -= back;

    // ⑤ 蛇头停在尽头才咬。刚被顶回去的那一小段路上不咬（咬的间隔也停住），爬回来接着咬
    const atEnd = this.headAt >= end - 1e-6;
    if (atEnd) {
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
      // 扑到一半的时候才算咬到；已经被顶离尽头的那一下够不着圆台，咬空
      if (!this.bit && this.biteAnim >= BITE_ANIM / 2) {
        this.bit = true;
        if (atEnd) bites = 1;
      }
    }
    return bites;
  }

  /** 被打中的红、打碎后的缩小这些小动画往前走 dt 秒 */
  update(dt: number): void {
    for (const piece of this.pieces) {
      if (piece.flash > 0) piece.flash = Math.max(0, piece.flash - dt * 7);
      if (!piece.alive && piece.dying > 0) piece.dying = Math.max(0, piece.dying - dt);
      if (piece.pushX !== 0 || piece.pushZ !== 0) {
        const spring = Math.exp(-12 * dt);
        piece.pushX *= spring;
        piece.pushZ *= spring;
        if (Math.abs(piece.pushX) < 1e-4 && Math.abs(piece.pushZ) < 1e-4) piece.pushX = piece.pushZ = 0;
      }
    }
  }

  /**
   * 把每一节摆到它此刻该在的位置上。
   * 摆动是一道沿着蛇身、从蛇头传向尾尖的波：每一节在赛道中心线的左右两侧摆开（sway），
   * 同时顺着这道波的斜率转头（turn）。位置和朝向用的是同一道波，所以看起来是整条蛇连贯地在扭，
   * 而不是一节一节各晃各的。
   */
  sync(path: TrackPath, time: number): void {
    const start = Math.PI * 2 * WAVE_HZ * time;
    const k = (Math.PI * 2) / (SEGMENT_PITCH * WAVE_PITCHES);
    const calm = this.calm;

    // 蛇头：左右探着往前爬，咬人的时候朝着面前扑出去
    path.frame(this.headAt, TRACK_TOP, this.position, this.direction);
    const biting = this.biteAnim <= BITE_ANIM;
    const lunge = biting ? Math.sin((this.biteAnim / BITE_ANIM) * Math.PI) * 1.7 : 0;
    // 赛道的侧向
    const sideX = this.direction.z;
    const sideZ = -this.direction.x;
    const headSway = Math.sin(start) * WAVE_HEAD * calm;
    const headTurn = Math.cos(start) * WAVE_HEAD * k * HEAD_TURN * calm;
    // 扑出去的时候蛇头会探到圆台上方，跟着抬高一点，鼻子才不会插进石头里
    this.head.position.set(
      this.position.x + this.direction.x * lunge + sideX * headSway,
      TRACK_TOP + lunge * 0.4 + Math.sin(time * 7) * 0.04 + Math.sin(start * 2) * 0.05 * calm - this.dark * 0.3,
      this.position.z + this.direction.z * lunge + sideZ * headSway,
    );
    this.head.rotation.set(
      Math.sin(start * 2 + 0.7) * 0.07 * calm,
      Math.atan2(this.direction.x + sideX * headTurn, this.direction.z + sideZ * headTurn),
      this.dark * 0.55,
    );

    let slot = 0;
    let boxIndex = 0;
    for (const piece of this.pieces) {
      const dying = !piece.alive;
      if (dying && piece.dying <= 0) continue;
      if (!dying) {
        path.frame(piece.at, TRACK_TOP, this.position, this.direction);
        // 它落在蛇头后面多远，相位就往后推多少
        const phase = start - k * (this.headAt - piece.at);
        const nx = this.direction.z;
        const nz = -this.direction.x;
        const sway = Math.sin(phase) * WAVE_BODY * calm;
        const turn = Math.cos(phase) * WAVE_BODY * k * calm;
        piece.x = this.position.x + nx * sway + piece.pushX;
        piece.z = this.position.z + nz * sway + piece.pushZ;
        piece.heading = Math.atan2(this.direction.x + nx * turn, this.direction.z + nz * turn);
        piece.roll = Math.sin(phase + 1.3) * 0.07 * calm;
        // 摆到两侧的那一节缩得很短、鼓起来，摆回中间时拉长、压扁，像肌肉一收一放
        piece.stretch = Math.sin(phase) * STRETCH * calm;
        piece.onScreen = onStage(piece.x, piece.z, this.view);
      }
      const size = dying ? piece.dying / DIE_TIME : 1 + 0.12 * piece.flash;
      this.position.set(piece.x, TRACK_TOP + piece.lift, piece.z);
      this.quaternion.setFromAxisAngle(UP, piece.heading);
      if (piece.roll !== 0) this.quaternion.multiply(this.twist.setFromAxisAngle(FORWARD, piece.roll));
      if (piece.kind === 'segment') {
        this.scale.set(
          SEGMENT_WIDTH * size * (1 - piece.stretch * 0.5),
          size * (1 + piece.stretch * 0.8),
          size * (1 + piece.stretch),
        );
        // 被打中时从本色往红过渡
        for (const part of this.parts) {
          part.mesh.setMatrixAt(slot, this.matrix.compose(this.position, this.quaternion, this.scale));
          part.mesh.setColorAt(slot, this.colour.copy(part.base).lerp(HIT_COLOUR, piece.flash));
        }
        slot++;
      } else {
        const box = this.boxes[boxIndex];
        boxIndex++;
        box.visible = true;
        box.position.copy(this.position);
        box.rotation.set(0, piece.heading, piece.roll);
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

    // 尾尖跟着最后一节，甩得比蛇身更大。全打光了就不用画了
    this.tail.visible = this.alive > 0;
    if (this.tail.visible) {
      path.frame(this.tailAt, TRACK_TOP, this.position, this.direction);
      const phase = start - k * (this.headAt - this.tailAt);
      const nx = this.direction.z;
      const nz = -this.direction.x;
      const sway = Math.sin(phase) * WAVE_TAIL * calm;
      const turn = Math.cos(phase) * WAVE_TAIL * k * 2 * calm;
      this.tail.position.set(this.position.x + nx * sway, TRACK_TOP, this.position.z + nz * sway);
      this.tail.rotation.set(0, Math.atan2(this.direction.x + nx * turn, this.direction.z + nz * turn), 0);
    }
  }

  /** 子弹打进某一节：它顺着子弹的方向被顶开一点，再自己弹回来 */
  nudge(piece: Piece, dx: number, dz: number, amount: number): void {
    const cap = 0.3;
    piece.pushX = THREE.MathUtils.clamp(piece.pushX + dx * amount, -cap, cap);
    piece.pushZ = THREE.MathUtils.clamp(piece.pushZ + dz * amount, -cap, cap);
  }

  /** 打掉一节：它开始缩小消失。还在缩的时候先占着位置；缩没以后，它前面的一截会退回来和后面的身体接上 */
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
      trail: kind === 'box' ? BOX_PITCH : SEGMENT_PITCH,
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
      roll: 0,
      stretch: 0,
      pushX: 0,
      pushZ: 0,
      lift: 0,
      pending: 0,
      pendingCrit: false,
      pendingTimer: 0,
      wave: -1,
    };
  }
}
