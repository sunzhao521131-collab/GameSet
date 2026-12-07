import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CarDef } from './Rules';

export interface CarVisual {
  readonly group: THREE.Group;
  /** 车轮和轮毂，跑起来时绕自己的 x 轴转 */
  readonly wheels: THREE.Object3D[];
}

const MODEL_FILES = ['car_hatch', 'car_coupe', 'car_super', 'car_hyper', 'traffic_van', 'traffic_truck'] as const;
type ModelName = (typeof MODEL_FILES)[number];

/**
 * 车辆工厂：加载 Forma 车模，克隆并按车漆/饰条换色；模型打不开时退回代码几何。
 * 所有克隆共享模板几何体，只 clone 需要换色的材质。
 */
export class CarFactory {
  private readonly templates = new Map<ModelName, THREE.Object3D>();
  private readonly ownedMaterials = new Set<THREE.Material>();
  private readonly ownedGeometries = new Set<THREE.BufferGeometry>();
  private loaded = false;

  async load(): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const scenes = await Promise.all(
        MODEL_FILES.map((name) => loader.loadAsync(new URL(`./models/out/${name}.glb`, import.meta.url).href)),
      );
      MODEL_FILES.forEach((name, index) => {
        this.prepareTemplate(scenes[index].scene);
        this.templates.set(name, scenes[index].scene);
      });
      this.loaded = true;
    } catch (error) {
      console.warn('[gt-fortune] 车模加载失败，使用代码几何替身', error);
      this.loaded = false;
    }
  }

  get hasModels(): boolean {
    return this.loaded;
  }

  createCar(car: CarDef): CarVisual {
    const model = this.templates.get(`car_${car.body}` as ModelName);
    const group = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    if (model) {
      const instance = model.clone(true);
      this.paint(instance, car, wheels);
      group.add(instance);
    } else {
      const fallback = buildFallbackCar(car);
      group.add(fallback.group);
      wheels.push(...fallback.wheels);
      for (const geometry of fallback.geometries) this.ownedGeometries.add(geometry);
      for (const material of fallback.materials) this.ownedMaterials.add(material);
    }
    group.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = false;
      }
    });
    return { group, wheels };
  }

  createTraffic(kind: 'van' | 'truck', color: number): CarVisual {
    const model = this.templates.get(kind === 'van' ? 'traffic_van' : 'traffic_truck');
    const group = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    if (model) {
      const instance = model.clone(true);
      this.paintTraffic(instance, color, wheels);
      group.add(instance);
    } else {
      const fallback = buildFallbackTraffic(kind, color);
      group.add(fallback.group);
      wheels.push(...fallback.wheels);
      for (const geometry of fallback.geometries) this.ownedGeometries.add(geometry);
      for (const material of fallback.materials) this.ownedMaterials.add(material);
    }
    group.traverse((node) => {
      if (node instanceof THREE.Mesh) node.castShadow = true;
    });
    return { group, wheels };
  }

  /** 把车轮几何平移到自己的轮心，节点位置补回原坐标，这样 rotation.x 才是原地转 */
  private prepareTemplate(root: THREE.Object3D): void {
    const center = new THREE.Vector3();
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (/^(wheel|rim)_/.test(node.name.toLowerCase())) {
        node.geometry.computeBoundingBox();
        const box = node.geometry.boundingBox;
        if (box) {
          box.getCenter(center);
          node.geometry.translate(-center.x, -center.y, -center.z);
          node.geometry.computeBoundingSphere();
          node.position.copy(center);
        }
      }
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        const name = material.name.toLowerCase();
        if (name.includes('lamp')) {
          material.emissive.setHex(0xfff2d8);
          material.emissiveIntensity = 0.55;
        } else if (name.includes('tail')) {
          material.emissive.setHex(0xff1a2a);
          material.emissiveIntensity = 0.7;
        } else if (name.includes('glass')) {
          material.metalness = 0.55;
          material.roughness = 0.06;
          material.envMapIntensity = 1.5;
        } else if (name.includes('trim') || name.includes('steel')) {
          material.envMapIntensity = 0.45;
          material.roughness = Math.max(material.roughness, 0.45);
        }
      }
    });
  }

  dispose(): void {
    for (const material of this.ownedMaterials) material.dispose();
    for (const geometry of this.ownedGeometries) geometry.dispose();
    this.ownedMaterials.clear();
    this.ownedGeometries.clear();
    for (const template of this.templates.values()) {
      template.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          for (const material of materials) material.dispose();
        }
      });
    }
    this.templates.clear();
  }

  /** 克隆材质、换车漆和饰条，收集车轮节点 */
  private paint(instance: THREE.Object3D, car: CarDef, wheels: THREE.Object3D[]): void {
    instance.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const name = node.name.toLowerCase();
      if (/^(wheel|rim)_/.test(name)) wheels.push(node);
      const isArray = Array.isArray(node.material);
      const source = isArray ? node.material : [node.material];
      const mapped = (source as THREE.Material[]).map((material) => {
        const materialName = material.name.toLowerCase();
        if (!materialName.includes('paint') && !materialName.includes('neon') && !materialName.includes('rim')) return material;
        if (materialName.includes('paint')) {
          const paint = new THREE.MeshPhysicalMaterial({
            color: car.paint,
            metalness: car.tier >= 4 ? 0.62 : 0.42,
            roughness: car.tier >= 4 ? 0.24 : 0.38,
            clearcoat: 0.9,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.2,
          });
          paint.name = 'paint';
          this.ownedMaterials.add(paint);
          return paint;
        }
        const cloned = material.clone();
        this.ownedMaterials.add(cloned);
        if (cloned instanceof THREE.MeshStandardMaterial) {
          if (materialName.includes('rim')) {
            cloned.color.setHex(car.accent);
            cloned.metalness = 0.9;
            cloned.roughness = 0.18;
            cloned.emissive.setHex(car.accent);
            cloned.emissiveIntensity = 0.12;
          } else {
            cloned.color.setHex(0x2ee6ff);
            cloned.emissive.setHex(0x2ee6ff);
            cloned.emissiveIntensity = 1.0;
            cloned.toneMapped = false;
          }
        }
        return cloned;
      });
      node.material = isArray ? mapped : mapped[0];
    });
  }

  private paintTraffic(instance: THREE.Object3D, color: number, wheels: THREE.Object3D[]): void {
    instance.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (/^(wheel|rim)_/.test(node.name.toLowerCase())) wheels.push(node);
      const isArray = Array.isArray(node.material);
      const source = isArray ? node.material : [node.material];
      const mapped = (source as THREE.Material[]).map((material) => {
        if (!material.name.toLowerCase().includes('paint')) return material;
        const cloned = material.clone();
        this.ownedMaterials.add(cloned);
        if (cloned instanceof THREE.MeshStandardMaterial) {
          cloned.color.setHex(color);
          cloned.metalness = 0.2;
          cloned.roughness = 0.55;
        }
        return cloned;
      });
      node.material = isArray ? mapped : mapped[0];
    });
  }
}

