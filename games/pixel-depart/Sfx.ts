/**
 * 音频封装：首次用户手势后解锁；一次性 SFX 用 ogg（不支持时兜底 mp3）；
 * 循环音 loop=true 用 ogg 主源、flac 兜底（不用 mp3，避免接缝停顿）。
 * 资源路径全部相对 import.meta.url，适配 GitHub Pages 子路径。
 */

export type SfxName =
  | 'ui_tap' | 'ui_back' | 'tutorial_pop' | 'car_select' | 'car_invalid' | 'car_enter'
  | 'tile_wake' | 'step_soft' | 'board_tick' | 'segment_switch' | 'car_full' | 'car_exit'
  | 'slot_restore' | 'undo' | 'clear_sweep' | 'refresh_shuffle' | 'bonus_unlock'
  | 'speed_toggle' | 'coin' | 'gallery_unlock' | 'upgrade' | 'star' | 'win_jingle' | 'fail_soft';

export type BgmName = 'bgm_meta' | 'bgm_play';
export type SceneBgm = BgmName | 'none';

const SFX_OGG: Record<SfxName, string> = {
  ui_tap: new URL('./audio/ui_tap.ogg', import.meta.url).href,
  ui_back: new URL('./audio/ui_back.ogg', import.meta.url).href,
  tutorial_pop: new URL('./audio/tutorial_pop.ogg', import.meta.url).href,
  car_select: new URL('./audio/car_select.ogg', import.meta.url).href,
  car_invalid: new URL('./audio/car_invalid.ogg', import.meta.url).href,
  car_enter: new URL('./audio/car_enter.ogg', import.meta.url).href,
  tile_wake: new URL('./audio/tile_wake.ogg', import.meta.url).href,
  step_soft: new URL('./audio/step_soft.ogg', import.meta.url).href,
  board_tick: new URL('./audio/board_tick.ogg', import.meta.url).href,
  segment_switch: new URL('./audio/segment_switch.ogg', import.meta.url).href,
  car_full: new URL('./audio/car_full.ogg', import.meta.url).href,
  car_exit: new URL('./audio/car_exit.ogg', import.meta.url).href,
  slot_restore: new URL('./audio/slot_restore.ogg', import.meta.url).href,
  undo: new URL('./audio/undo.ogg', import.meta.url).href,
  clear_sweep: new URL('./audio/clear_sweep.ogg', import.meta.url).href,
  refresh_shuffle: new URL('./audio/refresh_shuffle.ogg', import.meta.url).href,
  bonus_unlock: new URL('./audio/bonus_unlock.ogg', import.meta.url).href,
  speed_toggle: new URL('./audio/speed_toggle.ogg', import.meta.url).href,
  coin: new URL('./audio/coin.ogg', import.meta.url).href,
  gallery_unlock: new URL('./audio/gallery_unlock.ogg', import.meta.url).href,
  upgrade: new URL('./audio/upgrade.ogg', import.meta.url).href,
  star: new URL('./audio/star.ogg', import.meta.url).href,
  win_jingle: new URL('./audio/win_jingle.ogg', import.meta.url).href,
  fail_soft: new URL('./audio/fail_soft.ogg', import.meta.url).href,
};

const SFX_MP3: Record<SfxName, string> = {
  ui_tap: new URL('./audio/ui_tap.mp3', import.meta.url).href,
  ui_back: new URL('./audio/ui_back.mp3', import.meta.url).href,
  tutorial_pop: new URL('./audio/tutorial_pop.mp3', import.meta.url).href,
  car_select: new URL('./audio/car_select.mp3', import.meta.url).href,
  car_invalid: new URL('./audio/car_invalid.mp3', import.meta.url).href,
  car_enter: new URL('./audio/car_enter.mp3', import.meta.url).href,
  tile_wake: new URL('./audio/tile_wake.mp3', import.meta.url).href,
  step_soft: new URL('./audio/step_soft.mp3', import.meta.url).href,
  board_tick: new URL('./audio/board_tick.mp3', import.meta.url).href,
  segment_switch: new URL('./audio/segment_switch.mp3', import.meta.url).href,
  car_full: new URL('./audio/car_full.mp3', import.meta.url).href,
  car_exit: new URL('./audio/car_exit.mp3', import.meta.url).href,
  slot_restore: new URL('./audio/slot_restore.mp3', import.meta.url).href,
  undo: new URL('./audio/undo.mp3', import.meta.url).href,
  clear_sweep: new URL('./audio/clear_sweep.mp3', import.meta.url).href,
  refresh_shuffle: new URL('./audio/refresh_shuffle.mp3', import.meta.url).href,
  bonus_unlock: new URL('./audio/bonus_unlock.mp3', import.meta.url).href,
  speed_toggle: new URL('./audio/speed_toggle.mp3', import.meta.url).href,
  coin: new URL('./audio/coin.mp3', import.meta.url).href,
  gallery_unlock: new URL('./audio/gallery_unlock.mp3', import.meta.url).href,
  upgrade: new URL('./audio/upgrade.mp3', import.meta.url).href,
  star: new URL('./audio/star.mp3', import.meta.url).href,
  win_jingle: new URL('./audio/win_jingle.mp3', import.meta.url).href,
  fail_soft: new URL('./audio/fail_soft.mp3', import.meta.url).href,
};

const BGM_OGG: Record<BgmName, string> = {
  bgm_meta: new URL('./audio/bgm_meta.ogg', import.meta.url).href,
  bgm_play: new URL('./audio/bgm_play.ogg', import.meta.url).href,
};

const BGM_FLAC: Record<BgmName, string> = {
  bgm_meta: new URL('./audio/bgm_meta.flac', import.meta.url).href,
  bgm_play: new URL('./audio/bgm_play.flac', import.meta.url).href,
};

