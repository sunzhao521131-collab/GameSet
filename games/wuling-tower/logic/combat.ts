/**
 * 战斗核心：怪物管理（8 种行为 / 精英 / BOSS 技能）、投射物管理（弹道、迫击、连锁）、伤害结算。
 * 怪物池与投射物池全部预建循环使用；伤害数字与特效在 fx.ts。
 */
import * as THREE from 'three';
import type { HeroDef, HeroStats, SkillDef } from '../data/heroes';
import { ELITE, MONSTERS, type MonsterDef } from '../data/monsters';
import { ARENA_HALF_WIDTH, LINE_Z, SPAWN_Z } from './battlefield';
import type { Fx } from './fx';
import { getGlowTexture } from './fx';
import { Pool } from './pool';
import { buildHealthBar, buildMonster } from './models';
import type { Registry } from './models';

/** 每种怪物的池大小（同屏上限仍由生成端控制） */
const POOL_SIZES: Record<string, number> = {
  rusher: 64,
  vinery: 26,
  swarm: 56,
  bomber: 20,
  flyer: 36,
  caster: 16,
  bossStomp: 2,
  bossSummon: 2,
  bossFrost: 2,
  bossMagma: 2,
};

const PROJECTILE_SPEED = 14;
const MORTAR_FLIGHT_SPEED = 8;
const POISON_DURATION = 3;
const BURN_DURATION = 2;

/** 一次性动作：出场弹入 / 受击后仰 / 技能释放 */
export type ActKind = 'none' | 'spawn' | 'hit' | 'cast';

/** BOSS 技能释放前多久开始蓄力（只影响姿态，不改技能触发时刻） */
const WINDUP_WINDOW = 0.8;

export interface HeroUnit {
  readonly def: HeroDef;
  stats: HeroStats;
  readonly slot: number;
  readonly x: number;
  readonly group: THREE.Group;
  /** 攻击冷却剩余秒数 */
  cooldown: number;
  /** 停火剩余秒数（自爆菇 / BOSS 践踏 / 熔岩喷发） */
  stopT: number;
  /** 本关技能等级表 */
  readonly levels: Map<SkillDef, number>;
  /** 技能总等级（HUD 显示） */
  levelsTotal: number;
  healTimer: number;
  /** 攻击动作剩余时间（开火时置满，逐帧衰减） */
  attackT: number;
  /** 可动件：武器 / 尾巴 / 法球（攻击动作的摆件） */
  rig: {
    weapon: THREE.Object3D | null;
    tail: THREE.Object3D | null;
    orbs: THREE.Object3D[];
  };
}

export interface Monster {
  readonly root: THREE.Group;
  /** 动作层：走路起伏 / 摇摆 / 压扁都作用在它身上，root 只负责位置和朝向 */
  readonly rig: THREE.Object3D;
  /** 需要驱动的子部件（浮翼妖的两片翼、咒术师的浮空符文） */
  readonly wingL: THREE.Object3D | null;
  readonly wingR: THREE.Object3D | null;
  readonly runes: THREE.Object3D | null;
  readonly hbRoot: THREE.Group;
  readonly hbFill: THREE.Mesh;
  readonly hbFillMat: THREE.MeshBasicMaterial;
  readonly def: MonsterDef;
  active: boolean;
  hp: number;
  maxHp: number;
  speed: number;
  elite: boolean;
  baseX: number;
  phase: number;
  slowT: number;
  slowFactor: number;
  hasteT: number;
  stunT: number;
  stunImmuneT: number;
  burnT: number;
  burnDps: number;
  burnBy: HeroUnit | null;
  poisonStacks: number;
  poisonT: number;
  poisonDps: number;
  poisonBy: HeroUnit | null;
  stopT: number;
  auraT: number;
  abilityT: number;
  ttl: number;
  /** 一次性动作：正在播的那一个（none = 只有循环步态） */
  actKind: ActKind;
  /** 一次性动作已播时间 / 总时长（秒） */
  actT: number;
  actDur: number;
  /** 受击动作冷却：连续挨打时也会留出「站直」的空隙，不会一直歪着 */
  hitCd: number;
  /** 一次性动作的侧向符号（受击往哪边歪，连击时左右交替） */
  actDir: number;
  /** 出场基础缩放（精英 / BOSS） */
  baseScale: number;
  /** 视觉占位半宽（世界单位，已含缩放）：分离用 */
  radius: number;
  /** 视觉占位半深（世界单位，已含缩放）：分离用 */
  depth: number;
  /** 鼻尖到身体中心的前伸距离：决定多早算「抵达防线」，避免大怪埋进英雄格 */
  front: number;
  /** 推挤质量：越大越难被推动（BOSS 几乎不挪） */
  mass: number;
}

export interface CombatEvents {
  /** 怪物被击杀（结算经验 / 分数 / 死亡特效） */
  kill(monster: Monster): void;
  /** 怪物抵达防线（扣防线血量） */
  leak(monster: Monster): void;
  /** 自爆菇爆炸：范围内英雄停火 */
  bomberExplode(x: number, z: number, radius: number, stopDuration: number): void;
  /** BOSS 召唤小怪 */
  summon(typeId: string, count: number, x: number, z: number): void;
  /** BOSS 践踏：最近英雄停火 */
  stomp(x: number, z: number): void;
  /** 霜蚀女皇寒潮：范围内英雄停火 */
  frostPulse(x: number, z: number): void;
  /** 熔核暴君陨石：落点延迟爆炸（走熔岩喷发管线） */
  meteor(x: number, z: number): void;
  /** 冲击（爆炸 / BOSS 技能）：主类用于屏幕震动 */
  impact(x: number, z: number, power: number): void;
  /** 开火 / 命中音效钩子 */
  shoot(hero: HeroUnit): void;
  hit(): void;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

/** 造型包围盒（models.ts 在合并网格后写进 userData.footprint） */
interface Footprint {
  rx: number;
  back: number;
  front: number;
  height: number;
}

function footprintOf(group: THREE.Object3D, def: MonsterDef): Footprint {
  const raw = group.userData.footprint as Footprint | undefined;
  return raw ?? { rx: def.size * 0.8, back: def.size * 0.8, front: def.size, height: def.size * 1.8 };
}

/** 怪物管理器：预建各类型池，负责行为、状态与生死 */
export class MonsterManager {
  private readonly pools = new Map<string, Monster[]>();
  /** 场上怪物（跨类型） */
  readonly active: Monster[] = [];
  /** 死亡触发连锁深度（防止递归炸栈） */
  private deathDepth = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly registry: Registry,
    private readonly fx: Fx,
  ) {
    for (const [typeId, size] of Object.entries(POOL_SIZES)) {
      const def = this.defOf(typeId);
      const template = buildMonster(def, registry);
      template.visible = false;
      scene.add(template);
      const entries: Monster[] = [];
      for (let i = 0; i < size; i += 1) {
        entries.push(this.makeEntry(def, template));
      }
      this.pools.set(typeId, entries);
    }
  }

