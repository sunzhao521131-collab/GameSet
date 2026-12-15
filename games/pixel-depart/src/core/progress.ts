import type { ActiveSession, LevelDef, SaveData } from './types';

export const SAVE_KEY = 'gameset:pixel-depart:save:v1';
export const SAVE_BAK_KEY = 'gameset:pixel-depart:save:v1.bak';
export const VERSION = '1.0.0';

export const LEVELS_PER_CHAPTER = 20;
export const CHAPTERS = 3;
export const TOTAL_LEVELS = LEVELS_PER_CHAPTER * CHAPTERS;

export const CLEAR_COST = 80;
export const REFRESH_COST = 60;
export const ITEM_MAX = 5;
export const CLEAR_K: Record<1 | 2 | 3, number> = { 1: 10, 2: 12, 3: 15 };
export const CLEAR_UPGRADE_COST: Record<2 | 3, number> = { 2: 300, 3: 600 };
export const REFRESH_UPGRADE_COST: Record<2 | 3, number> = { 2: 400, 3: 800 };
export const SKIN_PRICES: Record<string, number> = { classic: 0, taxi: 300, ambulance: 300 };
export const SKIN_NAMES: Record<string, string> = { classic: '经典玩具车', taxi: '出租小黄', ambulance: '救护车' };
export const BONUS_STARS = 36;
export const MAX_UNDO = 2;
export const DAILY_BONUS = 30;

export const CHAPTER_INFO: { id: number; name: string; theme: string; accent: string }[] = [
  { id: 1, name: '暖车出发', theme: 'twilight', accent: '#54B9FF' },
  { id: 2, name: '并线停车', theme: 'candy', accent: '#FF5C8A' },
  { id: 3, name: '霓虹夜行', theme: 'neon', accent: '#38F2E4' },
];

export function chapterOf(levelId: number): number {
  return Math.floor((levelId - 1) / LEVELS_PER_CHAPTER) + 1;
}

export function defaultSave(): SaveData {
  return {
    v: 1,
    coins: 300,
    maxCleared: 0,
    stars: {},
    firstClear: {},
    gallery: {},
    skins: { owned: ['classic'], equipped: 'classic' },
    upgrades: { clear: 1, refresh: 1 },
    items: { clear: 0, refresh: 0 },
    flags: { dailyDate: '', milestones: {} },
    settings: {
      bgm: true,
      sfx: true,
      vibrate: true,
      colorBlind: false,
      expert: false,
      reduceMotion: false,
      speedX2: false,
    },
    tutorial: { seen: [] },
    stats: { totalClears: 0, totalStars: 0 },
  };
}

