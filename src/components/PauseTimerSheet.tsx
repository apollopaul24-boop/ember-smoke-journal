import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import {
  computeIdealRemainingMin,
  evaluatePauseTimer,
  formatElapsedPrecise,
  type ActivePauseTimer,
} from '../engine/pauseTimer';
import { formatDurationClock, formatTimeHHMM } from '../utils/analytics';
import { soundEngine } from '../engine/soundEngine';
import { EditorialSlider } from './EditorialSlider';
import { PocketWatchClock } from './PocketWatchClock';

const QUICK_MINUTES = [5, 10, 15, 30] as const;

interface PauseTimerSheetProps {
  open: boolean;
  onClose: () => void;
  nowMs: number;
  sinceLastMs: number | null;
  targetIntervalMin: number;
  activeTimer: ActivePauseTimer | null;
  completedPauseMin: number | null;
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  reducedMotion: boolean;
  onStartTimer: (durationMin: number) => void;
  onExtendTimer: (extraMin: number) => void;
  onCancelTimer: () => void;
}

export function PauseTimerSheet({
  open,
  onClose,
  nowMs,
  sinceLastMs,
  targetIntervalMin,
  activeTimer,
  completedPauseMin,
  theme,
  palette,
  reducedMotion,
  onStartTimer,
  onExtendTimer,
  onCancelTimer,
}: PauseTimerSheetProps) {
  const [selectedMin, setSelectedMin] = useState(15);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const timerStatus = activeTimer ? evaluatePauseTimer(activeTimer, nowMs) : null;
  const isRunning = Boolean(timerStatus && !timerStatus.isFinished);
  const idealRemainingMin = computeIdealRemainingMin(sinceLastMs, targetIntervalMin);
  const intervalProgress =
    sinceLastMs !== null && targetIntervalMin > 0
      ? Math.min(1, Math.max(0, sinceLastMs / (targetIntervalMin * 60000)))
      : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pause-timer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--backdrop-scrim)] backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-timer-title"
        >
          <motion.div
            key="pause-timer-sheet"
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="pb-safe w-full max-w-[430px] rounded-t-[26px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-5 pt-5 pb-6 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.28)] sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="pause-timer-title"
                  className="font-editorial text-[21px] font-medium leading-tight text-[var(--ink-primary)]"
                >
                  静候片刻 · <span className="italic font-normal text-[var(--ink-secondary)]">Pause</span>
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                  {isRunning ? '顺应真实时间缓步走表，随时可自由决定' : '给烟瘾一点退潮的时间，不必苛责自己'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭计时面板"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Precision C1 Pocket Watch Art Tile */}
            <div className="mt-4 flex flex-col items-center rounded-[20px] bg-[var(--paper-oatmeal)] px-5 py-5 text-center">
              <PocketWatchClock
                size={124}
                theme={theme}
                palette={palette}
                activeTimer={activeTimer}
                intervalProgress={intervalProgress}
                reducedMotion={reducedMotion}
              />

              {isRunning && timerStatus && activeTimer ? (
                <div className="mt-3">
                  <div className="font-editorial text-[38px] leading-none font-medium tabular-nums tracking-[-0.02em] text-[var(--ink-primary)]">
                    {formatDurationClock(timerStatus.remainingSec)}
                  </div>
                  <p className="mt-2 text-[12px] tabular-nums text-[var(--ink-secondary)]">
                    预计 {formatTimeHHMM(activeTimer.endsAtMs)} 完成 · 正在缓冲这阵烟瘾
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  {sinceLastMs !== null ? (
                    <>
                      <div className="text-[11.5px] text-[var(--ink-muted)]">距上一根已过</div>
                      <div className="mt-1 font-editorial text-[34px] leading-none font-medium tabular-nums tracking-[-0.02em] text-[var(--ink-primary)]">
                        {formatElapsedPrecise(sinceLastMs)}
                      </div>
                      <p className="mt-2 text-[12px] text-[var(--ink-secondary)]">
                        {idealRemainingMin !== null
                          ? `距理想间隔（${targetIntervalMin} 分）还差 ${idealRemainingMin} 分钟`
                          : `已达到理想间隔（${targetIntervalMin} 分）· 节奏很从容`}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="font-editorial text-[24px] leading-tight font-medium text-[var(--ink-primary)]">
                        此刻很安静
                      </div>
                      <p className="mt-1.5 text-[12px] text-[var(--ink-secondary)]">
                        开启一段倒计时，陪自己稳稳度过想点烟的念头
                      </p>
                    </>
                  )}

                  {completedPauseMin !== null && (
                    <div className="mt-3 inline-flex items-center rounded-full border border-[var(--clay-border)] bg-[var(--clay-tint)] px-3 py-1 text-[11.5px] font-medium text-[var(--clay-deep)]">
                      已稳稳度过 {completedPauseMin} 分钟 · 此刻更从容
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Controls */}
            {isRunning ? (
              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onExtendTimer(5);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] py-2.5 text-[13.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--clay-border)] hover:bg-[var(--clay-tint)] active:scale-[0.98] transition"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                  <span>再延 5 分钟</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onCancelTimer();
                  }}
                  className="flex-1 whitespace-nowrap rounded-full bg-[var(--paper-recessed)] py-2.5 text-[13.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--earth-error)] active:scale-[0.98] transition"
                >
                  结束倒计时
                </button>
              </div>
            ) : (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {QUICK_MINUTES.map((mins) => {
                    const active = selectedMin === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          soundEngine.playSliderTick();
                          setSelectedMin(mins);
                        }}
                        className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] tabular-nums transition-colors ${
                          active
                            ? 'border border-[var(--clay-border)] bg-[var(--clay-tint)] font-medium text-[var(--clay-deep)]'
                            : 'border border-transparent bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                        }`}
                      >
                        {mins} 分
                      </button>
                    );
                  })}

                  {idealRemainingMin !== null && idealRemainingMin <= 180 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        setSelectedMin(idealRemainingMin);
                      }}
                      className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] tabular-nums transition-colors ${
                        selectedMin === idealRemainingMin
                          ? 'border border-[var(--clay-border)] bg-[var(--clay-tint)] font-medium text-[var(--clay-deep)]'
                          : 'border border-dashed border-[var(--clay-border)] bg-transparent text-[var(--clay-deep)] hover:bg-[var(--clay-tint)]'
                      }`}
                    >
                      距理想间隔 · {idealRemainingMin}分
                    </button>
                  )}
                </div>

                <div className="mt-1">
                  <EditorialSlider
                    label="自定义静候时长"
                    value={Math.min(60, selectedMin)}
                    min={1}
                    max={60}
                    step={1}
                    formatValue={() => `${selectedMin} 分钟`}
                    marks={[
                      { value: 5, label: '5分' },
                      { value: 15, label: '15分' },
                      { value: 30, label: '30分' },
                      { value: 45, label: '45分' },
                      { value: 60, label: '60分' },
                    ]}
                    onChange={(v) => setSelectedMin(v)}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onStartTimer(selectedMin);
                    onClose();
                  }}
                  className="mt-2 flex h-12 w-full items-center justify-center rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium tracking-[0.02em] text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] active:scale-[0.985] transition"
                >
                  开始静候 · {selectedMin} 分钟
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
