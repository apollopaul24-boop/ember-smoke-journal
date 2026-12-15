import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, RotateCcw, Sparkles } from 'lucide-react';
import type {
  ActiveBurnSession,
  BurnMode,
  EmberSettings,
  ResolvedTheme,
  SmokeEntry,
  StagePhase,
  ThemePaletteDefinition,
} from '../types/ember';
import {
  DEFAULT_CONTEXT_TAGS,
  computeSinceLastMs,
  evaluateActiveBurnSession,
  formatDurationChinese,
  formatDurationClock,
  formatDurationCompact,
  getTimeGreeting,
} from '../utils/analytics';
import { renderBurnStage, spawnAshBurst, type BurnCanvasState } from '../engine/burnCanvas';
import {
  LIVE_BOOST_CAP,
  beginBreathInhale,
  cancelBreathInhale,
  createBreathState,
  releaseBreathInhale,
  seedIgnitionBreath,
  stepBreathState,
  type BreathMode,
  type BreathState,
} from '../engine/breathPhysics';
import {
  createPauseTimer,
  evaluatePauseTimer,
  extendPauseTimer,
  loadPersistedPauseTimer,
  savePersistedPauseTimer,
  type ActivePauseTimer,
} from '../engine/pauseTimer';
import {
  formatStopwatchTenth,
  getStopwatchElapsedMs,
  isStopwatchRunning,
  loadPersistedStopwatch,
  pauseStopwatch,
  recordStopwatchLap,
  resetStopwatch,
  savePersistedStopwatch,
  startStopwatch,
  type StopwatchState,
} from '../engine/stopwatch';
import { soundEngine } from '../engine/soundEngine';
import { IS_GLOW_DEMO_MODE, type CompanionWhisper } from '../engine/glowService';
import { PauseTimerSheet, type TimerSheetTab } from './PauseTimerSheet';
import { CELEBRATION_DURATION_MS, PocketWatchClock } from './PocketWatchClock';

const ACTIVE_BURN_STORAGE_KEY = 'ember_active_burn_v1';
const CHARGE_DURATION_MS = 560;
const RITUAL_DURATION_SEC = 2.8;

