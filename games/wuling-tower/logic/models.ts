/**
 * 程序化几何造型：8 名英雄、10 种怪物（含 4 个 BOSS）。
 * 零外部资源；每位英雄有独立的剪影（体型 / 头饰 / 手持武器 / 配色）。
 * 怪物用「零件表 → 合并成 2 个网格（实色 + 自发光）」的方式构建：
 * 单只怪只有 2 次 draw call，才能在几十只同屏时仍保持细节与帧率。
 * 零件定位全部相对头部 / 躯干球体推导，眼睛嵌在头部表面，避免浮空与穿模。
 * 共享几何与材质由 Battlefield 统一登记释放。
 */
import * as THREE from 'three';
import type { HeroDef } from '../data/heroes';
import type { MonsterDef } from '../data/monsters';

export interface Registry {
  track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T;
}

/** 把几何体 / 材质登记进来，dispose 时统一释放 */
export class DisposableRegistry implements Registry {
  private readonly items: { dispose(): void }[] = [];

  track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T {
    this.items.push(item);
    return item;
  }

  dispose(): void {
    for (const item of this.items) item.dispose();
    this.items.length = 0;
  }
}

// ---------- 小工具 ----------

function stdMat(
  registry: Registry,
  color: number,
  opts: { emissive?: number; intensity?: number; roughness?: number; metalness?: number } = {},
): THREE.MeshStandardMaterial {
  return registry.track(
    new THREE.MeshStandardMaterial({
      color,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.intensity ?? 0,
      roughness: opts.roughness ?? 0.5,
      metalness: opts.metalness ?? 0.1,
    }),
  );
}

function mesh(
  registry: Registry,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(registry.track(geo), mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  return m;
}

function ringOf(
  build: (index: number, count: number) => THREE.Object3D,
  count: number,
  radius: number,
  y: number,
): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const item = build(i, count);
    item.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    group.add(item);
  }
  return group;
}

const GOLD = 0xffc85a;
const SKIN = 0xffe3c2;
const EYE_DARK = 0x241a12;

/** 英雄的小脸：两只深色眼珠贴在头部正面（headY 为头心高度） */
function heroEyes(group: THREE.Group, registry: Registry, headY: number, z = 0.135): void {
  const mat = stdMat(registry, EYE_DARK, { roughness: 0.3 });
  const geo = new THREE.SphereGeometry(0.026, 6, 5);
  const left = mesh(registry, geo, mat, [-0.05, headY + 0.02, z]);
  left.castShadow = false;
  const right = mesh(registry, geo, mat, [0.05, headY + 0.02, z]);
  right.castShadow = false;
  group.add(left, right);
}

// ---------- 英雄 ----------