const VOLUME: Record<SfxName, number> = {
  ui_tap: 0.45, ui_back: 0.45, tutorial_pop: 0.5, car_select: 0.5, car_invalid: 0.5, car_enter: 0.55,
  tile_wake: 0.35, step_soft: 0.22, board_tick: 0.38, segment_switch: 0.5, car_full: 0.7, car_exit: 0.45,
  slot_restore: 0.35, undo: 0.5, clear_sweep: 0.6, refresh_shuffle: 0.55, bonus_unlock: 0.65,
  speed_toggle: 0.45, coin: 0.5, gallery_unlock: 0.6, upgrade: 0.65, star: 0.55, win_jingle: 0.7, fail_soft: 0.55,
};

const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  board_tick: 125,
  step_soft: 140,
  tile_wake: 60,
  coin: 100,
  star: 90,
  ui_tap: 30,
  car_select: 50,
};

const BGM_VOLUME = 0.34;

export class Sfx {
  private unlocked = false;
  private sfxOn = true;
  private bgmOn = true;
  private suspended = false;
  private oggOk = true;
  private mp3Ok = true;
  private loopOggOk = true;
  private loopFlacOk = true;
  private readonly pool = new Map<SfxName, HTMLAudioElement>();
  private readonly lastPlay = new Map<SfxName, number>();
  private readonly loops = new Map<BgmName, HTMLAudioElement>();
  private desired: SceneBgm = 'none';
  private current: BgmName | null = null;
  private audioFailed = false;

  constructor() {
    try {
      const probe = new Audio();
      const ogg = probe.canPlayType('audio/ogg; codecs="vorbis"');
      const mp3 = probe.canPlayType('audio/mpeg');
      const flac = probe.canPlayType('audio/flac') || probe.canPlayType('audio/x-flac');
      this.oggOk = ogg !== '';
      this.mp3Ok = mp3 !== '';
      this.loopOggOk = this.oggOk;
      this.loopFlacOk = flac !== '';
    } catch {
      this.audioFailed = true;
    }
    if (!this.oggOk && !this.mp3Ok) this.audioFailed = true;
  }

  /** 首次 pointerdown / keydown 调用：创建并解锁音频实例 */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.audioFailed) return;
    // 预热 SFX 实例
    for (const name of Object.keys(SFX_OGG) as SfxName[]) {
      if (!this.sfxOn) break;
      const el = new Audio(this.sfxUrl(name));
      el.preload = 'auto';
      el.volume = VOLUME[name];
      this.pool.set(name, el);
    }
    if (this.loopOggOk || this.loopFlacOk) {
      for (const name of ['bgm_meta', 'bgm_play'] as BgmName[]) {
        const el = new Audio(this.bgmUrl(name));
        el.preload = 'auto';
        el.loop = true;
        el.volume = BGM_VOLUME;
        this.loops.set(name, el);
      }
    }
    this.syncBgm();
  }

  private sfxUrl(name: SfxName): string {
    return this.oggOk ? SFX_OGG[name] : SFX_MP3[name];
  }

  private bgmUrl(name: BgmName): string {
    return this.loopOggOk ? BGM_OGG[name] : BGM_FLAC[name];
  }

  setSfxEnabled(on: boolean): void {
    this.sfxOn = on;
    if (!on) {
      for (const el of this.pool.values()) {
        try {
          el.pause();
        } catch {
          // 忽略
        }
      }
    }
  }

  setBgmEnabled(on: boolean): void {
    this.bgmOn = on;
    this.syncBgm();
  }

  setScene(bgm: SceneBgm): void {
    this.desired = bgm;
    this.syncBgm();
  }

  suspend(): void {
    this.suspended = true;
    this.syncBgm();
  }

  resume(): void {
    this.suspended = false;
    this.syncBgm();
  }

  private syncBgm(): void {
    if (this.audioFailed) return;
    const want: BgmName | null = this.unlocked && this.bgmOn && !this.suspended && this.desired !== 'none' ? this.desired : null;
    if (this.current && this.current !== want) {
      const el = this.loops.get(this.current);
      if (el) {
        try {
          el.pause();
        } catch {
          // 忽略
        }
      }
      this.current = null;
    }
    if (!want) return;
    if (!this.loopOggOk && !this.loopFlacOk) return;
    const el = this.loops.get(want);
    if (!el) return;
    if (this.current !== want) {
      this.current = want;
      try {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
      } catch {
        // 忽略播放失败
      }
    } else if (el.paused) {
      try {
        void el.play().catch(() => undefined);
      } catch {
        // 忽略
      }
    }
  }

  /** 播放一次性音效；rate 只用于 star 的三颗升调（1 / 1.12 / 1.26） */
  play(name: SfxName, rate = 1): void {
    if (!this.unlocked || !this.sfxOn || this.audioFailed) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGap = THROTTLE_MS[name] ?? 30;
    if (now - (this.lastPlay.get(name) ?? -1e9) < minGap) return;
    this.lastPlay.set(name, now);
    let el = this.pool.get(name);
    if (!el) {
      el = new Audio(this.sfxUrl(name));
      el.preload = 'auto';
      this.pool.set(name, el);
    }
    try {
      el.pause();
      el.currentTime = 0;
      el.volume = VOLUME[name];
      el.playbackRate = rate;
      void el.play().catch(() => undefined);
    } catch {
      // 忽略播放失败
    }
  }

  dispose(): void {
    for (const el of this.pool.values()) {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // 忽略
      }
    }
    this.pool.clear();
    for (const el of this.loops.values()) {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // 忽略
      }
    }
    this.loops.clear();
    this.current = null;
    this.unlocked = false;
  }
}