interface FallbackCar {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

/** 车模加载失败时的替身：低多边形盒子车，配色仍然跟着车走 */
function buildFallbackCar(car: CarDef): FallbackCar {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const wheels: THREE.Mesh[] = [];
  const group = new THREE.Group();
  const hyper = car.body === 'hyper';
  const hatch = car.body === 'hatch';
  const width = hyper ? 2.0 : hatch ? 1.8 : 1.9;
  const length = hyper ? 4.4 : hatch ? 3.9 : 4.2;
  const bodyHeight = hatch ? 0.85 : hyper ? 0.55 : 0.62;
  const paint = new THREE.MeshStandardMaterial({ color: car.paint, metalness: 0.5, roughness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1420, metalness: 0.4, roughness: 0.12 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.6, roughness: 0.5 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd76a, emissiveIntensity: 1.4 });
  materials.push(paint, glass, trim, lamp);

  const bodyGeometry = new THREE.BoxGeometry(width, bodyHeight, length);
  const body = new THREE.Mesh(bodyGeometry, paint);
  body.position.y = 0.35 + bodyHeight / 2;
  geometries.push(bodyGeometry);
  group.add(body);

  const cabinGeometry = new THREE.BoxGeometry(width * 0.78, hatch ? 0.6 : 0.45, length * 0.42);
  const cabin = new THREE.Mesh(cabinGeometry, glass);
  cabin.position.set(0, 0.35 + bodyHeight + (hatch ? 0.28 : 0.2), hatch ? -0.1 : -0.35);
  geometries.push(cabinGeometry);
  group.add(cabin);

  const wingGeometry = new THREE.BoxGeometry(width * 0.95, 0.06, 0.34);
  const wing = new THREE.Mesh(wingGeometry, trim);
  wing.position.set(0, 0.35 + bodyHeight + (hyper ? 0.42 : 0.22), length * 0.42);
  geometries.push(wingGeometry);
  group.add(wing);

  const wheelGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 14);
  wheelGeometry.rotateZ(Math.PI / 2);
  geometries.push(wheelGeometry);
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9 });
  materials.push(wheelMaterial);
  for (const x of [-width / 2 + 0.06, width / 2 - 0.06]) {
    for (const z of [-length * 0.31, length * 0.31]) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.position.set(x, 0.36, z);
      wheel.name = 'wheel_f';
      wheels.push(wheel);
      group.add(wheel);
    }
  }

  const lampGeometry = new THREE.BoxGeometry(0.4, 0.1, 0.08);
  geometries.push(lampGeometry);
  for (const x of [-width * 0.3, width * 0.3]) {
    const light = new THREE.Mesh(lampGeometry, lamp);
    light.position.set(x, 0.35 + bodyHeight * 0.6, -length / 2 - 0.01);
    group.add(light);
  }
  return { group, wheels, geometries, materials };
}

function buildFallbackTraffic(kind: 'van' | 'truck', color: number): FallbackCar {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const wheels: THREE.Mesh[] = [];
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.6 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1c1f26, metalness: 0.4, roughness: 0.6 });
  materials.push(paint, trim);
  const width = kind === 'truck' ? 2.3 : 2.0;
  const length = kind === 'truck' ? 6.4 : 4.8;
  const boxGeometry = new THREE.BoxGeometry(width, kind === 'truck' ? 1.6 : 1.4, length * (kind === 'truck' ? 0.62 : 0.7));
  const cargo = new THREE.Mesh(boxGeometry, paint);
  cargo.position.set(0, 1.15, length * (kind === 'truck' ? 0.18 : 0.05));
  geometries.push(boxGeometry);
  group.add(cargo);
  const cabGeometry = new THREE.BoxGeometry(width * 0.92, kind === 'truck' ? 1.3 : 1.0, length * 0.3);
  const cab = new THREE.Mesh(cabGeometry, trim);
  cab.position.set(0, kind === 'truck' ? 0.95 : 0.8, -length * 0.38);
  geometries.push(cabGeometry);
  group.add(cab);
  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
  wheelGeometry.rotateZ(Math.PI / 2);
  geometries.push(wheelGeometry);
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9 });
  materials.push(wheelMaterial);
  for (const x of [-width / 2 + 0.06, width / 2 - 0.06]) {
    for (const z of [-length * 0.3, length * 0.3]) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.position.set(x, 0.42, z);
      group.add(wheel);
      wheels.push(wheel);
    }
  }
  return { group, wheels, geometries, materials };
}