/** 英雄造型：底座 + 独立剪影（体型 / 头饰 / 武器按英雄定制） */
export function buildHero(def: HeroDef, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(def.color).getHex();
  const dark = new THREE.Color(def.color).multiplyScalar(0.4).getHex();
  const bodyMat = stdMat(registry, color, { emissive: color, intensity: 0.22, roughness: 0.45 });
  const darkMat = stdMat(registry, dark, { roughness: 0.6 });
  const glowMat = stdMat(registry, color, { emissive: color, intensity: 0.9, roughness: 0.3 });
  const goldMat = stdMat(registry, GOLD, { emissive: GOLD, intensity: 0.35, metalness: 0.4, roughness: 0.35 });

  // 底座：圆盘 + 发光环
  group.add(
    mesh(registry, new THREE.CylinderGeometry(0.42, 0.5, 0.12, 18), stdMat(registry, 0x1c2434, { roughness: 0.8 }), [
      0,
      0.06,
      0,
    ]),
  );
  group.add(
    mesh(registry, new THREE.TorusGeometry(0.44, 0.025, 6, 24), glowMat, [0, 0.12, 0], [Math.PI / 2, 0, 0]),
  );

  const headGeo = () => new THREE.SphereGeometry(0.15, 12, 10);
  const headMat = stdMat(registry, SKIN, { roughness: 0.6 });

  switch (def.id) {
    // 灼灼：尖顶法师帽 + 火焰法杖
    case 'zhuozhuo': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.26, 0.55, 10), bodyMat, [0, 0.42, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.TorusGeometry(0.17, 0.035, 6, 14), darkMat, [0, 0.85, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.16, 0.34, 10), darkMat, [0.02, 1.02, 0], [0.12, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6),
        stdMat(registry, 0x6a3a22, { roughness: 0.7 }),
        [0.3, 0.58, 0.1],
        [0.1, 0, -0.08],
      );
      staff.name = 'weapon';
      group.add(staff);
      group.add(mesh(registry, new THREE.ConeGeometry(0.1, 0.24, 8), glowMat, [0.27, 1.0, 0.08]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [-0.22, 0.55, 0.14]));
      break;
    }

    // 鸣雷：高瘦猎手 + 角盔 + 手弩
    case 'minlei': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.19, 0.36, 4, 12), bodyMat, [0, 0.52, 0]);
      body.scale.set(1, 1.12, 0.85);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.92, 0]));
      heroEyes(group, registry, 0.92);
      group.add(mesh(registry, new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.94, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [-0.16, 1.04, 0], [0, 0, 0.9]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [0.16, 1.04, 0], [0, 0, -0.9]));
      // 手弩：托身 + 弓臂
      const crossbow = mesh(registry, new THREE.BoxGeometry(0.07, 0.07, 0.4), darkMat, [0.24, 0.62, 0.16]);
      crossbow.name = 'weapon';
      group.add(crossbow);
      group.add(mesh(registry, new THREE.CylinderGeometry(0.024, 0.024, 0.4, 6), goldMat, [0.24, 0.62, 0.36], [0, 0, Math.PI / 2]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [0.24, 0.62, 0.38]));
      break;
    }

    // 蔓蔓：圆润德鲁伊 + 花冠叶裙，手持光叶
    case 'manman': {
      const body = mesh(registry, new THREE.SphereGeometry(0.25, 12, 10), bodyMat, [0, 0.5, 0]);
      body.scale.set(1, 0.95, 0.9);
      group.add(body);
      group.add(mesh(registry, new THREE.TorusGeometry(0.26, 0.07, 6, 14), darkMat, [0, 0.34, 0], [Math.PI / 2 - 0.35, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.84, 0]));
      heroEyes(group, registry, 0.84);
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), goldMat, [0, 1.02, 0]));
      group.add(
        ringOf(
          () => mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), bodyMat, [0, 0, 0]),
          5,
          0.1,
          1.02,
        ),
      );
      const leaf = mesh(registry, new THREE.OctahedronGeometry(0.09), glowMat, [0.28, 0.58, 0.16]);
      leaf.name = 'orb';
      group.add(leaf);
      group.add(
        mesh(registry, new THREE.ConeGeometry(0.05, 0.16, 5), darkMat, [-0.13, 1.0, 0], [0, 0, 1.1]),
      );
      break;
    }

    // 阿凛：兜帽冰法 + 冰晶法杖
    case 'alin': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.23, 0.5, 10), bodyMat, [0, 0.42, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.ConeGeometry(0.17, 0.3, 9), darkMat, [0, 0.95, -0.03], [-0.25, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.032, 0.032, 0.8, 6),
        stdMat(registry, 0x2a4a66, { roughness: 0.6 }),
        [0.29, 0.56, 0.1],
        [0.08, 0, -0.06],
      );
      staff.name = 'weapon';
      group.add(staff);
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.12), glowMat, [0.26, 0.98, 0.08]));
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.06), glowMat, [0.42, 0.86, 0.06]));
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.05), glowMat, [0.12, 0.92, 0.1]));
      break;
    }

    // 晞晞：白袍圣辉 + 头顶光环 + 掌心光球
    case 'xixi': {
      const robeMat = stdMat(registry, 0xf2ecff, { roughness: 0.55 });
      group.add(mesh(registry, new THREE.ConeGeometry(0.25, 0.54, 10), robeMat, [0, 0.43, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.18, 0.03, 6, 14), bodyMat, [0, 0.56, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.8, 0]));
      heroEyes(group, registry, 0.8);
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.026, 6, 16), goldMat, [0, 1.12, 0], [Math.PI / 2, 0, 0]));
      const orb = mesh(registry, new THREE.SphereGeometry(0.1, 10, 8), goldMat, [0, 0.62, 0.24]);
      orb.name = 'orb';
      group.add(orb);
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), robeMat, [-0.24, 0.66, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), robeMat, [0.24, 0.66, 0]));
      break;
    }

    // 轰隆：宽体重炮手 + 肩扛迫击炮 + 弹带
    case 'honglong': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.24, 0.3, 4, 12), bodyMat, [0, 0.5, 0]);
      body.scale.set(1.25, 1, 1.05);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.9, 0]));
      heroEyes(group, registry, 0.9);
      group.add(mesh(registry, new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.9, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.015, 0.015, 0.16, 5), goldMat, [0.1, 1.08, 0]));
      // 迫击炮管：斜扛在右肩
      const mortar = mesh(registry, new THREE.CylinderGeometry(0.13, 0.15, 0.52, 10), darkMat, [0.32, 0.74, -0.05], [-0.9, 0, 0]);
      mortar.name = 'weapon';
      group.add(mortar);
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.03, 6, 12), goldMat, [0.32, 0.94, -0.2], [-0.9 + Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), glowMat, [0.32, 0.56, 0.1]));
      // 胸前弹带
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.BoxGeometry(0.09, 0.07, 0.05), stdMat(registry, 0x3a3226, { roughness: 0.8 }), [-0.12 + i * 0.12, 0.44 - i * 0.05, 0.24]));
      }
      break;
    }

    // 小棘：毒刺猎手 + 背刺 + 尾刺
    case 'xiaoji': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.19, 0.34, 4, 12), bodyMat, [0, 0.5, 0]);
      body.scale.set(0.9, 1.05, 0.9);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.88, 0]));
      heroEyes(group, registry, 0.88);
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.ConeGeometry(0.06, 0.2, 5), darkMat, [0, 0.62 + i * 0.14, -0.2 + i * 0.03], [-0.5, 0, 0]));
      }
      const tail = mesh(registry, new THREE.ConeGeometry(0.05, 0.3, 6), darkMat, [0, 0.42, -0.3], [1.1, 0, 0]);
      tail.name = 'tail';
      group.add(tail);
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), glowMat, [0, 0.3, -0.42]));
      break;
    }

    // 奇奇：双触角电球使 + 掌心电球
    case 'qiqi': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.22, 0.46, 10), bodyMat, [0, 0.4, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.15, 0.03, 6, 14), darkMat, [0, 0.52, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [-0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [-0.08, 1.15, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [0.08, 1.15, 0]));
      const orbL = mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [-0.26, 0.6, 0.14]);
      orbL.name = 'orb';
      const orbR = mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [0.26, 0.6, 0.14]);
      orbR.name = 'orb';
      group.add(orbL, orbR);
      break;
    }

    default: {
      group.add(mesh(registry, new THREE.CapsuleGeometry(0.22, 0.34, 4, 10), bodyMat, [0, 0.45, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.82, 0]));
      heroEyes(group, registry, 0.82);
      break;
    }
  }

  // 记录可动件的基准变换，攻击动作结束后按它回位
  group.traverse((child) => {
    if (child.name === 'weapon' || child.name === 'tail' || child.name === 'orb') {
      child.userData.basePos = child.position.clone();
      child.userData.baseRot = child.rotation.clone();
      child.userData.baseScale = child.scale.clone();
    }
  });

  return group;
}

