/**
 * 战场：竖屏单屏固定镜头。顶部为怪群生成区，中部开阔战场，底部英雄平台一排 5 格。
 * 负责正交相机取景（竖屏基准 / 横屏 letterbox）、章节主题地面与装饰、防线与英雄格。
 */
import * as THREE from 'three';

/** 场地半宽（格）。世界单位 = 格 */
export const ARENA_HALF_WIDTH = 5;
/** 怪物生成线（顶部） */
export const SPAWN_Z = -10.5;
/** 防线（怪物越过即扣血） */
export const LINE_Z = 5.2;
/** 英雄站位行 */
export const HERO_Z = 6.3;
/** 英雄格的 5 个横坐标 */
export const HERO_SLOTS_X = [-4, -2, 0, 2, 4] as const;
/** 取景需要覆盖的世界范围（收窄一点，让角色在屏幕上更大更清楚） */
const VIEW_WIDTH = ARENA_HALF_WIDTH * 2 + 0.7;
const VIEW_Z_SPAN = 19;
const VIEW_CENTER_Z = (SPAWN_Z + HERO_Z) / 2;

export interface Registry {
  track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T;
}

/** 章节主题参数（来自 data/monsters.ts 的 ChapterDef） */
export interface ChapterTheme {
  readonly ground: number;
  readonly fog: number;
  readonly accent: number;
  readonly lava?: boolean;
}

export class Battlefield {
  readonly root = new THREE.Group();
  private readonly registry: Registry;
  private readonly ground: THREE.Mesh;
  private readonly groundMat: THREE.MeshStandardMaterial;
  private readonly lineBar: THREE.Mesh;
  private readonly lineMat: THREE.MeshStandardMaterial;
  private readonly pedestals: THREE.Group[] = [];
  private readonly props: THREE.Group = new THREE.Group();

