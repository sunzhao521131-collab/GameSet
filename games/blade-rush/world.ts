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
const BOSS_OFFSET = 6.0;
/** 撞到障碍物后的受击踉跄持续时间（秒） */
const HURT_TIME = 0.5;
/** 跳台视觉参数：台面压缩回弹时长、飞行宝石相对跳台的距离（米）、宝石躯干高度偏移（米） */
const JUMP_PAD_ANIM = 0.3;
const JUMP_GEM_TORSO_Y = 1.05;
const JUMP_GEM_LOCAL_Z: readonly number[] = [-4.7, -6.9, -9.1, -11.3, -13.1];
const JUMP_GEM_COUNT = 5;
/** 标签剔除面放到雾外（fogFar 最大 150 + 相机 z 最大约 16） */
const LABEL_CULL_Z = -190;
/** 玩家头顶标签基准高度（随新亮面人偶体型调整） */
const PLAYER_LABEL_Y = 2.86;
/** 玩家脚下阴影圆盘基准缩放（随新体型调整；跳跃分支按同一基准缩放） */
const PLAYER_SHADOW_SCALE = 0.64;
/** 终点组（黑白格踏板 / 彩虹阶梯 / 飞龙）参数；localZ 以 segment.length 为 0，向玩家方向（身后）为正 */
const FINISH_STEPS = 7;
/** 上行彩虹台阶：localZ 24 → 14（7 级升到 0.84m） */
const FINISH_RAMP_START = 24;
const FINISH_PLATFORM_START = 14;
/** 下行彩虹台阶：localZ 9 → 0（7 级降到 0，末级高度为 0，终点线处玩家回到 y=0） */
const FINISH_PLATFORM_END = 9;
const FINISH_RAMP_END = 0;
const FINISH_UP_LENGTH = FINISH_RAMP_START - FINISH_PLATFORM_START;
const FINISH_DOWN_LENGTH = FINISH_PLATFORM_END - FINISH_RAMP_END;
const FINISH_UP_STEP_DEPTH = FINISH_UP_LENGTH / FINISH_STEPS;
const FINISH_DOWN_STEP_DEPTH = FINISH_DOWN_LENGTH / FINISH_STEPS;
const FINISH_STEP_RISE = 0.12;
const FINISH_PLATFORM_H = 0.9;
const FINISH_PLATFORM_DEPTH = FINISH_PLATFORM_START - FINISH_PLATFORM_END;
const FINISH_PLATFORM_Z = (FINISH_PLATFORM_START + FINISH_PLATFORM_END) / 2;
const FINISH_CHECKER_Z = 30;
const FINISH_DRAGON_Z = FINISH_PLATFORM_Z;
const FINISH_DRAGON_Y = FINISH_PLATFORM_H + 0.22;
const FINISH_GEM_LOCAL_Z: readonly number[] = [21.5, 17.5, 14.5, 6.5, 2.5];
const FINISH_LABELS: readonly string[] = ['x1.1', 'x1.2', 'x1.3', 'Lv10', 'Lv20', 'x1.4', 'x1.5'];
/** 被连斩击飞时的重力加速度（较低重力 + 高初速 → 高高抛起） */
const ENEMY_KNOCK_GRAVITY = 16;
/** Boss 双拳（青色水晶拳套）动画基准高度（局部坐标，随 bossGroup 一同缩放） */
const BOSS_ARM_Y = 1.72;
/** Boss 整体放大倍率（身体/光环/阴影/标签统一挂 bossGroup；restoreBoss 只重置 bossBody，不影响此值） */
const BOSS_SCALE = 1.2;
/** Boss 名称牌世界高度（放大后弯角顶端约 6.32×1.2≈7.58m；置于角尖上方并避开顶部 HUD） */
const BOSS_LABEL_Y = 8.15;
/** Boss 名称牌世界尺寸（略缩小 + 深色底板，三视口下不遮挡顶部标题/节点） */
const BOSS_LABEL_W = 3.3;
const BOSS_LABEL_H = 1.18;
/** Boss 反击击飞玩家的死亡动画参数：滞空/飞行时长、重力、上抛与后飞初速、倒地姿态 */
const DEATH_FLIGHT_TIME = 0.72;
const DEATH_GRAVITY = 13.5;
const DEATH_KNOCK_VY = 4.9;
const DEATH_KNOCK_VZ = 2.4;
const DEATH_CENTER_Y = 1.05;
const DEATH_LIE_Y = 0.4;
const DEATH_LIE_ROT = Math.PI * 1.5;

/**
 * 彩虹阶梯某 localZ 处台阶顶面高度（米）：
 * 上行 7 级 0.12→0.84（localZ 24→14）→ 平台 0.9（14→9）→ 下行 7 级 0.84→0（9→0，末级为 0）。
 * localZ<=0（终点线及之后）或 >FINISH_RAMP_START（阶梯之前）返回 0。
 */
function finishStepTop(localZ: number): number {
  if (localZ <= FINISH_RAMP_END || localZ > FINISH_RAMP_START) return 0;
  if (localZ > FINISH_PLATFORM_END && localZ <= FINISH_PLATFORM_START) return FINISH_PLATFORM_H;
  if (localZ > FINISH_PLATFORM_START) {
    const idx = clamp(Math.floor((FINISH_RAMP_START - localZ) / FINISH_UP_STEP_DEPTH), 0, FINISH_STEPS - 1);
    return (idx + 1) * FINISH_STEP_RISE;
  }
  const idx = clamp(Math.floor((FINISH_PLATFORM_END - localZ) / FINISH_DOWN_STEP_DEPTH), 0, FINISH_STEPS - 1);
  return idx === FINISH_STEPS - 1 ? 0 : (FINISH_STEPS - idx) * FINISH_STEP_RISE;
}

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

/** 敌人等级牌：红/珊瑚粉渐变圆角横幅 + 白色粗体黑描边（橙果冻与红角魔精英共用） */
const NORMAL_BADGE_PLATE: PlateStyle = {
  fillTop: '#ff6a55',
  fillBottom: '#ff2e63',
  border: '#7a1526',
  borderWidth: 10,
  textFill: '#ffffff',
  textStroke: '#3d0714',
  glow: 'rgba(255,90,110,0.55)',
  glowBlur: 10,
};

/** Boss 等级牌：深色粗底板 + 白色粗体黑描边，压在 Boss 头顶也不挡 HUD */
const BOSS_BADGE_PLATE: PlateStyle = {
  fillTop: '#ff5a55',
  fillBottom: '#b81c36',
  border: '#220810',
  borderWidth: 12,
  textFill: '#ffffff',
  textStroke: '#2a0710',
  glow: 'rgba(255,90,90,0.6)',
  glowBlur: 12,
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

function part(
  geo: THREE.BufferGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): ColoredPart {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (x || y || z) geo.translate(x, y, z);
  return { geo, color };
}

function addBox(
  parts: ColoredPart[],
  color: number,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  parts.push(part(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz));
}

function addCyl(
  parts: ColoredPart[],
  color: number,
  rTop: number,
  rBottom: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  parts.push(part(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, x, y, z, rx, ry, rz));
}

function addCone(
  parts: ColoredPart[],
  color: number,
  radius: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  parts.push(part(new THREE.ConeGeometry(radius, h, seg), color, x, y, z, rx, ry, rz));
}

function addSphere(
  parts: ColoredPart[],
  color: number,
  radius: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  wSeg = 10,
  hSeg = 8,
): void {
  parts.push(part(new THREE.SphereGeometry(radius, wSeg, hSeg), color, x, y, z, 0, 0, 0, sx, sy, sz));
}

function addOcta(
  parts: ColoredPart[],
  color: number,
  radius: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  ry = 0,
): void {
  parts.push(part(new THREE.OctahedronGeometry(radius, 0), color, x, y, z, 0, ry, 0, sx, sy, sz));
}

/** 棕榈叶：从 (x, y, z) 向外下方展开的扁四棱锥 */
function addFrond(
  parts: ColoredPart[],
  color: number,
  angle: number,
  radius: number,
  length: number,
  x: number,
  y: number,
  z: number,
): void {
  const geo = new THREE.ConeGeometry(radius, length, 4);
  geo.scale(1, 1, 0.4);
  geo.rotateZ(-Math.PI / 2 - 0.32);
  geo.rotateY(angle);
  geo.translate(x + Math.cos(angle) * length * 0.36, y - 0.12, z - Math.sin(angle) * length * 0.36);
  parts.push({ geo, color });
}

/** 棕榈树（含椰果），返回树冠顶部坐标 */
function addPalm(
  parts: ColoredPart[],
  trunkColor: number,
  leafA: number,
  leafB: number,
  x: number,
  baseY: number,
  z: number,
  lean: number,
): void {
  addCyl(parts, trunkColor, 0.17, 0.25, 2.0, 8, x + lean * 0.2, baseY + 1.0, z, 0, 0, lean);
  addCyl(parts, trunkColor, 0.12, 0.19, 1.8, 8, x + lean * 1.1, baseY + 2.75, z, 0, 0, lean * 1.6);
  const topX = x + lean * 1.9;
  const topY = baseY + 3.7;
  const fronds = [0, 1.05, 2.1, 3.15, 4.2, 5.25];
  for (let i = 0; i < fronds.length; i += 1) {
    addFrond(parts, i % 2 === 0 ? leafA : leafB, fronds[i], 0.36, 1.95, topX, topY, z);
  }
  addSphere(parts, 0x5a3018, 0.15, topX + 0.18, topY - 0.28, z + 0.18, 1, 1, 1, 8, 6);
  addSphere(parts, 0x6a3a1e, 0.14, topX - 0.18, topY - 0.3, z - 0.12, 1, 1, 1, 8, 6);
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

function mixColor(hex: number, target: number, t: number): number {
  const ar = (hex >> 16) & 0xff;
  const ag = (hex >> 8) & 0xff;
  const ab = hex & 0xff;
  const br = (target >> 16) & 0xff;
  const bg = (target >> 8) & 0xff;
  const bb = target & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const b = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | b;
}

/** 普通/银色小怪：亮面果冻软胶小人（大圆头、梨形躯干、圆手脚与手指、立体五官），脚底 y≈0 */
function buildJellyEnemyGeometry(bodyColor: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };
  const bodyLight = mixColor(bodyColor, 0xffffff, 0.28);
  const bodyDark = mixColor(bodyColor, 0x000000, 0.13);
  const bellyShine = mixColor(bodyColor, 0xffffff, 0.72);
  const blushColor = mixColor(bodyColor, 0xff6f8a, 0.45);
  const cheekColor = mixColor(bodyColor, 0xffffff, 0.08);
  const palmColor = mixColor(bodyColor, 0xffffff, 0.1);
  const toeColor = mixColor(bodyColor, 0xffffff, 0.06);
  const eyeColor = 0x23110a;
  const browColor = mixColor(eyeColor, bodyColor, 0.22);
  const mouthColor = 0x5a1210;
  const tongueColor = 0xff6f80;

  // 两条短圆腿 + 圆脚掌 + 三个短圆脚趾（脚底 y≈0）
  for (const side of [-1, 1]) {
    add(capsuleBetween(vec(side * 0.165, 0.16, 0), vec(side * 0.165, 0.44, 0), 0.122, 10, 4), bodyDark);
    add(sphereAt(side * 0.17, 0.105, 0.075, 0.145, 1.05, 0.72, 1.38, 10, 7), bodyDark);
    for (let t = -1; t <= 1; t += 1) {
      const tx = side * 0.17 + t * 0.062;
      add(capsuleBetween(vec(tx, 0.075, 0.22), vec(tx + t * 0.012, 0.062, 0.3), 0.032, 6, 2), toeColor);
    }
  }

  // 梨形/豆形躯干（肩略窄、肚微鼓）
  const torsoProfile = [
    new THREE.Vector2(0, 0.44),
    new THREE.Vector2(0.2, 0.45),
    new THREE.Vector2(0.31, 0.54),
    new THREE.Vector2(0.36, 0.66),
    new THREE.Vector2(0.365, 0.77),
    new THREE.Vector2(0.34, 0.88),
    new THREE.Vector2(0.285, 0.98),
    new THREE.Vector2(0.215, 1.05),
    new THREE.Vector2(0.12, 1.08),
    new THREE.Vector2(0, 1.09),
  ];
  const torso = new THREE.LatheGeometry(torsoProfile, 24);
  torso.scale(1.02, 1, 0.9);
  add(torso, bodyColor);

  // 浅色肚皮贴片 + 更亮高光弧
  add(sphereAt(0, 0.72, 0.25, 0.245, 0.88, 1.1, 0.36, 14, 9), bodyLight);
  add(sphereAt(0.035, 0.83, 0.322, 0.125, 0.55, 0.85, 0.22, 10, 6), bellyShine);

  // 大圆头 + 圆润脸颊/下巴/小耳朵
  add(sphereAt(0, 1.32, 0, 0.35, 1.02, 1.0, 0.98, 26, 20), bodyColor);
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.2, 1.215, 0.235, 0.11, 1, 0.86, 0.72, 8, 6), cheekColor);
    add(sphereAt(side * 0.348, 1.35, 0.0, 0.075, 0.62, 1.0, 0.8, 8, 6), bodyColor);
  }
  add(sphereAt(0, 1.075, 0.14, 0.115, 1, 0.72, 0.7, 8, 6), cheekColor);

  // 黑豆眼 + 白色眼神光 + 细眉 + 腮红
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.125, 1.37, 0.318, 0.062, 1, 1.18, 0.55, 10, 7), eyeColor);
    add(sphereAt(side * 0.125 - 0.02, 1.392, 0.36, 0.019, 1, 1, 0.5, 6, 4), 0xffffff);
    const brow = new THREE.BoxGeometry(0.085, 0.02, 0.022);
    brow.rotateZ(side * -0.18);
    brow.translate(side * 0.125, 1.475, 0.322);
    add(brow, browColor);
    add(sphereAt(side * 0.228, 1.265, 0.252, 0.06, 1.25, 0.68, 0.32, 8, 6), blushColor);
  }

  // 立体微笑：深色口腔 + 粉舌 + 深色笑弧
  add(sphereAt(0, 1.228, 0.332, 0.085, 1.05, 0.72, 0.36, 10, 7), mouthColor);
  add(sphereAt(0, 1.198, 0.36, 0.045, 1.0, 0.55, 0.45, 8, 6), tongueColor);
  const smile = new THREE.TorusGeometry(0.088, 0.019, 6, 10, Math.PI);
  smile.rotateZ(Math.PI);
  smile.scale(1, 0.82, 0.55);
  smile.translate(0, 1.25, 0.342);
  add(smile, eyeColor);

  // 右臂举起挥手：肩球 + 上臂/前臂 + 手掌 + 张开的手指/拇指
  add(sphereAt(0.295, 1.0, 0.02, 0.118, 1, 0.96, 0.96, 8, 6), bodyColor);
  add(capsuleBetween(vec(0.33, 1.01, 0.04), vec(0.5, 1.27, 0.14), 0.092, 8, 4), bodyColor);
  add(capsuleBetween(vec(0.5, 1.27, 0.14), vec(0.555, 1.45, 0.2), 0.084, 8, 4), bodyColor);
  add(sphereAt(0.57, 1.5, 0.21, 0.1, 1, 0.95, 0.86, 8, 6), palmColor);
  const fingerTips: readonly [number, number][] = [
    [-0.075, 1.64],
    [-0.01, 1.665],
    [0.055, 1.64],
    [0.105, 1.585],
  ];
  fingerTips.forEach(([dx, ty], i) => {
    const fx = 0.57 + dx * 0.65;
    const tz = 0.21 + (i === 0 ? -0.02 : 0);
    add(capsuleBetween(vec(fx, 1.55, tz), vec(0.57 + dx, ty, tz + 0.01), 0.03, 6, 2), palmColor);
  });
  add(capsuleBetween(vec(0.49, 1.49, 0.23), vec(0.455, 1.545, 0.25), 0.03, 6, 2), palmColor);

  // 左臂自然下垂/叉腰：肩球 + 上臂/前臂 + 手掌 + 短圆手指
  add(sphereAt(-0.295, 0.995, 0.02, 0.115, 1, 0.96, 0.96, 8, 6), bodyColor);
  add(capsuleBetween(vec(-0.33, 1.0, 0.03), vec(-0.465, 0.8, 0.14), 0.09, 8, 4), bodyDark);
  add(capsuleBetween(vec(-0.465, 0.8, 0.14), vec(-0.36, 0.64, 0.3), 0.083, 8, 4), bodyDark);
  add(sphereAt(-0.34, 0.61, 0.33, 0.095, 1, 0.92, 0.9, 8, 6), bodyDark);
  const leftFingers: readonly [number, number][] = [
    [-0.05, 0.545],
    [0.0, 0.53],
    [0.05, 0.545],
  ];
  leftFingers.forEach(([dx, ty], i) => {
    add(
      capsuleBetween(
        vec(-0.34 + dx, 0.585, 0.37),
        vec(-0.335 + dx, ty, 0.4 + (i === 1 ? 0.02 : 0)),
        0.028,
        6,
        2,
      ),
      bodyDark,
    );
  });

  const merged = mergeColoredGeos(parts);
  // 配合 0.86~0.98 的个体缩放后身高约 1.5~1.72m，脚底仍在 y=0 附近
  merged.scale(1.06, 1.06, 1.06);
  return merged;
}

/** 高等级精英：亮面红色肌肉恶魔，倒三角躯干/腹肌/大拳头/蹄爪、立体骷髅脸、多段弯角，脚底 y≈0 */
function buildEliteEnemyGeometry(): THREE.BufferGeometry {
  const bodyColor = 0xe8281c;
  const bodyLight = mixColor(bodyColor, 0xffb090, 0.3);
  const bodyHighlight = mixColor(bodyColor, 0xffd8c4, 0.55);
  const bodyDark = mixColor(bodyColor, 0x5a0708, 0.34);
  const bodyDeep = mixColor(bodyColor, 0x320406, 0.62);
  const hornColor = 0xfbf6ec;
  const hornShade = mixColor(hornColor, 0xc9b89c, 0.42);
  const hornCollar = 0x7a1018;
  const skullColor = 0xfffaf0;
  const skullShade = mixColor(skullColor, 0xcbb896, 0.5);
  const darkColor = 0x190c10;
  const toothColor = 0xfffdf5;
  const clawColor = 0x2a0d12;
  const shortsColor = 0x3a0a12;
  const beltColor = 0x20060a;
  const buckleColor = 0xf0c060;
  const eyeGlow = 0xff5a2a;
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };

  // 粗壮双腿：蹄/爪足、小腿肚、膝盖、大腿、股外侧亮面
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.24, 0.13, 0.06, 0.165, 1.08, 0.8, 1.35, 10, 7), bodyDark);
    for (const toe of [-1, 1]) {
      add(
        coneBetween(
          vec(side * 0.24 + toe * 0.07, 0.13, 0.24),
          vec(side * 0.24 + toe * 0.085, 0.09, 0.36),
          0.05,
          8,
        ),
        clawColor,
      );
    }
    add(capsuleBetween(vec(side * 0.235, 0.24, 0), vec(side * 0.235, 0.58, 0.01), 0.15, 10, 4), bodyColor);
    add(sphereAt(side * 0.235, 0.42, -0.055, 0.125, 1, 1.15, 0.85, 10, 7), bodyDark);
    add(sphereAt(side * 0.235, 0.6, 0.07, 0.13, 1, 0.9, 0.95, 10, 7), bodyLight);
    add(capsuleBetween(vec(side * 0.23, 0.62, 0), vec(side * 0.24, 0.88, 0), 0.185, 10, 4), bodyColor);
    add(sphereAt(side * 0.29, 0.78, 0.04, 0.145, 0.85, 1.05, 0.9, 10, 7), bodyLight);
  }

  // 深色短裤/腰带 + 金色扣
  const shorts = new THREE.CylinderGeometry(0.34, 0.37, 0.2, 18);
  shorts.scale(1.08, 1, 0.84);
  shorts.translate(0, 0.92, 0);
  add(shorts, shortsColor);
  const belt = new THREE.CylinderGeometry(0.365, 0.37, 0.085, 18);
  belt.scale(1.08, 1, 0.85);
  belt.translate(0, 1.0, 0);
  add(belt, beltColor);
  addBox(parts, buckleColor, 0.14, 0.1, 0.05, 0, 1.0, 0.32);

  // 倒三角肌肉躯干
  const torsoProfile = [
    new THREE.Vector2(0, 0.96),
    new THREE.Vector2(0.28, 0.97),
    new THREE.Vector2(0.35, 1.06),
    new THREE.Vector2(0.43, 1.18),
    new THREE.Vector2(0.5, 1.3),
    new THREE.Vector2(0.49, 1.38),
    new THREE.Vector2(0.37, 1.44),
    new THREE.Vector2(0.2, 1.47),
    new THREE.Vector2(0, 1.48),
  ];
  const torso = new THREE.LatheGeometry(torsoProfile, 24);
  torso.scale(1.1, 1, 0.74);
  add(torso, bodyColor);

  // 背阔肌 / 斜方肌
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.36, 1.28, -0.16, 0.21, 0.9, 1.15, 0.72, 10, 8), bodyDark);
    add(sphereAt(side * 0.26, 1.42, -0.1, 0.18, 1.1, 0.6, 0.75, 10, 7), bodyColor);
  }

  // 左右胸肌 + 高光 + 胸中缝
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.2, 1.27, 0.27, 0.205, 1.0, 0.82, 0.58, 12, 9), bodyLight);
    add(sphereAt(side * 0.21, 1.32, 0.33, 0.115, 1.05, 0.55, 0.36, 10, 7), bodyHighlight);
  }
  addBox(parts, bodyDeep, 0.035, 0.25, 0.05, 0, 1.27, 0.34);

  // 三排腹肌 + 侧腹
  for (const y of [1.045, 0.975, 0.905]) {
    for (const side of [-1, 1]) {
      add(sphereAt(side * 0.085, y, 0.305, 0.085, 1.05, 0.62, 0.5, 10, 7), bodyLight);
    }
  }
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.285, 1.0, 0.16, 0.13, 0.72, 1.0, 0.72, 10, 7), bodyLight);
  }

  // 肩三角肌 + 高光
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.52, 1.37, 0.02, 0.235, 1, 0.96, 0.95, 12, 9), bodyColor);
    add(sphereAt(side * 0.53, 1.46, 0.08, 0.12, 1, 0.72, 0.8, 10, 7), bodyLight);
  }

  // 右臂举起前伸：上臂二头肌 + 前臂 + 大拳头（指节/拇指）
  add(capsuleBetween(vec(0.53, 1.34, 0.04), vec(0.78, 1.54, 0.16), 0.15, 10, 4), bodyColor);
  add(sphereAt(0.66, 1.44, 0.12, 0.145, 1, 1.12, 1.0, 10, 7), bodyLight);
  add(capsuleBetween(vec(0.78, 1.54, 0.16), vec(0.9, 1.73, 0.24), 0.135, 10, 4), bodyColor);
  add(sphereAt(0.94, 1.81, 0.26, 0.19, 1, 0.96, 1.05, 12, 9), bodyLight);
  add(sphereAt(0.98, 1.74, 0.3, 0.085, 1, 0.8, 0.9, 8, 6), bodyColor);
  for (let k = -1; k <= 1; k += 1) {
    add(sphereAt(0.92 + k * 0.075, 1.89, 0.36, 0.055, 0.9, 0.85, 0.9, 8, 6), bodyDark);
  }

  // 左臂下垂前摆：上臂二头肌 + 前臂 + 大拳头（指节/拇指）
  add(capsuleBetween(vec(-0.53, 1.32, 0.04), vec(-0.67, 1.04, 0.2), 0.15, 10, 4), bodyColor);
  add(sphereAt(-0.6, 1.18, 0.12, 0.14, 1, 1.12, 1.0, 10, 7), bodyLight);
  add(capsuleBetween(vec(-0.67, 1.04, 0.2), vec(-0.69, 0.76, 0.34), 0.14, 10, 4), bodyColor);
  add(sphereAt(-0.7, 0.65, 0.38, 0.19, 1, 0.96, 1.05, 12, 9), bodyLight);
  add(sphereAt(-0.62, 0.6, 0.42, 0.085, 0.95, 0.85, 0.9, 8, 6), bodyColor);
  for (let k = -1; k <= 1; k += 1) {
    add(sphereAt(-0.7 + k * 0.075, 0.56, 0.47, 0.055, 0.9, 0.85, 0.9, 8, 6), bodyDark);
  }

  // 头部 + 尖耳
  add(sphereAt(0, 1.62, 0, 0.34, 1, 1.02, 0.98, 18, 13), bodyColor);
  for (const side of [-1, 1]) {
    add(coneBetween(vec(side * 0.3, 1.62, 0), vec(side * 0.52, 1.74, 0.02), 0.085, 8), bodyDark);
  }

  // 白色骷髅脸：颅面、额头眉骨、颧骨、下颌
  add(sphereAt(0, 1.62, 0.27, 0.245, 1, 1.12, 0.42, 16, 12), skullColor);
  add(sphereAt(0, 1.74, 0.305, 0.185, 1.16, 0.5, 0.42, 12, 8), skullColor);
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.105, 1.665, 0.36, 0.085, 1.15, 0.42, 0.42, 10, 7), skullShade);
    add(sphereAt(side * 0.165, 1.555, 0.325, 0.095, 1, 0.72, 0.5, 10, 7), skullColor);
  }
  add(sphereAt(0, 1.44, 0.305, 0.165, 1.06, 0.7, 0.5, 12, 8), skullShade);

  // 黑眼窝深陷 + 内部红色眼光点
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.1, 1.615, 0.37, 0.074, 1, 1.12, 0.52, 10, 8), darkColor);
    add(sphereAt(side * 0.1, 1.615, 0.405, 0.026, 1, 1, 0.5, 8, 6), eyeGlow);
  }

  // 鼻腔
  add(sphereAt(0, 1.535, 0.385, 0.034, 0.9, 1.35, 0.55, 8, 6), darkColor);
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.024, 1.522, 0.39, 0.018, 0.8, 1.1, 0.5, 6, 4), darkColor);
  }

  // 嘴缝 + 上下两排交错牙齿
  addBox(parts, darkColor, 0.25, 0.095, 0.045, 0, 1.445, 0.37);
  for (let i = 0; i < 5; i += 1) {
    const x = -0.096 + i * 0.048;
    const h = 0.052 + (i % 2 === 0 ? 0.012 : 0);
    addBox(parts, toothColor, 0.038, h, 0.03, x, 1.474 - (h - 0.052) * 0.5, 0.392);
  }
  for (let i = 0; i < 4; i += 1) {
    const x = -0.072 + i * 0.048;
    const h = 0.046 + (i % 2 === 0 ? 0.01 : 0);
    addBox(parts, toothColor, 0.036, h, 0.03, x, 1.416 + (h - 0.046) * 0.5, 0.39);
  }

  // 额头/太阳穴裂纹
  const crackA = new THREE.BoxGeometry(0.012, 0.075, 0.012);
  crackA.rotateZ(0.45);
  crackA.translate(0.075, 1.755, 0.385);
  add(crackA, skullShade);
  const crackB = new THREE.BoxGeometry(0.01, 0.06, 0.012);
  crackB.rotateZ(-0.35);
  crackB.translate(0.115, 1.715, 0.37);
  add(crackB, skullShade);

  // 多段平滑弯曲双角：角根暗红环 + 4 段由粗到细 + 环纹 + 尖角
  for (const side of [-1, 1]) {
    const p0 = vec(side * 0.19, 1.78, 0);
    const p1 = vec(side * 0.34, 1.9, 0);
    const p2 = vec(side * 0.46, 2.01, -0.02);
    const p3 = vec(side * 0.53, 2.1, -0.03);
    const tip = vec(side * 0.56, 2.2, -0.04);
    add(sphereAt(side * 0.19, 1.79, 0, 0.105, 1.1, 0.42, 1.1, 8, 6), hornCollar);
    add(capsuleBetween(p0, p1, 0.098, 10, 4), hornColor);
    add(capsuleBetween(p1, p2, 0.084, 10, 4), hornColor);
    add(capsuleBetween(p2, p3, 0.07, 10, 4), hornShade);
    add(coneBetween(p3, tip, 0.06, 10), hornColor);
    add(sphereAt(side * 0.34, 1.9, 0, 0.098, 1.0, 0.3, 1.0, 8, 6), hornShade);
  }

  return mergeColoredGeos(parts);
}

