type SoundName = 'eatSmall' | 'eatMid' | 'eatBig' | 'levelUp' | 'eatHole' | 'eaten' | 'finish' | 'tick' | 'go';

/**
 * 音效由 tools/earshot 生成，放在 audio/ 下，构建时会被 Vite 复制成带哈希的资源。
 * 一次性音效每种留三个实例轮着用（吞东西时可能连着响）。
 */
const urls: Record<SoundName, string> = {
  eatSmall: new URL('./audio/eat-small.mp3', import.meta.url).href,
  eatMid: new URL('./audio/eat-mid.mp3', import.meta.url).href,
  eatBig: new URL('./audio/eat-big.mp3', import.meta.url).href,
  levelUp: new URL('./audio/level-up.mp3', import.meta.url).href,
  eatHole: new URL('./audio/eat-hole.mp3', import.meta.url).href,
  eaten: new URL('./audio/eaten.mp3', import.meta.url).href,
  finish: new URL('./audio/finish.mp3', import.meta.url).href,
  tick: new URL('./audio/tick.mp3', import.meta.url).href,
  go: new URL('./audio/go.mp3', import.meta.url).href,
};

const AMBIENT_OGG = new URL('./audio/ambient.ogg', import.meta.url).href;
/**
 * Safari 不支持 Ogg Vorbis，用 m4a 兜底。
 * 循环音不能用 mp3（接缝会停一下），所以兜底用的是 AAC；它比 Earshot 默认给的 flac 小十几倍。
 */
const AMBIENT_M4A = new URL('./audio/ambient.m4a', import.meta.url).href;

const VOICES = 3;

interface VoicePool {
  readonly voices: HTMLAudioElement[];
  next: number;
}

export class Sfx {
  private readonly pools = new Map<SoundName, VoicePool>();
  private ambient: HTMLAudioElement | null = null;
  private ambientWanted = false;

  play(name: SoundName, volume = 1): void {
    let pool = this.pools.get(name);
    if (!pool) {
      pool = { voices: [], next: 0 };
      this.pools.set(name, pool);
    }
    let audio = pool.voices[pool.next];
    if (!audio) {
      audio = new Audio(urls[name]);
      audio.preload = 'auto';
      pool.voices.push(audio);
    }
    pool.next = (pool.next + 1) % VOICES;
    audio.volume = Math.min(1, Math.max(0, volume));
    // 同一个实例接着放时从头放
    try {
      audio.currentTime = 0;
    } catch {
      // 还没加载完时快进会失败，无所谓
    }
    void audio.play().catch(() => undefined);
  }

  /** 城市环境音：第一次调用时才建实例，之后恢复播放 */
  startAmbient(): void {
    if (!this.ambient) {
      const supportsOgg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
      this.ambient = new Audio(supportsOgg ? AMBIENT_OGG : AMBIENT_M4A);
      this.ambient.loop = true;
      this.ambient.volume = 0.16;
    }
    this.ambientWanted = true;
    void this.ambient.play().catch(() => undefined);
  }

  pauseAmbient(): void {
    this.ambient?.pause();
  }

  resumeAmbient(): void {
    if (this.ambientWanted) void this.ambient?.play().catch(() => undefined);
  }

  stopAmbient(): void {
    this.ambientWanted = false;
    if (!this.ambient) return;
    this.ambient.pause();
    try {
      this.ambient.currentTime = 0;
    } catch {
      // 忽略
    }
  }

  dispose(): void {
    this.stopAmbient();
    this.ambient = null;
    for (const pool of this.pools.values()) {
      for (const audio of pool.voices) audio.src = '';
    }
    this.pools.clear();
  }
}
