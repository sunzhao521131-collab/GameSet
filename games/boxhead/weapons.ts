/** Shared weapon roster. Asset ids match the GLB file names under public/models/weapons/. */
export const WEAPON_ORDER = [
  'pistol', 'uzi', 'shotgun', 'rocket_launcher', 'rail_gun',
  'grenade', 'charge_pack', 'claymore', 'landmine', 'baseball_bat',
] as const;

export type WeaponId = (typeof WEAPON_ORDER)[number];

export const WEAPON_NAMES: Record<WeaponId, string> = {
  pistol: '手枪',
  uzi: '乌兹',
  shotgun: '霰弹枪',
  rocket_launcher: '火箭筒',
  rail_gun: '磁轨炮',
  grenade: '手榴弹',
  charge_pack: '遥控炸药',
  claymore: '阔剑地雷',
  landmine: '地雷',
  baseball_bat: '球棒',
};

/** Keyboard slot labels 1-9 and 0 map directly to WEAPON_ORDER. */
export function weaponSlotLabel(index: number): string {
  return String((index + 1) % 10);
}
