import * as THREE from 'three';
import {
  BOSS_TRIGGER_D,
  ELITE_ENEMY_LEVEL,
  ENEMY_COLUMN_SPACING,
  JUMP_LAUNCH_DISTANCE,
  JUMP_LAUNCH_HEIGHT,
  JUMP_SPRING_DISTANCE,
  JUMP_SPRING_HEIGHT,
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
  jumpDistanceFor,
  jumpHeightFor,
  type GateTone,
  type JumpVariant,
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
/** 空中 5 颗宝石沿飞行弧线的比例位置（相对 jumpDistanceFor(variant)） */
const JUMP_GEM_FRACTIONS: readonly number[] = [-0.34, -0.5, -0.66, -0.82, -0.93];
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

/** 暗黑猎魔配色 tokens（角色 / 怪物 / Boss / 特效共享；宝石材质独立硬编码不受影响） */
const PRISM = {
  pearl: 0xd6d2c4,
  lavender: 0x8a7bb8,
  cream: 0xc9bfa8,
  indigo: 0x1a2233,
  midnight: 0x24203a,
  cyan: 0x5cf2e0,
  mint: 0x8fffe0,
  pink: 0xff5ad2,
  coral: 0xff7a4d,
  gold: 0xffb84d,
  obsidian: 0x0d0c14,
  steel: 0x6f7a8a,
  iron: 0x30343e,
  ember: 0xff6a2a,
  blood: 0xa8202a,
  frost: 0x9fdcff,
} as const;

/** 普通怪等级牌：深橙余烬渐变 + 旧钢边 + 暖白粗体深黑描边（余烬魔兵） */
const NORMAL_BADGE_PLATE: PlateStyle = {
  fillTop: '#d85a22',
  fillBottom: '#4a1810',
  border: '#c8c2b2',
  borderWidth: 10,
  textFill: '#fff1de',
  textStroke: '#160a08',
  glow: 'rgba(255,106,42,0.55)',
  glowBlur: 10,
};

/** 精英怪等级牌：暗红血甲 + 骨白边 + 骨白字（暗甲魔将） */
const ELITE_BADGE_PLATE: PlateStyle = {
  fillTop: '#7a1520',
  fillBottom: '#240a10',
  border: '#d6d2c4',
  borderWidth: 10,
  textFill: '#f4eee0',
  textStroke: '#12060a',
  glow: 'rgba(168,32,42,0.65)',
  glowBlur: 11,
};

/** Boss 等级牌：黑曜底 + 熔金边 + 暗紫光晕，压在 Boss 头顶也不挡 HUD */
const BOSS_BADGE_PLATE: PlateStyle = {
  fillTop: '#1c1828',
  fillBottom: '#0d0c14',
  border: '#ffb84d',
  borderWidth: 12,
  textFill: '#fff4e2',
  textStroke: '#0d0c14',
  glow: 'rgba(138,123,184,0.65)',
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

/** 把几块几何体按顶点色合成一块（position / normal / uv / color），供暗黑魔物单 mesh 使用 */
function mergeColoredGeos(parts: readonly ColoredPart[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  let hasUv = true;
  let vertexCount = 0;
  for (const part of parts) {
    const geo = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    if (!uv) hasUv = false;
    tint.setHex(part.color);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nor) normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (uv) uvs.push(uv.getX(i), uv.getY(i));
      colors.push(tint.r, tint.g, tint.b);
    }
    vertexCount += pos.count;
    if (geo !== part.geo) geo.dispose();
    part.geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length === positions.length) {
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  }
  if (hasUv && uvs.length === vertexCount * 2) {
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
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

/** 可平铺确定性伪随机（避免每次启动贴图随机变化） */
function seededRand(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** 跨边界重复绘制，让划痕/铆钉在平铺时无缝衔接 */
function wrapDraw(size: number, x: number, y: number, draw: (dx: number, dy: number) => void): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      const dx = x + ox;
      const dy = y + oy;
      if (dx < -48 || dx > size + 48 || dy < -48 || dy > size + 48) continue;
      draw(dx, dy);
    }
  }
}

/** 金属/甲胄划痕贴图：灰白底 + 细划痕 + 边缘磨损 + 铆钉暗点，可无缝 repeat（与颜色相乘保留皮肤色可辨） */
function createMetalScratchTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#b4b8c0';
    c.fillRect(0, 0, size, size);
    const rand = seededRand(911);
    for (let i = 0; i < 300; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 132 + Math.floor(rand() * 88);
      c.fillStyle = `rgba(${v},${v + 3},${v + 8},0.3)`;
      c.fillRect(x, y, 3 + rand() * 9, 2 + rand() * 4);
    }
    c.lineCap = 'round';
    for (let i = 0; i < 120; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 8 + rand() * 38;
      const a = rand() * Math.PI;
      const dark = rand() < 0.55;
      c.strokeStyle = dark ? `rgba(40,44,54,${0.2 + rand() * 0.35})` : `rgba(238,242,248,${0.18 + rand() * 0.3})`;
      c.lineWidth = 0.6 + rand() * 1.6;
      wrapDraw(size, x, y, (dx, dy) => {
        c.beginPath();
        c.moveTo(dx, dy);
        c.lineTo(dx + Math.cos(a) * len, dy + Math.sin(a) * len);
        c.stroke();
      });
    }
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.8 + rand() * 1.4;
      wrapDraw(size, x, y, (dx, dy) => {
        c.fillStyle = 'rgba(28,32,40,0.55)';
        c.beginPath();
        c.arc(dx, dy, r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(232,236,244,0.4)';
        c.beginPath();
        c.arc(dx - r * 0.3, dy - r * 0.3, r * 0.42, 0, Math.PI * 2);
        c.fill();
      });
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 布料/皮革织纹贴图：细斜纹 + 磨损斑 + 缝线，可平铺 repeat */
function createClothTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#b6b2a8';
    c.fillRect(0, 0, size, size);
    c.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 4) {
      c.strokeStyle = 'rgba(38,36,32,0.16)';
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + size, size);
      c.stroke();
      c.strokeStyle = 'rgba(240,238,230,0.13)';
      c.beginPath();
      c.moveTo(i, size);
      c.lineTo(i + size, 0);
      c.stroke();
    }
    const rand = seededRand(313);
    for (let i = 0; i < 40; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const dark = rand() < 0.6;
      c.fillStyle = dark ? `rgba(30,28,26,${0.06 + rand() * 0.12})` : `rgba(236,232,222,${0.05 + rand() * 0.1})`;
      c.beginPath();
      c.ellipse(x, y, 4 + rand() * 14, 2 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = 'rgba(26,24,22,0.24)';
    c.lineWidth = 1.4;
    for (let y = 16; y < size; y += 32) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(size, y);
      c.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 恶魔皮革/鳞片贴图：错位鳞片 + 暗缝 + 裂纹，可平铺 repeat */
function createScaleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#7e8088';
    c.fillRect(0, 0, size, size);
    const rand = seededRand(53);
    const w = 32;
    const h = 26;
    for (let r = -1; r <= size / (h * 0.78) + 1; r += 1) {
      for (let col = -1; col <= size / w + 1; col += 1) {
        const cx = col * w + (r % 2 === 0 ? 0 : w / 2);
        const cy = r * h * 0.78;
        const g = 112 + Math.floor(rand() * 84);
        c.fillStyle = `rgb(${g},${g + 2},${g + 6})`;
        c.strokeStyle = 'rgba(20,22,28,0.72)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(cx, cy - h * 0.42);
        c.lineTo(cx + w * 0.48, cy);
        c.lineTo(cx, cy + h * 0.52);
        c.lineTo(cx - w * 0.48, cy);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 12 + rand() * 34;
      const a = rand() * Math.PI;
      c.strokeStyle = `rgba(12,13,18,${0.35 + rand() * 0.3})`;
      c.lineWidth = 0.8 + rand() * 1.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 发光符文/裂纹贴图：暗底 + 细发光缝（作为 emissiveMap 由材质自发光色着色） */
function createRuneGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#030408';
    c.fillRect(0, 0, size, size);
    const rand = seededRand(877);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < 16; i += 1) {
      let x = rand() * size;
      let y = rand() * size;
      c.strokeStyle = `rgba(255,255,255,${0.55 + rand() * 0.4})`;
      c.lineWidth = 1 + rand() * 1.4;
      c.beginPath();
      c.moveTo(x, y);
      const steps = 3 + Math.floor(rand() * 4);
      let a = rand() * Math.PI * 2;
      for (let s = 0; s < steps; s += 1) {
        a += (rand() - 0.5) * 1.7;
        const seg = 5 + rand() * 12;
        x += Math.cos(a) * seg;
        y += Math.sin(a) * seg;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 普通怪「余烬魔兵」：原创暗黑低阶魔物，深色鳞皮 + 暗铁甲片 + 弯角兽面 + 余烬发光双眼，脚底 y≈0，面朝 +z */
function buildJellyEnemyGeometry(bodyColor: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  // 三款 palette 统一成余烬基调：珊瑚→橙、绯红、暗紫
  const tone = bodyColor === PRISM.pink ? PRISM.blood : bodyColor === PRISM.lavender ? PRISM.lavender : PRISM.coral;
  const ember = bodyColor === PRISM.lavender ? mixColor(PRISM.lavender, PRISM.ember, 0.18) : mixColor(tone, PRISM.ember, 0.38);
  const emberHot = mixColor(ember, 0xffffff, 0.42);
  const scaleDark = mixColor(PRISM.obsidian, tone, 0.42);
  const scaleMid = mixColor(PRISM.iron, tone, 0.45);
  const plate = mixColor(PRISM.steel, tone, 0.35);
  const plateDark = mixColor(PRISM.obsidian, PRISM.iron, 0.65);
  const cloth = mixColor(PRISM.midnight, tone, 0.18);
  const bone = mixColor(PRISM.cream, tone, 0.14);

  for (const side of [-1, 1]) {
    // 战靴 + 前爪 + 护胫 + 护膝尖刺 + 大腿鳞皮
    addBox(parts, plateDark, 0.2, 0.15, 0.34, side * 0.2, 0.08, 0.07);
    for (const toe of [-0.06, 0.06]) {
      addCone(parts, bone, 0.042, 0.15, 5, side * 0.2 + toe, 0.08, 0.27, Math.PI / 2, 0, 0);
    }
    addBox(parts, scaleMid, 0.17, 0.42, 0.18, side * 0.2, 0.37, 0);
    addBox(parts, plate, 0.15, 0.3, 0.08, side * 0.2, 0.42, 0.11);
    addCone(parts, plate, 0.07, 0.17, 5, side * 0.2, 0.57, 0.14, 0.95, 0, 0);
    addCyl(parts, scaleDark, 0.09, 0.11, 0.22, 6, side * 0.19, 0.68, 0);
  }
  // 腰胯 + 暗铁腰带 + 余烬腰扣 + 破烂腰布
  addBox(parts, scaleDark, 0.42, 0.18, 0.3, 0, 0.78, 0);
  addBox(parts, plate, 0.48, 0.08, 0.34, 0, 0.86, 0);
  addOcta(parts, ember, 0.07, 0, 0.86, 0.19);
  addBox(parts, cloth, 0.2, 0.3, 0.05, 0, 0.64, 0.17, 0.08, 0, 0.06);
  addBox(parts, cloth, 0.15, 0.24, 0.05, 0.16, 0.67, 0.14, 0.05, 0, -0.16);
  addBox(parts, cloth, 0.24, 0.34, 0.05, 0, 0.62, -0.17, -0.08, 0, -0.05);
  // 鳞皮躯干 + 棱角胸甲 + 余烬裂纹
  addCyl(parts, scaleDark, 0.22, 0.3, 0.46, 6, 0, 1.06, 0);
  addBox(parts, plate, 0.42, 0.26, 0.12, 0, 1.13, 0.2);
  addOcta(parts, plateDark, 0.19, 0, 1.14, 0.22, 1.15, 0.9, 0.5);
  addOcta(parts, ember, 0.075, 0, 1.12, 0.3);
  for (const side of [-1, 1]) {
    addBox(parts, ember, 0.03, 0.14, 0.03, side * 0.1, 1.06, 0.29, 0, 0, side * 0.5);
    // 肩甲 + 尖刺 + 手臂 + 利爪
    addOcta(parts, plateDark, 0.17, side * 0.34, 1.25, 0, 1.15, 0.8, 1.05);
    addCone(parts, plate, 0.07, 0.2, 5, side * 0.43, 1.38, -0.02, 0, 0, -side * 0.55);
    parts.push({ geo: capsuleBetween(vec(side * 0.36, 1.2, 0.01), vec(side * 0.48, 0.98, 0.08), 0.072, 8, 4), color: scaleMid });
    parts.push({ geo: capsuleBetween(vec(side * 0.46, 1.0, 0.08), vec(side * 0.52, 0.85, 0.16), 0.085, 8, 4), color: plate });
    for (const c of [-0.05, 0, 0.05]) {
      addCone(parts, bone, 0.032, 0.15, 5, side * 0.52 + c, 0.8, 0.23, 1.85, 0, 0);
    }
  }
  // 颈部 + 兽面头盔 + 眉骨 + 獠牙 + 发光双眼 + 弯角
  addCyl(parts, scaleMid, 0.09, 0.11, 0.1, 8, 0, 1.34, 0.02);
  addBox(parts, plateDark, 0.27, 0.24, 0.28, 0, 1.46, 0.02);
  addBox(parts, plate, 0.3, 0.06, 0.12, 0, 1.53, 0.14);
  addBox(parts, bone, 0.19, 0.11, 0.08, 0, 1.4, 0.17);
  for (const side of [-1, 1]) {
    addBox(parts, emberHot, 0.06, 0.035, 0.03, side * 0.075, 1.47, 0.175, 0, 0, side * 0.16);
    addCone(parts, bone, 0.026, 0.1, 5, side * 0.055, 1.32, 0.18, Math.PI, 0, 0);
    addCone(parts, scaleDark, 0.065, 0.22, 5, side * 0.17, 1.61, -0.02, 0, 0, -side * 0.5);
    addCone(parts, bone, 0.038, 0.15, 5, side * 0.25, 1.7, -0.04, 0, 0, -side * 0.8);
  }
  return mergeColoredGeos(parts);
}

/** 精英「暗甲魔将」：黑铁重甲 + 骨白骷髅面甲 + 巨型弯角 + 熔核裂纹 + 残破披风，身高约 2.4，脚底 y≈0 */
function buildEliteEnemyGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const ironDark = PRISM.obsidian;
  const iron = mixColor(PRISM.iron, PRISM.steel, 0.35);
  const ironEdge = PRISM.steel;
  const bone = PRISM.pearl;
  const boneShade = PRISM.cream;
  const cloth = PRISM.midnight;
  const ember = PRISM.ember;
  const emberHot = mixColor(PRISM.ember, 0xffffff, 0.45);
  const blood = PRISM.blood;

  // 厚重战靴 + 爪趾 + 护胫 + 膝刺 + 大腿甲 + 胯甲
  for (const side of [-1, 1]) {
    addBox(parts, ironDark, 0.28, 0.2, 0.46, side * 0.3, 0.11, 0.09);
    for (const toe of [-0.08, 0.08]) {
      addCone(parts, boneShade, 0.055, 0.18, 5, side * 0.3 + toe, 0.1, 0.34, Math.PI / 2, 0, 0);
    }
    addBox(parts, iron, 0.24, 0.5, 0.24, side * 0.3, 0.48, 0);
    addBox(parts, ironEdge, 0.2, 0.34, 0.08, side * 0.3, 0.52, 0.15);
    addCone(parts, ironEdge, 0.09, 0.22, 5, side * 0.3, 0.76, 0.18, 1.0, 0, 0);
    addBox(parts, ironDark, 0.22, 0.3, 0.22, side * 0.29, 0.9, 0);
    addBox(parts, iron, 0.16, 0.3, 0.26, side * 0.43, 0.98, 0.02, 0, 0, side * 0.16);
  }
  // 腰胯 + 铁腰带 + 余烬腰扣 + 破烂腰布
  addBox(parts, ironDark, 0.62, 0.22, 0.4, 0, 1.08, 0);
  addBox(parts, ironEdge, 0.68, 0.09, 0.44, 0, 1.19, 0);
  addOcta(parts, ember, 0.1, 0, 1.19, 0.25);
  addBox(parts, cloth, 0.26, 0.46, 0.06, 0, 0.86, 0.23, 0.06, 0, 0.04);
  addBox(parts, cloth, 0.16, 0.36, 0.06, 0.2, 0.9, 0.2, 0.04, 0, -0.12);
  addBox(parts, cloth, 0.3, 0.5, 0.06, 0, 0.84, -0.23, -0.06, 0, -0.04);
  // 重甲躯干 + 棱角胸甲 + 熔核与发光裂纹
  addBox(parts, ironDark, 0.62, 0.5, 0.42, 0, 1.44, 0);
  addBox(parts, iron, 0.56, 0.34, 0.14, 0, 1.5, 0.24);
  addBox(parts, ironEdge, 0.5, 0.08, 0.1, 0, 1.65, 0.26);
  addBox(parts, blood, 0.06, 0.44, 0.05, 0.16, 1.47, 0.33, 0, 0, 0.6);
  addOcta(parts, ember, 0.13, 0, 1.48, 0.33);
  addBox(parts, emberHot, 0.05, 0.06, 0.04, 0, 1.48, 0.36);
  const cracks: readonly [number, number, number][] = [
    [-0.2, 1.58, 0.55],
    [0.22, 1.54, -0.5],
    [-0.14, 1.34, -0.7],
    [0.18, 1.36, 0.65],
  ];
  for (const [cx, cy, rz] of cracks) {
    addBox(parts, ember, 0.035, 0.2, 0.03, cx, cy, 0.31, 0, 0, rz);
  }
  // 厚重肩甲 + 尖刺 + 粗壮手臂 + 利爪重拳
  for (const side of [-1, 1]) {
    addOcta(parts, ironDark, 0.3, side * 0.7, 1.72, 0, 1.2, 0.85, 1.1);
    addBox(parts, iron, 0.36, 0.12, 0.4, side * 0.72, 1.84, 0, 0, 0, -side * 0.18);
    addCone(parts, ironEdge, 0.12, 0.34, 5, side * 0.86, 2.0, -0.02, 0, 0, -side * 0.55);
    addCone(parts, ironEdge, 0.09, 0.26, 5, side * 0.62, 1.96, -0.08, 0, 0, -side * 0.25);
    parts.push({ geo: capsuleBetween(vec(side * 0.72, 1.62, 0.02), vec(side * 0.96, 1.2, 0.08), 0.14, 10, 5), color: ironDark });
    parts.push({ geo: capsuleBetween(vec(side * 0.94, 1.24, 0.08), vec(side * 1.02, 0.9, 0.18), 0.16, 10, 5), color: iron });
    addBox(parts, ironEdge, 0.34, 0.1, 0.34, side * 1.0, 1.04, 0.14, 0, 0, side * 0.2);
    addOcta(parts, ironDark, 0.2, side * 1.02, 0.8, 0.22, 1.05, 0.95, 1.05);
    for (const c of [-0.09, 0, 0.09]) {
      addCone(parts, boneShade, 0.045, 0.2, 5, side * 1.02 + c, 0.73, 0.34, 1.8, 0, 0);
    }
  }
  // 残破披风（背后撕裂三角下摆）
  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.5, 1.78);
  capeShape.lineTo(0.5, 1.78);
  capeShape.lineTo(0.46, 1.25);
  capeShape.lineTo(0.34, 0.9);
  capeShape.lineTo(0.22, 1.04);
  capeShape.lineTo(0.1, 0.62);
  capeShape.lineTo(-0.04, 0.88);
  capeShape.lineTo(-0.18, 0.55);
  capeShape.lineTo(-0.3, 0.98);
  capeShape.lineTo(-0.42, 0.86);
  capeShape.lineTo(-0.48, 1.3);
  capeShape.closePath();
  const capeGeo = new THREE.ExtrudeGeometry(capeShape, { depth: 0.05, bevelEnabled: false });
  capeGeo.translate(0, 0, -0.36);
  parts.push({ geo: capeGeo, color: cloth });
  // 颈甲 + 黑铁角盔 + 骨白骷髅面甲 + 发光眼 + 巨型弯角
  addCyl(parts, ironDark, 0.14, 0.17, 0.14, 8, 0, 1.82, 0.02);
  addOcta(parts, ironDark, 0.34, 0, 2.0, 0.04, 1.0, 0.96, 0.98);
  addBox(parts, bone, 0.32, 0.3, 0.14, 0, 1.98, 0.26);
  addBox(parts, boneShade, 0.24, 0.12, 0.1, 0, 1.84, 0.28);
  addBox(parts, iron, 0.36, 0.07, 0.14, 0, 2.13, 0.25);
  for (const side of [-1, 1]) {
    addBox(parts, PRISM.obsidian, 0.11, 0.08, 0.06, side * 0.09, 2.02, 0.34);
    addBox(parts, emberHot, 0.065, 0.045, 0.05, side * 0.09, 2.02, 0.36);
    addCone(parts, bone, 0.032, 0.11, 5, side * 0.08, 1.77, 0.32, Math.PI, 0, 0);
    const horn = new THREE.TorusGeometry(0.28, 0.07, 7, 14, Math.PI * 0.95);
    horn.rotateZ(side > 0 ? -0.5 : Math.PI + 0.5);
    horn.translate(side * 0.34, 2.08, 0.0);
    parts.push({ geo: horn, color: ironDark });
    addCone(parts, boneShade, 0.07, 0.2, 6, side * 0.5, 2.26, -0.02, 0, 0, -side * 0.8);
  }
  return mergeColoredGeos(parts);
}

/** 陷阱底座：黑曜铁底座 + 暗钢面板 + 暗红警示条（顶点色合并成一块） */
function createTrapBaseGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  addBox(parts, 0x12131a, 2.08, 0.12, 1.94, 0, 0.06, 0);
  addBox(parts, 0x262a34, 2.14, 0.1, 2.0, 0, 0.17, 0);
  addBox(parts, 0x0c0d13, 1.72, 0.03, 1.56, 0, 0.226, 0);
  addBox(parts, PRISM.blood, 2.16, 0.04, 0.1, 0, 0.228, 0.94);
  addBox(parts, PRISM.blood, 2.16, 0.04, 0.1, 0, 0.228, -0.94);
  addBox(parts, PRISM.blood, 0.1, 0.04, 1.9, -1.02, 0.228, 0);
  addBox(parts, PRISM.blood, 0.1, 0.04, 1.9, 1.02, 0.228, 0);
  // 四角暗红余烬警示块
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(parts, mixColor(PRISM.blood, PRISM.ember, 0.45), 0.26, 0.05, 0.26, sx * 0.84, 0.232, sz * 0.78);
    }
  }
  return mergeColoredGeos(parts);
}

