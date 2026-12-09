/**
 * 程序化几何造型：8 名英雄、10 种怪物（含 4 个 BOSS）。
 * 零外部资源；每位英雄有独立的剪影（体型 / 头饰 / 手持武器 / 配色），
 * 每种怪物按行为拼装出可辨识的轮廓；BOSS 带王冠 / 角 / 背饰等大体量细节。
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

/** 花瓣 / 触手等环状排列的小件 */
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
      group.add(mesh(registry, new THREE.TorusGeometry(0.17, 0.035, 6, 14), darkMat, [0, 0.85, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.16, 0.34, 10), darkMat, [0.02, 1.02, 0], [0.12, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6),
        stdMat(registry, 0x6a3a22, { roughness: 0.7 }),
        [0.3, 0.58, 0.1],
        [0.1, 0, -0.08],
      );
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
      group.add(mesh(registry, new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.94, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [-0.16, 1.04, 0], [0, 0, 0.9]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [0.16, 1.04, 0], [0, 0, -0.9]));
      group.add(mesh(registry, new THREE.BoxGeometry(0.2, 0.04, 0.05), darkMat, [0, 0.9, 0.12]));
      // 手弩：托身 + 弓臂
      group.add(mesh(registry, new THREE.BoxGeometry(0.07, 0.07, 0.4), darkMat, [0.24, 0.62, 0.16]));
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
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), goldMat, [0, 1.02, 0]));
      group.add(
        ringOf(
          () => mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), bodyMat, [0, 0, 0]),
          5,
          0.1,
          1.02,
        ),
      );
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.09), glowMat, [0.28, 0.58, 0.16]));
      group.add(
        mesh(registry, new THREE.ConeGeometry(0.05, 0.16, 5), darkMat, [-0.13, 1.0, 0], [0, 0, 1.1]),
      );
      break;
    }

    // 阿凛：兜帽冰法 + 冰晶法杖
    case 'alin': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.23, 0.5, 10), bodyMat, [0, 0.42, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.17, 0.3, 9), darkMat, [0, 0.95, -0.03], [-0.25, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.032, 0.032, 0.8, 6),
        stdMat(registry, 0x2a4a66, { roughness: 0.6 }),
        [0.29, 0.56, 0.1],
        [0.08, 0, -0.06],
      );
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
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.026, 6, 16), goldMat, [0, 1.12, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.1, 10, 8), goldMat, [0, 0.62, 0.24]));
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
      group.add(mesh(registry, new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.9, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.015, 0.015, 0.16, 5), goldMat, [0.1, 1.08, 0]));
      // 迫击炮管：斜扛在右肩
      group.add(mesh(registry, new THREE.CylinderGeometry(0.13, 0.15, 0.52, 10), darkMat, [0.32, 0.74, -0.05], [-0.9, 0, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.03, 6, 12), goldMat, [0.32, 0.94, -0.2], [-0.9 + Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), glowMat, [0.32, 0.56, 0.1]));
      // 胸前弹带
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.BoxGeometry(0.09, 0.07, 0.05), stdMat(registry, 0x3a3226, { roughness: 0.8 }), [-0.12 + i * 0.12, 0.44 - i * 0.05, 0.24]));
      }
      break;
    }

    // 小棘：毒刺猎手 + 背刺 + 尾刺 + 面罩
    case 'xiaoji': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.19, 0.34, 4, 12), bodyMat, [0, 0.5, 0]);
      body.scale.set(0.9, 1.05, 0.9);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.88, 0]));
      group.add(mesh(registry, new THREE.BoxGeometry(0.22, 0.08, 0.05), darkMat, [0, 0.86, 0.13]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.035, 6, 5), glowMat, [-0.06, 0.88, 0.16]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.035, 6, 5), glowMat, [0.06, 0.88, 0.16]));
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.ConeGeometry(0.06, 0.2, 5), darkMat, [0, 0.62 + i * 0.14, -0.2 + i * 0.03], [-0.5, 0, 0]));
      }
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.3, 6), darkMat, [0, 0.42, -0.3], [1.1, 0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), glowMat, [0, 0.3, -0.42]));
      break;
    }

    // 奇奇：双触角电球使 + 掌心电球
    case 'qiqi': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.22, 0.46, 10), bodyMat, [0, 0.4, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.15, 0.03, 6, 14), darkMat, [0, 0.52, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [-0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [-0.08, 1.15, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [0.08, 1.15, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [-0.26, 0.6, 0.14]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [0.26, 0.6, 0.14]));
      break;
    }

    default: {
      group.add(mesh(registry, new THREE.CapsuleGeometry(0.22, 0.34, 4, 10), bodyMat, [0, 0.45, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.82, 0]));
      break;
    }
  }

  return group;
}

