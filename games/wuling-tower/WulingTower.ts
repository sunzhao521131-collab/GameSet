/**
 * 五灵守塔：站桩塔防。底部一排 5 格英雄站桩自动攻击，怪物从顶部整面压下；
 * 高频三选一局内构筑（绑定英雄技能池、增益/代价词条、基础/天赋稀有度）；
 * 波次推图、末波分段血条 BOSS、击杀自动进下一关、防线 HP 失败结算。
 * 状态机：deploy → battle ⇄ pick →（BOSS 击杀）下一关 /（防线破） defeat。
 */
import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import { computeStats, heroById, type SkillDef } from './data/heroes';
import {
  ELITE,
  MONSTERS,
  bossForLevel,
  chapterForLevel,
  monsterHp,
  waveMonsterCount,
  wavesPerLevel,
  type MonsterDef,
} from './data/monsters';
import { autoPick, rollCards, type PickCard } from './data/pick3';
import { Battlefield, HERO_SLOTS_X, HERO_Z, LINE_Z, SPAWN_Z, ARENA_HALF_WIDTH } from './logic/battlefield';
import { MonsterManager, ProjectileManager, type CombatEvents, type HeroUnit, type Monster } from './logic/combat';
import { Fx } from './logic/fx';
import { DisposableRegistry, buildHero } from './logic/models';
import { DeployScreen } from './ui/deploy';
import { Hud } from './ui/hud';
import { Pick3Modal } from './ui/pick3';
import { Sfx, type SoundName } from './Sfx';
import './style.css';

const LINE_HP_MAX = 100;
const XP_BASE = 18;
const XP_GROWTH = 1.22;
const LAVA_INTERVAL = 8;
const LAVA_WARN = 1;
/** 攻击动作时长（秒） */
const ATTACK_ANIM = 0.28;

/** 每名英雄的攻击动作类型与身体前倾量 */
const HERO_ATTACK: Record<string, { kind: 'thrust' | 'recoil' | 'raise' | 'pulse' | 'whip'; lean: number; lunge: number }> = {
  zhuozhuo: { kind: 'thrust', lean: 0.18, lunge: 0.1 },
  minlei: { kind: 'recoil', lean: -0.18, lunge: -0.05 },
  manman: { kind: 'pulse', lean: 0.06, lunge: 0 },
  alin: { kind: 'raise', lean: 0.1, lunge: 0.04 },
  xixi: { kind: 'pulse', lean: 0.1, lunge: 0.05 },
  honglong: { kind: 'recoil', lean: -0.22, lunge: -0.07 },
  xiaoji: { kind: 'whip', lean: 0.2, lunge: 0.1 },
  qiqi: { kind: 'pulse', lean: 0.1, lunge: 0.04 },
};
const SHOOT_SOUND: Record<string, SoundName> = {
  zhuozhuo: 'shoot-fire',
  minlei: 'shoot-thunder',
  alin: 'shoot-frost',
  xixi: 'shoot-light',
  honglong: 'shoot-mortar',
  xiaoji: 'shoot-poison',
  qiqi: 'shoot-chain',
  manman: 'shoot-light',
};

interface SpawnEntry {
  typeId: string;
  x: number;
  /** 入场 z（默认生成线） */
  z?: number;
  elite: boolean;
  hp: number;
}

interface Eruption {
  x: number;
  z: number;
  warnT: number;
}