  private defOf(typeId: string): MonsterDef {
    const def = MONSTERS[typeId];
    if (!def) throw new Error(`未知怪物类型：${typeId}`);
    return def;
  }

  private makeEntry(def: MonsterDef, template: THREE.Group): Monster {
    const root = template.clone();
    root.visible = false;
    this.scene.add(root);
    const footprint = footprintOf(template, def);
    const hb = buildHealthBar(this.registry);
    hb.root.position.y = footprint.height + 0.34;
    hb.root.scale.setScalar(Math.max(0.75, def.size * 1.15));
    hb.root.visible = false;
    root.add(hb.root);
    const monster: Monster = {
      root,
      rig: root.getObjectByName('rig') ?? root,
      wingL: root.getObjectByName('wingL') ?? null,
      wingR: root.getObjectByName('wingR') ?? null,
      runes: root.getObjectByName('runes') ?? null,
      hbRoot: hb.root,
      hbFill: hb.fill,
      hbFillMat: hb.fill.material as THREE.MeshBasicMaterial,
      def,
      active: false,
      hp: 1,
      maxHp: 1,
      speed: def.speed,
      elite: false,
      baseX: 0,
      phase: 0,
      slowT: 0,
      slowFactor: 1,
      hasteT: 0,
      stunT: 0,
      stunImmuneT: 0,
      burnT: 0,
      burnDps: 0,
      burnBy: null,
      poisonStacks: 0,
      poisonT: 0,
      poisonDps: 0,
      poisonBy: null,
      stopT: 0,
      auraT: 0,
      abilityT: 0,
      ttl: 0,
      actKind: 'none',
      actT: 0,
      actDur: 0,
      actDir: 1,
      hitCd: 0,
      baseScale: 1,
      radius: footprint.rx,
      depth: (footprint.front + footprint.back) / 2,
      front: footprint.front,
      mass: def.boss ? 8 : 1,
    };
    // 血条面向相机（60° 俯视）
    hb.root.rotation.x = -Math.PI / 3;
    return monster;
  }

  spawn(typeId: string, x: number, z: number, hp: number, elite: boolean): Monster | null {
    const entries = this.pools.get(typeId);
    if (!entries) return null;
    const monster = entries.find((item) => !item.active);
    if (!monster) return null;
    monster.active = true;
    monster.hp = hp;
    monster.maxHp = hp;
    monster.elite = elite;
    monster.speed = monster.def.speed;
    monster.phase = Math.random() * Math.PI * 2;
    monster.slowT = 0;
    monster.slowFactor = 1;
    monster.hasteT = 0;
    monster.stunT = 0;
    monster.stunImmuneT = 0;
    monster.burnT = 0;
    monster.burnDps = 0;
    monster.burnBy = null;
    monster.poisonStacks = 0;
    monster.poisonT = 0;
    monster.poisonDps = 0;
    monster.poisonBy = null;
    monster.stopT = 0;
    monster.auraT = 0;
    monster.abilityT = 4;
    monster.ttl = 120;
    monster.actKind = 'none';
    monster.actT = 0;
    monster.actDur = 0;
    monster.actDir = Math.random() < 0.5 ? -1 : 1;
    monster.hitCd = 0;
    const scale = elite ? ELITE.scale : monster.def.boss ? 1.3 : 1;
    monster.baseScale = scale;
    // 占位尺寸随缩放走：精英 / BOSS 更大，分离距离同步放大才不穿模
    const fp = footprintOf(monster.root, monster.def);
    const hover = monster.def.behavior === 'flyer' ? 0.74 : 1;
    monster.radius = Math.max(0.16, fp.rx * scale * 0.96 * hover);
    monster.depth = Math.max(0.16, ((fp.front + fp.back) / 2) * scale * 0.96 * hover);
    monster.front = fp.front * scale;
    monster.mass = monster.def.boss ? 8 : elite ? 2 : 1;
    monster.root.scale.setScalar(scale);
    const spawnX = this.freeSpawnX(x, z, monster.radius, monster.depth);
    monster.baseX = spawnX;
    monster.root.position.set(spawnX, 0, z);
    monster.root.rotation.y = 0;
    monster.rig.position.set(0, 0, 0);
    monster.rig.rotation.set(0, 0, 0);
    monster.root.visible = true;
    // 出场弹入：从地里冒出来（一次性动作，落地后接循环步态）
    this.playAction(monster, 'spawn', 0.42);
    // 满血不显示小血条：密集怪群里少一层红条干扰，掉血才出现
    monster.hbRoot.visible = false;
    monster.hbFillMat.color.setHex(monster.def.boss ? 0xffa03c : elite ? 0xffd94a : 0xff5d5d);
    this.active.push(monster);
    return monster;
  }

  /** 场上存活数量（不含已激活但本帧待回收的） */
  get count(): number {
    return this.active.length;
  }

  /** 伤害结算；返回实际伤害（用于伤害数字） */
  damage(monster: Monster, raw: number, ignoreArmor: boolean, eliteBonus: number): number {
    let amount = raw * (1 + (monster.elite || monster.def.boss ? eliteBonus : 0));
    if (!ignoreArmor && monster.def.armor) amount *= 1 - monster.def.armor;
    monster.hp -= amount;
    // 受击是一次性动作，带冷却：密集火力下最多每 0.6 秒抖一下，
    // 否则会变成持续歪斜 / 高频频闪。左右交替歪，像被连续打偏。
    if (monster.hitCd <= 0) {
      this.playAction(monster, 'hit', 0.24);
      if (monster.actKind === 'hit') {
        monster.actDir = -monster.actDir;
        monster.hitCd = 0.6;
      }
    }
    return amount;
  }

