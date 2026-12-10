import * as THREE from 'three';
import { ENEMIES, type EnemyType } from './Rules';

/**
 * 怪物与区域首领的程序化建模。
 *
 * 造型原则（回应「看着太简陋」「不要机器人首领」）：
 * 1. 全部走生物 / 妖灵路线：腐木、焦木、岩石、冰壳、熔岩血肉，没有方块胸甲、没有镜面金属、没有机械关节；
 * 2. 肢体用「锥形柱 + 关节球 + 爪 / 根须」拼，代替「圆柱 + 方块拳 + 方块脚」的机甲拼法；
 * 3. 剪影优先：每个首领都有独一份的大轮廓（断枝冠、鹿角、晶脊、冰壳、翅翼），俯视 40° 也能一眼分清；
 * 4. 允许少量不对称（歪枝、单边断碑、长短爪），避免左右镜像的塑料玩具感；
 * 5. 眼睛 / 熔核 / 苔光负责远处辨识，体表柔光 Sprite 只做辅助。
 *
 * 这里只负责搭模板；几何体与材质由调用方遍历收集后统一释放。
 */

export interface BeastContext {
  /** 径向光晕贴图（与特效共用，不归本模块所有）。 */
  readonly glow: THREE.Texture;
  /** 提亮颜色但保留色相：给深色 accent 做自发光时用。 */
  readonly lighten: (color: number, amount: number) => number;
}

export interface BeastTemplate {
  readonly group: THREE.Group;
  /** 模型实际高度：头顶血条按它定位，避免血条陷进模型里。 */
  readonly height: number;
}

type Vec3 = readonly [number, number, number];

interface SurfaceOptions {
  roughness?: number;
  metalness?: number;
  flat?: boolean;
  emissive?: number;
  emissiveIntensity?: number;
  doubleSided?: boolean;
}

function surface(color: number, options: SurfaceOptions = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.8,
    metalness: options.metalness ?? 0,
    flatShading: options.flat ?? false,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 1,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/** 建一个网格并摆好位置 / 旋转 / 缩放，省掉每处 4 行的样板代码。 */
function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  return mesh;
}

/** 体表柔光：让怪物在暗色地面上有存在感，不参与阴影。 */
function halo(ctx: BeastContext, color: number, opacity: number, size: number, position: Vec3): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: ctx.glow,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(position[0], position[1], position[2]);
  sprite.scale.setScalar(size);
  return sprite;
}

/** 关节枢轴：挂在肩 / 髋上，走路和出手都转它。 */
function pivot(name: string, position: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(position[0], position[1], position[2]);
  return group;
}

// ---------------------------------------------------------------- 藤蔓偶（小怪）

function buildWisp(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.wisp;

  const skin = surface(def.color, { roughness: 0.72, emissive: def.accent, emissiveIntensity: 0.22 });
  const headSkin = surface(0x7fd070, { roughness: 0.7, emissive: def.accent, emissiveIntensity: 0.2 });
  const belly = surface(0xa9e08c, { roughness: 0.78 });
  const vine = surface(0x357f42, { roughness: 0.85 });
  const vineDark = surface(0x24552c, { roughness: 0.9 });
  const sap = surface(0xf6d06a, { emissive: 0xd79a2f, emissiveIntensity: 0.9, roughness: 0.45 });
  const white = surface(0xfbfdf3, { roughness: 0.3 });
  const ink = surface(0x1d2a1a, { roughness: 0.9 });

  // 身体：一颗略微压扁的球茎，头顶再鼓一个脑袋，连起来像刚发芽的块根
  const body = part(new THREE.SphereGeometry(0.44, 16, 12), skin, [0, 0.62, 0], [0, 0, 0], [1.14, 0.98, 1.04]);
  body.name = 'body';
  group.add(body);
  // 脑袋比身体浅一档，眼睛和嘴才有落点
  group.add(part(new THREE.SphereGeometry(0.31, 14, 12), headSkin, [0, 1.05, 0.02], [0, 0, 0], [1.02, 0.94, 0.98]));
  // 浅色肚皮
  group.add(part(new THREE.SphereGeometry(0.3, 12, 10), belly, [0, 0.54, 0.34], [0, 0, 0], [0.98, 0.82, 0.55]));

  // 叶领：脖子一圈往下垂的叶片，长短交替，把头和身子的接缝藏起来
  const leafGeometry = new THREE.SphereGeometry(0.14, 8, 6);
  for (let index = 0; index < 8; index++) {
    const angle = (index / 8) * Math.PI * 2;
    const big = index % 2 === 0;
    // 外层组只负责绕 Y 摆到这一圈的位置，叶片自己的倾斜才是「向下垂」
    const socket = new THREE.Group();
    socket.rotation.y = -angle;
    socket.position.y = big ? 0.87 : 0.83;
    socket.add(part(
      leafGeometry,
      big ? vine : vineDark,
      [0.32, 0, 0],
      [0, 0, big ? -0.62 : -0.42],
      [big ? 1.5 : 1.1, 0.2, big ? 0.85 : 0.62],
    ));
    group.add(socket);
  }

  // 五官：两只大眼 + 高光 + 小嘴 + 两颗尖牙
  for (const side of [-1, 1] as const) {
    group.add(part(new THREE.SphereGeometry(0.105, 12, 10), white, [side * 0.135, 1.06, 0.245]));
    group.add(part(new THREE.SphereGeometry(0.058, 10, 8), ink, [side * 0.135, 1.045, 0.315]));
    group.add(part(new THREE.SphereGeometry(0.021, 6, 4), white, [side * 0.113, 1.088, 0.362]));
  }
  group.add(part(new THREE.SphereGeometry(0.07, 8, 6), ink, [0, 0.92, 0.3], [0, 0, 0], [2.1, 0.5, 0.4]));
  for (const side of [-1, 1] as const) {
    group.add(part(new THREE.ConeGeometry(0.021, 0.07, 4), white, [side * 0.055, 0.895, 0.33], [Math.PI, 0, 0]));
  }

  // 头顶嫩芽：短茎 + 两片叶子 + 一点暖光花苞
  group.add(part(new THREE.CylinderGeometry(0.028, 0.042, 0.2, 6), vine, [0, 1.28, -0.01]));
  for (const side of [-1, 1] as const) {
    group.add(part(leafGeometry, vine, [side * 0.1, 1.37, -0.01], [0, side * 0.4, side * 0.52], [1.45, 0.24, 0.62]));
  }
  group.add(part(new THREE.SphereGeometry(0.075, 10, 8), sap, [0, 1.45, -0.01], [0, 0, 0], [1, 1.1, 1]));
  group.add(halo(ctx, 0xffe9a0, 0.4, 0.5, [0, 1.45, -0.01]));

  // 肩背上的小蘑菇：两朵一高一矮，给剪影加一点故事感
  for (const [dx, dy, dz, size] of [
    [0.3, 1.0, -0.2, 1],
    [0.36, 0.9, -0.28, 0.7],
  ] as const) {
    group.add(part(new THREE.CylinderGeometry(0.022, 0.028, 0.11, 5), belly, [dx, dy, dz]));
    group.add(part(new THREE.SphereGeometry(0.085, 8, 6), surface(0xe8d9b8, { roughness: 0.85 }), [dx, dy + 0.06, dz], [0, 0, 0.1], [size, 0.55 * size, size]));
  }
  // 头顶几撮苔藓
  for (const [dx, dz] of [
    [-0.13, -0.1],
    [0.14, -0.12],
    [0.02, -0.19],
  ] as const) {
    group.add(part(new THREE.SphereGeometry(0.07, 6, 5), vineDark, [dx, 1.16, dz], [0, 0, 0], [1.2, 0.7, 1.1]));
  }

  // 藤蔓手臂：细枝 + 三指，走路时前后摆
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 0.42, 0.74, 0.02]);
    arm.add(part(new THREE.CylinderGeometry(0.045, 0.062, 0.26, 6), vine, [side * 0.06, -0.12, 0], [0, 0, side * -0.5]));
    arm.add(part(new THREE.CylinderGeometry(0.034, 0.046, 0.22, 6), vineDark, [side * 0.13, -0.29, 0.02], [0.18, 0, side * -0.2]));
    for (const finger of [-1, 0, 1] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.026, 0.13, 4),
        vineDark,
        [side * 0.16 + finger * 0.02, -0.42, 0.03 + finger * 0.045],
        [Math.PI - 0.25, 0, finger * 0.3],
      ));
    }
    group.add(arm);
  }

  // 小脚：脚掌 + 三颗脚趾
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.18, 0.24, 0.02]);
    leg.add(part(new THREE.CylinderGeometry(0.075, 0.06, 0.18, 6), vine, [0, -0.07, 0]));
    leg.add(part(new THREE.SphereGeometry(0.12, 10, 8), vineDark, [0, -0.16, 0.04], [0, 0, 0], [1, 0.6, 1.3]));
    for (const toe of [-1, 0, 1] as const) {
      leg.add(part(new THREE.SphereGeometry(0.045, 6, 5), vineDark, [toe * 0.062, -0.185, 0.15]));
    }
    group.add(leg);
  }

  group.add(halo(ctx, 0x9dff9a, 0.26, 1.5, [0, 0.7, 0]));
  return { group, height: 0 };
}

// ---------------------------------------------------------------- 墓穴游魂（小怪）

