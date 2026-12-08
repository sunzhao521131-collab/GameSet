import { el } from '@/dom';
import {
  CARS,
  MAPS,
  RUN_LENGTH,
  UPGRADES,
  formatCash,
  nextUpgradeCost,
  runSpeed,
  type CarDef,
  type MapId,
  type Meta,
  type UpgradeKey,
} from './Rules';

export interface GatePreview {
  readonly side: 'left' | 'right' | 'wide';
  readonly op: string;
  readonly result: string;
  readonly tone: 'good' | 'bad';
}

export type PopTone = 'good' | 'bad' | 'cash';

const POP_POOL = 6;

/**
 * 游戏的全部 DOM 界面：跑酷 HUD、门的浮动预览、飘字、终点横幅、车库面板。
 * 整层不接收指针事件，只有按钮和车库卡片单独打开。
 */
export class Hud {
  readonly root: HTMLElement;

  onPickCar: ((id: string) => void) | null = null;
  onPickMap: ((id: MapId) => void) | null = null;
  onUpgrade: ((key: UpgradeKey) => void) | null = null;
  onGo: (() => void) | null = null;
  onSellPrize: (() => void) | null = null;
  onKeepPrize: (() => void) | null = null;

  private readonly runRoot: HTMLElement;
  private readonly levelText: HTMLElement;
  private readonly distanceText: HTMLElement;
  private readonly barFill: HTMLElement;
  private readonly cashValue: HTMLElement;
  private readonly bountyValue: HTMLElement;
  private readonly bountyTier: HTMLElement;
  private readonly previewRoot: HTMLElement;
  private readonly previewChips: { root: HTMLElement; side: HTMLElement; op: HTMLElement; result: HTMLElement }[] = [];
  private readonly pops: HTMLElement[] = [];
  private readonly finish: HTMLElement;
  private readonly finishValue: HTMLElement;
  private readonly finishNote: HTMLElement;
  private readonly garage: HTMLElement;
  private readonly garageCard: HTMLElement;
  /** 屏幕两侧的转向箭头：[左, 右] */
  private readonly steerNodes: HTMLElement[] = [];
  private readonly hint: HTMLElement;
  private hintTimer: number | null = null;
  private steerSide = 0;
  private readonly collectionText: HTMLElement;
  private readonly cashText: HTMLElement;
  private readonly bestText: HTMLElement;
  private readonly prizeStrip: HTMLElement;
  private readonly prizeName: HTMLElement;
  private readonly prizeValue: HTMLElement;
  private readonly sellPrizeButton: HTMLButtonElement;
  private readonly keepPrizeButton: HTMLButtonElement;
  private readonly carList: HTMLElement;
  private readonly mapList: HTMLElement;
  private readonly carName: HTMLElement;
  private readonly carStats: HTMLElement;
  private readonly carBlurb: HTMLElement;
  private readonly upgrades: HTMLElement;
  private readonly goButton: HTMLButtonElement;
  private readonly levelInfo: HTMLElement;
  private readonly toastNode: HTMLElement;
  private previewSignature = '';
  private bountySignature = '';
  private cashSignature = '';
  private garageSignature = '';
  private finishTimer: number | null = null;
  private toastTimer: number | null = null;
  private popCursor = 0;

