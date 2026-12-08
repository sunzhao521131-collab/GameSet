/**
 * 音效：WebAudio 现场合成，无音频文件、无 404、无加载。
 * AudioContext 在用户手势（点开始按钮）后创建；暂停 / 结束停掉 BGM 计时器。
 * 射击与命中按时间节流，避免怪群同屏时声音爆炸。
 */
export type SoundName =
  | 'shoot-fire'
  | 'shoot-thunder'
  | 'shoot-frost'
  | 'shoot-light'
  | 'shoot-mortar'
  | 'shoot-poison'
  | 'shoot-chain'
  | 'hit'
  | 'kill'
  | 'leak'
  | 'levelup'
  | 'pick'
  | 'confirm'
  | 'boss'
  | 'bossDie'
  | 'stomp'
  | 'boom'
  | 'heal'
  | 'lavaWarn'
  | 'lavaBoom'
  | 'win'
  | 'lose'
  | 'button';

/** BGM：轻量琶音，用定时器逐音调度（不依赖 loop 属性，暂停 / 结束可靠停止） */
const BGM_NOTES = [220, 261.6, 329.6, 261.6, 246.9, 293.7, 349.2, 293.7];

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastShoot = 0;
  private lastHit = 0;

  /** 在用户手势里调用一次；重复调用无副作用 */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0.42;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    } catch (error) {
      console.warn('音频初始化失败', error);
    }
  }

  startBgm(): void {
    if (!this.ctx || this.bgmTimer !== null) return;
    this.bgmStep = 0;
    this.bgmTimer = window.setInterval(() => {
      const note = BGM_NOTES[this.bgmStep % BGM_NOTES.length];
      this.bgmStep += 1;
      this.tone(this.ctx!.currentTime, 'triangle', note, note, 0.32, 0.05);
      if (this.bgmStep % 4 === 0) {
        this.tone(this.ctx!.currentTime, 'sine', note / 2, note / 2, 0.6, 0.035);
      }
    }, 360);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    switch (name) {
      case 'shoot-fire':
        if (now - this.lastShoot < 0.06) return;
        this.lastShoot = now;
        this.tone(now, 'sawtooth', 340, 130, 0.09, 0.09);
        break;
      case 'shoot-thunder':
        if (now - this.lastShoot < 0.06) return;
        this.lastShoot = now;
        this.tone(now, 'square', 720, 180, 0.07, 0.08);
        break;
      case 'shoot-frost':
        if (now - this.lastShoot < 0.06) return;
        this.lastShoot = now;
        this.tone(now, 'sine', 980, 620, 0.07, 0.07);
        break;
      case 'shoot-light':
        if (now - this.lastShoot < 0.06) return;
        this.lastShoot = now;
        this.tone(now, 'triangle', 660, 880, 0.08, 0.07);
        break;
      case 'shoot-mortar':
        if (now - this.lastShoot < 0.08) return;
        this.lastShoot = now;
        this.tone(now, 'square', 150, 60, 0.16, 0.14);
        break;
      case 'shoot-poison':
      case 'shoot-chain':
        if (now - this.lastShoot < 0.06) return;
        this.lastShoot = now;
        this.tone(now, 'triangle', 520, 300, 0.07, 0.06);
        break;
      case 'hit':
        if (now - this.lastHit < 0.05) return;
        this.lastHit = now;
        this.tone(now, 'triangle', 190, 90, 0.05, 0.07);
        break;
      case 'kill':
        this.tone(now, 'sawtooth', 260, 70, 0.14, 0.1);
        break;
      case 'leak':
        this.tone(now, 'sawtooth', 180, 50, 0.3, 0.18);
        this.noise(now, 0.2, 0.12, 500);
        break;
      case 'levelup':
        this.tone(now, 'triangle', 440, 660, 0.12, 0.1);
        this.tone(now + 0.1, 'triangle', 660, 990, 0.16, 0.1);
        break;
      case 'pick':
        this.tone(now, 'triangle', 520, 780, 0.1, 0.09);
        break;
      case 'confirm':
        this.tone(now, 'triangle', 660, 990, 0.12, 0.1);
        break;
      case 'boss':
        this.tone(now, 'sawtooth', 110, 55, 0.6, 0.2);
        this.noise(now, 0.5, 0.12, 300);
        break;
      case 'bossDie':
        this.tone(now, 'sawtooth', 300, 40, 0.8, 0.22);
        this.noise(now, 0.7, 0.16, 600);
        break;
      case 'stomp':
        this.tone(now, 'square', 80, 35, 0.28, 0.2);
        this.noise(now, 0.25, 0.16, 260);
        break;
      case 'boom':
      case 'lavaBoom':
        this.tone(now, 'square', 90, 30, 0.3, 0.18);
        this.noise(now, 0.3, 0.18, 500);
        break;
      case 'lavaWarn':
        this.tone(now, 'square', 320, 320, 0.12, 0.08);
        break;
      case 'heal':
        this.tone(now, 'sine', 520, 780, 0.18, 0.07);
        break;
      case 'win':
        this.tone(now, 'triangle', 523, 523, 0.14, 0.1);
        this.tone(now + 0.14, 'triangle', 659, 659, 0.14, 0.1);
        this.tone(now + 0.28, 'triangle', 784, 784, 0.24, 0.12);
        break;
      case 'lose':
        this.tone(now, 'sawtooth', 220, 60, 0.8, 0.18);
        break;
      case 'button':
        this.tone(now, 'triangle', 440, 550, 0.06, 0.07);
        break;
    }
  }

  /** 暂停 / 结束：停 BGM；一次性音效自然结束，无残留循环 */
  pauseAll(): void {
    this.stopBgm();
  }

  dispose(): void {
    this.stopBgm();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }

  private tone(at: number, type: OscillatorType, from: number, to: number, duration: number, volume: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  private noise(at: number, duration: number, volume: number, cutoff: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(100, cutoff * 0.4), at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(at);
    source.stop(at + duration + 0.02);
  }
}
