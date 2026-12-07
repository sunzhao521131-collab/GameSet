type SoundName = 'gateGood' | 'gateBad' | 'pickup' | 'crash' | 'evolve' | 'finish' | 'click';

/** 音效由 tools/earshot 生成，成品放在 audio/，构建时 Vite 会把它们复制成带哈希的资源 */
const urls: Record<SoundName | 'engine', { ogg: string; flac: string }> = {
  engine: {
    ogg: new URL('./audio/engine.ogg', import.meta.url).href,
    flac: new URL('./audio/engine.flac', import.meta.url).href,
  },
  gateGood: {
    ogg: new URL('./audio/gate-good.ogg', import.meta.url).href,
    flac: new URL('./audio/gate-good.flac', import.meta.url).href,
  },
  gateBad: {
    ogg: new URL('./audio/gate-bad.ogg', import.meta.url).href,
    flac: new URL('./audio/gate-bad.flac', import.meta.url).href,
  },
  pickup: {
    ogg: new URL('./audio/pickup.ogg', import.meta.url).href,
    flac: new URL('./audio/pickup.flac', import.meta.url).href,
  },
  crash: {
    ogg: new URL('./audio/crash.ogg', import.meta.url).href,
    flac: new URL('./audio/crash.flac', import.meta.url).href,
  },
  evolve: {
    ogg: new URL('./audio/evolve.ogg', import.meta.url).href,
    flac: new URL('./audio/evolve.flac', import.meta.url).href,
  },
  finish: {
    ogg: new URL('./audio/finish.ogg', import.meta.url).href,
    flac: new URL('./audio/finish.flac', import.meta.url).href,
  },
  click: {
    ogg: new URL('./audio/click.ogg', import.meta.url).href,
    flac: new URL('./audio/click.flac', import.meta.url).href,
  },
};

const VOLUME: Record<SoundName, number> = {
  gateGood: 0.5,
  gateBad: 0.45,
  pickup: 0.38,
  crash: 0.6,
  evolve: 0.6,
  finish: 0.7,
  click: 0.28,
};

/**
 * 很薄的一层音效：一次性音效直接 new Audio，引擎声单独一个循环实例。
 * Safari / WebKit 没有 Ogg 时用 FLAC 兜底。
 */
export class Sfx {
  private ambient: HTMLAudioElement | null = null;
  private readonly supportsOgg: boolean;

  constructor() {
    this.supportsOgg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
  }

  play(name: SoundName): void {
    const source = urls[name];
    const audio = new Audio(this.supportsOgg ? source.ogg : source.flac);
    audio.volume = VOLUME[name];
    void audio.play().catch(() => undefined);
  }

  startEngine(): void {
    if (!this.ambient) {
      this.ambient = new Audio(this.supportsOgg ? urls.engine.ogg : urls.engine.flac);
      this.ambient.loop = true;
      this.ambient.volume = 0.11;
    }
    void this.ambient.play().catch(() => undefined);
  }

  /** 速度越快，引擎声越尖（0–1） */
  setEnginePitch(ratio: number): void {
    if (this.ambient) this.ambient.playbackRate = 0.78 + Math.max(0, Math.min(1, ratio)) * 0.5;
  }

  pauseEngine(): void {
    this.ambient?.pause();
  }

  stopEngine(): void {
    if (!this.ambient) return;
    this.ambient.pause();
    this.ambient.currentTime = 0;
  }

  dispose(): void {
    this.stopEngine();
    this.ambient = null;
  }
}
