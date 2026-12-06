import { el } from '@/dom';
import { RARITY_COLOURS, RARITY_NAMES, type SkillCard, type SkillId } from './Skills';

/**
 * 界面：HUD 上的生命、得分和技能能量，关卡横幅，技能三选一面板和过关面板。
 *
 * 全部塞进外壳给的 hud 容器里。盖满画面的几层用 position: fixed 脱离那个容器的排版。
 * 外壳自己的面板（开始、暂停、结束）排在 hud 后面，所以总会盖在这些东西上面。
 */

/** 卡面、奖杯和音效按钮上的小图标。轮廓用 currentColor 画，class="f" 的部分填实 */
const ICONS: Record<SkillId, string> = {
  rate: '<circle cx="32" cy="37" r="17"/><path d="M32 37V27M25 8h14M32 8v12M45 21l5 5"/>',
  damage:
    '<path class="f" d="M32 6c6 0 10 6 10 15v16H22V21c0-9 4-15 10-15z"/><path d="M22 37v11a5 5 0 0 0 5 5h10a5 5 0 0 0 5-5V37"/>',
  crit: '<circle cx="32" cy="32" r="21"/><circle cx="32" cy="32" r="11"/><circle class="f" cx="32" cy="32" r="4"/><path d="M32 3v9M32 52v9M3 32h9M52 32h9"/>',
  frontal:
    '<path d="M16 58V26M48 58V26M32 50V14"/><path class="f" d="M32 4l8 12H24zM16 16l8 12H8zM48 16l8 12H40z"/>',
  diagonal:
    '<path d="M32 58V16"/><path class="f" d="M32 5l8 12H24z"/>' +
    '<g transform="rotate(-34 32 58)"><path d="M32 56V26"/><path class="f" d="M32 16l8 12H24z"/></g>' +
    '<g transform="rotate(34 32 58)"><path d="M32 56V26"/><path class="f" d="M32 16l8 12H24z"/></g>',
  lateral:
    '<path d="M32 52V18M12 40h20M52 40H32"/><path class="f" d="M32 7l8 12H24zM3 40l12-8v16zM61 40l-12-8v16z"/>',
  pierce:
    '<rect x="22" y="12" width="20" height="40" rx="5"/><path d="M5 32h46"/><path class="f" d="M61 32L47 24v16z"/>',
  splash:
    '<path class="f" d="M32 4l5 16 13-10-5 16 17 3-15 9 9 15-16-7-3 17-8-16-12 11 5-17-16-5 16-8-7-16 13 10z"/>',
  shockDamage:
    '<circle cx="32" cy="32" r="13"/><path d="M32 4v9M32 51v9M4 32h9M51 32h9M13 13l6 6M45 45l6 6M51 13l-6 6M19 45l-6 6"/>',
  heal: '<circle cx="32" cy="32" r="22"/><path class="f" d="M27 15h10v12h12v10H37v12H27V37H15V27h12z"/>',
};

const TROPHY =
  '<path d="M18 8h28v15a14 14 0 0 1-28 0z"/><path d="M18 12H7a11 11 0 0 0 11 13M46 12h11a11 11 0 0 1-11 13M32 37v11M22 56h20M26 48h12v8"/>';

const SPEAKER_ON =
  '<path class="f" d="M6 22h10l12-10v40L16 42H6z"/><path d="M36 22a12 12 0 0 1 0 20M42 15a21 21 0 0 1 0 34"/>';
const SPEAKER_OFF =
  '<path class="f" d="M6 22h10l12-10v40L16 42H6z"/><path d="M36 24l16 16M52 24L36 40"/>';

function icon(source: string, className: string): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML = `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true">${source}</svg>`;
  const svg = template.content.firstElementChild;
  if (!(svg instanceof SVGSVGElement)) throw new Error('图标没画出来');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '4.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  return svg;
}