export function todayStr(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 迁移/补全缺失字段；未知字段忽略 */
export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Partial<SaveData> & Record<string, unknown>;
  if (input.v !== 1) return null;
  const base = defaultSave();
  const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  const s = (input.settings ?? {}) as Partial<SaveData['settings']>;
  const flags = (input.flags ?? {}) as Partial<SaveData['flags']>;
  const skins = (input.skins ?? {}) as Partial<SaveData['skins']>;
  const up = (input.upgrades ?? {}) as Partial<SaveData['upgrades']>;
  const items = (input.items ?? {}) as Partial<SaveData['items']>;
  const tut = (input.tutorial ?? {}) as Partial<SaveData['tutorial']>;
  const stats = (input.stats ?? {}) as Partial<SaveData['stats']>;
  const stars: Record<string, 1 | 2 | 3> = {};
  if (input.stars && typeof input.stars === 'object') {
    for (const [k, v] of Object.entries(input.stars)) {
      if (v === 1 || v === 2 || v === 3) stars[k] = v;
    }
  }
  const save: SaveData = {
    v: 1,
    coins: Math.max(0, Math.floor(num(input.coins, base.coins))),
    maxCleared: Math.min(TOTAL_LEVELS, Math.max(0, Math.floor(num(input.maxCleared, 0)))),
    stars,
    firstClear: (input.firstClear && typeof input.firstClear === 'object' ? input.firstClear : {}) as Record<string, true>,
    gallery: (input.gallery && typeof input.gallery === 'object' ? input.gallery : {}) as Record<string, string>,
    skins: {
      owned: Array.isArray(skins.owned) ? skins.owned.filter((x): x is string => typeof x === 'string' && x in SKIN_NAMES) : ['classic'],
      equipped: typeof skins.equipped === 'string' && skins.equipped in SKIN_NAMES ? skins.equipped : 'classic',
    },
    upgrades: {
      clear: up.clear === 2 || up.clear === 3 ? up.clear : 1,
      refresh: up.refresh === 2 || up.refresh === 3 ? up.refresh : 1,
    },
    items: {
      clear: Math.min(ITEM_MAX, Math.max(0, Math.floor(num(items.clear, 0)))),
      refresh: Math.min(ITEM_MAX, Math.max(0, Math.floor(num(items.refresh, 0)))),
    },
    flags: {
      dailyDate: typeof flags.dailyDate === 'string' ? flags.dailyDate : '',
      milestones: (flags.milestones && typeof flags.milestones === 'object' ? flags.milestones : {}) as Record<string, string[]>,
    },
    settings: {
      bgm: bool(s.bgm, true),
      sfx: bool(s.sfx, true),
      vibrate: bool(s.vibrate, true),
      colorBlind: bool(s.colorBlind, false),
      expert: bool(s.expert, false),
      reduceMotion: bool(s.reduceMotion, false),
      speedX2: bool(s.speedX2, false),
    },
    tutorial: {
      seen: Array.isArray(tut.seen) ? tut.seen.filter((x): x is string => typeof x === 'string') : [],
    },
    stats: {
      totalClears: Math.max(0, Math.floor(num(stats.totalClears, 0))),
      totalStars: Math.max(0, Math.floor(num(stats.totalStars, 0))),
    },
  };
  if (save.skins.owned.length === 0) save.skins.owned.push('classic');
  if (!save.skins.owned.includes(save.skins.equipped)) save.skins.equipped = 'classic';
  const sess = input.activeSession as Partial<ActiveSession> | undefined;
  if (sess && typeof sess === 'object' && typeof sess.levelId === 'number') {
    save.activeSession = {
      levelId: sess.levelId,
      resetUsed: !!sess.resetUsed,
      undoUsed: !!sess.undoUsed,
      undoCount: Math.min(MAX_UNDO, Math.max(0, Math.floor(num(sess.undoCount, 0)))),
      propsUsed: Math.max(0, Math.floor(num(sess.propsUsed, 0))),
    };
  }
  return save;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class SaveStore {
  private memory: SaveData | null = null;
  private memoryOnly = false;
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    let store: StorageLike | null = storage ?? null;
    if (!store && typeof localStorage !== 'undefined') {
      try {
        const probe = '__gs_pd_probe__';
        localStorage.setItem(probe, '1');
        localStorage.removeItem(probe);
        store = localStorage;
      } catch {
        store = null;
      }
    }
    this.storage = store;
    this.memoryOnly = !store;
  }

  get isMemoryOnly(): boolean {
    return this.memoryOnly;
  }

  load(): { save: SaveData; resetNotice: boolean } {
    if (!this.storage) {
      this.memory = this.memory ?? defaultSave();
      return { save: this.memory, resetNotice: false };
    }
    const primary = this.storage.getItem(SAVE_KEY);
    const parsed = this.tryParse(primary);
    if (parsed) return { save: parsed, resetNotice: false };
    const backup = this.tryParse(this.storage.getItem(SAVE_BAK_KEY));
    if (backup) {
      this.memory = backup;
      this.write(backup);
      return { save: backup, resetNotice: false };
    }
    const fresh = defaultSave();
    this.memory = fresh;
    return { save: fresh, resetNotice: primary !== null };
  }

  private tryParse(text: string | null): SaveData | null {
    if (!text) return null;
    try {
      const raw: unknown = JSON.parse(text);
      return migrate(raw);
    } catch {
      return null;
    }
  }

  private write(save: SaveData): void {
    this.memory = save;
    if (!this.storage) return;
    try {
      const prev = this.storage.getItem(SAVE_KEY);
      if (prev) this.storage.setItem(SAVE_BAK_KEY, prev);
      const text = JSON.stringify(save);
      this.storage.setItem(SAVE_KEY, text);
      const readBack = this.storage.getItem(SAVE_KEY);
      if (readBack !== text) throw new Error('save readback mismatch');
    } catch {
      this.memoryOnly = true;
    }
  }

  save(save: SaveData): void {
    this.write(save);
  }

  reset(): SaveData {
    const fresh = defaultSave();
    this.memory = fresh;
    if (this.storage) {
      try {
        this.storage.removeItem(SAVE_KEY);
        this.storage.removeItem(SAVE_BAK_KEY);
      } catch {
        // ignore
      }
    }
    return fresh;
  }
}

export interface ChapterStats {
  cleared: number;
  stars: number;
  totalStars: number;
}

