export type CharacterId = 'warden' | 'archer' | 'mage';
export type EnemyType = 'wisp' | 'wraith' | 'thrower' | 'boss';
export type SkillKind = 'shield' | 'volley' | 'meteor';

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

export interface Progress {
  level: number;
  xp: number;
  unlocked: CharacterId[];
}

export const SAVE_KEY = 'gameset:grave-trials:save';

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
];

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  wisp: {
    name: '藤蔓偶',
    hp: 40,
    atk: 8,
    speed: 2.2,
    range: 1.4,
    cooldown: 1.2,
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
    speed: 3,
    range: 1.3,
    cooldown: 1,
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
    speed: 1.9,
    range: 6.5,
    cooldown: 2,
    ranged: true,
    color: 0xd8d3c1,
    accent: 0x807b6b,
    scale: 0.9,
    xp: 16,
  },
  boss: {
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
};

export function xpToNext(level: number): number {
  return 40 + level * 20;
}

export function defaultProgress(): Progress {
  return { level: 1, xp: 0, unlocked: ['warden', 'archer'] };
}

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '') as Partial<Progress>;
    const level = Number.isFinite(raw.level) ? Math.min(30, Math.max(1, Math.floor(raw.level ?? 1))) : 1;
    const xp = Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp ?? 0)) : 0;
    const unlocked = Array.isArray(raw.unlocked)
      ? raw.unlocked.filter((id): id is CharacterId => CHARACTERS.some((character) => character.id === id))
      : [];
    const fallback = defaultProgress().unlocked;
    const finalUnlocked = [...new Set([...fallback, ...unlocked])];
    return { level, xp, unlocked: finalUnlocked };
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
