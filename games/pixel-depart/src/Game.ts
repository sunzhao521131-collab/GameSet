import { Sfx } from '../Sfx';
import {
  CHAPTER_INFO, CLEAR_COST, CLEAR_K, ITEM_MAX, MAX_UNDO, REFRESH_COST, SKIN_PRICES, TOTAL_LEVELS,
  SaveStore, activeSessionFor, canUpgradeAnything, chapterStats,
  isBonusUnlockedForLevel, maxUnlockedLevel, nextPlayLevel, remainingUndo, settleWin, shopHasNew,
  stageForLevel, starsFor, totalStars, upgradeClearCost, upgradeRefreshCost,
} from './core/progress';
import {
  LEVELS, chapterPictureIds, firstLevelForPicture, getLevel, getPicture, pictureCells, validateLevel,
} from './core/levels';
import {
  applySnapshot, bestSlotFor, carSegment, clearColor, countPersons, createRun, frontSize, isColumnFront,
  placeCar, previewClearOutcome, queueColumns, refreshQueue, selectableIndices, slotUnlocked, snapshotOf,
} from './core/rules';
import { COLOR_IDS, COLOR_SPECS } from './core/types';
import type {
  ActiveCar, ActiveSession, CarDef, CellPoint, ColorId, GameEvent, LevelDef, RunSnapshot, RunState, SaveData,
} from './core/types';
import { drawCar, drawPicture, drawSilhouette, paintCarCanvas, drawWalker } from './render/atlas';
import type { CarDrawSpec } from './render/atlas';
import { drawBoard } from './render/board';
import type { Rect } from './render/board';
import { Stage } from './render/stage';
import { ParticleSystem, emit } from './render/vfx';
import { icon, starRow } from './ui/icons';
import { COLOR_CN, GAME_TAGLINE, GAME_TITLE, T } from './ui/strings';
import type { ThemeId } from './ui/strings';

type Screen = 'title' | 'map' | 'gallery' | 'garage' | 'shop' | 'play';

type Modal =
  | { kind: 'pause' }
  | { kind: 'fail' }
  | { kind: 'win'; stars: 1 | 2 | 3; lines: { key: string; label: string; coins: number }[]; totalCoins: number; elapsedSec: number; moves: number; props: number; undo: number; levelId: number; newGallery: string | null; newGalleryAll: boolean; bonusNow: boolean }
  | { kind: 'upgrade' }
  | { kind: 'clear'; color: ColorId | null }
  | { kind: 'acquire'; item: 'clear' | 'refresh' }
  | { kind: 'queue' }
  | { kind: 'settings'; from: 'pause' | 'title' | 'play' | null }
  | { kind: 'confirm'; text: string; confirmLabel: string; action: 'restart' | 'resetSave'; back: Modal | null; danger?: boolean }
  | { kind: 'galleryZoom'; pictureId: string };

interface Layout {
  board: Rect;
  cell: number;
  slots: Rect[];
  /** 棋盘下方的入口标签条：top 为视口 y，h 为胶囊高度，strip 为底板向下多留出的高度 */
  gate: { top: number; h: number; strip: number };
}

/** 棋盘底部入口标签：与格宽同比例缩放（14–19px），贴在最底行下方、底板加长出来的条带里 */
const GATE_GAP = 2;
const GATE_FOOT = 2;
/** 胶囊相对入口列左右各缩进 1px（相邻入口之间留 2px 缝）、边框 2px（与 style.css 的 .pd-gate 一致） */
const GATE_INSET = 1;
const GATE_BORDER = 2;
function gatePillHeight(cell: number): number {
  return Math.max(14, Math.min(19, Math.round(cell)));
}

interface WalkerAnim {
  path: CellPoint[];
  start: number;
  dur: number;
  travel: number;
  hopDur: number;
  color: ColorId;
  slotId: string;
  seed: number;
}

interface DriveRoute {
  pts: { x: number; y: number }[];
  cum: number[];
  total: number;
}

interface FlyerAnim {
  spec: CarDrawSpec;
  from: Rect;
  to: Rect;
  start: number;
  dur: number;
  mode: 'enter' | 'exit';
  /** 入位行驶路线（视口坐标采样折线，带圆角转弯） */
  route?: DriveRoute;
  /** 驶出时倒车退到的横向车道 y（视口坐标） */
  laneY?: number;
  /** 驶出方向：-1 向左，1 向右 */
  dir?: -1 | 1;
}

interface StickerAnim {
  text: string;
  x: number;
  y: number;
  start: number;
}

interface AnimState {
  kind: 'resolve' | 'clear' | 'refresh';
  t: number;
  end: number;
  steps: { t: number; fn: () => void }[];
  nextStep: number;
  board: (ColorId | null)[][];
  active: ActiveCar[];
  queue: CarDef[];
  walkers: WalkerAnim[];
  flyers: FlyerAnim[];
  stickers: StickerAnim[];
  /** resolve 动画里正在入位的那辆车开往的车位（动画早期它还没进 active，靠它占住视觉车位） */
  enterSlotId: string | null;
}


