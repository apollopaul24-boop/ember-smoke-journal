/**
 * Procedural Web Audio Micro-Foley Synthesizer (Zero External Audio Files).
 * Compensates for iOS Safari's lack of native haptic feedback with whisper-soft,
 * paper-like acoustic micro-cues.
 */
class EmberSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private inhaleVoice: {
    baseSrc: AudioBufferSourceNode;
    crackleSrc: AudioBufferSourceNode;
    baseFilter: BiquadFilterNode;
    crackleFilter: BiquadFilterNode;
    crackleGain: GainNode;
    masterGain: GainNode;
    stopped: boolean;
  } | null = null;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stopInhale(true);
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private vibrate(pattern: number | number[]) {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.2;
    }
    // Gentle loop boundary taper so looping voices never click
    const fadeLen = Math.min(256, Math.floor(len * 0.08));
    for (let i = 0; i < fadeLen; i++) {
      const f = i / fadeLen;
      data[i] *= f;
      data[len - 1 - i] *= f;
    }
    return buffer;
  }

  /** Sparse micro-crackle impulse buffer emulating dry burning tobacco fibers. */
  private createCrackleBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let env = 0;
    for (let i = 0; i < len; i++) {
      if (Math.random() < 0.0022) {
        env = 0.5 + Math.random() * 0.5;
      }
      const grain = (Math.random() * 2 - 1) * env;
      data[i] = grain;
      env *= 0.965;
    }
    return buffer;
  }

  /** Ultra-delicate mechanical/paper tick when passing tactile slider detents. */
  playSliderTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  /** Whisper-soft matte paper page-turn & warm woody tap when switching main tabs. */
  playNavSwitch(tab: 'stage' | 'rhythm' | 'pack' = 'stage') {
    this.vibrate(8);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Subtle dry paper flick texture
    const paperSrc = ctx.createBufferSource();
    paperSrc.buffer = this.createNoiseBuffer(ctx, 0.048);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.setValueAtTime(1.6, now);
    const paperGain = ctx.createGain();
    paperGain.gain.setValueAtTime(0.0001, now);
    paperGain.gain.linearRampToValueAtTime(0.042, now + 0.006);
    paperGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    paperSrc.connect(bp);
    bp.connect(paperGain);
    paperGain.connect(ctx.destination);
    paperSrc.start(now);
    paperSrc.stop(now + 0.048);

    // 2. Soft muted editorial tap with subtle spatial pitch per tab
    const pitchMap: Record<'stage' | 'rhythm' | 'pack', [number, number]> = {
      stage: [390, 295],
      rhythm: [455, 345],
      pack: [520, 395],
    };
    const [startHz, endHz] = pitchMap[tab];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.036);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.024, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /** Crisp dry paper / cardstock flick (pack tap or ash flick). */
  playAshTap() {
    this.vibrate(12);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.055);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(2.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.055);
  }

  /** Soft dry flint wheel spark + gentle warm ignition bloom. */
  playIgniteSpark() {
    this.vibrate([15, 25, 22]);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. High-frequency flint strike transient
    const flintSrc = ctx.createBufferSource();
    flintSrc.buffer = this.createNoiseBuffer(ctx, 0.07);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, now);
    const flintGain = ctx.createGain();
    flintGain.gain.setValueAtTime(0.001, now);
    flintGain.gain.exponentialRampToValueAtTime(0.14, now + 0.005);
    flintGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    flintSrc.connect(hp);
    hp.connect(flintGain);
    flintGain.connect(ctx.destination);
    flintSrc.start(now);
    flintSrc.stop(now + 0.07);

    // 2. Gentle warm ember catch swell
    const catchSrc = ctx.createBufferSource();
    catchSrc.buffer = this.createNoiseBuffer(ctx, 0.24);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now + 0.03);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.24);
    const catchGain = ctx.createGain();
    catchGain.gain.setValueAtTime(0.001, now + 0.025);
    catchGain.gain.linearRampToValueAtTime(0.08, now + 0.08);
    catchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    catchSrc.connect(lp);
    lp.connect(catchGain);
    catchGain.connect(ctx.destination);
    catchSrc.start(now + 0.02);
    catchSrc.stop(now + 0.25);
  }

  /** Starts a continuous whisper-soft tobacco crackle & warm air draw while holding inhale. */
  startInhale() {
    this.stopInhale(true);
    this.vibrate(10);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const baseSrc = ctx.createBufferSource();
    baseSrc.buffer = this.createNoiseBuffer(ctx, 2.0);
    baseSrc.loop = true;

    const baseFilter = ctx.createBiquadFilter();
    baseFilter.type = 'bandpass';
    baseFilter.frequency.setValueAtTime(760, now);
    baseFilter.Q.setValueAtTime(1.15, now);

    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = this.createCrackleBuffer(ctx, 2.0);
    crackleSrc.loop = true;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.setValueAtTime(2200, now);
    crackleFilter.Q.setValueAtTime(1.7, now);

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.08, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.022, now + 0.14);

    baseSrc.connect(baseFilter);
    baseFilter.connect(masterGain);

    crackleSrc.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(masterGain);

    masterGain.connect(ctx.destination);

    baseSrc.start(now);
    crackleSrc.start(now);

    this.inhaleVoice = {
      baseSrc,
      crackleSrc,
      baseFilter,
      crackleFilter,
      crackleGain,
      masterGain,
      stopped: false,
    };
  }

  /** Modulates continuous inhale warmth & ember crackle smoothly with depth [0..1]. */
  updateInhale(depth: number) {
    const voice = this.inhaleVoice;
    const ctx = this.ctx;
    if (!voice || voice.stopped || !ctx || !this.enabled) return;
    const d = Math.max(0, Math.min(1, depth));
    const now = ctx.currentTime;
    voice.baseFilter.frequency.setTargetAtTime(760 + d * 680, now, 0.06);
    voice.crackleFilter.frequency.setTargetAtTime(2150 + d * 1150, now, 0.06);
    voice.crackleGain.gain.setTargetAtTime(0.08 + d * 0.42, now, 0.06);
    voice.masterGain.gain.setTargetAtTime(0.02 + d * 0.052, now, 0.06);
  }

  /** Cleanly fades out and tears down any active continuous inhale audio voice. */
  stopInhale(immediate = false) {
    const voice = this.inhaleVoice;
    this.inhaleVoice = null;
    if (!voice || voice.stopped) return;
    voice.stopped = true;
    const ctx = this.ctx;
    try {
      if (ctx) {
        const now = ctx.currentTime;
        const fadeSec = immediate ? 0.025 : 0.095;
        voice.masterGain.gain.cancelScheduledValues(now);
        voice.masterGain.gain.setValueAtTime(Math.max(0.0001, voice.masterGain.gain.value), now);
        voice.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        voice.baseSrc.stop(now + fadeSec + 0.02);
        voice.crackleSrc.stop(now + fadeSec + 0.02);
      } else {
        voice.baseSrc.stop();
        voice.crackleSrc.stop();
      }
    } catch {
      // Ignore already-stopped nodes
    }
  }

  /** Transitions from continuous inhale into a whisper-soft airy exhale hush scaled by depth [0..1]. */
  playExhaleHush(depth: number) {
    this.stopInhale(false);
    const d = Math.max(0.25, Math.min(1, depth));
    this.vibrate(d > 0.55 ? [8, 22, 10] : 8);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.78 + d * 0.88; // 0.78s..1.66s gentle settling breath

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, duration + 0.05);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(660 + d * 280, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + duration);
    lp.Q.setValueAtTime(0.85, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.026 + d * 0.036, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.04);
  }

  /** Whisper-soft tobacco crackle on intentional puff tap. */
  playPuffCrackle() {
    this.vibrate(16);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.28);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.26);
    bp.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.28);
  }

  /** Calm soft quench when stubbing out & archiving. */
  playStubOut() {
    this.stopInhale(true);
    this.vibrate([10, 18]);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Warm whisper-soft porcelain bell harmonic when a craving-pause countdown completes. */
  playTimerChime() {
    this.vibrate([10, 45, 14]);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes: Array<{ hz: number; delay: number; peak: number; decay: number }> = [
      { hz: 528, delay: 0, peak: 0.042, decay: 1.05 },
      { hz: 792, delay: 0.09, peak: 0.022, decay: 0.95 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.hz, now + n.delay);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.linearRampToValueAtTime(n.peak, now + n.delay + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.decay + 0.04);
    }
  }
}

export const soundEngine = new EmberSoundEngine();
