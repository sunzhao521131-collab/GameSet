import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Forma 编译出来的模型（models/out/*.glb）。游戏一开始全部加载好，之后换关不用再等。
 * 路径按仓库的约定写成 new URL(…, import.meta.url)，构建后会带上哈希。
 */

export type ModelName =
  | 'arena'
  | 'player'
  | 'snake-head'
  | 'snake-segment'
  | 'snake-tail'
  | 'mystery-box'
  | 'crate'
  | 'crystal'
  | 'orb'
  | 'tree'
  | 'bush'
  | 'rock';

export type Models = Record<ModelName, THREE.Group>;

const MODEL_NAMES: readonly ModelName[] = [
  'arena',
  'player',
  'snake-head',
  'snake-segment',
  'snake-tail',
  'mystery-box',
  'crate',
  'crystal',
  'orb',
  'tree',
  'bush',
  'rock',
];

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    MODEL_NAMES.map(async (name) => {
      const { scene } = await loader.loadAsync(new URL(`./models/out/${name}.glb`, import.meta.url).href);
      // 模型里每个部件都要投影、接收阴影
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      return [name, scene] as const;
    }),
  );
  return Object.fromEntries(entries) as Models;
}
