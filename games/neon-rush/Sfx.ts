type SoundName = 'countdown' | 'boost' | 'hit' | 'pickup' | 'shield' | 'overtake' | 'finish';

/** 音效由 tools/earshot 生成，放在 audio/ 下，构建时会被 Vite 复制成带哈希的资源 */
const urls: Record<SoundName | 'engine' | 'engineFlac', string> = {
  countdown: new URL('./audio/countdown.mp3', import.meta.url).href,
  boost: new URL('./audio/boost.mp3', import.meta.url).href,
  hit: new URL('./audio/hit.mp3', import.meta.url).href,
  pickup: new URL('./audio/pickup.mp3', import.meta.url).href,
  shield: new URL('./audio/shield.mp3', import.meta.url).href,
  overtake: new URL('./audio/overtake.mp3', import.meta.url).href,
  finish: new URL('./audio/finish.mp3', import.meta.url).href,
  engine: new URL('./audio/engine.ogg', import.meta.url).href,
  /** Safari 不支持 Ogg Vorbis，用 FLAC 兜底；循环接缝比 mp3 干净 */
  engineFlac: new URL('./audio/engine.flac', import.meta.url).href,
};

/** 很薄的一层音效封装：一次性的音效直接 new Audio，引擎声单独保持一个循环实例 */
export class Sfx {
  private ambient: HTMLAudioElement | null = null;

  play(name: SoundName, volume = 1): void {
    const audio = new Audio(urls[name]);
    audio.volume = clampVolume(volume);
    void audio.play().catch(() => undefined);
  }

  startAmbient(): void {
    if (!this.ambient) {
      const supportsOgg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
      this.ambient = new Audio(supportsOgg ? urls.engine : urls.engineFlac);
      this.ambient.loop = true;
      this.ambient.volume = 0.12;
    }
    void this.ambient.play().catch(() => undefined);
  }

  /** 速度越快，引擎声越尖一点（0 到 1） */
  setEnginePitch(ratio: number): void {
    if (this.ambient) this.ambient.playbackRate = 0.8 + clampVolume(ratio) * 0.55;
  }

  pauseAmbient(): void {
    this.ambient?.pause();
  }

  stopAmbient(): void {
    if (!this.ambient) return;
    this.ambient.pause();
    this.ambient.currentTime = 0;
  }

  dispose(): void {
    this.stopAmbient();
    this.ambient = null;
  }
}

function clampVolume(volume: number): number {
  return Math.min(1, Math.max(0, volume));
}
