/**
 * 音效：全部由仓库里的脚本合成（16kHz / 16-bit 单声道 WAV），成品在 audio/ 下。
 * 首次用户手势（unlock）时创建 / 恢复 AudioContext 并异步解码全部音效为 AudioBuffer，
 * 之后用 AudioBufferSourceNode 播放（不阻塞手势主线程）；WebAudio 不可用 / 尚未解码 / 上下文未运行时
 * 静默降级回 HTMLAudio 池，并在手势内 unlock 兜底，保证 iOS 首次进入也能出声。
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

interface ActiveVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export class Sfx {
  private enabled = true;
  private readonly pool = new Map<SoundName, HTMLAudioElement>();
  private ctx: AudioContext | null = null;
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  private readonly activeVoices = new Set<ActiveVoice>();
  private loading = false;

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
      this.stopVoices();
      for (const audio of this.pool.values()) {
        try {
          audio.pause();
        } catch {
          // 忽略
        }
      }
    }
  }

  /** 在「开始」这类用户手势里调用：创建 / 恢复 AudioContext，异步解码全部音效，并解锁 HTMLAudio 兜底 */
  unlock(skip: readonly SoundName[] = []): void {
    const ctx = this.ensureContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          const p = ctx.resume();
          if (p && typeof p.then === 'function') void p.catch(() => undefined);
        }
      } catch {
        // 忽略
      }
      this.loadBuffers(ctx);
    }
    // HTMLAudio 兜底：把不在 skip 里的音效静音空跑一次，保证 WebAudio 不可用时 iOS 仍可程序化播放
    for (const name of NAMES) {
      if (skip.includes(name)) continue;
      const audio = this.pool.get(name);
      if (!audio || audio.dataset.unlocked === '1') continue;
      audio.dataset.unlocked = '1';
      audio.muted = true;
      try {
        void audio
          .play()
          .then(() => {
            try {
              audio.pause();
              audio.currentTime = 0;
            } catch {
              // 忽略
            }
            audio.muted = false;
          })
          .catch(() => {
            audio.muted = false;
          });
      } catch {
        audio.muted = false;
      }
    }
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const buffer = this.buffers.get(name);
    if (ctx && buffer && ctx.state === 'running') {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = this.enabled ? VOLUMES[name] : 0;
        src.connect(gain);
        gain.connect(ctx.destination);
        const voice: ActiveVoice = { src, gain };
        this.activeVoices.add(voice);
        src.onended = () => {
          this.activeVoices.delete(voice);
          try {
            src.disconnect();
          } catch {
            // 忽略
          }
          try {
            gain.disconnect();
          } catch {
            // 忽略
          }
        };
        src.start(0);
        return;
      } catch {
        // 播放失败：降级到 HTMLAudio
      }
    }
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
    this.stopVoices();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) {
      try {
        const p = ctx.close();
        if (p && typeof p.then === 'function') void p.catch(() => undefined);
      } catch {
        // 忽略
      }
    }
    this.buffers.clear();
    this.loading = false;
    for (const audio of this.pool.values()) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // 忽略
      }
    }
    this.pool.clear();
  }

  /** 首次手势内创建 AudioContext（兼容 webkitAudioContext）；不可用时返回 null 走 HTMLAudio 兜底 */
  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      if (typeof window === 'undefined') return null;
      const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
      const Ctor: typeof AudioContext | undefined = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** 异步预取并解码全部 7 个 wav；失败 / 不支持时静默保留 HTMLAudio 兜底 */
  private loadBuffers(ctx: AudioContext): void {
    if (this.loading || this.buffers.size >= NAMES.length) return;
    if (typeof fetch !== 'function') return;
    this.loading = true;
    const tasks = NAMES.map(async (name) => {
      try {
        const res = await fetch(FILES[name]);
        if (!res.ok) return;
        const data = await res.arrayBuffer();
        const buffer = await this.decode(ctx, data);
        if (this.ctx !== ctx) return;
        this.buffers.set(name, buffer);
      } catch {
        // 静默降级到 HTMLAudio
      }
    });
    void Promise.all(tasks).then(
      () => {
        this.loading = false;
      },
      () => {
        this.loading = false;
      },
    );
  }

  private decode(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise<AudioBuffer>((resolve, reject) => {
      const fail = (): void => reject(new Error('decode failed'));
      try {
        const ret: Promise<AudioBuffer> | undefined = ctx.decodeAudioData(
          data,
          (buffer) => resolve(buffer),
          fail,
        );
        if (ret && typeof ret.then === 'function') {
          ret.then(
            (buffer) => resolve(buffer),
            fail,
          );
        }
      } catch {
        fail();
      }
    });
  }

  private stopVoices(): void {
    for (const voice of Array.from(this.activeVoices)) {
      try {
        voice.src.onended = null;
      } catch {
        // 忽略
      }
      try {
        voice.src.stop();
      } catch {
        // 忽略
      }
      try {
        voice.src.disconnect();
      } catch {
        // 忽略
      }
      try {
        voice.gain.disconnect();
      } catch {
        // 忽略
      }
    }
    this.activeVoices.clear();
  }
}
