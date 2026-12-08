import * as THREE from 'three';
import { el } from '@/dom';
import type { GameContext, GameModule } from '@/mountGame';
import {
  CHARACTERS,
  ENEMIES,
  EQUIP_SLOTS,
  ITEMS,
  MAX_LEVEL,
  ZONES,
  ZONE_BONUS_UNLOCK,
  ZONE_UNLOCKS,
  type CharacterDef,
  type CharacterId,
  type EnemyType,
  type EquipLoadout,
  type ItemDef,
  loadProgress,
  itemById,
  saveProgress,
  xpToNext,
  type Progress,
  type ZoneDef,
} from './Rules';

const ARENA_HALF = 16;
const CELL = 4;
const START = new THREE.Vector3(0, 0, 10);
const FOLLOW_OFFSETS = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(-1.6, 0, 1.5),
  new THREE.Vector3(1.6, 0, 1.5),
  new THREE.Vector3(-3.1, 0, 2.3),
  new THREE.Vector3(3.1, 0, 2.3),
  new THREE.Vector3(-1.7, 0, 3.2),
  new THREE.Vector3(1.7, 0, 3.2),
  new THREE.Vector3(0, 0, 4),
];
const NEST_POSITIONS = [
  new THREE.Vector3(-9, 0, 3),
  new THREE.Vector3(9, 0, 3),
  new THREE.Vector3(0, 0, -2),
];

interface PartyMember {
  readonly kind: 'member';
  readonly def: CharacterDef;
  readonly mesh: THREE.Group;
  readonly followOffset: THREE.Vector3;
  hp: number;
  maxHp: number;
  cooldown: number;
  skillCooldown: number;
  shield: number;
  alive: boolean;
  unlocked: boolean;
  gearAtk: number;
  gearDef: number;
  gearSkill: number;
}

interface Enemy {
  readonly kind: 'enemy';
  readonly type: EnemyType;
  readonly mesh: THREE.Group;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  range: number;
  cooldown: number;
  attackTimer: number;
  hitFlash: number;
  alive: boolean;
  aggro: boolean;
  slowTimer: number;
  tauntTarget: PartyMember | null;
  tauntTimer: number;
  nest: Nest | null;
  isBoss: boolean;
}

interface Nest {
  readonly index: number;
  readonly position: THREE.Vector3;
  readonly ring: THREE.Mesh;
  readonly crystal: THREE.Mesh;
  readonly crystalMaterial: THREE.MeshStandardMaterial;
  spawned: boolean;
  cleared: boolean;
  enemiesAlive: number;
}

interface Projectile {
  readonly mesh: THREE.Mesh;
  readonly target: Enemy | PartyMember;
  readonly damage: number;
  readonly speed: number;
  life: number;
}

interface Effect {
  readonly mesh: THREE.Mesh;
  life: number;
  readonly maxLife: number;
}

/**
 * 荒冢试炼垂直切片：晨雾墓园、3 人小队、3 个腐化巢穴、区域首领、等级成长与存档。
 * 场景与角色全部原创，只保留原版的俯视探索/小队战斗/收集成长节奏。
 */
