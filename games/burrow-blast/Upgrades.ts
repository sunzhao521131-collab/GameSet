import type { Player } from './Player';

export interface Upgrade {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly apply: (player: Player) => void;
}

/** 八种改装，每层末随机三选一；加成都写进 Player 的倍率字段，方便叠乘 */
export const UPGRADES: readonly Upgrade[] = [
  {
    id: 'fuel',
    name: '燃料罐',
    desc: '燃料上限 +0.8 秒，立刻加满',
    apply: (player) => {
      player.fuelMax += 0.8;
      player.fuel = player.fuelMax;
    },
  },
  {
    id: 'barrel',
    name: '双联枪管',
    desc: '射速 +20%，散布略微变大',
    apply: (player) => {
      player.fireRateMul *= 1.2;
      player.spreadAdd += 0.012;
    },
  },
  {
    id: 'armor',
    name: '硬化甲',
    desc: '心上限 +1（最多 8）并回满',
    apply: (player) => {
      player.heartsMax = Math.min(8, player.heartsMax + 1);
      player.hearts = player.heartsMax;
    },
  },
  {
    id: 'magnet',
    name: '磁石',
    desc: '晶石吸取半径 +2.5 米',
    apply: (player) => {
      player.magnet += 2.5;
    },
  },
  {
    id: 'drill',
    name: '钻头片',
    desc: '凿岩速度 +60%',
    apply: (player) => {
      player.drillMul *= 1.6;
    },
  },
  {
    id: 'scavenger',
    name: '拾荒者',
    desc: '晶石分值 ×1.5',
    apply: (player) => {
      player.crystalMul *= 1.5;
    },
  },
  {
    id: 'coolant',
    name: '冷凝器',
    desc: '受击后的无敌时间 +0.35 秒',
    apply: (player) => {
      player.iframeBonus += 0.35;
    },
  },
  {
    id: 'pump',
    name: '快充泵',
    desc: '落地回燃料快 60%',
    apply: (player) => {
      player.refillMul *= 0.625;
    },
  },
];

export function rollUpgrades(count: number): Upgrade[] {
  const pool = [...UPGRADES];
  const picked: Upgrade[] = [];
  while (picked.length < count && pool.length > 0) {
    const index = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}