  update(dt: number, time: number, events: CombatEvents, heroes: readonly HeroUnit[]): void {
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const monster = this.active[i];
      if (!monster.active) {
        this.active.splice(i, 1);
        continue;
      }

      // ---- 持续伤害（无视护甲） ----
      if (monster.burnT > 0) {
        monster.burnT -= dt;
        monster.hp -= monster.burnDps * dt;
        if (monster.burnT <= 0) monster.burnBy = null;
      }
      if (monster.poisonT > 0) {
        monster.poisonT -= dt;
        monster.hp -= monster.poisonDps * monster.poisonStacks * dt;
        if (monster.poisonT <= 0) {
          monster.poisonStacks = 0;
          monster.poisonBy = null;
        }
      }

      // ---- 死亡（含天赋毒爆 / 引燃引爆） ----
      if (monster.hp <= 0) {
        this.killMonster(monster, events);
        continue;
      }

      // ---- 控制状态衰减 ----
      if (monster.stunImmuneT > 0) monster.stunImmuneT -= dt;
      if (monster.slowT > 0) monster.slowT -= dt;
      if (monster.hasteT > 0) monster.hasteT -= dt;
      if (monster.actKind !== 'none') {
        monster.actT += dt;
        if (monster.actT >= monster.actDur) monster.actKind = 'none';
      }
      if (monster.hitCd > 0) monster.hitCd -= dt;
      // 这一帧会不会走：跑动和待机用两套动作
      const moving = monster.stunT <= 0 && !(monster.def.behavior === 'caster' && monster.stopT > 0);
      const slowed = monster.slowT > 0 ? monster.slowFactor : 1;
      const hasted = monster.hasteT > 0 ? 1.3 : 1;
      monster.ttl -= dt;

      // ---- 行为 ----
      if (monster.stunT > 0) {
        monster.stunT -= dt;
      } else if (monster.def.behavior === 'caster' && monster.stopT > 0) {
        monster.stopT -= dt;
        monster.auraT -= dt;
          if (monster.auraT <= 0) {
            monster.auraT = 2.5;
            this.playAction(monster, 'cast', 0.5);
            this.castAura(monster);
          }
      } else {
        const step = monster.speed * slowed * hasted * dt;
        monster.root.position.z += step;
        // 摆动用「速度」叠加而不是直接写 x：否则每帧覆盖会让分离推开的位置失效，虫群会叠成一坨
        const steer = (monster.baseX - monster.root.position.x) * Math.min(1, dt * 1.2);
        if (monster.def.behavior === 'swarm') {
          monster.root.position.x = THREE.MathUtils.clamp(
            monster.root.position.x + Math.cos(time * 3 + monster.phase) * 1.8 * dt + steer,
            -ARENA_HALF_WIDTH + 0.3,
            ARENA_HALF_WIDTH - 0.3,
          );
        } else if (monster.def.behavior === 'flyer') {
          monster.root.position.x = THREE.MathUtils.clamp(
            monster.root.position.x + Math.cos(time * 1.6 + monster.phase) * 2.08 * dt + steer,
            -ARENA_HALF_WIDTH + 0.3,
            ARENA_HALF_WIDTH - 0.3,
          );
        } else {
          monster.root.position.x += steer;
        }

        // 咒术师进入中场后驻停施咒
        if (monster.def.behavior === 'caster' && monster.root.position.z > -3 && monster.stopT === 0) {
          monster.stopT = 8;
          monster.auraT = 1;
        }

        // BOSS 技能
        if (monster.def.behavior === 'bossStomp') {
          monster.abilityT -= dt;
          if (monster.abilityT <= 0) {
            monster.abilityT = 5;
            this.playAction(monster, 'cast', 0.55);
            events.stomp(monster.root.position.x, monster.root.position.z);
          }
        }
        if (monster.def.behavior === 'bossSummon') {
          monster.abilityT -= dt;
          if (monster.abilityT <= 0) {
            monster.abilityT = 8;
            this.playAction(monster, 'cast', 0.55);
            events.summon('rusher', 4, monster.root.position.x, monster.root.position.z - 1);
          }
        }
        if (monster.def.behavior === 'bossFrost') {
          monster.abilityT -= dt;
          if (monster.abilityT <= 0) {
            monster.abilityT = 7;
            this.playAction(monster, 'cast', 0.55);
            events.frostPulse(monster.root.position.x, monster.root.position.z);
          }
        }
        if (monster.def.behavior === 'bossMagma') {
          monster.abilityT -= dt;
          if (monster.abilityT <= 0) {
            monster.abilityT = 6;
            // 陨石砸向英雄阵前方随机点
            const mx = (Math.random() * 2 - 1) * 4;
            const mz = 0.5 + Math.random() * 4.5;
            this.playAction(monster, 'cast', 0.55);
            events.meteor(mx, mz);
          }
        }

        // 自爆菇接近英雄格自爆
        if (monster.def.behavior === 'bomber') {
          for (const hero of heroes) {
            const dx = hero.x - monster.root.position.x;
            const dz = 6.3 - monster.root.position.z;
            if (dx * dx + dz * dz < 1.2 * 1.2) {
              events.bomberExplode(monster.root.position.x, monster.root.position.z, 1.6, 0.7);
              this.recycle(monster, i);
              break;
            }
          }
          if (!monster.active) continue;
        }
      }

      // ---- 抵达防线：按「鼻尖」判定，大怪不会把半个身子埋进英雄格 ----
      if (monster.root.position.z + monster.front >= LINE_Z) {
        events.leak(monster);
        this.recycle(monster, i);
        continue;
      }
      // 超时兜底（理论上不会发生）
      if (monster.ttl <= 0) {
        this.recycle(monster, i);
        continue;
      }

      this.animate(monster, dt, time, moving);
      this.refreshBar(monster);
    }

