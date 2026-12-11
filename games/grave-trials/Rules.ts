export type CharacterId = 'warden' | 'archer' | 'mage' | 'healer' | 'frost' | 'shadow' | 'star' | 'iron';
export type EnemyType = 'wisp' | 'wraith' | 'thrower' | 'boss1' | 'boss2' | 'boss3' | 'boss4' | 'boss5';
export type SkillKind = 'shield' | 'volley' | 'meteor' | 'heal' | 'frost' | 'shadow' | 'snipe' | 'taunt';
export type EquipSlot = 'weapon' | 'armor' | 'charm';

export interface CharacterDef {
  readonly id: CharacterId;
  readonly name: string;
  readonly role: string;
  readonly color: number;
  readonly accent: number;
  readonly hp: number;
  readonly atk: number;
  readonly def: number;
  readonly range: number;
  readonly cooldown: number;
  readonly skill: SkillKind;
  readonly skillName: string;
  readonly skillCooldown: number;
}

export interface EnemyDef {
  readonly name: string;
  readonly hp: number;
  readonly atk: number;
  readonly speed: number;
  readonly range: number;
  readonly cooldown: number;
  readonly ranged: boolean;
  readonly color: number;
  readonly accent: number;
  readonly scale: number;
  readonly xp: number;
}

export interface ZoneDef {
  readonly name: string;
  readonly subtitle: string;
  readonly ground: number;
  readonly path: number;
  readonly prop: number;
  readonly accent: number;
  readonly fog: number;
  readonly boss: EnemyType;
  readonly enemies: readonly EnemyType[];
}

export interface ItemDef {
  readonly id: string;
  readonly name: string;
  readonly slot: EquipSlot;
  readonly atk: number;
  readonly hp: number;
  readonly def: number;
  readonly skill: number;
  readonly zone: number;
}

export type EquipLoadout = Partial<Record<EquipSlot, string>>;

export interface Progress {
  level: number;
  xp: number;
  unlocked: CharacterId[];
  zone: number;
  completed: boolean;
  inventory: string[];
  equipment: Partial<Record<CharacterId, EquipLoadout>>;
  resources: { wood: number; stone: number };
  /** 营地等级：用木头 / 石块在篝火处升级，永久提升全队属性。 */
  campLevel: number;
}

export const SAVE_KEY = 'gameset:grave-trials:save';
export const MAX_LEVEL = 30;
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'armor', 'charm'];

/** 营地最高等级与每级收益：加在每名角色的 HP / ATK / DEF 上。 */
export const CAMP_MAX_LEVEL = 5;
export const CAMP_HP_PER_LEVEL = 16;
export const CAMP_ATK_PER_LEVEL = 1;
export const CAMP_DEF_PER_LEVEL = 1;

/** 升级到下一级要付的材料：等级越高越贵。 */
export function campUpgradeCost(level: number): { wood: number; stone: number } {
  return { wood: 6 + level * 4, stone: 4 + level * 3 };
}