export interface SkillPanelOptions {
  readonly cards: readonly SkillCard[];
  /** 这一关还剩几次换一批 */
  readonly rerolls: number;
  /** 挑中的卡飞向哪里：屏幕坐标，单位是 CSS 像素 */
  readonly flyTo: () => readonly [number, number];
  /** 卡片飞到角色身上之后调用，游戏在这时候捡卡 */
  readonly onPick: (index: number) => void;
  readonly onReroll: () => void;
}

/** 卡片飞过去要多久，和 style.css 里的 sv-card-fly 一致 */
const FLY_TIME = 380;

const MUTE_KEY = 'gameset:snakeVsHuman:muted';

export class Ui {
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly scoreText: HTMLElement;
  private readonly stageLabel: HTMLElement;
  private readonly stageName: HTMLElement;
  private readonly energyFill: HTMLElement;
  private readonly energyText: HTMLElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly rerollNote: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly bannerTitle: HTMLElement;
  private readonly bannerText: HTMLElement;
  private readonly flash: HTMLElement;
  private readonly modal: HTMLElement;
  private readonly skillPanel: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly rerollButton: HTMLButtonElement;
  private readonly clearPanel: HTMLElement;
  private readonly clearTitle: HTMLElement;
  private readonly clearReward: HTMLElement;
  private readonly clearTotal: HTMLElement;
  private readonly nextButton: HTMLButtonElement;
  private readonly nodes: HTMLElement[];

  /** 横幅还要显示多少秒 */
  private bannerLeft = 0;
  private skills: SkillPanelOptions | null = null;
  private picking = false;
  private muted = readMuted();

