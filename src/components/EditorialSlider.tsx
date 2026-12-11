import { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { soundEngine } from '../engine/soundEngine';

export interface SliderMark {
  value: number;
  label: string;
}

interface EditorialSliderProps {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue: (v: number) => string;
  marks?: SliderMark[];
  fineAdjustStep?: number;
  onChange: (value: number) => void;
}

/**
 * Tactile Dieter-Rams × Claude editorial slider:
 * - Matte recessed track with smooth theme-accent fill (`var(--clay-primary)`)
 * - Spring-responsive pebble thumb with subtle halo while dragging
 * - Clickable quick-snap marks + delicate audio detent ticks
 * - Optional ±1 fine nudge buttons (ideal for second-accurate Live Burn duration!)
 */
export function EditorialSlider({
  label,
  description,
  value,
  min,
  max,
  step = 1,
  formatValue,
  marks = [],
  fineAdjustStep,
  onChange,
}: EditorialSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastTickMarkRef = useRef<number>(value);
  const [dragging, setDragging] = useState(false);

  const clampedValue = Math.max(min, Math.min(max, value));
  const pct = ((clampedValue - min) / Math.max(1, max - min)) * 100;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const raw = min + ratio * (max - min);
      const stepped = Math.round((raw - min) / step) * step + min;
      const next = Math.max(min, Math.min(max, stepped));

      if (next !== value) {
        // Gentle mechanical detent tick on noticeable steps or anchor marks
        const tickThreshold = Math.max(step, Math.round((max - min) / 24));
        const hitMark = marks.some((m) => m.value === next);
        if (hitMark || Math.abs(next - lastTickMarkRef.current) >= tickThreshold) {
          lastTickMarkRef.current = next;
          soundEngine.playSliderTick();
        }
        onChange(next);
      }
    },
    [min, max, step, value, marks, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
      setDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, clampedValue + step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, clampedValue - step));
    }
  };

  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">{label}</div>
          {description && <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">{description}</div>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {fineAdjustStep && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playSliderTick();
                onChange(Math.max(min, clampedValue - fineAdjustStep));
              }}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[12px] text-[var(--ink-secondary)] hover:border-[var(--clay-border)] hover:text-[var(--clay-primary)] transition-colors"
              aria-label={`减少${label}`}
            >
              −
            </button>
          )}
          <span
            className="font-editorial min-w-[66px] text-right text-[18px] font-medium tabular-nums transition-colors"
            style={{ color: dragging ? 'var(--clay-primary)' : 'var(--ink-primary)' }}
          >
            {formatValue(clampedValue)}
          </span>
          {fineAdjustStep && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playSliderTick();
                onChange(Math.min(max, clampedValue + fineAdjustStep));
              }}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[12px] text-[var(--ink-secondary)] hover:border-[var(--clay-border)] hover:text-[var(--clay-primary)] transition-colors"
              aria-label={`增加${label}`}
            >
              +
            </button>
          )}
        </div>
      </div>

      {/* Tactile Track & Spring Pebble Thumb */}
      <div className="mt-3.5 px-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={clampedValue}
          aria-valuetext={formatValue(clampedValue)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          className="relative flex h-7 w-full cursor-pointer items-center touch-none select-none focus-visible:outline-none"
        >
          {/* Recessed matte base rail */}
          <div className="relative h-[6px] w-full rounded-full bg-[var(--paper-recessed)]">
            {/* Theme-accent filled progress track */}
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-[background-color] duration-200"
              style={{
                width: `${pct}%`,
                backgroundColor: 'var(--clay-primary)',
              }}
            />

            {/* Subtle tick dots along track for anchor marks */}
            {marks.map((m) => {
              const mPct = ((m.value - min) / Math.max(1, max - min)) * 100;
              const passed = clampedValue >= m.value;
              return (
                <span
                  key={m.value}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors"
                  style={{
                    left: `${mPct}%`,
                    backgroundColor: passed ? 'rgba(255,255,255,0.65)' : 'var(--paper-strong)',
                  }}
                />
              );
            })}
          </div>

          {/* Spring-scaled matte pebble thumb */}
          <motion.div
            animate={{
              scale: dragging ? 1.18 : 1,
            }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            className="pointer-events-none absolute top-1/2 flex h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[2.5px] bg-[var(--paper-surface)] shadow-[0_2px_8px_rgba(0,0,0,0.14)]"
            style={{
              left: `${pct}%`,
              borderColor: 'var(--clay-primary)',
              boxShadow: dragging ? '0 0 0 6px var(--clay-tint), 0 3px 10px rgba(0,0,0,0.16)' : undefined,
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--clay-primary)' }}
            />
          </motion.div>
        </div>

        {/* Clickable Scale Marks */}
        {marks.length > 0 && (
          <div className="relative mt-1 h-4 w-full">
            {marks.map((m, idx) => {
              const mPct = ((m.value - min) / Math.max(1, max - min)) * 100;
              const isExact = clampedValue === m.value;
              const alignClass =
                idx === 0
                  ? 'translate-x-0 text-left'
                  : idx === marks.length - 1
                    ? '-translate-x-full text-right'
                    : '-translate-x-1/2 text-center';
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onChange(m.value);
                  }}
                  style={{ left: `${mPct}%` }}
                  className={`absolute top-0 whitespace-nowrap text-[10.5px] tabular-nums transition-colors ${alignClass} ${
                    isExact
                      ? 'font-medium text-[var(--clay-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface EditorialSlidingTrackProps<T extends string> {
  layoutGroupId: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

/**
 * Spring-animated sliding segmented pill track tinted subtly by the active theme color.
 */
export function EditorialSlidingTrack<T extends string>({
  layoutGroupId,
  value,
  options,
  onChange,
}: EditorialSlidingTrackProps<T>) {
  return (
    <div className="relative inline-flex rounded-full bg-[var(--paper-recessed)] p-1 text-[12.5px]">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              if (!active) soundEngine.playSliderTick();
              onChange(opt.value);
            }}
            className="relative z-10 whitespace-nowrap rounded-full px-3.5 py-1 transition-colors"
            style={{
              color: active ? 'var(--clay-deep)' : 'var(--ink-muted)',
              fontWeight: active ? 500 : 400,
            }}
          >
            {active && (
              <motion.span
                layoutId={layoutGroupId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-full border bg-[var(--paper-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                style={{ borderColor: 'var(--clay-border)' }}
              />
            )}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
