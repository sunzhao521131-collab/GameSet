import type { Vec2, WeaponId, WeaponSpawn } from './game';

/** A playable map plus its non-grid level decorations. */
export interface LevelDefinition {
  name: string;
  description: string;
  map: readonly string[];
  /** World-space centre for the combined pale ground decal. */
  patches: { x: number; z: number };
  /** Medkit positions in simulation cell coordinates. */
  medkits: readonly Vec2[];
  /** Fixed weapon pickups laid out in the arena. */
  weapons: readonly WeaponSpawn[];
}

const WEAPON_ROW: readonly WeaponId[] = [
  'pistol', 'uzi', 'shotgun', 'baseball_bat', 'grenade',
  'rocket_launcher', 'rail_gun', 'charge_pack', 'claymore', 'landmine',
];
const weaponRow = (y: number, startX = 1.5): WeaponSpawn[] =>
  WEAPON_ROW.map((weapon, index) => ({ weapon, position: { x: startX + index, y } }));

const BARREL_ROW = '.B..B..B..B.';
const OPEN_ROW = '............';

/** Open sand arena inspired by the first original level: four barrel columns, orange medkits between them. */
const SAND_ARENA: LevelDefinition = {
  name: '沙地竞技场',
  description: '开阔沙地，四列油桶，适合热身',
  map: [BARREL_ROW, OPEN_ROW, BARREL_ROW, OPEN_ROW, BARREL_ROW, OPEN_ROW, BARREL_ROW, OPEN_ROW],
  patches: { x: 5.5, z: 3.5 },
  weapons: weaponRow(5.5),
  medkits: [0, 2, 4, 6].flatMap((row) => [
    { x: 3, y: row + 0.5 },
    { x: 9, y: row + 0.5 },
  ]),
};

/** A central wall splits the arena; the two gaps become chokepoints. */
const WALL_CORRIDOR: LevelDefinition = {
  name: '横墙通道',
  description: '中央长墙留出两处缺口，提防侧面来敌',
  map: [
    '............',
    '............',
    '..B......B..',
    'WWWW..WWWW..',
    '............',
    '..B......B..',
    '............',
    '............',
  ],
  patches: { x: 5.5, z: 3.5 },
  weapons: weaponRow(7.5),
  medkits: [
    { x: 3.5, y: 1.5 }, { x: 8.5, y: 1.5 },
    { x: 3.5, y: 5.5 }, { x: 8.5, y: 5.5 },
    { x: 5.5, y: 6.5 }, { x: 6.5, y: 0.5 },
  ],
};

/** Scattered barrels break sight lines and split the available space. */
const BARREL_MAZE: LevelDefinition = {
  name: '油桶迷阵',
  description: '密集油桶分割战场，靠走位拉开空间',
  map: [
    '............',
    '.B.B..B.B...',
    '..B.B.B..B..',
    '............',
    '.B..B.B..B..',
    '..B..B..B...',
    '............',
    '.B..B..B..B.',
  ],
  patches: { x: 5.5, z: 3.5 },
  weapons: weaponRow(3.5, 0.5),
  medkits: [
    { x: 3.5, y: 0.5 }, { x: 8.5, y: 0.5 },
    { x: 5.5, y: 2.5 }, { x: 10.5, y: 3.5 },
    { x: 3.5, y: 6.5 }, { x: 8.5, y: 6.5 },
  ],
};

export const LEVELS: readonly LevelDefinition[] = [SAND_ARENA, WALL_CORRIDOR, BARREL_MAZE];
