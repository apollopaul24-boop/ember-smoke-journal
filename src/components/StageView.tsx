import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, RotateCcw } from 'lucide-react';
import type { BurnMode, EmberSettings, SmokeEntry, StagePhase } from '../types/ember';
import {
  DEFAULT_CONTEXT_TAGS,
  computeSinceLastMs,
  formatDurationChinese,
  formatDurationClock,
  formatDurationCompact,
  getTimeGreeting,
} from '../utils/analytics';
import { renderBurnStage, spawnAshBurst, type BurnCanvasState } from '../engine/burnCanvas';
import { soundEngine } from '../engine/soundEngine';

interface StageViewProps {
  entries: SmokeEntry[];
  todayEntries: SmokeEntry[];
  settings: EmberSettings;
  onLogComplete: (params: { durationSec: number; mode: BurnMode }) => SmokeEntry;
  onUpdateTag: (id: string, tag: string | undefined) => void;
  onUndoEntry: (id: string) => void;
  onAddCustomTag: (tag: string) => void;
  onChangeMode: (mode: BurnMode) => void;
  onOpenRhythm: () => void;
}

const CHARGE_DURATION_MS = 560;
const RITUAL_DURATION_SEC = 2.8;

export function StageView({
  entries,
  todayEntries,
  settings,
  onLogComplete,
  onUpdateTag,
  onUndoEntry,
  onAddCustomTag,
  onChangeMode,
  onOpenRhythm,
}: StageViewProps) {
  const [phase, setPhase] = useState<StagePhase>('idle');
  const [burnMode, setBurnMode] = useState<BurnMode>(settings.defaultMode);
  const [chargeRatio, setChargeRatio] = useState(0);
  const [burnElapsedSec, setBurnElapsedSec] = useState(0);
  const [lastLoggedEntry, setLastLoggedEntry] = useState<SmokeEntry | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [addingTag, setAddingTag] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasSizeRef = useRef({ w: 340, h: 360 });
  const dragOriginXRef = useRef<number | null>(null);
  const lastAutoAshMarkRef = useRef(0);
  const burnStartMsRef = useRef<number>(0);
  const chargeStartMsRef = useRef<number | null>(null);
  const isChargingRef = useRef(false);
  const burnCompletedRef = useRef(false);

  const engineRef = useRef<BurnCanvasState>({
    phase: 'idle',
    chargeProgress: 0,
    burnProgress: 0,
    puffEnergy: 0,
    shakeOffset: 0,
    windBias: 0,
    ashParticles: [],
    puffWaves: [],
    reducedMotion: false,
    timeSec: 0,
    restElapsedSec: 0,
  });

  // Keep burnMode synced when user changes defaultMode in settings while idle
  useEffect(() => {
    if (phase === 'idle') {
      setBurnMode(settings.defaultMode);
    }
  }, [settings.defaultMode, phase]);

  // Observe system prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Live clock tick every 15s for the warm greeting interval
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Sync flags into mutable animation state ref
  useEffect(() => {
    engineRef.current.phase = phase;
    engineRef.current.reducedMotion = prefersReducedMotion || settings.reducedBoil;
  }, [phase, prefersReducedMotion, settings.reducedBoil]);

  // Countdown for the 3-second gentle Undo cue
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

  // Keep lastLoggedEntry fresh if tag gets updated
  const currentRestEntry = useMemo(() => {
    if (!lastLoggedEntry) return null;
    return entries.find((e) => e.id === lastLoggedEntry.id) ?? lastLoggedEntry;
  }, [entries, lastLoggedEntry]);

  const finishBurn = useCallback(
    (forcedElapsedSec?: number) => {
      if (burnCompletedRef.current) return;
      burnCompletedRef.current = true;
      soundEngine.playStubOut();
      const elapsed =
        forcedElapsedSec ??
        Math.max(
          burnMode === 'ritual' ? Math.round(RITUAL_DURATION_SEC) : 1,
          Math.round((performance.now() - burnStartMsRef.current) / 1000)
        );
      const created = onLogComplete({ durationSec: elapsed, mode: burnMode });
      setLastLoggedEntry(created);
      engineRef.current.restElapsedSec = 0;
      engineRef.current.burnProgress = 1;
      setPhase('resting');
      setNowMs(Date.now());
    },
    [burnMode, onLogComplete]
  );

  const startBurn = useCallback(() => {
    burnCompletedRef.current = false;
    isChargingRef.current = false;
    chargeStartMsRef.current = null;
    setChargeRatio(0);
    setBurnElapsedSec(0);
    lastAutoAshMarkRef.current = 0;
    burnStartMsRef.current = performance.now();

    const eng = engineRef.current;
    eng.phase = 'burning';
    eng.chargeProgress = 0;
    eng.burnProgress = 0.04;
    eng.puffEnergy = 0.9;
    eng.ashParticles = [];
    eng.puffWaves = [{ age: 0, strength: 1 }];
    soundEngine.playIgniteSpark();
    setPhase('burning');
  }, []);

  const triggerPuff = useCallback(() => {
    if (engineRef.current.phase !== 'burning') return;
    soundEngine.playPuffCrackle();
    engineRef.current.puffEnergy = 1;
    engineRef.current.puffWaves.push({ age: 0, strength: 1.0 });
    if (burnMode === 'live') {
      engineRef.current.burnProgress = Math.min(0.96, engineRef.current.burnProgress + 0.032);
    }
  }, [burnMode]);

  const triggerAshFlick = useCallback(() => {
    if (engineRef.current.phase !== 'burning') return;
    soundEngine.playAshTap();
    engineRef.current.shakeOffset = (Math.random() > 0.5 ? 1 : -1) * 7.5;
    const { w, h } = canvasSizeRef.current;
    const burst = spawnAshBurst(w, h, engineRef.current.burnProgress, 6);
    engineRef.current.ashParticles.push(...burst);
  }, []);

  // Optional subtle phone shake to flick ash while in Live Burn mode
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

  // ResizeObserver keeps Canvas crisp at devicePixelRatio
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

  // Main 60fps Canvas Loop (Silk Physics + 7Hz Line Boil)
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastClockSec = -1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
      lastFrameMs = now;

      const eng = engineRef.current;
      eng.timeSec += dt;

      // 1. Charge-to-ignite progression
      if (isChargingRef.current && chargeStartMsRef.current !== null) {
        const ratio = Math.min(1, (now - chargeStartMsRef.current) / CHARGE_DURATION_MS);
        eng.chargeProgress = ratio;
        setChargeRatio(ratio);
        if (ratio >= 1) {
          startBurn();
        }
      } else if (eng.phase === 'idle' && eng.chargeProgress > 0) {
        eng.chargeProgress = Math.max(0, eng.chargeProgress - dt * 4.5);
        setChargeRatio(eng.chargeProgress);
      }

      // 2. Active burn progression, smoke waves, recoil damping, gravity ash
      if (eng.phase === 'burning') {
        const elapsedSec = (now - burnStartMsRef.current) / 1000;
        const wholeSec = Math.floor(elapsedSec);
        if (wholeSec !== lastClockSec) {
          lastClockSec = wholeSec;
          setBurnElapsedSec(wholeSec);
        }

        const totalTargetSec = burnMode === 'ritual' ? RITUAL_DURATION_SEC : settings.liveDurationMin * 60;
        const timeProg = Math.min(1, elapsedSec / totalTargetSec);
        eng.burnProgress = Math.max(eng.burnProgress, timeProg);

        // Auto micro ash drops at 38% and 74% during ritual so user always sees gravity ash!
        if (
          (eng.burnProgress > 0.38 && lastAutoAshMarkRef.current < 1) ||
          (eng.burnProgress > 0.74 && lastAutoAshMarkRef.current < 2)
        ) {
          lastAutoAshMarkRef.current += 1;
          const { w, h } = canvasSizeRef.current;
          eng.ashParticles.push(...spawnAshBurst(w, h, eng.burnProgress, 3));
        }

        if (eng.burnProgress >= 0.995) {
          finishBurn(burnMode === 'ritual' ? Math.round(RITUAL_DURATION_SEC) : Math.round(elapsedSec));
        }
      } else if (eng.phase === 'resting') {
        eng.restElapsedSec += dt;
      }

      // Smooth physical decays
      eng.puffEnergy = Math.max(0, eng.puffEnergy - dt * 1.45);
      eng.shakeOffset *= Math.pow(0.001, dt);
      if (Math.abs(eng.shakeOffset) < 0.08) eng.shakeOffset = 0;
      if (dragOriginXRef.current === null) {
        eng.windBias *= Math.pow(0.08, dt);
        if (Math.abs(eng.windBias) < 0.005) eng.windBias = 0;
      }

      // Update puff waves travelling up the continuous ink ribbon
      for (let i = eng.puffWaves.length - 1; i >= 0; i--) {
        eng.puffWaves[i].age += dt;
        eng.puffWaves[i].strength *= Math.pow(0.45, dt);
        if (eng.puffWaves[i].age > 2.3) {
          eng.puffWaves.splice(i, 1);
        }
      }

      // Update falling gravity ash dashes
      const { h } = canvasSizeRef.current;
      for (let i = eng.ashParticles.length - 1; i >= 0; i--) {
        const p = eng.ashParticles[i];
        p.vy += 175 * dt; // soft paper-ash gravity
        p.vx *= Math.pow(0.42, dt);
        p.x += (p.vx + eng.windBias * 28) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        p.alpha -= dt * 0.58;
        if (p.alpha <= 0.02 || p.y > h + 24) {
          eng.ashParticles.splice(i, 1);
        }
      }

      // Render frame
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
  }, [burnMode, finishBurn, settings.liveDurationMin, startBurn]);

  // Press-and-hold handlers (works seamlessly on both desktop mouse & mobile touch)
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

  // Pointer interactions directly on the A2 art stage
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'idle') {
      beginCharge();
    } else if (phase === 'burning') {
      dragOriginXRef.current = e.clientX;
      triggerPuff();
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'burning' && dragOriginXRef.current !== null) {
      const dx = e.clientX - dragOriginXRef.current;
      engineRef.current.windBias = Math.max(-1, Math.min(1, dx / 95));
    }
  };

  const handleCanvasPointerUp = () => {
    dragOriginXRef.current = null;
    if (phase === 'charging') {
      cancelCharge();
    }
  };

  const handleUndo = () => {
    if (!currentRestEntry) return;
    onUndoEntry(currentRestEntry.id);
    setLastLoggedEntry(null);
    setPhase('idle');
  };

  const handleReturnIdle = () => {
    setAddingTag(false);
    setCustomTagInput('');
    setLastLoggedEntry(null);
    setPhase('idle');
  };

  const handleSaveCustomTag = () => {
    const clean = customTagInput.trim();
    if (!clean || !currentRestEntry) return;
    onAddCustomTag(clean);
    onUpdateTag(currentRestEntry.id, clean);
    setCustomTagInput('');
    setAddingTag(false);
  };

  const sinceLastMs = computeSinceLastMs(entries, nowMs);
  const greeting = getTimeGreeting(nowMs);
  const todayCount = todayEntries.length;
  const isOverQuota = todayCount > settings.dailyQuota;
  const allTags = useMemo(
    () => [...DEFAULT_CONTEXT_TAGS, ...settings.customTags.filter((t) => !(DEFAULT_CONTEXT_TAGS as readonly string[]).includes(t))],
    [settings.customTags]
  );

  const stageHeightClass =
    phase === 'burning'
      ? 'h-[410px] sm:h-[455px]'
      : phase === 'resting'
        ? 'h-[268px] sm:h-[300px]'
        : 'h-[322px] sm:h-[364px]';

  return (
    <div className="flex flex-col w-full">
      {/* TOP EDITORIAL HEADER — adapts cleanly between Idle, Burning, and Resting */}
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
            <h1 className="font-editorial text-[25px] sm:text-[30px] leading-[1.32] font-medium tracking-[-0.015em] text-[#1F1E1D]">
              {greeting}，
              <br />
              {sinceLastMs !== null ? (
                <>
                  距上一根已过{' '}
                  <span className="tabular-nums text-[#1F1E1D]">{formatDurationCompact(sinceLastMs)}</span>
                </>
              ) : (
                <span>此刻很安静</span>
              )}
            </h1>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <p className="text-[12.5px] text-[#8C867C]">
                {isOverQuota
                  ? `今日已达 ${todayCount} / ${settings.dailyQuota} 支 · 下一根不妨多停片刻`
                  : sinceLastMs === null
                    ? '长按画布或下方按钮，开启一次克制记录'
                    : `建议间隔 ${settings.targetIntervalMin} 分钟 · 慢慢拉长节奏`}
              </p>
              {/* Dual-Speed Mode Quick Switch */}
              <div
                className="inline-flex shrink-0 items-center rounded-full bg-[#F2EFE9] p-0.5 text-[11px]"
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
                      ? 'bg-white text-[#1F1E1D] font-medium shadow-[0_1px_2px_rgba(31,30,29,0.06)]'
                      : 'text-[#8C867C] hover:text-[#1F1E1D]'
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
                      ? 'bg-white text-[#1F1E1D] font-medium shadow-[0_1px_2px_rgba(31,30,29,0.06)]'
                      : 'text-[#8C867C] hover:text-[#1F1E1D]'
                  }`}
                >
                  陪抽
                </button>
              </div>
            </div>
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
            <div className="flex items-center gap-2 text-[14px] font-medium text-[#1F1E1D]">
              <span className="inline-block h-2 w-2 rounded-full bg-[#D97757] animate-pulse" />
              <span>{burnMode === 'live' ? '燃 · 陪抽慢燃' : '燃 · 慢燃微仪式'}</span>
            </div>
            <div className="tabular-nums text-[15px] font-medium text-[#1F1E1D]">
              {formatDurationClock(burnElapsedSec)}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="rest-header"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mb-2.5 flex items-center justify-between px-0.5"
          >
            <span className="text-[12.5px] text-[#8C867C]">余韵已落定</span>
            <button
              type="button"
              onClick={handleReturnIdle}
              className="whitespace-nowrap text-[12.5px] font-medium text-[#5C5852] hover:text-[#1F1E1D] transition-colors"
            >
              返回主舞台
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CENTRAL ANTHROPIC FLAT MATTE ART TILE STAGE (Live 60fps Canvas 2D) */}
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        role="region"
        aria-label={
          phase === 'burning'
            ? '燃烧画布：轻点吸一口，左右轻滑拂动青烟'
            : phase === 'resting'
              ? '余烬归档画布'
              : '待燃画布：长按点燃'
        }
        className={`relative w-full overflow-hidden rounded-[24px] select-none touch-none transition-[height] duration-300 ${stageHeightClass} ${
          phase === 'idle' || phase === 'charging'
            ? 'bg-[#D88469] cursor-pointer'
            : phase === 'burning'
              ? 'bg-[#F1EDE4] cursor-pointer'
              : 'bg-[#E3BEB2]'
        }`}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* Subtle tactile hint inside canvas corner only when burning */}
        {phase === 'burning' && (
          <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center">
            <span className="rounded-full bg-[#FAF9F5]/80 px-3 py-1 text-[11px] text-[#5C5852]">
              轻点画布深吸 · 左右轻滑拂烟
            </span>
          </div>
        )}

        {/* Charging progress whisper bar along bottom edge of dusty terracotta tile */}
        {chargeRatio > 0.01 && (phase === 'idle' || phase === 'charging') && (
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-1.5 bg-[#141413]/12">
            <div
              className="h-full bg-[#141413] transition-none"
              style={{ width: `${Math.round(chargeRatio * 100)}%` }}
            />
          </div>
        )}
      </motion.div>

      {/* BOTTOM ACTION AREA — switches cleanly by phase */}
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
            {/* Concept A2 Matte Sage Quota Pill */}
            <button
              type="button"
              onClick={onOpenRhythm}
              className={`whitespace-nowrap flex h-12 shrink-0 items-center justify-center rounded-full px-5 text-[14px] font-medium tabular-nums transition-colors ${
                isOverQuota
                  ? 'bg-[#FAF0EB] text-[#A84E30] border border-[#E8C3B3]'
                  : 'bg-[#C9D2C4] text-[#1F1E1D] hover:bg-[#BEC9B8]'
              }`}
              title="查看今日节律"
            >
              今日 {todayCount} / {settings.dailyQuota}
            </button>

            {/* Concept A2 Solid Charcoal Hold-to-Light Pill */}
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
              className="relative flex h-12 flex-1 items-center justify-center overflow-hidden rounded-full bg-[#1F1E1D] px-6 text-[14.5px] font-medium tracking-[0.02em] text-[#FAF9F5] active:scale-[0.985] transition-transform"
            >
              {/* Smooth matte terracotta charge fill */}
              <span
                className="pointer-events-none absolute inset-y-0 left-0 bg-[#D97757]"
                style={{ width: `${Math.round(chargeRatio * 100)}%` }}
              />
              <span className="relative z-10 whitespace-nowrap">
                {phase === 'charging' ? '正在擦火…' : '长按点燃'}
              </span>
            </button>
          </motion.div>
        ) : phase === 'burning' ? (
          <motion.div
            key="burn-actions"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mt-4 flex items-center gap-2.5 rounded-full border border-[#E6E1D6] bg-white p-1.5"
          >
            <button
              type="button"
              onClick={triggerPuff}
              className="whitespace-nowrap flex-1 rounded-full py-2.5 text-[13.5px] font-medium text-[#1F1E1D] hover:bg-[#F2EFE9] active:scale-[0.98] transition"
            >
              轻点深吸
            </button>
            <span className="h-4 w-px bg-[#E6E1D6]" aria-hidden="true" />
            <button
              type="button"
              onClick={triggerAshFlick}
              className="whitespace-nowrap flex-1 rounded-full py-2.5 text-[13.5px] font-medium text-[#5C5852] hover:bg-[#F2EFE9] active:scale-[0.98] transition"
            >
              轻触抖灰
            </button>
            <button
              type="button"
              onClick={() => finishBurn()}
              className="whitespace-nowrap rounded-full bg-[#D97757] px-5 py-2.5 text-[13.5px] font-medium text-[#FAF9F5] hover:bg-[#C15F3C] active:scale-[0.98] transition"
            >
              摁灭
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="rest-sheet"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="mt-3.5 rounded-[20px] border border-[#E6E1D6] bg-white p-4 sm:p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-editorial text-[19px] font-medium text-[#1F1E1D]">
                慢一点，已记下第 {todayCount} 支
              </h2>
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] text-[#8C867C] hover:text-[#B5453A] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{undoSecondsLeft > 0 ? `${undoSecondsLeft}s 撤销` : '撤销'}</span>
              </button>
            </div>

            {currentRestEntry && (
              <p className="mt-1 text-[12px] text-[#8C867C] tabular-nums">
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
                        ? 'border border-[#E8C3B3] bg-[#FAF0EB] font-medium text-[#C15F3C]'
                        : 'border border-transparent bg-[#F2EFE9] text-[#5C5852] hover:bg-[#EBE7DF]'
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
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-[#D5CEC0] px-3 py-1.5 text-[12px] text-[#8C867C] hover:border-[#8C867C] hover:text-[#1F1E1D] transition-colors"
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
                    type="text"
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    placeholder="如：喝咖啡"
                    maxLength={8}
                    autoFocus
                    className="w-24 rounded-full border border-[#D5CEC0] bg-[#FAF9F5] px-3 py-1 text-[12px] text-[#1F1E1D] placeholder:text-[#B5AFA4]"
                  />
                  <button
                    type="submit"
                    className="whitespace-nowrap rounded-full bg-[#1F1E1D] px-3 py-1 text-[11.5px] text-[#FAF9F5]"
                  >
                    添加
                  </button>
                </form>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end border-t border-[#E6E1D6] pt-3">
              <button
                type="button"
                onClick={handleReturnIdle}
                className="whitespace-nowrap rounded-full bg-[#1F1E1D] px-5 py-2 text-[13px] font-medium text-[#FAF9F5] hover:bg-[#33312F] transition-colors"
              >
                完成
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