/** 陷阱底座：浅灰白垫板 + 冷灰包边（顶点色合并成一块） */
function createTrapBaseGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  addBox(parts, 0x9aa6b6, 2.08, 0.12, 1.94, 0, 0.06, 0);
  addBox(parts, 0xcfd7e2, 2.14, 0.1, 2.0, 0, 0.17, 0);
  addBox(parts, 0xf2f6fb, 2.16, 0.035, 0.1, 0, 0.228, 0.94);
  addBox(parts, 0xf2f6fb, 2.16, 0.035, 0.1, 0, 0.228, -0.94);
  addBox(parts, 0xe2e8f0, 0.1, 0.035, 1.9, -1.02, 0.228, 0);
  addBox(parts, 0xe2e8f0, 0.1, 0.035, 1.9, 1.02, 0.228, 0);
  return mergeColoredGeos(parts);
}

/** 陷阱尖刺：3 排深灰黑四棱锥齿 + 略亮尖端高光（顶点色，排成尖刺地毯） */
function createTrapSpikeGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  for (const z of [-0.62, 0, 0.62]) {
    for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) {
      const lower = new THREE.ConeGeometry(0.15, 0.34, 4);
      lower.rotateY(Math.PI / 4);
      lower.translate(x, 0.22 + 0.17, z);
      parts.push({ geo: lower, color: 0x1e232b });
      const tip = new THREE.ConeGeometry(0.078, 0.22, 4);
      tip.rotateY(Math.PI / 4);
      tip.translate(x, 0.22 + 0.34 + 0.11, z);
      parts.push({ geo: tip, color: 0x3a424f });
    }
  }
  return mergeColoredGeos(parts);
}

/** 黑白格踏板贴图：8×4 棋盘格 + 白色包边与斜向高光 */
function createCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (c) {
    const cols = 8;
    const rows = 4;
    for (let r = 0; r < rows; r += 1) {
      for (let col = 0; col < cols; col += 1) {
        c.fillStyle = (r + col) % 2 === 0 ? '#f6f9ff' : '#171c26';
        c.fillRect(col * 32, r * 32, 32, 32);
      }
    }
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 4;
    c.strokeRect(2, 2, 252, 124);
    const grad = c.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(120,200,255,0.16)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 256, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 彩虹阶梯文字图集：7 行白色粗斜体小字 + 深色描边/阴影（每级台阶一条） */
function createFinishLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64 * FINISH_STEPS;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.font = 'italic 900 42px "Arial Black","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    FINISH_LABELS.forEach((text, i) => {
      const cy = i * 64 + 34;
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.55)';
      c.shadowBlur = 6;
      c.shadowOffsetY = 3;
      c.strokeStyle = 'rgba(30,20,40,0.9)';
      c.lineWidth = 10;
      c.strokeText(text, 128, cy);
      c.restore();
      c.strokeStyle = 'rgba(30,20,40,0.9)';
      c.lineWidth = 8;
      c.strokeText(text, 128, cy);
      c.fillStyle = '#ffffff';
      c.fillText(text, 128, cy);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 终点彩虹阶梯（上行 7 级 + 白色平台 + 下行 7 级）与彩虹包边（顶点色合并成单 mesh） */
function createFinishRampGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const colors = [0xff4b3e, 0xff9a2e, 0xffe04a, 0x4fe06a, 0x35d6e8, 0x4f8cff, 0xb06bff];
  const width = ROAD_HALF_WIDTH * 2 - 0.5;
  // 上行 7 级彩虹台阶（localZ 24 → 14，升到 0.84m）
  for (let i = 0; i < FINISH_STEPS; i += 1) {
    const top = (i + 1) * FINISH_STEP_RISE;
    const zCenter = FINISH_RAMP_START - (i + 0.5) * FINISH_UP_STEP_DEPTH;
    addBox(parts, colors[i], width, top, FINISH_UP_STEP_DEPTH, 0, top / 2, zCenter);
    for (const side of [-1, 1]) {
      addBox(parts, 0xf6f9ff, 0.22, 0.06, FINISH_UP_STEP_DEPTH, side * (width / 2 - 0.16), top + 0.02, zCenter);
    }
  }
  // 白色平台 + 彩虹边条（localZ 14 → 9，高 0.9m；飞龙位于平台上方）
  const platD = FINISH_PLATFORM_DEPTH;
  addBox(parts, 0xe6edf5, 6.9, FINISH_PLATFORM_H, platD, 0, FINISH_PLATFORM_H / 2, FINISH_PLATFORM_Z);
  addBox(parts, 0xffffff, 6.94, 0.1, platD, 0, FINISH_PLATFORM_H - 0.02, FINISH_PLATFORM_Z);
  addBox(parts, 0xff4b3e, 0.28, 0.12, platD, -3.35, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z);
  addBox(parts, 0xb06bff, 0.28, 0.12, platD, 3.35, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z);
  addBox(parts, 0xffe04a, 6.9, 0.12, 0.26, 0, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z - platD / 2 + 0.13);
  addBox(parts, 0x35d6e8, 6.9, 0.12, 0.26, 0, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z + platD / 2 - 0.13);
  // 下行 7 级彩虹台阶（localZ 9 → 0，降到 0；末级高度 0 不建几何，避免终点线前突降）
  for (let i = 0; i < FINISH_STEPS; i += 1) {
    const top = i === FINISH_STEPS - 1 ? 0 : (FINISH_STEPS - i) * FINISH_STEP_RISE;
    if (top <= 0) continue;
    const zCenter = FINISH_PLATFORM_END - (i + 0.5) * FINISH_DOWN_STEP_DEPTH;
    addBox(parts, colors[FINISH_STEPS - 1 - i], width, top, FINISH_DOWN_STEP_DEPTH, 0, top / 2, zCenter);
    for (const side of [-1, 1]) {
      addBox(parts, 0xf6f9ff, 0.22, 0.06, FINISH_DOWN_STEP_DEPTH, side * (width / 2 - 0.16), top + 0.02, zCenter);
    }
  }
  return mergeColoredGeos(parts);
}

/** 终点飞龙身体（红橙色有翼飞龙，面向 +z / 玩家，脚底 y≈0；顶点色合并） */
function createDragonBodyGeometry(): THREE.BufferGeometry {
  const body = 0xff5a2a;
  const bodyLight = 0xff8a3a;
  const bodyDark = 0xd83a1c;
  const belly = 0xffc27a;
  const horn = 0xfff0c8;
  const dark = 0x2a0d0c;
  const eye = 0xffe066;
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };

  // 躯干 + 浅色肚皮
  add(sphereAt(0, 1.05, 0, 0.52, 0.92, 1.05, 1.35, 14, 10), body);
  add(sphereAt(0, 0.92, 0.24, 0.4, 0.78, 0.88, 0.8, 12, 8), belly);
  // 脖子 + 头 + 吻部 + 下颌
  add(capsuleBetween(vec(0, 1.28, 0.3), vec(0, 1.68, 0.56), 0.25, 8, 4), body);
  add(sphereAt(0, 1.86, 0.66, 0.33, 1.0, 0.92, 1.05, 12, 9), body);
  add(sphereAt(0, 1.75, 0.98, 0.24, 0.95, 0.72, 1.15, 10, 8), bodyLight);
  add(sphereAt(0, 1.6, 0.95, 0.17, 0.9, 0.5, 1.0, 8, 6), bodyDark);
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.09, 1.8, 1.21, 0.035, 1, 1, 0.7, 6, 4), dark);
    add(sphereAt(side * 0.17, 1.95, 0.9, 0.075, 1, 1, 0.75, 8, 6), dark);
    add(sphereAt(side * 0.18, 1.95, 0.94, 0.045, 1, 1, 0.6, 6, 4), eye);
  }
  for (const [tx, ty, tz] of [
    [-0.1, 1.65, 1.12],
    [0, 1.63, 1.17],
    [0.1, 1.65, 1.12],
  ] as const) {
    add(coneBetween(vec(tx, ty, tz), vec(tx, ty - 0.11, tz + 0.02), 0.035, 5), 0xfffdf2);
  }
  // 双角 + 耳鳍
  for (const side of [-1, 1]) {
    add(coneBetween(vec(side * 0.15, 2.08, 0.56), vec(side * 0.34, 2.5, 0.42), 0.075, 8), horn);
    add(coneBetween(vec(side * 0.27, 1.98, 0.62), vec(side * 0.5, 2.1, 0.44), 0.06, 6), bodyLight);
  }
  // 背棘
  for (let i = 0; i < 4; i += 1) {
    const z = 0.3 - i * 0.32;
    const y = 1.48 - i * 0.04;
    add(coneBetween(vec(0, y, z), vec(0, y + 0.28 - i * 0.03, z - 0.12), 0.09, 5), 0xffd166);
  }
  // 长尾（多段弯曲 + 尾刺 + 尾尖）
  const tailPts: readonly (readonly [number, number, number, number])[] = [
    [0, 1.0, -0.5, 0.19],
    [0.05, 0.86, -0.98, 0.16],
    [0.16, 0.82, -1.42, 0.13],
    [0.34, 0.94, -1.82, 0.1],
    [0.5, 1.18, -2.12, 0.075],
  ];
  let prev = vec(0, 1.02, -0.35);
  tailPts.forEach(([x, y, z, r]) => {
    const p = vec(x, y, z);
    add(capsuleBetween(prev, p, r, 8, 4), body);
    prev = p;
  });
  add(coneBetween(prev, vec(0.58, 1.44, -2.34), 0.065, 7), bodyLight);
  addOcta(parts, 0xffd166, 0.14, 0.6, 1.48, -2.4, 0.7, 1.3, 0.9);
  // 后腿 + 脚爪
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.3, 0.9, 0.08, 0.24, 0.95, 0.9, 1.0, 10, 7), bodyDark);
    add(capsuleBetween(vec(side * 0.33, 0.82, 0.1), vec(side * 0.4, 0.36, 0.2), 0.15, 8, 4), body);
    add(sphereAt(side * 0.42, 0.16, 0.38, 0.18, 1.0, 0.7, 1.35, 8, 6), bodyDark);
    for (let t = -1; t <= 1; t += 1) {
      add(coneBetween(vec(side * 0.42 + t * 0.07, 0.13, 0.54), vec(side * 0.42 + t * 0.09, 0.1, 0.68), 0.035, 5), horn);
    }
  }
  // 前爪
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.3, 1.2, 0.42, 0.15, 1, 0.95, 1, 8, 6), body);
    add(capsuleBetween(vec(side * 0.34, 1.15, 0.46), vec(side * 0.42, 0.84, 0.72), 0.1, 8, 4), body);
    add(sphereAt(side * 0.44, 0.78, 0.82, 0.12, 1, 0.85, 1.15, 8, 6), bodyDark);
  }
  return mergeColoredGeos(parts);
}

/** 终点飞龙单侧蝙蝠翼（右翼，枢轴在原点；左翼用 scale.x=-1 镜像；顶点色合并） */
function createDragonWingGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.05);
  shape.quadraticCurveTo(0.35, 0.42, 0.78, 0.52);
  shape.lineTo(1.32, 0.62);
  shape.quadraticCurveTo(1.2, 0.3, 1.08, 0.08);
  shape.quadraticCurveTo(1.26, -0.12, 1.2, -0.36);
  shape.quadraticCurveTo(0.96, -0.2, 0.82, -0.12);
  shape.quadraticCurveTo(0.86, -0.38, 0.74, -0.56);
  shape.quadraticCurveTo(0.52, -0.32, 0.38, -0.2);
  shape.quadraticCurveTo(0.32, -0.48, 0.18, -0.6);
  shape.quadraticCurveTo(0.1, -0.3, 0, -0.12);
  shape.closePath();
  const parts: ColoredPart[] = [{ geo: new THREE.ShapeGeometry(shape, 6), color: 0xff8a3a }];
  parts.push(part(capsuleBetween(vec(0, 0.05, 0.01), vec(1.32, 0.62, 0.01), 0.05, 6, 3), 0xc23a1c));
  parts.push(part(capsuleBetween(vec(0.04, 0.03, 0.015), vec(0.82, -0.12, 0.015), 0.038, 6, 3), 0xc23a1c));
  parts.push(part(capsuleBetween(vec(0.04, 0.02, 0.015), vec(0.38, -0.2, 0.015), 0.032, 6, 3), 0xc23a1c));
  parts.push(part(coneBetween(vec(1.28, 0.58, 0.01), vec(1.48, 0.74, 0.01), 0.05, 6), 0xfff0c8));
  return mergeColoredGeos(parts);
}

function createBladeGeometry(shape: WeaponId): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (shape === 'twin') {
    // 原版风弯月短刃：更饱满的月牙弧
    s.moveTo(0, -0.17);
    s.quadraticCurveTo(0.5, -0.58, 1.06, -0.18);
    s.quadraticCurveTo(0.56, -0.28, 0.1, 0.14);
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

/** 四角星爆贴图（白色星芒 + 柔光晕），用于击杀/收集/受击的星爆闪光 */
function createStarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (c) {
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,255,255,0.95)');
    glow.addColorStop(0.32, 'rgba(255,255,255,0.42)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, 128, 128);
    c.translate(64, 64);
    c.beginPath();
    const longR = 60;
    const shortR = 11;
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? longR : shortR;
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.shadowColor = 'rgba(255,255,255,0.9)';
    c.shadowBlur = 12;
    c.fillStyle = 'rgba(255,255,255,0.98)';
    c.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Boss 发光青色水晶拳套：多切面晶簇（主拳 + 指节/外侧晶刺），顶点色供材质相乘 */
function buildBossFistGeometry(side: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const main = new THREE.IcosahedronGeometry(0.78, 0);
  main.scale(1.02, 0.95, 1.05);
  parts.push({ geo: main, color: 0xffffff });

  const shards: readonly { readonly x: number; readonly y: number; readonly z: number; readonly r: number; readonly sx: number; readonly sy: number; readonly sz: number; readonly color: number; readonly ry: number }[] = [
    { x: side * 0.26, y: 0.44, z: 0.5, r: 0.32, sx: 0.82, sy: 1.35, sz: 0.85, color: 0xd8fbff, ry: 0.4 },
    { x: -side * 0.28, y: 0.24, z: 0.56, r: 0.3, sx: 0.85, sy: 1.25, sz: 0.85, color: 0xe4fcff, ry: -0.5 },
    { x: side * 0.06, y: -0.08, z: 0.66, r: 0.32, sx: 0.9, sy: 1.3, sz: 0.85, color: 0xc8f8ff, ry: 0.2 },
    { x: side * 0.56, y: 0.22, z: 0.04, r: 0.3, sx: 0.8, sy: 1.3, sz: 0.9, color: 0xe8fdff, ry: 1.1 },
    { x: side * 0.52, y: -0.3, z: 0.12, r: 0.28, sx: 0.85, sy: 1.25, sz: 0.9, color: 0xb4f4ff, ry: 1.6 },
    { x: side * 0.12, y: 0.68, z: 0.08, r: 0.3, sx: 0.85, sy: 1.25, sz: 0.85, color: 0xd0faff, ry: 0.7 },
    { x: -side * 0.1, y: -0.64, z: 0.06, r: 0.27, sx: 0.85, sy: 1.2, sz: 0.85, color: 0xbff6ff, ry: 2.1 },
  ];
  for (const s of shards) {
    const geo = new THREE.OctahedronGeometry(s.r, 0);
    geo.scale(s.sx, s.sy, s.sz);
    geo.rotateY(s.ry);
    geo.translate(s.x, s.y, s.z);
    parts.push({ geo, color: s.color });
  }
  return mergeColoredGeos(parts);
}

/** Boss 深色弯角 + 白色条纹（分段顶点色合并） */
function buildBossHornGeometry(side: number): THREE.BufferGeometry {
  const dark = 0x1b1412;
  const stripe = 0xf4efe4;
  const parts: ColoredPart[] = [
    part(capsuleBetween(vec(side * 0.52, 4.98, 0.22), vec(side * 0.92, 5.36, 0.16), 0.22), dark),
    part(capsuleBetween(vec(side * 0.9, 5.34, 0.16), vec(side * 1.18, 5.72, 0.04), 0.19), stripe),
    part(capsuleBetween(vec(side * 1.16, 5.7, 0.04), vec(side * 1.28, 6.0, -0.08), 0.15), dark),
    part(coneBetween(vec(side * 1.27, 5.98, -0.08), vec(side * 1.12, 6.32, -0.22), 0.13), stripe),
  ];
  return mergeColoredGeos(parts);
}

/** Boss 胸口/嘴部锯齿牙环（围绕发光核心） */
function buildBossTeethGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const count = 10;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const r = 0.86;
    const tooth = new THREE.ConeGeometry(0.135, 0.48, 5);
    tooth.rotateZ(a + Math.PI / 2);
    tooth.translate(Math.cos(a) * r, 3.55 + Math.sin(a) * r, 1.58);
    parts.push({ geo: tooth, color: 0xffffff });
  }
  return mergeColoredGeos(parts);
}

