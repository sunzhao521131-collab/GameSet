import * as THREE from 'three';
import { createStat } from '@/Overlay';
import type { GameContext, GameModule } from '@/mountGame';
import {
  generateBoard,
  exitSteps,
  isRemovable,
  pieceAt,
  timeLimitFor,
  removePiece,
  type Board,
  type Piece,
} from './board';
import { BoardRenderer, EXIT_OVER, computeLayout, type Layout, type SlideView } from './render';
import { Sfx } from './Sfx';

/** 每关的爱心上限；点错一次扣一颗 */
const MAX_HEARTS = 5;
/**
 * 滑出速度：**屏幕上的像素速度恒定**，每支箭头按自己的格数 / 格子大小算时长：
 * `duration = (steps + EXIT_OVER) × (格子像素 / SLIDE_PX_PER_SECOND)`。
 *
 * 决定「顺不顺」的不是总时长，是**单帧位移**（60 fps 下 = 像素速度 / 60）：
 * 位移太大就会一格一格地跳，还会在余光里甩出一串频闪残影（stroboscopic ghosting）。
 * 原版（Amaze Go）固定 8 ms 一个 tick、3 tick 走一格 = 每格 24 ms，但格子只有 14–25 px，
 * 60 fps 下单帧约 10–17 px；我们格子最大 50 px，若按每格 45 ms 算单帧 18.5 px、
 * 3440 宽屏未封顶时更是 36 px，所以看起来比原版卡、有幻影。
 * 改成按像素速度走：720 px/s → 60 fps 单帧 12 px，和原版同量级、不再随视口变大而变跳；
 * 格子 50 px 时每格 69 ms，24 px 时每格 33 ms。
 */
const SLIDE_PX_PER_SECOND = 720;
/** 过关横幅停留时长（秒） */
const CLEAR_TIME = 0.95;
/** 点错抖动衰减时长（秒） */
const SHAKE_TIME = 0.26;
/**
 * 点错时整支闪红的时长（秒）。原版就是「红一下马上回去」，松手就要看清是点了谁：
 * 太短（<0.12）会像显示器坏了的一帧，太长就变成「标记」，反而比灰箭头更吵。
 * 前 40% 保持全红，之后褪回本色（`flash` 乘 1.7 再 clamp，见 `paint`）。
 */
const FLASH_TIME = 0.22;
/** 连击上限，也是每支箭头的最高倍率 */
const MAX_COMBO = 10;
/** 最后这几秒开始每秒滴答一下，提醒时间要没了 */
const TICK_FROM = 10;

interface Slide {
  piece: Piece;
  progress: number;
  steps: number;
  /** 这支自己要走多久（秒）：格数越多越长，速度恒定 */
  duration: number;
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
  private readonly sfx = new Sfx();

  private readonly levelStat = createStat('关卡');
  /**
   * 剩余时间：HUD 正中那块大号计时牌（比两侧的关卡、爱心大一档，一眼就能扫到）。
   * 不用 `createStat`，因为它自带小标签 + 28px 数字，撑不出「盘面上方的计时牌」。
   */
  private readonly timerRoot = document.createElement('div');
  private readonly timerValue = document.createElement('span');
  private readonly heartsRoot = document.createElement('div');
  private readonly heartNodes: HTMLElement[] = [];
  /** HUD 左/右两组：HUD 用三列网格居中，计时牌永远在视口正中，两侧内容各自贴着计时牌 */
  private readonly hudLeft = document.createElement('div');
  private readonly hudRight = document.createElement('div');
  /** 跳关按钮：上一关 / 下一关（第 1 关时「上一关」禁用） */
  private readonly prevBtn = createSkipButton('prev', '上一关');
  private readonly nextBtn = createSkipButton('next', '下一关');

  private board: Board = generateBoard(1);
  private layout: Layout = computeLayout(1, 1, 7, 9);
  private slides: Slide[] = [];
  /**
   * 最近一次点错的那支箭头 id，**只用来管扣心**（同一支连着点只扣一颗），
   * 盘面上不再有任何持久标记：点了走不动的箭头只闪一下鲜红就恢复本色（见 `flashId`）。
   * 点到能走的箭头时清空，之后点回原来那支走不动的箭头会重新扣心。
   */
  private wrongId: number | null = null;
  /** 正在闪红的那支箭头 id 与强度；`flash` 由 1 衰减到 0，归零就清 id */
  private flashId: number | null = null;
  private flash = 0;
  private phase: 'play' | 'clearing' | 'ending' = 'play';

