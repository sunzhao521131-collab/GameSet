/**
 * 布阵界面：底部一排 5 个上阵格；从 8 名英雄中点选放置 / 交换，点「开战」进入战斗。
 * 无种族加成、无养成入口（DESIGN.md 非目标）。
 */
import { el } from '@/dom';
import { HEROES } from '../data/heroes';

export interface DeployCallbacks {
  onStart(heroIds: readonly string[]): void;
}

const SLOT_COUNT = 5;

/** 一键上阵优先级：先输出核心，蔓蔓（纯治疗）最后才上 */
const AUTO_ORDER = ['minlei', 'honglong', 'zhuozhuo', 'qiqi', 'xixi', 'xiaoji', 'alin', 'manman'];

export class DeployScreen {
  readonly root: HTMLElement;
  private readonly slots: HTMLElement[] = [];
  private readonly cards = new Map<string, HTMLElement>();
  private readonly startButton: HTMLElement;
  private readonly fillButton: HTMLElement;
  private assigned: (string | null)[] = Array<string | null>(SLOT_COUNT).fill(null);
  private selected: string | null = null;
  private callbacks: DeployCallbacks;

  constructor(parent: HTMLElement, callbacks: DeployCallbacks) {
    this.callbacks = callbacks;
    this.root = el('div', 'wt-deploy');
    this.root.hidden = true;

    const panel = el('div', 'wt-deploy-panel');
    panel.append(el('h2', undefined, '布阵'), el('p', 'wt-deploy-tip', '点英雄卡，再点格子放置 / 交换；上阵 5 名后开战'));

    const grid = el('div', 'wt-deploy-grid');
    for (const hero of HEROES) {
      const card = el('button', 'wt-hero-card');
      card.style.setProperty('--wt-hero-color', `#${hero.color.toString(16).padStart(6, '0')}`);
      card.append(
        el('strong', undefined, hero.name),
        el('span', 'wt-hero-role', hero.role),
        el('span', 'wt-hero-weapon', hero.weapon),
      );
      card.addEventListener('click', () => this.select(hero.id));
      grid.append(card);
      this.cards.set(hero.id, card);
    }

    const slotRow = el('div', 'wt-deploy-slots');
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      const slot = el('button', 'wt-slot');
      slot.addEventListener('click', () => this.tapSlot(i));
      slotRow.append(slot);
      this.slots.push(slot);
    }

    const actions = el('div', 'wt-deploy-actions');
    this.fillButton = el('button', 'wt-btn wt-deploy-auto', '一键上阵');
    this.fillButton.addEventListener('click', () => this.autoFill());
    this.startButton = el('button', 'wt-btn wt-btn-primary wt-deploy-start', '开战');
    this.startButton.addEventListener('click', () => this.confirm());
    actions.append(this.fillButton, this.startButton);

    panel.append(grid, slotRow, actions);
    this.root.append(panel);
    parent.append(this.root);
    this.refresh();
  }

  open(): void {
    this.assigned = Array<string | null>(SLOT_COUNT).fill(null);
    this.selected = null;
    this.root.hidden = false;
    this.refresh();
  }

  hide(): void {
    this.root.hidden = true;
  }

  private select(heroId: string): void {
    // 已上阵的卡再点一次 = 撤下
    const slotIndex = this.assigned.indexOf(heroId);
    if (slotIndex >= 0 && this.selected !== heroId) {
      this.assigned[slotIndex] = null;
    }
    this.selected = this.selected === heroId ? null : heroId;
    this.refresh();
  }

  private tapSlot(index: number): void {
    const current = this.assigned[index];
    if (this.selected) {
      // 交换 / 放置
      const existingAt = this.assigned.indexOf(this.selected);
      if (existingAt >= 0) this.assigned[existingAt] = current;
      this.assigned[index] = this.selected;
      this.selected = null;
    } else if (current) {
      this.assigned[index] = null;
    }
    this.refresh();
  }

  private autoFill(): void {
    const pool = AUTO_ORDER.filter((id) => !this.assigned.includes(id));
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      if (this.assigned[i]) continue;
      const pick = pool.shift();
      if (!pick) break;
      this.assigned[i] = pick;
    }
    this.refresh();
  }

  private confirm(): void {
    const ids = this.assigned.filter((id): id is string => id !== null);
    if (ids.length < SLOT_COUNT) return;
    this.callbacks.onStart(ids);
    this.hide();
  }

  private refresh(): void {
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      const id = this.assigned[i];
      const slot = this.slots[i];
      slot.textContent = '';
      slot.classList.toggle('is-filled', id !== null);
      if (id) {
        const hero = HEROES.find((item) => item.id === id);
        if (hero) {
          slot.style.setProperty('--wt-hero-color', `#${hero.color.toString(16).padStart(6, '0')}`);
          slot.append(el('strong', undefined, hero.name));
        }
      } else {
        slot.style.removeProperty('--wt-hero-color');
        slot.append(el('span', 'wt-slot-empty', `${i + 1}`));
      }
    }
    for (const [id, card] of this.cards) {
      card.classList.toggle('is-selected', this.selected === id);
      card.classList.toggle('is-deployed', this.assigned.includes(id));
    }
    const full = this.assigned.every((id) => id !== null);
    (this.startButton as HTMLButtonElement).disabled = !full;
  }

  dispose(): void {
    this.root.remove();
  }
}
