/**
 * 全部数值集中在这里，调平衡只改这一个文件。
 * 数字来自 DESIGN.md 的首版估算，全部标【待设计验证】；手感不对就直接改常量。
 */

export type EnemyKind = 'bat' | 'grub' | 'worm' | 'spitter' | 'turret';

export interface EnemyDef {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  readonly score: number;
  /** 接触伤害（心） */
  readonly touch: number;
  /** 从第几波开始出现 */
  readonly fromWave: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  bat: { kind: 'bat', name: '洞蝠', hp: 30, speed: 5.2, radius: 0.45, score: 10, touch: 1, fromWave: 1 },
  grub: { kind: 'grub', name: '岩壳虫', hp: 70, speed: 3.2, radius: 0.55, score: 20, touch: 1, fromWave: 2 },
  worm: { kind: 'worm', name: '钻头蠕虫', hp: 60, speed: 3.4, radius: 0.5, score: 25, touch: 1, fromWave: 3 },
  spitter: { kind: 'spitter', name: '孢子射手', hp: 45, speed: 2.4, radius: 0.5, score: 30, touch: 1, fromWave: 4 },
  turret: { kind: 'turret', name: '晶簇炮台', hp: 120, speed: 0, radius: 0.62, score: 60, touch: 1, fromWave: 4 },
};

export const RULES = {
  /** 每层洞穴尺寸（米），1 米一格 */
  caveWidth: 96,
  caveHeight: 28,

  /** 玩家 */
  heartMax: 5,
  heartMaxCap: 8,
  iframes: 1.2,
  bodyHalfW: 0.4,
  bodyHalfH: 0.58,
  moveSpeed: 8.0,
  moveAccel: 55,
  airControl: 0.75,
  gravity: 0,
  floatSpeed: 7.0,
  jetAccel: 30,
  jetMaxRise: 7,
  fuelMax: 3.0,
  fuelRefill: 0.6,
  fuelIgniteLock: 0.8,
  dashSpeed: 18,
  dashTime: 0.16,
  dashCooldown: 1.1,
  /** 下落时的最大速度，防止穿格 */
  maxFall: 22,

  /** 主武器 */
  bulletSpeed: 36,
  fireRate: 6,
  bulletDmg: 10,
  bulletSpread: 0.026,
  bulletRadius: 0.14,

  /** 钻头 */
  drillDps: 22,
  drillEnemyDmg: 18,
  drillTick: 0.3,
  drillReach: 1.5,

  /** 岩浆：第几层开始出现、每秒伤害、是否只在低处 */
  lavaFromLayer: 3,
  lavaChance: 0.22,

  /** 晶石 */
  crystalScore: 5,
  crystalPickup: 2.2,
  crystalPickupMax: 4.6,
  crystalKeep: 0.12,

  /** 波次 */
  wavesPerLayer: 5,
  quotaBase: 3,
  quotaPerWave: 2,
  quotaCap: 22,
  spawnBase: 1.25,
  spawnPerWave: 0.07,
  spawnMin: 0.35,
  concurrentBase: 3,
  concurrentPerWave: 2,
  concurrentCap: 16,

  /** 层数缩放 */
  hpPerLayer: 0.16,
  speedPerLayer: 0.03,
  layerBonus: 400,

  /** 连击 */
  comboWindow: 2.5,
  comboStep: 0.1,
  comboCap: 3.0,

  /** 镜头 */
  camFov: 50,
  camLandscapeHeight: 9.5,
  camWideHeight: 11.5,
  camPortraitWidth: 9,
  camPortraitHeight: 12,
  camLead: 1.6,
  camSmooth: 0.12,
  camUp: 0.9,
};

export const WAVE_QUOTA = (wave: number): number =>
  Math.min(RULES.quotaCap, RULES.quotaBase + RULES.quotaPerWave * wave);

export const SPAWN_INTERVAL = (wave: number): number =>
  Math.max(RULES.spawnMin, RULES.spawnBase - RULES.spawnPerWave * wave);

export const CONCURRENT_CAP = (wave: number): number =>
  Math.min(RULES.concurrentCap, RULES.concurrentBase + RULES.concurrentPerWave * wave);

export const layerHpScale = (layer: number): number => 1 + RULES.hpPerLayer * (layer - 1);

export const layerSpeedScale = (layer: number): number => 1 + RULES.speedPerLayer * (layer - 1);