export const CHARACTERS: readonly CharacterDef[] = [
  {
    id: 'warden',
    name: '守灯人',
    role: '坦克',
    color: 0x6fd6b0,
    accent: 0x2f7a52,
    hp: 160,
    atk: 10,
    def: 12,
    range: 2.4,
    cooldown: 0.7,
    skill: 'shield',
    skillName: '盾墙',
    skillCooldown: 12,
  },
  {
    id: 'archer',
    name: '棘弓手',
    role: '远程',
    color: 0xe0a65a,
    accent: 0x8a541f,
    hp: 90,
    atk: 18,
    def: 4,
    range: 6.5,
    cooldown: 0.55,
    skill: 'volley',
    skillName: '穿透箭',
    skillCooldown: 8,
  },
  {
    id: 'mage',
    name: '灰烬术士',
    role: '范围输出',
    color: 0x9a7be8,
    accent: 0x5a3f9e,
    hp: 85,
    atk: 20,
    def: 3,
    range: 5.2,
    cooldown: 0.8,
    skill: 'meteor',
    skillName: '灰烬爆',
    skillCooldown: 10,
  },
  {
    id: 'healer',
    name: '苔语医师',
    role: '治疗',
    color: 0x8fd8a8,
    accent: 0x3f7d57,
    hp: 100,
    atk: 10,
    def: 5,
    range: 5.2,
    cooldown: 0.9,
    skill: 'heal',
    skillName: '治疗光环',
    skillCooldown: 14,
  },
  {
    id: 'frost',
    name: '霜铃祭司',
    role: '控制',
    color: 0x9bd7e8,
    accent: 0x3f7f92,
    hp: 95,
    atk: 12,
    def: 6,
    range: 5,
    cooldown: 0.85,
    skill: 'frost',
    skillName: '霜铃',
    skillCooldown: 12,
  },
  {
    id: 'shadow',
    name: '影刃',
    role: '近战爆发',
    color: 0xb18fe8,
    accent: 0x4d327d,
    hp: 105,
    atk: 22,
    def: 5,
    range: 2.2,
    cooldown: 0.5,
    skill: 'shadow',
    skillName: '背刺',
    skillCooldown: 9,
  },
  {
    id: 'star',
    name: '星轨猎人',
    role: '远程狙击',
    color: 0x8fb9ff,
    accent: 0x3c5f9e,
    hp: 95,
    atk: 24,
    def: 4,
    range: 8,
    cooldown: 0.8,
    skill: 'snipe',
    skillName: '星轨射击',
    skillCooldown: 15,
  },
  {
    id: 'iron',
    name: '铁誓卫士',
    role: '坦克 / 嘲讽',
    color: 0xc2b6a2,
    accent: 0x6e604c,
    hp: 180,
    atk: 12,
    def: 15,
    range: 2.4,
    cooldown: 0.8,
    skill: 'taunt',
    skillName: '嘲讽',
    skillCooldown: 16,
  },
];

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  wisp: {
    name: '藤蔓偶',
    hp: 40,
    atk: 8,
    speed: 3.5,
    range: 1.4,
    cooldown: 1.15,
    ranged: false,
    color: 0x5fbf62,
    accent: 0x2c6e38,
    scale: 0.9,
    xp: 14,
  },
  wraith: {
    name: '墓穴游魂',
    hp: 30,
    atk: 6,
    speed: 4.3,
    range: 1.3,
    cooldown: 0.95,
    ranged: false,
    color: 0x9a8bc4,
    accent: 0x4e3d78,
    scale: 0.85,
    xp: 12,
  },
  thrower: {
    name: '掷骨者',
    hp: 36,
    atk: 9,
    speed: 2.9,
    range: 6.5,
    cooldown: 1.8,
    ranged: true,
    color: 0xd8d3c1,
    accent: 0x807b6b,
    scale: 0.9,
    xp: 16,
  },
  boss1: {
    name: '腐木巨像',
    hp: 360,
    atk: 18,
    speed: 1.5,
    range: 2.6,
    cooldown: 2.2,
    ranged: false,
    color: 0x8a6a42,
    accent: 0x3f6b3e,
    scale: 2.1,
    xp: 120,
  },
  boss2: {
    name: '裂木守卫',
    hp: 520,
    atk: 22,
    speed: 1.6,
    range: 2.5,
    cooldown: 2.1,
    ranged: false,
    color: 0x6f4c2e,
    accent: 0xa85d2d,
    scale: 2.2,
    xp: 150,
  },
  boss3: {
    name: '石脊兽',
    hp: 700,
    atk: 26,
    speed: 1.7,
    range: 2.6,
    cooldown: 2,
    ranged: false,
    color: 0x7b857e,
    accent: 0x4b6b53,
    scale: 2.3,
    xp: 190,
  },
  boss4: {
    name: '霜壳巨像',
    hp: 900,
    atk: 30,
    speed: 1.6,
    range: 2.7,
    cooldown: 2.2,
    ranged: false,
    color: 0x9ac7d8,
    accent: 0x4a7f9a,
    scale: 2.4,
    xp: 240,
  },
  boss5: {
    name: '熔烬领主',
    hp: 1200,
    atk: 36,
    speed: 1.7,
    range: 2.8,
    cooldown: 2,
    ranged: false,
    color: 0x8f3b2c,
    accent: 0xff7a4d,
    scale: 2.6,
    xp: 320,
  },
};

