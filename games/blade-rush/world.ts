import * as THREE from 'three';
import {
  BOSS_TRIGGER_D,
  ELITE_ENEMY_LEVEL,
  ENEMY_COLUMN_SPACING,
  JUMP_DISTANCE,
  JUMP_HEIGHT,
  LANE_X,
  ROAD_HALF_WIDTH,
  THEMES,
  WEAPONS,
  clamp,
  clampLane,
  enemyChainDuration,
  formatCompact,
  getSkin,
  getTheme,
  getWeapon,
  hexColor,
  type GateTone,
  type Segment,
  type ThemeDef,
  type ThemeId,
  type WeaponId,
} from './core';

/* ------------------------------------------------------------------ */
/* 常量与工具                                                          */
/* ------------------------------------------------------------------ */

/** 路面/地面/护栏延伸到雾外（相机 z 最大约 16，雾 far 最大 150，余量充足） */
const ROAD_LENGTH = 264;
const ROAD_CENTER_Z = -102;
const ROAD_TILE = 12;
const ROAD_REPEAT = ROAD_LENGTH / ROAD_TILE;
/** 回收跨度 = 单侧物件数 × 间距，保证循环后沿路密度不变；回收点落在雾外 */
const PROP_SPAN = 220;
const PROP_SLOTS_PER_SIDE = 10;
const PYLON_SPAN = 204;
const PYLON_SLOTS_PER_SIDE = 17;
const PYLON_SPACING = 12;
const BOSS_OFFSET = 4.6;
/** 撞到障碍物后的受击踉跄持续时间（秒） */
const HURT_TIME = 0.5;
/** 跳台视觉参数：台面压缩回弹时长、飞行宝石相对跳台的距离（米）、宝石躯干高度偏移（米） */
const JUMP_PAD_ANIM = 0.3;
const JUMP_GEM_TORSO_Y = 1.05;
const JUMP_GEM_LOCAL_Z: readonly number[] = [-4.7, -6.9, -9.1, -11.3, -13.1];
const JUMP_GEM_COUNT = 5;
/** 标签剔除面放到雾外（fogFar 最大 150 + 相机 z 最大约 16） */
const LABEL_CULL_Z = -190;
/** 玩家头顶标签基准高度（随大头玩具体型调整） */
const PLAYER_LABEL_Y = 2.86;
/** 玩家脚下阴影圆盘基准缩放（随新体型调整；跳跃分支按同一基准缩放） */
const PLAYER_SHADOW_SCALE = 0.68;

interface PlateStyle {
  readonly fillTop: string;
  readonly fillBottom: string;
  readonly border: string;
  readonly borderWidth: number;
  readonly textFill: string;
  readonly textStroke: string;
  readonly glow: string;
  readonly glowBlur: number;
}

const NORMAL_BADGE_PLATE: PlateStyle = {
  fillTop: '#6fe87a',
  fillBottom: '#2fbf4c',
  border: '#14532d',
  borderWidth: 12,
  textFill: '#ffffff',
  textStroke: '#0f3d20',
  glow: 'rgba(120,255,140,0.55)',
  glowBlur: 10,
};

const ELITE_BADGE_PLATE: PlateStyle = {
  fillTop: '#ff6a55',
  fillBottom: '#c81e2c',
  border: '#6b1018',
  borderWidth: 12,
  textFill: '#ffffff',
  textStroke: '#5a0d14',
  glow: 'rgba(255,90,70,0.6)',
  glowBlur: 10,
};

const GATE_TONE_COLORS: Record<GateTone, number> = {
  add: 0x35d6ff,
  mult: 0xffd447,
  gems: 0xc084ff,
};

function segmentKey(segment: Segment): string {
  return `${segment.stage}:${segment.round}`;
}

/** 敌群沿赛道排成一长列：前后间距来自 core，左右在道内轻微错开 */
function enemyColumnOffset(index: number, lane: number, seed: number): { readonly x: number; readonly z: number } {
  const x = LANE_X[clampLane(lane)] + Math.sin(index * 1.9 + lane * 0.9 + seed * 0.37) * 0.28;
  const z = -(index * ENEMY_COLUMN_SPACING) + Math.sin(index * 2.4 + lane + seed * 0.73) * 0.03;
  return { x, z };
}

export interface WorldFrame {
  /** 当前段已经跑过的距离（米） */
  readonly progress: number;
  /** 本帧视觉上滚动多少米 */
  readonly scrollDelta: number;
  /** 当前速度（用于跑步动画与尾迹） */
  readonly speed: number;
  /** 逻辑目标车道 0 / 1 / 2 */
  readonly targetLane: number;
}

function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function rgba(value: number, alpha: number): string {
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/** 把几块几何体（只保留 position / normal）合成一块，减少 draw call */
function mergeGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const part of parts) {
    const geo = part.index ? part.toNonIndexed() : part;
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    if (nor) {
      for (let i = 0; i < nor.count; i += 1) {
        normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      }
    }
    if (geo !== part) geo.dispose();
    part.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length === positions.length) {
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  }
  return merged;
}

interface ColoredPart {
  readonly geo: THREE.BufferGeometry;
  readonly color: number;
}

/** 把几块几何体按顶点色合成一块（position / normal / color），供光滑果冻敌人单 mesh 使用 */
function mergeColoredGeos(parts: readonly ColoredPart[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  for (const part of parts) {
    const geo = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    tint.setHex(part.color);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nor) normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
    if (geo !== part.geo) geo.dispose();
    part.geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length === positions.length) {
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  }
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return merged;
}

const UP = new THREE.Vector3(0, 1, 0);

function vec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z);
}

/** 两端点之间的圆头胶囊肢体（总长度恰好覆盖 from → to） */
function capsuleBetween(from: THREE.Vector3, to: THREE.Vector3, radius: number, radialSeg = 10, capSeg = 5): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(to, from);
  const dist = dir.length();
  const length = Math.max(0.01, dist - radius * 2);
  const geo = new THREE.CapsuleGeometry(radius, length, capSeg, radialSeg);
  if (dist > 1e-5) {
    dir.normalize();
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
  }
  const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

/** 从 base 指向 tip 的圆锥（用于恶魔角尖端） */
function coneBetween(base: THREE.Vector3, tip: THREE.Vector3, radius: number, radialSeg = 10): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(tip, base);
  const height = Math.max(0.01, dir.length());
  const geo = new THREE.ConeGeometry(radius, height, radialSeg);
  dir.normalize();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
  const mid = new THREE.Vector3().addVectors(base, tip).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

function sphereAt(
  x: number,
  y: number,
  z: number,
  radius: number,
  sx = 1,
  sy = 1,
  sz = 1,
  widthSeg = 16,
  heightSeg = 12,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, widthSeg, heightSeg);
  geo.scale(sx, sy, sz);
  geo.translate(x, y, z);
  return geo;
}

/** 低等级普通小怪：光滑果冻/软糖质感的圆润人形（脚底 y=0；缩放前约 1.7m，配合个体缩放后约 1.5~1.65m） */
function buildJellyEnemyGeometry(bodyColor: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };
  const eyeColor = 0x2a1206;

  // 两条短腿（圆头胶囊，脚底 y=0）
  add(capsuleBetween(vec(-0.18, 0.15, 0), vec(-0.18, 0.58, 0), 0.15), bodyColor);
  add(capsuleBetween(vec(0.18, 0.15, 0), vec(0.18, 0.58, 0), 0.15), bodyColor);

  // 圆润躯干
  const torso = new THREE.CapsuleGeometry(0.33, 0.3, 6, 14);
  torso.scale(1.02, 1, 0.9);
  torso.translate(0, 0.84, 0);
  add(torso, bodyColor);

  // 圆脑袋
  const head = new THREE.SphereGeometry(0.3, 20, 16);
  head.scale(1, 1.02, 0.98);
  head.translate(0, 1.33, 0);
  add(head, bodyColor);

  // 一只手臂举起前伸，一只下垂前摆
  add(capsuleBetween(vec(0.33, 1.08, 0.02), vec(0.62, 1.52, 0.2), 0.115), bodyColor);
  add(capsuleBetween(vec(-0.33, 1.06, 0.02), vec(-0.42, 0.66, 0.28), 0.115), bodyColor);

  // 两只圆润深色小眼睛（朝向 +z）
  add(sphereAt(-0.115, 1.37, 0.265, 0.052, 1, 1.15, 0.7, 12, 10), eyeColor);
  add(sphereAt(0.115, 1.37, 0.265, 0.052, 1, 1.15, 0.7, 12, 10), eyeColor);

  const merged = mergeColoredGeos(parts);
  // 整体略放大，配合 0.86~0.98 的个体缩放后身高约 1.5~1.65m，脚底仍在 y=0
  merged.scale(1.06, 1.06, 1.06);
  return merged;
}

/** 高等级精英：红色光滑恶魔，米黄弯双角 + 白色骷髅脸（黑眼窝/鼻孔/锯齿牙），脚底 y=0 */
function buildEliteEnemyGeometry(): THREE.BufferGeometry {
  const bodyColor = 0xe02a22;
  const hornColor = 0xf2d9a4;
  const skullColor = 0xfff7e6;
  const darkColor = 0x1a1014;
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };

  add(capsuleBetween(vec(-0.2, 0.16, 0), vec(-0.2, 0.62, 0), 0.16), bodyColor);
  add(capsuleBetween(vec(0.2, 0.16, 0), vec(0.2, 0.62, 0), 0.16), bodyColor);

  const torso = new THREE.CapsuleGeometry(0.36, 0.3, 6, 14);
  torso.scale(1.04, 1, 0.92);
  torso.translate(0, 0.86, 0);
  add(torso, bodyColor);

  const head = new THREE.SphereGeometry(0.32, 20, 16);
  head.scale(1, 1.02, 0.98);
  head.translate(0, 1.34, 0);
  add(head, bodyColor);

  add(capsuleBetween(vec(0.36, 1.1, 0.02), vec(0.68, 1.56, 0.18), 0.13), bodyColor);
  add(capsuleBetween(vec(-0.36, 1.08, 0.02), vec(-0.48, 0.64, 0.3), 0.13), bodyColor);

  // 米黄色弯双角：先向外上方弯一段，再接圆锥尖端
  for (const side of [-1, 1]) {
    add(capsuleBetween(vec(side * 0.17, 1.55, 0), vec(side * 0.3, 1.76, 0), 0.075), hornColor);
    add(coneBetween(vec(side * 0.3, 1.74, 0), vec(side * 0.46, 1.98, 0), 0.068), hornColor);
  }

  // 白色骷髅脸贴在正面（+z）
  add(sphereAt(0, 1.35, 0.255, 0.215, 1, 1.12, 0.36, 16, 12), skullColor);
  add(sphereAt(-0.095, 1.4, 0.335, 0.06, 1, 1.18, 0.55, 12, 10), darkColor);
  add(sphereAt(0.095, 1.4, 0.335, 0.06, 1, 1.18, 0.55, 12, 10), darkColor);
  add(sphereAt(0, 1.31, 0.348, 0.032, 0.9, 1.25, 0.6, 10, 8), darkColor);

  const mouth = new THREE.BoxGeometry(0.2, 0.07, 0.035);
  mouth.translate(0, 1.235, 0.345);
  add(mouth, darkColor);
  const toothXs = [-0.075, -0.025, 0.025, 0.075];
  toothXs.forEach((x, i) => {
    const h = i % 2 === 0 ? 0.062 : 0.045;
    const tooth = new THREE.BoxGeometry(0.036, h, 0.03);
    tooth.translate(x, 1.235 + (0.062 - h) * 0.5, 0.362);
    add(tooth, skullColor);
  });

  return mergeColoredGeos(parts);
}

function createTrapGeometry(): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(2.05, 0.14, 0.78);
  base.translate(0, 0.07, 0);
  const parts: THREE.BufferGeometry[] = [base];
  for (const x of [-0.72, -0.24, 0.24, 0.72]) {
    const spike = new THREE.ConeGeometry(0.17, 0.82, 5);
    spike.translate(x, 0.51, 0);
    parts.push(spike);
  }
  return mergeGeos(parts);
}

function createBladeGeometry(shape: WeaponId): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (shape === 'twin') {
    s.moveTo(0, -0.16);
    s.quadraticCurveTo(0.52, -0.52, 1.02, -0.14);
    s.quadraticCurveTo(0.54, -0.24, 0.1, 0.15);
    s.closePath();
  } else if (shape === 'long') {
    s.moveTo(0, -0.13);
    s.quadraticCurveTo(0.82, -0.44, 1.5, -0.08);
    s.quadraticCurveTo(0.84, -0.2, 0.12, 0.13);
    s.closePath();
  } else {
    s.moveTo(0, -0.14);
    s.lineTo(0.36, -0.4);
    s.lineTo(0.62, -0.28);
    s.lineTo(0.94, -0.5);
    s.lineTo(1.06, -0.12);
    s.lineTo(0.72, -0.2);
    s.lineTo(0.44, 0.02);
    s.lineTo(0.12, 0.14);
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 8 });
  geo.translate(0, 0, -0.035);
  return geo;
}

function createRadialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (c) {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.72)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 跳台台面：蓝色底 + 3 个黄色/白色向上箭头（纹理顶部对应赛道前方） */
function createJumpPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    const grad = c.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#2b7cf0');
    grad.addColorStop(1, '#1a55c8');
    c.fillStyle = grad;
    c.fillRect(0, 0, 256, 256);

    // 浅蓝描边
    c.strokeStyle = '#a8ecff';
    c.lineWidth = 12;
    c.strokeRect(10, 10, 236, 236);
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 4;
    c.strokeRect(24, 24, 208, 208);

    // 3 个向上箭头（chevron）
    const drawArrow = (cy: number): void => {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.save();
      c.shadowColor = 'rgba(255,255,255,0.85)';
      c.shadowBlur = 10;
      c.strokeStyle = '#ffe066';
      c.lineWidth = 22;
      c.beginPath();
      c.moveTo(74, cy + 22);
      c.lineTo(128, cy - 20);
      c.lineTo(182, cy + 22);
      c.stroke();
      c.restore();
      c.strokeStyle = '#fffbe8';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(78, cy + 19);
      c.lineTo(128, cy - 20);
      c.lineTo(178, cy + 19);
      c.stroke();
    };
    drawArrow(66);
    drawArrow(128);
    drawArrow(190);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 弹跳飞行高度曲线：单一抛物线弧，t=0 / t=1 贴地，t=0.5 达到峰值 JUMP_HEIGHT */
function jumpHeightAt(t: number): number {
  const x = clamp(t, 0, 1);
  return JUMP_HEIGHT * Math.sin(Math.PI * x);
}

/** 飞行宝石沿弧线的基础高度（相对路面，米） */
function jumpGemBaseY(localZ: number): number {
  return jumpHeightAt(Math.abs(localZ) / JUMP_DISTANCE) + JUMP_GEM_TORSO_Y;
}

/* ------------------------------------------------------------------ */
/* 头顶 / 门上的 CanvasTexture 标签                                    */
/* ------------------------------------------------------------------ */

class LabelSprite {
  readonly sprite: THREE.Sprite;
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  readonly material: THREE.SpriteMaterial;
  private readonly context: CanvasRenderingContext2D;
  private readonly fontPx: number;
  private readonly fill: string;
  private readonly stroke: string;
  private readonly glow: string;
  private plate: PlateStyle | null;
  private text = '';

  constructor(
    width: number,
    height: number,
    worldWidth: number,
    worldHeight: number,
    fontPx: number,
    fill: string,
    stroke: string,
    glow: string,
    plate: PlateStyle | null = null,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.context = ctx;
    this.fontPx = fontPx;
    this.fill = fill;
    this.stroke = stroke;
    this.glow = glow;
    this.plate = plate;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    this.material.toneMapped = false;
    // 标签参与场景雾（远处自然融入雾色），再由 World 按距离叠加不透明度淡出
    this.material.fog = true;
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.scale.set(worldWidth, worldHeight, 1);
    this.sprite.renderOrder = 20;
  }

  setText(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.draw();
  }

  setPlate(plate: PlateStyle | null): void {
    if (this.plate === plate) return;
    this.plate = plate;
    if (this.text) this.draw();
  }

  setOpacity(alpha: number): void {
    const clamped = alpha <= 0 ? 0 : alpha >= 1 ? 1 : alpha;
    if (this.material.opacity !== clamped) this.material.opacity = clamped;
  }

  dispose(): void {
    this.texture.dispose();
    this.material.dispose();
  }