export const comboMultiplier = (combo: number): number =>
  Math.min(RULES.comboCap, 1 + RULES.comboStep * combo);

export const KILL_SCORE = (kind: EnemyKind, layer: number, combo: number): number =>
  Math.round(ENEMIES[kind].score * layerSpeedScale(layer) * comboMultiplier(combo));

/** 浅层与深层的配色。深层的岩浆红只换环境色，不加新机制。 */
export interface Palette {
  readonly rock: number;
  readonly rockDark: number;
  readonly background: number;
  readonly fog: number;
  readonly accent: number;
}

export const PALETTES: readonly Palette[] = [
  { rock: 0x6b7aa6, rockDark: 0x39445f, background: 0x141a2a, fog: 0x1b2336, accent: 0x43e2c4 },
  { rock: 0x7a6278, rockDark: 0x3e2f45, background: 0x1c1420, fog: 0x241a2b, accent: 0x57e0ff },
  { rock: 0x8a5a4a, rockDark: 0x452823, background: 0x21120f, fog: 0x2c1916, accent: 0xff8a4c },
];

export const paletteFor = (layer: number): Palette => PALETTES[Math.min(PALETTES.length - 1, Math.floor((layer - 1) / 2))];

/** 可拾取的武器。弹药打空自动回退到矿枪，不会「没子弹就废了」。 */
export type WeaponKind = 'gun' | 'shotgun' | 'nail' | 'grenade' | 'frost';

export interface WeaponDef {
  readonly kind: WeaponKind;
  readonly name: string;
  /** 拾取时给的弹药；矿枪是无限 */
  readonly ammo: number;
  readonly fireRate: number;
  readonly damage: number;
  readonly speed: number;
  readonly radius: number;
  readonly pellets: number;
  readonly spread: number;
  readonly pierce: number;
  readonly life: number;
  /** 命中后的爆炸半径，0 表示不爆 */
  readonly explode: number;
  /** 命中减速时长（秒），0 表示不减速 */
  readonly slow: number;
  readonly color: number;
  /** 弹体拉长倍数：越大越像针，1 左右是圆弹 */
  readonly stretch: number;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  gun: {
    kind: 'gun', name: '矿枪', ammo: Infinity, fireRate: 6, damage: 10, speed: 36,
    radius: 0.14, pellets: 1, spread: 0.026, pierce: 0, life: 1.6, explode: 0, slow: 0,
    color: 0x2fd6f0, stretch: 2.6,
  },
  shotgun: {
    kind: 'shotgun', name: '燧发霰弹', ammo: 26, fireRate: 1.9, damage: 8, speed: 30,
    radius: 0.12, pellets: 8, spread: 0.17, pierce: 0, life: 0.55, explode: 0, slow: 0,
    color: 0xffb020, stretch: 1.5,
  },
  nail: {
    kind: 'nail', name: '穿岩钉', ammo: 26, fireRate: 3.4, damage: 25, speed: 44,
    radius: 0.12, pellets: 1, spread: 0.008, pierce: 3, life: 1.4, explode: 0, slow: 0,
    color: 0x9fb4d8, stretch: 4.4,
  },
  grenade: {
    kind: 'grenade', name: '蜂蜜榴弹', ammo: 14, fireRate: 1.2, damage: 40, speed: 18,
    radius: 0.3, pellets: 1, spread: 0, pierce: 0, life: 1.4, explode: 2.2, slow: 1.8,
    color: 0xff8a1a, stretch: 1.1,
  },
  frost: {
    kind: 'frost', name: '冻结射线', ammo: 150, fireRate: 12, damage: 6, speed: 46,
    radius: 0.1, pellets: 1, spread: 0.02, pierce: 1, life: 0.5, explode: 0, slow: 1.2,
    color: 0x66d8ff, stretch: 3.6,
  },
};

export const DROP_CHANCE = 0.08;

/** 局外零件：晶石买、永久生效，只买便利不买伤害 */
export interface PartDef {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly desc: string;
}

export const PARTS: readonly PartDef[] = [
  { id: 'fuel', name: '备用燃料罐', price: 5, desc: '开局燃料 +1 秒' },
  { id: 'heart', name: '加固心包', price: 25, desc: '开局心上限 +1（最多 +2）' },
  { id: 'magnet', name: '磁力靴', price: 40, desc: '晶石吸取半径 +1.5 米' },
];

export const BANK_RATE = 0.12;
