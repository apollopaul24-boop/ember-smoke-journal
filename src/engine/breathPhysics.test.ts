import { describe, expect, it } from 'vitest';
import {
  EXHALE_MAX_DURATION_SEC,
  EXHALE_MIN_DURATION_SEC,
  INHALE_FULL_SEC,
  LIVE_BOOST_PER_SEC,
  beginBreathInhale,
  cancelBreathInhale,
  computeInhaleCurve,
  createBreathState,
  releaseBreathInhale,
  seedIgnitionBreath,
  stepBreathState,
} from './breathPhysics';

function advanceFrames(
  state: ReturnType<typeof createBreathState>,
  seconds: number,
  options: { liveMode?: boolean; reducedMotion?: boolean } = {}
) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  let totalBoost = 0;
  let autoReleasedDepth: number | null = null;
  for (let i = 0; i < steps; i++) {
    const res = stepBreathState(state, dt, {
      liveMode: options.liveMode ?? true,
      reducedMotion: options.reducedMotion ?? false,
    });
    totalBoost += res.burnBoostDelta;
    if (res.autoReleasedExhaleDepth !== null) {
      autoReleasedDepth = res.autoReleasedExhaleDepth;
    }
  }
  return { totalBoost, autoReleasedDepth };
}

describe('Ember continuous inhale-exhale breath physics', () => {
  it('responds immediately within 0.2s and clearly separates 0.5s / 1.5s / 3.5s inhale tiers', () => {
    const state = createBreathState();
    beginBreathInhale(state);

    // Within 0.2s: immediate tactile catch (> 10%)
    advanceFrames(state, 0.2);
    expect(state.inhaleDepth).toBeGreaterThan(0.11);
    expect(state.emberHeat).toBeGreaterThan(0.08);
    expect(state.smokeTighten).toBeGreaterThan(0.18);

    // At 0.5s total (Tier 1 light hold): ~25%
    advanceFrames(state, 0.3);
    const tier1 = state.inhaleDepth;
    expect(tier1).toBeGreaterThan(0.22);
    expect(tier1).toBeLessThan(0.32);

    // At 1.5s total (Tier 2 medium hold): ~55%
    advanceFrames(state, 1.0);
    const tier2 = state.inhaleDepth;
    expect(tier2).toBeGreaterThan(0.50);
    expect(tier2).toBeLessThan(0.62);

    // At 3.5s total (Tier 3 full deep drag): 100%
    advanceFrames(state, 2.0);
    expect(state.inhaleDepth).toBeCloseTo(1, 3);
    expect(state.emberHeat).toBeGreaterThan(0.97);
    expect(state.smokeTighten).toBeGreaterThan(0.97);

    // Holding past saturation keeps full depth with subtle tremor until actively released
    advanceFrames(state, 0.6);
    expect(state.isHolding).toBe(true);
    expect(state.inhaleDepth).toBe(1);
    expect(Math.abs(state.peakTremor)).toBeGreaterThan(0);

    // Reduced motion disables tremor
    advanceFrames(state, 0.1, { reducedMotion: true });
    expect(state.peakTremor).toBe(0);
  });

  it('transitions cleanly on release to slow 1.8-2.8s exhale cooldown and proportional smoke plumes', () => {
    // Tier 1 (0.5s light) vs Tier 3 (3.5s deep)
    const shortState = createBreathState();
    beginBreathInhale(shortState);
    advanceFrames(shortState, 0.5);
    const shortPeak = releaseBreathInhale(shortState);

    const deepState = createBreathState();
    beginBreathInhale(deepState);
    advanceFrames(deepState, INHALE_FULL_SEC);
    const deepPeak = releaseBreathInhale(deepState);

    expect(shortPeak).not.toBeNull();
    expect(deepPeak).not.toBeNull();
    expect(deepPeak!).toBeGreaterThan(shortPeak! * 2.5);

    // Exhale durations stay strictly inside 1.8s..2.8s and scale with depth
    expect(shortState.exhaleDurationSec).toBeGreaterThanOrEqual(EXHALE_MIN_DURATION_SEC);
    expect(deepState.exhaleDurationSec).toBeLessThanOrEqual(EXHALE_MAX_DURATION_SEC + 0.001);
    expect(deepState.exhaleDurationSec).toBeGreaterThan(shortState.exhaleDurationSec);

    // Light drag spawns 1 delicate plume; deep drag spawns dramatic dual-layer cloud
    expect(shortState.plumes.length).toBe(1);
    expect(deepState.plumes.length).toBe(2);
    expect(deepState.plumes[0].widthBoost).toBeGreaterThan(shortState.plumes[0].widthBoost * 2);

    // After 0.3s into exhale: smoke tightening releases while exhale bloom swells lushly
    advanceFrames(deepState, 0.3);
    expect(deepState.smokeTighten).toBeLessThan(0.15);
    expect(deepState.exhaleBloom).toBeGreaterThan(0.7);
    expect(deepState.emberHeat).toBeGreaterThan(0.75); // Slowly cooling, NOT snapping off!

    // Still visibly warm 1.2s after release (much calmer than old 0.69s snap)
    advanceFrames(deepState, 0.9);
    expect(deepState.emberHeat).toBeGreaterThan(0.35);
    expect(deepState.mode).toBe('exhaling');

    // Settles cleanly back to idle after full exhale + plumes clear
    advanceFrames(deepState, 4.4);
    expect(deepState.mode).toBe('idle');
    expect(deepState.emberHeat).toBe(0);
    expect(deepState.plumes).toHaveLength(0);
  });

  it('gracefully supports quick taps (< 200ms) with a gentle micro-puff and delayed exhale', () => {
    const state = createBreathState();
    beginBreathInhale(state);
    advanceFrames(state, 0.08);

    const immediate = releaseBreathInhale(state);
    expect(immediate).toBeNull();
    expect(state.quickTapRemainSec).toBeGreaterThan(0);

    const { autoReleasedDepth } = advanceFrames(state, 0.28);
    expect(autoReleasedDepth).not.toBeNull();
    expect(autoReleasedDepth!).toBeGreaterThanOrEqual(0.26);
    expect(state.mode).toBe('exhaling');
    expect(state.isUserExhale).toBe(true);
    expect(state.plumes.length).toBe(1);
  });

  it('smoothly resumes inhaling mid-exhale without dropping ember heat backward', () => {
    const state = createBreathState();
    beginBreathInhale(state);
    advanceFrames(state, 3.0);
    releaseBreathInhale(state);
    advanceFrames(state, 0.8);

    const heatBeforeRepress = state.emberHeat;
    expect(heatBeforeRepress).toBeGreaterThan(0.45);

    beginBreathInhale(state);
    advanceFrames(state, 0.05);
    expect(state.isHolding).toBe(true);
    expect(state.emberHeat).toBeGreaterThan(heatBeforeRepress * 0.7);
  });

  it('advances live burn boost proportionally (~1.2%/sec) only in live mode and cancels cleanly on wind swipe', () => {
    const liveState = createBreathState();
    beginBreathInhale(liveState);
    const { totalBoost: liveBoost } = advanceFrames(liveState, 3.0, { liveMode: true });
    expect(liveBoost).toBeCloseTo(3.0 * LIVE_BOOST_PER_SEC, 3);

    const ritualState = createBreathState();
    beginBreathInhale(ritualState);
    const { totalBoost: ritualBoost } = advanceFrames(ritualState, 2.0, { liveMode: false });
    expect(ritualBoost).toBe(0);

    // Immediate swipe (< 100ms touch) cancels silently without spawning a puff
    const swipeState = createBreathState();
    beginBreathInhale(swipeState);
    advanceFrames(swipeState, 0.06);
    const canceled = cancelBreathInhale(swipeState);
    expect(canceled).toBeNull();
    expect(swipeState.plumes).toHaveLength(0);
  });

  it('seeds ignition glow without flagging button as user exhale', () => {
    const state = createBreathState();
    seedIgnitionBreath(state);
    expect(state.emberHeat).toBeGreaterThan(0.5);
    expect(state.isUserExhale).toBe(false);
    expect(computeInhaleCurve(0)).toBe(0);
    expect(computeInhaleCurve(INHALE_FULL_SEC)).toBe(1);
  });
});
