/**
 * 音效由 tools/earshot 生成（清单在 audio/sounds.json），放在 audio/ 下，构建时会被 Vite 打进 dist/assets。
 * 一次性音效直接 new Audio 播；循环的（环境音乐、熔岩的隆隆声）各保持一个实例。
 */
type OneShot =
  | 'eat-1'
  | 'eat-2'
  | 'eat-3'
  | 'merge'
  | 'power-up'
  | 'kill'
  | 'cut'
  | 'death'
  | 'win'
  | 'sprint'
  | 'burn'
  | 'chest'
  | 'magnet'
  | 'unlock';

type Loop = 'ambient' | 'lava';

const urls: Record<OneShot, string> = {
  'eat-1': new URL('./audio/eat_1.mp3', import.meta.url).href,
  'eat-2': new URL('./audio/eat_2.mp3', import.meta.url).href,
  'eat-3': new URL('./audio/eat_3.mp3', import.meta.url).href,
  merge: new URL('./audio/merge.mp3', import.meta.url).href,
  'power-up': new URL('./audio/power-up.mp3', import.meta.url).href,
  kill: new URL('./audio/kill.mp3', import.meta.url).href,
  cut: new URL('./audio/cut.mp3', import.meta.url).href,
  death: new URL('./audio/death.mp3', import.meta.url).href,
  win: new URL('./audio/win.mp3', import.meta.url).href,
  sprint: new URL('./audio/sprint.mp3', import.meta.url).href,
  burn: new URL('./audio/burn.mp3', import.meta.url).href,
  chest: new URL('./audio/chest.mp3', import.meta.url).href,
  magnet: new URL('./audio/magnet.mp3', import.meta.url).href,
  unlock: new URL('./audio/unlock.mp3', import.meta.url).href,
};

/** 循环音文件：ogg 给支持的浏览器，flac 给 Safari / WebKit 兜底。两个都放不了就不放 */
function loopUrl(name: Loop): string | null {
  const probe = new Audio();
  if (probe.canPlayType('audio/ogg; codecs="vorbis"') !== '') return new URL(`./audio/${name}.ogg`, import.meta.url).href;
  if (probe.canPlayType('audio/flac') !== '' || probe.canPlayType('audio/x-flac') !== '') {
    return new URL(`./audio/${name}.flac`, import.meta.url).href;
  }
  return null;
}

/** 很薄的一层音效封装：一次性的音效直接 new Audio，循环音各保持一个实例 */
export class Sfx {
  private readonly loops = new Map<Loop, HTMLAudioElement>();
  /** 正在响的冲刺声：暂停、结束时要有办法让它停下 */
  private sprintAudio: HTMLAudioElement | null = null;
  /** 冲刺声淡出用的计时器，0 表示没在淡 */
  private sprintFade = 0;
  private eatTake = 0;

  play(name: OneShot, volume = 1): void {
    const audio = new Audio(urls[name]);
    audio.volume = clampVolume(volume);
    void audio.play().catch(() => undefined);
  }

  /** 吃方块：三个 take 轮着放，听不腻 */
  playEat(): void {
    this.eatTake = (this.eatTake + 1) % 3;
    this.play(`eat-${this.eatTake + 1}` as OneShot, 0.7);
  }

  /** 开始冲刺：一声 3 秒的风声，正好是体力能撑的时间 */
  playSprint(volume: number): void {
    this.stopSprint();
    const audio = new Audio(urls.sprint);
    audio.volume = clampVolume(volume);
    this.sprintAudio = audio;
    void audio.play().catch(() => undefined);
  }

  /** 冲刺声停下。fadeSeconds 大于 0 时先淡出（松开冲刺键时用，免得声音被硬切） */
  stopSprint(fadeSeconds = 0): void {
    const audio = this.sprintAudio;
    if (!audio) return;
    this.sprintAudio = null;
    window.clearInterval(this.sprintFade);
    if (fadeSeconds <= 0) {
      audio.pause();
      return;
    }
    const step = audio.volume / 6;
    this.sprintFade = window.setInterval(() => {
      audio.volume = Math.max(0, audio.volume - step);
      if (audio.volume > 0) return;
      window.clearInterval(this.sprintFade);
      audio.pause();
    }, (fadeSeconds / 6) * 1000);
  }

  startLoop(name: Loop, volume: number): void {
    let audio = this.loops.get(name);
    if (!audio) {
      const url = loopUrl(name);
      if (!url) return;
      audio = new Audio(url);
      audio.loop = true;
      this.loops.set(name, audio);
    }
    audio.volume = clampVolume(volume);
    void audio.play().catch(() => undefined);
  }

  stopLoop(name: Loop): void {
    const audio = this.loops.get(name);
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
  }

  stopAllLoops(): void {
    for (const name of this.loops.keys()) this.stopLoop(name);
  }

  /** 暂停时调用：循环音和冲刺声都停，回来以后该响的会重新开始 */
  pauseAll(): void {
    this.stopAllLoops();
    this.stopSprint();
  }

  dispose(): void {
    for (const audio of this.loops.values()) {
      audio.pause();
      audio.src = '';
    }
    this.loops.clear();
    window.clearInterval(this.sprintFade);
    if (this.sprintAudio) {
      this.sprintAudio.pause();
      this.sprintAudio.src = '';
      this.sprintAudio = null;
    }
  }
}

function clampVolume(volume: number): number {
  return Math.min(1, Math.max(0, volume));
}