export function chapterStats(save: SaveData, chapter: number): ChapterStats {
  const start = (chapter - 1) * LEVELS_PER_CHAPTER + 1;
  let cleared = 0;
  let stars = 0;
  for (let id = start; id < start + LEVELS_PER_CHAPTER; id += 1) {
    if (save.firstClear[String(id)]) cleared += 1;
    stars += save.stars[String(id)] ?? 0;
  }
  return { cleared, stars, totalStars: LEVELS_PER_CHAPTER * 3 };
}

export function totalStars(save: SaveData): number {
  let n = 0;
  for (const v of Object.values(save.stars)) n += v;
  return n;
}

export function chapterBonusUnlocked(save: SaveData, chapter: number): boolean {
  return chapterStats(save, chapter).stars >= BONUS_STARS;
}

export function isBonusUnlockedForLevel(save: SaveData, level: LevelDef): boolean {
  return chapterBonusUnlocked(save, level.chapter);
}

export function maxUnlockedLevel(save: SaveData): number {
  return Math.min(TOTAL_LEVELS, save.maxCleared + 1);
}

/** 下一关：第一关未通关时为 1，否则为第一个未首通的关卡（全部通关则返回 60） */
export function nextPlayLevel(save: SaveData): number {
  for (let id = 1; id <= TOTAL_LEVELS; id += 1) {
    if (!save.firstClear[String(id)]) return id;
  }
  return TOTAL_LEVELS;
}

export function starsFor(run: { resetUsed: boolean; undoUsed: boolean; clearUsed: number; refreshUsed: number }): 1 | 2 | 3 {
  if (run.resetUsed || run.undoUsed) return 1;
  if (run.clearUsed > 0 || run.refreshUsed > 0) return 2;
  return 3;
}

export interface RewardLine {
  key: string;
  label: string;
  coins: number;
}

export interface WinSummary {
  stars: 1 | 2 | 3;
  previousBest: number;
  newBest: boolean;
  lines: RewardLine[];
  totalCoins: number;
  newGallery: string | null;
  newGalleryAll: boolean;
  milestones: string[];
  bonusUnlockedNow: boolean;
}

/** 章节星星里程碑自动发放（只发一次） */
function grantStarMilestones(save: SaveData, chapter: number, messages: string[]): boolean {
  const key = `ch${chapter}`;
  const have = save.flags.milestones[key] ?? [];
  const stats = chapterStats(save, chapter);
  let bonusNow = false;
  const add = (id: string, fn: () => void): void => {
    if (have.includes(id)) return;
    fn();
    have.push(id);
    messages.push(`ch${chapter}:${id}`);
  };
  if (stats.stars >= 20) {
    add('s20', () => {
      save.items.clear = Math.min(ITEM_MAX, save.items.clear + 1);
    });
  }
  if (stats.stars >= BONUS_STARS) {
    add('s36', () => {
      bonusNow = true;
    });
  }
  if (stats.stars >= 40) {
    add('s40', () => {
      save.items.refresh = Math.min(ITEM_MAX, save.items.refresh + 1);
    });
  }
  if (stats.stars >= 60) {
    add('s60', () => {
      save.coins += 100;
    });
  }
  save.flags.milestones[key] = have;
  return bonusNow;
}

export interface SettleInput {
  levelId: number;
  chapter: number;
  pictureId: string;
  pictureName: string;
  stars: 1 | 2 | 3;
  chapterPictureIds: string[];
  today?: string;
}