function buildWraith(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.wraith;

  const cloak = surface(def.color, { roughness: 0.68, emissive: def.accent, emissiveIntensity: 0.3 });
  const cloakDark = surface(def.accent, { roughness: 0.78 });
  const voidMaterial = surface(0x171122, { roughness: 0.95 });
  const bone = surface(0xe6e2d2, { roughness: 0.62 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xe4fbff });

  // 主袍身：上窄下宽的锥体
  const body = part(new THREE.CylinderGeometry(0.24, 0.58, 1.0, 12), cloak, [0, 0.68, 0]);
  body.name = 'body';
  group.add(body);

  // 第二层披风：错开一点，下摆不再是一条平直的边
  group.add(part(new THREE.CylinderGeometry(0.26, 0.5, 0.62, 10), cloakDark, [0.03, 0.92, -0.02], [0, 0.4, 0]));

  // 破烂下摆：一圈长短宽窄不一的布条，像被风撕开的裹尸布
  for (let index = 0; index < 12; index++) {
    const angle = (index / 12) * Math.PI * 2 + 0.18;
    const length = 0.16 + (index % 3) * 0.09;
    const radius = 0.46 + (index % 2) * 0.05;
    group.add(part(
      new THREE.BoxGeometry(0.1 + (index % 2) * 0.04, length, 0.04),
      index % 2 ? cloakDark : cloak,
      [Math.cos(angle) * radius, 0.2 - length * 0.4, Math.sin(angle) * radius],
      [Math.cos(angle) * 0.12, -angle, Math.sin(angle) * 0.1],
    ));
  }

  // 肩披
  group.add(part(new THREE.SphereGeometry(0.4, 12, 10), cloakDark, [0, 1.02, -0.02], [0, 0, 0], [1.18, 0.5, 1.05]));

  // 兜帽：深色帽壳 + 黑洞般的脸 + 一对幽光眼
  group.add(part(new THREE.SphereGeometry(0.34, 14, 12), cloakDark, [0, 1.32, 0], [0, 0, 0], [1, 1.02, 1]));
  group.add(part(new THREE.SphereGeometry(0.21, 12, 10), voidMaterial, [0, 1.3, 0.18], [0, 0, 0], [1, 1.12, 0.55]));
  for (const side of [-1, 1] as const) {
    group.add(part(new THREE.SphereGeometry(0.058, 8, 6), eye, [side * 0.085, 1.31, 0.3]));
  }
  group.add(halo(ctx, 0xa9f0ff, 0.5, 0.8, [0, 1.31, 0.34]));
  // 帽檐：只留前半圈，把脸框出来
  group.add(part(new THREE.TorusGeometry(0.22, 0.035, 6, 16, Math.PI * 1.25), cloakDark, [0, 1.3, 0.22], [0, 0, Math.PI * 1.38]));
  // 帽尖向后歪
  group.add(part(new THREE.ConeGeometry(0.11, 0.42, 8), cloakDark, [0, 1.5, -0.18], [-0.7, 0, 0]));

  // 两条墓带：垂在帽子两侧，别让头变成一颗光滑的球
  for (const side of [-1, 1] as const) {
    group.add(part(new THREE.BoxGeometry(0.05, 0.3, 0.014), cloak, [side * 0.19, 1.04, -0.1], [0.1, 0, side * 0.16]));
  }

  // 细长骨臂 + 三根长爪：手伸到斗篷外面才看得见
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 0.36, 0.98, 0.04]);
    arm.add(part(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 6), cloakDark, [side * 0.1, -0.16, 0.02], [0, 0, side * 0.55]));
    arm.add(part(new THREE.SphereGeometry(0.055, 8, 6), bone, [side * 0.18, -0.34, 0.03]));
    arm.add(part(new THREE.CylinderGeometry(0.034, 0.045, 0.28, 6), bone, [side * 0.22, -0.48, 0.04], [0.2, 0, side * 0.14]));
    for (const finger of [-1, 0, 1] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.022, 0.2, 4),
        bone,
        [side * 0.24 + finger * 0.04, -0.64, 0.06 + finger * 0.02],
        [Math.PI - 0.3, 0, finger * 0.25],
      ));
    }
    group.add(arm);
  }

  // 底部飘散的雾尾
  for (const [dx, dz, length] of [
    [-0.26, 0.12, 0.34],
    [0.24, -0.1, 0.28],
    [0, 0.24, 0.4],
    [-0.1, -0.24, 0.24],
  ] as const) {
    group.add(part(new THREE.ConeGeometry(0.09, length, 5), cloakDark, [dx, 0.12, dz], [Math.PI, 0, dx * 0.5]));
  }

  group.add(halo(ctx, 0xbfa8ff, 0.24, 1.85, [0, 0.9, 0]));
  group.add(halo(ctx, 0x8fd8ff, 0.18, 1.1, [0, 0.15, 0]));
  return { group, height: 0 };
}

// ---------------------------------------------------------------- 掷骨者（小怪）

function buildThrower(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.thrower;

  const robe = surface(0x6f5c84, { roughness: 0.86, emissive: def.accent, emissiveIntensity: 0.16 });
  const robeDark = surface(0x4b3a5c, { roughness: 0.9 });
  const bone = surface(0xf4edda, { roughness: 0.66 });
  const boneDark = surface(0xd3ccb8, { roughness: 0.72 });
  const socket = surface(0x241d33, { roughness: 0.94 });
  const rune = surface(0xc37bff, { emissive: 0xc37bff, emissiveIntensity: 1.3, roughness: 0.3 });
  const wood = surface(0x6a5137, { roughness: 0.9 });

  // 长袍：下宽上窄，再加一圈竖褶，别是一根光滑的甜筒
  const body = part(new THREE.CylinderGeometry(0.33, 0.6, 1.0, 12), robe, [0, 0.6, 0]);
  body.name = 'body';
  group.add(body);
  for (let index = 0; index < 7; index++) {
    const angle = (index / 7) * Math.PI * 2;
    group.add(part(
      new THREE.CylinderGeometry(0.055, 0.075, 0.78, 4),
      robeDark,
      [Math.cos(angle) * 0.44, 0.56, Math.sin(angle) * 0.44],
      [0, -angle, Math.cos(angle) * 0.06],
      [1, 1, 1],
    ));
  }
  // 破烂下摆
  for (let index = 0; index < 9; index++) {
    const angle = (index / 9) * Math.PI * 2 + 0.3;
    group.add(part(
      new THREE.ConeGeometry(0.13, 0.28 + (index % 3) * 0.06, 4),
      index % 2 ? robeDark : robe,
      [Math.cos(angle) * 0.47, 0.12, Math.sin(angle) * 0.47],
      [Math.PI, 0, Math.cos(angle) * 0.2],
    ));
  }
  // 腰绳 + 挂着的骨片
  group.add(part(new THREE.TorusGeometry(0.42, 0.038, 6, 18), boneDark, [0, 0.78, 0], [Math.PI / 2, 0, 0]));
  for (const [dx, dz, tilt] of [
    [-0.2, 0.32, 0.2],
    [0.06, 0.38, -0.15],
    [0.28, 0.28, 0.1],
  ] as const) {
    group.add(part(new THREE.BoxGeometry(0.07, 0.16, 0.02), boneDark, [dx, 0.62, dz], [0, 0, tilt]));
  }

  // 佝偻的肩背：一个鼓包，让剪影从正面看是弓着的
  group.add(part(new THREE.SphereGeometry(0.34, 12, 10), robeDark, [0, 1.06, -0.1], [0, 0, 0], [1.3, 0.82, 1.05]));
  // 兜帽领圈 + 向后歪的帽尖
  group.add(part(new THREE.TorusGeometry(0.3, 0.09, 8, 20), robeDark, [0, 1.14, 0.02], [Math.PI / 2, 0, 0]));
  group.add(part(new THREE.ConeGeometry(0.26, 0.5, 9), robeDark, [0, 1.5, -0.34], [-0.62, 0, 0]));

  // 骷髅头：眉骨、深眼窝、鼻洞、下颌、牙
  group.add(part(new THREE.SphereGeometry(0.29, 16, 14), bone, [0, 1.42, 0.02], [0.12, 0, 0], [1, 1.04, 0.96]));
  group.add(part(new THREE.BoxGeometry(0.42, 0.08, 0.16), bone, [0, 1.53, 0.16], [0.25, 0, 0]));
  for (const side of [-1, 1] as const) {
    group.add(part(new THREE.SphereGeometry(0.1, 10, 8), socket, [side * 0.135, 1.45, 0.22], [0, 0, 0], [1, 1.05, 0.72]));
    group.add(part(new THREE.SphereGeometry(0.05, 8, 6), rune, [side * 0.135, 1.45, 0.3]));
    group.add(part(new THREE.SphereGeometry(0.08, 8, 6), bone, [side * 0.24, 1.34, 0.12], [0, 0, 0], [0.8, 0.9, 1]));
  }
  group.add(part(new THREE.ConeGeometry(0.055, 0.1, 4), socket, [0, 1.37, 0.31], [Math.PI, 0, 0]));
  group.add(part(new THREE.BoxGeometry(0.28, 0.09, 0.22), bone, [0, 1.24, 0.1], [0.1, 0, 0]));
  for (const tx of [-0.09, -0.03, 0.03, 0.09]) {
    group.add(part(new THREE.ConeGeometry(0.03, 0.09, 4), boneDark, [tx, 1.18, 0.19], [Math.PI, 0, 0]));
  }

  // 胸前肋骨：三道弧形骨条围出一个暗腔，中间一枚符文
  group.add(part(new THREE.SphereGeometry(0.2, 10, 8), socket, [0, 0.96, 0.3], [0, 0, 0], [1.1, 1.3, 0.4]));
  for (const [ry, arc] of [
    [0.82, 1.1],
    [0.96, 1.15],
    [1.1, 1.05],
  ] as const) {
    group.add(part(new THREE.TorusGeometry(0.23, 0.038, 5, 12, Math.PI * arc), bone, [0, ry, 0.34], [0, 0, Math.PI * 0.32]));
  }
  group.add(part(new THREE.SphereGeometry(0.045, 8, 6), rune, [0, 0.96, 0.42]));

  // 左臂：垂着的骨手
  const armLeft = pivot('armL', [-0.44, 1.0, 0.08]);
  armLeft.add(part(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 6), robeDark, [-0.05, -0.1, 0], [0, 0, 0.55]));
  armLeft.add(part(new THREE.CylinderGeometry(0.05, 0.065, 0.3, 6), boneDark, [-0.08, -0.14, 0], [0, 0, 0.55]));
  armLeft.add(part(new THREE.SphereGeometry(0.06, 8, 6), bone, [-0.16, -0.3, 0]));
  armLeft.add(part(new THREE.CylinderGeometry(0.04, 0.05, 0.26, 6), boneDark, [-0.2, -0.43, 0.02], [0.1, 0, 0.12]));
  for (const finger of [-1, 0, 1] as const) {
    armLeft.add(part(new THREE.ConeGeometry(0.022, 0.14, 4), bone, [-0.2 + finger * 0.035, -0.57, 0.03 + finger * 0.02], [Math.PI - 0.2, 0, finger * 0.2]));
  }
  group.add(armLeft);

  // 右臂：举着骨杖的那只
  const armRight = pivot('armR', [0.44, 1.02, 0.04]);
  armRight.add(part(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 6), robeDark, [0.05, -0.1, 0], [0, 0, -0.5]));
  armRight.add(part(new THREE.CylinderGeometry(0.05, 0.065, 0.3, 6), boneDark, [0.08, -0.14, 0.01], [0, 0, -0.5]));
  armRight.add(part(new THREE.SphereGeometry(0.06, 8, 6), bone, [0.15, -0.29, 0.03]));
  armRight.add(part(new THREE.CylinderGeometry(0.04, 0.05, 0.24, 6), boneDark, [0.2, -0.41, 0.05], [0.12, 0, -0.1]));
  // 骨杖：杖身 + 骨箍 + 三根骨爪 + 悬在爪间的晶体
  armRight.add(part(new THREE.CylinderGeometry(0.042, 0.055, 1.32, 6), wood, [0.31, -0.1, 0.08], [0.06, 0, -0.08]));
  for (const ry of [0.16, -0.34] as const) {
    armRight.add(part(new THREE.TorusGeometry(0.06, 0.016, 5, 10), boneDark, [0.31 + ry * 0.08, ry, 0.08], [Math.PI / 2, 0, 0]));
  }
  for (const angle of [-0.95, 0, 0.95] as const) {
    armRight.add(part(new THREE.ConeGeometry(0.032, 0.4, 4), bone, [0.31 + Math.sin(angle) * 0.17, 0.66, 0.08 + Math.cos(angle) * 0.06], [-0.25, 0, -angle * 0.45]));
  }
  const orb = part(new THREE.OctahedronGeometry(0.17, 0), rune, [0.31, 0.62, 0.1]);
  orb.name = 'orb';
  armRight.add(orb);
  // 杖尖光晕命名，蓄力时由 GraveTrials 放大，出手前一拍最亮
  const orbGlow = halo(ctx, 0xc37bff, 0.45, 0.8, [0.31, 0.62, 0.1]);
  orbGlow.name = 'orbGlow';
  armRight.add(orbGlow);
  group.add(armRight);

  // 背后的骨刺与骨符，让侧后方也有细节
  for (const [dx, dy, tilt] of [
    [-0.18, 1.16, 0.45],
    [0.16, 1.14, -0.4],
    [0, 1.24, 0.05],
  ] as const) {
    group.add(part(new THREE.ConeGeometry(0.055, 0.26, 4), boneDark, [dx, dy, -0.36], [-0.4, 0, tilt]));
  }

  group.add(halo(ctx, 0xb98cff, 0.22, 1.9, [0, 1.15, 0]));
  return { group, height: 0 };
}

