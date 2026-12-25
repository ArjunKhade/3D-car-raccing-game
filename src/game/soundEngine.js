/**
 * Sample-based Web Audio engine for Apex Rush.
 *
 * Uses real CC0 recorded racing car audio samples (from @pmndrs/racing-game):
 *  - /sounds/engine.mp3      — real low/mid RPM cruising engine loop
 *  - /sounds/accelerate.mp3  — real high-RPM racing acceleration roar loop
 *  - /sounds/boost.mp3       — real turbo / nitro boost loop
 *  - /sounds/tire-brake.mp3  — real tire braking screech loop
 *  - /sounds/crash.mp3       — real car crash collision impact
 *  - /sounds/honk.mp3        — real car horn (press H)
 *
 * Crossfades idle/cruise & high-RPM acceleration samples dynamically with
 * simulated 6-speed automatic gear shifts, turbo boost playback scaling,
 * stereo Doppler pass-by whooshes, and a master studio compressor.
 */
const SOUND_URLS = {
  engine: '/sounds/engine.mp3',
  accelerate: '/sounds/accelerate.mp3',
  boost: '/sounds/boost.mp3',
  brake: '/sounds/tire-brake.mp3',
  crash: '/sounds/crash.mp3',
  honk: '/sounds/honk.mp3',
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;

    this.buffers = {};
    this.loadingPromise = null;
    this.loopsStarted = false;

    // Continuous looped nodes
    this.engineSrc = null;
    this.engineGain = null;
    this.accelSrc = null;
    this.accelGain = null;
    this.boostSrc = null;
    this.boostGain = null;
    this.brakeSrc = null;
    this.brakeGain = null;

    // Filtered pink noise solely for subtle stereo overtake whoosh & lane sweep
    this.pinkBuffer = null;

    this.muted = false;
    this.unlocked = false;
    this.currentGear = 1;
    this.rpmSmooth = 0.25;
    this.shiftDip = 0;
    this.lastGearShiftTime = 0;
  }

  /** Initializes AudioContext, preloads real MP3 samples, and starts seamless loops. */
  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.loopsStarted && Object.keys(this.buffers).length > 0) {
        this._startLoops();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Master studio bus: DynamicsCompressor -> Master Gain -> Destination
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 16;
    this.compressor.ratio.value = 4.5;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.9;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Precompute soft pink noise for subtle stereo car-pass Doppler whooshes
    this.pinkBuffer = this._createPinkNoise(this.ctx.sampleRate, 2.0);
    this.unlocked = true;

    // Fetch and decode all real CC0 MP3 samples once
    if (!this.loadingPromise) {
      this.loadingPromise = this._loadAllSamples().then(() => {
        if (this.ctx && !this.loopsStarted) {
          this._startLoops();
        }
      });
    }
  }

  async _loadAllSamples() {
    const entries = Object.entries(SOUND_URLS);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arrayBuf = await res.arrayBuffer();
          if (!this.ctx) return;
          this.buffers[key] = await this.ctx.decodeAudioData(arrayBuf);
        } catch {
          // Gracefully skip if a single asset fails to decode
        }
      })
    );
  }

  _startLoops() {
    if (!this.ctx || this.loopsStarted) return;
    this.loopsStarted = true;

    const makeLoop = (key, initialGain = 0) => {
      const buf = this.buffers[key];
      if (!buf) return { src: null, gain: null };
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = initialGain;
      src.connect(gain).connect(this.compressor);
      src.start();
      return { src, gain };
    };

    const eng = makeLoop('engine', 0);
    this.engineSrc = eng.src;
    this.engineGain = eng.gain;

    const acc = makeLoop('accelerate', 0);
    this.accelSrc = acc.src;
    this.accelGain = acc.gain;

    const bst = makeLoop('boost', 0);
    this.boostSrc = bst.src;
    this.boostGain = bst.gain;

    const brk = makeLoop('brake', 0);
    this.brakeSrc = brk.src;
    this.brakeGain = brk.gain;
  }

  _createPinkNoise(sr, sec) {
    const len = Math.floor(sr * sec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.085;
      b6 = w * 0.115926;
    }
    return buf;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, now, 0.04);
    }
  }

  /**
   * Smoothly crossfades real engine, acceleration roar, turbo boost,
   * and tire-brake recordings driven by speed & 6-speed gear RPM curves.
   */
  update({ speed, minSpeed, maxSpeed, boosting, braking, active }) {
    if (!this.unlocked || !this.ctx || !this.loopsStarted) return;
    const now = this.ctx.currentTime;

    if (!active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.16);
      this.accelGain?.gain.setTargetAtTime(0, now, 0.14);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.1);
      this.brakeGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const norm = Math.max(0, Math.min(1, (speed - minSpeed) / (maxSpeed - minSpeed)));

    // 6-speed automatic transmission curve for authentic racing pitch sweeps
    const bounds = [0, 0.17, 0.34, 0.52, 0.7, 0.87, 1.01];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (norm >= bounds[g - 1] && norm < bounds[g]) {
        gear = g;
        break;
      }
    }

    // Subtle crisp torque dip on upshift like a real dual-clutch gearbox
    if (gear > this.currentGear && now - this.lastGearShiftTime > 0.28) {
      this.lastGearShiftTime = now;
      this.shiftDip = 0.22;
    }
    this.currentGear = gear;
    this.shiftDip *= 0.88;

    const gMin = bounds[gear - 1];
    const gRpm = Math.max(0, Math.min(1, (norm - gMin) / (bounds[gear] - gMin)));

    // Target RPM blends smooth speed progression with exhilarating gear sweeps
    const rpmTarget =
      0.18 + norm * 0.6 + gRpm * 0.42 + (boosting ? 0.16 : 0) - this.shiftDip;
    this.rpmSmooth += (rpmTarget - this.rpmSmooth) * 0.14;

    // 1. Low/Mid Engine Loop — strong at lower speeds, recedes gently at top speed
    if (this.engineSrc && this.engineGain) {
      const engVol = Math.max(0.14, 0.68 - norm * 0.46);
      const engRate = 0.85 + this.rpmSmooth * 0.92;
      this.engineGain.gain.setTargetAtTime(engVol, now, 0.05);
      this.engineSrc.playbackRate.setTargetAtTime(engRate, now, 0.045);
    }

    // 2. High-RPM Racing Acceleration Roar — rises sharply as speed climbs
    if (this.accelSrc && this.accelGain) {
      const accVol = (0.16 + norm * 0.64 + (boosting ? 0.22 : 0)) * (1 - this.shiftDip * 0.55);
      const accRate = 0.62 + this.rpmSmooth * 0.88;
      this.accelGain.gain.setTargetAtTime(braking ? accVol * 0.55 : accVol, now, 0.05);
      this.accelSrc.playbackRate.setTargetAtTime(accRate, now, 0.045);
    }

    // 3. Real Turbo / Nitro Boost Sound — sweeps in aggressively when boosting
    if (this.boostSrc && this.boostGain) {
      const boostVol = boosting ? 0.36 + norm * 0.38 : norm > 0.72 ? (norm - 0.72) * 0.4 : 0;
      const boostRate = 0.72 + Math.pow(norm, 1.3) * 0.82;
      this.boostGain.gain.setTargetAtTime(boostVol, now, 0.07);
      this.boostSrc.playbackRate.setTargetAtTime(boostRate, now, 0.06);
    }

    // 4. Real Tire Brake Screech — engages when braking at speed
    if (this.brakeSrc && this.brakeGain) {
      const brakeVol = braking && norm > 0.06 ? 0.28 + norm * 0.34 : 0;
      const brakeRate = 0.88 + norm * 0.28;
      this.brakeGain.gain.setTargetAtTime(brakeVol, now, 0.045);
      this.brakeSrc.playbackRate.setTargetAtTime(brakeRate, now, 0.05);
    }
  }

  /** Plays the real recorded car crash collision sample. */
  playCrash() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const buf = this.buffers.crash;
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.95;
    src.connect(gain).connect(this.compressor);
    src.start();
  }

  /** Plays the real car horn sample (press H). */
  playHonk() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const buf = this.buffers.honk;
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.55;
    src.connect(gain).connect(this.compressor);
    src.start();
  }

  /** Stereo Doppler whoosh when overtaking a traffic car. */
  playPassBy(sideDiff = 0, relSpeed = 30) {
    if (!this.unlocked || !this.ctx || this.muted || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.22, Math.min(0.42, 13 / Math.max(18, relSpeed)));

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920 + Math.min(500, relSpeed * 7), now);
    filter.frequency.exponentialRampToValueAtTime(210, now + dur);
    filter.Q.value = 1.1;

    const g = this.ctx.createGain();
    const peak = Math.min(0.26, 0.08 + relSpeed * 0.0022);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, sideDiff / 4.2));
      src.connect(filter).connect(g).connect(panner).connect(this.compressor);
    } else {
      src.connect(filter).connect(g).connect(this.compressor);
    }

    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Subtle stereo air-sweep on lane change. */
  playLaneShift(dir = 1) {
    if (!this.unlocked || !this.ctx || this.muted || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(960, now + 0.07);
    filter.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(dir * -0.2, now);
      panner.pan.linearRampToValueAtTime(dir * 0.35, now + 0.1);
      src.connect(filter).connect(g).connect(panner).connect(this.compressor);
    } else {
      src.connect(filter).connect(g).connect(this.compressor);
    }

    src.start(now);
    src.stop(now + 0.12);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
    this.loopsStarted = false;
  }
}
