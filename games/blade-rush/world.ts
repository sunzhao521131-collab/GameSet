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
/** 终点组（黑白格踏板 / 彩虹阶梯 / 金色星徽）参数；localZ 以 segment.length 为 0，向玩家方向（身后）为正 */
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

/** 棱镜星旅配色 tokens（角色 / 怪物 / Boss / 特效共享） */
const PRISM = {
  pearl: 0xf7f4ff,
  lavender: 0xc9b8ff,
  cream: 0xfff2dd,
  indigo: 0x1b2a6b,
  midnight: 0x34246e,
  cyan: 0x5cf2e0,
  mint: 0xa8ffe8,
  pink: 0xff7ac8,
  coral: 0xff9f8a,
  gold: 0xffd36e,
  obsidian: 0x231a3f,
} as const;

/** 普通怪等级牌：釉青/淡紫渐变胶囊 + 暖金边 + 白色粗体深靛描边（软糖星兽） */
const NORMAL_BADGE_PLATE: PlateStyle = {
  fillTop: '#5cf2e0',
  fillBottom: '#c9b8ff',
  border: '#ffd36e',
  borderWidth: 10,
  textFill: '#ffffff',
  textStroke: '#231a3f',
  glow: 'rgba(92,242,224,0.6)',
  glowBlur: 10,
};

/** 精英怪等级牌：暖金/棱镜粉渐变 + 深靛描边（暮星甲兽） */
const ELITE_BADGE_PLATE: PlateStyle = {
  fillTop: '#ffd36e',
  fillBottom: '#ff7ac8',
  border: '#1b2a6b',
  borderWidth: 10,
  textFill: '#ffffff',
  textStroke: '#231a3f',
  glow: 'rgba(255,122,200,0.65)',
  glowBlur: 11,
};

/** Boss 等级牌：深空靛蓝底 + 暖金边 + 白色粗体深靛描边，压在 Boss 头顶也不挡 HUD */
const BOSS_BADGE_PLATE: PlateStyle = {
  fillTop: '#34246e',
  fillBottom: '#1b2a6b',
  border: '#ffd36e',
  borderWidth: 12,
  textFill: '#ffffff',
  textStroke: '#231a3f',
  glow: 'rgba(255,122,200,0.7)',
  glowBlur: 12,
};

const GATE_TONE_COLORS: Record<GateTone, number> = {
  add: 0x24c8ff,
  mult: 0xffb347,
  gems: 0xd96bd8,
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

/** 普通怪「软糖星兽」：蜜桃/珊瑚渐变水滴形半透明软糖果冻，豆豆眼、螺旋腮红、星形天线，脚底 y≈0 */
function buildJellyEnemyGeometry(bodyColor: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };
  const bodyLight = mixColor(bodyColor, 0xffffff, 0.36);
  const bodyDeep = mixColor(bodyColor, PRISM.midnight, 0.24);
  const jellyShine = mixColor(bodyColor, PRISM.cream, 0.72);
  const blushColor = mixColor(bodyColor, PRISM.pink, 0.62);
  const eyeColor = PRISM.obsidian;
  const beadColor = PRISM.pearl;
  const antennaColor = PRISM.cyan;

  // 短圆脚掌（脚底 y≈0）与两只小圆手
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.22, 0.09, 0.06, 0.145, 1.0, 0.62, 1.24, 10, 7), bodyDeep);
    add(sphereAt(side * 0.44, 0.62, 0.06, 0.11, 1, 0.95, 0.95, 10, 7), bodyLight);
    add(capsuleBetween(vec(side * 0.36, 0.72, 0.02), vec(side * 0.52, 0.56, 0.12), 0.092, 8, 4), bodyColor);
  }

  // 水滴形圆胖果冻躯干：下宽上收、顶部圆润
  const dropProfile = [
    new THREE.Vector2(0, 0.05),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.39, 0.16),
    new THREE.Vector2(0.46, 0.36),
    new THREE.Vector2(0.47, 0.58),
    new THREE.Vector2(0.43, 0.82),
    new THREE.Vector2(0.35, 1.04),
    new THREE.Vector2(0.25, 1.22),
    new THREE.Vector2(0.13, 1.36),
    new THREE.Vector2(0, 1.42),
  ];
  const body = new THREE.LatheGeometry(dropProfile, 24);
  body.scale(1.0, 1, 0.92);
  add(body, bodyColor);

  // 果冻内含的奶油色亮肚 + 清漆高光弧
  add(sphereAt(0, 0.52, 0.34, 0.25, 0.92, 1.15, 0.32, 14, 9), bodyLight);
  add(sphereAt(0.075, 0.7, 0.41, 0.105, 0.55, 0.95, 0.24, 10, 6), jellyShine);

  // 圆亮豆豆眼 + 白色大眼神光 + 小星点
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.155, 0.9, 0.37, 0.086, 1, 1.16, 0.66, 12, 9), eyeColor);
    add(sphereAt(side * 0.155 - 0.024, 0.93, 0.425, 0.028, 1, 1, 0.55, 8, 6), beadColor);
    add(sphereAt(side * 0.155 + 0.026, 0.874, 0.422, 0.013, 1, 1, 0.55, 6, 4), beadColor);
    // 螺旋腮红：双圈开口圆环，远看是可爱漩涡
    const swirl = new THREE.TorusGeometry(0.058, 0.014, 6, 14, Math.PI * 1.7);
    swirl.rotateZ(side * 0.6);
    swirl.translate(side * 0.29, 0.76, 0.31);
    add(swirl, blushColor);
    const swirlCore = new THREE.TorusGeometry(0.026, 0.01, 5, 10, Math.PI * 1.5);
    swirlCore.rotateZ(-side * 0.4);
    swirlCore.translate(side * 0.29, 0.76, 0.335);
    add(swirlCore, PRISM.pink);
  }
  // 小小微笑弧
  const smile = new THREE.TorusGeometry(0.055, 0.013, 5, 10, Math.PI);
  smile.rotateZ(Math.PI);
  smile.translate(0, 0.74, 0.415);
  add(smile, eyeColor);

  // 头顶发光小星天线：暖金细杆 + 极光青四角星 + 圆珠
  add(capsuleBetween(vec(0, 1.36, 0), vec(0, 1.58, 0), 0.026, 8, 3), PRISM.gold);
  add(sphereAt(0, 1.58, 0, 0.045, 1, 1, 1, 8, 6), PRISM.pearl);
  const antennaStar = createStarPrismGeometry(4, 0.145, 0.05, 0.04);
  antennaStar.translate(0, 1.71, 0);
  add(antennaStar, antennaColor);

  // 糖珠与小星点（正面/侧面/背面都能读出软糖质感）
  const beads: readonly [number, number, number, number][] = [
    [-0.25, 1.18, 0.24, 0.036],
    [0.27, 1.12, 0.23, 0.032],
    [0.2, 0.36, 0.39, 0.04],
    [-0.28, 0.42, 0.35, 0.032],
    [0.38, 0.86, -0.1, 0.038],
    [-0.36, 0.76, -0.14, 0.034],
    [0, 1.24, -0.16, 0.036],
  ];
  beads.forEach(([x, y, z, r], i) => {
    add(sphereAt(x, y, z, r, 1, 1, 1, 7, 5), i % 3 === 0 ? PRISM.gold : beadColor);
  });
  const tinyStar = createStarPrismGeometry(4, 0.075, 0.028, 0.022);
  tinyStar.translate(-0.14, 0.46, 0.42);
  add(tinyStar, PRISM.mint);

  const merged = mergeColoredGeos(parts);
  // 配合 0.86~0.98 的个体缩放后身高约 1.5~1.72m，脚底仍在 y=0 附近
  merged.scale(1.02, 1.02, 1.02);
  return merged;
}

/** 高等级精英「暮星甲兽」：深靛软胶身躯 + 珍珠白陶瓷甲片 + 暖金细边 + 月牙冠角 + 胸口青色星裂，脚底 y≈0 */
function buildEliteEnemyGeometry(): THREE.BufferGeometry {
  const suit = 0x2b2c78;
  const suitDeep = PRISM.indigo;
  const suitLight = mixColor(suit, PRISM.lavender, 0.32);
  const ceramic = PRISM.pearl;
  const ceramicShade = 0xe2d9ff;
  const gold = PRISM.gold;
  const cyan = PRISM.cyan;
  const eyeDark = PRISM.obsidian;
  const parts: ColoredPart[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    parts.push({ geo, color });
  };

  // 短粗圆腿 + 圆脚 + 陶瓷护膝 + 暖金脚边
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.3, 0.12, 0.07, 0.185, 1.05, 0.66, 1.3, 12, 8), suitDeep);
    const toeRim = new THREE.TorusGeometry(0.13, 0.024, 5, 12, Math.PI);
    toeRim.rotateX(Math.PI / 2);
    toeRim.rotateZ(Math.PI);
    toeRim.translate(side * 0.3, 0.12, 0.16);
    add(toeRim, gold);
    add(capsuleBetween(vec(side * 0.29, 0.22, 0), vec(side * 0.29, 0.58, 0), 0.16, 10, 4), suit);
    add(sphereAt(side * 0.29, 0.58, 0.13, 0.16, 1, 0.95, 0.7, 12, 8), ceramic);
    add(capsuleBetween(vec(side * 0.28, 0.6, 0), vec(side * 0.28, 0.96, 0), 0.2, 10, 4), suit);
  }

  // 圆润软胶躯干 + 暖金腰带与星扣
  const torsoProfile = [
    new THREE.Vector2(0, 0.9),
    new THREE.Vector2(0.3, 0.91),
    new THREE.Vector2(0.46, 1.02),
    new THREE.Vector2(0.52, 1.2),
    new THREE.Vector2(0.5, 1.38),
    new THREE.Vector2(0.42, 1.52),
    new THREE.Vector2(0.28, 1.6),
    new THREE.Vector2(0, 1.62),
  ];
  const torso = new THREE.LatheGeometry(torsoProfile, 22);
  torso.scale(1.08, 1, 0.86);
  add(torso, suit);
  const belt = new THREE.CylinderGeometry(0.47, 0.49, 0.1, 20);
  belt.scale(1.08, 1, 0.86);
  belt.translate(0, 0.98, 0);
  add(belt, gold);
  const buckle = createStarPrismGeometry(4, 0.1, 0.04, 0.03);
  buckle.translate(0, 0.98, 0.44);
  add(buckle, ceramic);

  // 白瓷胸甲 + 暖金细边 + 青色星形发光裂纹
  add(sphereAt(0, 1.34, 0.29, 0.39, 1.16, 0.88, 0.4, 16, 12), ceramic);
  const chestRim = new THREE.TorusGeometry(0.36, 0.028, 6, 22);
  chestRim.scale(1.18, 0.9, 1);
  chestRim.translate(0, 1.34, 0.44);
  add(chestRim, gold);
  add(sphereAt(0, 1.34, 0.46, 0.16, 1.2, 1.2, 0.28, 10, 7), cyan);
  const starCrack = createStarPrismGeometry(4, 0.2, 0.075, 0.035);
  starCrack.translate(0, 1.34, 0.51);
  add(starCrack, PRISM.mint);
  for (const angle of [-0.65, 0.65, 2.4]) {
    const crack = new THREE.BoxGeometry(0.022, 0.17, 0.02);
    crack.rotateZ(angle);
    crack.translate(Math.cos(angle) * 0.24, 1.34 + Math.sin(angle) * 0.17, 0.47);
    add(crack, cyan);
  }

  // 圆肩甲 + 短粗圆拳（右拳微抬，玩具感而非写实恶魔）
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.62, 1.48, 0.02, 0.29, 1, 0.9, 1, 12, 9), ceramic);
    const shoulderRim = new THREE.TorusGeometry(0.25, 0.026, 6, 16);
    shoulderRim.rotateY(Math.PI / 2);
    shoulderRim.translate(side * 0.78, 1.48, 0.02);
    add(shoulderRim, gold);
    const fistY = side > 0 ? 1.28 : 0.94;
    add(capsuleBetween(vec(side * 0.62, 1.42, 0.04), vec(side * 0.82, fistY + 0.12, 0.16), 0.165, 10, 4), suitLight);
    add(sphereAt(side * 0.86, fistY, 0.2, 0.21, 1, 0.96, 1.02, 12, 9), ceramic);
    const cuff = new THREE.TorusGeometry(0.18, 0.026, 5, 14);
    cuff.rotateX(Math.PI / 2);
    cuff.translate(side * 0.84, fistY + 0.16, 0.18);
    add(cuff, gold);
  }

  // 圆头盔 + 白瓷面甲 + 豆豆发光眼 + 月牙冠角
  add(sphereAt(0, 1.9, 0.04, 0.36, 1, 0.96, 0.96, 18, 13), suit);
  add(sphereAt(0, 1.9, 0.28, 0.265, 1.05, 0.88, 0.48, 14, 10), ceramic);
  const visorBand = new THREE.TorusGeometry(0.28, 0.025, 6, 20, Math.PI * 0.9);
  visorBand.rotateZ(-Math.PI * 0.45);
  visorBand.translate(0, 1.98, 0.36);
  add(visorBand, gold);
  for (const side of [-1, 1]) {
    add(sphereAt(side * 0.11, 1.92, 0.405, 0.052, 1, 1.1, 0.6, 10, 7), eyeDark);
    add(sphereAt(side * 0.11, 1.93, 0.435, 0.03, 1, 1, 0.6, 8, 6), cyan);
    const crescent = new THREE.TorusGeometry(0.24, 0.055, 7, 14, Math.PI * 0.85);
    crescent.rotateZ(side > 0 ? -0.6 : Math.PI + 0.6);
    crescent.translate(side * 0.27, 2.18, 0.02);
    add(crescent, ceramicShade);
    const tip = new THREE.OctahedronGeometry(0.065, 0);
    tip.translate(side * 0.48, 2.32, 0.02);
    add(tip, gold);
  }
  const crownStar = createStarPrismGeometry(4, 0.11, 0.04, 0.03);
  crownStar.translate(0, 2.3, 0.12);
  add(crownStar, gold);

  // 小圆尾 + 尾端星珠
  add(capsuleBetween(vec(0, 1.04, -0.42), vec(0, 1.22, -0.7), 0.085, 8, 4), suitLight);
  add(sphereAt(0, 1.26, -0.76, 0.1, 1, 1, 1, 8, 6), ceramic);

  return mergeColoredGeos(parts);
}

/** 陷阱底座：黑曜靛底座 + 午夜紫面板 + 暖金警示条（顶点色合并成一块） */
function createTrapBaseGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  addBox(parts, 0x1b1430, 2.08, 0.12, 1.94, 0, 0.06, 0);
  addBox(parts, 0x34246e, 2.14, 0.1, 2.0, 0, 0.17, 0);
  addBox(parts, 0x120e22, 1.72, 0.03, 1.56, 0, 0.226, 0);
  addBox(parts, 0xffd36e, 2.16, 0.04, 0.1, 0, 0.228, 0.94);
  addBox(parts, 0xffd36e, 2.16, 0.04, 0.1, 0, 0.228, -0.94);
  addBox(parts, 0xffd36e, 0.1, 0.04, 1.9, -1.02, 0.228, 0);
  addBox(parts, 0xffd36e, 0.1, 0.04, 1.9, 1.02, 0.228, 0);
  // 四角亮红警示块
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(parts, 0xff5a4e, 0.26, 0.05, 0.26, sx * 0.84, 0.232, sz * 0.78);
    }
  }
  return mergeColoredGeos(parts);
}

