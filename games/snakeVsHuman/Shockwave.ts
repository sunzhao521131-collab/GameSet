import * as THREE from 'three';

/**
 * 冲击波。
 *
 * 圆台石面上那一圈会沿着圆周一格一格亮起来，亮满一圈就从圆台向外放出一道环形的波，
 * 一直扫到画面边上，扫到的蛇身都掉血，然后从头再充。伤害在 SnakeVsHuman.ts 里算，可以靠技能加强。
 */

/** 圆台石面的高度，以及石面里那圈镶嵌比石面高多少 */
const INLAY_TOP = 0.6;
/** 充能环画在镶嵌的上面一点 */
const RING_Y = INLAY_TOP + 0.012;
const RING_INNER = 1.94;
const RING_OUTER = 2.16;
/** 环被分成多少格，充能进度按格显示 */
const RING_SEGMENTS = 120;
/** 波从圆台扫到最远处要多久 */
const WAVE_TIME = 0.75;
/** 波画得比蛇身顶面高一点，从上往下才看得见它扫过去 */
const WAVE_Y = 1.35;

/** 一圈扁环，按角度一格一格地画，能只画前面一部分 */
function arcRing(inner: number, outer: number, y: number): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let index = 0; index <= RING_SEGMENTS; index++) {
    // 从正上方起，顺时针转
    const angle = -Math.PI / 2 + (index / RING_SEGMENTS) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    positions.push(cos * inner, y, sin * inner, cos * outer, y, sin * outer);
  }
  const indices: number[] = [];
  for (let index = 0; index < RING_SEGMENTS; index++) {
    const a = index * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

export class Shockwave {
  readonly group = new THREE.Group();
  /** 第几波了。每一节蛇身记下最近被哪一波扫过，同一波不会打两次 */
  waveId = 0;
  /** 这一波此刻扫到了多远；没有波的时候是 0 */
  radius = 0;

  private readonly ring: THREE.Mesh;
  private readonly ringMaterial: THREE.MeshBasicMaterial;
  private readonly wave: THREE.Mesh;
  private readonly waveMaterial: THREE.MeshBasicMaterial;
  private progress = 0;
  private active = false;

  constructor() {
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xff8a2b,
      toneMapped: false,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.ring = new THREE.Mesh(arcRing(RING_INNER, RING_OUTER, RING_Y), this.ringMaterial);
    this.ring.renderOrder = 2;

    this.waveMaterial = new THREE.MeshBasicMaterial({
      color: 0xffc25a,
      toneMapped: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const geometry = new THREE.RingGeometry(0.88, 1, 128);
    this.wave = new THREE.Mesh(geometry, this.waveMaterial);
    this.wave.rotation.x = -Math.PI / 2;
    this.wave.position.y = WAVE_Y;
    this.wave.visible = false;
    this.group.add(this.ring, this.wave);
  }

  /** 充了多少：0 到 1。满了以后会一闪一闪地提示 */
  setCharge(charge: number, time: number): void {
    const full = charge >= 1;
    this.ring.geometry.setDrawRange(0, Math.floor((full ? 1 : charge) * RING_SEGMENTS) * 6);
    this.ringMaterial.color.setHex(full ? 0xffe066 : 0xff8a2b);
    // 满了以后一闪一闪，提示下一刻就要放
    this.ringMaterial.opacity = full ? 0.7 + Math.sin(time * 14) * 0.3 : 0.95;
  }

  /** 放出一道波 */
  release(): void {
    this.active = true;
    this.progress = 0;
    this.waveId++;
    this.wave.visible = true;
  }

  get isRunning(): boolean {
    return this.active;
  }

  /** 波往外扫 dt 秒，最多到 maxRadius。返回它此刻扫到的半径 */
  update(dt: number, maxRadius: number): number {
    if (!this.active) return 0;
    this.progress = Math.min(1, this.progress + dt / WAVE_TIME);
    // 先快后慢
    const eased = 1 - (1 - this.progress) ** 2;
    this.radius = maxRadius * eased;
    this.wave.scale.setScalar(Math.max(0.01, this.radius));
    // 越往外越淡：刚放出来时最亮，扫到画面边上时只剩一层浅浅的光
    this.waveMaterial.opacity = 0.8 * (1 - this.progress) ** 2;
    if (this.progress >= 1) {
      this.active = false;
      this.radius = 0;
      this.wave.visible = false;
    }
    return this.radius;
  }

  reset(): void {
    this.active = false;
    this.progress = 0;
    this.radius = 0;
    this.wave.visible = false;
  }

  dispose(): void {
    this.ring.geometry.dispose();
    this.ringMaterial.dispose();
    this.wave.geometry.dispose();
    this.waveMaterial.dispose();
  }
}
