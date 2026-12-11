export const PAUSE_TIMER_STORAGE_KEY = 'ember_pause_timer_v1';

export interface ActivePauseTimer {
  startedAtMs: number;
  durationSec: number;
  endsAtMs: number;
}

export interface PauseTimerStatus {
  elapsedMs: number;
  remainingMs: number;
  remainingSec: number;
  /** 0 at start -> 1 at completion */
  elapsedRatio: number;
  /** 1 at start -> 0 at completion */
  remainingRatio: number;
  isFinished: boolean;
  completedAtMs: number;
}

export function createPauseTimer(durationMin: number, nowMs: number = Date.now()): ActivePauseTimer {
  const clampedMin = Math.max(1, Math.min(180, Math.round(durationMin)));
  const durationSec = clampedMin * 60;
  return {
    startedAtMs: nowMs,
    durationSec,
    endsAtMs: nowMs + durationSec * 1000,
  };
}

export function extendPauseTimer(
  timer: ActivePauseTimer,
  extraMin: number,
  nowMs: number = Date.now()
): ActivePauseTimer {
  const extraSec = Math.max(60, Math.round(extraMin) * 60);
  const baseEnd = Math.max(nowMs, timer.endsAtMs);
  const nextEnd = baseEnd + extraSec * 1000;
  const totalSec = Math.min(180 * 60, Math.round((nextEnd - timer.startedAtMs) / 1000));
  return {
    startedAtMs: timer.startedAtMs,
    durationSec: Math.max(timer.durationSec, totalSec),
    endsAtMs: timer.startedAtMs + Math.max(timer.durationSec, totalSec) * 1000,
  };
}

export function evaluatePauseTimer(
  timer: ActivePauseTimer,
  nowMs: number = Date.now()
): PauseTimerStatus {
  const totalMs = Math.max(1000, timer.endsAtMs - timer.startedAtMs);
  const elapsedMs = Math.max(0, nowMs - timer.startedAtMs);
  const remainingMs = Math.max(0, timer.endsAtMs - nowMs);
  const isFinished = remainingMs <= 0;
  const remainingSec = isFinished ? 0 : Math.ceil(remainingMs / 1000);
  const elapsedRatio = Math.min(1, elapsedMs / totalMs);
  const remainingRatio = Math.max(0, Math.min(1, remainingMs / totalMs));

  return {
    elapsedMs,
    remainingMs,
    remainingSec,
    elapsedRatio,
    remainingRatio,
    isFinished,
    completedAtMs: timer.endsAtMs,
  };
}

/**
 * Computes how many whole minutes remain until reaching the user's target smoking interval.
 * Returns null if no prior smoke exists or if the user has already passed their target interval.
 */
export function computeIdealRemainingMin(
  sinceLastMs: number | null,
  targetIntervalMin: number
): number | null {
  if (sinceLastMs === null || targetIntervalMin <= 0) return null;
  const targetMs = targetIntervalMin * 60000;
  const diffMs = targetMs - sinceLastMs;
  if (diffMs < 60000) return null;
  return Math.min(180, Math.ceil(diffMs / 60000));
}

/**
 * Formats an elapsed duration with exact seconds (MM:SS or H:MM:SS).
 */
export function formatElapsedPrecise(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function loadPersistedPauseTimer(): ActivePauseTimer | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PAUSE_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActivePauseTimer>;
    if (
      typeof parsed.startedAtMs === 'number' &&
      Number.isFinite(parsed.startedAtMs) &&
      typeof parsed.durationSec === 'number' &&
      parsed.durationSec > 0 &&
      typeof parsed.endsAtMs === 'number' &&
      parsed.endsAtMs > parsed.startedAtMs
    ) {
      return {
        startedAtMs: parsed.startedAtMs,
        durationSec: parsed.durationSec,
        endsAtMs: parsed.endsAtMs,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function savePersistedPauseTimer(timer: ActivePauseTimer | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!timer) {
      window.localStorage.removeItem(PAUSE_TIMER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PAUSE_TIMER_STORAGE_KEY, JSON.stringify(timer));
    }
  } catch {
    // Ignore storage errors gracefully
  }
}
