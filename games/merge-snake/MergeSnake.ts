import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { el } from '@/dom';
import type { GameContext, GameModule } from '@/mountGame';
import { Arena, type Delivery } from './Arena';
import { Blocks, createNumberAtlas } from './Blocks';
import { BotBrain } from './Bots';
import { Controls } from './Controls';
import { Fx } from './Fx';
import { addGloss, SUN_OFFSET } from './Gloss';
import { Hud, type BoardEntry, type GoalTone } from './Hud';
import { Lava } from './Lava';
import { Maze, cellOf } from './Maze';
import { ModeMenu } from './ModeMenu';
import { Overlays } from './Overlays';
import { Props } from './Props';
import {
  ARENA_RADIUS,
  ATLAS_COLUMNS,
  BOT_COUNT,
  BOT_LARGE_TOTAL,
  BOT_MEDIUM_TOTAL,
  BOT_RESPAWN_GROWUP_SECONDS,
  BOT_RESPAWN_SECONDS,
  BOT_SHIELD_SECONDS,
  BOT_SPAWN_RING,
  BOT_SPEED_RANGE,
  BOT_TIERS,
  BOT_TURN_RATE,
  CHEST_VALUE,
  LAVA_CAUTION_RANGE,
  LAVA_ENTRANTS,
  LAVA_HEAT_RANGE,
  LAVA_LATE_FROM,
  LAVA_LATE_HUNT_RANGE,
  LAVA_OVERTIME_AT,
  LAVA_WARN_SECONDS,
  LAVA_WAVES,
  MAGNET,
  MAZE_BOT_TIERS,
  MAZE_BOTS,
  MAZE_CELLS,
  MAZE_EXIT_HEAD,
  MAZE_HUNT_RANGE,
  MODES,
  PLAYER_SPEED,
  PLAYER_TURN_RATE,
  SPRINT,
  SUDDEN_RANGE,
  SUDDEN_SECONDS,
  WIN_TOTAL,
  botNames,
  clamp,
  GRACE_END_RANGE,
  GRACE_EXTEND_SECONDS,
  graceSeconds,
  randomBetween,
  valueColor,
  wrapAngle,
  type Mode,
} from './Rules';
import { Sfx } from './Sfx';
import { Snake } from './Snake';

/** 数字图集里有哪些数值 */
const VALUES = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
/** 胜利庆祝多久，然后交给外壳出结束面板 */
const WIN_SECONDS = 2.2;
/** 死亡收尾多久 */
const DEATH_SECONDS = 1.6;
/** 镜头俯角 */
const CAMERA_PITCH = THREE.MathUtils.degToRad(56);
/** 镜头在焦点后上方的方向（镜头不动：一直从场地的南边看，转的是画面里的蛇） */
const CAMERA_DIRECTION = new THREE.Vector3(0, Math.sin(CAMERA_PITCH), Math.cos(CAMERA_PITCH));
/** 视线中心往蛇头前方挪这么多，前方多留一点视野 */
const LOOK_AHEAD = 4;
/** 影子覆盖视线中心周围这么大一块（半宽，单位） */
const SHADOW_SPREAD = 38;
/** 眨眼多久一次、每次闭多久 */
const BLINK_EVERY = 3.6;
const BLINK_SECONDS = 0.14;
/** 眨眼的时候眼睛压到多扁 */
const BLINK_SQUASH = 0.12;
/**
 * 眼睛的朝向（蛇头本地坐标：y 朝上、z 朝前）：朝上偏前 36.9°。眨眼时眼睛沿着它压扁，
 * 压扁以后正好贴在头顶前坡上
 */
const EYE_AXIS = new THREE.Vector3(0, 0.8, 0.6);
/** 拐弯的时候高光往要拐的那边挪多少（乘以倾斜的程度） */
const LOOK_SHIFT = 0.32;
/** 头顶数字的底边离蛇头底面多高（蛇头边长为 1）。数字正对镜头立着，底边要让开鼓出来的眼睛和高光 */
const NUMBER_LIFT = 1.17;
/** 数字往蛇头前面（离镜头远的那边）挪多少：脸在蛇头后面对着镜头，居中的话正好压在眼睛上 */
const NUMBER_BACK = 0.15;
/** 皇冠浮在蛇头顶上多高：玩家戴的时候要让开鼓出来的眼睛和立着的数字 */
const CROWN_LIFT = { player: 0.5, bot: 0.12 };
/** 镜头横向能看到多少个单位：竖屏窄一点（再乘上随蛇头变大的倍数） */
const VIEW_WIDTH = { landscape: 30, portrait: 16 };
/** 熔岩模式要多看一点，才知道熔岩从哪边来 */
const LAVA_VIEW_EXTRA = { landscape: 6, portrait: 3 };
/** 开始画面和模式选择页：圆场把整块收进来，迷宫收那块方格 */
const IDLE_VIEW_WIDTH = { circle: (ARENA_RADIUS + 5) * 2, maze: MAZE_CELLS + 10 };
const AMBIENT_VOLUME = 0.12;
const LAVA_VOLUME = 0.3;
const SPRINT_VOLUME = 0.34;
/** 排行榜多久刷新一次 */
const BOARD_INTERVAL = 0.25;
/** 出生点：场地中心 */
const ORIGIN = new THREE.Vector3();
/** 被熔岩吞掉的方块、机器人开的宝箱，只在离玩家这么近时才出声、冒火星 */
const NEAR_RANGE = 26;
/** 箭头离画布四边至少这么多像素（上边要避开 HUD，下边要避开冲刺按钮） */
const ARROW_MARGIN = { x: 34, top: 104, bottom: 84 };
const STORAGE_MODE = 'gameset:merge-snake:mode';
const STORAGE_CLEARED = 'gameset:merge-snake:cleared';

type Phase = 'choosing' | 'playing' | 'won' | 'dead';
type WinKind = 'total' | 'last' | 'overtime' | 'exit';
type LossKind = 'eaten' | 'lava' | 'overtime';

const WIN_TEXT: Record<WinKind, string> = {
  total: '合成 2048！',
  last: '活到最后！',
  overtime: '加时判定：总分第一！',
  exit: '找到出口！',
};
const LOSS_TEXT: Record<LossKind, string> = {
  eaten: '被吃掉了',
  lava: '掉进熔岩了',
  overtime: '加时判定：总分不是第一',
};

/**
 * 翻倍贪吃蛇：一条停不下来的方块蛇，吃数字方块长大，相同数字两两合成翻倍。
 * 三个模式共用这套规则，只是目标不同——无尽：合到 2048；熔岩：活到最后；迷宫：走出出口。规则见 DESIGN.md。
 * 外壳的开始 / 重开都先进模式选择页；外壳只在开局之后才调用 update()，所以开始画面是一帧静态的场地。
 */