/** 通关结算：写星、金币、图鉴、里程碑、每日首胜、清除 activeSession */
export function settleWin(save: SaveData, input: SettleInput): { save: SaveData; summary: WinSummary } {
  const next: SaveData = JSON.parse(JSON.stringify(save)) as SaveData;
  const key = String(input.levelId);
  const prevBest = next.stars[key] ?? 0;
  const firstClear = !next.firstClear[key];
  const lines: RewardLine[] = [];

  let base = 0;
  if (firstClear) {
    base += 40;
    lines.push({ key: 'first', label: '首次通关', coins: 40 });
  } else {
    base += input.stars === 3 ? 15 : 10;
    lines.push({ key: 'repeat', label: '重复通关', coins: input.stars === 3 ? 15 : 10 });
  }
  if (input.stars === 3 && prevBest < 3) {
    base += 20;
    lines.push({ key: 'first3', label: '首次完美发车', coins: 20 });
  }

  const today = input.today ?? todayStr();
  let daily = 0;
  if (next.flags.dailyDate !== today) {
    next.flags.dailyDate = today;
    daily = DAILY_BONUS;
    lines.push({ key: 'daily', label: '每日首胜', coins: DAILY_BONUS });
  }

  // 记录进度
  next.firstClear[key] = true;
  next.maxCleared = Math.max(next.maxCleared, input.levelId);
  next.stats.totalClears += 1;
  if (input.stars > prevBest) {
    next.stars[key] = input.stars;
  }
  next.stats.totalStars = totalStars(next);

  // 图鉴点亮
  let newGallery: string | null = null;
  let newGalleryAll = false;
  if (!next.gallery[input.pictureId]) {
    next.gallery[input.pictureId] = today;
    newGallery = input.pictureName;
    const all = input.chapterPictureIds.length >= 4 && input.chapterPictureIds.every((id) => !!next.gallery[id]);
    if (all && !(next.flags.milestones[`gallery${input.chapter}`] ?? []).includes('done')) {
      next.coins += 80;
      lines.push({ key: 'gallery', label: '图鉴集齐', coins: 80 });
      next.flags.milestones[`gallery${input.chapter}`] = ['done'];
    }
    const totalGallery = Object.keys(next.gallery).length;
    if (totalGallery >= 12 && !next.skins.owned.includes('ambulance')) {
      next.skins.owned.push('ambulance');
      newGalleryAll = true;
    }
  }

  // 章节通关里程碑（第 20 / 40 / 60 关首通）
  const chapterKey = `ch${input.chapter}`;
  const milestoneList = next.flags.milestones[chapterKey] ?? [];
  if (input.levelId % LEVELS_PER_CHAPTER === 0 && !milestoneList.includes('clear20')) {
    milestoneList.push('clear20');
    next.coins += 100;
    lines.push({ key: 'chapterClear', label: `第 ${input.chapter} 章通关`, coins: 100 });
  }
  next.flags.milestones[chapterKey] = milestoneList;

  const bonusBefore = chapterStats(save, input.chapter).stars >= BONUS_STARS;
  const milestoneMsgs: string[] = [];
  const bonusNow = grantStarMilestones(next, input.chapter, milestoneMsgs);
  const bonusAfter = chapterStats(next, input.chapter).stars >= BONUS_STARS;
  // grantStarMilestones 内部已直接发金币（60★ 的 100），这里把它计入明细
  if (milestoneMsgs.includes(`ch${input.chapter}:s60`)) {
    lines.push({ key: 'star60', label: `第 ${input.chapter} 章满星`, coins: 100 });
  }

  next.coins += base + daily;
  delete next.activeSession;

  const totalCoins = lines.reduce((a, b) => a + b.coins, 0);

  return {
    save: next,
    summary: {
      stars: input.stars,
      previousBest: prevBest,
      newBest: input.stars > prevBest,
      lines,
      totalCoins,
      newGallery,
      newGalleryAll,
      milestones: milestoneMsgs,
      bonusUnlockedNow: bonusNow || (!bonusBefore && bonusAfter),
    },
  };
}

export function activeSessionFor(save: SaveData, levelId: number): ActiveSession {
  const s = save.activeSession;
  if (s && s.levelId === levelId) return { ...s };
  return { levelId, resetUsed: false, undoUsed: false, undoCount: 0, propsUsed: 0 };
}

export function remainingUndo(session: ActiveSession): number {
  return Math.max(0, MAX_UNDO - session.undoCount);
}

export function upgradeClearCost(lv: 1 | 2 | 3): number | null {
  return lv >= 3 ? null : CLEAR_UPGRADE_COST[(lv + 1) as 2 | 3];
}

export function upgradeRefreshCost(lv: 1 | 2 | 3): number | null {
  return lv >= 3 ? null : REFRESH_UPGRADE_COST[(lv + 1) as 2 | 3];
}

/** 底栏“升级”红点：任一升级线未满级且金币足够 */
export function canUpgradeAnything(save: SaveData): boolean {
  const c = upgradeClearCost(save.upgrades.clear);
  const r = upgradeRefreshCost(save.upgrades.refresh);
  return (c !== null && save.coins >= c) || (r !== null && save.coins >= r);
}

/** 商店/底栏红点：有可购买内容 */
export function shopHasNew(save: SaveData): boolean {
  if (save.coins >= CLEAR_COST && save.items.clear < ITEM_MAX) return true;
  if (save.coins >= REFRESH_COST && save.items.refresh < ITEM_MAX) return true;
  if (!save.skins.owned.includes('taxi') && save.coins >= SKIN_PRICES.taxi) return true;
  return false;
}

export function stageForLevel(chapter: number): string {
  return CHAPTER_INFO[chapter - 1]?.theme ?? 'twilight';
}

export function solveCost(kind: 'clear' | 'refresh'): number {
  return kind === 'clear' ? CLEAR_COST : REFRESH_COST;
}