export class GraveTrials implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-16, 16, 16, -16, 0.1, 120);

  private readonly ctx: GameContext;
  private readonly members: PartyMember[] = [];
  private readonly enemies: Enemy[] = [];
  private nests: Nest[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly zoneGroup = new THREE.Group();
  private readonly zoneDisposables: { dispose(): void }[] = [];
  private readonly effects: Effect[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly templates = new Map<EnemyType, THREE.Group>();
  private readonly offResize: () => void;
  private readonly hudRoot = el('div', 'gt-hud');
  private readonly hpFill = el('i', 'gt-fill');
  private readonly hpText = el('span', 'gt-hp-text', '0 / 0');
  private readonly levelText = el('div', 'gt-line');
  private readonly objectiveText = el('div', 'gt-line');
  private readonly skillText = el('div', 'gt-line gt-skill');
  private readonly gearText = el('div', 'gt-line gt-gear');
  private readonly statusText = el('div', 'gt-line gt-status');
  private readonly bossWrap = el('div', 'gt-boss');
  private readonly bossFill = el('i', 'gt-boss-fill');
  private readonly bossText = el('span', 'gt-boss-text');
  private readonly controlsRoot = el('div', 'gt-controls');
  private readonly skillButton = el('button', 'gt-btn', '技能');
  private readonly switchButton = el('button', 'gt-btn gt-btn-alt', '切换');
  private gateBarrier: THREE.Mesh | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly effectGeometry = new THREE.TorusGeometry(1, 0.09, 8, 28);
  private readonly effectMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly projectileGeometry = new THREE.SphereGeometry(0.14, 8, 6);
  private readonly playerProjectileMaterial = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  private readonly enemyProjectileMaterial = new THREE.MeshBasicMaterial({ color: 0xc37bff });

  private progress: Progress;
  private active: PartyMember | null = null;
  private boss: Enemy | null = null;
  private gateOpen = false;
  private clearedNests = 0;
  private kills = 0;
  private score = 0;
  private shownScore = -1;
  private hudTimer = 0;
  private statusMessage = '';
  private statusTimer = 0;
  private pointerOrigin: { x: number; y: number } | null = null;
  private shake = 0;
  private endTimer = 0;
  private ended = false;
  private victory = false;
  private bossSummoned = false;
  private runZone = 0;
  private readonly visited = new Set<string>();
  private lastCell = '';

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.progress = loadProgress();

    this.scene.background = new THREE.Color(0x10261c);
    this.scene.fog = new THREE.Fog(0x10261c, 26, 58);

    const hemi = new THREE.HemisphereLight(0xd7f5dd, 0x15251d, 1.7);
    const sun = new THREE.DirectionalLight(0xffe6bf, 2.2);
    sun.position.set(-12, 24, 10);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0004;
    this.scene.add(hemi, sun, sun.target);
    this.disposables.push(
      this.effectGeometry,
      this.projectileGeometry,
      this.playerProjectileMaterial,
      this.enemyProjectileMaterial,
    );

    this.scene.add(this.zoneGroup);
    this.buildParty();
    this.buildEnemyTemplates();
    this.buildHud();
    this.buildControls();
    this.runZone = this.progress.zone;
    this.buildZone(this.runZone);

    this.frameCamera();
    this.offResize = ctx.on('resize', () => this.frameCamera());
  }

  onStart(): void {
    this.progress = loadProgress();
    this.runZone = this.progress.zone;
    this.ended = false;
    this.victory = false;
    this.endTimer = 0;
    this.boss = null;
    this.bossSummoned = false;
    this.gateOpen = false;
    this.clearedNests = 0;
    this.kills = 0;
    this.score = 0;
    this.shownScore = -1;
    this.hudTimer = 0;
    this.statusMessage = '';
    this.statusTimer = 0;
    this.pointerOrigin = null;
    this.shake = 0;
    this.visited.clear();
    this.lastCell = '';

    this.clearDynamic();
    this.buildZone(this.runZone);
    this.resetParty();
    this.bossWrap.hidden = true;
    this.controlsRoot.hidden = false;
    this.markCell();
    const zone = ZONES[this.runZone] ?? ZONES[0];
    this.setStatus(`${zone.name}：清掉 3 个腐化巢穴，打开区域首领门`, 3);
    this.updateHud();
  }

  update(dt: number): void {
    if (this.ended) {
      this.tickEnd(dt);
      return;
    }

    this.handleInput();
    if (this.active) this.moveActive(dt);
    this.updateParty(dt);
    this.updateEnemies(dt);
    this.updateNests();
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.markCell();

    this.hudTimer += dt;
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) this.statusMessage = '';
    }
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.updateHud();
    }
  }

  onPause(): void {
    this.controlsRoot.hidden = true;
  }

  onResume(): void {
    if (!this.ended) this.controlsRoot.hidden = false;
  }

  onEnd(): void {
    this.controlsRoot.hidden = true;
  }

  dispose(): void {
    this.offResize();
    this.hudRoot.remove();
    this.controlsRoot.remove();
    for (const item of this.zoneDisposables) item.dispose();
    this.zoneDisposables.length = 0;
    for (const item of this.disposables) item.dispose();
    this.disposables.length = 0;
    this.scene.clear();
  }

  private buildHud(): void {
    const hpBar = el('div', 'gt-bar');
    hpBar.append(this.hpFill);
    const hpRow = el('div', 'gt-hp-row');
    hpRow.append(el('span', 'gt-hp-label', '生命'), hpBar, this.hpText);

    const bossBar = el('div', 'gt-boss-bar');
    bossBar.append(this.bossFill);
    this.bossWrap.append(el('span', 'gt-boss-label', '区域首领'), bossBar, this.bossText);
    this.bossWrap.hidden = true;

    this.hudRoot.append(
      hpRow,
      this.levelText,
      this.objectiveText,
      this.skillText,
      this.gearText,
      this.statusText,
      this.bossWrap,
    );
    this.ctx.hud.append(this.hudRoot);
  }

  private buildControls(): void {
    this.skillButton.type = 'button';
    this.switchButton.type = 'button';
    this.skillButton.addEventListener('click', () => this.useSkill());
    this.switchButton.addEventListener('click', () => this.switchToNext());
    this.controlsRoot.append(this.skillButton, this.switchButton);
    this.controlsRoot.hidden = true;
    (this.ctx.canvas.parentElement ?? document.body).append(this.controlsRoot);
  }

  private buildZone(zoneIndex: number): void {
    for (const item of this.zoneDisposables) item.dispose();
    this.zoneDisposables.length = 0;
    this.zoneGroup.clear();
    this.nests = [];
    this.gateBarrier = null;

    const zone = ZONES[zoneIndex] ?? ZONES[0];
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(zone.fog);
    this.scene.fog = new THREE.Fog(zone.fog, 26, 58);
    this.buildArena(zone, zoneIndex);
    this.buildNests(zone);
  }

  private buildArena(zone: ZoneDef, zoneIndex: number): void {
    const groundGeometry = new THREE.PlaneGeometry(40, 40);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: zone.ground, roughness: 0.96 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.zoneDisposables.push(groundGeometry, groundMaterial);
    this.zoneGroup.add(ground);

    this.addBox(40, 0.04, 4.2, zone.path, 0, 0.03, 0);
    this.addBox(4.2, 0.04, 40, zone.path, 0, 0.03, 0);

    const stones: [number, number, number][] = [
      [-8, -7, 0.15],
      [-6.4, -6.1, -0.25],
      [-4.8, -7.3, 0.35],
      [5.2, -6.8, -0.2],
      [6.8, -5.6, 0.3],
      [8.2, -7.2, -0.1],
      [-7.6, 4.8, 0.1],
      [-6.1, 6.3, -0.35],
      [6.4, 5.2, 0.2],
      [8.1, 6.8, -0.25],
      [2.8, 9.2, 0.4],
      [-2.9, 9.4, -0.3],
    ];
    if (zoneIndex === 0 || zoneIndex === 3) {
      for (const [x, z, rot] of stones) {
        this.addBox(0.72, 1.2, 0.26, zone.prop, x, 0.6, z, rot);
      }
    }

    const fenceColor = zoneIndex === 4 ? 0x5a2b2b : 0x6b5a7a;
    for (let i = -3; i <= 3; i++) {
      const x = i * 4;
      this.addBox(3.2, 0.8, 0.14, fenceColor, x, 0.4, -15.2);
      this.addBox(3.2, 0.8, 0.14, fenceColor, x, 0.4, 15.2);
    }
    for (let i = -3; i <= 3; i++) {
      const z = i * 4;
      this.addBox(0.14, 0.8, 3.2, fenceColor, -15.2, 0.4, z);
      this.addBox(0.14, 0.8, 3.2, fenceColor, 15.2, 0.4, z);
    }

    if (zoneIndex === 0 || zoneIndex === 1) {
      this.addBox(4, 2.6, 4, 0x7d5b4a, -11, 1.3, -6.5);
      this.addBox(2.6, 3.4, 2.6, 0xd9cfc2, -11, 4.3, -6.5);
      this.addCone(2.1, 1.8, 0xb84a3a, -11, 6.9, -6.5);
    } else if (zoneIndex === 2) {
      this.addBox(2.4, 3.4, 2.4, zone.prop, -11, 1.7, -6.5, 0.2);
      this.addBox(1.8, 2.2, 1.8, zone.prop, 11, 1.1, 2.5, -0.3);
    } else if (zoneIndex === 3) {
      this.addBox(3.2, 0.8, 3.2, 0x9bb7c4, 0, 0.4, -5.2);
      this.addBox(1.6, 2.4, 1.6, zone.prop, 0, 1.6, -5.2);
      this.addCone(1.1, 1.8, 0xd8f4ff, 0, 3.4, -5.2);
    } else {
      this.addBox(2.6, 3.2, 2.6, 0x3f2525, -11, 1.6, -6.5, 0.15);
      this.addCone(1.7, 1.6, zone.accent, -11, 4.6, -6.5);
    }

    this.addRock(-12, 0.7, 4, zone.prop);
    this.addRock(11, 0.6, 2, zone.prop);
    this.addRock(3.4, 0.55, -10, zone.prop);

    const portalGeometry = new THREE.TorusGeometry(1.55, 0.12, 8, 28);
    const portalMaterial = new THREE.MeshStandardMaterial({
      color: zone.accent,
      emissive: zone.accent,
      emissiveIntensity: 1.2,
      roughness: 0.35,
    });
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portal.rotation.x = -Math.PI / 2;
    portal.position.set(0, 0.08, 12.4);
    this.zoneDisposables.push(portalGeometry, portalMaterial);
    this.zoneGroup.add(portal);

    this.addBox(0.8, 2.8, 0.8, 0x6a4a3a, -4.4, 1.4, -10.3);
    this.addBox(0.8, 2.8, 0.8, 0x6a4a3a, 4.4, 1.4, -10.3);
    this.gateBarrier = this.addBox(7.6, 2.3, 0.34, zoneIndex === 4 ? 0xb33939 : 0x8f3544, 0, 1.15, -10.3);
  }

  private buildNests(zone: ZoneDef): void {
    NEST_POSITIONS.forEach((position, index) => {
      const group = new THREE.Group();
      group.position.copy(position);

      const ringGeometry = new THREE.TorusGeometry(2.1, 0.12, 8, 28);
      const ringMaterial = new THREE.MeshStandardMaterial({
        color: zone.accent,
        emissive: zone.accent,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const crystalGeometry = new THREE.OctahedronGeometry(0.8, 0);
      const crystalMaterial = new THREE.MeshStandardMaterial({
        color: zone.accent,
        emissive: zone.accent,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      });
      const crystal = new THREE.Mesh(crystalGeometry, crystalMaterial);
      crystal.position.y = 1.15;
      crystal.castShadow = true;
      group.add(crystal);

      this.zoneDisposables.push(ringGeometry, ringMaterial, crystalGeometry, crystalMaterial);
      this.zoneGroup.add(group);
      this.nests.push({
        index,
        position: position.clone(),
        ring,
        crystal,
        crystalMaterial,
        spawned: false,
        cleared: false,
        enemiesAlive: 0,
      });
    });
  }

  private buildParty(): void {
    for (const def of CHARACTERS) {
      const group = new THREE.Group();
      const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.42, 0.9, 10);
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.accent,
        emissiveIntensity: 0.35,
        roughness: 0.55,
      });
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 0.55;
      body.castShadow = true;
      group.add(body);

      const headGeometry = new THREE.SphereGeometry(0.28, 12, 8);
      const headMaterial = new THREE.MeshStandardMaterial({ color: 0xf0d7b5, roughness: 0.7 });
      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 1.22;
      head.castShadow = true;
      group.add(head);

      const hatGeometry = new THREE.ConeGeometry(0.35, 0.55, 8);
      const hatMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.8 });
      const hat = new THREE.Mesh(hatGeometry, hatMaterial);
      hat.position.y = 1.66;
      hat.castShadow = true;
      group.add(hat);

      group.visible = false;
      this.scene.add(group);
      this.members.push({
        kind: 'member',
        def,
        mesh: group,
        followOffset: FOLLOW_OFFSETS[this.members.length] ?? FOLLOW_OFFSETS[1],
        hp: def.hp,
        maxHp: def.hp,
        cooldown: 0,
        skillCooldown: 0,
        shield: 0,
        alive: false,
        unlocked: false,
        gearAtk: 0,
        gearDef: 0,
        gearSkill: 0,
      });
      this.disposables.push(bodyGeometry, bodyMaterial, headGeometry, headMaterial, hatGeometry, hatMaterial);
    }
  }

  private buildEnemyTemplates(): void {
    const wisp = new THREE.Group();
    const wispBodyGeometry = new THREE.SphereGeometry(0.62, 12, 8);
    const wispBodyMaterial = new THREE.MeshStandardMaterial({
      color: ENEMIES.wisp.color,
      emissive: ENEMIES.wisp.accent,
      emissiveIntensity: 0.35,
      roughness: 0.7,
    });
    const wispBody = new THREE.Mesh(wispBodyGeometry, wispBodyMaterial);
    wispBody.position.y = 0.62;
    wispBody.castShadow = true;
    wisp.add(wispBody);
    const wispHatGeometry = new THREE.ConeGeometry(0.42, 0.5, 7);
    const wispHatMaterial = new THREE.MeshStandardMaterial({ color: ENEMIES.wisp.accent, roughness: 0.8 });
    const wispHat = new THREE.Mesh(wispHatGeometry, wispHatMaterial);
    wispHat.position.y = 1.08;
    wisp.add(wispHat);
    this.disposables.push(wispBodyGeometry, wispBodyMaterial, wispHatGeometry, wispHatMaterial);

    const wraith = new THREE.Group();
    const wraithBodyGeometry = new THREE.ConeGeometry(0.55, 1.45, 9);
    const wraithBodyMaterial = new THREE.MeshStandardMaterial({
      color: ENEMIES.wraith.color,
      emissive: ENEMIES.wraith.accent,
      emissiveIntensity: 0.5,
      roughness: 0.45,
    });
    const wraithBody = new THREE.Mesh(wraithBodyGeometry, wraithBodyMaterial);
    wraithBody.position.y = 0.8;
    wraithBody.castShadow = true;
    wraith.add(wraithBody);
    const wraithEyeGeometry = new THREE.SphereGeometry(0.08, 8, 6);
    const wraithEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xe8d7ff });
    const eye = new THREE.Mesh(wraithEyeGeometry, wraithEyeMaterial);
    eye.position.set(-0.16, 1.12, 0.3);
    wraith.add(eye);
    const eyeRight = eye.clone();
    eyeRight.position.x = 0.16;
    wraith.add(eyeRight);
    this.disposables.push(wraithBodyGeometry, wraithBodyMaterial, wraithEyeGeometry, wraithEyeMaterial);

    const thrower = new THREE.Group();
    const throwerBodyGeometry = new THREE.BoxGeometry(0.7, 0.9, 0.45);
    const throwerBodyMaterial = new THREE.MeshStandardMaterial({
      color: ENEMIES.thrower.color,
      emissive: ENEMIES.thrower.accent,
      emissiveIntensity: 0.2,
      roughness: 0.8,
    });
    const throwerBody = new THREE.Mesh(throwerBodyGeometry, throwerBodyMaterial);
    throwerBody.position.y = 0.75;
    throwerBody.castShadow = true;
    thrower.add(throwerBody);
    const skullGeometry = new THREE.SphereGeometry(0.28, 10, 8);
    const skullMaterial = new THREE.MeshStandardMaterial({ color: 0xf1ead6, roughness: 0.7 });
    const skull = new THREE.Mesh(skullGeometry, skullMaterial);
    skull.position.y = 1.4;
    thrower.add(skull);
    this.disposables.push(throwerBodyGeometry, throwerBodyMaterial, skullGeometry, skullMaterial);

    const bossTypes = ['boss1', 'boss2', 'boss3', 'boss4', 'boss5'] as const;
    for (const bossType of bossTypes) {
      const def = ENEMIES[bossType];
      const boss = new THREE.Group();
      const bodyGeometry = new THREE.DodecahedronGeometry(1.1, 0);
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.accent,
        emissiveIntensity: 0.22,
        roughness: 0.9,
      });
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 1.5;
      body.castShadow = true;
      boss.add(body);

      const headGeometry = new THREE.BoxGeometry(0.9, 0.7, 0.7);
      const headMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.85 });
      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 2.75;
      head.castShadow = true;
      boss.add(head);

      const armGeometry = new THREE.BoxGeometry(0.28, 1.7, 0.28);
      const armMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.9 });
      const leftArm = new THREE.Mesh(armGeometry, armMaterial);
      leftArm.position.set(-1.15, 1.4, 0);
      leftArm.rotation.z = -0.2;
      boss.add(leftArm);
      const rightArm = leftArm.clone();
      rightArm.position.x = 1.15;
      rightArm.rotation.z = 0.2;
      boss.add(rightArm);

      this.disposables.push(bodyGeometry, bodyMaterial, headGeometry, headMaterial, armGeometry, armMaterial);
      this.templates.set(bossType, boss);
    }

    this.templates.set('wisp', wisp);
    this.templates.set('wraith', wraith);
    this.templates.set('thrower', thrower);
  }

  private resetParty(): void {
    const unlocked = new Set(this.progress.unlocked);
    let first: PartyMember | null = null;
    for (const member of this.members) {
      const gear = this.gearStats(member.def.id);
      member.unlocked = unlocked.has(member.def.id);
      member.gearAtk = gear.atk;
      member.gearDef = gear.def;
      member.gearSkill = gear.skill;
      member.maxHp = member.def.hp + gear.hp + (this.progress.level - 1) * 14;
      member.hp = member.maxHp;
      member.cooldown = 0;
      member.skillCooldown = 0;
      member.shield = 0;
      member.alive = member.unlocked;
      member.mesh.visible = member.unlocked;
      member.mesh.position.copy(START).add(member.followOffset);
      member.mesh.rotation.set(0, 0, 0);
      if (member.unlocked && !first) first = member;
    }
    this.active = first;
    if (this.active) this.active.mesh.position.copy(START);
  }

  private gearStats(characterId: CharacterId): { atk: number; hp: number; def: number; skill: number } {
    const loadout: EquipLoadout | undefined = this.progress.equipment[characterId];
    const stats = { atk: 0, hp: 0, def: 0, skill: 0 };
    if (!loadout) return stats;
    for (const slot of EQUIP_SLOTS) {
      const item = itemById(loadout[slot]);
      if (!item) continue;
      stats.atk += item.atk;
      stats.hp += item.hp;
      stats.def += item.def;
      stats.skill += item.skill;
    }
    return stats;
  }

  private itemScore(item: ItemDef): number {
    return item.atk * 2 + item.hp * 0.15 + item.def * 1.5 + item.skill * 100;
  }

  private autoEquip(): void {
    const unlocked = new Set(this.progress.unlocked);
    for (const character of CHARACTERS) {
      if (!unlocked.has(character.id)) continue;
      const loadout: EquipLoadout = { ...this.progress.equipment[character.id] };
      for (const slot of EQUIP_SLOTS) {
        const current = itemById(loadout[slot]);
        let best = current && current.slot === slot ? current : null;
        for (const item of ITEMS) {
          if (item.slot !== slot) continue;
          if (!this.progress.inventory.includes(item.id)) continue;
          if (!best || this.itemScore(item) > this.itemScore(best)) best = item;
        }
        if (best) loadout[slot] = best.id;
      }
      if (Object.keys(loadout).length) this.progress.equipment[character.id] = loadout;
    }
  }

  private clearDynamic(): void {
    for (const enemy of this.enemies) enemy.mesh.removeFromParent();
    this.enemies.length = 0;
    for (const projectile of this.projectiles) projectile.mesh.removeFromParent();
    this.projectiles.length = 0;
    for (const effect of this.effects) effect.mesh.removeFromParent();
    this.effects.length = 0;
  }

  private handleInput(): void {
    const input = this.ctx.input;
    if (input.pressed('KeyK')) this.useSkill();
    if (input.pressed('KeyE')) this.switchToNext();
    for (let index = 0; index < this.members.length; index++) {
      if (input.pressed(`Digit${index + 1}`)) this.switchToIndex(index);
    }
  }

  private moveActive(dt: number): void {
    const input = this.ctx.input;
    let ix = input.axisX();
    let iz = -input.axisY();

    if (input.pointer.down) {
      if (!this.pointerOrigin) this.pointerOrigin = { x: input.pointer.x, y: input.pointer.y };
      const dx = input.pointer.x - this.pointerOrigin.x;
      const dy = input.pointer.y - this.pointerOrigin.y;
      if (Math.hypot(dx, dy) > 0.12) {
        ix = dx;
        iz = -dy;
      }
    } else {
      this.pointerOrigin = null;
    }

    const length = Math.hypot(ix, iz);
    if (length < 0.01 || !this.active) return;
    this.moveMember(this.active, ix / length, iz / length, dt);
  }

  private moveMember(member: PartyMember, nx: number, nz: number, dt: number): void {
    const rightX = Math.SQRT1_2;
    const rightZ = -Math.SQRT1_2;
    const forwardX = -Math.SQRT1_2;
    const forwardZ = -Math.SQRT1_2;
    const dx = rightX * nx + forwardX * nz;
    const dz = rightZ * nx + forwardZ * nz;
    const directionLength = Math.hypot(dx, dz) || 1;
    const step = 5.2 * dt;
    const limit = ARENA_HALF - 0.5;
    member.mesh.position.x = THREE.MathUtils.clamp(
      member.mesh.position.x + (dx / directionLength) * step,
      -limit,
      limit,
    );
    member.mesh.position.z = THREE.MathUtils.clamp(
      member.mesh.position.z + (dz / directionLength) * step,
      -limit,
      limit,
    );
    member.mesh.rotation.y = Math.atan2(dx, dz);
  }

  private updateParty(dt: number): void {
    for (const member of this.members) {
      if (!member.unlocked || !member.alive) continue;
      member.cooldown = Math.max(0, member.cooldown - dt);
      member.skillCooldown = Math.max(0, member.skillCooldown - dt);
      member.shield = Math.max(0, member.shield - dt);

      if (this.active && member !== this.active) {
        this.tmp.copy(this.active.mesh.position).add(member.followOffset);
        member.mesh.position.lerp(this.tmp, Math.min(1, dt * 4));
      }

      const target = this.findNearestEnemy(member.mesh.position, member.def.range);
      if (target) this.tryAttack(member, target);
    }
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      enemy.tauntTimer = Math.max(0, enemy.tauntTimer - dt);
      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
        const baseScale = ENEMIES[enemy.type].scale;
        enemy.mesh.scale.setScalar(baseScale * (1 + enemy.hitFlash * 0.35));
      }

      let target = this.findNearestMember(enemy.mesh.position);
      if (enemy.tauntTimer > 0 && enemy.tauntTarget?.alive) target = enemy.tauntTarget;
      if (!target) continue;

      const speedScale = enemy.slowTimer > 0 ? 0.5 : 1;
      const distance = enemy.mesh.position.distanceTo(target.mesh.position);
      if (!enemy.aggro) {
        if (distance < 9) enemy.aggro = true;
        else continue;
      }

      enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
      const def = ENEMIES[enemy.type];

      if (def.ranged) {
        if (distance > enemy.range) {
          this.moveEnemyToward(enemy, target.mesh.position, dt, speedScale);
        } else if (distance < 3.5) {
          this.tmp.copy(enemy.mesh.position).sub(target.mesh.position).normalize();
          enemy.mesh.position.addScaledVector(this.tmp, enemy.speed * speedScale * dt * 0.8);
        } else if (enemy.attackTimer <= 0) {
          this.spawnProjectile(enemy.mesh.position, target, enemy.atk, false);
          enemy.attackTimer = enemy.cooldown;
        }
      } else if (distance > enemy.range) {
        this.moveEnemyToward(enemy, target.mesh.position, dt);
      } else if (enemy.attackTimer <= 0) {
        this.damageMember(target, enemy.atk);
        enemy.attackTimer = enemy.cooldown;
      }

      if (enemy.isBoss && !this.bossSummoned && enemy.hp <= enemy.maxHp * 0.5) {
        this.bossSummoned = true;
        this.spawnEnemy('wisp', new THREE.Vector3(enemy.mesh.position.x - 2, 0, enemy.mesh.position.z + 1), null);
        this.spawnEnemy('wisp', new THREE.Vector3(enemy.mesh.position.x + 2, 0, enemy.mesh.position.z + 1), null);
        this.setStatus(`${ENEMIES[enemy.type].name}开始召唤藤蔓偶`, 2);
      }
    }
  }

  private updateNests(): void {
    if (!this.active) return;
    for (const nest of this.nests) {
      if (nest.spawned || nest.cleared) continue;
      if (nest.position.distanceTo(this.active.mesh.position) > 8) continue;
      nest.spawned = true;
      const spawns = [...(ZONES[this.runZone] ?? ZONES[0]).enemies];
      for (let index = 0; index < spawns.length; index++) {
        const angle = (index / spawns.length) * Math.PI * 2;
        const position = new THREE.Vector3(
          nest.position.x + Math.cos(angle) * 2.1,
          0,
          nest.position.z + Math.sin(angle) * 2.1,
        );
        this.spawnEnemy(spawns[index], position, nest);
      }
      this.setStatus(`发现腐化巢穴 ${nest.index + 1}`, 2);
    }
  }

  private spawnProjectile(from: THREE.Vector3, target: Enemy | PartyMember, damage: number, fromPlayer: boolean): void {
    const mesh = new THREE.Mesh(
      this.projectileGeometry,
      fromPlayer ? this.playerProjectileMaterial : this.enemyProjectileMaterial,
    );
    mesh.position.copy(from);
    mesh.position.y += 0.75;
    this.scene.add(mesh);
    this.projectiles.push({ mesh, target, damage, speed: 11, life: 3 });
  }

  private updateProjectiles(dt: number): void {
    for (let index = this.projectiles.length - 1; index >= 0; index--) {
      const projectile = this.projectiles[index];
      const target = projectile.target;
      if (!target.alive) {
        projectile.mesh.removeFromParent();
        this.projectiles.splice(index, 1);
        continue;
      }
      this.tmp.copy(target.mesh.position);
      this.tmp.y += 0.7;
      const direction = this.tmp.sub(projectile.mesh.position);
      const distance = direction.length();
      if (distance < 0.65) {
        if (target.kind === 'enemy') this.damageEnemy(target, projectile.damage);
        else this.damageMember(target, projectile.damage);
        projectile.mesh.removeFromParent();
        this.projectiles.splice(index, 1);
        continue;
      }
      projectile.mesh.position.addScaledVector(direction.normalize(), projectile.speed * dt);
      projectile.life -= dt;
      if (projectile.life <= 0) {
        projectile.mesh.removeFromParent();
        this.projectiles.splice(index, 1);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let index = this.effects.length - 1; index >= 0; index--) {
      const effect = this.effects[index];
      effect.life -= dt;
      const progress = 1 - effect.life / effect.maxLife;
      effect.mesh.scale.setScalar(0.5 + progress * 1.8);
      effect.mesh.rotation.z += dt * 2;
      if (effect.life <= 0) {
        effect.mesh.removeFromParent();
        this.effects.splice(index, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    const target = this.active?.mesh.position ?? START;
    this.camera.position.set(target.x + 13, 18, target.z + 13);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.camera.lookAt(target.x, 1.6, target.z - 2);
  }

  private tickEnd(dt: number): void {
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        this.endTimer = 0;
        this.ctx.end();
      }
    }
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.updateHud();
    }
  }

  private tryAttack(member: PartyMember, target: Enemy): void {
    if (member.cooldown > 0) return;
    member.cooldown = member.def.cooldown;
    const damage = member.def.atk + member.gearAtk + (this.progress.level - 1) * 2;
    if (member.def.range > 3) {
      this.spawnProjectile(member.mesh.position, target, damage, true);
    } else {
      this.damageEnemy(target, damage);
    }
  }

  private useSkill(): void {
    const member = this.active;
    if (!member || !member.alive || member.skillCooldown > 0) return;
    member.skillCooldown = member.def.skillCooldown * (1 - Math.min(0.5, member.gearSkill));
    const power = member.def.atk + member.gearAtk + (this.progress.level - 1) * 2;

    switch (member.def.skill) {
      case 'shield': {
        member.shield = 4;
        this.addEffect(member.mesh.position, 0x4fe0c0);
        this.setStatus('盾墙：4 秒内减伤 50%', 2);
        return;
      }
      case 'volley': {
        const target = this.findNearestEnemy(member.mesh.position, 12);
        if (!target) return;
        this.addEffect(target.mesh.position, 0xe0a65a);
        for (const enemy of this.enemies) {
          if (enemy.alive && enemy.mesh.position.distanceTo(target.mesh.position) <= 3.5) {
            this.damageEnemy(enemy, power * 2.2);
          }
        }
        this.setStatus('穿透箭命中目标区域', 2);
        return;
      }
      case 'meteor': {
        this.addEffect(member.mesh.position, 0x9a7be8);
        for (const enemy of this.enemies) {
          if (enemy.alive && enemy.mesh.position.distanceTo(member.mesh.position) <= 5) {
            this.damageEnemy(enemy, power * 2.8);
          }
        }
        this.setStatus('灰烬爆清空周围敌人', 2);
        return;
      }
      case 'heal': {
        const healed = power * 1.6;
        for (const other of this.members) {
          if (!other.unlocked || !other.alive) continue;
          other.hp = Math.min(other.maxHp, other.hp + healed);
        }
        this.addEffect(member.mesh.position, 0x8fd8a8);
        this.setStatus('治疗光环：全队回复生命', 2);
        return;
      }
      case 'frost': {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (enemy.mesh.position.distanceTo(member.mesh.position) <= 5.5) {
            this.damageEnemy(enemy, power * 1.2);
            enemy.slowTimer = 3;
          }
        }
        this.addEffect(member.mesh.position, 0x8fe0ff);
        this.setStatus('霜铃：减速周围敌人 3 秒', 2);
        return;
      }
      case 'shadow': {
        const target = this.findNearestEnemy(member.mesh.position, 4);
        if (!target) return;
        this.damageEnemy(target, power * 3.4);
        this.addEffect(target.mesh.position, 0xb18fe8);
        this.setStatus('背刺：重创最近敌人', 2);
        return;
      }
      case 'snipe': {
        let target: Enemy | null = null;
        for (const enemy of this.enemies) {
          if (!enemy.alive || enemy.mesh.position.distanceTo(member.mesh.position) > 13) continue;
          if (!target || enemy.hp > target.hp) target = enemy;
        }
        if (!target) return;
        this.damageEnemy(target, power * 4);
        this.addEffect(target.mesh.position, 0x8fb9ff);
        this.setStatus('星轨射击：狙击血量最高敌人', 2);
        return;
      }
      case 'taunt': {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (enemy.mesh.position.distanceTo(member.mesh.position) <= 7) {
            enemy.tauntTarget = member;
            enemy.tauntTimer = 4;
          }
        }
        member.shield = 2;
        this.addEffect(member.mesh.position, 0xc2b6a2);
        this.setStatus('嘲讽：敌人被吸引 4 秒', 2);
        return;
      }
    }
  }

  private switchToNext(): void {
    const available = this.members.filter((member) => member.unlocked && member.alive);
    if (!available.length) {
      this.finish(false);
      return;
    }
    const currentIndex = this.active ? available.indexOf(this.active) : -1;
    this.setActive(available[(currentIndex + 1) % available.length]);
  }

  private switchToIndex(index: number): void {
    const member = this.members[index];
    if (member?.unlocked && member.alive) this.setActive(member);
  }

  private setActive(member: PartyMember): void {
    this.active = member;
    this.updateHud();
  }

  private spawnEnemy(type: EnemyType, position: THREE.Vector3, nest: Nest | null): void {
    const template = this.templates.get(type);
    if (!template) return;
    const def = ENEMIES[type];
    const mesh = template.clone(true);
    mesh.position.copy(position);
    mesh.scale.setScalar(def.scale);
    this.scene.add(mesh);

    const level = this.progress.level;
    const isBoss = type.startsWith('boss');
    const zoneBonus = this.runZone * 10;
    const hp = isBoss ? def.hp + (level - 1) * 35 : def.hp + zoneBonus + (level - 1) * 6;
    const enemy: Enemy = {
      kind: 'enemy',
      type,
      mesh,
      hp,
      maxHp: hp,
      atk: def.atk + this.runZone * 1.5 + (level - 1),
      speed: def.speed,
      range: def.range,
      cooldown: def.cooldown,
      attackTimer: Math.random() * 0.8,
      hitFlash: 0,
      alive: true,
      // 首领与巢穴守卫常驻激活；野生敌人靠近 9 格才追击
      aggro: isBoss || nest !== null,
      slowTimer: 0,
      tauntTarget: null,
      tauntTimer: 0,
      nest,
      isBoss,
    };
    this.enemies.push(enemy);
    if (enemy.isBoss) {
      this.boss = enemy;
      this.bossWrap.hidden = false;
    }
    if (nest) nest.enemiesAlive += 1;
  }

  private moveEnemyToward(enemy: Enemy, target: THREE.Vector3, dt: number, speedScale = 1): void {
    this.tmp.copy(target).sub(enemy.mesh.position);
    this.tmp.y = 0;
    const distance = this.tmp.length();
    if (distance < 0.01) return;
    this.tmp.normalize();
    enemy.mesh.position.addScaledVector(this.tmp, enemy.speed * speedScale * dt);
    enemy.mesh.rotation.y = Math.atan2(this.tmp.x, this.tmp.z);
  }

  private findNearestEnemy(origin: THREE.Vector3, range: number): Enemy | null {
    let nearest: Enemy | null = null;
    let best = range * range;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const distance = enemy.mesh.position.distanceToSquared(origin);
      if (distance < best) {
        best = distance;
        nearest = enemy;
      }
    }
    return nearest;
  }

  private findNearestMember(origin: THREE.Vector3): PartyMember | null {
    let nearest: PartyMember | null = null;
    let best = Infinity;
    for (const member of this.members) {
      if (!member.unlocked || !member.alive) continue;
      const distance = member.mesh.position.distanceToSquared(origin);
      if (distance < best) {
        best = distance;
        nearest = member;
      }
    }
    return nearest;
  }

  private damageEnemy(enemy: Enemy, damage: number): void {
    if (!enemy.alive) return;
    enemy.hp -= damage;
    enemy.hitFlash = 0.18;
    if (enemy.hp > 0) return;

    enemy.hp = 0;
    enemy.alive = false;
    enemy.mesh.visible = false;
    this.kills += 1;
    this.gainXp(ENEMIES[enemy.type].xp);

    if (enemy.nest) {
      enemy.nest.enemiesAlive = Math.max(0, enemy.nest.enemiesAlive - 1);
      if (enemy.nest.enemiesAlive === 0 && !enemy.nest.cleared) this.clearNest(enemy.nest);
    }

    if (enemy.isBoss) {
      this.onBossDefeated();
      this.finish(true);
    }
  }

  private damageMember(member: PartyMember, damage: number): void {
    if (!member.alive) return;
    const shieldReduction = member.shield > 0 ? 0.5 : 0;
    const defenseReduction = Math.min(0.35, (member.def.def + member.gearDef + this.progress.level - 1) * 0.015);
    const actual = Math.max(1, Math.round(damage * (1 - shieldReduction - defenseReduction)));
    member.hp -= actual;
    this.shake = Math.max(this.shake, 0.25);

    if (member.hp > 0) return;
    member.hp = 0;
    member.alive = false;
    member.mesh.visible = false;
    if (member === this.active) this.switchToNext();
  }

  private clearNest(nest: Nest): void {
    nest.cleared = true;
    nest.ring.visible = false;
    nest.crystal.visible = false;
    this.clearedNests += 1;
    this.setStatus(`巢穴已净化 ${this.clearedNests}/${this.nests.length}`, 2.4);
    if (this.clearedNests === this.nests.length) this.openGate();
  }

  private openGate(): void {
    this.gateOpen = true;
    if (this.gateBarrier) this.gateBarrier.visible = false;
    const zone = ZONES[this.runZone] ?? ZONES[0];
    this.spawnEnemy(zone.boss, new THREE.Vector3(0, 0, -12.5), null);
    this.setStatus(`区域首领出现：${ENEMIES[zone.boss].name}`, 3);
  }

  private onBossDefeated(): void {
    const zoneIndex = this.progress.zone;
    const zone = ZONES[zoneIndex] ?? ZONES[0];

    for (const item of ITEMS) {
      if (item.zone === zoneIndex && !this.progress.inventory.includes(item.id)) {
        this.progress.inventory.push(item.id);
      }
    }
    this.autoEquip();

    const unlockIds = [ZONE_UNLOCKS[zoneIndex], ZONE_BONUS_UNLOCK[zoneIndex]].filter(
      (id): id is CharacterId => id !== undefined,
    );
    const newUnlocks: string[] = [];
    for (const id of unlockIds) {
      if (this.progress.unlocked.includes(id)) continue;
      this.progress.unlocked.push(id);
      newUnlocks.push(CHARACTERS.find((character) => character.id === id)?.name ?? id);
    }

    if (zoneIndex >= ZONES.length - 1) {
      this.progress.completed = true;
    } else {
      this.progress.zone = zoneIndex + 1;
    }
    saveProgress(this.progress);

    for (const id of this.progress.unlocked) {
      const member = this.members.find((candidate) => candidate.def.id === id);
      if (!member || member.unlocked) continue;
      const gear = this.gearStats(id);
      member.unlocked = true;
      member.gearAtk = gear.atk;
      member.gearDef = gear.def;
      member.gearSkill = gear.skill;
      member.maxHp = member.def.hp + gear.hp + (this.progress.level - 1) * 14;
      member.hp = member.maxHp;
      member.alive = true;
      member.mesh.visible = true;
      member.mesh.position.copy(this.active?.mesh.position ?? START);
    }

    const unlockText = newUnlocks.length ? `，解锁新角色：${newUnlocks.join('、')}` : '';
    this.setStatus(zoneIndex >= ZONES.length - 1 ? `全部区域已净化！${unlockText}` : `击败 ${zone.name} 首领${unlockText}`, 4);
  }

  private gainXp(amount: number): void {
    this.progress.xp += amount;
    let leveled = false;
    while (this.progress.level < MAX_LEVEL && this.progress.xp >= xpToNext(this.progress.level)) {
      this.progress.xp -= xpToNext(this.progress.level);
      this.progress.level += 1;
      leveled = true;
    }
    if (this.progress.level >= MAX_LEVEL) this.progress.xp = Math.min(this.progress.xp, xpToNext(MAX_LEVEL) - 1);
    if (leveled) {
      for (const member of this.members) {
        const gear = this.gearStats(member.def.id);
        const newMax = member.def.hp + gear.hp + (this.progress.level - 1) * 14;
        member.gearAtk = gear.atk;
        member.gearDef = gear.def;
        member.gearSkill = gear.skill;
        member.hp = Math.min(newMax, member.hp + (newMax - member.maxHp));
        member.maxHp = newMax;
      }
      this.setStatus(`等级提升 Lv.${this.progress.level}`, 2.4);
    }
    saveProgress(this.progress);
  }

  private addEffect(position: THREE.Vector3, color: number): void {
    let material = this.effectMaterials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
      this.effectMaterials.set(color, material);
      this.disposables.push(material);
    }
    const mesh = new THREE.Mesh(this.effectGeometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(position);
    mesh.position.y = 0.12;
    this.scene.add(mesh);
    this.effects.push({ mesh, life: 0.45, maxLife: 0.45 });
  }

  private finish(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.victory = victory;
    this.controlsRoot.hidden = true;
    this.bossWrap.hidden = true;
    this.score = this.computeScore();
    this.ctx.setScore(this.score);
    this.setStatus(victory ? '区域已净化，战利品与解锁已保存' : '小队全灭，退回传送锚点', 4);
    this.endTimer = victory ? 2.2 : 0.8;
  }

  private computeScore(): number {
    return this.visited.size * 5 + this.kills * 10 + this.clearedNests * 100 + (this.victory ? 500 : 0) + this.progress.level * 20;
  }

  private updateHud(): void {
    const active = this.active;
    const score = this.computeScore();
    if (score !== this.shownScore) {
      this.shownScore = score;
      this.score = score;
      this.ctx.setScore(score);
    }

    if (active) {
      const percent = active.maxHp > 0 ? Math.max(0, Math.min(100, (active.hp / active.maxHp) * 100)) : 0;
      this.hpFill.style.width = `${percent}%`;
      this.hpText.textContent = `${Math.ceil(active.hp)} / ${active.maxHp}`;
      this.levelText.textContent = `Lv.${this.progress.level} ${active.def.name} · ${active.def.role} · XP ${this.progress.xp}/${xpToNext(this.progress.level)}`;
      this.skillText.textContent = `K 技能：${active.def.skillName} · ${active.skillCooldown > 0 ? `${Math.ceil(active.skillCooldown)}s` : '就绪'}`;
      this.skillButton.textContent = active.skillCooldown > 0 ? `${Math.ceil(active.skillCooldown)}s` : active.def.skillName;
      this.skillButton.disabled = active.skillCooldown > 0;
      const loadout = this.progress.equipment[active.def.id];
      const gearNames = loadout
        ? EQUIP_SLOTS.map((slot) => itemById(loadout[slot])?.name).filter((name): name is string => Boolean(name))
        : [];
      this.gearText.textContent = gearNames.length ? `装备：${gearNames.join(' · ')}` : '装备：未穿戴';
      const available = this.members.filter((member) => member.unlocked && member.alive).length;
      const unlocked = this.members.filter((member) => member.unlocked).length;
      this.switchButton.textContent = `切换 ${available}/${unlocked}`;
      this.switchButton.disabled = available <= 1;
    } else {
      this.hpFill.style.width = '0%';
      this.hpText.textContent = '0 / 0';
      this.gearText.textContent = '';
      this.skillButton.disabled = true;
    }

    const zone = ZONES[this.runZone] ?? ZONES[0];
    this.objectiveText.textContent = `${zone.name} · 巢穴 ${this.clearedNests}/${this.nests.length} · ${
      this.gateOpen ? (this.boss?.alive ? '首领战' : '首领已出现') : '首领封印'
    } · 探索分 ${this.score}`;
    this.statusText.textContent = this.statusMessage;

    if (this.boss?.alive) {
      this.bossWrap.hidden = false;
      const percent = Math.max(0, Math.min(100, (this.boss.hp / this.boss.maxHp) * 100));
      this.bossFill.style.width = `${percent}%`;
      this.bossText.textContent = `${ENEMIES[this.boss.type].name} ${Math.ceil(this.boss.hp)} / ${this.boss.maxHp}`;
    } else {
      this.bossWrap.hidden = true;
    }
  }

  private setStatus(text: string, duration: number): void {
    this.statusMessage = text;
    this.statusTimer = duration;
    this.updateHud();
  }

  private markCell(): void {
    if (!this.active) return;
    const key = `${Math.round(this.active.mesh.position.x / CELL)},${Math.round(this.active.mesh.position.z / CELL)}`;
    if (key === this.lastCell) return;
    this.lastCell = key;
    this.visited.add(key);
  }

  private frameCamera(): void {
    const width = Math.max(1, this.ctx.size.width);
    const height = Math.max(1, this.ctx.size.height);
    const aspect = Math.max(0.45, width / height);
    const halfWidth = Math.max(15, 16 * aspect);
    const halfHeight = halfWidth / aspect;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
    this.updateCamera(0);
  }

  private addBox(
    width: number,
    height: number,
    depth: number,
    color: number,
    x: number,
    y: number,
    z: number,
    rotationY = 0,
  ): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.zoneDisposables.push(geometry, material);
    this.zoneGroup.add(mesh);
    return mesh;
  }

  private addCone(radius: number, height: number, color: number, x: number, y: number, z: number): void {
    const geometry = new THREE.ConeGeometry(radius, height, 8);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.zoneDisposables.push(geometry, material);
    this.zoneGroup.add(mesh);
  }

  private addRock(x: number, y: number, z: number, color: number): void {
    const geometry = new THREE.DodecahedronGeometry(0.8, 0);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0.3, x * 0.17, 0.1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.zoneDisposables.push(geometry, material);
    this.zoneGroup.add(mesh);
  }
}