    this.separate(dt);
  }

  /** 入场点避让：优先用给定的 x，被占就在附近找一个空位（避免刚出生就叠在一起） */
  private freeSpawnX(x: number, z: number, radius: number, depth: number): number {
    const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85];
    const limit = ARENA_HALF_WIDTH - radius * 0.9;
    for (const offset of offsets) {
      const candidate = THREE.MathUtils.clamp(x + offset, -limit, limit);
      let blocked = false;
      for (const other of this.active) {
        if (!other.active) continue;
        const dx = (candidate - other.root.position.x) / (radius + other.radius);
        const dz = (z - other.root.position.z) / (depth + other.depth);
        if (dx * dx + dz * dz < 0.8) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return candidate;
    }
    return THREE.MathUtils.clamp(x, -limit, limit);
  }

  /**
   * 占位分离：把每只怪当成「半宽 × 半深」的椭圆做软推挤。
   * 只沿 x 推会让长条怪在超车时整只穿过去，这里按椭圆梯度在 x / z 双向让位，
   * 并按质量分配位移（BOSS 几乎不动，小怪绕开），所以在密集怪群里也看不到互相穿模。
   */
  private separate(dt: number): void {
    const list = this.active;
    if (list.length < 2) return;
    const k = Math.min(0.45, dt * 22);
    const limit = ARENA_HALF_WIDTH - 0.28;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      if (!a.active) continue;
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        if (!b.active) continue;
        const dx = b.root.position.x - a.root.position.x;
        const dz = b.root.position.z - a.root.position.z;
        const ix = a.radius + b.radius;
        const iz = a.depth + b.depth;
        const nx = dx / ix;
        const nz = dz / iz;
        const norm = nx * nx + nz * nz;
        if (norm >= 1) continue;

        let gx: number;
        let gz: number;
        if (norm < 1e-6) {
          // 完全重合：用相位取一个稳定方向，避免每帧抖动
          gx = Math.cos(a.phase);
          gz = Math.sin(a.phase);
        } else {
          // 距离场梯度：椭圆越「扁」，该轴上的分离力越强
          gx = dx / (ix * ix);
          gz = dz / (iz * iz);
          const len = Math.hypot(gx, gz) || 1;
          gx /= len;
          gz /= len;
        }

        const overlap = (1 - Math.sqrt(Math.min(1, norm))) * Math.min(ix, iz) * k;
        const wa = 1 / a.mass;
        const wb = 1 / b.mass;
        const total = wa + wb;
        const moveA = (overlap * wa) / total;
        const moveB = (overlap * wb) / total;
        a.root.position.x = THREE.MathUtils.clamp(a.root.position.x - gx * moveA, -limit, limit);
        a.root.position.z -= gz * moveA;
        b.root.position.x = THREE.MathUtils.clamp(b.root.position.x + gx * moveB, -limit, limit);
        b.root.position.z += gz * moveB;
      }
    }
  }

  /** 咒术师光环：范围内怪物回血 20% 并加速 */
  private castAura(caster: Monster): void {
    const cx = caster.root.position.x;
    const cz = caster.root.position.z;
    for (const other of this.active) {
      if (other === caster || !other.active) continue;
      const dx = other.root.position.x - cx;
      const dz = other.root.position.z - cz;
      if (dx * dx + dz * dz < 9) {
        other.hp = Math.min(other.maxHp, other.hp + other.maxHp * 0.2);
        other.hasteT = 3;
        this.refreshBar(other);
      }
    }
    tmpA.set(cx, 0.6, cz);
    this.fx.ring(tmpA, 0x9a6ae0, 3, 0.5);
  }

  /** 击杀：先结算天赋死亡触发（引燃引爆 / 毒爆），再走 kill 回调并回收。
   *  死亡触发会再造成范围伤害，可能连锁；用深度上限防止指数级递归炸栈。 */
  killMonster(monster: Monster, events: CombatEvents): void {
    if (!monster.active) return;
    if (this.deathDepth < 4) {
      this.deathDepth += 1;
      if (monster.burnT > 0 && monster.burnBy?.stats.flags.has('burnExplode')) {
        const by = monster.burnBy;
        tmpA.set(monster.root.position.x, 0.5, monster.root.position.z);
        this.fxRing(tmpA, 0xff8a3c, 1.3);
        this.areaDamage(tmpA, 1.3, by.stats.dmg * 2, by.stats.elite, false, events);
      }
      if (monster.poisonStacks >= 5 && monster.poisonBy?.stats.flags.has('poisonBurst')) {
        const by = monster.poisonBy;
        tmpA.set(monster.root.position.x, 0.5, monster.root.position.z);
        this.fxRing(tmpA, 0x9be05a, 1.5);
        this.areaDamage(tmpA, 1.5, by.stats.dmg * 1.5, by.stats.elite, false, events);
      }
      this.deathDepth -= 1;
    }
    events.kill(monster);
    this.recycle(monster);
  }

  /** 范围伤害（溅射 / 爆炸 / 天赋死亡共用） */
  areaDamage(
    center: THREE.Vector3,
    radius: number,
    raw: number,
    eliteBonus: number,
    ignoreArmor: boolean,
    events: CombatEvents,
  ): void {
    for (const monster of [...this.active]) {
      if (!monster.active) continue;
      const dx = monster.root.position.x - center.x;
      const dz = monster.root.position.z - center.z;
      if (dx * dx + dz * dz > radius * radius) continue;
      this.damage(monster, raw, ignoreArmor, eliteBonus);
      if (monster.hp <= 0) this.killMonster(monster, events);
    }
  }

  private fxRing(position: THREE.Vector3, color: number, scale: number): void {
    this.fx.ring(position, color, scale, 0.35);
  }

  recycle(monster: Monster, index?: number): void {
    monster.active = false;
    monster.root.visible = false;
    monster.hbRoot.visible = false;
    const at = index ?? this.active.indexOf(monster);
    if (at >= 0) this.active.splice(at, 1);
  }

  /**
   * 播放一次性动作。优先级 spawn > cast > hit：
   * 出场和技能释放是有设计的表演，不该被普攻受击打断（否则刚冒一半就被拍回去）；
   * 受击打断不了它们，但可以在它们播完后接上。
   */
  private playAction(monster: Monster, kind: ActKind, dur: number): void {
    const rank: Record<ActKind, number> = { none: 0, hit: 1, cast: 2, spawn: 3 };
    if (monster.actKind !== 'none' && monster.actT < monster.actDur && rank[monster.actKind] > rank[kind]) return;
    monster.actKind = kind;
    monster.actT = 0;
    monster.actDur = dur;
  }

  /**
   * 程序化动作：起伏 / 摇摆 / 前倾 / 落地压扁 / 翅膀扇动 / 符文自转。
   * 全部由 time + 每只怪自己的 phase 推导，不存额外状态，重开也不会残留；
   * 只改 rig 和子部件，root 的位移 / 朝向 / 占位判定完全不受影响。
   */
  private animate(monster: Monster, dt: number, time: number, moving: boolean): void {
    const rig = monster.rig;
    // 每种行为一套步态：频率（步频）、lift（弹跳高度）、roll（左右摆幅）、
    // lean（前倾，往前拱的怪更大）、squash（落地压缩）、yaw（左右摆头）、hover（悬浮高度）
    let freq = 6.5;
    let lift = 0.06;
    let roll = 0.09;
    let lean = 0.06;
    let squash = 0.07;
    let yaw = 0.06;
    let hover = 0;
    switch (monster.def.behavior) {
      case 'rusher':
        freq = 9.5; lift = 0.08; roll = 0.1; lean = 0.15; squash = 0.06;
        break;
      case 'vinery':
        freq = 3.6; lift = 0.04; roll = 0.19; lean = 0.02; squash = 0.05; yaw = 0.05;
        break;
      case 'swarm':
        freq = 15; lift = 0.035; roll = 0.07; lean = 0.05; squash = 0.05; yaw = 0.11;
        break;
      case 'bomber':
        // 蘑菇是蹦着走的：弹得高、落地压得扁
        freq = 4.6; lift = 0.24; roll = 0.06; lean = 0.03; squash = 0.15;
        break;
      case 'flyer':
        freq = 2.4; lift = 0.17; roll = 0.13; lean = 0; squash = 0.04; yaw = 0.09; hover = 0.72;
        break;
      case 'caster':
        freq = 1.9; lift = 0.06; roll = 0.04; lean = 0; squash = 0.03; yaw = 0.04; hover = 0.06;
        break;
      case 'bossStomp':
      case 'bossSummon':
      case 'bossFrost':
      case 'bossMagma':
        // BOSS 步伐沉：慢频、抬起高、落地砸得扁
        freq = 2.6; lift = 0.11; roll = 0.05; lean = 0.05; squash = 0.1; yaw = 0.03;
        break;
    }

    const t = time * freq + monster.phase * 2.3;
    const beat = Math.abs(Math.sin(t)); // 0 = 落地，1 = 腾空顶点
    const amp = moving ? 1 : 0.32; // 待机 / 施法时幅度收小，只留呼吸感

    // ---- 一次性动作层：只往循环步态上「加」偏移，不替换步态 ----
    // 所以怪物一边走路一边受击 / 出场 / 放技能，不会出现「动作一播腿就停」的僵感。
    const size = monster.def.size;
    let actLift = 0;
    let actPitch = 0;
    let actRoll = 0;
    let actSquash = 0; // > 0 更扁，< 0 更细长
    let actScale = 1;
    if (monster.actKind !== 'none' && monster.actDur > 0) {
      const p = Math.min(1, monster.actT / monster.actDur);
      if (monster.actKind === 'spawn') {
        // 出场：地面怪从地下升起（三次方缓出），飞行怪从上面落下；末段带一点回弹过冲
        const rise = 1 - (1 - Math.min(1, p / 0.72)) ** 3;
        const dir = monster.def.behavior === 'flyer' ? 1 : -1;
        actLift = dir * (1 - rise) * size * 1.35;
        actScale = 0.62 + 0.38 * rise;
        actSquash = (1 - rise) * 0.5 - Math.sin(p * Math.PI) * 0.08;
      } else if (monster.actKind === 'hit') {
        // 受击：立刻吃满冲击，阻尼振荡着回正（先往反方向甩一下再停）。
        // 振荡只走 0.8 个周期：频率再高就只在高帧率下才看得出，低帧率采样会落在过零点。
        const k = Math.exp(-3.6 * p) * Math.cos(p * 5);
        actPitch = -0.5 * k;
        actRoll = monster.actDir * 0.38 * k;
        actLift = size * 0.14 * Math.max(0, k);
        actSquash = 0.2 * k;
        actScale = 1 + 0.12 * Math.max(0, k);
      } else if (monster.actKind === 'cast') {
        // 释放：从蓄力的深蹲连续抬起 → 顶到最高点 → 回落。
        // 起点必须是 -1（对应前摇压到底），否则 BOSS 施法瞬间会从深蹲弹直，像掉了一帧。
        const push = p < 0.45
          ? -Math.cos((p / 0.45) * Math.PI)
          : Math.cos(((p - 0.45) / 0.55) * (Math.PI / 2));
        actLift = size * 0.22 * push;
        actSquash = -0.2 * push;
        actPitch = 0.28 * push;
        actScale = 1 + 0.09 * Math.max(0, push);
      }
    }

    // ---- 前摇：直接由技能倒计时推导，不另存状态 ----
    // BOSS 在技能前 WINDUP_WINDOW 秒内逐渐下蹲 + 高频发抖，玩家能提前看出「要放招了」。
    let charge = 0;
    if (monster.def.boss && monster.actKind !== 'spawn' && monster.stunT <= 0) {
      if (monster.abilityT < WINDUP_WINDOW) charge = 1 - monster.abilityT / WINDUP_WINDOW;
    } else if (monster.def.behavior === 'bomber') {
      // 自爆菇逼近防线时越涨越圆（危险预警）
      charge = THREE.MathUtils.clamp((monster.root.position.z - (LINE_Z - 2.4)) / 2.2, 0, 1);
    }
    if (charge > 0) {
      actSquash += 0.16 * charge;
      actLift -= size * 0.08 * charge;
      actRoll += Math.sin(time * 34 + monster.phase) * 0.035 * charge;
      actScale *= 1 + 0.07 * charge;
    }

    // 上下起伏
    rig.position.y = beat * lift * amp + actLift;

    // 落地压扁、腾空拉长：卡通 squash & stretch
    // 压扁 / 拉长只作用在 rig（模型层）：root 保持等比，挂在 root 上的血条就不会被拉变形。
    const sq = (1 - beat) * squash * amp + actSquash;
    const wide = Math.max(0.45, 1 + sq * 0.55);
    const tall = Math.max(0.45, 1 - sq);
    monster.root.scale.setScalar(monster.baseScale * actScale);
    rig.scale.set(wide, tall, wide);

    let rollAngle = Math.sin(t * 0.5) * roll * amp + actRoll;
    let pitchAngle = lean * (moving ? 1 : 0.3) + Math.sin(t) * 0.02 + actPitch;
    let yawAngle = Math.sin(t * 0.37) * yaw * amp;
    if (monster.stunT > 0) {
      // 眩晕：高频小抽搐，比站着不动更像被打懵（受击偏移继续叠加，不吞掉）
      rollAngle = Math.sin(time * 18 + monster.phase) * 0.16 + actRoll;
      pitchAngle = 0.02 + actPitch;
      yawAngle = Math.sin(time * 13 + monster.phase) * 0.2;
    }
    rig.rotation.set(pitchAngle, yawAngle, rollAngle);

    // 悬浮高度（浮翼妖 / 咒术师）
    monster.root.position.y = hover;

    // 翅膀：左右交替上下扇，翼面再叠一点滞后，免得像一块硬板
    if (monster.wingL && monster.wingR) {
      const phase = time * 9.5 + monster.phase;
      const flap = Math.sin(phase) * (moving ? 0.52 : 0.3);
      const feather = Math.cos(phase) * 0.09;
      monster.wingL.rotation.set(feather, 0, flap);
      monster.wingR.rotation.set(feather, 0, -flap);
    }
    // 符文：绕着咒术师慢慢转
    if (monster.runes) monster.runes.rotation.y += dt * 1.6;
  }

  private refreshBar(monster: Monster): void {
    const ratio = Math.max(0, monster.hp / monster.maxHp);
    const damaged = monster.hp < monster.maxHp - 0.01;
    if (monster.hbRoot.visible !== damaged) monster.hbRoot.visible = damaged;
    monster.hbFill.scale.x = ratio;
    monster.hbFill.position.x = -(1 - ratio) / 2;
    // 血条面向相机（固定俯视角，绕 x 反转即可）
    monster.hbRoot.rotation.x = -0.9;
  }

  /** 清场（重开时调用） */
  reset(): void {
    this.deathDepth = 0;
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const monster = this.active[i];
      monster.active = false;
      monster.root.visible = false;
      monster.hbRoot.visible = false;
    }
    this.active.length = 0;
  }
}