// ------------------------------------------------------------ 首领 1：腐木巨像

/**
 * 晨雾墓园的腐木巨像：一株走路的朽木桩。
 * 树皮纵棱 + 苔藓肩包 + 胸口裂开的木心（透出绿光）+ 背上斜插的断碑。
 * 全身没有一块平整装甲板，靠「树干 + 断枝 + 根须」立住剪影。
 */
function buildBoss1(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.boss1;

  const bark = surface(def.color, { roughness: 0.88, flat: true, emissive: 0x27180e, emissiveIntensity: 0.25 });
  const barkDark = surface(0x4d3521, { roughness: 0.92, flat: true });
  const barkLight = surface(0x9d7d51, { roughness: 0.82, flat: true });
  const moss = surface(0x3f6337, { roughness: 0.98 });
  const mossLight = surface(0x5f8846, { roughness: 0.94 });
  const heart = surface(0x8ff0a2, { emissive: 0x4fe07a, emissiveIntensity: 1.4, roughness: 0.3 });
  const cavity = surface(0x180f08, { roughness: 1 });
  const stone = surface(0x9aa0a0, { roughness: 0.9, flat: true });

  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // 树桩下身 + 主干 + 略宽的胸口
  body.add(part(new THREE.CylinderGeometry(0.56, 0.68, 0.5, 9), bark, [0, 0.78, 0]));
  body.add(part(new THREE.CylinderGeometry(0.56, 0.62, 1.0, 9), bark, [0, 1.36, 0]));
  body.add(part(new THREE.CylinderGeometry(0.68, 0.54, 0.52, 9), bark, [0, 2.02, 0.01]));

  // 树皮纵棱：一圈粗细 / 高低不一的竖条，是「木头」最直接的证据
  for (let index = 0; index < 9; index++) {
    const angle = (index / 9) * Math.PI * 2 + 0.2;
    const radius = 0.62 + (index % 2) * 0.035;
    body.add(part(
      new THREE.CylinderGeometry(0.065, 0.115, 0.72 + (index % 3) * 0.24, 5),
      index % 3 === 0 ? barkDark : barkLight,
      [Math.cos(angle) * radius, 1.34 + (index % 2) * 0.12, Math.sin(angle) * radius],
      [0, -angle, Math.cos(angle) * 0.05],
    ));
  }

  // 胸口：树皮裂开一个洞，里面是发光的木心，两道断枝横着卡在裂口上
  body.add(part(new THREE.SphereGeometry(0.46, 10, 8), cavity, [0, 1.98, 0.44], [0, 0, 0], [1.05, 0.95, 0.44]));
  body.add(part(new THREE.SphereGeometry(0.2, 12, 10), heart, [0, 1.97, 0.58], [0, 0, 0], [1, 1.05, 0.85]));
  body.add(halo(ctx, 0x9dff9a, 0.55, 1.7, [0, 1.97, 0.66]));
  for (const [ry, tilt] of [
    [1.8, -0.22],
    [2.06, 0.14],
  ] as const) {
    body.add(part(new THREE.CylinderGeometry(0.04, 0.055, 0.82, 5), barkLight, [0, ry, 0.56], [0, 0, Math.PI / 2 + tilt]));
  }
  // 肩头苔包：三块压扁的苔藓叠在一起，像披在肩上的苔，而不是两颗绿球
  for (const side of [-1, 1] as const) {
    body.add(part(new THREE.SphereGeometry(0.36, 10, 8), moss, [side * 0.66, 2.1, 0.02], [0, side * 0.2, 0], [1.2, 0.36, 1.08]));
    body.add(part(new THREE.SphereGeometry(0.26, 9, 7), mossLight, [side * 0.5, 2.16, -0.08], [0, 0, 0], [1.15, 0.4, 1.0]));
    body.add(part(new THREE.SphereGeometry(0.22, 9, 7), moss, [side * 0.84, 2.04, 0.04], [0, 0, 0], [1.0, 0.44, 1.15]));
  }
  // 苔藓边缘垂下来的一撮撮
  for (const [dx, dy, dz, size] of [
    [-0.52, 1.98, 0.3, 0.14],
    [-0.8, 2.0, -0.06, 0.12],
    [0.6, 2.02, 0.28, 0.16],
    [0.86, 2.04, -0.1, 0.12],
    [0.7, 1.92, 0.14, 0.1],
  ] as const) {
    body.add(part(new THREE.SphereGeometry(size, 7, 6), mossLight, [dx, dy, dz], [0, 0, 0], [1, 0.72, 1]));
  }
  // 树干上零散的苔斑：把大面积棕色打碎
  for (const [dx, dy, dz, size] of [
    [-0.5, 1.5, 0.28, 0.16],
    [0.46, 1.28, 0.3, 0.13],
    [0.2, 1.62, 0.5, 0.1],
  ] as const) {
    body.add(part(new THREE.SphereGeometry(size, 7, 6), moss, [dx, dy, dz], [0, 0, 0.2], [1.25, 0.55, 1]));
  }

  // 头：一截空心烂木头，顶端断成几截，眼睛从裂缝里发绿光
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 2.34, 0.05);
  body.add(head);
  // 脖子：一小截露出年轮的木桩，把头托到肩膀上面
  body.add(part(new THREE.CylinderGeometry(0.24, 0.3, 0.22, 8), barkLight, [0, 2.2, 0.03]));
  head.add(part(new THREE.CylinderGeometry(0.36, 0.41, 0.52, 10), bark, [0, 0.14, 0]));
  // 头部也来几道树皮竖纹，别是一颗光滑的蛋
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2 + 0.4;
    head.add(part(
      new THREE.CylinderGeometry(0.04, 0.055, 0.34, 4),
      index % 2 ? barkDark : barkLight,
      [Math.cos(angle) * 0.37, 0.12, Math.sin(angle) * 0.37],
      [0, -angle, Math.cos(angle) * 0.06],
    ));
  }
  for (const [dx, dz, height, tilt] of [
    [-0.21, 0.1, 0.24, 0.28],
    [0.15, -0.12, 0.3, -0.2],
    [0.25, 0.14, 0.18, 0.16],
    [-0.02, -0.18, 0.2, -0.12],
  ] as const) {
    head.add(part(new THREE.ConeGeometry(0.1, height, 4), barkDark, [dx, 0.36, dz], [tilt * 0.3, 0, tilt]));
  }
  // 脸：深色眼窝 + 木心绿瞳 + 一横条嘴缝 + 三颗木牙
  for (const side of [-1, 1] as const) {
    head.add(part(new THREE.SphereGeometry(0.15, 10, 8), cavity, [side * 0.16, 0.16, 0.28], [0, 0, 0], [1, 1.05, 0.62]));
    head.add(part(new THREE.SphereGeometry(0.07, 8, 6), heart, [side * 0.16, 0.16, 0.36]));
  }
  head.add(part(new THREE.BoxGeometry(0.34, 0.05, 0.06), cavity, [0, -0.02, 0.36]));
  for (const tx of [-0.1, 0, 0.1]) {
    head.add(part(new THREE.ConeGeometry(0.028, 0.09, 4), barkLight, [tx, -0.08, 0.36], [Math.PI, 0, 0]));
  }
  // 木头胡须 + 头顶蘑菇
  for (const [dx, dz, length] of [
    [-0.14, 0.2, 0.18],
    [0.02, 0.24, 0.22],
    [0.16, 0.18, 0.15],
  ] as const) {
    head.add(part(new THREE.CylinderGeometry(0.02, 0.03, length, 4), barkDark, [dx, -0.16 - length * 0.3, dz]));
  }
  head.add(part(new THREE.CylinderGeometry(0.022, 0.03, 0.1, 5), mossLight, [0.24, 0.36, -0.06]));
  head.add(part(new THREE.SphereGeometry(0.085, 8, 6), surface(0xe8d9b8, { roughness: 0.85 }), [0.26, 0.41, -0.06], [0, 0, 0.2], [1, 0.55, 1]));

  // 双臂：粗树枝，肘节是树瘤，手掌是四根根须
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 0.74, 2.04, 0.02]);
    const stretch = side > 0 ? 1.12 : 1;
    arm.add(part(new THREE.SphereGeometry(0.24, 9, 7), moss, [side * 0.04, 0.1, 0], [0, 0, 0], [1.15, 0.7, 1.1]));
    arm.add(part(new THREE.CylinderGeometry(0.16, 0.22, 0.7 * stretch, 7), bark, [side * 0.14, -0.38 * stretch, 0], [0, 0, side * -0.2]));
    arm.add(part(new THREE.SphereGeometry(0.2, 8, 6), barkDark, [side * 0.22, -0.74 * stretch, 0.02]));
    arm.add(part(new THREE.CylinderGeometry(0.13, 0.18, 0.58, 7), bark, [side * 0.26, -1.03 * stretch, 0.05], [0.14, 0, side * -0.08]));
    arm.add(part(new THREE.SphereGeometry(0.15, 8, 6), barkDark, [side * 0.29, -1.31 * stretch, 0.1]));
    // 一根歪长的枝杈，打破左右对称
    if (side > 0) {
      arm.add(part(new THREE.CylinderGeometry(0.035, 0.06, 0.5, 5), barkLight, [0.4, -0.92, -0.1], [0.5, 0, -0.5]));
    }
    for (const finger of [-1.6, -0.5, 0.5, 1.6] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.052, 0.3, 4),
        barkDark,
        [side * 0.29 + finger * 0.055, -1.44 * stretch, 0.16 + Math.abs(finger) * 0.02],
        [Math.PI - 0.5, 0, finger * 0.15],
      ));
    }
    group.add(arm);
  }

  // 双腿：树干腿 + 张开的根须脚，站姿外八，脚下能看见
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.5, 0.8, 0]);
    leg.add(part(new THREE.CylinderGeometry(0.23, 0.31, 0.74, 8), bark, [side * 0.04, -0.36, 0], [0, 0, side * -0.08]));
    leg.add(part(new THREE.SphereGeometry(0.24, 8, 6), barkDark, [side * 0.05, -0.7, 0.02]));
    for (let toe = -2; toe <= 2; toe++) {
      leg.add(part(
        new THREE.ConeGeometry(0.065, 0.34, 4),
        barkDark,
        [side * 0.05 + toe * 0.11, -0.78, 0.17 - Math.abs(toe) * 0.02],
        [Math.PI * 0.44, 0, toe * 0.15],
      ));
    }
    group.add(leg);
  }

  // 背上的断枝与一块斜插的旧墓碑：既有故事，也让背面不是一块光板
  for (const [dx, dy, dz, height, tilt] of [
    [-0.26, 1.62, -0.5, 0.55, 0.3],
    [0.16, 1.86, -0.56, 0.42, -0.22],
    [0.02, 1.3, -0.58, 0.34, 0.1],
  ] as const) {
    body.add(part(new THREE.ConeGeometry(0.075, height, 4), barkLight, [dx, dy, dz], [-0.45, 0, tilt]));
  }
  body.add(part(new THREE.BoxGeometry(0.42, 0.56, 0.08), stone, [0.26, 1.9, -0.6], [0.16, 0.22, 0.24]));

  // 环绕的绿色萤光（取代旧版漂浮碎石）
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  orbit.position.y = 1.9;
  group.add(orbit);
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2;
    orbit.add(part(new THREE.SphereGeometry(0.055, 6, 4), heart, [Math.cos(angle) * 1.05, Math.sin(angle * 1.7) * 0.26, Math.sin(angle) * 1.05]));
  }

  group.add(halo(ctx, 0x9dff9a, 0.2, 3.4, [0, 1.5, 0]));
  return { group, height: 0 };
}

