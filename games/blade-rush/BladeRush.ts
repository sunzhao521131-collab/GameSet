import * as THREE from 'three';
import { strings } from '@/strings';
import type { GameContext, GameModule } from '@/mountGame';
import {
  BOSS_SEGMENT_ROUND,
  GEM_SCORE,
  HIT_STAGGER_TIME,
  JUMP_DISTANCE,
  LEVEL_COUNT,
  LEVEL_NAMES,
  MAX_HP,
  MAX_LEVEL,
  ROUNDS_PER_STAGE,
  SHOP_ENTRIES,
  advanceSegment,
  applyGateEffect,
  bossScore,
  clampLane,
  createRun,
  createRunAtLevel,
  damageRun,
  enemyChainDuration,
  enemyHitLevelLoss,
  enemyScore,
  enterNextStage,
  formatScore,
  gateScore,
  generateSegment,
  getSkin,
  hexColor,
  killEnemyLevel,
  loadSave,
  recordStageClear,
  startLevelOffsetFrom,
  trySelectOrBuy,
  unlockStatusFor,
  writeSave,
  type RunState,
  type SaveData,
  type Segment,
  type ShopTab,
  type StageUnlockResult,
  type TrackEvent,
} from './core';
import { World, type WorldFrame } from './world';
import { Sfx } from './Sfx';
import './style.css';

const SWIPE_THRESHOLD = 28;
const CHAIN_SLOW = 0.62;
const BOSS_HIT_TIMES: readonly number[] = [0.15, 0.38, 0.61, 0.84, 1.07];
const BOSS_DEFEAT_TIME = 1.25;
const BOSS_END_TIME = 2.35;
const BOSS_LOSE_HIT_TIMES: readonly number[] = [0.22, 0.62];
const BOSS_LOSE_CHARGE_TIME = 0.98;
const BOSS_LOSE_SLAM_TIME = 1.38;
const BOSS_LOSE_END_TIME = 2.9;
/** 奖励面板 / 皮肤面板出现后，键盘快捷继续的防误触延迟（秒） */
const REWARD_READY_DELAY = 0.35;
const SKIN_READY_DELAY = 0.3;
const AD_TIP_MS = 1500;
const FREE_BOOST_LEVELS = 999;
const MAX_OFFLINE_MINUTES = 240;

type Mode = 'ready' | 'run' | 'boss' | 'dead' | 'reward' | 'skin';
type FlashTone = 'up' | 'gem' | 'boss' | 'hit';
type BannerTone = 'normal' | 'clear' | 'boss';
type UpgradeKind = 'start' | 'offline' | 'boss';

interface UpgradeCardRefs {
  readonly btn: HTMLButtonElement;
  readonly value: HTMLElement;
  readonly cost: HTMLElement;
}

const ICON_GEM =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 4h14l6 8-13 16L3 12z" fill="#ff4fa3" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M9 4h14l6 8H3z" fill="#ff8ccb"/><path d="M3 12h10l3 16z" fill="#ff3d9a"/><path d="M13 12h7l-4 16z" fill="#ff5fb0"/><path d="M20 12h9l-13 16z" fill="#d61c7a"/><path d="M10.5 5.5h6.5l-3 5.2H6.8z" fill="#fff" opacity=".9"/><circle cx="12.4" cy="10.2" r="1.5" fill="#fff"/></svg>';
const ICON_BOSS =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.6c-1.6 2.2-1.3 5 .7 6.7.8.7 1.8.2 1.8-.9V5.2C6.5 4 5.3 3.1 4 2.6z" fill="#ffb347" stroke="#3a1640" stroke-width="1.2" stroke-linejoin="round"/><path d="M20 2.6c1.6 2.2 1.3 5-.7 6.7-.8.7-1.8.2-1.8-.9V5.2c0-1.2 1.2-2.1 2.5-2.6z" fill="#ffb347" stroke="#3a1640" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 10.6C6 6.6 8.7 4.6 12 4.6s6 2 6 6c0 2.4-.8 3.8-2 4.7v3.6h-2.3v-2.2h-1.4v2.2H11.3v-2.2H9.9v2.2H7.6v-3.6c-1.2-.9-2-2.3-2-4.7z" fill="#ffe8c4" stroke="#3a1640" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.2 9.2l2.6 1.2M15.8 9.2l-2.6 1.2" stroke="#3a1640" stroke-width="1.6" stroke-linecap="round"/><circle cx="9.6" cy="11.4" r="1.3" fill="#3a1640"/><circle cx="14.4" cy="11.4" r="1.3" fill="#3a1640"/><path d="M10.8 14.4h2.4l-1.2 1.6z" fill="#3a1640"/></svg>';
const ICON_SOUND =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="br-wave" d="M16 8c2 2 2 6 0 8M18.5 5.5c3.5 3.5 3.5 9.5 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="br-mute-slash" d="M5 5l14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const ICON_CLOSE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const ICON_ARROW_LEFT =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_ARROW_RIGHT =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_HEART =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.8S4.7 16.4 2.9 11.9C1.5 8.4 3.6 4.8 7.2 4.8c2 0 3.8 1.1 4.8 2.9 1-1.8 2.8-2.9 4.8-2.9 3.6 0 5.7 3.6 4.3 7.1C19.3 16.4 12 20.8 12 20.8z" fill="currentColor" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><ellipse cx="8.2" cy="8.7" rx="2.2" ry="1.4" transform="rotate(-28 8.2 8.7)" fill="#fff" opacity=".7"/></svg>';
const ICON_FINGER =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M25 30V15c0-4.2 2.7-6.8 5.8-6.8S36.5 10.8 36.5 15v11.2l1.6-.3c3.2-.6 5.8 1.1 6.4 4l.5 2.2c.7-.2 1.4-.3 2.2-.3 2.8 0 4.9 1.8 5.4 4.5l1.3 8.2c1.2 7.4-3.8 13.5-11.2 13.5h-8.4c-5.4 0-9.8-2.6-12.3-7.2l-6.6-12.4c-1.6-3.1-.5-6.7 2.6-7.8 2.5-.9 5 .3 6.4 2.6l2.6 4.2z" fill="#fff" stroke="#152b68" stroke-width="3.6" stroke-linejoin="round"/><path d="M25 30V15c0-4.2 2.7-6.8 5.8-6.8S36.5 10.8 36.5 15v13" fill="none" stroke="#9fdcff" stroke-width="2.6" stroke-linecap="round"/><path d="M43 30.2c1.8-1.2 3.8-1.2 5.4.1M38 39.5c2.4-1.4 5-1.6 7.6-.7" fill="none" stroke="#152b68" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><path d="M19 35.5l-3 1.2M16 30l-3 .6" stroke="#ffd93d" stroke-width="2.8" stroke-linecap="round"/></svg>';
const ICON_GEAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 2.5h3.6l.5 2.4 1.7.7 2-1.3 2.5 2.5-1.3 2 .7 1.7 2.4.5v3.6l-2.4.5-.7 1.7 1.3 2-2.5 2.5-2-1.3-1.7.7-.5 2.4h-3.6l-.5-2.4-1.7-.7-2 1.3-2.5-2.5 1.3-2-.7-1.7-2.4-.5v-3.6l2.4-.5.7-1.7-1.3-2 2.5-2.5 2 1.3 1.7-.7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const ICON_AD_RING =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M19.8 3.4v4.8H15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_BADGE_UP =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ff3b4e"/><path d="M12 5.5l5.5 6h-3.3v6.5h-4.4V11.5H6.5z" fill="#fff"/></svg>';
const ICON_UPGRADE_START =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="19" cy="14" r="7" fill="#4aa8ff"/><path d="M7 40c0-8 5.4-13 12-13s12 5 12 13z" fill="#2f86ff"/><path d="M33 36V18" stroke="#38d46a" stroke-width="5" stroke-linecap="round"/><path d="M25.5 25.5L33 17l7.5 8.5" fill="none" stroke="#38d46a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_UPGRADE_OFFLINE =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="21" cy="25" r="14" fill="#eaf4ff" stroke="#3d7bd9" stroke-width="3"/><path d="M21 16v9l6 4" fill="none" stroke="#2d5fb8" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M37 22l6 6-6 12-6-12z" fill="#ff5fb0" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M31 28h12" stroke="#ffd1e8" stroke-width="1.6"/></svg>';
const ICON_UPGRADE_BOSS =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 13c-2.5 4-2 9 1 12 1.5 1.3 3.2.4 3.2-1.6V17c0-2.2-2.2-3.8-4.2-4z" fill="#b3202f" stroke="#4a0d16" stroke-width="1.6"/><path d="M37 13c2.5 4 2 9-1 12-1.5 1.3-3.2.4-3.2-1.6V17c0-2.2 2.2-3.8 4.2-4z" fill="#b3202f" stroke="#4a0d16" stroke-width="1.6"/><path d="M12 27c0-7.5 5.4-12 12-12s12 4.5 12 12c0 4.5-1.6 7.2-4 9v4.5h-4.2v-3.2h-2.6v3.2h-3.4v-3.2h-2.6v3.2H15v-4.5c-2.4-1.8-3-4.5-3-9z" fill="#ff5a4d" stroke="#4a0d16" stroke-width="1.8" stroke-linejoin="round"/><path d="M17 25l4.6 2.2M31 25l-4.6 2.2" stroke="#4a0d16" stroke-width="2.4" stroke-linecap="round"/><circle cx="19.4" cy="29" r="2" fill="#4a0d16"/><circle cx="28.6" cy="29" r="2" fill="#4a0d16"/><path d="M21.5 34h5l-2.5 3z" fill="#4a0d16"/><path d="M40 7l1.6 3.6 3.9.4-3 2.7.9 3.8-3.4-2.1-3.4 2.1.9-3.8-3-2.7 3.9-.4z" fill="#ffe36e" stroke="#a86a00" stroke-width="1"/></svg>';
const ICON_SKIN_URL = new URL('./assets/icon-skin.svg', import.meta.url).href;
const ICON_WEAPON_URL = new URL('./assets/icon-weapon.svg', import.meta.url).href;
const ICON_COLOR_URL = new URL('./assets/icon-color.svg', import.meta.url).href;