interface PendingBlast {
  x: number;
  z: number;
  radius: number;
  raw: number;
  delay: number;
  hero: HeroUnit;
}

interface Projectile {
  mesh: THREE.Mesh;
  /** 光晕（单独挂在场景里，避免继承弹体的非等比缩放） */
  sprite: THREE.Sprite;
  active: boolean;
  bolt: boolean;
  hero: HeroUnit;
  target: Monster | null;
  vx: number;
  vz: number;
  t: number;
  total: number;
  fromX: number;
  fromZ: number;
  destX: number;
  destZ: number;
  ttl: number;
  /** 拖尾计时 */
  trailT: number;
}

interface PendingBlast {
  x: number;
  z: number;
  radius: number;
  raw: number;
  delay: number;
  hero: HeroUnit;
}

/** 投射物管理器：弹道（直线 / 追踪）与迫击弹（抛物线 AOE） */
export class ProjectileManager {
  private readonly projectileGeo: THREE.BufferGeometry;
  private readonly pool: Pool<Projectile>;
  private readonly materials = new Map<string, THREE.MeshBasicMaterial>();
  private readonly spriteMaterials = new Map<string, THREE.SpriteMaterial>();
  private readonly pending: PendingBlast[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly tmpTo = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly registry: Registry,
    private readonly monsters: MonsterManager,
    private readonly fx: Fx,
  ) {
    // 拉长的八面体 + 加色混合 → 拖尾光矢
    this.projectileGeo = registry.track(new THREE.OctahedronGeometry(0.17, 0));
    this.pool = new Pool<Projectile>(240, () => this.makeProjectile());
  }

