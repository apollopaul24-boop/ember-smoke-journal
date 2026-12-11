import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flag, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import {
  computeIdealRemainingMin,
  evaluatePauseTimer,
  formatElapsedPrecise,
  type ActivePauseTimer,
} from '../engine/pauseTimer';
import {
  formatStopwatchTenth,
  getStopwatchElapsedMs,
  isStopwatchRunning,
  type StopwatchState,
} from '../engine/stopwatch';
import { formatDurationClock, formatTimeHHMM } from '../utils/analytics';
import { soundEngine } from '../engine/soundEngine';
import { EditorialSlider, EditorialSlidingTrack } from './EditorialSlider';
import { PocketWatchClock } from './PocketWatchClock';

const QUICK_MINUTES = [5, 10, 15, 30] as const;

export type TimerSheetTab = 'countdown' | 'stopwatch';

interface PauseTimerSheetProps {
  open: boolean;
  initialTab?: TimerSheetTab;
  onClose: () => void;
  nowMs: number;
  sinceLastMs: number | null;
  targetIntervalMin: number;
  activeTimer: ActivePauseTimer | null;
  completedPauseMin: number | null;
  celebrationStartedAtMs?: number | null;
  stopwatch: StopwatchState;
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  reducedMotion: boolean;
  onStartTimer: (durationMin: number) => void;
  onExtendTimer: (extraMin: number) => void;
  onCancelTimer: () => void;
  onStartStopwatch: () => void;
  onPauseStopwatch: () => void;
  onLapStopwatch: () => void;
  onResetStopwatch: () => void;
}