// ---------------------------------------------------------- 首领 2：裂木守卫

/**
 * 枯木营地的裂木守卫：一堆被营火烧透的木材自己站了起来。
 * 躯干是六根捆在一起的原木，缝里透出橙红余烬；头是一块雕刻过的木面具，
 * 顶着一对碎木鹿角；手臂是劈开的半片木头，断口里还在烧。
 */
function buildBoss2(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.boss2;

  const wood = surface(def.color, { roughness: 0.9, flat: true, emissive: 0x2a150c, emissiveIntensity: 0.3 });
  const woodDark = surface(0x3c2717, { roughness: 0.95, flat: true });
  const charred = surface(0x241a13, { roughness: 1, flat: true });
  const pale = surface(0xc0a884, { roughness: 0.85, flat: true });
  const ember = surface(0xff9a4a, { emissive: 0xff6a22, emissiveIntensity: 1.5, roughness: 0.35 });
  const emberDim = surface(0xffb066, { emissive: 0xd44a12, emissiveIntensity: 0.85, roughness: 0.5 });

  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // 捆在一起的原木：左右各留出空隙，正中间空出一扇「胸口炉窗」
  for (const [dx, dz, height, radius, tilt] of [
    [-0.3, 0.02, 1.52, 0.19, 0.05],
    [0.3, -0.04, 1.62, 0.2, -0.06],
    [-0.1, -0.3, 1.46, 0.17, 0.1],
    [0.16, -0.32, 1.4, 0.15, -0.09],
    [-0.5, -0.14, 1.3, 0.15, 0.15],
    [0.5, -0.18, 1.34, 0.14, -0.13],
    [-0.26, 0.28, 1.16, 0.13, 0.08],
    [0.27, 0.26, 1.2, 0.13, -0.07],
  ] as const) {
    body.add(part(
      new THREE.CylinderGeometry(radius * 0.9, radius * 1.08, height, 6),
      wood,
      [dx, height / 2 + 0.36, dz],
      [tilt * 0.4, 0, tilt],
    ));
    // 木料下端烧成炭
    body.add(part(new THREE.CylinderGeometry(radius * 1.1, radius * 1.14, 0.28, 6), charred, [dx, 0.5, dz], [tilt * 0.4, 0, tilt]));
  }
  // 捆柴的旧麻绳（不能太亮，否则像缠了胶带）
  const rope = surface(0x5c4830, { roughness: 0.95 });
  body.add(part(new THREE.TorusGeometry(0.56, 0.038, 5, 16), rope, [0, 1.0, -0.02], [Math.PI / 2, 0, 0], [1, 1, 0.85]));
  body.add(part(new THREE.TorusGeometry(0.52, 0.034, 5, 16), rope, [0, 1.52, -0.04], [Math.PI / 2, 0, 0], [1, 1, 0.88]));
  // 胸口炉窗：两根前侧木料之间露出一团烧红的余烬
  body.add(part(new THREE.SphereGeometry(0.3, 10, 8), charred, [0, 1.58, 0.24], [0, 0, 0], [1.05, 1.35, 0.6]));
  body.add(part(new THREE.SphereGeometry(0.22, 12, 10), ember, [0, 1.6, 0.36], [0, 0, 0], [1, 1.2, 0.85]));
  body.add(halo(ctx, 0xff8a44, 0.55, 1.6, [0, 1.62, 0.46]));
  // 横在炉窗前的两根断木
  for (const [dx, tilt] of [
    [-0.12, 0.4],
    [0.14, -0.35],
  ] as const) {
    body.add(part(new THREE.CylinderGeometry(0.042, 0.055, 0.56, 5), pale, [dx, 1.62, 0.42], [0, 0, Math.PI / 2 + tilt]));
  }

  // 肩：向外翻起的碎木片，像一圈张开的木刺
  for (const side of [-1, 1] as const) {
    for (const [angle, length, radius, thickness] of [
      [-0.35, 0.62, 2.12, 0.12],
      [0.3, 0.5, 2.08, 0.1],
      [0.75, 0.42, 2.04, 0.09],
      [1.15, 0.34, 1.98, 0.08],
    ] as const) {
      body.add(part(
        new THREE.ConeGeometry(thickness, length, 4),
        pale,
        [side * (0.58 + Math.cos(angle) * 0.16), radius, -0.06 + Math.sin(angle) * 0.12],
        [-0.2, 0, side * -(0.5 + angle * 0.45)],
      ));
    }
  }

  // 头：一块雕刻的木面具，眼和嘴的刻痕里透火光
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 2.4, 0.06);
  body.add(head);
  // 脖子：一段焦木把面具托起来
  body.add(part(new THREE.CylinderGeometry(0.2, 0.26, 0.24, 6), charred, [0, 2.2, 0.02]));
  head.add(part(new THREE.SphereGeometry(0.4, 12, 10), pale, [0, 0.1, 0], [0, 0, 0], [1.18, 1.0, 0.76]));
  head.add(part(new THREE.BoxGeometry(0.7, 0.1, 0.18), woodDark, [0, 0.28, 0.16], [0.22, 0, 0]));
  for (const side of [-1, 1] as const) {
    head.add(part(new THREE.BoxGeometry(0.2, 0.06, 0.05), ember, [side * 0.16, 0.14, 0.33], [0, 0, side * 0.24]));
    // 面具两侧的獠牙
    head.add(part(new THREE.ConeGeometry(0.05, 0.26, 4), pale, [side * 0.26, -0.14, 0.24], [0.15, 0, side * -0.3]));
  }
  head.add(part(new THREE.BoxGeometry(0.06, 0.26, 0.05), emberDim, [0, -0.02, 0.34]));
  head.add(part(new THREE.BoxGeometry(0.36, 0.09, 0.15), woodDark, [0, -0.22, 0.2], [-0.15, 0, 0]));
  // 头顶三根碎木片
  for (const [dx, height, tilt] of [
    [-0.16, 0.26, 0.3],
    [0.04, 0.34, -0.1],
    [0.18, 0.22, -0.28],
  ] as const) {
    head.add(part(new THREE.ConeGeometry(0.07, height, 4), pale, [dx, 0.44, -0.04], [-0.15, 0, tilt]));
  }

  // 鹿角：主枝 + 三根侧枝，左右各一，是全模型最高的辨识点
  for (const side of [-1, 1] as const) {
    const antler = new THREE.Group();
    antler.position.set(side * 0.36, 2.54, -0.02);
    antler.rotation.set(-0.1, side * 0.32, side * 0.92);
    antler.add(part(new THREE.CylinderGeometry(0.042, 0.088, 0.95, 5), pale, [0, 0.47, 0]));
    for (const [hy, tilt, length] of [
      [0.3, 0.95, 0.36],
      [0.55, -0.55, 0.4],
      [0.78, 0.7, 0.28],
    ] as const) {
      antler.add(part(
        new THREE.ConeGeometry(0.04, length, 4),
        pale,
        [side * Math.sin(tilt) * length * 0.55, hy, 0],
        [0, 0, side * tilt],
      ));
    }
    group.add(antler);
  }

  // 背脊的余烬鬃毛
  for (let index = 0; index < 6; index++) {
    body.add(part(
      new THREE.ConeGeometry(0.08, 0.26 + (index % 2) * 0.16, 4),
      index % 2 ? ember : emberDim,
      [Math.sin(index * 1.4) * 0.06, 2.12 - index * 0.13, -0.34 - index * 0.06],
      [-0.5, 0, 0],
    ));
  }

  // 双臂：上臂是整根木料，拳头是劈开的木头，断口里烧着余烬
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 0.94, 1.9, 0.02]);
    arm.add(part(new THREE.CylinderGeometry(0.18, 0.24, 0.66, 6), wood, [side * 0.1, -0.36, 0], [0, 0, side * -0.18]));
    arm.add(part(new THREE.SphereGeometry(0.2, 8, 6), charred, [side * 0.2, -0.72, 0.02]));
    arm.add(part(new THREE.CylinderGeometry(0.17, 0.21, 0.56, 6), wood, [side * 0.24, -1.02, 0.04], [0.12, 0, side * -0.06]));
    // 劈裂的拳：一片厚木 + 两道裂开的火缝 + 四根木刺
    arm.add(part(new THREE.IcosahedronGeometry(0.33, 0), wood, [side * 0.26, -1.34, 0.05], [0, side * 0.3, 0], [1, 1.15, 0.95]));
    arm.add(part(new THREE.BoxGeometry(0.05, 0.3, 0.05), ember, [side * 0.23, -1.3, 0.31], [0, 0, -0.32]));
    arm.add(part(new THREE.BoxGeometry(0.05, 0.22, 0.05), ember, [side * 0.31, -1.42, 0.29], [0, 0, 0.5]));
    arm.add(halo(ctx, 0xff8a44, 0.45, 0.9, [side * 0.26, -1.36, 0.24]));
    for (const finger of [-1.5, -0.5, 0.5, 1.5] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.055, 0.3, 4),
        charred,
        [side * 0.26 + finger * 0.065, -1.52, 0.12 + Math.abs(finger) * 0.03],
        [Math.PI - 0.4, 0, finger * 0.18],
      ));
    }
    group.add(arm);
  }

  // 双腿：两根烧黑的粗木桩
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.42, 0.78, 0]);
    leg.add(part(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 7), wood, [0, -0.34, 0]));
    leg.add(part(new THREE.CylinderGeometry(0.28, 0.3, 0.2, 7), charred, [0, -0.66, 0]));
    for (let toe = -1; toe <= 1; toe++) {
      leg.add(part(new THREE.ConeGeometry(0.075, 0.26, 4), charred, [toe * 0.13, -0.72, 0.18], [Math.PI * 0.45, 0, toe * 0.18]));
    }
    group.add(leg);
  }

  // 背上捆着的三根火把料
  for (const [dx, dz, tilt] of [
    [-0.2, -0.45, 0.28],
    [0.16, -0.52, -0.24],
    [0.02, -0.4, 0.06],
  ] as const) {
    body.add(part(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 5), woodDark, [dx, 1.72, dz], [-0.3, 0, tilt]));
    body.add(part(new THREE.ConeGeometry(0.075, 0.16, 4), emberDim, [dx, 2.02, dz - 0.1], [-0.3, 0, tilt]));
  }

  // 环绕的火星（取代旧版碎石）
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  orbit.position.y = 1.85;
  group.add(orbit);
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2;
    orbit.add(part(
      new THREE.TetrahedronGeometry(0.09, 0),
      emberDim,
      [Math.cos(angle) * 1.1, Math.sin(angle * 2.1) * 0.3, Math.sin(angle) * 1.1],
      [angle, angle * 0.6, 0],
    ));
  }

  group.add(halo(ctx, 0xff9a4a, 0.22, 3.5, [0, 1.5, 0]));
  return { group, height: 0 };
}

