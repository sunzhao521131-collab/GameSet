/**
 * 程序化几何造型：8 名英雄、8 种怪物（含 2 个 BOSS）。
 * 零外部资源；英雄 = 彩色胶囊 + 头 + 装饰件，怪物 = 几何拼装区分 8 种。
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

/** 英雄造型：底座圆盘 + 胶囊身体 + 头 + 职业装饰件 */
export function buildHero(def: HeroDef, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(def.color);

  const pedestalGeo = registry.track(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 16));
  const pedestalMat = registry.track(
    new THREE.MeshStandardMaterial({ color: 0x1c2434, roughness: 0.8, metalness: 0.1 }),
  );
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.y = 0.06;
  group.add(pedestal);

  const bodyGeo = registry.track(new THREE.CapsuleGeometry(0.22, 0.34, 4, 10));
  const bodyMat = registry.track(
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.4 }),
  );
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.45;
  body.castShadow = true;
  group.add(body);

  const headGeo = registry.track(new THREE.SphereGeometry(0.16, 10, 8));
  const headMat = registry.track(
    new THREE.MeshStandardMaterial({ color: 0xffe8c8, roughness: 0.6 }),
  );
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 0.82;
  group.add(head);

  // 职业装饰件：武器形状区分英雄
  const decoMat = registry.track(
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.3 }),
  );
  let deco: THREE.BufferGeometry;
  switch (def.id) {
    case 'zhuozhuo':
      deco = registry.track(new THREE.SphereGeometry(0.12, 8, 6));
      break;
    case 'minlei':
      deco = registry.track(new THREE.ConeGeometry(0.08, 0.4, 6));
      break;
    case 'manman':
      deco = registry.track(new THREE.TorusGeometry(0.14, 0.04, 6, 12));
      break;
    case 'alin':
      deco = registry.track(new THREE.ConeGeometry(0.09, 0.36, 4));
      break;
    case 'xixi':
      deco = registry.track(new THREE.OctahedronGeometry(0.13));
      break;
    case 'honglong':
      deco = registry.track(new THREE.CylinderGeometry(0.09, 0.13, 0.36, 8));
      break;
    case 'xiaoji':
      deco = registry.track(new THREE.ConeGeometry(0.1, 0.3, 5));
      break;
    default:
      deco = registry.track(new THREE.IcosahedronGeometry(0.12));
      break;
  }
  const weapon = new THREE.Mesh(deco, decoMat);
  weapon.position.set(0.3, 0.62, 0.12);
  weapon.rotation.z = def.id === 'minlei' ? 0.5 : 0;
  group.add(weapon);

  return group;
}

