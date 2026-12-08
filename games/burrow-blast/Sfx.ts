/**
 * 音效全部用 WebAudio 现场合成：没有音频文件，也就不需要加载、不会有 404。
 * iOS 要求用户手势之后才能出声，所以 AudioContext 在 onStart()（点开始按钮那一下）里创建。
 */
export type SoundName =
  | 'shoot'
  | 'hit'
  | 'kill'
  | 'hurt'
  | 'crystal'
  | 'dash'
  | 'wave'
  | 'layer'
  | 'break'
  | 'pick'
  | 'roar'
  | 'slam';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private jetGain: GainNode | null = null;
  private drillGain: GainNode | null = null;
  private jetSource: AudioBufferSourceNode | null = null;
  private drillSource: AudioBufferSourceNode | null = null;
  private lastShot = 0;
  private muted = false;

  /** 在用户手势里调用一次；重复调用无副作用 */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);

      const length = Math.floor(ctx.sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;

      this.ctx = ctx;
      this.master = master;
      this.noise = buffer;
    } catch (error) {
      console.warn('音频初始化失败', error);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted) return;
    const now = ctx.currentTime;
    if (name === 'shoot') {
      if (now - this.lastShot < 0.045) return;
      this.lastShot = now;
    }
    switch (name) {
      case 'shoot':
        this.tone(now, 'square', 320, 120, 0.06, 0.11);
        break;
      case 'hit':
        this.tone(now, 'triangle', 180, 90, 0.05, 0.1);
        break;
      case 'kill':
        this.tone(now, 'sawtooth', 240, 70, 0.16, 0.13);
        break;
      case 'break':
        this.noiseBurst(now, 0.12, 0.16, 900);
        break;
      case 'hurt':
        this.tone(now, 'sawtooth', 160, 60, 0.24, 0.18);
        this.noiseBurst(now, 0.2, 0.14, 400);
        break;
      case 'crystal':
        this.tone(now, 'triangle', 880, 1320, 0.1, 0.1);
        break;
      case 'pick':
        this.tone(now, 'triangle', 660, 990, 0.12, 0.1);
        break;
      case 'dash':
        this.noiseBurst(now, 0.16, 0.12, 1600);
        break;
      case 'wave':
        this.tone(now, 'triangle', 440, 660, 0.18, 0.09);
        break;
      case 'roar':
        this.tone(now, 'sawtooth', 96, 44, 0.5, 0.2);
        this.noiseBurst(now, 0.42, 0.1, 320);
        break;
      case 'slam':
        this.tone(now, 'square', 70, 34, 0.28, 0.22);
        this.noiseBurst(now, 0.3, 0.2, 260);
        break;
      case 'layer':
        this.tone(now, 'triangle', 330, 660, 0.5, 0.1);
        this.tone(now + 0.12, 'triangle', 440, 880, 0.5, 0.1);
        break;
    }
  }

  /** 喷气声：一直响，靠音量包络开合 */
  jet(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    if (on && !this.jetSource) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.08);
      source.connect(filter).connect(gain).connect(this.master);
      source.start();
      this.jetSource = source;
      this.jetGain = gain;
    } else if (!on && this.jetSource) {
      this.fadeOut(this.jetSource, this.jetGain);
      this.jetSource = null;
      this.jetGain = null;
    }
  }

  /** 钻岩声 */
  drill(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    if (on && !this.drillSource) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.06);
      source.connect(filter).connect(gain).connect(this.master);
      source.start();
      this.drillSource = source;
      this.drillGain = gain;
    } else if (!on && this.drillSource) {
      this.fadeOut(this.drillSource, this.drillGain);
      this.drillSource = null;
      this.drillGain = null;
    }
  }

  stopLoops(): void {
    if (this.jetSource) this.fadeOut(this.jetSource, this.jetGain);
    if (this.drillSource) this.fadeOut(this.drillSource, this.drillGain);
    this.jetSource = null;
    this.drillSource = null;
    this.jetGain = null;
    this.drillGain = null;
  }

  dispose(): void {
    this.stopLoops();
    void this.ctx?.close();
    this.ctx = null;
  }

  private fadeOut(source: AudioBufferSourceNode, gain: GainNode | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (gain) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    }
    const stopAt = ctx.currentTime + 0.12;
    try {
      source.stop(stopAt);
    } catch {
      // 已经停过就忽略
    }
  }

  private tone(at: number, type: OscillatorType, from: number, to: number, duration: number, volume: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  private noiseBurst(at: number, duration: number, volume: number, cutoff: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noise) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(at, Math.random() * 0.4);
    source.stop(at + duration + 0.02);
  }
}