export class WulingTower implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-6, 6, 10, -10, 0.1, 200);
  readonly outro = 1.0;

  private readonly ctx: GameContext;
  private readonly registry = new DisposableRegistry();
  private readonly battlefield: Battlefield;
  private readonly monsters: MonsterManager;
  private readonly projectiles: ProjectileManager;
  private readonly fx: Fx;
  private readonly sfx = new Sfx();
  private readonly hud: Hud;
  private readonly deploy: DeployScreen;
  private readonly pick3: Pick3Modal;
  private readonly events: CombatEvents;
  private readonly rootLayer: HTMLElement;
  private readonly numberLayer: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly keyHandler: (event: KeyboardEvent) => void;
  private readonly pointerHandler: () => void;

  /** deploy → battle ⇄ pick */
  private phase: 'deploy' | 'battle' | 'pick' = 'deploy';
  private ended = false;

  private heroes: HeroUnit[] = [];
  private level = 1;
  private wave = 0;
  private waveTotal = 15;
  private wavesCleared = 0;
  private levelsCleared = 0;
  private kills = 0;
  private lineHp = LINE_HP_MAX;
  private teamXp = 0;
  private teamLevel = 1;
  private pendingPicks = 0;
  private autoPickTimer = 0;

  private spawnQueue: SpawnEntry[] = [];
  private spawnTimer = 0;
  private waveActive = false;
  private bossMonster: Monster | null = null;

  private speed2 = false;
  private autoMode = false;
  private bannerTimer = 0;
  private eruptionTimer = LAVA_INTERVAL;
  private eruptions: Eruption[] = [];
  private readonly camBase = new THREE.Vector3();
  private shake = 0;
  private heroClock = 0;
  private readonly tmpVec = new THREE.Vector3();

  constructor(ctx: GameContext) {
    this.ctx = ctx;

    this.scene.background = new THREE.Color(0x16241a);
    this.scene.fog = new THREE.Fog(0x16241a, 40, 90);
    this.scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x22301c, 1.5));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(-8, 22, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -14;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    this.scene.add(sun);

    Battlefield.setupCamera(this.camera);
    this.camBase.copy(this.camera.position);
    this.battlefield = new Battlefield(this.scene, this.registry);

    this.numberLayer = document.createElement('div');
    this.numberLayer.className = 'wt-numbers';
    const layer = document.createElement('div');
    layer.className = 'wt-layer';
    layer.append(this.numberLayer);
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'wt-flash';
    layer.append(this.flashEl);
    document.body.append(layer);
    this.rootLayer = layer;

    this.fx = new Fx(this.scene, this.camera, this.registry, this.numberLayer);
    this.monsters = new MonsterManager(this.scene, this.registry, this.fx);
    this.projectiles = new ProjectileManager(this.scene, this.registry, this.monsters, this.fx);

    this.hud = new Hud(layer, {
      onToggleSpeed: () => this.toggleSpeed(),
      onToggleAuto: () => this.toggleAuto(),
    });
    this.deploy = new DeployScreen(layer, { onStart: (ids) => this.startBattle(ids) });
    this.pick3 = new Pick3Modal(layer);
    this.banner = document.createElement('div');
    this.banner.className = 'wt-banner';
    layer.append(this.banner);

    this.events = {
      kill: (monster) => this.onKill(monster),
      leak: (monster) => this.onLeak(monster),
      bomberExplode: (x, z, radius, duration) => this.onBomberExplode(x, z, radius, duration),
      summon: (typeId, count, x, z) => this.onSummon(typeId, count, x, z),
      stomp: (x, z) => this.onStomp(x, z),
      frostPulse: (x, z) => this.onFrostPulse(x, z),
      meteor: (x, z) => this.onMeteor(x, z),
      impact: (_x, _z, power) => this.addShake(power),
      shoot: (hero) => this.sfx.play(SHOOT_SOUND[hero.def.id] ?? 'shoot-light'),
      hit: () => this.sfx.play('hit'),
    };

    // 键盘：F 倍速、1/2/3 选卡（空格 / P / Esc 由外壳处理）
    this.keyHandler = (event) => {      if (this.phase === 'pick' && this.pick3.visible) {
        const index = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
        if (index >= 0 && this.pick3.cards[index]) {
          this.sfx.play('confirm');
          this.pick3.pick(this.pick3.cards[index]);
        }
        return;
      }
      if (event.code === 'KeyF' && this.phase === 'battle') this.toggleSpeed();
    };
    window.addEventListener('keydown', this.keyHandler);
    // 触屏检测：第一次触摸后隐藏键盘热键提示（1/2/3 选卡）
    this.pointerHandler = () => {
      this.rootLayer.classList.add('is-touch');
      window.removeEventListener('pointerdown', this.pointerHandler);
    };
    window.addEventListener('pointerdown', this.pointerHandler, { passive: true });

    ctx.on('resize', () => this.frameCamera());
    ctx.on('pause', () => this.sfx.pauseAll());
    ctx.on('resume', () => {
      if (this.phase === 'battle' && !this.ended) this.sfx.startBgm();
    });
    this.frameCamera();
    this.hud.hide();
  }

  /** 每局开始（含重开）：重置全部状态，回到布阵界面 */
  onStart(): void {
    this.sfx.ensure();
    this.sfx.stopBgm();
    this.phase = 'deploy';
    this.ended = false;
    this.heroes = [];
    this.level = 1;
    this.wave = 0;
    this.waveTotal = wavesPerLevel(1);
    this.wavesCleared = 0;
    this.levelsCleared = 0;
    this.kills = 0;
    this.lineHp = LINE_HP_MAX;
    this.teamXp = 0;
    this.teamLevel = 1;
    this.pendingPicks = 0;
    this.speed2 = false;
    this.autoMode = false;
    this.spawnQueue = [];
    this.waveActive = false;
    this.bossMonster = null;
    this.eruptions = [];
    this.eruptionTimer = LAVA_INTERVAL;
    this.bannerTimer = 0;

    this.monsters.reset();
    this.projectiles.reset();
    this.fx.reset();
    this.shake = 0;
    this.camera.position.copy(this.camBase);
    this.applyChapter();
    this.hud.setSpeed(false);
    this.hud.setAuto(false);
    this.hud.setBoss(null, 0);
    this.hud.setWave(0, this.waveTotal);
    this.hud.setLineHp(this.lineHp, LINE_HP_MAX);
    this.hud.setHeroes([]);
    this.hud.hide();
    this.pick3.hide();
    this.deploy.open();
    this.refreshScore();
  }

  update(dt: number, _time: number): void {
    this.fx.update(dt);
    this.applyShake(dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner.classList.remove('is-on');
    }

    if (this.phase === 'deploy') return;

    if (this.phase === 'pick') {
      // 弹窗期间战斗暂停；「自动」按短延迟代选
      if (this.autoMode && this.autoPickTimer > 0) {
        this.autoPickTimer -= dt;
        if (this.autoPickTimer <= 0 && this.pick3.visible) {
          const card = autoPick(this.pick3.cards);
          if (card) {
            this.sfx.play('confirm');
            this.pick3.pick(card);
          }
        }
      }
      return;
    }

    const simDt = dt * (this.speed2 ? 2 : 1);
    this.updateWaves(simDt);
    this.updateHeroes(simDt);
    this.monsters.update(simDt, _time, this.events, this.heroes);
    this.projectiles.update(simDt, this.events);
    this.updateLava(simDt);
    this.refreshScore();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('pointerdown', this.pointerHandler);
    this.sfx.dispose();
    this.fx.dispose();
    this.hud.dispose();
    this.deploy.dispose();
    this.pick3.dispose();
    this.registry.dispose();
    this.rootLayer.remove();
  }

  // ---------- 布阵 → 开战 ----------

  /** 英雄模型缓存：每名英雄只建一次，重开复用 */
  private heroModel(def: ReturnType<typeof heroById>): THREE.Group {
    let group = this.heroModels.get(def.id);
    if (!group) {
      group = buildHero(def, this.registry);
      this.scene.add(group);
      this.heroModels.set(def.id, group);
    }
    return group;
  }
  private readonly heroModels = new Map<string, THREE.Group>();

  private startBattle(ids: readonly string[]): void {
    this.sfx.play('button');

    ids.forEach((id, slot) => {
      const def = heroById(id);
      const group = this.heroModel(def);
      group.position.set(HERO_SLOTS_X[slot], 0.18, HERO_Z);
      group.rotation.x = 0;
      group.visible = true;
      // 可动件：武器 / 尾巴 / 法球，攻击动作摆它们
      let weapon: THREE.Object3D | null = null;
      let tail: THREE.Object3D | null = null;
      const orbs: THREE.Object3D[] = [];
      group.traverse((child) => {
        if (child.name === 'weapon') weapon = child;
        else if (child.name === 'tail') tail = child;
        else if (child.name === 'orb') orbs.push(child);
      });
      const levels = new Map<SkillDef, number>();
      const hero: HeroUnit = {
        def,
        stats: computeStats(def, levels),
        slot,
        x: HERO_SLOTS_X[slot],
        group,
        cooldown: 0.3 + slot * 0.12,
        stopT: 0,
        levels,
        levelsTotal: 0,
        healTimer: 3,
        attackT: 0,
        rig: { weapon, tail, orbs },
      };
      this.projectiles.setHeroColor(hero);
      this.heroes.push(hero);
    });

    this.hud.setHeroes(this.heroes);
    this.hud.show();
    this.hud.setLevel(this.level, chapterForLevel(this.level).name);
    this.phase = 'battle';
    this.wave = 0;
    this.waveTotal = wavesPerLevel(this.level);
    this.beginWave(1);
    this.sfx.startBgm();
  }

  // ---------- 波次 ----------

  private buildWaveQueue(level: number, wave: number): SpawnEntry[] {
    const chapter = chapterForLevel(level);
    const last = wavesPerLevel(level);
    const queue: SpawnEntry[] = [];

    const normalHp = (typeId: string, elite: boolean) => {
      const def = monsterDefById(typeId);
      return monsterHp(def, level, wave, elite);
    };

    if (wave === last) {
      // 末波：BOSS + 护卫
      const boss = bossForLevel(level);
      queue.push({ typeId: boss.id, x: 0, elite: false, hp: monsterHp(boss, level, wave, false) });
      const escortCount = Math.min(20, 8 + level * 3);
      for (let i = 0; i < escortCount; i += 1) {
        const typeId = chapter.pool[Math.floor(Math.random() * chapter.pool.length)];
        queue.push({
          typeId,
          x: (Math.random() * 2 - 1) * (ARENA_HALF_WIDTH - 0.6),
          z: SPAWN_Z - Math.random() * 2.5,
          elite: false,
          hp: normalHp(typeId, false),
        });
      }
      return queue;
    }

    const count = waveMonsterCount(level, wave);
    // 1-1 前 3 波只出冲锋崽（教学）
    const pool: readonly string[] = level === 1 && wave <= 3 ? ['rusher'] : chapter.pool;
    const primary = pool[Math.floor(Math.random() * pool.length)];
    const secondary = pool.length > 1 ? pool[Math.floor(Math.random() * pool.length)] : primary;
    const eliteCount = wave % 5 === 0 ? 3 : 0;
    for (let i = 0; i < count; i += 1) {
      const typeId = Math.random() < 0.6 ? primary : secondary;
      const elite = eliteCount > 0 && count - i <= eliteCount;
      const def = monsterDefById(typeId);
      // 虫群聚成一团，其余散开
      const x =
        def.behavior === 'swarm'
          ? THREE.MathUtils.clamp((Math.random() * 2 - 1) * (ARENA_HALF_WIDTH - 0.6) + (Math.random() - 0.5) * 2, -ARENA_HALF_WIDTH + 0.4, ARENA_HALF_WIDTH - 0.4)
          : (Math.random() * 2 - 1) * (ARENA_HALF_WIDTH - 0.6);
      // 入场纵深：错开 0~3 格，避免排成一条线、也避免堆叠
      queue.push({ typeId, x, z: SPAWN_Z - Math.random() * 3, elite, hp: normalHp(typeId, elite) });
    }
    return queue;
  }

  private beginWave(wave: number): void {
    this.wave = wave;
    this.spawnQueue = this.buildWaveQueue(this.level, wave);
    this.spawnTimer = 0.15;
    this.waveActive = true;
    this.hud.setWave(wave, this.waveTotal);
    if (wave === this.waveTotal) {
      this.sfx.play('boss');
      this.showBanner(`首领来袭 · 第${this.level}关`);
    }
  }

  private updateWaves(dt: number): void {
    // 生成：每拍最多放 3 只，形成一波压上来的密度感；同屏上限 72 只（BOSS 不受限）
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const maxActive = 72;
        // 前 3 波每拍只放 2 只，进场更疏，起手更顺
        const batch = this.wave <= 3 ? 2 : 3;
        let spawned = 0;
        while (spawned < batch && this.spawnQueue.length > 0) {
          const entry = this.spawnQueue[0];
          const isBoss = monsterDefById(entry.typeId).boss;
          if (!isBoss && this.monsters.count >= maxActive) break;
          this.spawnQueue.shift();
          const monster = this.monsters.spawn(entry.typeId, entry.x, entry.z ?? SPAWN_Z, entry.hp, entry.elite);
          if (!monster) {
            this.spawnQueue.unshift(entry);
            break;
          }
          if (monster.def.boss) this.bossMonster = monster;
          spawned += 1;
        }
        this.spawnTimer = spawned > 0 ? 0.24 + Math.random() * 0.22 : 0.2;
      }
    }

    // BOSS 血条
    if (this.bossMonster) {
      if (!this.bossMonster.active) {
        this.bossMonster = null;
        this.hud.setBoss(null, 0);
      } else {
        this.hud.setBoss(this.bossMonster.def.name, Math.max(0, this.bossMonster.hp / this.bossMonster.maxHp));
      }
    }

    // 波次完成：队列清空且场上无怪
    if (this.waveActive && this.spawnQueue.length === 0 && this.monsters.count === 0) {
      this.waveActive = false;
      this.wavesCleared += 1;
      if (this.wave >= this.waveTotal) {
        // 过关：自动进入下一关（不回选关界面）
        this.levelsCleared += 1;
        this.sfx.play('win');
        this.screenFlash('rgba(255, 226, 150, 0.4)');
        this.level += 1;
        this.waveTotal = wavesPerLevel(this.level);
        this.applyChapter();
        this.hud.setLevel(this.level, chapterForLevel(this.level).name);
        this.hud.setWave(0, this.waveTotal);
        this.showBanner(`第${this.level}关 · ${chapterForLevel(this.level).name}`);
        this.beginWave(1);
      } else {
        this.beginWave(this.wave + 1);
      }
    }
  }

  private applyChapter(): void {
    const chapter = chapterForLevel(this.level);
    this.battlefield.applyTheme(this.scene, chapter);
    this.eruptions = [];
    this.eruptionTimer = LAVA_INTERVAL;
  }

  // ---------- 英雄 ----------

  private updateHeroes(dt: number): void {
    this.heroClock += dt;
    for (const hero of this.heroes) {
      if (hero.stopT > 0) {
        hero.stopT -= dt;
        hero.group.scale.setScalar(0.9);
        hero.group.rotation.x = 0;
        hero.group.position.y = 0.18;
        hero.group.position.z = HERO_Z;
        continue;
      }
      hero.group.scale.setScalar(1);
      this.animateHero(hero, dt);

      // 蔓蔓：修复防线（不受射程限制）
      if (hero.def.id === 'manman') {
        hero.healTimer -= dt;
        if (hero.healTimer <= 0 && this.lineHp < LINE_HP_MAX) {
          hero.healTimer = Math.max(0.8, hero.stats.healInterval);
          hero.attackT = ATTACK_ANIM;
          const before = this.lineHp;
          this.lineHp = Math.min(LINE_HP_MAX, this.lineHp + hero.stats.heal);
          if (this.lineHp > before) {
            this.sfx.play('heal');
            this.fx.ring(new THREE.Vector3(hero.x, 0.3, LINE_Z), 0x6fe08a, 2, 0.5);
            this.fx.flash(new THREE.Vector3(hero.x, 0.7, HERO_Z), 0x9be05a, 1.1, 0.3);
          }
          if (hero.stats.flags.has('cleanse')) {
            for (const other of this.heroes) other.stopT = 0;
          }
        } else if (hero.healTimer <= 0) {
          hero.healTimer = Math.max(0.8, hero.stats.healInterval);
          hero.attackT = ATTACK_ANIM;
        }
        continue;
      }

      hero.cooldown -= dt;
      if (hero.cooldown > 0) continue;
      const target = this.pickTarget(hero);
      if (!target) continue;
      hero.cooldown = hero.stats.interval;
      hero.attackT = ATTACK_ANIM;
      this.projectiles.fire(hero, [target]);
      this.events.shoot(hero);
    }
  }

  /** 攻击动作：武器前刺 / 后坐 / 举杖 / 法球脉冲 / 尾刺，配合身体前倾与呼吸 */
  private animateHero(hero: HeroUnit, dt: number): void {
    if (hero.attackT > 0) hero.attackT = Math.max(0, hero.attackT - dt);
    const progress = hero.attackT > 0 ? 1 - hero.attackT / ATTACK_ANIM : 1;
    const s = progress < 1 ? Math.sin(progress * Math.PI) : 0;
    const cfg = HERO_ATTACK[hero.def.id];
    hero.group.rotation.x = cfg ? cfg.lean * s : 0;
    // 待机呼吸 + 出招时的小幅前冲 / 后撤
    const bob = Math.sin(this.heroClock * 2.4 + hero.slot * 1.6) * 0.018;
    hero.group.position.y = 0.18 + bob + 0.035 * s;
    hero.group.position.z = HERO_Z + (cfg ? cfg.lunge * s : 0);

    const { weapon, tail, orbs } = hero.rig;
    if (weapon) {
      const baseRot = weapon.userData.baseRot as THREE.Euler | undefined;
      const basePos = weapon.userData.basePos as THREE.Vector3 | undefined;
      if (baseRot && basePos) {
        if (cfg?.kind === 'thrust') {
          weapon.rotation.x = baseRot.x - 1.35 * s;
          weapon.position.z = basePos.z + 0.2 * s;
        } else if (cfg?.kind === 'recoil') {
          weapon.position.z = basePos.z + 0.17 * s;
          weapon.rotation.x = baseRot.x + 0.6 * s;
        } else if (cfg?.kind === 'raise') {
          weapon.rotation.z = baseRot.z + 1.1 * s;
          weapon.rotation.x = baseRot.x - 0.35 * s;
        }
      }
    }
    if (tail) {
      const baseRot = tail.userData.baseRot as THREE.Euler | undefined;
      if (baseRot) tail.rotation.x = baseRot.x - 2.0 * s;
    }
    if (orbs.length > 0) {
      const scale = 1 + 0.85 * s;
      for (const orb of orbs) {
        const basePos = orb.userData.basePos as THREE.Vector3 | undefined;
        orb.scale.setScalar(scale);
        if (basePos) orb.position.z = basePos.z + 0.18 * s;
      }
    }
  }

  /** 索敌：射程内「离防线最近」；鸣雷优先血量最高 */
  private pickTarget(hero: HeroUnit): Monster | null {
    let best: Monster | null = null;
    let bestScore = -Infinity;
    const range = hero.stats.range;
    for (const monster of this.monsters.active) {
      if (!monster.active) continue;
      const dx = monster.root.position.x - hero.x;
      const dz = monster.root.position.z - HERO_Z;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      const score = hero.def.id === 'minlei' ? monster.hp : monster.root.position.z;
      if (score > bestScore) {
        bestScore = score;
        best = monster;
      }
    }
    return best;
  }

  // ---------- 事件 ----------

  private onKill(monster: Monster): void {
    this.kills += 1;
    const xp = monster.elite ? ELITE.xp : monster.def.boss ? 40 : 5;
    this.gainXp(xp);
    const pos = monster.root.position;
    this.tmpVec.set(pos.x, 0.7, pos.z);
    this.fx.burst(this.tmpVec, monster.def.color, monster.def.boss ? 2.8 : monster.elite ? 1.4 : 0.8);
    // 击杀光柱：一道竖直亮线收尾
    this.tmpVec.set(pos.x, 2.8, pos.z);
    this.fx.beam(this.tmpVec, pos, monster.def.color, 0.12);
    if (monster.def.boss) {
      this.sfx.play('bossDie');
      // 双层冲击环（外橙内白）+ 大闪光 + 迸射火花，配屏幕震动与全屏闪光
      this.fx.ring(new THREE.Vector3(pos.x, 0.6, pos.z), 0xffa03c, 4.5, 0.9);
      this.fx.ring(new THREE.Vector3(pos.x, 0.45, pos.z), 0xfff3d0, 2.6, 0.5);
      this.fx.flash(new THREE.Vector3(pos.x, 1.1, pos.z), 0xffc88a, 3.4, 0.4);
      this.fx.sparks(new THREE.Vector3(pos.x, 0.8, pos.z), 0xffb060, 14, 3.2);
      this.addShake(1.8);
      this.screenFlash('rgba(255, 190, 120, 0.55)');
    } else {
      this.sfx.play('kill');
      if (monster.elite) this.addShake(0.3);
    }
  }

  private onLeak(monster: Monster): void {
    const damage = monster.elite ? ELITE.lineDamage : monster.def.lineDamage;
    this.lineHp -= damage;
    this.hud.setLineHp(this.lineHp, LINE_HP_MAX);
    this.sfx.play('leak');
    this.fx.ring(new THREE.Vector3(monster.root.position.x, 0.3, LINE_Z), 0xff5d5d, 1.6, 0.35);
    this.fx.flash(new THREE.Vector3(monster.root.position.x, 0.5, LINE_Z), 0xff4a3a, 1.2, 0.3);
    this.screenFlash('rgba(255, 66, 52, 0.32)');
    this.addShake(0.5);
    if (this.lineHp <= 0 && !this.ended) this.defeat();
  }

  /** 全屏闪光：BOSS 死亡 / 过关 / 漏怪时的瞬时反馈 */
  private screenFlash(color: string): void {
    this.flashEl.style.background = color;
    this.flashEl.classList.remove('is-on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('is-on');
  }

  /** 屏幕震动：爆炸 / 踏板 / BOSS 技能 / 首领死亡时调用 */
  private addShake(power: number): void {
    this.shake = Math.min(0.6, this.shake + power * 0.1);
  }

  private applyShake(dt: number): void {
    if (this.shake <= 0.001) {
      if (this.camera.position.distanceToSquared(this.camBase) > 1e-6) this.camera.position.copy(this.camBase);
      return;
    }
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const s = this.shake;
    this.camera.position.set(
      this.camBase.x + (Math.random() - 0.5) * s,
      this.camBase.y + (Math.random() - 0.5) * s * 0.5,
      this.camBase.z + (Math.random() - 0.5) * s * 0.9,
    );
  }

  private onBomberExplode(x: number, z: number, radius: number, duration: number): void {
    this.sfx.play('boom');
    this.fx.ring(new THREE.Vector3(x, 0.4, z), 0xb46ad8, radius, 0.4);
    this.fx.flash(new THREE.Vector3(x, 0.6, z), 0xd08aff, radius * 0.9, 0.24);
    this.fx.sparks(new THREE.Vector3(x, 0.6, z), 0xd08aff, 5, radius);
    this.addShake(0.45);
    for (const hero of this.heroes) {
      const dx = hero.x - x;
      const dz = HERO_Z - z;
      if (dx * dx + dz * dz < radius * radius) hero.stopT = duration;
    }
  }

  private onSummon(typeId: string, count: number, x: number, z: number): void {
    const def = monsterDefById(typeId);
    const hp = monsterHp(def, this.level, this.wave, false);
    for (let i = 0; i < count; i += 1) {
      this.monsters.spawn(
        typeId,
        THREE.MathUtils.clamp(x + (i - (count - 1) / 2) * 0.9, -ARENA_HALF_WIDTH + 0.4, ARENA_HALF_WIDTH - 0.4),
        Math.max(SPAWN_Z, z - 1.5),
        hp,
        false,
      );
    }
    this.sfx.play('boss');
  }

  private onStomp(x: number, z: number): void {
    this.sfx.play('stomp');
    this.fx.ring(new THREE.Vector3(x, 0.3, z), 0xd8a06a, 2.4, 0.5);
    this.fx.sparks(new THREE.Vector3(x, 0.4, z), 0xd8a06a, 6, 1.6);
    this.addShake(0.7);
    let nearest: HeroUnit | null = null;
    let bestDist = Infinity;
    for (const hero of this.heroes) {
      const dist = Math.hypot(hero.x - x, HERO_Z - z);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = hero;
      }
    }
    if (nearest) nearest.stopT = 1;
  }

  /** 霜蚀女皇寒潮：范围内英雄集体停火 */
  private onFrostPulse(x: number, z: number): void {
    this.sfx.play('lavaWarn');
    this.fx.ring(new THREE.Vector3(x, 0.3, z), 0x8ad4ff, 3.4, 0.6);
    this.fx.flash(new THREE.Vector3(x, 0.7, z), 0x9fe8ff, 3.2, 0.35);
    this.addShake(0.5);
    for (const hero of this.heroes) {
      const dist = Math.hypot(hero.x - x, HERO_Z - z);
      if (dist < 3.4) hero.stopT = Math.max(hero.stopT, 2.2);
    }
  }

  /** 熔核暴君陨石：复用熔岩喷发管线（预警 1 秒后落爆） */
  private onMeteor(x: number, z: number): void {
    const eruption: Eruption = { x, z, warnT: LAVA_WARN };
    this.eruptions.push(eruption);
    this.fx.ring(new THREE.Vector3(x, 0.1, z), 0xff3808, 1.4, LAVA_WARN);
    this.sfx.play('lavaWarn');
  }

  private defeat(): void {
    this.ended = true;
    this.sfx.stopBgm();
    this.sfx.play('lose');
    this.refreshScore();
    this.ctx.end();
  }

  // ---------- 经验与三选一 ----------

  private gainXp(amount: number): void {
    this.teamXp += amount;
    let need = this.xpNeed();
    while (this.teamXp >= need) {
      this.teamXp -= need;
      this.teamLevel += 1;
      this.pendingPicks += 1;
      need = this.xpNeed();
    }
    if (this.pendingPicks > 0 && this.phase === 'battle') this.openPick();
  }

  private xpNeed(): number {
    return Math.round(XP_BASE * Math.pow(XP_GROWTH, this.teamLevel - 1));
  }

  private openPick(): void {
    const cards = rollCards({
      entries: this.heroes.map((hero) => ({ hero: hero.def, levels: hero.levels })),
    });
    if (cards.length === 0) {
      this.pendingPicks = 0;
      return;
    }
    this.sfx.play('pick');
    this.pick3.show(cards, (card) => this.applyPick(card));
    if (this.autoMode) {
      this.autoPickTimer = 0.5;
    } else {
      this.autoPickTimer = 0;
    }
    this.phase = 'pick';
  }

  private applyPick(card: PickCard): void {
    const hero = this.heroes.find((item) => item.def.id === card.hero.id);
    if (hero) {
      hero.levels.set(card.skill, card.to);
      hero.stats = computeStats(hero.def, hero.levels);
      hero.levelsTotal = [...hero.levels.values()].reduce((sum, level) => sum + level, 0);
      this.hud.setHeroes(this.heroes);
      // 成长反馈：脚下双层光环 + 上升光柱 + 火花
      this.tmpVec.set(hero.x, 0.5, hero.group.position.z);
      this.fx.ring(this.tmpVec, hero.def.color, 1.8, 0.5);
      this.fx.ring(this.tmpVec, 0xffffff, 1.1, 0.35);
      this.fx.flash(new THREE.Vector3(hero.x, 0.9, hero.group.position.z), hero.def.color, 1.4, 0.3);
      this.tmpVec.set(hero.x, 2.8, hero.group.position.z);
      this.fx.beam(this.tmpVec, new THREE.Vector3(hero.x, 0.1, hero.group.position.z), hero.def.color, 0.35);
      this.fx.sparks(new THREE.Vector3(hero.x, 0.8, hero.group.position.z), hero.def.color, 8, 1.6);
    }
    this.sfx.play('confirm');
    this.pendingPicks = Math.max(0, this.pendingPicks - 1);
    this.phase = 'battle';
    if (this.pendingPicks > 0) {
      this.openPick();
    }
  }

  private toggleSpeed(): void {
    this.speed2 = !this.speed2;
    this.hud.setSpeed(this.speed2);
    this.sfx.play('button');
  }

  private toggleAuto(): void {
    this.autoMode = !this.autoMode;
    this.hud.setAuto(this.autoMode);
    this.sfx.play('button');
    if (this.autoMode && this.phase === 'pick' && this.pick3.visible) {
      this.autoPickTimer = 0.2;
    }
  }

  // ---------- 熔岩章 ----------

  private updateLava(dt: number): void {
    if (!chapterForLevel(this.level).lava) return;
    this.eruptionTimer -= dt;
    if (this.eruptionTimer <= 0) {
      this.eruptionTimer = LAVA_INTERVAL;
      const eruption: Eruption = {
        x: (Math.random() * 2 - 1) * (ARENA_HALF_WIDTH - 1),
        z: SPAWN_Z + 2 + Math.random() * 11,
        warnT: LAVA_WARN,
      };
      this.eruptions.push(eruption);
      this.fx.ring(new THREE.Vector3(eruption.x, 0.1, eruption.z), 0xff3808, 1.4, LAVA_WARN);
      this.sfx.play('lavaWarn');
    }
    for (let i = this.eruptions.length - 1; i >= 0; i -= 1) {
      const eruption = this.eruptions[i];
      eruption.warnT -= dt;
      if (eruption.warnT > 0) continue;
      this.eruptions.splice(i, 1);
      this.sfx.play('lavaBoom');
      this.fx.ring(new THREE.Vector3(eruption.x, 0.4, eruption.z), 0xff6a20, 2.2, 0.5);
      this.fx.burst(new THREE.Vector3(eruption.x, 0.5, eruption.z), 0xff6a20, 1.15);
      this.addShake(0.9);
      // 怪物受灼烧（15% 最大 HP）；英雄格被覆盖则停火 1.5 秒
      for (const monster of [...this.monsters.active]) {
        if (!monster.active) continue;
        const dx = monster.root.position.x - eruption.x;
        const dz = monster.root.position.z - eruption.z;
        if (dx * dx + dz * dz > 1.4 * 1.4) continue;
        this.monsters.damage(monster, monster.maxHp * 0.15, true, 0);
        if (monster.hp <= 0) this.monsters.killMonster(monster, this.events);
      }
      for (const hero of this.heroes) {
        const dx = hero.x - eruption.x;
        const dz = HERO_Z - eruption.z;
        if (dx * dx + dz * dz < 1.4 * 1.4) hero.stopT = 1.5;
      }
    }
  }

  // ---------- 杂项 ----------

  private showBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.classList.add('is-on');
    this.bannerTimer = 1.6;
  }

  private refreshScore(): void {
    // 分数走外壳（结束面板 / 最高分），战斗中的实时数据由自定义 HUD 展示
    const score =
      this.wavesCleared * 1000 + this.kills * 10 + Math.max(0, Math.round(this.lineHp)) * 10 + this.levelsCleared * 5000;
    this.ctx.setScore(score);
  }

  private frameCamera(): void {
    const aspect = this.ctx.size.width / Math.max(1, this.ctx.size.height);
    this.battlefield.frameCamera(this.camera, aspect);
  }
}

/** 怪物定义查询（data/monsters.ts 的 MONSTERS 表） */
function monsterDefById(typeId: string): MonsterDef {
  const def = MONSTERS[typeId];
  if (!def) throw new Error(`未知怪物类型：${typeId}`);
  return def;
}
