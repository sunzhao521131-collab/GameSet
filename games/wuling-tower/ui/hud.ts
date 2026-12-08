/**
 * 战斗 HUD：顶部关卡 / 波次进度 / 防线血量 / 倍速与自动开关，BOSS 分段血条（20 段），
 * 底部英雄栏。整层不拦截指针，按钮单独开启 pointer-events。
 */
import { el } from '@/dom';
import type { HeroUnit } from '../logic/combat';

export const BOSS_BAR_SEGMENTS = 20;

export interface HudCallbacks {
  onToggleSpeed(): void;
  onToggleAuto(): void;
}

export class Hud {
  readonly root: HTMLElement;
  private readonly levelLabel: HTMLElement;
  private readonly waveLabel: HTMLElement;
  private readonly waveFill: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly speedButton: HTMLElement;
  private readonly autoButton: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossSegments: HTMLElement[] = [];
  private readonly heroBar: HTMLElement;

  constructor(parent: HTMLElement, callbacks: HudCallbacks) {
    this.root = el('div', 'wt-hud');

    // ---- 顶栏 ----
    const top = el('div', 'wt-top');
    const left = el('div', 'wt-top-left');
    this.levelLabel = el('div', 'wt-level', '');
    const hpRow = el('div', 'wt-hp');
    this.hpFill = el('i');
    const hpBar = el('div', 'wt-hp-bar');
    hpBar.append(this.hpFill);
    this.hpText = el('span', 'wt-hp-text', '');
    hpRow.append(el('small', undefined, '防线'), hpBar, this.hpText);
    left.append(this.levelLabel, hpRow);

    const center = el('div', 'wt-wave');
    this.waveLabel = el('div', 'wt-wave-label', '');
    this.waveFill = el('i');
    const waveBar = el('div', 'wt-wave-bar');
    waveBar.append(this.waveFill);
    center.append(this.waveLabel, waveBar);

    const right = el('div', 'wt-top-right');
    this.speedButton = el('button', 'wt-btn', '×1');
    this.speedButton.addEventListener('click', callbacks.onToggleSpeed);
    this.autoButton = el('button', 'wt-btn', '自动:关');
    this.autoButton.addEventListener('click', callbacks.onToggleAuto);
    right.append(this.speedButton, this.autoButton);

    top.append(left, center, right);

    // ---- BOSS 分段血条 ----
    this.bossBar = el('div', 'wt-boss');
    this.bossBar.hidden = true;
    this.bossName = el('div', 'wt-boss-name', '');
    const segRow = el('div', 'wt-boss-segs');
    for (let i = 0; i < BOSS_BAR_SEGMENTS; i += 1) {
      const seg = el('i');
      segRow.append(seg);
      this.bossSegments.push(seg);
    }
    this.bossBar.append(this.bossName, segRow);

    // ---- 底部英雄栏 ----
    this.heroBar = el('div', 'wt-heroes');

    this.root.append(top, this.bossBar, this.heroBar);
    parent.append(this.root);
  }

  setLevel(level: number, chapterName: string): void {
    this.levelLabel.textContent = `第${level}关 · ${chapterName}`;
  }

  setWave(current: number, total: number): void {
    this.waveLabel.textContent = `第 ${current}/${total} 波`;
    this.waveFill.style.transform = `scaleX(${total > 0 ? current / total : 0})`;
  }

  setLineHp(hp: number, max: number): void {
    const ratio = Math.max(0, hp / max);
    this.hpFill.style.transform = `scaleX(${ratio})`;
    this.hpFill.classList.toggle('is-low', ratio < 0.35);
    this.hpText.textContent = `${Math.ceil(Math.max(0, hp))}/${max}`;
  }

  setSpeed(fast: boolean): void {
    this.speedButton.textContent = fast ? '×2' : '×1';
    this.speedButton.classList.toggle('is-on', fast);
  }

  setAuto(on: boolean): void {
    this.autoButton.textContent = on ? '自动:开' : '自动:关';
    this.autoButton.classList.toggle('is-on', on);
  }

  setBoss(name: string | null, ratio: number): void {
    if (name === null) {
      this.bossBar.hidden = true;
      return;
    }
    this.bossBar.hidden = false;
    this.bossName.textContent = `首领 · ${name}`;
    const filled = Math.ceil(ratio * BOSS_BAR_SEGMENTS);
    for (let i = 0; i < BOSS_BAR_SEGMENTS; i += 1) {
      this.bossSegments[i].classList.toggle('is-on', i < filled);
    }
  }

  setHeroes(heroes: readonly HeroUnit[]): void {
    for (const child of [...this.heroBar.children]) child.remove();
    for (const hero of heroes) {
      const chip = el('div', 'wt-hero');
      chip.style.setProperty('--wt-hero-color', `#${hero.def.color.toString(16).padStart(6, '0')}`);
      chip.append(el('strong', undefined, hero.def.name), el('span', undefined, `Lv${hero.levelsTotal}`));
      this.heroBar.append(chip);
    }
  }

  show(): void {
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  dispose(): void {
    this.root.remove();
  }
}