  constructor(layer: HTMLElement) {
    this.root = el('div', 'gt-ui');
    layer.append(this.root);

    // ---------- 跑酷 HUD ----------
    this.runRoot = el('div', 'gt-run');
    const top = el('div', 'gt-run-top');
    const levelBox = el('div', 'gt-level');
    this.levelText = el('b', undefined, '第 1 关');
    this.distanceText = el('span', undefined, '0 / 1500m');
    levelBox.append(this.levelText, this.distanceText);
    const bar = el('div', 'gt-bar');
    this.barFill = el('i');
    bar.append(this.barFill);
    const cashBox = el('div', 'gt-cash');
    cashBox.append(el('small', undefined, '现金'));
    this.cashValue = el('b', undefined, '$0');
    cashBox.append(this.cashValue);
    top.append(levelBox, bar, cashBox);

    const bounty = el('div', 'gt-bounty');
    bounty.append(el('small', undefined, '本局身价'));
    this.bountyValue = el('b', undefined, '$10K');
    this.bountyTier = el('span', undefined, '小破车');
    bounty.append(this.bountyValue, this.bountyTier);

    this.previewRoot = el('div', 'gt-preview');
    this.previewRoot.hidden = true;
    for (let i = 0; i < 2; i++) {
      const chip = el('div', 'gt-chip');
      const side = el('em', 'gt-chip-side');
      const op = el('b');
      const result = el('span');
      chip.append(side, op, result);
      chip.hidden = true;
      this.previewRoot.append(chip);
      this.previewChips.push({ root: chip, side, op, result });
    }
    const popLayer = el('div', 'gt-pops');
    for (let i = 0; i < POP_POOL; i++) {
      const pop = el('span', 'gt-pop');
      pop.hidden = true;
      popLayer.append(pop);
      this.pops.push(pop);
    }
    // 触屏转向提示：两侧箭头在触屏上常驻，按着哪一侧哪一侧亮；开局几局额外给一行文字
    for (const dir of ['left', 'right'] as const) {
      const node = el('div', `gt-steer gt-${dir}`);
      node.append(chevron(dir));
      this.runRoot.append(node);
      this.steerNodes.push(node);
    }
    this.hint = el('div', 'gt-hint', '轻点两侧换道 · 按住持续转向');
    this.hint.hidden = true;
    this.runRoot.append(top, bounty, this.previewRoot, popLayer, this.hint);

    this.runRoot.hidden = true;
    this.root.append(this.runRoot);

    // ---------- 终点横幅 ----------
    this.finish = el('div', 'gt-finish');
    this.finish.hidden = true;
    const finishCard = el('div', 'gt-finish-card');
    finishCard.append(el('small', undefined, '本局身价'));
    this.finishValue = el('b', undefined, '$0');
    this.finishNote = el('span', undefined, '');
    finishCard.append(this.finishValue, this.finishNote);
    this.finish.append(finishCard);
    this.root.append(this.finish);

    // ---------- 车库 ----------
    this.garage = el('div', 'gt-garage');
    this.garage.hidden = true;
    this.garageCard = el('div', 'gt-garage-card');

    const garageTop = el('div', 'gt-garage-top');
    const title = el('div', 'gt-garage-title');
    title.append(el('b', undefined, '车库'));
    this.collectionText = el('span');
    title.append(this.collectionText);
    const money = el('div', 'gt-garage-money');
    const cashLine = el('span');
    cashLine.append(el('small', undefined, '现金'));
    this.cashText = el('b', undefined, '$0');
    cashLine.append(this.cashText);
    const bestLine = el('span');
    bestLine.append(el('small', undefined, '最高身价'));
    this.bestText = el('b', undefined, '$0');
    bestLine.append(this.bestText);
    money.append(cashLine, bestLine);
    garageTop.append(title, money);

    this.prizeStrip = el('div', 'gt-prize');
    this.prizeStrip.hidden = true;
    const prizeInfo = el('div', 'gt-prize-info');
    prizeInfo.append(el('small', undefined, '本局战利品'));
    this.prizeName = el('b', undefined, '');
    this.prizeValue = el('span', undefined, '');
    prizeInfo.append(this.prizeName, this.prizeValue);
    const prizeActions = el('div', 'gt-prize-actions');
    this.keepPrizeButton = el('button', 'gt-btn gt-keep', '收藏');
    this.keepPrizeButton.type = 'button';
    this.sellPrizeButton = el('button', 'gt-btn gt-sell', '出售');
    this.sellPrizeButton.type = 'button';
    this.keepPrizeButton.addEventListener('click', () => {
      this.keepPrizeButton.blur();
      this.onKeepPrize?.();
    });
    this.sellPrizeButton.addEventListener('click', () => {
      this.sellPrizeButton.blur();
      this.onSellPrize?.();
    });
    prizeActions.append(this.keepPrizeButton, this.sellPrizeButton);
    this.prizeStrip.append(prizeInfo, prizeActions);

    this.carList = el('div', 'gt-cars');
    this.mapList = el('div', 'gt-maps');
    const mid = el('div', 'gt-garage-mid');
    const info = el('div', 'gt-car-info');
    this.carName = el('b', 'gt-car-name', '小破车');
    this.carStats = el('span', 'gt-car-stats', '');
    this.carBlurb = el('p', 'gt-car-blurb', '');
    info.append(this.carName, this.carStats, this.carBlurb);
    this.upgrades = el('div', 'gt-ups');
    mid.append(info, this.upgrades);

    const foot = el('div', 'gt-garage-foot');
    this.levelInfo = el('div', 'gt-level-info', '');
    this.goButton = el('button', 'gt-go', '出发');
    this.goButton.type = 'button';
    this.goButton.addEventListener('click', () => {
      this.goButton.blur();
      this.onGo?.();
    });
    foot.append(this.levelInfo, this.goButton);

    this.garageCard.append(garageTop, this.prizeStrip, this.mapList, this.carList, mid, foot);
    this.garage.append(this.garageCard);
    this.root.append(this.garage);

    this.toastNode = el('div', 'gt-toast');
    this.toastNode.hidden = true;
    this.root.append(this.toastNode);
  }