export function PauseTimerSheet({
  open,
  initialTab = 'countdown',
  onClose,
  nowMs,
  sinceLastMs,
  targetIntervalMin,
  activeTimer,
  completedPauseMin,
  celebrationStartedAtMs = null,
  stopwatch,
  theme,
  palette,
  reducedMotion,
  onStartTimer,
  onExtendTimer,
  onCancelTimer,
  onStartStopwatch,
  onPauseStopwatch,
  onLapStopwatch,
  onResetStopwatch,
}: PauseTimerSheetProps) {
  const [selectedMin, setSelectedMin] = useState(15);
  const [tab, setTab] = useState<TimerSheetTab>(initialTab);
  const [liveTickMs, setLiveTickMs] = useState(() => Date.now());

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setLiveTickMs(Date.now());
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const swRunning = isStopwatchRunning(stopwatch);

  // Smooth ~20fps readout tick while stopwatch tab is visibly running so 0.1s digits stay silky
  useEffect(() => {
    if (!open || tab !== 'stopwatch' || !swRunning) return;
    let rafId = 0;
    let lastUpdate = 0;
    const step = (ts: number) => {
      if (ts - lastUpdate >= 45) {
        lastUpdate = ts;
        setLiveTickMs(Date.now());
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, tab, swRunning]);

  const effectiveNowMs = tab === 'stopwatch' && swRunning ? Math.max(nowMs, liveTickMs) : nowMs;
  const swElapsedMs = getStopwatchElapsedMs(stopwatch, effectiveNowMs);
  const swFormatted = formatStopwatchTenth(swElapsedMs);
  const [swMain, swTenth] = swFormatted.split('.');

  const timerStatus = activeTimer ? evaluatePauseTimer(activeTimer, nowMs) : null;
  const isCountdownRunning = Boolean(timerStatus && !timerStatus.isFinished);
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
            className="pb-safe max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[26px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-5 pt-5 pb-6 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.28)] sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="pause-timer-title"
                  className="font-editorial text-[21px] font-medium leading-tight text-[var(--ink-primary)]"
                >
                  {tab === 'stopwatch' ? (
                    <>
                      秒表计时 · <span className="italic font-normal text-[var(--ink-secondary)]">Chronograph</span>
                    </>
                  ) : (
                    <>
                      静候片刻 · <span className="italic font-normal text-[var(--ink-secondary)]">Pause</span>
                    </>
                  )}
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                  {tab === 'stopwatch'
                    ? '60 格手绘机械秒表盘 · 精确至 0.1 秒，后台不丢秒'
                    : isCountdownRunning
                      ? '顺应真实时间缓步走表，随时可自由决定'
                      : '给烟瘾一点退潮的时间，不必苛责自己'}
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

            {/* Dual Mode Switcher: 倒计时 | 秒表 */}
            <div className="mt-3.5 flex justify-center">
              <EditorialSlidingTrack<TimerSheetTab>
                layoutGroupId="pocket-watch-mode"
                value={tab}
                options={[
                  { value: 'countdown', label: isCountdownRunning ? '倒计时 · 运行中' : '倒计时' },
                  { value: 'stopwatch', label: swRunning ? '秒表 · 计时中' : '秒表' },
                ]}
                onChange={(next) => {
                  soundEngine.playSliderTick();
                  setTab(next);
                  setLiveTickMs(Date.now());
                }}
              />
            </div>

            {/* Live Precision C1 Pocket Watch Art Tile */}
            <div className="mt-4 flex flex-col items-center rounded-[20px] bg-[var(--paper-oatmeal)] px-5 py-5 text-center">
              <PocketWatchClock
                size={126}
                theme={theme}
                palette={palette}
                displayMode={tab}
                activeTimer={activeTimer}
                stopwatch={stopwatch}
                intervalProgress={intervalProgress}
                celebrationStartedAtMs={celebrationStartedAtMs}
                reducedMotion={reducedMotion}
              />

              {tab === 'stopwatch' ? (
                <div className="mt-3">
                  <div
                    className="font-editorial text-[40px] leading-none font-medium tabular-nums tracking-[-0.02em] text-[var(--ink-primary)]"
                    aria-live="off"
                  >
                    <span>{swMain}</span>
                    <span className="text-[28px] text-[var(--clay-primary)]">.{swTenth}</span>
                  </div>
                  <p className="mt-2 text-[12px] text-[var(--ink-secondary)]">
                    {swRunning
                      ? '顺时针精准走秒中 · 可随时计次或收起后台继续'
                      : swElapsedMs > 0
                        ? `已暂停 · 共记录 ${stopwatch.laps.length} 次分段`
                        : '轻点开始，精确感知每一秒的流逝'}
                  </p>
                </div>
              ) : isCountdownRunning && timerStatus && activeTimer ? (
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

            {/* Bottom Controls */}
            {tab === 'stopwatch' ? (
              <div className="mt-4">
                {swRunning ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        onLapStopwatch();
                      }}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] text-[14px] font-medium text-[var(--ink-primary)] hover:border-[var(--clay-border)] hover:bg-[var(--clay-tint)] active:scale-[0.98] transition"
                    >
                      <Flag className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                      <span>计次</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        onPauseStopwatch();
                      }}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--clay-primary)] text-[14px] font-medium text-[#FAF9F5] hover:bg-[var(--clay-hover)] active:scale-[0.98] transition"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>暂停</span>
                    </button>
                  </div>
                ) : swElapsedMs > 0 ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        onResetStopwatch();
                      }}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--paper-recessed)] text-[14px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>归零</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        onStartStopwatch();
                      }}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--cta-bg)] text-[14px] font-medium text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] active:scale-[0.98] transition"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>继续</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      onStartStopwatch();
                    }}
                    className="inline-flex h-12 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium tracking-[0.02em] text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] active:scale-[0.985] transition"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>开始秒表</span>
                  </button>
                )}

                {stopwatch.laps.length > 0 && (
                  <div className="mt-4 rounded-[16px] border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-3.5 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                      <span>计次记录</span>
                      <span>分段 / 累计</span>
                    </div>
                    <ul className="max-h-32 divide-y divide-[var(--paper-hairline)]/70 overflow-y-auto text-[12.5px] tabular-nums">
                      {[...stopwatch.laps].reverse().map((lap) => (
                        <li key={lap.index} className="flex items-center justify-between py-1.5">
                          <span className="text-[var(--ink-muted)]">
                            #{String(lap.index).padStart(2, '0')}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="text-[var(--clay-deep)]">
                              +{formatStopwatchTenth(lap.splitMs)}
                            </span>
                            <span className="font-medium text-[var(--ink-primary)]">
                              {formatStopwatchTenth(lap.totalMs)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : isCountdownRunning ? (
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
