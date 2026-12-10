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
import { Sfx, type SfxName } from './Sfx';

/** 地图视觉尺寸（地面绘制范围），可行走区域由 WALKABLE 矩形组合定义。 */
const MAP_HALF = 44;
const CELL = 4;
const AGGRO_RADIUS = 8;
const AGGRO_RADIUS_BOSS = 12;
const DEAGGRO_RADIUS = 16;
/** 出手预告时长：冷却最后这段时间抬臂 / 涨杖，纯表现，不参与伤害判定。 */
const WINDUP_TIME = 0.45;
const FOG_REVEAL = 11;
/** 迷雾层高度：高于树冠（2.6），雾下的树林、水晶、资源全部遮住。 */
const FOG_PLANE_Y = 3.4;
/** 相机沿 (13, 16.4, 15) 方向俯视，迷雾层抬高后擦除点需要按视差前移，才能看起来罩在角色头顶。 */
const FOG_PARALLAX_X = (13 * FOG_PLANE_Y) / 16.4;
const FOG_PARALLAX_Z = (15 * FOG_PLANE_Y) / 16.4;
/** 迷雾/地面视觉范围远大于可探索区域（±44），保证地图边缘永远不会出现在画面里。 */
const FOG_HALF = 96;
/** 迷雾画布分辨率：192 世界单位映射到 2048px，云团细节在屏幕上不糊。 */
const FOG_CANVAS = 2048;
const START = new THREE.Vector3(0, 0, 34);
/** 可行走矩形表 [x1, x2, z1, z2]：主路走廊 + 各空地，其余区域是密林边界。所有连接口 ≥4 格宽。 */
const WALKABLE: readonly [number, number, number, number][] = [
  [-38, 38, -4, 4], // 东西主路
  [-4, 4, -38, 38], // 南北主路
  [-12, 12, -12, 12], // 中央广场
  [-10, 10, 20, 38], // 出生空地（南）
  [-12, 12, -38, -10], // 首领门前（北）
  [-24, -8, -2, 14], // 西巢穴空地
  [8, 24, -2, 14], // 东巢穴空地
  [-30, -12, 10, 30], // 西南密林空地（木）
  [12, 30, 10, 28], // 东南空地
  [-30, -12, -30, -8], // 西北空地
  [12, 30, -30, -8], // 东北采石场（石）
  [-16, -8, 2, 16], // 西南连接路
  [8, 16, 2, 16], // 东南连接路
  [-16, -8, -16, -2], // 西北连接路
  [8, 16, -16, -2], // 东北连接路
];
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
  new THREE.Vector3(-15, 0, 6),
  new THREE.Vector3(15, 0, 6),
  new THREE.Vector3(0, 0, -4),
];

interface PartyMember {
  readonly kind: 'member';
  readonly def: CharacterDef;
  readonly mesh: THREE.Group;
  readonly followOffset: THREE.Vector3;
  /** 四肢动画枢轴（走路摆动用） */
  readonly armLeft: THREE.Object3D;
  readonly armRight: THREE.Object3D;
  readonly legLeft: THREE.Object3D;
  readonly legRight: THREE.Object3D;
  /** 躯干（呼吸/前倾用，不随朝向旋转） */
  readonly torso: THREE.Object3D;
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
  /** 步态相位与上一帧位置（判定移动状态 / 朝向） */
  walkPhase: number;
  lastX: number;
  lastZ: number;
}

interface ResourceNode {
  readonly kind: 'wood' | 'stone';
  readonly group: THREE.Group;
  charges: number;
  gatherTimer: number;
  respawn: number;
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
  bobPhase: number;
  /** 出生点，巡逻围绕它进行，脱战后走回这里 */
  readonly home: THREE.Vector3;
  patrolTarget: THREE.Vector3 | null;
  patrolTimer: number;
  /** 头顶悬浮血条（面向相机的 Sprite，不随怪物缩放） */
  readonly barGroup: THREE.Group;
  readonly barFill: THREE.Sprite;
  readonly barFillMaterial: THREE.SpriteMaterial;
  /** 动画部件引用（模板内 name 标记，克隆后按名取回） */
  readonly parts: {
    body?: THREE.Object3D;
    armL?: THREE.Object3D;
    armR?: THREE.Object3D;
    legL?: THREE.Object3D;
    legR?: THREE.Object3D;
    orbit?: THREE.Object3D;
    /** 法杖顶端的水晶：出手前按剩余冷却缩放，起到蓄力预告的作用 */
    orb?: THREE.Object3D;
  };
  walkPhase: number;
  lastX: number;
  lastZ: number;
  /** 首领砸地攻击动画计时器（>0 时双臂高举砸下） */
  slamTimer: number;
  /** 出手前的抬手程度 0–1（冷却尾声抬臂，出手瞬间归零，纯表现不参与判定） */
  windUp: number;
  /** 是否露过面：首领一旦被看到就一直可见，走远也不凭空消失 */
  seen: boolean;
}

interface Nest {
  readonly index: number;
  readonly position: THREE.Vector3;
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
  readonly color: number;
  life: number;
  trailTimer: number;
}

interface Effect {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  life: number;
  readonly maxLife: number;
  readonly base: number;
  readonly growth: number;
  readonly spin: number;
  /** 垂直速度：正数上浮、负数下落（陨石、治疗光球等）。 */
  readonly vy?: number;
  /** true 时不再做缩放动画（长条光束等固定形状的特效）。 */
  readonly fixed?: boolean;
}

interface Spark {
  readonly mesh: THREE.Mesh;
  readonly velocity: THREE.Vector3;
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
  private readonly resourceNodes: ResourceNode[] = [];
  /** 实际挡路的物体（树、岩石、建筑）：碰撞只看它们，不看不可见的区域边界。 */
  private readonly colliders: { x: number; z: number; r: number }[] = [];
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
  private readonly resourceText = el('div', 'gt-line gt-resource');
  private readonly statusText = el('div', 'gt-line gt-status');
  private readonly bossWrap = el('div', 'gt-boss');
  private readonly bossFill = el('i', 'gt-boss-fill');
  private readonly bossText = el('span', 'gt-boss-text');
  private readonly controlsRoot = el('div', 'gt-controls');
  private readonly skillButton = el('button', 'gt-btn', '技能');
  private readonly switchButton = el('button', 'gt-btn gt-btn-alt', '切换');
  private readonly muteButton = el('button', 'gt-btn gt-mute', '♪');
  /** 音效：成品音频由 Earshot 生成，运行时不依赖工具链 */
  private readonly sfx = new Sfx(() => this.syncMuteButton());
  private readonly stickRoot = el('div', 'gt-stick');
  private readonly stickBase = el('div', 'gt-stick-base');
  private readonly stickKnob = el('div', 'gt-stick-knob');
  private stickVec: { x: number; y: number } | null = null;
  private stickPointerId: number | null = null;
  private readonly coarsePointer =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  private gateBarrier: THREE.Mesh | null = null;
  /** 探索迷雾：云团纹理铺在大地图上，走到哪里雾散到哪里，已探明区域永久保持。 */
  private fogCanvas: HTMLCanvasElement | null = null;
  private fogTexture: THREE.CanvasTexture | null = null;
  private fogPlane: THREE.Mesh | null = null;
  private fogTimer = 0;
  private cloudCanvas: HTMLCanvasElement | null = null;
  private fogPoints: { x: number; y: number; r: number; a: number }[] = [];
  private puffMask: HTMLCanvasElement | null = null;
  private readonly tmp = new THREE.Vector3();
  /** 特效配色的临时色槽，避免每次出手都 new 一个 Color。 */
  private readonly tmpColor = new THREE.Color();
  private readonly effectGeometry = new THREE.SphereGeometry(1, 12, 8);
  /** 地面魔法阵：扁平圆环。 */
  private readonly ringGeometry = new THREE.TorusGeometry(1, 0.07, 6, 28);
  /** 贴地光晕：径向渐变平面。 */
  private readonly glowPlaneGeometry = new THREE.PlaneGeometry(2, 2);
  /** 斩击痕 / 光束：细长条。 */
  private readonly slashGeometry = new THREE.BoxGeometry(1, 0.06, 0.16);
  /** 冰晶碎片：小锥体。 */
  private readonly shardGeometry = new THREE.ConeGeometry(0.16, 0.55, 5);
  private readonly effectMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly sparkGeometry = new THREE.SphereGeometry(0.09, 6, 4);
  private readonly sparks: Spark[] = [];
  private readonly barBackgroundMaterial = new THREE.SpriteMaterial({
    color: 0x101418,
    opacity: 0.78,
    transparent: true,
  });
  private readonly projectileGeometry = new THREE.SphereGeometry(0.14, 8, 6);
  private readonly projectileMaterialCache = new Map<number, THREE.MeshBasicMaterial>();
  private readonly projectileGlowCache = new Map<number, THREE.SpriteMaterial>();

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
  private time = 0;
  private moving = false;
  private readonly visited = new Set<string>();
  private lastCell = '';

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.progress = loadProgress();

