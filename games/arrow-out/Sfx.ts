/**
 * 音效：WebAudio 现场合成，没有音频文件，也就没有 404、没有加载等待、没有版权问题。
 * AudioContext 在用户第一次手势（点开始 / 点箭头）后创建，符合移动端自动播放策略。
 */
export type SoundName = 'slide' | 'blocked' | 'clear' | 'combo';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  /** 在用户手势里调用；重复调用无副作用 */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    } catch (error) {
      console.warn('音频初始化失败', error);
    }
  }

  play(name: SoundName, combo = 0): void {
    const { ctx, master } = this;
    if (!ctx || !master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    switch (name) {
      case 'slide': {
        // 上滑的短音，音高随连击升高
        const base = 520 + Math.min(combo, 10) * 45;
        this.tone(ctx, master, now, base, base * 1.9, 0.16, 'triangle', 0.5);
        break;
      }
      case 'blocked': {
        this.tone(ctx, master, now, 150, 74, 0.22, 'sawtooth', 0.35);
        break;
      }
      case 'clear': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, index) => this.tone(ctx, master, now + index * 0.075, freq, freq, 0.22, 'sine', 0.4));
        break;
      }
      case 'combo': {
        this.tone(ctx, master, now, 1180, 1560, 0.12, 'sine', 0.28);
        break;
      }
    }
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }

  private tone(
    ctx: AudioContext,
    master: GainNode,
    at: number,
    from: number,
    to: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    osc.addEventListener('ended', () => {
      osc.disconnect();
      gain.disconnect();
    });
  }
}