export const ZONES: readonly ZoneDef[] = [
  {
    name: '晨雾墓园',
    subtitle: '草地、钟塔与旧墓碑',
    ground: 0x2d5a3a,
    path: 0xb08a5a,
    prop: 0xb9c2c6,
    accent: 0x4fe0c0,
    fog: 0x10261c,
    boss: 'boss1',
    enemies: ['wisp', 'wisp', 'wraith', 'thrower'],
  },
  {
    name: '枯木营地',
    subtitle: '断木、营火与旧栅栏',
    ground: 0x4a3a2a,
    path: 0x8a6a42,
    prop: 0x7d5b3a,
    accent: 0xe0a65a,
    fog: 0x1d160f,
    boss: 'boss2',
    enemies: ['wisp', 'wraith', 'wraith', 'thrower'],
  },
  {
    name: '碎石峡谷',
    subtitle: '岩壁、碎石与窄道',
    ground: 0x4f5350,
    path: 0x8b8b7a,
    prop: 0x7b857e,
    accent: 0x9fd3c7,
    fog: 0x161a18,
    boss: 'boss3',
    enemies: ['wraith', 'wraith', 'thrower', 'thrower'],
  },
  {
    name: '霜寒祭坛',
    subtitle: '霜地、冰晶与旧祭坛',
    ground: 0x3b4d5a,
    path: 0x9bb7c4,
    prop: 0xbfe3f0,
    accent: 0x8fe0ff,
    fog: 0x0d1a22,
    boss: 'boss4',
    enemies: ['wraith', 'thrower', 'thrower', 'wisp'],
  },
  {
    name: '熔烬堡垒',
    subtitle: '赤岩、余烬与铁门',
    ground: 0x4a2421,
    path: 0x7a3a2a,
    prop: 0x8f3544,
    accent: 0xff7a5a,
    fog: 0x1a0c0b,
    boss: 'boss5',
    enemies: ['thrower', 'thrower', 'wraith', 'wisp'],
  },
];

export const ZONE_UNLOCKS: readonly CharacterId[] = ['mage', 'healer', 'frost', 'shadow', 'star'];
export const ZONE_BONUS_UNLOCK: Partial<Record<number, CharacterId>> = { 3: 'iron' };

export const ITEMS: readonly ItemDef[] = [
  { id: 'rust-blade', name: '锈铁短刃', slot: 'weapon', atk: 4, hp: 0, def: 0, skill: 0, zone: 0 },
  { id: 'moss-vest', name: '苔纹背心', slot: 'armor', atk: 0, hp: 18, def: 1, skill: 0, zone: 0 },
  { id: 'bone-charm', name: '骨片护符', slot: 'charm', atk: 0, hp: 0, def: 0, skill: 0.08, zone: 0 },
  { id: 'camp-axe', name: '营火战斧', slot: 'weapon', atk: 7, hp: 0, def: 0, skill: 0, zone: 1 },
  { id: 'bark-guard', name: '树皮护甲', slot: 'armor', atk: 0, hp: 28, def: 3, skill: 0, zone: 1 },
  { id: 'ember-charm', name: '余烬护符', slot: 'charm', atk: 0, hp: 0, def: 0, skill: 0.12, zone: 1 },
  { id: 'stone-hammer', name: '碎石锤', slot: 'weapon', atk: 10, hp: 10, def: 0, skill: 0, zone: 2 },
  { id: 'slate-plate', name: '页岩板甲', slot: 'armor', atk: 0, hp: 40, def: 5, skill: 0, zone: 2 },
  { id: 'echo-charm', name: '回声护符', slot: 'charm', atk: 0, hp: 0, def: 0, skill: 0.16, zone: 2 },
  { id: 'frost-bow', name: '霜弦弓', slot: 'weapon', atk: 14, hp: 0, def: 0, skill: 0.1, zone: 3 },
  { id: 'ice-mail', name: '冰壳甲', slot: 'armor', atk: 0, hp: 55, def: 7, skill: 0, zone: 3 },
  { id: 'snow-charm', name: '霜纹护符', slot: 'charm', atk: 0, hp: 0, def: 0, skill: 0.2, zone: 3 },
  { id: 'ember-cleaver', name: '熔痕斩斧', slot: 'weapon', atk: 18, hp: 20, def: 0, skill: 0, zone: 4 },
  { id: 'forge-plate', name: '熔炉重甲', slot: 'armor', atk: 0, hp: 75, def: 10, skill: 0, zone: 4 },
  { id: 'lord-charm', name: '领主护符', slot: 'charm', atk: 6, hp: 0, def: 0, skill: 0.24, zone: 4 },
];

