export const INHALE_FULL_SEC = 3.5;
export const QUICK_TAP_THRESHOLD_SEC = 0.22;
export const QUICK_TAP_SWELL_SEC = 0.24;
export const QUICK_TAP_PEAK_DEPTH = 0.36;
export const EXHALE_MIN_DURATION_SEC = 1.8;
export const EXHALE_MAX_DURATION_SEC = 2.8;
export const LIVE_BOOST_PER_SEC = 0.012; // ~1.2% per second held (~3.6% for a 3s deep drag)
export const LIVE_BOOST_CAP = 0.92;

export type BreathMode = 'idle' | 'inhaling' | 'exhaling';

export interface ExhalePlume {
  age: number;
  maxAge: number;
  strength: number;
  initialStrength: number;
  widthBoost: number;
  phaseOffset: number;
}

export interface BreathState {
  mode: BreathMode;
  isHolding: boolean;
  /** Accumulated physical hold duration of the current gesture (seconds) */
  rawHoldSec: number;
  /** Effective inhale progress on the 0..INHALE_FULL_SEC+ curve (supports warm resume mid-exhale) */
  curveSec: number;
  /** Active quick-tap micro-swell countdown (seconds remaining before transitioning to exhale) */
  quickTapRemainSec: number;
  /** Target peak depth for quick-tap micro-puff */
  quickTapTargetDepth: number;
  /** Current inhale depth [0..1] driving button fill and audio warmth */
  inhaleDepth: number;
  /** Ember glow & heat arc expansion intensity [0..1]; cools slowly on release */
  emberHeat: number;
  /** Smoke ribbon draw-in tightening [0..1]; high while inhaling, releases on exhale */
  smokeTighten: number;
  /** Exhale billowing bloom [0..1]; swells gently right after release and fades over 1.8-2.8s */
  exhaleBloom: number;
  /** Subtle high-heat tremor when holding past full inhale saturation */
  peakTremor: number;
  /** Cooldown duration for current exhale (1.8s..2.8s proportional to peak depth) */
  exhaleDurationSec: number;
  /** Elapsed time inside current exhale phase */
  exhaleElapsedSec: number;
  /** Peak depth reached at the moment of release */
  lastPeakDepth: number;
  /** True only for user-initiated exhales (false for initial ignition spark glow) */
  isUserExhale: boolean;
  /** Active rising billowing exhale ink-smoke plumes */
  plumes: ExhalePlume[];
}

