import * as THREE from 'three';
import { createStat } from '@/Overlay';
import { strings } from '@/strings';
import type { GameContext, GameModule } from '@/mountGame';

/** 场地半宽。玩家的活动范围是 -ARENA_HALF_WIDTH 到 ARENA_HALF_WIDTH */
const ARENA_HALF_WIDTH = 7;
/** 玩家所在的纵深位置 */
const PLAYER_Z = 6;
/** 障碍物从这里出现 */
const SPAWN_Z = -90;
/** 越过玩家到这里就回收 */
const RECYCLE_Z = 16;

/** 玩家的移动速度（单位 / 秒） */
const PLAYER_SPEED = 13;
/** 玩家的碰撞半宽，x 和 z 方向相同 */
const PLAYER_HALF = 0.5;

const OBSTACLE_COUNT = 40;
const OBSTACLE_COLORS = [0xff5d73, 0xffb020, 0x22d3ee, 0xa78bfa];
/** 玩家平时的颜色和自发光色。基色压得比较暗，否则顶面会被平行光打成白色 */
const PLAYER_COLOR = 0x5f6eff;
const PLAYER_EMISSIVE = 0x3d4bff;
/** 障碍物出现时从小长到正常大小所用的时间 */
const GROW_TIME = 0.3;
/** 碰撞盒比外观小一圈：障碍物在转动，按原尺寸判定会觉得冤枉 */
const HITBOX_SCALE = 0.82;
/** 地面网格一格的边长 */
const GRID_CELL = 2;

/** 难度曲线：速度随时间上升，90 秒后到顶 */
const speedAt = (time: number) => 22 + Math.min(time, 90) * 0.35;
/** 生成间隔随时间缩短 */
const spawnIntervalAt = (time: number) => Math.max(0.18, 0.55 - time * 0.004);

interface Obstacle {
  readonly mesh: THREE.Mesh;
  /** 是否在场上 */
  active: boolean;
  /** 出现了多久 */
  age: number;
  /** 绕竖轴转动的速度 */
  spin: number;
  width: number;
  height: number;
  depth: number;
}

/**
 * 方块躲避：玩家是一块发光的方块，障碍物从远处迎面而来，撞上就结束。
 *
 * 这个文件也是新增游戏的模板，展示了外壳提供的几样东西怎么用：
 * ctx.input 读取键盘和指针、ctx.hud 放 HUD、ctx.setScore / ctx.end 结束一局，
 * onStart() 在每局开始时重置场景。
 */
