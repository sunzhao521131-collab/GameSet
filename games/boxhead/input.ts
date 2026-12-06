/** A sampled player input. One-shot actions are true only for the sample that consumes them. */
export interface PlayerInput {
  moveX: number;
  moveY: number;
  /** Aim direction in map coordinates, or zero to keep the current facing. */
  aimX: number;
  aimY: number;
  fire: boolean;
  firePressed: boolean;
  previousWeapon: boolean;
  nextWeapon: boolean;
  /** Keyboard weapon slot, 1 through 10 (the 0 key), or null. */
  weaponSlot: number | null;
  pause: boolean;
}

export type PlayerIndex = 0 | 1;

type EdgeAction = 'previousWeapon' | 'nextWeapon' | 'pause' | 'firePressed';
type Pending = Record<EdgeAction, boolean> & { weaponSlot: number | null };

const emptyPending = (): Pending => ({
  previousWeapon: false, nextWeapon: false, pause: false, firePressed: false, weaponSlot: null,
});

const controlledKeys = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'KeyE',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftRight', 'Comma', 'Period',
  'Escape', ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
]);

/** Keyboard and standard-mapped gamepads, assigned in connected index order to P1 and P2.
 * Call sample once per simulation step and use its result for that whole step.
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private readonly pending: [Pending, Pending] = [emptyPending(), emptyPending()];
  private readonly previousPadButtons: [boolean[], boolean[]] = [[], []];
  private readonly padIndices: [number | null, number | null] = [null, null];
  private readonly touch = { moveX: 0, moveY: 0, fire: false };
  private active = true;
  private disposed = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('focus', this.onFocus);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.active = document.visibilityState !== 'hidden' && document.hasFocus();
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active || this.disposed) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
    if (controlledKeys.has(event.code)) event.preventDefault();
    if (this.keys.has(event.code) || event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'Space') this.pending[0].firePressed = true;
    if (event.code === 'ShiftRight') this.pending[1].firePressed = true;
    if (event.code === 'KeyQ') this.pending[0].previousWeapon = true;
    if (event.code === 'KeyE') this.pending[0].nextWeapon = true;
    if (event.code === 'Comma') this.pending[1].previousWeapon = true;
    if (event.code === 'Period') this.pending[1].nextWeapon = true;
    if (event.code === 'Escape') this.pending[0].pause = true;
    if (/^Digit[0-9]$/.test(event.code)) this.pending[0].weaponSlot = Number(event.code.slice(5)) || 10;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onBlur = (): void => { this.active = false; this.reset(); };
  private onFocus = (): void => { this.active = document.visibilityState !== 'hidden'; };
  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') this.onBlur();
    else this.active = document.hasFocus();
  };
  private onGamepadDisconnected = (event: GamepadEvent): void => {
    for (let i = 0; i < 2; i++) {
      if (this.padIndices[i] === event.gamepad.index) {
        this.padIndices[i] = null;
        this.previousPadButtons[i] = [];
      }
    }
  };

  /** Release all state, including unconsumed actions. Useful when pausing or changing screens. */
  reset(): void {
    this.keys.clear();
    this.pending[0] = emptyPending();
    this.pending[1] = emptyPending();
    this.previousPadButtons[0] = [];
    this.previousPadButtons[1] = [];
    this.padIndices[0] = null;
    this.padIndices[1] = null;
    this.touch.moveX = 0;
    this.touch.moveY = 0;
    this.touch.fire = false;
  }

  /** Continuous movement from an on-screen stick, in the range -1 through 1. */
  setTouchMovement(x: number, y: number): void {
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    this.touch.moveX = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
    this.touch.moveY = Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0;
  }

  /** Hold-to-fire state from an on-screen button. */
  setTouchFire(fire: boolean): void {
    this.touch.fire = fire;
  }

  /** Queue a fixed weapon slot selection (1 through 10) from the on-screen weapon bar. */
  pressWeaponSlot(slot: number): void {
    if (Number.isInteger(slot) && slot >= 1 && slot <= 10) this.pending[0].weaponSlot = slot;
  }

  /** Queue a previous/next weapon cycle from an on-screen button. */
  pressWeaponStep(direction: -1 | 1): void {
    if (direction < 0) this.pending[0].previousWeapon = true;
    else this.pending[0].nextWeapon = true;
  }

  /** Queue a pause toggle from an on-screen button. */
  pressPause(): void {
    this.pending[0].pause = true;
  }

  /** Poll both players together. Gamepad buttons are edge-detected between samples. */
  sample(): [PlayerInput, PlayerInput] {
    const neutral = (): PlayerInput => ({ moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false, firePressed: false,
      previousWeapon: false, nextWeapon: false, weaponSlot: null, pause: false });
    if (!this.active || this.disposed) {
      // Touch controls keep working even when the browser reports the page as unfocused.
      if (this.touch.moveX !== 0 || this.touch.moveY !== 0 || this.touch.fire || this.pending[0].weaponSlot !== null
        || this.pending[0].previousWeapon || this.pending[0].nextWeapon || this.pending[0].pause) {
        const pending = this.pending[0];
        this.pending[0] = emptyPending();
        return [{
          ...neutral(), moveX: this.touch.moveX, moveY: this.touch.moveY, fire: this.touch.fire,
          previousWeapon: pending.previousWeapon, nextWeapon: pending.nextWeapon,
          weaponSlot: pending.weaponSlot, pause: pending.pause,
        }, neutral()];
      }
      return [neutral(), neutral()];
    }

    const pads = typeof navigator.getGamepads === 'function'
      ? Array.from(navigator.getGamepads()).filter((pad): pad is Gamepad => !!pad && pad.connected)
      : [];
    // Keep a connected controller in its slot even if another controller disconnects.
    for (let i = 0; i < 2; i++) {
      if (this.padIndices[i] !== null && !pads.some(pad => pad.index === this.padIndices[i])) {
        this.padIndices[i] = null;
        this.previousPadButtons[i] = [];
      }
    }
    for (const pad of pads) {
      if (this.padIndices.includes(pad.index)) continue;
      const free = this.padIndices.indexOf(null);
      if (free < 0) break;
      this.padIndices[free] = pad.index;
      this.previousPadButtons[free] = [];
    }

    const result = ([0, 1] as const).map((i): PlayerInput => {
      const pad = pads.find(item => item.index === this.padIndices[i]);
      const buttons = pad?.buttons.map(button => button.pressed || button.value > 0.5) ?? [];
      const was = this.previousPadButtons[i];
      const pressed = (index: number): boolean => !!buttons[index] && !was[index];
      const axis = (index: number): number => {
        const value = pad?.axes[index] ?? 0;
        return Number.isFinite(value) && Math.abs(value) > 0.2 ? Math.max(-1, Math.min(1, value)) : 0;
      };
      const left = i === 0 ? 'KeyA' : 'ArrowLeft';
      const right = i === 0 ? 'KeyD' : 'ArrowRight';
      const up = i === 0 ? 'KeyW' : 'ArrowUp';
      const down = i === 0 ? 'KeyS' : 'ArrowDown';
      let moveX = Number(this.keys.has(right)) - Number(this.keys.has(left)) + axis(0);
      let moveY = Number(this.keys.has(down)) - Number(this.keys.has(up)) + axis(1);
      if (i === 0) {
        moveX += this.touch.moveX;
        moveY += this.touch.moveY;
      }
      const length = Math.hypot(moveX, moveY);
      if (length > 1) { moveX /= length; moveY /= length; }
      let aimX = axis(2), aimY = axis(3);
      const aimLength = Math.hypot(aimX, aimY);
      if (aimLength > 1) { aimX /= aimLength; aimY /= aimLength; }
      const pending = this.pending[i];
      const state: PlayerInput = {
        moveX, moveY, aimX, aimY,
        fire: this.keys.has(i === 0 ? 'Space' : 'ShiftRight') || !!buttons[7] || (i === 0 && this.touch.fire),
        firePressed: pending.firePressed || pressed(7),
        previousWeapon: pending.previousWeapon || pressed(4),
        nextWeapon: pending.nextWeapon || pressed(5),
        weaponSlot: pending.weaponSlot,
        pause: pending.pause || pressed(9),
      };
      this.pending[i] = emptyPending();
      this.previousPadButtons[i] = buttons;
      return state;
    });
    return [result[0], result[1]];
  }

  /** Remove listeners when the game shuts down. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.reset();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('focus', this.onFocus);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }
}
