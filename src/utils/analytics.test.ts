import { describe, expect, it } from 'vitest';
import {
  buildDayBuckets,
  buildTimelineWithIntervals,
  computeAverageIntervalMin,
  computeIntervalDeltaMin,
  computeSinceLastMs,
  computeTagDistribution,
  computeTotals,
  evaluateActiveBurnSession,
  formatDurationCompact,
  validateBackupPayload,
} from './analytics';
import { deriveCustomMattePalette, resolvePalette } from './themeEngine';

import type { SmokeEntry } from '../types/ember';

function makeEntry(overrides: Partial<SmokeEntry> & { id: string; timestamp: number }): SmokeEntry {
  return {
    durationSec: 180,
    mode: 'ritual',
    packId: 'classic',
    packName: '经典烤烟',
    tarMg: 8,
    nicotineMg: 0.8,
    costPerStick: 1.3,
    ...overrides,
  };
}

describe('Ember analytics & data integrity', () => {
  it('sorts chronological backfills and computes exact adjacent intervals', () => {
    const base = new Date(2026, 11, 11, 9, 0, 0).getTime();
    // Out-of-order insertion simulating a later backfill of 10:30 after logging 12:00
    const entries = [
      makeEntry({ id: '3', timestamp: base + 180 * 60000, tag: '放空' }),
      makeEntry({ id: '1', timestamp: base, tag: '饭后' }),
      makeEntry({ id: '2', timestamp: base + 90 * 60000, tag: '工作间隙', isBackfill: true }),
    ];

    const timeline = buildTimelineWithIntervals(entries);
    expect(timeline.map((t) => t.entry.id)).toEqual(['1', '2', '3']);
    expect(timeline[0].intervalFromPrevMin).toBeNull();
    expect(timeline[1].intervalFromPrevMin).toBe(90);
    expect(timeline[2].intervalFromPrevMin).toBe(90);
  });

  it('ignores overnight gaps (> 10h) when computing average waking interval', () => {
    const day1 = new Date(2026, 11, 10, 22, 0, 0).getTime();
    const day2 = new Date(2026, 11, 11, 10, 0, 0).getTime();
    const entries = [
      makeEntry({ id: 'a', timestamp: day1 }),
      makeEntry({ id: 'b', timestamp: day2 }),
      makeEntry({ id: 'c', timestamp: day2 + 120 * 60000 }),
    ];
    expect(computeAverageIntervalMin(entries)).toBe(120);
  });

  it('computes nicotine, tar, and cost totals with clean decimal rounding', () => {
    const now = Date.now();
    const entries = [
      makeEntry({ id: '1', timestamp: now - 300000, nicotineMg: 0.8, tarMg: 8, costPerStick: 1.3 }),
      makeEntry({ id: '2', timestamp: now - 200000, nicotineMg: 0.8, tarMg: 8, costPerStick: 1.3 }),
      makeEntry({ id: '3', timestamp: now - 100000, nicotineMg: 0.8, tarMg: 8, costPerStick: 1.3 }),
    ];
    expect(computeTotals(entries)).toEqual({
      count: 3,
      nicotineMg: 2.4,
      tarMg: 24,
      cost: 3.9,
    });
  });

  it('computes since-last interval and formats compactly', () => {
    const now = new Date(2026, 11, 11, 16, 42, 0).getTime();
    const last = new Date(2026, 11, 11, 15, 0, 0).getTime();
    const diff = computeSinceLastMs([makeEntry({ id: '1', timestamp: last })], now);
    expect(diff).toBe(102 * 60000);
    expect(formatDurationCompact(diff!)).toBe('1h 42m');
  });

  it('computes today-vs-yesterday interval delta and 7-day buckets', () => {
    const yest = new Date(2026, 11, 10, 10, 0, 0).getTime();
    const today = new Date(2026, 11, 11, 10, 0, 0).getTime();
    const entries = [
      makeEntry({ id: 'y1', timestamp: yest }),
      makeEntry({ id: 'y2', timestamp: yest + 60 * 60000 }),
      makeEntry({ id: 't1', timestamp: today }),
      makeEntry({ id: 't2', timestamp: today + 78 * 60000 }),
    ];
    expect(computeIntervalDeltaMin(entries, today + 90 * 60000)).toBe(18);
    const buckets = buildDayBuckets(entries, 7, today + 90 * 60000);
    expect(buckets).toHaveLength(7);
    expect(buckets[5].count).toBe(2);
    expect(buckets[6].count).toBe(2);
  });

  it('computes context tag percentages sorted descending', () => {
    const now = Date.now();
    const entries = [
      makeEntry({ id: '1', timestamp: now - 4000, tag: '工作间隙' }),
      makeEntry({ id: '2', timestamp: now - 3000, tag: '工作间隙' }),
      makeEntry({ id: '3', timestamp: now - 2000, tag: '饭后' }),
      makeEntry({ id: '4', timestamp: now - 1000 }), // untagged excluded
    ];
    const dist = computeTagDistribution(entries);
    expect(dist).toEqual([
      { tag: '工作间隙', count: 2, percentage: 67 },
      { tag: '饭后', count: 1, percentage: 33 },
    ]);
  });

  it('rejects malformed JSON backup payloads without crashing', () => {
    expect(validateBackupPayload(null)).toBeNull();
    expect(validateBackupPayload({ foo: 'bar' })).toBeNull();
    expect(validateBackupPayload({ entries: [{ id: 123 }], packs: [], settings: {} })).toBeNull();

    const valid = validateBackupPayload({
      version: 1,
      exportedAt: '2026-12-11T08:00:00.000Z',
      entries: [makeEntry({ id: 'ok', timestamp: 1700000000000 })],
      packs: [{ id: 'p1', name: '经典', tarMg: 8, nicotineMg: 0.8, pricePerPack: 26, sticksPerPack: 20 }],
      settings: {
        dailyQuota: 8,
        targetIntervalMin: 90,
        defaultMode: 'ritual',
        liveDurationMin: 5,
        soundEnabled: true,
        activePackId: 'p1',
        customTags: [],
        reducedBoil: false,
      },
    });
    expect(valid).not.toBeNull();
    expect(valid!.entries).toHaveLength(1);
  });

  it('keeps live burn timer accurate across background suspension and auto-completes when elapsed', () => {
    const startMs = new Date(2026, 11, 11, 23, 0, 0).getTime();
    const session = {
      startedAtMs: startMs,
      mode: 'live' as const,
      targetDurationSec: 300, // 5 min
      puffBoostProgress: 0.06,
    };

    // Returning from background 2m 15s later -> resumes seamlessly at 135s
    const mid = evaluateActiveBurnSession(session, startMs + 135_000);
    expect(mid.isFinished).toBe(false);
    expect(Math.floor(mid.elapsedSec)).toBe(135);
    expect(mid.progress).toBeCloseTo(135 / 300 + 0.06, 4);

    // Returning from background 8 minutes later -> auto-completes at target duration (300s)
    const after = evaluateActiveBurnSession(session, startMs + 480_000);
    expect(after.isFinished).toBe(true);
    expect(after.finalDurationSec).toBe(300);
    expect(after.completedTimestamp).toBe(startMs + 300_000);
  });

  it('derives balanced matte Day & Night tokens for any arbitrary custom color', () => {
    // Even garish pure neon cyan/green should map to refined matte editorial HEX tokens
    const derived = deriveCustomMattePalette('#00FF66');
    expect(derived.id).toBe('custom');
    expect(derived.colors.stage).toMatch(/^#[0-9A-F]{6}$/);
    expect(derived.colors.canvas).toMatch(/^#[0-9A-F]{6}$/);
    expect(derived.colors.nightStage).toMatch(/^#[0-9A-F]{6}$/);
    expect(derived.colors.stage).not.toBe('#00FF66');

    const sage = resolvePalette('sage', '#00FF66');
    expect(sage.colors.stage).toBe('#859A84');
  });
});