// ---------- 怪物（零件表 → 合并网格） ----------

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** true = 自发光层（眼睛 / 熔核 / 晶体），用无光照材质 */
  glow?: boolean;
}

function concatGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let offset = 0;
  for (const g of geos) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, offset * 3);
    nor.set(g.attributes.normal.array as Float32Array, offset * 3);
    col.set(g.attributes.color.array as Float32Array, offset * 3);
    offset += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/** 零件表 → Group（1 个实色网格 + 1 个自发光网格） */
function bakeParts(parts: readonly Part[], registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

  for (const part of parts) {
    const src = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    euler.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0);
    quat.setFromEuler(euler);
    position.set(part.pos[0], part.pos[1], part.pos[2]);
    scale.set(part.scale?.[0] ?? 1, part.scale?.[1] ?? 1, part.scale?.[2] ?? 1);
    matrix.compose(position, quat, scale);
    src.applyMatrix4(matrix);
    const n = src.attributes.position.count;
    color.set(part.color);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    src.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (part.glow ? glow : solid).push(src);
    part.geo.dispose();
  }

  if (solid.length > 0) {
    const body = new THREE.Mesh(
      concatGeos(solid),
      registry.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 })),
    );
    body.castShadow = true;
    group.add(body);
  }
  if (glow.length > 0) {
    const lit = new THREE.Mesh(
      concatGeos(glow),
      registry.track(new THREE.MeshBasicMaterial({ vertexColors: true })),
    );
    group.add(lit);
  }
  return group;
}

