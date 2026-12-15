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
  applySnapshot, carSegment, clearColor, countPersons, createRun, effectiveGateCols, emptySlots,
  frontSize, pickCell, placeCar, previewClearOutcome, previewPickups, refreshQueue, slotUnlocked,
  snapshotOf,
} from './core/rules';
import { COLOR_IDS, COLOR_SPECS } from './core/types';
import type {
  ActiveCar, ActiveSession, CarDef, CellPoint, ColorId, GameEvent, LevelDef, RunSnapshot, RunState, SaveData,
} from './core/types';
import { drawCar, drawPicture, drawSilhouette, paintCarCanvas, drawWalker } from './render/atlas';
import type { CarDrawSpec } from './render/atlas';
import { drawBoard, drawEntryDots } from './render/board';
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

interface FlyerAnim {
  spec: CarDrawSpec;
  from: Rect;
  to: Rect;
  start: number;
  dur: number;
  arc: number;
  mode: 'enter' | 'exit';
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
}

interface DragState {
  pointerId: number;
  frontIndex: number;
  startX: number;
  startY: number;
  rect: Rect;
  dragging: boolean;
  ghost: HTMLCanvasElement | null;
  x: number;
  y: number;
  slotIndex: number | null;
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

function expandRect(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 };
}

function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function deepCopyActive(list: ActiveCar[]): ActiveCar[] {
  return list.map((c) => ({ ...c, segments: c.segments.map((s) => ({ ...s })) }));
}

export class Game {
  private readonly app: HTMLElement;
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly fxCanvas: HTMLCanvasElement;
  private readonly fx: CanvasRenderingContext2D | null;
  private readonly ui: HTMLElement;
  private readonly screenHost: HTMLElement;
  private readonly modalHost: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly dragLayer: HTMLElement;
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
  private selectedFront: number | null = null;
  private bonusAtStart = false;
  private elapsed = 0;
  private tutorialDismissed = false;
  private tutorialVisible = false;
  private ended = false;
  private drag: DragState | null = null;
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
    this.ui = document.createElement('div');
    this.ui.className = 'pd-ui';
    this.ui.innerHTML = `
      <div class="pd-screen-host"></div>
      <div class="pd-modal-host"></div>
      <div class="pd-toast" role="status" aria-live="polite"></div>
      <div class="pd-drag-layer"></div>
    `;
    app.append(this.bgCanvas, this.fxCanvas, this.ui);
    this.fx = this.fxCanvas.getContext('2d');
    const screenHost = this.ui.querySelector<HTMLElement>('.pd-screen-host');
    const modalHost = this.ui.querySelector<HTMLElement>('.pd-modal-host');
    const toastEl = this.ui.querySelector<HTMLElement>('.pd-toast');
    const dragLayer = this.ui.querySelector<HTMLElement>('.pd-drag-layer');
    if (!screenHost || !modalHost || !toastEl || !dragLayer) throw new Error('pd ui init failed');
    this.screenHost = screenHost;
    this.modalHost = modalHost;
    this.toastEl = toastEl;
    this.dragLayer = dragLayer;

    const loaded = this.store.load();
    this.save = loaded.save;
    if (loaded.resetNotice) this.queueToast(T.saveResetNotice);
    if (this.store.isMemoryOnly) this.queueToast(T.saveMemoryOnly);

    this.stage = new Stage(this.bgCanvas, 'twilight');
    this.mapChapter = Math.min(3, Math.ceil(nextPlayLevel(this.save) / 20));

