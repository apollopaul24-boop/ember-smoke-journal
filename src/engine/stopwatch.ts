export const STOPWATCH_STORAGE_KEY = 'ember_stopwatch_v1';

export interface StopwatchLap {
  index: number;
  totalMs: number;
  splitMs: number;
}

export interface StopwatchState {
  /** Total accumulated elapsed ms from prior paused intervals */
  accumulatedMs: number;
  /** Wall-clock timestamp when currently running, or null when paused/idle */
  runningSinceMs: number | null;
  /** Recorded laps in chronological order */
  laps: StopwatchLap[];
}

export function createStopwatchState(): StopwatchState {
  return {
    accumulatedMs: 0,
    runningSinceMs: null,
    laps: [],
  };
}

export function getStopwatchElapsedMs(
  state: StopwatchState,
  nowMs: number = Date.now()
): number {
  if (state.runningSinceMs === null) {
    return Math.max(0, state.accumulatedMs);
  }
  return Math.max(0, state.accumulatedMs + Math.max(0, nowMs - state.runningSinceMs));
}

export function isStopwatchRunning(state: StopwatchState): boolean {
  return state.runningSinceMs !== null;
}

export function startStopwatch(
  state: StopwatchState,
  nowMs: number = Date.now()
): StopwatchState {
  if (state.runningSinceMs !== null) return state;
  return {
    ...state,
    runningSinceMs: nowMs,
  };
}

export function pauseStopwatch(
  state: StopwatchState,
  nowMs: number = Date.now()
): StopwatchState {
  if (state.runningSinceMs === null) return state;
  return {
    ...state,
    accumulatedMs: getStopwatchElapsedMs(state, nowMs),
    runningSinceMs: null,
  };
}

export function recordStopwatchLap(
  state: StopwatchState,
  nowMs: number = Date.now()
): StopwatchState {
  const totalMs = getStopwatchElapsedMs(state, nowMs);
  if (totalMs <= 0) return state;
  const prevTotal = state.laps.length > 0 ? state.laps[state.laps.length - 1].totalMs : 0;
  const lap: StopwatchLap = {
    index: state.laps.length + 1,
    totalMs,
    splitMs: Math.max(0, totalMs - prevTotal),
  };
  return {
    ...state,
    laps: [...state.laps, lap].slice(-50),
  };
}

export function resetStopwatch(): StopwatchState {
  return createStopwatchState();
}

/**
 * Formats stopwatch time with crisp tenth-of-a-second precision:
 * `00:12.4` (under 1 hour) or `1:02:12.4` (1 hour+).
 */
export function formatStopwatchTenth(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const tenths = Math.floor((clamped % 1000) / 100);
  const totalSec = Math.floor(clamped / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function loadPersistedStopwatch(): StopwatchState {
  if (typeof window === 'undefined') return createStopwatchState();
  try {
    const raw = window.localStorage.getItem(STOPWATCH_STORAGE_KEY);
    if (!raw) return createStopwatchState();
    const parsed = JSON.parse(raw) as Partial<StopwatchState>;
    const accumulatedMs =
      typeof parsed.accumulatedMs === 'number' && Number.isFinite(parsed.accumulatedMs)
        ? Math.max(0, parsed.accumulatedMs)
        : 0;
    const runningSinceMs =
      typeof parsed.runningSinceMs === 'number' && Number.isFinite(parsed.runningSinceMs)
        ? parsed.runningSinceMs
        : null;
    const laps = Array.isArray(parsed.laps)
      ? parsed.laps.filter(
          (l): l is StopwatchLap =>
            Boolean(l) &&
            typeof l.index === 'number' &&
            typeof l.totalMs === 'number' &&
            typeof l.splitMs === 'number'
        )
      : [];
    return { accumulatedMs, runningSinceMs, laps };
  } catch {
    return createStopwatchState();
  }
}

export function savePersistedStopwatch(state: StopwatchState): void {
  if (typeof window === 'undefined') return;
  try {
    if (state.accumulatedMs === 0 && state.runningSinceMs === null && state.laps.length === 0) {
      window.localStorage.removeItem(STOPWATCH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(STOPWATCH_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}
