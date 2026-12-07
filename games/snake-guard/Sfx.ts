/**
 * 音效。全部用 Web Audio 现场合成，不带音频文件。
 *
 * 开火一秒钟有十几次，用真实的短音比每次 new Audio() 轻，也不会排起队来；
 * 不另外带文件，整个游戏的下载量也就只有模型。
 * 浏览器要等用户点过页面才让出声，所以第一次开始游戏时先调一次 unlock()。
 */

export type SfxName =
  | 'shot'
  | 'hit'
  | 'break'
  | 'box'
  | 'crate'
  | 'pickup'
  | 'heal'
  | 'skill'
  | 'shock'
  | 'bite'
  | 'arrive'
  | 'clear'
  | 'over'
  | 'stage';

/** 连着响的声音最短隔多久（毫秒），再密就只挑一部分播 */
const MIN_GAP: Partial<Record<SfxName, number>> = { shot: 70, hit: 60, pickup: 45, break: 50 };

export class Sfx {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private readonly lastPlayed = new Map<SfxName, number>();
  private muted = false;
  /** 连着捡了几颗水晶，音调一路升高 */
  private combo = 0;
  private comboTimer: number | null = null;

  /** 用户点过页面以后调用：这时候浏览器才允许出声 */
  unlock(): void {
    try {
      if (!this.context || !this.master) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.context.destination);
      }
      void this.context.resume();
    } catch {
      // 不支持 Web Audio 的环境里安静地玩
      this.context = null;
      this.master = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  /** 游戏暂停的时候把声音也停掉 */
  suspend(): void {
    void this.context?.suspend();
  }

  resume(): void {
    if (this.context) void this.context.resume();
  }

  play(name: SfxName): void {
    if (!this.context || this.muted) return;
    // 同一种声音密到一定程度就隔一个播一个
    const now = performance.now();
    const gap = MIN_GAP[name];
    if (gap) {
      const last = this.lastPlayed.get(name) ?? -Infinity;
      if (now - last < gap) return;
      this.lastPlayed.set(name, now);
    }

    switch (name) {
      case 'shot':
        this.tone(920, 380, 0.07, 0.05, 'square');
        break;
      case 'hit':
        this.noise(0.04, 0.07, 5200);
        break;
      case 'break': {
        const pitch = 240 + Math.random() * 140;
        this.tone(pitch, 70, 0.14, 0.16, 'triangle');
        this.noise(0.08, 0.1, 2600);
        break;
      }
      case 'box':
        this.tone(200, 60, 0.2, 0.2, 'triangle');
        this.noise(0.16, 0.14, 3400);
        this.tone(660, 1320, 0.16, 0.08, 'sine', 0.06);
        this.tone(880, 1760, 0.18, 0.07, 'sine', 0.13);
        break;
      case 'crate':
        this.tone(190, 110, 0.1, 0.18, 'triangle');
        this.noise(0.07, 0.12, 1200);
        break;
      case 'pickup': {
        const note = 660 * 2 ** (Math.min(this.combo, 14) / 12);
        this.tone(note, note * 1.5, 0.11, 0.06, 'sine');
        if (this.comboTimer !== null) window.clearTimeout(this.comboTimer);
        this.combo++;
        this.comboTimer = window.setTimeout(() => {
          this.combo = 0;
          this.comboTimer = null;
        }, 700);
        break;
      }
      case 'heal':
        this.tone(520, 520, 0.14, 0.1, 'sine');
        this.tone(780, 780, 0.2, 0.1, 'sine', 0.1);
        break;
      case 'skill':
        [523, 659, 784].forEach((note, index) => this.tone(note, note, 0.16, 0.1, 'triangle', index * 0.08));
        break;
      case 'shock':
        this.tone(150, 42, 0.45, 0.26, 'sine');
        this.noise(0.35, 0.12, 900);
        break;
      case 'bite':
        this.tone(170, 58, 0.2, 0.24, 'sawtooth');
        this.noise(0.1, 0.16, 1500);
        break;
      case 'arrive':
        this.tone(196, 196, 0.16, 0.16, 'square');
        this.tone(196, 175, 0.26, 0.16, 'square', 0.2);
        break;
      case 'clear':
        [523, 659, 784, 1047].forEach((note, index) => this.tone(note, note, 0.24, 0.12, 'triangle', index * 0.11));
        break;
      case 'over':
        [392, 330, 262, 175].forEach((note, index) => this.tone(note, note * 0.94, 0.3, 0.13, 'triangle', index * 0.18));
        break;
      case 'stage':
        this.tone(220, 660, 0.3, 0.08, 'sine');
        break;
    }
  }

  dispose(): void {
    if (this.comboTimer !== null) window.clearTimeout(this.comboTimer);
    void this.context?.close();
    this.context = null;
    this.master = null;
  }

  /** 一个从 frequency 滑到 to 的音，响 duration 秒 */
  private tone(
    frequency: number,
    to: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    delay = 0,
  ): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  /** 一段白噪声，过一道低通滤波 */
  private noise(duration: number, volume: number, cutoff: number): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    this.noiseBuffer ??= createNoise(context);
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }
}

function createNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  return buffer;
}