    // 全局事件
    this.ui.addEventListener('click', this.onUiClick);
    this.ui.addEventListener('pointerdown', this.onUiPointerDown);
    window.addEventListener('pointerdown', this.onFirstGesture, { capture: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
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
    if (this.fx) this.fx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    window.removeEventListener('pointerdown', this.onFirstGesture, { capture: true });
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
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
    this.anim = null;
    this.selectedFront = null;
    this.drag = null;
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
    const pic = getPicture('rice_ball');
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
            <canvas class="pd-title-canvas" data-title-pic="${pic ? pic.id : 'rice_ball'}"></canvas>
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
      { id: 'taxi', name: T.skinTaxi, desc: `车顶小灯箱 + 棋盘格腰线 · ${SKIN_PRICES.taxi} 金币` },
      { id: 'ambulance', name: T.skinAmbulance, desc: `车顶小警灯 + 车侧十字标 · ${T.skinLockedGallery}` },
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
    this.anim = null;
    this.drag = null;
    this.selectedFront = null;
    this.ended = false;
    this.tutorialDismissed = false;
    this.tutorialVisible = false;
    this.elapsed = 0;
    this.undoSnapshot = null;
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
      <div class="pd-screen pd-play" data-orient="landscape">
        <header class="pd-topbar">
          <button class="pd-icon-btn" data-action="settings" data-from="play" aria-label="${T.settings}">${icon('gear')}</button>
          <div class="pd-level-badge" data-el="badge">${T.levelBadge(this.level ? this.level.id : 1)}</div>
          <div class="pd-top-right">
            ${this.coinPill()}
            <button class="pd-icon-btn" data-action="pause" aria-label="${T.pause}">${icon('pause')}</button>
          </div>
        </header>
        <div class="pd-board-wrap" data-action="board-blank"></div>
        <div class="pd-slots" role="group" aria-label="车位"></div>
        <div class="pd-ctrl-row">
          <button class="pd-pill pd-speed" data-action="speed" aria-pressed="false">
            ${icon('bolt')}<span class="pd-speed-text">${T.speedLabel}</span><span class="pd-speed-state">${T.speedOff}</span><i class="pd-switch" aria-hidden="true"></i>
          </button>
          <button class="pd-pill pd-queue-pill" data-action="queue"></button>
        </div>
        <div class="pd-queue-panel">
          <div class="pd-front" role="group" aria-label="前排车辆"></div>
          <div class="pd-preview" data-action="queue" role="button" tabindex="0" aria-label="${T.queueDrawerTitle}"></div>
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

  private updatePlayDom(): void {
    if (this.screen !== 'play' || !this.level || !this.run) return;
    const play = this.playEl();
    if (!play) return;
    const badge = play.querySelector<HTMLElement>('[data-el="badge"]');
    if (badge) badge.textContent = T.levelBadge(this.level.id);
    this.renderSlots();
    this.renderQueue();
    this.renderHudBits();
    // 车位 DOM 刚重建：同步一次几何，拖拽落点判定与棋盘绘制都以它为唯一来源
    this.measureLayout();
    this.renderTutorialUi();
  }

  private visualActive(): ActiveCar[] {
    return this.anim ? this.anim.active : (this.run?.active ?? []);
  }

  private visualQueue(): CarDef[] {
    return this.anim ? this.anim.queue : (this.run?.queue ?? []);
  }

  private selectedCar(): CarDef | null {
    if (this.selectedFront === null || !this.run) return null;
    const front = Math.min(frontSize(this.level as LevelDef), this.run.queue.length);
    if (this.selectedFront < 0 || this.selectedFront >= front) return null;
    return this.run.queue[this.selectedFront] ?? null;
  }

  private renderSlots(): void {
    if (!this.level || !this.run) return;
    const slotsEl = this.screenHost.querySelector<HTMLElement>('.pd-slots');
    if (!slotsEl) return;
    const active = this.visualActive();
    const canSelect = this.canInteract() && this.selectedFront !== null && !this.drag?.dragging;
    const bonusStars = chapterStats(this.save, this.level.chapter).stars;
    const selCar = this.selectedCar();
    const selSeg = selCar ? carSegment(selCar, 0) : null;
    let html = '';
    this.level.slots.forEach((slot, i) => {
      const unlocked = slotUnlocked(slot, this.run!.bonusUnlocked);
      if (!unlocked) {
        html += `<button class="pd-slot pd-slot--locked" data-action="slot" data-slot-index="${i}" aria-label="${T.slotLocked(bonusStars)}">
          ${icon('lock')}
          <span class="pd-slot-lock-text">${T.slotLockedShort}</span>
          <span class="pd-slot-lock-sub">${T.slotLockedSub(bonusStars)}</span>
        </button>`;
        return;
      }
      const ac = active.find((c) => c.slotId === slot.id);
      const gateDots = slot.gate.map((_, gi) => `<i style="--gi:${gi}"></i>`).join('');
      if (ac) {
        const spec = this.carSpecFromActive(ac);
        const label = T.slotOccupied(i + 1, COLOR_CN[spec.colors[0]] ?? '', ac.remaining);
        html += `<button class="pd-slot pd-slot--occupied" data-action="slot" data-slot-index="${i}" aria-label="${label}" style="--car-color:${COLOR_SPECS[spec.colors[0]].main}">
          <canvas class="pd-slot-canvas" data-slot-canvas="${i}"></canvas>
          <span class="pd-slot-dots" aria-hidden="true">${gateDots}</span>
        </button>`;
      } else {
        const hover = this.drag?.dragging && this.drag.slotIndex === i;
        const target = canSelect || (this.drag?.dragging && this.drag.slotIndex === null) || (this.drag?.dragging && this.drag.slotIndex === i);
        const preview = selCar && selSeg ? previewPickups(this.run!, this.level!, this.selectedFront!, slot.id) : null;
        const showBubble = preview !== null && !this.save.settings.expert;
        const empty = `空车位 ${i + 1}，点击放车`;
        html += `<button class="pd-slot pd-slot--empty${target ? ' is-target' : ''}${hover ? ' is-hover' : ''}" data-action="slot" data-slot-index="${i}" aria-label="${empty}"${canSelect ? '' : ''}>
          ${showBubble ? `<span class="pd-bubble${preview === 0 ? ' is-zero' : ''}">${preview === 0 ? T.previewBlocked : T.previewPickups(preview)}</span>` : ''}
          <span class="pd-slot-dots" aria-hidden="true">${gateDots}</span>
        </button>`;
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
  }

  private renderQueue(): void {
    if (!this.level || !this.run) return;
    const frontEl = this.screenHost.querySelector<HTMLElement>('.pd-front');
    const previewEl = this.screenHost.querySelector<HTMLElement>('.pd-preview');
    if (!frontEl || !previewEl) return;
    const queue = this.visualQueue();
    const frontN = Math.min(frontSize(this.level), queue.length);
    const active = this.anim !== null;
    let frontHtml = '';
    for (let i = 0; i < frontN; i += 1) {
      const car = queue[i];
      const seg = carSegment(car, 0);
      const sel = i === this.selectedFront;
      const colorCn = COLOR_CN[seg.color] ?? '';
      frontHtml += `<button class="pd-card${sel ? ' is-selected' : ''}" data-front-index="${i}" aria-pressed="${sel}" aria-label="第 ${i + 1} 辆车：${colorCn}色，剩余 ${seg.cap}"${active ? ' disabled' : ''}>
        <canvas class="pd-card-canvas" data-front-canvas="${i}"></canvas>
      </button>`;
    }
    frontEl.innerHTML = frontHtml;
    let previewHtml = '';
    const previewCars = queue.slice(frontN, frontN + 4);
    previewCars.forEach((_car, i) => {
      previewHtml += `<div class="pd-card pd-card--preview" data-preview-index="${i}"><canvas class="pd-card-canvas" data-preview-canvas="${i}"></canvas></div>`;
    });
    if (previewCars.length === 0) previewHtml = `<span class="pd-preview-empty">${T.queuePill(queue.length)}</span>`;
    previewEl.innerHTML = previewHtml;
    frontEl.querySelectorAll<HTMLCanvasElement>('canvas[data-front-canvas]').forEach((cv) => {
      const i = Number(cv.dataset.frontCanvas);
      const car = queue[i];
      if (!car) return;
      const r = cv.getBoundingClientRect();
      paintCarCanvas(cv, r.width || 70, r.height || 70, this.carSpecFromDef(car), this.fxDpr);
    });
    previewEl.querySelectorAll<HTMLCanvasElement>('canvas[data-preview-canvas]').forEach((cv) => {
      const i = Number(cv.dataset.previewCanvas);
      const car = previewCars[i];
      if (!car) return;
      const r = cv.getBoundingClientRect();
      paintCarCanvas(cv, r.width || 70, r.height || 70, this.carSpecFromDef(car), this.fxDpr);
    });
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
    const availH = Math.max(40, wr.height - pad * 2);
    const cell = Math.max(6, Math.floor(Math.min(availW / lv.grid.w, availH / lv.grid.h) * 2) / 2);
    const bw = cell * lv.grid.w;
    const bh = cell * lv.grid.h;
    const board: Rect = {
      x: wr.left + (wr.width - bw) / 2,
      y: wr.top + (wr.height - bh) / 2,
      w: bw,
      h: bh,
    };
    const slotRects: Rect[] = [];
    this.screenHost.querySelectorAll<HTMLElement>('.pd-slot').forEach((el) => {
      const r = el.getBoundingClientRect();
      slotRects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    });
    this.layout = { board, cell, slots: slotRects };
  }

  private canInteract(): boolean {
    if (this.screen !== 'play' || !this.run || !this.level) return false;
    if (this.modal || this.paused || this.anim || this.ended) return false;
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
  // 选中 / 可达高亮
  // --------------------------------------------------------------------------

  private computeSelectHighlights(): Set<string> | null {
    if (this.selectedFront === null || !this.run || !this.level || !this.canInteract()) return null;
    const car = this.selectedCar();
    if (!car) return null;
    const seg = carSegment(car, 0);
    const out = new Set<string>();
    for (const slot of emptySlots(this.run, this.level)) {
      const clone = this.run.board.map((row) => row.slice());
      const cols = effectiveGateCols(this.level, slot);
      for (let i = 0; i < seg.cap; i += 1) {
        const pc = pickCell(clone, cols, seg.color);
        if (!pc) break;
        out.add(`${pc.x},${pc.y}`);
        clone[pc.y][pc.x] = null;
      }
    }
    return out;
  }

  private onCardTap(frontIndex: number): void {
    if (!this.canInteract()) return;
    if (this.selectedFront === frontIndex) {
      this.selectedFront = null;
      this.sfx.play('ui_back');
    } else {
      this.selectedFront = frontIndex;
      this.sfx.play('car_select');
    }
    this.renderSlots();
    this.renderQueue();
    this.playDirty = true;
  }

  private clearSelection(): void {
    if (this.selectedFront === null) return;
    this.selectedFront = null;
    this.renderSlots();
    this.renderQueue();
    this.playDirty = true;
  }

  // --------------------------------------------------------------------------
  // 指针拖拽
  // --------------------------------------------------------------------------

  private findCardFromEvent(e: Event): HTMLElement | null {
    const target = e.target as HTMLElement | null;
    return target?.closest<HTMLElement>('.pd-card[data-front-index]') ?? null;
  }

  private onUiPointerDown = (e: PointerEvent): void => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const card = this.findCardFromEvent(e);
    if (!card) return;
    if (!this.canInteract()) return;
    const idx = Number(card.dataset.frontIndex);
    if (!Number.isInteger(idx)) return;
    const r = card.getBoundingClientRect();
    e.preventDefault();
    this.drag = {
      pointerId: e.pointerId,
      frontIndex: idx,
      startX: e.clientX,
      startY: e.clientY,
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      dragging: false,
      ghost: null,
      x: e.clientX,
      y: e.clientY,
      slotIndex: null,
    };
  };

  private beginDrag(drag: DragState): void {
    drag.dragging = true;
    this.selectedFront = null;
    const ghost = document.createElement('canvas');
    const r = drag.rect;
    const w = Math.round(r.w * 1.06);
    const h = Math.round(r.h * 1.06);
    ghost.className = 'pd-drag-ghost';
    ghost.style.width = `${w}px`;
    ghost.style.height = `${h}px`;
    const run = this.run;
    if (run) {
      const car = run.queue[drag.frontIndex];
      if (car) paintCarCanvas(ghost, w, h, this.carSpecFromDef(car), this.fxDpr);
    }
    this.dragLayer.append(ghost);
    drag.ghost = ghost;
    this.renderSlots();
    this.renderQueue();
    this.sfx.play('car_select');
  }

  private updateDragPosition(drag: DragState): void {
    if (!drag.ghost) return;
    const r = drag.rect;
    const dx = clamp(drag.x - r.x - r.w / 2, -r.w, r.w);
    const dy = clamp(drag.y - r.y - r.h / 2, -r.h, r.h);
    drag.ghost.style.left = `${r.x + dx}px`;
    drag.ghost.style.top = `${r.y + dy}px`;
  }

  private findDropSlot(x: number, y: number): number | null {
    if (!this.layout || !this.level || !this.run) return null;
    let best: { idx: number; dist: number } | null = null;
    this.level.slots.forEach((slot, i) => {
      const r = this.layout!.slots[i];
      if (!r) return;
      if (!slotUnlocked(slot, this.run!.bonusUnlocked)) return;
      if (this.run!.active.some((c) => c.slotId === slot.id)) return;
      const ex = expandRect(r, 12);
      if (!pointInRect(x, y, ex)) return;
      const c = rectCenter(r);
      const dist = Math.hypot(x - c.x, y - c.y);
      if (!best || dist < best.dist) best = { idx: i, dist };
    });
    return best ? (best as { idx: number; dist: number }).idx : null;
  }

  private onPointerMove = (e: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.dragging) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
        this.beginDrag(drag);
      } else {
        return;
      }
    }
    this.updateDragPosition(drag);
    const slotIdx = this.findDropSlot(e.clientX, e.clientY);
    if (slotIdx !== drag.slotIndex) {
      drag.slotIndex = slotIdx;
      this.renderSlots();
      this.playDirty = true;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    this.drag = null;
    if (!drag.dragging) {
      this.onCardTap(drag.frontIndex);
      return;
    }
    const ghost = drag.ghost;
    const slotIdx = drag.slotIndex;
    if (slotIdx !== null && ghost) {
      // 放置
      const slot = this.level?.slots[slotIdx];
      if (slot && this.canInteract()) {
        this.removeGhost(ghost);
        this.applyPlace(drag.frontIndex, slotIdx, drag.rect);
        return;
      }
    }
    // 无效落点：回弹 + 轻反馈
    if (ghost) {
      ghost.classList.add('is-bouncing');
      ghost.style.left = `${drag.rect.x + (drag.rect.w - ghost.offsetWidth) / 2}px`;
      ghost.style.top = `${drag.rect.y + (drag.rect.h - ghost.offsetHeight) / 2}px`;
      const ghostRef = ghost;
      this.setTimer(() => ghostRef.remove(), 180);
    }
    if (slotIdx !== null || this.hoveringAnySlot(drag.x, drag.y)) this.sfx.play('car_invalid');
    this.renderSlots();
    this.renderQueue();
    this.playDirty = true;
  };

  private onPointerCancel = (e: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    this.drag = null;
    if (drag.ghost) drag.ghost.remove();
    this.renderSlots();
    this.renderQueue();
    this.playDirty = true;
  };

  private hoveringAnySlot(x: number, y: number): boolean {
    if (!this.layout) return false;
    return this.layout.slots.some((r) => pointInRect(x, y, expandRect(r, 12)));
  }

  private removeGhost(ghost: HTMLCanvasElement): void {
    ghost.remove();
  }

  // --------------------------------------------------------------------------
  // 放车 / 消除 / 刷新 动作与动画时间线
  // --------------------------------------------------------------------------

  private applyPlace(frontIndex: number, slotIndex: number, sourceRect: Rect | null): void {
    if (!this.canInteract() || !this.level || !this.run) return;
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
    this.selectedFront = null;
    this.playEl()?.classList.add('is-busy');
    this.startResolveAnim(pre, res.events, slot.id, sourceRect, frontIndex);
    this.updatePlayDom();
    this.playDirty = true;
  }

  private slotCarRect(slotIndex: number): Rect {
    const r = this.layout?.slots[slotIndex] ?? { x: 0, y: 0, w: 48, h: 48 };
    return { x: r.x + r.w * 0.06, y: r.y + r.h * 0.06, w: r.w * 0.88, h: r.h * 0.88 };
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
    };
  }

  /** 处理稳定事件（pick / segment / full），返回最新 cursor；调用前 cursor 为当前时间 */
  private scheduleStabilize(anim: AnimState, events: GameEvent[], cursorIn: number, factor: number, emitEvents: boolean): number {
    let cursor = cursorIn;
    const carBusy = new Map<string, number>();
    const interval = Math.max(0.04, 0.09 * factor);
    const exitDur = Math.max(0.12, 0.4 * factor);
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
        anim.steps.push({
          t: start,
          fn: () => {
            const pmx = boardRect.x + (evCopy.x + 0.5) * cell;
            const pmy = boardRect.y + (evCopy.y + 0.5) * cell;
            if (anim.board[evCopy.y] && anim.board[evCopy.y][evCopy.x] === evCopy.color) anim.board[evCopy.y][evCopy.x] = null;
            const car = anim.active.find((c) => c.carId === evCopy.carId);
            if (car) car.remaining = evCopy.remaining;
            if (emitEvents) {
              emit.wake(this.particles, pmx, pmy, cell, evCopy.color);
              this.sfx.play('board_tick');
            }
            this.renderSlots();
          },
        });
        cursor = start + interval;
      } else if (ev.type === 'segment') {
        const t = cursor + 0.02;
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
              const dir = slotIdx < Math.floor((this.level?.slots.length ?? 2) / 2) ? -1 : 1;
              const to: Rect = {
                x: dir < 0 ? -slotRect.w * 1.6 : this.fxW + slotRect.w * 0.6,
                y: slotRect.y - 12,
                w: slotRect.w,
                h: slotRect.h,
              };
              anim.flyers.push({ spec, from: slotRect, to, start: tFull, dur: exitDur, arc: 26, mode: 'exit' });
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
    const anim = this.newAnim('resolve', pre);
    const enterDur = Math.max(0.12, 0.35 * factor);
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
      anim.flyers.push({ spec, from, to, start: 0, dur: enterDur, arc: 48, mode: 'enter' });
      anim.end = Math.max(anim.end, enterDur);
      anim.steps.push({
        t: 0,
        fn: () => {
          this.sfx.play('car_select');
          this.renderQueue();
        },
      });
      anim.steps.push({
        t: enterDur,
        fn: () => {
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
    this.anim = anim;
    this.animDone = () => this.finishAnim(anim);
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
    this.anim = anim;
    this.animDone = () => this.finishAnim(anim);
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
    this.animDone = () => this.finishAnim(anim);
  }

  private animDone: (() => void) | null = null;

  private finishAnim(anim: AnimState): void {
    if (this.anim === anim) this.anim = null;
    this.animDone = null;
    const play = this.playEl();
    play?.classList.remove('is-busy');
    this.screenHost.querySelector('.pd-queue-panel')?.classList.remove('is-shuffling');
    this.selectedFront = null;
    if (this.screen !== 'play' || !this.run) return;
    this.measureLayout();
    this.updatePlayDom();
    this.playDirty = true;
    if (!this.level) return;
    if (this.run.phase === 'win') this.handleWin();
    else if (this.run.phase === 'fail') this.handleFail();
  }

  private stepAnim(dt: number): void {
    const anim = this.anim;
    if (!anim) return;
    anim.t += dt;
    while (anim.nextStep < anim.steps.length && anim.steps[anim.nextStep].t <= anim.t) {
      const step = anim.steps[anim.nextStep];
      anim.nextStep += 1;
      step.fn();
      if (this.anim !== anim) return;
    }
    if (anim.t >= anim.end && anim.nextStep >= anim.steps.length) {
      const done = this.animDone;
      if (done) done();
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
    this.selectedFront = null;
    this.elapsed = 0;
    this.ended = false;
    const run = this.createInitialRun(this.level);
    run.resetUsed = this.session!.resetUsed;
    run.undoUsed = this.session!.undoUsed;
    run.undoCount = this.session!.undoCount;
    this.run = run;
    this.modal = null;
    this.paused = false;
    this.anim = null;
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
    this.selectedFront = null;
    this.elapsed = 0;
    this.ended = false;
    const run = this.createInitialRun(this.level);
    run.resetUsed = true;
    run.undoUsed = this.session!.undoUsed;
    run.undoCount = this.session!.undoCount;
    this.run = run;
    this.modal = null;
    this.paused = false;
    this.anim = null;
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
    this.anim = null;
    this.selectedFront = null;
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
    this.anim = null;
    this.undoSnapshot = null;
    this.selectedFront = null;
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
    this.selectedFront = null;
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
    this.selectedFront = null;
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
    this.selectedFront = null;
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
    const front = Math.min(frontSize(this.level), q.length);
    const row = (car: CarDef, i: number): string => {
      const seg = carSegment(car, 0);
      const tag = i < front ? `<em>${T.queueDrawerFront}</em>` : `<em>#${i + 1}</em>`;
      const colorName = car.kind === 'double' && car.segments ? `${COLOR_CN[car.segments[0].color]}→${COLOR_CN[car.segments[1].color]}` : `${COLOR_CN[seg.color] ?? ''}色`;
      return `<div class="pd-queue-row${i < front ? ' is-front' : ''}">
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

  private onUiClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // 键盘触发的卡片点击（Enter/Space）
    const card = target.closest<HTMLElement>('.pd-card[data-front-index]');
    if (card && e.detail === 0) {
      this.onCardTap(Number(card.dataset.frontIndex));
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
      case 'slot': {
        const idx = Number(ds.slotIndex);
        this.onSlotActivate(idx);
        break;
      }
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
        this.anim = null;
        this.undoSnapshot = null;
        this.selectedFront = null;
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
      case 'board-blank':
        if (this.canInteract() && this.selectedFront !== null) this.clearSelection();
        break;
      default:
        break;
    }
  };

  private onSlotActivate(index: number): void {
    if (!this.level || !this.run) return;
    const slot = this.level.slots[index];
    if (!slot) return;
    if (!slotUnlocked(slot, this.run.bonusUnlocked)) {
      const stars = chapterStats(this.save, this.level.chapter).stars;
      this.showToast(T.slotLocked(stars));
      this.sfx.play('ui_back');
      return;
    }
    if (!this.canInteract()) return;
    if (this.selectedFront === null) return;
    const occupied = this.run.active.some((c) => c.slotId === slot.id);
    if (occupied) {
      this.sfx.play('car_invalid');
      return;
    }
    const cardEl = this.screenHost.querySelector<HTMLElement>(`.pd-card[data-front-index="${this.selectedFront}"]`);
    const r = cardEl?.getBoundingClientRect();
    const sourceRect: Rect | null = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
    const frontIndex = this.selectedFront;
    this.applyPlace(frontIndex, index, sourceRect);
  }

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
    if (this.screen === 'play' && this.canInteract() && key >= '1' && key <= '4') {
      const idx = Number(key) - 1;
      if (this.run && idx < Math.min(frontSize(this.level as LevelDef), this.run.queue.length)) {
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
      const running = this.anim && !this.paused && !(this.modal?.kind === 'pause');
      if (running) this.stepAnim(dt);
      this.particles.update(this.paused ? 0 : dt);
      // 选中车辆/拖拽时的重绘
      const activeDraw = Boolean(this.anim) || this.particles.activeCount() > 0 || Boolean(this.drag?.dragging) || this.playDirty;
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
    if (this.screen !== 'play' || !this.level || !this.run || !this.layout) return;
    const { board: boardRect, cell } = this.layout;
    const anim = this.anim;
    const board = anim ? anim.board : this.run.board;
    let highlighted: Set<string> | null = null;
    if (this.modal?.kind === 'clear') highlighted = this.modalPreviewHighlight;
    else if (!anim) highlighted = this.computeSelectHighlights();
    const theme = this.currentTheme();
    const plate = theme === 'candy' ? 'rgba(27,27,36,0.07)' : theme === 'neon' ? 'rgba(245,239,255,0.06)' : null;
    const glow = theme === 'neon' ? 'rgba(245,239,255,0.4)' : null;
    drawBoard(ctx, {
      board,
      rect: boardRect,
      cell,
      dpr: this.fxDpr,
      highlighted: highlighted ?? undefined,
      colorBlind: this.save.settings.colorBlind,
      plate,
      glow,
    });
    // 选中车辆的入口标记 + 计划清除的保留（仅 idle 且未在动画/弹窗时）
    const selCar = !anim && this.selectedFront !== null && this.canInteract() ? this.selectedCar() : null;
    if (selCar && this.run) {
      const seg = carSegment(selCar, 0);
      const spec = COLOR_SPECS[seg.color];
      for (const slot of emptySlots(this.run, this.level)) {
        drawEntryDots(ctx, boardRect, cell, effectiveGateCols(this.level, slot), seg.color, spec.main, 1);
      }
    }

    if (anim) {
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
      // 飞车
      for (const fl of anim.flyers) {
        const age = t - fl.start;
        if (age < 0 || age > fl.dur) continue;
        const k = clamp(age / fl.dur, 0, 1);
        const fc = rectCenter(fl.from);
        const tc = rectCenter(fl.to);
        let x = 0;
        let y = 0;
        let w = 0;
        let h = 0;
        let alpha = 1;
        if (fl.mode === 'enter') {
          const e = easeOutCubic(k);
          x = fc.x + (tc.x - fc.x) * e;
          y = fc.y + (tc.y - fc.y) * e - Math.sin(e * Math.PI) * fl.arc;
          w = fl.from.w + (fl.to.w - fl.from.w) * e;
          h = fl.from.h + (fl.to.h - fl.from.h) * e;
          alpha = 1;
        } else {
          const e = easeInCubic(k);
          x = fc.x + (tc.x - fc.x) * e;
          y = fc.y + (tc.y - fc.y) * e - Math.sin(k * Math.PI) * fl.arc;
          w = fl.from.w;
          h = fl.from.h;
          alpha = 1 - 0.35 * k;
        }
        drawCar(ctx, x - w / 2, y - h / 2, w, h, { ...fl.spec, alpha });
      }
    }
    this.particles.draw(ctx);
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