export interface BreathStepResult {
  /** Additional live-mode burn progress accumulated during this frame */
  burnBoostDelta: number;
  /** True on the exact frame a quick-tap micro-puff transitions into exhale */
  autoReleasedExhaleDepth: number | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Smooth, organic inhale curve over 3.5s:
 * gentle immediate lift so touch feels responsive, unhurried build in the first 1.5s,
 * deepening smoothly toward full saturation at 3.5s.
 */
export function computeInhaleCurve(curveSec: number): number {
  const u = clamp(curveSec / INHALE_FULL_SEC, 0, 1);
  const smoothstep = u * u * (3 - 2 * u);
  return clamp(0.48 * u + 0.52 * smoothstep, 0, 1);
}

/**
 * Approximate inverse of computeInhaleCurve so re-pressing mid-exhale
 * resumes smoothly from remaining ember warmth without snapping backward.
 */
export function inverseInhaleCurve(targetDepth: number): number {
  const target = clamp(targetDepth, 0, 1);
  let lo = 0;
  let hi = INHALE_FULL_SEC;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    if (computeInhaleCurve(mid) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) * 0.5;
}

export function createBreathState(): BreathState {
  return {
    mode: 'idle',
    isHolding: false,
    rawHoldSec: 0,
    curveSec: 0,
    quickTapRemainSec: 0,
    quickTapTargetDepth: 0,
    inhaleDepth: 0,
    emberHeat: 0,
    smokeTighten: 0,
    exhaleBloom: 0,
    peakTremor: 0,
    exhaleDurationSec: EXHALE_MIN_DURATION_SEC,
    exhaleElapsedSec: 0,
    lastPeakDepth: 0,
    isUserExhale: false,
    plumes: [],
  };
}

/**
 * Seeds a warm initial ignition glow & gentle smoke wave right after lighting up.
 */
export function seedIgnitionBreath(state: BreathState): void {
  state.mode = 'exhaling';
  state.isHolding = false;
  state.rawHoldSec = 0;
  state.curveSec = 0;
  state.quickTapRemainSec = 0;
  state.quickTapTargetDepth = 0;
  state.inhaleDepth = 0;
  state.emberHeat = 0.68;
  state.smokeTighten = 0;
  state.exhaleBloom = 0.52;
  state.peakTremor = 0;
  state.exhaleDurationSec = 2.0;
  state.exhaleElapsedSec = 0;
  state.lastPeakDepth = 0.68;
  state.isUserExhale = false;
  state.plumes = [
    {
      age: 0,
      maxAge: 2.9,
      strength: 0.72,
      initialStrength: 0.72,
      widthBoost: 0.65,
      phaseOffset: 0.2,
    },
  ];
}

function spawnExhalePlumes(state: BreathState, peakDepth: number): void {
  const strength = clamp(0.34 + peakDepth * 0.66, 0.34, 1);
  const maxAge = 2.5 + peakDepth * 1.7; // 2.5s..4.2s graceful linger
  const widthBoost = 0.42 + peakDepth * 1.15;

  state.plumes.push({
    age: 0,
    maxAge,
    strength,
    initialStrength: strength,
    widthBoost,
    phaseOffset: (state.plumes.length % 3) * 1.15,
  });

  // For deep drags, add a soft trailing secondary wisp slightly behind the main cloud
  if (peakDepth >= 0.58) {
    state.plumes.push({
      age: -0.24,
      maxAge: maxAge * 0.92,
      strength: strength * 0.56,
      initialStrength: strength * 0.56,
      widthBoost: widthBoost * 0.78,
      phaseOffset: 2.35,
    });
  }

  // Cap active plumes for steady 60fps mobile performance
  if (state.plumes.length > 6) {
    state.plumes.splice(0, state.plumes.length - 6);
  }
}

function enterExhalePhase(state: BreathState, peakDepth: number): void {
  const peak = clamp(peakDepth, QUICK_TAP_PEAK_DEPTH * 0.75, 1);
  state.mode = 'exhaling';
  state.isHolding = false;
  state.rawHoldSec = 0;
  state.curveSec = 0;
  state.quickTapRemainSec = 0;
  state.quickTapTargetDepth = 0;
  state.inhaleDepth = 0;
  state.peakTremor = 0;
  state.lastPeakDepth = peak;
  state.emberHeat = Math.max(state.emberHeat, peak);
  state.exhaleDurationSec =
    EXHALE_MIN_DURATION_SEC + peak * (EXHALE_MAX_DURATION_SEC - EXHALE_MIN_DURATION_SEC);
  state.exhaleElapsedSec = 0;
  state.isUserExhale = true;
  spawnExhalePlumes(state, peak);
}

/**
 * Starts a continuous press-and-hold inhale.
 * If triggered while still exhaling, warmly resumes from current remaining ember heat.
 */
export function beginBreathInhale(state: BreathState): void {
  const warmFloor = state.emberHeat * 0.72;
  state.mode = 'inhaling';
  state.isHolding = true;
  state.rawHoldSec = 0;
  state.quickTapRemainSec = 0;
  state.quickTapTargetDepth = 0;
  state.curveSec = warmFloor > 0.04 ? inverseInhaleCurve(warmFloor) : 0;
  state.inhaleDepth = Math.max(state.inhaleDepth, computeInhaleCurve(state.curveSec));
}

/**
 * Releases an active hold, transitioning into either:
 * - a short gentle micro-puff swell (for quick taps < 220ms), or
 * - an immediate billowing exhale proportional to held inhale depth.
 *
 * Returns the achieved exhale depth if transitioning immediately, or null if entering micro-puff swell.
 */
export function releaseBreathInhale(state: BreathState): number | null {
  if (!state.isHolding) return null;
  state.isHolding = false;

  const isQuickTap =
    state.rawHoldSec < QUICK_TAP_THRESHOLD_SEC && state.inhaleDepth < QUICK_TAP_PEAK_DEPTH;

  if (isQuickTap) {
    state.mode = 'inhaling';
    state.quickTapRemainSec = QUICK_TAP_SWELL_SEC;
    state.quickTapTargetDepth = Math.max(QUICK_TAP_PEAK_DEPTH, state.inhaleDepth + 0.14);
    return null;
  }

  const peak = Math.max(state.inhaleDepth, state.emberHeat);
  enterExhalePhase(state, peak);
  return peak;
}

/**
 * Softly cancels an early press (e.g., when canvas gesture transitions to horizontal smoke-wind drag,
 * or on window blur/hidden). Never spawns an artificial quick-tap puff if barely pressed.
 */
export function cancelBreathInhale(state: BreathState): number | null {
  if (!state.isHolding && state.quickTapRemainSec <= 0) return null;
  state.isHolding = false;
  state.quickTapRemainSec = 0;
  state.quickTapTargetDepth = 0;

  if (state.inhaleDepth >= 0.24 || state.emberHeat >= 0.28) {
    const peak = Math.max(state.inhaleDepth, state.emberHeat);
    enterExhalePhase(state, peak);
    return peak;
  }

  // Barely started touching (e.g. beginning a wind swipe): relax silently without spawning a puff
  state.mode = state.emberHeat > 0.04 || state.plumes.length > 0 ? 'exhaling' : 'idle';
  state.inhaleDepth = 0;
  state.peakTremor = 0;
  state.rawHoldSec = 0;
  state.curveSec = 0;
  if (state.mode === 'exhaling') {
    state.lastPeakDepth = Math.max(0.08, state.emberHeat);
    state.exhaleDurationSec = 0.9;
    state.exhaleElapsedSec = 0;
  }
  return null;
}

/**
 * Advances breath physics by dt seconds (called from 60fps animation loop).
 */
export function stepBreathState(
  state: BreathState,
  dt: number,
  options: { liveMode: boolean; reducedMotion: boolean }
): BreathStepResult {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let burnBoostDelta = 0;
  let autoReleasedExhaleDepth: number | null = null;

  if (state.isHolding) {
    state.rawHoldSec += safeDt;
    state.curveSec += safeDt;

    const depth = computeInhaleCurve(state.curveSec);
    state.inhaleDepth = depth;

    // Smoothly raise ember heat toward inhale depth (never snaps downward)
    const heatFollow = 1 - Math.exp(-safeDt * 9);
    state.emberHeat += (depth - state.emberHeat) * heatFollow;

    // Tighten smoke ribbon smoothly while actively drawing air in
    const tightenTarget = clamp(0.18 + depth * 0.82, 0, 1);
    state.smokeTighten += (tightenTarget - state.smokeTighten) * (1 - Math.exp(-safeDt * 7.5));

    // Gently damp any leftover exhale bloom from a previous breath
    state.exhaleBloom *= Math.exp(-safeDt * 5.2);

    // Subtle organic high-heat tremor once saturated past 3.5s
    if (!options.reducedMotion && state.curveSec > INHALE_FULL_SEC) {
      const overSec = state.curveSec - INHALE_FULL_SEC;
      state.peakTremor = Math.sin(overSec * 7.8) * 0.036 + Math.sin(overSec * 13.4) * 0.014;
    } else {
      state.peakTremor = 0;
    }

    if (options.liveMode) {
      burnBoostDelta = safeDt * LIVE_BOOST_PER_SEC;
    }
  } else if (state.quickTapRemainSec > 0) {
    // Graceful brief micro-puff swell for quick taps
    state.quickTapRemainSec = Math.max(0, state.quickTapRemainSec - safeDt);
    const prog = 1 - state.quickTapRemainSec / QUICK_TAP_SWELL_SEC;
    const eased = Math.sin(clamp(prog, 0, 1) * Math.PI * 0.5);
    const depth = state.quickTapTargetDepth * eased;
    state.inhaleDepth = depth;
    state.emberHeat = Math.max(state.emberHeat, depth);
    state.smokeTighten += (depth * 0.72 - state.smokeTighten) * (1 - Math.exp(-safeDt * 10));
    state.peakTremor = 0;

    if (options.liveMode) {
      burnBoostDelta = safeDt * LIVE_BOOST_PER_SEC;
    }

    if (state.quickTapRemainSec <= 0.0001) {
      const peak = Math.max(state.quickTapTargetDepth, state.emberHeat);
      enterExhalePhase(state, peak);
      autoReleasedExhaleDepth = peak;
    }
  } else if (state.mode === 'exhaling') {
    state.exhaleElapsedSec += safeDt;
    const duration = Math.max(0.4, state.exhaleDurationSec);
    const p = clamp(state.exhaleElapsedSec / duration, 0, 1);

    // Smoke tightening releases quickly (~0.28s) so smoke uncoils dramatically right on release
    state.smokeTighten *= Math.exp(-safeDt * 8.5);
    if (state.smokeTighten < 0.005) state.smokeTighten = 0;

    // Ember cools down slowly & organically over the full 1.8-2.8s window
    state.emberHeat = state.lastPeakDepth * Math.pow(1 - p, 1.55);

    // Exhale bloom swells up quickly (~0.28s) then glides peacefully down over the remaining exhale
    const attack = clamp(state.exhaleElapsedSec / 0.28, 0, 1);
    const attackEased = Math.sin(attack * Math.PI * 0.5);
    const decay = Math.pow(1 - p, 1.45);
    state.exhaleBloom = state.lastPeakDepth * attackEased * decay;
    state.peakTremor = 0;

    if (p >= 1 && state.plumes.length === 0) {
      state.mode = 'idle';
      state.emberHeat = 0;
      state.exhaleBloom = 0;
      state.smokeTighten = 0;
      state.isUserExhale = false;
    }
  } else {
    state.emberHeat *= Math.exp(-safeDt * 4);
    state.smokeTighten *= Math.exp(-safeDt * 6);
    state.exhaleBloom *= Math.exp(-safeDt * 4);
    state.peakTremor = 0;
  }

  // Advance rising exhale smoke plumes
  for (let i = state.plumes.length - 1; i >= 0; i--) {
    const plume = state.plumes[i];
    plume.age += safeDt;
    if (plume.age >= 0) {
      const lifeRatio = clamp(plume.age / plume.maxAge, 0, 1);
      // Soft attack in first 0.22s, then graceful long fade
      const fadeIn = clamp(plume.age / 0.22, 0, 1);
      const fadeOut = Math.pow(1 - lifeRatio, 1.35);
      plume.strength = plume.initialStrength * fadeIn * fadeOut;
    }
    if (plume.age >= plume.maxAge) {
      state.plumes.splice(i, 1);
    }
  }

  return {
    burnBoostDelta,
    autoReleasedExhaleDepth,
  };
}
