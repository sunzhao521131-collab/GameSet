import * as THREE from 'three';
import type { GameContext, GameModule } from '@/mountGame';
import {
  CONCURRENT_CAP,
  ENEMIES,
  KILL_SCORE,
  RULES,
  SPAWN_INTERVAL,
  WAVE_QUOTA,
  paletteFor,
  type EnemyKind,
  type Palette,
} from './Rules';
import { Cave } from './Cave';
import { Fx } from './Fx';
import { Sfx } from './Sfx';
import { Bullets } from './Bullets';
import { Player, type PlayerCommand } from './Player';
import { Enemy, preloadEnemyModels } from './Enemies';
import { TouchControls } from './Touch';
import { Hud } from './Hud';
import { Boss } from './Boss';
import { Crate } from './Crates';
import { Drop } from './Drops';
import { glowTexture } from './Glow';
import { rollUpgrades, UPGRADES } from './Upgrades';
import { BANK_RATE, DROP_CHANCE, PARTS, WEAPONS, type WeaponKind } from './Rules';

interface Crystal {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vy: number;
  life: number;
  value: number;
  dead: boolean;
  phase: number;
}

type Phase = 'idle' | 'playing' | 'ending';

const BANK_KEY = 'gameset:burrow-blast:bank';
const PARTS_KEY = 'gameset:burrow-blast:parts';