  /** 进车库：显示面板并按存档重画 */
  showGarage(meta: Meta, best: number, driving: CarDef): void {
    this.runRoot.hidden = true;
    this.hideHint();
    this.clearFinish();
    this.garage.hidden = false;
    document.body.dataset.gtTheme = meta.map;
    this.renderGarage(meta, best, driving);
  }

  hideGarage(): void {
    this.garage.hidden = true;
  }

  /**
   * 开始跑：切回跑酷 HUD。
   * @param touch 触屏界面：显示两侧的转向箭头
   * @param showHint 开局要不要显示一行操作提示
   */
  startRun(level: number, car: CarDef, cash: number, touch: boolean, showHint: boolean): void {
    this.garage.hidden = true;
    this.clearFinish();
    this.hideHint();
    this.root.classList.toggle('gt-touch', touch);
    this.setSteer(0);
    this.runRoot.hidden = false;
    this.levelText.textContent = `第 ${level} 关`;
    this.distanceText.textContent = `0 / 1500m`;
    this.barFill.style.width = '0%';
    this.cashValue.textContent = formatCash(cash);
    this.cashSignature = formatCash(cash);
    this.bountyValue.textContent = formatCash(car.baseValue);
    this.bountyTier.textContent = car.name;
    this.bountySignature = '';
    this.setPreview([]);
    clearPops(this.pops);
    if (showHint) this.showHint();
  }

  /** 指针按在左半边传 -1、右半边传 1，抬起传 0 */
  setSteer(side: number): void {
    if (side === this.steerSide) return;
    this.steerSide = side;
    this.steerNodes[0]?.classList.toggle('gt-on', side < 0);
    this.steerNodes[1]?.classList.toggle('gt-on', side > 0);
    // 一开始操作就不再挡着画面
    if (side !== 0) this.hideHint();
  }

  setRun(level: number, distance: number, bounty: number, cash: number, tierName: string): void {
    const ratio = Math.min(1, Math.max(0, distance / 1500));
    this.barFill.style.width = `${(ratio * 100).toFixed(2)}%`;
    this.distanceText.textContent = `${Math.round(Math.min(distance, 1500))} / 1500m`;
    const levelText = `第 ${level} 关`;
    if (this.levelText.textContent !== levelText) this.levelText.textContent = levelText;
    const cashText = formatCash(cash);
    if (cashText !== this.cashSignature) {
      this.cashSignature = cashText;
      this.cashValue.textContent = cashText;
    }
    const signature = `${bounty}|${tierName}`;
    if (signature !== this.bountySignature) {
      this.bountySignature = signature;
      this.bountyValue.textContent = formatCash(bounty);
      this.bountyTier.textContent = tierName;
    }
  }