/** 皮肤面板的角色剪影（净室原创双刃战士，深色剪影 + 皮肤色点缀） */
const HERO_PORTRAIT_SVG =
  '<svg viewBox="0 0 100 100" aria-hidden="true">' +
  '<path d="M36 44 C30 54 26 64 24 72 Q37 68 50 70 Q63 68 76 72 C74 64 70 54 64 44 Z" fill="#0a1420"/>' +
  '<path d="M40 48 C31 49 22 52 15 56 C22 59 31 56 39 53 Z" style="fill:var(--hero-scarf,#ffd166)"/>' +
  '<path d="M60 48 C69 49 78 52 85 56 C78 59 69 56 61 53 Z" style="fill:var(--hero-scarf,#ffd166)"/>' +
  '<rect x="39" y="68" width="9" height="16" rx="4.5" fill="#111827"/>' +
  '<rect x="52" y="68" width="9" height="16" rx="4.5" fill="#111827"/>' +
  '<rect x="37.5" y="79" width="12" height="10" rx="5" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<rect x="50.5" y="79" width="12" height="10" rx="5" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<rect x="37" y="46" width="26" height="29" rx="11" fill="#111827"/>' +
  '<rect x="40" y="63" width="20" height="4" rx="2" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<rect x="28" y="47" width="8" height="20" rx="4" transform="rotate(35 32 57)" fill="#111827"/>' +
  '<rect x="64" y="47" width="8" height="20" rx="4" transform="rotate(-35 68 57)" fill="#111827"/>' +
  '<path d="M25 61 C18 54 13 45 10 36 C17 41 24 48 30 56 Z" style="fill:#0a1420;stroke:var(--hero-trim,#a8f0ff);stroke-width:1.4;stroke-linejoin:round"/>' +
  '<rect x="23" y="56.2" width="10" height="3.6" rx="1.8" transform="rotate(-38 28 58)" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<path d="M75 61 C82 54 87 45 90 36 C83 41 76 48 70 56 Z" style="fill:#0a1420;stroke:var(--hero-trim,#a8f0ff);stroke-width:1.4;stroke-linejoin:round"/>' +
  '<rect x="67" y="56.2" width="10" height="3.6" rx="1.8" transform="rotate(38 72 58)" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<circle cx="25" cy="65" r="5.5" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<circle cx="75" cy="65" r="5.5" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<circle cx="50" cy="31" r="17" fill="#0a1420"/>' +
  '<ellipse cx="44" cy="32" rx="1.8" ry="2.4" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<ellipse cx="56" cy="32" rx="1.8" ry="2.4" style="fill:var(--hero-trim,#a8f0ff)"/>' +
  '<rect x="38" y="44" width="24" height="6" rx="3" style="fill:var(--hero-scarf,#ffd166)"/>' +
  '</svg>';