  constructor(hud: HTMLElement) {
    // 一条带标签和读数的进度条
    const bar = (className: string, label: string) => {
      const text = el('b', undefined, '');
      const caption = el('small', undefined, label);
      caption.append(text);
      const fill = el('div', 'sv-fill');
      const track = el('div', 'sv-track');
      track.append(fill);
      const root = el('div', `sv-bar ${className}`);
      root.append(caption, track);
      return { root, fill, text };
    };

    const hp = bar('sv-hp', '生命');
    this.hpFill = hp.fill;
    this.hpText = hp.text;
    this.scoreText = el('b', undefined, '0');
    const score = el('div', 'sv-score');
    score.append(el('small', undefined, '得分'), this.scoreText);

    this.stageLabel = el('b', undefined, '');
    this.stageName = el('small', undefined, '');
    const stage = el('div', 'sv-stage');
    stage.append(this.stageLabel, this.stageName);

    const energy = bar('sv-energy', '技能能量');
    this.energyFill = energy.fill;
    this.energyText = energy.text;

    this.muteButton = el('button', 'sv-mute');
    this.muteButton.type = 'button';
    this.muteButton.title = '音效开关（M）';
    this.muteButton.addEventListener('click', () => this.setMuted(!this.muted));
    this.refreshMute();

    const left = el('div', 'sv-hud-side');
    left.append(hp.root, score);
    const right = el('div', 'sv-hud-side sv-hud-right');
    right.append(energy.root, this.muteButton);

    this.bannerTitle = el('b', 'sv-outline', '');
    this.bannerText = el('span', 'sv-outline', '');
    this.banner = el('div', 'sv-banner');
    this.banner.append(this.bannerTitle, this.bannerText);
    this.flash = el('div', 'sv-flash');

    this.cards = el('div', 'sv-cards');
    this.rerollNote = el('small', undefined, '');
    this.rerollButton = el('button', 'sv-button sv-ghost', '换一批');
    this.rerollButton.type = 'button';
    this.rerollButton.append(this.rerollNote);
    this.rerollButton.addEventListener('click', () => this.reroll());
    this.skillPanel = el('div', 'sv-panel sv-skills');
    this.skillPanel.append(el('h2', undefined, '选一个技能'), el('p', 'sv-hint', '先停一下，挑好了再继续'), this.cards);
    const foot = el('div', 'sv-panel-foot');
    foot.append(this.rerollButton);
    this.skillPanel.append(foot);

    this.clearTitle = el('h2', undefined, '');
    this.clearReward = el('p', 'sv-reward', '');
    this.clearTotal = el('p', 'sv-total', '');
    this.nextButton = el('button', 'sv-button', '');
    this.nextButton.type = 'button';
    this.clearPanel = el('div', 'sv-panel sv-clear');
    this.clearPanel.append(icon(TROPHY, 'sv-trophy'), this.clearTitle, this.clearReward, this.clearTotal, this.nextButton);

    this.modal = el('div', 'sv-modal');
    // 两块面板一开始都藏着，整个弹层也是
    this.skillPanel.hidden = true;
    this.clearPanel.hidden = true;
    this.modal.hidden = true;
    this.modal.append(this.skillPanel, this.clearPanel);

    this.nodes = [left, stage, right, this.banner, this.flash, this.modal];
    hud.append(...this.nodes);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** 技能面板开着的时候游戏不走动 */
  get isSkillPanelOpen(): boolean {
    return this.skills !== null;
  }

  /** 过关面板开着的时候游戏也不走动 */
  get isClearPanelOpen(): boolean {
    return !this.clearPanel.hidden;
  }

  /** 横幅的倒计时。游戏暂停时不会调用，横幅也就停着不动 */
  update(dt: number): void {
    if (this.bannerLeft <= 0) return;
    this.bannerLeft -= dt;
    if (this.bannerLeft <= 0) this.banner.dataset.show = 'false';
  }

  setStage(stage: number, layoutName: string): void {
    this.stageLabel.textContent = `第 ${stage} 关`;
    this.stageName.textContent = layoutName;
  }

  setHp(hp: number, max: number): void {
    const ratio = clamp01(hp / max);
    this.hpFill.style.width = `${ratio * 100}%`;
    this.hpFill.style.backgroundColor = ratio > 0.5 ? '' : ratio > 0.25 ? '#ffc233' : '#ff5a4d';
    this.hpText.textContent = `${Math.max(0, Math.ceil(hp))} / ${max}`;
  }

  setScore(score: number): void {
    this.scoreText.textContent = score.toLocaleString('zh-CN');
  }

  /** 技能量的进度：攒到 need 就弹技能面板 */
  setEnergy(energy: number, need: number): void {
    this.energyFill.style.width = `${clamp01(energy / need) * 100}%`;
    this.energyText.textContent = `${Math.min(Math.floor(energy), need)} / ${need}`;
  }

  /** 被蛇咬了一口：画面边缘闪一下红 */
  flashHit(): void {
    this.flash.classList.remove('is-hit');
    // 先让浏览器把"去掉"记下来，再加回去，动画才会重新播一遍
    void this.flash.offsetWidth;
    this.flash.classList.add('is-hit');
  }

  showBanner(title: string, text: string, seconds: number, danger = false): void {
    this.bannerTitle.textContent = title;
    this.bannerText.textContent = text;
    this.banner.dataset.tone = danger ? 'danger' : 'normal';
    this.banner.dataset.show = 'true';
    this.bannerLeft = seconds;
  }

  showSkills(options: SkillPanelOptions): void {
    this.skills = options;
    this.picking = false;
    this.cards.replaceChildren(...options.cards.map((card, index) => this.createCard(card, index)));
    this.rerollButton.disabled = options.rerolls <= 0;
    this.rerollNote.textContent = options.rerolls > 0 ? `本关还能换 ${options.rerolls} 次` : '本关的次数用完了';
    this.clearPanel.hidden = true;
    this.skillPanel.hidden = false;
    this.skillPanel.classList.remove('is-leaving');
    this.modal.hidden = false;
    window.addEventListener('keydown', this.onSkillKey);
    (this.cards.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  }

  /** 挑第 index 张卡，和点它是一样的（机器人试玩时用） */
  pickCard(index: number): void {
    this.pick(index);
  }

  /** 相当于点一下过关面板上的"进入下一关"（机器人试玩时用） */
  confirmClear(): void {
    if (!this.clearPanel.hidden) this.nextButton.click();
  }

  hideSkills(): void {
    if (!this.skills) return;
    this.skills = null;
    this.picking = false;
    this.modal.hidden = true;
    window.removeEventListener('keydown', this.onSkillKey);
    releaseFocus();
  }

  showClear(stage: number, bonus: number, score: number, onNext: () => void): void {
    this.clearTitle.textContent = `第 ${stage} 关 通过！`;
    this.clearReward.textContent = `过关奖励 +${bonus.toLocaleString('zh-CN')}`;
    this.clearTotal.textContent = `总得分 ${score.toLocaleString('zh-CN')}`;
    this.nextButton.textContent = `进入第 ${stage + 1} 关`;
    this.nextButton.onclick = () => {
      this.nextButton.onclick = null;
      onNext();
    };
    this.skillPanel.hidden = true;
    this.clearPanel.hidden = false;
    this.modal.hidden = false;
    this.nextButton.focus({ preventScroll: true });
  }

  hideClear(): void {
    this.clearPanel.hidden = true;
    if (!this.skills) this.modal.hidden = true;
    releaseFocus();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onSkillKey);
    for (const node of this.nodes) node.remove();
  }

  private createCard(card: SkillCard, index: number): HTMLButtonElement {
    const button = el('button', 'sv-card');
    button.type = 'button';
    button.dataset.rarity = card.rarity;
    button.style.setProperty('--rarity', RARITY_COLOURS[card.rarity]);
    button.style.setProperty('--i', String(index));
    button.append(
      el('span', 'sv-rarity', RARITY_NAMES[card.rarity]),
      icon(ICONS[card.id], 'sv-icon'),
      el('span', 'sv-name', card.name),
      el('span', 'sv-desc', card.description),
      el('span', 'sv-key', String(index + 1)),
    );
    button.addEventListener('click', () => this.pick(index));
    return button;
  }

  private pick(index: number): void {
    const options = this.skills;
    const card = this.cards.children[index];
    if (!options || this.picking || !(card instanceof HTMLElement)) return;
    this.picking = true;

    // 让卡片正好飞到角色在屏幕上的位置
    const [tx, ty] = options.flyTo();
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--fly-x', `${tx - rect.left - rect.width / 2}px`);
    card.style.setProperty('--fly-y', `${ty - rect.top - rect.height / 2}px`);
    card.classList.add('is-picked');
    card.blur();
    for (const other of this.cards.children) {
      if (other !== card) other.classList.add('is-dimmed');
    }
    this.skillPanel.classList.add('is-leaving');
    this.rerollButton.disabled = true;
    window.removeEventListener('keydown', this.onSkillKey);

    window.setTimeout(() => {
      // 期间面板被别的操作收起的话就什么都不做
      if (this.skills !== options) return;
      this.hideSkills();
      options.onPick(index);
    }, FLY_TIME);
  }

  private reroll(): void {
    if (!this.skills || this.picking || this.skills.rerolls <= 0) return;
    this.skills.onReroll();
  }

  /** 面板开着的时候按 1、2、3 挑卡，按 R 换一批 */
  private readonly onSkillKey = (event: KeyboardEvent): void => {
    if (!this.skills || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyR') {
      event.preventDefault();
      this.reroll();
      return;
    }
    const digit = /^Digit([1-9])$/.exec(event.code);
    if (!digit) return;
    const index = Number(digit[1]) - 1;
    if (index >= this.skills.cards.length) return;
    event.preventDefault();
    this.pick(index);
  };

  private setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(muted);
    this.refreshMute();
  }

  private refreshMute(): void {
    this.muteButton.replaceChildren(icon(this.muted ? SPEAKER_OFF : SPEAKER_ON, ''));
    this.muteButton.setAttribute('aria-label', this.muted ? '打开音效' : '关掉音效');
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

/** 把焦点交还给页面，这样空格、回车会回到游戏手里，而不是留在刚才的按钮上 */
function releaseFocus(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement) active.blur();
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // 隐私模式下可能写不进去，这时音效开关只在本次会话里有效
  }
}
