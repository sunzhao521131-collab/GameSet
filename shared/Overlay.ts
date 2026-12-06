import { el } from './dom';
import type { GameMeta } from './meta';
import { strings } from './strings';

/** HUD 上的一项数值，比如得分。set() 用来更新显示的文字。 */
export interface Stat {
  readonly root: HTMLElement;
  set(text: string): void;
}

/** 创建一项带小标题的数值，放进 ctx.hud 就会显示在画布上方 */
export function createStat(label: string): Stat {
  const value = el('span', undefined, '0');
  const root = el('div', 'gs-stat');
  root.append(el('small', undefined, label), value);
  return {
    root,
    set: (text) => {
      value.textContent = text;
    },
  };
}

interface PanelOptions {
  readonly heading: string;
  readonly text?: string;
  readonly stats?: string;
  readonly primary: string;
  readonly onPrimary: () => void;
  readonly secondary?: string;
  readonly onSecondary?: () => void;
  readonly disabled?: boolean;
}

/**
 * 叠在画布上方的界面：顶栏、HUD 和一块面板。
 * 面板上是一个主按钮（开始 / 继续 / 再来一局）和一个可选的次按钮，文字和行为随场景切换。
 */
export class Overlay {
  /** 游戏往这里放 HUD 内容，比如 createStat() 创建的数值项 */
  readonly hud: HTMLElement;

  private readonly modal = el('div', 'gs-modal');
  private readonly heading = el('h2');
  private readonly text = el('p');
  private readonly stats = el('p', 'gs-stats');
  private readonly primary = el('button', 'gs-primary');
  private readonly secondary = el('button', 'gs-secondary');
  private readonly nodes: HTMLElement[];
  private onPrimary: (() => void) | null = null;
  private onSecondary: (() => void) | null = null;

  constructor(
    root: HTMLElement,
    options: { readonly title: string; readonly backHref: string; readonly onPause: () => void },
  ) {
    const back = el('a', 'gs-back', `← ${strings.backToHub}`);
    back.href = options.backHref;

    const pause = el('button', 'gs-pause', strings.pause);
    pause.type = 'button';
    pause.addEventListener('click', options.onPause);

    const topbar = el('header', 'gs-topbar');
    topbar.append(back, el('span', 'gs-title', options.title), pause);

    const actions = el('div', 'gs-actions');
    const panel = el('div', 'gs-panel');
    panel.append(this.heading, this.text, this.stats, actions);
    this.modal.append(panel);
    this.modal.hidden = true;

    this.primary.type = 'button';
    this.primary.addEventListener('click', () => this.onPrimary?.());
    this.secondary.type = 'button';
    this.secondary.hidden = true;
    this.secondary.addEventListener('click', () => this.onSecondary?.());
    actions.append(this.primary, this.secondary);

    this.hud = el('div', 'gs-hud');
    this.nodes = [topbar, this.hud, this.modal, el('p', 'gs-toast', strings.pauseHint)];
    root.append(...this.nodes);
  }

  /** 游戏模块还在加载时显示 */
  showLoading(meta: GameMeta): void {
    this.show({
      heading: meta.title,
      primary: strings.loading,
      disabled: true,
      onPrimary: () => undefined,
    });
  }

  /** 开始画面：游戏名、操作说明和已有的最高分 */
  showStart(meta: GameMeta, best: number, onStart: () => void): void {
    this.show({
      heading: meta.title,
      text: meta.controls ?? meta.description,
      stats: best > 0 ? `${strings.best} ${best}` : undefined,
      primary: strings.start,
      onPrimary: onStart,
    });
  }

  showPaused(onResume: () => void, onRestart: () => void): void {
    this.show({
      heading: strings.paused,
      text: strings.pauseHint,
      primary: strings.resume,
      onPrimary: onResume,
      secondary: strings.restart,
      onSecondary: onRestart,
    });
  }

  showGameOver(score: number, best: number, isNewBest: boolean, onRestart: () => void): void {
    this.show({
      heading: isNewBest ? strings.newBest : strings.gameOver,
      stats: `${strings.score} ${score} · ${strings.best} ${best}`,
      primary: strings.restart,
      onPrimary: onRestart,
    });
  }

  showError(message: string): void {
    this.show({
      heading: message,
      primary: strings.reload,
      onPrimary: () => location.reload(),
    });
  }

  /** 关掉面板，并把焦点交还给页面，这样键盘按键会进入游戏 */
  hide(): void {
    this.modal.hidden = true;
    this.onPrimary = null;
    this.onSecondary = null;
    this.primary.blur();
  }

  dispose(): void {
    for (const node of this.nodes) node.remove();
  }

  private show(options: PanelOptions): void {
    this.heading.textContent = options.heading;
    this.text.textContent = options.text ?? '';
    this.text.hidden = !options.text;
    this.stats.textContent = options.stats ?? '';
    this.stats.hidden = !options.stats;
    this.primary.textContent = options.primary;
    this.primary.disabled = options.disabled ?? false;
    this.onPrimary = options.onPrimary;
    this.secondary.textContent = options.secondary ?? '';
    this.secondary.hidden = !options.secondary;
    this.onSecondary = options.onSecondary ?? null;
    this.modal.hidden = false;
    // 焦点放在主按钮上，按回车或空格就能直接开始 / 继续 / 重开
    if (!this.primary.disabled) this.primary.focus({ preventScroll: true });
  }
}