  private level = 1;
  private score = 0;
  private combo = 0;
  private hearts = MAX_HEARTS;
  private timeLeft = 0;
  private clearTimer = 0;
  private shake = 0;
  private banner: { title: string; sub: string; alpha: number } | null = null;
  /** 指针当前压着的箭头 id：只用来判断「刚移到一支走不动的箭头上」，盘面上不做任何高亮、不抖 */
  private hoverId: number | null = null;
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
    ctx.renderer.setClearColor(0x0b1020, 1);

    // 盘面直接画在叠于 WebGL 画布之上的 2D canvas 上：每帧贴图上传（CanvasTexture）
    // 会卡住合成器（实测滑动期间掉到 30 fps 左右），浏览器原生 2D canvas 则直接增量合成。
    // 背景单独一层（只画一次），盘面层只覆盖棋盘那一块；两层都不接指针（pointer-events: none），
    // 点击和悬停仍落在下面的游戏画布上。
    const background = this.renderer2d.backgroundCanvas;
    background.className = 'ao-bg';
    background.setAttribute('aria-hidden', 'true');
    const stage = this.renderer2d.canvas;
    stage.className = 'ao-stage';
    stage.setAttribute('aria-hidden', 'true');
    const parent = ctx.canvas.parentElement;
    if (parent) {
      parent.insertBefore(background, ctx.canvas.nextSibling);
      parent.insertBefore(stage, background.nextSibling);
    }

    this.heartsRoot.className = 'ao-hearts';
    for (let index = 0; index < MAX_HEARTS; index++) {
      const heart = document.createElement('span');
      heart.className = 'ao-heart';
      heart.textContent = '♥';
      this.heartsRoot.append(heart);
      this.heartNodes.push(heart);
    }

    // 大号计时牌：只放数字，标签靠位置和字号自己说明；role=timer 让读屏知道这是倒计时
    this.timerRoot.className = 'ao-timer';
    this.timerRoot.setAttribute('role', 'timer');
    this.timerRoot.setAttribute('aria-label', '剩余时间');
    this.timerValue.className = 'ao-timer-value';
    this.timerValue.textContent = '0:00';
    this.timerRoot.append(this.timerValue);

