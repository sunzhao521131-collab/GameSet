import * as THREE from 'three';
import { createStat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import {
  generateBoard,
  exitSteps,
  isRemovable,
  pieceAt,
  timeLimitFor,
  refreshBlocked,
  removePiece,
  type Board,
  type Piece,
} from './board';
import { BoardRenderer, computeLayout, type Layout, type Popup, type SlideView } from './render';
import { Sfx } from './Sfx';

/** 每关的爱心上限；点错一次扣一颗 */
const MAX_HEARTS = 5;
/**
 * 滑出动画时长（秒）。0.42 是「够快不误事」和「每帧位移小到看不出跳格」的折中：
 * 曲线指数降到 1.2 后峰值速度只有平均的 1.2 倍，60fps 下末段单帧约 0.3 格，
 * 再快就会一格一格地闪出去。
 */
const SLIDE_TIME = 0.42;
/** 过关横幅停留时长（秒） */
const CLEAR_TIME = 0.95;
/** 点错抖动衰减时长（秒） */
const SHAKE_TIME = 0.26;
/** 悬停到走不动的箭头时抖一下的时长（秒） */
const HOVER_SHAKE_TIME = 0.34;
/** 连击上限，也是每支箭头的最高倍率 */
const MAX_COMBO = 10;
/** 最后这几秒开始每秒滴答一下，提醒时间要没了 */
const TICK_FROM = 10;

interface Slide {
  piece: Piece;
  progress: number;
  steps: number;
}

/**
 * 箭阵开路：点掉「正前方一路畅通」的箭头，清空整盘。
 *
 * 玩法逻辑在 board.ts（纯数据），绘制在 render.ts（2D canvas），
 * 这里只负责把两边接起来：输入、关卡推进、HUD、动画时钟。
 */
export class ArrowOut implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  /** 失败后停留 0.4 秒再出结算面板，让抖动和红晕播完 */
  readonly outro = 0.4;

  private readonly ctx: GameContext;
  private readonly renderer2d = new BoardRenderer();
  private readonly geometry = new THREE.PlaneGeometry(1, 1);
  private readonly material = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false });
  private readonly mesh: THREE.Mesh;
  private texture: THREE.CanvasTexture;
  private readonly sfx = new Sfx();

  private readonly levelStat = createStat('关卡');
  private readonly timeStat = createStat('时间');
  private readonly heartsRoot = document.createElement('div');
  private readonly heartNodes: HTMLElement[] = [];

  private board: Board = generateBoard(1);
  private layout: Layout = computeLayout(1, 1, 7, 9);
  private slides: Slide[] = [];
  private popups: { x: number; y: number; text: string; life: number }[] = [];
  private phase: 'play' | 'clearing' | 'ending' = 'play';

  private level = 1;
  private score = 0;
  private combo = 0;
  private hearts = MAX_HEARTS;
  private timeLeft = 0;
  private clearTimer = 0;
  private shake = 0;
  private banner: { title: string; sub: string; alpha: number } | null = null;
  private hoverId: number | null = null;
  /** 悬停到走不动的箭头时抖一下，1 → 0 衰减 */
  private hoverShake = 0;
  /** 悬停提示音的冷却：鼠标扫过一串被挡箭头时别连成一串闷响 */
  private bumpCooldown = 0;
  private dirty = true;
  private lastShownLevel = -1;
  private lastShownTime = -1;
  private lastShownHearts = -1;
  /** 上一次滴答落在哪一秒，防止同一秒连响 */
  private lastTickSecond = -1;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.material.map = null;

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);
    this.texture = new THREE.CanvasTexture(this.renderer2d.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material.map = this.texture;
    this.material.needsUpdate = true;

    ctx.renderer.setClearColor(0x0b1020, 1);

    this.heartsRoot.className = 'ao-hearts';
    for (let index = 0; index < MAX_HEARTS; index++) {
      const heart = document.createElement('span');
      heart.className = 'ao-heart';
      heart.textContent = '♥';
      this.heartsRoot.append(heart);
      this.heartNodes.push(heart);
    }
    ctx.hud.append(this.levelStat.root, this.heartsRoot, this.timeStat.root);

    this.applyLevel(1, true);
    ctx.canvas.addEventListener('pointerdown', this.onPointerDown);
    ctx.on('resize', () => this.resize());
    this.resize();
  }

  onStart(): void {
    // 在「开始」这个手势里解锁音频，倒计时和结算音效才放得出来；start 要马上响，别空跑
    this.sfx.unlock(['start']);
    this.sfx.play('start', 0.55);
    this.score = 0;
    this.combo = 0;
    this.shake = 0;
    this.slides = [];
    this.banner = null;
    this.hoverId = null;
    this.hoverShake = 0;
    this.bumpCooldown = 0;
    this.phase = 'play';
    // 「再来一局」从当前这一关重来：首次进入是第 1 关，失败后停在失败的那一关。
    // 分数每局归零（外壳也这么做），但关卡进度不倒退，避免辛苦打上去的关被清掉。
    this.applyLevel(this.level, true);
  }

  update(dt: number): void {
    const pointer = this.ctx.input.pointer;

    if (this.phase === 'play') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.fail('time');
        return;
      }
      this.updateTick();
      this.updateHover(pointer.px, pointer.py);
    } else if (this.phase === 'clearing') {
      this.clearTimer -= dt;
      if (this.banner) this.banner.alpha = Math.min(1, this.clearTimer / 0.35);
      if (this.clearTimer <= 0) this.advanceLevel();
    }

    this.updateSlides(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt / SHAKE_TIME);
    if (this.hoverShake > 0) this.hoverShake = Math.max(0, this.hoverShake - dt / HOVER_SHAKE_TIME);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.syncHud();
    if (this.needsRedraw()) this.paint();
  }

  dispose(): void {
    this.ctx.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.texture.dispose();
    this.material.dispose();
    this.geometry.dispose();
    this.sfx.dispose();
    this.levelStat.root.remove();
    this.timeStat.root.remove();
    this.heartsRoot.remove();
  }

  // ---------- 关卡 ----------

  private applyLevel(level: number, resetHearts: boolean): void {
    this.level = level;
    this.board = generateBoard(level);
    this.timeLeft = timeLimitFor(this.board);
    if (resetHearts) this.hearts = MAX_HEARTS;
    this.slides = [];
    this.popups = [];
    this.banner = null;
    this.shake = 0;
    this.clearTimer = 0;
    this.lastShownLevel = -1;
    this.lastShownTime = -1;
    this.lastShownHearts = -1;
    this.lastTickSecond = -1;
    this.hoverShake = 0;
    this.bumpCooldown = 0;
    this.syncHud();
    this.dirty = true;
    this.paint();
  }

  private advanceLevel(): void {
    this.phase = 'play';
    this.combo = 0;
    this.applyLevel(this.level + 1, true);
  }

  private startClearing(): void {
    this.phase = 'clearing';
    this.clearTimer = CLEAR_TIME;
    const bonus = Math.floor(this.timeLeft) * 2 + this.hearts * 20;
    this.score += bonus;
    this.banner = { title: '过关', sub: `奖励 +${bonus} 分`, alpha: 1 };
    this.sfx.play('clear', 0.8);
    this.dirty = true;
  }

  private fail(reason: 'hearts' | 'time' = 'hearts'): void {
    if (this.phase === 'ending') return;
    this.phase = 'ending';
    this.sfx.play('fail', 0.8);
    // 结算面板是外壳统一的，这里在收尾的 0.4 秒里先说清为什么结束
    this.banner = {
      title: reason === 'time' ? '时间到' : '爱心用完',
      sub: `第 ${this.level} 关 · 点「再来一局」从这一关重来`,
      alpha: 1,
    };
    this.ctx.setScore(this.score);
    this.dirty = true;
    this.paint();
    this.ctx.end();
  }

  // ---------- 操作 ----------

  /** 直接听画布的 pointerdown：手机上点一下就响应，不用等下一帧 */
  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.phase !== 'play') return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.handleTap(event.clientX - rect.left, event.clientY - rect.top);
  };

  private handleTap(px: number, py: number): void {
    const { layout } = this;
    const gx = (px - layout.x) / layout.cell;
    const gy = (py - layout.y) / layout.cell;
    const piece = pieceAt(this.board, gx, gy, 0.75);
    if (!piece) return;
    // 手指点下去时也会被当成「悬停」，压一下提示音，别和点错的 blocked 撞在一起
    this.bumpCooldown = Math.max(this.bumpCooldown, 0.3);

    if (!isRemovable(this.board, piece)) {
      // 同一支已经标过「卡住」的不再扣心，避免连点把心点光
      const alreadyBlocked = piece.blocked;
      piece.blocked = true;
      if (!alreadyBlocked) {
        this.hearts = Math.max(0, this.hearts - 1);
        this.combo = 0;
        if (this.hearts <= 0) {
          this.shake = 1;
          this.sfx.play('blocked', 0.9);
          this.dirty = true;
          this.fail();
          return;
        }
      }
      this.shake = 1;
      this.sfx.play('blocked', 0.9);
      this.dirty = true;
      return;
    }

    // 加分数字从箭头头部飘起来
    const head = piece.cells[piece.cells.length - 1];
    const gain = 10 * Math.min(MAX_COMBO, this.combo + 1);
    this.popups.push({
      x: this.layout.x + ((head % this.board.cols) + 0.5) * this.layout.cell,
      y: this.layout.y + (Math.floor(head / this.board.cols) + 0.5) * this.layout.cell,
      text: this.combo >= 1 ? `+${gain} ×${Math.min(MAX_COMBO, this.combo + 1)}` : `+${gain}`,
      life: 0,
    });
    this.slides.push({ piece, progress: 0, steps: exitSteps(this.board, piece) });
    removePiece(this.board, piece);
    refreshBlocked(this.board);
    this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.score += 10 * this.combo;
    // 连击越高，滑出声越尖、越亮；样本本身三个 take 轮换，不会听着像复读
    this.sfx.play('slide', 0.5 + Math.min(MAX_COMBO, this.combo) * 0.012, 1 + Math.min(MAX_COMBO, this.combo) * 0.02);
    if (this.combo === 5 || this.combo === MAX_COMBO) this.sfx.play('combo', 0.5);
    this.hoverId = null;
    this.dirty = true;
    if (this.board.pieces.length === 0) this.startClearing();
  }

  /** 最后 10 秒每秒滴答一次，越接近 0 越响 */
  private updateTick(): void {
    if (this.timeLeft > TICK_FROM) {
      this.lastTickSecond = -1;
      return;
    }
    const second = Math.ceil(this.timeLeft);
    if (second === this.lastTickSecond) return;
    this.lastTickSecond = second;
    this.sfx.play('tick', 0.4 + (TICK_FROM - second) * 0.03);
  }

  private updateHover(px: number, py: number): void {
    const { layout } = this;
    const gx = (px - layout.x) / layout.cell;
    const gy = (py - layout.y) / layout.cell;
    const piece = pieceAt(this.board, gx, gy, 0.45);
    const nextId = piece ? piece.id : null;
    if (nextId !== this.hoverId) {
      this.hoverId = nextId;
      // 悬停到走不动的箭头：抖一下 + 一记闷响当作提示，盘面上不再画红圈
      if (piece && !isRemovable(this.board, piece)) {
        this.hoverShake = 1;
        if (this.bumpCooldown <= 0) {
          this.bumpCooldown = 0.18;
          this.sfx.play('bump', 0.34);
        }
      }
      this.dirty = true;
    }
  }

  private updateSlides(dt: number): void {
    if (this.popups.length > 0) {
      for (const popup of this.popups) popup.life += dt / 0.75;
      this.popups = this.popups.filter((popup) => popup.life < 1);
      this.dirty = true;
    }
    if (this.slides.length === 0) return;
    const alive: Slide[] = [];
    for (const slide of this.slides) {
      slide.progress += dt / SLIDE_TIME;
      if (slide.progress < 1) alive.push(slide);
    }
    this.slides = alive;
    this.dirty = true;
  }

  // ---------- 渲染与 HUD ----------

  private resize(): void {
    const { size } = this.ctx;
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    this.renderer2d.resize(width, height, window.devicePixelRatio || 1);

    this.texture.dispose();
    this.texture = new THREE.CanvasTexture(this.renderer2d.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material.map = this.texture;
    this.material.needsUpdate = true;

    this.camera.left = -width / 2;
    this.camera.right = width / 2;
    this.camera.top = height / 2;
    this.camera.bottom = -height / 2;
    this.camera.updateProjectionMatrix();
    this.mesh.scale.set(width, height, 1);

    this.layout = computeLayout(width, height, this.board.cols, this.board.rows);
    this.dirty = true;
    this.paint();
  }

  private needsRedraw(): boolean {
    return (
      this.dirty ||
      this.slides.length > 0 ||
      this.popups.length > 0 ||
      this.shake > 0 ||
      this.hoverShake > 0 ||
      this.phase === 'clearing'
    );
  }

  private paint(): void {
    const { size } = this.ctx;
    this.layout = computeLayout(size.width, size.height, this.board.cols, this.board.rows);
    const slides: SlideView[] = this.slides.map((slide) => ({
      piece: slide.piece,
      progress: slide.progress,
      steps: slide.steps,
    }));
    this.renderer2d.draw({
      board: this.board,
      layout: this.layout,
      width: size.width,
      height: size.height,
      hoverId: this.hoverId,
      hoverShake: this.hoverShake,
      slides,
      shake: this.shake,
      banner: this.banner,
      popups: this.popups as Popup[],
      time: 0,
    });
    this.texture.needsUpdate = true;
    this.dirty = false;
  }

  private syncHud(): void {
    if (this.level !== this.lastShownLevel) {
      this.lastShownLevel = this.level;
      this.levelStat.set(String(this.level));
    }
    const seconds = Math.ceil(this.timeLeft);
    if (seconds !== this.lastShownTime) {
      this.lastShownTime = seconds;
      const minutes = Math.floor(seconds / 60);
      const rest = seconds % 60;
      this.timeStat.set(`${minutes}:${String(rest).padStart(2, '0')}`);
      this.timeStat.root.classList.toggle('is-low', seconds <= 15);
    }
    if (this.hearts !== this.lastShownHearts) {
      this.lastShownHearts = this.hearts;
      this.heartNodes.forEach((node, index) => node.classList.toggle('is-off', index >= this.hearts));
    }
    this.ctx.setScore(this.score);
  }
}
