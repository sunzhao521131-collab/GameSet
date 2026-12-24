import * as THREE from 'three';
import { strings } from '@/strings';
import type { GameContext, GameModule } from '@/mountGame';
import {
  BOSS_SEGMENT_ROUND,
  GEM_SCORE,
  HIT_STAGGER_TIME,
  JUMP_DISTANCE,
  MAX_HP,
  ROUNDS_PER_STAGE,
  SHOP_ENTRIES,
  UNLOCK_STAGES_PER_CHARACTER,
  applyGateEffect,
  bossScore,
  clampLane,
  createRun,
  damageRun,
  enemyChainDuration,
  enemyScore,
  enterNextSegment,
  enterNextStage,
  formatScore,
  gateScore,
  generateSegment,
  getSkin,
  hexColor,
  killEnemyLevel,
  loadSave,
  recordStageClear,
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
const TUTORIAL_SECONDS = 4;
const BOSS_HIT_TIMES: readonly number[] = [0.15, 0.38, 0.61, 0.84, 1.07];
const BOSS_DEFEAT_TIME = 1.25;
const BOSS_END_TIME = 2.05;
/** 解锁面板出现后忽略继续输入的时间（防误触/连按） */
const UNLOCK_READY_DELAY = 0.45;

type Mode = 'run' | 'boss' | 'dead' | 'clear';
type FlashTone = 'up' | 'gem' | 'boss' | 'hit';
type BannerTone = 'normal' | 'clear' | 'boss';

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
const ICON_SKIN_URL = new URL('./assets/icon-skin.svg', import.meta.url).href;
const ICON_WEAPON_URL = new URL('./assets/icon-weapon.svg', import.meta.url).href;
const ICON_COLOR_URL = new URL('./assets/icon-color.svg', import.meta.url).href;

/** 解锁面板的角色剪影（净室原创双刃战士，颜色由 CSS 变量驱动） */
const HERO_PORTRAIT_SVG =
  '<svg viewBox="0 0 100 100" aria-hidden="true">' +
  '<path class="br-hero-cape" d="M36 44 C30 54 26 64 24 72 Q37 68 50 70 Q63 68 76 72 C74 64 70 54 64 44 Z"/>' +
  '<path class="br-hero-scarf" d="M40 48 C31 49 22 52 15 56 C22 59 31 56 39 53 Z"/>' +
  '<path class="br-hero-scarf" d="M60 48 C69 49 78 52 85 56 C78 59 69 56 61 53 Z"/>' +
  '<rect class="br-hero-body" x="39" y="68" width="9" height="16" rx="4.5"/>' +
  '<rect class="br-hero-body" x="52" y="68" width="9" height="16" rx="4.5"/>' +
  '<rect class="br-hero-trim" x="37.5" y="79" width="12" height="10" rx="5"/>' +
  '<rect class="br-hero-trim" x="50.5" y="79" width="12" height="10" rx="5"/>' +
  '<rect class="br-hero-body" x="37" y="46" width="26" height="29" rx="11"/>' +
  '<rect class="br-hero-trim" x="40" y="63" width="20" height="4" rx="2"/>' +
  '<rect class="br-hero-body" x="28" y="47" width="8" height="20" rx="4" transform="rotate(35 32 57)"/>' +
  '<rect class="br-hero-body" x="64" y="47" width="8" height="20" rx="4" transform="rotate(-35 68 57)"/>' +
  '<path class="br-hero-blade" d="M25 61 C18 54 13 45 10 36 C17 41 24 48 30 56 Z"/>' +
  '<rect class="br-hero-mask" x="23" y="56.2" width="10" height="3.6" rx="1.8" transform="rotate(-38 28 58)"/>' +
  '<path class="br-hero-blade" d="M75 61 C82 54 87 45 90 36 C83 41 76 48 70 56 Z"/>' +
  '<rect class="br-hero-mask" x="67" y="56.2" width="10" height="3.6" rx="1.8" transform="rotate(38 72 58)"/>' +
  '<circle class="br-hero-trim" cx="25" cy="65" r="5.5"/>' +
  '<circle class="br-hero-trim" cx="75" cy="65" r="5.5"/>' +
  '<circle class="br-hero-body" cx="50" cy="31" r="17"/>' +
  '<ellipse cx="43" cy="22" rx="7" ry="4" transform="rotate(-28 43 22)" fill="rgba(255,255,255,0.5)"/>' +
  '<ellipse cx="44" cy="53" rx="5" ry="2.5" transform="rotate(-25 44 53)" fill="rgba(255,255,255,0.28)"/>' +
  '<ellipse class="br-hero-mask" cx="44" cy="32" rx="1.8" ry="2.4"/>' +
  '<ellipse class="br-hero-mask" cx="56" cy="32" rx="1.8" ry="2.4"/>' +
  '<rect class="br-hero-scarf" x="38" y="44" width="24" height="6" rx="3"/>' +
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
  readonly outro = 0.65;

  private readonly ctx: GameContext;
  private readonly world: World;
  private readonly sfx = new Sfx();
  private save: SaveData;
  private run: RunState = createRun();

  private mode: Mode = 'run';
  private ended = false;
  private shopOpen = false;
  private activeTab: ShopTab = 'skins';
  private lane = 1;
  private bossTimer = 0;
  private bossHitIndex = 0;
  private bossDefeated = false;
  private deadSpeed = 0;
  private visualProgress = 0;
  /** 连斩演出期间锁住换道输入（与 World 的连斩动画/逐个击杀同步），期间输入进入缓冲 */
  private chainTimer = 0;
  private queuedShift = 0;
  /** 撞到障碍物后的短暂停顿计时（真实时间），期间不前进、不接受换道输入 */
  private staggerTimer = 0;
  /** 踩跳台后的空中/高台计时（与进度同基的模拟时间，秒） */
  private jumpTimer = 0;
  /** 通过面板状态 */
  private pendingUnlock: StageUnlockResult | null = null;
  private clearedStage = 0;
  private unlockReadyTimer = 0;
  private comboHideTimer = 0;
  private flashAlpha = 0;
  private tutorialActive = false;
  private tutorialTimer = 0;
  private wasPointerDown = false;
  private swipeAccum = 0;
  private tapDist = 0;
  private tapTime = 0;
  private shownScore = -1;
  private shownStage = -1;
  private shownRound = -1;
  private shownGems = -1;
  private shownHp = -1;
  private hpHitTimer = 0;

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
  private readonly bannerEl: HTMLDivElement;
  private readonly tutorialEl: HTMLDivElement;
  private readonly flashEl: HTMLDivElement;
  private readonly comboEl: HTMLDivElement;
  private readonly comboNum: HTMLElement;
  private readonly shopEl: HTMLDivElement;
  private readonly shopGemValue: HTMLElement;
  private readonly shopTabs: HTMLButtonElement[] = [];
  private readonly shopList: HTMLDivElement;
  private readonly shopHint: HTMLElement;
  private readonly shopCloseBtn: HTMLButtonElement;
  private readonly unlockEl: HTMLDivElement;
  private readonly unlockTag: HTMLElement;
  private readonly unlockTitle: HTMLElement;
  private readonly unlockHero: HTMLDivElement;
  private readonly unlockName: HTMLElement;
  private readonly unlockDesc: HTMLElement;
  private readonly unlockPips: HTMLSpanElement[] = [];
  private readonly unlockProgressText: HTMLElement;
  private readonly unlockBadge: HTMLElement;
  private readonly unlockContinueBtn: HTMLButtonElement;
  private readonly unlockHint: HTMLElement;

  private readonly onWindowKeyDown = (): void => {
    this.sfx.unlock();
  };

  private readonly onUnlockContinue = (): void => {
    this.unlockContinueBtn.blur();
    this.continueAfterClear();
  };

  private readonly onCanvasPointerDown = (): void => {
    this.sfx.unlock();
  };

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.save = loadSave();
    this.world = new World(this.scene, this.camera);
    this.world.setTheme(this.save.theme);
    this.world.setLoadout(this.save.skin, this.save.weapon);
    this.world.setLevel(1);
    this.sfx.setMuted(this.save.muted);

    // ---------- HUD ----------
    this.hudRoot = el('div', 'br-hud');
    this.hudRoot.hidden = true;
    this.hudRoot.append(el('div', 'br-scrim'));

    const top = el('div', 'br-top');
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
    top.append(scoreBox, stage, tools);
    this.hudRoot.append(top);

    // 右侧竖排大按钮：皮肤 / 武器 / 颜色
    const side = el('div', 'br-side');
    const sideDefs: readonly { readonly tab: ShopTab; readonly label: string; readonly icon: string }[] = [
      { tab: 'skins', label: '皮肤', icon: ICON_SKIN_URL },
      { tab: 'weapons', label: '武器', icon: ICON_WEAPON_URL },
      { tab: 'themes', label: '颜色', icon: ICON_COLOR_URL },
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

    this.flashEl = el('div', 'br-flash');
    this.flashEl.dataset.tone = 'up';
    this.hudRoot.append(this.flashEl);

    this.comboEl = el('div', 'br-combo');
    this.comboEl.append(el('span', 'br-combo-label', '连斩'));
    this.comboNum = el('b', 'br-combo-num', '×0');
    this.comboEl.append(this.comboNum);
    this.hudRoot.append(this.comboEl);

    // ---------- 关卡通过 / 新角色解锁进度面板 ----------
    this.unlockEl = el('div', 'br-unlock');
    this.unlockEl.hidden = true;
    this.unlockEl.setAttribute('role', 'dialog');
    this.unlockEl.setAttribute('aria-modal', 'true');
    this.unlockEl.setAttribute('aria-label', '关卡通过');
    const unlockCard = el('div', 'br-unlock-card');
    const unlockHead = el('div', 'br-unlock-head');
    this.unlockTag = el('span', 'br-unlock-tag', '关卡通过');
    this.unlockTitle = el('h3', 'br-unlock-title', '新角色解锁进度');
    unlockHead.append(this.unlockTag, this.unlockTitle);

    const unlockBody = el('div', 'br-unlock-body');
    this.unlockHero = el('div', 'br-unlock-hero');
    const portrait = el('div', 'br-unlock-portrait');
    portrait.innerHTML = HERO_PORTRAIT_SVG;
    const unlockInfo = el('div', 'br-unlock-info');
    this.unlockName = el('div', 'br-unlock-name', '');
    this.unlockDesc = el('div', 'br-unlock-desc', '');
    unlockInfo.append(this.unlockName, this.unlockDesc);
    this.unlockHero.append(portrait, unlockInfo);

    const unlockProgress = el('div', 'br-unlock-progress');
    const progressRow = el('div', 'br-unlock-progress-row');
    const pips = el('div', 'br-unlock-pips');
    for (let i = 0; i < UNLOCK_STAGES_PER_CHARACTER; i += 1) {
      const pip = el('span', 'br-unlock-pip');
      pip.setAttribute('aria-hidden', 'true');
      pips.append(pip);
      this.unlockPips.push(pip);
    }
    this.unlockProgressText = el('span', 'br-unlock-progress-text', '');
    progressRow.append(pips, this.unlockProgressText);
    this.unlockBadge = el('div', 'br-unlock-badge');
    this.unlockBadge.hidden = true;
    unlockProgress.append(progressRow, this.unlockBadge);
    unlockBody.append(this.unlockHero, unlockProgress);

    const unlockActions = el('div', 'br-unlock-actions');
    this.unlockContinueBtn = el('button', 'br-unlock-continue', '继续下一关');
    this.unlockContinueBtn.type = 'button';
    this.unlockContinueBtn.addEventListener('click', this.onUnlockContinue);
    this.unlockHint = el('div', 'br-unlock-hint', '点击或按 Enter / 空格继续');
    unlockActions.append(this.unlockContinueBtn, this.unlockHint);

    unlockCard.append(unlockHead, unlockBody, unlockActions);
    this.unlockEl.append(unlockCard);
    this.hudRoot.append(this.unlockEl);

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

    ctx.hud.append(this.hudRoot);

    this.unsubResize = ctx.on('resize', () => this.handleResize());
    window.addEventListener('keydown', this.onWindowKeyDown);
    ctx.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.updateMuteButton();
    this.handleResize();
    this.refreshHud(true);
  }

  /* ---------------------------- 外壳生命周期 ---------------------------- */

  onStart(): void {
    this.closeShop(false);
    this.run = createRun();
    this.mode = 'run';
    this.ended = false;
    this.lane = 1;
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.deadSpeed = 0;
    this.visualProgress = 0;
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.staggerTimer = 0;
    this.jumpTimer = 0;
    this.pendingUnlock = null;
    this.clearedStage = 0;
    this.unlockReadyTimer = 0;
    this.hideUnlockPanel();
    this.clearCombo();
    this.clearHpHit();
    this.flashAlpha = 0;
    this.flashEl.style.opacity = '0';
    this.flashEl.dataset.tone = 'up';
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.tapDist = 0;
    this.tapTime = 0;
    this.tutorialActive = false;
    this.tutorialTimer = 0;
    this.tutorialEl.classList.remove('is-show');
    this.shownScore = -1;
    this.shownStage = -1;
    this.shownRound = -1;
    this.shownGems = -1;
    this.shownHp = -1;

    this.world.resetRun();
    this.world.setTheme(this.save.theme);
    this.world.setLoadout(this.save.skin, this.save.weapon);
    this.world.loadSegment(this.run.segment);
    this.world.preloadSegment(this.nextSegmentFor(this.run.segment));
    this.world.setLevel(this.run.level);
    this.sfx.setMuted(this.save.muted);
    this.sfx.unlock();
    this.updateMuteButton();
    this.hudRoot.hidden = false;
    this.ctx.setScore(0);
    this.refreshHud(true);

    if (!this.save.tutorialSeen) {
      this.tutorialActive = true;
      this.tutorialTimer = 0;
      this.tutorialEl.classList.add('is-show');
    }
    this.showBanner('第 1 段', 'normal');
  }

  onPause(): void {
    this.closeShop(false);
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.queuedShift = 0;
    writeSave(this.save);
  }

  onResume(): void {
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.queuedShift = 0;
    this.sfx.unlock();
  }

  onEnd(): void {
    this.ended = true;
    this.hideUnlockPanel();
    this.closeShop(false);
    writeSave(this.save);
  }

  dispose(): void {
    this.unsubResize();
    window.removeEventListener('keydown', this.onWindowKeyDown);
    this.ctx.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    this.unlockContinueBtn.removeEventListener('click', this.onUnlockContinue);
    this.clearCombo();
    this.clearHpHit();
    this.hudRoot.remove();
    this.world.dispose();
    this.sfx.dispose();
  }

  /* ---------------------------- 主循环 ---------------------------- */

  private currentMode(): Mode {
    return this.mode;
  }

  update(dt: number, time: number): void {
    if (this.shopOpen) return;
    if (this.mode === 'run' && this.chainTimer > 0 && this.staggerTimer <= 0) {
      this.chainTimer = Math.max(0, this.chainTimer - dt * CHAIN_SLOW);
      if (this.chainTimer <= 0) this.flushQueuedShifts();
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

    if (this.mode === 'clear') {
      this.updateClearFrame(dt, time);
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
      if (this.currentMode() === 'clear') {
        this.updateClearFrame(dt, time);
        return;
      }
    }

    this.handleInput(dt);

    if (this.staggerTimer > 0) {
      this.staggerTimer = Math.max(0, this.staggerTimer - dt);
      this.updateStaggerFrame(dt, time);
      return;
    }

    this.updateTutorial(dt);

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

    if (this.run.round !== BOSS_SEGMENT_ROUND && this.run.progress >= this.run.segment.length) {
      this.nextSegment();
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

  /* ---------------------------- 输入 ---------------------------- */

  private handleResize(): void {
    this.world.resize();
  }

  private handleInput(dt: number): void {
    const input = this.ctx.input;
    const playing =
      this.mode === 'run' && !this.shopOpen && !this.ended && this.staggerTimer <= 0;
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
        this.tapDist = 0;
        this.tapTime = 0;
      } else {
        this.tapTime += dt;
        this.tapDist += Math.abs(pointer.dx) + Math.abs(pointer.dy);
        if (playing) {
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
      }
    } else if (this.wasPointerDown) {
      this.wasPointerDown = false;
      // 轻点画布左右半边换道（快速轻点且几乎没有位移）
      if (playing && this.tapTime < 0.28 && this.tapDist < 14) {
        const dir: -1 | 1 = pointer.x < 0 ? -1 : 1;
        if (canControl) this.shiftLane(dir);
        else queue(dir);
      }
      this.swipeAccum = 0;
    }
  }

  private shiftLane(direction: -1 | 1): void {
    if (
      this.mode !== 'run' ||
      this.ended ||
      this.shopOpen ||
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
      this.fail();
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
    if (this.run.level >= event.level) {
      this.run.progress = event.d;
      this.visualProgress = event.d;
      this.mode = 'boss';
      this.bossTimer = 0;
      this.bossHitIndex = 0;
      this.bossDefeated = false;
      this.world.onBossStart(event.id);
      this.world.addShake(0.5);
      this.flash('boss', 0.25);
      this.sfx.bossIntro();
    } else {
      this.fail();
    }
  }

  private addGems(amount: number): void {
    this.save.gems += Math.max(0, Math.round(amount));
    writeSave(this.save);
  }

  private fail(): void {
    if (this.ended) return;
    this.ended = true;
    this.mode = 'dead';
    this.chainTimer = 0;
    this.queuedShift = 0;
    this.staggerTimer = 0;
    this.jumpTimer = 0;
    this.pendingUnlock = null;
    this.clearedStage = 0;
    this.unlockReadyTimer = 0;
    this.hideUnlockPanel();
    this.clearCombo();
    this.deadSpeed = this.run.speed;
    this.visualProgress = this.run.progress;
    this.world.onPlayerFail();
    this.world.clearTrack();
    this.world.addShake(0.95);
    this.world.kickFov(-6);
    this.flash('hit', 1);
    this.sfx.hit();
    writeSave(this.save);
    this.ctx.setScore(Math.floor(this.run.score));
    this.ctx.end();
  }

  /** 当前段之后的下一段（用于提前预载，保证事件从雾里连续驶近） */
  private nextSegmentFor(segment: Segment): Segment {
    if (segment.isBoss) return generateSegment(segment.stage + 1, 1);
    if (segment.round < ROUNDS_PER_STAGE) return generateSegment(segment.stage, segment.round + 1);
    return generateSegment(segment.stage, BOSS_SEGMENT_ROUND);
  }

  private nextSegment(): void {
    const segment = enterNextSegment(this.run);
    this.visualProgress = 0;
    this.world.loadSegment(segment);
    this.world.preloadSegment(this.nextSegmentFor(segment));
    if (this.run.round === BOSS_SEGMENT_ROUND) {
      this.showBanner(`第 ${this.run.stage} 关 · 首领`, 'boss');
      this.sfx.gate();
    } else {
      this.showBanner(`第 ${this.run.round} 段`, 'normal');
    }
  }

  private updateBossCinematic(dt: number): void {
    this.bossTimer += dt;
    while (this.bossHitIndex < BOSS_HIT_TIMES.length && this.bossTimer >= BOSS_HIT_TIMES[this.bossHitIndex]) {
      const hit = this.bossHitIndex;
      this.bossHitIndex += 1;
      this.world.onBossHit(hit);
      this.sfx.bossHit();
      this.world.addShake(0.55);
      this.world.kickFov(3.6);
      this.flash('boss', 0.5);
    }
    if (!this.bossDefeated && this.bossTimer >= BOSS_DEFEAT_TIME) {
      this.bossDefeated = true;
      const cleared = this.run.stage;
      this.run.score += bossScore(cleared);
      const unlock = recordStageClear(this.save);
      writeSave(this.save);
      this.pendingUnlock = unlock;
      this.clearedStage = cleared;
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
      const unlock = this.pendingUnlock;
      this.mode = 'clear';
      this.bossTimer = 0;
      this.bossHitIndex = 0;
      this.bossDefeated = false;
      this.visualProgress = this.run.progress;
      this.unlockReadyTimer = UNLOCK_READY_DELAY;
      this.jumpTimer = 0;
      this.chainTimer = 0;
      this.staggerTimer = 0;
      this.queuedShift = 0;
      this.wasPointerDown = false;
      this.swipeAccum = 0;
      this.world.clearTrack();
      this.clearCombo();
      this.showUnlockPanel(this.clearedStage, unlock);
      if (unlock?.unlockedNow) this.sfx.buy();
      else this.sfx.gate();
    }
  }

  /** 关卡通过面板期间的静止帧：场景/角色停住，只衰减特效并等待继续输入 */
  private updateClearFrame(dt: number, time: number): void {
    this.unlockReadyTimer = Math.max(0, this.unlockReadyTimer - dt);
    this.updateUnlockReadyState();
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
    if (this.unlockReadyTimer <= 0) {
      const input = this.ctx.input;
      if (input.pressed('Enter') || input.pressed('Space')) this.continueAfterClear();
    }
  }

  /** 解锁面板上点击/按键继续：进入下一关（保留等级/得分/宝石/生命值） */
  private continueAfterClear(): void {
    if (this.mode !== 'clear' || this.unlockReadyTimer > 0 || this.ended) return;
    this.hideUnlockPanel();
    this.pendingUnlock = null;
    this.clearedStage = 0;
    this.unlockReadyTimer = 0;
    const segment = enterNextStage(this.run);
    this.visualProgress = 0;
    this.mode = 'run';
    this.lane = 1;
    this.bossTimer = 0;
    this.bossHitIndex = 0;
    this.bossDefeated = false;
    this.chainTimer = 0;
    this.staggerTimer = 0;
    this.queuedShift = 0;
    this.jumpTimer = 0;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.world.resetRun();
    this.world.loadSegment(segment);
    this.world.preloadSegment(this.nextSegmentFor(segment));
    this.world.setLevel(this.run.level);
    this.showBanner(`第 ${this.run.round} 段`, 'normal');
    this.sfx.gate();
    this.refreshHud(true);
  }

  private showUnlockPanel(stage: number, unlock: StageUnlockResult | null): void {
    const status = unlockStatusFor(this.save);
    const info: StageUnlockResult = unlock ?? {
      progress: Math.max(0, Math.min(this.save.unlockProgress, status.totalCount * status.need)),
      targetIndex: 0,
      targetSkinId: status.targetSkinId,
      current: status.current,
      need: status.need,
      unlockedNow: null,
      allDone: status.allDone,
      totalOwned: status.totalOwned,
      totalCount: status.totalCount,
    };
    const need = info.need > 0 ? info.need : UNLOCK_STAGES_PER_CHARACTER;
    const skin = getSkin(info.unlockedNow ?? info.targetSkinId ?? 'sakura');

    this.unlockTag.textContent = `第 ${stage} 关 通过!`;
    this.unlockTitle.textContent = info.unlockedNow
      ? '新角色解锁！'
      : info.allDone
        ? '全部新角色已解锁！'
        : '新角色解锁进度';

    this.unlockHero.style.setProperty('--hero-body', hexColor(skin.body));
    this.unlockHero.style.setProperty('--hero-cape', hexColor(skin.cape));
    this.unlockHero.style.setProperty('--hero-scarf', hexColor(skin.scarf));
    this.unlockHero.style.setProperty('--hero-mask', hexColor(skin.mask));
    this.unlockHero.style.setProperty('--hero-trim', hexColor(skin.trim));
    this.unlockName.textContent = skin.name;
    this.unlockDesc.textContent = skin.desc;

    const done = info.unlockedNow !== null || info.allDone || info.current >= need;
    const filled = done ? need : Math.max(0, Math.min(need, info.current));
    this.unlockPips.forEach((pip, index) => {
      pip.classList.toggle('is-filled', index < filled);
    });
    this.unlockProgressText.textContent = done
      ? `已解锁 ${need}/${need}`
      : `解锁进度 ${filled}/${need}`;

    let badge = '';
    if (info.unlockedNow && info.allDone) badge = '已解锁！可在「外观」中装备 · 全部角色收集完成';
    else if (info.unlockedNow) badge = '已解锁！可在「外观」中装备';
    else if (info.allDone) badge = '全部新角色已收集完成！';
    this.unlockBadge.textContent = badge;
    this.unlockBadge.hidden = badge === '';

    this.unlockContinueBtn.textContent = '继续下一关';
    this.updateUnlockReadyState();
    this.unlockEl.hidden = false;
    this.unlockEl.classList.remove('is-show');
    void this.unlockEl.offsetWidth;
    this.unlockEl.classList.add('is-show');
  }

  private hideUnlockPanel(): void {
    this.unlockEl.classList.remove('is-show');
    this.unlockEl.hidden = true;
    this.unlockContinueBtn.disabled = true;
    this.unlockContinueBtn.classList.add('is-waiting');
    if (document.activeElement === this.unlockContinueBtn) this.unlockContinueBtn.blur();
  }

  private updateUnlockReadyState(): void {
    const ready = this.mode === 'clear' && this.unlockReadyTimer <= 0;
    this.unlockContinueBtn.disabled = !ready;
    this.unlockContinueBtn.classList.toggle('is-waiting', !ready);
    this.unlockHint.textContent = ready ? '点击或按 Enter / 空格继续' : '准备中…';
  }

  /* ---------------------------- HUD / 商店 ---------------------------- */

  private refreshHud(force = false): void {
    const score = Math.floor(this.run.score);
    if (force || score !== this.shownScore) {
      this.shownScore = score;
      this.scoreValue.textContent = formatScore(score);
    }
    if (force || this.run.stage !== this.shownStage) {
      this.shownStage = this.run.stage;
      this.stageNumber.textContent = String(this.run.stage);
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

  private updateTutorial(dt: number): void {
    if (!this.tutorialActive) return;
    this.tutorialTimer += dt;
    if (this.tutorialTimer >= TUTORIAL_SECONDS) this.finishTutorial();
  }

  private finishTutorial(): void {
    if (!this.tutorialActive) return;
    this.tutorialActive = false;
    this.tutorialEl.classList.remove('is-show');
    this.save.tutorialSeen = true;
    writeSave(this.save);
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
    writeSave(this.save);
    this.updateMuteButton();
  }

  private openShop(tab?: ShopTab): void {
    if (this.mode !== 'run' || this.ended || this.shopOpen) return;
    // 让 HUD 按钮失焦，避免关闭商店后方向键被按钮焦点吞掉
    this.shopBtn.blur();
    if (tab) this.activeTab = tab;
    this.shopOpen = true;
    this.wasPointerDown = false;
    this.swipeAccum = 0;
    this.shopHint.textContent = '';
    this.shopEl.hidden = false;
    this.renderShop();
    this.sfx.click();
    this.shopCloseBtn.focus({ preventScroll: true });
  }

  private closeShop(withSound = true): void {
    const wasOpen = this.shopOpen;
    this.shopOpen = false;
    this.shopEl.hidden = true;
    this.shopHint.textContent = '';
    if (wasOpen && withSound) this.sfx.click();
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.shopEl.contains(active)) active.blur();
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
      this.shopHint.textContent = `新角色解锁：通关任意关卡推进进度（当前 ${current}/${need}）`;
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

    writeSave(this.save);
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