// ------------------------------------------------------------ 首领 3：石脊兽

/**
 * 碎石峡谷的石脊兽：一只用指节撑地走路的岩石野兽。
 * 前肢粗、后腿短、头低伏在前方，背上一排石板脊刺，石缝里长着发光的苔藓。
 * 走路时身体的起伏由两条前臂带动，看着就像在石堆上爬。
 */
function buildBoss3(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.boss3;

  const rock = surface(def.color, { roughness: 0.94, flat: true, emissive: 0x1b241f, emissiveIntensity: 0.3 });
  const rockDark = surface(0x4d574f, { roughness: 0.96, flat: true });
  const rockLight = surface(0x9ba49b, { roughness: 0.9, flat: true });
  const lichen = surface(0x5f7d4a, { roughness: 0.95 });
  const crystal = surface(0x9fe0c8, { emissive: 0x55d6a8, emissiveIntensity: 1.1, roughness: 0.32, flat: true });
  const eye = new THREE.MeshBasicMaterial({ color: 0xd6ffe4 });

  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // 躯干：一块大岩体，上再叠一块肩岩，腹部露出浅色岩层
  body.add(part(new THREE.IcosahedronGeometry(0.9, 0), rock, [0, 1.36, 0], [0, 0.3, 0], [1.12, 0.94, 1.26]));
  body.add(part(new THREE.IcosahedronGeometry(0.52, 0), rockLight, [0, 1.84, 0.04], [0.3, 0, 0], [1.45, 0.62, 1.05]));
  body.add(part(new THREE.SphereGeometry(0.58, 12, 8), lichen, [0, 0.94, 0.22], [0, 0, 0], [0.95, 0.4, 0.9]));

  // 背脊：一排石板刺，中间最高，两侧依次变矮；石缝里透出苔光
  for (let index = 0; index < 6; index++) {
    const t = index / 5;
    const height = 0.34 + Math.sin(t * Math.PI) * 0.5;
    body.add(part(
      new THREE.ConeGeometry(0.18 + height * 0.2, height, 3),
      index % 2 ? rockDark : rock,
      [0, 2.06 + Math.sin(t * Math.PI) * 0.24, 0.62 - index * 0.34],
      [-0.32, index * 0.5, 0],
      [1.55, 1, 0.5],
    ));
    body.add(part(new THREE.SphereGeometry(0.07, 6, 4), crystal, [0, 1.96 + Math.sin(t * Math.PI) * 0.18, 0.7 - index * 0.34]));
  }
  // 岩缝里的苔藓块
  for (const [dx, dy, dz, size] of [
    [-0.44, 1.96, 0.14, 0.2],
    [0.5, 1.9, -0.12, 0.17],
    [0.1, 2.02, -0.34, 0.15],
    [-0.62, 1.5, 0.34, 0.13],
  ] as const) {
    body.add(part(new THREE.SphereGeometry(size, 7, 6), lichen, [dx, dy, dz], [0.2, 0, 0.2], [1.2, 0.6, 1.1]));
  }

  // 头：一颗前伸的岩石兽头，眼睛是眼窝里两点幽光，獠牙从下颌往上翻
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.34, 1.18);
  body.add(head);
  head.add(part(new THREE.IcosahedronGeometry(0.55, 0), rockDark, [0, 0.02, 0], [0.14, 0.22, 0], [1.12, 0.86, 1.1]));
  // 口鼻部：向前伸出的岩块
  head.add(part(new THREE.IcosahedronGeometry(0.3, 0), rock, [0, -0.18, 0.42], [0.16, 0.4, 0], [1.3, 0.72, 1.15]));
  head.add(part(new THREE.BoxGeometry(0.44, 0.14, 0.3), rockDark, [0, -0.4, 0.24], [0.1, 0, 0]));
  // 眉岩：一条窄檐，眼睛躲在它下面的阴影里
  head.add(part(new THREE.BoxGeometry(0.68, 0.13, 0.24), rockLight, [0, 0.28, 0.3], [-0.2, 0, 0.04]));
  for (const side of [-1, 1] as const) {
    head.add(part(new THREE.SphereGeometry(0.14, 8, 6), surface(0x232a26, { roughness: 0.96 }), [side * 0.19, 0.08, 0.38], [0, 0, 0], [1, 1, 0.6]));
    head.add(part(new THREE.SphereGeometry(0.05, 8, 6), eye, [side * 0.19, 0.08, 0.46]));
    // 獠牙：从下颌两侧往上翻
    head.add(part(new THREE.ConeGeometry(0.06, 0.36, 4), rockLight, [side * 0.27, -0.2, 0.4], [-0.35, 0, side * -0.4]));
    // 耳后的碎岩片
    head.add(part(new THREE.ConeGeometry(0.13, 0.3, 3), rockDark, [side * 0.45, 0.18, -0.1], [-0.2, 0, side * -0.9], [1, 0.7, 0.5]));
  }
  head.add(part(new THREE.ConeGeometry(0.07, 0.26, 4), crystal, [0, 0.14, 0.5], [-0.4, 0, 0]));
  head.add(halo(ctx, 0xc8ffe0, 0.3, 0.8, [0, 0.08, 0.48]));

  // 前肢：肩 → 肘 → 小臂 → 指节撑地，指节是整只兽最重的体块
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 1.0, 1.7, 0.38]);
    arm.add(part(new THREE.CylinderGeometry(0.24, 0.3, 0.62, 6), rock, [side * 0.1, -0.3, 0], [0, 0, side * -0.12]));
    arm.add(part(new THREE.IcosahedronGeometry(0.24, 0), rockDark, [side * 0.16, -0.62, 0.02], [0.3, 0.4, 0]));
    arm.add(part(new THREE.CylinderGeometry(0.26, 0.29, 0.52, 6), rock, [side * 0.19, -0.94, 0.08], [-0.24, 0, side * -0.05]));
    // 前臂贴几块碎石板，打散圆柱的规整感
    arm.add(part(new THREE.IcosahedronGeometry(0.17, 0), rockLight, [side * 0.34, -0.86, 0.14], [0.4, 0.6, 0], [1, 0.8, 0.7]));
    arm.add(part(new THREE.IcosahedronGeometry(0.13, 0), rockDark, [side * 0.06, -1.06, 0.2], [0.2, 0.3, 0], [1, 0.9, 0.6]));
    arm.add(part(new THREE.ConeGeometry(0.08, 0.32, 3), rockLight, [side * 0.3, -0.66, -0.14], [-1.1, 0, side * 0.4]));
    // 指节：一块压扁的大石头
    arm.add(part(new THREE.IcosahedronGeometry(0.34, 0), rockDark, [side * 0.2, -1.24, 0.16], [0.2, side * 0.4, 0], [1.1, 0.88, 1.2]));
    arm.add(part(new THREE.SphereGeometry(0.16, 8, 6), lichen, [side * 0.2, -1.06, 0.24], [0, 0, 0], [1.2, 0.5, 1.1]));
    for (const finger of [-1, 0, 1] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.065, 0.24, 4),
        rockLight,
        [side * 0.2 + finger * 0.11, -1.32, 0.42],
        [1.15, 0, finger * 0.2],
      ));
    }
    group.add(arm);
  }

  // 后腿：短粗，脚掌外翻
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.5, 0.86, -0.5]);
    leg.add(part(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 6), rock, [0, -0.2, 0]));
    leg.add(part(new THREE.IcosahedronGeometry(0.28, 0), rockDark, [0, -0.46, 0.06], [0, 0.2, 0], [1.1, 0.72, 1.25]));
    for (const toe of [-1, 0, 1] as const) {
      leg.add(part(new THREE.ConeGeometry(0.06, 0.2, 4), rockLight, [toe * 0.11, -0.5, 0.26], [1.3, 0, toe * 0.2]));
    }
    group.add(leg);
  }

  // 环绕的碎石
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  orbit.position.y = 1.85;
  group.add(orbit);
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2;
    orbit.add(part(
      new THREE.IcosahedronGeometry(0.1, 0),
      index % 2 ? rockLight : rockDark,
      [Math.cos(angle) * 1.15, Math.sin(angle * 1.8) * 0.28, Math.sin(angle) * 1.15],
      [angle, angle * 0.8, 0],
    ));
  }

  group.add(halo(ctx, 0x9fe0c8, 0.18, 3.3, [0, 1.2, 0]));
  return { group, height: 0 };
}

