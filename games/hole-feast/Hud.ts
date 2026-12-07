import { levelProgress, type LevelDef } from './Rules';

/**
 * 游戏内的界面，全部是叠在画布上面的 DOM：
 * 分数和等级条、倒计时、排行榜（窄屏收成「第 N 名」）、每个黑洞头上的名牌、
 * 飘分、危险预警箭头、虚拟摇杆、开局提示、画面中央的大字、收尾横幅。
 * 整层不接收指针事件，所以不会挡住拖动。
 */

export interface BoardRow {
  readonly name: string;
  readonly score: number;
  readonly color: string;
  readonly player: boolean;
  /** 被吃了、正在等重生 */
  readonly out: boolean;
}

/** 名牌在屏幕上的位置（CSS 像素） */
export interface TagView {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly level: number;
}

export interface WarnView {
  readonly x: number;
  readonly y: number;
  /** 箭头指向，弧度，0 = 朝右 */
  readonly angle: number;
  readonly text: string;
}

export type Tone = 'gold' | 'violet' | 'danger' | 'time';

const POP_POOL = 12;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('zh-CN');
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export class Hud {
  private readonly layer: HTMLDivElement;
  private readonly scoreValue: HTMLElement;
  private readonly levelFill: HTMLElement;
  private readonly levelLabel: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly rowScore: HTMLElement[] = [];
  private readonly rowName: HTMLElement[] = [];
  private readonly rows: HTMLElement[] = [];
  private readonly rank: HTMLElement;
  private readonly tags: HTMLElement[] = [];
  private readonly warn: HTMLElement;
  private readonly warnText: HTMLElement;
  private readonly stick: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly calloutBox: HTMLElement;
  private readonly calloutMain: HTMLElement;
  private readonly calloutSub: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly bannerSmall: HTMLElement;
  private readonly bannerMain: HTMLElement;
  private readonly bannerText: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private popCursor = 0;
  private boardSignature = '';
  private rankSignature = '';
  private timerText = '';
  private scoreText = '';
  private levelText = '';
  private hintShown = false;

  constructor(parent: HTMLElement, names: readonly string[], colors: readonly string[]) {
    this.layer = el('div', 'hf-layer');
    this.layer.setAttribute('aria-hidden', 'true');

    // 左上：分数 + 等级条
    const score = el('div', 'hf-score', this.layer);
    el('small', undefined, score, '分数');
    this.scoreValue = el('b', undefined, score, '0');
    const level = el('div', 'hf-level', score);
    this.levelLabel = el('span', undefined, level, 'LV 1');
    const track = el('div', 'hf-level-track', level);
    this.levelFill = el('i', undefined, track);

    // 正上：倒计时
    this.timer = el('div', 'hf-timer', this.layer, '02:00');

    // 右上：排行榜；窄屏换成一行名次
    const board = el('ol', 'hf-board', this.layer);
    names.forEach((name, index) => {
      const row = el('li', undefined, board);
      if (index === 0) row.classList.add('is-player');
      row.style.setProperty('--c', colors[index]);
      el('b', 'hf-board-rank', row);
      el('i', 'hf-board-dot', row);
      this.rowName.push(el('span', undefined, row, index === 0 ? '你' : name));
      this.rowScore.push(el('em', undefined, row, '0'));
      this.rows.push(row);
    });
    this.rank = el('div', 'hf-rank', this.layer, '第 1 名');

    // 每个黑洞头上的名牌
    const tags = el('div', 'hf-tags', this.layer);
    names.forEach((name, index) => {
      const tag = el('div', 'hf-tag', tags);
      if (index === 0) tag.classList.add('is-player');
      tag.style.setProperty('--c', colors[index]);
      this.tags.push(tag);
      el('b', undefined, tag, 'LV 1');
      el('span', undefined, tag, index === 0 ? '你' : name);
    });

    // 危险预警：贴着画面边缘的箭头
    this.warn = el('div', 'hf-warn', this.layer);
    this.warn.hidden = true;
    const inner = el('div', 'hf-warn-inner', this.warn);
    el('div', 'hf-warn-arrow', inner).textContent = '▲';
    this.warnText = el('span', 'hf-warn-text', inner);

    // 虚拟摇杆
    this.stick = el('div', 'hf-stick', this.layer);
    this.stick.hidden = true;
    this.knob = el('i', undefined, this.stick);

    // 开局操作提示
    this.hint = el('div', 'hf-hint', this.layer);
    this.hint.hidden = true;

    // 画面中央的大字
    this.calloutBox = el('div', 'hf-callout', this.layer);
    this.calloutMain = el('b', undefined, this.calloutBox);
    this.calloutSub = el('small', undefined, this.calloutBox);

    // 收尾横幅：名次和得分
    this.banner = el('div', 'hf-banner', this.layer);
    this.banner.hidden = true;
    this.bannerSmall = el('small', undefined, this.banner);
    this.bannerMain = el('b', undefined, this.banner);
    this.bannerText = el('span', undefined, this.banner);

    // 飘分
    for (let i = 0; i < POP_POOL; i++) this.pops.push(el('span', 'hf-pop', this.layer));

    parent.append(this.layer);
  }

  /** 整层显示 / 隐藏（开始面板、暂停面板、结束面板的时候） */
  setVisible(visible: boolean): void {
    this.layer.hidden = !visible;
  }

  /** 暂停时压暗，免得和暂停面板抢眼 */
  setDim(dim: boolean): void {
    this.layer.classList.toggle('is-dim', dim);
  }

  /** 只留下排行榜（结束时：外壳的结束面板盖住其余部分，名次要看得见） */
  showBoardOnly(): void {
    this.layer.classList.add('is-over');
  }

  reset(): void {
    this.layer.classList.remove('is-over', 'is-dim');
    this.boardSignature = '';
    this.rankSignature = '';
    this.timerText = '';
    this.scoreText = '';
    this.levelText = '';
    this.banner.hidden = true;
    this.timer.hidden = false;
    this.warn.hidden = true;
    this.stick.hidden = true;
    this.hideHint();
    this.calloutBox.className = 'hf-callout';
    for (const pop of this.pops) pop.classList.remove('is-run');
    for (const row of this.rows) {
      row.classList.remove('is-out');
      row.classList.remove('is-first');
    }
    this.setTimer(120);
  }

  setScore(score: number, levels: readonly LevelDef[], level: number): void {
    const text = formatNumber(score);
    if (text !== this.scoreText) {
      this.scoreText = text;
      this.scoreValue.textContent = text;
    }
    const label = `LV ${level}`;
    if (label !== this.levelText) {
      this.levelText = label;
      this.levelLabel.textContent = label;
      this.levelFill.classList.toggle('is-full', level >= levels.length);
    }
    this.levelFill.style.width = `${Math.round(levelProgress(score) * 100)}%`;
  }

  setTimer(seconds: number): void {
    const text = formatTime(seconds);
    if (text !== this.timerText) {
      this.timerText = text;
      this.timer.textContent = text;
      this.timer.classList.toggle('is-low', seconds <= 10.5);
    }
  }

  setBoard(rows: readonly BoardRow[]): void {
    let rankOfPlayer = 1;
    const signature = rows
      .map((row, index) => {
        if (row.player) rankOfPlayer = index + 1;
        return `${row.name}:${Math.round(row.score)}:${row.out ? 1 : 0}`;
      })
      .join('|');
    const rankText = `第 ${rankOfPlayer} 名`;
    if (signature === this.boardSignature && rankText === this.rankSignature) return;
    this.boardSignature = signature;
    this.rankSignature = rankText;
    this.rank.textContent = rankText;
    this.rank.classList.toggle('is-leading', rankOfPlayer === 1);
    rows.forEach((row, index) => {
      const node = this.rows[index];
      // 行是按名次排的，所以名字、颜色、「是不是我」都要跟着换
      node.querySelector('.hf-board-rank')!.textContent = String(index + 1);
      this.rowName[index].textContent = row.player ? '你' : row.name;
      this.rowScore[index].textContent = formatNumber(row.score);
      node.style.setProperty('--c', row.color);
      node.classList.toggle('is-player', row.player);
      node.classList.toggle('is-out', row.out);
      node.classList.toggle('is-first', index === 0);
    });
  }

  setTags(views: readonly TagView[]): void {
    views.forEach((view, index) => {
      const tag = this.tags[index];
      tag.hidden = !view.visible;
      if (view.visible) {
        tag.style.transform = `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        tag.firstElementChild!.textContent = `LV ${view.level}`;
      }
    });
  }

  setWarn(view: WarnView | null): void {
    if (!view) {
      this.warn.hidden = true;
      return;
    }
    this.warn.hidden = false;
    this.warn.style.transform = `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0)`;
    this.warn.style.setProperty('--angle', `${view.angle}rad`);
    this.warnText.textContent = view.text;
  }

  /** 摇杆：base 是按下的点，knob 是手指现在的位置 */
  setStick(baseX: number, baseY: number, knobX: number, knobY: number): void {
    this.stick.hidden = false;
    this.stick.style.transform = `translate3d(${baseX.toFixed(1)}px, ${baseY.toFixed(1)}px, 0)`;
    this.knob.style.transform = `translate3d(${(knobX - baseX).toFixed(1)}px, ${(knobY - baseY).toFixed(1)}px, 0)`;
  }

  hideStick(): void {
    this.stick.hidden = true;
  }

  showHint(text: string): void {
    if (this.hintShown && this.hint.textContent === text) return;
    this.hintShown = true;
    this.hint.textContent = text;
    this.hint.hidden = false;
  }

  hideHint(): void {
    this.hintShown = false;
    this.hint.hidden = true;
  }

  /** 画面中央的大字：升等级、被吞、最后读秒…… */
  callout(main: string, sub = '', tone: Tone = 'gold'): void {
    this.calloutMain.textContent = main;
    this.calloutSub.textContent = sub;
    this.calloutSub.hidden = !sub;
    this.calloutBox.dataset.tone = tone;
    this.calloutBox.classList.remove('is-show');
    // 强制重排一下，不然连续两次大字不会重新播放动画
    void this.calloutBox.offsetWidth;
    this.calloutBox.classList.add('is-show');
  }

  /** 在屏幕某个位置飘一行字 */
  pop(x: number, y: number, text: string, big = false): void {
    const node = this.pops[this.popCursor];
    this.popCursor = (this.popCursor + 1) % this.pops.length;
    node.textContent = text;
    // 位置写进变量，动画里的 transform 不会把它盖掉
    node.style.setProperty('--x', `${x.toFixed(1)}px`);
    node.style.setProperty('--y', `${y.toFixed(1)}px`);
    node.classList.remove('is-run');
    void node.offsetWidth;
    node.classList.toggle('is-big', big);
    node.classList.add('is-run');
  }

  /** 收尾横幅：时间到 / 被吞，加上名次和得分 */
  showBanner(small: string, main: string, text: string, tone: Tone): void {
    this.bannerSmall.textContent = small;
    this.bannerMain.textContent = main;
    this.bannerText.textContent = text;
    this.banner.dataset.tone = tone;
    this.banner.hidden = false;
    // 倒计时到这时候已经没用了，留着会和横幅抢位置（矮宽的画面上两个叠在一起）
    this.timer.hidden = true;
    // 最后几秒的大号读数别压在横幅上
    this.calloutBox.classList.remove('is-show');
    this.warn.hidden = true;
    this.stick.hidden = true;
    this.hideHint();
  }

  dispose(): void {
    this.layer.remove();
  }
}
