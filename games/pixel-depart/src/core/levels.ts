import rawCh1 from '../../data/levels/ch1.json';
import rawCh2 from '../../data/levels/ch2.json';
import rawCh3 from '../../data/levels/ch3.json';
import picCake from '../../data/pictures/cake.json';
import picCat from '../../data/pictures/cat_face.json';
import picFox from '../../data/pictures/fox.json';
import picLantern from '../../data/pictures/lantern.json';
import picLighthouse from '../../data/pictures/lighthouse.json';
import picPenguin from '../../data/pictures/penguin.json';
import picRiceBall from '../../data/pictures/rice_ball.json';
import picRocket from '../../data/pictures/rocket.json';
import picSprout from '../../data/pictures/sprout.json';
import picSubmarine from '../../data/pictures/submarine.json';
import picTram from '../../data/pictures/tram.json';
import picWhale from '../../data/pictures/whale.json';
import { COLOR_IDS } from './types';
import type { CarDef, ColorId, LevelDef, PictureDef, SlotDef } from './types';

const PICTURE_LIST: PictureDef[] = [
  picRiceBall, picSprout, picRocket, picCat, picLighthouse, picTram,
  picPenguin, picCake, picFox, picSubmarine, picWhale, picLantern,
] as unknown as PictureDef[];

const PICTURES = new Map<string, PictureDef>();
for (const pic of PICTURE_LIST) PICTURES.set(pic.id, pic);

/** 运行期校验：只挡会让游戏崩溃或明显非法的关卡（完整 V-01..V-12 由 authoring/verify-levels.mjs 保证） */
export function validateLevel(level: LevelDef): string | null {
  if (!level || typeof level !== 'object') return '关卡不是对象';
  if (level.version !== 1) return 'version 不是 1';
  if (!Number.isInteger(level.id) || level.id < 1 || level.id > 60) return 'id 非法';
  if (![1, 2, 3].includes(level.chapter)) return 'chapter 非法';
  const grid = level.grid;
  if (!grid || !Array.isArray(grid.cells) || grid.cells.length !== grid.h) return '网格行数不符';
  for (const row of grid.cells) if (typeof row !== 'string' || row.length !== grid.w) return '网格列宽不符';
  const pic = PICTURES.get(level.pictureId);
  if (!pic) return `图案 ${level.pictureId} 不存在`;
  if (pic.w !== grid.w || pic.h !== grid.h) return '图案尺寸不一致';
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const ch = grid.cells[y][x];
      if (ch === '.' || ch === '#') continue;
      const color = level.palette[ch];
      if (!color || !COLOR_IDS.includes(color)) return `未知颜色映射 ${ch}`;
    }
  }
  if (!Array.isArray(level.slots) || level.slots.length < 2 || level.slots.length > 5) return '车位数非法';
  const used = new Set<number>();
  for (const slot of level.slots) {
    if (!slot || (slot.kind !== 'normal' && slot.kind !== 'bonus')) return '车位类型非法';
    if (!Array.isArray(slot.gate) || slot.gate.length < 1) return '入口为空';
    for (const c of slot.gate) {
      if (!Number.isInteger(c) || c < 0 || c >= grid.w) return '入口越界';
      if (used.has(c)) return '入口重叠';
      used.add(c);
    }
  }
  if (!Array.isArray(level.queue) || level.queue.length < 1) return '车队为空';
  const ids = new Set<string>();
  for (const car of level.queue) {
    if (!car || ids.has(car.id)) return '车辆 id 重复';
    ids.add(car.id);
    if (car.kind === 'double') {
      if (!car.segments || car.segments.length !== 2) return '双色车分段非法';
      if (car.segments[0].color === car.segments[1].color) return '双色车两段同色';
    } else if (car.kind === 'normal' || car.kind === 'big') {
      if (!car.color || !COLOR_IDS.includes(car.color)) return '车辆颜色非法';
      if (!Number.isInteger(car.cap) || (car.cap ?? 0) < 1) return '车辆容量非法';
    } else return '车辆类型非法';
  }
  if (typeof level.seed !== 'number') return 'seed 非法';
  return null;
}

function loadLevels(): LevelDef[] {
  const all = [...(rawCh1 as unknown as LevelDef[]), ...(rawCh2 as unknown as LevelDef[]), ...(rawCh3 as unknown as LevelDef[])];
  const ok: LevelDef[] = [];
  for (const level of all) {
    const err = validateLevel(level);
    if (err) {
      console.warn(`[pixel-depart] 关卡 ${level?.id} 校验失败：${err}`);
      continue;
    }
    ok.push(level);
  }
  return ok;
}

export const LEVELS: LevelDef[] = loadLevels();

const LEVEL_MAP = new Map<number, LevelDef>();
for (const level of LEVELS) LEVEL_MAP.set(level.id, level);

export function getLevel(id: number): LevelDef | undefined {
  return LEVEL_MAP.get(id);
}

export function getPicture(id: string): PictureDef | undefined {
  return PICTURES.get(id);
}

export function allPictures(): PictureDef[] {
  return PICTURE_LIST.slice();
}

/** 每章 4 幅图案（按关卡首次出现顺序） */
export function chapterPictureIds(chapter: number): string[] {
  const out: string[] = [];
  for (const level of LEVELS) {
    if (level.chapter !== chapter) continue;
    if (!out.includes(level.pictureId)) out.push(level.pictureId);
  }
  return out;
}

export function firstLevelForPicture(pictureId: string): number {
  for (const level of LEVELS) if (level.pictureId === pictureId) return level.id;
  return 1;
}

export function levelsOfChapter(chapter: number): LevelDef[] {
  return LEVELS.filter((level) => level.chapter === chapter);
}

export function carFrontSize(car: CarDef): { segments: { color: string; cap: number }[] } {
  if (car.kind === 'double' && car.segments) return { segments: car.segments.map((s) => ({ color: s.color, cap: s.cap })) };
  return { segments: [{ color: car.color ?? 'ink', cap: car.cap ?? 0 }] };
}

export function slotLabel(_level: LevelDef, slot: SlotDef, index: number): string {
  if (slot.kind === 'bonus') return `奖励车位 ${index + 1}`;
  return `车位 ${index + 1}`;
}

export function pictureCells(pic: PictureDef): (ColorId | null)[][] {
  const rows: (ColorId | null)[][] = [];
  for (let y = 0; y < pic.h; y += 1) {
    const row: (ColorId | null)[] = [];
    for (let x = 0; x < pic.w; x += 1) {
      const ch = pic.cells[y]?.[x] ?? '.';
      const mapped = ch === '.' || ch === '#' ? undefined : pic.palette[ch];
      row.push(mapped && (COLOR_IDS as readonly string[]).includes(mapped) ? mapped : null);
    }
    rows.push(row);
  }
  return rows;
}
