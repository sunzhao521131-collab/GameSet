import * as THREE from 'three';
import { el } from '@/dom';
import type { Input } from '@/Input';

/** 拖动超过这么多像素才算有方向 */
const DEAD_ZONE = 14;
/** 摇杆手柄最多偏离圆心这么多像素 */
const KNOB_RANGE = 34;
/** 鼠标离蛇头太近时不动，免得蛇头在光标底下打转 */
const MOUSE_DEAD_ZONE = 1.2;
/** 鼠标要真的挪动这么远才接管转向：不然点完"开始"手一抖，蛇就自己拐弯 */
const MOUSE_TAKEOVER_PIXELS = 40;

type Steering = 'keys' | 'mouse' | 'touch';

/**
 * 把键盘、鼠标、触摸和冲刺按钮统一成两个结果：想朝哪走（世界坐标 XZ）、要不要冲刺。
 * - 键盘：8 个方向，按住才转，松开保持方向。
 * - 鼠标：蛇头朝光标指的地方转。
 * - 触摸：按住拖动，方向 = 从按下的点到手指的向量；拖动时画出摇杆。
 * 键盘、鼠标、手指谁最后动听谁的。
 */
export class Controls {
  /** 想朝哪走；hasDesired 为 false 时保持原方向 */
  readonly desired = new THREE.Vector2();
  hasDesired = false;
  sprint = false;

  private readonly sprintButton: HTMLButtonElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;
  private steering: Steering = 'keys';
  /** 等冲刺键松开再响应冲刺：用空格确认了模式之后手还没松开，别一开局就冲出去 */
  private waitSprintRelease = false;
  private buttonHeld = false;
  private wasDown = false;
  private mouseTravel = 0;
  private readonly origin = { x: 0, y: 0 };
  private readonly ndc = new THREE.Vector2();
  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hit = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    layer: HTMLElement,
  ) {
    this.sprintButton = el('button', 'ms-sprint');
    this.sprintButton.type = 'button';
    this.sprintButton.setAttribute('aria-label', '冲刺');
    this.sprintButton.append(el('span', 'ms-sprint-icon'), el('span', 'ms-sprint-label', '空格'));
    this.stickBase = el('div', 'ms-stick');
    this.stickKnob = el('div', 'ms-stick-knob');
    this.stickBase.append(this.stickKnob);
    this.stickBase.hidden = true;
    layer.append(this.stickBase, this.sprintButton);

    // 指针类型外壳的 Input 不外露，这里自己听一份，只为了知道刚才是鼠标还是手指
    canvas.addEventListener('pointerdown', this.onPointer);
    canvas.addEventListener('pointermove', this.onPointer);
    this.sprintButton.addEventListener('pointerdown', this.onButtonDown);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.sprintButton.addEventListener(type, this.onButtonUp);
    }
    // 别让长按弹出菜单
    this.sprintButton.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** @param head 蛇头的位置，鼠标转向时要知道光标相对蛇头在哪边 */
  update(input: Input, head: THREE.Vector3, camera: THREE.Camera): void {
    const keyX = input.axisX();
    const keyY = input.axisY();
    const keying = keyX !== 0 || keyY !== 0;
    // 触屏设备上也可能接着键盘：键盘一按就归键盘管，手指再动（onPointer）会抢回去
    if (keying) this.steering = 'keys';

    if (this.steering === 'touch') {
      this.touch(input);
    } else {
      if (keying || this.steering === 'keys') {
        this.steering = 'keys';
        this.hasDesired = keying;
        if (keying) this.desired.set(keyX, keyY).normalize();
      } else {
        this.hasDesired = false;
        this.ndc.set(input.pointer.x, input.pointer.y);
        this.ray.setFromCamera(this.ndc, camera);
        if (this.ray.ray.intersectPlane(this.ground, this.hit)) {
          this.hit.sub(head);
          const length = Math.hypot(this.hit.x, this.hit.z);
          if (length > MOUSE_DEAD_ZONE) {
            this.desired.set(this.hit.x / length, this.hit.z / length);
            this.hasDesired = true;
          }
        }
      }
    }

    const sprintKey = input.down('Space') || input.down('ShiftLeft') || input.down('ShiftRight');
    if (this.waitSprintRelease) {
      this.sprint = this.buttonHeld;
      if (!sprintKey) this.waitSprintRelease = false;
    } else {
      this.sprint = this.buttonHeld || sprintKey;
    }
    this.wasDown = input.pointer.down;
  }

  private touch(input: Input): void {
    if (!input.pointer.down) {
      this.hasDesired = false;
      this.stickBase.hidden = true;
      return;
    }
    // 刚按下的这一帧记下起点
    if (!this.wasDown) {
      this.origin.x = input.pointer.px;
      this.origin.y = input.pointer.py;
    }
    const dx = input.pointer.px - this.origin.x;
    const dy = input.pointer.py - this.origin.y;
    const length = Math.hypot(dx, dy);
    this.hasDesired = length > DEAD_ZONE;
    if (this.hasDesired) this.desired.set(dx / length, dy / length);

    this.stickBase.hidden = false;
    this.stickBase.style.left = `${this.origin.x}px`;
    this.stickBase.style.top = `${this.origin.y}px`;
    const knob = Math.min(length, KNOB_RANGE);
    this.stickKnob.style.transform = `translate(-50%, -50%) translate(${length > 0 ? (dx / length) * knob : 0}px, ${
      length > 0 ? (dy / length) * knob : 0
    }px)`;
  }

  private readonly onPointer = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') {
      // 鼠标只有真的挪了一段才接管
      this.mouseTravel += Math.abs(event.movementX) + Math.abs(event.movementY);
      if (this.mouseTravel >= MOUSE_TAKEOVER_PIXELS) this.steering = 'mouse';
    } else {
      this.steering = 'touch';
    }
  };

  private readonly onButtonDown = (event: PointerEvent): void => {
    event.preventDefault();
    this.buttonHeld = true;
    try {
      this.sprintButton.setPointerCapture(event.pointerId);
    } catch {
      // 个别环境下不支持指针捕获，忽略即可
    }
  };

  private readonly onButtonUp = (): void => {
    this.buttonHeld = false;
  };

  /** 开始 / 暂停 / 结束时调用：放开所有输入，鼠标重新从"没动过"算起 */
  setPlaying(playing: boolean): void {
    this.sprintButton.classList.toggle('is-live', playing);
    this.waitSprintRelease = playing;
    this.buttonHeld = false;
    this.hasDesired = false;
    this.wasDown = false;
    this.mouseTravel = 0;
    this.stickBase.hidden = true;
    if (this.steering === 'mouse') this.steering = 'keys';
  }

  /** 冲刺按钮上的体力环：ratio 是 0–1，empty 表示体力不够、按不出来 */
  setStamina(ratio: number, empty: boolean): void {
    if (ratio === this.shownStamina && empty === this.shownEmpty) return;
    this.shownStamina = ratio;
    this.shownEmpty = empty;
    this.sprintButton.style.setProperty('--stamina', ratio.toFixed(3));
    this.sprintButton.classList.toggle('is-empty', empty);
  }

  private shownStamina = -1;
  private shownEmpty = false;

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointer);
    this.canvas.removeEventListener('pointermove', this.onPointer);
    this.sprintButton.removeEventListener('pointerdown', this.onButtonDown);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.sprintButton.removeEventListener(type, this.onButtonUp);
    }
    this.sprintButton.remove();
    this.stickBase.remove();
  }
}