export class WulingTower implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
  /** 撞到之后镜头晃 0.7 秒，再出结束面板 */
  readonly outro = 0.7;

  private readonly ctx: GameContext;
  private readonly player: THREE.Mesh;
  private readonly playerMaterial = new THREE.MeshStandardMaterial({
    color: PLAYER_COLOR,
    emissive: PLAYER_EMISSIVE,
    emissiveIntensity: 0.8,
    roughness: 0.35,
    metalness: 0.2,
  });
  private readonly obstacles: Obstacle[] = [];
  private readonly grid: THREE.GridHelper;
  // 相机位置分横屏、竖屏两套：竖屏时横向视野窄，要把相机抬高拉远才看得到场地两侧
  private readonly cameraLandscape = new THREE.Vector3(0, 9, 16);
  private readonly cameraPortrait = new THREE.Vector3(0, 13, 24);
  private readonly cameraHome = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly scoreStat = createStat(strings.score);
  private readonly bestStat = createStat(strings.best);
  private readonly disposables: { dispose(): void }[] = [this.playerMaterial];

  /** 本局已经进行的时间 */
  private time = 0;
  private scrollSpeed = 0;
  private velocity = 0;
  private spawnTimer = 0;
  private shake = 0;
  private shownScore = -1;
  private ended = false;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    ctx.hud.append(this.scoreStat.root, this.bestStat.root);

    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 30, 120);

    // 光照：半球光打底，一盏带阴影的平行光
    this.scene.add(new THREE.HemisphereLight(0xc7d6ff, 0x1a2244, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-10, 20, 8);
    sun.target.position.set(0, 0, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun, sun.target);

    // 地面和网格。网格向镜头方向滚动，速度感主要来自它
    const ground = this.mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0x101830, roughness: 0.85 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.grid = new THREE.GridHelper(240, 120, 0x3b4f8f, 0x1f2b52);
    this.grid.position.y = 0.01;
    this.disposables.push(this.grid);
    this.scene.add(ground, this.grid);

    // 两侧发光的边界
    const railGeometry = new THREE.BoxGeometry(0.25, 0.25, 240);
    const railMaterial = (color: number) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 });
    const railLeft = new THREE.Mesh(railGeometry, railMaterial(0x7c8cff));
    const railRight = new THREE.Mesh(railGeometry, railMaterial(0x22d3ee));
    railLeft.position.set(-ARENA_HALF_WIDTH - 0.3, 0.12, -80);
    railRight.position.set(ARENA_HALF_WIDTH + 0.3, 0.12, -80);
    this.disposables.push(railGeometry, railLeft.material, railRight.material);
    this.scene.add(railLeft, railRight);

    // 玩家：一块发光的方块，头顶较远处一盏点灯在地面照出一圈光晕。
    // 灯离方块太近会把某个面打成白色，所以放高一些。
    this.player = this.mesh(new THREE.BoxGeometry(1, 1, 1), this.playerMaterial);
    this.player.castShadow = true;
    this.player.position.set(0, 0.5, PLAYER_Z);
    const glow = new THREE.PointLight(0x7c8cff, 60, 14, 2);
    glow.position.set(0, 4.5, 1.2);
    this.player.add(glow);
    this.scene.add(this.player);

    // 障碍物池：预先建好一批方块，循环使用
    const obstacleGeometry = new THREE.BoxGeometry(1, 1, 1);
    const materials = OBSTACLE_COLORS.map((color) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.5 }),
    );
    this.disposables.push(obstacleGeometry, ...materials);
    for (let i = 0; i < OBSTACLE_COUNT; i++) {
      const obstacle = new THREE.Mesh(obstacleGeometry, materials[i % materials.length]);
      obstacle.castShadow = true;
      obstacle.receiveShadow = true;
      obstacle.visible = false;
      this.scene.add(obstacle);
      this.obstacles.push({ mesh: obstacle, active: false, age: 0, spin: 0, width: 1, height: 1, depth: 1 });
    }

    this.frameCamera();
    // 外壳在画布尺寸变化时更新相机的宽高比，这里跟着重新取景
    ctx.on('resize', () => this.frameCamera());
  }

  onStart(): void {
    this.time = 0;
    this.scrollSpeed = speedAt(0);
    this.velocity = 0;
    this.spawnTimer = 0.6;
    this.shake = 0;
    this.shownScore = -1;
    this.ended = false;

    this.player.position.x = 0;
    this.player.rotation.set(0, 0, 0);
    this.playerMaterial.color.setHex(PLAYER_COLOR);
    this.playerMaterial.emissive.setHex(PLAYER_EMISSIVE);
    this.camera.position.copy(this.cameraHome);

    for (const obstacle of this.obstacles) this.recycle(obstacle);
    this.refreshScore();
  }

  update(dt: number): void {
    if (this.ended) {
      // 撞到之后：障碍物和地面减速停下，镜头晃一下
      this.scrollSpeed -= this.scrollSpeed * Math.min(1, dt * 6);
      this.shake = Math.max(0, this.shake - dt / this.outro);
    } else {
      this.time += dt;
      this.scrollSpeed = speedAt(this.time);
      this.movePlayer(dt);

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = spawnIntervalAt(this.time);
        this.spawn();
      }
      this.ctx.setScore(Math.floor(this.time * 10));
      this.refreshScore();
    }

    const distance = this.scrollSpeed * dt;
    this.grid.position.z = (this.grid.position.z + distance) % GRID_CELL;
    for (const obstacle of this.obstacles) {
      if (!obstacle.active) continue;
      obstacle.age += dt;
      obstacle.mesh.position.z += distance;
      obstacle.mesh.rotation.y += obstacle.spin * dt;
      const grow = Math.min(1, obstacle.age / GROW_TIME);
      obstacle.mesh.scale.set(obstacle.width * grow, obstacle.height * grow, obstacle.depth * grow);
      if (obstacle.mesh.position.z > RECYCLE_Z) this.recycle(obstacle);
    }

    if (!this.ended) this.checkCollision();

    if (this.shake > 0) {
      const amount = this.shake * this.shake * 0.7;
      this.camera.position.set(
        this.cameraHome.x + (Math.random() - 0.5) * 2 * amount,
        this.cameraHome.y + (Math.random() - 0.5) * 2 * amount,
        this.cameraHome.z,
      );
    }
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /** 按画布的宽高比取景：竖屏时视野更宽、相机更高更远 */
  private frameCamera(): void {
    const portrait = this.camera.aspect < 1;
    this.cameraHome.copy(portrait ? this.cameraPortrait : this.cameraLandscape);
    this.camera.fov = portrait ? 88 : 60;
    this.camera.position.copy(this.cameraHome);
    this.camera.lookAt(0, 0, portrait ? -4 : -8);
    this.camera.updateProjectionMatrix();
  }

  /** 键盘左右移动；按住画布时朝指针所在的横坐标移动，手机上靠这个操作 */
  private movePlayer(dt: number): void {
    const { input } = this.ctx;
    const limit = ARENA_HALF_WIDTH - PLAYER_HALF;
    const previous = this.player.position.x;
    let x: number;

    if (input.pointer.down) {
      const target = THREE.MathUtils.clamp(this.pointerToWorldX(input.pointer.x), -limit, limit);
      const maxStep = PLAYER_SPEED * 1.6 * dt;
      x = previous + THREE.MathUtils.clamp(target - previous, -maxStep, maxStep);
      this.velocity = dt > 0 ? (x - previous) / dt : 0;
    } else {
      this.velocity += (input.axisX() * PLAYER_SPEED - this.velocity) * Math.min(1, dt * 14);
      x = THREE.MathUtils.clamp(previous + this.velocity * dt, -limit, limit);
      // 贴到边界时把速度清零，否则方块会一直保持倾斜
      if (x === limit || x === -limit) this.velocity = 0;
    }

    this.player.position.x = x;
    // 随速度轻微倾斜，看起来更有动感
    const lean = this.velocity / PLAYER_SPEED;
    this.player.rotation.z = -lean * 0.35;
    this.player.rotation.y = -lean * 0.4;
  }

  /** 指针的横向归一化坐标，对应玩家所在纵深处的世界坐标 x */
  private pointerToWorldX(ndcX: number): number {
    const origin = this.camera.position;
    // 从相机出发、经过指针位置的一条射线，取它到达玩家纵深时的 x
    this.ray.set(ndcX, 0, 0.5).unproject(this.camera).sub(origin);
    if (Math.abs(this.ray.z) < 1e-6) return 0;
    const t = (PLAYER_Z - origin.z) / this.ray.z;
    return origin.x + t * this.ray.x;
  }

  private spawn(): void {
    const obstacle = this.obstacles.find((item) => !item.active);
    if (!obstacle) return;

    obstacle.width = 1.2 + Math.random() * 1.4;
    obstacle.height = 1 + Math.random() * 1.5;
    obstacle.depth = 1.2 + Math.random() * 1.2;
    obstacle.active = true;
    obstacle.age = 0;
    obstacle.spin = (Math.random() - 0.5) * 1.6;

    obstacle.mesh.position.set(
      (Math.random() * 2 - 1) * (ARENA_HALF_WIDTH - obstacle.width / 2),
      obstacle.height / 2,
      SPAWN_Z,
    );
    obstacle.mesh.rotation.set(0, Math.random() * Math.PI, 0);
    obstacle.mesh.visible = true;
  }

  private recycle(obstacle: Obstacle): void {
    obstacle.active = false;
    obstacle.mesh.visible = false;
  }

  private checkCollision(): void {
    const playerX = this.player.position.x;
    for (const obstacle of this.obstacles) {
      // 还在从小长大的障碍物离玩家很远，不用检查
      if (!obstacle.active || obstacle.age < GROW_TIME) continue;
      const { x, z } = obstacle.mesh.position;
      const hitX = Math.abs(x - playerX) < (obstacle.width / 2) * HITBOX_SCALE + PLAYER_HALF;
      const hitZ = Math.abs(z - PLAYER_Z) < (obstacle.depth / 2) * HITBOX_SCALE + PLAYER_HALF;
      if (hitX && hitZ) {
        this.crash();
        return;
      }
    }
  }

  private crash(): void {
    this.ended = true;
    this.shake = 1;
    this.velocity = 0;
    this.playerMaterial.color.setHex(0xff5577);
    this.playerMaterial.emissive.setHex(0xff2244);
    this.ctx.end();
  }

  /** 把得分和最高分写到 HUD 上。数字没变时不碰 DOM */
  private refreshScore(): void {
    const score = Math.floor(this.time * 10);
    if (score !== this.shownScore) {
      this.shownScore = score;
      this.scoreStat.set(String(score));
    }
    this.bestStat.set(String(Math.max(this.ctx.best, score)));
  }

  /** 创建一个网格，并把它的几何体和材质记下来，dispose 时一起释放 */
  private mesh<TGeometry extends THREE.BufferGeometry, TMaterial extends THREE.Material>(
    geometry: TGeometry,
    material: TMaterial,
  ): THREE.Mesh<TGeometry, TMaterial> {
    this.disposables.push(geometry, material);
    return new THREE.Mesh(geometry, material);
  }
}
