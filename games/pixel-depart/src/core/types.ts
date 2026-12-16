export const COLOR_IDS = ['red', 'orange', 'yellow', 'green', 'cyan', 'pink', 'white', 'ink'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const COLOR_NAMES: Record<ColorId, string> = {
  red: '红',
  orange: '橙',
  yellow: '黄',
  green: '绿',
  cyan: '青',
  pink: '粉',
  white: '白',
  ink: '墨',
};

export interface ColorSpec {
  id: ColorId;
  name: string;
  main: string;
  light: string;
  dark: string;
}

export const COLOR_SPECS: Record<ColorId, ColorSpec> = {
  red: { id: 'red', name: '红', main: '#FF4D4D', light: '#FF7A70', dark: '#C92F3C' },
  orange: { id: 'orange', name: '橙', main: '#FF9838', light: '#FFB566', dark: '#C96A1E' },
  yellow: { id: 'yellow', name: '黄', main: '#FFD23F', light: '#FFE27A', dark: '#C99A1F' },
  green: { id: 'green', name: '绿', main: '#6EDB58', light: '#96EA82', dark: '#3FA83C' },
  cyan: { id: 'cyan', name: '青', main: '#35D3D6', light: '#72E6E6', dark: '#1E9FA8' },
  pink: { id: 'pink', name: '粉', main: '#FF78D2', light: '#FFA3E0', dark: '#C94A9F' },
  white: { id: 'white', name: '白', main: '#FFFDF7', light: '#FFFFFF', dark: '#CFC9BE' },
  ink: { id: 'ink', name: '墨', main: '#20202A', light: '#4A4A5E', dark: '#0E0E14' },
};

export type CarKind = 'normal' | 'double' | 'big';
export type SlotKind = 'normal' | 'bonus';

export interface CarSegment {
  color: ColorId;
  cap: number;
}

export interface CarDef {
  id: string;
  kind: CarKind;
  color?: ColorId;
  cap?: number;
  segments?: [CarSegment, CarSegment];
  /** 所在车道（列）序号：开局按行优先分配、刷新时重新分配，之后随车不变；关卡数据里不写 */
  lane?: number;
}

export interface SlotDef {
  id: string;
  kind: SlotKind;
  gate: number[];
}

export interface LevelOptions {
  gateMode?: 'per_slot' | 'shared';
  frontSize?: number;
  clearMax?: number;
  /** random = 固定随机重排（测试用）；auto = 按玩家升级等级 */
  refreshMode?: 'random' | 'auto';
}

export interface LevelDef {
  version: 1;
  id: number;
  chapter: number;
  name: string;
  pictureId: string;
  seed: number;
  grid: { w: number; h: number; cells: string[] };
  palette: Record<string, ColorId>;
  slots: SlotDef[];
  queue: CarDef[];
  options?: LevelOptions;
}

export interface PictureDef {
  version: 1;
  id: string;
  name: string;
  tier: 'E' | 'M' | 'H' | 'L';
  w: number;
  h: number;
  intro?: string;
  palette: Record<string, ColorId>;
  cells: string[];
}

export interface ActiveCar {
  carId: string;
  slotId: string;
  kind: CarKind;
  segments: CarSegment[];
  segIndex: number;
  remaining: number;
}

export type RunPhase = 'idle' | 'resolving' | 'win' | 'fail';
export type FailReason = 'slots_full' | 'queue_empty' | 'slots_full_and_queue_empty';

export interface RunState {
  levelId: number;
  board: (ColorId | null)[][];
  active: ActiveCar[];
  queue: CarDef[];
  bonusUnlocked: boolean;
  rngState: number;
  undoCount: number;
  resetUsed: boolean;
  undoUsed: boolean;
  clearUsed: number;
  refreshUsed: number;
  moves: number;
  phase: RunPhase;
  failReason: FailReason | null;
}

export interface RunSnapshot {
  board: (ColorId | null)[][];
  active: ActiveCar[];
  queue: CarDef[];
  bonusUnlocked: boolean;
  rngState: number;
  moves: number;
}

export interface ActiveSession {
  levelId: number;
  resetUsed: boolean;
  undoUsed: boolean;
  undoCount: number;
  propsUsed: number;
}

export interface SkinState {
  owned: string[];
  equipped: string;
}

export interface UpgradeState {
  clear: 1 | 2 | 3;
  refresh: 1 | 2 | 3;
}

export interface ItemState {
  clear: number;
  refresh: number;
}

export interface SettingsState {
  bgm: boolean;
  sfx: boolean;
  vibrate: boolean;
  colorBlind: boolean;
  expert: boolean;
  reduceMotion: boolean;
  speedX2: boolean;
}

export interface SaveData {
  v: 1;
  coins: number;
  maxCleared: number;
  stars: Record<string, 1 | 2 | 3>;
  firstClear: Record<string, true>;
  gallery: Record<string, string>;
  skins: SkinState;
  upgrades: UpgradeState;
  items: ItemState;
  activeSession?: ActiveSession;
  flags: { dailyDate: string; milestones: Record<string, string[]> };
  settings: SettingsState;
  tutorial: { seen: string[] };
  stats: { totalClears: number; totalStars: number };
}

export type CellPoint = { x: number; y: number };

export type GameEvent =
  | { type: 'place'; car: CarDef; slotId: string }
  | {
      type: 'pick';
      carId: string;
      slotId: string;
      color: ColorId;
      x: number;
      y: number;
      segIndex: number;
      remaining: number;
      path: CellPoint[];
    }
  | { type: 'segment'; carId: string; slotId: string; segIndex: number }
  | { type: 'full'; carId: string; slotId: string; kind: CarKind }
  | { type: 'clear'; cells: { x: number; y: number; color: ColorId }[] }
  | { type: 'refresh'; queue: CarDef[] };