  showFinish(bounty: number, prize: CarDef | null, cash: number): void {
    this.runRoot.hidden = true;
    this.hideHint();
    this.finish.hidden = false;
    this.finishValue.textContent = formatCash(bounty);
    this.finishNote.textContent = prize
      ? `达到 ${prize.name} 的收藏线 · 回到车库后出售或收藏`
      : `没有达到新的收藏线 · 已折现 ${formatCash(cash)} 现金`;
    if (this.finishTimer !== null) window.clearTimeout(this.finishTimer);
    // 外壳的结束面板在 1.7 秒后出现，这里提前收起横幅，避免两层面板叠在一起
    this.finishTimer = window.setTimeout(() => {
      this.finish.hidden = true;
      this.finishTimer = null;
    }, 1450);
  }

  hideFinish(): void {
    this.clearFinish();
  }

  /** 门快到时显示两张小牌：左/右门各自会变成多少身价 */
  setPreview(items: readonly GatePreview[]): void {
    const visible = items.slice(0, 2);
    const signature = visible.map((item) => `${item.side}:${item.op}:${item.result}`).join('|');
    if (signature === this.previewSignature) return;
    this.previewSignature = signature;
    this.previewRoot.hidden = visible.length === 0;
    this.previewChips.forEach((chip, index) => {
      const item = visible[index];
      if (!item) {
        chip.root.hidden = true;
        return;
      }
      chip.root.hidden = false;
      chip.root.className = `gt-chip gt-${item.tone}`;
      chip.side.textContent = item.side === 'wide' ? '宽' : item.tone === 'good' ? '赚' : '亏';
      chip.op.textContent = item.op;
      chip.result.textContent = `→ ${item.result}`;
    });
  }

  pop(text: string, tone: PopTone): void {
    const node = this.pops[this.popCursor++ % POP_POOL];
    if (!node) return;
    for (const animation of node.getAnimations()) animation.cancel();
    node.hidden = false;
    node.textContent = text;
    node.className = `gt-pop gt-${tone}`;
    const animation = node.animate(
      [
        { opacity: 0, transform: 'translate(-50%, 12px) scale(0.86)' },
        { opacity: 1, transform: 'translate(-50%, -8px) scale(1.04)', offset: 0.18 },
        { opacity: 1, transform: 'translate(-50%, -28px) scale(1)', offset: 0.65 },
        { opacity: 0, transform: 'translate(-50%, -76px) scale(1.02)' },
      ],
      { duration: 1350, easing: 'cubic-bezier(0.22, 0.7, 0.3, 1)' },
    );
    animation.onfinish = () => {
      node.hidden = true;
    };
  }

