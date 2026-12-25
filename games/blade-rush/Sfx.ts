/**
 * 双刃冲锋的音效：全部用 WebAudio 振荡器和噪声实时合成，不加载任何外部音频文件。
 * 没有循环音；所有音效都是一次性包络，暂停或结束时自然静音。
 * 浏览器不支持 WebAudio 或创建失败时静默降级，绝不阻塞玩法。
 */

interface ToneOptions {
  readonly type?: OscillatorType;
  readonly freq: number;
  readonly endFreq?: number;
  readonly start?: number;
  readonly duration: number;
  readonly gain: number;
  readonly attack?: number;
}

interface NoiseOptions {
  readonly start?: number;
  readonly duration: number;
  readonly gain: number;
  readonly filterType?: BiquadFilterType;
  readonly filterFreq: number;
  readonly filterEndFreq?: number;
  readonly q?: number;
}

const MASTER_VOLUME = 0.5;

export class Sfx {
  private audio: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private disposed = false;

  /** 用户第一次手势时调用：创建 AudioContext 并尝试恢复播放 */
  unlock(): void {
    if (this.disposed) return;
    try {
      if (!this.audio) {
        const Ctor = getAudioContextCtor();
        if (!Ctor) return;
        const audio = new Ctor();
        const master = audio.createGain();
        master.gain.value = this.muted ? 0 : MASTER_VOLUME;
        master.connect(audio.destination);
        this.audio = audio;
        this.master = master;
        this.noiseBuffer = createNoiseBuffer(audio);
      }
      if (this.audio.state === 'suspended') {
        void this.audio.resume().catch(() => undefined);
      }
    } catch {
      // 某些隐私模式 / 旧浏览器会直接抛错，忽略即可
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audio && this.master) {
      try {
        this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.audio.currentTime, 0.015);
      } catch {
        this.master.gain.value = muted ? 0 : MASTER_VOLUME;
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** 换道时的轻风声 */
  whoosh(): void {
    const c = this.acquire();
    if (!c) return;
    this.noise(c, {
      duration: 0.13,
      gain: 0.12,
      filterType: 'bandpass',
      filterFreq: 520,
      filterEndFreq: 1300,
      q: 1.2,
    });
  }

  /** 旋斩击杀 */
  slash(): void {
    const c = this.acquire();
    if (!c) return;
    this.noise(c, {
      duration: 0.2,
      gain: 0.34,
      filterType: 'bandpass',
      filterFreq: 2100,
      filterEndFreq: 420,
      q: 0.9,
    });
    this.tone(c, { type: 'triangle', freq: 920, endFreq: 210, duration: 0.17, gain: 0.18, attack: 0.005 });
    this.tone(c, { type: 'sine', freq: 1560, endFreq: 780, start: 0.015, duration: 0.1, gain: 0.11, attack: 0.004 });
  }

  /** 升级 / 大额成长 */
  levelUp(): void {
    const c = this.acquire();
    if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      this.tone(c, {
        type: 'triangle',
        freq,
        start: index * 0.055,
        duration: 0.2,
        gain: 0.16,
        attack: 0.008,
      });
      this.tone(c, {
        type: 'sine',
        freq: freq * 2,
        start: index * 0.055 + 0.01,
        duration: 0.14,
        gain: 0.05,
        attack: 0.005,
      });
    });
  }

  /** 拾取晶石 */
  gem(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sine', freq: 1318.5, duration: 0.11, gain: 0.16, attack: 0.004 });
    this.tone(c, { type: 'sine', freq: 1760, start: 0.065, duration: 0.16, gain: 0.14, attack: 0.004 });
    this.tone(c, { type: 'triangle', freq: 2637, start: 0.065, duration: 0.1, gain: 0.045, attack: 0.004 });
  }

