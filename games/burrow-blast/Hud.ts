import type { StickState } from './Touch';
import type { Upgrade } from './Upgrades';

export interface PartView {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly price: number;
  readonly owned: boolean;
  readonly affordable: boolean;
}

export interface HudHandlers {
  readonly onDash: () => void;
  readonly onDrill: (down: boolean) => void;
  readonly onFire: (down: boolean) => void;
  readonly onUpgrade: (id: string) => void;
  readonly onBuyPart: (id: string) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent?.append(node);
  return node;
}

/** 全部界面都用 DOM 叠在画布上：改字号、改布局都不用碰 WebGL */
export class Hud {
  private readonly layer: HTMLDivElement;
  private readonly hearts: HTMLDivElement;
  private readonly heartNodes: HTMLElement[] = [];
  private readonly waveLabel: HTMLElement;
  private readonly waveFill: HTMLElement;
  private readonly scoreNode: HTMLElement;
  private readonly crystalNode: HTMLElement;
  private readonly fuelFill: HTMLElement;
  private readonly weaponName: HTMLElement;
  private readonly weaponAmmo: HTMLElement;
  private readonly weaponWrap: HTMLElement;
  private readonly fuelWrap: HTMLElement;
  private readonly comboNode: HTMLElement;
  private readonly toastNode: HTMLElement;
  private readonly stickLeft: HTMLDivElement;
  private readonly stickRight: HTMLDivElement;
  private readonly knobLeft: HTMLElement;
  private readonly knobRight: HTMLElement;
  private readonly buttons: HTMLDivElement;
  private readonly upgradePanel: HTMLDivElement;
  private readonly upgradeCards: HTMLDivElement;
  private readonly upgradeTitle: HTMLElement;
  private readonly bossWrap: HTMLDivElement;
  private readonly bossFill: HTMLElement;
  private readonly bossPhase: HTMLElement;
  private readonly warnLayer: HTMLDivElement;
  private readonly hurtFlash: HTMLDivElement;
  private readonly killFlash: HTMLDivElement;
  private readonly warnNodes: HTMLDivElement[] = [];
  private readonly hint: HTMLElement;
  private readonly handlers: HudHandlers;
  private comboValue = 0;

