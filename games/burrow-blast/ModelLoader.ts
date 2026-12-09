import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const cache = new Map<string, Promise<THREE.Group>>();

/**
 * 加载 Forma 导出的 GLB，同一个 URL 只请求一次。
 * 拿回来的是模板，要 cloneModel 之后再用。
 */
export function loadModel(url: string): Promise<THREE.Group> {
  const hit = cache.get(url);
  if (hit) return hit;
  const promise = new Promise<THREE.Group>((resolve, reject) => {
    new GLTFLoader().load(url, (gltf) => resolve(gltf.scene), undefined, (error) => reject(error));
  });
  cache.set(url, promise);
  return promise;
}

/**
 * 复制一份模型实例，材质独立——受击闪/减速染色不能串到别的敌人身上。
 * Forma 导出的颜色是按线性空间写的，这里当成 sRGB 校正一次（只改克隆体，不动模板），
 * 否则整只怪物会被冲成惨白。
 */
export function cloneModel(template: THREE.Object3D): THREE.Group {
  const clone = template.clone(true);
  clone.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material;
    const list = Array.isArray(material) ? material : material ? [material] : [];
    const copies = list.map((item) => {
      const copy = item.clone() as THREE.MeshStandardMaterial;
      if (copy.color) copy.color.convertSRGBToLinear();
      if (copy.emissive) copy.emissive.convertSRGBToLinear();
      return copy;
    });
    mesh.material = Array.isArray(material) ? copies : copies[0];
  });
  return clone as THREE.Group;
}

/** 把模型上所有标准材质收进来，方便统一做受击闪 */
export function collectMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const out: THREE.MeshStandardMaterial[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      if ((material as THREE.MeshStandardMaterial).isMeshStandardMaterial) out.push(material as THREE.MeshStandardMaterial);
    }
  });
  return out;
}

/** Forma 模型是 Y-up、面朝 −Z；绕 Y 转 −90° 让它面朝屏幕右方 +X */
export function faceModel(model: THREE.Object3D, direction: 1 | -1): void {
  model.rotation.y = direction >= 0 ? -Math.PI / 2 : Math.PI / 2;
}