  /** 穿过能量门 */
  gate(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'triangle', freq: 392, endFreq: 784, duration: 0.2, gain: 0.16, attack: 0.008 });
    this.tone(c, { type: 'sine', freq: 587.33, start: 0.03, duration: 0.24, gain: 0.11, attack: 0.01 });
    this.noise(c, {
      duration: 0.16,
      gain: 0.09,
      filterType: 'highpass',
      filterFreq: 1200,
      filterEndFreq: 2400,
    });
  }

  /** 踩上弹跳台：快速上扫 + 轻弹跳感 */
  jump(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'triangle', freq: 240, endFreq: 880, duration: 0.2, gain: 0.2, attack: 0.006 });
    this.tone(c, { type: 'sine', freq: 480, endFreq: 1320, start: 0.03, duration: 0.18, gain: 0.12, attack: 0.005 });
    this.tone(c, { type: 'square', freq: 150, endFreq: 420, duration: 0.12, gain: 0.08, attack: 0.004 });
    this.noise(c, {
      duration: 0.14,
      gain: 0.09,
      filterType: 'bandpass',
      filterFreq: 700,
      filterEndFreq: 1900,
      q: 1.4,
    });
  }

  /** 撞击 / 失败 */
  hit(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sawtooth', freq: 190, endFreq: 48, duration: 0.42, gain: 0.3, attack: 0.004 });
    this.tone(c, { type: 'square', freq: 96, endFreq: 38, duration: 0.36, gain: 0.16, attack: 0.004 });
    this.noise(c, {
      duration: 0.38,
      gain: 0.32,
      filterType: 'lowpass',
      filterFreq: 900,
      filterEndFreq: 160,
    });
  }

  /** 撞到障碍物受击（扣血但未死亡） */
  hurt(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'square', freq: 260, endFreq: 92, duration: 0.2, gain: 0.2, attack: 0.003 });
    this.tone(c, { type: 'triangle', freq: 420, endFreq: 150, duration: 0.16, gain: 0.14, attack: 0.003 });
    this.noise(c, {
      duration: 0.22,
      gain: 0.26,
      filterType: 'bandpass',
      filterFreq: 1400,
      filterEndFreq: 320,
      q: 1.1,
    });
  }

  /** Boss 登场 */
  bossIntro(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sawtooth', freq: 110, endFreq: 82.4, duration: 0.62, gain: 0.2, attack: 0.03 });
    this.tone(c, { type: 'sawtooth', freq: 164.8, endFreq: 123.5, duration: 0.62, gain: 0.14, attack: 0.03 });
    this.tone(c, { type: 'sine', freq: 55, endFreq: 46, duration: 0.7, gain: 0.22, attack: 0.02 });
    this.noise(c, {
      duration: 0.7,
      gain: 0.2,
      filterType: 'lowpass',
      filterFreq: 260,
      filterEndFreq: 120,
    });
  }

  /** Boss 连斩命中 */
  bossHit(): void {
    const c = this.acquire();
    if (!c) return;
    this.noise(c, {
      duration: 0.14,
      gain: 0.3,
      filterType: 'highpass',
      filterFreq: 1100,
      filterEndFreq: 2600,
    });
    this.tone(c, { type: 'square', freq: 220, endFreq: 78, duration: 0.18, gain: 0.18, attack: 0.003 });
    this.tone(c, { type: 'triangle', freq: 1240, endFreq: 420, duration: 0.11, gain: 0.14, attack: 0.003 });
  }

  /** Boss 碎裂 */
  bossDown(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sawtooth', freq: 300, endFreq: 42, duration: 0.85, gain: 0.28, attack: 0.005 });
    this.tone(c, { type: 'sine', freq: 82, endFreq: 34, duration: 0.75, gain: 0.26, attack: 0.005 });
    this.noise(c, {
      duration: 0.95,
      gain: 0.34,
      filterType: 'lowpass',
      filterFreq: 1800,
      filterEndFreq: 140,
    });
    const sparkle = [659.25, 880, 1318.5, 1760];
    sparkle.forEach((freq, index) => {
      this.tone(c, {
        type: 'triangle',
        freq,
        start: 0.12 + index * 0.065,
        duration: 0.22,
        gain: 0.11,
        attack: 0.006,
      });
    });
  }

  /** Boss 蓄力：低频起势 + 上升蓄力音 */
  bossCharge(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sawtooth', freq: 70, endFreq: 320, duration: 0.42, gain: 0.22, attack: 0.08 });
    this.tone(c, { type: 'square', freq: 110, endFreq: 520, start: 0.04, duration: 0.36, gain: 0.1, attack: 0.1 });
    this.tone(c, { type: 'sine', freq: 45, endFreq: 120, duration: 0.44, gain: 0.18, attack: 0.06 });
    this.noise(c, {
      duration: 0.42,
      gain: 0.16,
      filterType: 'bandpass',
      filterFreq: 240,
      filterEndFreq: 1900,
      q: 1.6,
    });
  }

  /** Boss 反击重击：低频冲击 + 爆裂噪声 + 金属余震 */
  bossSlam(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'sawtooth', freq: 150, endFreq: 34, duration: 0.6, gain: 0.34, attack: 0.003 });
    this.tone(c, { type: 'square', freq: 80, endFreq: 28, duration: 0.5, gain: 0.2, attack: 0.003 });
    this.tone(c, { type: 'sine', freq: 58, endFreq: 26, duration: 0.7, gain: 0.28, attack: 0.004 });
    this.noise(c, {
      duration: 0.55,
      gain: 0.38,
      filterType: 'lowpass',
      filterFreq: 1500,
      filterEndFreq: 110,
    });
    this.noise(c, {
      duration: 0.22,
      gain: 0.22,
      filterType: 'highpass',
      filterFreq: 900,
      filterEndFreq: 2800,
    });
  }

  /** 过关 / 结算小旋律 */
  stageClear(): void {
    const c = this.acquire();
    if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, index) => {
      this.tone(c, {
        type: 'triangle',
        freq,
        start: index * 0.085,
        duration: 0.24,
        gain: 0.15,
        attack: 0.008,
      });
    });
    this.tone(c, { type: 'sine', freq: 1046.5, start: 0.42, duration: 0.4, gain: 0.1, attack: 0.01 });
  }

  /** 普通按钮 */
  click(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'triangle', freq: 640, endFreq: 880, duration: 0.07, gain: 0.13, attack: 0.004 });
  }

  /** 购买成功 */
  buy(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'triangle', freq: 880, duration: 0.1, gain: 0.15, attack: 0.004 });
    this.tone(c, { type: 'triangle', freq: 1174.66, start: 0.08, duration: 0.12, gain: 0.15, attack: 0.004 });
    this.tone(c, { type: 'sine', freq: 1567.98, start: 0.16, duration: 0.2, gain: 0.13, attack: 0.004 });
  }

  /** 宝石不足 / 无效操作 */
  error(): void {
    const c = this.acquire();
    if (!c) return;
    this.tone(c, { type: 'square', freq: 185, endFreq: 155, duration: 0.11, gain: 0.12, attack: 0.004 });
    this.tone(c, { type: 'square', freq: 155, endFreq: 125, start: 0.13, duration: 0.15, gain: 0.11, attack: 0.004 });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const audio = this.audio;
    this.audio = null;
    this.master = null;
    this.noiseBuffer = null;
    if (audio) {
      try {
        void audio.close().catch(() => undefined);
      } catch {
        // 已经关闭或环境不支持，忽略
      }
    }
  }

  private acquire(): { readonly audio: AudioContext; readonly master: GainNode } | null {
    if (this.muted || this.disposed) return null;
    this.unlock();
    const audio = this.audio;
    const master = this.master;
    if (!audio || !master || audio.state === 'closed') return null;
    if (audio.state === 'suspended') {
      void audio.resume().catch(() => undefined);
    }
    return { audio, master };
  }

  private tone(c: { readonly audio: AudioContext; readonly master: GainNode }, options: ToneOptions): void {
    try {
      const t0 = c.audio.currentTime + (options.start ?? 0);
      const end = t0 + Math.max(0.02, options.duration);
      const osc = c.audio.createOscillator();
      const gain = c.audio.createGain();
      osc.type = options.type ?? 'sine';
      osc.frequency.setValueAtTime(Math.max(20, options.freq), t0);
      if (options.endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), end);
      }
      const peak = Math.max(0.0002, options.gain);
      const attack = Math.max(0.002, options.attack ?? 0.008);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, Math.min(end, t0 + attack));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(c.master);
      osc.start(t0);
      osc.stop(end + 0.03);
    } catch {
      // 单个音效失败不影响其它音效或玩法
    }
  }

  private noise(c: { readonly audio: AudioContext; readonly master: GainNode }, options: NoiseOptions): void {
    try {
      const buffer = this.noiseBuffer;
      if (!buffer) return;
      const t0 = c.audio.currentTime + (options.start ?? 0);
      const duration = Math.max(0.03, options.duration);
      const end = t0 + duration;
      const source = c.audio.createBufferSource();
      source.buffer = buffer;
      const filter = c.audio.createBiquadFilter();
      filter.type = options.filterType ?? 'lowpass';
      filter.Q.value = options.q ?? 0.8;
      filter.frequency.setValueAtTime(Math.max(30, options.filterFreq), t0);
      if (options.filterEndFreq !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(30, options.filterEndFreq), end);
      }
      const gain = c.audio.createGain();
      const peak = Math.max(0.0002, options.gain);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(c.master);
      source.start(t0, Math.random() * 0.25, duration + 0.02);
      source.stop(end + 0.03);
    } catch {
      // 忽略
    }
  }
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

function createNoiseBuffer(audio: AudioContext): AudioBuffer | null {
  try {
    const length = Math.max(1, Math.floor(audio.sampleRate * 1.2));
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  } catch {
    return null;
  }
}