function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rr: number,
): void {
  const r = Math.min(rr, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

/** 跳台台面：亮蓝圆角矩形 + 白色粗描边 + 高光斜纹 + 3 个白色/亮黄上箭头（纹理顶部对应赛道前方） */
function createJumpPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 256);
    // 外圈浅蓝/白粗描边
    roundRectPath(c, 6, 6, 244, 244, 40);
    c.fillStyle = '#e8fbff';
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 8;
    c.stroke();
    // 蓝色亮面底
    const grad = c.createLinearGradient(0, 20, 0, 236);
    grad.addColorStop(0, '#66d4ff');
    grad.addColorStop(0.42, '#2f9bff');
    grad.addColorStop(1, '#1657e0');
    roundRectPath(c, 18, 18, 220, 220, 32);
    c.fillStyle = grad;
    c.fill();

    // 高光斜纹
    c.save();
    roundRectPath(c, 18, 18, 220, 220, 32);
    c.clip();
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.beginPath();
    c.moveTo(0, 120);
    c.lineTo(120, 0);
    c.lineTo(180, 0);
    c.lineTo(0, 180);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.beginPath();
    c.moveTo(70, 256);
    c.lineTo(256, 70);
    c.lineTo(256, 120);
    c.lineTo(120, 256);
    c.closePath();
    c.fill();
    c.restore();

    // 内描边
    roundRectPath(c, 28, 28, 200, 200, 24);
    c.strokeStyle = 'rgba(255,255,255,0.65)';
    c.lineWidth = 5;
    c.stroke();

    // 3 个向上箭头（chevron）
    const drawArrow = (cy: number): void => {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.save();
      c.shadowColor = 'rgba(255,230,90,0.95)';
      c.shadowBlur = 12;
      c.strokeStyle = '#ffe066';
      c.lineWidth = 24;
      c.beginPath();
      c.moveTo(74, cy + 22);
      c.lineTo(128, cy - 20);
      c.lineTo(182, cy + 22);
      c.stroke();
      c.restore();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(78, cy + 19);
      c.lineTo(128, cy - 20);
      c.lineTo(178, cy + 19);
      c.stroke();
    };
    drawArrow(68);
    drawArrow(128);
    drawArrow(188);

    // 四角小圆点
    c.fillStyle = '#ffffff';
    for (const [dx, dy] of [
      [42, 42],
      [214, 42],
      [42, 214],
      [214, 214],
    ]) {
      c.beginPath();
      c.arc(dx, dy, 5, 0, Math.PI * 2);
      c.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 门板牌面：圆角亮面板 + 白色粗描边 + 高光斜纹 + 类型图标（add 上箭头 / mult 星芒 / gems 粉钻） */
function createGateBoardTexture(tone: GateTone): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 232;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 232);
    const body = (): void => roundRectPath(c, 10, 10, 236, 212, 38);
    // 外发光 + 白色粗描边
    c.save();
    c.shadowColor =
      tone === 'add' ? 'rgba(90,220,255,0.9)' : tone === 'mult' ? 'rgba(255,150,240,0.9)' : 'rgba(120,240,255,0.9)';
    c.shadowBlur = 16;
    body();
    c.fillStyle = '#ffffff';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = '#d8f4ff';
    c.lineWidth = 5;
    c.stroke();

    // 内层亮面渐变
    roundRectPath(c, 22, 22, 212, 188, 30);
    const grad = c.createLinearGradient(0, 22, 0, 210);
    if (tone === 'add') {
      grad.addColorStop(0, '#7fe4ff');
      grad.addColorStop(0.42, '#2fa8ff');
      grad.addColorStop(1, '#155fdc');
    } else if (tone === 'mult') {
      grad.addColorStop(0, '#ff9be6');
      grad.addColorStop(0.45, '#c85cff');
      grad.addColorStop(1, '#6a34e0');
    } else {
      grad.addColorStop(0, '#8ff8ff');
      grad.addColorStop(0.45, '#2fc8f0');
      grad.addColorStop(1, '#146cd8');
    }
    c.fillStyle = grad;
    c.fill();

    // 高光斜纹 + 底部反光
    c.save();
    roundRectPath(c, 22, 22, 212, 188, 30);
    c.clip();
    c.fillStyle = 'rgba(255,255,255,0.26)';
    c.beginPath();
    c.moveTo(0, 118);
    c.lineTo(118, 0);
    c.lineTo(170, 0);
    c.lineTo(0, 170);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.beginPath();
    c.moveTo(60, 232);
    c.lineTo(256, 36);
    c.lineTo(256, 76);
    c.lineTo(100, 232);
    c.closePath();
    c.fill();
    c.restore();

    // 内描边
    roundRectPath(c, 30, 30, 196, 172, 24);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 4;
    c.stroke();

    if (tone === 'add') {
      // 3 个白色粗上箭头（chevron）
      const drawArrow = (cx: number, cy: number, s: number): void => {
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.save();
        c.shadowColor = 'rgba(160,240,255,0.9)';
        c.shadowBlur = 8;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 16 * s;
        c.beginPath();
        c.moveTo(cx - 22 * s, cy + 14 * s);
        c.lineTo(cx, cy - 14 * s);
        c.lineTo(cx + 22 * s, cy + 14 * s);
        c.stroke();
        c.restore();
      };
      drawArrow(128, 48, 0.9);
      drawArrow(128, 84, 0.9);
      drawArrow(128, 120, 0.9);
    } else if (tone === 'mult') {
      // 顶部金色星芒 + 两侧小星
      const drawStar = (cx: number, cy: number, r: number, color: string): void => {
        c.save();
        c.fillStyle = color;
        c.shadowColor = 'rgba(255,240,150,0.95)';
        c.shadowBlur = 10;
        c.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r : r * 0.38;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
        c.fill();
        c.restore();
      };
      drawStar(128, 62, 26, '#fff2a0');
      drawStar(76, 50, 11, '#ffffff');
      drawStar(182, 52, 12, '#fff2a0');
      drawStar(196, 82, 8, '#ffffff');
    } else {
      // 大号粉色钻石图标
      const gem = (cx: number, cy: number, s: number): void => {
        c.save();
        c.shadowColor = 'rgba(255,140,220,0.95)';
        c.shadowBlur = 12;
        const top = cy - 30 * s;
        const mid = cy - 10 * s;
        const bot = cy + 34 * s;
        const l = cx - 34 * s;
        const r = cx + 34 * s;
        const tl = cx - 22 * s;
        const tr = cx + 22 * s;
        // 主切面
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(tr, top);
        c.lineTo(r, mid);
        c.lineTo(cx, bot);
        c.lineTo(l, mid);
        c.closePath();
        c.fillStyle = '#ff6fd8';
        c.fill();
        // 顶部台面
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(tr, top);
        c.lineTo(cx + 12 * s, mid);
        c.lineTo(cx - 12 * s, mid);
        c.closePath();
        c.fillStyle = '#ffb8ee';
        c.fill();
        // 左侧亮面
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(cx - 12 * s, mid);
        c.lineTo(cx, bot);
        c.lineTo(l, mid);
        c.closePath();
        c.fillStyle = '#ff9ae4';
        c.fill();
        // 右侧暗面
        c.beginPath();
        c.moveTo(tr, top);
        c.lineTo(r, mid);
        c.lineTo(cx, bot);
        c.lineTo(cx + 12 * s, mid);
        c.closePath();
        c.fillStyle = '#d42aa0';
        c.fill();
        // 白色高光
        c.strokeStyle = '#ffffff';
        c.lineWidth = 4 * s;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - 14 * s, top + 7 * s);
        c.lineTo(cx + 4 * s, top + 7 * s);
        c.stroke();
        c.restore();
      };
      gem(128, 74, 1.0);
      // 两侧小星光
      c.fillStyle = '#ffffff';
      for (const [dx, dy, rr] of [
        [74, 58, 5],
        [184, 68, 4],
        [64, 96, 3],
      ]) {
        c.beginPath();
        c.arc(dx, dy, rr, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 远景楼群：主体 + 屋顶样式 + 发光窗户（顶点色，合并进远景层） */
function addFarBuilding(
  parts: ColoredPart[],
  body: number,
  win: number,
  x: number,
  w: number,
  h: number,
  d: number,
  style: 'flat' | 'step' | 'spire' | 'dome',
): void {
  addBox(parts, body, w, h, d, x, h / 2, 0);
  if (style === 'step') addBox(parts, body, w * 0.66, h * 0.28, d * 0.72, x, h + h * 0.14, 0);
  if (style === 'spire') addCone(parts, body, w * 0.36, h * 0.44, 4, x, h + h * 0.22, 0);
  if (style === 'dome') addSphere(parts, body, w * 0.42, x, h, 0, 1, 0.72, 1, 10, 8);
  const cols = Math.max(1, Math.floor(w / 1.8));
  const rows = Math.max(1, Math.floor(h / 2.8));
  for (let r = 0; r < rows; r += 1) {
    for (let cc = 0; cc < cols; cc += 1) {
      if ((r + cc) % 3 === 2) continue;
      const wy = 1.8 + r * 2.5;
      if (wy > h - 1.0) continue;
      const wx = x + (cc - (cols - 1) / 2) * (w / cols);
      addBox(parts, win, Math.min(0.85, (w / cols) * 0.42), 1.0, 0.08, wx, wy, d / 2 + 0.05);
    }
  }
}

/* ---------------------------- 主题道具几何 ---------------------------- */

function createSkyportPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 蓝白玻璃塔楼
  {
    const p: ColoredPart[] = [];
    addBox(p, 0xeaf8ff, 2.1, 4.8, 1.7, 0, 2.4, 0);
    addBox(p, 0x5fc8ff, 2.16, 1.5, 1.76, 0, 2.9, 0);
    addBox(p, 0xffffff, 2.3, 0.32, 1.9, 0, 4.9, 0);
    addBox(p, 0x9fe8ff, 0.7, 0.9, 0.7, 0, 5.5, 0);
    addCyl(p, 0x7fd4ff, 0.06, 0.06, 1.0, 6, 0, 6.4, 0);
    for (let r = 0; r < 2; r += 1) {
      for (let cc = 0; cc < 3; cc += 1) {
        addBox(p, 0x2f9ae8, 0.34, 0.5, 0.06, -0.62 + cc * 0.62, 1.1 + r * 1.1, 0.88);
        addBox(p, 0x2f9ae8, 0.34, 0.5, 0.06, -0.62 + cc * 0.62, 1.1 + r * 1.1, -0.88);
      }
    }
    geos.push(mergeColoredGeos(p));
  }

  // 1: 悬浮青色水晶 + 光柱
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0xbfeaff, 0.95, 1.05, 0.28, 10, 0, 0.14, 0);
    addCyl(p, 0x7fd8ff, 0.5, 0.62, 0.22, 8, 0, 0.39, 0);
    addCyl(p, 0x8fe8ff, 0.1, 0.16, 2.4, 6, 0, 1.6, 0);
    addOcta(p, 0x2fd0ff, 0.82, 0, 2.9, 0, 0.72, 1.45, 0.72);
    addOcta(p, 0x9ff2ff, 0.42, 0.62, 3.75, 0.1, 0.8, 1.3, 0.8);
    addOcta(p, 0x66e4ff, 0.34, -0.66, 2.2, 0.15, 0.8, 1.25, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 路侧深色大广告屏
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x16233c, 0.26, 3.2, 0.26, 0, 1.6, 0);
    addBox(p, 0x0f1a30, 3.1, 2.0, 0.26, 0, 4.3, 0);
    addBox(p, 0x0a1326, 2.78, 1.68, 0.1, 0, 4.3, 0.16);
    addBox(p, 0x35d6ff, 1.9, 0.3, 0.06, -0.34, 4.78, 0.22);
    addBox(p, 0xff5fd0, 1.2, 0.24, 0.06, -0.7, 4.32, 0.22);
    addBox(p, 0xe8fbff, 1.6, 0.18, 0.06, -0.5, 3.9, 0.22);
    addBox(p, 0xffe066, 0.34, 0.34, 0.06, 1.0, 4.05, 0.22);
    addBox(p, 0x2f8fe0, 3.16, 0.12, 0.3, 0, 5.34, 0);
    addBox(p, 0x2f8fe0, 3.16, 0.12, 0.3, 0, 3.26, 0);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 蓝白灯塔圆塔
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0xf0fbff, 0.58, 0.98, 4.4, 12, 0, 2.2, 0);
    addCyl(p, 0x35c8ff, 0.72, 0.8, 0.72, 12, 0, 2.85, 0);
    addCyl(p, 0x35c8ff, 0.62, 0.68, 0.5, 12, 0, 1.2, 0);
    addCyl(p, 0x2f9ae8, 0.5, 0.78, 0.95, 12, 0, 4.87, 0);
    addSphere(p, 0xfff2a8, 0.28, 0, 4.05, 0.72, 1, 1, 1, 10, 8);
    addBox(p, 0x9fe8ff, 0.36, 0.6, 0.08, 0, 3.55, 0.86);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createSunsetPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 层叠赤陶岩台（暗红 → 奶油顶）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0xa8452f, 3.4, 1.4, 2.3, 0, 0.7, 0);
    addBox(p, 0xc9583c, 3.0, 0.32, 2.05, 0, 1.5, 0);
    addBox(p, 0xe07848, 2.7, 1.25, 1.85, 0, 2.25, 0);
    addBox(p, 0xffc58a, 2.15, 1.0, 1.5, 0.05, 3.35, 0);
    addBox(p, 0xffe3b8, 2.25, 0.26, 1.6, 0.05, 3.98, 0);
    addBox(p, 0x8a342c, 1.2, 0.22, 2.32, -0.6, 0.5, 0);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 仙人掌 + 沙丘
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0xb85a3a, 1.25, 0, 0.2, 0, 1.2, 0.45, 1.0, 10, 8);
    addCyl(p, 0x2fae7a, 0.3, 0.36, 3.1, 8, 0, 1.85, 0);
    addSphere(p, 0x2fae7a, 0.3, 0, 3.4, 0, 1, 0.8, 1, 10, 8);
    addCyl(p, 0x2aa06e, 0.18, 0.2, 1.0, 7, -0.62, 2.1, 0);
    addCyl(p, 0x2aa06e, 0.18, 0.18, 0.5, 7, -0.42, 1.75, 0, 0, 0, Math.PI / 2);
    addCyl(p, 0x36b884, 0.17, 0.2, 0.9, 7, 0.58, 2.5, 0);
    addCyl(p, 0x36b884, 0.17, 0.17, 0.46, 7, 0.38, 2.08, 0, 0, 0, Math.PI / 2);
    addSphere(p, 0xff5f7a, 0.16, 0, 3.72, 0, 1, 1, 1, 8, 6);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 棕榈树 + 沙丘
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0xe8b070, 1.6, 0, 0.15, 0, 1.35, 0.5, 1.1, 12, 8);
    addPalm(p, 0x8a4a2a, 0x2fa86a, 0x3cbc7a, 0, 0.3, 0, 0.06);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 暖色灯笼木柱 + 路牌
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x6a3a24, 0.24, 3.2, 0.24, 0, 1.6, 0);
    addBox(p, 0x7a4428, 1.7, 0.2, 0.2, 0, 3.0, 0);
    addBox(p, 0xffd36e, 0.46, 0.62, 0.46, -0.62, 2.58, 0);
    addBox(p, 0xffd36e, 0.46, 0.62, 0.46, 0.62, 2.58, 0);
    addBox(p, 0xc9583c, 0.58, 0.14, 0.58, -0.62, 2.96, 0);
    addBox(p, 0xc9583c, 0.58, 0.14, 0.58, 0.62, 2.96, 0);
    addBox(p, 0xffcf96, 1.35, 0.72, 0.14, 0, 1.65, 0.18);
    addBox(p, 0xe0603a, 0.72, 0.18, 0.06, -0.18, 1.65, 0.28);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createJadePropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 棕榈小岛
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0xf0dca8, 1.9, 0, 0.2, 0, 1.25, 0.55, 1.05, 12, 8);
    addSphere(p, 0x5fc9a0, 1.35, 0.1, 0.55, 0, 1.15, 0.5, 0.95, 10, 8);
    addPalm(p, 0x8a5a34, 0x2fc47a, 0x1fa864, 0, 0.75, 0, 0.07);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 石柱遗迹 + 水晶簇
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x8fa8a0, 1.7, 0.22, 1.7, 0, 0.11, 0);
    addCyl(p, 0xa8c0b8, 0.62, 0.75, 2.7, 8, 0, 1.35, 0);
    addBox(p, 0xc8d8d0, 1.5, 0.28, 1.5, 0, 2.84, 0);
    addBox(p, 0x35b88a, 0.5, 1.4, 0.12, 0.5, 1.5, 0.68);
    addOcta(p, 0x5ef2d6, 0.6, 0, 3.65, 0, 0.78, 1.45, 0.78);
    addOcta(p, 0xff7ad9, 0.34, 0.52, 3.35, 0.1, 0.8, 1.3, 0.8);
    addOcta(p, 0x9ff7e4, 0.28, -0.5, 3.2, 0.05, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 木桩绳索围栏 + 贝壳
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x8a5a34, 0.24, 1.9, 0.24, -0.95, 0.95, 0);
    addBox(p, 0x8a5a34, 0.24, 1.9, 0.24, 0.95, 0.95, 0);
    addBox(p, 0x9a6a3e, 0.32, 0.16, 0.32, -0.95, 1.95, 0);
    addBox(p, 0x9a6a3e, 0.32, 0.16, 0.32, 0.95, 1.95, 0);
    addBox(p, 0xe8d2a0, 2.1, 0.12, 0.12, 0, 1.35, 0);
    addBox(p, 0xe8d2a0, 2.1, 0.12, 0.12, 0, 0.78, 0);
    addSphere(p, 0xffd0e0, 0.42, 0.15, 0.28, 0.45, 1.1, 0.75, 0.6, 10, 8);
    addBox(p, 0xff8ab8, 0.6, 0.08, 0.1, 0.15, 0.26, 0.6);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 石拱门（纯装饰，位于路外）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x8fa8a0, 0.95, 0.32, 1.05, -1.15, 0.16, 0);
    addBox(p, 0x8fa8a0, 0.95, 0.32, 1.05, 1.15, 0.16, 0);
    addBox(p, 0xa8c0b8, 0.72, 2.8, 0.85, -1.15, 1.4, 0);
    addBox(p, 0xa8c0b8, 0.72, 2.8, 0.85, 1.15, 1.4, 0);
    addBox(p, 0xc8d8d0, 3.2, 0.55, 0.95, 0, 3.05, 0);
    addBox(p, 0xe0ece6, 2.5, 0.3, 1.05, 0, 3.45, 0);
    addBox(p, 0x35b88a, 0.55, 1.3, 0.14, -0.7, 2.2, 0.48);
    addOcta(p, 0x5ef2d6, 0.42, 0, 3.85, 0, 0.8, 1.35, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

/* ---------------------------- 主题远景层 ---------------------------- */

interface FarLayerGeo {
  readonly geo: THREE.BufferGeometry;
  readonly z: number;
}

function createSkyportFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：高纸雕楼群（浅蓝）
  {
    const p: ColoredPart[] = [];
    const xs = [-48, -36, -24, -12, 0, 12, 24, 36, 48];
    const hs = [15, 21, 12, 18, 11, 16, 22, 13, 17];
    const ws = [8, 10, 8, 9, 8, 9, 10, 8, 9];
    for (let i = 0; i < xs.length; i += 1) {
      const style = i % 3 === 0 ? 'step' : i % 3 === 1 ? 'spire' : 'flat';
      addFarBuilding(p, 0x4f9fe8, 0xbfe8ff, xs[i], ws[i], hs[i], 6, style);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：蓝白高楼 + 圆顶
  {
    const p: ColoredPart[] = [];
    const xs = [-56, -43, -30, -17, -5, 7, 19, 31, 43, 55];
    const hs = [10, 14, 17, 11, 15, 18, 12, 16, 13, 9];
    const ws = [9, 10, 10, 9, 9, 10, 9, 10, 9, 8];
    for (let i = 0; i < xs.length; i += 1) {
      const style = i % 4 === 1 ? 'dome' : i % 4 === 2 ? 'step' : i % 4 === 3 ? 'spire' : 'flat';
      addFarBuilding(p, 0x6fc0f5, 0xe8fbff, xs[i], ws[i], hs[i], 7, style);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：路外低矮蓝白码头建筑
  {
    const p: ColoredPart[] = [];
    const xs = [-56, -45, -34, -24, -16, 16, 24, 34, 45, 56];
    const hs = [7, 9, 6, 8, 5, 5, 8, 6, 9, 7];
    for (let i = 0; i < xs.length; i += 1) {
      addFarBuilding(p, 0x3f8fe0, 0xd8f4ff, xs[i], 8 + (i % 2), hs[i], 6, i % 2 === 0 ? 'flat' : 'dome');
    }
    // 两座跨海栈桥墩
    addBox(p, 0x2f73c8, 14, 1.2, 5, -24, 1.1, 0);
    addBox(p, 0x2f73c8, 14, 1.2, 5, 24, 1.1, 0);
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createSunsetFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：长条台地（暗红 + 奶油顶）
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -32, -10, 12, 34, 54];
    const ws = [22, 20, 18, 20, 20, 20];
    const hs = [10, 13, 9, 12, 14, 10];
    for (let i = 0; i < xs.length; i += 1) {
      addBox(p, 0x9c3c34, ws[i], hs[i], 8, xs[i], hs[i] / 2, 0);
      addBox(p, 0xd86a48, ws[i] * 0.72, 1.6, 7, xs[i], hs[i] + 0.8, 0);
      addBox(p, 0xffc58a, ws[i] * 0.5, 0.7, 6, xs[i], hs[i] + 1.9, 0);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：石柱 / 孤峰
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -37, -25, -13, 13, 25, 37, 50];
    const hs = [11, 15, 12, 9, 10, 14, 12, 10];
    for (let i = 0; i < xs.length; i += 1) {
      addCyl(p, 0xc24f3a, 2.2 + (i % 2) * 0.8, 3.8 + (i % 2) * 0.9, hs[i], 6, xs[i], hs[i] / 2, 0);
      addCyl(p, 0xffcf96, 2.0 + (i % 2) * 0.6, 2.3 + (i % 2) * 0.8, 1.3, 6, xs[i], hs[i] + 0.6, 0);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：两侧峡谷岩台 + 棕榈剪影
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.5 + (i % 3) * 1.8;
      addBox(p, 0xb0483a, 10, h, 6, xs[i], h / 2, 0);
      addBox(p, 0xd2603e, 8, 1.0, 5, xs[i], h + 0.5, 0);
    }
    for (const px of [-24, -36, -47, 24, 36, 47]) {
      addCyl(p, 0x7a2c28, 0.26, 0.4, 8.4, 6, px, 4.0, 0, 0, 0, 0.05);
      for (let f = 0; f < 5; f += 1) {
        addFrond(p, 0x7a2c28, (f / 5) * Math.PI * 2, 0.5, 2.4, px + 0.42, 7.9, 0);
      }
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createJadeFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：远山 + 远方城市剪影
  {
    const p: ColoredPart[] = [];
    for (const [hx, r, sy] of [
      [-42, 20, 0.34],
      [-8, 18, 0.4],
      [28, 22, 0.36],
      [52, 16, 0.3],
    ] as const) {
      addSphere(p, 0x2fae9a, r, hx, r * sy * 0.4, 0, 1.3, sy, 0.6, 14, 8);
    }
    const xs = [-50, -39, -28, -17, -6, 6, 17, 28, 39, 50];
    const hs = [9, 13, 8, 12, 10, 11, 8, 13, 9, 11];
    for (let i = 0; i < xs.length; i += 1) {
      addFarBuilding(p, 0x1f9fb0, 0xa8fff0, xs[i], 6 + (i % 2), hs[i], 5, i % 3 === 0 ? 'spire' : 'flat');
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：绿丘小岛 + 棕榈剪影
  {
    const p: ColoredPart[] = [];
    for (const [ix, r] of [
      [-46, 11],
      [-24, 9],
      [24, 9],
      [46, 11],
    ] as const) {
      addSphere(p, 0x5fe0b0, r, ix, r * 0.18, 0, 1.3, 0.42, 0.7, 14, 8);
      addSphere(p, 0x2fbf8a, r * 0.62, ix + r * 0.2, r * 0.32, 0, 1.1, 0.55, 0.7, 12, 8);
    }
    for (const px of [-46, -24, -17, 24, 32, 46]) {
      addCyl(p, 0x1f7a5a, 0.24, 0.36, 5.2, 6, px, 4.4, 0, 0, 0, 0.08);
      for (let f = 0; f < 5; f += 1) {
        addFrond(p, 0x1f7a5a, (f / 5) * Math.PI * 2, 0.55, 2.8, px + 0.4, 6.9, 0);
      }
    }
    // 白色瀑布
    addBox(p, 0xd8fff8, 1.1, 5.5, 0.4, -26, 3.6, 4.6);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：路外热带小岛 + 绿丘 + 棕榈
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const r = 5 + (i % 2) * 1.6;
      addSphere(p, 0x7fb8a8, r, xs[i], 0.4, 0, 1.25, 0.42, 0.75, 12, 8);
      addSphere(p, 0x3cbc7a, r * 0.62, xs[i] + 0.8, 1.5, 0, 1.15, 0.62, 0.75, 12, 8);
    }
    for (const px of [-45, -34, -24, 24, 34, 45]) {
      addCyl(p, 0x6a4a30, 0.2, 0.32, 4.4, 6, px, 4.0, 0, 0, 0, 0.09);
      for (let f = 0; f < 5; f += 1) {
        addFrond(p, f % 2 === 0 ? 0x2fc47a : 0x1fa864, (f / 5) * Math.PI * 2, 0.5, 2.5, px + 0.4, 6.4, 0);
      }
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

/** 圆润多瓣云朵（顶点色：顶部白、底部略冷） */
function createCloudGeometry(): THREE.BufferGeometry {
  const p: ColoredPart[] = [];
  addSphere(p, 0xffffff, 1.0, 0, 0.1, 0, 1.1, 0.9, 0.8, 12, 9);
  addSphere(p, 0xffffff, 0.78, -0.95, -0.05, 0.05, 1.0, 0.82, 0.75, 10, 8);
  addSphere(p, 0xffffff, 0.72, 0.95, -0.02, 0.02, 1.0, 0.8, 0.75, 10, 8);
  addSphere(p, 0xffffff, 0.58, 0.35, 0.42, -0.05, 1.0, 0.85, 0.75, 10, 8);
  addSphere(p, 0xe4eefc, 0.62, -0.4, -0.24, 0, 1.15, 0.62, 0.8, 10, 8);
  addSphere(p, 0xe4eefc, 0.5, 0.6, -0.28, 0.04, 1.1, 0.6, 0.78, 10, 8);
  return mergeColoredGeos(p);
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
  private readonly italic: boolean;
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
    italic = false,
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
    this.italic = italic;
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
    c.font = `${this.italic ? 'italic ' : ''}900 ${this.fontPx}px "PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const plate = this.plate;
    const x = plate ? width / 2 + this.fontPx * 0.14 : width / 2;
    const y = height / 2 + this.fontPx * 0.05;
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
    const r = h * 0.3;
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

    // 左侧小火焰角标
    c.save();
    c.translate(margin + h * 0.34, height / 2 + 2);
    const flame = c.createLinearGradient(0, -h * 0.24, 0, h * 0.22);
    flame.addColorStop(0, '#fff3a0');
    flame.addColorStop(0.5, '#ffb13b');
    flame.addColorStop(1, '#ff5a2a');
    c.fillStyle = flame;
    c.strokeStyle = 'rgba(90,10,20,0.85)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, -h * 0.25);
    c.bezierCurveTo(h * 0.12, -h * 0.12, h * 0.19, -h * 0.03, h * 0.12, h * 0.11);
    c.bezierCurveTo(h * 0.07, h * 0.21, -h * 0.08, h * 0.22, -h * 0.14, h * 0.12);
    c.bezierCurveTo(-h * 0.2, h * 0.02, -h * 0.09, -h * 0.08, -h * 0.06, -h * 0.17);
    c.bezierCurveTo(-h * 0.03, -h * 0.1, -h * 0.015, -h * 0.05, 0, -h * 0.25);
    c.closePath();
    c.fill();
    c.stroke();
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
  spinY: number;
  spinZ: number;
  /** 击飞总生命周期（秒） */
  life: number;
  /** 滞空星屑拖尾节流计时 */
  trailTimer: number;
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

interface FinishSlot {
  readonly group: THREE.Group;
  readonly dragon: THREE.Group;
  readonly wingL: THREE.Group;
  readonly wingR: THREE.Group;
  readonly gems: THREE.Group[];
  active: boolean;
  phase: number;
}

interface FinishBinding {
  readonly slot: FinishSlot;
  readonly absD: number;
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
  readonly finish: FinishBinding | null;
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
  readonly group: THREE.Group;
  z: number;
}

/** 每套主题在 world 侧的光照 / 雾距微调 / 护栏与灯柱配色（不改 core.ts 的 THEMES） */
interface ThemeLook {
  readonly fogNearAdd: number;
  readonly fogFarAdd: number;
  readonly hemiIntensity: number;
  readonly ambient: number;
  readonly ambientIntensity: number;
  readonly sunIntensity: number;
  readonly railTop: number;
  readonly pole: number;
  readonly lamp: number;
}

const THEME_LOOKS: Record<ThemeId, ThemeLook> = {
  skyport: {
    fogNearAdd: 6,
    fogFarAdd: 14,
    hemiIntensity: 1.95,
    ambient: 0x8fd8ff,
    ambientIntensity: 0.55,
    sunIntensity: 2.8,
    railTop: 0xf2fdff,
    pole: 0xe8f8ff,
    lamp: 0x9ff2ff,
  },
  sunset: {
    fogNearAdd: 6,
    fogFarAdd: 14,
    hemiIntensity: 1.9,
    ambient: 0xffa878,
    ambientIntensity: 0.5,
    sunIntensity: 2.9,
    railTop: 0xffe6b8,
    pole: 0x8a4a2a,
    lamp: 0xffd36e,
  },
  jade: {
    fogNearAdd: 6,
    fogFarAdd: 14,
    hemiIntensity: 1.95,
    ambient: 0x8ff2e0,
    ambientIntensity: 0.55,
    sunIntensity: 2.7,
    railTop: 0xe8fff8,
    pole: 0xe0f4ee,
    lamp: 0xfff2a8,
  },
};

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
  private readonly finishSlots: FinishSlot[] = [];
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
  private readonly groundCanvas = document.createElement('canvas');
  private readonly skyTexture: THREE.CanvasTexture;
  private readonly roadTexture: THREE.CanvasTexture;
  private readonly groundTexture: THREE.CanvasTexture;
  private readonly roadMat: THREE.MeshBasicMaterial;
  private readonly groundMat: THREE.MeshBasicMaterial;
  private readonly railMat: THREE.MeshStandardMaterial;
  private readonly railTopMat: THREE.MeshStandardMaterial;
  private readonly pylonPoleMat: THREE.MeshStandardMaterial;
  private readonly pylonLampMat: THREE.MeshBasicMaterial;
  private readonly fog: THREE.Fog;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly ambient: THREE.AmbientLight;

  private readonly geoBox: THREE.BoxGeometry;
  private readonly geoPole: THREE.CylinderGeometry;
  private readonly geoDisc: THREE.CircleGeometry;
  private readonly geoCloud: THREE.BufferGeometry;
  private readonly geoTrapBase: THREE.BufferGeometry;
  private readonly geoTrapSpikes: THREE.BufferGeometry;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly propMat: THREE.MeshStandardMaterial;
  private readonly farMat: THREE.MeshBasicMaterial;

  private readonly gateBoardGeo: THREE.PlaneGeometry;
  private readonly gateGlowGeo: THREE.PlaneGeometry;
  private readonly gateBoardMats: Record<GateTone, THREE.MeshBasicMaterial>;
  private readonly gateGlowMats: Record<GateTone, THREE.MeshBasicMaterial>;

  private readonly enemyNormalGeos: THREE.BufferGeometry[];
  private readonly enemyEliteGeo: THREE.BufferGeometry;
  private readonly enemyNormalMat: THREE.MeshPhysicalMaterial;
  private readonly enemyEliteMat: THREE.MeshPhysicalMaterial;
  private readonly trapBaseMat: THREE.MeshStandardMaterial;
  private readonly trapSpikeMat: THREE.MeshStandardMaterial;

  private readonly gemOuterGeo: THREE.OctahedronGeometry;
  private readonly gemInnerGeo: THREE.OctahedronGeometry;
  private readonly gemOuterMat: THREE.MeshPhysicalMaterial;
  private readonly gemInnerMat: THREE.MeshBasicMaterial;
  private readonly gemHaloMat: THREE.SpriteMaterial;

  private readonly jumpPadTex: THREE.CanvasTexture;
  private readonly jumpPadFaceGeo: THREE.PlaneGeometry;
  private readonly jumpCoilGeo: THREE.TorusGeometry;
  private readonly jumpPadMat: THREE.MeshStandardMaterial;
  private readonly jumpPadTrimMat: THREE.MeshStandardMaterial;
  private readonly jumpPadDarkMat: THREE.MeshStandardMaterial;
  private readonly jumpPadFaceMat: THREE.MeshBasicMaterial;
  private readonly jumpPadRingGeo: THREE.RingGeometry;
  private readonly jumpPadGlowMat: THREE.MeshBasicMaterial;
  private readonly jumpPadGlowPlaneGeo: THREE.PlaneGeometry;
  private readonly jumpPadGlowPlaneMat: THREE.MeshBasicMaterial;
  private readonly playerShadowMat: THREE.MeshBasicMaterial;

  private readonly bladeMats: THREE.MeshPhysicalMaterial[];
  private readonly bladeEdgeMats: THREE.MeshBasicMaterial[];
  private readonly bladeGuardMat: THREE.MeshStandardMaterial;
  private readonly bladeGlowMat: THREE.SpriteMaterial;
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
  private scarfRing!: THREE.Mesh;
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
  private readonly starTexture: THREE.CanvasTexture;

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
  /** Boss 反击命中后强制隐藏名称牌，避免与「等级不足!」横幅重叠；resetBossCombat 复位 */
  private bossLabelForcedHidden = false;
  /** Boss 蓄力状态（onBossCharge 启动，onBossCounter / restoreBoss / clearTrack 复位） */
  private bossCharging = false;
  private bossChargeTime = 0;
  private bossChargeFxTimer = 0;
  /** Boss 反击动画计时（<0 表示未在反击）；slam 曲线驱动前冲/砸臂/回弹 */
  private bossCounterTime = -1;
  /** 玩家 Boss 斩击前冲计时与速度线（只在 onBossHit 期间生效，正常跑关恒为 0） */
  private bossStrikeTimer = 0;
  private readonly bossStrikePeak = 1.8;
  /** 平滑后的前冲位移（damp 到峰值/回 0，连续命中时不会瞬移） */
  private bossLunge = 0;
  private bossStrikeTrailTimer = 0;
  /** 玩家被 Boss 击飞的死亡动画状态（区别于普通倒地） */
  private deathFromBoss = false;
  private deathLanded = false;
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
    this.groundCanvas.width = 256;
    this.groundCanvas.height = 256;

    this.skyTexture = this.track(new THREE.CanvasTexture(this.skyCanvas));
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.roadTexture = this.track(new THREE.CanvasTexture(this.roadCanvas));
    this.roadTexture.colorSpace = THREE.SRGBColorSpace;
    this.roadTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.repeat.set(1, ROAD_REPEAT);
    this.groundTexture = this.track(new THREE.CanvasTexture(this.groundCanvas));
    this.groundTexture.colorSpace = THREE.SRGBColorSpace;
    this.groundTexture.wrapS = THREE.RepeatWrapping;
    this.groundTexture.wrapT = THREE.RepeatWrapping;
    this.groundTexture.repeat.set(12, 16);
    this.flashTexture = this.track(createRadialTexture());
    this.starTexture = this.track(createStarTexture());

    this.fog = new THREE.Fog(0xffffff, 62, 164);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8);
    this.sun.position.set(-8, 18, 8);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(this.hemi, this.sun, this.ambient, this.root);
    scene.fog = this.fog;

    this.geoBox = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.geoPole = this.track(new THREE.CylinderGeometry(0.09, 0.13, 1, 8));
    this.geoDisc = this.track(new THREE.CircleGeometry(1, 20));
    this.geoDisc.rotateX(-Math.PI / 2);
    this.geoCloud = this.track(createCloudGeometry());
    this.geoTrapBase = this.track(createTrapBaseGeometry());
    this.geoTrapSpikes = this.track(createTrapSpikeGeometry());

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
    this.groundMat = this.track(new THREE.MeshBasicMaterial({ map: this.groundTexture }));
    this.groundMat.toneMapped = false;
    this.railMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1fb8ff,
        emissive: 0x1fb8ff,
        emissiveIntensity: 0.42,
        roughness: 0.24,
        metalness: 0.2,
      }),
    );
    this.railTopMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf2fdff,
        emissive: 0xf2fdff,
        emissiveIntensity: 0.32,
        roughness: 0.2,
        metalness: 0.15,
      }),
    );
    this.pylonPoleMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xe8f8ff,
        emissive: 0xe8f8ff,
        emissiveIntensity: 0.16,
        roughness: 0.3,
        metalness: 0.2,
      }),
    );
    this.pylonLampMat = this.track(new THREE.MeshBasicMaterial({ color: 0x9ff2ff }));
    this.pylonLampMat.toneMapped = false;
    this.propMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.4,
        metalness: 0.08,
      }),
    );
    this.farMat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.farMat.toneMapped = false;
    this.farMat.fog = true;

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

    // 护栏：亮面主梁 + 顶部高光压条，形成玻璃/木石的立体路缘
    const railGeo = this.track(new THREE.BoxGeometry(0.2, 0.46, ROAD_LENGTH));
    const railTopGeo = this.track(new THREE.BoxGeometry(0.3, 0.12, ROAD_LENGTH));
    const railBaseGeo = this.track(new THREE.BoxGeometry(0.12, 0.16, ROAD_LENGTH));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.railMat);
      rail.position.set(side * (ROAD_HALF_WIDTH + 0.16), 0.23, ROAD_CENTER_Z);
      this.root.add(rail);
      const railTop = new THREE.Mesh(railTopGeo, this.railTopMat);
      railTop.position.set(side * (ROAD_HALF_WIDTH + 0.16), 0.52, ROAD_CENTER_Z);
      this.root.add(railTop);
      const railBase = new THREE.Mesh(railBaseGeo, this.railMat);
      railBase.position.set(side * (ROAD_HALF_WIDTH + 0.34), 0.1, ROAD_CENTER_Z);
      this.root.add(railBase);
    }

    // 路边灯柱：细杆 + 发光灯头（按主题换色）
    for (const side of [-1, 1]) {
      for (let i = 0; i < PYLON_SLOTS_PER_SIDE; i += 1) {
        const group = new THREE.Group();
        const pole = new THREE.Mesh(this.geoPole, this.pylonPoleMat);
        pole.position.y = 0.95;
        pole.scale.set(1, 1.9, 1);
        group.add(pole);
        const lamp = new THREE.Mesh(this.geoBox, this.pylonLampMat);
        lamp.position.y = 2.02;
        lamp.scale.set(0.38, 0.44, 0.38);
        group.add(lamp);
        const cap = new THREE.Mesh(this.geoBox, this.pylonPoleMat);
        cap.position.y = 2.3;
        cap.scale.set(0.5, 0.1, 0.5);
        group.add(cap);
        const z = 10 - i * PYLON_SPACING - (side > 0 ? 6 : 0);
        group.position.set(side * (ROAD_HALF_WIDTH + 0.62), 0, z);
        this.root.add(group);
        this.pylons.push({ group, z });
      }
    }

    // 门的共享几何与材质：亮面圆角牌面 + 类型图标 + 柔光底晕
    this.gateBoardGeo = this.track(new THREE.PlaneGeometry(2.04, 1.82));
    this.gateGlowGeo = this.track(new THREE.PlaneGeometry(2.9, 2.6));
    const tones: GateTone[] = ['add', 'mult', 'gems'];
    const boardMats = {} as Record<GateTone, THREE.MeshBasicMaterial>;
    const glowMats = {} as Record<GateTone, THREE.MeshBasicMaterial>;
    for (const tone of tones) {
      const color = GATE_TONE_COLORS[tone];
      const boardTex = this.track(createGateBoardTexture(tone));
      const boardMat = this.track(
        new THREE.MeshBasicMaterial({
          map: boardTex,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      boardMat.toneMapped = false;
      boardMats[tone] = boardMat;
      const glowMat = this.track(
        new THREE.MeshBasicMaterial({
          color,
          map: this.flashTexture,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      glowMat.toneMapped = false;
      glowMats[tone] = glowMat;
    }
    this.gateBoardMats = boardMats;
    this.gateGlowMats = glowMats;

    // 敌人共享几何与材质：亮面果冻/软糖质感（普通橙色；≥ELITE_ENEMY_LEVEL 为红色骷髅角魔精英）
    this.enemyNormalGeos = [
      this.track(buildJellyEnemyGeometry(0xff8a0a)),
      this.track(buildJellyEnemyGeometry(0xff9a1a)),
      this.track(buildJellyEnemyGeometry(0xff7a12)),
    ];
    this.enemyEliteGeo = this.track(buildEliteEnemyGeometry());
    this.enemyNormalMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.3,
        metalness: 0,
        clearcoat: 0.95,
        clearcoatRoughness: 0.18,
        emissive: 0xff6a12,
        emissiveIntensity: 0.16,
      }),
    );
    this.enemyEliteMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.3,
        metalness: 0,
        clearcoat: 0.92,
        clearcoatRoughness: 0.2,
        emissive: 0xd8241a,
        emissiveIntensity: 0.12,
      }),
    );

    this.trapBaseMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.5,
        metalness: 0.08,
        flatShading: true,
      }),
    );
    this.trapSpikeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x0a0d12,
        emissiveIntensity: 0.25,
        roughness: 0.28,
        metalness: 0.32,
        flatShading: true,
      }),
    );

    // 宝石共享几何与材质：大颗亮面粉紫/洋红水晶 + 发光内核 + 星芒光晕
    this.gemOuterGeo = this.track(new THREE.OctahedronGeometry(0.46, 0));
    this.gemInnerGeo = this.track(new THREE.OctahedronGeometry(0.27, 0));
    this.gemOuterMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xff4fd0,
        emissive: 0xff2bb8,
        emissiveIntensity: 0.85,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        flatShading: true,
      }),
    );
    this.gemInnerMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffe6ff }));
    this.gemInnerMat.toneMapped = false;
    this.gemHaloMat = this.track(
      new THREE.SpriteMaterial({
        map: this.flashTexture,
        color: 0xff7ae0,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.gemHaloMat.toneMapped = false;
    this.gemHaloMat.fog = false;

    // 跳台共享几何与材质（均带雾，远处从雾里平滑驶近）
    this.jumpPadTex = this.track(createJumpPadTexture());
    this.jumpPadFaceGeo = this.track(new THREE.PlaneGeometry(1.72, 1.46));
    this.jumpCoilGeo = this.track(new THREE.TorusGeometry(0.15, 0.046, 6, 12));
    this.jumpPadMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x2f9bff,
        emissive: 0x0f5ae0,
        emissiveIntensity: 0.58,
        roughness: 0.24,
        metalness: 0.16,
      }),
    );
    this.jumpPadTrimMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xeaf9ff,
        emissive: 0x6fd8ff,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.12,
      }),
    );
    this.jumpPadDarkMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x10141f,
        emissive: 0x04060c,
        emissiveIntensity: 0.15,
        roughness: 0.36,
        metalness: 0.7,
      }),
    );
    this.jumpPadFaceMat = this.track(new THREE.MeshBasicMaterial({ map: this.jumpPadTex }));
    this.jumpPadFaceMat.toneMapped = false;
    this.jumpPadRingGeo = this.track(new THREE.RingGeometry(1.02, 1.32, 36));
    this.jumpPadRingGeo.rotateX(-Math.PI / 2);
    this.jumpPadGlowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x6fe6ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.jumpPadGlowMat.toneMapped = false;
    this.jumpPadGlowPlaneGeo = this.track(new THREE.PlaneGeometry(3.2, 2.6));
    this.jumpPadGlowPlaneGeo.rotateX(-Math.PI / 2);
    this.jumpPadGlowPlaneMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x6fe6ff,
        map: this.flashTexture,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.jumpPadGlowPlaneMat.toneMapped = false;

    // 角色材质
    // 刀身材质：twin 暗钢、long 亮金、nova 紫粉晶刃；浅色亮边另用 bladeEdgeMats 叠一圈刃线
    this.bladeMats = WEAPONS.map((weapon) => {
      if (weapon.id === 'twin') {
        return this.track(
          new THREE.MeshPhysicalMaterial({
            color: 0x4b5668,
            emissive: 0x0e1622,
            emissiveIntensity: 0.55,
            roughness: 0.24,
            metalness: 0.82,
            clearcoat: 0.7,
            clearcoatRoughness: 0.16,
            side: THREE.DoubleSide,
          }),
        );
      }
      if (weapon.id === 'long') {
        return this.track(
          new THREE.MeshPhysicalMaterial({
            color: 0xffd15a,
            emissive: 0x8a4a08,
            emissiveIntensity: 0.5,
            roughness: 0.24,
            metalness: 0.68,
            clearcoat: 0.8,
            clearcoatRoughness: 0.14,
            side: THREE.DoubleSide,
          }),
        );
      }
      return this.track(
        new THREE.MeshPhysicalMaterial({
          color: 0xff8fe0,
          emissive: 0xd044b0,
          emissiveIntensity: 0.62,
          roughness: 0.16,
          metalness: 0.12,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
          flatShading: true,
          side: THREE.DoubleSide,
        }),
      );
    });
    this.bladeEdgeMats = WEAPONS.map((weapon) => {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: weapon.id === 'twin' ? 0xd6fbff : weapon.id === 'long' ? 0xfff6d0 : 0xffd8f8,
          side: THREE.DoubleSide,
        }),
      );
      mat.toneMapped = false;
      return mat;
    });
    // 金色护手/握柄，与暗钢刀身、浅色刃线形成强对比
    this.bladeGuardMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffc94a,
        emissive: 0x8a4a08,
        emissiveIntensity: 0.5,
        roughness: 0.28,
        metalness: 0.68,
      }),
    );
    this.bladeGlowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.flashTexture,
        color: 0x35c8ff,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.bladeGlowMat.toneMapped = false;
    // 角色材质：亮面软胶/塑料玩具质感（清漆高光 + 饱和纯色）
    this.playerBodyMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x3d8bff,
        emissive: 0x1746c8,
        emissiveIntensity: 0.3,
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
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
        roughness: 0.4,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.playerScarfMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0x6a3c08,
        emissiveIntensity: 0.25,
        roughness: 0.38,
      }),
    );
    this.playerTrimMat = this.track(new THREE.MeshBasicMaterial({ color: 0xa8f0ff }));
    this.playerTrimMat.toneMapped = false;

    // 粒子与特效池（长列连斩需要同时叠加多道刀光/闪光/冲击环）
    this.particles = new Particles(360);
    this.track(this.particles);
    this.root.add(this.particles.points);

    this.slashGeo = this.track(new THREE.RingGeometry(0.4, 1.0, 36, 1, 0, Math.PI * 1.45));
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

    // 角色 / Boss 标签：角色为原版风巨大白字黑描边斜体「N level」，Boss 更大更醒目
    this.playerLabel = this.track(
      new LabelSprite(768, 256, 3.35, 1.12, 100, '#ffffff', '#080810', 'rgba(0,0,0,0.55)', null, true),
    );
    this.bossLabel = this.track(
      new LabelSprite(512, 192, 4.1, 1.54, 100, '#ffffff', '#120a1c', 'rgba(80,230,255,0.9)'),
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
    this.buildFinishPool();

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
    const look = THEME_LOOKS[theme.id];
    this.drawSky(theme);
    this.drawRoad(theme);
    this.drawGround(theme);
    this.skyTexture.needsUpdate = true;
    this.roadTexture.needsUpdate = true;
    this.groundTexture.needsUpdate = true;

    this.scene.background = this.skyTexture;
    this.fog.color.setHex(theme.fog);
    this.fog.near = theme.fogNear + look.fogNearAdd;
    this.fog.far = theme.fogFar + look.fogFarAdd;

    this.groundMat.color.setHex(0xffffff);
    this.railMat.color.setHex(theme.edge);
    this.railMat.emissive.setHex(theme.edge);
    this.railTopMat.color.setHex(look.railTop);
    this.railTopMat.emissive.setHex(look.railTop);
    this.pylonPoleMat.color.setHex(look.pole);
    this.pylonPoleMat.emissive.setHex(look.pole);
    this.pylonLampMat.color.setHex(look.lamp);
    this.hemi.color.setHex(theme.hemiSky);
    this.hemi.groundColor.setHex(theme.hemiGround);
    this.hemi.intensity = look.hemiIntensity;
    this.sun.color.setHex(theme.sunColor);
    this.sun.intensity = look.sunIntensity;
    this.ambient.color.setHex(look.ambient);
    this.ambient.intensity = look.ambientIntensity;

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
    // 默认 azure 为纯蓝亮面人偶：隐藏披风/围巾等全部配件；其他皮肤按角色保留简洁披风/围巾
    const hasCape = skin.id === 'royal' || skin.id === 'sakura' || skin.id === 'aurora';
    const hasScarf = skin.id !== 'azure';
    this.capeGroup.visible = hasCape;
    this.scarfRing.visible = hasScarf;
    this.scarfL.visible = hasScarf;
    this.scarfR.visible = hasScarf;
    this.bladeGlowMat.color.setHex(weapon.glow);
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
    this.deathFromBoss = false;
    this.deathLanded = false;
    this.hurtTimer = 0;
    this.hurtSide = 0;
    this.trailTimer = 0;
    this.bossStrikeTrailTimer = 0;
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
    this.legL.rotation.set(0, 0, 0);
    this.legR.rotation.set(0, 0, 0);
    this.armL.rotation.set(0, 0, -0.34);
    this.armR.rotation.set(0, 0, 0.34);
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
      slot.timer = 0;
      slot.vx = 0;
      slot.vy = 0;
      slot.vz = 0;
      slot.spinX = 0;
      slot.spinY = 0;
      slot.spinZ = 0;
      slot.life = 0;
      slot.trailTimer = 0;
      slot.group.scale.setScalar(slot.baseScale);
      slot.group.rotation.set(0, 0, 0);
      slot.group.position.set(slot.baseX, 0.04, 0);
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
    for (const slot of this.finishSlots) {
      slot.active = false;
      slot.group.visible = false;
      slot.dragon.position.set(0, FINISH_DRAGON_Y, FINISH_DRAGON_Z);
      slot.dragon.rotation.set(0, 0, 0);
      slot.wingL.rotation.set(0, -0.35, -0.22);
      slot.wingR.rotation.set(0, 0.35, 0.22);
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
    this.playerShadow.position.y = 0.03;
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
    this.resetBossCombat();
    // 清场时把玩家 Boss 前冲位移归零（不重置死亡姿态，普通失败仍由 onPlayerFail 驱动倒地）
    this.playerRoot.position.z = 0;
    this.playerShadow.position.z = 0;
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
          slot.arch.material = this.gateBoardMats[gate.tone];
          slot.plane.material = this.gateGlowMats[gate.tone];
          slot.arch.scale.set(1, 1, 1);
          slot.arch.rotation.set(0, 0, 0);
          slot.plane.scale.set(1, 1, 1);
          slot.plane.rotation.set(0, 0, 0);
          slot.label.setPlate(null);
          slot.label.setText(gate.label);
          slot.label.sprite.position.set(0, gate.tone === 'mult' ? 1.3 : 0.86, 0.05);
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
            label.setPlate(NORMAL_BADGE_PLATE);
            label.setText(`Lv${formatCompact(hazard.level)}`);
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
              slot.spinY = 0;
              slot.spinZ = 0;
              slot.life = 0;
              slot.trailTimer = 0;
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
              labelY: elite ? 3.25 : 2.35,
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
        this.bossLabel.setPlate(BOSS_BADGE_PLATE);
        this.bossLabel.setText(`Lv ${formatCompact(event.level)}`);
        this.bossLabel.sprite.visible = false;
        this.bossLabel.setOpacity(1);
        this.bossGroup.position.set(0, 0, this.lastAbsProgress - absD - BOSS_OFFSET);
        this.bossGroup.visible = false;
      }
    }
    let finish: FinishBinding | null = null;
    if (!segment.isBoss) {
      const slot = this.finishSlots.find((item) => !item.active) ?? this.finishSlots[0];
      slot.active = true;
      slot.phase = segment.stage * 1.7 + segment.round * 0.9;
      slot.group.visible = false;
      slot.group.position.set(0, 0, this.lastAbsProgress - (base + segment.length));
      slot.dragon.position.set(0, FINISH_DRAGON_Y, FINISH_DRAGON_Z);
      slot.dragon.rotation.set(0, 0, 0);
      finish = { slot, absD: base + segment.length };
    }
    return { key: segmentKey(segment), base, segment, gateRows, hazards, gemBindings, jumpEntries, bossBinding, finish };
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
          slot.timer = 0;
          slot.vx = 0;
          slot.vy = 0;
          slot.vz = 0;
          slot.spinX = 0;
          slot.spinY = 0;
          slot.spinZ = 0;
          slot.life = 0;
          slot.trailTimer = 0;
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
    if (bindings.finish) {
      bindings.finish.slot.active = false;
      bindings.finish.slot.group.visible = false;
    }
    if (bindings.bossBinding) {
      if (this.bossBinding === bindings.bossBinding) this.bossBinding = null;
      this.bossGroup.visible = false;
      this.bossLabel.sprite.visible = false;
      this.bossShattering = false;
      this.bossShatterTime = 0;
      this.bossRecoil = 0;
      this.bossDefeatedHidden = false;
      this.resetBossCombat();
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
    this.spawnRing(x, 0.12, 0.08, this.weaponGlow, 0.6, 2.5, 0.32);
    this.spawnFlash(x, 1.15, 0.35, 0xffffff, 0.85, 2.3, 0.2, true);
    this.spawnFlash(x, 1.05, 0.35, this.weaponGlow, 0.7, 2.0, 0.2);
    this.spawnSlash(x, 1.2, 0.4, 0xffffff, 0.85, 2.6, 0.24, 13 * this.chainDir, 0.35);
    this.spawnSlash(x, 1.15, 0.36, this.weaponGlow, 0.55, 2.0, 0.22, -12 * this.chainDir, 0.9);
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
      this.spawnRing(this.playerX, 0.12, 0.2, 0xffd447, 0.8, 3.2, 0.36);
      this.spawnRing(this.playerX, 0.12, 0.2, this.weaponGlow, 0.6, 2.6, 0.32);
      this.spawnFlash(this.playerX, 1.15, 0.3, 0xffffff, 0.95, 2.7, 0.22, true);
      this.spawnFlash(this.playerX, 1.1, 0.3, this.weaponGlow, 0.8, 2.4, 0.2);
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
    slot.dying = true;
    slot.timer = 0;
    // 生命周期 1.36~1.74s：前段保持完整体型高飞，末 0.32s 快速缩小消失
    slot.life = 1.36 + (index % 4) * 0.1 + Math.random() * 0.08;
    slot.trailTimer = 0;
    // 固定朝右上方高抛（贴合原版）：vx 恒正，按 index 错落，spinZ 统一向右翻滚
    slot.vx = 2.4 + (index % 4) * 0.85 + Math.random() * 0.7;
    slot.vy = 12.5 + (index % 5) * 1.05 + Math.random() * 0.9;
    slot.vz = 0.6 + (index % 3) * 0.35 + Math.random() * 0.35;
    slot.spinX = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 4);
    slot.spinY = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 4);
    slot.spinZ = -(6 + (index % 4) * 1.2 + Math.random() * 0.8);
    slot.group.visible = true;
    slot.group.scale.setScalar(slot.baseScale);
    const p = slot.group.position;
    this.spawnSlash(p.x, p.y + 0.2, p.z + 0.12, 0xffffff, 0.55, 2.05, 0.2, (index % 2 === 0 ? 1 : -1) * 14, index * 0.9);
    this.spawnSlash(p.x, p.y + 0.15, p.z + 0.08, this.weaponGlow, 0.48, 2.25, 0.24, (index % 2 === 0 ? -1 : 1) * 12, index * 0.55 + 0.6);
    this.spawnFlash(p.x, p.y + 0.22, p.z, 0xffffff, 0.65, 2.0, 0.18, true);
    this.spawnFlash(p.x, p.y + 0.2, p.z, 0xfff4cf, 0.52, 1.6, 0.16);
    // 上冲竖直闪光
    this.spawnFlash(p.x, p.y + 0.95, p.z + 0.06, 0xffffff, 0.34, 1.55, 0.2, true);
    this.burst(p.x, p.y + 0.25, p.z, 0xffb347, 8, 5, 0.46, 0.22, 7);
    this.burst(p.x, p.y + 0.25, p.z, 0xff5a3c, 5, 3.9, 0.4, 0.18, 6);
    this.burst(p.x, p.y + 0.2, p.z, 0xffffff, 6, 4.6, 0.3, 0.16, 4);
    this.burst(p.x, p.y + 0.2, p.z, 0xffa6e8, 3, 3.8, 0.28, 0.14, 3);
    // 向上速度线粒子（白/金/青）
    for (let n = 0; n < 6; n += 1) {
      const angle = (n / 6) * Math.PI * 2 + index * 0.5;
      const radius = 0.16 + Math.random() * 0.3;
      const color = n % 3 === 0 ? 0xffd447 : n % 3 === 1 ? 0xffffff : 0x9ff7ff;
      this.emitParticle(
        p.x + Math.cos(angle) * radius,
        p.y + 0.25 + Math.random() * 0.5,
        p.z + Math.sin(angle) * radius * 0.6,
        Math.cos(angle) * (0.5 + Math.random() * 0.7),
        7.5 + Math.random() * 4.5,
        Math.sin(angle) * 0.4 + 0.45,
        0.24 + Math.random() * 0.16,
        0.1 + Math.random() * 0.07,
        color,
        1.2,
        0.8,
      );
    }
    if (index === 0 || index === total - 1 || index % 2 === 0) {
      this.spawnRing(
        p.x,
        0.12,
        p.z,
        index === total - 1 ? 0xffd447 : this.weaponGlow,
        0.5,
        index === total - 1 ? 2.6 : 1.9,
        0.26,
      );
      if (index === 0 || index === total - 1) {
        this.spawnRing(p.x, 0.1, p.z, 0xffffff, 0.38, 1.6, 0.22);
      }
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
    this.spawnRing(p.x, 0.45, p.z, 0xff7ae0, 0.55, 2.4, 0.34);
    this.spawnRing(p.x, 0.45, p.z, 0x9ff7ff, 0.5, 2.0, 0.3);
    this.spawnFlash(p.x, p.y, p.z, 0xffffff, 0.72, 2.35, 0.22, true);
    this.spawnFlash(p.x, p.y, p.z, 0xffa6f0, 0.6, 2.0, 0.22);
    this.burst(p.x, p.y, p.z, 0xff4fd0, 12, 3.8, 0.46, 0.22, 3);
    this.burst(p.x, p.y, p.z, 0xffa6e8, 9, 3.2, 0.42, 0.2, 2);
    this.burst(p.x, p.y, p.z, 0x9ff7ff, 6, 3.0, 0.4, 0.18, 2);
    this.burst(p.x, p.y, p.z, 0xffffff, 5, 3.4, 0.34, 0.16, 2);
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
    this.spawnRing(x, 0.16, z, 0x57d8ff, 0.8, 3.5, 0.42);
    this.spawnRing(x, 0.16, z, 0xffffff, 0.55, 2.4, 0.32);
    this.spawnFlash(x, 0.95, z, 0xffffff, 1.05, 2.9, 0.24, true);
    this.spawnFlash(x, 0.95, z, 0xd8f6ff, 0.95, 2.5, 0.24);
    this.burst(x, 0.7, z, 0x57d8ff, 18, 4.8, 0.5, 0.22, 4);
    this.burst(x, 0.7, z, 0xffffff, 10, 4.0, 0.42, 0.18, 3);
    this.burst(x, 0.7, z, 0xffe27a, 8, 3.6, 0.42, 0.17, 3);
  }

  onBossStart(eventId: number): void {
    const binding = this.currentBindings?.bossBinding;
    if (!binding || binding.id !== eventId) return;
    this.bossRecoil = 0.7;
    const z = this.bossGroup.position.z;
    this.spawnRing(0, 0.12, z + 1.8, 0x5fe8ff, 1.2, 5.2, 0.55);
    this.spawnFlash(0, 3.3 * BOSS_SCALE, z + 2.0, 0xffffff, 1.5, 4.6, 0.32, true);
    this.spawnFlash(0, 3.1 * BOSS_SCALE, z + 2.0, 0xcffaff, 1.4, 4.2, 0.3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0x5fe8ff, 24, 5.8, 0.7, 0.28, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xc06bff, 14, 4.8, 0.6, 0.24, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xffffff, 10, 4.4, 0.5, 0.2, 2);
  }

  onBossHit(hitIndex: number): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossRecoil = 1;
    const z = this.bossGroup.position.z;
    const color = hitIndex % 2 === 0 ? this.weaponGlow : 0x9ff7ff;
    const coreY = 3.55 * BOSS_SCALE;
    const bossFrontZ = z + 1.7 * BOSS_SCALE;
    // 玩家前冲旋斩：0.42s 内沿 -z 冲向 Boss 1.8m 再弹回（连续命中刷新计时保持前冲）
    this.triggerSlash(0.38);
    this.bossStrikeTimer = 0.42;
    this.bossStrikeTrailTimer = 0;
    // 玩家突进路径上的刀光 + 速度线
    const px = this.playerX;
    this.spawnSlash(px, 1.2, -0.9, 0xffffff, 0.7, 2.6, 0.24, (hitIndex % 2 === 0 ? -1 : 1) * 13, hitIndex * 0.7);
    this.spawnSlash(px, 1.1, -1.1, this.weaponGlow, 0.55, 2.2, 0.26, (hitIndex % 2 === 0 ? 1 : -1) * 12, hitIndex * 0.5 + 0.6);
    for (let n = 0; n < 8; n += 1) {
      const side = n % 2 === 0 ? -1 : 1;
      this.emitParticle(
        px + side * (0.25 + Math.random() * 0.45),
        0.45 + Math.random() * 1.15,
        -0.3 - Math.random() * 1.2,
        side * (0.2 + Math.random() * 0.5),
        (Math.random() - 0.35) * 0.8,
        -(5.5 + Math.random() * 4),
        0.2 + Math.random() * 0.1,
        0.1 + Math.random() * 0.06,
        n % 3 === 0 ? 0xffffff : color,
        0.1,
        1.0,
      );
    }
    // Boss 核心/身体受击：大弧刀光 + 星爆闪白 + 冲击环 + 粒子
    this.spawnSlash(0, 3.0 * BOSS_SCALE, z + 2.6, color, 1.1, 4.1, 0.32, (hitIndex % 2 === 0 ? 1 : -1) * 10, hitIndex * 0.8);
    this.spawnSlash(0, 2.8 * BOSS_SCALE, z + 2.4, 0xffffff, 0.8, 2.9, 0.24, (hitIndex % 2 === 0 ? -1 : 1) * 12, 0.3);
    this.spawnSlash(0, 3.2 * BOSS_SCALE, z + 2.3, color, 0.9, 3.4, 0.28, (hitIndex % 2 === 0 ? -1 : 1) * 14, hitIndex * 0.6 + 1.1);
    this.spawnRing(0, 0.12, z + 1.4, 0x5fe8ff, 1.0, 4.8, 0.38);
    this.spawnRing(0, 0.12, z + 1.4, 0xffffff, 0.7, 3.6, 0.3);
    this.spawnFlash(0, 3.2 * BOSS_SCALE, z + 2.1, 0xffffff, 1.5, 4.9, 0.26, true);
    this.spawnFlash(0, 3.1 * BOSS_SCALE, z + 2.0, 0xcffaff, 1.4, 4.4, 0.26);
    this.spawnFlash(0, coreY, bossFrontZ, 0xffffff, 1.8, 5.4, 0.22, true);
    this.spawnFlash(0, coreY, bossFrontZ, color, 1.5, 4.6, 0.24);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.2, 0x5fe8ff, 18, 6.2, 0.55, 0.26, 4);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.2, color, 12, 5.4, 0.45, 0.22, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.2, 0xffffff, 10, 5.0, 0.4, 0.2, 3);
  }

  /** Boss 蓄力：直起后仰、双臂张开、核心/胸口发光增强并脉动、脚下蓄力环与粒子 */
  onBossCharge(): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossCharging = true;
    this.bossChargeTime = 0;
    this.bossChargeFxTimer = 0;
    this.bossCounterTime = -1;
    this.bossStrikeTimer = 0;
    this.bossStrikeTrailTimer = 0;
    const z = this.bossGroup.position.z;
    const coreY = 3.55 * BOSS_SCALE;
    const coreZ = z + 1.6 * BOSS_SCALE;
    this.spawnRing(0, 0.12, z + 1.2, 0xff5a4d, 1.0, 5.6, 0.5);
    this.spawnRing(0, 0.12, z + 1.2, 0x5fe8ff, 0.8, 4.2, 0.42);
    this.spawnFlash(0, coreY, coreZ, 0xff8a5a, 1.6, 4.4, 0.32);
    this.spawnFlash(0, coreY, coreZ, 0x5fe8ff, 1.5, 4.9, 0.36, true);
    this.burst(0, coreY, coreZ, 0xff5a4d, 16, 4.8, 0.5, 0.24, 2);
    this.burst(0, coreY, coreZ, 0x5fe8ff, 14, 5.4, 0.55, 0.26, 2);
    this.burst(0, 0.6, z + 1.2, 0xffb347, 14, 4.0, 0.5, 0.22, 4);
    // 脚下向核心汇聚的蓄力粒子
    for (let n = 0; n < 18; n += 1) {
      const angle = (n / 18) * Math.PI * 2;
      const radius = 2.0 + Math.random() * 1.2;
      const px = Math.cos(angle) * radius;
      const pz = z + 1.2 + Math.sin(angle) * radius * 0.8;
      this.emitParticle(
        px,
        0.25 + Math.random() * 0.5,
        pz,
        -px * (0.9 + Math.random() * 0.5),
        2.2 + Math.random() * 1.8,
        (coreZ - pz) * (0.55 + Math.random() * 0.35),
        0.42 + Math.random() * 0.14,
        0.13 + Math.random() * 0.07,
        n % 2 === 0 ? 0xff6a4a : 0x5fe8ff,
        0.6,
        0.8,
      );
    }
  }

  /** Boss 反击命中：前冲砸击 + 红/橙+青色冲击波/星爆/地裂，并启动玩家被击飞倒地死亡动画 */
  onBossCounter(): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossCharging = false;
    this.bossChargeTime = 0;
    this.bossCounterTime = 0;
    this.bossRecoil = 0;
    this.bossLabelForcedHidden = true;
    this.bossLabel.sprite.visible = false;
    this.bossStrikeTimer = 0;
    this.bossStrikeTrailTimer = 0;
    const z = this.bossGroup.position.z;
    const coreY = 3.55 * BOSS_SCALE;
    const coreZ = z + 1.9 * BOSS_SCALE;
    const px = this.playerX;
    const impactZ = -0.35;
    // 冲击波环（红/橙 + 青 + 白）与 Boss 脚下地面震波
    this.spawnRing(px, 0.12, impactZ, 0xff4a2e, 1.4, 9.6, 0.58);
    this.spawnRing(px, 0.12, impactZ, 0xffa53a, 1.1, 7.6, 0.5);
    this.spawnRing(px, 0.12, impactZ, 0x5fe8ff, 1.2, 8.2, 0.52);
    this.spawnRing(px, 0.12, impactZ, 0xffffff, 0.9, 6.0, 0.4);
    this.spawnRing(0, 0.12, z + 1.2, 0xff6a3a, 1.2, 7.4, 0.52);
    // 星爆/闪光：命中点 + Boss 核心爆发
    this.spawnFlash(px, 1.35, impactZ, 0xffffff, 1.9, 6.8, 0.34, true);
    this.spawnFlash(px, 1.25, impactZ, 0xff7a3a, 1.7, 6.0, 0.32);
    this.spawnFlash(px, 1.2, impactZ, 0x5fe8ff, 1.5, 5.4, 0.3);
    this.spawnFlash(0, coreY, coreZ, 0xffffff, 2.0, 6.6, 0.36, true);
    this.spawnFlash(0, coreY, coreZ, 0xff6a4a, 1.8, 6.0, 0.34);
    // 大范围斩击弧/地裂光弧
    this.spawnSlash(px, 1.2, impactZ, 0xffffff, 1.2, 5.4, 0.36, 10, 0.2);
    this.spawnSlash(px, 1.1, impactZ, 0xff6a4a, 1.0, 4.8, 0.4, -12, 1.1);
    this.spawnSlash(px, 0.9, impactZ + 0.2, 0x5fe8ff, 0.9, 4.2, 0.38, 14, 2.0);
    this.spawnSlash(0, coreY, coreZ, 0xffb347, 1.1, 4.6, 0.36, -9, 0.6);
    // 爆裂粒子与地面碎屑
    this.burst(px, 1.2, impactZ, 0xff5a2e, 26, 8.6, 0.65, 0.3, 5);
    this.burst(px, 1.2, impactZ, 0xffb347, 18, 7.2, 0.58, 0.26, 4);
    this.burst(px, 1.2, impactZ, 0x5fe8ff, 20, 8.0, 0.6, 0.28, 4);
    this.burst(px, 1.0, impactZ, 0xffffff, 14, 7.0, 0.5, 0.24, 3);
    this.burst(px, 0.35, 0.2, 0xb8c4d4, 18, 5.6, 0.55, 0.22, 9);
    this.burst(px, 0.35, 0.2, 0x7a8798, 12, 4.6, 0.5, 0.2, 9);
    for (let n = 0; n < 16; n += 1) {
      const angle = (n / 16) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 3.4 + Math.random() * 4.2;
      this.emitParticle(
        px + Math.cos(angle) * 0.4,
        0.25 + Math.random() * 0.6,
        impactZ + Math.sin(angle) * 0.4,
        Math.cos(angle) * speed,
        1.4 + Math.random() * 3.4,
        Math.sin(angle) * speed * 0.7 + 1.2,
        0.4 + Math.random() * 0.25,
        0.12 + Math.random() * 0.08,
        n % 3 === 0 ? 0xffffff : n % 3 === 1 ? 0xff7a3a : 0x5fe8ff,
        4.2,
        0.9,
      );
    }
    // 玩家被击飞：死亡动画由 updatePlayer 的 playerDead 分支驱动
    this.playerDead = true;
    this.deathTimer = 0;
    this.deathFromBoss = true;
    this.deathLanded = false;
    this.hurtTimer = 0;
    this.hurtSide = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0;
    this.jumpTrailTimer = 0;
    this.slashTimer = 0;
    this.chainTimer = 0;
    this.chainTrailTimer = 0;
    this.armSpread = 0;
    this.playerRoot.position.set(px, 0, 0);
    this.playerShadow.position.set(px, 0.03, 0);
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.playerShadowMat.opacity = 0.26;
  }

  onBossDefeated(): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossShattering = true;
    this.bossShatterTime = 0;
    this.bossRecoil = 0;
    // 只复位 Boss 蓄力/反击状态；玩家前冲让它在碎裂演出里自然收回
    this.bossCharging = false;
    this.bossChargeTime = 0;
    this.bossChargeFxTimer = 0;
    this.bossCounterTime = -1;
    this.bossBody.position.set(0, 0, 0);
    this.bossBody.rotation.set(0, 0, 0);
    this.bossBody.scale.set(1, 1, 1);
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
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0x5fe8ff, 26, 8.4, 0.9, 0.32, 4);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xc06bff, 20, 7.2, 0.85, 0.3, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xffffff, 16, 6.8, 0.75, 0.28, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xff7ae0, 12, 5.8, 0.65, 0.24, 2);
    this.spawnRing(0, 0.12, z + 1.8, 0x5fe8ff, 1.4, 7.0, 0.65);
    this.spawnRing(0, 0.12, z + 1.8, 0xffffff, 0.9, 4.6, 0.45);
    this.spawnFlash(0, 3.4 * BOSS_SCALE, z + 2.1, 0xffffff, 2.1, 7.4, 0.46, true);
    this.spawnFlash(0, 3.3 * BOSS_SCALE, z + 2.1, 0xcffaff, 2.0, 7.0, 0.45);
    this.spawnSlash(0, 3.2 * BOSS_SCALE, z + 2.6, 0xffffff, 1.5, 5.6, 0.44, 8, 0.2);
    this.spawnSlash(0, 3.2 * BOSS_SCALE, z + 2.6, 0x5fe8ff, 1.1, 4.8, 0.52, -10, 1.2);
  }

  onPlayerFail(): void {
    this.playerDead = true;
    this.deathTimer = 0;
    this.deathFromBoss = false;
    this.deathLanded = false;
    this.hurtTimer = 0;
    this.hurtSide = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0;
    this.jumpTrailTimer = 0;
    this.slashTimer = 0;
    this.chainTimer = 0;
    this.chainTrailTimer = 0;
    this.bossStrikeTimer = 0;
    this.bossStrikeTrailTimer = 0;
    this.playerRoot.position.y = 0;
    this.playerRoot.position.z = 0;
    this.playerShadow.position.z = 0;
    this.playerRig.position.z = 0;
    this.playerShadowMat.opacity = 0.26;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    const x = this.playerX;
    this.spawnRing(x, 0.12, 0.2, 0xff5a6e, 0.9, 3.8, 0.5);
    this.spawnRing(x, 0.12, 0.2, 0xffffff, 0.6, 2.6, 0.36);
    this.spawnFlash(x, 1.25, 0.6, 0xff7a8a, 1.1, 3.3, 0.35);
    this.spawnFlash(x, 1.3, 0.6, 0xffffff, 1.0, 3.0, 0.3, true);
    this.burst(x, 1.2, 0.4, 0xff5a6e, 20, 5.2, 0.55, 0.26, 6);
    this.burst(x, 1.2, 0.4, 0xffd0d6, 10, 3.8, 0.45, 0.22, 4);
    this.burst(x, 1.2, 0.4, 0xffffff, 8, 4.4, 0.4, 0.18, 3);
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
    this.spawnRing(x, 0.12, 0.2, 0xff5a6e, 0.8, 3.1, 0.42);
    this.spawnFlash(x, 1.15, 0.5, 0xff7a8a, 0.9, 2.6, 0.22);
    this.spawnFlash(x, 1.2, 0.5, 0xffffff, 0.8, 2.4, 0.2, true);
    this.burst(x, 1.05, 0.35, 0xff5a6e, 14, 4.4, 0.45, 0.22, 6);
    this.burst(x, 1.05, 0.35, 0xffd0d6, 8, 3.4, 0.36, 0.18, 4);
    this.burst(x, 1.05, 0.35, 0xffffff, 6, 3.8, 0.3, 0.16, 3);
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
    this.spawnRing(x, 0.12, z, 0xaeb8c6, 0.55, 2.4, 0.34);
    this.spawnFlash(x, 0.72, z + 0.08, 0xdfe6ee, 0.7, 2.0, 0.18);
    this.burst(x, 0.55, z, 0x4a5362, 14, 5.4, 0.5, 0.2, 10);
    this.burst(x, 0.55, z, 0x2c323c, 9, 4.4, 0.42, 0.17, 8);
    this.burst(x, 0.55, z, 0xcfd7e2, 5, 3.6, 0.3, 0.14, 6);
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
    this.groundTexture.offset.y = (this.groundTexture.offset.y + frame.scrollDelta / 20) % 1;
    this.updateScenery(time, frame.scrollDelta);
    this.updatePylons(frame.scrollDelta);
    this.updateGateRows(dt, time, absProgress);
    this.updateHazards(time, absProgress);
    this.updateKillPlans(dt);
    this.updateGems(dt, time, absProgress);
    this.updateJumpSlots(dt, time, absProgress);
    this.updateFinish(time, absProgress);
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
    this.scene.remove(this.root, this.hemi, this.sun, this.ambient);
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

      const cloudMat = this.track(
        new THREE.MeshBasicMaterial({
          color: theme.cloud,
          vertexColors: true,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
        }),
      );
      cloudMat.toneMapped = false;
      cloudMat.fog = false;

      const propGeos = (
        theme.id === 'skyport' ? createSkyportPropGeos() : theme.id === 'sunset' ? createSunsetPropGeos() : createJadePropGeos()
      ).map((geo) => this.track(geo));

      const props: SceneryProp[] = [];
      for (let i = 0; i < PROP_SLOTS_PER_SIDE * 2; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const slot = Math.floor(i / 2);
        const variant = (slot + (side > 0 ? 1 : 0)) % propGeos.length;
        const extraX =
          theme.id === 'skyport' && variant === 2
            ? 0.7
            : theme.id === 'jade' && variant === 3
              ? 0.5
              : 0;
        const x = side * (ROAD_HALF_WIDTH + 2.6 + (slot % 2) * 0.9 + (theme.id === 'sunset' ? 0.6 : 0) + extraX);
        const z = 8 - slot * 22 - (side > 0 ? 6 : 0) - (theme.id === 'jade' ? 3 : 0);
        const mesh = new THREE.Mesh(propGeos[variant], this.propMat);
        mesh.position.set(x, -0.42, z);
        if (theme.id === 'skyport' && variant === 2) {
          mesh.rotation.y = -side * 0.3;
        } else if (theme.id === 'jade' && variant === 3) {
          mesh.rotation.y = -side * 0.12;
        } else if (theme.id === 'sunset' && variant === 3) {
          mesh.rotation.y = -side * 0.22;
        } else {
          mesh.rotation.y = side * 0.16 + (slot % 3) * 0.24;
        }
        group.add(mesh);
        props.push({ mesh, x, z });
      }

      const far = new THREE.Group();
      far.position.set(0, -0.42, 0);
      group.add(far);
      const farLayers =
        theme.id === 'skyport'
          ? createSkyportFarLayers()
          : theme.id === 'sunset'
            ? createSunsetFarLayers()
            : createJadeFarLayers();
      for (const layer of farLayers) {
        const mesh = new THREE.Mesh(this.track(layer.geo), this.farMat);
        mesh.position.set(0, 0, layer.z);
        far.add(mesh);
      }

      const clouds: SceneryCloud[] = [];
      const cloudData: readonly { readonly x: number; readonly y: number; readonly z: number; readonly sx: number; readonly sy: number; readonly sz: number }[] = [
        { x: -19, y: 15, z: -108, sx: 6.4, sy: 2.0, sz: 2.6 },
        { x: 17, y: 17, z: -122, sx: 5.6, sy: 1.8, sz: 2.4 },
        { x: -4, y: 19, z: -140, sx: 4.8, sy: 1.5, sz: 2.2 },
        { x: 27, y: 13, z: -96, sx: 4.2, sy: 1.4, sz: 2.0 },
        { x: -29, y: 12, z: -92, sx: 4.6, sy: 1.5, sz: 2.0 },
      ];
      cloudData.forEach((data, index) => {
        const mesh = new THREE.Mesh(this.geoCloud, cloudMat);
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

    // 细长流线躯干：肩窄腰细的亮面软胶人偶（宽约 0.56~0.6）
    const TORSO_Y0 = 0.68;
    const TORSO_Y1 = 1.44;
    const torsoRadius = (t: number): number =>
      0.3 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.1 + 0.84 * t))), 0.5) * (0.76 + 0.34 * t);
    const torsoProfile = (t0: number, t1: number, inflate: number, samples: number): THREE.Vector2[] => {
      const points: THREE.Vector2[] = [];
      for (let i = 0; i <= samples; i += 1) {
        const t = t0 + (t1 - t0) * (i / samples);
        points.push(new THREE.Vector2(torsoRadius(t) * inflate, TORSO_Y0 + (TORSO_Y1 - TORSO_Y0) * t));
      }
      return points;
    };

    const torsoGeo = new THREE.LatheGeometry(torsoProfile(0, 1, 1, 22), 30);
    torsoGeo.scale(1, 1, 0.78);
    addPart(torsoGeo, this.playerBodyMat, this.playerRig, 0, 0, 0);

    // 大号光滑圆头（约占身高 1/3 强，无五官，纯蓝亮面）
    const headGeo = new THREE.SphereGeometry(0.385, 32, 24);
    headGeo.scale(1, 0.98, 1);
    addPart(headGeo, this.playerBodyMat, this.playerRig, 0, 1.7, 0);

    // 小巧圆润软披风（仅 royal/sakura/aurora 可见，azure/coral/mint 隐藏）
    const capeShape = new THREE.Shape();
    const capeTop = 0.2;
    const capeBottom = 0.15;
    const capeCorner = 0.07;
    const capeLen = 0.42;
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
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 6,
    });
    capeGeo.translate(0, 0, -0.016);

    this.capeGroup = new THREE.Group();
    this.capeGroup.position.set(0, 1.38, 0.22);
    this.capeGroup.rotation.x = -0.58;
    this.playerRig.add(this.capeGroup);
    addPart(capeGeo, this.playerCapeMat, this.capeGroup, 0, 0, 0);
    const claspGeo = new THREE.SphereGeometry(0.038, 12, 10);
    claspGeo.scale(1, 1, 0.65);
    addPart(claspGeo, this.playerTrimMat, this.capeGroup, 0, -0.035, 0.038);

    // 细围巾：绕颈细圆领 + 两条细短飘带（azure 隐藏）
    const scarfRingGeo = new THREE.TorusGeometry(0.235, 0.052, 12, 26);
    scarfRingGeo.rotateX(Math.PI / 2);
    scarfRingGeo.scale(1, 1, 0.86);
    this.scarfRing = addPart(scarfRingGeo, this.playerScarfMat, this.playerRig, 0, 1.37, 0.01);

    const makeScarfTail = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.19, 1.37, 0.2);
      group.rotation.x = -0.62;
      group.rotation.z = side * 0.42;
      this.playerRig.add(group);
      const tailGeo = new THREE.CapsuleGeometry(0.048, 0.14, 6, 12);
      tailGeo.scale(1, 1, 0.85);
      tailGeo.translate(0, -0.15, 0);
      addPart(tailGeo, this.playerScarfMat, group, 0, 0, 0);
      return group;
    };
    this.scarfL = makeScarfTail(-1);
    this.scarfR = makeScarfTail(1);

    // 腿：细长圆润胶囊 + 同色软胶圆脚（脚底 y≈0，无深色靴子分色）
    const makeLeg = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.15, 0.72, 0);
      this.playerRig.add(group);
      const legGeo = capsuleBetween(vec(0, 0.02, 0), vec(0, -0.58, 0), 0.1, 14, 6);
      addPart(legGeo, this.playerBodyMat, group, 0, 0, 0);
      const footGeo = new THREE.SphereGeometry(0.115, 18, 14);
      footGeo.scale(1, 0.78, 1.45);
      addPart(footGeo, this.playerBodyMat, group, 0, -0.625, -0.06);
      return group;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // 手臂：修长圆润胶囊 + 同色软胶圆手，肩部枢轴贴合细肩
    const makeArm = (side: number): { arm: THREE.Group } => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.3, 1.32, 0);
      arm.rotation.z = side * 0.34;
      this.playerRig.add(arm);
      const armGeo = capsuleBetween(vec(0, 0.02, 0), vec(0, -0.44, 0), 0.095, 14, 6);
      addPart(armGeo, this.playerBodyMat, arm, 0, 0, 0);
      const handGeo = new THREE.SphereGeometry(0.105, 18, 14);
      handGeo.scale(1, 1.04, 1);
      addPart(handGeo, this.playerBodyMat, arm, 0, -0.505, 0.01);
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.52, 0.045);
      pivot.scale.x = side;
      arm.add(pivot);
      // 刀身柔光（轻微 additive 光晕）
      const glow = new THREE.Sprite(this.bladeGlowMat);
      glow.position.set(0.42, 0.02, 0);
      glow.scale.set(1.05, 0.8, 1);
      glow.renderOrder = 6;
      pivot.add(glow);
      const meshes: { readonly id: WeaponId; readonly mesh: THREE.Group }[] = [];
      WEAPONS.forEach((weapon, index) => {
        // 刀身放大 1.12 倍；暗色背衬 + 浅色刃线 + 金色护手/握柄/柄尾，亮面金属刀身
        const bladeGeo = createBladeGeometry(weapon.shape);
        bladeGeo.scale(1.12, 1.12, 1.12);
        bladeGeo.translate(0.14, 0.05, 0);
        const edgeGeo = bladeGeo.clone();
        edgeGeo.scale(1.03, 1.09, 0.72);
        const outlineGeo = bladeGeo.clone();
        outlineGeo.scale(1.06, 1.17, 0.5);
        const guardGeo = new THREE.SphereGeometry(0.12, 14, 10);
        guardGeo.scale(0.45, 1.15, 1);
        guardGeo.translate(0.15, 0.03, 0);
        const gripGeo = new THREE.CapsuleGeometry(0.052, 0.12, 4, 10);
        gripGeo.rotateZ(Math.PI / 2);
        gripGeo.translate(-0.06, 0, 0);
        const pommelGeo = new THREE.SphereGeometry(0.062, 10, 8);
        pommelGeo.translate(-0.16, 0, 0);
        const group = new THREE.Group();
        group.add(
          new THREE.Mesh(this.track(outlineGeo), this.playerMaskMat),
          new THREE.Mesh(this.track(edgeGeo), this.bladeEdgeMats[index]),
          new THREE.Mesh(this.track(bladeGeo), this.bladeMats[index]),
          new THREE.Mesh(this.track(gripGeo), this.bladeGuardMat),
          new THREE.Mesh(this.track(pommelGeo), this.bladeGuardMat),
          new THREE.Mesh(this.track(guardGeo), this.bladeGuardMat),
        );
        // 双刃左右对称：向身体两侧斜下外展约 30°、略朝镜头后侧（+z），刀尖不穿地且背面跑姿两把都清晰可见
        group.rotation.set(0.05, -0.45, -0.52);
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
      const board = new THREE.Mesh(this.gateBoardGeo, this.gateBoardMats.add);
      board.position.y = 1.34;
      board.renderOrder = 3;
      group.add(board);
      const glow = new THREE.Mesh(this.gateGlowGeo, this.gateGlowMats.add);
      glow.position.set(0, 1.34, -0.04);
      glow.renderOrder = 2;
      group.add(glow);
      const label = this.track(
        new LabelSprite(512, 176, 2.25, 0.77, 82, '#ffffff', '#10204c', 'rgba(150,230,255,0.95)'),
      );
      label.sprite.position.set(0, 0.86, 0.05);
      group.add(label.sprite);
      group.visible = false;
      this.root.add(group);
      this.gateSlots.push({ group, arch: board, plane: glow, label, active: false, passed: false, pulse: 0, tone: 'add' });
    }
  }

  private buildEnemyPool(): void {
    // 当前段 + 预载段最多各 2 列 → 4 个等级牌；6 留余量
    for (let i = 0; i < 6; i += 1) {
      const label = this.track(
        new LabelSprite(400, 144, 2.55, 0.92, 68, '#ffffff', '#3d0714', 'rgba(255,90,110,0.55)', NORMAL_BADGE_PLATE),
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
        spinY: 0,
        spinZ: 0,
        life: 0,
        trailTimer: 0,
      });
    }
  }

  private buildTrapPool(): void {
    // 每段最多 2 个陷阱，当前段 + 预载段共 4
    for (let i = 0; i < 4; i += 1) {
      const group = new THREE.Group();
      const base = new THREE.Mesh(this.geoTrapBase, this.trapBaseMat);
      group.add(base);
      const spikes = new THREE.Mesh(this.geoTrapSpikes, this.trapSpikeMat);
      group.add(spikes);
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
      const halo = new THREE.Sprite(this.gemHaloMat);
      halo.scale.set(2.0, 2.0, 1);
      halo.renderOrder = 4;
      group.add(halo);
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

      // ---- 弹簧台：亮蓝台面 + 3 组深色线圈弹簧（每组 4 圈）+ 3 个上箭头牌面 ----
      addBox(group, this.jumpPadDarkMat, 1.76, 0.1, 1.5, 0, 0.05, 0);
      for (const x of [-0.55, 0, 0.55]) {
        for (let ring = 0; ring < 4; ring += 1) {
          const coil = new THREE.Mesh(this.jumpCoilGeo, this.jumpPadDarkMat);
          coil.position.set(x, 0.13 + ring * 0.095, 0);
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

      // 贴地青色光环 + 柔光底晕：只提升弹簧台在路面上的可见性，不是平台
      const glowRing = new THREE.Mesh(this.jumpPadRingGeo, this.jumpPadGlowMat);
      glowRing.position.y = 0.025;
      glowRing.renderOrder = 2;
      group.add(glowRing);
      const glowPlane = new THREE.Mesh(this.jumpPadGlowPlaneGeo, this.jumpPadGlowPlaneMat);
      glowPlane.position.y = 0.02;
      glowPlane.renderOrder = 1;
      group.add(glowPlane);

      // ---- 空中宝石串：5 颗粉紫大宝石沿弹跳飞行弧线排列 ----
      const gems: JumpGemSlot[] = [];
      for (let g = 0; g < JUMP_GEM_COUNT; g += 1) {
        const gemGroup = new THREE.Group();
        const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
        outer.scale.set(0.86, 1.12, 0.86);
        const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
        inner.scale.set(0.86, 1.12, 0.86);
        gemGroup.add(outer, inner);
        const halo = new THREE.Sprite(this.gemHaloMat);
        halo.scale.set(1.8, 1.8, 1);
        halo.renderOrder = 4;
        gemGroup.add(halo);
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
    this.bossGroup.scale.setScalar(BOSS_SCALE);
    this.bossGroup.add(this.bossBody);

    // 巨型黑褐/炭黑角魔：厚重身躯 + 暗色装甲/尖刺 + 青色水晶拳套 + 发光核心
    const hideMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3a2622,
        emissive: 0x140b09,
        emissiveIntensity: 0.38,
        roughness: 0.52,
        metalness: 0.18,
        flatShading: true,
      }),
    );
    const armorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e1716,
        emissive: 0x0a0707,
        emissiveIntensity: 0.32,
        roughness: 0.4,
        metalness: 0.48,
        flatShading: true,
      }),
    );
    const armor2Mat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x2c221f,
        emissive: 0x100a09,
        emissiveIntensity: 0.3,
        roughness: 0.46,
        metalness: 0.36,
        flatShading: true,
      }),
    );
    const crystalMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x4fe9ff,
        emissive: 0x17b8ea,
        emissiveIntensity: 1.0,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        flatShading: true,
        vertexColors: true,
      }),
    );
    const coreMat = this.track(new THREE.MeshBasicMaterial({ color: 0xc8fbff }));
    coreMat.toneMapped = false;
    const glowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x35d8ff,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowMat.toneMapped = false;
    const gemMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xc06bff,
        emissive: 0x8a2be2,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        flatShading: true,
      }),
    );
    const hornMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.22,
        flatShading: true,
      }),
    );
    const teethMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf2ead8,
        emissive: 0x4a3a28,
        emissiveIntensity: 0.25,
        roughness: 0.4,
        metalness: 0.1,
        flatShading: true,
      }),
    );
    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: 0xc8fbff }));
    eyeMat.toneMapped = false;
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x4fe9ff,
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

    // 巨足 + 小腿装甲 + 前爪
    for (const side of [-1, 1]) {
      const leg = mesh(new THREE.DodecahedronGeometry(0.86, 0), hideMat, side * 0.95, 0.86, 0.12);
      leg.scale.set(1.0, 1.05, 1.12);
      addBossPart(leg);
      const shin = mesh(new THREE.DodecahedronGeometry(0.62, 0), armorMat, side * 0.92, 1.5, 0.22);
      shin.scale.set(1.05, 0.95, 1.0);
      addBossPart(shin);
      for (const offset of [-0.3, 0.3]) {
        const claw = mesh(new THREE.ConeGeometry(0.15, 0.46, 4), armor2Mat, side * 0.95 + offset, 0.32, 0.92);
        claw.rotation.x = Math.PI / 2 - 0.25;
        addBossPart(claw);
      }
    }

    // 下腹 + 庞大胸腔
    const belly = mesh(new THREE.DodecahedronGeometry(1.3, 0), hideMat, 0, 1.95, 0.1);
    belly.scale.set(1.32, 0.95, 1.0);
    addBossPart(belly);
    const chest = mesh(new THREE.DodecahedronGeometry(1.45, 0), hideMat, 0, 3.35, 0.05);
    chest.scale.set(1.4, 1.05, 1.0);
    addBossPart(chest);

    // 胸口/嘴部发光青色核心：暗色甲框 + 核心 + 光晕 + 锯齿牙环
    const chestPlate = mesh(new THREE.DodecahedronGeometry(0.85, 0), armor2Mat, 0, 3.55, 1.05);
    chestPlate.scale.set(1.05, 1.05, 0.42);
    addBossPart(chestPlate);
    const chestRim = mesh(new THREE.TorusGeometry(0.92, 0.17, 8, 24), armorMat, 0, 3.55, 1.38);
    addBossPart(chestRim);
    this.bossCore = addBossPart(mesh(new THREE.IcosahedronGeometry(0.52, 1), coreMat, 0, 3.55, 1.62));
    this.bossCoreGlow = addBossPart(mesh(new THREE.SphereGeometry(0.88, 16, 12), glowMat, 0, 3.55, 1.56));
    this.bossCoreGlow.renderOrder = 5;
    addBossPart(mesh(buildBossTeethGeometry(), teethMat, 0, 0, 0));

    // 巨大肩甲 + 尖刺
    for (const side of [-1, 1]) {
      const pauldron = mesh(new THREE.DodecahedronGeometry(0.98, 0), armorMat, side * 1.74, 3.96, 0.06);
      pauldron.scale.set(1.0, 0.84, 1.08);
      addBossPart(pauldron);
      const pauldronRim = mesh(new THREE.DodecahedronGeometry(0.66, 0), armor2Mat, side * 1.92, 4.36, 0.02);
      pauldronRim.scale.set(0.95, 0.7, 0.95);
      addBossPart(pauldronRim);
      const spikeA = mesh(new THREE.ConeGeometry(0.24, 0.86, 5), armor2Mat, side * 2.2, 4.72, -0.02);
      spikeA.rotation.z = side * -0.62;
      addBossPart(spikeA);
      const spikeB = mesh(new THREE.ConeGeometry(0.18, 0.6, 5), armor2Mat, side * 2.52, 4.28, -0.02);
      spikeB.rotation.z = side * -1.0;
      addBossPart(spikeB);
    }

    // 头部 + 发光眼缝 + 额头紫色宝石 + 深色白纹弯角
    const head = mesh(new THREE.DodecahedronGeometry(0.82, 0), hideMat, 0, 4.6, 0.35);
    head.scale.set(1.0, 0.95, 0.96);
    addBossPart(head);
    const brow = mesh(new THREE.BoxGeometry(1.15, 0.24, 0.34), armorMat, 0, 4.88, 0.95);
    brow.rotation.x = -0.12;
    addBossPart(brow);
    for (const side of [-1, 1]) {
      const eye = mesh(new THREE.BoxGeometry(0.36, 0.11, 0.1), eyeMat, side * 0.33, 4.7, 1.08);
      eye.rotation.z = side * 0.2;
      addBossPart(eye);
      addBossPart(mesh(buildBossHornGeometry(side), hornMat, 0, 0, 0));
    }
    const gem = mesh(new THREE.OctahedronGeometry(0.27, 0), gemMat, 0, 5.02, 1.0);
    gem.scale.set(0.85, 1.28, 0.55);
    addBossPart(gem);

    // 粗壮双臂 + 巨大发光青色水晶拳套
    let armLeft: THREE.Mesh | null = null;
    let armRight: THREE.Mesh | null = null;
    for (const side of [-1, 1]) {
      const upper = mesh(new THREE.DodecahedronGeometry(0.74, 0), hideMat, side * 2.04, 3.02, 0.28);
      upper.scale.set(0.92, 1.25, 0.95);
      addBossPart(upper);
      const forearm = mesh(new THREE.DodecahedronGeometry(0.64, 0), armorMat, side * 2.16, 2.2, 0.48);
      forearm.scale.set(0.95, 0.95, 1.0);
      addBossPart(forearm);
      const cuff = mesh(new THREE.TorusGeometry(0.62, 0.14, 8, 20), armor2Mat, side * 2.16, 1.98, 0.52);
      cuff.rotation.x = Math.PI / 2;
      addBossPart(cuff);
      const fist = mesh(buildBossFistGeometry(side), crystalMat, side * 2.2, BOSS_ARM_Y, 0.62);
      addBossPart(fist);
      if (side < 0) armLeft = fist;
      else armRight = fist;
    }
    this.bossArmL = armLeft ?? this.bossCore;
    this.bossArmR = armRight ?? this.bossCore;

    // 背部尖刺
    for (const [x, y, z, rz] of [
      [0, 4.72, -0.35, 0],
      [-0.5, 4.4, -0.55, -0.4],
      [0.5, 4.4, -0.55, 0.4],
    ] as const) {
      const spike = mesh(new THREE.ConeGeometry(0.2, 0.72, 5), armor2Mat, x, y, z);
      spike.rotation.z = rz;
      spike.rotation.x = -0.35;
      addBossPart(spike);
    }

    this.bossRingA = new THREE.Mesh(this.track(new THREE.TorusGeometry(3.0, 0.09, 8, 40)), ringMat);
    this.bossRingA.position.set(0, 3.0, -0.5);
    this.bossGroup.add(this.bossRingA);
    this.bossRingB = new THREE.Mesh(this.track(new THREE.TorusGeometry(2.55, 0.07, 8, 36)), ringMat);
    this.bossRingB.position.set(0, 0.2, 0);
    this.bossRingB.rotation.x = Math.PI / 2;
    this.bossGroup.add(this.bossRingB);

    this.bossShadow = new THREE.Mesh(this.geoDisc, this.shadowMat);
    this.bossShadow.position.set(0, 0.04, 0);
    // 局部 3.2 经 BOSS_SCALE 后世界尺寸约 4.54，与放大后的肩宽/拳距匹配
    this.bossShadow.scale.set(3.2, 1, 3.2);
    this.bossGroup.add(this.bossShadow);

    // 名称牌补偿 group 缩放：世界尺寸略缩小为 BOSS_LABEL_W×BOSS_LABEL_H，世界高度固定在 BOSS_LABEL_Y
    this.bossLabel.sprite.position.set(0, BOSS_LABEL_Y / BOSS_SCALE, 0.25);
    this.bossLabel.sprite.scale.set(BOSS_LABEL_W / BOSS_SCALE, BOSS_LABEL_H / BOSS_SCALE, 1);
    this.bossGroup.add(this.bossLabel.sprite);
  }

  private buildFinishPool(): void {
    // 普通小关终点组：当前段 + 预载段各 1 个槽位
    const rampGeo = this.track(createFinishRampGeometry());
    const rampMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.46,
        metalness: 0.05,
      }),
    );
    const checkerTex = this.track(createCheckeredTexture());
    const checkerGeo = this.track(new THREE.PlaneGeometry(7.8, 4.0));
    checkerGeo.rotateX(-Math.PI / 2);
    const checkerMat = this.track(new THREE.MeshBasicMaterial({ map: checkerTex }));
    checkerMat.toneMapped = false;

    const labelTex = this.track(createFinishLabelTexture());
    const labelMat = this.track(
      new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    labelMat.toneMapped = false;
    const labelGeos: THREE.PlaneGeometry[] = [];
    for (let i = 0; i < FINISH_STEPS; i += 1) {
      const geo = new THREE.PlaneGeometry(1.9, 0.56);
      geo.rotateX(-Math.PI / 2);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let v = 0; v < uv.count; v += 1) {
        uv.setY(v, (FINISH_STEPS - 1 - i + uv.getY(v)) / FINISH_STEPS);
      }
      uv.needsUpdate = true;
      labelGeos.push(this.track(geo));
    }

    const dragonBodyGeo = this.track(createDragonBodyGeometry());
    const dragonWingGeo = this.track(createDragonWingGeometry());
    const dragonMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.4,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
    );

    for (let i = 0; i < 2; i += 1) {
      const group = new THREE.Group();
      group.visible = false;
      this.root.add(group);

      const checker = new THREE.Mesh(checkerGeo, checkerMat);
      checker.position.set(0, 0.035, FINISH_CHECKER_Z);
      group.add(checker);

      const ramp = new THREE.Mesh(rampGeo, rampMat);
      group.add(ramp);

      for (let s = 0; s < FINISH_STEPS; s += 1) {
        const label = new THREE.Mesh(labelGeos[s], labelMat);
        label.position.set(0, (s + 1) * FINISH_STEP_RISE + 0.02, FINISH_RAMP_START - (s + 0.5) * FINISH_UP_STEP_DEPTH);
        label.renderOrder = 1;
        group.add(label);
      }

      const gems: THREE.Group[] = [];
      FINISH_GEM_LOCAL_Z.forEach((localZ) => {
        const gem = new THREE.Group();
        const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
        outer.scale.set(0.58, 0.82, 0.58);
        const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
        inner.scale.set(0.58, 0.82, 0.58);
        gem.add(outer, inner);
        gem.position.set(0, finishStepTop(localZ) + 1.02, localZ);
        group.add(gem);
        gems.push(gem);
      });

      const dragon = new THREE.Group();
      dragon.position.set(0, FINISH_DRAGON_Y, FINISH_DRAGON_Z);
      group.add(dragon);
      dragon.add(new THREE.Mesh(dragonBodyGeo, dragonMat));
      const wingL = new THREE.Group();
      wingL.position.set(-0.3, 1.36, 0.12);
      wingL.rotation.set(0, -0.35, -0.22);
      const wingLMesh = new THREE.Mesh(dragonWingGeo, dragonMat);
      wingLMesh.scale.x = -1;
      wingL.add(wingLMesh);
      dragon.add(wingL);
      const wingR = new THREE.Group();
      wingR.position.set(0.3, 1.36, 0.12);
      wingR.rotation.set(0, 0.35, 0.22);
      wingR.add(new THREE.Mesh(dragonWingGeo, dragonMat));
      dragon.add(wingR);

      this.finishSlots.push({ group, dragon, wingL, wingR, gems, active: false, phase: 0 });
    }
  }

  /* ---------------------------- 绘制天空 / 路面 ---------------------------- */

  private drawSky(theme: ThemeDef): void {
    const c = this.skyCanvas.getContext('2d');
    if (!c) return;
    const w = 512;
    const h = 512;
    const grad = c.createLinearGradient(0, 0, 0, h);
    if (theme.id === 'skyport') {
      grad.addColorStop(0, '#1a7dff');
      grad.addColorStop(0.34, '#3aa8ff');
      grad.addColorStop(0.58, '#86dcff');
      grad.addColorStop(0.78, '#d6f6ff');
      grad.addColorStop(1, '#b8eeff');
    } else if (theme.id === 'sunset') {
      grad.addColorStop(0, '#ff565f');
      grad.addColorStop(0.3, '#ff7458');
      grad.addColorStop(0.52, '#ff9f66');
      grad.addColorStop(0.72, '#ffc98a');
      grad.addColorStop(0.88, '#ffe4b8');
      grad.addColorStop(1, '#ffc98e');
    } else {
      grad.addColorStop(0, '#179ed2');
      grad.addColorStop(0.32, '#3fd2e0');
      grad.addColorStop(0.56, '#8ff4e8');
      grad.addColorStop(0.76, '#d8fff8');
      grad.addColorStop(1, '#b0f4e6');
    }
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);

    const drawGlow = (x: number, y: number, radius: number, color: string, alpha: number): void => {
      const g = c.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(0.35, color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    const drawSun = (x: number, y: number, r: number, glowColor: string, coreColor: string): void => {
      drawGlow(x, y, r * 4.4, glowColor, 0.32);
      drawGlow(x, y, r * 2.4, glowColor, 0.55);
      c.fillStyle = coreColor;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath();
      c.arc(x - r * 0.16, y - r * 0.16, r * 0.62, 0, Math.PI * 2);
      c.fill();
    };
    const drawCloud = (x: number, y: number, rx: number, ry: number, alpha: number, body: string, shade: string): void => {
      c.save();
      c.globalAlpha = alpha;
      // 底部阴影层
      c.fillStyle = shade;
      c.beginPath();
      c.ellipse(x, y + ry * 0.42, rx * 1.02, ry * 0.62, 0, 0, Math.PI * 2);
      c.fill();
      // 主体多瓣
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(x - rx * 0.58, y + ry * 0.12, rx * 0.52, ry * 0.7, 0, 0, Math.PI * 2);
      c.ellipse(x + rx * 0.58, y + ry * 0.16, rx * 0.48, ry * 0.62, 0, 0, Math.PI * 2);
      c.ellipse(x - rx * 0.14, y - ry * 0.26, rx * 0.46, ry * 0.86, 0, 0, Math.PI * 2);
      c.ellipse(x + rx * 0.2, y - ry * 0.1, rx * 0.4, ry * 0.76, 0, 0, Math.PI * 2);
      c.ellipse(x, y + ry * 0.16, rx * 0.76, ry * 0.66, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    const drawStar = (x: number, y: number, r: number, alpha: number): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = '#fff8d8';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    if (theme.id === 'skyport') {
      drawSun(392, 108, 44, 'rgba(255,232,140,0.9)', '#fff6c8');
      drawCloud(84, 178, 74, 24, 0.92, '#ffffff', '#cfeaff');
      drawCloud(196, 138, 46, 15, 0.78, '#fffdf4', '#cfeaff');
      drawCloud(448, 228, 62, 20, 0.86, '#ffffff', '#cfeaff');
      drawCloud(292, 250, 52, 15, 0.6, '#f4fcff', '#cfeaff');
      drawCloud(40, 300, 60, 16, 0.5, '#f4fcff', '#cfeaff');
    } else if (theme.id === 'sunset') {
      drawSun(358, 322, 58, 'rgba(255,190,110,0.9)', '#fff4c2');
      // 星点
      for (let i = 0; i < 16; i += 1) {
        const x = (i * 97 + 31) % w;
        const y = 24 + ((i * 53 + 7) % 180);
        drawStar(x, y, 1.0 + (i % 3) * 0.5, 0.55 + (i % 4) * 0.1);
      }
      // 月牙
      c.save();
      c.globalAlpha = 0.9;
      c.fillStyle = '#fff2c8';
      c.beginPath();
      c.arc(424, 96, 24, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,116,88,1)';
      c.beginPath();
      c.arc(436, 86, 22, 0, Math.PI * 2);
      c.fill();
      c.restore();
      drawCloud(100, 168, 84, 20, 0.7, '#fff1dc', '#ffb48a');
      drawCloud(298, 208, 68, 16, 0.62, '#ffe2c8', '#ffa87a');
      drawCloud(456, 156, 56, 14, 0.62, '#fff1dc', '#ffb48a');
      drawCloud(176, 276, 94, 16, 0.42, '#ffe8d0', '#ffb48a');
      drawCloud(360, 250, 58, 13, 0.36, '#ffe8d0', '#ffb48a');
    } else {
      for (let i = 0; i < 18; i += 1) {
        const x = (i * 113 + 47) % w;
        const y = 20 + ((i * 67 + 13) % 170);
        drawStar(x, y, 0.9 + (i % 3) * 0.45, 0.4 + (i % 3) * 0.12);
      }
      drawSun(398, 98, 44, 'rgba(210,255,235,0.9)', '#f2ffe0');
      drawCloud(86, 176, 72, 22, 0.88, '#ffffff', '#c8f4ea');
      drawCloud(214, 136, 46, 14, 0.7, '#f4fffc', '#c8f4ea');
      drawCloud(448, 232, 60, 18, 0.8, '#ffffff', '#c8f4ea');
      drawCloud(286, 262, 54, 15, 0.52, '#f4fffc', '#c8f4ea');
      drawCloud(36, 306, 56, 15, 0.42, '#f4fffc', '#c8f4ea');
    }

    // 地平线附近的一层柔光，让远景和天空衔接得更自然
    const horizonColor = theme.id === 'skyport' ? 'rgba(214,246,255,0)' : theme.id === 'sunset' ? 'rgba(255,201,138,0)' : 'rgba(216,255,248,0)';
    const horizonSolid = theme.id === 'skyport' ? 'rgba(214,246,255,0.5)' : theme.id === 'sunset' ? 'rgba(255,201,138,0.5)' : 'rgba(216,255,248,0.5)';
    const haze = c.createLinearGradient(0, 300, 0, 440);
    haze.addColorStop(0, horizonColor);
    haze.addColorStop(1, horizonSolid);
    c.fillStyle = haze;
    c.fillRect(0, 300, w, 140);
  }

  private drawRoad(theme: ThemeDef): void {
    const c = this.roadCanvas.getContext('2d');
    if (!c) return;
    const w = 256;
    const h = 512;
    c.clearRect(0, 0, w, h);

    const laneLine = theme.id === 'skyport' ? '#4cc4f0' : theme.id === 'sunset' ? '#ff9a52' : '#5fd8c2';
    const arrowColor = theme.id === 'skyport' ? '#1b95e8' : theme.id === 'sunset' ? '#ff5a32' : '#1fb09a';
    const edgeColor = theme.id === 'skyport' ? '#1fb8ff' : theme.id === 'sunset' ? '#ff5f3a' : '#2fc9b0';

    // ---- 路肩 / 路缘底 ----
    if (theme.id === 'skyport') {
      c.fillStyle = '#8fdcff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      for (let y = 0; y < h; y += 64) {
        c.fillRect(0, y, 18, 3);
        c.fillRect(w - 18, y, 18, 3);
      }
      c.fillStyle = 'rgba(80,190,235,0.35)';
      for (let y = 32; y < h; y += 64) {
        c.fillRect(0, y, 18, 2);
        c.fillRect(w - 18, y, 18, 2);
      }
    } else if (theme.id === 'sunset') {
      c.fillStyle = '#e07a48';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#b85a34';
      for (let y = 0; y < h; y += 64) {
        c.fillRect(0, y, 18, 3);
        c.fillRect(w - 18, y, 18, 3);
      }
      c.fillStyle = 'rgba(255,200,140,0.4)';
      for (let y = 30; y < h; y += 64) {
        c.fillRect(0, y, 18, 2);
        c.fillRect(w - 18, y, 18, 2);
      }
    } else {
      c.fillStyle = '#8fe6d8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#5fc9b8';
      for (let y = 0; y < h; y += 64) {
        c.fillRect(0, y, 18, 3);
        c.fillRect(w - 18, y, 18, 3);
      }
      c.fillStyle = 'rgba(230,255,250,0.45)';
      for (let y = 30; y < h; y += 64) {
        c.fillRect(0, y, 18, 2);
        c.fillRect(w - 18, y, 18, 2);
      }
    }

    // ---- 路面主体 ----
    if (theme.id === 'skyport') {
      // 白蓝玻璃感：浅色瓷砖 + 冷色格线 + 车道微差
      c.fillStyle = '#f4fbff';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(190,235,255,0.22)';
      c.fillRect(18, 0, 75, h);
      c.fillRect(163, 0, 75, h);
      c.fillStyle = 'rgba(110,195,235,0.26)';
      for (let x = 18; x <= 238; x += 36.67) c.fillRect(Math.round(x), 0, 2, h);
      for (let y = 0; y < h; y += 64) c.fillRect(18, y, w - 36, 2);
      c.fillStyle = 'rgba(255,255,255,0.16)';
      for (let y = 0; y < h; y += 128) c.fillRect(22, y + 34, w - 44, 10);
      c.fillStyle = 'rgba(127,212,245,0.55)';
      c.fillRect(18, 0, 5, h);
      c.fillRect(w - 23, 0, 5, h);
    } else if (theme.id === 'sunset') {
      // 奶油木板：横向板缝 + 细木纹 + 钉子
      c.fillStyle = '#fff1d4';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(255,255,255,0.3)';
      for (let y = 2; y < h; y += 64) c.fillRect(18, y, w - 36, 8);
      c.fillStyle = '#e3b781';
      for (let y = 0; y < h; y += 64) c.fillRect(18, y, w - 36, 3);
      c.fillStyle = 'rgba(205,145,85,0.14)';
      for (let x = 34; x < w - 20; x += 29) c.fillRect(x, 0, 2, h);
      c.fillStyle = '#c98a5a';
      for (let y = 12; y < h; y += 64) {
        for (const x of [27, 229]) {
          c.beginPath();
          c.arc(x, y, 2.4, 0, Math.PI * 2);
          c.fill();
        }
      }
    } else {
      // 奶白/浅青木板：横向板缝 + 细纹 + 微光
      c.fillStyle = '#f2fffc';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let y = 2; y < h; y += 64) c.fillRect(18, y, w - 36, 8);
      c.fillStyle = '#c4ece4';
      for (let y = 0; y < h; y += 64) c.fillRect(18, y, w - 36, 3);
      c.fillStyle = 'rgba(150,220,205,0.16)';
      for (let x = 36; x < w - 20; x += 31) c.fillRect(x, 0, 2, h);
      c.fillStyle = 'rgba(95,216,194,0.45)';
      for (let y = 0; y < h; y += 128) c.fillRect(22, y + 96, w - 44, 6);
    }

    // ---- 车道虚线：每 128px 一段，512 正好 4 段，首尾无缝 ----
    for (const x of [93, 163]) {
      for (let y = 0; y < h; y += 128) {
        c.globalAlpha = 0.92;
        c.fillStyle = laneLine;
        c.fillRect(x - 2.5, y, 5, 80);
        c.globalAlpha = 0.5;
        c.fillStyle = '#ffffff';
        c.fillRect(x - 0.8, y + 4, 1.6, 72);
      }
    }
    c.globalAlpha = 1;

    // ---- 每条道上的双箭头，指向远方 ----
    c.strokeStyle = arrowColor;
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const x of [58, 128, 198]) {
      for (const y of [128, 384]) {
        c.globalAlpha = 0.82;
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

    // ---- 路缘亮线 ----
    c.fillStyle = edgeColor;
    c.fillRect(7, 0, 6, h);
    c.fillRect(w - 13, 0, 6, h);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(9, 0, 2, h);
    c.fillRect(w - 11, 0, 2, h);
  }

  /** 海面 / 潟湖 / 沙地地面纹理（256 可平铺，随赛道滚动） */
  private drawGround(theme: ThemeDef): void {
    const c = this.groundCanvas.getContext('2d');
    if (!c) return;
    const w = 256;
    const h = 256;
    c.clearRect(0, 0, w, h);

    if (theme.id === 'skyport') {
      c.fillStyle = '#63cdf2';
      c.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row += 1) {
        const baseY = 16 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        for (const [stroke, lw, off, alpha] of [
          ['#4ab8e6', 5, 6, 0.55],
          ['#a8ecff', 5, 0, 0.7],
        ] as const) {
          c.save();
          c.globalAlpha = alpha;
          c.strokeStyle = stroke;
          c.lineWidth = lw;
          c.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + off + Math.sin((x / w) * Math.PI * 8 + phase) * 4;
            if (x === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
          c.restore();
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 22; i += 1) {
        const x = (i * 73 + 19) % w;
        const y = (i * 41 + 9) % h;
        c.beginPath();
        c.arc(x, y, 1.4 + (i % 3) * 0.6, 0, Math.PI * 2);
        c.fill();
      }
    } else if (theme.id === 'sunset') {
      c.fillStyle = '#e88a52';
      c.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row += 1) {
        const baseY = 14 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        for (const [stroke, lw, off, alpha] of [
          ['#c8643a', 5, 6, 0.5],
          ['#ffd08a', 5, 0, 0.72],
        ] as const) {
          c.save();
          c.globalAlpha = alpha;
          c.strokeStyle = stroke;
          c.lineWidth = lw;
          c.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + off + Math.sin((x / w) * Math.PI * 8 + phase) * 4;
            if (x === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
          c.restore();
        }
      }
      c.fillStyle = 'rgba(255,236,180,0.8)';
      for (let i = 0; i < 18; i += 1) {
        const x = (i * 79 + 23) % w;
        const y = (i * 47 + 11) % h;
        c.beginPath();
        c.arc(x, y, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      // 潟湖：青绿水面 + 焦散波纹
      c.fillStyle = '#2ec9b8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(20,150,145,0.4)';
      for (let row = 0; row < 4; row += 1) {
        c.beginPath();
        c.ellipse((row * 83 + 30) % w, (row * 71 + 24) % h, 34, 16, 0.4, 0, Math.PI * 2);
        c.fill();
      }
      for (let row = 0; row < 8; row += 1) {
        const baseY = 14 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        for (const [stroke, lw, off, alpha] of [
          ['#1fa89e', 4, 7, 0.5],
          ['#9ff8ea', 4, 0, 0.68],
        ] as const) {
          c.save();
          c.globalAlpha = alpha;
          c.strokeStyle = stroke;
          c.lineWidth = lw;
          c.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + off + Math.sin((x / w) * Math.PI * 8 + phase) * 5;
            if (x === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
          c.restore();
        }
      }
      // 焦散亮斑
      c.strokeStyle = 'rgba(232,255,250,0.5)';
      c.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const cx = (i * 97 + 24) % w;
        const cy = (i * 59 + 40) % h;
        c.beginPath();
        c.ellipse(cx, cy, 18, 9, (i % 4) * 0.7, 0, Math.PI * 2);
        c.stroke();
      }
    }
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
    this.resetBossCombat();
  }

  /** 复位 Boss 蓄力/反击与玩家前冲计时（restoreBoss / clearTrack / releaseBindings 共用） */
  private resetBossCombat(): void {
    this.bossLabelForcedHidden = false;
    this.bossCharging = false;
    this.bossChargeTime = 0;
    this.bossChargeFxTimer = 0;
    this.bossCounterTime = -1;
    this.bossStrikeTimer = 0;
    this.bossLunge = 0;
    this.bossStrikeTrailTimer = 0;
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
      pylon.group.position.z = pylon.z;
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
          // 玩家穿过门后立即隐藏门板与标签，避免大面板挡在相机与角色之间
          if (z > 0.6) {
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
            slot.arch.scale.set(1 + pop, 1 + pop, 1 + pop);
            slot.plane.scale.setScalar(1 + pop * 1.6);
            slot.arch.rotation.y = slot.pulse * 0.6;
          } else {
            const wobble = Math.sin(time * 4.2 + lane * 1.7 + row.absD);
            slot.arch.scale.set(1 + wobble * 0.025, 1 + wobble * 0.025, 1);
            slot.plane.scale.set(1 + wobble * 0.05, 1 + Math.sin(time * 5.2 + lane) * 0.04, 1);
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
            const squeeze = Math.sin(time * 4.6 + slot.phase);
            const hop = Math.max(0, Math.sin(time * 2.35 + slot.phase * 1.4));
            const y = 0.04 + Math.sin(time * 5 + slot.phase) * 0.03 + hop * 0.055;
            slot.group.visible = true;
            slot.group.position.set(slot.baseX, y, z + slot.baseZOffset);
            const sy = 1 + squeeze * 0.03 + hop * 0.03;
            const sxz = 1 - squeeze * 0.018 - hop * 0.016;
            slot.group.scale.set(slot.baseScale * sxz, slot.baseScale * sy, slot.baseScale * sxz);
            slot.group.rotation.y = Math.sin(time * 3.1 + slot.phase) * 0.24;
            slot.group.rotation.z =
              Math.sin(time * 4.3 + slot.phase) * 0.085 + Math.sin(time * 2.1 + slot.phase * 0.7) * 0.025;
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
              this.spawnFlash(x, gy, gz, 0xffffff, 0.55, 1.75, 0.18, true);
              this.spawnFlash(x, gy, gz, 0xd7b3ff, 0.45, 1.35, 0.16);
              this.burst(x, gy, gz, 0xff4fd0, 7, 3.6, 0.36, 0.18, 2);
              this.burst(x, gy, gz, 0xc9a8ff, 6, 3.2, 0.36, 0.16, 2);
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
      const p = slot.group.position;
      p.x += slot.vx * dt;
      p.y += slot.vy * dt;
      p.z += slot.vz * dt;
      slot.vy -= ENEMY_KNOCK_GRAVITY * dt;
      slot.group.rotation.x += slot.spinX * dt;
      slot.group.rotation.y += slot.spinY * dt;
      slot.group.rotation.z += slot.spinZ * dt;

      // 起跳拉伸后保持完整体型滞空；最后 0.32s 快速缩小到 0
      const shrinkStart = Math.max(0, slot.life - 0.32);
      if (slot.timer < shrinkStart) {
        const stretch = 1 + 0.13 * Math.sin(Math.min(1, slot.timer / 0.24) * Math.PI);
        const sxz = slot.baseScale / Math.sqrt(stretch);
        slot.group.scale.set(sxz, slot.baseScale * stretch, sxz);
      } else {
        const k = clamp((slot.timer - shrinkStart) / 0.32, 0, 1);
        const s = Math.max(0.001, slot.baseScale * (1 - k * k * k));
        slot.group.scale.setScalar(s);
      }

      // 滞空星屑拖尾：低重力短 life 小白/金/青粒子
      slot.trailTimer -= dt;
      if (slot.trailTimer <= 0 && slot.timer < shrinkStart) {
        slot.trailTimer += 0.07;
        const color = Math.random() < 0.5 ? 0xffffff : Math.random() < 0.6 ? 0xffe9a8 : 0x9ff7ff;
        this.emitParticle(
          p.x + (Math.random() - 0.5) * 0.28,
          p.y + 0.7 + Math.random() * 0.5,
          p.z + (Math.random() - 0.5) * 0.22,
          (Math.random() - 0.5) * 0.6,
          0.2 + Math.random() * 0.6,
          0.2 + Math.random() * 0.3,
          0.26 + Math.random() * 0.16,
          0.08 + Math.random() * 0.06,
          color,
          1.5,
          0.6,
        );
      }

      if (slot.timer >= slot.life || p.y < -0.8) {
        slot.active = false;
        slot.dying = false;
        slot.timer = 0;
        slot.vx = 0;
        slot.vy = 0;
        slot.vz = 0;
        slot.spinX = 0;
        slot.spinY = 0;
        slot.spinZ = 0;
        slot.life = 0;
        slot.trailTimer = 0;
        slot.group.scale.setScalar(slot.baseScale);
        slot.group.rotation.set(0, 0, 0);
        slot.group.position.set(slot.baseX, 0.04, 0);
        slot.group.visible = false;
      }
    }
  }

  private updateFinish(time: number, absProgress: number): void {
    for (const bindings of [this.currentBindings, this.preloadedBindings]) {
      if (!bindings || !bindings.finish) continue;
      const finish = bindings.finish;
      const slot = finish.slot;
      if (!slot.active) continue;
      const z = absProgress - finish.absD;
      if (z > 38 || z < -190) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(0, 0, z);
      const t = time + slot.phase;
      slot.dragon.position.set(0, FINISH_DRAGON_Y + Math.sin(t * 1.8) * 0.12, FINISH_DRAGON_Z);
      slot.dragon.rotation.y = Math.sin(t * 0.9) * 0.08;
      const flap = 0.22 + Math.sin(t * 2.6) * 0.16;
      slot.wingR.rotation.z = flap;
      slot.wingL.rotation.z = -flap;
      for (let i = 0; i < slot.gems.length; i += 1) {
        slot.gems[i].rotation.y = t * 1.4 + i * 0.7;
      }
    }
  }

  /** 玩家在终点彩虹阶梯上的视觉抬升高度（只影响外观，不改判定/进度） */
  private finishRampLift(progress: number): number {
    if (this.currentIsBoss || !this.currentBindings?.finish) return 0;
    const localZ = this.currentLength - progress;
    if (localZ > FINISH_RAMP_START || localZ <= FINISH_RAMP_END) return 0;
    return finishStepTop(localZ);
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

    // 蓄力进度 0→1，期间持续生成脚下蓄力环与汇聚粒子
    let charge = 0;
    if (this.bossCharging) {
      this.bossChargeTime += dt;
      const ct = clamp(this.bossChargeTime / 0.34, 0, 1);
      charge = 1 - (1 - ct) * (1 - ct);
      this.bossChargeFxTimer -= dt;
      while (this.bossChargeFxTimer <= 0) {
        this.bossChargeFxTimer += 0.11;
        const coreZ = z + 1.6 * BOSS_SCALE;
        this.spawnRing(0, 0.12, z + 1.2, 0xff6a4a, 0.8, 3.4 + charge * 1.8, 0.3);
        this.spawnRing(0, 0.12, z + 1.2, 0x5fe8ff, 0.6, 2.6 + charge * 1.2, 0.26);
        for (let n = 0; n < 4; n += 1) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 1.6 + Math.random() * 1.4;
          const px = Math.cos(angle) * radius;
          const pz = z + 1.2 + Math.sin(angle) * radius * 0.8;
          this.emitParticle(
            px,
            0.2 + Math.random() * 0.5,
            pz,
            -px * 1.2,
            2.4 + Math.random() * 2.2,
            (coreZ - pz) * 0.7,
            0.32 + Math.random() * 0.12,
            0.1 + Math.random() * 0.07,
            n % 2 === 0 ? 0xff7a4a : 0x5fe8ff,
            0.4,
            0.7,
          );
        }
      }
    }

    // 反击 slam 曲线：0.16s 前冲，保持到 0.46s，再用 0.42s 回弹
    let slam = 0;
    if (this.bossCounterTime >= 0) {
      this.bossCounterTime += dt;
      const t = this.bossCounterTime;
      const inT = clamp(t / 0.16, 0, 1);
      const outT = clamp((t - 0.46) / 0.42, 0, 1);
      const easeOut = 1 - (1 - inT) * (1 - inT);
      const easeBack = outT * outT * (3 - 2 * outT);
      slam = easeOut * (1 - easeBack);
      if (t >= 0.95) {
        this.bossCounterTime = -1;
        slam = 0;
      }
    }

    const chargePulse = charge * (1 + Math.sin(time * 18) * 0.22);
    this.bossBody.position.set(
      0,
      Math.sin(time * 2) * 0.12 + charge * 0.22 - slam * 0.16,
      -recoil * 0.5 - charge * 0.55 + slam * 1.35,
    );
    this.bossBody.rotation.set(
      -0.3 * charge + 0.4 * slam - recoil * 0.18,
      Math.sin(time * 1.2) * 0.055,
      Math.sin(time * 1.6) * 0.035 + recoil * 0.06,
    );
    this.bossBody.scale.setScalar(1 + charge * 0.04);
    // 蓄力：双臂外展上抬；反击：双拳向前下方砸出
    const armBaseY = BOSS_ARM_Y + Math.sin(time * 2.1) * 0.14;
    const armLift = charge * 0.95 - slam * 0.85;
    const armX = 2.2 + charge * 0.55 - slam * 0.4;
    const armZ = 0.62 + charge * 0.12 + slam * 1.75;
    this.bossArmL.position.set(-armX, armBaseY + armLift, armZ);
    this.bossArmR.position.set(armX, BOSS_ARM_Y - Math.sin(time * 2.1) * 0.14 + armLift, armZ);
    const coreBoost = chargePulse + slam * 1.35;
    this.bossCore.scale.setScalar(1 + Math.sin(time * 9) * 0.06 + recoil * 0.35 + coreBoost * 0.55);
    this.bossCoreGlow.scale.setScalar(1 + Math.sin(time * 7) * 0.1 + recoil * 0.85 + coreBoost * 1.25);
    this.bossRingA.rotation.z = time * (0.8 + charge * 5 + slam * 2);
    this.bossRingB.scale.setScalar(1 + Math.sin(time * 3) * 0.03 + charge * 0.28 + slam * 0.65);
    this.bossShadow.visible = true;
    this.bossLabel.sprite.visible = !this.bossLabelForcedHidden;
    if (!this.bossLabelForcedHidden) this.bossLabel.setOpacity(this.labelFade(z + 0.2));
  }

  private triggerSlash(duration = 0.36): void {
    this.slashDuration = duration;
    this.slashTimer = duration;
    this.slashDir = this.slashCount % 2 === 0 ? 1 : -1;
    this.slashCount += 1;
  }

  private updatePlayer(dt: number, time: number, frame: WorldFrame): void {
    const lift = this.finishRampLift(frame.progress);
    const targetX = LANE_X[clampLane(frame.targetLane)];
    const prevX = this.playerX;
    this.playerX = damp(this.playerX, targetX, 15, dt);
    const lateralVel = dt > 0 ? (this.playerX - prevX) / dt : 0;
    // Boss 斩击前冲位移：只在 onBossHit 后 0.42s 内生效（连续命中会刷新保持前冲），正常跑关恒为 0
    let lunge = 0;
    if (this.playerDead) {
      this.bossStrikeTimer = 0;
      this.bossLunge = 0;
    } else if (this.bossStrikeTimer > 0) {
      this.bossStrikeTimer = Math.max(0, this.bossStrikeTimer - dt);
      const tail = this.bossStrikeTimer < 0.18 ? this.bossStrikeTimer / 0.18 : 1;
      this.bossLunge = damp(this.bossLunge, this.bossStrikePeak * tail, 16, dt);
      lunge = this.bossLunge;
    } else {
      this.bossLunge = damp(this.bossLunge, 0, 12, dt);
      if (this.bossLunge < 0.01) this.bossLunge = 0;
      lunge = this.bossLunge;
    }
    this.playerRoot.position.x = this.playerX;
    this.playerRoot.position.z = -lunge;
    this.playerShadow.position.x = this.playerX;
    this.playerShadow.position.z = -lunge;

    if (this.playerDead) {
      this.deathTimer += dt;
      this.chainTimer = 0;
      this.slashTimer = 0;
      this.bossStrikeTimer = 0;
      this.bossStrikeTrailTimer = 0;
      if (this.deathFromBoss) {
        this.updateBossKnockDeath(dt, time, lift);
        return;
      }
      this.armSpread = damp(this.armSpread, 0, 10, dt);
      // 侧倒姿态：压低重心、双腿微屈、双臂略张开，保证靴子/披风/刀尖不穿地
      this.playerRig.rotation.z = damp(this.playerRig.rotation.z, 0.82, 9, dt);
      this.playerRig.rotation.x = damp(this.playerRig.rotation.x, -0.35, 9, dt);
      this.playerRig.rotation.y = damp(this.playerRig.rotation.y, 0, 9, dt);
      this.playerRig.position.y = damp(this.playerRig.position.y, 0.03, 9, dt);
      this.playerRig.position.z = damp(this.playerRig.position.z, 0, 9, dt);
      this.legL.rotation.x = damp(this.legL.rotation.x, 0.8, 10, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, 0.5, 10, dt);
      this.armL.rotation.x = damp(this.armL.rotation.x, -0.22, 9, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, -0.22, 9, dt);
      this.armL.rotation.z = damp(this.armL.rotation.z, -0.55, 9, dt);
      this.armR.rotation.z = damp(this.armR.rotation.z, 0.55, 9, dt);
      this.capeGroup.rotation.x = damp(this.capeGroup.rotation.x, -0.78, 8, dt);
      this.scarfL.rotation.x = damp(this.scarfL.rotation.x, -0.82, 8, dt);
      this.scarfR.rotation.x = damp(this.scarfR.rotation.x, -0.82, 8, dt);
      this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
      this.playerShadowMat.opacity = 0.26;
      this.playerRoot.position.y = lift;
      this.playerShadow.position.y = 0.03 + lift;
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
      const armBase = 0.34 + this.armSpread;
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
        hand.pivot.rotation.y = handSide * this.armSpread * 0.42;
        hand.pivot.rotation.z = -handSide * this.armSpread * 0.55;
      }
      this.capeGroup.rotation.x = -(0.6 + punch * 0.6 + Math.sin(time * 14) * 0.14);
      this.capeGroup.rotation.z = side * 0.34 * punch + Math.sin(time * 12) * 0.07;
      this.scarfL.rotation.x = -(0.64 + punch * 0.5 + Math.sin(time * 14) * 0.18);
      this.scarfR.rotation.x = -(0.64 + punch * 0.5 + Math.sin(time * 14 + 1.3) * 0.18);
      this.scarfL.rotation.z = -(0.42 + punch * 0.3);
      this.scarfR.rotation.z = 0.42 + punch * 0.3;
      this.playerShadow.scale.set(PLAYER_SHADOW_SCALE + punch * 0.1, 1, PLAYER_SHADOW_SCALE + punch * 0.1);
      this.playerShadowMat.opacity = 0.26;
      this.playerRoot.position.y = lift;
      this.playerShadow.position.y = 0.03 + lift;
      this.playerLabel.sprite.position.y = PLAYER_LABEL_Y + punch * 0.12;
      return;
    }

    if (this.jumpTimer > 0) {
      // 弹跳飞行：抛物线弧线升空到 3.2m 再落回地面，全程无平台
      const t = clamp(1 - this.jumpTimer / Math.max(0.01, this.jumpDuration), 0, 1);
      const height = jumpHeightAt(t);
      const hNorm = clamp(height / JUMP_HEIGHT, 0, 1);
      this.playerRoot.position.y = height + lift;
      this.playerShadow.position.y = 0.03 + lift;
      const shadowScale = PLAYER_SHADOW_SCALE * (1 - 0.45 * hNorm);
      this.playerShadow.scale.set(shadowScale, 1, shadowScale);
      this.playerShadowMat.opacity = 0.26 * (1 - 0.55 * hNorm);
      this.lean = damp(this.lean, 0, 12, dt);
      this.armSpread = damp(this.armSpread, 0.75, 14, dt);
      const armBase = 0.34 + this.armSpread;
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
        hand.pivot.rotation.y = side * this.armSpread * 0.42;
        hand.pivot.rotation.z = -side * this.armSpread * 0.55;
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
            0.2 + Math.random() * 0.12,
            0.12 + Math.random() * 0.08,
            n === 0 && Math.random() < 0.45 ? 0xffffff : Math.random() < 0.5 ? 0xcffaff : 0x9ff7ff,
            0.15,
            1.4,
          );
        }
      }
      return;
    }

    this.playerRoot.position.y = lift;
    this.playerShadow.position.y = 0.03 + lift;
    this.playerShadowMat.opacity = 0.26;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    const leanTarget = -clamp(lateralVel / 18, -1, 1) * 0.36;
    this.lean = damp(this.lean, leanTarget, 12, dt);

    let slashYaw = 0;
    let slashArm = 0;
    let chainT = 0;
    const bossStrike = this.bossStrikeTimer > 0;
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
        const glow = Math.random() < 0.42 ? 0xffffff : this.weaponGlow;
        const dir = Math.random() < 0.5 ? 1 : -1;
        const sx = this.playerX + (Math.random() - 0.5) * 0.55;
        const sy = 0.95 + Math.random() * 0.6;
        const sz = 0.12 + (Math.random() - 0.5) * 0.4;
        this.spawnSlash(
          sx,
          sy,
          sz,
          glow,
          0.5 + Math.random() * 0.26,
          1.85 + Math.random() * 0.75,
          0.2,
          dir * (10 + Math.random() * 5),
          Math.random() * Math.PI * 2,
        );
        if (Math.random() < 0.24) {
          this.spawnFlash(sx, sy + 0.05, sz + 0.06, glow, 0.55, 1.95, 0.18, true);
        }
        this.emitParticle(
          this.playerX + (Math.random() - 0.5) * 1.15,
          0.75 + Math.random() * 0.95,
          0.1 + Math.random() * 0.35,
          (Math.random() - 0.5) * 3.4,
          0.6 + Math.random() * 1.5,
          1.0 + Math.random() * 1.6,
          0.26,
          0.12 + Math.random() * 0.1,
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
      // Boss 斩击期间转两圈、手臂张幅更大，突进旋斩更明显
      slashYaw = this.slashDir * eased * Math.PI * (bossStrike ? 4 : 2);
      slashArm = Math.sin(Math.min(1, t) * Math.PI) * (bossStrike ? 1.15 : 0.9);
    }

    const spreadTarget = slashArm > 0.5 ? 1 : this.slashTimer > 0 ? 0.5 : 0;
    this.armSpread = damp(this.armSpread, spreadTarget, 18, dt);
    const speedNorm = clamp((frame.speed - 12) / 10, 0, 1);
    const moving = frame.speed > 0.001;
    const runRate = 10 + speedNorm * 5;
    const swing = moving ? Math.sin(time * runRate) * (1 - this.armSpread * 0.72) : 0;
    const bob = moving ? Math.abs(Math.sin(time * runRate)) * 0.065 + 0.02 : 0.02;
    const hop = Math.sin(Math.min(1, chainT) * Math.PI) * 0.18;
    const armBase = 0.34 + this.armSpread;
    const armTilt = -slashArm * 0.95 - this.armSpread * 0.5;

    this.playerRig.position.y = bob + hop;
    this.playerRig.rotation.z = this.lean + (chainT > 0 ? Math.sin(chainT * Math.PI * 3) * 0.09 : 0);
    this.playerRig.rotation.x = damp(this.playerRig.rotation.x, bossStrike ? -0.32 : chainT > 0 ? -0.1 : 0.04, 12, dt);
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
      hand.pivot.rotation.y = side * this.armSpread * 0.42;
      hand.pivot.rotation.z = -side * this.armSpread * 0.55;
    }
    this.capeGroup.rotation.x = -(0.58 + speedNorm * 0.18 + this.armSpread * 0.5 + Math.sin(time * 9 + 0.4) * 0.1);
    this.capeGroup.rotation.z =
      this.lean * -0.6 + Math.sin(time * 6) * 0.05 + (chainT > 0 ? Math.sin(chainT * Math.PI * 2) * 0.35 : 0);
    this.scarfL.rotation.x = -(0.64 + Math.sin(time * 12) * 0.2 + speedNorm * 0.22 + this.armSpread * 0.42);
    this.scarfR.rotation.x = -(0.64 + Math.sin(time * 12 + 1.4) * 0.2 + speedNorm * 0.22 + this.armSpread * 0.42);
    this.scarfL.rotation.z = -(0.42 + Math.sin(time * 9) * 0.07 + this.armSpread * 0.28);
    this.scarfR.rotation.z = 0.42 + Math.sin(time * 9 + 0.8) * 0.07 + this.armSpread * 0.28;
    this.playerLabel.sprite.position.y = PLAYER_LABEL_Y + bob * 0.5 + hop * 0.8 + Math.sin(time * 3.2) * 0.04;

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

    // Boss 斩击突进：身侧速度线 + 贴身刀光
    if (bossStrike) {
      this.bossStrikeTrailTimer -= dt;
      while (this.bossStrikeTrailTimer <= 0) {
        this.bossStrikeTrailTimer += 0.035;
        const glow = Math.random() < 0.45 ? 0xffffff : this.weaponGlow;
        this.emitParticle(
          this.playerX + (Math.random() - 0.5) * 0.75,
          0.55 + Math.random() * 1.25,
          this.playerRoot.position.z + 0.35 + Math.random() * 0.3,
          (Math.random() - 0.5) * 0.5,
          0.15 + Math.random() * 0.7,
          4.5 + Math.random() * 2.5,
          0.16 + Math.random() * 0.08,
          0.1 + Math.random() * 0.06,
          glow,
          0.1,
          1.2,
        );
        if (Math.random() < 0.55) {
          this.spawnSlash(
            this.playerX + (Math.random() - 0.5) * 0.35,
            0.9 + Math.random() * 0.75,
            this.playerRoot.position.z - 0.55,
            glow,
            0.45 + Math.random() * 0.2,
            1.9 + Math.random() * 0.6,
            0.2,
            (Math.random() < 0.5 ? 1 : -1) * (12 + Math.random() * 4),
            Math.random() * Math.PI * 2,
          );
        }
      }
    } else {
      this.bossStrikeTrailTimer = 0;
    }
  }

  /** Boss 反击击飞死亡：0.72s 抛飞翻滚 → 落地趴伏（绕身体中心旋转并补偿高度不穿地）→ 静止保持 */
  private updateBossKnockDeath(dt: number, time: number, lift: number): void {
    const t = this.deathTimer;
    const px = this.playerX;
    this.playerRoot.position.x = px;
    this.playerShadow.position.x = px;
    this.playerLabel.sprite.position.y = PLAYER_LABEL_Y;
    if (t < DEATH_FLIGHT_TIME) {
      const flight = clamp(t / DEATH_FLIGHT_TIME, 0, 1);
      const y = DEATH_KNOCK_VY * t - 0.5 * DEATH_GRAVITY * t * t;
      const z = DEATH_KNOCK_VZ * t;
      const rotX = DEATH_LIE_ROT * flight;
      const centerY =
        DEATH_CENTER_Y + (DEATH_LIE_Y - DEATH_CENTER_Y) * (flight * flight * (3 - 2 * flight));
      this.playerRoot.position.y = Math.max(0, y) + lift;
      this.playerRoot.position.z = z;
      // 绕躯干中心旋转：rig 位置补偿使身体中心保持在地面之上
      this.playerRig.position.set(
        0,
        centerY - DEATH_CENTER_Y * Math.cos(rotX),
        -DEATH_CENTER_Y * Math.sin(rotX),
      );
      this.playerRig.rotation.set(rotX, 0, Math.sin(flight * Math.PI * 2) * 0.28);
      const flail = Math.sin(t * 26);
      this.legL.rotation.x = 0.35 + flail * 0.18;
      this.legR.rotation.x = -0.28 - flail * 0.16;
      this.armL.rotation.x = -0.7 + flail * 0.2;
      this.armR.rotation.x = -0.55 - flail * 0.2;
      this.armL.rotation.z = -1.15 - flail * 0.15;
      this.armR.rotation.z = 1.15 + flail * 0.15;
      for (let i = 0; i < this.blades.length; i += 1) {
        const hand = this.blades[i];
        const side = i === 0 ? -1 : 1;
        hand.pivot.rotation.y = side * 0.35;
        hand.pivot.rotation.z = -side * 0.42;
      }
      this.capeGroup.rotation.x = -(1.25 + Math.sin(t * 22) * 0.3);
      this.capeGroup.rotation.z = Math.sin(t * 17) * 0.22;
      this.scarfL.rotation.x = -(1.2 + Math.sin(t * 24) * 0.3);
      this.scarfR.rotation.x = -(1.2 + Math.sin(t * 24 + 1.1) * 0.3);
      this.scarfL.rotation.z = -0.55;
      this.scarfR.rotation.z = 0.55;
      const heightNorm = clamp(y / 0.95, 0, 1);
      const shadowScale = PLAYER_SHADOW_SCALE * (1 - 0.35 * heightNorm);
      this.playerShadow.position.y = 0.03 + lift;
      this.playerShadow.position.z = z;
      this.playerShadow.scale.set(shadowScale, 1, shadowScale);
      this.playerShadowMat.opacity = 0.26 * (1 - 0.45 * heightNorm);
      return;
    }
    const landZ = DEATH_KNOCK_VZ * DEATH_FLIGHT_TIME;
    if (!this.deathLanded) {
      this.deathLanded = true;
      this.spawnRing(px, 0.12, landZ, 0xff7a5a, 0.8, 4.2, 0.46);
      this.spawnRing(px, 0.12, landZ, 0xffffff, 0.55, 2.8, 0.34);
      this.spawnFlash(px, 0.4, landZ, 0xffd6c2, 0.9, 2.4, 0.24);
      this.burst(px, 0.25, landZ, 0xb8c4d4, 16, 4.2, 0.5, 0.2, 8);
      this.burst(px, 0.25, landZ, 0x8a96a8, 10, 3.4, 0.44, 0.18, 8);
      this.addShake(0.32);
      this.kickFov(-1.4);
    }
    const settle = clamp((t - DEATH_FLIGHT_TIME) / 0.26, 0, 1);
    const settleEase = 1 - Math.pow(1 - settle, 2);
    this.playerRoot.position.y = lift;
    this.playerRoot.position.z = landZ;
    this.playerRig.position.set(0, DEATH_LIE_Y + (1 - settleEase) * 0.06, DEATH_CENTER_Y);
    this.playerRig.rotation.set(DEATH_LIE_ROT + (1 - settleEase) * 0.05, 0, 0.04);
    this.legL.rotation.x = damp(this.legL.rotation.x, 0.16, 10, dt);
    this.legR.rotation.x = damp(this.legR.rotation.x, -0.24, 10, dt);
    this.armL.rotation.x = damp(this.armL.rotation.x, -0.32, 10, dt);
    this.armR.rotation.x = damp(this.armR.rotation.x, 0.22, 10, dt);
    this.armL.rotation.z = damp(this.armL.rotation.z, -1.28, 10, dt);
    this.armR.rotation.z = damp(this.armR.rotation.z, 1.18, 10, dt);
    for (let i = 0; i < this.blades.length; i += 1) {
      const hand = this.blades[i];
      const side = i === 0 ? -1 : 1;
      hand.pivot.rotation.y = damp(hand.pivot.rotation.y, side * 0.5, 10, dt);
      hand.pivot.rotation.z = damp(hand.pivot.rotation.z, -side * 0.28, 10, dt);
    }
    const breeze = Math.sin(time * 3.2) * 0.03;
    this.capeGroup.rotation.x = damp(this.capeGroup.rotation.x, 0.18 + breeze, 8, dt);
    this.capeGroup.rotation.z = damp(this.capeGroup.rotation.z, 0.12, 8, dt);
    this.scarfL.rotation.x = damp(this.scarfL.rotation.x, 0.12 + breeze, 8, dt);
    this.scarfR.rotation.x = damp(this.scarfR.rotation.x, 0.16 - breeze, 8, dt);
    this.scarfL.rotation.z = damp(this.scarfL.rotation.z, -0.62, 8, dt);
    this.scarfR.rotation.z = damp(this.scarfR.rotation.z, 0.62, 8, dt);
    this.playerShadow.position.y = 0.03 + lift;
    this.playerShadow.position.z = landZ;
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE * 1.05, 1, PLAYER_SHADOW_SCALE * 1.05);
    this.playerShadowMat.opacity = 0.26;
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
    this.armL.rotation.z = -0.34;
    this.armR.rotation.z = 0.34;
    const x = LANE_X[clampLane(this.jumpLane)];
    this.playerShadow.scale.set(PLAYER_SHADOW_SCALE, 1, PLAYER_SHADOW_SCALE);
    this.playerShadowMat.opacity = 0.26;
    this.spawnRing(x, 0.12, 0.15, 0x9fe8ff, 0.55, 2.5, 0.32);
    this.spawnRing(x, 0.12, 0.15, 0xffffff, 0.4, 1.8, 0.24);
    this.spawnFlash(x, 0.85, 0.25, 0xffffff, 0.8, 2.2, 0.2, true);
    this.spawnFlash(x, 0.85, 0.25, 0xd8f6ff, 0.7, 1.9, 0.2);
    this.burst(x, 0.35, 0.2, 0x9fe8ff, 10, 3.6, 0.36, 0.18, 5);
    this.burst(x, 0.35, 0.2, 0xffffff, 6, 3.0, 0.3, 0.15, 4);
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
    star = false,
  ): void {
    const fx = this.flashes.find((item) => !item.active) ?? this.flashes[0];
    fx.active = true;
    fx.life = life;
    fx.maxLife = life;
    fx.startScale = startScale;
    fx.endScale = endScale;
    fx.mat.color.setHex(color);
    fx.mat.map = star ? this.starTexture : this.flashTexture;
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
