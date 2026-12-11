/**
 * 音效：由 tools/earshot 按文字描述生成，成品在 audio/ 下（见 audio/sounds.json）。
 * 一次性音效复用同一批 <audio> 元素（每种 1~3 个声部），连点时既不会反复创建元素，
 * 也不会互相打断；三个 slide take 轮换，连击时再升一点播放速率。
 */
export type SoundName = 'slide' | 'blocked' | 'bump' | 'clear' | 'combo' | 'tick' | 'start' | 'fail';

/** 每种音效的声部数：连点时能叠几个。slide 有 3 个 take，正好一个声部一个 */
const VOICES: Record<SoundName, number> = {
  slide: 3,
  blocked: 2,
  bump: 1,
  clear: 1,
  combo: 1,
  tick: 1,
  start: 1,
  fail: 1,
};

/** 同一音效可以有多个 take，按名字轮换，避免同一段采样连播十几次 */
const TAKES: Record<SoundName, readonly string[]> = {
  slide: ['slide_1', 'slide_2', 'slide_3'],
  blocked: ['blocked'],
  bump: ['bump'],
  clear: ['clear'],
  combo: ['combo'],
  tick: ['tick'],
  start: ['start'],
  fail: ['fail'],
};

/** ogg 优先（体积小），Safari 不支持就退回 mp3 */
const FILES: Record<string, { ogg: string; mp3: string }> = {
  slide_1: {
    ogg: new URL('./audio/slide_1.ogg', import.meta.url).href,
    mp3: new URL('./audio/slide_1.mp3', import.meta.url).href,
  },
  slide_2: {
    ogg: new URL('./audio/slide_2.ogg', import.meta.url).href,
    mp3: new URL('./audio/slide_2.mp3', import.meta.url).href,
  },
  slide_3: {
    ogg: new URL('./audio/slide_3.ogg', import.meta.url).href,
    mp3: new URL('./audio/slide_3.mp3', import.meta.url).href,
  },
  blocked: {
    ogg: new URL('./audio/blocked.ogg', import.meta.url).href,
    mp3: new URL('./audio/blocked.mp3', import.meta.url).href,
  },
  bump: {
    ogg: new URL('./audio/bump.ogg', import.meta.url).href,
    mp3: new URL('./audio/bump.mp3', import.meta.url).href,
  },
  clear: {
    ogg: new URL('./audio/clear.ogg', import.meta.url).href,
    mp3: new URL('./audio/clear.mp3', import.meta.url).href,
  },
  combo: {
    ogg: new URL('./audio/combo.ogg', import.meta.url).href,
    mp3: new URL('./audio/combo.mp3', import.meta.url).href,
  },
  tick: {
    ogg: new URL('./audio/tick.ogg', import.meta.url).href,
    mp3: new URL('./audio/tick.mp3', import.meta.url).href,
  },
  start: {
    ogg: new URL('./audio/start.ogg', import.meta.url).href,
    mp3: new URL('./audio/start.mp3', import.meta.url).href,
  },
  fail: {
    ogg: new URL('./audio/fail.ogg', import.meta.url).href,
    mp3: new URL('./audio/fail.mp3', import.meta.url).href,
  },
};

const NAMES = Object.keys(VOICES) as SoundName[];

export class Sfx {
  private readonly ogg: boolean;
  private readonly pool = new Map<SoundName, HTMLAudioElement[]>();
  private readonly cursor = new Map<SoundName, number>();

  constructor() {
    const probe = document.createElement('audio');
    this.ogg = probe.canPlayType('audio/ogg; codecs="vorbis"') !== '';
    // 提前把元素建好，第一次点下去就不用等拉文件
    for (const name of NAMES) this.voices(name);
  }

  /**
   * 在「开始」这类用户手势里调一次：把每个声部静音空跑一遍。
   * iOS 只允许在手势里首次播放，空跑过之后，倒计时、结算这些不在手势里的音效才放得出来。
   * `skip` 里的音效要在这个手势里正常播放，别空跑，否则刚起来就被 pause 掉。
   */
  unlock(skip: readonly SoundName[] = []): void {
    for (const name of NAMES) {
      if (skip.includes(name)) continue;
      for (const audio of this.voices(name)) {
        if (audio.dataset.unlocked === '1') continue;
        audio.dataset.unlocked = '1';
        audio.muted = true;
        void audio
          .play()
          .then(() => {
            // 只要 play() 在手势里成功过，这个元素后续就能程序化播放，立刻收掉
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
          })
          .catch(() => {
            audio.muted = false;
          });
      }
    }
  }

  play(name: SoundName, volume = 1, rate = 1): void {
    const voices = this.voices(name);
    const index = (this.cursor.get(name) ?? 0) % voices.length;
    this.cursor.set(name, index + 1);
    const audio = voices[index];
    audio.muted = false;
    audio.currentTime = 0;
    audio.volume = clamp(volume);
    audio.playbackRate = clamp(rate, 0.5, 2);
    void audio.play().catch(() => undefined);
  }

  dispose(): void {
    for (const voices of this.pool.values()) {
      for (const audio of voices) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    }
    this.pool.clear();
    this.cursor.clear();
  }

  private voices(name: SoundName): HTMLAudioElement[] {
    let list = this.pool.get(name);
    if (list) return list;
    const takes = TAKES[name];
    const count = VOICES[name];
    list = [];
    for (let index = 0; index < count; index++) {
      const audio = new Audio(this.source(takes[index % takes.length]));
      audio.preload = 'auto';
      audio.volume = 0;
      list.push(audio);
    }
    this.pool.set(name, list);
    return list;
  }

  private source(take: string): string {
    const entry = FILES[take];
    return this.ogg ? entry.ogg : entry.mp3;
  }
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}
