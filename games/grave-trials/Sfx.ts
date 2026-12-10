/** 音效名由 tools/earshot 一次生成（见 audio/sounds.json），成品已提交，运行时不依赖 Earshot */
export type SfxName =
  | 'swing'
  | 'hit'
  | 'shot'
  | 'arrowHit'
  | 'hurt'
  | 'skill'
  | 'enemyCast'
  | 'slam'
  | 'bossRoar'
  | 'nest'
  | 'gatherWood'
  | 'gatherStone'
  | 'levelUp'
  | 'victory'
  | 'defeat';

/**
 * 每个音效一到三个 take，重复播放时轮流用，不会每次都是同一个采样。
 * 路径必须写成静态字面量，Vite 才会把它们复制成带哈希的构建产物。
 */
const takes: Record<SfxName, readonly string[]> = {
  swing: [
    new URL('./audio/swing_1.mp3', import.meta.url).href,
    new URL('./audio/swing_2.mp3', import.meta.url).href,
    new URL('./audio/swing_3.mp3', import.meta.url).href,
  ],
  hit: [
    new URL('./audio/hit_1.mp3', import.meta.url).href,
    new URL('./audio/hit_2.mp3', import.meta.url).href,
    new URL('./audio/hit_3.mp3', import.meta.url).href,
  ],
  shot: [new URL('./audio/shot_1.mp3', import.meta.url).href, new URL('./audio/shot_2.mp3', import.meta.url).href],
  arrowHit: [
    new URL('./audio/arrow_hit_1.mp3', import.meta.url).href,
    new URL('./audio/arrow_hit_2.mp3', import.meta.url).href,
  ],
  hurt: [new URL('./audio/hurt_1.mp3', import.meta.url).href, new URL('./audio/hurt_2.mp3', import.meta.url).href],
  skill: [new URL('./audio/skill.mp3', import.meta.url).href],
  enemyCast: [
    new URL('./audio/enemy_cast_1.mp3', import.meta.url).href,
    new URL('./audio/enemy_cast_2.mp3', import.meta.url).href,
  ],
  slam: [new URL('./audio/slam.mp3', import.meta.url).href],
  bossRoar: [new URL('./audio/boss_roar.mp3', import.meta.url).href],
  nest: [new URL('./audio/nest.mp3', import.meta.url).href],
  gatherWood: [
    new URL('./audio/gather_wood_1.mp3', import.meta.url).href,
    new URL('./audio/gather_wood_2.mp3', import.meta.url).href,
  ],
  gatherStone: [
    new URL('./audio/gather_stone_1.mp3', import.meta.url).href,
    new URL('./audio/gather_stone_2.mp3', import.meta.url).href,
  ],
  levelUp: [new URL('./audio/level_up.mp3', import.meta.url).href],
  victory: [new URL('./audio/victory.mp3', import.meta.url).href],
  defeat: [new URL('./audio/defeat.mp3', import.meta.url).href],
};

/** 循环环境音：20 秒无缝风声。只用 ogg，mp3 循环接缝会停顿 */
const ambientUrl = new URL('./audio/ambient.ogg', import.meta.url).href;

/**
 * 两个音之间最短的间隔（秒）。同一帧里四个人同时命中时，
 * 没有这个限制就会叠出一片糊掉的噪音。
 */
const minGap: Partial<Record<SfxName, number>> = {
  swing: 0.05,
  hit: 0.06,
  shot: 0.06,
  arrowHit: 0.05,
  hurt: 0.16,
  enemyCast: 0.3,
  slam: 0.2,
  gatherWood: 0.18,
  gatherStone: 0.18,
};

/**
 * 音效层。一次性的音效走「发声位池」：每个 take 一个 Audio 元素，
 * 空闲才拿来播，全都在响就丢掉这一次——这样既不会切断长尾，也不会无限叠音。
 */
export class Sfx {
  private readonly pools = new Map<SfxName, HTMLAudioElement[]>();
  private readonly lastAt = new Map<SfxName, number>();
  private ambient: HTMLAudioElement | null = null;
  private ambientWanted = false;
  private muted = false;

  constructor(private readonly onChange?: (muted: boolean) => void) {}

  get isMuted(): boolean {
    return this.muted;
  }

  /** 预加载全部音频。要在用户手势之后调用（浏览器不允许提前播放，但允许提前下载） */
  warm(): void {
    for (const name of Object.keys(takes) as SfxName[]) this.pool(name);
  }

  setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.ambient?.pause();
    } else if (this.ambientWanted) {
      void this.ambient?.play().catch(() => undefined);
    }
    this.onChange?.(muted);
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  play(name: SfxName, volume = 1): void {
    if (this.muted) return;
    const now = performance.now();
    if (now - (this.lastAt.get(name) ?? -Infinity) < (minGap[name] ?? 0.07) * 1000) return;

    const pool = this.pool(name);
    // 找一个当前没有在响的 take；都在响说明已经够热闹了，这一次直接丢掉
    const idle = pool.find((audio) => audio.paused || audio.ended);
    if (!idle) return;
    this.lastAt.set(name, now);

    idle.volume = clamp01(volume);
    idle.currentTime = 0;
    void idle.play().catch(() => undefined);
  }

  /** 循环环境音：用户手势之后启动，暂停/恢复跟着外壳走 */
  startAmbient(volume = 0.5): void {
    if (!this.ambient) {
      this.ambient = new Audio(ambientUrl);
      this.ambient.loop = true;
      // Safari 17.4 以前不支持 Ogg Vorbis：不支持就只是没有环境音，一次性音效照常
      if (this.ambient.canPlayType('audio/ogg; codecs="vorbis"') === '') {
        this.ambient = null;
        return;
      }
    }
    this.ambient.volume = clamp01(volume);
    this.ambientWanted = true;
    if (!this.muted) void this.ambient.play().catch(() => undefined);
  }

  pauseAmbient(): void {
    this.ambient?.pause();
  }

  resumeAmbient(): void {
    this.ambientWanted = true;
    if (!this.muted) void this.ambient?.play().catch(() => undefined);
  }

  stopAmbient(): void {
    this.ambientWanted = false;
    if (!this.ambient) return;
    this.ambient.pause();
    this.ambient.currentTime = 0;
  }

  dispose(): void {
    this.stopAmbient();
    this.ambient = null;
    for (const pool of this.pools.values()) {
      for (const audio of pool) {
        audio.pause();
        audio.removeAttribute('src');
      }
    }
    this.pools.clear();
    this.lastAt.clear();
  }

  private pool(name: SfxName): HTMLAudioElement[] {
    const existing = this.pools.get(name);
    if (existing) return existing;
    const urls = takes[name];
    const created = urls.map((url) => {
      const audio = new Audio(url);
      audio.preload = 'auto';
      return audio;
    });
    this.pools.set(name, created);
    return created;
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