    this.hudLeft.className = 'ao-hud-left';
    this.hudRight.className = 'ao-hud-right';
    this.hudLeft.append(this.levelStat.root, this.prevBtn);
    this.hudRight.append(this.nextBtn, this.heartsRoot);
    this.prevBtn.addEventListener('click', () => this.skipLevel(-1));
    this.nextBtn.addEventListener('click', () => this.skipLevel(1));
    ctx.hud.append(this.hudLeft, this.timerRoot, this.hudRight);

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
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt / FLASH_TIME);
      if (this.flash === 0) this.flashId = null;
    }
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.syncHud();
    if (this.needsRedraw()) this.paint();
  }

  dispose(): void {
    this.ctx.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer2d.removeDom();
    this.sfx.dispose();
    this.hudLeft.remove();
    this.timerRoot.remove();
    this.hudRight.remove();
  }

  // ---------- 关卡 ----------

  private applyLevel(level: number, resetHearts: boolean): void {
    this.level = level;
    this.prevBtn.disabled = level <= 1;
    this.board = generateBoard(level);
    this.timeLeft = timeLimitFor(this.board);
    if (resetHearts) this.hearts = MAX_HEARTS;
    this.slides = [];
    this.wrongId = null;
    this.flashId = null;
    this.flash = 0;
    this.hoverId = null;
    this.banner = null;
    this.shake = 0;
    this.clearTimer = 0;
    this.lastShownLevel = -1;
    this.lastShownTime = -1;
    this.lastShownHearts = -1;
    this.lastTickSecond = -1;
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

  /** 手动跳关：重置换关时的计时、爱心和连击，分数继续累计；跳过不拿过关奖励 */
  private skipLevel(delta: number): void {
    if (this.phase === 'ending') return;
    const target = this.level + delta;
    if (target < 1) return;
    this.phase = 'play';
    this.combo = 0;
    // 用同一记短促的菜单选择音，切关有反馈又不像过关
    this.sfx.play('start', 0.4);
    this.applyLevel(target, true);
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
      // 走不动：整支闪一下鲜红再褪回本色（不留标记）；同一支连着点只扣一颗心
      const alreadyWrong = this.wrongId === piece.id;
      this.wrongId = piece.id;
      this.flashId = piece.id;
      this.flash = 1;
      if (!alreadyWrong) {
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

    // 点到一支能走的箭头：重置「同一支不重复扣心」的标记（万一它自己正在闪红，也顺手掐掉）
    this.wrongId = null;
    if (this.flashId === piece.id) {
      this.flashId = null;
      this.flash = 0;
    }
    const steps = exitSteps(this.board, piece);
    // 时长按时长算，不按固定 250 ms：所有箭头同一个速度，长短只影响走多久
    const cellTime = this.layout.cell / SLIDE_PX_PER_SECOND;
    this.slides.push({ piece, progress: 0, steps, duration: (steps + EXIT_OVER) * cellTime });
    removePiece(this.board, piece);
    this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.score += 10 * this.combo;
    // 连击越高，滑出声越尖、越亮；样本本身三个 take 轮换，不会听着像复读
    this.sfx.play('slide', 0.5 + Math.min(MAX_COMBO, this.combo) * 0.012, 1 + Math.min(MAX_COMBO, this.combo) * 0.02);
    if (this.combo === 5 || this.combo === MAX_COMBO) this.sfx.play('combo', 0.5);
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

  /**
   * 最后 10 秒每秒弹一下：数字从 1.28 倍缩回原大小。
   * 只用 transform（不触发重排），和那一记滴答声同步，余光也能感知到时间在掉。
   */
  private pulseTimer(): void {
    if (typeof this.timerValue.animate !== 'function') return;
    this.timerValue.animate([{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], {
      duration: 280,
      easing: 'cubic-bezier(0.22, 0.7, 0.3, 1)',
    });
  }

  /**
   * 悬停只做一件事：移到一支走不动的箭头上时给一记闷响（有冷却）。
   * 盘面不改一个像素——不加白色描边、不抖，箭头就老老实实待在自己那几格里。
   */
  private updateHover(px: number, py: number): void {
    const { layout } = this;
    const gx = (px - layout.x) / layout.cell;
    const gy = (py - layout.y) / layout.cell;
    const piece = pieceAt(this.board, gx, gy, 0.45);
    const nextId = piece ? piece.id : null;
    if (nextId === this.hoverId) return;
    this.hoverId = nextId;
    if (piece && !isRemovable(this.board, piece) && this.bumpCooldown <= 0) {
      this.bumpCooldown = 0.18;
      this.sfx.play('bump', 0.34);
    }
  }

  private updateSlides(dt: number): void {
    if (this.slides.length === 0) return;
    const alive: Slide[] = [];
    for (const slide of this.slides) {
      slide.progress += dt / slide.duration;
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
    this.layout = computeLayout(width, height, this.board.cols, this.board.rows);
    this.dirty = true;
    this.paint();
  }

  private needsRedraw(): boolean {
    return (
      this.dirty ||
      this.slides.length > 0 ||
      this.shake > 0 ||
      this.flash > 0 ||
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
      slides,
      // 闪红前 40% 保持全红（1.7 倍速衰减 + clamp），之后才褪回本色：一按就红、松眼就淡
      flashId: this.flashId,
      flash: Math.min(1, this.flash * 1.7),
      shake: this.shake,
      banner: this.banner,
      time: 0,
    });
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
      this.timerValue.textContent = `${minutes}:${String(rest).padStart(2, '0')}`;
      // 15 秒起转红（提醒），10 秒起进「危急」：更亮的红 + 每秒弹一下，配合滴答声
      const low = seconds <= 15;
      const critical = seconds <= TICK_FROM;
      this.timerRoot.classList.toggle('is-low', low && !critical);
      this.timerRoot.classList.toggle('is-critical', critical);
      if (critical) this.pulseTimer();
    }
    if (this.hearts !== this.lastShownHearts) {
      this.lastShownHearts = this.hearts;
      this.heartNodes.forEach((node, index) => node.classList.toggle('is-off', index >= this.hearts));
    }
    this.ctx.setScore(this.score);
  }
}

/** 跳关按钮：44×44 触控目标，窄屏只留箭头图标，宽屏显示文字 */
function createSkipButton(kind: 'prev' | 'next', label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `ao-skip ao-skip-${kind}`;
  button.title = label;
  button.setAttribute('aria-label', label);
  const chevron = kind === 'prev' ? 'M14.5 6.5 8.5 12l6 5.5' : 'M9.5 6.5 15.5 12l-6 5.5';
  button.innerHTML = `<svg class="ao-skip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${chevron}"/></svg><span class="ao-skip-label">${label}</span>`;
  return button;
}