/** 陷阱尖刺：3 排亮红/珊瑚四棱锥齿 + 深紫底座段（顶点色，排成尖刺地毯） */
function createTrapSpikeGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  for (const z of [-0.62, 0, 0.62]) {
    for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) {
      const lower = new THREE.ConeGeometry(0.15, 0.34, 4);
      lower.rotateY(Math.PI / 4);
      lower.translate(x, 0.22 + 0.17, z);
      parts.push({ geo: lower, color: 0x3a2560 });
      const mid = new THREE.ConeGeometry(0.11, 0.2, 4);
      mid.rotateY(Math.PI / 4);
      mid.translate(x, 0.22 + 0.34 + 0.08, z);
      parts.push({ geo: mid, color: 0xff4b3e });
      const tip = new THREE.ConeGeometry(0.06, 0.16, 4);
      tip.rotateY(Math.PI / 4);
      tip.translate(x, 0.22 + 0.34 + 0.2 + 0.06, z);
      parts.push({ geo: tip, color: 0xffa06a });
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

/** 终点彩虹阶梯（上行 7 级 + 白色平台 + 下行 7 级，纯几何装饰无生物）与彩虹包条（顶点色合并成单 mesh） */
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
  // 白色平台 + 彩虹/暖金青边条（localZ 14 → 9，高 0.9m；中央放暖金星徽）
  const platD = FINISH_PLATFORM_DEPTH;
  addBox(parts, 0xe6edf5, 6.9, FINISH_PLATFORM_H, platD, 0, FINISH_PLATFORM_H / 2, FINISH_PLATFORM_Z);
  addBox(parts, 0xffffff, 6.94, 0.1, platD, 0, FINISH_PLATFORM_H - 0.02, FINISH_PLATFORM_Z);
  addBox(parts, 0xff4b3e, 0.28, 0.12, platD, -3.35, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z);
  addBox(parts, 0xb06bff, 0.28, 0.12, platD, 3.35, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z);
  addBox(parts, 0xffe04a, 6.9, 0.12, 0.26, 0, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z - platD / 2 + 0.13);
  addBox(parts, 0x35d6e8, 6.9, 0.12, 0.26, 0, FINISH_PLATFORM_H + 0.03, FINISH_PLATFORM_Z + platD / 2 - 0.13);
  addBox(parts, 0xffe066, 5.9, 0.05, 0.08, 0, FINISH_PLATFORM_H + 0.055, FINISH_PLATFORM_Z - platD / 2 + 0.34);
  addBox(parts, 0x24c8ff, 5.9, 0.05, 0.08, 0, FINISH_PLATFORM_H + 0.055, FINISH_PLATFORM_Z + platD / 2 - 0.34);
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

/** 棱镜宝石顶点色：顶部极光青 → 蓝紫 → 紫 → 洋红 → 底部热粉，按三角切面做明度/冷暖微差 */
function applyPrismGemGradient(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const work = geo.index ? geo.toNonIndexed() : geo;
  if (work !== geo) geo.dispose();
  const pos = work.getAttribute('position');
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.0001, maxY - minY);
  const cyan = new THREE.Color(0x35f2ff);
  const blueViolet = new THREE.Color(0x6f7dff);
  const violet = new THREE.Color(0xb44dff);
  const magenta = new THREE.Color(0xf24dff);
  const hotPink = new THREE.Color(0xff2e96);
  const coolTint = new THREE.Color(0x28e6ff);
  const warmTint = new THREE.Color(0xff2fa8);
  const color = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  const faces = Math.floor(pos.count / 3);
  for (let f = 0; f < faces; f += 1) {
    const i0 = f * 3;
    const cx = (pos.getX(i0) + pos.getX(i0 + 1) + pos.getX(i0 + 2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i0 + 1) + pos.getZ(i0 + 2)) / 3;
    // 确定性切面明度变化（±10%）与左右/前后冷暖微差，强化刻面感而非平滑渐变
    const h = Math.sin(f * 12.9898 + cx * 7.13 + cz * 5.71) * 43758.5453;
    const shade = 0.9 + (h - Math.floor(h)) * 0.2;
    const side = clamp(cx * 2.2 + cz * 0.8, -1, 1);
    for (let k = 0; k < 3; k += 1) {
      const idx = i0 + k;
      const t = clamp((pos.getY(idx) - minY) / span, 0, 1);
      if (t < 0.28) color.copy(hotPink).lerp(magenta, t / 0.28);
      else if (t < 0.55) color.copy(magenta).lerp(violet, (t - 0.28) / 0.27);
      else if (t < 0.8) color.copy(violet).lerp(blueViolet, (t - 0.55) / 0.25);
      else color.copy(blueViolet).lerp(cyan, (t - 0.8) / 0.2);
      if (side > 0) color.lerp(coolTint, side * 0.12);
      else color.lerp(warmTint, -side * 0.12);
      color.multiplyScalar(shade);
      colors[idx * 3] = Math.min(1, color.r);
      colors[idx * 3 + 1] = Math.min(1, color.g);
      colors[idx * 3 + 2] = Math.min(1, color.b);
    }
  }
  work.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return work;
}

/** 四角星棱柱（原创星芒母题：灯顶星灯、终点金色星徽共用） */
function createStarPrismGeometry(points: number, outer: number, inner: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const total = points * 2;
  for (let i = 0; i < total; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / total) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.28,
    bevelSize: depth * 0.24,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** 三形态棱镜月牙刃：外弧饱满、内弧收腰，顶点色沿刃长做青→粉/金→珊瑚渐变 */
function createBladeGeometry(shape: WeaponId): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (shape === 'twin') {
    s.moveTo(0, -0.16);
    s.quadraticCurveTo(0.48, -0.56, 1.08, -0.2);
    s.quadraticCurveTo(0.62, -0.3, 0.12, 0.14);
    s.closePath();
  } else if (shape === 'long') {
    s.moveTo(0, -0.14);
    s.quadraticCurveTo(0.8, -0.46, 1.52, -0.1);
    s.quadraticCurveTo(0.86, -0.22, 0.12, 0.14);
    s.closePath();
  } else {
    s.moveTo(0, -0.15);
    s.lineTo(0.34, -0.42);
    s.lineTo(0.6, -0.28);
    s.lineTo(0.94, -0.52);
    s.lineTo(1.1, -0.14);
    s.lineTo(0.74, -0.22);
    s.lineTo(0.44, 0.02);
    s.lineTo(0.12, 0.14);
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.03);
  const pos = geo.getAttribute('position');
  let tipX = 0.01;
  for (let i = 0; i < pos.count; i += 1) tipX = Math.max(tipX, pos.getX(i));
  const start = new THREE.Color(shape === 'twin' ? PRISM.cyan : shape === 'long' ? PRISM.cream : PRISM.lavender);
  const mid = new THREE.Color(shape === 'twin' ? PRISM.mint : shape === 'long' ? PRISM.gold : PRISM.pink);
  const tip = new THREE.Color(shape === 'twin' ? PRISM.pink : shape === 'long' ? PRISM.coral : PRISM.cyan);
  const color = new THREE.Color();
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i += 1) {
    const t = clamp(pos.getX(i) / tipX, 0, 1);
    if (t > 0.55) color.copy(mid).lerp(tip, (t - 0.55) / 0.45);
    else color.copy(start).lerp(mid, t / 0.55);
    colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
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

/** 宝石专用有色光晕：洋红→紫径向渐变 + 克制的细线四角星芒（NormalBlending 防晴空泛白） */
function createGemAuraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    const half = 128;
    const g = c.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, 'rgba(255,110,225,0.90)');
    g.addColorStop(0.38, 'rgba(198,62,255,0.52)');
    g.addColorStop(0.72, 'rgba(108,62,255,0.20)');
    g.addColorStop(1, 'rgba(92,48,220,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);

    const drawGlint = (cx: number, cy: number, r: number): void => {
      c.save();
      c.translate(cx, cy);
      c.beginPath();
      c.moveTo(0, -r);
      c.lineTo(r * 0.12, 0);
      c.lineTo(0, r);
      c.lineTo(-r * 0.12, 0);
      c.closePath();
      c.fillStyle = 'rgba(255,225,250,0.85)';
      c.fill();
      c.beginPath();
      c.moveTo(-r * 0.55, 0);
      c.lineTo(r * 0.55, 0);
      c.moveTo(0, -r * 0.55);
      c.lineTo(0, r * 0.55);
      c.strokeStyle = 'rgba(255,215,248,0.55)';
      c.lineWidth = 1.6;
      c.stroke();
      c.restore();
    };
    drawGlint(half + 52, half - 52, 15);
    drawGlint(half - 46, half + 46, 11);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Boss 巨型半透明棱镜水晶拳套：多切面晶簇（青绿 → 洋红渐变顶点色） */
function buildBossFistGeometry(side: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const main = new THREE.IcosahedronGeometry(0.78, 0);
  main.scale(1.02, 0.95, 1.05);
  parts.push({ geo: main, color: PRISM.mint });

  const shards: readonly { readonly x: number; readonly y: number; readonly z: number; readonly r: number; readonly sx: number; readonly sy: number; readonly sz: number; readonly color: number; readonly ry: number }[] = [
    { x: side * 0.26, y: 0.44, z: 0.5, r: 0.32, sx: 0.82, sy: 1.35, sz: 0.85, color: PRISM.cyan, ry: 0.4 },
    { x: -side * 0.28, y: 0.24, z: 0.56, r: 0.3, sx: 0.85, sy: 1.25, sz: 0.85, color: PRISM.pearl, ry: -0.5 },
    { x: side * 0.06, y: -0.08, z: 0.66, r: 0.32, sx: 0.9, sy: 1.3, sz: 0.85, color: PRISM.lavender, ry: 0.2 },
    { x: side * 0.56, y: 0.22, z: 0.04, r: 0.3, sx: 0.8, sy: 1.3, sz: 0.9, color: PRISM.pink, ry: 1.1 },
    { x: side * 0.52, y: -0.3, z: 0.12, r: 0.28, sx: 0.85, sy: 1.25, sz: 0.9, color: PRISM.pink, ry: 1.6 },
    { x: side * 0.12, y: 0.68, z: 0.08, r: 0.3, sx: 0.85, sy: 1.25, sz: 0.85, color: PRISM.cyan, ry: 0.7 },
    { x: -side * 0.1, y: -0.64, z: 0.06, r: 0.27, sx: 0.85, sy: 1.2, sz: 0.85, color: PRISM.lavender, ry: 2.1 },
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

/** Boss 弯月形王冠角：珍珠白陶瓷月牙 + 暖金星尖（替代暗黑尖角，保留原高度与名牌间距） */
function buildBossHornGeometry(side: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const base = new THREE.SphereGeometry(0.24, 10, 8);
  base.scale(1, 0.55, 1);
  base.translate(side * 0.52, 5.0, 0.22);
  parts.push({ geo: base, color: PRISM.gold });

  const crescent = new THREE.TorusGeometry(0.48, 0.15, 8, 18, Math.PI * 0.92);
  crescent.rotateZ(side > 0 ? -0.55 : Math.PI + 0.55);
  crescent.translate(side * 0.72, 5.5, 0.12);
  parts.push({ geo: crescent, color: PRISM.pearl });

  const innerCrescent = new THREE.TorusGeometry(0.34, 0.075, 6, 14, Math.PI * 0.85);
  innerCrescent.rotateZ(side > 0 ? -0.55 : Math.PI + 0.55);
  innerCrescent.translate(side * 0.78, 5.54, 0.22);
  parts.push({ geo: innerCrescent, color: PRISM.lavender });

  const star = createStarPrismGeometry(4, 0.24, 0.09, 0.09);
  star.translate(side * 1.12, 6.08, -0.04);
  parts.push({ geo: star, color: PRISM.gold });
  return mergeColoredGeos(parts);
}

/** Boss 星核外圈星芒冠（围绕发光核心，替代锯齿牙环） */
function buildBossTeethGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const r = 0.84;
    const star = createStarPrismGeometry(4, i % 2 === 0 ? 0.28 : 0.2, 0.085, 0.05);
    star.rotateZ(a + Math.PI / 2);
    star.translate(Math.cos(a) * r, 3.55 + Math.sin(a) * r, 1.56);
    parts.push({ geo: star, color: i % 2 === 0 ? PRISM.gold : PRISM.pink });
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

/** 跳台台面（星环弹跳台）：深靛/淡紫圆台 + 极光青发光环 + 暖金/白箭头 + 糖果斜纹（纹理顶部对应赛道前方） */
function createJumpPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 256);
    // 外圈浅蓝/白圆角描边
    roundRectPath(c, 6, 6, 244, 244, 44);
    c.fillStyle = '#e8fbff';
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 8;
    c.stroke();
    // 深靛 → 蓝紫亮面底
    const grad = c.createLinearGradient(0, 20, 0, 236);
    grad.addColorStop(0, '#4a5ac8');
    grad.addColorStop(0.45, '#273a9a');
    grad.addColorStop(1, '#1b2a6b');
    roundRectPath(c, 18, 18, 220, 220, 34);
    c.fillStyle = grad;
    c.fill();

    // 青蓝斜纹（四角裁切内）
    c.save();
    roundRectPath(c, 18, 18, 220, 220, 34);
    c.clip();
    for (let i = -1; i < 7; i += 1) {
      c.fillStyle = i % 2 === 0 ? 'rgba(36,200,255,0.28)' : 'rgba(232,251,255,0.14)';
      c.beginPath();
      c.moveTo(i * 48 - 10, 256);
      c.lineTo(i * 48 + 24, 256);
      c.lineTo(i * 48 + 100, 0);
      c.lineTo(i * 48 + 66, 0);
      c.closePath();
      c.fill();
    }
    c.restore();

    // 青色发光环
    c.save();
    c.shadowColor = 'rgba(36,200,255,0.95)';
    c.shadowBlur = 14;
    c.strokeStyle = '#24c8ff';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(128, 128, 86, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(128, 128, 86, 0, Math.PI * 2);
    c.stroke();
    // 环上四颗小星点
    c.fillStyle = '#ffe066';
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      c.beginPath();
      c.arc(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86, 7, 0, Math.PI * 2);
      c.fill();
    }

    // 3 个向上箭头（暖金描边 + 白色芯）
    const drawArrow = (cy: number): void => {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.save();
      c.shadowColor = 'rgba(255,224,102,0.95)';
      c.shadowBlur = 10;
      c.strokeStyle = '#ffe066';
      c.lineWidth = 22;
      c.beginPath();
      c.moveTo(74, cy + 22);
      c.lineTo(128, cy - 18);
      c.lineTo(182, cy + 22);
      c.stroke();
      c.restore();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(78, cy + 19);
      c.lineTo(128, cy - 18);
      c.lineTo(178, cy + 19);
      c.stroke();
    };
    drawArrow(70);
    drawArrow(126);
    drawArrow(182);

    // 四角小星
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

/** 门板牌面：白/青蓝/深靛圆角门板 + 青/金边框 + 类型母题（add 青蓝三箭头 / mult 暖金星芒 / gems 粉紫晶钻） */
function createGateBoardTexture(tone: GateTone): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 232;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 232);
    const body = (): void => roundRectPath(c, 10, 10, 236, 212, 40);
    const accent =
      tone === 'add' ? 'rgba(36,200,255,0.95)' : tone === 'mult' ? 'rgba(255,179,71,0.95)' : 'rgba(217,107,216,0.95)';
    const border = tone === 'add' ? '#24c8ff' : tone === 'mult' ? '#ffe066' : '#7fd4f5';

    // 外发光 + 青/金粗边 + 白色瓷面
    c.save();
    c.shadowColor = accent;
    c.shadowBlur = 16;
    body();
    c.fillStyle = border;
    c.fill();
    c.restore();
    body();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.stroke();

    // 内层白 → 青蓝 → 深靛玻璃渐变（类型母题高对比）
    roundRectPath(c, 20, 20, 216, 192, 32);
    const grad = c.createLinearGradient(0, 20, 0, 212);
    if (tone === 'add') {
      grad.addColorStop(0, '#7fe4ff');
      grad.addColorStop(0.42, '#2f9bff');
      grad.addColorStop(1, '#155fdc');
    } else if (tone === 'mult') {
      grad.addColorStop(0, '#fff2c8');
      grad.addColorStop(0.48, '#ffb347');
      grad.addColorStop(1, '#d95a2b');
    } else {
      grad.addColorStop(0, '#e8fbff');
      grad.addColorStop(0.45, '#7fd4f5');
      grad.addColorStop(1, '#1b2a6b');
    }
    c.fillStyle = grad;
    c.fill();

    // 类型色调柔光（底部/顶部渐隐）
    c.save();
    roundRectPath(c, 20, 20, 216, 192, 32);
    c.clip();
    const tint = c.createLinearGradient(0, 20, 0, 212);
    if (tone === 'add') {
      tint.addColorStop(0, 'rgba(36,200,255,0.24)');
      tint.addColorStop(0.5, 'rgba(232,251,255,0.06)');
      tint.addColorStop(1, 'rgba(31,184,255,0.16)');
    } else if (tone === 'mult') {
      tint.addColorStop(0, 'rgba(255,224,102,0.28)');
      tint.addColorStop(0.5, 'rgba(255,179,71,0.06)');
      tint.addColorStop(1, 'rgba(255,95,58,0.14)');
    } else {
      tint.addColorStop(0, 'rgba(159,232,255,0.22)');
      tint.addColorStop(0.5, 'rgba(232,251,255,0.06)');
      tint.addColorStop(1, 'rgba(27,42,107,0.18)');
    }
    c.fillStyle = tint;
    c.fillRect(20, 20, 216, 192);

    // 清漆高光斜纹
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.beginPath();
    c.moveTo(0, 118);
    c.lineTo(118, 0);
    c.lineTo(170, 0);
    c.lineTo(0, 170);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.2)';
    c.beginPath();
    c.moveTo(60, 232);
    c.lineTo(256, 36);
    c.lineTo(256, 76);
    c.lineTo(100, 232);
    c.closePath();
    c.fill();
    c.restore();

    // 内圈青/金线
    roundRectPath(c, 28, 28, 200, 176, 26);
    c.strokeStyle = tone === 'mult' ? 'rgba(255,242,200,0.9)' : 'rgba(255,224,102,0.9)';
    c.lineWidth = 4;
    c.stroke();

    const drawStar = (cx: number, cy: number, r: number, color: string, glow: string): void => {
      c.save();
      c.fillStyle = color;
      c.shadowColor = glow;
      c.shadowBlur = 10;
      c.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.34;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.fill();
      c.restore();
    };

    if (tone === 'add') {
      // 青蓝三箭头 + 顶部小星芒
      const drawArrow = (cx: number, cy: number, s: number): void => {
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.save();
        c.shadowColor = 'rgba(36,200,255,0.95)';
        c.shadowBlur = 10;
        c.strokeStyle = '#24c8ff';
        c.lineWidth = 17 * s;
        c.beginPath();
        c.moveTo(cx - 24 * s, cy + 14 * s);
        c.lineTo(cx, cy - 14 * s);
        c.lineTo(cx + 24 * s, cy + 14 * s);
        c.stroke();
        c.restore();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 6 * s;
        c.beginPath();
        c.moveTo(cx - 22 * s, cy + 13 * s);
        c.lineTo(cx, cy - 13 * s);
        c.lineTo(cx + 22 * s, cy + 13 * s);
        c.stroke();
      };
      drawStar(128, 38, 13, '#24c8ff', 'rgba(36,200,255,0.95)');
      drawArrow(128, 74, 0.86);
      drawArrow(128, 104, 0.86);
      drawArrow(128, 134, 0.86);
    } else if (tone === 'mult') {
      // 暖金大星芒 + 暖橙/白色小星
      drawStar(128, 74, 34, '#ffe066', 'rgba(255,224,102,0.95)');
      drawStar(128, 74, 20, '#fffdf2', 'rgba(255,255,255,0.9)');
      drawStar(78, 58, 13, '#ff8a3d', 'rgba(255,138,61,0.9)');
      drawStar(180, 60, 14, '#ffe066', 'rgba(255,224,102,0.95)');
      drawStar(196, 92, 9, '#fffdf2', 'rgba(255,255,255,0.9)');
      drawStar(64, 92, 8, '#ff5f3a', 'rgba(255,95,58,0.9)');
    } else {
      // 粉紫晶钻（粉紫 → 淡紫高光）
      const gem = (cx: number, cy: number, s: number): void => {
        c.save();
        c.shadowColor = 'rgba(217,107,216,0.95)';
        c.shadowBlur = 12;
        const top = cy - 32 * s;
        const mid = cy - 10 * s;
        const bot = cy + 36 * s;
        const l = cx - 34 * s;
        const r = cx + 34 * s;
        const tl = cx - 22 * s;
        const tr = cx + 22 * s;
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(tr, top);
        c.lineTo(r, mid);
        c.lineTo(cx, bot);
        c.lineTo(l, mid);
        c.closePath();
        c.fillStyle = '#d96bd8';
        c.fill();
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(tr, top);
        c.lineTo(cx + 12 * s, mid);
        c.lineTo(cx - 12 * s, mid);
        c.closePath();
        c.fillStyle = '#ffc2f0';
        c.fill();
        c.beginPath();
        c.moveTo(tl, top);
        c.lineTo(cx - 12 * s, mid);
        c.lineTo(cx, bot);
        c.lineTo(l, mid);
        c.closePath();
        c.fillStyle = '#f28ce0';
        c.fill();
        c.beginPath();
        c.moveTo(tr, top);
        c.lineTo(r, mid);
        c.lineTo(cx, bot);
        c.lineTo(cx + 12 * s, mid);
        c.closePath();
        c.fillStyle = '#a97cff';
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 4 * s;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - 14 * s, top + 7 * s);
        c.lineTo(cx + 4 * s, top + 7 * s);
        c.stroke();
        c.restore();
      };
      gem(128, 76, 1.0);
      drawStar(74, 54, 10, '#ffe066', 'rgba(255,224,102,0.95)');
      drawStar(186, 66, 9, '#c9a8ff', 'rgba(201,168,255,0.95)');
      drawStar(62, 98, 7, '#ffffff', 'rgba(255,255,255,0.9)');
      drawStar(196, 100, 7, '#9ff7e4', 'rgba(159,247,228,0.9)');
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 远景糖果条纹塔：分段圆台交替配色 + 金环 + 尖顶/圆顶 + 暖金窗点 */
function addCandyTower(
  parts: ColoredPart[],
  bodyA: number,
  bodyB: number,
  roof: number,
  trim: number,
  win: number,
  x: number,
  baseY: number,
  w: number,
  h: number,
): void {
  const segs = 4;
  const segH = h / segs;
  for (let i = 0; i < segs; i += 1) {
    const taper = 1 - i * 0.08;
    addCyl(parts, i % 2 === 0 ? bodyA : bodyB, w * 0.5 * taper, w * 0.54 * taper, segH, 10, x, baseY + (i + 0.5) * segH, 0);
  }
  addCyl(parts, trim, w * 0.42, w * 0.48, 0.24, 10, x, baseY + h + 0.1, 0);
  addCone(parts, roof, w * 0.46, h * 0.32, 10, x, baseY + h + h * 0.16 + 0.18, 0);
  addSphere(parts, win, w * 0.1, x, baseY + h + h * 0.34 + 0.16, 0, 1, 1, 1, 8, 6);
  for (let r = 0; r < 2; r += 1) {
    for (let k = -1; k <= 1; k += 1) {
      if ((r + k) % 3 === 2) continue;
      addBox(parts, win, w * 0.12, segH * 0.3, 0.08, x + k * w * 0.22, baseY + (r + 0.55) * segH * 2, 0.42 * w * 0.5 + 0.02);
    }
  }
}