// ---------------------------------------------------------- 首领 4：霜壳巨像

/**
 * 霜寒祭坛的霜壳巨像：一只罩着厚冰壳的甲虫。
 * 壳是分节的多瓣冰甲，边缘垂着冰棱，背上长着晶体簇；
 * 壳前缘故意掀起来，露出一张四只眼的脸和一对向外弯的冰颚。
 */
function buildBoss4(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();
  const def = ENEMIES.boss4;

  const ice = surface(0x86bed3, { roughness: 0.34, flat: true, emissive: def.accent, emissiveIntensity: 0.26 });
  const iceDark = surface(0x4e7690, { roughness: 0.46, flat: true });
  const iceDeep = surface(0x2f4e5e, { roughness: 0.62 });
  const snow = surface(0xe8f4fa, { roughness: 0.82, flat: true });
  const crystal = surface(0x9fe8ff, { emissive: 0x63d2ff, emissiveIntensity: 1.2, roughness: 0.24, flat: true });
  const eye = new THREE.MeshBasicMaterial({ color: 0xe8fbff });
  const voidMaterial = surface(0x14222a, { roughness: 0.95 });

  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // 壳下软体：深色，让冰壳不是悬空的
  body.add(part(new THREE.SphereGeometry(0.8, 12, 10), iceDeep, [0, 1.0, 0.04], [0, 0, 0], [1.05, 0.74, 1.04]));
  // 冰壳：半球顶，比软体大一圈，前缘向上掀起
  body.add(part(
    new THREE.SphereGeometry(0.92, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    ice,
    [0, 1.3, 0],
    [-0.12, 0, 0],
    [1.18, 1.08, 1.18],
  ));
  // 三道分节沟：半径贴着壳面算，箍在外面才看得见
  for (const [ry, radius, scale, depth] of [
    [1.4, 1.0, 1.06, 0.07],
    [1.7, 0.92, 1.09, 0.065],
    [1.95, 0.8, 1.03, 0.055],
  ] as const) {
    body.add(part(new THREE.TorusGeometry(radius, depth, 5, 22), iceDark, [0, ry, 0], [Math.PI / 2, 0, 0], [scale, 1, scale]));
  }
  // 壳沿：一圈长短不一的冰棱，正面的更长
  for (let index = 0; index < 13; index++) {
    const angle = (index / 13) * Math.PI * 2 + 0.12;
    const front = Math.cos(angle) > 0.15 ? 1.5 : 1;
    const length = (0.2 + (index % 3) * 0.1) * front;
    body.add(part(
      new THREE.ConeGeometry(0.075, length, 4),
      index % 2 ? crystal : ice,
      [Math.cos(angle) * 1.08, 1.24 - length * 0.34, Math.sin(angle) * 1.08],
      [Math.PI, 0, Math.cos(angle) * 0.22],
    ));
  }
  // 壳顶积雪：只留两片，压住大面积浅蓝
  for (const [dx, dy, dz, size] of [
    [-0.34, 2.22, 0.12, 0.3],
    [0.28, 2.18, -0.3, 0.24],
  ] as const) {
    body.add(part(new THREE.SphereGeometry(size, 8, 6), snow, [dx, dy, dz], [0.12, 0, 0], [1.2, 0.36, 1.05]));
  }
  // 背上的晶体簇：立在壳顶后段，从俯视看是最亮的一笔
  for (const [dx, dy, dz, height, tilt] of [
    [-0.4, 2.12, -0.4, 0.66, 0.34],
    [0.02, 2.2, -0.52, 0.82, -0.05],
    [0.4, 2.08, -0.34, 0.56, -0.36],
    [-0.12, 2.06, -0.7, 0.46, 0.12],
  ] as const) {
    body.add(part(new THREE.OctahedronGeometry(0.16, 0), crystal, [dx, dy + height * 0.42, dz], [tilt, tilt * 0.6, 0], [1, height / 0.34, 1]));
  }
  body.add(halo(ctx, 0x9fe8ff, 0.34, 2.2, [0, 2.14, -0.46]));

  // 脸：探在壳前缘外侧，四只眼 + 一对口器 + 冰眉
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.08, 1.1);
  body.add(head);
  head.add(part(new THREE.SphereGeometry(0.46, 12, 10), iceDeep, [0, 0.02, -0.1], [0, 0, 0], [1.1, 0.86, 0.8]));
  head.add(part(new THREE.SphereGeometry(0.4, 12, 10), voidMaterial, [0, 0, 0.06], [0, 0, 0], [1.02, 0.82, 0.62]));
  // 冰眉：压在眼睛上方，把脸切成“壳下的暗处”
  head.add(part(new THREE.ConeGeometry(0.56, 0.24, 3), ice, [0, 0.3, 0.16], [0.1, 0, 0], [1, 0.7, 0.55]));
  for (const side of [-1, 1] as const) {
    head.add(part(new THREE.SphereGeometry(0.11, 8, 6), eye, [side * 0.19, 0.06, 0.26]));
    head.add(part(new THREE.SphereGeometry(0.062, 8, 6), eye, [side * 0.34, -0.05, 0.18]));
    // 口器：从脸下方伸出壳外，末端带一枚冰晶
    head.add(part(new THREE.ConeGeometry(0.09, 0.52, 4), iceDark, [side * 0.19, -0.34, 0.18], [0.8, 0, side * 0.55]));
    head.add(part(new THREE.ConeGeometry(0.055, 0.34, 4), crystal, [side * 0.29, -0.22, 0.26], [0.62, 0, side * 0.72]));
  }
  head.add(halo(ctx, 0xc8f4ff, 0.42, 1.1, [0, 0.02, 0.24]));
  // 呼出的寒气
  head.add(halo(ctx, 0xd8f6ff, 0.2, 1.4, [0, -0.26, 0.3]));

  // 前肢：蟹钳，位置推到壳外
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 1.12, 1.16, 0.42]);
    arm.add(part(new THREE.SphereGeometry(0.3, 10, 8), ice, [side * 0.02, 0.06, 0], [0, 0, 0], [1.15, 0.82, 1.1]));
    arm.add(part(new THREE.CylinderGeometry(0.21, 0.25, 0.54, 7), iceDark, [side * 0.16, -0.3, 0.02], [0, 0, side * -0.32]));
    arm.add(part(new THREE.IcosahedronGeometry(0.28, 0), ice, [side * 0.34, -0.64, 0.08], [0.2, side * 0.3, 0]));
    // 上下两片钳
    arm.add(part(new THREE.ConeGeometry(0.11, 0.56, 4), ice, [side * 0.38, -0.78, 0.34], [-1.0, 0, side * 0.1]));
    arm.add(part(new THREE.ConeGeometry(0.09, 0.46, 4), iceDark, [side * 0.38, -0.92, 0.14], [-1.4, 0, side * 0.1]));
    for (const spike of [-1, 0, 1] as const) {
      arm.add(part(new THREE.ConeGeometry(0.045, 0.18, 4), crystal, [side * 0.38 + spike * 0.08, -0.52, 0.22], [0.4, 0, spike * 0.4]));
    }
    group.add(arm);
  }

  // 后腿：短的冰壳腿 + 一对侧撑腿
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.58, 0.7, -0.5]);
    leg.add(part(new THREE.CylinderGeometry(0.15, 0.19, 0.42, 6), iceDark, [0, -0.2, 0]));
    leg.add(part(new THREE.ConeGeometry(0.15, 0.26, 4), ice, [0, -0.48, 0.12], [1.2, 0, side * 0.2]));
    group.add(leg);
    group.add(part(new THREE.CylinderGeometry(0.13, 0.16, 0.4, 6), iceDark, [side * 0.96, 0.54, 0.24], [0, 0, side * 0.5]));
    group.add(part(new THREE.ConeGeometry(0.13, 0.22, 4), ice, [side * 1.1, 0.33, 0.34], [1.15, 0, side * 0.4]));
  }

  // 环绕的冰片：少而小，避免像飘着雪片
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  orbit.position.y = 1.8;
  group.add(orbit);
  for (let index = 0; index < 4; index++) {
    const angle = (index / 4) * Math.PI * 2 + 0.3;
    orbit.add(part(
      new THREE.OctahedronGeometry(0.1, 0),
      index % 2 ? crystal : ice,
      [Math.cos(angle) * 1.24, Math.sin(angle * 2) * 0.24, Math.sin(angle) * 1.24],
      [angle, angle, 0],
      [0.7, 1.5, 0.7],
    ));
  }

  group.add(halo(ctx, 0x9fe8ff, 0.2, 3.2, [0, 1.3, 0]));
  return { group, height: 0 };
}

