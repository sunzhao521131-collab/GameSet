import * as THREE from 'three';
import { el } from '@/dom';
import type { GameContext, GameModule } from '@/mountGame';
import {
  CAMP_ATK_PER_LEVEL,
  CAMP_DEF_PER_LEVEL,
  CAMP_HP_PER_LEVEL,
  CAMP_MAX_LEVEL,
  CHARACTERS,
  ENEMIES,
  EQUIP_SLOTS,
  ITEMS,
  MAX_LEVEL,
  ZONES,
  ZONE_BONUS_UNLOCK,
  ZONE_UNLOCKS,
  campUpgradeCost,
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
import { buildBeast, type BeastContext } from './Beasts';

/** 地图视觉尺寸（地面绘制范围），可行走区域由 WALKABLE 矩形组合定义。 */
const MAP_HALF = 44;
const CELL = 4;
const AGGRO_RADIUS = 8;
const AGGRO_RADIUS_BOSS = 12;
const DEAGGRO_RADIUS = 16;
/** 采集点判定半径：站进这个圈里才会自动采集。 */
const GATHER_RADIUS = 2.1;
/** 出一道材料的间隔（秒）。 */
const GATHER_TIME = 0.65;
/** 营地篝火的交互半径。 */
const CAMP_RADIUS = 3.6;
/** 出手预告时长：冷却最后这段时间抬臂 / 涨杖，纯表现，不参与伤害判定。 */
const WINDUP_TIME = 0.45;
/** AI 队友的索敌半径（以操控者为圆心）：超出这个范围不主动去引战，免得把整张地图拖成一锅。 */
const AI_ENGAGE_RADIUS = 9;
/** 远程队友手更长，允许更早介入（实际半径 = AI_ENGAGE_RADIUS + 这个值）。 */
const AI_ENGAGE_BONUS_RANGED = 4;
/** 队友追击上限：目标离自己超过这么远就不追了，原地归队。 */
const AI_CHASE_RADIUS = 13;
/** 队友参战时的移动速度：略快于操控者，才追得上怪。 */
const COMPANION_SPEED = 7.2;
const FOG_REVEAL = 11;
/** 迷雾层高度：高于树冠（2.6），雾下的树林、水晶、资源全部遮住。 */
const FOG_PLANE_Y = 3.4;
/** 相机沿 (13, 16.4, 15) 方向俯视，迷雾层抬高后擦除点需要按视差前移，才能看起来罩在角色头顶。 */
const FOG_PARALLAX_X = (13 * FOG_PLANE_Y) / 16.4;
const FOG_PARALLAX_Z = (15 * FOG_PLANE_Y) / 16.4;
/** 迷雾/地面视觉范围远大于可探索区域（±44），保证地图边缘永远不会出现在画面里。 */
const FOG_HALF = 96;
/**
 * 迷雾平面的世界半径：比地面（±FOG_HALF）再往外一圈。
 * 迷雾在 y=3.4、地面在 y=0，相机斜着看时同一束光打进迷雾的位置比打在地面上近约 4 个世界单位，
 * 迷雾能盖住的地面范围天生比地面小一圈。横屏看不出来，竖屏（视锥高 65 世界单位）时
 * 那一圈会变成画面底部一条没盖雾的亮带。往外扩一圈兜住，云团尺寸同比放大（更好看）。
 */
const FOG_SPAN = 120;
/** 清屏色：和迷雾云海同一个灰蓝，用来填竖屏最下沿那条画不出几何的缝。 */
const FOG_BACKDROP = 0xaeb4bf;
/** 迷雾画布分辨率：FOG_SPAN×2 世界单位映射到 2048px，云团细节在屏幕上不糊。 */
const FOG_CANVAS = 2048;
const START = new THREE.Vector3(0, 0, 34);
/* ── 外环地貌：护城河式的河谷 + 桥 + 山脉 ─────────────────────────────────────
   河道与山脉都落在可行走区（±44）之外，纯视觉，不参与碰撞与寻路。 */
/** 河谷中心线半径：刚好在边界密林（±42）之外。 */
const RIVER_RADIUS = 52;
/** 河道宽度（不含摆动）。 */
const RIVER_WIDTH = 6.4;
/** 四座桥所在的方位（东西南北四个路口正对外）。 */
const BRIDGE_DIRS: readonly [number, number][] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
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
  /** 追击时被地形卡住的累计时长（超过阈值就先放弃这只怪） */
  chaseStuck: number;
  /** 放弃追击后的冷却，这段时间只归队不索敌 */
  chaseRest: number;
}

interface ResourceNode {
  readonly kind: 'wood' | 'stone';
  readonly group: THREE.Group;
  /** 脚下那圈「可以采」的高亮环，靠近才显示。 */
  readonly marker: THREE.Mesh;
  readonly markerMaterial: THREE.MeshBasicMaterial;
  readonly maxCharges: number;
  charges: number;
  gatherTimer: number;
  respawn: number;
  /** 采空后缩到多小：留一点残桩，比整堆消失自然。 */
  readonly depletedScale: number;
  /** 每次采到东西的弹一下，纯表现。 */
  hitTimer: number;
  /** 刷新后从残桩长回原尺寸的计时（秒）。 */
  growTimer: number;
  /** 刷新时长（秒） */
  readonly respawnTime: number;
  depleted: boolean;
}

