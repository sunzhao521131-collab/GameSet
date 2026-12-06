import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { createCharacterController, type CharacterController } from './character-animation.js';

/** Ground coordinates are (x, z); angles are radians around the vertical Y axis. */
export interface RenderObject {
  id: string | number;
  x: number;
  z: number;
  rotation?: number;
}

export interface RenderCharacter extends RenderObject {
  moving?: boolean;
}

export type RenderWeaponId =
  | 'pistol' | 'uzi' | 'shotgun' | 'baseball_bat' | 'grenade'
  | 'rocket_launcher' | 'rail_gun' | 'charge_pack' | 'claymore' | 'landmine';
export type RenderZombieKind = 'zombie' | 'strong_zombie' | 'fast_zombie' | 'red_demon';

export interface RenderPlayer extends RenderCharacter {
  /** Set false to hide the attached pistol. Defaults to true. */
  pistol?: boolean;
  /** Currently equipped weapon; overrides the pistol flag when present. */
  weapon?: 'unarmed' | RenderWeaponId;
  /** Defaults to player2 for numeric player id 2, player otherwise. */
  model?: 'player' | 'player2';
}

/** Ground weapon pickup; id must be stable while the pickup exists. */
export interface RenderPickup extends RenderObject {
  /** Weapon model shown on the ground. Defaults to pistol. */
  model?: RenderWeaponId;
  /** Draw the yellow pickup ring. Defaults to true. */
  marker?: boolean;
  /** Lay the model nearly flat on the ground for placed explosives. */
  flat?: boolean;
  /** Pulsing ground beacon for armed explosives. */
  beacon?: 'armed' | 'arming';
}

export interface RenderZombie extends RenderCharacter {
  /** Which zombie model to use. Defaults to the ordinary zombie. */
  model?: RenderZombieKind;
  /** Optional visual size multiplier; contact shadow follows it. */
  scale?: number;
}

export interface RenderBlood extends RenderObject {
  /** Radius in world units. Defaults to 0.25. */
  radius?: number;
}

/** A flying projectile; vx/vz are world-space velocity components. */
export interface RenderBullet extends RenderObject {
  vx?: number;
  vz?: number;
  /** Used to size rockets and grenades differently from bullets. */
  weapon?: RenderWeaponId;
  /** Seconds left on a thrown grenade's fuse, used for the blinking warning glow. */
  fuse?: number;
}

export interface RenderState {
  players: readonly RenderPlayer[];
  zombies: readonly RenderZombie[];
  walls: readonly RenderObject[];
  /** Omit to use the default 10 by 5 tiled floor; pass [] for no floor. */
  floors?: readonly RenderObject[];
  blood: readonly RenderBlood[];
  bullets?: readonly RenderBullet[];
  pickups?: readonly RenderPickup[];
  /** Solid environment props; the barrel model is used for each entry. */
  barrels?: readonly RenderObject[];
  /** Orange supply crates that heal on pickup. */
  medkits?: readonly RenderObject[];
  /** Large ground decal layout rendered once at the given world position. */
  patches?: readonly RenderObject[];
}

export interface RenderOptions {
  /** URL of the models directory, relative to the document; defaults to models/. */
  modelBaseUrl?: string;
  /** Initial world-space camera target. Defaults to the center of the loaded floor area. */
  center?: { x: number; z: number };
  /** Minimum vertical extent of the orthographic view in world units. Defaults to 8. */
  viewHeight?: number;
  background?: THREE.ColorRepresentation;
  pixelRatio?: number;
  /** Draw the map boundary line. Defaults to true. */
  boundary?: boolean;
}

interface TracerEffect {
  group: THREE.Group;
  core: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  glow: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  age: number;
  active: boolean;
}

interface DeathEffect {
  object: THREE.Group;
  controller?: CharacterController;
  age: number;
  materials: { material: THREE.Material; opacity: number }[];
}

interface ExplosionEffect {
  group: THREE.Group;
  flash: THREE.Sprite;
  flashMaterial: THREE.SpriteMaterial;
  core: THREE.Sprite;
  coreMaterial: THREE.SpriteMaterial;
  lobes: THREE.Sprite[];
  lobeVelocities: THREE.Vector3[];
  lobeMaterial: THREE.SpriteMaterial;
  embers: THREE.Sprite[];
  emberVelocities: THREE.Vector3[];
  emberMaterial: THREE.SpriteMaterial;
  smoke: THREE.Sprite[];
  smokeDrift: THREE.Vector3[];
  smokeMaterial: THREE.SpriteMaterial;
  debris: THREE.Mesh[];
  debrisVelocities: THREE.Vector3[];
  debrisSpins: THREE.Vector3[];
  glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  glowMaterial: THREE.MeshBasicMaterial;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  ringMaterial: THREE.MeshBasicMaterial;
  scorch: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  scorchMaterial: THREE.MeshBasicMaterial;
  radius: number;
  age: number;
  active: boolean;
}

interface MuzzleFlashEffect {
  group: THREE.Group;
  flame: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  flameMaterial: THREE.MeshBasicMaterial;
  glow: THREE.Sprite;
  glowMaterial: THREE.SpriteMaterial;
  star: THREE.Sprite;
  starMaterial: THREE.SpriteMaterial;
  smoke: THREE.Sprite;
  smokeMaterial: THREE.SpriteMaterial;
  age: number;
  active: boolean;
}

/** A layered rail beam with a white core, cyan haze and two crackling arcs. */
interface RailEffect {
  group: THREE.Group;
  core: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  glow: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  haze: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  boltA: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  boltB: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  flare: THREE.Sprite;
  flareMaterial: THREE.SpriteMaterial;
  start: THREE.Vector3;
  end: THREE.Vector3;
  age: number;
  active: boolean;
}

/** Sparks, a flash and a dust puff where a projectile lands. */
interface ImpactEffect {
  group: THREE.Group;
  flash: THREE.Sprite;
  flashMaterial: THREE.SpriteMaterial;
  sparks: THREE.Sprite[];
  velocities: THREE.Vector3[];
  sparkMaterial: THREE.SpriteMaterial;
  dust: THREE.Sprite;
  dustMaterial: THREE.SpriteMaterial;
  age: number;
  active: boolean;
}

/** White sweep arc for punches and the baseball bat. */
interface MeleeArcEffect {
  group: THREE.Group;
  arc: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  age: number;
  active: boolean;
  baseAngle: number;
}

/** Exhaust puffs that linger behind rockets and grenades. */
interface TrailPuff {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  velocity: THREE.Vector3;
  age: number;
  active: boolean;
}

interface BulletVisual {
  group: THREE.Group;
  core: THREE.Mesh;
  trail: THREE.Mesh;
  glow?: THREE.Sprite;
  /** Model used instead of the glowing sphere for thrown grenades and rockets. */
  model?: THREE.Object3D;
  weapon?: RenderWeaponId;
  trailTimer: number;
  spin: number;
}

const TRACER_LIFETIME = 0.12;
const DEATH_FADE_START = 0.5;
const DEATH_LIFETIME = 1.15;
const EXPLOSION_POOL = 10;
const EXPLOSION_EMBERS = 18;
const EXPLOSION_SMOKE = 7;
const EXPLOSION_LOBES = 6;
const EXPLOSION_DEBRIS = 9;
const EXPLOSION_LIFETIME = 8;
const RAIL_POOL = 4;
const RAIL_LIFETIME = 0.32;
const IMPACT_POOL = 28;
const IMPACT_SPARKS = 8;
const IMPACT_LIFETIME = 0.5;
const MELEE_POOL = 5;
const MELEE_LIFETIME = 0.24;
const TRAIL_POOL = 48;
const TRAIL_LIFETIME = 0.62;

/** Height of the raised gun hand, matching the rigged shoot pose. */
const MUZZLE_HEIGHT = 0.67;

/** Muzzle flash shape and tint per weapon, so each gun reads differently at a glance. */
const MUZZLE_PROFILES: Record<string, {
  length: [number, number]; width: [number, number]; star: number; smoke: number;
  flameColor: number; starColor: number; shake: number;
}> = {
  pistol: { length: [0.7, 0.2], width: [0.34, 0.1], star: 0.44, smoke: 0.45, flameColor: 0xffffff, starColor: 0xfff2cf, shake: 0 },
  uzi: { length: [0.48, 0.14], width: [0.26, 0.08], star: 0.3, smoke: 0.32, flameColor: 0xfff4d8, starColor: 0xffe9a8, shake: 0 },
  shotgun: { length: [1.15, 0.25], width: [0.66, 0.14], star: 0.7, smoke: 0.85, flameColor: 0xfff0d0, starColor: 0xffcf80, shake: 0.055 },
  rocket_launcher: { length: [1.3, 0.3], width: [0.6, 0.12], star: 0.85, smoke: 1, flameColor: 0xffd9a0, starColor: 0xffb347, shake: 0.095 },
  rail_gun: { length: [0.95, 0.2], width: [0.4, 0.1], star: 0.82, smoke: 0.06, flameColor: 0xd8f4ff, starColor: 0x9fe6ff, shake: 0.06 },
};

type ModelName =
  | 'player' | 'player2' | 'zombie' | 'strong_zombie' | 'fast_zombie' | 'red_demon'
  | 'pistol' | 'uzi' | 'shotgun' | 'baseball_bat' | 'grenade' | 'rocket_launcher'
  | 'rail_gun' | 'charge_pack' | 'claymore' | 'landmine'
  | 'wall_straight' | 'floor' | 'barrel' | 'medkit' | 'patches';
type Category = 'players' | 'zombies' | 'walls' | 'floors' | 'pickups' | 'barrels' | 'medkits' | 'patches';

const MODEL_NAMES: readonly ModelName[] = [
  'player', 'player2', 'zombie', 'strong_zombie', 'fast_zombie', 'red_demon',
  'pistol', 'uzi', 'shotgun', 'baseball_bat', 'grenade', 'rocket_launcher',
  'rail_gun', 'charge_pack', 'claymore', 'landmine',
  'wall_straight', 'floor', 'barrel', 'medkit', 'patches',
];
const MODEL_PATHS: Record<ModelName, string> = {
  player: 'characters/player.glb', player2: 'characters/player2.glb', zombie: 'characters/zombie.glb',
  strong_zombie: 'characters/strong_zombie.glb', fast_zombie: 'characters/fast_zombie.glb', red_demon: 'characters/red_demon.glb',
  pistol: 'weapons/pistol.glb', uzi: 'weapons/uzi.glb', shotgun: 'weapons/shotgun.glb',
  baseball_bat: 'weapons/baseball_bat.glb', grenade: 'weapons/grenade.glb', rocket_launcher: 'weapons/rocket_launcher.glb',
  rail_gun: 'weapons/rail_gun.glb', charge_pack: 'weapons/charge_pack.glb', claymore: 'weapons/claymore.glb',
  landmine: 'weapons/landmine.glb',
  wall_straight: 'environment/wall_straight.glb', floor: 'environment/floor.glb', barrel: 'environment/barrel.glb',
  medkit: 'environment/medkit.glb', patches: 'environment/sand_patches.glb',
};
const CHARACTER_MODELS = new Set<ModelName>(['player', 'player2', 'zombie', 'strong_zombie', 'fast_zombie', 'red_demon']);
const ZOMBIE_MODELS = new Set<ModelName>(['zombie', 'strong_zombie', 'fast_zombie', 'red_demon']);
const WEAPON_MODELS = new Set<ModelName>([
  'pistol', 'uzi', 'shotgun', 'baseball_bat', 'grenade', 'rocket_launcher',
  'rail_gun', 'charge_pack', 'claymore', 'landmine',
]);
const WEAPON_ORDER: readonly ModelName[] = [
  'pistol', 'uzi', 'shotgun', 'baseball_bat', 'grenade',
  'rocket_launcher', 'rail_gun', 'charge_pack', 'claymore', 'landmine',
];
const ZOMBIE_SCALE: Record<RenderZombieKind, number> = {
  zombie: 1, strong_zombie: 1.18, fast_zombie: 0.92, red_demon: 1.22,
};
/** Bake a slimmer silhouette into the geometry so animated limbs never shear, then raise the final height. */
const CHARACTER_WIDTH_SCALE = 0.95;
const CHARACTER_HEIGHT = 1.05;
const CATEGORY_MODEL: Record<Category, ModelName> = {
  players: 'player', zombies: 'zombie', walls: 'wall_straight', floors: 'floor', pickups: 'pistol',
  barrels: 'barrel', medkits: 'medkit', patches: 'patches',
};
const CONTACT_SHADOW_SCALE: Partial<Record<Category, number>> = {
  players: 0.6, zombies: 0.52, walls: 1.04, barrels: 0.6, medkits: 0.55, pickups: 0.52,
};
const DEFAULT_FLOORS: readonly RenderObject[] = Array.from({ length: 50 }, (_, i) => ({
  id: i, x: i % 10, z: Math.floor(i / 10),
}));

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Keep flat ground/decal/effect materials out of the scene-wide outline pass. */
function disableOutline(material: THREE.Material): void {
  material.userData.outlineParameters = { visible: false };
}

