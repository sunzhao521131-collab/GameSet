import type { InputManager } from './input';

/** True for phones, tablets and other coarse-pointer devices. `?touch=1` forces it for testing. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const override = new URLSearchParams(window.location.search).get('touch');
  if (override === '1') return true;
  if (override === '0') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (typeof coarse === 'boolean') return coarse;
  return navigator.maxTouchPoints > 0;
}

export interface MobileControls {
  readonly enabled: boolean;
  setActive(active: boolean): void;
  reset(): void;
  dispose(): void;
}

const disabled: MobileControls = {
  enabled: false,
  setActive() { /* no touch UI on this device */ },
  reset() { /* nothing to release */ },
  dispose() { /* nothing to remove */ },
};

/** Left stick for movement, right-side fire/weapon buttons and a pause button. */
export function createMobileControls(
  input: InputManager,
  stage: HTMLElement,
  onPause: () => void,
): MobileControls {
  if (!isTouchDevice()) return disabled;
  const root = document.createElement('div');
  root.className = 'mobile-controls';
  root.innerHTML = `
    <div class="mobile-rotate">建议横屏游玩</div>
    <div class="mobile-stick" role="group" aria-label="移动摇杆">
      <span class="mobile-stick-ring"></span>
      <span class="mobile-stick-knob"></span>
    </div>
    <div class="mobile-actions">
      <div class="mobile-switch-row">
        <button type="button" class="mobile-switch" data-step="-1" aria-label="上一把武器">◀</button>
        <button type="button" class="mobile-switch" data-step="1" aria-label="下一把武器">▶</button>
      </div>
      <button type="button" class="mobile-fire" aria-label="攻击">攻击</button>
    </div>
    <button type="button" class="mobile-pause" aria-label="暂停">Ⅱ</button>`;
  stage.appendChild(root);

  const stick = root.querySelector<HTMLElement>('.mobile-stick')!;
  const knob = root.querySelector<HTMLElement>('.mobile-stick-knob')!;
  const fire = root.querySelector<HTMLButtonElement>('.mobile-fire')!;
  const pause = root.querySelector<HTMLButtonElement>('.mobile-pause')!;
  const switches = [...root.querySelectorAll<HTMLButtonElement>('.mobile-switch')];

  let stickPointer: number | null = null;

  const capture = (element: HTMLElement, pointerId: number): void => {
    try { element.setPointerCapture(pointerId); } catch { /* synthetic pointers may not be capturable */ }
  };

  const updateStick = (event: PointerEvent): void => {
    const rect = stick.getBoundingClientRect();
    const radius = Math.max(1, rect.width * 0.33);
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > radius) {
      dx = dx / length * radius;
      dy = dy / length * radius;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.setTouchMovement(dx / radius, dy / radius);
  };

  const releaseStick = (): void => {
    stickPointer = null;
    knob.style.transform = '';
    input.setTouchMovement(0, 0);
  };

  const releaseFire = (): void => {
    input.setTouchFire(false);
    fire.classList.remove('is-active');
  };

  const onStickDown = (event: PointerEvent): void => {
    event.preventDefault();
    stickPointer = event.pointerId;
    capture(stick, event.pointerId);
    stick.classList.add('is-active');
    updateStick(event);
  };
  const onStickMove = (event: PointerEvent): void => {
    if (stickPointer !== event.pointerId) return;
    event.preventDefault();
    updateStick(event);
  };
  const onStickUp = (event: PointerEvent): void => {
    if (stickPointer !== event.pointerId) return;
    stick.classList.remove('is-active');
    releaseStick();
  };
  const onFireDown = (event: PointerEvent): void => {
    event.preventDefault();
    capture(fire, event.pointerId);
    input.setTouchFire(true);
    fire.classList.add('is-active');
    navigator.vibrate?.(8);
  };
  const onFireUp = (): void => releaseFire();
  const onSwitch = (event: Event): void => {
    event.preventDefault();
    const step = Number((event.currentTarget as HTMLElement).dataset.step);
    input.pressWeaponStep(step < 0 ? -1 : 1);
    navigator.vibrate?.(6);
  };
  const onPauseClick = (event: Event): void => {
    event.preventDefault();
    onPause();
  };
  const onContextMenu = (event: Event): void => event.preventDefault();

  stick.addEventListener('pointerdown', onStickDown);
  stick.addEventListener('pointermove', onStickMove);
  stick.addEventListener('pointerup', onStickUp);
  stick.addEventListener('pointercancel', onStickUp);
  stick.addEventListener('lostpointercapture', releaseStick);
  fire.addEventListener('pointerdown', onFireDown);
  fire.addEventListener('pointerup', onFireUp);
  fire.addEventListener('pointercancel', onFireUp);
  fire.addEventListener('lostpointercapture', onFireUp);
  for (const button of switches) button.addEventListener('click', onSwitch);
  pause.addEventListener('click', onPauseClick);
  root.addEventListener('contextmenu', onContextMenu);

  let active = false;
  root.hidden = true;
  const reset = (): void => {
    stick.classList.remove('is-active');
    releaseStick();
    releaseFire();
  };
  const setActive = (next: boolean): void => {
    if (active === next) return;
    active = next;
    root.hidden = !next;
    if (!next) reset();
  };
  setActive(false);

  return {
    enabled: true,
    setActive,
    reset,
    dispose() {
      reset();
      root.remove();
    },
  };
}