export function itemById(id: string | undefined): ItemDef | undefined {
  if (!id) return undefined;
  return ITEMS.find((item) => item.id === id);
}

export function xpToNext(level: number): number {
  return 40 + level * 20;
}

export function defaultProgress(): Progress {
  return {
    level: 1,
    xp: 0,
    unlocked: ['warden', 'archer'],
    zone: 0,
    completed: false,
    inventory: [],
    equipment: {},
    resources: { wood: 0, stone: 0 },
    campLevel: 0,
  };
}

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '') as Partial<Progress>;
    const level = Number.isFinite(raw.level) ? Math.min(MAX_LEVEL, Math.max(1, Math.floor(raw.level ?? 1))) : 1;
    const xp = Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp ?? 0)) : 0;
    const zone = Number.isFinite(raw.zone) ? Math.min(ZONES.length - 1, Math.max(0, Math.floor(raw.zone ?? 0))) : 0;
    const unlocked = Array.isArray(raw.unlocked)
      ? raw.unlocked.filter((id): id is CharacterId => CHARACTERS.some((character) => character.id === id))
      : [];
    const fallback = defaultProgress().unlocked;
    const finalUnlocked = [...new Set([...fallback, ...unlocked])];

    const inventory = Array.isArray(raw.inventory)
      ? [...new Set(raw.inventory.filter((id): id is string => typeof id === 'string' && itemById(id) !== undefined))]
      : [];

    const equipment: Progress['equipment'] = {};
    if (raw.equipment && typeof raw.equipment === 'object') {
      for (const character of CHARACTERS) {
        const rawLoadout = (raw.equipment as Record<string, unknown>)[character.id];
        if (!rawLoadout || typeof rawLoadout !== 'object') continue;
        const loadout: EquipLoadout = {};
        for (const slot of EQUIP_SLOTS) {
          const itemId = (rawLoadout as EquipLoadout)[slot];
          const item = itemById(itemId);
          if (item && item.slot === slot) loadout[slot] = item.id;
        }
        if (Object.keys(loadout).length) equipment[character.id] = loadout;
      }
    }

    return {
      level,
      xp,
      unlocked: finalUnlocked,
      zone,
      completed: raw.completed === true,
      inventory,
      equipment,
      resources: {
        wood: Number.isFinite(raw.resources?.wood) ? Math.max(0, Math.floor(raw.resources?.wood ?? 0)) : 0,
        stone: Number.isFinite(raw.resources?.stone) ? Math.max(0, Math.floor(raw.resources?.stone ?? 0)) : 0,
      },
      // 旧存档没有这个字段：当作 0 级营地，不影响其它进度
      campLevel: Number.isFinite(raw.campLevel)
        ? Math.min(CAMP_MAX_LEVEL, Math.max(0, Math.floor(raw.campLevel ?? 0)))
        : 0,
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // 隐私模式下写不进去时，本次会话仍然可以继续玩。
  }
}