/** 采集时飞向角色的小料块：木头是一小片木片，石块是一颗碎石。 */
interface Pickup {
  readonly mesh: THREE.Mesh;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  life: number;
  readonly maxLife: number;
  /** 抛物线抬多高：材料飞向角色时抬高一些，施法吸能时几乎是直线。 */
  readonly arc: number;
  readonly size: number;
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
    /** 头：走路时轻微点头，首领出场/砸地时可以额外低头 */
    head?: THREE.Object3D;
    /** 破翼：贴着身体缓慢扇动，只在熔烬领主身上有 */
    wingL?: THREE.Object3D;
    wingR?: THREE.Object3D;
    /** 尾巴：左右摆动 */
    tail?: THREE.Object3D;
    orbit?: THREE.Object3D;
    /** 法杖顶端的水晶：出手前按剩余冷却缩放，起到蓄力预告的作用 */
    orb?: THREE.Object3D;
    /** 水晶外面的光晕：蓄力时一起变亮，出手后立刻回落 */
    orbGlow?: THREE.Sprite;
  };
  walkPhase: number;
  lastX: number;
  lastZ: number;
  /** 首领砸地攻击动画计时器（>0 时双臂高举砸下） */
  slamTimer: number;
  /** 出手前的抬手程度 0–1（冷却尾声抬臂，出手瞬间归零，纯表现不参与判定） */
  windUp: number;
  /** 本次预告（危险圈 / 瞄准线）是否已经画过，避免每帧重复生成 */
  telegraphShown: boolean;
  /** 刚发现玩家时的短冲刺（秒）：小怪扑上来要有“发现了”的爆发 */
  chargeTimer: number;
  /** 出手后向前扑的余势（秒）+ 方向，纯位移表现，不额外造成伤害 */
  lungeTimer: number;
  lungeX: number;
  lungeZ: number;
  /** 近战冷却期间绕着目标侧移：换向计时与方向 */
  circleTimer: number;
  circleDir: number;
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
  /** 峰值不透明度：淡出从这一档开始，而不是所有特效都从 0.9 起。 */
  readonly peak: number;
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
  /** 采集时飞向角色的小料块 */
  private readonly pickups: Pickup[] = [];
  /** 延时动作队列：召唤仪式这类需要“先出法阵、后出小怪”的演出用它，暂停时自然停表 */
  private readonly timers: { delay: number; action: () => void }[] = [];
  private readonly pickupGeometries: Record<'wood' | 'stone', THREE.BufferGeometry> = {
    wood: new THREE.BoxGeometry(0.15, 0.09, 0.24),
    stone: new THREE.DodecahedronGeometry(0.11, 0),
  };
  private readonly pickupMaterials: Record<'wood' | 'stone', THREE.MeshBasicMaterial> = {
    wood: new THREE.MeshBasicMaterial({ color: 0xd8a469 }),
    stone: new THREE.MeshBasicMaterial({ color: 0xc9d4da }),
  };
  /** 汇聚光点按颜色缓存材质，避免每次施法都新建 */
  private readonly moteMaterials = new Map<number, THREE.MeshBasicMaterial>();
  /** 当前站在圈里、正在采的那个点 */
  private gatherNode: ResourceNode | null = null;
  /** 营地篝火：出生点的材料消耗入口 */
  private campfire: THREE.Group | null = null;
  private campRing: THREE.Mesh | null = null;
  private campRingMaterial: THREE.MeshBasicMaterial | null = null;
  private readonly campFlames: THREE.Mesh[] = [];
  private campLight: THREE.PointLight | null = null;
  private campNear = false;
  /** 上一次写进按钮的文案：避免每帧重复排版 */
  private campLabel = '';
  /** 实际挡路的物体（树、岩石、建筑）：碰撞只看它们，不看不可见的区域边界。 */
  private readonly colliders: { x: number; z: number; r: number }[] = [];
  private readonly effects: Effect[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly templates = new Map<EnemyType, THREE.Group>();
  /** 模板高度（模型头顶，不含光晕）：头顶血条按它定位。 */
  private readonly templateHeights = new Map<EnemyType, number>();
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
  private readonly campButton = el('button', 'gt-btn gt-camp', '营地升级');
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
  /** 河谷水面的流动贴图与材质（每帧滚动 offset，换区域时跟着重建）。 */
  private waterTexture: THREE.CanvasTexture | null = null;
  private waterMaterial: THREE.MeshStandardMaterial | null = null;
  private waterFlow = 0.012;
  private readonly tmp = new THREE.Vector3();
  /** 特效配色的临时色槽，避免每次出手都 new 一个 Color。 */
  private readonly tmpColor = new THREE.Color();
  private readonly effectGeometry = new THREE.SphereGeometry(1, 12, 8);
  /** 地面魔法阵：扁平圆环。 */
  private readonly ringGeometry = new THREE.TorusGeometry(1, 0.07, 6, 28);
  /** 重冲击波：更粗的环，砸地这种“重的”用粗环，细环只做余波。 */
  private readonly thickRingGeometry = new THREE.TorusGeometry(1, 0.17, 6, 30);
  /**
   * 贴地圆盘：实心圆，不加贴图。
   * 带径向贴图的平面在某些渲染路径下会被整块画成方块，地面光斑统一用这个几何。
   */
  private readonly discGeometry = new THREE.CircleGeometry(1, 30);
  /** 斩击痕 / 光束：细长条。 */
  private readonly slashGeometry = new THREE.BoxGeometry(1, 0.06, 0.16);
  /** 冰晶碎片：小锥体。 */
  private readonly shardGeometry = new THREE.ConeGeometry(0.16, 0.55, 5);
  private readonly effectMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly sparkGeometry = new THREE.SphereGeometry(0.11, 6, 4);
  /** 采集点脚下的高亮环（几何共享，材质每个点一份，方便各自淡入淡出）。 */
  private readonly nodeMarkerGeometry = new THREE.TorusGeometry(1.06, 0.075, 6, 34);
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
      this.nodeMarkerGeometry,
      this.discGeometry,
      this.thickRingGeometry,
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
    this.updateCamp(dt);
    this.updatePickups(dt);
    this.updateTimers(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateNestVisuals(dt);
    // 河水沿环向缓慢流动：贴图 u 方向就是环向
    if (this.waterTexture) {
      const offset = this.waterTexture.offset;
      offset.x = (offset.x + dt * this.waterFlow) % 1;
    }
    this.updateFog(dt);
    this.updateCamera(dt);
    this.markCell();

    this.hudTimer += dt;
    // 仅开发环境的试玩探针：每帧序列化一小份状态，生产构建里直接剔除（原来这段每帧都在建对象）
    if (import.meta.env.DEV) {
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
    }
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
    for (const pickup of this.pickups) pickup.mesh.removeFromParent();
    this.pickups.length = 0;
    for (const item of [...Object.values(this.pickupGeometries), ...Object.values(this.pickupMaterials)]) {
      item.dispose();
    }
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
    this.campButton.type = 'button';
    this.muteButton.type = 'button';
    this.campButton.hidden = true;
    this.skillButton.addEventListener('click', () => this.useSkill());
    this.switchButton.addEventListener('click', () => this.switchToNext());
    this.campButton.addEventListener('click', () => this.upgradeCamp());
    this.muteButton.addEventListener('click', () => this.sfx.toggleMuted());
    this.syncMuteButton();
    this.controlsRoot.append(this.campButton, this.skillButton, this.switchButton, this.muteButton);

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
    this.waterTexture = null;
    this.waterMaterial = null;
    for (const item of this.zoneDisposables) item.dispose();
    this.zoneDisposables.length = 0;
    this.zoneGroup.clear();
    this.nests = [];
    this.colliders.length = 0;
    this.gateBarrier = null;

    const zone = ZONES[zoneIndex] ?? ZONES[0];
    // 清屏色用云海的灰蓝：竖屏画面最下沿有一小条落在相机近裁剪面之后，任何几何都画不进去，
    // 只有清屏色能填。做成和云海同一个色，底部就和雾毯接成一片云；用原来的深色雾色会切出一条黑边。
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(FOG_BACKDROP);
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
    this.buildRoads(zone, zoneIndex);
    // 外环地貌：河谷 / 桥 / 山脉
    this.buildScenery(zone, zoneIndex);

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

    this.buildTerrainDetails(zone, zoneIndex);
    this.buildResourceNodes(zone);
    this.buildRefinements(zone, zoneIndex);
    this.buildCampfire();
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
        // 桥头引道要清出来，否则桥会被树封住，看着像摆设
        if (this.onBridgeApproach(px, pz)) continue;
        // 河道里不长树
        if (this.insideRiver(px, pz)) continue;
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

  /**
   * 出生点的营地篝火：材料的消耗入口。
   * 石圈 + 交叉的柴 + 三簇火苗 + 一圈升级光圈，站近才亮按钮。
   */
  private buildCampfire(): void {
    this.campfire = null;
    this.campRing = null;
    this.campRingMaterial = null;
    this.campLight = null;
    this.campFlames.length = 0;
    this.campNear = false;
    this.campLabel = '';
    this.campButton.hidden = true;

    const group = new THREE.Group();
    const x = START.x + 3.4;
    const z = START.z + 0.9;
    group.position.set(x, 0, z);
    this.campfire = group;

    // 火塘石圈
    const stoneGeometry = new THREE.DodecahedronGeometry(0.2, 0);
    const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x8d9499, roughness: 0.95, flatShading: true });
    for (let index = 0; index < 9; index++) {
      const angle = (index / 9) * Math.PI * 2;
      const stone = new THREE.Mesh(stoneGeometry, stoneMaterial);
      stone.position.set(Math.cos(angle) * 0.95, 0.14, Math.sin(angle) * 0.95);
      stone.rotation.set(index * 0.3, angle, 0.2);
      stone.scale.setScalar(0.9 + (index % 3) * 0.12);
      stone.castShadow = true;
      group.add(stone);
    }
    // 交叉的柴
    const logGeometry = new THREE.CylinderGeometry(0.1, 0.12, 1.1, 6);
    const logMaterial = new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: 0.9 });
    for (const angle of [0.4, 1.6, 2.9] as const) {
      const log = new THREE.Mesh(logGeometry, logMaterial);
      log.position.set(0, 0.2, 0);
      log.rotation.set(0, angle, Math.PI / 2);
      log.castShadow = true;
      group.add(log);
    }
    // 三簇火苗：外橙内黄，每帧跳动
    const flameGeometry = new THREE.ConeGeometry(0.32, 1.0, 7);
    const flameOuterMaterial = new THREE.MeshBasicMaterial({ color: 0xff6a24, transparent: true, opacity: 0.82 });
    const flameInnerMaterial = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95 });
    for (const [dx, dz, scale, inner] of [
      [0, 0, 1, false],
      [-0.2, 0.14, 0.72, false],
      [0.18, -0.12, 0.55, true],
    ] as const) {
      const flame = new THREE.Mesh(flameGeometry, inner ? flameInnerMaterial : flameOuterMaterial);
      flame.position.set(dx, 0.5 + scale * 0.2, dz);
      flame.scale.setScalar(scale);
      flame.userData.base = scale;
      group.add(flame);
      this.campFlames.push(flame);
    }
    // 炭床：火焰底下一圈烧红的余烬
    const coalGeometry = new THREE.SphereGeometry(0.42, 10, 8);
    const coalMaterial = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.85 });
    const coal = new THREE.Mesh(coalGeometry, coalMaterial);
    coal.position.y = 0.24;
    coal.scale.set(1, 0.28, 1);
    group.add(coal);
    // 火光与地面亮斑
    const glowMaterial = new THREE.SpriteMaterial({
      map: this.getGlowTexture(),
      color: 0xffa968,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMaterial);
    glow.position.y = 0.7;
    glow.scale.setScalar(3.4);
    group.add(glow);
    const light = new THREE.PointLight(0xffb070, 5, 11, 1.6);
    light.position.set(0, 1.5, 0);
    group.add(light);
    this.campLight = light;
    // 升级光圈：材料够 + 站在旁边才亮
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xffcf8a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.045, 6, 40), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.renderOrder = 2;
    group.add(ring);
    this.campRing = ring;
    this.campRingMaterial = ringMaterial;

    this.colliders.push({ x, z, r: 0.95 });
    this.zoneGroup.add(group);
    this.zoneDisposables.push(
      stoneGeometry,
      stoneMaterial,
      logGeometry,
      logMaterial,
      flameGeometry,
      flameOuterMaterial,
      flameInnerMaterial,
      coalGeometry,
      coalMaterial,
      glowMaterial,
      ring.geometry,
      ringMaterial,
    );
  }

  /** 营地：火焰跳动、站在旁边才显示升级按钮，材料够就亮起来。 */
  private updateCamp(dt: number): void {
    const camp = this.campfire;
    if (!camp) return;
    for (let index = 0; index < this.campFlames.length; index++) {
      const flame = this.campFlames[index];
      const base = typeof flame.userData.base === 'number' ? flame.userData.base : 1;
      const flicker = 1 + Math.sin(this.time * (9 + index * 2.3) + index) * 0.16;
      // 只按基准尺寸缩放，别在上一帧的结果上累乘（累乘会指数放大成一道橙色巨锥）
      flame.scale.set(base, base * flicker, base);
      flame.rotation.y += dt * 1.6;
    }
    if (this.campLight) this.campLight.intensity = 5 + Math.sin(this.time * 11) * 1.2 + Math.sin(this.time * 23) * 0.6;

    const player = this.active?.mesh.position;
    if (!player) return;
    const distance = Math.hypot(camp.position.x - player.x, camp.position.z - player.z);
    this.campNear = distance < CAMP_RADIUS;
    const level = this.progress.campLevel;
    const maxed = level >= CAMP_MAX_LEVEL;
    const cost = campUpgradeCost(level);
    const afford = this.progress.resources.wood >= cost.wood && this.progress.resources.stone >= cost.stone;

    const keyHint = this.coarsePointer ? '' : ' · F';
    const label = maxed
      ? `营地 Lv.${level}\n已满级`
      : `营地 Lv.${level}→${level + 1}\n木 ${cost.wood} 石 ${cost.stone}${keyHint}`;
    // 按钮文案每帧都写会白排版，值没变就跳过
    if (this.campLabel !== label) {
      this.campLabel = label;
      this.campButton.textContent = label;
    }
    this.campButton.hidden = !this.campNear || maxed;
    this.campButton.disabled = !afford;

    if (this.campRingMaterial) {
      const target = this.campNear && !maxed && afford ? 0.5 + Math.sin(this.time * 4) * 0.18 : 0;
      this.campRingMaterial.opacity += (target - this.campRingMaterial.opacity) * Math.min(1, dt * 6);
    }
    if (this.campRing) this.campRing.scale.setScalar(1 + Math.sin(this.time * 3) * 0.03);
  }

  /** 花木头和石块升级营地：全队永久加 HP / ATK / DEF，并补上新增的这部分血量。 */
  private upgradeCamp(): void {
    if (!this.campNear) return;
    const level = this.progress.campLevel;
    if (level >= CAMP_MAX_LEVEL) return;
    const cost = campUpgradeCost(level);
    if (this.progress.resources.wood < cost.wood || this.progress.resources.stone < cost.stone) {
      this.setStatus(`材料不够：需要木头 ${cost.wood}、石块 ${cost.stone}`, 2);
      return;
    }
    this.progress.resources.wood -= cost.wood;
    this.progress.resources.stone -= cost.stone;
    this.progress.campLevel = level + 1;
    this.applyCampBonus();
    saveProgress(this.progress);
    this.sfx.play('levelUp', 0.85);
    if (this.campfire) {
      const at = this.campfire.position.clone();
      at.y += 0.6;
      this.spawnFlash(this.ringGeometry, 0xffcf8a, at, {
        base: 0.8,
        growth: 3.4,
        life: 0.45,
        offsetY: -0.5,
        rotationX: -Math.PI / 2,
        opacity: 0.9,
        additive: true,
      });
      this.spawnSparks(at, 0xffc46a, 14, 4.2);
    }
    const nextCost = campUpgradeCost(this.progress.campLevel);
    this.setStatus(
      `营地 Lv.${this.progress.campLevel}：全队 +${CAMP_HP_PER_LEVEL} HP / +${CAMP_ATK_PER_LEVEL} 攻 / +${CAMP_DEF_PER_LEVEL} 防` +
        (this.progress.campLevel >= CAMP_MAX_LEVEL ? '（已满级）' : `，下次要木 ${nextCost.wood} 石 ${nextCost.stone}`),
      3.2,
    );
    this.updateHud();
  }

  /** 营地加成后的全队上限重算：升级时把新增的这部分血量直接补满。 */
  private applyCampBonus(): void {
    for (const member of this.members) {
      const gear = this.gearStats(member.def.id);
      const newMax = member.def.hp + gear.hp + (this.progress.level - 1) * 14 + this.campHpBonus();
      if (newMax > member.maxHp) member.hp += newMax - member.maxHp;
      member.maxHp = newMax;
      member.hp = Math.min(member.maxHp, member.hp);
    }
  }

  private campHpBonus(): number {
    return this.progress.campLevel * CAMP_HP_PER_LEVEL;
  }

  private campAtkBonus(): number {
    return this.progress.campLevel * CAMP_ATK_PER_LEVEL;
  }

  private campDefBonus(): number {
    return this.progress.campLevel * CAMP_DEF_PER_LEVEL;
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
    // 可采标记：脚下一圈暖色光环，靠近才亮起来
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0xe0a868,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const marker = new THREE.Mesh(this.nodeMarkerGeometry, markerMaterial);
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.05;
    marker.scale.setScalar(1.1);
    marker.renderOrder = 2;
    group.add(marker);
    this.zoneGroup.add(group);
    this.zoneDisposables.push(logGeometry, logMaterial, stumpGeometry, stumpMaterial, markerMaterial);
    this.resourceNodes.push({
      kind: 'wood',
      group,
      marker,
      markerMaterial,
      maxCharges: 3,
      charges: 3,
      gatherTimer: 0,
      respawn: 0,
      depletedScale: 0.42,
      hitTimer: 0,
      growTimer: 0,
      respawnTime: 30,
      depleted: false,
    });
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
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0x9fc4dc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const marker = new THREE.Mesh(this.nodeMarkerGeometry, markerMaterial);
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.05;
    marker.scale.setScalar(1.1);
    marker.renderOrder = 2;
    group.add(marker);
    this.zoneGroup.add(group);
    this.zoneDisposables.push(rockGeometry, rockMaterial, markerMaterial);
    this.resourceNodes.push({
      kind: 'stone',
      group,
      marker,
      markerMaterial,
      maxCharges: 3,
      charges: 3,
      gatherTimer: 0,
      respawn: 0,
      depletedScale: 0.4,
      hitTimer: 0,
      growTimer: 0,
      respawnTime: 30,
      depleted: false,
    });
  }

  /**
   * 采集循环：站定在采集点旁会自动采，一次 0.65 秒出一道材料，
   * 每道都会崩出碎屑、飞一块材料进角色怀里，采空后留残桩、30 秒长回来。
   */
  private updateResources(dt: number): void {
    if (!this.active) return;
    const player = this.active.mesh.position;
    let changed = false;
    let target: ResourceNode | null = null;
    let targetDistance = GATHER_RADIUS;

    for (const node of this.resourceNodes) {
      node.hitTimer = Math.max(0, node.hitTimer - dt);

      // 采空后等待刷新
      if (node.respawn > 0) {
        node.respawn = Math.max(0, node.respawn - dt);
        node.markerMaterial.opacity = 0;
        node.group.rotation.y = 0;
        if (node.respawn === 0) {
          node.charges = node.maxCharges;
          node.depleted = false;
          node.gatherTimer = 0;
          node.growTimer = 0.5;
          node.group.visible = true;
          this.spawnSparks(node.group.position, node.kind === 'wood' ? 0xd8a469 : 0xc9d4da, 5, 1.8);
        }
        continue;
      }

      // 刚长回来：从残桩尺寸弹回完整尺寸
      if (node.growTimer > 0) {
        node.growTimer = Math.max(0, node.growTimer - dt);
        const grow = 1 - node.growTimer / 0.5;
        node.group.scale.setScalar(node.depletedScale + (1 - node.depletedScale) * grow);
      } else {
        // 采一道就缩一点；刚采到的那一下再弹一下
        const base = node.depleted ? node.depletedScale : 0.66 + 0.34 * (node.charges / node.maxCharges);
        node.group.scale.setScalar(base * (1 + node.hitTimer * 0.55));
      }

      const distance = node.group.position.distanceTo(player);
      if (distance < GATHER_RADIUS && !node.depleted) {
        if (distance < targetDistance) {
          targetDistance = distance;
          target = node;
        }
      }
      // 没被选中的点：光环淡出，抖动归位
      if (distance >= GATHER_RADIUS) {
        node.markerMaterial.opacity = Math.max(0, node.markerMaterial.opacity - dt * 3);
        if (node.gatherTimer > 0) node.gatherTimer = 0;
      }
      node.group.rotation.y += (0 - node.group.rotation.y) * Math.min(1, dt * 8);
    }

    this.gatherNode = target;
    if (!target) return;

    // 站定才采：走过去顺手摸一下不算，站住看着进度出来才像“采集”
    const pulse = 0.45 + Math.sin(this.time * 5) * 0.18;
    target.markerMaterial.opacity += (pulse - target.markerMaterial.opacity) * Math.min(1, dt * 6);
    target.marker.scale.setScalar(1.1 + Math.sin(this.time * 4) * 0.04);

    if (this.moving) {
      target.gatherTimer = 0;
      return;
    }

    target.gatherTimer += dt;
    // 采集时轻微抖动反馈
    target.group.rotation.y = Math.sin(this.time * 20) * 0.045;
    if (target.gatherTimer < GATHER_TIME) return;

    target.gatherTimer = 0;
    target.hitTimer = 0.2;
    target.charges -= 1;
    changed = true;
    if (target.kind === 'wood') this.progress.resources.wood += 1;
    else this.progress.resources.stone += 1;
    this.gainXp(2);
    this.playAt(target.kind === 'wood' ? 'gatherWood' : 'gatherStone', target.group.position, 0.6);
    // 崩屑 + 一块材料飞进角色怀里
    this.spawnSparks(target.group.position, target.kind === 'wood' ? 0xd8a469 : 0xc9d4da, 4, 2.2);
    this.spawnPickup(target);
    const label = target.kind === 'wood' ? '木头' : '石块';
    const count = target.kind === 'wood' ? this.progress.resources.wood : this.progress.resources.stone;
    this.setStatus(`${label} +1（共 ${count}）`, 1.2);

    if (target.charges <= 0) {
      // 采空：留一个缩小的残桩，比整堆消失自然
      target.depleted = true;
      target.respawn = target.respawnTime;
      target.gatherTimer = 0;
      target.group.scale.setScalar(target.depletedScale);
      target.markerMaterial.opacity = 0;
      this.setStatus(`${label}堆采空了，${target.respawnTime} 秒后长回来`, 2);
      this.gatherNode = null;
    }

    if (changed) saveProgress(this.progress);
  }

  /** 采集掉落：一小片木屑 / 一颗碎石，沿抛物线飞进当前操控者的怀里。 */
  private spawnPickup(node: ResourceNode): void {
    if (this.pickups.length > 24) return;
    const mesh = new THREE.Mesh(this.pickupGeometries[node.kind], this.pickupMaterials[node.kind]);
    const from = node.group.position.clone();
    from.y += 0.55;
    const to = (this.active?.mesh.position ?? START).clone();
    to.y += 0.85;
    mesh.position.copy(from);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(mesh);
    this.pickups.push({ mesh, from, to, life: 0.42, maxLife: 0.42, arc: 1.1, size: 1 });
  }

  private updatePickups(dt: number): void {
    for (let index = this.pickups.length - 1; index >= 0; index--) {
      const pickup = this.pickups[index];
      pickup.life -= dt;
      const progress = 1 - Math.max(0, pickup.life) / pickup.maxLife;
      // 抛物线：起点 → 角色，中途抬高一点，看着像被“吸”过去
      pickup.mesh.position.lerpVectors(pickup.from, pickup.to, progress);
      pickup.mesh.position.y += Math.sin(progress * Math.PI) * pickup.arc;
      pickup.mesh.rotation.y += dt * 9;
      pickup.mesh.scale.setScalar(pickup.size * Math.max(0.25, 1 - progress * 0.55));
      if (pickup.life <= 0) {
        pickup.mesh.removeFromParent();
        this.pickups.splice(index, 1);
      }
    }
  }

  /** 延时动作：按真实游戏时间倒计时，暂停时不会偷偷走表。 */
  private schedule(delay: number, action: () => void): void {
    this.timers.push({ delay, action });
  }

  private updateTimers(dt: number): void {
    for (let index = this.timers.length - 1; index >= 0; index--) {
      const timer = this.timers[index];
      timer.delay -= dt;
      if (timer.delay > 0) continue;
      this.timers.splice(index, 1);
      timer.action();
    }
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
      const geometry = new THREE.PlaneGeometry(FOG_SPAN * 2, FOG_SPAN * 2);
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

      // 低空雾毯：同一张云图在地面高度上再铺一层。
      // 迷雾抬高到 3.4 后，斜看的正交相机在画面最下沿会先穿过迷雾平面的近裁剪面，
      // 那一小条地面就没有雾可盖——横屏看不出来，竖屏（视锥高 65）时就是底部那条亮带。
      // 雾毯几乎贴地（0.12），裁剪线和地面基本重合，把这条缝补上；贴图与高空迷雾共用，
      // 所以铲开过的区域两层的透明位置完全一致，不会在大地图上留下两套雾。
      const carpetGeometry = new THREE.PlaneGeometry(FOG_SPAN * 2, FOG_SPAN * 2);
      const carpet = new THREE.Mesh(carpetGeometry, material);
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.y = 0.12;
      carpet.renderOrder = 9;
      this.scene.add(carpet);
      this.disposables.push(geometry, carpetGeometry, material, this.fogTexture);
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
    const px = ((wx + FOG_SPAN) / (FOG_SPAN * 2)) * FOG_CANVAS;
    // 画布 y 轴与纹理 v 轴相反，需要翻转才能对齐世界 z
    const py = ((wz + FOG_SPAN) / (FOG_SPAN * 2)) * FOG_CANVAS;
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
    const px = ((wx + FOG_PARALLAX_X + FOG_SPAN) / (FOG_SPAN * 2)) * FOG_CANVAS;
    const py = ((wz + FOG_PARALLAX_Z + FOG_SPAN) / (FOG_SPAN * 2)) * FOG_CANVAS;
    const radius = (FOG_REVEAL / (FOG_SPAN * 2)) * FOG_CANVAS;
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
    const radius = (FOG_REVEAL / (FOG_SPAN * 2)) * FOG_CANVAS;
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
        chaseStuck: 0,
        chaseRest: 0,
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

  /**
   * 怪物模板：具体造型在 Beasts.ts 里按「生物 / 妖灵」的思路搭，
   * 这里只负责建模板、收集需要释放的几何体与材质、记下模型高度。
   */
  private buildEnemyTemplates(): void {
    const context: BeastContext = {
      glow: this.getGlowTexture(),
      lighten: (color, amount) => this.glowColor(color, amount),
    };
    const types: readonly EnemyType[] = ['wisp', 'wraith', 'thrower', 'boss1', 'boss2', 'boss3', 'boss4', 'boss5'];
    for (const type of types) {
      const template = buildBeast(type, context);
      // 模板内的几何体 / 材质统一收集，页面销毁时一起释放
      const resources = new Set<THREE.BufferGeometry | THREE.Material>();
      template.group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) resources.add(mesh.geometry);
        const holder = object as THREE.Mesh | THREE.Sprite;
        if (holder.material) {
          if (Array.isArray(holder.material)) holder.material.forEach((entry) => resources.add(entry));
          else resources.add(holder.material);
        }
      });
      this.disposables.push(...resources);
      this.templates.set(type, template.group);
      this.templateHeights.set(type, template.height);
    }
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
      member.maxHp = member.def.hp + gear.hp + (this.progress.level - 1) * 14 + this.campHpBonus();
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
    for (const pickup of this.pickups) pickup.mesh.removeFromParent();
    this.pickups.length = 0;
    this.timers.length = 0;
    this.gatherNode = null;
    this.campNear = false;
    this.campButton.hidden = true;
  }

  private handleInput(): void {
    const input = this.ctx.input;
    if (input.pressed('KeyK')) this.useSkill();
    if (input.pressed('KeyE')) this.switchToNext();
    // 站在营地篝火旁按 F 升级营地：手机端用同一个按钮，键位只是桌面快捷方式
    if (input.pressed('KeyF') && this.campNear) this.upgradeCamp();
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

      if (member === this.active) {
        // 玩家亲自操控：走位交给摇杆/键盘，这里只负责自动锁定、转身并出手
        const target = this.findAttackTarget(member);
        if (target) {
          // 站桩输出时朝目标转过去，别背对着怪砍
          if (!this.moving) {
            const aim = Math.atan2(
              target.mesh.position.x - member.mesh.position.x,
              target.mesh.position.z - member.mesh.position.z,
            );
            let diff = aim - member.mesh.rotation.y;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            member.mesh.rotation.y += diff * Math.min(1, dt * 12);
          }
          this.tryAttack(member, target);
        }
      } else {
        this.updateCompanion(member, dt);
      }

      // 技能冷却好后由 AI 自动施放（手动按钮/K 键仍然可用）
      if (member.skillCooldown <= 0) this.tryAutoSkill(member);
    }
  }

  /**
   * AI 队友：先看附近有没有该打的敌人，够不着就自己走上去（否则一群人站在原地看敌人打自己）；
   * 附近没敌人时才回到操控者身后的队形位。
   */
  private updateCompanion(member: PartyMember, dt: number): void {
    const anchor = this.active?.mesh.position ?? member.mesh.position;
    const target = member.chaseRest > 0 ? null : this.pickEngageTarget(member, anchor);
    if (!target) {
      this.followActive(member, anchor, dt);
      return;
    }

    const enemyPos = target.mesh.position;
    const reach = this.attackReach(member, target);
    const gap = member.mesh.position.distanceTo(enemyPos) - reach;

    if (gap <= 0.1) {
      // 已经到位：站定、面向目标、开打
      member.mesh.rotation.y = Math.atan2(
        enemyPos.x - member.mesh.position.x,
        enemyPos.z - member.mesh.position.z,
      );
      member.chaseStuck = 0;
      this.tryAttack(member, target);
      return;
    }

    // 目标身侧的落点：按队员序号用黄金角摊开，避免三个人挤在同一个点上互相埋没
    const angle = this.standAngle(member);
    const goalX = enemyPos.x + Math.cos(angle) * reach;
    const goalZ = enemyPos.z + Math.sin(angle) * reach;
    const dx = goalX - member.mesh.position.x;
    const dz = goalZ - member.mesh.position.z;
    const length = Math.hypot(dx, dz) || 1;
    const step = Math.min(COMPANION_SPEED * dt, length);
    const beforeX = member.mesh.position.x;
    const beforeZ = member.mesh.position.z;
    this.slideOnMap(member.mesh.position, (dx / length) * step, (dz / length) * step);
    member.mesh.rotation.y = Math.atan2(dx, dz);
    // 被树/石头卡住超过 0.7 秒就先放弃这只怪，回队形，别在原地撞墙
    const travelled = Math.hypot(member.mesh.position.x - beforeX, member.mesh.position.z - beforeZ);
    member.chaseStuck = travelled < step * 0.35 ? member.chaseStuck + dt : 0;
    if (member.chaseStuck > 0.7) {
      member.chaseStuck = 0;
      member.chaseRest = 1.2;
    }
  }

  /** 回队形：慢慢滑向操控者身后的位置。 */
  private followActive(member: PartyMember, anchor: THREE.Vector3, dt: number): void {
    member.chaseRest = Math.max(0, member.chaseRest - dt);
    member.chaseStuck = 0;
    this.tmp.copy(anchor).add(member.followOffset);
    member.mesh.position.lerp(this.tmp, Math.min(1, dt * 4));
  }

  /**
   * 队友该打谁：以操控者为圆心的索敌圈内挑最近的（远程队友圈更大）：
   * 已经盯上小队的敌人（aggro）放宽一点，被追着打的时候不能还站着归队。
   */
  private pickEngageTarget(member: PartyMember, anchor: THREE.Vector3): Enemy | null {
    const radius =
      AI_ENGAGE_RADIUS + (member.def.range > 3 ? AI_ENGAGE_BONUS_RANGED : 0);
    let best: Enemy | null = null;
    let bestGap = AI_CHASE_RADIUS;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const toAnchor = enemy.mesh.position.distanceTo(anchor);
      if (toAnchor > (enemy.aggro ? radius + 4 : radius)) continue;
      const gap =
        enemy.mesh.position.distanceTo(member.mesh.position) - this.attackReach(member, enemy);
      if (gap < bestGap) {
        bestGap = gap;
        best = enemy;
      }
    }
    return best;
  }

  /** 操控者身边最近的可攻击目标（射程内，按身体半径放宽）。 */
  private findAttackTarget(member: PartyMember): Enemy | null {
    let nearest: Enemy | null = null;
    let bestGap = 0;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const gap =
        enemy.mesh.position.distanceTo(member.mesh.position) - this.attackReach(member, enemy);
      if (gap <= 0 && gap < bestGap) {
        bestGap = gap;
        nearest = enemy;
      }
    }
    return nearest;
  }

  /**
   * 打到目标所需的中心距 = 角色射程 + 怪物占位半径。
   * 不加大体型首领这一截，近战队友得把身体塞进首领模型里才算「够得着」。
   */
  private attackReach(member: PartyMember, enemy: Enemy): number {
    return member.def.range + ENEMIES[enemy.type].scale * 0.5;
  }

  /** 围殴站位角度：黄金角按队员序号摊开。 */
  private standAngle(member: PartyMember): number {
    return Math.max(0, this.members.indexOf(member)) * 2.399963;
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
        enemy.mesh.position.y = 0.16 + Math.sin(this.time * 4.6 + enemy.bobPhase) * 0.11;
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
        this.barHeight(enemy.type) + enemy.mesh.position.y * 0.5,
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
          // 发现玩家先炸一下：短冲刺 + 脚下扬尘，冲上来才有压迫感
          enemy.chargeTimer = enemy.isBoss ? 0.35 : 0.8;
          this.addEffect(enemy.mesh.position, 0xff6a4a, 0.55);
          this.spawnSparks(enemy.mesh.position, 0xd8c8a8, 4, 1.8);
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
      enemy.chargeTimer = Math.max(0, enemy.chargeTimer - dt);
      const def = ENEMIES[enemy.type];
      // 小怪反应更快：蓄力窗口只有首领的六成，出手更急
      const windupTime = enemy.isBoss ? WINDUP_TIME : WINDUP_TIME * 0.6;

      // 进入攻击距离后，冷却尾声抬臂/涨杖，给玩家一个“要出手了”的预告
      if (distance <= enemy.range + 0.5 && enemy.attackTimer > 0) {
        enemy.windUp = enemy.attackTimer < windupTime ? 1 - enemy.attackTimer / windupTime : 0;
      }
      // 预告开始时给一次地面/瞄准提示：首领画危险圈，远程怪拉瞄准线
      if (enemy.windUp > 0 && !enemy.telegraphShown) {
        enemy.telegraphShown = true;
        if (enemy.isBoss) {
          this.spawnTelegraph(enemy.mesh.position, enemy.range + 0.6, windupTime, 0xff5340);
        } else if (def.ranged) {
          this.spawnAimLine(enemy.mesh.position, target.mesh.position, 0xc9a0ff);
        }
      } else if (enemy.windUp === 0) {
        enemy.telegraphShown = false;
      }

      // 刚发现玩家的一次冲刺：小怪扑上来才有“追你”的气势
      const burst = enemy.chargeTimer > 0 ? 1.45 : 1;

      if (def.ranged) {
        if (distance > enemy.range) {
          this.moveEnemyToward(enemy, target.mesh.position, dt, speedScale * burst);
        } else if (distance < 3.5) {
          this.tmp.copy(enemy.mesh.position).sub(target.mesh.position).normalize();
          enemy.mesh.position.addScaledVector(this.tmp, enemy.speed * speedScale * dt * 0.8);
        } else if (enemy.attackTimer <= 0) {
          this.spawnEnemyCast(enemy, 0xc37bff);
          this.spawnProjectile(enemy.mesh.position, target, enemy.atk, false, 0xc37bff, 1.35);
          enemy.attackTimer = enemy.cooldown;
        } else {
          // 射程内等冷却时左右游走，不站着当靶子
          this.strafeAround(enemy, target.mesh.position, dt, speedScale, 0.45);
        }
      } else if (distance > enemy.range) {
        this.moveEnemyToward(enemy, target.mesh.position, dt, speedScale * burst);
      } else if (enemy.attackTimer <= 0) {
        this.damageMember(target, enemy.atk);
        enemy.attackTimer = enemy.cooldown;
        // 首领近战砸地：双臂高举砸下（动画由 slamTimer 驱动）+ 白热爆闪 + 双层地裂环 + 碎石 + 震屏
        if (enemy.isBoss) {
          enemy.slamTimer = 0.5;
          this.spawnBossSlam(target.mesh.position, ENEMIES[enemy.type].accent, enemy.type);
        } else {
          this.spawnEnemyStrike(target.mesh.position, ENEMIES[enemy.type].accent, enemy.type);
          // 小怪出手时向前扑一小步：命中后还有余势，不像是站着挥空
          const dx = target.mesh.position.x - enemy.mesh.position.x;
          const dz = target.mesh.position.z - enemy.mesh.position.z;
          const len = Math.hypot(dx, dz) || 1;
          enemy.lungeX = dx / len;
          enemy.lungeZ = dz / len;
          enemy.lungeTimer = 0.16;
          // 出手瞬间轻微一涨，读起来是“扑上去咬了一口”
          enemy.hitFlash = Math.max(enemy.hitFlash, 0.12);
        }
      } else {
        // 冷却期间贴着目标侧移换位，别站桩
        this.strafeAround(enemy, target.mesh.position, dt, speedScale, 0.62);
      }

      // 扑击余势：短、快，只走位移
      if (enemy.lungeTimer > 0) {
        enemy.lungeTimer = Math.max(0, enemy.lungeTimer - dt);
        const step = 5.6 * dt;
        this.slideOnMap(enemy.mesh.position, enemy.lungeX * step, enemy.lungeZ * step);
      }

      if (enemy.isBoss && !this.bossSummoned && enemy.hp <= enemy.maxHp * 0.5) {
        this.bossSummoned = true;
        // 召唤仪式：大法阵 + 两层冲击环 + 上浮碎光，两个召唤点先亮预告圈，0.75 秒后才钻出藤蔓偶
        const ritual = 0xb18fe8;
        const ritualHot = 0xd6bfff;
        const at = enemy.mesh.position.clone();
        const leftSpawn = new THREE.Vector3(at.x - 2, 0, at.z + 1);
        const rightSpawn = new THREE.Vector3(at.x + 2, 0, at.z + 1);
        enemy.slamTimer = 0.9;
        this.shake = 0.4;
        this.spawnMagicCircle(at, ritual, 3.4);
        this.spawnFlash(this.ringGeometry, ritualHot, at, {
          base: 0.7,
          growth: 4.6,
          life: 0.9,
          offsetY: 0.12,
          rotationX: -Math.PI / 2,
          opacity: 0.55,
          additive: true,
        });
        for (let index = 0; index < 9; index++) {
          this.spawnFlash(this.effectGeometry, ritual, this.jitter(at, 1.6), {
            base: 0.14,
            growth: -0.04,
            life: 0.7 + Math.random() * 0.35,
            offsetY: 0.2,
            vy: 2.2,
            opacity: 0.9,
            additive: true,
          });
        }
        this.spawnSparks(at, ritual, 14, 4.6);
        this.spawnTelegraph(leftSpawn, 0.9, 0.9, ritual);
        this.spawnTelegraph(rightSpawn, 0.9, 0.9, ritual);
        this.spawnMote(leftSpawn.clone().setY(0.4), new THREE.Vector3(at.x, 1.7, at.z), ritual, 0.6, 1.1);
        this.spawnMote(rightSpawn.clone().setY(0.4), new THREE.Vector3(at.x, 1.7, at.z), ritual, 0.6, 1.1);
        this.setStatus(`${ENEMIES[enemy.type].name}开始召唤藤蔓偶`, 2);
        this.schedule(0.75, () => {
          if (!enemy.alive) return;
          this.spawnEnemy('wisp', leftSpawn, null);
          this.spawnEnemy('wisp', rightSpawn, null);
          this.spawnMagicCircle(leftSpawn, ritual, 1.0);
          this.spawnMagicCircle(rightSpawn, ritual, 1.0);
          this.spawnSparks(leftSpawn, ritualHot, 8, 3.4);
          this.spawnSparks(rightSpawn, ritualHot, 8, 3.4);
          this.shake = Math.max(this.shake, 0.22);
        });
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
      const progress = Math.min(1, 1 - effect.life / effect.maxLife);
      // 缓出：开头冲得快、尾巴慢下来，冲击波才有“炸开再摊平”的手感
      const eased = 1 - (1 - progress) * (1 - progress);
      if (!effect.fixed) effect.mesh.scale.setScalar(effect.base + eased * effect.growth);
      if (effect.vy) effect.mesh.position.y += effect.vy * dt;
      if (effect.spin) effect.mesh.rotation.y += dt * effect.spin;
      // 从各自的峰值淡出，而不是统一 0.9 起：预警环、尾焰这类淡入淡出的层次才分得开
      effect.material.opacity = effect.peak * Math.pow(1 - progress, 1.5);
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
    const damage = member.def.atk + member.gearAtk + (this.progress.level - 1) * 2 + this.campAtkBonus();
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
    const power = member.def.atk + member.gearAtk + (this.progress.level - 1) * 2 + this.campAtkBonus();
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
    barGroup.position.set(position.x, this.barHeight(type), position.z);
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
        head: mesh.getObjectByName('head'),
        wingL: mesh.getObjectByName('wingL'),
        wingR: mesh.getObjectByName('wingR'),
        tail: mesh.getObjectByName('tail'),
        orbit: mesh.getObjectByName('orbit'),
        orb: mesh.getObjectByName('orb'),
        orbGlow: mesh.getObjectByName('orbGlow') as THREE.Sprite | undefined,
      },
      walkPhase: Math.random() * Math.PI * 2,
      lastX: position.x,
      lastZ: position.z,
      slamTimer: 0,
      windUp: 0,
      telegraphShown: false,
      chargeTimer: 0,
      lungeTimer: 0,
      lungeX: 0,
      lungeZ: 0,
      circleTimer: 0,
      circleDir: Math.random() < 0.5 ? -1 : 1,
      seen: false,
    };
    this.enemies.push(enemy);
    if (enemy.isBoss) {
      this.boss = enemy;
      this.bossWrap.hidden = false;
    }
    if (nest) nest.enemiesAlive += 1;
  }

  /** 头顶血条高度：按模板实测高度缩放，避免血条陷进首领的胸口。 */
  private barHeight(type: EnemyType): number {
    return (this.templateHeights.get(type) ?? 1.6) * ENEMIES[type].scale + 0.35;
  }

  /** 怪物动画：走路四肢摆动，悬浮体摇摆，boss 待机呼吸 + 环绕碎石旋转。 */
  private updateEnemyAnim(enemy: Enemy, dt: number): void {
    const dx = enemy.mesh.position.x - enemy.lastX;
    const dz = enemy.mesh.position.z - enemy.lastZ;
    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    enemy.lastX = enemy.mesh.position.x;
    enemy.lastZ = enemy.mesh.position.z;
    const moving = speed > 0.25;
    const small = !enemy.isBoss;
    // 小怪步频更快；站着也在小幅抖动，不摆出“站桩”的样子
    enemy.walkPhase += dt * (moving ? (small ? (enemy.type === 'wraith' ? 10.5 : 12.5) : 5.2) : (small ? 4.2 : 1.8));
    const { body, armL, armR, legL, legR, orbit, head, wingL, wingR, tail } = enemy.parts;

    if (legL && legR) {
      // 摆腿幅度放大：小碎步跑起来才像在扑人
      const swing = moving
        ? Math.sin(enemy.walkPhase) * (small ? 0.9 : 0.5)
        : Math.sin(enemy.walkPhase) * (small ? 0.16 : 0);
      legL.rotation.x += (swing - legL.rotation.x) * Math.min(1, dt * 12);
      legR.rotation.x += (-swing - legR.rotation.x) * Math.min(1, dt * 12);
    }
    if (armL && armR) {
      const swing = moving
        ? Math.sin(enemy.walkPhase) * (small ? 0.62 : 0.4)
        : Math.sin(enemy.walkPhase) * (small ? 0.24 : 0.12);
      armL.rotation.x += (swing - armL.rotation.x) * Math.min(1, dt * 10);
      armR.rotation.x += (-swing - armR.rotation.x) * Math.min(1, dt * 10);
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
      // 光晕跟着涨：平时只是一点微光，快出手时整颗杖尖亮起来
      const orbGlow = enemy.parts.orbGlow;
      if (orbGlow) {
        orbGlow.scale.setScalar((0.45 + charge * 0.9) * pulse);
        orbGlow.material.opacity = 0.2 + charge * 0.55;
      }
    }
    if (body) {
      // 待机呼吸：整体躯干轻微起伏；悬浮体（幽火/鬼影）摇摆
      const breathe = 1 + Math.sin(enemy.walkPhase) * (moving ? (small ? 0.05 : 0.03) : 0.04);
      body.scale.y = breathe;
      if (enemy.type === 'wisp' || enemy.type === 'wraith') {
        // 游魂飘着走，左右摆得更明显；藤蔓偶是弹着走
        const sway = enemy.type === 'wraith' ? 0.16 : 0.1;
        body.rotation.z = Math.sin(enemy.walkPhase * 0.7) * (moving ? sway : sway * 0.5);
      }
      // 跑起来上身微微前倾，像在往前扑；停下时缓回直立
      const lean = moving && small ? Math.sin(enemy.walkPhase * 1.2) * 0.07 + 0.06 : 0;
      body.rotation.x += (lean - body.rotation.x) * Math.min(1, dt * 8);
    }
    if (orbit) {
      orbit.rotation.y += dt * 1.6;
      orbit.rotation.x = Math.sin(this.time * 0.8) * 0.18;
    }
    // 头：走路时轻微点头，蓄力时压低，让「要动手」更好读
    if (head) {
      const nod = moving
        ? Math.sin(enemy.walkPhase * 2) * (small ? 0.08 : 0.05)
        : Math.sin(enemy.walkPhase * 0.8) * (small ? 0.05 : 0.03);
      head.rotation.x = nod - enemy.windUp * 0.12 + (enemy.slamTimer > 0 ? 0.18 : 0);
    }
    // 破翼：贴着身体缓慢开合，蓄力时张开一点
    for (const [wing, phase] of [
      [wingL, 0],
      [wingR, Math.PI],
    ] as const) {
      if (!wing) continue;
      const base = typeof wing.userData.baseY === 'number' ? wing.userData.baseY : 0;
      const spread = 0.1 + enemy.windUp * 0.24;
      wing.rotation.y = base + Math.sin(this.time * 1.7 + phase) * spread;
    }
    // 尾巴：左右摆，动起来幅度更大
    if (tail) {
      const base = typeof tail.userData.baseY === 'number' ? tail.userData.baseY : 0;
      tail.rotation.y = base + Math.sin(this.time * 1.5 + enemy.bobPhase) * (moving ? 0.26 : 0.14);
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

  /**
   * 绕着目标侧移：切向速度为主、径向小幅修正，保持在攻击距离附近。
   * 近战在冷却里用它换位，远程在等冷却时用它游走——站着不动的怪最像靶子。
   */
  private strafeAround(enemy: Enemy, target: THREE.Vector3, dt: number, speedScale: number, rate: number): void {
    enemy.circleTimer -= dt;
    if (enemy.circleTimer <= 0) {
      enemy.circleDir *= -1;
      enemy.circleTimer = 0.8 + Math.random();
    }
    const ox = enemy.mesh.position.x - target.x;
    const oz = enemy.mesh.position.z - target.z;
    const distance = Math.hypot(ox, oz) || 1;
    const nx = ox / distance;
    const nz = oz / distance;
    // 想停在 range*0.9 上：太远往回靠，太近往后退
    const radial = Math.max(-1, Math.min(1, (enemy.range * 0.9 - distance) * 1.2));
    const vx = -nz * enemy.circleDir + nx * radial;
    const vz = nx * enemy.circleDir + nz * radial;
    const length = Math.hypot(vx, vz) || 1;
    const step = enemy.speed * speedScale * rate * dt;
    this.slideOnMap(enemy.mesh.position, (vx / length) * step, (vz / length) * step);
    // 侧移时仍然面朝目标，读起来是横着挪步而不是乱走
    enemy.mesh.rotation.y = Math.atan2(-nx, -nz);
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
    const defenseReduction = Math.min(0.35, (member.def.def + member.gearDef + this.progress.level - 1 + this.campDefBonus()) * 0.015);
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
      member.maxHp = member.def.hp + gear.hp + (this.progress.level - 1) * 14 + this.campHpBonus();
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
        const newMax = member.def.hp + gear.hp + (this.progress.level - 1) * 14 + this.campHpBonus();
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
    this.effects.push({ mesh: flash, material, life: 0.3, maxLife: 0.3, base: 0.25 * scale, growth: 1.6 * scale, spin: 1.5, peak: 0.85 });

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
    // 同屏特效上限：大面积团战里宁可少一枚，也不要掉帧
    if (this.effects.length > 140) return;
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
      peak: options.opacity ?? 0.9,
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
    this.spawnFlash(this.discGeometry, color, position, {
      additive: true,
      base: 0.7 * scale,
      growth: 0.6 * scale,
      life: 0.28,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.7,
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

  /** 首领砸地：白热爆闪 + 双层地裂环 + 贴地光池 + 崩起的碎石 + 两组火星 + 按首领主题的余韵。 */
  private spawnBossSlam(impact: THREE.Vector3, accentColor: number, type?: EnemyType): void {
    const accent = this.glowColor(accentColor, 0.5);
    const hot = this.glowColor(accentColor, 0.85);
    // 崩起来的碎块按首领材质换色：木头 / 石灰 / 冰 / 熔渣
    const debris = type === 'boss4' ? 0xbfe8ff : type === 'boss5' ? 0xffb066 : type === 'boss3' ? 0x9aa39a : 0x9d7a4e;
    // 落点白闪：压扁的光斑，先把那块地面照亮
    this.spawnFlash(this.discGeometry, hot, impact, {
      additive: true,
      base: 0.9,
      growth: 1.8,
      life: 0.26,
      offsetY: 0.06,
      rotationX: -Math.PI / 2,
      opacity: 0.95,
    });
    // 主冲击环：粗环 + 实色。亮色 accent（熔岩 / 余烬）直接用原色，深色（苔绿 / 石灰）先提亮一档
    const ringColor = type === 'boss2' || type === 'boss5' ? accentColor : this.glowColor(accentColor, 0.34);
    this.spawnFlash(this.thickRingGeometry, ringColor, impact, {
      base: 0.55,
      growth: 4.0,
      life: 0.6,
      offsetY: 0.09,
      rotationX: -Math.PI / 2,
      opacity: 0.95,
    });
    // 白热粗环：快而短，负责“这一下很重”的第一印象
    this.spawnFlash(this.thickRingGeometry, 0xfff0d8, impact, {
      base: 0.4,
      growth: 1.6,
      life: 0.22,
      offsetY: 0.14,
      rotationX: -Math.PI / 2,
      opacity: 0.95,
      additive: true,
    });
    // 贴地余温只给冰 / 熔岩这两种会发光的首领；木石首领靠扬尘和碎屑，不用色光
    if (type === 'boss4' || type === 'boss5') {
      this.spawnFlash(this.discGeometry, accent, impact, {
        additive: true,
        base: 1.7,
        growth: 1.2,
        life: 0.55,
        offsetY: 0.03,
        rotationX: -Math.PI / 2,
        opacity: 0.3,
      });
    }
    // 碎石：八块从砸点四周崩起来再落回，块头放大一点才看得见
    for (let index = 0; index < 8; index++) {
      this.spawnFlash(this.shardGeometry, index % 3 === 0 ? this.glowColor(debris, 0.35) : debris, this.jitter(impact, 0.6), {
        base: 1.1 + Math.random() * 0.6,
        growth: -0.75,
        life: 0.5 + Math.random() * 0.2,
        offsetY: 0.28,
        vy: 3.2 + Math.random() * 0.8,
        spin: 6 + Math.random() * 4,
        opacity: 0.95,
      });
    }

    // 余韵：一层迟迟不退的地裂环，砸完的地方看起来“还热着”
    this.spawnFlash(this.ringGeometry, accent, impact, {
      base: 1.15,
      growth: 0.85,
      life: 1.25,
      offsetY: 0.05,
      rotationX: -Math.PI / 2,
      opacity: 0.2,
      additive: true,
    });

    // 按首领主题补一口“材质感”：霜雾 / 熔池 / 扬尘 / 木屑苔光
    if (type === 'boss4') {
      this.spawnFlash(this.discGeometry, 0x8fc4dd, impact, {
        base: 1.5,
        growth: 1.9,
        life: 0.85,
        offsetY: 0.13,
        rotationX: -Math.PI / 2,
        opacity: 0.3,
      });
      this.spawnFlash(this.discGeometry, 0xd8f6ff, impact, {
        additive: true,
        base: 1.7,
        growth: 1.6,
        life: 0.6,
        offsetY: 0.15,
        rotationX: -Math.PI / 2,
        opacity: 0.2,
      });
      for (let index = 0; index < 3; index++) {
        this.spawnFlash(this.shardGeometry, 0xbfe8ff, this.jitter(impact, 1.1), {
          base: 0.55,
          growth: -0.2,
          life: 0.48,
          offsetY: 0.5,
          vy: 2.8,
          spin: 8,
          opacity: 0.9,
        });
      }
    } else if (type === 'boss5') {
      this.spawnFlash(this.discGeometry, 0xa83412, impact, {
        base: 1.6,
        growth: 1.5,
        life: 1.1,
        offsetY: 0.1,
        rotationX: -Math.PI / 2,
        opacity: 0.42,
      });
      this.spawnFlash(this.discGeometry, 0xff8a3c, impact, {
        additive: true,
        base: 2.0,
        growth: 1.2,
        life: 0.7,
        offsetY: 0.12,
        rotationX: -Math.PI / 2,
        opacity: 0.3,
      });
      for (let index = 0; index < 6; index++) {
        this.spawnFlash(this.effectGeometry, 0xffb066, this.jitter(impact, 1.3), {
          base: 0.11,
          growth: -0.04,
          life: 0.55 + Math.random() * 0.3,
          offsetY: 0.2,
          vy: 2.4,
          opacity: 0.95,
          additive: true,
        });
      }
    } else if (type === 'boss3') {
      this.spawnFlash(this.discGeometry, 0xb9b2a4, impact, {
        additive: true,
        base: 2.1,
        growth: 1.7,
        life: 0.85,
        offsetY: 0.16,
        rotationX: -Math.PI / 2,
        opacity: 0.18,
      });
    } else {
      // 木质首领：木屑之外再飘几粒苔绿光点
      this.spawnMote(this.jitter(impact, 1.2), this.jitter(impact, 2.2).setY(2.4), 0x9dff9a, 0.5, 1);
      this.spawnMote(this.jitter(impact, 1.2), this.jitter(impact, 2.2).setY(2.2), 0x9dff9a, 0.45, 0.8);
    }

    this.spawnSparks(impact, 0xc2ad8c, 12, 4.8);
    this.spawnSparks(impact, hot, 10, 4.2);
    this.sfx.play('slam', 0.95);
    this.shake = 0.32;
  }

  /** 怪物抬手出手：杖顶白热核心 + 炸开的魔法环 + 脚下法阵 + 从四周吸进杖尖的碎光。 */
  private spawnEnemyCast(enemy: Enemy, color: number): void {
    const hot = this.glowColor(color, 0.75);
    const glow = this.glowColor(color, 0.35);
    const origin = enemy.mesh.position;
    const head = new THREE.Vector3(origin.x, origin.y + 1.05, origin.z);

    // 杖尖：短促白闪 + 两道先后炸开的环，做出“聚够了、放出来”的一瞬间
    this.spawnFlash(this.effectGeometry, hot, head, {
      base: 0.2,
      growth: 0.72,
      life: 0.14,
      offsetY: 0,
      opacity: 1,
      additive: true,
    });
    this.spawnFlash(this.ringGeometry, glow, head, {
      base: 0.12,
      growth: 0.78,
      life: 0.22,
      offsetY: 0,
      rotationX: -Math.PI / 2,
      opacity: 0.9,
      additive: true,
    });
    this.spawnFlash(this.ringGeometry, hot, head, {
      base: 0.08,
      growth: 0.4,
      life: 0.3,
      offsetY: 0.02,
      rotationX: -Math.PI / 2,
      opacity: 0.55,
      additive: true,
    });
    // 脚下法阵：给施法者一个“站定了在念咒”的交代
    this.spawnMagicCircle(origin, glow, 1.1);
    // 吸能：五颗碎光从四周收进杖尖，比单纯闪一下更像在蓄力
    for (let index = 0; index < 7; index++) {
      const angle = Math.random() * Math.PI * 2;
      const from = new THREE.Vector3(
        origin.x + Math.cos(angle) * (0.9 + Math.random() * 0.45),
        origin.y + 0.4 + Math.random() * 0.5,
        origin.z + Math.sin(angle) * (0.9 + Math.random() * 0.45),
      );
      this.spawnMote(from, head, hot, 0.26 + Math.random() * 0.12, 1.25);
    }
    this.spawnSparks(head, hot, 3, 1.4);
    this.playAt('enemyCast', origin, 0.5);
  }

  /** 怪物近战命中：爪痕 + 冲击环 + 贴地光池 + 火星 + 皮屑，被打到要有明确反馈。 */
  private spawnEnemyStrike(position: THREE.Vector3, color: number, type: EnemyType): void {
    const hot = this.glowColor(color, 0.7);
    const glow = this.glowColor(color, 0.3);
    // 幽灵是三道更长的爪痕，藤蔓偶只有两下抽打
    const claws = type === 'wraith' ? 3 : 2;
    this.spawnSlash(position, hot, claws, type === 'wraith' ? 1.15 : 0.95);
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
    this.spawnFlash(this.discGeometry, glow, position, {
      additive: true,
      base: 0.8,
      growth: 0.55,
      life: 0.32,
      offsetY: 0.05,
      rotationX: -Math.PI / 2,
      opacity: 0.45,
    });
    this.spawnSparks(position, hot, 6, 3.2);

    if (type === 'wisp') {
      // 藤蔓抽打：三根带汁的藤刺弹出去，再加几滴绿色树汁
      for (let index = 0; index < 3; index++) {
        const angle = Math.random() * Math.PI * 2;
        const from = new THREE.Vector3(
          position.x + Math.cos(angle) * 0.25,
          position.y + 0.55,
          position.z + Math.sin(angle) * 0.25,
        );
        this.spawnFlash(this.shardGeometry, 0x7fce62, from, {
          base: 0.5,
          growth: -0.22,
          life: 0.4,
          offsetY: 0,
          vy: 2.4,
          spin: 9,
          opacity: 0.9,
        });
      }
      this.spawnSparks(position, 0xa6e884, 4, 2.2);
    } else if (type === 'wraith') {
      // 阴风：一圈慢慢摊开的冷雾，外加几点霜屑
      this.spawnFlash(this.discGeometry, 0xcfefff, position, {
        additive: true,
        base: 1.0,
        growth: 1.5,
        life: 0.62,
        offsetY: 0.12,
        rotationX: -Math.PI / 2,
        opacity: 0.2,
      });
      this.spawnSparks(position, 0xcfe8ff, 3, 1.5);
    } else {
      // 掷骨者万一被贴脸：掉两块骨屑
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
    this.spawnFlash(this.discGeometry, color, position, {
      additive: true,
      base: radius * 0.8,
      growth: radius * 0.5,
      life: 0.55,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.5,
    });
  }

  /**
   * 危险预警：一圈红环从外向里收，收完正好挨打。
   * 内圈反向扩张做“对准”，中间再压一层地面光斑，俯视视角下最难忽略。
   */
  private spawnTelegraph(position: THREE.Vector3, radius: number, life: number, color = 0xff5340): void {
    // 外圈用普通混合：加色混合在土路上会被亮底吃掉，红圈根本看不出危险
    this.spawnFlash(this.ringGeometry, color, position, {
      base: radius,
      growth: -radius * 0.55,
      life,
      offsetY: 0.09,
      rotationX: -Math.PI / 2,
      opacity: 0.85,
    });
    this.spawnFlash(this.ringGeometry, 0xffd0c0, position, {
      base: radius * 0.3,
      growth: radius * 0.45,
      life,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.5,
      additive: true,
    });
    this.spawnFlash(this.discGeometry, color, position, {
      additive: true,
      base: radius * 0.8,
      growth: radius * 0.3,
      life,
      offsetY: 0.04,
      rotationX: -Math.PI / 2,
      opacity: 0.26,
    });
  }

  /** 瞄准线：远程怪蓄力时贴地拉一条线到目标脚下，再在目标脚下点一个小圈。 */
  private spawnAimLine(from: THREE.Vector3, to: THREE.Vector3, color: number, life = WINDUP_TIME): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.max(0.6, Math.hypot(dx, dz));
    const mid = new THREE.Vector3((from.x + to.x) / 2, 0.13, (from.z + to.z) / 2);
    // 贴地细线用普通混合：加色线在土路上会被亮底吃掉
    this.spawnFlash(this.slashGeometry, color, mid, {
      base: 1,
      scaleX: length,
      scaleY: 2.2,
      scaleZ: 1.5,
      life,
      offsetY: 0,
      rotationY: Math.atan2(-dz, dx),
      opacity: 0.72,
    });
    // 目标脚下的小圈
    this.spawnFlash(this.ringGeometry, color, to, {
      base: 0.4,
      growth: 0.12,
      life,
      offsetY: 0.1,
      rotationX: -Math.PI / 2,
      opacity: 0.6,
    });
  }

  /** 汇聚光点：从 from 飞向 to，用在施法吸能、召唤仪式这些“把能量收过来”的场合。 */
  private spawnMote(from: THREE.Vector3, to: THREE.Vector3, color: number, life = 0.32, size = 1): void {
    if (this.pickups.length > 40) return;
    let material = this.moteMaterials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.moteMaterials.set(color, material);
      this.disposables.push(material);
    }
    const mesh = new THREE.Mesh(this.sparkGeometry, material);
    mesh.scale.setScalar(size);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.pickups.push({
      mesh,
      from: from.clone(),
      to: to.clone(),
      life,
      maxLife: life,
      arc: 0.22,
      size,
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
        for (let index = 0; index < 7; index++) {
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

  /** 在以 origin 为圆心、半径 radius 的圆盘里随机取一点：碎块 / 余烬散布用。 */
  private jitter(origin: THREE.Vector3, radius: number): THREE.Vector3 {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * radius;
    return new THREE.Vector3(origin.x + Math.cos(angle) * distance, origin.y, origin.z + Math.sin(angle) * distance);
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
    this.campButton.hidden = true;
    for (const pickup of this.pickups) pickup.mesh.removeFromParent();
    this.pickups.length = 0;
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
      const gatherHint = this.gatherNode
        ? this.moving
          ? ` · 站定即可采${this.gatherNode.kind === 'wood' ? '木头' : '石块'}`
          : ` · 采集中（${this.gatherNode.kind === 'wood' ? '木头' : '石块'} ${this.gatherNode.charges}/${this.gatherNode.maxCharges}）`
        : '';
      this.resourceText.textContent =
        `资源：木头 ${this.progress.resources.wood} · 石块 ${this.progress.resources.stone}` +
        ` · 营地 Lv.${this.progress.campLevel}${gatherHint}`;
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
  private buildRoads(zone: ZoneDef, zoneIndex: number): void {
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

    // 桥头引道 + 河谷：都在可行走区之外，先把地面铺出来
    this.paintBridgeApproaches(bctx, toPx, unit, zone);
    this.paintRiverBand(bctx, toPx, zone, zoneIndex);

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

  /* ── 外环地貌：河谷 / 桥 / 山脉 ─────────────────────────────────────────── */

  /**
   * 空地里的地形细节：倒下的树干、苔藓石堆。
   * 只放在各空地的边角，带碰撞，走过去要绕——地图不再是一整块平地。
   */
  private buildTerrainDetails(zone: ZoneDef, zoneIndex: number): void {
    const woodColor = zoneIndex === 4 ? 0x35201a : zoneIndex === 3 ? 0x4a4238 : 0x53402c;
    const logGeometry = new THREE.CylinderGeometry(0.34, 0.4, 2.7, 7);
    const logMaterial = new THREE.MeshStandardMaterial({
      color: woodColor,
      roughness: 0.96,
      flatShading: true,
    });
    const cutGeometry = new THREE.CircleGeometry(0.33, 7);
    const cutMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(woodColor).lerp(new THREE.Color(0xc0a878), 0.5),
      roughness: 0.9,
      flatShading: true,
    });
    this.zoneDisposables.push(logGeometry, logMaterial, cutGeometry, cutMaterial);
    // 倒木：横躺的树干，两端断面颜色浅一点，一眼看得出是木头
    for (const [x, z, rot] of [
      [-21, 21, 0.5],
      [19, 23, -0.7],
      [-25, -19, 0.2],
      [23, -23, 1.1],
      [15, 10, -0.3],
      [-13, 24, 0.9],
    ] as const) {
      const log = new THREE.Mesh(logGeometry, logMaterial);
      log.position.set(x, 0.36, z);
      log.rotation.set(Math.PI / 2, 0, rot);
      log.castShadow = true;
      log.receiveShadow = true;
      this.zoneGroup.add(log);
      for (const side of [-1, 1] as const) {
        const cut = new THREE.Mesh(cutGeometry, cutMaterial);
        cut.position.set(x + Math.cos(rot) * 1.36 * side, 0.36, z - Math.sin(rot) * 1.36 * side);
        cut.rotation.set(0, rot + (side < 0 ? Math.PI : 0), 0);
        this.zoneGroup.add(cut);
      }
      this.colliders.push({ x, z, r: 0.9 });
    }

    // 苔藓石堆：几块大小不一的石头挤在一起，顶上再压一块苔藓
    const boulderGeometry = new THREE.DodecahedronGeometry(0.55, 0);
    const boulderMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(zone.prop).lerp(new THREE.Color(0x585b52), 0.45),
      roughness: 0.96,
      flatShading: true,
    });
    const mossMaterial = new THREE.MeshStandardMaterial({
      color: zoneIndex === 3 ? 0x7fb0c2 : zoneIndex === 4 ? 0x5a3a2c : 0x46703c,
      roughness: 0.95,
      flatShading: true,
    });
    this.zoneDisposables.push(boulderGeometry, boulderMaterial, mossMaterial);
    const random = this.seededRandom(zoneIndex * 311 + 7);
    for (const [x, z] of [
      [-24, 15],
      [24, 17],
      [-27, 27],
      [27, -21],
    ] as const) {
      for (let i = 0; i < 3; i++) {
        const scale = 0.7 + random() * 0.7;
        const rock = new THREE.Mesh(boulderGeometry, boulderMaterial);
        rock.position.set(x + (random() - 0.5) * 1.6, scale * 0.4, z + (random() - 0.5) * 1.6);
        rock.rotation.set(random() * 0.5, random() * 3, random() * 0.4);
        rock.scale.setScalar(scale);
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.zoneGroup.add(rock);
        if (i === 0) {
          const moss = new THREE.Mesh(boulderGeometry, mossMaterial);
          moss.position.copy(rock.position);
          moss.position.y += scale * 0.32;
          moss.scale.setScalar(scale * 0.62);
          moss.rotation.copy(rock.rotation);
          this.zoneGroup.add(moss);
        }
      }
      this.colliders.push({ x, z, r: 1.1 });
    }
  }

  /** 河道中心线半径：三条正弦叠加，避免出现「正圆护城河」的机械感。 */
  private riverMid(angle: number): number {
    return (
      RIVER_RADIUS +
      Math.sin(angle * 3) * 1.6 +
      Math.sin(angle * 5 + 1.1) * 0.8 +
      Math.sin(angle * 9 + 0.4) * 0.3
    );
  }

  /** 河道半宽：宽窄不一，弯道处略宽（像被水流冲出来的）。 */
  private riverHalf(angle: number): number {
    return RIVER_WIDTH / 2 + Math.sin(angle * 7 + 2.1) * 0.55;
  }

  /** 该点是否落在河道里（含岸边缓冲）：河上不该长树。 */
  private insideRiver(x: number, z: number, pad = 1.2): boolean {
    const angle = Math.atan2(z, x);
    const distance = Math.hypot(x, z);
    return Math.abs(distance - this.riverMid(angle)) < this.riverHalf(angle) + pad;
  }

  /** 该点是否在桥头引道上（引道范围内不种树，让路真的通到桥上）。 */
  private onBridgeApproach(x: number, z: number): boolean {
    for (const [dx, dz] of BRIDGE_DIRS) {
      // 沿桥轴的距离 / 侧向偏移
      const along = x * dx + z * dz;
      const cross = Math.abs(x * dz - z * dx);
      if (along > 36 && along < 46.5 && cross < 3.6) return true;
    }
    return false;
  }

  /** 把河谷画进地面贴图：湿岸 + 河床，水面网格再盖在上面。 */
  private paintRiverBand(
    ctx: CanvasRenderingContext2D,
    toPx: (world: number) => number,
    zone: ZoneDef,
    zoneIndex: number,
  ): void {
    const wet = new THREE.Color(zoneIndex === 4 ? 0x2a1412 : 0x1e2a26)
      .lerp(new THREE.Color(zone.ground), 0.35)
      .getHexString();
    const bed = new THREE.Color(zoneIndex === 4 ? 0x431a12 : 0x162522).getHexString();
    const rim = new THREE.Color(zoneIndex === 3 ? 0xd8eef7 : 0x9a8e78).getHexString();

    const steps = 192;
    const ring = (extra: number, inner: boolean, start: boolean): void => {
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const half = this.riverHalf(angle) + extra;
        const radius = this.riverMid(angle) + (inner ? -half : half);
        const px = toPx(Math.cos(angle) * radius);
        const py = toPx(Math.sin(angle) * radius);
        if (start && i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    // 湿泥岸：比水面宽一圈，读起来就是「被水浸过的河滩」
    ctx.beginPath();
    ring(1.7, false, true);
    ring(1.7, true, false);
    ctx.closePath();
    ctx.fillStyle = `#${wet}`;
    ctx.fill();

    // 河床：水面下方的暗色，水波透明时露出来也不像地面
    ctx.beginPath();
    ring(0.3, false, true);
    ring(0.3, true, false);
    ctx.closePath();
    ctx.fillStyle = `#${bed}`;
    ctx.fill();

    // 岸线碎石：沿两侧岸撒一圈浅色小点
    for (let i = 0; i < 900; i++) {
      const angle = Math.random() * Math.PI * 2;
      const side = Math.random() < 0.5 ? -1 : 1;
      const radius = this.riverMid(angle) + side * (this.riverHalf(angle) + 0.35 + Math.random() * 1.5);
      ctx.globalAlpha = 0.25 + Math.random() * 0.4;
      ctx.fillStyle = `#${rim}`;
      ctx.beginPath();
      ctx.arc(toPx(Math.cos(angle) * radius), toPx(Math.sin(angle) * radius), 1 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** 桥头引道：从可行走边界一路铺到桥面，别让路在半路断掉。 */
  private paintBridgeApproaches(
    ctx: CanvasRenderingContext2D,
    toPx: (world: number) => number,
    unit: number,
    zone: ZoneDef,
  ): void {
    const dirt = new THREE.Color(zone.path).lerp(new THREE.Color(0x574434), 0.3);
    const light = dirt.clone().lerp(new THREE.Color(0xffffff), 0.16);
    ctx.strokeStyle = `#${dirt.getHexString()}`;
    ctx.lineWidth = 5.2 * unit;
    ctx.lineCap = 'round';
    for (const [dx, dz] of BRIDGE_DIRS) {
      ctx.beginPath();
      ctx.moveTo(toPx(dx * 36), toPx(dz * 36));
      ctx.lineTo(toPx(dx * 46.5), toPx(dz * 46.5));
      ctx.stroke();
    }
    // 车辙：引道中央一条亮纹
    ctx.strokeStyle = `#${light.getHexString()}`;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.4 * unit;
    for (const [dx, dz] of BRIDGE_DIRS) {
      ctx.beginPath();
      ctx.moveTo(toPx(dx * 36), toPx(dz * 36));
      ctx.lineTo(toPx(dx * 46.5), toPx(dz * 46.5));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** 水面贴图：横向流动的波纹（左右各画一份，滚动时无缝）。 */
  private buildWaterTexture(base: number, crest: number): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const baseColor = new THREE.Color(base);
      const crestColor = new THREE.Color(crest);
      ctx.fillStyle = `#${baseColor.getHexString()}`;
      ctx.fillRect(0, 0, size, size);

      // 深浅水团：大块低对比色斑
      for (let i = 0; i < 90; i++) {
        const shade = baseColor.clone().lerp(new THREE.Color(0x000000), 0.32 + Math.random() * 0.2);
        ctx.globalAlpha = 0.12 + Math.random() * 0.16;
        ctx.fillStyle = `#${shade.getHexString()}`;
        const cx = Math.random() * size;
        const cy = Math.random() * size;
        const r = 20 + Math.random() * 70;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 波纹亮线：短横条，滚动时就是水流
      for (let i = 0; i < 260; i++) {
        const len = 12 + Math.random() * 52;
        const thickness = 1 + Math.random() * 2.6;
        const x = Math.random() * size;
        const y = Math.random() * size;
        const tint = crestColor.clone().lerp(new THREE.Color(0xffffff), Math.random() * 0.45);
        ctx.globalAlpha = 0.1 + Math.random() * 0.28;
        ctx.strokeStyle = `#${tint.getHexString()}`;
        ctx.lineWidth = thickness;
        ctx.lineCap = 'round';
        for (const offset of [-size, 0, size]) {
          ctx.beginPath();
          ctx.moveTo(x + offset, y);
          ctx.quadraticCurveTo(x + offset + len * 0.5, y - 3, x + offset + len, y);
          ctx.stroke();
        }
      }
      // 高光碎点：太阳打在水面上的反光
      for (let i = 0; i < 420; i++) {
        ctx.globalAlpha = 0.18 + Math.random() * 0.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.random() * size, Math.random() * size, Math.random() * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = 4;
    return texture;
  }

  /** 河谷水面：沿摆动圆环铺一条带状网格，贴图沿环向滚动。 */
  private buildRiver(zone: ZoneDef, zoneIndex: number): void {
    const palette: readonly [number, number, number, number][] = [
      [0x1d3f49, 0x5f8f8c, 0x0d1f24, 0.012], // 晨雾：青灰水面
      [0x2b3f31, 0x76926a, 0x141c14, 0.009], // 枯木：发绿的死水
      [0x274249, 0x6f9aa1, 0x101c20, 0.013], // 峡谷：冷调石水
      [0x5d8ba3, 0xbfe4f2, 0x16272f, 0.005], // 霜寒：凝滞的冰河
      [0x2e0f08, 0xff7a30, 0x2a0b06, 0.02], // 熔烬：岩浆河
    ];
    const [base, crest, _deep, flow] = palette[zoneIndex] ?? palette[0];
    this.waterFlow = flow;

    const segments = 192;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const mid = this.riverMid(angle);
      const half = this.riverHalf(angle) * 0.92;
      for (let side = 0; side < 2; side++) {
        const radius = mid + (side === 0 ? -half : half);
        positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        uvs.push((i / segments) * 9, side);
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    this.waterTexture = this.buildWaterTexture(base, crest);
    this.waterMaterial = new THREE.MeshStandardMaterial({
      map: this.waterTexture,
      transparent: true,
      opacity: zoneIndex === 3 ? 0.97 : 0.95,
      roughness: zoneIndex === 3 ? 0.6 : zoneIndex === 4 ? 0.55 : 0.42,
      metalness: zoneIndex === 3 ? 0.05 : 0.06,
      // 岩浆：自发光跟着贴图走（emissiveMap），只有亮纹在发光，
      // 整片同色自发光会把河变成一条橙色马路
      emissive: new THREE.Color(zoneIndex === 4 ? 0xff7a30 : 0x000000),
      emissiveMap: zoneIndex === 4 ? this.waterTexture : null,
      emissiveIntensity: zoneIndex === 4 ? 1.5 : 0,
      depthWrite: false,
    });
    const water = new THREE.Mesh(geometry, this.waterMaterial);
    water.position.y = 0.075;
    water.renderOrder = 2;
    this.zoneDisposables.push(geometry, this.waterTexture, this.waterMaterial);
    this.zoneGroup.add(water);

    // 岸线泡沫：沿水面两侧各贴一条窄带（跟着河道摆动走，不能用正圆环）
    const foamColor = new THREE.Color(crest).lerp(new THREE.Color(0xffffff), 0.2);
    const foamPositions: number[] = [];
    const foamIndices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const mid = this.riverMid(angle);
      const half = this.riverHalf(angle) * 0.92;
      for (const side of [-1, 1] as const) {
        const radius = mid + side * half;
        foamPositions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        foamPositions.push(Math.cos(angle) * (radius + side * 0.42), 0, Math.sin(angle) * (radius + side * 0.42));
      }
      if (i === segments) continue;
      const base = i * 4;
      foamIndices.push(base, base + 4, base + 5, base, base + 5, base + 1);
      foamIndices.push(base + 2, base + 3, base + 7, base + 2, base + 7, base + 6);
    }
    const foamGeometry = new THREE.BufferGeometry();
    foamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(foamPositions, 3));
    foamGeometry.setIndex(foamIndices);
    foamGeometry.computeVertexNormals();
    const foamMaterial = new THREE.MeshBasicMaterial({
      color: foamColor.getHex(),
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const foam = new THREE.Mesh(foamGeometry, foamMaterial);
    foam.position.y = 0.082;
    foam.renderOrder = 3;
    this.zoneDisposables.push(foamGeometry, foamMaterial);
    this.zoneGroup.add(foam);

    // 河滩芦苇 / 白石：只在岸外一圈，随机角度撒
    const random = this.seededRandom(zoneIndex * 631 + 17);
    const reedGeometry = new THREE.ConeGeometry(0.1, 0.9, 4);
    const reedMaterial = new THREE.MeshStandardMaterial({
      color: zoneIndex === 4 ? 0x3a1a14 : 0x6f8a5a,
      roughness: 0.9,
    });
    const stoneGeometry = new THREE.DodecahedronGeometry(0.3, 0);
    const stoneMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(zone.prop).lerp(new THREE.Color(0x6d6a63), 0.4),
      roughness: 0.95,
    });
    const reeds = new THREE.InstancedMesh(reedGeometry, reedMaterial, 150);
    const stones = new THREE.InstancedMesh(stoneGeometry, stoneMaterial, 90);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 150; i++) {
      const angle = random() * Math.PI * 2;
      const side = random() < 0.5 ? -1 : 1;
      const radius =
        this.riverMid(angle) + side * (this.riverHalf(angle) + 0.35 + random() * 2.4);
      dummy.position.set(Math.cos(angle) * radius, 0.45 + random() * 0.25, Math.sin(angle) * radius);
      dummy.rotation.set((random() - 0.5) * 0.3, random() * 3, (random() - 0.5) * 0.3);
      dummy.scale.setScalar(0.7 + random() * 0.8);
      dummy.updateMatrix();
      reeds.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < 90; i++) {
      const angle = random() * Math.PI * 2;
      const side = random() < 0.5 ? -1 : 1;
      const radius =
        this.riverMid(angle) + side * (this.riverHalf(angle) + 0.2 + random() * 2.8);
      dummy.position.set(Math.cos(angle) * radius, 0.12, Math.sin(angle) * radius);
      dummy.rotation.set(random(), random() * 3, random());
      dummy.scale.setScalar(0.5 + random() * 1.1);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
    }
    reeds.instanceMatrix.needsUpdate = true;
    stones.instanceMatrix.needsUpdate = true;
    reeds.castShadow = true;
    this.zoneDisposables.push(reedGeometry, reedMaterial, stoneGeometry, stoneMaterial, reeds, stones);
    this.zoneGroup.add(reeds, stones);
  }

  /** 四座石桥：跨过河谷，把四个路口接出去。 */
  private buildBridges(zone: ZoneDef, zoneIndex: number): void {
    // 桥要用「石头」的灰，别用 zone.prop（霜寒/熔烬那种亮色会把桥面变成一块白板）
    const stoneColor = new THREE.Color(0x3a3730).lerp(new THREE.Color(zone.prop), 0.12).getHex();
    const deckColor = new THREE.Color(stoneColor).lerp(new THREE.Color(0x4e4a42), 0.4).getHex();
    const woodColor = zoneIndex === 4 ? 0x40201c : 0x5c4030;
    const glowColor = zoneIndex === 4 ? 0xff8a4a : 0xffd9a0;
    const length = 14.6;
    const width = 3.7;

    for (const [dx, dz] of BRIDGE_DIRS) {
      const group = new THREE.Group();
      group.position.set(dx * RIVER_RADIUS, 0, dz * RIVER_RADIUS);
      group.rotation.y = Math.atan2(dx, dz);
      this.zoneGroup.add(group);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.3, length),
        new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.88, flatShading: true }),
      );
      deck.position.y = 0.52;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);
      this.zoneDisposables.push(deck.geometry, deck.material as THREE.Material);

      // 桥台：两端压在岸上，桥面才不会悬空
      for (const side of [-1, 1] as const) {
        const abutment = new THREE.Mesh(
          new THREE.BoxGeometry(width + 0.6, 1.1, 2),
          new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.92, flatShading: true }),
        );
        abutment.position.set(0, 0.02, side * (length / 2 - 1));
        abutment.castShadow = true;
        abutment.receiveShadow = true;
        group.add(abutment);
        this.zoneDisposables.push(abutment.geometry, abutment.material as THREE.Material);
      }

      // 拱肋：扁弧从水下抬起，桥身就有了「拱桥」的剪影
      for (const side of [-1, 1] as const) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(4.2, 0.22, 6, 14, Math.PI),
          new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.92 }),
        );
        rib.rotation.y = Math.PI / 2;
        rib.rotation.z = Math.PI;
        rib.scale.set(1, 0.3, 1);
        rib.position.set(side * 1.5, -0.6, 0);
        group.add(rib);
        this.zoneDisposables.push(rib.geometry, rib.material as THREE.Material);
      }

      // 栏杆：立柱 + 上下两道横杆
      const postGeometry = new THREE.BoxGeometry(0.2, 0.86, 0.2);
      const postMaterial = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.85 });
      const railGeometry = new THREE.BoxGeometry(0.16, 0.13, length - 0.6);
      const railMaterial = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.8 });
      this.zoneDisposables.push(postGeometry, postMaterial, railGeometry, railMaterial);
      for (const side of [-1, 1] as const) {
        for (let i = 0; i < 6; i++) {
          const post = new THREE.Mesh(postGeometry, postMaterial);
          post.position.set(side * (width / 2 - 0.12), 1.02, -length / 2 + 0.9 + i * ((length - 1.8) / 5));
          post.castShadow = true;
          group.add(post);
        }
        for (const railY of [0.98, 1.38] as const) {
          const rail = new THREE.Mesh(railGeometry, railMaterial);
          rail.position.set(side * (width / 2 - 0.12), railY, 0);
          rail.castShadow = true;
          group.add(rail);
        }
      }

      // 桥头灯：夜里过桥有个亮点，构图也稳
      const lampMaterial = new THREE.MeshStandardMaterial({
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 1.4,
        roughness: 0.4,
      });
      const glowMaterial = new THREE.SpriteMaterial({
        map: this.getGlowTexture(),
        color: glowColor,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.zoneDisposables.push(lampMaterial, glowMaterial);
      for (const side of [-1, 1] as const) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lampMaterial);
        lamp.position.set(0, 1.55, side * (length / 2 - 0.4));
        group.add(lamp);
        const glow = new THREE.Sprite(glowMaterial);
        glow.position.copy(lamp.position);
        glow.scale.setScalar(1.7);
        group.add(glow);
      }
    }
  }

  /**
   * 山脉：只铺在「远离相机」的半边（x + z < 0）。
   * 相机在 +x+z 上方俯视，近侧的高峰会把战场挡掉，远侧的高峰才会成为背景。
   * 用实例化网格画，几十座峰只有两次 draw call。
   */
  private buildMountains(zone: ZoneDef, zoneIndex: number): void {
    const random = this.seededRandom(zoneIndex * 7877 + 1337);
    // 山体比地面亮一档：从云海上方看就是一道石灰色山脊
    const rock = new THREE.Color(zone.prop).lerp(new THREE.Color(0x4a4942), 0.72);
    const rockDark = rock.clone().lerp(new THREE.Color(zone.fog), 0.45);
    const rockLight = rock.clone().lerp(new THREE.Color(0xa8a49a), 0.5);
    const capColor = new THREE.Color(
      zoneIndex === 3 ? 0xe6f6ff : zoneIndex === 4 ? 0xff8a4a : 0xc9d6db,
    );
    const upperTint = new THREE.Color(
      zoneIndex === 4 ? 0xd07a4a : zoneIndex === 3 ? 0xcfe4ec : 0xb9b3a6,
    );

    const peaks: { x: number; z: number; radius: number; height: number; spin: number; shade: number }[] = [];
    const addPeak = (x: number, z: number, radius: number, height: number): void => {
      peaks.push({ x, z, radius, height, spin: random() * Math.PI, shade: random() });
    };

    for (let i = 0; i < 46; i++) {
      const angle = (i / 46) * Math.PI * 2 + (random() - 0.5) * 0.09;
      // 近侧不要（会挡住战场）；四个桥口留出山隘缺口
      if (Math.cos(angle) + Math.sin(angle) > 0.05) continue;
      let blocked = false;
      for (const [dx, dz] of BRIDGE_DIRS) {
        const axis = Math.atan2(dz, dx);
        let diff = Math.abs(angle - axis);
        diff = Math.min(diff, Math.PI * 2 - diff);
        if (diff < 0.22) blocked = true;
      }
      if (blocked && random() < 0.75) continue;

      // 近岸山脊：紧贴河对岸（半径 51~57），远山再往后叠一层
      const inner = random() < 0.58;
      const radius = inner ? 57 + random() * 7 : 65 + random() * 18;
      const height = inner ? 9 + random() * 9 : 16 + random() * 15;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      addPeak(x, z, (inner ? 2.8 : 4.6) + random() * (inner ? 1.8 : 4.2), height);

      // 副峰：主峰旁边再堆一座小的，连起来就是山脊而不是孤零零的锥子
      if (random() < 0.7) {
        const offsetAngle = angle + (random() - 0.5) * 0.16;
        const offsetRadius = radius + (random() - 0.5) * 7;
        addPeak(
          Math.cos(offsetAngle) * offsetRadius,
          Math.sin(offsetAngle) * offsetRadius,
          height * (0.45 + random() * 0.35),
          height * (0.55 + random() * 0.3),
        );
      }
    }

    const rockGeometry = new THREE.ConeGeometry(1, 1, 7, 1);
    rockGeometry.computeVertexNormals();
    const rockMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      flatShading: true,
    });
    const upperMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      flatShading: true,
    });
    const capMaterial = new THREE.MeshStandardMaterial({
      color: capColor,
      roughness: 0.8,
      flatShading: true,
      emissive: new THREE.Color(zoneIndex === 4 ? 0xff6a2a : 0x000000),
      emissiveIntensity: zoneIndex === 4 ? 1.1 : 0,
    });

    // 三层：暗色山脚 / 亮色上半 / 雪顶。分层上色比单锥体多了明暗过渡，远看才像山
    const tall = peaks.filter((peak) => peak.height > 12);
    const snowy = peaks.filter((peak) => peak.height > 16);
    const rockMeshes = new THREE.InstancedMesh(rockGeometry, rockMaterial, peaks.length);
    const upperMeshes = new THREE.InstancedMesh(rockGeometry, upperMaterial, Math.max(1, tall.length));
    const capMeshes = new THREE.InstancedMesh(rockGeometry, capMaterial, Math.max(1, snowy.length));

    const dummy = new THREE.Object3D();
    for (const [index, peak] of peaks.entries()) {
      dummy.position.set(peak.x, peak.height / 2 - 1.1, peak.z);
      dummy.rotation.set(0, peak.spin, 0);
      dummy.scale.set(peak.radius, peak.height, peak.radius * (0.82 + random() * 0.4));
      dummy.updateMatrix();
      rockMeshes.setMatrixAt(index, dummy.matrix);
      const shade = rockDark
        .clone()
        .lerp(rockLight, peak.shade * 0.5)
        .multiplyScalar(0.9);
      rockMeshes.setColorAt(index, shade);
    }
    for (const [index, peak] of tall.entries()) {
      const upperHeight = peak.height * 0.48;
      dummy.position.set(peak.x, peak.height - upperHeight / 2 - 1.1, peak.z);
      dummy.rotation.set(0, peak.spin, 0);
      dummy.scale.set(peak.radius * 0.68, upperHeight, peak.radius * 0.56);
      dummy.updateMatrix();
      upperMeshes.setMatrixAt(index, dummy.matrix);
      upperMeshes.setColorAt(index, rockLight.clone().multiplyScalar(0.46).lerp(upperTint, 0.25));
    }
    for (const [index, peak] of snowy.entries()) {
      const capHeight = peak.height * 0.26;
      dummy.position.set(peak.x, peak.height - capHeight / 2 - 1.1, peak.z);
      dummy.rotation.set(0, peak.spin, 0);
      dummy.scale.set(peak.radius * 0.32, capHeight, peak.radius * 0.27);
      dummy.updateMatrix();
      capMeshes.setMatrixAt(index, dummy.matrix);
    }
    rockMeshes.instanceMatrix.needsUpdate = true;
    if (rockMeshes.instanceColor) rockMeshes.instanceColor.needsUpdate = true;
    upperMeshes.instanceMatrix.needsUpdate = true;
    if (upperMeshes.instanceColor) upperMeshes.instanceColor.needsUpdate = true;
    capMeshes.instanceMatrix.needsUpdate = true;
    this.zoneDisposables.push(
      rockGeometry, rockMaterial, upperMaterial, capMaterial, rockMeshes, upperMeshes, capMeshes,
    );
    this.zoneGroup.add(rockMeshes, upperMeshes, capMeshes);
  }

  /** 河对岸的荒林：远侧稀疏散几棵树和石头，别让云海下面的空地是一块纯色板。 */
  private buildOuterRing(zone: ZoneDef, zoneIndex: number): void {
    const random = this.seededRandom(zoneIndex * 4319 + 97);
    const count = 110;
    const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.26, 1.5, 5);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x4c382a, roughness: 0.95 });
    const foliageGeometry = new THREE.ConeGeometry(0.95, 1.7, 6);
    const foliageMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(zone.ground).lerp(new THREE.Color(0x1d2a22), 0.55),
      roughness: 0.9,
      flatShading: true,
    });
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
    const crowns = new THREE.InstancedMesh(foliageGeometry, foliageMaterial, count);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < count * 4 && placed < count; i++) {
      const angle = random() * Math.PI * 2;
      // 只铺远侧（x + z < 0）：近侧的高树会挡住战场下沿
      if (Math.cos(angle) + Math.sin(angle) > -0.05) continue;
      const radius = 60 + random() * 20;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const scale = 0.8 + random() * 0.9;
      dummy.position.set(x, 0.75 * scale, z);
      dummy.rotation.set(0, random() * 3, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      const crownHeight = 1.9 * scale;
      dummy.position.set(x, crownHeight, z);
      dummy.rotation.set(0, random() * 3, 0);
      dummy.scale.set(scale, scale * (0.8 + random() * 0.6), scale);
      dummy.rotation.y = random() * 3;
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    for (let i = placed; i < count; i++) {
      dummy.position.set(0, -20, 0);
      dummy.scale.setScalar(0.01);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    this.zoneDisposables.push(
      trunkGeometry, trunkMaterial, foliageGeometry, foliageMaterial, trunks, crowns,
    );
    this.zoneGroup.add(trunks, crowns);
  }

  /** 外环地貌总装：河谷 → 桥 → 山脉 → 对岸荒林。全在可行走区之外，不参与碰撞。 */
  private buildScenery(zone: ZoneDef, zoneIndex: number): void {
    this.buildRiver(zone, zoneIndex);
    this.buildBridges(zone, zoneIndex);
    this.buildMountains(zone, zoneIndex);
    this.buildOuterRing(zone, zoneIndex);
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