// ---------- 怪物 ----------

/** 怪物造型：按行为拼装区分 + 双眼凶光；BOSS 带王冠 / 角 / 背饰 */
export function buildMonster(def: MonsterDef, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(def.color);
  const bodyMat = stdMat(registry, color.getHex(), { emissive: color.getHex(), intensity: 0.12, roughness: 0.55 });
  const darkMat = stdMat(registry, color.multiplyScalar(0.45).getHex(), { roughness: 0.7 });
  const eyeMat = stdMat(registry, 0xffe04a, { emissive: 0xffe04a, intensity: 0.9 });
  const eyeGeo = () => new THREE.SphereGeometry(def.boss ? 0.09 : 0.06, 8, 6);

  /** 双眼：装在 headY 高度，z 面向英雄（+z） */
  const eyes = (y: number, z: number, spread: number): void => {
    group.add(mesh(registry, eyeGeo(), eyeMat, [-spread, y, z]));
    group.add(mesh(registry, eyeGeo(), eyeMat, [spread, y, z]));
  };

  const s = def.size;
  switch (def.behavior) {
    // 冲锋崽：前倾的撞角锥 + 尾鳍
    case 'rusher': {
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.85, s * 1.7, 8), bodyMat, [0, s * 0.85, 0], [1.35, 0, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.16, s * 0.5, 5), darkMat, [-s * 0.35, s * 1.05, s * 0.4], [-0.5, 0, 0.4]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.16, s * 0.5, 5), darkMat, [s * 0.35, s * 1.05, s * 0.4], [-0.5, 0, -0.4]));
      group.add(mesh(registry, new THREE.BoxGeometry(s * 0.1, s * 0.5, s * 0.35), darkMat, [0, s * 0.5, -s * 0.75], [0.6, 0, 0]));
      eyes(s * 1.05, s * 0.5, s * 0.22);
      break;
    }

    // 藤甲兵：龟壳 + 四脊刺 + 短足
    case 'vinery': {
      const shell = mesh(registry, new THREE.SphereGeometry(s, 10, 8), bodyMat, [0, s * 0.6, 0]);
      shell.scale.set(1, 0.72, 1.1);
      group.add(shell);
      const spikeGeo = new THREE.ConeGeometry(s * 0.16, s * 0.5, 5);
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2 + 0.4;
        group.add(
          mesh(
            registry,
            spikeGeo,
            darkMat,
            [Math.cos(angle) * s * 0.6, s * 0.95, Math.sin(angle) * s * 0.7],
            [Math.sin(angle) * 0.4, 0, -Math.cos(angle) * 0.4],
          ),
        );
      }
      group.add(mesh(registry, new THREE.CylinderGeometry(s * 0.42, s * 0.5, s * 0.35, 8), darkMat, [0, s * 0.18, 0]));
      eyes(s * 0.55, s * 0.85, s * 0.25);
      break;
    }

    // 潮涌虫：圆滚小虫 + 触角 + 小翅
    case 'swarm': {
      group.add(mesh(registry, new THREE.SphereGeometry(s, 8, 7), bodyMat, [0, s, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(s * 0.03, s * 0.03, s * 0.5, 4), darkMat, [-s * 0.2, s * 1.45, 0], [0.3, 0, -0.4]));
      group.add(mesh(registry, new THREE.CylinderGeometry(s * 0.03, s * 0.03, s * 0.5, 4), darkMat, [s * 0.2, s * 1.45, 0], [0.3, 0, 0.4]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.3, s * 0.7, 4), darkMat, [-s * 0.85, s * 1.1, 0], [0, 0, 1.2]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.3, s * 0.7, 4), darkMat, [s * 0.85, s * 1.1, 0], [0, 0, -1.2]));
      eyes(s * 1.15, s * 0.7, s * 0.24);
      break;
    }

    // 自爆菇：蘑菇伞 + 斑点 + 菌柄
    case 'bomber': {
      const cap = mesh(
        registry,
        new THREE.SphereGeometry(s, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        bodyMat,
        [0, s * 0.85, 0],
      );
      group.add(cap);
      const spotGeo = new THREE.SphereGeometry(s * 0.14, 6, 5);
      const spotMat = stdMat(registry, 0xf0e0ff, { roughness: 0.6 });
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2;
        group.add(
          mesh(registry, spotGeo, spotMat, [Math.cos(angle) * s * 0.5, s * 1.1, Math.sin(angle) * s * 0.5]),
        );
      }
      group.add(mesh(registry, new THREE.CylinderGeometry(s * 0.32, s * 0.42, s * 0.85, 8), darkMat, [0, s * 0.42, 0]));
      eyes(s * 0.5, s * 0.36, s * 0.18);
      break;
    }

    // 浮翼妖：流线体 + 上扬双翼 + 尾羽
    case 'flyer': {
      const body = mesh(registry, new THREE.SphereGeometry(s, 9, 7), bodyMat, [0, 0, 0]);
      body.scale.set(1, 0.72, 1.3);
      group.add(body);
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.4, s * 1.0, 5), darkMat, [0, s * 0.1, -s * 1.4], [1.9, 0, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.34, s * 1.3, 4), darkMat, [-s * 0.85, s * 0.45, 0], [0, 0, 1.9]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.34, s * 1.3, 4), darkMat, [s * 0.85, s * 0.45, 0], [0, 0, -1.9]));
      eyes(s * 0.25, s * 0.95, s * 0.24);
      break;
    }

    // 咒术师：尖帽长袍 + 法杖 + 悬浮咒球
    case 'caster': {
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.8, s * 1.9, 9), bodyMat, [0, s * 0.95, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.3, s * 0.6, 7), darkMat, [0, s * 1.9, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.18, 8, 6), eyeMat, [-s * 0.6, s * 1.5, s * 0.3]));
      group.add(mesh(registry, new THREE.CylinderGeometry(s * 0.06, s * 0.06, s * 1.7, 5), darkMat, [s * 0.72, s * 1.0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.16, 8, 6), eyeMat, [s * 0.72, s * 1.85, 0]));
      eyes(s * 1.25, s * 0.5, s * 0.22);
      break;
    }

    // 腐岩巨像：岩块巨躯 + 肩岩 + 双角 + 岩甲背
    case 'bossStomp': {
      group.add(mesh(registry, new THREE.BoxGeometry(s * 1.5, s * 1.4, s * 1.2), bodyMat, [0, s * 0.8, 0]));
      group.add(mesh(registry, new THREE.BoxGeometry(s * 0.9, s * 0.7, s * 0.9), bodyMat, [0, s * 1.85, s * 0.1]));
      group.add(mesh(registry, new THREE.BoxGeometry(s * 0.7, s * 0.22, s * 0.3), darkMat, [0, s * 1.62, s * 0.55]));
      const armGeo = new THREE.BoxGeometry(s * 0.4, s * 1.2, s * 0.4);
      group.add(mesh(registry, armGeo, bodyMat, [-s * 1.0, s * 0.9, 0]));
      group.add(mesh(registry, armGeo, bodyMat, [s * 1.0, s * 0.9, 0]));
      group.add(mesh(registry, new THREE.DodecahedronGeometry(s * 0.32), darkMat, [-s * 1.0, s * 1.6, 0]));
      group.add(mesh(registry, new THREE.DodecahedronGeometry(s * 0.32), darkMat, [s * 1.0, s * 1.6, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.18, s * 0.6, 6), darkMat, [-s * 0.35, s * 2.4, 0], [0, 0, 0.3]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.18, s * 0.6, 6), darkMat, [s * 0.35, s * 2.4, 0], [0, 0, -0.3]));
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.BoxGeometry(s * 0.9 - i * s * 0.2, s * 0.14, s * 0.5), darkMat, [0, s * 1.55 + i * s * 0.1, -s * 0.62]));
      }
      eyes(s * 1.9, s * 0.6, s * 0.24);
      break;
    }

    // 深渊巨喙：巨喙 + 背鳍 + 发光口环
    case 'bossSummon': {
      const body = mesh(registry, new THREE.SphereGeometry(s, 12, 9), bodyMat, [0, s, 0]);
      body.scale.set(1.15, 1, 1.35);
      group.add(body);
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.4, s * 0.95, 7), darkMat, [0, s * 1.05, s * 1.3], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(s * 0.42, s * 0.07, 6, 14), eyeMat, [0, s * 1.05, s * 0.85]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.35, s * 1.15, 4), darkMat, [0, s * 2.0, -s * 0.2]));
      const finGeo = new THREE.ConeGeometry(s * 0.35, s * 1.1, 4);
      group.add(mesh(registry, finGeo, darkMat, [-s * 1.1, s * 1.4, -s * 0.4], [0, 0, 0.9]));
      group.add(mesh(registry, finGeo, darkMat, [s * 1.1, s * 1.4, -s * 0.4], [0, 0, -0.9]));
      eyes(s * 1.5, s * 0.85, s * 0.3);
      break;
    }

    // 霜蚀女皇：冰晶长裙 + 王冠 + 环绕浮冰
    case 'bossFrost': {
      const robe = mesh(registry, new THREE.ConeGeometry(s * 0.72, s * 1.7, 9), bodyMat, [0, s * 0.85, 0]);
      group.add(robe);
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.5, 10, 8), bodyMat, [0, s * 1.7, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.34, 10, 8), darkMat, [0, s * 2.2, 0]));
      // 三尖王冠
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.1, s * 0.45, 5), eyeMat, [0, s * 2.55, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.08, s * 0.32, 5), eyeMat, [-s * 0.2, s * 2.45, 0], [0, 0, 0.35]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.08, s * 0.32, 5), eyeMat, [s * 0.2, s * 2.45, 0], [0, 0, -0.35]));
      // 肩冰晶
      group.add(mesh(registry, new THREE.OctahedronGeometry(s * 0.3), darkMat, [-s * 0.62, s * 1.85, 0]));
      group.add(mesh(registry, new THREE.OctahedronGeometry(s * 0.3), darkMat, [s * 0.62, s * 1.85, 0]));
      // 环绕浮冰（自转错觉：静态四面体即可）
      const shardGeo = new THREE.OctahedronGeometry(s * 0.18);
      group.add(
        ringOf(
          (i) => mesh(registry, shardGeo, eyeMat, [0, 0, 0], [0.3 * i, 0.5 * i, 0.2 * i]),
          4,
          s * 1.15,
          s * 1.3,
        ),
      );
      eyes(s * 2.25, s * 0.3, s * 0.15);
      break;
    }

    // 熔核暴君：熔岩巨躯 + 裂纹发光 + 弯角 + 岩肩
    case 'bossMagma': {
      const body = mesh(registry, new THREE.SphereGeometry(s * 0.85, 12, 10), bodyMat, [0, s * 1.0, 0]);
      body.scale.set(1.25, 1.1, 1.0);
      group.add(body);
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.4, 10, 8), bodyMat, [0, s * 2.0, s * 0.1]));
      // 胸口熔核
      group.add(mesh(registry, new THREE.SphereGeometry(s * 0.3, 8, 6), eyeMat, [0, s * 1.1, s * 0.72]));
      // 裂纹发光条
      const crackGeo = new THREE.BoxGeometry(s * 0.08, s * 0.55, s * 0.06);
      group.add(mesh(registry, crackGeo, eyeMat, [-s * 0.4, s * 1.3, s * 0.62], [0, 0, 0.5]));
      group.add(mesh(registry, crackGeo, eyeMat, [s * 0.4, s * 1.3, s * 0.62], [0, 0, -0.5]));
      group.add(mesh(registry, new THREE.BoxGeometry(s * 0.5, s * 0.08, s * 0.06), eyeMat, [0, s * 1.55, s * 0.66]));
      // 弯角 + 岩肩 + 双臂
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.14, s * 0.8, 6), darkMat, [-s * 0.3, s * 2.5, 0], [0, 0, 0.55]));
      group.add(mesh(registry, new THREE.ConeGeometry(s * 0.14, s * 0.8, 6), darkMat, [s * 0.3, s * 2.5, 0], [0, 0, -0.55]));
      group.add(mesh(registry, new THREE.DodecahedronGeometry(s * 0.4), darkMat, [-s * 1.0, s * 1.5, 0]));
      group.add(mesh(registry, new THREE.DodecahedronGeometry(s * 0.4), darkMat, [s * 1.0, s * 1.5, 0]));
      const armGeo = new THREE.BoxGeometry(s * 0.42, s * 1.15, s * 0.42);
      group.add(mesh(registry, armGeo, bodyMat, [-s * 1.05, s * 0.8, 0]));
      group.add(mesh(registry, armGeo, bodyMat, [s * 1.05, s * 0.8, 0]));
      eyes(s * 2.05, s * 0.42, s * 0.18);
      break;
    }
  }

  return group;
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