  constructor(container: HTMLElement, handlers: HudHandlers) {
    this.handlers = handlers;
    this.layer = el('div', 'bb-layer', container);

    const top = el('div', 'bb-top', this.layer);
    this.hearts = el('div', 'bb-hearts', top);
    for (let i = 0; i < 8; i += 1) {
      const heart = el('i', 'bb-heart', this.hearts);
      this.heartNodes.push(heart);
    }

    const wave = el('div', 'bb-wave', top);
    this.waveLabel = el('span', 'bb-wave-label', wave);
    const bar = el('div', 'bb-wave-bar', wave);
    this.waveFill = el('i', undefined, bar);

    const stats = el('div', 'bb-stats', top);
    this.crystalNode = el('span', 'bb-crystals', stats);
    this.scoreNode = el('span', 'bb-score', stats);

    this.fuelWrap = el('div', 'bb-fuel', this.layer);
    el('span', 'bb-fuel-label', this.fuelWrap).textContent = '燃料';
    const fuelBar = el('div', 'bb-fuel-bar', this.fuelWrap);
    this.fuelFill = el('i', undefined, fuelBar);

    this.weaponWrap = el('div', 'bb-weapon', this.layer);
    this.weaponName = el('span', 'bb-weapon-name', this.weaponWrap);
    this.weaponAmmo = el('span', 'bb-weapon-ammo', this.weaponWrap);

    this.fuelWrap.hidden = true;
    this.comboNode = el('div', 'bb-combo', this.layer);
    this.toastNode = el('div', 'bb-toast', this.layer);
    this.hint = el('div', 'bb-hint', this.layer);
    this.hint.textContent = '←→ 移动 · ↑ 喷气 · J 开火 · K 钻击 · 空格冲刺';

    this.stickLeft = el('div', 'bb-stick', this.layer);
    this.stickLeft.hidden = true;
    this.knobLeft = el('i', 'bb-knob', this.stickLeft);
    this.stickRight = el('div', 'bb-stick', this.layer);
    this.stickRight.hidden = true;
    this.knobRight = el('i', 'bb-knob', this.stickRight);

    this.buttons = el('div', 'bb-buttons', this.layer);
    const fire = el('button', 'bb-btn bb-btn-fire', this.buttons);
    fire.type = 'button';
    fire.textContent = '攻';
    fire.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      fire.classList.add('is-down');
      this.handlers.onFire(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
      fire.addEventListener(type, () => {
        fire.classList.remove('is-down');
        this.handlers.onFire(false);
      });
    }

    const dash = el('button', 'bb-btn bb-btn-dash', this.buttons);
    dash.type = 'button';
    dash.textContent = '冲刺';
    dash.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.handlers.onDash();
    });

    const drill = el('button', 'bb-btn bb-btn-drill', this.buttons);
    drill.type = 'button';
    drill.textContent = '凿';
    drill.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      drill.classList.add('is-down');
      this.handlers.onDrill(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
      drill.addEventListener(type, () => {
        drill.classList.remove('is-down');
        this.handlers.onDrill(false);
      });
    }

    this.upgradePanel = el('div', 'bb-upgrade', this.layer);
    this.upgradePanel.hidden = true;
    this.upgradeTitle = el('h3', 'bb-upgrade-title', this.upgradePanel);
    this.upgradeCards = el('div', 'bb-upgrade-cards', this.upgradePanel);

    this.bossWrap = el('div', 'bb-boss', this.layer);
    this.bossWrap.hidden = true;
    el('span', 'bb-boss-name', this.bossWrap).textContent = '岩心巨像';
    const bossBar = el('div', 'bb-boss-bar', this.bossWrap);
    this.bossFill = el('i', undefined, bossBar);
    this.bossPhase = el('span', 'bb-boss-phase', this.bossWrap);

    this.hurtFlash = el('div', 'bb-flash bb-flash-hurt', this.layer);
    this.killFlash = el('div', 'bb-flash bb-flash-kill', this.layer);

    this.warnLayer = el('div', 'bb-warns', this.layer);
    for (let i = 0; i < 6; i += 1) {
      const node = el('div', 'bb-warn', this.warnLayer);
      node.hidden = true;
      this.warnNodes.push(node);
    }

    this.setHearts(5, 5);
    this.setFuel(1, false);
    this.setStats(0, 0);
    this.setWave(1, 1);
  }

  setHearts(current: number, max: number): void {
    for (let i = 0; i < this.heartNodes.length; i += 1) {
      const node = this.heartNodes[i];
      node.hidden = i >= max;
      node.className = i < current ? 'bb-heart is-full' : 'bb-heart';
    }
  }

  setFuel(ratio: number, locked: boolean): void {
    this.fuelFill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
    this.fuelWrap.classList.toggle('is-empty', ratio <= 0.001);
    this.fuelWrap.classList.toggle('is-locked', locked);
  }

  setWave(layer: number, wave: number): void {
    this.waveLabel.textContent = `第 ${layer} 层 · ${wave}/5`;
    this.waveFill.style.transform = `scaleX(${Math.max(0, Math.min(1, wave / 5))})`;
  }

  setStats(score: number, crystals: number): void {
    this.scoreNode.textContent = String(Math.floor(score));
    this.crystalNode.textContent = `◆ ${crystals}`;
  }

  setCombo(combo: number): void {
    if (combo === this.comboValue) return;
    this.comboValue = combo;
    if (combo < 2) {
      this.comboNode.classList.remove('is-on');
      return;
    }
    this.comboNode.textContent = `${combo} 连击`;
    this.comboNode.classList.add('is-on');
    this.comboNode.classList.remove('is-pop');
    void this.comboNode.offsetWidth;
    this.comboNode.classList.add('is-pop');
  }

  toast(text: string, ms = 1400): void {
    this.toastNode.textContent = text;
    this.toastNode.classList.add('is-on');
    window.setTimeout(() => this.toastNode.classList.remove('is-on'), ms);
  }

  showHint(): void {
    this.hint.classList.add('is-on');
  }

  hideHint(): void {
    this.hint.classList.remove('is-on');
  }

  setTouchUi(touch: boolean): void {
    this.layer.classList.toggle('is-touch', touch);
  }

  drawSticks(left: StickState, right: StickState): void {
    this.drawStick(this.stickLeft, this.knobLeft, left);
    this.drawStick(this.stickRight, this.knobRight, right);
  }

  private drawStick(stick: HTMLDivElement, knob: HTMLElement, state: StickState): void {
    if (!state.active) {
      stick.hidden = true;
      return;
    }
    stick.hidden = false;
    stick.style.left = `${state.originX}px`;
    stick.style.top = `${state.originY}px`;
    knob.style.transform = `translate(${state.px - state.originX}px, ${state.py - state.originY}px)`;
  }

  setWeapon(name: string, ammo: number): void {
    this.weaponWrap.hidden = false;
    this.weaponName.textContent = name;
    this.weaponAmmo.textContent = Number.isFinite(ammo) ? String(ammo) : '∞';
    this.weaponWrap.classList.toggle('is-special', name !== '矿枪');
  }

  showUpgrade(options: readonly Upgrade[], layer: number, parts: readonly PartView[], bank: number): void {
    // 每次重画都先清空，否则零件架会一层层叠上去
    this.upgradePanel.replaceChildren();
    this.upgradePanel.append(this.upgradeTitle, this.upgradeCards);
    this.upgradeTitle.textContent = `第 ${layer} 层清空 · 选一件改装`;
    this.upgradeCards.replaceChildren();
    for (const option of options) {
      const card = el('button', 'bb-card', this.upgradeCards);
      card.type = 'button';
      el('strong', undefined, card).textContent = option.name;
      el('span', undefined, card).textContent = option.desc;
      card.addEventListener('click', () => {
        this.hideUpgrade();
        this.handlers.onUpgrade(option.id);
      });
    }

    // 零件架：晶石买、永久生效
    const shelf = el('div', 'bb-shelf', this.upgradePanel);
    const head = el('div', 'bb-shelf-head', shelf);
    el('span', undefined, head).textContent = `零件架 · 晶石 ${bank}`;
    el('small', undefined, head).textContent = '买了永久生效，只加容错不加伤害';
    const row = el('div', 'bb-shelf-row', shelf);
    for (const part of parts) {
      const card = el('button', 'bb-part', row);
      card.type = 'button';
      card.disabled = part.owned || !part.affordable;
      el('strong', undefined, card).textContent = part.name;
      el('span', undefined, card).textContent = part.desc;
      el('em', undefined, card).textContent = part.owned ? '已拥有' : `◆ ${part.price}`;
      card.addEventListener('click', () => this.handlers.onBuyPart(part.id));
    }

    this.upgradePanel.hidden = false;
  }

  hideUpgrade(): void {
    this.upgradePanel.hidden = true;
  }

  get upgradeOpen(): boolean {
    return !this.upgradePanel.hidden;
  }

  setDim(dim: boolean): void {
    this.layer.classList.toggle('is-dim', dim);
  }

  flashHurt(): void {
    this.hurtFlash.classList.remove('is-on');
    void this.hurtFlash.offsetWidth;
    this.hurtFlash.classList.add('is-on');
  }

  flashKill(): void {
    this.killFlash.classList.remove('is-on');
    void this.killFlash.offsetWidth;
    this.killFlash.classList.add('is-on');
  }

  showBoss(): void {
    this.bossWrap.hidden = false;
    this.setBossHp(1, 1);
  }

  setBossHp(ratio: number, phase: number): void {
    this.bossFill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
    this.bossPhase.textContent = `阶段 ${phase}`;
    this.bossWrap.classList.toggle('is-rage', phase === 3);
  }

  hideBoss(): void {
    this.bossWrap.hidden = true;
  }

  /** 屏外敌人的方向提示：x/y 是屏幕百分比，angle 是弧度（0 = 朝右） */
  setWarnings(items: readonly { x: number; y: number; angle: number; near: boolean }[]): void {
    for (let i = 0; i < this.warnNodes.length; i += 1) {
      const node = this.warnNodes[i];
      const item = items[i];
      if (!item) {
        node.hidden = true;
        continue;
      }
      node.hidden = false;
      node.style.left = `${item.x}%`;
      node.style.top = `${item.y}%`;
      node.style.transform = `translate(-50%, -50%) rotate(${(item.angle * 180) / Math.PI}deg)`;
      node.classList.toggle('is-near', item.near);
    }
  }

  dispose(): void {
    this.layer.remove();
  }
}