/** 远景圆顶玻璃观景厅：珍珠底座 + 玻璃圆顶 + 金环 + 暖金窗点 */
function addDomeHall(
  parts: ColoredPart[],
  body: number,
  glass: number,
  trim: number,
  win: number,
  x: number,
  baseY: number,
  w: number,
  h: number,
  d: number,
): void {
  addBox(parts, body, w, h, d, x, baseY + h / 2, 0);
  addCyl(parts, trim, w * 0.46, w * 0.48, 0.2, 12, x, baseY + h + 0.06, 0);
  addSphere(parts, glass, w * 0.4, x, baseY + h + 0.1, 0, 1, 0.82, 0.92, 12, 8);
  addCyl(parts, trim, w * 0.06, w * 0.08, 0.6, 6, x, baseY + h + w * 0.4 + 0.2, 0);
  addOcta(parts, win, w * 0.09, x, baseY + h + w * 0.4 + 0.62, 0, 1, 1.2, 1);
  const cols = Math.max(1, Math.floor(w / 1.7));
  const rows = Math.max(1, Math.floor(h / 2.6));
  for (let r = 0; r < rows; r += 1) {
    for (let cc = 0; cc < cols; cc += 1) {
      if ((r + cc) % 3 === 2) continue;
      const wy = baseY + 1.4 + r * 2.3;
      if (wy > baseY + h - 0.9) continue;
      const wx = x + (cc - (cols - 1) / 2) * (w / cols);
      addBox(parts, win, Math.min(0.72, (w / cols) * 0.4), 0.86, 0.08, wx, wy, d / 2 + 0.05);
    }
  }
}

/** 浮空岛：淡紫/薄荷顶面 + 倒锥岩体 + 金边环 */
function addFloatingIsland(
  parts: ColoredPart[],
  top: number,
  rock: number,
  trim: number,
  x: number,
  y: number,
  r: number,
): void {
  addSphere(parts, top, r, x, y, 0, 1.28, 0.32, 0.92, 14, 8);
  const h = r * 1.05;
  addCone(parts, rock, r * 0.82, h, 7, x, y - h * 0.5 - r * 0.12, 0, Math.PI, 0, 0);
  addCyl(parts, trim, r * 0.72, r * 0.78, 0.16, 12, x, y + r * 0.14, 0);
  addSphere(parts, trim, r * 0.12, x - r * 0.5, y + r * 0.34, 0.2, 1, 1, 1, 8, 6);
}

/* ---------------------------- 主题道具几何 ---------------------------- */

function createSkyportPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 圆顶玻璃观景台（奶白底座 + 青蓝玻璃穹顶 + 暖金窗点）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0xe6f8ff, 1.9, 2.12, 0.46, 16, 0, 0.23, 0);
    addCyl(p, 0x9fe8ff, 1.62, 1.82, 1.5, 16, 0, 1.21, 0);
    addCyl(p, 0xffe066, 1.74, 1.74, 0.18, 16, 0, 2.04, 0);
    addSphere(p, 0x67ccff, 1.5, 0, 2.12, 0, 1, 0.86, 1, 16, 10);
    addSphere(p, 0x9fe8ff, 0.9, -0.36, 2.66, 0.34, 1, 0.5, 0.8, 10, 7);
    addCyl(p, 0xffe066, 0.16, 0.22, 0.34, 8, 0, 3.48, 0);
    addOcta(p, 0xffe066, 0.3, 0, 3.82, 0, 1, 1.2, 1);
    for (let i = -2; i <= 2; i += 1) {
      const a = i * 0.36;
      addBox(p, 0xffe066, 0.22, 0.34, 0.08, Math.sin(a) * 1.66, 1.18, Math.cos(a) * 1.66);
    }
    addCyl(p, 0x24c8ff, 0.36, 0.46, 0.16, 12, 0, 2.22, 0);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 浮空岛 + 透明水晶灌木 + 迷你玻璃亭
  {
    const p: ColoredPart[] = [];
    addFloatingIsland(p, 0x9fe8ff, 0x3f8fe0, 0xffe066, 0, 0.95, 1.75);
    addCyl(p, 0xe6f8ff, 0.62, 0.72, 0.9, 12, 0.15, 1.72, 0);
    addSphere(p, 0x67ccff, 0.66, 0.15, 2.14, 0, 1, 0.72, 1, 12, 8);
    addCyl(p, 0xffe066, 0.68, 0.72, 0.1, 12, 0.15, 2.14, 0);
    for (const [cx, cz, h, col] of [
      [-0.92, 0.36, 1.1, 0x24c8ff],
      [-1.12, -0.2, 0.78, 0x9fe8ff],
      [0.92, -0.3, 0.95, 0xffe066],
      [0.72, 0.52, 0.68, 0x5fc8f5],
    ] as const) {
      addCyl(p, 0xffffff, 0.05, 0.08, h * 0.45, 6, cx, 1.18 + h * 0.22, cz);
      addOcta(p, col, 0.26, cx, 1.18 + h * 0.62, cz, 0.8, 1.4, 0.8);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 2: 青蓝条纹塔（青白交替 + 青蓝尖顶 + 金色星灯）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0xe6f8ff, 1.0, 1.16, 0.42, 12, 0, 0.21, 0);
    addCandyTower(p, 0x5fc8f5, 0xe6f8ff, 0x9fe8ff, 0xffe066, 0xffe066, 0, 0.42, 1.85, 4.2);
    addOcta(p, 0x24c8ff, 0.22, -0.72, 1.7, 0.62, 0.9, 1.2, 0.9);
    addOcta(p, 0xffe066, 0.18, 0.78, 1.28, 0.58, 0.9, 1.2, 0.9);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 星芒风铃拱门（白瓷双柱 + 金环 + 青/金/白星形风铃）
  {
    const p: ColoredPart[] = [];
    for (const side of [-1, 1]) {
      addCyl(p, 0xe6f8ff, 0.13, 0.17, 3.2, 8, side * 1.05, 1.6, 0);
      addCyl(p, 0xffe066, 0.22, 0.24, 0.16, 10, side * 1.05, 0.1, 0);
      addCyl(p, 0xffe066, 0.19, 0.2, 0.14, 10, side * 1.05, 3.22, 0);
    }
    addCyl(p, 0xe6f8ff, 0.12, 0.12, 2.36, 8, 0, 3.56, 0, 0, 0, Math.PI / 2);
    addCyl(p, 0xffe066, 0.1, 0.1, 0.5, 8, 0, 3.56, 0, 0, 0, Math.PI / 2);
    addOcta(p, 0xffe066, 0.34, 0, 4.08, 0, 1, 1.25, 1);
    for (const [cx, len, col] of [
      [-0.62, 0.72, 0x24c8ff],
      [-0.12, 1.05, 0xffe066],
      [0.42, 0.84, 0x9fe8ff],
      [0.78, 0.58, 0x5fc8f5],
    ] as const) {
      addCyl(p, 0x9fe8ff, 0.025, 0.025, len, 5, cx, 3.56 - len / 2, 0);
      addOcta(p, col, 0.16, cx, 3.56 - len - 0.08, 0, 0.8, 1.35, 0.8);
    }
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createSunsetPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 层叠圆润台地（赤褐 → 橙红 → 琥珀描边光）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x9c3c34, 2.1, 2.4, 0.7, 16, 0, 0.35, 0);
    addSphere(p, 0xc24f3a, 1.85, 0, 0.95, 0, 1.18, 0.46, 1.0, 16, 9);
    addCyl(p, 0xf28b52, 1.45, 1.65, 0.34, 16, 0, 1.5, 0);
    addSphere(p, 0xe26a45, 1.3, 0.08, 1.92, 0, 1.15, 0.44, 0.98, 14, 9);
    addCyl(p, 0xffe36e, 0.92, 1.05, 0.28, 14, 0.1, 2.36, 0);
    addSphere(p, 0xff8a3d, 0.86, 0.1, 2.66, 0, 1.1, 0.4, 0.95, 12, 8);
    addOcta(p, 0xffe36e, 0.24, -0.52, 2.92, 0.24, 0.9, 1.3, 0.9);
    addOcta(p, 0xff8a3d, 0.2, 0.54, 2.86, -0.18, 0.9, 1.25, 0.9);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 琥珀水晶花/仙人掌（赤褐沙丘 + 琥珀茎 + 珊瑚花 + 金晶）
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0xe98f58, 1.3, 0, 0.16, 0, 1.24, 0.42, 1.0, 12, 8);
    addCyl(p, 0xff8a3d, 0.3, 0.4, 2.7, 10, 0, 1.5, 0);
    addSphere(p, 0xffe36e, 0.32, 0, 2.86, 0, 1, 0.82, 1, 12, 8);
    addCyl(p, 0xf28b52, 0.17, 0.2, 1.05, 8, -0.62, 1.95, 0);
    addCyl(p, 0xf28b52, 0.17, 0.17, 0.46, 8, -0.42, 1.58, 0, 0, 0, Math.PI / 2);
    addCyl(p, 0xffe36e, 0.16, 0.2, 0.92, 8, 0.6, 2.32, 0);
    addCyl(p, 0xffe36e, 0.16, 0.16, 0.44, 8, 0.4, 1.92, 0, 0, 0, Math.PI / 2);
    addSphere(p, 0xffe36e, 0.2, 0, 3.16, 0, 1, 1, 1, 10, 7);
    addSphere(p, 0xffd7a0, 0.08, 0, 3.22, 0.14, 1, 1, 1, 8, 6);
    addOcta(p, 0xff8a3d, 0.24, -0.62, 2.62, 0, 0.85, 1.3, 0.85);
    addOcta(p, 0xffd7a0, 0.2, 0.6, 2.94, 0, 0.85, 1.3, 0.85);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 漂浮天灯杆（赤褐灯柱 + 暖金灯笼 + 珊瑚灯帽）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x9c3c34, 0.16, 0.22, 3.4, 8, 0, 1.7, 0);
    addCyl(p, 0xffe36e, 0.28, 0.3, 0.14, 10, 0, 0.09, 0);
    addCyl(p, 0xffe36e, 0.26, 0.28, 0.14, 10, 0, 3.4, 0);
    addCyl(p, 0xc24f3a, 0.09, 0.09, 2.2, 8, 0, 3.5, 0, 0, 0, Math.PI / 2);
    for (const [cx, cy, r] of [
      [-0.86, 2.98, 0.28],
      [-0.22, 3.16, 0.34],
      [0.5, 3.02, 0.3],
      [1.02, 2.86, 0.24],
    ] as const) {
      addCyl(p, 0xffe36e, 0.03, 0.03, 0.34, 5, cx, cy + r + 0.24, 0);
      addCyl(p, 0xffe36e, r, r * 0.9, r * 1.5, 10, cx, cy, 0);
      addSphere(p, 0xf28b52, r * 0.92, cx, cy + r * 0.78, 0, 1, 0.42, 1, 10, 6);
      addSphere(p, 0xfff4c2, r * 0.52, cx, cy - r * 0.1, r * 0.6, 1, 1, 0.5, 8, 6);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 3: 灯笼图腾（层叠灯笼柱 + 暖金发光窗格）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x9c3c34, 0.46, 0.58, 0.7, 10, 0, 0.35, 0);
    addCyl(p, 0xc24f3a, 0.3, 0.38, 2.6, 8, 0, 1.75, 0);
    for (const [y, w] of [
      [1.05, 1.15],
      [1.95, 1.45],
      [2.85, 1.15],
    ] as const) {
      addBox(p, 0xf28b52, w, 0.58, w * 0.72, 0, y, 0);
      addBox(p, 0xffe36e, w * 0.72, 0.4, w * 0.78, 0, y, 0.02);
      addBox(p, 0xff8a3d, w * 0.92, 0.1, w * 0.76, 0, y + 0.32, 0);
      addBox(p, 0x9c3c34, w * 0.96, 0.1, w * 0.8, 0, y - 0.32, 0);
    }
    addCyl(p, 0xffe36e, 0.22, 0.3, 0.22, 8, 0, 3.42, 0);
    addOcta(p, 0xffe36e, 0.34, 0, 3.8, 0, 1, 1.3, 1);
    addOcta(p, 0xff8a3d, 0.2, 0, 4.16, 0, 0.9, 1.25, 0.9);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createJadePropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 发光蘑菇丛（青白柄 + 薄荷/靛蓝伞盖 + 淡紫晶斑）
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0x4652ac, 1.35, 0, 0.14, 0, 1.2, 0.36, 1.0, 12, 8);
    const shrooms: readonly (readonly [number, number, number, number, number])[] = [
      [0, 0.16, 2.3, 1.12, 0x9ff7e4],
      [-0.86, 0.22, 1.35, 0.72, 0x5ef2d6],
      [0.82, -0.12, 1.7, 0.82, 0x7f8fe8],
      [0.46, 0.52, 0.95, 0.52, 0xc9b8ff],
    ];
    for (const [mx, mz, h, cap, color] of shrooms) {
      addCyl(p, 0xe8fff8, 0.13 + cap * 0.1, 0.2 + cap * 0.12, h, 8, mx, 0.3 + h / 2, mz);
      addSphere(p, color, cap, mx, 0.3 + h + cap * 0.1, mz, 1.18, 0.62, 1.18, 12, 8);
      addSphere(p, 0xe8fff8, cap * 0.24, mx - cap * 0.36, 0.3 + h + cap * 0.36, mz + cap * 0.4, 1, 0.7, 0.6, 8, 6);
      addSphere(p, 0xc9a8ff, cap * 0.16, mx + cap * 0.3, 0.3 + h + cap * 0.38, mz + cap * 0.46, 1, 0.7, 0.6, 8, 6);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 1: 巨型莲叶 + 水晶莲（靛蓝叶面 + 薄荷/淡紫花瓣 + 金蕊）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x4652ac, 0.16, 0.22, 1.1, 8, -0.4, 0.55, 0);
    addCyl(p, 0x6d6fd6, 1.55, 1.35, 0.16, 16, -0.4, 1.16, 0, 0.1, 0, 0);
    addCyl(p, 0x9ff7e4, 0.5, 0.62, 0.12, 12, -0.4, 1.28, 0);
    addCyl(p, 0x6d6fd6, 0.12, 0.18, 0.9, 8, 0.86, 0.45, 0.2);
    addSphere(p, 0x4652ac, 0.82, 0.86, 0.92, 0.2, 1.1, 0.22, 1.0, 12, 8);
    // 莲花瓣
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = 0.86 + Math.cos(a) * 0.36;
      const pz = 0.2 + Math.sin(a) * 0.36;
      const petal = new THREE.ConeGeometry(0.24, 0.86, 6);
      petal.rotateZ(Math.cos(a) * 0.42);
      petal.rotateX(-Math.sin(a) * 0.42);
      petal.translate(px, 1.5, pz);
      p.push({ geo: petal, color: i % 2 === 0 ? 0xc9b8ff : 0x9ff7e4 });
    }
    addSphere(p, 0xffe066, 0.22, 0.86, 1.42, 0.2, 1, 0.85, 1, 10, 7);
    addOcta(p, 0xe8fff8, 0.18, 0.86, 1.72, 0.2, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 珍珠芦苇丛（细长青白杆 + 发光穗尖）
  {
    const p: ColoredPart[] = [];
    addSphere(p, 0x4652ac, 1.15, 0, 0.12, 0, 1.15, 0.3, 1.0, 12, 8);
    const reeds: readonly (readonly [number, number, number, number])[] = [
      [-0.7, 0.1, 3.5, 0x5ef2d6],
      [-0.38, -0.28, 4.1, 0x9ff7e4],
      [0, 0.12, 4.6, 0xffe066],
      [0.36, -0.18, 3.8, 0x9ff7e4],
      [0.72, 0.18, 3.2, 0xc9a8ff],
      [0.16, 0.42, 2.8, 0x5ef2d6],
    ];
    for (const [rx, rz, h, color] of reeds) {
      addCyl(p, 0xe8fff8, 0.04, 0.07, h, 6, rx, 0.2 + h / 2, rz, 0, 0, rx * 0.06);
      addSphere(p, color, 0.16, rx + rx * 0.06 * h * 0.5, 0.2 + h + 0.06, rz, 0.8, 1.5, 0.8, 8, 6);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 3: 水晶莲台（靛蓝基座 + 薄荷/淡紫花瓣 + 星芒灯）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x4652ac, 1.15, 1.35, 0.4, 12, 0, 0.2, 0);
    addCyl(p, 0x5ef2d6, 0.86, 1.0, 0.3, 12, 0, 0.52, 0);
    addCyl(p, 0x9ff7e4, 0.62, 0.76, 0.24, 12, 0, 0.8, 0);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const px = Math.cos(a) * 0.64;
      const pz = Math.sin(a) * 0.64;
      const petal = new THREE.ConeGeometry(0.24, 1.3, 5);
      petal.rotateZ(Math.cos(a) * 0.5);
      petal.rotateX(-Math.sin(a) * 0.5);
      petal.translate(px, 1.55, pz);
      p.push({ geo: petal, color: i % 2 === 0 ? 0xc9b8ff : 0x7f8fe8 });
    }
    addOcta(p, 0xc9a8ff, 0.42, 0, 2.1, 0, 0.85, 1.35, 0.85);
    addOcta(p, 0xe8fff8, 0.26, 0.5, 1.72, 0.22, 0.85, 1.3, 0.85);
    addOcta(p, 0x5ef2d6, 0.24, -0.48, 1.62, -0.2, 0.85, 1.3, 0.85);
    addCyl(p, 0xffe066, 0.07, 0.1, 0.5, 6, 0, 2.62, 0);
    addOcta(p, 0xffe066, 0.28, 0, 2.96, 0, 1, 1.3, 1);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

/* ---------------------------- 主题远景层 ---------------------------- */

interface FarLayerGeo {
  readonly geo: THREE.BufferGeometry;
  readonly z: number;
}

/** 远景层叠圆润台地：梅紫/玫红主体 + 琥珀描边光 */
function addFarMesa(
  parts: ColoredPart[],
  body: number,
  mid: number,
  rim: number,
  x: number,
  w: number,
  h: number,
  d: number,
): void {
  addCyl(parts, body, w * 0.5, w * 0.58, h * 0.52, 12, x, h * 0.26, 0);
  addSphere(parts, body, w * 0.5, x, h * 0.5, 0, 1.06, 0.3, d / w, 14, 8);
  addCyl(parts, mid, w * 0.38, w * 0.46, h * 0.26, 12, x, h * 0.68, 0);
  addSphere(parts, mid, w * 0.38, x, h * 0.8, 0, 1.06, 0.3, d / w, 12, 8);
  addCyl(parts, rim, w * 0.24, w * 0.32, h * 0.14, 10, x, h * 0.92, 0);
  addSphere(parts, rim, w * 0.24, x, h * 0.99, 0, 1.06, 0.28, d / w, 10, 7);
}

function createSkyportFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：青蓝纸雕城市剪影（条纹塔 + 圆顶观景厅 + 浮空岛）
  {
    const p: ColoredPart[] = [];
    const xs = [-54, -42, -30, -18, -6, 6, 18, 30, 42, 54];
    const hs = [14, 19, 11, 16, 10, 15, 20, 12, 17, 13];
    const ws = [6.5, 7.5, 6, 7, 6, 7, 7.5, 6, 7, 6.5];
    for (let i = 0; i < xs.length; i += 1) {
      if (i % 3 === 1) {
        addCandyTower(p, 0x3f8fe0, 0x59b6f0, 0x2f73c8, 0xffe066, 0xffe066, xs[i], 0, ws[i], hs[i]);
      } else {
        addDomeHall(p, 0x2f73c8, 0x59b6f0, 0xffe066, 0xffe066, xs[i], 0, ws[i] * 1.15, hs[i] * 0.62, 5.5);
      }
    }
    addFloatingIsland(p, 0x59b6f0, 0x2f73c8, 0xffe066, -26, 20, 6.5);
    addFloatingIsland(p, 0x59b6f0, 0x2f73c8, 0xffe066, 28, 22, 7.2);
    addFloatingIsland(p, 0x3f8fe0, 0x2f73c8, 0xffe066, 0, 24, 5.4);
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：浅青/珍珠玻璃高塔 + 圆顶 + 浮空岛
  {
    const p: ColoredPart[] = [];
    const xs = [-58, -45, -32, -19, -7, 7, 19, 32, 45, 58];
    const hs = [10, 15, 18, 12, 16, 19, 13, 17, 14, 10];
    const ws = [7.5, 8, 8.5, 7.5, 8, 8.5, 7.5, 8.5, 7.5, 7];
    for (let i = 0; i < xs.length; i += 1) {
      if (i % 3 === 0) {
        addCandyTower(p, 0x59b6f0, 0xe6f8ff, 0x24c8ff, 0xffe066, 0xffe066, xs[i], 0, ws[i], hs[i] * 0.86);
      } else {
        addDomeHall(p, 0x3f8fe0, 0x9fe8ff, 0xffe066, 0xffe066, xs[i], 0, ws[i] * 1.2, hs[i] * 0.7, 6);
      }
    }
    addFloatingIsland(p, 0x9fe8ff, 0x3f8fe0, 0xffe066, -30, 16, 5.2);
    addFloatingIsland(p, 0xe6f8ff, 0x3f8fe0, 0xffe066, 26, 18, 6);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：路外低矮浮空码头平台 + 玻璃亭 + 水晶灌木
  {
    const p: ColoredPart[] = [];
    const xs = [-56, -44, -33, -23, -15, 15, 23, 33, 44, 56];
    const hs = [7, 9, 6, 8, 5, 5, 8, 6, 9, 7];
    for (let i = 0; i < xs.length; i += 1) {
      if (i % 2 === 0) {
        addFloatingIsland(p, 0xe6f8ff, 0x2f73c8, 0x24c8ff, xs[i], 3.4, 4.6 + (i % 3) * 0.7);
        addDomeHall(p, 0x3f8fe0, 0x9fe8ff, 0xffe066, 0xffe066, xs[i], 3.6, 5.2, hs[i] * 0.42, 3.4);
      } else {
        addCandyTower(p, 0x59b6f0, 0xffffff, 0x5fc8f5, 0xffe066, 0xffe066, xs[i], 0, 5.2, hs[i]);
      }
    }
    for (const [cx, cy, col] of [
      [-38, 7.4, 0x24c8ff],
      [-20, 6.4, 0xffe066],
      [20, 6.4, 0x24c8ff],
      [38, 7.4, 0xffe066],
    ] as const) {
      addOcta(p, col, 0.9, cx, cy, 0, 0.8, 1.5, 0.8);
      addOcta(p, 0x9fe8ff, 0.55, cx + 0.7, cy - 0.3, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createSunsetFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：层叠圆润台地（赤褐 → 橙红 → 琥珀描边光）
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -32, -10, 12, 34, 54];
    const ws = [24, 22, 20, 22, 22, 22];
    const hs = [10, 14, 9, 13, 15, 10];
    for (let i = 0; i < xs.length; i += 1) {
      addFarMesa(p, 0x9c3c34, 0xc24f3a, i % 2 === 0 ? 0xffe36e : 0xf28b52, xs[i], ws[i], hs[i], 8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：水晶峡谷孤峰（赤褐/橙红峰体 + 琥珀描边光）
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -37, -25, -13, 13, 25, 37, 50];
    const hs = [11, 16, 12, 9, 10, 15, 12, 10];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      addCyl(p, 0xc24f3a, 2.4 + (i % 2) * 0.8, 4.0 + (i % 2) * 0.9, h * 0.72, 7, xs[i], h * 0.36, 0);
      addCone(p, 0xe26a45, 2.5 + (i % 2) * 0.7, h * 0.5, 7, xs[i], h * 0.72 + h * 0.25, 0);
      addOcta(p, 0xffe36e, 0.8 + (i % 2) * 0.3, xs[i], h * 1.08, 0, 0.8, 1.5, 0.8);
      addOcta(p, 0xff8a3d, 0.55, xs[i] + 1.3, h * 0.92, 0, 0.8, 1.4, 0.8);
      addCyl(p, 0xf28b52, 2.9, 3.4, 0.7, 7, xs[i], h * 0.08, 0);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：两侧圆润岩台 + 漂浮天灯 + 琥珀水晶花
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.2 + (i % 3) * 1.7;
      addCyl(p, 0x9c3c34, 4.6, 5.4, h, 12, xs[i], h / 2, 0);
      addSphere(p, 0xc24f3a, 4.5, xs[i], h, 0, 1.08, 0.34, 0.72, 14, 8);
      addCyl(p, 0xf28b52, 3.4, 4.0, 0.8, 12, xs[i], h + 0.62, 0);
      addSphere(p, 0xffe36e, 3.0, xs[i], h + 1.0, 0, 1.06, 0.26, 0.68, 12, 7);
    }
    for (const [lx, ly] of [
      [-34, 9.2],
      [-14, 10.4],
      [16, 9.8],
      [36, 8.8],
      [0, 12.2],
    ] as const) {
      addSphere(p, 0xffe36e, 1.1, lx, ly, 0, 0.9, 1.15, 0.9, 10, 8);
      addCone(p, 0xf28b52, 1.15, 0.7, 8, lx, ly + 1.15, 0);
      addSphere(p, 0xfff4c2, 0.55, lx, ly - 0.1, 0.7, 1, 1, 0.5, 8, 6);
    }
    for (const [cx, col] of [
      [-40, 0xff8a3d],
      [-25, 0xffe36e],
      [25, 0xff8a3d],
      [40, 0xffe36e],
    ] as const) {
      addOcta(p, col, 1.0, cx, 7.4, 0, 0.8, 1.5, 0.8);
      addOcta(p, 0xf28b52, 0.6, cx + 0.9, 7.0, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createJadeFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：层叠水晶山峰（靛蓝/蓝紫 + 薄荷峰尖）
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -36, -22, -8, 6, 20, 34, 48, 58];
    const hs = [15, 22, 17, 13, 18, 14, 21, 16, 12];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      const w = 8 + (i % 2) * 2;
      addCone(p, i % 2 === 0 ? 0x303a8f : 0x4a55b8, w, h, 5, xs[i], h / 2, 0);
      addCone(p, 0x6d6fd6, w * 0.52, h * 0.36, 5, xs[i], h * 0.82, 0);
      addOcta(p, 0x9ff7e4, w * 0.2, xs[i], h * 0.99, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：巨型莲叶 + 发光蘑菇 + 瀑布光带
  {
    const p: ColoredPart[] = [];
    for (const [lx, ly, r] of [
      [-42, 2.2, 8],
      [-18, 1.6, 6.5],
      [22, 2.4, 8.5],
      [46, 1.8, 6.5],
    ] as const) {
      addCyl(p, 0x303a8f, r * 0.24, r * 0.34, ly, 10, lx, ly / 2, 0);
      addCyl(p, 0x6d6fd6, r, r * 0.82, 0.7, 16, lx, ly + 0.3, 0);
      addCyl(p, 0x9ff7e4, r * 0.4, r * 0.52, 0.2, 12, lx, ly + 0.72, 0);
    }
    for (const [mx, mh, mw, col] of [
      [-32, 9.5, 3.2, 0x5ef2d6],
      [-6, 11.5, 3.8, 0x9ff7e4],
      [30, 10.5, 3.4, 0x5ef2d6],
      [50, 8.5, 2.8, 0xc9b8ff],
    ] as const) {
      addCyl(p, 0xe8fff8, mw * 0.18, mw * 0.26, mh, 8, mx, mh / 2, 0);
      addSphere(p, col, mw, mx, mh + mw * 0.16, 0, 1.2, 0.62, 1.05, 12, 8);
      addSphere(p, 0xe8fff8, mw * 0.22, mx - mw * 0.4, mh + mw * 0.46, 0.3, 1, 0.7, 0.7, 8, 6);
      addSphere(p, 0xc9a8ff, mw * 0.16, mx + mw * 0.34, mh + mw * 0.48, 0.4, 1, 0.7, 0.7, 8, 6);
    }
    // 瀑布光带
    addBox(p, 0xe8fff8, 2.0, 9.5, 0.5, -20, 5.2, 4.2);
    addBox(p, 0x9ff7e4, 1.0, 8.2, 0.5, -20, 4.6, 4.5);
    addBox(p, 0x5ef2d6, 0.5, 6.8, 0.5, -19.6, 4.0, 4.8);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：靛蓝莲叶小岛 + 芦苇 + 发光蘑菇 + 水晶莲
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const r = 4.4 + (i % 2) * 1.5;
      addCyl(p, 0x303a8f, r * 0.35, r * 0.5, 2.2, 10, xs[i], 1.1, 0);
      addCyl(p, 0x6d6fd6, r, r * 0.84, 0.65, 16, xs[i], 2.5, 0);
      addCyl(p, 0x9ff7e4, r * 0.42, r * 0.54, 0.18, 12, xs[i], 2.9, 0);
      addSphere(p, 0x5ef2d6, r * 0.28, xs[i] + r * 0.3, 3.35, 0.4, 1, 0.8, 1, 8, 6);
    }
    for (const [px, ph, col] of [
      [-45, 7.2, 0x5ef2d6],
      [-34, 8.4, 0x9ff7e4],
      [-24, 6.6, 0xffe066],
      [24, 7.0, 0x5ef2d6],
      [34, 8.6, 0x9ff7e4],
      [45, 6.8, 0xc9a8ff],
    ] as const) {
      addCyl(p, 0xe8fff8, 0.14, 0.2, ph, 7, px, 2.9 + ph / 2, 0);
      addOcta(p, col, 0.8, px, 2.9 + ph + 0.5, 0, 0.8, 1.4, 0.8);
      addOcta(p, 0xe8fff8, 0.45, px + 0.7, 2.9 + ph * 0.72, 0, 0.8, 1.35, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

/** 圆润多瓣云朵（顶点色：顶部白、底部浅蓝，乘主题 cloud 色） */
function createCloudGeometry(): THREE.BufferGeometry {
  const p: ColoredPart[] = [];
  addSphere(p, 0xffffff, 1.0, 0, 0.1, 0, 1.1, 0.9, 0.8, 12, 9);
  addSphere(p, 0xffffff, 0.78, -0.95, -0.05, 0.05, 1.0, 0.82, 0.75, 10, 8);
  addSphere(p, 0xffffff, 0.72, 0.95, -0.02, 0.02, 1.0, 0.8, 0.75, 10, 8);
  addSphere(p, 0xffffff, 0.58, 0.35, 0.42, -0.05, 1.0, 0.85, 0.75, 10, 8);
  addSphere(p, 0xd8ecff, 0.62, -0.4, -0.24, 0, 1.15, 0.62, 0.8, 10, 8);
  addSphere(p, 0xd8ecff, 0.5, 0.6, -0.28, 0.04, 1.1, 0.6, 0.78, 10, 8);
  addSphere(p, 0xbfe4ff, 0.4, -0.05, -0.36, 0.02, 1.1, 0.55, 0.75, 8, 6);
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

    // 左侧四角星徽记（棱镜星旅母题：极光青 → 珍珠白 → 棱镜粉）
    c.save();
    c.translate(margin + h * 0.34, height / 2 + 2);
    const starGrad = c.createLinearGradient(0, -h * 0.24, 0, h * 0.24);
    starGrad.addColorStop(0, '#5cf2e0');
    starGrad.addColorStop(0.5, '#f7f4ff');
    starGrad.addColorStop(1, '#ff7ac8');
    c.fillStyle = starGrad;
    c.strokeStyle = '#231a3f';
    c.lineWidth = 4;
    c.beginPath();
    const rOut = h * 0.25;
    const rIn = h * 0.085;
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) c.moveTo(sx, sy);
      else c.lineTo(sx, sy);
    }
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
  /** 平台中央的立体金色星徽（无生物） */
  readonly emblem: THREE.Group;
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
  /** 一排可含多条陷阱道（刺毯 / 星刺回廊），按车道绑定独立槽位 */
  readonly traps: readonly { readonly lane: number; readonly slot: TrapSlot }[];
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
  private readonly geoPylonStar: THREE.BufferGeometry;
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

  private readonly gemOuterGeo: THREE.BufferGeometry;
  private readonly gemInnerGeo: THREE.BufferGeometry;
  private readonly gemOuterMat: THREE.MeshPhysicalMaterial;
  private readonly gemInnerMat: THREE.MeshBasicMaterial;
  private readonly gemAuraTexture: THREE.CanvasTexture;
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
  private readonly playerGoldMat: THREE.MeshStandardMaterial;
  private readonly playerGoggleMat: THREE.MeshBasicMaterial;
  private readonly playerFinMat: THREE.MeshPhysicalMaterial;
  private readonly playerBladeBackingMat: THREE.MeshBasicMaterial;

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
  private weaponGlow: number = PRISM.cyan;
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
    this.gemAuraTexture = this.track(createGemAuraTexture());

    this.fog = new THREE.Fog(0xffffff, 62, 164);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8);
    this.sun.position.set(-8, 18, 8);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(this.hemi, this.sun, this.ambient, this.root);
    scene.fog = this.fog;

    this.geoBox = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.geoPole = this.track(new THREE.CylinderGeometry(0.09, 0.13, 1, 8));
    this.geoPylonStar = this.track(createStarPrismGeometry(4, 0.3, 0.11, 0.12));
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

    // 路边星灯柱：珍珠白细杆 + 金环 + 四角星形灯顶（按主题换色）
    for (const side of [-1, 1]) {
      for (let i = 0; i < PYLON_SLOTS_PER_SIDE; i += 1) {
        const group = new THREE.Group();
        const base = new THREE.Mesh(this.geoBox, this.pylonPoleMat);
        base.position.y = 0.06;
        base.scale.set(0.34, 0.12, 0.34);
        group.add(base);
        const pole = new THREE.Mesh(this.geoPole, this.pylonPoleMat);
        pole.position.y = 0.95;
        pole.scale.set(1, 1.9, 1);
        group.add(pole);
        const collar = new THREE.Mesh(this.geoBox, this.pylonPoleMat);
        collar.position.y = 1.88;
        collar.scale.set(0.3, 0.1, 0.3);
        group.add(collar);
        const lamp = new THREE.Mesh(this.geoPylonStar, this.pylonLampMat);
        lamp.position.y = 2.24;
        lamp.scale.setScalar(0.95);
        group.add(lamp);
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

    // 敌人共享几何与材质：软糖星兽三款暖色变体；≥ELITE_ENEMY_LEVEL 为暮星甲兽
    this.enemyNormalGeos = [
      this.track(buildJellyEnemyGeometry(PRISM.coral)),
      this.track(buildJellyEnemyGeometry(PRISM.pink)),
      this.track(buildJellyEnemyGeometry(PRISM.lavender)),
    ];
    this.enemyEliteGeo = this.track(buildEliteEnemyGeometry());
    this.enemyNormalMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.24,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        emissive: PRISM.pink,
        emissiveIntensity: 0.12,
      }),
    );
    this.enemyEliteMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.3,
        metalness: 0.02,
        clearcoat: 0.92,
        clearcoatRoughness: 0.16,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.1,
      }),
    );

    this.trapBaseMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x24163a,
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.22,
        flatShading: true,
      }),
    );
    this.trapSpikeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x7a1e12,
        emissiveIntensity: 0.36,
        roughness: 0.24,
        metalness: 0.24,
        flatShading: true,
      }),
    );

    // 宝石共享几何与材质：高饱和棱镜切面水晶 + 洋红晶体心 + 有色光晕
    this.gemOuterGeo = this.track(applyPrismGemGradient(new THREE.OctahedronGeometry(0.46, 0)));
    this.gemInnerGeo = this.track(new THREE.OctahedronGeometry(0.27, 0));
    this.gemOuterMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0xc21cff,
        emissiveIntensity: 0.3,
        roughness: 0.19,
        metalness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        flatShading: true,
      }),
    );
    this.gemInnerMat = this.track(new THREE.MeshBasicMaterial({ color: 0xff36c4 }));
    this.gemInnerMat.toneMapped = false;
    this.gemHaloMat = this.track(
      new THREE.SpriteMaterial({
        map: this.gemAuraTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.NormalBlending,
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
        color: 0x273a9a,
        emissive: 0x1b2a6b,
        emissiveIntensity: 0.5,
        roughness: 0.24,
        metalness: 0.16,
      }),
    );
    this.jumpPadTrimMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xe8fbff,
        emissive: 0xffe066,
        emissiveIntensity: 0.5,
        roughness: 0.22,
        metalness: 0.28,
      }),
    );
    this.jumpPadDarkMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1b1430,
        emissive: 0x140f28,
        emissiveIntensity: 0.18,
        roughness: 0.36,
        metalness: 0.5,
      }),
    );
    this.jumpPadFaceMat = this.track(new THREE.MeshBasicMaterial({ map: this.jumpPadTex }));
    this.jumpPadFaceMat.toneMapped = false;
    this.jumpPadRingGeo = this.track(new THREE.RingGeometry(1.02, 1.32, 36));
    this.jumpPadRingGeo.rotateX(-Math.PI / 2);
    this.jumpPadGlowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x24c8ff,
        transparent: true,
        opacity: 0.74,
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
        color: 0x24c8ff,
        map: this.flashTexture,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.jumpPadGlowPlaneMat.toneMapped = false;

    // 角色材质：珍珠白/淡紫陶瓷甲 + 深靛软胶内衬 + 暖金细边 + 半透明棱镜树脂
    // 三款刀身共享顶点色渐变（青→粉 / 奶油→金→珊瑚 / 淡紫→粉→青），按武器叠加自发光
    this.bladeMats = WEAPONS.map((weapon) =>
      this.track(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          emissive: weapon.glow,
          emissiveIntensity: 0.36,
          vertexColors: true,
          roughness: 0.12,
          metalness: 0.06,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        }),
      ),
    );
    this.bladeEdgeMats = WEAPONS.map((weapon) => {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: weapon.edge,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        }),
      );
      mat.toneMapped = false;
      return mat;
    });
    // 暖金护手/握柄/柄尾 + 淡紫描边背衬
    this.bladeGuardMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.gold,
        emissive: PRISM.gold,
        emissiveIntensity: 0.22,
        roughness: 0.24,
        metalness: 0.58,
      }),
    );
    this.bladeGlowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.flashTexture,
        color: PRISM.cyan,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.bladeGlowMat.toneMapped = false;
    this.playerBodyMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.pearl,
        emissive: PRISM.lavender,
        emissiveIntensity: 0.16,
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 1,
        clearcoatRoughness: 0.07,
      }),
    );
    this.playerMaskMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.indigo,
        emissive: PRISM.obsidian,
        emissiveIntensity: 0.18,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.76,
        clearcoatRoughness: 0.18,
      }),
    );
    this.playerCapeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.lavender,
        emissive: PRISM.lavender,
        emissiveIntensity: 0.16,
        roughness: 0.36,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.playerScarfMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.cyan,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.18,
        roughness: 0.34,
      }),
    );
    this.playerTrimMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.cyan }));
    this.playerTrimMat.toneMapped = false;
    this.playerGoldMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.gold,
        emissive: PRISM.gold,
        emissiveIntensity: 0.2,
        roughness: 0.24,
        metalness: 0.58,
      }),
    );
    this.playerGoggleMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.cyan }));
    this.playerGoggleMat.toneMapped = false;
    this.playerFinMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.mint,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.28,
        roughness: 0.1,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
    );
    this.playerBladeBackingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: PRISM.lavender,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      }),
    );
    this.playerBladeBackingMat.toneMapped = false;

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

    // 角色 / Boss 标签：白色粗体深靛描边 + 极光/棱镜光晕，参与场景雾并按距离淡出
    this.playerLabel = this.track(
      new LabelSprite(768, 256, 3.35, 1.12, 100, '#ffffff', '#231a3f', 'rgba(92,242,224,0.65)', null, true),
    );
    this.bossLabel = this.track(
      new LabelSprite(512, 192, 4.1, 1.54, 100, '#ffffff', '#231a3f', 'rgba(255,122,200,0.9)'),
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
    // 陶瓷主甲 / 软胶关节 / 短披肩 / 飘带 / 护目镜 / 星徽 / 鳍冠，按皮肤整体协调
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
    this.playerGoggleMat.color.setHex(skin.trim);
    this.playerFinMat.color.setHex(mixColor(skin.trim, PRISM.pearl, 0.42));
    this.playerFinMat.emissive.setHex(skin.trim);
    this.playerGoldMat.color.setHex(skin.id === 'azure' ? PRISM.gold : skin.trim);
    this.playerBladeBackingMat.color.setHex(mixColor(skin.cape, PRISM.lavender, 0.5));
    this.weaponGlow = weapon.glow;
    // 6 款皮肤统一保留短披肩和两条短飘带，切换时无残留/缺件
    this.capeGroup.visible = true;
    this.scarfRing.visible = true;
    this.scarfL.visible = true;
    this.scarfR.visible = true;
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
      slot.emblem.rotation.set(0, 0, 0);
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
        const traps: { readonly lane: number; readonly slot: TrapSlot }[] = [];
        for (let lane = 0; lane < 3; lane += 1) {
          const hazard = event.slots[lane];
          if (!hazard) continue;
          if (hazard.kind === 'enemy') {
            const labelSlot = this.enemyLabels.find((item) => !item.inUse) ?? this.enemyLabels[0];
            labelSlot.inUse = true;
            const label = labelSlot.label;
            const elite = hazard.level >= ELITE_ENEMY_LEVEL;
            label.setPlate(elite ? ELITE_BADGE_PLATE : NORMAL_BADGE_PLATE);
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
            traps.push({ lane, slot });
          }
        }
        hazards.push({ id: event.id, absD, enemies, traps, resolved: false });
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
      slot.emblem.rotation.set(0, 0, 0);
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
      for (const trap of hazard.traps) {
        trap.slot.active = false;
        trap.slot.group.visible = false;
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
      this.spawnRing(this.playerX, 0.12, 0.2, PRISM.gold, 0.8, 3.2, 0.36);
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
    this.spawnFlash(p.x, p.y + 0.2, p.z, PRISM.cream, 0.52, 1.6, 0.16);
    // 上冲竖直闪光
    this.spawnFlash(p.x, p.y + 0.95, p.z + 0.06, 0xffffff, 0.34, 1.55, 0.2, true);
    this.burst(p.x, p.y + 0.25, p.z, PRISM.gold, 8, 5, 0.46, 0.22, 7);
    this.burst(p.x, p.y + 0.25, p.z, PRISM.pink, 5, 3.9, 0.4, 0.18, 6);
    this.burst(p.x, p.y + 0.2, p.z, 0xffffff, 6, 4.6, 0.3, 0.16, 4);
    this.burst(p.x, p.y + 0.2, p.z, PRISM.cyan, 3, 3.8, 0.28, 0.14, 3);
    // 向上速度线粒子（白/金/青）
    for (let n = 0; n < 6; n += 1) {
      const angle = (n / 6) * Math.PI * 2 + index * 0.5;
      const radius = 0.16 + Math.random() * 0.3;
      const color = n % 3 === 0 ? PRISM.gold : n % 3 === 1 ? 0xffffff : PRISM.mint;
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
        index === total - 1 ? PRISM.gold : this.weaponGlow,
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
    this.spawnRing(p.x, 0.45, p.z, PRISM.pink, 0.55, 2.4, 0.34);
    this.spawnRing(p.x, 0.45, p.z, PRISM.cyan, 0.5, 2.0, 0.3);
    this.spawnFlash(p.x, p.y, p.z, 0xffffff, 0.72, 2.35, 0.22, true);
    this.spawnFlash(p.x, p.y, p.z, PRISM.lavender, 0.6, 2.0, 0.22);
    this.burst(p.x, p.y, p.z, PRISM.pink, 12, 3.8, 0.46, 0.22, 3);
    this.burst(p.x, p.y, p.z, PRISM.lavender, 9, 3.2, 0.42, 0.2, 2);
    this.burst(p.x, p.y, p.z, PRISM.mint, 6, 3.0, 0.4, 0.18, 2);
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
    this.spawnRing(x, 0.16, z, PRISM.cyan, 0.8, 3.5, 0.42);
    this.spawnRing(x, 0.16, z, 0xffffff, 0.55, 2.4, 0.32);
    this.spawnFlash(x, 0.95, z, 0xffffff, 1.05, 2.9, 0.24, true);
    this.spawnFlash(x, 0.95, z, PRISM.mint, 0.95, 2.5, 0.24);
    this.burst(x, 0.7, z, PRISM.cyan, 18, 4.8, 0.5, 0.22, 4);
    this.burst(x, 0.7, z, 0xffffff, 10, 4.0, 0.42, 0.18, 3);
    this.burst(x, 0.7, z, PRISM.gold, 8, 3.6, 0.42, 0.17, 3);
  }

  onBossStart(eventId: number): void {
    const binding = this.currentBindings?.bossBinding;
    if (!binding || binding.id !== eventId) return;
    this.bossRecoil = 0.7;
    const z = this.bossGroup.position.z;
    this.spawnRing(0, 0.12, z + 1.8, PRISM.cyan, 1.2, 5.2, 0.55);
    this.spawnFlash(0, 3.3 * BOSS_SCALE, z + 2.0, 0xffffff, 1.5, 4.6, 0.32, true);
    this.spawnFlash(0, 3.1 * BOSS_SCALE, z + 2.0, PRISM.mint, 1.4, 4.2, 0.3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.cyan, 24, 5.8, 0.7, 0.28, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.pink, 14, 4.8, 0.6, 0.24, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xffffff, 10, 4.4, 0.5, 0.2, 2);
  }

  onBossHit(hitIndex: number): void {
    if (!this.bossBinding || this.bossBinding !== this.currentBindings?.bossBinding || this.bossShattering) return;
    this.bossRecoil = 1;
    const z = this.bossGroup.position.z;
    const color = hitIndex % 2 === 0 ? this.weaponGlow : PRISM.mint;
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
    this.spawnRing(0, 0.12, z + 1.4, PRISM.cyan, 1.0, 4.8, 0.38);
    this.spawnRing(0, 0.12, z + 1.4, 0xffffff, 0.7, 3.6, 0.3);
    this.spawnFlash(0, 3.2 * BOSS_SCALE, z + 2.1, 0xffffff, 1.5, 4.9, 0.26, true);
    this.spawnFlash(0, 3.1 * BOSS_SCALE, z + 2.0, PRISM.mint, 1.4, 4.4, 0.26);
    this.spawnFlash(0, coreY, bossFrontZ, 0xffffff, 1.8, 5.4, 0.22, true);
    this.spawnFlash(0, coreY, bossFrontZ, color, 1.5, 4.6, 0.24);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.2, PRISM.cyan, 18, 6.2, 0.55, 0.26, 4);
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
    this.spawnRing(0, 0.12, z + 1.2, PRISM.pink, 1.0, 5.6, 0.5);
    this.spawnRing(0, 0.12, z + 1.2, PRISM.cyan, 0.8, 4.2, 0.42);
    this.spawnFlash(0, coreY, coreZ, PRISM.gold, 1.6, 4.4, 0.32);
    this.spawnFlash(0, coreY, coreZ, PRISM.cyan, 1.5, 4.9, 0.36, true);
    this.burst(0, coreY, coreZ, PRISM.pink, 16, 4.8, 0.5, 0.24, 2);
    this.burst(0, coreY, coreZ, PRISM.cyan, 14, 5.4, 0.55, 0.26, 2);
    this.burst(0, 0.6, z + 1.2, PRISM.gold, 14, 4.0, 0.5, 0.22, 4);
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
        n % 2 === 0 ? PRISM.pink : PRISM.cyan,
        0.6,
        0.8,
      );
    }
  }

  /** Boss 反击命中：前冲砸击 + 棱镜粉/暖金/极光青冲击波/星爆/地裂，并启动玩家被击飞倒地死亡动画 */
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
    // 冲击波环（棱镜粉 + 暖金 + 极光青 + 白）与 Boss 脚下地面震波
    this.spawnRing(px, 0.12, impactZ, PRISM.pink, 1.4, 9.6, 0.58);
    this.spawnRing(px, 0.12, impactZ, PRISM.gold, 1.1, 7.6, 0.5);
    this.spawnRing(px, 0.12, impactZ, PRISM.cyan, 1.2, 8.2, 0.52);
    this.spawnRing(px, 0.12, impactZ, 0xffffff, 0.9, 6.0, 0.4);
    this.spawnRing(0, 0.12, z + 1.2, PRISM.pink, 1.2, 7.4, 0.52);
    // 星爆/闪光：命中点 + Boss 核心爆发
    this.spawnFlash(px, 1.35, impactZ, 0xffffff, 1.9, 6.8, 0.34, true);
    this.spawnFlash(px, 1.25, impactZ, PRISM.gold, 1.7, 6.0, 0.32);
    this.spawnFlash(px, 1.2, impactZ, PRISM.cyan, 1.5, 5.4, 0.3);
    this.spawnFlash(0, coreY, coreZ, 0xffffff, 2.0, 6.6, 0.36, true);
    this.spawnFlash(0, coreY, coreZ, PRISM.pink, 1.8, 6.0, 0.34);
    // 大范围斩击弧/地裂光弧
    this.spawnSlash(px, 1.2, impactZ, 0xffffff, 1.2, 5.4, 0.36, 10, 0.2);
    this.spawnSlash(px, 1.1, impactZ, PRISM.pink, 1.0, 4.8, 0.4, -12, 1.1);
    this.spawnSlash(px, 0.9, impactZ + 0.2, PRISM.cyan, 0.9, 4.2, 0.38, 14, 2.0);
    this.spawnSlash(0, coreY, coreZ, PRISM.gold, 1.1, 4.6, 0.36, -9, 0.6);
    // 爆裂粒子与地面陶瓷碎屑
    this.burst(px, 1.2, impactZ, PRISM.pink, 26, 8.6, 0.65, 0.3, 5);
    this.burst(px, 1.2, impactZ, PRISM.gold, 18, 7.2, 0.58, 0.26, 4);
    this.burst(px, 1.2, impactZ, PRISM.cyan, 20, 8.0, 0.6, 0.28, 4);
    this.burst(px, 1.0, impactZ, 0xffffff, 14, 7.0, 0.5, 0.24, 3);
    this.burst(px, 0.35, 0.2, PRISM.pearl, 18, 5.6, 0.55, 0.22, 9);
    this.burst(px, 0.35, 0.2, PRISM.lavender, 12, 4.6, 0.5, 0.2, 9);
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
        n % 3 === 0 ? 0xffffff : n % 3 === 1 ? PRISM.gold : PRISM.cyan,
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
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.cyan, 26, 8.4, 0.9, 0.32, 4);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.pink, 20, 7.2, 0.85, 0.3, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, 0xffffff, 16, 6.8, 0.75, 0.28, 3);
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.gold, 12, 5.8, 0.65, 0.24, 2);
    this.spawnRing(0, 0.12, z + 1.8, PRISM.cyan, 1.4, 7.0, 0.65);
    this.spawnRing(0, 0.12, z + 1.8, 0xffffff, 0.9, 4.6, 0.45);
    this.spawnFlash(0, 3.4 * BOSS_SCALE, z + 2.1, 0xffffff, 2.1, 7.4, 0.46, true);
    this.spawnFlash(0, 3.3 * BOSS_SCALE, z + 2.1, PRISM.mint, 2.0, 7.0, 0.45);
    this.spawnSlash(0, 3.2 * BOSS_SCALE, z + 2.6, 0xffffff, 1.5, 5.6, 0.44, 8, 0.2);
    this.spawnSlash(0, 3.2 * BOSS_SCALE, z + 2.6, PRISM.cyan, 1.1, 4.8, 0.52, -10, 1.2);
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
    this.spawnRing(x, 0.12, 0.2, PRISM.pink, 0.9, 3.8, 0.5);
    this.spawnRing(x, 0.12, 0.2, 0xffffff, 0.6, 2.6, 0.36);
    this.spawnFlash(x, 1.25, 0.6, PRISM.coral, 1.1, 3.3, 0.35);
    this.spawnFlash(x, 1.3, 0.6, 0xffffff, 1.0, 3.0, 0.3, true);
    this.burst(x, 1.2, 0.4, PRISM.pink, 20, 5.2, 0.55, 0.26, 6);
    this.burst(x, 1.2, 0.4, PRISM.pearl, 10, 3.8, 0.45, 0.22, 4);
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
    this.spawnRing(x, 0.12, 0.2, PRISM.pink, 0.8, 3.1, 0.42);
    this.spawnFlash(x, 1.15, 0.5, PRISM.coral, 0.9, 2.6, 0.22);
    this.spawnFlash(x, 1.2, 0.5, 0xffffff, 0.8, 2.4, 0.2, true);
    this.burst(x, 1.05, 0.35, PRISM.pink, 14, 4.4, 0.45, 0.22, 6);
    this.burst(x, 1.05, 0.35, PRISM.pearl, 8, 3.4, 0.36, 0.18, 4);
    this.burst(x, 1.05, 0.35, 0xffffff, 6, 3.8, 0.3, 0.16, 3);
  }

  /** 撞碎当前段的陷阱：隐藏对应车道槽位并生成碎片、闪光与小环（不重复触发） */
  onTrapBroken(eventId: number, lane: number): void {
    const hazard = this.currentBindings?.hazards.find((item) => item.id === eventId);
    const safeLane = clampLane(lane);
    const trap = hazard?.traps.find((item) => clampLane(item.lane) === safeLane);
    if (!trap) return;
    const slot = trap.slot;
    if (!slot.active) return;
    const x = LANE_X[clampLane(lane)];
    const z = slot.group.position.z;
    slot.active = false;
    slot.group.visible = false;
    this.spawnRing(x, 0.12, z, PRISM.lavender, 0.55, 2.4, 0.34);
    this.spawnFlash(x, 0.72, z + 0.08, PRISM.pearl, 0.7, 2.0, 0.18);
    this.burst(x, 0.55, z, PRISM.midnight, 14, 5.4, 0.5, 0.2, 10);
    this.burst(x, 0.55, z, PRISM.obsidian, 9, 4.4, 0.42, 0.17, 8);
    this.burst(x, 0.55, z, PRISM.pearl, 5, 3.6, 0.3, 0.14, 6);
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

    // 深靛软胶内衬躯干 + 珍珠白陶瓷胸/腹甲 + 暖金腰边 + 胸口星徽
    const torsoProfile = [
      new THREE.Vector2(0, 0.68),
      new THREE.Vector2(0.21, 0.7),
      new THREE.Vector2(0.26, 0.82),
      new THREE.Vector2(0.27, 1.02),
      new THREE.Vector2(0.29, 1.24),
      new THREE.Vector2(0.27, 1.38),
      new THREE.Vector2(0.18, 1.46),
      new THREE.Vector2(0, 1.48),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 26);
    torsoGeo.scale(1, 1, 0.8);
    addPart(torsoGeo, this.playerMaskMat, this.playerRig, 0, 0, 0);

    const chestGeo = new THREE.SphereGeometry(0.305, 22, 16);
    chestGeo.scale(1.08, 0.86, 0.82);
    addPart(chestGeo, this.playerBodyMat, this.playerRig, 0, 1.2, 0.06);
    const bellyGeo = new THREE.SphereGeometry(0.235, 18, 13);
    bellyGeo.scale(1, 0.88, 0.72);
    addPart(bellyGeo, this.playerBodyMat, this.playerRig, 0, 0.9, 0.09);
    const waistRim = new THREE.TorusGeometry(0.24, 0.026, 6, 20);
    waistRim.rotateX(Math.PI / 2);
    waistRim.scale(1.05, 1, 0.85);
    addPart(waistRim, this.playerGoldMat, this.playerRig, 0, 0.81, 0.02);

    const emblemBack = createStarPrismGeometry(4, 0.155, 0.062, 0.026);
    addPart(emblemBack, this.playerGoldMat, this.playerRig, 0, 1.22, 0.31);
    const emblem = createStarPrismGeometry(4, 0.125, 0.048, 0.024);
    addPart(emblem, this.playerTrimMat, this.playerRig, 0, 1.22, 0.335);
    const collar = new THREE.TorusGeometry(0.185, 0.04, 8, 20);
    collar.rotateX(Math.PI / 2);
    addPart(collar, this.playerGoldMat, this.playerRig, 0, 1.46, 0.01);

    // 流线型圆头盔 + 极光青护目镜带 + 金色细边 + 两侧玻璃鳍冠
    const headGeo = new THREE.SphereGeometry(0.345, 28, 20);
    headGeo.scale(1, 1.01, 1.04);
    addPart(headGeo, this.playerBodyMat, this.playerRig, 0, 1.74, 0.01);
    const jawGeo = new THREE.SphereGeometry(0.205, 16, 12);
    jawGeo.scale(1, 0.52, 0.82);
    addPart(jawGeo, this.playerMaskMat, this.playerRig, 0, 1.55, 0.08);
    const visorGeo = new THREE.SphereGeometry(0.354, 24, 12, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.36, Math.PI * 0.26);
    visorGeo.scale(1, 1.01, 1.04);
    addPart(visorGeo, this.playerGoggleMat, this.playerRig, 0, 1.74, 0.01);
    const visorRim = new THREE.TorusGeometry(0.31, 0.018, 6, 22, Math.PI * 0.9);
    visorRim.rotateZ(-Math.PI * 0.45);
    visorRim.rotateX(Math.PI / 2 - 0.14);
    addPart(visorRim, this.playerGoldMat, this.playerRig, 0, 1.88, 0.05);
    const foreheadStar = createStarPrismGeometry(4, 0.075, 0.028, 0.02);
    addPart(foreheadStar, this.playerGoldMat, this.playerRig, 0, 1.99, 0.28);

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(0.13, 0.06, 0.075, 0.22);
    finShape.quadraticCurveTo(0.015, 0.12, 0, 0);
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 6,
    });
    finGeo.translate(0, 0, -0.012);
    for (const side of [-1, 1]) {
      const fin = finGeo.clone();
      fin.rotateZ(side * 0.42);
      fin.rotateY(side * 0.35);
      addPart(fin, this.playerFinMat, this.playerRig, side * 0.28, 1.96, -0.02);
    }
    this.track(finGeo);

    // 圆润短披肩 + 金色披肩扣（6 款皮肤均保留）
    const capeShape = new THREE.Shape();
    const capeTop = 0.21;
    const capeBottom = 0.18;
    const capeCorner = 0.07;
    const capeLen = 0.44;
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
      depth: 0.034,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 6,
    });
    capeGeo.translate(0, 0, -0.017);
    this.capeGroup = new THREE.Group();
    this.capeGroup.position.set(0, 1.42, 0.21);
    this.capeGroup.rotation.x = -0.58;
    this.playerRig.add(this.capeGroup);
    addPart(capeGeo, this.playerCapeMat, this.capeGroup, 0, 0, 0);
    const claspGeo = new THREE.SphereGeometry(0.042, 12, 10);
    claspGeo.scale(1, 1, 0.65);
    addPart(claspGeo, this.playerGoldMat, this.capeGroup, 0, -0.035, 0.038);

    // 颈部圆领 + 两条短飘带（随 updatePlayer 的 scarfL/scarfR 摆动）
    const scarfRingGeo = new THREE.TorusGeometry(0.205, 0.045, 10, 24);
    scarfRingGeo.rotateX(Math.PI / 2);
    scarfRingGeo.scale(1, 1, 0.88);
    this.scarfRing = addPart(scarfRingGeo, this.playerScarfMat, this.playerRig, 0, 1.44, 0.01);
    const makeScarfTail = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.17, 1.42, 0.18);
      group.rotation.x = -0.62;
      group.rotation.z = side * 0.42;
      this.playerRig.add(group);
      const tailGeo = new THREE.CapsuleGeometry(0.044, 0.16, 6, 12);
      tailGeo.scale(1, 1, 0.85);
      tailGeo.translate(0, -0.15, 0);
      addPart(tailGeo, this.playerScarfMat, group, 0, 0, 0);
      return group;
    };
    this.scarfL = makeScarfTail(-1);
    this.scarfR = makeScarfTail(1);

    // 腿：深靛软胶关节 + 白瓷护膝/靴 + 暖金靴边（脚底 y≈0）
    const makeLeg = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.155, 0.72, 0);
      this.playerRig.add(group);
      addPart(capsuleBetween(vec(0, 0.02, 0), vec(0, -0.57, 0), 0.095, 14, 6), this.playerMaskMat, group, 0, 0, 0);
      const kneeGeo = new THREE.SphereGeometry(0.115, 14, 10);
      kneeGeo.scale(1, 0.95, 0.66);
      addPart(kneeGeo, this.playerBodyMat, group, 0, -0.32, 0.08);
      const bootGeo = new THREE.SphereGeometry(0.115, 16, 12);
      bootGeo.scale(1, 0.76, 1.42);
      addPart(bootGeo, this.playerBodyMat, group, 0, -0.625, -0.06);
      const bootRim = new THREE.TorusGeometry(0.095, 0.018, 5, 14);
      bootRim.rotateX(Math.PI / 2);
      addPart(bootRim, this.playerGoldMat, group, 0, -0.55, -0.04);
      return group;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // 手臂：圆润白瓷肩甲 + 深靛软胶臂 + 白瓷护手/圆手，挂点保留 sword pivot
    const makeArm = (side: number): { arm: THREE.Group } => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.32, 1.33, 0);
      arm.rotation.z = side * 0.34;
      this.playerRig.add(arm);
      const pauldronGeo = new THREE.SphereGeometry(0.16, 16, 12);
      pauldronGeo.scale(1.08, 0.88, 1.05);
      addPart(pauldronGeo, this.playerBodyMat, arm, 0, 0.02, 0);
      const pauldronRim = new THREE.TorusGeometry(0.135, 0.018, 5, 16);
      pauldronRim.rotateX(Math.PI / 2 - 0.2);
      addPart(pauldronRim, this.playerGoldMat, arm, 0, -0.05, 0.01);
      addPart(capsuleBetween(vec(0, 0, 0), vec(0, -0.44, 0), 0.088, 14, 6), this.playerMaskMat, arm, 0, 0, 0);
      addPart(capsuleBetween(vec(0, -0.29, 0), vec(0, -0.44, 0), 0.105, 12, 5), this.playerBodyMat, arm, 0, 0, 0);
      const cuff = new THREE.TorusGeometry(0.098, 0.018, 5, 14);
      cuff.rotateX(Math.PI / 2);
      addPart(cuff, this.playerGoldMat, arm, 0, -0.3, 0);
      const handGeo = new THREE.SphereGeometry(0.105, 16, 12);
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
        // 棱镜月牙刃：淡紫半透明外轮廓 + 浅色渐变刃线 + 顶点色半透明刀身 + 暖金护手/握柄/柄尾
        const bladeGeo = createBladeGeometry(weapon.shape);
        bladeGeo.scale(1.12, 1.12, 1.12);
        bladeGeo.translate(0.14, 0.05, 0);
        const edgeGeo = bladeGeo.clone();
        edgeGeo.scale(1.02, 1.08, 0.72);
        const outlineGeo = bladeGeo.clone();
        outlineGeo.scale(1.06, 1.16, 0.48);
        const guardGeo = new THREE.SphereGeometry(0.12, 14, 10);
        guardGeo.scale(0.42, 1.18, 1);
        guardGeo.translate(0.15, 0.03, 0);
        const gripGeo = new THREE.CapsuleGeometry(0.05, 0.12, 4, 10);
        gripGeo.rotateZ(Math.PI / 2);
        gripGeo.translate(-0.06, 0, 0);
        const pommelGeo = createStarPrismGeometry(4, 0.072, 0.03, 0.03);
        pommelGeo.translate(-0.16, 0, 0);
        const group = new THREE.Group();
        group.add(
          new THREE.Mesh(this.track(outlineGeo), this.playerBladeBackingMat),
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
    // 第 18 轮：当前段最多 4 排 ×3 = 12，预载下一段最多 12 → 24；40 留足余量
    for (let i = 0; i < 40; i += 1) {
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
        new LabelSprite(512, 176, 2.25, 0.77, 82, '#fffdf7', '#231a3f', 'rgba(35,26,63,0.65)'),
      );
      label.sprite.position.set(0, 0.86, 0.05);
      group.add(label.sprite);
      group.visible = false;
      this.root.add(group);
      this.gateSlots.push({ group, arch: board, plane: glow, label, active: false, passed: false, pulse: 0, tone: 'add' });
    }
  }

  private buildEnemyPool(): void {
    // 第 19 轮：新增三路等级墙（单行 3 道 enemy 各占 1 张等级牌），
    // 单段最坏 = 蛇列 5 + 三路墙 3 + 单道角魔 3 = 11 张，当前段 + 预载段最多 22 张；
    // 40 留足余量（击飞期间标签仍占用直到释放绑定），回收/复位与显示不变
    for (let i = 0; i < 40; i += 1) {
      const label = this.track(
        new LabelSprite(400, 144, 2.55, 0.92, 68, '#ffffff', '#231a3f', 'rgba(92,242,224,0.6)', NORMAL_BADGE_PLATE),
      );
      label.sprite.visible = false;
      this.root.add(label.sprite);
      this.enemyLabels.push({ label, inUse: false });
    }
    // 第 18 轮：单段蛇形长怪列总计 12–20 只 + 等级墙 3×2 只 + 极端校验上界按 ENEMY_COUNT_MAX=10 预留；
    // 当前段 + 预载段同时存在且击飞中的敌群也会占槽，180 留足余量（无每帧新建）
    for (let i = 0; i < 180; i += 1) {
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
    // 第 18 轮：单段最坏 = 长刺毯 8 排×2 道 + 跳毯 3 排×3 道 + 散刺 4 排×1 道 = 29 槽，
    // 当前段 + 预载段共 58；72 留足余量（回收/复位不变）
    for (let i = 0; i < 72; i += 1) {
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
    // 第 18 轮：单段最坏 = 斜线宝石 8 + 刺毯引导 6 + 蛇列/散刺/等级墙引导 3×3 + 跳台引导 3 = 32，
    // 当前段 + 预载段共 64；96 留足余量（每个 gem event 独立绑定一个槽位）
    for (let i = 0; i < 96; i += 1) {
      const group = new THREE.Group();
      const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
      outer.scale.set(1, 1.35, 1);
      group.add(outer);
      const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
      inner.scale.set(1, 1.35, 1);
      group.add(inner);
      const halo = new THREE.Sprite(this.gemHaloMat);
      halo.scale.set(1.65, 1.65, 1);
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

    // 第 18 轮：当前段 + 预载段最多各 2 个跳台 → 4；8 个槽位留余量
    for (let i = 0; i < 8; i += 1) {
      const group = new THREE.Group();
      group.visible = false;
      this.root.add(group);

      // ---- 星环弹跳台：深靛底座 + 3 组暖金/糖果线圈弹簧（每组 4 圈）+ 台面 ----
      addBox(group, this.jumpPadDarkMat, 1.76, 0.1, 1.5, 0, 0.05, 0);
      for (const x of [-0.55, 0, 0.55]) {
        for (let ring = 0; ring < 4; ring += 1) {
          const coil = new THREE.Mesh(this.jumpCoilGeo, this.jumpPadTrimMat);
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
        halo.scale.set(1.48, 1.48, 1);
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

    // 星核巨像：珍珠白/淡紫陶瓷装甲 + 深靛关节 + 暖金镶边 + 棱镜水晶巨拳
    const indigoMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.indigo,
        emissive: PRISM.obsidian,
        emissiveIntensity: 0.24,
        roughness: 0.4,
        metalness: 0.02,
        clearcoat: 0.8,
        clearcoatRoughness: 0.16,
      }),
    );
    const ceramicMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.pearl,
        emissive: PRISM.lavender,
        emissiveIntensity: 0.18,
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 1,
        clearcoatRoughness: 0.07,
      }),
    );
    const lavenderMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.lavender,
        emissive: PRISM.midnight,
        emissiveIntensity: 0.16,
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
      }),
    );
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.gold,
        emissive: PRISM.gold,
        emissiveIntensity: 0.24,
        roughness: 0.22,
        metalness: 0.58,
      }),
    );
    const crystalMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.8,
        vertexColors: true,
        roughness: 0.12,
        metalness: 0.04,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      }),
    );
    const coreMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.pearl }));
    coreMat.toneMapped = false;
    const glowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: PRISM.cyan,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowMat.toneMapped = false;
    const crownMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.2,
        metalness: 0.08,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      }),
    );
    const coronaMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));
    coronaMat.toneMapped = false;
    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.cyan }));
    eyeMat.toneMapped = false;
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: PRISM.cyan,
        transparent: true,
        opacity: 0.58,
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

    // 宽厚圆润双腿：白瓷靴 + 金边 + 深靛关节 + 淡紫护膝
    for (const side of [-1, 1]) {
      const boot = mesh(new THREE.SphereGeometry(0.86, 18, 13), ceramicMat, side * 0.95, 0.86, 0.12);
      boot.scale.set(0.98, 0.92, 1.16);
      addBossPart(boot);
      const toeTrim = mesh(new THREE.TorusGeometry(0.68, 0.075, 6, 20, Math.PI), goldMat, side * 0.95, 0.72, 0.26);
      toeTrim.rotation.x = Math.PI / 2 - 0.15;
      addBossPart(toeTrim);
      const shin = mesh(new THREE.SphereGeometry(0.62, 16, 12), indigoMat, side * 0.92, 1.5, 0.16);
      shin.scale.set(1.05, 1.12, 0.95);
      addBossPart(shin);
      const knee = mesh(new THREE.SphereGeometry(0.46, 14, 10), lavenderMat, side * 0.92, 1.6, 0.5);
      knee.scale.set(1, 0.85, 0.55);
      addBossPart(knee);
    }

    // 淡紫圆润下腹 + 珍珠白庞大胸腔 + 星纹装饰
    const belly = mesh(new THREE.SphereGeometry(1.3, 20, 15), lavenderMat, 0, 1.95, 0.08);
    belly.scale.set(1.28, 0.92, 0.92);
    addBossPart(belly);
    const chest = mesh(new THREE.SphereGeometry(1.45, 22, 16), ceramicMat, 0, 3.35, 0.04);
    chest.scale.set(1.36, 1.02, 0.92);
    addBossPart(chest);
    const belt = mesh(new THREE.TorusGeometry(1.15, 0.12, 8, 26), goldMat, 0, 1.42, 0.08);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.2, 1, 0.86);
    addBossPart(belt);
    for (const side of [-1, 1]) {
      const star = mesh(createStarPrismGeometry(4, 0.34, 0.12, 0.08), goldMat, side * 1.1, 2.2, 1.06);
      star.rotation.z = side * 0.3;
      addBossPart(star);
    }

    // 胸口发光星核：深靛底盘 + 暖金镶边 + 星核 + 光晕 + 星芒冠
    const chestPlate = mesh(new THREE.SphereGeometry(0.85, 16, 12), indigoMat, 0, 3.55, 1.05);
    chestPlate.scale.set(1.08, 1.08, 0.42);
    addBossPart(chestPlate);
    const chestRim = mesh(new THREE.TorusGeometry(0.94, 0.15, 8, 26), goldMat, 0, 3.55, 1.38);
    addBossPart(chestRim);
    this.bossCore = addBossPart(mesh(new THREE.IcosahedronGeometry(0.52, 1), coreMat, 0, 3.55, 1.62));
    this.bossCoreGlow = addBossPart(mesh(new THREE.SphereGeometry(0.88, 16, 12), glowMat, 0, 3.55, 1.56));
    this.bossCoreGlow.renderOrder = 5;
    addBossPart(mesh(buildBossTeethGeometry(), coronaMat, 0, 0, 0));

    // 圆润巨大肩甲 + 金边 + 肩星
    for (const side of [-1, 1]) {
      const pauldron = mesh(new THREE.SphereGeometry(0.98, 18, 14), ceramicMat, side * 1.74, 3.96, 0.06);
      pauldron.scale.set(1.0, 0.86, 1.06);
      addBossPart(pauldron);
      const rim = mesh(new THREE.TorusGeometry(0.86, 0.085, 7, 22), goldMat, side * 1.82, 3.74, 0.12);
      rim.rotation.x = Math.PI / 2 - 0.2;
      addBossPart(rim);
      const cap = mesh(new THREE.SphereGeometry(0.56, 14, 10), lavenderMat, side * 1.9, 4.5, 0.0);
      cap.scale.set(0.95, 0.56, 0.95);
      addBossPart(cap);
      const shoulderStar = mesh(createStarPrismGeometry(4, 0.26, 0.1, 0.06), goldMat, side * 2.2, 4.22, 0.62);
      shoulderStar.rotation.y = side * 0.35;
      addBossPart(shoulderStar);
    }

    // 圆头盔 + 白瓷面甲 + 极光青豆豆眼 + 弯月王冠 + 额头星徽
    const head = mesh(new THREE.SphereGeometry(0.82, 20, 15), indigoMat, 0, 4.6, 0.35);
    head.scale.set(1.0, 0.96, 0.96);
    addBossPart(head);
    const face = mesh(new THREE.SphereGeometry(0.68, 18, 13), ceramicMat, 0, 4.56, 0.72);
    face.scale.set(0.96, 0.84, 0.5);
    addBossPart(face);
    const brow = mesh(new THREE.TorusGeometry(0.58, 0.08, 6, 22, Math.PI * 0.9), goldMat, 0, 4.86, 0.92);
    brow.rotation.z = -Math.PI * 0.45;
    addBossPart(brow);
    for (const side of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.15, 12, 9), eyeMat, side * 0.3, 4.68, 1.08);
      eye.scale.set(1.1, 0.55, 0.45);
      addBossPart(eye);
      addBossPart(mesh(buildBossHornGeometry(side), crownMat, 0, 0, 0));
    }
    const gem = mesh(createStarPrismGeometry(4, 0.25, 0.095, 0.08), goldMat, 0, 5.02, 1.0);
    addBossPart(gem);

    // 粗壮圆臂 + 巨大青绿→洋红棱镜水晶巨拳
    let armLeft: THREE.Mesh | null = null;
    let armRight: THREE.Mesh | null = null;
    for (const side of [-1, 1]) {
      const upper = mesh(new THREE.SphereGeometry(0.74, 16, 12), indigoMat, side * 2.04, 3.02, 0.28);
      upper.scale.set(0.92, 1.22, 0.92);
      addBossPart(upper);
      const forearm = mesh(new THREE.SphereGeometry(0.66, 16, 12), ceramicMat, side * 2.16, 2.2, 0.48);
      forearm.scale.set(0.94, 0.96, 0.94);
      addBossPart(forearm);
      const cuff = mesh(new THREE.TorusGeometry(0.6, 0.11, 7, 20), goldMat, side * 2.16, 1.98, 0.52);
      cuff.rotation.x = Math.PI / 2;
      addBossPart(cuff);
      const fist = mesh(buildBossFistGeometry(side), crystalMat, side * 2.2, BOSS_ARM_Y, 0.62);
      addBossPart(fist);
      if (side < 0) armLeft = fist;
      else armRight = fist;
    }
    this.bossArmL = armLeft ?? this.bossCore;
    this.bossArmR = armRight ?? this.bossCore;

    // 背后星晕/行星轨道环 + 星芒吊饰 + 两条彗星披带
    this.bossRingA = new THREE.Mesh(this.track(new THREE.TorusGeometry(3.0, 0.1, 8, 44)), ringMat);
    this.bossRingA.position.set(0, 3.0, -0.5);
    this.bossGroup.add(this.bossRingA);
    this.bossRingB = new THREE.Mesh(this.track(new THREE.TorusGeometry(2.55, 0.07, 8, 40)), ringMat);
    this.bossRingB.position.set(0, 0.2, 0);
    this.bossRingB.rotation.x = Math.PI / 2;
    this.bossGroup.add(this.bossRingB);
    const haloStars: readonly [number, number, number][] = [
      [-2.4, 4.6, -0.6],
      [2.4, 4.6, -0.6],
      [-3.0, 2.1, -0.6],
      [3.0, 2.1, -0.6],
    ];
    for (const [x, y, z] of haloStars) {
      addBossPart(mesh(createStarPrismGeometry(4, 0.3, 0.11, 0.07), goldMat, x, y, z));
    }
    for (const side of [-1, 1]) {
      const streamer = mesh(createStarPrismGeometry(4, 0.42, 0.14, 0.05), lavenderMat, side * 1.35, 3.5, -0.85);
      streamer.rotation.z = side * 0.5;
      streamer.scale.set(0.7, 1.6, 1);
      addBossPart(streamer);
    }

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

    // 平台中央的立体金色星徽（四角星 + 星环，纯几何装饰、无生物）
    const starGeo = this.track(createStarPrismGeometry(4, 0.62, 0.24, 0.16));
    const ringGeo = this.track(new THREE.TorusGeometry(0.8, 0.045, 8, 36));
    ringGeo.rotateX(Math.PI / 2);
    const emblemMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffd36e,
        emissive: 0xffb347,
        emissiveIntensity: 0.42,
        roughness: 0.26,
        metalness: 0.66,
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

      const emblem = new THREE.Group();
      emblem.position.set(0, FINISH_PLATFORM_H + 0.14, FINISH_PLATFORM_Z);
      const star = new THREE.Mesh(starGeo, emblemMat);
      star.rotation.x = -Math.PI / 2;
      star.position.y = 0.05;
      emblem.add(star);
      const ring = new THREE.Mesh(ringGeo, emblemMat);
      ring.position.y = -0.04;
      emblem.add(ring);
      group.add(emblem);

      this.finishSlots.push({ group, emblem, gems, active: false, phase: 0 });
    }
  }

  /* ---------------------------- 绘制天空 / 路面 ---------------------------- */

  private drawSky(theme: ThemeDef): void {
    const c = this.skyCanvas.getContext('2d');
    if (!c) return;
    const w = 512;
    const h = 512;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    const grad = c.createLinearGradient(0, 0, 0, h);
    if (theme.id === 'skyport') {
      grad.addColorStop(0, '#1f8fff');
      grad.addColorStop(0.34, '#67ccff');
      grad.addColorStop(0.62, '#a8e6ff');
      grad.addColorStop(0.82, '#e8fbff');
      grad.addColorStop(1, '#9fe6ff');
    } else if (theme.id === 'sunset') {
      grad.addColorStop(0, '#ff5f5a');
      grad.addColorStop(0.3, '#ff9a5f');
      grad.addColorStop(0.56, '#ffc98a');
      grad.addColorStop(0.82, '#ffe0a6');
      grad.addColorStop(1, '#ffb877');
    } else {
      grad.addColorStop(0, '#272c7e');
      grad.addColorStop(0.3, '#4f58bd');
      grad.addColorStop(0.62, '#7ac4d8');
      grad.addColorStop(0.84, '#a6f2e2');
      grad.addColorStop(1, '#6bc9c4');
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
    const drawStar4 = (x: number, y: number, r: number, color: string, alpha: number): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.shadowColor = color;
      c.shadowBlur = r * 2.4;
      c.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const rad = i % 2 === 0 ? r : r * 0.34;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.fill();
      c.restore();
    };
    const drawDotStar = (x: number, y: number, r: number, color: string, alpha: number): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.shadowColor = color;
      c.shadowBlur = r * 3;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    const drawCrescent = (x: number, y: number, r: number, color: string, dx: number, dy: number): void => {
      c.save();
      c.shadowColor = color;
      c.shadowBlur = 22;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2, false);
      c.moveTo(x + dx + r * 0.92, y + dy);
      c.arc(x + dx, y + dy, r * 0.92, 0, Math.PI * 2, true);
      c.fill();
      c.restore();
    };
    const drawRingedPlanet = (
      x: number,
      y: number,
      r: number,
      body: string,
      shade: string,
      ring: string,
      tilt: number,
    ): void => {
      c.save();
      c.translate(x, y);
      c.rotate(tilt);
      c.strokeStyle = ring;
      c.lineWidth = Math.max(3, r * 0.16);
      c.globalAlpha = 0.85;
      c.beginPath();
      c.ellipse(0, 0, r * 1.9, r * 0.52, 0, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
      const g = c.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.1, 0, 0, r);
      g.addColorStop(0, body);
      g.addColorStop(0.62, body);
      g.addColorStop(1, shade);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = ring;
      c.lineWidth = Math.max(2.5, r * 0.13);
      c.globalAlpha = 0.92;
      c.beginPath();
      c.ellipse(0, 0, r * 1.9, r * 0.52, 0, 0.08, Math.PI - 0.08);
      c.stroke();
      c.restore();
    };
    const drawAuroraRibbon = (
      yBase: number,
      amp: number,
      freq: number,
      phase: number,
      color: string,
      width: number,
      alpha: number,
    ): void => {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = alpha;
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.shadowColor = color;
      c.shadowBlur = width * 1.8;
      c.beginPath();
      for (let x = -20; x <= w + 20; x += 10) {
        const y = yBase + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp + Math.sin(x * 0.045 + phase) * amp * 0.35;
        if (x === -20) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.restore();
    };
    const drawCloud = (x: number, y: number, rx: number, ry: number, alpha: number, body: string, shade: string): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = shade;
      c.beginPath();
      c.ellipse(x, y + ry * 0.42, rx * 1.02, ry * 0.62, 0, 0, Math.PI * 2);
      c.fill();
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
    const drawSoftSun = (x: number, y: number, r: number, glowColor: string, coreColor: string): void => {
      drawGlow(x, y, r * 4.2, glowColor, 0.32);
      drawGlow(x, y, r * 2.3, glowColor, 0.58);
      const g = c.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
      g.addColorStop(0, '#fffdf4');
      g.addColorStop(0.55, coreColor);
      g.addColorStop(1, glowColor);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };

    if (theme.id === 'skyport') {
      // 晴空微光星点（白/青蓝/暖金）
      for (let i = 0; i < 32; i += 1) {
        const x = (i * 97 + 23) % w;
        const y = 14 + ((i * 59 + 17) % 250);
        const r = 0.8 + (i % 4) * 0.36;
        const color = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#9fe8ff' : '#ffe066';
        drawDotStar(x, y, r, color, 0.34 + (i % 3) * 0.12);
      }
      for (const [sx, sy, sr, sc] of [
        [56, 74, 6, '#ffffff'],
        [166, 54, 5, '#9fe8ff'],
        [302, 86, 5, '#ffe066'],
        [462, 150, 5, '#ffffff'],
      ] as const) {
        drawStar4(sx, sy, sr, sc, 0.72);
      }
      // 淡青气流丝带
      drawAuroraRibbon(172, 26, 1.2, 0.4, '#ffffff', 20, 0.22);
      drawAuroraRibbon(214, 20, 1.6, 2.1, '#9fe8ff', 16, 0.2);
      // 暖金太阳 + 白青带环行星
      drawSoftSun(392, 108, 44, 'rgba(255,226,122,0.9)', '#fff6c8');
      drawRingedPlanet(86, 142, 22, '#ffffff', '#9fe8ff', '#ffe066', -0.34);
      // 白云
      drawCloud(86, 352, 88, 22, 0.86, '#ffffff', '#cfeaff');
      drawCloud(214, 322, 52, 15, 0.74, '#f4fcff', '#cfeaff');
      drawCloud(450, 366, 68, 18, 0.8, '#ffffff', '#cfeaff');
      drawCloud(310, 398, 58, 15, 0.6, '#f4fcff', '#bfe4ff');
      drawCloud(38, 404, 62, 16, 0.54, '#f4fcff', '#bfe4ff');
    } else if (theme.id === 'sunset') {
      // 稀疏暖金星点
      for (let i = 0; i < 22; i += 1) {
        const x = (i * 107 + 31) % w;
        const y = 14 + ((i * 61 + 9) % 190);
        drawDotStar(x, y, 0.9 + (i % 3) * 0.4, i % 2 === 0 ? '#fff4c2' : '#ffe0a6', 0.46 + (i % 3) * 0.14);
      }
      for (const [sx, sy, sr, sc] of [
        [64, 70, 5, '#fff4c2'],
        [190, 46, 4, '#ffe36e'],
        [452, 92, 5, '#fff4c2'],
      ] as const) {
        drawStar4(sx, sy, sr, sc, 0.8);
      }
      // 巨大柔光落日
      drawSoftSun(360, 346, 74, 'rgba(255,179,71,0.95)', '#fff4c2');
      // 橙金彩带云
      drawAuroraRibbon(236, 18, 1.3, 0.8, '#ff8a3d', 22, 0.28);
      drawAuroraRibbon(270, 14, 1.7, 2.6, '#ffe36e', 16, 0.3);
      drawCloud(104, 178, 86, 20, 0.76, '#fff1dc', '#ffb48a');
      drawCloud(300, 208, 70, 16, 0.66, '#ffe2c8', '#ffa87a');
      drawCloud(458, 152, 58, 14, 0.66, '#fff1dc', '#ffb48a');
      drawCloud(178, 286, 96, 16, 0.5, '#ffe8d0', '#ffb48a');
      drawCloud(388, 268, 60, 13, 0.44, '#ffe8d0', '#ffb48a');
      // 远处漂浮天灯
      for (const [lx, ly, lr] of [
        [92, 240, 5],
        [150, 214, 3.5],
        [230, 248, 4],
        [436, 226, 4.5],
        [476, 196, 3],
      ] as const) {
        drawGlow(lx, ly, lr * 4.5, 'rgba(255,211,110,0.9)', 0.45);
        drawDotStar(lx, ly, lr * 0.6, '#fff4c2', 0.9);
      }
    } else {
      // 星点（薄荷/白）
      for (let i = 0; i < 44; i += 1) {
        const x = (i * 103 + 47) % w;
        const y = 12 + ((i * 67 + 13) % 280);
        drawDotStar(x, y, 0.9 + (i % 3) * 0.42, i % 2 === 0 ? '#9ff7e4' : '#f2ffe0', 0.46 + (i % 3) * 0.14);
      }
      for (const [sx, sy, sr, sc] of [
        [72, 64, 6, '#9ff7e4'],
        [182, 96, 5, '#f2ffe0'],
        [468, 130, 5, '#9ff7e4'],
        [36, 190, 4, '#e8fff8'],
      ] as const) {
        drawStar4(sx, sy, sr, sc, 0.85);
      }
      // 薄荷极光带
      drawAuroraRibbon(158, 30, 1.3, 0.7, '#5ef2d6', 24, 0.4);
      drawAuroraRibbon(198, 22, 1.7, 2.5, '#9ff7e4', 16, 0.36);
      drawAuroraRibbon(122, 16, 2.1, 4.4, '#7f8fe8', 13, 0.28);
      // 弯月
      drawCrescent(398, 94, 28, '#f2ffe0', 14, -9);
      // 水雾云
      drawCloud(84, 346, 84, 21, 0.76, '#e8fff8', '#a6f2e2');
      drawCloud(212, 316, 50, 14, 0.6, '#e8fff8', '#a6f2e2');
      drawCloud(452, 358, 64, 17, 0.7, '#e8fff8', '#a6f2e2');
      drawCloud(294, 392, 56, 14, 0.5, '#e8fff8', '#9fe8dc');
      drawCloud(38, 400, 58, 15, 0.44, '#e8fff8', '#9fe8dc');
      // 萤火微光
      for (let i = 0; i < 16; i += 1) {
        const x = (i * 89 + 41) % w;
        const y = 300 + ((i * 37 + 11) % 140);
        drawGlow(x, y, 9, 'rgba(255,242,168,0.9)', 0.5);
      }
    }

    // 地平线附近柔光，让远景与天空自然衔接
    const hazeColor =
      theme.id === 'skyport' ? 'rgba(232,251,255,0.46)' : theme.id === 'sunset' ? 'rgba(255,224,166,0.46)' : 'rgba(166,242,226,0.46)';
    const haze = c.createLinearGradient(0, 306, 0, 452);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(1, hazeColor);
    c.fillStyle = haze;
    c.fillRect(0, 306, w, 146);
    c.restore();
  }

  private drawRoad(theme: ThemeDef): void {
    const c = this.roadCanvas.getContext('2d');
    if (!c) return;
    const w = 256;
    const h = 512;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    c.clearRect(0, 0, w, h);

    const laneLine = theme.id === 'skyport' ? '#7fd4f5' : theme.id === 'sunset' ? '#ffb36b' : '#b7a6ff';
    const arrowColor = theme.id === 'skyport' ? '#3cc9ff' : theme.id === 'sunset' ? '#ff7a3d' : '#7cf5df';
    const edgeColor = theme.id === 'skyport' ? '#1fb8ff' : theme.id === 'sunset' ? '#ff5f3a' : '#5ef2d6';
    const shoulder = theme.id === 'skyport' ? '#bfefff' : theme.id === 'sunset' ? '#ffc58a' : '#bcb0f0';
    const shoulderBand = theme.id === 'skyport' ? '#9fe8ff' : theme.id === 'sunset' ? '#e98f58' : '#9ff7e4';
    const dotColor = theme.id === 'skyport' ? '#ffffff' : theme.id === 'sunset' ? '#fff1d4' : '#e8fff8';

    // ---- 路肩 / 路缘底 ----
    c.fillStyle = shoulder;
    c.fillRect(0, 0, w, h);
    c.fillStyle = shoulderBand;
    for (let y = 0; y < h; y += 64) {
      c.globalAlpha = 0.7;
      c.fillRect(0, y, 18, 3);
      c.fillRect(w - 18, y, 18, 3);
      c.globalAlpha = 0.35;
      c.fillRect(0, y + 32, 18, 2);
      c.fillRect(w - 18, y + 32, 18, 2);
    }
    c.globalAlpha = 1;
    c.fillStyle = dotColor;
    for (let y = 16; y < h; y += 64) {
      for (const x of [9, w - 9]) {
        c.beginPath();
        c.arc(x, y, 3, 0, Math.PI * 2);
        c.fill();
      }
    }
    // 路肩金/青边
    c.fillStyle = theme.id === 'skyport' ? '#ffe066' : theme.id === 'sunset' ? '#ffe36e' : '#c9a8ff';
    c.fillRect(15, 0, 3, h);
    c.fillRect(w - 18, 0, 3, h);

    // ---- 路面主体（奶白青瓷 / 奶油木板 / 淡紫薄荷瓷质） ----
    if (theme.id === 'skyport') {
      c.fillStyle = '#f2fbff';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(191,239,255,0.2)';
      c.fillRect(18, 0, 75, h);
      c.fillRect(163, 0, 75, h);
      // 瓷面接缝 + 清漆高光
      c.fillStyle = 'rgba(127,212,245,0.46)';
      for (let y = 0; y < h; y += 128) c.fillRect(18, y, w - 36, 2);
      c.fillStyle = 'rgba(127,212,245,0.2)';
      for (const x of [55, 128, 201]) c.fillRect(x, 0, 2, h);
      const shine = c.createLinearGradient(18, 0, 238, 0);
      shine.addColorStop(0, 'rgba(255,255,255,0.55)');
      shine.addColorStop(0.18, 'rgba(255,255,255,0.05)');
      shine.addColorStop(0.82, 'rgba(255,255,255,0.05)');
      shine.addColorStop(1, 'rgba(255,255,255,0.42)');
      c.fillStyle = shine;
      c.fillRect(18, 0, w - 36, h);
    } else if (theme.id === 'sunset') {
      c.fillStyle = '#fff1d4';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(255,215,160,0.22)';
      c.fillRect(18, 0, 75, h);
      c.fillRect(163, 0, 75, h);
      c.fillStyle = '#ffc58a';
      for (let y = 0; y < h; y += 64) c.fillRect(18, y, w - 36, 3);
      c.fillStyle = 'rgba(242,139,82,0.16)';
      for (let x = 34; x < w - 20; x += 29) c.fillRect(x, 0, 2, h);
      const shine = c.createLinearGradient(18, 0, 238, 0);
      shine.addColorStop(0, 'rgba(255,255,255,0.5)');
      shine.addColorStop(0.2, 'rgba(255,255,255,0.04)');
      shine.addColorStop(0.8, 'rgba(255,255,255,0.04)');
      shine.addColorStop(1, 'rgba(255,255,255,0.38)');
      c.fillStyle = shine;
      c.fillRect(18, 0, w - 36, h);
    } else {
      c.fillStyle = '#e4ddff';
      c.fillRect(18, 0, w - 36, h);
      c.fillStyle = 'rgba(159,247,228,0.16)';
      c.fillRect(18, 0, 75, h);
      c.fillRect(163, 0, 75, h);
      c.fillStyle = '#c9a8ff';
      for (let y = 0; y < h; y += 128) c.fillRect(18, y, w - 36, 2);
      c.fillStyle = 'rgba(127,143,232,0.18)';
      for (let x = 34; x < w - 20; x += 31) c.fillRect(x, 0, 2, h);
      // 薄荷波纹短线
      c.strokeStyle = 'rgba(94,242,214,0.38)';
      c.lineWidth = 2;
      for (const y of [64, 192, 320, 448]) {
        c.beginPath();
        for (let x = 26; x <= 230; x += 8) {
          const yy = y + Math.sin((x / 256) * Math.PI * 8) * 3;
          if (x === 26) c.moveTo(x, yy);
          else c.lineTo(x, yy);
        }
        c.stroke();
      }
      const shine = c.createLinearGradient(18, 0, 238, 0);
      shine.addColorStop(0, 'rgba(255,255,255,0.5)');
      shine.addColorStop(0.2, 'rgba(255,255,255,0.05)');
      shine.addColorStop(0.8, 'rgba(255,255,255,0.05)');
      shine.addColorStop(1, 'rgba(255,255,255,0.4)');
      c.fillStyle = shine;
      c.fillRect(18, 0, w - 36, h);
    }

    // 内缘高光
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.fillRect(18, 0, 3, h);
    c.fillRect(w - 21, 0, 3, h);

    // ---- 车道虚线：每 128px 一段，512 正好 4 段，首尾无缝 ----
    for (const x of [93, 163]) {
      for (let y = 0; y < h; y += 128) {
        c.save();
        c.globalAlpha = 0.94;
        c.fillStyle = laneLine;
        c.shadowColor = laneLine;
        c.shadowBlur = 6;
        c.fillRect(x - 2.5, y, 5, 78);
        c.restore();
        c.globalAlpha = 0.7;
        c.fillStyle = '#fffdf7';
        c.fillRect(x - 0.8, y + 4, 1.6, 70);
      }
    }
    c.globalAlpha = 1;

    // ---- 每条道上的双箭头，指向远方 ----
    c.strokeStyle = arrowColor;
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const x of [58, 128, 198]) {
      for (const y of [120, 376]) {
        c.save();
        c.globalAlpha = 0.86;
        c.shadowColor = arrowColor;
        c.shadowBlur = 6;
        c.beginPath();
        c.moveTo(x - 17, y + 10);
        c.lineTo(x, y - 8);
        c.lineTo(x + 17, y + 10);
        c.stroke();
        c.beginPath();
        c.moveTo(x - 17, y + 32);
        c.lineTo(x, y + 14);
        c.lineTo(x + 17, y + 32);
        c.stroke();
        c.restore();
      }
    }
    c.globalAlpha = 1;

    // ---- 星形路徽（四角星母题，每 512px 一组，垂直无缝） ----
    const drawRoadStar = (x: number, y: number, r: number, color: string, alpha: number): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.shadowColor = color;
      c.shadowBlur = r * 0.9;
      c.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const rad = i % 2 === 0 ? r : r * 0.36;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.fill();
      c.restore();
    };
    drawRoadStar(128, 248, 17, theme.id === 'jade' ? '#c9a8ff' : '#ffe066', 0.95);
    drawRoadStar(128, 248, 8, '#ffffff', 0.95);
    drawRoadStar(58, 248, 8, theme.id === 'skyport' ? '#24c8ff' : theme.id === 'sunset' ? '#ff8a3d' : '#5ef2d6', 0.85);
    drawRoadStar(198, 248, 8, theme.id === 'skyport' ? '#7fd4f5' : theme.id === 'sunset' ? '#ffe36e' : '#c9a8ff', 0.85);
    // 小星点
    c.fillStyle = theme.id === 'sunset' ? '#ff8a3d' : theme.id === 'jade' ? '#5ef2d6' : '#ffe066';
    for (let y = 24; y < h; y += 64) {
      for (const x of [58, 128, 198]) {
        c.globalAlpha = 0.55;
        c.beginPath();
        c.arc(x, y, 2.2, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;

    // ---- 路缘亮线 ----
    c.fillStyle = edgeColor;
    c.fillRect(7, 0, 6, h);
    c.fillRect(w - 13, 0, 6, h);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fillRect(9, 0, 2, h);
    c.fillRect(w - 11, 0, 2, h);
    c.restore();
  }

  /** 亮青蓝镜面海 / 赤褐沙金 / 靛蓝翡翠水面地面纹理（256 可平铺，随赛道滚动） */
  private drawGround(theme: ThemeDef): void {
    const c = this.groundCanvas.getContext('2d');
    if (!c) return;
    const w = 256;
    const h = 256;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    c.clearRect(0, 0, w, h);

    const base = theme.id === 'skyport' ? '#7fd9f5' : theme.id === 'sunset' ? '#e98f58' : '#4652ac';
    const patchA = theme.id === 'skyport' ? '#9fe8ff' : theme.id === 'sunset' ? '#ffd7a0' : '#6d6fd6';
    const patchB = theme.id === 'skyport' ? '#5fc8f5' : theme.id === 'sunset' ? '#c95a3c' : '#2a2f6a';
    const waves: readonly (readonly [string, number, number, number])[] =
      theme.id === 'skyport'
        ? [
            ['#4ab8e6', 5, 6, 0.45],
            ['#ffffff', 4, 0, 0.62],
            ['#9fe8ff', 3, 3, 0.38],
          ]
        : theme.id === 'sunset'
          ? [
              ['#c95a3c', 5, 6, 0.42],
              ['#ffe36e', 4, 0, 0.6],
              ['#f28b52', 3, 3, 0.38],
            ]
          : [
              ['#2a2f6a', 4, 7, 0.44],
              ['#5ef2d6', 4, 0, 0.6],
              ['#9ff7e4', 2, 3, 0.4],
            ];
    const sparkColor = theme.id === 'skyport' ? '#ffffff' : theme.id === 'sunset' ? '#fff1dc' : '#e8fff8';
    const accent = theme.id === 'skyport' ? '#ffe066' : theme.id === 'sunset' ? '#ffe36e' : '#c9a8ff';

    c.fillStyle = base;
    c.fillRect(0, 0, w, h);

    // 柔和色斑（保持在画布内部，避免平铺接缝）
    for (let i = 0; i < 6; i += 1) {
      const cx = 46 + ((i * 61 + 17) % 164);
      const cy = 40 + ((i * 47 + 23) % 176);
      const rx = 22 + (i % 3) * 7;
      const ry = 10 + (i % 2) * 5;
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = i % 2 === 0 ? patchA : patchB;
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, (i % 4) * 0.6, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 波纹（x 方向周期 32、行距 32，256 平铺无缝）
    for (let row = 0; row < 8; row += 1) {
      const baseY = 16 + row * 32;
      const phase = (row % 4) * (Math.PI / 2);
      for (const [stroke, lw, off, alpha] of waves) {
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

    if (theme.id === 'jade') {
      // 焦散亮纹
      c.strokeStyle = 'rgba(159,247,228,0.5)';
      c.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const cx = 42 + ((i * 53 + 21) % 172);
        const cy = 42 + ((i * 67 + 37) % 172);
        c.beginPath();
        c.ellipse(cx, cy, 16 + (i % 2) * 6, 8 + (i % 2) * 2, (i % 4) * 0.7, 0, Math.PI * 2);
        c.stroke();
      }
    }

    // 星点反光 / 星沙闪光
    for (let i = 0; i < 24; i += 1) {
      const x = 16 + ((i * 73 + 19) % 224);
      const y = 16 + ((i * 41 + 9) % 224);
      const r = 1.2 + (i % 3) * 0.6;
      c.save();
      c.globalAlpha = 0.72;
      c.fillStyle = i % 4 === 0 ? accent : sparkColor;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 5; i += 1) {
      const x = 36 + ((i * 79 + 29) % 184);
      const y = 34 + ((i * 59 + 31) % 188);
      const r = 5 + (i % 2) * 2;
      c.save();
      c.globalAlpha = 0.62;
      c.strokeStyle = i % 2 === 0 ? accent : sparkColor;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x + r, y);
      c.moveTo(x, y - r);
      c.lineTo(x, y + r);
      c.stroke();
      c.restore();
    }
    c.restore();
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
        for (const trap of hazard.traps) {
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
              this.spawnFlash(x, gy, gz, PRISM.lavender, 0.45, 1.35, 0.16);
              this.burst(x, gy, gz, PRISM.pink, 7, 3.6, 0.36, 0.18, 2);
              this.burst(x, gy, gz, PRISM.lavender, 6, 3.2, 0.36, 0.16, 2);
              this.burst(x, gy, gz, PRISM.mint, 4, 2.6, 0.3, 0.14, 2);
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
        const color = Math.random() < 0.5 ? 0xffffff : Math.random() < 0.6 ? PRISM.gold : PRISM.mint;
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
      slot.emblem.rotation.y = t * 0.75;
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
        this.spawnRing(0, 0.12, z + 1.2, PRISM.pink, 0.8, 3.4 + charge * 1.8, 0.3);
        this.spawnRing(0, 0.12, z + 1.2, PRISM.cyan, 0.6, 2.6 + charge * 1.2, 0.26);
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
            n % 2 === 0 ? PRISM.gold : PRISM.cyan,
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
            n === 0 && Math.random() < 0.45 ? 0xffffff : Math.random() < 0.5 ? PRISM.mint : PRISM.cyan,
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