  toast(text: string): void {
    this.toastNode.textContent = text;
    this.toastNode.hidden = false;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastNode.hidden = true;
      this.toastTimer = null;
    }, 1900);
  }

  dispose(): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    if (this.finishTimer !== null) window.clearTimeout(this.finishTimer);
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    for (const pop of this.pops) for (const animation of pop.getAnimations()) animation.cancel();
    this.root.remove();
  }

  private showHint(): void {
    this.hint.hidden = false;
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => {
      this.hint.hidden = true;
      this.hintTimer = null;
    }, 4200);
  }

  private hideHint(): void {
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = null;
    this.hint.hidden = true;
  }

  private clearFinish(): void {
    if (this.finishTimer !== null) {
      window.clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
    this.finish.hidden = true;
  }

  private renderGarage(meta: Meta, best: number, driving: CarDef): void {
    const prizeCar = meta.pendingPrize ? CARS.find((car) => car.id === meta.pendingPrize?.carId) : undefined;
    const signature = JSON.stringify({
      cash: meta.cash,
      owned: meta.owned,
      selected: meta.selected,
      upgrades: meta.upgrades,
      prize: meta.pendingPrize,
      map: meta.map,
      best,
    });
    if (signature === this.garageSignature) return;
    this.garageSignature = signature;

    this.collectionText.textContent = `收藏 ${meta.owned.length}/${CARS.length}`;
    this.cashText.textContent = formatCash(meta.cash);
    this.bestText.textContent = formatCash(best);

    this.prizeStrip.hidden = !prizeCar;
    if (prizeCar && meta.pendingPrize) {
      this.prizeName.textContent = prizeCar.name;
      this.prizeValue.textContent = `身价 ${formatCash(meta.pendingPrize.bounty)}`;
      this.keepPrizeButton.textContent = `收藏 ${prizeCar.name}`;
      this.sellPrizeButton.textContent = `出售 +${formatCash(meta.pendingPrize.bounty)}`;
    }

    this.mapList.replaceChildren();
    this.mapList.append(el('small', 'gt-maps-label', '地图'));
    for (const map of MAPS) {
      const active = map.id === meta.map;
      const button = el('button', `gt-map gt-${map.id}${active ? ' gt-map-active' : ''}`);
      button.type = 'button';
      button.append(el('b', undefined, map.name), el('span', undefined, map.blurb));
      if (active) button.disabled = true;
      button.addEventListener('click', () => this.onPickMap?.(map.id));
      this.mapList.append(button);
    }

    this.carList.replaceChildren();
    for (const car of CARS) {
      const owned = meta.owned.includes(car.id);
      const selected = car.id === driving.id;
      const card = el('button', `gt-car${owned ? ' gt-owned' : ''}${selected ? ' gt-selected' : ''}`);
      card.type = 'button';
      card.disabled = !owned;
      card.append(el('span', 'gt-car-tier', `T${car.tier}`), el('b', undefined, car.name));
      card.append(el('span', 'gt-car-price', formatCash(car.baseValue)));
      if (!owned) card.title = `跑出 ${formatCash(car.baseValue)} 身价即可收藏`;
      card.addEventListener('click', () => this.onPickCar?.(car.id));
      this.carList.append(card);
    }

    this.carName.textContent = driving.name;
    this.carStats.textContent = `基础身价 ${formatCash(driving.baseValue)} · 极速 ${Math.round(runSpeed(driving, meta) * 3.6)} km/h`;
    this.carBlurb.textContent = driving.blurb;

    this.upgrades.replaceChildren();
    for (const upgrade of UPGRADES) {
      const level = meta.upgrades[upgrade.key];
      const cost = nextUpgradeCost(meta, upgrade);
      const button = el('button', 'gt-up');
      button.type = 'button';
      const name = el('span', 'gt-up-name', upgrade.name);
      const pips = el('span', 'gt-up-pips');
      for (let i = 0; i < upgrade.costs.length; i++) {
        pips.append(el('i', i < level ? 'on' : ''));
      }
      const costText = el('span', 'gt-up-cost', cost === null ? '已满级' : formatCash(cost));
      button.append(name, pips, costText);
      button.title = upgrade.blurb;
      if (cost === null) {
        button.disabled = true;
        button.classList.add('gt-maxed');
      } else if (meta.cash < cost) {
        button.classList.add('gt-poor');
      }
      button.addEventListener('click', () => {
        if (cost === null) return;
        if (meta.cash < cost) {
          this.toast(`还差 ${formatCash(cost - meta.cash)} 现金`);
          return;
        }
        this.onUpgrade?.(upgrade.key);
      });
      this.upgrades.append(button);
    }

    const level = meta.runs + 1;
    this.levelInfo.textContent = `第 ${level} 关 · ${RUN_LENGTH} 米`;
    this.goButton.disabled = Boolean(meta.pendingPrize);
    this.goButton.textContent = meta.pendingPrize ? '先处理战利品' : '出发';
  }
}

function chevron(dir: 'left' | 'right'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', dir === 'left' ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.6');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

function clearPops(pops: readonly HTMLElement[]): void {
  for (const pop of pops) {
    for (const animation of pop.getAnimations()) animation.cancel();
    pop.hidden = true;
  }
}
