import { el } from '@/dom';

/** 排行榜的一行 */
export interface BoardEntry {
  readonly name: string;
  readonly value: number;
  readonly isMe: boolean;
  /** true 表示这条蛇的蛇头比玩家大，能吃掉玩家 */
  readonly danger: boolean;
}

type Tone = 'good' | 'bad' | 'gold';

/** 宽屏排行榜显示前几名；窄屏（手机竖屏）只显示前几名 */
const TOP_WIDE = 5;
const TOP_NARROW = 3;
/** 同时最多几条事件提示 */
const MAX_TOASTS = 3;

export type GoalTone = 'plain' | 'warn' | 'go';

/**
 * HUD：左边是总分、最高分和击杀、事件提示；右边是排行榜（前几名 + 自己那行）。
 * 放在外壳给的 ctx.hud 里，位置由外壳和 style.css 决定。
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly scoreValue: HTMLElement;
  private readonly scoreBox: HTMLElement;
  private readonly bestLine: HTMLElement;
  private readonly toastBox: HTMLElement;
  private readonly rows: { root: HTMLLIElement; rank: HTMLElement; name: HTMLElement; value: HTMLElement }[] = [];
  private readonly gap: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly heat: HTMLElement;
  private shownGoal = '';
  private shownArrow = '';
  private shownHeat = -1;
  private readonly compactQuery: MediaQueryList;
  private shownScore = -1;
  private shownBest = -1;
  private shownKills = -1;
  private dropTimer = 0;
  private bannerTimer = 0;

  constructor(hudRoot: HTMLElement, layer: HTMLElement, best: number) {
    this.root = el('div', 'ms-hud');

    this.scoreBox = el('div', 'ms-score');
    this.scoreValue = el('b', 'ms-score-value', '2');
    this.scoreBox.append(el('small', undefined, '总分'), this.scoreValue);
    this.bestLine = el('div', 'ms-best', `最高分 ${Math.max(best, 0)}`);
    this.toastBox = el('div', 'ms-toasts');
    // 目标行：每个模式要干什么、现在到哪了
    this.goal = el('div', 'ms-goal');
    this.goal.hidden = true;
    const left = el('div', 'ms-left');
    left.append(this.scoreBox, this.bestLine, this.goal, this.toastBox);

    const board = el('ol', 'ms-board');
    board.append(el('li', 'ms-board-title', '排行榜'));
    for (let i = 0; i < TOP_WIDE; i++) {
      const root = el('li', 'ms-row');
      root.dataset.slot = String(i);
      const rank = el('span', 'ms-rank');
      const name = el('span', 'ms-name');
      const value = el('span', 'ms-val');
      root.append(rank, name, value);
      board.append(root);
      this.rows.push({ root, rank, name, value });
    }
    this.gap = el('li', 'ms-gap', '…');
    // 自己那行单独做一个，不占前几名的名额；中间隔一行省略号
    const mine = el('li', 'ms-row is-me');
    mine.dataset.slot = 'me';
    const myRank = el('span', 'ms-rank');
    const myName = el('span', 'ms-name', '你');
    const myValue = el('span', 'ms-val');
    mine.append(myRank, myName, myValue);
    board.append(this.gap, mine);
    this.rows.push({ root: mine, rank: myRank, name: myName, value: myValue });

    this.banner = el('div', 'ms-banner');
    this.banner.hidden = true;
    // 窄屏（手机竖屏）和矮屏（手机横屏）只显示前 3 名，给画面留地方
    this.compactQuery = window.matchMedia('(max-width: 480px), (max-aspect-ratio: 1/1), (max-height: 480px)');

    // 屏幕边缘的指向箭头（金色指安全区，绿色指出口）和贴近熔岩时四边发红的那一层
    this.arrow = el('div', 'ms-arrow');
    this.arrow.hidden = true;
    this.heat = el('div', 'ms-heat');
    this.root.append(left, board);
    hudRoot.append(this.root);
    layer.append(this.heat, this.arrow, this.banner);
  }

  /** 目标行；text 为 null 收起。tone：warn 是红字（熔岩在涨），go 是绿字（出口开了） */
  setGoal(text: string | null, tone: GoalTone = 'plain'): void {
    const key = `${tone}|${text ?? ''}`;
    if (key === this.shownGoal) return;
    this.shownGoal = key;
    this.goal.hidden = !text;
    this.goal.className = `ms-goal is-${tone}`;
    if (text) this.goal.textContent = text;
  }

  /**
   * 屏幕边缘的箭头：x、y 是箭头在画布里的位置（CSS 像素），angle 是它指的方向（弧度，0 朝右，顺时针）。
   * exit 为 true 是绿色的箭头（指出口），danger 为 true 是红色的（指画面外追过来的蛇），否则是金色的（指熔岩模式的安全区）
   */
  setArrow(x: number, y: number, angle: number, exit: boolean, danger = false): void {
    const style = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) rotate(${angle.toFixed(2)}rad)`;
    if (style !== this.shownArrow) {
      this.shownArrow = style;
      this.arrow.style.transform = style;
    }
    this.arrow.classList.toggle('is-exit', exit);
    this.arrow.classList.toggle('is-danger', danger);
    this.arrow.hidden = false;
  }

  hideArrow(): void {
    this.arrow.hidden = true;
    this.shownArrow = '';
  }

  /** 贴近熔岩时四边发红：intensity 0–1 */
  setHeat(intensity: number): void {
    const level = Math.round(intensity * 20) / 20;
    if (level === this.shownHeat) return;
    this.shownHeat = level;
    this.heat.style.setProperty('--heat', level.toFixed(2));
  }

  setPlaying(playing: boolean): void {
    // 结束的时候只收起计分和排行榜；胜利横幅留到庆祝结束（它自己计时）
    this.root.classList.toggle('is-live', playing);
  }

  /** @param drop 总分是不是刚刚掉了（被咬尾），掉了就红一下 */
  setScore(total: number, best: number, kills: number, drop: boolean, dt: number): void {
    if (total !== this.shownScore) {
      this.shownScore = total;
      this.scoreValue.textContent = String(total);
      if (drop) this.dropTimer = 0.35;
    }
    if (best !== this.shownBest || kills !== this.shownKills) {
      this.shownBest = best;
      this.shownKills = kills;
      this.bestLine.textContent = `最高分 ${best} · 击杀 ${kills}`;
    }
    if (this.dropTimer > 0) {
      this.dropTimer -= dt;
      this.scoreBox.classList.toggle('is-drop', this.dropTimer > 0);
    }
  }

  setBoard(entries: readonly BoardEntry[], myRank: number): void {
    const top = this.compactQuery.matches ? TOP_NARROW : TOP_WIDE;
    for (let i = 0; i < TOP_WIDE; i++) {
      const row = this.rows[i];
      const entry = entries[i];
      row.root.hidden = i >= top || !entry;
      if (!entry) continue;
      row.root.classList.toggle('is-danger', entry.danger);
      row.rank.textContent = String(i + 1);
      row.name.textContent = entry.name;
      row.value.textContent = String(entry.value);
    }
    // 自己就在前几名里时，底下那行不用再重复
    const mine = this.rows[this.rows.length - 1];
    const duplicate = myRank <= top;
    this.gap.hidden = duplicate;
    mine.root.hidden = duplicate;
    mine.rank.textContent = String(myRank);
  }

  setMyValue(value: number, danger: boolean): void {
    const mine = this.rows[this.rows.length - 1];
    mine.value.textContent = String(value);
    mine.root.classList.toggle('is-danger', danger);
  }

  toast(text: string, tone: Tone = 'good'): void {
    while (this.toastBox.childElementCount >= MAX_TOASTS) this.toastBox.firstElementChild?.remove();
    const node = el('div', `ms-toast is-${tone}`, text);
    this.toastBox.append(node);
    window.setTimeout(() => node.remove(), 2200);
  }

  clearToasts(): void {
    this.toastBox.replaceChildren();
  }

  /**
   * 画面正中的大字（胜利 / 失败的原因）；null 收起。loss 为 true 是白字红边（输了），否则是金字（赢了）。
   * seconds 大于 0 时到点自己收起：ctx.end() 之后 onEnd() 马上就会被调用，不能靠它来收
   */
  setBanner(text: string | null, seconds = 0, loss = false): void {
    window.clearTimeout(this.bannerTimer);
    this.banner.hidden = !text;
    if (!text) return;
    this.banner.textContent = text;
    this.banner.classList.toggle('is-loss', loss);
    if (seconds > 0) this.bannerTimer = window.setTimeout(() => (this.banner.hidden = true), seconds * 1000);
  }

  dispose(): void {
    window.clearTimeout(this.bannerTimer);
    this.root.remove();
    this.banner.remove();
    this.arrow.remove();
    this.heat.remove();
  }
}
