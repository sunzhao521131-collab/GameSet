import { el } from '@/dom';
import { MODES, MODE_INFO, type Mode } from './Rules';

/**
 * 模式选择页：盖在画面中央的三张大按钮。外壳的"开始游戏 / 再来一局 / 重开"都会先进这里。
 * 鼠标 / 手指点卡片；键盘 1 / 2 / 3 直接开始，上下键（或 W / S）换焦点，回车 / 空格确认。
 */
export class ModeMenu {
  readonly root: HTMLElement;
  /** 选定了模式 */
  onPick: ((mode: Mode) => void) | null = null;
  /** 高亮换到了另一张卡片上（悬停、聚焦）：背景可以跟着换 */
  onHighlight: ((mode: Mode) => void) | null = null;

  private readonly buttons: HTMLButtonElement[] = [];
  private readonly badges: HTMLElement[] = [];
  private shownCleared = -1;
  /** 这之前不响应点击：用空格在外壳面板上按出"开始游戏"以后，紧跟着的那下松开别把刚聚焦的卡片也点了 */
  private ignoreClicksUntil = 0;

  constructor(layer: HTMLElement) {
    this.root = el('div', 'ms-menu');
    this.root.hidden = true;
    const card = el('div', 'ms-menu-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', '选择模式');
    const list = el('div', 'ms-modes');
    card.append(el('h2', undefined, '选择模式'), list);
    MODES.forEach((mode, index) => {
      const info = MODE_INFO[mode];
      const button = el('button', `ms-mode ms-mode-${mode}`);
      button.type = 'button';
      button.append(el('b', undefined, info.name), el('span', undefined, info.goal));
      // 通关过的模式挂一个小标记
      const badge = el('em', 'ms-cleared', '已通关');
      badge.hidden = true;
      button.append(badge, el('kbd', undefined, info.key));
      button.addEventListener('click', () => {
        if (performance.now() >= this.ignoreClicksUntil) this.onPick?.(mode);
      });
      button.addEventListener('focus', () => this.highlight(index));
      button.addEventListener('pointerenter', () => this.highlight(index));
      list.append(button);
      this.buttons.push(button);
      this.badges.push(badge);
    });
    card.append(el('p', 'ms-menu-hint', '点一下，或者按 1 / 2 / 3'));
    this.root.append(card);
    layer.append(this.root);
    window.addEventListener('keydown', this.onKey);
  }

  /** focus 是打开时焦点落在哪个模式上（上次玩的那个）；cleared 是各模式有没有通关过的位掩码 */
  show(focus: Mode, cleared: number): void {
    this.setCleared(cleared);
    this.ignoreClicksUntil = performance.now() + 350;
    this.root.hidden = false;
    const index = MODES.indexOf(focus);
    this.buttons[index]?.focus({ preventScroll: true });
    this.highlight(index);
  }

  hide(): void {
    this.root.hidden = true;
    // 焦点从卡片上拿走，不然局里按空格又会点到它
    for (const button of this.buttons) if (document.activeElement === button) button.blur();
  }

  setCleared(cleared: number): void {
    if (cleared === this.shownCleared) return;
    this.shownCleared = cleared;
    this.badges.forEach((badge, index) => {
      badge.hidden = (cleared & (1 << index)) === 0;
    });
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }

  private highlight(index: number): void {
    const mode = MODES[index];
    if (mode) this.onHighlight?.(mode);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (this.root.hidden) return;
    const current = this.buttons.findIndex((button) => document.activeElement === button);
    const digit = MODES.findIndex((mode) => MODE_INFO[mode].key === event.key);
    if (digit >= 0) {
      // 数字键：不等于回车，不会顺带触发聚焦着的卡片
      event.preventDefault();
      this.onPick?.(MODES[digit]);
      return;
    }
    const step = event.code === 'ArrowUp' || event.code === 'KeyW' ? -1 : event.code === 'ArrowDown' || event.code === 'KeyS' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = current < 0 ? 0 : (current + step + this.buttons.length) % this.buttons.length;
    this.buttons[next]?.focus({ preventScroll: true });
  };
}