/** 陷阱尖刺：3 排黑曜/暗钢四棱锥齿 + 熔橙尖端（顶点色，排成尖刺地毯） */
function createTrapSpikeGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  for (const z of [-0.62, 0, 0.62]) {
    for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) {
      const lower = new THREE.ConeGeometry(0.15, 0.34, 4);
      lower.rotateY(Math.PI / 4);
      lower.translate(x, 0.22 + 0.17, z);
      parts.push({ geo: lower, color: 0x1a1b22 });
      const mid = new THREE.ConeGeometry(0.11, 0.2, 4);
      mid.rotateY(Math.PI / 4);
      mid.translate(x, 0.22 + 0.34 + 0.08, z);
      parts.push({ geo: mid, color: PRISM.steel });
      const tip = new THREE.ConeGeometry(0.06, 0.16, 4);
      tip.rotateY(Math.PI / 4);
      tip.translate(x, 0.22 + 0.34 + 0.2 + 0.06, z);
      parts.push({ geo: tip, color: PRISM.ember });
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

/** 三形态暗黑双刃：弯刃（暗钢）/ 长刃（旧铁）/ 晶刃（暗紫晶），顶点色沿刃长加深并保留清晰刃形 */
function createBladeGeometry(shape: WeaponId): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (shape === 'twin') {
    s.moveTo(0, -0.16);
    s.quadraticCurveTo(0.48, -0.58, 1.1, -0.22);
    s.quadraticCurveTo(0.64, -0.3, 0.12, 0.14);
    s.closePath();
  } else if (shape === 'long') {
    s.moveTo(0, -0.14);
    s.lineTo(0.5, -0.3);
    s.lineTo(1.05, -0.24);
    s.lineTo(1.52, -0.08);
    s.lineTo(0.92, -0.16);
    s.lineTo(0.12, 0.14);
    s.closePath();
  } else {
    s.moveTo(0, -0.15);
    s.lineTo(0.34, -0.44);
    s.lineTo(0.58, -0.28);
    s.lineTo(0.92, -0.54);
    s.lineTo(1.12, -0.14);
    s.lineTo(0.74, -0.22);
    s.lineTo(0.44, 0.04);
    s.lineTo(0.12, 0.14);
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.035);
  const pos = geo.getAttribute('position');
  let tipX = 0.01;
  for (let i = 0; i < pos.count; i += 1) tipX = Math.max(tipX, pos.getX(i));
  const start = new THREE.Color(shape === 'twin' ? 0x3c485c : shape === 'long' ? 0x3a3228 : 0x241a3a);
  const mid = new THREE.Color(shape === 'twin' ? 0x5f6f86 : shape === 'long' ? 0x6a5a40 : 0x4a3370);
  const tip = new THREE.Color(shape === 'twin' ? 0xa9bdd4 : shape === 'long' ? 0xc8a25e : 0x9a7ad8);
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

/** Boss 黑铁巨爪重拳：暗铁拳甲 + 四根前伸利爪 + 青蓝晶核拳钉 + 熔橙侧刺（保留 side 参数与返回几何） */
function buildBossFistGeometry(side: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const main = new THREE.IcosahedronGeometry(0.78, 0);
  main.scale(1.02, 0.95, 1.05);
  parts.push({ geo: main, color: PRISM.iron });

  const knuckle = new THREE.OctahedronGeometry(0.62, 0);
  knuckle.scale(1.05, 0.72, 0.82);
  knuckle.translate(0, 0.26, 0.36);
  parts.push({ geo: knuckle, color: PRISM.obsidian });

  for (let i = 0; i < 4; i += 1) {
    const x = -0.42 + i * 0.28;
    const claw = new THREE.ConeGeometry(0.135, 0.62, 5);
    claw.rotateX(Math.PI / 2 - 0.22);
    claw.translate(x, 0.2 - Math.abs(x) * 0.2, 0.58);
    parts.push({ geo: claw, color: i % 2 === 0 ? PRISM.steel : PRISM.obsidian });
  }
  const core = new THREE.OctahedronGeometry(0.25, 0);
  core.scale(0.9, 1.15, 0.9);
  core.translate(side * 0.1, 0.02, 0.64);
  parts.push({ geo: core, color: PRISM.frost });

  const spikes: readonly { readonly x: number; readonly y: number; readonly z: number; readonly r: number; readonly color: number; readonly rz: number }[] = [
    { x: side * 0.56, y: 0.26, z: 0.04, r: 0.2, color: PRISM.ember, rz: -side * 0.8 },
    { x: side * 0.5, y: -0.3, z: 0.12, r: 0.18, color: PRISM.obsidian, rz: -side * 1.4 },
    { x: side * 0.12, y: 0.66, z: 0.08, r: 0.18, color: PRISM.steel, rz: -side * 0.2 },
    { x: -side * 0.16, y: -0.58, z: 0.06, r: 0.16, color: PRISM.obsidian, rz: side * 1.1 },
  ];
  for (const s of spikes) {
    const geo = new THREE.ConeGeometry(s.r, s.r * 3.1, 5);
    geo.rotateZ(s.rz);
    geo.translate(s.x, s.y, s.z);
    parts.push({ geo, color: s.color });
  }
  return mergeColoredGeos(parts);
}

/** Boss 巨型弯角：黑铁角基 + 暗钢角身 + 骨白角尖 + 余烬镶钉（保留 side 参数与约 6.2 的顶端高度） */
function buildBossHornGeometry(side: number): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const base = new THREE.CylinderGeometry(0.3, 0.42, 0.34, 6);
  base.rotateZ(side * 0.4);
  base.translate(side * 0.56, 5.02, 0.22);
  parts.push({ geo: base, color: PRISM.obsidian });

  const horn = new THREE.TorusGeometry(0.58, 0.19, 8, 16, Math.PI * 0.95);
  horn.rotateZ(side > 0 ? -0.55 : Math.PI + 0.55);
  horn.translate(side * 0.78, 5.46, 0.1);
  parts.push({ geo: horn, color: PRISM.iron });

  const ridge = new THREE.TorusGeometry(0.46, 0.075, 6, 14, Math.PI * 0.9);
  ridge.rotateZ(side > 0 ? -0.55 : Math.PI + 0.55);
  ridge.translate(side * 0.8, 5.48, 0.22);
  parts.push({ geo: ridge, color: PRISM.steel });

  const tip = new THREE.ConeGeometry(0.15, 0.42, 6);
  tip.rotateZ(-side * 0.95);
  tip.translate(side * 1.28, 6.06, 0.04);
  parts.push({ geo: tip, color: PRISM.cream });

  const stud = new THREE.OctahedronGeometry(0.13, 0);
  stud.translate(side * 1.0, 5.82, 0.3);
  parts.push({ geo: stud, color: PRISM.ember });
  return mergeColoredGeos(parts);
}

/** Boss 胸口熔核外圈暗铁棘冠（围绕发光核心的放射尖刺，替代星芒） */
function buildBossTeethGeometry(): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const count = 10;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const long = i % 2 === 0;
    const spike = new THREE.ConeGeometry(long ? 0.13 : 0.09, long ? 0.44 : 0.28, 4);
    spike.rotateZ(a - Math.PI / 2);
    spike.translate(Math.cos(a) * 0.84, 3.55 + Math.sin(a) * 0.84, 1.54);
    parts.push({ geo: spike, color: i % 5 === 0 ? PRISM.frost : long ? PRISM.ember : PRISM.steel });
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

/** 弹簧线圈跳台面板（深蓝底 + 亮青圆环 + 白/亮青向上箭头，无暖金糖果装饰；纹理顶部对应赛道前方） */
function createSpringPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 256);
    // 冷青白金属外框
    roundRectPath(c, 5, 5, 246, 246, 36);
    c.fillStyle = '#cfe6f2';
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 6;
    c.stroke();
    // 深蓝金属面板底
    const grad = c.createLinearGradient(0, 18, 0, 238);
    grad.addColorStop(0, '#1d5fc4');
    grad.addColorStop(0.48, '#123a8e');
    grad.addColorStop(1, '#081d52');
    roundRectPath(c, 16, 16, 224, 224, 28);
    c.fillStyle = grad;
    c.fill();
    // 细板缝 + 四角铆钉
    c.strokeStyle = 'rgba(127,232,255,0.28)';
    c.lineWidth = 2;
    roundRectPath(c, 24, 24, 208, 208, 22);
    c.stroke();
    c.fillStyle = '#9fe8ff';
    for (const [dx, dy] of [
      [32, 32],
      [224, 32],
      [32, 224],
      [224, 224],
    ]) {
      c.beginPath();
      c.arc(dx, dy, 5, 0, Math.PI * 2);
      c.fill();
    }
    // 亮青发光圆环
    c.save();
    c.shadowColor = 'rgba(53,224,255,0.95)';
    c.shadowBlur = 16;
    c.strokeStyle = '#35e0ff';
    c.lineWidth = 13;
    c.beginPath();
    c.arc(128, 128, 84, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.strokeStyle = '#e8fbff';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(128, 128, 84, 0, Math.PI * 2);
    c.stroke();
    // 环上四枚青色铆钉
    c.fillStyle = '#7ff2ff';
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      c.beginPath();
      c.arc(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84, 6, 0, Math.PI * 2);
      c.fill();
    }
    // 中央向上粗箭头（亮青描边 + 白色芯）
    const arrow = (cy: number, scale: number): void => {
      c.lineCap = 'butt';
      c.lineJoin = 'miter';
      c.save();
      c.shadowColor = 'rgba(53,224,255,0.95)';
      c.shadowBlur = 12;
      c.strokeStyle = '#35e0ff';
      c.lineWidth = 22 * scale;
      c.beginPath();
      c.moveTo(128 - 42 * scale, cy + 22 * scale);
      c.lineTo(128, cy - 26 * scale);
      c.lineTo(128 + 42 * scale, cy + 22 * scale);
      c.stroke();
      c.restore();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 9 * scale;
      c.beginPath();
      c.moveTo(128 - 38 * scale, cy + 19 * scale);
      c.lineTo(128, cy - 24 * scale);
      c.lineTo(128 + 38 * scale, cy + 19 * scale);
      c.stroke();
    };
    arrow(96, 1.12);
    arrow(154, 0.88);
    // 底部短竖线（硬朗箭头杆）
    c.fillStyle = '#e8fbff';
    c.fillRect(122, 172, 12, 26);
    c.fillStyle = '#7ff2ff';
    c.fillRect(124, 174, 8, 22);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** 蓝箭头弹射板面板（亮青蓝底 + 3 个粗白色向上 chevron + 青白发光描边 + 细金属框） */
function createLaunchPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    c.clearRect(0, 0, 256, 256);
    // 细金属外框
    roundRectPath(c, 4, 4, 248, 248, 22);
    c.fillStyle = '#c8dcec';
    c.fill();
    c.strokeStyle = '#7f9ab2';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = '#eef7ff';
    for (const [dx, dy] of [
      [20, 20],
      [236, 20],
      [20, 236],
      [236, 236],
    ]) {
      c.beginPath();
      c.arc(dx, dy, 5, 0, Math.PI * 2);
      c.fill();
    }
    // 亮青蓝发光面板
    const grad = c.createLinearGradient(0, 14, 0, 242);
    grad.addColorStop(0, '#58d4ff');
    grad.addColorStop(0.45, '#1b8cff');
    grad.addColorStop(1, '#0b45c4');
    roundRectPath(c, 14, 14, 228, 228, 16);
    c.fillStyle = grad;
    c.fill();
    c.save();
    roundRectPath(c, 14, 14, 228, 228, 16);
    c.shadowColor = 'rgba(127,242,255,0.95)';
    c.shadowBlur = 14;
    c.strokeStyle = '#7ff2ff';
    c.lineWidth = 7;
    c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(232,251,255,0.85)';
    c.lineWidth = 2;
    roundRectPath(c, 24, 24, 208, 208, 12);
    c.stroke();
    // 3 个粗白色向上 chevron 箭头
    const chevron = (cy: number): void => {
      c.lineCap = 'butt';
      c.lineJoin = 'miter';
      c.save();
      c.shadowColor = 'rgba(127,242,255,0.95)';
      c.shadowBlur = 10;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 26;
      c.beginPath();
      c.moveTo(66, cy + 26);
      c.lineTo(128, cy - 24);
      c.lineTo(190, cy + 26);
      c.stroke();
      c.restore();
      c.strokeStyle = 'rgba(159,242,255,0.95)';
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(70, cy + 23);
      c.lineTo(128, cy - 23);
      c.lineTo(186, cy + 23);
      c.stroke();
    };
    chevron(64);
    chevron(126);
    chevron(188);
    // 两侧细导向刻线
    c.fillStyle = 'rgba(232,251,255,0.55)';
    c.fillRect(32, 30, 4, 196);
    c.fillRect(220, 30, 4, 196);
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

/** 低模阶梯塔楼：主体矩形 + 顶部收分/压顶 + 竖向灯窗列（冷硬建筑几何，替代糖果条纹塔） */
function addTowerBlock(
  parts: ColoredPart[],
  body: number,
  trim: number,
  win: number,
  x: number,
  baseY: number,
  w: number,
  h: number,
  d: number,
): void {
  addBox(parts, body, w, h, d, x, baseY + h / 2, 0);
  addBox(parts, trim, w * 1.06, Math.max(0.18, h * 0.06), d * 1.06, x, baseY + h + 0.08, 0);
  addBox(parts, body, w * 0.62, h * 0.14, d * 0.62, x, baseY + h + h * 0.07 + 0.14, 0);
  addBox(parts, trim, w * 0.68, 0.14, d * 0.68, x, baseY + h + h * 0.14 + 0.2, 0);
  const cols = Math.max(1, Math.floor(w / 1.25));
  const rows = Math.max(1, Math.floor(h / 2.4));
  for (let r = 0; r < rows; r += 1) {
    for (let cc = 0; cc < cols; cc += 1) {
      if ((r * 3 + cc) % 4 === 3) continue;
      const wy = baseY + 1.2 + r * 2.3;
      if (wy > baseY + h - 0.8) continue;
      const wx = x + (cc - (cols - 1) / 2) * (w / cols);
      addBox(parts, win, Math.min(0.42, (w / cols) * 0.34), 0.72, 0.08, wx, wy, d / 2 + 0.04);
    }
  }
}

/** 浮空岛/浮空平台：棱角岩台 + 倒锥岩体 + 边缘金属/石质压环 */
function addFloatingIsland(
  parts: ColoredPart[],
  top: number,
  rock: number,
  trim: number,
  x: number,
  y: number,
  r: number,
): void {
  addCyl(parts, top, r, r * 1.04, r * 0.34, 8, x, y, 0);
  addCyl(parts, trim, r * 1.02, r * 1.02, r * 0.1, 8, x, y + r * 0.19, 0);
  const h = r * 1.15;
  addCone(parts, rock, r * 0.82, h, 6, x, y - h * 0.5 - r * 0.14, 0, Math.PI, 0, 0);
  addOcta(parts, trim, r * 0.16, x - r * 0.42, y + r * 0.34, 0.2, 0.85, 1.3, 0.85);
}

/* ---------------------------- 主题道具几何 ---------------------------- */

function createSkyportPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 冰港高楼（冷青蓝分层塔楼 + 少量亮窗 + 天线桅杆）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x2f6f9a, 2.4, 0.5, 2.2, 0, 0.25, 0);
    addTowerBlock(p, 0x8fc6de, 0x3f8fc0, 0x9ff2ff, 0, 0.5, 2.0, 4.6, 1.8);
    addBox(p, 0x5fa8cc, 1.25, 1.4, 1.2, 0, 5.9, 0);
    addBox(p, 0x2f6f9a, 1.4, 0.16, 1.34, 0, 6.68, 0);
    addCyl(p, 0x2a5570, 0.06, 0.09, 1.7, 6, 0, 7.55, 0);
    addOcta(p, 0x9ff2ff, 0.16, 0, 8.5, 0, 0.8, 1.4, 0.8);
    addBox(p, 0x4fa8d8, 0.24, 0.9, 0.24, 0.72, 7.2, 0.3);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 系泊桩与金属塔架（深钢柱 + 青色灯带 + 横臂）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x1e3a4c, 0.9, 1.05, 0.36, 10, 0, 0.18, 0);
    addCyl(p, 0x2a4d63, 0.34, 0.44, 3.6, 10, 0, 1.95, 0);
    addCyl(p, 0x9fd4ee, 0.48, 0.5, 0.22, 10, 0, 0.5, 0);
    addCyl(p, 0x9fd4ee, 0.42, 0.46, 0.18, 10, 0, 3.1, 0);
    addCyl(p, 0x3f8fc0, 0.5, 0.58, 0.3, 10, 0, 3.86, 0);
    addBox(p, 0x2a4d63, 2.4, 0.2, 0.24, 0.72, 3.35, 0);
    addBox(p, 0x9ff2ff, 0.26, 0.42, 0.26, 1.8, 3.05, 0);
    addBox(p, 0x1e3a4c, 0.16, 1.2, 0.16, 1.8, 3.72, 0, 0, 0, 0.24);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 浮冰与冰晶簇（浮冰台 + 青蓝冰晶尖峰）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x6fa8c4, 1.85, 2.05, 0.34, 8, 0, 0.17, 0);
    addCyl(p, 0xcfeaf6, 1.55, 1.75, 0.18, 8, 0, 0.42, 0);
    const crystals: readonly (readonly [number, number, number, number, number])[] = [
      [0, 0.5, 2.6, 0.62, 0x9fd4ee],
      [-0.72, 0.42, 1.8, 0.42, 0xdff7ff],
      [0.68, 0.36, 2.1, 0.46, 0x6fc0e8],
      [0.28, 0.78, 1.25, 0.32, 0xbfe8f7],
      [-0.34, 0.82, 1.1, 0.28, 0x5fa8cc],
    ];
    for (const [cx, cz, h, r, col] of crystals) {
      addCone(p, col, r, h, 5, cx, 0.5 + h / 2, cz);
      addOcta(p, 0xe8fbff, r * 0.5, cx, 0.5 + h * 0.24, cz, 0.8, 1.3, 0.8);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 3: 冰港灯桩（金属塔架 + 横梁吊灯 + 冰棱）
  {
    const p: ColoredPart[] = [];
    for (const side of [-1, 1]) {
      addBox(p, 0x24465a, 0.22, 3.8, 0.22, side * 0.82, 1.9, 0);
      addBox(p, 0x24465a, 0.22, 3.8, 0.22, side * 0.82, 1.9, 0.82, 0, 0, 0);
    }
    addBox(p, 0x2f6f9a, 2.2, 0.2, 0.26, 0, 3.72, 0);
    addBox(p, 0x2f6f9a, 2.2, 0.2, 0.26, 0, 3.72, 0.82);
    addBox(p, 0x24465a, 0.2, 0.2, 1.0, -0.82, 3.72, 0.41);
    addBox(p, 0x24465a, 0.2, 0.2, 1.0, 0.82, 3.72, 0.41);
    addBox(p, 0x4fa8d8, 0.5, 0.34, 0.5, 0, 4.02, 0.41);
    addOcta(p, 0x9ff2ff, 0.34, 0, 4.42, 0.41, 0.9, 1.2, 0.9);
    addCone(p, 0x9fd4ee, 0.26, 1.1, 5, 0.9, 2.5, 0.3, Math.PI);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createSunsetPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 砂岩残破拱门（两侧风化石柱 + 断口横梁 + 暖金嵌线）
  {
    const p: ColoredPart[] = [];
    for (const side of [-1, 1]) {
      const h = side < 0 ? 3.9 : 3.1;
      addBox(p, 0x8a4a32, 0.86, 0.36, 0.86, side * 1.15, 0.18, 0);
      addBox(p, 0xa8603e, 0.68, h, 0.68, side * 1.15, 0.36 + h / 2, 0);
      addBox(p, 0xd08a54, 0.76, 0.2, 0.76, side * 1.15, 0.56, 0);
      addBox(p, 0xffcf6e, 0.72, 0.12, 0.72, side * 1.15, 0.36 + h * 0.55, 0);
      addBox(p, 0x7a3a26, 0.82, 0.24, 0.82, side * 1.15, 0.36 + h + 0.12, 0);
    }
    addBox(p, 0xb06a42, 1.5, 0.42, 0.72, -0.48, 4.52, 0, 0, 0, 0.1);
    addBox(p, 0xb06a42, 0.9, 0.42, 0.72, 0.68, 3.9, 0, 0, 0, -0.18);
    addBox(p, 0xffcf6e, 1.42, 0.1, 0.76, -0.48, 4.76, 0, 0, 0, 0.1);
    addBox(p, 0x8a4a32, 0.5, 0.34, 0.6, 0.5, 1.2, 0.3, 0.3, 0.4, 0.2);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 方尖碑（收分四棱碑身 + 暖金碑尖 + 基座刻纹）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x7a3a26, 1.5, 0.4, 1.5, 0, 0.2, 0);
    addBox(p, 0xa8603e, 1.2, 0.3, 1.2, 0, 0.55, 0);
    addBox(p, 0xffcf6e, 1.04, 0.12, 1.04, 0, 0.74, 0);
    addCyl(p, 0xc27848, 0.34, 0.56, 3.9, 4, 0, 2.72, 0);
    addCone(p, 0xffcf6e, 0.38, 0.72, 4, 0, 4.98, 0);
    addBox(p, 0x8a4a32, 0.16, 2.4, 0.1, 0, 2.5, 0.52);
    addBox(p, 0xffcf6e, 0.24, 0.16, 0.12, 0, 3.1, 0.54);
    addBox(p, 0xffcf6e, 0.24, 0.16, 0.12, 0, 2.3, 0.54);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 风化石柱/层叠岩台（六棱收分岩层 + 暖金岩层缝）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x7a3a26, 1.55, 1.85, 0.7, 6, 0, 0.35, 0);
    addCyl(p, 0x9c4c34, 1.2, 1.5, 1.2, 6, 0.05, 1.3, 0);
    addCyl(p, 0xd08a54, 1.0, 1.2, 0.32, 6, 0.05, 2.06, 0);
    addCyl(p, 0xb0603c, 0.8, 1.05, 1.3, 6, -0.04, 2.88, 0);
    addCyl(p, 0xffcf6e, 0.66, 0.82, 0.24, 6, -0.04, 3.66, 0);
    addCyl(p, 0xc27848, 0.42, 0.66, 0.9, 5, 0.02, 4.2, 0);
    addOcta(p, 0xffcf6e, 0.2, -0.6, 3.9, 0.34, 0.85, 1.25, 0.85);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 枯树（风蚀树干 + 斜出枯枝 + 断枝残桩）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x5a2c1e, 0.28, 0.5, 2.4, 6, 0, 1.2, 0);
    addCyl(p, 0x6e3824, 0.16, 0.26, 1.8, 5, -0.68, 2.9, 0, 0, 0, 0.52);
    addCyl(p, 0x6e3824, 0.14, 0.24, 1.7, 5, 0.66, 3.0, 0.08, 0, 0, -0.56);
    addCyl(p, 0x5a2c1e, 0.09, 0.15, 1.3, 5, -1.28, 3.55, 0.1, 0, 0, 0.92);
    addCyl(p, 0x5a2c1e, 0.08, 0.14, 1.2, 5, 1.22, 3.62, 0.12, 0.2, 0, -0.98);
    addCyl(p, 0x6e3824, 0.08, 0.12, 1.0, 5, 0.1, 3.8, -0.3, 0.8, 0, 0.1);
    addCyl(p, 0x7a3a26, 0.34, 0.44, 0.34, 6, 0, 0.17, 0);
    addOcta(p, 0xffcf6e, 0.16, -1.62, 4.12, 0.18, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createJadePropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 冰晶尖峰簇（雪基 + 冰蓝/冷白六棱冰晶尖峰 + 极光青点缀）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x9fc8dc, 1.5, 1.7, 0.3, 8, 0, 0.15, 0);
    addCyl(p, 0xe8fbff, 1.15, 1.35, 0.18, 8, 0, 0.38, 0);
    const shards: readonly (readonly [number, number, number, number, number])[] = [
      [0, 0, 3.4, 0.62, 0xa8e4f4],
      [-0.78, 0.24, 2.3, 0.44, 0xe8fbff],
      [0.72, 0.16, 2.6, 0.48, 0x7fc8e4],
      [0.22, 0.62, 1.6, 0.34, 0xbfeaf6],
      [-0.38, 0.58, 1.4, 0.3, 0x9fd8ec],
    ];
    for (const [cx, cz, h, r, col] of shards) {
      addCone(p, col, r, h, 6, cx, 0.42 + h / 2, cz);
      addOcta(p, 0x9ff2ff, r * 0.42, cx, 0.42 + h * 0.22, cz, 0.8, 1.3, 0.8);
    }
    geos.push(mergeColoredGeos(p));
  }

  // 1: 冻柱（冰封石柱 + 雪帽 + 冰裂纹）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x6f9eb8, 1.5, 0.36, 1.5, 0, 0.18, 0);
    addCyl(p, 0x8fc0d6, 0.62, 0.76, 3.6, 8, 0, 2.16, 0);
    addCyl(p, 0xcfeaf6, 0.7, 0.74, 0.22, 8, 0, 0.52, 0);
    addCyl(p, 0xcfeaf6, 0.68, 0.72, 0.22, 8, 0, 3.76, 0);
    addCone(p, 0xe8fbff, 0.74, 0.5, 8, 0, 4.12, 0);
    addBox(p, 0xa8f2ff, 0.14, 2.6, 0.1, 0.24, 2.1, 0.68, 0, 0, 0.14);
    addBox(p, 0xa8f2ff, 0.1, 1.7, 0.1, -0.34, 2.2, 0.64, 0, 0, -0.18);
    addOcta(p, 0x9ff2ff, 0.2, 0.62, 1.3, 0.4, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 雪覆岩（棱角冰蓝岩石 + 厚雪顶 + 垂冰）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x5f88a2, 1.5, 1.8, 1.1, 6, 0, 0.55, 0);
    addCyl(p, 0x7fa8be, 1.1, 1.35, 0.9, 5, 0.12, 1.42, 0);
    addCyl(p, 0xe8fbff, 1.0, 1.24, 0.36, 6, 0.12, 1.98, 0);
    addCyl(p, 0xbfeaf6, 0.62, 0.86, 0.26, 5, 0.1, 2.28, 0);
    addCone(p, 0xa8f2ff, 0.18, 1.1, 4, 1.05, 0.85, 0.5, Math.PI);
    addCone(p, 0xdff7ff, 0.14, 0.8, 4, -0.95, 0.95, 0.42, Math.PI);
    addOcta(p, 0x9ff2ff, 0.2, -0.82, 1.55, 0.46, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 冰川块（层叠冰砖 + 极光青晶簇 + 雪檐）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x6f9eb8, 2.4, 0.5, 1.9, 0, 0.25, 0);
    addBox(p, 0x9fd0e4, 2.0, 1.2, 1.6, 0.06, 1.1, 0);
    addBox(p, 0xcfeaf6, 1.6, 1.1, 1.3, -0.08, 2.24, 0);
    addBox(p, 0xe8fbff, 1.72, 0.22, 1.42, -0.08, 2.86, 0);
    addBox(p, 0xa8f2ff, 1.2, 0.14, 0.1, 0.1, 1.3, 0.82);
    addBox(p, 0xa8f2ff, 0.1, 1.2, 0.1, 0.72, 1.1, 0.8);
    addOcta(p, 0x9ff2ff, 0.38, -0.82, 3.28, 0.1, 0.8, 1.5, 0.8);
    addOcta(p, 0xe8fbff, 0.28, 0.68, 3.14, -0.16, 0.8, 1.4, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createCrimsonPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 黑曜岩尖刺簇（暗黑棱锥 + 橙红发光岩缝）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x241416, 1.6, 1.9, 0.5, 6, 0, 0.25, 0);
    const spikes: readonly (readonly [number, number, number, number, number])[] = [
      [0, 0, 3.8, 0.72, 0x1c1214],
      [-0.82, 0.3, 2.6, 0.52, 0x2a181a],
      [0.78, 0.24, 2.9, 0.56, 0x1c1214],
      [0.26, 0.7, 1.7, 0.4, 0x2e1a1c],
    ];
    for (const [cx, cz, h, r, col] of spikes) {
      addCone(p, col, r, h, 4, cx, 0.5 + h / 2, cz);
      addBox(p, 0xff7a3a, 0.1, h * 0.55, 0.1, cx + r * 0.32, 0.5 + h * 0.36, cz + r * 0.34, 0, 0, 0.16);
    }
    addBox(p, 0xff5a24, 1.5, 0.08, 0.16, 0, 0.54, 0.94);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 熔岩喷口（黑岩锥口 + 熔岩芯 + 溢流熔岩柱）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x241416, 1.7, 2.0, 0.6, 8, 0, 0.3, 0);
    addCyl(p, 0x2e181a, 1.25, 1.75, 1.5, 8, 0, 1.35, 0);
    addCyl(p, 0x1a1012, 1.0, 1.25, 0.3, 8, 0, 2.2, 0);
    addCyl(p, 0xff7a3a, 0.72, 0.82, 0.16, 8, 0, 2.38, 0);
    addCyl(p, 0xffb060, 0.4, 0.5, 0.18, 8, 0, 2.46, 0);
    addBox(p, 0xff6a2e, 0.3, 1.5, 0.22, 0.9, 1.0, 0.62, 0, 0, 0.1);
    addBox(p, 0xff5a24, 0.24, 1.1, 0.2, -0.94, 0.95, 0.5, 0, 0, -0.12);
    addBox(p, 0x241416, 0.42, 0.36, 0.36, -1.02, 0.68, -0.52, 0.2, 0.5, 0.1);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 断桥残柱（石墩 + 残断桥面 + 外露钢筋 + 熔岩警示条）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x2a181a, 1.5, 0.5, 1.5, 0, 0.25, 0);
    addBox(p, 0x3a2224, 1.0, 2.8, 1.0, 0, 1.9, 0);
    addBox(p, 0x4a2a2a, 1.16, 0.26, 1.16, 0, 3.34, 0);
    addBox(p, 0x2a181a, 2.4, 0.34, 1.05, -0.6, 3.62, 0, 0, 0, 0.14);
    addBox(p, 0xff7a3a, 0.5, 0.08, 1.07, 0.72, 3.48, 0, 0, 0, -0.18);
    addBox(p, 0xff7a3a, 0.9, 0.1, 1.08, -0.9, 3.76, 0, 0, 0, 0.14);
    addCyl(p, 0x6a4a3a, 0.05, 0.06, 1.1, 5, 1.2, 4.0, 0.24, 0, 0, 0.42);
    addCyl(p, 0x6a4a3a, 0.05, 0.06, 0.9, 5, 1.0, 3.96, -0.26, 0, 0, 0.24);
    addBox(p, 0xff6a2e, 0.14, 1.8, 0.1, 0.22, 1.8, 0.52, 0, 0, 0.12);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 火山岩块（黑曜岩块 + 熔岩裂纹 + 碎岩）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x221416, 1.6, 1.9, 0.7, 6, 0, 0.35, 0);
    addCyl(p, 0x2e1a1c, 1.15, 1.5, 1.4, 5, 0.1, 1.36, 0);
    addCyl(p, 0x1c1214, 0.72, 1.05, 0.9, 5, -0.14, 2.3, 0);
    addBox(p, 0xff7a3a, 0.14, 1.5, 0.12, 0.5, 1.2, 0.86, 0, 0, 0.28);
    addBox(p, 0xff5a24, 1.2, 0.1, 0.14, 0, 0.74, 1.04);
    addBox(p, 0xffb060, 0.1, 0.9, 0.1, -0.54, 1.4, 0.8, 0, 0, -0.3);
    addOcta(p, 0x2a181a, 0.42, 1.16, 0.62, 0.34, 1, 0.9, 1);
    addOcta(p, 0xff6a2e, 0.16, -1.1, 0.82, 0.3, 0.8, 1.2, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createMidnightPropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 哥特尖塔（暗紫塔身 + 尖顶 + 紫粉发光拱窗 + 扶壁）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x1e1638, 1.9, 0.5, 1.9, 0, 0.25, 0);
    addBox(p, 0x2c2156, 1.3, 3.4, 1.3, 0, 2.2, 0);
    addBox(p, 0x3a2c6e, 1.5, 0.26, 1.5, 0, 4.02, 0);
    addCone(p, 0x241a46, 0.82, 2.2, 4, 0, 5.25, 0, 0, Math.PI / 4, 0);
    addCone(p, 0x6a4bc8, 0.2, 1.1, 4, 0, 6.82, 0);
    addOcta(p, 0xd08aff, 0.16, 0, 7.5, 0, 0.8, 1.4, 0.8);
    for (const side of [-1, 1]) {
      addBox(p, 0x241a46, 0.24, 2.2, 0.24, side * 0.86, 1.6, 0.42);
      addCone(p, 0x241a46, 0.22, 0.7, 4, side * 0.86, 3.0, 0.42);
      addBox(p, 0xd08aff, 0.14, 0.62, 0.08, side * 0.3, 2.4, 0.68);
      addBox(p, 0xd08aff, 0.14, 0.42, 0.08, side * 0.3, 1.2, 0.68);
    }
    addBox(p, 0xd08aff, 0.22, 0.7, 0.08, 0, 3.2, 0.68);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 断墙（暗紫城砖墙 + 残破垛口 + 紫粉拱窗）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0x1e1638, 3.0, 0.44, 1.2, 0, 0.22, 0);
    addBox(p, 0x2c2156, 2.8, 1.7, 0.9, 0, 1.25, 0);
    addBox(p, 0x3a2c6e, 1.7, 1.3, 0.86, -0.5, 2.72, 0);
    addBox(p, 0x2c2156, 0.9, 0.9, 0.86, 0.9, 2.5, 0);
    addBox(p, 0x3a2c6e, 0.5, 0.55, 0.9, -1.02, 3.58, 0);
    addBox(p, 0x3a2c6e, 0.42, 0.5, 0.9, -0.28, 3.52, 0);
    addBox(p, 0x3a2c6e, 0.46, 0.46, 0.9, 0.78, 3.08, 0);
    addBox(p, 0xd08aff, 0.34, 0.9, 0.1, -0.42, 2.0, 0.48);
    addBox(p, 0x8a6aff, 0.2, 0.5, 0.1, 0.78, 1.42, 0.48);
    addBox(p, 0xd08aff, 0.2, 0.6, 0.1, -1.1, 1.5, 0.48);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 哥特路灯（深铁灯柱 + 尖顶灯笼 + 紫粉灯芯）
  {
    const p: ColoredPart[] = [];
    addCyl(p, 0x1e1638, 0.36, 0.48, 0.42, 6, 0, 0.21, 0);
    addCyl(p, 0x2a2048, 0.1, 0.16, 3.2, 6, 0, 1.95, 0);
    addCyl(p, 0x6a4bc8, 0.22, 0.26, 0.16, 6, 0, 3.58, 0);
    addBox(p, 0x241a46, 0.56, 0.72, 0.56, 0, 4.02, 0);
    addBox(p, 0xd08aff, 0.34, 0.46, 0.34, 0, 4.0, 0);
    addCone(p, 0x241a46, 0.46, 0.62, 4, 0, 4.68, 0, 0, Math.PI / 4, 0);
    addOcta(p, 0xd08aff, 0.14, 0, 5.1, 0, 0.8, 1.4, 0.8);
    addBox(p, 0x2a2048, 0.16, 0.16, 0.9, 0.52, 3.42, 0);
    addBox(p, 0xd08aff, 0.2, 0.3, 0.2, 0.96, 3.26, 0);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 浮空石与枯树（暗紫浮空岩 + 扭曲枯枝 + 紫晶点缀）
  {
    const p: ColoredPart[] = [];
    addFloatingIsland(p, 0x2c2156, 0x1a1430, 0x6a4bc8, 0, 1.4, 1.65);
    addCyl(p, 0x241a46, 0.22, 0.4, 1.8, 6, 0, 3.2, 0);
    addCyl(p, 0x2a2048, 0.12, 0.2, 1.3, 5, -0.48, 4.1, 0.1, 0, 0, 0.52);
    addCyl(p, 0x2a2048, 0.1, 0.18, 1.2, 5, 0.46, 4.16, -0.08, 0, 0, -0.56);
    addOcta(p, 0xd08aff, 0.2, -0.92, 4.72, 0.16, 0.8, 1.4, 0.8);
    addOcta(p, 0x8a6aff, 0.18, 0.86, 4.7, -0.1, 0.8, 1.35, 0.8);
    addOcta(p, 0x6a4bc8, 0.24, 0.7, 2.3, 0.4, 0.85, 1.3, 0.85);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

function createTemplePropGeos(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  // 0: 白石巨柱（大理石柱身 + 金色柱环 + 柱头柱础）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0xc8d8f0, 1.9, 0.34, 1.9, 0, 0.17, 0);
    addBox(p, 0xf2f6ff, 1.5, 0.3, 1.5, 0, 0.49, 0);
    addCyl(p, 0xe8eef8, 0.54, 0.68, 3.8, 12, 0, 2.54, 0);
    addCyl(p, 0xffe08a, 0.7, 0.72, 0.18, 12, 0, 0.72, 0);
    addCyl(p, 0xffe08a, 0.64, 0.66, 0.16, 12, 0, 3.5, 0);
    addCyl(p, 0xf2f6ff, 0.82, 0.68, 0.42, 8, 0, 4.62, 0);
    addBox(p, 0xffe08a, 1.8, 0.16, 1.8, 0, 4.9, 0);
    addBox(p, 0xe8eef8, 1.5, 0.28, 1.5, 0, 5.12, 0);
    addBox(p, 0xb8d4ff, 0.12, 2.8, 0.08, 0, 2.4, 0.66);
    geos.push(mergeColoredGeos(p));
  }

  // 1: 拱券（白石双柱 + 半圆拱 + 金色拱心石）
  {
    const p: ColoredPart[] = [];
    for (const side of [-1, 1]) {
      addBox(p, 0xc8d8f0, 0.8, 0.3, 0.9, side * 1.15, 0.15, 0);
      addBox(p, 0xe8eef8, 0.56, 2.9, 0.68, side * 1.15, 1.75, 0);
      addBox(p, 0xffe08a, 0.64, 0.16, 0.76, side * 1.15, 0.42, 0);
      addBox(p, 0xffe08a, 0.64, 0.16, 0.76, side * 1.15, 3.12, 0);
    }
    const arch = new THREE.TorusGeometry(1.15, 0.28, 5, 10, Math.PI);
    arch.translate(0, 3.2, 0);
    p.push({ geo: arch, color: 0xe8eef8 });
    addBox(p, 0xffe08a, 0.44, 0.5, 0.62, 0, 4.48, 0);
    addBox(p, 0xffe08a, 1.1, 0.12, 0.72, 0, 3.36, 0);
    addOcta(p, 0xffe08a, 0.24, 0, 4.98, 0, 0.8, 1.3, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 2: 浮空岛与金顶小神殿（白石浮岛 + 立柱 + 金顶）
  {
    const p: ColoredPart[] = [];
    addFloatingIsland(p, 0xe8eef8, 0x7f9ac8, 0xffe08a, 0, 1.15, 1.85);
    addBox(p, 0xf2f6ff, 1.6, 0.22, 1.4, 0, 1.42, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addCyl(p, 0xe8eef8, 0.14, 0.17, 1.25, 6, sx * 0.62, 2.14, sz * 0.5);
      }
    }
    addBox(p, 0xf2f6ff, 1.7, 0.24, 1.5, 0, 2.88, 0);
    addBox(p, 0xffe08a, 1.84, 0.14, 1.62, 0, 3.06, 0);
    const roof = new THREE.ConeGeometry(1.15, 0.9, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(0, 3.56, 0);
    p.push({ geo: roof, color: 0xffe08a });
    addOcta(p, 0xb8d4ff, 0.2, 0, 4.16, 0, 0.8, 1.4, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  // 3: 台阶遗迹（层叠白石台阶 + 残柱 + 金顶残件）
  {
    const p: ColoredPart[] = [];
    addBox(p, 0xc8d8f0, 2.8, 0.4, 2.2, 0, 0.2, 0);
    addBox(p, 0xe8eef8, 2.3, 0.4, 1.85, 0, 0.6, 0);
    addBox(p, 0xf2f6ff, 1.8, 0.4, 1.5, 0, 1.0, 0);
    addBox(p, 0xffe08a, 1.5, 0.12, 1.2, 0, 1.26, 0);
    addCyl(p, 0xe8eef8, 0.24, 0.3, 1.5, 8, -0.56, 2.06, 0);
    addCyl(p, 0xe8eef8, 0.22, 0.28, 1.0, 8, 0.56, 1.82, 0);
    addCyl(p, 0xffe08a, 0.32, 0.34, 0.16, 8, -0.56, 2.86, 0);
    addBox(p, 0xe8eef8, 1.7, 0.24, 0.6, 0.1, 3.1, 0, 0, 0, 0.12);
    addBox(p, 0xffe08a, 0.9, 0.16, 0.66, 0.42, 3.36, 0, 0, 0, 0.12);
    addOcta(p, 0xffe08a, 0.22, -0.62, 3.34, 0.1, 0.8, 1.35, 0.8);
    geos.push(mergeColoredGeos(p));
  }

  return geos;
}

/* ---------------------------- 主题远景层 ---------------------------- */

interface FarLayerGeo {
  readonly geo: THREE.BufferGeometry;
  readonly z: number;
}

/** 远景层叠台地：低边数棱角岩层（六棱收分）替代圆润球顶台地 */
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
  addCyl(parts, body, w * 0.46, w * 0.56, h * 0.58, 6, x, h * 0.29, 0);
  addCyl(parts, body, w * 0.48, w * 0.48, h * 0.08, 6, x, h * 0.62, 0);
  addCyl(parts, mid, w * 0.34, w * 0.42, h * 0.28, 6, x, h * 0.76, 0);
  addCyl(parts, rim, w * 0.2, w * 0.28, h * 0.14, 6, x, h * 0.97, 0);
  addBox(parts, body, w * 0.78, h * 0.16, d * 0.34, x, h * 0.08, 0);
}

function createSkyportFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：冷青蓝冰港高楼剪影（矩形塔楼 + 少量亮窗 + 尖塔）
  {
    const p: ColoredPart[] = [];
    const xs = [-54, -42, -30, -18, -6, 6, 18, 30, 42, 54];
    const hs = [14, 20, 11, 17, 10, 16, 22, 12, 18, 13];
    const ws = [6.2, 7.2, 5.8, 6.8, 5.6, 6.6, 7.2, 5.8, 6.8, 6.2];
    for (let i = 0; i < xs.length; i += 1) {
      addTowerBlock(
        p,
        i % 2 === 0 ? 0x2f6f9a : 0x3a7fae,
        0x25587a,
        0x9ff2ff,
        xs[i],
        0,
        ws[i],
        hs[i],
        5.2,
      );
      if (i % 3 === 0) {
        addCyl(p, 0x25587a, 0.16, 0.34, 3.4, 5, xs[i] + 1.2, hs[i] + 2.2, 0);
      }
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：冰港塔架与阶梯高塔 + 浮冰台
  {
    const p: ColoredPart[] = [];
    const xs = [-58, -45, -32, -19, -7, 7, 19, 32, 45, 58];
    const hs = [10, 16, 19, 12, 17, 20, 13, 18, 15, 10];
    const ws = [7, 7.6, 8, 7, 7.8, 8.2, 7.2, 8, 7.4, 6.8];
    for (let i = 0; i < xs.length; i += 1) {
      if (i % 3 === 1) {
        // 金属塔架：双柱 + 横梁 + 吊灯
        const baseH = hs[i];
        addBox(p, 0x3f8fc0, 1.1, baseH, 1.1, xs[i] - 1.6, baseH / 2, 0);
        addBox(p, 0x3f8fc0, 1.1, baseH, 1.1, xs[i] + 1.6, baseH / 2, 0);
        addBox(p, 0x2f6f9a, 4.8, 0.7, 0.9, xs[i], baseH + 0.2, 0);
        addBox(p, 0x9ff2ff, 0.7, 0.9, 0.7, xs[i], baseH - 0.5, 0);
      } else {
        addTowerBlock(p, 0x4a98c6, 0x2f6f9a, 0x9ff2ff, xs[i], 0, ws[i], hs[i] * 0.86, 6);
      }
    }
    addFloatingIsland(p, 0x8fc6de, 0x2f6f9a, 0x9ff2ff, -30, 17, 5.4);
    addFloatingIsland(p, 0xbfe8f7, 0x3f8fc0, 0x9ff2ff, 28, 19, 6.2);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：路外低矮码头平台 + 系泊桩 + 冰晶尖峰
  {
    const p: ColoredPart[] = [];
    const xs = [-56, -44, -33, -23, -15, 15, 23, 33, 44, 56];
    const hs = [7, 9, 6, 8, 5, 5, 8, 6, 9, 7];
    for (let i = 0; i < xs.length; i += 1) {
      if (i % 2 === 0) {
        addFloatingIsland(p, 0xbfe8f7, 0x2f6f9a, 0x9ff2ff, xs[i], 3.4, 4.4 + (i % 3) * 0.6);
        addBox(p, 0x4a98c6, 3.6, hs[i] * 0.4, 2.8, xs[i], 4.1, 0);
        addBox(p, 0x2f6f9a, 4.0, 0.4, 3.2, xs[i], 4.1 + hs[i] * 0.2 + 0.2, 0);
      } else {
        addCyl(p, 0x2f6f9a, 1.3, 1.6, hs[i] * 0.55, 6, xs[i], hs[i] * 0.275, 0);
        addCyl(p, 0x4a98c6, 1.0, 1.25, hs[i] * 0.4, 6, xs[i], hs[i] * 0.55 + hs[i] * 0.2, 0);
        addBox(p, 0x9ff2ff, 0.6, 0.7, 0.6, xs[i], hs[i] * 0.55 + hs[i] * 0.4 + 0.5, 0);
      }
    }
    for (const [cx, cy, col] of [
      [-38, 7.4, 0x9fd4ee],
      [-20, 6.4, 0x9ff2ff],
      [20, 6.4, 0x9fd4ee],
      [38, 7.4, 0x9ff2ff],
    ] as const) {
      addOcta(p, col, 0.9, cx, cy, 0, 0.8, 1.6, 0.8);
      addOcta(p, 0xdff7ff, 0.55, cx + 0.7, cy - 0.3, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createSunsetFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：层叠棱角台地 + 金字塔/方尖碑剪影（赤褐 → 橙红 → 暖金描边）
  {
    const p: ColoredPart[] = [];
    const xs = [-54, -34, -12, 10, 32, 54];
    const ws = [24, 22, 20, 22, 22, 22];
    const hs = [10, 14, 9, 13, 15, 10];
    for (let i = 0; i < xs.length; i += 1) {
      addFarMesa(p, 0x8a3e2e, 0xb8553a, i % 2 === 0 ? 0xffcf6e : 0xe08a4e, xs[i], ws[i], hs[i], 8);
    }
    for (const [px, ph, pw] of [
      [-22, 11, 8],
      [44, 8, 6],
    ] as const) {
      const py = new THREE.ConeGeometry(pw, ph, 4);
      py.rotateY(Math.PI / 4);
      py.translate(px, ph / 2, 0);
      p.push({ geo: py, color: 0xb8553a });
      addBox(p, 0xffcf6e, 0.5, 0.5, 0.5, px, ph + 0.2, 0);
    }
    for (const [ox, oh] of [
      [-4, 13],
      [18, 9],
    ] as const) {
      addCyl(p, 0xa04a32, 0.28, 0.62, oh, 4, ox, oh / 2, 0);
      addCone(p, 0xffcf6e, 0.36, 1.1, 4, ox, oh + 0.55, 0);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：风化石柱孤峰 + 残破拱门剪影
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -37, -25, -13, 13, 25, 37, 50];
    const hs = [11, 16, 12, 9, 10, 15, 12, 10];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      const w = 3.4 + (i % 2) * 0.9;
      addCyl(p, 0xa04a32, w * 0.72, w, h * 0.72, 6, xs[i], h * 0.36, 0);
      addCyl(p, 0xd08a54, w * 0.6, w * 0.76, h * 0.18, 6, xs[i], h * 0.78, 0);
      addCyl(p, 0xffcf6e, w * 0.38, w * 0.5, h * 0.1, 6, xs[i], h * 0.92, 0);
      addCone(p, 0xb8553a, w * 0.44, h * 0.22, 5, xs[i], h * 1.06, 0);
    }
    for (const [ax, ah] of [
      [-30, 7],
      [30, 8],
    ] as const) {
      addBox(p, 0x9c4a34, 1.0, ah, 1.0, ax - 1.6, ah / 2, 0);
      addBox(p, 0x9c4a34, 1.0, ah * 0.8, 1.0, ax + 1.6, ah * 0.4, 0);
      addBox(p, 0xc96a44, 3.6, 0.7, 1.0, ax - 0.4, ah + 0.1, 0, 0, 0, 0.12);
      addBox(p, 0xffcf6e, 1.4, 0.16, 1.05, ax - 0.9, ah + 0.52, 0, 0, 0, 0.12);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：两侧沙岩台地 + 枯树/残柱 + 暖金嵌线
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.2 + (i % 3) * 1.7;
      addCyl(p, 0x8a3e2e, 4.4, 5.2, h, 6, xs[i], h / 2, 0);
      addCyl(p, 0xc96a44, 3.6, 4.2, 0.8, 6, xs[i], h + 0.3, 0);
      addCyl(p, 0xffcf6e, 2.8, 3.2, 0.34, 6, xs[i], h + 0.86, 0);
      addCone(p, 0xb8553a, 2.6, 1.4, 5, xs[i], h + 1.5, 0);
    }
    for (const [tx, th] of [
      [-34, 7.6],
      [34, 7.2],
    ] as const) {
      addCyl(p, 0x5a2c1e, 0.18, 0.34, th, 5, tx, th / 2, 0);
      addCyl(p, 0x6e3824, 0.1, 0.2, th * 0.42, 5, tx - 1.1, th * 0.78, 0, 0, 0, 0.6);
      addCyl(p, 0x6e3824, 0.09, 0.18, th * 0.38, 5, tx + 1.0, th * 0.84, 0, 0, 0, -0.62);
      addOcta(p, 0xffcf6e, 0.4, tx - 1.9, th * 0.94, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createJadeFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：冰川雪峰剪影（冷蓝山体 + 雪顶 + 极光青峰尖）
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -38, -24, -10, 4, 18, 32, 46, 58];
    const hs = [15, 22, 17, 13, 18, 14, 21, 16, 12];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      const w = 8 + (i % 2) * 2;
      addCone(p, i % 2 === 0 ? 0x3f7fa6 : 0x5f9fc2, w, h, 5, xs[i], h / 2, 0);
      addCone(p, 0xcfeaf6, w * 0.52, h * 0.34, 5, xs[i], h * 0.84, 0);
      addCone(p, 0xe8fbff, w * 0.28, h * 0.16, 5, xs[i], h * 1.04, 0);
      addOcta(p, 0x9ff2ff, w * 0.16, xs[i], h * 1.14, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：冰晶尖峰群 + 冰川墙 + 极光青晶柱
  {
    const p: ColoredPart[] = [];
    for (const [gx, gh, gw] of [
      [-42, 9, 14],
      [-10, 11, 16],
      [26, 10, 15],
      [50, 8, 12],
    ] as const) {
      addBox(p, 0x4f8fb4, gw, gh, 4.6, gx, gh / 2, 0);
      addBox(p, 0xbfeaf6, gw * 0.94, 0.8, 4.9, gx, gh + 0.3, 0);
      addBox(p, 0x9ff2ff, gw * 0.7, 0.2, 4.95, gx, gh * 0.62, 0);
    }
    for (const [mx, mh, mw, col] of [
      [-32, 10.5, 3.2, 0xa8f2ff],
      [-6, 12.5, 3.8, 0xe8fbff],
      [30, 11.5, 3.4, 0xa8f2ff],
      [50, 9.5, 2.8, 0x9fd4ee],
    ] as const) {
      addCyl(p, 0xdff7ff, mw * 0.18, mw * 0.4, mh, 5, mx, mh / 2, 0);
      addCone(p, col, mw * 0.46, mw * 1.1, 5, mx, mh + mw * 0.5, 0);
      addOcta(p, 0x9ff2ff, mw * 0.24, mx + mw * 0.3, mh * 0.6, 0.4, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：雪覆岩台 + 冻柱 + 冰晶簇
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const r = 4.2 + (i % 2) * 1.4;
      addCyl(p, 0x5f9fc2, r * 0.7, r, 2.6, 6, xs[i], 1.3, 0);
      addCyl(p, 0xcfeaf6, r * 0.66, r * 0.82, 0.6, 6, xs[i], 2.9, 0);
      addCyl(p, 0xe8fbff, r * 0.44, r * 0.6, 0.3, 6, xs[i], 3.34, 0);
    }
    for (const [px, ph, col] of [
      [-45, 7.2, 0xa8f2ff],
      [-34, 8.4, 0xe8fbff],
      [-24, 6.6, 0x9ff2ff],
      [24, 7.0, 0xa8f2ff],
      [34, 8.6, 0xe8fbff],
      [45, 6.8, 0x9fd4ee],
    ] as const) {
      addCone(p, col, 0.62, ph, 5, px, 3.4 + ph / 2, 0);
      addOcta(p, 0x9ff2ff, 0.44, px + 0.66, 3.4 + ph * 0.66, 0, 0.8, 1.35, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createCrimsonFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：火山口 + 黑曜岩尖峰剪影 + 赤红裂隙光带
  {
    const p: ColoredPart[] = [];
    const xs = [-54, -40, -26, -12, 4, 20, 36, 52];
    const hs = [14, 20, 16, 22, 18, 15, 21, 13];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      const w = 7 + (i % 2) * 2;
      addCone(p, i % 2 === 0 ? 0x1a1012 : 0x221416, w, h, 4, xs[i], h / 2, 0);
      addBox(p, 0xff5a24, w * 0.18, h * 0.42, 0.8, xs[i] + w * 0.16, h * 0.34, 2.2, 0, 0, 0.1);
    }
    // 中央火山口 + 赤红熔岩光
    addCyl(p, 0x1a1012, 8, 14, 12, 7, 0, 6, 0);
    addCyl(p, 0xff5a24, 4.2, 5.2, 0.8, 7, 0, 12.1, 0);
    addCyl(p, 0xffb060, 2.2, 3.0, 0.5, 7, 0, 12.5, 0);
    addBox(p, 0xff5a24, 108, 0.6, 1.2, 0, 0.4, 4);
    addBox(p, 0xff7a3a, 60, 0.35, 1.4, 0, 1.2, 4);
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：锯齿黑曜岩峰 + 断桥残段 + 熔岩裂线
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -37, -25, -13, 13, 25, 37, 50];
    const hs = [11, 16, 12, 9, 10, 15, 12, 10];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      addCone(p, i % 2 === 0 ? 0x1c1214 : 0x2a181a, 4.2 + (i % 2) * 0.8, h, 4, xs[i], h / 2, 0);
      addCone(p, 0x241416, 2.2, h * 0.5, 4, xs[i] + 1.4, h * 0.62, 0);
      addBox(p, 0xff5a24, 0.8, h * 0.42, 0.6, xs[i] - 1.2, h * 0.3, 2.6, 0, 0, 0.18);
    }
    // 断桥残段
    addBox(p, 0x2a181a, 12, 1.0, 3.2, -34, 8.4, 0, 0, 0, 0.08);
    addBox(p, 0x3a2224, 0.9, 7.4, 1.0, -38.4, 3.7, 0);
    addBox(p, 0x3a2224, 0.9, 7.4, 1.0, -29.6, 3.7, 0);
    addBox(p, 0xff5a24, 8.4, 0.14, 3.3, -34, 8.96, 0, 0, 0, 0.08);
    addBox(p, 0xff6a2e, 120, 0.22, 1.6, 0, 0.3, 5);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：玄武岩台柱 + 熔岩裂隙 + 黑岩块
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.4 + (i % 3) * 1.8;
      addCyl(p, 0x1a1012, 3.6, 4.6, h, 6, xs[i], h / 2, 0);
      addCyl(p, 0x2a181a, 3.0, 3.4, 0.7, 6, xs[i], h + 0.3, 0);
      addBox(p, 0xff5a24, 0.6, h * 0.62, 0.5, xs[i] + 1.2, h * 0.4, 3.4, 0, 0, 0.12);
      addBox(p, 0xff7a3a, 0.36, h * 0.4, 0.5, xs[i] - 1.4, h * 0.3, 3.5, 0, 0, -0.16);
    }
    addBox(p, 0xff5a24, 110, 0.3, 1.0, 0, 0.2, 6);
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createMidnightFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：哥特尖塔城邦剪影（尖顶 + 紫粉窗光）
  {
    const p: ColoredPart[] = [];
    const xs = [-54, -42, -30, -18, -6, 6, 18, 30, 42, 54];
    const hs = [16, 22, 13, 19, 15, 21, 14, 20, 17, 12];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      const w = 5.4 + (i % 2) * 1.4;
      addBox(p, i % 2 === 0 ? 0x1e1638 : 0x261c48, w, h, 5, xs[i], h / 2, 0);
      addCone(p, 0x241a46, w * 0.56, h * 0.46, 4, xs[i], h + h * 0.23, 0, 0, Math.PI / 4, 0);
      addBox(p, 0xd08aff, 0.5, 1.1, 0.2, xs[i] - w * 0.2, h * 0.66, 2.6);
      addBox(p, 0x8a6aff, 0.42, 0.8, 0.2, xs[i] + w * 0.22, h * 0.42, 2.6);
      if (i % 3 === 0) addOcta(p, 0xd08aff, 0.36, xs[i], h + h * 0.46 + 0.5, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：尖塔 + 断墙拱廊 + 浮空石
  {
    const p: ColoredPart[] = [];
    const xs = [-50, -36, -22, -8, 8, 22, 36, 50];
    const hs = [11, 17, 13, 10, 12, 16, 13, 10];
    for (let i = 0; i < xs.length; i += 1) {
      const h = hs[i];
      addBox(p, 0x241a46, 3.6, h * 0.72, 3.6, xs[i], h * 0.36, 0);
      addCone(p, 0x1e1638, 2.4, h * 0.56, 4, xs[i], h * 0.72 + h * 0.28, 0, 0, Math.PI / 4, 0);
      addBox(p, 0xd08aff, 0.5, 0.9, 0.2, xs[i], h * 0.46, 1.86);
      addBox(p, 0x6a4bc8, 0.36, 1.4, 0.2, xs[i] - 0.9, h * 0.62, 1.86);
    }
    for (const [wx, wh] of [
      [-30, 7],
      [30, 8],
    ] as const) {
      addBox(p, 0x2c2156, 10, wh, 2.2, wx, wh / 2, 0);
      addBox(p, 0x2c2156, 2.4, wh + 1.6, 2.2, wx - 3.4, (wh + 1.6) / 2, 0);
      addBox(p, 0x2c2156, 2.4, wh + 0.8, 2.2, wx + 3.4, (wh + 0.8) / 2, 0);
      addBox(p, 0xd08aff, 2.2, 3.0, 0.2, wx, wh * 0.52, 1.2);
      addBox(p, 0x6a4bc8, 1.2, 1.6, 0.2, wx - 3.4, wh + 0.9, 1.2);
    }
    addFloatingIsland(p, 0x2c2156, 0x1a1430, 0x6a4bc8, 0, 17, 4.4);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：断墙残垣 + 路灯 + 浮空石 + 紫晶
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.4 + (i % 3) * 1.6;
      addBox(p, 0x1e1638, 4.4, h, 3.0, xs[i], h / 2, 0);
      addBox(p, 0x2c2156, 4.0, 0.6, 3.2, xs[i], h + 0.3, 0);
      addBox(p, 0x2c2156, 1.4, 0.9, 2.6, xs[i] - 1.2, h + 1.0, 0);
      addBox(p, 0xd08aff, 0.5, 1.0, 0.2, xs[i] + 0.8, h * 0.6, 1.55);
    }
    for (const [lx, lh] of [
      [-34, 8],
      [34, 8.4],
    ] as const) {
      addCyl(p, 0x241a46, 0.16, 0.26, lh, 5, lx, lh / 2, 0);
      addBox(p, 0x241a46, 0.8, 1.0, 0.8, lx, lh + 0.3, 0);
      addBox(p, 0xd08aff, 0.5, 0.6, 0.5, lx, lh + 0.28, 0);
      addCone(p, 0x241a46, 0.66, 0.9, 4, lx, lh + 1.2, 0, 0, Math.PI / 4, 0);
      addOcta(p, 0xd08aff, 0.3, lx, lh + 1.9, 0, 0.8, 1.4, 0.8);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

function createTempleFarLayers(): FarLayerGeo[] {
  const layers: FarLayerGeo[] = [];

  // 背层：浮空神殿剪影（浮岛 + 柱廊 + 山花金顶 + 云海）
  {
    const p: ColoredPart[] = [];
    for (const [ix, iy, ir] of [
      [-36, 18, 8],
      [0, 22, 10],
      [38, 17, 7.4],
    ] as const) {
      addFloatingIsland(p, 0xe8eef8, 0x8fa8d0, 0xffe08a, ix, iy, ir);
    }
    // 中央神殿柱廊
    addBox(p, 0xf2f6ff, 14, 1.0, 7, 0, 28.4, 0);
    for (const cx of [-5.2, -2.6, 0, 2.6, 5.2]) {
      addCyl(p, 0xe8eef8, 0.55, 0.68, 6.4, 6, cx, 24.6, 0);
    }
    addBox(p, 0xf2f6ff, 15.4, 1.0, 8, 0, 28.2, 0);
    addBox(p, 0xffe08a, 16.2, 0.5, 8.6, 0, 28.9, 0);
    const pediment = new THREE.ConeGeometry(8.4, 4.4, 4);
    pediment.rotateY(Math.PI / 4);
    pediment.translate(0, 31.4, 0);
    p.push({ geo: pediment, color: 0xffe08a });
    addOcta(p, 0xb8d4ff, 1.0, 0, 34.4, 0, 0.8, 1.5, 0.8);
    // 两侧浮岛小神殿
    for (const [sx, sy] of [
      [-36, 18],
      [38, 17],
    ] as const) {
      for (const cx of [-2.2, 0, 2.2]) {
        addCyl(p, 0xe8eef8, 0.34, 0.44, 3.4, 6, sx + cx, sy + 2.4, 0);
      }
      addBox(p, 0xf2f6ff, 6.4, 0.6, 3.6, sx, sy + 4.4, 0);
      addBox(p, 0xffe08a, 7.0, 0.34, 4.0, sx, sy + 4.86, 0);
    }
    // 云海底层
    for (const [cx, cw] of [
      [-44, 26],
      [-10, 30],
      [26, 28],
      [52, 22],
    ] as const) {
      addCyl(p, 0xf2f6ff, cw * 0.4, cw * 0.5, 3.2, 8, cx, 2.2, 0);
      addCyl(p, 0xffe08a, cw * 0.26, cw * 0.34, 0.6, 8, cx, 4.0, 0);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -138 });
  }

  // 中层：白石拱券 + 高柱 + 浮空岛
  {
    const p: ColoredPart[] = [];
    for (const [gx, gh] of [
      [-42, 16],
      [-16, 20],
      [18, 18],
      [44, 14],
    ] as const) {
      addBox(p, 0xe8eef8, 3.2, gh, 3.2, gx - 3.2, gh / 2, 0);
      addBox(p, 0xe8eef8, 3.2, gh * 0.84, 3.2, gx + 3.2, gh * 0.42, 0);
      addBox(p, 0xf2f6ff, 9.4, 1.4, 3.6, gx, gh + 0.2, 0);
      addBox(p, 0xffe08a, 10.0, 0.5, 4.0, gx, gh + 1.1, 0);
      addBox(p, 0xb8d4ff, 1.2, 3.4, 0.4, gx, gh * 0.56, 1.7);
    }
    addFloatingIsland(p, 0xe8eef8, 0x8fa8d0, 0xffe08a, -30, 12, 5.6);
    addFloatingIsland(p, 0xf2f6ff, 0x9fb4d8, 0xffe08a, 30, 13, 6.2);
    layers.push({ geo: mergeColoredGeos(p), z: -124 });
  }

  // 近层：白石台阶遗迹 + 矮柱 + 金顶残件 + 云带
  {
    const p: ColoredPart[] = [];
    const xs = [-52, -40, -29, -20, 20, 29, 40, 52];
    for (let i = 0; i < xs.length; i += 1) {
      const h = 4.0 + (i % 3) * 1.5;
      addBox(p, 0xe8eef8, 5.4, h, 3.4, xs[i], h / 2, 0);
      addBox(p, 0xf2f6ff, 6.0, 0.6, 3.8, xs[i], h + 0.3, 0);
      addBox(p, 0xffe08a, 6.2, 0.34, 4.0, xs[i], h + 0.78, 0);
      addCyl(p, 0xe8eef8, 0.5, 0.62, 2.4, 6, xs[i] - 1.4, h + 2.0, 0);
      addCyl(p, 0xe8eef8, 0.44, 0.56, 1.6, 6, xs[i] + 1.4, h + 1.6, 0);
      addOcta(p, 0xffe08a, 0.5, xs[i] - 1.4, h + 3.5, 0, 0.8, 1.4, 0.8);
    }
    for (const [cx, cw] of [
      [-34, 18],
      [34, 18],
      [0, 26],
    ] as const) {
      addCyl(p, 0xf2f6ff, cw * 0.34, cw * 0.44, 1.4, 8, cx, 0.7, 4);
    }
    layers.push({ geo: mergeColoredGeos(p), z: -111 });
  }

  return layers;
}

/** 6 个生物群系道具几何选择器（每套 4 个合并几何体） */
function createPropGeosFor(id: ThemeId): THREE.BufferGeometry[] {
  switch (id) {
    case 'skyport':
      return createSkyportPropGeos();
    case 'sunset':
      return createSunsetPropGeos();
    case 'crimson':
      return createCrimsonPropGeos();
    case 'midnight':
      return createMidnightPropGeos();
    case 'jade':
      return createJadePropGeos();
    case 'temple':
      return createTemplePropGeos();
  }
}

/** 6 个生物群系远景层选择器（背/中/近三层，z=-138/-124/-111） */
function createFarLayersFor(id: ThemeId): FarLayerGeo[] {
  switch (id) {
    case 'skyport':
      return createSkyportFarLayers();
    case 'sunset':
      return createSunsetFarLayers();
    case 'crimson':
      return createCrimsonFarLayers();
    case 'midnight':
      return createMidnightFarLayers();
    case 'jade':
      return createJadeFarLayers();
    case 'temple':
      return createTempleFarLayers();
  }
}

interface CloudTuning {
  readonly opacity: number;
  readonly count: number;
  readonly scale: number;
  readonly yScale: number;
}

/** 各群系云层/烟尘/雪雾密度与高度调整 */
const CLOUD_TUNING: Record<ThemeId, CloudTuning> = {
  skyport: { opacity: 0.86, count: 5, scale: 1.0, yScale: 1.0 },
  sunset: { opacity: 0.7, count: 4, scale: 1.0, yScale: 1.0 },
  crimson: { opacity: 0.46, count: 5, scale: 1.18, yScale: 0.82 },
  midnight: { opacity: 0.38, count: 5, scale: 1.12, yScale: 0.84 },
  jade: { opacity: 0.62, count: 4, scale: 1.0, yScale: 0.96 },
  temple: { opacity: 0.9, count: 5, scale: 1.1, yScale: 1.04 },
};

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

/** 双跳台变体基准参数（与 core 导出常量一致，用作异常值兜底） */
const JUMP_VARIANT_SPEC: Record<JumpVariant, { readonly distance: number; readonly height: number }> = {
  spring: { distance: JUMP_SPRING_DISTANCE, height: JUMP_SPRING_HEIGHT },
  launch: { distance: JUMP_LAUNCH_DISTANCE, height: JUMP_LAUNCH_HEIGHT },
};

/** 弹跳飞行高度曲线：单一抛物线弧，t=0 / t=1 贴地，t=0.5 达到当前变体峰值高度 */
function jumpHeightAt(t: number, height: number): number {
  const x = clamp(t, 0, 1);
  return height * Math.sin(Math.PI * x);
}

/** 飞行宝石沿弧线的基础高度（相对路面，米）：按变体距离/高度计算 */
function jumpGemBaseY(localZ: number, variant: JumpVariant): number {
  const spec = JUMP_VARIANT_SPEC[variant];
  const dist = jumpDistanceFor(variant) || spec.distance;
  const height = jumpHeightFor(variant) || spec.height;
  return jumpHeightAt(Math.abs(localZ) / Math.max(0.01, dist), height) + JUMP_GEM_TORSO_Y;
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
  /** 沿飞行弧线的基础高度（米，相对路面；按跳台变体绑定/起跳时重算） */
  baseY: number;
  /** 飞行中触发收集的时刻（秒，从起跳开始计） */
  collectAt: number;
  collected: boolean;
  timer: number;
}

interface JumpSlot {
  readonly group: THREE.Group;
  /** 弹簧线圈跳台视觉子组（默认隐藏，绑定时按 variant 显示） */
  readonly springGroup: THREE.Group;
  /** 蓝箭头弹射板视觉子组（默认隐藏，绑定时按 variant 显示） */
  readonly launchGroup: THREE.Group;
  /** 弹簧台面（含压缩回弹动画） */
  readonly padTop: THREE.Group;
  /** 弹射板整体（轻微脉冲/前推发光动画） */
  readonly launchPad: THREE.Group;
  /** 弹射板贴地光环（脉冲缩放） */
  readonly launchGlow: THREE.Mesh;
  readonly gems: JumpGemSlot[];
  variant: JumpVariant;
  active: boolean;
  compressTimer: number;
  launchPulse: number;
  collectActive: boolean;
  collectTimer: number;
}

interface JumpBinding {
  readonly id: number;
  readonly absD: number;
  readonly lane: number;
  readonly gems: number;
  readonly variant: JumpVariant;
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
    hemiIntensity: 1.9,
    ambient: 0x8fd8ff,
    ambientIntensity: 0.5,
    sunIntensity: 2.5,
    railTop: 0xdff7ff,
    pole: 0x9fd4ee,
    lamp: 0x9ff2ff,
  },
  sunset: {
    fogNearAdd: 6,
    fogFarAdd: 14,
    hemiIntensity: 1.85,
    ambient: 0xffa070,
    ambientIntensity: 0.48,
    sunIntensity: 2.6,
    railTop: 0xffe0b0,
    pole: 0x7a3a22,
    lamp: 0xffcf6e,
  },
  crimson: {
    fogNearAdd: 4,
    fogFarAdd: 10,
    hemiIntensity: 1.45,
    ambient: 0xff7a4a,
    ambientIntensity: 0.42,
    sunIntensity: 2.2,
    railTop: 0x5a2a26,
    pole: 0x2a1618,
    lamp: 0xff7a3a,
  },
  midnight: {
    fogNearAdd: 4,
    fogFarAdd: 10,
    hemiIntensity: 1.35,
    ambient: 0x8a6aff,
    ambientIntensity: 0.5,
    sunIntensity: 1.7,
    railTop: 0x6a4bc8,
    pole: 0x241a46,
    lamp: 0xd08aff,
  },
  jade: {
    fogNearAdd: 6,
    fogFarAdd: 14,
    hemiIntensity: 1.85,
    ambient: 0x9fe4ff,
    ambientIntensity: 0.5,
    sunIntensity: 2.3,
    railTop: 0xe8fbff,
    pole: 0x6aa8c8,
    lamp: 0xa8f2ff,
  },
  temple: {
    fogNearAdd: 8,
    fogFarAdd: 18,
    hemiIntensity: 1.95,
    ambient: 0xb8d4ff,
    ambientIntensity: 0.5,
    sunIntensity: 2.5,
    railTop: 0xf2f6ff,
    pole: 0xc8d8f0,
    lamp: 0xffe08a,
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
  private readonly metalTex: THREE.CanvasTexture;
  private readonly clothTex: THREE.CanvasTexture;
  private readonly scaleTex: THREE.CanvasTexture;
  private readonly runeTex: THREE.CanvasTexture;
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

  private readonly springPadTex: THREE.CanvasTexture;
  private readonly launchPadTex: THREE.CanvasTexture;
  private readonly jumpPadFaceGeo: THREE.PlaneGeometry;
  private readonly jumpLaunchFaceGeo: THREE.PlaneGeometry;
  private readonly jumpCoilGeo: THREE.TorusGeometry;
  private readonly jumpPadMat: THREE.MeshStandardMaterial;
  private readonly jumpPadTrimMat: THREE.MeshStandardMaterial;
  private readonly jumpPadDarkMat: THREE.MeshStandardMaterial;
  private readonly jumpCoilMat: THREE.MeshStandardMaterial;
  private readonly springPadFaceMat: THREE.MeshBasicMaterial;
  private readonly launchPadFaceMat: THREE.MeshBasicMaterial;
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
  private jumpVariant: JumpVariant = 'spring';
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
    this.metalTex = this.track(createMetalScratchTexture());
    this.metalTex.repeat.set(2, 2);
    this.clothTex = this.track(createClothTexture());
    this.clothTex.repeat.set(2, 2);
    this.scaleTex = this.track(createScaleTexture());
    this.scaleTex.repeat.set(2, 2);
    this.runeTex = this.track(createRuneGlowTexture());
    this.runeTex.repeat.set(2, 2);

    this.fog = new THREE.Fog(0xffffff, 62, 164);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8);
    this.sun.position.set(-8, 18, 8);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(this.hemi, this.sun, this.ambient, this.root);
    scene.fog = this.fog;

    this.geoBox = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.geoPole = this.track(new THREE.CylinderGeometry(0.09, 0.13, 1, 8));
    this.geoPylonStar = this.track(new THREE.OctahedronGeometry(0.3, 0));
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

    // 敌人共享几何与材质：余烬魔兵三款余烬色变体（橙/绯红/暗紫）；≥ELITE_ENEMY_LEVEL 为暗甲魔将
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
        map: this.scaleTex,
        roughness: 0.52,
        metalness: 0.32,
        clearcoat: 0.06,
        clearcoatRoughness: 0.5,
        emissive: PRISM.ember,
        emissiveIntensity: 0.16,
      }),
    );
    this.enemyEliteMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: this.scaleTex,
        roughness: 0.46,
        metalness: 0.42,
        clearcoat: 0.08,
        clearcoatRoughness: 0.42,
        emissive: PRISM.blood,
        emissiveIntensity: 0.18,
      }),
    );

    this.trapBaseMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x2a0a0c,
        emissiveIntensity: 0.22,
        roughness: 0.52,
        metalness: 0.5,
        flatShading: true,
      }),
    );
    this.trapSpikeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x5a1608,
        emissiveIntensity: 0.32,
        roughness: 0.36,
        metalness: 0.55,
        flatShading: true,
      }),
    );

    // 宝石共享几何与材质：无光晕的明亮纯色粉切面水晶（flatShading 自然明暗），三处宝石共用
    this.gemOuterGeo = this.track(new THREE.OctahedronGeometry(0.46, 0));
    this.gemInnerGeo = this.track(new THREE.OctahedronGeometry(0.27, 0));
    this.gemOuterMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xff5ad2,
        emissive: 0xff2fbc,
        emissiveIntensity: 0.42,
        roughness: 0.23,
        metalness: 0.06,
        clearcoat: 0.82,
        clearcoatRoughness: 0.1,
        flatShading: true,
      }),
    );
    this.gemInnerMat = this.track(new THREE.MeshBasicMaterial({ color: 0xff7ae0 }));
    this.gemInnerMat.toneMapped = false;

    // 跳台共享几何与材质（均带雾，远处从雾里平滑驶近）：弹簧线圈跳台 + 蓝箭头弹射板
    this.springPadTex = this.track(createSpringPadTexture());
    this.launchPadTex = this.track(createLaunchPadTexture());
    this.jumpPadFaceGeo = this.track(new THREE.PlaneGeometry(1.72, 1.46));
    this.jumpLaunchFaceGeo = this.track(new THREE.PlaneGeometry(1.76, 1.66));
    this.jumpCoilGeo = this.track(new THREE.TorusGeometry(0.15, 0.046, 6, 12));
    this.jumpPadMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1d5fc4,
        emissive: 0x0f3a8e,
        emissiveIntensity: 0.62,
        roughness: 0.28,
        metalness: 0.32,
      }),
    );
    this.jumpPadTrimMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xbfeaff,
        emissive: 0x35d0ff,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.36,
      }),
    );
    this.jumpPadDarkMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1a1e26,
        emissive: 0x0a0c12,
        emissiveIntensity: 0.2,
        roughness: 0.42,
        metalness: 0.66,
      }),
    );
    this.jumpCoilMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x20242c,
        emissive: 0x0c0e14,
        emissiveIntensity: 0.22,
        roughness: 0.38,
        metalness: 0.76,
      }),
    );
    this.springPadFaceMat = this.track(new THREE.MeshBasicMaterial({ map: this.springPadTex }));
    this.springPadFaceMat.toneMapped = false;
    this.launchPadFaceMat = this.track(new THREE.MeshBasicMaterial({ map: this.launchPadTex }));
    this.launchPadFaceMat.toneMapped = false;
    this.jumpPadRingGeo = this.track(new THREE.RingGeometry(1.02, 1.32, 36));
    this.jumpPadRingGeo.rotateX(-Math.PI / 2);
    this.jumpPadGlowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x35d0ff,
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
        color: 0x35d0ff,
        map: this.flashTexture,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.jumpPadGlowPlaneMat.toneMapped = false;

    // 角色材质：暗色金属/皮革/鳞甲（低 clearcoat + 划痕/织纹/符文贴图），三把武器暗钢/旧铁/暗紫晶刀身
    this.bladeMats = WEAPONS.map((weapon) =>
      this.track(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          emissive: weapon.glow,
          emissiveIntensity: 0.3,
          vertexColors: true,
          roughness: 0.4,
          metalness: 0.55,
          clearcoat: 0.08,
          clearcoatRoughness: 0.34,
          side: THREE.DoubleSide,
        }),
      ),
    );
    this.bladeEdgeMats = WEAPONS.map((weapon) => {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: weapon.edge,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
        }),
      );
      mat.toneMapped = false;
      return mat;
    });
    // 暗铁护手/缠柄/柄尾 + 暗色描边背衬
    this.bladeGuardMat = this.track(
      new THREE.MeshStandardMaterial({
        color: mixColor(PRISM.iron, PRISM.steel, 0.35),
        emissive: 0x000000,
        roughness: 0.44,
        metalness: 0.66,
        map: this.metalTex,
      }),
    );
    this.bladeGlowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.flashTexture,
        color: PRISM.cyan,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.bladeGlowMat.toneMapped = false;
    this.playerBodyMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.pearl,
        emissive: PRISM.lavender,
        emissiveIntensity: 0.85,
        roughness: 0.46,
        metalness: 0.5,
        clearcoat: 0.12,
        clearcoatRoughness: 0.36,
        map: this.metalTex,
        emissiveMap: this.runeTex,
      }),
    );
    this.playerMaskMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.indigo,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.74,
        metalness: 0.18,
        clearcoat: 0.04,
        clearcoatRoughness: 0.5,
        map: this.clothTex,
      }),
    );
    this.playerCapeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.lavender,
        emissive: PRISM.lavender,
        emissiveIntensity: 0.1,
        roughness: 0.82,
        metalness: 0.05,
        map: this.clothTex,
        side: THREE.DoubleSide,
      }),
    );
    this.playerScarfMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.cyan,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.42,
        roughness: 0.58,
        metalness: 0.1,
        map: this.clothTex,
        side: THREE.DoubleSide,
      }),
    );
    this.playerTrimMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.cyan }));
    this.playerTrimMat.toneMapped = false;
    this.playerGoldMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.gold,
        emissive: PRISM.gold,
        emissiveIntensity: 0.18,
        roughness: 0.38,
        metalness: 0.78,
        map: this.metalTex,
      }),
    );
    this.playerGoggleMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.cyan }));
    this.playerGoggleMat.toneMapped = false;
    this.playerFinMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: PRISM.mint,
        emissive: PRISM.cyan,
        emissiveIntensity: 0.42,
        roughness: 0.34,
        metalness: 0.62,
        clearcoat: 0.1,
        clearcoatRoughness: 0.32,
        side: THREE.DoubleSide,
      }),
    );
    this.playerBladeBackingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: PRISM.lavender,
        transparent: true,
        opacity: 0.78,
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
    // 暗色甲胄主色 / 暗布内衬 / 破损披风 / 能量飘带 / 护目镜 / 符文收边 / 刃冠，按皮肤整体协调
    this.playerBodyMat.color.setHex(skin.body);
    this.playerBodyMat.emissive.setHex(skin.emissive);
    this.playerMaskMat.color.setHex(skin.mask);
    this.playerCapeMat.color.setHex(skin.cape);
    this.playerCapeMat.emissive.setHex(skin.cape);
    this.playerCapeMat.emissiveIntensity = 0.1;
    this.playerScarfMat.color.setHex(skin.scarf);
    this.playerScarfMat.emissive.setHex(skin.scarf);
    this.playerScarfMat.emissiveIntensity = 0.42;
    this.playerTrimMat.color.setHex(skin.trim);
    this.playerGoggleMat.color.setHex(skin.trim);
    this.playerFinMat.color.setHex(mixColor(skin.trim, PRISM.steel, 0.35));
    this.playerFinMat.emissive.setHex(skin.trim);
    this.playerGoldMat.color.setHex(skin.id === 'azure' ? PRISM.gold : mixColor(skin.trim, PRISM.gold, 0.45));
    this.playerGoldMat.emissive.setHex(skin.id === 'azure' ? PRISM.gold : mixColor(skin.trim, PRISM.ember, 0.3));
    this.playerBladeBackingMat.color.setHex(mixColor(skin.cape, PRISM.obsidian, 0.45));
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
    this.jumpVariant = 'spring';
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
    this.jumpVariant = 'spring';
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
        slot.variant = event.variant;
        slot.compressTimer = 0;
        slot.launchPulse = 0;
        slot.collectActive = false;
        slot.collectTimer = 0;
        slot.springGroup.visible = event.variant === 'spring';
        slot.launchGroup.visible = event.variant === 'launch';
        slot.padTop.position.y = 0;
        slot.padTop.scale.set(1, 1, 1);
        slot.launchPad.position.y = 0;
        slot.launchPad.scale.set(1, 1, 1);
        slot.launchGlow.scale.set(1, 1, 1);
        const dist = jumpDistanceFor(event.variant);
        slot.gems.forEach((gem, index) => {
          gem.collected = false;
          gem.timer = 0;
          gem.collectAt = 0;
          const localZ = (JUMP_GEM_FRACTIONS[index] ?? 0) * dist;
          gem.baseY = jumpGemBaseY(localZ, event.variant);
          gem.group.position.set(0, gem.baseY, localZ);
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
          variant: event.variant,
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
    slot.variant = 'spring';
    slot.compressTimer = 0;
    slot.launchPulse = 0;
    slot.collectActive = false;
    slot.collectTimer = 0;
    slot.group.visible = false;
    slot.springGroup.visible = false;
    slot.launchGroup.visible = false;
    slot.padTop.position.y = 0;
    slot.padTop.scale.set(1, 1, 1);
    slot.launchPad.position.y = 0;
    slot.launchPad.scale.set(1, 1, 1);
    slot.launchGlow.scale.set(1, 1, 1);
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

  onJumpStart(eventId: number, lane: number, duration: number, variant: JumpVariant): void {
    // 只查当前段，避免命中预载下一段的同 id 事件
    const jump = this.currentBindings?.jumpEntries.find((item) => item.id === eventId);
    if (!jump) return;
    jump.resolved = true;
    const safeLane = clampLane(lane);
    this.jumpVariant = variant;
    this.jumpDuration = Math.max(0.01, duration);
    this.jumpTimer = this.jumpDuration;
    this.jumpLane = safeLane;
    const slot = jump.slot;
    const launch = variant === 'launch';
    slot.variant = variant;
    slot.springGroup.visible = !launch;
    slot.launchGroup.visible = launch;
    slot.compressTimer = launch ? 0 : JUMP_PAD_ANIM;
    slot.launchPulse = launch ? 1 : 0;
    slot.collectActive = true;
    slot.collectTimer = 0;
    this.jumpTrailTimer = 0;
    const dist = jumpDistanceFor(variant);
    slot.gems.forEach((gem, index) => {
      const localZ = (JUMP_GEM_FRACTIONS[index] ?? 0) * dist;
      gem.baseY = jumpGemBaseY(localZ, variant);
      gem.collected = false;
      gem.timer = 0;
      gem.collectAt = (Math.abs(localZ) / Math.max(0.01, dist)) * this.jumpDuration;
      gem.group.position.set(0, gem.baseY, localZ);
      gem.group.scale.setScalar(1);
    });
    const x = LANE_X[safeLane];
    const z = slot.group.position.z;
    this.spawnRing(x, 0.16, z, PRISM.cyan, launch ? 1.05 : 0.8, launch ? 4.4 : 3.5, launch ? 0.48 : 0.42);
    this.spawnRing(x, 0.16, z, 0xffffff, launch ? 0.72 : 0.55, launch ? 3.0 : 2.4, launch ? 0.38 : 0.32);
    this.spawnFlash(x, 0.95, z, 0xffffff, launch ? 1.35 : 1.05, launch ? 3.5 : 2.9, launch ? 0.28 : 0.24, true);
    this.spawnFlash(x, 0.95, z, PRISM.mint, launch ? 1.2 : 0.95, launch ? 3.0 : 2.5, launch ? 0.28 : 0.24);
    this.burst(x, 0.7, z, PRISM.cyan, launch ? 24 : 18, launch ? 5.6 : 4.8, 0.52, 0.22, 4);
    this.burst(x, 0.7, z, 0xffffff, launch ? 14 : 10, launch ? 4.8 : 4.0, 0.44, 0.18, 3);
    this.burst(x, 0.7, z, PRISM.mint, launch ? 12 : 8, launch ? 4.4 : 3.6, 0.44, 0.17, 3);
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
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.ember, 14, 4.8, 0.6, 0.24, 3);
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
    this.spawnRing(0, 0.12, z + 1.2, PRISM.ember, 1.0, 5.6, 0.5);
    this.spawnRing(0, 0.12, z + 1.2, PRISM.cyan, 0.8, 4.2, 0.42);
    this.spawnFlash(0, coreY, coreZ, PRISM.gold, 1.6, 4.4, 0.32);
    this.spawnFlash(0, coreY, coreZ, PRISM.cyan, 1.5, 4.9, 0.36, true);
    this.burst(0, coreY, coreZ, PRISM.ember, 16, 4.8, 0.5, 0.24, 2);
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
        n % 2 === 0 ? PRISM.ember : PRISM.cyan,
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
    // 冲击波环（熔橙 + 暖金 + 青蓝 + 白）与 Boss 脚下地面震波
    this.spawnRing(px, 0.12, impactZ, PRISM.ember, 1.4, 9.6, 0.58);
    this.spawnRing(px, 0.12, impactZ, PRISM.gold, 1.1, 7.6, 0.5);
    this.spawnRing(px, 0.12, impactZ, PRISM.cyan, 1.2, 8.2, 0.52);
    this.spawnRing(px, 0.12, impactZ, 0xffffff, 0.9, 6.0, 0.4);
    this.spawnRing(0, 0.12, z + 1.2, PRISM.ember, 1.2, 7.4, 0.52);
    // 星爆/闪光：命中点 + Boss 核心爆发
    this.spawnFlash(px, 1.35, impactZ, 0xffffff, 1.9, 6.8, 0.34, true);
    this.spawnFlash(px, 1.25, impactZ, PRISM.gold, 1.7, 6.0, 0.32);
    this.spawnFlash(px, 1.2, impactZ, PRISM.cyan, 1.5, 5.4, 0.3);
    this.spawnFlash(0, coreY, coreZ, 0xffffff, 2.0, 6.6, 0.36, true);
    this.spawnFlash(0, coreY, coreZ, PRISM.ember, 1.8, 6.0, 0.34);
    // 大范围斩击弧/地裂光弧
    this.spawnSlash(px, 1.2, impactZ, 0xffffff, 1.2, 5.4, 0.36, 10, 0.2);
    this.spawnSlash(px, 1.1, impactZ, PRISM.ember, 1.0, 4.8, 0.4, -12, 1.1);
    this.spawnSlash(px, 0.9, impactZ + 0.2, PRISM.cyan, 0.9, 4.2, 0.38, 14, 2.0);
    this.spawnSlash(0, coreY, coreZ, PRISM.gold, 1.1, 4.6, 0.36, -9, 0.6);
    // 爆裂粒子与地面碎屑
    this.burst(px, 1.2, impactZ, PRISM.ember, 26, 8.6, 0.65, 0.3, 5);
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
    this.jumpVariant = 'spring';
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
    this.burst(0, 3.2 * BOSS_SCALE, z + 1.4, PRISM.ember, 20, 7.2, 0.85, 0.3, 3);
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
    this.jumpVariant = 'spring';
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

      const tuning = CLOUD_TUNING[theme.id];
      const cloudMat = this.track(
        new THREE.MeshBasicMaterial({
          color: theme.cloud,
          vertexColors: true,
          transparent: true,
          opacity: tuning.opacity,
          depthWrite: false,
        }),
      );
      cloudMat.toneMapped = false;
      cloudMat.fog = false;

      const propGeos = createPropGeosFor(theme.id).map((geo) => this.track(geo));

      const props: SceneryProp[] = [];
      for (let i = 0; i < PROP_SLOTS_PER_SIDE * 2; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const slot = Math.floor(i / 2);
        const variant = (slot + (side > 0 ? 1 : 0)) % propGeos.length;
        const extraX = variant === 2 ? 0.55 : variant === 3 ? 0.35 : 0;
        const x = side * (ROAD_HALF_WIDTH + 2.6 + (slot % 2) * 0.9 + (theme.id === 'sunset' ? 0.6 : 0) + extraX);
        const z = 8 - slot * 22 - (side > 0 ? 6 : 0) - (theme.id === 'jade' ? 3 : 0);
        const mesh = new THREE.Mesh(propGeos[variant], this.propMat);
        mesh.position.set(x, -0.42, z);
        if (variant >= 2) {
          mesh.rotation.y = -side * 0.2;
        } else {
          mesh.rotation.y = side * 0.16 + (slot % 3) * 0.24;
        }
        group.add(mesh);
        props.push({ mesh, x, z });
      }

      const far = new THREE.Group();
      far.position.set(0, -0.42, 0);
      group.add(far);
      const farLayers = createFarLayersFor(theme.id);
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
      cloudData.slice(0, tuning.count).forEach((data, index) => {
        const mesh = new THREE.Mesh(this.geoCloud, cloudMat);
        mesh.position.set(data.x, data.y * tuning.yScale, data.z);
        mesh.scale.set(data.sx * tuning.scale, data.sy * tuning.scale, data.sz * tuning.scale);
        mesh.renderOrder = 2;
        group.add(mesh);
        clouds.push({
          mesh,
          baseX: data.x,
          baseY: data.y * tuning.yScale,
          phase: index * 2.1,
          speed: 0.35 + index * 0.12,
        });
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

    // 暗色紧身战斗内衬躯干（织纹布料/皮革）
    const torsoProfile = [
      new THREE.Vector2(0, 0.68),
      new THREE.Vector2(0.2, 0.7),
      new THREE.Vector2(0.24, 0.82),
      new THREE.Vector2(0.25, 1.02),
      new THREE.Vector2(0.27, 1.24),
      new THREE.Vector2(0.25, 1.38),
      new THREE.Vector2(0.17, 1.46),
      new THREE.Vector2(0, 1.48),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 22);
    torsoGeo.scale(1, 1, 0.74);
    addPart(torsoGeo, this.playerMaskMat, this.playerRig, 0, 0, 0);

    // 棱角板甲胸甲（Extrude 多边板）+ 腹甲片 + 背甲 + 腰带/腰布
    const chestShape = new THREE.Shape();
    chestShape.moveTo(-0.29, 0.26);
    chestShape.lineTo(0.29, 0.26);
    chestShape.lineTo(0.34, 0.08);
    chestShape.lineTo(0.24, -0.2);
    chestShape.lineTo(0, -0.32);
    chestShape.lineTo(-0.24, -0.2);
    chestShape.lineTo(-0.34, 0.08);
    chestShape.closePath();
    const chestGeo = new THREE.ExtrudeGeometry(chestShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.028,
      bevelSegments: 2,
    });
    chestGeo.translate(0, 0, -0.07);
    addPart(chestGeo, this.playerBodyMat, this.playerRig, 0, 1.18, 0.14);

    const backGeo = new THREE.BoxGeometry(0.52, 0.44, 0.1);
    addPart(backGeo, this.playerBodyMat, this.playerRig, 0, 1.17, -0.15);
    const abGeoTop = new THREE.BoxGeometry(0.34, 0.12, 0.1);
    addPart(abGeoTop, this.playerBodyMat, this.playerRig, 0, 0.98, 0.15);
    const abGeoLow = new THREE.BoxGeometry(0.3, 0.11, 0.09);
    addPart(abGeoLow, this.playerBodyMat, this.playerRig, 0, 0.85, 0.14);
    const waistRim = new THREE.TorusGeometry(0.235, 0.028, 6, 20);
    waistRim.rotateX(Math.PI / 2);
    waistRim.scale(1.05, 1, 0.8);
    addPart(waistRim, this.playerGoldMat, this.playerRig, 0, 0.79, 0.02);
    const buckle = new THREE.OctahedronGeometry(0.065, 0);
    buckle.scale(1.1, 1.2, 0.45);
    addPart(buckle, this.playerGoldMat, this.playerRig, 0, 0.79, 0.2);
    const loinGeo = new THREE.BoxGeometry(0.17, 0.26, 0.04);
    addPart(loinGeo, this.playerCapeMat, this.playerRig, 0, 0.63, 0.17);
    const loinSideGeo = new THREE.BoxGeometry(0.13, 0.2, 0.04);
    addPart(loinSideGeo, this.playerCapeMat, this.playerRig, 0.17, 0.66, 0.1);
    // 胸口暗金镶边 + 发光符文菱形（替代星徽）
    const emblemBack = new THREE.OctahedronGeometry(0.1, 0);
    emblemBack.scale(0.9, 1.35, 0.35);
    addPart(emblemBack, this.playerGoldMat, this.playerRig, 0, 1.2, 0.29);
    const emblem = new THREE.OctahedronGeometry(0.062, 0);
    emblem.scale(0.85, 1.3, 0.35);
    addPart(emblem, this.playerTrimMat, this.playerRig, 0, 1.2, 0.325);
    // 高领护颈
    const collar = new THREE.TorusGeometry(0.17, 0.038, 8, 20);
    collar.rotateX(Math.PI / 2);
    collar.scale(1, 1, 0.86);
    addPart(collar, this.playerGoldMat, this.playerRig, 0, 1.44, 0.01);
    for (const side of [-1, 1]) {
      const collarPlate = new THREE.BoxGeometry(0.12, 0.16, 0.06);
      const cp = addPart(collarPlate, this.playerBodyMat, this.playerRig, side * 0.17, 1.46, 0.04);
      cp.rotation.z = side * 0.35;
      cp.rotation.y = side * -0.3;
    }

    // 封闭式兜帽角盔：甲胄盔壳 + 暗布兜帽 + 棱角面甲 + 窄缝发光目镜 + 呼吸面罩 + 后掠刃冠
    const headGeo = new THREE.SphereGeometry(0.3, 22, 16);
    headGeo.scale(0.94, 1.0, 1.02);
    addPart(headGeo, this.playerBodyMat, this.playerRig, 0, 1.72, 0.01);
    const hoodGeo = new THREE.SphereGeometry(0.27, 16, 12);
    hoodGeo.scale(1.02, 1.12, 0.86);
    addPart(hoodGeo, this.playerMaskMat, this.playerRig, 0, 1.67, -0.08);
    const maskShape = new THREE.Shape();
    maskShape.moveTo(-0.2, 0.12);
    maskShape.lineTo(0.2, 0.12);
    maskShape.lineTo(0.17, -0.06);
    maskShape.lineTo(0.08, -0.2);
    maskShape.lineTo(0, -0.26);
    maskShape.lineTo(-0.08, -0.2);
    maskShape.lineTo(-0.17, -0.06);
    maskShape.closePath();
    const maskGeo = new THREE.ExtrudeGeometry(maskShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    maskGeo.translate(0, 0, -0.05);
    addPart(maskGeo, this.playerMaskMat, this.playerRig, 0, 1.68, 0.22);
    const browRim = new THREE.BoxGeometry(0.34, 0.055, 0.12);
    const br = addPart(browRim, this.playerGoldMat, this.playerRig, 0, 1.81, 0.21);
    br.rotation.x = 0.18;
    for (const side of [-1, 1]) {
      const visor = new THREE.BoxGeometry(0.12, 0.038, 0.04);
      const v = addPart(visor, this.playerGoggleMat, this.playerRig, side * 0.075, 1.745, 0.3);
      v.rotation.z = side * -0.14;
      const vent = new THREE.BoxGeometry(0.055, 0.075, 0.04);
      addPart(vent, this.playerGoldMat, this.playerRig, side * 0.075, 1.57, 0.3);
    }
    const jawGeo = new THREE.BoxGeometry(0.2, 0.13, 0.12);
    addPart(jawGeo, this.playerMaskMat, this.playerRig, 0, 1.56, 0.23);

    // 后掠刃状头冠/角（playerFinMat，保持轮廓尖锐）
    for (const side of [-1, 1]) {
      const hornShape = new THREE.Shape();
      hornShape.moveTo(side * 0.02, 0);
      hornShape.lineTo(side * 0.1, 0.04);
      hornShape.quadraticCurveTo(side * 0.19, 0.16, side * 0.05, 0.28);
      hornShape.quadraticCurveTo(side * 0.06, 0.15, side * -0.02, 0.02);
      hornShape.closePath();
      const hornGeo = new THREE.ExtrudeGeometry(hornShape, {
        depth: 0.03,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
        curveSegments: 6,
      });
      hornGeo.translate(0, 0, -0.015);
      hornGeo.rotateY(side * 0.75);
      hornGeo.rotateZ(side * 0.35);
      addPart(hornGeo, this.playerFinMat, this.playerRig, side * 0.2, 1.82, -0.06);
    }

    // 破损/分叉暗色披风（下摆不对称撕裂三角）+ 暗金披肩扣，保留 capeGroup 位置与摆动
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.24, 0.02);
    capeShape.lineTo(0.24, 0.02);
    capeShape.lineTo(0.27, -0.24);
    capeShape.lineTo(0.21, -0.52);
    capeShape.lineTo(0.12, -0.38);
    capeShape.lineTo(0.03, -0.68);
    capeShape.lineTo(-0.07, -0.46);
    capeShape.lineTo(-0.16, -0.74);
    capeShape.lineTo(-0.22, -0.42);
    capeShape.lineTo(-0.27, -0.56);
    capeShape.lineTo(-0.25, -0.2);
    capeShape.closePath();
    const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 4,
    });
    capeGeo.translate(0, 0, -0.015);
    this.capeGroup = new THREE.Group();
    this.capeGroup.position.set(0, 1.42, 0.21);
    this.capeGroup.rotation.x = -0.58;
    this.playerRig.add(this.capeGroup);
    addPart(capeGeo, this.playerCapeMat, this.capeGroup, 0, 0, 0);
    const claspGeo = new THREE.OctahedronGeometry(0.055, 0);
    claspGeo.scale(1.4, 0.8, 0.55);
    addPart(claspGeo, this.playerGoldMat, this.capeGroup, 0, -0.02, 0.045);

    // 颈部能量环 + 两条细长破损能量飘带（随 updatePlayer 的 scarfL/scarfR 摆动）
    const scarfRingGeo = new THREE.TorusGeometry(0.19, 0.04, 8, 22);
    scarfRingGeo.rotateX(Math.PI / 2);
    scarfRingGeo.scale(1, 1, 0.86);
    this.scarfRing = addPart(scarfRingGeo, this.playerScarfMat, this.playerRig, 0, 1.43, 0.01);
    const makeScarfTail = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.17, 1.42, 0.18);
      group.rotation.x = -0.62;
      group.rotation.z = side * 0.42;
      this.playerRig.add(group);
      const tailShape = new THREE.Shape();
      tailShape.moveTo(-0.045, 0);
      tailShape.lineTo(0.045, 0);
      tailShape.lineTo(0.055, -0.2);
      tailShape.lineTo(0.02, -0.34);
      tailShape.lineTo(-0.01, -0.26);
      tailShape.lineTo(-0.035, -0.42);
      tailShape.lineTo(-0.055, -0.2);
      tailShape.closePath();
      const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.018, bevelEnabled: false });
      tailGeo.translate(0, 0, -0.009);
      addPart(tailGeo, this.playerScarfMat, group, 0, 0, 0);
      return group;
    };
    this.scarfL = makeScarfTail(-1);
    this.scarfR = makeScarfTail(1);

    // 腿：暗布内衬 + 棱角腿甲/护膝/护胫/战靴 + 暗金靴边（脚底 y≈0）
    const makeLeg = (side: number): THREE.Group => {
      const group = new THREE.Group();
      group.position.set(side * 0.155, 0.72, 0);
      this.playerRig.add(group);
      addPart(capsuleBetween(vec(0, 0.02, 0), vec(0, -0.57, 0), 0.088, 12, 6), this.playerMaskMat, group, 0, 0, 0);
      const thighPlate = new THREE.BoxGeometry(0.16, 0.28, 0.1);
      addPart(thighPlate, this.playerBodyMat, group, 0, -0.16, 0.075);
      const kneeGeo = new THREE.OctahedronGeometry(0.115, 0);
      kneeGeo.scale(1.05, 1.0, 0.78);
      addPart(kneeGeo, this.playerBodyMat, group, 0, -0.32, 0.075);
      const kneeSpike = new THREE.ConeGeometry(0.045, 0.14, 5);
      kneeSpike.rotateX(0.75);
      addPart(kneeSpike, this.playerGoldMat, group, 0, -0.3, 0.17);
      const shinGeo = new THREE.BoxGeometry(0.145, 0.26, 0.16);
      addPart(shinGeo, this.playerBodyMat, group, 0, -0.47, 0.015);
      const shinEdge = new THREE.BoxGeometry(0.08, 0.22, 0.04);
      addPart(shinEdge, this.playerGoldMat, group, 0, -0.47, 0.11);
      const bootGeo = new THREE.BoxGeometry(0.17, 0.15, 0.34);
      addPart(bootGeo, this.playerBodyMat, group, 0, -0.635, -0.05);
      const toeGeo = new THREE.ConeGeometry(0.075, 0.18, 4);
      toeGeo.rotateX(-Math.PI / 2);
      toeGeo.rotateY(Math.PI / 4);
      addPart(toeGeo, this.playerGoldMat, group, 0, -0.635, -0.25);
      const bootRim = new THREE.TorusGeometry(0.095, 0.02, 5, 14);
      bootRim.rotateX(Math.PI / 2);
      addPart(bootRim, this.playerGoldMat, group, 0, -0.56, -0.02);
      return group;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // 手臂：不对称叠层尖刺肩甲 + 暗布臂 + 护臂/护手，挂点保留 sword pivot 与 blades 结构
    const makeArm = (side: number): { arm: THREE.Group } => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.32, 1.33, 0);
      arm.rotation.z = side * 0.34;
      this.playerRig.add(arm);
      const pauldronGeo = new THREE.OctahedronGeometry(0.185, 0);
      pauldronGeo.scale(1.12, 0.86, 1.05);
      addPart(pauldronGeo, this.playerBodyMat, arm, side * 0.02, 0.04, 0);
      const layerGeo = new THREE.BoxGeometry(0.22, 0.1, 0.26);
      const layer = addPart(layerGeo, this.playerBodyMat, arm, side * 0.05, -0.08, 0.01);
      layer.rotation.z = side * 0.2;
      const pauldronRim = new THREE.TorusGeometry(0.14, 0.018, 5, 16);
      pauldronRim.rotateX(Math.PI / 2 - 0.2);
      addPart(pauldronRim, this.playerGoldMat, arm, 0, -0.03, 0.01);
      const spikeLen = side > 0 ? 0.32 : 0.22;
      const spikeGeo = new THREE.ConeGeometry(0.075, spikeLen, 5);
      spikeGeo.rotateZ(-side * 0.55);
      addPart(spikeGeo, this.playerFinMat, arm, side * 0.13, 0.13 + spikeLen * 0.28, -0.02);
      addPart(capsuleBetween(vec(0, 0, 0), vec(0, -0.44, 0), 0.082, 12, 6), this.playerMaskMat, arm, 0, 0, 0);
      const vambrace = new THREE.BoxGeometry(0.15, 0.22, 0.17);
      addPart(vambrace, this.playerBodyMat, arm, 0, -0.35, 0);
      const cuff = new THREE.TorusGeometry(0.095, 0.018, 5, 14);
      cuff.rotateX(Math.PI / 2);
      addPart(cuff, this.playerGoldMat, arm, 0, -0.27, 0);
      const handGeo = new THREE.OctahedronGeometry(0.11, 0);
      handGeo.scale(1, 1.05, 1.05);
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
        // 暗黑双刃：暗色刀身 + 发光刃口 + 暗铁护手/缠柄/柄尾 + 暗色描边
        const bladeGeo = createBladeGeometry(weapon.shape);
        bladeGeo.scale(1.12, 1.12, 1.12);
        bladeGeo.translate(0.14, 0.05, 0);
        const edgeGeo = bladeGeo.clone();
        edgeGeo.scale(1.015, 1.075, 0.68);
        const outlineGeo = bladeGeo.clone();
        outlineGeo.scale(1.07, 1.16, 0.45);
        const guardGeo = new THREE.BoxGeometry(0.08, 0.32, 0.14);
        guardGeo.translate(0.12, 0.02, 0);
        const guardCoreGeo = new THREE.OctahedronGeometry(0.06, 0);
        guardCoreGeo.scale(0.7, 1.1, 0.8);
        guardCoreGeo.translate(0.12, 0.02, 0);
        const gripGeo = new THREE.CapsuleGeometry(0.048, 0.14, 4, 8);
        gripGeo.rotateZ(Math.PI / 2);
        gripGeo.translate(-0.06, 0, 0);
        const pommelGeo = new THREE.OctahedronGeometry(0.07, 0);
        pommelGeo.scale(0.9, 1.1, 0.9);
        pommelGeo.translate(-0.17, 0, 0);
        const group = new THREE.Group();
        group.add(
          new THREE.Mesh(this.track(outlineGeo), this.playerBladeBackingMat),
          new THREE.Mesh(this.track(edgeGeo), this.bladeEdgeMats[index]),
          new THREE.Mesh(this.track(bladeGeo), this.bladeMats[index]),
          new THREE.Mesh(this.track(gripGeo), this.bladeGuardMat),
          new THREE.Mesh(this.track(pommelGeo), this.bladeGuardMat),
          new THREE.Mesh(this.track(guardGeo), this.bladeGuardMat),
          new THREE.Mesh(this.track(guardCoreGeo), this.playerTrimMat),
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

      // ---- spring：弹簧线圈跳台（深铁底座 + 3 组 × 5 圈黑铁螺旋线圈 + 蓝青发光台面） ----
      const springGroup = new THREE.Group();
      springGroup.visible = false;
      group.add(springGroup);
      addBox(springGroup, this.jumpPadDarkMat, 1.76, 0.1, 1.5, 0, 0.05, 0);
      for (const x of [-0.55, 0, 0.55]) {
        for (let ring = 0; ring < 5; ring += 1) {
          const coil = new THREE.Mesh(this.jumpCoilGeo, this.jumpCoilMat);
          coil.position.set(x, 0.11 + ring * 0.075, 0);
          coil.rotation.x = Math.PI / 2;
          springGroup.add(coil);
        }
      }
      const padTop = new THREE.Group();
      padTop.position.set(0, 0.48, 0);
      springGroup.add(padTop);
      addBox(padTop, this.jumpPadTrimMat, 1.94, 0.08, 1.68, 0, 0.04, 0);
      addBox(padTop, this.jumpPadMat, 1.8, 0.14, 1.54, 0, 0.13, 0);
      const face = new THREE.Mesh(this.jumpPadFaceGeo, this.springPadFaceMat);
      face.rotation.x = -Math.PI / 2;
      face.position.set(0, 0.205, 0);
      padTop.add(face);
      // 贴地青色光环 + 柔光底晕：只提升弹簧台在路面上的可见性，不是平台
      const glowRing = new THREE.Mesh(this.jumpPadRingGeo, this.jumpPadGlowMat);
      glowRing.position.y = 0.025;
      glowRing.renderOrder = 2;
      springGroup.add(glowRing);
      const glowPlane = new THREE.Mesh(this.jumpPadGlowPlaneGeo, this.jumpPadGlowPlaneMat);
      glowPlane.position.y = 0.02;
      glowPlane.renderOrder = 1;
      springGroup.add(glowPlane);

      // ---- launch：蓝箭头弹射板（贴地低矮蓝色发光矩形板 1.9×1.8×0.08 + 细金属框 + 贴地光环） ----
      const launchGroup = new THREE.Group();
      launchGroup.visible = false;
      group.add(launchGroup);
      const launchPad = new THREE.Group();
      launchPad.position.set(0, 0, 0);
      launchGroup.add(launchPad);
      addBox(launchPad, this.jumpPadMat, 1.9, 0.08, 1.8, 0, 0.04, 0);
      addBox(launchPad, this.jumpPadTrimMat, 1.94, 0.035, 0.09, 0, 0.086, 0.9);
      addBox(launchPad, this.jumpPadTrimMat, 1.94, 0.035, 0.09, 0, 0.086, -0.9);
      addBox(launchPad, this.jumpPadTrimMat, 0.09, 0.035, 1.86, 0.95, 0.086, 0);
      addBox(launchPad, this.jumpPadTrimMat, 0.09, 0.035, 1.86, -0.95, 0.086, 0);
      const launchFace = new THREE.Mesh(this.jumpLaunchFaceGeo, this.launchPadFaceMat);
      launchFace.rotation.x = -Math.PI / 2;
      launchFace.position.set(0, 0.094, 0);
      launchPad.add(launchFace);
      const launchGlow = new THREE.Mesh(this.jumpPadRingGeo, this.jumpPadGlowMat);
      launchGlow.position.y = 0.02;
      launchGlow.scale.set(1.04, 1, 1.04);
      launchGlow.renderOrder = 2;
      launchGroup.add(launchGlow);
      const launchGlowPlane = new THREE.Mesh(this.jumpPadGlowPlaneGeo, this.jumpPadGlowPlaneMat);
      launchGlowPlane.position.y = 0.015;
      launchGlowPlane.scale.set(1.02, 1, 1.02);
      launchGlowPlane.renderOrder = 1;
      launchGroup.add(launchGlowPlane);

      // ---- 空中宝石串：5 颗明亮纯色粉大宝石（无光晕）沿弹跳飞行弧线排列 ----
      const gems: JumpGemSlot[] = [];
      const baseDist = jumpDistanceFor('spring') || JUMP_SPRING_DISTANCE;
      for (let g = 0; g < JUMP_GEM_COUNT; g += 1) {
        const gemGroup = new THREE.Group();
        const outer = new THREE.Mesh(this.gemOuterGeo, this.gemOuterMat);
        outer.scale.set(0.86, 1.12, 0.86);
        const inner = new THREE.Mesh(this.gemInnerGeo, this.gemInnerMat);
        inner.scale.set(0.86, 1.12, 0.86);
        gemGroup.add(outer, inner);
        const localZ = (JUMP_GEM_FRACTIONS[g] ?? 0) * baseDist;
        const baseY = jumpGemBaseY(localZ, 'spring');
        gemGroup.position.set(0, baseY, localZ);
        gemGroup.visible = false;
        group.add(gemGroup);
        gems.push({ group: gemGroup, baseY, collectAt: 0, collected: false, timer: 0 });
      }

      this.jumpSlots.push({
        group,
        springGroup,
        launchGroup,
        padTop,
        launchPad,
        launchGlow,
        gems,
        variant: 'spring',
        active: false,
        compressTimer: 0,
        launchPulse: 0,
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

    // 深渊魔将：黑曜重甲 + 暗铁甲片 + 骨白恶魔头骨 + 熔橙裂纹 + 青蓝核心 + 残破暗影巨翼
    const obsidianMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: mixColor(PRISM.obsidian, PRISM.iron, 0.7),
        emissive: PRISM.ember,
        emissiveIntensity: 0.16,
        roughness: 0.5,
        metalness: 0.58,
        clearcoat: 0.06,
        clearcoatRoughness: 0.46,
        map: this.metalTex,
      }),
    );
    const ironMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: mixColor(PRISM.iron, PRISM.steel, 0.45),
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.42,
        metalness: 0.62,
        clearcoat: 0.08,
        clearcoatRoughness: 0.4,
        map: this.metalTex,
      }),
    );
    const boneMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.cream,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.56,
        metalness: 0.28,
        map: this.metalTex,
      }),
    );
    const emberMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.ember,
        emissive: PRISM.ember,
        emissiveIntensity: 0.9,
        roughness: 0.4,
        metalness: 0.35,
      }),
    );
    const clothMat = this.track(
      new THREE.MeshStandardMaterial({
        color: PRISM.midnight,
        emissive: PRISM.midnight,
        emissiveIntensity: 0.12,
        roughness: 0.86,
        metalness: 0.06,
        map: this.clothTex,
        side: THREE.DoubleSide,
      }),
    );
    const crownMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.62,
        clearcoat: 0.08,
        clearcoatRoughness: 0.4,
        flatShading: true,
      }),
    );
    const coreMat = this.track(new THREE.MeshBasicMaterial({ color: 0xb8f2ff }));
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
    const coronaMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));
    coronaMat.toneMapped = false;
    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: PRISM.frost }));
    eyeMat.toneMapped = false;
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: PRISM.cyan,
        transparent: true,
        opacity: 0.52,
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

    // 粗壮黑铁双腿：棱角战靴 + 爪趾 + 护胫 + 尖刺护膝
    for (const side of [-1, 1]) {
      const boot = mesh(new THREE.BoxGeometry(1.42, 0.72, 1.9), obsidianMat, side * 0.95, 0.42, 0.12);
      addBossPart(boot);
      const toe = mesh(new THREE.ConeGeometry(0.34, 0.9, 5), ironMat, side * 0.95, 0.34, 1.24);
      toe.rotation.x = Math.PI / 2;
      addBossPart(toe);
      const shin = mesh(new THREE.CylinderGeometry(0.56, 0.7, 1.55, 6), ironMat, side * 0.95, 1.28, 0.1);
      addBossPart(shin);
      const greave = mesh(new THREE.BoxGeometry(0.82, 0.9, 0.24), obsidianMat, side * 0.95, 1.22, 0.56);
      addBossPart(greave);
      const knee = mesh(new THREE.ConeGeometry(0.34, 0.62, 5), ironMat, side * 0.95, 1.66, 0.74);
      knee.rotation.x = 0.95;
      addBossPart(knee);
    }

    // 宽厚腹甲 + 暗铁腰带 + 破烂腰布
    const belly = mesh(new THREE.CylinderGeometry(1.1, 1.38, 1.12, 8), obsidianMat, 0, 1.85, 0.06);
    addBossPart(belly);
    const belt = mesh(new THREE.TorusGeometry(1.24, 0.15, 8, 26), ironMat, 0, 1.42, 0.08);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.1, 1, 0.86);
    addBossPart(belt);
    const waistFront = mesh(new THREE.BoxGeometry(0.86, 1.05, 0.12), clothMat, 0, 1.0, 0.78);
    waistFront.rotation.x = 0.1;
    addBossPart(waistFront);
    const waistBack = mesh(new THREE.BoxGeometry(1.05, 1.2, 0.12), clothMat, 0, 0.94, -0.82);
    waistBack.rotation.x = -0.12;
    addBossPart(waistBack);
    for (const side of [-1, 1]) {
      const tasset = mesh(new THREE.BoxGeometry(0.34, 0.8, 0.16), clothMat, side * 0.86, 1.0, 0.66);
      tasset.rotation.z = side * 0.12;
      addBossPart(tasset);
    }

    // 宽厚黑铁胸甲 + 胸板 + 发光核心（保留核心位置与 scale 动画）
    const chest = mesh(new THREE.CylinderGeometry(1.66, 1.34, 1.9, 6), ironMat, 0, 3.35, 0.02);
    chest.rotation.y = Math.PI / 6;
    chest.scale.set(1.1, 1, 0.86);
    addBossPart(chest);
    const chestPlate = mesh(new THREE.OctahedronGeometry(0.95, 0), obsidianMat, 0, 3.55, 1.02);
    chestPlate.scale.set(1.16, 1.05, 0.45);
    addBossPart(chestPlate);
    const chestRim = mesh(new THREE.TorusGeometry(0.94, 0.14, 8, 26), ironMat, 0, 3.55, 1.36);
    addBossPart(chestRim);
    this.bossCore = addBossPart(mesh(new THREE.IcosahedronGeometry(0.52, 1), coreMat, 0, 3.55, 1.62));
    this.bossCoreGlow = addBossPart(mesh(new THREE.SphereGeometry(0.88, 16, 12), glowMat, 0, 3.55, 1.56));
    this.bossCoreGlow.renderOrder = 5;
    addBossPart(mesh(buildBossTeethGeometry(), coronaMat, 0, 0, 0));
    const chestCracks: readonly [number, number, number, number][] = [
      [-0.86, 3.18, 1.12, 0.55],
      [0.9, 3.24, 1.08, -0.5],
      [-0.72, 2.86, 1.14, -0.7],
      [0.78, 2.8, 1.12, 0.65],
      [-0.94, 3.72, 1.0, 1.0],
      [0.96, 3.7, 0.98, -1.0],
    ];
    for (const [cx, cy, cz, rz] of chestCracks) {
      const crack = mesh(new THREE.BoxGeometry(0.09, 0.42, 0.07), emberMat, cx, cy, cz);
      crack.rotation.z = rz;
      addBossPart(crack);
    }

    // 巨大棱角肩甲 + 双层尖刺
    for (const side of [-1, 1]) {
      const pauldron = mesh(new THREE.OctahedronGeometry(1.02, 0), obsidianMat, side * 1.74, 3.96, 0.06);
      pauldron.scale.set(1.05, 0.86, 1.06);
      addBossPart(pauldron);
      const plate = mesh(new THREE.BoxGeometry(1.35, 0.32, 1.55), ironMat, side * 1.78, 4.32, 0.06);
      plate.rotation.z = -side * 0.18;
      addBossPart(plate);
      const rim = mesh(new THREE.TorusGeometry(0.86, 0.085, 7, 22), ironMat, side * 1.82, 3.74, 0.12);
      rim.rotation.x = Math.PI / 2 - 0.2;
      addBossPart(rim);
      const spike1 = mesh(new THREE.ConeGeometry(0.22, 0.85, 5), ironMat, side * 2.05, 4.85, -0.02);
      spike1.rotation.z = -side * 0.42;
      addBossPart(spike1);
      const spike2 = mesh(new THREE.ConeGeometry(0.16, 0.55, 5), obsidianMat, side * 2.32, 4.5, 0.05);
      spike2.rotation.z = -side * 0.85;
      addBossPart(spike2);
    }

    // 黑铁角盔 + 骨白恶魔头骨面甲 + 发光眼 + 巨型弯角 + 额头熔核
    const head = mesh(new THREE.OctahedronGeometry(0.86, 1), obsidianMat, 0, 4.6, 0.35);
    head.scale.set(1.0, 0.96, 0.96);
    addBossPart(head);
    const face = mesh(new THREE.BoxGeometry(1.12, 0.9, 0.42), boneMat, 0, 4.56, 0.86);
    addBossPart(face);
    const jaw = mesh(new THREE.BoxGeometry(0.8, 0.34, 0.3), boneMat, 0, 4.16, 0.96);
    addBossPart(jaw);
    const brow = mesh(new THREE.BoxGeometry(1.22, 0.2, 0.34), ironMat, 0, 4.94, 1.0);
    brow.rotation.x = -0.15;
    addBossPart(brow);
    for (const side of [-1, 1]) {
      const eye = mesh(new THREE.BoxGeometry(0.26, 0.11, 0.1), eyeMat, side * 0.3, 4.68, 1.1);
      eye.rotation.z = side * 0.18;
      addBossPart(eye);
      const fang = mesh(new THREE.ConeGeometry(0.1, 0.3, 5), boneMat, side * 0.3, 3.98, 1.08);
      fang.rotation.x = Math.PI;
      addBossPart(fang);
      addBossPart(mesh(buildBossHornGeometry(side), crownMat, 0, 0, 0));
    }
    const gem = mesh(new THREE.OctahedronGeometry(0.24, 0), emberMat, 0, 5.05, 1.02);
    gem.scale.set(0.8, 1.15, 0.55);
    addBossPart(gem);

    // 粗壮黑铁手臂 + 巨型黑铁晶核重拳（拳位保留 BOSS_ARM_Y）
    let armLeft: THREE.Mesh | null = null;
    let armRight: THREE.Mesh | null = null;
    for (const side of [-1, 1]) {
      const upper = mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.45, 6), obsidianMat, side * 2.04, 3.02, 0.28);
      upper.rotation.z = side * 0.14;
      addBossPart(upper);
      const forearm = mesh(new THREE.CylinderGeometry(0.68, 0.56, 1.15, 6), ironMat, side * 2.16, 2.2, 0.48);
      addBossPart(forearm);
      const cuff = mesh(new THREE.TorusGeometry(0.6, 0.11, 7, 20), ironMat, side * 2.16, 1.98, 0.52);
      cuff.rotation.x = Math.PI / 2;
      addBossPart(cuff);
      const fist = mesh(buildBossFistGeometry(side), crownMat, side * 2.2, BOSS_ARM_Y, 0.62);
      addBossPart(fist);
      if (side < 0) armLeft = fist;
      else armRight = fist;
    }
    this.bossArmL = armLeft ?? this.bossCore;
    this.bossArmR = armRight ?? this.bossCore;

    // 背后暗影裂环（保留 bossRingA/B 旋转脉冲）+ 残破暗影巨翼 + 余烬晶刺
    this.bossRingA = new THREE.Mesh(this.track(new THREE.TorusGeometry(3.0, 0.1, 8, 44)), ringMat);
    this.bossRingA.position.set(0, 3.0, -0.5);
    this.bossGroup.add(this.bossRingA);
    this.bossRingB = new THREE.Mesh(this.track(new THREE.TorusGeometry(2.55, 0.07, 8, 40)), ringMat);
    this.bossRingB.position.set(0, 0.2, 0);
    this.bossRingB.rotation.x = Math.PI / 2;
    this.bossGroup.add(this.bossRingB);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.1, 0.4);
    wingShape.lineTo(1.25, 1.0);
    wingShape.lineTo(1.05, 0.25);
    wingShape.lineTo(1.75, 0.05);
    wingShape.lineTo(1.0, -0.35);
    wingShape.lineTo(1.35, -1.1);
    wingShape.lineTo(0.55, -0.75);
    wingShape.lineTo(0.45, -1.55);
    wingShape.lineTo(0.05, -0.9);
    wingShape.closePath();
    const wingGeo = this.track(new THREE.ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: false }));
    wingGeo.translate(0, 0, -0.04);
    for (const side of [-1, 1]) {
      const wg = wingGeo.clone();
      if (side < 0) wg.rotateY(Math.PI);
      wg.translate(side * 0.75, 3.35, -0.95);
      addBossPart(mesh(wg, clothMat, 0, 0, 0));
    }
    const shardPos: readonly [number, number, number][] = [
      [-2.6, 4.5, -0.6],
      [2.6, 4.5, -0.6],
      [-3.0, 2.0, -0.6],
      [3.0, 2.0, -0.6],
    ];
    for (const [x, y, z] of shardPos) {
      const shard = mesh(new THREE.OctahedronGeometry(0.24, 0), emberMat, x, y, z);
      shard.scale.set(0.7, 1.5, 0.7);
      addBossPart(shard);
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
    const mixCss = (hex: number, target: number, t: number): string => hexColor(mixColor(hex, target, t));
    const top = hexColor(theme.skyTop);
    const mid = hexColor(theme.skyMid);
    const hor = hexColor(theme.skyHorizon);
    const bot = hexColor(theme.skyBottom);
    const sil0 = hexColor(theme.silhouette[0]);
    const sil1 = hexColor(theme.silhouette[1]);
    const sil2 = hexColor(theme.silhouette[2]);
    const prop0 = hexColor(theme.prop[0]);
    const prop1 = hexColor(theme.prop[1]);
    const prop2 = hexColor(theme.prop[2]);
    const grad = c.createLinearGradient(0, 0, 0, h);
    if (theme.id === 'skyport') {
      grad.addColorStop(0, top);
      grad.addColorStop(0.36, mid);
      grad.addColorStop(0.63, hor);
      grad.addColorStop(0.68, bot);
      grad.addColorStop(1, mixCss(theme.skyBottom, 0x0a3a5a, 0.55));
    } else if (theme.id === 'sunset') {
      grad.addColorStop(0, top);
      grad.addColorStop(0.34, mid);
      grad.addColorStop(0.62, hor);
      grad.addColorStop(0.68, bot);
      grad.addColorStop(1, mixCss(theme.skyBottom, 0x5a2414, 0.5));
    } else if (theme.id === 'crimson') {
      grad.addColorStop(0, '#0b0507');
      grad.addColorStop(0.4, '#1e0a0c');
      grad.addColorStop(0.64, '#3a1210');
      grad.addColorStop(0.78, '#6a1e12');
      grad.addColorStop(0.86, '#2a0c0a');
      grad.addColorStop(1, '#120708');
    } else if (theme.id === 'midnight') {
      grad.addColorStop(0, '#070518');
      grad.addColorStop(0.42, '#140d38');
      grad.addColorStop(0.68, '#2a1a5e');
      grad.addColorStop(0.84, '#4a2a7e');
      grad.addColorStop(1, '#140e30');
    } else if (theme.id === 'jade') {
      grad.addColorStop(0, top);
      grad.addColorStop(0.4, mid);
      grad.addColorStop(0.64, hor);
      grad.addColorStop(0.7, bot);
      grad.addColorStop(1, mixCss(theme.skyBottom, 0x163a5e, 0.5));
    } else {
      grad.addColorStop(0, top);
      grad.addColorStop(0.36, mid);
      grad.addColorStop(0.64, hor);
      grad.addColorStop(0.72, bot);
      grad.addColorStop(1, mixCss(theme.skyBottom, 0x2a5a9a, 0.4));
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

    const horizon = 330;
    if (theme.id === 'skyport') {
      // 冷青蓝冰港：青白日光 + 薄云 + 低模冰城高楼剪影 + 海面/浮冰
      drawSoftSun(392, 104, 38, 'rgba(159,242,255,0.85)', '#e8fbff');
      drawCloud(92, 154, 86, 16, 0.42, '#e8fbff', '#9fd4ee');
      drawCloud(298, 190, 70, 14, 0.32, '#dff7ff', '#8fc6de');
      drawCloud(438, 132, 58, 12, 0.34, '#e8fbff', '#9fd4ee');
      // 远层冰城高楼（矩形塔楼 + 阶梯顶）
      for (let i = 0; i < 16; i += 1) {
        const bx = i * 34 - 6;
        const bw = 20 + (i % 3) * 8;
        const bh = 34 + ((i * 37 + 11) % 46);
        c.fillStyle = sil2;
        c.fillRect(bx, horizon - bh, bw, bh);
        if (i % 4 === 1) c.fillRect(bx + bw * 0.2, horizon - bh - 10, bw * 0.6, 10);
      }
      // 近层冰城高楼（带少量亮窗格）
      for (let i = 0; i < 12; i += 1) {
        const bx = i * 46 - 12;
        const bw = 24 + (i % 2) * 10;
        const bh = 50 + ((i * 53 + 7) % 58);
        c.fillStyle = i % 2 === 0 ? sil0 : sil1;
        c.fillRect(bx, horizon - bh, bw, bh);
        c.fillStyle = sil2;
        c.fillRect(bx - 2, horizon - bh - 4, bw + 4, 6);
        if (i % 3 === 0) {
          c.fillStyle = sil1;
          c.fillRect(bx + bw * 0.3, horizon - bh - 16, bw * 0.4, 16);
          c.fillRect(bx + bw * 0.46, horizon - bh - 30, 2, 14);
        }
        c.fillStyle = 'rgba(159,242,255,0.85)';
        const rows = Math.floor((bh - 14) / 14);
        for (let r = 0; r < rows; r += 1) {
          for (let k = 0; k < 2; k += 1) {
            if ((i + r * 2 + k * 3) % 5 === 0) continue;
            c.fillRect(bx + 5 + k * (bw * 0.42), horizon - bh + 8 + r * 14, 4, 6);
          }
        }
      }
      // 海面 / 浮冰
      const sea = c.createLinearGradient(0, horizon, 0, h);
      sea.addColorStop(0, mixCss(theme.skyBottom, 0x0a4a6a, 0.35));
      sea.addColorStop(1, '#062a44');
      c.fillStyle = sea;
      c.fillRect(0, horizon, w, h - horizon);
      c.strokeStyle = 'rgba(159,242,255,0.28)';
      c.lineWidth = 2;
      for (let y = horizon + 14; y < h; y += 18) {
        c.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const yy = y + Math.sin(x * 0.06 + y * 0.2) * 2.4;
          if (x === 0) c.moveTo(x, yy);
          else c.lineTo(x, yy);
        }
        c.stroke();
      }
      for (const [fx, fy, fw, fh] of [
        [48, 372, 70, 10],
        [188, 406, 92, 12],
        [356, 368, 64, 9],
        [430, 430, 54, 8],
        [104, 456, 80, 10],
        [270, 476, 70, 9],
      ] as const) {
        c.fillStyle = prop0;
        c.beginPath();
        c.moveTo(fx - fw / 2, fy);
        c.lineTo(fx - fw * 0.3, fy - fh);
        c.lineTo(fx + fw * 0.24, fy - fh * 0.82);
        c.lineTo(fx + fw / 2, fy);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(232,251,255,0.5)';
        c.fillRect(fx - fw * 0.28, fy - fh, fw * 0.5, 2);
      }
    } else if (theme.id === 'sunset') {
      // 暖橙沙海：落日 + 沙尘薄雾 + 台地/沙丘层叠 + 金字塔/方尖碑/残破拱门轮廓
      drawSoftSun(352, 300, 58, 'rgba(255,179,71,0.95)', '#fff0c4');
      for (const [hy, alpha] of [
        [232, 0.16],
        [272, 0.22],
        [306, 0.28],
      ] as const) {
        const hazeBand = c.createLinearGradient(0, hy, w, hy);
        hazeBand.addColorStop(0, 'rgba(255,200,140,0)');
        hazeBand.addColorStop(0.5, `rgba(255,210,150,${alpha})`);
        hazeBand.addColorStop(1, 'rgba(255,200,140,0)');
        c.fillStyle = hazeBand;
        c.fillRect(0, hy - 12, w, 24);
      }
      drawCloud(96, 172, 88, 18, 0.52, '#ffe8cc', '#ffa87a');
      drawCloud(300, 206, 72, 15, 0.44, '#ffdcbc', '#ff9a6a');
      drawCloud(456, 150, 58, 13, 0.46, '#ffe8cc', '#ffa87a');
      // 远层台地与沙丘
      c.fillStyle = sil2;
      c.beginPath();
      c.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 32) {
        const yy = horizon - 28 - Math.sin(x * 0.018 + 0.6) * 16 - Math.sin(x * 0.05) * 6;
        c.lineTo(x, yy);
      }
      c.lineTo(w, horizon);
      c.closePath();
      c.fill();
      // 金字塔与方尖碑轮廓
      for (const [px, pw, ph] of [
        [118, 78, 54],
        [408, 58, 40],
      ] as const) {
        c.fillStyle = sil1;
        c.beginPath();
        c.moveTo(px - pw / 2, horizon - 8);
        c.lineTo(px, horizon - 8 - ph);
        c.lineTo(px + pw / 2, horizon - 8);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(255,207,110,0.45)';
        c.beginPath();
        c.moveTo(px - pw / 2, horizon - 8);
        c.lineTo(px, horizon - 8 - ph);
        c.lineTo(px - pw * 0.08, horizon - 8);
        c.closePath();
        c.fill();
      }
      for (const [ox, oh] of [
        [228, 62],
        [286, 48],
        [478, 44],
      ] as const) {
        c.fillStyle = sil0;
        c.beginPath();
        c.moveTo(ox - 5, horizon - 8);
        c.lineTo(ox - 3, horizon - 8 - oh);
        c.lineTo(ox, horizon - 8 - oh - 10);
        c.lineTo(ox + 3, horizon - 8 - oh);
        c.lineTo(ox + 5, horizon - 8);
        c.closePath();
        c.fill();
      }
      // 残破拱门轮廓
      c.strokeStyle = sil0;
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(30, horizon - 8);
      c.lineTo(30, horizon - 46);
      c.quadraticCurveTo(62, horizon - 82, 92, horizon - 46);
      c.stroke();
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(30, horizon - 46);
      c.lineTo(72, horizon - 62);
      c.stroke();
      // 近层沙丘台地
      c.fillStyle = sil0;
      c.beginPath();
      c.moveTo(0, h);
      c.lineTo(0, horizon - 2);
      for (let x = 0; x <= w; x += 40) {
        const yy = horizon + 14 - Math.sin(x * 0.022 + 1.4) * 22 - Math.sin(x * 0.06) * 5;
        c.lineTo(x, yy);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(255,207,110,0.22)';
      c.fillRect(0, horizon + 38, w, 3);
      c.fillRect(0, horizon + 78, w, 4);
    } else if (theme.id === 'crimson') {
      // 暗红黑天幕 + 火山口/赤红裂隙光 + 黑曜岩尖峰剪影 + 飘散火星/烟尘
      drawGlow(256, horizon + 6, 220, 'rgba(255,90,40,0.6)', 0.75);
      drawGlow(256, horizon - 4, 96, 'rgba(255,170,80,0.85)', 0.85);
      drawCloud(90, 170, 96, 22, 0.42, '#3a1a18', '#1a0a0a');
      drawCloud(320, 138, 110, 24, 0.36, '#321614', '#140808');
      drawCloud(450, 214, 80, 18, 0.34, '#3a1a18', '#1a0a0a');
      for (let i = 0; i < 14; i += 1) {
        const sx = i * 40 - 10;
        const sh = 54 + ((i * 47 + 13) % 74);
        const sw = 26 + (i % 3) * 8;
        c.fillStyle = i % 2 === 0 ? '#1a0f12' : '#241416';
        c.beginPath();
        c.moveTo(sx - sw / 2, horizon);
        c.lineTo(sx - sw * 0.12, horizon - sh);
        c.lineTo(sx + sw * 0.1, horizon - sh * 0.86);
        c.lineTo(sx + sw / 2, horizon);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(255,110,50,0.55)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(sx - sw * 0.12, horizon - sh);
        c.lineTo(sx + sw * 0.06, horizon - sh * 0.45);
        c.lineTo(sx + sw * 0.18, horizon - 6);
        c.stroke();
      }
      // 中央火山口
      c.fillStyle = '#150b0d';
      c.beginPath();
      c.moveTo(190, horizon);
      c.lineTo(244, horizon - 96);
      c.lineTo(268, horizon - 96);
      c.lineTo(322, horizon);
      c.closePath();
      c.fill();
      c.fillStyle = '#ff6a2a';
      c.beginPath();
      c.ellipse(256, horizon - 96, 15, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#ff7a3a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(252, horizon - 92);
      c.lineTo(238, horizon - 52);
      c.lineTo(246, horizon - 18);
      c.stroke();
      // 赤红裂隙地平线
      c.save();
      c.shadowColor = 'rgba(255,90,40,0.95)';
      c.shadowBlur = 16;
      c.strokeStyle = '#ff5a24';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(0, horizon + 4);
      for (let x = 0; x <= w; x += 24) {
        c.lineTo(x, horizon + 4 + Math.sin(x * 0.09) * 5 + (x % 48 === 0 ? 4 : 0));
      }
      c.stroke();
      c.restore();
      // 暗红地表
      const groundGrad = c.createLinearGradient(0, horizon + 8, 0, h);
      groundGrad.addColorStop(0, '#3a1410');
      groundGrad.addColorStop(0.5, '#220c0a');
      groundGrad.addColorStop(1, '#100607');
      c.fillStyle = groundGrad;
      c.fillRect(0, horizon + 8, w, h - horizon - 8);
      c.strokeStyle = 'rgba(255,106,46,0.55)';
      c.lineWidth = 2;
      for (const [fx, fy, len] of [
        [70, 366, 46],
        [180, 398, 60],
        [330, 374, 50],
        [438, 418, 42],
        [250, 450, 70],
      ] as const) {
        c.beginPath();
        c.moveTo(fx, fy);
        c.lineTo(fx + len * 0.5, fy + 8);
        c.lineTo(fx + len, fy + 2);
        c.stroke();
      }
      // 飘散火星（小橙点）
      for (let i = 0; i < 34; i += 1) {
        const ex = (i * 89 + 23) % w;
        const ey = 60 + ((i * 67 + 17) % 250);
        drawDotStar(ex, ey, 0.8 + (i % 3) * 0.5, i % 3 === 0 ? '#ffb060' : '#ff6a2a', 0.42 + (i % 3) * 0.14);
      }
    } else if (theme.id === 'midnight') {
      // 深紫夜空 + 细碎星点 + 弯月 + 哥特尖塔城邦 + 暗云
      for (let i = 0; i < 64; i += 1) {
        const sx = (i * 97 + 31) % w;
        const sy = 10 + ((i * 59 + 13) % 250);
        drawDotStar(sx, sy, 0.6 + (i % 4) * 0.24, i % 3 === 0 ? '#e8dcff' : '#b8a8ff', 0.34 + (i % 4) * 0.12);
      }
      drawCrescent(414, 88, 30, '#e8dcff', 15, -9);
      drawCloud(86, 182, 96, 20, 0.5, '#2a2058', '#140e30');
      drawCloud(300, 152, 104, 22, 0.44, '#261c50', '#120c2a');
      drawCloud(452, 226, 78, 17, 0.4, '#2a2058', '#140e30');
      for (let i = 0; i < 15; i += 1) {
        const gx = i * 36 - 8;
        const gw = 22 + (i % 3) * 6;
        const gh = 44 + ((i * 43 + 19) % 68);
        c.fillStyle = i % 2 === 0 ? '#140e30' : '#1c1440';
        c.fillRect(gx, horizon - gh, gw, gh);
        c.beginPath();
        c.moveTo(gx - 3, horizon - gh);
        c.lineTo(gx + gw / 2, horizon - gh - 30 - (i % 3) * 10);
        c.lineTo(gx + gw + 3, horizon - gh);
        c.closePath();
        c.fill();
        // 紫粉发光拱窗
        c.fillStyle = i % 3 === 0 ? '#ff8ae0' : '#d08aff';
        const rows = Math.floor((gh - 12) / 16);
        for (let r = 0; r < rows; r += 1) {
          if ((i + r) % 3 === 2) continue;
          c.fillRect(gx + gw * 0.34, horizon - gh + 10 + r * 16, 5, 9);
        }
      }
      // 中央大教堂尖塔
      c.fillStyle = '#100b28';
      c.fillRect(238, horizon - 122, 36, 122);
      c.beginPath();
      c.moveTo(232, horizon - 122);
      c.lineTo(256, horizon - 176);
      c.lineTo(280, horizon - 122);
      c.closePath();
      c.fill();
      c.fillStyle = '#d08aff';
      c.beginPath();
      c.arc(256, horizon - 94, 8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ff8ae0';
      c.fillRect(253, horizon - 60, 6, 18);
      // 暗紫地表/薄雾
      const abyss = c.createLinearGradient(0, horizon, 0, h);
      abyss.addColorStop(0, '#241a4a');
      abyss.addColorStop(0.5, '#160f32');
      abyss.addColorStop(1, '#0a0718');
      c.fillStyle = abyss;
      c.fillRect(0, horizon, w, h - horizon);
      c.fillStyle = 'rgba(138,106,255,0.16)';
      for (const [mx, my, mw] of [
        [70, 372, 150],
        [300, 402, 180],
        [140, 452, 200],
        [410, 472, 140],
      ] as const) {
        c.beginPath();
        c.ellipse(mx, my, mw / 2, 9, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else if (theme.id === 'jade') {
      // 青蓝寒空 + 极光带（青绿/紫）+ 冰川雪峰 + 冰晶尖峰 + 雪雾
      drawAuroraRibbon(118, 24, 1.4, 0.6, '#5ff2d6', 26, 0.36);
      drawAuroraRibbon(162, 20, 1.8, 2.4, '#9ff2ff', 18, 0.34);
      drawAuroraRibbon(94, 14, 2.2, 4.1, '#a8a0ff', 14, 0.26);
      // 远层雪峰
      c.fillStyle = sil2;
      c.beginPath();
      c.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 28) {
        const hh = 40 + Math.abs(Math.sin(x * 0.021 + 0.8)) * 64 + Math.sin(x * 0.06) * 10;
        c.lineTo(x, horizon - hh);
      }
      c.lineTo(w, horizon);
      c.closePath();
      c.fill();
      // 中近层雪峰（冷蓝山体 + 雪顶）
      for (let i = 0; i < 11; i += 1) {
        const px = i * 52 - 10;
        const ph = 58 + ((i * 41 + 17) % 64);
        const pw = 62 + (i % 2) * 18;
        c.fillStyle = i % 2 === 0 ? sil0 : sil1;
        c.beginPath();
        c.moveTo(px - pw / 2, horizon);
        c.lineTo(px, horizon - ph);
        c.lineTo(px + pw / 2, horizon);
        c.closePath();
        c.fill();
        c.fillStyle = prop0;
        c.beginPath();
        c.moveTo(px - pw * 0.18, horizon - ph * 0.62);
        c.lineTo(px, horizon - ph);
        c.lineTo(px + pw * 0.18, horizon - ph * 0.62);
        c.lineTo(px + pw * 0.06, horizon - ph * 0.72);
        c.lineTo(px - pw * 0.04, horizon - ph * 0.64);
        c.closePath();
        c.fill();
      }
      // 冰晶尖峰
      for (const [ix, ih, iw] of [
        [64, 96, 20],
        [168, 70, 14],
        [346, 104, 22],
        [446, 78, 16],
      ] as const) {
        c.fillStyle = prop1;
        c.beginPath();
        c.moveTo(ix - iw / 2, horizon);
        c.lineTo(ix - iw * 0.16, horizon - ih);
        c.lineTo(ix + iw * 0.1, horizon - ih * 0.82);
        c.lineTo(ix + iw / 2, horizon);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(232,251,255,0.75)';
        c.beginPath();
        c.moveTo(ix - iw * 0.16, horizon - ih);
        c.lineTo(ix + iw * 0.1, horizon - ih * 0.82);
        c.lineTo(ix, horizon - ih * 0.52);
        c.closePath();
        c.fill();
      }
      // 雪原 + 冰裂
      const snow = c.createLinearGradient(0, horizon, 0, h);
      snow.addColorStop(0, prop0);
      snow.addColorStop(0.4, '#bfe8f4');
      snow.addColorStop(1, '#7fb8d0');
      c.fillStyle = snow;
      c.fillRect(0, horizon, w, h - horizon);
      c.strokeStyle = 'rgba(95,160,200,0.55)';
      c.lineWidth = 2;
      for (const [fx, fy, len] of [
        [40, 372, 70],
        [200, 404, 88],
        [370, 382, 66],
        [120, 448, 94],
        [330, 464, 72],
      ] as const) {
        c.beginPath();
        c.moveTo(fx, fy);
        c.lineTo(fx + len * 0.45, fy + 9);
        c.lineTo(fx + len, fy + 3);
        c.stroke();
      }
      // 雪雾
      drawCloud(92, 318, 100, 18, 0.5, '#e8fbff', '#a8d8e8');
      drawCloud(300, 300, 86, 16, 0.44, '#e8fbff', '#9fd4e8');
      drawCloud(446, 330, 76, 15, 0.46, '#e8fbff', '#a8d8e8');
      drawCloud(190, 352, 120, 16, 0.36, '#f2fdff', '#bfe8f4');
      // 细雪
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 83 + 29) % w;
        const sy = 26 + ((i * 61 + 11) % 300);
        drawDotStar(sx, sy, 0.7 + (i % 3) * 0.35, '#ffffff', 0.3 + (i % 3) * 0.12);
      }
    } else {
      // temple：湛蓝高空 + 金色天光/云海 + 浮空神殿剪影 + 白金色云层
      drawGlow(256, 36, 230, 'rgba(255,224,138,0.62)', 0.75);
      // 金色天光放射
      c.save();
      c.globalAlpha = 0.22;
      c.fillStyle = '#ffe8a8';
      for (let i = 0; i < 7; i += 1) {
        const a = Math.PI * 0.18 + (i / 6) * Math.PI * 0.64;
        c.beginPath();
        c.moveTo(256, 28);
        c.lineTo(256 + Math.cos(a) * 420 - 22, 28 + Math.sin(a) * 420);
        c.lineTo(256 + Math.cos(a) * 420 + 22, 28 + Math.sin(a) * 420);
        c.closePath();
        c.fill();
      }
      c.restore();
      // 浮空神殿剪影（中央 + 两侧浮岛）
      for (const [ix, iy, iw, ih] of [
        [256, 238, 150, 40],
        [112, 212, 78, 22],
        [404, 220, 70, 20],
      ] as const) {
        c.fillStyle = prop2;
        c.beginPath();
        c.moveTo(ix - iw / 2, iy);
        c.lineTo(ix + iw / 2, iy);
        c.lineTo(ix + iw * 0.26, iy + ih * 0.7);
        c.lineTo(ix, iy + ih * 1.4);
        c.lineTo(ix - iw * 0.26, iy + ih * 0.7);
        c.closePath();
        c.fill();
        c.fillStyle = prop0;
        c.fillRect(ix - iw / 2, iy - 5, iw, 6);
        c.fillStyle = prop1;
        c.fillRect(ix - iw * 0.36, iy - 3, iw * 0.72, 2);
      }
      // 中央神殿柱廊
      c.fillStyle = prop0;
      for (let i = -3; i <= 3; i += 1) {
        c.fillRect(256 + i * 17 - 3, 190, 6, 44);
      }
      c.fillStyle = prop1;
      c.fillRect(200, 180, 112, 8);
      c.fillRect(194, 186, 124, 4);
      c.fillStyle = prop0;
      c.beginPath();
      c.moveTo(198, 180);
      c.lineTo(256, 150);
      c.lineTo(314, 180);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffe08a';
      c.beginPath();
      c.arc(256, 172, 7, 0, Math.PI * 2);
      c.fill();
      // 两侧浮岛小柱
      for (const sx of [112, 404]) {
        c.fillStyle = prop0;
        for (const off of [-16, 0, 16]) c.fillRect(sx + off - 2, 196, 4, 18);
        c.fillStyle = prop1;
        c.fillRect(sx - 26, 190, 52, 6);
      }
      // 白金色云海
      drawCloud(86, 326, 112, 24, 0.82, '#ffffff', '#cfe0ff');
      drawCloud(238, 312, 96, 20, 0.78, '#fffaf0', '#ffe08a');
      drawCloud(420, 334, 104, 22, 0.8, '#ffffff', '#cfe0ff');
      drawCloud(150, 372, 130, 22, 0.72, '#f2f6ff', '#b8d4ff');
      drawCloud(356, 388, 120, 20, 0.68, '#fffaf0', '#ffe08a');
      drawCloud(250, 432, 180, 26, 0.76, '#ffffff', '#d8e4ff');
      drawCloud(60, 462, 130, 22, 0.6, '#f2f6ff', '#c8d8ff');
      drawCloud(450, 474, 120, 20, 0.58, '#fffaf0', '#ffe08a');
    }

    // 地平线附近柔光，让远景与天空自然衔接
    const hazeColor =
      theme.id === 'skyport'
        ? 'rgba(223,247,255,0.42)'
        : theme.id === 'sunset'
          ? 'rgba(255,224,166,0.46)'
          : theme.id === 'crimson'
            ? 'rgba(255,106,46,0.28)'
            : theme.id === 'midnight'
              ? 'rgba(138,106,255,0.24)'
              : theme.id === 'jade'
                ? 'rgba(232,251,255,0.44)'
                : 'rgba(255,240,200,0.46)';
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

    const shade = (hex: number, target: number, t: number): string => hexColor(mixColor(hex, target, t));
    const laneLine = hexColor(theme.laneLine);
    const arrowColor = hexColor(theme.arrow);
    const edgeColor = hexColor(theme.edge);
    const accent = hexColor(theme.accent);
    const accent2 = hexColor(theme.accent2);
    const shoulder = hexColor(theme.shoulder);
    const shoulderBand = shade(theme.shoulder, 0x000000, 0.24);
    const roadBase = hexColor(theme.road);
    const roadAlt = shade(theme.road, 0x000000, 0.08);
    const roadLight = shade(theme.road, 0xffffff, 0.1);
    const seam = shade(theme.road, 0x000000, 0.28);
    const inlay = theme.id === 'sunset' || theme.id === 'temple' ? accent2 : accent;
    const rivet = theme.id === 'crimson' || theme.id === 'midnight' ? shade(theme.accent2, 0xffffff, 0.45) : '#f2fbff';

    // ---- 路肩 / 路缘底 ----
    c.fillStyle = shoulder;
    c.fillRect(0, 0, w, h);
    c.fillStyle = shoulderBand;
    for (let y = 0; y < h; y += 64) {
      c.globalAlpha = 0.78;
      c.fillRect(0, y, 18, 4);
      c.fillRect(w - 18, y, 18, 4);
      c.globalAlpha = 0.4;
      c.fillRect(0, y + 32, 18, 2);
      c.fillRect(w - 18, y + 32, 18, 2);
    }
    c.globalAlpha = 1;
    // 路肩铆钉 / 警示刻痕
    c.fillStyle = rivet;
    for (let y = 16; y < h; y += 64) {
      for (const x of [9, w - 9]) {
        c.beginPath();
        c.arc(x, y, 3, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (theme.id === 'crimson') {
      // 路肩警示斜纹（暗底 + 橙红斜条）
      c.save();
      c.globalAlpha = 0.8;
      c.fillStyle = accent;
      for (let y = -32; y < h + 32; y += 48) {
        for (const sx of [0, w - 18]) {
          c.beginPath();
          c.moveTo(sx, y + 24);
          c.lineTo(sx + 18, y);
          c.lineTo(sx + 18, y + 12);
          c.lineTo(sx, y + 36);
          c.closePath();
          c.fill();
        }
      }
      c.restore();
    }
    // 路肩金属/石质嵌线
    c.fillStyle = inlay;
    c.fillRect(15, 0, 3, h);
    c.fillRect(w - 18, 0, 3, h);

    // ---- 路面主体（按群系程序化材质） ----
    c.fillStyle = roadBase;
    c.fillRect(18, 0, w - 36, h);
    // 三条车道明暗区分（保持车道可读性）
    c.fillStyle = 'rgba(255,255,255,0.06)';
    c.fillRect(18, 0, 75, h);
    c.fillRect(163, 0, 75, h);
    c.fillStyle = 'rgba(0,0,0,0.07)';
    c.fillRect(18, 0, 6, h);
    c.fillRect(w - 24, 0, 6, h);

    if (theme.id === 'skyport') {
      // 冰蓝石板/霜面金属：横向板缝 + 错位竖缝 + 青色灯带 + 铆钉
      for (let row = 0; row < 8; row += 1) {
        const y = row * 64;
        if (row % 2 === 0) c.fillStyle = roadAlt;
        else c.fillStyle = roadLight;
        c.globalAlpha = 0.34;
        c.fillRect(18, y, w - 36, 64);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 3);
        const off = row % 2 === 0 ? 0 : 32;
        for (const x of [55 + off, 128 + off, 201 + off]) {
          if (x > 18 && x < w - 20) c.fillRect(x, y, 2, 64);
        }
      }
      c.save();
      c.shadowColor = accent;
      c.shadowBlur = 8;
      c.fillStyle = accent;
      c.fillRect(22, 0, 3, h);
      c.fillRect(w - 25, 0, 3, h);
      c.restore();
      c.fillStyle = rivet;
      for (let y = 28; y < h; y += 64) {
        for (const x of [34, w - 34]) {
          c.beginPath();
          c.arc(x, y, 2.6, 0, Math.PI * 2);
          c.fill();
        }
      }
    } else if (theme.id === 'sunset') {
      // 风化石板/沙岩砖：错缝砖纹 + 风化裂纹 + 暖金嵌线
      for (let row = 0; row < 8; row += 1) {
        const y = row * 64;
        c.fillStyle = row % 2 === 0 ? roadAlt : roadLight;
        c.globalAlpha = 0.28;
        c.fillRect(18, y, w - 36, 64);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 3);
        const off = row % 2 === 0 ? 14 : 46;
        for (let x = 18 + off; x < w - 18; x += 64) c.fillRect(x, y, 2, 64);
      }
      c.strokeStyle = seam;
      c.lineWidth = 1.6;
      c.globalAlpha = 0.55;
      for (const [cx, cy] of [[66, 148], [184, 276], [102, 404], [210, 90]] as const) {
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + 12, cy + 14);
        c.lineTo(cx + 6, cy + 30);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.fillStyle = inlay;
      c.fillRect(36, 0, 2, h);
      c.fillRect(w - 38, 0, 2, h);
      for (let y = 0; y < h; y += 128) c.fillRect(18, y + 62, w - 36, 2);
    } else if (theme.id === 'crimson') {
      // 黑曜岩/玄武岩石板：暗色板缝 + 熔岩橙裂缝 + 警示条
      for (let row = 0; row < 8; row += 1) {
        const y = row * 64;
        c.fillStyle = row % 2 === 0 ? roadAlt : roadLight;
        c.globalAlpha = 0.4;
        c.fillRect(18, y, w - 36, 64);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 3);
        const off = row % 2 === 0 ? 0 : 30;
        for (const x of [62 + off, 128 + off, 194 + off]) {
          if (x > 18 && x < w - 20) c.fillRect(x, y, 2, 64);
        }
      }
      // 熔岩裂缝（细橙线，不铺大面积刺眼纯红）
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 7;
      c.lineWidth = 2;
      for (const [cy, seed] of [[88, 0], [216, 1], [344, 2], [472, 3]] as const) {
        c.beginPath();
        for (let x = 22; x <= w - 22; x += 10) {
          const yy = cy + Math.sin(x * 0.06 + seed * 1.7) * 7 + (x % 40 === 0 ? 4 : 0);
          if (x === 22) c.moveTo(x, yy);
          else c.lineTo(x, yy);
        }
        c.stroke();
      }
      c.restore();
      // 中央警示条（短橙色虚线）
      c.fillStyle = accent2;
      for (let y = 0; y < h; y += 128) {
        c.globalAlpha = 0.55;
        c.fillRect(124, y + 20, 8, 30);
        c.fillRect(124, y + 84, 8, 30);
        c.globalAlpha = 1;
      }
    } else if (theme.id === 'midnight') {
      // 暗紫城砖：错缝砖纹 + 紫色符文线 + 金属边
      for (let row = 0; row < 16; row += 1) {
        const y = row * 32;
        c.fillStyle = row % 2 === 0 ? roadAlt : roadLight;
        c.globalAlpha = 0.3;
        c.fillRect(18, y, w - 36, 32);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 2);
        const off = row % 2 === 0 ? 0 : 24;
        for (let x = 18 + off + 30; x < w - 18; x += 48) c.fillRect(x, y, 2, 32);
      }
      // 紫色符文线（断续竖向刻线）
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 8;
      c.lineWidth = 2;
      for (const x of [38, w - 38]) {
        for (let y = 0; y < h; y += 64) {
          c.beginPath();
          c.moveTo(x, y + 8);
          c.lineTo(x, y + 48);
          c.moveTo(x - 4, y + 16);
          c.lineTo(x + 4, y + 16);
          c.moveTo(x - 4, y + 40);
          c.lineTo(x + 4, y + 40);
          c.stroke();
        }
      }
      c.restore();
      c.fillStyle = shade(theme.accent2, 0xffffff, 0.3);
      for (let y = 0; y < h; y += 64) {
        c.fillRect(20, y + 28, 4, 4);
        c.fillRect(w - 24, y + 28, 4, 4);
      }
    } else if (theme.id === 'jade') {
      // 冰面/雪砖：横向冰砖缝 + 冰蓝晶纹 + 霜面高光
      for (let row = 0; row < 8; row += 1) {
        const y = row * 64;
        c.fillStyle = row % 2 === 0 ? roadAlt : roadLight;
        c.globalAlpha = 0.3;
        c.fillRect(18, y, w - 36, 64);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 2);
        const off = row % 2 === 0 ? 18 : 50;
        for (let x = 18 + off; x < w - 18; x += 64) c.fillRect(x, y, 2, 64);
      }
      // 冰蓝晶纹（斜向细线）
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 6;
      c.globalAlpha = 0.55;
      c.lineWidth = 2;
      for (const [cx, cy] of [[60, 120], [190, 220], [76, 330], [204, 430]] as const) {
        c.beginPath();
        c.moveTo(cx - 16, cy + 12);
        c.lineTo(cx, cy - 10);
        c.lineTo(cx + 16, cy + 8);
        c.stroke();
      }
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.fillRect(24, 0, 2, h);
      c.fillRect(w - 26, 0, 2, h);
    } else {
      // temple：白石/大理石 + 金色嵌线 + 云纹
      for (let row = 0; row < 8; row += 1) {
        const y = row * 64;
        c.fillStyle = row % 2 === 0 ? roadAlt : roadLight;
        c.globalAlpha = 0.36;
        c.fillRect(18, y, w - 36, 64);
        c.globalAlpha = 1;
        c.fillStyle = seam;
        c.fillRect(18, y, w - 36, 2);
        const off = row % 2 === 0 ? 24 : 56;
        for (let x = 18 + off; x < w - 18; x += 64) c.fillRect(x, y, 2, 64);
      }
      // 大理石浅蓝纹 + 云纹
      c.strokeStyle = 'rgba(160,190,235,0.45)';
      c.lineWidth = 2;
      for (const [cy, ph] of [[150, 0], [278, 1.6], [406, 3.1]] as const) {
        c.beginPath();
        for (let x = 24; x <= w - 24; x += 12) {
          const yy = cy + Math.sin(x * 0.045 + ph) * 9;
          if (x === 24) c.moveTo(x, yy);
          else c.lineTo(x, yy);
        }
        c.stroke();
      }
      c.fillStyle = inlay;
      c.fillRect(36, 0, 3, h);
      c.fillRect(w - 39, 0, 3, h);
      for (let y = 0; y < h; y += 128) c.fillRect(18, y + 30, w - 36, 2);
    }

    // 内缘高光
    c.fillStyle = 'rgba(255,255,255,0.62)';
    c.fillRect(18, 0, 3, h);
    c.fillRect(w - 21, 0, 3, h);

    // ---- 车道虚线：每 128px 一段，512 正好 4 段，首尾无缝 ----
    for (const x of [93, 163]) {
      for (let y = 0; y < h; y += 128) {
        c.save();
        c.globalAlpha = 0.95;
        c.fillStyle = laneLine;
        c.shadowColor = laneLine;
        c.shadowBlur = 6;
        c.fillRect(x - 2.5, y, 5, 78);
        c.restore();
        c.globalAlpha = 0.72;
        c.fillStyle = '#fffdf7';
        c.fillRect(x - 0.8, y + 4, 1.6, 70);
      }
    }
    c.globalAlpha = 1;

    // ---- 每条道上的硬朗双箭头，指向远方 ----
    c.strokeStyle = arrowColor;
    c.lineWidth = 8;
    c.lineCap = 'butt';
    c.lineJoin = 'miter';
    for (const x of [58, 128, 198]) {
      for (const y of [120, 376]) {
        c.save();
        c.globalAlpha = 0.88;
        c.shadowColor = arrowColor;
        c.shadowBlur = 5;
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

    // ---- 硬朗菱形/箭头/铆钉刻痕路徽（每 512px 一组，垂直无缝） ----
    const drawRoadStar = (x: number, y: number, r: number, color: string, alpha: number): void => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.shadowColor = color;
      c.shadowBlur = r * 0.55;
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r * 0.66, y);
      c.lineTo(x, y + r);
      c.lineTo(x - r * 0.66, y);
      c.closePath();
      c.fill();
      c.restore();
      // 内切菱形刻痕
      c.save();
      c.globalAlpha = alpha * 0.85;
      c.fillStyle = 'rgba(12,16,24,0.55)';
      c.beginPath();
      c.moveTo(x, y - r * 0.5);
      c.lineTo(x + r * 0.34, y);
      c.lineTo(x, y + r * 0.5);
      c.lineTo(x - r * 0.34, y);
      c.closePath();
      c.fill();
      c.restore();
    };
    drawRoadStar(128, 248, 18, inlay, 0.95);
    drawRoadStar(128, 248, 8, '#ffffff', 0.95);
    drawRoadStar(58, 248, 9, accent, 0.86);
    drawRoadStar(198, 248, 9, accent2, 0.86);
    // 铆钉点
    c.fillStyle = inlay;
    for (let y = 24; y < h; y += 64) {
      for (const x of [58, 128, 198]) {
        c.globalAlpha = 0.5;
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
    c.fillStyle = 'rgba(255,255,255,0.58)';
    c.fillRect(9, 0, 2, h);
    c.fillRect(w - 11, 0, 2, h);
    c.restore();
  }

  /** 6 个群系程序化地面纹理（256 可平铺，随赛道滚动） */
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

    const shade = (hex: number, target: number, t: number): string => hexColor(mixColor(hex, target, t));
    const base = hexColor(theme.ground);
    const light = shade(theme.ground, 0xffffff, 0.2);
    const dark = shade(theme.ground, 0x000000, 0.26);
    const accent = hexColor(theme.accent);
    const accent2 = hexColor(theme.accent2);
    const spark = theme.id === 'crimson' || theme.id === 'midnight' ? accent2 : '#ffffff';

    c.fillStyle = base;
    c.fillRect(0, 0, w, h);

    if (theme.id === 'skyport') {
      // 深青海水波纹 + 浮冰
      for (let i = 0; i < 8; i += 1) {
        const cx = 34 + ((i * 61 + 17) % 188);
        const cy = 32 + ((i * 47 + 23) % 192);
        c.globalAlpha = 0.3;
        c.fillStyle = i % 2 === 0 ? light : dark;
        c.beginPath();
        c.ellipse(cx, cy, 24 + (i % 3) * 6, 9 + (i % 2) * 3, 0.1 * (i % 4), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      for (let row = 0; row < 8; row += 1) {
        const baseY = 16 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        for (const [stroke, lw, off, alpha] of [
          [dark, 3, 6, 0.5],
          ['#dff7ff', 2, 0, 0.55],
          [accent, 1.6, 3, 0.36],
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
      // 浮冰碎片
      for (let i = 0; i < 5; i += 1) {
        const ix = 38 + ((i * 53 + 21) % 176);
        const iy = 40 + ((i * 67 + 31) % 176);
        const ir = 9 + (i % 2) * 4;
        c.save();
        c.globalAlpha = 0.62;
        c.fillStyle = '#dff7ff';
        c.beginPath();
        c.moveTo(ix - ir, iy);
        c.lineTo(ix - ir * 0.3, iy - ir * 0.7);
        c.lineTo(ix + ir * 0.8, iy - ir * 0.2);
        c.lineTo(ix + ir * 0.4, iy + ir * 0.6);
        c.lineTo(ix - ir * 0.5, iy + ir * 0.5);
        c.closePath();
        c.fill();
        c.restore();
      }
    } else if (theme.id === 'sunset') {
      // 沙丘波纹 + 碎石台地
      for (let row = 0; row < 8; row += 1) {
        const baseY = 16 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        for (const [stroke, lw, off, alpha] of [
          [dark, 3, 5, 0.42],
          [light, 2.4, 0, 0.5],
          [accent2, 1.4, 2, 0.32],
        ] as const) {
          c.save();
          c.globalAlpha = alpha;
          c.strokeStyle = stroke;
          c.lineWidth = lw;
          c.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + off + Math.sin((x / w) * Math.PI * 6 + phase) * 5;
            if (x === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
          c.restore();
        }
      }
      // 碎石/岩块
      for (let i = 0; i < 10; i += 1) {
        const px = 26 + ((i * 59 + 13) % 204);
        const py = 26 + ((i * 43 + 19) % 204);
        const pr = 4 + (i % 3) * 2;
        c.save();
        c.globalAlpha = 0.55;
        c.fillStyle = i % 2 === 0 ? dark : light;
        c.beginPath();
        c.moveTo(px - pr, py + pr * 0.4);
        c.lineTo(px - pr * 0.2, py - pr * 0.7);
        c.lineTo(px + pr, py - pr * 0.1);
        c.lineTo(px + pr * 0.4, py + pr * 0.7);
        c.closePath();
        c.fill();
        c.restore();
      }
    } else if (theme.id === 'crimson') {
      // 暗红熔岩/裂纹（大面积暗底，细橙红裂纹）
      for (let i = 0; i < 7; i += 1) {
        const cx = 34 + ((i * 61 + 17) % 188);
        const cy = 34 + ((i * 47 + 29) % 188);
        c.globalAlpha = 0.42;
        c.fillStyle = i % 2 === 0 ? dark : light;
        c.beginPath();
        c.ellipse(cx, cy, 26 + (i % 3) * 8, 12 + (i % 2) * 4, 0.4 * (i % 4), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // 玄武岩裂隙
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 7;
      c.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const sx = 20 + ((i * 53 + 11) % 170);
        const sy = 22 + ((i * 71 + 23) % 170);
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + 20, sy + 10);
        c.lineTo(sx + 34, sy + 4);
        c.lineTo(sx + 52, sy + 16);
        c.stroke();
      }
      c.restore();
      // 熔岩暗红脉纹
      c.strokeStyle = 'rgba(255,106,46,0.28)';
      c.lineWidth = 4;
      for (let i = 0; i < 4; i += 1) {
        const y = 30 + i * 62;
        c.beginPath();
        for (let x = 0; x <= w; x += 10) {
          const yy = y + Math.sin(x * 0.05 + i * 1.7) * 8;
          if (x === 0) c.moveTo(x, yy);
          else c.lineTo(x, yy);
        }
        c.stroke();
      }
    } else if (theme.id === 'midnight') {
      // 暗紫深渊/薄雾 + 微光符文点
      for (let i = 0; i < 7; i += 1) {
        const cx = 34 + ((i * 61 + 17) % 188);
        const cy = 34 + ((i * 47 + 29) % 188);
        c.globalAlpha = 0.34;
        c.fillStyle = i % 2 === 0 ? light : dark;
        c.beginPath();
        c.ellipse(cx, cy, 28 + (i % 3) * 8, 10 + (i % 2) * 3, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // 薄雾带
      for (const [my, alpha] of [[58, 0.2], [138, 0.26], [214, 0.18]] as const) {
        c.save();
        c.globalAlpha = alpha;
        c.fillStyle = accent;
        c.beginPath();
        c.ellipse(128, my, 120, 12, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // 符文微光点
      for (let i = 0; i < 12; i += 1) {
        const px = 22 + ((i * 71 + 19) % 212);
        const py = 22 + ((i * 37 + 13) % 212);
        c.save();
        c.globalAlpha = 0.5;
        c.fillStyle = i % 3 === 0 ? accent2 : accent;
        c.beginPath();
        c.arc(px, py, 1.6 + (i % 2) * 0.8, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    } else if (theme.id === 'jade') {
      // 雪原/冰裂
      for (let i = 0; i < 8; i += 1) {
        const cx = 34 + ((i * 61 + 17) % 188);
        const cy = 32 + ((i * 47 + 23) % 192);
        c.globalAlpha = 0.42;
        c.fillStyle = i % 2 === 0 ? light : dark;
        c.beginPath();
        c.ellipse(cx, cy, 26 + (i % 3) * 7, 10 + (i % 2) * 4, 0.2 * (i % 4), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // 雪纹
      for (let row = 0; row < 8; row += 1) {
        const baseY = 16 + row * 32;
        const phase = (row % 4) * (Math.PI / 2);
        c.save();
        c.globalAlpha = 0.5;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2;
        c.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = baseY + Math.sin((x / w) * Math.PI * 6 + phase) * 4;
          if (x === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        c.restore();
      }
      // 冰裂
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 6;
      c.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const sx = 20 + ((i * 53 + 11) % 170);
        const sy = 22 + ((i * 71 + 23) % 170);
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + 16, sy + 12);
        c.lineTo(sx + 28, sy + 6);
        c.lineTo(sx + 42, sy + 18);
        c.stroke();
      }
      c.restore();
    } else {
      // temple：云海/浅蓝天空 + 云纹
      for (let i = 0; i < 9; i += 1) {
        const cx = 32 + ((i * 61 + 17) % 192);
        const cy = 32 + ((i * 47 + 23) % 192);
        c.save();
        c.globalAlpha = 0.5;
        c.fillStyle = i % 2 === 0 ? '#ffffff' : light;
        c.beginPath();
        c.ellipse(cx, cy, 24 + (i % 3) * 7, 10 + (i % 2) * 4, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // 云卷纹（周期曲线）
      for (let row = 0; row < 6; row += 1) {
        const baseY = 20 + row * 44;
        const phase = (row % 3) * (Math.PI * 2 / 3);
        c.save();
        c.globalAlpha = 0.42;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = baseY + Math.sin((x / w) * Math.PI * 4 + phase) * 7;
          if (x === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        c.restore();
      }
      // 金色云隙光点
      for (let i = 0; i < 8; i += 1) {
        const px = 24 + ((i * 67 + 19) % 208);
        const py = 24 + ((i * 41 + 11) % 208);
        c.save();
        c.globalAlpha = 0.55;
        c.fillStyle = accent2;
        c.beginPath();
        c.arc(px, py, 2, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    // 细碎反光点（按群系配色）
    for (let i = 0; i < 22; i += 1) {
      const x = 16 + ((i * 73 + 19) % 224);
      const y = 16 + ((i * 41 + 9) % 224);
      const r = 1 + (i % 3) * 0.5;
      c.save();
      c.globalAlpha = 0.55;
      c.fillStyle = i % 4 === 0 ? accent2 : spark;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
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

        const isLaunch = slot.variant === 'launch';
        slot.springGroup.visible = !isLaunch;
        slot.launchGroup.visible = isLaunch;
        if (isLaunch) {
          // 蓝色箭头发射台：贴地脉冲 + 向前光晕扩散，不压缩
          slot.padTop.position.y = 0;
          slot.padTop.scale.set(1, 1, 1);
          if (slot.launchPulse > 0) {
            slot.launchPulse = Math.max(0, slot.launchPulse - dt / 0.55);
          }
          const idle = 0.5 + 0.5 * Math.sin(time * 6.2 + jump.id * 0.7);
          const p = slot.launchPulse;
          slot.launchPad.scale.set(1 + 0.02 * idle + 0.1 * p, 1, 1 + 0.035 * idle + 0.16 * p);
          slot.launchPad.position.y = 0.012 * idle + 0.05 * p;
          const gs = 1.04 + 0.12 * idle + 0.85 * p;
          slot.launchGlow.scale.set(gs, 1, gs);
          slot.launchGlow.position.z = -0.22 * p;
        } else {
          slot.launchPulse = 0;
          slot.launchPad.position.y = 0;
          slot.launchPad.scale.set(1, 1, 1);
          slot.launchGlow.scale.set(1.04, 1, 1.04);
          slot.launchGlow.position.z = 0;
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
        this.spawnRing(0, 0.12, z + 1.2, PRISM.ember, 0.8, 3.4 + charge * 1.8, 0.3);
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
      // 弹跳飞行：spring 弹簧弧线（11m / 3.3m）、launch 发射弧线（19m / 3.8m），全程无平台
      const t = clamp(1 - this.jumpTimer / Math.max(0.01, this.jumpDuration), 0, 1);
      const jumpH = jumpHeightFor(this.jumpVariant);
      const height = jumpHeightAt(t, jumpH);
      const hNorm = clamp(height / Math.max(0.01, jumpH), 0, 1);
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

      // 飞行速度线：角色身后/两侧的短寿命青白粒子（launch 更密更长）
      const isLaunchFlight = this.jumpVariant === 'launch';
      this.jumpTrailTimer -= dt;
      const trailStep = isLaunchFlight ? 0.028 : 0.045;
      while (this.jumpTrailTimer <= 0) {
        this.jumpTrailTimer += trailStep;
        const lines = isLaunchFlight
          ? Math.random() < 0.7
            ? 3
            : 2
          : Math.random() < 0.55
            ? 2
            : 1;
        for (let n = 0; n < lines; n += 1) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.emitParticle(
            this.playerX + side * (0.35 + Math.random() * 0.45),
            height + 0.5 + Math.random() * 0.7,
            0.4 + Math.random() * 0.4,
            side * (0.4 + Math.random() * 0.8),
            (Math.random() - 0.5) * 0.6,
            5.5 + Math.random() * 3.5,
            (isLaunchFlight ? 0.26 : 0.2) + Math.random() * 0.12,
            (isLaunchFlight ? 0.15 : 0.12) + Math.random() * 0.08,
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