  private makeProjectile(): Projectile {
    const mesh = new THREE.Mesh(this.projectileGeo, this.materialFor('zhuozhuo'));
    mesh.visible = false;
    this.scene.add(mesh);
    const sprite = new THREE.Sprite(this.spriteMaterialFor('zhuozhuo'));
    sprite.visible = false;
    this.scene.add(sprite);
    return {
      mesh,
      sprite,
      active: false,
      bolt: true,
      hero: null as unknown as HeroUnit,
      target: null,
      vx: 0,
      vz: 0,
      t: 0,
      total: 1,
      fromX: 0,
      fromZ: 0,
      destX: 0,
      destZ: 0,
      ttl: 2,
      trailT: 0,
    };
  }

  private materialFor(heroId: string): THREE.MeshBasicMaterial {
    let material = this.materials.get(heroId);
    if (!material) {
      material = this.registry.track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.materials.set(heroId, material);
    }
    return material;
  }

  setHeroColor(hero: HeroUnit): void {
    this.materialFor(hero.def.id).color.setHex(hero.def.color);
    this.spriteMaterialFor(hero.def.id).color.setHex(hero.def.color);
  }

  private spriteMaterialFor(heroId: string): THREE.SpriteMaterial {
    let material = this.spriteMaterials.get(heroId);
    if (!material) {
      material = this.registry.track(
        new THREE.SpriteMaterial({
          map: getGlowTexture(),
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      this.spriteMaterials.set(heroId, material);
    }
    return material;
  }

  /** 英雄开火：多重射击时分散到多个目标 */
  fire(hero: HeroUnit, targets: Monster[]): void {
    const shots = 1 + Math.max(0, Math.round(hero.stats.multishot));
    // 炮口闪光
    this.tmp.set(hero.x, 1.0, 6.15);
    this.fx.flash(this.tmp, hero.def.color, hero.def.id === 'honglong' ? 0.6 : 0.45, 0.12);
    // 出手光环：脚下亮一下，强化「开火」的节拍感
    this.tmp.set(hero.x, 0.06, 6.2);
    this.fx.ring(this.tmp, hero.def.color, 0.95, 0.18);
    // 出手瞬间：炮口到目标的短促光束（激光感）
    const first = targets[0];
    if (first) {
      this.tmp.set(hero.x, 0.95, 6.2);
      this.tmpTo.set(first.root.position.x, 0.8, first.root.position.z);
      this.fx.beam(this.tmp, this.tmpTo, hero.def.color, 0.07);
    }
    for (let i = 0; i < shots; i += 1) {
      const target = targets[Math.min(i, targets.length - 1)];
      if (!target) break;
      const projectile = this.pool.obtain();
      if (!projectile) return;
      projectile.active = true;
      projectile.bolt = hero.def.id !== 'honglong';
      projectile.hero = hero;
      projectile.target = target;
      projectile.ttl = 2;
      projectile.trailT = 0;
      projectile.mesh.material = this.materialFor(hero.def.id);
      projectile.mesh.visible = true;
      projectile.mesh.position.set(hero.x, 0.9, 6.3);
      projectile.sprite.material = this.spriteMaterialFor(hero.def.id);
      projectile.sprite.visible = true;
      projectile.sprite.position.set(hero.x, 0.95, 6.3);
      projectile.sprite.scale.setScalar(projectile.bolt ? 0.9 : 1.4);
      if (projectile.bolt) {
        projectile.mesh.scale.set(1.35, 1.35, 3.6);
        const dx = target.root.position.x - hero.x;
        const dz = target.root.position.z - 6.3;
        const len = Math.hypot(dx, dz) || 1;
        projectile.vx = (dx / len) * PROJECTILE_SPEED;
        projectile.vz = (dz / len) * PROJECTILE_SPEED;
        projectile.mesh.rotation.y = Math.atan2(projectile.vx, projectile.vz);
      } else {
        projectile.mesh.scale.set(1.5, 1.5, 1.5);
        // 迫击弹：抛向目标当前位置（预判一跳）
        projectile.fromX = hero.x;
        projectile.fromZ = 6.3;
        projectile.destX = target.root.position.x;
        projectile.destZ = Math.min(LINE_Z, target.root.position.z + target.speed * 0.4);
        projectile.total = Math.hypot(projectile.destX - hero.x, projectile.destZ - 6.3) / MORTAR_FLIGHT_SPEED;
        projectile.t = 0;
      }
    }
  }

  update(dt: number, events: CombatEvents): void {
    for (const projectile of this.pool.items) {
      if (!projectile.active) continue;
      projectile.ttl -= dt;
      if (projectile.ttl <= 0) {
        this.recycle(projectile);
        continue;
      }
      if (projectile.bolt) {
        this.updateBolt(projectile, dt, events);
      } else {
        this.updateMortar(projectile, dt, events);
      }
    }

    // 迫击二段爆炸
    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const blast = this.pending[i];
      blast.delay -= dt;
      if (blast.delay <= 0) {
        this.explode(blast.x, blast.z, blast.radius, blast.raw, blast.hero, events);
        this.pending.splice(i, 1);
      }
    }
  }

  private updateBolt(projectile: Projectile, dt: number, events: CombatEvents): void {
    const target = projectile.target;
    if (target && target.active) {
      const dx = target.root.position.x - projectile.mesh.position.x;
      const dz = target.root.position.z - projectile.mesh.position.z;
      const len = Math.hypot(dx, dz) || 1;
      projectile.vx = (dx / len) * PROJECTILE_SPEED;
      projectile.vz = (dz / len) * PROJECTILE_SPEED;
      projectile.mesh.rotation.y = Math.atan2(projectile.vx, projectile.vz);
      if (len < 0.35) {
        this.boltHit(projectile, target, events);
        this.recycle(projectile);
        return;
      }
    }
      projectile.mesh.position.x += projectile.vx * dt;
      projectile.mesh.position.z += projectile.vz * dt;
      projectile.sprite.position.copy(projectile.mesh.position);
      // 拖尾光点
      projectile.trailT -= dt;
      if (projectile.trailT <= 0) {
        projectile.trailT = 0.028;
        this.fx.trail(projectile.mesh.position, projectile.hero.def.color, 0.16, 0.2);
      }
    // 越界回收
    if (
      projectile.mesh.position.z > 7 ||
      projectile.mesh.position.z < SPAWN_Z - 1 ||
      Math.abs(projectile.mesh.position.x) > 7
    ) {
      this.recycle(projectile);
    }
  }

  private updateMortar(projectile: Projectile, dt: number, events: CombatEvents): void {
    projectile.t += dt / projectile.total;
    const t = Math.min(1, projectile.t);
    const x = projectile.fromX + (projectile.destX - projectile.fromX) * t;
    const z = projectile.fromZ + (projectile.destZ - projectile.fromZ) * t;
    const arc = Math.sin(t * Math.PI) * 2.6;
    projectile.mesh.position.set(x, 0.9 + arc, z);
    projectile.sprite.position.copy(projectile.mesh.position);
    // 迫击弹拖着更大的火光
    projectile.trailT -= dt;
    if (projectile.trailT <= 0) {
      projectile.trailT = 0.05;
      this.fx.trail(projectile.mesh.position, projectile.hero.def.color, 0.3, 0.26);
    }
    if (t >= 1) {
      const hero = projectile.hero;
      this.explode(projectile.destX, projectile.destZ, hero.stats.aoe, hero.stats.dmg, hero, events);
      if (hero.stats.flags.has('doubleBlast')) {
        this.pending.push({
          x: projectile.destX,
          z: projectile.destZ,
          radius: hero.stats.aoe * 0.6,
          raw: hero.stats.dmg * 0.6,
          delay: 0.28,
          hero,
        });
      }
      this.recycle(projectile);
    }
  }

  private explode(x: number, z: number, radius: number, raw: number, hero: HeroUnit, events: CombatEvents): void {
    this.tmp.set(x, 0.6, z);
    this.fx.burst(this.tmp, hero.def.color, Math.max(1.1, radius));
    events.hit();
    events.impact(x, z, 0.5 + radius * 0.3);
    for (const monster of [...this.monsters.active]) {
      if (!monster.active) continue;
      const dx = monster.root.position.x - x;
      const dz = monster.root.position.z - z;
      if (dx * dx + dz * dz > radius * radius) continue;
      this.monsters.damage(monster, raw, false, hero.stats.elite);
      if (monster.hp <= 0) this.monsters.killMonster(monster, events);
    }
  }

  /** 弹道命中：伤害、溅射、连锁、控制、毒 / 灼烧 */
  private boltHit(projectile: Projectile, target: Monster, events: CombatEvents): void {
    const hero = projectile.hero;
    const stats = hero.stats;
    const point = target.root.position;
    events.hit();
    // 命中迸发：比之前的光环更有冲击力
    this.tmp.set(point.x, 0.7, point.z);
    this.fx.burst(this.tmp, hero.def.color, stats.hits > 1 ? 1.3 : 0.85);
    // 职业专属命中表现
    switch (hero.def.id) {
      case 'minlei': {
        // 天雷：从天而降的落雷 + 命中白闪 + 地面金环
        this.tmpTo.set(point.x, 3.4, point.z);
        this.fx.beam(this.tmpTo, point, 0xfff3a0, 0.14);
        this.fx.flash(this.tmp, 0xfff8c8, 1.3, 0.2);
        this.fx.ring(point, 0xffd76a, 1.7, 0.3);
        break;
      }
      case 'alin':
        this.fx.ring(point, 0x9fe8ff, 2.1, 0.36);
        break;
      case 'xiaoji':
        this.fx.ring(point, 0x9be05a, 1.7, 0.42);
        break;
      case 'xixi':
        this.fx.ring(point, 0xffe08a, 2.0, 0.36);
        break;
      case 'zhuozhuo':
        this.fx.ring(point, 0xff8a3c, 1.9, 0.32);
        break;
      default:
        break;
    }
    // 落点光柱：让每次命中有「技能打在怪身上」的竖向光感
    this.tmpTo.set(point.x, 2.4, point.z);
    this.fx.beam(this.tmpTo, point, hero.def.color, 0.09);

    // 主目标伤害（连击 = 伤害倍数）
    const raw = stats.dmg * Math.max(1, stats.hits);
    this.monsters.damage(target, raw, false, stats.elite);
    this.applyStatus(hero, target);
    this.fx.number(point, raw, stats.hits > 1);
    if (target.hp <= 0) {
      this.monsters.killMonster(target, events);
    }

    // 溅射（灼灼）：周围怪物吃 60%
    if (stats.splash > 0 && hero.def.id === 'zhuozhuo') {
      for (const monster of [...this.monsters.active]) {
        if (!monster.active || monster === target) continue;
        const dx = monster.root.position.x - point.x;
        const dz = monster.root.position.z - point.z;
        if (dx * dx + dz * dz > stats.splash * stats.splash) continue;
        const dealt = this.monsters.damage(monster, raw * 0.6, false, stats.elite);
        this.applyStatus(hero, monster);
        this.fx.number(monster.root.position, dealt);
        if (monster.hp <= 0) {
          this.monsters.killMonster(monster, events);
        }
      }
    }

    // 连锁（奇奇）：弹射到附近目标，每跳衰减
    if (hero.def.id === 'qiqi' && stats.chain > 0) {
      let from = point;
      let damage = raw * stats.bounce;
      const hitIds = new Set<Monster>([target]);
      for (let hop = 0; hop < stats.chain; hop += 1) {
        const next = this.nearestMonster(from, 2.6, hitIds);
        if (!next) break;
        // 三股抖动光束叠出「电弧」质感
        for (let k = 0; k < 3; k += 1) {
          tmpA.set(from.x + (Math.random() - 0.5) * 0.16, 0.8 + Math.random() * 0.22, from.z + (Math.random() - 0.5) * 0.16);
          tmpB.set(
            next.root.position.x + (Math.random() - 0.5) * 0.16,
            0.8 + Math.random() * 0.22,
            next.root.position.z + (Math.random() - 0.5) * 0.16,
          );
          this.fx.beam(tmpA, tmpB, hero.def.color, 0.1);
        }
        this.fx.flash(tmpB, hero.def.color, 0.7, 0.16);
        this.monsters.damage(next, damage, false, stats.elite);
        this.applyStatus(hero, next);
        this.fx.number(next.root.position, damage);
        if (next.hp <= 0) {
          this.monsters.killMonster(next, events);
        }
        hitIds.add(next);
        from = next.root.position;
        damage *= stats.bounce;
      }
    }
  }

  /** 命中附加状态：灼烧 / 叠毒 / 减速 / 眩晕 */
  private applyStatus(hero: HeroUnit, monster: Monster): void {
    const stats = hero.stats;
    if (stats.burn > 0) {
      monster.burnT = BURN_DURATION;
      monster.burnDps = Math.max(monster.burnDps, stats.burn * stats.dmg);
      monster.burnBy = hero;
    }
    if (stats.poisonPerHit > 0) {
      monster.poisonStacks = Math.min(5, monster.poisonStacks + stats.poisonPerHit);
      monster.poisonT = POISON_DURATION;
      monster.poisonDps = Math.max(monster.poisonDps, stats.poisonDmg * stats.dmg);
      monster.poisonBy = hero;
    }
    if (stats.slow > 0) {
      monster.slowT = Math.max(monster.slowT, stats.slowDur);
      monster.slowFactor = 1 - Math.min(0.9, stats.slow);
    }
    if (stats.stun > 0) {
      // BOSS 有眩晕抗性窗口，普通怪照常
      const immune = monster.def.boss === true && monster.stunImmuneT > 0;
      if (!immune && Math.random() < stats.stun) {
        monster.stunT = Math.max(monster.stunT, stats.stunDur);
        if (monster.def.boss) monster.stunImmuneT = 5;
        if (stats.flags.has('aoeStun')) {
          const point = monster.root.position;
          for (const other of [...this.monsters.active]) {
            if (!other.active || other === monster) continue;
            const dx = other.root.position.x - point.x;
            const dz = other.root.position.z - point.z;
            if (dx * dx + dz * dz < 1.2 * 1.2) other.stunT = Math.max(other.stunT, stats.stunDur);
          }
        }
      }
    }
  }

  private nearestMonster(from: THREE.Vector3, radius: number, exclude: Set<Monster>): Monster | null {
    let best: Monster | null = null;
    let bestDist = radius * radius;
    for (const monster of this.monsters.active) {
      if (!monster.active || exclude.has(monster)) continue;
      const dx = monster.root.position.x - from.x;
      const dz = monster.root.position.z - from.z;
      const dist = dx * dx + dz * dz;
      if (dist < bestDist) {
        bestDist = dist;
        best = monster;
      }
    }
    return best;
  }

  private recycle(projectile: Projectile): void {
    projectile.active = false;
    projectile.mesh.visible = false;
    projectile.sprite.visible = false;
  }

  reset(): void {
    for (const projectile of this.pool.items) {
      projectile.active = false;
      projectile.mesh.visible = false;
      projectile.sprite.visible = false;
    }
    this.pending.length = 0;
  }
}