export class MergeSnake implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 320);
  /** ctx.end() 之后继续播多久再出结束面板：死亡 1.6 秒，胜利 2.2 秒 */
  outro = DEATH_SECONDS;

  private readonly ctx: GameContext;
  private readonly layer: HTMLElement;
  private readonly arena = new Arena();
  private readonly blocks: Blocks;
  private readonly overlays = new Overlays();
  private readonly fx = new Fx();
  private readonly lava = new Lava();
  private readonly maze = new Maze();
  private readonly props: Props;
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly menu: ModeMenu;
  private readonly sfx = new Sfx();

  private readonly player: Snake;
  private readonly bots: Snake[] = [];
  private readonly brains: BotBrain[] = [];
  /** 这一局场上有几条机器人（迷宫里比别的模式少），排在前面的这么多条才上场 */
  private botCount = BOT_COUNT;
  /** 每条机器人死后还要等几秒重生；活着的时候不倒数 */
  private readonly respawnIn: number[] = [];
  /** 上一帧每条机器人的蛇头值：蛇头刚变大的那一下要认出来（见 guardSuddenThreats） */
  private readonly lastHeads: number[] = [];
  private lastPlayerHead = 2;
  /** 开局保护期还剩几秒（按对局时间走） */
  private protection = 0;
  /** 这一刻是不是还在开局保护期里：护盾亮着，机器人不追玩家、离玩家远远的（见 updateProtection） */
  private protecting = false;
  private readonly all: Snake[];
  /** 磁铁送到的方块 */
  private readonly deliveries: Delivery[] = [];
  /** 每一波熔岩是不是已经提示过了 */
  private readonly warned: boolean[] = LAVA_WAVES.map(() => false);

  /** 玩家蛇头上的几样东西：头顶的数字、脚下的白环和朝向三角、护盾、第一名的皇冠 */
  private headNumber!: THREE.Mesh;
  private headShell!: THREE.MeshStandardMaterial;
  /** 代码做的方块蛇头的网格：换成模型时要把它们的几何体和材质释放掉 */
  private readonly fallbackHead: THREE.Mesh[] = [];
  private readonly ring = new THREE.Group();
  private shield!: THREE.Mesh;
  private crown: THREE.Object3D | null = null;
  private shownHead = -1;
  /** 眼睛（代码做的替身和模型都一样）：眨眼的时候把它们压扁 */
  private readonly eyeWhites: THREE.Object3D[] = [];
  /** 高光：眨眼的时候藏起来 */
  private readonly eyeInner: THREE.Group[] = [];
  /** 高光的原始位置：拐弯的时候一起往要拐的那边挪 */
  private readonly lookers: THREE.Group[] = [];
  /** 脸（眼睛、高光、笑嘴、腮红）挂在蛇头里的一层小组上：镜头不动，脸绕蛇头转过去对着镜头 */
  private faceGroup: THREE.Group | null = null;
  /** 眼睛上的高光：不受光的纯白，在阴影里也是亮的 */
  private readonly glintMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  private shellOutlineMaterial!: THREE.MeshBasicMaterial;
  private outlineMaterial!: THREE.MeshBasicMaterial;
  private shieldMaterial!: THREE.ShaderMaterial;
  /** 太阳：跟着镜头看的那一块走，影子才一直有 */
  private readonly sun: THREE.DirectionalLight;

  /** 这一局玩的模式 */
  private mode: Mode = 'endless';
  /** 场地里现在摆的是哪个模式的场地（模式选择页高亮到哪个就摆哪个） */
  private staged: Mode = 'endless';
  private lastMode: Mode = 'endless';
  /** 各模式通关过没有：第 n 位对应 MODES[n] */
  private cleared = 0;
  /** 熔岩模式：场下还等着空降的机器人（一场 LAVA_ENTRANTS 条，含玩家） */
  private bench = 0;

  private phase: Phase = 'playing';
  private elapsed = 0;
  /** 不推进对局的时候（模式选择页）给道具的浮动动画计时 */
  private idleTime = 0;
  /** 本局到过的最高总分，也就是得分 */
  private peak = 2;
  private shownPeak = -1;
  private shownTotal = -1;
  private boardIn = 0;
  private wasSprinting = false;
  private shake = 0;
  private readonly focus = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly spawnPoint = new THREE.Vector2();
  private readonly tint = new THREE.Color();
  private readonly entries: BoardEntry[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly unresize: () => void;

  constructor(ctx: GameContext) {
    this.ctx = ctx;

    // 画布后面垫一层，放本游戏自己的界面（冲刺按钮、摇杆、模式选择页、胜利横幅）；排在外壳的面板下面
    this.layer = el('div', 'ms-layer');
    ctx.canvas.after(this.layer);

    this.scene.background = new THREE.Color(0x0c2b28);
    // 灯光别太亮：外壳用的是 ACES 色调映射，太亮的话颜色会被冲成一片粉彩，所以总亮度压着给，靠明暗拉出立体感。
    // 天光是偏蓝的白、地面反上来的光是暖一点的橄榄绿（侧面别发灰发冷）；一盏暖色的太阳从左后上方照下来，方块、蛇和墙都有影子。
    // 太阳的位置（SUN_OFFSET）和反光用的是一个方向，都在 Gloss.ts 里：亮斑和影子才对得上
    this.scene.add(new THREE.HemisphereLight(0xdff4ff, 0x86b46a, 0.6));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.0);
    sun.position.copy(SUN_OFFSET);
    sun.castShadow = true;
    const detail = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
    sun.shadow.mapSize.set(detail, detail);
    const spread = SHADOW_SPREAD;
    sun.shadow.camera.left = -spread;
    sun.shadow.camera.right = spread;
    sun.shadow.camera.top = spread;
    sun.shadow.camera.bottom = -spread;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 120;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    // 外壳的影子类型是默认的 PCF；半径调大一点，边缘软一些（2.5 是 PCF 下不出现明显条带的量级）
    sun.shadow.radius = 2.5;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    const atlas = createNumberAtlas(VALUES);
    this.blocks = new Blocks(atlas);
    this.props = new Props(atlas);
    this.disposables.push(atlas, this.blocks, this.arena, this.overlays, this.fx, this.lava, this.props);
    this.scene.add(this.arena.group, this.lava.mesh, this.blocks.group, this.overlays.group, this.fx.mesh, this.props.group);

    this.lastMode = readMode();
    this.cleared = Number(readStorage(STORAGE_CLEARED)) || 0;

    const names = botNames(BOT_COUNT);
    this.overlays.setNames(names);
    this.player = new Snake({ name: '你', total: 2, isPlayer: true, speed: PLAYER_SPEED, turnRate: PLAYER_TURN_RATE });
    this.bots = names.map(
      (name) =>
        new Snake({
          name,
          total: 2,
          isPlayer: false,
          speed: PLAYER_SPEED * randomBetween(BOT_SPEED_RANGE.min, BOT_SPEED_RANGE.max),
          turnRate: BOT_TURN_RATE,
        }),
    );
    this.all = [this.player, ...this.bots];
    this.respawnIn.length = BOT_COUNT;
    this.lastHeads.length = BOT_COUNT;
    for (const snake of this.all) this.scene.add(snake.view);

    this.buildPlayerHead();
    this.hud = new Hud(ctx.hud, this.layer, ctx.best);
    this.controls = new Controls(ctx.canvas, this.layer);
    this.menu = new ModeMenu(this.layer);
    this.menu.onPick = (mode) => this.beginRound(mode);
    this.menu.onHighlight = (mode) => {
      if (this.phase === 'choosing' && mode !== this.staged) this.stage(mode);
    };
    // 不推进对局的时候镜头不会自己重算，画面大小一变要重新取景
    this.unresize = ctx.on('resize', () => {
      if (this.phase === 'choosing') this.frameCamera(1, true);
    });

    // 开始画面的背景：按上次玩的模式摆好一局的起始局面（出生点也按那个模式找），镜头拉远看着整块场地
    this.mode = this.lastMode;
    this.stage(this.lastMode);
    this.setupRound();
    this.draw();
    this.frameCamera(1, true);
  }

  /** 加载模型（外壳这期间显示"加载中…"）。模型打不开就用代码做的方块蛇头，游戏照样能玩 */
  async load(): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const [head, crown] = await Promise.all([
        loader.loadAsync(new URL('./models/out/snake-head.glb', import.meta.url).href),
        loader.loadAsync(new URL('./models/out/crown.glb', import.meta.url).href),
      ]);
      this.applyHeadModel(head.scene);
      this.crown = crown.scene;
      this.crown.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = true;
        // 金箍和宝石的反光：金属没有反光就是一块闷黄
        addGloss(node.material as THREE.MeshStandardMaterial, { strength: 1.3 });
      });
      this.scene.add(this.crown);
      this.draw();
    } catch (error) {
      console.warn('[merge-snake] 蛇头模型没加载成功，先用代码做的方块蛇头', error);
    }
  }

  /** 外壳的"开始游戏 / 再来一局 / 重开"：先进模式选择页 */
  onStart(): void {
    this.phase = 'choosing';
    this.idleTime = 0;
    this.sfx.pauseAll();
    this.fx.clear();
    this.hud.clearToasts();
    this.hud.setBanner(null);
    this.hud.setGoal(null);
    this.hud.setPlaying(false);
    this.hud.setHeat(0);
    this.hud.hideArrow();
    this.controls.setPlaying(false);
    // 预览里不要有蛇：上一局的残局清掉
    for (const snake of this.all) snake.die();
    this.stage(this.lastMode);
    this.menu.show(this.lastMode, this.cleared);
    this.draw();
    this.frameCamera(1, true);
  }

  update(dt: number): void {
    if (this.phase === 'choosing') {
      // 只让熔岩和道具动一动，对局不推进
      this.idleTime += dt;
      this.lava.update(dt);
      this.props.update(dt, this.idleTime);
      this.frameCamera(dt, true);
      return;
    }
    this.elapsed += dt;
    const playing = this.phase === 'playing';
    if (playing) this.updateProtection(dt);

    this.controls.update(this.ctx.input, this.player.position, this.camera);
    this.player.desired = playing && this.controls.hasDesired ? this.controls.desired : null;
    this.player.wantSprint = playing && this.controls.sprint;

    // 机器人先拿主意，再一起走
    this.bots.forEach((bot, i) => {
      if (bot.alive) this.brains[i].update(dt, bot, this.all, this.arena);
    });
    for (const snake of this.all) snake.update(dt);

    for (const snake of this.all) {
      if (!snake.alive) continue;
      // 分出胜负之后玩家照样滑行，但不再进食，结算面板上的得分才和最高分对得上
      const value = this.arena.touchHead(snake, playing || !snake.isPlayer);
      if (value > 0) this.onEat(snake, value);
    }
    // 吃不下的方块会把蛇头推开，推完了再从墙里推出来：不然贴着墙被方块一顶，蛇头就扎进墙里一帧
    for (const snake of this.all) this.arena.collideWalls(snake);
    if (this.mode === 'maze') {
      for (const snake of this.all) if (snake.alive && snake.magnet > 0) this.arena.pullCubes(snake);
      this.arena.drainDeliveries(this.deliveries);
      for (const item of this.deliveries) this.onEat(item.snake, item.value);
      this.touchProps();
    }
    this.guardSuddenThreats();
    this.resolveFights();
    if (this.mode === 'lava') this.updateLava(dt);
    else this.respawnBots(dt);
    this.collectEvents();
    this.arena.update(dt, this.player.position);
    this.props.update(dt, this.elapsed);
    this.fx.update(dt);

    // 外壳的结算面板用的是最后一次报上去的分数，所以胜利那一下要先报再结束
    if (this.phase === 'playing' && this.mode === 'endless' && this.player.total >= WIN_TOTAL) {
      this.reportScore();
      this.winRound('total');
    }

    this.draw();
    this.frameCamera(dt, false);
    this.updateHud(dt);
  }

  /** ctx.end() 之后马上调用：收尾画面期间不要再响循环音、不要留可点的按钮 */
  onEnd(): void {
    this.sfx.pauseAll();
    this.hud.setPlaying(false);
    this.controls.setPlaying(false);
  }

  onPause(): void {
    this.sfx.pauseAll();
    this.controls.setPlaying(false);
  }

  onResume(): void {
    this.controls.setPlaying(true);
    this.wasSprinting = false;
    // 模式选择页里不放音乐
    if (this.phase === 'choosing') return;
    this.startMusic();
  }

  dispose(): void {
    this.unresize();
    this.menu.dispose();
    this.controls.dispose();
    this.hud.dispose();
    this.sfx.dispose();
    for (const snake of this.all) disposeTree(snake.view);
    disposeTree(this.ring);
    disposeTree(this.headNumber);
    if (this.crown) disposeTree(this.crown);
    this.glintMaterial.dispose();
    this.outlineMaterial.dispose();
    this.shellOutlineMaterial.dispose();
    for (const item of this.disposables) item.dispose();
    this.layer.remove();
  }

  // ---------- 开局 ----------

  /** 选定了模式：摆好这个模式的场地，一局从头开始 */
  private beginRound(mode: Mode): void {
    this.menu.hide();
    this.mode = mode;
    this.lastMode = mode;
    writeStorage(STORAGE_MODE, mode);
    if (this.staged !== mode) this.stage(mode);
    // 熔岩每局换一个涌来的方向
    if (mode === 'lava') this.lava.reset();

    this.setupRound();
    this.phase = 'playing';
    this.elapsed = 0;
    this.peak = 2;
    this.shownPeak = -1;
    this.shownTotal = -1;
    this.boardIn = 0;
    this.wasSprinting = false;
    this.shake = 0;
    this.outro = DEATH_SECONDS;
    this.warned.fill(false);
    this.bench = mode === 'lava' ? Math.max(0, LAVA_ENTRANTS - 1 - BOT_COUNT) : 0;

    this.fx.clear();
    this.hud.clearToasts();
    this.hud.setBanner(null);
    this.hud.setPlaying(true);
    this.controls.setPlaying(true);
    this.startMusic();
    if (mode === 'lava') this.hud.toast(`一共 ${LAVA_ENTRANTS} 条蛇，活到最后！熔岩 ${LAVA_WAVES[0].from} 秒后开始上涨`, 'gold');
    if (mode === 'maze') this.hud.toast(`长到蛇头 ${MAZE_EXIT_HEAD}，出口才会开`, 'gold');
    this.focus.set(0, 0, -LOOK_AHEAD);
    this.frameCamera(1, false);
    this.updateGoal();
  }

  /** 把场地摆成某个模式的样子，铺满方块：模式选择页的预览和正式开局都走这里 */
  private stage(mode: Mode): void {
    this.staged = mode;
    if (mode === 'maze') this.maze.reset();
    if (mode === 'lava') this.lava.reset();
    this.arena.setMode(mode, this.maze, this.props);
    if (mode === 'maze') this.props.reset(this.maze);
    this.configureArena();
    this.arena.reset(ORIGIN);
    this.lava.mesh.visible = mode === 'lava';
  }

  /** 告诉场地：新方块从哪里采、哪里不能放、危险的边在哪（熔岩模式才有） */
  private configureArena(): void {
    const { arena, lava, maze, props } = this;
    arena.sampler = null;
    arena.blocked = null;
    arena.edgeMargin = null;
    if (this.staged === 'lava') {
      // 只在安全区里长新的
      arena.sampler = (out) => {
        const bounds = arena.bounds;
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.sqrt(Math.random()) * Math.max(1, bounds.radius - 2.5);
        out.set(Math.round(bounds.x + Math.cos(angle) * distance), Math.round(bounds.z + Math.sin(angle) * distance));
        return true;
      };
      arena.blocked = (x, z) => lava.margin(x, z) < 1.6;
      arena.edgeMargin = (x, z) => lava.margin(x, z);
    } else if (this.staged === 'maze') {
      arena.sampler = (out) => {
        maze.randomFree(Math.random, out);
        return true;
      };
      arena.blocked = (x, z) => maze.wallAt(x, z) || props.occupied(x, z);
    }
  }

  /** 摆好一局的起始局面：玩家在中心带护盾，机器人按四档体型散在中段 */
  private setupRound(): void {
    this.arena.reset(ORIGIN);
    this.player.spawn(ORIGIN, Math.PI, 2, graceSeconds(this.mode));
    // 刚出生镜头就站在蛇头后面，不要从上一局的方向甩过来

    const maze = this.mode === 'maze';
    this.botCount = maze ? MAZE_BOTS : BOT_COUNT;
    const totals: number[] = [];
    for (const tier of maze ? MAZE_BOT_TIERS : BOT_TIERS) {
      for (let i = 0; i < tier.count; i++) totals.push(Math.round(randomBetween(tier.total[0], tier.total[1])));
    }
    // 每局洗一次，谁大谁小不一样
    totals.sort(() => Math.random() - 0.5);
    this.bots.forEach((bot, i) => {
      // 这一局轮不到的机器人留在场下
      if (i >= this.botCount) {
        bot.die();
        this.respawnIn[i] = 0;
        return;
      }
      const total = totals[i];
      // 越大的蛇出生得离玩家越远
      const large = total >= BOT_LARGE_TOTAL;
      const medium = total >= BOT_MEDIUM_TOTAL;
      const ring = large ? BOT_SPAWN_RING.large : medium ? BOT_SPAWN_RING.medium : BOT_SPAWN_RING.small;
      // 迷宫里的出生点身后要留得开蛇身，所以统一朝南出发
      const angle = maze ? 0 : Math.random() * Math.PI * 2;
      bot.spawn(this.findSpawn(large || medium ? 20 : 14, ring), angle, total, 0);
      const brain = new BotBrain();
      // 每条蛇对熔岩的警觉程度不一样，才有蛇会被烧到
      brain.caution = randomBetween(LAVA_CAUTION_RANGE.min, LAVA_CAUTION_RANGE.max);
      if (maze) brain.huntRange = MAZE_HUNT_RANGE;
      this.brains[i] = brain;
      this.respawnIn[i] = 0;
      this.lastHeads[i] = bot.head;
    });
    this.lastPlayerHead = this.player.head;
    this.protection = graceSeconds(this.mode);
  }

  private startMusic(): void {
    this.sfx.startLoop('ambient', AMBIENT_VOLUME);
    if (this.mode === 'lava') this.sfx.startLoop('lava', LAVA_VOLUME);
  }

  // ---------- 一局里发生的事 ----------

  private onEat(snake: Snake, value: number): void {
    snake.gain(value);
    this.fx.burst(snake.position, valueColor(snake.head), 4, 4);
    if (snake.isPlayer) this.sfx.playEat();
  }

  /**
   * 开局保护期：前 graceSeconds(mode) 秒一定是保护期。到点的时候要是还有能吃玩家的蛇在 GRACE_END_RANGE 以内，
   * 就等它走开再结束（最多再等 GRACE_EXTEND_SECONDS）——大蛇会一直等在保护圈边上，护盾一没就扑上来。
   * 保护期里护盾亮着；每条机器人的脑子每帧从这里拿结论（protecting）
   */
  private updateProtection(dt: number): void {
    this.protection = Math.max(0, this.protection - dt);
    const player = this.player;
    const waiting =
      this.protection <= 0 &&
      this.elapsed < graceSeconds(this.mode) + GRACE_EXTEND_SECONDS &&
      this.bots.some(
        (bot) => bot.alive && bot.head > player.head && bot.position.distanceToSquared(player.position) < GRACE_END_RANGE * GRACE_END_RANGE,
      );
    this.protecting = this.protection > 0 || waiting;
    if (this.protecting) player.shield = Math.max(player.shield, 0.1);
    for (const brain of this.brains) if (brain) brain.protecting = this.protecting;
  }

  /**
   * 上一帧还吃不了玩家、这一帧突然能吃了的机器人，正好贴在玩家身边：给玩家一下护盾（SUDDEN_SECONDS）。
   * 多半是和自己一样大的蛇吃了一个方块就变大，下一帧就把玩家吃了，玩家没有任何征兆；
   * 玩家被咬尾、蛇头变小了以后身边原来一样大的蛇，也算这种情况。
   * 护盾期间它追不了玩家，只能按"不许贴脸起手"先让开
   */
  private guardSuddenThreats(): void {
    const player = this.player;
    const wasPlayerHead = this.lastPlayerHead;
    this.lastPlayerHead = player.head;
    this.bots.forEach((bot, i) => {
      const before = this.lastHeads[i];
      this.lastHeads[i] = bot.head;
      // 上一帧就吃得下玩家，或者现在也吃不下：都不用管
      if (!bot.alive || before > wasPlayerHead || bot.head <= player.head) return;
      if (Math.hypot(bot.position.x - player.position.x, bot.position.z - player.position.z) > SUDDEN_RANGE) return;
      player.shield = Math.max(player.shield, SUDDEN_SECONDS);
      if (this.phase === 'playing') this.hud.toast(`好险！${bot.name} 刚变得能吃你，没来得及咬`, 'bad');
    });
  }

  /** 蛇和蛇：蛇头值大的一方，蛇头碰到对方的蛇头就整条吃掉，碰到蛇身就咬掉那一段尾巴 */
  private resolveFights(): void {
    for (const hunter of this.all) {
      // 赢了以后玩家就不再进食：庆祝的时候别再去咬别人
      if (!hunter.alive || (hunter.isPlayer && this.phase !== 'playing')) continue;
      const radius = hunter.headSide * 0.5;
      for (const prey of this.all) {
        // 赢了以后玩家就不再会被吃：庆祝的时候别又被咬死
        if (prey === hunter || !prey.alive || prey.shield > 0 || hunter.head <= prey.head) continue;
        if (prey.isPlayer && this.phase !== 'playing') continue;

        for (let k = 0; k < prey.blockCount; k++) {
          prey.blockPosition(k, this.scratch);
          const side = k === 0 ? prey.headSide : prey.body[k - 1].size;
          const reach = radius + side * 0.5;
          if (this.scratch.distanceToSquared(hunter.position) >= reach * reach) continue;

          if (k === 0) this.eatSnake(hunter, prey);
          else this.biteTail(hunter, prey, k);
          break;
        }
      }
    }
  }

  private eatSnake(hunter: Snake, prey: Snake): void {
    const total = prey.total;
    this.fx.stream(prey.position, hunter.position, valueColor(prey.head), 6);
    for (const block of prey.body) this.fx.stream(block.position, hunter.position, valueColor(block.value), 4);
    prey.die();
    hunter.gain(total);
    hunter.kills += 1;

    if (prey.isPlayer) {
      this.loseRound('eaten', hunter.name);
      return;
    }
    this.respawnIn[this.bots.indexOf(prey)] = BOT_RESPAWN_SECONDS;
    if (hunter.isPlayer) {
      this.hud.toast(`吃掉了 ${prey.name} +${total}`, 'gold');
      this.sfx.play('kill');
    }
  }

  private biteTail(hunter: Snake, prey: Snake, from: number): void {
    for (let i = from - 1; i < prey.body.length; i++) {
      this.fx.stream(prey.body[i].position, hunter.position, valueColor(prey.body[i].value), 3);
    }
    const lost = prey.cutFrom(from);
    hunter.gain(lost);
    if (prey.isPlayer) {
      this.hud.toast(`尾巴被咬掉 −${lost}`, 'bad');
      this.sfx.play('cut');
    } else if (hunter.isPlayer) {
      this.hud.toast(`咬掉了 ${prey.name} 的尾巴 +${lost}`);
    }
  }

  private respawnBots(dt: number): void {
    this.bots.forEach((bot, i) => {
      // 这一局轮不到的机器人不补位
      if (bot.alive || i >= this.botCount) return;
      this.respawnIn[i] -= dt;
      if (this.respawnIn[i] > 0) return;
      // 开局一阵子之后，重生的机器人可以带着大一点的体型回来
      const ceiling = this.elapsed > BOT_RESPAWN_GROWUP_SECONDS ? 62 : 14;
      const total = 2 + Math.floor(Math.random() * (ceiling - 1));
      const angle = this.mode === 'maze' ? 0 : Math.random() * Math.PI * 2;
      bot.spawn(this.findSpawn(18), angle, total, BOT_SHIELD_SECONDS);
    });
  }

  /** 迷宫里的宝箱、磁铁、出口 */
  private touchProps(): void {
    const player = this.player;
    for (const snake of this.all) {
      if (!snake.alive) continue;
      const reach = snake.headSide * 0.5 + 0.75;
      for (const chest of this.props.chests) {
        if (chest.open || Math.hypot(chest.x - snake.position.x, chest.z - snake.position.z) > reach) continue;
        const bonus = CHEST_VALUE;
        this.props.openChest(chest);
        snake.gain(bonus);
        this.point.set(chest.x, 0.6, chest.z);
        this.fx.burst(this.point, 0xffd23f, 10, 5);
        if (snake.isPlayer) {
          this.hud.toast(`打开宝箱 +${bonus}`, 'gold');
          this.sfx.play('chest');
        } else if (this.nearPlayer(chest.x, chest.z)) {
          this.sfx.play('chest', 0.35);
        }
      }
      for (const magnet of this.props.magnets) {
        if (magnet.taken || Math.hypot(magnet.x - snake.position.x, magnet.z - snake.position.z) > reach) continue;
        this.props.takeMagnet(magnet);
        snake.magnet = MAGNET.seconds;
        this.point.set(magnet.x, 0.6, magnet.z);
        this.fx.ring(this.point, 0x8b6cf6);
        if (snake.isPlayer) {
          this.hud.toast(`磁铁：${MAGNET.seconds} 秒内吸走周围的方块`, 'gold');
          this.sfx.play('magnet');
        } else if (this.nearPlayer(magnet.x, magnet.z)) {
          this.sfx.play('magnet', 0.35);
        }
      }
    }

    if (!this.props.gate.open && player.alive && player.head >= MAZE_EXIT_HEAD) {
      this.props.openGate();
      this.hud.toast('出口开了！跟着箭头走', 'gold');
      this.sfx.play('unlock');
      this.fx.ring(this.point.set(this.maze.gate.x, 1, this.maze.gate.z), 0x7fe7c8);
    }
    if (this.phase === 'playing' && this.props.gate.open) {
      const gate = this.maze.gate;
      // 门是一条 3 格宽的带子（axis 是墙不动的那个坐标）：蛇头碰到门的任何一处都算。
      // 只量到门中心的距离的话，贴着门边上会没反应
      const across = gate.axis === 'z' ? player.position.z - gate.z : player.position.x - gate.x;
      const along = gate.axis === 'z' ? player.position.x - gate.x : player.position.z - gate.z;
      // 超出门两端的距离（门两端各让出半个蛇头）
      const beyond = Math.max(0, Math.abs(along) - 1.5 - player.headSide * 0.5);
      if (Math.hypot(across, beyond) < player.headSide * 0.5 + 0.9) {
        this.reportScore();
        this.winRound('exit');
      }
    }
  }

  /** 熔岩模式：安全区按时间表缩小，烧掉方块和蛇 */
  private updateLava(dt: number): void {
    const lava = this.lava;
    const playing = this.phase === 'playing';
    lava.update(dt);

    // 每一波开始前提醒一次
    LAVA_WAVES.forEach((wave, i) => {
      if (this.warned[i] || lava.time < wave.from - LAVA_WARN_SECONDS) return;
      this.warned[i] = true;
      if (playing) this.hud.toast(`第 ${i + 1} 波熔岩 ${LAVA_WARN_SECONDS} 秒后上涨！`, 'bad');
    });
    // 过了前半程地盘小了，机器人也更好斗
    if (lava.time >= LAVA_LATE_FROM) for (const brain of this.brains) brain.huntRange = LAVA_LATE_HUNT_RANGE;

    // 机器人躲的就是这个圆
    const bounds = this.arena.bounds;
    bounds.x = lava.safeCenter.x;
    bounds.z = lava.safeCenter.y;
    bounds.radius = lava.safeRadius;

    // 被熔岩盖住的方块没了
    this.arena.burn(
      (x, z) => lava.margin(x, z) < 0.3,
      (x, z) => {
        if (!this.nearPlayer(x, z)) return;
        this.fx.burst(this.point.set(x, 0.3, z), 0xff7a1a, 3, 3);
      },
    );

    // 蛇头出了安全区就烧死；分出胜负以后玩家不再被烧（收尾画面里别又死一次）
    for (const snake of this.all) {
      if (!snake.alive) continue;
      if (!playing && snake.isPlayer) continue;
      if (lava.margin(snake.position.x, snake.position.z) >= -snake.headSide * 0.15) continue;
      this.burn(snake);
      if (!playing) break;
    }
    if (!playing) return;

    // 场下还有人的话，死了的机器人隔几秒空降补位
    if (this.bench > 0) {
      this.bots.forEach((bot, i) => {
        if (bot.alive) return;
        this.respawnIn[i] -= dt;
        if (this.respawnIn[i] > 0 || this.bench <= 0) return;
        this.bench -= 1;
        const ceiling = this.elapsed > BOT_RESPAWN_GROWUP_SECONDS ? 62 : 14;
        const total = 2 + Math.floor(Math.random() * (ceiling - 1));
        bot.spawn(this.findSpawn(18), Math.random() * Math.PI * 2, total, BOT_SHIELD_SECONDS);
      });
    }

    // 场下的都上完了、场上一条不剩：活到最后
    if (this.bench === 0 && this.bots.every((bot) => !bot.alive)) {
      this.reportScore();
      this.winRound('last');
      return;
    }
    if (lava.time >= LAVA_OVERTIME_AT) {
      // 加时：地盘不再缩小，按总分判
      this.reportScore();
      const best = this.bots.reduce((top, bot) => (bot.alive && bot.total > top ? bot.total : top), 0);
      if (this.player.total > best) this.winRound('overtime');
      else this.loseRound('overtime');
    }
  }

  private burn(snake: Snake): void {
    this.fx.burst(snake.position, 0xff7a1a, 24, 7);
    snake.die();
    if (snake.isPlayer) {
      this.loseRound('lava');
      return;
    }
    this.hud.toast(`${snake.name} 掉进了熔岩`, 'bad');
    this.respawnIn[this.bots.indexOf(snake)] = BOT_RESPAWN_SECONDS;
    if (this.nearPlayer(snake.position.x, snake.position.z)) this.sfx.play('burn', 0.7);
  }

  private nearPlayer(x: number, z: number): boolean {
    return Math.hypot(x - this.player.position.x, z - this.player.position.z) < NEAR_RANGE;
  }

  /** 蛇身上这一帧发生的事：合并、蛇头升级 */
  private collectEvents(): void {
    for (const snake of this.all) {
      for (const event of snake.events) {
        if (event.type === 'merge') {
          if (snake.isPlayer) this.sfx.play('merge', 0.5);
          if (snake.isPlayer || event.position.distanceToSquared(this.player.position) < 400) {
            this.fx.burst(event.position, valueColor(event.value), 5, 4);
          }
        } else if (event.type === 'head-up' && snake.isPlayer) {
          this.fx.ring(this.player.position, valueColor(event.to));
          this.sfx.play('power-up', 0.8);
          this.hud.toast(`蛇头升级到 ${event.to}！`, 'gold');
        }
      }
    }
  }

  private winRound(kind: WinKind): void {
    this.phase = 'won';
    this.outro = WIN_SECONDS;
    this.hud.setBanner(WIN_TEXT[kind], WIN_SECONDS, false);
    this.hud.hideArrow();
    this.hud.setHeat(0);
    this.fx.confetti(this.player.position, 90);
    this.sfx.pauseAll();
    this.sfx.play('win');
    // 记一笔：这个模式通关过
    this.cleared |= 1 << MODES.indexOf(this.mode);
    writeStorage(STORAGE_CLEARED, String(this.cleared));
    this.menu.setCleared(this.cleared);
    this.ctx.end();
  }

  private loseRound(kind: LossKind, hunterName = ''): void {
    this.phase = 'dead';
    this.outro = DEATH_SECONDS;
    this.shake = 1;
    this.fx.burst(this.player.position, valueColor(this.player.head), 30, 8);
    this.hud.setBanner(kind === 'eaten' ? `被 ${hunterName} 吃掉了` : LOSS_TEXT[kind], DEATH_SECONDS, true);
    this.hud.hideArrow();
    this.hud.setHeat(0);
    this.sfx.pauseAll();
    this.sfx.play(kind === 'lava' ? 'burn' : 'death');
    this.ctx.end();
  }

  /**
   * 找一个出生点：离玩家至少 minFromPlayer，离别的蛇头至少 4，
   * 在场地中段的一圈里（ring 是离中心的 [最近, 最远] 距离）；迷宫里在能走的格子里找
   */
  private findSpawn(minFromPlayer: number, ring: readonly [number, number] = BOT_SPAWN_RING.small): THREE.Vector3 {
    const maze = this.mode === 'maze' ? this.maze : null;
    for (let tries = 0; tries < 60; tries++) {
      if (maze) {
        this.maze.randomFree(Math.random, this.spawnPoint);
      } else {
        const angle = Math.random() * Math.PI * 2;
        const distance = ring[0] + Math.random() * (ring[1] - ring[0]);
        this.spawnPoint.set(Math.cos(angle) * distance, Math.sin(angle) * distance);
      }
      const x = this.spawnPoint.x;
      const z = this.spawnPoint.y;
      if (Math.hypot(x - this.player.position.x, z - this.player.position.z) < minFromPlayer) continue;
      // 熔岩模式：别把蛇生在熔岩边上（出生点离熔岩至少 6 个单位）
      if (this.mode === 'lava' && this.lava.margin(x, z) < 6) continue;
      const crowded = this.all.some(
        (snake) => snake.alive && Math.hypot(snake.position.x - x, snake.position.z - z) < 4,
      );
      if (crowded) continue;
      // 迷宫里身后（北边）三格要没有墙，蛇身才不会一开始就穿在墙里
      if (maze) {
        let clear = true;
        for (let step = 1; step <= 3 && clear; step++) clear = !maze.blocked(cellOf(x), cellOf(z - step));
        if (!clear) continue;
      }
      return this.scratch.set(x, 0, z);
    }
    return this.scratch.copy(ORIGIN).setZ(this.mode === 'maze' ? -2 : -20);
  }

  // ---------- 画面 ----------

  /** 把所有方块和叠加的小东西写进实例：地面方块、蛇身、机器人蛇头、眼睛、红环、名字 */
  private draw(): void {
    const add = this.blocks.add.bind(this.blocks);
    const tint = this.tint;
    this.blocks.begin();
    this.arena.writeBlocks(add, this.elapsed);
    for (const snake of this.all) snake.writeBlocks(add, tint, valueColor, this.elapsed);
    // 机器人的蛇头就是一个方块，和蛇身一样走实例；走起来也一点一点往上拱
    for (const bot of this.bots) {
      if (bot.alive) {
        add(bot.position.x, bot.position.z, bot.headSide * bot.headScale, tint.setHex(valueColor(bot.head)), bot.head, bot.hop);
      }
    }
    this.blocks.end();

    this.overlays.begin();
    this.bots.forEach((bot, i) => {
      if (!bot.alive) return;
      const side = bot.headSide * bot.headScale;
      // 机器人的脸也朝着镜头（和原版一样，脸始终对着玩家），不跟着它自己走的方向
      this.overlays.addEyes(bot.position.x, bot.position.z, side, 0, bot.hop);
      if (bot.head > this.player.head) this.overlays.addRing(bot.position.x, bot.position.z, side);
      // 名字飘在蛇头靠里（离镜头远）的那半边上方，才不会压住头顶的数字
      this.overlays.addLabel(bot.position.x, side + 0.35, bot.position.z - side * 0.6, i);
    });

    this.drawPlayer();
    this.drawCrown();
  }

  private drawPlayer(): void {
    const player = this.player;
    const side = player.headSide * player.headScale;
    this.ring.visible = player.alive;
    this.headNumber.visible = player.alive;
    this.shield.visible = player.alive && player.shield > 0;
    if (!player.alive) return;

    this.ring.position.set(player.position.x, 0.05, player.position.z);
    this.ring.rotation.y = player.angle;
    this.ring.scale.setScalar(side);
    // 数字跟着蛇头一起拱，立在蛇头上面、正对镜头（躺平的话被俯视压扁，手机上才几个像素），
    // 并且浮在眼睛和高光的上面，不然蛇头往上跳或者眼睛鼓出来的时候就把它挡住了。
    // 脸总是转到镜头这一边，所以数字往"离镜头远"的那一边挪一点，别压在眼睛上。
    const awayX = player.position.x - this.camera.position.x;
    const awayZ = player.position.z - this.camera.position.z;
    const awayLength = Math.hypot(awayX, awayZ) || 1;
    const back = (side * NUMBER_BACK) / awayLength;
    this.headNumber.position.set(
      player.position.x + awayX * back,
      side * NUMBER_LIFT + player.hop,
      player.position.z + awayZ * back,
    );
    this.headNumber.lookAt(this.camera.position);
    this.shield.scale.setScalar(1 + Math.sin(this.elapsed * 9) * 0.04);
    this.shieldMaterial.uniforms.uTime.value = this.elapsed;
    this.headShell.color.setHex(valueColor(player.head));
    this.shellOutlineMaterial.color.setHex(valueColor(player.head)).multiplyScalar(0.5);
    if (this.shownHead !== player.head) this.setHeadNumber(player.head);
    this.animateFace();
  }

  /** 皇冠戴在排第一的那条蛇头上 */
  private drawCrown(): void {
    if (!this.crown) return;
    let leader: Snake | null = null;
    for (const snake of this.all) if (snake.alive && (!leader || snake.total > leader.total)) leader = snake;
    this.crown.visible = leader !== null;
    if (!leader) return;
    const top = leader.headSide * leader.headScale + leader.hop;
    // 浮在头顶上转，轻轻上下晃
    const lift = leader.isPlayer ? CROWN_LIFT.player : CROWN_LIFT.bot;
    this.crown.position.set(leader.position.x, top + lift + Math.sin(this.elapsed * 3) * 0.06, leader.position.z);
    this.crown.rotation.y = this.elapsed * 2.2;
    this.crown.scale.setScalar(top * 0.7);
  }

  /** 头顶的数字换成 value 在图集里的那一格 */
  private setHeadNumber(value: number): void {
    this.shownHead = value;
    const uv = (this.headNumber.geometry as THREE.PlaneGeometry).attributes.uv as THREE.BufferAttribute;
    const cell = Math.log2(value) - 1;
    const column = cell % ATLAS_COLUMNS;
    const row = Math.floor(cell / ATLAS_COLUMNS);
    // PlaneGeometry 的顶点依次是左上、右上、左下、右下；图集第 0 行在最上面（v 最高）
    const top = 1 - row / ATLAS_COLUMNS;
    const bottom = 1 - (row + 1) / ATLAS_COLUMNS;
    uv.setXY(0, column / ATLAS_COLUMNS, top);
    uv.setXY(1, (column + 1) / ATLAS_COLUMNS, top);
    uv.setXY(2, column / ATLAS_COLUMNS, bottom);
    uv.setXY(3, (column + 1) / ATLAS_COLUMNS, bottom);
    uv.needsUpdate = true;
  }

  /**
   * 镜头跟着蛇头。画面横向能看到多宽是定死的，所以竖屏要把镜头抬得更远；蛇头越大镜头越远。
   * 镜头一直转到蛇头后面（转弯的时候慢慢转），蛇头就总是朝画面上方走——原版那种顺手的转向。
   * 镜头不动：一直从场地的南边看下来，只跟着玩家平移，转弯的时候画面不转（转镜头容易晕）。
   * 蛇头里的脸会自己转过来对着镜头（见 animateFace）。
   * @param overview 开始画面 / 模式选择页：拉远看整块场地
   */
  private frameCamera(dt: number, overview: boolean): void {
    const aspect = this.camera.aspect || 1;
    const portrait = aspect < 1;
    const zoom = Math.min(1.7, 1 + 0.05 * Math.log2(this.player.head / 2));
    const landscape = portrait ? VIEW_WIDTH.portrait : VIEW_WIDTH.landscape;
    const extra = this.staged === 'lava' ? (portrait ? LAVA_VIEW_EXTRA.portrait : LAVA_VIEW_EXTRA.landscape) : 0;
    const width = overview
      ? this.staged === 'maze'
        ? IDLE_VIEW_WIDTH.maze
        : IDLE_VIEW_WIDTH.circle
      : (landscape + extra) * zoom;
    const distance = width / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * aspect);

    if (overview) this.focus.set(0, 0, 0);
    else {
      this.ahead.set(this.player.direction.x, 0, this.player.direction.y).multiplyScalar(LOOK_AHEAD * (portrait ? 1.5 : 1));
      this.scratch.copy(this.player.position).add(this.ahead);
      // 贴着墙的时候别把视线中心也带到墙外去，不然半个画面都是墙外的空地
      const limit = ARENA_RADIUS - 3;
      const length = Math.hypot(this.scratch.x, this.scratch.z);
      if (length > limit) this.scratch.multiplyScalar(limit / length);
      this.focus.lerp(this.scratch, 1 - Math.exp(-dt * 7));
    }
    this.camera.position.copy(this.focus).addScaledVector(CAMERA_DIRECTION, distance);
    // 太阳跟着视线中心走：影子只算镜头看得到的这一块，才够清楚
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).add(SUN_OFFSET);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt / DEATH_SECONDS);
      const amount = this.shake * this.shake * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * 2 * amount;
      this.camera.position.y += (Math.random() - 0.5) * 2 * amount;
    }
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
    // 名字要正对镜头：镜头的方位角也传到叠加层
    this.overlays.end(CAMERA_PITCH, distance / 30);
  }

  /** 把这一局到过的最高总分报给外壳：最高分和结算面板用的就是它 */
  private reportScore(): void {
    this.peak = Math.max(this.peak, this.player.total);
    if (this.peak === this.shownPeak) return;
    this.shownPeak = this.peak;
    this.ctx.setScore(this.peak);
  }

  private updateHud(dt: number): void {
    const player = this.player;
    this.reportScore();
    const threatened = this.all.some((snake) => snake.alive && !snake.isPlayer && snake.head > player.head);
    this.hud.setScore(player.total, Math.max(this.ctx.best, this.peak), player.kills, player.total < this.shownTotal, dt);
    this.shownTotal = player.total;
    this.hud.setMyValue(player.total, threatened);

    this.boardIn -= dt;
    if (this.boardIn <= 0) {
      this.boardIn = BOARD_INTERVAL;
      this.entries.length = 0;
      for (const snake of this.all) {
        if (snake.alive) {
          this.entries.push({ name: snake.name, value: snake.total, isMe: snake.isPlayer, danger: !snake.isPlayer && snake.head > player.head });
        }
      }
      this.entries.sort((a, b) => b.value - a.value);
      this.hud.setBoard(this.entries, this.entries.findIndex((entry) => entry.isMe) + 1);
    }

    const sprinting = player.alive && player.sprinting;
    if (sprinting && !this.wasSprinting) this.sfx.playSprint(SPRINT_VOLUME);
    if (!sprinting && this.wasSprinting) this.sfx.stopSprint(0.25);
    this.wasSprinting = sprinting;
    this.controls.setStamina(player.stamina, player.stamina < SPRINT.unlock);

    this.updateGoal();
  }

  /** 目标行、熔岩热浪、屏幕边缘的箭头 */
  private updateGoal(): void {
    const player = this.player;
    if (this.mode === 'lava') {
      const lava = this.lava;
      // 还剩几条：场上的 + 场下等着的 + 玩家
      const alive = this.bots.filter((bot) => bot.alive).length + this.bench + (player.alive ? 1 : 0);
      let state: string;
      let tone: GoalTone = 'plain';
      if (lava.rising) {
        state = '熔岩上涨中';
        tone = 'warn';
      } else if (lava.nextWaveIn >= 0) state = `下一波 ${Math.max(1, Math.ceil(lava.nextWaveIn))} 秒`;
      else state = `${Math.max(0, Math.ceil(LAVA_OVERTIME_AT - lava.time))} 秒后按总分判`;
      this.hud.setGoal(`还剩 ${alive} 条 · ${state}`, tone);

      const margin = lava.margin(player.position.x, player.position.z);
      this.hud.setHeat(player.alive ? clamp(1 - margin / LAVA_HEAT_RANGE, 0, 1) * 0.85 : 0);
      // 熔岩开始动之后，离安全区圆心远了就指一下
      const center = lava.safeCenter;
      const away = Math.hypot(center.x - player.position.x, center.y - player.position.z);
      this.aimArrow(player.alive && lava.time >= LAVA_WAVES[0].from - LAVA_WARN_SECONDS && away > 9 ? center.x : null, center.y, false);
      return;
    }

    this.hud.setHeat(0);
    if (this.mode === 'maze') {
      if (this.props.gate.open) {
        this.hud.setGoal('出口已开启，跟着箭头走', 'go');
        this.aimArrow(player.alive ? this.maze.gate.x : null, this.maze.gate.z, true);
      } else {
        this.hud.setGoal(`出口：蛇头 ${player.head} / ${MAZE_EXIT_HEAD}`);
        this.aimArrow(null, 0, false);
      }
    } else {
      this.hud.setGoal('合到 2048 赢');
      this.aimArrow(null, 0, false);
    }
  }

  /**
   * 屏幕边缘的箭头指哪儿：有能吃玩家的蛇在画面外朝玩家追过来，就先指它（红色）——
   * 竖屏看不了多远，从背后追来的根本看不见。没有的话指模式自己的目标 (x, z)，x 为 null 就收起
   */
  private aimArrow(x: number | null, z: number, exit: boolean): void {
    const hunter = this.offscreenHunter();
    if (hunter) {
      this.placeArrow(hunter.position.x, hunter.position.z, false, true);
      return;
    }
    if (x === null) {
      this.hud.hideArrow();
      return;
    }
    this.placeArrow(x, z, exit, false);
  }

  /** 正在追玩家、而且不在画面里的机器人里，离玩家最近的那一条 */
  private offscreenHunter(): Snake | null {
    const player = this.player;
    let hunter: Snake | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    if (!player.alive) return hunter;
    // 镜头这一帧刚挪过，先把矩阵更新了再往屏幕上投影（平时是渲染的时候更新的）
    this.camera.updateMatrixWorld();
    this.bots.forEach((bot, i) => {
      if (!bot.alive || this.brains[i].hunting !== player) return;
      this.point.set(bot.position.x, 1, bot.position.z).project(this.camera);
      if (this.point.z < 1 && Math.abs(this.point.x) < 0.88 && Math.abs(this.point.y) < 0.88) return;
      const distance = bot.position.distanceToSquared(player.position);
      if (distance < nearest) {
        nearest = distance;
        hunter = bot;
      }
    });
    return hunter;
  }

  /** 在屏幕边缘放一个箭头指向世界坐标 (x, z)；目标已经在画面里就不放。danger 为 true 是红色（指追玩家的蛇） */
  private placeArrow(x: number, z: number, exit: boolean, danger: boolean): void {
    // 相机坐标系里的方向：z 大于 0 说明在身后，这时按反方向指
    this.point.set(x, 1, z).applyMatrix4(this.camera.matrixWorldInverse);
    let dx = this.point.x;
    let dy = -this.point.y;
    if (this.point.z > 0) {
      dx = -dx;
      dy = -dy;
    }
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    this.point.set(x, 1, z).project(this.camera);
    const onScreen = this.point.z < 1 && Math.abs(this.point.x) < 0.88 && Math.abs(this.point.y) < 0.88;
    if (onScreen) {
      this.hud.hideArrow();
      return;
    }
    const { width, height } = this.ctx.size;
    const centerX = width / 2;
    const centerY = height / 2;
    // 从画面中心顺着方向走，碰到留了边的矩形为止
    const reachX = Math.abs(dx) > 1e-6 ? (centerX - ARROW_MARGIN.x) / Math.abs(dx) : Number.POSITIVE_INFINITY;
    const reachY = Math.abs(dy) > 1e-6 ? (dy < 0 ? centerY - ARROW_MARGIN.top : centerY - ARROW_MARGIN.bottom) / Math.abs(dy) : Number.POSITIVE_INFINITY;
    const reach = Math.max(0, Math.min(reachX, reachY));
    this.hud.setArrow(centerX + dx * reach, centerY + dy * reach, Math.atan2(dy, dx), exit, danger);
  }

  // ---------- 玩家的蛇头 ----------

  /** 代码做的方块蛇头：模型没加载时的替身；护盾、白环、数字也在这里建 */
  private buildPlayerHead(): void {
    // 眼睛的描边用深色（眼睛本来就很深）；壳子的描边跟着数值换色（drawPlayer 里更新），和方块一样是"自己的深色"
    this.outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x10312f, side: THREE.BackSide });
    this.shellOutlineMaterial = new THREE.MeshBasicMaterial({ color: 0x10312f, side: THREE.BackSide });
    this.headShell = new THREE.MeshStandardMaterial({ color: 0x4fd1a5, roughness: 0.22 });
    addGloss(this.headShell, { candy: 'normal' });
    const cube = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 3, 0.16), this.headShell);
    cube.name = 'shell';
    cube.castShadow = true;
    this.player.view.add(cube);
    this.addOutline(cube, this.shellOutlineMaterial);
    this.fallbackHead.push(cube);
    this.fallbackHead.push(...this.buildFallbackEyes());

    this.shieldMaterial = new THREE.ShaderMaterial({
      vertexShader: SHIELD_VERTEX,
      fragmentShader: SHIELD_FRAGMENT,
      uniforms: { uColor: { value: new THREE.Color(0x8feaff) }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(0.7, 28, 18), this.shieldMaterial);
    this.player.view.add(this.shield);

    // 头顶的数字：单独一块四边形，正对镜头立着，不跟着蛇头转。
    // 不测深度、最后画：它是玩家最该看清的东西，戴着皇冠（皇冠浮在头顶）或者贴着墙的时候也不能被挡住
    this.headNumber = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.82),
      new THREE.MeshBasicMaterial({
        map: this.blocks.atlas,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.headNumber.renderOrder = 20;
    this.scene.add(this.headNumber);

    // 脚下的白环和朝向三角
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.98, 48), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    const pointer = new THREE.Mesh(new THREE.CircleGeometry(0.14, 3), ringMaterial);
    pointer.rotation.x = -Math.PI / 2;
    pointer.position.set(0, 0.01, 1.14);
    this.ring.add(ring, pointer);
    this.scene.add(this.ring);
  }

  /**
   * 按 mesh 的几何中心做两层小组（还没挂到树上）：外面那层 outer 的原点在网格正中间、带着 mesh 原来的摆法，
   * 里面那层 inner 只是往回挪了半个中心。把 mesh 放进 inner 并清掉它自己的摆法，位置就和原来一模一样，
   * 但以后要整体放大、压扁，动 outer 就行，网格不会跑偏。
   * 形状是模型里直接画在顶点上的（网格自己不挪不动），所以要这么对一下。factor 是 outer 额外放大的倍数。
   */
  private frameAt(mesh: THREE.Mesh, factor: number): { outer: THREE.Group; inner: THREE.Group } {
    const center = this.geometryCenter(mesh);
    const outer = new THREE.Group();
    outer.position.copy(center).applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
    outer.quaternion.copy(mesh.quaternion);
    outer.scale.copy(mesh.scale).multiplyScalar(factor);
    const inner = new THREE.Group();
    inner.position.copy(center).negate();
    outer.add(inner);
    return { outer, inner };
  }

  private geometryCenter(mesh: THREE.Mesh): THREE.Vector3 {
    mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere?.center ?? new THREE.Vector3();
  }

  /**
   * 把 mesh 装进以它的几何中心为原点的小组里（挂回原来的位置），返回外面那层 outer 和装着 mesh 的那一层 frame。
   * 以后要压扁它就缩 outer 的 y；squashAxis 是 outer 的 y 轴要对准的方向（蛇头本地坐标），不给就是竖直向上。
   * 形状是模型里直接画在顶点上的（网格自己不挪不动），直接压扁网格会把眼睛挤到蛇头中间去。
   */
  private centerOn(mesh: THREE.Mesh, squashAxis: THREE.Vector3 = AXIS_Y): { outer: THREE.Group; frame: THREE.Group } {
    const parent = mesh.parent;
    if (!parent) throw new Error('这个网格还没挂到树上');
    const center = this.geometryCenter(mesh);
    const outer = new THREE.Group();
    outer.position.copy(center);
    outer.quaternion.setFromUnitVectors(AXIS_Y, squashAxis);
    // frame 把 mesh 转回原样：先绕中心把轴转回去
    const frame = new THREE.Group();
    frame.quaternion.copy(outer.quaternion).invert();
    frame.position.copy(center).applyQuaternion(frame.quaternion).negate();
    frame.add(mesh);
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.set(1, 1, 1);
    outer.add(frame);
    parent.add(outer);
    return { outer, frame };
  }

  /**
   * 描边：和本体同一个几何体，稍微放大一点、只画背面，露出来的就是四周一圈深色的边。
   * 本体留在原处不动，描边自己挂一组：形状是直接画在顶点上的（网格自己不挪不动），所以按几何中心对一下再放大。
   */
  private addOutline(mesh: THREE.Mesh, material: THREE.MeshBasicMaterial = this.outlineMaterial): void {
    const parent = mesh.parent;
    if (!parent) return;
    const { outer, inner } = this.frameAt(mesh, 1.075);
    inner.add(new THREE.Mesh(mesh.geometry, material));
    parent.add(outer);
  }

  /**
   * 描边，挂在 frame 里（和 mesh 同一个参照系）：放在 frame 里是为了跟着一起压扁——眨眼的时候眼白的描边也要跟着变扁。
   * mesh 得是已经装进 frame、自己不挪不动的（见 centerOn）。
   */
  private outlineInside(frame: THREE.Group, mesh: THREE.Mesh, factor: number): void {
    const { outer, inner } = this.frameAt(mesh, factor);
    inner.add(new THREE.Mesh(mesh.geometry, this.outlineMaterial));
    frame.add(outer);
  }

  /** 替身蛇头的眼睛：鼓在头顶前缘的一对深色豆豆眼 + 白高光，记进 eyeWhites 好眨眼 */
  private buildFallbackEyes(): THREE.Mesh[] {
    const made: THREE.Mesh[] = [];
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x1e2a3d, roughness: 0.07 });
    addGloss(eyeMaterial);
    for (const offset of [-0.3, 0.3]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), eyeMaterial);
      eye.position.set(offset, 0.48, 0.3);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.glintMaterial);
      glint.position.set(offset + 0.05, 0.06, 0.09);
      // 高光挂在眼睛下面：眼睛一压扁，高光跟着没
      eye.add(glint);
      this.player.view.add(eye);
      this.eyeWhites.push(eye);
      made.push(eye, glint);
    }
    return made;
  }

  /**
   * 换上 Forma 做的蛇头模型：只换方块那一块，护盾、白环、数字照旧；代码做的替身释放掉。
   * 模型里的零件按名字各管各的（名字见 models/src/snake-head.forma）：
   *   eye_     深色豆豆眼：装进能沿着 EYE_AXIS 压扁的小组，眨眼用；外面加一圈描边
   *   glint    高光：换成不受光的纯白（在阴影里也是亮的），眨眼时藏起来，拐弯时往那边挪
   *   blush_   腮红：边缘渐隐
   *   shell    按数值换色的壳子，加糖果反光和描边
   * 笑嘴只加反光。
   */
  private applyHeadModel(model: THREE.Object3D): void {
    const shield = this.shield;
    this.player.view.clear();
    for (const node of this.fallbackHead) disposeTree(node);
    this.fallbackHead.length = 0;
    this.eyeWhites.length = 0;
    this.eyeInner.length = 0;
    this.lookers.length = 0;
    model.position.y = -0.5;
    // 脸单独挂一层：镜头不动，脸绕蛇头的竖轴转过去对着镜头（像原版那样一直看着玩家）
    const face = new THREE.Group();
    model.add(face);
    this.faceGroup = face;
    // 先记下再改挂法：边遍历边挪节点会乱
    const parts: THREE.Mesh[] = [];
    model.traverse((node) => {
      if (node instanceof THREE.Mesh) parts.push(node);
    });
    let shell: THREE.Mesh | null = null;
    const replaced = new Set<THREE.Material>();
    for (const part of parts) {
      part.castShadow = true;
      const name = part.name;
      if (name === 'shell') shell = part;
      if (GLINT_PARTS.test(name)) {
        replaced.add(part.material as THREE.Material);
        part.material = this.glintMaterial;
      } else {
        const material = part.material as THREE.MeshStandardMaterial;
        if (name.startsWith('blush_')) this.softBlush(part, material);
        // 眼睛很光滑，反光的底子亮：全给的话深色眼睛会被天光映得发灰，只留一部分（星星高光另有一道白点）
        else addGloss(material, { strength: name.startsWith('eye_') ? 0.45 : 1 });
      }
      let facePart: THREE.Object3D | null = null;
      if (EYE_PARTS.test(name)) {
        const { outer, frame } = this.centerOn(part, EYE_AXIS);
        facePart = outer;
        if (name.startsWith('eye_')) {
          this.eyeWhites.push(outer);
          this.outlineInside(frame, part, 1.07);
        } else {
          outer.userData.baseX = outer.position.x;
          this.eyeInner.push(outer);
          this.lookers.push(outer);
        }
      } else if (name.startsWith('blush_') || name === 'smile') {
        facePart = part;
      }
      // 挪进脸那一层：小组挂在模型原点、还没有摆法，直接 add 位置和朝向都不变
      if (facePart) face.add(facePart);
    }
    // 高光原来的材质（几颗高光共用一个）没人用了
    for (const material of replaced) material.dispose();
    this.player.view.add(model, shield);
    if (shell) {
      const material = (shell.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
      // 克隆会把 userData 一起带过来，里面的"加过反光"标记得清掉，不然下面这一次会被跳过
      material.userData = {};
      shell.material = material;
      this.headShell = material;
      addGloss(material, { candy: 'normal' });
      this.addOutline(shell, this.shellOutlineMaterial);
    }
  }

  /**
   * 腮红：模型里是一片薄薄的实心粉，边缘是硬的。这里让边缘渐隐（离中心越远越透明），贴在脸上才像一团晕开的红。
   * 中心和大小从几何体的包围盒里量，写进着色器。
   */
  private softBlush(part: THREE.Mesh, shared: THREE.MeshStandardMaterial): void {
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox;
    const center = box?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
    const half = box ? box.getSize(new THREE.Vector3()).multiplyScalar(0.5) : new THREE.Vector3(0.05, 0.01, 0.04);
    const material = shared.clone();
    material.userData = {};
    addGloss(material);
    material.transparent = true;
    material.depthWrite = false;
    const gloss = material.onBeforeCompile.bind(material);
    const glossKey = material.customProgramCacheKey();
    const oval = `length((vBlush - vec2(${center.x.toFixed(5)}, ${center.z.toFixed(5)})) / vec2(${half.x.toFixed(5)}, ${half.z.toFixed(5)}))`;
    material.onBeforeCompile = (shader, renderer) => {
      gloss(shader, renderer);
      shader.vertexShader = `varying vec2 vBlush;\n${shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBlush = position.xz;',
      )}`;
      shader.fragmentShader = `varying vec2 vBlush;\n${shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>\ndiffuseColor.a *= 0.85 * (1.0 - smoothstep(0.15, 1.0, ${oval}));`,
      )}`;
    };
    material.customProgramCacheKey = () => `${glossKey}-blush`;
    part.material = material;
    this.disposables.push(material);
  }

  /** 眨眼、高光跟着转向：按对局时间走，不用另外记状态 */
  private animateFace(): void {
    const blink = this.elapsed % BLINK_EVERY < BLINK_SECONDS;
    for (const eye of this.eyeWhites) eye.scale.y = blink ? BLINK_SQUASH : 1;
    for (const inner of this.eyeInner) inner.visible = !blink;
    // 拐弯的时候身子往里侧倾，高光也往要拐的那边挪；不拐了跟着回到中间
    const shift = this.player.leanAngle * LOOK_SHIFT;
    for (const looker of this.lookers) looker.position.x = (looker.userData.baseX as number) + shift;
    // 脸绕蛇头的竖轴转到朝向镜头的那一边：镜头固定，蛇头却会转，脸自己补上这个角度。
    // 这样不管往哪边走，看到的都是正脸（转弯的时候脸在脑袋上转过去，不会晕镜头）
    if (this.faceGroup) {
      const dx = this.camera.position.x - this.player.position.x;
      const dz = this.camera.position.z - this.player.position.z;
      this.faceGroup.rotation.y = wrapAngle(Math.atan2(dx, dz) - this.player.angle);
    }
  }
}

/** 竖直方向：压扁小组默认沿着它 */
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/** 蛇头模型里哪些零件是眼睛（眨眼的时候一起处理） */
const EYE_PARTS = /^(eye|pupil|glint\d*)_[lr]$/;
/** 其中的高光：换成不受光的纯白 */
const GLINT_PARTS = /^glint\d*_[lr]$/;

/** 护盾泡泡：一层薄薄的球皮，边上厚中间薄，带着慢慢转的亮纹。不像蒙一层蓝色那样把蛇头罩暗 */
const SHIELD_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const SHIELD_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float rim = pow(1.0 - facing, 2.2);
    float band = 0.5 + 0.5 * sin(vView.y * 11.0 - uTime * 2.4 + atan(vView.z, vView.x) * 2.0);
    float alpha = 0.04 + rim * 0.62 + band * 0.07;
    gl_FragColor = vec4(uColor * (0.85 + band * 0.6), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 释放一个物体树下所有网格的几何体和材质 */
function disposeTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

/** localStorage 在隐私模式下可能不让读，读不到就当没有 */
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 写不进去就只在本次会话里记得
  }
}

function readMode(): Mode {
  const saved = readStorage(STORAGE_MODE);
  return MODES.find((mode) => mode === saved) ?? 'endless';
}
