/**
 * Procedural Web Audio Micro-Foley Synthesizer (Zero External Audio Files).
 * Compensates for iOS Safari's lack of native haptic feedback with whisper-soft,
 * paper-like acoustic micro-cues.
 */
class EmberSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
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
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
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
}

export const soundEngine = new EmberSoundEngine();