  constructor(scene: THREE.Scene, registry: Registry) {
    this.registry = registry;
    scene.add(this.root);

    this.groundMat = registry.track(new THREE.MeshStandardMaterial({ color: 0x2e4a30, roughness: 0.9 }));
    const groundGeo = registry.track(new THREE.PlaneGeometry(VIEW_WIDTH + 8, VIEW_Z_SPAN + 8));
    this.ground = new THREE.Mesh(groundGeo, this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.set(0, 0, VIEW_CENTER_Z);
    this.ground.receiveShadow = true;
    this.root.add(this.ground);

    // 防线：一条发光的横杆
    this.lineMat = registry.track(
      new THREE.MeshStandardMaterial({ color: 0x3cd8ff, emissive: 0x2ab0e0, emissiveIntensity: 0.9 }),
    );
    const lineGeo = registry.track(new THREE.BoxGeometry(VIEW_WIDTH, 0.14, 0.22));
    this.lineBar = new THREE.Mesh(lineGeo, this.lineMat);
    this.lineBar.position.set(0, 0.22, LINE_Z);
    this.root.add(this.lineBar);

    // 5 个英雄格底座
    const pedestalGeo = registry.track(new THREE.CylinderGeometry(0.55, 0.62, 0.18, 14));
    const pedestalMat = registry.track(
      new THREE.MeshStandardMaterial({ color: 0x24304a, roughness: 0.7, metalness: 0.15 }),
    );
    for (const x of HERO_SLOTS_X) {
      const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
      pedestal.position.set(x, 0.09, HERO_Z);
      pedestal.receiveShadow = true;
      this.root.add(pedestal);
      const ring = new THREE.Group();
      ring.position.set(x, 0, HERO_Z);
      this.root.add(ring);
      this.pedestals.push(ring);
    }

    // 侧边界
    const railMat = registry.track(
      new THREE.MeshStandardMaterial({ color: 0x3a4864, emissive: 0x1c2740, emissiveIntensity: 0.6 }),
    );
    const railGeo = registry.track(new THREE.BoxGeometry(0.3, 0.5, VIEW_Z_SPAN + 4));
    const railL = new THREE.Mesh(railGeo, railMat);
    railL.position.set(-ARENA_HALF_WIDTH - 0.35, 0.25, VIEW_CENTER_Z);
    const railR = new THREE.Mesh(railGeo, railMat);
    railR.position.set(ARENA_HALF_WIDTH + 0.35, 0.25, VIEW_CENTER_Z);
    this.root.add(railL, railR);
    this.root.add(this.props);
  }

  /** 应用章节主题：换地面颜色 / 雾色，重铺装饰 */
  applyTheme(scene: THREE.Scene, theme: ChapterTheme): void {
    this.groundMat.color.setHex(theme.ground);
    if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(theme.fog);
    if (scene.background instanceof THREE.Color) scene.background.setHex(theme.fog);
    this.lineMat.color.setHex(theme.lava ? 0xffa03c : 0x3cd8ff);
    this.lineMat.emissive.setHex(theme.lava ? 0xe07818 : 0x2ab0e0);
    this.rebuildProps(theme);
  }

  /** 章节装饰：随机散布的原创几何小景 */
  private rebuildProps(theme: ChapterTheme): void {
    for (const child of [...this.props.children]) {
      this.props.remove(child);
    }
    const accent = new THREE.Color(theme.accent);
    const mat = this.registry.track(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.8 }));
    const coneGeo = this.registry.track(new THREE.ConeGeometry(0.3, 1.0, 6));
    const rockGeo = this.registry.track(new THREE.DodecahedronGeometry(0.28));
    const count = theme.lava ? 8 : 14;
    for (let i = 0; i < count; i += 1) {
      const geo = theme.lava ? rockGeo : i % 3 === 0 ? rockGeo : coneGeo;
      const prop = new THREE.Mesh(geo, mat);
      // 只放在战场两侧和顶部生成区，不挡战斗
      const side = i % 2 === 0 ? -1 : 1;
      prop.position.set(
        side * (ARENA_HALF_WIDTH - 0.4) * (0.82 + Math.random() * 0.16),
        0.3,
        SPAWN_Z + Math.random() * (VIEW_Z_SPAN - 4),
      );
      prop.rotation.y = Math.random() * Math.PI;
      this.props.add(prop);
    }
    if (theme.lava) {
      // 熔岩裂纹：地面上的发光细条
      const crackMat = this.registry.track(
        new THREE.MeshStandardMaterial({ color: 0xff5a20, emissive: 0xff3808, emissiveIntensity: 1.2 }),
      );
      const crackGeo = this.registry.track(new THREE.PlaneGeometry(0.5, 4));
      for (let i = 0; i < 5; i += 1) {
        const crack = new THREE.Mesh(crackGeo, crackMat);
        crack.rotation.x = -Math.PI / 2;
        crack.rotation.z = (Math.random() - 0.5) * 1.2;
        crack.position.set((Math.random() * 2 - 1) * ARENA_HALF_WIDTH * 0.8, 0.02, SPAWN_Z + 2 + Math.random() * 12);
        this.props.add(crack);
      }
    }
  }

  /** 按画布宽高比取景：竖屏以宽度为基准，横屏 letterbox 居中 */
  frameCamera(camera: THREE.OrthographicCamera, aspect: number): void {
    const neededAspect = VIEW_WIDTH / (VIEW_Z_SPAN * 0.82);
    let halfW: number;
    let halfH: number;
    if (aspect < neededAspect) {
      // 竖屏：保证场地横向完整，纵向多留
      halfW = VIEW_WIDTH / 2;
      halfH = halfW / aspect;
    } else {
      // 横屏：保证场地纵向完整，左右 letterbox
      halfH = (VIEW_Z_SPAN * 0.82) / 2;
      halfW = halfH * aspect;
    }
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }

  /** 正交相机的固定位置：从正后上方 60° 俯视 */
  static setupCamera(camera: THREE.OrthographicCamera): void {
    const elevation = Math.PI / 3; // 60°
    const dist = 40;
    camera.position.set(0, Math.sin(elevation) * dist, VIEW_CENTER_Z + Math.cos(elevation) * dist);
    camera.lookAt(0, 0, VIEW_CENTER_Z);
    camera.updateProjectionMatrix();
  }
}