    // 仅开发环境暴露调试句柄（无头试玩/截图脚本用），生产构建会被剔除
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__gt = this;
    }

    this.scene.background = new THREE.Color(0x10261c);
    this.scene.fog = new THREE.Fog(0x10261c, 30, 80);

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
    // normalBias 消除阴影痤疮：手机 GPU 上薄几何体的影纹会随视角抖动发闪
    sun.shadow.normalBias = 0.02;
    this.scene.add(hemi, sun, sun.target);
    this.disposables.push(
      this.effectGeometry,
      this.slashGeometry,
      this.shardGeometry,
      this.sparkGeometry,
      this.barBackgroundMaterial,
      this.projectileGeometry,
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
    this.spawnAllNestEnemies();
    this.resetParty();
    // 队伍归位后再重置迷雾，保证初始照亮圈套在出生点上
    this.resetFog();
    // 音效只能在用户点「开始」之后启动：先预加载，再开环境音
    this.sfx.warm();
    this.sfx.startAmbient();
    this.bossWrap.hidden = true;
    this.setControlsVisible(true);
    this.markCell();
    const zone = ZONES[this.runZone] ?? ZONES[0];
    this.setStatus(`${zone.name}：清掉 3 个腐化巢穴，打开区域首领门`, 3);
    this.updateHud();
  }

  update(dt: number): void {
    this.time += dt;
    if (this.ended) {
      this.tickEnd(dt);
      return;
    }

    this.handleInput();
    if (this.active) this.moveActive(dt);
    this.updateParty(dt);
    this.updateEnemies(dt);
    this.updateResources(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateNestVisuals(dt);
    this.updateFog(dt);
    this.updateCamera(dt);
    this.markCell();

    this.hudTimer += dt;
    // TEMP DEBUG
    (window as unknown as Record<string, unknown>).__gtDbg = {
      x: Math.round(this.active?.mesh.position.x ?? 0),
      z: Math.round(this.active?.mesh.position.z ?? 0),
      nests: this.nests.map((nest) => ({
        x: Math.round(nest.position.x),
        z: Math.round(nest.position.z),
        alive: nest.enemiesAlive,
        cleared: nest.cleared,
      })),
      enemies: this.enemies.filter((enemy) => enemy.alive).length,
      near: this.colliders
        .filter((collider) => {
          const dx = collider.x - (this.active?.mesh.position.x ?? 0);
          const dz = collider.z - (this.active?.mesh.position.z ?? 0);
          return Math.hypot(dx, dz) < 4;
        })
        .map((collider) => [Math.round(collider.x), Math.round(collider.z), collider.r]),
      nearest: this.enemies
        .filter((enemy) => enemy.alive)
        .reduce((best, enemy) => {
          const distance = enemy.mesh.position.distanceTo(this.active?.mesh.position ?? START);
          return distance < best ? Math.round(distance) : best;
        }, 999),
    };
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
    this.setControlsVisible(false);
    this.sfx.pauseAmbient();
  }

  onResume(): void {
    this.sfx.resumeAmbient();
    if (!this.ended) this.setControlsVisible(true);
  }

  onEnd(): void {
    this.setControlsVisible(false);
    this.sfx.pauseAmbient();
  }

  dispose(): void {
    this.sfx.dispose();
    this.offResize();
    this.hudRoot.remove();
    this.controlsRoot.remove();
    this.stickRoot.remove();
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
      this.resourceText,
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
    this.muteButton.type = 'button';
    this.skillButton.addEventListener('click', () => this.useSkill());
    this.switchButton.addEventListener('click', () => this.switchToNext());
    this.muteButton.addEventListener('click', () => this.sfx.toggleMuted());
    this.syncMuteButton();
    this.controlsRoot.append(this.skillButton, this.switchButton, this.muteButton);

    // 虚拟摇杆：触屏设备左下角，控制移动
    this.stickBase.append(this.stickKnob);
    this.stickRoot.append(this.stickBase);
    this.stickBase.addEventListener('pointerdown', (event) => {
      if (this.stickPointerId !== null) return;
      this.stickPointerId = event.pointerId;
      try {
        this.stickBase.setPointerCapture(event.pointerId);
      } catch {
        // 合成事件或指针已释放时捕获会失败，忽略即可
      }
      this.updateStick(event);
    });
    this.stickBase.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.stickPointerId) return;
      this.updateStick(event);
    });
    const releaseStick = (event: PointerEvent) => {
      if (event.pointerId !== this.stickPointerId) return;
      this.stickPointerId = null;
      this.stickVec = null;
      this.stickKnob.style.transform = 'translate(0, 0)';
    };
    this.stickBase.addEventListener('pointerup', releaseStick);
    this.stickBase.addEventListener('pointercancel', releaseStick);
    this.stickRoot.hidden = true;

    this.setControlsVisible(false);
    (this.ctx.canvas.parentElement ?? document.body).append(this.controlsRoot, this.stickRoot);
  }

  private updateStick(event: PointerEvent): void {
    const rect = this.stickBase.getBoundingClientRect();
    const radius = rect.width / 2;
    let dx = event.clientX - (rect.left + radius);
    let dy = event.clientY - (rect.top + radius);
    const distance = Math.hypot(dx, dy);
    const max = radius - 6;
    if (distance > max) {
      dx = (dx / distance) * max;
      dy = (dy / distance) * max;
    }
    this.stickVec = { x: dx / max, y: dy / max };
    this.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  private setControlsVisible(visible: boolean): void {
    this.controlsRoot.hidden = !visible;
    this.stickRoot.hidden = !visible || !this.coarsePointer;
  }

  /** 静音按钮：开/关只改样式，文案供给读屏 */
  private syncMuteButton(): void {
    const muted = this.sfx.isMuted;
    this.muteButton.classList.toggle('gt-mute-off', muted);
    this.muteButton.setAttribute('aria-label', muted ? '开启音效' : '关闭音效');
  }

  /** 离玩家越远的技能声越小，避免远处巢穴的混战盖过眼前的战斗 */
  private playAt(name: SfxName, position: THREE.Vector3, volume = 1): void {
    const origin = this.active?.mesh.position ?? START;
    const falloff = Math.max(0.28, 1 - position.distanceTo(origin) / 30);
    this.sfx.play(name, volume * falloff);
  }

  private buildZone(zoneIndex: number): void {
    for (const item of this.zoneDisposables) item.dispose();
    this.zoneDisposables.length = 0;
    this.zoneGroup.clear();
    this.nests = [];
    this.colliders.length = 0;
    this.gateBarrier = null;

    const zone = ZONES[zoneIndex] ?? ZONES[0];
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(zone.fog);
    this.scene.fog = new THREE.Fog(zone.fog, 30, 80);
    this.buildArena(zone, zoneIndex);
    this.buildNests(zone);
  }

  private buildArena(zone: ZoneDef, zoneIndex: number): void {
    const groundGeometry = new THREE.PlaneGeometry(FOG_HALF * 2, FOG_HALF * 2);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: zone.ground, roughness: 0.96 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.zoneDisposables.push(groundGeometry, groundMaterial);
    this.zoneGroup.add(ground);

    // 真实感道路：整幅路径贴图（软边 + 碎石噪点 + 踩踏磨损）+ 路缘散落石子
    this.buildRoads(zone);

    // 墓碑 / 石碑：各空地散布
    const stones: [number, number, number][] = [
      [-18, -16, 0.15],
      [-15.5, -13.5, -0.25],
      [-12.5, -17, 0.35],
      [13, -14, -0.2],
      [16, -12, 0.3],
      [19, -17, -0.1],
      [-18, 18, 0.1],
      [-15, 22, -0.35],
      [14, 17, 0.2],
      [17, 22, -0.25],
      [6, 32, 0.4],
      [-6, 31, -0.3],
      [-27, 2, 0.2],
      [27, 2, -0.3],
      [-21, 14, 0.35],
      [21, 14, -0.15],
    ];
    if (zoneIndex === 0 || zoneIndex === 3) {
      for (const [x, z, rot] of stones) {
        this.addBox(0.72, 1.2, 0.26, zone.prop, x, 0.6, z, rot);
        this.colliders.push({ x, z, r: 0.32 });
      }
    }

    // 不规则边界：不可行走区域铺满密林 / 岩石 / 尖刺，替代旧方形栅栏
    this.buildBoundaryForest(zone, zoneIndex);

    // 空地内部的树 / 岩，让大空地不空旷
    if (zoneIndex === 0 || zoneIndex === 1) {
      for (const [x, z] of [
        [-26, 14], [26, 26], [-26, 28], [26, 20], [-20, -28], [20, -28], [-28, -24],
      ] as const) {
        this.addTree(x, z, zoneIndex === 1);
      }
      for (const [x, z] of [[-24, 22], [22, 26], [-22, -20], [24, -20]] as const) {
        this.addRock(x, 0.7, z, zone.prop);
      }
    } else if (zoneIndex === 2) {
      for (const [x, z] of [
        [-26, 16], [24, 20], [-22, -22], [26, -18], [-18, 26], [18, 24],
      ] as const) {
        this.addRock(x, 0.9 + ((x + z) % 3) * 0.2, z, zone.prop);
      }
      for (const [x, z] of [[-24, 24], [22, 22], [-26, -26], [20, -26]] as const) {
        this.addSpike(x, z, zone.accent, 1.2 + ((x + z) % 2) * 0.5);
      }
    } else if (zoneIndex === 3) {
      for (const [x, z] of [
        [-26, 18], [24, 18], [-20, -24], [22, -22], [-16, 26], [16, 26],
      ] as const) {
        this.addSpike(x, z, 0xcfe9f5, 1.4 + ((x + z) % 2) * 0.6);
      }
      for (const [x, z] of [[-26, 24], [26, 24], [-26, -18], [24, -26]] as const) {
        this.addRock(x, 0.7, z, 0xa9cfe0);
      }
    } else {
      for (const [x, z] of [
        [-24, 16], [22, 18], [-22, -20], [24, -24], [-26, 26], [18, 26],
      ] as const) {
        this.addRock(x, 0.8, z, 0x2f1a1a);
        this.addSpike(x + 1.4, z + 0.9, zone.accent, 0.7);
      }
    }

    // 出生点路标：两块立石
    this.addRock(-1.4, 0.5, 32.5, 0x9aa3a8);
    this.addRock(1.4, 0.5, 32.5, 0x9aa3a8);

    // 区域标志性建筑
    if (zoneIndex === 0 || zoneIndex === 1) {
      this.addBox(4, 2.6, 4, 0x7d5b4a, -19, 1.3, -18);
      this.addBox(2.6, 3.4, 2.6, 0xd9cfc2, -19, 4.3, -18);
      this.addCone(2.1, 1.8, 0xb84a3a, -19, 6.9, -18);
      if (zoneIndex === 1) {
        this.addBox(1.6, 0.5, 1.6, 0x4a3222, 16, 0.25, 18, 0.4);
        this.addCone(0.5, 1.1, 0xe08040, 16, 1, 18);
      }
    } else if (zoneIndex === 2) {
      this.addBox(2.4, 4.4, 2.4, zone.prop, -19, 2.2, -18, 0.2);
      this.addBox(1.8, 2.8, 1.8, zone.prop, 18, 1.4, 16, -0.3);
      this.addBox(1.5, 2.2, 1.5, zone.prop, -4, 1.1, -14, 0.5);
    } else if (zoneIndex === 3) {
      this.addBox(3.2, 0.8, 3.2, 0x9bb7c4, 0, 0.4, -16);
      this.addBox(1.6, 2.4, 1.6, zone.prop, 0, 1.6, -16);
      this.addCone(1.1, 1.8, 0xd8f4ff, 0, 3.4, -16);
    } else {
      this.addBox(2.6, 3.2, 2.6, 0x3f2525, -19, 1.6, -18, 0.15);
      this.addCone(1.7, 1.6, zone.accent, -19, 4.6, -18);
      this.addBox(1.4, 2.2, 1.4, 0x4a2828, 18, 1.1, 16, -0.4);
    }

    // 建筑本体加入碰撞体：绕着走而不是穿模
    if (zoneIndex === 0 || zoneIndex === 1) {
      this.colliders.push({ x: -19, z: -18, r: 2.6 });
      if (zoneIndex === 1) this.colliders.push({ x: 16, z: 18, r: 1.1 });
    } else if (zoneIndex === 2) {
      this.colliders.push(
        { x: -19, z: -18, r: 1.7 },
        { x: 18, z: 16, r: 1.3 },
        { x: -4, z: -14, r: 1.1 },
      );
    } else if (zoneIndex === 3) {
      this.colliders.push({ x: 0, z: -16, r: 1.9 });
    } else {
      this.colliders.push({ x: -19, z: -18, r: 1.9 }, { x: 18, z: 16, r: 1.1 });
    }

    // 首领大门北移到地图尽头：石柱 + 封印闸门
    this.addBox(0.8, 2.8, 0.8, 0x6a4a3a, -4.4, 1.4, -35.7);
    this.addBox(0.8, 2.8, 0.8, 0x6a4a3a, 4.4, 1.4, -35.7);
    this.colliders.push({ x: -4.4, z: -35.7, r: 0.6 }, { x: 4.4, z: -35.7, r: 0.6 });
    this.gateBarrier = this.addBox(7.6, 2.3, 0.34, zoneIndex === 4 ? 0xb33939 : 0x8f3544, 0, 1.15, -35.7);

    this.buildResourceNodes(zone);
    this.buildRefinements(zone, zoneIndex);
    this.buildFogOfWar();
  }

  /** 边界密林：铺满不可行走区域，形成不规则的探索边界（确定性散布）。 */
  private buildBoundaryForest(zone: ZoneDef, zoneIndex: number): void {
    const random = this.seededRandom(zoneIndex * 977 + 41);
    const trunkGeometry = new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 });
    const foliageGeometry = new THREE.ConeGeometry(0.85, 1.5, 7);
    const foliageTopGeometry = new THREE.ConeGeometry(0.6, 1.1, 7);
    const foliageMaterial = new THREE.MeshStandardMaterial({ color: 0x2f6a44, roughness: 0.85 });
    const deadMaterial = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.9 });
    const rockGeometry = new THREE.DodecahedronGeometry(0.85, 0);
    const rockMaterial = new THREE.MeshStandardMaterial({ color: zone.prop, roughness: 0.95 });
    const spikeGeometry = new THREE.ConeGeometry(0.4, 1.3, 6);
    const spikeMaterial = new THREE.MeshStandardMaterial({
      color: zone.accent,
      emissive: zone.accent,
      emissiveIntensity: 0.22,
      roughness: 0.5,
    });

    for (let x = -MAP_HALF + 2; x <= MAP_HALF - 2; x += 4.6) {
      for (let z = -MAP_HALF + 2; z <= MAP_HALF - 2; z += 4.6) {
        const px = x + (random() - 0.5) * 3;
        const pz = z + (random() - 0.5) * 3;
        if (this.insideWalkable(px, pz)) continue;
        if (random() < 0.26) continue;
        const kind = random();
        if (zoneIndex === 2 || zoneIndex === 4) {
          const mesh = kind < 0.55
            ? new THREE.Mesh(rockGeometry, rockMaterial)
            : new THREE.Mesh(spikeGeometry, spikeMaterial);
          if (kind < 0.55) {
            mesh.position.set(px, 0.7, pz);
            mesh.rotation.set(0.3, px * 0.17, 0.1);
            this.colliders.push({ x: px, z: pz, r: 0.75 });
          } else {
            mesh.position.set(px, 0.65, pz);
            this.colliders.push({ x: px, z: pz, r: 0.4 });
          }
          this.zoneGroup.add(mesh);
        } else {
          const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
          trunk.position.set(px, 0.7, pz);
          this.zoneGroup.add(trunk);
          this.colliders.push({ x: px, z: pz, r: 0.55 });
          const alive = zoneIndex !== 1 && kind > 0.35;
          const foliage = new THREE.Mesh(foliageGeometry, alive ? foliageMaterial : deadMaterial);
          foliage.position.set(px, 1.9, pz);
          this.zoneGroup.add(foliage);
          if (alive) {
            const top = new THREE.Mesh(foliageTopGeometry, foliageMaterial);
            top.position.set(px, 2.6, pz);
            this.zoneGroup.add(top);
          }
        }
      }
    }
    this.zoneDisposables.push(
      trunkGeometry, trunkMaterial, foliageGeometry, foliageTopGeometry,
      foliageMaterial, deadMaterial, rockGeometry, rockMaterial, spikeGeometry, spikeMaterial,
    );
  }

  /** 简单线性同余伪随机：同区域每次进入布局一致。 */
  private seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0xffffffff;
    };
  }

  /** 可采集资源：木头堆与石块堆，靠近自动采集，耗尽后一段时间刷新。 */
  private buildResourceNodes(zone: ZoneDef): void {
    this.resourceNodes.length = 0;
    const woodSpots: [number, number][] = [
      [-24, 18],
      [-18, 26],
      [-28, 26],
      [-14, 10],
      [18, 20],
      [24, 14],
    ];
    const stoneSpots: [number, number][] = [
      [20, -22],
      [26, -16],
      [16, -28],
      [-24, -20],
      [-18, -26],
      [22, 20],
    ];
    for (const [x, z] of woodSpots) this.addWoodNode(x, z, zone);
    for (const [x, z] of stoneSpots) this.addStoneNode(x, z, zone);
  }

  /** 场景精致化：路灯、灌木、花草、水井、木箱、熔岩裂缝等细节。 */
  private buildRefinements(zone: ZoneDef, zoneIndex: number): void {
    // 主路旁的路灯：南北主路 + 东西主路各一排
    for (const [x, z] of [
      [2.9, 14],
      [2.9, 24],
      [-2.9, 8],
      [-2.9, -14],
      [-2.9, -24],
      [14, 2.9],
      [24, -2.9],
      [-14, -2.9],
      [-24, 2.9],
    ] as const) {
      this.addLamp(x, z, zone.accent);
    }

    // 灌木与花草点缀空地
    for (const [x, z] of [
      [-10, 11],
      [7, 9],
      [12, -4],
      [-13, 2],
      [4, -10],
      [-6, -9],
      [18, 16],
      [-18, -16],
      [-26, 20],
      [20, 24],
    ] as const) {
      this.addBush(x, z);
    }
    const flowerColors = [0xf2b6c6, 0xf2e2a0, 0xb6d9f2];
    for (const [x, z, color] of [
      [-12, 4, 0],
      [9, 14, 1],
      [-16, 10, 2],
      [14, 8, 0],
      [-12, -12, 1],
      [6, -8, 2],
      [-27, 0, 0],
      [27, 0, 1],
      [2, 30, 2],
      [-2, -30, 0],
    ] as const) {
      this.addFlowers(x, z, flowerColors[color]);
    }

    if (zoneIndex === 0) {
      // 墓园：石十字架 + 水井
      this.addCross(-18, -14);
      this.addCross(-15, -11);
      this.addCross(14, 15);
      this.addWell(16, 18);
    } else if (zoneIndex === 1) {
      // 营地：木箱与木桶
      this.addCrate(16.1, 18.6, 0.3);
      this.addCrate(17.9, 19.3, -0.2);
      this.addBarrel(15.2, 20.8);
    } else if (zoneIndex === 2) {
      // 峡谷：石拱门（首领门前）
      this.addBox(0.9, 3.6, 0.9, zone.prop, -2.4, 1.8, -16.5);
      this.addBox(0.9, 3.6, 0.9, zone.prop, 2.4, 1.8, -16.5);
      this.colliders.push({ x: -2.4, z: -16.5, r: 0.55 }, { x: 2.4, z: -16.5, r: 0.55 });
      this.addBox(5.6, 0.8, 1.1, zone.prop, 0, 3.9, -16.5);
    } else if (zoneIndex === 3) {
      // 祭坛：冰砖矮墙
      for (const [x, z] of [
        [-8, 8],
        [-6.6, 8.3],
        [8, -10],
        [9.3, -10.3],
        [-12, -12],
      ] as const) {
        this.addBox(1.4, 0.7, 0.7, 0xa9cfe0, x, 0.35, z, 0.2);
      }
    } else {
      // 堡垒：地面熔岩裂缝
      for (const [x, z, w] of [
        [-8, 4, 3.2],
        [10, -6, 4.1],
        [-12, -6, 2.6],
        [3, 16, 3.4],
        [16, 16, 2.8],
      ] as const) {
        this.addBox(w, 0.05, 0.5, zone.accent, x, 0.045, z, x * 0.3);
      }
    }
  }

  private addLamp(x: number, z: number, accent: number): void {
    const postGeometry = new THREE.CylinderGeometry(0.06, 0.11, 2.0, 6);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x6a4d32, roughness: 0.8 });
    const post = new THREE.Mesh(postGeometry, postMaterial);
    post.position.set(x, 1.0, z);
    post.castShadow = true;
    this.zoneGroup.add(post);

    // 顶端弧形托爪 + 悬浮发光水晶：俯视看是一颗亮魔法灯，不再是黑棍
    const clawGeometry = new THREE.TorusGeometry(0.16, 0.035, 5, 10, Math.PI * 1.4);
    const clawMaterial = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.7, metalness: 0.25 });
    const claw = new THREE.Mesh(clawGeometry, clawMaterial);
    claw.position.set(x, 2.08, z);
    claw.rotation.x = Math.PI / 2;
    claw.rotation.z = Math.PI * 0.3;
    this.zoneGroup.add(claw);

    const crystalGeometry = new THREE.OctahedronGeometry(0.22, 0);
    const crystalMaterial = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    const crystal = new THREE.Mesh(crystalGeometry, crystalMaterial);
    crystal.position.set(x, 2.36, z);
    crystal.rotation.y = 0.6;
    this.zoneGroup.add(crystal);

    // 水晶光晕（Sprite 永远面向相机，俯视也可见）+ 地面光池
    const glowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: accent,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMaterial);
    glow.scale.setScalar(2.0);
    glow.position.set(x, 2.36, z);
    this.zoneGroup.add(glow);

    const poolMaterial = new THREE.MeshBasicMaterial({
      map: this.getGlowTexture(),
      color: accent,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), poolMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.09, z);
    pool.renderOrder = 2;
    this.zoneGroup.add(pool);

    this.zoneDisposables.push(
      postGeometry, postMaterial, clawGeometry, clawMaterial, crystalGeometry, crystalMaterial,
      glowMaterial, pool.geometry, poolMaterial,
    );
  }

  /** 径向光晕贴图：灯泡/特效光斑共用，懒加载缓存。 */
  private glowTexture: THREE.CanvasTexture | null = null;
  private getGlowTexture(): THREE.CanvasTexture {
    if (this.glowTexture) return this.glowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(0.35, 'rgba(255,255,255,0.5)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    this.glowTexture = new THREE.CanvasTexture(canvas);
    this.glowTexture.colorSpace = THREE.SRGBColorSpace;
    return this.glowTexture;
  }

  private addBush(x: number, z: number): void {
    const geometry = new THREE.SphereGeometry(0.4, 8, 6);
    const material = new THREE.MeshStandardMaterial({ color: 0x3d7a4e, roughness: 0.9 });
    const a = new THREE.Mesh(geometry, material);
    a.position.set(x, 0.3, z);
    a.castShadow = true;
    this.zoneGroup.add(a);
    const b = new THREE.Mesh(geometry, material);
    b.position.set(x + 0.45, 0.24, z + 0.2);
    b.scale.setScalar(0.7);
    this.zoneGroup.add(b);
    const c = new THREE.Mesh(geometry, material);
    c.position.set(x - 0.35, 0.22, z + 0.3);
    c.scale.setScalar(0.6);
    this.zoneGroup.add(c);
    this.zoneDisposables.push(geometry, material);
  }

  private addFlowers(x: number, z: number, color: number): void {
    const stemGeometry = new THREE.ConeGeometry(0.06, 0.3, 4);
    const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x4f8a56, roughness: 0.9 });
    const petalMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.7, emissive: color, emissiveIntensity: 0.15 });
    for (const [dx, dz] of [
      [0, 0],
      [0.5, 0.3],
      [-0.4, 0.4],
      [0.2, -0.4],
    ] as const) {
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.set(x + dx, 0.15, z + dz);
      this.zoneGroup.add(stem);
      const petal = new THREE.Mesh(stemGeometry, petalMaterial);
      petal.scale.setScalar(0.55);
      petal.position.set(x + dx, 0.34, z + dz);
      this.zoneGroup.add(petal);
    }
    this.zoneDisposables.push(stemGeometry, stemMaterial, petalMaterial);
  }

  private addCross(x: number, z: number): void {
    const geometry = new THREE.BoxGeometry(0.22, 1.5, 0.2);
    const material = new THREE.MeshStandardMaterial({ color: 0xa9b2b6, roughness: 0.85 });
    const vertical = new THREE.Mesh(geometry, material);
    vertical.position.set(x, 0.75, z);
    vertical.castShadow = true;
    this.zoneGroup.add(vertical);
    const horizontalGeometry = new THREE.BoxGeometry(0.7, 0.22, 0.2);
    const horizontal = new THREE.Mesh(horizontalGeometry, material);
    horizontal.position.set(x, 1.15, z);
    this.zoneGroup.add(horizontal);
    this.zoneDisposables.push(geometry, material, horizontalGeometry);
  }

  private addWell(x: number, z: number): void {
    this.colliders.push({ x, z, r: 1.0 });
    const wallGeometry = new THREE.CylinderGeometry(0.8, 0.9, 0.7, 10);
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x8d8d84, roughness: 0.9 });
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.position.set(x, 0.35, z);
    wall.castShadow = true;
    this.zoneGroup.add(wall);
    const roofGeometry = new THREE.ConeGeometry(1, 0.6, 8);
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x7d5b4a, roughness: 0.85 });
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(x, 1.7, z);
    this.zoneGroup.add(roof);
    const postGeometry = new THREE.BoxGeometry(0.1, 1.1, 0.1);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 });
    const postA = new THREE.Mesh(postGeometry, postMaterial);
    postA.position.set(x - 0.7, 1.1, z);
    this.zoneGroup.add(postA);
    const postB = postA.clone();
    postB.position.x = x + 0.7;
    this.zoneGroup.add(postB);
    this.zoneDisposables.push(wallGeometry, wallMaterial, roofGeometry, roofMaterial, postGeometry, postMaterial);
  }

  private addCrate(x: number, z: number, rotation: number): void {
    const geometry = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    const material = new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 0.9 });
    const crate = new THREE.Mesh(geometry, material);
    crate.position.set(x, 0.4, z);
    crate.rotation.y = rotation;
    crate.castShadow = true;
    this.zoneGroup.add(crate);
    this.zoneDisposables.push(geometry, material);
  }

  private addBarrel(x: number, z: number): void {
    const geometry = new THREE.CylinderGeometry(0.38, 0.42, 0.9, 10);
    const material = new THREE.MeshStandardMaterial({ color: 0x6f4f32, roughness: 0.9 });
    const barrel = new THREE.Mesh(geometry, material);
    barrel.position.set(x, 0.45, z);
    barrel.castShadow = true;
    this.zoneGroup.add(barrel);
    this.zoneDisposables.push(geometry, material);
  }

  private addWoodNode(x: number, z: number, zone: ZoneDef): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const logGeometry = new THREE.CylinderGeometry(0.3, 0.3, 1.5, 8);
    const logMaterial = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.9 });
    const logA = new THREE.Mesh(logGeometry, logMaterial);
    logA.rotation.z = Math.PI / 2;
    logA.position.y = 0.3;
    logA.castShadow = true;
    group.add(logA);
    const logB = logA.clone();
    logB.position.y = 0.78;
    logB.rotation.y = 0.4;
    group.add(logB);
    const logC = logA.clone();
    logC.position.set(0.3, 0.55, 0.3);
    group.add(logC);
    const stumpGeometry = new THREE.CylinderGeometry(0.42, 0.5, 0.35, 8);
    const stumpMaterial = new THREE.MeshStandardMaterial({
      color: zone.prop,
      roughness: 0.85,
      emissive: zone.accent,
      emissiveIntensity: 0.12,
    });
    const stump = new THREE.Mesh(stumpGeometry, stumpMaterial);
    stump.position.set(-0.9, 0.18, 0.6);
    group.add(stump);
    this.zoneGroup.add(group);
    this.zoneDisposables.push(logGeometry, logMaterial, stumpGeometry, stumpMaterial);
    this.resourceNodes.push({ kind: 'wood', group, charges: 3, gatherTimer: 0, respawn: 0 });
  }

  private addStoneNode(x: number, z: number, zone: ZoneDef): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const rockGeometry = new THREE.DodecahedronGeometry(0.55, 0);
    const rockMaterial = new THREE.MeshStandardMaterial({
      color: zone.prop,
      roughness: 0.95,
      emissive: zone.accent,
      emissiveIntensity: 0.08,
    });
    const rockA = new THREE.Mesh(rockGeometry, rockMaterial);
    rockA.position.set(0, 0.4, 0);
    rockA.castShadow = true;
    group.add(rockA);
    const rockB = new THREE.Mesh(rockGeometry, rockMaterial);
    rockB.position.set(0.7, 0.3, 0.35);
    rockB.scale.setScalar(0.7);
    rockB.rotation.set(0.5, 0.8, 0.2);
    group.add(rockB);
    const rockC = new THREE.Mesh(rockGeometry, rockMaterial);
    rockC.position.set(-0.6, 0.25, 0.5);
    rockC.scale.setScalar(0.55);
    rockC.rotation.set(-0.3, 1.2, 0.4);
    group.add(rockC);
    this.zoneGroup.add(group);
    this.zoneDisposables.push(rockGeometry, rockMaterial);
    this.resourceNodes.push({ kind: 'stone', group, charges: 3, gatherTimer: 0, respawn: 0 });
  }

  private updateResources(dt: number): void {
    if (!this.active) return;
    let changed = false;
    for (const node of this.resourceNodes) {
      if (node.respawn > 0) {
        node.respawn -= dt;
        if (node.respawn <= 0) {
          node.charges = 3;
          node.gatherTimer = 0;
          node.group.visible = true;
          node.group.scale.setScalar(1);
        }
        continue;
      }

      const distance = node.group.position.distanceTo(this.active.mesh.position);
      if (distance < 2.4 && this.moving) {
        node.gatherTimer += dt;
        // 采集时轻微抖动反馈
        node.group.rotation.y = Math.sin(this.time * 18) * 0.03;
        if (node.gatherTimer >= 0.7) {
          node.gatherTimer = 0;
          node.charges -= 1;
          changed = true;
          if (node.kind === 'wood') this.progress.resources.wood += 1;
          else this.progress.resources.stone += 1;
          this.gainXp(2);
          this.playAt(node.kind === 'wood' ? 'gatherWood' : 'gatherStone', node.group.position, 0.6);
          const label = node.kind === 'wood' ? '木头' : '石块';
          const count = node.kind === 'wood' ? this.progress.resources.wood : this.progress.resources.stone;
          this.setStatus(`采集 ${label} +1（共 ${count}）`, 1.2);
          if (node.charges <= 0) {
            node.respawn = 35;
            node.group.visible = false;
            node.group.rotation.y = 0;
          } else {
            node.group.scale.setScalar(0.62 + 0.38 * (node.charges / 3));
          }
        }
      } else {
        node.gatherTimer = 0;
        node.group.rotation.y = 0;
      }
    }
    if (changed) saveProgress(this.progress);
  }

  /** 松树或枯树。 */
  private addTree(x: number, z: number, dead: boolean): void {
    this.colliders.push({ x, z, r: 0.55 });
    const trunkGeometry = new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.set(x, 0.7, z);
    trunk.castShadow = true;
    this.zoneGroup.add(trunk);
    this.zoneDisposables.push(trunkGeometry, trunkMaterial);

    const foliageColor = dead ? 0x6a5a3a : 0x2f6a44;
    const foliageGeometry = new THREE.ConeGeometry(0.85, 1.5, 7);
    const foliageMaterial = new THREE.MeshStandardMaterial({ color: foliageColor, roughness: 0.85 });
    const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
    foliage.position.set(x, 1.9, z);
    foliage.castShadow = true;
    this.zoneGroup.add(foliage);
    if (!dead) {
      const topGeometry = new THREE.ConeGeometry(0.6, 1.1, 7);
      const top = new THREE.Mesh(topGeometry, foliageMaterial);
      top.position.set(x, 2.6, z);
      this.zoneGroup.add(top);
      this.zoneDisposables.push(topGeometry);
    }
    this.zoneDisposables.push(foliageGeometry, foliageMaterial);
  }

  /** 冰柱 / 熔岩尖刺等锥形装饰。 */
  private addSpike(x: number, z: number, color: number, height: number): void {
    this.colliders.push({ x, z, r: 0.4 });
    const geometry = new THREE.ConeGeometry(0.35, height, 6);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, height / 2, z);
    mesh.rotation.y = x * 0.7;
    mesh.castShadow = true;
    this.zoneGroup.add(mesh);
    this.zoneDisposables.push(geometry, material);
  }

  /** 生成可无缝平铺的云团纹理（一次性）：一朵朵有明暗体积感的积云，而不是均匀灰雾。 */
  private buildCloudTexture(): HTMLCanvasElement {
    if (this.cloudCanvas) return this.cloudCanvas;
    const size = FOG_CANVAS;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.cloudCanvas = canvas;
      return canvas;
    }
    // 雾底：更深的冷灰蓝，让云团的白更突出、更有厚度
    ctx.fillStyle = 'rgba(88, 100, 118, 0.97)';
    ctx.fillRect(0, 0, size, size);

    const random = this.seededRandom(20261209);
    // 一朵朵积云：底影 + 大量小圆密集堆放，形成有颗粒感和体积感的云团
    for (let cluster = 0; cluster < 72; cluster++) {
      const cx = random() * size;
      const cy = random() * size;
      const clusterRadius = 90 + random() * 140;

      // 底部阴影（向右下偏移），营造厚度
      const shadow = ctx.createRadialGradient(
        cx + 18,
        cy + 24,
        0,
        cx + 18,
        cy + 24,
        clusterRadius * 1.05,
      );
      shadow.addColorStop(0, 'rgba(44, 56, 74, 0.6)');
      shadow.addColorStop(1, 'rgba(44, 56, 74, 0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(cx + 18, cy + 24, clusterRadius * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // 云体：大量小圆从中心向外稀疏堆放，边缘自然破碎
      const puffs = 30 + Math.floor(random() * 22);
      for (let puffIndex = 0; puffIndex < puffs; puffIndex++) {
        const angle = random() * Math.PI * 2;
        // 越靠外越稀疏：sqrt 分布让中心密、边缘散
        const distance = Math.sqrt(random()) * clusterRadius;
        const px = cx + Math.cos(angle) * distance;
        const py = cy + Math.sin(angle) * distance * 0.85 - clusterRadius * 0.15;
        const pr = 14 + random() * 32 - (distance / clusterRadius) * 8;
        const brightness = 0.6 + random() * 0.35 - (distance / clusterRadius) * 0.18;
        // 高光偏左上、暗部偏右下：单个鼓包就带立体感
        const puff = ctx.createRadialGradient(px - pr * 0.25, py - pr * 0.3, 0, px, py, pr);
        puff.addColorStop(0, `rgba(255, 255, 255, ${brightness.toFixed(3)})`);
        puff.addColorStop(0.78, `rgba(246, 249, 255, ${(brightness * 0.72).toFixed(3)})`);
        puff.addColorStop(1, 'rgba(238, 244, 254, 0)');
        ctx.fillStyle = puff;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.cloudCanvas = canvas;
    return canvas;
  }

  /** 创建/重置探索迷雾：云团铺满全图，出生点周围先散开一块。每局重开时重新覆盖。 */
  private buildFogOfWar(): void {
    if (!this.fogPlane) {
      const canvas = document.createElement('canvas');
      canvas.width = FOG_CANVAS;
      canvas.height = FOG_CANVAS;
      this.fogCanvas = canvas;
      this.fogTexture = new THREE.CanvasTexture(canvas);
      this.fogTexture.generateMipmaps = false;
      this.fogTexture.minFilter = THREE.LinearFilter;
      const geometry = new THREE.PlaneGeometry(FOG_HALF * 2, FOG_HALF * 2);
      const material = new THREE.MeshBasicMaterial({
        map: this.fogTexture,
        transparent: true,
        depthWrite: false,
      });
      this.fogPlane = new THREE.Mesh(geometry, material);
      this.fogPlane.rotation.x = -Math.PI / 2;
      this.fogPlane.position.y = FOG_PLANE_Y;
      // 迷雾必须最后绘制：道路层/光池/光晕都在它下方，固定 renderOrder
      // 避免与同组透明物按距离排序翻转，导致手机上灯光忽明忽暗地闪
      this.fogPlane.renderOrder = 10;
      this.scene.add(this.fogPlane);
      this.disposables.push(geometry, material, this.fogTexture);
    }
    this.buildCloudTexture();
    this.resetFog();
  }

  /** 重置迷雾：清空探索痕迹，固定以出生点为中心散开（不读 active，避免用上一局位置）。 */
  private resetFog(): void {
    this.fogPoints.length = 0;
    this.addExploredPoint(START.x + FOG_PARALLAX_X, START.z + FOG_PARALLAX_Z);
    this.redrawFog();
  }

  /** 生成一张"云朵形状"擦除蒙版（一次性）：多瓣云团轮廓，用于让散开边界呈云絮状。 */
  private buildPuffMask(): HTMLCanvasElement {
    if (this.puffMask) return this.puffMask;
    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.puffMask = canvas;
      return canvas;
    }
    const center = size / 2;
    const random = this.seededRandom(7717);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(center, center, size * 0.28, 0, Math.PI * 2);
    ctx.fill();
    // 环绕花瓣：让擦除轮廓像一朵散开的云，而不是正圆
    for (let index = 0; index < 11; index++) {
      const angle = (index / 11) * Math.PI * 2 + random() * 0.3;
      const distance = size * (0.16 + random() * 0.12);
      const lobeRadius = size * (0.14 + random() * 0.12);
      const lx = center + Math.cos(angle) * distance;
      const ly = center + Math.sin(angle) * distance;
      const gradient = ctx.createRadialGradient(lx, ly, lobeRadius * 0.82, lx, ly, lobeRadius);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(lx, ly, lobeRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    this.puffMask = canvas;
    return canvas;
  }

  /** 记录一个已探明点（画布坐标），近距离去重，超量时抽稀旧点。返回是否新增。 */
  private addExploredPoint(wx: number, wz: number): boolean {
    const px = ((wx + FOG_HALF) / (FOG_HALF * 2)) * FOG_CANVAS;
    // 画布 y 轴与纹理 v 轴相反，需要翻转才能对齐世界 z
    const py = ((wz + FOG_HALF) / (FOG_HALF * 2)) * FOG_CANVAS;
    const last = this.fogPoints[this.fogPoints.length - 1];
    if (last && Math.hypot(last.x - px, last.y - py) < 3.5) return false;
    this.fogPoints.push({
      x: px,
      y: py,
      r: 0.9 + Math.random() * 0.24,
      a: Math.random() * Math.PI * 2,
    });
    if (this.fogPoints.length > 220) {
      this.fogPoints = this.fogPoints.filter((_, index) => index % 2 === 0);
    }
    return true;
  }

  /** 整幅重绘：铺一次云团底图（静止），再按云形擦除已探明区域。 */
  /**
   * 这个世界坐标上方的云是否已经被吹开（= 玩家来过这一带）。
   * 迷雾是按 fogPoints 擦出来的，所以判定和擦除用同一套坐标换算，
   * 比「离玩家多少距离」更贴近玩家看到的画面。
   */
  private isExplored(wx: number, wz: number): boolean {
    if (this.fogPoints.length === 0) return false;
    const px = ((wx + FOG_PARALLAX_X + FOG_HALF) / (FOG_HALF * 2)) * FOG_CANVAS;
    const py = ((wz + FOG_PARALLAX_Z + FOG_HALF) / (FOG_HALF * 2)) * FOG_CANVAS;
    const radius = (FOG_REVEAL / (FOG_HALF * 2)) * FOG_CANVAS;
    for (const point of this.fogPoints) {
      // 乘 1.1：擦除用的云形蒙版比半径略大，判定给一点余量免得边缘闪烁
      if (Math.hypot(point.x - px, point.y - py) < radius * point.r * 1.1) return true;
    }
    return false;
  }

  private redrawFog(): void {
    const ctx = this.fogCanvas?.getContext('2d');
    if (!ctx || !this.fogTexture || !this.cloudCanvas) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, FOG_CANVAS, FOG_CANVAS);

    // 云团底图直接铺满（一次性绘制，静止不漂移），细节最清晰
    ctx.drawImage(this.cloudCanvas, 0, 0, FOG_CANVAS, FOG_CANVAS);

    ctx.globalCompositeOperation = 'destination-out';
    const radius = (FOG_REVEAL / (FOG_HALF * 2)) * FOG_CANVAS;
    const mask = this.buildPuffMask();
    for (const point of this.fogPoints) {
      const r = radius * point.r;

      // 紧贴云边的极薄过渡：只留一线薄雾，避免出现一圈发绿的糊边
      const halo = ctx.createRadialGradient(point.x, point.y, r * 0.92, point.x, point.y, r * 1.06);
      halo.addColorStop(0, 'rgba(0,0,0,0.16)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(point.x, point.y, r * 1.06, 0, Math.PI * 2);
      ctx.fill();

      // 云形擦除：随机旋转的云朵蒙版，散开边界像云絮被吹散
      const size = r * 2.2;
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.rotate(point.a);
      ctx.drawImage(mask, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    this.fogTexture.needsUpdate = true;
  }

  private updateFog(dt: number): void {
    if (!this.fogPlane) return;
    this.fogTimer -= dt;
    if (this.fogTimer > 0) return;
    this.fogTimer = 0.2;
    const origin = this.active?.mesh.position ?? START;
    // 只有新增了探明点才重绘：原地不动时不再每 0.2s 重传 2048² 纹理，
    // 避免手机上持续的画布重绘 + 16MB 纹理上传造成的掉帧闪烁
    if (this.addExploredPoint(origin.x + FOG_PARALLAX_X, origin.z + FOG_PARALLAX_Z)) {
      this.redrawFog();
    }
  }

  private buildNests(zone: ZoneDef): void {
    NEST_POSITIONS.forEach((position, index) => {
      const group = new THREE.Group();
      group.position.copy(position);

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

      this.zoneDisposables.push(crystalGeometry, crystalMaterial);
      this.zoneGroup.add(group);
      this.nests.push({
        index,
        position: position.clone(),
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

      // 躯干：上窄下宽，加腰带分层
      const bodyGeometry = new THREE.CylinderGeometry(0.24, 0.42, 0.85, 10);
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.accent,
        emissiveIntensity: 0.3,
        roughness: 0.55,
      });
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 0.55;
      body.castShadow = true;
      group.add(body);

      const beltGeometry = new THREE.CylinderGeometry(0.4, 0.44, 0.12, 10);
      const beltMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: 0.85 });
      const belt = new THREE.Mesh(beltGeometry, beltMaterial);
      belt.position.y = 0.36;
      group.add(belt);

      // 腰带头：一点金属光泽
      const buckleGeometry = new THREE.BoxGeometry(0.14, 0.1, 0.05);
      const buckleMaterial = new THREE.MeshStandardMaterial({ color: 0xd9c27a, roughness: 0.3, metalness: 0.6 });
      const buckle = new THREE.Mesh(buckleGeometry, buckleMaterial);
      buckle.position.set(0, 0.36, 0.43);
      group.add(buckle);

      // 双腿：枢轴挂在髋部，走路时前后摆动；脚下加靴子
      const legPivotLeft = new THREE.Group();
      legPivotLeft.position.set(-0.17, 0.42, 0);
      group.add(legPivotLeft);
      const legPivotRight = new THREE.Group();
      legPivotRight.position.set(0.17, 0.42, 0);
      group.add(legPivotRight);
      const legGeometry = new THREE.CylinderGeometry(0.11, 0.1, 0.34, 8);
      const legMaterial = new THREE.MeshStandardMaterial({ color: 0x453726, roughness: 0.8 });
      const bootGeometry = new THREE.BoxGeometry(0.19, 0.12, 0.26);
      const bootMaterial = new THREE.MeshStandardMaterial({ color: 0x2f2418, roughness: 0.9 });
      for (const pivot of [legPivotLeft, legPivotRight]) {
        const leg = new THREE.Mesh(legGeometry, legMaterial);
        leg.position.y = -0.17;
        leg.castShadow = true;
        pivot.add(leg);
        const boot = new THREE.Mesh(bootGeometry, bootMaterial);
        boot.position.set(0, -0.36, 0.04);
        pivot.add(boot);
      }

      // 双臂：枢轴挂在肩部，与腿反相摆动；肩甲固定在手臂枢轴上随动
      const armPivotLeft = new THREE.Group();
      armPivotLeft.position.set(-0.38, 0.84, 0);
      group.add(armPivotLeft);
      const armPivotRight = new THREE.Group();
      armPivotRight.position.set(0.38, 0.84, 0);
      group.add(armPivotRight);
      const armGeometry = new THREE.CylinderGeometry(0.085, 0.075, 0.5, 8);
      const armMaterial = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.6 });
      const gloveGeometry = new THREE.SphereGeometry(0.095, 8, 6);
      const gloveMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.55 });
      const padGeometry = new THREE.SphereGeometry(0.14, 10, 8);
      const padMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.5, metalness: 0.2 });
      for (const pivot of [armPivotLeft, armPivotRight]) {
        const arm = new THREE.Mesh(armGeometry, armMaterial);
        arm.position.y = -0.25;
        arm.castShadow = true;
        pivot.add(arm);
        const glove = new THREE.Mesh(gloveGeometry, gloveMaterial);
        glove.position.y = -0.52;
        pivot.add(glove);
        const pad = new THREE.Mesh(padGeometry, padMaterial);
        pad.position.y = 0.03;
        pivot.add(pad);
      }

      // 头 + 兜帽
      const headGeometry = new THREE.SphereGeometry(0.26, 12, 8);
      const headMaterial = new THREE.MeshStandardMaterial({ color: 0xf0d7b5, roughness: 0.7 });
      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 1.2;
      head.castShadow = true;
      group.add(head);

      const hoodGeometry = new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
      const hoodMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.75 });
      const hood = new THREE.Mesh(hoodGeometry, hoodMaterial);
      hood.position.y = 1.24;
      group.add(hood);

      // 五官：两点眼睛 + 前额帽徽，近看不再是"无脸小人"
      const eyeGeometry = new THREE.SphereGeometry(0.045, 6, 4);
      const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x2a2018 });
      const eyeLeft = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eyeLeft.position.set(-0.09, 1.22, 0.23);
      group.add(eyeLeft);
      const eyeRight = eyeLeft.clone();
      eyeRight.position.x = 0.09;
      group.add(eyeRight);
      const badgeGeometry = new THREE.SphereGeometry(0.05, 8, 6);
      const badgeMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.9,
        roughness: 0.4,
      });
      const badge = new THREE.Mesh(badgeGeometry, badgeMaterial);
      badge.position.set(0, 1.4, 0.2);
      group.add(badge);

      this.addRoleProps(group, def);

      group.visible = false;
      this.scene.add(group);
      this.members.push({
        kind: 'member',
        def,
        mesh: group,
        followOffset: FOLLOW_OFFSETS[this.members.length] ?? FOLLOW_OFFSETS[1],
        armLeft: armPivotLeft,
        armRight: armPivotRight,
        legLeft: legPivotLeft,
        legRight: legPivotRight,
        torso: body,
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
        walkPhase: this.members.length * 1.7,
        lastX: 0,
        lastZ: 0,
      });
      this.disposables.push(
        bodyGeometry,
        bodyMaterial,
        beltGeometry,
        beltMaterial,
        buckleGeometry,
        buckleMaterial,
        legGeometry,
        legMaterial,
        bootGeometry,
        bootMaterial,
        armGeometry,
        armMaterial,
        gloveGeometry,
        gloveMaterial,
        padGeometry,
        padMaterial,
        headGeometry,
        headMaterial,
        hoodGeometry,
        hoodMaterial,
        eyeGeometry,
        eyeMaterial,
        badgeGeometry,
        badgeMaterial,
      );
    }
  }

  /** 按角色添加职业专属配件，让每个角色剪影可区分。 */
  private addRoleProps(group: THREE.Group, def: CharacterDef): void {
    const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.85 });
    const glowMaterial = new THREE.MeshStandardMaterial({
      color: def.accent,
      emissive: def.accent,
      emissiveIntensity: 1.1,
      roughness: 0.35,
    });
    const metalMaterial = new THREE.MeshStandardMaterial({ color: 0xaeb8bd, roughness: 0.35, metalness: 0.5 });
    let geometries: (THREE.BufferGeometry | THREE.Material)[] = [];

    switch (def.id) {
      case 'warden': {
        // 守灯人：右手提灯 + 背后披风
        const capeGeometry = new THREE.BoxGeometry(0.52, 0.78, 0.06);
        const capeMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.8 });
        const cape = new THREE.Mesh(capeGeometry, capeMaterial);
        cape.position.set(0, 0.72, -0.3);
        cape.rotation.x = 0.08;
        group.add(cape);
        const poleGeometry = new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6);
        const pole = new THREE.Mesh(poleGeometry, woodMaterial);
        pole.position.set(0.5, 0.85, 0.1);
        pole.rotation.z = -0.25;
        group.add(pole);
        const lampGeometry = new THREE.BoxGeometry(0.2, 0.26, 0.2);
        const lamp = new THREE.Mesh(lampGeometry, glowMaterial);
        lamp.position.set(0.62, 0.52, 0.1);
        group.add(lamp);
        geometries = [capeGeometry, capeMaterial, poleGeometry, lampGeometry];
        break;
      }
      case 'archer':
      case 'star': {
        // 弓手：左手长弓，猎人加背箭筒
        const bowGeometry = new THREE.TorusGeometry(0.42, 0.035, 6, 14, Math.PI * 1.1);
        const bowMaterial = woodMaterial;
        const bow = new THREE.Mesh(bowGeometry, bowMaterial);
        bow.position.set(-0.45, 0.8, 0);
        bow.rotation.set(0, Math.PI / 2, Math.PI / 2.4);
        group.add(bow);
        geometries = [bowGeometry];
        if (def.id === 'star') {
          const quiverGeometry = new THREE.CylinderGeometry(0.09, 0.09, 0.5, 6);
          const quiver = new THREE.Mesh(quiverGeometry, woodMaterial);
          quiver.position.set(0.18, 0.95, -0.3);
          quiver.rotation.z = 0.4;
          group.add(quiver);
          geometries.push(quiverGeometry);
        }
        break;
      }
      case 'mage':
      case 'healer':
      case 'frost': {
        // 法系：右手法杖 + 顶端宝石
        const staffGeometry = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6);
        const staff = new THREE.Mesh(staffGeometry, woodMaterial);
        staff.position.set(0.45, 0.85, 0.05);
        staff.rotation.z = -0.12;
        group.add(staff);
        const tipGeometry =
          def.id === 'frost'
            ? new THREE.IcosahedronGeometry(0.12, 0)
            : new THREE.OctahedronGeometry(0.13, 0);
        const tip = new THREE.Mesh(tipGeometry, glowMaterial);
        tip.position.set(0.54, 1.66, 0.05);
        group.add(tip);
        geometries = [staffGeometry, tipGeometry];
        break;
      }
      case 'shadow': {
        // 影刃：双手短匕
        const daggerGeometry = new THREE.BoxGeometry(0.07, 0.34, 0.03);
        const daggerLeft = new THREE.Mesh(daggerGeometry, metalMaterial);
        daggerLeft.position.set(-0.42, 0.6, 0.15);
        daggerLeft.rotation.z = 0.3;
        group.add(daggerLeft);
        const daggerRight = daggerLeft.clone();
        daggerRight.position.x = 0.42;
        daggerRight.rotation.z = -0.3;
        group.add(daggerRight);
        geometries = [daggerGeometry];
        break;
      }
      case 'iron': {
        // 铁誓卫士：左手大盾 + 右手短剑 + 背后战旗披风
        const capeGeometry = new THREE.BoxGeometry(0.56, 0.8, 0.06);
        const capeMaterial = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.8 });
        const cape = new THREE.Mesh(capeGeometry, capeMaterial);
        cape.position.set(0, 0.72, -0.3);
        cape.rotation.x = 0.08;
        group.add(cape);
        const emblemGeometry = new THREE.BoxGeometry(0.18, 0.3, 0.02);
        const emblem = new THREE.Mesh(emblemGeometry, glowMaterial);
        emblem.position.set(0, 0.82, -0.34);
        group.add(emblem);
        const shieldGeometry = new THREE.BoxGeometry(0.12, 0.72, 0.5);
        const shieldMaterial = new THREE.MeshStandardMaterial({
          color: def.accent,
          roughness: 0.4,
          metalness: 0.4,
        });
        const shield = new THREE.Mesh(shieldGeometry, shieldMaterial);
        shield.position.set(-0.5, 0.7, 0);
        group.add(shield);
        const swordGeometry = new THREE.BoxGeometry(0.05, 0.8, 0.09);
        const sword = new THREE.Mesh(swordGeometry, metalMaterial);
        sword.position.set(0.5, 0.95, 0.1);
        sword.rotation.z = -0.35;
        group.add(sword);
        geometries = [capeGeometry, capeMaterial, emblemGeometry, shieldGeometry, shieldMaterial, swordGeometry];
        break;
      }
    }

    this.disposables.push(woodMaterial, glowMaterial, metalMaterial, ...geometries);
  }

  private buildEnemyTemplates(): void {
    const wisp = new THREE.Group();
    // 藤蔓偶：矮胖南瓜形身体 + 浅色肚皮 + 头顶嫩芽 + 大眼睛，卡通植物小怪
    const wispBodyGeometry = new THREE.SphereGeometry(0.5, 16, 12);
    const wispBodyMaterial = new THREE.MeshStandardMaterial({
      color: ENEMIES.wisp.color,
      emissive: ENEMIES.wisp.accent,
      emissiveIntensity: 0.28,
      roughness: 0.72,
    });
    const wispBody = new THREE.Mesh(wispBodyGeometry, wispBodyMaterial);
    wispBody.position.y = 0.6;
    wispBody.scale.set(1.08, 1, 1);
    wispBody.castShadow = true;
    wispBody.name = 'body';
    wisp.add(wispBody);

    // 浅色肚皮：正面一块圆润浅绿，形成三色分层
    const wispBellyGeometry = new THREE.SphereGeometry(0.33, 12, 10);
    const wispBellyMaterial = new THREE.MeshStandardMaterial({ color: 0xaadf8e, roughness: 0.8 });
    const wispBelly = new THREE.Mesh(wispBellyGeometry, wispBellyMaterial);
    wispBelly.position.set(0, 0.5, 0.33);
    wispBelly.scale.set(1.05, 0.9, 0.62);
    wisp.add(wispBelly);

    // 藤蔓绿材质：茎、叶、手臂共用
    const wispVineMaterial = new THREE.MeshStandardMaterial({ color: 0x357f42, roughness: 0.8 });

    // 头顶嫩芽：短茎 + 两片压扁的叶子
    const wispStemGeometry = new THREE.CylinderGeometry(0.032, 0.05, 0.24, 6);
    const wispStem = new THREE.Mesh(wispStemGeometry, wispVineMaterial);
    wispStem.position.set(0, 1.1, -0.02);
    wisp.add(wispStem);
    const wispLeafGeometry = new THREE.SphereGeometry(0.18, 10, 6);
    for (const side of [-1, 1] as const) {
      const leaf = new THREE.Mesh(wispLeafGeometry, wispVineMaterial);
      leaf.position.set(side * 0.15, 1.22, -0.02);
      leaf.scale.set(1.25, 0.32, 0.62);
      leaf.rotation.z = side * 0.55;
      leaf.rotation.y = side * 0.4;
      wisp.add(leaf);
    }

    // 花苞：暖黄圆珠，自带一点暖光
    const wispBudGeometry = new THREE.SphereGeometry(0.09, 8, 6);
    const wispBudMaterial = new THREE.MeshStandardMaterial({
      color: 0xf6d06a,
      emissive: 0x8a5f1a,
      emissiveIntensity: 0.5,
      roughness: 0.6,
    });
    const wispBud = new THREE.Mesh(wispBudGeometry, wispBudMaterial);
    wispBud.position.set(0, 1.34, -0.02);
    wisp.add(wispBud);

    // 大眼睛：白眼 + 深瞳，卡通感最强的一笔
    const wispEyeGeometry = new THREE.SphereGeometry(0.115, 12, 10);
    const wispEyeMaterial = new THREE.MeshStandardMaterial({ color: 0xfbfdf3, roughness: 0.35 });
    const wispPupilGeometry = new THREE.SphereGeometry(0.056, 8, 6);
    const wispPupilMaterial = new THREE.MeshBasicMaterial({ color: 0x1d2a1a });
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(wispEyeGeometry, wispEyeMaterial);
      eye.position.set(side * 0.19, 0.72, 0.46);
      wisp.add(eye);
      const pupil = new THREE.Mesh(wispPupilGeometry, wispPupilMaterial);
      pupil.position.set(side * 0.19, 0.71, 0.56);
      wisp.add(pupil);
    }

    // 粗短藤蔓手臂：挂在枢轴上，走路/出手摆动
    const wispArmGeometry = new THREE.CylinderGeometry(0.06, 0.08, 0.36, 6);
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.5, 0.66, 0.04);
      pivot.name = side < 0 ? 'armL' : 'armR';
      const arm = new THREE.Mesh(wispArmGeometry, wispVineMaterial);
      arm.position.set(side * 0.05, -0.16, 0);
      arm.rotation.z = side * -0.28;
      pivot.add(arm);
      wisp.add(pivot);
    }

    // 扁圆小脚丫
    const wispFootGeometry = new THREE.SphereGeometry(0.15, 8, 6);
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.21, 0.2, 0.04);
      pivot.name = side < 0 ? 'legL' : 'legR';
      const foot = new THREE.Mesh(wispFootGeometry, wispBodyMaterial);
      foot.position.y = -0.1;
      foot.scale.set(1, 0.7, 1.35);
      pivot.add(foot);
      wisp.add(pivot);
    }

    // 体表柔光：暗地面上也能一眼看出这是活物
    const wispGlowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0x9dff9a,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wispGlow = new THREE.Sprite(wispGlowMaterial);
    wispGlow.position.y = 0.66;
    wispGlow.scale.setScalar(1.6);
    wisp.add(wispGlow);

    this.disposables.push(
      wispBodyGeometry, wispBodyMaterial, wispBellyGeometry, wispBellyMaterial,
      wispVineMaterial, wispStemGeometry, wispLeafGeometry, wispBudGeometry, wispBudMaterial,
      wispEyeGeometry, wispEyeMaterial, wispPupilGeometry, wispPupilMaterial,
      wispArmGeometry, wispFootGeometry, wispGlowMaterial,
    );

    const wraith = new THREE.Group();
    // 墓穴游魂：浅紫飘浮斗篷 + 深色兜帽开口 + 一对发光大眼，卡通幽灵轮廓
    const wraithBodyGeometry = new THREE.ConeGeometry(0.6, 1.34, 14);
    const wraithBodyMaterial = new THREE.MeshStandardMaterial({
      color: ENEMIES.wraith.color,
      emissive: ENEMIES.wraith.accent,
      emissiveIntensity: 0.32,
      roughness: 0.62,
    });
    const wraithBody = new THREE.Mesh(wraithBodyGeometry, wraithBodyMaterial);
    wraithBody.position.y = 0.76;
    wraithBody.castShadow = true;
    wraithBody.name = 'body';
    wraith.add(wraithBody);

    const wraithHoodMaterial = new THREE.MeshStandardMaterial({ color: ENEMIES.wraith.accent, roughness: 0.72 });

    // 下摆锯齿：一圈倒挂尖角，风一吹就像破布
    const wraithHemGeometry = new THREE.ConeGeometry(0.13, 0.36, 5);
    for (let index = 0; index < 7; index++) {
      const angle = (index / 7) * Math.PI * 2;
      const hem = new THREE.Mesh(wraithHemGeometry, wraithHoodMaterial);
      hem.position.set(Math.cos(angle) * 0.42, 0.2, Math.sin(angle) * 0.42);
      hem.rotation.x = Math.PI;
      hem.rotation.z = Math.cos(angle) * 0.25;
      wraith.add(hem);
    }

    // 头：圆润的浅紫脑袋 + 深色脸窝 + 罩在顶上的兜帽壳（帽尖向后歪）
    // 头：深色兜帽包住整个脑袋，只剩黑脸窝 + 一对发光眼（最经典的卡通幽灵脸）
    const wraithHeadGeometry = new THREE.SphereGeometry(0.34, 14, 12);
    const wraithHead = new THREE.Mesh(wraithHeadGeometry, wraithHoodMaterial);
    wraithHead.position.set(0, 1.24, 0.02);
    wraithHead.castShadow = true;
    wraith.add(wraithHead);
    const wraithFaceGeometry = new THREE.SphereGeometry(0.19, 12, 10);
    const wraithFaceMaterial = new THREE.MeshStandardMaterial({ color: 0x171122, roughness: 0.9 });
    const wraithFace = new THREE.Mesh(wraithFaceGeometry, wraithFaceMaterial);
    wraithFace.position.set(0, 1.23, 0.27);
    wraithFace.scale.set(1, 1.18, 0.35);
    wraith.add(wraithFace);
    const wraithCapGeometry = new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
    const wraithCap = new THREE.Mesh(wraithCapGeometry, wraithHoodMaterial);
    wraithCap.position.set(0, 1.36, -0.08);
    wraithCap.scale.set(1, 0.92, 1);
    wraith.add(wraithCap);
    const wraithTipGeometry = new THREE.ConeGeometry(0.13, 0.42, 8);
    const wraithTip = new THREE.Mesh(wraithTipGeometry, wraithHoodMaterial);
    wraithTip.position.set(0, 1.62, -0.16);
    wraithTip.rotation.x = -0.5;
    wraith.add(wraithTip);

    // 幽蓝双眼 + 眼部辉光（远处也能看清“这里有只鬼”）
    const wraithEyeGeometry = new THREE.SphereGeometry(0.075, 8, 6);
    const wraithEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xe4fbff });
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(wraithEyeGeometry, wraithEyeMaterial);
      eye.position.set(side * 0.095, 1.25, 0.33);
      wraith.add(eye);
    }
    const wraithEyeGlowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0xa9f0ff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wraithEyeGlow = new THREE.Sprite(wraithEyeGlowMaterial);
    wraithEyeGlow.position.set(0, 1.26, 0.44);
    wraithEyeGlow.scale.setScalar(0.9);
    wraith.add(wraithEyeGlow);

    // 细长幽灵手臂 + 三指爪（挂在枢轴上，追击时前后挥动）
    const wraithArmGeometry = new THREE.CylinderGeometry(0.05, 0.07, 0.4, 6);
    const wraithClawGeometry = new THREE.ConeGeometry(0.03, 0.13, 4);
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 0.98, 0.04);
      pivot.name = side < 0 ? 'armL' : 'armR';
      const arm = new THREE.Mesh(wraithArmGeometry, wraithBodyMaterial);
      arm.position.set(side * 0.06, -0.2, 0.02);
      arm.rotation.z = side * 0.28;
      pivot.add(arm);
      for (const finger of [-1, 0, 1] as const) {
        const claw = new THREE.Mesh(wraithClawGeometry, wraithHoodMaterial);
        claw.position.set(side * 0.12 + finger * 0.045, -0.42, 0.07);
        claw.rotation.x = Math.PI - 0.25;
        claw.rotation.z = finger * 0.25;
        pivot.add(claw);
      }
      wraith.add(pivot);
    }

    // 底部飘散的雾尾
    const wraithTailGeometry = new THREE.ConeGeometry(0.11, 0.4, 5);
    for (const [dx, dz] of [
      [-0.18, 0.1],
      [0.16, -0.08],
      [0, 0.2],
    ] as const) {
      const tail = new THREE.Mesh(wraithTailGeometry, wraithHoodMaterial);
      tail.position.set(dx, 0.06, dz);
      tail.rotation.x = Math.PI;
      wraith.add(tail);
    }

    const wraithGlowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0xbfa8ff,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wraithGlow = new THREE.Sprite(wraithGlowMaterial);
    wraithGlow.position.y = 0.9;
    wraithGlow.scale.setScalar(1.85);
    wraith.add(wraithGlow);

    this.disposables.push(
      wraithBodyGeometry, wraithBodyMaterial, wraithHoodMaterial, wraithHemGeometry,
      wraithHeadGeometry, wraithFaceGeometry, wraithFaceMaterial, wraithCapGeometry,
      wraithTipGeometry, wraithEyeGeometry, wraithEyeMaterial, wraithEyeGlowMaterial,
      wraithArmGeometry, wraithClawGeometry, wraithTailGeometry, wraithGlowMaterial,
    );

    const thrower = new THREE.Group();
    // 掷骨者：深紫长袍 + 大骷髅头 + 尖兜帽 + 骨杖，卡通骨法师
    const throwerBodyGeometry = new THREE.CylinderGeometry(0.32, 0.66, 1.0, 12);
    const throwerRobeMaterial = new THREE.MeshStandardMaterial({
      color: 0x655379,
      emissive: ENEMIES.thrower.accent,
      emissiveIntensity: 0.12,
      roughness: 0.86,
    });
    const throwerBody = new THREE.Mesh(throwerBodyGeometry, throwerRobeMaterial);
    throwerBody.position.y = 0.62;
    throwerBody.castShadow = true;
    throwerBody.name = 'body';
    thrower.add(throwerBody);

    const skullMaterial = new THREE.MeshStandardMaterial({ color: 0xf4edda, roughness: 0.66 });
    const boneTrimMaterial = new THREE.MeshStandardMaterial({ color: 0xd8d3c1, roughness: 0.72 });

    // 破烂下摆：一圈倒挂小锥
    const throwerHemGeometry = new THREE.ConeGeometry(0.15, 0.36, 5);
    for (let index = 0; index < 8; index++) {
      const angle = (index / 8) * Math.PI * 2;
      const hem = new THREE.Mesh(throwerHemGeometry, throwerRobeMaterial);
      hem.position.set(Math.cos(angle) * 0.46, 0.18, Math.sin(angle) * 0.46);
      hem.rotation.x = Math.PI;
      hem.rotation.z = Math.cos(angle) * 0.2;
      thrower.add(hem);
    }

    // 腰带：一圈骨色边，把上下身分开
    const throwerBeltGeometry = new THREE.TorusGeometry(0.42, 0.045, 6, 18);
    const throwerBelt = new THREE.Mesh(throwerBeltGeometry, boneTrimMaterial);
    throwerBelt.position.y = 0.78;
    throwerBelt.rotation.x = Math.PI / 2;
    thrower.add(throwerBelt);

    // 长袍下的小脚（走路时在袍底摆动）
    const throwerLegGeometry = new THREE.ConeGeometry(0.09, 0.26, 5);
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.17, 0.28, 0);
      pivot.name = side < 0 ? 'legL' : 'legR';
      const foot = new THREE.Mesh(throwerLegGeometry, boneTrimMaterial);
      foot.rotation.x = Math.PI;
      foot.position.y = -0.1;
      pivot.add(foot);
      thrower.add(pivot);
    }

    // 大骷髅头：整颗露在兜帽外，眼窝凹进去、紫瞳发光
    const skullGeometry = new THREE.SphereGeometry(0.37, 16, 14);
    const skull = new THREE.Mesh(skullGeometry, skullMaterial);
    skull.position.set(0, 1.44, 0.02);
    skull.scale.set(1, 1.04, 0.96);
    skull.rotation.x = 0.12;
    skull.castShadow = true;
    thrower.add(skull);
    const socketGeometry = new THREE.SphereGeometry(0.1, 10, 8);
    const socketMaterial = new THREE.MeshStandardMaterial({ color: 0x241d33, roughness: 0.9 });
    const pupilGeometry = new THREE.SphereGeometry(0.05, 8, 6);
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: 0xd98bff });
    for (const side of [-1, 1] as const) {
      const socket = new THREE.Mesh(socketGeometry, socketMaterial);
      socket.position.set(side * 0.14, 1.5, 0.29);
      socket.scale.set(1, 1.05, 0.7);
      thrower.add(socket);
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.set(side * 0.14, 1.5, 0.37);
      thrower.add(pupil);
    }
    // 鼻洞 + 下颌 + 牙
    const noseGeometry = new THREE.ConeGeometry(0.055, 0.11, 4);
    const nose = new THREE.Mesh(noseGeometry, socketMaterial);
    nose.position.set(0, 1.37, 0.35);
    nose.rotation.x = Math.PI;
    thrower.add(nose);
    const jawGeometry = new THREE.BoxGeometry(0.32, 0.1, 0.24);
    const jaw = new THREE.Mesh(jawGeometry, skullMaterial);
    jaw.position.set(0, 1.22, 0.14);
    thrower.add(jaw);
    const toothGeometry = new THREE.ConeGeometry(0.034, 0.1, 4);
    for (const tx of [-0.1, -0.034, 0.034, 0.1]) {
      const tooth = new THREE.Mesh(toothGeometry, boneTrimMaterial);
      tooth.position.set(tx, 1.15, 0.22);
      tooth.rotation.x = Math.PI;
      thrower.add(tooth);
    }

    // 兜帽：脖子处的深色帽领 + 向后歪的尖帽，骷髅脸完全露出来
    const hoodMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2f4f, roughness: 0.85 });
    const hoodGeometry = new THREE.TorusGeometry(0.35, 0.1, 8, 20);
    const hood = new THREE.Mesh(hoodGeometry, hoodMaterial);
    hood.position.set(0, 1.18, 0.02);
    hood.rotation.x = Math.PI / 2;
    thrower.add(hood);
    const hoodTipGeometry = new THREE.ConeGeometry(0.3, 0.55, 9);
    const hoodTip = new THREE.Mesh(hoodTipGeometry, hoodMaterial);
    hoodTip.position.set(0, 1.6, -0.36);
    hoodTip.rotation.x = -0.6;
    thrower.add(hoodTip);

    // 骨节手臂：左手自然下垂，右手举骨杖（杖顶紫晶即抛出的弹丸源头）
    const throwerArmGeometry = new THREE.CylinderGeometry(0.06, 0.085, 0.46, 6);
    const throwerJointGeometry = new THREE.SphereGeometry(0.085, 8, 6);
    const armLeftPivot = new THREE.Group();
    armLeftPivot.position.set(-0.44, 1.0, 0.1);
    armLeftPivot.name = 'armL';
    const armLeftMesh = new THREE.Mesh(throwerArmGeometry, boneTrimMaterial);
    armLeftMesh.rotation.z = 0.5;
    armLeftMesh.position.set(-0.12, -0.16, 0);
    armLeftPivot.add(armLeftMesh);
    const jointLeft = new THREE.Mesh(throwerJointGeometry, skullMaterial);
    jointLeft.position.set(-0.22, -0.34, 0);
    armLeftPivot.add(jointLeft);
    thrower.add(armLeftPivot);

    const armRightPivot = new THREE.Group();
    armRightPivot.position.set(0.44, 1.02, 0.04);
    armRightPivot.name = 'armR';
    const armRightMesh = new THREE.Mesh(throwerArmGeometry, boneTrimMaterial);
    armRightMesh.rotation.z = -0.42;
    armRightMesh.position.set(0.1, -0.16, 0.02);
    armRightPivot.add(armRightMesh);
    const jointRight = new THREE.Mesh(throwerJointGeometry, skullMaterial);
    jointRight.position.set(0.2, -0.34, 0.04);
    armRightPivot.add(jointRight);

    // 骨杖：杖身 + 三根骨爪 + 紫晶
    const staffGeometry = new THREE.CylinderGeometry(0.052, 0.062, 1.34, 6);
    const staffMaterial = new THREE.MeshStandardMaterial({ color: 0xc9bda4, roughness: 0.78 });
    const staff = new THREE.Mesh(staffGeometry, staffMaterial);
    staff.position.set(0.34, -0.08, 0.06);
    staff.rotation.z = -0.07;
    armRightPivot.add(staff);
    const staffProngGeometry = new THREE.ConeGeometry(0.04, 0.22, 4);
    for (const angle of [-0.9, 0, 0.9] as const) {
      const prong = new THREE.Mesh(staffProngGeometry, boneTrimMaterial);
      prong.position.set(0.34 + Math.sin(angle) * 0.12, 0.57, 0.06 + Math.cos(angle) * 0.02);
      prong.rotation.z = -angle * 0.6;
      armRightPivot.add(prong);
    }
    const orbGeometry = new THREE.OctahedronGeometry(0.21, 0);
    const orbMaterial = new THREE.MeshStandardMaterial({
      color: 0xc37bff,
      emissive: 0xc37bff,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const orb = new THREE.Mesh(orbGeometry, orbMaterial);
    orb.position.set(0.34, 0.72, 0.08);
    orb.name = 'orb';
    armRightPivot.add(orb);
    const orbGlowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0xc37bff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orbGlow = new THREE.Sprite(orbGlowMaterial);
    orbGlow.scale.setScalar(0.85);
    orbGlow.position.copy(orb.position);
    armRightPivot.add(orbGlow);
    thrower.add(armRightPivot);

    // 肩部骨刺 + 胸前符文光点
    const shoulderGeometry = new THREE.ConeGeometry(0.1, 0.26, 5);
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Mesh(shoulderGeometry, boneTrimMaterial);
      shoulder.position.set(side * 0.3, 1.14, 0);
      shoulder.rotation.z = side * -0.4;
      thrower.add(shoulder);
    }
    const runeMaterial = new THREE.MeshBasicMaterial({ color: 0xc37bff });
    const runeGeometry = new THREE.SphereGeometry(0.042, 6, 4);
    for (const [rx, ry] of [
      [-0.13, 1.0],
      [0.13, 0.92],
      [0, 1.06],
    ] as const) {
      const rune = new THREE.Mesh(runeGeometry, runeMaterial);
      rune.position.set(rx, ry, 0.42);
      thrower.add(rune);
    }

    const throwerGlowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0xb98cff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const throwerGlow = new THREE.Sprite(throwerGlowMaterial);
    throwerGlow.position.y = 1.2;
    throwerGlow.scale.setScalar(1.9);
    thrower.add(throwerGlow);

    this.disposables.push(
      throwerBodyGeometry, throwerRobeMaterial, skullMaterial, boneTrimMaterial,
      throwerHemGeometry, throwerBeltGeometry, throwerLegGeometry, skullGeometry,
      socketGeometry, socketMaterial, pupilGeometry, pupilMaterial, noseGeometry,
      jawGeometry, toothGeometry, hoodMaterial, hoodGeometry, hoodTipGeometry,
      throwerArmGeometry, throwerJointGeometry, staffGeometry, staffMaterial,
      staffProngGeometry, orbGeometry, orbMaterial, orbGlowMaterial,
      shoulderGeometry, runeGeometry, runeMaterial, throwerGlowMaterial,
    );

    const bossTypes = ['boss1', 'boss2', 'boss3', 'boss4', 'boss5'] as const;
    const boneMaterial = new THREE.MeshStandardMaterial({
      color: 0xefe6cf,
      roughness: 0.6,
      flatShading: true,
    });
    // 拳套/脚掌的深色硬壳：不能太黑，纯黑块在俯视视角下像画面破了个洞
    const clawMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a3a2b,
      roughness: 0.55,
      metalness: 0.15,
      flatShading: true,
    });
    this.disposables.push(boneMaterial, clawMaterial);
    for (const bossType of bossTypes) {
      const def = ENEMIES[bossType];
      const boss = new THREE.Group();
      const isFinal = bossType === 'boss5';

      // 卡通魔幻：低面数 + 平面着色（faceted）比光滑球体更像手办
      const armorMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.accent,
        emissiveIntensity: 0.1,
        roughness: 0.8,
        flatShading: true,
      });
      const plateMaterial = new THREE.MeshStandardMaterial({
        color: this.glowColor(def.accent, 0.22),
        roughness: 0.55,
        flatShading: true,
      });
      const coreMaterial = new THREE.MeshStandardMaterial({
        color: def.accent,
        emissive: def.accent,
        emissiveIntensity: isFinal ? 1.6 : 1.0,
        roughness: 0.3,
      });
      const eyeMaterial = new THREE.MeshBasicMaterial({ color: isFinal ? 0xffd23c : 0xffe08a });

      // —— 躯干组件（呼吸动画挂在 body 组上）——
      const bodyGroup = new THREE.Group();
      bodyGroup.name = 'body';
      boss.add(bodyGroup);

      // 骨盆裙甲：下宽上窄的梯形甲片，支撑双腿
      const skirtGeometry = new THREE.CylinderGeometry(0.78, 1.15, 0.75, 8);
      const skirt = new THREE.Mesh(skirtGeometry, armorMaterial);
      skirt.position.y = 0.85;
      skirt.castShadow = true;
      bodyGroup.add(skirt);

      // 胸腔：主胸甲 + 内嵌发光熔核（透过甲缝可见）
      const chestGeometry = new THREE.BoxGeometry(1.5, 1.25, 1.0);
      const chest = new THREE.Mesh(chestGeometry, armorMaterial);
      chest.position.y = 2.0;
      chest.castShadow = true;
      bodyGroup.add(chest);
      const coreGeometry = new THREE.SphereGeometry(0.34, 12, 10);
      const core = new THREE.Mesh(coreGeometry, coreMaterial);
      core.position.set(0, 2.0, 0.42);
      bodyGroup.add(core);
      // 熔核外溢的光：甲缝里透出来的暖光
      const coreGlowMaterial = new THREE.SpriteMaterial({
        map: this.getGlowTexture(),
        color: def.accent,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreGlow = new THREE.Sprite(coreGlowMaterial);
      coreGlow.position.set(0, 2.0, 0.58);
      coreGlow.scale.setScalar(1.7);
      bodyGroup.add(coreGlow);
      // 胸口栅栏：三根横肋遮住熔核，透光不露形
      const ribGeometry = new THREE.BoxGeometry(1.1, 0.12, 0.1);
      for (const [rx, ry] of [
        [0, 1.72],
        [0, 2.0],
        [0, 2.28],
      ] as const) {
        const rib = new THREE.Mesh(ribGeometry, plateMaterial);
        rib.position.set(rx, ry, 0.52);
        bodyGroup.add(rib);
      }

      // 双肩巨甲 + 肩刺：压扁成盔檐，别让两颗球把脑袋挡住
      const pauldronGeometry = new THREE.SphereGeometry(0.56, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const shoulderSpikeGeometry = new THREE.ConeGeometry(0.16, 0.55, 5);
      for (const side of [-1, 1] as const) {
        const pauldron = new THREE.Mesh(pauldronGeometry, plateMaterial);
        pauldron.position.set(side * 1.02, 2.46, 0);
        pauldron.scale.set(1.15, 0.86, 1.15);
        pauldron.rotation.z = side * -0.45;
        pauldron.castShadow = true;
        bodyGroup.add(pauldron);
        for (const [sx, sy, tilt] of [
          [-0.12, 0.4, -0.25],
          [0.12, 0.4, 0.25],
        ] as const) {
          const spike = new THREE.Mesh(shoulderSpikeGeometry, boneMaterial);
          spike.position.set(side * 1.02 + sx, 2.46 + sy, 0);
          spike.rotation.z = tilt;
          bodyGroup.add(spike);
        }
      }

      // 头部：低伏的角质头冠 + 双弯角 + 双发光眼 + 咬合牙
      const headGroup = new THREE.Group();
      headGroup.position.y = 3.0;
      bodyGroup.add(headGroup);
      const crownGeometry = new THREE.SphereGeometry(0.5, 14, 12);
      const crown = new THREE.Mesh(crownGeometry, armorMaterial);
      crown.scale.set(1.32, 0.84, 1.06);
      crown.castShadow = true;
      headGroup.add(crown);
      const jawGeometry = new THREE.BoxGeometry(0.78, 0.24, 0.66);
      const jaw = new THREE.Mesh(jawGeometry, plateMaterial);
      jaw.position.set(0, -0.34, 0.1);
      headGroup.add(jaw);
      const toothGeometry = new THREE.ConeGeometry(0.07, 0.19, 4);
      for (const tx of [-0.24, -0.08, 0.08, 0.24]) {
        const tooth = new THREE.Mesh(toothGeometry, boneMaterial);
        tooth.position.set(tx, -0.26, 0.4);
        tooth.rotation.x = Math.PI;
        headGroup.add(tooth);
      }
      const eyeGeometry = new THREE.SphereGeometry(0.15, 10, 8);
      for (const side of [-1, 1] as const) {
        const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
        eye.position.set(side * 0.3, 0.06, 0.44);
        headGroup.add(eye);
      }
      // 眼部光晕：远处也能看出首领在盯着你
      const eyeGlowMaterial = new THREE.SpriteMaterial({
        map: this.getGlowTexture(),
        color: isFinal ? 0xffd23c : 0xffe08a,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const eyeGlow = new THREE.Sprite(eyeGlowMaterial);
      eyeGlow.position.set(0, 0.07, 0.56);
      eyeGlow.scale.setScalar(1.7);
      headGroup.add(eyeGlow);
      const hornGeometry = new THREE.ConeGeometry(0.17, 0.85, 6);
      for (const side of [-1, 1] as const) {
        const horn = new THREE.Mesh(hornGeometry, boneMaterial);
        horn.position.set(side * 0.48, 0.46, 0);
        horn.rotation.z = side * -0.7;
        horn.rotation.x = -0.25;
        headGroup.add(horn);
      }

      // 背部骨鳍：三片由矮到高的脊刺
      const finGeometry = new THREE.BoxGeometry(0.14, 0.5, 0.24);
      for (const [fy, ftilt] of [
        [1.6, 0.5],
        [2.15, 0.25],
        [2.7, 0],
      ] as const) {
        const fin = new THREE.Mesh(finGeometry, plateMaterial);
        fin.position.set(0, fy, -0.62);
        fin.rotation.x = ftilt;
        bodyGroup.add(fin);
      }

      // —— 双臂（肩部枢轴：攻击时前砸，走路摆动）——
      const upperArmGeometry = new THREE.CylinderGeometry(0.24, 0.2, 1.1, 8);
      // 拳头改成多面球：方块拳在俯视视角下只是几个黑方块，圆石拳才有“巨像”的体积
      const fistGeometry = new THREE.SphereGeometry(0.34, 9, 7);
      const cuffGeometry = new THREE.TorusGeometry(0.26, 0.08, 5, 10);
      const clawGeometry = new THREE.ConeGeometry(0.1, 0.32, 4);
      for (const side of [-1, 1] as const) {
        const armPivot = new THREE.Group();
        armPivot.position.set(side * 1.15, 2.42, 0);
        armPivot.name = side < 0 ? 'armL' : 'armR';
        boss.add(armPivot);
        const upperArm = new THREE.Mesh(upperArmGeometry, armorMaterial);
        upperArm.position.y = -0.55;
        upperArm.castShadow = true;
        armPivot.add(upperArm);
        const fist = new THREE.Mesh(fistGeometry, plateMaterial);
        fist.position.y = -1.24;
        fist.scale.set(1.05, 1, 1.05);
        fist.castShadow = true;
        armPivot.add(fist);
        // 腕环：把手臂和拳头之间的接缝藏住，看起来是一整只石臂
        const cuff = new THREE.Mesh(cuffGeometry, clawMaterial);
        cuff.position.y = -0.98;
        cuff.rotation.x = Math.PI / 2;
        armPivot.add(cuff);
        for (const [cx, cz] of [
          [-0.16, 0.18],
          [0, 0.24],
          [0.16, 0.18],
        ] as const) {
          const claw = new THREE.Mesh(clawGeometry, boneMaterial);
          claw.position.set(cx, -1.44, cz);
          claw.rotation.x = 1.2;
          armPivot.add(claw);
        }
      }

      // —— 双腿（髋部枢轴：走路摆动）——
      const legGeometry = new THREE.CylinderGeometry(0.3, 0.36, 0.85, 8);
      const footGeometry = new THREE.BoxGeometry(0.62, 0.24, 0.8);
      for (const side of [-1, 1] as const) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.45, 0.85, 0);
        legPivot.name = side < 0 ? 'legL' : 'legR';
        boss.add(legPivot);
        const leg = new THREE.Mesh(legGeometry, armorMaterial);
        leg.position.y = -0.42;
        leg.castShadow = true;
        legPivot.add(leg);
        const foot = new THREE.Mesh(footGeometry, clawMaterial);
        foot.position.set(0, -0.78, 0.1);
        legPivot.add(foot);
      }

      // —— 环绕碎石（旋转动画挂在 orbit 组上）——
      const orbit = new THREE.Group();
      orbit.name = 'orbit';
      orbit.position.y = 2.1;
      boss.add(orbit);
      const shardGeometry = new THREE.DodecahedronGeometry(0.2, 0);
      const shardMaterial = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.accent,
        emissiveIntensity: 0.45,
        roughness: 0.7,
      });
      const shardCount = isFinal ? 6 : 4;
      for (let index = 0; index < shardCount; index++) {
        const angle = (index / shardCount) * Math.PI * 2;
        const shard = new THREE.Mesh(shardGeometry, shardMaterial);
        shard.position.set(Math.cos(angle) * 1.75, Math.sin(angle * 2.3) * 0.3, Math.sin(angle) * 1.75);
        shard.scale.setScalar(0.7 + (index % 3) * 0.25);
        orbit.add(shard);
      }

      // 最终 boss（熔烬领主）专属：背后双层炽热浮环 + 头冠熔焰冠羽
      if (isFinal) {
        const haloMaterial = new THREE.MeshBasicMaterial({
          color: this.glowColor(def.accent, 0.45),
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloGeometry = new THREE.TorusGeometry(1.35, 0.09, 8, 40);
        const haloBack = new THREE.Mesh(haloGeometry, haloMaterial);
        haloBack.position.set(0, 2.5, -0.7);
        haloBack.rotation.y = 0.4;
        boss.add(haloBack);
        const haloGeometry2 = new THREE.TorusGeometry(1.0, 0.07, 8, 36);
        const haloFront = new THREE.Mesh(haloGeometry2, haloMaterial);
        haloFront.position.set(0, 3.2, -0.55);
        haloFront.rotation.y = -0.35;
        boss.add(haloFront);
        // 冠羽：四根熔焰冠，中间高两侧低，像一顶火冠
        const crestGeometry = new THREE.ConeGeometry(0.075, 0.62, 4);
        for (const cx of [-0.3, -0.1, 0.1, 0.3]) {
          const crest = new THREE.Mesh(crestGeometry, coreMaterial);
          crest.position.set(cx, 0.52, 0);
          crest.rotation.z = -cx * 0.9;
          headGroup.add(crest);
        }
        this.disposables.push(haloGeometry, haloMaterial, haloGeometry2, crestGeometry);
      }

      this.disposables.push(
        armorMaterial, plateMaterial, coreMaterial, eyeMaterial,
        eyeGlowMaterial, coreGlowMaterial,
        skirtGeometry, chestGeometry, coreGeometry, ribGeometry,
        pauldronGeometry, shoulderSpikeGeometry,
        crownGeometry, jawGeometry, toothGeometry, eyeGeometry, hornGeometry, finGeometry,
        upperArmGeometry, fistGeometry, clawGeometry,
        legGeometry, footGeometry, shardGeometry, shardMaterial,
      );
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
    for (const enemy of this.enemies) {
      enemy.mesh.removeFromParent();
      enemy.barGroup.removeFromParent();
      enemy.barFillMaterial.dispose();
    }
    this.enemies.length = 0;
    for (const projectile of this.projectiles) projectile.mesh.removeFromParent();
    this.projectiles.length = 0;
    for (const effect of this.effects) effect.mesh.removeFromParent();
    this.effects.length = 0;
    for (const spark of this.sparks) spark.mesh.removeFromParent();
    this.sparks.length = 0;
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

    // 虚拟摇杆优先；其余区域拖动作为兜底
    if (this.stickVec && Math.hypot(this.stickVec.x, this.stickVec.y) > 0.15) {
      ix = this.stickVec.x;
      iz = -this.stickVec.y;
    } else if (input.pointer.down) {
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
    this.moving = length > 0.12 && Boolean(this.active);
    if (length < 0.12 || !this.active) return;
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
    const step = 6.8 * dt;
    this.slideOnMap(member.mesh.position, (dx / directionLength) * step, (dz / directionLength) * step);
    member.mesh.rotation.y = Math.atan2(dx, dz);
  }

  private insideWalkable(x: number, z: number): boolean {
    for (const [x1, x2, z1, z2] of WALKABLE) {
      if (x >= x1 && x <= x2 && z >= z1 && z <= z2) return true;
    }
    return false;
  }

  /** 该点是否被实体物体挡住（树 / 岩石 / 建筑），不再用不可见的区域边界。 */
  private blockedAt(x: number, z: number): boolean {
    if (Math.abs(x) > MAP_HALF - 1 || Math.abs(z) > MAP_HALF - 1) return true;
    // 首领闸门关闭时挡路，打开后可通行
    if (!this.gateOpen && Math.abs(x) < 3.9 && Math.abs(z + 35.7) < 0.7) return true;
    const bodyRadius = 0.42;
    for (const collider of this.colliders) {
      const dx = x - collider.x;
      const dz = z - collider.z;
      const reach = collider.r + bodyRadius;
      if (dx * dx + dz * dz < reach * reach) return true;
    }
    return false;
  }

  /** 复杂地形移动：整段能走就走，否则按轴分离贴着障碍物滑过去。 */
  private slideOnMap(position: THREE.Vector3, dx: number, dz: number): void {
    const startX = position.x;
    const startZ = position.z;
    if (!this.blockedAt(startX + dx, startZ + dz)) {
      position.x = startX + dx;
      position.z = startZ + dz;
      return;
    }
    let moved = false;
    if (dx !== 0 && !this.blockedAt(startX + dx, startZ)) {
      position.x = startX + dx;
      moved = true;
    }
    if (dz !== 0 && !this.blockedAt(position.x, startZ + dz)) {
      position.z = startZ + dz;
      moved = true;
    }
    if (moved) return;
    // 两轴都被挡：退半步再试，避免正好卡在树缝夹角里完全动不了
    if (!this.blockedAt(startX + dx * 0.5, startZ + dz * 0.5)) {
      position.x = startX + dx * 0.5;
      position.z = startZ + dz * 0.5;
    }
  }

  /** 角色动画：走路时四肢反相摆动 + 身体前倾 + 轻微摇摆，站立时呼吸起伏。 */
  private updateMemberAnim(member: PartyMember, dt: number): void {
    if (!member.alive || !member.unlocked) {
      member.mesh.position.y = 0;
      return;
    }
    const dx = member.mesh.position.x - member.lastX;
    const dz = member.mesh.position.z - member.lastZ;
    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    member.lastX = member.mesh.position.x;
    member.lastZ = member.mesh.position.z;
    const moving = speed > 0.5;

    // 跟随者面向实际移动方向（激活角色由 moveMember 设定朝向）
    if (moving && this.active && member !== this.active) {
      member.mesh.rotation.y = Math.atan2(dx, dz);
    }

    member.walkPhase += dt * (moving ? 10.5 : 2.2);
    const settle = (pivot: THREE.Object3D, target: number): void => {
      pivot.rotation.x += (target - pivot.rotation.x) * Math.min(1, dt * 10);
    };
    if (moving) {
      const swing = Math.sin(member.walkPhase);
      member.armLeft.rotation.x = swing * 0.6;
      member.armRight.rotation.x = -swing * 0.6;
      member.legLeft.rotation.x = -swing * 0.65;
      member.legRight.rotation.x = swing * 0.65;
      member.mesh.position.y = Math.abs(Math.sin(member.walkPhase)) * 0.09;
      member.torso.rotation.x = 0.08;
      member.mesh.rotation.z = Math.sin(member.walkPhase * 0.5) * 0.03;
    } else {
      settle(member.armLeft, Math.sin(member.walkPhase) * 0.05);
      settle(member.armRight, -Math.sin(member.walkPhase) * 0.05);
      settle(member.legLeft, 0);
      settle(member.legRight, 0);
      member.mesh.position.y = Math.sin(member.walkPhase) * 0.02 + 0.02;
      member.torso.rotation.x += (0 - member.torso.rotation.x) * Math.min(1, dt * 6);
      member.mesh.rotation.z += (0 - member.mesh.rotation.z) * Math.min(1, dt * 6);
    }
  }

  private updateParty(dt: number): void {
    for (const member of this.members) {
      if (!member.unlocked || !member.alive) continue;
      member.cooldown = Math.max(0, member.cooldown - dt);
      member.skillCooldown = Math.max(0, member.skillCooldown - dt);
      member.shield = Math.max(0, member.shield - dt);
      this.updateMemberAnim(member, dt);

      if (this.active && member !== this.active) {
        this.tmp.copy(this.active.mesh.position).add(member.followOffset);
        member.mesh.position.lerp(this.tmp, Math.min(1, dt * 4));
      }

      const target = this.findNearestEnemy(member.mesh.position, member.def.range);
      if (target) this.tryAttack(member, target);

      // 技能冷却好后由 AI 自动施放（手动按钮/K 键仍然可用）
      if (member.skillCooldown <= 0) this.tryAutoSkill(member);
    }
  }

  private updateEnemies(dt: number): void {
    const playerPos = this.active?.mesh.position ?? START;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      // 迷雾里的敌人整体隐藏（模型 + 头顶血条）。
      // 判定不能只看「离玩家多远」：已经吹开云的区域，怪物走到视野边缘也该一直看得见，
      // 首领更不该因为玩家退开两步就凭空消失。
      const near = enemy.mesh.position.distanceTo(playerPos) < FOG_REVEAL + 2.5;
      if (near) enemy.seen = true;
      const revealed =
        near ||
        (enemy.isBoss && enemy.seen) ||
        this.isExplored(enemy.mesh.position.x, enemy.mesh.position.z);
      enemy.mesh.visible = revealed;
      enemy.barGroup.visible = revealed;

      // 浮空敌人轻微上下漂浮
      if (enemy.type === 'wisp') {
        enemy.mesh.position.y = 0.18 + Math.sin(this.time * 3 + enemy.bobPhase) * 0.12;
      }

      enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      enemy.tauntTimer = Math.max(0, enemy.tauntTimer - dt);
      enemy.windUp = 0;
      this.updateEnemyAnim(enemy, dt);
      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
        const baseScale = ENEMIES[enemy.type].scale;
        enemy.mesh.scale.setScalar(baseScale * (1 + enemy.hitFlash * 0.35));
      }

      // 头顶悬浮血条跟随
      enemy.barGroup.position.set(
        enemy.mesh.position.x,
        1.6 * ENEMIES[enemy.type].scale + 0.45 + enemy.mesh.position.y * 0.5,
        enemy.mesh.position.z,
      );
      const hpRatio = Math.max(0, enemy.hp / enemy.maxHp);
      enemy.barFill.scale.x = Math.max(0.02, (enemy.isBoss ? 1.86 : 1.01) * hpRatio);
      enemy.barFillMaterial.color.setHex(hpRatio > 0.5 ? 0xff5340 : hpRatio > 0.25 ? 0xff8a3c : 0xffd23c);

      let target = this.findNearestMember(enemy.mesh.position);
      if (enemy.tauntTimer > 0 && enemy.tauntTarget?.alive) target = enemy.tauntTarget;
      const distance = target ? enemy.mesh.position.distanceTo(target.mesh.position) : Infinity;

      // 未激活：绕出生点巡逻，玩家进入警戒半径才追击
      if (!enemy.aggro) {
        this.updatePatrol(enemy, dt);
        const aggroRadius = enemy.isBoss ? AGGRO_RADIUS_BOSS : AGGRO_RADIUS;
        if (target && distance < aggroRadius) {
          enemy.aggro = true;
          this.addEffect(enemy.mesh.position, 0xff6a4a, 0.55);
        }
        continue;
      }

      // 追击中但玩家跑远：脱战，走回出生点继续巡逻
      if (distance > DEAGGRO_RADIUS && !(enemy.tauntTimer > 0)) {
        enemy.aggro = false;
        enemy.patrolTimer = 0;
        this.moveEnemyToward(enemy, enemy.home, dt);
        if (enemy.mesh.position.distanceTo(enemy.home) < 0.6) {
          enemy.mesh.rotation.y += dt * 1.5;
        }
        continue;
      }
      if (!target) continue;

      const speedScale = enemy.slowTimer > 0 ? 0.5 : 1;
      enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
      const def = ENEMIES[enemy.type];

      // 进入攻击距离后，冷却最后 0.45 秒抬臂/涨杖，给玩家一个“要出手了”的预告
      if (distance <= enemy.range + 0.5 && enemy.attackTimer > 0) {
        enemy.windUp = enemy.attackTimer < WINDUP_TIME ? 1 - enemy.attackTimer / WINDUP_TIME : 0;
      }

      if (def.ranged) {
        if (distance > enemy.range) {
          this.moveEnemyToward(enemy, target.mesh.position, dt, speedScale);
        } else if (distance < 3.5) {
          this.tmp.copy(enemy.mesh.position).sub(target.mesh.position).normalize();
          enemy.mesh.position.addScaledVector(this.tmp, enemy.speed * speedScale * dt * 0.8);
        } else if (enemy.attackTimer <= 0) {
          this.spawnEnemyCast(enemy, 0xc37bff);
          this.spawnProjectile(enemy.mesh.position, target, enemy.atk, false, 0xc37bff, 1.35);
          enemy.attackTimer = enemy.cooldown;
        }
      } else if (distance > enemy.range) {
        this.moveEnemyToward(enemy, target.mesh.position, dt);
      } else if (enemy.attackTimer <= 0) {
        this.damageMember(target, enemy.atk);
        enemy.attackTimer = enemy.cooldown;
        // 首领近战砸地：双臂高举砸下（动画由 slamTimer 驱动）+ 白热爆闪 + 双层地裂环 + 碎石 + 震屏
        if (enemy.isBoss) {
          enemy.slamTimer = 0.5;
          this.spawnBossSlam(target.mesh.position, ENEMIES[enemy.type].accent);
        } else {
          this.spawnEnemyStrike(target.mesh.position, ENEMIES[enemy.type].accent);
        }
      }

      if (enemy.isBoss && !this.bossSummoned && enemy.hp <= enemy.maxHp * 0.5) {
        this.bossSummoned = true;
        // 召唤仪式：紫色法阵扩散 + 火花 + 震屏，随后两只藤蔓偶从法阵两侧爬出
        const ritualAccent = ENEMIES[enemy.type].accent;
        this.spawnFlash(this.effectGeometry, 0xb18fe8, enemy.mesh.position, {
          base: 1.0,
          growth: 4.2,
          life: 0.8,
          offsetY: 0.35,
          opacity: 0.6,
        });
        this.spawnFlash(this.effectGeometry, ritualAccent, enemy.mesh.position, {
          base: 0.7,
          growth: 2.8,
          life: 0.6,
          offsetY: 0.3,
          opacity: 0.8,
        });
        this.spawnSparks(enemy.mesh.position, 0xb18fe8, 16, 5.5);
        this.shake = 0.4;
        enemy.slamTimer = 0.8;
        const leftSpawn = new THREE.Vector3(enemy.mesh.position.x - 2, 0, enemy.mesh.position.z + 1);
        const rightSpawn = new THREE.Vector3(enemy.mesh.position.x + 2, 0, enemy.mesh.position.z + 1);
        this.spawnEnemy('wisp', leftSpawn, null);
        this.spawnEnemy('wisp', rightSpawn, null);
        this.addEffect(leftSpawn, 0xb18fe8, 0.8);
        this.addEffect(rightSpawn, 0xb18fe8, 0.8);
        this.setStatus(`${ENEMIES[enemy.type].name}开始召唤藤蔓偶`, 2);
      }
    }
  }

  /** 巡逻：围绕出生点慢速游走，定时换目标（只在可行走区域内选点）。 */
  private updatePatrol(enemy: Enemy, dt: number): void {
    enemy.patrolTimer -= dt;
    if (enemy.patrolTimer <= 0 || !enemy.patrolTarget) {
      let target: THREE.Vector3 | null = null;
      for (let tries = 0; tries < 8; tries++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = enemy.isBoss ? 2.2 + Math.random() * 2.4 : 1.4 + Math.random() * 2.2;
        const candidate = new THREE.Vector3(
          enemy.home.x + Math.cos(angle) * radius,
          0,
          enemy.home.z + Math.sin(angle) * radius,
        );
        if (this.insideWalkable(candidate.x, candidate.z)) {
          target = candidate;
          break;
        }
      }
      enemy.patrolTarget = target;
      enemy.patrolTimer = 2.5 + Math.random() * 2.5;
    }
    if (!enemy.patrolTarget) return;
    if (enemy.mesh.position.distanceTo(enemy.patrolTarget) < 0.4) return;
    this.moveEnemyToward(enemy, enemy.patrolTarget, dt, enemy.isBoss ? 0.5 : 0.4);
  }

  /** 巢穴水晶：未净化时旋转 + 浮动，远远就能看出"还活着"。 */
  private updateNestVisuals(dt: number): void {
    for (const nest of this.nests) {
      if (nest.cleared) continue;
      nest.crystal.rotation.y += dt * 0.9;
      nest.crystal.position.y = 1.15 + Math.sin(this.time * 2 + nest.index * 2.1) * 0.09;
    }
  }

  /** 开局即在场：每个巢穴的守卫直接布好，平时巡逻，靠近才追。 */
  private spawnAllNestEnemies(): void {
    for (const nest of this.nests) {
      if (nest.spawned || nest.cleared) continue;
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
    }
  }

  private spawnProjectile(
    from: THREE.Vector3,
    target: Enemy | PartyMember,
    damage: number,
    fromPlayer: boolean,
    color = fromPlayer ? 0xffd98a : 0xc37bff,
    size = 1.25,
  ): void {
    const mesh = new THREE.Mesh(this.projectileGeometry, this.projectileMaterial(color));
    mesh.position.copy(from);
    mesh.position.y += 0.75;
    mesh.scale.setScalar(size);
    // 外层加一枚加色光晕：弹丸在云层和地面上都看得见，不再是一个紫色小球。
    // 光晕是 mesh 的子节点，会跟着 size 一起放大，1.2 已经够亮，再大就把怪物整个糊住。
    const glow = new THREE.Sprite(this.projectileGlowMaterial(color));
    glow.scale.setScalar(1.2);
    mesh.add(glow);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      target,
      damage,
      speed: 11,
      color,
      life: 3,
      trailTimer: 0,
    });
  }

  /** 弹道材质按角色配色缓存，避免每个弹丸都新建材质。 */
  private projectileMaterial(color: number): THREE.MeshBasicMaterial {
    let material = this.projectileMaterialCache.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color });
      this.projectileMaterialCache.set(color, material);
      this.disposables.push(material);
    }
    return material;
  }

  /** 弹丸外层的加色光晕材质，按颜色缓存。 */
  private projectileGlowMaterial(color: number): THREE.SpriteMaterial {
    let material = this.projectileGlowCache.get(color);
    if (!material) {
      material = new THREE.SpriteMaterial({
        map: this.getGlowTexture(),
        color,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.projectileGlowCache.set(color, material);
      this.disposables.push(material);
    }
    return material;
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
        this.spawnImpact(projectile.mesh.position, projectile.color, 1);
        if (target.kind === 'enemy') {
          this.playAt('arrowHit', projectile.mesh.position, 0.45);
          this.damageEnemy(target, projectile.damage);
        } else {
          this.damageMember(target, projectile.damage);
        }
        projectile.mesh.removeFromParent();
        this.projectiles.splice(index, 1);
        continue;
      }
      projectile.mesh.position.addScaledVector(direction.normalize(), projectile.speed * dt);
      // 弹道拖尾：高速飞行时沿途洒下小火花
      projectile.trailTimer -= dt;
      if (projectile.trailTimer <= 0) {
        projectile.trailTimer = 0.05;
        this.spawnSparks(projectile.mesh.position, projectile.color, 1, 0.5);
      }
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
      if (!effect.fixed) effect.mesh.scale.setScalar(effect.base + progress * effect.growth);
      if (effect.vy) effect.mesh.position.y += effect.vy * dt;
      if (effect.spin) effect.mesh.rotation.y += dt * effect.spin;
      effect.material.opacity = 0.9 * (1 - progress);
      if (effect.life <= 0) {
        effect.mesh.removeFromParent();
        effect.material.dispose();
        this.effects.splice(index, 1);
      }
    }
    for (let index = this.sparks.length - 1; index >= 0; index--) {
      const spark = this.sparks[index];
      spark.life -= dt;
      spark.mesh.position.addScaledVector(spark.velocity, dt);
      spark.velocity.y -= 7 * dt;
      spark.velocity.multiplyScalar(1 - 1.6 * dt);
      const scale = Math.max(0.05, spark.life / spark.maxLife);
      spark.mesh.scale.setScalar(scale);
      if (spark.life <= 0) {
        spark.mesh.removeFromParent();
        this.sparks.splice(index, 1);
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
      // 远程：角色配色的弹丸 + 出手时枪口闪光，每个职业飞行物颜色/大小不同
      this.sfx.play('shot', 0.4);
      this.spawnProjectile(
        member.mesh.position,
        target,
        damage,
        true,
        member.def.color,
        member.def.range > 6 ? 1.1 : 1.45,
      );
      this.spawnFlash(this.effectGeometry, member.def.color, member.mesh.position, {
        base: 0.22,
        growth: 0.18,
        life: 0.15,
        offsetY: 0.85,
        opacity: 0.8,
      });
    } else {
      // 近战：角色配色的斩击痕 + 火花，一眼能看出是谁在打
      this.sfx.play('swing', 0.3);
      this.playAt('hit', target.mesh.position, 0.5);
      this.spawnSlash(target.mesh.position, member.def.color, 2, 1.1);
      this.spawnSparks(target.mesh.position, member.def.color, 4, 2.8);
      this.damageEnemy(target, damage);
    }
  }

  private useSkill(): void {
    const member = this.active;
    if (!member) return;
    this.castSkill(member, true);
  }

  /** 释放技能。announce 控制是否在状态栏播报（手动施放或当前角色自动施放时播报）。 */
  private castSkill(member: PartyMember, announce: boolean): void {
    if (!member.alive || member.skillCooldown > 0) return;
    member.skillCooldown = member.def.skillCooldown * (1 - Math.min(0.5, member.gearSkill));
    const power = member.def.atk + member.gearAtk + (this.progress.level - 1) * 2;
    const speak = (text: string, duration: number): void => {
      if (announce) this.setStatus(text, duration);
    };

    // 每个角色先播自己的专属技能视觉
    this.spawnSkillVisual(member);
    this.sfx.play('skill', 0.5);

    switch (member.def.skill) {
      case 'shield': {
        member.shield = 4;
        speak('盾墙：4 秒内减伤 50%', 2);
        return;
      }
      case 'volley': {
        const target = this.findNearestEnemy(member.mesh.position, 12);
        if (!target) return;
        // 三支金色箭矢先后射出（伤害由下面的范围结算）
        for (let index = -1; index <= 1; index++) {
          this.tmp.copy(member.mesh.position);
          this.tmp.x += index * 0.35;
          this.tmp.z += index * 0.2;
          this.spawnProjectile(this.tmp, target, 0, true, 0xffc857, 1.5);
        }
        this.addEffect(target.mesh.position, 0xffc857, 1.4);
        this.spawnSlash(target.mesh.position, 0xffc857, 3, 2.2);
        for (const enemy of this.enemies) {
          if (enemy.alive && enemy.mesh.position.distanceTo(target.mesh.position) <= 3.5) {
            this.damageEnemy(enemy, power * 2.2);
          }
        }
        speak('穿透箭命中目标区域', 2);
        return;
      }
      case 'meteor': {
        for (const enemy of this.enemies) {
          if (enemy.alive && enemy.mesh.position.distanceTo(member.mesh.position) <= 5) {
            this.damageEnemy(enemy, power * 2.8);
          }
        }
        speak('灰烬爆清空周围敌人', 2);
        return;
      }
      case 'heal': {
        const healed = power * 1.6;
        for (const other of this.members) {
          if (!other.unlocked || !other.alive) continue;
          other.hp = Math.min(other.maxHp, other.hp + healed);
        }
        speak('治疗光环：全队回复生命', 2);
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
        speak('霜铃：减速周围敌人 3 秒', 2);
        return;
      }
      case 'shadow': {
        const target = this.findNearestEnemy(member.mesh.position, 4);
        if (!target) return;
        this.damageEnemy(target, power * 3.4);
        speak('背刺：重创最近敌人', 2);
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
        speak('星轨射击：狙击血量最高敌人', 2);
        return;
      }
      case 'taunt': {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (enemy.mesh.position.distanceTo(member.mesh.position) <= 7) {
            enemy.tauntTarget = member;
            enemy.tauntTimer = 4;
            enemy.aggro = true;
          }
        }
        member.shield = 2;
        speak('嘲讽：敌人被吸引 4 秒', 2);
        return;
      }
    }
  }

  /** 自动施放条件：够到目标 / 队友需要帮助才放，避免开局空放。 */
  private tryAutoSkill(member: PartyMember): void {
    switch (member.def.skill) {
      case 'shield':
        if (member.shield <= 0 && member.hp < member.maxHp * 0.65) this.castSkill(member, member === this.active);
        return;
      case 'volley':
        if (this.findNearestEnemy(member.mesh.position, 12)) this.castSkill(member, member === this.active);
        return;
      case 'meteor':
        if (this.countEnemiesNear(member.mesh.position, 5) >= 2 || this.bossNear(member.mesh.position, 5)) {
          this.castSkill(member, member === this.active);
        }
        return;
      case 'heal':
        if (this.members.some((other) => other.unlocked && other.alive && other.hp < other.maxHp * 0.7)) {
          this.castSkill(member, member === this.active);
        }
        return;
      case 'frost':
        if (this.countEnemiesNear(member.mesh.position, 5.5) >= 2 || this.bossNear(member.mesh.position, 5.5)) {
          this.castSkill(member, member === this.active);
        }
        return;
      case 'shadow':
        if (this.findNearestEnemy(member.mesh.position, 4)) this.castSkill(member, member === this.active);
        return;
      case 'snipe':
        if (this.findNearestEnemy(member.mesh.position, 13)) this.castSkill(member, member === this.active);
        return;
      case 'taunt':
        if (this.countEnemiesNear(member.mesh.position, 7) >= 2 || this.bossNear(member.mesh.position, 7)) {
          this.castSkill(member, member === this.active);
        }
        return;
    }
  }

  private countEnemiesNear(origin: THREE.Vector3, range: number): number {
    let count = 0;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (enemy.mesh.position.distanceToSquared(origin) <= range * range) count += 1;
    }
    return count;
  }

  private bossNear(origin: THREE.Vector3, range: number): boolean {
    return this.enemies.some(
      (enemy) => enemy.alive && enemy.isBoss && enemy.mesh.position.distanceToSquared(origin) <= range * range,
    );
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

    // 头顶悬浮血条：深色底 + 血量条，始终面向相机，不随怪物缩放
    const barGroup = new THREE.Group();
    const barWidth = isBoss ? 1.9 : 1.05;
    const barHeight = isBoss ? 0.2 : 0.13;
    const barBackground = new THREE.Sprite(this.barBackgroundMaterial);
    barBackground.center.set(0.5, 0.5);
    barBackground.scale.set(barWidth, barHeight, 1);
    barGroup.add(barBackground);
    const barFillMaterial = new THREE.SpriteMaterial({ color: 0xff5340 });
    const barFill = new THREE.Sprite(barFillMaterial);
    barFill.center.set(0, 0.5);
    barFill.scale.set(barWidth - 0.04, barHeight - 0.04, 1);
    barFill.position.x = -(barWidth - 0.04) / 2;
    barGroup.add(barFill);
    barGroup.position.set(position.x, 1.6 * def.scale + 0.45, position.z);
    this.scene.add(barGroup);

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
      // 所有敌人开局巡逻，玩家进入警戒半径才追击
      aggro: false,
      slowTimer: 0,
      tauntTarget: null,
      tauntTimer: 0,
      nest,
      isBoss,
      bobPhase: Math.random() * Math.PI * 2,
      home: position.clone(),
      patrolTarget: null,
      patrolTimer: Math.random() * 2,
      barGroup,
      barFill,
      barFillMaterial,
      parts: {
        body: mesh.getObjectByName('body'),
        armL: mesh.getObjectByName('armL'),
        armR: mesh.getObjectByName('armR'),
        legL: mesh.getObjectByName('legL'),
        legR: mesh.getObjectByName('legR'),
        orbit: mesh.getObjectByName('orbit'),
        orb: mesh.getObjectByName('orb'),
      },
      walkPhase: Math.random() * Math.PI * 2,
      lastX: position.x,
      lastZ: position.z,
      slamTimer: 0,
      windUp: 0,
      seen: false,
    };
    this.enemies.push(enemy);
    if (enemy.isBoss) {
      this.boss = enemy;
      this.bossWrap.hidden = false;
    }
    if (nest) nest.enemiesAlive += 1;
  }

  /** 怪物动画：走路四肢摆动，悬浮体摇摆，boss 待机呼吸 + 环绕碎石旋转。 */
  private updateEnemyAnim(enemy: Enemy, dt: number): void {
    const dx = enemy.mesh.position.x - enemy.lastX;
    const dz = enemy.mesh.position.z - enemy.lastZ;
    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    enemy.lastX = enemy.mesh.position.x;
    enemy.lastZ = enemy.mesh.position.z;
    const moving = speed > 0.25;
    enemy.walkPhase += dt * (moving ? 8.5 : 2);
    const { body, armL, armR, legL, legR, orbit } = enemy.parts;

    if (legL && legR) {
      const swing = moving ? Math.sin(enemy.walkPhase) * 0.55 : 0;
      legL.rotation.x += (swing - legL.rotation.x) * Math.min(1, dt * 10);
      legR.rotation.x += (-swing - legR.rotation.x) * Math.min(1, dt * 10);
    }
    if (armL && armR) {
      const swing = moving ? Math.sin(enemy.walkPhase) * 0.4 : Math.sin(enemy.walkPhase) * 0.12;
      armL.rotation.x += (swing - armL.rotation.x) * Math.min(1, dt * 8);
      armR.rotation.x += (-swing - armR.rotation.x) * Math.min(1, dt * 8);
    }
    // 出手预告：冷却尾声抬臂（远程举杖、近战举爪），出手瞬间落回，读起来像“起手—放出”
    if (enemy.windUp > 0) {
      const raise = -1.3 * enemy.windUp;
      if (armR) armR.rotation.x += (raise - armR.rotation.x) * Math.min(1, dt * 14);
      if (armL && enemy.type === 'wraith') armL.rotation.x += (raise - armL.rotation.x) * Math.min(1, dt * 14);
    }
    // 杖顶水晶随蓄力放大并加速自转，是远程怪最直接的“要打了”信号
    const orb = enemy.parts.orb;
    if (orb) {
      const charge = enemy.cooldown > 0 ? Math.max(0, 1 - enemy.attackTimer / enemy.cooldown) : 0;
      const pulse = 1 + Math.sin(this.time * 14) * 0.14 * charge;
      orb.scale.setScalar((0.6 + charge * 0.7) * pulse);
      orb.rotation.y += dt * (1.6 + charge * 5.5);
    }
    if (body) {
      // 待机呼吸：整体躯干轻微起伏；悬浮体（幽火/鬼影）摇摆
      const breathe = 1 + Math.sin(enemy.walkPhase) * (moving ? 0.03 : 0.045);
      body.scale.y = breathe;
      if (enemy.type === 'wisp' || enemy.type === 'wraith') {
        body.rotation.z = Math.sin(enemy.walkPhase * 0.7) * 0.08;
      }
    }
    if (orbit) {
      orbit.rotation.y += dt * 1.6;
      orbit.rotation.x = Math.sin(this.time * 0.8) * 0.18;
    }
    // boss 走路沉重感：慢频上下起伏 + 落步摇摆；砸地时双臂高举砸下
    if (enemy.isBoss) {
      enemy.mesh.position.y = moving
        ? Math.abs(Math.sin(enemy.walkPhase * 0.6)) * 0.12
        : Math.sin(enemy.walkPhase * 0.5) * 0.03;
      enemy.mesh.rotation.z = moving ? Math.sin(enemy.walkPhase * 0.6) * 0.035 : 0;
      enemy.slamTimer = Math.max(0, enemy.slamTimer - dt);
      const slamT = enemy.slamTimer;
      const slamSwing = slamT > 0 ? (slamT > 0.3 ? -1.9 : -1.9 + ((0.3 - slamT) / 0.3) * 2.4) : 0;
      if (armL) armL.rotation.x = slamSwing;
      if (armR) armR.rotation.x = slamSwing;
    }
  }

  private moveEnemyToward(enemy: Enemy, target: THREE.Vector3, dt: number, speedScale = 1): void {
    this.tmp.copy(target).sub(enemy.mesh.position);
    this.tmp.y = 0;
    const distance = this.tmp.length();
    if (distance < 0.01) return;
    this.tmp.normalize();
    this.slideOnMap(enemy.mesh.position, this.tmp.x * enemy.speed * speedScale * dt, this.tmp.z * enemy.speed * speedScale * dt);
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
    enemy.barGroup.removeFromParent();
    enemy.barFillMaterial.dispose();
    this.kills += 1;
    this.gainXp(ENEMIES[enemy.type].xp);

    // 死亡爆裂：专属色冲击环 + 火花
    const accent = ENEMIES[enemy.type].accent;
    this.addEffect(enemy.mesh.position, accent, enemy.isBoss ? 2.6 : 1.1);
    this.spawnSparks(enemy.mesh.position, 0xfff3c8, enemy.isBoss ? 18 : 6, enemy.isBoss ? 6 : 3.4);
    if (enemy.isBoss) this.shake = Math.max(this.shake, 0.9);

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
    this.sfx.play('hurt', 0.85);
    this.spawnSparks(member.mesh.position, 0xff8a70, 3, 2.2);
    this.shake = Math.max(this.shake, 0.25);

    if (member.hp > 0) return;
    member.hp = 0;
    member.alive = false;
    member.mesh.visible = false;
    if (member === this.active) this.switchToNext();
  }

  private clearNest(nest: Nest): void {
    nest.cleared = true;
    nest.crystal.visible = false;
    this.playAt('nest', nest.position, 0.8);
    this.clearedNests += 1;
    this.setStatus(`巢穴已净化 ${this.clearedNests}/${this.nests.length}`, 2.4);
    if (this.clearedNests === this.nests.length) this.openGate();
  }

  private openGate(): void {
    this.gateOpen = true;
    if (this.gateBarrier) this.gateBarrier.visible = false;
    const zone = ZONES[this.runZone] ?? ZONES[0];
    const bossPosition = new THREE.Vector3(0, 0, -37.5);
    this.spawnEnemy(zone.boss, bossPosition, null);
    // 首领登场是全局事件：不按距离衰减，远处也要听见这声咆哮
    this.sfx.play('bossRoar', 0.95);
    // 出场演出：地面上三重冲击环扩散 + 火花四射 + 屏幕震动
    const accent = ENEMIES[zone.boss].accent;
    this.spawnFlash(this.effectGeometry, accent, bossPosition, {
      base: 1.2,
      growth: 5.5,
      life: 0.7,
      offsetY: 0.5,
      opacity: 0.5,
    });
    this.spawnFlash(this.effectGeometry, 0xffe08a, bossPosition, {
      base: 0.6,
      growth: 3.6,
      life: 0.5,
      offsetY: 0.45,
      opacity: 0.7,
    });
    this.spawnSparks(bossPosition, accent, 20, 6.5);
    this.shake = 0.55;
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
      this.sfx.play('levelUp', 0.75);
      if (this.active?.alive) this.addEffect(this.active.mesh.position, 0xffd76a, 1.5);
    }
    saveProgress(this.progress);
  }

  private getEffectMaterial(color: number): THREE.MeshBasicMaterial {
    let material = this.effectMaterials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      this.effectMaterials.set(color, material);
      this.disposables.push(material);
    }
    return material;
  }

  /** 技能/事件主特效：空中光爆球快速膨胀渐隐 + 一圈火花，不再使用地面圆环。 */
  private addEffect(position: THREE.Vector3, color: number, scale = 1): void {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });

    const flash = new THREE.Mesh(this.effectGeometry, material);
    flash.position.copy(position);
    flash.position.y += 0.9;
    this.scene.add(flash);
    this.effects.push({ mesh: flash, material, life: 0.3, maxLife: 0.3, base: 0.25 * scale, growth: 1.6 * scale, spin: 1.5 });

    // 贴地冲击环：命中反馈更清晰
    this.spawnFlash(this.ringGeometry, color, position, {
      base: 0.22 * scale,
      growth: 0.8 * scale,
      life: 0.3,
      offsetY: 0.12,
      rotationX: -Math.PI / 2,
      opacity: 0.6,
    });

    this.spawnSparks(position, color, Math.round(9 * scale), 3.8 * scale);
  }

  /** 向四周溅射的小火花，用于命中、弹道拖尾等高频场合。 */
  /** 通用一次性特效：任意几何体 + 独立材质，支持缩放/上浮下落/旋转/固定形状。 */
  private spawnFlash(
    geometry: THREE.BufferGeometry,
    color: number,
    position: THREE.Vector3,
    options: {
      base?: number;
      growth?: number;
      life?: number;
      spin?: number;
      vy?: number;
      offsetY?: number;
      opacity?: number;
      rotationX?: number;
      rotationY?: number;
      rotationZ?: number;
      scaleX?: number;
      scaleY?: number;
      scaleZ?: number;
      map?: THREE.Texture;
      additive?: boolean;
    } = {},
  ): void {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: options.opacity ?? 0.9,
      // 没有贴图时不要传 map: undefined，否则 three 每次都会打一条警告
      ...(options.map ? { map: options.map } : {}),
      ...(options.additive
        ? { blending: THREE.AdditiveBlending, depthWrite: false }
        : {}),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.position.y += options.offsetY ?? 0.9;
    mesh.rotation.set(options.rotationX ?? 0, options.rotationY ?? 0, options.rotationZ ?? 0);
    const base = options.base ?? 1;
    mesh.scale.set(
      base * (options.scaleX ?? 1),
      base * (options.scaleY ?? 1),
      base * (options.scaleZ ?? 1),
    );
    this.scene.add(mesh);
    const life = options.life ?? 0.35;
    this.effects.push({
      mesh,
      material,
      life,
      maxLife: life,
      base,
      growth: options.growth ?? 0,
      spin: options.spin ?? 0,
      vy: options.vy,
      // 非等比缩放的形状（光束等）不再套用等比缩放动画
      fixed: options.scaleX !== undefined || options.scaleY !== undefined || options.scaleZ !== undefined,
    });
  }

  /** 命中斩击痕：角色配色的细长条，随机朝向，快速消散。 */
  private spawnSlash(position: THREE.Vector3, color: number, count = 2, length = 1.2): void {
    for (let index = 0; index < count; index++) {
      const angle = Math.random() * Math.PI;
      this.spawnFlash(this.slashGeometry, color, position, {
        base: length,
        growth: 0.5,
        life: 0.18 + Math.random() * 0.1,
        offsetY: 0.5 + Math.random() * 0.8,
        rotationY: angle,
        rotationZ: angle * 0.9 - 0.4,
        opacity: 0.95,
      });
    }
  }

  /** 弹着点：光爆 + 贴地冲击环 + 碎片 + 火星，四种元素凑齐才像“炸开”。 */
  private spawnImpact(position: THREE.Vector3, color: number, scale = 1): void {
    this.spawnFlash(this.effectGeometry, color, position, {
      base: 0.3 * scale,
      growth: 1.4 * scale,
      life: 0.24,
      offsetY: 0.6 * scale,
      opacity: 0.9,
    });
    this.spawnFlash(this.ringGeometry, color, position, {
      base: 0.26 * scale,
      growth: 1.05 * scale,
      life: 0.34,
      offsetY: 0.12,
      rotationX: -Math.PI / 2,
      opacity: 0.75,
    });
    this.spawnFlash(this.glowPlaneGeometry, color, position, {
      map: this.getGlowTexture(),
      additive: true,
      base: 0.75 * scale,
      growth: 0.6 * scale,
      life: 0.28,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.8,
    });
    for (let index = 0; index < 3; index++) {
      this.spawnFlash(this.shardGeometry, color, position, {
        base: 0.5 * scale,
        growth: -0.24,
        life: 0.36,
        offsetY: 0.65 * scale,
        vy: 2.4,
        spin: 7,
        opacity: 0.85,
      });
    }
    this.spawnSparks(position, color, Math.round(6 * scale), 3.4 * scale);
  }

  /**
   * 特效配色：怪物的 accent 大多是深色（深绿 / 暗紫 / 土灰），
   * 直接拿去当自发光用会糊成一摊泥，先在色相不变的前提下往白里提。
   */
  private glowColor(color: number, amount: number): number {
    const tint = this.tmpColor.set(color);
    tint.r += (1 - tint.r) * amount;
    tint.g += (1 - tint.g) * amount;
    tint.b += (1 - tint.b) * amount;
    return tint.getHex();
  }

  /** 首领砸地：白热爆闪 + 双层地裂环 + 贴地光池 + 崩起的碎石 + 两组火星。 */
  private spawnBossSlam(impact: THREE.Vector3, accentColor: number): void {
    const accent = this.glowColor(accentColor, 0.5);
    const hot = this.glowColor(accentColor, 0.85);
    const ground = this.tmp.copy(impact);
    this.addEffect(impact, accent, 1.3);
    // 砸下去的那一下：白热核心先闪，短而亮
    this.spawnFlash(this.effectGeometry, hot, impact, {
      base: 0.55,
      growth: 1.7,
      life: 0.16,
      offsetY: 0.35,
      opacity: 0.95,
      additive: true,
    });
    // 外层地裂环：敌色，加色混合，向外炸开
    this.spawnFlash(this.ringGeometry, accent, impact, {
      base: 0.85,
      growth: 3.9,
      life: 0.52,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.95,
      additive: true,
    });
    // 内层白热环：慢半拍，做出冲击波拖尾
    this.spawnFlash(this.ringGeometry, hot, impact, {
      base: 0.42,
      growth: 2.3,
      life: 0.7,
      offsetY: 0.06,
      rotationX: -Math.PI / 2,
      opacity: 0.6,
      additive: true,
    });
    // 贴地光池：让被砸中的那块地面亮起来，俯视视角下最抓眼
    this.spawnFlash(this.glowPlaneGeometry, accent, impact, {
      map: this.getGlowTexture(),
      additive: true,
      base: 2.2,
      growth: 1.5,
      life: 0.46,
      offsetY: 0.03,
      rotationX: -Math.PI / 2,
      opacity: 0.55,
    });
    // 碎石：从砸点四周崩起来再落回
    for (let index = 0; index < 4; index++) {
      this.spawnFlash(this.shardGeometry, accentColor, ground, {
        base: 0.7,
        growth: -0.32,
        life: 0.5,
        offsetY: 0.35,
        vy: 3.2,
        spin: 6,
        opacity: 0.9,
      });
      ground.x += Math.random() * 1.5 - 0.75;
      ground.z += Math.random() * 1.5 - 0.75;
    }
    this.spawnSparks(impact, 0xc2ad8c, 12, 4.8);
    this.spawnSparks(impact, hot, 10, 4.2);
    this.sfx.play('slam', 0.95);
    this.shake = 0.32;
  }

  /** 怪物抬手出手：杖顶一团光爆 + 向外炸开的魔法环 + 脚下微光，给弹道一个明确起点。 */
  private spawnEnemyCast(enemy: Enemy, color: number): void {
    const hot = this.glowColor(color, 0.7);
    const glow = this.glowColor(color, 0.35);
    const head = this.tmp.copy(enemy.mesh.position);
    head.y += 1.05;
    this.spawnFlash(this.effectGeometry, hot, head, {
      base: 0.22,
      growth: 0.75,
      life: 0.18,
      offsetY: 0,
      opacity: 1,
      additive: true,
    });
    this.spawnFlash(this.ringGeometry, glow, head, {
      base: 0.14,
      growth: 0.72,
      life: 0.26,
      offsetY: 0,
      rotationX: -Math.PI / 2,
      opacity: 0.75,
      additive: true,
    });
    this.spawnFlash(this.glowPlaneGeometry, glow, enemy.mesh.position, {
      map: this.getGlowTexture(),
      additive: true,
      base: 0.8,
      growth: 0.5,
      life: 0.3,
      offsetY: 0.06,
      rotationX: -Math.PI / 2,
      opacity: 0.45,
    });
    this.spawnSparks(head, hot, 4, 1.6);
    this.playAt('enemyCast', enemy.mesh.position, 0.5);
  }

  /** 怪物近战命中：爪痕 + 冲击环 + 贴地光池 + 火星 + 皮屑，被打到要有明确反馈。 */
  private spawnEnemyStrike(position: THREE.Vector3, color: number): void {
    const hot = this.glowColor(color, 0.65);
    const glow = this.glowColor(color, 0.3);
    this.spawnSlash(position, hot, 2, 0.95);
    this.spawnFlash(this.effectGeometry, hot, position, {
      base: 0.26,
      growth: 0.85,
      life: 0.16,
      offsetY: 0.5,
      opacity: 0.9,
      additive: true,
    });
    this.spawnFlash(this.ringGeometry, glow, position, {
      base: 0.24,
      growth: 1.0,
      life: 0.32,
      offsetY: 0.12,
      rotationX: -Math.PI / 2,
      opacity: 0.8,
      additive: true,
    });
    this.spawnFlash(this.glowPlaneGeometry, glow, position, {
      map: this.getGlowTexture(),
      additive: true,
      base: 0.9,
      growth: 0.55,
      life: 0.32,
      offsetY: 0.05,
      rotationX: -Math.PI / 2,
      opacity: 0.5,
    });
    this.spawnSparks(position, hot, 6, 3.2);
    for (let index = 0; index < 2; index++) {
      this.tmp.copy(position);
      this.tmp.x += Math.random() * 0.7 - 0.35;
      this.tmp.z += Math.random() * 0.7 - 0.35;
      this.spawnFlash(this.shardGeometry, color, this.tmp, {
        base: 0.42,
        growth: -0.2,
        life: 0.34,
        offsetY: 0.7,
        vy: 2.6,
        spin: 6,
        opacity: 0.85,
      });
    }
  }

  /** 地面魔法阵：扩散圆环 + 贴地光晕，技能起手式。 */
  private spawnMagicCircle(position: THREE.Vector3, color: number, radius = 1.7): void {
    this.spawnFlash(this.ringGeometry, color, position, {
      base: radius * 0.35,
      growth: radius,
      life: 0.55,
      offsetY: 0.12,
      rotationX: -Math.PI / 2,
      spin: 2.6,
      opacity: 0.85,
    });
    this.spawnFlash(this.glowPlaneGeometry, color, position, {
      map: this.getGlowTexture(),
      additive: true,
      base: radius * 0.85,
      growth: radius * 0.5,
      life: 0.55,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.55,
    });
  }

  /** 技能专属视觉：每个角色一眼能区分。 */
  private spawnSkillVisual(member: PartyMember): void {
    const position = member.mesh.position;
    switch (member.def.skill) {
      case 'shield': {
        // 守灯人：魔法阵 + 半透明护罩从脚下罩起 + 上升符文
        this.spawnMagicCircle(position, 0x8ff0d0, 1.8);
        this.spawnFlash(this.effectGeometry, 0x8ff0d0, position, {
          base: 1.4,
          growth: 0.9,
          life: 0.7,
          offsetY: 0.85,
          opacity: 0.55,
        });
        for (let index = 0; index < 5; index++) {
          this.tmp.copy(position);
          this.tmp.x += Math.cos(index * 1.9) * 0.8;
          this.tmp.z += Math.sin(index * 1.9) * 0.8;
          this.spawnFlash(this.shardGeometry, 0xbdf5df, this.tmp, {
            base: 0.7,
            life: 0.6,
            offsetY: 0.3,
            vy: 2.0,
            rotationZ: Math.random() * 0.6 - 0.3,
            opacity: 0.9,
          });
        }
        this.spawnSparks(position, 0x8ff0d0, 10, 2.6);
        return;
      }
      case 'volley': {
        // 棘弓手：金色起手阵 + 拉弓金光，箭矢本身带贯穿特效
        this.spawnMagicCircle(position, 0xe8b955, 1.2);
        for (let index = 0; index < 3; index++) {
          this.spawnFlash(this.slashGeometry, 0xffd98a, position, {
            base: 1.1,
            growth: 0.5,
            life: 0.22 + index * 0.05,
            offsetY: 0.8 + index * 0.25,
            rotationY: Math.random() * Math.PI,
            rotationZ: 0.3 + Math.random() * 0.5,
            opacity: 0.95,
          });
        }
        this.spawnSparks(position, 0xffd98a, 8, 2.6);
        return;
      }
      case 'meteor': {
        // 灰烬术士：预警法阵 + 拖尾火球天降 + 落点大爆 + 震屏
        this.spawnMagicCircle(position, 0xff9a4d, 2.1);
        this.spawnFlash(this.effectGeometry, 0xff9a4d, position, {
          base: 1.4,
          growth: -0.6,
          life: 0.32,
          offsetY: 7.5,
          vy: -24,
          opacity: 1,
        });
        for (let index = 1; index <= 3; index++) {
          this.spawnFlash(this.effectGeometry, 0xffb56b, position, {
            base: 0.55 - index * 0.1,
            life: 0.32,
            offsetY: 7.5 + index * 1.3,
            vy: -24,
            opacity: 0.7,
          });
        }
        this.spawnFlash(this.effectGeometry, 0xffd27a, position, {
          base: 0.6,
          growth: 2.2,
          life: 0.5,
          offsetY: 0.6,
          opacity: 0.95,
        });
        this.addEffect(position, 0x9a7be8, 1.7);
        this.spawnSparks(position, 0xff9a4d, 18, 5.5);
        this.shake = Math.max(this.shake, 0.22);
        return;
      }
      case 'heal': {
        // 苔语医师：生命法阵 + 翠绿治疗光球螺旋升起
        this.spawnMagicCircle(position, 0x8fd8a8, 1.9);
        for (let index = 0; index < 10; index++) {
          const angle = (index / 10) * Math.PI * 2;
          const radius = 0.5 + (index % 3) * 0.55;
          const target = this.members.find((other) => other.unlocked && other.alive) ?? member;
          this.tmp.copy(target.mesh.position);
          this.tmp.x += Math.cos(angle) * radius;
          this.tmp.z += Math.sin(angle) * radius;
          this.spawnFlash(this.effectGeometry, 0x9be8b4, this.tmp, {
            base: 0.22,
            growth: 0.1,
            life: 0.75,
            offsetY: 0.3,
            vy: 2.4,
            opacity: 0.85,
          });
        }
        this.addEffect(position, 0x8fd8a8, 1.2);
        return;
      }
      case 'frost': {
        // 霜铃祭司：冰霜法阵 + 冰晶碎片四散 + 地面冰锥
        this.spawnMagicCircle(position, 0x8fe0ff, 2.0);
        for (let index = 0; index < 10; index++) {
          const angle = (index / 10) * Math.PI * 2 + Math.random() * 0.3;
          this.tmp.copy(position);
          this.tmp.x += Math.cos(angle) * 0.9;
          this.tmp.z += Math.sin(angle) * 0.9;
          this.spawnFlash(this.shardGeometry, 0xbfe9ff, this.tmp, {
            base: 1,
            life: 0.5,
            offsetY: 0.5 + Math.random() * 0.6,
            vy: 1.6,
            rotationX: Math.random() * 0.8 - 0.4,
            rotationZ: Math.random() * 0.8 - 0.4,
            opacity: 0.95,
          });
        }
        for (let index = 0; index < 6; index++) {
          const angle = (index / 6) * Math.PI * 2;
          this.tmp.copy(position);
          this.tmp.x += Math.cos(angle) * 1.5;
          this.tmp.z += Math.sin(angle) * 1.5;
          this.spawnFlash(this.shardGeometry, 0xa9dcf5, this.tmp, {
            base: 1.3,
            life: 0.45,
            offsetY: 0.28,
            opacity: 0.8,
          });
        }
        this.addEffect(position, 0x8fe0ff, 1.2);
        return;
      }
      case 'shadow': {
        // 影刃：暗影法阵 + 目标身上紫黑多道斩痕 + 震屏微颤
        const target = this.findNearestEnemy(position, 4);
        const center = target?.mesh.position ?? position;
        this.spawnMagicCircle(center, 0xb18fe8, 1.6);
        this.spawnSlash(center, 0xd9b8ff, 5, 1.6);
        this.spawnSparks(center, 0x8a5fd0, 12, 3.4);
        this.addEffect(center, 0xb18fe8, 1.1);
        this.shake = Math.max(this.shake, 0.12);
        return;
      }
      case 'snipe': {
        // 星轨猎人：起手星光阵 + 双层星光束贯穿 + 命中星爆
        const target = this.findNearestEnemy(position, 13);
        if (target) {
          const dx = target.mesh.position.x - position.x;
          const dz = target.mesh.position.z - position.z;
          const length = Math.hypot(dx, dz);
          this.tmp.copy(position).add(target.mesh.position).multiplyScalar(0.5);
          this.tmp.y = 0;
          this.spawnFlash(this.slashGeometry, 0xbcd4ff, this.tmp, {
            base: 1,
            scaleX: length,
            scaleY: 2.6,
            scaleZ: 2.6,
            life: 0.4,
            offsetY: 0.9,
            rotationY: -Math.atan2(dz, dx),
            opacity: 1,
          });
          this.spawnFlash(this.slashGeometry, 0xffffff, this.tmp, {
            base: 1,
            scaleX: length,
            scaleY: 1.2,
            scaleZ: 1.2,
            life: 0.4,
            offsetY: 0.9,
            rotationY: -Math.atan2(dz, dx),
            opacity: 0.9,
            additive: true,
          });
          this.spawnFlash(this.effectGeometry, 0xddeaff, target.mesh.position, {
            base: 0.7,
            growth: 1.6,
            life: 0.45,
            offsetY: 0.8,
            opacity: 0.95,
          });
          this.spawnSparks(target.mesh.position, 0xbcd4ff, 16, 4.2);
        }
        this.spawnMagicCircle(position, 0xbcd4ff, 1.0);
        return;
      }
      case 'taunt': {
        // 铁誓卫士：血怒法阵 + 大冲击波 + 震屏
        this.spawnMagicCircle(position, 0xff8a5c, 2.3);
        this.spawnFlash(this.effectGeometry, 0xff8a5c, position, {
          base: 0.8,
          growth: 3.4,
          life: 0.5,
          offsetY: 0.7,
          opacity: 0.5,
        });
        this.spawnFlash(this.ringGeometry, 0xffb27a, position, {
          base: 0.6,
          growth: 2.8,
          life: 0.45,
          offsetY: 0.75,
          opacity: 0.7,
        });
        this.spawnSparks(position, 0xffb27a, 14, 3.8);
        this.shake = Math.max(this.shake, 0.18);
        return;
      }
    }
  }

  private spawnSparks(position: THREE.Vector3, color: number, count: number, speed: number): void {
    if (this.sparks.length > 150) return;
    const material = this.getEffectMaterial(color);
    for (let index = 0; index < count; index++) {
      const mesh = new THREE.Mesh(this.sparkGeometry, material);
      mesh.position.copy(position);
      mesh.position.y += 0.7;
      const angle = Math.random() * Math.PI * 2;
      const elevation = Math.random() * 0.9 + 0.15;
      const power = speed * (0.45 + Math.random() * 0.55);
      const velocity = new THREE.Vector3(
        Math.cos(angle) * Math.cos(elevation) * power,
        Math.sin(elevation) * power * 1.3,
        Math.sin(angle) * Math.cos(elevation) * power,
      );
      const life = 0.28 + Math.random() * 0.3;
      this.scene.add(mesh);
      this.sparks.push({ mesh, velocity, life, maxLife: life });
    }
  }

  private finish(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.victory = victory;
    // 收尾音压掉风声，让结算音乐单独说话
    this.sfx.stopAmbient();
    this.sfx.play(victory ? 'victory' : 'defeat', 0.9);
    this.setControlsVisible(false);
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
      this.skillText.textContent = `技能：${active.def.skillName}（全队自动施放${active.skillCooldown > 0 ? ` · ${Math.ceil(active.skillCooldown)}s` : ' · 已就绪'}）`;
      this.skillButton.textContent = active.skillCooldown > 0 ? `${Math.ceil(active.skillCooldown)}s` : `${active.def.skillName}立即施放`;
      this.skillButton.disabled = active.skillCooldown > 0;
      const loadout = this.progress.equipment[active.def.id];
      const gearNames = loadout
        ? EQUIP_SLOTS.map((slot) => itemById(loadout[slot])?.name).filter((name): name is string => Boolean(name))
        : [];
      this.gearText.textContent = gearNames.length ? `装备：${gearNames.join(' · ')}` : '装备：未穿戴';
      this.resourceText.textContent = `资源：木头 ${this.progress.resources.wood} · 石块 ${this.progress.resources.stone}（靠近可采集）`;
      const available = this.members.filter((member) => member.unlocked && member.alive).length;
      const unlocked = this.members.filter((member) => member.unlocked).length;
      this.switchButton.textContent = `切换 ${available}/${unlocked}`;
      this.switchButton.disabled = available <= 1;
    } else {
      this.hpFill.style.width = '0%';
      this.hpText.textContent = '0 / 0';
      this.gearText.textContent = '';
      this.resourceText.textContent = '';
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

  /**
   * 程序化地表：整幅 CanvasTexture 先铺一层带斑驳的林地地面，再把所有可走区域画上去——
   * 地表底色 + 大块明暗斑 + 土路基层 + 整体软边模糊 + 碎石/土壤噪点 + 沿走廊的踩踏磨损纹，
   * 再沿路缘铺一圈 3D 小石子。
   * 全幅铺底是关键：以前只画路、路外留透明，露出下面纯色的地面平面，
   * 远看就是一大片没有细节的暗色板，像一层“黑影”压在图上。
   */
  private buildRoads(zone: ZoneDef): void {
    const SIZE = 2048;
    const WORLD = FOG_HALF * 2;
    const unit = SIZE / WORLD;
    const toPx = (w: number): number => ((w + FOG_HALF) / WORLD) * SIZE;

    const base = document.createElement('canvas');
    base.width = SIZE;
    base.height = SIZE;
    const bctx = base.getContext('2d');
    const ctx = document.createElement('canvas');
    ctx.width = SIZE;
    ctx.height = SIZE;
    const out = ctx.getContext('2d');
    if (!bctx || !out) return;

    // 林地地面：本区地面色略向路色靠一点，压低“路 vs 地面”的明度差，避免地面看着像阴影
    const floor = new THREE.Color(zone.ground).lerp(new THREE.Color(zone.path), 0.2);
    const floorLight = floor.clone().lerp(new THREE.Color(0xffffff), 0.18);
    const floorDark = floor.clone().lerp(new THREE.Color(0x000000), 0.26);
    bctx.fillStyle = `#${floor.getHexString()}`;
    bctx.fillRect(0, 0, SIZE, SIZE);
    // 大块明暗：草皮/岩面的干湿与起伏，让地面不是一个死板的纯色
    for (let i = 0; i < 380; i++) {
      const cx = Math.random() * SIZE;
      const cy = Math.random() * SIZE;
      bctx.fillStyle = Math.random() < 0.5 ? floorLight.getStyle() : floorDark.getStyle();
      bctx.globalAlpha = 0.06 + Math.random() * 0.1;
      bctx.beginPath();
      bctx.arc(cx, cy, (2 + Math.random() * 7) * unit, 0, Math.PI * 2);
      bctx.fill();
    }
    bctx.globalAlpha = 1;

    // 土色基层：路径色略压暗，保留各区色调（雪原偏灰白、熔岩偏暗红）
    const dirt = new THREE.Color(zone.path).lerp(new THREE.Color(0x574434), 0.3);
    bctx.fillStyle = `#${dirt.getHexString()}`;
    for (const [x1, x2, z1, z2] of WALKABLE) {
      bctx.fillRect(toPx(x1 - 0.7), toPx(z1 - 0.7), (x2 - x1 + 1.4) * unit, (z2 - z1 + 1.4) * unit);
    }
    // 路缘不规则鼓包：沿每条边随机外凸/内凹圆
    for (const [x1, x2, z1, z2] of WALKABLE) {
      const edges: [number, number, boolean][] = [];
      for (let x = x1; x <= x2; x += 1.3) edges.push([x, z1, false], [x, z2, false]);
      for (let z = z1; z <= z2; z += 1.3) edges.push([x1, z, true], [x2, z, true]);
      for (const [ex, ez, vertical] of edges) {
        if (Math.random() < 0.45) continue;
        const r = (0.45 + Math.random() * 0.75) * unit;
        const outward = (0.25 + Math.random() * 0.45) * (Math.random() < 0.6 ? 1 : -1) * unit;
        const cx = toPx(ex) + (vertical ? outward : (Math.random() - 0.5) * 0.6 * unit);
        const cy = toPx(ez) + (vertical ? (Math.random() - 0.5) * 0.6 * unit : outward);
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      }
    }

    // 软边：整体轻微模糊后再画细节
    out.filter = `blur(${Math.max(2, Math.round(0.3 * unit))}px)`;
    out.drawImage(base, 0, 0);
    out.filter = 'none';

    // 地表细颗粒：整幅撒一层淡噪点，路外也有砂砾感（路面上再叠一层更亮的，见下）
    for (let i = 0; i < 16000; i++) {
      out.fillStyle = Math.random() < 0.5 ? floorLight.getStyle() : floorDark.getStyle();
      out.globalAlpha = 0.05 + Math.random() * 0.09;
      out.beginPath();
      out.arc(Math.random() * SIZE, Math.random() * SIZE, (0.4 + Math.random() * 0.9) * unit * 0.24, 0, Math.PI * 2);
      out.fill();
    }
    out.globalAlpha = 1;

    const inPath = (wx: number, wz: number): boolean => {
      for (const [x1, x2, z1, z2] of WALKABLE) {
        if (wx >= x1 - 0.7 && wx <= x2 + 0.7 && wz >= z1 - 0.7 && wz <= z2 + 0.7) return true;
      }
      return false;
    };

    // 大块明暗土斑：让路面有成片的干湿差异
    const dirtDark = dirt.clone().lerp(new THREE.Color(0x000000), 0.28);
    const dirtLight = dirt.clone().lerp(new THREE.Color(0xffffff), 0.2);
    for (let i = 0; i < 90; i++) {
      const wx = (Math.random() * 2 - 1) * FOG_HALF;
      const wz = (Math.random() * 2 - 1) * FOG_HALF;
      if (!inPath(wx, wz)) continue;
      const r = (2.5 + Math.random() * 4) * unit;
      out.fillStyle = Math.random() < 0.5 ? dirtLight.getStyle() : dirtDark.getStyle();
      out.globalAlpha = 0.08;
      out.beginPath();
      out.arc(toPx(wx), toPx(wz), r, 0, Math.PI * 2);
      out.fill();
    }
    out.globalAlpha = 1;

    // 碎石/土壤噪点：只在路面上撒
    const speckles = [
      `#${dirtLight.getHexString()}`,
      `#${dirtDark.getHexString()}`,
      `#${dirt.getHexString()}`,
    ];
    for (let i = 0; i < 12000; i++) {
      const wx = (Math.random() * 2 - 1) * FOG_HALF;
      const wz = (Math.random() * 2 - 1) * FOG_HALF;
      if (!inPath(wx, wz)) continue;
      out.fillStyle = speckles[(Math.random() * speckles.length) | 0];
      out.globalAlpha = 0.2 + Math.random() * 0.45;
      out.beginPath();
      out.arc(toPx(wx), toPx(wz), (0.6 + Math.random() * 1.1) * unit * 0.28, 0, Math.PI * 2);
      out.fill();
    }
    out.globalAlpha = 1;

    // 踩踏磨损：沿每段走廊长轴画中央亮纹 + 两条暗辙
    const streak = (
      x1: number, z1: number, x2: number, z2: number,
      widthUnits: number, style: string, alpha: number, seed: number,
    ): void => {
      const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.6) + 1;
      out.strokeStyle = style;
      out.globalAlpha = alpha;
      out.lineWidth = widthUnits * unit;
      out.lineCap = 'round';
      out.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const wobble = Math.sin(i * 0.8 + seed) * 0.14 + Math.sin(i * 0.31 + seed * 2) * 0.1;
        const wx = x1 + (x2 - x1) * t + (z2 !== z1 ? wobble : 0);
        const wz = z1 + (z2 - z1) * t + (x2 !== x1 ? wobble : 0);
        if (i === 0) out.moveTo(toPx(wx), toPx(wz));
        else out.lineTo(toPx(wx), toPx(wz));
      }
      out.stroke();
      out.globalAlpha = 1;
    };
    const lightStyle = `#${dirtLight.getHexString()}`;
    const darkStyle = `#${dirtDark.getHexString()}`;
    for (const [x1, x2, z1, z2] of WALKABLE) {
      const horizontal = x2 - x1 >= z2 - z1;
      const seed = x1 + z1;
      // 大广场（两向都宽）不画贯穿长辙，改画短促的随机磨损斑，避免直线横穿画面
      if (x2 - x1 > 12 && z2 - z1 > 12) {
        for (let i = 0; i < 7; i++) {
          const cx = x1 + 1.5 + Math.random() * (x2 - x1 - 3);
          const cz = z1 + 1.5 + Math.random() * (z2 - z1 - 3);
          const len = 1.6 + Math.random() * 2.6;
          const ang = Math.random() * Math.PI;
          const dx = Math.cos(ang) * len;
          const dz = Math.sin(ang) * len;
          streak(cx - dx, cz - dz, cx + dx, cz + dz, 0.55 + Math.random() * 0.5,
            Math.random() < 0.5 ? lightStyle : darkStyle, 0.1, seed + i);
        }
        continue;
      }
      if (horizontal) {
        const zMid = (z1 + z2) / 2;
        streak(x1 - 0.5, zMid, x2 + 0.5, zMid, 1.1, lightStyle, 0.16, seed);
        streak(x1 - 0.5, zMid - 1.15, x2 + 0.5, zMid - 1.15, 0.5, darkStyle, 0.18, seed + 3);
        streak(x1 - 0.5, zMid + 1.15, x2 + 0.5, zMid + 1.15, 0.5, darkStyle, 0.18, seed + 7);
      } else {
        const xMid = (x1 + x2) / 2;
        streak(xMid, z1 - 0.5, xMid, z2 + 0.5, 1.1, lightStyle, 0.16, seed);
        streak(xMid - 1.15, z1 - 0.5, xMid - 1.15, z2 + 0.5, 0.5, darkStyle, 0.18, seed + 3);
        streak(xMid + 1.15, z1 - 0.5, xMid + 1.15, z2 + 0.5, 0.5, darkStyle, 0.18, seed + 7);
      }
    }

    const texture = new THREE.CanvasTexture(ctx);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
    });
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, WORLD), material);
    overlay.rotation.x = -Math.PI / 2;
    overlay.position.y = 0.05;
    overlay.receiveShadow = true;
    overlay.renderOrder = 1;
    this.zoneDisposables.push(texture, material, overlay.geometry);
    this.zoneGroup.add(overlay);

    // 路缘 3D 石子：沿各矩形边一圈散落
    const spots: [number, number][] = [];
    for (const [x1, x2, z1, z2] of WALKABLE) {
      for (let x = x1 + Math.random() * 2; x < x2; x += 1.6 + Math.random() * 1.6) {
        if (Math.random() < 0.5) spots.push([x + (Math.random() - 0.5) * 0.8, z1 - 0.45 - Math.random() * 0.5]);
        if (Math.random() < 0.5) spots.push([x + (Math.random() - 0.5) * 0.8, z2 + 0.45 + Math.random() * 0.5]);
      }
      for (let z = z1 + Math.random() * 2; z < z2; z += 1.6 + Math.random() * 1.6) {
        if (Math.random() < 0.5) spots.push([x1 - 0.45 - Math.random() * 0.5, z + (Math.random() - 0.5) * 0.8]);
        if (Math.random() < 0.5) spots.push([x2 + 0.45 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.8]);
      }
    }
    const pebbleGeometry = new THREE.SphereGeometry(0.09, 6, 4);
    const pebbleMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x8b8076).lerp(new THREE.Color(zone.path), 0.35),
      roughness: 0.9,
    });
    const pebbles = new THREE.InstancedMesh(pebbleGeometry, pebbleMaterial, spots.length);
    const dummy = new THREE.Object3D();
    for (const [i, [x, z]] of spots.entries()) {
      dummy.position.set(x, 0.03, z);
      dummy.scale.set(0.7 + Math.random() * 0.9, 0.45 + Math.random() * 0.4, 0.7 + Math.random() * 0.9);
      dummy.rotation.y = Math.random() * Math.PI;
      dummy.updateMatrix();
      pebbles.setMatrixAt(i, dummy.matrix);
    }
    pebbles.instanceMatrix.needsUpdate = true;
    pebbles.receiveShadow = true;
    this.zoneDisposables.push(pebbleGeometry, pebbleMaterial, pebbles);
    this.zoneGroup.add(pebbles);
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
    this.colliders.push({ x, z, r: 0.72 });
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
