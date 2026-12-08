/**
 * 三选一弹窗：三张不重复的技能卡（绑定英雄技能、稀有度、等级变化、增益与代价词条）。
 * 弹出期间战斗暂停（主循环层面冻结模拟）。
 */
import { el } from '@/dom';
import { cardLevelText, type PickCard } from '../data/pick3';

export class Pick3Modal {
  readonly root: HTMLElement;
  private onPick: ((card: PickCard) => void) | null = null;
  private current: PickCard[] = [];

  constructor(parent: HTMLElement) {
    this.root = el('div', 'wt-pick3');
    this.root.hidden = true;
    parent.append(this.root);
  }

  show(cards: PickCard[], onPick: (card: PickCard) => void): void {
    this.current = cards;
    this.onPick = onPick;
    for (const child of [...this.root.children]) child.remove();

    const panel = el('div', 'wt-pick3-panel');
    panel.append(el('h2', undefined, '选择一项强化'));
    const row = el('div', 'wt-pick3-cards');
    cards.forEach((card, index) => {
      const button = el('button', `wt-skill-card${card.talent ? ' is-talent' : ''}`);
      button.style.setProperty('--wt-hero-color', `#${card.hero.color.toString(16).padStart(6, '0')}`);
      button.append(
        el('div', 'wt-skill-hero', `${card.hero.name} · ${card.skill.tag}`),
        el('strong', undefined, card.skill.name),
        el('div', 'wt-skill-level', cardLevelText(card)),
        el('div', 'wt-skill-rarity', card.talent ? '天赋' : '基础'),
        el('div', 'wt-skill-text', card.skill.text),
        el('div', 'wt-skill-hotkey', `${index + 1}`),
      );
      button.addEventListener('click', () => this.pick(card));
      row.append(button);
    });
    panel.append(row);
    this.root.append(panel);
    this.root.hidden = false;
  }

  /** 「自动」代选：外部决定选哪张后调用 */
  pick(card: PickCard): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    const handler = this.onPick;
    this.onPick = null;
    this.current = [];
    handler?.(card);
  }

  /** 强制关闭（重开时调用，不触发回调） */
  hide(): void {
    this.root.hidden = true;
    this.onPick = null;
    this.current = [];
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  get cards(): readonly PickCard[] {
    return this.current;
  }

  dispose(): void {
    this.root.remove();
  }
}