function loadPersistedSession(): ActiveBurnSession | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_BURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveBurnSession>;
    if (
      typeof parsed.startedAtMs === 'number' &&
      Number.isFinite(parsed.startedAtMs) &&
      typeof parsed.targetDurationSec === 'number' &&
      parsed.targetDurationSec > 0 &&
      (parsed.mode === 'live' || parsed.mode === 'ritual')
    ) {
      return {
        startedAtMs: parsed.startedAtMs,
        mode: parsed.mode,
        targetDurationSec: parsed.targetDurationSec,
        puffBoostProgress: typeof parsed.puffBoostProgress === 'number' ? parsed.puffBoostProgress : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function savePersistedSession(session: ActiveBurnSession | null) {
  try {
    if (!session) {
      window.localStorage.removeItem(ACTIVE_BURN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_BURN_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

interface StageViewProps {
  entries: SmokeEntry[];
  todayEntries: SmokeEntry[];
  settings: EmberSettings;
  resolvedTheme: ResolvedTheme;
  activePalette: ThemePaletteDefinition;
  onLogComplete: (params: { durationSec: number; mode: BurnMode; timestamp?: number }) => SmokeEntry;
  onUpdateTag: (id: string, tag: string | undefined) => void;
  onUpdateNote: (id: string, note: string | undefined) => void;
  onUndoEntry: (id: string) => void;
  onAddCustomTag: (tag: string) => void;
  onChangeMode: (mode: BurnMode) => void;
  onOpenRhythm: () => void;
  companionWhisper?: CompanionWhisper | null;
  onPublishToGlow?: (opts: { text: string; tag?: string }) => void;
  onOpenGlow?: () => void;
  onDemoCompanionWhisper?: (fromDistrict?: string) => void;
}

export function StageView({
  entries,
  todayEntries,
  settings,
  resolvedTheme,
  activePalette,
  onLogComplete,
  onUpdateTag,
  onUpdateNote,
  onUndoEntry,
  onAddCustomTag,
  onChangeMode,
  onOpenRhythm,
  companionWhisper = null,
  onPublishToGlow,
  onOpenGlow,
  onDemoCompanionWhisper,
}: StageViewProps) {
  const [phase, setPhase] = useState<StagePhase>('idle');
  const [burnMode, setBurnMode] = useState<BurnMode>(settings.defaultMode);
  const [chargeRatio, setChargeRatio] = useState(0);
  const [burnElapsedSec, setBurnElapsedSec] = useState(0);
  const [lastLoggedEntry, setLastLoggedEntry] = useState<SmokeEntry | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [addingTag, setAddingTag] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [restNoteInput, setRestNoteInput] = useState('');
  const [tossToGlow, setTossToGlow] = useState(false);
  const [visibleWhisper, setVisibleWhisper] = useState<CompanionWhisper | null>(null);
  const lastWhisperIdRef = useRef<string | null>(null);
  const demoWhisperTimeoutRef = useRef<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [breathUiLabelMode, setBreathUiLabelMode] = useState<BreathMode>('idle');
  const [hasInhaledInSession, setHasInhaledInSession] = useState(false);
  const [activePauseTimer, setActivePauseTimer] = useState<ActivePauseTimer | null>(() =>
    loadPersistedPauseTimer()
  );
  const [completedPauseMin, setCompletedPauseMin] = useState<number | null>(null);
  const [celebrationStartedAtMs, setCelebrationStartedAtMs] = useState<number | null>(null);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden'
  );
  const [stopwatch, setStopwatch] = useState<StopwatchState>(() => loadPersistedStopwatch());
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);
  const [timerSheetTab, setTimerSheetTab] = useState<TimerSheetTab>('countdown');
  const celebratedTimerEndRef = useRef<number | null>(null);
  const pendingCelebrationTimeoutRef = useRef<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const puffFillBarRef = useRef<HTMLSpanElement | null>(null);
  const puffUnderlineRef = useRef<HTMLSpanElement | null>(null);
  const ritualProgressBarRef = useRef<HTMLSpanElement | null>(null);
  const canvasSizeRef = useRef({ w: 340, h: 360 });
  const dragOriginXRef = useRef<number | null>(null);
  const canvasPointerRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    switchedToWind: boolean;
    captured: boolean;
  } | null>(null);
  const buttonPointerRef = useRef<{ pointerId: number; captured: boolean } | null>(null);
  const inhaleSourceRef = useRef<'button' | 'canvas' | 'keyboard' | null>(null);
  const breathRef = useRef<BreathState>(createBreathState());
  const breathUiModeRef = useRef<BreathMode>('idle');
  const lastBoostSaveMsRef = useRef(0);
  const lastAutoAshMarkRef = useRef(0);
  const activeSessionRef = useRef<ActiveBurnSession | null>(null);
  const chargeStartMsRef = useRef<number | null>(null);
  const isChargingRef = useRef(false);
  const burnCompletedRef = useRef(false);

  const stageBgColor =
    resolvedTheme === 'dark' ? activePalette.colors.nightStage : activePalette.colors.stage;
  const oatmealBgColor =
    resolvedTheme === 'dark' ? activePalette.colors.nightOatmeal : activePalette.colors.oatmeal;
  const blushBgColor =
    resolvedTheme === 'dark' ? activePalette.colors.nightBlush : activePalette.colors.blush;

  const engineRef = useRef<BurnCanvasState>({
    phase: 'idle',
    theme: resolvedTheme,
    stageBg: stageBgColor,
    oatmealBg: oatmealBgColor,
    blushBg: blushBgColor,
    chargeProgress: 0,
    burnProgress: 0,
    emberHeat: 0,
    inhaleDepth: 0,
    smokeTighten: 0,
    exhaleBloom: 0,
    peakTremor: 0,
    exhalePlumes: [],
    shakeOffset: 0,
    windBias: 0,
    ashParticles: [],
    reducedMotion: false,
    timeSec: 0,
    restElapsedSec: 0,
  });

  useEffect(() => {
    if (phase === 'idle') {
      setBurnMode(settings.defaultMode);
    }
  }, [settings.defaultMode, phase]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const swRunning = isStopwatchRunning(stopwatch);

  useEffect(() => {
    const intervalMs = swRunning ? 100 : activePauseTimer || timerSheetOpen ? 500 : 10000;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [swRunning, activePauseTimer, timerSheetOpen]);

  // Evaluate wall-clock pause timer completion ONLY while visible so timers finishing in
  // background/screen-lock replay the full ripple + dry-brush spark ritual the moment user returns!
  useEffect(() => {
    if (!activePauseTimer || !isPageVisible) return;
    const status = evaluatePauseTimer(activePauseTimer, nowMs);
    if (!status.isFinished) return;
    if (celebratedTimerEndRef.current === activePauseTimer.endsAtMs) return;
    celebratedTimerEndRef.current = activePauseTimer.endsAtMs;

    const mins = Math.max(1, Math.round(activePauseTimer.durationSec / 60));
    const finishedWhileAway = nowMs - status.completedAtMs >= 1500;

    const fireCompletionRitual = () => {
      savePersistedPauseTimer(null);
      setActivePauseTimer(null);
      setCompletedPauseMin(mins);
      setCelebrationStartedAtMs(Date.now());
      soundEngine.playTimerChime();
    };

    if (finishedWhileAway) {
      // Brief 280ms settle after iOS app launch / unlock so the user watches the entire bloom
      if (pendingCelebrationTimeoutRef.current !== null) {
        window.clearTimeout(pendingCelebrationTimeoutRef.current);
      }
      pendingCelebrationTimeoutRef.current = window.setTimeout(() => {
        pendingCelebrationTimeoutRef.current = null;
        fireCompletionRitual();
      }, 280);
      return;
    }
    fireCompletionRitual();
  }, [activePauseTimer, nowMs, isPageVisible]);

  useEffect(() => {
    return () => {
      if (pendingCelebrationTimeoutRef.current !== null) {
        window.clearTimeout(pendingCelebrationTimeoutRef.current);
      }
    };
  }, []);

  // Auto-clear celebration state once the 2.65s hand-drawn ripple + sparks finish
  useEffect(() => {
    if (celebrationStartedAtMs === null) return;
    const tid = window.setTimeout(() => {
      setCelebrationStartedAtMs(null);
    }, CELEBRATION_DURATION_MS + 180);
    return () => window.clearTimeout(tid);
  }, [celebrationStartedAtMs]);

  useEffect(() => {
    engineRef.current.phase = phase;
    engineRef.current.theme = resolvedTheme;
    engineRef.current.stageBg = stageBgColor;
    engineRef.current.oatmealBg = oatmealBgColor;
    engineRef.current.blushBg = blushBgColor;
    engineRef.current.reducedMotion = prefersReducedMotion || settings.reducedBoil;
  }, [phase, resolvedTheme, stageBgColor, oatmealBgColor, blushBgColor, prefersReducedMotion, settings.reducedBoil]);

  const activePauseStatus = useMemo(
    () => (activePauseTimer ? evaluatePauseTimer(activePauseTimer, nowMs) : null),
    [activePauseTimer, nowMs]
  );
  const swElapsedMs = getStopwatchElapsedMs(stopwatch, nowMs);

  // Update browser tab title during live burn, pause countdown, or running stopwatch
  useEffect(() => {
    if (phase === 'burning' && burnMode === 'live') {
      document.title = `${formatDurationClock(burnElapsedSec)} · Ember`;
    } else if (activePauseStatus && !activePauseStatus.isFinished) {
      document.title = `${formatDurationClock(activePauseStatus.remainingSec)} 静候 · Ember`;
    } else if (swRunning) {
      document.title = `${formatDurationClock(Math.floor(swElapsedMs / 1000))} 秒表 · Ember`;
    } else {
      document.title = 'Ember · 余烬节律';
    }
    return () => {
      document.title = 'Ember · 余烬节律';
    };
  }, [phase, burnMode, burnElapsedSec, activePauseStatus, swRunning, swElapsedMs]);

  useEffect(() => {
    if (phase !== 'resting' || !lastLoggedEntry) {
      setUndoSecondsLeft(0);
      return;
    }
    setUndoSecondsLeft(3);
    const id = window.setInterval(() => {
      setUndoSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, lastLoggedEntry]);

  const currentRestEntry = useMemo(() => {
    if (!lastLoggedEntry) return null;
    return entries.find((e) => e.id === lastLoggedEntry.id) ?? lastLoggedEntry;
  }, [entries, lastLoggedEntry]);

  const finishBurn = useCallback(
    (opts?: { durationSec?: number; timestamp?: number; mode?: BurnMode; silent?: boolean }) => {
      if (burnCompletedRef.current) return;
      burnCompletedRef.current = true;
      inhaleSourceRef.current = null;
      canvasPointerRef.current = null;
      buttonPointerRef.current = null;
      dragOriginXRef.current = null;
      breathRef.current = createBreathState();
      breathUiModeRef.current = 'idle';
      setBreathUiLabelMode('idle');
      soundEngine.stopInhale(true);

      const session = activeSessionRef.current;
      activeSessionRef.current = null;
      savePersistedSession(null);

      if (!opts?.silent) {
        soundEngine.playStubOut();
      }

      const finalMode = opts?.mode ?? session?.mode ?? burnMode;
      const fallbackElapsed = session
        ? Math.max(1, Math.round((Date.now() - session.startedAtMs) / 1000))
        : finalMode === 'ritual'
          ? Math.round(RITUAL_DURATION_SEC)
          : 1;

      const created = onLogComplete({
        durationSec: opts?.durationSec ?? fallbackElapsed,
        mode: finalMode,
        timestamp: opts?.timestamp ?? Date.now(),
      });
      setLastLoggedEntry(created);
      setRestNoteInput(created.note ?? '');
      engineRef.current.restElapsedSec = 0;
      engineRef.current.burnProgress = 1;
      engineRef.current.emberHeat = 0;
      engineRef.current.inhaleDepth = 0;
      engineRef.current.smokeTighten = 0;
      engineRef.current.exhaleBloom = 0;
      engineRef.current.peakTremor = 0;
      engineRef.current.exhalePlumes = [];
      engineRef.current.phase = 'resting';
      setPhase('resting');
      setNowMs(Date.now());
    },
    [burnMode, onLogComplete]
  );

  // Sync wall-clock burn state immediately on mount AND whenever returning from mobile background / screen lock
  const syncFromWallClock = useCallback(() => {
    const session = activeSessionRef.current ?? loadPersistedSession();
    if (!session) return;

    activeSessionRef.current = session;
    const status = evaluateActiveBurnSession(session, Date.now());
    setBurnMode(session.mode);

    if (status.isFinished) {
      finishBurn({
        durationSec: status.finalDurationSec,
        timestamp: status.completedTimestamp,
        mode: session.mode,
        silent: true,
      });
      return;
    }

    burnCompletedRef.current = false;
    engineRef.current.phase = 'burning';
    engineRef.current.burnProgress = Math.max(0.04, status.progress);
    setBurnElapsedSec(Math.floor(status.elapsedSec));
    setPhase('burning');
  }, [finishBurn]);

  // Recover any active live burn session if the app/PWA was closed or reloaded while running
  useEffect(() => {
    const restored = loadPersistedSession();
    if (restored) {
      activeSessionRef.current = restored;
      syncFromWallClock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guarantee continuous inhale audio is cleaned up on unmount
  useEffect(() => {
    return () => {
      soundEngine.stopInhale(true);
    };
  }, []);

  // Re-sync instantly when returning from background tab / locked screen, and release any active hold on hide/blur
  useEffect(() => {
    const cancelHoldOnInterrupt = () => {
      if (inhaleSourceRef.current !== null || breathRef.current.isHolding) {
        inhaleSourceRef.current = null;
        canvasPointerRef.current = null;
        buttonPointerRef.current = null;
        dragOriginXRef.current = null;
        cancelBreathInhale(breathRef.current);
        soundEngine.stopInhale(true);
        if (activeSessionRef.current?.mode === 'live') {
          savePersistedSession(activeSessionRef.current);
        }
      }
    };
    const onResume = () => {
      if (document.visibilityState === 'hidden') {
        setIsPageVisible(false);
        cancelHoldOnInterrupt();
        return;
      }
      setIsPageVisible(true);
      setNowMs(Date.now());
      if (activeSessionRef.current) {
        syncFromWallClock();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    window.addEventListener('blur', cancelHoldOnInterrupt);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      window.removeEventListener('blur', cancelHoldOnInterrupt);
    };
  }, [syncFromWallClock]);

  const startBurn = useCallback(() => {
    burnCompletedRef.current = false;
    isChargingRef.current = false;
    chargeStartMsRef.current = null;
    inhaleSourceRef.current = null;
    canvasPointerRef.current = null;
    buttonPointerRef.current = null;
    dragOriginXRef.current = null;
    setChargeRatio(0);
    setBurnElapsedSec(0);
    // Gently clear any active pause countdown without friction when user decides to ignite
    savePersistedPauseTimer(null);
    setActivePauseTimer(null);
    setCompletedPauseMin(null);
    setCelebrationStartedAtMs(null);
    setTimerSheetOpen(false);
    lastAutoAshMarkRef.current = 0;
    lastBoostSaveMsRef.current = performance.now();

    const targetDurationSec = burnMode === 'ritual' ? RITUAL_DURATION_SEC : settings.liveDurationSec;
    const session: ActiveBurnSession = {
      startedAtMs: Date.now(),
      mode: burnMode,
      targetDurationSec,
      puffBoostProgress: 0,
    };
    activeSessionRef.current = session;
    savePersistedSession(session);

    const freshBreath = createBreathState();
    seedIgnitionBreath(freshBreath);
    breathRef.current = freshBreath;
    breathUiModeRef.current = 'idle';
    setBreathUiLabelMode('idle');
    setHasInhaledInSession(false);

    const eng = engineRef.current;
    eng.phase = 'burning';
    eng.chargeProgress = 0;
    eng.burnProgress = 0.04;
    eng.emberHeat = freshBreath.emberHeat;
    eng.inhaleDepth = freshBreath.inhaleDepth;
    eng.smokeTighten = freshBreath.smokeTighten;
    eng.exhaleBloom = freshBreath.exhaleBloom;
    eng.peakTremor = 0;
    eng.exhalePlumes = freshBreath.plumes;
    eng.ashParticles = [];
    soundEngine.playIgniteSpark();
    setPhase('burning');
  }, [burnMode, settings.liveDurationSec]);

  const startInhale = useCallback((source: 'button' | 'canvas' | 'keyboard') => {
    if (engineRef.current.phase !== 'burning') return;
    if (inhaleSourceRef.current === source && breathRef.current.isHolding) return;
    inhaleSourceRef.current = source;
    setHasInhaledInSession(true);
    beginBreathInhale(breathRef.current);
    soundEngine.startInhale();
    if (breathUiModeRef.current !== 'inhaling') {
      breathUiModeRef.current = 'inhaling';
      setBreathUiLabelMode('inhaling');
    }
  }, []);

  const endInhale = useCallback((source?: 'button' | 'canvas' | 'keyboard') => {
    if (source && inhaleSourceRef.current !== source) return;
    if (inhaleSourceRef.current === null && !breathRef.current.isHolding) return;
    inhaleSourceRef.current = null;
    const immediateExhaleDepth = releaseBreathInhale(breathRef.current);
    if (immediateExhaleDepth !== null) {
      soundEngine.playExhaleHush(immediateExhaleDepth);
    }
    if (activeSessionRef.current?.mode === 'live') {
      savePersistedSession(activeSessionRef.current);
    }
  }, []);

  const cancelCanvasInhaleForWind = useCallback(() => {
    if (inhaleSourceRef.current !== 'canvas') return;
    inhaleSourceRef.current = null;
    const exhaleDepth = cancelBreathInhale(breathRef.current);
    if (exhaleDepth !== null) {
      soundEngine.playExhaleHush(exhaleDepth);
    } else {
      soundEngine.stopInhale(false);
    }
    if (activeSessionRef.current?.mode === 'live') {
      savePersistedSession(activeSessionRef.current);
    }
  }, []);

  const triggerAshFlick = useCallback(() => {
    if (engineRef.current.phase !== 'burning') return;
    soundEngine.playAshTap();
    engineRef.current.shakeOffset = (Math.random() > 0.5 ? 1 : -1) * 7.5;
    const { w, h } = canvasSizeRef.current;
    const burst = spawnAshBurst(w, h, engineRef.current.burnProgress, 6);
    engineRef.current.ashParticles.push(...burst);
  }, []);

  useEffect(() => {
    if (phase !== 'burning' || typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;
    let lastShakeMs = 0;
    const onMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      const now = Date.now();
      if (mag > 21 && now - lastShakeMs > 700) {
        lastShakeMs = now;
        triggerAshFlick();
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [phase, triggerAshFlick]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(220, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvasSizeRef.current = { w, h };
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [phase]);

  // Main 60fps Canvas Loop driven by true Date.now() wall-clock for active burning
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastClockSec = -1;

    const tick = (nowPerf: number) => {
      const dt = Math.min(0.05, (nowPerf - lastFrameMs) / 1000);
      lastFrameMs = nowPerf;

      const eng = engineRef.current;
      eng.timeSec += dt;

      if (isChargingRef.current && chargeStartMsRef.current !== null) {
        const ratio = Math.min(1, (nowPerf - chargeStartMsRef.current) / CHARGE_DURATION_MS);
        eng.chargeProgress = ratio;
        setChargeRatio(ratio);
        if (ratio >= 1) {
          startBurn();
        }
      } else if (eng.phase === 'idle' && eng.chargeProgress > 0) {
        eng.chargeProgress = Math.max(0, eng.chargeProgress - dt * 4.5);
        setChargeRatio(eng.chargeProgress);
      }

      if (eng.phase === 'burning' && activeSessionRef.current) {
        const breath = breathRef.current;
        const isLive = activeSessionRef.current.mode === 'live';
        const breathStep = stepBreathState(breath, dt, {
          liveMode: isLive,
          reducedMotion: eng.reducedMotion,
        });

        if (breath.isHolding || breath.quickTapRemainSec > 0) {
          soundEngine.updateInhale(breath.inhaleDepth);
        }
        if (breathStep.autoReleasedExhaleDepth !== null) {
          soundEngine.playExhaleHush(breathStep.autoReleasedExhaleDepth);
          if (isLive) {
            savePersistedSession(activeSessionRef.current);
          }
        }
        if (breathStep.burnBoostDelta > 0 && isLive) {
          activeSessionRef.current.puffBoostProgress = Math.min(
            LIVE_BOOST_CAP,
            activeSessionRef.current.puffBoostProgress + breathStep.burnBoostDelta
          );
          if (nowPerf - lastBoostSaveMsRef.current > 900) {
            lastBoostSaveMsRef.current = nowPerf;
            savePersistedSession(activeSessionRef.current);
          }
        }

        eng.emberHeat = breath.emberHeat;
        eng.inhaleDepth = breath.inhaleDepth;
        eng.smokeTighten = breath.smokeTighten;
        eng.exhaleBloom = breath.exhaleBloom;
        eng.peakTremor = breath.peakTremor;
        eng.exhalePlumes = breath.plumes;

        // Direct 60fps DOM feedback for the hold button fill (zero React re-renders)
        const isActivelyInhaling = breath.isHolding || breath.quickTapRemainSec > 0;
        const visualFill = isActivelyInhaling
          ? Math.max(0.08, breath.inhaleDepth)
          : Math.max(0, breath.exhaleBloom * 0.9);
        const fillBar = puffFillBarRef.current;
        if (fillBar) {
          fillBar.style.transform = `scaleX(${visualFill.toFixed(3)})`;
          fillBar.style.opacity = isActivelyInhaling
            ? (0.14 + breath.inhaleDepth * 0.22).toFixed(3)
            : (breath.exhaleBloom * 0.14).toFixed(3);
        }
        const underlineBar = puffUnderlineRef.current;
        if (underlineBar) {
          underlineBar.style.transform = `scaleX(${visualFill.toFixed(3)})`;
          underlineBar.style.opacity = isActivelyInhaling
            ? (0.42 + breath.inhaleDepth * 0.56).toFixed(3)
            : (breath.exhaleBloom * 0.36).toFixed(3);
        }

        const nextLabelMode: BreathMode = isActivelyInhaling
          ? 'inhaling'
          : breath.mode === 'exhaling' && breath.isUserExhale && breath.exhaleBloom > 0.16
            ? 'exhaling'
            : 'idle';
        if (nextLabelMode !== breathUiModeRef.current) {
          breathUiModeRef.current = nextLabelMode;
          setBreathUiLabelMode(nextLabelMode);
        }

        const status = evaluateActiveBurnSession(activeSessionRef.current, Date.now());
        const wholeSec = Math.floor(status.elapsedSec);
        if (wholeSec !== lastClockSec) {
          lastClockSec = wholeSec;
          setBurnElapsedSec(wholeSec);
        }

        eng.burnProgress = Math.max(0.04, status.progress);
        if (!isLive && ritualProgressBarRef.current) {
          ritualProgressBarRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0.02, status.progress)).toFixed(4)})`;
        }

        if (
          (eng.burnProgress > 0.38 && lastAutoAshMarkRef.current < 1) ||
          (eng.burnProgress > 0.74 && lastAutoAshMarkRef.current < 2)
        ) {
          lastAutoAshMarkRef.current += 1;
          const { w, h } = canvasSizeRef.current;
          eng.ashParticles.push(...spawnAshBurst(w, h, eng.burnProgress, 3));
        }

        if (status.isFinished) {
          finishBurn({
            durationSec: status.finalDurationSec,
            timestamp: status.completedTimestamp,
            mode: activeSessionRef.current.mode,
          });
        }
      } else if (eng.phase === 'resting') {
        eng.restElapsedSec += dt;
      }

      eng.shakeOffset *= Math.pow(0.001, dt);
      if (Math.abs(eng.shakeOffset) < 0.08) eng.shakeOffset = 0;
      if (dragOriginXRef.current === null) {
        eng.windBias *= Math.pow(0.08, dt);
        if (Math.abs(eng.windBias) < 0.005) eng.windBias = 0;
      }

      const { h } = canvasSizeRef.current;
      for (let i = eng.ashParticles.length - 1; i >= 0; i--) {
        const p = eng.ashParticles[i];
        p.vy += 175 * dt;
        p.vx *= Math.pow(0.42, dt);
        p.x += (p.vx + eng.windBias * 28) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        p.alpha -= dt * 0.58;
        if (p.alpha <= 0.02 || p.y > h + 24) {
          eng.ashParticles.splice(i, 1);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { w, h: ch } = canvasSizeRef.current;
          const dpr = canvas.width / Math.max(1, w);
          ctx.save();
          ctx.scale(dpr, dpr);
          renderBurnStage(ctx, w, ch, eng);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [finishBurn, startBurn]);

  const beginCharge = useCallback(() => {
    if (phase !== 'idle') return;
    soundEngine.playAshTap();
    isChargingRef.current = true;
    chargeStartMsRef.current = performance.now();
    setPhase('charging');
  }, [phase]);

  const cancelCharge = useCallback(() => {
    if (!isChargingRef.current) return;
    isChargingRef.current = false;
    chargeStartMsRef.current = null;
    if (engineRef.current.phase !== 'burning') {
      setPhase('idle');
    }
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (phase === 'idle') {
      beginCharge();
    } else if (phase === 'burning') {
      const isLiveMode = activeSessionRef.current?.mode === 'live' || burnMode === 'live';
      let captured = false;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
        captured = true;
      } catch {
        // Ignore if pointer capture is unsupported on synthetic events
      }
      canvasPointerRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        switchedToWind: !isLiveMode,
        captured,
      };
      dragOriginXRef.current = e.clientX;
      if (isLiveMode) {
        startInhale('canvas');
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'burning') return;
    const ptr = canvasPointerRef.current;
    if (!ptr || ptr.pointerId !== e.pointerId) return;

    const dx = e.clientX - ptr.startX;
    const dy = e.clientY - ptr.startY;
    if (!ptr.switchedToWind && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 0.9) {
      ptr.switchedToWind = true;
      cancelCanvasInhaleForWind();
    }
    if (ptr.switchedToWind) {
      engineRef.current.windBias = Math.max(-1, Math.min(1, dx / 95));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ptr = canvasPointerRef.current;
    if (ptr && ptr.pointerId === e.pointerId) {
      if (ptr.captured) {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore capture release errors
        }
      }
      canvasPointerRef.current = null;
      dragOriginXRef.current = null;
      if (!ptr.switchedToWind) {
        endInhale('canvas');
      }
    } else if (e.type === 'pointerleave') {
      // Only fallback-release on pointerleave when pointer capture wasn't acquired
      if (ptr && !ptr.captured) {
        canvasPointerRef.current = null;
        dragOriginXRef.current = null;
        if (!ptr.switchedToWind) {
          endInhale('canvas');
        }
      }
    }

    if (phase === 'charging') {
      cancelCharge();
    }
  };

  const handleInhaleButtonPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    let captured = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
      captured = true;
    } catch {
      // Ignore unsupported capture
    }
    buttonPointerRef.current = { pointerId: e.pointerId, captured };
    startInhale('button');
  };

  const handleInhaleButtonPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ptr = buttonPointerRef.current;
    if (!ptr) return;
    if (e.type === 'pointerleave' && ptr.captured) return;
    if (ptr.pointerId !== e.pointerId && e.type !== 'lostpointercapture') return;
    if (ptr.captured) {
      try {
        if (e.currentTarget.hasPointerCapture(ptr.pointerId)) {
          e.currentTarget.releasePointerCapture(ptr.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    }
    buttonPointerRef.current = null;
    endInhale('button');
  };

  const handleUndo = () => {
    if (!currentRestEntry) return;
    onUndoEntry(currentRestEntry.id);
    setLastLoggedEntry(null);
    setRestNoteInput('');
    setTossToGlow(false);
    setPhase('idle');
  };

  const handleReturnIdle = () => {
    const trimmed = restNoteInput.trim();
    if (currentRestEntry && trimmed !== (currentRestEntry.note ?? '')) {
      onUpdateNote(currentRestEntry.id, restNoteInput);
    }
    const shouldOpenGlow = tossToGlow && trimmed.length > 0 && Boolean(onPublishToGlow);
    if (shouldOpenGlow && onPublishToGlow) {
      onPublishToGlow({ text: trimmed, tag: currentRestEntry?.tag });
    }
    setAddingTag(false);
    setCustomTagInput('');
    setRestNoteInput('');
    setTossToGlow(false);
    setLastLoggedEntry(null);
    setPhase('idle');
    if (shouldOpenGlow && onOpenGlow) {
      window.setTimeout(() => onOpenGlow(), 220);
    }
  };

  const handleSaveCustomTag = () => {
    const clean = customTagInput.trim();
    if (!clean || !currentRestEntry) return;
    onAddCustomTag(clean);
    onUpdateTag(currentRestEntry.id, clean);
    setCustomTagInput('');
    setAddingTag(false);
  };

  // Trigger C1 Pocket Watch dry-brush star ripple + soft 5.5s whisper banner when a cross-river companion taps "陪你"
  useEffect(() => {
    if (!companionWhisper || companionWhisper.id === lastWhisperIdRef.current) return;
    lastWhisperIdRef.current = companionWhisper.id;
    setVisibleWhisper(companionWhisper);
    setCelebrationStartedAtMs(Date.now());
    soundEngine.playTimerChime();
    const clearTimer = window.setTimeout(() => {
      setVisibleWhisper((prev) => (prev?.id === companionWhisper.id ? null : prev));
    }, 6500);
    return () => window.clearTimeout(clearTimer);
  }, [companionWhisper]);

  useEffect(() => {
    return () => {
      if (demoWhisperTimeoutRef.current !== null) {
        window.clearTimeout(demoWhisperTimeoutRef.current);
      }
    };
  }, []);

  const handleStartPauseTimer = useCallback(
    (durationMin: number) => {
      const now = Date.now();
      const timer = createPauseTimer(durationMin, now);
      savePersistedPauseTimer(timer);
      celebratedTimerEndRef.current = null;
      setCompletedPauseMin(null);
      setCelebrationStartedAtMs(null);
      setActivePauseTimer(timer);
      setNowMs(now);

      // Demo mode: gently deliver one cross-river companion ripple ~4.5s after starting a pause timer
      if (IS_GLOW_DEMO_MODE && onDemoCompanionWhisper) {
        if (demoWhisperTimeoutRef.current !== null) {
          window.clearTimeout(demoWhisperTimeoutRef.current);
        }
        demoWhisperTimeoutRef.current = window.setTimeout(() => {
          onDemoCompanionWhisper('DUMBO 河岸');
        }, 4500);
      }
    },
    [onDemoCompanionWhisper]
  );

  const handleExtendPauseTimer = useCallback((extraMin: number) => {
    const now = Date.now();
    setActivePauseTimer((prev) => {
      if (!prev) return null;
      const next = extendPauseTimer(prev, extraMin, now);
      savePersistedPauseTimer(next);
      return next;
    });
    setNowMs(now);
  }, []);

  const handleCancelPauseTimer = useCallback(() => {
    savePersistedPauseTimer(null);
    setActivePauseTimer(null);
  }, []);

  const handleStartStopwatch = useCallback(() => {
    const now = Date.now();
    setStopwatch((prev) => {
      const next = startStopwatch(prev, now);
      savePersistedStopwatch(next);
      return next;
    });
    setNowMs(now);
  }, []);

  const handlePauseStopwatch = useCallback(() => {
    const now = Date.now();
    setStopwatch((prev) => {
      const next = pauseStopwatch(prev, now);
      savePersistedStopwatch(next);
      return next;
    });
    setNowMs(now);
  }, []);

  const handleLapStopwatch = useCallback(() => {
    const now = Date.now();
    setStopwatch((prev) => {
      const next = recordStopwatchLap(prev, now);
      savePersistedStopwatch(next);
      return next;
    });
    setNowMs(now);
  }, []);

  const handleResetStopwatch = useCallback(() => {
    const next = resetStopwatch();
    savePersistedStopwatch(next);
    setStopwatch(next);
    setNowMs(Date.now());
  }, []);

  const openTimerSheet = useCallback(
    (preferredTab?: TimerSheetTab) => {
      soundEngine.playSliderTick();
      if (preferredTab) {
        setTimerSheetTab(preferredTab);
      } else if (activePauseStatus && !activePauseStatus.isFinished) {
        setTimerSheetTab('countdown');
      } else if (swRunning || swElapsedMs > 0) {
        setTimerSheetTab('stopwatch');
      } else {
        setTimerSheetTab('countdown');
      }
      setTimerSheetOpen(true);
    },
    [activePauseStatus, swRunning, swElapsedMs]
  );

  const sinceLastMs = computeSinceLastMs(entries, nowMs);
  const intervalProgress =
    sinceLastMs !== null && settings.targetIntervalMin > 0
      ? Math.min(1, Math.max(0, sinceLastMs / (settings.targetIntervalMin * 60000)))
      : 0;
  const greeting = getTimeGreeting(nowMs);
  const todayCount = todayEntries.length;
  const isOverQuota = todayCount > settings.dailyQuota;
  const allTags = useMemo(
    () => [
      ...DEFAULT_CONTEXT_TAGS,
      ...settings.customTags.filter((t) => !(DEFAULT_CONTEXT_TAGS as readonly string[]).includes(t)),
    ],
    [settings.customTags]
  );

  const stageHeightClass =
    phase === 'burning'
      ? 'h-[410px] sm:h-[455px]'
      : phase === 'resting'
        ? 'h-[268px] sm:h-[300px]'
        : 'h-[322px] sm:h-[364px]';

  const stageBgStyle =
    phase === 'idle' || phase === 'charging'
      ? 'var(--clay-dusty)'
      : phase === 'burning'
        ? 'var(--paper-oatmeal)'
        : 'var(--clay-blush)';

  return (
    <div className="flex flex-col w-full">
      <AnimatePresence mode="wait">
        {phase === 'idle' || phase === 'charging' ? (
          <motion.div
            key="idle-greeting"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="mb-4 sm:mb-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-editorial text-[25px] sm:text-[30px] leading-[1.32] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                {greeting}，
                <br />
                {sinceLastMs !== null ? (
                  <>
                    距上一根已过{' '}
                    <span className="tabular-nums text-[var(--ink-primary)]">
                      {formatDurationCompact(sinceLastMs)}
                    </span>
                  </>
                ) : (
                  <span>此刻很安静</span>
                )}
              </h1>

              <button
                type="button"
                onClick={() => openTimerSheet()}
                className="group relative flex shrink-0 items-center justify-center rounded-full p-1 transition-transform hover:scale-[1.05] active:scale-[0.95]"
                aria-label={
                  activePauseStatus && !activePauseStatus.isFinished
                    ? `静候倒计时进行中，剩余 ${formatDurationClock(activePauseStatus.remainingSec)}，轻点查看`
                    : swRunning
                      ? `秒表计时中 ${formatStopwatchTenth(swElapsedMs)}，轻点查看`
                      : '打开手绘怀表计时与秒表'
                }
                title={
                  activePauseStatus && !activePauseStatus.isFinished
                    ? `再忍片刻 · 还剩 ${formatDurationClock(activePauseStatus.remainingSec)}`
                    : swRunning
                      ? `秒表计时中 · ${formatStopwatchTenth(swElapsedMs)}`
                      : '静候计时 · 秒表'
                }
              >
                <PocketWatchClock
                  size={56}
                  theme={resolvedTheme}
                  palette={activePalette}
                  displayMode="auto"
                  activeTimer={activePauseTimer}
                  stopwatch={stopwatch}
                  intervalProgress={intervalProgress}
                  celebrationStartedAtMs={celebrationStartedAtMs}
                  reducedMotion={prefersReducedMotion || settings.reducedBoil}
                />
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              {activePauseStatus && !activePauseStatus.isFinished ? (
                <button
                  type="button"
                  onClick={() => openTimerSheet('countdown')}
                  className="text-left text-[12.5px] font-medium tabular-nums text-[var(--clay-deep)] hover:underline"
                >
                  再忍片刻 · 还剩 {formatDurationClock(activePauseStatus.remainingSec)}
                </button>
              ) : swRunning || swElapsedMs > 0 ? (
                <button
                  type="button"
                  onClick={() => openTimerSheet('stopwatch')}
                  className="text-left text-[12.5px] font-medium tabular-nums text-[var(--clay-deep)] hover:underline"
                >
                  {swRunning ? '秒表计时中' : '秒表已暂停'} · {formatStopwatchTenth(swElapsedMs)}
                </button>
              ) : completedPauseMin !== null ? (
                <motion.p
                  key={`completed-${completedPauseMin}-${celebrationStartedAtMs ?? 'idle'}`}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, ease: 'easeOut' }}
                  className="text-[12.5px] font-medium text-[var(--clay-deep)]"
                >
                  已稳稳度过 {completedPauseMin} 分钟 · 此刻更从容
                </motion.p>
              ) : (
                <p className="text-[12.5px] text-[var(--ink-muted)]">
                  {isOverQuota
                    ? `今日已达 ${todayCount} / ${settings.dailyQuota} 支 · 下一根不妨多停片刻`
                    : sinceLastMs === null
                      ? '长按画布或下方按钮，开启一次克制记录'
                      : `建议间隔 ${settings.targetIntervalMin} 分钟 · 慢慢拉长节奏`}
                </p>
              )}
              <div
                className="inline-flex shrink-0 items-center rounded-full bg-[var(--paper-recessed)] p-0.5 text-[11px]"
                role="group"
                aria-label="燃烧模式切换"
              >
                <button
                  type="button"
                  onClick={() => {
                    setBurnMode('ritual');
                    onChangeMode('ritual');
                  }}
                  className={`whitespace-nowrap rounded-full px-2.5 py-1 transition-colors ${
                    burnMode === 'ritual'
                      ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  微仪式
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBurnMode('live');
                    onChangeMode('live');
                  }}
                  className={`whitespace-nowrap rounded-full px-2.5 py-1 transition-colors ${
                    burnMode === 'live'
                      ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  陪抽
                </button>
              </div>
            </div>

            {/* Cross-river companion whisper banner (auto-fades after 6.5s, zero modal interruption) */}
            <AnimatePresence>
              {visibleWhisper && (
                <motion.button
                  type="button"
                  key={visibleWhisper.id}
                  onClick={() => {
                    setVisibleWhisper(null);
                    onOpenGlow?.();
                  }}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.35 }}
                  className="mt-2.5 flex w-full items-center gap-2 rounded-[14px] bg-[var(--earth-sage)] px-3.5 py-2 text-left text-[12px] text-[var(--earth-sage-ink)] hover:opacity-95 transition-opacity"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-editorial italic">{visibleWhisper.message}</span>
                </motion.button>
              )}
            </AnimatePresence>
          </motion.div>
        ) : phase === 'burning' ? (
          <motion.div
            key="burn-header"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="mb-3 flex items-center justify-between px-0.5"
          >
            <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--ink-primary)]">
              <span className="inline-block h-2 w-2 rounded-full bg-[var(--clay-primary)] animate-pulse" />
              <span>{burnMode === 'live' ? '点燃 · 陪抽慢燃中' : '点燃 · 慢燃微仪式'}</span>
            </div>
            {burnMode === 'live' && (
              <div className="tabular-nums text-[15px] font-medium text-[var(--ink-primary)]">
                {formatDurationClock(burnElapsedSec)}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="rest-header"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mb-2.5 flex items-center justify-between px-0.5"
          >
            <span className="text-[12.5px] text-[var(--ink-muted)]">余韵已落定</span>
            <button
              type="button"
              onClick={handleReturnIdle}
              className="whitespace-nowrap text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
            >
              返回主舞台
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CENTRAL ANTHROPIC FLAT MATTE ART TILE STAGE */}
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        onLostPointerCapture={handleCanvasPointerUp}
        onContextMenu={(e) => {
          if (phase !== 'resting') e.preventDefault();
        }}
        role="region"
        aria-label={
          phase === 'burning'
            ? burnMode === 'live'
              ? '燃烧画布：按住吸，左右轻滑拂烟'
              : '微仪式燃烧画布：静候余烬落定'
            : phase === 'resting'
              ? '余烬归档画布'
              : '待燃画布：长按点燃'
        }
        style={{ backgroundColor: stageBgStyle }}
        className={`touch-hold-surface relative w-full overflow-hidden rounded-[24px] transition-[height,background-color] duration-300 ${stageHeightClass} ${
          phase === 'resting' ? '' : 'cursor-pointer'
        }`}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />

        <AnimatePresence>
          {phase === 'burning' && burnMode === 'live' && !hasInhaledInSession && (
            <motion.div
              key="burn-hint-pill"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center"
            >
              <span className="rounded-full bg-[var(--paper-canvas)]/80 px-3 py-1 text-[11px] text-[var(--ink-secondary)]">
                按住吸 · 滑拂烟
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {chargeRatio > 0.01 && (phase === 'idle' || phase === 'charging') && (
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-1.5 bg-[#141413]/15">
            <div
              className="h-full bg-[#141413] transition-none"
              style={{ width: `${Math.round(chargeRatio * 100)}%` }}
            />
          </div>
        )}
      </motion.div>

      <AnimatePresence mode="wait">
        {phase === 'idle' || phase === 'charging' ? (
          <motion.div
            key="idle-actions"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mt-4 flex items-center gap-3"
          >
            <button
              type="button"
              onClick={onOpenRhythm}
              className={`whitespace-nowrap flex h-12 shrink-0 items-center justify-center rounded-full px-5 text-[14px] font-medium tabular-nums transition-colors ${
                isOverQuota
                  ? 'bg-[var(--clay-tint)] text-[var(--clay-deep)] border border-[var(--clay-border)]'
                  : 'bg-[var(--earth-sage)] text-[var(--ink-primary)] hover:bg-[var(--earth-sage-hover)]'
              }`}
              title="查看今日踪迹"
            >
              今日 {todayCount} / {settings.dailyQuota}
            </button>

            <button
              type="button"
              onPointerDown={beginCharge}
              onPointerUp={cancelCharge}
              onPointerLeave={cancelCharge}
              onPointerCancel={cancelCharge}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && phase === 'idle') {
                  e.preventDefault();
                  startBurn();
                }
              }}
              className="touch-hold-surface relative flex h-12 flex-1 items-center justify-center overflow-hidden rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium tracking-[0.02em] text-[var(--cta-ink)] active:scale-[0.985] transition-transform"
            >
              <span
                className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--clay-primary)]"
                style={{ width: `${Math.round(chargeRatio * 100)}%` }}
              />
              <span className="relative z-10 whitespace-nowrap">
                {phase === 'charging' ? '正在擦火…' : '长按点燃'}
              </span>
            </button>
          </motion.div>
        ) : phase === 'burning' ? (
          burnMode === 'live' ? (
            <motion.div
              key="burn-actions"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="touch-hold-surface mt-4 flex items-center gap-2 rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] p-1.5"
            >
              <button
                type="button"
                onPointerDown={handleInhaleButtonPointerDown}
                onPointerUp={handleInhaleButtonPointerEnd}
                onPointerCancel={handleInhaleButtonPointerEnd}
                onPointerLeave={handleInhaleButtonPointerEnd}
                onLostPointerCapture={handleInhaleButtonPointerEnd}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                    e.preventDefault();
                    startInhale('keyboard');
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    endInhale('keyboard');
                  }
                }}
                onBlur={() => endInhale('keyboard')}
                aria-label="按住吸，松手呼"
                aria-pressed={breathUiLabelMode === 'inhaling'}
                className={`touch-hold-surface relative flex-1 overflow-hidden whitespace-nowrap rounded-full py-2.5 text-[15px] font-medium tracking-[0.06em] transition-colors ${
                  breathUiLabelMode === 'inhaling'
                    ? 'text-[var(--clay-deep)]'
                    : breathUiLabelMode === 'exhaling'
                      ? 'text-[var(--ink-secondary)]'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]'
                }`}
              >
                <span
                  ref={puffFillBarRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 origin-center rounded-full bg-[var(--clay-primary)] will-change-transform"
                  style={{ transform: 'scaleX(0)', opacity: 0 }}
                />
                <span
                  ref={puffUnderlineRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0.5 left-4 right-4 h-[2px] origin-center rounded-full bg-[var(--clay-primary)] will-change-transform"
                  style={{ transform: 'scaleX(0)', opacity: 0 }}
                />
                <span className="relative z-10">
                  {breathUiLabelMode === 'exhaling' ? '呼' : '吸'}
                </span>
              </button>
              <span className="h-4 w-px bg-[var(--paper-hairline)]" aria-hidden="true" />
              <button
                type="button"
                onClick={triggerAshFlick}
                aria-label="抖灰"
                className="touch-hold-surface whitespace-nowrap flex-1 rounded-full py-2.5 text-[15px] font-medium tracking-[0.06em] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] active:scale-[0.97] transition"
              >
                抖
              </button>
              <button
                type="button"
                onClick={() => finishBurn()}
                aria-label="摁灭"
                className="whitespace-nowrap rounded-full bg-[var(--clay-primary)] px-7 py-2.5 text-[15px] font-medium tracking-[0.06em] text-[#FAF9F5] hover:bg-[var(--clay-hover)] active:scale-[0.97] transition"
              >
                灭
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="ritual-whisper"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.24 }}
              className="mt-4 flex h-12 flex-col items-center justify-center gap-2.5 px-6"
              aria-live="polite"
            >
              <div className="h-[2px] w-full max-w-[200px] overflow-hidden rounded-full bg-[var(--paper-hairline)]">
                <span
                  ref={ritualProgressBarRef}
                  className="block h-full w-full origin-left rounded-full bg-[var(--clay-primary)] will-change-transform"
                  style={{ transform: 'scaleX(0.04)' }}
                />
              </div>
              <p className="font-editorial text-[13px] tracking-[0.04em] text-[var(--ink-muted)]">
                一缕青烟，静候余韵落定
              </p>
            </motion.div>
          )
        ) : (
          <motion.div
            key="rest-sheet"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="mt-3.5 rounded-[20px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] p-4 sm:p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-editorial text-[19px] font-medium text-[var(--ink-primary)]">
                慢一点，已记下第 {todayCount} 支
              </h2>
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] text-[var(--ink-muted)] hover:text-[var(--earth-error)] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{undoSecondsLeft > 0 ? `${undoSecondsLeft}s 撤销` : '撤销'}</span>
              </button>
            </div>

            {currentRestEntry && (
              <p className="mt-1 text-[12px] text-[var(--ink-muted)] tabular-nums">
                {currentRestEntry.mode === 'live' ? '陪抽 ' : '微仪式 '}
                {formatDurationChinese(currentRestEntry.durationSec)} · 尼古丁 +{currentRestEntry.nicotineMg}mg · ¥
                {currentRestEntry.costPerStick.toFixed(1)}
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {allTags.map((tag) => {
                const selected = currentRestEntry?.tag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      if (!currentRestEntry) return;
                      onUpdateTag(currentRestEntry.id, selected ? undefined : tag);
                    }}
                    className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors ${
                      selected
                        ? 'border border-[var(--clay-border)] bg-[var(--clay-tint)] font-medium text-[var(--clay-deep)]'
                        : 'border border-transparent bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}

              {!addingTag ? (
                <button
                  type="button"
                  onClick={() => setAddingTag(true)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-[var(--paper-strong)] px-3 py-1.5 text-[12px] text-[var(--ink-muted)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  <span>自定义</span>
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveCustomTag();
                  }}
                  className="inline-flex items-center gap-1.5"
                >
                  <input
                    id="ember-custom-tag-input"
                    name="customTag"
                    type="text"
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    placeholder="如：喝咖啡"
                    maxLength={8}
                    autoFocus
                    className="w-24 rounded-full border border-[var(--paper-strong)] bg-[var(--paper-canvas)] px-3 py-1 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)]"
                  />
                  <button
                    type="submit"
                    className="whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-3 py-1 text-[11.5px] text-[var(--cta-ink)]"
                  >
                    添加
                  </button>
                </form>
              )}
            </div>

            {/* R4 Inline Joined Reflection Note: [放空 · 阳台风很大] + Optional Night Window direct toss */}
            {currentRestEntry && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 rounded-full bg-[var(--paper-recessed)] px-3.5 py-2 text-[12.5px]">
                  {currentRestEntry.tag ? (
                    <>
                      <span className="shrink-0 font-medium text-[var(--clay-deep)]">
                        {currentRestEntry.tag}
                      </span>
                      <span className="shrink-0 text-[var(--ink-faint)]" aria-hidden="true">
                        ·
                      </span>
                    </>
                  ) : null}
                  <input
                    id="ember-rest-note-input"
                    name="restNote"
                    type="text"
                    value={restNoteInput}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRestNoteInput(next);
                      onUpdateNote(currentRestEntry.id, next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleReturnIdle();
                      }
                    }}
                    maxLength={24}
                    placeholder={
                      currentRestEntry.tag
                        ? '顺手记一句此刻心境（如：阳台风很大）'
                        : '此刻一言 · 记一句当下心境（可留空）'
                    }
                    aria-label="此刻一言"
                    className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                </div>

                {onPublishToGlow && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      setTossToGlow((v) => !v);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 py-2 text-left text-[11.5px] transition-colors ${
                      tossToGlow
                        ? 'border-[var(--clay-border)] bg-[var(--clay-tint)] text-[var(--clay-deep)]'
                        : 'border-[var(--paper-hairline)] bg-[var(--paper-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>匿名点亮一扇同城夜窗（仅寄出这句文字）</span>
                    </span>
                    <span
                      className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        tossToGlow ? 'bg-[var(--clay-primary)] justify-end' : 'bg-[var(--paper-strong)] justify-start'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full bg-[var(--paper-surface)]" />
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end border-t border-[var(--paper-hairline)] pt-3">
              <button
                type="button"
                onClick={handleReturnIdle}
                className="whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-5 py-2 text-[13px] font-medium text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] transition-colors"
              >
                {tossToGlow && restNoteInput.trim() ? '完成并点亮夜窗' : '完成'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PauseTimerSheet
        open={timerSheetOpen}
        initialTab={timerSheetTab}
        onClose={() => setTimerSheetOpen(false)}
        nowMs={nowMs}
        sinceLastMs={sinceLastMs}
        targetIntervalMin={settings.targetIntervalMin}
        activeTimer={activePauseTimer}
        completedPauseMin={completedPauseMin}
        celebrationStartedAtMs={celebrationStartedAtMs}
        stopwatch={stopwatch}
        theme={resolvedTheme}
        palette={activePalette}
        reducedMotion={prefersReducedMotion || settings.reducedBoil}
        onStartTimer={handleStartPauseTimer}
        onExtendTimer={handleExtendPauseTimer}
        onCancelTimer={handleCancelPauseTimer}
        onStartStopwatch={handleStartStopwatch}
        onPauseStopwatch={handlePauseStopwatch}
        onLapStopwatch={handleLapStopwatch}
        onResetStopwatch={handleResetStopwatch}
      />
    </div>
  );
}
