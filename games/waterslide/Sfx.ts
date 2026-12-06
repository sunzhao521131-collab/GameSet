type SoundName = 'launch' | 'jump' | 'splash' | 'bump' | 'overtake' | 'finish' | 'slide' | 'stream' | 'streamMp3';

/** 音效由 tools/earshot 生成，放在 audio/ 下，构建时会被 Vite 复制成带哈希的资源 */
const urls: Record<SoundName, string> = {
  launch: new URL('./audio/launch.mp3', import.meta.url).href,
  jump: new URL('./audio/jump.mp3', import.meta.url).href,
  splash: new URL('./audio/splash.mp3', import.meta.url).href,
  bump: new URL('./audio/bump.mp3', import.meta.url).href,
  overtake: new URL('./audio/overtake.mp3', import.meta.url).href,
  finish: new URL('./audio/finish.mp3', import.meta.url).href,
  slide: new URL('./audio/slide.mp3', import.meta.url).href,
  stream: new URL('./audio/stream.ogg', import.meta.url).href,
  /** Safari 不支持 Ogg Vorbis，用 mp3 兜底（循环接缝会有一点点间隙） */
  streamMp3: new URL('./audio/stream.mp3', import.meta.url).href,
};

/** 很薄的一层音效封装：一次性的音效直接 new Audio，环境音单独保持一个循环实例 */
export class Sfx {
  private ambient: HTMLAudioElement | null = null;

  play(name: Exclude<SoundName, 'stream'>, volume = 1): void {
    const audio = new Audio(urls[name]);
    audio.volume = clampVolume(volume);
    void audio.play().catch(() => undefined);
  }

  startAmbient(): void {
    if (!this.ambient) {
      const supportsOgg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
      this.ambient = new Audio(supportsOgg ? urls.stream : urls.streamMp3);
      this.ambient.loop = true;
      this.ambient.volume = 0.14;
    }
    void this.ambient.play().catch(() => undefined);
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