/** 双眼：嵌在头球表面（head 为球心，r 为半径，spread 为左右偏移） */
function monsterEyes(
  parts: Part[],
  head: [number, number, number],
  r: number,
  spread: number,
  pupil = true,
): void {
  const eyeColor = 0xffe14a;
  for (const side of [-1, 1]) {
    const x = head[0] + side * spread;
    const y = head[1] + r * 0.12;
    const z = head[2] + r * 0.9;
    parts.push({ geo: new THREE.SphereGeometry(r * 0.26, 7, 6), color: eyeColor, pos: [x, y, z], glow: true });
    if (pupil) {
      parts.push({
        geo: new THREE.SphereGeometry(r * 0.12, 6, 5),
        color: 0x1a1208,
        pos: [x, y, z + r * 0.14],
        glow: true,
      });
    }
  }
}

/** 怪物造型：按行为拼装，零件不互相穿插；两色（主体 + 暗部）+ 自发光点缀 */
export function buildMonster(def: MonsterDef, registry: Registry): THREE.Group {
  const s = def.size;
  const base = new THREE.Color(def.color);
  const main = base.getHex();
  const dark = base.clone().multiplyScalar(0.55).getHex();
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.35).getHex();
  const parts: Part[] = [];

  switch (def.behavior) {
    // 冲锋崽：四足冲撞兽，低头撞角 + 背脊尖刺
    case 'rusher': {
      parts.push({ geo: new THREE.CapsuleGeometry(s * 0.4, s * 0.85, 4, 10), color: main, pos: [0, s * 0.55, 0], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.27, 10, 8), color: dark, pos: [0, s * 0.42, 0.1], scale: [1, 0.7, 1.1] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push({
            geo: new THREE.CylinderGeometry(s * 0.09, s * 0.11, s * 0.32, 6),
            color: dark,
            pos: [sx * s * 0.3, s * 0.2, sz * s * 0.35],
          });
        }
      }
      // 背脊尖刺：俯视角也能看出「兽」的轮廓
      for (let i = 0; i < 3; i += 1) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.1, s * 0.32, 5),
          color: light,
          pos: [0, s * 0.88 - i * s * 0.03, -s * 0.25 + i * s * 0.24],
          rot: [-0.25, 0, 0],
        });
      }
      // 头：浅色 + 大眼，低垂前伸
      parts.push({ geo: new THREE.SphereGeometry(s * 0.44, 12, 9), color: light, pos: [0, s * 0.66, s * 0.62] });
      parts.push({ geo: new THREE.BoxGeometry(s * 0.3, s * 0.22, s * 0.26), color: dark, pos: [0, s * 0.5, s * 0.98] });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.11, s * 0.5, 6),
          color: 0xfff0d0,
          pos: [side * s * 0.22, s * 0.88, s * 0.7],
          rot: [-0.6, 0, side * 0.3],
        });
      }
      parts.push({ geo: new THREE.ConeGeometry(s * 0.09, s * 0.3, 6), color: dark, pos: [0, s * 0.7, -s * 0.55], rot: [2.2, 0, 0] });
      monsterEyes(parts, [0, s * 0.66, s * 0.62], s * 0.44, s * 0.18);
      break;
    }

    // 藤甲兵：龟甲 + 甲刺 + 短足，缓慢推进
    case 'vinery': {
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.85, 12, 9),
        color: main,
        pos: [0, s * 0.62, 0],
        scale: [1, 0.62, 1.15],
      });
      parts.push({ geo: new THREE.CylinderGeometry(s * 0.62, s * 0.58, s * 0.18, 12), color: dark, pos: [0, s * 0.26, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push({
            geo: new THREE.BoxGeometry(s * 0.2, s * 0.22, s * 0.26),
            color: dark,
            pos: [sx * s * 0.45, s * 0.12, sz * s * 0.5],
          });
        }
      }
      parts.push({ geo: new THREE.SphereGeometry(s * 0.28, 10, 8), color: light, pos: [0, s * 0.5, s * 0.85] });
      // 甲壳脊线：俯视可辨的横向棱
      for (let i = 0; i < 3; i += 1) {
        parts.push({
          geo: new THREE.BoxGeometry(s * (1.2 - i * 0.16), s * 0.1, s * 0.16),
          color: dark,
          pos: [0, s * 0.98 - i * s * 0.05, -s * 0.35 + i * s * 0.35],
        });
      }
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2 + 0.55;
        const px = Math.cos(angle) * s * 0.4;
        const pz = Math.sin(angle) * s * 0.5;
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.13, s * 0.42, 5),
          color: light,
          pos: [px, s * 0.98, pz],
          rot: [Math.sin(angle) * 0.35, 0, -Math.cos(angle) * 0.35],
        });
      }
      monsterEyes(parts, [0, s * 0.5, s * 0.85], s * 0.28, s * 0.1);
      break;
    }

    // 潮涌虫：鼓胀甲虫，成群蠕动
    case 'swarm': {
      parts.push({ geo: new THREE.SphereGeometry(s, 10, 8), color: main, pos: [0, s * 0.72, 0], scale: [1, 0.82, 1.08] });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.62, 9, 7),
          color: dark,
          pos: [side * s * 0.42, s * 1.0, -s * 0.15],
          scale: [0.55, 0.4, 0.95],
        });
        // 鞘翅亮斑
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.16, 7, 6),
          color: light,
          pos: [side * s * 0.4, s * 1.18, -s * 0.1],
          scale: [1, 0.4, 1.4],
        });
      }
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.CylinderGeometry(s * 0.03, s * 0.03, s * 0.55, 4),
          color: dark,
          pos: [side * s * 0.22, s * 1.5, s * 0.15],
          rot: [0.35, 0, side * -0.5],
        });
        parts.push({ geo: new THREE.SphereGeometry(s * 0.06, 6, 5), color: light, pos: [side * s * 0.36, s * 1.76, s * 0.26] });
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push({
            geo: new THREE.CylinderGeometry(s * 0.05, s * 0.05, s * 0.4, 4),
            color: dark,
            pos: [sx * s * 0.65, s * 0.45, sz * s * 0.3],
            rot: [0, 0, sx * 0.8],
          });
        }
      }
      monsterEyes(parts, [0, s * 0.75, s * 0.72], s * 0.34, s * 0.14);
      break;
    }

    // 自爆菇：斑点蘑菇，鼓包定时自爆
    case 'bomber': {
      parts.push({ geo: new THREE.CylinderGeometry(s * 0.3, s * 0.42, s * 0.7, 10), color: light, pos: [0, s * 0.35, 0] });
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        color: main,
        pos: [0, s * 0.7, 0],
      });
      // 伞面斑点：沿球面角度分布，微微嵌入表面
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const tilt = 0.62;
        const horiz = Math.sin(tilt) * s * 0.95 * 0.96;
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.15, 7, 6),
          color: 0xf0e2ff,
          pos: [Math.cos(angle) * horiz, s * 0.7 + Math.cos(tilt) * s * 0.91, Math.sin(angle) * horiz],
          scale: [1, 0.55, 1],
        });
      }
      for (const side of [-1, 1]) {
        parts.push({ geo: new THREE.SphereGeometry(s * 0.14, 7, 6), color: dark, pos: [side * s * 0.26, s * 0.08, s * 0.1] });
      }
      monsterEyes(parts, [0, s * 0.48, s * 0.02], s * 0.42, s * 0.15);
      break;
    }

    // 浮翼妖：蝙蝠形，扑翼滑翔
    case 'flyer': {
      parts.push({ geo: new THREE.SphereGeometry(s * 0.6, 10, 8), color: main, pos: [0, 0, 0], scale: [0.8, 0.72, 1.2] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.34, 10, 8), color: light, pos: [0, s * 0.16, s * 0.55] });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.5, s * 1.5, 4),
          color: dark,
          pos: [side * s * 0.95, s * 0.3, -s * 0.1],
          rot: [0, 0, side * 1.75],
          scale: [1, 1, 0.22],
        });
      }
      parts.push({ geo: new THREE.ConeGeometry(s * 0.18, s * 0.8, 5), color: dark, pos: [0, 0, -s * 1.05], rot: [1.9, 0, 0] });
      monsterEyes(parts, [0, s * 0.16, s * 0.55], s * 0.34, s * 0.12);
      break;
    }

    // 咒术师：长袍 + 兜帽 + 法杖咒球，中场驻停施咒
    case 'caster': {
      parts.push({ geo: new THREE.ConeGeometry(s * 0.75, s * 1.7, 10), color: main, pos: [0, s * 0.85, 0] });
      parts.push({ geo: new THREE.ConeGeometry(s * 0.42, s * 0.62, 8), color: dark, pos: [0, s * 1.5, s * 0.02] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.2, 9, 7), color: 0x1a1424, pos: [0, s * 1.3, s * 0.14] });
      monsterEyes(parts, [0, s * 1.3, s * 0.16], s * 0.2, s * 0.08, false);
      parts.push({ geo: new THREE.CylinderGeometry(s * 0.05, s * 0.05, s * 1.75, 6), color: dark, pos: [s * 0.72, s * 0.95, s * 0.1] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.17, 8, 6), color: 0xffc85a, pos: [s * 0.72, s * 1.92, s * 0.1], glow: true });
      parts.push({ geo: new THREE.CylinderGeometry(s * 0.07, s * 0.09, s * 0.5, 6), color: main, pos: [s * 0.52, s * 1.05, s * 0.1], rot: [0, 0, -0.9] });
      break;
    }

    // 腐岩巨像：岩块巨躯 + 肩岩 + 双角 + 巨拳
    case 'bossStomp': {
      parts.push({ geo: new THREE.BoxGeometry(s * 1.5, s * 1.4, s * 1.2), color: main, pos: [0, s * 0.8, 0] });
      parts.push({ geo: new THREE.BoxGeometry(s * 0.9, s * 0.7, s * 0.9), color: dark, pos: [0, s * 1.85, s * 0.1] });
      parts.push({ geo: new THREE.BoxGeometry(s * 0.72, s * 0.2, s * 0.4), color: 0x6a4226, pos: [0, s * 1.62, s * 0.5] });
      for (const side of [-1, 1]) {
        parts.push({ geo: new THREE.BoxGeometry(s * 0.4, s * 1.05, s * 0.4), color: main, pos: [side * s * 0.95, s * 0.85, 0] });
        parts.push({ geo: new THREE.DodecahedronGeometry(s * 0.34), color: dark, pos: [side * s * 0.95, s * 0.32, s * 0.1] });
        parts.push({ geo: new THREE.DodecahedronGeometry(s * 0.35), color: light, pos: [side * s * 0.88, s * 1.62, 0] });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.17, s * 0.55, 6),
          color: light,
          pos: [side * s * 0.28, s * 2.18, s * 0.1],
          rot: [0, 0, side * -0.28],
        });
      }
      for (let i = 0; i < 3; i += 1) {
        parts.push({
          geo: new THREE.BoxGeometry(s * 0.85 - i * s * 0.2, s * 0.13, s * 0.45),
          color: dark,
          pos: [0, s * 1.5 + i * s * 0.14, -s * 0.62],
        });
      }
      parts.push({ geo: new THREE.BoxGeometry(s * 0.34, s * 0.12, s * 0.3), color: 0x2a1a10, pos: [0, s * 1.72, s * 0.5] });
      monsterEyes(parts, [0, s * 1.85, s * 0.1], s * 0.45, s * 0.2);
      break;
    }

    // 深渊巨喙：巨鸟 + 发光口环 + 背鳍，召唤小怪
    case 'bossSummon': {
      parts.push({ geo: new THREE.SphereGeometry(s, 12, 9), color: main, pos: [0, s, 0], scale: [1.15, 1, 1.35] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.55, 11, 8), color: dark, pos: [0, s * 1.15, s * 0.85], scale: [1, 0.85, 1.1] });
      parts.push({ geo: new THREE.ConeGeometry(s * 0.38, s * 0.95, 7), color: light, pos: [0, s * 1.05, s * 1.42], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geo: new THREE.TorusGeometry(s * 0.4, s * 0.07, 6, 16), color: 0xffb45a, pos: [0, s * 1.1, s * 1.18], glow: true });
      parts.push({ geo: new THREE.ConeGeometry(s * 0.32, s * 1.1, 4), color: dark, pos: [0, s * 2.05, -s * 0.2] });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.32, s * 1.05, 4),
          color: dark,
          pos: [side * s * 1.12, s * 1.35, -s * 0.35],
          rot: [0, 0, side * -0.95],
          scale: [1, 1, 0.5],
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.2, s * 0.8, 5),
          color: main,
          pos: [side * s * 0.6, s * 0.12, -s * 0.3],
          rot: [0.2, 0, side * 0.3],
        });
      }
      monsterEyes(parts, [0, s * 1.15, s * 0.85], s * 0.55, s * 0.24);
      break;
    }

    // 霜蚀女皇：冰晶长裙 + 王冠 + 环绕浮冰，寒潮冰冻英雄
    case 'bossFrost': {
      parts.push({ geo: new THREE.ConeGeometry(s * 0.74, s * 1.7, 10), color: main, pos: [0, s * 0.85, 0] });
      parts.push({ geo: new THREE.ConeGeometry(s * 0.5, s * 0.9, 9), color: dark, pos: [0, s * 1.55, 0] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.34, 11, 8), color: light, pos: [0, s * 2.12, 0] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.16, 9, 7), color: 0xdff4ff, pos: [0, s * 2.12, s * 0.2] });
      // 三尖王冠
      parts.push({ geo: new THREE.ConeGeometry(s * 0.1, s * 0.42, 5), color: 0xeafcff, pos: [0, s * 2.44, 0], glow: true });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.08, s * 0.3, 5),
          color: 0xeafcff,
          pos: [side * s * 0.18, s * 2.34, 0],
          rot: [0, 0, side * -0.35],
          glow: true,
        });
        parts.push({ geo: new THREE.OctahedronGeometry(s * 0.26), color: light, pos: [side * s * 0.56, s * 1.78, 0] });
        parts.push({ geo: new THREE.OctahedronGeometry(s * 0.14), color: 0xeafcff, pos: [side * s * 1.02, s * 1.45, s * 0.15], glow: true });
      }
      // 浮冰：环绕半圈，不进入身体
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2 + 0.5;
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.13),
          color: 0xeafcff,
          pos: [Math.cos(angle) * s * 1.05, s * (0.9 + (i % 2) * 0.5), Math.sin(angle) * s * 1.05],
          rot: [i * 0.4, i * 0.6, 0],
          glow: true,
        });
      }
      monsterEyes(parts, [0, s * 2.12, s * 0.2], s * 0.3, s * 0.1, false);
      break;
    }

    // 熔核暴君：熔岩巨躯 + 胸口熔核 + 弯角，召陨石
    case 'bossMagma': {
      parts.push({ geo: new THREE.SphereGeometry(s * 0.85, 12, 10), color: main, pos: [0, s * 1.0, 0], scale: [1.22, 1.08, 1] });
      parts.push({ geo: new THREE.SphereGeometry(s * 0.42, 11, 8), color: dark, pos: [0, s * 2.02, s * 0.08] });
      // 胸口熔核 + 裂纹
      parts.push({ geo: new THREE.SphereGeometry(s * 0.3, 9, 7), color: 0xffb038, pos: [0, s * 1.1, s * 0.66], glow: true });
      parts.push({ geo: new THREE.BoxGeometry(s * 0.09, s * 0.5, s * 0.05), color: 0xff7a20, pos: [-s * 0.42, s * 1.32, s * 0.6], rot: [0, 0, 0.5], glow: true });
      parts.push({ geo: new THREE.BoxGeometry(s * 0.09, s * 0.5, s * 0.05), color: 0xff7a20, pos: [s * 0.42, s * 1.32, s * 0.6], rot: [0, 0, -0.5], glow: true });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.13, s * 0.7, 6),
          color: 0x3a2418,
          pos: [side * s * 0.28, s * 2.34, s * 0.05],
          rot: [0, 0, side * -0.5],
        });
        parts.push({ geo: new THREE.DodecahedronGeometry(s * 0.36), color: dark, pos: [side * s * 0.95, s * 1.42, 0] });
        parts.push({ geo: new THREE.BoxGeometry(s * 0.42, s * 1.05, s * 0.42), color: main, pos: [side * s * 1.0, s * 0.72, 0] });
        parts.push({ geo: new THREE.DodecahedronGeometry(s * 0.3), color: 0x2a1a12, pos: [side * s * 1.0, s * 0.16, s * 0.08] });
        // 背部熔刺
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.14, s * 0.5, 5),
          color: 0xff8a30,
          pos: [side * s * 0.35, s * 1.85, -s * 0.62],
          rot: [-0.5, 0, 0],
          glow: true,
        });
      }
      monsterEyes(parts, [0, s * 2.02, s * 0.08], s * 0.42, s * 0.18);
      break;
    }
  }

  return bakeParts(parts, registry);
}

/** 生命指示：怪物头顶的小血条用两个小平面表示，随血量缩放 */
export function buildHealthBar(registry: Registry): { root: THREE.Group; fill: THREE.Mesh } {
  const root = new THREE.Group();
  const bgMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  const bg = new THREE.Mesh(registry.track(new THREE.PlaneGeometry(1, 0.1)), bgMat);
  root.add(bg);
  const fillMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xff5d5d, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  const fill = new THREE.Mesh(registry.track(new THREE.PlaneGeometry(1, 0.08)), fillMat);
  fill.position.z = 0.01;
  root.add(fill);
  return { root, fill };
}