/** Paint a warm, grainy sand surface with broad mottling and sparse mineral specks. */
function createSandSurface(width: number, height: number, anisotropy: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const random = seededRandom(0x5a17d3);
  context.fillStyle = '#efe3ce';
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < 70; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = (0.04 + random() * 0.16) * Math.max(width, height);
    const light = random() > 0.45;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    const rgb = light ? '255, 249, 235' : '198, 176, 143';
    gradient.addColorStop(0, `rgba(${rgb}, ${0.05 + random() * 0.08})`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (random() - 0.5) * 15;
    data[i] = Math.max(0, Math.min(255, data[i] + grain));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
    if (random() < 0.005) {
      const speck = 18 + random() * 26;
      data[i] -= speck * 0.6;
      data[i + 1] -= speck;
      data[i + 2] -= speck * 1.25;
    }
  }
  context.putImageData(image, 0, 0);
  for (let i = 0; i < 190; i++) {
    context.beginPath();
    context.ellipse(random() * width, random() * height, 0.6 + random() * 1.4, 0.4 + random() * 1.1, random() * Math.PI, 0, Math.PI * 2);
    context.fillStyle = `rgba(132, 108, 76, ${0.12 + random() * 0.2})`;
    context.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bumpContext = bumpCanvas.getContext('2d');
  if (!bumpContext) throw new Error('2D canvas context is unavailable');
  const bumpImage = bumpContext.createImageData(256, 256);
  for (let i = 0; i < bumpImage.data.length; i += 4) {
    const value = 116 + (random() - 0.5) * 64;
    bumpImage.data[i] = value;
    bumpImage.data[i + 1] = value;
    bumpImage.data[i + 2] = value;
    bumpImage.data[i + 3] = 255;
  }
  bumpContext.putImageData(bumpImage, 0, 0);
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = anisotropy;
  return { map, bump };
}

/** Feathered gray-brown ground blotches, stretched across the whole arena. */
function createSandPatchTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const random = seededRandom(0x9c3e11);
  for (let i = 0; i < 13; i++) {
    const x = (0.08 + random() * 0.84) * size;
    const y = (0.08 + random() * 0.84) * size;
    const radius = (0.09 + random() * 0.15) * size;
    context.save();
    context.translate(x, y);
    context.rotate(random() * Math.PI);
    context.scale(1, 0.55 + random() * 0.7);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    const alpha = 0.26 + random() * 0.16;
    gradient.addColorStop(0, `rgba(182, 157, 120, ${alpha})`);
    gradient.addColorStop(0.55, `rgba(182, 157, 120, ${alpha * 0.65})`);
    gradient.addColorStop(1, 'rgba(182, 157, 120, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  for (let i = 0; i < 5; i++) {
    const x = (0.15 + random() * 0.7) * size;
    const y = (0.15 + random() * 0.7) * size;
    const radius = (0.12 + random() * 0.12) * size;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255, 248, 229, 0.09)');
    gradient.addColorStop(1, 'rgba(255, 248, 229, 0)');
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft round contact shadow shared by props and characters. */
function createBlobShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const gradient = context.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
  gradient.addColorStop(0, 'rgba(24, 18, 12, 0.55)');
  gradient.addColorStop(0.55, 'rgba(24, 18, 12, 0.28)');
  gradient.addColorStop(1, 'rgba(24, 18, 12, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Compact star burst with thin tapered rays, so it reads as a spark rather than a round halo. */
function createMuzzleFlashTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const center = size / 2;
  context.save();
  context.translate(center, center);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const length = i % 2 === 0 ? center * 0.92 : center * 0.6;
    const halfWidth = i % 2 === 0 ? 4.2 : 2.6;
    context.save();
    context.rotate(angle);
    const ray = context.createLinearGradient(0, 0, length, 0);
    ray.addColorStop(0, 'rgba(255, 255, 244, 1)');
    ray.addColorStop(0.35, 'rgba(255, 232, 138, 0.9)');
    ray.addColorStop(1, 'rgba(255, 132, 24, 0)');
    context.fillStyle = ray;
    context.beginPath();
    context.moveTo(0, -halfWidth);
    context.lineTo(length, 0);
    context.lineTo(0, halfWidth);
    context.closePath();
    context.fill();
    context.restore();
  }
  const core = context.createRadialGradient(0, 0, 0, 0, 0, center * 0.22);
  core.addColorStop(0, 'rgba(255, 255, 246, 1)');
  core.addColorStop(0.5, 'rgba(255, 232, 146, 0.9)');
  core.addColorStop(1, 'rgba(255, 150, 36, 0)');
  context.fillStyle = core;
  context.beginPath();
  context.arc(0, 0, center * 0.22, 0, Math.PI * 2);
  context.fill();
  context.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Directional muzzle flame pointing along local +X, with a hot core and torn tips. */
function createMuzzleFlameTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const centerY = height / 2;
  const random = seededRandom(0x51f7a3);

  const flameShape = (length: number, halfWidth: number): Path2D => {
    const path = new Path2D();
    const start = 7;
    const tip = Math.min(width - 5, start + length);
    const bulge = start + (tip - start) * 0.35;
    path.moveTo(start, centerY);
    path.bezierCurveTo(bulge, centerY - halfWidth, tip - 42, centerY - halfWidth * 0.7, tip, centerY);
    path.bezierCurveTo(tip - 42, centerY + halfWidth * 0.7, bulge, centerY + halfWidth, start, centerY);
    path.closePath();
    return path;
  };
  const paint = (length: number, halfWidth: number, stops: [number, string][]): void => {
    const gradient = context.createLinearGradient(7, 0, 7 + length, 0);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    context.fillStyle = gradient;
    context.fill(flameShape(length, halfWidth));
  };

  // Outer soot-orange flame, then the yellow and white-hot layers.
  paint(width - 12, 43, [
    [0, 'rgba(255, 174, 58, 0.9)'],
    [0.35, 'rgba(255, 116, 22, 0.78)'],
    [0.72, 'rgba(205, 52, 8, 0.35)'],
    [1, 'rgba(120, 20, 0, 0)'],
  ]);
  paint(width * 0.79, 27, [
    [0, 'rgba(255, 244, 166, 1)'],
    [0.5, 'rgba(255, 188, 56, 0.9)'],
    [1, 'rgba(255, 102, 16, 0)'],
  ]);
  paint(width * 0.5, 14, [
    [0, 'rgba(255, 255, 240, 1)'],
    [0.55, 'rgba(255, 236, 148, 0.95)'],
    [1, 'rgba(255, 174, 48, 0)'],
  ]);

  // Ragged tongues reach past the smooth tip.
  for (let i = 0; i < 7; i++) {
    const x = width * (0.58 + random() * 0.36);
    const y = centerY + (random() - 0.5) * 20;
    const length = 10 + random() * 28;
    const spread = 3 + random() * 6;
    const tongue = new Path2D();
    tongue.moveTo(x, y);
    tongue.lineTo(x + length * 0.55, y - spread);
    tongue.lineTo(x + length, y);
    tongue.lineTo(x + length * 0.55, y + spread);
    tongue.closePath();
    const gradient = context.createLinearGradient(x, 0, x + length, 0);
    gradient.addColorStop(0, 'rgba(255, 222, 112, 0.8)');
    gradient.addColorStop(1, 'rgba(255, 92, 12, 0)');
    context.fillStyle = gradient;
    context.fill(tongue);
  }

  // Muzzle burst at the origin.
  const burst = context.createRadialGradient(14, centerY, 0, 14, centerY, 30);
  burst.addColorStop(0, 'rgba(255, 255, 246, 1)');
  burst.addColorStop(0.35, 'rgba(255, 230, 130, 0.95)');
  burst.addColorStop(1, 'rgba(255, 140, 30, 0)');
  context.fillStyle = burst;
  context.beginPath();
  context.arc(14, centerY, 30, 0, Math.PI * 2);
  context.fill();

  // A few embers trailing the flame.
  for (let i = 0; i < 16; i++) {
    const x = width * (0.3 + random() * 0.65);
    const y = centerY + (random() - 0.5) * 66;
    const radius = 0.8 + random() * 2.4;
    context.fillStyle = `rgba(255, ${150 + Math.floor(random() * 80)}, 40, ${0.45 + random() * 0.5})`;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Bright fireball core with an irregular, lobed orange rim. */
function createExplosionTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const center = size / 2;
  const random = seededRandom(0x8e2b41);
  const glow = context.createRadialGradient(center, center, 0, center, center, center);
  glow.addColorStop(0, 'rgba(255, 255, 240, 1)');
  glow.addColorStop(0.22, 'rgba(255, 240, 168, 1)');
  glow.addColorStop(0.5, 'rgba(255, 166, 54, 0.9)');
  glow.addColorStop(0.75, 'rgba(226, 84, 20, 0.55)');
  glow.addColorStop(1, 'rgba(120, 28, 4, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < 20; i++) {
    const angle = random() * Math.PI * 2;
    const distance = size * (0.12 + random() * 0.24);
    const radius = size * (0.05 + random() * 0.1);
    const x = center + Math.cos(angle) * distance;
    const y = center + Math.sin(angle) * distance;
    const lobe = context.createRadialGradient(x, y, 0, x, y, radius);
    lobe.addColorStop(0, 'rgba(255, 248, 214, 0.9)');
    lobe.addColorStop(0.55, 'rgba(255, 158, 48, 0.5)');
    lobe.addColorStop(1, 'rgba(255, 84, 10, 0)');
    context.fillStyle = lobe;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft gray-brown smoke puffs that rise and spread after the blast. */
function createSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const random = seededRandom(0x4c9a17);
  for (let i = 0; i < 7; i++) {
    const x = size * (0.32 + random() * 0.36);
    const y = size * (0.32 + random() * 0.36);
    const radius = size * (0.16 + random() * 0.16);
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(92, 81, 70, 0.65)');
    gradient.addColorStop(0.55, 'rgba(74, 64, 56, 0.34)');
    gradient.addColorStop(1, 'rgba(58, 50, 44, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Charred, uneven scorch mark left on the sand after a drum detonates. */
function createScorchTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const center = size / 2;
  const random = seededRandom(0x71c05d);
  const soot = context.createRadialGradient(center, center, 0, center, center, center);
  soot.addColorStop(0, 'rgba(28, 21, 16, 0.82)');
  soot.addColorStop(0.55, 'rgba(35, 27, 21, 0.66)');
  soot.addColorStop(0.82, 'rgba(48, 38, 29, 0.3)');
  soot.addColorStop(1, 'rgba(48, 38, 29, 0)');
  context.fillStyle = soot;
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < 14; i++) {
    const angle = random() * Math.PI * 2;
    const distance = size * (0.16 + random() * 0.24);
    const radius = size * (0.04 + random() * 0.09);
    const x = center + Math.cos(angle) * distance;
    const y = center + Math.sin(angle) * distance;
    const streak = context.createRadialGradient(x, y, 0, x, y, radius);
    streak.addColorStop(0, 'rgba(20, 15, 11, 0.6)');
    streak.addColorStop(1, 'rgba(20, 15, 11, 0)');
    context.fillStyle = streak;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Organic blood pool with darker soaked patches, droplets and thin spray streaks. */
function createBloodTexture(seed: number, anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');
  const random = seededRandom(seed);
  const centerX = size * (0.46 + random() * 0.08);
  const centerY = size * (0.46 + random() * 0.08);
  const radius = size * (0.21 + random() * 0.03);
  const phases = Array.from({ length: 3 }, () => random() * Math.PI * 2);
  const lobes = 5 + Math.floor(random() * 5);

  const outline: { x: number; y: number }[] = [];
  const points = 64;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const wobble = 0.74
      + 0.17 * Math.sin(lobes * angle + phases[0])
      + 0.09 * Math.sin((lobes + 3) * angle + phases[1])
      + 0.05 * Math.sin(11 * angle + phases[2]);
    outline.push({ x: centerX + Math.cos(angle) * radius * wobble, y: centerY + Math.sin(angle) * radius * wobble });
  }
  context.beginPath();
  context.moveTo(outline[0].x, outline[0].y);
  for (let i = 1; i < outline.length; i++) context.lineTo(outline[i].x, outline[i].y);
  context.closePath();
  context.fillStyle = '#9c1013';
  context.fill();

  // Merged lobes broaden the pool into a wet, uneven shape.
  for (let i = 0; i < 5; i++) {
    const angle = random() * Math.PI * 2;
    const distance = radius * (0.25 + random() * 0.5);
    const x = centerX + Math.cos(angle) * distance;
    const y = centerY + Math.sin(angle) * distance;
    const r = radius * (0.22 + random() * 0.3);
    context.beginPath();
    context.ellipse(x, y, r, r * (0.5 + random() * 0.5), random() * Math.PI, 0, Math.PI * 2);
    context.fillStyle = random() > 0.5 ? '#a51417' : '#8b0d10';
    context.fill();
  }

  // Darker soaked patches read as thicker, older blood.
  for (let i = 0; i < 4; i++) {
    const x = centerX + (random() - 0.5) * radius * 1.1;
    const y = centerY + (random() - 0.5) * radius * 1.1;
    const r = radius * (0.2 + random() * 0.28);
    const gradient = context.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(76, 5, 8, 0.85)');
    gradient.addColorStop(1, 'rgba(76, 5, 8, 0)');
    context.fillStyle = gradient;
    context.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Satellite droplets land in an irregular ring around the pool.
  const droplets = 26 + Math.floor(random() * 16);
  for (let i = 0; i < droplets; i++) {
    const angle = random() * Math.PI * 2;
    const distance = radius * (0.72 + random() * 0.95);
    const x = centerX + Math.cos(angle) * distance;
    const y = centerY + Math.sin(angle) * distance;
    const r = radius * (0.014 + random() * 0.05);
    context.beginPath();
    context.ellipse(x, y, r * (1 + random() * 1.3), r, angle, 0, Math.PI * 2);
    context.fillStyle = random() < 0.18 ? '#74090c' : '#a51417';
    context.fill();
  }

  // Thin radial streaks suggest the splatter direction.
  for (let i = 0; i < 6; i++) {
    const angle = random() * Math.PI * 2;
    const start = radius * (0.65 + random() * 0.25);
    const length = radius * (0.08 + random() * 0.32);
    context.strokeStyle = `rgba(150, 13, 17, ${0.45 + random() * 0.35})`;
    context.lineWidth = 0.8 + random() * 2.2;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(centerX + Math.cos(angle) * start, centerY + Math.sin(angle) * start);
    context.lineTo(centerX + Math.cos(angle) * (start + length), centerY + Math.sin(angle) * (start + length));
    context.stroke();
  }

  // Feather every edge so the stain soaks into the sand rather than floating.
  const soft = document.createElement('canvas');
  soft.width = size;
  soft.height = size;
  const softContext = soft.getContext('2d');
  if (!softContext) throw new Error('2D canvas context is unavailable');
  softContext.filter = 'blur(1.2px)';
  softContext.drawImage(canvas, 0, 0);
  const texture = new THREE.CanvasTexture(soft);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Owns the canvas, assets and scene. Call render with a complete state each frame. */
export class GameRenderer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;
  private readonly outline: OutlineEffect;
  /** Resolves when all model requests have settled, including failures. */
  readonly ready: Promise<void>;

  private readonly templates = new Map<ModelName, THREE.Object3D>();
  private readonly characterSources = new Map<ModelName, THREE.Object3D>();
  private readonly controllers: Record<'players' | 'zombies', Map<string | number, CharacterController>> = {
    players: new Map(), zombies: new Map(),
  };
  private readonly attacks = new Map<string | number, number>();
  private readonly groups: Record<Category, THREE.Group>;
  private readonly objects: Record<Category, Map<string | number, THREE.Group>> = {
    players: new Map(), zombies: new Map(), walls: new Map(), floors: new Map(), pickups: new Map(),
    barrels: new Map(), medkits: new Map(), patches: new Map(),
  };
  private readonly bloodGroup = new THREE.Group();
  private readonly boundaryGroup = new THREE.Group();
  private readonly deathGroup = new THREE.Group();
  private readonly tracerGroup = new THREE.Group();
  private boundaryKey = '';
  private readonly boundaryMaterial = new THREE.LineBasicMaterial({ color: 0x534c4c });
  private readonly pickupGeometry = new THREE.RingGeometry(0.25, 0.32, 32);
  private readonly pickupMaterial = new THREE.MeshBasicMaterial({ color: 0xffd34e, side: THREE.DoubleSide });
  private readonly bloodGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly bloodTextures: THREE.CanvasTexture[] = [];
  private readonly bloodMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly bloodMeshes: (THREE.InstancedMesh | undefined)[] = [];
  private readonly bloodCapacities = [0, 0, 0, 0];
  private readonly backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly floorBase: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly floorSurface: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly floorOverlay: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly shadowGeometry = new THREE.CircleGeometry(0.5, 24);
  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  private floorSurfaceKey = '';
  private readonly tracerCoreGeometry = new THREE.CylinderGeometry(0.014, 0.014, 1, 6);
  private readonly tracerGlowGeometry = new THREE.CylinderGeometry(0.048, 0.048, 1, 6);
  private readonly tracerAxis = new THREE.Vector3(0, 1, 0);
  private readonly tracerDirection = new THREE.Vector3();
  private readonly tracerStart = new THREE.Vector3();
  private readonly tracerEnd = new THREE.Vector3();
  private readonly tracerEffects: TracerEffect[] = [];
  private readonly deathEffects: DeathEffect[] = [];
  private tracerCursor = 0;
  private readonly bulletGroup = new THREE.Group();
  private readonly bulletVisuals = new Map<string | number, BulletVisual>();
  private readonly bulletCoreGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  private readonly bulletCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3b0, depthWrite: false });
  private readonly bulletTrailGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6);
  private readonly bulletTrailMaterial = new THREE.MeshBasicMaterial({
    color: 0xffa632, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private readonly bulletStyleMaterials = new Map<RenderWeaponId, {
    core: THREE.MeshBasicMaterial; trail: THREE.MeshBasicMaterial; glow?: THREE.SpriteMaterial;
  }>();
  private readonly bulletUp = new THREE.Vector3(0, 1, 0);
  private readonly bulletDirection = new THREE.Vector3();
  private readonly muzzleFlashGroup = new THREE.Group();
  private readonly muzzleFlashTexture: THREE.CanvasTexture;
  private readonly muzzleFlameTexture: THREE.CanvasTexture;
  private readonly muzzleFlameGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly muzzleFlashes: MuzzleFlashEffect[] = [];
  private muzzleFlashCursor = 0;
  private readonly explosionGroup = new THREE.Group();
  private readonly explosionTexture: THREE.CanvasTexture;
  private readonly smokeTexture: THREE.CanvasTexture;
  private readonly scorchTexture: THREE.CanvasTexture;
  private readonly explosionScorchGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly explosionDebrisGeometry = new THREE.BoxGeometry(0.11, 0.07, 0.09);
  private readonly explosionDebrisMaterial = new THREE.MeshStandardMaterial({ color: 0x9c7a58, roughness: 0.82, metalness: 0.2 });
  private readonly explosionEffects: ExplosionEffect[] = [];
  private explosionCursor = 0;
  private readonly explosionRingGeometry = new THREE.RingGeometry(0.76, 0.82, 44);
  private readonly explosiveRingGeometry = new THREE.RingGeometry(0.3, 0.46, 28);
  private readonly railGroup = new THREE.Group();
  private readonly railCoreGeometry = new THREE.CylinderGeometry(0.038, 0.038, 1, 8);
  private readonly railGlowGeometry = new THREE.CylinderGeometry(0.14, 0.14, 1, 10);
  private readonly railHazeGeometry = new THREE.CylinderGeometry(0.32, 0.32, 1, 12);
  private readonly railEffects: RailEffect[] = [];
  private railCursor = 0;
  private readonly impactGroup = new THREE.Group();
  private readonly impactEffects: ImpactEffect[] = [];
  private impactCursor = 0;
  private readonly meleeGroup = new THREE.Group();
  private readonly meleeArcGeometry = new THREE.RingGeometry(0.55, 0.92, 26, 1, -0.65, 1.3);
  private readonly meleeEffects: MeleeArcEffect[] = [];
  private meleeCursor = 0;
  private readonly trailGroup = new THREE.Group();
  private readonly trailPuffs: TrailPuff[] = [];
  private trailCursor = 0;
  private effectClock = 0;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeStrength = 0;
  private shakePhase = 0;
  private readonly viewHeight: number;
  private readonly center: { x: number; z: number };
  private readonly showBoundary: boolean;
  private mapBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  private mapBoundsKey = '';
  private readonly container: HTMLElement;
  private readonly resizeObserver?: ResizeObserver;
  private lastState?: RenderState;
  private disposed = false;

  constructor(container: HTMLElement, options: RenderOptions = {}) {
    this.container = container;
    this.center = options.center ?? { x: 4.5, z: 2 };
    this.viewHeight = options.viewHeight ?? 8;
    this.showBoundary = options.boundary ?? true;
    this.scene.background = new THREE.Color(options.background ?? 0x171516);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.camera.position.set(this.center.x, 16, this.center.z + 9);
    this.camera.lookAt(this.center.x, 0, this.center.z);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(this.renderer.domElement);
    this.outline = new OutlineEffect(this.renderer, {
      defaultThickness: 0.0075,
      defaultColor: [0.035, 0.03, 0.025],
      defaultAlpha: 1,
    });
    this.scene.add(new THREE.HemisphereLight(0xfff3dd, 0x7b6a52, 2));
    const light = new THREE.DirectionalLight(0xfff4e0, 1.25);
    light.position.set(6, 12, -5);
    this.scene.add(light);
    const fill = new THREE.DirectionalLight(0xffffff, 0.55);
    fill.position.set(-6, 8, 5);
    this.scene.add(fill);
    this.groups = {
      players: new THREE.Group(), zombies: new THREE.Group(),
      walls: new THREE.Group(), floors: new THREE.Group(), pickups: new THREE.Group(),
      barrels: new THREE.Group(), medkits: new THREE.Group(), patches: new THREE.Group(),
    };
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: 0xbda47c }));
    this.backdrop.rotation.x = -Math.PI / 2;
    this.backdrop.position.set(this.center.x, -0.075, this.center.z);
    this.backdrop.visible = false;
    this.floorBase = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x9d8159 }));
    this.floorBase.rotation.x = -Math.PI / 2;
    this.floorBase.visible = false;
    this.floorSurface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }));
    this.floorSurface.rotation.x = -Math.PI / 2;
    this.floorSurface.visible = false;
    this.floorOverlay = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: createSandPatchTexture(), transparent: true, opacity: 0.9, depthWrite: false,
    }));
    this.floorOverlay.rotation.x = -Math.PI / 2;
    this.floorOverlay.position.y = 0.006;
    this.floorOverlay.renderOrder = 0;
    this.floorOverlay.visible = false;
    this.shadowTexture = createBlobShadowTexture();
    this.shadowMaterial = new THREE.MeshBasicMaterial({ map: this.shadowTexture, transparent: true, opacity: 0.7, depthWrite: false });
    const anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    for (let i = 0; i < 4; i++) {
      const texture = createBloodTexture(0x9e37 + i * 0x1f3d, anisotropy);
      this.bloodTextures.push(texture);
      this.bloodMaterials.push(new THREE.MeshBasicMaterial({
        map: texture, transparent: true, opacity: 0.95, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -1,
      }));
    }
    disableOutline(this.boundaryMaterial);
    disableOutline(this.pickupMaterial);
    disableOutline(this.backdrop.material);
    disableOutline(this.floorBase.material);
    disableOutline(this.floorSurface.material);
    disableOutline(this.floorOverlay.material);
    disableOutline(this.shadowMaterial);
    for (const material of this.bloodMaterials) disableOutline(material);
    this.muzzleFlashTexture = createMuzzleFlashTexture();
    this.muzzleFlameTexture = createMuzzleFlameTexture();
    this.smokeTexture = createSmokeTexture();
    this.explosionTexture = createExplosionTexture();
    disableOutline(this.bulletCoreMaterial);
    disableOutline(this.bulletTrailMaterial);
    this.bulletGroup.name = 'boxhead_bullets';
    this.muzzleFlashGroup.name = 'boxhead_muzzle_flashes';
    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const flameMaterial = new THREE.MeshBasicMaterial({
        map: this.muzzleFlameTexture, color: 0xffffff, transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide,
      });
      disableOutline(flameMaterial);
      const flame = new THREE.Mesh(this.muzzleFlameGeometry, flameMaterial);
      flame.renderOrder = 32;
      const starMaterial = new THREE.SpriteMaterial({
        map: this.muzzleFlashTexture, color: 0xfff2cf, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(starMaterial);
      const star = new THREE.Sprite(starMaterial);
      star.renderOrder = 33;
      const glowMaterial = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: 0xffd9a0, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(glowMaterial);
      const glow = new THREE.Sprite(glowMaterial);
      glow.renderOrder = 32;
      const smokeMaterial = new THREE.SpriteMaterial({
        map: this.smokeTexture, color: 0x8f8377, transparent: true, opacity: 0, depthWrite: false,
      });
      disableOutline(smokeMaterial);
      const smoke = new THREE.Sprite(smokeMaterial);
      smoke.renderOrder = 31;
      group.add(flame, glow, star, smoke);
      group.visible = false;
      this.muzzleFlashGroup.add(group);
      this.muzzleFlashes.push({ group, flame, flameMaterial, glow, glowMaterial, star, starMaterial, smoke, smokeMaterial, age: 0, active: false });
    }
    this.explosionTexture = createExplosionTexture();
    this.scorchTexture = createScorchTexture();
    this.explosionGroup.name = 'boxhead_explosions';
    this.createExplosionPool();
    this.railGroup.name = 'boxhead_rail_beams';
    this.createRailPool();
    this.impactGroup.name = 'boxhead_bullet_impacts';
    this.createImpactPool();
    this.meleeGroup.name = 'boxhead_melee_arcs';
    this.createMeleePool();
    this.trailGroup.name = 'boxhead_projectile_trails';
    this.createTrailPool();
    this.deathGroup.name = 'boxhead_zombie_deaths';
    this.tracerGroup.name = 'boxhead_bullet_tracers';
    this.scene.add(
      this.backdrop, this.floorBase, this.floorSurface, this.floorOverlay,
      this.groups.floors, this.groups.patches, this.bloodGroup, this.boundaryGroup,
      this.groups.walls, this.groups.barrels, this.groups.pickups, this.groups.medkits,
      this.groups.players, this.groups.zombies, this.deathGroup,
      this.bulletGroup, this.trailGroup, this.muzzleFlashGroup, this.explosionGroup,
      this.impactGroup, this.railGroup, this.meleeGroup, this.tracerGroup,
    );
    this.createTracerPool();
    for (const name of MODEL_NAMES) this.templates.set(name, this.makePlaceholder(name));
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    }
    const base = new URL(options.modelBaseUrl ?? 'models/', document.baseURI);
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    const loader = new GLTFLoader();
    this.ready = Promise.all(MODEL_NAMES.map(async (name) => {
      try {
        const gltf = await loader.loadAsync(new URL(MODEL_PATHS[name], base).href);
        if (this.disposed) {
          this.disposeTemplate(gltf.scene);
          return;
        }
        if (CHARACTER_MODELS.has(name)) {
          const geometries = new Set<THREE.BufferGeometry>();
          gltf.scene.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (mesh.isMesh) geometries.add(mesh.geometry);
          });
          for (const geometry of geometries) geometry.scale(CHARACTER_WIDTH_SCALE, 1, CHARACTER_WIDTH_SCALE);
        }
        const old = this.templates.get(name);
        if (CHARACTER_MODELS.has(name)) this.characterSources.set(name, gltf.scene);
        if (name === 'barrel') {
          // A single clean silhouette shell avoids dotted outlines from the drum's stacked parts.
          const shellMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0908, side: THREE.BackSide });
          disableOutline(shellMaterial);
          const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.98, 16, 1, true), shellMaterial);
          shell.name = 'barrel_outline_shell';
          shell.position.y = 0.49;
          gltf.scene.add(shell);
        }
        this.templates.set(name, this.normalizeModel(name, gltf.scene));
        const template = this.templates.get(name)!;
        if (CHARACTER_MODELS.has(name) || WEAPON_MODELS.has(name)) {
          // Articulated parts would show outline backfaces as flickering plates
          // when limbs overlap, so characters keep their sculpted dark edges instead.
          template.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) disableOutline(material);
          });
        } else if (name === 'barrel') {
          template.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) disableOutline(material);
          });
        } else if (name === 'wall_straight') {
          template.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) if (material.name === 'wall_edge') disableOutline(material);
          });
        }
        // Clones share resources with their template, so detach them before disposal.
        if (WEAPON_MODELS.has(name)) { this.clearObjects('players'); this.clearObjects('pickups'); }
        else this.clearObjects(
          name === 'player' || name === 'player2' ? 'players'
            : ZOMBIE_MODELS.has(name) ? 'zombies'
              : name === 'floor' ? 'floors'
                : name === 'wall_straight' ? 'walls'
                  : name === 'barrel' ? 'barrels'
                    : name === 'medkit' ? 'medkits' : 'patches',
        );
        if (old) this.disposeTemplate(old);
        if (this.lastState) this.sync(this.lastState);
      } catch (error) {
        console.warn(`Could not load ${name}.glb; using placeholder.`, error);
      }
    })).then(() => undefined);
  }

  /** Synchronize all visible objects and draw one frame. No animation loop is created. */
  render(state: RenderState, deltaSeconds = 0): void {
    if (this.disposed) return;
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError('deltaSeconds must be finite and non-negative');
    this.lastState = state;
    this.sync(state);
    this.updateCombatEffects(deltaSeconds);
    this.updateCameraShake(deltaSeconds);
    this.syncBullets(state.bullets ?? [], deltaSeconds);
    for (const category of ['players', 'zombies'] as const) {
      const entries = state[category];
      for (const entry of entries) {
        const controller = this.controllers[category].get(entry.id);
        if (!controller) continue;
        const remaining = category === 'zombies' ? this.attacks.get(entry.id) ?? 0 : 0;
        if (deltaSeconds === 0) continue;
        controller.setAction(remaining > 0 ? 'attack' : entry.moving ? 'walk' : 'idle');
        controller.update(deltaSeconds);
        if (remaining > 0 && deltaSeconds > 0) {
          const next = remaining - deltaSeconds;
          if (next > 0) this.attacks.set(entry.id, next);
          else this.attacks.delete(entry.id);
        }
      }
    }
    this.outline.render(this.scene, this.camera);
  }

  /** Trigger one shot on an already-rendered player. */
  triggerShoot(playerId: string | number): void {
    this.controllers.players.get(playerId)?.triggerShoot();
  }

  /** Flash a directional muzzle flame, a small star burst, smoke and a brief warm light. */
  showMuzzleFlash(
    _playerId: string | number,
    from: { x: number; y: number },
    direction: { x: number; y: number },
    weapon: RenderWeaponId = 'pistol',
  ): void {
    if (this.disposed || !this.muzzleFlashes.length) return;
    const profile = MUZZLE_PROFILES[weapon] ?? MUZZLE_PROFILES.pistol;
    const length = Math.hypot(direction.x, direction.y);
    const dx = length > 1e-6 ? direction.x / length : 1;
    const dz = length > 1e-6 ? direction.y / length : 0;
    const flash = this.muzzleFlashes[this.muzzleFlashCursor];
    this.muzzleFlashCursor = (this.muzzleFlashCursor + 1) % this.muzzleFlashes.length;
    const x = from.x - 0.5 + dx * 0.07;
    const z = from.y - 0.5 + dz * 0.07;
    flash.group.position.set(x, MUZZLE_HEIGHT, z);
    flash.group.rotation.y = Math.atan2(-dz, dx);
    flash.group.visible = true;
    flash.age = 0;
    flash.active = true;
    const flameLength = profile.length[0] + Math.random() * profile.length[1];
    flash.flame.scale.set(flameLength, 1, profile.width[0] + Math.random() * profile.width[1]);
    flash.flame.position.set(flameLength * 0.5, 0, 0);
    flash.flameMaterial.color.setHex(profile.flameColor);
    flash.flameMaterial.opacity = 1;
    flash.star.position.set(0.03, 0.03, 0);
    flash.star.scale.set(profile.star, profile.star, 1);
    flash.starMaterial.color.setHex(profile.starColor);
    flash.starMaterial.opacity = 1;
    flash.glow.position.set(0.02, 0.02, 0);
    flash.glow.scale.setScalar(profile.star * 1.5);
    flash.glowMaterial.color.setHex(profile.flameColor);
    flash.glowMaterial.opacity = 0.9;
    flash.smoke.position.set(0.1, 0.03, 0);
    flash.smoke.scale.set(0.18, 0.18, 1);
    flash.smokeMaterial.opacity = profile.smoke;
    if (profile.shake > 0) this.addShake(profile.shake, 0.16);
  }

  /** Blow up a drum: layered fireball, flying metal debris, ground glow, shockwave dust, smoke and a scorch mark. */
  showExplosion(position: { x: number; z: number }, radius = 2.2): void {
    if (this.disposed || !this.explosionEffects.length) return;
    if (![position.x, position.z, radius].every(Number.isFinite)) throw new TypeError('Explosion position and radius must be finite');
    const effect = this.explosionEffects[this.explosionCursor];
    this.explosionCursor = (this.explosionCursor + 1) % this.explosionEffects.length;
    effect.radius = Math.max(0.5, radius);
    const r = effect.radius;
    effect.age = 0;
    effect.active = true;
    effect.group.visible = true;
    effect.group.position.set(position.x, 0, position.z);
    effect.flash.position.set(0, 0.7, 0);
    effect.flash.scale.setScalar(r * 1.15);
    effect.flashMaterial.opacity = 0.8;
    effect.flashMaterial.rotation = Math.random() * Math.PI * 2;
    effect.core.position.set(0, 0.6, 0);
    effect.core.scale.setScalar(r * 0.45);
    effect.coreMaterial.opacity = 1;
    effect.coreMaterial.rotation = Math.random() * Math.PI * 2;
    for (let i = 0; i < effect.lobes.length; i++) {
      const angle = (i / effect.lobes.length) * Math.PI * 2 + Math.random() * 0.55;
      const spread = r * (0.12 + Math.random() * 0.14);
      const sprite = effect.lobes[i];
      sprite.position.set(Math.cos(angle) * spread, 0.5 + Math.random() * 0.35, Math.sin(angle) * spread);
      sprite.scale.setScalar(r * (0.3 + Math.random() * 0.12));
      const speed = r * (0.35 + Math.random() * 0.45);
      effect.lobeVelocities[i].set(Math.cos(angle) * speed, 0.35 + Math.random() * 0.45, Math.sin(angle) * speed);
    }
    effect.lobeMaterial.opacity = 1;
    effect.glow.position.set(0, 0.02, 0);
    effect.glow.scale.setScalar(r * 2.1);
    effect.glowMaterial.opacity = 0.16;
    effect.ring.position.set(0, 0.03, 0);
    effect.ring.scale.setScalar(r * 0.5);
    effect.ringMaterial.opacity = 0.55;
    effect.scorch.position.set(0, 0.008, 0);
    effect.scorch.scale.setScalar(r * 1.45);
    effect.scorch.rotation.z = Math.random() * Math.PI * 2;
    effect.scorchMaterial.opacity = 0.62;
    effect.smokeMaterial.opacity = 0.3;
    for (let i = 0; i < effect.embers.length; i++) {
      const angle = (i / effect.embers.length) * Math.PI * 2 + Math.random() * 0.7;
      const spread = r * (0.12 + Math.random() * 0.3);
      const sprite = effect.embers[i];
      sprite.position.set(Math.cos(angle) * spread, 0.35 + Math.random() * 0.45, Math.sin(angle) * spread);
      sprite.scale.setScalar(r * (0.07 + Math.random() * 0.05));
      const speed = r * (0.9 + Math.random() * 1.0);
      effect.emberVelocities[i].set(Math.cos(angle) * speed, 1.2 + Math.random() * 2, Math.sin(angle) * speed);
    }
    for (let i = 0; i < effect.smoke.length; i++) {
      const sprite = effect.smoke[i];
      // The first few puffs hug the ground and race outward as a dust wave.
      const groundDust = i < 3;
      const angle = Math.random() * Math.PI * 2;
      const spread = groundDust ? r * (0.1 + Math.random() * 0.15) : r * 0.3;
      sprite.position.set(
        groundDust ? Math.cos(angle) * spread : (Math.random() - 0.5) * spread,
        groundDust ? 0.14 + Math.random() * 0.12 : 0.35 + Math.random() * 0.65,
        groundDust ? Math.sin(angle) * spread : (Math.random() - 0.5) * spread,
      );
      sprite.scale.setScalar(r * (groundDust ? 0.24 + Math.random() * 0.12 : 0.32 + Math.random() * 0.3));
      effect.smokeDrift[i].set(
        groundDust ? Math.cos(angle) * (0.9 + Math.random() * 0.6) : (Math.random() - 0.5) * 0.5,
        groundDust ? 0.12 + Math.random() * 0.12 : 0.45 + Math.random() * 0.55,
        groundDust ? Math.sin(angle) * (0.9 + Math.random() * 0.6) : (Math.random() - 0.5) * 0.5,
      );
    }
    for (let i = 0; i < effect.debris.length; i++) {
      const angle = (i / effect.debris.length) * Math.PI * 2 + Math.random() * 0.8;
      const chunk = effect.debris[i];
      chunk.visible = true;
      chunk.scale.setScalar(1);
      chunk.position.set(Math.cos(angle) * r * 0.16, 0.3 + Math.random() * 0.5, Math.sin(angle) * r * 0.16);
      chunk.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const speed = r * (0.9 + Math.random() * 1.1);
      effect.debrisVelocities[i].set(Math.cos(angle) * speed, 2.4 + Math.random() * 2.1, Math.sin(angle) * speed);
      effect.debrisSpins[i].set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    }
    // A short, tight camera kick sells the blast without disorienting the player.
    this.shakeDuration = 0.42;
    this.shakeTime = 0.42;
    this.shakeStrength = Math.min(0.52, 0.16 + r * 0.07);
    this.shakePhase = Math.random() * Math.PI * 2;
  }

  /** Trigger a one-shot punch; returns false if the character is unavailable or busy. */
  triggerPunch(playerId: string | number, side: 'left' | 'right'): boolean {
    return this.controllers.players.get(playerId)?.triggerPunch(side) ?? false;
  }

  /** Consume animation timing markers; gameplay owns collision and damage. */
  consumePunchHits(playerId: string | number): ('left' | 'right')[] {
    return this.controllers.players.get(playerId)?.consumePunchHits() ?? [];
  }

  triggerHurt(category: 'players' | 'zombies', id: string | number): void {
    this.controllers[category].get(id)?.triggerHurt();
  }

  /** Trigger one attack on an already-rendered zombie. */
  triggerZombieAttack(zombieId: string | number): void {
    if (this.controllers.zombies.has(zombieId)) this.attacks.set(zombieId, 0.55);
  }

  /** Draw a short-lived tracer from the player to the impact point. */
  showShotTrail(from: { x: number; z: number }, to: { x: number; z: number }): void {
    if (this.disposed) return;
    if (![from.x, from.z, to.x, to.z].every(Number.isFinite)) throw new TypeError('Shot trail points must be finite');
    this.tracerStart.set(from.x, 0.62, from.z);
    this.tracerEnd.set(to.x, 0.52, to.z);
    this.tracerDirection.subVectors(this.tracerEnd, this.tracerStart);
    const length = this.tracerDirection.length();
    if (length < 1e-6) return;
    this.tracerDirection.multiplyScalar(1 / length);
    // Start just outside the player's body so the trail reads as coming from the gun.
    this.tracerStart.addScaledVector(this.tracerDirection, Math.min(0.3, length * 0.35));
    this.tracerDirection.subVectors(this.tracerEnd, this.tracerStart);
    const visibleLength = this.tracerDirection.length();
    if (visibleLength < 1e-6) return;
    this.tracerDirection.multiplyScalar(1 / visibleLength);
    const tracer = this.tracerEffects[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.tracerEffects.length;
    tracer.group.position.addVectors(this.tracerStart, this.tracerEnd).multiplyScalar(0.5);
    tracer.group.quaternion.setFromUnitVectors(this.tracerAxis, this.tracerDirection);
    tracer.group.scale.set(1, visibleLength, 1);
    tracer.group.visible = true;
    tracer.core.material.opacity = 0.95;
    tracer.glow.material.opacity = 0.3;
    tracer.age = 0;
    tracer.active = true;
  }

  /** Detach a player so they fall and fade after death. */
  triggerPlayerDeath(playerId: string | number): void {
    this.triggerDeathEffect('players', playerId);
  }

  /** Detach the last rendered zombie so it can fall and fade after its state entry is gone. */
  triggerZombieDeath(zombieId: string | number): void {
    this.triggerDeathEffect('zombies', zombieId);
  }

  private triggerDeathEffect(category: 'players' | 'zombies', id: string | number): void {
    if (this.disposed) return;
    const object = this.objects[category].get(id);
    if (!object) return;
    const controller = this.controllers[category].get(id);
    this.groups[category].remove(object);
    this.objects[category].delete(id);
    this.controllers[category].delete(id);
    if (category === 'zombies') this.attacks.delete(id);
    controller?.triggerDeath();
    const materials: DeathEffect['materials'] = [];
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const cloned = Array.isArray(mesh.material) ? mesh.material.map(material => material.clone()) : mesh.material.clone();
      mesh.material = cloned;
      for (const material of Array.isArray(cloned) ? cloned : [cloned]) {
        material.userData.outlineParameters = { visible: false };
        materials.push({ material, opacity: material.opacity });
        material.transparent = true;
        material.depthWrite = false;
        material.needsUpdate = true;
      }
    });
    this.deathGroup.add(object);
    this.deathEffects.push({ object, controller, age: 0, materials });
  }

  /** Remove all transient tracers and dying zombies, for example when restarting a run. */
  clearCombatEffects(): void {
    for (const effect of this.deathEffects) {
      this.deathGroup.remove(effect.object);
      effect.controller?.reset();
      for (const { material } of effect.materials) material.dispose();
    }
    this.deathEffects.length = 0;
    for (const tracer of this.tracerEffects) {
      tracer.active = false;
      tracer.group.visible = false;
    }
    for (const visual of this.bulletVisuals.values()) this.bulletGroup.remove(visual.group);
    this.bulletVisuals.clear();
    for (const flash of this.muzzleFlashes) {
      flash.active = false;
      flash.group.visible = false;
    }
    for (const effect of this.explosionEffects) {
      effect.active = false;
      effect.group.visible = false;
    }
    for (const effect of this.railEffects) {
      effect.active = false;
      effect.group.visible = false;
    }
    for (const effect of this.impactEffects) {
      effect.active = false;
      effect.group.visible = false;
    }
    for (const effect of this.meleeEffects) {
      effect.active = false;
      effect.group.visible = false;
    }
    for (const puff of this.trailPuffs) {
      puff.active = false;
      puff.sprite.visible = false;
    }
  }

  /** Recalculate the camera and canvas after the container or map changes size. */
  resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    let halfHeight = Math.max(this.viewHeight / 2, 5.5 * height / width);
    const bounds = this.mapBounds;
    if (bounds) {
      const fitWidth = ((bounds.maxX - bounds.minX) / 2 + 0.45) * height / width;
      // The tilted orthographic camera compresses depth, so the map needs slightly less height.
      const fitDepth = ((bounds.maxZ - bounds.minZ) / 2 + 0.45) * 0.87;
      halfHeight = Math.max(halfHeight, fitWidth, fitDepth);
      this.center.x = (bounds.minX + bounds.maxX) / 2;
      this.center.z = (bounds.minZ + bounds.maxZ) / 2;
    }
    this.camera.position.set(this.center.x, 16, this.center.z + 9);
    this.camera.lookAt(this.center.x, 0, this.center.z);
    const halfWidth = halfHeight * width / height;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /** Release GPU resources, stop observing the container and remove the canvas. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.clearCombatEffects();
    this.clearObjects();
    for (const template of this.templates.values()) this.disposeTemplate(template);
    this.templates.clear();
    this.characterSources.clear();
    this.clearBoundary();
    this.boundaryMaterial.dispose();
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.floorBase.geometry.dispose();
    this.floorBase.material.dispose();
    this.floorSurface.geometry.dispose();
    this.floorSurface.material.map?.dispose();
    this.floorSurface.material.bumpMap?.dispose();
    this.floorSurface.material.dispose();
    this.floorOverlay.geometry.dispose();
    this.floorOverlay.material.map?.dispose();
    this.floorOverlay.material.dispose();
    this.shadowGeometry.dispose();
    this.shadowTexture.dispose();
    this.shadowMaterial.dispose();
    this.pickupGeometry.dispose();
    this.pickupMaterial.dispose();
    this.bloodGeometry.dispose();
    for (const mesh of this.bloodMeshes) mesh?.dispose();
    for (const material of this.bloodMaterials) material.dispose();
    for (const texture of this.bloodTextures) texture.dispose();
    for (const tracer of this.tracerEffects) {
      tracer.core.material.dispose();
      tracer.glow.material.dispose();
    }
    this.tracerCoreGeometry.dispose();
    this.tracerGlowGeometry.dispose();
    this.bulletCoreGeometry.dispose();
    this.bulletCoreMaterial.dispose();
    this.bulletTrailGeometry.dispose();
    this.bulletTrailMaterial.dispose();
    this.muzzleFlashTexture.dispose();
    this.muzzleFlameTexture.dispose();
    this.muzzleFlameGeometry.dispose();
    for (const flash of this.muzzleFlashes) {
      flash.flameMaterial.dispose();
      flash.glowMaterial.dispose();
      flash.starMaterial.dispose();
      flash.smokeMaterial.dispose();
    }
    this.explosionTexture.dispose();
    this.smokeTexture.dispose();
    this.scorchTexture.dispose();
    this.explosionScorchGeometry.dispose();
    this.explosionDebrisGeometry.dispose();
    this.explosionDebrisMaterial.dispose();
    for (const effect of this.explosionEffects) {
      effect.coreMaterial.dispose();
      effect.flashMaterial.dispose();
      effect.lobeMaterial.dispose();
      effect.emberMaterial.dispose();
      effect.smokeMaterial.dispose();
      effect.glowMaterial.dispose();
      effect.ringMaterial.dispose();
      effect.scorchMaterial.dispose();
    }
    this.explosionRingGeometry.dispose();
    this.explosiveRingGeometry.dispose();
    this.railCoreGeometry.dispose();
    this.railGlowGeometry.dispose();
    this.railHazeGeometry.dispose();
    for (const effect of this.railEffects) {
      effect.core.material.dispose();
      effect.glow.material.dispose();
      effect.haze.material.dispose();
      effect.boltA.geometry.dispose();
      effect.boltA.material.dispose();
      effect.boltB.geometry.dispose();
      effect.boltB.material.dispose();
      effect.flareMaterial.dispose();
    }
    for (const effect of this.impactEffects) {
      effect.flashMaterial.dispose();
      effect.sparkMaterial.dispose();
      effect.dustMaterial.dispose();
    }
    this.meleeArcGeometry.dispose();
    for (const effect of this.meleeEffects) effect.arc.material.dispose();
    for (const puff of this.trailPuffs) puff.material.dispose();
    for (const style of this.bulletStyleMaterials.values()) {
      style.core.dispose();
      style.trail.dispose();
      style.glow?.dispose();
    }
    this.bulletStyleMaterials.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.lastState = undefined;
  }

  private createTracerPool(): void {
    for (let i = 0; i < 24; i++) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(this.tracerCoreGeometry, new THREE.MeshBasicMaterial({
        color: 0xffe6a3, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const glow = new THREE.Mesh(this.tracerGlowGeometry, new THREE.MeshBasicMaterial({
        color: 0xffa62e, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      disableOutline(core.material);
      disableOutline(glow.material);
      core.renderOrder = 20;
      glow.renderOrder = 19;
      group.add(glow, core);
      group.visible = false;
      this.tracerGroup.add(group);
      this.tracerEffects.push({ group, core, glow, age: 0, active: false });
    }
  }

  private createExplosionPool(): void {
    disableOutline(this.explosionDebrisMaterial);
    for (let i = 0; i < EXPLOSION_POOL; i++) {
      const group = new THREE.Group();
      const flashMaterial = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: 0xffe0b0, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(flashMaterial);
      const flash = new THREE.Sprite(flashMaterial);
      flash.renderOrder = 43;
      const coreMaterial = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: 0xff7a14, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(coreMaterial);
      const core = new THREE.Sprite(coreMaterial);
      core.renderOrder = 42;
      const lobeMaterial = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: 0xff5c08, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(lobeMaterial);
      const lobes: THREE.Sprite[] = [];
      const lobeVelocities: THREE.Vector3[] = [];
      for (let j = 0; j < EXPLOSION_LOBES; j++) {
        const sprite = new THREE.Sprite(lobeMaterial);
        sprite.renderOrder = 41;
        lobes.push(sprite);
        lobeVelocities.push(new THREE.Vector3());
      }
      const emberMaterial = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: 0xff7a18, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(emberMaterial);
      const embers: THREE.Sprite[] = [];
      const emberVelocities: THREE.Vector3[] = [];
      for (let j = 0; j < EXPLOSION_EMBERS; j++) {
        const sprite = new THREE.Sprite(emberMaterial);
        sprite.renderOrder = 41;
        embers.push(sprite);
        emberVelocities.push(new THREE.Vector3());
      }
      const smokeMaterial = new THREE.SpriteMaterial({
        map: this.smokeTexture, color: 0xa2937f, transparent: true, opacity: 0, depthWrite: false,
      });
      disableOutline(smokeMaterial);
      const smoke: THREE.Sprite[] = [];
      const smokeDrift: THREE.Vector3[] = [];
      for (let j = 0; j < EXPLOSION_SMOKE; j++) {
        const sprite = new THREE.Sprite(smokeMaterial);
        sprite.renderOrder = 40;
        smoke.push(sprite);
        smokeDrift.push(new THREE.Vector3());
      }
      const debris: THREE.Mesh[] = [];
      const debrisVelocities: THREE.Vector3[] = [];
      const debrisSpins: THREE.Vector3[] = [];
      for (let j = 0; j < EXPLOSION_DEBRIS; j++) {
        const chunk = new THREE.Mesh(this.explosionDebrisGeometry, this.explosionDebrisMaterial);
        debris.push(chunk);
        debrisVelocities.push(new THREE.Vector3());
        debrisSpins.push(new THREE.Vector3());
      }
      // Warm ground glow fakes the light spill without adding a real light to the scene.
      const glowMaterial = new THREE.MeshBasicMaterial({
        map: this.explosionTexture, color: 0xff5a08, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(glowMaterial);
      const glow = new THREE.Mesh(this.explosionScorchGeometry, glowMaterial);
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.02;
      glow.renderOrder = 4;
      // Expanding ground ring reads as the pressure wave racing outward.
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: 0xffb066, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      disableOutline(ringMaterial);
      const ring = new THREE.Mesh(this.explosionRingGeometry, ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.renderOrder = 5;
      const scorchMaterial = new THREE.MeshBasicMaterial({
        map: this.scorchTexture, transparent: true, opacity: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      disableOutline(scorchMaterial);
      const scorch = new THREE.Mesh(this.explosionScorchGeometry, scorchMaterial);
      scorch.rotation.x = -Math.PI / 2;
      scorch.renderOrder = 3;
      group.add(scorch, glow, ring, ...smoke, ...debris, ...lobes, ...embers, core, flash);
      group.visible = false;
      this.explosionGroup.add(group);
      this.explosionEffects.push({
        group, flash, flashMaterial, core, coreMaterial, lobes, lobeVelocities, lobeMaterial,
        embers, emberVelocities, emberMaterial, smoke, smokeDrift, smokeMaterial,
        debris, debrisVelocities, debrisSpins, glow, glowMaterial,
        ring, ringMaterial,
        scorch, scorchMaterial,
        radius: 2.2, age: 0, active: false,
      });
    }
  }

  private createRailPool(): void {
    for (let i = 0; i < RAIL_POOL; i++) {
      const group = new THREE.Group();
      const coreMaterial = new THREE.MeshBasicMaterial({
        color: 0xf4feff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: 0x2fb7ff, transparent: true, opacity: 0, depthWrite: false,
      });
      const hazeMaterial = new THREE.MeshBasicMaterial({
        color: 0x1a63ff, transparent: true, opacity: 0, depthWrite: false,
      });
      disableOutline(coreMaterial);
      disableOutline(glowMaterial);
      disableOutline(hazeMaterial);
      const core = new THREE.Mesh(this.railCoreGeometry, coreMaterial);
      const glow = new THREE.Mesh(this.railGlowGeometry, glowMaterial);
      const haze = new THREE.Mesh(this.railHazeGeometry, hazeMaterial);
      core.renderOrder = 36;
      glow.renderOrder = 35;
      haze.renderOrder = 34;
      const makeBolt = (color: number): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
        const material = new THREE.LineBasicMaterial({
          color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        disableOutline(material);
        const line = new THREE.Line(geometry, material);
        line.renderOrder = 37;
        return line;
      };
      const boltA = makeBolt(0xe8fbff);
      const boltB = makeBolt(0x7fdcff);
      const flareMaterial = new THREE.SpriteMaterial({
        map: this.muzzleFlashTexture, color: 0x9fe8ff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(flareMaterial);
      const flare = new THREE.Sprite(flareMaterial);
      flare.renderOrder = 38;
      group.add(haze, glow, core, boltA, boltB, flare);
      group.visible = false;
      this.railGroup.add(group);
      this.railEffects.push({
        group, core, glow, haze, boltA, boltB, flare, flareMaterial,
        start: new THREE.Vector3(), end: new THREE.Vector3(), age: 0, active: false,
      });
    }
  }

  private createImpactPool(): void {
    for (let i = 0; i < IMPACT_POOL; i++) {
      const group = new THREE.Group();
      const flashMaterial = new THREE.SpriteMaterial({
        map: this.muzzleFlashTexture, color: 0xffd9a0, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(flashMaterial);
      const flash = new THREE.Sprite(flashMaterial);
      flash.renderOrder = 47;
      const sparkMaterial = new THREE.SpriteMaterial({
        map: this.muzzleFlashTexture, color: 0xffcf7a, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(sparkMaterial);
      const sparks: THREE.Sprite[] = [];
      const velocities: THREE.Vector3[] = [];
      for (let j = 0; j < IMPACT_SPARKS; j++) {
        const spark = new THREE.Sprite(sparkMaterial);
        spark.renderOrder = 46;
        sparks.push(spark);
        velocities.push(new THREE.Vector3());
      }
      const dustMaterial = new THREE.SpriteMaterial({
        map: this.smokeTexture, color: 0xc9b48c, transparent: true, opacity: 0, depthWrite: false,
      });
      disableOutline(dustMaterial);
      const dust = new THREE.Sprite(dustMaterial);
      dust.renderOrder = 39;
      group.add(dust, ...sparks, flash);
      group.visible = false;
      this.impactGroup.add(group);
      this.impactEffects.push({
        group, flash, flashMaterial, sparks, velocities, sparkMaterial, dust, dustMaterial,
        age: 0, active: false,
      });
    }
  }

  private createMeleePool(): void {
    for (let i = 0; i < MELEE_POOL; i++) {
      const group = new THREE.Group();
      const material = new THREE.MeshBasicMaterial({
        color: 0xfff6de, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      disableOutline(material);
      const arc = new THREE.Mesh(this.meleeArcGeometry, material);
      arc.rotation.x = -Math.PI / 2;
      arc.position.y = 0.5;
      arc.renderOrder = 33;
      group.add(arc);
      group.visible = false;
      this.meleeGroup.add(group);
      this.meleeEffects.push({ group, arc, age: 0, active: false, baseAngle: 0 });
    }
  }

  private createTrailPool(): void {
    for (let i = 0; i < TRAIL_POOL; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.smokeTexture, color: 0xd8cbb8, transparent: true, opacity: 0, depthWrite: false,
      });
      disableOutline(material);
      const sprite = new THREE.Sprite(material);
      sprite.renderOrder = 39;
      sprite.visible = false;
      this.trailGroup.add(sprite);
      this.trailPuffs.push({ sprite, material, velocity: new THREE.Vector3(), age: 0, active: false });
    }
  }

  private bulletStyle(weapon: RenderWeaponId): { core: THREE.MeshBasicMaterial; trail: THREE.MeshBasicMaterial; glow?: THREE.SpriteMaterial } {
    const cached = this.bulletStyleMaterials.get(weapon);
    if (cached) return cached;
    const palette: Record<string, { core: number; trail: number; glow?: number }> = {
      pistol: { core: 0xfff3b0, trail: 0xffa632 },
      uzi: { core: 0xfffad0, trail: 0xffbf46 },
      shotgun: { core: 0xffe0a0, trail: 0xff8a2a },
      rocket_launcher: { core: 0xfff6e0, trail: 0xffb066 },
      grenade: { core: 0x9adf6a, trail: 0x6fce4a },
      rail_gun: { core: 0xdcf7ff, trail: 0x6fd4ff },
      baseball_bat: { core: 0xffffff, trail: 0xffffff },
      charge_pack: { core: 0xffd0a0, trail: 0xff6a2a },
      claymore: { core: 0xffd0a0, trail: 0xff6a2a },
      landmine: { core: 0xffd0a0, trail: 0xff6a2a },
    };
    const colors = palette[weapon] ?? palette.pistol;
    const core = new THREE.MeshBasicMaterial({ color: colors.core, depthWrite: false });
    const trail = new THREE.MeshBasicMaterial({
      color: colors.trail, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    disableOutline(core);
    disableOutline(trail);
    let glow: THREE.SpriteMaterial | undefined;
    if (colors.glow !== undefined) {
      glow = new THREE.SpriteMaterial({
        map: this.explosionTexture, color: colors.glow, transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      disableOutline(glow);
    }
    const style = { core, trail, glow };
    this.bulletStyleMaterials.set(weapon, style);
    return style;
  }

  private spawnTrailPuff(x: number, z: number, color: number): void {
    if (!this.trailPuffs.length) return;
    const puff = this.trailPuffs[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % this.trailPuffs.length;
    puff.active = true;
    puff.age = 0;
    puff.sprite.visible = true;
    puff.sprite.position.set(x + (Math.random() - 0.5) * 0.08, 0.5 + (Math.random() - 0.5) * 0.08, z + (Math.random() - 0.5) * 0.08);
    puff.sprite.scale.setScalar(0.14 + Math.random() * 0.07);
    puff.material.color.setHex(color);
    puff.material.opacity = 0.42;
    puff.velocity.set((Math.random() - 0.5) * 0.3, 0.25 + Math.random() * 0.25, (Math.random() - 0.5) * 0.3);
  }

  private addShake(strength: number, duration: number): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakePhase = Math.random() * Math.PI * 2;
  }

  /** Fire a layered rail beam with crackling arcs and an impact flare at the far end. */
  showRailBeam(from: { x: number; z: number }, to: { x: number; z: number }): void {
    if (this.disposed || !this.railEffects.length) return;
    if (![from.x, from.z, to.x, to.z].every(Number.isFinite)) throw new TypeError('Rail beam points must be finite');
    const effect = this.railEffects[this.railCursor];
    this.railCursor = (this.railCursor + 1) % this.railEffects.length;
    effect.start.set(from.x, MUZZLE_HEIGHT, from.z);
    effect.end.set(to.x, MUZZLE_HEIGHT, to.z);
    const length = effect.start.distanceTo(effect.end);
    if (length < 0.05) return;
    effect.age = 0;
    effect.active = true;
    effect.group.visible = true;
    const mid = effect.start.clone().add(effect.end).multiplyScalar(0.5);
    const direction = effect.end.clone().sub(effect.start).normalize();
    for (const mesh of [effect.core, effect.glow, effect.haze]) {
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(this.tracerAxis, direction);
      mesh.scale.set(1, length, 1);
    }
    effect.core.material.opacity = 1;
    effect.glow.material.opacity = 0.72;
    effect.haze.material.opacity = 0.34;
    effect.boltA.material.opacity = 0.95;
    effect.boltB.material.opacity = 0.8;
    effect.flare.position.copy(effect.end);
    effect.flare.scale.setScalar(1.3);
    effect.flareMaterial.opacity = 1;
    this.updateRailBolts(effect, 0.22);
    this.addShake(0.1, 0.22);
  }

  private updateRailBolts(effect: RailEffect, jitter: number): void {
    for (const [index, bolt] of [effect.boltA, effect.boltB].entries()) {
      const attribute = bolt.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = attribute.count;
      const spread = jitter * (index === 0 ? 1 : 0.65);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const wobble = i === 0 || i === count - 1 ? 0 : spread;
        attribute.setXYZ(
          i,
          effect.start.x + (effect.end.x - effect.start.x) * t + (Math.random() - 0.5) * wobble,
          effect.start.y + (effect.end.y - effect.start.y) * t + (Math.random() - 0.5) * wobble,
          effect.start.z + (effect.end.z - effect.start.z) * t + (Math.random() - 0.5) * wobble,
        );
      }
      attribute.needsUpdate = true;
    }
  }

  /** Burst of sparks plus a dust puff where a projectile lands. */
  showImpact(position: { x: number; z: number }, kind: 'enemy' | 'wall' = 'wall'): void {
    if (this.disposed || !this.impactEffects.length) return;
    if (![position.x, position.z].every(Number.isFinite)) throw new TypeError('Impact position must be finite');
    const effect = this.impactEffects[this.impactCursor];
    this.impactCursor = (this.impactCursor + 1) % this.impactEffects.length;
    const enemy = kind === 'enemy';
    effect.age = 0;
    effect.active = true;
    effect.group.visible = true;
    effect.group.position.set(position.x, 0, position.z);
    effect.flash.position.set(0, 0.5, 0);
    effect.flash.scale.setScalar(enemy ? 0.66 : 0.48);
    effect.flashMaterial.color.setHex(enemy ? 0xffb070 : 0xfff0c0);
    effect.flashMaterial.opacity = 1;
    effect.sparkMaterial.color.setHex(enemy ? 0xff8a44 : 0xffdd92);
    effect.sparkMaterial.opacity = 1;
    for (let i = 0; i < effect.sparks.length; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (enemy ? 2.6 : 2.1) + Math.random() * 3;
      effect.sparks[i].position.set(0, 0.5, 0);
      effect.sparks[i].scale.setScalar(0.13 + Math.random() * 0.1);
      effect.velocities[i].set(
        Math.cos(angle) * speed,
        1.4 + Math.random() * 2.8,
        Math.sin(angle) * speed,
      );
    }
    effect.dust.position.set(0, 0.16, 0);
    effect.dust.scale.setScalar(enemy ? 0.42 : 0.34);
    effect.dustMaterial.color.setHex(enemy ? 0x7a2a1a : 0xc9b48c);
    effect.dustMaterial.opacity = 0.45;
  }

  /** White sweep arc shown for punches and bat swings. */
  showMeleeArc(position: { x: number; z: number }, facing: { x: number; y: number }): void {
    if (this.disposed || !this.meleeEffects.length) return;
    if (![position.x, position.z, facing.x, facing.y].every(Number.isFinite)) throw new TypeError('Melee arc values must be finite');
    const effect = this.meleeEffects[this.meleeCursor];
    this.meleeCursor = (this.meleeCursor + 1) % this.meleeEffects.length;
    effect.age = 0;
    effect.active = true;
    effect.group.visible = true;
    effect.group.position.set(position.x, 0, position.z);
    effect.baseAngle = Math.atan2(facing.y, facing.x);
    effect.group.rotation.y = effect.baseAngle - 0.55;
    effect.arc.scale.setScalar(0.86);
    effect.arc.material.opacity = 0.9;
  }

  private updateCombatEffects(deltaSeconds: number): void {
    if (deltaSeconds <= 0) return;
    this.effectClock += deltaSeconds;
    for (const tracer of this.tracerEffects) {
      if (!tracer.active) continue;
      tracer.age += deltaSeconds;
      const progress = Math.min(tracer.age / TRACER_LIFETIME, 1);
      const fade = (1 - progress) ** 1.6;
      tracer.core.material.opacity = 0.95 * fade;
      tracer.glow.material.opacity = 0.3 * fade;
      if (progress >= 1) {
        tracer.active = false;
        tracer.group.visible = false;
      }
    }
    for (let i = this.deathEffects.length - 1; i >= 0; i--) {
      const effect = this.deathEffects[i];
      effect.age += deltaSeconds;
      effect.controller?.update(deltaSeconds);
      const fade = Math.min(Math.max((effect.age - DEATH_FADE_START) / (DEATH_LIFETIME - DEATH_FADE_START), 0), 1);
      for (const entry of effect.materials) entry.material.opacity = entry.opacity * (1 - fade);
      if (effect.age >= DEATH_LIFETIME) {
        this.deathGroup.remove(effect.object);
        effect.controller?.reset();
        for (const { material } of effect.materials) material.dispose();
        this.deathEffects.splice(i, 1);
      }
    }
    for (const flash of this.muzzleFlashes) {
      if (!flash.active) continue;
      flash.age += deltaSeconds;
      const flameT = Math.min(flash.age / 0.16, 1);
      flash.flameMaterial.opacity = 1 - flameT;
      flash.flame.scale.z *= 1 + 0.9 * deltaSeconds;
      flash.flame.position.x = flash.flame.scale.x * 0.5;
      // The flame lengthens a touch as it dissipates.
      flash.flame.scale.x *= 1 + 0.4 * deltaSeconds;
      const starT = Math.min(flash.age / 0.1, 1);
      flash.starMaterial.opacity = 1 - starT;
      flash.star.scale.setScalar(0.34 + starT * 0.2);
      const glowT = Math.min(flash.age / 0.14, 1);
      flash.glowMaterial.opacity = 0.9 * (1 - glowT);
      flash.glow.scale.multiplyScalar(1 + 1.5 * deltaSeconds);
      const smokeT = Math.min(flash.age / 0.5, 1);
      flash.smokeMaterial.opacity = 0.45 * (1 - smokeT);
      flash.smoke.position.x += 0.6 * deltaSeconds;
      flash.smoke.position.y += 0.3 * deltaSeconds;
      flash.smoke.scale.multiplyScalar(1 + 1.6 * deltaSeconds);
      if (flash.age >= 0.5) {
        flash.active = false;
        flash.group.visible = false;
      }
    }
    for (const effect of this.railEffects) {
      if (!effect.active) continue;
      effect.age += deltaSeconds;
      const t = Math.min(effect.age / RAIL_LIFETIME, 1);
      const fade = (1 - t) ** 1.4;
      effect.core.material.opacity = fade;
      effect.glow.material.opacity = 0.72 * fade;
      effect.haze.material.opacity = 0.34 * fade * (1 - t);
      effect.boltA.material.opacity = 0.95 * fade;
      effect.boltB.material.opacity = 0.8 * fade;
      effect.core.scale.x = effect.core.scale.z = 1 + t * 0.9;
      effect.glow.scale.x = effect.glow.scale.z = 1 + t * 1.6;
      effect.flare.scale.setScalar(1.3 + t * 1.5);
      effect.flareMaterial.opacity = fade;
      this.updateRailBolts(effect, 0.24 * (1 - t));
      if (t >= 1) {
        effect.active = false;
        effect.group.visible = false;
      }
    }
    for (const effect of this.impactEffects) {
      if (!effect.active) continue;
      effect.age += deltaSeconds;
      const t = Math.min(effect.age / IMPACT_LIFETIME, 1);
      effect.flashMaterial.opacity = Math.max(0, 0.95 - t * 2.2);
      effect.flash.scale.multiplyScalar(1 + 2.4 * deltaSeconds);
      effect.sparkMaterial.opacity = (1 - t) ** 1.2;
      for (let i = 0; i < effect.sparks.length; i++) {
        const spark = effect.sparks[i], velocity = effect.velocities[i];
        spark.position.addScaledVector(velocity, deltaSeconds);
        velocity.y -= 9 * deltaSeconds;
        spark.scale.multiplyScalar(Math.max(0.2, 1 - 1.8 * deltaSeconds));
      }
      effect.dust.scale.multiplyScalar(1 + 1.8 * deltaSeconds);
      effect.dust.position.y += 0.35 * deltaSeconds;
      effect.dustMaterial.opacity = 0.45 * (1 - t);
      if (t >= 1) {
        effect.active = false;
        effect.group.visible = false;
      }
    }
    for (const effect of this.meleeEffects) {
      if (!effect.active) continue;
      effect.age += deltaSeconds;
      const t = Math.min(effect.age / MELEE_LIFETIME, 1);
      const eased = 1 - (1 - t) ** 2;
      effect.group.rotation.y = effect.baseAngle - 0.55 + 1.1 * eased;
      effect.arc.scale.setScalar(0.86 + 0.4 * eased);
      effect.arc.material.opacity = 0.9 * (1 - t) ** 0.8;
      if (t >= 1) {
        effect.active = false;
        effect.group.visible = false;
      }
    }
    for (const puff of this.trailPuffs) {
      if (!puff.active) continue;
      puff.age += deltaSeconds;
      const t = Math.min(puff.age / TRAIL_LIFETIME, 1);
      puff.sprite.position.addScaledVector(puff.velocity, deltaSeconds);
      puff.sprite.scale.multiplyScalar(1 + 1.7 * deltaSeconds);
      puff.material.opacity = 0.42 * (1 - t) ** 1.6;
      if (t >= 1) {
        puff.active = false;
        puff.sprite.visible = false;
      }
    }
    // Armed explosives pulse a warning ring so planted traps stay readable.
    const pulse = 0.5 + 0.5 * Math.sin(this.effectClock * 7);
    for (const object of this.objects.pickups.values()) {
      const beacon = object.userData.beacon as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | undefined;
      if (!beacon) continue;
      beacon.scale.setScalar(0.92 + pulse * 0.24);
      beacon.rotation.z = this.effectClock * 1.6;
      beacon.material.opacity = 0.3 + pulse * 0.5;
    }
    for (const effect of this.explosionEffects) {
      if (!effect.active) continue;
      effect.age += deltaSeconds;
      const t = effect.age;
      const r = effect.radius;
      const flashT = Math.min(t / 0.1, 1);
      effect.flashMaterial.opacity = 0.8 * (1 - flashT) ** 1.2;
      effect.flash.scale.setScalar(r * (1.15 + flashT * 0.8));
      const coreT = Math.min(t / 0.55, 1);
      const fireFade = (1 - coreT) ** 1.5;
      effect.coreMaterial.opacity = 0.95 * fireFade;
      effect.core.position.y = 0.6 + coreT * 0.55;
      effect.core.scale.setScalar(r * (0.5 + coreT * 1.15));
      effect.coreMaterial.rotation += deltaSeconds * 0.4;
      effect.lobeMaterial.opacity = 0.6 * fireFade;
      for (let i = 0; i < effect.lobes.length; i++) {
        const sprite = effect.lobes[i], velocity = effect.lobeVelocities[i];
        sprite.position.addScaledVector(velocity, deltaSeconds);
        velocity.multiplyScalar(Math.max(0, 1 - 2.2 * deltaSeconds));
        velocity.y += 0.35 * deltaSeconds;
        sprite.scale.multiplyScalar(1 + 1.4 * deltaSeconds);
      }
      const emberT = Math.min(t / 0.7, 1);
      effect.emberMaterial.opacity = 0.75 * (1 - emberT);
      for (let i = 0; i < effect.embers.length; i++) {
        const sprite = effect.embers[i], velocity = effect.emberVelocities[i];
        sprite.position.addScaledVector(velocity, deltaSeconds);
        velocity.y -= 3.4 * deltaSeconds;
        velocity.multiplyScalar(Math.max(0, 1 - 1.4 * deltaSeconds));
        sprite.scale.multiplyScalar(Math.max(0, 1 - 0.9 * deltaSeconds));
      }
      // Smoke billows in just after the ignition flash and lingers over the wreck.
      const smokeT = Math.min(t / 2.4, 1);
      const smokeRamp = Math.min(Math.max((t - 0.1) / 0.4, 0), 1);
      effect.smokeMaterial.opacity = 0.22 * smokeRamp * (1 - smokeT);
      for (let i = 0; i < effect.smoke.length; i++) {
        const sprite = effect.smoke[i], drift = effect.smokeDrift[i];
        sprite.position.addScaledVector(drift, deltaSeconds);
        sprite.scale.multiplyScalar(1 + 0.45 * deltaSeconds);
      }
      // Metal shards arc away, bounce once, then shrink into the smoke.
      for (let i = 0; i < effect.debris.length; i++) {
        const chunk = effect.debris[i];
        if (!chunk.visible) continue;
        const velocity = effect.debrisVelocities[i], spin = effect.debrisSpins[i];
        velocity.y -= 11 * deltaSeconds;
        chunk.position.addScaledVector(velocity, deltaSeconds);
        chunk.rotation.x += spin.x * deltaSeconds;
        chunk.rotation.y += spin.y * deltaSeconds;
        chunk.rotation.z += spin.z * deltaSeconds;
        if (chunk.position.y < 0.05) {
          chunk.position.y = 0.05;
          velocity.y = Math.abs(velocity.y) * 0.32;
          velocity.x *= 0.62;
          velocity.z *= 0.62;
          spin.multiplyScalar(0.55);
          if (velocity.y < 0.35) velocity.y = 0;
        }
        if (t > 1.25) chunk.scale.setScalar(Math.max(0.001, 1 - (t - 1.25) / 0.35));
        if (t > 1.6) chunk.visible = false;
      }
      const ringT = Math.min(t / 0.5, 1);
      effect.ring.scale.setScalar(r * (0.5 + ringT * 1.5));
      effect.ringMaterial.opacity = 0.55 * (1 - ringT) ** 1.6;
      const glowT = Math.min(t / 0.45, 1);
      effect.glowMaterial.opacity = 0.16 * (1 - glowT) ** 1.5;
      effect.glow.scale.setScalar(r * (2.1 + glowT * 0.5));
      // The scorch mark holds for a few seconds, then fades back into the sand.
      const scorchFade = t < 3.2 ? 1 : Math.max(0, 1 - (t - 3.2) / (EXPLOSION_LIFETIME - 3.2));
      effect.scorchMaterial.opacity = 0.62 * scorchFade;
      if (t >= EXPLOSION_LIFETIME) {
        effect.active = false;
        effect.group.visible = false;
      }
    }
  }

  /** Apply a brief decaying camera kick for nearby blasts. */
  private updateCameraShake(deltaSeconds: number): void {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - deltaSeconds);
      const falloff = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const strength = this.shakeStrength * falloff * falloff;
      this.shakePhase += deltaSeconds * 46;
      const offsetX = Math.sin(this.shakePhase) * strength;
      const offsetZ = Math.cos(this.shakePhase * 1.63) * strength * 0.55;
      this.camera.position.set(this.center.x + offsetX, 16, this.center.z + 9 + offsetZ);
      this.camera.lookAt(this.center.x + offsetX * 0.4, 0, this.center.z + offsetZ * 0.4);
    } else if (this.shakeStrength !== 0) {
      this.shakeStrength = 0;
      this.shakeDuration = 0;
      this.camera.position.set(this.center.x, 16, this.center.z + 9);
      this.camera.lookAt(this.center.x, 0, this.center.z);
    }
  }

  private sync(state: RenderState): void {
    const floors = state.floors ?? DEFAULT_FLOORS;
    this.syncEnvironment(floors, state.patches ?? []);
    this.syncCategory('players', state.players);
    this.syncCategory('zombies', state.zombies);
    this.syncCategory('walls', state.walls);
    this.syncCategory('barrels', state.barrels ?? []);
    this.syncCategory('pickups', state.pickups ?? []);
    this.syncCategory('medkits', state.medkits ?? []);
    this.syncBoundary(floors);
    this.syncBlood(state.blood);
  }

  /** Draw one continuous textured ground slab instead of dozens of repeated tiles. */
  private syncEnvironment(floors: readonly RenderObject[], patches: readonly RenderObject[]): void {
    if (!floors.length) {
      for (const mesh of [this.backdrop, this.floorBase, this.floorSurface, this.floorOverlay]) mesh.visible = false;
      return;
    }
    const minX = Math.min(...floors.map(f => f.x)) - 0.5;
    const maxX = Math.max(...floors.map(f => f.x)) + 0.5;
    const minZ = Math.min(...floors.map(f => f.z)) - 0.5;
    const maxZ = Math.max(...floors.map(f => f.z)) + 0.5;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    // Let the sand run past the playable bounds so the camera never shows a hard arena edge.
    const surfaceWidth = width + 3.4;
    const surfaceDepth = depth + 3.4;
    const key = `${Math.round(surfaceWidth * 100)}x${Math.round(surfaceDepth * 100)}`;
    if (key !== this.floorSurfaceKey) {
      this.floorSurfaceKey = key;
      const anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const textureWidth = Math.max(480, Math.min(2048, Math.round(surfaceWidth * 96)));
      const textureHeight = Math.max(320, Math.min(2048, Math.round(surfaceDepth * 96)));
      const { map, bump } = createSandSurface(textureWidth, textureHeight, anisotropy);
      bump.repeat.set(surfaceWidth / 2.5, surfaceDepth / 2.5);
      bump.needsUpdate = true;
      const material = this.floorSurface.material;
      material.map?.dispose();
      material.bumpMap?.dispose();
      material.map = map;
      material.bumpMap = bump;
      material.bumpScale = 0.02;
      material.needsUpdate = true;
    }
    this.backdrop.visible = true;
    this.backdrop.position.set(centerX, -0.075, centerZ);
    this.floorBase.visible = true;
    this.floorBase.position.set(centerX, -0.018, centerZ);
    this.floorBase.scale.set(surfaceWidth + 0.28, surfaceDepth + 0.28, 1);
    this.floorSurface.visible = true;
    this.floorSurface.position.set(centerX, 0, centerZ);
    this.floorSurface.scale.set(surfaceWidth, surfaceDepth, 1);
    this.floorOverlay.visible = patches.length > 0;
    if (patches.length) {
      this.floorOverlay.position.set(patches[0].x, 0.006, patches[0].z);
      this.floorOverlay.scale.set(surfaceWidth, surfaceDepth, 1);
    }
  }

  private syncCategory(category: Category, entries: readonly RenderObject[]): void {
    const objects = this.objects[category];
    const seen = new Set<string | number>();
    for (const entry of entries) {
      seen.add(entry.id);
      let object = objects.get(entry.id);
      const characterName = category === 'players'
        ? (entry as RenderPlayer).model ?? (entry.id === 2 ? 'player2' : 'player')
        : category === 'zombies' ? (entry as RenderZombie).model ?? 'zombie' : undefined;
      const pickupModel = category === 'pickups' ? (entry as RenderPickup).model ?? 'pistol' : undefined;
      const modelName = (characterName ?? pickupModel) as ModelName | undefined;
      if (object && modelName && object.userData.modelName !== modelName) {
        this.groups[category].remove(object);
        this.controllers[category as 'players' | 'zombies'].get(entry.id)?.reset();
        this.controllers[category as 'players' | 'zombies'].delete(entry.id);
        objects.delete(entry.id);
        object = undefined;
      }
      if (!object) {
        object = new THREE.Group();
        object.userData.modelName = modelName;
        let model: THREE.Object3D;
        const source = characterName && this.characterSources.get(characterName);
        let controller: CharacterController | undefined;
        if (source && characterName) {
          try {
            const raw = cloneSkeleton(source);
            const characterId = characterName as 'player' | 'player2' | 'zombie' | 'strong_zombie' | 'fast_zombie' | 'red_demon';
            controller = createCharacterController(raw, characterId, CHARACTER_WIDTH_SCALE);
            model = this.normalizeModel(characterName, raw);
            this.controllers[category as 'players' | 'zombies'].set(entry.id, controller);
          } catch (error) {
            console.warn(`Could not animate ${characterName}; using static model.`, error);
            model = cloneSkeleton(this.templates.get(characterName)!);
          }
        } else {
          model = cloneSkeleton(this.templates.get(modelName ?? CATEGORY_MODEL[category])!);
        }
        if (characterName) model.rotation.y = Math.PI;
        if (category === 'pickups') {
          const pickup = entry as RenderPickup;
          object.name = '__render_weapon_pickup';
          model.position.y = pickup.flat ? 0.02 : 0.16;
          if (pickup.beacon) {
            const material = new THREE.MeshBasicMaterial({
              color: pickup.beacon === 'armed' ? 0xff3d2e : 0xffb020,
              transparent: true, opacity: 0.85, depthWrite: false,
            });
            disableOutline(material);
            const beacon = new THREE.Mesh(this.explosiveRingGeometry, material);
            beacon.rotation.x = -Math.PI / 2;
            beacon.position.y = 0.03;
            beacon.renderOrder = 6;
            object.userData.beacon = beacon;
            object.add(beacon);
          }
          if (pickup.marker !== false) {
            const marker = new THREE.Mesh(this.pickupGeometry, this.pickupMaterial);
            marker.rotation.x = -Math.PI / 2;
            marker.position.y = 0.025;
            object.add(marker);
          }
        }
        object.add(model);
        const shadowScale = CONTACT_SHADOW_SCALE[category];
        if (shadowScale) {
          const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
          shadow.name = '__render_shadow';
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.y = 0.012;
          shadow.scale.set(shadowScale, shadowScale, 1);
          shadow.renderOrder = 1;
          object.add(shadow);
        }
        if (category === 'patches') {
          model.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
              if (!material) continue;
              material.polygonOffset = true;
              material.polygonOffsetFactor = -2;
              material.polygonOffsetUnits = -2;
            }
          });
        }
        if (category === 'players') {
          const rack = new THREE.Group();
          rack.name = '__render_weapons';
          for (const weaponName of WEAPON_ORDER) {
            const weapon = cloneSkeleton(this.templates.get(weaponName)!);
            weapon.name = `__render_weapon_${weaponName}`;
            // The mount maps weapon +X to character +Z. The placeholder points -Z.
            weapon.rotation.y = weapon.rotation.y !== 0 ? 0 : -Math.PI / 2;
            rack.add(weapon);
          }
          if (controller) controller.weaponMount.add(rack);
          else {
            rack.position.set(0.28, 0.55, -0.18);
            object.add(rack);
          }
        }
        objects.set(entry.id, object);
        this.groups[category].add(object);
      }
      object.position.set(entry.x, 0, entry.z);
      object.rotation.y = entry.rotation ?? 0;
      if (category === 'players') {
        const playerEntry = entry as RenderPlayer;
        const active = playerEntry.weapon ?? (playerEntry.pistol === false ? 'unarmed' : 'pistol');
        const rack = object.getObjectByName('__render_weapons');
        for (const weaponName of WEAPON_ORDER) {
          const weapon = rack?.getObjectByName(`__render_weapon_${weaponName}`);
          if (weapon) weapon.visible = active === weaponName;
        }
        object.scale.setScalar(1);
      } else if (category === 'zombies') {
        const zombieEntry = entry as RenderZombie;
        const scale = ZOMBIE_SCALE[zombieEntry.model ?? 'zombie'] * (zombieEntry.scale ?? 1);
        object.scale.setScalar(scale);
      }
    }
    for (const [id, object] of objects) {
      if (!seen.has(id)) {
        this.groups[category].remove(object);
        objects.delete(id);
        if (category === 'pickups') {
          const beacon = object.userData.beacon as THREE.Mesh | undefined;
          const material = beacon?.material;
          if (material instanceof THREE.Material) material.dispose();
        }
        if (category === 'players' || category === 'zombies') {
          this.controllers[category].get(id)?.reset();
          this.controllers[category].delete(id);
          if (category === 'zombies') this.attacks.delete(id);
        }
      }
    }
  }

  private clearBoundary(): void {
    for (const child of this.boundaryGroup.children) {
      (child as THREE.LineLoop).geometry.dispose();
    }
    this.boundaryGroup.clear();
    this.boundaryKey = '';
  }

  private syncBoundary(floors: readonly RenderObject[]): void {
    if (!floors.length) {
      this.clearBoundary();
      if (this.mapBounds) {
        this.mapBounds = undefined;
        this.mapBoundsKey = '';
        this.resize();
      }
      return;
    }
    const minX = Math.min(...floors.map(f => f.x)) - 0.5;
    const maxX = Math.max(...floors.map(f => f.x)) + 0.5;
    const minZ = Math.min(...floors.map(f => f.z)) - 0.5;
    const maxZ = Math.max(...floors.map(f => f.z)) + 0.5;
    const key = `${minX},${maxX},${minZ},${maxZ}`;
    if (key !== this.mapBoundsKey) {
      this.mapBoundsKey = key;
      this.mapBounds = { minX, maxX, minZ, maxZ };
      this.resize();
    }
    if (!this.showBoundary) { this.clearBoundary(); return; }
    if (key === this.boundaryKey) return;
    this.clearBoundary();
    this.boundaryKey = key;
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(minX, 0.02, minZ), new THREE.Vector3(maxX, 0.02, minZ),
      new THREE.Vector3(maxX, 0.02, maxZ), new THREE.Vector3(minX, 0.02, maxZ),
    ]);
    this.boundaryGroup.add(new THREE.LineLoop(geometry, this.boundaryMaterial));
  }

  private syncBullets(entries: readonly RenderBullet[], deltaSeconds: number): void {
    const seen = new Set<string | number>();
    for (const entry of entries) {
      seen.add(entry.id);
      const weapon = entry.weapon ?? 'pistol';
      let visual = this.bulletVisuals.get(entry.id);
      if (!visual) {
        const style = this.bulletStyle(weapon);
        const group = new THREE.Group();
        const core = new THREE.Mesh(this.bulletCoreGeometry, style.core);
        const trail = new THREE.Mesh(this.bulletTrailGeometry, style.trail);
        core.renderOrder = 6;
        trail.renderOrder = 5;
        group.add(trail, core);
        let glow: THREE.Sprite | undefined;
        if (style.glow) {
          glow = new THREE.Sprite(style.glow);
          glow.scale.setScalar(weapon === 'rocket_launcher' ? 0.5 : 0.34);
          glow.renderOrder = 7;
          group.add(glow);
        }
        // Thrown grenades and rockets fly as their actual models, not as glowing orbs.
        let model: THREE.Object3D | undefined;
        if (weapon === 'grenade' || weapon === 'rocket_launcher') {
          const template = this.templates.get(weapon);
          if (template) {
            model = cloneSkeleton(template);
            model.rotation.order = 'YXZ';
            model.rotation.set(0, 0, 0);
            core.visible = false;
            group.add(model);
          }
        }
        this.bulletGroup.add(group);
        visual = { group, core, trail, glow, model, weapon, trailTimer: 0, spin: 0 };
        this.bulletVisuals.set(entry.id, visual);
      }
      visual.group.position.set(entry.x, MUZZLE_HEIGHT, entry.z);
      const weaponScale = weapon === 'rocket_launcher' ? 1 : weapon === 'grenade' ? 1.5 : weapon === 'uzi' ? 0.85 : 1;
      visual.group.scale.setScalar(weaponScale);
      const vx = entry.vx ?? 1, vz = entry.vz ?? 0;
      const length = Math.hypot(vx, vz) || 1;
      this.bulletDirection.set(vx / length, 0, vz / length);
      visual.trail.quaternion.setFromUnitVectors(this.bulletUp, this.bulletDirection);
      visual.trail.position.copy(this.bulletDirection).multiplyScalar(-0.21);
      if (visual.model) {
        // Point the model's +X muzzle along the flight path; grenades tumble.
        visual.spin += deltaSeconds * (weapon === 'grenade' ? 9 : 1.2);
        visual.model.rotation.y = Math.atan2(-vz, vx);
        if (weapon === 'grenade') {
          visual.model.rotation.x = visual.spin;
          visual.model.rotation.z = visual.spin * 0.6;
        }
      }
      // A thrown grenade is a silent lump; only rockets leave an exhaust trail.
      visual.trail.visible = weapon !== 'grenade';
      if (deltaSeconds > 0 && weapon === 'rocket_launcher') {
        visual.trailTimer -= deltaSeconds;
        if (visual.trailTimer <= 0) {
          // Puff from the tail of the rocket rather than its grip origin.
          this.spawnTrailPuff(entry.x - (vx / length) * 0.3, entry.z - (vz / length) * 0.3, 0x9c9184);
          visual.trailTimer = 0.03;
        }
      }
      if (visual.glow) {
        if (weapon === 'grenade') {
          // Blink faster as the fuse burns down so the throw reads as dangerous.
          const urgency = 1 - Math.min(Math.max((entry.fuse ?? 0.65) / 0.65, 0), 1);
          const blink = 0.5 + 0.5 * Math.sin(this.effectClock * (18 + urgency * 28));
          visual.glow.scale.setScalar(0.34 + blink * 0.2);
          visual.glow.material.opacity = 0.35 + blink * 0.55;
        } else {
          visual.glow.scale.setScalar(0.46 + Math.random() * 0.14);
        }
      }
    }
    for (const [id, visual] of this.bulletVisuals) {
      if (seen.has(id)) continue;
      this.bulletGroup.remove(visual.group);
      this.bulletVisuals.delete(id);
    }
  }

  private syncBlood(entries: readonly RenderBlood[]): void {
    const buckets: RenderBlood[][] = [[], [], [], []];
    for (const entry of entries) {
      const key = typeof entry.id === 'number' ? entry.id : entry.x * 1000 + entry.z;
      buckets[Math.abs(Math.floor(key)) % 4].push(entry);
    }
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let variant = 0; variant < 4; variant++) {
      const bucket = buckets[variant];
      let mesh = this.bloodMeshes[variant];
      if (bucket.length > this.bloodCapacities[variant]) {
        if (mesh) {
          this.bloodGroup.remove(mesh);
          mesh.dispose();
        }
        this.bloodCapacities[variant] = Math.max(bucket.length, this.bloodCapacities[variant] * 2, 16);
        mesh = new THREE.InstancedMesh(this.bloodGeometry, this.bloodMaterials[variant], this.bloodCapacities[variant]);
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        this.bloodGroup.add(mesh);
        this.bloodMeshes[variant] = mesh;
      }
      if (!mesh) continue;
      for (let i = 0; i < bucket.length; i++) {
        const entry = bucket[i];
        const radius = Math.max(0.01, entry.radius ?? 0.7);
        position.set(entry.x, 0.02 + (i % 16) * 0.00008, entry.z);
        rotation.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, entry.rotation ?? 0));
        scale.set(radius * 2, radius * 2, 1);
        matrix.compose(position, rotation, scale);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.count = bucket.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private clearObjects(only?: Category): void {
    for (const category of ['players', 'zombies'] as const) {
      if (only && only !== category) continue;
      for (const controller of this.controllers[category].values()) controller.reset();
      this.controllers[category].clear();
    }
    if (!only || only === 'zombies') this.attacks.clear();
    for (const category of Object.keys(this.objects) as Category[]) {
      if (only && only !== category) continue;
      if (category === 'pickups') {
        for (const object of this.objects[category].values()) {
          const material = (object.userData.beacon as THREE.Mesh | undefined)?.material;
          if (material instanceof THREE.Material) material.dispose();
        }
      }
      this.groups[category].clear();
      this.objects[category].clear();
    }
  }

  private normalizeModel(name: ModelName, model: THREE.Object3D): THREE.Object3D {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (bounds.isEmpty() || size.x <= 0 || size.y <= 0 || size.z <= 0) return model;

    const wrapper = new THREE.Group();
    if (name === 'patches') {
      // Authored in metres relative to the arena centre; keep the designed footprint.
      wrapper.add(model);
      return wrapper;
    }
    if (WEAPON_MODELS.has(name)) {
      // Assets are authored in metres with the grip at the origin and muzzle +X.
      // The pickup wrapper points -Z; held clones zero this rotation on the weapon mount.
      wrapper.rotation.y = Math.PI / 2;
    } else if (name === 'barrel' || name === 'medkit') {
      const footprint = name === 'barrel' ? 0.5 : 0.44;
      const scale = footprint / Math.max(size.x, size.z);
      wrapper.scale.setScalar(scale);
      wrapper.position.set(
        -(bounds.min.x + bounds.max.x) / 2 * scale,
        -bounds.min.y * scale,
        -(bounds.min.z + bounds.max.z) / 2 * scale,
      );
    } else {
      const scale = name === 'floor'
        ? new THREE.Vector3(1 / size.x, 1, 1 / size.z)
        : name === 'wall_straight'
          ? new THREE.Vector3(0.94 / size.x, 0.7 / size.y, 0.75 / size.z)
          : CHARACTER_MODELS.has(name)
            ? new THREE.Vector3().setScalar(CHARACTER_HEIGHT / size.y)
            : new THREE.Vector3().setScalar(1 / size.y);
      wrapper.scale.copy(scale);
      wrapper.position.set(
        -(bounds.min.x + bounds.max.x) / 2 * scale.x,
        -(name === 'floor' ? bounds.max.y : bounds.min.y) * scale.y,
        -(bounds.min.z + bounds.max.z) / 2 * scale.z,
      );
    }
    wrapper.add(model);
    return wrapper;
  }

  private makePlaceholder(name: ModelName): THREE.Object3D {
    const group = new THREE.Group();
    const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    if (name === 'floor') box(1, 0.05, 1, 0xd7cccb, 0, -0.025, 0);
    else if (name === 'wall_straight') box(1, 0.7, 0.75, 0x999999, 0, 0.35, 0);
    else if (name === 'pistol') box(0.12, 0.12, 0.4, 0x282828, 0, 0, -0.1);
    else if (name === 'barrel') {
      box(0.62, 0.9, 0.62, 0xa2a2a7, 0, 0.45, 0);
      box(0.66, 0.08, 0.66, 0x39393e, 0, 0.26, 0);
    } else if (name === 'medkit') box(0.55, 0.55, 0.55, 0xd95a25, 0, 0.275, 0);
    else if (name === 'patches') { /* Missing decal is less distracting than a solid overlay. */ }
    else {
      box(0.38, 0.45, 0.25, name === 'player' ? 0xb97f60 : name === 'player2' ? 0x5e83ac : 0x858487, 0, 0.4, 0);
      box(0.4, 0.35, 0.35, name === 'player' ? 0x292321 : name === 'player2' ? 0x26364b : 0x3c3d42, 0, 0.8, 0);
      box(0.14, 0.3, 0.16, 0x333333, -0.12, 0.15, 0);
      box(0.14, 0.3, 0.16, 0x333333, 0.12, 0.15, 0);
    }
    return group;
  }

  private disposeTemplate(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) {
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          materials.add(material);
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) textures.add(value);
          }
        }
      }
    });
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
  }
}
