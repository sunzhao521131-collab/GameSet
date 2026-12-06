import { AdditiveBlending, DoubleSide, Group, Matrix3, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three';

/**
 * Independent combat feedback. Positions and normals are in world coordinates;
 * deltaSeconds is in seconds. Call initAudio() from a user gesture before audio
 * can play. Hit detection and triggering are entirely the caller's responsibility.
 *
 * createCombatFeedback(scene, { poolSize = 12, muted = false } = {}) returns
 * { initAudio, setMuted, playSwing, playShot, playExplosion, triggerHit, update, dispose }.
 * playSwing({ variant = 0 } = {}) plays a synthesized swing.
 * playShot({ variant = 0 } = {}) plays a synthesized gunshot.
 * playZombieGrowl({ variant = 0 } = {}) plays a guttural zombie growl.
 * triggerHit(position, { normal, variant = 0, silent = false } = {}) emits a
 * flash and ring plus a hit sound unless silent. normal defaults to world up.
 * Variants 0, 1 and 2 select sound timbres.
 * initAudio() resolves true when audio is running, otherwise false. It can be
 * retried after a blocked resume; unsupported audio does not affect visuals.
 * dispose() removes owned objects and resources and returns a Promise. It is
 * safe to call repeatedly; other methods become no-ops after disposal.
 */
export function createCombatFeedback(scene, { poolSize = 12, muted = false } = {}) {
  if (!scene?.isObject3D) throw new TypeError('Expected a Three.js scene or parent');
  if (!Number.isInteger(poolSize) || poolSize < 1) throw new RangeError('poolSize must be a positive integer');

  const root = new Group();
  root.name = 'boxhead_combat_feedback';
  scene.add(root);
  const ringGeometry = new RingGeometry(0.16, 0.23, 24);
  const flashGeometry = new SphereGeometry(0.13, 10, 6);
  const up = new Vector3(0, 0, 1);
  const localNormal = new Vector3();
  const localOrigin = new Vector3();
  const inverseNormalMatrix = new Matrix3();
  const effects = Array.from({ length: poolSize }, () => {
    const group = new Group();
    const materialOptions = { transparent: true, depthWrite: false, blending: AdditiveBlending };
    const ring = new Mesh(ringGeometry, new MeshBasicMaterial({ ...materialOptions, color: 0xffb64d, side: DoubleSide }));
    const flash = new Mesh(flashGeometry, new MeshBasicMaterial({ ...materialOptions, color: 0xffedb0 }));
    group.add(ring, flash);
    group.visible = false;
    root.add(group);
    return { group, ring, flash, age: 0, active: false };
  });
  let nextEffect = 0;
  let context = null;
  let master = null;
  let noise = null;
  let disposed = false;
  let closePromise = null;
  const voices = new Set();

  async function initAudio() {
    if (disposed) return false;
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) return false;
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = muted ? 0 : 0.55;
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const current = context;
      if (current.state !== 'running') await current.resume();
      return !disposed && current.state === 'running';
    } catch {
      return false;
    }
  }

  function setMuted(value) {
    if (disposed) return;
    muted = Boolean(value);
    if (master) master.gain.setValueAtTime(muted ? 0 : 0.55, context.currentTime);
  }

  /** Schedule one filtered noise burst. from/to are filter frequencies in Hz. */
  function noiseBurst(now, { type, from, to = from, gain, duration, delay = 0, rate = 1 }) {
    const start = now + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    source.playbackRate.value = rate;
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter); filter.connect(envelope); envelope.connect(master);
    voices.add(source);
    source.onended = () => { voices.delete(source); source.disconnect(); filter.disconnect(); envelope.disconnect(); };
    source.start(start); source.stop(start + duration + 0.02);
  }

  /** Schedule one decaying sine thump. */
  function tone(now, { from, to, gain, duration, delay = 0 }) {
    const start = now + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(envelope); envelope.connect(master);
    voices.add(oscillator);
    oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); };
    oscillator.start(start); oscillator.stop(start + duration);
  }

  function sound(kind, variant) {
    if (disposed || muted || !context || context.state !== 'running') return;
    const index = ((Math.trunc(Number(variant) || 0) % 3) + 3) % 3;
    const hit = kind === 'hit';
    const now = context.currentTime;
    const duration = hit ? [0.13, 0.18, 0.11][index] : [0.16, 0.21, 0.12][index];
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = hit ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(hit ? [1200, 850, 1800][index] : [1100, 750, 1600][index], now);
    if (!hit) filter.frequency.exponentialRampToValueAtTime(350, now + duration);
    gain.gain.setValueAtTime(hit ? 0.32 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    voices.add(source);
    source.onended = () => { voices.delete(source); source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(now); source.stop(now + duration);
    if (hit) {
      const oscillator = context.createOscillator();
      const thump = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime([150, 105, 190][index], now);
      oscillator.frequency.exponentialRampToValueAtTime(45, now + duration);
      thump.gain.setValueAtTime(0.3, now);
      thump.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(thump); thump.connect(master);
      voices.add(oscillator);
      oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); thump.disconnect(); };
      oscillator.start(now); oscillator.stop(now + duration);
    }
  }

  function playSwing({ variant = 0 } = {}) { sound('swing', variant); }

  /** Snappy gunshot: a dry crack, a short midrange punch and a low thump. */
  function playShot({ variant = 0 } = {}) {
    if (disposed || muted || !context || context.state !== 'running') return;
    const index = ((Math.trunc(Number(variant) || 0) % 3) + 3) % 3;
    const now = context.currentTime;
    noiseBurst(now, { type: 'highpass', from: [2600, 3000, 2300][index], to: 1300, gain: 0.3, duration: 0.055 });
    noiseBurst(now, { type: 'bandpass', from: [1000, 1150, 880][index], to: 260, gain: 0.24, duration: 0.11 });
    tone(now, { from: [190, 205, 170][index], to: 52, gain: 0.2, duration: 0.09 });
  }

  /** Layered synthesized boom: ignition crack, rolling low blast and burning debris pops. */
  function playExplosion() {
    if (disposed || muted || !context || context.state !== 'running') return;
    const now = context.currentTime;
    noiseBurst(now, { type: 'highpass', from: 3200, to: 620, gain: 0.4, duration: 0.22 });
    noiseBurst(now, { type: 'lowpass', from: 1400, to: 58, gain: 0.62, duration: 1.05 });
    tone(now, { from: 104, to: 27, gain: 0.58, duration: 1.0 });
    for (let i = 0; i < 6; i++) {
      noiseBurst(now, {
        type: 'bandpass',
        from: 900 + Math.random() * 1700,
        to: 420,
        gain: 0.05 + Math.random() * 0.08,
        duration: 0.05 + Math.random() * 0.07,
        delay: 0.1 + Math.random() * 0.7,
      });
    }
  }

  /** Guttural zombie growl: detuned sawtooth throat with pitch wobble and a breathy rasp. */
  function playZombieGrowl({ variant = 0 } = {}) {
    if (disposed || muted || !context || context.state !== 'running') return;
    const index = ((Math.trunc(Number(variant) || 0) % 3) + 3) % 3;
    const now = context.currentTime;
    const duration = [0.75, 1.05, 0.55][index];
    const base = [72, 61, 88][index];
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime([520, 420, 640][index], now);
    filter.frequency.exponentialRampToValueAtTime([230, 190, 300][index], now + duration);
    filter.Q.value = 7;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.17, now + 0.09);
    envelope.gain.setValueAtTime(0.17, now + duration * 0.6);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    filter.connect(envelope); envelope.connect(master);
    let remaining = 2;
    for (const detune of [-9, 11]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.detune.value = detune;
      const curve = new Float32Array(40);
      for (let i = 0; i < curve.length; i++) {
        const p = i / (curve.length - 1);
        curve[i] = base * (1 + 0.09 * Math.sin(p * Math.PI * 7 + index) - 0.22 * p);
      }
      oscillator.frequency.setValueCurveAtTime(curve, now, duration);
      oscillator.connect(filter);
      voices.add(oscillator);
      oscillator.onended = () => {
        voices.delete(oscillator); oscillator.disconnect();
        if (--remaining === 0) { filter.disconnect(); envelope.disconnect(); }
      };
      oscillator.start(now); oscillator.stop(now + duration);
    }
    noiseBurst(now, { type: 'bandpass', from: 780, to: 260, gain: 0.07, duration });
  }

  function triggerHit(position, { normal, variant = 0, silent = false } = {}) {
    if (disposed) return;
    if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) throw new TypeError('position must have finite x, y and z');
    if (normal && (![normal.x, normal.y, normal.z].every(Number.isFinite) || normal.x ** 2 + normal.y ** 2 + normal.z ** 2 === 0)) throw new TypeError('normal must be a finite nonzero vector');
    const effect = effects[nextEffect];
    nextEffect = (nextEffect + 1) % effects.length;
    root.updateWorldMatrix(true, false);
    localOrigin.set(position.x, position.y, position.z);
    effect.group.position.copy(root.worldToLocal(localOrigin));
    // World normal to local normal, including nonuniform parent scale.
    inverseNormalMatrix.setFromMatrix4(root.matrixWorld).transpose();
    localNormal.set(normal?.x ?? 0, normal?.y ?? 1, normal?.z ?? 0).applyMatrix3(inverseNormalMatrix).normalize();
    effect.ring.quaternion.setFromUnitVectors(up, localNormal);
    effect.group.visible = true;
    effect.group.scale.setScalar(1);
    effect.ring.material.opacity = 0.9;
    effect.flash.material.opacity = 1;
    effect.ring.scale.setScalar(1);
    effect.flash.scale.setScalar(1);
    effect.age = 0;
    effect.active = true;
    if (!silent) sound('hit', variant);
  }

  function update(deltaSeconds) {
    if (disposed) return;
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError('deltaSeconds must be a finite non-negative number');
    for (const effect of effects) {
      if (!effect.active) continue;
      effect.age += deltaSeconds;
      const t = Math.min(effect.age / 0.28, 1);
      effect.ring.scale.setScalar(1 + t * 2.5);
      effect.ring.material.opacity = 0.9 * (1 - t);
      const flashT = Math.min(effect.age / 0.12, 1);
      effect.flash.scale.setScalar(1 + flashT * 0.8);
      effect.flash.material.opacity = 1 - flashT;
      if (t === 1) { effect.active = false; effect.group.visible = false; }
    }
  }

  function dispose() {
    if (disposed) return closePromise || Promise.resolve();
    disposed = true;
    for (const voice of voices) { try { voice.stop(); } catch {} }
    voices.clear();
    root.removeFromParent();
    ringGeometry.dispose(); flashGeometry.dispose();
    for (const effect of effects) { effect.ring.material.dispose(); effect.flash.material.dispose(); }
    if (master) master.disconnect();
    noise = null;
    closePromise = context && context.state !== 'closed' ? context.close().catch(() => {}) : Promise.resolve();
    return closePromise;
  }

  return { initAudio, setMuted, playSwing, playShot, playZombieGrowl, playExplosion, triggerHit, update, dispose };
}
