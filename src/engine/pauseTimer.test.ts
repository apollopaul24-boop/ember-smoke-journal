import { describe, expect, it } from 'vitest';
import {
  computeIdealRemainingMin,
  createPauseTimer,
  evaluatePauseTimer,
  extendPauseTimer,
  formatElapsedPrecise,
} from './pauseTimer';

describe('Ember wall-clock pause timer engine', () => {
  it('tracks exact remaining time and ratio across wall-clock advancement and background sleep', () => {
    const start = new Date(2026, 11, 12, 10, 0, 0).getTime();
    const timer = createPauseTimer(15, start);

    expect(timer.durationSec).toBe(900);
    expect(timer.endsAtMs).toBe(start + 900_000);

    // 4m 30s elapsed -> 10m 30s remaining (70% remaining)
    const mid = evaluatePauseTimer(timer, start + 270_000);
    expect(mid.isFinished).toBe(false);
    expect(mid.remainingSec).toBe(630);
    expect(mid.remainingRatio).toBeCloseTo(0.7, 4);
    expect(mid.elapsedRatio).toBeCloseTo(0.3, 4);

    // Returning after screen lock past end -> cleanly finished
    const after = evaluatePauseTimer(timer, start + 1_200_000);
    expect(after.isFinished).toBe(true);
    expect(after.remainingSec).toBe(0);
    expect(after.remainingRatio).toBe(0);
  });

  it('extends an active timer cleanly by extra minutes', () => {
    const start = 1_700_000_000_000;
    const timer = createPauseTimer(10, start);
    const extended = extendPauseTimer(timer, 5, start + 120_000);

    expect(extended.durationSec).toBe(900);
    expect(extended.endsAtMs).toBe(start + 900_000);
  });

  it('computes smart remaining minutes toward ideal interval and formats precise elapsed time', () => {
    expect(computeIdealRemainingMin(null, 90)).toBeNull();
    expect(computeIdealRemainingMin(95 * 60000, 90)).toBeNull();
    expect(computeIdealRemainingMin(25 * 60000, 90)).toBe(65);
    expect(computeIdealRemainingMin(89 * 60000 + 30_000, 90)).toBeNull();

    expect(formatElapsedPrecise(5 * 60000 + 18_000)).toBe('05:18');
    expect(formatElapsedPrecise(75 * 60000 + 9_000)).toBe('1:15:09');
  });
});