const TAB_ORDER: readonly ShopTab[] = ['skins', 'weapons', 'themes'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconSpan(markup: string, className = 'br-ico'): HTMLSpanElement {
  const span = el('span', className);
  span.innerHTML = markup;
  return span;
}

function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export class BladeRush implements GameModule {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 320);
  readonly outro = 1.1;

  private readonly ctx: GameContext;
  private readonly world: World;
  private readonly sfx = new Sfx();
  private save: SaveData;
  private run: RunState = createRun();

  private mode: Mode = 'ready';
  private ended = false;
  private shopOpen = false;
  private levelsOpen = false;
  private activeTab: ShopTab = 'skins';
  private lane = 1;
  private bossTimer = 0;
  private bossHitIndex = 0;
  private bossDefeated = false;
  private bossWin = true;
  private bossCharged = false;
  private bossCountered = false;
  private deadSpeed = 0;
  private visualProgress = 0;
  /** 连斩演出期间锁住换道输入（与 World 的连斩动画/逐个击杀同步），期间输入进入缓冲 */
  private chainTimer = 0;
  private queuedShift = 0;
  /** 撞到障碍物后的短暂停顿计时（真实时间），期间不前进、不接受换道输入 */
  private staggerTimer = 0;
  /** 踩跳台后的空中/高台计时（与进度同基的模拟时间，秒） */
  private jumpTimer = 0;
  /** Boss 整关结算 / 新皮肤面板状态 */
  private pendingReward = 0;
  private pendingRoundBoss = false;
  private rewardClaimed = false;
  private rewardReadyTimer = 0;
  private skinReadyTimer = 0;
  private skinAdUsed = false;
  private skinUnlock: StageUnlockResult | null = null;
  private skinUnlockedId: string | null = null;
  /** 普通段检查点已解锁但尚未在皮肤面板展示的皮肤 id（Boss 结算后统一展示） */
  private pendingSkinUnlockId: string | null = null;
  /** 每阶段一次的免费 +999 级浮标是否已使用 */
  private freeBoostUsed = false;
  /** 离线奖励只在页面初始化后的首次启动结算一次 */
  private offlineSettled = false;
  private adTipTimer = 0;
  private comboHideTimer = 0;
  private flashAlpha = 0;
  private wasPointerDown = false;
  private swipeAccum = 0;
  private shownScore = -1;
  private shownStage = -1;
  private shownRound = -1;
  private shownGems = -1;
  private shownHp = -1;
  private hpHitTimer = 0;
  /** 角魔撞击等级损失飘字：单个 DOM 元素复用 + 动画/计时器跟踪，避免每次受击新建 */
  private levelLossTimer = 0;
  private levelLossAnim: Animation | null = null;

  private readonly unsubResize: () => void;
  private readonly hudRoot: HTMLDivElement;
  private readonly scoreValue: HTMLElement;
  private readonly hpEl: HTMLDivElement;
  private readonly hearts: HTMLSpanElement[] = [];
  private readonly stageNumber: HTMLElement;
  private readonly stageNodes: HTMLElement[] = [];
  private readonly bossNode: HTMLElement;
  private readonly gemValue: HTMLElement;
  private readonly shopBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly gearBtn: HTMLButtonElement;
  private readonly adBtn: HTMLButtonElement;
  private readonly adTipEl: HTMLDivElement;
  private readonly bannerEl: HTMLDivElement;
  private readonly tutorialEl: HTMLDivElement;
  private readonly readyEl: HTMLDivElement;
  private readonly upgradeCards: Record<UpgradeKind, UpgradeCardRefs>;
  private readonly freeBoostEl: HTMLButtonElement;
  private readonly rewardEl: HTMLDivElement;
  private readonly rewardTitleEl: HTMLElement;
  private readonly rewardAmountEl: HTMLElement;
  private readonly rewardDoubleAmountEl: HTMLElement;
  private readonly rewardDoubleBtn: HTMLButtonElement;
  private readonly rewardSkipBtn: HTMLButtonElement;
  private readonly skinEl: HTMLDivElement;
  private readonly skinSilhouetteEl: HTMLDivElement;
  private readonly skinPercentEl: HTMLElement;
  private readonly skinUnlockedEl: HTMLElement;
  private readonly skinAdBtn: HTMLButtonElement;
  private readonly skinAdTextEl: HTMLElement;
  private readonly skinNextBtn: HTMLButtonElement;
  private readonly flashEl: HTMLDivElement;
  private readonly comboEl: HTMLDivElement;
  private readonly comboNum: HTMLElement;
  private readonly levelLossEl: HTMLDivElement;
  private readonly shopEl: HTMLDivElement;
  private readonly shopGemValue: HTMLElement;
  private readonly shopTabs: HTMLButtonElement[] = [];
  private readonly shopList: HTMLDivElement;
  private readonly shopHint: HTMLElement;
  private readonly shopCloseBtn: HTMLButtonElement;
  private readonly levelsBtn: HTMLButtonElement;
  private readonly levelsEl: HTMLDivElement;
  private readonly levelsGrid: HTMLDivElement;
  private readonly levelsCloseBtn: HTMLButtonElement;
  private readonly levelBtns: { stage: number; el: HTMLButtonElement }[] = [];

  private readonly onWindowKeyDown = (): void => {
    this.sfx.unlock();
  };

  private readonly onCanvasPointerDown = (): void => {
    this.sfx.unlock();
  };

  private readonly onGearClick = (): void => {
    this.gearBtn.blur();
    const pauseBtn = document.querySelector<HTMLButtonElement>('.gs-pause');
    if (pauseBtn) {
      pauseBtn.click();
      return;
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }));
  };

  private readonly onAdClick = (): void => {
    this.adBtn.blur();
    this.showAdTip();
  };

  private readonly onLevelsClick = (): void => {
    this.levelsBtn.blur();
    this.openLevels();
  };

  private readonly onFreeBoostClick = (): void => {
    this.freeBoostEl.blur();
    this.claimFreeBoost();
  };

  private readonly onRewardDoubleClick = (): void => {
    this.rewardDoubleBtn.blur();
    this.claimReward(true);
  };

  private readonly onRewardSkipClick = (): void => {
    this.rewardSkipBtn.blur();
    this.claimReward(false);
  };

  private readonly onSkinAdClick = (): void => {
    this.skinAdBtn.blur();
    this.claimSkinAdBonus();
  };

  private readonly onSkinNextClick = (): void => {
    this.skinNextBtn.blur();
    this.nextStageFromSkin();
  };

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.save = loadSave();
    this.settleOfflineReward();
    this.world = new World(this.scene, this.camera);
    this.world.setTheme(this.save.theme);
    this.world.setLoadout(this.save.skin, this.save.weapon);
    this.world.setLevel(this.run.level);
    this.sfx.setMuted(this.save.muted);

    // ---------- HUD ----------
    this.hudRoot = el('div', 'br-hud');
    this.hudRoot.hidden = true;
    this.hudRoot.append(el('div', 'br-scrim'));

    const top = el('div', 'br-top');

    // 顶部左侧：齿轮（外壳暂停）与 AD 说明按钮
    const actions = el('div', 'br-actions');
    this.gearBtn = el('button', 'br-round-btn br-gear-btn');
    this.gearBtn.type = 'button';
    this.gearBtn.setAttribute('aria-label', '暂停游戏');
    this.gearBtn.innerHTML = ICON_GEAR;
    this.gearBtn.addEventListener('click', this.onGearClick);
    this.adBtn = el('button', 'br-round-btn br-ad-btn');
    this.adBtn.type = 'button';
    this.adBtn.setAttribute('aria-label', '广告说明');
    this.adBtn.append(iconSpan(ICON_AD_RING, 'br-ad-ring'), el('span', 'br-ad-text', 'AD'));
    this.adBtn.addEventListener('click', this.onAdClick);
    this.levelsBtn = el('button', 'br-round-btn br-levels-btn', '选关');
    this.levelsBtn.type = 'button';
    this.levelsBtn.setAttribute('aria-label', '选择关卡');
    this.levelsBtn.title = '选择关卡';
    this.levelsBtn.addEventListener('click', this.onLevelsClick);
    actions.append(this.gearBtn, this.adBtn, this.levelsBtn);

    const scoreBox = el('div', 'br-score');
    scoreBox.append(el('small', undefined, strings.score));
    this.scoreValue = el('b', undefined, '0');
    scoreBox.append(this.scoreValue);

    this.hpEl = el('div', 'br-hp');
    this.hpEl.setAttribute('role', 'img');
    this.hpEl.setAttribute('aria-label', `生命值 ${MAX_HP}/${MAX_HP}`);
    for (let i = 0; i < MAX_HP; i += 1) {
      const heart = el('span', 'br-heart');
      heart.innerHTML = ICON_HEART;
      heart.setAttribute('aria-hidden', 'true');
      this.hpEl.append(heart);
      this.hearts.push(heart);
    }
    scoreBox.append(this.hpEl);

    const stage = el('div', 'br-stage');
    const stageTitle = el('div', 'br-stage-title');
    stageTitle.append('第 ');
    this.stageNumber = el('b', undefined, '1');
    stageTitle.append(this.stageNumber, ' 关');
    stage.append(stageTitle);
    const nodes = el('div', 'br-nodes');
    for (let i = 1; i <= 5; i += 1) {
      const node = el('i', 'br-node', String(i));
      nodes.append(node);
      this.stageNodes.push(node);
    }
    this.bossNode = el('i', 'br-node br-boss-node');
    this.bossNode.innerHTML = ICON_BOSS;
    nodes.append(this.bossNode);
    stage.append(nodes);

    const tools = el('div', 'br-tools');
    const gemPill = el('div', 'br-gems');
    this.gemValue = el('span', undefined, '0');
    gemPill.append(this.gemValue, iconSpan(ICON_GEM, 'br-ico br-gem-ico'));

    this.shopBtn = el('button', 'br-btn br-shop-btn', '外观');
    this.shopBtn.type = 'button';
    this.shopBtn.setAttribute('aria-label', '打开外观商店');
    this.shopBtn.addEventListener('click', () => this.openShop());

    this.muteBtn = el('button', 'br-btn br-mute-btn');
    this.muteBtn.type = 'button';
    this.muteBtn.append(iconSpan(ICON_SOUND));
    this.muteBtn.addEventListener('click', () => this.toggleMute());

    tools.append(gemPill, this.shopBtn, this.muteBtn);
    top.append(actions, scoreBox, stage, tools);
    this.hudRoot.append(top);

    this.adTipEl = el('div', 'br-ad-tip', '无广告复刻版 · 奖励直接领取');
    this.adTipEl.hidden = true;
    this.adTipEl.setAttribute('role', 'status');
    this.hudRoot.append(this.adTipEl);

    // 右侧竖排大按钮：皮肤 / 武器 / 皮肤颜色
    const side = el('div', 'br-side');
    const sideDefs: readonly { readonly tab: ShopTab; readonly label: string; readonly icon: string }[] = [
      { tab: 'skins', label: '皮肤', icon: ICON_SKIN_URL },
      { tab: 'weapons', label: '武器', icon: ICON_WEAPON_URL },
      { tab: 'themes', label: '皮肤颜色', icon: ICON_COLOR_URL },
    ];
    for (const def of sideDefs) {
      const btn = el('button', 'br-side-btn');
      btn.type = 'button';
      btn.dataset.tab = def.tab;
      btn.setAttribute('aria-label', `打开${def.label}外观`);
      const img = el('img', 'br-side-ico');
      img.src = def.icon;
      img.alt = '';
      img.draggable = false;
      btn.append(img, el('span', 'br-side-label', def.label));
      btn.addEventListener('click', () => {
        btn.blur();
        this.openShop(def.tab);
      });
      side.append(btn);
    }
    this.hudRoot.append(side);

    this.bannerEl = el('div', 'br-banner');
    this.bannerEl.dataset.tone = 'normal';
    this.hudRoot.append(this.bannerEl);

    this.tutorialEl = el('div', 'br-tutorial');
    const leftArrow = iconSpan(ICON_ARROW_LEFT, 'br-ico br-arrow br-arrow-left');
    const rightArrow = iconSpan(ICON_ARROW_RIGHT, 'br-ico br-arrow br-arrow-right');
    this.tutorialEl.append(
      leftArrow,
      el('span', 'br-tutorial-text', '滑动奔跑!'),
      rightArrow,
      iconSpan(ICON_FINGER, 'br-ico br-tutorial-finger'),
      el('span', 'br-tutorial-sub', '左右滑动 · 换道斩敌'),
    );
    this.hudRoot.append(this.tutorialEl);

    // ---------- 底部准备态升级卡 ----------
    this.readyEl = el('div', 'br-ready');
    this.readyEl.hidden = true;
    const upgrades = el('div', 'br-upgrades');
    const createUpgradeCard = (
      kind: UpgradeKind,
      title: string,
      icon: string,
      valueText: string,
    ): UpgradeCardRefs => {
      const btn = el('button', 'br-upgrade');
      btn.type = 'button';
      btn.dataset.upgrade = kind;
      const badge = iconSpan(ICON_BADGE_UP, 'br-upgrade-badge');
      const titleEl = el('span', 'br-upgrade-title', title);
      const iconEl = iconSpan(icon, 'br-upgrade-icon');
      const valueEl = el('span', 'br-upgrade-value', valueText);
      const costEl = el('span', 'br-upgrade-cost');
      btn.append(badge, titleEl, iconEl, valueEl, costEl);
      btn.addEventListener('click', () => this.buyUpgrade(kind));
      return { btn, value: valueEl, cost: costEl };
    };
    const startCard = createUpgradeCard('start', '初始等级', ICON_UPGRADE_START, 'Lv.1');
    const offlineCard = createUpgradeCard('offline', '离线奖励', ICON_UPGRADE_OFFLINE, '5');
    const bossCard = createUpgradeCard('boss', 'BOSS攻击', ICON_UPGRADE_BOSS, '0.5%');
    this.upgradeCards = { start: startCard, offline: offlineCard, boss: bossCard };
    upgrades.append(startCard.btn, offlineCard.btn, bossCard.btn);
    this.readyEl.append(upgrades);
    this.hudRoot.append(this.readyEl);

    // ---------- 免费 +999 级浮标 ----------
    this.freeBoostEl = el('button', 'br-free-boost');
    this.freeBoostEl.type = 'button';
    this.freeBoostEl.hidden = true;
    this.freeBoostEl.setAttribute('aria-label', '免费提升 999 级');
    this.freeBoostEl.append(
      el('span', 'br-video-ico', '▶'),
      el('span', 'br-free-amount', `+${FREE_BOOST_LEVELS}`),
      el('span', 'br-free-text', 'LEVEL UP FREE!'),
    );
    this.freeBoostEl.addEventListener('click', this.onFreeBoostClick);
    this.hudRoot.append(this.freeBoostEl);

    // ---------- Boss 整关结算奖励面板 ----------
    this.rewardEl = el('div', 'br-reward');
    this.rewardEl.hidden = true;
    this.rewardEl.setAttribute('role', 'dialog');
    this.rewardEl.setAttribute('aria-modal', 'true');
    this.rewardEl.setAttribute('aria-label', '关卡奖励');
    const rewardCard = el('div', 'br-reward-card');
    const rewardHeader = el('div', 'br-reward-header');
    this.rewardTitleEl = el('span', undefined, '关卡完成！');
    rewardHeader.append(this.rewardTitleEl);
    const rewardEarned = el('div', 'br-reward-earned', '你赚取了 ');
    this.rewardAmountEl = el('b', 'br-reward-amount', '0');
    rewardEarned.append(iconSpan(ICON_GEM, 'br-gem-ico'), this.rewardAmountEl);
    const rewardStage = el('div', 'br-reward-stage');
    rewardStage.append(el('div', 'br-chest-glow'), el('div', 'br-chest'));
    const rewardMults = el('div', 'br-reward-mults');
    const multLabels = ['x2', 'x3', 'x5', 'x3', 'x2'];
    multLabels.forEach((label, index) => {
      const item = el('span', undefined, label);
      if (index === 2) item.classList.add('is-on');
      rewardMults.append(item);
    });
    this.rewardDoubleBtn = el('button', 'br-reward-double');
    this.rewardDoubleBtn.type = 'button';
    this.rewardDoubleAmountEl = el('b', 'br-reward-double-amount', '0');
    this.rewardDoubleBtn.append(
      el('span', 'br-video-ico', '▶'),
      iconSpan(ICON_GEM, 'br-gem-ico'),
      this.rewardDoubleAmountEl,
      el('i', 'br-reward-double-tag', 'x2'),
    );
    this.rewardDoubleBtn.addEventListener('click', this.onRewardDoubleClick);
    this.rewardSkipBtn = el('button', 'br-reward-skip', '不，谢谢');
    this.rewardSkipBtn.type = 'button';
    this.rewardSkipBtn.addEventListener('click', this.onRewardSkipClick);
    rewardCard.append(
      rewardHeader,
      rewardEarned,
      rewardStage,
      rewardMults,
      this.rewardDoubleBtn,
      this.rewardSkipBtn,
    );
    this.rewardEl.append(rewardCard);
    this.hudRoot.append(this.rewardEl);

    // ---------- 新皮肤进度面板 ----------
    this.skinEl = el('div', 'br-skin');
    this.skinEl.hidden = true;
    this.skinEl.setAttribute('role', 'dialog');
    this.skinEl.setAttribute('aria-modal', 'true');
    this.skinEl.setAttribute('aria-label', '新皮肤');
    const skinCard = el('div', 'br-skin-card');
    const skinHeader = el('div', 'br-skin-header');
    skinHeader.append(el('span', undefined, '新皮肤！！！'));
    const skinStage = el('div', 'br-skin-stage');
    const skinRays = el('div', 'br-skin-rays');
    this.skinSilhouetteEl = el('div', 'br-skin-silhouette');
    this.skinSilhouetteEl.innerHTML = HERO_PORTRAIT_SVG;
    this.skinPercentEl = el('div', 'br-skin-percent', '20%');
    this.skinUnlockedEl = el('div', 'br-skin-unlocked');
    this.skinUnlockedEl.hidden = true;
    this.skinAdBtn = el('button', 'br-skin-ad');
    this.skinAdBtn.type = 'button';
    this.skinAdTextEl = el('span', 'br-skin-ad-text', '看视频 +20%');
    this.skinAdBtn.append(el('span', 'br-video-ico', '▶'), this.skinAdTextEl);
    this.skinAdBtn.addEventListener('click', this.onSkinAdClick);
    skinStage.append(
      skinRays,
      this.skinSilhouetteEl,
      this.skinAdBtn,
      this.skinPercentEl,
      this.skinUnlockedEl,
    );
    this.skinNextBtn = el('button', 'br-skin-next', '下一阶段');
    this.skinNextBtn.type = 'button';
    this.skinNextBtn.addEventListener('click', this.onSkinNextClick);
    skinCard.append(skinHeader, skinStage, this.skinNextBtn);
    this.skinEl.append(skinCard);
    this.hudRoot.append(this.skinEl);

    this.flashEl = el('div', 'br-flash');
    this.flashEl.dataset.tone = 'up';
    this.hudRoot.append(this.flashEl);

    this.comboEl = el('div', 'br-combo');
    this.comboEl.append(el('span', 'br-combo-label', '连斩'));
    this.comboNum = el('b', 'br-combo-num', '×0');
    this.comboEl.append(this.comboNum);
    this.hudRoot.append(this.comboEl);

    // 高等级角魔撞击的红色等级损失飘字（与 Boss「等级不足!」横幅独立，不阻挡操作）
    this.levelLossEl = el('div', undefined, '');
    this.levelLossEl.setAttribute('aria-hidden', 'true');
    this.levelLossEl.style.cssText =
      'position:absolute;left:50%;top:40%;z-index:5;pointer-events:none;opacity:0;' +
      'color:#ff4658;font:900 clamp(32px,7vw,56px)/1 system-ui,-apple-system,sans-serif;' +
      'letter-spacing:.04em;white-space:nowrap;text-align:center;' +
      '-webkit-text-stroke:5px #4a0715;paint-order:stroke fill;' +
      'text-shadow:0 4px 0 rgba(50,4,16,.95),0 0 18px rgba(255,70,90,.9);' +
      'transform:translate(-50%,-50%)';
    this.hudRoot.append(this.levelLossEl);

    // ---------- 商店 ----------
    this.shopEl = el('div', 'br-shop');
    this.shopEl.hidden = true;
    this.shopEl.setAttribute('role', 'dialog');
    this.shopEl.setAttribute('aria-modal', 'true');
    this.shopEl.setAttribute('aria-label', '外观工坊');
    const card = el('div', 'br-shop-card');
    const head = el('div', 'br-shop-head');
    head.append(el('h3', 'br-shop-title', '外观工坊'));
    const shopGems = el('div', 'br-shop-gems');
    this.shopGemValue = el('span', undefined, '0');
    shopGems.append(this.shopGemValue, iconSpan(ICON_GEM, 'br-ico br-gem-ico'));
    this.shopCloseBtn = el('button', 'br-btn br-shop-close');
    this.shopCloseBtn.type = 'button';
    this.shopCloseBtn.setAttribute('aria-label', '关闭外观商店');
    this.shopCloseBtn.innerHTML = ICON_CLOSE;
    this.shopCloseBtn.addEventListener('click', () => this.closeShop());
    head.append(shopGems, this.shopCloseBtn);

    const tabs = el('div', 'br-tabs');
    tabs.setAttribute('role', 'tablist');
    const tabDefs: readonly { readonly tab: ShopTab; readonly label: string }[] = [
      { tab: 'skins', label: '皮肤' },
      { tab: 'weapons', label: '武器' },
      { tab: 'themes', label: '配色' },
    ];
    for (const def of tabDefs) {
      const btn = el('button', 'br-tab', def.label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.addEventListener('click', () => {
        if (this.activeTab === def.tab) return;
        this.activeTab = def.tab;
        this.shopHint.textContent = '';
        this.sfx.click();
        this.renderShop();
      });
      tabs.append(btn);
      this.shopTabs.push(btn);
    }

    this.shopList = el('div', 'br-shop-list');
    this.shopList.setAttribute('role', 'tabpanel');
    const foot = el('div', 'br-shop-foot');
    foot.append(el('span', undefined, '宝石在奔跑中拾取，永久保存'));
    this.shopHint = el('span', 'br-shop-hint');
    foot.append(this.shopHint);
    card.append(head, tabs, this.shopList, foot);
    this.shopEl.append(card);
    this.shopEl.addEventListener('click', (event) => {
      if (event.target === this.shopEl) this.closeShop();
    });
    this.hudRoot.append(this.shopEl);

    // ---------- 选关面板 ----------
    this.levelsEl = el('div', 'br-levels');
    this.levelsEl.hidden = true;
    this.levelsEl.setAttribute('role', 'dialog');
    this.levelsEl.setAttribute('aria-modal', 'true');
    this.levelsEl.setAttribute('aria-label', '选择关卡');
    const levelsCard = el('div', 'br-levels-card');
    const levelsHead = el('div', 'br-levels-head');
    const levelsHeadText = el('div', 'br-levels-head-text');
    levelsHeadText.append(
      el('h3', 'br-levels-title', '选择关卡'),
      el('p', 'br-levels-sub', '选择关卡直接测试 · 每关 5 个阶段 + Boss'),
    );
    this.levelsCloseBtn = el('button', 'br-levels-close', '×');
    this.levelsCloseBtn.type = 'button';
    this.levelsCloseBtn.setAttribute('aria-label', '关闭选关');
    this.levelsCloseBtn.addEventListener('click', () => this.closeLevels());
    levelsHead.append(levelsHeadText, this.levelsCloseBtn);
    this.levelsGrid = el('div', 'br-levels-grid');
    LEVEL_NAMES.slice(0, LEVEL_COUNT).forEach((name, index) => {
      const stage = index + 1;
      const btn = el('button', 'br-level-btn');
      btn.type = 'button';
      btn.dataset.stage = String(stage);
      btn.append(el('span', 'br-level-num', `第 ${stage} 关`), el('span', 'br-level-name', name));
      btn.addEventListener('click', () => {
        btn.blur();
        this.selectLevel(stage);
      });
      this.levelsGrid.append(btn);
      this.levelBtns.push({ stage, el: btn });
    });
    levelsCard.append(levelsHead, this.levelsGrid);
    this.levelsEl.append(levelsCard);
    this.levelsEl.addEventListener('click', (event) => {
      if (event.target === this.levelsEl) this.closeLevels();
    });
    this.hudRoot.append(this.levelsEl);

    ctx.hud.append(this.hudRoot);

    this.unsubResize = ctx.on('resize', () => this.handleResize());
    window.addEventListener('keydown', this.onWindowKeyDown);
    ctx.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.updateMuteButton();
    this.handleResize();
    this.updateUpgradeCards();
    this.refreshHud(true);
  }

  /* ---------------------------- 外壳生命周期 ---------------------------- */

  onStart(): void {
    this.closeShop(false);
    this.closeLevels(false);
    this.hideAdTip();
    this.settleOfflineReward();
    this.run = createRunAtLevel(this.save.selectedLevel, this.startLevelBonus());
    this.pendingSkinUnlockId = null;
    this.ended = false;
    this.clearHpHit();
    this.flashAlpha = 0;
    this.flashEl.style.opacity = '0';
    this.flashEl.dataset.tone = 'up';
    this.shownScore = -1;
    this.shownStage = -1;
    this.shownRound = -1;
    this.shownGems = -1;
    this.shownHp = -1;
    this.world.setTheme(this.save.theme);
    this.world.setLoadout(this.save.skin, this.save.weapon);
    this.sfx.setMuted(this.save.muted);
    this.sfx.unlock();
    this.updateMuteButton();
    this.hudRoot.hidden = false;
    this.ctx.setScore(0);
    this.enterReady();
    this.saveNow();
  }

  onPause(): void {
    this.closeShop(false);
    this.closeLevels(false);
    this.hideAdTip();
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.queuedShift = 0;
    this.saveNow();
  }

  onResume(): void {
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.queuedShift = 0;
    this.sfx.unlock();
  }

  onEnd(): void {
    this.ended = true;
    this.hideReady();
    this.hideReward();
    this.hideSkin();
    this.hideAdTip();
    this.closeShop(false);
    this.closeLevels(false);
    this.syncFreeBoost();
    this.saveNow();
  }

  dispose(): void {
    this.unsubResize();
    window.removeEventListener('keydown', this.onWindowKeyDown);
    this.ctx.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.clearTimeout(this.adTipTimer);
    this.adTipTimer = 0;
    this.clearCombo();
    this.clearHpHit();
    this.hideLevelLoss();
    this.closeLevels(false);
    this.levelsOpen = false;
    this.hudRoot.remove();
    this.world.dispose();
    this.sfx.dispose();
  }

  /* ---------------------------- 存档与离线奖励 ---------------------------- */

  private startLevelBonus(): number {
    return startLevelOffsetFrom(this.save.upgrades.startLevel);
  }

  /** 写入存档并刷新 lastSeen，避免游玩时长被计入离线奖励 */
  private saveNow(): void {
    this.save.lastSeen = Date.now();
    writeSave(this.save);
  }

  /** 页面初始化后首次结算离线奖励；之后不再重复发放 */
  private settleOfflineReward(): void {
    if (this.offlineSettled) return;
    this.offlineSettled = true;
    const now = Date.now();
    const last = this.save.lastSeen;
    let reward = 0;
    if (last > 0 && now > last) {
      const elapsedMin = Math.min(MAX_OFFLINE_MINUTES, Math.max(0, (now - last) / 60000));
      reward = Math.floor((this.save.upgrades.offlineReward * elapsedMin) / 60);
    }
    if (reward > 0) this.save.gems = Math.min(MAX_LEVEL, this.save.gems + reward);
    this.save.lastSeen = now;
    writeSave(this.save);
  }

  /* ---------------------------- 主循环 ---------------------------- */

  private currentMode(): Mode {
    return this.mode;
  }

  update(dt: number, time: number): void {
    if (this.shopOpen || this.levelsOpen) return;

    if (this.mode === 'ready') {
      this.updateReadyFrame(dt, time);
      return;
    }

    if (this.mode === 'reward') {
      this.updateRewardFrame(dt, time);
      return;
    }

    if (this.mode === 'skin') {
      this.updateSkinFrame(dt, time);
      return;
    }

    if (this.mode === 'dead') {
      this.deadSpeed = damp(this.deadSpeed, 0, 4, dt);
      const step = this.deadSpeed * dt;
      this.visualProgress += step;
      this.world.update(dt, time, {
        progress: this.visualProgress,
        scrollDelta: step,
        speed: 0,
        targetLane: this.lane,
      });
      this.updateFlash(dt);
      return;
    }

    if (this.mode === 'boss') {
      this.updateBossCinematic(dt);
      if (this.currentMode() === 'boss') {
        this.world.update(dt, time, {
          progress: this.run.progress,
          scrollDelta: 0,
          speed: this.run.speed,
          targetLane: this.lane,
        });
        this.ctx.setScore(Math.floor(this.run.score));
        this.refreshHud();
        this.updateFlash(dt);
        return;
      }
      if (this.currentMode() === 'reward') {
        this.renderFrozenFrame(dt, time);
        return;
      }
      if (this.currentMode() === 'dead') return;
    }

    if (this.mode !== 'run') return;

    if (this.chainTimer > 0 && this.staggerTimer <= 0) {
      this.chainTimer = Math.max(0, this.chainTimer - dt * CHAIN_SLOW);
      if (this.chainTimer <= 0) this.flushQueuedShifts();
    }

    this.handleInput(dt);

    if (this.staggerTimer > 0) {
      this.staggerTimer = Math.max(0, this.staggerTimer - dt);
      this.updateStaggerFrame(dt, time);
      return;
    }

    // 连斩期间轻微慢动作：刀光/击飞/连斩数字看得更清楚，进度与演出仍严格同步
    const simDt = dt * (this.chainTimer > 0 ? CHAIN_SLOW : 1);
    const step = this.run.speed * simDt;
    this.run.progress += step;
    this.visualProgress = this.run.progress;
    this.processEvents();

    // 跳跃计时与进度同基递减（world.update 用同一 simDt 递减），落地后立即 flush 缓冲输入
    const wasJumping = this.jumpTimer > 0;
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - simDt);
    if (wasJumping && this.jumpTimer <= 0) this.flushQueuedShifts();

    if (this.currentMode() === 'boss') {
      this.world.setLevel(this.run.level);
      this.world.update(dt, time, {
        progress: this.run.progress,
        scrollDelta: 0,
        speed: this.run.speed,
        targetLane: this.lane,
      });
      this.ctx.setScore(Math.floor(this.run.score));
      this.refreshHud();
      this.updateFlash(dt);
      return;
    }

    if (this.currentMode() === 'dead') {
      this.world.setLevel(this.run.level);
      this.world.update(dt, time, {
        progress: this.run.progress,
        scrollDelta: step * 0.6,
        speed: 0,
        targetLane: this.lane,
      });
      this.ctx.setScore(Math.floor(this.run.score));
      this.refreshHud();
      this.updateFlash(dt);
      return;
    }

    // 本帧刚撞到陷阱：立刻进入停顿帧，避免撞击后继续向前滚动
    if (this.staggerTimer > 0) {
      this.updateStaggerFrame(dt, time);
      return;
    }

    // 普通阶段跑完：检查点自动结算并无缝进入下一段（不弹面板、不冻结、不中断）
    if (this.run.round !== BOSS_SEGMENT_ROUND && this.run.progress >= this.run.segment.length) {
      this.completeCheckpointSegment();
    }

    this.world.setLevel(this.run.level);
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud();
    const frame: WorldFrame = {
      progress: this.run.progress,
      scrollDelta: step,
      speed: this.run.speed,
      targetLane: this.lane,
    };
    this.world.update(simDt, time, frame);
    this.updateFlash(dt);
  }

  /** 准备态：场景待机、显示升级卡与教学，等待首次滑动/方向键开始 */
  private updateReadyFrame(dt: number, time: number): void {
    this.handleReadyInput();
    this.world.setLevel(this.run.level);
    this.world.update(dt, time, {
      progress: 0,
      scrollDelta: 0,
      speed: 0,
      targetLane: this.mode === 'run' ? this.lane : 1,
    });
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud();
    this.updateFlash(dt);
  }

  /** 结算奖励面板：场景冻结，等待看视频双倍 / 跳过 */
  private updateRewardFrame(dt: number, time: number): void {
    this.rewardReadyTimer = Math.max(0, this.rewardReadyTimer - dt);
    this.renderFrozenFrame(dt, time);
    if (this.rewardReadyTimer <= 0 && !this.rewardClaimed && !this.ended) {
      const input = this.ctx.input;
      if (input.pressed('Enter') || input.pressed('Space')) this.claimReward(false);
    }
  }

  /** 新皮肤面板：场景冻结，等待看视频 +20% / 下一阶段 */
  private updateSkinFrame(dt: number, time: number): void {
    this.skinReadyTimer = Math.max(0, this.skinReadyTimer - dt);
    this.renderFrozenFrame(dt, time);
    if (this.skinReadyTimer <= 0 && !this.ended) {
      const input = this.ctx.input;
      if (input.pressed('Enter') || input.pressed('Space')) this.nextStageFromSkin();
    }
  }

  /** 冻结画面（奖励 / 皮肤面板 / 失败过渡）：保持同一进度与车道，仅衰减特效 */
  private renderFrozenFrame(dt: number, time: number): void {
    this.world.setLevel(this.run.level);
    this.world.update(dt, time, {
      progress: this.run.progress,
      scrollDelta: 0,
      speed: 0,
      targetLane: this.lane,
    });
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud();
    this.updateFlash(dt);
  }

  /** 受击停顿帧：进度/场景不滚动，只让受击姿态、震屏、FOV 冲击、闪屏与粒子衰减 */
  private updateStaggerFrame(dt: number, time: number): void {
    this.world.setLevel(this.run.level);
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud();
    this.world.update(dt, time, {
      progress: this.run.progress,
      scrollDelta: 0,
      speed: 0,
      targetLane: this.lane,
    });
    this.updateFlash(dt);
  }

  /* ---------------------------- 准备态 / 关卡流程 ---------------------------- */

  /** 进入准备态：重置本阶段全部瞬时状态，加载当前段并显示升级卡与教学 */
  private enterReady(): void {
    this.mode = 'ready';
    this.lane = 1;
    this.run.progress = 0;
    this.visualProgress = 0;
    this.deadSpeed = 0;
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.bossWin = true;
    this.bossCharged = false;
    this.bossCountered = false;
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.staggerTimer = 0;
    this.jumpTimer = 0;
    this.freeBoostUsed = false;
    this.pendingReward = 0;
    this.pendingRoundBoss = false;
    this.rewardClaimed = false;
    this.rewardReadyTimer = 0;
    this.skinReadyTimer = 0;
    this.skinAdUsed = false;
    this.skinUnlock = null;
    this.skinUnlockedId = null;
    this.pendingSkinUnlockId = null;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.clearCombo();
    this.hideLevelLoss();
    this.hideReward();
    this.hideSkin();
    this.world.resetRun();
    this.world.loadSegment(this.run.segment);
    this.world.preloadSegment(this.nextSegmentFor(this.run.segment));
    this.world.setLevel(this.run.level);
    this.showReady();
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud(true);
    this.syncFreeBoost();
  }

  private showReady(): void {
    this.readyEl.hidden = false;
    this.updateUpgradeCards();
    this.tutorialEl.classList.add('is-show');
  }

  private hideReady(): void {
    this.readyEl.hidden = true;
    this.tutorialEl.classList.remove('is-show');
  }

  private handleReadyInput(): void {
    if (this.mode !== 'ready' || this.ended || this.shopOpen || this.levelsOpen) return;
    const input = this.ctx.input;
    if (input.pressed('ArrowLeft') || input.pressed('KeyA')) {
      this.beginRun(-1);
      return;
    }
    if (input.pressed('ArrowRight') || input.pressed('KeyD')) {
      this.beginRun(1);
      return;
    }
    const pointer = input.pointer;
    if (pointer.down) {
      if (!this.wasPointerDown) {
        // 按下第一帧的 dx 可能包含上一次手势的残留，跳过，避免误触发
        this.wasPointerDown = true;
        this.swipeAccum = 0;
      } else {
        this.swipeAccum += pointer.dx;
        if (this.swipeAccum >= SWIPE_THRESHOLD) {
          this.swipeAccum = 0;
          this.beginRun(1);
        } else if (this.swipeAccum <= -SWIPE_THRESHOLD) {
          this.swipeAccum = 0;
          this.beginRun(-1);
        }
      }
    } else if (this.wasPointerDown) {
      this.wasPointerDown = false;
      this.swipeAccum = 0;
    }
  }

  /** 首次滑动/方向键：结束准备态、隐藏升级卡与教学，并立即按方向换道 */
  private beginRun(direction: -1 | 1): void {
    if (this.mode !== 'ready' || this.ended || this.shopOpen || this.levelsOpen) return;
    this.mode = 'run';
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.bossWin = true;
    this.bossCharged = false;
    this.bossCountered = false;
    this.hideReady();
    this.finishTutorial();
    this.sfx.unlock();
    const previousLane = this.lane;
    this.shiftLane(direction);
    if (this.lane === previousLane) this.sfx.whoosh();
    this.syncFreeBoost();
  }

  /** Boss 演出结束：计算奖励并进入结算面板 */
  private enterReward(): void {
    if (this.mode !== 'run' && this.mode !== 'boss') return;
    const round = this.run.round;
    const bossRound = round === BOSS_SEGMENT_ROUND;
    let base = 500 + (this.run.stage - 1) * 100 + (round - 1) * 25;
    if (bossRound) base += 200;
    this.pendingReward = base;
    this.pendingRoundBoss = bossRound;
    this.rewardClaimed = false;
    this.rewardReadyTimer = REWARD_READY_DELAY;
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.bossWin = true;
    this.bossCharged = false;
    this.bossCountered = false;
    this.run.progress = Math.min(this.run.progress, this.run.segment.length);
    this.visualProgress = this.run.progress;
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.staggerTimer = 0;
    this.jumpTimer = 0;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.clearCombo();
    this.hideLevelLoss();
    this.hideReady();
    this.mode = 'reward';
    this.showReward();
    this.syncFreeBoost();
  }

  /**
   * 普通段终点检查点：自动结算当前段并无缝推进下一段。
   * 不弹奖励/皮肤/准备面板、不冻结、不中断，等级/得分/宝石/生命值跨段继承。
   */
  private completeCheckpointSegment(): void {
    const stage = this.run.stage;
    const round = this.run.round;
    const baseReward = 500 + (stage - 1) * 100 + (round - 1) * 25;
    const overshoot = Math.max(0, this.run.progress - this.run.segment.length);

    this.run.score += baseReward;
    this.addGems(baseReward);
    const unlock = recordStageClear(this.save);
    if (unlock.unlockedNow) this.pendingSkinUnlockId = unlock.unlockedNow;
    this.saveNow();
    this.showBanner(`阶段 ${round}/${ROUNDS_PER_STAGE} 完成! +${formatScore(baseReward)}`, 'clear');
    this.sfx.gate();

    const next = advanceSegment(this.run);
    this.run.round = next.round;
    this.run.segment = next;
    this.run.progress = overshoot;
    this.visualProgress = overshoot;
    this.hideLevelLoss();
    this.world.loadSegment(next);
    this.world.preloadSegment(this.nextSegmentFor(next));
    this.world.setLevel(this.run.level);
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud(true);
  }

  private showReward(): void {
    const base = this.pendingReward;
    this.rewardTitleEl.textContent = `第 ${this.run.stage} 关 完成！`;
    this.rewardAmountEl.textContent = formatScore(base);
    this.rewardDoubleAmountEl.textContent = formatScore(base * 2);
    this.rewardDoubleBtn.disabled = false;
    this.rewardSkipBtn.disabled = false;
    this.rewardEl.hidden = false;
    this.rewardEl.classList.remove('is-show');
    void this.rewardEl.offsetWidth;
    this.rewardEl.classList.add('is-show');
  }

  private hideReward(): void {
    this.rewardEl.classList.remove('is-show');
    this.rewardEl.hidden = true;
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.rewardEl.contains(active)) active.blur();
  }

  /** 奖励面板按钮：看视频双倍 / 跳过；只生效一次 */
  private claimReward(doubled: boolean): void {
    if (this.mode !== 'reward' || this.rewardClaimed || this.ended) return;
    this.rewardClaimed = true;
    this.rewardDoubleBtn.disabled = true;
    this.rewardSkipBtn.disabled = true;
    const gain = doubled ? this.pendingReward * 2 : this.pendingReward;
    this.addGems(gain);
    this.run.score += gain;
    if (doubled) this.sfx.gem();
    else this.sfx.click();
    this.ctx.setScore(Math.floor(this.run.score));
    this.refreshHud(true);
    this.showSkinOverlay();
  }

  private showSkinOverlay(): void {
    if (this.mode !== 'reward' && this.mode !== 'skin') return;
    this.hideReward();
    this.mode = 'skin';
    this.skinAdUsed = false;
    this.skinUnlockedId = null;
    this.skinReadyTimer = SKIN_READY_DELAY;
    const result = recordStageClear(this.save);
    this.skinUnlock = result;
    if (result.unlockedNow) {
      this.skinUnlockedId = result.unlockedNow;
      this.pendingSkinUnlockId = null;
    } else if (this.pendingSkinUnlockId) {
      // 普通段检查点已解锁的皮肤：在 Boss 结算面板补展示，避免与下一目标进度错配
      this.skinUnlockedId = this.pendingSkinUnlockId;
      this.pendingSkinUnlockId = null;
    }
    this.saveNow();
    this.updateSkinOverlayContent();
    this.skinEl.hidden = false;
    this.skinEl.classList.remove('is-show');
    void this.skinEl.offsetWidth;
    this.skinEl.classList.add('is-show');
    if (result.unlockedNow) this.sfx.buy();
    this.refreshHud(true);
    this.syncFreeBoost();
  }

  private hideSkin(): void {
    this.skinEl.classList.remove('is-show');
    this.skinEl.hidden = true;
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.skinEl.contains(active)) active.blur();
  }

  private updateSkinOverlayContent(): void {
    const result = this.skinUnlock;
    if (!result) return;
    const need = result.need > 0 ? result.need : 1;
    const unlocked = this.skinUnlockedId !== null;
    const percent =
      unlocked || result.allDone || result.current >= need ? 100 : Math.round((result.current / need) * 100);
    this.skinPercentEl.textContent = `${Math.max(0, Math.min(100, percent))}%`;

    const targetId = this.skinUnlockedId ?? result.unlockedNow ?? result.targetSkinId ?? 'sakura';
    const skin = getSkin(targetId);
    this.skinSilhouetteEl.style.setProperty('--hero-body', hexColor(skin.body));
    this.skinSilhouetteEl.style.setProperty('--hero-cape', hexColor(skin.cape));
    this.skinSilhouetteEl.style.setProperty('--hero-scarf', hexColor(skin.scarf));
    this.skinSilhouetteEl.style.setProperty('--hero-mask', hexColor(skin.mask));
    this.skinSilhouetteEl.style.setProperty('--hero-trim', hexColor(skin.trim));

    if (this.skinUnlockedId) {
      this.skinUnlockedEl.textContent = `已解锁：${getSkin(this.skinUnlockedId).name}`;
      this.skinUnlockedEl.hidden = false;
    } else {
      this.skinUnlockedEl.textContent = '';
      this.skinUnlockedEl.hidden = true;
    }

    if (result.allDone) {
      this.skinAdBtn.hidden = true;
      this.skinAdBtn.disabled = true;
    } else if (this.skinAdUsed) {
      this.skinAdBtn.hidden = false;
      this.skinAdBtn.disabled = true;
      this.skinAdBtn.classList.add('is-claimed');
      this.skinAdTextEl.textContent = '已领取 +20%';
    } else {
      this.skinAdBtn.hidden = false;
      this.skinAdBtn.disabled = false;
      this.skinAdBtn.classList.remove('is-claimed');
      this.skinAdTextEl.textContent = '看视频 +20%';
    }
  }

  /** 皮肤面板「看视频 +20%」：每个皮肤面板最多点一次，可能当场解锁 */
  private claimSkinAdBonus(): void {
    if (this.mode !== 'skin' || this.skinAdUsed || this.ended) return;
    if (this.skinUnlock?.allDone) return;
    this.skinAdUsed = true;
    const result = recordStageClear(this.save);
    this.skinUnlock = result;
    if (result.unlockedNow) this.skinUnlockedId = result.unlockedNow;
    this.saveNow();
    this.sfx.buy();
    this.updateSkinOverlayContent();
    this.refreshHud(true);
  }

  /** 皮肤面板「下一阶段」：Boss 结算后推进到下一大关并回到准备态 */
  private nextStageFromSkin(): void {
    if (this.mode !== 'skin' || this.ended) return;
    const wasBoss = this.pendingRoundBoss;
    const bonus = this.startLevelBonus();
    this.hideSkin();
    this.pendingReward = 0;
    this.rewardClaimed = false;
    this.pendingSkinUnlockId = null;
    // 正常流程只在 Boss 结算后进入这里 → 新大关重置等级；保留连续推进 fallback，避免重置等级
    let clearedAll = false;
    if (wasBoss) {
      enterNextStage(this.run, bonus);
      if (this.run.stage > LEVEL_COUNT) {
        // 第 20 关 Boss 已通过：循环回第 1 关开启新一局
        this.run = createRunAtLevel(1, bonus);
        this.save.selectedLevel = 1;
        clearedAll = true;
      } else {
        this.save.selectedLevel = this.run.stage;
      }
      this.saveNow();
    } else {
      advanceSegment(this.run);
    }
    this.sfx.gate();
    this.enterReady();
    if (clearedAll) this.showBanner('全部 20 关通过!', 'clear');
  }

  /* ---------------------------- 升级卡 / 免费浮标 ---------------------------- */

  private upgradeCost(kind: UpgradeKind): number {
    const u = this.save.upgrades;
    if (kind === 'start') return 50 * Math.max(1, Math.floor(u.startLevel));
    if (kind === 'offline') return 50 * Math.max(1, Math.round(u.offlineReward / 5));
    return 50 * Math.max(1, Math.round(u.bossAttack / 0.5));
  }

  private updateUpgradeCards(): void {
    const u = this.save.upgrades;
    const entries: ReadonlyArray<readonly [UpgradeKind, string]> = [
      ['start', `Lv.${Math.floor(u.startLevel)}`],
      ['offline', String(Math.floor(u.offlineReward))],
      ['boss', `${u.bossAttack.toFixed(1)}%`],
    ];
    for (const [kind, text] of entries) {
      const card = this.upgradeCards[kind];
      card.value.textContent = text;
      const cost = this.upgradeCost(kind);
      card.cost.replaceChildren(iconSpan(ICON_GEM, 'br-gem-ico'), document.createTextNode(formatScore(cost)));
      const maxed =
        (kind === 'start' && u.startLevel >= 999) ||
        (kind === 'offline' && u.offlineReward >= 9999) ||
        (kind === 'boss' && u.bossAttack >= 100);
      const poor = this.save.gems < cost;
      card.btn.disabled = poor || maxed;
      card.btn.classList.toggle('is-poor', poor);
    }
  }

  private buyUpgrade(kind: UpgradeKind): void {
    if (this.mode !== 'ready' || this.ended || this.shopOpen || this.levelsOpen) return;
    const cost = this.upgradeCost(kind);
    if (this.save.gems < cost) {
      this.sfx.error();
      return;
    }
    const u = this.save.upgrades;
    if (kind === 'start') {
      if (u.startLevel >= 999) return;
      this.save.gems -= cost;
      u.startLevel = Math.min(999, Math.floor(u.startLevel) + 1);
      // 准备态购买后当前阶段也立即生效（尚未出发）
      this.run.level = Math.min(MAX_LEVEL, this.run.level + 1);
      this.world.setLevel(this.run.level);
    } else if (kind === 'offline') {
      if (u.offlineReward >= 9999) return;
      this.save.gems -= cost;
      u.offlineReward = Math.min(9999, Math.floor(u.offlineReward) + 5);
    } else {
      if (u.bossAttack >= 100) return;
      this.save.gems -= cost;
      u.bossAttack = Math.min(100, Math.round((u.bossAttack + 0.5) * 10) / 10);
    }
    this.saveNow();
    this.sfx.buy();
    this.updateUpgradeCards();
    this.refreshHud(true);
  }

  private syncFreeBoost(): void {
    this.freeBoostEl.hidden = !(
      this.mode === 'run' && !this.freeBoostUsed && !this.ended && !this.shopOpen && !this.levelsOpen
    );
  }

  private claimFreeBoost(): void {
    if (this.mode !== 'run' || this.freeBoostUsed || this.ended || this.shopOpen || this.levelsOpen) return;
    this.freeBoostUsed = true;
    this.run.level = Math.min(MAX_LEVEL, this.run.level + FREE_BOOST_LEVELS);
    this.world.setLevel(this.run.level);
    this.sfx.levelUp();
    this.flash('up', 0.3);
    this.syncFreeBoost();
  }

  /* ---------------------------- 输入 ---------------------------- */

  private handleResize(): void {
    this.world.resize();
  }

  private handleInput(_dt: number): void {
    const input = this.ctx.input;
    const playing =
      this.mode === 'run' && !this.shopOpen && !this.levelsOpen && !this.ended && this.staggerTimer <= 0;
    // 跳跃期间锁换道：输入仍会进入 queuedShift 缓冲，落地后立即执行
    const canControl = playing && this.chainTimer <= 0 && this.jumpTimer <= 0;
    const queue = (direction: -1 | 1): void => {
      this.queuedShift = Math.max(-2, Math.min(2, this.queuedShift + direction));
    };

    if (playing) {
      if (input.pressed('ArrowLeft') || input.pressed('KeyA')) {
        if (canControl) this.shiftLane(-1);
        else queue(-1);
      }
      if (input.pressed('ArrowRight') || input.pressed('KeyD')) {
        if (canControl) this.shiftLane(1);
        else queue(1);
      }
    }

    const pointer = input.pointer;
    if (pointer.down) {
      if (!this.wasPointerDown) {
        // 按下第一帧的 dx 可能包含上一次手势的残留，跳过，避免误换道
        this.wasPointerDown = true;
        this.swipeAccum = 0;
      } else if (playing) {
        this.swipeAccum += pointer.dx;
        while (this.swipeAccum >= SWIPE_THRESHOLD) {
          this.swipeAccum -= SWIPE_THRESHOLD;
          if (canControl) this.shiftLane(1);
          else queue(1);
        }
        while (this.swipeAccum <= -SWIPE_THRESHOLD) {
          this.swipeAccum += SWIPE_THRESHOLD;
          if (canControl) this.shiftLane(-1);
          else queue(-1);
        }
      }
    } else if (this.wasPointerDown) {
      this.wasPointerDown = false;
      this.swipeAccum = 0;
    }
  }

  private shiftLane(direction: -1 | 1): void {
    if (
      this.mode !== 'run' ||
      this.ended ||
      this.shopOpen ||
      this.levelsOpen ||
      this.chainTimer > 0 ||
      this.jumpTimer > 0 ||
      this.staggerTimer > 0
    ) {
      return;
    }
    const next = clampLane(this.lane + direction);
    if (next === this.lane) return;
    this.lane = next;
    this.finishTutorial();
    this.sfx.whoosh();
  }

  /** 执行缓冲的换道输入（连斩 / 跳跃 / 受击停顿期间不执行，保留缓冲） */
  private flushQueuedShifts(): void {
    while (
      this.queuedShift !== 0 &&
      this.mode === 'run' &&
      !this.ended &&
      !this.shopOpen &&
      !this.levelsOpen &&
      this.chainTimer <= 0 &&
      this.jumpTimer <= 0 &&
      this.staggerTimer <= 0
    ) {
      const dir = this.queuedShift > 0 ? 1 : -1;
      this.queuedShift -= dir;
      this.shiftLane(dir);
    }
  }

  /* ---------------------------- 事件处理 ---------------------------- */

  private processEvents(): void {
    const events = this.run.segment.events;
    for (const event of events) {
      if (event.resolved) continue;
      if (this.run.progress < event.d) continue;
      if (event.kind === 'gate') {
        this.handleGate(event);
      } else if (event.kind === 'hazard') {
        this.handleHazard(event);
      } else if (event.kind === 'gem') {
        this.handleGem(event);
      } else if (event.kind === 'jump') {
        this.handleJump(event);
      } else if (event.kind === 'boss') {
        this.handleBoss(event);
      }
      if (this.mode === 'dead' || this.mode === 'boss') break;
    }
  }

  private handleGate(event: Extract<TrackEvent, { kind: 'gate' }>): void {
    const gate = event.gates[this.lane];
    this.run.level = applyGateEffect(this.run.level, gate.effect);
    this.run.score += gateScore(gate.effect);
    if (gate.effect.kind === 'gems') {
      this.addGems(gate.effect.amount);
    }
    event.resolved = true;
    this.world.onGatePassed(event.id, this.lane, gate.tone);
    this.world.addShake(0.1);
    this.world.kickFov(1.6);
    this.flash('up', 0.32);
    if (gate.effect.kind === 'mult') this.sfx.levelUp();
    else this.sfx.gate();
  }

  private handleHazard(event: Extract<TrackEvent, { kind: 'hazard' }>): void {
    const slot = event.slots[this.lane];
    event.resolved = true;
    // 空中/高台期间无视整排陷阱与敌群（含高等级敌群），不扣血不连斩
    if (this.jumpTimer > 0) return;
    if (!slot) return;
    if (slot.kind === 'trap') {
      this.takeTrapHit(event.id);
      return;
    }
    if (this.run.level >= slot.level) {
      this.run.level = killEnemyLevel(this.run.level, slot.level);
      this.run.score += enemyScore(slot.level);
      const count = Math.max(1, slot.count);
      // 锁输入/慢动作略早于演出收尾 0.08s，让下一次换道/选门有足够反应时间
      this.chainTimer = Math.max(0.26, enemyChainDuration(count, this.run.speed) - 0.08);
      this.queuedShift = 0;
      this.world.onEnemyKilled(event.id, this.lane, count, this.run.speed);
      this.showCombo(count, this.chainTimer / CHAIN_SLOW);
      this.world.addShake(0.36);
      this.world.kickFov(2.8);
      this.flash('up', 0.16);
      this.sfx.slash();
    } else {
      this.takeEnemyHit(slot.level);
    }
  }

  /** 撞到尖刺/路障：扣 1 点血并短暂停顿；血量归零才进入失败结算 */
  private takeTrapHit(eventId: number): void {
    const dead = damageRun(this.run);
    this.refreshHud();
    this.pulseHp();
    this.world.onTrapBroken(eventId, this.lane);
    if (dead) {
      this.fail();
      return;
    }
    this.staggerTimer = HIT_STAGGER_TIME;
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.clearCombo();
    this.world.onPlayerHurt(this.lane);
    this.world.addShake(0.55);
    this.world.kickFov(-2.8);
    this.flash('hit', 0.6);
    this.sfx.hurt();
  }

  /** 撞到等级高于自身的角魔：扣 1 血 + 掉级 + 短停顿；血量归零才进入失败结算 */
  private takeEnemyHit(enemyLevel: number): void {
    const dead = damageRun(this.run);
    this.refreshHud();
    this.pulseHp();
    if (dead) {
      this.fail();
      return;
    }
    const loss = enemyHitLevelLoss(enemyLevel);
    this.run.level = Math.max(1, this.run.level - loss);
    this.world.setLevel(this.run.level);
    this.staggerTimer = HIT_STAGGER_TIME;
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.clearCombo();
    this.world.onPlayerHurt(this.lane);
    this.world.addShake(0.55);
    this.world.kickFov(-2.8);
    this.flash('hit', 0.6);
    this.sfx.hurt();
    this.showLevelLoss(loss);
  }

  private handleGem(event: Extract<TrackEvent, { kind: 'gem' }>): void {
    event.resolved = true;
    if (event.lane !== this.lane) return;
    this.addGems(event.amount);
    this.run.score += GEM_SCORE;
    this.world.onGemTaken(event.id);
    this.world.addShake(0.06);
    this.world.kickFov(1.2);
    this.flash('gem', 0.2);
    this.sfx.gem();
  }

  private handleJump(event: Extract<TrackEvent, { kind: 'jump' }>): void {
    event.resolved = true;
    // 没踩到跳台不触发、无惩罚
    if (event.lane !== this.lane || this.jumpTimer > 0) return;
    const duration = JUMP_DISTANCE / Math.max(1, this.run.speed);
    this.jumpTimer = duration;
    this.addGems(event.gems);
    this.run.score += GEM_SCORE;
    this.world.onJumpStart(event.id, this.lane, duration);
    this.sfx.jump();
    this.world.addShake(0.18);
    this.world.kickFov(2.4);
    this.flash('gem', 0.22);
    this.refreshHud();
  }

  private handleBoss(event: Extract<TrackEvent, { kind: 'boss' }>): void {
    event.resolved = true;
    const effectiveLevel = this.run.level * (1 + this.save.upgrades.bossAttack / 100);
    this.bossWin = effectiveLevel >= event.level;
    this.run.progress = event.d;
    this.visualProgress = event.d;
    this.mode = 'boss';
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.bossCharged = false;
    this.bossCountered = false;
    this.world.onBossStart(event.id);
    this.world.addShake(0.5);
    this.flash('boss', 0.25);
    this.sfx.bossIntro();
  }

  private addGems(amount: number): void {
    this.save.gems = Math.min(MAX_LEVEL, this.save.gems + Math.max(0, Math.round(amount)));
    this.saveNow();
  }

  /**
   * 失败结算。keepBossPose=true 仅用于 Boss 失败演出：
   * 死亡姿态已由 world.onBossCounter() 启动、Boss 保留在场景中，不再清场也不重置死亡动画。
   */
  private fail(keepBossPose = false): void {
    if (this.ended) return;
    this.ended = true;
    this.mode = 'dead';
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.staggerTimer = 0;
    this.jumpTimer = 0;
    this.pendingReward = 0;
    this.pendingRoundBoss = false;
    this.rewardClaimed = false;
    this.pendingSkinUnlockId = null;
    this.clearCombo();
    this.hideLevelLoss();
    this.deadSpeed = keepBossPose ? 0 : this.run.speed;
    this.visualProgress = this.run.progress;
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.bossWin = false;
    this.bossCharged = false;
    this.bossCountered = false;
    if (keepBossPose) {
      // Boss 反击命中时已触发大震屏 / FOV 冲击 / 红闪 / 音效，这里只留轻微余震
      this.world.addShake(0.18);
      this.world.kickFov(-1.2);
    } else {
      this.world.onPlayerFail();
      this.world.clearTrack();
      this.world.addShake(0.95);
      this.world.kickFov(-6);
      this.flash('hit', 1);
      this.sfx.hit();
    }
    this.saveNow();
    this.syncFreeBoost();
    this.ctx.setScore(Math.floor(this.run.score));
    this.ctx.end();
  }

  /** 当前段之后的下一段（用于提前预载，保证事件从雾里连续驶近） */
  private nextSegmentFor(segment: Segment): Segment {
    if (segment.isBoss) return generateSegment(segment.stage + 1, 1);
    if (segment.round < ROUNDS_PER_STAGE) return generateSegment(segment.stage, segment.round + 1);
    return generateSegment(segment.stage, BOSS_SEGMENT_ROUND);
  }

  private updateBossCinematic(dt: number): void {
    this.bossTimer += dt;
    if (!this.bossWin) {
      this.updateBossLoseCinematic();
      return;
    }
    while (this.bossHitIndex < BOSS_HIT_TIMES.length && this.bossTimer >= BOSS_HIT_TIMES[this.bossHitIndex]) {
      const hit = this.bossHitIndex;
      this.bossHitIndex += 1;
      this.world.onBossHit(hit);
      this.sfx.bossHit();
      this.world.addShake(0.62);
      this.world.kickFov(3.8);
      this.flash('boss', 0.52);
    }
    if (!this.bossDefeated && this.bossTimer >= BOSS_DEFEAT_TIME) {
      this.bossDefeated = true;
      const cleared = this.run.stage;
      this.run.score += bossScore(cleared);
      this.sfx.bossDown();
      this.sfx.stageClear();
      this.world.onBossDefeated();
      this.world.addShake(1);
      this.world.kickFov(6);
      this.flash('boss', 1);
      this.showBanner(`第 ${cleared} 关 通过!`, 'clear');
      this.ctx.setScore(Math.floor(this.run.score));
      this.refreshHud();
    }
    if (this.bossTimer >= BOSS_END_TIME) {
      this.bossTimer = 0;
      this.bossHitIndex = 0;
      this.bossDefeated = false;
      this.bossWin = true;
      this.bossCharged = false;
      this.bossCountered = false;
      this.visualProgress = this.run.progress;
      this.jumpTimer = 0;
      this.chainTimer = 0;
      this.staggerTimer = 0;
      this.queuedShift = 0;
      this.wasPointerDown = false;
      this.swipeAccum = 0;
      this.world.clearTrack();
      this.clearCombo();
      this.enterReward();
    }
  }

  /**
   * 等级不足时的 Boss 战失败演出（约 1.38s 演出 + 1.52s 死亡保持 + 1.1s outro）：
   * 玩家两连斩 → Boss 蓄力 → Boss 反击击飞玩家 → 玩家倒地保持 → fail(true) 进入结束面板。
   */
  private updateBossLoseCinematic(): void {
    while (
      this.bossHitIndex < BOSS_LOSE_HIT_TIMES.length &&
      this.bossTimer >= BOSS_LOSE_HIT_TIMES[this.bossHitIndex]
    ) {
      const hit = this.bossHitIndex;
      this.bossHitIndex += 1;
      this.world.onBossHit(hit);
      this.sfx.slash();
      this.world.addShake(0.45);
      this.world.kickFov(3);
      this.flash('up', 0.18);
    }
    if (!this.bossCharged && this.bossTimer >= BOSS_LOSE_CHARGE_TIME) {
      this.bossCharged = true;
      this.world.onBossCharge();
      this.sfx.bossCharge();
      this.world.addShake(0.28);
      this.world.kickFov(1.6);
      this.flash('boss', 0.22);
    }
    if (!this.bossCountered && this.bossTimer >= BOSS_LOSE_SLAM_TIME) {
      this.bossCountered = true;
      this.world.onBossCounter();
      this.world.addShake(1.25);
      this.world.kickFov(-7);
      this.flash('hit', 0.95);
      this.showBanner('等级不足!', 'boss');
      this.sfx.bossSlam();
      this.sfx.hurt();
    }
    if (this.bossTimer >= BOSS_LOSE_END_TIME) {
      this.fail(true);
    }
  }

  /* ---------------------------- HUD / 商店 ---------------------------- */

  private refreshHud(force = false): void {
    const score = Math.floor(this.run.score);
    if (force || score !== this.shownScore) {
      this.shownScore = score;
      this.scoreValue.textContent = formatScore(score);
    }
    const displayStage = this.run.stage;
    if (force || displayStage !== this.shownStage) {
      this.shownStage = displayStage;
      this.stageNumber.textContent = String(displayStage);
    }
    if (force || this.run.round !== this.shownRound) {
      this.shownRound = this.run.round;
      this.updateStageNodes();
    }
    if (force || this.save.gems !== this.shownGems) {
      this.shownGems = this.save.gems;
      const gemText = formatScore(this.save.gems);
      this.gemValue.textContent = gemText;
      this.shopGemValue.textContent = gemText;
    }
    if (force || this.run.hp !== this.shownHp) {
      this.shownHp = this.run.hp;
      this.updateHearts();
    }
    this.syncFreeBoost();
  }

  private updateHearts(): void {
    const hp = Math.max(0, Math.min(MAX_HP, Math.floor(this.run.hp)));
    this.hearts.forEach((heart, index) => {
      heart.classList.toggle('is-empty', index >= hp);
    });
    this.hpEl.setAttribute('aria-label', `生命值 ${hp}/${MAX_HP}`);
  }

  /** 扣血时重播爱心受击动画（容器抖动 + 失去的那颗爱心碎裂变灰） */
  private pulseHp(): void {
    window.clearTimeout(this.hpHitTimer);
    this.hpEl.classList.remove('is-hit');
    for (const heart of this.hearts) heart.classList.remove('is-hit');
    const lostIndex = Math.max(0, Math.min(MAX_HP - 1, Math.floor(this.run.hp)));
    const lostHeart = this.hearts[lostIndex];
    void this.hpEl.offsetWidth;
    this.hpEl.classList.add('is-hit');
    if (lostHeart) lostHeart.classList.add('is-hit');
    this.hpHitTimer = window.setTimeout(() => {
      this.hpEl.classList.remove('is-hit');
      for (const heart of this.hearts) heart.classList.remove('is-hit');
      this.hpHitTimer = 0;
    }, 460);
  }

  private clearHpHit(): void {
    window.clearTimeout(this.hpHitTimer);
    this.hpHitTimer = 0;
    this.hpEl.classList.remove('is-hit');
    for (const heart of this.hearts) heart.classList.remove('is-hit');
  }

  private updateStageNodes(): void {
    const round = this.run.round;
    const bossRound = round === BOSS_SEGMENT_ROUND;
    this.stageNodes.forEach((node, index) => {
      const nodeIndex = index + 1;
      const done = bossRound || nodeIndex < round;
      const active = !bossRound && nodeIndex === round;
      node.classList.toggle('is-done', done);
      node.classList.toggle('is-active', active);
    });
    this.bossNode.classList.toggle('is-active', bossRound);
  }

  private showBanner(text: string, tone: BannerTone): void {
    this.bannerEl.textContent = text;
    this.bannerEl.dataset.tone = tone;
    this.bannerEl.classList.remove('is-show');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('is-show');
  }

  private showAdTip(): void {
    window.clearTimeout(this.adTipTimer);
    this.adTipEl.hidden = false;
    this.adTipEl.classList.add('is-show');
    this.adTipTimer = window.setTimeout(() => {
      this.hideAdTip();
    }, AD_TIP_MS);
  }

  private hideAdTip(): void {
    window.clearTimeout(this.adTipTimer);
    this.adTipTimer = 0;
    this.adTipEl.classList.remove('is-show');
    this.adTipEl.hidden = true;
  }

  private showCombo(count: number, realDuration = 0.9): void {
    if (count < 2) return;
    this.comboNum.textContent = `×${count}`;
    this.comboEl.classList.remove('is-show');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('is-show');
    window.clearTimeout(this.comboHideTimer);
    this.comboHideTimer = window.setTimeout(() => {
      this.comboEl.classList.remove('is-show');
      this.comboHideTimer = 0;
    }, Math.max(900, Math.round(realDuration * 1000 + 150)));
  }

  private clearCombo(): void {
    window.clearTimeout(this.comboHideTimer);
    this.comboHideTimer = 0;
    this.comboEl?.classList.remove('is-show');
  }

  /** 复用同一个 DOM 节点播放红色等级损失飘字（约 0.8s），连续触发会取消上一次动画 */
  private showLevelLoss(loss: number): void {
    this.hideLevelLoss();
    this.levelLossEl.textContent = `-${loss} lv`;
    this.levelLossAnim = this.levelLossEl.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -34%) scale(0.7)' },
        { opacity: 1, offset: 0.16, transform: 'translate(-50%, -50%) scale(1.12)' },
        { opacity: 1, offset: 0.68, transform: 'translate(-50%, -64%) scale(1)' },
        { opacity: 0, transform: 'translate(-50%, -84%) scale(0.96)' },
      ],
      { duration: 800, easing: 'cubic-bezier(0.18, 0.9, 0.22, 1)', fill: 'forwards' },
    );
    this.levelLossTimer = window.setTimeout(() => this.hideLevelLoss(), 820);
  }

  private hideLevelLoss(): void {
    window.clearTimeout(this.levelLossTimer);
    this.levelLossTimer = 0;
    this.levelLossAnim?.cancel();
    this.levelLossAnim = null;
    this.levelLossEl.style.opacity = '0';
    this.levelLossEl.textContent = '';
  }

  private flash(tone: FlashTone, alpha: number): void {
    this.flashEl.dataset.tone = tone;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
    this.flashEl.style.opacity = this.flashAlpha.toFixed(3);
  }

  private updateFlash(dt: number): void {
    if (this.flashAlpha <= 0) return;
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    this.flashEl.style.opacity = this.flashAlpha.toFixed(3);
  }

  private finishTutorial(): void {
    this.tutorialEl.classList.remove('is-show');
    if (!this.save.tutorialSeen) {
      this.save.tutorialSeen = true;
      this.saveNow();
    }
  }

  private updateMuteButton(): void {
    const muted = this.save.muted;
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.muteBtn.setAttribute('aria-label', muted ? '开启音效' : '静音');
    this.muteBtn.title = muted ? '开启音效' : '静音';
  }

  private toggleMute(): void {
    this.muteBtn.blur();
    this.save.muted = !this.save.muted;
    this.sfx.setMuted(this.save.muted);
    if (!this.save.muted) {
      this.sfx.unlock();
      this.sfx.click();
    }
    this.saveNow();
    this.updateMuteButton();
  }

  private openShop(tab?: ShopTab): void {
    if ((this.mode !== 'run' && this.mode !== 'ready') || this.ended || this.shopOpen || this.levelsOpen) return;
    // 让 HUD 按钮失焦，避免关闭商店后方向键被按钮焦点吞掉
    this.shopBtn.blur();
    if (tab) this.activeTab = tab;
    this.shopOpen = true;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.shopHint.textContent = '';
    this.shopEl.hidden = false;
    this.syncFreeBoost();
    this.renderShop();
    this.sfx.click();
    this.shopCloseBtn.focus({ preventScroll: true });
  }

  private closeShop(withSound = true): void {
    const wasOpen = this.shopOpen;
    this.shopOpen = false;
    this.shopEl.hidden = true;
    this.shopHint.textContent = '';
    this.syncFreeBoost();
    if (wasOpen && withSound) this.sfx.click();
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.shopEl.contains(active)) active.blur();
  }

  /* ---------------------------- 选关面板 ---------------------------- */

  private openLevels(): void {
    if (this.ended || this.levelsOpen || this.shopOpen) return;
    if (this.mode !== 'run' && this.mode !== 'ready') return;
    this.closeShop(false);
    this.sfx.unlock();
    this.levelsOpen = true;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.syncLevelsSelection();
    this.levelsEl.hidden = false;
    this.levelsEl.classList.remove('is-show');
    void this.levelsEl.offsetWidth;
    this.levelsEl.classList.add('is-show');
    this.syncFreeBoost();
    this.sfx.click();
    this.levelsCloseBtn.focus({ preventScroll: true });
  }

  private closeLevels(withSound = true): void {
    if (!this.levelsOpen) return;
    this.levelsOpen = false;
    this.levelsEl.classList.remove('is-show');
    this.levelsEl.hidden = true;
    this.syncFreeBoost();
    if (withSound) this.sfx.click();
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.levelsEl.contains(active)) active.blur();
    this.levelsBtn.blur();
  }

  private syncLevelsSelection(): void {
    const rawStage =
      this.run.stage >= 1 && this.run.stage <= LEVEL_COUNT ? this.run.stage : this.save.selectedLevel;
    const current = Math.min(LEVEL_COUNT, Math.max(1, Math.floor(rawStage)));
    for (const item of this.levelBtns) {
      const isCurrent = item.stage === current;
      item.el.classList.toggle('is-current', isCurrent);
      if (isCurrent) item.el.setAttribute('aria-current', 'true');
      else item.el.removeAttribute('aria-current');
    }
  }

  private selectLevel(stage: number): void {
    const safe = Math.min(LEVEL_COUNT, Math.max(1, Math.floor(stage)));
    this.closeLevels(false);
    this.save.selectedLevel = safe;
    this.saveNow();
    this.ended = false;
    this.run = createRunAtLevel(safe, this.startLevelBonus());
    this.ctx.setScore(0);
    this.enterReady();
    this.syncLevelsSelection();
    this.sfx.click();
  }

  private renderShop(): void {
    this.shopGemValue.textContent = formatScore(this.save.gems);
    this.shopTabs.forEach((btn, index) => {
      const active = TAB_ORDER[index] === this.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    this.shopList.replaceChildren();

    const entries = SHOP_ENTRIES[this.activeTab];
    const owned =
      this.activeTab === 'skins'
        ? this.save.owned.skins
        : this.activeTab === 'weapons'
          ? this.save.owned.weapons
          : this.save.owned.themes;
    const equippedId =
      this.activeTab === 'skins' ? this.save.skin : this.activeTab === 'weapons' ? this.save.weapon : this.save.theme;
    const unlockEntries = SHOP_ENTRIES.skins.filter((item) => item.unlockOnly);
    const unlockStatus = unlockStatusFor(this.save);

    for (const entry of entries) {
      const ownedItem = owned.includes(entry.id);
      const equipped = equippedId === entry.id;
      const lockedUnlock = entry.unlockOnly && !ownedItem;
      const card = el('button', 'br-item');
      card.type = 'button';
      card.dataset.id = entry.id;
      card.classList.toggle('is-equipped', equipped);
      card.classList.toggle('is-owned', ownedItem);
      card.classList.toggle('is-locked', !ownedItem);
      card.classList.toggle('is-unlock-locked', lockedUnlock);

      const swatch = el('span', 'br-swatch');
      for (const color of entry.swatch) {
        const dot = el('i');
        dot.style.background = color;
        swatch.append(dot);
      }
      card.append(swatch, el('span', 'br-item-name', entry.name), el('span', 'br-item-desc', entry.desc));

      const foot = el('span', 'br-item-foot');
      if (equipped) {
        foot.append(el('span', 'br-item-state', '已装备'));
      } else if (ownedItem) {
        foot.append(el('span', 'br-item-state', '点击装备'));
      } else if (lockedUnlock) {
        const unlockIndex = unlockEntries.findIndex((item) => item.id === entry.id);
        const need = unlockStatus.need;
        const progress = Math.max(
          0,
          Math.min(unlockStatus.totalCount * need, this.save.unlockProgress),
        );
        const current =
          unlockIndex < 0 ? 0 : Math.max(0, Math.min(need, progress - unlockIndex * need));
        foot.append(
          el('span', 'br-item-lock', `通关解锁 ${current}/${need}`),
          el('span', 'br-item-state', '未解锁'),
        );
      } else {
        const price = el('span', 'br-item-price');
        price.append(iconSpan(ICON_GEM, 'br-ico br-ico-sm'), document.createTextNode(formatScore(entry.price)));
        foot.append(price, el('span', 'br-item-state', this.save.gems >= entry.price ? '可购买' : '宝石不足'));
      }
      card.append(foot);
      card.addEventListener('click', () => this.handleShopPick(this.activeTab, entry.id, card));
      this.shopList.append(card);
    }
  }

  private handleShopPick(tab: ShopTab, id: string, card: HTMLButtonElement): void {
    const entry = SHOP_ENTRIES[tab].find((item) => item.id === id);
    if (!entry) return;
    const result = trySelectOrBuy(this.save, tab, id);
    if (result.result === 'unknown') return;
    if (result.result === 'locked') {
      this.sfx.click();
      const unlockEntries = SHOP_ENTRIES.skins.filter((item) => item.unlockOnly);
      const status = unlockStatusFor(this.save);
      const index = unlockEntries.findIndex((item) => item.id === id);
      const need = status.need;
      const progress = Math.max(0, Math.min(status.totalCount * need, this.save.unlockProgress));
      const current = index < 0 ? 0 : Math.max(0, Math.min(need, progress - index * need));
      this.shopHint.textContent = `新角色解锁：完成任意阶段推进进度（当前 ${current}/${need}）`;
      return;
    }
    if (result.result === 'insufficient') {
      this.sfx.error();
      this.shopHint.textContent = `宝石不足，还差 ${formatScore(result.missing)} 颗`;
      card.classList.remove('is-shake');
      void card.offsetWidth;
      card.classList.add('is-shake');
      card.addEventListener('animationend', () => card.classList.remove('is-shake'), { once: true });
      return;
    }

    this.saveNow();
    if (tab === 'themes') {
      this.world.setTheme(this.save.theme);
    } else {
      this.world.setLoadout(this.save.skin, this.save.weapon);
    }
    if (result.result === 'bought') this.sfx.buy();
    else this.sfx.click();
    this.shopHint.textContent =
      result.result === 'bought' ? `已解锁并装备「${entry.name}」` : `已装备「${entry.name}」`;
    this.refreshHud(true);
    this.renderShop();
  }
}
