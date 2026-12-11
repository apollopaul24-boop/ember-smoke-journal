import { describe, expect, it } from 'vitest';
import {
  createStopwatchState,
  formatStopwatchTenth,
  getStopwatchElapsedMs,
  isStopwatchRunning,
  pauseStopwatch,
  recordStopwatchLap,
  resetStopwatch,
  startStopwatch,
} from './stopwatch';

describe('Ember wall-clock chronograph stopwatch engine', () => {
  it('tracks exact milliseconds across start, pause, resume, and background suspension', () => {
    const t0 = 1_700_000_000_000;
    let sw = createStopwatchState();
    expect(getStopwatchElapsedMs(sw, t0)).toBe(0);
    expect(isStopwatchRunning(sw)).toBe(false);

    sw = startStopwatch(sw, t0);
    expect(isStopwatchRunning(sw)).toBe(true);
    expect(getStopwatchElapsedMs(sw, t0 + 12_450)).toBe(12_450);

    // Pause at 12.45s
    sw = pauseStopwatch(sw, t0 + 12_450);
    expect(isStopwatchRunning(sw)).toBe(false);
    expect(getStopwatchElapsedMs(sw, t0 + 99_000)).toBe(12_450);

    // Resume 50s later -> accumulates cleanly without skipping
    sw = startStopwatch(sw, t0 + 62_450);
    expect(getStopwatchElapsedMs(sw, t0 + 70_000)).toBe(20_000);
  });

  it('records accurate lap splits and cumulative totals, and resets cleanly', () => {
    const t0 = 1_700_000_000_000;
    let sw = startStopwatch(createStopwatchState(), t0);
    sw = recordStopwatchLap(sw, t0 + 15_300);
    sw = recordStopwatchLap(sw, t0 + 42_800);

    expect(sw.laps).toHaveLength(2);
    expect(sw.laps[0]).toEqual({ index: 1, totalMs: 15_300, splitMs: 15_300 });
    expect(sw.laps[1]).toEqual({ index: 2, totalMs: 42_800, splitMs: 27_500 });

    sw = resetStopwatch();
    expect(sw.accumulatedMs).toBe(0);
    expect(sw.runningSinceMs).toBeNull();
    expect(sw.laps).toHaveLength(0);
  });

  it('formats tenth-of-a-second precision for minutes and hours cleanly', () => {
    expect(formatStopwatchTenth(0)).toBe('00:00.0');
    expect(formatStopwatchTenth(12_480)).toBe('00:12.4');
    expect(formatStopwatchTenth(65_920)).toBe('01:05.9');
    expect(formatStopwatchTenth(3_665_740)).toBe('1:01:05.7');
  });
});