  private draw(): void {
    const c = this.context;
    const { width, height } = this.canvas;
    c.clearRect(0, 0, width, height);
    c.font = `900 ${this.fontPx}px "PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const x = width / 2;
    const y = height / 2 + this.fontPx * 0.05;
    const plate = this.plate;
    if (plate) {
      this.drawPlate(c, plate);
      c.save();
      c.shadowColor = plate.glow;
      c.shadowBlur = plate.glowBlur;
      c.strokeStyle = plate.textStroke;
      c.lineWidth = this.fontPx * 0.2;
      c.strokeText(this.text, x, y);
      c.restore();
      c.strokeStyle = plate.textStroke;
      c.lineWidth = this.fontPx * 0.2;
      c.strokeText(this.text, x, y);
      c.fillStyle = plate.textFill;
      c.fillText(this.text, x, y);
      this.texture.needsUpdate = true;
      return;
    }
    c.shadowColor = this.glow;
    c.shadowBlur = this.fontPx * 0.22;
    c.strokeStyle = this.stroke;
    c.lineWidth = this.fontPx * 0.22;
    c.strokeText(this.text, x, y);
    c.shadowBlur = 0;
    c.strokeText(this.text, x, y);
    c.fillStyle = this.fill;
    c.fillText(this.text, x, y);
    this.texture.needsUpdate = true;
  }

  private drawPlate(c: CanvasRenderingContext2D, plate: PlateStyle): void {
    const { width, height } = this.canvas;
    const margin = 6;
    const x = margin;
    const y = margin;
    const w = width - margin * 2;
    const h = height - margin * 2;
    const r = h / 2;
    const roundRect = (rx: number, ry: number, rw: number, rh: number, rr: number): void => {
      const radius = Math.min(rr, rw / 2, rh / 2);
      c.beginPath();
      c.moveTo(rx + radius, ry);
      c.lineTo(rx + rw - radius, ry);
      c.quadraticCurveTo(rx + rw, ry, rx + rw, ry + radius);
      c.lineTo(rx + rw, ry + rh - radius);
      c.quadraticCurveTo(rx + rw, ry + rh, rx + rw - radius, ry + rh);
      c.lineTo(rx + radius, ry + rh);
      c.quadraticCurveTo(rx, ry + rh, rx, ry + rh - radius);
      c.lineTo(rx, ry + radius);
      c.quadraticCurveTo(rx, ry, rx + radius, ry);
      c.closePath();
    };

    // 外发光 + 深色描边胶囊
    c.save();
    c.shadowColor = plate.glow;
    c.shadowBlur = plate.glowBlur;
    roundRect(x, y, w, h, r);
    c.fillStyle = plate.border;
    c.fill();
    c.restore();

    // 内层渐变底
    const inset = plate.borderWidth;
    const grad = c.createLinearGradient(0, y + inset, 0, y + h - inset);
    grad.addColorStop(0, plate.fillTop);
    grad.addColorStop(1, plate.fillBottom);
    roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset));
    c.fillStyle = grad;
    c.fill();

    // 顶部柔亮高光，胶囊更有塑料/果冻牌质感
    c.save();
    roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset));
    c.clip();
    const shine = c.createLinearGradient(0, y + inset, 0, y + h * 0.55);
    shine.addColorStop(0, 'rgba(255,255,255,0.34)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = shine;
    c.fillRect(x + inset, y + inset, w - inset * 2, h * 0.5);
    c.restore();
  }
}

/* ------------------------------------------------------------------ */
/* 池化点粒子                                                          */
/* ------------------------------------------------------------------ */

const PARTICLE_OUTPUT = ['#include <tonemapping_fragment>', '#include <colorspace_fragment>'].join('\n');

class Particles {
  readonly points: THREE.Points;
  private readonly capacity: number;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly gravities: Float32Array;
  private readonly drags: Float32Array;
  private readonly lifes: Float32Array;
  private readonly maxLifes: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly lifeAttr: THREE.Float32BufferAttribute;
  private readonly sizeAttr: THREE.Float32BufferAttribute;
  private readonly colorAttr: THREE.Float32BufferAttribute;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private cursor = 0;
  private hadActive = false;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.gravities = new Float32Array(capacity);
    this.drags = new Float32Array(capacity);
    this.lifes = new Float32Array(capacity);
    this.maxLifes = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    for (let i = 0; i < capacity; i += 1) this.positions[i * 3 + 1] = -999;

    this.geometry = new THREE.BufferGeometry();
    const position = new THREE.Float32BufferAttribute(this.positions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    this.lifeAttr = new THREE.Float32BufferAttribute(new Float32Array(capacity), 1);
    this.lifeAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.Float32BufferAttribute(this.sizes, 1);
    this.colorAttr = new THREE.Float32BufferAttribute(this.colors, 3);
    this.geometry.setAttribute('position', position);
    this.geometry.setAttribute('aLife', this.lifeAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aColor', this.colorAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aLife;
        attribute float aSize;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vLife;
        void main() {
          vColor = aColor;
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(72.0, aSize * uPixelRatio * (320.0 / max(1.0, -mv.z)));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vLife;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          float alpha = (1.0 - smoothstep(0.32, 1.0, d)) * clamp(vLife * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (0.72 + 0.55 * vLife), alpha);
          ${PARTICLE_OUTPUT}
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: THREE.Color,
    gravity: number,
    drag: number,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    const p = i * 3;
    this.positions[p] = x;
    this.positions[p + 1] = y;
    this.positions[p + 2] = z;
    this.velocities[p] = vx;
    this.velocities[p + 1] = vy;
    this.velocities[p + 2] = vz;
    this.gravities[i] = gravity;
    this.drags[i] = drag;
    this.lifes[i] = life;
    this.maxLifes[i] = life;
    this.sizes[i] = size;
    this.colors[p] = color.r;
    this.colors[p + 1] = color.g;
    this.colors[p + 2] = color.b;
    this.lifeAttr.setX(i, 1);
    this.sizeAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.lifeAttr.needsUpdate = true;
  }

  update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.capacity; i += 1) {
      const life = this.lifes[i];
      if (life <= 0) continue;
      const next = life - dt;
      const p = i * 3;
      if (next <= 0) {
        this.lifes[i] = 0;
        this.lifeAttr.setX(i, 0);
        this.positions[p + 1] = -999;
        anyActive = true;
        continue;
      }
      this.lifes[i] = next;
      const drag = Math.max(0, 1 - this.drags[i] * dt);
      this.velocities[p] *= drag;
      this.velocities[p + 1] = this.velocities[p + 1] * drag - this.gravities[i] * dt;
      this.velocities[p + 2] *= drag;
      this.positions[p] += this.velocities[p] * dt;
      this.positions[p + 1] += this.velocities[p + 1] * dt;
      this.positions[p + 2] += this.velocities[p + 2] * dt;
      this.lifeAttr.setX(i, next / this.maxLifes[i]);
      anyActive = true;
    }
    if (anyActive || this.hadActive) {
      const pos = this.geometry.getAttribute('position');
      pos.needsUpdate = true;
      this.lifeAttr.needsUpdate = true;
    }
    this.hadActive = anyActive;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this.lifes[i] = 0;
      this.lifeAttr.setX(i, 0);
      this.positions[i * 3 + 1] = -999;
    }
    this.geometry.getAttribute('position').needsUpdate = true;
    this.lifeAttr.needsUpdate = true;
    this.hadActive = false;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* 池对象与场景数据类型                                                */
/* ------------------------------------------------------------------ */

interface GateSlot {
  readonly group: THREE.Group;
  readonly arch: THREE.Mesh;
  readonly plane: THREE.Mesh;
  readonly label: LabelSprite;
  active: boolean;
  passed: boolean;
  pulse: number;
  tone: GateTone;
}

interface GateRowBinding {
  readonly id: number;
  readonly absD: number;
  readonly slots: GateSlot[];
  resolved: boolean;
}

interface EnemySlot {
  readonly group: THREE.Group;
  readonly body: THREE.Mesh;
  active: boolean;
  dying: boolean;
  timer: number;
  baseX: number;
  baseZOffset: number;
  baseScale: number;
  phase: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
}

interface EnemyKillPlan {
  elapsed: number;
  nextIndex: number;
  readonly times: readonly number[];
}

interface EnemyLabelSlot {
  readonly label: LabelSprite;
  inUse: boolean;
}

interface EnemyGroupEntry {
  readonly lane: number;
  readonly level: number;
  killed: boolean;
  readonly labelSlot: EnemyLabelSlot;
  readonly labelOffset: number;
  readonly labelY: number;
  readonly slots: EnemySlot[];
  plan: EnemyKillPlan | null;
}

interface TrapSlot {
  readonly group: THREE.Group;
  active: boolean;
  lane: number;
}

interface HazardBinding {
  readonly id: number;
  readonly absD: number;
  readonly enemies: EnemyGroupEntry[];
  readonly trap: { readonly lane: number; readonly slot: TrapSlot } | null;
  resolved: boolean;
}

interface GemSlot {
  readonly group: THREE.Group;
  active: boolean;
  taken: boolean;
  timer: number;
  phase: number;
}

interface GemBinding {
  readonly id: number;
  readonly absD: number;
  readonly lane: number;
  readonly amount: number;
  taken: boolean;
  readonly slot: GemSlot;
}

interface JumpGemSlot {
  readonly group: THREE.Group;
  /** 沿飞行弧线的基础高度（米，相对路面） */
  readonly baseY: number;
  /** 飞行中触发收集的时刻（秒，从起跳开始计） */
  collectAt: number;
  collected: boolean;
  timer: number;
}

interface JumpSlot {
  readonly group: THREE.Group;
  readonly padTop: THREE.Group;
  readonly gems: JumpGemSlot[];
  active: boolean;
  compressTimer: number;
  collectActive: boolean;
  collectTimer: number;
}

interface JumpBinding {
  readonly id: number;
  readonly absD: number;
  readonly lane: number;
  readonly gems: number;
  resolved: boolean;
  readonly slot: JumpSlot;
}

interface BossBinding {
  readonly id: number;
  readonly absD: number;
  readonly level: number;
}

/** 一个段（当前段或预载下一段）的全部事件绑定；base 为该段起点的绝对赛道距离 */
interface SegmentBindings {
  readonly key: string;
  readonly base: number;
  readonly segment: Segment;
  readonly gateRows: GateRowBinding[];
  readonly hazards: HazardBinding[];
  readonly gemBindings: GemBinding[];
  readonly jumpEntries: JumpBinding[];
  readonly bossBinding: BossBinding | null;
}

interface BossPart {
  readonly mesh: THREE.Mesh;
  readonly basePos: THREE.Vector3;
  readonly baseScale: THREE.Vector3;
  readonly baseRot: THREE.Euler;
  readonly vel: THREE.Vector3;
  readonly spin: THREE.Vector3;
}

interface SceneryProp {
  readonly mesh: THREE.Mesh;
  readonly x: number;
  z: number;
}

interface SceneryCloud {
  readonly mesh: THREE.Mesh;
  readonly baseX: number;
  readonly baseY: number;
  readonly phase: number;
  readonly speed: number;
}

interface ThemeScenery {
  readonly id: ThemeId;
  readonly group: THREE.Group;
  readonly props: SceneryProp[];
  readonly clouds: SceneryCloud[];
}

interface Pylon {
  readonly mesh: THREE.Mesh;
  z: number;
}

interface SlashEffect {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  spin: number;
  baseRot: number;
}

interface RingEffect {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface FlashEffect {
  readonly sprite: THREE.Sprite;
  readonly mat: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

/* ------------------------------------------------------------------ */
/* 世界                                                                */
/* ------------------------------------------------------------------ */

export class World {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly root = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly cameraHome = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tint = new THREE.Color();

  private readonly sceneries: ThemeScenery[] = [];
  private readonly pylons: Pylon[] = [];
  private readonly gateSlots: GateSlot[] = [];
  private readonly enemySlots: EnemySlot[] = [];
  private readonly enemyLabels: EnemyLabelSlot[] = [];
  private readonly trapSlots: TrapSlot[] = [];
  private readonly gemSlots: GemSlot[] = [];
  private readonly jumpSlots: JumpSlot[] = [];
  private currentBindings: SegmentBindings | null = null;
  private preloadedBindings: SegmentBindings | null = null;
  private currentKey: string | null = null;
  private preloadedKey: string | null = null;
  private currentBase = 0;
  private currentLength = 0;
  private currentIsBoss = false;
  private lastAbsProgress = 0;
  private readonly bossParts: BossPart[] = [];
  private readonly slashes: SlashEffect[] = [];
  private readonly rings: RingEffect[] = [];
  private readonly flashes: FlashEffect[] = [];
  private readonly blades: { readonly pivot: THREE.Group; readonly meshes: { readonly id: WeaponId; readonly mesh: THREE.Group }[] }[] = [];

  private readonly skyCanvas = document.createElement('canvas');
  private readonly roadCanvas = document.createElement('canvas');
  private readonly skyTexture: THREE.CanvasTexture;
  private readonly roadTexture: THREE.CanvasTexture;
  private readonly roadMat: THREE.MeshBasicMaterial;
  private readonly groundMat: THREE.MeshBasicMaterial;
  private readonly railMat: THREE.MeshBasicMaterial;
  private readonly pylonMat: THREE.MeshBasicMaterial;
  private readonly fog: THREE.Fog;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;

  private readonly geoBox: THREE.BoxGeometry;
  private readonly geoSpike: THREE.ConeGeometry;
  private readonly geoRock: THREE.DodecahedronGeometry;
  private readonly geoBlob: THREE.SphereGeometry;
  private readonly geoDisc: THREE.CircleGeometry;
  private readonly geoArch: THREE.TorusGeometry;
  private readonly geoTrap: THREE.BufferGeometry;
  private readonly shadowMat: THREE.MeshBasicMaterial;

  private readonly gateArchGeo: THREE.TorusGeometry;
  private readonly gatePlaneGeo: THREE.PlaneGeometry;
  private readonly gateArchMats: Record<GateTone, THREE.MeshBasicMaterial>;
  private readonly gatePlaneMats: Record<GateTone, THREE.MeshBasicMaterial>;

  private readonly enemyNormalGeos: THREE.BufferGeometry[];
  private readonly enemyEliteGeo: THREE.BufferGeometry;
  private readonly enemyNormalMat: THREE.MeshPhysicalMaterial;
  private readonly enemyEliteMat: THREE.MeshPhysicalMaterial;
  private readonly trapMat: THREE.MeshStandardMaterial;

  private readonly gemOuterGeo: THREE.OctahedronGeometry;
  private readonly gemInnerGeo: THREE.OctahedronGeometry;
  private readonly gemOuterMat: THREE.MeshStandardMaterial;
  private readonly gemInnerMat: THREE.MeshBasicMaterial;

  private readonly jumpPadTex: THREE.CanvasTexture;
  private readonly jumpPadFaceGeo: THREE.PlaneGeometry;
  private readonly jumpCoilGeo: THREE.TorusGeometry;
  private readonly jumpPadMat: THREE.MeshStandardMaterial;
  private readonly jumpPadTrimMat: THREE.MeshStandardMaterial;
  private readonly jumpPadDarkMat: THREE.MeshStandardMaterial;
  private readonly jumpPadFaceMat: THREE.MeshBasicMaterial;
  private readonly jumpPadRingGeo: THREE.RingGeometry;
  private readonly jumpPadGlowMat: THREE.MeshBasicMaterial;
  private readonly playerShadowMat: THREE.MeshBasicMaterial;

  private readonly bladeMats: THREE.MeshBasicMaterial[];
  private readonly bladeGuardMat: THREE.MeshBasicMaterial;
  private readonly playerBodyMat: THREE.MeshPhysicalMaterial;
  private readonly playerMaskMat: THREE.MeshPhysicalMaterial;
  private readonly playerCapeMat: THREE.MeshStandardMaterial;
  private readonly playerScarfMat: THREE.MeshStandardMaterial;
  private readonly playerTrimMat: THREE.MeshBasicMaterial;

  private readonly playerRoot = new THREE.Group();
  private readonly playerRig = new THREE.Group();
  private readonly playerLabel: LabelSprite;
  private playerShadow!: THREE.Mesh;
  private capeGroup!: THREE.Group;
  private scarfL!: THREE.Group;
  private scarfR!: THREE.Group;
  private legL!: THREE.Group;
  private legR!: THREE.Group;
  private armL!: THREE.Group;
  private armR!: THREE.Group;

  private readonly bossGroup = new THREE.Group();
  private readonly bossBody = new THREE.Group();
  private readonly bossLabel: LabelSprite;
  private bossShadow!: THREE.Mesh;
  private bossCore!: THREE.Mesh;
  private bossCoreGlow!: THREE.Mesh;
  private bossArmL!: THREE.Mesh;
  private bossArmR!: THREE.Mesh;
  private bossRingA!: THREE.Mesh;
  private bossRingB!: THREE.Mesh;

  private readonly particles: Particles;
  private readonly slashGeo: THREE.RingGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly flashTexture: THREE.CanvasTexture;

  private currentTheme: ThemeDef;
  private weaponGlow = 0x35c8ff;
  private playerX = LANE_X[1];
  private lean = 0;
  private slashTimer = 0;
  private slashDuration = 0.36;
  private slashDir = 1;
  private slashCount = 0;
  private chainTimer = 0;
  private chainDuration = 0.5;
  private chainDir = 1;
  private chainTrailTimer = 0;
  private armSpread = 0;
  private playerDead = false;
  private deathTimer = 0;
  private hurtTimer = 0;
  private hurtSide = 0;
  private jumpTimer = 0;
  private jumpDuration = 0;
  private jumpLane = 1;
  private trailTimer = 0;
  private jumpTrailTimer = 0;
  private bossBinding: BossBinding | null = null;
  private bossShattering = false;
  private bossShatterTime = 0;
  private bossRecoil = 0;
  private bossDefeatedHidden = false;
  private baseFov = 58;
  private shake = 0;
  private fovKick = 0;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
    this.skyCanvas.width = 512;
    this.skyCanvas.height = 512;
    this.roadCanvas.width = 256;
    this.roadCanvas.height = 512;

    this.skyTexture = this.track(new THREE.CanvasTexture(this.skyCanvas));
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.roadTexture = this.track(new THREE.CanvasTexture(this.roadCanvas));
    this.roadTexture.colorSpace = THREE.SRGBColorSpace;
    this.roadTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.repeat.set(1, ROAD_REPEAT);

    this.fog = new THREE.Fog(0xffffff, 56, 150);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.position.set(-8, 18, 8);
    scene.add(this.hemi, this.sun, this.root);
    scene.fog = this.fog;

    this.geoBox = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.geoSpike = this.track(new THREE.ConeGeometry(1, 1, 6));
    this.geoRock = this.track(new THREE.DodecahedronGeometry(1, 0));
    this.geoBlob = this.track(new THREE.SphereGeometry(1, 10, 8));
    this.geoDisc = this.track(new THREE.CircleGeometry(1, 20));
    this.geoDisc.rotateX(-Math.PI / 2);
    this.geoArch = this.track(new THREE.TorusGeometry(1, 0.12, 6, 20, Math.PI));
    this.geoTrap = this.track(createTrapGeometry());

    this.shadowMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x0a1430, transparent: true, opacity: 0.26, depthWrite: false }),
    );
    this.shadowMat.toneMapped = false;
    this.shadowMat.fog = false;
    this.playerShadowMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x0a1430, transparent: true, opacity: 0.26, depthWrite: false }),
    );
    this.playerShadowMat.toneMapped = false;
    this.playerShadowMat.fog = false;

    this.roadMat = this.track(new THREE.MeshBasicMaterial({ map: this.roadTexture }));
    this.roadMat.toneMapped = false;
    this.groundMat = this.track(new THREE.MeshBasicMaterial({ color: 0x7fd9f5 }));
    this.groundMat.toneMapped = false;
    this.railMat = this.track(new THREE.MeshBasicMaterial({ color: 0x1fb8ff }));
    this.railMat.toneMapped = false;
    this.pylonMat = this.track(new THREE.MeshBasicMaterial({ color: 0x24c8ff }));
    this.pylonMat.toneMapped = false;

    // 路面 / 地面 / 护栏 / 路边灯柱
    const roadGeo = this.track(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, ROAD_LENGTH));
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, ROAD_CENTER_Z);
    this.root.add(road);

    const groundGeo = this.track(new THREE.PlaneGeometry(240, 320));
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.42, -100);
    this.root.add(ground);

    const railGeo = this.track(new THREE.BoxGeometry(0.16, 0.44, ROAD_LENGTH));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.railMat);
      rail.position.set(side * (ROAD_HALF_WIDTH + 0.16), 0.22, ROAD_CENTER_Z);
      this.root.add(rail);
    }

    for (const side of [-1, 1]) {
      for (let i = 0; i < PYLON_SLOTS_PER_SIDE; i += 1) {
        const mesh = new THREE.Mesh(this.geoSpike, this.pylonMat);
        const z = 10 - i * PYLON_SPACING - (side > 0 ? 6 : 0);
        mesh.position.set(side * (ROAD_HALF_WIDTH + 0.44), 0.8, z);
        mesh.scale.set(0.1, 1.6, 0.1);
        this.root.add(mesh);
        this.pylons.push({ mesh, z });
      }
    }

    // 门的共享几何与材质
    this.gateArchGeo = this.track(new THREE.TorusGeometry(1.05, 0.085, 8, 22, Math.PI));
    this.gatePlaneGeo = this.track(new THREE.PlaneGeometry(1.76, 1.7));
    const tones: GateTone[] = ['add', 'mult', 'gems'];
    const archMats = {} as Record<GateTone, THREE.MeshBasicMaterial>;
    const planeMats = {} as Record<GateTone, THREE.MeshBasicMaterial>;
    for (const tone of tones) {
      const color = GATE_TONE_COLORS[tone];
      const archMat = this.track(new THREE.MeshBasicMaterial({ color }));
      archMat.toneMapped = false;
      archMats[tone] = archMat;
      const planeMat = this.track(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      planeMat.toneMapped = false;
      planeMats[tone] = planeMat;
    }
    this.gateArchMats = archMats;
    this.gatePlaneMats = planeMats;

    // 敌人共享几何与材质：光滑果冻/软糖质感（普通三色暖橙 + 精英红恶魔）
    this.enemyNormalGeos = [
      this.track(buildJellyEnemyGeometry(0xff8a1e)),
      this.track(buildJellyEnemyGeometry(0xff6a30)),
      this.track(buildJellyEnemyGeometry(0xff9c22)),
    ];
    this.enemyEliteGeo = this.track(buildEliteEnemyGeometry());
    this.enemyNormalMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.34,
        metalness: 0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.28,
        emissive: 0xff5a12,
        emissiveIntensity: 0.13,
      }),
    );
    this.enemyEliteMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.32,
        metalness: 0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.26,
        emissive: 0xff2a1a,
        emissiveIntensity: 0.1,
      }),
    );

    this.trapMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xff5a3c,
        emissive: 0xa61e1e,
        emissiveIntensity: 0.55,
        roughness: 0.4,
        metalness: 0.2,
        flatShading: true,
      }),
    );

    // 宝石共享几何与材质
    this.gemOuterGeo = this.track(new THREE.OctahedronGeometry(0.34, 0));
    this.gemInnerGeo = this.track(new THREE.OctahedronGeometry(0.2, 0));
    this.gemOuterMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xb388ff,
        emissive: 0x7a3cff,
        emissiveIntensity: 1.1,
        roughness: 0.2,
        metalness: 0.25,
        flatShading: true,
      }),
    );
    this.gemInnerMat = this.track(new THREE.MeshBasicMaterial({ color: 0x9ff7ff }));
    this.gemInnerMat.toneMapped = false;

    // 跳台共享几何与材质（均带雾，远处从雾里平滑驶近）
    this.jumpPadTex = this.track(createJumpPadTexture());
    this.jumpPadFaceGeo = this.track(new THREE.PlaneGeometry(1.72, 1.46));
    this.jumpCoilGeo = this.track(new THREE.TorusGeometry(0.15, 0.042, 6, 12));
    this.jumpPadMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x2f8bff,
        emissive: 0x1450c8,
        emissiveIntensity: 0.42,
        roughness: 0.35,
        metalness: 0.25,
      }),
    );
    this.jumpPadTrimMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x9fe8ff,
        emissive: 0x3cc9ff,
        emissiveIntensity: 0.62,
        roughness: 0.3,
        metalness: 0.2,
      }),
    );
    this.jumpPadDarkMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1b2338,
        emissive: 0x0a1020,
        emissiveIntensity: 0.2,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    this.jumpPadFaceMat = this.track(new THREE.MeshBasicMaterial({ map: this.jumpPadTex }));
    this.jumpPadFaceMat.toneMapped = false;
    this.jumpPadRingGeo = this.track(new THREE.RingGeometry(1.02, 1.3, 36));
    this.jumpPadRingGeo.rotateX(-Math.PI / 2);
    this.jumpPadGlowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x6fe6ff,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.jumpPadGlowMat.toneMapped = false;

    // 角色材质
    this.bladeMats = WEAPONS.map((weapon) => {
      const mat = this.track(new THREE.MeshBasicMaterial({ color: weapon.blade, side: THREE.DoubleSide }));
      mat.toneMapped = false;
      return mat;
    });
    // 双刃护手金色，和亮白刀身、深色描边/握柄形成强对比
    this.bladeGuardMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffc94a }));
    this.bladeGuardMat.toneMapped = false;
    // 角色材质：亮面软胶/塑料玩具质感（清漆高光 + 饱满通透）
    this.playerBodyMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x3d8bff,
        emissive: 0x1746c8,
        emissiveIntensity: 0.3,
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.9,
        clearcoatRoughness: 0.15,
      }),
    );
    this.playerMaskMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x12275e,
        emissive: 0x081230,
        emissiveIntensity: 0.22,
        roughness: 0.36,
        metalness: 0.02,
        clearcoat: 0.78,
        clearcoatRoughness: 0.18,
      }),
    );
    this.playerCapeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x74dcff,
        emissive: 0x1a5a7a,
        emissiveIntensity: 0.2,
        roughness: 0.44,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.playerScarfMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0x6a3c08,
        emissiveIntensity: 0.25,
        roughness: 0.42,
      }),
    );
    this.playerTrimMat = this.track(new THREE.MeshBasicMaterial({ color: 0xa8f0ff }));
    this.playerTrimMat.toneMapped = false;

    // 粒子与特效池（长列连斩需要同时叠加多道刀光/闪光/冲击环）
    this.particles = new Particles(360);
    this.track(this.particles);
    this.root.add(this.particles.points);

    this.slashGeo = this.track(new THREE.RingGeometry(0.5, 1.0, 28, 1, 0, Math.PI * 1.35));
    for (let i = 0; i < 12; i += 1) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mat.toneMapped = false;
      const mesh = new THREE.Mesh(this.slashGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 7;
      this.root.add(mesh);
      this.slashes.push({ mesh, mat, active: false, life: 0, maxLife: 0.3, startScale: 0.8, endScale: 2.6, spin: 6, baseRot: 0 });
    }

    this.ringGeo = this.track(new THREE.RingGeometry(0.72, 0.95, 36));
    this.ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i += 1) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mat.toneMapped = false;
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.root.add(mesh);
      this.rings.push({ mesh, mat, active: false, life: 0, maxLife: 0.4, startScale: 1, endScale: 3 });
    }

    this.flashTexture = this.track(createRadialTexture());
    for (let i = 0; i < 8; i += 1) {
      const mat = this.track(
        new THREE.SpriteMaterial({
          map: this.flashTexture,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        }),
      );
      mat.toneMapped = false;
      mat.fog = false;
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 9;
      this.root.add(sprite);
      this.flashes.push({ sprite, mat, active: false, life: 0, maxLife: 0.28, startScale: 1, endScale: 3 });
    }

    // 角色 / Boss 标签
    this.playerLabel = this.track(
      new LabelSprite(640, 192, 3.2, 0.96, 84, '#ffffff', '#0b1a4a', 'rgba(90,220,255,0.95)'),
    );
    this.bossLabel = this.track(
      new LabelSprite(512, 160, 3.4, 1.06, 84, '#ffffff', '#3a1048', 'rgba(255,120,90,0.95)'),
    );

    // 构建各子系统（这些方法只给已经声明的字段赋值，不依赖返回值）
    this.buildSceneries();
    this.buildPlayer();
    this.buildGatePool();
    this.buildEnemyPool();
    this.buildTrapPool();
    this.buildGemPool();
    this.buildJumpPool();
    this.buildBoss();

    this.currentTheme = getTheme('skyport');
    this.setTheme('skyport');
    this.setLoadout('azure', 'twin');
    this.resize();
    this.resetRun();
  }

  /* ---------------------------- 生命周期 ---------------------------- */

  setTheme(id: string): void {
    const theme = getTheme(id);
    this.currentTheme = theme;
    this.drawSky(theme);
    this.drawRoad(theme);
    this.skyTexture.needsUpdate = true;
    this.roadTexture.needsUpdate = true;

    this.scene.background = this.skyTexture;
    this.fog.color.setHex(theme.fog);
    this.fog.near = theme.fogNear;
    this.fog.far = theme.fogFar;

    this.groundMat.color.setHex(theme.ground);
    this.railMat.color.setHex(theme.edge);
    this.pylonMat.color.setHex(theme.accent);
    this.hemi.color.setHex(theme.hemiSky);
    this.hemi.groundColor.setHex(theme.hemiGround);
    this.sun.color.setHex(theme.sunColor);
    this.sun.intensity = theme.sunIntensity;

    for (const scenery of this.sceneries) scenery.group.visible = scenery.id === theme.id;
  }

  setLoadout(skinId: string, weaponId: string): void {
    const skin = getSkin(skinId);
    const weapon = getWeapon(weaponId);
    this.playerBodyMat.color.setHex(skin.body);
    this.playerBodyMat.emissive.setHex(skin.emissive);
    this.playerMaskMat.color.setHex(skin.mask);
    this.playerCapeMat.color.setHex(skin.cape);
    this.playerCapeMat.emissive.setHex(skin.cape);
    this.playerCapeMat.emissiveIntensity = 0.16;
    this.playerScarfMat.color.setHex(skin.scarf);
    this.playerScarfMat.emissive.setHex(skin.scarf);
    this.playerScarfMat.emissiveIntensity = 0.18;
    this.playerTrimMat.color.setHex(skin.trim);
    this.weaponGlow = weapon.glow;
    for (const hand of this.blades) {
      for (const item of hand.meshes) item.mesh.visible = item.id === weapon.id;
    }
  }

  resize(): void {
    const portrait = this.camera.aspect < 1;
    this.baseFov = portrait ? 62 : 58;
    if (portrait) {
      this.cameraHome.set(0, 10.8, 15.8);
      this.lookTarget.set(0, 1.25, -7.5);
    } else {
      this.cameraHome.set(0, 6.2, 11.4);
      this.lookTarget.set(0, 1.5, -9.5);
    }
    this.camera.near = 0.1;
    this.camera.far = 320;
    this.camera.updateProjectionMatrix();
    this.applyCamera();
  }

  resetRun(): void {
    this.clearTrack();
    this.particles.clear();
    for (const fx of this.slashes) {
      fx.active = false;
      fx.mesh.visible = false;
    }
    for (const fx of this.rings) {
      fx.active = false;
      fx.mesh.visible = false;
    }
    for (const fx of this.flashes) {
      fx.active = false;
      fx.sprite.visible = false;
    }
    this.playerX = LANE_X[1];
    this.lean = 0;
    this.slashTimer = 0;
    this.slashDuration = 0.36;
    this.slashDir = 1;
    this.slashCount = 0;
    this.chainTimer = 0;
    this.chainDuration = 0.5;
    this.chainDir = 1;
    this.chainTrailTimer = 0;
    this.armSpread = 0;
    this.playerDead = false;
    this.deathTimer = 0;
    this.hurtTimer = 0;
    this.hurtSide = 0;
    this.trailTimer = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0;
    this.jumpLane = 1;
    this.jumpTrailTimer = 0;
    this.shake = 0;
    this.fovKick = 0;
    this.playerRoot.position.set(this.playerX, 0, 0);
    this.playerShadow.position.set(this.playerX, 0.03, 0);
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.playerShadowMat.opacity = 0.26;
    this.playerRig.position.set(0, 0, 0);
    this.playerRig.rotation.set(0, 0, 0);
    this.armL.rotation.set(0, 0, -0.38);
    this.armR.rotation.set(0, 0, 0.38);
    for (const hand of this.blades) hand.pivot.rotation.set(0, 0, 0);
    this.playerLabel.sprite.visible = true;
    this.playerLabel.sprite.position.set(0, PLAYER_LABEL_Y, 0.12);
    this.setLevel(1);
    this.applyCamera();
  }

  setLevel(level: number): void {
    this.playerLabel.setText(`${formatCompact(level)} level`);
  }

  /**
   * 加载当前段：
   * - 首次加载在 base = 0 构建绑定；
   * - 段切换时把 base 推进上一段有效长度（普通段 length，Boss 段按 BOSS_TRIGGER_D 结算），
   *   若该段已预载则直接提升其绑定（不重建、不跳变），否则释放旧段并新建；
   * - 旧段（含已通过事件、预载残留）在提升后统一释放。
   */
  loadSegment(segment: Segment): void {
    const key = segmentKey(segment);
    if (this.currentKey !== null) {
      const nextBase = this.currentBase + (this.currentIsBoss ? BOSS_TRIGGER_D : this.currentLength);
      if (this.preloadedBindings && this.preloadedKey === key) {
        const promoted = this.preloadedBindings;
        this.releaseBindings(this.currentBindings);
        this.currentBindings = promoted;
        this.preloadedBindings = null;
        this.preloadedKey = null;
        this.currentBase = promoted.base;
      } else {
        this.releaseBindings(this.currentBindings);
        this.releaseBindings(this.preloadedBindings);
        this.currentBindings = null;
        this.preloadedBindings = null;
        this.preloadedKey = null;
        this.currentBase = nextBase;
        this.currentBindings = this.buildBindings(segment, this.currentBase);
      }
    } else {
      this.releaseBindings(this.preloadedBindings);
      this.preloadedBindings = null;
      this.preloadedKey = null;
      this.currentBindings = this.buildBindings(segment, this.currentBase);
    }
    this.currentKey = key;
    this.currentLength = segment.length;
    this.currentIsBoss = segment.isBoss;
  }

  /** 预载下一段：绑定以“当前段起点 + 当前段有效长度”为绝对基准提前放进场景远端 */
  preloadSegment(segment: Segment): void {
    if (this.currentKey === null) return;
    const key = segmentKey(segment);
    if (this.preloadedKey === key) return;
    const base = this.currentBase + (this.currentIsBoss ? BOSS_TRIGGER_D : this.currentLength);
    this.releaseBindings(this.preloadedBindings);
    this.preloadedBindings = this.buildBindings(segment, base);
    this.preloadedKey = key;
  }

  /** 清空当前段、预载段与绝对基准（失败、重开、销毁时调用，避免残留） */
  clearTrack(): void {
    this.releaseBindings(this.currentBindings);
    this.releaseBindings(this.preloadedBindings);
    // 兜底清扫对象池，保证失败/重开/销毁后没有残留可见对象或占用标记
    for (const slot of this.gateSlots) {
      slot.active = false;
      slot.passed = false;
      slot.pulse = 0;
      slot.group.visible = false;
      slot.label.sprite.visible = false;
    }
    for (const slot of this.enemySlots) {
      slot.active = false;
      slot.dying = false;
      slot.group.visible = false;
    }
    for (const item of this.enemyLabels) {
      item.inUse = false;
      item.label.sprite.visible = false;
    }
    for (const slot of this.trapSlots) {
      slot.active = false;
      slot.group.visible = false;
    }
    for (const slot of this.gemSlots) {
      slot.active = false;
      slot.taken = false;
      slot.group.visible = false;
    }
    for (const slot of this.jumpSlots) {
      this.resetJumpSlot(slot);
    }
    this.jumpTimer = 0;
    this.jumpDuration = 0;
    this.jumpLane = 1;
    this.jumpTrailTimer = 0;
    this.playerRoot.position.y = 0;
    this.playerShadowMat.opacity = 0.26;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.currentBindings = null;
    this.preloadedBindings = null;
    this.currentKey = null;
    this.preloadedKey = null;
    this.currentBase = 0;
    this.currentLength = 0;
    this.currentIsBoss = false;
    this.lastAbsProgress = 0;
    this.bossBinding = null;
    this.bossGroup.visible = false;
    this.bossLabel.sprite.visible = false;
    this.bossShattering = false;
    this.bossShatterTime = 0;
    this.bossRecoil = 0;
    this.bossDefeatedHidden = false;
    this.hurtTimer = 0;
    this.hurtSide = 0;
  }

  private buildBindings(segment: Segment, base: number): SegmentBindings {
    const gateRows: GateRowBinding[] = [];
    const hazards: HazardBinding[] = [];
    const gemBindings: GemBinding[] = [];
    const jumpEntries: JumpBinding[] = [];
    let bossBinding: BossBinding | null = null;

    for (const event of segment.events) {
      const absD = base + event.d;
      if (event.kind === 'gate') {
        const slots: GateSlot[] = [];
        for (let lane = 0; lane < 3; lane += 1) {
          const gate = event.gates[lane];
          const slot = this.gateSlots.find((item) => !item.active) ?? this.gateSlots[0];
          slot.active = true;
          slot.passed = false;
          slot.pulse = 0;
          slot.tone = gate.tone;
          slot.arch.material = this.gateArchMats[gate.tone];
          slot.plane.material = this.gatePlaneMats[gate.tone];
          slot.arch.scale.set(1.0, 1.75, 1.0);
          slot.arch.rotation.set(0, 0, 0);
          slot.plane.scale.set(1, 1, 1);
          slot.plane.rotation.set(0, 0, 0);
          slot.label.setPlate(null);
          slot.label.setText(gate.label);
          slot.label.sprite.visible = false;
          slot.label.setOpacity(1);
          slot.group.position.set(LANE_X[lane], 0, this.lastAbsProgress - absD);
          slot.group.visible = false;
          slots.push(slot);
        }
        gateRows.push({ id: event.id, absD, resolved: false, slots });
      } else if (event.kind === 'hazard') {
        const enemies: EnemyGroupEntry[] = [];
        let trap: { readonly lane: number; readonly slot: TrapSlot } | null = null;
        for (let lane = 0; lane < 3; lane += 1) {
          const hazard = event.slots[lane];
          if (!hazard) continue;
          if (hazard.kind === 'enemy') {
            const labelSlot = this.enemyLabels.find((item) => !item.inUse) ?? this.enemyLabels[0];
            labelSlot.inUse = true;
            const label = labelSlot.label;
            const elite = hazard.level >= ELITE_ENEMY_LEVEL;
            label.setPlate(elite ? ELITE_BADGE_PLATE : NORMAL_BADGE_PLATE);
            label.setText(`Lv ${formatCompact(hazard.level)}`);
            label.sprite.visible = false;
            label.setOpacity(1);
            const slots: EnemySlot[] = [];
            const paletteIndex = (event.id + lane) % this.enemyNormalGeos.length;
            for (let i = 0; i < hazard.count; i += 1) {
              const slot = this.enemySlots.find((item) => !item.active) ?? this.enemySlots[0];
              const formation = enemyColumnOffset(i, lane, event.id);
              const scale = 0.86 + ((i * 7 + event.id + lane) % 7) * 0.02;
              slot.active = true;
              slot.dying = false;
              slot.timer = 0;
              slot.baseX = formation.x;
              slot.baseZOffset = formation.z;
              slot.baseScale = scale * (elite ? 1.25 : 1);
              slot.phase = i * 1.7 + lane * 0.9 + event.id;
              slot.vx = 0;
              slot.vy = 0;
              slot.vz = 0;
              slot.spinX = 0;
              slot.spinZ = 0;
              slot.body.geometry = elite ? this.enemyEliteGeo : this.enemyNormalGeos[paletteIndex];
              slot.body.material = elite ? this.enemyEliteMat : this.enemyNormalMat;
              slot.group.scale.setScalar(slot.baseScale);
              slot.group.rotation.set(0, 0, 0);
              slot.group.position.set(slot.baseX, 0.04, this.lastAbsProgress - absD + slot.baseZOffset);
              slot.group.visible = false;
              slots.push(slot);
            }
            enemies.push({
              lane,
              level: hazard.level,
              killed: false,
              labelSlot,
              labelOffset: Math.max(0, (hazard.count - 1) * ENEMY_COLUMN_SPACING * 0.42),
              labelY: elite ? 3.0 : 2.3,
              slots,
              plan: null,
            });
          } else {
            const slot = this.trapSlots.find((item) => !item.active) ?? this.trapSlots[0];
            slot.active = true;
            slot.lane = lane;
            slot.group.position.set(LANE_X[lane], 0, this.lastAbsProgress - absD);
            slot.group.scale.setScalar(1);
            slot.group.rotation.set(0, 0, 0);
            slot.group.visible = false;
            trap = { lane, slot };
          }
        }
        hazards.push({ id: event.id, absD, enemies, trap, resolved: false });
      } else if (event.kind === 'gem') {
        const slot = this.gemSlots.find((item) => !item.active) ?? this.gemSlots[0];
        slot.active = true;
        slot.taken = false;
        slot.timer = 0;
        slot.phase = event.id * 1.3 + event.lane;
        slot.group.position.set(LANE_X[event.lane], 1.0, this.lastAbsProgress - absD);
        slot.group.scale.setScalar(1);
        slot.group.rotation.set(0, 0, 0);
        slot.group.visible = false;
        gemBindings.push({ id: event.id, absD, lane: event.lane, amount: event.amount, taken: false, slot });
      } else if (event.kind === 'jump') {
        const slot = this.jumpSlots.find((item) => !item.active) ?? this.jumpSlots[0];
        slot.active = true;
        slot.compressTimer = 0;
        slot.collectActive = false;
        slot.collectTimer = 0;
        slot.padTop.position.y = 0;
        slot.padTop.scale.set(1, 1, 1);
        slot.gems.forEach((gem, index) => {
          gem.collected = false;
          gem.timer = 0;
          gem.collectAt = 0;
          gem.group.position.set(0, gem.baseY, JUMP_GEM_LOCAL_Z[index]);
          gem.group.rotation.set(0, 0, 0);
          gem.group.scale.setScalar(1);
          gem.group.visible = false;
        });
        slot.group.position.set(LANE_X[event.lane], 0, this.lastAbsProgress - absD);
        slot.group.visible = false;
        jumpEntries.push({
          id: event.id,
          absD,
          lane: event.lane,
          gems: event.gems,
          resolved: false,
          slot,
        });
      } else if (event.kind === 'boss') {
        this.restoreBoss();
        bossBinding = { id: event.id, absD, level: event.level };
        this.bossBinding = bossBinding;
        this.bossLabel.setPlate(null);
        this.bossLabel.setText(`Lv ${formatCompact(event.level)}`);
        this.bossLabel.sprite.visible = false;
        this.bossLabel.setOpacity(1);
        this.bossGroup.position.set(0, 0, this.lastAbsProgress - absD - BOSS_OFFSET);
        this.bossGroup.visible = false;
      }
    }
    return { key: segmentKey(segment), base, segment, gateRows, hazards, gemBindings, jumpEntries, bossBinding };
  }

  private resetJumpSlot(slot: JumpSlot): void {
    slot.active = false;
    slot.compressTimer = 0;
    slot.collectActive = false;
    slot.collectTimer = 0;
    slot.group.visible = false;
    slot.padTop.position.y = 0;
    slot.padTop.scale.set(1, 1, 1);
    for (const gem of slot.gems) {
      gem.collected = false;
      gem.timer = 0;
      gem.collectAt = 0;
      gem.group.position.y = gem.baseY;
      gem.group.scale.setScalar(1);
      gem.group.visible = false;
    }
  }

  private releaseBindings(bindings: SegmentBindings | null): void {
    if (!bindings) return;
    for (const row of bindings.gateRows) {
      for (const slot of row.slots) {
        slot.active = false;
        slot.passed = false;
        slot.pulse = 0;
        slot.group.visible = false;
        slot.label.sprite.visible = false;
      }
    }
    for (const hazard of bindings.hazards) {
      for (const entry of hazard.enemies) {
        entry.plan = null;
        entry.labelSlot.inUse = false;
        entry.labelSlot.label.sprite.visible = false;
        for (const slot of entry.slots) {
          slot.active = false;
          slot.dying = false;
          slot.group.visible = false;
        }
      }
      if (hazard.trap) {
        hazard.trap.slot.active = false;
        hazard.trap.slot.group.visible = false;
      }
    }
    for (const gem of bindings.gemBindings) {
      gem.slot.active = false;
      gem.slot.taken = false;
      gem.slot.group.visible = false;
    }
    for (const jump of bindings.jumpEntries) {
      this.resetJumpSlot(jump.slot);
    }
    if (bindings.bossBinding) {
      if (this.bossBinding === bindings.bossBinding) this.bossBinding = null;
      this.bossGroup.visible = false;
      this.bossLabel.sprite.visible = false;
      this.bossShattering = false;
      this.bossShatterTime = 0;
      this.bossRecoil = 0;
      this.bossDefeatedHidden = false;
    }
  }

  /** 标签随距离平滑淡出（与雾的 near/far 协调，雾外完全透明） */
  private labelFade(z: number): number {
    const dist = this.camera.position.z - z;
    const near = this.fog.near + (this.fog.far - this.fog.near) * 0.15;
    const far = this.fog.far - 10;
    if (dist <= near) return 1;
    if (dist >= far) return 0;
    const t = (dist - near) / (far - near);
    return 1 - t * t * (3 - 2 * t);
  }

  /* ---------------------------- 事件回调 ---------------------------- */

  onGatePassed(eventId: number, lane: number, tone: GateTone): void {
    // 只查当前段，避免命中预载下一段的同 id 事件
    const row = this.currentBindings?.gateRows.find((item) => item.id === eventId);
    if (!row) return;
    row.resolved = true;
    const slot = row.slots[clampLane(lane)];
    slot.passed = true;
    slot.pulse = 1;
    const x = LANE_X[clampLane(lane)];
    const color = GATE_TONE_COLORS[tone];
    this.spawnRing(x, 0.12, 0.5, color, 0.8, 3.0, 0.42);
    this.spawnFlash(x, 1.15, 0.6, color, 0.9, 2.6, 0.28);
    this.burst(x, 1.1, 0.4, color, 14, 4.5, 0.5, 0.22, 5);
  }

  onEnemyKilled(eventId: number, lane: number, count: number, speed: number): void {
    const hazard = this.currentBindings?.hazards.find((item) => item.id === eventId);
    if (!hazard) return;
    const entry = hazard.enemies.find((item) => item.lane === lane);
    if (!entry || entry.killed) return;
    entry.killed = true;
    entry.labelSlot.label.sprite.visible = false;
    const safeSpeed = Math.max(1, speed);
    const times = entry.slots.map((_, index) => (index * ENEMY_COLUMN_SPACING) / safeSpeed);
    entry.plan = { elapsed: 0, nextIndex: 0, times };
    const total = Math.max(1, Math.min(Math.floor(count), entry.slots.length));
    this.startChainAttack(enemyChainDuration(total, safeSpeed));
    this.resolveKillPlan(entry);
  }

  /** 开始一轮连续旋斩：锁住玩家姿态，世界内按时间点逐个处决敌列 */
  private startChainAttack(duration: number): void {
    this.chainDuration = Math.max(0.25, duration);
    this.chainTimer = this.chainDuration;
    this.chainDir = this.slashCount % 2 === 0 ? 1 : -1;
    this.slashCount += 1;
    this.chainTrailTimer = 0;
    this.slashTimer = 0;
    const x = this.playerX;
    this.spawnRing(x, 0.12, 0.08, this.weaponGlow, 0.55, 2.1, 0.3);
    this.spawnFlash(x, 1.1, 0.35, this.weaponGlow, 0.6, 1.6, 0.18);
    this.spawnSlash(x, 1.2, 0.4, 0xffffff, 0.7, 2.1, 0.22, 13 * this.chainDir, 0.35);
  }

  private resolveKillPlan(entry: EnemyGroupEntry): void {
    const plan = entry.plan;
    if (!plan) return;
    while (plan.nextIndex < entry.slots.length && plan.elapsed >= plan.times[plan.nextIndex] - 1e-6) {
      const index = plan.nextIndex;
      plan.nextIndex += 1;
      this.launchEnemy(entry, entry.slots[index], index);
    }
    if (plan.nextIndex >= entry.slots.length) {
      entry.plan = null;
      this.spawnRing(this.playerX, 0.12, 0.2, 0xffd447, 0.7, 2.8, 0.34);
      this.spawnFlash(this.playerX, 1.1, 0.3, this.weaponGlow, 0.75, 2.2, 0.2);
      this.addShake(0.22);
      this.kickFov(1.8);
    }
  }

  private updateKillPlans(dt: number): void {
    const lists: SegmentBindings[] = [];
    if (this.currentBindings) lists.push(this.currentBindings);
    if (this.preloadedBindings) lists.push(this.preloadedBindings);
    for (const bindings of lists) {
      for (const hazard of bindings.hazards) {
        for (const entry of hazard.enemies) {
          if (!entry.plan) continue;
          entry.plan.elapsed += dt;
          this.resolveKillPlan(entry);
        }
      }
    }
  }

  private launchEnemy(entry: EnemyGroupEntry, slot: EnemySlot, index: number): void {
    if (!slot.active || slot.dying) return;
    const total = entry.slots.length;
    const laneX = LANE_X[clampLane(entry.lane)];
    const side = slot.baseX >= laneX ? 1 : -1;
    slot.dying = true;
    slot.timer = 0;
    slot.vx = side * (2.4 + (index % 3) * 0.75) + (Math.random() - 0.5) * 1.2;
    slot.vy = 4.6 + (index % 4) * 0.8 + Math.random() * 0.7;
    slot.vz = 1.6 + (index % 3) * 0.8;
    slot.spinX = (Math.random() * 2 - 1) * 8;
    slot.spinZ = side * (7 + (index % 4) * 1.6);
    const p = slot.group.position;
    this.spawnSlash(p.x, p.y + 0.2, p.z + 0.12, 0xffffff, 0.48, 1.75, 0.18, (index % 2 === 0 ? 1 : -1) * 14, index * 0.9);
    this.spawnSlash(p.x, p.y + 0.15, p.z + 0.08, this.weaponGlow, 0.42, 1.95, 0.22, (index % 2 === 0 ? -1 : 1) * 12, index * 0.55 + 0.6);
    this.spawnFlash(p.x, p.y + 0.2, p.z, 0xfff4cf, 0.52, 1.55, 0.16);
    this.burst(p.x, p.y + 0.25, p.z, 0xffb347, 9, 5, 0.46, 0.2, 7);
    this.burst(p.x, p.y + 0.25, p.z, 0xff5a3c, 6, 3.9, 0.4, 0.17, 6);
    this.burst(p.x, p.y + 0.2, p.z, 0xffffff, 4, 4.4, 0.28, 0.14, 4);
    if (index === 0 || index === total - 1 || index % 3 === 0) {
      this.spawnRing(
        p.x,
        0.12,
        p.z,
        index === total - 1 ? 0xffd447 : this.weaponGlow,
        0.5,
        index === total - 1 ? 2.6 : 1.9,
        0.26,
      );
    }
    this.addShake(index === 0 ? 0.34 : 0.12);
    this.kickFov(index === 0 ? 2.6 : 0.7);
  }

  onGemTaken(eventId: number): void {
    const gem = this.currentBindings?.gemBindings.find((item) => item.id === eventId);
    if (!gem || gem.taken) return;
    gem.taken = true;
    const slot = gem.slot;
    slot.taken = true;
    slot.timer = 0;
    const p = slot.group.position;
    this.spawnRing(p.x, 0.45, p.z, 0x9ff7ff, 0.5, 2.0, 0.32);
    this.spawnFlash(p.x, p.y, p.z, 0xc9a8ff, 0.6, 1.9, 0.22);
    this.burst(p.x, p.y, p.z, 0xc9a8ff, 12, 3.6, 0.45, 0.2, 3);
    this.burst(p.x, p.y, p.z, 0x9ff7ff, 8, 3.0, 0.4, 0.18, 2);
  }

  onJumpStart(eventId: number, lane: number, duration: number): void {
    // 只查当前段，避免命中预载下一段的同 id 事件
    const jump = this.currentBindings?.jumpEntries.find((item) => item.id === eventId);
    if (!jump) return;
    jump.resolved = true;
    const safeLane = clampLane(lane);
    this.jumpDuration = Math.max(0.01, duration);
    this.jumpTimer = this.jumpDuration;
    this.jumpLane = safeLane;
    const slot = jump.slot;
    slot.compressTimer = JUMP_PAD_ANIM;
    slot.collectActive = true;
    slot.collectTimer = 0;
    this.jumpTrailTimer = 0;
    slot.gems.forEach((gem, index) => {
      gem.collected = false;
      gem.timer = 0;
      gem.collectAt = (Math.abs(JUMP_GEM_LOCAL_Z[index]) / JUMP_DISTANCE) * this.jumpDuration;
      gem.group.position.set(0, gem.baseY, JUMP_GEM_LOCAL_Z[index]);
      gem.group.scale.setScalar(1);
    });
    const x = LANE_X[safeLane];
    const z = slot.group.position.z;
    this.spawnRing(x, 0.16, z, 0x57d8ff, 0.7, 3.1, 0.4);
    this.spawnFlash(x, 0.95, z, 0xd8f6ff, 0.95, 2.5, 0.24);
    this.burst(x, 0.7, z, 0x57d8ff, 16, 4.6, 0.5, 0.2, 4);
    this.burst(x, 0.7, z, 0xffe27a, 8, 3.6, 0.42, 0.17, 3);
  }

  onBossStart(eventId: number): void {
    const binding = this.currentBindings?.bossBinding;
    if (!binding || binding.id !== eventId) return;
    this.bossRecoil = 0.7;
    const z = this.bossGroup.position.z;
    this.spawnRing(0, 0.12, z + 1.5, 0xffb347, 1.0, 4.6, 0.55);
    this.spawnFlash(0, 2.4, z + 1.6, 0xffd08a, 1.2, 3.8, 0.3);
    this.burst(0, 2.4, z + 1.2, 0xffb347, 24, 5.5, 0.7, 0.26, 3);
  }

  onBossHit(hitIndex: number): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossRecoil = 1;
    const z = this.bossGroup.position.z;
    const color = hitIndex % 2 === 0 ? this.weaponGlow : 0xffd447;
    this.triggerSlash(0.3);
    this.spawnSlash(0, 2.3, z + 2.2, color, 1.0, 3.7, 0.3, (hitIndex % 2 === 0 ? 1 : -1) * 10, hitIndex * 0.8);
    this.spawnSlash(0, 2.1, z + 2.0, 0xffffff, 0.7, 2.6, 0.22, (hitIndex % 2 === 0 ? -1 : 1) * 12, 0.3);
    this.spawnRing(0, 0.12, z + 1.2, 0xffd447, 0.9, 4.2, 0.36);
    this.spawnFlash(0, 2.4, z + 1.8, 0xfff1b0, 1.4, 4.6, 0.26);
    this.burst(0, 2.4, z + 1.0, 0xffb347, 18, 6, 0.55, 0.26, 4);
    this.burst(0, 2.4, z + 1.0, color, 10, 5, 0.45, 0.22, 3);
  }

  onBossDefeated(): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossShattering = true;
    this.bossShatterTime = 0;
    this.bossRecoil = 0;
    this.bossLabel.sprite.visible = false;
    this.bossShadow.visible = false;
    this.bossRingA.visible = false;
    this.bossRingB.visible = false;
    const z = this.bossGroup.position.z;
    this.bossParts.forEach((part, index) => {
      const angle = (index / this.bossParts.length) * Math.PI * 2;
      const speed = 3.2 + (index % 3) * 1.3;
      part.vel.set(Math.cos(angle) * speed, 3.8 + (index % 4) * 1.4, 2.0 + (index % 3) * 1.3);
      part.spin.set((index % 2 === 0 ? 1 : -1) * (2 + index * 0.3), (index % 3 - 1) * 2.2, (index % 2 === 0 ? -1 : 1) * (1.6 + index * 0.25));
    });
    this.burst(0, 2.5, z + 1.0, 0xffd447, 26, 8, 0.9, 0.3, 4);
    this.burst(0, 2.5, z + 1.0, 0xff7a3d, 22, 7, 0.85, 0.28, 3);
    this.burst(0, 2.5, z + 1.0, this.weaponGlow, 18, 6.5, 0.75, 0.26, 3);
    this.burst(0, 2.5, z + 1.0, 0xffffff, 12, 5.5, 0.6, 0.22, 2);
    this.spawnRing(0, 0.12, z + 1.5, 0xffd447, 1.2, 6.5, 0.65);
    this.spawnRing(0, 0.12, z + 1.5, 0xffffff, 0.8, 4.2, 0.45);
    this.spawnFlash(0, 2.6, z + 1.8, 0xfff1b0, 2.0, 7.0, 0.45);
    this.spawnSlash(0, 2.4, z + 2.2, 0xffffff, 1.4, 5.2, 0.42, 8, 0.2);
    this.spawnSlash(0, 2.4, z + 2.2, this.weaponGlow, 1.0, 4.4, 0.5, -10, 1.2);
  }

  onPlayerFail(): void {
    this.playerDead = true;
    this.deathTimer = 0;
    this.hurtTimer = 0;
    this.hurtSide = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0;
    this.jumpTrailTimer = 0;
    this.slashTimer = 0;
    this.chainTimer = 0;
    this.chainTrailTimer = 0;
    this.playerRoot.position.y = 0;
    this.playerShadowMat.opacity = 0.26;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    const x = this.playerX;
    this.spawnRing(x, 0.12, 0.2, 0xff5a6e, 0.8, 3.4, 0.5);
    this.spawnFlash(x, 1.2, 0.6, 0xff5a6e, 1.0, 3.0, 0.35);
    this.burst(x, 1.2, 0.4, 0xff5a6e, 18, 5, 0.55, 0.24, 6);
    this.burst(x, 1.2, 0.4, 0xffd0d6, 8, 3.5, 0.45, 0.2, 4);
  }

  /** 撞到障碍物但未死亡：进入受击踉跄并生成受击粒子 / 地面环 */
  onPlayerHurt(lane: number): void {
    const safeLane = clampLane(lane);
    const x = LANE_X[safeLane];
    this.hurtTimer = HURT_TIME;
    this.hurtSide = safeLane === 0 ? -1 : safeLane === 2 ? 1 : 0;
    this.slashTimer = 0;
    this.chainTimer = 0;
    this.chainTrailTimer = 0;
    this.spawnRing(x, 0.12, 0.2, 0xff5a6e, 0.7, 2.8, 0.4);
    this.spawnFlash(x, 1.15, 0.5, 0xff7a8a, 0.8, 2.3, 0.22);
    this.burst(x, 1.05, 0.35, 0xff5a6e, 12, 4.2, 0.45, 0.2, 6);
    this.burst(x, 1.05, 0.35, 0xffd0d6, 6, 3.2, 0.36, 0.16, 4);
  }

  /** 撞碎当前段的陷阱：隐藏槽位并生成碎片、闪光与小环（不重复触发） */
  onTrapBroken(eventId: number, lane: number): void {
    const hazard = this.currentBindings?.hazards.find((item) => item.id === eventId);
    const trap = hazard?.trap;
    if (!trap) return;
    const slot = trap.slot;
    if (!slot.active) return;
    const x = LANE_X[clampLane(lane)];
    const z = slot.group.position.z;
    slot.active = false;
    slot.group.visible = false;
    this.spawnRing(x, 0.12, z, 0xffb08a, 0.55, 2.4, 0.34);
    this.spawnFlash(x, 0.72, z + 0.08, 0xfff1c8, 0.7, 2.0, 0.18);
    this.burst(x, 0.55, z, 0xff5a3c, 14, 5.4, 0.5, 0.2, 10);
    this.burst(x, 0.55, z, 0xffc07a, 9, 4.4, 0.42, 0.17, 8);
    this.burst(x, 0.55, z, 0xffffff, 5, 3.6, 0.3, 0.14, 6);
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.2, Math.max(this.shake, amount));
  }

  kickFov(amount: number): void {
    this.fovKick = clamp(this.fovKick + amount, -10, 10);
  }

  /* ---------------------------- 每帧更新 ---------------------------- */

  update(dt: number, time: number, frame: WorldFrame): void {
    const absProgress = this.currentBase + frame.progress;
    this.lastAbsProgress = absProgress;
    this.roadTexture.offset.y = (this.roadTexture.offset.y + frame.scrollDelta / ROAD_TILE) % 1;
    this.updateScenery(time, frame.scrollDelta);
    this.updatePylons(frame.scrollDelta);
    this.updateGateRows(dt, time, absProgress);
    this.updateHazards(time, absProgress);
    this.updateKillPlans(dt);
    this.updateGems(dt, time, absProgress);
    this.updateJumpSlots(dt, time, absProgress);
    this.updateBoss(dt, time, absProgress);
    this.updateEnemyDeaths(dt);
    const wasJumping = this.jumpTimer > 0;
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    if (wasJumping && this.jumpTimer <= 0) this.handleJumpLanding();
    this.updatePlayer(dt, time, frame);
    this.updateSlashes(dt);
    this.updateRings(dt);
    this.updateFlashes(dt);
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.fovKick = damp(this.fovKick, 0, 7, dt);
    this.applyCamera();
  }

  dispose(): void {
    this.clearTrack();
    this.scene.remove(this.root, this.hemi, this.sun);
    if (this.scene.background === this.skyTexture) this.scene.background = null;
    if (this.scene.fog === this.fog) this.scene.fog = null;
    for (const item of this.disposables) item.dispose();
    this.disposables.length = 0;
  }

  /* ---------------------------- 场景构建 ---------------------------- */

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildSceneries(): void {
    for (const theme of THEMES) {
      const group = new THREE.Group();
      group.visible = false;
      this.root.add(group);
      const propMats = theme.prop.map((color) =>
        this.track(new THREE.MeshLambertMaterial({ color, flatShading: true })),
      );
      const farMats = theme.silhouette.map((color) => {
        const mat = this.track(new THREE.MeshBasicMaterial({ color }));
        mat.toneMapped = false;
        return mat;
      });
      const cloudMat = this.track(
        new THREE.MeshBasicMaterial({ color: theme.cloud, transparent: true, opacity: 0.88, depthWrite: false }),
      );
      cloudMat.toneMapped = false;
      cloudMat.fog = false;

      const props: SceneryProp[] = [];
      for (let i = 0; i < PROP_SLOTS_PER_SIDE * 2; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const slot = Math.floor(i / 2);
        const x = side * (ROAD_HALF_WIDTH + 2.6 + (slot % 2) * 0.9 + (theme.id === 'sunset' ? 0.6 : 0));
        const z = 8 - slot * 22 - (side > 0 ? 6 : 0) - (theme.id === 'jade' ? 3 : 0);
        let mesh: THREE.Mesh;
        if (theme.id === 'skyport') {
          if (slot % 3 === 0) {
            const h = 3.2 + (slot % 2) * 1.7;
            mesh = new THREE.Mesh(this.geoSpike, propMats[(slot + 1) % 3]);
            mesh.scale.set(1.0 + (slot % 2) * 0.3, h, 1.0);
            mesh.position.set(x, -0.42 + h / 2, z);
            mesh.rotation.y = slot * 0.7;
          } else {
            const w = 1.4 + (slot % 3) * 0.35;
            const h = 2.8 + ((slot * 2) % 4) * 1.15;
            mesh = new THREE.Mesh(this.geoBox, propMats[slot % 3]);
            mesh.scale.set(w, h, w);
            mesh.position.set(x, -0.42 + h / 2, z);
            mesh.rotation.y = side * 0.14;
          }
        } else if (theme.id === 'sunset') {
          if (slot % 3 === 1) {
            const s = 1.25 + (slot % 3) * 0.35;
            mesh = new THREE.Mesh(this.geoRock, propMats[slot % 3]);
            mesh.scale.set(s, s * 0.8, s);
            mesh.position.set(x, -0.42 + s * 0.55, z);
            mesh.rotation.set(0.2 * slot, slot * 0.6, 0);
          } else {
            const h = 4.2 + ((slot * 3) % 4) * 1.15;
            mesh = new THREE.Mesh(this.geoSpike, propMats[slot % 3]);
            mesh.scale.set(1.2 + (slot % 2) * 0.4, h, 1.2);
            mesh.position.set(x, -0.42 + h / 2, z);
            mesh.rotation.y = slot * 0.5;
          }
        } else {
          if (slot % 2 === 0) {
            const h = 4.8 + ((slot * 2) % 4) * 1.05;
            mesh = new THREE.Mesh(this.geoSpike, propMats[slot % 3]);
            mesh.scale.set(0.95 + (slot % 3) * 0.12, h, 0.95);
            mesh.position.set(x, -0.42 + h / 2, z);
            mesh.rotation.set(0, slot * 0.6, side * -0.08);
          } else {
            const h = 3.6 + (slot % 3) * 0.85;
            mesh = new THREE.Mesh(this.geoBox, propMats[slot % 3]);
            mesh.scale.set(1.1, h, 1.1);
            mesh.position.set(x, -0.42 + h / 2, z);
            mesh.rotation.y = side * 0.3;
          }
        }
        group.add(mesh);
        props.push({ mesh, x, z });
      }

      const far = new THREE.Group();
      far.position.set(0, -0.42, 0);
      group.add(far);
      const addFar = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        rotZ: number,
        rotY: number,
      ): void => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        mesh.rotation.set(0, rotY, rotZ);
        far.add(mesh);
      };

      // 远景剪影推到雾的边缘（fogFar 附近），让赛道中段保持通透、不浮在路中间
      const farX = (i: number): number => (i < 4 ? -1 : 1) * (13 + (i % 4) * 10.5);

      if (theme.id === 'skyport') {
        for (let i = 0; i < 8; i += 1) {
          const x = farX(i);
          const h = 9 + ((i * 5) % 4) * 4.4;
          addFar(this.geoBox, farMats[i % 3], x, h / 2, -118 - (i % 3) * 6, 6 + (i % 2) * 2, h, 5, 0, 0.15 * (i % 2));
        }
        addFar(this.geoSpike, farMats[2], -27, 9, -116, 7, 5, 7, Math.PI, 0);
        addFar(this.geoBox, farMats[1], -27, 11.7, -116, 10, 0.9, 9, 0, 0.2);
        addFar(this.geoSpike, farMats[2], 28, 8, -118, 6, 4.5, 6, Math.PI, 0);
        addFar(this.geoBox, farMats[1], 28, 10.4, -118, 9, 0.8, 8, 0, -0.2);
      } else if (theme.id === 'sunset') {
        for (let i = 0; i < 8; i += 1) {
          const x = farX(i);
          const h = 9 + ((i * 3) % 4) * 4.2;
          const r = 5 + (i % 2) * 2;
          addFar(this.geoSpike, farMats[i % 3], x, h / 2, -120 - (i % 3) * 6, r, h, r, 0, i * 0.4);
        }
        addFar(this.geoRock, farMats[2], -20, 2.5, -116, 5, 3.5, 4, 0, 0.4);
        addFar(this.geoRock, farMats[2], 23, 2.2, -117, 4.5, 3, 4, 0, 1.1);
      } else {
        for (let i = 0; i < 8; i += 1) {
          const x = farX(i);
          const h = 12 + ((i * 5) % 4) * 5;
          addFar(this.geoSpike, farMats[i % 3], x, h / 2, -120 - (i % 3) * 6, 3.2 + (i % 2) * 1.4, h, 3.2, 0, i * 0.5);
        }
        addFar(this.geoArch, farMats[2], -24, 0, -114, 9, 7, 3, 0, 0);
        addFar(this.geoArch, farMats[2], 25, 0, -116, 8, 6.5, 3, 0, 0.1);
      }

      const clouds: SceneryCloud[] = [];
      const cloudData: readonly { readonly x: number; readonly y: number; readonly z: number; readonly sx: number; readonly sy: number; readonly sz: number }[] = [
        { x: -17, y: 16, z: -120, sx: 7.2, sy: 2.2, sz: 3.2 },
        { x: 16, y: 18, z: -134, sx: 5.8, sy: 1.8, sz: 2.8 },
        { x: -3, y: 20, z: -148, sx: 4.6, sy: 1.4, sz: 2.4 },
      ];
      cloudData.forEach((data, index) => {
        const mesh = new THREE.Mesh(this.geoBlob, cloudMat);
        mesh.position.set(data.x, data.y, data.z);
        mesh.scale.set(data.sx, data.sy, data.sz);
        mesh.renderOrder = 2;
        group.add(mesh);
        clouds.push({ mesh, baseX: data.x, baseY: data.y, phase: index * 2.1, speed: 0.35 + index * 0.12 });
      });

      this.sceneries.push({ id: theme.id, group, props, clouds });
    }
  }

  private buildPlayer(): void {
    this.root.add(this.playerRoot);
    this.playerRoot.add(this.playerRig);

    const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Mesh => {
      this.track(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // 圆润豆形躯干：上宽下略窄、光滑旋转体，厚度按 z 轴压到约 0.62
    const TORSO_Y0 = 0.46;
    const TORSO_Y1 = 1.52;
    const torsoRadius = (t: number): number =>
      0.39 * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.45) * (0.8 + 0.4 * t);
    const torsoProfile = (t0: number, t1: number, inflate: number, samples: number): THREE.Vector2[] => {
      const points: THREE.Vector2[] = [];
      for (let i = 0; i <= samples; i += 1) {
        const t = t0 + (t1 - t0) * (i / samples);
        points.push(new THREE.Vector2(torsoRadius(t) * inflate, TORSO_Y0 + (TORSO_Y1 - TORSO_Y0) * t));
      }
      return points;
    };

    const torsoGeo = new THREE.LatheGeometry(torsoProfile(0, 1, 1, 20), 28);
    torsoGeo.scale(1, 1, 0.8);
    addPart(torsoGeo, this.playerBodyMat, this.playerRig, 0, 0, 0);

    // 深色短裤分色 + trim 色细腰带
    const shortsGeo = new THREE.LatheGeometry(torsoProfile(0, 0.27, 1.025, 6), 28);
    shortsGeo.scale(1, 1, 0.8);
    addPart(shortsGeo, this.playerMaskMat, this.playerRig, 0, 0, 0);
    const beltGeo = new THREE.TorusGeometry(0.322, 0.032, 10, 26);
    beltGeo.rotateX(Math.PI / 2);
    beltGeo.scale(1, 1, 0.8);
    addPart(beltGeo, this.playerTrimMat, this.playerRig, 0, 0.75, 0);

    // 大号光滑圆头（约占总高 1/3，无头带/尖角/方盒）
    const headGeo = new THREE.SphereGeometry(0.4, 32, 24);
    headGeo.scale(1, 0.98, 1);
    addPart(headGeo, this.playerBodyMat, this.playerRig, 0, 1.73, 0);
    // 极简克制的两只小深色椭圆眼睛（朝向 -z 前方）
    for (const side of [-1, 1]) {
      const eyeGeo = new THREE.SphereGeometry(0.048, 14, 10);
      eyeGeo.scale(0.78, 1.32, 0.55);
      const eye = addPart(eyeGeo, this.playerMaskMat, this.playerRig, side * 0.14, 1.745, -0.362);
      eye.rotation.y = -side * 0.34;
    }

    // 小巧圆润软披肩：圆角梯形短披风（上宽 0.44 / 下宽 0.34 / 长 0.46），向后飘起露出蓝色躯干背面
    const capeShape = new THREE.Shape();
    const capeTop = 0.22;
    const capeBottom = 0.17;
    const capeCorner = 0.075;
    const capeLen = 0.46;
    capeShape.moveTo(-capeTop + 0.04, 0);
    capeShape.quadraticCurveTo(-capeTop, 0, -capeTop, -0.05);
    capeShape.lineTo(-capeBottom, -capeLen + capeCorner);
    capeShape.quadraticCurveTo(-capeBottom, -capeLen, -capeBottom + capeCorner, -capeLen);
    capeShape.lineTo(capeBottom - capeCorner, -capeLen);
    capeShape.quadraticCurveTo(capeBottom, -capeLen, capeBottom, -capeLen + capeCorner);
    capeShape.lineTo(capeTop, -0.05);
    capeShape.quadraticCurveTo(capeTop, 0, capeTop - 0.04, 0);
    capeShape.closePath();
    const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 2,
      curveSegments: 6,
    });
    capeGeo.translate(0, 0, -0.018);

    this.capeGroup = new THREE.Group();
    this.capeGroup.position.set(0, 1.45, 0.35);
    this.capeGroup.rotation.x = -0.58;
    this.playerRig.add(this.capeGroup);
    addPart(capeGeo, this.playerCapeMat, this.capeGroup, 0, 0, 0);
    // 仅保留领口一颗小扣，去掉下摆横条与双扣
    const claspGeo = new THREE.SphereGeometry(0.04, 12, 10);
    claspGeo.scale(1, 1, 0.65);
    addPart(claspGeo, this.playerTrimMat, this.capeGroup, 0, -0.035, 0.04);

    // 围巾：绕颈一圈的细圆润软领 + 两条细短飘带（枢轴在颈后两侧，向外后方飘）
    const scarfRingGeo = new THREE.TorusGeometry(0.28, 0.065, 12, 26);
    scarfRingGeo.rotateX(Math.PI / 2);
    scarfRingGeo.scale(1, 1, 0.86);
    addPart(scarfRingGeo, this.playerScarfMat, this.playerRig, 0, 1.4, 0.01);

    const makeScarfTail = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.22, 1.4, 0.27);
      group.rotation.x = -0.62;
      group.rotation.z = side * 0.42;
      this.playerRig.add(group);
      const tailGeo = new THREE.CapsuleGeometry(0.055, 0.15, 6, 12);
      tailGeo.scale(1, 1, 0.85);
      tailGeo.translate(0, -0.17, 0);
      addPart(tailGeo, this.playerScarfMat, group, 0, 0, 0);
      return group;
    };
    this.scarfL = makeScarfTail(-1);
    this.scarfR = makeScarfTail(1);

    // 腿：body 色短腿 + mask 色圆头大靴子 + trim 鞋底（脚底最低点 y≈0）
    const makeLeg = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.18, 0.58, 0);
      this.playerRig.add(group);
      const legGeo = capsuleBetween(vec(0, -0.03, 0), vec(0, -0.36, 0), 0.125, 14, 6);
      addPart(legGeo, this.playerBodyMat, group, 0, 0, 0);
      const bootGeo = new THREE.SphereGeometry(0.155, 18, 14);
      bootGeo.scale(1.02, 0.78, 1.34);
      addPart(bootGeo, this.playerMaskMat, group, 0, -0.455, -0.055);
      const soleGeo = new THREE.SphereGeometry(0.162, 18, 12);
      soleGeo.scale(1.02, 0.26, 1.34);
      addPart(soleGeo, this.playerTrimMat, group, 0, -0.538, -0.055);
      return group;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // 手臂：body 色胶囊手臂 + mask 色圆手套 + trim 袖口，肩部枢轴略降/内收与躯干贴合
    const makeArm = (side: number): { arm: THREE.Group } => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.375, 1.31, 0);
      arm.rotation.z = side * 0.38;
      this.playerRig.add(arm);
      const armGeo = capsuleBetween(vec(0, 0.03, 0), vec(0, -0.32, 0), 0.13, 14, 6);
      addPart(armGeo, this.playerBodyMat, arm, 0, 0, 0);
      const gloveGeo = new THREE.SphereGeometry(0.145, 18, 14);
      addPart(gloveGeo, this.playerMaskMat, arm, 0, -0.45, 0.03);
      const cuffGeo = new THREE.TorusGeometry(0.118, 0.032, 10, 18);
      cuffGeo.rotateX(Math.PI / 2);
      addPart(cuffGeo, this.playerTrimMat, arm, 0, -0.34, 0.015);
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.46, 0.055);
      pivot.scale.x = side;
      arm.add(pivot);
      const meshes: { readonly id: WeaponId; readonly mesh: THREE.Group }[] = [];
      WEAPONS.forEach((weapon, index) => {
        // 刀身放大 1.2 倍保持明亮发光；深色描边背衬 + 深色握柄 + 金色护手提升晴空赛道对比
        const bladeGeo = createBladeGeometry(weapon.shape);
        bladeGeo.scale(1.2, 1.2, 1.2);
        bladeGeo.translate(0.14, 0.05, 0);
        const outlineGeo = bladeGeo.clone();
        outlineGeo.scale(1.03, 1.14, 0.55);
        const guardGeo = new THREE.SphereGeometry(0.12, 14, 10);
        guardGeo.scale(0.45, 1.15, 1);
        guardGeo.translate(0.15, 0.03, 0);
        const gripGeo = new THREE.CapsuleGeometry(0.052, 0.12, 4, 10);
        gripGeo.rotateZ(Math.PI / 2);
        gripGeo.translate(-0.06, 0, 0);
        const group = new THREE.Group();
        group.add(
          new THREE.Mesh(this.track(outlineGeo), this.playerMaskMat),
          new THREE.Mesh(this.track(bladeGeo), this.bladeMats[index]),
          new THREE.Mesh(this.track(gripGeo), this.playerMaskMat),
          new THREE.Mesh(this.track(guardGeo), this.bladeGuardMat),
        );
        // 双刃左右对称：向身体两侧斜下外展约 29°、略朝镜头后侧（+z），背面跑姿两把都清晰可见
        group.rotation.set(0.05, -0.35, -0.88);
        group.visible = false;
        pivot.add(group);
        meshes.push({ id: weapon.id, mesh: group });
      });
      this.blades.push({ pivot, meshes });
      return { arm };
    };
    this.armL = makeArm(-1).arm;
    this.armR = makeArm(1).arm;

    this.playerLabel.sprite.position.set(0, PLAYER_LABEL_Y, 0.12);
    this.playerRoot.add(this.playerLabel.sprite);

    this.playerShadow = new THREE.Mesh(this.geoDisc, this.playerShadowMat);
    this.playerShadow.position.set(0, 0.03, 0);
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.root.add(this.playerShadow);
  }

  private buildGatePool(): void {
    // 当前段最多 4 排 ×3 = 12，预载下一段最多 12；28 留足余量
    for (let i = 0; i < 28; i += 1) {
      const group = new THREE.Group();
      const arch = new THREE.Mesh(this.gateArchGeo, this.gateArchMats.add);
      arch.scale.set(1.0, 1.75, 1.0);
      group.add(arch);
      const plane = new THREE.Mesh(this.gatePlaneGeo, this.gatePlaneMats.add);
      plane.position.y = 0.86;
      plane.renderOrder = 3;
      group.add(plane);
      const label = this.track(
        new LabelSprite(512, 176, 2.25, 0.77, 82, '#ffffff', '#10204c', 'rgba(120,220,255,0.9)'),
      );
      label.sprite.position.set(0, 2.34, 0.04);
      group.add(label.sprite);
      group.visible = false;
      this.root.add(group);
      this.gateSlots.push({ group, arch, plane, label, active: false, passed: false, pulse: 0, tone: 'add' });
    }
  }

  private buildEnemyPool(): void {
    // 当前段 + 预载段最多各 2 列 → 4 个等级牌；6 留余量
    for (let i = 0; i < 6; i += 1) {
      const label = this.track(
        new LabelSprite(384, 144, 2.5, 0.94, 64, '#ffffff', '#0f3d20', 'rgba(120,255,140,0.55)', NORMAL_BADGE_PLATE),
      );
      label.sprite.visible = false;
      this.root.add(label.sprite);
      this.enemyLabels.push({ label, inUse: false });
    }
    // 当前段 + 预载段最多各 2 列 ×9 = 36 只；48 留余量
    for (let i = 0; i < 48; i += 1) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.enemyNormalGeos[i % this.enemyNormalGeos.length], this.enemyNormalMat);
      group.add(body);
      group.visible = false;
      this.root.add(group);
      this.enemySlots.push({
        group,
        body,
        active: false,
        dying: false,
        timer: 0,
        baseX: 0,
        baseZOffset: 0,
        baseScale: 1,
        phase: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinZ: 0,
      });
    }
  }

  private buildTrapPool(): void {
    // 每段最多 2 个陷阱，当前段 + 预载段共 4
    for (let i = 0; i < 4; i += 1) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(this.geoTrap, this.trapMat);
      group.add(mesh);
      group.visible = false;
      this.root.add(group);
      this.trapSlots.push({ group, active: false, lane: 0 });
    }
  }

  private buildGemPool(): void {
    // 每段 2 个宝石点，当前段 + 预载段共 4；8 留余量
    for (let i = 0; i < 8; i += 1) {
      const group = new THREE.Group();
      const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
      outer.scale.set(1, 1.35, 1);
      group.add(outer);
      const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
      inner.scale.set(1, 1.35, 1);
      group.add(inner);
      group.visible = false;
      this.root.add(group);
      this.gemSlots.push({ group, active: false, taken: false, timer: 0, phase: 0 });
    }
  }

  private buildJumpPool(): void {
    const addBox = (
      parent: THREE.Object3D,
      mat: THREE.Material,
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(this.geoBox, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      if (rx !== 0) mesh.rotation.x = rx;
      parent.add(mesh);
      return mesh;
    };

    // 当前段 + 预载段最多各 1 个跳台；4 个槽位留余量
    for (let i = 0; i < 4; i += 1) {
      const group = new THREE.Group();
      group.visible = false;
      this.root.add(group);

      // ---- 弹簧台：蓝色台面 + 3 根深色线圈弹簧 + 3 个上箭头牌面 ----
      addBox(group, this.jumpPadDarkMat, 1.76, 0.1, 1.5, 0, 0.05, 0);
      for (const x of [-0.55, 0, 0.55]) {
        for (let ring = 0; ring < 3; ring += 1) {
          const coil = new THREE.Mesh(this.jumpCoilGeo, this.jumpPadDarkMat);
          coil.position.set(x, 0.14 + ring * 0.11, 0);
          coil.rotation.x = Math.PI / 2;
          group.add(coil);
        }
      }
      const padTop = new THREE.Group();
      padTop.position.set(0, 0.48, 0);
      group.add(padTop);
      addBox(padTop, this.jumpPadTrimMat, 1.94, 0.08, 1.68, 0, 0.04, 0);
      addBox(padTop, this.jumpPadMat, 1.8, 0.14, 1.54, 0, 0.13, 0);
      const face = new THREE.Mesh(this.jumpPadFaceGeo, this.jumpPadFaceMat);
      face.rotation.x = -Math.PI / 2;
      face.position.set(0, 0.205, 0);
      padTop.add(face);

      // 贴地青色光环：只提升弹簧台在路面上的可见性，不是平台
      const glowRing = new THREE.Mesh(this.jumpPadRingGeo, this.jumpPadGlowMat);
      glowRing.position.y = 0.025;
      glowRing.renderOrder = 2;
      group.add(glowRing);

      // ---- 空中宝石串：5 颗紫色宝石沿弹跳飞行弧线排列 ----
      const gems: JumpGemSlot[] = [];
      for (let g = 0; g < JUMP_GEM_COUNT; g += 1) {
        const gemGroup = new THREE.Group();
        const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
        outer.scale.set(0.84, 1.12, 0.84);
        const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
        inner.scale.set(0.84, 1.12, 0.84);
        gemGroup.add(outer, inner);
        const baseY = jumpGemBaseY(JUMP_GEM_LOCAL_Z[g]);
        gemGroup.position.set(0, baseY, JUMP_GEM_LOCAL_Z[g]);
        gemGroup.visible = false;
        group.add(gemGroup);
        gems.push({ group: gemGroup, baseY, collectAt: 0, collected: false, timer: 0 });
      }

      this.jumpSlots.push({
        group,
        padTop,
        gems,
        active: false,
        compressTimer: 0,
        collectActive: false,
        collectTimer: 0,
      });
    }
  }

  private buildBoss(): void {
    this.root.add(this.bossGroup);
    this.bossGroup.visible = false;
    this.bossGroup.add(this.bossBody);

    const armorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3b2b5c,
        emissive: 0x24123a,
        emissiveIntensity: 0.35,
        roughness: 0.5,
        metalness: 0.3,
        flatShading: true,
      }),
    );
    const armor2Mat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x2a1f4a,
        emissive: 0x160c2c,
        emissiveIntensity: 0.35,
        roughness: 0.48,
        metalness: 0.3,
        flatShading: true,
      }),
    );
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0x8a4a10,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.4,
        flatShading: true,
      }),
    );
    const hornMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x7a2a3a,
        emissive: 0x4a1020,
        emissiveIntensity: 0.35,
        roughness: 0.45,
        flatShading: true,
      }),
    );
    const coreMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
    coreMat.toneMapped = false;
    const glowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xff7a2e,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowMat.toneMapped = false;
    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    eyeMat.toneMapped = false;
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ringMat.toneMapped = false;

    const addBossPart = (mesh: THREE.Mesh): THREE.Mesh => {
      this.bossBody.add(mesh);
      this.bossParts.push({
        mesh,
        basePos: mesh.position.clone(),
        baseScale: mesh.scale.clone(),
        baseRot: mesh.rotation.clone(),
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
      });
      return mesh;
    };
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      this.track(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      return m;
    };

    const torso = mesh(new THREE.DodecahedronGeometry(1.25, 0), armorMat, 0, 2.25, 0);
    torso.scale.set(1.05, 1.15, 0.95);
    addBossPart(torso);
    const chest = mesh(new THREE.OctahedronGeometry(0.72, 0), goldMat, 0, 2.38, 0.92);
    chest.scale.set(1.0, 0.82, 0.55);
    addBossPart(chest);
    this.bossCore = addBossPart(mesh(new THREE.SphereGeometry(0.4, 16, 12), coreMat, 0, 2.35, 1.3));
    this.bossCoreGlow = addBossPart(mesh(new THREE.SphereGeometry(0.62, 16, 12), glowMat, 0, 2.35, 1.28));
    this.bossCoreGlow.renderOrder = 5;

    let armLeft: THREE.Mesh | null = null;
    let armRight: THREE.Mesh | null = null;
    for (const side of [-1, 1]) {
      const shoulder = mesh(new THREE.DodecahedronGeometry(0.6, 0), armor2Mat, side * 1.12, 2.85, 0.12);
      shoulder.scale.set(1, 0.85, 1);
      addBossPart(shoulder);
      const arm = mesh(new THREE.DodecahedronGeometry(0.5, 0), armorMat, side * 1.38, 1.55, 0.32);
      arm.scale.set(0.9, 1.15, 0.9);
      addBossPart(arm);
      if (side < 0) armLeft = arm;
      else armRight = arm;
      const horn = mesh(new THREE.ConeGeometry(0.28, 1.15, 5), hornMat, side * 0.62, 4.02, 0);
      horn.rotation.z = side * -0.38;
      addBossPart(horn);
      const eye = mesh(new THREE.BoxGeometry(0.24, 0.1, 0.08), eyeMat, side * 0.38, 2.72, 1.08);
      eye.rotation.z = side * 0.12;
      addBossPart(eye);
    }
    this.bossArmL = armLeft ?? this.bossCore;
    this.bossArmR = armRight ?? this.bossCore;
    const crown = mesh(new THREE.ConeGeometry(0.16, 0.6, 4), armor2Mat, 0, 3.6, -0.15);
    crown.rotation.x = -0.12;
    addBossPart(crown);

    this.bossRingA = new THREE.Mesh(this.track(new THREE.TorusGeometry(2.25, 0.07, 8, 36)), ringMat);
    this.bossRingA.position.set(0, 2.3, -0.45);
    this.bossGroup.add(this.bossRingA);
    this.bossRingB = new THREE.Mesh(this.track(new THREE.TorusGeometry(1.8, 0.055, 8, 32)), ringMat);
    this.bossRingB.position.set(0, 0.16, 0);
    this.bossRingB.rotation.x = Math.PI / 2;
    this.bossGroup.add(this.bossRingB);

    this.bossShadow = new THREE.Mesh(this.geoDisc, this.shadowMat);
    this.bossShadow.position.set(0, 0.04, 0);
    this.bossShadow.scale.set(2.2, 1, 2.2);
    this.bossGroup.add(this.bossShadow);

    this.bossLabel.sprite.position.set(0, 5.1, 0.2);
    this.bossGroup.add(this.bossLabel.sprite);
  }

  /* ---------------------------- 绘制天空 / 路面 ---------------------------- */

  private drawSky(theme: ThemeDef): void {
    const c = this.skyCanvas.getContext('2d');
    if (!c) return;
    const w = 512;
    const h = 512;
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, hexColor(theme.skyTop));
    grad.addColorStop(0.42, hexColor(theme.skyMid));
    grad.addColorStop(0.68, hexColor(theme.skyHorizon));
    grad.addColorStop(1, hexColor(theme.skyBottom));
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);

    const drawGlow = (x: number, y: number, radius: number, color: number, alpha: number): void => {
      const g = c.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, rgba(color, alpha));
      g.addColorStop(0.55, rgba(color, alpha * 0.35));
      g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    };
    const drawCloud = (x: number, y: number, rx: number, ry: number, alpha: number): void => {
      c.globalAlpha = alpha;
      c.fillStyle = hexColor(theme.cloud);
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.ellipse(x + rx * 0.55, y + ry * 0.2, rx * 0.65, ry * 0.8, 0, 0, Math.PI * 2);
      c.ellipse(x - rx * 0.55, y + ry * 0.24, rx * 0.6, ry * 0.7, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    };

    if (theme.id === 'skyport') {
      drawGlow(392, 100, 160, theme.sunGlow, 0.55);
      c.fillStyle = hexColor(theme.sun);
      c.beginPath();
      c.arc(392, 100, 42, 0, Math.PI * 2);
      c.fill();
      drawCloud(86, 178, 66, 19, 0.6);
      drawCloud(190, 140, 44, 14, 0.42);
      drawCloud(452, 228, 58, 16, 0.5);
      drawCloud(292, 246, 52, 13, 0.32);
    } else if (theme.id === 'sunset') {
      drawGlow(366, 312, 180, theme.sunGlow, 0.68);
      c.fillStyle = hexColor(theme.sun);
      c.beginPath();
      c.arc(366, 312, 58, 0, Math.PI * 2);
      c.fill();
      drawCloud(104, 170, 82, 15, 0.36);
      drawCloud(300, 210, 68, 13, 0.3);
      drawCloud(456, 154, 54, 12, 0.32);
      drawCloud(176, 272, 96, 14, 0.24);
    } else {
      for (let i = 0; i < 46; i += 1) {
        const x = (i * 89 + 37) % w;
        const y = (i * 53 + 11) % 270;
        const radius = 0.9 + (i % 3) * 0.55;
        c.globalAlpha = 0.45 + (i % 4) * 0.12;
        c.fillStyle = '#f2fff8';
        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      drawGlow(392, 96, 120, theme.sunGlow, 0.45);
      c.fillStyle = hexColor(theme.sun);
      c.beginPath();
      c.arc(392, 96, 42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(theme.skyTop, 0.92);
      c.beginPath();
      c.arc(412, 82, 36, 0, Math.PI * 2);
      c.fill();
      drawCloud(104, 250, 78, 15, 0.2);
      drawCloud(310, 292, 92, 14, 0.18);
      drawCloud(470, 206, 52, 11, 0.2);
    }

    // 地平线附近的一层柔光，让远景和天空衔接得更自然
    const haze = c.createLinearGradient(0, 300, 0, 430);
    haze.addColorStop(0, rgba(theme.skyHorizon, 0));
    haze.addColorStop(1, rgba(theme.skyHorizon, 0.55));
    c.fillStyle = haze;
    c.fillRect(0, 300, w, 130);
  }

  private drawRoad(theme: ThemeDef): void {
    const c = this.roadCanvas.getContext('2d');
    if (!c) return;
    const w = 256;
    const h = 512;
    c.clearRect(0, 0, w, h);
    c.fillStyle = hexColor(theme.shoulder);
    c.fillRect(0, 0, w, h);
    c.fillStyle = hexColor(theme.road);
    c.fillRect(18, 0, w - 36, h);

    c.fillStyle = hexColor(theme.laneLine);
    c.globalAlpha = 0.18;
    c.fillRect(18, 0, 7, h);
    c.fillRect(w - 25, 0, 7, h);
    c.globalAlpha = 1;

    // 车道分隔虚线：每 128px 一段，512 正好 4 段，首尾无缝
    for (const x of [93, 163]) {
      for (let y = 0; y < h; y += 128) {
        c.globalAlpha = 0.82;
        c.fillStyle = hexColor(theme.laneLine);
        c.fillRect(x - 2.5, y, 5, 80);
      }
    }
    c.globalAlpha = 1;

    // 每条道上的双箭头，指向远方
    c.strokeStyle = hexColor(theme.arrow);
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const x of [58, 128, 198]) {
      for (const y of [128, 384]) {
        c.globalAlpha = 0.52;
        c.beginPath();
        c.moveTo(x - 18, y + 10);
        c.lineTo(x, y - 8);
        c.lineTo(x + 18, y + 10);
        c.stroke();
        c.beginPath();
        c.moveTo(x - 18, y + 32);
        c.lineTo(x, y + 14);
        c.lineTo(x + 18, y + 32);
        c.stroke();
      }
    }
    c.globalAlpha = 1;

    c.fillStyle = hexColor(theme.edge);
    c.fillRect(7, 0, 6, h);
    c.fillRect(w - 13, 0, 6, h);

    c.fillStyle = 'rgba(255,255,255,0.055)';
    for (let i = 0; i < 6; i += 1) c.fillRect(22, 36 + i * 86, w - 44, 10);
  }

  /* ---------------------------- 事件与角色更新 ---------------------------- */

  private restoreBoss(): void {
    this.bossBody.position.set(0, 0, 0);
    this.bossBody.rotation.set(0, 0, 0);
    this.bossBody.scale.set(1, 1, 1);
    for (const part of this.bossParts) {
      part.mesh.position.copy(part.basePos);
      part.mesh.scale.copy(part.baseScale);
      part.mesh.rotation.copy(part.baseRot);
      part.mesh.visible = true;
    }
    this.bossShadow.visible = true;
    this.bossRingA.visible = true;
    this.bossRingB.visible = true;
    this.bossRingB.scale.setScalar(1);
    this.bossCore.scale.setScalar(1);
    this.bossCoreGlow.scale.setScalar(1);
    this.bossShattering = false;
    this.bossShatterTime = 0;
    this.bossRecoil = 0;
    this.bossDefeatedHidden = false;
  }

  private updateScenery(time: number, scrollDelta: number): void {
    for (const scenery of this.sceneries) {
      for (const prop of scenery.props) {
        prop.z += scrollDelta;
        if (prop.z > 14) prop.z -= PROP_SPAN;
        prop.mesh.position.z = prop.z;
      }
      for (const cloud of scenery.clouds) {
        cloud.mesh.position.x = cloud.baseX + Math.sin(time * cloud.speed + cloud.phase) * 3.2;
        cloud.mesh.position.y = cloud.baseY + Math.sin(time * 0.6 + cloud.phase) * 0.4;
      }
    }
  }

  private updatePylons(scrollDelta: number): void {
    for (const pylon of this.pylons) {
      pylon.z += scrollDelta;
      if (pylon.z > 12) pylon.z -= PYLON_SPAN;
      pylon.mesh.position.z = pylon.z;
    }
  }

  private updateGateRows(dt: number, time: number, absProgress: number): void {
    for (const bindings of [this.currentBindings, this.preloadedBindings]) {
      if (!bindings) continue;
      for (const row of bindings.gateRows) {
        const z = absProgress - row.absD;
        for (let lane = 0; lane < 3; lane += 1) {
          const slot = row.slots[lane];
          if (!slot.active) continue;
          if (z > 10) {
            slot.group.visible = false;
            slot.label.sprite.visible = false;
            continue;
          }
          slot.group.visible = true;
          slot.group.position.set(LANE_X[lane], 0, z);
          const labelZ = z + 0.04;
          const showLabel = labelZ > LABEL_CULL_Z;
          slot.label.sprite.visible = showLabel;
          if (showLabel) slot.label.setOpacity(this.labelFade(labelZ));
          if (slot.passed) {
            slot.pulse = Math.max(0, slot.pulse - dt * 3.2);
            const pop = Math.sin(slot.pulse * Math.PI) * 0.14;
            slot.arch.scale.set(1.0 + pop, 1.75 + pop, 1.0 + pop);
            slot.plane.scale.setScalar(1 + pop * 1.6);
            slot.arch.rotation.y = slot.pulse * 0.6;
          } else {
            const wobble = Math.sin(time * 4.2 + lane * 1.7 + row.absD);
            slot.arch.scale.set(1.0, 1.75 + wobble * 0.025, 1.0);
            slot.plane.scale.set(1 + wobble * 0.035, 1 + Math.sin(time * 5.2 + lane) * 0.03, 1);
            slot.arch.rotation.y = 0;
          }
        }
      }
    }
  }

  private updateHazards(time: number, absProgress: number): void {
    for (const bindings of [this.currentBindings, this.preloadedBindings]) {
      if (!bindings) continue;
      for (const hazard of bindings.hazards) {
        const z = absProgress - hazard.absD;
        const passed = z > 10;
        for (const entry of hazard.enemies) {
          const labelZ = z - entry.labelOffset;
          const showLabel = !passed && !entry.killed && labelZ > LABEL_CULL_Z;
          const label = entry.labelSlot.label;
          label.sprite.visible = showLabel;
          if (showLabel) {
            label.sprite.position.set(LANE_X[entry.lane], entry.labelY, labelZ);
            label.setOpacity(this.labelFade(labelZ));
          }
          if (passed) {
            for (const slot of entry.slots) {
              if (!slot.dying) {
                slot.active = false;
                slot.group.visible = false;
              }
            }
            continue;
          }
          for (const slot of entry.slots) {
            if (!slot.active || slot.dying) continue;
            const y = 0.04 + Math.sin(time * 5 + slot.phase) * 0.04;
            slot.group.visible = true;
            slot.group.position.set(slot.baseX, y, z + slot.baseZOffset);
            slot.group.rotation.y = Math.sin(time * 3.1 + slot.phase) * 0.24;
            slot.group.rotation.z = Math.sin(time * 4.3 + slot.phase) * 0.07;
            slot.group.rotation.x = Math.sin(time * 3.7 + slot.phase * 1.3) * 0.05;
          }
        }
        if (hazard.trap) {
          const trap = hazard.trap;
          const slot = trap.slot;
          if (!slot.active) continue;
          if (passed) {
            slot.active = false;
            slot.group.visible = false;
            continue;
          }
          slot.group.visible = true;
          slot.group.position.set(LANE_X[trap.lane], 0, z);
          slot.group.scale.set(1, 1 + Math.sin(time * 6) * 0.025, 1);
          slot.group.rotation.y = Math.sin(time * 2.5) * 0.03;
        }
      }
    }
  }

  private updateGems(dt: number, time: number, absProgress: number): void {
    for (const bindings of [this.currentBindings, this.preloadedBindings]) {
      if (!bindings) continue;
      for (const gem of bindings.gemBindings) {
        const slot = gem.slot;
        if (!slot.active) continue;
        if (slot.taken) {
          slot.timer += dt;
          slot.group.position.y += dt * 3.2;
          slot.group.rotation.y += dt * 12;
          slot.group.scale.setScalar(1 + slot.timer * 3.2);
          if (slot.timer > 0.2) {
            slot.active = false;
            slot.group.visible = false;
          }
          continue;
        }
        const z = absProgress - gem.absD;
        if (z > 9) {
          slot.active = false;
          slot.group.visible = false;
          continue;
        }
        slot.group.visible = true;
        slot.group.position.set(LANE_X[gem.lane], 1.02 + Math.sin(time * 4.2 + slot.phase) * 0.12, z);
        slot.group.rotation.y += dt * 2.4;
        slot.group.rotation.x = Math.sin(time * 2.2 + slot.phase) * 0.18;
        slot.group.scale.setScalar(1 + Math.sin(time * 5.4 + slot.phase) * 0.06);
      }
    }
  }

  private updateJumpSlots(dt: number, time: number, absProgress: number): void {
    for (const bindings of [this.currentBindings, this.preloadedBindings]) {
      if (!bindings) continue;
      for (const jump of bindings.jumpEntries) {
        const slot = jump.slot;
        if (!slot.active) continue;
        const z = absProgress - jump.absD;
        if (z > 10) {
          slot.group.visible = false;
          continue;
        }
        const lane = clampLane(jump.lane);
        const x = LANE_X[lane];
        slot.group.visible = true;
        slot.group.position.set(x, 0, z);

        // 弹簧台压缩回弹（约 0.3s）
        if (slot.compressTimer > 0) {
          slot.compressTimer = Math.max(0, slot.compressTimer - dt);
          const elapsed = JUMP_PAD_ANIM - slot.compressTimer;
          const k = Math.sin(clamp(elapsed / JUMP_PAD_ANIM, 0, 1) * Math.PI);
          slot.padTop.position.y = -0.22 * k;
          slot.padTop.scale.set(1 + 0.06 * k, 1 - 0.18 * k, 1 + 0.06 * k);
        } else {
          slot.padTop.position.y = 0;
          slot.padTop.scale.set(1, 1, 1);
        }

        const gemCount = Math.max(0, Math.min(slot.gems.length, jump.gems));
        if (slot.collectActive) {
          slot.collectTimer += dt;
          for (let i = 0; i < slot.gems.length; i += 1) {
            const gem = slot.gems[i];
            if (i >= gemCount) {
              gem.group.visible = false;
              continue;
            }
            if (!gem.collected && slot.collectTimer >= gem.collectAt - 0.01) {
              gem.collected = true;
              gem.timer = 0;
              const gy = gem.group.position.y;
              const gz = z + gem.group.position.z;
              this.spawnFlash(x, gy, gz, 0xd7b3ff, 0.45, 1.35, 0.16);
              this.burst(x, gy, gz, 0xc9a8ff, 7, 3.4, 0.36, 0.16, 2);
              this.burst(x, gy, gz, 0x9ff7ff, 4, 2.6, 0.3, 0.14, 2);
            }
            if (gem.collected) {
              gem.timer += dt;
              const k = clamp(gem.timer / 0.16, 0, 1);
              gem.group.scale.setScalar(Math.max(0.01, 1 + 0.35 * Math.sin(k * Math.PI) - k * k));
              gem.group.position.y = gem.baseY + k * 0.9;
              gem.group.rotation.y += dt * 14;
              if (k >= 1) gem.group.visible = false;
              else gem.group.visible = true;
            } else {
              gem.group.visible = true;
              gem.group.position.y = gem.baseY + Math.sin(time * 3.4 + i * 0.7 + jump.id) * 0.1;
              gem.group.rotation.y += dt * 2.2;
              gem.group.scale.setScalar(1 + Math.sin(time * 4.6 + i) * 0.05);
            }
          }
        } else {
          for (let i = 0; i < slot.gems.length; i += 1) {
            const gem = slot.gems[i];
            if (i >= gemCount) {
              gem.group.visible = false;
              continue;
            }
            gem.group.visible = true;
            gem.group.position.y = gem.baseY + Math.sin(time * 3.4 + i * 0.7 + jump.id) * 0.1;
            gem.group.rotation.y += dt * 2.2;
            gem.group.scale.setScalar(1 + Math.sin(time * 4.6 + i) * 0.05);
          }
        }
      }
    }
  }

  private updateEnemyDeaths(dt: number): void {
    for (const slot of this.enemySlots) {
      if (!slot.active || !slot.dying) continue;
      slot.timer += dt;
      slot.group.position.x += slot.vx * dt;
      slot.group.position.y += slot.vy * dt;
      slot.group.position.z += slot.vz * dt;
      slot.vy -= 14 * dt;
      slot.group.rotation.x += slot.spinX * dt;
      slot.group.rotation.z += slot.spinZ * dt;
      slot.group.scale.setScalar(Math.max(0.01, slot.baseScale * (1 - slot.timer * 1.15)));
      if (slot.timer > 0.82 || slot.group.position.y < -0.6) {
        slot.active = false;
        slot.dying = false;
        slot.group.visible = false;
      }
    }
  }

  private updateBoss(dt: number, time: number, absProgress: number): void {
    const binding = this.bossBinding;
    if (!binding) return;
    const z = absProgress - binding.absD - BOSS_OFFSET;
    this.bossGroup.position.set(0, 0, z);
    if (this.bossShattering) {
      this.bossShatterTime += dt;
      const t = this.bossShatterTime;
      for (const part of this.bossParts) {
        const m = part.mesh;
        m.position.set(
          part.basePos.x + part.vel.x * t,
          part.basePos.y + part.vel.y * t - 4.2 * t * t,
          part.basePos.z + part.vel.z * t,
        );
        m.rotation.set(
          part.baseRot.x + part.spin.x * t,
          part.baseRot.y + part.spin.y * t,
          part.baseRot.z + part.spin.z * t,
        );
        const s = Math.max(0.01, 1 - t * 0.95);
        m.scale.set(part.baseScale.x * s, part.baseScale.y * s, part.baseScale.z * s);
      }
      if (this.bossShatterTime > 0.76) {
        this.bossShattering = false;
        this.bossGroup.visible = false;
        this.bossDefeatedHidden = true;
      }
      return;
    }
    if (this.bossDefeatedHidden) return;
    this.bossGroup.visible = true;
    this.bossRecoil = Math.max(0, this.bossRecoil - dt * 3.8);
    const recoil = Math.sin(this.bossRecoil * Math.PI);
    this.bossBody.position.set(0, Math.sin(time * 2) * 0.12, -recoil * 0.5);
    this.bossBody.rotation.set(0, Math.sin(time * 1.2) * 0.055, Math.sin(time * 1.6) * 0.035 + recoil * 0.06);
    this.bossArmL.position.y = 1.55 + Math.sin(time * 2.1) * 0.14;
    this.bossArmR.position.y = 1.55 - Math.sin(time * 2.1) * 0.14;
    this.bossCore.scale.setScalar(1 + Math.sin(time * 9) * 0.06 + recoil * 0.28);
    this.bossCoreGlow.scale.setScalar(1 + Math.sin(time * 7) * 0.1 + recoil * 0.75);
    this.bossRingA.rotation.z = time * 0.8;
    this.bossRingB.scale.setScalar(1 + Math.sin(time * 3) * 0.03);
    this.bossShadow.visible = true;
    this.bossLabel.sprite.visible = true;
    this.bossLabel.setOpacity(this.labelFade(z + 0.2));
  }

  private triggerSlash(duration = 0.36): void {
    this.slashDuration = duration;
    this.slashTimer = duration;
    this.slashDir = this.slashCount % 2 === 0 ? 1 : -1;
    this.slashCount += 1;
  }

  private updatePlayer(dt: number, time: number, frame: WorldFrame): void {
    const targetX = LANE_X[clampLane(frame.targetLane)];
    const prevX = this.playerX;
    this.playerX = damp(this.playerX, targetX, 15, dt);
    const lateralVel = dt > 0 ? (this.playerX - prevX) / dt : 0;
    this.playerRoot.position.x = this.playerX;
    this.playerShadow.position.x = this.playerX;

    if (this.playerDead) {
      this.deathTimer += dt;
      this.chainTimer = 0;
      this.armSpread = damp(this.armSpread, 0, 10, dt);
      // 侧倒姿态：压低重心、双腿微屈、双臂略张开，保证靴子/披风/刀尖不穿地
      this.playerRig.rotation.z = damp(this.playerRig.rotation.z, 0.82, 9, dt);
      this.playerRig.rotation.x = damp(this.playerRig.rotation.x, -0.35, 9, dt);
      this.playerRig.rotation.y = damp(this.playerRig.rotation.y, 0, 9, dt);
      this.playerRig.position.y = damp(this.playerRig.position.y, 0.03, 9, dt);
      this.legL.rotation.x = damp(this.legL.rotation.x, 0.8, 10, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, 0.5, 10, dt);
      this.armL.rotation.z = damp(this.armL.rotation.z, -0.55, 9, dt);
      this.armR.rotation.z = damp(this.armR.rotation.z, 0.55, 9, dt);
      this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
      this.playerShadowMat.opacity = 0.26;
      this.playerRoot.position.y = 0;
      return;
    }

    if (this.hurtTimer > 0) {
      // 受击踉跄：后仰 / 侧倾 / 下沉，双臂张开、披风围巾甩动；与死亡姿态互斥
      this.hurtTimer = Math.max(0, this.hurtTimer - dt);
      const hurtT = clamp(1 - this.hurtTimer / HURT_TIME, 0, 1);
      const punch = Math.sin(hurtT * Math.PI);
      const side = this.hurtSide;
      this.chainTimer = 0;
      this.slashTimer = 0;
      this.lean = damp(this.lean, 0, 14, dt);
      this.armSpread = damp(this.armSpread, 1, 20, dt);
      const armBase = 0.38 + this.armSpread * 1.05;
      this.playerRig.position.y = damp(this.playerRig.position.y, -0.02 * punch, 20, dt);
      this.playerRig.rotation.z = damp(
        this.playerRig.rotation.z,
        this.lean + side * 0.34 * punch - 0.06 * punch,
        16,
        dt,
      );
      this.playerRig.rotation.x = damp(this.playerRig.rotation.x, 0.04 - 0.36 * punch, 16, dt);
      this.playerRig.rotation.y = damp(this.playerRig.rotation.y, side * 0.22 * punch, 14, dt);
      this.legL.rotation.x = damp(this.legL.rotation.x, 0.55 * punch, 18, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, -0.42 * punch, 18, dt);
      this.armL.rotation.x = damp(this.armL.rotation.x, -0.85 * punch, 18, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, -0.7 * punch, 18, dt);
      this.armL.rotation.z = -armBase;
      this.armR.rotation.z = armBase;
      for (let i = 0; i < this.blades.length; i += 1) {
        const hand = this.blades[i];
        const handSide = i === 0 ? -1 : 1;
        hand.pivot.rotation.y = handSide * this.armSpread * 0.55;
        hand.pivot.rotation.z = -handSide * this.armSpread * 0.7;
      }
      this.capeGroup.rotation.x = -(0.6 + punch * 0.6 + Math.sin(time * 14) * 0.14);
      this.capeGroup.rotation.z = side * 0.34 * punch + Math.sin(time * 12) * 0.07;
      this.scarfL.rotation.x = -(0.64 + punch * 0.5 + Math.sin(time * 14) * 0.18);
      this.scarfR.rotation.x = -(0.64 + punch * 0.5 + Math.sin(time * 14 + 1.3) * 0.18);
      this.scarfL.rotation.z = -(0.42 + punch * 0.3);
      this.scarfR.rotation.z = 0.42 + punch * 0.3;
      this.playerShadow.scale.set(PLAYER_SHADOW_SCALE + punch * 0.1, 1, PLAYER_SHADOW_SCALE + punch * 0.1);
      this.playerShadowMat.opacity = 0.26;
      this.playerRoot.position.y = 0;
      this.playerLabel.sprite.position.y = PLAYER_LABEL_Y + punch * 0.12;
      return;
    }

    if (this.jumpTimer > 0) {
      // 弹跳飞行：抛物线弧线升空到 3.2m 再落回地面，全程无平台
      const t = clamp(1 - this.jumpTimer / Math.max(0.01, this.jumpDuration), 0, 1);
      const height = jumpHeightAt(t);
      const hNorm = clamp(height / JUMP_HEIGHT, 0, 1);
      this.playerRoot.position.y = height;
      const shadowScale = PLAYER_SHADOW_SCALE * (1 - 0.45 * hNorm);
      this.playerShadow.scale.set(shadowScale, 1, shadowScale);
      this.playerShadowMat.opacity = 0.26 * (1 - 0.55 * hNorm);
      this.lean = damp(this.lean, 0, 12, dt);
      this.armSpread = damp(this.armSpread, 0.75, 14, dt);
      const armBase = 0.38 + this.armSpread * 1.05;
      const flutter = Math.sin(time * 10);
      this.playerRig.position.y = damp(this.playerRig.position.y, 0, 16, dt);
      this.playerRig.rotation.z = damp(this.playerRig.rotation.z, 0, 14, dt);
      this.playerRig.rotation.x = damp(this.playerRig.rotation.x, -0.42, 14, dt);
      this.playerRig.rotation.y = damp(this.playerRig.rotation.y, 0, 14, dt);
      // 双腿一前一后收起，双臂向后两侧展开（腾空飞翔姿态）
      this.legL.rotation.x = 0.58 + flutter * 0.08;
      this.legR.rotation.x = -0.68 - flutter * 0.08;
      this.armL.rotation.x = 0.82 + flutter * 0.12;
      this.armR.rotation.x = 0.82 - flutter * 0.12;
      this.armL.rotation.z = -(armBase + 0.35);
      this.armR.rotation.z = armBase + 0.35;
      for (let i = 0; i < this.blades.length; i += 1) {
        const hand = this.blades[i];
        const side = i === 0 ? -1 : 1;
        hand.pivot.rotation.y = side * this.armSpread * 0.55;
        hand.pivot.rotation.z = -side * this.armSpread * 0.7;
      }
      this.capeGroup.rotation.x = -(1.3 + Math.sin(time * 11) * 0.16 + hNorm * 0.22);
      this.capeGroup.rotation.z = Math.sin(time * 7) * 0.08;
      this.scarfL.rotation.x = -(1.28 + Math.sin(time * 13) * 0.2 + hNorm * 0.2);
      this.scarfR.rotation.x = -(1.28 + Math.sin(time * 13 + 1.3) * 0.2 + hNorm * 0.2);
      this.scarfL.rotation.z = -(0.5 + Math.sin(time * 9) * 0.08);
      this.scarfR.rotation.z = 0.5 + Math.sin(time * 9 + 0.8) * 0.08;
      this.playerLabel.sprite.position.y = PLAYER_LABEL_Y + Math.sin(time * 8) * 0.06;

      // 飞行速度线：角色身后/两侧的短寿命青白粒子
      this.jumpTrailTimer -= dt;
      while (this.jumpTrailTimer <= 0) {
        this.jumpTrailTimer += 0.045;
        const lines = Math.random() < 0.55 ? 2 : 1;
        for (let n = 0; n < lines; n += 1) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.emitParticle(
            this.playerX + side * (0.35 + Math.random() * 0.45),
            height + 0.5 + Math.random() * 0.7,
            0.4 + Math.random() * 0.4,
            side * (0.4 + Math.random() * 0.8),
            (Math.random() - 0.5) * 0.6,
            5.5 + Math.random() * 3.5,
            0.16 + Math.random() * 0.1,
            0.09 + Math.random() * 0.06,
            n === 0 && Math.random() < 0.5 ? 0xffffff : 0x9ff7ff,
            0.15,
            1.4,
          );
        }
      }
      return;
    }

    this.playerRoot.position.y = 0;
    this.playerShadowMat.opacity = 0.26;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    const leanTarget = -clamp(lateralVel / 18, -1, 1) * 0.36;
    this.lean = damp(this.lean, leanTarget, 12, dt);

    let slashYaw = 0;
    let slashArm = 0;
    let chainT = 0;
    if (this.chainTimer > 0) {
      // 连续旋斩：玩家在整列敌人中高速自转两圈（720°），刀光/火花随旋斩连续甩出
      this.chainTimer = Math.max(0, this.chainTimer - dt);
      chainT = 1 - this.chainTimer / this.chainDuration;
      const eased = chainT * chainT * (3 - 2 * chainT);
      slashYaw = this.chainDir * eased * Math.PI * 4;
      slashArm = 1;
      this.chainTrailTimer -= dt;
      while (this.chainTrailTimer <= 0) {
        this.chainTrailTimer += 0.06;
        const glow = Math.random() < 0.35 ? 0xffffff : this.weaponGlow;
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.spawnSlash(
          this.playerX + (Math.random() - 0.5) * 0.45,
          0.95 + Math.random() * 0.55,
          0.12 + (Math.random() - 0.5) * 0.4,
          glow,
          0.42 + Math.random() * 0.2,
          1.35 + Math.random() * 0.55,
          0.17,
          dir * (9 + Math.random() * 5),
          Math.random() * Math.PI * 2,
        );
        this.emitParticle(
          this.playerX + (Math.random() - 0.5) * 1.1,
          0.75 + Math.random() * 0.9,
          0.1 + Math.random() * 0.35,
          (Math.random() - 0.5) * 3.4,
          0.6 + Math.random() * 1.5,
          1.0 + Math.random() * 1.6,
          0.24,
          0.1 + Math.random() * 0.08,
          glow,
          1.2,
          1.6,
        );
      }
      if (this.chainTimer <= 0) this.chainTrailTimer = 0;
    } else if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const t = 1 - this.slashTimer / this.slashDuration;
      const eased = 1 - Math.pow(1 - Math.min(1, t * 1.2), 3);
      slashYaw = this.slashDir * eased * Math.PI * 2;
      slashArm = Math.sin(Math.min(1, t) * Math.PI) * 0.9;
    }

    const spreadTarget = slashArm > 0.5 ? 1 : this.slashTimer > 0 ? 0.5 : 0;
    this.armSpread = damp(this.armSpread, spreadTarget, 18, dt);
    const speedNorm = clamp((frame.speed - 12) / 10, 0, 1);
    const moving = frame.speed > 0.001;
    const runRate = 10 + speedNorm * 5;
    const swing = moving ? Math.sin(time * runRate) * (1 - this.armSpread * 0.72) : 0;
    const bob = moving ? Math.abs(Math.sin(time * runRate)) * 0.065 + 0.02 : 0.02;
    const hop = Math.sin(Math.min(1, chainT) * Math.PI) * 0.18;
    const armBase = 0.38 + this.armSpread * 1.05;
    const armTilt = -slashArm * 0.95 - this.armSpread * 0.5;

    this.playerRig.position.y = bob + hop;
    this.playerRig.rotation.z = this.lean + (chainT > 0 ? Math.sin(chainT * Math.PI * 3) * 0.09 : 0);
    this.playerRig.rotation.x = damp(this.playerRig.rotation.x, chainT > 0 ? -0.1 : 0.04, 10, dt);
    this.playerRig.rotation.y = this.lean * -0.3 + slashYaw;
    this.legL.rotation.x = swing * 0.78 - slashArm * 0.55;
    this.legR.rotation.x = -swing * 0.78 + slashArm * 0.5;
    this.armL.rotation.x = -swing * 0.58 + armTilt;
    this.armR.rotation.x = swing * 0.58 + armTilt;
    const armScissor = chainT > 0 ? Math.sin(chainT * Math.PI * 4) * 0.25 : 0;
    this.armL.rotation.z = -armBase + armScissor;
    this.armR.rotation.z = armBase + armScissor;
    for (let i = 0; i < this.blades.length; i += 1) {
      const hand = this.blades[i];
      const side = i === 0 ? -1 : 1;
      hand.pivot.rotation.y = side * this.armSpread * 0.55;
      hand.pivot.rotation.z = -side * this.armSpread * 0.7;
    }
    this.capeGroup.rotation.x = -(0.58 + speedNorm * 0.18 + this.armSpread * 0.5 + Math.sin(time * 9 + 0.4) * 0.1);
    this.capeGroup.rotation.z =
      this.lean * -0.6 + Math.sin(time * 6) * 0.05 + (chainT > 0 ? Math.sin(chainT * Math.PI * 2) * 0.35 : 0);
    this.scarfL.rotation.x = -(0.64 + Math.sin(time * 12) * 0.2 + speedNorm * 0.22 + this.armSpread * 0.42);
    this.scarfR.rotation.x = -(0.64 + Math.sin(time * 12 + 1.4) * 0.2 + speedNorm * 0.22 + this.armSpread * 0.42);
    this.scarfL.rotation.z = -(0.42 + Math.sin(time * 9) * 0.07 + this.armSpread * 0.28);
    this.scarfR.rotation.z = 0.42 + Math.sin(time * 9 + 0.8) * 0.07 + this.armSpread * 0.28;
    this.playerLabel.sprite.position.y = PLAYER_LABEL_Y + bob * 0.5 + hop * 0.8;

    // 身后拖出的速度尾迹
    if (moving) {
      this.trailTimer -= dt;
      while (this.trailTimer <= 0) {
        this.trailTimer += 0.04;
        const px = this.playerX + (Math.random() - 0.5) * 0.8;
        this.emitParticle(
          px,
          0.25 + Math.random() * 0.8,
          0.7 + Math.random() * 0.7,
          (Math.random() - 0.5) * 1.2,
          0.4 + Math.random() * 0.8,
          2.2 + Math.random() * 2.2,
          0.32,
          0.11 + Math.random() * 0.08,
          this.currentTheme.accent2,
          0.5,
          0.8,
        );
      }
    }
  }

  /** 跳跃落地：回到地面、姿态回正并生成落地小环 / 闪光 / 微震 */
  private handleJumpLanding(): void {
    this.playerRoot.position.y = 0;
    this.jumpTrailTimer = 0;
    this.playerRig.position.y = 0;
    this.playerRig.rotation.set(0.04, 0, 0);
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
    this.armL.rotation.x = 0;
    this.armR.rotation.x = 0;
    this.armL.rotation.z = -0.38;
    this.armR.rotation.z = 0.38;
    const x = LANE_X[clampLane(this.jumpLane)];
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.playerShadowMat.opacity = 0.26;
    this.spawnRing(x, 0.12, 0.15, 0x9fe8ff, 0.5, 2.2, 0.3);
    this.spawnFlash(x, 0.85, 0.25, 0xd8f6ff, 0.7, 1.9, 0.2);
    this.addShake(0.16);
    this.kickFov(-1.0);
  }

  private applyCamera(): void {
    const px = this.playerX;
    const s = this.shake;
    const jitterX = s > 0.001 ? (Math.random() - 0.5) * 2 * s * 0.55 : 0;
    const jitterY = s > 0.001 ? (Math.random() - 0.5) * 2 * s * 0.45 : 0;
    const jitterZ = s > 0.001 ? (Math.random() - 0.5) * 2 * s * 0.3 : 0;
    this.camera.position.set(
      this.cameraHome.x + px * 0.14 + jitterX,
      this.cameraHome.y + jitterY,
      this.cameraHome.z + jitterZ,
    );
    this.tmpLook.set(px * 0.07, this.lookTarget.y, this.lookTarget.z);
    this.camera.lookAt(this.tmpLook);
    const fov = clamp(this.baseFov + this.fovKick, 30, 100);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /* ---------------------------- 特效 ---------------------------- */

  private emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: number,
    gravity: number,
    drag: number,
  ): void {
    this.tint.setHex(color);
    this.particles.emit(x, y, z, vx, vy, vz, life, size, this.tint, gravity, drag);
  }

  private burst(x: number, y: number, z: number, color: number, count: number, speed: number, life: number, size: number, gravity: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const ring = Math.sqrt(Math.max(0, 1 - u * u));
      const sp = speed * (0.45 + Math.random() * 0.75);
      this.emitParticle(
        x,
        y,
        z,
        Math.cos(angle) * ring * sp,
        Math.abs(u) * sp * 0.9 + 1.2,
        Math.sin(angle) * ring * sp * 0.6 + 1.5,
        life * (0.7 + Math.random() * 0.5),
        size * (0.7 + Math.random() * 0.6),
        color,
        gravity,
        0.6,
      );
    }
  }

  private spawnSlash(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    life: number,
    spin: number,
    baseRot: number,
  ): void {
    const fx = this.slashes.find((item) => !item.active) ?? this.slashes[0];
    fx.active = true;
    fx.life = life;
    fx.maxLife = life;
    fx.startScale = startScale;
    fx.endScale = endScale;
    fx.spin = spin;
    fx.baseRot = baseRot;
    fx.mat.color.setHex(color);
    fx.mat.opacity = 1;
    fx.mesh.position.set(x, y, z);
    fx.mesh.rotation.set(0, 0, baseRot);
    fx.mesh.scale.setScalar(startScale);
    fx.mesh.visible = true;
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    life: number,
  ): void {
    const fx = this.rings.find((item) => !item.active) ?? this.rings[0];
    fx.active = true;
    fx.life = life;
    fx.maxLife = life;
    fx.startScale = startScale;
    fx.endScale = endScale;
    fx.mat.color.setHex(color);
    fx.mat.opacity = 0.9;
    fx.mesh.position.set(x, y, z);
    fx.mesh.scale.setScalar(startScale);
    fx.mesh.visible = true;
  }

  private spawnFlash(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    life: number,
  ): void {
    const fx = this.flashes.find((item) => !item.active) ?? this.flashes[0];
    fx.active = true;
    fx.life = life;
    fx.maxLife = life;
    fx.startScale = startScale;
    fx.endScale = endScale;
    fx.mat.color.setHex(color);
    fx.mat.opacity = 0.95;
    fx.sprite.position.set(x, y, z);
    fx.sprite.scale.setScalar(startScale);
    fx.sprite.visible = true;
  }

  private updateSlashes(dt: number): void {
    for (const fx of this.slashes) {
      if (!fx.active) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.active = false;
        fx.mesh.visible = false;
        continue;
      }
      const t = 1 - fx.life / fx.maxLife;
      const eased = 1 - Math.pow(1 - t, 2);
      const scale = fx.startScale + (fx.endScale - fx.startScale) * eased;
      fx.mesh.scale.setScalar(scale);
      fx.mesh.rotation.z = fx.baseRot + fx.spin * t;
      fx.mat.opacity = Math.pow(1 - t, 1.15);
    }
  }

  private updateRings(dt: number): void {
    for (const fx of this.rings) {
      if (!fx.active) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.active = false;
        fx.mesh.visible = false;
        continue;
      }
      const t = 1 - fx.life / fx.maxLife;
      const eased = 1 - Math.pow(1 - t, 2);
      const scale = fx.startScale + (fx.endScale - fx.startScale) * eased;
      fx.mesh.scale.setScalar(scale);
      fx.mat.opacity = (1 - t) * 0.9;
    }
  }

  private updateFlashes(dt: number): void {
    for (const fx of this.flashes) {
      if (!fx.active) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.active = false;
        fx.sprite.visible = false;
        continue;
      }
      const t = 1 - fx.life / fx.maxLife;
      const eased = 1 - Math.pow(1 - t, 2);
      const scale = fx.startScale + (fx.endScale - fx.startScale) * eased;
      fx.sprite.scale.setScalar(scale);
      fx.mat.opacity = (1 - t) * 0.95;
    }
  }
}
