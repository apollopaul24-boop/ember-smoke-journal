import type { ActiveBurnSession, DayBucket, EmberBackupPayload, SmokeEntry, TagStat } from '../types/ember';

/**
 * Evaluates a persisted wall-clock burn session at any later time (e.g., after the app
 * returns from background or mobile screen lock).
 */
export function evaluateActiveBurnSession(
  session: ActiveBurnSession,
  nowMs: number = Date.now()
): {
  elapsedSec: number;
  progress: number;
  isFinished: boolean;
  completedTimestamp: number;
  finalDurationSec: number;
} {
  const rawElapsedSec = Math.max(0, (nowMs - session.startedAtMs) / 1000);
  const target = Math.max(1, session.targetDurationSec);
  const progress = Math.min(1, rawElapsedSec / target + session.puffBoostProgress);
  const isFinished = progress >= 0.995;
  // Cap finished duration at target when completed in background; keep actual elapsed when finished early
  const effectiveDurationSec = isFinished
    ? Math.max(1, Math.round(Math.min(rawElapsedSec, target)))
    : Math.max(0, Math.floor(rawElapsedSec));
  const completedTimestamp = Math.min(nowMs, session.startedAtMs + effectiveDurationSec * 1000);
  return {
    elapsedSec: rawElapsedSec,
    progress,
    isFinished,
    completedTimestamp,
    finalDurationSec: effectiveDurationSec,
  };
}

export const DEFAULT_CONTEXT_TAGS = ['饭后', '工作间隙', '压力', '社交', '放空'] as const;

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'];

export function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sortEntriesAsc(entries: SmokeEntry[]): SmokeEntry[] {
  return [...entries].sort((a, b) => a.timestamp - b.timestamp);
}

export function getTimeGreeting(nowMs: number = Date.now()): string {
  const h = new Date(nowMs).getHours();
  if (h >= 5 && h < 11) return '早上好';
  if (h >= 11 && h < 14) return '中午好';
  if (h >= 14 && h < 19) return '下午好';
  if (h >= 19 && h < 23) return '晚上好';
  return '夜深了';
}

export function formatDurationCompact(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDurationClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationChinese(sec: number): string {
  const clamped = Math.max(1, Math.round(sec));
  if (clamped < 60) return `${clamped} 秒`;
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return s === 0 ? `${m} 分` : `${m} 分 ${s} 秒`;
}

export function formatTimeHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getEntriesForDateKey(entries: SmokeEntry[], dateKey: string): SmokeEntry[] {
  return sortEntriesAsc(entries.filter((e) => toLocalDateKey(e.timestamp) === dateKey));
}

export function buildTimelineWithIntervals(dayEntries: SmokeEntry[]) {
  const sorted = sortEntriesAsc(dayEntries);
  return sorted.map((entry, idx) => {
    if (idx === 0) {
      return { entry, intervalFromPrevMin: null };
    }
    const diffMin = Math.max(0, Math.round((entry.timestamp - sorted[idx - 1].timestamp) / 60000));
    return { entry, intervalFromPrevMin: diffMin };
  });
}

export function computeAverageIntervalMin(entries: SmokeEntry[]): number | null {
  if (entries.length < 2) return null;
  const sorted = sortEntriesAsc(entries);
  let sumMin = 0;
  let count = 0;
  for (let i = 1; i < sorted.length; i++) {
    // Only count same-day waking intervals (< 10 hours) so overnight sleep doesn't skew pacing
    const diffMin = (sorted[i].timestamp - sorted[i - 1].timestamp) / 60000;
    if (diffMin >= 0 && diffMin <= 600) {
      sumMin += diffMin;
      count += 1;
    }
  }
  return count === 0 ? null : Math.round(sumMin / count);
}

export function computeSinceLastMs(entries: SmokeEntry[], nowMs: number = Date.now()): number | null {
  if (entries.length === 0) return null;
  let latest = -Infinity;
  for (const e of entries) {
    if (e.timestamp <= nowMs && e.timestamp > latest) {
      latest = e.timestamp;
    }
  }
  if (!Number.isFinite(latest)) return null;
  return Math.max(0, nowMs - latest);
}

export function computeTotals(entries: SmokeEntry[]) {
  let nicotineMg = 0;
  let tarMg = 0;
  let cost = 0;
  for (const e of entries) {
    nicotineMg += e.nicotineMg;
    tarMg += e.tarMg;
    cost += e.costPerStick;
  }
  return {
    count: entries.length,
    nicotineMg: Math.round(nicotineMg * 10) / 10,
    tarMg: Math.round(tarMg * 10) / 10,
    cost: Math.round(cost * 10) / 10,
  };
}

export function buildDayBuckets(entries: SmokeEntry[], days: number, nowMs: number = Date.now()): DayBucket[] {
  const todayStart = startOfLocalDay(nowMs);
  const buckets: DayBucket[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const dayStart = todayStart - offset * 86400000;
    const d = new Date(dayStart);
    const key = toLocalDateKey(dayStart);
    const dayEntries = getEntriesForDateKey(entries, key);
    const totals = computeTotals(dayEntries);
    buckets.push({
      dateKey: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      weekdayLabel: WEEKDAY_CN[d.getDay()],
      count: totals.count,
      nicotineMg: totals.nicotineMg,
      cost: totals.cost,
      avgIntervalMin: computeAverageIntervalMin(dayEntries),
    });
  }
  return buckets;
}

export function computeTagDistribution(entries: SmokeEntry[]): TagStat[] {
  const tagged = entries.filter((e) => Boolean(e.tag && e.tag.trim()));
  if (tagged.length === 0) return [];
  const counts = new Map<string, number>();
  for (const e of tagged) {
    const k = e.tag!.trim();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({
      tag,
      count,
      percentage: Math.round((count / tagged.length) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeIntervalDeltaMin(entries: SmokeEntry[], nowMs: number = Date.now()): number | null {
  const todayKey = toLocalDateKey(nowMs);
  const yesterdayKey = toLocalDateKey(startOfLocalDay(nowMs) - 86400000);
  const todayAvg = computeAverageIntervalMin(getEntriesForDateKey(entries, todayKey));
  const yestAvg = computeAverageIntervalMin(getEntriesForDateKey(entries, yesterdayKey));
  if (todayAvg === null || yestAvg === null) return null;
  return todayAvg - yestAvg;
}

export function validateBackupPayload(raw: unknown): EmberBackupPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entries) || !Array.isArray(obj.packs) || !obj.settings || typeof obj.settings !== 'object') {
    return null;
  }
  const validEntries = obj.entries.every(
    (e) =>
      e &&
      typeof e === 'object' &&
      typeof (e as SmokeEntry).id === 'string' &&
      typeof (e as SmokeEntry).timestamp === 'number' &&
      Number.isFinite((e as SmokeEntry).timestamp) &&
      typeof (e as SmokeEntry).nicotineMg === 'number'
  );
  const validPacks = obj.packs.length > 0 && obj.packs.every(
    (p) =>
      p &&
      typeof p === 'object' &&
      typeof (p as { id?: unknown }).id === 'string' &&
      typeof (p as { name?: unknown }).name === 'string' &&
      typeof (p as { sticksPerPack?: unknown }).sticksPerPack === 'number'
  );
  if (!validEntries || !validPacks) return null;

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    entries: obj.entries as SmokeEntry[],
    packs: obj.packs as EmberBackupPayload['packs'],
    settings: obj.settings as EmberBackupPayload['settings'],
  };
}