const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function backOut(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function rectCenter(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 五次平滑（起步/刹车都柔和） */
function smoothStep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** 把折线航点做圆角转弯后采样成折线路径（按弧长参数化） */
function buildDriveRoute(waypoints: { x: number; y: number }[], corner = 26): DriveRoute {
  const raw: { x: number; y: number }[] = [];
  const push = (pt: { x: number; y: number }): void => {
    const last = raw[raw.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.4) raw.push(pt);
  };
  push(waypoints[0]);
  for (let i = 1; i < waypoints.length - 1; i += 1) {
    const prev = waypoints[i - 1];
    const c = waypoints[i];
    const next = waypoints[i + 1];
    const lenIn = Math.hypot(c.x - prev.x, c.y - prev.y);
    const lenOut = Math.hypot(next.x - c.x, next.y - c.y);
    if (lenIn < 1 || lenOut < 1) {
      push(c);
      continue;
    }
    const r = Math.min(corner, lenIn * 0.45, lenOut * 0.45);
    const din = { x: (c.x - prev.x) / lenIn, y: (c.y - prev.y) / lenIn };
    const dout = { x: (next.x - c.x) / lenOut, y: (next.y - c.y) / lenOut };
    const pIn = { x: c.x - din.x * r, y: c.y - din.y * r };
    const pOut = { x: c.x + dout.x * r, y: c.y + dout.y * r };
    push(pIn);
    const steps = 10;
    for (let k = 1; k <= steps; k += 1) {
      const t = k / steps;
      const mt = 1 - t;
      raw.push({
        x: mt * mt * pIn.x + 2 * mt * t * c.x + t * t * pOut.x,
        y: mt * mt * pIn.y + 2 * mt * t * c.y + t * t * pOut.y,
      });
    }
  }
  push(waypoints[waypoints.length - 1]);
  const cum: number[] = [0];
  for (let i = 1; i < raw.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  }
  return { pts: raw, cum, total: cum[cum.length - 1] || 1 };
}

function routePointAt(route: DriveRoute, d: number): { x: number; y: number } {
  const dist = clamp(d, 0, route.total);
  let i = 1;
  while (i < route.pts.length - 1 && route.cum[i] < dist) i += 1;
  const p0 = route.pts[i - 1];
  const p1 = route.pts[i];
  const segLen = Math.max(0.0001, route.cum[i] - route.cum[i - 1]);
  const f = clamp((dist - route.cum[i - 1]) / segLen, 0, 1);
  return { x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f };
}

/** 取路线 u∈[0,1] 处的位置与车头朝向（车头默认朝上 = 0） */
function sampleDriveRoute(route: DriveRoute, u: number): { x: number; y: number; angle: number } {
  const d = clamp(u, 0, 1) * route.total;
  const pos = routePointAt(route, d);
  const a = routePointAt(route, clamp(d - 6, 0, route.total));
  const b = routePointAt(route, clamp(d + 6, 0, route.total));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const angle = Math.hypot(dx, dy) > 0.001 ? Math.atan2(dy, dx) + Math.PI / 2 : 0;
  return { x: pos.x, y: pos.y, angle };
}

function deepCopyActive(list: ActiveCar[]): ActiveCar[] {
  return list.map((c) => ({ ...c, segments: c.segments.map((s) => ({ ...s })) }));
}

export class Game {
  private readonly app: HTMLElement;
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly fxCanvas: HTMLCanvasElement;
  private readonly fx: CanvasRenderingContext2D | null;
  private readonly fxTopCanvas: HTMLCanvasElement;
  private readonly fxTop: CanvasRenderingContext2D | null;
  private readonly ui: HTMLElement;
  private readonly screenHost: HTMLElement;
  private readonly modalHost: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly stage: Stage;
  private readonly sfx = new Sfx();
  private readonly particles = new ParticleSystem();
  private readonly store = new SaveStore();
  private readonly timers = new Set<number>();

  private save: SaveData;
  private screen: Screen = 'title';
  private modal: Modal | null = null;
  private paused = false;
  private mapChapter = 1;
  private level: LevelDef | null = null;
  private run: RunState | null = null;
  private session: ActiveSession | null = null;
  private undoSnapshot: RunSnapshot | null = null;
  private anim: AnimState | null = null;
  private bonusAtStart = false;
  private elapsed = 0;
  private tutorialDismissed = false;
  private tutorialVisible = false;
  private ended = false;
  private layout: Layout | null = null;
  private modalPreviewHighlight: Set<string> | null = null;
  private playDirty = true;
  private fxW = 1;
  private fxH = 1;
  private fxDpr = 1;
  private raf = 0;
  private lastTs = 0;
  private clock = 0;
  private disposed = false;
  private toastTimer = 0;
  private unlockBound = false;

  constructor(app: HTMLElement) {
    this.app = app;
    app.classList.add('pd-app');
    app.innerHTML = '';

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.className = 'pd-bg';
    this.bgCanvas.setAttribute('aria-hidden', 'true');
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'pd-fx';
    this.fxCanvas.setAttribute('aria-hidden', 'true');
    this.fxTopCanvas = document.createElement('canvas');
    this.fxTopCanvas.className = 'pd-fx pd-fx-top';
    this.fxTopCanvas.setAttribute('aria-hidden', 'true');
    this.ui = document.createElement('div');
    this.ui.className = 'pd-ui';
    this.ui.innerHTML = `
      <div class="pd-screen-host"></div>
      <div class="pd-modal-host"></div>
      <div class="pd-toast" role="status" aria-live="polite"></div>
      <div class="pd-rotate" role="dialog" aria-label="${T.rotateTitle}">
        <span class="pd-rotate-phone" aria-hidden="true"></span>
        <strong>${T.rotateTitle}</strong>
        <span>${T.rotateHint}</span>
      </div>
    `;
    app.append(this.bgCanvas, this.fxCanvas, this.ui, this.fxTopCanvas);
    this.fx = this.fxCanvas.getContext('2d');
    this.fxTop = this.fxTopCanvas.getContext('2d');
    const screenHost = this.ui.querySelector<HTMLElement>('.pd-screen-host');
    const modalHost = this.ui.querySelector<HTMLElement>('.pd-modal-host');
    const toastEl = this.ui.querySelector<HTMLElement>('.pd-toast');
    if (!screenHost || !modalHost || !toastEl) throw new Error('pd ui init failed');
    this.screenHost = screenHost;
    this.modalHost = modalHost;
    this.toastEl = toastEl;

    const loaded = this.store.load();
    this.save = loaded.save;
    if (loaded.resetNotice) this.queueToast(T.saveResetNotice);
    if (this.store.isMemoryOnly) this.queueToast(T.saveMemoryOnly);

    this.stage = new Stage(this.bgCanvas, 'twilight');
    this.mapChapter = Math.min(3, Math.ceil(nextPlayLevel(this.save) / 20));

    // 全局事件
    this.ui.addEventListener('click', this.onUiClick);
    this.ui.addEventListener('pointerdown', this.onUiPointerDown);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointercancel', this.onWindowPointerCancel);
    window.addEventListener('pointerdown', this.onFirstGesture, { capture: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);

    this.resizeFx();
    this.showScreen('title');
    if (!this.stage.ok) this.showWebglFallback();
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  // --------------------------------------------------------------------------
  // 生命周期 / 全局事件
  // --------------------------------------------------------------------------

  private onFirstGesture = (): void => {
    if (this.unlockBound) return;
    this.unlockBound = true;
    this.sfx.unlock();
    this.sfx.setBgmEnabled(this.save.settings.bgm);
    this.sfx.setSfxEnabled(this.save.settings.sfx);
    this.syncBgm();
  };

  private onPageHide = (): void => {
    this.persist();
    this.sfx.suspend();
  };

  private onVisibility = (): void => {
    if (document.hidden) {
      this.sfx.suspend();
      if (this.screen === 'play' && !this.modal && !this.paused) this.openPause();
    } else {
      this.sfx.resume();
      this.lastTs = performance.now();
    }
  };

  private onResize = (): void => {
    this.resizeFx();
    if (this.screen === 'play') {
      this.measureLayout();
      this.playDirty = true;
    }
    this.stage.resize(window.innerWidth, window.innerHeight);
  };

  private resizeFx(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fxW = w;
    this.fxH = h;
    this.fxDpr = dpr;
    this.fxCanvas.width = Math.round(w * dpr);
    this.fxCanvas.height = Math.round(h * dpr);
    this.fxTopCanvas.width = Math.round(w * dpr);
    this.fxTopCanvas.height = Math.round(h * dpr);
    if (this.fx) this.fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.fxTop) this.fxTop.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stage.resize(w, h);
  }

  private setTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.disposed) fn();
    }, ms);
    this.timers.add(id);
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.clearTimers();
    window.clearTimeout(this.toastTimer);
    this.ui.removeEventListener('click', this.onUiClick);
    this.ui.removeEventListener('pointerdown', this.onUiPointerDown);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointercancel', this.onWindowPointerCancel);
    window.removeEventListener('pointerdown', this.onFirstGesture, { capture: true });
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    this.stage.dispose();
    this.sfx.dispose();
    this.app.innerHTML = '';
  }

  // --------------------------------------------------------------------------
  // 持久化 / 主题 / 音效
  // --------------------------------------------------------------------------

  private persist(): void {
    this.store.save(this.save);
  }

  private persistSession(): void {
    if (this.screen === 'play' && this.level && this.session) {
      this.save.activeSession = {
        levelId: this.session.levelId,
        resetUsed: this.session.resetUsed,
        undoUsed: this.session.undoUsed,
        undoCount: this.session.undoCount,
        propsUsed: this.session.propsUsed,
      };
    }
    this.persist();
  }

  private chapterTheme(chapter: number): ThemeId {
    return stageForLevel(chapter) as ThemeId;
  }

  private currentTheme(): ThemeId {
    if (this.screen === 'play' && this.level) return this.chapterTheme(this.level.chapter);
    if (this.screen === 'map') return this.chapterTheme(this.mapChapter);
    return 'twilight';
  }

  private applyTheme(): void {
    const theme = this.currentTheme();
    this.app.dataset.theme = theme;
    this.stage.applyTheme(theme);
  }

  private syncBgm(): void {
    if (this.screen === 'play') {
      if (this.modal && (this.modal.kind === 'pause' || this.modal.kind === 'fail' || this.modal.kind === 'win')) {
        this.sfx.setScene('none');
      } else if (this.paused) {
        this.sfx.setScene('none');
      } else {
        this.sfx.setScene('bgm_play');
      }
    } else {
      this.sfx.setScene('bgm_meta');
    }
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.save.settings.vibrate) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (document.hidden) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // 忽略
    }
  }

  private showToast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-show');
    }, 1800);
  }

  private queueToast(text: string): void {
    this.setTimer(() => this.showToast(text), 120);
  }

  private showWebglFallback(): void {
    const div = document.createElement('div');
    div.className = 'pd-fallback';
    div.innerHTML = `<div class="pd-modal pd-modal--small"><p class="pd-fallback-text">${T.noWebGL}</p></div>`;
    this.modalHost.append(div);
  }

  // --------------------------------------------------------------------------
  // 屏幕切换
  // --------------------------------------------------------------------------

  private showScreen(screen: Screen): void {
    this.screen = screen;
    this.modal = null;
    this.paused = false;
    this.clearVisualAnims();
    this.modalPreviewHighlight = null;
    this.applyTheme();
    if (screen === 'play') {
      this.renderPlayScreen();
    } else {
      this.renderMetaScreen();
    }
    this.syncBgm();
    this.playDirty = true;
    if (this.screen !== 'play' && this.fx) {
      this.fx.clearRect(0, 0, this.fxW, this.fxH);
      this.fxTop?.clearRect(0, 0, this.fxW, this.fxH);
      this.particles.clear();
    }
  }

  private renderMetaScreen(): void {
    let html = '';
    switch (this.screen) {
      case 'title':
        html = this.titleHtml();
        break;
      case 'map':
        html = this.mapHtml();
        break;
      case 'gallery':
        html = this.galleryHtml();
        break;
      case 'garage':
        html = this.garageHtml();
        break;
      case 'shop':
        html = this.shopHtml();
        break;
      default:
        break;
    }
    this.modalHost.innerHTML = '';
    this.screenHost.innerHTML = html;
    this.paintMetaCanvases();
  }

  private renderModal(): void {
    if (!this.modal) {
      this.modalHost.innerHTML = '';
      return;
    }
    this.modalHost.innerHTML = this.modalHtml(this.modal);
    this.paintModalCanvases();
  }

  private coinPill(): string {
    return `<button class="pd-coin-pill" data-action="coin-tip" aria-label="${T.coins} ${this.save.coins}">${icon('coin')}<span class="pd-coin-num">${Math.min(99999, this.save.coins)}</span></button>`;
  }

  // --------------------------------------------------------------------------
  // 标题 / 地图 / 图鉴 / 车库 / 商店
  // --------------------------------------------------------------------------

  private titleHtml(): string {
    const hasProgress = this.save.maxCleared > 0;
    const lv = nextPlayLevel(this.save);
    const cleared = Object.keys(this.save.firstClear).length;
    const stars = totalStars(this.save);
    const pic = getPicture('rocket');
    return `
      <div class="pd-screen pd-title">
        <header class="pd-simple-top">
          <span class="pd-brand">${icon('car')} ${GAME_TITLE}</span>
          <div class="pd-top-right">
            ${this.coinPill()}
            <button class="pd-icon-btn" data-action="settings" data-from="title" aria-label="${T.settings}">${icon('gear')}</button>
          </div>
        </header>
        <main class="pd-title-main">
          <div class="pd-title-art" aria-hidden="true">
            <canvas class="pd-title-canvas" data-title-pic="${pic ? pic.id : 'rocket'}"></canvas>
          </div>
          <h1 class="pd-logo">${GAME_TITLE}</h1>
          <p class="pd-tagline">${GAME_TAGLINE}</p>
          <button class="pd-btn pd-btn--primary pd-btn--hero" data-action="quick-start">${hasProgress ? T.continueLevel(lv) : T.startNew}</button>
          <p class="pd-title-progress">${T.titleProgress(cleared, stars)}</p>
        </main>
        <nav class="pd-tabs" aria-label="功能页签">
          <button class="pd-tab" data-action="nav" data-screen="map">${icon('picture')}<span>${T.tabs.map}</span></button>
          <button class="pd-tab" data-action="nav" data-screen="gallery">${icon('star')}<span>${T.tabs.gallery}</span></button>
          <button class="pd-tab" data-action="nav" data-screen="garage">${icon('car')}<span>${T.tabs.garage}</span></button>
          <button class="pd-tab" data-action="nav" data-screen="shop">${icon('shop')}<span>${T.tabs.shop}</span></button>
        </nav>
      </div>
    `;
  }

  private metaHeader(title: string, backScreen: Screen = 'title'): string {
    return `
      <header class="pd-screen-top">
        <button class="pd-pill-btn" data-action="nav" data-screen="${backScreen}" aria-label="${T.back}">${icon('back')}<span>${T.back}</span></button>
        <h2 class="pd-screen-title">${title}</h2>
        <div class="pd-top-right">
          ${this.coinPill()}
          <button class="pd-icon-btn" data-action="settings" data-from="${this.screen}" aria-label="${T.settings}">${icon('gear')}</button>
        </div>
      </header>
    `;
  }

  private mapHtml(): string {
    const unlockedChapter = Math.min(3, Math.floor((maxUnlockedLevel(this.save) - 1) / 20) + 1);
    const ch = clamp(this.mapChapter, 1, unlockedChapter);
    this.mapChapter = ch;
    const info = CHAPTER_INFO[ch - 1];
    const stats = chapterStats(this.save, ch);
    const levels = LEVELS.filter((l) => l.chapter === ch);
    const nextLv = nextPlayLevel(this.save);
    const tabs = CHAPTER_INFO.map((c) => {
      const locked = c.id > unlockedChapter;
      const st = chapterStats(this.save, c.id);
      return `<button class="pd-chapter-tab${c.id === ch ? ' is-active' : ''}${locked ? ' is-locked' : ''}" data-action="chapter" data-chapter="${c.id}" aria-pressed="${c.id === ch}">
        <span class="pd-chapter-dot" style="background:${c.accent}"></span>
        <span class="pd-chapter-name">${c.name}</span>
        <span class="pd-chapter-sub">${locked ? T.chapterLockedHint(c.id * 20) : `★ ${st.stars}/60`}</span>
      </button>`;
    }).join('');
    const cells = levels.map((lv) => {
      const unlocked = lv.id <= maxUnlockedLevel(this.save);
      const cleared = Boolean(this.save.firstClear[String(lv.id)]);
      const stars = this.save.stars[String(lv.id)] ?? 0;
      const hasBonus = lv.slots.some((s) => s.kind === 'bonus');
      const cls = [
        'pd-level-cell',
        unlocked ? '' : 'is-locked',
        cleared ? 'is-cleared' : '',
        lv.id === nextLv && unlocked && !cleared ? 'is-current' : '',
      ].filter(Boolean).join(' ');
      return `<button class="${cls}" data-action="play-level" data-level="${lv.id}" ${unlocked ? '' : 'disabled'} aria-label="第 ${lv.id} 关 ${lv.name}${cleared ? `，${stars} 星` : '，未通关'}">
        <span class="pd-level-num">${unlocked ? lv.id : icon('lock')}</span>
        <span class="pd-level-stars">${starRow(stars, 3)}</span>
        <span class="pd-level-name">${lv.name}</span>
        ${hasBonus ? `<span class="pd-level-bonus" title="${T.bonusSlotIcon}">${icon('star')}</span>` : ''}
      </button>`;
    }).join('');
    return `
      <div class="pd-screen pd-map">
        ${this.metaHeader(T.mapTitle)}
        <div class="pd-chapter-tabs" role="tablist" aria-label="章节">${tabs}</div>
        <div class="pd-map-summary">
          <span class="pd-map-chapter-name">${T.chapterLabel(ch)} · ${info.name}</span>
          <span class="pd-map-chapter-progress">${T.chapterProgress(stats.cleared, stats.stars)}</span>
        </div>
        <div class="pd-map-grid" role="group" aria-label="${info.name}关卡">${cells}</div>
      </div>
    `;
  }

  private galleryHtml(): string {
    const unlockedCount = Object.keys(this.save.gallery).length;
    const sections = CHAPTER_INFO.map((c) => {
      const ids = chapterPictureIds(c.id);
      const cards = ids.map((id) => {
        const pic = getPicture(id);
        if (!pic) return '';
        const unlocked = Boolean(this.save.gallery[id]);
        const first = firstLevelForPicture(id);
        return `<button class="pd-gal-card${unlocked ? '' : ' is-locked'}" data-action="gallery-zoom" data-picture="${id}" aria-label="${pic.name}${unlocked ? '' : `，${T.galleryUnlockAt(first)}`}">
          <span class="pd-gal-frame"><canvas class="pd-gal-canvas" data-gal-canvas="${id}"></canvas></span>
          <span class="pd-gal-name">${unlocked ? pic.name : T.galleryLocked}</span>
          <span class="pd-gal-sub">${unlocked ? (this.save.gallery[id] || '已点亮') : T.galleryUnlockAt(first)}</span>
        </button>`;
      }).join('');
      return `<section class="pd-gal-section"><h3>第 ${c.id} 章 · ${c.name}</h3><div class="pd-gal-grid">${cards}</div></section>`;
    }).join('');
    return `
      <div class="pd-screen pd-gallery">
        ${this.metaHeader(T.galleryTitle)}
        <p class="pd-gallery-progress">${T.galleryProgress(unlockedCount)}${unlockedCount >= 12 ? ` · ${T.galleryAllDone}` : ''}</p>
        <div class="pd-gallery-body">${sections}</div>
      </div>
    `;
  }

  private garageHtml(): string {
    const skins: { id: 'classic' | 'taxi' | 'ambulance'; name: string; desc: string }[] = [
      { id: 'classic', name: T.skinClassic, desc: '圆润玩具车，保留 8 种功能色车漆' },
      { id: 'taxi', name: T.skinTaxi, desc: `车侧棋盘格腰线 + 奶油高光 · ${SKIN_PRICES.taxi} 金币` },
      { id: 'ambulance', name: T.skinAmbulance, desc: `车头蓝红警灯 + 后窗红十字 · ${T.skinLockedGallery}` },
    ];
    const owned = this.save.skins.owned;
    const equipped = this.save.skins.equipped;
    const cards = skins.map((sk) => {
      const isOwned = owned.includes(sk.id);
      const isUsing = isOwned && equipped === sk.id;
      let label = isUsing ? T.shopUsing : isOwned ? T.shopUse : sk.id === 'taxi' ? `${T.shopBuy} · ${SKIN_PRICES.taxi} 金币` : T.skinLockedGallery;
      let disabled = false;
      if (!isOwned && sk.id === 'taxi' && this.save.coins < SKIN_PRICES.taxi) {
        label = `${T.shopBuy} · ${SKIN_PRICES.taxi} 金币`;
      }
      if (!isOwned && sk.id === 'ambulance') disabled = true;
      return `<div class="pd-garage-card${isUsing ? ' is-using' : ''}${isOwned ? '' : ' is-locked'}">
        <div class="pd-garage-stage"><canvas class="pd-garage-canvas" data-skin-preview="${sk.id}"></canvas></div>
        <div class="pd-garage-info">
          <h3>${sk.name}</h3>
          <p>${sk.desc}</p>
          <button class="pd-btn ${isUsing ? 'pd-btn--ghost' : 'pd-btn--primary'} pd-btn--small" data-action="skin-use" data-skin="${sk.id}" ${isUsing || disabled ? 'disabled' : ''}>${label}</button>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="pd-screen pd-garage">
        ${this.metaHeader(T.garageTitle)}
        <p class="pd-shop-tip">${T.shopTip}</p>
        <div class="pd-garage-body">${cards}</div>
      </div>
    `;
  }

  private shopHtml(): string {
    const s = this.save;
    const clearFull = s.items.clear >= ITEM_MAX;
    const canBuyClear = !clearFull && s.coins >= CLEAR_COST;
    const refreshFull = s.items.refresh >= ITEM_MAX;
    const canBuyRefresh = !refreshFull && s.coins >= REFRESH_COST;
    const ownsTaxi = s.skins.owned.includes('taxi');
    const canBuyTaxi = !ownsTaxi && s.coins >= SKIN_PRICES.taxi;
    const clearLabel = clearFull ? T.shopMaxed : s.coins < CLEAR_COST ? T.shopNoCoins : `${T.shopBuy} · ${CLEAR_COST} 金币`;
    const refreshLabel = refreshFull ? T.shopMaxed : s.coins < REFRESH_COST ? T.shopNoCoins : `${T.shopBuy} · ${REFRESH_COST} 金币`;
    const allPics = Object.keys(s.gallery).length;
    const ambUnlocked = s.skins.owned.includes('ambulance');
    return `
      <div class="pd-screen pd-shop">
        ${this.metaHeader(T.shopTitle)}
        <p class="pd-shop-tip">${T.shopTip}</p>
        <div class="pd-shop-body">
          <div class="pd-shop-row">
            <span class="pd-shop-ico">${icon('clear')}</span>
            <div class="pd-shop-info"><h3>${T.itemClear} ×1</h3><p>清除同色小人（最多 ${CLEAR_K[s.upgrades.clear]} 人）· 库存 ${s.items.clear}/${ITEM_MAX}</p></div>
            <button class="pd-btn pd-btn--primary pd-btn--small" data-action="buy-item" data-item="clear" ${canBuyClear ? '' : 'disabled'}>${clearLabel}</button>
          </div>
          <div class="pd-shop-row">
            <span class="pd-shop-ico">${icon('refresh')}</span>
            <div class="pd-shop-info"><h3>${T.itemRefresh} ×1</h3><p>重排剩余车队（${s.upgrades.refresh === 1 ? '随机' : s.upgrades.refresh === 2 ? '单保底' : '双保底'}）· 库存 ${s.items.refresh}/${ITEM_MAX}</p></div>
            <button class="pd-btn pd-btn--primary pd-btn--small" data-action="buy-item" data-item="refresh" ${canBuyRefresh ? '' : 'disabled'}>${refreshLabel}</button>
          </div>
          <div class="pd-shop-row">
            <span class="pd-shop-ico">${icon('car')}</span>
            <div class="pd-shop-info"><h3>${T.skinTaxi}</h3><p>纯外观皮肤 · ${ownsTaxi ? T.shopOwned : `图鉴已点亮 ${allPics}/12 · 集齐 12 幅解锁${T.skinAmbulance}`}</p></div>
            <button class="pd-btn pd-btn--primary pd-btn--small" data-action="buy-item" data-item="taxi" ${canBuyTaxi ? '' : 'disabled'}>${ownsTaxi ? T.shopOwned : s.coins < SKIN_PRICES.taxi ? T.shopNoCoins : `${T.shopBuy} · ${SKIN_PRICES.taxi} 金币`}</button>
          </div>
          ${ambUnlocked ? '' : `<p class="pd-shop-note">${icon('info')} ${T.skinLockedGallery}（${allPics}/12）</p>`}
        </div>
      </div>
    `;
  }

  private paintMetaCanvases(): void {
    this.screenHost.querySelectorAll<HTMLCanvasElement>('canvas[data-title-pic]').forEach((cv) => {
      const pic = getPicture(cv.dataset.titlePic ?? '');
      const r = cv.getBoundingClientRect();
      const w = r.width || 180;
      const h = r.height || 196;
      if (pic) drawPicture(cv, pictureCells(pic), w, h, { colorBlind: this.save.settings.colorBlind });
    });
    this.screenHost.querySelectorAll<HTMLCanvasElement>('canvas[data-gal-canvas]').forEach((cv) => {
      const id = cv.dataset.galCanvas ?? '';
      const pic = getPicture(id);
      if (!pic) return;
      const r = cv.getBoundingClientRect();
      const w = r.width || 120;
      const h = r.height || 130;
      const board = pictureCells(pic);
      if (this.save.gallery[id]) drawPicture(cv, board, w, h, { colorBlind: this.save.settings.colorBlind });
      else drawSilhouette(cv, board, w, h);
    });
    this.screenHost.querySelectorAll<HTMLCanvasElement>('canvas[data-skin-preview]').forEach((cv) => {
      const skin = (cv.dataset.skinPreview ?? 'classic') as 'classic' | 'taxi' | 'ambulance';
      const r = cv.getBoundingClientRect();
      const w = r.width || 170;
      const h = r.height || 150;
      const spec: CarDrawSpec = {
        kind: 'normal',
        colors: ['cyan'],
        caps: [18],
        segIndex: 0,
        remaining: 18,
        skin,
        colorBlind: this.save.settings.colorBlind,
      };
      paintCarCanvas(cv, w, h, spec, this.fxDpr);
    });
  }

  // --------------------------------------------------------------------------
  // 关卡开始 / 重开
  // --------------------------------------------------------------------------

  private startLevel(levelId: number): void {
    const level = getLevel(levelId);
    if (!level || validateLevel(level)) {
      this.showToast(T.levelLoadError);
      this.showScreen('title');
      return;
    }
    this.level = level;
    this.screen = 'play';
    this.modal = null;
    this.paused = false;
    this.clearVisualAnims();
    this.ended = false;
    this.tutorialDismissed = false;
    this.tutorialVisible = false;
    this.elapsed = 0;
    this.undoSnapshot = null;
    this.recentSlots = [];
    this.modalPreviewHighlight = null;
    this.playDirty = true;
    this.particles.clear();

    // 会话标记（跨刷新持久化）
    const sess = activeSessionFor(this.save, levelId);
    this.session = { levelId, resetUsed: sess.resetUsed, undoUsed: sess.undoUsed, undoCount: sess.undoCount, propsUsed: sess.propsUsed };
    this.save.activeSession = { ...this.session! };
    this.persist();

    // 奖励车位按章节星数决定（本局中途不改变）
    this.bonusAtStart = isBonusUnlockedForLevel(this.save, level);

    // 新概念教学关赠送（第 5/6 关，仅一次）
    this.grantTutorialGift(levelId);

    this.run = createRun(level, this.bonusAtStart);
    this.applyTheme();
    this.renderPlayScreen();
    this.measureLayout();
    this.updatePlayDom();
    this.renderModal();
    this.syncBgm();
    this.maybeShowTutorial(levelId);
    this.playDirty = true;
  }

  private createInitialRun(level: LevelDef): RunState {
    return createRun(level, this.bonusAtStart);
  }

  private grantTutorialGift(levelId: number): void {
    if (levelId !== 5 && levelId !== 6) return;
    const key = `tutorGift${levelId}`;
    const got = this.save.flags.milestones[key] ?? [];
    if (got.includes('done')) return;
    this.save.flags.milestones[key] = [...got, 'done'];
    if (levelId === 5) {
      this.save.items.clear = Math.min(ITEM_MAX, this.save.items.clear + 1);
      this.queueToast(T.toastTutorialGift(T.itemClear));
      this.sfx.play('gallery_unlock');
    } else {
      this.save.items.refresh = Math.min(ITEM_MAX, this.save.items.refresh + 1);
      this.queueToast(T.toastTutorialGift(T.itemRefresh));
      this.sfx.play('gallery_unlock');
    }
    this.persist();
  }

  private maybeShowTutorial(levelId: number): void {
    if (levelId > 10) return;
    const key = `l${levelId}`;
    if (this.save.tutorial.seen.includes(key)) return;
    this.save.tutorial.seen.push(key);
    this.persist();
    this.tutorialVisible = true;
    this.renderTutorialUi();
    this.sfx.play('tutorial_pop');
  }

  private renderTutorialUi(): void {
    const play = this.screenHost.querySelector<HTMLElement>('.pd-play');
    if (!play || !this.level) return;
    play.querySelector('.pd-tutorial')?.remove();
    const text = T.tutorial[this.level.id];
    if (!text || this.tutorialDismissed || !this.tutorialVisible) return;
    const div = document.createElement('div');
    div.className = 'pd-tutorial';
    div.setAttribute('role', 'dialog');
    div.setAttribute('aria-label', '新手引导');
    div.innerHTML = `<span class="pd-tutorial-text">${text}</span><button class="pd-btn pd-btn--primary pd-btn--small" data-action="tut-ok">${T.tutorialNext}</button>`;
    play.append(div);
  }

  // --------------------------------------------------------------------------
  // 关卡界面 DOM
  // --------------------------------------------------------------------------

  private renderPlayScreen(): void {
    this.modalHost.innerHTML = '';
    this.screenHost.innerHTML = `
      <div class="pd-screen pd-play" data-orient="portrait">
        <header class="pd-topbar">
          <button class="pd-icon-btn" data-action="settings" data-from="play" aria-label="${T.settings}">${icon('gear')}</button>
          <div class="pd-level-badge" data-el="badge">${T.levelBadge(this.level ? this.level.id : 1)}</div>
          <div class="pd-top-right">
            ${this.coinPill()}
            <button class="pd-icon-btn" data-action="pause" aria-label="${T.pause}">${icon('pause')}</button>
          </div>
        </header>
        <div class="pd-board-wrap"><div class="pd-gates" role="group" aria-label="${T.gatesLabel}"></div></div>
        <div class="pd-slots" role="group" aria-label="车位"></div>
        <div class="pd-ctrl-row">
          <button class="pd-pill pd-speed" data-action="speed" aria-pressed="false">
            ${icon('bolt')}<span class="pd-speed-text">${T.speedLabel}</span><span class="pd-speed-state">${T.speedOff}</span><i class="pd-switch" aria-hidden="true"></i>
          </button>
          <button class="pd-pill pd-queue-pill" data-action="queue"></button>
        </div>
        <div class="pd-queue-panel">
          <div class="pd-front" role="group" aria-label="${T.queuePanelLabel}"></div>
        </div>
        <div class="pd-bottombar" role="group" aria-label="功能">
          <button class="pd-bar-btn" data-action="upgrade">${icon('upgrade')}<span>${T.btnUpgrade}</span><i class="pd-badge" data-badge="upgrade"></i></button>
          <button class="pd-bar-btn" data-action="clear">${icon('clear')}<span>${T.btnClear}</span><i class="pd-badge" data-badge="clear"></i></button>
          <button class="pd-bar-btn" data-action="refresh">${icon('refresh')}<span>${T.btnRefresh}</span><i class="pd-badge" data-badge="refresh"></i></button>
          <button class="pd-bar-btn" data-action="shop">${icon('shop')}<span>${T.btnShop}</span><i class="pd-badge" data-badge="shop"></i></button>
        </div>
        <div class="pd-ended-bar" hidden></div>
        <div class="pd-tutorial" hidden></div>
      </div>
    `;
    this.renderTutorialUi();
  }

  private playEl(): HTMLElement | null {
    return this.screenHost.querySelector<HTMLElement>('.pd-play');
  }

  private updatePlayDom(promoteQueue = false): void {
    if (this.screen !== 'play' || !this.level || !this.run) return;
    const play = this.playEl();
    if (!play) return;
    const badge = play.querySelector<HTMLElement>('[data-el="badge"]');
    if (badge) badge.textContent = T.levelBadge(this.level.id);
    this.renderSlots();
    this.renderQueue(promoteQueue);
    this.renderHudBits();
    // 车位 DOM 刚重建：同步一次几何，拖拽落点判定与棋盘绘制都以它为唯一来源
    this.measureLayout();
    this.renderTutorialUi();
  }

  private visualActive(): ActiveCar[] {
    const out: ActiveCar[] = [];
    if (this.anim) out.push(...this.anim.active);
    for (const bg of this.bgAnims) out.push(...bg.active);
    return this.anim || this.bgAnims.length ? out : (this.run?.active ?? []);
  }

  private visualQueue(): CarDef[] {
    return this.anim ? this.anim.queue : (this.run?.queue ?? []);
  }

  private renderSlots(): void {
    if (!this.level || !this.run) return;
    const slotsEl = this.screenHost.querySelector<HTMLElement>('.pd-slots');
    if (!slotsEl) return;
    const active = this.visualActive();
    const incoming = this.incomingSlotIds();
    const bonusStars = chapterStats(this.save, this.level.chapter).stars;
    let html = '';
    this.level.slots.forEach((slot, i) => {
      const unlocked = slotUnlocked(slot, this.run!.bonusUnlocked);
      // 车位编号与棋盘底部同号入口标签一一对应
      const numBadge = `<span class="pd-slot-num" aria-hidden="true">${i + 1}</span>`;
      if (!unlocked) {
        html += `<div class="pd-slot pd-slot--locked" role="img" aria-label="${T.slotLocked(bonusStars)}">
          ${numBadge}
          ${icon('lock')}
          <span class="pd-slot-lock-text">${T.slotLockedShort}</span>
          <span class="pd-slot-lock-sub">${T.slotLockedSub(bonusStars)}</span>
        </div>`;
        return;
      }
      const ac = active.find((c) => c.slotId === slot.id);
      if (ac) {
        const seg = ac.segments[ac.segIndex] ?? ac.segments[0];
        const label = T.slotOccupied(i + 1, COLOR_CN[seg.color] ?? '', ac.remaining);
        html += `<div class="pd-slot pd-slot--occupied" role="img" aria-label="${label}" style="--car-color:${COLOR_SPECS[seg.color].main}">
          ${numBadge}
          <canvas class="pd-slot-canvas" data-slot-canvas="${i}"></canvas>
        </div>`;
      } else {
        const inc = incoming.has(slot.id) ? ' pd-slot--incoming' : '';
        html += `<div class="pd-slot pd-slot--empty${inc}" role="img" aria-label="${T.slotEmpty(i + 1)}">
          ${numBadge}
        </div>`;
      }
    });
    slotsEl.innerHTML = html;
    // 画车位内的车
    slotsEl.querySelectorAll<HTMLCanvasElement>('canvas[data-slot-canvas]').forEach((cv) => {
      const idx = Number(cv.dataset.slotCanvas);
      const slot = this.level!.slots[idx];
      const ac = active.find((c) => c.slotId === slot.id);
      if (!ac) return;
      const r = cv.getBoundingClientRect();
      paintCarCanvas(cv, r.width || 46, r.height || 44, this.carSpecFromActive(ac), this.fxDpr);
    });
    this.renderGates();
  }

  /**
   * 棋盘底部入口标签：每个已解锁车位在它绑定的底行列下方画一枚带编号的胶囊，
   * 编号与车位卡片左上角同号徽章对应；空位为中性色，车辆驶入中为白底脉冲，
   * 未满在停（等客）时换成车身色并亮起脉冲环——让“这辆车只接从自己入口走得到的同色小人”一眼可见。
   */
  private renderGates(): void {
    const host = this.screenHost.querySelector<HTMLElement>('.pd-gates');
    const wrap = this.screenHost.querySelector<HTMLElement>('.pd-board-wrap');
    if (!host || !wrap || !this.level || !this.run || !this.layout) return;
    const level = this.level;
    const { board, cell, gate } = this.layout;
    const wr = wrap.getBoundingClientRect();
    const active = this.visualActive();
    const incoming = this.incomingSlotIds();
    host.classList.toggle('is-reduced', this.save.settings.reduceMotion);
    const top = gate.top - wr.top;
    let html = '';
    level.slots.forEach((slot, i) => {
      if (!slotUnlocked(slot, this.run!.bonusUnlocked)) return;
      const cols = slot.gate.filter((c) => c >= 0 && c < level.grid.w);
      if (!cols.length) return;
      const minC = Math.min(...cols);
      const maxC = Math.max(...cols);
      const left = board.x - wr.left + minC * cell + GATE_INSET;
      const width = Math.max(cell - 2, (maxC - minC + 1) * cell - GATE_INSET * 2);
      const ac = active.find((c) => c.slotId === slot.id);
      let state: 'empty' | 'waiting' | 'incoming' = 'empty';
      let color = '';
      let label = T.gateLabel(i + 1, cols);
      if (ac) {
        const seg = ac.segments[ac.segIndex] ?? ac.segments[0];
        state = 'waiting';
        color = COLOR_SPECS[seg.color]?.main ?? '#fffdf7';
        label = T.gateWaiting(i + 1, COLOR_CN[seg.color] ?? '', ac.remaining);
      } else if (incoming.has(slot.id)) {
        state = 'incoming';
        label = T.gateIncoming(i + 1);
      }
      // 胶囊的绝对定位以 padding box 为基准：扣掉左侧缩进与边框宽，让引脚正对入口列中心
      const pins = cols
        .map((c) => `<i class="pd-gate-pin" style="left:${((c - minC + 0.5) * cell - GATE_INSET - GATE_BORDER).toFixed(1)}px"></i>`)
        .join('');
      const style = `left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${width.toFixed(1)}px;height:${gate.h}px${color ? `;--gate-color:${color}` : ''}`;
      html += `<div class="pd-gate pd-gate--${state}" role="img" aria-label="${label}" data-gate-slot="${slot.id}" data-gate-index="${i + 1}" data-gate-state="${state}" style="${style}"><span class="pd-gate-num">${i + 1}</span>${pins}</div>`;
    });
    host.innerHTML = html;
  }

  /** 车队分列（固定车道）：每辆车按开局分配的车道归列，同列可混色；某列车全部驶离后保留空列占位，其余列不移位 */
  private renderQueue(promote = false): void {
    if (!this.level || !this.run) return;
    const frontEl = this.screenHost.querySelector<HTMLElement>('.pd-front');
    if (!frontEl) return;
    // 放车后本列候车升到列首：先记下旧位置，重绘后把新列首从旧位置平滑驶入首部（FLIP）
    const prevRects = new Map<string, Rect>();
    if (promote) {
      frontEl.querySelectorAll<HTMLElement>('.pd-card[data-car-id]').forEach((el) => {
        const id = el.dataset.carId;
        if (!id) return;
        const r = el.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) prevRects.set(id, { x: r.left, y: r.top, w: r.width, h: r.height });
      });
    }
    const queue = this.visualQueue();
    const active = this.anim !== null || this.bgAnims.length > 0;
    const resolving = this.anim ? this.anim.kind === 'resolve' : this.bgAnims.length > 0;
    const canPreview = this.run.phase === 'idle' && (!active || resolving);
    const canTap = this.run.phase === 'idle' && (!active || resolving);
    // 画面上还停着前一辆的车位：只作为预览/点击的硬排除，避免“最优解被占着就整次点击无效”
    const busy = canPreview && active ? this.visualBusySlots() : undefined;
    const avoid = canTap && active ? new Set<string>([...this.visualBusySlots(), ...this.recentSlots]) : undefined;
    const cols = queueColumns(queue, frontSize(this.level));
    if (!cols.length || !queue.length) {
      frontEl.innerHTML = `<span class="pd-preview-empty">${T.queueDrawerEmpty}</span>`;
    } else {
      frontEl.innerHTML = cols.map((indices, colIdx) => {
        if (!indices.length) {
          return `<section class="pd-col pd-col--empty" data-col="${colIdx}" aria-hidden="true">
          <header class="pd-col-head"><span class="pd-col-name">第${colIdx + 1}列</span></header>
          <div class="pd-col-cars"></div>
        </section>`;
        }
        const cars = indices.map((index, row) => {
          const car = queue[index];
          const spec = this.carSpecFromDef(car);
          const seg = carSegment(car, 0);
          const colorCn = COLOR_CN[seg.color] ?? '';
          const tint = `--car-main:${COLOR_SPECS[seg.color]?.main ?? '#fffdf7'}`;
          if (row === 0) {
            const target = canPreview ? bestSlotFor(this.run!, this.level!, index, avoid, busy) : null;
            const badge = target && !this.save.settings.expert
              ? `<span class="pd-pick-badge${target.ownPickups === 0 ? ' is-zero' : ''}">${target.ownPickups === 0 ? T.previewBlocked : T.previewPickups(target.ownPickups)}</span>`
              : '';
            return `<button class="pd-card pd-card--col pd-card--front" data-car-id="${car.id}" data-front-index="${index}" style="${tint}" aria-label="第 ${colIdx + 1} 列最前：${colorCn}色车，剩余 ${seg.cap}，点击自动入位"${canTap ? '' : ' disabled'}>${badge}<canvas class="pd-card-canvas" data-front-canvas="${index}" data-car-kind="${spec.kind}"></canvas></button>`;
          }
          return `<div class="pd-card pd-card--col pd-card--wait" data-car-id="${car.id}" style="${tint}" aria-hidden="true"><canvas class="pd-card-canvas" data-front-canvas="${index}"></canvas></div>`;
        }).join('');
        return `<section class="pd-col" data-col="${colIdx}" aria-label="第 ${colIdx + 1} 列，共 ${indices.length} 辆">
          <header class="pd-col-head"><span class="pd-col-name">第${colIdx + 1}列</span><em class="pd-col-count">×${indices.length}</em></header>
          <div class="pd-col-cars">${cars}</div>
        </section>`;
      }).join('');
    }
    frontEl.querySelectorAll<HTMLCanvasElement>('canvas[data-front-canvas]').forEach((cv) => {
      const i = Number(cv.dataset.frontCanvas);
      const car = queue[i];
      if (!car) return;
      const r = cv.getBoundingClientRect();
      // 前方卡片尚未布局时（width=0）跳过，下次重绘会补画
      if (r.width < 2 || r.height < 2) return;
      paintCarCanvas(cv, r.width, r.height, this.carSpecFromDef(car), this.fxDpr);
    });
    if (promote && prevRects.size && !this.save.settings.reduceMotion) {
      const factor = this.speedFactor();
      const dur = Math.max(150, 320 * factor);
      // 稍等前一辆驶离列首卡、离开车队面板后再让候车驶入首部，避免两辆车叠在一起
      const delay = Math.max(0, 170 * factor);
      frontEl.querySelectorAll<HTMLElement>('.pd-card[data-car-id]').forEach((el) => {
        const id = el.dataset.carId;
        const old = id ? prevRects.get(id) : undefined;
        if (!old) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const dx = old.x - r.left;
        const dy = old.y - r.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        // 本列候车整体向上滑入列首：新列首从候车位驶入首部，其余候车跟着前移
        const end = el.classList.contains('pd-card--wait') ? 'scale(0.93)' : 'translateY(0) scale(1)';
        const anim = el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: end },
          ],
          { duration: dur, delay, easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)', fill: 'both' },
        );
        anim.onfinish = () => anim.cancel();
        // 新列首还在驶入途中时，它的布局框已在首部但视觉上还在下方；
        // 在首部盖一层透明点击区，玩家立刻再点首部也能点中这辆正在驶入的车。
        if (el.classList.contains('pd-card--front') && el.dataset.frontIndex !== undefined) {
          const colCars = el.closest<HTMLElement>('.pd-col-cars');
          if (colCars) {
            const hit = document.createElement('button');
            hit.type = 'button';
            hit.className = 'pd-head-hit';
            hit.tabIndex = -1;
            hit.setAttribute('aria-hidden', 'true');
            hit.dataset.frontIndex = el.dataset.frontIndex;
            hit.style.height = `${el.offsetHeight}px`;
            const removeHit = (): void => hit.remove();
            anim.onfinish = () => {
              anim.cancel();
              removeHit();
            };
            colCars.append(hit);
          }
        }
      });
    }
    const pill = this.screenHost.querySelector<HTMLElement>('.pd-queue-pill');
    if (pill) pill.textContent = T.queuePill(queue.length);
  }

  private renderHudBits(): void {
    if (!this.level || !this.run) return;
    const speed = this.screenHost.querySelector<HTMLElement>('.pd-speed');
    if (speed) {
      const on = this.save.settings.speedX2;
      speed.classList.toggle('is-on', on);
      speed.setAttribute('aria-pressed', String(on));
      const st = speed.querySelector<HTMLElement>('.pd-speed-state');
      if (st) st.textContent = on ? T.speedOn : T.speedOff;
    }
    const coin = this.screenHost.querySelector<HTMLElement>('.pd-coin-num');
    if (coin) coin.textContent = String(Math.min(99999, this.save.coins));
    const setBadge = (name: string, mode: 'none' | 'plus' | 'count' | 'dot', text = ''): void => {
      const el = this.screenHost.querySelector<HTMLElement>(`[data-badge="${name}"]`);
      if (!el) return;
      el.className = 'pd-badge' + (mode === 'none' ? '' : ` pd-badge--${mode}`);
      el.textContent = text;
      el.hidden = mode === 'none';
    };
    setBadge('upgrade', canUpgradeAnything(this.save) ? 'plus' : 'none', '+');
    if (this.save.items.clear > 0) setBadge('clear', 'count', `×${this.save.items.clear}`);
    else setBadge('clear', 'plus', '+');
    if (this.save.items.refresh > 0) setBadge('refresh', 'count', `×${this.save.items.refresh}`);
    else setBadge('refresh', 'plus', '+');
    setBadge('shop', shopHasNew(this.save) ? 'dot' : 'none');
    // 已通关留看条
    const play = this.playEl();
    const endedBar = play?.querySelector<HTMLElement>('.pd-ended-bar');
    if (play && endedBar) {
      play.classList.toggle('is-ended', this.ended);
      endedBar.hidden = !this.ended;
      if (this.ended) {
        const isLast = this.level.id >= TOTAL_LEVELS;
        endedBar.innerHTML = `<span class="pd-ended-text">${T.clearedNote}</span>
          <button class="pd-btn pd-btn--secondary pd-btn--small" data-action="look-again-next">${isLast ? T.backToList : T.nextLevel}</button>
          <button class="pd-btn pd-btn--ghost pd-btn--small" data-action="leave">${T.backToList}</button>`;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 布局测量 / 交互判定
  // --------------------------------------------------------------------------

  private measureLayout(): void {
    if (this.screen !== 'play' || !this.level) return;
    const wrap = this.screenHost.querySelector<HTMLElement>('.pd-board-wrap');
    if (!wrap) return;
    const lv = this.level;
    const wr = wrap.getBoundingClientRect();
    const pad = 4;
    const availW = Math.max(40, wr.width - pad * 2);
    const availHAll = Math.max(40, wr.height - pad * 2);
    // 棋盘下方要留出入口标签条：先按未扣条带的格子估一版胶囊高度，扣掉后重算格子，
    // 若最终格子变小使胶囊变矮，再按更矮的条带重算一次（只会让格子更大或不变）
    const fitCell = (strip: number): number =>
      Math.max(6, Math.floor(Math.min(availW / lv.grid.w, Math.max(40, availHAll - strip) / lv.grid.h) * 2) / 2);
    let strip = GATE_GAP + gatePillHeight(fitCell(0)) + GATE_FOOT;
    let cell = fitCell(strip);
    const stripFit = GATE_GAP + gatePillHeight(cell) + GATE_FOOT;
    if (stripFit < strip) {
      strip = stripFit;
      cell = fitCell(strip);
    }
    const bw = cell * lv.grid.w;
    const bh = cell * lv.grid.h;
    const board: Rect = {
      x: wr.left + (wr.width - bw) / 2,
      y: wr.top + (wr.height - (bh + strip)) / 2,
      w: bw,
      h: bh,
    };
    const gate = { top: board.y + bh + GATE_GAP, h: Math.min(gatePillHeight(cell), strip - GATE_GAP - GATE_FOOT), strip };
    const slotRects: Rect[] = [];
    this.screenHost.querySelectorAll<HTMLElement>('.pd-slot').forEach((el) => {
      const r = el.getBoundingClientRect();
      slotRects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    });
    this.layout = { board, cell, slots: slotRects, gate };
    this.renderGates();
  }

  private canInteract(): boolean {
    if (this.screen !== 'play' || !this.run || !this.level) return false;
    if (this.modal || this.paused || this.anim || this.bgAnims.length > 0 || this.ended) return false;
    return this.run.phase === 'idle';
  }

  private speedFactor(): number {
    return this.save.settings.speedX2 ? 0.5 : 1;
  }

  // --------------------------------------------------------------------------
  // 车辆外观 spec
  // --------------------------------------------------------------------------

  private carSpecFromDef(car: CarDef, remainingOverride?: number, segIndexOverride?: 0 | 1): CarDrawSpec {
    const skin = (['classic', 'taxi', 'ambulance'] as const).includes(this.save.skins.equipped as 'classic')
      ? (this.save.skins.equipped as 'classic' | 'taxi' | 'ambulance')
      : 'classic';
    if (car.kind === 'double' && car.segments) {
      const segIndex = segIndexOverride ?? 0;
      const seg = car.segments[segIndex];
      const remaining = remainingOverride ?? seg.cap;
      return {
        kind: 'double',
        colors: [car.segments[0].color, car.segments[1].color],
        caps: [car.segments[0].cap, car.segments[1].cap],
        segIndex,
        remaining,
        skin,
        colorBlind: this.save.settings.colorBlind,
      };
    }
    return {
      kind: car.kind,
      colors: [car.color ?? 'ink'],
      caps: [car.cap ?? 0],
      segIndex: 0,
      remaining: remainingOverride ?? car.cap ?? 0,
      skin,
      colorBlind: this.save.settings.colorBlind,
    };
  }

  private carSpecFromActive(ac: ActiveCar): CarDrawSpec {
    const skin = (['classic', 'taxi', 'ambulance'] as const).includes(this.save.skins.equipped as 'classic')
      ? (this.save.skins.equipped as 'classic' | 'taxi' | 'ambulance')
      : 'classic';
    if (ac.kind === 'double' && ac.segments.length === 2) {
      return {
        kind: 'double',
        colors: [ac.segments[0].color, ac.segments[1].color],
        caps: [ac.segments[0].cap, ac.segments[1].cap],
        segIndex: ac.segIndex === 1 ? 1 : 0,
        remaining: ac.remaining,
        skin,
        colorBlind: this.save.settings.colorBlind,
      };
    }
    const seg = ac.segments[ac.segIndex] ?? ac.segments[0];
    return {
      kind: ac.kind,
      colors: [seg?.color ?? 'ink'],
      caps: [seg?.cap ?? 0],
      segIndex: 0,
      remaining: ac.remaining,
      skin,
      colorBlind: this.save.settings.colorBlind,
    };
  }

  // --------------------------------------------------------------------------
  // 点车自动入位（每列车色首辆点击后自动选最合适的空车位）
  // --------------------------------------------------------------------------

  private onCardTap(frontIndex: number): void {
    if (this.screen !== 'play' || !this.level || !this.run) return;
    if (this.paused || this.modal || this.ended) return;
    let avoid: ReadonlySet<string> | undefined;
    const busy = this.visualBusySlots();
    if (this.anim) {
      // 入位动画期间允许连续点击：当前动画不停，转入后台继续把接人/离场演完，
      // 下一辆立刻出发去别的空车位，不会把上一辆提前“变没”或让它没接完人就飞走。
      if (this.anim.kind !== 'resolve') return;
      avoid = new Set<string>([...busy, ...this.recentSlots]);
    } else if (this.bgAnims.length > 0) {
      // 仍有后台动画在播：继续本轮连点，避开画面里占着的车位
      avoid = new Set<string>([...busy, ...this.recentSlots]);
    } else {
      // 上一辆自然播完，重新开始一轮连点
      this.recentSlots = [];
    }
    if (this.run.phase !== 'idle') return;
    if (!isColumnFront(this.run.queue, frontIndex, frontSize(this.level))) {
      this.sfx.play('car_invalid');
      return;
    }
    const target = bestSlotFor(this.run, this.level, frontIndex, avoid, busy);
    if (!target) {
      this.sfx.play('car_invalid');
      return;
    }
    // 画面上所有可用车位都还停着前一辆（逻辑已满员离场、但动画还在收尾）：
    // 不往有车的车位里塞第二辆，等前一辆演完驶出再接受下一次点击。
    if (busy.has(target.slotId)) {
      this.sfx.play('car_invalid');
      return;
    }
    if (this.anim) {
      this.detachAnimToBackground();
      if (this.screen !== 'play' || this.paused || this.modal || this.ended || !this.level || !this.run) return;
    }
    const slotIndex = this.level.slots.findIndex((s) => s.id === target.slotId);
    if (slotIndex < 0) return;
    const cardEl =
      this.screenHost.querySelector<HTMLElement>(`.pd-card[data-front-index="${frontIndex}"] .pd-card-canvas`) ??
      this.screenHost.querySelector<HTMLElement>(`.pd-card[data-front-index="${frontIndex}"]`);
    const r = cardEl?.getBoundingClientRect();
    const sourceRect: Rect | null = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
    this.applyPlace(frontIndex, slotIndex, sourceRect);
  }

  /** 本轮连点刚用过的车位（最新在前），用于平手时轮流选不同空车位 */
  private recentSlots: string[] = [];

  /** 被连续点击打断、转入后台继续播放的上一个动画（车照常接完人再离场） */
  private bgAnims: AnimState[] = [];

  private keepRecentSlot(slotId: string): void {
    const total = this.level?.slots.length ?? 4;
    const keep = Math.max(1, total - 1);
    this.recentSlots = [slotId, ...this.recentSlots.filter((s) => s !== slotId)].slice(0, keep);
  }

  /** 把当前主动画挪到后台继续播放；棋盘数组与新动画共享，画面不会瞬移 */
  private detachAnimToBackground(): void {
    const anim = this.anim;
    if (!anim) return;
    this.anim = null;
    this.bgAnims.push(anim);
  }

  /** 当前画面共享的棋盘（所有在播动画共用同一份，避免两辆车各看各的） */
  private visualBoard(): (ColorId | null)[][] | null {
    if (this.anim) return this.anim.board;
    if (this.bgAnims.length) return this.bgAnims[0].board;
    return null;
  }

  /** 清空所有在播动画（换关/重开/撤销/离场时） */
  private clearVisualAnims(): void {
    this.anim = null;
    this.bgAnims = [];
  }

  /** 画面里正占着的车位：已入位正在接人的车 + 还在飞往车位途中的车（含后台动画） */
  private visualBusySlots(): Set<string> {
    const busy = new Set<string>();
    const anims = this.anim ? [this.anim, ...this.bgAnims] : this.bgAnims;
    for (const anim of anims) {
      for (const ac of anim.active) busy.add(ac.slotId);
      if (anim.enterSlotId) busy.add(anim.enterSlotId);
    }
    return busy;
  }

  /** 正在驶入（还没停稳）的车位：用于车位脉冲高亮，给玩家车辆去向的预期 */
  private incomingSlotIds(): Set<string> {
    const out = new Set<string>();
    const anims = this.anim ? [this.anim, ...this.bgAnims] : this.bgAnims;
    for (const anim of anims) if (anim.enterSlotId) out.add(anim.enterSlotId);
    return out;
  }

  /** 车位区与车队面板之间的横向车道中心线（视口 y）：车辆倒车出库/驶入都走这条道 */
  private driveLaneY(slotRect: Rect): number {
    const slots = this.layout?.slots ?? [];
    const slotBottom = slots.length ? Math.max(...slots.map((r) => r.y + r.h)) : slotRect.y + slotRect.h;
    const panel = this.screenHost.querySelector<HTMLElement>('.pd-queue-panel');
    const panelTop = panel ? panel.getBoundingClientRect().top : slotBottom + 92;
    const gap = panelTop - slotBottom;
    if (gap > 24) return Math.round(slotBottom + clamp(gap * 0.42, 26, 56));
    return Math.round(slotBottom + 30);
  }

  // --------------------------------------------------------------------------
  // 放车 / 消除 / 刷新 动作与动画时间线
  // --------------------------------------------------------------------------

  private applyPlace(frontIndex: number, slotIndex: number, sourceRect: Rect | null): void {
    // 连点期间后台动画仍在播，但新一辆车允许立即入位（不走 canInteract 的整体锁定）
    if (this.screen !== 'play' || !this.level || !this.run) return;
    if (this.modal || this.paused || this.ended) return;
    const slot = this.level.slots[slotIndex];
    if (!slot) return;
    this.measureLayout();
    const pre = this.run;
    const snap = snapshotOf(pre);
    const res = placeCar(pre, this.level, frontIndex, slot.id);
    if (!res.ok) {
      this.sfx.play('car_invalid');
      return;
    }
    const next = res.run;
    next.resetUsed = pre.resetUsed;
    next.undoUsed = pre.undoUsed;
    next.undoCount = pre.undoCount;
    next.clearUsed = pre.clearUsed;
    next.refreshUsed = pre.refreshUsed;
    this.undoSnapshot = snap;
    this.run = next;
    this.keepRecentSlot(slot.id);
    this.playEl()?.classList.add('is-busy');
    this.startResolveAnim(pre, res.events, slot.id, sourceRect, frontIndex);
    this.updatePlayDom(true);
    this.playDirty = true;
  }

  private slotCarRect(slotIndex: number): Rect {
    const r = this.layout?.slots[slotIndex] ?? { x: 0, y: 0, w: 48, h: 48 };
    // 与 .pd-slot 2.5px 边框内的 canvas 实际区域对齐（56→51、58→53），入场落点与车位画布无缝衔接
    return { x: r.x + r.w * 0.045, y: r.y + r.h * 0.045, w: r.w * 0.91, h: r.h * 0.91 };
  }

  private makeActive(car: CarDef, slotId: string): ActiveCar {
    const segments = car.kind === 'double' && car.segments ? car.segments.map((s) => ({ ...s })) : [{ color: car.color ?? 'ink', cap: car.cap ?? 0 }];
    return { carId: car.id, slotId, kind: car.kind, segments, segIndex: 0, remaining: segments[0].cap };
  }

  private newAnim(kind: AnimState['kind'], pre: RunState): AnimState {
    return {
      kind,
      t: 0,
      end: 0,
      steps: [],
      nextStep: 0,
      board: pre.board.map((r) => r.slice()),
      active: deepCopyActive(pre.active),
      queue: pre.queue.map((c) => ({ ...c })),
      walkers: [],
      flyers: [],
      stickers: [],
      enterSlotId: null,
    };
  }

  /** 处理稳定事件（pick / segment / full），返回最新 cursor；调用前 cursor 为当前时间 */
  private scheduleStabilize(anim: AnimState, events: GameEvent[], cursorIn: number, factor: number, emitEvents: boolean): number {
    let cursor = cursorIn;
    const carBusy = new Map<string, number>();
    const interval = Math.max(0.04, 0.09 * factor);
    const exitDur = Math.max(0.34, 0.66 * factor);
    const cell = this.layout?.cell ?? 16;
    const boardRect = this.layout?.board ?? { x: 0, y: 0, w: 320, h: 320 };
    const hop = Math.max(0.1, 0.2 * factor);
    for (const ev of events) {
      if (ev.type === 'pick') {
        const start = cursor;
        const steps = Math.max(0, ev.path.length - 1);
        const travel = (steps / 5) * factor;
        const dur = Math.max(0.12, travel + hop);
        anim.walkers.push({
          path: ev.path,
          start,
          dur,
          travel,
          hopDur: hop,
          color: ev.color,
          slotId: ev.slotId,
          seed: Math.random() * Math.PI * 2,
        });
        carBusy.set(ev.carId, Math.max(carBusy.get(ev.carId) ?? 0, start + dur));
        anim.end = Math.max(anim.end, start + dur);
        const evCopy = ev;
        // 出发时：棋盘上的小人起身，从格子里消失；车上数字等到真正走到车位门口再减
        anim.steps.push({
          t: start,
          fn: () => {
            const pmx = boardRect.x + (evCopy.x + 0.5) * cell;
            const pmy = boardRect.y + (evCopy.y + 0.5) * cell;
            if (anim.board[evCopy.y] && anim.board[evCopy.y][evCopy.x] === evCopy.color) anim.board[evCopy.y][evCopy.x] = null;
            if (emitEvents) {
              emit.wake(this.particles, pmx, pmy, cell, evCopy.color);
              this.sfx.play('board_tick');
            }
          },
        });
        // 到达车位：真正“上车”后再扣 1 个剩余座位，保证数字和已接纳乘客数一致
        anim.steps.push({
          t: start + dur - 0.001,
          fn: () => {
            const car = anim.active.find((c) => c.carId === evCopy.carId);
            if (car) car.remaining = Math.max(0, car.remaining - 1);
            this.renderSlots();
          },
        });
        cursor = start + interval;
      } else if (ev.type === 'segment') {
        // 双段车换色/换容量要等上一段乘客全部走到车上
        const t = Math.max(cursor, carBusy.get(ev.carId) ?? 0) + 0.02;
        const evCopy = ev;
        anim.steps.push({
          t,
          fn: () => {
            const car = anim.active.find((c) => c.carId === evCopy.carId);
            if (car) {
              car.segIndex = 1;
              car.remaining = car.segments[1]?.cap ?? 0;
            }
            if (emitEvents) this.sfx.play('segment_switch');
            this.renderSlots();
          },
        });
        anim.end = Math.max(anim.end, t);
        cursor = Math.max(cursor, t);
      } else if (ev.type === 'full') {
        const tFull = Math.max(cursor, carBusy.get(ev.carId) ?? 0);
        const evCopy = ev;
        const slotIdx = this.level ? this.level.slots.findIndex((s) => s.id === evCopy.slotId) : -1;
        const slotRect = slotIdx >= 0 ? this.slotCarRect(slotIdx) : { x: boardRect.x, y: boardRect.y, w: cell * 3, h: cell * 3 };
        const center = rectCenter(slotRect);
        anim.steps.push({
          t: tFull,
          fn: () => {
            const idx = anim.active.findIndex((c) => c.carId === evCopy.carId);
            if (idx >= 0) {
              const ac = anim.active[idx];
              const spec = this.carSpecFromActive(ac);
              anim.active.splice(idx, 1);
              const dir: -1 | 1 = slotIdx < Math.floor((this.level?.slots.length ?? 2) / 2) ? -1 : 1;
              const laneY = this.driveLaneY(slotRect);
              const to: Rect = {
                x: dir < 0 ? -slotRect.w * 1.7 : this.fxW + slotRect.w * 0.7,
                y: laneY,
                w: slotRect.w,
                h: slotRect.h,
              };
              anim.flyers.push({ spec, from: slotRect, to, start: tFull, dur: exitDur, mode: 'exit', laneY, dir });
              anim.stickers.push({ text: '满员!', x: center.x, y: slotRect.y - 6, start: tFull });
              if (emitEvents) {
                this.sfx.play('car_full');
                this.vibrate([15, 30, 15]);
                emit.starBurst(this.particles, center.x, center.y - cell, COLOR_SPECS[spec.colors[0]].light, cell, 8);
                emit.exhaust(this.particles, center.x, center.y, dir, cell);
              }
              this.renderSlots();
            }
          },
        });
        anim.end = Math.max(anim.end, tFull + exitDur, tFull + 0.7);
      }
    }
    return cursor;
  }

  private startResolveAnim(pre: RunState, events: GameEvent[], slotId: string, sourceRect: Rect | null, frontIndex: number): void {
    const factor = this.speedFactor();
    const sharedBoard = this.visualBoard();
    const anim = this.newAnim('resolve', pre);
    // 连点期间所有在播动画共用同一块可见棋盘：前一辆还没接走的小人继续留着，新一辆接的人立即消失
    if (sharedBoard && this.bgAnims.length > 0) anim.board = sharedBoard;
    anim.enterSlotId = slotId;
    // 入位：从车队卡片出发，沿车道开到目标车位（比之前的弧线跳入更长、更有行驶感）
    const enterDur = Math.max(0.28, 0.72 * factor);
    const animRef = anim;
    // 先处理 place
    const place = events[0];
    if (place && place.type === 'place') {
      const car = place.car;
      const idx = anim.queue.findIndex((c) => c.id === car.id);
      if (idx >= 0) anim.queue.splice(idx, 1);
      const slotIndex = this.level ? this.level.slots.findIndex((s) => s.id === slotId) : 0;
      const to = this.slotCarRect(Math.max(0, slotIndex));
      const from = sourceRect ? { ...sourceRect } : { ...to };
      const ac = this.makeActive(car, slotId);
      const spec = this.carSpecFromDef(car);
      const fc = rectCenter(from);
      const tc = rectCenter(to);
      const laneY = this.driveLaneY(to);
      const route =
        Math.hypot(tc.x - fc.x, tc.y - fc.y) > 6
          ? buildDriveRoute([fc, { x: fc.x, y: laneY }, { x: tc.x, y: laneY }, tc], 26)
          : undefined;
      anim.flyers.push({ spec, from, to, start: 0, dur: enterDur, mode: 'enter', route });
      anim.end = Math.max(anim.end, enterDur);
      anim.steps.push({
        t: 0,
        fn: () => {
          this.sfx.play('car_select');
        },
      });
      anim.steps.push({
        t: enterDur,
        fn: () => {
          animRef.enterSlotId = null;
          animRef.active.push(ac);
          this.sfx.play('car_enter');
          this.vibrate([10]);
          const c = rectCenter(to);
          emit.dust(this.particles, c.x, c.y + to.h * 0.4, this.layout?.cell ?? 16);
          this.renderSlots();
        },
      });
    } else {
      // 不应发生；保底
      void frontIndex;
    }
    this.scheduleStabilize(anim, events.slice(1), enterDur, factor, true);
    this.sortSteps(anim);
    this.anim = anim;
  }

  private startClearAnim(pre: RunState, events: GameEvent[], color: ColorId): void {
    const factor = this.speedFactor();
    const anim = this.newAnim('clear', pre);
    const cell = this.layout?.cell ?? 16;
    const boardRect = this.layout?.board ?? { x: 0, y: 0, w: 320, h: 320 };
    let cursor = 0;
    let vibrated = false;
    const sweep = Math.max(0.12, 0.45 * factor);
    for (const ev of events) {
      if (ev.type === 'clear') {
        const n = ev.cells.length;
        const wasVib = vibrated;
        anim.steps.push({
          t: 0,
          fn: () => {
            this.sfx.play('clear_sweep');
            if (!wasVib) {
              this.vibrate([12]);
              vibrated = true;
            }
          },
        });
        ev.cells.forEach((c, i) => {
          const at = n <= 1 ? 0 : (sweep * 0.9 * i) / (n - 1);
          const evCell = c;
          anim.steps.push({
            t: at,
            fn: () => {
              if (anim.board[evCell.y] && anim.board[evCell.y][evCell.x] === evCell.color) anim.board[evCell.y][evCell.x] = null;
              emit.crumbs(this.particles, boardRect.x + (evCell.x + 0.5) * cell, boardRect.y + (evCell.y + 0.5) * cell, evCell.color, cell);
            },
          });
        });
        cursor = sweep;
        anim.end = Math.max(anim.end, sweep);
      }
    }
    const rest = events.filter((e) => e.type !== 'clear');
    this.scheduleStabilize(anim, rest, cursor, factor, true);
    void color;
    this.sortSteps(anim);
    this.anim = anim;
  }

  /**
   * 步骤按时间升序稳定排序。stepAnim 用单指针按数组顺序消费步骤，
   * 而乘客的「清格出发」与「到达扣座」是成对入队的：不排序时后一位乘客的清格步骤
   * 会排在前一位乘客的到达步骤之后，被堵到对方走到车位才执行，出现「人已经在走、原方块还留在棋盘上」。
   */
  private sortSteps(anim: AnimState): void {
    anim.steps.sort((a, b) => a.t - b.t);
  }

  private startRefreshAnim(pre: RunState, nextQueue: CarDef[]): void {
    const factor = this.speedFactor();
    const dur = Math.max(0.12, 0.5 * factor);
    const anim = this.newAnim('refresh', pre);
    anim.end = dur;
    anim.steps.push({
      t: 0,
      fn: () => {
        anim.queue = nextQueue.map((c) => ({ ...c }));
        this.screenHost.querySelector('.pd-queue-panel')?.classList.add('is-shuffling');
        this.sfx.play('refresh_shuffle');
        this.renderQueue();
      },
    });
    this.anim = anim;
  }

  private finishAnim(anim: AnimState): void {
    if (this.anim === anim) {
      this.anim = null;
        const play = this.playEl();
      play?.classList.remove('is-busy');
      this.screenHost.querySelector('.pd-queue-panel')?.classList.remove('is-shuffling');
      if (this.bgAnims.length > 0) {
        // 后台还有前一辆车在接人/离场：继续画、继续播，等它收束后再结算
            if (this.screen === 'play' && this.run) {
          this.measureLayout();
          this.updatePlayDom();
          this.playDirty = true;
        }
        return;
      }
    } else {
      const i = this.bgAnims.indexOf(anim);
      if (i < 0) return;
      this.bgAnims.splice(i, 1);
      if (this.anim || this.bgAnims.length > 0) {
        // 主角还在播：后台车退场后刷新车位/画面即可
        if (this.screen === 'play' && this.run) {
          this.renderSlots();
          this.playDirty = true;
        }
        return;
      }
    }
    this.afterAnimsDrained();
  }

  /** 所有动画收束后的收尾：刷新 DOM、重置输入锁定、必要时结算/判负 */
  private afterAnimsDrained(): void {
    const play = this.playEl();
    play?.classList.remove('is-busy');
    this.screenHost.querySelector('.pd-queue-panel')?.classList.remove('is-shuffling');
    if (this.screen !== 'play' || !this.run) return;
    this.measureLayout();
    this.updatePlayDom();
    this.playDirty = true;
    if (!this.level) return;
    if (this.run.phase === 'win') this.handleWin();
    else if (this.run.phase === 'fail') this.handleFail();
  }

  private stepAnim(dt: number): void {
    const primary = this.anim;
    if (primary) {
      primary.t += dt;
      while (primary.nextStep < primary.steps.length && primary.steps[primary.nextStep].t <= primary.t) {
        const step = primary.steps[primary.nextStep];
        primary.nextStep += 1;
        step.fn();
        if (this.anim !== primary) break;
      }
      if (this.anim === primary && primary.t >= primary.end && primary.nextStep >= primary.steps.length) {
        this.finishAnim(primary);
      }
    }
    // 后台动画（被连点打断的前一辆）继续把接人、满员离场演完
    for (const bg of [...this.bgAnims]) {
      if (!this.bgAnims.includes(bg)) continue;
      bg.t += dt;
      while (bg.nextStep < bg.steps.length && bg.steps[bg.nextStep].t <= bg.t) {
        const step = bg.steps[bg.nextStep];
        bg.nextStep += 1;
        step.fn();
      }
      if (bg.t >= bg.end && bg.nextStep >= bg.steps.length) {
        this.finishAnim(bg);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 结算 / 失败 / 回退 / 重开
  // --------------------------------------------------------------------------

  private handleWin(): void {
    if (!this.level || !this.run) return;
    const level = this.level;
    const run = this.run;
    const stars = starsFor({
      resetUsed: run.resetUsed,
      undoUsed: run.undoUsed,
      clearUsed: run.clearUsed,
      refreshUsed: run.refreshUsed,
    });
    const pic = getPicture(level.pictureId);
    const settled = settleWin(this.save, {
      levelId: level.id,
      chapter: level.chapter,
      pictureId: level.pictureId,
      pictureName: pic?.name ?? '',
      stars,
      chapterPictureIds: chapterPictureIds(level.chapter),
    });
    this.save = settled.save;
    this.persist();
    const summary = settled.summary;
    this.ended = false;
    this.paused = false;
    this.modal = {
      kind: 'win',
      stars,
      lines: summary.lines,
      totalCoins: summary.totalCoins,
      elapsedSec: Math.max(0, Math.round(this.elapsed)),
      moves: run.moves,
      props: run.clearUsed + run.refreshUsed,
      undo: run.undoCount,
      levelId: level.id,
      newGallery: summary.newGallery,
      newGalleryAll: summary.newGalleryAll,
      bonusNow: summary.bonusUnlockedNow,
    };
    this.renderModal();
    this.updatePlayDom();
    this.playDirty = true;
    this.sfx.play('win_jingle');
    this.vibrate([12, 40, 12]);
    emit.confetti(this.particles, { x: 0, y: 0, w: this.fxW, h: this.fxH }, 24);
    [0, 140, 280].forEach((delay, i) => {
      this.setTimer(() => this.sfx.play('star', [1, 1.12, 1.26][i]), delay);
    });
    if (summary.bonusUnlockedNow) this.setTimer(() => this.sfx.play('bonus_unlock'), 520);
    else if (summary.newGallery) this.setTimer(() => this.sfx.play('gallery_unlock'), 420);
    this.syncBgm();
  }

  private handleFail(): void {
    if (!this.level || !this.run) return;
    if (this.level.id === 1) {
      // 教学保护：不弹失败面板、不记失败，直接免费重置
      this.showToast(T.tutorialGuard);
      this.doRestartSoft();
      return;
    }
    this.modal = { kind: 'fail' };
    this.renderModal();
    this.syncBgm();
    this.sfx.play('fail_soft');
  }

  private doRestartSoft(): void {
    if (!this.level) return;
    this.undoSnapshot = null;
    this.elapsed = 0;
    this.ended = false;
    const run = this.createInitialRun(this.level);
    run.resetUsed = this.session!.resetUsed;
    run.undoUsed = this.session!.undoUsed;
    run.undoCount = this.session!.undoCount;
    this.run = run;
    this.modal = null;
    this.paused = false;
    this.clearVisualAnims();
    this.renderModal();
    this.measureLayout();
    this.updatePlayDom();
    this.playDirty = true;
    this.syncBgm();
  }

  private requestRestart(): void {
    if (!this.level) return;
    if (this.run && this.run.moves >= 3) {
      const back: Modal | null = this.modal ? (this.modal.kind === 'pause' || this.modal.kind === 'fail' ? this.modal : null) : null;
      this.modal = { kind: 'confirm', text: T.restartConfirm, confirmLabel: T.restart, action: 'restart', back };
      this.renderModal();
      return;
    }
    this.doRestart();
  }

  private doRestart(): void {
    if (!this.level) return;
    this.session!.resetUsed = true;
    this.save.activeSession = { ...this.session! };
    this.persist();
    this.undoSnapshot = null;
    this.elapsed = 0;
    this.ended = false;
    const run = this.createInitialRun(this.level);
    run.resetUsed = true;
    run.undoUsed = this.session!.undoUsed;
    run.undoCount = this.session!.undoCount;
    this.run = run;
    this.modal = null;
    this.paused = false;
    this.clearVisualAnims();
    this.renderModal();
    this.measureLayout();
    this.updatePlayDom();
    this.playDirty = true;
    this.syncBgm();
    this.showToast(T.restartDone);
    this.sfx.play('ui_back');
  }

  private doUndo(): void {
    if (!this.level || !this.run || !this.undoSnapshot) return;
    if (this.session!.undoCount >= MAX_UNDO) return;
    this.session!.undoCount += 1;
    this.session!.undoUsed = true;
    this.session!.resetUsed = this.session!.resetUsed;
    this.save.activeSession = { ...this.session! };
    this.persist();
    const snap = this.undoSnapshot;
    this.undoSnapshot = null;
    const restored = applySnapshot(this.run, snap);
    restored.undoUsed = true;
    restored.undoCount = this.session!.undoCount;
    restored.resetUsed = this.session!.resetUsed;
    this.run = restored;
    this.modal = null;
    this.paused = false;
    this.clearVisualAnims();
    this.ended = false;
    this.renderModal();
    this.measureLayout();
    this.updatePlayDom();
    this.syncBgm();
    this.playDirty = true;
    this.sfx.play('undo');
    this.vibrate([10]);
    this.showToast(T.undoDone);
  }

  private leaveLevel(): void {
    delete this.save.activeSession;
    this.persist();
    this.session = null;
    this.level = null;
    this.run = null;
    this.clearVisualAnims();
    this.undoSnapshot = null;
    this.modal = null;
    this.paused = false;
    this.ended = false;
    this.mapChapter = clamp(this.mapChapter, 1, 3);
    this.showScreen('map');
  }

  // --------------------------------------------------------------------------
  // 道具：消除 / 刷新 / 获取 / 升级
  // --------------------------------------------------------------------------

  private onClearButton(): void {
    if (!this.canInteract()) return;
    if (this.save.items.clear <= 0) {
      this.modal = { kind: 'acquire', item: 'clear' };
      this.renderModal();
      this.sfx.play('ui_tap');
      return;
    }
    if (this.run && countPersons(this.run.board) === 0) {
      this.showToast(T.clearPickerEmpty);
      return;
    }
    this.modal = { kind: 'clear', color: null };
    this.modalPreviewHighlight = null;
    this.measureLayout();
    this.updatePlayDom();
    this.renderModal();
    this.playDirty = true;
    this.sfx.play('ui_tap');
  }

  private clearPreviewCells(color: ColorId, k: number): { x: number; y: number; color: ColorId }[] {
    const out: { x: number; y: number; color: ColorId }[] = [];
    if (!this.run) return out;
    for (let y = this.run.board.length - 1; y >= 0 && out.length < k; y -= 1) {
      for (let x = 0; x < this.run.board[y].length && out.length < k; x += 1) {
        if (this.run.board[y][x] === color) out.push({ x, y, color });
      }
    }
    return out;
  }

  private updateClearPreview(): void {
    if (!this.modal || this.modal.kind !== 'clear' || !this.modal.color || !this.level || !this.run) {
      this.modalPreviewHighlight = null;
      return;
    }
    const k = CLEAR_K[this.save.upgrades.clear];
    const cells = this.clearPreviewCells(this.modal.color, k);
    this.modalPreviewHighlight = new Set(cells.map((c) => `${c.x},${c.y}`));
  }

  private confirmClear(): void {
    if (this.modal?.kind !== 'clear' || !this.modal.color || !this.level || !this.run) return;
    // 调色盘本身是弹窗（this.modal.kind === 'clear'），这里不能走 canInteract()，改为直接校验可操作条件
    if (this.screen !== 'play' || this.paused || this.anim || this.ended || this.run.phase !== 'idle') return;
    const color = this.modal.color;
    const k = CLEAR_K[this.save.upgrades.clear];
    this.save.items.clear = Math.max(0, this.save.items.clear - 1);
    this.session!.propsUsed += 1;
    this.persistSession();
    const pre = this.run;
    const snap = snapshotOf(pre);
    const out = clearColor(pre, this.level, color, k);
    const next = out.run;
    next.resetUsed = pre.resetUsed;
    next.undoUsed = pre.undoUsed;
    next.undoCount = pre.undoCount;
    next.refreshUsed = pre.refreshUsed;
    this.undoSnapshot = snap;
    this.run = next;
    this.modal = null;
    this.modalPreviewHighlight = null;
    this.playEl()?.classList.add('is-busy');
    this.renderModal();
    this.startClearAnim(pre, out.events, color);
    this.updatePlayDom();
    this.playDirty = true;
  }

  private onRefreshButton(): void {
    if (!this.canInteract() || !this.run) return;
    if (this.run.queue.length < 2) {
      this.showToast(T.refreshOnlyOne);
      return;
    }
    if (this.save.items.refresh <= 0) {
      this.modal = { kind: 'acquire', item: 'refresh' };
      this.renderModal();
      this.sfx.play('ui_tap');
      return;
    }
    this.performRefresh();
  }

  private performRefresh(): void {
    if (!this.level || !this.run || this.run.queue.length < 2 || this.save.items.refresh <= 0) return;
    this.save.items.refresh -= 1;
    this.session!.propsUsed += 1;
    this.persistSession();
    const pre = this.run;
    const snap = snapshotOf(pre);
    const lv = this.save.upgrades.refresh;
    const out = refreshQueue(pre, this.level, lv);
    const next = out.run;
    next.resetUsed = pre.resetUsed;
    next.undoUsed = pre.undoUsed;
    next.undoCount = pre.undoCount;
    next.clearUsed = pre.clearUsed;
    this.undoSnapshot = snap;
    this.run = next;
    this.modal = null;
    this.renderModal();
    this.playEl()?.classList.add('is-busy');
    this.startRefreshAnim(pre, next.queue);
    this.updatePlayDom();
    this.playDirty = true;
    this.showToast(T.refreshDone);
  }

  private buyItem(item: 'clear' | 'refresh' | 'taxi', fromAcquire = false): void {
    if (item === 'taxi') {
      if (this.save.skins.owned.includes('taxi') || this.save.coins < SKIN_PRICES.taxi) return;
      this.save.coins -= SKIN_PRICES.taxi;
      this.save.skins.owned.push('taxi');
      this.save.skins.equipped = 'taxi';
      this.persist();
      this.sfx.play('upgrade');
      this.showToast(T.toastBought(T.skinTaxi));
      this.refreshCurrentScreen();
      return;
    }
    const price = item === 'clear' ? CLEAR_COST : REFRESH_COST;
    const stock = this.save.items[item];
    if (stock >= ITEM_MAX) {
      this.showToast(T.shopMaxed);
      return;
    }
    if (this.save.coins < price) {
      this.showToast(T.acquireNoCoins);
      return;
    }
    this.save.coins -= price;
    this.save.items[item] = stock + 1;
    this.persist();
    this.sfx.play('coin');
    this.showToast(T.acquireDone(item === 'clear' ? T.itemClear : T.itemRefresh));
    if (fromAcquire) {
      this.modal = null;
      this.renderModal();
      this.updatePlayDom();
      if (item === 'clear') {
        if (this.run && countPersons(this.run.board) === 0) this.showToast(T.clearPickerEmpty);
        else {
          this.modal = { kind: 'clear', color: null };
          this.modalPreviewHighlight = null;
          this.measureLayout();
          this.showScreenModalOnly();
        }
      } else {
        this.performRefreshAfterBuy();
      }
      return;
    }
    this.refreshCurrentScreen();
  }

  private performRefreshAfterBuy(): void {
    if (!this.canInteract() || !this.run) return;
    if (this.run.queue.length < 2) {
      this.showToast(T.refreshOnlyOne);
      this.updatePlayDom();
      return;
    }
    this.performRefresh();
  }

  private showScreenModalOnly(): void {
    if (this.screen === 'play') {
      this.renderModal();
      this.updatePlayDom();
      this.playDirty = true;
    } else {
      this.renderModal();
    }
  }

  private refreshCurrentScreen(): void {
    if (this.screen === 'play') {
      this.updatePlayDom();
      if (this.modal) this.renderModal();
    } else {
      this.renderMetaScreen();
      if (this.modal) this.renderModal();
    }
  }

  // --------------------------------------------------------------------------
  // 设置 / 升级 / 存档
  // --------------------------------------------------------------------------

  private setSetting(key: keyof SaveData['settings'], value: boolean): void {
    this.save.settings[key] = value;
    this.persist();
    this.sfx.setBgmEnabled(this.save.settings.bgm);
    this.sfx.setSfxEnabled(this.save.settings.sfx);
    this.syncBgm();
    this.sfx.play('ui_tap');
    if (this.screen === 'play') {
      this.updatePlayDom();
      this.measureLayout();
      this.playDirty = true;
    } else {
      this.paintMetaCanvases();
    }
    if (this.modal) this.renderModal();
  }

  private upgradeLine(line: 'clear' | 'refresh'): void {
    const lv = this.save.upgrades[line];
    if (lv >= 3) return;
    const cost = line === 'clear' ? upgradeClearCost(lv) : upgradeRefreshCost(lv);
    if (cost === null || this.save.coins < cost) return;
    this.save.coins -= cost;
    this.save.upgrades[line] = (lv + 1) as 1 | 2 | 3;
    this.persist();
    this.sfx.play('upgrade');
    this.vibrate([12, 40, 12]);
    this.showToast(T.toastUpgrade(line === 'clear' ? T.clearUpgradeName : T.refreshUpgradeName, lv + 1));
    this.refreshCurrentScreen();
    if (this.modal?.kind === 'upgrade') this.renderModal();
  }

  private resetSave(): void {
    this.save = this.store.reset();
    this.store.save(this.save);
    this.sfx.setBgmEnabled(this.save.settings.bgm);
    this.sfx.setSfxEnabled(this.save.settings.sfx);
    this.level = null;
    this.run = null;
    this.mapChapter = 1;
    this.showToast(T.resetDone);
    this.showScreen('title');
  }

  // --------------------------------------------------------------------------
  // 弹窗 HTML
  // --------------------------------------------------------------------------

  private modalHtml(modal: Modal): string {
    switch (modal.kind) {
      case 'pause':
        return this.pauseModalHtml();
      case 'fail':
        return this.failModalHtml();
      case 'win':
        return this.winModalHtml(modal);
      case 'upgrade':
        return this.upgradeModalHtml();
      case 'clear':
        return this.clearModalHtml(modal);
      case 'acquire':
        return this.acquireModalHtml(modal);
      case 'queue':
        return this.queueModalHtml();
      case 'settings':
        return this.settingsModalHtml();
      case 'confirm':
        return this.confirmModalHtml(modal);
      case 'galleryZoom':
        return this.galleryZoomHtml(modal.pictureId);
      default:
        return '';
    }
  }

  private sheetWrap(inner: string, extraClass = '', closable = true): string {
    return `<div class="pd-modal-backdrop" data-backdrop="${closable ? '1' : '0'}"><div class="pd-modal ${extraClass}" role="dialog" aria-modal="true">${inner}</div></div>`;
  }

  private settingsRows(): string {
    const s = this.save.settings;
    const row = (key: keyof SaveData['settings'], label: string, desc = ''): string =>
      `<div class="pd-set-row"><div class="pd-set-label"><span>${label}</span>${desc ? `<small>${desc}</small>` : ''}</div>
        <button class="pd-switch-btn${s[key] ? ' is-on' : ''}" role="switch" aria-checked="${s[key]}" aria-label="${label}" data-action="toggle" data-key="${key}"><i></i><span>${s[key] ? T.on : T.off}</span></button></div>`;
    return [
      row('bgm', T.setBgm),
      row('sfx', T.setSfx),
      row('vibrate', T.setVibrate),
      row('colorBlind', T.setColorBlind, T.setColorBlindDesc),
      row('expert', T.setExpert, T.setExpertDesc),
      row('reduceMotion', T.setReduceMotion, T.setReduceMotionDesc),
    ].join('');
  }

  private settingsModalHtml(): string {
    const from = this.modal?.kind === 'settings' ? this.modal.from : null;
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${T.settingsTitle}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.close}">${icon('close')}</button></div>
      <div class="pd-set-list">${this.settingsRows()}</div>
      <div class="pd-set-actions">
        <button class="pd-btn pd-btn--secondary pd-btn--small" data-action="replay-tutorial">${icon('replay')} ${T.setReplayTutorial}</button>
        <button class="pd-btn pd-btn--danger pd-btn--small" data-action="reset-save">${icon('reset')} ${T.setResetSave}</button>
      </div>
      <p class="pd-ver">${T.version}${from === 'pause' ? '' : ''}</p>
    `, 'pd-modal--sheet');
  }

  private pauseModalHtml(): string {
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${T.pausedTitle}</h2></div>
      <div class="pd-pause-btns">
        <button class="pd-btn pd-btn--primary" data-action="resume">${icon('play')} ${T.pauseResume}</button>
        <button class="pd-btn pd-btn--secondary" data-action="restart">${T.pauseRestart}</button>
        <button class="pd-btn pd-btn--secondary" data-action="settings" data-from="pause">${icon('gear')} ${T.pauseSettings}</button>
        <button class="pd-btn pd-btn--secondary" data-action="leave">${T.pauseMap}</button>
      </div>
    `, 'pd-modal--small', false);
  }

  private failExplainHtml(): string {
    if (!this.level || !this.run) return '';
    const run = this.run;
    const active = run.active;
    const slotLabels: string[] = [];
    const needParts: string[] = [];
    const blockedParts: string[] = [];
    for (const ac of active) {
      const idx = this.level.slots.findIndex((s) => s.id === ac.slotId);
      const slot = this.level.slots[idx];
      if (!slot) continue;
      slotLabels.push(`车位 ${idx + 1}`);
      const seg = ac.segments[ac.segIndex] ?? ac.segments[0];
      needParts.push(T.failCarRemain(COLOR_CN[seg.color] ?? '', ac.remaining));
      const counts = new Map<ColorId, number>();
      const bottom = run.board.length - 1;
      let occupied = 0;
      for (const c of slot.gate) {
        const col = run.board[bottom]?.[c] ?? null;
        if (col) {
          counts.set(col, (counts.get(col) ?? 0) + 1);
          occupied += 1;
        }
      }
      if (occupied > 0) {
        const detail = [...counts.entries()].map(([c, n]) => `${COLOR_CN[c] ?? ''}×${n}`).join('、');
        blockedParts.push(T.failGateBlocked(`车位 ${idx + 1} `, detail));
      } else {
        blockedParts.push(T.failGateOpen(`车位 ${idx + 1} `));
      }
    }
    if (!slotLabels.length) slotLabels.push(T.failNoSlots);
    if (!needParts.length) needParts.push(T.failNoSlots);
    if (!blockedParts.length) blockedParts.push(run.queue.length === 0 ? T.failNoQueue : T.failNoSlots);
    return `
      <div class="pd-fail-explain">
        <p>${T.failSlots(slotLabels.join('、'))}</p>
        <p>${T.failNeed(needParts.join('；'))}</p>
        <p>${T.failBlocked(blockedParts.join('；'))}</p>
      </div>
    `;
  }

  private failModalHtml(): string {
    const left = remainingUndo(this.session!);
    const canUndo = left > 0 && this.undoSnapshot !== null;
    const reason = this.run?.failReason ?? '';
    return this.sheetWrap(`
      <div class="pd-modal-head pd-modal-head--fail" data-fail-reason="${reason}"><h2>${T.failTitle}</h2></div>
      <p class="pd-fail-sub">${T.failSub}</p>
      ${this.failExplainHtml()}
      <div class="pd-modal-btns">
        <button class="pd-btn pd-btn--primary" data-action="undo" ${canUndo ? '' : 'disabled'}>${icon('undo')} ${left > 0 ? T.undoBtn(left) : T.undoUsedUp}</button>
        <button class="pd-btn pd-btn--secondary" data-action="restart">${T.restart}</button>
        <button class="pd-btn pd-btn--text" data-action="leave">${T.backToList}</button>
      </div>
    `, 'pd-modal--fail', false);
  }

  private winModalHtml(modal: Extract<Modal, { kind: 'win' }>): string {
    const title = modal.stars === 3 ? T.winTitle3 : modal.stars === 2 ? T.winTitle2 : T.winTitle1;
    const pic = this.level ? getPicture(this.level.pictureId) : undefined;
    const starsHtml = [0, 1, 2].map((i) => `<span class="pd-win-star${i < modal.stars ? ' is-on' : ''}" style="--i:${i}">${icon('star')}</span>`).join('');
    const starTxt = modal.stars === 3 ? '★★★' : modal.stars === 2 ? '★★' : '★';
    const mm = String(Math.floor(modal.elapsedSec / 60)).padStart(2, '0');
    const ss = String(modal.elapsedSec % 60).padStart(2, '0');
    const stats = [
      `<span>${T.winTime} ${mm}:${ss}</span>`,
      `<span>${T.winMoves} ${modal.moves}</span>`,
      modal.props > 0 ? `<span>${T.winProps} ${modal.props}</span>` : '',
      modal.undo > 0 ? `<span>${T.winUndo} ${modal.undo}</span>` : '',
    ].filter(Boolean).join('');
    const lines = modal.lines.map((l) => `<li><span>${l.label}</span><b>+${l.coins}</b></li>`).join('');
    const isLast = modal.levelId >= TOTAL_LEVELS;
    return this.sheetWrap(`
      <div class="pd-win-head">
        <h2 class="pd-win-title">${title}</h2>
        <div class="pd-win-stars" aria-label="${starTxt}">${starsHtml}</div>
      </div>
      <div class="pd-win-mid">
        <div class="pd-win-pic">${pic ? `<canvas class="pd-win-canvas" data-win-pic="${pic.id}"></canvas>` : ''}</div>
        <div class="pd-win-info">
          <p class="pd-win-stats">${stats}</p>
          <ul class="pd-win-lines">${lines}</ul>
          <p class="pd-win-total">${T.winCoinsTotal(modal.totalCoins)}</p>
          ${modal.newGallery ? `<p class="pd-win-note">${icon('star')} ${T.winGallery(modal.newGallery)}</p>` : ''}
          ${modal.newGalleryAll ? `<p class="pd-win-note">${icon('car')} ${T.winGalleryAll}</p>` : ''}
          ${modal.bonusNow ? `<p class="pd-win-note pd-win-note--bonus">${icon('lock')} ${T.winBonusOpen}</p>` : ''}
        </div>
      </div>
      <div class="pd-modal-btns">
        <button class="pd-btn pd-btn--primary" data-action="next-level">${isLast ? T.backToList : T.nextLevel}</button>
        <button class="pd-btn pd-btn--secondary" data-action="look-again">${T.lookAgain}</button>
        <button class="pd-btn pd-btn--text" data-action="leave">${T.backToList}</button>
      </div>
    `, 'pd-modal--win', false);
  }

  private upgradeModalHtml(): string {
    const up = this.save.upgrades;
    const card = (line: 'clear' | 'refresh'): string => {
      const lv = up[line];
      const name = line === 'clear' ? T.clearUpgradeName : T.refreshUpgradeName;
      const effect = line === 'clear' ? T.clearEffect : T.refreshEffect;
      const cost = line === 'clear' ? upgradeClearCost(lv) : upgradeRefreshCost(lv);
      const can = cost !== null && this.save.coins >= cost;
      const btnLabel = lv >= 3 ? T.upgradeDone : can ? `${T.upgradeNow} · ${cost} 金币` : T.shopNoCoins;
      return `<div class="pd-up-card${can ? ' is-available' : ''}">
        <span class="pd-up-ico">${icon(line === 'clear' ? 'clear' : 'refresh')}</span>
        <div class="pd-up-info">
          <h3>${name} <em>Lv.${lv}</em></h3>
          <p>${T.currentLabel}：${effect(lv)}</p>
          ${lv < 3 ? `<p>${T.nextLabel}：${effect((lv + 1) as 2 | 3)}</p>` : ''}
        </div>
        <button class="pd-btn pd-btn--primary pd-btn--small" data-action="upgrade-buy" data-line="${line}" ${can ? '' : 'disabled'}>${btnLabel}</button>
      </div>`;
    };
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${T.upgradeTitle}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.close}">${icon('close')}</button></div>
      <div class="pd-up-balance">${icon('coin')} <b>${this.save.coins}</b></div>
      <div class="pd-up-list">${card('clear')}${card('refresh')}</div>
      <p class="pd-up-note">${T.upgradeNote}</p>
    `, 'pd-modal--sheet');
  }

  private clearModalHtml(modal: Extract<Modal, { kind: 'clear' }>): string {
    if (!this.run || !this.level) return '';
    const k = CLEAR_K[this.save.upgrades.clear];
    const counts = new Map<ColorId, number>();
    for (const row of this.run.board) for (const c of row) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    const colors = COLOR_IDS.filter((c) => (counts.get(c) ?? 0) > 0);
    const chips = colors.map((c) => {
      const n = counts.get(c) ?? 0;
      const sel = modal.color === c;
      return `<button class="pd-color-chip${sel ? ' is-selected' : ''}" data-action="clear-color" data-color="${c}" aria-pressed="${sel}" style="--sw:${COLOR_SPECS[c].main}">
        <span class="pd-color-swatch"><i class="pd-color-marker">${this.markerSvg(c)}</i></span>
        <span class="pd-color-name">${COLOR_CN[c]} ×${n}</span>
      </button>`;
    }).join('');
    let info: string = T.clearPickerHint;
    let warn = '';
    let canConfirm = false;
    if (modal.color) {
      const cells = this.clearPreviewCells(modal.color, k);
      const n = cells.length;
      info = T.clearConfirm(n, COLOR_CN[modal.color] ?? '', k);
      canConfirm = n > 0;
      const outcome = previewClearOutcome(this.run, this.level, modal.color, k);
      const beforeFail = this.run.phase === 'fail';
      if (outcome.phase === 'fail' && !beforeFail) warn = `<p class="pd-clear-warn">${icon('warning')} ${T.clearWarn}</p>`;
      else if (outcome.phase === 'fail') warn = `<p class="pd-clear-warn">${icon('warning')} ${T.clearWarn}</p>`;
    }
    return `<div class="pd-modal-backdrop" data-backdrop="1"><div class="pd-modal pd-modal--clear" role="dialog" aria-modal="true" aria-label="${T.clearPickerTitle}">
      <div class="pd-modal-head"><h2>${T.clearPickerTitle}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.close}">${icon('close')}</button></div>
      <div class="pd-color-chips">${chips || `<p>${T.clearPickerEmpty}</p>`}</div>
      <p class="pd-clear-info">${info}</p>
      ${warn}
      <div class="pd-modal-btns pd-modal-btns--row">
        <button class="pd-btn pd-btn--secondary" data-action="close-modal">${T.cancel}</button>
        <button class="pd-btn pd-btn--primary" data-action="clear-confirm" ${canConfirm ? '' : 'disabled'}>${T.clearDo}</button>
      </div>
    </div></div>`;
  }

  private acquireModalHtml(modal: Extract<Modal, { kind: 'acquire' }>): string {
    const name = modal.item === 'clear' ? T.itemClear : T.itemRefresh;
    const price = modal.item === 'clear' ? CLEAR_COST : REFRESH_COST;
    const stock = this.save.items[modal.item];
    const full = stock >= ITEM_MAX;
    const can = !full && this.save.coins >= price;
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${T.acquireTitle(name)}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.close}">${icon('close')}</button></div>
      <div class="pd-acquire-body">
        <span class="pd-acquire-ico">${icon(modal.item === 'clear' ? 'clear' : 'refresh')}</span>
        <p>${icon('coin')} ${this.save.coins} · 库存 ${stock}/${ITEM_MAX}</p>
        ${full ? `<p class="pd-acquire-warn">${T.acquireFull}</p>` : !can ? `<p class="pd-acquire-warn">${T.acquireNoCoins}</p>` : ''}
      </div>
      <div class="pd-modal-btns">
        <button class="pd-btn pd-btn--primary" data-action="acquire-buy" data-item="${modal.item}" ${can ? '' : 'disabled'}>${T.acquireBuy(price)}</button>
        <button class="pd-btn pd-btn--secondary" data-action="acquire-shop">${T.acquireGoShop}</button>
        <button class="pd-btn pd-btn--text" data-action="close-modal">${T.cancel}</button>
      </div>
    `, 'pd-modal--small');
  }

  private queueModalHtml(): string {
    if (!this.run || !this.level) return '';
    const q = this.run.queue;
    const selectable = new Set(selectableIndices(q, frontSize(this.level)));
    const row = (car: CarDef, i: number): string => {
      const seg = carSegment(car, 0);
      const tag = selectable.has(i) ? `<em>${T.queueDrawerFront}</em>` : `<em>${T.queueDrawerRest}</em>`;
      const colorName = car.kind === 'double' && car.segments ? `${COLOR_CN[car.segments[0].color]}→${COLOR_CN[car.segments[1].color]}` : `${COLOR_CN[seg.color] ?? ''}色`;
      return `<div class="pd-queue-row${selectable.has(i) ? ' is-front' : ''}">
        <span class="pd-queue-idx">${i + 1}</span>
        <canvas class="pd-queue-row-canvas" data-queue-row="${i}"></canvas>
        <span class="pd-queue-desc">${tag} ${colorName}车 · ${car.kind === 'double' ? `${car.segments?.[0].cap}+${car.segments?.[1].cap} 座` : `${car.cap} 座`}${car.kind === 'big' ? ' · 大巴' : ''}</span>
      </div>`;
    };
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${T.queueDrawerTitle} · ${q.length}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.queueDrawerClose}">${icon('close')}</button></div>
      <div class="pd-queue-list">${q.length ? q.map(row).join('') : `<p>${T.queueDrawerEmpty}</p>`}</div>
    `, 'pd-modal--queue');
  }

  private confirmModalHtml(modal: Extract<Modal, { kind: 'confirm' }>): string {
    return this.sheetWrap(`
      <div class="pd-modal-head"><h2>${modal.action === 'resetSave' ? T.setResetSave : T.restart}</h2></div>
      <p class="pd-confirm-text">${modal.text}</p>
      <div class="pd-modal-btns pd-modal-btns--row">
        <button class="pd-btn pd-btn--secondary" data-action="close-modal">${T.cancel}</button>
        <button class="pd-btn ${modal.danger ? 'pd-btn--danger-solid' : 'pd-btn--primary'}" data-action="confirm-ok">${modal.confirmLabel}</button>
      </div>
    `, 'pd-modal--small', false);
  }

  private galleryZoomHtml(pictureId: string): string {
    const pic = getPicture(pictureId);
    if (!pic) return '';
    const date = this.save.gallery[pictureId];
    return `<div class="pd-modal-backdrop" data-backdrop="1"><div class="pd-modal pd-modal--zoom" role="dialog" aria-modal="true">
      <div class="pd-modal-head"><h2>${pic.name}</h2><button class="pd-icon-btn pd-modal-x" data-action="close-modal" aria-label="${T.close}">${icon('close')}</button></div>
      <div class="pd-zoom-frame"><canvas class="pd-zoom-canvas" data-zoom-pic="${pic.id}"></canvas></div>
      <p class="pd-zoom-intro">${pic.intro ?? ''}</p>
      <p class="pd-zoom-date">${date ? `首次通关：${date}` : ''}</p>
    </div></div>`;
  }

  // --------------------------------------------------------------------------
  // 弹窗内画布
  // --------------------------------------------------------------------------

  private paintModalCanvases(): void {
    this.modalHost.querySelectorAll<HTMLCanvasElement>('canvas[data-zoom-pic]').forEach((cv) => {
      const pic = getPicture(cv.dataset.zoomPic ?? '');
      if (!pic) return;
      const r = cv.getBoundingClientRect();
      drawPicture(cv, pictureCells(pic), r.width || 220, r.height || 240, { colorBlind: this.save.settings.colorBlind });
    });
    this.modalHost.querySelectorAll<HTMLCanvasElement>('canvas[data-win-pic]').forEach((cv) => {
      const pic = getPicture(cv.dataset.winPic ?? '');
      if (!pic) return;
      const r = cv.getBoundingClientRect();
      drawPicture(cv, pictureCells(pic), r.width || 140, r.height || 150, { colorBlind: this.save.settings.colorBlind });
    });
    if (this.modal?.kind === 'queue' && this.run) {
      const q = this.run.queue;
      this.modalHost.querySelectorAll<HTMLCanvasElement>('canvas[data-queue-row]').forEach((cv) => {
        const i = Number(cv.dataset.queueRow);
        const car = q[i];
        if (!car) return;
        const r = cv.getBoundingClientRect();
        paintCarCanvas(cv, r.width || 54, r.height || 48, this.carSpecFromDef(car), this.fxDpr);
      });
    }
  }

  // --------------------------------------------------------------------------
  // 界面事件
  // --------------------------------------------------------------------------

  /** 按下时命中的列首（或首部透明点击区）；抬起时即使卡片已滑走也按它发车 */
  private tapCandidate: { pointerId: number; idx: number; x: number; y: number; t: number } | null = null;

  private cardIndexFromTarget(target: EventTarget | null): number | null {
    const el = target instanceof Element
      ? target.closest<HTMLElement>('.pd-card[data-front-index], .pd-head-hit[data-front-index]')
      : null;
    if (!el) return null;
    if (el instanceof HTMLButtonElement && el.disabled) return null;
    const idx = Number(el.dataset.frontIndex);
    return Number.isInteger(idx) ? idx : null;
  }

  private onUiPointerDown = (e: PointerEvent): void => {
    this.tapCandidate = null;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const idx = this.cardIndexFromTarget(e.target);
    if (idx === null) return;
    this.tapCandidate = { pointerId: e.pointerId, idx, x: e.clientX, y: e.clientY, t: performance.now() };
  };

  /**
   * 点按在抬起时立即发车，不依赖浏览器 click 的最终命中元素：
   * 同列第二辆正从候车位滑入列首时卡片一直在动，按下后卡片已离开指尖，
   * click 会落到候车卡或 .pd-col-cars 上被吞掉，玩家只能等动画停下再点。
   */
  private onWindowPointerUp = (e: PointerEvent): void => {
    const cand = this.tapCandidate;
    if (!cand || cand.pointerId !== e.pointerId) return;
    this.tapCandidate = null;
    // 移动过多视为列内滚动，不当作点按；长按也不触发
    if (Math.hypot(e.clientX - cand.x, e.clientY - cand.y) > 16) return;
    if (performance.now() - cand.t > 800) return;
    this.onCardTap(cand.idx);
  };

  private onWindowPointerCancel = (e: PointerEvent): void => {
    if (this.tapCandidate && this.tapCandidate.pointerId === e.pointerId) this.tapCandidate = null;
  };

  private onUiClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // 点按/键盘激活颜色列首车：自动进空车位
    const card = target.closest<HTMLElement>('.pd-card[data-front-index], .pd-head-hit[data-front-index]');
    if (card) {
      if (card instanceof HTMLButtonElement && card.disabled) return;
      // 指针点按在 pointerup 已经处理（见 onWindowPointerUp）；这里只响应键盘/读屏等
      // 不产生指针事件的 click（detail === 0），避免一次点按触发两辆车。
      if (e.detail > 0) return;
      const idx = Number(card.dataset.frontIndex);
      if (Number.isInteger(idx)) this.onCardTap(idx);
      return;
    }
    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) {
      const backdrop = target.closest<HTMLElement>('.pd-modal-backdrop');
      if (backdrop && backdrop.dataset.backdrop === '1' && target === backdrop) this.closeModal();
      return;
    }
    if (actionEl instanceof HTMLButtonElement && actionEl.disabled) return;
    const action = actionEl.dataset.action ?? '';
    const ds = actionEl.dataset;
    switch (action) {
      case 'quick-start':
        this.sfx.play('ui_tap');
        this.startLevel(nextPlayLevel(this.save));
        break;
      case 'nav': {
        const scr = ds.screen as Screen;
        if (scr === 'map') this.mapChapter = clamp(Math.ceil(nextPlayLevel(this.save) / 20), 1, 3);
        this.sfx.play('ui_tap');
        this.showScreen(scr);
        break;
      }
      case 'play-level': {
        const id = Number(ds.level);
        this.sfx.play('ui_tap');
        this.startLevel(id);
        break;
      }
      case 'chapter': {
        const ch = Number(ds.chapter);
        const unlockedChapter = Math.min(3, Math.floor((maxUnlockedLevel(this.save) - 1) / 20) + 1);
        if (ch > unlockedChapter) {
          this.showToast(T.chapterLockedHint((unlockedChapter) * 20));
          this.sfx.play('ui_back');
          break;
        }
        this.mapChapter = ch;
        this.sfx.play('ui_tap');
        this.applyTheme();
        this.renderMetaScreen();
        break;
      }
      case 'coin-tip':
        this.showToast(T.coinsTip);
        break;
      case 'settings': {
        const from = (ds.from as Modal extends { kind: 'settings'; from: infer F } ? F : never) ?? null;
        this.sfx.play('ui_tap');
        this.modal = { kind: 'settings', from: from === 'pause' || from === 'title' || from === 'play' ? from : null };
        this.renderModal();
        break;
      }
      case 'pause':
        if (this.screen === 'play') this.openPause();
        break;
      case 'resume':
        this.resumeFromPause();
        break;
      case 'speed':
        this.save.settings.speedX2 = !this.save.settings.speedX2;
        this.persist();
        this.sfx.play('speed_toggle');
        this.renderHudBits();
        break;
      case 'tut-ok':
        this.tutorialDismissed = true;
        this.tutorialVisible = false;
        this.sfx.play('ui_tap');
        this.renderTutorialUi();
        break;
      case 'queue':
        if (this.screen === 'play' && this.level) {
          this.sfx.play('ui_tap');
          this.modal = { kind: 'queue' };
          this.renderModal();
        }
        break;
      case 'shop':
        // 底栏“商店”：主动离开当前关卡进入商店页（清除本关会话）
        this.sfx.play('ui_tap');
        delete this.save.activeSession;
        this.persist();
        this.session = null;
        this.level = null;
        this.run = null;
        this.clearVisualAnims();
        this.undoSnapshot = null;
        this.modal = null;
        this.paused = false;
        this.ended = false;
        this.showScreen('shop');
        break;
      case 'upgrade':
        if (this.canInteract()) {
          this.sfx.play('ui_tap');
          this.modal = { kind: 'upgrade' };
          this.renderModal();
        }
        break;
      case 'upgrade-buy':
        this.upgradeLine(ds.line === 'refresh' ? 'refresh' : 'clear');
        break;
      case 'clear':
        this.onClearButton();
        break;
      case 'clear-color':
        if (this.modal?.kind === 'clear' && ds.color) {
          this.modal = { ...this.modal, color: ds.color as ColorId };
          this.updateClearPreview();
          this.renderModal();
          this.playDirty = true;
          this.sfx.play('ui_tap');
        }
        break;
      case 'clear-confirm':
        this.confirmClear();
        break;
      case 'refresh':
        this.onRefreshButton();
        break;
      case 'acquire-buy':
        this.buyItem(ds.item === 'refresh' ? 'refresh' : 'clear', true);
        break;
      case 'acquire-shop':
        this.sfx.play('ui_tap');
        delete this.save.activeSession;
        this.persist();
        this.session = null;
        this.level = null;
        this.run = null;
        this.modal = null;
        this.showScreen('shop');
        break;
      case 'buy-item': {
        const item = ds.item === 'taxi' ? 'taxi' : ds.item === 'refresh' ? 'refresh' : 'clear';
        this.buyItem(item);
        break;
      }
      case 'skin-use': {
        const skin = ds.skin as 'classic' | 'taxi' | 'ambulance';
        if (!skin) break;
        if (!this.save.skins.owned.includes(skin)) {
          if (skin === 'taxi' && this.save.coins >= SKIN_PRICES.taxi) {
            this.buyItem('taxi');
            this.showToast(T.toastEquipped(T.skinTaxi));
          } else if (skin === 'ambulance') {
            this.showToast(T.skinLockedGallery);
          }
          break;
        }
        this.save.skins.equipped = skin;
        this.persist();
        this.sfx.play('ui_tap');
        this.showToast(T.toastEquipped(T.skinNameOf(skin)));
        this.renderMetaScreen();
        break;
      }
      case 'toggle': {
        const key = ds.key as keyof SaveData['settings'] | undefined;
        if (key && key in this.save.settings) this.setSetting(key, !this.save.settings[key]);
        break;
      }
      case 'replay-tutorial':
        this.save.tutorial.seen = [];
        this.persist();
        this.showToast(T.setReplayTutorialDesc);
        this.sfx.play('ui_tap');
        break;
      case 'reset-save':
        this.modal = { kind: 'confirm', text: T.resetConfirm, confirmLabel: T.setResetSave, action: 'resetSave', back: this.modal, danger: true };
        this.renderModal();
        break;
      case 'confirm-ok':
        if (this.modal?.kind === 'confirm') {
          if (this.modal.action === 'resetSave') this.resetSave();
          else if (this.modal.action === 'restart') this.doRestart();
        }
        break;
      case 'close-modal':
        this.closeModal();
        break;
      case 'undo':
        this.doUndo();
        break;
      case 'restart':
        this.requestRestart();
        break;
      case 'leave':
        this.sfx.play('ui_back');
        this.leaveLevel();
        break;
      case 'next-level':
        if (this.modal?.kind === 'win') {
          const nextId = Math.min(TOTAL_LEVELS, this.modal.levelId + 1);
          this.sfx.play('ui_tap');
          this.startLevel(nextId);
        }
        break;
      case 'look-again':
        if (this.modal?.kind === 'win') {
          this.modal = null;
          this.ended = true;
          this.renderModal();
          this.updatePlayDom();
          this.playDirty = true;
          this.syncBgm();
          this.sfx.play('ui_tap');
        }
        break;
      case 'look-again-next':
        if (this.level) {
          const nextId = Math.min(TOTAL_LEVELS, this.level.id + 1);
          this.sfx.play('ui_tap');
          this.startLevel(nextId);
        }
        break;
      case 'gallery-zoom': {
        const id = ds.picture ?? '';
        if (!id) break;
        if (!this.save.gallery[id]) {
          const first = firstLevelForPicture(id);
          this.showToast(T.galleryUnlockAt(first));
          this.sfx.play('ui_back');
          break;
        }
        this.sfx.play('ui_tap');
        this.modal = { kind: 'galleryZoom', pictureId: id };
        this.renderModal();
        break;
      }
      default:
        break;
    }
  };

  private openPause(): void {
    if (this.screen !== 'play') return;
    if (this.modal && (this.modal.kind === 'fail' || this.modal.kind === 'win')) return;
    this.paused = true;
    this.modal = { kind: 'pause' };
    this.syncBgm();
    this.renderModal();
    this.sfx.play('ui_tap');
  }

  private resumeFromPause(): void {
    if (this.modal?.kind !== 'pause') return;
    this.modal = null;
    this.paused = false;
    this.renderModal();
    this.syncBgm();
    this.sfx.play('ui_tap');
  }

  private closeModal(): void {
    const modal = this.modal;
    if (!modal) return;
    switch (modal.kind) {
      case 'pause':
        this.resumeFromPause();
        break;
      case 'settings':
        if (modal.from === 'pause') {
          this.modal = { kind: 'pause' };
        } else if (modal.from === 'title' || modal.from === 'play') {
          this.modal = null;
          this.paused = false;
        } else {
          this.modal = null;
        }
        this.sfx.play('ui_back');
        this.renderModal();
        this.syncBgm();
        break;
      case 'upgrade':
      case 'queue':
      case 'acquire':
      case 'galleryZoom':
        this.modal = null;
        this.sfx.play('ui_back');
        this.renderModal();
        break;
      case 'clear':
        this.modal = null;
        this.modalPreviewHighlight = null;
        this.sfx.play('ui_back');
        this.renderModal();
        this.playDirty = true;
        break;
      case 'confirm': {
        const back = modal.back;
        this.modal = back;
        this.sfx.play('ui_back');
        if (!back) this.paused = false;
        this.renderModal();
        this.syncBgm();
        break;
      }
      case 'fail':
      case 'win':
      default:
        break;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const key = e.key;
    if (key === 'Escape' || key === 'p' || key === 'P') {
      if (this.modal) {
        if (this.modal.kind !== 'fail' && this.modal.kind !== 'win') {
          e.preventDefault();
          this.closeModal();
        } else if (key === 'Escape' || key === 'p' || key === 'P') {
          // 失败/结算面板不响应暂停键
        }
        return;
      }
      if (this.screen === 'play') {
        e.preventDefault();
        this.openPause();
      }
      return;
    }
    if (this.screen === 'play' && !this.modal && !this.paused && !this.ended && key >= '1' && key <= '8') {
      const col = Number(key) - 1;
      // 键盘 1–8 对应第 1–8 条车道（空车道不响应）
      const idx = this.run && this.level ? queueColumns(this.run.queue, frontSize(this.level))[col]?.[0] : undefined;
      if (idx !== undefined) {
        e.preventDefault();
        this.onCardTap(idx);
      }
    }
  };

  // --------------------------------------------------------------------------
  // 帧循环
  // --------------------------------------------------------------------------

  private tick = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0, 0.05);
    this.clock += dt;
    const reduceMotion = this.save.settings.reduceMotion;
    if (this.screen === 'play' && !this.paused && !this.modal) this.elapsed += dt;

    this.stage.update(dt, this.clock, reduceMotion);

    if (this.screen === 'play') {
      this.particles.beginFrame();
      const running = (this.anim || this.bgAnims.length > 0) && !this.paused && !(this.modal?.kind === 'pause');
      if (running) this.stepAnim(dt);
      this.particles.update(this.paused ? 0 : dt);
      // 动画/粒子/布局变化时重绘
      const activeDraw = Boolean(this.anim) || this.bgAnims.length > 0 || this.particles.activeCount() > 0 || this.playDirty;
      if (activeDraw) {
        this.drawPlayfield();
        this.playDirty = false;
      }
    }
  };

  // --------------------------------------------------------------------------
  // 主画布（棋盘 / 行走小人 / 飞车 / 粒子 / 贴纸）
  // --------------------------------------------------------------------------

  private drawPlayfield(): void {
    const ctx = this.fx;
    if (!ctx) return;
    ctx.setTransform(this.fxDpr, 0, 0, this.fxDpr, 0, 0);
    ctx.clearRect(0, 0, this.fxW, this.fxH);
    const topCtx = this.fxTop;
    if (topCtx) {
      topCtx.setTransform(this.fxDpr, 0, 0, this.fxDpr, 0, 0);
      topCtx.clearRect(0, 0, this.fxW, this.fxH);
    }
    if (this.screen !== 'play' || !this.level || !this.run || !this.layout) return;
    const { board: boardRect, cell } = this.layout;
    const visualBoard = this.visualBoard();
    const board = visualBoard ?? this.run.board;
    const anims: AnimState[] = [...this.bgAnims];
    if (this.anim) anims.push(this.anim);
    const highlighted = this.modal?.kind === 'clear' ? this.modalPreviewHighlight : null;
    const theme = this.currentTheme();
    const plate =
      theme === 'candy' ? 'rgba(255,253,247,0.36)' : theme === 'neon' ? 'rgba(12,10,36,0.42)' : 'rgba(255,253,247,0.24)';
    const glow = theme === 'neon' ? 'rgba(56,242,228,0.45)' : null;
    drawBoard(ctx, {
      board,
      rect: boardRect,
      cell,
      dpr: this.fxDpr,
      highlighted: highlighted ?? undefined,
      colorBlind: this.save.settings.colorBlind,
      plate,
      platePadBottom: GATE_GAP + this.layout.gate.h + 4,
      glow,
    });
    for (const anim of anims) {
      // 行走小人
      const t = anim.t;
      for (const w of anim.walkers) {
        if (t < w.start || t > w.start + w.dur) continue;
        const eta = t - w.start;
        let fx = 0;
        let fy = 0;
        let size = cell;
        let alpha = 1;
        const offX = Math.sin(w.seed) * 2;
        const offY = Math.cos(w.seed) * 1.2;
        if (eta < w.travel) {
          const distCells = (eta / w.dur) * 0; // placeholder
          void distCells;
          const speedCells = (w.path.length - 1) / Math.max(0.0001, w.travel);
          const d = eta * speedCells;
          const i0 = Math.min(w.path.length - 1, Math.floor(d));
          const i1 = Math.min(w.path.length - 1, i0 + 1);
          const f = d - i0;
          const p0 = w.path[i0];
          const p1 = w.path[i1];
          const cx = boardRect.x + (p0.x + 0.5) * cell;
          const cy = boardRect.y + (p0.y + 0.5) * cell;
          const nx = boardRect.x + (p1.x + 0.5) * cell;
          const ny = boardRect.y + (p1.y + 0.5) * cell;
          fx = cx + (nx - cx) * f + offX;
          fy = cy + (ny - cy) * f + offY;
        } else {
          const slotIdx = this.level!.slots.findIndex((s) => s.id === w.slotId);
          const last = w.path[w.path.length - 1];
          const sx = boardRect.x + (last.x + 0.5) * cell + offX;
          const sy = boardRect.y + (last.y + 0.5) * cell + offY;
          const sr = slotIdx >= 0 ? this.slotCarRect(slotIdx) : { x: sx, y: sy, w: cell * 2, h: cell * 2 };
          const c = rectCenter(sr);
          const k = clamp((eta - w.travel) / Math.max(0.01, w.hopDur), 0, 1);
          fx = sx + (c.x - sx) * k;
          fy = sy + (c.y - sy) * k;
          size = cell * (1 - 0.45 * k);
          alpha = 1 - 0.55 * k;
        }
        const phase = (eta * 5 + w.seed) % 1;
        drawWalker(ctx, fx, fy + cell * 0.36, {
          size,
          color: w.color,
          phase,
          colorBlind: this.save.settings.colorBlind,
          alpha,
        });
      }
      // 满员贴纸
      for (const st of anim.stickers) {
        const age = t - st.start;
        if (age < 0 || age > 0.72) continue;
        const scale = age < 0.12 ? backOut(age / 0.12) : 1;
        const alpha = age > 0.52 ? clamp(1 - (age - 0.52) / 0.2, 0, 1) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(st.x, st.y - 14 - Math.min(8, age * 30));
        ctx.rotate(-0.1);
        ctx.scale(scale, scale);
        const text = st.text;
        ctx.font = `900 ${Math.max(14, Math.min(20, cell * 1.05))}px ${FONT}`;
        const tw = ctx.measureText(text).width;
        const bw = tw + 20;
        const bh = Math.max(24, Math.min(32, cell * 1.7));
        ctx.fillStyle = '#FFF9EF';
        ctx.strokeStyle = '#1B1B24';
        ctx.lineWidth = 3;
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FF4B4B';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 1);
        ctx.restore();
      }
    }
    this.particles.draw(ctx);
    this.drawFlyers();
  }

  /** 行驶中的车辆画在界面之上的独立画布：不会被车队卡片/车位面板挡住 */
  private drawFlyers(): void {
    const ctx = this.fxTop;
    if (!ctx || this.screen !== 'play' || !this.level) return;
    const anims: AnimState[] = [...this.bgAnims];
    if (this.anim) anims.push(this.anim);
    for (const anim of anims) {
      for (const fl of anim.flyers) {
        const age = anim.t - fl.start;
        if (age < 0 || age > fl.dur) continue;
        const k = clamp(age / fl.dur, 0, 1);
        let cx = 0;
        let cy = 0;
        let w = fl.from.w;
        let h = fl.from.h;
        let angle = 0;
        let alpha = 1;
        if (fl.mode === 'enter') {
          if (fl.route) {
            const u = smoothStep(k);
            const sp = sampleDriveRoute(fl.route, u);
            cx = sp.x;
            cy = sp.y;
            angle = sp.angle;
            const e = easeOutCubic(k);
            w = lerp(fl.from.w, fl.to.w, e);
            h = lerp(fl.from.h, fl.to.h, e);
          } else {
            const fc = rectCenter(fl.from);
            const tc = rectCenter(fl.to);
            cx = lerp(fc.x, tc.x, k);
            cy = lerp(fc.y, tc.y, k);
            w = lerp(fl.from.w, fl.to.w, k);
            h = lerp(fl.from.h, fl.to.h, k);
          }
        } else {
          // 驶出：先倒车退到横向车道（车头仍朝上），再原地打方向加速驶离画面
          const fc = rectCenter(fl.from);
          const laneY = fl.laneY ?? fc.y + 40;
          const dir = fl.dir ?? 1;
          const split = 0.3;
          if (k < split) {
            const u = smoothStep(k / split);
            cx = fc.x;
            cy = lerp(fc.y, laneY, u);
            angle = 0;
          } else {
            const v = (k - split) / (1 - split);
            const edgeX = dir < 0 ? -fl.from.w * 1.7 : this.fxW + fl.from.w * 0.7;
            const u = easeInCubic(v);
            cx = lerp(fc.x, edgeX, u);
            cy = laneY;
            angle = dir * (Math.PI / 2) * easeOutCubic(Math.min(1, v / 0.42));
            alpha = v > 0.82 ? 1 - (v - 0.82) / 0.18 : 1;
          }
          w = fl.from.w;
          h = fl.from.h;
        }
        // 车底软阴影（落在路面上，不随车身旋转）
        ctx.save();
        ctx.globalAlpha = 0.2 * alpha;
        ctx.fillStyle = '#120F24';
        ctx.beginPath();
        ctx.ellipse(cx + 2, cy + h * 0.06 + 4, w * 0.33, h * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        drawCar(ctx, -w / 2, -h / 2, w, h, { ...fl.spec, alpha });
        ctx.restore();
      }
    }
  }

  // --------------------------------------------------------------------------
  // 小工具：弹窗关闭按钮在 title/settings 下的衔接
  // --------------------------------------------------------------------------

  private markerSvg(color: ColorId): string {
    const spec = COLOR_SPECS[color];
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${spec.main}" stroke="#1B1B24" stroke-width="2"/><path d="M7 12h10" stroke="${spec.light}" stroke-width="2.4" stroke-linecap="round" opacity="0"/></svg>`;
  }
}

/** 供冒烟脚本 / 调试使用的全局引用（不暴露任何密钥） */
declare global {
  interface Window {
    __pdGame?: Game;
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}
