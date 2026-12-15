/**
 * 音效：全部由仓库里的脚本合成（16kHz / 16-bit 单声道 WAV），成品在 audio/ 下。
 * 每种音效复用同一个 <audio> 元素；在「开始」这类用户手势里 unlock() 空跑一遍，
 * 之后不在手势里的音效（脱落、主环解开、过关）也能在 iOS 上正常播放。
 */
export type SoundName = 'rotate' | 'unlock' | 'hammer' | 'chime' | 'win' | 'tap' | 'error';

const FILES: Record<SoundName, string> = {
  rotate: new URL('./audio/rotate.wav', import.meta.url).href,
  unlock: new URL('./audio/unlock.wav', import.meta.url).href,
  hammer: new URL('./audio/hammer.wav', import.meta.url).href,
  chime: new URL('./audio/chime.wav', import.meta.url).href,
  win: new URL('./audio/win.wav', import.meta.url).href,
  tap: new URL('./audio/tap.wav', import.meta.url).href,
  error: new URL('./audio/error.wav', import.meta.url).href,
};

const VOLUMES: Record<SoundName, number> = {
  rotate: 0.55,
  unlock: 0.7,
  hammer: 0.8,
  chime: 0.75,
  win: 0.8,
  tap: 0.55,
  error: 0.6,
};

const NAMES = Object.keys(FILES) as SoundName[];

export class Sfx {
  private enabled = true;
  private readonly pool = new Map<SoundName, HTMLAudioElement>();

  constructor() {
    for (const name of NAMES) {
      const audio = new Audio(FILES[name]);
      audio.preload = 'auto';
      audio.volume = VOLUMES[name];
      this.pool.set(name, audio);
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      for (const audio of this.pool.values()) {
        try {
          audio.pause();
        } catch {
          // 忽略
        }
      }
    }
  }

  /** 在「开始」这类用户手势里调用：把不在 skip 里的音效静音空跑一次，解锁后续程序化播放 */
  unlock(skip: readonly SoundName[] = []): void {
    for (const name of NAMES) {
      if (skip.includes(name)) continue;
      const audio = this.pool.get(name);
      if (!audio || audio.dataset.unlocked === '1') continue;
      audio.dataset.unlocked = '1';
      audio.muted = true;
      void audio
        .play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        })
        .catch(() => {
          audio.muted = false;
        });
    }
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    const audio = this.pool.get(name);
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      audio.volume = VOLUMES[name];
      void audio.play().catch(() => undefined);
    } catch {
      // 忽略播放失败（自动播放策略、解码失败等），不影响游戏
    }
  }

  dispose(): void {
    for (const audio of this.pool.values()) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    this.pool.clear();
  }
}