// ---------------------------------------------------------- 首领 5：熔烬领主

/** 熔烬领主的破翼膜：一块带缺口的平面，摊平后从俯视角度看得到。 */
function wingMembrane(side: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.46, -0.12);
  shape.lineTo(0.96, 0.06);
  shape.lineTo(1.3, 0.5);
  shape.lineTo(1.16, 0.5);
  shape.lineTo(1.02, 0.94);
  shape.lineTo(0.86, 0.82);
  shape.lineTo(0.7, 1.16);
  shape.lineTo(0.56, 0.92);
  shape.lineTo(0.34, 1.1);
  shape.lineTo(0.18, 0.74);
  shape.lineTo(0.02, 0.34);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  // 摊平：形状里的 y 变成世界里的 -z（向后），x 仍是向外
  geometry.rotateX(-Math.PI / 2);
  geometry.scale(side, 1, 1);
  return geometry;
}

/**
 * 熔烬堡垒的熔烬领主：黑曜石肌理的恶魔。
 * 上半身偏亮、腹部偏暗，靠明暗把胸 / 腰 / 腿分开；
 * 胸口是一口带骨栅的炉膛，头上一对后掠弯角，背后一对破翼，尾巴从身体侧面探出来。
 */
function buildBoss5(ctx: BeastContext): BeastTemplate {
  const group = new THREE.Group();

  const hide = surface(0x47292a, { roughness: 0.76, flat: true, emissive: 0x1f0806, emissiveIntensity: 0.45 });
  const hideLight = surface(0x6b3d31, { roughness: 0.78, flat: true });
  const obsidian = surface(0x2a1d20, { roughness: 0.4, metalness: 0.2, flat: true });
  const horn = surface(0xdcc29a, { roughness: 0.58, flat: true });
  const lava = surface(0xff8a3c, { emissive: 0xff4a12, emissiveIntensity: 1.8, roughness: 0.3 });
  const lavaDim = surface(0xffab5e, { emissive: 0xc23a0e, emissiveIntensity: 0.9, roughness: 0.45 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  const wingSkin = surface(0x7a3226, { roughness: 0.84, emissive: 0x3a0c06, emissiveIntensity: 0.85, doubleSided: true });

  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // 躯干：亮的上胸 + 暗的腹部，中间一圈黑曜石鳞带
  body.add(part(new THREE.SphereGeometry(0.5, 14, 12), hide, [0, 1.28, 0], [0, 0, 0], [1.0, 1.05, 0.86]));
  body.add(part(new THREE.SphereGeometry(0.64, 14, 12), hideLight, [0, 1.96, 0.02], [0, 0, 0], [1.22, 0.94, 0.96]));
  // 腰带：一圈略外翻的黑曜石鳞片
  for (let index = 0; index < 7; index++) {
    const angle = (index / 7) * Math.PI * 2;
    body.add(part(
      new THREE.SphereGeometry(0.16, 7, 5),
      obsidian,
      [Math.cos(angle) * 0.42, 1.56, Math.sin(angle) * 0.36],
      [0, -angle, 0],
      [1.3, 0.7, 0.85],
    ));
  }
  // 胸口炉膛：黑曜石环 + 内凹暗腔 + 熔核 + 三道骨栅
  body.add(part(new THREE.TorusGeometry(0.34, 0.075, 6, 18), obsidian, [0, 2.0, 0.56], [0, 0, 0], [1, 1, 1]));
  body.add(part(new THREE.SphereGeometry(0.32, 10, 8), obsidian, [0, 2.0, 0.46], [0, 0, 0], [1, 1, 0.5]));
  body.add(part(new THREE.SphereGeometry(0.17, 12, 10), lava, [0, 1.98, 0.6]));
  body.add(halo(ctx, 0xff7a3c, 0.6, 1.7, [0, 1.98, 0.66]));
  // 骨栅：三道弯骨横在炉口前
  for (const [ry, arc, tilt] of [
    [1.86, 1.15, 0.18],
    [2.0, 1.25, 0],
    [2.14, 1.15, -0.18],
  ] as const) {
    body.add(part(new THREE.TorusGeometry(0.33, 0.033, 5, 14, Math.PI * arc), horn, [0, ry, 0.6], [0, 0, Math.PI * 0.42 + tilt]));
  }
  // 熔岩裂纹：上身正面和两侧
  for (const [dx, dy, dz, rotation] of [
    [-0.26, 1.8, 0.48, 0.5],
    [0.28, 1.88, 0.44, -0.7],
    [-0.4, 2.14, 0.3, 0.9],
    [0.42, 2.06, 0.24, -1.1],
    [0.12, 1.2, 0.4, 0.1],
  ] as const) {
    body.add(part(new THREE.BoxGeometry(0.06, 0.3, 0.04), lavaDim, [dx, dy, dz], [0, 0, rotation]));
  }
  // 肩：骨刺从黑曜石肩块上翻出来
  for (const side of [-1, 1] as const) {
    body.add(part(new THREE.SphereGeometry(0.32, 10, 8), obsidian, [side * 0.74, 2.18, 0], [0, 0, 0], [1.12, 0.86, 1.06]));
    for (const [tilt, length, dz] of [
      [0.5, 0.4, 0.16],
      [0.9, 0.5, -0.02],
      [1.25, 0.34, -0.2],
    ] as const) {
      body.add(part(new THREE.ConeGeometry(0.065, length, 4), horn, [side * (0.76 + tilt * 0.12), 2.38, dz], [0, 0, side * -tilt]));
    }
  }
  // 背脊火鬃
  for (let index = 0; index < 6; index++) {
    const size = 0.24 + Math.sin((index / 5) * Math.PI) * 0.2;
    body.add(part(
      new THREE.ConeGeometry(0.08, size, 4),
      index % 2 ? lava : lavaDim,
      [Math.sin(index) * 0.06, 2.16 - index * 0.11, -0.32 - index * 0.06],
      [-0.5, 0, 0],
    ));
  }

  // 头：黑曜石头骨 + 后掠弯角 + 火冠
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 2.66, 0.12);
  body.add(head);
  // 脖子
  body.add(part(new THREE.CylinderGeometry(0.17, 0.25, 0.26, 7), hideLight, [0, 2.46, 0.06]));
  head.add(part(new THREE.SphereGeometry(0.38, 14, 12), hideLight, [0, 0.04, 0], [0, 0, 0], [1.06, 1.0, 1.0]));
  head.add(part(new THREE.BoxGeometry(0.5, 0.12, 0.22), obsidian, [0, 0.19, 0.14], [0.26, 0, 0]));
  // 口鼻部：向前突出的一块黑曜石
  head.add(part(new THREE.IcosahedronGeometry(0.18, 0), obsidian, [0, -0.06, 0.28], [0.2, 0.3, 0], [1.2, 0.8, 1.1]));
  for (const side of [-1, 1] as const) {
    head.add(part(new THREE.SphereGeometry(0.075, 8, 6), eye, [side * 0.15, 0.04, 0.28]));
    head.add(part(new THREE.SphereGeometry(0.038, 6, 4), eye, [side * 0.27, 0.12, 0.2]));
  }
  head.add(halo(ctx, 0xffe08a, 0.5, 1.2, [0, 0.03, 0.34]));
  // 下颌 + 獠牙
  head.add(part(new THREE.BoxGeometry(0.34, 0.11, 0.26), hide, [0, -0.28, 0.1], [0.08, 0, 0]));
  for (const tx of [-0.12, -0.04, 0.04, 0.12]) {
    head.add(part(new THREE.ConeGeometry(0.032, 0.14, 4), horn, [tx, -0.2, 0.24], [Math.PI - 0.1, 0, 0]));
  }
  // 弯角：三段向后卷，根部粗，末端尖；左右张开成一个宽 V
  for (const side of [-1, 1] as const) {
    const root = new THREE.Group();
    root.position.set(side * 0.34, 0.2, -0.04);
    root.rotation.set(-0.18, 0, side * 0.72);
    let parent = root;
    for (let index = 0; index < 3; index++) {
      const radius = 0.115 - index * 0.03;
      const segment = new THREE.Group();
      segment.position.y = index === 0 ? 0 : 0.23;
      segment.rotation.set(-0.38 - index * 0.16, 0, side * 0.1);
      segment.add(part(new THREE.CylinderGeometry(radius - 0.022, radius, 0.26, 6), horn, [0, 0.13, 0]));
      parent.add(segment);
      parent = segment;
    }
    parent.add(part(new THREE.ConeGeometry(0.036, 0.26, 5), horn, [0, 0.24, 0]));
  }
  // 头顶火冠
  for (const [dx, size, tilt] of [
    [-0.15, 0.26, 0.32],
    [0.0, 0.34, 0],
    [0.15, 0.24, -0.32],
  ] as const) {
    head.add(part(new THREE.ConeGeometry(0.065, size, 4), lavaDim, [dx, 0.34, 0.02], [-0.28, 0, tilt]));
  }

  // 双臂：上臂粗、前臂裹黑曜石，末端四根长爪
  for (const side of [-1, 1] as const) {
    const arm = pivot(side < 0 ? 'armL' : 'armR', [side * 0.94, 2.1, 0.02]);
    arm.add(part(new THREE.CylinderGeometry(0.2, 0.25, 0.68, 7), hide, [side * 0.12, -0.33, 0], [0, 0, side * -0.18]));
    arm.add(part(new THREE.SphereGeometry(0.16, 8, 6), obsidian, [side * 0.2, -0.66, 0.02]));
    arm.add(part(new THREE.CylinderGeometry(0.14, 0.19, 0.58, 6), hideLight, [side * 0.24, -0.98, 0.04], [0.14, 0, side * -0.06]));
    arm.add(part(new THREE.SphereGeometry(0.14, 8, 6), obsidian, [side * 0.26, -1.26, 0.08]));
    for (const finger of [-1.2, -0.4, 0.4, 1.2] as const) {
      arm.add(part(
        new THREE.ConeGeometry(0.042, 0.34, 4),
        horn,
        [side * 0.26 + finger * 0.045, -1.4, 0.16 + Math.abs(finger) * 0.02],
        [Math.PI - 0.35, 0, finger * 0.16],
      ));
    }
    // 肘后的骨刺
    arm.add(part(new THREE.ConeGeometry(0.055, 0.28, 4), horn, [side * 0.28, -0.64, -0.18], [-0.9, 0, side * 0.3]));
    group.add(arm);
  }

  // 双腿：趾行足（大腿前倾、小腿后折、三趾带爪）
  for (const side of [-1, 1] as const) {
    const leg = pivot(side < 0 ? 'legL' : 'legR', [side * 0.38, 1.0, 0]);
    leg.add(part(new THREE.CylinderGeometry(0.21, 0.27, 0.52, 7), hide, [0, -0.24, 0.06], [0.25, 0, side * -0.1]));
    leg.add(part(new THREE.SphereGeometry(0.16, 8, 6), obsidian, [0, -0.52, 0.1]));
    leg.add(part(new THREE.CylinderGeometry(0.14, 0.19, 0.48, 6), hideLight, [0, -0.74, -0.02], [-0.45, 0, side * 0.08]));
    // 膝盖的熔火光点
    leg.add(part(new THREE.SphereGeometry(0.05, 6, 4), lavaDim, [0, -0.52, 0.2]));
    leg.add(part(new THREE.SphereGeometry(0.17, 8, 6), hideLight, [0, -0.96, 0.14], [0, 0, 0], [1.1, 0.7, 1.28]));
    for (const toe of [-1, 0, 1] as const) {
      leg.add(part(new THREE.ConeGeometry(0.055, 0.24, 4), horn, [toe * 0.12, -1.0, 0.32], [1.25, 0, toe * 0.2]));
    }
    group.add(leg);
  }

  // 破翼：翼膜平摊，两根骨梁撑着，向后外侧张开
  for (const side of [-1, 1] as const) {
    const wing = pivot(side < 0 ? 'wingL' : 'wingR', [side * 0.54, 1.86, -0.56]);
    wing.rotation.set(-0.12, side * 0.86, side * -0.08);
    wing.userData.baseY = wing.rotation.y;
    wing.add(part(wingMembrane(side), wingSkin, [0, 0, 0]));
    for (const [px, py] of [
      [0.48, -0.1],
      [0.98, 0.06],
    ] as const) {
      const length = Math.hypot(px, py);
      const angle = Math.atan2(py, px);
      wing.add(part(
        new THREE.CylinderGeometry(0.016, 0.034, length, 4),
        horn,
        [(px * side) / 2, 0.02, -py / 2],
        [0, angle, -Math.PI / 2],
      ));
    }
    // 翼尖的爪
    wing.add(part(new THREE.ConeGeometry(0.032, 0.18, 4), horn, [side * 1.3, 0.03, -0.55], [-0.7, 0, -Math.PI / 2]));
    group.add(wing);
  }

  // 尾巴：三节逐渐变细，从身体一侧探出来，尾尖一根骨刺
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0.98, -0.46);
  tail.userData.baseY = 0.85;
  tail.rotation.y = 0.85;
  let tailParent: THREE.Object3D = tail;
  for (let index = 0; index < 3; index++) {
    const segment = new THREE.Group();
    segment.position.z = index === 0 ? 0 : -0.34;
    segment.rotation.set(index === 0 ? -0.16 : -0.08, index === 0 ? 0 : 0.18, 0);
    segment.add(part(new THREE.CylinderGeometry(0.08 - index * 0.02, 0.105 - index * 0.02, 0.38, 5), hide, [0, 0, -0.18], [Math.PI / 2, 0, 0]));
    tailParent.add(segment);
    tailParent = segment;
  }
  tailParent.add(part(new THREE.ConeGeometry(0.07, 0.3, 4), horn, [0, -0.02, -0.4], [-Math.PI / 2, 0, 0]));
  body.add(tail);

  // 环绕的余烬
  const orbit = new THREE.Group();
  orbit.name = 'orbit';
  orbit.position.y = 1.95;
  group.add(orbit);
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2;
    orbit.add(part(
      new THREE.TetrahedronGeometry(0.09, 0),
      index % 2 ? lava : lavaDim,
      [Math.cos(angle) * 1.24, Math.sin(angle * 2) * 0.3, Math.sin(angle) * 1.24],
      [angle, angle * 0.7, 0],
    ));
  }

  group.add(halo(ctx, 0xff7a3c, 0.22, 3.6, [0, 1.5, 0]));
  return { group, height: 0 };
}

// ------------------------------------------------------------------ 对外入口

const BUILDERS: Record<EnemyType, (ctx: BeastContext) => BeastTemplate> = {
  wisp: buildWisp,
  wraith: buildWraith,
  thrower: buildThrower,
  boss1: buildBoss1,
  boss2: buildBoss2,
  boss3: buildBoss3,
  boss4: buildBoss4,
  boss5: buildBoss5,
};

/**
 * 建一套怪物模板。高度只统计真实网格（不含光晕 Sprite），用来给头顶血条定位。
 */
export function buildBeast(type: EnemyType, ctx: BeastContext): BeastTemplate {
  const template = BUILDERS[type](ctx);
  const bounds = new THREE.Box3();
  template.group.updateMatrixWorld(true);
  template.group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) bounds.expandByObject(mesh);
  });
  return { group: template.group, height: bounds.max.y };
}