/** 怪物造型：按行为拼装区分，返回一个挂在池对象上的模板组 */
export function buildMonster(def: MonsterDef, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(def.color);
  const bodyMat = registry.track(
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.12 }),
  );
  const eyeMat = registry.track(
    new THREE.MeshStandardMaterial({ color: 0xffe04a, emissive: 0xffe04a, emissiveIntensity: 0.9 }),
  );

  const s = def.size;
  switch (def.behavior) {
    case 'rusher': {
      const body = new THREE.Mesh(registry.track(new THREE.ConeGeometry(s, s * 1.6, 7)), bodyMat);
      body.rotation.x = Math.PI;
      body.position.y = s * 0.8;
      group.add(body);
      break;
    }
    case 'vinery': {
      const shell = new THREE.Mesh(registry.track(new THREE.SphereGeometry(s, 8, 6)), bodyMat);
      shell.scale.y = 0.75;
      shell.position.y = s * 0.6;
      group.add(shell);
      const spikeGeo = registry.track(new THREE.ConeGeometry(s * 0.18, s * 0.5, 5));
      for (let i = 0; i < 3; i += 1) {
        const spike = new THREE.Mesh(spikeGeo, bodyMat);
        spike.position.set((i - 1) * s * 0.45, s * 1.0, 0);
        group.add(spike);
      }
      break;
    }
    case 'swarm': {
      const body = new THREE.Mesh(registry.track(new THREE.SphereGeometry(s, 6, 5)), bodyMat);
      body.position.y = s;
      group.add(body);
      break;
    }
    case 'bomber': {
      const cap = new THREE.Mesh(registry.track(new THREE.SphereGeometry(s, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2)), bodyMat);
      cap.position.y = s * 0.9;
      group.add(cap);
      const stem = new THREE.Mesh(registry.track(new THREE.CylinderGeometry(s * 0.3, s * 0.4, s * 0.8, 6)), bodyMat);
      stem.position.y = s * 0.4;
      group.add(stem);
      break;
    }
    case 'flyer': {
      const body = new THREE.Mesh(registry.track(new THREE.SphereGeometry(s, 7, 6)), bodyMat);
      body.scale.set(1, 0.7, 1.3);
      group.add(body);
      const wingGeo = registry.track(new THREE.BoxGeometry(s * 1.4, s * 0.12, s * 0.7));
      const wingL = new THREE.Mesh(wingGeo, bodyMat);
      wingL.position.set(-s * 0.8, s * 0.4, 0);
      const wingR = new THREE.Mesh(wingGeo, bodyMat);
      wingR.position.set(s * 0.8, s * 0.4, 0);
      group.add(wingL, wingR);
      break;
    }
    case 'caster': {
      const robe = new THREE.Mesh(registry.track(new THREE.ConeGeometry(s * 0.8, s * 1.9, 6)), bodyMat);
      robe.position.y = s * 0.95;
      group.add(robe);
      const staff = new THREE.Mesh(registry.track(new THREE.CylinderGeometry(s * 0.06, s * 0.06, s * 1.6, 5)), bodyMat);
      staff.position.set(s * 0.7, s * 1.0, 0);
      group.add(staff);
      break;
    }
    case 'bossStomp': {
      const body = new THREE.Mesh(registry.track(new THREE.BoxGeometry(s * 1.5, s * 1.4, s * 1.2)), bodyMat);
      body.position.y = s * 0.8;
      body.castShadow = true;
      group.add(body);
      const head = new THREE.Mesh(registry.track(new THREE.BoxGeometry(s * 0.9, s * 0.7, s * 0.9)), bodyMat);
      head.position.set(0, s * 1.85, s * 0.1);
      group.add(head);
      const armGeo = registry.track(new THREE.BoxGeometry(s * 0.4, s * 1.2, s * 0.4));
      const armL = new THREE.Mesh(armGeo, bodyMat);
      armL.position.set(-s * 1.0, s * 0.9, 0);
      const armR = new THREE.Mesh(armGeo, bodyMat);
      armR.position.set(s * 1.0, s * 0.9, 0);
      group.add(armL, armR);
      break;
    }
    case 'bossSummon': {
      const body = new THREE.Mesh(registry.track(new THREE.SphereGeometry(s, 10, 8)), bodyMat);
      body.scale.set(1.15, 1, 1.35);
      body.position.y = s;
      body.castShadow = true;
      group.add(body);
      const beak = new THREE.Mesh(registry.track(new THREE.ConeGeometry(s * 0.4, s * 0.9, 6)), bodyMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, s * 1.05, s * 1.3);
      group.add(beak);
      const finGeo = registry.track(new THREE.ConeGeometry(s * 0.35, s * 1.1, 4));
      const finL = new THREE.Mesh(finGeo, bodyMat);
      finL.position.set(-s * 1.1, s * 1.4, -s * 0.4);
      finL.rotation.z = 0.9;
      const finR = new THREE.Mesh(finGeo, bodyMat);
      finR.position.set(s * 1.1, s * 1.4, -s * 0.4);
      finR.rotation.z = -0.9;
      group.add(finL, finR);
      break;
    }
  }

  // 眼睛：正面一点凶光，BOSS 两点
  const eyeGeo = registry.track(new THREE.SphereGeometry(s * 0.12, 6, 5));
  const eyeY = def.boss ? s * 1.8 : s * 1.3;
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-s * 0.22, eyeY, s * 0.72);
  group.add(eyeL);
  if (def.boss) {
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(s * 0.22, eyeY, s * 0.72);
    group.add(eyeR);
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