export class BurrowBlast implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(RULES.camFov, 1, 0.1, 220);
  outro = 0.8;

  private readonly ctx: GameContext;
  private readonly cave = new Cave();
  private readonly fx = new Fx();
  private readonly sfx = new Sfx();
  private readonly bullets = new Bullets();
  private readonly player: Player;
  private readonly touch: TouchControls;
  private readonly hud: Hud;
  private readonly backdrop: THREE.Mesh;
  /** 三层岩壁剪影：每层一张画布纹理，按视差系数滚动 */
  private readonly backLayers: { mesh: THREE.Mesh; texture: THREE.CanvasTexture; factor: number; tile: number }[] = [];
  private readonly shafts = new THREE.Group();
  private readonly motes: THREE.Points;
  private beamMap: THREE.Texture | null = null;
  /** 低处薄雾：一层贴地的柔光，画面下半部不再死板 */
  private readonly haze: THREE.Mesh;
  private hazeMap: THREE.Texture | null = null;
  /** 远处洞窟微光：给画面一个“更深的地方” */
  private readonly farGlow: THREE.Sprite;
  private atmosTime = 0;
  private readonly dust: THREE.Points;
  private readonly backdropCanvas: HTMLCanvasElement;
  private readonly backdropTexture: THREE.CanvasTexture;
  private readonly ambient: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly lampLight: THREE.PointLight;

  private readonly enemies: Enemy[] = [];
  private readonly crates: Crate[] = [];
  private readonly crystals: Crystal[] = [];
  private readonly crystalGeometry = new THREE.OctahedronGeometry(0.2, 0);
  private readonly crystalMaterial = new THREE.MeshBasicMaterial({ color: 0x43e2c4, toneMapped: false });

  private boss: Boss | null = null;
  private mode: 'waves' | 'boss' | 'descend' = 'waves';
  private descendTimer = 0;
  private phase: Phase = 'idle';
  private layer = 1;
  private wave = 1;
  private waveSpawned = 0;
  private waveTimer = 0;
  private waveCleared = false;
  private score = 0;
  private crystalsCollected = 0;
  private combo = 0;
  private comboTimer = 0;
  private camDistance = 14;
  private camX = 0;
  private camY = 0;
  private visibleW = 20;
  private visibleH = 11.5;
  private shake = 0;
  private dashQueued = false;
  private drillHeld = false;
  private fireHeld = false;
  private mouseSeen = false;
  private hintTimer = 0;
  private deathTimer = 0;
  private bank = 0;
  private readonly owned = new Set<string>();
  private pendingUpgrades: ReturnType<typeof rollUpgrades> = [];
  private crateClock = 0;
  private readonly drops: Drop[] = [];
  private dropClock = 0;
  private debugAim = false;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.scene.background = new THREE.Color(0x141a2a);
    this.scene.fog = new THREE.Fog(0x1b2336, 26, 54);

    this.ambient = new THREE.HemisphereLight(0xc8d8ff, 0x3a3040, 1.25);
    this.keyLight = new THREE.DirectionalLight(0xffd8a8, 1.9);
    this.keyLight.position.set(12, 18, 16);
    this.lampLight = new THREE.PointLight(0xffd9a0, 4.5, 16, 2);
    this.lampLight.position.set(0, 0, 2.4);
    this.scene.add(this.ambient, this.keyLight, this.lampLight);

    this.backdropCanvas = document.createElement('canvas');
    this.backdropCanvas.width = 8;
    this.backdropCanvas.height = 256;
    this.backdropTexture = new THREE.CanvasTexture(this.backdropCanvas);
    this.backdropTexture.colorSpace = THREE.SRGBColorSpace;
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.backdropTexture, depthWrite: false, fog: false }),
    );
    this.backdrop.position.z = -12;
    this.backdrop.scale.set(180, 90, 1);
    this.scene.add(this.backdrop);

    // 远景：三层岩壁剪影（画布绘制：上缘挂石钟乳、下缘长石笋），逐层视差滚动
    for (const z of [-9.5, -7.5, -5.5]) {
      const texture = new THREE.CanvasTexture(document.createElement('canvas'));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 19),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }),
      );
      mesh.position.z = z;
      mesh.renderOrder = -2;
      this.scene.add(mesh);
      this.backLayers.push({ mesh, texture, factor: 0.4, tile: 40 });
    }

    // 斜射光柱：三片很淡的光带，慢慢漂移、呼吸
    this.beamMap = this.beamTexture();
    for (let i = 0; i < 3; i += 1) {
      const shaft = new THREE.Mesh(
        new THREE.PlaneGeometry(12 + i * 6, 90),
        new THREE.MeshBasicMaterial({
          map: this.beamMap,
          color: 0x9fd8ff,
          transparent: true,
          opacity: 0.05,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      shaft.position.set((i - 1) * 19, 0, -4.2 - i * 0.7);
      shaft.rotation.z = 0.24 + i * 0.08;
      this.shafts.add(shaft);
    }
    this.shafts.renderOrder = -1;
    this.scene.add(this.shafts);

    // 远处洞窟微光
    this.farGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0x6fd8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.farGlow.scale.setScalar(46);
    this.farGlow.position.set(0, 2, -10.5);
    this.scene.add(this.farGlow);

    // 低处薄雾
    this.hazeMap = this.mistTexture();
    this.haze = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 34),
      new THREE.MeshBasicMaterial({
        map: this.hazeMap,
        color: 0x8fb6e0,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        fog: false,
      }),
    );
    this.haze.position.z = -6.6;
    this.haze.renderOrder = -1;
    this.scene.add(this.haze);

    // 微光孢子：比普通尘埃大、软、带光晕
    const moteCount = 64;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      motePositions[i * 3] = Math.random() * RULES.caveWidth;
      motePositions[i * 3 + 1] = Math.random() * RULES.caveHeight;
      motePositions[i * 3 + 2] = -2 - Math.random() * 4;
    }
    const moteGeometry = new THREE.BufferGeometry();
    moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.motes = new THREE.Points(
      moteGeometry,
      new THREE.PointsMaterial({
        map: glowTexture(),
        color: 0x9fd8ff,
        size: 0.5,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);

    // 空气尘埃：一层缓慢上飘的点，画面立刻不静
    const dustCount = 160;
    const positions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      positions[i * 3] = Math.random() * RULES.caveWidth;
      positions[i * 3 + 1] = Math.random() * RULES.caveHeight;
      positions[i * 3 + 2] = -1 - Math.random() * 3;
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dust = new THREE.Points(
      dustGeometry,
      new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.14, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);

    this.scene.add(this.cave.group, this.fx.group, this.bullets.group);

    this.player = new Player({
      cave: this.cave,
      fx: this.fx,
      sfx: this.sfx,
      onHurt: () => {
        this.hud.flashHurt();
        this.shake = Math.min(0.5, this.shake + 0.22);
      },
      fire: (spec) =>
        this.bullets.spawn(
          spec.x, spec.y, spec.dx, spec.dy, spec.speed, spec.damage, true,
          spec.radius, spec.life, spec.pierce, spec.explode, spec.slow, false,
          spec.color, spec.stretch,
        ),
      drillEnemies: (x, y, radius, amount) => this.drillEnemies(x, y, radius, amount),
    });
    this.scene.add(this.player.group);

    this.touch = new TouchControls(ctx.canvas);
    this.hud = new Hud(ctx.hud, {
      onDash: () => {
        this.dashQueued = true;
      },
      onDrill: (down) => {
        this.drillHeld = down;
      },
      onFire: (down) => {
        this.fireHeld = down;
      },
      onUpgrade: (id) => this.applyUpgrade(id),
      onBuyPart: (id) => this.buyPart(id),
    });

    try {
      this.bank = Number(localStorage.getItem(BANK_KEY) ?? 0) || 0;
      const saved = JSON.parse(localStorage.getItem(PARTS_KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) for (const id of saved) if (typeof id === 'string') this.owned.add(id);
    } catch {
      this.bank = 0;
    }

    if (import.meta.env.DEV) {
      // 只在开发服务器上挂一个测试口，打包产物里不存在
      Object.assign(window as unknown as Record<string, unknown>, {
        __bb: {
          state: () => ({
            score: this.score,
            layer: this.layer,
            wave: this.wave,
            enemies: this.enemies.length,
            hearts: this.player.hearts,
            alive: this.player.alive,
            upgrade: this.hud.upgradeOpen,
            blocks: this.cave.remainingBlocks(),
            px: +this.player.x.toFixed(1),
            py: +this.player.y.toFixed(1),
          }),
          clearWave: () => {
            for (const enemy of this.enemies) enemy.dead = true;
            this.waveSpawned = WAVE_QUOTA(this.wave);
          },
          hurt: () => this.player.hurt(1),
          heal: () => {
            this.player.hearts = this.player.heartsMax;
            return this.player.hearts;
          },
          aim: (on: boolean) => {
            this.debugAim = on;
          },
          boss: () => this.startBoss(),
          crates: () => this.crates.map((crate) => ({ x: Math.round(crate.x), y: Math.round(crate.y), hp: crate.hp })),
          shot: (kind: string, dx = 1, dy = 0, speed = 5) => {
            // 调试：直接打一发，用来看弹体颜色和形状
            const def = WEAPONS[kind as WeaponKind];
            if (!def) return null;
            this.bullets.spawn(
              this.player.x + dx * 1.4, this.player.y + dy * 1.4, dx, dy,
              speed, def.damage, true, def.radius, 3.5,
              def.pierce, def.explode, def.slow, false, def.color, def.stretch,
            );
            return kind;
          },
          weapon: (kind: string) => {
            this.player.equip(kind as WeaponKind);
            return { weapon: this.player.weapon, ammo: this.player.ammo };
          },
          enemies: () => this.enemies.map((enemy) => enemy.debug()),
          floating: () => {
            // 从边界做连通填充，没被填充到的实心格 = 真正悬在空中的孤岛
            const W = this.cave.width;
            const H = this.cave.height;
            const solid = (x: number, y: number) => this.cave.solidAt(x + 0.5, y + 0.5);
            const seen = new Uint8Array(W * H);
            const stack: number[] = [];
            const push = (x: number, y: number) => {
              if (x < 0 || y < 0 || x >= W || y >= H) return;
              const i = y * W + x;
              if (seen[i] || !solid(x, y)) return;
              seen[i] = 1;
              stack.push(i);
            };
            for (let x = 0; x < W; x += 1) {
              push(x, 0);
              push(x, H - 1);
            }
            for (let y = 0; y < H; y += 1) {
              push(0, y);
              push(W - 1, y);
            }
            while (stack.length) {
              const i = stack.pop() as number;
              const x = i % W;
              const y = (i / W) | 0;
              push(x + 1, y);
              push(x - 1, y);
              push(x, y + 1);
              push(x, y - 1);
            }
            let count = 0;
            const samples: string[] = [];
            for (let y = 1; y < H - 1; y += 1) {
              for (let x = 1; x < W - 1; x += 1) {
                if (seen[y * W + x]) continue;
                if (!solid(x, y)) continue;
                count += 1;
                if (samples.length < 6) samples.push(`${x},${y}`);
              }
            }
            return { count, samples };
          },
          probe: () => {
            // 找出场景里尺寸异常的网格，排查「巨大粉色椭圆」这类问题
            const out: { name: string; sx: number; sy: number; sz: number; z: number }[] = [];
            const box = new THREE.Box3();
            const size = new THREE.Vector3();
            const shown = (obj: THREE.Object3D): boolean => {
              let node: THREE.Object3D | null = obj;
              while (node) {
                if (!node.visible) return false;
                node = node.parent;
              }
              return true;
            };
            this.scene.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh || !shown(mesh)) return;
              box.setFromObject(mesh);
              box.getSize(size);
              if (size.x > 0.4 || size.y > 0.4) {
                const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
                const color = (mat as THREE.MeshStandardMaterial)?.color?.getHexString?.() ?? '?';
                const pos = new THREE.Vector3();
                mesh.getWorldPosition(pos);
                out.push({ name: `${mesh.name || mesh.type}#${color}`, sx: +size.x.toFixed(1), sy: +size.y.toFixed(1), sz: +size.z.toFixed(1), z: +pos.z.toFixed(1), wx: +pos.x.toFixed(1), wy: +pos.y.toFixed(1) } as never);
              }
            });
            return out.slice(0, 60);
          },
          teleport: (x: number, y: number) => {
            this.player.spawn(x, y);
            this.updateCamera(1);
            return { x, y };
          },
          breakCrate: () => {
            const crate = this.crates[0];
            if (!crate) return null;
            if (crate.hurt(999, 0, 0)) this.onCrateBroken(crate);
            return this.drops.length;
          },
          drop: (kind: string, dx = 0) => {
            this.spawnDrop(this.player.x + dx, this.player.y, kind as WeaponKind);
            return this.drops.length;
          },
          grant: (amount: number) => {
            this.bank = amount;
            this.persistWallet();
            return this.bank;
          },
          goto: (layer: number) => {
            this.buildLayer(layer);
            return this.layer;
          },
          spawn: (kind: string) => {
            const spot = this.cave.findSpawnNear(this.player.x + 4, this.player.y, 4, 10, 0.8, Math.random);
            if (!spot) return null;
            const enemy = new Enemy(kind as EnemyKind, spot.x, spot.y, this.layer);
            this.enemies.push(enemy);
            this.scene.add(enemy.group);
            return this.enemies.length;
          },
          foes: () =>
            this.enemies.map((enemy) => ({
              k: enemy.kind,
              x: +enemy.x.toFixed(1),
              y: +enemy.y.toFixed(1),
              vx: +enemy.vx.toFixed(2),
              vy: +enemy.vy.toFixed(2),
              age: +enemy.age.toFixed(1),
              ghost: enemy.ghosting,
            })),
          lava: () => {
            let count = 0;
            for (let y = 0; y < this.cave.height; y += 1) {
              for (let x = 0; x < this.cave.width; x += 1) if (this.cave.lavaAt(x + 0.5, y + 0.5)) count += 1;
            }
            return count;
          },
          panel: () => {
            this.pendingUpgrades = rollUpgrades(3);
            this.showUpgradePanel();
            return this.partViews();
          },
          smite: (amount: number) => {
            if (!this.boss) return null;
            if (this.boss.hurt(amount, 0, 0)) this.onBossDefeated();
            return Math.round(this.boss?.hp ?? 0);
          },
          bossInfo: () => (this.boss ? { hp: Math.round(this.boss.hp), max: this.boss.maxHp, phase: this.boss.phase, x: Math.round(this.boss.x), y: Math.round(this.boss.y), py: Math.round(this.player.y), cy: Math.round(this.camera.position.y), ch: this.cave.height } : null),
        },
      });
    }

    this.bindMouse(ctx.canvas);
    ctx.on('resize', () => this.layout());
    preloadEnemyModels();
    this.buildLayer(1);
    this.layout();
  }

  onStart(): void {
    this.sfx.ensure();
    this.phase = 'playing';
    this.score = 0;
    this.crystalsCollected = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.dashQueued = false;
    this.drillHeld = false;
    this.fireHeld = false;
    this.shake = 0;
    this.hintTimer = 6;
    this.deathTimer = 0;
    this.waveCleared = false;
    this.mode = 'waves';
    this.descendTimer = 0;
    this.clearBoss();
    this.touch.reset();
    this.hud.setDim(false);
    this.hud.hideUpgrade();
    this.hud.setTouchUi(this.touch.usesTouch);
    this.ctx.setScore(0);
    this.buildLayer(1);
    this.layout();
  }

  onPause(): void {
    this.sfx.stopLoops();
    this.hud.setDim(true);
    this.touch.reset();
    this.fireHeld = false;
    this.drillHeld = false;
  }

  onResume(): void {
    this.hud.setDim(false);
    this.touch.reset();
  }

  onEnd(): void {
    this.sfx.stopLoops();
    this.hud.setDim(true);
    this.bank = Math.round(this.bank + this.crystalsCollected * BANK_RATE);
    this.persistWallet();
  }

  update(dt: number, _time: number): void {
    this.fx.update(dt);
    this.updateCamera(dt);
    this.updateAtmosphere(dt);
    if (this.phase !== 'playing') return;

    this.hud.drawSticks(this.touch.left, this.touch.right);
    this.hud.setTouchUi(this.touch.usesTouch);

    if (this.hud.upgradeOpen) {
      this.sfx.jet(false);
      this.sfx.drill(false);
      return;
    }

    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      this.hud.showHint();
      if (this.hintTimer <= 0) this.hud.hideHint();
    }

    const cmd = this.readInput();
    if (this.player.alive) {
      this.player.update(dt, cmd);
      this.sfx.jet(cmd.up && this.player.fuel > 0);
      this.sfx.drill(cmd.drill);
    } else {
      this.deathTimer += dt;
      this.player.update(dt, cmd);
      this.sfx.jet(false);
      this.sfx.drill(false);
      if (this.deathTimer > 0.75 && this.phase === 'playing') {
        this.phase = 'ending';
        this.ctx.end();
      }
    }

    this.bullets.update(dt, {
      cave: this.cave,
      fx: this.fx,
      enemies: this.enemies,
      crates: this.crates,
      boss: this.boss,
      player: this.player,
      onKill: (enemy) => this.onKill(enemy),
      onBossHit: (killed) => {
        if (killed) this.onBossDefeated();
      },
      onCrateBroken: (crate) => this.onCrateBroken(crate as Crate),
      onExplode: (x, y, radius) => this.explode(x, y, radius),
    });

    if (this.boss) {
      this.boss.update(dt, {
        cave: this.cave,
        fx: this.fx,
        sfx: this.sfx,
        player: this.player,
        spawnGrub: (x, y) => this.spawnGrub(x, y),
        hazard: (x, y, dx, dy, speed, radius, life, flat = false) =>
          this.bullets.spawn(x, y, dx, dy, speed, 1, false, radius, life, 0, 0, 0, flat),
        shake: (amount) => {
          this.shake = Math.min(0.5, this.shake + amount);
        },
      });
      this.hud.setBossHp(this.boss.hp / this.boss.maxHp, this.boss.phase);
    }

    this.updateWarnings();

    if (this.mode === 'descend') {
      this.descendTimer -= dt;
      if (this.descendTimer <= 0) this.buildLayer(this.layer + 1, this.player.hearts);
    }

    for (const enemy of this.enemies) {
      if (!enemy.dead) {
        enemy.update(dt, {
          cave: this.cave,
          fx: this.fx,
          sfx: this.sfx,
          player: this.player,
          spawnEnemyBullet: (x, y, dx, dy, speed) => this.bullets.spawn(x, y, dx, dy, speed, 1, false, 0.12, 3.6),
        });
      }
    }
    this.cleanupEnemies();

    this.updateCrystals(dt);
    this.updateDrops(dt);
    this.updateCrates(dt);
    this.updateWaves(dt);
    this.updateHud();
  }

  dispose(): void {
    this.clearBoss();
    this.sfx.dispose();
    this.hud.dispose();
    this.touch.dispose();
    this.player.dispose();
    this.bullets.dispose();
    this.fx.dispose();
    this.cave.dispose();
    for (const enemy of this.enemies) enemy.dispose();
    for (const crate of this.crates) {
      this.scene.remove(crate.group);
      crate.dispose();
    }
    for (const crystal of this.crystals) (crystal.mesh.material as THREE.Material).dispose();
    for (const drop of this.drops) drop.dispose();
    this.crystalGeometry.dispose();
    this.crystalMaterial.dispose();
    this.backdropTexture.dispose();
    (this.backdrop.material as THREE.Material).dispose();
    this.backdrop.geometry.dispose();
    for (const layer of this.backLayers) {
      layer.texture.dispose();
      const material = layer.mesh.material as THREE.Material;
      material.dispose();
      layer.mesh.geometry.dispose();
    }
    for (const child of this.shafts.children) {
      const mesh = child as THREE.Mesh;
      (mesh.material as THREE.Material).dispose();
      mesh.geometry.dispose();
    }
    this.beamMap?.dispose();
    this.hazeMap?.dispose();
    (this.haze.material as THREE.Material).dispose();
    this.haze.geometry.dispose();
    this.motes.geometry.dispose();
    (this.motes.material as THREE.Material).dispose();
    const glowMaterial = this.farGlow.material as THREE.SpriteMaterial;
    glowMaterial.map?.dispose();
    glowMaterial.dispose();
  }

  // ---------- 场景与层 ----------

  private buildLayer(layer: number, carryHearts?: number): void {
    this.clearBoss();
    this.mode = 'waves';
    this.layer = layer;
    this.wave = 1;
    this.waveSpawned = 0;
    this.waveTimer = 0.6;
    this.waveCleared = false;

    const seed = Math.floor(Math.random() * 100000) + layer * 7919;
    this.cave.build(layer, seed);

    const palette = paletteFor(layer);
    this.scene.background = new THREE.Color(palette.background);
    (this.scene.fog as THREE.Fog).color.setHex(palette.fog);
    this.ambient.color.setHex(layer >= 3 ? 0xffc0a0 : 0xbcd0ff);
    this.keyLight.color.setHex(layer >= 3 ? 0xffa070 : 0xffd8a8);
    this.paintBackdrop(palette.background, palette.rockDark, palette.accent);
    this.rebuildBackdrop(palette);
    this.crystalMaterial.color.setHex(palette.accent);

    for (const enemy of this.enemies) {
      this.scene.remove(enemy.group);
      enemy.dispose();
    }
    this.enemies.length = 0;
    for (const crystal of this.crystals) this.scene.remove(crystal.mesh);
    this.crystals.length = 0;
    this.bullets.reset();

    for (const drop of this.drops) {
      this.scene.remove(drop.group);
      drop.dispose();
    }
    this.drops.length = 0;

    for (const crate of this.crates) {
      this.scene.remove(crate.group);
      crate.dispose();
    }
    this.crates.length = 0;

    const spawn = this.cave.spawnPoint();
    this.player.spawn(spawn.x, spawn.y);
    this.spawnCrates();
    this.applyParts();
    if (carryHearts !== undefined) this.player.hearts = Math.max(1, Math.min(carryHearts, this.player.heartsMax));
    this.player.group.position.set(spawn.x, spawn.y, 0);
    this.hud.setHearts(this.player.hearts, this.player.heartsMax);
    this.hud.setWave(this.layer, this.wave);
    this.hud.hideBoss();
    this.hud.setWarnings([]);
    this.hud.toast(`第 ${this.layer} 层`);
    this.sfx.play('layer');
    this.updateCamera(0.5);
  }

  /** 局外零件：只加容错，不加伤害 */
  private applyParts(): void {
    if (this.owned.has('fuel')) {
      this.player.fuelMax += 1;
      this.player.fuel = this.player.fuelMax;
    }
    if (this.owned.has('heart')) {
      this.player.heartsMax = Math.min(8, this.player.heartsMax + 1);
      this.player.hearts = this.player.heartsMax;
    }
    if (this.owned.has('magnet')) this.player.magnet += 1.5;
  }

  private buyPart(id: string): void {
    const part = PARTS.find((item) => item.id === id);
    if (!part || this.owned.has(id) || this.bank < part.price) return;
    this.bank -= part.price;
    this.owned.add(id);
    this.persistWallet();
    this.sfx.play('pick');
    this.hud.toast(`已装零件：${part.name}`);
    this.applyParts();
    this.showUpgradePanel();
  }

  private persistWallet(): void {
    try {
      localStorage.setItem(BANK_KEY, String(this.bank));
      localStorage.setItem(PARTS_KEY, JSON.stringify([...this.owned]));
    } catch {
      // 隐私模式下写不进去，忽略
    }
  }

  private partViews(): { id: string; name: string; desc: string; price: number; owned: boolean; affordable: boolean }[] {
    return PARTS.map((part) => ({
      id: part.id,
      name: part.name,
      desc: part.desc,
      price: part.price,
      owned: this.owned.has(part.id),
      affordable: this.bank >= part.price,
    }));
  }

  private showUpgradePanel(): void {
    this.hud.showUpgrade(this.pendingUpgrades, this.layer, this.partViews(), Math.floor(this.bank));
  }

  private paintBackdrop(background: number, rockDark: number, accent: number): void {
    const ctx = this.backdropCanvas.getContext('2d');
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#' + new THREE.Color(background).getHexString());
    gradient.addColorStop(0.55, '#' + new THREE.Color(rockDark).multiplyScalar(1.35).getHexString());
    gradient.addColorStop(0.82, '#' + new THREE.Color(accent).multiplyScalar(0.22).getHexString());
    gradient.addColorStop(1, '#' + new THREE.Color(background).getHexString());
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 8, 256);
    this.backdropTexture.needsUpdate = true;
  }

  // ---------- 输入 ----------

  private readInput(): PlayerCommand {
    const key = this.ctx.input;
    const left = this.touch.left;
    const right = this.touch.right;

    let moveX = 0;
    if (left.active) moveX = Math.abs(left.x) > 0.12 ? left.x : 0;
    else moveX = key.axisX();

    const up = left.active ? left.y < -0.35 : key.down('ArrowUp') || key.down('KeyW');
    const down = left.active ? left.y > 0.45 : key.down('ArrowDown') || key.down('KeyS');

    let aimX = moveX;
    let aimY = 0;
    if (right.active && Math.hypot(right.x, right.y) > 0.18) {
      aimX = right.x;
      aimY = -right.y;
    } else if (this.mouseSeen) {
      const wx = this.camera.position.x + key.pointer.x * (this.visibleW / 2);
      const wy = this.camera.position.y - key.pointer.y * (this.visibleH / 2);
      aimX = wx - this.player.x;
      aimY = wy - this.player.y;
      if (Math.hypot(aimX, aimY) < 0.3) {
        aimX = this.player.aimX;
        aimY = this.player.aimY;
      }
    } else {
      aimX = this.player.aimX;
      aimY = this.player.aimY;
    }

    if (this.debugAim) {
      const target = this.nearestEnemy();
      if (target) {
        aimX = target.x - this.player.x;
        aimY = target.y - this.player.y;
      }
    }

    const touchShoot = right.active;
    const shoot = touchShoot || this.fireHeld || key.down('KeyJ') || (this.mouseSeen && key.pointer.down);
    const drill = this.drillHeld || key.down('KeyK');
    const dash = this.dashQueued || key.pressed('Space');
    this.dashQueued = false;

    return { moveX, up, down, shoot, drill, dash, aimX, aimY };
  }

  private nearestEnemy(): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  private bindMouse(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') this.mouseSeen = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 2) this.drillHeld = true;
    });
    window.addEventListener('pointerup', (event) => {
      if (event.pointerType === 'mouse' && event.button === 2) this.drillHeld = false;
    });
  }

  // ---------- 战斗 ----------

  private drillEnemies(x: number, y: number, radius: number, amount: number): void {
    if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - x, this.boss.y - y) < radius + this.boss.radius) {
      if (this.boss.hurt(amount, 0, 0)) this.onBossDefeated();
    }
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      if (Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.radius) continue;
      const killed = enemy.hurt(amount, Math.sign(enemy.x - x) * 0.4, 0.2);
      this.fx.burst(enemy.x, enemy.y, 4, 0xffd9a0, 6, 0.25, 0.11, 4);
      if (killed) this.onKill(enemy);
    }
    // 钻头也能敲碎补给箱（贴脸开箱）
    for (const crate of this.crates) {
      if (crate.dead) continue;
      if (Math.hypot(crate.x - x, crate.y - y) > radius + crate.radius) continue;
      if (crate.hurt(amount, 0, 0)) this.onCrateBroken(crate);
      this.fx.burst(crate.x, crate.y, 3, 0xffe1a0, 5, 0.2, 0.08, 4);
    }
  }

  private onKill(enemy: Enemy): void {
    this.combo += 1;
    this.comboTimer = RULES.comboWindow;
    const gain = KILL_SCORE(enemy.kind, this.layer, this.combo);
    this.score += gain;
    this.ctx.setScore(Math.floor(this.score));
    this.sfx.play('kill');
    this.fx.burst(enemy.x, enemy.y, 12, 0xffc890, 9, 0.55, 0.16);
    this.fx.burst(enemy.x, enemy.y, 6, 0xfff2d0, 5, 0.35, 0.1);
    this.shake = Math.min(0.24, this.shake + 0.07);
    if (enemy.kind === 'spitter' || enemy.kind === 'worm') this.hud.flashKill();

    const drops = enemy.kind === 'grub' || enemy.kind === 'spitter' ? 2 : 1;
    for (let i = 0; i < drops; i += 1) this.spawnCrystal(enemy.x, enemy.y, RULES.crystalScore);
    if (Math.random() < DROP_CHANCE) this.spawnDrop(enemy.x, enemy.y);
  }

  /** 榴弹之类的范围伤害：对敌、对 Boss、对岩块都算一遍 */
  private explode(x: number, y: number, radius: number): void {
    this.fx.burst(x, y, 18, 0xffc07a, 11, 0.55, 0.18);
    this.fx.burst(x, y, 8, 0xffffff, 6, 0.3, 0.12);
    this.shake = Math.min(0.4, this.shake + 0.12);
    this.sfx.play('break');
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d > radius + enemy.radius) continue;
      const falloff = 1 - Math.min(1, d / (radius + enemy.radius)) * 0.5;
      if (enemy.hurt(40 * falloff, Math.sign(enemy.x - x) * 0.6, 0.3)) this.onKill(enemy);
      enemy.slowTimer = Math.max(enemy.slowTimer, 1.8);
    }
    if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - x, this.boss.y - y) < radius + this.boss.radius) {
      if (this.boss.hurt(40, 0, 0)) this.onBossDefeated();
    }
    // 爆炸也能炸开补给箱
    for (const crate of this.crates) {
      if (crate.dead) continue;
      if (Math.hypot(crate.x - x, crate.y - y) > radius + crate.radius) continue;
      if (crate.hurt(80, 0, 0)) this.onCrateBroken(crate);
    }
  }

  // ---------- 补给箱 ----------

  /** 每层在洞窟中间撒几口漂浮箱子：打碎必掉一把强力武器 */
  private spawnCrates(): void {
    const count = this.layer >= 3 ? 3 : 2;
    for (let i = 0; i < count; i += 1) {
      const baseX = 14 + ((i + 0.5) / count) * (RULES.caveWidth - 28);
      for (let tries = 0; tries < 40; tries += 1) {
        const x = baseX + (Math.random() - 0.5) * 8;
        const y = RULES.caveHeight * 0.44 + (Math.random() - 0.5) * 7;
        if (Math.hypot(x - this.player.x, y - this.player.y) < 8) continue;
        if (!this.cave.isFree(x, y, 1.3)) continue;
        const crate = new Crate(x, y);
        this.crates.push(crate);
        this.scene.add(crate.group);
        break;
      }
    }
  }

  private updateCrates(dt: number): void {
    this.crateClock += dt;
    for (const crate of this.crates) crate.update(dt, this.crateClock);
    for (let i = this.crates.length - 1; i >= 0; i -= 1) {
      if (this.crates[i].dead) this.crates.splice(i, 1);
    }
  }

  private onCrateBroken(crate: Crate): void {
    this.fx.burst(crate.x, crate.y, 22, 0xffcf8a, 12, 0.6, 0.2);
    this.fx.burst(crate.x, crate.y, 10, 0x9ff6ff, 8, 0.45, 0.14);
    this.shake = Math.min(0.34, this.shake + 0.12);
    this.sfx.play('break');
    this.score += 120;
    this.ctx.setScore(Math.floor(this.score));
    // 必掉一把强力武器：补给箱存在的意义就是换枪
    const pool: WeaponKind[] = ['shotgun', 'nail', 'grenade', 'frost'];
    this.spawnDrop(crate.x, crate.y, pool[Math.floor(Math.random() * pool.length)]);
    for (let i = 0; i < 3; i += 1) this.spawnCrystal(crate.x, crate.y, RULES.crystalScore);
    this.hud.toast('补给箱破了，捡枪！');
    this.scene.remove(crate.group);
    crate.dispose();
  }

  private spawnCrystal(x: number, y: number, value: number): void {
    const mesh = new THREE.Mesh(this.crystalGeometry, this.crystalMaterial.clone());
    (mesh.material as THREE.MeshBasicMaterial).color.setHex(paletteFor(this.layer).accent);
    mesh.position.set(x, y, 0.3);
    this.scene.add(mesh);
    this.crystals.push({
      mesh,
      x,
      y,
      vy: 3 + Math.random() * 3,
      life: 14,
      value,
      dead: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnDrop(x: number, y: number, forced?: WeaponKind): void {
    const pool: WeaponKind[] = ['shotgun', 'nail', 'grenade', 'frost'];
    const kind = forced ?? pool[Math.floor(Math.random() * pool.length)];
    const drop = new Drop(x, y, kind);
    this.scene.add(drop.group);
    this.drops.push(drop);
  }

  private updateDrops(dt: number): void {
    this.dropClock += dt;
    for (const drop of this.drops) {
      if (drop.dead) continue;
      drop.update(dt, this.dropClock);
      if (drop.life <= 0) {
        drop.dead = true;
        this.scene.remove(drop.group);
        drop.dispose();
        continue;
      }
      if (this.player.alive && Math.hypot(this.player.x - drop.x, this.player.y - drop.y) < 1.4) {
        drop.dead = true;
        this.scene.remove(drop.group);
        drop.dispose();
        this.player.equip(drop.kind);
        this.sfx.play('pick');
        this.hud.toast(`拾取：${WEAPONS[drop.kind].name}`);
        this.hud.setWeapon(WEAPONS[drop.kind].name, this.player.ammo);
        this.fx.burst(drop.x, drop.y, 8, WEAPONS[drop.kind].color, 7, 0.35, 0.12, 5);
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      if (this.drops[i].dead) this.drops.splice(i, 1);
    }
  }

  private updateCrystals(dt: number): void {
    const pickup = RULES.crystalPickup + this.player.magnet;
    for (const crystal of this.crystals) {
      if (crystal.dead) continue;
      crystal.life -= dt;
      crystal.vy -= 14 * dt;
      let nx = crystal.x;
      let ny = crystal.y + crystal.vy * dt;
      if (this.cave.solidAt(nx, ny)) {
        ny = crystal.y;
        crystal.vy = 0;
      }
      crystal.x = nx;
      crystal.y = ny;
      crystal.mesh.position.set(crystal.x, crystal.y + Math.sin(crystal.life * 3 + crystal.phase) * 0.06, 0.3);
      crystal.mesh.rotation.y += dt * 2.4;
      crystal.mesh.rotation.x += dt * 1.2;

      if (crystal.life <= 0) {
        crystal.dead = true;
        this.scene.remove(crystal.mesh);
        (crystal.mesh.material as THREE.Material).dispose();
        continue;
      }
      if (this.player.alive && Math.hypot(this.player.x - crystal.x, this.player.y - crystal.y) < pickup) {
        crystal.dead = true;
        this.scene.remove(crystal.mesh);
        (crystal.mesh.material as THREE.Material).dispose();
        this.crystalsCollected += 1;
        this.score += crystal.value * this.player.crystalMul;
        this.ctx.setScore(Math.floor(this.score));
        this.sfx.play('crystal');
        this.fx.burst(crystal.x, crystal.y, 5, 0x9effe4, 5, 0.3, 0.1, 4);
      }
    }
    for (let i = this.crystals.length - 1; i >= 0; i -= 1) {
      if (this.crystals[i].dead) this.crystals.splice(i, 1);
    }
  }

  private cleanupEnemies(): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (!enemy.dead) continue;
      this.scene.remove(enemy.group);
      enemy.dispose();
      this.enemies.splice(i, 1);
    }
  }

  // ---------- 波次 ----------

  private updateWaves(dt: number): void {
    if (this.mode !== 'waves') return;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (!this.player.alive) return;

    const quota = WAVE_QUOTA(this.wave);
    if (this.waveSpawned < quota) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0 && this.enemies.length < CONCURRENT_CAP(this.wave)) {
        this.waveTimer = SPAWN_INTERVAL(this.wave);
        if (this.spawnEnemy()) this.waveSpawned += 1;
      }
      return;
    }

    if (this.enemies.length === 0 && !this.waveCleared) {
      this.waveCleared = true;
      if (this.wave >= RULES.wavesPerLayer) {
        this.pendingUpgrades = rollUpgrades(3);
        this.showUpgradePanel();
      } else {
        this.wave += 1;
        this.waveSpawned = 0;
        this.waveTimer = 0.8;
        this.waveCleared = false;
        this.sfx.play('wave');
        this.hud.toast(`第 ${this.wave} 波`);
        this.hud.setWave(this.layer, this.wave);
      }
    }
  }

  private spawnEnemy(): boolean {
    const kinds: EnemyKind[] = [];
    for (const kind of ['bat', 'grub', 'worm', 'spitter', 'turret'] as EnemyKind[]) {
      if (ENEMIES[kind].fromWave <= this.wave) kinds.push(kind);
    }
    if (kinds.length === 0) return false;

    const weights: Record<EnemyKind, number> = { bat: 0.38, grub: 0.24, worm: 0.14, spitter: 0.12, turret: 0.12 };
    let total = 0;
    for (const kind of kinds) total += weights[kind];
    let roll = Math.random() * total;
    let picked = kinds[0];
    for (const kind of kinds) {
      roll -= weights[kind];
      if (roll <= 0) {
        picked = kind;
        break;
      }
    }

    const px = this.player.x;
    const py = this.player.y;
    if (picked === 'worm') {
      const spot = this.cave.findRockNear(px, py, 10, 18, Math.random);
      if (!spot) return false;
      const enemy = new Enemy('worm', spot.x, spot.y, this.layer);
      this.enemies.push(enemy);
      this.scene.add(enemy.group);
      this.fx.burst(spot.x, spot.y, 12, 0x9a7a6a, 7, 0.55, 0.16);
      this.sfx.play('hit');
      return true;
    }

    if (picked === 'turret') {
      // 炮台要落在岩面上：没有浮岩之后，往下一直探到洞底
      const spot = this.cave.findSpawnNear(px, py, 10, 16, 0.8, Math.random);
      if (!spot) return false;
      let ty = spot.y;
      for (let d = 0; d < 24; d += 0.25) {
        if (this.cave.solidAt(spot.x, ty - 0.8 - d)) {
          ty = ty - d;
          break;
        }
        ty -= 0.25;
      }
      const enemy = new Enemy('turret', spot.x, ty, this.layer);
      this.enemies.push(enemy);
      this.scene.add(enemy.group);
      this.fx.burst(spot.x, ty, 10, 0xff8adf, 5, 0.5, 0.14);
      this.sfx.play('hit');
      return true;
    }

    const radius = ENEMIES[picked].radius + 0.2;
    let spot = this.cave.findSpawnNear(px, py, 12, 19, radius, Math.random);
    if (!spot) spot = this.cave.findSpawnNear(px, py, 8, 22, radius, Math.random);
    if (!spot) return false;
    const enemy = new Enemy(picked, spot.x, spot.y, this.layer);
    this.enemies.push(enemy);
    this.scene.add(enemy.group);
    // 出场前摇：先炸一圈碎屑，敌人从小放大，给玩家反应时间
    this.fx.burst(spot.x, spot.y, 8, picked === 'spitter' ? 0x9effb0 : 0xbfc6e0, 5, 0.45, 0.13, 6);
    this.fx.burst(spot.x, spot.y, 4, 0xffffff, 3, 0.3, 0.1, 2);
    this.sfx.play('hit');
    return true;
  }

  private applyUpgrade(id: string): void {
    const upgrade = UPGRADES.find((item) => item.id === id);
    if (upgrade) {
      upgrade.apply(this.player);
      this.sfx.play('pick');
      this.hud.toast(`改装：${upgrade.name}`);
    }
    this.score += RULES.layerBonus * this.layer;
    this.ctx.setScore(Math.floor(this.score));
    this.hud.setHearts(this.player.hearts, this.player.heartsMax);
    this.startBoss();
  }

  // ---------- Boss ----------

  private startBoss(): void {
    this.clearBoss();
    // 层末清场：残留的小怪不带到 Boss 战里
    for (const enemy of this.enemies) enemy.dead = true;
    // 先清出玩家这一层的一条通道，再把地板补回来：两边都站得住、也能对射
    const floorRow = Math.floor(this.player.y - 0.58) - 1;
    const cleared = this.cave.clearArea(this.player.x + 5, floorRow + 5.5, 13, 5);
    // 三层厚：下面不再露出虚空，读起来像地面而不是悬空平台
    for (let i = 0; i < 3; i += 1) this.cave.fillFloor(this.player.x - 8, this.player.x + 18, floorRow - i);
    this.fx.burst(this.player.x + 3, this.player.y, Math.min(28, 8 + cleared), 0xc9a06a, 11, 0.8, 0.2, 6);
    const bx = Math.max(8, Math.min(this.cave.width - 8, this.player.x + 6.5));
    const by = Math.max(6, Math.min(this.cave.height - 6, this.player.y + 0.6));
    this.boss = new Boss(bx, by, this.layer, this.cave);
    this.scene.add(this.boss.group);
    this.hud.showBoss();
    this.hud.setWave(this.layer, RULES.wavesPerLayer);
    this.hud.toast('岩心巨像');
    this.sfx.play('roar');
    this.shake = 0.45;
    this.mode = 'boss';
  }

  private spawnGrub(x: number, y: number): void {
    if (!this.cave.isFree(x, y, 0.8)) return;
    const enemy = new Enemy('grub', x, y, this.layer);
    this.enemies.push(enemy);
    this.scene.add(enemy.group);
    this.fx.burst(x, y, 8, 0x9a7a6a, 6, 0.5, 0.15);
  }

  private onBossDefeated(): void {
    const boss = this.boss;
    if (!boss) return;
    this.score += 600 * this.layer;
    this.ctx.setScore(Math.floor(this.score));
    this.fx.burst(boss.x, boss.y, 60, 0xffd76a, 15, 1.2, 0.26);
    this.fx.burst(boss.x, boss.y, 24, 0xffffff, 9, 0.9, 0.18);
    for (let i = 0; i < 12; i += 1) {
      this.spawnCrystal(boss.x + (Math.random() - 0.5) * 4, boss.y + (Math.random() - 0.5) * 3, RULES.crystalScore * 2);
    }
    this.shake = 0.6;
    this.hud.flashKill();
    this.hud.hideBoss();
    this.hud.toast('岩心井开启');
    this.sfx.play('layer');
    this.clearBoss();
    this.mode = 'descend';
    this.descendTimer = 1.6;
  }

  private clearBoss(): void {
    if (!this.boss) return;
    this.scene.remove(this.boss.group);
    this.boss.dispose();
    this.boss = null;
    this.hud.hideBoss();
  }

  /** 把屏外敌人投影到屏幕边缘，给方向提示 */
  private updateWarnings(): void {
    if (this.phase !== 'playing' || this.hud.upgradeOpen) {
      this.hud.setWarnings([]);
      return;
    }
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const zoom = this.boss ? 1.18 : 1;
    const marginX = (this.visibleW / 2) * 0.9 * zoom;
    const marginY = (this.visibleH / 2) * 0.86 * zoom;
    const items: { x: number; y: number; angle: number; near: boolean; rank: number }[] = [];

    const consider = (x: number, y: number): void => {
      const sx = (x - camX) / marginX;
      const sy = (y - camY) / marginY;
      const m = Math.max(Math.abs(sx), Math.abs(sy));
      if (m <= 1) return;
      const nx = sx / m;
      const ny = sy / m;
      items.push({
        x: 50 + nx * 46,
        y: 50 - ny * 46,
        angle: Math.atan2(-ny, nx),
        near: m < 1.55,
        rank: m,
      });
    };

    for (const enemy of this.enemies) {
      if (!enemy.dead) consider(enemy.x, enemy.y);
    }
    if (this.boss) consider(this.boss.x, this.boss.y);

    items.sort((a, b) => a.rank - b.rank);
    this.hud.setWarnings(items.slice(0, 5));
  }

  // ---------- 界面 ----------

  private updateHud(): void {
    this.hud.setWeapon(WEAPONS[this.player.weapon].name, this.player.ammo);
    this.hud.setHearts(this.player.hearts, this.player.heartsMax);
    this.hud.setFuel(this.player.fuel / Math.max(0.001, this.player.fuelMax), this.player.fuel <= 0);
    this.hud.setStats(this.score, this.crystalsCollected);
    this.hud.setCombo(this.combo);
    this.hud.setWave(this.layer, this.wave);
  }

  // ---------- 镜头 ----------

  private layout(): void {
    const width = Math.max(1, this.ctx.size.width);
    const height = Math.max(1, this.ctx.size.height);
    const aspect = width / height;
    let visibleH: number;
    if (aspect >= 1.5) visibleH = RULES.camLandscapeHeight;
    else if (aspect >= 0.9) visibleH = RULES.camWideHeight;
    else visibleH = Math.max(RULES.camPortraitHeight, Math.min(RULES.camPortraitHeight + 3, RULES.camPortraitWidth / aspect));
    this.visibleH = visibleH;
    this.visibleW = visibleH * aspect;
    this.camDistance = Math.min(38, Math.max(9, visibleH / (2 * Math.tan((RULES.camFov * Math.PI) / 360))));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.updateCamera(1);
  }

  private updateAtmosphere(dt: number): void {
    this.atmosTime += dt;
    const cam = this.camera.position;

    // 岩壁剪影：整块跟着相机走，靠纹理偏移做视差，永远不会滚出边界
    for (const layer of this.backLayers) {
      layer.mesh.position.x = cam.x;
      layer.mesh.position.y = cam.y;
      layer.texture.offset.x = (cam.x * layer.factor) / layer.tile;
      layer.texture.offset.y = 0;
    }

    this.farGlow.position.x = cam.x * 0.9;
    this.farGlow.position.y = cam.y * 0.9;

    // 薄雾贴地，跟着相机轻微滞后
    this.haze.position.x = cam.x;
    this.haze.position.y = cam.y * 0.85 - 6;

    // 光柱：跟着相机，缓慢左右晃、亮度呼吸
    this.shafts.position.x = cam.x;
    this.shafts.position.y = cam.y * 0.8;
    this.shafts.children.forEach((child, i) => {
      const mesh = child as THREE.Mesh;
      mesh.position.x = (i - 1) * 19 + Math.sin(this.atmosTime * 0.17 + i * 1.3) * 2.4;
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.opacity = 0.085 + Math.sin(this.atmosTime * 0.55 + i * 1.7) * 0.03;
    });

    const attr = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = attr.array as Float32Array;
    for (let i = 0; i < array.length; i += 3) {
      array[i + 1] += dt * 0.35;
      array[i] += dt * 0.12;
      if (array[i + 1] > RULES.caveHeight) array[i + 1] = 0;
      if (array[i] > RULES.caveWidth) array[i] = 0;
    }
    attr.needsUpdate = true;

    const moteAttr = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const moteArray = moteAttr.array as Float32Array;
    for (let i = 0; i < moteArray.length; i += 3) {
      moteArray[i + 1] += dt * 0.18;
      moteArray[i] += Math.sin(this.atmosTime * 0.4 + i) * dt * 0.05;
      if (moteArray[i + 1] > RULES.caveHeight) moteArray[i + 1] = 0;
    }
    moteAttr.needsUpdate = true;
  }

  /** 竖向柔光贴图，给光柱用：边缘羽化，顶端最亮 */
  private beamTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const vertical = ctx.createLinearGradient(0, 0, 0, 256);
      vertical.addColorStop(0, 'rgba(255,255,255,0.95)');
      vertical.addColorStop(0.5, 'rgba(255,255,255,0.3)');
      vertical.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = vertical;
      ctx.fillRect(0, 0, 64, 256);
      const horizontal = ctx.createLinearGradient(0, 0, 64, 0);
      horizontal.addColorStop(0, 'rgba(0,0,0,1)');
      horizontal.addColorStop(0.5, 'rgba(0,0,0,0)');
      horizontal.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = horizontal;
      ctx.fillRect(0, 0, 64, 256);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /** 薄雾贴图：底部最浓，向上淡出 */
  private mistTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 128, 0, 0);
      gradient.addColorStop(0, 'rgba(255,255,255,0.55)');
      gradient.addColorStop(0.55, 'rgba(255,255,255,0.14)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 8, 128);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * 画一层岩壁剪影：柔和的起伏边 + 圆滑的石钟乳/石笋（贝塞尔曲线），
   * 再用高斯模糊和竖向 alpha 渐变融进雾里，避免出现硬邦邦的锯齿。
   */
  private makeSilhouette(seed: number, color: number, spikeChance: number, columns = 0, blur = 3): THREE.CanvasTexture {
    const w = 1024;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const rng = mulberry32(seed);
      const tint = new THREE.Color(color);
      const rgb = `${Math.round(tint.r * 255)},${Math.round(tint.g * 255)},${Math.round(tint.b * 255)}`;
      ctx.filter = `blur(${blur}px)`;

      for (const top of [true, false]) {
        // 竖向 alpha 渐变：贴边不透明，往洞中心淡出
        const gradient = ctx.createLinearGradient(0, top ? 0 : h, 0, top ? h * 0.72 : h * 0.28);
        gradient.addColorStop(0, `rgba(${rgb},1)`);
        gradient.addColorStop(0.62, `rgba(${rgb},0.86)`);
        gradient.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = gradient;

        ctx.beginPath();
        ctx.moveTo(0, top ? 0 : h);
        const step = 56;
        let y = top ? h * 0.26 : h * 0.74;
        ctx.lineTo(0, y);
        for (let x = step; x <= w; x += step) {
          const wave = Math.sin(x * 0.012 + seed * 0.7) * h * 0.045;
          const next = (top ? h * 0.2 : h * 0.8) + wave + (rng() - 0.5) * h * 0.05;
          ctx.quadraticCurveTo(x - step * 0.5, (y + next) / 2 + (rng() - 0.5) * h * 0.02, x, next);
          y = next;
        }
        ctx.lineTo(w, top ? 0 : h);
        ctx.closePath();
        ctx.fill();

        // 圆滑的石钟乳 / 石笋：几根就够，多了像锯子
        const spikes = Math.round(spikeChance * 20) + 2;
        ctx.beginPath();
        for (let i = 0; i < spikes; i += 1) {
          const sw = 30 + rng() * 54;
          const sx = rng() * (w - sw);
          const len = 16 + rng() * 46;
          const baseY = top ? h * 0.22 : h * 0.78;
          const dir = top ? 1 : -1;
          ctx.moveTo(sx, baseY);
          ctx.quadraticCurveTo(sx + sw * 0.22, baseY + dir * len * 0.55, sx + sw * 0.5, baseY + dir * len);
          ctx.quadraticCurveTo(sx + sw * 0.78, baseY + dir * len * 0.55, sx + sw, baseY);
          ctx.closePath();
        }
        ctx.fill();
      }

      // 中景岩柱：底部不透明、向上淡出，像从雾里长出来
      if (columns > 0) {
        for (let i = 0; i < columns; i += 1) {
          const cw = 40 + rng() * 70;
          const cx = rng() * (w - cw);
          const topY = h * (0.3 + rng() * 0.2);
          const gradient = ctx.createLinearGradient(0, h, 0, topY);
          gradient.addColorStop(0, `rgba(${rgb},1)`);
          gradient.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.moveTo(cx, h);
          ctx.lineTo(cx, topY + 40);
          ctx.quadraticCurveTo(cx + cw * 0.5, topY - 26, cx + cw, topY + 40);
          ctx.lineTo(cx + cw, h);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.filter = 'none';
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(4, 1);
    return texture;
  }

  /** 换层时按新配色重画三层剪影、光柱和孢子颜色 */
  private rebuildBackdrop(palette: Palette): void {
    const mixes = [0.32, 0.55, 0.85];
    const factors = [0.32, 0.58, 0.9];
    const spikes = [0.05, 0.12, 0.2];
    const blurs = [4, 2.6, 1.4];
    const back = new THREE.Color(palette.background);
    this.backLayers.forEach((layer, index) => {
      // 与背景色混：远景几乎只剩轮廓，近景才有一点实体感
      const color = back.clone().lerp(new THREE.Color(palette.rockDark), mixes[index]).multiplyScalar(index === 2 ? 0.92 : 1);
      layer.texture.dispose();
      layer.texture = this.makeSilhouette(17 + index * 53 + this.layer * 7, color.getHex(), spikes[index], index === 2 ? 3 : 0, blurs[index]);
      const material = layer.mesh.material as THREE.MeshBasicMaterial;
      material.map = layer.texture;
      material.needsUpdate = true;
      layer.factor = factors[index];
    });
    for (const child of this.shafts.children) {
      const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      material.color.setHex(palette.accent);
    }
    (this.motes.material as THREE.PointsMaterial).color.setHex(palette.accent);
    (this.haze.material as THREE.MeshBasicMaterial).color.setHex(palette.rock).multiplyScalar(0.85);
    (this.farGlow.material as THREE.SpriteMaterial).color.setHex(palette.accent);
  }

  private updateCamera(dt: number): void {
    const zoom = this.boss ? 1.18 : 1;
    const halfW = (this.visibleW / 2) * zoom;
    const halfH = (this.visibleH / 2) * zoom;
    const targetX = Math.max(halfW - 1, Math.min(this.cave.width - halfW + 1, this.player.x + this.player.aimX * RULES.camLead));
    const targetY = Math.max(halfH - 1, Math.min(this.cave.height - halfH + 1, this.player.y + RULES.camUp));
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt / RULES.camSmooth);
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;

    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    this.lampLight.position.set(this.player.x, this.player.y + 0.4, 2.4);
    this.camera.position.set(this.camX + sx, this.camY + sy, this.camDistance * zoom);
    this.camera.lookAt(this.camX + sx, this.camY + sy, 0);
  }
}

/** 简单可复现随机：剪影纹理用固定种子，换层才变样 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
